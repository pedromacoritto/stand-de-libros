require "test_helper"

class UserBookTest < ActiveSupport::TestCase
  setup do
    @user = users(:one)
    @book = Book.create!(title: "Rayuela", source: "google", external_id: "r1", pages: 200)
    @user_book = @user.user_books.create!(book: @book)
  end

  test "the current page sets the progress and starts the book" do
    @user_book.update!(current_page: 50)

    assert_equal 25, @user_book.progress
    assert @user_book.leyendo?
    assert_equal Date.current, @user_book.started_at
  end

  test "reaching the last page marks it as read" do
    @user_book.update!(current_page: 199)
    assert_equal 99, @user_book.progress
    assert @user_book.leyendo?

    @user_book.update!(current_page: 200)
    assert @user_book.leido?
    assert_equal 100, @user_book.progress
  end

  test "the progress slider moves the current page" do
    @user_book.update!(status: :leyendo, progress: 40)
    assert_equal 80, @user_book.current_page
  end

  test "your edition's page count wins over the catalogue's" do
    @user_book.update!(total_pages: 400, current_page: 100)
    assert_equal 400, @user_book.pages_total
    assert_equal 25, @user_book.progress

    @user_book.update!(total_pages: 200)
    assert_equal 50, @user_book.progress
  end

  test "without page count the page is kept but the progress is not guessed" do
    @book.update!(pages: nil)
    @user_book.update!(current_page: 30)

    assert_equal 0, @user_book.progress
    assert @user_book.leyendo?
  end

  test "back to unread clears the page" do
    @user_book.update!(current_page: 50)
    @user_book.update!(status: :por_leer)

    assert_nil @user_book.current_page
    assert_equal 0, @user_book.progress
  end

  test "keeps one reading log per day with where the day started" do
    @user_book.update!(current_page: 20)
    @user_book.update!(current_page: 60)

    log = @user_book.reading_logs.sole
    assert_equal [ 0, 60, 30 ], [ log.start_page, log.page, log.progress ]

    travel 1.day do
      @user_book.update!(current_page: 90)
      assert_equal 30, @user_book.reading_logs.find_by(day: Date.current).pages_read
    end
  end

  test "notes keep a counter for the spine" do
    @user_book.book_notes.create!(body: "Capítulo 7: el puente", page: 40)
    @user_book.book_notes.create!(kind: :cita, body: "Andábamos sin buscarnos…")

    assert_equal 2, @user_book.reload.book_notes_count
  end
end
