require "csv"

# Importa la exportación CSV de Goodreads (My Books > Import and export).
# Los libros nuevos van a la pila de pendientes del suelo; los que ya tienes se saltan.
class GoodreadsImport
  MAX_ROWS = 5_000
  STATUS = { "read" => :leido, "currently-reading" => :leyendo, "to-read" => :por_leer }.freeze

  Result = Struct.new(:imported, :skipped, :errors, keyword_init: true)

  class InvalidFile < StandardError; end

  def initialize(user, io)
    @user = user
    @io = io
  end

  def call
    content = String.new(@io.read, encoding: Encoding::UTF_8).delete_prefix("﻿")
    raise InvalidFile, "El archivo no está en UTF-8" unless content.valid_encoding?

    rows = CSV.parse(content, headers: true, liberal_parsing: true)
    raise InvalidFile, "No parece una exportación de Goodreads" unless rows.headers.include?("Title") && rows.headers.include?("Book Id")
    raise InvalidFile, "El archivo tiene más de #{MAX_ROWS} libros" if rows.size > MAX_ROWS

    result = Result.new(imported: 0, skipped: 0, errors: 0)
    rows.each do |row|
      import_row(row) ? result.imported += 1 : result.skipped += 1
    rescue ActiveRecord::RecordInvalid
      result.errors += 1
    end
    result
  rescue CSV::MalformedCSVError, ArgumentError, Encoding::CompatibilityError
    raise InvalidFile, "No se pudo leer el CSV"
  end

  private
    def import_row(row)
      title = row["Title"].to_s.strip
      return false if title.blank?

      book = find_or_create_book(row, title)
      return false if @user.user_books.exists?(book: book)

      @user.user_books.create!(
        book: book, shelf: nil,
        status: STATUS.fetch(row["Exclusive Shelf"].to_s, :por_leer),
        rating: row["My Rating"].to_i.between?(1, 5) ? row["My Rating"].to_i : nil,
        note: row["My Review"].presence&.truncate(5_000),
        finished_at: parse_date(row["Date Read"])
      )
      true
    end

    def find_or_create_book(row, title)
      isbn13 = clean_isbn(row["ISBN13"])
      existing = (isbn13 && Book.find_by(isbn13: isbn13)) || Book.find_by(source: "goodreads", external_id: row["Book Id"].to_s)
      return existing if existing

      authors = [ row["Author"], *row["Additional Authors"].to_s.split(",") ].map { |a| a.to_s.strip }.compact_blank
      Book.create!(
        source: "goodreads", external_id: row["Book Id"].to_s, title: title, authors: authors,
        isbn13: isbn13, pages: row["Number of Pages"].to_i.nonzero?, publisher: row["Publisher"].presence,
        # Las estanterías de Goodreads a menudo son géneros ("fantasy, to-read"): se aprovechan
        genres: Genres.from(row["Bookshelves"].to_s.split(",")),
        cover_url: (isbn13 && "https://covers.openlibrary.org/b/isbn/#{isbn13}-M.jpg"),
        # Color de paleta mientras SpineDesignJob descarga la portada en segundo plano
        spine_color: SpineColor.fallback_for(title)
      )
    end

    # Goodreads usa AAAA/MM/DD
    def parse_date(value)
      Date.strptime(value.to_s.strip, "%Y/%m/%d") if value.present?
    rescue Date::Error
      nil
    end

    # Goodreads exporta los ISBN como ="9780000000000"
    def clean_isbn(value)
      digits = value.to_s.gsub(/[^\dX]/i, "")
      digits.length == 13 ? digits : nil
    end
end
