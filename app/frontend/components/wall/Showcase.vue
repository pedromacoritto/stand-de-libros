<script setup>
// Vitrina de favoritos: un mueble acristalado con los libros favoritos de frente (enseñando la tapa).
import { computed } from 'vue'

const props = defineProps({
  books: { type: Array, default: () => [] },
  realistic: { type: Boolean, default: false },
})
defineEmits(['select'])

// Tres baldas de cristal, dos libros por balda
const rows = computed(() => [0, 1, 2].map((r) => props.books.slice(r * 2, r * 2 + 2)))
const failed = new Set()
function cover(book) {
  return book.cover_url && book.book_id && !failed.has(book.book_id) ? `/books/${book.book_id}/cover` : null
}
</script>

<template>
  <div class="showcase" :class="{ real: realistic }">
    <div class="cornice" aria-hidden="true" />
    <div class="body">
      <div v-for="(row, r) in rows" :key="r" class="row">
        <button
          v-for="book in row" :key="book.id" type="button" class="fav" :title="book.title"
          :style="{ '--c': book.spine_color, '--h': `${Math.round((book.height_mm || 220) * 0.42)}px` }"
          @click="$emit('select', book)"
        >
          <img v-if="cover(book)" :src="cover(book)" alt="" loading="lazy" @error="failed.add(book.book_id); $event.target.remove()" />
          <span class="t">{{ book.title }}</span>
        </button>
        <span v-if="!row.length && r === 0 && !books.length" class="empty">Marca libros como favoritos para verlos aquí</span>
        <span class="glass-shelf" aria-hidden="true" />
      </div>
      <span class="glass" aria-hidden="true" />
    </div>
    <div class="base" aria-hidden="true" />
  </div>
</template>

<style scoped>
.showcase {
  position: relative; flex: none; width: 250px; align-self: flex-end; z-index: 2;
  box-shadow: 18px 10px 26px -6px var(--shelf-shadow, rgba(0,0,0,.35));
}
.showcase.real { transform: translateZ(120px); box-shadow: none; }
.cornice {
  height: 16px; margin: 0 -6px; border-radius: 3px 3px 0 0;
  background: linear-gradient(to bottom, rgba(255,255,255,.3), transparent 40%, rgba(0,0,0,.4)), var(--wood-dark, #4a3424);
}
.body {
  position: relative; padding: 0 12px;
  background:
    linear-gradient(to right, var(--wood-dark, #4a3424) 0 12px, transparent 12px calc(100% - 12px), var(--wood-dark, #4a3424) calc(100% - 12px)),
    radial-gradient(ellipse at 50% 0%, rgba(255, 236, 200, .35), transparent 70%),
    linear-gradient(#3b332c, #2a241f);
}
.row {
  position: relative; height: 128px; display: flex; align-items: flex-end; justify-content: center; gap: 14px; padding-bottom: 6px;
}
.glass-shelf {
  position: absolute; left: 0; right: 0; bottom: 0; height: 6px; pointer-events: none;
  background: linear-gradient(to bottom, rgba(220, 240, 245, .7), rgba(160, 190, 200, .35));
  box-shadow: 0 2px 4px rgba(0,0,0,.4);
}
/* Reflejo del cristal por delante (no se queda con los clics) */
.glass {
  position: absolute; inset: 0 12px; pointer-events: none;
  background: linear-gradient(115deg, rgba(255,255,255,.16), transparent 30%, transparent 55%, rgba(255,255,255,.08) 62%, transparent 70%);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.18);
}
.fav {
  position: relative; width: calc(var(--h) * .68); height: var(--h); max-height: 116px; max-width: 80px; padding: 0; border: 0; cursor: pointer;
  border-radius: 1px 3px 3px 1px; overflow: hidden;
  background: linear-gradient(to right, rgba(0,0,0,.35), transparent 8%), var(--c, #7a3b2e);
  box-shadow: 3px 4px 8px rgba(0,0,0,.5); transform: rotate(-2deg); transition: transform .2s;
}
.fav:nth-child(2) { transform: rotate(2deg); }
.fav:hover, .fav:focus-visible { transform: translateY(-4px) scale(1.04); }
.fav img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fav .t {
  position: absolute; inset: 8px 6px; color: #fff; font: 600 10px/1.2 Georgia, serif; text-align: left;
  display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden;
}
.fav img + .t { display: none; }
.empty { position: absolute; inset: 20px 18px auto; color: rgba(255,255,255,.7); font-size: .75rem; text-align: center; }
.base {
  height: 34px; margin: 0 -4px;
  background: linear-gradient(to bottom, rgba(0,0,0,.4), rgba(255,255,255,.08) 15%, transparent 40%, rgba(0,0,0,.3)), var(--wood-dark, #4a3424);
}
</style>
