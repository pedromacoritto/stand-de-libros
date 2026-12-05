class UserBook < ApplicationRecord
  belongs_to :user
  belongs_to :book
  belongs_to :shelf, optional: true

  enum :status, { por_leer: 0, leyendo: 1, leido: 2, abandonado: 3 }, default: :por_leer

  validates :book_id, uniqueness: { scope: :user_id, message: "ya está en tu estantería" }
  validates :progress, numericality: { in: 0..100 }
  validate :shelf_belongs_to_user

  before_create :append_to_shelf

  private
    def append_to_shelf
      return unless shelf

      self.position = (shelf.user_books.maximum(:position) || -1) + 1
    end

    def shelf_belongs_to_user
      return unless shelf
      errors.add(:shelf, "no es tuya") unless shelf.room.user_id == user_id
    end
end
