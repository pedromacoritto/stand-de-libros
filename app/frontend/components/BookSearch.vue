<script setup>
import { ref, watch, onMounted } from 'vue'
import { router } from '@inertiajs/vue3'

const props = defineProps({ shelf: { type: Object, required: true } })
const emit = defineEmits(['close'])

const query = ref('')
const results = ref([])
const loading = ref(false)
const error = ref('')
const placing = ref(null)
const input = ref(null)
let timer = null
let controller = null

onMounted(() => input.value?.focus())

watch(query, (q) => {
  clearTimeout(timer)
  if (q.trim().length < 2) { results.value = []; return }
  timer = setTimeout(() => search(q.trim()), 400)
})

async function search(q) {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  error.value = ''
  try {
    const res = await fetch(`/books/search?q=${encodeURIComponent(q)}`, {
      headers: { Accept: 'application/json' }, signal: controller.signal,
    })
    if (!res.ok) throw new Error(res.status === 429 ? 'Demasiadas búsquedas, espera un momento.' : 'La búsqueda falló.')
    results.value = (await res.json()).results
    if (!results.value.length) error.value = 'Sin resultados. Prueba con el ISBN o con otro título.'
  } catch (e) {
    if (e.name !== 'AbortError') error.value = e.message
  } finally {
    loading.value = false
  }
}

function place(result) {
  placing.value = result.external_id
  router.post('/user_books', {
    source: result.source, external_id: result.external_id, shelf_id: props.shelf.id,
  }, {
    preserveScroll: true,
    onSuccess: () => emit('close'),
    onFinish: () => { placing.value = null },
  })
}
</script>

<template>
  <div class="backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <aside class="drawer" role="dialog" aria-label="Añadir libro">
      <header>
        <h2>Añadir un libro</h2>
        <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">×</button>
      </header>
      <input ref="input" v-model="query" type="search" placeholder="Título, autor o ISBN" />
      <p v-if="loading" class="status">Buscando…</p>
      <p v-else-if="error" class="status">{{ error }}</p>
      <ul class="results">
        <li v-for="r in results" :key="r.source + r.external_id">
          <img v-if="r.cover_url" :src="r.cover_url" alt="" loading="lazy" />
          <div v-else class="no-cover" />
          <div class="meta">
            <strong>{{ r.title }}</strong>
            <span>{{ (r.authors || []).join(', ') }}</span>
            <small v-if="r.pages">{{ r.pages }} páginas</small>
          </div>
          <button type="button" :disabled="placing !== null" @click="place(r)">
            {{ placing === r.external_id ? 'Colocando…' : 'Colocar' }}
          </button>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.35); z-index: 10; }
.drawer {
  position: absolute; top: 0; right: 0; bottom: 0; width: min(420px, 100vw);
  background: #fff; padding: 1.25rem; display: flex; flex-direction: column; gap: .75rem;
  box-shadow: -8px 0 30px rgba(0,0,0,.2);
}
header { display: flex; justify-content: space-between; align-items: center; }
h2 { margin: 0; font-size: 1.2rem; }
.close { border: 0; background: none; font-size: 1.6rem; cursor: pointer; }
input { padding: .7rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit; }
.status { margin: 0; color: #6b665e; font-size: .9rem; }
.results { list-style: none; margin: 0; padding: 0; overflow-y: auto; display: grid; gap: .6rem; }
.results li { display: grid; grid-template-columns: 48px 1fr auto; gap: .7rem; align-items: center; }
.results img, .no-cover { width: 48px; height: 70px; object-fit: cover; border-radius: 3px; background: #e9e4dc; }
.meta { display: grid; gap: 2px; font-size: .85rem; min-width: 0; }
.meta strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta span, .meta small { color: #6b665e; }
.results button {
  border: 0; border-radius: 6px; padding: .45rem .7rem; background: #2f6f6a; color: #fff; cursor: pointer;
}
.results button:disabled { opacity: .6; }
</style>
