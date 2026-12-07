# Recursos de la vista 3D

| Archivo | Qué es | Origen | Licencia |
|---|---|---|---|
| `apartment.exr` | Iluminación HDRI de un salón real («Lebombo»), reducida a 512×256 | [Poly Haven](https://polyhaven.com/a/lebombo), vía el paquete npm [`@pmndrs/assets`](https://github.com/pmndrs/assets) | CC0 |

Las texturas de madera, suelo, pared y tela (`../textures/real/*.webp`) son las mismas de la versión 2.5D,
generadas con `script/texturas_realistas.py` (sin licencias de terceros). En 3D se usan como color y relieve.

Los lomos se dibujan en el navegador con el título, el autor y el color de cada libro (o con la foto del lomo si
la subiste). La decoración (ventana, lámpara, planta, cuadro, alfombra) es geometría hecha en código.
