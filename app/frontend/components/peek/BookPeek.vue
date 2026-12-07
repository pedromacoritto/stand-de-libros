<script setup>
// Libro sacado de la balda (vistas ilustrada y 2.5D): una copia en CSS 3D del libro sale de donde está
// el lomo, crece y gira para enseñar la tapa, con la ficha al lado. No recibe el ratón: el clic y el
// arrastre siguen llegando al lomo de verdad, que queda invisible mientras tanto.
import { computed, ref, watch } from 'vue'
import PeekCard from './PeekCard.vue'
import { peekState, finishPeek } from './peek.js'
import { spineDesign } from '../real/spine.js'

defineProps({ readonly: { type: Boolean, default: false } })

const ANGLE = 52 // grados que gira para enseñar la tapa
const CARD_W = 220
const GAP = 16

const coverOk = ref(true)
watch(() => peekState.key, () => { coverOk.value = true })

const book = computed(() => peekState.book)
const design = computed(() => (book.value ? spineDesign(book.value) : null))
const author = computed(() => (book.value?.authors || [])[0] || '')
const surname = computed(() => author.value.split(' ').slice(-1)[0])

const layout = computed(() => {
  if (!book.value) return null
  // En el móvil el contenido ancho puede ensanchar el viewport de diseño: manda lo que se ve
  const vw = Math.min(window.innerWidth, window.visualViewport?.width || Infinity)
  const vh = Math.min(window.innerHeight, window.visualViewport?.height || Infinity)
  const { x, y } = peekState.rect
  // Medidas del lomo en pantalla (los tumbados de la pila se miden al revés)
  const sw = peekState.lying ? peekState.size.h : peekState.size.w
  const sh = peekState.lying ? peekState.size.w : peekState.size.h
  const narrow = vw < 600
  // Alto de la tapa ya fuera: grande para leerla, sin pasarse en pantallas bajas
  const H = Math.round(Math.max(narrow ? 160 : 190, Math.min(narrow ? 0.3 * vh : 0.42 * vh, narrow ? 230 : 300)))
  const s = H / Math.max(20, sh)
  const W = sw * s
  const D = H * 0.68
  const rad = (ANGLE * Math.PI) / 180
  // Ancho que ocupa ya girado (con un margen por la perspectiva, que lo agranda un poco)
  const seen = (D * Math.sin(rad) + W * Math.cos(rad)) * 1.1
  const side = seen + GAP + CARD_W + 20 <= vw
  let right = x + seen / 2 + GAP + CARD_W + 12 <= vw
  let cx
  if (side) {
    cx = right
      ? Math.min(Math.max(x, seen / 2 + 12), vw - 12 - CARD_W - GAP - seen / 2)
      : Math.max(Math.min(x, vw - seen / 2 - 12), 12 + CARD_W + GAP + seen / 2)
  } else {
    cx = Math.min(Math.max(x, seen / 2 + 12), vw - seen / 2 - 12)
  }
  // Sube un poco, como al sacarlo de la balda, sin salirse de la pantalla
  const cardBelow = !side
  const room = cardBelow ? 170 : 0
  const cy = Math.min(Math.max(y - sh * 0.15, H / 2 + 12), vh - H / 2 - 12 - room)
  let card
  if (side) {
    card = {
      left: right ? cx + seen / 2 + GAP : cx - seen / 2 - GAP - CARD_W,
      top: Math.min(Math.max(cy - H / 2 + 8, 10), vh - 190),
    }
  } else {
    right = false
    card = { left: Math.min(Math.max(cx - CARD_W / 2, 10), vw - CARD_W - 10), top: cy + H / 2 + 14 }
  }
  return {
    vars: {
      '--w': `${W}px`, '--h': `${H}px`, '--d': `${D}px`,
      '--s0': (1 / s).toFixed(4),
      '--dx': `${cx - x}px`, '--dy': `${cy - y}px`,
      '--rz0': peekState.lying ? '-90deg' : '0deg',
      '--ry': `${-ANGLE}deg`, // en CSS, girar en negativo trae al frente la cara derecha
      '--fs': `${Math.max(7, Math.min(W * 0.42, H * 0.06))}px`,
      '--bg': design.value.bg, '--ink': design.value.ink, '--accent': design.value.accent,
      '--head': design.value.head || 'transparent', '--foot': design.value.foot || 'transparent',
      '--foot-ink': design.value.footInk || design.value.ink,
      left: `${x - W / 2}px`, top: `${y - H / 2}px`, width: `${W}px`, height: `${H}px`,
    },
    origin: `${x}px ${y}px`,
    card: { left: `${card.left}px`, top: `${card.top}px` },
    cardFrom: side ? (right ? 'left' : 'right') : 'top',
  }
})

function onAnimationEnd(e) {
  if (e.animationName.includes('peek-out')) finishPeek()
}
</script>

<template>
  <div v-if="book && layout" class="peek-root" :style="{ perspectiveOrigin: layout.origin }" aria-live="polite">
    <div :key="peekState.key" class="pbook" :class="peekState.phase" :style="layout.vars" @animationend="onAnimationEnd">
      <div class="f spine" :class="{ 'has-head': design.head, 'has-foot': design.foot }">
        <span v-if="design.head" class="band head" />
        <span v-if="design.foot" class="band foot" />
        <span class="st">{{ book.title }}</span>
        <span v-if="surname" class="sa">{{ surname }}</span>
      </div>
      <div class="f top" />
      <div class="f cover">
        <img v-if="book.cover_url && coverOk" :src="book.cover_url" alt="" referrerpolicy="no-referrer" @error="coverOk = false" />
        <div v-else class="art">
          <span v-if="design.head" class="band head" />
          <span v-if="design.foot" class="band foot" />
          <span class="rule" />
          <strong>{{ book.title }}</strong>
          <span v-if="author" class="by">{{ author }}</span>
          <span v-if="book.publisher" class="pub">{{ book.publisher }}</span>
        </div>
        <span class="hinge" />
        <span class="gloss" />
      </div>
    </div>
    <PeekCard
      v-if="peekState.phase === 'in'" :key="`c${peekState.key}`" class="pcard" :class="`from-${layout.cardFrom}`"
      :style="layout.card" :book="book" :touch="peekState.touch" :readonly="readonly"
    />
  </div>
</template>

<style scoped>
.peek-root {
  position: fixed; inset: 0; z-index: 40; pointer-events: none;
  perspective: 1600px;
}
.pbook {
  position: absolute;
  transform-style: preserve-3d;
  transform-origin: 50% 50% calc(var(--d) * -0.5);
  font-family: var(--spine-font, Georgia, serif);
}
.pbook.in { animation: peek-in .52s cubic-bezier(.25,.8,.25,1) both; }
.pbook.out { animation: peek-out .3s cubic-bezier(.4,0,.6,1) both; }
/* Primero sale de la balda hacia delante; luego crece y gira para enseñar la tapa */
@keyframes peek-in {
  0% { transform: translate3d(0, 0, 0) scale(var(--s0)) rotateZ(var(--rz0)) rotateX(0deg) rotateY(0deg); }
  30% { transform: translate3d(calc(var(--dx) * .15), calc(var(--dy) * .15 - 6px), 50px) scale(calc(var(--s0) * 1.25)) rotateZ(0deg) rotateX(0deg) rotateY(-8deg); }
  100% { transform: translate3d(var(--dx), var(--dy), 40px) scale(1) rotateZ(0deg) rotateX(-7deg) rotateY(var(--ry)); }
}
@keyframes peek-out {
  0% { transform: translate3d(var(--dx), var(--dy), 40px) scale(1) rotateZ(0deg) rotateX(-7deg) rotateY(var(--ry)); }
  100% { transform: translate3d(0, 0, 0) scale(var(--s0)) rotateZ(var(--rz0)) rotateX(0deg) rotateY(0deg); }
}
@media (prefers-reduced-motion: reduce) {
  .pbook.in { animation-duration: 1ms; }
}

.f { position: absolute; top: 0; backface-visibility: visible; }
/* Lomo: el mismo diseño que en la balda, en grande */
.spine {
  left: 0; width: var(--w); height: var(--h); overflow: hidden;
  background:
    linear-gradient(90deg, rgba(0,0,0,.35), rgba(255,255,255,.12) 30%, rgba(0,0,0,0) 55%, rgba(0,0,0,.4)),
    var(--bg);
  color: var(--ink);
  border-radius: 2px 0 0 2px;
}
.band { position: absolute; left: 0; right: 0; }
.band.head { top: 0; height: 10%; background: var(--head); }
.band.foot { bottom: 0; height: 12.5%; background: var(--foot); }
.st, .sa {
  position: absolute; left: 50%; writing-mode: vertical-rl; transform: translateX(-50%) rotate(180deg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.1;
  font-size: var(--fs); font-weight: 600;
}
.st { top: 11%; bottom: 40%; }
.sa { top: 61%; bottom: 14%; font-weight: 400; font-size: calc(var(--fs) * .8); opacity: .9; }
/* Cantos de las páginas, arriba */
.top {
  left: 0; width: var(--w); height: var(--d);
  transform-origin: top center; transform: rotateX(-90deg);
  background:
    linear-gradient(90deg, var(--bg) 0 3%, transparent 3% 97%, var(--bg) 97%),
    linear-gradient(to bottom, rgba(0,0,0,.08), rgba(0,0,0,.3)),
    repeating-linear-gradient(90deg, rgba(0,0,0,.07) 0 1px, transparent 1px 3px),
    #efe6d2;
}
/* Tapa delantera: a la derecha del lomo, hacia el fondo de la balda */
.cover {
  left: var(--w); width: var(--d); height: var(--h);
  transform-origin: left center; transform: rotateY(90deg);
  background: var(--bg);
  border-radius: 0 3px 3px 0;
  overflow: hidden;
  box-shadow: 0 22px 44px rgba(0,0,0,.35);
}
.cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hinge, .gloss { position: absolute; inset: 0; pointer-events: none; }
/* Bisagra de la tapa y brillo suave de la luz de la habitación */
.hinge { background: linear-gradient(90deg, rgba(0,0,0,.35), rgba(255,255,255,.12) 2.5%, rgba(0,0,0,.18) 5%, transparent 9%); }
.gloss { background: linear-gradient(115deg, rgba(255,255,255,.22), rgba(255,255,255,0) 38%, rgba(0,0,0,0) 70%, rgba(0,0,0,.18)); }
/* Portada dibujada cuando el libro no tiene imagen (o no carga) */
.art {
  position: absolute; inset: 0; color: var(--ink);
  display: flex; flex-direction: column; align-items: center; text-align: center;
  padding: 22% 12% 0; box-sizing: border-box;
  background: radial-gradient(120% 90% at 30% 20%, rgba(255,255,255,.12), transparent 60%), var(--bg);
}
.art .rule { width: 34%; height: 2px; background: var(--accent); margin-bottom: 9%; }
.art strong { font-size: calc(var(--h) * .072); line-height: 1.15; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
.art .by { margin-top: 8%; font-size: calc(var(--h) * .045); opacity: .9; }
.art .pub { position: absolute; bottom: 4%; left: 0; right: 0; font-size: calc(var(--h) * .032); letter-spacing: .08em; text-transform: uppercase; opacity: .8; color: var(--foot-ink); }

.pcard { position: absolute; animation: card-in .28s .26s ease-out both; }
.pcard.from-left { --from: translateX(-10px); }
.pcard.from-right { --from: translateX(10px); }
.pcard.from-top { --from: translateY(-10px); }
@keyframes card-in { from { opacity: 0; transform: var(--from); } to { opacity: 1; transform: none; } }
</style>

<style>
/* El lomo de verdad queda en su sitio (sigue recibiendo el clic y el arrastre) pero sin verse.
   Se ocultan sus caras y no el botón: con opacity o visibility en el botón la escena 2.5D deja de darle el ratón. */
.peek-source { background: transparent !important; box-shadow: none !important; color: transparent !important; text-shadow: none !important; }
.peek-source > *, .peek-source::before, .peek-source::after { opacity: 0 !important; }
</style>
