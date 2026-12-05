class HomeController < InertiaController
  def index
    room = Current.user.room

    render inertia: "home/index", props: {
      styles: Room::STYLES,
      room: room_props(room)
    }
  end

  private
    def room_props(room)
      shelves = room.shelves.includes(user_books: :book)

      {
        id: room.id, name: room.name, style: room.style,
        bookcases: room.bookcases.map do |bookcase|
          {
            id: bookcase.id,
            shelves: shelves.select { |s| s.bookcase_id == bookcase.id }.map do |shelf|
              { id: shelf.id, books: shelf.user_books.map { |ub| user_book_props(ub) } }
            end
          }
        end
      }
    end

    def user_book_props(user_book)
      user_book.book.as_spine_json.merge(
        id: user_book.id, book_id: user_book.book_id, status: user_book.status,
        progress: user_book.progress, favorite: user_book.favorite,
        rating: user_book.rating, note: user_book.note
      )
    end
end
