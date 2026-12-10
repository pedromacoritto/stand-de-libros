# Diario de lectura de un libro para el panel: apuntes, historial por días y ritmo.
class ReadingJournal
  PACE_WINDOW = 30 # días que cuentan para el ritmo

  def initialize(user_book)
    @user_book = user_book
  end

  def as_json(*)
    logs = @user_book.reading_logs.order(:day).to_a
    {
      notes: @user_book.book_notes.chronological.map(&:as_json),
      log: logs.select { |l| l.day > Date.current - 14 }.map { |l| log_entry(l) },
      pace: pace(logs)
    }
  end

  private
    def log_entry(log)
      {
        day: log.day, page: log.page, progress: log.progress,
        gained: [ log.progress - log.start_progress, 0 ].max,
        pages_read: (log.pages_read if log.page && log.start_page)
      }
    end

    # Ritmo en los últimos días que leíste y cuándo terminarías a ese ritmo.
    # Se mide en puntos de porcentaje para que funcione aunque no se sepan las páginas.
    def pace(logs)
      return unless @user_book.leyendo?

      # Con un solo día no hay ritmo: suele ser el día en que apuntaste por dónde ibas
      recent = logs.select { |l| l.day > Date.current - PACE_WINDOW }
      return if recent.size < 2

      gained = recent.sum { |l| [ l.progress - l.start_progress, 0 ].max }
      return if gained.zero?

      days = (Date.current - recent.first.day).to_i + 1
      per_day = gained.to_f / days
      remaining = 100 - @user_book.progress
      total = @user_book.pages_total
      {
        days: days,
        pages_per_day: (pages_per_day(total, per_day) if total),
        percent_per_day: per_day.round(1),
        finish_on: (Date.current + (remaining / per_day).ceil if remaining.positive?)
      }.compact
    end

    def pages_per_day(total, per_day)
      pages = (total * per_day / 100).round(1)
      pages >= 10 ? pages.round : pages
    end
end
