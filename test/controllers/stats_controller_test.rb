require "test_helper"

class StatsControllerTest < ActionDispatch::IntegrationTest
  setup { sign_in_as(User.take) }

  test "shows the stats page" do
    get stats_path
    assert_response :success
  end

  test "saves and updates the reading goal" do
    post reading_goals_path, params: { year: 2026, target: 20 }
    post reading_goals_path, params: { year: 2026, target: 30 }

    assert_equal 30, User.take.reading_goals.find_by(year: 2026).target
    assert_equal 1, User.take.reading_goals.count
  end

  test "rejects invalid goals" do
    post reading_goals_path, params: { year: 2026, target: 0 }
    assert_equal 0, ReadingGoal.count
  end
end
