# Color de lomo estable a partir del título, para libros sin portada (o mientras se genera su lomo).
# El lomo completo a partir de la portada lo hace SpineDesigner.
module SpineColor
  PALETTE = %w[#7a2e2e #2e4a7a #2f5d50 #8a6d2f #5b3a6b #3d3d3d #a0522d #1f4e5f #6b2f3f #4f5b2f].freeze

  module_function

  def fallback_for(title)
    PALETTE.at(Zlib.crc32(title.to_s) % PALETTE.size)
  end
end
