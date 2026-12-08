require "net/http"

# Busca libros en Google Books y, si no hay resultados, en Open Library.
# Devuelve hashes con los datos normalizados; no guarda nada en la base de datos.
class BookSearch
  GOOGLE_URL = "https://www.googleapis.com/books/v1/volumes".freeze
  OPEN_LIBRARY_URL = "https://openlibrary.org/search.json".freeze
  ISBN_PATTERN = /\A(97[89])?\d{9}[\dX]\z/i

  class Error < StandardError; end

  def self.search(query) = new.search(query)
  def self.lookup(source, external_id) = new.lookup(source, external_id)

  def search(query)
    query = query.to_s.strip
    return [] if query.length < 2

    results = google_search(query)
    results = open_library_search(query) if results.empty?
    results
  end

  # Datos completos de un resultado elegido (con medidas cuando la fuente las tiene)
  def lookup(source, external_id)
    case source
    when "google"
      volume = get_json(URI("#{GOOGLE_URL}/#{CGI.escape(external_id)}").tap { |u| u.query = key_param })
      volume && from_google(volume)
    when "open_library"
      open_library_search(external_id, isbn: true).first
    end
  end

  private
    def google_search(query)
      q = isbn?(query) ? "isbn:#{normalize_isbn(query)}" : query
      uri = URI(GOOGLE_URL)
      uri.query = URI.encode_www_form({ q: q, maxResults: 12, printType: "books" }.merge(key_hash))
      Array(get_json(uri)&.dig("items")).map { |item| from_google(item) }
    rescue Error
      []
    end

    def open_library_search(query, isbn: isbn?(query))
      uri = URI(OPEN_LIBRARY_URL)
      params = { fields: "key,title,author_name,number_of_pages_median,isbn,cover_i,publisher,subject", limit: 12 }
      params[isbn ? :isbn : :q] = isbn ? normalize_isbn(query) : query
      uri.query = URI.encode_www_form(params)
      Array(get_json(uri)&.dig("docs")).filter_map { |doc| from_open_library(doc) }
    rescue Error
      []
    end

    def from_google(item)
      info = item["volumeInfo"] || {}
      ids = Array(info["industryIdentifiers"])
      isbn13 = ids.find { |i| i["type"] == "ISBN_13" }&.dig("identifier")
      cover = info.dig("imageLinks", "thumbnail") || info.dig("imageLinks", "smallThumbnail")

      {
        source: "google", external_id: item["id"], title: info["title"].to_s,
        authors: Array(info["authors"]), pages: info["pageCount"], isbn13: isbn13,
        publisher: info["publisher"].presence,
        genres: Genres.from(info["categories"]),
        cover_url: cover&.sub(/\Ahttp:/, "https:"),
        height_mm: cm_to_mm(info.dig("dimensions", "height")),
        thickness_mm: cm_to_mm(info.dig("dimensions", "thickness"))
      }
    end

    def from_open_library(doc)
      isbns = Array(doc["isbn"])
      isbn = isbns.find { |i| i.length == 13 } || isbns.first
      return unless isbn

      {
        source: "open_library", external_id: isbn, title: doc["title"].to_s,
        authors: Array(doc["author_name"]), pages: doc["number_of_pages_median"],
        isbn13: (isbn if isbn.length == 13),
        cover_url: (doc["cover_i"] && "https://covers.openlibrary.org/b/id/#{doc["cover_i"]}-M.jpg"),
        publisher: Array(doc["publisher"]).first,
        genres: Genres.from(Array(doc["subject"]).first(15)),
        height_mm: nil, thickness_mm: nil
      }
    end

    # "24.00 cm" -> 240
    def cm_to_mm(value)
      return if value.blank?

      number = value.to_s[/[\d.]+/]&.to_f
      return unless number&.positive?

      value.to_s.include?("mm") ? number.round : (number * 10).round
    end

    def isbn?(query) = normalize_isbn(query).match?(ISBN_PATTERN)
    def normalize_isbn(query) = query.to_s.delete("- ")

    def key_hash
      key = ENV["GOOGLE_BOOKS_API_KEY"].presence || Rails.application.credentials.dig(:google_books, :api_key)
      key ? { key: key } : {}
    end

    def key_param = key_hash.any? ? URI.encode_www_form(key_hash) : nil

    def get_json(uri)
      response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 3, read_timeout: 5) do |http|
        http.get(uri.request_uri, "Accept" => "application/json", "User-Agent" => "StandDeLibros/1.0")
      end
      raise Error, "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)

      JSON.parse(response.body)
    rescue Timeout::Error, SocketError, SystemCallError, OpenSSL::SSL::SSLError, JSON::ParserError => e
      raise Error, e.message
    end
end
