// Iluminación horneada de la vista 3D: oclusión de la luz de la habitación (cielo, ventana, rebotes)
// calculada en la GPU del propio navegador y guardada en un "lightmap" (atlas de luz indirecta, en color).
//
// Cómo funciona:
// 1. Desplegado (unwrap): cada pieza fija (pared, suelo, muebles, altillo, mesita…) recibe un segundo
//    juego de UV (`uv1`) que la coloca, sin solaparse, en un atlas común. Se agrupan los triángulos
//    vecinos que miran hacia el mismo lado y se proyectan sobre su plano.
// 2. Horneado: se mira la escena desde muchas direcciones (una esfera de Fibonacci). Para cada una se
//    pinta la profundidad de los objetos que tapan (como un mapa de sombras) y luego se recorre el atlas
//    en espacio UV preguntando a cada texel si esa dirección le llega o la tapa algo. La suma, pesada por
//    el coseno, es la luz del entorno que recibe ese punto. La pared y el suelo se tratan como planos
//    analíticos para oscurecer los rincones sin taparlo todo.
//    Rebote de color: cuando una dirección está tapada no se cuenta como negro, sino como la luz que
//    devuelve lo que tapa (su color medio por una fracción de la luz). Por eso la pared detrás del mueble
//    se calienta con el tono de la madera, el zócalo toma el color del suelo y el fondo de las baldas el
//    de la pared. El color de lo que tapa se pinta en el mismo pase que la profundidad.
// 3. Se rellenan los bordes de cada isla del atlas (dilatado) y el resultado se usa como `aoMap` de
//    los materiales (en RGB, con el define BAKED_RGB: ver el parche del shader más abajo): apaga y tiñe
//    la luz del entorno (HDRI y luz hemisférica) en rincones, huecos y bajo los muebles. El sol y las
//    lámparas siguen teniendo sus sombras en tiempo real.
//
// Los libros no entran (se mueven); tampoco los modelos glTF como receptores (traen sus mapas),
// aunque sí tapan. Se hornea en varios fotogramas para no congelar la página.
import * as THREE from 'three'

// El aoMap de three.js solo lee el canal rojo (por compatibilidad con las texturas ORM de los glTF).
// Con BAKED_RGB, el atlas horneado (guardado a la mitad: puede pasar de 1 junto a un suelo al sol)
// multiplica la luz indirecta difusa por su color; los reflejos usan su luminancia. Solo lo llevan los materiales que reciben el horneado.
const AO_LINE = 'float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;'
if (!THREE.ShaderChunk.aomap_fragment.includes('BAKED_RGB')) {
  THREE.ShaderChunk.aomap_fragment = THREE.ShaderChunk.aomap_fragment
    .replace('reflectedLight.indirectDiffuse *= ambientOcclusion;', '#ifndef BAKED_RGB\n\treflectedLight.indirectDiffuse *= ambientOcclusion;\n\t#endif')
    .replace(AO_LINE, `#ifdef BAKED_RGB
\tvec3 bakedLight = ( texture2D( aoMap, vAoMapUv ).rgb * 2.0 - 1.0 ) * aoMapIntensity + 1.0;
\tfloat ambientOcclusion = clamp( dot( bakedLight, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 );
\treflectedLight.indirectDiffuse *= bakedLight;
\t#else
\t${AO_LINE}
\t#endif`)
}

// Color medio (lineal) de un material: su color por el promedio de su textura, si ya cargó.
// Sin textura cargada se supone un gris medio para que el rebote no salga blanco.
const avgCache = new WeakMap()
export function albedoOf(mat) {
  const out = new THREE.Color(1, 1, 1)
  if (!mat) return out.setScalar(0.5)
  if (mat.color) out.copy(mat.color)
  const map = mat.map
  if (map) {
    const img = map.image
    let avg = img && avgCache.get(img)
    if (!avg && img && (img.width || img.videoWidth) && typeof document !== 'undefined') {
      try {
        const c = document.createElement('canvas')
        c.width = c.height = 8
        const ctx = c.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, 8, 8)
        const d = ctx.getImageData(0, 0, 8, 8).data
        const s = [0, 0, 0]
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 255 / 64
        avg = map.colorSpace === THREE.SRGBColorSpace
          ? new THREE.Color().setRGB(s[0], s[1], s[2], THREE.SRGBColorSpace)
          : new THREE.Color(s[0], s[1], s[2])
        avgCache.set(img, avg)
      } catch {
        avg = null // sin acceso a los píxeles
      }
    }
    out.multiply(avg || new THREE.Color(0.5, 0.5, 0.5))
  }
  out.r = Math.min(out.r, 1); out.g = Math.min(out.g, 1); out.b = Math.min(out.b, 1)
  return out
}

const PAD = 2 // texels de margen alrededor de cada isla
const WHITE = 4 // bloque blanco en la esquina (0,0) para lo que no tenga uv1

// ------------------------------------------------------------------ desplegado
// Devuelve las islas de una malla en coordenadas del mundo. `hidden`: triángulos pegados a la pared o al
// suelo (no se ven): van al bloque blanco sin gastar atlas.
function buildCharts(mesh, { cosLimit = 0.66 } = {}) {
  const geo = mesh.geometry
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const idx = geo.index
  const triCount = idx ? idx.count / 3 : pos.count / 3
  const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k)
  mesh.updateWorldMatrix(true, false)
  const mw = mesh.matrixWorld
  const nm = new THREE.Matrix3().getNormalMatrix(mw)

  // Posiciones y normales en el mundo, por vértice
  const wp = new Float32Array(pos.count * 3)
  const wn = new Float32Array(pos.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mw)
    wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize()
    wn[i * 3] = v.x; wn[i * 3 + 1] = v.y; wn[i * 3 + 2] = v.z
  }

  // Normal y área de cada triángulo; soldar vértices por posición para saber qué triángulos son vecinos
  const fn = new Float32Array(triCount * 3)
  const area = new Float32Array(triCount)
  const weld = new Int32Array(pos.count)
  const keys = new Map()
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(wp[i * 3] * 1e4)},${Math.round(wp[i * 3 + 1] * 1e4)},${Math.round(wp[i * 3 + 2] * 1e4)}`
    let w = keys.get(k)
    if (w === undefined) { w = keys.size; keys.set(k, w) }
    weld[i] = w
  }
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3()
  const hidden = new Uint8Array(triCount)
  const edges = new Map()
  for (let t = 0; t < triCount; t++) {
    const i0 = vi(t, 0); const i1 = vi(t, 1); const i2 = vi(t, 2)
    a.fromArray(wp, i0 * 3); b.fromArray(wp, i1 * 3); c.fromArray(wp, i2 * 3)
    b.sub(a); c.sub(a)
    const n = b.cross(c)
    const len = n.length()
    area[t] = len / 2
    if (len > 0) n.divideScalar(len)
    fn[t * 3] = n.x; fn[t * 3 + 1] = n.y; fn[t * 3 + 2] = n.z
    // Caras pegadas a la pared (miran a -z con z ≈ 0) o al suelo (miran abajo con y ≈ 0)
    const cz = (wp[i0 * 3 + 2] + wp[i1 * 3 + 2] + wp[i2 * 3 + 2]) / 3
    const cy = (wp[i0 * 3 + 1] + wp[i1 * 3 + 1] + wp[i2 * 3 + 1]) / 3
    if ((n.z < -0.9 && cz < 0.012) || (n.y < -0.9 && cy < 0.012) || len === 0) hidden[t] = 1
    const w = [weld[i0], weld[i1], weld[i2]]
    for (let e = 0; e < 3; e++) {
      const p = w[e]; const q = w[(e + 1) % 3]
      const key = p < q ? p * 4194304 + q : q * 4194304 + p
      const list = edges.get(key)
      if (list) list.push(t); else edges.set(key, [t])
    }
  }
  const triEdges = (t) => {
    const w = [weld[vi(t, 0)], weld[vi(t, 1)], weld[vi(t, 2)]]
    return [0, 1, 2].map((e) => { const p = w[e]; const q = w[(e + 1) % 3]; return p < q ? p * 4194304 + q : q * 4194304 + p })
  }

  // Islas: crecen desde el triángulo más grande mientras los vecinos miren hacia el mismo lado
  const order = [...Array(triCount).keys()].filter((t) => !hidden[t]).sort((x, y) => area[y] - area[x])
  const chartOf = new Int32Array(triCount).fill(-1)
  const charts = []
  for (const seed of order) {
    if (chartOf[seed] >= 0) continue
    const n = new THREE.Vector3(fn[seed * 3], fn[seed * 3 + 1], fn[seed * 3 + 2])
    const id = charts.length
    const tris = [seed]
    chartOf[seed] = id
    for (let q = 0; q < tris.length; q++) {
      for (const key of triEdges(tris[q])) {
        for (const o of edges.get(key)) {
          if (chartOf[o] >= 0 || hidden[o]) continue
          if (fn[o * 3] * n.x + fn[o * 3 + 1] * n.y + fn[o * 3 + 2] * n.z < cosLimit) continue
          chartOf[o] = id
          tris.push(o)
        }
      }
    }
    // Base del plano de la isla y su tamaño en metros
    const t1 = new THREE.Vector3().copy(Math.abs(n.y) < 0.9 ? Y_UP : X_RIGHT).cross(n).normalize()
    const t2 = new THREE.Vector3().copy(n).cross(t1)
    let minU = Infinity; let minV = Infinity; let maxU = -Infinity; let maxV = -Infinity
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const i = vi(t, k)
        const u = wp[i * 3] * t1.x + wp[i * 3 + 1] * t1.y + wp[i * 3 + 2] * t1.z
        const w = wp[i * 3] * t2.x + wp[i * 3 + 1] * t2.y + wp[i * 3 + 2] * t2.z
        if (u < minU) minU = u; if (u > maxU) maxU = u
        if (w < minV) minV = w; if (w > maxV) maxV = w
      }
    }
    charts.push({ tris, t1, t2, minU, minV, w: maxU - minU, h: maxV - minV })
  }
  return { mesh, charts, hidden, triCount, vi, wp, wn, density: mesh.userData.bakeDensity || 1 }
}

const Y_UP = new THREE.Vector3(0, 1, 0)
const X_RIGHT = new THREE.Vector3(1, 0, 0)

// Coloca las islas con un "skyline" (cada una lo más abajo posible). Las islas altas se tumban.
// Devuelve false si no caben.
function pack(list, size, density) {
  const all = []
  for (const item of list) {
    for (const ch of item.charts) {
      const d = density * item.density
      const most = size - 2 * PAD - 1 // una isla muy larga (el rodapié) se encoge para caber
      const pw = Math.min(most, Math.max(2, Math.ceil(ch.w * d)))
      const ph = Math.min(most, Math.max(2, Math.ceil(ch.h * d)))
      ch.rot = ph > pw
      ch.pw = ch.rot ? ph : pw
      ch.ph = ch.rot ? pw : ph
      all.push(ch)
    }
  }
  all.sort((p, q) => q.ph - p.ph || q.pw - p.pw)
  // Silueta: tramos [x, ancho, altura]; el bloque blanco ocupa la esquina
  let sky = [[0, WHITE + PAD, WHITE + PAD], [WHITE + PAD, size - WHITE - PAD, 0]]
  for (const ch of all) {
    const w = ch.pw + 2 * PAD
    const h = ch.ph + 2 * PAD
    if (w > size) return false
    let best = null
    for (let i = 0; i < sky.length; i++) {
      const x = sky[i][0]
      if (x + w > size) break
      let y = 0
      let covered = 0
      for (let j = i; j < sky.length && covered < w; j++) {
        y = Math.max(y, sky[j][2])
        covered = sky[j][0] + sky[j][1] - x
      }
      if (!best || y < best.y) best = { x, y }
    }
    if (!best || best.y + h > size) return false
    ch.x = best.x + PAD
    ch.y = best.y + PAD
    // Actualizar la silueta: el tramo [x, x+w) pasa a tener altura y+h
    const x0 = best.x
    const x1 = best.x + w
    const next = []
    for (const [sx, sw, sh] of sky) {
      const e = sx + sw
      if (e <= x0 || sx >= x1) { next.push([sx, sw, sh]); continue }
      if (sx < x0) next.push([sx, x0 - sx, sh])
      if (e > x1) next.push([x1, e - x1, sh])
    }
    next.push([x0, w, best.y + h])
    next.sort((a, b) => a[0] - b[0])
    // Juntar tramos vecinos de la misma altura
    sky = []
    for (const seg of next) {
      const last = sky[sky.length - 1]
      if (last && last[2] === seg[2] && last[0] + last[1] === seg[0]) last[1] += seg[1]
      else sky.push(seg)
    }
  }
  return true
}

// Geometría nueva con los vértices repetidos por isla y el atributo uv1; y los datos para hornear
function applyCharts(item, size, out) {
  const { mesh, charts, hidden, triCount, vi, wp, wn } = item
  const src = mesh.geometry
  const names = Object.keys(src.attributes)
  const remap = new Map() // `${vértice}:${isla}` -> índice nuevo
  const order = [] // vértice original de cada nuevo
  const uv1 = []
  const index = []
  const tri2chart = new Int32Array(triCount).fill(-1)
  charts.forEach((ch, id) => ch.tris.forEach((t) => { tri2chart[t] = id }))
  const white = (WHITE / 2) / size
  for (let t = 0; t < triCount; t++) {
    const id = hidden[t] ? -1 : tri2chart[t]
    for (let k = 0; k < 3; k++) {
      const i = vi(t, k)
      const key = `${i}:${id}`
      let n = remap.get(key)
      if (n === undefined) {
        n = order.length
        remap.set(key, n)
        order.push(i)
        if (id < 0) {
          uv1.push(white, white)
        } else {
          const ch = charts[id]
          const u = wp[i * 3] * ch.t1.x + wp[i * 3 + 1] * ch.t1.y + wp[i * 3 + 2] * ch.t1.z
          const w = wp[i * 3] * ch.t2.x + wp[i * 3 + 1] * ch.t2.y + wp[i * 3 + 2] * ch.t2.z
          let fu = ch.w > 0 ? (u - ch.minU) / ch.w : 0.5
          let fv = ch.h > 0 ? (w - ch.minV) / ch.h : 0.5
          if (ch.rot) [fu, fv] = [fv, fu]
          uv1.push((ch.x + fu * ch.pw) / size, (ch.y + fv * ch.ph) / size)
        }
        if (id >= 0) {
          out.pos.push(wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2])
          out.nor.push(wn[i * 3], wn[i * 3 + 1], wn[i * 3 + 2])
          out.uv.push(uv1[uv1.length - 2], uv1[uv1.length - 1])
          out.map.set(`${item.uid}:${n}`, out.pos.length / 3 - 1)
        }
      }
      index.push(n)
      if (id >= 0) out.index.push(out.map.get(`${item.uid}:${n}`))
    }
  }
  const geo = new THREE.BufferGeometry()
  for (const name of names) {
    const attr = src.attributes[name]
    const arr = new attr.array.constructor(order.length * attr.itemSize)
    order.forEach((i, n) => { for (let k = 0; k < attr.itemSize; k++) arr[n * attr.itemSize + k] = attr.array[i * attr.itemSize + k] })
    geo.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize, attr.normalized))
  }
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2))
  geo.setIndex(index)
  geo.groups = []
  geo.boundingBox = src.boundingBox
  geo.boundingSphere = src.boundingSphere
  return geo
}

// ------------------------------------------------------------------ shaders
// Profundidad de lo que tapa (visibilidad de cada dirección y sombra del sol)
const DEPTH_VS = `
in vec3 position;
uniform mat4 viewProj;
void main() { gl_Position = viewProj * vec4(position, 1.0); }`
const DEPTH_FS = `
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(1.0); }`

// Visibilidad del sol en un punto del mundo (mapa de profundidad visto desde el sol)
const SUN_GLSL = `
uniform sampler2D tSun;
uniform mat4 sunViewProj;
uniform vec3 sunDir;   // hacia el sol
uniform float sunGain; // luz del sol frente a la de la habitación (cuánto más brilla lo soleado)
float sunVis(vec3 p) {
  vec4 q = sunViewProj * vec4(p, 1.0);
  vec3 ndc = q.xyz / q.w;
  vec2 uv = ndc.xy * 0.5 + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
  float z = ndc.z * 0.5 + 0.5;
  float d = texture(tSun, uv).r;
  return (d >= 0.99999 || z <= d + 0.0015) ? 1.0 : 0.0;
}
// Luz que devuelve una superficie de color "alb" y normal "n": la de la habitación más la del sol
vec3 bounced(vec3 alb, vec3 p, vec3 n) {
  float s = max(dot(n, sunDir), 0.0);
  if (s > 0.0) s *= sunVis(p + n * 0.01);
  return alb * (1.0 + sunGain * s);
}`

// La cara de lo que tapa que mira al receptor (BackSide desde esta dirección): la luz que devuelve
const COLOR_VS = `
in vec3 position;
in vec3 normal;
in vec3 color;
uniform mat4 viewProj;
out vec3 vColor;
out vec3 vPos;
out vec3 vNor;
void main() { vColor = color; vPos = position; vNor = normal; gl_Position = viewProj * vec4(position, 1.0); }`
const COLOR_FS = `
precision highp float;
precision highp sampler2D;
in vec3 vColor;
in vec3 vPos;
in vec3 vNor;
${SUN_GLSL}
out vec4 outColor;
void main() {
  vec3 n = normalize(vNor);
  outColor = vec4(bounced(vColor, vPos, n), 1.0);
}`

const ACC_VS = `
in vec3 position;
in vec3 normal;
in vec2 uv1;
out vec3 vPos;
out vec3 vNor;
void main() {
  vPos = position;
  vNor = normal;
  gl_Position = vec4(uv1 * 2.0 - 1.0, 0.0, 1.0);
}`
const ACC_FS = `
precision highp float;
precision highp sampler2D;
in vec3 vPos;
in vec3 vNor;
uniform sampler2D tDepth;
uniform sampler2D tBounce; // luz que devuelve lo que tapa, vista desde esta dirección (a = hay dato)
uniform vec3 floorColor;   // color medio del suelo y de la pared
uniform vec3 wallColor;
uniform float bounce;      // fracción de luz que devuelven las superficies
${SUN_GLSL}
uniform mat4 viewProj;
uniform vec3 dir;
uniform vec3 key;      // de dónde viene más luz (ventana): las direcciones cercanas pesan más
uniform float texel;   // tamaño de un texel del mapa de profundidad (en NDC)
uniform float offset;  // separación de la superficie para no taparse a sí misma (m)
uniform vec4 shell;    // y del suelo, z de la pared, alcance de los rincones, ancho de la pared
uniform float scale;
out vec4 color;
void main() {
  vec3 n = normalize(vNor);
  float c = dot(n, dir);
  if (c <= 0.0) discard;
  float w = c * (1.0 + 0.6 * max(dot(dir, key), 0.0));
  vec3 p = vPos + n * offset + dir * offset * 0.5;
  vec4 q = viewProj * vec4(p, 1.0);
  vec3 ndc = q.xyz / q.w;
  vec2 suv = ndc.xy * 0.5 + 0.5;
  float z = ndc.z * 0.5 + 0.5;
  float vis = 1.0;
  vec3 occ = vec3(0.0);
  if (z > 0.0 && all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) {
    // 4 muestras (PCF) para suavizar el borde de cada "sombra"
    float s = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel * 1.5;
      float dz = texture(tDepth, suv + o).r;
      s += (dz >= 0.99999 || z <= dz + 0.0006) ? 1.0 : 0.0;
    }
    vis = s * 0.25;
    vec4 o = texture(tBounce, suv);
    occ = (o.a > 0.0 ? o.rgb : vec3(0.25)) * bounce;
  }
  // Rincones: el suelo y la pared tapan lo que está cerca (alcance limitado, son planos infinitos)
  // Lo que devuelven: su color, más si ese punto del suelo o de la pared está al sol
  float fFloor = 1.0;
  float fWall = 1.0;
  vec3 floorBounce = vec3(0.0);
  vec3 wallBounce = vec3(0.0);
  if (dir.y < 0.0 && p.y > shell.x + 0.002) {
    float t = (p.y - shell.x) / -dir.y;
    fFloor = smoothstep(0.0, shell.z, t);
    if (fFloor < 1.0) floorBounce = bounced(floorColor, p + dir * t, vec3(0.0, 1.0, 0.0)) * bounce;
  }
  if (dir.z < 0.0 && p.z > shell.y + 0.002) {
    float t = (p.z - shell.y) / -dir.z;
    fWall = smoothstep(0.0, shell.z, t);
    if (fWall < 1.0) wallBounce = bounced(wallColor, p + dir * t, vec3(0.0, 0.0, 1.0)) * bounce;
  }
  // Lo que llega por esta dirección: cielo (1) si está libre; si no, la luz que devuelve lo que tapa
  vec3 light = (1.0 - vis) * occ + vis * (fFloor * fWall + (1.0 - fFloor) * floorBounce + fFloor * (1.0 - fWall) * wallBounce);
  color = vec4(light * w, w) * scale;
}`

const QUAD_VS = `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`
// Luz recibida = suma(luz·peso)/suma(peso), en color
const RESOLVE_FS = `
precision highp float;
in vec2 vUv;
uniform sampler2D tAcc;
uniform vec2 white;
uniform float ambient; // luz que llega tras varios rebotes: ningún rincón queda negro del todo
uniform float saturation; // los rebotes repetidos saturan el color (la luz entre dos maderas es más naranja)
// Se guarda la mitad: así cabe hasta el doble de luz (junto a un suelo al sol llega más que del cielo)
out vec4 color;
void main() {
  if (vUv.x < white.x && vUv.y < white.y) { color = vec4(vec3(0.5), 1.0); return; }
  vec4 a = texture(tAcc, vUv);
  if (a.a <= 0.0) { color = vec4(0.0); return; }
  vec3 l = max(a.rgb / a.a, 0.0);
  float y = dot(l, vec3(0.2126, 0.7152, 0.0722));
  l = max(mix(vec3(y), l, saturation), 0.0);
  l = ambient + (1.0 - ambient) * l;
  color = vec4(clamp(l * 0.5, 0.0, 1.0), 1.0);
}`
// Rellena los texels vacíos con la media de sus vecinos con dato (los bordes de cada isla)
const DILATE_FS = `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 px;
out vec4 color;
void main() {
  vec4 c = texture(tSrc, vUv);
  if (c.a > 0.0) { color = c; return; }
  vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 o = texture(tSrc, vUv + vec2(float(x), float(y)) * px);
    s += vec4(o.rgb * o.a, o.a);
  }
  color = s.a > 0.0 ? vec4(s.rgb / s.a, 1.0) : vec4(0.0);
}`
// Suavizado dentro de cada isla: solo mezcla con vecinos de luz parecida (quita el escalonado)
const SMOOTH_FS = `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 px;
out vec4 color;
void main() {
  vec4 c = texture(tSrc, vUv);
  if (c.a <= 0.0) { color = c; return; }
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float cy = dot(c.rgb, L);
  vec3 s = vec3(0.0); float wsum = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 o = texture(tSrc, vUv + vec2(float(x), float(y)) * px);
    float w = o.a * (1.0 - smoothstep(0.08, 0.25, abs(dot(o.rgb, L) - cy))) * (x == 0 && y == 0 ? 2.0 : 1.0);
    s += o.rgb * w; wsum += w;
  }
  color = vec4(s / max(wsum, 1e-4), 1.0);
}`

const raw = (vs, fs, extra = {}) => new THREE.RawShaderMaterial({ vertexShader: vs, fragmentShader: fs, glslVersion: THREE.GLSL3, ...extra })

// ------------------------------------------------------------------ horneador
export class LightBaker {
  constructor(renderer, { quality = 'high' } = {}) {
    this.renderer = renderer
    this.high = quality === 'high'
    this.size = this.high ? 2048 : 1024
    this.depthSize = this.high ? 1024 : 512
    this.samples = this.high ? 160 : 72
    this.perFrame = this.high ? 12 : 6
    this.texture = null // atlas de oclusión en uso
    this.run = 0
    const gl = renderer.getContext()
    this.float = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))
    this.supported = renderer.capabilities.isWebGL2 && !!gl
  }

  // `receivers`: mallas que reciben (se les añade uv1); `occluders`: mallas que tapan.
  // `room`: { floorY, wallZ, keyDir, floorColor, wallColor, bounce }. Devuelve una promesa con el atlas o null si se canceló.
  async bake({ receivers, occluders, bounds, room, frame = (fn) => requestAnimationFrame(fn) }) {
    const run = ++this.run
    const t0 = performance.now()
    if (!this.supported || !receivers.length) return null

    // 1. Desplegado y empaquetado
    const items = receivers.map((mesh, uid) => ({ ...buildCharts(mesh), uid }))
    const totalArea = items.reduce((s, it) => s + it.charts.reduce((q, ch) => q + Math.max(ch.w, 0.01) * Math.max(ch.h, 0.01), 0) * it.density * it.density, 0)
    let density = Math.min(this.high ? 160 : 100, Math.sqrt((0.55 * this.size * this.size) / Math.max(totalArea, 0.01)))
    // Densidad (texels por metro): la mayor que quepa en el atlas, hasta un tope
    const maxDensity = this.high ? 200 : 110
    let lo = 0
    let hi = Math.min(maxDensity, density * 2)
    for (let k = 0; k < 14; k++) {
      const mid = (lo + hi) / 2
      if (pack(items, this.size, mid)) lo = mid
      else hi = mid
    }
    density = Math.max(lo, 4)
    pack(items, this.size, density)
    const data = { pos: [], nor: [], uv: [], index: [], map: new Map() }
    const geos = items.map((it) => applyCharts(it, this.size, data))
    const tUnwrap = performance.now() - t0
    await new Promise((r) => frame(r))
    if (run !== this.run) { geos.forEach((g) => g.dispose()); return null }

    // Geometría para hornear: receptores (en el mundo, con uv1) y lo que tapa (solo posiciones)
    const recvGeo = new THREE.BufferGeometry()
    recvGeo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3))
    recvGeo.setAttribute('normal', new THREE.Float32BufferAttribute(data.nor, 3))
    recvGeo.setAttribute('uv1', new THREE.Float32BufferAttribute(data.uv, 2))
    recvGeo.setIndex(data.index)
    const occGeo = mergeWorld(occluders)
    const bounce = room.bounce ?? 0.7
    this.saturation = room.saturation ?? 1.25

    const r = this.renderer
    const size = this.size
    const depthRT = new THREE.WebGLRenderTarget(this.depthSize, this.depthSize, {
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(this.depthSize, this.depthSize, THREE.UnsignedIntType),
    })
    depthRT.depthTexture.minFilter = depthRT.depthTexture.magFilter = THREE.NearestFilter
    // Sombra del sol (una sola vez) y luz que devuelve lo que tapa en cada dirección
    const sunRT = new THREE.WebGLRenderTarget(this.depthSize, this.depthSize, {
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(this.depthSize, this.depthSize, THREE.UnsignedIntType),
    })
    sunRT.depthTexture.minFilter = sunRT.depthTexture.magFilter = THREE.NearestFilter
    const colorRT = new THREE.WebGLRenderTarget(this.depthSize, this.depthSize, {
      type: this.float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false,
    })
    const accRT = new THREE.WebGLRenderTarget(size, size, {
      type: this.float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    })
    const depthMat = raw(DEPTH_VS, DEPTH_FS, { side: THREE.DoubleSide, colorWrite: false, uniforms: { viewProj: { value: new THREE.Matrix4() } } })
    const sunDir = (room.sunDir || new THREE.Vector3(0, 1, 0)).clone().normalize()
    const sun = {
      tSun: { value: sunRT.depthTexture }, sunViewProj: { value: new THREE.Matrix4() },
      sunDir: { value: sunDir }, sunGain: { value: room.sunGain ?? 0 },
    }
    const colorMat = raw(COLOR_VS, COLOR_FS, { side: THREE.BackSide, uniforms: { viewProj: { value: new THREE.Matrix4() }, ...sun } })
    const accMat = raw(ACC_VS, ACC_FS, {
      side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: {
        tDepth: { value: depthRT.depthTexture }, tBounce: { value: colorRT.texture }, ...sun,
        bounce: { value: bounce },
        floorColor: { value: new THREE.Color(room.floorColor ?? 0x808080) },
        wallColor: { value: new THREE.Color(room.wallColor ?? 0x808080) },
        viewProj: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() },
        key: { value: room.keyDir.clone().normalize() }, texel: { value: 2 / this.depthSize },
        offset: { value: 0.012 }, shell: { value: new THREE.Vector4(room.floorY, room.wallZ, 0.55, 0) },
        scale: { value: this.float ? 1 : 1 / (this.samples * 1.5) },
      },
    })
    const occMesh = new THREE.Mesh(occGeo, depthMat)
    const recvMesh = new THREE.Mesh(recvGeo, accMat)
    occMesh.frustumCulled = recvMesh.frustumCulled = false
    const occScene = new THREE.Scene().add(occMesh)
    const colorMesh = new THREE.Mesh(occGeo, colorMat)
    colorMesh.frustumCulled = false
    const colorScene = new THREE.Scene().add(colorMesh)
    const recvScene = new THREE.Scene().add(recvMesh)
    const cam = new THREE.OrthographicCamera()
    const sphere = bounds.getBoundingSphere(new THREE.Sphere())
    const R = sphere.radius + 0.05

    // Estado del renderizador a restaurar
    const prev = { target: r.getRenderTarget(), autoClear: r.autoClear, color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), shadow: r.shadowMap.autoUpdate }
    const restore = () => {
      r.setRenderTarget(prev.target)
      r.autoClear = prev.autoClear
      r.setClearColor(prev.color, prev.alpha)
    }
    // Cámara ortográfica que mira el conjunto desde la dirección d (radio rr)
    const vp = new THREE.Matrix4()
    const aim = (d, rr) => {
      cam.position.copy(sphere.center).addScaledVector(d, rr * 2)
      cam.up.copy(Math.abs(d.y) > 0.95 ? Z_FWD : Y_UP)
      cam.lookAt(sphere.center)
      Object.assign(cam, { left: -rr, right: rr, top: rr, bottom: -rr, near: rr * 0.5, far: rr * 3.5 })
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      return vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    }
    r.setRenderTarget(accRT)
    r.setClearColor(0x000000, 0)
    r.clear(true, false, false)
    // Sombra del sol: un poco más amplia, para llegar al suelo que rodea el mueble
    depthMat.uniforms.viewProj.value.copy(aim(sunDir, R * 1.6))
    sun.sunViewProj.value.copy(vp)
    r.setRenderTarget(sunRT)
    r.setClearColor(0xffffff, 1)
    r.clear(true, true, false)
    r.render(occScene, cam)
    restore()

    // 2. Direcciones de la esfera, por tandas en varios fotogramas
    const dirs = fibonacciSphere(this.samples, run)
    let i = 0
    let cancelled = false
    while (i < dirs.length) {
      await new Promise((res) => frame(res))
      if (run !== this.run) { cancelled = true; break }
      const end = Math.min(dirs.length, i + this.perFrame)
      r.autoClear = false
      for (; i < end; i++) {
        const d = dirs[i]
        aim(d, R)
        depthMat.uniforms.viewProj.value.copy(vp)
        r.setRenderTarget(depthRT)
        r.setClearColor(0xffffff, 1)
        r.clear(true, true, false)
        r.render(occScene, cam)
        // La cara de lo que tapa que mira hacia los receptores, con la luz que devuelve (a = 0: nada)
        colorMat.uniforms.viewProj.value.copy(vp)
        r.setRenderTarget(colorRT)
        r.setClearColor(0x000000, 0)
        r.clear(true, true, false)
        r.render(colorScene, cam)
        accMat.uniforms.viewProj.value.copy(vp)
        accMat.uniforms.dir.value.copy(d)
        r.setRenderTarget(accRT)
        r.render(recvScene, cam)
      }
      restore()
    }

    let result = null
    if (!cancelled) {
      // 3. Resolver, suavizar y rellenar bordes
      result = this.finish(accRT, prev, restore)
    }
    ;[depthRT, sunRT, colorRT, accRT].forEach((t) => t.dispose())
    depthRT.depthTexture.dispose()
    sunRT.depthTexture.dispose()
    ;[depthMat, colorMat, accMat].forEach((m) => m.dispose())
    occGeo.dispose()
    recvGeo.dispose()
    if (cancelled) { geos.forEach((g) => g.dispose()); return null }

    // 4. Cambiar las geometrías y el atlas a la vez
    receivers.forEach((mesh, k) => {
      const old = mesh.geometry
      mesh.geometry = geos[k]
      if (!old.userData.keep) old.dispose()
    })
    this.texture?.dispose()
    this.texture = result
    this.info = {
      ms: Math.round(performance.now() - t0), unwrapMs: Math.round(tUnwrap), receivers: receivers.length,
      occluders: occluders.length, texels: size, density: Math.round(density), samples: this.samples,
    }
    return result
  }

  finish(accRT, prev, restore) {
    const r = this.renderer
    const size = this.size
    const mk = () => new THREE.WebGLRenderTarget(size, size, {
      type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    })
    let a = mk()
    let b = mk()
    const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)))
    quad.frustumCulled = false
    const scene = new THREE.Scene().add(quad)
    const cam = new THREE.Camera()
    const px = new THREE.Vector2(1 / size, 1 / size)
    const pass = (mat, target) => {
      quad.material = mat
      r.setRenderTarget(target)
      r.render(scene, cam)
    }
    r.autoClear = true
    const resolve = raw(QUAD_VS, RESOLVE_FS, { uniforms: { tAcc: { value: accRT.texture }, white: { value: new THREE.Vector2(WHITE / size, WHITE / size) }, ambient: { value: 0.14 }, saturation: { value: this.saturation } } })
    pass(resolve, a)
    const smoothM = raw(QUAD_VS, SMOOTH_FS, { uniforms: { tSrc: { value: null }, px: { value: px } } })
    for (let k = 0; k < 2; k++) {
      smoothM.uniforms.tSrc.value = a.texture
      pass(smoothM, b)
      ;[a, b] = [b, a]
    }
    const dilate = raw(QUAD_VS, DILATE_FS, { uniforms: { tSrc: { value: null }, px: { value: px } } })
    for (let k = 0; k < PAD + 1; k++) {
      dilate.uniforms.tSrc.value = a.texture
      pass(dilate, b)
      ;[a, b] = [b, a]
    }
    restore()
    r.autoClear = prev.autoClear
    ;[resolve, smoothM, dilate].forEach((m) => m.dispose())
    quad.geometry.dispose()
    b.dispose()
    const tex = a.texture
    tex.channel = 1
    tex.userData.rt = a
    tex.dispose = () => a.dispose()
    return tex
  }

  cancel() { this.run++ }

  dispose() {
    this.cancel()
    this.texture?.dispose()
    this.texture = null
  }
}

const Z_FWD = new THREE.Vector3(0, 0, 1)

// Direcciones repartidas por la esfera; cada horneado gira un poco la espiral
function fibonacciSphere(n, seed) {
  const out = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  const off = (seed * 0.618) % 1
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2
    const rr = Math.sqrt(1 - y * y)
    const th = golden * i + off * Math.PI * 2
    out.push(new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr))
  }
  return out
}

// Todas las mallas que tapan, en una sola geometría en coordenadas del mundo (posiciones, normales y
// el color medio de su material, para el rebote)
function mergeWorld(meshes) {
  let count = 0
  let icount = 0
  for (const m of meshes) {
    count += m.geometry.attributes.position.count
    icount += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count
  }
  const pos = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  const nor = new Float32Array(count * 3)
  const nm = new THREE.Matrix3()
  const albedo = new Map()
  const index = count > 65535 ? new Uint32Array(icount) : new Uint16Array(icount)
  const v = new THREE.Vector3()
  let base = 0
  let ii = 0
  for (const m of meshes) {
    m.updateWorldMatrix(true, false)
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      pos[(base + i) * 3] = v.x; pos[(base + i) * 3 + 1] = v.y; pos[(base + i) * 3 + 2] = v.z
    }
    const n = m.geometry.attributes.normal
    if (n) {
      nm.getNormalMatrix(m.matrixWorld)
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize()
        nor[(base + i) * 3] = v.x; nor[(base + i) * 3 + 1] = v.y; nor[(base + i) * 3 + 2] = v.z
      }
    }
    const mats = [].concat(m.material)
    const groups = Array.isArray(m.material) && m.geometry.groups.length ? m.geometry.groups : null
    const colorOf = (mat) => {
      let c = albedo.get(mat)
      if (!c) { c = albedoOf(mat); albedo.set(mat, c) }
      return c
    }
    if (groups) {
      // Varios materiales: cada grupo pinta sus vértices (por índice si lo hay)
      const idx0 = m.geometry.index
      for (const g of groups) {
        const c = colorOf(mats[g.materialIndex])
        for (let k = g.start; k < Math.min(g.start + g.count, idx0 ? idx0.count : p.count); k++) {
          const vtx = base + (idx0 ? idx0.getX(k) : k)
          col[vtx * 3] = c.r; col[vtx * 3 + 1] = c.g; col[vtx * 3 + 2] = c.b
        }
      }
    } else {
      const c = colorOf(mats[0])
      for (let i = 0; i < p.count; i++) { col[(base + i) * 3] = c.r; col[(base + i) * 3 + 1] = c.g; col[(base + i) * 3 + 2] = c.b }
    }
    const idx = m.geometry.index
    if (idx) for (let i = 0; i < idx.count; i++) index[ii++] = base + idx.getX(i)
    else for (let i = 0; i < p.count; i++) index[ii++] = base + i
    base += p.count
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
