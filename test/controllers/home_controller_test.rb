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
end
