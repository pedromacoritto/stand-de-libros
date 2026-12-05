# Vista de solo lectura de una pared compartida: /s/:token
class PublicRoomsController < InertiaController
  allow_unauthenticated_access

  def show
    room = Room.find_by!(share_token: params[:token], public: true)

    render inertia: "rooms/public", props: {
      room: WallSerializer.new(room, public: true).room
    }
  end
end
