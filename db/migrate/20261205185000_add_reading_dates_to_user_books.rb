class AddReadingDatesToUserBooks < ActiveRecord::Migration[8.1]
  def change
    add_column :user_books, :started_at, :date
    add_column :user_books, :finished_at, :date
    add_index :user_books, %i[user_id finished_at]

    # Libros ya marcados como leídos: usamos la fecha del último cambio
    reversible do |dir|
      dir.up { execute "UPDATE user_books SET finished_at = updated_at::date WHERE status = 2" }
    end
  end
end
