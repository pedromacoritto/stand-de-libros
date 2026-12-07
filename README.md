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

## Pendiente

- Notas y progreso de lectura dentro del panel del libro (página actual, citas, reseña).
- App instalable (PWA) que funcione sin conexión.
- Iluminación horneada de verdad en la vista 3D (mapas de luz calculados por estilo). Por ahora la oclusión va "horneada" a mano con planos de sombra suave (suelo, pared y fondo de cada hueco, en `three/joinery.js`).
- **Progresión por niveles de lectura.** Se empieza con un solo estante y, al terminar libros o cumplir metas (reto anual, rachas, géneros o autores nuevos), se desbloquean más baldas, módulos, paredes enteras, decoración, la escalera corrediza y hasta un altillo o segundo piso con escalera. Cada hito puede abrir una zona especial (vitrina de favoritos, rincón de lectura). Ideas para que no frustre: modo libre opcional para quien quiera todo desde el principio, recompensas solo cosméticas y nunca impedir guardar un libro (lo que no cabe va a la pila del suelo).

## Búsqueda de libros

La búsqueda usa Google Books y, si no hay resultados, Open Library. Sin API key Google Books comparte una cuota muy pequeña, así que conviene crear una en Google Cloud (API "Books API") y definir `GOOGLE_BOOKS_API_KEY` (o `google_books.api_key` en las credenciales de Rails).
