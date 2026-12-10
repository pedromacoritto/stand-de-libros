# Progresión por niveles: la estantería crece a medida que se lee.
#
# - Se gana experiencia (XP) leyendo: cada libro terminado, cada libro empezado, cada día de lectura
#   y cada logro conseguido.
# - Cada nivel desbloquea algo: más baldas, más módulos, otra pared, decoración, la vitrina de
#   favoritos, el rincón de lectura, la escalera corrediza y, al final, el altillo.
# - El nivel nunca baja (se guarda el máximo alcanzado) y los logros no se pierden.
# - En "modo libre" todo está desbloqueado y la pared no crece sola; los logros se siguen contando.
# - Nunca se impide guardar un libro: lo que no cabe en las baldas va a la pila del suelo.
class Progression
  MODES = %w[niveles libre].freeze

  # Cada nivel: XP necesaria y lo que trae. `ground`/`loft` son las baldas por módulo (suelo y altillo).
  LEVELS = [
    { xp: 0,   title: "Tu primera balda", text: "Una balda para empezar. Cada libro que leas te acerca a la siguiente.", ground: [ 1 ], walls: 1, decor: %w[ventana] },
    { xp: 10,  title: "Segunda balda", text: "El mueble crece hacia abajo, y llega una planta.", ground: [ 2 ], decor: %w[planta] },
    { xp: 25,  title: "Tercera balda", text: "Y un cuadro para darle vida a la pared.", ground: [ 3 ], decor: %w[cuadro] },
    { xp: 45,  title: "Mueble completo", text: "Cuatro baldas y una lámpara de pie.", ground: [ 4 ], decor: %w[lampara] },
    { xp: 70,  title: "Segundo módulo", text: "Un segundo mueble junto al primero.", ground: [ 4, 2 ] },
    { xp: 100, title: "Rincón de lectura", text: "Sillón, mesita con lámpara y alfombra. El segundo módulo, completo.", ground: [ 4, 4 ], decor: %w[sillon mesita alfombra] },
    { xp: 140, title: "Una pared más", text: "Abre una segunda pared para otra colección.", walls: 2 },
    { xp: 185, title: "Vitrina de favoritos", text: "Tus favoritos, de frente y tras un cristal.", decor: %w[vitrina] },
    { xp: 235, title: "Tercer módulo", text: "La pared se llena: tres muebles y un jarrón con flores.", ground: [ 4, 4, 4 ], decor: %w[jarron] },
    { xp: 290, title: "Escalera corrediza", text: "Una escalera sobre barra de latón y el estilo Señorial.", decor: %w[escalera], styles: %w[senorial] },
    { xp: 350, title: "Tercera pared", text: "Otra pared más para seguir creciendo.", walls: 3 },
    { xp: 420, title: "Altillo", text: "Un segundo piso con barandilla y escalera, con su propio mueble.", loft: [ 3 ] },
    { xp: 500, title: "Altillo completo", text: "Un segundo mueble arriba.", loft: [ 3, 3 ] },
    { xp: 590, title: "Cuarta pared", text: "Una pared más.", walls: 4 },
    { xp: 700, title: "Quinta pared", text: "Una pared más.", walls: 5 }
  ].freeze
  # A partir del último nivel de la tabla, cada 120 XP es un nivel más (y una pared, hasta el máximo)
  EXTRA_LEVEL_XP = 120

  ACHIEVEMENTS = {
    "primer_libro" => { group: "Lecturas", title: "Primera página", text: "Termina tu primer libro", xp: 10 },
    "lector_5" => { group: "Lecturas", title: "Lector constante", text: "Termina 5 libros", xp: 15 },
    "lector_25" => { group: "Lecturas", title: "Ratón de biblioteca", text: "Termina 25 libros", xp: 30 },
    "lector_50" => { group: "Lecturas", title: "Devorador de libros", text: "Termina 50 libros", xp: 50 },
    "lector_100" => { group: "Lecturas", title: "Bibliófilo", text: "Termina 100 libros", xp: 80 },
    "paginas_1000" => { group: "Lecturas", title: "Mil páginas", text: "Suma 1.000 páginas leídas", xp: 10 },
    "paginas_10000" => { group: "Lecturas", title: "Diez mil páginas", text: "Suma 10.000 páginas leídas", xp: 40 },
    "tocho" => { group: "Lecturas", title: "Tocho", text: "Termina un libro de más de 600 páginas", xp: 15 },
    "generos_3" => { group: "Géneros", title: "Curioso", text: "Lee libros de 3 géneros distintos", xp: 15 },
    "generos_6" => { group: "Géneros", title: "Explorador de géneros", text: "Lee libros de 6 géneros distintos", xp: 30 },
    "especialista" => { group: "Géneros", title: "Especialista", text: "Lee 5 libros del mismo género", xp: 20 },
    "autor_fiel" => { group: "Autores", title: "Fiel a su autor", text: "Lee 3 libros del mismo autor", xp: 15 },
    "autores_10" => { group: "Autores", title: "Muchas voces", text: "Lee a 10 autores distintos", xp: 20 },
    "racha_3" => { group: "Rachas", title: "Tres días seguidos", text: "Lee 3 días seguidos", xp: 10 },
    "racha_7" => { group: "Rachas", title: "Una semana leyendo", text: "Lee 7 días seguidos", xp: 20 },
    "racha_30" => { group: "Rachas", title: "Un mes sin parar", text: "Lee 30 días seguidos", xp: 50 },
    "meses_3" => { group: "Rachas", title: "Mes a mes", text: "Termina al menos un libro 3 meses seguidos", xp: 20 },
    "reto" => { group: "Metas", title: "Reto cumplido", text: "Cumple un reto anual de lectura", xp: 40 },
    "favoritos_5" => { group: "Colección", title: "Con criterio", text: "Marca 5 libros como favoritos", xp: 10 },
    "critico" => { group: "Colección", title: "Crítico", text: "Puntúa 10 libros", xp: 10 },
    "libreta" => { group: "Colección", title: "Lector con libreta", text: "Escribe notas en 5 libros", xp: 10 },
    "subrayador" => { group: "Colección", title: "Subrayador", text: "Guarda 10 citas de tus lecturas", xp: 10 }
  }.freeze

  XP_READ = 10 # por libro terminado (+1 cada 100 páginas, hasta +10)
  XP_READING = 3 # por libro empezado
  XP_DAY = 1 # por día de lectura

  attr_reader :user

  def initialize(user)
    @user = user
  end

  # Datos de un nivel (los de después de la tabla son "una pared más")
  def self.level_info(level)
    return LEVELS[level - 1].merge(level: level) if level <= LEVELS.size

    extra = level - LEVELS.size
    walls = LEVELS.filter_map { |l| l[:walls] }.max + extra
    {
      level: level, xp: LEVELS.last[:xp] + extra * EXTRA_LEVEL_XP,
      title: walls <= Room::MAX_PER_USER ? "Pared número #{walls}" : "Nivel #{level}",
      text: walls <= Room::MAX_PER_USER ? "Una pared más." : "Sigue leyendo: ya lo tienes todo.",
      walls: [ walls, Room::MAX_PER_USER ].min
    }
  end

  def self.level_for(xp)
    level = LEVELS.rindex { |l| xp >= l[:xp] } + 1
    level += (xp - LEVELS.last[:xp]) / EXTRA_LEVEL_XP if level == LEVELS.size
    level
  end

  # Lo acumulado hasta un nivel (incluido)
  def self.unlocked_at(level)
    infos = (1..level).map { |l| level_info(l) }
    {
      ground: infos.filter_map { |i| i[:ground] }.last || [ 1 ],
      loft: infos.filter_map { |i| i[:loft] }.last || [],
      walls: infos.filter_map { |i| i[:walls] }.max || 1,
      decor: infos.flat_map { |i| i[:decor] || [] },
      styles: Room::STYLES - LOCKED_STYLES.keys + infos.flat_map { |i| i[:styles] || [] }
    }
  end

  # Estilos que hay que desbloquear (el resto están siempre disponibles), con su nivel
  LOCKED_STYLES = LEVELS.each_with_index.flat_map { |l, i| (l[:styles] || []).map { |s| [ s, i + 1 ] } }.to_h.freeze
  LOCKED_DECOR = LEVELS.each_with_index.flat_map { |l, i| (l[:decor] || []).map { |d| [ d, i + 1 ] } }.to_h.freeze

  def free? = user.progression == "libre"
  def level = user.level

  def unlocked
    @unlocked ||= if free?
      { ground: [ Room::SHELVES_PER_MODULE ], loft: [], walls: Room::MAX_PER_USER, decor: Room::DECOR, styles: Room::STYLES }
    else
      self.class.unlocked_at(level)
    end
  end

  # Estructura que debe tener cada pared
  def layout = unlocked.slice(:ground, :loft)

  def decor_allowed?(item) = unlocked[:decor].include?(item)
  def style_allowed?(style) = unlocked[:styles].include?(style)
  def walls_allowed = unlocked[:walls]

  # Recalcula XP, logros y nivel. Si sube de nivel (modo niveles), las paredes crecen.
  # Devuelve lo nuevo para celebrarlo en pantalla, o nil.
  def sync!
    new_keys = (earned_keys - user.achievements.pluck(:key))
    now = Time.current
    new_keys.each { |key| user.achievements.create!(key: key, unlocked_at: now) }

    previous = user.level
    xp = total_xp
    reached = [ previous, self.class.level_for(xp) ].max
    user.update_columns(xp: xp, level: reached) if user.xp != xp || user.level != reached
    @unlocked = nil
    grow_rooms! if reached > previous && !free?

    celebration(previous, reached, new_keys)
  end

  # Ajusta todas las paredes a lo desbloqueado. Al pasar a modo niveles, se recogen
  # los módulos y baldas vacíos que sobran (los que tienen libros se quedan).
  def grow_rooms!(prune: false)
    user.rooms.each { |room| room.build_structure!(layout, prune: prune) }
  end

  # Resumen para la barra de nivel (sin consultas: usa los datos guardados en el usuario)
  def badge
    info = self.class.level_info(level)
    nxt = self.class.level_info(level + 1)
    { mode: user.progression, level: level, xp: user.xp, level_xp: info[:xp], next_xp: nxt[:xp], next_title: nxt[:title] }
  end

  # Lo que la pared necesita saber para mostrar candados
  def wall_props
    locks = free? ? {} : { decor: LOCKED_DECOR.reject { |d, _| decor_allowed?(d) }, styles: LOCKED_STYLES.reject { |s, _| style_allowed?(s) } }
    badge.merge(
      decor_locks: locks[:decor] || {}, style_locks: locks[:styles] || {},
      walls_allowed: walls_allowed, next_wall_level: (next_level_with(:walls) unless free?)
    )
  end

  # Página de progreso: niveles, logros y rachas
  def details
    unlocked_keys = user.achievements.pluck(:key, :unlocked_at).to_h
    {
      **badge,
      streak: streaks,
      genres: stats[:genres].sort_by { |g, n| [ -n, g ] }.first(8).map { |g, n| { name: Genres.label(g), count: n } },
      levels: (1..[ level + 3, LEVELS.size ].max).map do |l|
        info = self.class.level_info(l)
        { level: l, xp: info[:xp], title: info[:title], text: info[:text], reached: l <= level }
      end,
      achievements: ACHIEVEMENTS.map do |key, a|
        a.merge(key: key, unlocked_at: unlocked_keys[key]&.to_date, progress: achievement_progress(key))
      end
    }
  end

  private
    def next_level_with(key)
      current = unlocked[key]
      (level + 1..level + 20).find { |l| self.class.unlocked_at(l)[key] != current }
    end

    def celebration(previous, reached, new_keys)
      return if reached == previous && new_keys.empty?

      gained = (previous + 1..reached).map { |l| self.class.level_info(l).slice(:level, :title, :text) }
      {
        level: (reached if reached > previous), unlocks: (free? ? [] : gained),
        achievements: new_keys.map { |k| ACHIEVEMENTS[k].slice(:title, :text) }
      }
    end

    def total_xp
      read = stats[:read]
      xp = read.sum { |ub| XP_READ + [ ub.pages_total.to_i / 100, 10 ].min }
      xp += stats[:reading_count] * XP_READING
      xp += stats[:reading_days].size * XP_DAY
      xp + user.achievements.pluck(:key).sum { |k| ACHIEVEMENTS.dig(k, :xp).to_i }
    end

    def stats
      @stats ||= begin
        books = user.user_books.includes(:book).to_a
        read = books.select(&:leido?)
        days = (user.reading_days.pluck(:day) + books.flat_map { |ub| [ ub.started_at, ub.finished_at ] }).compact.uniq.sort
        {
          read: read,
          reading_count: books.count(&:leyendo?),
          pages: read.sum { |ub| ub.pages_total.to_i },
          longest: read.filter_map(&:pages_total).max.to_i,
          genres: read.flat_map { |ub| ub.book.genres }.tally,
          authors: read.filter_map { |ub| ub.book.authors.first }.tally,
          favorites: books.count(&:favorite),
          rated: books.count(&:rating),
          notes: books.count { |ub| ub.note.present? || ub.book_notes_count.positive? },
          quotes: BookNote.cita.joins(:user_book).where(user_books: { user_id: user.id }).count,
          reading_days: days,
          months_in_a_row: best_run(read.filter_map(&:finished_at).map { |d| d.year * 12 + d.month }.uniq.sort),
          goal_met: goal_met?(read)
        }
      end
    end

    def goal_met?(read)
      by_year = read.filter_map(&:finished_at).map(&:year).tally
      user.reading_goals.any? { |g| by_year.fetch(g.year, 0) >= g.target }
    end

    # Racha más larga de enteros consecutivos (días o meses)
    def best_run(sorted)
      best = run = 0
      sorted.each_with_index do |value, i|
        run = i.positive? && value == sorted[i - 1] + 1 ? run + 1 : 1
        best = [ best, run ].max
      end
      best
    end

    def streaks
      days = stats[:reading_days].map(&:jd)
      current = 0
      today = Date.current.jd
      # La racha sigue viva si leíste hoy o ayer
      cursor = days.include?(today) ? today : today - 1
      cursor -= 1 while days.include?(cursor) && (current += 1)
      { current: current, best: best_run(days), days: stats[:reading_days].size }
    end

    def earned_keys
      ACHIEVEMENTS.keys.select { |key| (p = achievement_progress(key)) && p[:done] >= p[:goal] }
    end

    # { done:, goal: } para la barra de cada logro
    def achievement_progress(key)
      s = stats
      done, goal = case key
      when "primer_libro" then [ s[:read].size, 1 ]
      when /\Alector_(\d+)\z/ then [ s[:read].size, $1.to_i ]
      when /\Apaginas_(\d+)\z/ then [ s[:pages], $1.to_i ]
      when "tocho" then [ s[:longest], 601 ]
      when /\Ageneros_(\d+)\z/ then [ s[:genres].size, $1.to_i ]
      when "especialista" then [ s[:genres].values.max.to_i, 5 ]
      when "autor_fiel" then [ s[:authors].values.max.to_i, 3 ]
      when "autores_10" then [ s[:authors].size, 10 ]
      when /\Aracha_(\d+)\z/ then [ best_run(s[:reading_days].map(&:jd)), $1.to_i ]
      when "meses_3" then [ s[:months_in_a_row], 3 ]
      when "reto" then [ s[:goal_met] ? 1 : 0, 1 ]
      when "favoritos_5" then [ s[:favorites], 5 ]
      when "critico" then [ s[:rated], 10 ]
      when "libreta" then [ s[:notes], 5 ]
      when "subrayador" then [ s[:quotes], 10 ]
      end
      { done: [ done, goal ].min, goal: goal }
    end
end
