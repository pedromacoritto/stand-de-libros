# frozen_string_literal: true

class InertiaController < ApplicationController
  # Datos compartidos con todas las páginas Inertia
  inertia_share current_user: -> { Current.user&.as_json(only: %i[id email_address scene_version]) },
                flash: -> { flash.to_hash.slice("notice", "alert") }
end
