<script setup>
defineProps({ title: String })
</script>

<template>
  <div class="auth">
    <div class="auth-card">
      <h1>{{ title }}</h1>
      <slot />
    </div>
  </div>
</template>

<style>
.auth { display: grid; place-items: center; min-height: calc(var(--vh) - var(--topbar-h)); padding: 1rem; }
.auth-card {
  width: 100%; max-width: 380px; background: #fff; padding: 2rem;
  border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.08);
}
.auth-card h1 { margin-top: 0; font-size: 1.5rem; }
.auth-card form { display: grid; gap: 0.9rem; }
.auth-card label { display: grid; gap: 0.3rem; font-size: 0.9rem; }
.auth-card input {
  padding: 0.6rem 0.7rem; border: 1px solid #d6d0c6; border-radius: 8px; font: inherit;
}
.auth-card button {
  padding: 0.7rem; border: 0; border-radius: 8px; background: #2f6f6a; color: #fff;
  font: inherit; font-weight: 600; cursor: pointer;
}
.auth-card button:disabled { opacity: 0.6; }
.auth-card .error { color: #8a2a1c; font-size: 0.85rem; }
.auth-card .alt { margin-bottom: 0; font-size: 0.9rem; text-align: center; }
</style>
