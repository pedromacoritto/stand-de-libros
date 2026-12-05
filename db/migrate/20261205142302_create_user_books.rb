class CreateUserBooks < ActiveRecord::Migration[8.1]
  def change
    create_table :user_books do |t|
      t.references :user, null: false, foreign_key: true
      t.references :book, null: false, foreign_key: true
      t.references :shelf, foreign_key: { on_delete: :nullify }
      t.integer :position, null: false, default: 0
      t.integer :status, null: false, default: 0
      t.integer :progress, null: false, default: 0
      t.boolean :favorite, null: false, default: false
      t.integer :rating
      t.text :note

      t.timestamps
    end
    add_index :user_books, %i[user_id book_id], unique: true
    add_index :user_books, %i[shelf_id position]
  end
end
