class BooksController < ApplicationController
  # Las portadas también se ven en las paredes públicas
  allow_unauthenticated_access only: :cover
  rate_limit to: 30, within: 1.minute, only: :search, with: -> { render json: { error: "Demasiadas búsquedas" }, status: :too_many_requests }

  # GET /books/search?q=... (JSON para el buscador)
  def search
    key = [ "book_search", params[:q].to_s.strip.downcase ]
    results = Rails.cache.read(key)

    unless results
      results = BookSearch.search(params[:q])
      # Solo se cachean resultados con contenido, para no guardar un fallo temporal
      Rails.cache.write(key, results, expires_in: 12.hours) if results.any?
    end

    render json: { results: results }
  end

  # GET /books/:id/cover: la portada servida desde nuestro dominio (la vista 3D la usa como textura)
  def cover
    book = Book.find(params[:id])
    cached = Rails.cache.fetch([ "book_cover", book.id, book.cover_url ], expires_in: 7.days, skip_nil: true) do
      found = CoverFetcher.fetch(book.cover_url)
      found && { data: found.data, type: found.type }
    end
    return head :not_found unless cached

    expires_in 7.days, public: true
    send_data cached[:data], type: cached[:type], disposition: "inline"
  end
end
