// Libros 3D: geometría con tapas, bloque de páginas y lomo, y un atlas de lomos dibujados en canvas.
// Todos los libros comparten 3 materiales por página del atlas: así la escena aguanta cientos de libros.
import * as THREE from 'three'
import { bindingFor, spineDesign, isLight, ZONES, publisherFits, readFraction, noteFlags } from '../real/spine.js'

const ATLAS = 2048
const ROW = 512 // alto en px de un lomo dentro del atlas

// ---------------------------------------------------------------------------------------------
// Atlas de lomos (color + relieve). Se reparte en filas de 512 px; si se llena se abre otra página.
// ---------------------------------------------------------------------------------------------
class AtlasPage {
  constructor(shared) {
    this.color = document.createElement('canvas')
    this.normal = document.createElement('canvas')
    this.color.width = this.color.height = this.normal.width = this.normal.height = ATLAS
    this.cx = this.color.getContext('2d')
    this.nx = this.normal.getContext('2d')
    this.nx.fillStyle = 'rgb(128,128,255)'
    this.nx.fillRect(0, 0, ATLAS, ATLAS)
    this.x = 0
    this.row = 0
    this.map = new THREE.CanvasTexture(this.color)
    this.map.colorSpace = THREE.SRGBColorSpace
    this.map.anisotropy = 8
    this.normalMap = new THREE.CanvasTexture(this.normal)
    this.normalMap.anisotropy = 8
    this.material = new THREE.MeshStandardMaterial({
      map: this.map, normalMap: this.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.55, envMapIntensity: shared.envIntensity,
    })
  }

  fits(w) { return this.x + w <= ATLAS || this.row < ATLAS / ROW - 1 }

  alloc(w) {
    if (this.x + w > ATLAS) { this.x = 0; this.row++ }
    const rect = { x: this.x, y: this.row * ROW, w, h: ROW }
    this.x += w + 2
    return rect
  }

  touch() { this.map.needsUpdate = true; this.normalMap.needsUpdate = true }

  dispose() { this.map.dispose(); this.normalMap.dispose(); this.material.dispose() }
}

export class SpineAtlas {
  constructor(onChange) {
    this.pages = []
    this.envIntensity = 0.7
    this.onChange = onChange
  }

  // Dibuja el lomo del libro y devuelve el material y las UV del hueco que ocupa
  place(book, widthM, heightM) {
    const w = Math.max(12, Math.round((ROW * widthM) / heightM))
    let page = this.pages.find((p) => p.fits(w))
    if (!page) { page = new AtlasPage(this); this.pages.push(page) }
    const rect = page.alloc(w)
    drawSpine(page, rect, book, () => { page.touch(); this.onChange?.() })
    page.touch()
    return {
      material: page.material,
      uv: { u0: rect.x / ATLAS, u1: (rect.x + rect.w) / ATLAS, v0: 1 - (rect.y + rect.h) / ATLAS, v1: 1 - rect.y / ATLAS },
    }
  }

  setEnvIntensity(v) {
    this.envIntensity = v
    this.pages.forEach((p) => { p.material.envMapIntensity = v })
  }

  dispose() { this.pages.forEach((p) => p.dispose()); this.pages = [] }
}

const SERIF = 'Georgia, "Times New Roman", serif'
const SANS = '"Helvetica Neue", Arial, sans-serif'

export function bookColor(book) {
  return spineDesign(book).bg
}

function fitText(ctx, text, max, size, family, weight = '600') {
  let s = size
  ctx.font = `${weight} ${s}px ${family}`
  while (ctx.measureText(text).width > max && s > 14) {
    s -= 2
    ctx.font = `${weight} ${s}px ${family}`
  }
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 3 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t.trim()}…`
}

function drawSpine(page, r, book, onAsync) {
  const ctx = page.cx
  const nctx = page.nx
  const binding = bindingFor(book)
  const design = spineDesign(book)
  const color = design.bg
  const ink = design.ink
  const gilt = !design.fromCover && ['cloth', 'leather'].includes(binding.kind) && !isLight(color)
  const round = binding.kind !== 'paperback'

  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.fillStyle = color
  ctx.fillRect(r.x, r.y, r.w, r.h)

  // Desgaste suave: algo más oscuro en cabeza y pie, como el roce en un lomo real
  const wear = ctx.createLinearGradient(0, r.y, 0, r.y + r.h)
  wear.addColorStop(0, 'rgba(0,0,0,.18)')
  wear.addColorStop(0.04, 'rgba(0,0,0,0)')
  wear.addColorStop(0.96, 'rgba(0,0,0,0)')
  wear.addColorStop(1, 'rgba(0,0,0,.22)')
  ctx.fillStyle = wear
  ctx.fillRect(r.x, r.y, r.w, r.h)

  // Grano de la tela o de la piel
  if (binding.kind === 'cloth' || binding.kind === 'leather') {
    for (let i = 0; i < r.w * r.h * 0.02; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'
      ctx.fillRect(r.x + Math.random() * r.w, r.y + Math.random() * r.h, 2, 2)
    }
  }

  // Relieve: lomo redondeado en tapa dura y plano en rústica
  nctx.save()
  nctx.beginPath()
  nctx.rect(r.x, r.y, r.w, r.h)
  nctx.clip()
  if (round) {
    const g = nctx.createLinearGradient(r.x, 0, r.x + r.w, 0)
    g.addColorStop(0, 'rgb(40,128,200)')
    g.addColorStop(0.5, 'rgb(128,128,255)')
    g.addColorStop(1, 'rgb(216,128,200)')
    nctx.fillStyle = g
    nctx.fillRect(r.x, r.y, r.w, r.h)
  }

  const ox = r.x
  const H = r.h
  const W = r.w
  if (book.spine_photo_url) {
    const img = new Image()
    img.onload = () => {
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.drawImage(img, r.x, r.y, r.w, r.h)
      ctx.restore()
      onAsync()
    }
    img.src = book.spine_photo_url
  } else {
    // Nervios (bandas en relieve) de las encuadernaciones en tela y piel
    if (binding.bands) {
      const bandColor = gilt ? '#d9b45a' : design.accent
      for (const at of [0.08, 0.14, 0.86, 0.92]) {
        const y = r.y + H * at
        ctx.fillStyle = bandColor
        ctx.fillRect(ox, y - 3, W, 6)
        nctx.fillStyle = 'rgb(128,200,240)'
        nctx.fillRect(ox, y - 4, W, 3)
        nctx.fillStyle = 'rgb(128,56,240)'
        nctx.fillRect(ox, y + 1, W, 3)
      }
    }

    // Composición sacada de la portada: franjas de cabecera y pie, filetes o banda tras el autor
    const zone = (z) => [r.y + H * z[0], H * (z[1] - z[0])]
    const plain = !design.head && !design.foot
    if (design.head) { const [y, h] = zone(ZONES.head); ctx.fillStyle = design.head; ctx.fillRect(ox, y, W, h) }
    if (design.foot) { const [y, h] = zone(ZONES.foot); ctx.fillStyle = design.foot; ctx.fillRect(ox, y, W, h) }
    const showAuthor = ((book.authors || [])[0] || '') && W >= 20
    if (plain && design.layout === 'banda' && showAuthor) { ctx.fillStyle = design.accent; ctx.fillRect(ox, r.y + H * 0.6, W, H * 0.265) }
    if (plain && design.layout === 'filetes') {
      ctx.fillStyle = design.accent
      for (const at of ZONES.rules) ctx.fillRect(ox, r.y + H * at - 2, W, 4)
    }

    const family = binding.kind === 'paperback' ? SANS : SERIF
    const inkColor = gilt ? '#e2c46e' : ink
    ctx.fillStyle = inkColor
    ctx.textBaseline = 'middle'
    const title = binding.upper ? book.title.toUpperCase() : book.title
    const author = ((book.authors || [])[0] || '').split(' ').slice(-1)[0]
    const authorInk = plain && design.layout === 'banda' ? design.accentInk : inkColor

    if (W >= 150) {
      // Lomo muy ancho: título en horizontal, en varias líneas
      ctx.textAlign = 'center'
      const words = title.split(' ')
      const lines = []
      let line = ''
      ctx.font = `600 ${Math.min(38, W / 5)}px ${family}`
      for (const word of words) {
        const next = line ? `${line} ${word}` : word
        if (ctx.measureText(next).width > W * 0.84 && line) { lines.push(line); line = word } else line = next
      }
      if (line) lines.push(line)
      lines.slice(0, 5).forEach((l, i) => ctx.fillText(l, ox + W / 2, r.y + H * 0.22 + i * Math.min(42, W / 4.4)))
      if (author) {
        ctx.fillStyle = authorInk
        ctx.font = `400 ${Math.min(30, W / 6)}px ${family}`
        ctx.fillText(author, ox + W / 2, r.y + H * 0.74)
      }
    } else {
      // Texto vertical, de arriba abajo (como en la mayoría de ediciones actuales), en sus zonas
      ctx.save()
      ctx.translate(ox + W / 2, r.y)
      ctx.rotate(Math.PI / 2)
      ctx.textAlign = 'center'
      const size = Math.max(14, Math.min(W * 0.5, 44))
      const [t0, t1] = [ZONES.title[0], showAuthor ? ZONES.title[1] : ZONES.author[1]]
      const t = fitText(ctx, title, H * (t1 - t0) - 6, size, family)
      ctx.fillText(t, H * (t0 + t1) / 2, 0)
      if (showAuthor) {
        const [a0, a1] = ZONES.author
        ctx.fillStyle = authorInk
        ctx.fillText(fitText(ctx, author, H * (a1 - a0) - 8, size * 0.72, family, '400'), H * (a0 + a1) / 2, 0)
      }
      ctx.restore()
    }

    // Editorial al pie (en su franja si la portada la tiene)
    if (design.publisher && W >= 18) {
      ctx.save()
      ctx.fillStyle = design.foot ? design.footInk : inkColor
      ctx.globalAlpha = design.foot ? 1 : 0.85
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const [f0, f1] = [ZONES.foot[0] + 0.01, ZONES.foot[1] - 0.015]
      const cy = r.y + H * (f0 + f1) / 2
      const size = Math.max(12, Math.min(W * 0.34, 22))
      if (W >= 110) {
        ctx.fillText(fitText(ctx, design.publisher, W * 0.85, Math.min(26, W / 7), SANS, '500'), ox + W / 2, cy)
      } else if (publisherFits(design.publisher, H, size)) {
        ctx.translate(ox + W / 2, r.y)
        ctx.rotate(Math.PI / 2)
        ctx.font = `500 ${size}px ${SANS}`
        ctx.fillText(design.publisher, H * (f0 + f1) / 2, 0)
      } else {
        // Sello: la inicial de la editorial en un círculo
        const rad = Math.min(W * 0.3, H * (f1 - f0) * 0.4)
        ctx.strokeStyle = ctx.fillStyle
        ctx.lineWidth = Math.max(1.5, rad * 0.12)
        ctx.beginPath(); ctx.arc(ox + W / 2, cy, rad, 0, Math.PI * 2); ctx.stroke()
        ctx.font = `700 ${Math.round(rad * 1.15)}px ${SANS}`
        ctx.fillText(design.publisherMark, ox + W / 2, cy + rad * 0.05)
      }
      ctx.restore()
    }
  }

  // Pegatina de "leído"
  if (book.status === 'leido') {
    const cx = ox + W / 2
    const cy = r.y + H * 0.04 + Math.min(W * 0.3, 14) + 4
    const rad = Math.min(W * 0.3, 14)
    ctx.fillStyle = '#f4efe2'
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#2f6f6a'
    ctx.lineWidth = Math.max(2, rad * 0.28)
    ctx.beginPath()
    ctx.moveTo(cx - rad * 0.45, cy)
    ctx.lineTo(cx - rad * 0.1, cy + rad * 0.38)
    ctx.lineTo(cx + rad * 0.5, cy - rad * 0.35)
    ctx.stroke()
  }

  ctx.restore()
  nctx.restore()
}

// ---------------------------------------------------------------------------------------------
// Geometría
// ---------------------------------------------------------------------------------------------

// Constructor de cajas con material, color y UV por cara (un solo BufferGeometry por libro)
class Builder {
  constructor() { this.groups = [[], [], []] }

  // faces: [+x, -x, +y, -y, +z, -z] -> { mat, color, uv? } o null para omitirla
  box(min, max, faces) {
    const [x0, y0, z0] = min
    const [x1, y1, z1] = max
    const quads = [
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]],
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
    ]
    quads.forEach(([a, b, c, d, n], i) => {
      const f = faces[i]
      if (!f) return
      const uv = f.uv || worldUv(i, a, b, c, d)
      this.groups[f.mat].push({ verts: [a, b, c, d], n, color: f.color, uv })
    })
  }

  build() {
    const pos = []; const nor = []; const col = []; const uvs = []; const index = []
    const geo = new THREE.BufferGeometry()
    let v = 0
    this.groups.forEach((quads, mat) => {
      const start = index.length
      for (const q of quads) {
        q.verts.forEach((p, k) => {
          pos.push(...p); nor.push(...q.n); col.push(q.color.r, q.color.g, q.color.b)
          uvs.push(...q.uv[k])
        })
        index.push(v, v + 1, v + 2, v, v + 2, v + 3)
        v += 4
      }
      if (index.length > start) geo.addGroup(start, index.length - start, mat)
    })
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(index)
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return geo
  }
}

// UV en metros (x60) para que la textura de las páginas tenga siempre la misma escala
function worldUv(face, ...verts) {
  const s = 60
  return verts.map(([x, y, z]) => {
    if (face < 2) return [z * s, y * s]
    if (face < 4) return [x * s, z * s]
    return [x * s, y * s]
  })
}

const PAPER = new THREE.Color('#efe6d2')
const PAPER_OLD = new THREE.Color('#e4d5b5')

// Devuelve { geometry, materials } del libro. Origen: esquina inferior izquierda del lomo; el libro va hacia -z.
export function buildBook(book, dims, atlas, shared) {
  const { w, h, d } = dims
  const binding = bindingFor(book)
  const hard = binding.kind !== 'paperback'
  const board = hard ? 0.0022 : 0.0006
  const over = hard ? 0.003 : 0.0006
  const spineT = hard ? 0.0016 : 0.0006
  const cover = new THREE.Color(bookColor(book)).convertSRGBToLinear()
  const edge = cover.clone().multiplyScalar(0.8)
  const paper = (book.book_id ?? book.id) % 3 === 0 ? PAPER_OLD.clone().convertSRGBToLinear() : PAPER.clone().convertSRGBToLinear()

  const spine = atlas.place(book, w, h)
  const { u0, u1, v0, v1 } = spine.uv
  const C = (color) => ({ mat: 0, color })
  const P = { mat: 1, color: paper }
  const b = new Builder()

  // Tapas
  b.box([0, 0, -d], [board, h, 0], [C(edge), C(cover), C(edge), C(edge), null, C(edge)])
  b.box([w - board, 0, -d], [w, h, 0], [C(cover), C(edge), C(edge), C(edge), null, C(edge)])
  // Lomo con su dibujo del atlas al frente
  b.box([0, 0, -spineT], [w, h, 0], [null, null, C(edge), C(edge),
    { mat: 2, color: cover, uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }, null])
  // Bloque de páginas, algo metido respecto a las tapas
  b.box([board, over, -d + over], [w - board, h - over, -spineT], [null, null, P, P, null, P])

  // Marcapáginas de papel asomando si se está leyendo, metido entre las páginas por donde vas
  const inner = w - 2 * board - 0.0008
  if (book.status === 'leyendo') {
    const bx = board + inner * readFraction(book)
    const m = { mat: 0, color: new THREE.Color('#f3ecd9').convertSRGBToLinear() }
    b.box([bx, h - over, -d * 0.7], [bx + 0.0008, h + 0.02, -d * 0.4], [m, m, m, m, m, m])
  }
  // Banderitas adhesivas asomando por arriba: el libro tiene apuntes (una por apunte, hasta tres)
  noteFlags(book).forEach(({ at, color }, i) => {
    const fx = board + inner * at
    const z0 = -0.012 - i * 0.009
    const f = { mat: 0, color: new THREE.Color(color).convertSRGBToLinear() }
    b.box([fx, h - over, z0 - 0.007], [fx + 0.0005, h + 0.008, z0], [f, f, f, f, f, f])
  })
  // Cinta de seda colgando por delante si es favorito
  if (book.favorite) {
    const r = { mat: 0, color: new THREE.Color('#9b1c24').convertSRGBToLinear() }
    const rx = w / 2 - 0.0015
    b.box([rx, h - over, 0.0003], [rx + 0.003, h - over + 0.0006, 0.001], [r, r, r, r, r, r])
    b.box([rx, h - 0.035, 0.0008], [rx + 0.003, h - over + 0.0006, 0.0014], [r, r, r, r, r, r])
  }

  return { geometry: b.build(), materials: [shared.cover, shared.pages, spine.material] }
}

// Materiales compartidos por todos los libros
export function sharedBookMaterials() {
  const lines = document.createElement('canvas')
  lines.width = lines.height = 64
  const c = lines.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 64, 64)
  for (let x = 0; x < 64; x += 2) {
    c.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.1})`
    c.fillRect(x, 0, 1, 64)
  }
  const tex = new THREE.CanvasTexture(lines)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return {
    cover: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    pages: new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.9 }),
  }
}

// Medidas del libro en metros (las mismas reglas que la vista 2.5D: mínimo 9 mm de grosor)
export function bookDims(book, maxH) {
  const h = Math.min(maxH, (book.height_mm || 220) / 1000)
  const w = Math.max(0.009, (book.thickness_mm || 25) / 1000)
  const d = Math.min(0.24, h * 0.7)
  return { w, h, d }
}

// ---------------------------------------------------------------------------------------------
// Portada dibujada (para libros sin imagen, o mientras llega la de verdad): color, franjas y título
// sacados del mismo diseño que el lomo, para que tapa y lomo casen.
// ---------------------------------------------------------------------------------------------
export function drawCover(book, width = 340, height = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const design = spineDesign(book)
  const binding = bindingFor(book)
  const family = binding.kind === 'paperback' ? SANS : SERIF
  ctx.fillStyle = design.bg
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width * 0.3, height * 0.2, 0, width * 0.3, height * 0.2, height * 0.8)
  glow.addColorStop(0, 'rgba(255,255,255,.12)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  if (design.head) { ctx.fillStyle = design.head; ctx.fillRect(0, 0, width, height * ZONES.head[1]) }
  if (design.foot) { ctx.fillStyle = design.foot; ctx.fillRect(0, height * ZONES.foot[0], width, height * (1 - ZONES.foot[0])) }

  ctx.fillStyle = design.accent
  ctx.fillRect(width * 0.33, height * 0.2, width * 0.34, 3)

  // Título en varias líneas, centrado
  ctx.fillStyle = design.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const title = binding.upper ? book.title.toUpperCase() : book.title
  let size = 40
  let lines
  do {
    ctx.font = `600 ${size}px ${family}`
    lines = wrap(ctx, title, width * 0.78)
    size -= 2
  } while ((lines.length > 4 || lines.some((l) => ctx.measureText(l).width > width * 0.84)) && size > 20)
  lines = lines.slice(0, 5)
  const lh = size * 1.22
  lines.forEach((l, i) => ctx.fillText(l, width / 2, height * 0.26 + i * lh))
  const author = (book.authors || [])[0]
  if (author) {
    ctx.font = `400 ${Math.round(size * 0.62)}px ${family}`
    ctx.globalAlpha = 0.9
    ctx.fillText(fitText(ctx, author, width * 0.8, Math.round(size * 0.62), family, '400'), width / 2, height * 0.26 + lines.length * lh + size * 0.9)
    ctx.globalAlpha = 1
  }
  if (book.publisher) {
    ctx.fillStyle = design.foot ? design.footInk : design.ink
    ctx.textBaseline = 'middle'
    ctx.fillText(fitText(ctx, book.publisher.toUpperCase(), width * 0.8, 16, SANS, '500'), width / 2, height * (ZONES.foot[0] + 1) / 2)
  }
  // Bisagra de la tapa junto al lomo
  const hinge = ctx.createLinearGradient(0, 0, width * 0.09, 0)
  hinge.addColorStop(0, 'rgba(0,0,0,.35)')
  hinge.addColorStop(0.3, 'rgba(255,255,255,.1)')
  hinge.addColorStop(0.55, 'rgba(0,0,0,.18)')
  hinge.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = hinge
  ctx.fillRect(0, 0, width * 0.09, height)
  return canvas
}

function wrap(ctx, text, max) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > max && line) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines
}
