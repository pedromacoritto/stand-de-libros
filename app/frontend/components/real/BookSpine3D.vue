<script setup>
// Libro en 3D con CSS: lomo al frente, bloque de páginas arriba y tapa lateral.
// Cada libro tiene una "encuadernación" estable (según su id) para que la balda no parezca repetida.
import { computed } from 'vue'
import { bindingFor, spineInk, mixHex, isLight } from './spine.js'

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
const color = computed(() => {
  const base = props.book.spine_color || '#7a6a58'
  return props.book.status === 'abandonado' ? mixHex(base, '#8a8780', 0.6) : base
})

// Títulos dorados a fuego solo en tela o piel oscuras
const gilt = computed(() => ['cloth', 'leather'].includes(binding.value.kind) && !isLight(color.value))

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
    '--ink': spineInk(color.value, binding.value.kind),
    // Al inclinarse se apoya en su esquina inferior izquierda y deja hueco abajo
    '--lean': `${props.lean}deg`,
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
    type="button" class="book3d" :class="[binding.kind, { gilt, photo: !!book.spine_photo_url, leaning: !!lean, favorite: book.favorite }]"
    :data-status="book.status" :style="style" :title="`${book.title}${book.authors?.[0] ? ' · ' + book.authors[0] : ''}`"
    @click="$emit('select', book)"
  >
    <span class="face spine">
      <template v-if="!book.spine_photo_url">
        <span v-if="binding.bands" class="bands" aria-hidden="true" />
        <span class="title" :class="{ horizontal: horizontalTitle, upper: binding.upper }">{{ book.title }}</span>
        <span v-if="author && width >= 15" class="author">{{ author }}</span>
      </template>
      <span class="sheen" aria-hidden="true" />
      <span v-if="book.status === 'leido'" class="sticker" aria-hidden="true" />
    </span>
    <span class="face top" aria-hidden="true" />
    <span class="face side" aria-hidden="true" />
    <span v-if="book.status === 'leyendo'" class="bookmark" aria-hidden="true" />
    <span v-if="book.favorite" class="ribbon" aria-hidden="true" />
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
}
.book3d.leaning { transform: rotate(calc(var(--lean) * -1)); }
/* Sacar el libro de la balda: hacia el espectador y un poco hacia arriba */
.book3d:hover, .book3d:focus-visible {
  transform: translateZ(30px) translateY(-6px);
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

.title, .author {
  position: relative;
  writing-mode: vertical-rl; transform: rotate(180deg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  /* tinta impresa: un poco de relieve, sin brillo plano */
  text-shadow: 0 1px 0 rgba(0,0,0,.25);
}
.title { flex: 1; min-height: 0; margin: 12px 0 6px; text-align: center; font-size: 10.5px; font-weight: 600; letter-spacing: .03em; }
.title.upper { text-transform: uppercase; font-size: 9.5px; letter-spacing: .08em; }
.title.horizontal { writing-mode: horizontal-tb; transform: none; white-space: normal; text-align: center; line-height: 1.15; padding: 0 3px; font-size: 9.5px; }
.author { font-size: 8.5px; opacity: .85; max-height: 30%; margin-bottom: 12%; }
.gilt .title, .gilt .author {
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

/* Marcapáginas de papel asomando por arriba (estado "leyendo") */
.bookmark {
  position: absolute; top: -13px; left: 18%; width: max(5px, 55%); height: 16px;
  transform: translateZ(calc(var(--d) * -0.45));
  background: linear-gradient(90deg, #efe6cf, #fffaf0 40%, #d9cfb4);
  border-radius: 1px 1px 0 0;
}
/* Cinta de raso de los favoritos, asomando por la cabeza del libro */
.ribbon {
  position: absolute; top: -9px; right: 22%; width: 4px; height: 12px;
  transform: translateZ(calc(var(--d) * -0.25));
  background: linear-gradient(90deg, #8a6a12, #e8c457 50%, #9b7616);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%);
}
</style>
