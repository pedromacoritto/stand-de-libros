// Motor de la vista 3D: habitación, muebles y libros con Three.js.
// Solo dibuja cuando algo cambia (cámara, arrastre, animación de un libro): en reposo no gasta GPU.
import * as THREE from 'three'
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
import { PostFX } from './postfx.js'
import { SpineAtlas, buildBook, bookDims, sharedBookMaterials } from './books.js'
import { makeWindow, makePainting, makeLamp, makePlant, makeRug, makeSideTable, makeCurtain } from './decor.js'
import { BUILT_IN, buildBuiltIn, buildLadder, libraryMaterials, disposeLibraryMaterials, shelfOrnaments } from './library.js'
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

const damp = (current, target, k) => current + (target - current) * k

export class Stage {
  constructor(canvas, { readonly = false, quality = 'high', effects = quality === 'high', onSelect, onMove, onHover, onAnchors, onLost, onSlow } = {}) {
    this.canvas = canvas
    this.readonly = readonly
    this.quality = quality
    this.cb = { onSelect, onMove, onHover, onAnchors, onLost, onSlow }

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

    this.view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 }
    this.raycaster = new THREE.Raycaster()
    this.pointer = new THREE.Vector2()

    this.woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })
    this.backMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })
    this.metalMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.4, metalness: 0.85 })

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
        const wood = this.tex(woodUrl)
        Object.assign(mat, { map: wood, bumpMap: mat === this.woodMat ? wood : null, bumpScale: 0.6, normalMap: null, roughnessMap: null, roughness: mat === this.woodMat ? s.wood.roughness : 0.7 })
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
    const wallH = 3.2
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

    // Suelo de madera barnizada: una capa de laca refleja la luz de la habitación
    const floorMat = new THREE.MeshPhysicalMaterial({ clearcoat: s.floor.clearcoat ?? 0.25, clearcoatRoughness: 0.4 })
    const floorScan = s.scan?.floor && scanSet(s.scan.floor)
    if (s.floor.kind === 'herringbone') {
      // Espiga: textura de 0,85 m (script/textura_espiga.py)
      const t = this.tex(herringboneUrl, { repeat: [14 / 0.85, 7 / 0.85] })
      Object.assign(floorMat, { map: t, bumpMap: t, bumpScale: 1.2, roughness: s.floor.roughness })
      floorMat.color.set(s.floor.color).multiplyScalar(2)
    } else if (floorScan) {
      this.applyScan(floorMat, floorScan, [14, 7], { color: s.floor.color, roughness: s.floor.roughness + 0.2 })
    } else {
      const floorT = this.tex(floorUrl, { repeat: [14 / 1.1, 7 / 1.1] })
      Object.assign(floorMat, { map: floorT, bumpMap: floorT, bumpScale: 1, roughness: s.floor.roughness })
      floorMat.color.set(s.floor.color).multiplyScalar(2)
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, 3.5)
    floor.receiveShadow = true

    const baseMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.baseboard), roughness: 0.5 })
    const base = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.09, 0.016), baseMat)
    base.position.set(0, 0.045, 0.008)
    base.castShadow = base.receiveShadow = true

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 1 }))
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.set(0, wallH, 3.5)
    this.roomGroup.add(wall, floor, base, ceiling)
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
  setData(wall, pile) {
    this.wall = wall
    this.pile = pile
    this.buildCases()
    this.syncBooks()
    this.layoutAll(true)
    this.buildDecor()
    this.fitCamera()
    this.invalidate(true)
  }

  buildCases() {
    disposeChildren(this.caseGroup, false)
    this.shelfSlots = []
    this.ornaments = new Map()
    const cases = this.wall.bookcases
    if (this.style?.builtIn) return this.buildBuiltInCases(cases)
    const total = cases.length * CASE_W + (cases.length - 1) * CASE_GAP
    this.extent = { left: -total / 2, right: total / 2, height: 0 }
    cases.forEach((bc, ci) => {
      const x0 = -total / 2 + ci * (CASE_W + CASE_GAP)
      const n = bc.shelves.length
      const H = PLINTH + n * (CLEAR + BOARD) + BOARD
      this.extent.height = Math.max(this.extent.height, H + 0.04)
      const g = new THREE.Group()
      g.position.x = x0
      const add = (w, h, d, x, y, z, vertical, mat = this.woodMat) => {
        const m = new THREE.Mesh(woodBox(w, h, d, vertical), mat)
        m.position.set(x + w / 2, y + h / 2, z + d / 2)
        m.castShadow = m.receiveShadow = true
        g.add(m)
        return m
      }
      add(SIDE, H, DEPTH, 0, 0, 0, true)
      add(SIDE, H, DEPTH, CASE_W - SIDE, 0, 0, true)
      // Trasera: tablero fino pegado a la pared
      add(INNER, H - 0.01, 0.008, SIDE, 0.005, 0.004, true, this.backMat)
      // Zócalo retranqueado y moldura superior que sobresale
      add(INNER, PLINTH, 0.02, SIDE, 0, DEPTH - 0.035, false)
      add(CASE_W + 0.03, 0.03, DEPTH + 0.025, -0.015, H, 0, false)
      if (this.styleName === 'industrial') {
        // Cantos metálicos en el estilo industrial
        for (const x of [-0.002, CASE_W - 0.016]) add(0.018, H, 0.018, x, 0, DEPTH - 0.012, true, this.metalMat)
      }
      bc.shelves.forEach((shelf, i) => {
        const y = PLINTH + (n - 1 - i) * (CLEAR + BOARD)
        add(INNER, BOARD, DEPTH - 0.012, SIDE, y, 0.008, false)
        this.shelfSlots.push({
          key: shelf.id, shelf, caseIndex: ci,
          x0: x0 + SIDE + 0.004, x1: x0 + SIDE + INNER - 0.004, y: y + BOARD, front: DEPTH - 0.012,
        })
      })
      add(INNER, BOARD, DEPTH - 0.012, SIDE, H - BOARD, 0.008, false)
      this.caseGroup.add(g)
    })
    this.finishCases()
  }

  finishCases() {
    this.pileSlot = { key: PILE_KEY, pile: true }
    this.placePile()
    this.lists = [
      ...this.shelfSlots.map((slot) => ({ key: slot.key, books: slot.shelf.books, slot })),
      { key: PILE_KEY, books: this.pile.books, slot: this.pileSlot },
    ]
    this.renderer.shadowMap.needsUpdate = true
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
    // Una luz cálida por módulo, delante y arriba, para que la luz de las baldas alcance a los libros
    cases.slice(0, 8).forEach((_, ci) => {
      const x = built.extent.left + BUILT_IN.end + ci * (INNER + BUILT_IN.pilaster) + INNER / 2
      const l = new THREE.SpotLight(0xffc483, 1.6, 4, 0.75, 0.9, 2)
      l.position.set(x, built.extent.top - 0.05, DEPTH + 0.55)
      l.target.position.set(x, BUILT_IN.base + 0.3, 0)
      this.caseGroup.add(l, l.target)
    })
    for (const slot of this.shelfSlots) {
      const items = shelfOrnaments(slot.shelf.id, this.libMats)
      items.forEach((o) => { o.object.visible = false; this.caseGroup.add(o.object) })
      this.ornaments.set(slot.key, items)
    }
    this.finishCases()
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
        const sig = [book.title, book.spine_color, JSON.stringify(book.spine_design), book.publisher, book.status, book.favorite, book.spine_photo_url, book.height_mm, book.thickness_mm, (book.authors || [])[0]].join('|')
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
    const rec = { book, signature, mesh, dims, pos: null, rot: { x: 0, y: 0, z: 0 }, target: null, pull: 0 }
    this.records.set(book.id, rec)
    return rec
  }

  removeRecord(rec) {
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
      this.decorGroup.add(r)
    }
    this.decorReach = reach
    this.renderer.shadowMap.needsUpdate = true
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
      this.decorGroup.add(r)
    }
    this.decorReach = 0.3
    this.renderer.shadowMap.needsUpdate = true
  }

  // ------------------------------------------------------------------ cámara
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
    const vFov = (this.camera.fov * Math.PI) / 180
    const distH = h / 2 / Math.tan(vFov / 2)
    const distW = w / 2 / (Math.tan(vFov / 2) * this.camera.aspect)
    this.baseDist = Math.max(distH, distW) + DEPTH
    this.lookAt = new THREE.Vector3((left + right) / 2, height * (tight && !portrait ? 0.47 : 0.5), 0.15)
    this.updateCamera()
  }

  updateCamera() {
    if (!this.lookAt) return
    const { yaw, pitch } = this.view
    const d = this.baseDist
    this.camera.position.set(
      this.lookAt.x + Math.sin(yaw) * d,
      this.lookAt.y + 0.12 + Math.sin(pitch) * d,
      this.lookAt.z + Math.cos(yaw) * d,
    )
    this.camera.lookAt(this.lookAt)
    this.camera.updateMatrixWorld()
    // Enfoque en el frente del mueble
    this.fx.setFocus(this.camera.position.distanceTo(new THREE.Vector3(this.lookAt.x, this.lookAt.y, DEPTH)))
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
  bindEvents() {
    const c = this.canvas
    this.handlers = {
      pointermove: (e) => this.onPointerMove(e),
      pointerdown: (e) => this.onPointerDown(e),
      pointerup: (e) => this.onPointerUp(e),
      pointerleave: () => this.onPointerLeave(),
      pointercancel: (e) => this.onPointerUp(e, true),
      webglcontextlost: (e) => { e.preventDefault(); this.cb.onLost?.() },
    }
    Object.entries(this.handlers).forEach(([k, fn]) => c.addEventListener(k, fn))
    this.motion = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches
  }

  setPointer(e) {
    const r = this.canvas.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    return r
  }

  pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects(this.bookGroup.children, false)[0]
    return hit ? this.records.get(hit.object.userData.bookId) : null
  }

  onPointerMove(e) {
    const r = this.setPointer(e)
    if (this.drag) return this.dragMove(e)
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
      if (id !== this.hoverId) {
        this.hoverId = id
        this.canvas.style.cursor = id ? (this.readonly ? 'pointer' : 'grab') : ''
        this.cb.onHover?.(rec ? rec.book : null)
      }
      if (rec) this.cb.onHover?.(rec.book, { x: e.clientX - r.left, y: e.clientY - r.top })
      this.invalidate()
    }
  }

  onPointerLeave() {
    this.view.tYaw = 0
    this.view.tPitch = 0
    if (this.hoverId) { this.hoverId = null; this.cb.onHover?.(null) }
    this.invalidate()
  }

  onPointerDown(e) {
    if (e.button !== 0) return
    this.setPointer(e)
    const rec = this.pick()
    if (!rec) return
    this.press = { x: e.clientX, y: e.clientY, rec, pointerId: e.pointerId, time: performance.now() }
    this.hoverId = null
    this.cb.onHover?.(null)
    // En táctil hay que mantener pulsado un momento para arrastrar (así el gesto de scroll sigue funcionando)
    if (e.pointerType !== 'mouse') this.press.touchHold = true
  }

  onPointerUp(e, cancelled = false) {
    if (this.drag) return this.dragEnd(cancelled)
    const press = this.press
    this.press = null
    if (!press || cancelled) return
    const rec = this.pick()
    if (rec && rec === press.rec) this.cb.onSelect?.(rec.book)
  }

  // ------------------------------------------------------------------ arrastrar
  dragStart(e) {
    const rec = this.press.rec
    if (this.press.touchHold && performance.now() - this.press.time < 120) { this.press = null; return }
    this.press = null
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
    if (Math.abs(v.tYaw - v.yaw) > 1e-4 || Math.abs(v.tPitch - v.pitch) > 1e-4) {
      v.yaw = damp(v.yaw, v.tYaw, 0.08)
      v.pitch = damp(v.pitch, v.tPitch, 0.08)
      this.updateCamera()
      moving = true
    }

    let booksMoved = false
    for (const rec of this.records.values()) {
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
    if (booksMoved) this.renderer.shadowMap.needsUpdate = true
    if (!booksMoved && this.wasMoving) this.renderer.shadowMap.needsUpdate = true
    this.wasMoving = booksMoved

    this.fx.render()
    if (moving) {
      this.watchSpeed()
      this.invalidate()
    } else this.lastFrame = 0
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
    for (const rec of [...this.records.values()]) this.removeRecord(rec)
    this.atlas.dispose()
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

// Caja con UV en metros para que la veta tenga la misma escala en todas las piezas.
// `vertical`: la veta corre a lo largo del eje y (laterales, fondo).
function woodBox(w, h, d, vertical) {
  const geo = new THREE.BoxGeometry(w, h, d)
  const uv = geo.attributes.uv
  const TW = 1.2
  const TH = 0.3
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z (4 vértices cada una)
  const faceSize = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceSize[f]
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k
      const u = uv.getX(i)
      const v = uv.getY(i)
      const grainAlongV = vertical ? f !== 2 && f !== 3 : f === 0 || f === 1
      if (grainAlongV) uv.setXY(i, (v * sv) / TW, (u * su) / TH)
      else uv.setXY(i, (u * su) / TW, (v * sv) / TH)
    }
  }
  return geo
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
