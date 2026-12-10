// Motor de la vista 3D: habitación, muebles y libros con Three.js.
// Solo dibuja cuando algo cambia (cámara, arrastre, animación de un libro): en reposo no gasta GPU.
import * as THREE from 'three'
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
import { PostFX } from './postfx.js'
import { SpineAtlas, buildBook, bookDims, sharedBookMaterials, drawCover } from './books.js'
import { makeWindow, makePainting, makeLamp, makePlant, makeRug, makeSideTable, makeCurtain } from './decor.js'
import { BUILT_IN, buildBuiltIn, buildLadder, libraryMaterials, disposeLibraryMaterials, shelfOrnaments, mergeByMaterial } from './library.js'
import { LOFT, SHOWCASE, buildLoft, buildShowcase, buildLadderRail } from './zones.js'
import { LightBaker, albedoOf } from './bake.js'
import { woodBox, meterUV, moulding, PROFILES, shadowTextures, shadowMaterial, shadowPlane } from './joinery.js'
import woodNormalUrl from '../../assets/textures/real/wood-h-nor.webp'
import { loadModel, heightOf, disposeModels } from './models.js'
import { styleFor } from './styles.js'
import apartmentUrl from '../../assets/3d/apartment.exr?url'
import woodUrl from '../../assets/textures/real/wood-h.webp'
import floorUrl from '../../assets/textures/real/floor.webp'
import herringboneUrl from '../../assets/textures/real/herringbone.webp'
import plasterUrl from '../../assets/textures/real/plaster.webp'
import brickUrl from '../../assets/textures/real/brick.webp'
import concreteUrl from '../../assets/textures/real/concrete.webp'
import panelUrl from '../../assets/textures/real/panel-v.webp'
import wallpaperUrl from '../../assets/textures/wallpaper.svg'

const HDRI = { apartment: apartmentUrl }

// Texturas escaneadas de Poly Haven, si se descargaron con script/texturas_polyhaven.rb.
// import.meta.glob no falla si la carpeta está vacía: entonces se usan las texturas generadas.
const SCAN_FILES = import.meta.glob('../../assets/textures/scan/*.jpg', { eager: true, query: '?url', import: 'default' })
const SCAN_MANIFEST = Object.values(import.meta.glob('../../assets/textures/scan/manifest.json', { eager: true, import: 'default' }))[0] || {}
function scanSet(slot) {
  const file = (kind) => SCAN_FILES[`../../assets/textures/scan/${slot}_${kind}.jpg`]
  const info = SCAN_MANIFEST[slot]
  if (!info || !file('diff')) return null
  return { diff: file('diff'), nor: file('nor'), rough: file('rough'), size: info.size_m || [2, 2], rotate: !!info.rotate }
}
export const hasScans = () => Object.keys(SCAN_MANIFEST).some((slot) => scanSet(slot))

// Medidas del mueble en metros. El hueco útil es el mismo que en 2.5D (600 px a 0,55 px/mm ≈ 1,09 m)
const INNER = 1.09
const SIDE = 0.025
const BOARD = 0.022
const CLEAR = 0.3 // alto libre de cada balda
const DEPTH = 0.32
const PLINTH = 0.07
const CASE_W = INNER + SIDE * 2
const CASE_GAP = 0.12
const MAX_BOOK_H = 0.27
const PILE_KEY = 0
const MIN_DIST = 0.55 // lo más cerca que se acerca la cámara (desde el centro del mueble)

const damp = (current, target, k) => current + (target - current) * k
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }

// Sacar un libro para ver la tapa (ratón quieto encima o pulsación larga): tiempos y giro
const PEEK = { hover: 380, browse: 120, hold: 450, in: 560, out: 320, angle: 1.15, tilt: 0.1 }
const _q0 = new THREE.Quaternion()
const _q1 = new THREE.Quaternion()
const _qa = new THREE.Quaternion()
const _c0 = new THREE.Vector3()
const _c1 = new THREE.Vector3()
const _v = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _dir = new THREE.Vector3()
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const BAKED_ENV_BOOST = 1.2
// Fondo del suelo: en vertical (móvil) con varios módulos la cámara se aleja y con 7 m se veía el vacío
const FLOOR_D = 14
const X_AXIS = new THREE.Vector3(1, 0, 0)

export class Stage {
  constructor(canvas, { readonly = false, quality = 'high', effects = quality === 'high', onSelect, onMove, onHover, onPeek, onAnchors, onLost, onSlow, onZoom } = {}) {
    this.canvas = canvas
    this.readonly = readonly
    this.quality = quality
    this.cb = { onSelect, onMove, onHover, onPeek, onAnchors, onLost, onSlow, onZoom }

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.25))
    this.renderer.toneMapping = THREE.AgXToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.05, 30)
    this.loader = new THREE.TextureLoader()
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envCache = {}

    this.fx = new PostFX(this.renderer, this.scene, this.camera)
    this.fx.setEffects(effects)
    this.frameTimes = []

    this.textures = {}
    this.roomGroup = new THREE.Group()
    this.caseGroup = new THREE.Group()
    this.bookGroup = new THREE.Group()
    this.decorGroup = new THREE.Group()
    this.scene.add(this.roomGroup, this.caseGroup, this.bookGroup, this.decorGroup)

    this.shared = sharedBookMaterials()
    this.atlas = new SpineAtlas(() => this.invalidate())
    this.records = new Map() // id de user_book -> { mesh, signature, ... }
    this.lists = [] // baldas y pila: { key, books, slot }
    this.shelfSlots = []
    this.selectedId = null
    this.hoverId = null
    this.drag = null
    this.peekRec = null // libro sacado de la balda enseñando la tapa
    this.peekTimer = 0
    this.coverTex = new Map() // book_id -> textura de la portada (las últimas vistas)

    this.view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 }
    this.raycaster = new THREE.Raycaster()
    this.pointer = new THREE.Vector2()

    this.woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })
    this.backMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })
    this.metalMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.4, metalness: 0.85 })

    // Iluminación horneada (oclusión de la luz de la habitación), se rehace al cambiar la escena
    this.baker = new LightBaker(this.renderer, { quality })

    this.buildLights()
    this.bindEvents()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas.parentElement)
    this.resize()
  }

  // ------------------------------------------------------------------ texturas y estilo
  tex(url, { repeat = [1, 1], color = false } = {}) {
    const key = `${url}|${color}`
    let t = this.textures[key]
    if (!t) {
      t = this.loader.load(url, () => this.invalidate(true))
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
      this.textures[key] = t
    }
    t.repeat.set(...repeat)
    return t
  }

  async setStyle(name, decor) {
    this.styleName = name
    this.style = styleFor(name)
    this.decor = decor || []
    const s = this.style
    // Iluminación de una habitación real (HDRI de Poly Haven)
    const url = HDRI[s.hdri]
    if (!this.envCache[url]) {
      this.envCache[url] = new EXRLoader().loadAsync(url).then((tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping
        const env = this.pmrem.fromEquirectangular(tex).texture
        tex.dispose()
        return env
      })
    }
    const env = await this.envCache[url]
    if (this.disposed || this.styleName !== name) return
    this.scene.environment = env
    this.scene.environmentIntensity = s.envIntensity ?? 0.45
    this.scene.environmentRotation.set(0, s.sun === 'left' ? Math.PI * 0.5 : -Math.PI * 0.5, 0)
    this.renderer.toneMappingExposure = s.exposure

    // Madera del mueble: escaneada si la hay (teñida al color del estilo) o la veta generada
    const scan = scanSet('madera')
    for (const [mat, shade] of [[this.woodMat, 1], [this.backMat, 0.78]]) {
      if (scan) {
        // Las piezas tienen UV en unidades de 1,2 x 0,3 m (ver woodBox)
        this.applyScan(mat, scan, [1.2, 0.3], { color: s.wood.color, shade, roughness: s.wood.roughness + 0.25 })
      } else {
        // Relieve de la veta y los poros (script/textura_relieve.py): la luz rasante lo marca en los cantos
        const wood = this.tex(woodUrl)
        Object.assign(mat, { map: wood, bumpMap: null, normalMap: this.tex(woodNormalUrl), roughnessMap: null, roughness: mat === this.woodMat ? s.wood.roughness : 0.7 })
        const k = mat === this.woodMat ? 0.55 : 0.2
        mat.normalScale.set(k, k)
        mat.color.set(s.wood.color).multiplyScalar(2 * (shade === 1 ? 1 : 0.78))
      }
      mat.needsUpdate = true
    }

    this.buildRoom()
    if (this.wall) {
      this.buildCases()
      this.layoutAll(true)
    }
    this.buildDecor()
    if (this.wall) this.fitCamera()
    this.placeLights()
    this.invalidate(true)
  }

  // Material con mapas escaneados (color, relieve y rugosidad). `surface` = lo que mide en metros
  // la zona que cubre la UV 0..1; el tinte acerca el color de la foto al color del estilo.
  applyScan(mat, scan, surface, { color = null, shade = 1, roughness = 1, rotate = false } = {}) {
    // "rotate": true en el manifest gira la textura 90° (por si la veta de una foto va en el otro sentido)
    rotate = rotate !== scan.rotate
    const repeat = [surface[0] / scan.size[0], surface[1] / scan.size[1]]
    if (rotate) repeat.reverse()
    const prep = (t) => {
      t.center.set(0.5, 0.5)
      t.rotation = rotate ? Math.PI / 2 : 0
      return t
    }
    mat.map = prep(this.tex(scan.diff, { repeat, color: true }))
    mat.normalMap = prep(this.tex(scan.nor, { repeat }))
    mat.roughnessMap = prep(this.tex(scan.rough, { repeat }))
    mat.bumpMap = null
    mat.roughness = Math.min(1.4, roughness)
    mat.color.setScalar(shade)
    if (color) {
      this.tintFor(scan.diff, color).then((tint) => {
        mat.color.copy(tint).multiplyScalar(shade)
        this.invalidate()
      })
    }
    mat.needsUpdate = true
  }

  // Factor por canal que lleva el color medio de la foto al color del estilo (sin perder sus matices)
  tintFor(url, hex) {
    this.avgCache ||= {}
    this.avgCache[url] ||= new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        c.width = c.height = 8
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0, 8, 8)
        try {
          const d = ctx.getImageData(0, 0, 8, 8).data
          const avg = [0, 0, 0]
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) avg[k] += d[i + k] / 255 / 64
          resolve(new THREE.Color().setRGB(...avg, THREE.SRGBColorSpace))
        } catch {
          resolve(new THREE.Color(1, 1, 1)) // sin acceso a los píxeles: sin tinte
        }
      }
      img.onerror = () => resolve(new THREE.Color(1, 1, 1))
      img.crossOrigin = 'anonymous' // en desarrollo Vite sirve los archivos desde otro puerto
      img.src = url
    })
    return this.avgCache[url].then((avg) => {
      const target = new THREE.Color(hex)
      const f = (t, a) => Math.min(4, Math.max(0.15, t / Math.max(a, 0.01)))
      return new THREE.Color(f(target.r, avg.r), f(target.g, avg.g), f(target.b, avg.b))
    })
  }

  buildRoom() {
    disposeChildren(this.roomGroup)
    const s = this.style
    const wallW = 14
    const wallH = this.roomHeight || 3.2
    let wallMat
    const wallScan = s.scan?.wall && scanSet(s.scan.wall)
    if (wallScan) {
      wallMat = new THREE.MeshStandardMaterial()
      this.applyScan(wallMat, wallScan, [wallW, wallH], { color: s.wall.kind === 'brick' ? null : s.wall.color, rotate: s.wall.kind === 'panel' })
    } else if (s.wall.kind === 'brick') {
      const t = this.tex(brickUrl, { repeat: [wallW / 0.62, wallH / 0.62], color: true })
      const b = this.tex(brickUrl, { repeat: [wallW / 0.62, wallH / 0.62] })
      wallMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: -3, roughness: 0.9 })
      wallMat.color.set('#ffffff').multiplyScalar(0.9)
    } else if (s.wall.kind === 'wallpaper') {
      wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.wall.color), roughness: 0.85 })
      this.wallpaperTexture(s.wall.color).then((t) => {
        t.repeat.set(wallW / 0.32, wallH / 0.48)
        wallMat.map = t
        wallMat.color.set('#ffffff')
        wallMat.needsUpdate = true
        this.invalidate(true)
      })
      const p = this.tex(plasterUrl, { repeat: [wallW / 1.2, wallH / 1.2] })
      wallMat.bumpMap = p
      wallMat.bumpScale = 1.5
    } else {
      const map = { plaster: [plasterUrl, 1.2, 1.2], concrete: [concreteUrl, 1.4, 1.4], panel: [panelUrl, 0.6, 1.2] }[s.wall.kind]
      const t = this.tex(map[0], { repeat: [wallW / map[1], wallH / map[2]] })
      wallMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: s.wall.kind === 'panel' ? 2 : 1.2, roughness: 0.9 })
      wallMat.color.set(s.wall.color).multiplyScalar(2)
    }
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(wallW, wallH), wallMat)
    wall.position.set(0, wallH / 2, 0)
    wall.receiveShadow = true
    wall.userData.bake = 'shell' // recibe la oclusión, pero no tapa (es un plano analítico)
    wall.userData.bakeDensity = 0.5
    this.wallMesh = wall

    // Suelo de madera barnizada: una capa de laca refleja la luz de la habitación
    const floorMat = new THREE.MeshPhysicalMaterial({ clearcoat: s.floor.clearcoat ?? 0.25, clearcoatRoughness: 0.4 })
    const floorScan = s.scan?.floor && scanSet(s.scan.floor)
    if (s.floor.kind === 'herringbone') {
      // Espiga: textura de 0,85 m (script/textura_espiga.py)
      const t = this.tex(herringboneUrl, { repeat: [14 / 0.85, FLOOR_D / 0.85] })
      Object.assign(floorMat, { map: t, bumpMap: t, bumpScale: 1.2, roughness: s.floor.roughness })
      floorMat.color.set(s.floor.color).multiplyScalar(2)
    } else if (floorScan) {
      this.applyScan(floorMat, floorScan, [14, FLOOR_D], { color: s.floor.color, roughness: s.floor.roughness + 0.2 })
    } else {
      const floorT = this.tex(floorUrl, { repeat: [14 / 1.1, FLOOR_D / 1.1] })
      Object.assign(floorMat, { map: floorT, bumpMap: floorT, bumpScale: 1, roughness: s.floor.roughness })
      floorMat.color.set(s.floor.color).multiplyScalar(2)
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, FLOOR_D), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, FLOOR_D / 2)
    floor.receiveShadow = true
    floor.userData.bake = 'shell'
    floor.userData.bakeDensity = 0.3
    this.floorMesh = floor

    const baseMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.baseboard), roughness: 0.5 })
    const base = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.09, 0.016), baseMat)
    base.position.set(0, 0.045, 0.008)
    base.castShadow = base.receiveShadow = true
    base.userData.bakeDensity = 0.5

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 1 }))
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.set(0, wallH, 3.5)
    ceiling.userData.noBake = true
    this.roomGroup.add(wall, floor, base, ceiling)
    this.scheduleBake()
  }

  wallpaperTexture(color) {
    if (!this.wallpaperPromise) {
      this.wallpaperPromise = new Promise((resolve) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.src = wallpaperUrl
      })
    }
    return this.wallpaperPromise.then((img) => {
      const c = document.createElement('canvas')
      c.width = 160
      c.height = 240
      const ctx = c.getContext('2d')
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 160, 240)
      ctx.drawImage(img, 0, 0, 160, 240)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      return t
    })
  }

  // ------------------------------------------------------------------ iluminación horneada
  // Se hornea un poco después del último cambio (estilo, módulos, decoración, un modelo que llega)
  scheduleBake() {
    if (!this.baker?.supported || this.disposed) return
    clearTimeout(this.bakeTimer)
    this.baker.cancel()
    this.baking = true
    this.bakeTimer = setTimeout(() => this.runBake(), 300)
  }

  async runBake() {
    if (!this.style || this.disposed) return
    const receivers = []
    const occluders = []
    const mats = new Set()
    const bounds = new THREE.Box3()
    const box = new THREE.Box3()
    const geoUse = new Map()
    const visit = (o) => {
      if (!o.visible || o.userData.noBake || o.isLight) return
      if (o.isMesh && o.geometry?.attributes.position && !o.userData.decal) {
        const mat = o.material
        const solid = (m) => m.visible && !m.transparent && !(m.alphaTest > 0) && m.colorWrite !== false
        const isOcc = o.userData.bake !== 'shell' && [].concat(mat).every(solid)
        const isRecv = !Array.isArray(mat) && mat.isMeshStandardMaterial && solid(mat) &&
          o.userData.shared !== true && !o.userData.book && !o.isInstancedMesh && !o.isSkinnedMesh
        geoUse.set(o.geometry, (geoUse.get(o.geometry) || 0) + 1)
        if (isOcc) {
          occluders.push(o)
          bounds.union(box.setFromObject(o))
        }
        if (isRecv) {
          receivers.push(o)
          mats.add(mat)
        }
      }
      for (const c of o.children) visit(c)
    }
    ;[this.roomGroup, this.caseGroup, this.decorGroup].forEach((g) => { g.updateMatrixWorld(true); visit(g) })
    if (bounds.isEmpty()) return
    bounds.expandByScalar(0.3)
    // Una geometría compartida por varias mallas: cada receptora se queda con su copia (su uv1 es suya)
    const seen = new Set()
    for (const m of receivers) {
      if (seen.has(m.geometry) || geoUse.get(m.geometry) > 1) {
        m.geometry = m.geometry.clone()
      }
      seen.add(m.geometry)
    }
    const sunSide = this.style.sun === 'left' ? -1 : 1
    let tex
    try {
      tex = await this.baker.bake({
        receivers, occluders, bounds,
        room: {
          floorY: 0, wallZ: 0, keyDir: new THREE.Vector3(sunSide * 0.6, 0.7, 1),
          // Rebote de color: el suelo y la pared tiñen lo que tienen cerca (y la madera a ellos)
          floorColor: albedoOf(this.floorMesh?.material), wallColor: albedoOf(this.wallMesh?.material),
          bounce: this.style.bounce ?? 0.7, saturation: this.style.bleed ?? 1.25,
          // El sol que cae en el suelo y en los muebles también rebota: cuánto más que la luz de la sala
          sunDir: this.sun.position.clone().sub(this.sun.target.position).normalize(),
          sunGain: this.sun.intensity / (Math.PI * (this.style.envIntensity ?? 0.45) * BAKED_ENV_BOOST),
        },
      })
    } catch (error) {
      console.warn('No se pudo hornear la iluminación', error)
      this.baking = false
      return
    }
    if (!tex || this.disposed) return
    const strength = this.style.bake ?? 1
    for (const mat of mats) {
      const fresh = !mat.aoMap || mat.defines?.BAKED_RGB === undefined
      mat.defines = { ...mat.defines, BAKED_RGB: '' }
      mat.aoMap = tex
      mat.aoMapIntensity = strength
      if (fresh) mat.needsUpdate = true
    }
    // Copias de materiales que aún apuntan al atlas anterior (ya liberado): al nuevo (sin uv1 lee el blanco)
    this.scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) {
        if (m.aoMap?.userData.rt && m.aoMap !== tex) m.aoMap = tex
        if (m.aoMap === tex && m.defines?.BAKED_RGB === undefined) { m.defines = { ...m.defines, BAKED_RGB: '' }; m.needsUpdate = true }
      }
    })
    // Las sombras falsas (planos) ya no hacen falta: ahora la oclusión es la de verdad
    this.caseGroup.traverse((o) => { if (o.userData.decal) o.visible = false })
    this.baked = true
    this.baking = false
    // Con los rincones ya apagados, la luz de la habitación puede subir un poco en lo abierto
    this.scene.environmentIntensity = (this.style.envIntensity ?? 0.45) * BAKED_ENV_BOOST
    this.bakeInfo = this.baker.info
    if (import.meta.env.DEV) console.log('[bake]', JSON.stringify(this.bakeInfo))
    this.invalidate()
  }

  // Para comparar (desde la consola en desarrollo): con o sin la iluminación horneada
  setBakedLighting(on) {
    const tex = this.baker?.texture
    if (!tex) return
    this.scene.traverse((o) => {
      if (o.userData.decal) o.visible = !on
      for (const m of [].concat(o.material || [])) if (m.aoMap === tex) m.aoMapIntensity = on ? this.style.bake ?? 1 : 0
    })
    this.scene.environmentIntensity = (this.style.envIntensity ?? 0.45) * (on ? BAKED_ENV_BOOST : 1)
    this.invalidate()
  }

  // ------------------------------------------------------------------ luces
  buildLights() {
    this.sun = new THREE.DirectionalLight(0xffe2bf, 2.4)
    this.sun.castShadow = true
    const sh = this.sun.shadow
    sh.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024)
    sh.camera.left = -3.5; sh.camera.right = 3.5; sh.camera.top = 3; sh.camera.bottom = -1
    sh.camera.near = 0.5; sh.camera.far = 12
    sh.bias = -0.0003
    sh.normalBias = 0.015
    sh.radius = 3
    this.scene.add(this.sun, this.sun.target)
    this.fill = new THREE.HemisphereLight(0xfff4e6, 0x3a2a1e, 0.25)
    this.scene.add(this.fill)
  }

  placeLights() {
    const side = this.style.sun === 'left' ? -1 : 1
    this.sun.position.set(side * 3.2, 3.4, 3.6)
    this.sun.target.position.set(0, 0.7, 0)
    this.sun.intensity = this.decor.includes('ventana') ? 2.6 : 2.0
  }

  // ------------------------------------------------------------------ datos
  setData(wall, pile, favorites = []) {
    this.wall = wall
    this.pile = pile
    this.favorites = favorites
    this.buildCases()
    this.syncBooks()
    this.layoutAll(true)
    this.buildDecor()
    this.fitCamera()
    this.invalidate(true)
  }

  buildCases() {
    disposeChildren(this.caseGroup, false)
    this.ladder = null
    this.shelfSlots = []
    this.ornaments = new Map()
    this.showcasePicks = []
    // Módulos del suelo y del altillo (tier 1), que van encima con su propio suelo
    const ground = this.wall.bookcases.filter((bc) => !bc.tier)
    const loft = this.wall.bookcases.filter((bc) => bc.tier === 1)
    if (this.style?.builtIn) this.buildBuiltInCases(ground)
    else this.buildCaseRow(ground)
    this.buildZones(loft)
    this.finishCases()
  }

  // Una fila de módulos. Con `baseY` > 0 es la fila del altillo (no cambia el encuadre base).
  buildCaseRow(cases, baseY = 0) {
    const cfg = { plinth: PLINTH, kick: 0.035, bevel: 0.0025, top: 'overhang', ...this.style?.case }
    const total = cases.length * CASE_W + (cases.length - 1) * CASE_GAP
    const row = { left: -total / 2, right: total / 2, height: 0 }
    if (!baseY) this.extent = row
    // Zócalo y patas en un tono más oscuro: quedan a la sombra bajo el mueble
    const shadeMat = this.woodMat.clone()
    shadeMat.color.multiplyScalar(0.5)
    shadeMat.userData.owned = true
    const lift = cfg.legs || 0
    const y0 = lift + cfg.plinth // cara de abajo de la balda inferior
    const bevel = cfg.bevel
    // El marco frontal tapa un poco el hueco: los libros empiezan donde acaba el marco
    const frameIn = cfg.stile ? Math.max(0, cfg.stile - 0.004 - SIDE) : 0
    const front = DEPTH - 0.012
    cases.forEach((bc, ci) => {
      const x0 = -total / 2 + ci * (CASE_W + CASE_GAP)
      const n = bc.shelves.length
      const H = y0 + n * (CLEAR + BOARD) + BOARD
      const g = new THREE.Group()
      g.position.set(x0, baseY, 0)
      const add = (w, h, d, x, y, z, vertical, mat = this.woodMat, bv = bevel) => {
        const m = new THREE.Mesh(woodBox(w, h, d, vertical, bv), mat)
        m.position.set(x + w / 2, y + h / 2, z + d / 2)
        m.castShadow = m.receiveShadow = true
        g.add(m)
        return m
      }
      const addGeo = (geo, mat = this.woodMat) => {
        const m = new THREE.Mesh(geo, mat)
        m.castShadow = m.receiveShadow = true
        g.add(m)
        return m
      }

      // Costados y fondo
      add(SIDE, H - lift, DEPTH, 0, lift, 0, true)
      add(SIDE, H - lift, DEPTH, CASE_W - SIDE, lift, 0, true)
      this.buildBack(add, cfg, lift, H)

      // Parte de abajo: zócalo retranqueado, faldón, moldura o patas
      if (cfg.plinth > 0) {
        add(INNER, cfg.plinth, 0.02, SIDE, lift, DEPTH - cfg.kick - 0.02, false, shadeMat, 0.001)
      }
      if (cfg.skirt) {
        // Faldón de tablón, a ras del frente y algo más ancho que el mueble
        add(CASE_W + 0.01, cfg.plinth, 0.028, -0.005, lift, DEPTH - 0.006, false, this.woodMat, bevel)
      }
      if (cfg.base) {
        const prof = PROFILES[cfg.base](cfg.baseScale || 1)
        const m = addGeo(moulding(prof, CASE_W, DEPTH))
        m.position.y = lift
      }
      if (cfg.legs) {
        // Patas torneadas que se abren un poco, con un travesaño bajo la balda de abajo
        const legGeo = new THREE.CylinderGeometry(0.017, 0.011, lift + 0.01, 18)
        legGeo.translate(0, -(lift + 0.01) / 2 + 0.01, 0)
        for (const [lx, lz, sx, sz] of [[0.07, 0.07, -1, -1], [CASE_W - 0.07, 0.07, 1, -1], [0.07, DEPTH - 0.06, -1, 1], [CASE_W - 0.07, DEPTH - 0.06, 1, 1]]) {
          const leg = addGeo(legGeo.clone())
          leg.position.set(lx, lift, lz)
          leg.rotation.set(sz * 0.08, 0, -sx * 0.08)
        }
        legGeo.dispose()
        add(INNER, 0.04, 0.02, SIDE, lift - 0.035, DEPTH - 0.04, false, this.woodMat, 0.004)
      }

      // Baldas (con su canto, si el estilo lo lleva)
      bc.shelves.forEach((shelf, i) => {
        const y = y0 + (n - 1 - i) * (CLEAR + BOARD)
        add(INNER, BOARD, DEPTH - 0.012, SIDE, y, 0.008, false)
        if (cfg.lip && i < n - 1) this.addLip(add, cfg.lip, y)
        this.shelfSlots.push({
          key: shelf.id, shelf, caseIndex: ci, loft: baseY > 0,
          x0: x0 + SIDE + frameIn + 0.004, x1: x0 + SIDE + INNER - frameIn - 0.004, y: baseY + y + BOARD, front,
        })
      })
      add(INNER, BOARD, DEPTH - 0.012, SIDE, H - BOARD, 0.008, false)

      // Marco frontal: montantes delante de los costados y travesaño arriba
      if (cfg.stile) {
        const sw = cfg.stile
        const from = cfg.base ? lift + 0.03 : lift
        add(sw, H - from, 0.02, -0.004, from, DEPTH, true)
        add(sw, H - from, 0.02, CASE_W - sw + 0.004, from, DEPTH, true)
        add(CASE_W - 2 * sw + 0.008, 0.05, 0.018, sw - 0.004, H - 0.05, DEPTH)
        // Junquillo (media caña) en el borde interior de cada montante
        if (cfg.base) {
          for (const bx of [sw - 0.004, CASE_W - sw + 0.004]) {
            const bead = addGeo(meterUV(new THREE.CylinderGeometry(0.005, 0.005, H - from - 0.06, 10), 1))
            bead.position.set(bx, from + (H - from - 0.05) / 2, DEPTH + 0.016)
          }
        }
      }

      // Remate de arriba
      let top = H
      if (cfg.top === 'flush') {
        add(CASE_W, 0.024, DEPTH, 0, H, 0, false, this.woodMat, bevel * 1.5)
        top += 0.024
      } else if (cfg.top === 'plank') {
        add(CASE_W + 0.05, 0.045, DEPTH + 0.04, -0.025, H, 0, false, this.woodMat, bevel * 1.3)
        top += 0.045
      } else if (!cfg.crown) {
        add(CASE_W + 0.03, 0.03, DEPTH + 0.025, -0.015, H, 0)
        top += 0.03
      }
      if (cfg.crown) {
        const k = cfg.crownScale || 1
        const prof = PROFILES[cfg.crown](k)
        const ch = prof[prof.length - 1][1]
        const m = addGeo(moulding(prof, CASE_W, DEPTH + (cfg.stile ? 0.02 : 0)))
        m.position.y = H
        add(CASE_W, 0.02, DEPTH, 0, H + ch - 0.021, 0, false, this.woodMat, 0.001) // tapa
        top += ch
      }
      if (this.styleName === 'industrial') {
        // Bastidor de acero: cantoneras hasta el suelo, pletinas arriba y abajo y tacos de apoyo
        for (const x of [-0.002, CASE_W - 0.016]) add(0.018, top, 0.018, x, 0, DEPTH - 0.012, true, this.metalMat, 0.0015)
        add(CASE_W, 0.03, 0.006, 0, 0.012, DEPTH + 0.002, false, this.metalMat, 0.001)
        for (const x of [0.005, CASE_W - 0.045]) add(0.04, 0.012, DEPTH, x, 0, 0, false, this.metalMat, 0.002)
      }
      row.height = Math.max(row.height, baseY + top + 0.02)
      mergeByMaterial(g)
      this.caseGroup.add(g)
      this.addCaseShadows(x0, CASE_W, DEPTH, top, y0, n, cfg, baseY)
    })
    return row
  }

  // Lo que se desbloquea con los niveles: vitrina de favoritos, escalera corrediza y altillo
  buildZones(loft) {
    const decor = this.decor || []
    const sunSide = this.style?.sun === 'left' ? -1 : 1
    const ground = { ...this.extent }
    // Escalera corrediza en muebles normales (el empotrado ya trae la suya)
    if (decor.includes('escalera') && !this.style?.builtIn && ground.height > 0.9) {
      const { group, rail } = buildLadderRail({ left: ground.left + 0.02, right: ground.right - 0.02, y: ground.height - 0.07, z: DEPTH + 0.07 })
      this.caseGroup.add(group)
      const ladder = buildLadder({ rail, floorZ: DEPTH + 0.5, woodMat: this.woodMat })
      ladder.position.x = -sunSide * (ground.right - 0.45)
      this.caseGroup.add(ladder)
      this.ladder = ladder
    }
    // Vitrina de favoritos, junto al mueble del lado del rincón de lectura
    if (decor.includes('vitrina')) {
      const side = -sunSide
      const { group, picks } = buildShowcase({
        books: this.favorites || [], height: Math.min(ground.height, 1.6), woodMat: this.woodMat, backMat: this.backMat,
        loader: this.loader, onCover: () => this.invalidate(),
      })
      const x = side < 0 ? this.extent.left - 0.14 - SHOWCASE.w : this.extent.right + 0.14
      group.position.set(x, 0, 0.01)
      this.caseGroup.add(group)
      this.showcasePicks = picks
      if (side < 0) this.extent.left = x
      else this.extent.right = x + SHOWCASE.w
      const t = (this.shadowTex ||= shadowTextures())
      const sh = shadowPlane(shadowMaterial(t.soft, 0.7), SHOWCASE.w + 0.1, SHOWCASE.d + 0.1, 'y')
      sh.position.set(x + SHOWCASE.w / 2, 0.0015, SHOWCASE.d / 2)
      this.caseGroup.add(sh)
    }
    // Altillo: suelo sobre los muebles, barandilla, escalera de caracol y los módulos de arriba
    if (loft.length) {
      const y = ground.height + LOFT.gap
      const row = this.buildCaseRow(loft, y + LOFT.deck)
      const built = buildLoft({
        span: { left: Math.min(ground.left, row.left), right: Math.max(ground.right, row.right) },
        y, depth: DEPTH, side: sunSide, woodMat: this.woodMat, metalMat: this.metalMat, styleName: this.styleName,
      })
      this.caseGroup.add(built.group)
      this.loftStair = built.stair
      this.extent.left = Math.min(this.extent.left, built.extent.left)
      this.extent.right = Math.max(this.extent.right, built.extent.right)
      this.extent.height = Math.max(row.height, built.extent.top + LOFT.rail)
    } else {
      this.loftStair = null
    }
    // La habitación crece hacia arriba si hace falta (altillo sobre un mueble alto)
    const roomH = Math.max(3.2, this.extent.height + 0.3)
    if (roomH !== this.roomHeight) {
      this.roomHeight = roomH
      if (this.style) this.buildRoom()
    }
  }

  // Fondo del mueble: tablero liso o tablas machihembradas (el chaflán de cada tabla hace la junta)
  buildBack(add, cfg, lift, H) {
    const z = 0.004
    if (!cfg.planks) return add(INNER, H - lift - 0.01, 0.008, SIDE, lift + 0.005, z, true, this.backMat, 0.001)
    if (cfg.planks === 'v') {
      const count = Math.round(INNER / 0.1)
      const w = INNER / count
      for (let i = 0; i < count; i++) add(w, H - lift - 0.01, 0.01, SIDE + i * w, lift + 0.005, z, true, this.backMat, 0.0025)
    } else {
      const count = Math.round((H - lift) / 0.14)
      const h = (H - lift - 0.01) / count
      for (let i = 0; i < count; i++) add(INNER, h, 0.01, SIDE, lift + 0.005 + i * h, z, false, this.backMat, 0.003)
    }
  }

  // Canto de la balda: listón de madera o pletina de acero que cuelga bajo el frente
  addLip(add, kind, y) {
    const h = kind === 'metal' ? 0.028 : 0.036
    add(INNER, h, kind === 'metal' ? 0.005 : 0.018, SIDE, y + BOARD - h, DEPTH - 0.004, false, kind === 'metal' ? this.metalMat : this.woodMat, kind === 'metal' ? 0.001 : 0.003)
  }

  // Oclusión horneada: sombra de contacto en el suelo, halo en la pared y penumbra al fondo de cada hueco
  addCaseShadows(x0, w, d, top, y0, n, cfg, baseY = 0) {
    const t = (this.shadowTex ||= shadowTextures())
    const g = new THREE.Group()
    g.position.y = baseY
    const floorM = shadowMaterial(t.soft, cfg.legs ? 0.5 : 0.75)
    const floor = shadowPlane(floorM, w + (cfg.legs ? 0.22 : 0.12), d + (cfg.legs ? 0.2 : 0.12), 'y')
    floor.position.set(x0 + w / 2, 0.0015, d / 2 + 0.01)
    const wallM = shadowMaterial(t.soft, 0.32)
    const wall = shadowPlane(wallM, w + 0.22, top + 0.16, 'z')
    wall.position.set(x0 + w / 2, top / 2, 0.0012)
    g.add(floor, wall)
    const holeM = shadowMaterial(t.vignette, 0.5)
    for (let i = 0; i < n; i++) {
      const y = y0 + i * (CLEAR + BOARD) + BOARD
      const hole = shadowPlane(holeM, INNER, CLEAR, 'z')
      hole.position.set(x0 + SIDE + INNER / 2, y + CLEAR / 2, cfg.planks ? 0.0145 : 0.0125)
      g.add(hole)
    }
    this.caseGroup.add(g)
  }

  finishCases() {
    this.pileSlot = { key: PILE_KEY, pile: true }
    this.placePile()
    this.lists = [
      ...this.shelfSlots.map((slot) => ({ key: slot.key, books: slot.shelf.books, slot })),
      { key: PILE_KEY, books: this.pile.books, slot: this.pileSlot },
    ]
    this.renderer.shadowMap.needsUpdate = true
    this.scheduleBake()
  }

  // Estilo empotrado («Señorial», library.js): un solo mueble de pared a pared, con escalera y objetos
  buildBuiltInCases(cases) {
    this.libMats ||= libraryMaterials()
    const built = buildBuiltIn(cases, {
      woodMat: this.woodMat, backMat: this.backMat, mats: this.libMats, woodBox,
      inner: INNER, board: BOARD, clear: CLEAR, depth: DEPTH,
    })
    this.caseGroup.add(built.group)
    this.shelfSlots = built.slots
    this.extent = { left: built.extent.left, right: built.extent.right, height: built.extent.height }
    // Escalera corrediza apoyada en el último módulo, del lado contrario a la ventana
    const side = this.style.sun === 'left' ? 1 : -1
    const ladder = buildLadder({ rail: built.rail, floorZ: DEPTH + 0.62, woodMat: this.woodMat })
    ladder.position.x = side * (built.extent.right - BUILT_IN.end - 0.32)
    this.caseGroup.add(ladder)
    this.ladder = ladder
    // Una luz cálida por módulo, delante y arriba, para que la luz de las baldas alcance a los libros
    cases.slice(0, 8).forEach((_, ci) => {
      const x = built.extent.left + BUILT_IN.end + ci * (INNER + BUILT_IN.pilaster) + INNER / 2
      const l = new THREE.SpotLight(0xffc483, 1.6, 4, 0.75, 0.9, 2)
      l.position.set(x, built.extent.top - 0.05, DEPTH + 0.55)
      l.target.position.set(x, BUILT_IN.base + 0.3, 0)
      this.caseGroup.add(l, l.target)
    })
    // Sombra de contacto del bajo en el suelo y halo en la pared por encima de la cornisa
    const t = (this.shadowTex ||= shadowTextures())
    const floorShadow = shadowPlane(shadowMaterial(t.soft, 0.8), built.extent.right - built.extent.left + 0.1, BUILT_IN.cabinet + 0.14, 'y')
    floorShadow.position.set((built.extent.left + built.extent.right) / 2, 0.0015, BUILT_IN.cabinet / 2 + 0.01)
    this.caseGroup.add(floorShadow)
    for (const slot of this.shelfSlots) {
      const items = shelfOrnaments(slot.shelf.id, this.libMats)
      // Aparecen y desaparecen según los libros: no entran en el horneado
      items.forEach((o) => { o.object.visible = false; o.object.userData.noBake = true; this.caseGroup.add(o.object) })
      this.ornaments.set(slot.key, items)
    }
  }

  // Coloca los objetos de cada balda en el hueco que dejan los libros (de derecha a izquierda)
  placeOrnaments() {
    if (!this.ornaments?.size) return
    for (const slot of this.shelfSlots) {
      const items = this.ornaments.get(slot.key)
      if (!items) continue
      let right = slot.x1 - 0.03
      const limit = (slot.booksEnd ?? slot.x0) + 0.04
      for (const o of items) {
        const fits = right - o.width >= limit
        o.object.visible = fits
        if (!fits) continue
        o.object.position.set(right - o.width / 2, slot.y, 0.03 + (o.depth || 0.1) / 2)
        right -= o.width + 0.03
      }
    }
  }

  // La pila de pendientes va en el suelo, del lado de la ventana; en móvil (vertical), delante del mueble
  placePile() {
    if (!this.pileSlot) return
    const portrait = this.camera.aspect < 1
    const side = this.style?.sun === 'right' ? 1 : -1
    if (portrait) Object.assign(this.pileSlot, { x: this.extent.left + 0.06, z: DEPTH + 0.45 })
    else if (this.style?.builtIn) Object.assign(this.pileSlot, { x: side < 0 ? this.extent.left + 0.2 : this.extent.right - 0.65, z: BUILT_IN.cabinet + 0.3 })
    else Object.assign(this.pileSlot, { x: side < 0 ? this.extent.left - 0.42 : this.extent.right + 0.18, z: 0.62 })
    this.portrait = portrait
  }

  syncBooks() {
    const seen = new Set()
    let dead = 0
    for (const list of this.lists) {
      for (const book of list.books) {
        seen.add(book.id)
        const sig = [book.title, book.spine_color, JSON.stringify(book.spine_design), book.publisher, book.status, book.status === 'leyendo' ? book.progress : '', Math.min(3, book.notes_count || 0), book.favorite, book.spine_photo_url, book.height_mm, book.thickness_mm, (book.authors || [])[0]].join('|')
        const rec = this.records.get(book.id)
        if (rec && rec.signature === sig) { rec.book = book; continue }
        if (rec) { this.removeRecord(rec); dead++ }
        this.addRecord(book, sig)
      }
    }
    for (const rec of [...this.records.values()]) if (!seen.has(rec.book.id)) { this.removeRecord(rec); dead++ }
    this.deadSlots = (this.deadSlots || 0) + dead
    // Si el atlas acumula muchos huecos de libros que ya no están, se rehace entero
    if (this.deadSlots > 80 && this.deadSlots > this.records.size) {
      const books = [...this.records.values()].map((r) => [r.book, r.signature])
      books.forEach(([b]) => this.removeRecord(this.records.get(b.id)))
      this.atlas.dispose()
      books.forEach(([b, sig]) => this.addRecord(b, sig))
      this.deadSlots = 0
    }
  }

  addRecord(book, signature) {
    const dims = bookDims(book, MAX_BOOK_H)
    const { geometry, materials } = buildBook(book, dims, this.atlas, this.shared)
    const mesh = new THREE.Mesh(geometry, materials)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.bookId = book.id
    mesh.rotation.order = 'YXZ'
    this.bookGroup.add(mesh)
    const rec = { book, signature, mesh, dims, pos: null, rot: { x: 0, y: 0, z: 0 }, target: null, pull: 0, peekT: 0 }
    this.records.set(book.id, rec)
    return rec
  }

  removeRecord(rec) {
    if (rec === this.peekRec) this.setPeek(null, { instant: true })
    if (rec.coverMesh) { rec.coverMesh.geometry.dispose(); rec.coverMesh.material.dispose() }
    this.bookGroup.remove(rec.mesh)
    rec.mesh.geometry.dispose()
    this.records.delete(rec.book.id)
  }

  // Calcula dónde va cada libro. `gap` deja hueco para el libro que se está arrastrando.
  layoutAll(snap = false, gap = null) {
    if (!this.lists.length) return
    for (const list of this.lists) {
      const books = list.books.filter((b) => !this.drag || b.id !== this.drag.id)
      if (list.slot.pile) this.layoutPile(list, books, gap?.key === list.key ? gap : null)
      else this.layoutShelf(list, books, gap?.key === list.key ? gap : null)
    }
    this.placeOrnaments()
    if (snap) {
      for (const rec of this.records.values()) {
        if (!rec.target) continue
        rec.pos = { ...rec.target.pos }
        rec.rot = { ...rec.target.rot }
        this.applyRecord(rec)
      }
      this.renderer.shadowMap.needsUpdate = true
    }
  }

  layoutShelf(list, books, gap) {
    const { x0, x1, y, front } = list.slot
    const widths = books.map((b) => this.records.get(b.id)?.dims.w || 0.02)
    const gapW = gap ? gap.width + 0.004 : 0
    const used = widths.reduce((a, w) => a + w + 0.0008, 0) + gapW
    const avail = x1 - x0
    const squeeze = used > avail ? avail / used : 1
    let x = x0
    books.forEach((book, i) => {
      if (gap && gap.index === i) x += gapW * squeeze
      const rec = this.records.get(book.id)
      if (!rec) return
      const w = rec.dims.w * squeeze
      const h = rec.dims.h
      // Cada libro un pelín más metido o más fuera, como en una estantería de verdad
      const inset = ((book.book_id ?? book.id) * 7919 % 7) * 0.0012
      let lean = 0
      if (!gap && i === books.length - 1 && books.length >= 3 && avail - used > 0.127) {
        const prev = this.records.get(books[i - 1].id)
        if (prev && prev.dims.h >= h - 0.01) lean = (7 + (book.id % 4)) * Math.PI / 180
      }
      const shift = lean ? Math.sin(lean) * h : 0
      rec.target = {
        pos: { x: x + shift, y, z: front - inset },
        rot: { x: 0, y: 0, z: lean },
        scaleX: squeeze,
      }
      x += w + 0.0008 + shift
    })
    list.slot.booksEnd = x
  }

  layoutPile(list, books, gap) {
    const { x, z } = list.slot
    let top = 0
    const all = [...books]
    if (gap) all.splice(gap.index, 0, null)
    all.forEach((book, i) => {
      if (!book) { top += gap.width; return }
      const rec = this.records.get(book.id)
      if (!rec) return
      const { w, h } = rec.dims
      const jitter = (((book.book_id ?? book.id) * 2654435761) % 1000) / 1000 - 0.5
      // Tumbado con la cabeza a la izquierda: el lomo mira a la cámara y su texto se lee de izquierda a derecha
      rec.target = {
        pos: { x: x + h + jitter * 0.03, y: top, z: z + jitter * 0.02 },
        rot: { x: 0, y: jitter * 0.12, z: Math.PI / 2 },
        scaleX: 1,
      }
      top += w + 0.0004
      void i
    })
  }

  applyRecord(rec) {
    const m = rec.mesh
    m.position.set(rec.pos.x, rec.pos.y, rec.pos.z + rec.pull)
    m.rotation.set(rec.rot.x, rec.rot.y + rec.pull * -1.2, rec.rot.z)
    m.scale.x = rec.target?.scaleX ?? 1
    if (rec.peekT > 0) this.applyPeek(rec)
  }

  // ------------------------------------------------------------------ ver la tapa
  // El libro sale de la balda hacia la cámara (por la misma línea de visión, así sigue "en su sitio" en
  // pantalla), crece hasta que la tapa se lee bien y gira para enseñarla. La ficha la pinta Room3D.
  schedulePeek(rec, delay) {
    clearTimeout(this.peekTimer)
    this.peekTimer = setTimeout(() => {
      if (!this.disposed && !this.drag && !this.press && !this.pinch && this.hoverId === rec.book.id) this.setPeek(rec)
    }, delay)
  }

  setPeek(rec, { touch = false, instant = false } = {}) {
    clearTimeout(this.peekTimer)
    const old = this.peekRec
    if (old && old !== rec) {
      this.peekEnded = performance.now()
      if (instant) { old.peekT = 0; this.applyRecord(old); this.endPeekVisuals(old) }
    }
    this.peekRec = rec
    this.peekTouch = touch
    if (rec) {
      this.ensureCover(rec)
      rec.mesh.castShadow = false
    }
    this.emitPeek(true)
    this.invalidate(true)
  }

  endPeekVisuals(rec) {
    if (rec.coverMesh) rec.coverMesh.visible = false
    rec.mesh.castShadow = true
    this.renderer.shadowMap.needsUpdate = true
  }

  // Plano con la portada sobre la tapa delantera (a la derecha del lomo). Mientras llega la imagen
  // real (servida por /books/:id/cover para poder usarla en WebGL) se ve una dibujada con el diseño del lomo.
  ensureCover(rec) {
    const { w, h, d } = rec.dims
    if (!rec.coverMesh) {
      const geo = new THREE.PlaneGeometry(d - 0.002, h - 0.002)
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: this.atlas.envIntensity })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.rotation.y = Math.PI / 2
      mesh.position.set(w + 0.0004, h / 2, -d / 2)
      rec.mesh.add(mesh)
      rec.coverMesh = mesh
    }
    rec.coverMesh.visible = true
    const mat = rec.coverMesh.material
    const book = rec.book
    const key = book.book_id ?? book.id
    let entry = this.coverTex.get(key)
    if (!entry) {
      const tex = new THREE.CanvasTexture(drawCover(book))
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      entry = { tex, real: false }
      this.coverTex.set(key, entry)
      if (book.cover_url && book.book_id) {
        this.loader.load(`/books/${book.book_id}/cover`, (img) => {
          if (this.disposed) return img.dispose()
          img.colorSpace = THREE.SRGBColorSpace
          img.anisotropy = 8
          entry.tex.dispose()
          entry.tex = img
          entry.real = true
          for (const r of this.records.values()) if (r.coverMesh && (r.book.book_id ?? r.book.id) === key) { r.coverMesh.material.map = img; r.coverMesh.material.needsUpdate = true }
          this.invalidate()
        }, undefined, () => {})
      }
      // Solo se guardan las últimas portadas vistas
      if (this.coverTex.size > 30) {
        const [oldKey, oldEntry] = this.coverTex.entries().next().value
        if (![...this.records.values()].some((r) => r.coverMesh?.visible && (r.book.book_id ?? r.book.id) === oldKey)) {
          oldEntry.tex.dispose()
          this.coverTex.delete(oldKey)
        }
      }
    } else {
      // Recién usada: al final de la cola
      this.coverTex.delete(key)
      this.coverTex.set(key, entry)
    }
    if (mat.map !== entry.tex) { mat.map = entry.tex; mat.needsUpdate = true }
  }

  applyPeek(rec) {
    const m = rec.mesh
    const p = rec.peekT
    const tPos = smooth(0, 0.8, p)
    const tRot = smooth(0.18, 1, p)
    const { w, h, d } = rec.dims
    const sx = m.scale.x
    // Postura en la balda
    _q0.setFromEuler(m.rotation)
    _c0.set((w * sx) / 2, h / 2, -d / 2).applyQuaternion(_q0).add(m.position)
    rec.peekBase = this.screenBox(_m.compose(m.position, _q0, m.scale), w, h, d, true)
    // Postura fuera: en la línea de visión, a la distancia en que la tapa mide ~40% de la pantalla
    const cam = this.camera.position
    _dir.subVectors(_c0, cam)
    const dist0 = _dir.length()
    _dir.divideScalar(dist0)
    const ch = Math.max(1, this.canvas.clientHeight)
    const narrow = this.canvas.clientWidth < 600
    const px = Math.max(narrow ? 160 : 190, Math.min(ch * (narrow ? 0.3 : 0.42), narrow ? 230 : 300))
    const focal = ch / (2 * this.tanHalf())
    const dist = Math.max(0.18, Math.min((h * focal) / px, dist0 - (d / 2 + 0.05)))
    _c1.copy(cam).addScaledVector(_dir, dist)
    // Que quepa entero en pantalla (cerca de los bordes se mete un poco hacia dentro)
    _v.copy(_c1).project(this.camera)
    const halfW = (px * 0.75) / Math.max(1, this.canvas.clientWidth)
    const halfH = (px * 0.6) / ch
    _v.x = Math.min(1 - halfW - 0.02, Math.max(-1 + halfW + 0.02, _v.x))
    _v.y = Math.min(1 - halfH - 0.03, Math.max(-1 + halfH + 0.03, _v.y))
    _c1.copy(_v.unproject(this.camera))
    // Mirando a la cámara, girado para enseñar la tapa y un poco inclinado hacia atrás
    const yaw = Math.atan2(cam.x - _c1.x, cam.z - _c1.z)
    _q1.setFromAxisAngle(Y_AXIS, yaw)
    _q1.multiply(_qa.setFromAxisAngle(X_AXIS, -PEEK.tilt))
    _q1.multiply(_qa.setFromAxisAngle(Y_AXIS, -PEEK.angle))
    m.quaternion.copy(_q0).slerp(_q1, tRot)
    m.scale.x = sx + (1 - sx) * tPos
    // Centro: de la balda a su sitio fuera, levantándolo un pelín al sacarlo
    _c0.lerp(_c1, tPos)
    _c0.y += Math.sin(Math.PI * tPos) * 0.015
    _v.set((w * m.scale.x) / 2, h / 2, -d / 2).applyQuaternion(m.quaternion)
    m.position.copy(_c0).sub(_v)
    rec.peekFocus = cam.distanceTo(_c0)
  }

  // Rectángulo en pantalla de la caja del libro (en px del lienzo, o en coordenadas -1..1 si ndc)
  screenBox(matrix, w, h, d, ndc = false) {
    const r = this.canvas.getBoundingClientRect()
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
    for (const x of [0, w]) for (const y of [0, h]) for (const z of [0, -d]) {
      _v.set(x, y, z).applyMatrix4(matrix).project(this.camera)
      const sx = ndc ? _v.x : (_v.x + 1) / 2 * r.width
      const sy = ndc ? _v.y : (1 - _v.y) / 2 * r.height
      box.left = Math.min(box.left, sx); box.right = Math.max(box.right, sx)
      box.top = Math.min(box.top, sy); box.bottom = Math.max(box.bottom, sy)
    }
    return box
  }

  // Avisa a Room3D de dónde está el libro fuera para colocar la ficha al lado
  emitPeek(force = false) {
    const rec = this.peekRec
    if (!rec || rec.peekT < 0.55) {
      if (this.peekShown || force) { this.peekShown = false; this.cb.onPeek?.(null) }
      return
    }
    rec.mesh.updateMatrixWorld()
    const box = this.screenBox(rec.mesh.matrixWorld, rec.dims.w, rec.dims.h, rec.dims.d)
    const last = this.peekShown
    if (last && last.book === rec.book && Math.abs(last.left - box.left) + Math.abs(last.top - box.top) + Math.abs(last.right - box.right) < 1) return
    this.peekShown = { book: rec.book, ...box }
    this.cb.onPeek?.(rec.book, box, this.peekTouch)
  }

  setSelected(id) {
    this.selectedId = id
    this.invalidate()
  }

  // ------------------------------------------------------------------ decoración
  // Lado de la ventana (sunSide): ventana, planta y pila. Lado contrario, de dentro afuera:
  // mesita con lámpara, sillón de lectura y lámpara de pie; encima, el cuadro.
  // Los modelos hechos por artistas (models.js) se cargan aparte y aparecen cuando llegan.
  buildDecor() {
    if (!this.style || !this.extent) return
    if (this.style.builtIn) return this.buildBuiltInDecor()
    disposeChildren(this.decorGroup)
    const build = (this.decorBuild = (this.decorBuild || 0) + 1)
    const { left, right, height } = this.extent
    const sunSide = this.style.sun === 'left' ? -1 : 1
    const edge = (s) => (s < 0 ? left : right)
    const out = (s, dist) => edge(s) + s * dist
    const d = this.decor
    const s = this.style
    const reading = -sunSide
    let reach = 0.75

    // Coloca un modelo cuando termine de descargarse (si la decoración no cambió mientras tanto)
    const place = (name, setup, fallback) => {
      const holder = new THREE.Group()
      this.decorGroup.add(holder)
      loadModel(name).then((obj) => {
        if (build !== this.decorBuild || this.disposed) return
        setup(obj, holder)
        holder.add(obj)
        this.invalidate(true)
        this.scheduleBake()
      }).catch((error) => {
        console.warn(`No se pudo cargar el modelo ${name}`, error)
        if (fallback && build === this.decorBuild) { holder.add(fallback()); this.invalidate(true) }
      })
      return holder
    }

    if (d.includes('ventana')) {
      const { object } = makeWindow()
      object.position.set(out(sunSide, 1.25), 1.55, 0.001)
      this.decorGroup.add(object)
    }
    if (d.includes('cuadro')) {
      const p = makePainting(this.loader)
      p.position.set(out(reading, 1.25), 1.6, 0.001)
      this.decorGroup.add(p)
    }
    if (d.includes('planta')) {
      const h = place('planta', (o) => o.scale.setScalar(1.15), makePlant)
      h.position.set(out(sunSide, 0.95), 0, 0.42)
      h.rotation.y = sunSide * 0.6
      reach = Math.max(reach, 1.3)
    }

    // Rincón de lectura
    let x = 0.38
    if (d.includes('mesita')) {
      const industrial = this.styleName === 'industrial'
      const { object: table, top } = makeSideTable(this.woodMat.clone(), { metal: industrial ? s.metal : null })
      table.position.set(out(reading, x), 0, 0.3)
      this.decorGroup.add(table)
      const lamp = industrial ? null : ['moderno', 'nordico'].includes(this.styleName) ? 'lampara_globo' : 'lampara_tiffany'
      if (lamp) {
        const h = place(lamp, (o) => {
          const bulb = new THREE.PointLight(0xffc98a, lamp === 'lampara_tiffany' ? 1.6 : 1.2, 3.5, 2)
          bulb.position.y = heightOf(o) * (lamp === 'lampara_tiffany' ? 0.62 : 0.78)
          o.add(bulb)
        })
        h.position.set(table.position.x - reading * 0.04, top, 0.24)
      } else {
        // Industrial: aplique de granero en la pared, sobre la mesita
        const h = place('aplique_granero', (o) => {
          o.scale.setScalar(1.4)
          const bulb = new THREE.PointLight(0xffc27a, 1.4, 3.5, 2)
          bulb.position.set(0, -0.2, 0.16)
          o.add(bulb)
        })
        h.position.set(table.position.x, 1.25, 0)
      }
      const cup = place('taza', (o) => o.scale.setScalar(0.9))
      cup.position.set(table.position.x + reading * 0.13, top, 0.42)
      cup.rotation.y = 0.8
      x += 0.55
    }
    if (d.includes('sillon')) {
      const fabric = { clasico: 'sillon_damasco', biblioteca: 'sillon_damasco', nordico: 'sillon_pavo', industrial: 'sillon_pavo' }[this.styleName] || 'sillon_mango'
      const h = place(fabric, () => {})
      h.position.set(out(reading, x + 0.15), 0, DEPTH + 0.38)
      h.rotation.y = -reading * 0.7
      x += 0.85
    }
    if (d.includes('lampara')) {
      const l = makeLamp()
      l.position.set(out(reading, x - 0.05), 0, 0.22)
      this.decorGroup.add(l)
      x += 0.2
    }
    reach = Math.max(reach, x + 0.1)

    if (d.includes('jarron')) {
      const h = place('jarron', (o) => o.scale.setScalar(1.7))
      h.position.set(edge(sunSide) - sunSide * 0.22, height - 0.04, DEPTH * 0.5)
    }
    if (d.includes('alfombra')) {
      const r = makeRug(this.loader, Math.max(2.2, right - left + 0.6), 1.5)
      r.position.set((left + right) / 2, 0, DEPTH + 0.95)
      r.userData.flat = true
      this.decorGroup.add(r)
    }
    this.decorReach = reach
    this.renderer.shadowMap.needsUpdate = true
    this.scheduleBake()
  }

  // Decoración del estilo empotrado: el mueble ocupa la pared, así que todo va delante o al lado.
  // Ventana con cortinas del lado de la luz; sofá de cuero y mesita delante, en la esquina;
  // alfombra de lana cruda. El cuadro, la planta y el jarrón ya están en las baldas (objetos).
  buildBuiltInDecor() {
    disposeChildren(this.decorGroup)
    const build = (this.decorBuild = (this.decorBuild || 0) + 1)
    const { left, right } = this.extent
    const sunSide = this.style.sun === 'left' ? -1 : 1
    const edge = sunSide < 0 ? left : right
    const d = this.decor
    const place = (name, setup) => {
      const holder = new THREE.Group()
      this.decorGroup.add(holder)
      loadModel(name).then((obj) => {
        if (build !== this.decorBuild || this.disposed) return
        setup(obj, holder)
        holder.add(obj)
        this.invalidate(true)
        this.scheduleBake()
      }).catch((error) => console.warn(`No se pudo cargar el modelo ${name}`, error))
      return holder
    }

    if (d.includes('ventana')) {
      const { object } = makeWindow()
      object.scale.set(1.1, 1.75, 1)
      object.position.set(edge + sunSide * 0.85, 1.45, -0.02)
      this.decorGroup.add(object)
      for (const dx of [0.3, 1.4]) {
        const c = makeCurtain(0.62, 2.9)
        c.position.set(edge + sunSide * dx, 0, 0.16)
        this.decorGroup.add(c)
      }
    }
    if (d.includes('sillon')) {
      const h = place('sofa_cuero', () => {})
      h.position.set(edge - sunSide * 0.3, 0, 2.6)
      h.rotation.y = -sunSide * 0.75
    }
    if (d.includes('mesita')) {
      const { object: table, top } = makeSideTable(this.woodMat.clone(), { height: 0.6 })
      table.position.set(edge - sunSide * 0.55, 0, 1.65)
      table.scale.setScalar(0.85)
      this.decorGroup.add(table)
      const bowl = new THREE.Mesh(
        new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.08, 0.03], [0.1, 0.075], [0.095, 0.075], [0.075, 0.035], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 40),
        new THREE.MeshPhysicalMaterial({ color: 0x17130f, roughness: 0.3, clearcoat: 1 }),
      )
      bowl.position.set(table.position.x, top * 0.85, table.position.z)
      bowl.castShadow = true
      this.decorGroup.add(bowl)
    }
    if (d.includes('lampara')) {
      const l = makeLamp()
      l.position.set(edge + sunSide * 0.25, 0, 0.75)
      this.decorGroup.add(l)
    }
    if (d.includes('planta')) {
      const h = place('planta', (o) => o.scale.setScalar(1.15))
      h.position.set(edge + sunSide * 1.5, 0, 0.5)
    }
    if (d.includes('alfombra')) {
      const r = makeRug(this.loader, Math.max(2.4, right - left - 0.8), 2.0, { plain: true })
      r.position.set((left + right) / 2 - sunSide * 0.3, 0, BUILT_IN.cabinet + 1.75)
      r.userData.flat = true
      this.decorGroup.add(r)
    }
    this.decorReach = 0.3
    this.renderer.shadowMap.needsUpdate = true
    this.scheduleBake()
  }

  // ------------------------------------------------------------------ cámara
  // La cámara mira a la pared desde `cam` (centro x, y y distancia). En la vista general `cam` es el
  // encuadre de todo el mueble (`overview`); al acercarse (doble clic, pellizco, rueda) baja la distancia
  // y el centro se mueve, siempre dentro del encuadre general. `camT` es el destino: se llega suavizando.
  fitCamera() {
    if (!this.extent) return
    const { left, right, height } = this.extent
    // Que quepan el mueble, la pila y los objetos más cercanos (lámpara, planta)
    // En vertical (móvil) manda el mueble: la decoración puede quedar cortada
    const portrait = this.camera.aspect < 1
    // Mueble empotrado: encuadre cerrado, como una foto de la librería (el sillón queda en el borde)
    const tight = this.style?.builtIn
    const w = right - left + (portrait ? 0.12 : tight ? 0.1 : 2 * (this.decorReach || 0.75))
    const h = height + (portrait ? 0.1 : tight ? 0.05 : 0.45)
    const distH = h / 2 / this.tanHalf()
    const distW = w / 2 / (this.tanHalf() * this.camera.aspect)
    this.baseDist = Math.max(distH, distW) + DEPTH
    this.lookZ = 0.15
    this.overview = { x: (left + right) / 2, y: height * (tight && !portrait ? 0.47 : 0.5), d: this.baseDist }
    // Si se estaba mirando de cerca (p. ej. tras mover un libro, que rehace el mueble), se sigue ahí
    if (this.zoomMode === 'slot') {
      const slot = this.shelfSlots.find((sl) => sl.key === this.zoomKey)
      if (slot) this.camT = this.slotView(slot, this.zoomAtX)
      else this.zoomMode = null
    }
    if (this.zoomMode) {
      this.camT = this.clampView(this.camT)
      this.cam = this.clampView(this.cam)
    } else {
      this.camT = { ...this.overview }
      this.cam = { ...this.overview }
    }
    this.zoomChanged()
    this.updateCamera()
  }

  tanHalf() {
    return Math.tan((this.camera.fov * Math.PI) / 360)
  }

  isZoomed() {
    return !!this.zoomMode
  }

  // Zoom libre (rueda, pellizco, desplazar): al llegar a la distancia de la vista general, se vuelve a ella
  setFreeView(v) {
    this.camT = this.clampView(v)
    this.cam = { ...this.camT }
    this.zoomKey = null
    this.zoomMode = this.camT.d < this.overview.d * 0.995 ? 'free' : null
    this.zoomChanged()
    this.updateCamera()
    this.invalidate()
  }

  // Encuadre de cerca de una balda: dos baldas de alto, centrado en la balda (o en el punto tocado
  // si la balda no cabe a lo ancho, como en un móvil en vertical)
  slotView(slot, atX) {
    const clear = slot.clear || CLEAR
    const wantH = clear * 2.1
    const wantW = Math.max(0.5, Math.min(slot.x1 - slot.x0 + 0.2, wantH * this.camera.aspect))
    const d = Math.max(wantH / 2 / this.tanHalf(), wantW / 2 / (this.tanHalf() * this.camera.aspect)) + DEPTH - this.lookZ
    const visW = 2 * (d - (DEPTH - this.lookZ)) * this.tanHalf() * this.camera.aspect
    const mid = (slot.x0 + slot.x1) / 2
    const half = (slot.x1 - slot.x0) / 2
    const x = visW >= slot.x1 - slot.x0 || atX == null ? mid : Math.min(mid + half - visW / 2 + 0.05, Math.max(mid - half + visW / 2 - 0.05, atX))
    return { x, y: slot.y + clear * 0.45, d: Math.max(d, MIN_DIST) }
  }

  // El centro no puede salirse del encuadre general (al alejarse vuelve solo a la vista general)
  clampView(v) {
    const o = this.overview
    if (!o) return v
    const d = Math.min(Math.max(v.d, MIN_DIST), o.d)
    const spareH = (o.d - d) * this.tanHalf()
    const spareW = spareH * this.camera.aspect
    return {
      x: Math.min(o.x + spareW, Math.max(o.x - spareW, v.x)),
      y: Math.min(o.y + spareH, Math.max(o.y - spareH, v.y)),
      d,
    }
  }

  // Acerca la cámara a la zona del punto (coordenadas de pantalla normalizadas en this.pointer).
  // Sobre una balda encuadra la balda; fuera de ellas (pila, decoración), acerca a la mitad.
  // Si ya se estaba cerca de esa misma balda, vuelve a la vista general.
  zoomAtPointer() {
    const p = this.pointOnWall()
    if (!p) return
    const slot = this.slotAt(p, 0.03)
    if (slot) {
      if (this.zoomMode === 'slot' && this.zoomKey === slot.key) return this.resetZoom()
      this.zoomMode = 'slot'
      this.zoomKey = slot.key
      this.zoomAtX = p.x
      this.camT = this.clampView(this.slotView(slot, p.x))
    } else {
      if (this.isZoomed()) return this.resetZoom()
      this.zoomMode = 'free'
      this.zoomKey = null
      this.camT = this.clampView({ x: p.x, y: Math.max(p.y, 0.35), d: this.overview.d * 0.5 })
    }
    this.zoomChanged()
    this.invalidate()
  }

  resetZoom() {
    if (!this.overview) return
    this.zoomMode = null
    this.zoomKey = null
    this.camT = { ...this.overview }
    this.zoomChanged()
    this.invalidate()
  }

  zoomChanged() {
    const z = this.isZoomed()
    if (z !== this.zoomedFlag) {
      this.zoomedFlag = z
      this.cb.onZoom?.(z)
    }
  }

  // Punto del frente del mueble bajo el puntero
  pointOnWall(z = DEPTH) {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const p = new THREE.Vector3()
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), p) ? p : null
  }

  slotAt(p, margin = 0.05) {
    return this.shelfSlots.find((slot) => p.x >= slot.x0 - margin && p.x <= slot.x1 + margin && p.y >= slot.y - 0.04 && p.y <= slot.y + (slot.clear || CLEAR) + 0.02)
  }

  // Metros por píxel en el frente del mueble con la cámara a distancia d
  metersPerPixel(d) {
    return (2 * (d - (DEPTH - this.lookZ)) * this.tanHalf()) / Math.max(1, this.canvas.clientHeight)
  }

  // Zoom continuo (rueda, pellizco) dejando fijo el punto `p` del frente del mueble
  zoomBy(factor, p) {
    const v = this.camT
    const d = Math.min(Math.max(v.d * factor, MIN_DIST), this.overview.d)
    const k = (d - (DEPTH - this.lookZ)) / (v.d - (DEPTH - this.lookZ))
    this.setFreeView({ x: p.x + (v.x - p.x) * k, y: p.y + (v.y - p.y) * k, d })
  }

  // De cerca, los muebles que quedan entre la cámara y la pared (sofá, mesita, escalera) se ocultan
  hideNearObjects() {
    const camZ = this.camera.position.z
    let changed = false
    const check = (o, z) => {
      const show = z < camZ - 0.45
      if (o.visible !== show) { o.visible = show; changed = true }
    }
    for (const o of this.decorGroup.children) if (!o.userData.flat) check(o, o.position.z)
    if (this.ladder) check(this.ladder, this.ladder.position.z + 0.1)
    if (changed) this.renderer.shadowMap.needsUpdate = true
  }

  updateCamera() {
    if (!this.cam) return
    const { yaw, pitch } = this.view
    const { x, y, d } = this.cam
    // Algo más alta que el centro, mirando un poco hacia abajo (menos cuanto más cerca)
    const rise = 0.12 * (d / (this.overview?.d || d))
    this.camera.position.set(
      x + Math.sin(yaw) * d,
      y + rise + Math.sin(pitch) * d,
      this.lookZ + Math.cos(yaw) * d,
    )
    this.lookAt = new THREE.Vector3(x, y, this.lookZ)
    this.camera.lookAt(this.lookAt)
    this.camera.updateMatrixWorld()
    this.hideNearObjects()
    // Enfoque en el frente del mueble
    this.focusDist = this.camera.position.distanceTo(new THREE.Vector3(x, y, DEPTH))
    this.fx.setFocus(this.focusDist)
    this.emitAnchors()
  }

  emitAnchors() {
    if (!this.cb.onAnchors || this.readonly) return
    const rect = this.canvas.getBoundingClientRect()
    const v = new THREE.Vector3()
    const anchors = this.shelfSlots.map((slot) => {
      v.set(slot.x1 - 0.03, slot.y + 0.05, slot.front + 0.01).project(this.camera)
      return { shelf: slot.shelf, x: (v.x + 1) / 2 * rect.width, y: (1 - v.y) / 2 * rect.height }
    })
    this.cb.onAnchors(anchors)
  }

  resize() {
    const parent = this.canvas.parentElement
    const w = parent.clientWidth
    const h = parent.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.fx.setSize(w, h, this.renderer.getPixelRatio())
    if (this.pileSlot && this.portrait !== this.camera.aspect < 1) {
      this.placePile()
      this.layoutAll(true)
    }
    this.fitCamera()
    this.invalidate(true)
  }

  // ------------------------------------------------------------------ eventos
  // Ratón: clic en un lomo = opciones; arrastrar un lomo = moverlo; doble clic = acercarse a esa balda
  // (otro doble clic o Esc vuelve); rueda = zoom hacia el puntero; arrastrar el fondo estando cerca = desplazarse.
  // Táctil: toque = opciones; mantener y arrastrar = mover; doble toque = acercarse; pellizco = zoom y desplazamiento.
  bindEvents() {
    const c = this.canvas
    this.touches = new Map()
    this.handlers = {
      pointermove: (e) => this.onPointerMove(e),
      pointerdown: (e) => this.onPointerDown(e),
      pointerup: (e) => this.onPointerUp(e),
      pointerleave: () => this.onPointerLeave(),
      pointercancel: (e) => this.onPointerUp(e, true),
      wheel: (e) => this.onWheel(e),
      webglcontextlost: (e) => { e.preventDefault(); this.cb.onLost?.() },
    }
    Object.entries(this.handlers).forEach(([k, fn]) => c.addEventListener(k, fn, k === 'wheel' ? { passive: false } : undefined))
    this.onKey = (e) => {
      if (e.key === 'Escape' && this.peekRec) return this.setPeek(null)
      if (e.key !== 'Escape' || e.defaultPrevented || !this.isZoomed()) return
      if (e.target.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return
      this.resetZoom()
    }
    window.addEventListener('keydown', this.onKey)
    this.motion = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  setPointer(e) {
    const r = this.canvas.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    return r
  }

  pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.bookGroup.children, false)
    // El libro sacado sigue "estando" en su hueco de la balda; el libro grande no tapa a los vecinos
    const pk = this.peekRec?.peekT > 0 ? this.peekRec : null
    if (pk) {
      const b = pk.peekBase
      const { x, y } = this.pointer
      if (b && x >= b.left - 0.004 && x <= b.right + 0.004 && y >= b.top - 0.004 && y <= b.bottom + 0.004) return pk
    }
    const hit = hits.find((h) => !pk || h.object !== pk.mesh)
    return hit ? this.records.get(hit.object.userData.bookId) : null
  }

  // Libro de la vitrina bajo el puntero (los favoritos se ven de frente, no están en las baldas)
  pickShowcase() {
    if (!this.showcasePicks?.length) return null
    this.raycaster.setFromCamera(this.pointer, this.camera)
    return this.raycaster.intersectObjects(this.showcasePicks, false)[0]?.object.userData.book || null
  }

  onPointerMove(e) {
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pinch) return this.pinchMove()
    const r = this.setPointer(e)
    if (this.drag) return this.dragMove(e)
    if (this.pan) return this.panMove(e)
    if (this.press && !this.readonly) {
      const dx = e.clientX - this.press.x
      const dy = e.clientY - this.press.y
      if (dx * dx + dy * dy > 36) return this.dragStart(e)
      return
    }
    if (e.pointerType === 'mouse') {
      if (this.motion) {
        this.view.tYaw = ((e.clientX - r.left) / r.width - 0.5) * 0.09
        this.view.tPitch = ((e.clientY - r.top) / r.height - 0.5) * 0.05
      }
      const rec = this.pick()
      const id = rec?.book.id ?? null
      // Favoritos de la vitrina: solo cambia el cursor (se abren con un clic)
      const overShowcase = !rec && !!this.pickShowcase()
      if (overShowcase !== !!this.overShowcase) {
        this.overShowcase = overShowcase
        if (!id) this.canvas.style.cursor = overShowcase ? 'pointer' : this.isZoomed() ? 'move' : ''
      }
      if (id !== this.hoverId) {
        this.hoverId = id
        this.canvas.style.cursor = id ? (this.readonly ? 'pointer' : 'grab') : overShowcase ? 'pointer' : this.isZoomed() ? 'move' : ''
        this.cb.onHover?.(rec ? rec.book : null)
        // Ratón quieto un instante sobre un lomo: se saca el libro. Pasando de uno a otro, sale antes.
        if (rec !== this.peekRec) {
          const browsing = this.peekRec || performance.now() - (this.peekEnded || 0) < 600
          if (this.peekRec) this.setPeek(null)
          if (rec) this.schedulePeek(rec, browsing ? PEEK.browse : PEEK.hover)
          else clearTimeout(this.peekTimer)
        }
      }
      if (rec) this.cb.onHover?.(rec.book, { x: e.clientX - r.left, y: e.clientY - r.top })
      this.invalidate()
    }
  }

  onPointerLeave() {
    this.view.tYaw = 0
    this.view.tPitch = 0
    if (this.hoverId) { this.hoverId = null; this.cb.onHover?.(null) }
    if (!this.peekTouch) this.setPeek(null)
    this.invalidate()
  }

  onPointerDown(e) {
    if (e.pointerType !== 'mouse') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // Segundo dedo: se cancela lo que hiciera el primero y empieza el pellizco
      if (this.touches.size === 2) return this.pinchStart()
      if (this.touches.size > 2) return
    }
    if (e.button !== 0) return
    this.setPointer(e)
    const rec = this.pick()
    // Clic, arrastre o toque: el libro sacado vuelve al instante para coger el de verdad
    if (this.peekRec) this.setPeek(null, { instant: e.pointerType === 'mouse' || rec !== this.peekRec })
    clearTimeout(this.peekTimer)
    this.downAt = { x: e.clientX, y: e.clientY }
    this.showcaseDown = rec ? null : this.pickShowcase()
    if (!rec) {
      // Fondo: estando cerca, arrastrar desplaza la vista
      if (this.isZoomed()) {
        this.pan = { x: e.clientX, y: e.clientY, cam: { ...this.camT }, moved: false }
        this.canvas.setPointerCapture?.(e.pointerId)
      }
      return
    }
    this.press = { x: e.clientX, y: e.clientY, rec, pointerId: e.pointerId, time: performance.now() }
    this.hoverId = null
    this.cb.onHover?.(null)
    // En táctil hay que mantener pulsado un momento para arrastrar (así el gesto de desplazar sigue funcionando)
    if (e.pointerType !== 'mouse') {
      this.press.touchHold = true
      // Pulsación larga sin moverse: se saca el libro y se ve la tapa (soltar no abre el panel)
      const press = this.press
      this.peekTimer = setTimeout(() => {
        if (this.press !== press || this.drag || this.pinch) return
        press.peeked = true
        this.setPeek(rec, { touch: true })
      }, PEEK.hold)
    }
  }

  onPointerUp(e, cancelled = false) {
    this.touches.delete(e.pointerId)
    if (this.pinch) {
      // El gesto termina cuando se levantan todos los dedos; sin toques sueltos al final
      if (!this.touches.size) this.pinch = null
      return
    }
    if (this.drag) return this.dragEnd(cancelled)
    const pan = this.pan
    this.pan = null
    const press = this.press
    this.press = null
    if (cancelled) return
    if (pan?.moved) return
    clearTimeout(this.peekTimer)
    if (press?.peeked) return
    if (press) {
      this.setPointer(e)
      const rec = this.pick()
      if (rec && rec === press.rec) this.cb.onSelect?.(rec.book)
    } else if (this.showcaseDown) {
      // Un favorito de la vitrina: abre su panel como un lomo
      this.setPointer(e)
      const book = this.pickShowcase()
      if (book && book.id === this.showcaseDown.id) this.cb.onSelect?.(book)
      this.showcaseDown = null
    }
    this.detectDoubleTap(e)
  }

  // Doble clic o doble toque en el mismo sitio: acercarse (o volver, si ya se estaba cerca de esa balda)
  detectDoubleTap(e) {
    const now = performance.now()
    const last = this.lastTap
    if (last && now - last.time < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24) {
      this.lastTap = null
      this.setPointer(e)
      this.zoomAtPointer()
    } else {
      this.lastTap = { time: now, x: e.clientX, y: e.clientY }
    }
  }

  onWheel(e) {
    if (!this.overview) return
    e.preventDefault()
    if (this.peekRec) this.setPeek(null, { instant: true })
    this.setPointer(e)
    const p = this.pointOnWall()
    if (!p) return
    // ctrlKey: pellizco en el trackpad (Chrome, Safari, Firefox lo envían así)
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    this.zoomBy(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)), p)
  }

  panMove(e) {
    const pan = this.pan
    const dx = e.clientX - pan.x
    const dy = e.clientY - pan.y
    if (!pan.moved && dx * dx + dy * dy < 25) return
    pan.moved = true
    const k = this.metersPerPixel(pan.cam.d)
    this.setFreeView({ x: pan.cam.x - dx * k, y: pan.cam.y + dy * k, d: pan.cam.d })
  }

  pinchStart() {
    // Si el primer dedo estaba arrastrando un libro, el libro vuelve a su sitio
    if (this.drag) this.dragEnd(true)
    clearTimeout(this.peekTimer)
    if (this.peekRec) this.setPeek(null, { instant: true })
    this.press = null
    this.pan = null
    this.lastTap = null
    const [a, b] = [...this.touches.values()]
    this.pinch = { span: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam: { ...this.camT } }
  }

  pinchMove() {
    if (this.touches.size < 2) return
    const [a, b] = [...this.touches.values()]
    const span = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const { cam, span: span0, mid: mid0 } = this.pinch
    // Punto de la pared bajo el centro del pellizco al empezar: se queda bajo los dedos
    const r = this.canvas.getBoundingClientRect()
    const k0 = this.metersPerPixel(cam.d)
    const px = cam.x + (mid0.x - r.left - r.width / 2) * k0
    const py = cam.y - (mid0.y - r.top - r.height / 2) * k0
    const d = Math.min(Math.max(cam.d * (span0 / span), MIN_DIST), this.overview.d)
    const k = this.metersPerPixel(d)
    this.setFreeView({ x: px - (mid.x - r.left - r.width / 2) * k, y: py + (mid.y - r.top - r.height / 2) * k, d })
  }

  // ------------------------------------------------------------------ arrastrar
  dragStart(e) {
    const rec = this.press.rec
    if (this.press.touchHold && performance.now() - this.press.time < 120) { this.press = null; return }
    this.press = null
    clearTimeout(this.peekTimer)
    if (this.peekRec) this.setPeek(null, { instant: true })
    const from = this.lists.find((l) => l.books.some((b) => b.id === rec.book.id))
    if (!from) return
    this.canvas.setPointerCapture?.(e.pointerId)
    this.canvas.style.cursor = 'grabbing'
    this.cb.onHover?.(null)
    this.drag = { id: rec.book.id, rec, from, fromIndex: from.books.findIndex((b) => b.id === rec.book.id), target: null }
    this.dragMove(e)
  }

  dragMove() {
    const { rec } = this.drag
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(DEPTH + 0.08))
    const p = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(plane, p)) return
    // El libro flota delante del mueble, siguiendo al puntero, de pie
    rec.target = { pos: { x: p.x - rec.dims.w / 2, y: p.y - rec.dims.h / 2, z: DEPTH + 0.08 }, rot: { x: -0.08, y: 0.15, z: 0.05 }, scaleX: 1 }

    let target = null
    for (const slot of this.shelfSlots) {
      if (p.x >= slot.x0 - 0.05 && p.x <= slot.x1 + 0.05 && p.y >= slot.y - 0.04 && p.y <= slot.y + (slot.clear || CLEAR) + 0.02) {
        const list = this.lists.find((l) => l.key === slot.key)
        const others = list.books.filter((b) => b.id !== rec.book.id)
        let index = others.length
        for (let i = 0; i < others.length; i++) {
          const o = this.records.get(others[i].id)
          if (o?.target && o.target.pos.x + o.dims.w / 2 > p.x) { index = i; break }
        }
        target = { key: slot.key, index, width: rec.dims.w }
        break
      }
    }
    const ps = this.pileSlot
    if (!target && Math.abs(p.x - (ps.x + 0.12)) < 0.35 && p.y < (this.portrait ? 0.25 : 0.8)) {
      const others = this.pile.books.filter((b) => b.id !== rec.book.id)
      target = { key: PILE_KEY, index: others.length, width: rec.dims.w }
    }
    const changed = JSON.stringify(target) !== JSON.stringify(this.drag.target)
    this.drag.target = target
    if (changed) this.layoutAll(false, target)
    this.invalidate()
  }

  dragEnd(cancelled) {
    const { rec, from, target } = this.drag
    this.drag = null
    this.canvas.style.cursor = ''
    if (!cancelled && target) {
      const to = this.lists.find((l) => l.key === target.key)
      const i = from.books.findIndex((b) => b.id === rec.book.id)
      const unchanged = from === to && i === target.index
      if (!unchanged) {
        const [book] = from.books.splice(i, 1)
        to.books.splice(target.index, 0, book)
        this.cb.onMove?.({ id: book.id, shelfId: target.key, position: target.index })
      }
    }
    this.layoutAll(false)
    this.renderer.shadowMap.needsUpdate = true
    this.invalidate()
  }

  // ------------------------------------------------------------------ bucle de dibujo
  invalidate(shadows = false) {
    if (shadows) this.renderer.shadowMap.needsUpdate = true
    if (this.frame || this.disposed) return
    this.frame = requestAnimationFrame(() => this.tick())
  }

  tick() {
    this.frame = 0
    let moving = false

    const v = this.view
    let camMoved = false
    if (Math.abs(v.tYaw - v.yaw) > 1e-4 || Math.abs(v.tPitch - v.pitch) > 1e-4) {
      v.yaw = damp(v.yaw, v.tYaw, 0.08)
      v.pitch = damp(v.pitch, v.tPitch, 0.08)
      camMoved = true
    }
    // Acercarse o alejarse con suavidad
    const c = this.cam
    const t = this.camT
    if (c && t && Math.abs(c.x - t.x) + Math.abs(c.y - t.y) + Math.abs(c.d - t.d) > 2e-4) {
      for (const k of ['x', 'y', 'd']) c[k] = damp(c[k], t[k], 0.12)
      camMoved = true
    } else if (c && t) Object.assign(c, t)
    if (camMoved) {
      this.updateCamera()
      moving = true
    }

    let booksMoved = false
    const now = performance.now()
    const dt = Math.min(100, now - (this.lastTick || now))
    this.lastTick = now
    for (const rec of this.records.values()) {
      // Sacar o devolver el libro de la tapa (progreso lineal; la curva va en applyPeek)
      const peekTarget = rec === this.peekRec && !this.drag ? 1 : 0
      if (rec.peekT !== peekTarget) {
        const step = this.reduceMotion ? 1 : dt / (peekTarget ? PEEK.in : PEEK.out)
        rec.peekT = peekTarget ? Math.min(1, rec.peekT + step) : Math.max(0, rec.peekT - step)
        moving = true
        if (!peekTarget && rec.peekT === 0) this.endPeekVisuals(rec)
      }
      if (!rec.target) continue
      if (!rec.pos) { rec.pos = { ...rec.target.pos }; rec.rot = { ...rec.target.rot } }
      const dragging = this.drag?.rec === rec
      const k = dragging ? 0.45 : 0.2
      const pullTarget = dragging ? 0 : rec.book.id === this.selectedId ? 0.11 : rec.book.id === this.hoverId && !rec.target.rot.z ? 0.012 : 0
      let delta = Math.abs(pullTarget - rec.pull)
      rec.pull = damp(rec.pull, pullTarget, 0.18)
      for (const a of ['x', 'y', 'z']) {
        delta += Math.abs(rec.target.pos[a] - rec.pos[a]) + Math.abs(rec.target.rot[a] - rec.rot[a])
        rec.pos[a] = damp(rec.pos[a], rec.target.pos[a], k)
        rec.rot[a] = damp(rec.rot[a], rec.target.rot[a], k)
      }
      if (delta > 1e-4) { moving = true; booksMoved = true } else if (delta > 0) {
        rec.pos = { ...rec.target.pos }; rec.rot = { ...rec.target.rot }; rec.pull = pullTarget
      }
      this.applyRecord(rec)
    }
    // Las sombras solo se recalculan si se movió algo (o al terminar el movimiento)
    // Enfoque: el libro sacado se ve nítido y el mueble, detrás, algo desenfocado
    const pk = this.peekRec || [...this.records.values()].find((r) => r.peekT > 0)
    if (pk?.peekT > 0 && this.focusDist) this.fx.setFocus(this.focusDist + (pk.peekFocus - this.focusDist) * smooth(0, 0.8, pk.peekT))
    else if (this.focusDist) this.fx.setFocus(this.focusDist)
    this.emitPeek()
    if (booksMoved) this.renderer.shadowMap.needsUpdate = true
    if (!booksMoved && this.wasMoving) this.renderer.shadowMap.needsUpdate = true
    this.wasMoving = booksMoved

    this.fx.render()
    if (moving) {
      this.watchSpeed()
      this.invalidate()
    } else { this.lastFrame = 0; this.lastTick = 0 }
  }

  setEffects(full) {
    this.fx.setEffects(full)
    this.invalidate()
  }

  // Si con los efectos completos el equipo no llega a ~30 fps al moverse la escena, se pasa a efectos ligeros
  watchSpeed() {
    const now = performance.now()
    if (this.lastFrame) this.frameTimes.push(now - this.lastFrame)
    this.lastFrame = now
    if (this.frameTimes.length < 45) return
    const sorted = [...this.frameTimes].sort((a, b) => a - b)
    this.frameTimes = []
    if (this.fx.full && sorted[Math.floor(sorted.length / 2)] > 34) {
      this.fx.setEffects(false)
      this.cb.onSlow?.()
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    Object.entries(this.handlers).forEach(([k, fn]) => this.canvas.removeEventListener(k, fn))
    window.removeEventListener('keydown', this.onKey)
    clearTimeout(this.peekTimer)
    clearTimeout(this.bakeTimer)
    this.baker.dispose()
    for (const rec of [...this.records.values()]) this.removeRecord(rec)
    this.atlas.dispose()
    this.coverTex.forEach((e) => e.tex.dispose())
    ;[this.roomGroup, this.caseGroup, this.decorGroup].forEach((g) => disposeChildren(g))
    Object.values(this.textures).forEach((t) => t.dispose())
    Promise.all(Object.values(this.envCache)).then((envs) => envs.forEach((t) => t.dispose()))
    this.shared.cover.dispose(); this.shared.pages.map?.dispose(); this.shared.pages.dispose()
    this.woodMat.dispose(); this.backMat.dispose(); this.metalMat.dispose()
    if (this.libMats) disposeLibraryMaterials(this.libMats)
    this.pmrem.dispose()
    disposeModels()
    this.fx.dispose()
    this.renderer.dispose()
  }
}

// userData.shared = true: no se libera nada; 'material': se libera la geometría pero no el material.
// Con deep = false solo se liberan los materiales propios de una pieza (userData.owned).
function disposeChildren(group, deep = true) {
  group.traverse((o) => {
    if (o === group || o.userData.shared === true) return
    o.geometry?.dispose()
    if (o.material && o.userData.shared !== 'material') {
      ;[].concat(o.material).forEach((m) => {
        if (!deep && !m.userData.owned) return
        ;['map', 'bumpMap'].forEach((k) => { if (m[k]?.isCanvasTexture) m[k].dispose() })
        m.dispose()
      })
    }
    if (o.isLight) o.dispose?.()
  })
  group.clear()
}
