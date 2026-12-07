namespace :lomos do
  desc "Genera los lomos que faltan a partir de las portadas (FORZAR=1 los rehace todos)"
  task generar: :environment do
    force = ENV["FORZAR"].present?
    scope = force ? Book.all : Book.where(spine_design: nil)
    total = scope.count
    scope.find_each.with_index(1) do |book, i|
      SpineDesignJob.perform_now(book, force: force)
      puts "#{i}/#{total} #{book.title} -> #{book.spine_design["from"]}"
    end
  end
end
