require "test_helper"

class SpineDesignerTest < ActiveSupport::TestCase
  # Portada sintética de 300x450: fondo, ilustración en el centro y franjas opcionales
  def cover(bg, head: nil, foot: nil, art: nil)
    image = Vips::Image.black(300, 450).new_from_image(bg)
    image = image.insert(Vips::Image.black(300, 40).new_from_image(head), 0, 0) if head
    image = image.insert(Vips::Image.black(300, 36).new_from_image(foot), 0, 414) if foot
    image = image.insert(Vips::Image.black(180, 150).new_from_image(art), 60, 150) if art
    image.cast(:uchar).copy(interpretation: :srgb).write_to_buffer(".png")
  end

  # Al reducir la portada los bordes se mezclan un poco: se compara con tolerancia
  def assert_color(expected, actual)
    assert actual, "esperaba #{expected} y no hay color"
    assert_operator SpineDesigner.distance(SpineDesigner.rgb(expected), SpineDesigner.rgb(actual)), :<, 12, "#{actual} no se parece a #{expected}"
  end

  test "takes the background and a readable ink from the cover" do
    design = SpineDesigner.from_image(cover([ 20, 40, 90 ], art: [ 230, 200, 60 ]))

    assert_equal "portada", design["from"]
    assert_color "#14285a", design["bg"]
    assert_color "#e6c83c", design["ink"] # el amarillo de la ilustración se lee bien sobre el azul
    assert_nil design["head"]
  end

  test "continues the cover's top and bottom bands on the spine" do
    design = SpineDesigner.from_image(cover([ 240, 235, 220 ], head: [ 150, 25, 30 ], foot: [ 20, 20, 20 ], art: [ 40, 40, 40 ]))

    assert_color "#f0ebdc", design["bg"]
    assert_color "#961e1e", design["head"]
    assert_color "#141414", design["foot"]
    assert_equal "liso", design["layout"]
  end

  test "uses plain dark or light ink when no cover color has enough contrast" do
    design = SpineDesigner.from_image(cover([ 200, 200, 200 ], art: [ 180, 180, 180 ]))

    assert_equal SpineDesigner::DARK_INK, design["ink"]
  end

  test "returns nil for unreadable images and designs from a color instead" do
    assert_nil SpineDesigner.from_image("no es una imagen")

    design = SpineDesigner.from_color("#2E4A7A", seed: 1)
    assert_equal "color", design["from"]
    assert_equal "#2e4a7a", design["bg"]
    assert_equal SpineDesigner::LIGHT_INK, design["ink"]
    assert_includes SpineDesigner::LAYOUTS, design["layout"]
  end
end
