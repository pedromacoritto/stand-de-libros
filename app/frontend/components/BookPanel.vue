<script setup>
import { ref, watch, computed } from 'vue'
import { router } from '@inertiajs/vue3'

const props = defineProps({ book: { type: Object, required: true } })
const emit = defineEmits(['close'])

const statuses = [
  { value: 'por_leer', label: 'Por leer' },
  { value: 'leyendo', label: 'Leyendo' },
  { value: 'leido', label: 'Leído' },
  { value: 'abandonado', label: 'Abandonado' },
]

const note = ref(props.book.note || '')
const progress = ref(props.book.progress)
const errors = ref({})
watch(() => props.book, (b) => { note.value = b.note || ''; progress.value = b.progress })

const author = computed(() => (props.book.authors || []).join(', '))
const pagesRead = computed(() => props.book.pages ? Math.round(props.book.pages * progress.value / 100) : null)

function save(changes) {
  router.patch(`/user_books/${props.book.id}`, changes, {
    preserveScroll: true, preserveState: true,
    onError: (e) => { errors.value = e },
    onSuccess: () => { errors.value = {} },
  })
}

function setStatus(value) {
  const changes = { status: value }
  if (value === 'leyendo' && props.book.progress === 0) changes.progress = 1
  save(changes)
}
const saveProgress = () => save({ progress: Number(progress.value), status: progress.value >= 100 ? 'leido' : 'leyendo' })
const toggleFavorite = () => save({ favorite: !props.book.favorite })
const setRating = (n) => save({ rating: props.book.rating === n ? null : n })
const saveNote = () => { if (note.value !== (props.book.note || '')) save({ note: note.value }) }

function remove() {
  router.delete(`/user_books/${props.book.id}`, { preserveScroll: true, onSuccess: () => emit('close') })
}
</script>

<template>
  <aside class="panel" role="dialog" :aria-label="book.title" @keydown.esc="emit('close')">
    <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">×</button>

    <div class="head">
      <img v-if="book.cover_url" :src="book.cover_url" alt="" />
      <div v-else class="cover-fallback" :style="{ background: book.spine_color }" />
      <div>
        <h2>{{ book.title }}</h2>
        <p class="muted">{{ author }}</p>
        <button type="button" class="fav" :class="{ on: book.favorite }" :aria-pressed="book.favorite" @click="toggleFavorite">
          {{ book.favorite ? '★ Favorito' : '☆ Marcar favorito' }}
        </button>
      </div>
    </div>

    <section>
      <h3>Estado</h3>
      <div class="statuses" role="radiogroup" aria-label="Estado de lectura">
        <button
          v-for="s in statuses" :key="s.value" type="button" role="radio"
          :aria-checked="book.status === s.value" :class="{ active: book.status === s.value }"
          @click="setStatus(s.value)"
        >{{ s.label }}</button>
      </div>
    </section>

    <section v-if="book.status === 'leyendo' || book.status === 'abandonado'">
      <h3>Progreso: {{ progress }}%<span v-if="pagesRead !== null" class="muted"> · página {{ pagesRead }} de {{ book.pages }}</span></h3>
      <input v-model.number="progress" type="range" min="0" max="100" step="1" aria-label="Progreso de lectura" @change="saveProgress" />
    </section>

    <section>
      <h3>Valoración</h3>
      <div class="stars" role="radiogroup" aria-label="Valoración">
        <button
          v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="book.rating === n"
          :aria-label="`${n} de 5`" :class="{ on: book.rating && n <= book.rating }" @click="setRating(n)"
        >★</button>
      </div>
    </section>

    <section>
      <h3>Nota</h3>
      <textarea v-model="note" rows="4" maxlength="5000" placeholder="Qué te pareció, citas, dónde lo compraste…" @blur="saveNote" />
      <p v-if="errors.note" class="error">{{ errors.note }}</p>
    </section>

    <button type="button" class="remove" @click="remove">Quitar de la estantería</button>
  </aside>
</template>

<style scoped>
.panel {
  position: fixed; top: 60px; right: 0; bottom: 0; z-index: 5;
  width: min(380px, 100vw); overflow-y: auto;
  background: #fff; padding: 1.25rem; box-shadow: -8px 0 30px rgba(0,0,0,.2);
  display: grid; gap: 1.1rem; align-content: start;
  animation: slide-in .2s ease-out;
}
@keyframes slide-in { from { transform: translateX(30px); opacity: 0; } }
.close { position: absolute; top: .5rem; right: .75rem; border: 0; background: none; font-size: 1.6rem; cursor: pointer; }
.head { display: grid; grid-template-columns: 80px 1fr; gap: 1rem; }
.head img, .cover-fallback { width: 80px; height: 120px; object-fit: cover; border-radius: 4px; }
h2 { margin: 0 1.5rem .25rem 0; font-size: 1.1rem; }
h3 { margin: 0 0 .5rem; font-size: .85rem; text-transform: uppercase; letter-spacing: .04em; color: #6b665e; }
.muted { color: #6b665e; margin: 0 0 .6rem; font-size: .9rem; text-transform: none; letter-spacing: 0; }
.fav { border: 1px solid #e0d6b8; background: #fffaf0; border-radius: 999px; padding: .3rem .7rem; cursor: pointer; }
.fav.on { background: #c9a227; border-color: #c9a227; color: #fff; }
.statuses { display: flex; flex-wrap: wrap; gap: .4rem; }
.statuses button { border: 1px solid #d6d0c6; background: #fff; border-radius: 999px; padding: .35rem .8rem; cursor: pointer; }
.statuses button.active { background: #2f6f6a; border-color: #2f6f6a; color: #fff; }
input[type=range] { width: 100%; accent-color: #2f6f6a; }
.stars button { border: 0; background: none; font-size: 1.5rem; color: #d6d0c6; cursor: pointer; padding: 0 .1rem; }
.stars button.on { color: #c9a227; }
textarea { width: 100%; padding: .6rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit; resize: vertical; }
.error { color: #8a2a1c; font-size: .85rem; margin: .3rem 0 0; }
.remove { justify-self: start; border: 1px solid #e2b4ab; color: #8a2a1c; background: #fff; border-radius: 6px; padding: .45rem .8rem; cursor: pointer; }
</style>
