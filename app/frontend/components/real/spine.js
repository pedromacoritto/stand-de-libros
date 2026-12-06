// Utilidades de los lomos realistas: encuadernación estable por libro y color de la tinta.

const KINDS = ['paperback', 'jacket', 'cloth', 'paperback', 'jacket', 'leather']

function hash(value) {
  let h = 2166136261
  for (const ch of String(value)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

export function bindingFor(book) {
  const h = hash(book.book_id ?? book.id)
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
