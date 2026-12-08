class Room < ApplicationRecord
  STYLES = %w[moderno rustico clasico nordico industrial biblioteca senorial].freeze
  DECOR = %w[ventana planta lampara cuadro alfombra sillon mesita jarron vitrina escalera].freeze
  MAX_MODULES = 3
  MAX_LOFT_MODULES = 2
  SHELVES_PER_MODULE = 4
  LOFT_SHELVES = 3
  MAX_PER_USER = 10

  belongs_to :user
  has_many :bookcases, -> { order(:tier, :position) }, dependent: :destroy
  has_many :shelves, through: :bookcases

  has_secure_token :share_token

  validates :style, inclusion: { in: STYLES }
  validates :name, presence: true, length: { maximum: 40 }
  validate :within_limit, on: :create
  validate :decor_is_known

  def decor = Array(settings["decor"])

  def decor=(items)
    self.settings = settings.merge("decor" => Array(items).compact_blank.uniq)
  end

  # Una pared nueva trae los muebles que el usuario tenga desbloqueados
  # (en modo libre: un mueble con 4 baldas, como siempre)
  def self.create_with_bookcase!(user, attributes = {})
    transaction do
      room = user.rooms.create!(attributes)
      room.build_structure!(Progression.new(user).layout)
      room
    end
  end

  def self.create_default_for!(user) = create_with_bookcase!(user)

  # Estructura actual: baldas por módulo, en el suelo y en el altillo. P. ej. { ground: [4, 2], loft: [] }
  def structure
    cases = bookcases.includes(:shelves).to_a
    {
      ground: cases.reject(&:loft?).map { |bc| bc.shelves.size },
      loft: cases.select(&:loft?).map { |bc| bc.shelves.size }
    }
  end

  def loft? = bookcases.loft.exists?

  # Hace crecer la pared hasta `layout` ({ ground: [baldas por módulo], loft: [...] }).
  # Nunca borra libros: con `prune: true` quita módulos y baldas sobrantes solo si están vacíos;
  # con `prune: :force` (el usuario lo pide en modo libre) los libros de lo quitado van a la pila del suelo.
  def build_structure!(layout, prune: false)
    transaction do
      { 0 => layout[:ground], 1 => layout[:loft] }.each do |tier, counts|
        counts = Array(counts)
        cases = bookcases.where(tier: tier).order(:position).to_a
        counts.each_with_index do |count, i|
          bookcase = cases[i] || bookcases.create!(tier: tier, position: i, shelves_count: count)
          grow_shelves(bookcase, count)
          shrink_shelves(bookcase, count, prune) if prune
        end
        next unless prune

        cases.drop(counts.size).reverse_each do |bookcase|
          bookcase.destroy! if prune == :force || bookcase.shelves.none? { |s| s.user_books.exists? }
        end
      end
    end
    bookcases.reset
    self
  end
  private
    def grow_shelves(bookcase, count)
      existing = bookcase.shelves.count
      (existing...count).each { |i| bookcase.shelves.create!(position: i) }
      bookcase.update_column(:shelves_count, [ existing, count ].max) if bookcase.shelves_count != [ existing, count ].max
    end

    # Las baldas nuevas se añaden abajo, así que se quitan desde abajo
    def shrink_shelves(bookcase, count, prune)
      bookcase.shelves.reload.drop(count).reverse_each do |shelf|
        break unless prune == :force || !shelf.user_books.exists?
        shelf.destroy!
      end
      bookcase.update_column(:shelves_count, bookcase.shelves.reload.size)
    end

    def decor_is_known
      errors.add(:base, "Decoración desconocida") unless (decor - DECOR).empty?
    end

    def within_limit
      errors.add(:base, "Puedes tener hasta #{MAX_PER_USER} paredes") if user && user.rooms.count >= MAX_PER_USER
    end
end
