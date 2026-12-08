class RoomsController < InertiaController
  def create
    progression = Current.user.progression_state
    if Current.user.rooms.count >= progression.walls_allowed
      return redirect_back_or_to root_path, alert: "Sigue leyendo para desbloquear otra pared."
    end

    room = Room.create_with_bookcase!(Current.user, name: params[:name].presence || "Nueva pared")
    redirect_to root_path(room_id: room.id), notice: "Pared «#{room.name}» creada."
  rescue ActiveRecord::RecordInvalid => e
    redirect_back_or_to root_path, alert: e.record.errors.full_messages.to_sentence
  end

  def update
    room = Current.user.rooms.find(params[:id])
    progression = Current.user.progression_state
    attrs = params.permit(:style, :name, :public, decor: [])

    if attrs[:style] && !progression.style_allowed?(attrs[:style])
      return redirect_to root_path(room_id: room.id), status: :see_other, alert: "Ese estilo aún está bloqueado."
    end
    # La decoración bloqueada se ignora (no es un error: el menú ya la muestra con candado)
    attrs[:decor] = attrs[:decor].select { |d| d.blank? || progression.decor_allowed?(d) } if attrs[:decor]

    if room.update(attrs)
      resize_room(room, progression) if params.key?(:modules) || params.key?(:loft)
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

  private
    # Modo libre: el usuario elige cuántos módulos tiene la pared y si lleva altillo.
    # (En modo niveles la pared crece sola al subir de nivel.)
    def resize_room(room, progression)
      return unless progression.free?

      current = room.structure
      modules = (params[:modules].presence || current[:ground].size).to_i.clamp(1, Room::MAX_MODULES)
      loft = params.key?(:loft) ? ActiveModel::Type::Boolean.new.cast(params[:loft]) : current[:loft].any?
      layout = {
        ground: Array.new(modules) { |i| current[:ground][i] || Room::SHELVES_PER_MODULE },
        loft: loft ? Array.new([ modules, Room::MAX_LOFT_MODULES ].min, Room::LOFT_SHELVES) : []
      }
      in_pile = Current.user.user_books.in_pile.count
      room.build_structure!(layout, prune: :force)
      moved = Current.user.user_books.in_pile.count - in_pile
      renumber_pile
      flash[:notice] = "#{moved} #{moved == 1 ? "libro pasó" : "libros pasaron"} a la pila del suelo." if moved.positive?
    end

    def renumber_pile
      Current.user.user_books.in_pile.order(:position, :id).each_with_index do |ub, i|
        ub.update_column(:position, i) if ub.position != i
      end
    end
end
