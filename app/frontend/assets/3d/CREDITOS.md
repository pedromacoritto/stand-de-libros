# Recursos de la vista 3D

| Archivo | Qué es | Origen | Licencia |
|---|---|---|---|
| `apartment.exr` | Iluminación HDRI de un salón real («Lebombo»), reducida a 512×256 | [Poly Haven](https://polyhaven.com/a/lebombo), vía el paquete npm [`@pmndrs/assets`](https://github.com/pmndrs/assets) | CC0 |

Las texturas de madera, suelo, pared y tela (`../textures/real/*.webp`) son las mismas de la versión 2.5D,
generadas con `script/texturas_realistas.py` (sin licencias de terceros). En 3D se usan como color y relieve.

## Texturas escaneadas (opcional, recomendado)

`ruby script/texturas_polyhaven.rb` descarga de Poly Haven (CC0) fotos escaneadas de madera, suelo y pared
con su relieve y rugosidad, en `../textures/scan/`. Si existen, la vista 3D las usa en lugar de las generadas
y las tiñe con el color de cada estilo. `scan/manifest.json` dice de qué material sale cada una; si la veta
de alguna sale girada, pon `"rotate": true` en su entrada.

Los lomos se dibujan en el navegador con el título, el autor y el color de cada libro (o con la foto del lomo si
la subiste). La ventana, el cuadro, la lámpara de pie, la alfombra y la mesita son geometría hecha en código.

## Modelos 3D de decoración (`models/*.glb`)

Vienen del repositorio oficial de modelos de ejemplo de Khronos,
[glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets), y se optimizan con
`node script/modelos_3d.mjs` (meshopt + texturas WebP; el cristal pasa a transparencia normal).
Solo se descargan si la pared usa ese objeto.

| Archivo | Modelo original | Autoría | Licencia |
|---|---|---|---|
| `planta.glb` | DiffuseTransmissionPlant | Original: Rico Cilliers (Poly Haven). Materiales: Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH | CC0 1.0 (original) + CC BY 4.0 (materiales) |
| `jarron.glb` | GlassVaseFlowers | Eric Chadwick (jarrón), Rico Cilliers (flores) | CC0 1.0 |
| `taza.glb` | DiffuseTransmissionTeacup | Poly Haven y Eric Chadwick | CC0 1.0 |
| `sillon_mango.glb`, `sillon_pavo.glb` | SheenChair | Eric Chadwick, Wayfair LLC | CC0 1.0 |
| `sillon_damasco.glb` | ChairDamaskPurplegold | Eric Chadwick, © Wayfair | CC BY 4.0 |
| `sofa_cuero.glb` | SheenWoodLeatherSofa | Original: Fran Calvente (Poly Haven, «sofa_03»). Mejoras: Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH | CC0 1.0 (original) + CC BY 4.0 (mejoras) |
| `lampara_tiffany.glb` | StainedGlassLamp | Eric Chadwick, © Wayfair | CC BY 4.0 |
| `lampara_globo.glb` | IridescenceLamp | Eric Chadwick, © Wayfair LLC | CC BY 4.0 |
| `aplique_granero.glb` | AnisotropyBarnLamp | Eric Chadwick, © 2023 Wayfair LLC | CC BY 4.0 |

CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) permite uso comercial y modificaciones citando la
autoría; esta tabla cumple esa cita. Los modelos se modificaron (piezas quitadas, geometría simplificada,
texturas reducidas).
