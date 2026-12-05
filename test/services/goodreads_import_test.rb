require "test_helper"

class GoodreadsImportTest < ActiveSupport::TestCase
  setup { @user = User.take }

  test "imports books into the pile with status, rating, review and read date" do
    result = GoodreadsImport.new(@user, file_fixture("goodreads.csv").open).call

    assert_equal 2, result.imported
    assert_equal 1, result.skipped

    rayuela = @user.user_books.joins(:book).find_by(books: { title: "Rayuela" })
    assert_nil rayuela.shelf
    assert_equal "leido", rayuela.status
    assert_equal 5, rayuela.rating
    assert_equal "Una obra maestra", rayuela.note
    assert_equal Date.new(2024, 5, 1), rayuela.finished_at
    assert_equal "9788437604572", rayuela.book.isbn13
    assert_equal 736, rayuela.book.pages

    ficciones = @user.user_books.joins(:book).find_by(books: { title: "Ficciones" })
    assert_equal "por_leer", ficciones.status
    assert_nil ficciones.rating
    assert_nil ficciones.book.isbn13
  end

  test "importing twice does not duplicate" do
    GoodreadsImport.new(@user, file_fixture("goodreads.csv").open).call
    result = GoodreadsImport.new(@user, file_fixture("goodreads.csv").open).call

    assert_equal 0, result.imported
    assert_equal 2, @user.user_books.count
  end

  test "rejects files that are not a Goodreads export" do
    assert_raises(GoodreadsImport::InvalidFile) do
      GoodreadsImport.new(@user, StringIO.new("a,b\n1,2\n")).call
    end
  end
end
