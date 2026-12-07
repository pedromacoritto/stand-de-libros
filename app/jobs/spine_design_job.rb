# Genera el lomo del libro a partir de su portada. Si falta la editorial y el libro viene de
# Google Books, la completa antes (también el alto y el grosor si Google los tiene ahora).
class SpineDesignJob < ApplicationJob
  queue_as :default

  def perform(book, force: false)
    return if book.spine_design.present? && !force

    complete_from_google(book) if book.publisher.blank? && book.source == "google"
    design = SpineDesigner.for_book(book)
    book.update!(spine_design: design, spine_color: design["bg"])
  end

  private
    def complete_from_google(book)
      data = BookSearch.lookup("google", book.external_id)
      return unless data

      book.publisher = data[:publisher]
      book.height_mm ||= data[:height_mm]
      book.thickness_mm ||= data[:thickness_mm]
    rescue BookSearch::Error
      nil
    end
end
