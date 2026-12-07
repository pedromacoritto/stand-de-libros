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

### Lomos automáticos

Al añadir un libro se genera su lomo a partir de la portada (`SpineDesigner`, en segundo plano con `SpineDesignJob`): color de fondo, tinta del título sacada de la propia portada si se lee bien, color de acento, franjas de cabecera y pie si la portada las tiene, y la editorial al pie (su nombre o su inicial como sello si no cabe). Las tres escenas (ilustrada, realista 2.5D y 3D) dibujan el mismo diseño. La foto del lomo subida por el usuario sigue teniendo prioridad.

Para generar los lomos de los libros que ya estaban en la base de datos:

```bash
bin/rails lomos:generar            # solo los que no tienen lomo generado
FORZAR=1 bin/rails lomos:generar   # todos otra vez
```

## Pendiente

- **Ver la tapa al pasar el ratón por un lomo.** Propuesta: tras un instante con el ratón encima, el libro sale un poco de la balda y gira para enseñar la portada (en 3D de verdad en la vista 3D, con CSS 3D en la 2.5D), con una ficha pequeña al lado: título, autor, estado y progreso. Sin bloquear el clic ni el arrastre. En móvil, con una pulsación larga.
- Notas y progreso de lectura dentro del panel del libro (página actual, citas, reseña).
- App instalable (PWA) que funcione sin conexión.
- Iluminación horneada de verdad en la vista 3D (mapas de luz calculados por estilo). Por ahora la oclusión va "horneada" a mano con planos de sombra suave (suelo, pared y fondo de cada hueco, en `three/joinery.js`).
- **Progresión por niveles de lectura.** Se empieza con un solo estante y, al terminar libros o cumplir metas (reto anual, rachas, géneros o autores nuevos), se desbloquean más baldas, módulos, paredes enteras, decoración, la escalera corrediza y hasta un altillo o segundo piso con escalera. Cada hito puede abrir una zona especial (vitrina de favoritos, rincón de lectura). Ideas para que no frustre: modo libre opcional para quien quiera todo desde el principio, recompensas solo cosméticas y nunca impedir guardar un libro (lo que no cabe va a la pila del suelo).

## Búsqueda de libros

La búsqueda usa Google Books y, si no hay resultados, Open Library. Sin API key Google Books comparte una cuota muy pequeña, así que conviene crear una en Google Cloud (API "Books API") y definir `GOOGLE_BOOKS_API_KEY` (o `google_books.api_key` en las credenciales de Rails).
