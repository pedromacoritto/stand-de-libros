<script setup>
// Mueble en 3D con CSS: cada balda es un hueco con fondo, laterales, techo y suelo en perspectiva.
// El frente (marco y cantos) está en z = 0 y el fondo toca la pared en z = -depth.
// Los libros siguen siendo una lista plana dentro de VueDraggable, así el arrastre funciona igual.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import BookSpine3D from './BookSpine3D.vue'

const props = defineProps({
  bookcase: { type: Object, required: true },
  readonly: { type: Boolean, default: false },
  // Dentro de una fila de módulos (WallCases): la fila se encarga de centrar y escalar
  inRow: { type: Boolean, default: false },
})
const emit = defineEmits(['add', 'select', 'move'])

const SCALE = 0.55
const CASE_WIDTH = 660
const INNER_WIDTH = 600 // ancho útil de la balda (px)

// En pantallas estrechas el mueble no se encoge (los libros se apelotonarían): se ve "desde más lejos"
const caseScale = ref(1)
// (0.8 y no 1: al estar delante de la pared, la perspectiva lo agranda un poco)
function fit() { caseScale.value = props.inRow ? 1 : Math.min(1, (window.innerWidth * 0.8) / CASE_WIDTH) }
onMounted(() => { fit(); window.addEventListener('resize', fit, { passive: true }) })
onBeforeUnmount(() => window.removeEventListener('resize', fit))

function onEnd(evt) {
  if (evt.from === evt.to && evt.oldIndex === evt.newIndex) return
  emit('move', { id: Number(evt.item.dataset.id), shelfId: Number(evt.to.dataset.shelfId), position: evt.newIndex })
}

// Si a la fila le sobra sitio, el último libro se recuesta sobre el anterior
function leanFor(shelf, index) {
  const books = shelf.books
  if (index !== books.length - 1 || books.length < 3) return 0
  const used = books.reduce((sum, b) => sum + Math.max(9, b.thickness_mm * SCALE) + 1, 0)
  if (INNER_WIDTH - used < 70) return 0
  const prev = books[index - 1]
  const book = books[index]
  // Solo si el de al lado es más alto o casi igual (si no, no tendría dónde apoyarse)
  return prev.height_mm >= book.height_mm - 10 ? 7 + (book.id % 4) : 0
}
</script>

<template>
  <div class="case3d" :class="{ 'in-row': inRow }" :style="{ '--case-scale': caseScale }">
    <div class="wall-shadow" aria-hidden="true" />
    <div class="floor-shadow" aria-hidden="true" />
    <div class="crown" aria-hidden="true"><span class="crown-top" /></div>
    <div class="carcass">
      <div v-for="shelf in bookcase.shelves" :key="shelf.id" class="shelf">
        <div class="cubby" aria-hidden="true">
          <span class="in back" />
          <span class="in left" />
          <span class="in right" />
          <span class="in ceiling" />
          <span class="in bottom" />
        </div>
        <VueDraggable
          v-model="shelf.books" class="books" :data-shelf-id="shelf.id"
          group="books" :disabled="readonly" :animation="180" ghost-class="ghost" :delay="120" :delay-on-touch-only="true"
          @end="onEnd"
        >
          <BookSpine3D
            v-for="(book, i) in shelf.books" :key="book.id" :data-id="book.id" :book="book" :lean="leanFor(shelf, i)"
            @select="$emit('select', book)"
          />
        </VueDraggable>
        <button v-if="!readonly" type="button" class="add" title="Añadir un libro a esta balda" @click="$emit('add', shelf)">+</button>
        <div class="board" aria-hidden="true" />
      </div>
    </div>
    <div class="plinth" aria-hidden="true" />
    <div class="front-light" aria-hidden="true" />
  </div>
</template>

<style scoped>
/*
 * Madera = color (--wood) + textura de veta en gris con overlay + sombreado.
 * Nada de filter, opacity ni overflow en la cadena 3D: aplanarían la escena.
 */
.case3d {
  --depth: 150px;
  --side: 18px;
  --board: 16px;
  position: relative;
  flex: none;
  width: 660px;
  /* centrado aunque no quepa (align-items: center lo empujaría hacia la derecha) */
  align-self: flex-start;
  margin-left: calc(50% - 330px);
  transform-style: preserve-3d;
  transform-origin: 50% 100%;
  transform: translateZ(var(--depth)) scale3d(var(--case-scale, 1), var(--case-scale, 1), var(--case-scale, 1));
  /* El marco está delante de los libros: que no se quede con los clics */
  pointer-events: none;
}

.case3d.in-row { align-self: auto; margin-left: 0; }

/* Sombra que el mueble proyecta en la pared, alejándose de la luz */
.wall-shadow {
  position: absolute; inset: -60px -140px 0 -140px; pointer-events: none;
  /* justo detrás del fondo del mueble, sobre la pared */
  transform: translateZ(calc(var(--depth) * -1 - 1px)) translateX(var(--shadow-x, 26px));
  background: rgba(0,0,0,.4);
  /* bordes difusos sin filter: blur (que costaría en cada fotograma) */
  --fade-x: linear-gradient(to right, transparent, #000 110px, #000 calc(100% - 110px), transparent);
  --fade-y: linear-gradient(transparent, #000 90px);
  -webkit-mask-image: var(--fade-x), var(--fade-y);
  -webkit-mask-composite: source-in;
  mask-image: var(--fade-x), var(--fade-y);
  mask-composite: intersect;
}
/* Sombra de contacto en el suelo */
.floor-shadow {
  position: absolute; left: -30px; right: -30px; top: 100%; height: calc(var(--depth) + 40px); pointer-events: none;
  transform-origin: top center;
  transform: translateZ(calc(var(--depth) * -1)) rotateX(90deg);
  background:
    linear-gradient(to bottom, rgba(0,0,0,.55), rgba(0,0,0,.4) 70%, transparent),
    linear-gradient(90deg, transparent, rgba(0,0,0,.3) 8%, rgba(0,0,0,.3) 92%, transparent);
  border-radius: 6px;
}

.crown {
  position: relative; height: 22px; margin: 0 -10px;
  transform-style: preserve-3d;
  border-radius: 2px;
  background:
    linear-gradient(to bottom, rgba(255,255,255,.22) 0 2px, rgba(0,0,0,.05) 3px, transparent 40%, rgba(0,0,0,.25) 80%, rgba(0,0,0,.5)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood);
  background-blend-mode: normal, overlay, normal;
}
.carcass {
  position: relative;
  padding: 0 var(--side);
  transform-style: preserve-3d;
}
/* Montantes laterales del frente (el centro queda abierto para ver el interior) */
.carcass::before, .carcass::after {
  content: ''; position: absolute; top: 0; bottom: 0; width: var(--side);
  transform: translateZ(1px);
  background:
    linear-gradient(to right, rgba(255,255,255,.18), transparent 25%, transparent 70%, rgba(0,0,0,.3)),
    var(--tex-wood-v) 0 0 / auto 900px,
    var(--wood);
  background-blend-mode: normal, overlay, normal;
}
.carcass::before { left: 0; }
.carcass::after { right: 0; background-position: 0 0, -40px 0, 0 0; }

.shelf {
  position: relative;
  height: 142px;
  display: flex; align-items: flex-end;
  padding: 0 6px var(--board);
  transform-style: preserve-3d;
}

/* El hueco: cinco caras alrededor de la abertura */
.cubby { position: absolute; inset: 0 0 var(--board) 0; transform-style: preserve-3d; pointer-events: none; }
.in { position: absolute; display: block; backface-visibility: visible; }
.back {
  inset: 0;
  transform: translateZ(calc(var(--depth) * -1));
  background:
    /* oclusión ambiental en las esquinas y sombra de la balda de arriba */
    linear-gradient(to bottom, rgba(0,0,0,.7), rgba(0,0,0,.4) 22%, rgba(0,0,0,.18) 50%, rgba(0,0,0,.12) 85%, rgba(0,0,0,.4)),
    linear-gradient(to right, rgba(0,0,0,.45), transparent 12%, transparent 88%, rgba(0,0,0,.45)),
    var(--tex-wood-back) 0 0 / 1200px auto,
    var(--wood-back);
  background-blend-mode: normal, normal, soft-light, normal;
}
.left, .right {
  top: 0; bottom: 0; width: var(--depth);
  background:
    linear-gradient(to right, rgba(0,0,0,.1), rgba(0,0,0,.5)),
    linear-gradient(to bottom, rgba(0,0,0,.55), rgba(0,0,0,.15) 30%, transparent 70%, rgba(0,0,0,.3)),
    var(--tex-wood-h) 0 0 / 600px auto,
    var(--wood);
  background-blend-mode: normal, normal, overlay, normal;
}
.left { left: 0; transform-origin: left center; transform: rotateY(90deg); }
.right { right: 0; transform-origin: right center; transform: rotateY(-90deg); }
/* La pared lateral que mira a la ventana recibe más luz */
.left { background-color: color-mix(in srgb, var(--wood) 85%, #fff); }
.ceiling {
  left: 0; right: 0; top: 0; height: var(--depth);
  transform-origin: top center; transform: rotateX(-90deg);
  background:
    linear-gradient(to bottom, rgba(0,0,0,.35), rgba(0,0,0,.7)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood-dark);
  background-blend-mode: normal, overlay, normal;
}
.bottom {
  left: 0; right: 0; bottom: 0; height: var(--depth);
  transform-origin: bottom center; transform: rotateX(90deg);
  background:
    linear-gradient(to top, rgba(255,255,255,.06), rgba(0,0,0,.08) 25%, rgba(0,0,0,.4) 80%, rgba(0,0,0,.6)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood);
  background-blend-mode: normal, overlay, normal;
}

/* Canto frontal de la balda */
.board {
  position: absolute; left: 0; right: 0; bottom: 0; height: var(--board); pointer-events: none;
  transform: translateZ(1px);
  background:
    linear-gradient(to bottom, rgba(255,255,255,.35) 0 1px, rgba(255,255,255,.1) 2px, transparent 35%, rgba(0,0,0,.18) 80%, rgba(0,0,0,.45)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood);
  background-blend-mode: normal, overlay, normal;
  box-shadow: 0 3px 4px -2px rgba(0,0,0,.45);
}

.books {
  pointer-events: auto;
  position: relative;
  flex: 1; min-width: 0; height: 100%;
  display: flex; align-items: flex-end; gap: 1px;
  padding-top: 12px;
  transform-style: preserve-3d;
  /*
   * Los libros quedan un poco por detrás del canto de la balda. Se mueve la lista entera
   * (no cada libro) para que libros y lista estén en el mismo plano: así el clic y el
   * arrastre llegan al libro y no a la lista que tiene delante.
   */
  transform: translateZ(-5px);
}
.books :deep(.ghost) { opacity: .35; }

.plinth {
  height: 30px; margin: 0 -2px;
  background:
    linear-gradient(to bottom, rgba(0,0,0,.45), rgba(255,255,255,.12) 10%, transparent 30%, rgba(0,0,0,.35)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood-dark);
  background-blend-mode: normal, overlay, normal;
}
/* Luz global sobre el frente: más oscuro lejos de la ventana */
.front-light {
  position: absolute; inset: 0 0 0 0; pointer-events: none;
  transform: translateZ(2px);
  background: linear-gradient(var(--light-angle, 100deg), transparent 30%, rgba(0,0,0,.22));
}

.add {
  pointer-events: auto;
  position: relative; z-index: 2;
  flex: none; align-self: center; margin-left: 8px;
  width: 28px; height: 28px; border-radius: 50%;
  border: 1px dashed rgba(255,255,255,.7); background: rgba(0,0,0,.25);
  color: #fff; font-size: 18px; line-height: 1; cursor: pointer;
  transform: translateZ(3px);
  opacity: .5; transition: opacity .15s;
}
.shelf:hover .add, .add:focus-visible { opacity: 1; }

</style>
