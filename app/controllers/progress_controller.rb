# Mi progreso: nivel, lo que se desbloquea, logros y rachas
class ProgressController < InertiaController
  def show
    progression = Current.user.progression_state
    progression.sync!
    render inertia: "progress/index", props: { progress: progression.details }
  end
end
