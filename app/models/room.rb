class Room < ApplicationRecord
  STYLES = %w[moderno rustico clasico nordico industrial biblioteca senorial].freeze
  DECOR = %w[ventana planta lampara cuadro alfombra sillon mesita jarron].freeze
  MAX_PER_USER = 10

  belongs_to :user
  has_many :bookcases, -> { order(:position) }, dependent: :destroy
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

  # Una pared nueva trae un mueble con 4 baldas
  def self.create_with_bookcase!(user, attributes = {})
    transaction do
      room = user.rooms.create!(attributes)
      bookcase = room.bookcases.create!(position: 0, shelves_count: 4)
      4.times { |i| bookcase.shelves.create!(position: i) }
      room
    end
  end

  def self.create_default_for!(user) = create_with_bookcase!(user)

  private
    def decor_is_known
      errors.add(:base, "Decoración desconocida") unless (decor - DECOR).empty?
    end

    def within_limit
      errors.add(:base, "Puedes tener hasta #{MAX_PER_USER} paredes") if user && user.rooms.count >= MAX_PER_USER
    end
end
