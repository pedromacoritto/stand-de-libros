class RoomsController < InertiaController
  def update
    room = Current.user.room

    if room.update(params.permit(:style))
      redirect_to root_path
    else
      redirect_to root_path, alert: "Ese estilo no existe."
    end
  end
end
