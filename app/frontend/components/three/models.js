// Modelos 3D de la decoración hechos por artistas (glTF de Khronos/Wayfair/Poly Haven, ver CREDITOS.md).
// Se descargan solo cuando la pared los usa, una vez por sesión, y se reutilizan entre estilos.
// Los .glb vienen ya optimizados por script/modelos_3d.mjs (geometría meshopt, texturas WebP).
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import plantaUrl from '../../assets/3d/models/planta.glb?url'
import jarronUrl from '../../assets/3d/models/jarron.glb?url'
import tazaUrl from '../../assets/3d/models/taza.glb?url'
import sillonMangoUrl from '../../assets/3d/models/sillon_mango.glb?url'
import sillonPavoUrl from '../../assets/3d/models/sillon_pavo.glb?url'
import sillonDamascoUrl from '../../assets/3d/models/sillon_damasco.glb?url'
import lamparaTiffanyUrl from '../../assets/3d/models/lampara_tiffany.glb?url'
import lamparaGloboUrl from '../../assets/3d/models/lampara_globo.glb?url'
import apliqueUrl from '../../assets/3d/models/aplique_granero.glb?url'
import sofaCueroUrl from '../../assets/3d/models/sofa_cuero.glb?url'

export const MODEL_URLS = {
  planta: plantaUrl,
  jarron: jarronUrl,
  taza: tazaUrl,
  sillon_mango: sillonMangoUrl,
  sillon_pavo: sillonPavoUrl,
  sillon_damasco: sillonDamascoUrl,
  lampara_tiffany: lamparaTiffanyUrl,
  lampara_globo: lamparaGloboUrl,
  aplique_granero: apliqueUrl,
  sofa_cuero: sofaCueroUrl,
}

let loader
const cache = {}

// Devuelve una copia lista para colocar. Geometría y materiales se comparten entre copias:
// se marcan con userData.shared para que la escena no los libere al cambiar de estilo.
export async function loadModel(name) {
  if (!loader) {
    loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
  }
  cache[name] ||= loader.loadAsync(MODEL_URLS[name]).then((gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      const mats = [].concat(o.material)
      const glassy = mats.some((m) => m.transparent || m.alphaTest > 0)
      o.castShadow = !mats.every((m) => m.transparent)
      o.receiveShadow = !glassy
      o.userData.shared = true
      mats.forEach((m) => {
        if (m.transparent) m.depthWrite = false
        m.envMapIntensity = 1
      })
    })
    return gltf.scene
  })
  const scene = await cache[name]
  return scene.clone(true)
}

export function disposeModels() {
  Object.values(cache).forEach((p) => p.then((scene) => scene.traverse((o) => {
    if (!o.isMesh) return
    o.geometry.dispose()
    ;[].concat(o.material).forEach((m) => {
      Object.values(m).forEach((v) => { if (v?.isTexture) v.dispose() })
      m.dispose()
    })
  })).catch(() => {}))
  Object.keys(cache).forEach((k) => delete cache[k])
}

// Alto real de un modelo (para apoyar cosas encima o calcular dónde va la luz)
export function heightOf(object) {
  return new THREE.Box3().setFromObject(object).max.y
}
