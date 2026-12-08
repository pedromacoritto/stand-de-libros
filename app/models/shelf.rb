class Shelf < ApplicationRecord
  # Hueco útil de una balda (el mismo en las tres vistas: ~1,09 m)
  CAPACITY_MM = 1080

  belongs_to :bookcase
  has_one :room, through: :bookcase
  has_many :user_books, -> { order(:position) }, dependent: :nullify

  def used_mm(except: nil)
    user_books.includes(:book).reject { |ub| ub.id == except&.id }.sum { |ub| ub.book.spine_thickness_mm + 1 }
  end

  # ¿Cabe este libro? Lo que no cabe va a la pila del suelo
  def fits?(user_book)
    used_mm(except: user_book) + user_book.book.spine_thickness_mm <= CAPACITY_MM
  end
end
