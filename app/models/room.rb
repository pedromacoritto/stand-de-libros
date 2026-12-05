class Room < ApplicationRecord
  STYLES = %w[moderno rustico clasico].freeze

  belongs_to :user
  has_many :bookcases, -> { order(:position) }, dependent: :destroy
  has_many :shelves, through: :bookcases

  validates :style, inclusion: { in: STYLES }

  # Una pared nueva trae un mueble con 4 baldas
  def self.create_default_for!(user)
    transaction do
      room = user.rooms.create!
      bookcase = room.bookcases.create!(position: 0, shelves_count: 4)
      4.times { |i| bookcase.shelves.create!(position: i) }
      room
    end
  end
end
