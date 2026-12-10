// Nombre accesible de un libro (lectores de pantalla): título, autor, estado y favorito.
// El estado se ve en el lomo (pegatina, marcapáginas) pero hay que decirlo también con palabras.
const STATUS = { por_leer: 'por leer', leyendo: 'leyendo', leido: 'leído', abandonado: 'abandonado' }

export function bookLabel(book) {
  const parts = [book.title]
  if (book.authors?.[0]) parts.push(book.authors[0])
  let status = STATUS[book.status]
  if (book.status === 'leyendo' && book.progress > 0) status += ` (${book.progress} %)`
  if (status) parts.push(status)
  if (book.favorite) parts.push('favorito')
  return parts.join(' · ')
}
