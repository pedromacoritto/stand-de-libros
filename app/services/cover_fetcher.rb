require "net/http"

# Descarga la portada de un libro desde su origen (Google Books u Open Library) para servirla
# desde nuestro dominio. La vista 3D la necesita así: WebGL no puede usar imágenes de otro dominio
# que no manden cabeceras CORS. Solo se aceptan esos orígenes (y sus redirecciones conocidas).
module CoverFetcher
  HOSTS = [
    /\Abooks\.google\.com\z/, /\A[\w-]+\.googleusercontent\.com\z/,
    /\Acovers\.openlibrary\.org\z/, /\A([\w-]+\.)*archive\.org\z/
  ].freeze
  TYPES = %w[image/jpeg image/png image/webp image/gif].freeze
  MAX_BYTES = 2.megabytes

  Cover = Struct.new(:data, :type)

  module_function

  def allowed?(url)
    uri = URI(url.to_s)
    %w[http https].include?(uri.scheme) && HOSTS.any? { |re| re.match?(uri.host.to_s) }
  rescue URI::InvalidURIError
    false
  end

  # Devuelve un Cover o nil si no se pudo traer una imagen válida
  def fetch(url, limit: 3)
    return if limit.zero? || !allowed?(url)

    uri = URI(url)
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 3, read_timeout: 8) do |http|
      http.get(uri.request_uri, "User-Agent" => "StandDeLibros/1.0")
    end
    case response
    when Net::HTTPRedirection then fetch(URI.join(url, response["location"]).to_s, limit: limit - 1)
    when Net::HTTPSuccess
      type = response.content_type.to_s.downcase
      body = response.body.to_s
      # Google Books devuelve un GIF de 1 px ("image not available") cuando no tiene portada
      Cover.new(body, type) if TYPES.include?(type) && body.bytesize.between?(200, MAX_BYTES)
    end
  rescue StandardError => e
    Rails.logger.warn("CoverFetcher: #{e.class}: #{e.message}")
    nil
  end
end
