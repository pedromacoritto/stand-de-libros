# Progresión por niveles: la estantería crece a medida que se lee.
# Los usuarios que ya existían pasan a "modo libre" para que su pared no cambie;
# los nuevos empiezan con una sola balda.
class CreateProgression < ActiveRecord::Migration[8.1]
  def up
    add_column :users, :progression, :string, null: false, default: "niveles"
    add_column :users, :level, :integer, null: false, default: 1
    add_column :users, :xp, :integer, null: false, default: 0
    execute "UPDATE users SET progression = 'libre'"

    add_column :bookcases, :tier, :integer, null: false, default: 0
    add_column :books, :genres, :string, array: true, null: false, default: []

    create_table :achievements do |t|
      t.references :user, null: false, foreign_key: true
      t.string :key, null: false
      t.datetime :unlocked_at, null: false
      t.index %i[user_id key], unique: true
    end

    create_table :reading_days do |t|
      t.references :user, null: false, foreign_key: true, index: false
      t.date :day, null: false
      t.index %i[user_id day], unique: true
    end
  end

  def down
    drop_table :reading_days
    drop_table :achievements
    remove_column :books, :genres
    remove_column :bookcases, :tier
    remove_column :users, :xp
    remove_column :users, :level
    remove_column :users, :progression
  end
end
