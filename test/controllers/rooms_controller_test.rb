require "test_helper"

class RoomsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = User.take
    @room = @user.room
    sign_in_as(@user)
  end

  test "saves the room style" do
    patch room_path(@room), params: { style: "rustico" }
    assert_equal "rustico", @room.reload.style
  end

  test "rejects unknown styles" do
    patch room_path(@room), params: { style: "neon" }
    assert_equal "moderno", @room.reload.style
  end

  test "creates a new wall with a bookcase" do
    assert_difference -> { @user.rooms.count } => 1, -> { Shelf.count } => 4 do
      post rooms_path, params: { name: "Oficina" }
    end
    assert_redirected_to root_path(room_id: @user.rooms.last.id)
  end

  test "renames and publishes a wall" do
    patch room_path(@room), params: { name: "Salón", public: true }
    @room.reload
    assert_equal "Salón", @room.name
    assert @room.public
  end

  test "deleting a wall sends its books to the pile" do
    other = Room.create_with_bookcase!(@user, name: "Oficina")
    user_book = @user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "x"), shelf: other.shelves.first)

    delete room_path(other)

    assert_nil user_book.reload.shelf
  end

  test "deleting a wall appends its books to the pile without repeating positions" do
    other = Room.create_with_bookcase!(@user, name: "Oficina")
    book = ->(id) { Book.create!(title: id, source: "google", external_id: id) }
    piled = @user.user_books.create!(book: book.("p"))
    first = @user.user_books.create!(book: book.("a"), shelf: other.shelves.first)
    second = @user.user_books.create!(book: book.("b"), shelf: other.shelves.first)

    delete room_path(other)

    assert_equal [ piled, first, second ], @user.user_books.in_pile.order(:position).to_a
    assert_equal [ 0, 1, 2 ], @user.user_books.in_pile.order(:position).pluck(:position)
  end

  test "cannot delete the only wall" do
    assert_no_difference -> { Room.count } do
      delete room_path(@room)
    end
  end

  test "cannot touch another user's wall" do
    other = User.create!(email_address: "otra@example.com", password: "secreta123")
    patch room_path(other.room), params: { style: "rustico" }
    assert_response :not_found
  end

  test "saves decoration and new styles" do
    patch room_path(@room), params: { style: "biblioteca", decor: %w[planta lampara sillon mesita jarron] }
    @room.reload
    assert_equal "biblioteca", @room.style
    assert_equal %w[planta lampara sillon mesita jarron], @room.decor

    patch room_path(@room), params: { decor: [ "" ] }
    assert_equal [], @room.reload.decor
  end

  test "saves the built-in library style" do
    patch room_path(@room), params: { style: "senorial" }
    assert_equal "senorial", @room.reload.style
  end

  test "rejects unknown decoration" do
    patch room_path(@room), params: { decor: %w[piscina] }
    assert_equal [], @room.reload.decor
  end
end
