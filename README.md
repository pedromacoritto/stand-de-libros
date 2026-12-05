# Stand de libros

Estantería virtual: tu pared con muebles de libros, mostrando el lomo de cada libro, con estilos de habitación (moderno, rústico, clásico…).

## Stack

- Ruby on Rails 8 + PostgreSQL
- Inertia.js + Vue 3 + Vite (sin API separada)
- Autenticación integrada de Rails 8
- Despliegue con Kamal

## Desarrollo

Requisitos: Ruby (ver `.ruby-version`), Node 22, PostgreSQL.

```bash
bin/setup        # instala gemas y paquetes npm, prepara la base de datos
bin/dev          # arranca Rails y Vite en http://localhost:3000
bin/rails test   # tests
```

## Estado

Fase 1 (base): registro, login, recuperación de contraseña y selector de estilo.
Fase 2: libros en las baldas (búsqueda por título, autor o ISBN; lomos con medidas reales o estimadas; estilo guardado en el perfil).
Fase 3: panel del libro (estado, progreso, favorito, valoración, nota) y arrastrar entre baldas.
Fase 4: varias paredes, foto del lomo, enlace público de solo lectura e importación desde Goodreads.

## Búsqueda de libros

La búsqueda usa Google Books y, si no hay resultados, Open Library. Sin API key Google Books comparte una cuota muy pequeña, así que conviene crear una en Google Cloud (API "Books API") y definir `GOOGLE_BOOKS_API_KEY` (o `google_books.api_key` en las credenciales de Rails).
