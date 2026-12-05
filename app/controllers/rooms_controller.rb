class RoomsController < InertiaController
  def create
    room = Room.create_with_bookcase!(Current.user, name: params[:name].presence || "Nueva pared")
    redirect_to root_path(room_id: room.id), notice: "Pared «#{room.name}» creada."
  rescue ActiveRecord::RecordInvalid => e
    redirect_back_or_to root_path, alert: e.record.errors.full_messages.to_sentence
  end

  def update
    room = Current.user.rooms.find(params[:id])

    if room.update(params.permit(:style, :name, :public, decor: []))
      redirect_to root_path(room_id: room.id), status: :see_other
    else
      redirect_to root_path(room_id: room.id), status: :see_other, alert: room.errors.full_messages.to_sentence
    end
  end

  # Los libros de una pared borrada vuelven a la pila de pendientes
  def destroy
    rooms = Current.user.rooms
    if rooms.count == 1
      return redirect_back_or_to root_path, alert: "No puedes borrar tu única pared."
    end

    rooms.find(params[:id]).destroy!
    redirect_to root_path, status: :see_other, notice: "Pared borrada. Sus libros están en la pila del suelo."
  end
end
