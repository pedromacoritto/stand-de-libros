<script setup>
// Ficha que acompaña al libro sacado de la balda: título, autor, estado, progreso y valoración
import { computed } from 'vue'
import { statusLabels } from './peek.js'

const props = defineProps({
  book: { type: Object, required: true },
  touch: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
})

const authors = computed(() => (props.book.authors || []).join(', '))
const progress = computed(() => Math.max(0, Math.min(100, Number(props.book.progress) || 0)))
const showProgress = computed(() => props.book.status === 'leyendo' || (progress.value > 0 && progress.value < 100 && props.book.status !== 'leido'))
const total = computed(() => props.book.pages_total || props.book.pages || null)
const page = computed(() => props.book.current_page ?? (total.value ? Math.round((total.value * progress.value) / 100) : null))
const hint = computed(() => {
  if (props.touch) return props.readonly ? 'Toca el libro para ver su ficha' : 'Toca el libro para ver sus opciones'
  return props.readonly ? 'Clic para ver su ficha' : 'Clic: opciones · arrastra para moverlo'
})
</script>

<template>
  <div class="peek-card" role="tooltip">
    <strong class="t">{{ book.title }}</strong>
    <span v-if="authors" class="a">{{ authors }}</span>
    <div class="row">
      <span class="status" :data-status="book.status">{{ statusLabels[book.status] || 'Por leer' }}</span>
      <span v-if="book.favorite" class="fav" title="Favorito">♥</span>
      <span v-if="book.rating" class="stars" :aria-label="`${book.rating} de 5`">{{ '★'.repeat(book.rating) }}<span class="off">{{ '★'.repeat(5 - book.rating) }}</span></span>
    </div>
    <div v-if="showProgress" class="progress">
      <div class="bar" role="progressbar" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${progress}%` }" /></div>
      <small>{{ progress }}%<template v-if="page !== null && total"> · pág. {{ page }} de {{ total }}</template></small>
    </div>
    <small v-else-if="total" class="pages">{{ total }} páginas</small>
    <small v-if="book.notes_count" class="pages">{{ book.notes_count === 1 ? '1 apunte' : `${book.notes_count} apuntes` }}</small>
    <small class="hint">{{ hint }}</small>
  </div>
</template>

<style scoped>
.peek-card {
  width: 220px; box-sizing: border-box;
  display: flex; flex-direction: column; gap: .3rem;
  padding: .75rem .85rem .65rem;
  border-radius: 10px;
  background: rgba(252, 249, 243, .96);
  color: #1f1d1a;
  box-shadow: 0 10px 30px rgba(0,0,0,.28), 0 1px 3px rgba(0,0,0,.2);
  font-size: .8rem; line-height: 1.3;
  pointer-events: none;
}
.t { font-size: .95rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.a { color: #5d5650; }
.row { display: flex; align-items: center; gap: .45rem; margin-top: .1rem; }
.status { padding: .1rem .5rem; border-radius: 999px; font-size: .72rem; font-weight: 600; background: #ece6da; color: #4a443d; }
.status[data-status="leyendo"] { background: #fbe3d6; color: #8c3416; }
.status[data-status="leido"] { background: #dcefe9; color: #1f5f55; }
.status[data-status="abandonado"] { background: #e8e5e1; color: #77706a; }
.fav { color: #b3261e; }
.stars { color: #c9a227; letter-spacing: .05em; }
.stars .off { color: #d9d3c8; }
.progress { display: flex; flex-direction: column; gap: .2rem; margin-top: .1rem; }
.bar { height: 6px; border-radius: 999px; background: #e7e0d3; overflow: hidden; }
.bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #d8743a, #b9481f); }
.progress small, .pages { color: #6b645d; }
.hint { color: #8a837b; font-size: .7rem; border-top: 1px solid #e6dfd2; padding-top: .35rem; margin-top: .15rem; }
</style>
