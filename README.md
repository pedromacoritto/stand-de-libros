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

Fase 1 (base): registro, login, recuperación de contraseña y una pared vacía con selector de estilo.
