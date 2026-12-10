<script setup>
// Libro en 3D con CSS: lomo al frente, bloque de páginas arriba y tapa lateral.
// Cada libro tiene una "encuadernación" estable (según su id) para que la balda no parezca repetida.
import { computed } from 'vue'
import { bindingFor, spineDesign, isLight, publisherFits, readFraction, noteFlags } from './spine.js'
import { vPeek } from '../peek/peek.js'

const props = defineProps({
  book: { type: Object, required: true },
  scale: { type: Number, default: 0.55 }, // px por mm
  maxHeight: { type: Number, default: 124 },
  maxDepth: { type: Number, default: 130 },
  lean: { type: Number, default: 0 }, // grados; el último libro de una balda con hueco se inclina
})
defineEmits(['select'])

const width = computed(() => Math.max(9, props.book.thickness_mm * props.scale))
const height = computed(() => Math.min(props.maxHeight, props.book.height_mm * props.scale))
const binding = computed(() => bindingFor(props.book))
const design = computed(() => spineDesign(props.book))
const publisherName = computed(() => publisherFits(design.value.publisher, height.value, 6))
const color = computed(() => design.value.bg)

// Títulos dorados a fuego solo en tela o piel oscuras
const gilt = computed(() => !design.value.fromCover && ['cloth', 'leather'].includes(binding.value.kind) && !isLight(color.value))

const style = computed(() => {
  const w = width.value
  const h = height.value
  // Formato real: la tapa mide ~2/3 del alto
  const d = Math.min(props.maxDepth, h * 0.7)
  const rad = (props.lean * Math.PI) / 180
  return {
    width: `${w}px`,
    height: `${h}px`,
    '--w': `${w}px`,
    '--h': `${h}px`,
    '--d': `${d}px`,
    '--color': color.value,
    '--ink': design.value.ink,
    '--accent-c': design.value.accent,
    '--accent-ink': design.value.accentInk,
    '--head': design.value.head,
    '--foot': design.value.foot,
    '--foot-ink': design.value.footInk,
    // Al inclinarse se apoya en su esquina inferior izquierda y deja hueco abajo
    '--lean': `${props.lean}deg`,
    '--read': readFraction(props.book),
    marginLeft: props.lean ? `${Math.abs(Math.sin(rad) * h) - 1}px` : undefined,
    ...(props.book.spine_photo_url ? { '--photo': `url(${props.book.spine_photo_url})` } : {}),
  }
})
const author = computed(() => {
  const full = (props.book.authors || [])[0] || ''
  return full.split(' ').slice(-1)[0] // en los lomos suele ir solo el apellido
})
const horizontalTitle = computed(() => width.value >= 46)
</script>

<template>
  <button
    v-peek="book" type="button" class="book3d" :class="[binding.kind, `layout-${design.layout}`, { gilt, photo: !!book.spine_photo_url, leaning: !!lean, favorite: book.favorite, 'has-head': !!design.head, 'has-foot': !!design.foot }]"
    :data-status="book.status" :style="style" :aria-label="`${book.title}${book.authors?.[0] ? ' · ' + book.authors[0] : ''}`"
    @click="$emit('select', book)"
  >
    <span class="face spine">
      <template v-if="!book.spine_photo_url">
        <span v-if="binding.bands" class="bands" aria-hidden="true" />
        <span v-if="design.head" class="block head" aria-hidden="true" />
        <span v-if="design.foot" class="block foot" aria-hidden="true" />
        <span v-else-if="design.layout === 'banda' && !design.head && author && width >= 15" class="block banda" aria-hidden="true" />
        <span v-if="design.layout === 'filetes' && !design.head && !design.foot" class="rules" aria-hidden="true" />
        <span class="title" :class="{ horizontal: horizontalTitle, upper: binding.upper, alone: !(author && width >= 15) }">{{ book.title }}</span>
        <span v-if="author && width >= 15" class="author">{{ author }}</span>
        <span v-if="design.publisher && width >= 12" class="publisher" :class="{ mark: !publisherName }">{{ publisherName ? design.publisher : design.publisherMark }}</span>
      </template>
      <span class="sheen" aria-hidden="true" />
      <span v-if="book.status === 'leido'" class="sticker" aria-hidden="true" />
    </span>
    <span class="face top" aria-hidden="true" />
    <span class="face side" aria-hidden="true" />
    <span v-if="book.status === 'leyendo'" class="bookmark" aria-hidden="true" />
    <span v-if="book.favorite" class="ribbon" aria-hidden="true" />
    <span
      v-for="(f, i) in noteFlags(book)" :key="i" class="flag" aria-hidden="true"
      :style="{ left: `${f.at * 100}%`, background: f.color, '--z': `${-8 - i * 9}px` }"
    />
  </button>
</template>

<style scoped>
.book3d {
  flex: 0 1 auto; min-width: 7px;
  position: relative;
  padding: 0; border: 0; background: none; cursor: pointer;
  transform-style: preserve-3d;
  transform-origin: 0 100%;
  transition: transform .25s cubic-bezier(.2,.7,.3,1);
  font-family: var(--spine-font);
  -webkit-touch-callout: none; user-select: none;
}
.book3d.leaning { transform: rotate(calc(var(--lean) * -1)); }
/* Asomar el libro al pasar el ratón (poco: si se mueve mucho, un lomo fino se escapa de debajo del
   puntero). Si el ratón se queda, el libro sale del todo y enseña la tapa (peek/BookPeek.vue). */
.book3d:hover, .book3d:focus-visible {
  transform: translateZ(10px) translateY(-5px);
  outline: none;
}
.book3d:focus-visible .spine { box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--accent); }

.face { position: absolute; display: block; backface-visibility: visible; }

/* Lomo: color + trama + curvatura (lomo redondeado iluminado de lado) */
.spine {
  inset: 0;
  overflow: hidden;
  display: flex; flex-direction: column; align-items: center;
  padding: 7px 0 6px;
  border-radius: 2px 2px 1px 1px;
  color: var(--ink);
  background:
    linear-gradient(90deg, rgba(0,0,0,.42), rgba(0,0,0,.08) 12%, rgba(255,255,255,.16) 30%, rgba(255,255,255,.04) 48%, rgba(0,0,0,.12) 78%, rgba(0,0,0,.45)),
    linear-gradient(to bottom, rgba(255,255,255,.12), transparent 5%, transparent 93%, rgba(0,0,0,.35)),
    var(--cloth) 0 0 / 64px,
    var(--color);
  background-blend-mode: normal, normal, overlay, normal;
}
.photo .spine { background: linear-gradient(90deg, rgba(0,0,0,.35), transparent 25%, transparent 75%, rgba(0,0,0,.35)), var(--photo) center / 100% 100%; }

/* Encuadernaciones */
.paperback .spine {
  background:
    linear-gradient(90deg, rgba(0,0,0,.35), rgba(255,255,255,.05) 10%, rgba(255,255,255,.28) 22%, rgba(255,255,255,0) 34%, rgba(0,0,0,.1) 85%, rgba(0,0,0,.4)),
    linear-gradient(to bottom, rgba(255,255,255,.18), transparent 3%, transparent 96%, rgba(0,0,0,.3)),
    var(--color);
  border-radius: 1px;
}
.leather .spine {
  background:
    linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.1) 15%, rgba(255,255,255,.14) 35%, rgba(0,0,0,.05) 60%, rgba(0,0,0,.55)),
    var(--cloth) 0 0 / 40px,
    var(--color);
  background-blend-mode: normal, soft-light, normal;
}
.bands {
  position: absolute; inset: 0; pointer-events: none;
  background:
    linear-gradient(to bottom, transparent 9%, rgba(0,0,0,.4) 9.5%, rgba(255,255,255,.3) 10.5%, rgba(0,0,0,.3) 12%, transparent 12.5%,
      transparent 86%, rgba(0,0,0,.4) 86.5%, rgba(255,255,255,.3) 87.5%, rgba(0,0,0,.3) 89%, transparent 89.5%);
}
.cloth .bands {
  background:
    linear-gradient(to bottom, transparent 6%, var(--ink) 6% 6.8%, transparent 6.8% 8%, var(--ink) 8% 8.4%, transparent 8.4%,
      transparent 91.6%, var(--ink) 91.6% 92%, transparent 92% 93.2%, var(--ink) 93.2% 94%, transparent 94%);
  opacity: .75;
}

.title, .author, .publisher {
  position: absolute; left: 0; right: 0; margin: 0 auto; width: fit-content; max-width: 100%;
  writing-mode: vertical-rl; transform: rotate(180deg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; line-height: 1.1;
  /* tinta impresa: un poco de relieve, sin brillo plano */
  text-shadow: 0 1px 0 rgba(0,0,0,.25);
}
/* Mismas zonas que la vista ilustrada y la 3D (ZONES en spine.js) */
.title { top: 11%; bottom: 40%; font-size: 10.5px; font-weight: 600; letter-spacing: .03em; }
.title.alone { bottom: 14%; }
.title.upper { text-transform: uppercase; font-size: 9.5px; letter-spacing: .08em; }
.title.horizontal { writing-mode: horizontal-tb; transform: none; white-space: normal; text-align: center; line-height: 1.15; padding: 0 3px; font-size: 9.5px; display: flex; align-items: center; width: auto; }
.author { top: 61%; bottom: 14%; font-size: 8.5px; opacity: .9; }
.publisher { top: 88%; bottom: 2.5%; font-size: 6px; letter-spacing: .05em; opacity: .85; text-shadow: none; }
/* Sello de la editorial: su inicial en un círculo, en horizontal */
.publisher.mark {
  writing-mode: horizontal-tb; transform: none; top: auto; bottom: 3.5%;
  width: 9px; height: 9px; line-height: 8px; border: 1px solid currentColor; border-radius: 50%;
  font-size: 6px; font-weight: 700; letter-spacing: 0; box-sizing: border-box;
}
.has-foot .publisher { color: var(--foot-ink); opacity: 1; }
.layout-banda:not(.has-head):not(.has-foot) .author { color: var(--accent-ink); opacity: 1; text-shadow: none; }
.block { position: absolute; left: 0; right: 0; pointer-events: none; }
.block.head { top: 0; height: 10%; background: var(--head); }
.block.foot { bottom: 0; height: 12.5%; background: var(--foot); }
.block.banda { top: 60%; height: 26.5%; background: var(--accent-c); }
.rules {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(to bottom, transparent 4.6%, var(--accent-c) 4.6% 5.4%, transparent 5.4% 86.4%, var(--accent-c) 86.4% 87.2%, transparent 87.2%);
}
.gilt .title, .gilt .author, .gilt .publisher {
  /* dorado a fuego */
  background: linear-gradient(180deg, #f6e3a1, #b8913e 55%, #e9cf82);
  -webkit-background-clip: text; background-clip: text;
  color: transparent; text-shadow: none;
}

.sheen { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(255,255,255,.08), transparent 30%); }
/* "Leído": un punto de pan de oro arriba del lomo */
.sticker {
  position: absolute; left: 50%; top: 4px; width: 6px; height: 6px; transform: translateX(-50%);
  border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff3c4, #c9a23f 55%, #7d5f19);
  box-shadow: 0 0 0 1px rgba(0,0,0,.25);
}

/* Bloque de páginas: lo vemos desde arriba en las baldas bajas */
.top {
  left: 1px; top: 0; width: calc(var(--w) - 2px); height: var(--d);
  transform-origin: top center; transform: rotateX(-90deg);
  background:
    linear-gradient(90deg, var(--color) 0 1.5px, transparent 1.5px calc(100% - 1.5px), var(--color) calc(100% - 1.5px)),
    linear-gradient(to bottom, rgba(0,0,0,.05), rgba(0,0,0,.45)),
    repeating-linear-gradient(90deg, rgba(0,0,0,.06) 0 1px, transparent 1px 2px),
    #e9e1cc;
}
.paperback .top { background: linear-gradient(to bottom, rgba(0,0,0,.05), rgba(0,0,0,.45)), repeating-linear-gradient(90deg, rgba(0,0,0,.07) 0 1px, transparent 1px 2px), #ece4d0; }
/* Tapa lateral: solo se ve en el último libro de la fila o si se inclina */
.side {
  top: 0; right: 0; width: var(--d); height: 100%;
  transform-origin: right center; transform: rotateY(-90deg);
  background: linear-gradient(90deg, rgba(0,0,0,.15), rgba(0,0,0,.55)), var(--color);
  display: none;
}
.book3d:last-child .side, .book3d.leaning .side { display: block; }

/* Marcapáginas de papel asomando por arriba (estado "leyendo"), por donde vas leyendo */
.bookmark {
  --bw: max(4px, 34%);
  position: absolute; top: -13px; left: calc((100% - var(--bw)) * var(--read, .5)); width: var(--bw); height: 16px;
  transform: translateZ(calc(var(--d) * -0.45));
  background: linear-gradient(90deg, #efe6cf, #fffaf0 40%, #d9cfb4);
  border-radius: 1px 1px 0 0;
}
/* Banderitas adhesivas: el libro tiene apuntes */
.flag {
  position: absolute; top: -8px; width: 4px; height: 10px; margin-left: -2px;
  transform: translateZ(var(--z)); border-radius: 1px 1px 0 0; pointer-events: none;
}
/* Cinta de raso de los favoritos, asomando por la cabeza del libro */
.ribbon {
  position: absolute; top: -9px; right: 22%; width: 4px; height: 12px;
  transform: translateZ(calc(var(--d) * -0.25));
  background: linear-gradient(90deg, #8a6a12, #e8c457 50%, #9b7616);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%);
}
</style>
