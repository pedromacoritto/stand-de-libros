require "test_helper"

class PublicRoomsControllerTest < ActionDispatch::IntegrationTest
  setup { @room = User.take.room }

  test "shows a public wall without login and hides notes" do
    @room.update!(public: true)
    @room.user.user_books.create!(book: Book.create!(title: "X", source: "google", external_id: "x"), shelf: @room.shelves.first, note: "privada")

    get public_room_path(@room.share_token)

    assert_response :success
    assert_no_match "privada", response.body
    assert_no_match @room.share_token, response.body.sub(public_room_path(@room.share_token), "")
  end

  test "uses the visual version chosen by the owner" do
    @room.update!(public: true)
    @room.user.update!(scene_version: "ilustrada")

    get public_room_path(@room.share_token)

    assert_includes response.body, %q("scene_version":"ilustrada")
  end

  test "private walls are not found" do
    get public_room_path(@room.share_token)
    assert_response :not_found
  end
end
