<script setup>
import { computed } from 'vue'
import { Link, usePage } from '@inertiajs/vue3'

const page = usePage()
const user = computed(() => page.props.current_user)
const flash = computed(() => page.props.flash || {})
</script>

<template>
  <div class="app">
    <header class="topbar">
      <Link href="/" class="brand">Stand de libros</Link>
      <nav v-if="user" class="topbar-nav">
        <span class="muted">{{ user.email_address }}</span>
        <Link href="/session" method="delete" as="button" class="link-button">Salir</Link>
      </nav>
    </header>

    <p v-if="flash.notice" class="flash flash-notice">{{ flash.notice }}</p>
    <p v-if="flash.alert" class="flash flash-alert">{{ flash.alert }}</p>

    <main>
      <slot />
    </main>
  </div>
</template>

<style scoped>
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.75rem 1.25rem; background: #fff; border-bottom: 1px solid #e5e0d8;
}
.brand { font-weight: 700; text-decoration: none; }
.topbar-nav { display: flex; gap: 1rem; align-items: center; }
.muted { color: #6b665e; font-size: 0.9rem; }
.link-button { background: none; border: 0; cursor: pointer; font: inherit; text-decoration: underline; }
.flash { margin: 0; padding: 0.6rem 1.25rem; font-size: 0.95rem; }
.flash-notice { background: #e3f1ea; color: #1d5b3d; }
.flash-alert { background: #fbe7e4; color: #8a2a1c; }
</style>
