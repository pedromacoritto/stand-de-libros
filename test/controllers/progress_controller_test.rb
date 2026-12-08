require "test_helper"

class ProgressControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = User.create!(email_address: "nueva@example.com", password: "secreta123")
    sign_in_as(@user)
  end

  test "shows the progress page" do
    get progress_path
    assert_response :success
  end

  test "a book that does not fit goes to the floor pile" do
    shelf = @user.room.shelves.first
    fat = Book.create!(title: "Gordo", source: "t", external_id: "g", thickness_mm: 80)
    14.times { |i| @user.user_books.create!(book: Book.create!(title: "G#{i}", source: "t", external_id: "g#{i}", thickness_mm: 75), shelf: shelf) }

    post user_books_path, params: { source: "t", external_id: "g", shelf_id: shelf.id }

    assert_nil @user.user_books.find_by(book: fat).shelf
    assert_match "pila del suelo", flash[:notice]
  end

  test "marking a book as read records the day and levels up" do
    ub = @user.user_books.create!(book: Book.create!(title: "X", source: "t", external_id: "x", pages: 200), shelf: @user.room.shelves.first)

    patch user_book_path(ub), params: { status: "leido" }

    assert @user.reading_days.exists?(day: Date.current)
    assert_operator @user.reload.level, :>, 1
    assert flash[:celebration]
  end

  test "walls, decor and styles stay locked in levels mode" do
    room = @user.room
    assert_no_difference -> { @user.rooms.count } do
      post rooms_path, params: { name: "Otra" }
    end
    patch room_path(room), params: { decor: %w[ventana vitrina], style: "rustico" }
    assert_equal %w[ventana], room.reload.decor
    patch room_path(room), params: { style: "senorial" }
    assert_equal "rustico", room.reload.style
  end

  test "free mode lets you pick modules and a loft" do
    @user.update!(progression: "libre")
    room = @user.room
    patch room_path(room), params: { modules: 2, loft: true }
    assert_equal({ ground: [ 4, 4 ], loft: [ 3, 3 ] }, room.reload.structure)
  end

  test "switching to free mode and back" do
    patch preferences_path, params: { progression: "libre" }
    assert_equal "libre", @user.reload.progression
    patch preferences_path, params: { progression: "niveles" }
    assert_equal "niveles", @user.reload.progression
  end
end
