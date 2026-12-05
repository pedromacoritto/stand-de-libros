<script setup>
import { Head, Link, useForm } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import AuthCard from '../../components/AuthCard.vue'

const form = useForm({ email_address: '', password: '', password_confirmation: '' })
const submit = () => form.post('/registration', {
  onFinish: () => form.reset('password', 'password_confirmation'),
})
const firstError = (field) => [].concat(form.errors[field] || [])[0]
</script>

<template>
  <Head title="Crear cuenta" />
  <AppLayout>
    <AuthCard title="Crea tu estantería">
      <form @submit.prevent="submit">
        <label>Email
          <input v-model="form.email_address" type="email" autocomplete="username" required autofocus />
          <span v-if="firstError('email_address')" class="error">Email {{ firstError('email_address') }}</span>
        </label>
        <label>Contraseña (mínimo 8 caracteres)
          <input v-model="form.password" type="password" autocomplete="new-password" required maxlength="72" />
          <span v-if="firstError('password')" class="error">Contraseña {{ firstError('password') }}</span>
        </label>
        <label>Repite la contraseña
          <input v-model="form.password_confirmation" type="password" autocomplete="new-password" required maxlength="72" />
          <span v-if="firstError('password_confirmation')" class="error">Confirmación {{ firstError('password_confirmation') }}</span>
        </label>
        <button type="submit" :disabled="form.processing">Crear cuenta</button>
      </form>
      <p class="alt">¿Ya tienes cuenta? <Link href="/session/new">Entra</Link></p>
    </AuthCard>
  </AppLayout>
</template>
