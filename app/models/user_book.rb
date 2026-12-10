class UserBook < ApplicationRecord
  belongs_to :user
  belongs_to :book
  belongs_to :shelf, optional: true
  has_many :book_notes, dependent: :delete_all
  has_many :reading_logs, dependent: :delete_all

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
  validates :current_page, numericality: { only_integer: true, in: 0..99_999 }, allow_nil: true
  validates :total_pages, numericality: { only_integer: true, in: 1..99_999 }, allow_nil: true
  validate :shelf_belongs_to_user
  validate :spine_photo_is_an_image

  before_create :append_to_shelf
  before_save :sync_page_and_progress
  before_save :stamp_reading_dates, if: :will_save_change_to_status?
  after_update :log_reading, if: -> { saved_change_to_progress? || saved_change_to_current_page? }

  # Páginas de tu edición o, si no las has puesto, las del catálogo
  def pages_total
    total_pages.presence || book.pages.presence
  end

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

    # La página actual y el porcentaje se mantienen de acuerdo, y el estado sigue al progreso:
    # llegar a la última página lo marca como leído; avanzar en uno "por leer" lo pasa a "leyendo".
    def sync_page_and_progress
      total = pages_total
      if will_save_change_to_current_page? && current_page
        if total
          self.progress = current_page >= total ? 100 : (current_page * 100 / total).clamp(0, 99)
          self.status = :leido if current_page >= total && !will_save_change_to_status?
        end
        self.status = :leyendo if current_page.positive? && por_leer?
      elsif will_save_change_to_total_pages? && current_page && total
        self.progress = current_page >= total ? 100 : (current_page * 100 / total).clamp(0, 99)
      elsif will_save_change_to_progress? && total
        self.current_page = (total * progress / 100.0).round
      end

      if leido?
        self.progress = 100
        self.current_page = total if total
      elsif por_leer? && will_save_change_to_status?
        self.progress = 0
        self.current_page = nil
      end
    end

    def log_reading
      return if por_leer?

      ReadingLog.record!(self, before_page: current_page_before_last_save, before_progress: progress_before_last_save)
    end

    def shelf_belongs_to_user
      return unless shelf
      errors.add(:shelf, "no es tuya") unless shelf.room.user_id == user_id
    end
end
