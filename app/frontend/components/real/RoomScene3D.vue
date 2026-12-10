<script setup>
// Habitación "realista 2.5D": pared, suelo y mueble como planos reales en un espacio 3D de CSS.
// Una sola perspectiva para todo (la cámara) y una sola fuente de luz por estilo (la ventana).
// Al mover el ratón la escena gira un par de grados (parallax); solo transform, en la GPU.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  styleName: { type: String, required: true },
  fullHeight: { type: Boolean, default: false },
  decor: { type: Array, default: () => [] },
})

// Lado por el que entra la luz en cada estilo (coincide con --light-x de app.css)
const LIGHT_RIGHT = ['rustico', 'clasico', 'industrial', 'biblioteca', 'senorial']
const lightSide = computed(() => (LIGHT_RIGHT.includes(props.styleName) ? 'right' : 'left'))
const has = (item) => props.decor.includes(item)

const root = ref(null)
let target = { x: 0, y: 0 }
let current = { x: 0, y: 0 }
let frame = 0
let enabled = false
// Si el equipo no llega a ~35 fps moviendo la escena, se apaga el parallax (la vista sigue en 3D, quieta)
let last = 0
let slow = 0
let samples = 0

function tick(now) {
  if (last) {
    samples++
    if (now - last > 28) slow++
    if (samples >= 30) {
      if (slow > 15) {
        enabled = false
        target = { x: 0, y: 0 }
        current = { x: 0, y: 0 }
      }
      samples = slow = 0
    }
  }
  last = now
  current.x += (target.x - current.x) * 0.08
  current.y += (target.y - current.y) * 0.08
  root.value?.style.setProperty('--pan', `${(current.x * 2.4).toFixed(3)}deg`)
  root.value?.style.setProperty('--tilt', `${(current.y * -1.2).toFixed(3)}deg`)
  const done = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001
  frame = done ? 0 : requestAnimationFrame(tick)
  if (done) last = 0
}
function onPointerMove(event) {
  if (!enabled || event.pointerType !== 'mouse' || event.buttons) return
  const rect = root.value.getBoundingClientRect()
  target = { x: (event.clientX - rect.left) / rect.width - 0.5, y: (event.clientY - rect.top) / rect.height - 0.5 }
  if (!frame) frame = requestAnimationFrame(tick)
}
function onPointerLeave() {
  target = { x: 0, y: 0 }
  if (enabled && !frame) frame = requestAnimationFrame(tick)
}
onMounted(() => {
  enabled = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <section
    ref="root" class="room room3d" :class="[{ full: fullHeight }, `light-${lightSide}`]" :data-style="styleName"
    @pointermove="onPointerMove" @pointerleave="onPointerLeave"
  >
    <!--
      Dos capas con la misma cámara y el mismo giro: el fondo (pared y suelo) y el frente (mueble y objetos).
      Separarlas evita que el navegador tenga que ordenar el suelo contra cada cara del mueble,
      que es caro y en algunos motores corta el suelo en trozos.
    -->
    <div class="world backdrop" aria-hidden="true">
      <div class="wall">
        <div class="wall-light" />
        <div v-if="has('lampara')" class="lamp-glow" />
        <div v-if="has('ventana')" class="window">
          <div class="outside" />
          <div class="mullions" />
          <div class="sill" />
        </div>
        <div v-if="has('cuadro')" class="painting"><div class="canvas" /></div>
        <!-- Rodapié pintado en el plano de la pared: un plano que tocara el suelo obligaría a partirlo -->
        <div class="baseboard" />
      </div>
      <div class="floor">
        <div v-if="has('ventana')" class="sun-patch" />
        <div v-if="has('alfombra')" class="rug" />
        <div class="floor-shade" />
      </div>
    </div>

    <div class="world front">
      <div class="content">
        <slot />
      </div>

      <div v-if="has('lampara')" class="lamp" aria-hidden="true">
        <div class="shade" /><div class="pole" /><div class="base" />
      </div>
      <div v-if="has('planta')" class="plant" aria-hidden="true">
        <svg viewBox="0 0 140 230">
          <defs>
            <linearGradient id="leaf-a" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#6fa56a" /><stop offset=".55" stop-color="#2f6b3a" /><stop offset="1" stop-color="#1c4426" />
            </linearGradient>
            <linearGradient id="leaf-b" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#5d9858" /><stop offset=".6" stop-color="#275d31" /><stop offset="1" stop-color="#173a20" />
            </linearGradient>
            <linearGradient id="pot" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stop-color="#cfc8bd" /><stop offset=".35" stop-color="#f4f0e9" /><stop offset=".7" stop-color="#d8d1c6" /><stop offset="1" stop-color="#9c958b" />
            </linearGradient>
          </defs>
          <g stroke="#173a20" stroke-width=".6" stroke-opacity=".5">
            <path d="M70 140 C40 120 14 84 22 40 C46 62 62 100 70 140 Z" fill="url(#leaf-a)" />
            <path d="M70 140 C100 118 126 80 116 34 C92 60 76 100 70 140 Z" fill="url(#leaf-b)" />
            <path d="M70 142 C62 96 58 54 74 6 C88 54 80 98 70 142 Z" fill="url(#leaf-a)" />
            <path d="M70 144 C42 138 14 126 4 100 C32 102 56 118 70 144 Z" fill="url(#leaf-b)" />
            <path d="M70 144 C98 138 126 126 136 104 C108 106 84 120 70 144 Z" fill="url(#leaf-a)" />
            <path d="M70 140 C54 110 40 92 44 66 C58 84 66 108 70 140 Z" fill="url(#leaf-b)" />
            <path d="M70 140 C86 112 98 94 96 70 C82 86 74 110 70 140 Z" fill="url(#leaf-b)" />
          </g>
          <g stroke="#cfe3c4" stroke-opacity=".35" stroke-width=".8" fill="none">
            <path d="M70 140 C52 110 34 76 22 40" /><path d="M70 140 C88 108 106 72 116 34" /><path d="M70 142 C68 96 70 50 74 6" />
          </g>
          <path d="M36 142 H104 L96 222 Q70 228 44 222 Z" fill="url(#pot)" />
          <ellipse cx="70" cy="142" rx="34" ry="5" fill="#3a2a1e" />
          <ellipse cx="70" cy="142" rx="34" ry="5" fill="none" stroke="#e9e4db" stroke-width="2" />
        </svg>
      </div>
    </div>

    <div class="vignette" aria-hidden="true" />
    <div class="grain" aria-hidden="true" />
    <slot name="overlay" />
  </section>
</template>

<style scoped>
/* Texturas fotográficas generadas (script/texturas_realistas.py) */
.room3d {
  --tex-wood-h: url("../../assets/textures/real/wood-h.webp");
  --tex-wood-v: url("../../assets/textures/real/wood-v.webp");
  --tex-wood-back: url("../../assets/textures/real/wood-back.webp");
  --cloth: url("../../assets/textures/real/cloth.webp");
  --tex-floor: url("../../assets/textures/real/floor.webp");
  --wall-tex: url("../../assets/textures/real/plaster.webp");
  --wall-tex-size: 512px;
  --wall-blend: overlay;
  --floor-h: 140px;
  --shadow-x: 46px;
  --light-angle: 100deg;

  position: relative;
  min-height: calc(var(--vh) - var(--topbar-h));
  display: grid;
  overflow: hidden;
  perspective: 1100px;
  perspective-origin: 50% 36%;
  background: #1a1612;
}
.room3d.full { min-height: var(--vh); }
.room3d.light-right { --shadow-x: -46px; --light-angle: 260deg; }

.room3d[data-style="rustico"] { --wall-tex: url("../../assets/textures/real/brick.webp"); --wall-tex-size: 300px; --wall-blend: luminosity; }
.room3d[data-style="clasico"] { --wall-tex: url("../../assets/textures/wallpaper.svg"); --wall-tex-size: auto; --wall-blend: normal; }
.room3d[data-style="nordico"], .room3d[data-style="biblioteca"], .room3d[data-style="senorial"] { --wall-tex: url("../../assets/textures/real/panel-v.webp"); --wall-tex-size: 360px auto; }
.room3d[data-style="industrial"] { --wall-tex: url("../../assets/textures/real/concrete.webp"); --wall-tex-size: 600px; }

.world {
  grid-area: 1 / 1;
  position: relative;
  display: flex; flex-direction: column; justify-content: flex-end; align-items: center;
  padding: 5rem 0 var(--floor-h);
  transform-style: preserve-3d;
  transform-origin: 50% 70% 150px;
  transform: rotateX(var(--tilt, 0deg)) rotateY(var(--pan, 0deg));
  will-change: transform;
}

.wall {
  position: absolute; left: -20%; right: -20%; top: -20%; bottom: var(--floor-h);
  background:
    var(--wall-tex) 0 0 / var(--wall-tex-size),
    var(--wall);
  background-blend-mode: var(--wall-blend), normal;
}
.room3d[data-style="clasico"] .wall { background: var(--wall-tex), var(--plaster), var(--wall); }
.room3d[data-style="rustico"] .wall { background: var(--wall-tex) 0 0 / var(--wall-tex-size); }
.wall-light {
  position: absolute; inset: 0;
  background:
    radial-gradient(ellipse 40% 60% at calc(20% + var(--light-x) * .6) 35%, rgba(255, 245, 225, .22), transparent 70%),
    linear-gradient(var(--light-angle), rgba(255, 240, 215, .1), transparent 40%, rgba(0,0,0,.28)),
    linear-gradient(to bottom, rgba(0,0,0,.35), transparent 25%, transparent 80%, rgba(0,0,0,.25));
}
.baseboard {
  position: absolute; left: 0; right: 0; bottom: 0; height: 20px;
  background:
    linear-gradient(to bottom, rgba(255,255,255,.4) 0 1px, rgba(255,255,255,.12) 2px 4px, rgba(0,0,0,.06) 5px, transparent 50%, rgba(0,0,0,.3)),
    var(--baseboard);
}

/* El suelo es un plano real que sale de la pared hacia la cámara */
.floor {
  position: absolute; left: -40%; right: -40%; top: calc(100% - var(--floor-h)); height: 460px;
  transform-origin: top center; transform: rotateX(90deg);
  transform-style: preserve-3d;
  background:
    var(--tex-floor) 0 0 / 520px auto,
    var(--floor);
  background-blend-mode: overlay, normal;
}
.floor-shade {
  position: absolute; inset: 0;
  transform: translateZ(1px);
  background: linear-gradient(to bottom, rgba(0,0,0,.5), rgba(0,0,0,.15) 20%, transparent 45%, rgba(255,255,255,.04));
}

.content {
  position: relative; align-self: stretch;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  transform-style: preserve-3d;
}

/* Ventana: hueco en la pared con el exterior desenfocado y su luz en el suelo */
.window {
  position: absolute; top: 33%; width: 230px; height: 300px;
  transform-style: preserve-3d;
  background: linear-gradient(135deg, #fbfaf7, #e4e0d8);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.8), inset 0 0 0 3px rgba(0,0,0,.08), 0 0 0 1px rgba(0,0,0,.05), var(--shadow-x) 8px 20px -6px rgba(0,0,0,.35);
  border-radius: 2px;
}
/* Posiciones relativas al centro de la pared (= centro del mueble) */
.light-left .window { left: calc(50% - 690px); }
.light-right .window { right: calc(50% - 690px); }
.outside {
  position: absolute; inset: 14px;
  background:
    radial-gradient(circle at 25% 70%, rgba(80, 120, 70, .85), transparent 30%),
    radial-gradient(circle at 70% 78%, rgba(60, 100, 60, .9), transparent 34%),
    radial-gradient(circle at 50% 95%, rgba(110, 140, 80, .9), transparent 40%),
    radial-gradient(circle at 80% 30%, rgba(255, 255, 255, .7), transparent 25%),
    linear-gradient(to bottom, #a9c8e6, #dbe8f1 60%, #eef1ea);
  box-shadow: inset 0 0 0 6px rgba(0,0,0,.06), inset 8px 8px 18px rgba(0,0,0,.25);
}
.mullions {
  position: absolute; inset: 14px;
  background:
    linear-gradient(90deg, transparent calc(50% - 4px), #f4f2ee calc(50% - 4px), #dcd8d0 calc(50% + 4px), transparent calc(50% + 4px)),
    linear-gradient(transparent calc(48% - 4px), #f4f2ee calc(48% - 4px), #d9d5cc calc(48% + 4px), transparent calc(48% + 4px)),
    linear-gradient(135deg, rgba(255,255,255,.28), transparent 35%, transparent 60%, rgba(255,255,255,.12) 70%, transparent 80%);
}
.sill {
  position: absolute; left: -12px; right: -12px; bottom: -10px; height: 12px;
  background: linear-gradient(to bottom, #fbfaf7, #dcd7ce);
  box-shadow: 0 5px 8px rgba(0,0,0,.3);
}
/* Mancha de sol en el suelo, con la cruz de la carpintería */
.sun-patch {
  position: absolute; top: 40px; width: 300px; height: 420px;
  transform: translateZ(1px) skewX(var(--sun-skew, 28deg));
  background:
    linear-gradient(90deg, transparent calc(50% - 5px), rgba(0,0,0,.25) calc(50% - 5px) calc(50% + 5px), transparent calc(50% + 5px)),
    linear-gradient(transparent calc(48% - 6px), rgba(0,0,0,.25) calc(48% - 6px) calc(48% + 6px), transparent calc(48% + 6px)),
    radial-gradient(ellipse at center, rgba(255, 238, 200, .42), rgba(255, 238, 200, .2) 60%, transparent 75%);
}
.light-left .sun-patch { left: calc(50% - 620px); --sun-skew: -38deg; }
.light-right .sun-patch { right: calc(50% - 620px); }

/* Cuadro con marco de madera, paspartú y reflejo del cristal */
.painting {
  position: absolute; top: 30%; width: 190px; height: 150px;
  padding: 10px;
  background:
    linear-gradient(135deg, rgba(255,255,255,.25), transparent 30%, rgba(0,0,0,.3)),
    var(--tex-wood-h) 0 0 / 300px auto,
    #3b2a1c;
  background-blend-mode: normal, overlay, normal;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.12), inset 0 0 0 3px rgba(0,0,0,.25), var(--shadow-x) 10px 18px -4px rgba(0,0,0,.45);
}
.light-left .painting { right: calc(50% - 640px); }
.light-right .painting { left: calc(50% - 640px); }
.canvas {
  width: 100%; height: 100%; padding: 12px;
  background: #f2eee6;
  box-shadow: inset 2px 2px 4px rgba(0,0,0,.25);
}
.canvas::before {
  content: ''; display: block; width: 100%; height: 100%;
  background:
    linear-gradient(130deg, rgba(255,255,255,.22), transparent 35%),
    url("../../assets/textures/real/painting.webp") center / cover;
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.2);
}

/* Lámpara de pie: pantalla de tela iluminada desde dentro */
.lamp-glow {
  position: absolute; top: 18%; width: 520px; height: 520px;
  background: radial-gradient(circle at center, rgba(255, 205, 130, .55), rgba(255, 190, 110, .2) 40%, transparent 70%);
}
.light-left .lamp-glow { left: calc(50% + 172px); }
.light-right .lamp-glow { right: calc(50% + 172px); }
.lamp {
  position: absolute; bottom: var(--floor-h); width: 96px; height: 400px;
  transform-style: preserve-3d;
  transform: translateZ(70px);
}
.light-left .lamp { right: calc(50% - 330px - 150px); }
.light-right .lamp { left: calc(50% - 330px - 150px); }
.shade {
  position: absolute; top: 0; left: 0; right: 0; height: 84px;
  clip-path: polygon(18% 0, 82% 0, 100% 100%, 0 100%);
  background:
    repeating-linear-gradient(90deg, rgba(0,0,0,.025) 0 2px, transparent 2px 4px),
    linear-gradient(90deg, #c9b48c, #fff3d6 35%, #ffeac0 55%, #b9a37a);
}
.shade::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 10px;
  background: radial-gradient(ellipse at 50% 0, #fffbe8, #ffd98a 60%, transparent 80%);
}
.pole {
  position: absolute; top: 84px; bottom: 10px; left: calc(50% - 2px); width: 4px;
  background: linear-gradient(90deg, #111, #6b6b6b 40%, #1a1a1a);
}
.base {
  position: absolute; bottom: 0; left: calc(50% - 30px); width: 60px; height: 12px; border-radius: 50%;
  background: radial-gradient(ellipse at 40% 30%, #7a7a7a, #1b1b1b 70%);
  box-shadow: 0 4px 6px rgba(0,0,0,.5);
}

.plant {
  position: absolute; bottom: calc(var(--floor-h) - 6px); width: 130px;
  transform: translateZ(50px);
}
.plant svg { display: block; width: 100%; }
.plant::after {
  content: ''; position: absolute; left: 14%; right: 14%; bottom: -2px; height: 12px; border-radius: 50%;
  background: radial-gradient(ellipse, rgba(0,0,0,.5), transparent 70%);
}
.light-left .plant { left: calc(50% - 330px - 165px); }
.light-right .plant { right: calc(50% - 330px - 165px); }

/* Alfombra tejida, en el plano del suelo (perspectiva real) */
.rug {
  position: absolute; left: calc(50% - 380px); width: 760px; top: 175px; height: 260px;
  transform: translateZ(1px);
  border-radius: 3px;
  background:
    linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0)),
    var(--cloth) 0 0 / 48px,
    radial-gradient(ellipse at center, #a84e36 0 30%, #7d3524 31% 33%, #a84e36 34% 55%, #6f2e20 56%),
    #8a3a28;
  background-blend-mode: normal, overlay, normal, normal;
  box-shadow: inset 0 0 0 14px #6f2e20, inset 0 0 0 18px #d9bd88, inset 0 0 0 24px #6f2e20, 0 0 0 2px rgba(0,0,0,.2);
}

/* Grano fino de foto: hace que el conjunto deje de parecer "dibujado" */
.grain {
  position: absolute; inset: 0; pointer-events: none;
  background: url("../../assets/textures/real/grain.webp") 0 0 / 128px;
  opacity: .45;
}
.vignette {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 80% 75% at 50% 45%, transparent 55%, rgba(0,0,0,.38)),
    linear-gradient(var(--light-angle), rgba(255, 240, 220, .05), transparent 45%, rgba(10, 5, 0, .2));
}

@media (max-width: 1100px) {
  .window, .painting, .sun-patch { display: none; }
}
@media (max-width: 900px) {
  .lamp, .plant, .lamp-glow { display: none; }
  .room3d { perspective: 900px; }
}
</style>
