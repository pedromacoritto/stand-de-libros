// "Sacar el libro": tras un instante con el ratón sobre un lomo (o una pulsación larga en el móvil),
// el libro sale de la balda y gira para enseñar la tapa, con una ficha al lado.
// Este módulo lleva el estado compartido y la directiva v-peek de las vistas ilustrada y 2.5D;
// la vista 3D hace lo mismo dentro de su motor (three/stage.js) y reutiliza la ficha.
import { markRaw, reactive } from 'vue'

export const HOVER_DELAY = 380 // ms con el ratón quieto encima antes de sacar el libro
export const BROWSE_DELAY = 120 // si se acaba de ver otro libro, el siguiente sale antes (hojear la balda)
export const HOLD_DELAY = 450 // pulsación larga en táctil

export const statusLabels = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leído', abandonado: 'Abandonado' }

// phase: 'in' (saliendo o fuera) | 'out' (volviendo a su sitio)
export const peekState = reactive({ book: null, phase: null, touch: false, lying: false, rect: null, size: null, key: 0 })

let shownEl = null
let timer = 0
let lastHide = 0
let swallowClick = false

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function show(el, { touch = false } = {}) {
  const book = el.__peek?.book
  if (!book) return
  if (shownEl && shownEl !== el) shownEl.classList.remove('peek-source')
  const r = el.getBoundingClientRect()
  shownEl = el
  Object.assign(peekState, {
    book: markRaw({ ...book }),
    phase: 'in',
    touch,
    lying: !!el.__peek.lying,
    // Tamaño real del lomo (sin la perspectiva de la escena) y centro en pantalla
    rect: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
    size: { w: el.offsetWidth, h: el.offsetHeight },
    key: peekState.key + 1,
  })
  el.classList.add('peek-source')
}

export function hidePeek({ instant = false } = {}) {
  clearTimeout(timer)
  if (!peekState.book) return
  lastHide = performance.now()
  if (instant || reduceMotion()) return finishPeek()
  peekState.phase = 'out'
}

// Lo llama BookPeek cuando el libro ya volvió a la balda
export function finishPeek() {
  shownEl?.classList.remove('peek-source')
  shownEl = null
  Object.assign(peekState, { book: null, phase: null, rect: null, size: null })
}

function schedule(el, delay, opts) {
  clearTimeout(timer)
  timer = setTimeout(() => show(el, opts), delay)
}

let installed = false
function installGlobal() {
  if (installed || typeof window === 'undefined') return
  installed = true
  // Al desplazar, redimensionar, arrastrar o pulsar Esc el libro vuelve a su sitio
  window.addEventListener('scroll', () => hidePeek({ instant: true }), { capture: true, passive: true })
  window.addEventListener('resize', () => hidePeek({ instant: true }), { passive: true })
  document.addEventListener('dragstart', () => hidePeek({ instant: true }), true)
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePeek() })
  // En táctil la ficha se queda abierta hasta el siguiente toque
  window.addEventListener('pointerdown', (e) => {
    swallowClick = false
    if (peekState.touch && peekState.book && !e.target.closest?.('.peek-source')) hidePeek()
  }, true)
  // Soltar el dedo tras la pulsación larga no debe abrir el panel del libro
  window.addEventListener('click', (e) => {
    if (!swallowClick) return
    swallowClick = false
    e.preventDefault()
    e.stopImmediatePropagation()
  }, true)
}

// v-peek="book" (o v-peek="{ book, lying: true }" para los libros tumbados de la pila)
export const vPeek = {
  mounted(el, binding) {
    installGlobal()
    const value = binding.value?.book ? binding.value : { book: binding.value }
    el.__peek = { ...value }
    let hold = null
    const h = {
      pointerenter: (e) => {
        if (e.pointerType !== 'mouse' || e.buttons) return
        if (shownEl === el) { clearTimeout(timer); return } // volvió dentro del margen: sigue fuera
        const browsing = peekState.book || performance.now() - lastHide < 600
        schedule(el, browsing ? BROWSE_DELAY : HOVER_DELAY)
      },
      pointerleave: (e) => {
        if (e.pointerType !== 'mouse') return
        // Un margen corto: al asomarse, el lomo puede salir un instante de debajo del puntero
        clearTimeout(timer)
        timer = setTimeout(() => { if (shownEl === el) hidePeek() }, 90)
      },
      pointerdown: (e) => {
        swallowClick = false
        clearTimeout(timer)
        if (e.pointerType === 'mouse') {
          // Clic o arrastre: el libro vuelve al instante para que se coja el de verdad
          if (shownEl === el) hidePeek({ instant: true })
          return
        }
        if (shownEl === el) return // segundo toque sobre el libro ya fuera: abre el panel
        hold = { x: e.clientX, y: e.clientY, id: e.pointerId }
        timer = setTimeout(() => {
          if (!hold) return
          show(el, { touch: true })
          hold.done = true
        }, HOLD_DELAY)
      },
      pointermove: (e) => {
        if (!hold || hold.id !== e.pointerId) return
        if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 8) {
          // Se está arrastrando (o desplazando): nada de ficha
          clearTimeout(timer)
          if (hold.done) hidePeek({ instant: true })
          hold = null
        }
      },
      pointerup: () => {
        clearTimeout(timer)
        if (hold?.done) swallowClick = true
        hold = null
      },
      pointercancel: () => { clearTimeout(timer); hold = null },
      // Android abre el menú contextual con la pulsación larga
      contextmenu: (e) => { if (e.pointerType !== 'mouse' && (hold || shownEl === el)) e.preventDefault() },
    }
    Object.entries(h).forEach(([k, fn]) => el.addEventListener(k, fn))
    el.__peekHandlers = h
  },
  updated(el, binding) {
    const value = binding.value?.book ? binding.value : { book: binding.value }
    el.__peek = { ...value }
  },
  beforeUnmount(el) {
    Object.entries(el.__peekHandlers || {}).forEach(([k, fn]) => el.removeEventListener(k, fn))
    if (shownEl === el) hidePeek({ instant: true })
  },
}
