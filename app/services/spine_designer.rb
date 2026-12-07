require "net/http"
require "vips"

# Diseña el lomo de un libro a partir de su portada: color de fondo, tinta del título, color de acento
# y, si la portada tiene franjas arriba o abajo (muy habitual en colecciones), las continúa en el lomo.
#
# Devuelve un hash pequeño que se guarda en books.spine_design y que las tres escenas dibujan igual:
#   { "v" => 1, "bg" => "#1f3a5f", "ink" => "#f4efe4", "accent" => "#c9a227",
#     "head" => "#8a1c1c" | nil, "foot" => "#8a1c1c" | nil, "layout" => "liso" | "filetes" | "banda",
#     "from" => "portada" | "color" }
module SpineDesigner
  VERSION = 1
  LAYOUTS = %w[liso filetes banda].freeze
  LIGHT_INK = "#f4efe4".freeze
  DARK_INK = "#1d1a17".freeze
  SAMPLE_W = 36
  SAMPLE_H = 54

  module_function

  # Diseño a partir de la portada; si no hay portada o no se puede leer, a partir de un color base.
  def for_book(book)
    from_image(download(book.cover_url), seed: seed_for(book)) ||
      from_color(book.spine_color.presence || SpineColor.fallback_for(book.title), seed: seed_for(book))
  end

  def from_color(hex, seed: 0)
    bg = hex.downcase
    {
      "v" => VERSION, "bg" => bg, "ink" => ink_for(bg), "accent" => default_accent(bg),
      "head" => nil, "foot" => nil, "layout" => LAYOUTS[seed % LAYOUTS.size], "from" => "color"
    }
  end

  def from_image(data, seed: 0)
    return if data.blank?

    pixels = sample(data)
    return if pixels.nil? || pixels.empty?

    clusters = cluster(pixels)
    bg = clusters.first[:color]
    others = clusters.drop(1).select { |c| c[:share] >= 0.03 }

    # Tinta: un color de la propia portada si se lee bien sobre el fondo (como en los lomos de verdad)
    ink = others.map { |c| c[:color] }.select { |c| contrast(c, bg) >= 4.5 }.max_by { |c| saturation(c) + contrast(c, bg) / 21.0 }
    ink ||= ink_for(hex(bg))

    accent = others.map { |c| c[:color] }.find { |c| distance(c, bg) > 70 && (ink.is_a?(String) || distance(c, ink) > 40) }

    head = band_color(pixels, 0...(SAMPLE_H * 0.1).round, bg)
    foot = band_color(pixels, (SAMPLE_H * 0.92).round...SAMPLE_H, bg)

    {
      "v" => VERSION, "bg" => hex(bg), "ink" => ink.is_a?(String) ? ink : hex(ink),
      "accent" => accent ? hex(accent) : default_accent(hex(bg)),
      "head" => head && hex(head), "foot" => foot && hex(foot),
      "layout" => (head || foot) ? "liso" : LAYOUTS[seed % LAYOUTS.size], "from" => "portada"
    }
  rescue Vips::Error => e
    Rails.logger.warn("SpineDesigner: #{e.message}")
    nil
  end

  def download(url, limit: 3)
    return if url.blank? || limit.zero?

    uri = URI(url)
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 3, read_timeout: 8) do |http|
      http.get(uri.request_uri, "User-Agent" => "StandDeLibros/1.0")
    end
    case response
    when Net::HTTPRedirection then download(URI.join(url, response["location"]).to_s, limit: limit - 1)
    when Net::HTTPSuccess then response.body
    end
  rescue StandardError => e
    Rails.logger.warn("SpineDesigner: #{e.class}: #{e.message}")
    nil
  end

  # Portada reducida a SAMPLE_W x SAMPLE_H: filas de [r, g, b]
  def sample(data)
    image = Vips::Image.new_from_buffer(data, "")
    image = image.colourspace(:srgb) if image.interpretation != :srgb
    image = image.flatten(background: [ 255, 255, 255 ]) if image.has_alpha?
    image = image.extract_band(0, n: 3) if image.bands > 3
    image = image.bandjoin([ image, image ]) if image.bands == 1
    image = image.resize(SAMPLE_W.to_f / image.width, vscale: SAMPLE_H.to_f / image.height)
    image.to_a.map { |row| row.map { |px| px.first(3).map(&:round) } }
  end

  # Agrupa colores parecidos. Los píxeles del borde pesan más: casi siempre son el fondo de la portada.
  def cluster(pixels)
    buckets = Hash.new { |h, k| h[k] = { weight: 0.0, sum: [ 0.0, 0.0, 0.0 ] } }
    h = pixels.size
    pixels.each_with_index do |row, y|
      w = row.size
      row.each_with_index do |px, x|
        edge = x < w * 0.12 || x >= w * 0.88 || y < h * 0.08 || y >= h * 0.92
        weight = edge ? 2.0 : 1.0
        b = buckets[px.map { |c| c / 24 }]
        b[:weight] += weight
        3.times { |i| b[:sum][i] += px[i] * weight }
      end
    end

    clusters = []
    buckets.values.sort_by { |b| -b[:weight] }.each do |b|
      color = b[:sum].map { |s| s / b[:weight] }
      near = clusters.find { |c| distance(c[:color], color) < 48 }
      if near
        total = near[:weight] + b[:weight]
        near[:color] = near[:color].zip(color).map { |a, c| (a * near[:weight] + c * b[:weight]) / total }
        near[:weight] = total
      else
        clusters << { color: color, weight: b[:weight] }
      end
    end
    total = clusters.sum { |c| c[:weight] }
    clusters.sort_by { |c| -c[:weight] }.map { |c| c.merge(share: c[:weight] / total) }
  end

  # Franja horizontal de color uniforme y distinta del fondo (cabecera o pie de colección)
  def band_color(pixels, rows, bg)
    band = pixels[rows].flatten(1)
    return if band.empty?

    avg = (0..2).map { |i| band.sum { |px| px[i] } / band.size.to_f }
    spread = band.sum { |px| distance(px, avg) } / band.size
    avg if spread < 28 && distance(avg, bg) > 80
  end

  def ink_for(bg_hex)
    contrast(rgb(LIGHT_INK), rgb(bg_hex)) >= contrast(rgb(DARK_INK), rgb(bg_hex)) ? LIGHT_INK : DARK_INK
  end

  def default_accent(bg_hex)
    luminance(rgb(bg_hex)) > 0.35 ? mix(bg_hex, "#000000", 0.45) : "#c9a227"
  end

  def seed_for(book) = Zlib.crc32("#{book.title}|#{book.isbn13}")

  def rgb(hex) = hex.delete("#").scan(/../).map { |c| c.to_i(16) }
  def hex(color) = format("#%02x%02x%02x", *color.map { |c| c.round.clamp(0, 255) })
  def mix(a, b, t) = hex(rgb(a).zip(rgb(b)).map { |x, y| x + (y - x) * t })
  def distance(a, b) = Math.sqrt(a.zip(b).sum { |x, y| (x - y)**2 })

  def saturation(color)
    max, min = color.max, color.min
    max.zero? ? 0 : (max - min) / max.to_f
  end

  def luminance(color)
    r, g, b = color.map do |v|
      c = v / 255.0
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055)**2.4
    end
    0.2126 * r + 0.7152 * g + 0.0722 * b
  end

  def contrast(a, b)
    la, lb = luminance(a), luminance(b)
    (([ la, lb ].max + 0.05) / ([ la, lb ].min + 0.05)).round(2)
  end
end
