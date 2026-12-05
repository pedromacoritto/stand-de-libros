class ReadingGoal < ApplicationRecord
  belongs_to :user

  validates :year, numericality: { only_integer: true, in: 2000..2100 }, uniqueness: { scope: :user_id }
  validates :target, numericality: { only_integer: true, in: 1..1000 }
end
