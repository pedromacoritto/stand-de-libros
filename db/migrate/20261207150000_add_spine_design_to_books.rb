class AddSpineDesignToBooks < ActiveRecord::Migration[8.1]
  def change
    add_column :books, :publisher, :string
    # Diseño del lomo generado a partir de la portada (colores, composición). Ver SpineDesigner.
    add_column :books, :spine_design, :jsonb
  end
end
