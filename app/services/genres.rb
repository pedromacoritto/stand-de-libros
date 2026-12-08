# Géneros de un libro a partir de las categorías de Google Books o los temas de Open Library.
# Se reducen a una lista corta y en español para poder contar logros por género.
module Genres
  LABELS = {
    "novela" => "Novela",
    "ciencia_ficcion" => "Ciencia ficción",
    "fantasia" => "Fantasía",
    "misterio" => "Misterio y policiaca",
    "terror" => "Terror",
    "romance" => "Romántica",
    "historia" => "Historia",
    "biografia" => "Biografía y memorias",
    "ciencia" => "Ciencia",
    "filosofia" => "Filosofía",
    "poesia" => "Poesía",
    "teatro" => "Teatro",
    "infantil" => "Infantil y juvenil",
    "comic" => "Cómic y novela gráfica",
    "ensayo" => "Ensayo y sociedad",
    "economia" => "Economía y negocios",
    "autoayuda" => "Autoayuda",
    "tecnologia" => "Tecnología",
    "arte" => "Arte",
    "viajes" => "Viajes",
    "cocina" => "Cocina",
    "religion" => "Religión y espiritualidad"
  }.freeze

  # El orden importa: lo más específico primero ("Fiction / Science Fiction" es ciencia ficción, no solo novela)
  PATTERNS = [
    [ "ciencia_ficcion", /science fiction|sci-fi|ciencia ficci|dystopi|distop/i ],
    [ "fantasia", /fantas/i ],
    [ "terror", /horror|terror|ghost/i ],
    [ "misterio", /mystery|detective|crime|thriller|suspense|misterio|polic|noir|crimen/i ],
    [ "romance", /romance|romántic|romantic|love stor/i ],
    [ "comic", /comic|graphic novel|manga|historieta|novela gráfica/i ],
    [ "infantil", /juvenile|children|young adult|infantil|juvenil/i ],
    [ "poesia", /poetry|poes|poems/i ],
    [ "teatro", /drama|theater|theatre|teatro/i ],
    [ "biografia", /biograph|memoir|autobiograph|memorias/i ],
    [ "historia", /\Ahistory|histor/i ],
    [ "filosofia", /philosoph|filosof/i ],
    [ "ciencia", /\Ascience|nature|mathemat|physics|biolog|ciencia|astronom|psycholog/i ],
    [ "tecnologia", /computer|technolog|programming|tecnolog|informática|engineering/i ],
    [ "economia", /business|econom|finance|management|negocio/i ],
    [ "autoayuda", /self-help|autoayuda|personal growth|desarrollo personal/i ],
    [ "religion", /religion|religi|spiritual|bible|theolog/i ],
    [ "arte", /\Aart|music|photograph|architect|arte|design/i ],
    [ "viajes", /travel|viaje/i ],
    [ "cocina", /cook|cocina|gastronom/i ],
    [ "ensayo", /social science|political|polític|essay|ensayo|sociolog|education|law/i ],
    [ "novela", /fiction|novel|ficci|literat|narrativ|cuentos|short stor/i ]
  ].freeze

  MAX = 3

  def self.from(categories)
    Array(categories).flat_map { |c| match(c.to_s) }.uniq.first(MAX)
  end

  def self.match(text)
    found = PATTERNS.select { |_, pattern| text.match?(pattern) }.map(&:first)
    # "Fiction / Fantasy" ya es fantasía: "novela" sobra si hay algo más concreto
    found.size > 1 ? found - [ "novela" ] : found
  end

  def self.label(key) = LABELS.fetch(key, key.to_s.humanize)
end
