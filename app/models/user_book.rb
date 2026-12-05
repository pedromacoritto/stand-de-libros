class UserBook < ApplicationRecord
  belongs_to :user
  belongs_to :book
  belongs_to :shelf, optional: true

  SPINE_PHOTO_TYPES = %w[image/jpeg image/png image/webp image/heic image/heif].freeze

  # Foto del lomo real, hecha con el móvil
  has_one_attached :spine_photo do |attachable|
    attachable.variant :spine, resize_to_limit: [ 200, 700 ], format: :webp, preprocessed: true
  end

  scope :in_pile, -> { where(shelf_id: nil) }

  enum :status, { por_leer: 0, leyendo: 1, leido: 2, abandonado: 3 }, default: :por_leer, validate: true

  validates :book_id, uniqueness: { scope: :user_id, message: "ya está en tu estantería" }
  validates :progress, numericality: { only_integer: true, in: 0..100 }
  validates :rating, numericality: { only_integer: true, in: 1..5 }, allow_nil: true
  validates :note, length: { maximum: 5_000 }
  validate :shelf_belongs_to_user
  validate :spine_photo_is_an_image

  before_create :append_to_shelf
  before_save :sync_progress_with_status
  before_save :stamp_reading_dates, if: :will_save_change_to_status?

  # Mueve el libro a `target` en la posición `index` y renumera las baldas afectadas
  def move_to!(target, index)
    transaction do
      origin = shelf
      siblings = (target ? target.user_books : user.user_books.in_pile.order(:position)).where.not(id: id).to_a
      siblings.insert(index.to_i.clamp(0, siblings.size), self)

      update!(shelf: target)
      renumber(siblings)
      if origin != target
        renumber(origin ? origin.user_books.to_a : user.user_books.in_pile.order(:position).to_a)
      end
    end
  end

  private
    # Fechas de lectura para estadísticas y retos
    def stamp_reading_dates
      today = Date.current
      self.started_at ||= today if leyendo? || leido?
      self.finished_at = (leido? ? (finished_at || today) : nil)
    end

    def renumber(list)
      list.each_with_index do |user_book, position|
        user_book.update_column(:position, position) if user_book.position != position
      end
    end

    def append_to_shelf
      scope = shelf ? shelf.user_books : UserBook.where(user_id: user_id).in_pile
      self.position = (scope.maximum(:position) || -1) + 1
    end

    def spine_photo_is_an_image
      return unless spine_photo.attached?

      errors.add(:spine_photo, "debe ser una imagen JPG, PNG, WebP o HEIC") unless spine_photo.blob.content_type.in?(SPINE_PHOTO_TYPES)
      errors.add(:spine_photo, "no puede pesar más de 10 MB") if spine_photo.blob.byte_size > 10.megabytes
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
