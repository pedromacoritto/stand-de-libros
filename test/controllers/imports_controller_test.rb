require "test_helper"

class ImportsControllerTest < ActionDispatch::IntegrationTest
  setup { sign_in_as(User.take) }

  test "imports a Goodreads CSV" do
    assert_difference -> { UserBook.count }, 2 do
      post imports_path, params: { file: fixture_file_upload("goodreads.csv", "text/csv") }
    end
    assert_match "Importados 2", flash[:notice]
  end

  test "rejects other files" do
    post imports_path, params: { file: fixture_file_upload("spine.png", "image/png") }
    assert flash[:alert].present?
  end
end
