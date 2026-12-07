// Objetos de decoración de la habitación 3D (ventana, cuadro, lámpara, planta, alfombra).
// Todo es geometría sencilla con materiales PBR: pesa unos KB y no depende de modelos externos.
import * as THREE from 'three'
import paintingUrl from '../../assets/textures/real/painting.webp'
import clothUrl from '../../assets/textures/real/cloth.webp'

const lin = (hex) => new THREE.Color(hex)

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

// Ventana: marco pintado, cristal con el exterior desenfocado (emisivo: es la fuente de luz) y alféizar
export function makeWindow() {
  const g = new THREE.Group()
  const W = 1.0
  const H = 1.3
  const paint = new THREE.MeshStandardMaterial({ color: lin('#f4f2ee'), roughness: 0.45 })
  const outside = canvasTexture(256, 320, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#9cc0e4'); sky.addColorStop(0.55, '#d6e5f0'); sky.addColorStop(1, '#e9eee6')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    c.filter = 'blur(14px)'
    const blobs = [[0.2, 0.75, 0.32, '#4f7a46'], [0.75, 0.8, 0.36, '#3c6b3f'], [0.5, 1.0, 0.45, '#6f8f52'], [0.85, 0.3, 0.2, '#ffffff']]
    blobs.forEach(([x, y, r, col]) => { c.fillStyle = col; c.beginPath(); c.arc(x * w, y * h, r * w, 0, Math.PI * 2); c.fill() })
  })
  const glass = new THREE.MeshBasicMaterial({ map: outside, color: lin('#ffffff').multiplyScalar(1.8), toneMapped: true })
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, H - 0.08), glass)
  pane.position.set(0, 0, 0.005)
  g.add(pane)
  const bar = (w, h, x, y, d = 0.06) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), paint)
    m.position.set(x, y, d / 2)
    g.add(m)
  }
  bar(W, 0.06, 0, H / 2 - 0.03); bar(W, 0.06, 0, -H / 2 + 0.03)
  bar(0.06, H, -W / 2 + 0.03, 0); bar(0.06, H, W / 2 - 0.03, 0)
  bar(0.035, H - 0.1, 0, 0, 0.04); bar(W - 0.1, 0.035, 0, 0.08, 0.04)
  const sill = mesh(new THREE.BoxGeometry(W + 0.12, 0.035, 0.14), paint)
  sill.position.set(0, -H / 2 - 0.015, 0.07)
  g.add(sill)
  return { object: g, size: { w: W, h: H } }
}

// Cuadro: marco de madera, paspartú y lienzo
export function makePainting(loader) {
  const g = new THREE.Group()
  const W = 0.62
  const H = 0.5
  const frameMat = new THREE.MeshStandardMaterial({ color: lin('#3b2a1c'), roughness: 0.45, metalness: 0.05 })
  const passe = new THREE.MeshStandardMaterial({ color: lin('#f2eee6'), roughness: 0.9 })
  const art = loader.load(paintingUrl)
  art.colorSpace = THREE.SRGBColorSpace
  const canvasMat = new THREE.MeshStandardMaterial({ map: art, roughness: 0.75 })
  const bar = (w, h, x, y) => {
    const m = mesh(new THREE.BoxGeometry(w, h, 0.035), frameMat)
    m.position.set(x, y, 0.0175)
    g.add(m)
  }
  bar(W, 0.04, 0, H / 2 - 0.02); bar(W, 0.04, 0, -H / 2 + 0.02); bar(0.04, H, -W / 2 + 0.02, 0); bar(0.04, H, W / 2 - 0.02, 0)
  const back = mesh(new THREE.PlaneGeometry(W - 0.06, H - 0.06), passe)
  back.position.z = 0.012
  g.add(back)
  const pic = mesh(new THREE.PlaneGeometry(W - 0.2, H - 0.2), canvasMat)
  pic.position.z = 0.014
  g.add(pic)
  return g
}

// Lámpara de pie con pantalla de tela iluminada desde dentro y su luz cálida
export function makeLamp() {
  const g = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({ color: lin('#1b1b1b'), roughness: 0.35, metalness: 0.8 })
  const base = mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.022, 40), metal)
  base.position.y = 0.0125
  const pole = mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.22, 12), metal)
  pole.position.y = 0.62
  const shadeMat = new THREE.MeshStandardMaterial({
    color: lin('#e8dcc0'), roughness: 0.95, side: THREE.DoubleSide,
    emissive: lin('#ffcf8a'), emissiveIntensity: 1.1, transparent: false,
  })
  const shade = mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.24, 48, 1, true), shadeMat, { cast: false })
  shade.position.y = 1.3
  const bulbLight = new THREE.PointLight(0xffc27a, 2.4, 5, 2)
  bulbLight.position.y = 1.26
  g.add(base, pole, shade, bulbLight)
  return g
}

// Planta en maceta de cerámica: hojas curvadas con un recorte en forma de hoja
export function makePlant() {
  const g = new THREE.Group()
  const potPts = [[0, 0], [0.13, 0], [0.155, 0.02], [0.17, 0.3], [0.175, 0.31], [0.16, 0.31], [0.15, 0.29]].map(([x, y]) => new THREE.Vector2(x, y))
  const ceramic = new THREE.MeshPhysicalMaterial({ color: lin('#f1ede6'), roughness: 0.35, clearcoat: 0.4 })
  const pot = mesh(new THREE.LatheGeometry(potPts, 48), ceramic)
  const soil = mesh(new THREE.CircleGeometry(0.152, 32), new THREE.MeshStandardMaterial({ color: lin('#2b2018'), roughness: 1 }))
  soil.rotation.x = -Math.PI / 2
  soil.position.y = 0.285
  g.add(pot, soil)

  const leafTex = canvasTexture(128, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const grad = c.createLinearGradient(0, h, 0, 0)
    grad.addColorStop(0, '#24502c'); grad.addColorStop(0.6, '#3f7a3e'); grad.addColorStop(1, '#5d9152')
    c.fillStyle = grad
    c.beginPath()
    c.moveTo(w / 2, h)
    c.bezierCurveTo(-w * 0.05, h * 0.6, w * 0.1, h * 0.15, w / 2, 0)
    c.bezierCurveTo(w * 0.9, h * 0.15, w * 1.05, h * 0.6, w / 2, h)
    c.fill()
    c.strokeStyle = 'rgba(210,235,190,.45)'
    c.lineWidth = 3
    c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, h * 0.04); c.stroke()
  })
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 })
  const rnd = mulberry(11)
  for (let i = 0; i < 14; i++) {
    const len = 0.45 + rnd() * 0.35
    const geo = new THREE.PlaneGeometry(0.11, len, 1, 10)
    geo.translate(0, len / 2, 0)
    const pos = geo.attributes.position
    const bend = 0.25 + rnd() * 0.45
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k) / len
      pos.setZ(k, bend * y * y * len)
      pos.setX(k, pos.getX(k) * (1 - Math.abs(pos.getX(k)) * 2))
    }
    geo.computeVertexNormals()
    const leaf = mesh(geo, leafMat)
    leaf.position.y = 0.28
    leaf.rotation.order = 'YXZ'
    leaf.rotation.y = (i / 14) * Math.PI * 2 + rnd() * 0.4
    leaf.rotation.x = -(0.05 + rnd() * 0.35)
    g.add(leaf)
  }
  return g
}

// Alfombra tejida con su cenefa
// `plain`: alfombra lisa de lana cruda con una cenefa fina (estilo «Señorial»)
export function makeRug(loader, width = 2.4, depth = 1.6, { plain = false } = {}) {
  const pattern = plain ? canvasTexture(512, 340, (c, w, h) => {
    c.fillStyle = '#cbbda4'; c.fillRect(0, 0, w, h)
    c.strokeStyle = '#a8977a'; c.lineWidth = 3; c.strokeRect(16, 16, w - 32, h - 32)
    c.strokeStyle = '#b8a98d'; c.lineWidth = 1.5; c.strokeRect(24, 24, w - 48, h - 48)
  }) : canvasTexture(512, 340, (c, w, h) => {
    c.fillStyle = '#8a3a28'; c.fillRect(0, 0, w, h)
    const bands = [[0, '#6f2e20'], [14, '#d9bd88'], [19, '#6f2e20'], [27, '#a84e36']]
    bands.forEach(([inset, col]) => { c.fillStyle = col; c.fillRect(inset, inset, w - inset * 2, h - inset * 2) })
    const rg = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2.4)
    rg.addColorStop(0, '#a84e36'); rg.addColorStop(0.55, '#a84e36'); rg.addColorStop(0.58, '#7d3524'); rg.addColorStop(0.62, '#a84e36'); rg.addColorStop(1, '#6f2e20')
    c.fillStyle = rg
    c.fillRect(34, 34, w - 68, h - 68)
  })
  const cloth = loader.load(clothUrl)
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping
  cloth.repeat.set(width * 22, depth * 22)
  const mat = new THREE.MeshStandardMaterial({ map: pattern, bumpMap: cloth, bumpScale: 2, roughness: 1 })
  const rug = mesh(new THREE.BoxGeometry(width, 0.008, depth), mat, { cast: false })
  rug.position.y = 0.004
  return rug
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Mesita redonda auxiliar (junto al sillón): tablero y pie de madera del estilo, o patas de hierro en industrial
export function makeSideTable(woodMaterial, { metal = null, height = 0.56 } = {}) {
  const g = new THREE.Group()
  const top = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.028, 48), woodMaterial)
  top.position.y = height - 0.014
  g.add(top)
  if (metal) {
    const iron = new THREE.MeshStandardMaterial({ color: lin(metal), roughness: 0.45, metalness: 0.85 })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      const leg = mesh(new THREE.CylinderGeometry(0.009, 0.009, height - 0.028, 10), iron)
      leg.position.set(Math.cos(a) * 0.17, (height - 0.028) / 2, Math.sin(a) * 0.17)
      leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08)
      g.add(leg)
    }
    const ring = mesh(new THREE.TorusGeometry(0.17, 0.006, 8, 40), iron)
    ring.rotation.x = Math.PI / 2
    ring.position.y = height * 0.35
    g.add(ring)
  } else {
    const pts = [[0, 0], [0.16, 0], [0.16, 0.02], [0.05, 0.05], [0.032, 0.12], [0.028, height - 0.1], [0.05, height - 0.03], [0, height - 0.03]]
    const stem = mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40), woodMaterial)
    g.add(stem)
  }
  return { object: g, top: height }
}

// Cortina de lino: paño con pliegues verticales, algo translúcido (la luz de la ventana la atraviesa)
export function makeCurtain(width = 0.6, height = 2.8) {
  const cloth = canvasTexture(64, 256, (c, w, h) => {
    c.fillStyle = '#e8dcc4'; c.fillRect(0, 0, w, h)
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,240' : '150,130,100'},0.08)`
      c.fillRect(Math.random() * w, 0, 1, h)
    }
  })
  const mat = new THREE.MeshStandardMaterial({
    map: cloth, roughness: 0.95, side: THREE.DoubleSide,
    emissive: lin('#ffe8c4'), emissiveIntensity: 0.22,
  })
  const geo = new THREE.PlaneGeometry(width, height, 64, 1)
  const pos = geo.attributes.position
  const folds = Math.max(3, Math.round(width / 0.11))
  for (let k = 0; k < pos.count; k++) {
    const u = pos.getX(k) / width + 0.5
    pos.setZ(k, Math.sin(u * folds * Math.PI * 2) * 0.03)
  }
  geo.computeVertexNormals()
  geo.translate(0, height / 2, 0)
  return mesh(geo, mat)
}
