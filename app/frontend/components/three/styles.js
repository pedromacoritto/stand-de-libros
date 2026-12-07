// Ajustes de cada estilo para la versión 3D: materiales de pared, suelo y mueble, y de dónde entra la luz.
// `scan`: qué textura escaneada usar en pared y suelo si se descargaron (script/texturas_polyhaven.rb).
// Los colores son los mismos que los de app.css para que los tres modos se reconozcan como el mismo estilo.
// `case`: carpintería del mueble (stage.js buildCases):
//   bevel: chaflán de los cantos (m) · plinth: alto del zócalo · kick: cuánto se mete el zócalo
//   legs: patas (alto) en vez de zócalo · base / crown: moldura de abajo / de arriba (joinery.js PROFILES)
//   top: 'flush' (enrasado), 'overhang' (vuela un poco) o 'plank' (tablón grueso) · stile: ancho del marco frontal
//   lip: canto de las baldas ('wood' o 'metal') · planks: fondo de tablas ('v' verticales, 'h' horizontales)

export const STYLES = {
  moderno: {
    wall: { kind: 'plaster', color: '#e9e4da' }, baseboard: '#f3f0ea',
    floor: { color: '#c9a77a', roughness: 0.55 }, wood: { color: '#c8a57a', roughness: 0.55 },
    scan: { wall: 'pared_yeso', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'left', exposure: 1.0,
    case: { bevel: 0.0015, plinth: 0.07, kick: 0.045, top: 'flush' },
  },
  rustico: {
    wall: { kind: 'brick', color: '#ffffff' }, baseboard: '#4a2e1a',
    floor: { color: '#7a5232', roughness: 0.7 }, wood: { color: '#8a5a35', roughness: 0.7 },
    scan: { wall: 'pared_ladrillo', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'right', exposure: 1.05,
    case: { bevel: 0.006, plinth: 0.1, skirt: true, stile: 0.055, top: 'plank', planks: 'h' },
  },
  clasico: {
    wall: { kind: 'wallpaper', color: '#34463c' }, baseboard: '#2a1a10',
    floor: { color: '#4a2c18', roughness: 0.35 }, wood: { color: '#5a2f1d', roughness: 0.35 },
    scan: { floor: 'suelo_parquet' },
    hdri: 'apartment', sun: 'right', exposure: 1.15,
    case: { bevel: 0.003, plinth: 0.1, kick: 0.03, base: 'ogee', crown: 'cornice', stile: 0.045, lip: 'wood' },
  },
  nordico: {
    wall: { kind: 'panel', color: '#eef0ee' }, baseboard: '#ffffff',
    floor: { color: '#d9cdb8', roughness: 0.6 }, wood: { color: '#e3d3b6', roughness: 0.6 },
    scan: { wall: 'pared_paneles', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'left', exposure: 0.95,
    case: { bevel: 0.004, legs: 0.14, plinth: 0, top: 'flush', planks: 'v' },
  },
  industrial: {
    wall: { kind: 'concrete', color: '#8d8a85' }, baseboard: '#2b2b2b',
    floor: { color: '#5e5a55', roughness: 0.6, clearcoat: 0.05 }, wood: { color: '#4a3a2c', roughness: 0.6 }, metal: '#1f1f1f',
    scan: { wall: 'pared_cemento', floor: 'suelo_cemento' },
    hdri: 'apartment', sun: 'right', exposure: 1.05,
    case: { bevel: 0.002, plinth: 0.07, kick: 0.045, top: 'overhang', lip: 'metal' },
  },
  biblioteca: {
    wall: { kind: 'panel', color: '#3b2516' }, baseboard: '#1e120a',
    floor: { color: '#3a2414', roughness: 0.4 }, wood: { color: '#4b2a17', roughness: 0.4 },
    scan: { wall: 'pared_paneles', floor: 'suelo_parquet' },
    hdri: 'apartment', sun: 'right', exposure: 1.2,
    case: { bevel: 0.003, plinth: 0.11, kick: 0.03, base: 'ogee', baseScale: 1.2, crown: 'cornice', crownScale: 1.45, stile: 0.05, lip: 'wood', planks: 'v' },
  },
  // Biblioteca de casa señorial: librería empotrada de nogal oscuro de pared a pared (library.js),
  // suelo de espiga, luz de tarde por la ventana y tiras LED cálidas bajo las baldas.
  senorial: {
    builtIn: true,
    wall: { kind: 'panel', color: '#2a1a10' }, baseboard: '#160d07',
    floor: { kind: 'herringbone', color: '#6a4a30', roughness: 0.42, clearcoat: 0.3 }, wood: { color: '#33200f', roughness: 0.5 },
    scan: { wall: 'pared_paneles' },
    hdri: 'apartment', sun: 'left', exposure: 0.9, envIntensity: 0.25,
  },
}

export const styleFor = (name) => STYLES[name] || STYLES.moderno
