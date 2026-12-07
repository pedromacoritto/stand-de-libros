require "test_helper"

class PreferencesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = User.take
    sign_in_as(@user)
  end

  test "new users get the realistic version" do
    assert_equal "realista", @user.scene_version
  end

  test "saves the visual version in the profile" do
    patch preferences_path, params: { scene_version: "ilustrada" }
    assert_equal "ilustrada", @user.reload.scene_version
  end

  test "can choose the 3D version" do
    patch preferences_path, params: { scene_version: "3d" }
    assert_equal "3d", @user.reload.scene_version
  end

  test "rejects unknown versions" do
    patch preferences_path, params: { scene_version: "pixel-art" }
    assert_equal "realista", @user.reload.scene_version
  end

  test "requires a session" do
    sign_out
    patch preferences_path, params: { scene_version: "ilustrada" }
    assert_redirected_to new_session_path
  end
end
