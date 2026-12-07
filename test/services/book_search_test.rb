require "test_helper"

class BookSearchTest < ActiveSupport::TestCase
  GOOGLE_ITEM = {
    "id" => "abc123",
    "volumeInfo" => {
      "title" => "Cien años de soledad", "authors" => [ "Gabriel García Márquez" ], "pageCount" => 471,
      "publisher" => "Debolsillo",
      "industryIdentifiers" => [ { "type" => "ISBN_13", "identifier" => "9788497592208" } ],
      "imageLinks" => { "thumbnail" => "http://books.google.com/cover.jpg" },
      "dimensions" => { "height" => "24.00 cm", "thickness" => "2.74 cm" }
    }
  }.freeze

  test "searches Google Books by ISBN and normalizes the result" do
    stub_request(:get, "https://www.googleapis.com/books/v1/volumes")
      .with(query: hash_including(q: "isbn:9788497592208"))
      .to_return(body: { items: [ GOOGLE_ITEM ] }.to_json)

    result = BookSearch.search("978-84-9759-220-8").first

    assert_equal "google", result[:source]
    assert_equal "Cien años de soledad", result[:title]
    assert_equal "9788497592208", result[:isbn13]
    assert_equal "https://books.google.com/cover.jpg", result[:cover_url]
    assert_equal 240, result[:height_mm]
    assert_equal 27, result[:thickness_mm]
    assert_equal "Debolsillo", result[:publisher]
  end

  test "falls back to Open Library when Google fails" do
    stub_request(:get, /googleapis.com/).to_return(status: 429)
    stub_request(:get, /openlibrary.org\/search.json/)
      .to_return(body: { docs: [ { "title" => "Rayuela", "author_name" => [ "Julio Cortázar" ], "isbn" => [ "9788437604572" ], "cover_i" => 42 } ] }.to_json)

    result = BookSearch.search("rayuela").first

    assert_equal "open_library", result[:source]
    assert_equal "9788437604572", result[:external_id]
    assert_equal "https://covers.openlibrary.org/b/id/42-M.jpg", result[:cover_url]
  end

  test "returns nothing for very short queries" do
    assert_empty BookSearch.search("a")
  end
end
