require "test_helper"

class HomeControllerTest < ActionDispatch::IntegrationTest
  test "redirects to login when signed out" do
    get root_path
    assert_redirected_to new_session_path
  end

  test "shows the wall when signed in" do
    sign_in_as(User.take)
    get root_path
    assert_response :success
  end

  test "creates a default wall with one bookcase and four shelves" do
    user = User.take
    sign_in_as(user)

    assert_difference -> { Room.count } => 1, -> { Shelf.count } => 4 do
      get root_path
    end
  end
end
