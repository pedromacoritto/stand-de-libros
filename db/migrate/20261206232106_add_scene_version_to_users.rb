# Versión visual de la estantería elegida por cada usuario:
# "realista" (2.5D, por defecto) o "ilustrada" (la de siempre).
class AddSceneVersionToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :scene_version, :string, default: "realista", null: false
  end
end
