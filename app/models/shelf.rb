class Shelf < ApplicationRecord
  belongs_to :bookcase
  has_one :room, through: :bookcase
  has_many :user_books, -> { order(:position) }, dependent: :nullify
end
