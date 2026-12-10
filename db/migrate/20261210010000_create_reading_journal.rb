# Notas y progreso de lectura: página actual, páginas de tu edición, apuntes por libro
# y un registro diario de por dónde ibas (para el ritmo y la fecha estimada de fin).
class CreateReadingJournal < ActiveRecord::Migration[8.1]
  def change
    change_table :user_books do |t|
      t.integer :current_page
      t.integer :total_pages # páginas de tu edición, si no coinciden con las del catálogo
      t.integer :book_notes_count, default: 0, null: false
    end

    create_table :book_notes do |t|
      t.references :user_book, null: false, foreign_key: { on_delete: :cascade }
      t.integer :kind, default: 0, null: false
      t.text :body, null: false
      t.integer :page
      t.timestamps
    end
    add_index :book_notes, %i[user_book_id created_at]

    create_table :reading_logs do |t|
      t.references :user_book, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.date :day, null: false
      t.integer :page
      t.integer :progress, null: false
      t.integer :start_page # dónde ibas al empezar el día (para contar las páginas leídas)
      t.integer :start_progress, null: false, default: 0
    end
    add_index :reading_logs, %i[user_book_id day], unique: true
  end
end
