class Book < ApplicationRecord
  DEFAULT_HEIGHT_MM = 220

  has_many :user_books, dependent: :restrict_with_error

  validates :title, :source, :external_id, presence: true
  validates :isbn13, uniqueness: true, allow_nil: true

  after_create_commit -> { SpineDesignJob.perform_later(self) }, if: -> { spine_design.blank? }

  def spine_height_mm
    height_mm.presence || DEFAULT_HEIGHT_MM
  end

  # Si no hay grosor real, se estima por páginas (~0,07 mm por página + tapas)
  def spine_thickness_mm
    return thickness_mm if thickness_mm.present?
    return 25 if pages.blank?

    (pages * 0.07 + 3).round.clamp(8, 80)
  end

  def as_spine_json
    {
      id: id, title: title, authors: authors, pages: pages, cover_url: cover_url,
      height_mm: spine_height_mm, thickness_mm: spine_thickness_mm,
      spine_color: spine_color.presence || SpineColor.fallback_for(title),
      publisher: publisher, spine_design: spine_design
    }
  end
end
