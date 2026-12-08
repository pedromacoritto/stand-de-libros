class Bookcase < ApplicationRecord
  # tier 0: módulos en el suelo; tier 1: módulos del altillo
  belongs_to :room
  has_many :shelves, -> { order(:position) }, dependent: :destroy

  scope :ground, -> { where(tier: 0) }
  scope :loft, -> { where(tier: 1) }

  def loft? = tier == 1
end
