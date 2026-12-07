// Comprobación barata (sin cargar Three.js) de si el navegador puede pintar la vista 3D
export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}
