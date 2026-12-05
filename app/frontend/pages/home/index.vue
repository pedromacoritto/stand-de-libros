<script setup>
import { ref, computed, watch } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import Bookcase from '../../components/Bookcase.vue'
import BookSearch from '../../components/BookSearch.vue'
import BookPanel from '../../components/BookPanel.vue'
import BookPile from '../../components/BookPile.vue'
import WallBar from '../../components/WallBar.vue'
import RoomScene from '../../components/RoomScene.vue'

const props = defineProps({
  styles: { type: Array, required: true },
  room: { type: Object, required: true },
  rooms: { type: Array, required: true },
  pile: { type: Array, required: true },
})

const labels = { moderno: 'Moderno', rustico: 'Rústico', clasico: 'Clásico', nordico: 'Nórdico', industrial: 'Industrial', biblioteca: 'Biblioteca' }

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
  if (s === style.value) return
  style.value = s
  router.patch(`/rooms/${props.room.id}`, { style: s }, { preserveScroll: true, preserveState: true })
}

const addingTo = ref(null)
const selectedId = ref(null)
const shelfBooks = computed(() => wall.value.bookcases.flatMap((bc) => bc.shelves.flatMap((s) => s.books)))
const allBooks = computed(() => [...shelfBooks.value, ...pileState.value.books])
const selected = computed(() => allBooks.value.find((b) => b.id === selectedId.value) || null)
const isEmpty = computed(() => shelfBooks.value.length === 0)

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
    <RoomScene :style-name="style" :decor="decor">
      <template #overlay>
        <WallBar :rooms="rooms" :room="room" :decor="decor" @decor="setDecor" />
        <label class="style-picker">
          <span>Estilo</span>
          <select :value="style" aria-label="Estilo de la habitación" @change="chooseStyle($event.target.value)">
            <option v-for="s in styles" :key="s" :value="s">{{ labels[s] || s }}</option>
          </select>
        </label>
        <BookPile :pile="pileState" @select="selectedId = $event.id" @move="move" />
      </template>

        <Bookcase
          v-for="bookcase in wall.bookcases" :key="bookcase.id" :bookcase="bookcase"
          @add="addingTo = $event" @select="selectedId = $event.id" @move="move"
        />
        <p v-if="isEmpty && !pileState.books.length" class="hint">Pulsa el <strong>+</strong> de una balda para buscar un libro y colocarlo.</p>
        <p v-else-if="isEmpty" class="hint">Arrastra libros desde la pila del suelo a las baldas.</p>
        <p v-else class="hint subtle">Haz clic en un lomo para ver sus opciones, o arrástralo para cambiarlo de sitio.</p>
    </RoomScene>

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
.hint.subtle { background: rgba(255,255,255,.55); font-size: .8rem; }
@media (max-width: 1000px) { .hint.subtle { display: none; } }
.style-picker {
  position: absolute; z-index: 3; top: 1rem; right: 1rem; display: flex; align-items: center; gap: .4rem;
  background: rgba(255,255,255,.88); padding: .3rem .4rem .3rem .9rem; border-radius: 999px; font-size: .85rem;
}
.style-picker select {
  border: 0; border-radius: 999px; padding: .35rem .7rem; font: inherit; cursor: pointer;
  background: var(--accent); color: #fff;
}
</style>
