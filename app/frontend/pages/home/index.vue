<script setup>
import { ref, computed } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import Bookcase from '../../components/Bookcase.vue'
import BookSearch from '../../components/BookSearch.vue'

const props = defineProps({
  styles: { type: Array, required: true },
  room: { type: Object, required: true },
})

const labels = { moderno: 'Moderno', rustico: 'Rústico', clasico: 'Clásico' }

// Cambio inmediato en pantalla; se guarda en el perfil en segundo plano
const style = ref(props.room.style)
function chooseStyle(s) {
  if (s === style.value) return
  style.value = s
  router.patch('/room', { style: s }, { preserveScroll: true, preserveState: true })
}

const addingTo = ref(null)
const selected = ref(null)
const isEmpty = computed(() => props.room.bookcases.every((bc) => bc.shelves.every((s) => !s.books.length)))

function removeSelected() {
  router.delete(`/user_books/${selected.value.id}`, {
    preserveScroll: true, onSuccess: () => { selected.value = null },
  })
}
</script>

<template>
  <Head title="Mi pared" />
  <AppLayout>
    <section class="room" :data-style="style">
      <div class="style-picker" role="radiogroup" aria-label="Estilo de la habitación">
        <button
          v-for="s in styles" :key="s" type="button" role="radio"
          :aria-checked="style === s" :class="{ active: style === s }" @click="chooseStyle(s)"
        >{{ labels[s] || s }}</button>
      </div>

      <div class="wall">
        <Bookcase
          v-for="bookcase in room.bookcases" :key="bookcase.id" :bookcase="bookcase"
          @add="addingTo = $event" @select="selected = $event"
        />
        <p v-if="isEmpty" class="hint">Pulsa el <strong>+</strong> de una balda para buscar un libro y colocarlo.</p>
      </div>
      <div class="floor" />

      <div v-if="selected" class="book-card" role="dialog" :aria-label="selected.title">
        <img v-if="selected.cover_url" :src="selected.cover_url" alt="" />
        <div>
          <strong>{{ selected.title }}</strong>
          <p>{{ (selected.authors || []).join(', ') }}</p>
          <div class="book-actions">
            <button type="button" class="danger" @click="removeSelected">Quitar de la estantería</button>
            <button type="button" @click="selected = null">Cerrar</button>
          </div>
        </div>
      </div>
    </section>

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
.style-picker {
  position: absolute; top: 1rem; right: 1rem; display: flex; gap: 0.4rem;
  background: rgba(255,255,255,.85); padding: 0.3rem; border-radius: 999px;
}
.style-picker button {
  border: 0; background: transparent; padding: 0.35rem 0.8rem; border-radius: 999px;
  font: inherit; font-size: 0.85rem; cursor: pointer;
}
.style-picker button.active { background: var(--accent); color: #fff; }
.book-card {
  position: absolute; left: 1rem; bottom: 80px; display: flex; gap: 1rem;
  max-width: 380px; padding: 1rem; border-radius: 10px; background: #fff;
  box-shadow: 0 10px 30px rgba(0,0,0,.25);
}
.book-card img { width: 70px; height: 105px; object-fit: cover; border-radius: 3px; }
.book-card p { margin: .3rem 0 .8rem; color: #6b665e; font-size: .9rem; }
.book-actions { display: flex; gap: .5rem; flex-wrap: wrap; }
.book-actions button { border: 1px solid #d6d0c6; background: #fff; border-radius: 6px; padding: .4rem .7rem; cursor: pointer; }
.book-actions .danger { border-color: #e2b4ab; color: #8a2a1c; }
</style>
