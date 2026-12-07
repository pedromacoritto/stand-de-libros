// Ajustes de cada estilo para la versión 3D: materiales de pared, suelo y mueble, y de dónde entra la luz.
// `scan`: qué textura escaneada usar en pared y suelo si se descargaron (script/texturas_polyhaven.rb).
// Los colores son los mismos que los de app.css para que los tres modos se reconozcan como el mismo estilo.

export const STYLES = {
  moderno: {
    wall: { kind: 'plaster', color: '#e9e4da' }, baseboard: '#f3f0ea',
    floor: { color: '#c9a77a', roughness: 0.55 }, wood: { color: '#c8a57a', roughness: 0.55 },
    scan: { wall: 'pared_yeso', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'left', exposure: 1.0,
  },
  rustico: {
    wall: { kind: 'brick', color: '#ffffff' }, baseboard: '#4a2e1a',
    floor: { color: '#7a5232', roughness: 0.7 }, wood: { color: '#8a5a35', roughness: 0.7 },
    scan: { wall: 'pared_ladrillo', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'right', exposure: 1.05,
  },
  clasico: {
    wall: { kind: 'wallpaper', color: '#34463c' }, baseboard: '#2a1a10',
    floor: { color: '#4a2c18', roughness: 0.35 }, wood: { color: '#5a2f1d', roughness: 0.35 },
    scan: { floor: 'suelo_parquet' },
    hdri: 'apartment', sun: 'right', exposure: 1.15,
  },
  nordico: {
    wall: { kind: 'panel', color: '#eef0ee' }, baseboard: '#ffffff',
    floor: { color: '#d9cdb8', roughness: 0.6 }, wood: { color: '#e3d3b6', roughness: 0.6 },
    scan: { wall: 'pared_paneles', floor: 'suelo_tablas' },
    hdri: 'apartment', sun: 'left', exposure: 0.95,
  },
  industrial: {
    wall: { kind: 'concrete', color: '#8d8a85' }, baseboard: '#2b2b2b',
    floor: { color: '#5e5a55', roughness: 0.6, clearcoat: 0.05 }, wood: { color: '#4a3a2c', roughness: 0.6 }, metal: '#1f1f1f',
    scan: { wall: 'pared_cemento', floor: 'suelo_cemento' },
    hdri: 'apartment', sun: 'right', exposure: 1.05,
  },
  biblioteca: {
    wall: { kind: 'panel', color: '#3b2516' }, baseboard: '#1e120a',
    floor: { color: '#3a2414', roughness: 0.4 }, wood: { color: '#4b2a17', roughness: 0.4 },
    scan: { wall: 'pared_paneles', floor: 'suelo_parquet' },
    hdri: 'apartment', sun: 'right', exposure: 1.2,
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
