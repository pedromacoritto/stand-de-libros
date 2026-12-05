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
end
