class SpineColorJob < ApplicationJob
  queue_as :default

  def perform(book)
    return if book.spine_color.present?

    color = SpineColor.from_cover(book.cover_url) || SpineColor.fallback_for(book.title)
    book.update!(spine_color: color)
  end
end
