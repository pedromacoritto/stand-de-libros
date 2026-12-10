# Convierte una pared (y la pila de pendientes) en los props que usa Vue.
# Con `public: true` omite los datos privados (notas).
class WallSerializer
  include Rails.application.routes.url_helpers

  def initialize(room, public: false)
    @room = room
    @public = public
  end

  def room
    shelves = @room.shelves.includes(user_books: [ :book, { spine_photo_attachment: :blob } ])
    progression = @room.user.progression_state

    {
      id: @room.id, name: @room.name, style: @room.style, scene_version: @room.user.scene_version,
      public: @room.public, share_token: (@room.share_token unless @public),
      # La decoración bloqueada (p. ej. al pasar de modo libre a niveles) se guarda pero no se muestra
      decor: @room.decor.select { |d| progression.decor_allowed?(d) },
      bookcases: @room.bookcases.map do |bookcase|
        {
          id: bookcase.id, tier: bookcase.tier,
          shelves: shelves.select { |s| s.bookcase_id == bookcase.id }.map do |shelf|
            { id: shelf.id, books: shelf.user_books.map { |ub| user_book(ub) } }
          end
        }
      end
    }
  end

  def pile(user)
    user.user_books.in_pile.order(:position)
        .includes(:book, spine_photo_attachment: :blob).map { |ub| user_book(ub) }
  end

  private
    def user_book(user_book)
      props = user_book.book.as_spine_json.merge(
        id: user_book.id, book_id: user_book.book_id, status: user_book.status,
        progress: user_book.progress, favorite: user_book.favorite, rating: user_book.rating,
        spine_photo_url: spine_photo_url(user_book)
      )
      return props if @public

      props.merge(
        note: user_book.note, current_page: user_book.current_page, total_pages: user_book.total_pages,
        pages_total: user_book.pages_total, notes_count: user_book.book_notes_count
      )
    end

    def spine_photo_url(user_book)
      return unless user_book.spine_photo.attached?

      rails_representation_path(user_book.spine_photo.variant(:spine), only_path: true)
    end
end
