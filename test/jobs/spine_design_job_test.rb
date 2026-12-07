require "test_helper"

class SpineDesignJobTest < ActiveJob::TestCase
  test "designs the spine from the cover and fills in the publisher from Google Books" do
    image = Vips::Image.black(30, 45).new_from_image([ 120, 20, 30 ]).cast(:uchar).copy(interpretation: :srgb).write_to_buffer(".jpg")
    stub_request(:get, "https://books.google.com/cover.jpg").to_return(body: image)
    stub_request(:get, %r{googleapis.com/books/v1/volumes/g42})
      .to_return(body: { id: "g42", volumeInfo: { title: "Rayuela", publisher: "Alfaguara", dimensions: { thickness: "3.1 cm" } } }.to_json)
    book = Book.create!(title: "Rayuela", source: "google", external_id: "g42", cover_url: "https://books.google.com/cover.jpg")

    SpineDesignJob.perform_now(book)

    book.reload
    assert_equal "portada", book.spine_design["from"]
    assert_equal book.spine_design["bg"], book.spine_color
    assert_equal "Alfaguara", book.publisher
    assert_equal 31, book.thickness_mm
    assert_equal "Alfaguara", book.as_spine_json[:publisher]
  end

  test "falls back to a design from the palette color when the cover cannot be downloaded" do
    stub_request(:get, "https://example.com/missing.jpg").to_return(status: 404)
    book = Book.create!(title: "Ficciones", source: "goodreads", external_id: "1", cover_url: "https://example.com/missing.jpg")

    SpineDesignJob.perform_now(book)

    assert_equal "color", book.reload.spine_design["from"]
    assert_equal SpineColor.fallback_for("Ficciones"), book.spine_design["bg"]
  end

  test "new books enqueue the job" do
    assert_enqueued_with(job: SpineDesignJob) { Book.create!(title: "X", source: "google", external_id: "x") }
  end
end
