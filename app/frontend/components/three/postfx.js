// Postprocesado "de cámara" para la vista 3D:
// oclusión ambiental (GTAO), profundidad de campo suave, halo de luz (bloom) y revelado
// (contraste, saturación, tono cálido, viñeta y grano de foto).
// Con efectos "ligeros" solo queda el revelado, que cuesta una pasada a pantalla completa.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    contrast: { value: 1.18 },
    saturation: { value: 0.97 },
    warmth: { value: new THREE.Vector3(1.025, 1.0, 0.965) },
    vignette: { value: 0.32 },
    grain: { value: 0.035 },
    seed: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float contrast, saturation, vignette, grain, seed;
    uniform vec3 warmth;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // Curva suave en S en lugar de un contraste lineal: no quema las luces
      c = mix(c, smoothstep(0.0, 1.0, c), contrast - 1.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation) * warmth;
      // Viñeta de objetivo: oscurece las esquinas, no los lados
      vec2 d = (vUv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
      c *= 1.0 - vignette * smoothstep(0.35, 1.05, length(d));
      // Grano fino, más visible en las sombras (como en una foto)
      c += (hash(vUv * resolution) - 0.5) * grain * (1.0 - l * 0.6);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
}

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(scene, camera))

    this.ao = new GTAOPass(scene, camera, 1, 1)
    this.ao.updateGtaoMaterial({ radius: 0.18, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 })
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 })
    this.ao.blendIntensity = 0.9
    this.composer.addPass(this.ao)

    // Desenfoque muy leve de lo que queda lejos del plano del mueble (la alfombra, la lámpara)
    this.dof = new BokehPass(scene, camera, { focus: 3, aperture: 0.003, maxblur: 0.003 })
    this.composer.addPass(this.dof)

    // Halo alrededor de lo muy brillante (pantalla de la lámpara, ventana)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.1, 0.25, 2.6)
    this.composer.addPass(this.bloom)

    this.composer.addPass(new OutputPass())
    this.grade = new ShaderPass(GradeShader)
    this.composer.addPass(this.grade)
    this.setEffects(true)
  }

  setEffects(full) {
    this.full = full
    this.ao.enabled = full
    this.dof.enabled = full
    this.bloom.enabled = full
  }

  setFocus(distance) {
    this.dof.uniforms.focus.value = distance
  }

  setSize(w, h, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(w, h)
    this.grade.uniforms.resolution.value.set(w * pixelRatio, h * pixelRatio)
  }

  render() {
    this.composer.render()
  }

  dispose() {
    this.ao.dispose()
    this.dof.dispose?.()
    this.bloom.dispose()
    this.composer.dispose()
  }
}
