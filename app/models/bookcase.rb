class Bookcase < ApplicationRecord
  belongs_to :room
  has_many :shelves, -> { order(:position) }, dependent: :destroy
end
