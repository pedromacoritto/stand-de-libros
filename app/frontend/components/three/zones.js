// Zonas que se desbloquean con los niveles (vista 3D): altillo con su suelo, barandilla y escalera
// de caracol, vitrina de favoritos y escalera corrediza para los muebles normales.
// Todo en metros, con el origen en el suelo y la pared en z = 0 (como stage.js).
import * as THREE from 'three'
import { woodBox } from './joinery.js'
import { drawCover } from './books.js'

const mesh = (geo, mat, cast = true) => {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = cast
  m.receiveShadow = true
  return m
}
const owned = (mat) => { mat.userData.owned = true; return mat }

export const LOFT = {
  gap: 0.24, // aire entre lo alto de los muebles de abajo y el suelo del altillo
  deck: 0.09, // grueso del suelo del altillo
  walk: 0.62, // pasillo delante de los muebles de arriba
  rail: 0.78, // alto de la barandilla
}

// Suelo del altillo, pilares, barandilla de cristal y escalera de caracol.
// `span`: { left, right } que debe cubrir el suelo; `y`: cara de abajo del suelo; `side`: lado de la escalera (-1 / 1)
export function buildLoft({ span, y, depth, side, woodMat, metalMat, styleName }) {
  const g = new THREE.Group()
  const top = y + LOFT.deck
  const front = depth + LOFT.walk
  const left = span.left - 0.08
  const right = span.right + 0.08
  const w = right - left
  const metal = ['moderno', 'industrial', 'nordico'].includes(styleName)
  const railMat = metal ? metalMat : woodMat

  // Suelo: tablero con canto frontal algo más alto (como una viga)
  const deck = mesh(woodBox(w, LOFT.deck, front, false, 0.004), woodMat)
  deck.position.set((left + right) / 2, y + LOFT.deck / 2, front / 2)
  const beam = mesh(woodBox(w, 0.16, 0.05, false, 0.004), woodMat)
  beam.position.set((left + right) / 2, top - 0.08, front - 0.025)
  g.add(deck, beam)

  // Pilares delante, en los extremos (y uno en medio si es muy largo)
  const posts = [left + 0.04, right - 0.04]
  if (w > 3.4) posts.push((left + right) / 2)
  for (const x of posts) {
    const p = mesh(woodBox(0.08, top - 0.16, 0.08, true, 0.004), railMat)
    p.position.set(x, (top - 0.16) / 2, front - 0.05)
    g.add(p)
  }

  // Barandilla: cristal (deja ver los libros de arriba) con pasamanos y zócalo
  const glass = owned(new THREE.MeshPhysicalMaterial({
    color: 0xdfeff2, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
  }))
  const pane = mesh(new THREE.PlaneGeometry(w - 0.04, LOFT.rail - 0.06), glass, false)
  pane.position.set((left + right) / 2, top + 0.04 + (LOFT.rail - 0.06) / 2, front - 0.03)
  pane.renderOrder = 2
  g.add(pane)
  const hand = mesh(woodBox(w, 0.045, 0.07, false, 0.01), railMat)
  hand.position.set((left + right) / 2, top + LOFT.rail, front - 0.03)
  g.add(hand)
  const n = Math.max(2, Math.round(w / 0.9))
  for (let i = 0; i <= n; i++) {
    const b = mesh(woodBox(0.035, LOFT.rail, 0.035, true, 0.003), railMat)
    b.position.set(left + 0.02 + (i * (w - 0.04)) / n, top + LOFT.rail / 2, front - 0.03)
    g.add(b)
  }

  // Escalera de caracol junto al altillo
  const stair = buildSpiral({ height: top, woodMat, railMat })
  const radius = 0.62
  stair.position.set(side < 0 ? left - radius - 0.06 : right + radius + 0.06, 0, depth + 0.1)
  stair.rotation.y = side < 0 ? 0 : Math.PI
  g.add(stair)
  return { group: g, extent: { left: Math.min(left, stair.position.x - radius), right: Math.max(right, stair.position.x + radius), top }, front, stair }
}

function buildSpiral({ height, woodMat, railMat }) {
  const g = new THREE.Group()
  const R = 0.6
  const steps = Math.max(6, Math.ceil(height / 0.19))
  const rise = height / steps
  const turn = (Math.PI * 1.5) / steps // tres cuartos de vuelta hasta arriba
  const pole = mesh(new THREE.CylinderGeometry(0.04, 0.04, height + LOFT.rail, 20), railMat)
  pole.position.y = (height + LOFT.rail) / 2
  g.add(pole)
  const tread = woodBox(R, 0.035, 0.3, false, 0.004)
  tread.translate(R / 2, 0, 0)
  const pts = []
  for (let i = 1; i <= steps; i++) {
    const t = mesh(tread.clone(), woodMat)
    const a = Math.PI + i * turn
    t.position.y = i * rise - 0.018
    t.rotation.y = -a
    g.add(t)
    // Balaustre en la punta de cada peldaño
    const b = mesh(new THREE.CylinderGeometry(0.01, 0.01, LOFT.rail, 8), railMat)
    b.position.set(Math.cos(a) * (R - 0.04), i * rise + LOFT.rail / 2, Math.sin(a) * (R - 0.04))
    g.add(b)
    pts.push(new THREE.Vector3(Math.cos(a) * (R - 0.04), i * rise + LOFT.rail, Math.sin(a) * (R - 0.04)))
  }
  tread.dispose()
  const rail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 6, 0.02, 8, false), railMat)
  g.add(rail)
  return g
}

// Barra de latón sobre los muebles para la escalera corrediza
export function buildLadderRail({ left, right, y, z }) {
  const brass = owned(new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: 0.28, metalness: 1 }))
  const g = new THREE.Group()
  const bar = mesh(new THREE.CylinderGeometry(0.012, 0.012, right - left, 16), brass)
  bar.rotation.z = Math.PI / 2
  bar.position.set((left + right) / 2, y, z)
  g.add(bar)
  const n = Math.max(2, Math.round((right - left) / 0.9))
  for (let i = 0; i <= n; i++) {
    const arm = mesh(new THREE.CylinderGeometry(0.008, 0.008, z, 10), brass)
    arm.rotation.x = Math.PI / 2
    arm.position.set(left + 0.03 + (i * (right - left - 0.06)) / n, y, z / 2)
    g.add(arm)
  }
  return { group: g, rail: { y, z } }
}

// ------------------------------------------------------------------ vitrina de favoritos
export const SHOWCASE = { w: 0.62, d: 0.36 }

// Mueble acristalado con hasta 6 favoritos de frente. Devuelve también las piezas que se pueden clicar.
export function buildShowcase({ books, height, woodMat, backMat, loader, onCover }) {
  const g = new THREE.Group()
  const { w, d } = SHOWCASE
  const H = Math.max(1.05, Math.min(1.75, height))
  const base = 0.12
  const add = (bw, bh, bd, x, y, z, vertical, mat = woodMat) => {
    const m = mesh(woodBox(bw, bh, bd, vertical, 0.003), mat)
    m.position.set(x + bw / 2, y + bh / 2, z + bd / 2)
    g.add(m)
    return m
  }
  add(0.03, H, d, 0, 0, 0, true)
  add(0.03, H, d, w - 0.03, 0, 0, true)
  add(w - 0.06, base, d - 0.02, 0.03, 0, 0.01, false)
  add(w + 0.04, 0.04, d + 0.03, -0.02, H, 0, false)
  add(w - 0.06, H - base, 0.012, 0.03, base, 0, true, backMat)

  const glass = owned(new THREE.MeshPhysicalMaterial({
    color: 0xe8f4f6, roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide,
  }))
  const shelfGlass = owned(new THREE.MeshPhysicalMaterial({ color: 0xcfe6ea, roughness: 0.1, transparent: true, opacity: 0.45 }))
  const rows = 3
  const rowH = (H - base - 0.02) / rows
  const picks = []
  const front = owned(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }))
  for (let r = 0; r < rows; r++) {
    const y = base + r * rowH
    if (r > 0) {
      const s = mesh(new THREE.BoxGeometry(w - 0.06, 0.008, d - 0.04), shelfGlass, false)
      s.position.set(w / 2, y, d / 2)
      g.add(s)
    }
    // De arriba abajo: los dos primeros favoritos van en la balda de arriba
    const row = books.slice((rows - 1 - r) * 2, (rows - 1 - r) * 2 + 2)
    row.forEach((book, i) => {
      const h = Math.min(rowH - 0.04, (book.height_mm || 220) / 1000)
      const bw = h * 0.68
      const t = Math.max(0.012, (book.thickness_mm || 20) / 1000)
      const side = owned(new THREE.MeshStandardMaterial({ color: new THREE.Color(book.spine_color || '#7a3b2e'), roughness: 0.6 }))
      const cover = front.clone()
      owned(cover)
      const tex = new THREE.CanvasTexture(drawCover(book))
      tex.colorSpace = THREE.SRGBColorSpace
      cover.map = tex
      cover.userData.tex = tex
      const mats = [side, side, side, side, cover, side]
      const b = mesh(new THREE.BoxGeometry(bw, h, t), mats)
      const x = row.length === 1 ? w / 2 : w / 2 + (i === 0 ? -1 : 1) * (bw / 2 + 0.02)
      b.position.set(x, y + 0.008 + h / 2 * Math.cos(0.12), d * 0.45)
      b.rotation.x = -0.12 // apoyado contra un atril
      b.userData.book = book
      g.add(b)
      picks.push(b)
      if (book.cover_url && book.book_id) {
        loader.load(`/books/${book.book_id}/cover`, (img) => {
          img.colorSpace = THREE.SRGBColorSpace
          cover.map = img
          cover.needsUpdate = true
          tex.dispose()
          onCover?.()
        }, undefined, () => {})
      }
    })
  }
  // Cristal delante y a los lados (no tapa los clics: el raycast solo mira los libros)
  const pane = mesh(new THREE.PlaneGeometry(w - 0.06, H - base), glass, false)
  pane.position.set(w / 2, base + (H - base) / 2, d - 0.005)
  pane.renderOrder = 2
  g.add(pane)
  // Luz cálida dentro, arriba
  const light = new THREE.PointLight(0xffd9a0, 0.6, 1.4, 2)
  light.position.set(w / 2, H - 0.08, d * 0.6)
  g.add(light)
  return { group: g, picks, height: H }
}
