# Preferencias del perfil que no dependen de una pared concreta (p. ej. la versión visual)
class PreferencesController < InertiaController
  def update
    if Current.user.update(params.permit(:scene_version))
      redirect_back_or_to root_path, status: :see_other
    else
      redirect_back_or_to root_path, status: :see_other, alert: Current.user.errors.full_messages.to_sentence
    end
  end
end
