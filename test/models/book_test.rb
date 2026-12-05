require "test_helper"

class BookTest < ActiveSupport::TestCase
  test "estimates spine thickness from pages when there is no real measure" do
    book = Book.new(title: "X", pages: 400)
    assert_equal 31, book.spine_thickness_mm
    assert_equal Book::DEFAULT_HEIGHT_MM, book.spine_height_mm
  end

  test "prefers real measures" do
    book = Book.new(title: "X", pages: 400, thickness_mm: 12, height_mm: 180)
    assert_equal 12, book.spine_thickness_mm
    assert_equal 180, book.spine_height_mm
  end

  test "spine color falls back to a stable palette color" do
    assert_equal SpineColor.fallback_for("Rayuela"), Book.new(title: "Rayuela").as_spine_json[:spine_color]
  end
end
