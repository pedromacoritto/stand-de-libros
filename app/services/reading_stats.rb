# Estadísticas de lectura de un usuario para un año
class ReadingStats
  MONTHS = %w[Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic].freeze

  def initialize(user, year)
    @user = user
    @year = year
  end

  def to_h
    {
      year: @year,
      years: available_years,
      read_count: read.size,
      pages_read: read.sum { |ub| ub.pages_total.to_i },
      average_rating: average_rating,
      favorites: read.count(&:favorite),
      by_month: by_month,
      by_status: by_status,
      top_authors: top_authors,
      longest: longest,
      reading_now: reading_now,
      goal: goal
    }
  end

  private
    def read
      @read ||= @user.user_books.leido.where(finished_at: Date.new(@year).all_year).includes(:book).order(:finished_at).to_a
    end

    def average_rating
      rated = read.filter_map(&:rating)
      rated.any? ? (rated.sum.to_f / rated.size).round(1) : nil
    end

    def by_month
      counts = read.group_by { |ub| ub.finished_at.month }.transform_values(&:size)
      MONTHS.each_with_index.map { |label, i| { month: label, count: counts.fetch(i + 1, 0) } }
    end

    def by_status
      counts = @user.user_books.group(:status).count
      UserBook.statuses.keys.map { |status| { status: status, count: counts.fetch(status, 0) } }
    end

    def top_authors
      read.flat_map { |ub| ub.book.authors.first(1) }.tally.sort_by { |name, count| [ -count, name ] }
          .first(5).map { |name, count| { name: name, count: count } }
    end

    def longest
      book = read.map(&:book).select(&:pages).max_by(&:pages)
      book && { title: book.title, pages: book.pages }
    end

    def reading_now
      @user.user_books.leyendo.includes(:book).order(updated_at: :desc).limit(5).map do |ub|
        { id: ub.id, title: ub.book.title, progress: ub.progress }
      end
    end

    # Reto anual: cuántos libros deberías llevar a fecha de hoy para ir al ritmo
    def goal
      record = @user.reading_goals.find_by(year: @year)
      return unless record

      expected = if @year < Date.current.year then record.target
      elsif @year > Date.current.year then 0
      else (record.target * Date.current.yday / Date.current.end_of_year.yday.to_f).floor
      end

      { id: record.id, target: record.target, done: read.size, expected: expected, ahead: read.size - expected }
    end

    def available_years
      years = @user.user_books.where.not(finished_at: nil).pluck(Arel.sql("DISTINCT EXTRACT(YEAR FROM finished_at)::int"))
      (years + [ Date.current.year, @year ]).uniq.sort.reverse
    end
end
