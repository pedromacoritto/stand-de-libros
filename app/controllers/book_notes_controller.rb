# Apuntes de un libro (notas y citas) y su diario de lectura, en JSON para el panel del libro.
class BookNotesController < InertiaController
  before_action :set_user_book, only: %i[index create]
  before_action :set_note, only: %i[update destroy]

  # GET /user_books/:user_book_id/notes
  def index
    render json: ReadingJournal.new(@user_book)
  end

  # POST /user_books/:user_book_id/notes { kind, body, page }
  def create
    note = @user_book.book_notes.new(note_params)
    if note.save
      track_progress!
      render json: note, status: :created
    else
      render json: { errors: note.errors.to_hash(true).transform_values(&:first) }, status: :unprocessable_content
    end
  end

  # PATCH /book_notes/:id
  def update
    if @note.update(note_params)
      render json: @note
    else
      render json: { errors: @note.errors.to_hash(true).transform_values(&:first) }, status: :unprocessable_content
    end
  end

  def destroy
    @note.destroy
    head :no_content
  end

  private
    def set_user_book
      @user_book = Current.user.user_books.find(params[:user_book_id])
    end

    def set_note
      @note = BookNote.joins(:user_book).where(user_books: { user_id: Current.user.id }).find(params[:id])
    end

    def note_params
      params.permit(:kind, :body, :page)
    end
end
