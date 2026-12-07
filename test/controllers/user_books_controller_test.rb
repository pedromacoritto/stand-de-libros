require "test_helper"

class UserBooksControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = User.take
    @shelf = @user.room.shelves.first
    sign_in_as(@user)
  end

  test "imports the book from the source and places it on the shelf" do
    stub_request(:get, %r{googleapis.com/books/v1/volumes/abc123})
      .to_return(body: BookSearchTest::GOOGLE_ITEM.to_json)

    assert_difference -> { Book.count } => 1, -> { @shelf.user_books.count } => 1 do
      post user_books_path, params: { source: "google", external_id: "abc123", shelf_id: @shelf.id }
    end

    assert_redirected_to root_path
    assert_equal 27, Book.last.thickness_mm
  end

  test "does not add the same book twice" do
    book = Book.create!(title: "Rayuela", source: "google", external_id: "r1")
    @user.user_books.create!(book: book, shelf: @shelf)

    assert_no_difference -> { UserBook.count } do
      post user_books_path, params: { source: "google", external_id: "r1", shelf_id: @shelf.id }
    end
  end

  test "cannot use another user's shelf" do
    other = User.create!(email_address: "otra@example.com", password: "secreta123")

    post user_books_path, params: { source: "google", external_id: "x", shelf_id: other.room.shelves.first.id }

    assert_response :not_found
  end

  test "removes a book from the shelf" do
    user_book = @user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "x1"), shelf: @shelf)

    assert_difference -> { UserBook.count }, -1 do
      delete user_book_path(user_book)
    end
  end

  test "updates reading status, progress, favorite, rating and note" do
    user_book = @user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "u1"), shelf: @shelf)

    patch user_book_path(user_book), params: { status: "leyendo", progress: 40, favorite: true, rating: 4, note: "Muy bueno" }

    user_book.reload
    assert_equal [ "leyendo", 40, true, 4, "Muy bueno" ], [ user_book.status, user_book.progress, user_book.favorite, user_book.rating, user_book.note ]
  end

  test "marking as read sets progress to 100" do
    user_book = @user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "u2"), shelf: @shelf, progress: 30, status: :leyendo)

    patch user_book_path(user_book), params: { status: "leido" }

    assert_equal 100, user_book.reload.progress
  end

  test "rejects invalid values" do
    user_book = @user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "u3"), shelf: @shelf)

    patch user_book_path(user_book), params: { rating: 9, status: "inventado" }

    user_book.reload
    assert_nil user_book.rating
    assert_equal "por_leer", user_book.status
  end

  test "moves a book to another shelf and position" do
    other_shelf = @user.room.shelves.second
    books = 3.times.map { |i| @user.user_books.create!(book: Book.create!(title: "B#{i}", source: "google", external_id: "m#{i}"), shelf: @shelf) }
    target = @user.user_books.create!(book: Book.create!(title: "T", source: "google", external_id: "t1"), shelf: other_shelf)

    patch move_user_book_path(books[0]), params: { shelf_id: other_shelf.id, position: 0 }

    assert_equal [ books[0].id, target.id ], other_shelf.user_books.reload.map(&:id)
    assert_equal [ books[1].id, books[2].id ], @shelf.user_books.reload.map(&:id)
    assert_equal [ 0, 1 ], @shelf.user_books.map(&:position)
  end

  test "reorders inside the same shelf" do
    books = 3.times.map { |i| @user.user_books.create!(book: Book.create!(title: "B#{i}", source: "google", external_id: "r#{i}"), shelf: @shelf) }

    patch move_user_book_path(books[2]), params: { shelf_id: @shelf.id, position: 0 }

    assert_equal [ books[2].id, books[0].id, books[1].id ], @shelf.user_books.reload.map(&:id)
  end

  test "cannot update another user's book" do
    other = User.create!(email_address: "otro@example.com", password: "secreta123")
    their_book = other.user_books.create!(book: Book.create!(title: "Z", source: "google", external_id: "z1"))

    patch user_book_path(their_book), params: { favorite: true }

    assert_response :not_found
  end

  test "moves a book to the pile and back" do
    user_book = @user.user_books.create!(book: Book.create!(title: "P", source: "google", external_id: "p1"), shelf: @shelf)

    patch move_user_book_path(user_book), params: { shelf_id: 0, position: 0 }
    assert_nil user_book.reload.shelf

    patch move_user_book_path(user_book), params: { shelf_id: @shelf.id, position: 0 }
    assert_equal @shelf, user_book.reload.shelf
  end

  test "uploads and removes a spine photo" do
    user_book = @user.user_books.create!(book: Book.create!(title: "F", source: "google", external_id: "f1"), shelf: @shelf)

    post spine_photo_user_book_path(user_book), params: { spine_photo: fixture_file_upload("spine.png", "image/png") }
    assert user_book.reload.spine_photo.attached?

    delete spine_photo_user_book_path(user_book)
    stub_request(:get, /googleapis.com/).to_return(status: 404) # el lomo generado intenta completar la editorial
    perform_enqueued_jobs
    assert_not user_book.reload.spine_photo.attached?
  end

  test "rejects spine photos that are not images" do
    user_book = @user.user_books.create!(book: Book.create!(title: "G", source: "google", external_id: "g1"), shelf: @shelf)

    post spine_photo_user_book_path(user_book), params: { spine_photo: fixture_file_upload("goodreads.csv", "text/csv") }

    assert_not user_book.reload.spine_photo.attached?
  end
end
