"""Genera el suelo de madera en espiga (herringbone) del estilo «Señorial» de la vista 3D.

Es un mapa de detalle en escala de grises (media ~50 %), como las demás texturas de
script/texturas_realistas.py: el color lo pone el estilo. Cada tabla toma un trozo distinto
de la veta de wood-h.webp, con su propio tono y una junta oscura alrededor.
Repetible sin costuras: el patrón de espiga es periódico en 4·√2 × √2 anchos de tabla.

Uso:  python3 script/textura_espiga.py
Salida: app/frontend/assets/textures/real/herringbone.webp (1024×1024, tablas de 1 × 4 anchos;
       a 7,5 cm de ancho la textura mide 0,85 m)
"""
import os
import numpy as np
from PIL import Image

DIR = os.path.join(os.path.dirname(__file__), "..", "app", "frontend", "assets", "textures", "real")
K = 4          # largo de la tabla en anchos
C = 64         # px: el periodo mide 8C × 2C
XREPS = 2      # periodos en horizontal
REPS = 8       # periodos en vertical (textura cuadrada: 1024×1024)
rng = np.random.default_rng(11)

wood = np.asarray(Image.open(os.path.join(DIR, "wood-h.webp")).convert("L")).astype(np.float32) / 255
WH, WW = wood.shape

W, H = 8 * C * XREPS, 2 * C * REPS
y, x = np.mgrid[0:H, 0:W].astype(np.float64) + 0.5
unit = np.sqrt(2) * C            # px por ancho de tabla
xu, yu = x / unit, y / unit
# Coordenadas de la escalera de tablas (girada 45°)
a = (xu + yu) / np.sqrt(2)
b = (yu - xu) / np.sqrt(2)

kind = np.full((H, W), -1, np.int32)   # 0 = tabla en a, 1 = tabla en b
along = np.zeros((H, W), np.float32)    # posición a lo largo de la tabla (0..K)
across = np.zeros((H, W), np.float32)   # posición a lo ancho (0..1)
ident = np.zeros((H, W), np.int64)
for s in range(-8, 9):
    aa, bb = a - s * K, b + s * K
    n = np.floor(bb)
    m_h = (kind < 0) & (aa >= n) & (aa < n + K)
    kind[m_h] = 0
    along[m_h] = (aa - n)[m_h]
    across[m_h] = (bb - n)[m_h]
    ident[m_h] = (((n % REPS) * XREPS + s % XREPS) * 2)[m_h].astype(np.int64)
    m = np.floor(aa)
    m_v = (kind < 0) & (bb >= m + 1) & (bb < m + 1 + K)
    kind[m_v] = 1
    along[m_v] = (bb - m - 1)[m_v]
    across[m_v] = (aa - m)[m_v]
    ident[m_v] = (((m % REPS) * XREPS + s % XREPS) * 2 + 1)[m_v].astype(np.int64)
# Los pocos píxeles justo en una junta (redondeo) quedan como junta
kind[kind < 0] = 0

# Cada tabla (identificada módulo el tamaño de la textura, para que repita sin costuras): un trozo de veta, un tono y algo de desgaste
ids, inv = np.unique(ident, return_inverse=True)
inv = inv.reshape(H, W)
off_x = rng.integers(0, WW, len(ids))[inv]
off_y = rng.integers(0, WH, len(ids))[inv]
tone = rng.normal(0, 0.06, len(ids))[inv]
scale = WW / (K * 1.6)  # una tabla usa ~60 % del ancho de la veta
u = ((along * scale).astype(np.int64) + off_x) % WW
v = ((across * WH / 4).astype(np.int64) + off_y) % WH
img = 0.5 + (wood[v, u] - 0.5) * 1.15 + tone

# Juntas: oscurecer el borde de cada tabla (biselado suave)
edge = np.minimum(np.minimum(along, K - along) / K * 4, np.minimum(across, 1 - across))
img *= 0.45 + 0.55 * np.clip(edge / 0.035, 0, 1) ** 0.6

img = np.clip(img - img.mean() + 0.5, 0, 1)
Image.fromarray((img * 255).astype(np.uint8), "L").convert("RGB").save(
    os.path.join(DIR, "herringbone.webp"), "WEBP", quality=84, method=6)
print("herringbone.webp", img.shape)
