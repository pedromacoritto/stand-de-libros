<script setup>
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { Head, router, usePage } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import WallCases from '../../components/wall/WallCases.vue'
import BookSearch from '../../components/BookSearch.vue'
import BookPanel from '../../components/BookPanel.vue'
import BookPile from '../../components/BookPile.vue'
import WallBar from '../../components/WallBar.vue'
import BookPeek from '../../components/peek/BookPeek.vue'
import RoomScene from '../../components/RoomScene.vue'
import RoomScene3D from '../../components/real/RoomScene3D.vue'
import { webglAvailable } from '../../components/three/webgl.js'

// Three.js y la escena 3D van en un archivo aparte: solo se descargan si se elige la versión 3D
const Room3D = defineAsyncComponent(() => import('../../components/three/Room3D.vue'))

const props = defineProps({
  styles: { type: Array, required: true },
  room: { type: Object, required: true },
  rooms: { type: Array, required: true },
  pile: { type: Array, required: true },
  progression: { type: Object, default: () => ({ mode: 'libre', decor_locks: {}, style_locks: {} }) },
})

const versions = [
  { value: '3d', label: '3D', hint: 'Luz, sombras y materiales reales (WebGL). Pide algo más de GPU' },
  { value: 'realista', label: 'Realista 2.5D', hint: 'Perspectiva, luz y texturas fotográficas' },
  { value: 'ilustrada', label: 'Ilustrada', hint: 'La vista clásica, plana y dibujada' },
]
const labels = { moderno: 'Moderno', rustico: 'Rústico', clasico: 'Clásico', nordico: 'Nórdico', industrial: 'Industrial', biblioteca: 'Biblioteca', senorial: 'Señorial' }

// Versión visual guardada en el perfil: "realista" (2.5D) o "ilustrada" (la de siempre)
const page = usePage()
const version = ref(page.props.current_user?.scene_version || 'realista')
// Sin WebGL (o si la GPU falla) la versión 3D se muestra como la 2.5D
const noWebgl = ref(false)
const is3d = computed(() => version.value === '3d' && !noWebgl.value)
const realistic = computed(() => version.value !== 'ilustrada')
function chooseVersion3d() {
  if (!webglAvailable()) noWebgl.value = true
}
if (version.value === '3d' && typeof document !== 'undefined') chooseVersion3d()
function chooseVersion(v) {
  if (v === version.value) return
  version.value = v
  if (v === '3d') chooseVersion3d()
  router.patch('/preferences', { scene_version: v }, { preserveScroll: true, preserveState: true })
}

const clone = (value) => JSON.parse(JSON.stringify(value))

// Copia local de la pared: arrastrar la modifica al instante y el servidor confirma después
const wall = ref(clone(props.room))
const pileState = ref({ books: clone(props.pile) })
watch(() => props.room, (room) => { wall.value = clone(room); style.value = room.style; decor.value = [...(room.decor || [])] })
watch(() => props.pile, (pile) => { pileState.value = { books: clone(pile) } })

// Cambio inmediato en pantalla; se guarda en el perfil en segundo plano
const style = ref(props.room.style)
const decor = ref([...(props.room.decor || [])])
function setDecor(items) {
  decor.value = items
  router.patch(`/rooms/${props.room.id}`, { decor: items.length ? items : [''] }, { preserveScroll: true, preserveState: true })
}

function chooseStyle(s) {
  if (s === style.value || props.progression.style_locks?.[s]) return
  style.value = s
  router.patch(`/rooms/${props.room.id}`, { style: s }, { preserveScroll: true, preserveState: true })
}

const addingTo = ref(null)
const selectedId = ref(null)
const shelfBooks = computed(() => wall.value.bookcases.flatMap((bc) => bc.shelves.flatMap((s) => s.books)))
const allBooks = computed(() => [...shelfBooks.value, ...pileState.value.books])
const selected = computed(() => allBooks.value.find((b) => b.id === selectedId.value) || null)
const isEmpty = computed(() => shelfBooks.value.length === 0)
// Vitrina: los favoritos de toda la colección (también los de la pila), los mejor puntuados primero
const favorites = computed(() => allBooks.value.filter((b) => b.favorite).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 6))

function move({ id, shelfId, position }) {
  router.patch(`/user_books/${id}/move`, { shelf_id: shelfId, position }, {
    preserveScroll: true, preserveState: true,
    onError: () => { wall.value = clone(props.room); pileState.value = { books: clone(props.pile) } },
  })
}
</script>

<template>
  <Head title="Mi pared" />
  <AppLayout>
    <component
      :is="is3d ? Room3D : realistic ? RoomScene3D : RoomScene" :style-name="style" :decor="decor"
      v-bind="is3d ? { room: wall, pile: pileState, selectedId, favorites } : {}"
      v-on="is3d ? { select: (b) => (selectedId = b.id), move, add: (s) => (addingTo = s), unsupported: () => (noWebgl = true) } : {}"
    >
      <template #overlay>
        <WallBar :rooms="rooms" :room="room" :decor="decor" :is3d="is3d" :progression="progression" @decor="setDecor" />
        <div class="pickers">
          <div class="version-picker" role="radiogroup" aria-label="Versión visual">
            <button
              v-for="v in versions" :key="v.value" type="button" role="radio" :aria-checked="version === v.value"
              :class="{ active: version === v.value }" :title="v.hint" @click="chooseVersion(v.value)"
            >{{ v.label }}</button>
          </div>
          <label class="style-picker">
            <span>Estilo</span>
            <select :value="style" aria-label="Estilo de la habitación" @change="chooseStyle($event.target.value)">
              <option v-for="s in styles" :key="s" :value="s" :disabled="!!progression.style_locks?.[s]">
                {{ labels[s] || s }}{{ progression.style_locks?.[s] ? ` · nivel ${progression.style_locks[s]}` : '' }}
              </option>
            </select>
          </label>
        </div>
        <p v-if="isEmpty && !pileState.books.length" class="hint">Pulsa el <strong>+</strong> de una balda para buscar un libro y colocarlo.</p>
        <p v-else-if="isEmpty" class="hint">Arrastra libros desde la pila del suelo a las baldas.</p>
        <p v-else-if="is3d" class="hint subtle">Clic en un lomo: opciones · arrástralo para moverlo · doble clic o pellizco para acercarte.</p>
        <p v-else class="hint subtle">Haz clic en un lomo para ver sus opciones, o arrástralo para cambiarlo de sitio.</p>
        <p v-if="version === '3d' && noWebgl" class="notice">Tu navegador no puede mostrar la vista 3D; te enseñamos la 2.5D.</p>
        <BookPile v-if="!is3d" :pile="pileState" :realistic="realistic" @select="selectedId = $event.id" @move="move" />
      </template>

      <WallCases
        v-if="!is3d" :bookcases="wall.bookcases" :realistic="realistic" :decor="decor" :favorites="favorites"
        :reserve="realistic ? 300 : 230"
        @add="addingTo = $event" @select="selectedId = $event.id" @move="move"
      />
    </component>

    <BookPeek v-if="!is3d" />
    <BookPanel v-if="selected" :book="selected" @close="selectedId = null" />
    <BookSearch v-if="addingTo" :shelf="addingTo" @close="addingTo = null" />
  </AppLayout>
</template>

<style scoped>
.hint {
  position: absolute; z-index: 3; top: 1.25rem; left: 50%; transform: translateX(-50%); white-space: nowrap;
  margin: 0; padding: 0.4rem 0.8rem; border-radius: 6px;
  background: rgba(255,255,255,.75); font-size: 0.9rem;
}
.notice {
  position: absolute; z-index: 3; bottom: 1rem; left: 50%; transform: translateX(-50%);
  margin: 0; padding: .4rem .8rem; border-radius: 6px; background: rgba(255,255,255,.85); font-size: .8rem;
}
.hint.subtle { background: rgba(255,255,255,.55); font-size: .8rem; }
@media (max-width: 1000px) { .notice {
  position: absolute; z-index: 3; bottom: 1rem; left: 50%; transform: translateX(-50%);
  margin: 0; padding: .4rem .8rem; border-radius: 6px; background: rgba(255,255,255,.85); font-size: .8rem;
}
.hint.subtle { display: none; } }
.pickers { position: absolute; z-index: 3; top: 1rem; right: 1rem; display: flex; flex-direction: column; align-items: flex-end; gap: .5rem; }
.version-picker {
  display: flex; padding: .25rem; border-radius: 999px; background: rgba(255,255,255,.88); font-size: .8rem;
}
.version-picker button { border: 0; background: none; padding: .3rem .75rem; border-radius: 999px; cursor: pointer; font: inherit; color: inherit; }
.version-picker button.active { background: #1f1d1a; color: #fff; }
.style-picker {
  display: flex; align-items: center; gap: .4rem;
  background: rgba(255,255,255,.88); padding: .3rem .4rem .3rem .9rem; border-radius: 999px; font-size: .85rem;
}
.style-picker select {
  border: 0; border-radius: 999px; padding: .35rem .7rem; font: inherit; cursor: pointer;
  background: var(--accent); color: #fff;
}
</style>
