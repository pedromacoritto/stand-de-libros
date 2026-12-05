require "net/http"
require "vips"

# Color del lomo: el color medio de la portada, o uno estable a partir del título.
module SpineColor
  PALETTE = %w[#7a2e2e #2e4a7a #2f5d50 #8a6d2f #5b3a6b #3d3d3d #a0522d #1f4e5f #6b2f3f #4f5b2f].freeze

  module_function

  def fallback_for(title)
    PALETTE.at(Zlib.crc32(title.to_s) % PALETTE.size)
  end

  def from_cover(url)
    return if url.blank?

    uri = URI(url)
    response = Net::HTTP.get_response(uri)
    return unless response.is_a?(Net::HTTPSuccess)

    image = Vips::Image.new_from_buffer(response.body, "")
    image = image.colourspace(:srgb) if image.interpretation != :srgb
    r, g, b = (0..2).map { |band| image.extract_band(band).avg }
    # Oscurece un poco para que el título claro se lea bien
    format("#%02x%02x%02x", *[ r, g, b ].map { |c| (c * 0.8).round.clamp(0, 255) })
  rescue StandardError => e
    Rails.logger.warn("SpineColor: #{e.class}: #{e.message}")
    nil
  end
end
