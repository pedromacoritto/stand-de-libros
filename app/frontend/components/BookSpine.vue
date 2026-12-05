<script setup>
import { computed } from 'vue'

const props = defineProps({
  book: { type: Object, required: true },
  scale: { type: Number, default: 0.55 }, // px por mm
  maxHeight: { type: Number, default: 140 },
})
defineEmits(['select'])

const style = computed(() => ({
  width: `${Math.max(10, props.book.thickness_mm * props.scale)}px`,
  height: `${Math.min(props.maxHeight, props.book.height_mm * props.scale)}px`,
  '--spine-color': props.book.spine_color,
  ...(props.book.spine_photo_url ? { backgroundImage: `url(${props.book.spine_photo_url})` } : {}),
}))
const author = computed(() => (props.book.authors || [])[0] || '')
</script>

<template>
  <button
    type="button" class="spine" :class="{ favorite: book.favorite, photo: !!book.spine_photo_url }" :data-status="book.status" :style="style"
    :title="`${book.title}${author ? ' · ' + author : ''}`" @click="$emit('select', book)"
  >
    <template v-if="!book.spine_photo_url">
      <span class="spine-title">{{ book.title }}</span>
      <span v-if="author" class="spine-author">{{ author }}</span>
    </template>
  </button>
</template>

<style scoped>
.spine {
  flex: none;
  position: relative;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 6px 0; border: 0; border-radius: 2px 2px 0 0; cursor: pointer;
  color: #f6f1e7;
  background:
    linear-gradient(90deg, rgba(0,0,0,.28), rgba(255,255,255,.12) 18%, rgba(0,0,0,0) 40%, rgba(0,0,0,.22)),
    var(--spine-color);
  /* Lomo redondeado: brillo arriba, sombra al lado (el libro de al lado queda detrás) */
  box-shadow: inset 0 2px 0 rgba(255,255,255,.18), inset 0 -2px 0 rgba(0,0,0,.25), 2px 0 3px rgba(0,0,0,.35);
  overflow: hidden;
  transform-origin: bottom center;
  transition: transform .18s ease, box-shadow .18s ease;
  font-family: var(--spine-font);
}
.spine:hover, .spine:focus-visible {
  transform: translateY(-8px) rotate(-1.5deg);
  box-shadow: inset 0 2px 0 rgba(255,255,255,.18), 0 6px 12px rgba(0,0,0,.45);
  z-index: 1;
  outline: none;
}
.spine-title, .spine-author {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  max-height: 72%;
}
.spine-title { font-size: 11px; font-weight: 600; letter-spacing: .02em; }
.spine-author { font-size: 9px; opacity: .8; max-height: 26%; }
.favorite::after {
  content: ''; position: absolute; top: 0; left: 50%; width: 6px; height: 14px;
  transform: translateX(-50%); background: #c9a227;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%);
}
.spine.photo { background-size: 100% 100%; background-position: center; }
/* Leído: banda dorada abajo. Leyendo: marcapáginas asomando arriba */
.spine[data-status="leido"] { box-shadow: inset 0 -5px 0 #c9a227, 2px 0 3px rgba(0,0,0,.35); }
.spine[data-status="leyendo"]::before {
  content: ''; position: absolute; top: 0; right: 3px; width: 3px; height: 18px; background: #d8473a;
}
.spine[data-status="abandonado"] { filter: saturate(.35); }
</style>
