class CreateReadingGoals < ActiveRecord::Migration[8.1]
  def change
    create_table :reading_goals do |t|
      t.references :user, null: false, foreign_key: true
      t.integer :year, null: false
      t.integer :target, null: false

      t.timestamps
    end
    add_index :reading_goals, %i[user_id year], unique: true
  end
end
