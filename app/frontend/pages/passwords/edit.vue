<script setup>
import { Head, useForm } from '@inertiajs/vue3'
import AppLayout from '../../components/AppLayout.vue'
import AuthCard from '../../components/AuthCard.vue'

const props = defineProps({ token: { type: String, required: true } })
const form = useForm({ password: '', password_confirmation: '' })
const submit = () => form.put(`/passwords/${props.token}`)
</script>

<template>
  <Head title="Nueva contraseña" />
  <AppLayout>
    <AuthCard title="Elige una nueva contraseña">
      <form @submit.prevent="submit">
        <label>Nueva contraseña
          <input v-model="form.password" type="password" autocomplete="new-password" required maxlength="72" />
        </label>
        <label>Repite la contraseña
          <input v-model="form.password_confirmation" type="password" autocomplete="new-password" required maxlength="72" />
        </label>
        <button type="submit" :disabled="form.processing">Guardar</button>
      </form>
    </AuthCard>
  </AppLayout>
</template>
