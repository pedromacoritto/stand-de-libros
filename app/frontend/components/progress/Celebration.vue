<script setup>
// Aviso al subir de nivel o conseguir un logro (llega en el flash tras guardar)
import { ref, watch } from 'vue'
import { Link } from '@inertiajs/vue3'

const props = defineProps({ celebration: { type: Object, default: null } })
const shown = ref(null)
let timer = 0
watch(() => props.celebration, (c) => {
  if (!c) return
  shown.value = c
  clearTimeout(timer)
  timer = setTimeout(() => { shown.value = null }, c.level ? 12000 : 7000)
}, { immediate: true })
</script>

<template>
  <Transition name="pop">
    <aside v-if="shown" class="celebration" role="status" aria-live="polite">
      <button type="button" class="close" aria-label="Cerrar" @click="shown = null">×</button>
      <p v-if="shown.level" class="kicker">¡Nivel {{ shown.level }}!</p>
      <ul v-if="shown.unlocks?.length" class="unlocks">
        <li v-for="u in shown.unlocks" :key="u.level"><strong>{{ u.title }}</strong> <span>{{ u.text }}</span></li>
      </ul>
      <template v-if="shown.achievements?.length">
        <p class="kicker small">{{ shown.achievements.length === 1 ? 'Logro conseguido' : 'Logros conseguidos' }}</p>
        <ul class="achievements">
          <li v-for="a in shown.achievements" :key="a.title"><span class="medal" aria-hidden="true">★</span> <strong>{{ a.title }}</strong> <span>{{ a.text }}</span></li>
        </ul>
      </template>
      <Link href="/progreso" class="more" @click="shown = null">Ver mi progreso</Link>
    </aside>
  </Transition>
</template>

<style scoped>
.celebration {
  position: fixed; z-index: 60; right: 1rem; bottom: 1rem; width: min(360px, calc(100vw - 2rem));
  max-height: 70vh; overflow-y: auto;
  background: #fffdf8; border: 1px solid #ecdcb8; border-radius: 12px; padding: 1rem 1.1rem .9rem;
  box-shadow: 0 18px 40px rgba(60, 40, 10, .28);
}
.kicker { margin: 0 0 .4rem; font-size: 1.15rem; font-weight: 700; color: #8a5a12; }
.kicker.small { font-size: .85rem; margin-top: .6rem; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; font-size: .88rem; }
li span { color: #6b665e; }
li strong { display: block; }
.achievements li { display: grid; grid-template-columns: auto 1fr; column-gap: .5rem; }
.achievements li span:not(.medal) { grid-column: 2; }
.medal { grid-row: span 2; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: linear-gradient(#f3d27a, #c9973a); color: #fff !important; font-size: .9rem; }
.close { position: absolute; top: .4rem; right: .5rem; border: 0; background: none; font-size: 1.3rem; cursor: pointer; color: #8a847a; }
.more { display: inline-block; margin-top: .7rem; font-size: .85rem; color: #2f6f6a; }
.pop-enter-active, .pop-leave-active { transition: transform .35s cubic-bezier(.2,1.4,.4,1), opacity .25s; }
.pop-enter-from, .pop-leave-to { transform: translateY(20px) scale(.96); opacity: 0; }
</style>
