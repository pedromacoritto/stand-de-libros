class HomeController < InertiaController
  def index
    user = Current.user
    room = params[:room_id] ? user.rooms.find(params[:room_id]) : user.room
    serializer = WallSerializer.new(room)

    render inertia: "home/index", props: {
      styles: Room::STYLES,
      rooms: user.rooms.order(:id).map { |r| { id: r.id, name: r.name } },
      room: serializer.room,
      pile: serializer.pile(user),
      progression: user.progression_state.wall_props
    }
  end
end
