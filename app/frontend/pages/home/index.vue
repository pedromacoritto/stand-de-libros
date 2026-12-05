<script setup>
import { ref, watch } from 'vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import Bookcase from '../../components/Bookcase.vue'

const props = defineProps({ styles: { type: Array, required: true } })

const labels = { moderno: 'Moderno', rustico: 'Rústico', clasico: 'Clásico' }

// Por ahora el estilo se guarda en el navegador; en la fase 2 irá al modelo Room.
const style = ref(localStorage.getItem('room-style') || props.styles[0])
watch(style, (value) => localStorage.setItem('room-style', value))
</script>

<template>
  <Head title="Mi pared" />
  <AppLayout>
    <section class="room" :data-style="style">
      <div class="style-picker" role="radiogroup" aria-label="Estilo de la habitación">
        <button
          v-for="s in styles" :key="s" type="button" role="radio"
          :aria-checked="style === s" :class="{ active: style === s }" @click="style = s"
        >{{ labels[s] || s }}</button>
      </div>

      <div class="wall">
        <Bookcase :shelves="4" />
        <p class="hint">Tu estantería está vacía. Pronto podrás buscar libros y colocarlos aquí.</p>
      </div>
      <div class="floor" />
    </section>
  </AppLayout>
</template>

<style scoped>
.room {
  position: relative;
  min-height: calc(100vh - 60px);
  display: flex; flex-direction: column;
  background: var(--wall-pattern), var(--wall);
  transition: background-color 0.4s ease;
}
.wall {
  flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  padding-top: 4.5rem;
}
.floor { height: 60px; background: var(--floor); transition: background-color 0.4s ease; }
.hint {
  margin: 1rem 0; padding: 0.4rem 0.8rem; border-radius: 6px;
  background: rgba(255,255,255,.75); font-size: 0.9rem;
}
.style-picker {
  position: absolute; top: 1rem; right: 1rem; display: flex; gap: 0.4rem;
  background: rgba(255,255,255,.85); padding: 0.3rem; border-radius: 999px;
}
.style-picker button {
  border: 0; background: transparent; padding: 0.35rem 0.8rem; border-radius: 999px;
  font: inherit; font-size: 0.85rem; cursor: pointer;
}
.style-picker button.active { background: var(--accent); color: #fff; }
</style>
