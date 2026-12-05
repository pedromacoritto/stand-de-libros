class BooksController < ApplicationController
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
end
