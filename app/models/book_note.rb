# Apunte de un libro: una nota suelta o una cita subrayada, opcionalmente con su página.
class BookNote < ApplicationRecord
  belongs_to :user_book, counter_cache: true

  enum :kind, { nota: 0, cita: 1 }, default: :nota, validate: true

  validates :body, presence: true, length: { maximum: 5_000 }
  validates :page, numericality: { only_integer: true, greater_than: 0, less_than: 100_000 }, allow_nil: true

  scope :chronological, -> { order(Arel.sql("page IS NULL, page"), :created_at) }

  def as_json(*)
    { id: id, kind: kind, body: body, page: page, created_at: created_at.to_date }
  end
end
