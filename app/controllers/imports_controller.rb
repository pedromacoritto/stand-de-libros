class ImportsController < InertiaController
  MAX_SIZE = 5.megabytes

  # POST /imports { file } — CSV exportado de Goodreads
  def create
    file = params.require(:file)
    if file.size > MAX_SIZE
      return redirect_back_or_to root_path, alert: "El archivo pesa demasiado (máximo 5 MB)."
    end

    result = GoodreadsImport.new(Current.user, file).call
    track_progress!
    message = "Importados #{result.imported} libros a la pila del suelo."
    message += " #{result.skipped} ya estaban o venían vacíos." if result.skipped.positive?
    message += " #{result.errors} no se pudieron importar." if result.errors.positive?
    redirect_back_or_to root_path, notice: message
  rescue GoodreadsImport::InvalidFile => e
    redirect_back_or_to root_path, alert: e.message
  end
end
