<script setup>
import { Head, Link, useForm } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import AuthCard from '../../components/AuthCard.vue'

const form = useForm({ email_address: '', password: '' })
const submit = () => form.post('/session', { onFinish: () => form.reset('password') })
</script>

<template>
  <Head title="Entrar" />
  <AppLayout>
    <AuthCard title="Entrar">
      <form @submit.prevent="submit">
        <label>Email
          <input v-model="form.email_address" type="email" autocomplete="username" required autofocus />
        </label>
        <label>Contraseña
          <input v-model="form.password" type="password" autocomplete="current-password" required maxlength="72" />
        </label>
        <button type="submit" :disabled="form.processing">Entrar</button>
      </form>
      <p class="alt"><a href="/passwords/new">¿Olvidaste tu contraseña?</a></p>
      <p class="alt">¿No tienes cuenta? <Link href="/registration/new">Crea una</Link></p>
    </AuthCard>
  </AppLayout>
</template>
