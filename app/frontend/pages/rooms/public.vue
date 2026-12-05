<script setup>
import { ref } from 'vue'
import { Head, Link } from '@inertiajs/vue3'
import Bookcase from '../../components/Bookcase.vue'

defineProps({ room: { type: Object, required: true } })

const statusLabels = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leído', abandonado: 'Abandonado' }
const selected = ref(null)
</script>

<template>
  <Head :title="room.name" />
  <section class="room" :data-style="room.style">
    <header class="public-head">
      <h1>{{ room.name }}</h1>
      <Link href="/registration/new" class="cta">Crea tu propia estantería</Link>
    </header>

    <div class="wall">
      <Bookcase v-for="bookcase in room.bookcases" :key="bookcase.id" :bookcase="bookcase" readonly @select="selected = $event" />
    </div>
    <div class="floor" />

    <div v-if="selected" class="book-card" role="dialog" :aria-label="selected.title">
      <img v-if="selected.cover_url" :src="selected.cover_url" alt="" />
      <div>
        <strong>{{ selected.title }}</strong>
        <p>{{ (selected.authors || []).join(', ') }}</p>
        <p class="meta">
          {{ statusLabels[selected.status] }}<span v-if="selected.rating"> · {{ '★'.repeat(selected.rating) }}</span><span v-if="selected.favorite"> · Favorito</span>
        </p>
        <button type="button" @click="selected = null">Cerrar</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.room { position: relative; min-height: 100vh; display: flex; flex-direction: column; background: var(--wall-pattern), var(--wall); }
.public-head { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.5rem; }
.public-head h1 { margin: 0; font-size: 1.2rem; background: rgba(255,255,255,.85); padding: .3rem .8rem; border-radius: 999px; }
.cta { background: var(--accent); color: #fff; text-decoration: none; padding: .45rem .9rem; border-radius: 999px; font-size: .9rem; }
.wall { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; padding-top: 1rem; }
.floor { height: 60px; background: var(--floor); }
.book-card {
  position: fixed; left: 1rem; bottom: 80px; display: flex; gap: 1rem; max-width: 380px; padding: 1rem;
  border-radius: 10px; background: #fff; box-shadow: 0 10px 30px rgba(0,0,0,.25);
}
.book-card img { width: 70px; height: 105px; object-fit: cover; border-radius: 3px; }
.book-card p { margin: .3rem 0; color: #6b665e; font-size: .9rem; }
.book-card .meta { color: #1f1d1a; }
.book-card button { margin-top: .4rem; border: 1px solid #d6d0c6; background: #fff; border-radius: 6px; padding: .35rem .7rem; cursor: pointer; }
</style>
