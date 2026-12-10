<script setup>
import { ref, watch, computed, onMounted, onBeforeUnmount } from 'vue'
import { router } from '@inertiajs/vue3'
import ReadingProgress from './journal/ReadingProgress.vue'
import BookNotes from './journal/BookNotes.vue'
import { api } from './journal/api.js'

const props = defineProps({ book: { type: Object, required: true } })
const emit = defineEmits(['close'])

const statuses = [
  { value: 'por_leer', label: 'Por leer' },
  { value: 'leyendo', label: 'Leyendo' },
  { value: 'leido', label: 'Leído' },
  { value: 'abandonado', label: 'Abandonado' },
]

const note = ref(props.book.note || '')
const errors = ref({})
watch(() => props.book, (b) => { note.value = b.note || '' })

// Al abrir, el foco entra en el panel (lectores de pantalla y teclado); al cerrar vuelve al lomo.
// Esc cierra desde cualquier sitio, salvo que lo use otro diálogo encima (el buscador).
const panel = ref(null)
let opener = null
function onKey(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (e.target.closest?.('[role=dialog]') && !panel.value?.contains(e.target)) return
  emit('close')
}
onMounted(() => {
  opener = document.activeElement
  panel.value?.focus({ preventScroll: true })
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (opener?.isConnected && panel.value?.contains(document.activeElement)) opener.focus({ preventScroll: true })
})

const author = computed(() => (props.book.authors || []).join(', '))

// Diario del libro (apuntes, historial y ritmo): se pide aparte para no cargarlo en toda la pared
const journal = ref(null)
let journalFor = null
async function loadJournal() {
  const id = props.book.id
  journalFor = id
  try {
    const data = await api('GET', `/user_books/${id}/notes`)
    if (journalFor === id) journal.value = data
  } catch { /* el panel sigue funcionando sin el diario */ }
}
onMounted(loadJournal)
watch(() => props.book.id, () => { journal.value = null; loadJournal() })

function save(changes, { reloadJournal = false } = {}) {
  router.patch(`/user_books/${props.book.id}`, changes, {
    preserveScroll: true, preserveState: true,
    onError: (e) => { errors.value = e },
    onSuccess: () => { errors.value = {}; if (reloadJournal) loadJournal() },
  })
}
const saveReading = (changes) => save(changes, { reloadJournal: true })

// Al crear o borrar apuntes cambian las pestañas del lomo (y puede llegar un logro)
function notesChanged() {
  loadJournal()
  router.reload({ preserveScroll: true })
}

const setStatus = (value) => save({ status: value }, { reloadJournal: true })
const toggleFavorite = () => save({ favorite: !props.book.favorite })
const setRating = (n) => save({ rating: props.book.rating === n ? null : n })
const saveNote = () => { if (note.value !== (props.book.note || '')) save({ note: note.value }) }

const uploading = ref(false)
function uploadSpinePhoto(event) {
  const file = event.target.files?.[0]
  if (!file) return
  uploading.value = true
  router.post(`/user_books/${props.book.id}/spine_photo`, { spine_photo: file }, {
    forceFormData: true, preserveScroll: true, preserveState: true,
    onError: (e) => { errors.value = e },
    onFinish: () => { uploading.value = false; event.target.value = '' },
  })
}
const removeSpinePhoto = () => router.delete(`/user_books/${props.book.id}/spine_photo`, { preserveScroll: true, preserveState: true })

function remove() {
  router.delete(`/user_books/${props.book.id}`, { preserveScroll: true, onSuccess: () => emit('close') })
}
</script>

<template>
  <aside ref="panel" class="panel" role="dialog" :aria-label="book.title" tabindex="-1">
    <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">×</button>

    <div class="head">
      <img v-if="book.cover_url" :src="book.cover_url" alt="" />
      <div v-else class="cover-fallback" :style="{ background: book.spine_color }" />
      <div>
        <h2>{{ book.title }}</h2>
        <p class="muted">{{ author }}<template v-if="book.publisher"> · {{ book.publisher }}</template></p>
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
      <h3>Progreso</h3>
      <ReadingProgress :book="book" :journal="journal" @save="saveReading" />
      <p v-if="errors.current_page || errors.total_pages" class="error">{{ errors.current_page || errors.total_pages }}</p>
    </section>
    <p v-else-if="book.status === 'leido' && book.pages_total" class="muted read-line">Leído: {{ book.pages_total }} páginas.</p>

    <section>
      <h3>Apuntes</h3>
      <BookNotes :book="book" :notes="journal?.notes || []" @changed="notesChanged" />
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
      <h3>Tu opinión</h3>
      <textarea v-model="note" rows="3" maxlength="5000" placeholder="Qué te pareció, a quién se lo recomendarías, dónde lo compraste…" @blur="saveNote" />
      <p v-if="errors.note" class="error">{{ errors.note }}</p>
    </section>

    <section>
      <h3>Lomo</h3>
      <div class="spine-photo">
        <img v-if="book.spine_photo_url" :src="book.spine_photo_url" alt="Foto del lomo" />
        <div class="spine-actions">
          <label class="upload">
            {{ uploading ? 'Subiendo…' : (book.spine_photo_url ? 'Cambiar foto' : 'Hacer foto del lomo') }}
            <input type="file" accept="image/*" capture="environment" :disabled="uploading" @change="uploadSpinePhoto" />
          </label>
          <button v-if="book.spine_photo_url" type="button" class="link" @click="removeSpinePhoto">Usar el lomo generado</button>
          <p class="hint">Fotografía solo el lomo, de arriba abajo, con buena luz.</p>
        </div>
      </div>
      <p v-if="errors.spine_photo" class="error">{{ errors.spine_photo }}</p>
    </section>

    <button type="button" class="remove" @click="remove">Quitar de la estantería</button>
  </aside>
</template>

<style scoped>
.panel {
  position: fixed; top: var(--topbar-h); right: 0; bottom: 0; z-index: 5;
  width: min(380px, 100vw); overflow-y: auto;
  background: #fff; padding: 1.25rem; box-shadow: -8px 0 30px rgba(0,0,0,.2);
  display: grid; gap: 1.1rem; align-content: start;
  animation: slide-in .2s ease-out;
}
.panel:focus { outline: none; }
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
h3 + .muted, .read-line { margin: -.4rem 0 0; }
.stars button { border: 0; background: none; font-size: 1.5rem; color: #d6d0c6; cursor: pointer; padding: 0 .1rem; }
.stars button.on { color: #c9a227; }
textarea { width: 100%; padding: .6rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit; resize: vertical; }
.error { color: #8a2a1c; font-size: .85rem; margin: .3rem 0 0; }
.spine-photo { display: flex; gap: .8rem; align-items: flex-start; }
.spine-photo img { width: 28px; height: 140px; object-fit: cover; border-radius: 2px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
.spine-actions { display: grid; gap: .4rem; justify-items: start; }
.upload { position: relative; overflow: hidden; border: 1px solid #2f6f6a; color: #2f6f6a; border-radius: 6px; padding: .4rem .7rem; cursor: pointer; font-size: .9rem; }
.upload input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.link { border: 0; background: none; padding: 0; color: #6b665e; text-decoration: underline; cursor: pointer; font-size: .85rem; }
.hint { margin: 0; font-size: .8rem; color: #6b665e; }
.remove { justify-self: start; border: 1px solid #e2b4ab; color: #8a2a1c; background: #fff; border-radius: 6px; padding: .45rem .8rem; cursor: pointer; }
</style>
