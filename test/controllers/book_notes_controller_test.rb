require "test_helper"

class BookNotesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:one)
    sign_in_as(@user)
    @user_book = @user.user_books.create!(book: Book.create!(title: "Rayuela", source: "google", external_id: "r1", pages: 300))
  end

  test "adds a quote with its page" do
    assert_difference -> { @user_book.book_notes.count } => 1 do
      post user_book_notes_path(@user_book), params: { kind: "cita", body: "Andábamos sin buscarnos", page: 12 }, as: :json
    end

    assert_response :created
    assert_equal "cita", response.parsed_body["kind"]
    assert_equal 12, response.parsed_body["page"]
  end

  test "rejects an empty note" do
    post user_book_notes_path(@user_book), params: { body: " " }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body.dig("errors", "body").present?
  end

  test "returns notes, log and pace" do
    @user_book.book_notes.create!(body: "Sin página")
    @user_book.book_notes.create!(body: "Página 5", page: 5)
    travel_to 2.days.ago do
      @user_book.update!(current_page: 30)
    end
    @user_book.update!(current_page: 90)

    get user_book_notes_path(@user_book), as: :json

    body = response.parsed_body
    assert_equal [ "Página 5", "Sin página" ], body["notes"].map { |n| n["body"] }
    assert_equal 2, body["log"].size
    assert_equal 60, body["log"].last["pages_read"]
    assert_equal 30.0, body["pace"]["pages_per_day"]
    assert_equal (Date.current + 7).iso8601, body["pace"]["finish_on"]
  end

  test "no pace with a single day of reading" do
    @user_book.update!(current_page: 150)

    get user_book_notes_path(@user_book), as: :json

    assert_nil response.parsed_body["pace"]
  end

  test "edits and deletes a note" do
    note = @user_book.book_notes.create!(body: "Borrador")

    patch book_note_path(note), params: { body: "Definitiva" }, as: :json
    assert_equal "Definitiva", note.reload.body

    delete book_note_path(note), as: :json
    assert_response :no_content
    assert_equal 0, @user_book.reload.book_notes_count
  end

  test "cannot touch another user's notes" do
    other = User.create!(email_address: "otra@example.com", password: "secreta123")
    theirs = other.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "x1"))
    note = theirs.book_notes.create!(body: "Privado")

    get user_book_notes_path(theirs), as: :json
    assert_response :not_found
    patch book_note_path(note), params: { body: "hola" }, as: :json
    assert_response :not_found
    assert_equal "Privado", note.reload.body
  end

  test "ten quotes unlock the underliner achievement" do
    10.times { |i| post user_book_notes_path(@user_book), params: { kind: "cita", body: "Cita #{i}" }, as: :json }

    assert @user.achievements.exists?(key: "subrayador")
  end
end
