<script setup>
// Escena de la habitación: pared con textura, zócalo, suelo en perspectiva y luz.
// Todo con CSS (transform/opacity/gradientes), sin WebGL.
defineProps({ styleName: { type: String, required: true }, fullHeight: { type: Boolean, default: false } })
</script>

<template>
  <section class="room" :class="{ full: fullHeight }" :data-style="styleName">
    <div class="wall">
      <div class="wall-light" aria-hidden="true" />
      <div class="wall-content">
        <slot />
      </div>
    </div>
    <div class="baseboard" aria-hidden="true" />
    <div class="floor" aria-hidden="true"><div class="floor-plane" /></div>
    <div class="vignette" aria-hidden="true" />
    <slot name="overlay" />
  </section>
</template>

<style scoped>
.room {
  position: relative;
  min-height: calc(100vh - 60px);
  display: flex; flex-direction: column;
  overflow: hidden;
  isolation: isolate;
}
.room.full { min-height: 100vh; }

.wall {
  position: relative; flex: 1;
  display: flex; flex-direction: column;
  background-color: var(--wall);
  background-image: var(--wall-pattern), var(--wall-texture);
  background-size: auto, var(--wall-texture-size);
  transition: background-color .4s ease;
}
/* Luz de ventana: un haz suave que entra en diagonal + sombra hacia el techo */
.wall-light {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 55% 75% at var(--light-x) 30%, var(--light), transparent 70%),
    linear-gradient(to bottom, var(--ambient), transparent 30%, transparent 75%, rgba(0,0,0,.12));
  mix-blend-mode: soft-light;
}
.wall-content {
  position: relative; flex: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  padding-top: 4rem;
  z-index: 2;
}

.baseboard {
  position: relative; z-index: 1;
  height: 18px;
  background:
    linear-gradient(to bottom, rgba(255,255,255,.35) 0 2px, transparent 2px 4px, rgba(0,0,0,.08) 4px, transparent 60%, rgba(0,0,0,.25)),
    var(--baseboard);
  box-shadow: 0 -2px 6px rgba(0,0,0,.12);
}

/* Suelo: un plano inclinado con perspectiva real */
.floor {
  position: relative; height: 76px;
  perspective: 260px; perspective-origin: 50% 0;
  background: var(--floor);
}
.floor-plane {
  position: absolute; left: -50%; right: -50%; top: 0; height: 420px;
  transform-origin: top center; transform: rotateX(72deg);
  background-color: var(--floor);
  background-image: var(--planks);
  background-size: var(--floor-size);
  transition: background-color .4s ease;
}
/* Oscurece el suelo cerca de la pared (sombra de contacto) y aclara hacia el espectador */
.floor::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(to bottom, rgba(0,0,0,.35), transparent 45%, rgba(255,255,255,.06));
}

.vignette {
  position: absolute; inset: 0; pointer-events: none; z-index: 1;
  background: radial-gradient(ellipse 85% 80% at 50% 45%, transparent 60%, rgba(0,0,0,.28));
}
</style>
