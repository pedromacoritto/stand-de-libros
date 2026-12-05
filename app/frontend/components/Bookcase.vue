<script setup>
import BookSpine from './BookSpine.vue'

defineProps({ bookcase: { type: Object, required: true } })
defineEmits(['add', 'select'])
</script>

<template>
  <div class="bookcase">
    <div v-for="shelf in bookcase.shelves" :key="shelf.id" class="shelf">
      <BookSpine v-for="book in shelf.books" :key="book.id" :book="book" @select="$emit('select', book)" />
      <button type="button" class="add" title="Añadir un libro a esta balda" @click="$emit('add', shelf)">+</button>
    </div>
  </div>
</template>

<style scoped>
.bookcase {
  width: min(640px, 92vw);
  padding: 14px 14px 0;
  background: var(--wood-dark);
  border-radius: 4px 4px 0 0;
  box-shadow: 0 20px 40px var(--shelf-shadow);
}
.shelf {
  height: 150px;
  margin-bottom: 14px;
  display: flex; align-items: flex-end; gap: 1px; padding: 0 10px;
  overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
  background: linear-gradient(to bottom, rgba(0,0,0,.25), rgba(0,0,0,.05) 30%, transparent), var(--wood);
  border-bottom: 10px solid var(--wood-dark);
  box-shadow: inset 0 -6px 10px var(--shelf-shadow);
}
.add {
  flex: none; align-self: center; margin-left: 8px;
  width: 28px; height: 28px; border-radius: 50%;
  border: 1px dashed rgba(255,255,255,.6); background: rgba(255,255,255,.12);
  color: #fff; font-size: 18px; line-height: 1; cursor: pointer;
  opacity: .55; transition: opacity .15s;
}
.shelf:hover .add, .add:focus-visible { opacity: 1; }
</style>
