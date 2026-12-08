class ReadingGoalsController < InertiaController
  # POST /reading_goals { year, target } — crea o actualiza el reto de ese año
  def create
    goal = Current.user.reading_goals.find_or_initialize_by(year: params.require(:year).to_i)
    goal.target = params.require(:target)

    if goal.save
      track_progress!
      redirect_to stats_path(year: goal.year), notice: "Reto guardado: #{goal.target} libros en #{goal.year}."
    else
      redirect_to stats_path(year: goal.year), inertia: { errors: goal.errors }
    end
  end

  def destroy
    goal = Current.user.reading_goals.find(params[:id])
    goal.destroy
    redirect_to stats_path(year: goal.year), status: :see_other
  end
end
