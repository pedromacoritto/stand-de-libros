<script setup>
// Los muebles de la pared en las vistas ilustrada y 2.5D: módulos en fila, el altillo encima
// (con su suelo, barandilla y escalera), la vitrina de favoritos y la escalera corrediza.
// La fila entera se escala para caber en pantalla; sin altillo ni extras se ve igual que antes.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Bookcase from '../Bookcase.vue'
import Bookcase3D from '../real/Bookcase3D.vue'
import Showcase from './Showcase.vue'

const props = defineProps({
  bookcases: { type: Array, required: true },
  realistic: { type: Boolean, default: false },
  decor: { type: Array, default: () => [] },
  favorites: { type: Array, default: () => [] },
  readonly: { type: Boolean, default: false },
  // Alto que ocupan la barra de arriba, el suelo y los márgenes (px)
  reserve: { type: Number, default: 260 },
})
const emit = defineEmits(['add', 'select', 'move'])

const ground = computed(() => props.bookcases.filter((bc) => !bc.tier))
const loft = computed(() => props.bookcases.filter((bc) => bc.tier === 1))
const showcase = computed(() => props.decor.includes('vitrina'))
const ladder = computed(() => props.decor.includes('escalera'))
const CaseComponent = computed(() => (props.realistic ? Bookcase3D : Bookcase))

const inner = ref(null)
const scale = ref(1)
const natural = ref({ w: 660, h: 600 })
let observer = null
function fit() {
  const el = inner.value
  if (!el) return
  natural.value = { w: el.offsetWidth, h: el.offsetHeight }
  const availW = window.innerWidth * (props.realistic ? 0.8 : 0.92)
  const availH = Math.max(320, window.innerHeight - props.reserve)
  // Una pared con un solo mueble no se encoge por alto (como siempre: se ve entera bajando la página)
  const byHeight = loft.value.length || ground.value.length > 1 ? availH / el.offsetHeight : 1
  scale.value = Math.min(1, availW / el.offsetWidth, byHeight)
}
onMounted(() => {
  fit()
  observer = new ResizeObserver(fit)
  observer.observe(inner.value)
  window.addEventListener('resize', fit, { passive: true })
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', fit)
})
</script>

<template>
  <div
    class="wall-cases" :class="{ real: realistic, 'has-loft': loft.length }"
    :style="{ '--s': scale, width: `${natural.w * scale}px`, height: `${natural.h * scale}px`, marginLeft: `calc(50% - ${(natural.w * scale) / 2}px)` }"
  >
    <div ref="inner" class="inner">
      <!-- Altillo: un segundo piso sobre los muebles, con su barandilla -->
      <div v-if="loft.length" class="tier loft">
        <div class="cases">
          <component
            :is="CaseComponent" v-for="bc in loft" :key="bc.id" :bookcase="bc" :readonly="readonly" in-row
            @add="emit('add', $event)" @select="emit('select', $event)" @move="emit('move', $event)"
          />
        </div>
        <div class="railing" aria-hidden="true"><span v-for="n in 40" :key="n" class="baluster" /></div>
        <div class="deck" aria-hidden="true" />
      </div>

      <div class="tier ground">
        <div v-if="loft.length" class="stairs" aria-hidden="true">
          <span v-for="n in 9" :key="n" class="step" :style="{ '--i': n }" />
          <span class="stringer" />
        </div>
        <div class="cases">
          <component
            :is="CaseComponent" v-for="bc in ground" :key="bc.id" :bookcase="bc" :readonly="readonly" in-row
            @add="emit('add', $event)" @select="emit('select', $event)" @move="emit('move', $event)"
          />
          <!-- Escalera corrediza: barra de latón sobre los muebles y la escalera apoyada en el último -->
          <div v-if="ladder" class="ladder-rail" aria-hidden="true" />
          <div v-if="ladder" class="ladder" aria-hidden="true">
            <span class="rail-l" /><span class="rail-r" />
            <span v-for="n in 8" :key="n" class="rung" :style="{ '--i': n }" />
          </div>
        </div>
        <Showcase v-if="showcase" :books="favorites" :realistic="realistic" @select="emit('select', $event)" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* La caja ocupa lo que ocupa la fila ya escalada; la fila se escala desde abajo (apoyada en el suelo) */
.wall-cases {
  position: relative; flex: none; align-self: flex-start;
  transform-style: preserve-3d;
  z-index: 2;
}
.inner {
  position: absolute; left: 50%; bottom: 0;
  display: flex; flex-direction: column; align-items: center; width: max-content;
  transform-style: preserve-3d;
  transform-origin: 50% 100%;
  transform: translateX(-50%) scale3d(var(--s), var(--s), var(--s));
}
.tier { position: relative; display: flex; align-items: flex-end; gap: 36px; transform-style: preserve-3d; }
.cases { position: relative; display: flex; align-items: flex-end; gap: 28px; transform-style: preserve-3d; }
.real .cases { gap: 40px; }
/* En la ilustrada, cada mueble tapa el rodapié; en fila basta con la fila */
.wall-cases:not(.real) .ground .cases :deep(.bookcase) { margin-bottom: -10px; }
.wall-cases:not(.real) .loft .cases :deep(.bookcase) { margin-bottom: 0; }

/* ----- Altillo ----- */
.loft { flex-direction: column; align-items: center; gap: 0; margin-bottom: 26px; }
.deck {
  position: relative; width: calc(100% + 120px); height: 30px; pointer-events: none;
  background:
    linear-gradient(to bottom, rgba(255,255,255,.3) 0 2px, transparent 3px, transparent 60%, rgba(0,0,0,.45)),
    var(--grain-h, none) 0 0 / 600px 300px,
    var(--wood-dark, #4a3424);
  box-shadow: 0 16px 22px -10px rgba(0,0,0,.55);
  border-radius: 2px;
}
.real .deck {
  transform: translateZ(170px);
  background:
    linear-gradient(to bottom, rgba(255,255,255,.3) 0 2px, transparent 3px, transparent 60%, rgba(0,0,0,.45)),
    var(--tex-wood-h) 0 0 / 700px auto,
    var(--wood);
  background-blend-mode: normal, overlay, normal;
}
/* Barandilla baja: pasamanos y balaustres finos; deja ver los libros y no se queda con los clics */
.railing {
  position: absolute; left: -60px; right: -60px; bottom: 30px; height: 64px; pointer-events: none;
  display: flex; justify-content: space-between; align-items: flex-end; padding: 0 6px;
  border-top: 7px solid var(--wood-dark, #3a281b);
  border-radius: 3px;
  z-index: 3;
}
.real .railing { transform: translateZ(175px); border-top-color: var(--wood); box-shadow: 0 -1px 0 rgba(255,255,255,.25); }
.baluster { width: 4px; height: 100%; background: linear-gradient(to right, rgba(255,255,255,.25), transparent 40%, rgba(0,0,0,.35)), var(--wood-dark, #3a281b); border-radius: 2px; }
.real .baluster { background: linear-gradient(to right, rgba(255,255,255,.25), transparent 40%, rgba(0,0,0,.35)), var(--wood); }
[data-style="industrial"] .railing, [data-style="moderno"] .railing { border-top-color: #2b2b2b; }
[data-style="industrial"] .baluster, [data-style="moderno"] .baluster { background: #2b2b2b; width: 3px; }

/* Escalera del altillo: peldaños que suben desde el suelo hasta el borde del altillo */
.stairs { position: relative; align-self: stretch; width: 230px; flex: none; pointer-events: none; }
.real .stairs { transform: translateZ(160px); }
.step {
  position: absolute; left: calc((var(--i) - 1) * 24px); bottom: calc((var(--i) - 1) * (100% / 9));
  width: calc(230px - (var(--i) - 1) * 24px); height: calc(100% / 9 + 2px);
  background:
    linear-gradient(to bottom, rgba(255,255,255,.35) 0 2px, transparent 3px, transparent 75%, rgba(0,0,0,.35)),
    var(--grain-h, none) 0 0 / 600px 300px,
    var(--wood, #7a5536);
  box-shadow: inset 0 -1px 0 rgba(0,0,0,.3);
}
.real .step { background: linear-gradient(to bottom, rgba(255,255,255,.35) 0 2px, transparent 3px, transparent 75%, rgba(0,0,0,.35)), var(--tex-wood-h) 0 0 / 700px auto, var(--wood); background-blend-mode: normal, overlay, normal; }
.stringer {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(to top left, transparent calc(50% - 6px), var(--wood-dark, #3a281b) calc(50% - 6px) calc(50% + 6px), transparent calc(50% + 6px));
}
.ground { align-items: flex-end; }

/* ----- Escalera corrediza ----- */
.ladder-rail {
  position: absolute; left: -10px; right: -10px; top: 26px; height: 7px; pointer-events: none; z-index: 4;
  background: linear-gradient(to bottom, #f6dc94, #b58b3a 55%, #6f5420);
  border-radius: 4px; box-shadow: 0 3px 4px rgba(0,0,0,.4);
}
.real .ladder-rail { transform: translateZ(185px); }
.ladder {
  position: absolute; right: 70px; top: 20px; bottom: -6px; width: 92px; pointer-events: none; z-index: 5;
  transform-origin: 50% 0; transform: rotate(-5deg);
}
.real .ladder { transform: translateZ(230px) rotate(-5deg); }
.rail-l, .rail-r {
  position: absolute; top: 0; bottom: 0; width: 11px; border-radius: 3px;
  background: linear-gradient(to right, rgba(255,255,255,.35), transparent 40%, rgba(0,0,0,.4)), #b98a55;
  box-shadow: 2px 4px 8px rgba(0,0,0,.35);
}
.rail-l { left: 0; } .rail-r { right: 0; }
.rung {
  position: absolute; left: 8px; right: 8px; height: 8px; top: calc(var(--i) * 11.5% - 4%);
  background: linear-gradient(to bottom, rgba(255,255,255,.4), #a87a48 40%, rgba(0,0,0,.4)); border-radius: 2px;
}
</style>
