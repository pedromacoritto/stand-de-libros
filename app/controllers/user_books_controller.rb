class UserBooksController < InertiaController
  before_action :set_user_book, only: %i[update move destroy spine_photo destroy_spine_photo]

  # POST /user_books { source, external_id, shelf_id }
  # Los datos del libro se vuelven a pedir a la fuente: no se confía en lo que manda el navegador.
  def create
    shelf = Current.user.room_shelves.find(params.require(:shelf_id))
    book = find_or_import_book(params.require(:source), params.require(:external_id))

    unless book
      return redirect_back_or_to root_path, alert: "No pudimos traer los datos de ese libro. Prueba de nuevo."
    end

    user_book = Current.user.user_books.find_or_initialize_by(book: book)
    if user_book.persisted?
      redirect_back_or_to root_path, alert: "«#{book.title}» ya está en tu estantería."
    elsif shelf.fits?(user_book)
      user_book.update!(shelf: shelf)
      redirect_back_or_to root_path, notice: "«#{book.title}» colocado en la balda."
    else
      # Nunca se impide guardar un libro: si no cabe, va a la pila del suelo
      user_book.save!
      redirect_back_or_to root_path, notice: "«#{book.title}» no cabe en esa balda: lo dejamos en la pila del suelo."
    end
  end

  # PATCH /user_books/:id { status, progress, current_page, total_pages, favorite, rating, note }
  def update
    @user_book.assign_attributes(user_book_params)
    reading = @user_book.will_save_change_to_status? || @user_book.will_save_change_to_progress? || @user_book.will_save_change_to_current_page?
    if @user_book.save
      ReadingDay.mark!(Current.user) if reading && !@user_book.por_leer?
      track_progress!
      redirect_back_or_to root_path, status: :see_other
    else
      redirect_back_or_to root_path, status: :see_other, inertia: { errors: @user_book.errors }
    end
  end

  # PATCH /user_books/:id/move { shelf_id, position } — shelf_id vacío o 0 = pila del suelo
  def move
    shelf = params[:shelf_id].to_i.zero? ? nil : Current.user.room_shelves.find(params[:shelf_id])
    if shelf && shelf != @user_book.shelf && !shelf.fits?(@user_book)
      @user_book.move_to!(nil, Current.user.user_books.in_pile.count)
      return redirect_back_or_to root_path, status: :see_other, notice: "«#{@user_book.book.title}» no cabe en esa balda: lo dejamos en la pila del suelo."
    end
    @user_book.move_to!(shelf, params.require(:position))

    redirect_back_or_to root_path, status: :see_other
  end

  # POST /user_books/:id/spine_photo { spine_photo }
  def spine_photo
    @user_book.spine_photo.attach(params.require(:spine_photo))

    if @user_book.save
      redirect_back_or_to root_path, status: :see_other, notice: "Foto del lomo guardada."
    else
      @user_book.spine_photo.purge
      redirect_back_or_to root_path, status: :see_other, inertia: { errors: @user_book.errors }
    end
  end

  def destroy_spine_photo
    @user_book.spine_photo.purge_later
    redirect_back_or_to root_path, status: :see_other
  end

  def destroy
    @user_book.destroy
    redirect_back_or_to root_path, status: :see_other
  end

  private
    def set_user_book
      @user_book = Current.user.user_books.find(params[:id])
    end

    def user_book_params
      params.permit(:status, :progress, :current_page, :total_pages, :favorite, :rating, :note)
    end

    def find_or_import_book(source, external_id)
      existing = Book.find_by(source: source, external_id: external_id)
      return existing if existing

      data = BookSearch.lookup(source, external_id)
      return unless data && data[:title].present?

      (data[:isbn13].present? && Book.find_by(isbn13: data[:isbn13])) ||
        Book.create!(data.slice(:source, :external_id, :title, :authors, :pages, :isbn13, :publisher, :cover_url, :height_mm, :thickness_mm, :genres))
    rescue ActiveRecord::RecordNotUnique
      Book.find_by(source: source, external_id: external_id)
    end
end
