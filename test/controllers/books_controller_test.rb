require "test_helper"

class BooksControllerTest < ActionDispatch::IntegrationTest
  JPEG = ("\xFF\xD8\xFF\xE0".b + ("x" * 500)).freeze

  setup { Rails.cache.clear }

  test "serves the cover from our own domain, without login" do
    book = Book.create!(title: "X", source: "google", external_id: "c1", cover_url: "https://books.google.com/books/content?id=c1")
    stub_request(:get, book.cover_url).to_return(body: JPEG, headers: { "Content-Type" => "image/jpeg" })

    get book_cover_path(book)

    assert_response :success
    assert_equal "image/jpeg", response.media_type
    assert_equal JPEG, response.body
    assert_includes response.headers["Cache-Control"], "public"
  end

  test "follows the Open Library redirect to archive.org" do
    book = Book.create!(title: "X", source: "openlibrary", external_id: "c2", cover_url: "https://covers.openlibrary.org/b/id/1-M.jpg")
    stub_request(:get, book.cover_url).to_return(status: 302, headers: { "Location" => "https://ia800.us.archive.org/1-M.jpg" })
    stub_request(:get, "https://ia800.us.archive.org/1-M.jpg").to_return(body: JPEG, headers: { "Content-Type" => "image/jpeg" })

    get book_cover_path(book)

    assert_response :success
  end

  test "does not fetch from other hosts" do
    book = Book.create!(title: "X", source: "google", external_id: "c3", cover_url: "http://169.254.169.254/latest/meta-data")

    get book_cover_path(book)

    assert_response :not_found
  end

  test "the 1px placeholder counts as no cover" do
    book = Book.create!(title: "X", source: "google", external_id: "c4", cover_url: "https://books.google.com/books/content?id=c4")
    stub_request(:get, book.cover_url).to_return(body: "GIF89a", headers: { "Content-Type" => "image/gif" })

    get book_cover_path(book)

    assert_response :not_found
  end
end
