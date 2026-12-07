// Estilo «Señorial»: librería empotrada de pared a pared, como en una biblioteca de casa antigua.
// Pilastras acanaladas entre módulos, friso y cornisa arriba, armarios con puertas de cuarterones
// y tiradores de latón abajo, tira de luz cálida bajo cada balda, escalera corrediza sobre una barra
// de latón y objetos (jarrones, cajas, cuadros, bronces) en el hueco que dejan los libros.
// Todo es geometría hecha en código: no descarga modelos ni texturas aparte.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Medidas en metros (el hueco útil de cada módulo es el mismo que en los demás estilos)
export const BUILT_IN = {
  pilaster: 0.1,   // ancho de cada pilastra entre módulos
  end: 0.16,       // costado de cada extremo
  base: 0.8,       // alto del bajo con puertas (encimera incluida)
  cabinet: 0.42,   // fondo del bajo
  frieze: 0.16,
  cornice: 0.13,
}

const lin = (hex) => new THREE.Color(hex)

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ------------------------------------------------------------------ materiales compartidos
// Se crean una vez por escena y se marcan como compartidos: los objetos de las baldas
// aparecen y desaparecen al mover libros sin crear materiales nuevos.
export function libraryMaterials() {
  const brass = new THREE.MeshStandardMaterial({ color: lin('#b48a4a'), roughness: 0.32, metalness: 1 })
  const bronze = new THREE.MeshStandardMaterial({ color: lin('#5a4330'), roughness: 0.42, metalness: 1 })
  const glaze = new THREE.MeshPhysicalMaterial({ color: lin('#16120f'), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2 })
  const stoneware = new THREE.MeshPhysicalMaterial({ color: lin('#3a342c'), roughness: 0.7, clearcoat: 0.3, clearcoatRoughness: 0.6 })
  const leatherBlack = new THREE.MeshStandardMaterial({ color: lin('#1b1916'), roughness: 0.55 })
  const marble = new THREE.MeshStandardMaterial({ color: lin('#0f0e0d'), roughness: 0.25 })
  const paper = new THREE.MeshStandardMaterial({ color: lin('#efe8d8'), roughness: 0.9 })
  const pages = new THREE.MeshStandardMaterial({ color: lin('#d8ccb0'), roughness: 0.9 })
  const frame = new THREE.MeshStandardMaterial({ color: lin('#2a1c12'), roughness: 0.4 })
  const gilt = new THREE.MeshStandardMaterial({ color: lin('#9c7a44'), roughness: 0.38, metalness: 0.9 })
  const leathers = ['#4a1e16', '#2c2318', '#5c3a22', '#1f2a22', '#6a2a1c'].map((c) => new THREE.MeshStandardMaterial({ color: lin(c), roughness: 0.6 }))
  const sketches = [0, 1, 2].map((i) => new THREE.MeshStandardMaterial({ map: sketchTexture(i), roughness: 0.85 }))
  // Luz de las tiras LED (bajo cada balda) y su reflejo en el fondo del módulo
  const led = new THREE.MeshStandardMaterial({ color: lin('#000000'), emissive: lin('#ffcf94'), emissiveIntensity: 3 })
  const glow = new THREE.MeshBasicMaterial({ map: glowTexture(), color: lin('#ffb86a').multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true })
  const pool = new THREE.MeshBasicMaterial({ map: poolTexture(), color: lin('#ffb86a').multiplyScalar(0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  const all = { brass, bronze, glaze, stoneware, leatherBlack, marble, paper, pages, frame, gilt, leathers, sketches, led, glow, pool }
  return all
}

export function disposeLibraryMaterials(m) {
  Object.values(m).flat().forEach((mat) => {
    mat.map?.dispose()
    mat.dispose()
  })
}

// Abanico de luz de dos focos LED sobre el fondo, más intenso arriba
function glowTexture() {
  return canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'lighter'
    for (const x of [0.25, 0.75]) {
      const g = c.createRadialGradient(x * w, -h * 0.25, 4, x * w, -h * 0.25, h * 1.25)
      g.addColorStop(0, 'rgba(255,255,255,0.75)')
      g.addColorStop(0.45, 'rgba(255,255,255,0.28)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }
    const band = c.createLinearGradient(0, 0, 0, h * 0.25)
    band.addColorStop(0, 'rgba(255,255,255,0.45)')
    band.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = band
    c.fillRect(0, 0, w, h)
  })
}

// Mancha de luz sobre la balda (más clara al fondo, donde cae la luz de la tira)
function poolTexture() {
  return canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'lighter'
    for (const x of [0.25, 0.75]) {
      const g = c.createRadialGradient(x * w, 0, 2, x * w, 0, w * 0.4)
      g.addColorStop(0, 'rgba(255,255,255,0.5)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }
  })
}

// Dibujo a carboncillo sobre papel, hecho a trazos al azar (no copia ninguna obra)
function sketchTexture(seed) {
  const rnd = mulberry(40 + seed)
  return canvasTexture(256, 320, (c, w, h) => {
    c.fillStyle = '#efe7d6'
    c.fillRect(0, 0, w, h)
    const cx = w * (0.45 + rnd() * 0.1)
    const cy = h * (0.45 + rnd() * 0.1)
    c.lineCap = 'round'
    for (let i = 0; i < 140; i++) {
      const a = rnd() * Math.PI * 2
      const r = Math.pow(rnd(), 0.6) * w * 0.32
      const x = cx + Math.cos(a) * r * (seed === 1 ? 1.4 : 1)
      const y = cy + Math.sin(a) * r * (seed === 2 ? 0.7 : 1.15)
      c.strokeStyle = `rgba(25,22,20,${0.08 + rnd() * 0.35})`
      c.lineWidth = 0.6 + rnd() * (i < 30 ? 7 : 2.5)
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 70)
      c.stroke()
    }
    // Mancha del papel y firma
    const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.8)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(120,90,50,0.18)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.strokeStyle = 'rgba(30,25,20,.5)'
    c.lineWidth = 1
    c.beginPath(); c.moveTo(w * 0.68, h * 0.9); c.bezierCurveTo(w * 0.72, h * 0.87, w * 0.75, h * 0.93, w * 0.82, h * 0.89); c.stroke()
  })
}

// ------------------------------------------------------------------ mueble
// `cases`: módulos de la pared ({ shelves }). Devuelve el grupo, los huecos de cada balda y las medidas.
// `woodBox(w, h, d, vertical)` es la caja con UV en metros de stage.js (misma veta que los demás estilos).
export function buildBuiltIn(cases, { woodMat, backMat, mats, woodBox, inner, board, clear, depth }) {
  const B = BUILT_IN
  const g = new THREE.Group()
  const n = Math.max(...cases.map((bc) => bc.shelves.length), 1)
  const step = clear + board
  const top = B.base + n * step // arriba del tablero superior
  const total = cases.length * inner + (cases.length - 1) * B.pilaster + 2 * B.end
  const left = -total / 2
  const slots = []
  const darkWood = woodMat.clone()
  darkWood.color.multiplyScalar(0.62)
  darkWood.userData.owned = true

  const box = (w, h, d, x, y, z, { vertical = false, mat = woodMat, cast = true } = {}) => {
    const m = mesh(woodBox(w, h, d, vertical), mat, { cast })
    m.position.set(x + w / 2, y + h / 2, z + d / 2)
    g.add(m)
    return m
  }

  // Bajo: zócalo, encimera y costados
  const kick = 0.1
  box(total, kick, B.cabinet - 0.06, left, 0, 0, { mat: darkWood }) // zócalo retranqueado 6 cm: queda en sombra
  box(total + 0.03, 0.035, B.cabinet + 0.02, left - 0.015, B.base - 0.035, 0)
  box(total, B.base - kick - 0.035, 0.012, left, kick, 0.004, { vertical: true, mat: backMat })

  // Costados de los extremos: paneles altos con moldura
  for (const side of [0, 1]) {
    const x = side ? -left - B.end : left
    box(B.end, top + B.frieze, depth + 0.03, x, 0, 0, { vertical: true })
    box(B.end - 0.05, top - B.base - 0.1, 0.012, x + 0.025, B.base + 0.05, depth + 0.03, { vertical: true, mat: darkWood })
    box(B.end - 0.03, B.base - kick - 0.08, B.cabinet - depth - 0.01, x + 0.015, kick + 0.02, depth + 0.03, { vertical: true })
  }

  // Pilastras acanaladas (con su basa y su capitel) entre módulos
  const fluteGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 1, 10)
  const pilaster = (x) => {
    const shaft = top - B.base
    box(B.pilaster, shaft, depth + 0.025, x, B.base, 0, { vertical: true })
    for (let k = 0; k < 4; k++) {
      const f = mesh(fluteGeo, woodMat)
      f.scale.y = shaft - 0.2
      f.position.set(x + 0.023 + k * 0.018, B.base + shaft / 2, depth + 0.025)
      g.add(f)
    }
    box(B.pilaster + 0.03, 0.07, depth + 0.045, x - 0.015, B.base, 0)          // basa
    box(B.pilaster + 0.03, 0.05, depth + 0.045, x - 0.015, top - 0.05, 0)      // capitel
    // Montante del bajo, bajo la pilastra
    box(B.pilaster, B.base - kick - 0.035, B.cabinet, x, kick, 0, { vertical: true })
  }

  let x = left + B.end
  cases.forEach((bc, ci) => {
    if (ci > 0) { pilaster(x); x += B.pilaster }
    const x0 = x
    // Fondo del módulo y tablero de arriba
    box(inner, top - B.base, 0.012, x0, B.base, 0.004, { vertical: true, mat: backMat })
    box(inner, board, depth, x0, top - board, 0.004)
    // Baldas (la de abajo es la encimera del bajo)
    const shelves = bc.shelves.length
    for (let k = 1; k < n; k++) {
      box(inner, board, depth - 0.004, x0, B.base + k * step - board, 0.008)
      box(inner, 0.04, 0.02, x0, B.base + k * step - 0.04, depth - 0.016) // canto grueso que tapa la tira de luz
    }
    box(inner, 0.05, 0.02, x0, top - 0.05, depth - 0.016)
    bc.shelves.forEach((shelf, i) => {
      const y = B.base + (shelves - 1 - i) * step
      slots.push({ key: shelf.id, shelf, caseIndex: ci, x0: x0 + 0.004, x1: x0 + inner - 0.004, y, front: depth - 0.012, clear })
    })
    // Luz: tira bajo cada balda (incluida la de arriba), abanico en el fondo y mancha en la balda
    for (let k = 0; k < n; k++) {
      const y = B.base + k * step
      const ceil = y + clear
      const strip = mesh(new THREE.BoxGeometry(inner - 0.04, 0.004, 0.012), mats.led, { cast: false, receive: false })
      strip.position.set(x0 + inner / 2, ceil - 0.003, depth - 0.03)
      const glow = mesh(new THREE.PlaneGeometry(inner, ceil - y), mats.glow, { cast: false, receive: false })
      glow.position.set(x0 + inner / 2, (y + ceil) / 2, 0.0165)
      const pool = mesh(new THREE.PlaneGeometry(inner, depth - 0.03), mats.pool, { cast: false, receive: false })
      pool.rotation.x = -Math.PI / 2
      pool.position.set(x0 + inner / 2, y + 0.0015, (depth - 0.03) / 2 + 0.016)
      ;[strip, glow, pool].forEach((o) => { o.userData.shared = 'material'; g.add(o) })
    }
    // Puertas del bajo: dos por módulo, con cuarterón y pomo de latón
    const doorH = B.base - kick - 0.035 - 0.04
    const doorW = (inner - 0.012) / 2
    for (const d of [0, 1]) {
      const dx = x0 + 0.004 + d * (doorW + 0.004)
      buildDoor(g, { x: dx, y: kick + 0.02, z: B.cabinet - 0.025, w: doorW, h: doorH }, { woodMat, darkWood, woodBox, mats, knobX: d ? 0.05 : doorW - 0.05 })
    }
    x += inner
  })

  // Friso y cornisa a todo lo ancho
  box(total, B.frieze, depth + 0.03, left, top, 0)
  box(total - 2 * B.end, 0.012, 0.01, left + B.end, top + B.frieze * 0.35, depth + 0.03, { mat: darkWood })
  const steps = [[0.035, 0.045], [0.05, 0.075], [0.045, 0.1]]
  let y = top + B.frieze
  for (const [h, out] of steps) {
    box(total + out * 2, h, depth + 0.03 + out, left - out, y, 0)
    y += h
  }

  // Barra de latón de la escalera, con soportes
  const railY = top + B.frieze * 0.5
  const railZ = depth + 0.085
  const rail = mesh(new THREE.CylinderGeometry(0.012, 0.012, total - 0.1, 16), mats.brass)
  rail.rotation.z = Math.PI / 2
  rail.position.set(0, railY, railZ)
  rail.userData.shared = 'material'
  g.add(rail)
  for (let k = 0; k <= cases.length; k++) {
    const bx = left + B.end + k * (inner + B.pilaster) - B.pilaster / 2
    const arm = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8), mats.brass)
    arm.rotation.x = Math.PI / 2
    arm.position.set(Math.min(Math.max(bx, left + 0.1), -left - 0.1), railY, depth + 0.055)
    arm.userData.shared = 'material'
    g.add(arm)
  }

  const height = y
  mergeByMaterial(g)
  return { group: g, slots, extent: { left, right: -left, height, top }, rail: { y: railY, z: railZ }, darkWood }
}

// Un mueble así son cientos de piezas: se juntan en una malla por material (unas 8 llamadas de dibujo en vez de cientos)
export function mergeByMaterial(g) {
  const byMat = new Map()
  for (const m of [...g.children]) {
    if (!m.isMesh || Array.isArray(m.material)) continue
    m.updateMatrix()
    const geo = m.geometry.index ? m.geometry : null
    if (!geo) continue
    const list = byMat.get(m.material) || []
    list.push(m)
    byMat.set(m.material, list)
  }
  for (const [mat, meshes] of byMat) {
    if (meshes.length < 2) continue
    const geos = meshes.map((m) => m.geometry.clone().applyMatrix4(m.matrix))
    const merged = mergeGeometries(geos, false)
    geos.forEach((x) => x.dispose())
    if (!merged) continue
    const first = meshes[0]
    const out = mesh(merged, mat, { cast: first.castShadow, receive: first.receiveShadow })
    out.userData = { ...first.userData }
    g.add(out)
    meshes.forEach((m) => { g.remove(m); if (m.geometry !== merged) m.geometry.dispose() })
  }
}

function buildDoor(g, { x, y, z, w, h }, { woodMat, darkWood, woodBox, mats, knobX }) {
  const add = (bw, bh, bd, bx, by, bz, mat = woodMat, vertical = false) => {
    const m = mesh(woodBox(bw, bh, bd, vertical), mat)
    m.position.set(bx + bw / 2, by + bh / 2, bz + bd / 2)
    g.add(m)
  }
  const rail = 0.065
  // Bastidor
  add(rail, h, 0.022, x, y, z, woodMat, true)
  add(rail, h, 0.022, x + w - rail, y, z, woodMat, true)
  add(w - 2 * rail, rail, 0.022, x + rail, y + h - rail, z)
  add(w - 2 * rail, rail * 1.2, 0.022, x + rail, y, z)
  // Cuarterón rehundido con su plafón en relieve
  add(w - 2 * rail, h - rail * 2.2, 0.01, x + rail, y + rail * 1.2, z + 0.004, darkWood, true)
  add(w - 2 * rail - 0.06, h - rail * 2.2 - 0.06, 0.012, x + rail + 0.03, y + rail * 1.2 + 0.03, z + 0.006, woodMat, true)
  // Pomo de latón
  const knob = mesh(new THREE.SphereGeometry(0.014, 16, 12), mats.brass)
  knob.position.set(x + knobX, y + h - 0.12, z + 0.04)
  const stem = mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.02, 10), mats.brass)
  stem.rotation.x = Math.PI / 2
  stem.position.set(x + knobX, y + h - 0.12, z + 0.028)
  ;[knob, stem].forEach((o) => { o.userData.shared = 'material'; g.add(o) })
}

// ------------------------------------------------------------------ escalera corrediza
export function buildLadder({ rail, floorZ = 0.95, woodMat }) {
  const g = new THREE.Group()
  const oak = woodMat.clone()
  oak.color.multiplyScalar(1.45)
  oak.userData.owned = true
  const dz = floorZ - rail.z
  const len = Math.hypot(rail.y, dz)
  const tilt = Math.atan2(dz, rail.y)
  const W = 0.46
  const inner = new THREE.Group()
  // Largueros y peldaños en el sistema de la escalera (y a lo largo)
  for (const sx of [-W / 2, W / 2 - 0.045]) {
    const s = mesh(new THREE.BoxGeometry(0.045, len, 0.03), oak)
    s.position.set(sx + 0.0225, len / 2, 0)
    inner.add(s)
  }
  for (let y = 0.3; y < len - 0.15; y += 0.29) {
    const r = mesh(new THREE.BoxGeometry(W - 0.03, 0.022, 0.075), oak)
    r.position.set(0, y, 0.012)
    r.rotation.x = tilt // peldaño horizontal aunque la escalera esté inclinada
    inner.add(r)
  }
  // Ganchos arriba y ruedas abajo
  const hookMat = new THREE.MeshStandardMaterial({ color: lin('#2b2520'), roughness: 0.4, metalness: 0.8 })
  hookMat.userData.owned = true
  for (const sx of [-W / 2 + 0.022, W / 2 - 0.022]) {
    const hook = mesh(new THREE.TorusGeometry(0.02, 0.006, 8, 16, Math.PI * 1.3), hookMat)
    hook.position.set(sx, len - 0.005, -0.02)
    hook.rotation.y = Math.PI / 2
    inner.add(hook)
    const wheel = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 16), hookMat)
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(sx, 0.025, 0)
    inner.add(wheel)
  }
  inner.rotation.x = -tilt
  g.add(inner)
  g.position.set(0, 0, floorZ)
  return g
}

// ------------------------------------------------------------------ objetos de las baldas
// Cada objeto: { object, width } con el origen en la balda, centrado en x y pegado al fondo en z.
const lathe = (pts, mat, seg = 40) => mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat)

const ORNAMENTS = {
  jarron(m, rnd) {
    const g = new THREE.Group()
    const s = 0.85 + rnd() * 0.3
    const v = lathe([[0, 0], [0.035, 0], [0.04, 0.01], [0.06, 0.06], [0.065, 0.1], [0.05, 0.15], [0.028, 0.18], [0.03, 0.2], [0.026, 0.2]], rnd() < 0.5 ? m.glaze : m.stoneware)
    v.scale.setScalar(s)
    g.add(v)
    return { object: g, width: 0.14 * s, depth: 0.14 * s }
  },
  cuenco(m) {
    const g = new THREE.Group()
    const foot = lathe([[0, 0], [0.04, 0], [0.035, 0.015], [0, 0.015]], m.bronze)
    const bowl = lathe([[0, 0.015], [0.05, 0.016], [0.09, 0.04], [0.105, 0.075], [0.1, 0.075], [0.085, 0.045], [0.045, 0.024], [0, 0.023]], m.bronze, 48)
    g.add(foot, bowl)
    return { object: g, width: 0.22, depth: 0.22 }
  },
  caja(m, rnd) {
    const g = new THREE.Group()
    let y = 0
    if (rnd() < 0.6) y = bookStack(g, m, rnd, 2)
    const b = mesh(new THREE.BoxGeometry(0.22, 0.085, 0.15), m.leatherBlack)
    b.position.set(0, y + 0.0425, 0)
    const lid = mesh(new THREE.BoxGeometry(0.225, 0.012, 0.155), m.leatherBlack)
    lid.position.set(0, y + 0.08, 0)
    const clasp = mesh(new THREE.BoxGeometry(0.03, 0.022, 0.006), m.brass)
    clasp.position.set(0, y + 0.068, 0.078)
    g.add(b, lid, clasp)
    return { object: g, width: 0.25, depth: 0.16 }
  },
  cuadro(m, rnd) {
    const g = new THREE.Group()
    const W = 0.24
    const H = 0.27
    const inner = new THREE.Group()
    const frameMat = rnd() < 0.5 ? m.frame : m.gilt
    for (const [w, h, x, y] of [[W, 0.022, 0, H - 0.011], [W, 0.022, 0, 0.011], [0.022, H, -W / 2 + 0.011, H / 2], [0.022, H, W / 2 - 0.011, H / 2]]) {
      const b = mesh(new THREE.BoxGeometry(w, h, 0.02), frameMat)
      b.position.set(x, y, 0.01)
      inner.add(b)
    }
    const mat = mesh(new THREE.PlaneGeometry(W - 0.03, H - 0.03), m.paper)
    mat.position.set(0, H / 2, 0.006)
    const art = mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.11), m.sketches[Math.floor(rnd() * m.sketches.length)])
    art.position.set(0, H / 2 + 0.004, 0.007)
    inner.add(mat, art)
    inner.rotation.x = -0.13 // apoyado contra el fondo
    inner.position.z = 0.035
    g.add(inner)
    return { object: g, width: W + 0.02, depth: 0.06 }
  },
  escultura(m, rnd) {
    const g = new THREE.Group()
    const base = mesh(new THREE.BoxGeometry(0.13, 0.03, 0.08), m.marble)
    base.position.y = 0.015
    const rod = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), m.bronze)
    rod.position.y = 0.055
    const knot = mesh(new THREE.TorusKnotGeometry(0.038, 0.011, 96, 12, 2, 3 + Math.floor(rnd() * 2)), m.bronze)
    knot.position.y = 0.115
    knot.rotation.set(0.4, rnd() * 3, 0.2)
    g.add(base, rod, knot)
    return { object: g, width: 0.16, depth: 0.1 }
  },
  pila(m, rnd) {
    const g = new THREE.Group()
    bookStack(g, m, rnd, 3 + Math.floor(rnd() * 2))
    return { object: g, width: 0.27, depth: 0.2 }
  },
  foto(m) {
    const g = new THREE.Group()
    const W = 0.11
    const H = 0.14
    const f = mesh(new THREE.BoxGeometry(W, H, 0.012), m.gilt)
    f.position.set(0, H / 2, 0)
    const p = mesh(new THREE.PlaneGeometry(W - 0.025, H - 0.025), m.sketches[2])
    p.position.set(0, H / 2, 0.0065)
    const leg = mesh(new THREE.BoxGeometry(0.01, H * 0.8, 0.004), m.frame)
    leg.position.set(0, H * 0.4, -0.03)
    leg.rotation.x = 0.35
    const inner = new THREE.Group()
    inner.add(f, p, leg)
    inner.rotation.x = -0.1
    inner.position.z = 0.05
    g.add(inner)
    return { object: g, width: W + 0.02, depth: 0.08 }
  },
}

// Libros antiguos tumbados (decorativos, no se pueden coger)
function bookStack(g, m, rnd, count) {
  let y = 0
  for (let i = 0; i < count; i++) {
    const h = 0.025 + rnd() * 0.02
    const w = 0.2 + rnd() * 0.06
    const d = 0.14 + rnd() * 0.04
    const cover = m.leathers[Math.floor(rnd() * m.leathers.length)]
    const b = mesh(new THREE.BoxGeometry(w, h, d), [m.pages, cover, cover, cover, cover, m.pages])
    b.position.set((rnd() - 0.5) * 0.02, y + h / 2, 0)
    b.rotation.y = (rnd() - 0.5) * 0.15
    g.add(b)
    y += h
  }
  return y
}

const SETS = [['jarron', 'pila'], ['cuadro'], ['caja', 'jarron'], ['escultura'], ['cuenco', 'foto'], ['pila', 'jarron'], ['caja'], ['cuadro', 'cuenco']]

// Objetos de una balda, elegidos según su id (siempre los mismos para esa balda)
export function shelfOrnaments(shelfId, mats) {
  const rnd = mulberry(shelfId * 7919 + 13)
  const set = SETS[Math.floor(rnd() * SETS.length)]
  return set.map((kind) => {
    const o = ORNAMENTS[kind](mats, rnd)
    o.object.traverse((c) => { if (c.isMesh) c.userData.shared = 'material' })
    o.object.rotation.y = (rnd() - 0.5) * 0.25
    return o
  })
}
