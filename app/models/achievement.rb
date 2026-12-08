# Logro conseguido. Una vez desbloqueado no se pierde (aunque el libro vuelva a "por leer").
class Achievement < ApplicationRecord
  belongs_to :user

  validates :key, presence: true, uniqueness: { scope: :user_id }

  def definition = Progression::ACHIEVEMENTS[key]
end
