# Preferencias del perfil que no dependen de una pared concreta (versión visual, modo de progresión)
class PreferencesController < InertiaController
  def update
    user = Current.user
    if user.update(params.permit(:scene_version, :progression))
      if user.saved_change_to_progression?
        progression = user.progression_state
        progression.sync!
        # Al pasar a niveles, las paredes se ajustan a lo desbloqueado (solo se quita lo que está vacío)
        progression.grow_rooms!(prune: true) unless progression.free?
        flash[:notice] = progression.free? ? "Modo libre: todo desbloqueado." : "Modo niveles: nivel #{user.level}."
      end
      redirect_back_or_to root_path, status: :see_other
    else
      redirect_back_or_to root_path, status: :see_other, alert: user.errors.full_messages.to_sentence
    end
  end
end
