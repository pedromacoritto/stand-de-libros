<script setup>
// Nivel y barra de experiencia en la barra de arriba; lleva a «Mi progreso»
import { computed } from 'vue'
import { Link } from '@inertiajs/vue3'

const props = defineProps({ progress: { type: Object, required: true } })
const free = computed(() => props.progress.mode === 'libre')
const pct = computed(() => {
  const { xp, level_xp: from, next_xp: to } = props.progress
  return Math.round(Math.min(1, Math.max(0, (xp - from) / Math.max(1, to - from))) * 100)
})
</script>

<template>
  <Link
    href="/progreso" class="level-badge"
    :title="free ? 'Modo libre: todo desbloqueado' : `${progress.xp} XP · siguiente: ${progress.next_title} (${progress.next_xp} XP)`"
  >
    <span class="lv">{{ free ? 'Libre' : `Nivel ${progress.level}` }}</span>
    <span v-if="!free" class="bar" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" aria-label="Experiencia hasta el siguiente nivel">
      <span :style="{ width: `${pct}%` }" />
    </span>
  </Link>
</template>

<style scoped>
.level-badge {
  display: inline-flex; align-items: center; gap: .5rem; text-decoration: none; color: inherit;
  padding: .25rem .65rem; border-radius: 999px; background: #f3efe8; font-size: .8rem; font-weight: 600;
}
.level-badge:hover { background: #ebe4d8; }
.bar { width: 70px; height: 6px; border-radius: 999px; background: #ddd5c8; overflow: hidden; }
.bar span { display: block; height: 100%; background: linear-gradient(90deg, #c9973a, #e6bf5c); border-radius: inherit; }
</style>
