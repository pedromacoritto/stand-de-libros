class UserBook < ApplicationRecord
  belongs_to :user
  belongs_to :book
  belongs_to :shelf, optional: true

  enum :status, { por_leer: 0, leyendo: 1, leido: 2, abandonado: 3 }, default: :por_leer, validate: true

  validates :book_id, uniqueness: { scope: :user_id, message: "ya está en tu estantería" }
  validates :progress, numericality: { only_integer: true, in: 0..100 }
  validates :rating, numericality: { only_integer: true, in: 1..5 }, allow_nil: true
  validates :note, length: { maximum: 5_000 }
  validate :shelf_belongs_to_user

  before_create :append_to_shelf
  before_save :sync_progress_with_status

  # Mueve el libro a `target` en la posición `index` y renumera las baldas afectadas
  def move_to!(target, index)
    transaction do
      origin = shelf
      siblings = target.user_books.where.not(id: id).to_a
      siblings.insert(index.to_i.clamp(0, siblings.size), self)

      update!(shelf: target)
      renumber(siblings)
      renumber(origin.user_books.to_a) if origin && origin != target
    end
  end

  private
    def renumber(list)
      list.each_with_index do |user_book, position|
        user_book.update_column(:position, position) if user_book.position != position
      end
    end

    def append_to_shelf
      return unless shelf

      self.position = (shelf.user_books.maximum(:position) || -1) + 1
    end

    def sync_progress_with_status
      self.progress = 100 if leido?
      self.progress = 0 if por_leer? && will_save_change_to_status?
    end

    def shelf_belongs_to_user
      return unless shelf
      errors.add(:shelf, "no es tuya") unless shelf.room.user_id == user_id
    end
end
