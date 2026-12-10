<script setup>
// Apuntes de un libro: notas sueltas y citas subrayadas, ordenadas por página.
import { ref, computed, nextTick } from 'vue'
import { api } from './api.js'

const props = defineProps({
  book: { type: Object, required: true },
  notes: { type: Array, default: () => [] },
})
const emit = defineEmits(['changed'])

const filter = ref('todo')
const shown = computed(() => (filter.value === 'todo' ? props.notes : props.notes.filter((n) => n.kind === filter.value)))
const counts = computed(() => ({
  nota: props.notes.filter((n) => n.kind === 'nota').length,
  cita: props.notes.filter((n) => n.kind === 'cita').length,
}))

// Formulario (nuevo apunte o edición de uno)
const open = ref(false)
const editing = ref(null)
const kind = ref('nota')
const body = ref('')
const page = ref('')
const saving = ref(false)
const errors = ref({})
const textarea = ref(null)

async function start(note = null) {
  editing.value = note?.id || null
  kind.value = note?.kind || 'nota'
  body.value = note?.body || ''
  // Un apunte nuevo se apunta en la página por la que vas
  page.value = note ? (note.page ?? '') : (props.book.current_page || '')
  errors.value = {}
  open.value = true
  await nextTick()
  textarea.value?.focus()
}
function cancel() { open.value = false; editing.value = null }

async function submit() {
  if (!body.value.trim()) { errors.value = { body: 'Escribe algo' }; return }
  saving.value = true
  const payload = { kind: kind.value, body: body.value.trim(), page: page.value === '' ? null : Number(page.value) }
  try {
    if (editing.value) await api('PATCH', `/book_notes/${editing.value}`, payload)
    else await api('POST', `/user_books/${props.book.id}/notes`, payload)
    cancel()
    emit('changed', { created: !editing.value })
  } catch (e) {
    errors.value = e.errors || {}
  } finally {
    saving.value = false
  }
}

async function remove(note) {
  await api('DELETE', `/book_notes/${note.id}`)
  emit('changed', { removed: true })
}
</script>

<template>
  <div class="notes">
    <div class="bar">
      <div v-if="notes.length" class="filters" role="tablist" aria-label="Filtrar apuntes">
        <button type="button" role="tab" :aria-selected="filter === 'todo'" :class="{ on: filter === 'todo' }" @click="filter = 'todo'">Todo {{ notes.length }}</button>
        <button v-if="counts.nota" type="button" role="tab" :aria-selected="filter === 'nota'" :class="{ on: filter === 'nota' }" @click="filter = 'nota'">Notas {{ counts.nota }}</button>
        <button v-if="counts.cita" type="button" role="tab" :aria-selected="filter === 'cita'" :class="{ on: filter === 'cita' }" @click="filter = 'cita'">Citas {{ counts.cita }}</button>
      </div>
      <button v-if="!open" type="button" class="add" @click="start()">+ Añadir apunte</button>
    </div>

    <form v-if="open" class="form" @submit.prevent="submit">
      <div class="kinds" role="radiogroup" aria-label="Tipo de apunte">
        <button type="button" role="radio" :aria-checked="kind === 'nota'" :class="{ on: kind === 'nota' }" @click="kind = 'nota'">Nota</button>
        <button type="button" role="radio" :aria-checked="kind === 'cita'" :class="{ on: kind === 'cita' }" @click="kind = 'cita'">Cita</button>
        <label class="page">p. <input v-model="page" type="number" inputmode="numeric" min="1" aria-label="Página del apunte" /></label>
      </div>
      <textarea
        ref="textarea" v-model="body" rows="3" maxlength="5000" :class="{ quote: kind === 'cita' }"
        :placeholder="kind === 'cita' ? 'Copia la frase que subrayarías…' : 'Una idea, un personaje, algo que no quieres olvidar…'"
        @keydown.meta.enter="submit" @keydown.ctrl.enter="submit"
      />
      <p v-if="errors.body || errors.base" class="error">{{ errors.body || errors.base }}</p>
      <p v-if="errors.page" class="error">{{ errors.page }}</p>
      <div class="actions">
        <button type="submit" class="save" :disabled="saving">{{ saving ? 'Guardando…' : (editing ? 'Guardar cambios' : 'Guardar apunte') }}</button>
        <button type="button" class="link" @click="cancel">Cancelar</button>
      </div>
    </form>

    <ul v-if="shown.length" class="list">
      <li v-for="n in shown" :key="n.id" :class="n.kind">
        <span class="where">{{ n.page ? `p. ${n.page}` : '—' }}</span>
        <blockquote v-if="n.kind === 'cita'">{{ n.body }}</blockquote>
        <p v-else>{{ n.body }}</p>
        <span class="tools">
          <button type="button" class="link" @click="start(n)">Editar</button>
          <button type="button" class="link" @click="remove(n)">Borrar</button>
        </span>
      </li>
    </ul>
    <p v-else-if="!open" class="empty">Guarda aquí ideas sueltas y frases subrayadas, con su página.</p>
  </div>
</template>

<style scoped>
.notes { display: grid; gap: .6rem; }
.bar { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.filters { display: flex; gap: .3rem; }
.filters button, .kinds button { border: 1px solid #d6d0c6; background: #fff; border-radius: 999px; padding: .2rem .6rem; font-size: .8rem; cursor: pointer; }
.filters button.on, .kinds button.on { background: #2f6f6a; border-color: #2f6f6a; color: #fff; }
.add { margin-left: auto; border: 1px solid #2f6f6a; color: #2f6f6a; background: #fff; border-radius: 6px; padding: .3rem .65rem; font-size: .85rem; cursor: pointer; }
.form { display: grid; gap: .45rem; padding: .7rem; background: #f7f4ee; border-radius: 10px; }
.kinds { display: flex; align-items: center; gap: .3rem; }
.page { margin-left: auto; display: inline-flex; align-items: center; gap: .25rem; font-size: .85rem; color: #6b665e; }
.page input { width: 4.2rem; padding: .25rem .35rem; border: 1px solid #d6d0c6; border-radius: 6px; font: inherit; }
textarea { width: 100%; box-sizing: border-box; padding: .55rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit; resize: vertical; background: #fff; }
textarea.quote { font-family: Georgia, 'Times New Roman', serif; font-style: italic; }
.actions { display: flex; align-items: center; gap: .7rem; }
.save { border: 0; background: #2f6f6a; color: #fff; border-radius: 6px; padding: .4rem .8rem; cursor: pointer; }
.save:disabled { opacity: .6; }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: .55rem; }
.list li { display: grid; grid-template-columns: 2.6rem 1fr; gap: .1rem .5rem; font-size: .9rem; }
.where { grid-row: span 2; font-size: .75rem; color: #8a837a; padding-top: .15rem; font-variant-numeric: tabular-nums; }
.list p { margin: 0; white-space: pre-line; }
blockquote { margin: 0; padding-left: .6rem; border-left: 3px solid #c9a227; font-family: Georgia, 'Times New Roman', serif; font-style: italic; color: #3b3631; white-space: pre-line; }
.tools { display: flex; gap: .6rem; opacity: .0; transition: opacity .15s; }
.list li:hover .tools, .list li:focus-within .tools { opacity: 1; }
@media (hover: none) { .tools { opacity: 1; } }
.link { border: 0; background: none; padding: 0; color: #6b665e; text-decoration: underline; cursor: pointer; font-size: .78rem; }
.empty { margin: 0; font-size: .85rem; color: #8a837a; }
.error { color: #8a2a1c; font-size: .85rem; margin: 0; }
</style>
