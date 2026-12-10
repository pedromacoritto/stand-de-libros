// Utilidades de los lomos: encuadernación estable por libro, color de la tinta y el diseño del lomo
// (generado en el servidor a partir de la portada, ver SpineDesigner). Lo usan las tres escenas.

const KINDS = ['paperback', 'jacket', 'cloth', 'paperback', 'jacket', 'leather']

function hash(value) {
  let h = 2166136261
  for (const ch of String(value)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

export function bindingFor(book) {
  const h = hash(book.book_id ?? book.id)
  // Con lomo sacado de la portada es una edición moderna: rústica o tapa dura con sobrecubierta
  if (book.spine_design?.from === 'portada') {
    const kind = (book.height_mm || 0) >= 235 || (book.pages || 0) >= 600 ? 'jacket' : 'paperback'
    return { kind, bands: false, upper: h % 3 === 0 }
  }
  const kind = KINDS[h % KINDS.length]
  return {
    kind,
    bands: kind === 'leather' || kind === 'cloth' || (kind === 'jacket' && h % 3 === 0),
    upper: kind === 'jacket' ? h % 2 === 0 : kind === 'paperback' && h % 5 === 0,
  }
}

function rgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return [122, 106, 88]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

export function mixHex(a, b, t) {
  const [x, y] = [rgb(a), rgb(b)]
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

export function isLight(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32
}

// Texto claro sobre lomos oscuros y al revés
export function spineInk(hex, kind) {
  const light = isLight(hex)
  if (kind === 'cloth' || kind === 'leather') return light ? '#3b2a12' : '#e9cf82'
  return light ? '#1f1b16' : '#f5efe2'
}

// Proporciones del lomo (fracciones del alto, de arriba abajo), iguales en las tres escenas
export const ZONES = {
  head: [0, 0.1], // franja de cabecera (si la portada la tiene)
  title: [0.11, 0.6],
  author: [0.61, 0.86],
  foot: [0.875, 1], // franja de pie, con la editorial
  rules: [0.05, 0.868], // filetes finos
}

// ¿Cabe el nombre de la editorial en vertical en el pie? Si no, va su inicial como sello (como un logo)
export function publisherFits(label, spineHeightPx, fontPx) {
  return label.length * fontPx * 0.62 <= spineHeightPx * (ZONES.foot[1] - ZONES.foot[0]) - 4
}

const LAYOUTS = ['liso', 'filetes', 'banda']

// Texto para el pie del lomo: "Editorial Anagrama S.A." -> "Anagrama"
export function publisherLabel(name) {
  if (!name) return ''
  const clean = String(name)
    .replace(/penguin random house/i, 'Penguin')
    .replace(/\b(S\.?\s?A\.?|S\.?\s?L\.?|Ltd\.?|Inc\.?|LLC|GmbH|Co\.)(?=\s|,|$)/gi, '')
    .replace(/\b(editorial|ediciones|edicions|editores|editora|grupo|publishing|publishers|publications|books|press|libros|group)\b/gi, '')
    .replace(/[,.]+/g, ' ').replace(/\s+/g, ' ').trim()
  const words = (clean || String(name)).split(' ')
  const short = words.slice(0, words[0].length > 9 ? 1 : 2).join(' ')
  return short.length > 16 ? short.slice(0, 15) + '…' : short
}

// Diseño listo para dibujar: { bg, ink, accent, accentInk, head, headInk, foot, footInk, layout, publisher, fromCover }
export function spineDesign(book) {
  const d = book.spine_design || {}
  const base = d.bg || book.spine_color || '#7a6a58'
  const dim = book.status === 'abandonado' ? (c) => c && mixHex(c, '#8a8780', 0.6) : (c) => c
  const bg = dim(base)
  const kind = bindingFor(book).kind
  const ink = dim(d.ink) || spineInk(bg, kind)
  const accent = dim(d.accent || (isLight(base) ? mixHex(base, '#000000', 0.45) : '#c9a227'))
  const head = dim(d.head) || null
  const foot = dim(d.foot) || null
  const on = (c) => (c ? (isLight(c) ? '#1d1a17' : '#f4efe4') : null)
  return {
    bg, ink, accent, head, foot,
    accentInk: on(accent), headInk: on(head), footInk: on(foot),
    layout: d.layout || LAYOUTS[hash(book.title) % LAYOUTS.length],
    publisher: publisherLabel(book.publisher),
    publisherMark: publisherLabel(book.publisher).charAt(0).toUpperCase(),
    fromCover: d.from === 'portada',
  }
}

// Señales de lectura en el lomo (las tres vistas): marcapáginas por donde vas y banderitas de apuntes
// Por dónde va la lectura (0..1), sin pegarse a las tapas
export function readFraction(book) {
  return Math.min(0.92, Math.max(0.08, (Number(book.progress) || 0) / 100))
}

const FLAG_COLORS = ['#f2c94c', '#ef8aa0', '#6fbfd6']
const FLAG_AT = [0.78, 0.5, 0.25]
export function noteFlags(book) {
  return Array.from({ length: Math.min(3, Number(book.notes_count) || 0) }, (_, i) => ({ at: FLAG_AT[i], color: FLAG_COLORS[i] }))
}

