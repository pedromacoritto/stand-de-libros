# Un día en el que el usuario leyó (cambió su progreso, empezó o terminó un libro). Sirve para las rachas.
class ReadingDay < ApplicationRecord
  belongs_to :user

  def self.mark!(user, day = Date.current)
    upsert({ user_id: user.id, day: day }, unique_by: %i[user_id day])
  end
end
