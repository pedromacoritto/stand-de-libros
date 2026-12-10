// Peticiones JSON para el diario de lectura (apuntes, historial y ritmo), fuera de Inertia
// para no recargar toda la pared cada vez que se escribe una nota.
function csrfToken() {
  return document.querySelector('meta[name="csrf-token"]')?.content
}

export async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken(),
    },
    credentials: 'same-origin',
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error('request failed'), { errors: data.errors || { base: 'No se pudo guardar. Prueba de nuevo.' } })
  return data
}

const dateFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' })
const shortFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })

// "2026-12-17" → "17 de diciembre" (sin desfase de zona horaria)
export function formatDay(iso, short = false) {
  const [y, m, d] = iso.split('-').map(Number)
  return (short ? shortFmt : dateFmt).format(new Date(y, m - 1, d))
}

export function relativeDay(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((today - new Date(y, m - 1, d)) / 86400000)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Ayer'
  return formatDay(iso, true)
}
