class Shelf < ApplicationRecord
  # Hueco útil de una balda (el mismo en las tres vistas: ~1,09 m)
  CAPACITY_MM = 1080

  belongs_to :bookcase
  has_one :room, through: :bookcase
  has_many :user_books, -> { order(:position) }

  # Nunca se pierden libros: los de una balda quitada van al final de la pila del suelo,
  # en el mismo orden y sin repetir posiciones con los que ya estaban allí
  before_destroy :send_books_to_pile

  def used_mm(except: nil)
    user_books.includes(:book).reject { |ub| ub.id == except&.id }.sum { |ub| ub.book.spine_thickness_mm + 1 }
  end

  # ¿Cabe este libro? Lo que no cabe va a la pila del suelo
  def fits?(user_book)
    used_mm(except: user_book) + user_book.book.spine_thickness_mm <= CAPACITY_MM
  end

  private
    def send_books_to_pile
      books = user_books.to_a
      return if books.empty?

      user_id = books.first.user_id
      start = (UserBook.where(user_id: user_id).in_pile.maximum(:position) || -1) + 1
      books.each_with_index do |user_book, i|
        user_book.update_columns(shelf_id: nil, position: start + i)
      end
    end
end
