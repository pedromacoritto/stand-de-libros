require "test_helper"

class ReadingStatsTest < ActiveSupport::TestCase
  setup do
    @user = User.take
    travel_to Date.new(2026, 7, 2) # mitad de año
    book = ->(title, pages, author) { Book.create!(title: title, pages: pages, authors: [ author ], source: "google", external_id: title) }
    @user.user_books.create!(book: book.("A", 300, "Borges"), status: :leido, finished_at: Date.new(2026, 1, 10), rating: 4)
    @user.user_books.create!(book: book.("B", 500, "Borges"), status: :leido, finished_at: Date.new(2026, 3, 5), rating: 5, favorite: true)
    @user.user_books.create!(book: book.("C", 200, "Rulfo"), status: :leido, finished_at: Date.new(2025, 12, 1))
    @user.user_books.create!(book: book.("D", 100, "Allende"), status: :leyendo, progress: 30)
  end

  teardown { travel_back }

  test "summarizes the year" do
    stats = ReadingStats.new(@user, 2026).to_h

    assert_equal 2, stats[:read_count]
    assert_equal 800, stats[:pages_read]
    assert_equal 4.5, stats[:average_rating]
    assert_equal 1, stats[:favorites]
    assert_equal 1, stats[:by_month].first[:count]
    assert_equal 1, stats[:by_month].third[:count]
    assert_equal({ name: "Borges", count: 2 }, stats[:top_authors].first)
    assert_equal "B", stats[:longest][:title]
    assert_equal [ 2026, 2025 ], stats[:years]
    assert_equal "D", stats[:reading_now].first[:title]
  end

  test "goal pace compares with the expected books to date" do
    @user.reading_goals.create!(year: 2026, target: 12)

    goal = ReadingStats.new(@user, 2026).to_h[:goal]

    assert_equal 6, goal[:expected]
    assert_equal(-4, goal[:ahead])
  end

  test "marking a book as read stamps the finish date" do
    user_book = @user.user_books.leyendo.first
    user_book.update!(status: :leido)
    assert_equal Date.new(2026, 7, 2), user_book.finished_at
    assert_not_nil user_book.started_at

    user_book.update!(status: :leyendo)
    assert_nil user_book.finished_at
  end
end
