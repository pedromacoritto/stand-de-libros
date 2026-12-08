# frozen_string_literal: true

class InertiaController < ApplicationController
  # Datos compartidos con todas las páginas Inertia
  inertia_share current_user: -> { Current.user&.as_json(only: %i[id email_address scene_version progression]) },
                progress: -> { Current.user&.progression_state&.badge },
                flash: -> { flash.to_hash.slice("notice", "alert", "celebration") }

  private
    # Recalcula XP, logros y nivel; si hay algo nuevo, se celebra en pantalla tras la redirección
    def track_progress!
      celebration = Current.user.progression_state.sync!
      flash[:celebration] = celebration if celebration
    end
end
