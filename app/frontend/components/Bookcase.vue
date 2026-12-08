<script setup>
import { VueDraggable } from 'vue-draggable-plus'
import BookSpine from './BookSpine.vue'

defineProps({
  bookcase: { type: Object, required: true },
  readonly: { type: Boolean, default: false },
  inRow: { type: Boolean, default: false },
})
const emit = defineEmits(['add', 'select', 'move'])

// Sortable ya movió el elemento en la lista local; avisamos al servidor
function onEnd(evt) {
  if (evt.from === evt.to && evt.oldIndex === evt.newIndex) return
  emit('move', {
    id: Number(evt.item.dataset.id),
    shelfId: Number(evt.to.dataset.shelfId),
    position: evt.newIndex,
  })
}
</script>

<template>
  <div class="bookcase" :class="{ 'in-row': inRow }">
    <div class="crown" aria-hidden="true" />
    <div class="carcass">
      <div v-for="shelf in bookcase.shelves" :key="shelf.id" class="shelf">
        <VueDraggable
          v-model="shelf.books" class="books" :data-shelf-id="shelf.id"
          group="books" :disabled="readonly" :animation="180" ghost-class="ghost" :delay="120" :delay-on-touch-only="true"
          @end="onEnd"
        >
          <BookSpine
            v-for="book in shelf.books" :key="book.id" :data-id="book.id" :book="book"
            @select="$emit('select', book)"
          />
        </VueDraggable>
        <button v-if="!readonly" type="button" class="add" title="Añadir un libro a esta balda" @click="$emit('add', shelf)">+</button>
        <div class="board" aria-hidden="true" />
      </div>
    </div>
    <div class="plinth" aria-hidden="true" />
  </div>
</template>

<style scoped>
/* Madera: color base + veta generada (capa en alfa) + luz lateral */
.bookcase {
  --side: 16px;
  position: relative;
  width: min(660px, 92vw);
  margin-bottom: -10px; /* apoya el zócalo del mueble sobre el suelo, tapando el rodapié */
  z-index: 2;
  /* Sombra proyectada en la pared (box-shadow: más barata que filter al arrastrar) */
  box-shadow: 22px 10px 28px -6px var(--shelf-shadow), -6px 6px 16px -8px var(--shelf-shadow);
}
.bookcase.in-row { width: 660px; flex: none; }
.crown {
  height: 18px; margin: 0 -8px;
  border-radius: 3px 3px 0 0;
  background:
    linear-gradient(to bottom, rgba(255,255,255,.28), transparent 35%, rgba(0,0,0,.35)),
    var(--grain-h) 0 0 / 600px 300px,
    var(--wood);
}
.carcass {
  padding: 0 var(--side);
  background:
    linear-gradient(to right, rgba(255,255,255,.14), transparent 3%, transparent 97%, rgba(0,0,0,.3)),
    var(--grain-v) 0 0 / 300px 600px,
    var(--wood);
}
.shelf {
  position: relative;
  height: 142px;
  display: flex; align-items: flex-end; padding: 0 8px 14px;
  /* Fondo del mueble, más oscuro, con sombras de los laterales y de la balda de arriba */
  background:
    linear-gradient(to bottom, rgba(0,0,0,.55), rgba(0,0,0,.18) 22%, transparent 45%),
    linear-gradient(to right, rgba(0,0,0,.45), transparent 7%, transparent 93%, rgba(0,0,0,.35)),
    linear-gradient(color-mix(in srgb, var(--wood-back) var(--back-wash), transparent), color-mix(in srgb, var(--wood-back) var(--back-wash), transparent)),
    var(--grain-h) 0 0 / 900px 300px,
    var(--wood-back);
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.25);
}
/* Balda: superficie superior en perspectiva + canto frontal iluminado */
.board {
  position: absolute; left: 0; right: 0; bottom: 0; height: 14px; pointer-events: none;
  background:
    linear-gradient(to bottom, rgba(0,0,0,.25) 0 1px, rgba(255,255,255,.08) 1px 5px, rgba(255,255,255,.3) 5px 6px, transparent 6px, rgba(0,0,0,.28)),
    var(--grain-h) 0 0 / 600px 300px,
    var(--wood);
}
.books {
  position: relative; z-index: 1;
  flex: 1; min-width: 0; height: 100%;
  display: flex; align-items: flex-end; gap: 1px;
  overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
  padding-top: 12px; margin-bottom: -2px;
}
.books :deep(.ghost) { opacity: .35; }
.plinth {
  height: 26px; margin: 0 -2px;
  background:
    linear-gradient(to bottom, rgba(0,0,0,.35), rgba(255,255,255,.1) 12%, transparent 30%, rgba(0,0,0,.3)),
    var(--grain-h) 0 0 / 600px 300px,
    var(--wood-dark);
}
.add {
  position: relative; z-index: 2;
  flex: none; align-self: center; margin-left: 8px;
  width: 28px; height: 28px; border-radius: 50%;
  border: 1px dashed rgba(255,255,255,.6); background: rgba(255,255,255,.12);
  color: #fff; font-size: 18px; line-height: 1; cursor: pointer;
  opacity: .45; transition: opacity .15s;
}
.shelf:hover .add, .add:focus-visible { opacity: 1; }
</style>
