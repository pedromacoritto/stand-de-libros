<script setup>
import { VueDraggable } from 'vue-draggable-plus'
import { spineDesign } from './real/spine.js'
import { vPeek } from './peek/peek.js'
import { bookLabel } from './bookLabel.js'

// `pile` es un objeto { books: [] } para que el arrastre pueda modificar la lista
const props = defineProps({
  pile: { type: Object, required: true },
  realistic: { type: Boolean, default: false }, // libros con volumen en la versión 2.5D
})
const emit = defineEmits(['select', 'move'])

function onEnd(evt) {
  if (evt.from === evt.to && evt.oldIndex === evt.newIndex) return
  emit('move', { id: Number(evt.item.dataset.id), shelfId: Number(evt.to.dataset.shelfId), position: evt.newIndex })
}
</script>

<template>
  <div class="pile-wrap" :class="{ empty: !pile.books.length, real: realistic }">
    <span v-if="pile.books.length" class="pile-label">Pila de pendientes · {{ pile.books.length }}</span>
    <VueDraggable
      v-model="pile.books" class="pile" data-shelf-id="0" group="books" :animation="180"
      ghost-class="ghost" :delay="120" :delay-on-touch-only="true" @end="onEnd"
    >
      <button
        v-for="book in pile.books" :key="book.id" v-peek="{ book, lying: true }" :data-id="book.id" type="button" class="lying"
        :style="{ '--spine-color': spineDesign(book).bg, '--ink': spineDesign(book).ink, width: `${Math.min(170, book.height_mm * 0.55)}px`, height: `${Math.max(9, book.thickness_mm * 0.55)}px` }"
        :aria-label="bookLabel(book)" @click="emit('select', book)"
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
  border-radius: 2px; color: var(--ink, #f6f1e7); font-family: var(--spine-font); font-size: 9px; font-weight: 600;
  text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  background: linear-gradient(180deg, rgba(255,255,255,.12), rgba(0,0,0,.25)), var(--spine-color);
  box-shadow: 0 1px 2px rgba(0,0,0,.3);
}
.lying:nth-child(odd) { margin-left: 6px; }
.lying:hover { filter: brightness(1.15); }
.pile :deep(.ghost) { opacity: .35; }

/* Versión 2.5D: lomo con curvatura, y encima se asoma el canto de las hojas */
.real .lying {
  margin-top: 0; padding-top: 2px; line-height: 1.05; color: var(--ink);
  background:
    linear-gradient(90deg, var(--spine-color) 0 3px, transparent 3px calc(100% - 3px), var(--spine-color) calc(100% - 3px)) 0 0 / 100% 3px no-repeat,
    linear-gradient(180deg, #ece4cf 0 3px, rgba(0,0,0,.35) 3px 4px, rgba(255,255,255,.18) 40%, rgba(255,255,255,.04) 65%, rgba(0,0,0,.35)),
    var(--spine-color);
  box-shadow: 0 2px 3px rgba(0,0,0,.45);
  transition: transform .15s ease;
}
.real .lying:hover { filter: none; transform: translateX(6px); }
.real .pile-label { font-weight: 600; letter-spacing: .02em; }
</style>
