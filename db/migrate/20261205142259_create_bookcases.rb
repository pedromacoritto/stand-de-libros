class CreateBookcases < ActiveRecord::Migration[8.1]
  def change
    create_table :bookcases do |t|
      t.references :room, null: false, foreign_key: true
      t.integer :position, null: false, default: 0
      t.integer :shelves_count, null: false, default: 4

      t.timestamps
    end
  end
end
