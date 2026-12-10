<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { Link, usePage } from '@inertiajs/vue3'
import LevelBadge from './progress/LevelBadge.vue'
import Celebration from './progress/Celebration.vue'

const page = usePage()
const user = computed(() => page.props.current_user)
const flash = computed(() => page.props.flash || {})

// Avisos flotantes: no empujan la escena hacia abajo y se van solos (los errores duran más)
const toast = ref(null)
let timer = null
watch(flash, (f) => {
  clearTimeout(timer)
  const kind = f.alert ? 'alert' : f.notice ? 'notice' : null
  toast.value = kind ? { kind, text: f[kind], key: (toast.value?.key || 0) + 1 } : null
  if (kind) timer = setTimeout(() => { toast.value = null }, kind === 'alert' ? 9000 : 5000)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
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

    <div class="flash-zone" :role="toast?.kind === 'alert' ? 'alert' : 'status'" aria-live="polite">
      <Transition name="flash">
        <p v-if="toast" :key="toast.key" class="flash" :class="`flash-${toast.kind}`">
          <span>{{ toast.text }}</span>
          <button type="button" aria-label="Cerrar aviso" @click="toast = null">×</button>
        </p>
      </Transition>
    </div>

    <main>
      <slot />
    </main>
    <Celebration :celebration="flash.celebration" />
  </div>
</template>

<style scoped>
.topbar {
  display: flex; align-items: center; justify-content: space-between; gap: .75rem;
  height: var(--topbar-h); padding: 0 1.25rem; background: #fff; border-bottom: 1px solid #e5e0d8;
  white-space: nowrap;
}
.brand { font-weight: 700; text-decoration: none; }
.topbar-nav { display: flex; gap: 1rem; align-items: center; min-width: 0; }
.nav-link { text-decoration: none; font-size: .9rem; padding: .25rem .1rem; border-bottom: 2px solid transparent; }
.nav-link:focus-visible, .brand:focus-visible, .link-button:focus-visible { outline: 2px solid #2f6f6a; outline-offset: 3px; border-radius: 2px; }
.nav-link.current { border-color: #2f6f6a; }
.muted { color: #6b665e; font-size: 0.9rem; }
.link-button { background: none; border: 0; cursor: pointer; font: inherit; text-decoration: underline; }
/* En el móvil la insignia de nivel ya lleva a «Mi progreso» */
@media (max-width: 700px) {
  .topbar { padding: 0 .9rem; }
  .topbar-nav { gap: .7rem; }
  .topbar-nav .muted, .nav-progress { display: none; }
}
@media (max-width: 420px) {
  .brand { font-size: .9rem; }
  .nav-link, .link-button { font-size: .82rem; }
  .topbar-nav { gap: .55rem; }
}
.flash-zone {
  position: fixed; z-index: 70; top: calc(var(--topbar-h) + .6rem); left: 50%; transform: translateX(-50%);
  width: max-content; max-width: calc(100vw - 2rem); pointer-events: none;
}
.flash {
  display: flex; align-items: center; gap: .75rem; margin: 0; padding: .55rem .6rem .55rem 1rem;
  border-radius: 10px; font-size: .92rem; box-shadow: 0 6px 24px rgba(0,0,0,.16); pointer-events: auto;
}
.flash button { border: 0; background: none; font-size: 1.15rem; line-height: 1; cursor: pointer; color: inherit; opacity: .6; padding: .1rem .3rem; }
.flash button:hover { opacity: 1; }
.flash-notice { background: #e3f1ea; color: #1d5b3d; }
.flash-alert { background: #fbe7e4; color: #8a2a1c; }
.flash-enter-active, .flash-leave-active { transition: opacity .25s, transform .25s; }
.flash-enter-from, .flash-leave-to { opacity: 0; transform: translateY(-8px); }
@media (prefers-reduced-motion: reduce) { .flash-enter-active, .flash-leave-active { transition: none; } }
</style>
