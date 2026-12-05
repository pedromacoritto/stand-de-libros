<script setup>
import { computed, ref } from 'vue'
import { Head, Link, router, useForm } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'

const props = defineProps({ stats: { type: Object, required: true } })

const statusLabels = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leídos', abandonado: 'Abandonados' }
const maxMonth = computed(() => Math.max(1, ...props.stats.by_month.map((m) => m.count)))
const goal = computed(() => props.stats.goal)
const goalPct = computed(() => goal.value ? Math.min(100, Math.round(goal.value.done / goal.value.target * 100)) : 0)
const expectedPct = computed(() => goal.value ? Math.min(100, Math.round(goal.value.expected / goal.value.target * 100)) : 0)

const editingGoal = ref(false)
const form = useForm({ year: props.stats.year, target: props.stats.goal?.target || 12 })
const saveGoal = () => form.post('/reading_goals', { onSuccess: () => { editingGoal.value = false } })
const removeGoal = () => router.delete(`/reading_goals/${goal.value.id}`)

const fmt = (n) => new Intl.NumberFormat('es').format(n)
</script>

<template>
  <Head title="Estadísticas" />
  <AppLayout>
    <div class="stats">
      <header class="head">
        <h1>Tu año de lectura</h1>
        <nav class="years" aria-label="Año">
          <Link v-for="y in stats.years" :key="y" :href="`/stats?year=${y}`" :class="{ active: y === stats.year }">{{ y }}</Link>
        </nav>
      </header>

      <section class="card goal">
        <div class="goal-head">
          <h2>Reto {{ stats.year }}</h2>
          <button v-if="goal && !editingGoal" type="button" class="link" @click="editingGoal = true">Cambiar</button>
        </div>
        <template v-if="goal && !editingGoal">
          <p class="big">{{ goal.done }} <span>de {{ goal.target }} libros</span></p>
          <div class="bar" role="progressbar" :aria-valuenow="goal.done" :aria-valuemax="goal.target">
            <div class="fill" :style="{ width: goalPct + '%' }" />
            <div v-if="expectedPct > 0 && expectedPct < 100" class="pace" :style="{ left: expectedPct + '%' }" title="Ritmo para cumplir el reto" />
          </div>
          <p v-if="goal.done >= goal.target" class="pace-text good">¡Reto cumplido!</p>
          <p v-else-if="goal.ahead > 0" class="pace-text good">Vas {{ goal.ahead }} {{ goal.ahead === 1 ? 'libro' : 'libros' }} por delante del ritmo.</p>
          <p v-else-if="goal.ahead < 0" class="pace-text warn">Vas {{ -goal.ahead }} {{ goal.ahead === -1 ? 'libro' : 'libros' }} por detrás del ritmo.</p>
          <p v-else class="pace-text">Vas justo al ritmo.</p>
        </template>
        <form v-else class="goal-form" @submit.prevent="saveGoal">
          <label>¿Cuántos libros quieres leer en {{ stats.year }}?
            <input v-model.number="form.target" type="number" min="1" max="1000" required />
          </label>
          <button type="submit" :disabled="form.processing">Guardar reto</button>
          <button v-if="goal" type="button" class="link" @click="editingGoal = false">Cancelar</button>
          <button v-if="goal" type="button" class="link danger" @click="removeGoal">Quitar reto</button>
          <p v-if="form.errors.target" class="error">El número {{ form.errors.target }}</p>
        </form>
      </section>

      <section class="numbers">
        <div class="card"><p class="big">{{ stats.read_count }}</p><p>libros leídos</p></div>
        <div class="card"><p class="big">{{ fmt(stats.pages_read) }}</p><p>páginas</p></div>
        <div class="card"><p class="big">{{ stats.average_rating ?? '—' }}</p><p>valoración media</p></div>
        <div class="card"><p class="big">{{ stats.favorites }}</p><p>favoritos</p></div>
      </section>

      <section class="card">
        <h2>Libros leídos por mes</h2>
        <div class="months">
          <div v-for="m in stats.by_month" :key="m.month" class="month">
            <span class="count">{{ m.count || '' }}</span>
            <div class="col" :style="{ height: (m.count / maxMonth * 100) + '%' }" />
            <span class="label">{{ m.month }}</span>
          </div>
        </div>
      </section>

      <div class="grid">
        <section class="card">
          <h2>Tu estantería</h2>
          <ul class="list">
            <li v-for="s in stats.by_status" :key="s.status"><span>{{ statusLabels[s.status] }}</span><strong>{{ s.count }}</strong></li>
          </ul>
        </section>
        <section class="card">
          <h2>Autores más leídos</h2>
          <ul v-if="stats.top_authors.length" class="list">
            <li v-for="a in stats.top_authors" :key="a.name"><span>{{ a.name }}</span><strong>{{ a.count }}</strong></li>
          </ul>
          <p v-else class="muted">Aún no hay libros leídos este año.</p>
          <p v-if="stats.longest" class="muted">El más largo: <em>{{ stats.longest.title }}</em> ({{ fmt(stats.longest.pages) }} páginas).</p>
        </section>
        <section class="card">
          <h2>Leyendo ahora</h2>
          <ul v-if="stats.reading_now.length" class="list">
            <li v-for="b in stats.reading_now" :key="b.id"><span>{{ b.title }}</span><strong>{{ b.progress }}%</strong></li>
          </ul>
          <p v-else class="muted">Nada en curso.</p>
        </section>
      </div>
    </div>
  </AppLayout>
</template>

<style scoped>
.stats { max-width: 980px; margin: 0 auto; padding: 1.5rem 1rem 3rem; display: grid; gap: 1rem; }
.head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem; }
h1 { margin: 0; font-size: 1.5rem; }
h2 { margin: 0 0 .8rem; font-size: 1rem; }
.years { display: flex; gap: .3rem; }
.years a { text-decoration: none; padding: .3rem .7rem; border-radius: 999px; font-size: .9rem; background: #fff; }
.years a.active { background: #2f6f6a; color: #fff; }
.card { background: #fff; border-radius: 12px; padding: 1.1rem 1.2rem; box-shadow: 0 2px 10px rgba(0,0,0,.05); }
.big { margin: 0; font-size: 2rem; font-weight: 700; line-height: 1.1; }
.big span { font-size: 1rem; font-weight: 400; color: #6b665e; }
.numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 1rem; }
.numbers p:not(.big) { margin: .2rem 0 0; color: #6b665e; font-size: .9rem; }
.goal-head { display: flex; justify-content: space-between; align-items: baseline; }
.bar { position: relative; height: 14px; border-radius: 999px; background: #ece7df; margin: .7rem 0 .5rem; }
.fill { height: 100%; border-radius: 999px; background: #2f6f6a; transition: width .4s ease; }
.pace { position: absolute; top: -4px; width: 2px; height: 22px; background: #1f1d1a; }
.pace-text { margin: 0; font-size: .9rem; }
.good { color: #1d5b3d; }
.warn { color: #8a5a12; }
.goal-form { display: flex; flex-wrap: wrap; gap: .6rem; align-items: flex-end; }
.goal-form label { display: grid; gap: .3rem; font-size: .9rem; }
.goal-form input { width: 110px; padding: .5rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit; }
.goal-form button[type=submit] { border: 0; border-radius: 8px; padding: .55rem .9rem; background: #2f6f6a; color: #fff; cursor: pointer; }
.link { border: 0; background: none; color: #6b665e; text-decoration: underline; cursor: pointer; font: inherit; font-size: .85rem; }
.link.danger { color: #8a2a1c; }
.error { width: 100%; margin: 0; color: #8a2a1c; font-size: .85rem; }
.months { display: grid; grid-template-columns: repeat(12, 1fr); gap: .4rem; height: 180px; align-items: end; }
.month { display: grid; grid-template-rows: auto 1fr auto; height: 100%; align-items: end; text-align: center; }
.col { background: #c8a57a; border-radius: 4px 4px 0 0; min-height: 2px; }
.count { font-size: .8rem; color: #6b665e; }
.label { font-size: .75rem; color: #6b665e; padding-top: .3rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; }
.list li { display: flex; justify-content: space-between; gap: 1rem; font-size: .92rem; }
.list span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.muted { color: #6b665e; font-size: .88rem; margin: .6rem 0 0; }
</style>
