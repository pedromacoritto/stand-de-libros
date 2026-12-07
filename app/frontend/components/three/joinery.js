// Carpintería de la vista 3D: piezas de madera con los cantos biselados, molduras con inglete
// y sombras de contacto. Todo es geometría hecha en código (sin descargas).
//
// - woodBox: tablero con los cantos achaflanados. La luz se queda en el bisel y marca cada arista,
//   que es lo que hace que un mueble deje de parecer una caja.
// - moulding: moldura (zócalo, cornisa) que rodea el frente y los costados con las esquinas a inglete.
// - softRect / vignette: texturas de sombra suave para "hornear" la oclusión en el suelo, la pared
//   y el fondo de cada hueco, también cuando los efectos de cámara están apagados (móvil).
import * as THREE from 'three'

// La veta mide 1,2 x 0,3 m por repetición de la textura (wood-h.webp)
const TW = 1.2
const TH = 0.3

// UV en metros proyectadas según la cara: la veta corre a lo largo del eje `grain` (0 = x, 1 = y)
// y tiene la misma escala en todas las piezas, sean cajas, biseles o molduras.
export function meterUV(geo, grain = 0) {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  const p = [0, 0, 0]
  const n = [0, 0, 0]
  for (let i = 0; i < pos.count; i++) {
    p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i)
    n[0] = Math.abs(nor.getX(i)); n[1] = Math.abs(nor.getY(i)); n[2] = Math.abs(nor.getZ(i))
    const axis = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2
    let a
    let b
    if (axis !== grain) {
      a = grain
      b = 3 - axis - grain
    } else {
      a = (axis + 1) % 3
      b = (axis + 2) % 3
    }
    uv[i * 2] = p[a] / TW
    uv[i * 2 + 1] = p[b] / TH
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geo
}

// Caja con las 12 aristas achaflanadas (26 caras planas, con su índice para poder fusionarla).
// `vertical`: la veta corre a lo largo de y (laterales, fondos, montantes).
export function woodBox(w, h, d, vertical = false, bevel = 0.0025) {
  const ext = [w / 2, h / 2, d / 2]
  const r = Math.min(bevel, Math.min(w, h, d) * 0.3)
  let geo
  if (r < 0.0004) {
    geo = new THREE.BoxGeometry(w, h, d)
  } else {
    geo = chamferBox(ext, r)
  }
  return meterUV(geo, vertical ? 1 : 0)
}

function chamferBox(ext, r) {
  // Vértice de la esquina `s` (signos ±1) retranqueado r en todos los ejes salvo `k`
  const vert = (s, k) => [0, 1, 2].map((a) => s[a] * (a === k ? ext[a] : ext[a] - r))
  const signs = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) signs.push([x, y, z])
  const faces = []
  // Caras: una por cada dirección (±1, 0) no nula; sus vértices son los de las esquinas que la tocan
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
    const dir = [dx, dy, dz]
    const axes = [0, 1, 2].filter((a) => dir[a] !== 0)
    if (!axes.length) continue
    const pts = []
    for (const s of signs) {
      if (axes.some((a) => s[a] !== dir[a])) continue
      for (const k of axes) pts.push(vert(s, k))
    }
    faces.push({ normal: new THREE.Vector3(...dir).normalize(), pts })
  }
  const position = []
  const normal = []
  const index = []
  const c = new THREE.Vector3()
  const t1 = new THREE.Vector3()
  const t2 = new THREE.Vector3()
  for (const { normal: nrm, pts } of faces) {
    c.set(0, 0, 0)
    pts.forEach((p) => c.add(new THREE.Vector3(...p)))
    c.divideScalar(pts.length)
    t1.copy(Math.abs(nrm.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).cross(nrm).normalize()
    t2.copy(nrm).cross(t1)
    // Orden antihorario visto desde fuera
    const sorted = pts
      .map((p) => {
        const v = new THREE.Vector3(...p).sub(c)
        return { p, a: Math.atan2(v.dot(t2), v.dot(t1)) }
      })
      .sort((a, b) => a.a - b.a)
    const base = position.length / 3
    sorted.forEach(({ p }) => { position.push(...p); normal.push(nrm.x, nrm.y, nrm.z) })
    for (let i = 1; i < sorted.length - 1; i++) index.push(base, base + i, base + i + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geo.setIndex(index)
  return geo
}

// Moldura que rodea un mueble de ancho W y fondo D (frente en z = D, trasera contra la pared en z = 0).
// `profile`: puntos [salida, altura] de abajo arriba; repetir un punto deja una arista viva.
// Las tres tiradas (costado, frente, costado) se juntan a inglete en las esquinas.
export function moulding(profile, W, D) {
  const corners = [
    { x: 0, z: 0, ox: -1, oz: 0 },
    { x: 0, z: D, ox: -1, oz: 1 },
    { x: W, z: D, ox: 1, oz: 1 },
    { x: W, z: 0, ox: 1, oz: 0 },
  ]
  const position = []
  const uv = []
  const index = []
  let along = 0
  for (let s = 0; s < 3; s++) {
    const a = corners[s]
    const b = corners[s + 1]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const base = position.length / 3
    let v = 0
    profile.forEach(([out, y], i) => {
      if (i > 0) v += Math.hypot(out - profile[i - 1][0], y - profile[i - 1][1])
      for (const [c, u] of [[a, along], [b, along + len]]) {
        position.push(c.x + c.ox * out, y, c.z + c.oz * out)
        uv.push(u / TW, v / TH)
      }
    })
    for (let i = 0; i < profile.length - 1; i++) {
      const a0 = base + i * 2
      const b0 = a0 + 1
      const a1 = a0 + 2
      const b1 = a0 + 3
      index.push(a0, b0, a1, b0, b1, a1)
    }
    along += len
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Perfiles de moldura (metros). `k` escala el perfil entero.
const sCurve = (t) => 0.5 + 0.5 * Math.cos(Math.PI * t)
export const PROFILES = {
  // Zócalo con gola: frente recto, cimacio que entra y filete arriba
  ogee(k = 1) {
    const p = [[0, 0], [0.022, 0], [0.022, 0], [0.022, 0.035], [0.022, 0.035]]
    for (let i = 1; i <= 8; i++) {
      const t = i / 8
      p.push([0.006 + 0.016 * (sCurve(t) + 0.12 * Math.sin(2 * Math.PI * t)), 0.035 + 0.04 * t])
    }
    p.push([0.006, 0.075], [0.006, 0.085], [0.006, 0.085], [0, 0.085])
    return p.map(([o, y]) => [o * k, y * k])
  },
  // Cornisa: filete, caveto (media caña) y corona
  cornice(k = 1) {
    const p = [[0, 0], [0.005, 0], [0.005, 0], [0.005, 0.015], [0.005, 0.015]]
    for (let i = 1; i <= 8; i++) {
      const a = Math.PI - (i / 8) * (Math.PI / 2)
      p.push([0.035 + 0.03 * Math.cos(a), 0.015 + 0.03 * Math.sin(a)])
    }
    p.push([0.035, 0.045], [0.042, 0.045], [0.042, 0.045], [0.042, 0.07], [0.042, 0.07], [0, 0.07])
    return p.map(([o, y]) => [o * k, y * k])
  },
  // Canto redondeado de una tabla gruesa (rústico)
  roundover(h = 0.04, out = 0.02) {
    const p = [[0, 0], [out - 0.008, 0], [out - 0.008, 0]]
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI
      p.push([out - 0.008 + Math.cos(a) * 0.008 * 1, h / 2 + Math.sin(a) * h / 2])
    }
    p.push([out - 0.008, h], [0, h])
    return p
  },
}

// ------------------------------------------------------------------ sombras horneadas
// Texturas de datos (no se liberan con disposeChildren, que solo libera las de canvas)
function alphaTexture(size, fn) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 255
      data[i + 3] = Math.round(255 * fn((x + 0.5) / size, (y + 0.5) / size))
    }
  }
  const t = new THREE.DataTexture(data, size, size)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export function shadowTextures() {
  // Mancha de sombra: llena en el centro y se desvanece en los bordes
  const soft = alphaTexture(64, (u, v) => {
    const e = (t) => smooth(0, 0.5, Math.min(t, 1 - t))
    return Math.pow(e(u) * e(v), 0.8)
  })
  // Oclusión de un hueco: oscuro en las esquinas y bordes, transparente en el centro
  const vignette = alphaTexture(64, (u, v) => {
    const e = (t, w) => 1 - smooth(0, w, Math.min(t, 1 - t))
    const side = e(u, 0.12)
    const bottom = 1 - smooth(0, 0.22, v)     // la balda de abajo (v = 0) oscurece más
    const top = 1 - smooth(0, 0.3, 1 - v)      // bajo la balda de arriba
    return Math.min(1, side * 0.8 + bottom * 0.9 + top * 0.7)
  })
  return { soft, vignette }
}

export function shadowMaterial(map, opacity) {
  const m = new THREE.MeshBasicMaterial({
    color: 0x000000, map, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  m.userData.owned = true
  return m
}

// Plano de sombra (no proyecta ni recibe sombras). `axis`: 'y' en el suelo, 'z' en la pared o el fondo.
export function shadowPlane(mat, w, h, axis = 'y') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
  if (axis === 'y') m.rotation.x = -Math.PI / 2
  m.renderOrder = 1
  m.castShadow = m.receiveShadow = false
  m.userData.decal = true
  return m
}
