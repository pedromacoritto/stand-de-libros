<script setup>
import { ref, computed, watch } from 'vue'
import { Link, router } from '@inertiajs/vue3'

const props = defineProps({
  rooms: { type: Array, required: true },
  room: { type: Object, required: true },
  decor: { type: Array, default: () => [] },
  is3d: { type: Boolean, default: false },
})
const emit = defineEmits(['decor'])

const decorOptions = [
  { value: 'ventana', label: 'Ventana' },
  { value: 'cuadro', label: 'Cuadro' },
  { value: 'lampara', label: 'Lámpara de pie' },
  { value: 'planta', label: 'Planta' },
  { value: 'alfombra', label: 'Alfombra' },
  { value: 'sillon', label: 'Sillón de lectura', only3d: true },
  { value: 'mesita', label: 'Mesita con lámpara', only3d: true },
  { value: 'jarron', label: 'Jarrón con flores', only3d: true },
]
const visibleDecor = computed(() => decorOptions.filter((d) => props.is3d || !d.only3d))
function toggleDecor(value) {
  const next = props.decor.includes(value) ? props.decor.filter((d) => d !== value) : [...props.decor, value]
  emit('decor', next)
}

const open = ref(false)
const creating = ref(false)
const newName = ref('')
const name = ref(props.room.name)
const copied = ref(false)
const confirmDelete = ref(false)
watch(() => props.room, (r) => { name.value = r.name; confirmDelete.value = false })

const shareUrl = computed(() => `${window.location.origin}/s/${props.room.share_token}`)
const opts = { preserveScroll: true, preserveState: true }

function createRoom() {
  router.post('/rooms', { name: newName.value }, { onSuccess: () => { creating.value = false; newName.value = '' } })
}
const rename = () => { if (name.value.trim() && name.value !== props.room.name) router.patch(`/rooms/${props.room.id}`, { name: name.value }, opts) }
const togglePublic = () => router.patch(`/rooms/${props.room.id}`, { public: !props.room.public }, opts)
const destroy = () => router.delete(`/rooms/${props.room.id}`)

async function copy() {
  await navigator.clipboard.writeText(shareUrl.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 1500)
}

function importGoodreads(event) {
  const file = event.target.files?.[0]
  if (!file) return
  router.post('/imports', { file }, { forceFormData: true, preserveScroll: true, onFinish: () => { event.target.value = '' } })
}
</script>

<template>
  <div class="wallbar">
    <nav class="tabs" aria-label="Tus paredes">
      <Link
        v-for="r in rooms" :key="r.id" :href="`/?room_id=${r.id}`" class="tab"
        :class="{ active: r.id === room.id }" preserve-scroll
      >{{ r.name }}</Link>
      <form v-if="creating" class="new" @submit.prevent="createRoom">
        <input v-model="newName" maxlength="40" placeholder="Nombre de la pared" autofocus />
        <button type="submit">Crear</button>
      </form>
      <button v-else type="button" class="tab add" title="Nueva pared" @click="creating = true">+</button>
    </nav>
    <button type="button" class="menu-toggle" :aria-expanded="open" @click="open = !open">Opciones</button>

    <div v-if="open" class="menu">
      <label>Nombre
        <input v-model="name" maxlength="40" @blur="rename" @keydown.enter="rename" />
      </label>

      <fieldset class="decor-options">
        <legend>Decoración</legend>
        <label v-for="d in visibleDecor" :key="d.value" class="check">
          <input type="checkbox" :checked="decor.includes(d.value)" @change="toggleDecor(d.value)" />
          {{ d.label }}
        </label>
      </fieldset>

      <div class="share">
        <label class="switch">
          <input type="checkbox" :checked="room.public" @change="togglePublic" />
          Compartir con un enlace público (solo lectura)
        </label>
        <div v-if="room.public" class="share-link">
          <input :value="shareUrl" readonly @focus="$event.target.select()" />
          <button type="button" @click="copy">{{ copied ? 'Copiado' : 'Copiar' }}</button>
        </div>
      </div>

      <label class="upload">
        Importar desde Goodreads (CSV)
        <input type="file" accept=".csv,text/csv" @change="importGoodreads" />
      </label>
      <p class="hint">En Goodreads: My Books › Import and export › Export Library. Los libros llegan a la pila del suelo.</p>

      <div v-if="rooms.length > 1" class="danger-zone">
        <button v-if="!confirmDelete" type="button" class="danger" @click="confirmDelete = true">Borrar esta pared</button>
        <template v-else>
          <span>Sus libros irán a la pila. ¿Seguro?</span>
          <button type="button" class="danger" @click="destroy">Sí, borrar</button>
          <button type="button" @click="confirmDelete = false">No</button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wallbar { position: absolute; top: 1rem; left: 1rem; z-index: 3; display: flex; gap: .5rem; align-items: flex-start; flex-wrap: wrap; max-width: calc(100% - 300px); }
.tabs { display: flex; gap: .25rem; background: rgba(255,255,255,.85); padding: .3rem; border-radius: 999px; flex-wrap: wrap; }
.tab { border: 0; background: transparent; padding: .35rem .8rem; border-radius: 999px; font-size: .85rem; text-decoration: none; cursor: pointer; color: inherit; }
.tab.active { background: var(--accent); color: #fff; }
.tab.add { font-weight: 700; }
.new { display: flex; gap: .25rem; }
.new input { border: 1px solid #d6d0c6; border-radius: 999px; padding: .25rem .6rem; font: inherit; font-size: .85rem; width: 150px; }
.new button, .menu-toggle { border: 0; border-radius: 999px; padding: .35rem .8rem; background: rgba(255,255,255,.85); cursor: pointer; font-size: .85rem; }
.menu {
  position: absolute; top: 3rem; left: 0; width: 330px; display: grid; gap: .9rem;
  background: #fff; padding: 1rem; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.2); font-size: .9rem;
}
.menu label { display: grid; gap: .3rem; }
.menu input:not([type=checkbox]):not([type=file]) { padding: .45rem .6rem; border: 1px solid #d6d0c6; border-radius: 6px; font: inherit; }
.switch { display: flex !important; grid-auto-flow: column; align-items: center; gap: .5rem !important; }
.decor-options { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .35rem .9rem; }
.decor-options legend { padding: 0; margin-bottom: .35rem; }
.check { display: flex !important; align-items: center; gap: .35rem !important; }
.share-link { display: flex; gap: .4rem; margin-top: .4rem; }
.share-link input { flex: 1; min-width: 0; font-size: .8rem !important; }
.share-link button, .danger-zone button { border: 1px solid #d6d0c6; background: #fff; border-radius: 6px; padding: .35rem .7rem; cursor: pointer; }
.upload { position: relative; overflow: hidden; border: 1px solid #2f6f6a; color: #2f6f6a; border-radius: 6px; padding: .45rem .7rem; cursor: pointer; justify-self: start; }
.upload input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.hint { margin: -.5rem 0 0; font-size: .78rem; color: #6b665e; }
.danger-zone { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; border-top: 1px solid #eee; padding-top: .8rem; }
.danger { border-color: #e2b4ab !important; color: #8a2a1c; }
</style>
