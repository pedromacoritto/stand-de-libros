<script setup>
// Decoración de la habitación, dibujada en SVG (sin imágenes externas).
// Va en la escena por encima de la pared y por detrás del mueble, salvo la planta y la lámpara.
defineProps({ items: { type: Array, default: () => [] } })
</script>

<template>
  <div class="decor" aria-hidden="true">
    <!-- Ventana con cielo y luz que entra -->
    <svg v-if="items.includes('ventana')" class="ventana" viewBox="0 0 180 250">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#9cc3e6" /><stop offset=".7" stop-color="#dfeaf2" /><stop offset="1" stop-color="#f3efe2" />
        </linearGradient>
        <linearGradient id="frame" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#f7f5f0" /><stop offset="1" stop-color="#d9d4ca" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="172" height="236" rx="3" fill="url(#frame)" />
      <rect x="16" y="16" width="148" height="212" fill="url(#sky)" />
      <path d="M16 170 Q50 150 80 165 T140 158 T164 162 V228 H16 Z" fill="#9db58a" opacity=".8" />
      <ellipse cx="60" cy="60" rx="26" ry="9" fill="#fff" opacity=".8" />
      <ellipse cx="120" cy="90" rx="20" ry="7" fill="#fff" opacity=".7" />
      <rect x="86" y="16" width="8" height="212" fill="url(#frame)" />
      <rect x="16" y="118" width="148" height="8" fill="url(#frame)" />
      <rect x="0" y="236" width="180" height="12" rx="2" fill="#ece8e0" />
      <rect x="0" y="246" width="180" height="4" fill="#000" opacity=".15" />
    </svg>

    <!-- Cuadro enmarcado -->
    <svg v-if="items.includes('cuadro')" class="cuadro" viewBox="0 0 160 120">
      <defs>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#d9b866" /><stop offset=".5" stop-color="#9c7a32" /><stop offset="1" stop-color="#c9a24c" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="160" height="120" fill="url(#gold)" />
      <rect x="10" y="10" width="140" height="100" fill="#f3ecd9" />
      <rect x="18" y="18" width="124" height="84" fill="#e7c9a0" />
      <circle cx="110" cy="42" r="12" fill="#e9874f" />
      <path d="M18 88 L55 52 L80 76 L100 60 L142 92 V102 H18 Z" fill="#5f7a5a" />
      <path d="M18 96 Q70 86 142 98 V102 H18 Z" fill="#3f5a4a" />
    </svg>

    <!-- Lámpara de pie con su halo -->
    <div v-if="items.includes('lampara')" class="lampara">
      <div class="halo" />
      <svg viewBox="0 0 90 330">
        <path d="M18 8 H72 L84 70 H6 Z" fill="#efe2c4" />
        <path d="M18 8 H72 L84 70 H6 Z" fill="url(#shade)" />
        <defs>
          <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#000" stop-opacity=".15" /><stop offset=".5" stop-color="#fff" stop-opacity=".2" /><stop offset="1" stop-color="#000" stop-opacity=".25" />
          </linearGradient>
        </defs>
        <rect x="43" y="70" width="4" height="246" fill="#2d2a26" />
        <ellipse cx="45" cy="320" rx="26" ry="6" fill="#2d2a26" />
        <ellipse cx="45" cy="70" rx="38" ry="4" fill="#fff6d8" opacity=".9" />
      </svg>
    </div>

    <!-- Planta en maceta -->
    <svg v-if="items.includes('planta')" class="planta" viewBox="0 0 120 210">
      <g fill="#3f7a4a">
        <path d="M60 130 C30 110 10 70 20 40 C40 60 55 95 60 130 Z" />
        <path d="M60 130 C90 110 112 70 100 30 C80 55 64 95 60 130 Z" fill="#4c8d55" />
        <path d="M60 130 C55 90 50 50 62 8 C74 50 68 92 60 130 Z" fill="#356a40" />
        <path d="M60 132 C35 125 12 115 4 92 C28 96 48 110 60 132 Z" fill="#4c8d55" />
        <path d="M60 132 C85 126 108 116 116 96 C92 98 72 112 60 132 Z" />
      </g>
      <path d="M30 130 H90 L82 200 H38 Z" fill="#c46f45" />
      <path d="M30 130 H90 L88 145 H32 Z" fill="#a85a35" />
      <path d="M60 130 H90 L82 200 H60 Z" fill="#000" opacity=".12" />
      <ellipse cx="60" cy="203" rx="30" ry="5" fill="#000" opacity=".25" />
    </svg>
  </div>
</template>

<style scoped>
.decor { position: absolute; inset: 0; pointer-events: none; }
.decor svg, .lampara { position: absolute; }
.ventana { width: 170px; left: calc(50% - 330px - 250px); top: 13%; filter: drop-shadow(0 4px 8px rgba(0,0,0,.25)); }
.cuadro { width: 150px; right: calc(50% - 330px - 220px); top: 16%; filter: drop-shadow(2px 6px 6px rgba(0,0,0,.35)); }
.lampara { width: 84px; left: calc(50% - 330px - 120px); bottom: -10px; z-index: 3; }
.lampara svg { position: relative; width: 100%; }
.halo {
  position: absolute; left: 50%; top: 20px; width: 340px; height: 300px; transform: translate(-50%, -30%);
  background: radial-gradient(ellipse at center, rgba(255, 214, 140, .45), transparent 65%);
  mix-blend-mode: screen;
}
.planta { width: 110px; right: calc(50% - 330px - 130px); bottom: -14px; z-index: 3; }
@media (max-width: 1100px) {
  .ventana, .cuadro { display: none; }
}
@media (max-width: 900px) {
  .lampara, .planta { display: none; }
}
</style>
