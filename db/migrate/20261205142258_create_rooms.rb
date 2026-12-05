class CreateRooms < ActiveRecord::Migration[8.1]
  def change
    create_table :rooms do |t|
      t.references :user, null: false, foreign_key: true
      t.string :name, null: false, default: "Mi pared"
      t.string :style, null: false, default: "moderno"
      t.jsonb :settings, null: false, default: {}

      t.timestamps
    end
  end
end
