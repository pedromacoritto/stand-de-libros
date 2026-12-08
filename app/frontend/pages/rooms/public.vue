<script setup>
import { ref, computed, defineAsyncComponent } from 'vue'
import { Head, Link } from '@inertiajs/vue3'
import WallCases from '../../components/wall/WallCases.vue'
import RoomScene from '../../components/RoomScene.vue'
import RoomScene3D from '../../components/real/RoomScene3D.vue'
import BookPeek from '../../components/peek/BookPeek.vue'
import { webglAvailable } from '../../components/three/webgl.js'

const Room3D = defineAsyncComponent(() => import('../../components/three/Room3D.vue'))

const props = defineProps({ room: { type: Object, required: true } })
// Se ve con la versión que eligió el dueño de la pared
const realistic = computed(() => props.room.scene_version !== 'ilustrada')
const noWebgl = ref(props.room.scene_version === '3d' && typeof document !== 'undefined' && !webglAvailable())
const is3d = computed(() => props.room.scene_version === '3d' && !noWebgl.value)
const emptyPile = { books: [] }
const favorites = computed(() => props.room.bookcases.flatMap((bc) => bc.shelves.flatMap((s) => s.books)).filter((b) => b.favorite).slice(0, 6))

const statusLabels = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leído', abandonado: 'Abandonado' }
const selected = ref(null)
</script>

<template>
  <Head :title="room.name" />
  <component
    :is="is3d ? Room3D : realistic ? RoomScene3D : RoomScene" :style-name="room.style" :decor="room.decor || []" full-height
    v-bind="is3d ? { room, pile: emptyPile, readonly: true, selectedId: selected?.id ?? null, favorites } : {}"
    v-on="is3d ? { select: (b) => (selected = b), unsupported: () => (noWebgl = true) } : {}"
  >
    <template #overlay>
      <header class="public-head">
        <h1>{{ room.name }}</h1>
        <Link href="/registration/new" class="cta">Crea tu propia estantería</Link>
      </header>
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
    </template>
    <WallCases
      v-if="!is3d" :bookcases="room.bookcases" :realistic="realistic" :decor="room.decor || []" :favorites="favorites"
      readonly :reserve="realistic ? 220 : 160" @select="selected = $event"
    />

  </component>
  <BookPeek v-if="!is3d" readonly />
</template>

<style scoped>
.public-head { position: absolute; top: 0; left: 0; right: 0; z-index: 3; display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.5rem; }
.public-head h1 { margin: 0; font-size: 1.2rem; background: rgba(255,255,255,.85); padding: .3rem .8rem; border-radius: 999px; }
.cta { background: var(--accent); color: #fff; text-decoration: none; padding: .45rem .9rem; border-radius: 999px; font-size: .9rem; }
.book-card {
  z-index: 4; position: fixed; left: 1rem; bottom: 80px; display: flex; gap: 1rem; max-width: 380px; padding: 1rem;
  border-radius: 10px; background: #fff; box-shadow: 0 10px 30px rgba(0,0,0,.25);
}
.book-card img { width: 70px; height: 105px; object-fit: cover; border-radius: 3px; }
.book-card p { margin: .3rem 0; color: #6b665e; font-size: .9rem; }
.book-card .meta { color: #1f1d1a; }
.book-card button { margin-top: .4rem; border: 1px solid #d6d0c6; background: #fff; border-radius: 6px; padding: .35rem .7rem; cursor: pointer; }
</style>
