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

### Ver la tapa

Con el ratón quieto un instante sobre un lomo (unos 0,4 s), el libro sale de la balda, crece y gira para enseñar la portada, con una ficha al lado: título, autor, estado, progreso y valoración. Pasando de un lomo a otro, el siguiente sale enseguida, como hojeando la balda. En el móvil se hace con una pulsación larga (soltar no abre el panel; un toque en el libro sí, y un toque fuera lo devuelve). El clic, el arrastre y el zoom funcionan igual que antes: al pulsar, el libro vuelve a su sitio al instante.

- Vistas ilustrada y 2.5D: `components/peek/` (directiva `v-peek` en los lomos y una copia del libro en CSS 3D, `BookPeek.vue`).
- Vista 3D: dentro del motor (`three/stage.js`, "ver la tapa"). El libro viaja hacia la cámara por su línea de visión, la tapa se pinta en un plano con la portada y el enfoque pasa del mueble al libro.
- La portada se sirve desde `/books/:id/cover` (`CoverFetcher`, solo desde Google Books y Open Library), porque WebGL no puede usar imágenes de otro dominio sin CORS. Sin portada se dibuja una con los colores del lomo.

### Niveles de lectura

- `app/services/progression.rb`: tabla de niveles (XP necesaria y lo que desbloquea), logros y cálculo de XP. El nivel guardado en `users.level` nunca baja y los logros (`achievements`) no se pierden.
- XP: 10 por libro terminado (+1 cada 100 páginas, hasta +10), 3 por libro empezado, 1 por día de lectura (`reading_days`) y lo que dé cada logro.
- `users.progression`: `niveles` (por defecto para cuentas nuevas) o `libre` (todo desbloqueado; las cuentas que ya existían pasan a libre para que su pared no cambie). Se cambia en «Mi progreso».
- La pared crece sola al subir de nivel (`Room#build_structure!`): baldas, módulos y altillo (`bookcases.tier = 1`). Nunca se borran libros; al pasar a modo niveles solo se recogen módulos y baldas vacíos.
- Cada balda admite ~1.080 mm de lomos (`Shelf::CAPACITY_MM`): lo que no cabe va a la pila del suelo.
- Géneros de cada libro en `books.genres` (`Genres`, a partir de las categorías de Google Books, los temas de Open Library o las estanterías de Goodreads).

## Iluminación horneada (vista 3D)

- `three/bake.js` (`LightBaker`): calcula en la GPU del navegador cuánta luz de la habitación llega a cada punto de la pared, el suelo y los muebles (oclusión ambiental desde ~160 direcciones; 72 en móvil) y la guarda en un atlas (`aoMap`, 2048 px; 1024 en móvil). Cada pieza recibe un segundo juego de UV (`uv1`) desplegado automáticamente.
- Se hornea sola al cambiar de estilo, módulos, altillo o decoración (y cuando llega un modelo 3D), en varios fotogramas. Los libros no entran: se mueven sin rehornear.
- Si el navegador no puede (sin WebGL 2), se quedan las sombras falsas de `three/joinery.js`. En desarrollo: `__stage3d.setBakedLighting(false)` para comparar y `__stage3d.bakeInfo` para ver tiempos.
- Fuerza por estilo opcional con `bake` en `three/styles.js` (1 por defecto).
- Rebote de color: el atlas es RGB. Lo que tapa una dirección no cuenta como negro, sino como la luz que devuelve (su color medio y, si le da el sol, más). Así la madera tiñe la pared y el suelo cercanos, el suelo soleado ilumina el interior de las baldas y la pared tiñe el fondo del mueble. Los materiales que lo reciben llevan el define `BAKED_RGB` (parche de `aomap_fragment` en `bake.js`; el atlas guarda la mitad de la luz para poder pasar de 1). Ajustes opcionales por estilo: `bounce` (0,7) y `bleed` (saturación, 1,25).

## Notas y progreso de lectura

- En el panel del libro: página actual (o el deslizador), páginas de tu edición (`user_books.total_pages`, si no coinciden con las del catálogo) y botones +10/+25/+50. La página y el porcentaje se mantienen de acuerdo en `UserBook#sync_page_and_progress`; llegar a la última página lo marca como leído.
- `reading_logs`: un registro por libro y día con dónde empezaste y acabaste. De ahí salen las barras de los últimos 14 días y el ritmo (`ReadingJournal`): páginas al día en los últimos 30 días y fecha estimada de fin (hace falta leer al menos dos días).
- Apuntes (`book_notes`): notas y citas con página opcional. Van por JSON (`/user_books/:id/notes`, `/book_notes/:id`) para no recargar la pared al escribir. La nota general de antes queda como "Tu opinión". Logro nuevo: "Subrayador" (10 citas).
- En el lomo, en las tres vistas: el marcapáginas asoma por donde vas (`readFraction` en `real/spine.js`) y una banderita adhesiva por apunte, hasta tres (`noteFlags`). La vista pública no muestra ni páginas ni apuntes.

## Pendiente

- App instalable (PWA) que funcione sin conexión.

## Búsqueda de libros

La búsqueda usa Google Books y, si no hay resultados, Open Library. Sin API key Google Books comparte una cuota muy pequeña, así que conviene crear una en Google Cloud (API "Books API") y definir `GOOGLE_BOOKS_API_KEY` (o `google_books.api_key` en las credenciales de Rails).
