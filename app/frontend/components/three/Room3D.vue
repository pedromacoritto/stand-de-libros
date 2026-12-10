<script setup>
// Vista 3D (WebGL). Este componente y Three.js se cargan aparte, solo si el usuario elige la versión 3D.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Stage } from './stage.js'
import { webglAvailable } from './webgl.js'
import PeekCard from '../peek/PeekCard.vue'
import { bookLabel } from '../bookLabel.js'

const props = defineProps({
  room: { type: Object, required: true }, // { bookcases: [{ shelves: [{ id, books }] }] }
  pile: { type: Object, default: () => ({ books: [] }) },
  styleName: { type: String, required: true },
  decor: { type: Array, default: () => [] },
  selectedId: { type: Number, default: null },
  favorites: { type: Array, default: () => [] }, // para la vitrina
  readonly: { type: Boolean, default: false },
  fullHeight: { type: Boolean, default: false },
})
const emit = defineEmits(['select', 'move', 'add', 'unsupported'])

// El lienzo WebGL no se puede recorrer con el teclado: esta lista (oculta hasta que recibe el foco)
// deja abrir cualquier libro con Tab y Enter, y los lectores de pantalla la leen como índice.
const shelfGroups = computed(() => {
  const groups = []
  props.room.bookcases.forEach((bc, i) => bc.shelves.forEach((shelf, j) => {
    if (shelf.books.length) groups.push({ key: shelf.id, label: `${bc.tier ? 'Altillo' : 'Módulo'} ${i + 1}, balda ${j + 1}`, books: shelf.books })
  }))
  if (props.pile.books?.length) groups.push({ key: 'pila', label: 'Pila del suelo', books: props.pile.books })
  return groups
})

const canvas = ref(null)
const stage = shallowRef(null)
const loading = ref(true)
const anchors = ref([])
const hover = ref(null)
const zoomed = ref(false)
// Libro sacado de la balda: la ficha va al lado de donde quedó en pantalla
const peek = ref(null)
const CARD_W = 220
function placePeek(book, box, touch) {
  if (!book) { peek.value = null; return }
  const r = canvas.value.getBoundingClientRect()
  const gap = 14
  let left
  let top = Math.min(Math.max(box.top + 8, 10), r.height - 190)
  if (box.right + gap + CARD_W <= r.width - 10) left = box.right + gap
  else if (box.left - gap - CARD_W >= 10) left = box.left - gap - CARD_W
  else {
    // No cabe al lado (móvil en vertical): debajo, o encima si no hay sitio
    left = Math.min(Math.max((box.left + box.right) / 2 - CARD_W / 2, 10), r.width - CARD_W - 10)
    top = box.bottom + gap + 170 <= r.height ? box.bottom + gap : Math.max(10, box.top - gap - 170)
  }
  const fresh = peek.value?.book.id !== book.id
  peek.value = { book, touch, left, top, key: fresh ? (peek.value?.key || 0) + 1 : peek.value.key }
}

// Efectos de cámara (sombras de contacto, desenfoque, halo). Se recuerda la elección en este navegador;
// si no hay elección, se activan en ordenadores y se apagan solos si el equipo va justo.
const PREF = 'stand3d.efectos'
const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(PREF) : null
const effects = ref(true)
const autoOff = ref(false)
function toggleEffects() {
  effects.value = !effects.value
  autoOff.value = false
  localStorage.setItem(PREF, effects.value ? 'completos' : 'ligeros')
  stage.value?.setEffects(effects.value)
}

onMounted(async () => {
  if (!webglAvailable()) return emit('unsupported')
  const fine = window.matchMedia('(pointer: fine)').matches && (navigator.hardwareConcurrency || 4) >= 4
  effects.value = stored ? stored === 'completos' : fine
  try {
    stage.value = new Stage(canvas.value, {
      readonly: props.readonly,
      quality: fine ? 'high' : 'low',
      effects: effects.value,
      // Solo se bajan solos si el usuario no eligió nada
      onSlow: () => {
        if (stored) return stage.value?.setEffects(true)
        effects.value = false
        autoOff.value = true
      },
      onSelect: (book) => emit('select', book),
      onMove: (m) => emit('move', m),
      onAnchors: (list) => { anchors.value = list },
      onPeek: placePeek,
      onHover: (book, at) => { hover.value = book && at ? { book, ...at } : book ? hover.value : null },
      onLost: () => emit('unsupported'),
      onZoom: (z) => { zoomed.value = z },
    })
    if (import.meta.env.DEV) window.__stage3d = stage.value // para depurar desde la consola
    stage.value.setData(props.room, props.pile, props.favorites)
    await stage.value.setStyle(props.styleName, props.decor)
    stage.value.setSelected(props.selectedId)
  } catch (error) {
    console.error(error)
    emit('unsupported')
  } finally {
    loading.value = false
  }
})
// En táctil la ficha se queda abierta: un toque fuera de la escena (botones, barra) también la cierra
function closePeekOutside(e) {
  if (peek.value && e.target !== canvas.value) stage.value?.setPeek(null)
}
onMounted(() => window.addEventListener('pointerdown', closePeekOutside, true))
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', closePeekOutside, true)
  stage.value?.dispose()
})

watch(() => [props.styleName, props.decor], () => stage.value?.setStyle(props.styleName, props.decor), { deep: true })
watch(() => [props.room, props.pile, props.favorites], () => stage.value?.setData(props.room, props.pile, props.favorites))
watch(() => props.selectedId, (id) => stage.value?.setSelected(id))
</script>

<template>
  <section class="room room-webgl" :class="{ full: fullHeight }" :data-style="styleName">
    <canvas ref="canvas" class="gl" aria-label="Estantería en 3D: haz clic en un libro para ver sus opciones; doble clic para acercarte a una balda" />
    <template v-if="!readonly">
      <button
        v-for="a in anchors" :key="a.shelf.id" type="button" class="add" title="Añadir un libro a esta balda"
        :style="{ transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -50%)` }" @click="emit('add', a.shelf)"
      >+</button>
    </template>
    <PeekCard
      v-if="peek" :key="peek.key" class="peek-card-3d" :book="peek.book" :touch="peek.touch" :readonly="readonly"
      :style="{ transform: `translate(${peek.left}px, ${peek.top}px)` }"
    />
    <div v-if="hover && !peek" class="tip" :style="{ transform: `translate(${hover.x + 14}px, ${hover.y + 18}px)` }">
      <strong>{{ hover.book.title }}</strong><span v-if="hover.book.authors?.length"> · {{ hover.book.authors[0] }}</span>
    </div>
    <button
      v-if="zoomed" type="button" class="overview" title="Volver a ver toda la pared (Esc)" @click="stage?.resetZoom()"
    >← Vista general</button>
    <button
      v-if="!loading" type="button" class="fx" :aria-pressed="effects" @click="toggleEffects"
      :title="effects ? 'Desactiva el desenfoque, el halo y las sombras de contacto si el equipo va lento' : 'Activa el desenfoque, el halo y las sombras de contacto'"
    >Efectos: {{ effects ? 'completos' : 'ligeros' }}<span v-if="autoOff"> (equipo lento)</span></button>
    <div v-if="loading" class="loading">Preparando la habitación en 3D…</div>
    <nav v-if="shelfGroups.length" class="kb-books" aria-label="Libros de esta pared">
      <section v-for="g in shelfGroups" :key="g.key" :aria-label="g.label">
        <h3>{{ g.label }}</h3>
        <ul>
          <li v-for="b in g.books" :key="b.id">
            <button type="button" :aria-current="b.id === selectedId || undefined" @click="emit('select', b)">{{ bookLabel(b) }}</button>
          </li>
        </ul>
      </section>
    </nav>
    <slot name="overlay" />
  </section>
</template>

<style scoped>
.room-webgl {
  position: relative;
  height: calc(var(--vh) - var(--topbar-h));
  min-height: 520px;
  overflow: hidden;
  background: #1a1612;
}
.room-webgl.full { height: var(--vh); }
.gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
.fx {
  position: absolute; right: 1rem; bottom: 1rem; z-index: 3;
  border: 0; border-radius: 999px; padding: .35rem .8rem; cursor: pointer;
  background: rgba(255,255,255,.8); font: inherit; font-size: .75rem; color: #1f1d1a;
}
.fx:hover { background: #fff; }
.overview {
  position: absolute; left: 50%; bottom: 1rem; z-index: 3; transform: translateX(-50%);
  border: 0; border-radius: 999px; padding: .45rem 1rem; cursor: pointer;
  background: rgba(20,18,15,.78); color: #fff; font: inherit; font-size: .85rem;
  box-shadow: 0 2px 10px rgba(0,0,0,.25);
}
.overview:hover, .overview:focus-visible { background: rgba(20,18,15,.92); }
@media (max-width: 640px) { .overview { left: 1rem; transform: none; } }
.add {
  position: absolute; left: 0; top: 0; z-index: 2;
  width: 30px; height: 30px; border-radius: 50%;
  border: 1px dashed rgba(255,255,255,.55); background: rgba(0,0,0,.18); color: rgba(255,255,255,.85);
  font-size: 1.1rem; line-height: 1; cursor: pointer; opacity: .55; transition: opacity .15s, background .15s;
}
.add:hover, .add:focus-visible { opacity: 1; background: rgba(0,0,0,.4); }
.tip {
  position: absolute; left: 0; top: 0; z-index: 3; pointer-events: none;
  max-width: 280px; padding: .35rem .6rem; border-radius: 6px;
  background: rgba(20,18,15,.85); color: #fff; font-size: .8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.peek-card-3d { position: absolute; left: 0; top: 0; z-index: 3; animation: peek-card-in .22s ease-out both; }
@keyframes peek-card-in { from { opacity: 0; } to { opacity: 1; } }
.loading {
  position: absolute; inset: 0; display: grid; place-items: center; z-index: 1;
  color: #e9e2d6; font-size: .95rem; background: #1a1612;
}
/* Índice de libros para teclado: fuera de la vista hasta que uno de sus botones tiene el foco */
.kb-books {
  position: absolute; z-index: 6; left: 1rem; bottom: 3.5rem; width: min(340px, calc(100% - 2rem)); max-height: 55%;
  overflow-y: auto; padding: .6rem .8rem; border-radius: 10px; background: rgba(255,255,255,.96);
  box-shadow: 0 8px 30px rgba(0,0,0,.25); font-size: .85rem;
  clip-path: inset(50%); pointer-events: none;
}
.kb-books:focus-within { clip-path: none; pointer-events: auto; }
.kb-books h3 { margin: .4rem 0 .2rem; font-size: .7rem; text-transform: uppercase; letter-spacing: .05em; color: #6b665e; }
.kb-books ul { list-style: none; margin: 0; padding: 0; }
.kb-books button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: .3rem .4rem; border-radius: 6px; font: inherit; cursor: pointer; }
.kb-books button:focus-visible { outline: 2px solid #2f6f6a; }
.kb-books button[aria-current] { background: #e3f1ea; }
</style>
