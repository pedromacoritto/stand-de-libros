class PasswordsController < InertiaController
  allow_unauthenticated_access
  before_action :set_user_by_token, only: %i[ edit update ]
  rate_limit to: 10, within: 3.minutes, only: :create, with: -> { redirect_to new_password_path, alert: "Demasiados intentos. Prueba más tarde." }

  def new
    render inertia: "passwords/new"
  end

  def create
    if user = User.find_by(email_address: params[:email_address])
      PasswordsMailer.reset(user).deliver_later
    end

    redirect_to new_session_path, notice: "Si existe una cuenta con ese email, te enviamos las instrucciones para cambiar la contraseña."
  end

  def edit
    render inertia: "passwords/edit", props: { token: params[:token] }
  end

  def update
    if @user.update(params.permit(:password, :password_confirmation))
      @user.sessions.destroy_all
      redirect_to new_session_path, notice: "Tu contraseña se ha cambiado."
    else
      redirect_to edit_password_path(params[:token]), alert: "Las contraseñas no coinciden o tienen menos de 8 caracteres."
    end
  end

  private
    def set_user_by_token
      @user = User.find_by_password_reset_token!(params[:token])
    rescue ActiveSupport::MessageVerifier::InvalidSignature
      redirect_to new_password_path, alert: "El enlace para cambiar la contraseña no es válido o ha caducado."
    end
end
