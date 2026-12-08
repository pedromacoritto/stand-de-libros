<script setup>
import { computed } from 'vue'
import { Link, usePage } from '@inertiajs/vue3'
import LevelBadge from './progress/LevelBadge.vue'
import Celebration from './progress/Celebration.vue'

const page = usePage()
const user = computed(() => page.props.current_user)
const flash = computed(() => page.props.flash || {})
</script>

<template>
  <div class="app">
    <header class="topbar">
      <Link href="/" class="brand">Stand de libros</Link>
      <nav v-if="user" class="topbar-nav">
        <Link href="/" class="nav-link" :class="{ current: page.component.startsWith('home') }">Mi pared</Link>
        <Link href="/stats" class="nav-link" :class="{ current: page.component.startsWith('stats') }">Estadísticas</Link>
        <Link href="/progreso" class="nav-link nav-progress" :class="{ current: page.component.startsWith('progress') }">Mi progreso</Link>
        <LevelBadge v-if="page.props.progress" :progress="page.props.progress" />
        <span class="muted">{{ user.email_address }}</span>
        <Link href="/session" method="delete" as="button" class="link-button">Salir</Link>
      </nav>
    </header>

    <p v-if="flash.notice" class="flash flash-notice">{{ flash.notice }}</p>
    <p v-if="flash.alert" class="flash flash-alert">{{ flash.alert }}</p>

    <main>
      <slot />
    </main>
    <Celebration :celebration="flash.celebration" />
  </div>
</template>

<style scoped>
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.75rem 1.25rem; background: #fff; border-bottom: 1px solid #e5e0d8;
}
.brand { font-weight: 700; text-decoration: none; }
.topbar-nav { display: flex; gap: 1rem; align-items: center; }
.nav-link { text-decoration: none; font-size: .9rem; padding: .25rem .1rem; border-bottom: 2px solid transparent; }
.nav-link.current { border-color: #2f6f6a; }
.muted { color: #6b665e; font-size: 0.9rem; }
.link-button { background: none; border: 0; cursor: pointer; font: inherit; text-decoration: underline; }
/* En el móvil la insignia de nivel ya lleva a «Mi progreso» */
@media (max-width: 700px) {
  .topbar-nav { gap: .6rem; }
  .topbar-nav .muted, .nav-progress { display: none; }
}
.flash { margin: 0; padding: 0.6rem 1.25rem; font-size: 0.95rem; }
.flash-notice { background: #e3f1ea; color: #1d5b3d; }
.flash-alert { background: #fbe7e4; color: #8a2a1c; }
</style>
