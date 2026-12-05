<script setup>
defineProps({ shelves: { type: Number, default: 4 } })
</script>

<template>
  <div class="bookcase">
    <div v-for="n in shelves" :key="n" class="shelf">
      <slot :shelf="n" />
    </div>
  </div>
</template>

<style scoped>
.bookcase {
  width: min(560px, 90vw);
  padding: 14px 14px 0;
  background: var(--wood-dark);
  border-radius: 4px 4px 0 0;
  box-shadow: 0 20px 40px var(--shelf-shadow);
}
.shelf {
  height: clamp(90px, 15vh, 140px);
  margin-bottom: 14px;
  display: flex; align-items: flex-end; gap: 2px; padding: 0 10px;
  background: linear-gradient(to bottom, rgba(0,0,0,.25), rgba(0,0,0,.05) 30%, transparent), var(--wood);
  border-bottom: 10px solid var(--wood-dark);
  box-shadow: inset 0 -6px 10px var(--shelf-shadow);
}
</style>
