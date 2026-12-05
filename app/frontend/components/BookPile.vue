<script setup>
import { VueDraggable } from 'vue-draggable-plus'

// `pile` es un objeto { books: [] } para que el arrastre pueda modificar la lista
const props = defineProps({ pile: { type: Object, required: true } })
const emit = defineEmits(['select', 'move'])

function onEnd(evt) {
  if (evt.from === evt.to && evt.oldIndex === evt.newIndex) return
  emit('move', { id: Number(evt.item.dataset.id), shelfId: Number(evt.to.dataset.shelfId), position: evt.newIndex })
}
</script>

<template>
  <div class="pile-wrap" :class="{ empty: !pile.books.length }">
    <span v-if="pile.books.length" class="pile-label">Pila de pendientes · {{ pile.books.length }}</span>
    <VueDraggable
      v-model="pile.books" class="pile" data-shelf-id="0" group="books" :animation="180"
      ghost-class="ghost" :delay="120" :delay-on-touch-only="true" @end="onEnd"
    >
      <button
        v-for="book in pile.books" :key="book.id" :data-id="book.id" type="button" class="lying"
        :style="{ '--spine-color': book.spine_color, width: `${Math.min(170, book.height_mm * 0.55)}px`, height: `${Math.max(9, book.thickness_mm * 0.55)}px` }"
        :title="book.title" @click="emit('select', book)"
      >{{ book.title }}</button>
    </VueDraggable>
  </div>
</template>

<style scoped>
.pile-wrap { position: absolute; left: 2rem; bottom: 18px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; z-index: 2; }
.pile-wrap.empty { pointer-events: none; }
.pile-label { font-size: .75rem; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); }
.pile {
  display: flex; flex-direction: column-reverse; align-items: flex-start;
  max-height: 260px; min-width: 120px; min-height: 12px; overflow-y: auto; scrollbar-width: none;
}
.pile-wrap.empty .pile { pointer-events: auto; }
.lying {
  flex: none; border: 0; padding: 0 8px; margin-top: 1px; cursor: pointer;
  border-radius: 2px; color: #f6f1e7; font-family: var(--spine-font); font-size: 9px; font-weight: 600;
  text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  background: linear-gradient(180deg, rgba(255,255,255,.12), rgba(0,0,0,.25)), var(--spine-color);
  box-shadow: 0 1px 2px rgba(0,0,0,.3);
}
.lying:nth-child(odd) { margin-left: 6px; }
.lying:hover { filter: brightness(1.15); }
.pile :deep(.ghost) { opacity: .35; }
</style>
