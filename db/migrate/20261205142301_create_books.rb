class CreateBooks < ActiveRecord::Migration[8.1]
  def change
    create_table :books do |t|
      t.string :isbn13
      t.string :title, null: false
      t.string :authors, array: true, null: false, default: []
      t.integer :pages
      t.integer :height_mm
      t.integer :thickness_mm
      t.string :cover_url
      t.string :spine_color
      t.string :source, null: false
      t.string :external_id, null: false

      t.timestamps
    end
    add_index :books, :isbn13, unique: true, where: "isbn13 IS NOT NULL"
    add_index :books, %i[source external_id], unique: true
  end
end
