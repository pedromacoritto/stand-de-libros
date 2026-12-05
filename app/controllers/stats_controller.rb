class StatsController < InertiaController
  def show
    year = params[:year].to_i.between?(2000, 2100) ? params[:year].to_i : Date.current.year
    render inertia: "stats/index", props: { stats: ReadingStats.new(Current.user, year).to_h }
  end
end
