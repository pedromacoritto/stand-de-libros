<script setup>
import { computed } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'

const props = defineProps({ progress: { type: Object, required: true } })

const free = computed(() => props.progress.mode === 'libre')
const pct = computed(() => {
  const { xp, level_xp: from, next_xp: to } = props.progress
  return Math.round(Math.min(1, Math.max(0, (xp - from) / Math.max(1, to - from))) * 100)
})
const groups = computed(() => {
  const out = {}
  for (const a of props.progress.achievements) (out[a.group] ||= []).push(a)
  return out
})
const unlockedCount = computed(() => props.progress.achievements.filter((a) => a.unlocked_at).length)
const fmt = (n) => new Intl.NumberFormat('es').format(n)
const date = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })

function setMode(mode) {
  if (mode === props.progress.mode) return
  router.patch('/preferences', { progression: mode }, { preserveScroll: true })
}
</script>

<template>
  <Head title="Mi progreso" />
  <AppLayout>
    <div class="progress">
      <header class="head">
        <h1>Mi progreso</h1>
        <div class="mode" role="radiogroup" aria-label="Modo de juego">
          <button type="button" role="radio" :aria-checked="!free" :class="{ active: !free }" @click="setMode('niveles')">Niveles</button>
          <button type="button" role="radio" :aria-checked="free" :class="{ active: free }" @click="setMode('libre')">Modo libre</button>
        </div>
      </header>
      <p class="mode-text">
        <template v-if="free">Todo está desbloqueado y tú decides cuántos muebles tiene cada pared. Los logros se siguen contando.</template>
        <template v-else>Empiezas con una balda y la habitación crece a medida que lees: más baldas, módulos, paredes, la vitrina, la escalera y el altillo. Nunca te impedimos guardar un libro: lo que no cabe va a la pila del suelo.</template>
      </p>

      <section class="card hero">
        <div class="level-ring" :style="{ '--p': free ? 100 : pct }">
          <span>{{ progress.level }}</span>
          <small>nivel</small>
        </div>
        <div class="hero-text">
          <p class="big">{{ fmt(progress.xp) }} <span>XP</span></p>
          <template v-if="!free">
            <div class="bar" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100"><div class="fill" :style="{ width: `${pct}%` }" /></div>
            <p class="muted">Faltan {{ fmt(Math.max(0, progress.next_xp - progress.xp)) }} XP para <strong>{{ progress.next_title }}</strong>.</p>
          </template>
          <p class="muted how">10 XP por libro terminado (+1 cada 100 páginas) · 3 por libro empezado · 1 por día de lectura · y lo que dé cada logro.</p>
        </div>
        <div class="streak">
          <p class="big">{{ progress.streak.current }} <span>{{ progress.streak.current === 1 ? 'día' : 'días' }}</span></p>
          <p class="muted">Racha actual · la mejor: {{ progress.streak.best }}</p>
        </div>
      </section>

      <section v-if="!free" class="card">
        <h2>Tu habitación, nivel a nivel</h2>
        <ol class="path">
          <li v-for="l in progress.levels" :key="l.level" :class="{ reached: l.reached, current: l.level === progress.level }">
            <span class="dot">{{ l.reached ? '✓' : l.level }}</span>
            <div>
              <strong>{{ l.title }}</strong>
              <p>{{ l.text }}</p>
            </div>
            <span class="xp">{{ l.reached ? `Nivel ${l.level}` : `${fmt(l.xp)} XP` }}</span>
          </li>
        </ol>
      </section>

      <section class="card">
        <div class="ach-head">
          <h2>Logros</h2>
          <span class="muted">{{ unlockedCount }} de {{ progress.achievements.length }}</span>
        </div>
        <div v-for="(list, group) in groups" :key="group" class="group">
          <h3>{{ group }}</h3>
          <ul class="achievements">
            <li v-for="a in list" :key="a.key" :class="{ done: a.unlocked_at }">
              <span class="medal" aria-hidden="true">{{ a.unlocked_at ? '★' : '☆' }}</span>
              <div>
                <strong>{{ a.title }}</strong>
                <p>{{ a.text }}</p>
                <p v-if="a.unlocked_at" class="when">{{ date(a.unlocked_at) }} · +{{ a.xp }} XP</p>
                <template v-else>
                  <div class="mini"><div :style="{ width: `${Math.round(a.progress.done / a.progress.goal * 100)}%` }" /></div>
                  <p class="when">{{ fmt(a.progress.done) }} / {{ fmt(a.progress.goal) }} · +{{ a.xp }} XP</p>
                </template>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section v-if="progress.genres.length" class="card">
        <h2>Géneros leídos</h2>
        <ul class="genres">
          <li v-for="g in progress.genres" :key="g.name">{{ g.name }} <span>{{ g.count }}</span></li>
        </ul>
      </section>
    </div>
  </AppLayout>
</template>

<style scoped>
.progress { max-width: 980px; margin: 0 auto; padding: 1.5rem 1rem 3rem; display: grid; gap: 1rem; }
.head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem; }
h1 { margin: 0; font-size: 1.5rem; }
h2 { margin: 0 0 .8rem; font-size: 1rem; }
h3 { margin: .6rem 0 .5rem; font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: #8a847a; }
.mode { display: flex; padding: .25rem; border-radius: 999px; background: #fff; }
.mode button { border: 0; background: none; padding: .35rem .9rem; border-radius: 999px; cursor: pointer; font: inherit; font-size: .9rem; }
.mode button.active { background: #2f6f6a; color: #fff; }
.mode-text { margin: -.4rem 0 0; color: #6b665e; font-size: .92rem; max-width: 70ch; }
.card { background: #fff; border-radius: 12px; padding: 1.1rem 1.2rem; box-shadow: 0 2px 10px rgba(0,0,0,.05); }
.hero { display: grid; grid-template-columns: auto 1fr auto; gap: 1.4rem; align-items: center; }
@media (max-width: 700px) { .hero { grid-template-columns: auto 1fr; } .streak { grid-column: 1 / -1; } }
.level-ring {
  width: 96px; height: 96px; border-radius: 50%; display: grid; place-content: center; text-align: center;
  background: radial-gradient(closest-side, #fff 78%, transparent 80% 100%), conic-gradient(#c9973a calc(var(--p) * 1%), #ece7df 0);
}
.level-ring span { font-size: 2rem; font-weight: 700; line-height: 1; }
.level-ring small { color: #8a847a; font-size: .75rem; }
.big { margin: 0; font-size: 2rem; font-weight: 700; line-height: 1.1; }
.big span { font-size: 1rem; font-weight: 400; color: #6b665e; }
.bar { height: 12px; border-radius: 999px; background: #ece7df; margin: .6rem 0 .4rem; overflow: hidden; }
.fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #c9973a, #e6bf5c); transition: width .4s; }
.muted { color: #6b665e; font-size: .88rem; margin: .2rem 0 0; }
.how { font-size: .78rem; margin-top: .5rem; }
.streak { text-align: right; }
.path { list-style: none; margin: 0; padding: 0; display: grid; gap: .2rem; }
.path li { display: grid; grid-template-columns: 34px 1fr auto; gap: .8rem; align-items: center; padding: .5rem .4rem; border-radius: 8px; color: #8a847a; }
.path li.reached { color: inherit; }
.path li.current { background: #fbf5e8; }
.path strong { font-size: .95rem; }
.path p { margin: .1rem 0 0; font-size: .83rem; color: #6b665e; }
.dot { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: .8rem; font-weight: 700; background: #ece7df; }
.reached .dot { background: #2f6f6a; color: #fff; }
.xp { font-size: .8rem; white-space: nowrap; }
.ach-head { display: flex; justify-content: space-between; align-items: baseline; }
.achievements { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: .6rem; }
.achievements li { display: grid; grid-template-columns: 34px 1fr; gap: .6rem; padding: .6rem; border-radius: 10px; background: #f7f4ef; color: #8a847a; }
.achievements li.done { background: #fbf5e8; color: inherit; }
.achievements strong { font-size: .9rem; }
.achievements p { margin: .1rem 0 0; font-size: .8rem; }
.medal { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: #e6e0d6; color: #fff; font-size: 1rem; }
.done .medal { background: linear-gradient(#f3d27a, #c9973a); }
.when { color: #8a847a; font-size: .74rem !important; }
.mini { height: 5px; border-radius: 999px; background: #e6e0d6; overflow: hidden; margin-top: .35rem; }
.mini div { height: 100%; background: #c8a57a; }
.genres { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .4rem; }
.genres li { padding: .3rem .7rem; border-radius: 999px; background: #f3efe8; font-size: .85rem; }
.genres span { color: #8a847a; margin-left: .25rem; }
</style>
