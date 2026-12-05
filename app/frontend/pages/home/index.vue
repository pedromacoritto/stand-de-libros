<script setup>
import { ref, computed, watch } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import Bookcase from '../../components/Bookcase.vue'
import BookSearch from '../../components/BookSearch.vue'
import BookPanel from '../../components/BookPanel.vue'
import BookPile from '../../components/BookPile.vue'
import WallBar from '../../components/WallBar.vue'

const props = defineProps({
  styles: { type: Array, required: true },
  room: { type: Object, required: true },
  rooms: { type: Array, required: true },
  pile: { type: Array, required: true },
})

const labels = { moderno: 'Moderno', rustico: 'Rústico', clasico: 'Clásico' }

const clone = (value) => JSON.parse(JSON.stringify(value))

// Copia local de la pared: arrastrar la modifica al instante y el servidor confirma después
const wall = ref(clone(props.room))
const pileState = ref({ books: clone(props.pile) })
watch(() => props.room, (room) => { wall.value = clone(room); style.value = room.style })
watch(() => props.pile, (pile) => { pileState.value = { books: clone(pile) } })

// Cambio inmediato en pantalla; se guarda en el perfil en segundo plano
const style = ref(props.room.style)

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
    <section class="room" :data-style="style">
      <WallBar :rooms="rooms" :room="room" />
      <div class="style-picker" role="radiogroup" aria-label="Estilo de la habitación">
        <button
          v-for="s in styles" :key="s" type="button" role="radio"
          :aria-checked="style === s" :class="{ active: style === s }" @click="chooseStyle(s)"
        >{{ labels[s] || s }}</button>
      </div>

      <div class="wall">
        <Bookcase
          v-for="bookcase in wall.bookcases" :key="bookcase.id" :bookcase="bookcase"
          @add="addingTo = $event" @select="selectedId = $event.id" @move="move"
        />
        <p v-if="isEmpty && !pileState.books.length" class="hint">Pulsa el <strong>+</strong> de una balda para buscar un libro y colocarlo.</p>
        <p v-else-if="isEmpty" class="hint">Arrastra libros desde la pila del suelo a las baldas.</p>
        <p v-else class="hint subtle">Haz clic en un lomo para ver sus opciones, o arrástralo para cambiarlo de sitio.</p>
      </div>
      <div class="floor" />
      <BookPile :pile="pileState" @select="selectedId = $event.id" @move="move" />
    </section>

    <BookPanel v-if="selected" :book="selected" @close="selectedId = null" />
    <BookSearch v-if="addingTo" :shelf="addingTo" @close="addingTo = null" />
  </AppLayout>
</template>

<style scoped>
.room {
  position: relative;
  min-height: calc(100vh - 60px);
  display: flex; flex-direction: column;
  background: var(--wall-pattern), var(--wall);
  transition: background-color 0.4s ease;
}
.wall {
  flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  padding-top: 4.5rem;
}
.floor { height: 60px; background: var(--floor); transition: background-color 0.4s ease; }
.hint {
  margin: 1rem 0; padding: 0.4rem 0.8rem; border-radius: 6px;
  background: rgba(255,255,255,.75); font-size: 0.9rem;
}
.hint.subtle { background: rgba(255,255,255,.45); font-size: .8rem; }
.style-picker {
  position: absolute; top: 1rem; right: 1rem; display: flex; gap: 0.4rem;
  background: rgba(255,255,255,.85); padding: 0.3rem; border-radius: 999px;
}
.style-picker button {
  border: 0; background: transparent; padding: 0.35rem 0.8rem; border-radius: 999px;
  font: inherit; font-size: 0.85rem; cursor: pointer;
}
.style-picker button.active { background: var(--accent); color: #fff; }
</style>
