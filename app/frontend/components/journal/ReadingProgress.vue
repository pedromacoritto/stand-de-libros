<script setup>
// Progreso de lectura en el panel del libro: página actual, páginas de tu edición,
// botones rápidos, ritmo con fecha estimada de fin y los últimos 14 días en barras.
import { ref, computed, watch } from 'vue'
import { formatDay, relativeDay } from './api.js'

const props = defineProps({
  book: { type: Object, required: true },
  journal: { type: Object, default: null },
})
const emit = defineEmits(['save'])

const total = computed(() => props.book.pages_total || null)
const page = ref(props.book.current_page ?? '')
const progress = ref(props.book.progress)
const editingTotal = ref(false)
const totalInput = ref(props.book.total_pages || props.book.pages_total || '')
watch(() => props.book, (b) => {
  page.value = b.current_page ?? ''
  progress.value = b.progress
  totalInput.value = b.total_pages || b.pages_total || ''
})

// Con páginas conocidas, el deslizador mueve la página; sin ellas, el porcentaje
const sliderPage = computed(() => (total.value ? Math.round((total.value * progress.value) / 100) : null))

function savePage() {
  const value = Number(page.value)
  if (page.value === '' || !Number.isFinite(value) || value < 0) { page.value = props.book.current_page ?? ''; return }
  if (value !== props.book.current_page) emit('save', { current_page: Math.round(value) })
}
function bump(n) {
  const current = Number(props.book.current_page) || 0
  const next = total.value ? Math.min(total.value, current + n) : current + n
  emit('save', { current_page: next })
}
function saveSlider() {
  const p = Number(progress.value)
  emit('save', total.value ? { current_page: sliderPage.value } : { progress: p, status: p >= 100 ? 'leido' : 'leyendo' })
}
function saveTotal() {
  editingTotal.value = false
  const value = Number(totalInput.value)
  if (!value || value === props.book.pages_total) return
  emit('save', { total_pages: Math.round(value) })
}

const pace = computed(() => props.journal?.pace || null)
const paceText = computed(() => {
  const p = pace.value
  if (!p) return null
  const rate = p.pages_per_day != null
    ? `Unas ${String(p.pages_per_day).replace('.', ',')} páginas al día`
    : `Un ${String(p.percent_per_day).replace('.', ',')} % al día`
  return p.finish_on ? `${rate}: lo terminarías hacia el ${formatDay(p.finish_on)}` : rate
})

// Últimos 14 días, del más antiguo a hoy, con lo leído cada día
const days = computed(() => {
  const byDay = Object.fromEntries((props.journal?.log || []).map((l) => [l.day, l]))
  const out = []
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - 13)
  for (let i = 0; i < 14; i++) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const l = byDay[iso]
    const amount = l ? (l.pages_read ?? null) : 0
    out.push({ iso, amount, gained: l?.gained || 0, label: l ? (l.pages_read != null ? `${l.pages_read} págs.` : `+${l.gained} %`) : '' })
    d.setDate(d.getDate() + 1)
  }
  return out
})
const usePages = computed(() => days.value.some((d) => d.amount))
const maxAmount = computed(() => Math.max(1, ...days.value.map((d) => (usePages.value ? d.amount || 0 : d.gained))))
const hasHistory = computed(() => days.value.some((d) => d.gained || d.amount))
</script>

<template>
  <div class="reading">
    <div class="top">
      <strong class="pct">{{ progress }}<small>%</small></strong>
      <div class="page-line">
        <label>
          Página
          <input
            v-model="page" type="number" inputmode="numeric" min="0" :max="total || undefined"
            aria-label="Página actual" @change="savePage" @keydown.enter.prevent="$event.target.blur()"
          />
        </label>
        <template v-if="total && !editingTotal">
          de <button type="button" class="total" title="¿Tu edición tiene otras páginas?" @click="editingTotal = true">{{ total }}</button>
        </template>
        <label v-else class="total-edit">
          {{ total ? 'de' : 'de ¿cuántas?' }}
          <input
            v-model="totalInput" type="number" inputmode="numeric" min="1" placeholder="págs."
            aria-label="Páginas de tu edición" @change="saveTotal" @keydown.enter.prevent="$event.target.blur()"
          />
        </label>
      </div>
    </div>

    <input
      v-model.number="progress" type="range" min="0" max="100" step="1" aria-label="Progreso de lectura"
      @change="saveSlider"
    />

    <div class="quick">
      <button type="button" @click="bump(10)">+10 págs.</button>
      <button type="button" @click="bump(25)">+25</button>
      <button type="button" @click="bump(50)">+50</button>
      <button v-if="book.status !== 'leido'" type="button" class="done" @click="emit('save', { status: 'leido' })">Lo terminé</button>
    </div>

    <p v-if="paceText" class="pace">{{ paceText }}</p>

    <div v-if="hasHistory" class="history" :aria-label="'Lectura de los últimos 14 días'">
      <div
        v-for="d in days" :key="d.iso" class="day" :class="{ today: d === days[13] }"
        :title="d.label ? `${relativeDay(d.iso)}: ${d.label}` : relativeDay(d.iso)"
      >
        <span :style="{ height: `${Math.max(d.gained || d.amount ? 12 : 0, ((usePages ? d.amount || 0 : d.gained) / maxAmount) * 100)}%` }" />
      </div>
    </div>
    <p v-if="hasHistory" class="history-legend"><span>Hace 2 semanas</span><span>Hoy</span></p>
  </div>
</template>

<style scoped>
.reading { display: grid; gap: .55rem; }
.top { display: flex; align-items: center; gap: .9rem; }
.pct { font-size: 1.9rem; line-height: 1; color: #2f6f6a; font-variant-numeric: tabular-nums; min-width: 3.6ch; }
.pct small { font-size: .9rem; margin-left: .1rem; }
.page-line { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; color: #4a443d; font-size: .92rem; }
.page-line label { display: inline-flex; align-items: center; gap: .35rem; }
.page-line input { width: 4.6rem; padding: .3rem .4rem; border: 1px solid #d6d0c6; border-radius: 6px; font: inherit; font-variant-numeric: tabular-nums; }
.total { border: 0; background: none; padding: 0; font: inherit; color: inherit; border-bottom: 1px dashed #b9b1a4; cursor: pointer; }
input[type=range] { width: 100%; accent-color: #2f6f6a; margin: 0; }
.quick { display: flex; flex-wrap: wrap; gap: .35rem; }
.quick button { border: 1px solid #d6d0c6; background: #fff; border-radius: 999px; padding: .25rem .65rem; font-size: .82rem; cursor: pointer; }
.quick button:hover { border-color: #2f6f6a; color: #2f6f6a; }
.quick .done { margin-left: auto; border-color: #2f6f6a; color: #2f6f6a; }
.pace { margin: 0; font-size: .85rem; color: #4a443d; background: #f4f1ea; border-radius: 8px; padding: .45rem .6rem; }
.history { display: grid; grid-template-columns: repeat(14, 1fr); gap: 3px; height: 34px; align-items: end; }
.day { height: 100%; display: flex; align-items: flex-end; border-bottom: 1px solid #e6e0d5; }
.day span { width: 100%; background: #8fb8b2; border-radius: 2px 2px 0 0; }
.day.today span { background: #2f6f6a; }
.history-legend { display: flex; justify-content: space-between; margin: -.3rem 0 0; font-size: .72rem; color: #8a837a; }
</style>
