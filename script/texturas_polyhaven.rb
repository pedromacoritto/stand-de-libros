#!/usr/bin/env ruby
# frozen_string_literal: true

# Descarga texturas escaneadas de Poly Haven (CC0) para la vista 3D.
#
#   ruby script/texturas_polyhaven.rb           # resolución 1k (recomendada, ~6 MB en total)
#   ruby script/texturas_polyhaven.rb 2k        # más detalle, ~4 veces más peso
#   ruby script/texturas_polyhaven.rb --forzar  # vuelve a descargar aunque ya existan
#
# Guarda color, relieve (normal OpenGL) y rugosidad de cada material en
# app/frontend/assets/textures/scan/ y un manifest.json con el tamaño real de cada textura.
# La escena 3D los usa en cuanto existen; si no hay ninguno, sigue con las texturas generadas.
# Las texturas son CC0: se pueden subir al repo sin problema.

require "fileutils"
require "json"
require "net/http"
require "uri"

API = ENV.fetch("POLYHAVEN_API", "https://api.polyhaven.com")
DL = ENV.fetch("POLYHAVEN_DL", "https://dl.polyhaven.org/file/ph-assets/Textures")
OUT = File.expand_path("../app/frontend/assets/textures/scan", __dir__)
USER_AGENT = "stand-de-libros texture script"

# Cada hueco prueba sus candidatos en orden y se queda con el primero que exista.
# El color de cada estilo se aplica encima en el navegador, así que una buena madera sirve para todos.
SLOTS = {
  "madera" => %w[fine_grained_wood oak_veneer_01 wood_table_001],
  "suelo_tablas" => %w[wood_floor laminate_floor_02 wood_floor_deck],
  "suelo_parquet" => %w[herringbone_parquet wood_floor],
  "suelo_cemento" => %w[concrete_floor_02 concrete_floor_worn_001 concrete_floor_painted],
  "pared_yeso" => %w[painted_plaster_wall beige_wall_001 plastered_wall_02],
  "pared_ladrillo" => %w[red_brick_03 red_brick brick_wall_001],
  "pared_cemento" => %w[concrete_wall_008 concrete_wall_004 concrete_wall_001],
  "pared_paneles" => %w[wood_planks dark_wooden_planks brown_planks_03]
}.freeze

# Mapas que usamos: nombre en la API de Poly Haven -> sufijo del archivo
MAPS = { "Diffuse" => "diff", "nor_gl" => "nor", "Rough" => "rough" }.freeze

def get(url, limit = 5)
  raise "Demasiadas redirecciones: #{url}" if limit.zero?

  uri = URI(url)
  Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 15, read_timeout: 60) do |http|
    response = http.get(uri.request_uri, "User-Agent" => USER_AGENT)
    case response
    when Net::HTTPSuccess then response.body
    when Net::HTTPRedirection then get(URI.join(url, response["location"]).to_s, limit - 1)
    end
  end
end

def json(url)
  body = get(url)
  body && JSON.parse(body)
rescue JSON::ParserError
  nil
end

# URL de un mapa: primero por la API; si cambia el formato, por la ruta habitual de descarga
def map_url(files, asset, map, suffix, res)
  url = files&.dig(map, res, "jpg", "url")
  url || "#{DL}/jpg/#{res}/#{asset}/#{asset}_#{suffix == 'nor' ? 'nor_gl' : suffix}_#{res}.jpg"
end

res = ARGV.find { |a| a.match?(/\A\d+k\z/) } || "1k"
force = ARGV.include?("--forzar")
FileUtils.mkdir_p(OUT)
manifest_path = File.join(OUT, "manifest.json")
manifest = File.exist?(manifest_path) ? JSON.parse(File.read(manifest_path)) : {}

SLOTS.each do |slot, candidates|
  done = MAPS.values.all? { |s| File.exist?(File.join(OUT, "#{slot}_#{s}.jpg")) }
  if done && !force && manifest[slot]
    puts "✓ #{slot}: ya descargada (#{manifest[slot]['asset']})"
    next
  end

  chosen = candidates.find do |asset|
    info = json("#{API}/info/#{asset}")
    next false unless info

    files = json("#{API}/files/#{asset}")
    images = MAPS.to_h { |map, suffix| [ suffix, get(map_url(files, asset, map, suffix, res)) ] }
    next false if images.values.any?(&:nil?)

    images.each { |suffix, data| File.binwrite(File.join(OUT, "#{slot}_#{suffix}.jpg"), data) }
    # Tamaño real de la textura en metros (Poly Haven lo da en mm); si no lo trae, 2 m
    width_mm, height_mm = info["dimensions"]
    manifest[slot] = {
      "asset" => asset, "name" => info["name"] || asset, "resolution" => res,
      "size_m" => [ (width_mm || 2000) / 1000.0, (height_mm || width_mm || 2000) / 1000.0 ],
      "url" => "https://polyhaven.com/a/#{asset}", "license" => "CC0"
    }
    true
  rescue StandardError => e
    warn "  #{asset}: #{e.class} #{e.message}"
    false
  end

  if chosen
    puts "✓ #{slot}: #{chosen}"
  else
    warn "✗ #{slot}: no se pudo descargar ninguna de #{candidates.join(', ')}"
  end
end

File.write(manifest_path, JSON.pretty_generate(manifest) + "\n")
total = Dir[File.join(OUT, "*.jpg")].sum { |f| File.size(f) }
puts "\nListo: #{manifest.size}/#{SLOTS.size} materiales en #{OUT} (#{(total / 1_048_576.0).round(1)} MB)."
puts "Reinicia bin/dev y elige la versión 3D para verlas." if manifest.any?
