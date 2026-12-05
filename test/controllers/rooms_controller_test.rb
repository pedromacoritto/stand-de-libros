require "test_helper"

class RoomsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = User.take
    sign_in_as(@user)
  end

  test "saves the room style" do
    patch room_path, params: { style: "rustico" }
    assert_equal "rustico", @user.room.reload.style
  end

  test "rejects unknown styles" do
    patch room_path, params: { style: "neon" }
    assert_equal "moderno", @user.room.reload.style
  end
end
