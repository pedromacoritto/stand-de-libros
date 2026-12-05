class UserBooksController < InertiaController
  # POST /user_books { source, external_id, shelf_id }
  # Los datos del libro se vuelven a pedir a la fuente: no se confía en lo que manda el navegador.
  def create
    shelf = Current.user.room.shelves.find(params.require(:shelf_id))
    book = find_or_import_book(params.require(:source), params.require(:external_id))

    unless book
      return redirect_to root_path, alert: "No pudimos traer los datos de ese libro. Prueba de nuevo."
    end

    user_book = Current.user.user_books.find_or_initialize_by(book: book)
    if user_book.persisted?
      redirect_to root_path, alert: "«#{book.title}» ya está en tu estantería."
    else
      user_book.update!(shelf: shelf)
      redirect_to root_path, notice: "«#{book.title}» colocado en la balda."
    end
  end

  # PATCH /user_books/:id { status, progress, favorite, rating, note }
  def update
    user_book = Current.user.user_books.find(params[:id])

    if user_book.update(user_book_params)
      redirect_to root_path, status: :see_other
    else
      redirect_to root_path, status: :see_other, inertia: { errors: user_book.errors }
    end
  end

  # PATCH /user_books/:id/move { shelf_id, position }
  def move
    user_book = Current.user.user_books.find(params[:id])
    shelf = Current.user.room.shelves.find(params.require(:shelf_id))
    user_book.move_to!(shelf, params.require(:position))

    redirect_to root_path, status: :see_other
  end

  def destroy
    Current.user.user_books.find(params[:id]).destroy
    redirect_to root_path, status: :see_other
  end

  private
    def user_book_params
      params.permit(:status, :progress, :favorite, :rating, :note)
    end

    def find_or_import_book(source, external_id)
      existing = Book.find_by(source: source, external_id: external_id)
      return existing if existing

      data = BookSearch.lookup(source, external_id)
      return unless data && data[:title].present?

      (data[:isbn13].present? && Book.find_by(isbn13: data[:isbn13])) ||
        Book.create!(data.slice(:source, :external_id, :title, :authors, :pages, :isbn13, :cover_url, :height_mm, :thickness_mm))
    rescue ActiveRecord::RecordNotUnique
      Book.find_by(source: source, external_id: external_id)
    end
end
