class AddSharingToRooms < ActiveRecord::Migration[8.1]
  def change
    add_column :rooms, :share_token, :string
    add_column :rooms, :public, :boolean, null: false, default: false
    add_index :rooms, :share_token, unique: true

    reversible do |dir|
      dir.up { execute "UPDATE rooms SET share_token = md5(random()::text || id::text)" }
    end
    change_column_null :rooms, :share_token, false
  end
end
