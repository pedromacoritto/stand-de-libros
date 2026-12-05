<script setup>
import { Head, Link, useForm } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import AuthCard from '../../components/AuthCard.vue'

const form = useForm({ email_address: '' })
const submit = () => form.post('/passwords')
</script>

<template>
  <Head title="Recuperar contraseña" />
  <AppLayout>
    <AuthCard title="¿Olvidaste tu contraseña?">
      <form @submit.prevent="submit">
        <label>Email
          <input v-model="form.email_address" type="email" autocomplete="username" required autofocus />
        </label>
        <button type="submit" :disabled="form.processing">Enviarme instrucciones</button>
      </form>
      <p class="alt"><Link href="/session/new">Volver a entrar</Link></p>
    </AuthCard>
  </AppLayout>
</template>
