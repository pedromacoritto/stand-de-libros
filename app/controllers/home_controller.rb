class HomeController < InertiaController
  def index
    render inertia: "home/index", props: {
      styles: %w[moderno rustico clasico]
    }
  end
end
