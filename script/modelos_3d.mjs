// Descarga y optimiza los modelos 3D de la decoración (vista 3D).
//
// Origen: repositorio oficial de modelos de ejemplo de Khronos (glTF-Sample-Assets), hechos por
// artistas (Wayfair / Eric Chadwick / Poly Haven). Licencias en app/frontend/assets/3d/CREDITOS.md.
//
// Qué hace con cada modelo: quita lo que no se usa (luciérnagas animadas, el segundo jarrón…),
// cambia el cristal con «transmission» (cuesta una pasada extra de render) por transparencia normal,
// reduce las texturas a 512/1024 px en WebP y comprime la geometría con meshopt.
//
// Uso (no hace falta para arrancar la app: los .glb ya están en el repo):
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node script/modelos_3d.mjs
//   SOLO=sofa_cuero node script/modelos_3d.mjs   (solo un modelo)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, weld, resample, textureCompress, meshopt, flatten, join, simplify } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.argv[2] || path.join(ROOT, 'app/frontend/assets/3d/models')
const BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models'

// nombre de salida -> { modelo de Khronos, tamaño máximo de textura, ajustes }
const MODELS = {
  planta: { src: 'DiffuseTransmissionPlant', size: 1024, keep: ['pot', 'leaves', 'dirt'], simplify: 0.4, error: 0.01 },
  jarron: { src: 'GlassVaseFlowers', size: 512, keep: ['Flowers1', 'GlassAlpha'] },
  taza: { src: 'DiffuseTransmissionTeacup', size: 512, simplify: 0.4 },
  sillon_mango: { src: 'SheenChair', size: 1024, variant: 'Mango Velvet', simplify: 0.5 },
  sillon_pavo: { src: 'SheenChair', size: 1024, variant: 'Peacock Velvet', simplify: 0.5 },
  sillon_damasco: { src: 'ChairDamaskPurplegold', size: 512 },
  lampara_tiffany: { src: 'StainedGlassLamp', size: 512, gltf: 'glTF-JPG-PNG', simplify: 0.5, error: 0.004 },
  lampara_globo: { src: 'IridescenceLamp', size: 1024 },
  aplique_granero: { src: 'AnisotropyBarnLamp', size: 512 },
  sofa_cuero: { src: 'SheenWoodLeatherSofa', size: 512, simplify: 0.5 },
}

await MeshoptEncoder.ready
await MeshoptDecoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO(fetch)
  .setAllowNetwork(true)
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })

await mkdir(OUT, { recursive: true })
for (const [name, cfg] of Object.entries(MODELS)) {
  if (process.env.SOLO && !process.env.SOLO.split(',').includes(name)) continue
  const url = cfg.gltf
    ? `${BASE}/${cfg.src}/${cfg.gltf}/${cfg.src}.gltf`
    : `${BASE}/${cfg.src}/glTF-Binary/${cfg.src}.glb`
  const doc = await io.read(url)
  const root = doc.getRoot()

  // Solo las piezas que interesan, sin animaciones ni luces
  if (cfg.keep) {
    for (const node of root.listNodes()) {
      if (!node.getParentNode() && !cfg.keep.includes(node.getName())) disposeTree(node)
    }
  }
  root.listAnimations().forEach((a) => a.dispose())
  root.listExtensionsUsed().find((e) => e.extensionName === 'KHR_lights_punctual')?.dispose()

  // Variante de tela fija (el sillón trae dos)
  const variants = root.listExtensionsUsed().find((e) => e.extensionName === 'KHR_materials_variants')
  if (variants) {
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const mappings = prim.getExtension('KHR_materials_variants')
        const hit = mappings?.listMappings().find((m) => m.listVariants().some((v) => v.getName() === cfg.variant))
        if (hit) prim.setMaterial(hit.getMaterial())
      }
    }
    variants.dispose()
  }

  // Cristal: transparencia normal en vez de transmission/volume (más barato en el navegador)
  for (const mat of root.listMaterials()) {
    const tr = mat.getExtension('KHR_materials_transmission')
    if (tr) {
      const f = tr.getTransmissionFactor()
      const c = mat.getBaseColorFactor()
      mat.setAlphaMode('BLEND').setBaseColorFactor([c[0], c[1], c[2], Math.min(c[3], 1 - f * 0.82)])
      mat.setRoughnessFactor(Math.min(mat.getRoughnessFactor(), 0.15))
    }
    ;['KHR_materials_transmission', 'KHR_materials_volume', 'KHR_materials_diffuse_transmission'].forEach((k) => mat.setExtension(k, null))
  }
  root.listExtensionsUsed()
    .filter((e) => ['KHR_materials_transmission', 'KHR_materials_volume', 'KHR_materials_diffuse_transmission'].includes(e.extensionName))
    .forEach((e) => e.dispose())

  await doc.transform(
    prune(),
    dedup(),
    flatten(),
    join(),
    weld(),
    ...(cfg.simplify ? [simplify({ simplifier: MeshoptSimplifier, ratio: cfg.simplify, error: cfg.error ?? 0.0008 })] : []),
    resample(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.size, cfg.size], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    prune(),
  )
  const file = path.join(OUT, `${name}.glb`)
  await writeFile(file, await io.writeBinary(doc))
  console.log(`${name}.glb`.padEnd(24), `${((await stat(file)).size / 1024).toFixed(0)} KB`)
}

function disposeTree(node) {
  node.listChildren().forEach(disposeTree)
  node.dispose()
}
