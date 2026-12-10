# Por dónde ibas en un libro cada día que avanzaste. Guarda el principio y el final del día,
# así las páginas leídas ese día son `page - start_page`.
class ReadingLog < ApplicationRecord
  belongs_to :user_book

  def self.record!(user_book, before_page:, before_progress:, day: Date.current)
    log = find_or_initialize_by(user_book: user_book, day: day)
    if log.new_record?
      log.start_page = before_page || (0 if before_progress.to_i.zero?)
      log.start_progress = before_progress.to_i
    end
    log.update!(page: user_book.current_page, progress: user_book.progress)
  rescue ActiveRecord::RecordNotUnique
    retry
  end

  def pages_read
    return 0 unless page && start_page
    [ page - start_page, 0 ].max
  end
end
