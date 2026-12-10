<script setup>
import { computed } from 'vue'
import { bookLabel } from './bookLabel.js'
import { spineDesign, publisherFits, readFraction, noteFlags } from './real/spine.js'
import { vPeek } from './peek/peek.js'

const props = defineProps({
  book: { type: Object, required: true },
  scale: { type: Number, default: 0.55 }, // px por mm
  maxHeight: { type: Number, default: 140 },
})
defineEmits(['select'])

const design = computed(() => spineDesign(props.book))
const width = computed(() => Math.max(10, props.book.thickness_mm * props.scale))
const height = computed(() => Math.min(props.maxHeight, props.book.height_mm * props.scale))
const publisherName = computed(() => publisherFits(design.value.publisher, height.value, 6.5))
const style = computed(() => {
  const d = design.value
  return {
    width: `${width.value}px`,
    height: `${height.value}px`,
    '--spine-color': d.bg,
    '--ink': d.ink,
    '--accent': d.accent,
    '--accent-ink': d.accentInk,
    '--head': d.head,
    '--head-ink': d.headInk,
    '--foot': d.foot,
    '--foot-ink': d.footInk,
    '--read': readFraction(props.book),
    ...(props.book.spine_photo_url ? { backgroundImage: `url(${props.book.spine_photo_url})` } : {}),
  }
})
const fullAuthor = computed(() => (props.book.authors || [])[0] || '')
const author = computed(() => fullAuthor.value.split(' ').slice(-1)[0]) // en los lomos suele ir solo el apellido
</script>

<template>
  <button
    v-peek="book" type="button" class="spine" :class="[`layout-${design.layout}`, { favorite: book.favorite, photo: !!book.spine_photo_url, 'has-head': !!design.head, 'has-foot': !!design.foot, 'has-author': !!author }]" :data-status="book.status" :style="style"
    :aria-label="bookLabel(book)" @click="$emit('select', book)"
  >
    <template v-if="!book.spine_photo_url">
      <span v-if="design.head" class="spine-head" aria-hidden="true" />
      <span v-if="design.foot" class="spine-foot" aria-hidden="true" />
      <span class="spine-title">{{ book.title }}</span>
      <span v-if="author" class="spine-author">{{ author }}</span>
      <span v-if="design.publisher && width >= 12" class="spine-publisher" :class="{ mark: !publisherName }" :title="book.publisher">{{ publisherName ? design.publisher : design.publisherMark }}</span>
    </template>
    <span v-for="(f, i) in noteFlags(book)" :key="i" class="flag" aria-hidden="true" :style="{ left: `${f.at * 100}%`, background: f.color }" />
  </button>
</template>

<style scoped>
.spine {
  flex: none;
  position: relative;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 0; border: 0; border-radius: 2px 2px 0 0; cursor: pointer;
  color: var(--ink, #f6f1e7);
  background:
    linear-gradient(90deg, rgba(0,0,0,.28), rgba(255,255,255,.12) 18%, rgba(0,0,0,0) 40%, rgba(0,0,0,.22)),
    var(--spine-color);
  /* Lomo redondeado: brillo arriba, sombra al lado (el libro de al lado queda detrás) */
  box-shadow: inset 0 2px 0 rgba(255,255,255,.18), inset 0 -2px 0 rgba(0,0,0,.25), 2px 0 3px rgba(0,0,0,.35);
  overflow: hidden;
  transform-origin: bottom center;
  transition: transform .18s ease, box-shadow .18s ease;
  font-family: var(--spine-font);
  -webkit-touch-callout: none; user-select: none;
}
.spine:hover, .spine:focus-visible {
  transform: translateY(-8px) rotate(-1.5deg);
  box-shadow: inset 0 2px 0 rgba(255,255,255,.18), 0 6px 12px rgba(0,0,0,.45);
  z-index: 1;
  outline: none;
}
.spine-title, .spine-author, .spine-publisher {
  position: absolute; left: 50%;
  writing-mode: vertical-rl;
  transform: translateX(-50%) rotate(180deg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
  max-width: 100%; line-height: 1.1;
}
/* Mismas zonas que la versión 2.5D y la 3D (ZONES en real/spine.js) */
.spine-title { top: 11%; bottom: 40%; font-size: 11px; font-weight: 600; letter-spacing: .02em; }
.spine-author { top: 61%; bottom: 14%; font-size: 9px; opacity: .85; }
.spine-publisher { top: 88%; bottom: 2%; font-size: 6.5px; letter-spacing: .04em; opacity: .8; }
/* Sello de la editorial: su inicial en un círculo, en horizontal */
.spine-publisher.mark {
  writing-mode: horizontal-tb; transform: translateX(-50%); top: auto; bottom: 3%;
  width: 9px; height: 9px; line-height: 8px; border: 1px solid currentColor; border-radius: 50%;
  font-size: 6px; font-weight: 700; letter-spacing: 0;
}
.spine:not(:has(.spine-author)) .spine-title { bottom: 14%; }
.spine-head, .spine-foot { position: absolute; left: 0; right: 0; }
.spine-head { top: 0; height: 10%; background: var(--head); }
.spine-foot { bottom: 0; height: 12.5%; background: var(--foot); }
.has-foot .spine-publisher { color: var(--foot-ink); opacity: 1; }
/* Composiciones cuando la portada no tiene franjas: filetes finos o banda de color tras el autor */
.layout-filetes:not(.photo) {
  background:
    linear-gradient(90deg, rgba(0,0,0,.28), rgba(255,255,255,.12) 18%, rgba(0,0,0,0) 40%, rgba(0,0,0,.22)),
    linear-gradient(to bottom, transparent 4.5%, var(--accent) 4.5% 5.5%, transparent 5.5% 86.3%, var(--accent) 86.3% 87.3%, transparent 87.3%),
    var(--spine-color);
}
.layout-banda.has-author:not(.photo):not(.has-head):not(.has-foot) {
  background:
    linear-gradient(90deg, rgba(0,0,0,.28), rgba(255,255,255,.12) 18%, rgba(0,0,0,0) 40%, rgba(0,0,0,.22)),
    linear-gradient(to bottom, transparent 60%, var(--accent) 60% 86.5%, transparent 86.5%),
    var(--spine-color);
}
.layout-banda:not(.has-head):not(.has-foot) .spine-author { color: var(--accent-ink); opacity: 1; }
.favorite::after {
  content: ''; position: absolute; top: 0; left: 50%; width: 6px; height: 14px;
  transform: translateX(-50%); background: #c9a227;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%);
}
.spine.photo { background-size: 100% 100%; background-position: center; }
/* Leído: banda dorada abajo. Leyendo: marcapáginas asomando arriba */
.spine[data-status="leido"] { box-shadow: inset 0 -5px 0 #c9a227, 2px 0 3px rgba(0,0,0,.35); }
.spine[data-status="leyendo"]::before {
  content: ''; position: absolute; top: 0; left: calc((100% - 3px) * var(--read, .8)); width: 3px; height: 18px; background: #d8473a;
}
/* Banderitas adhesivas: el libro tiene apuntes */
.flag { position: absolute; top: -4px; width: 3px; height: 6px; margin-left: -1.5px; border-radius: 1px 1px 0 0; pointer-events: none; }
</style>
