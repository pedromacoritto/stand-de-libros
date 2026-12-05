class RegistrationsController < InertiaController
  allow_unauthenticated_access
  rate_limit to: 10, within: 3.minutes, only: :create, with: -> { redirect_to new_registration_path, alert: "Demasiados intentos. Prueba más tarde." }

  def new
    render inertia: "auth/register"
  end

  def create
    user = User.new(registration_params)

    if user.save
      start_new_session_for user
      redirect_to root_path, notice: "¡Bienvenido! Tu estantería está lista."
    else
      redirect_to new_registration_path, inertia: { errors: user.errors }
    end
  end

  private
    def registration_params
      params.permit(:email_address, :password, :password_confirmation)
    end
end
