class User < ApplicationRecord
  SCENE_VERSIONS = %w[3d realista ilustrada].freeze

  has_secure_password
  has_many :sessions, dependent: :destroy
  has_many :rooms, dependent: :destroy
  has_many :user_books, dependent: :destroy
  has_many :reading_goals, dependent: :destroy
  has_many :achievements, dependent: :delete_all
  has_many :reading_days, dependent: :delete_all

  normalizes :email_address, with: ->(e) { e.strip.downcase }

  validates :email_address, presence: true, uniqueness: true,
                            format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :password, length: { minimum: 8 }, allow_nil: true
  validates :scene_version, inclusion: { in: SCENE_VERSIONS }
  validates :progression, inclusion: { in: Progression::MODES }

  def room_shelves
    Shelf.joins(bookcase: :room).where(rooms: { user_id: id })
  end

  def progression_state = Progression.new(self)

  # Su primera pared (se crea si aún no tiene ninguna)
  def room
    rooms.order(:id).first || Room.create_default_for!(self)
  end
end
