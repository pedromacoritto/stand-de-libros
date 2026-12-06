"""Genera las texturas fotográficas de la versión «realista 2.5D».

Son mapas de detalle en escala de grises (media ~50 %): el color lo pone el CSS
con background-blend-mode, así una sola textura sirve para todos los estilos.
Todas son repetibles sin costuras (ruido periódico hecho con FFT).

Uso:  python3 script/texturas_realistas.py
Salida: app/frontend/assets/textures/real/*.webp
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "app", "frontend", "assets", "textures", "real")
rng = np.random.default_rng(7)


def noise(h, w, size_y, size_x, power=2.0):
    """Ruido periódico: blanco filtrado en frecuencia. size = tamaño típico del grano en px por eje."""
    fy = np.fft.fftfreq(h)[:, None] * size_y
    fx = np.fft.fftfreq(w)[None, :] * size_x
    f = np.sqrt(fx**2 + fy**2)
    spectrum = np.fft.fft2(rng.standard_normal((h, w))) * np.exp(-(f ** power) * 3)
    spectrum[0, 0] = 0
    n = np.real(np.fft.ifft2(spectrum))
    return (n - n.mean()) / (n.std() + 1e-9)


def save(name, arr, quality=82):
    arr = np.clip(arr, 0, 1)
    mode = "L" if arr.ndim == 2 else "RGB"
    Image.fromarray((arr * 255).astype(np.uint8), mode).save(os.path.join(OUT, name), "WEBP", quality=quality, method=6)


def save_grain(name, size=128, alpha=0.07):
    """Grano de foto: ruido blanco/negro casi transparente para poner encima de toda la escena."""
    n = rng.standard_normal((size, size))
    rgba = np.zeros((size, size, 4), np.uint8)
    rgba[..., :3] = np.where(n > 0, 255, 0)[..., None]
    rgba[..., 3] = np.clip(np.abs(n) * alpha * 255, 0, 255).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(os.path.join(OUT, name), "WEBP", quality=70, method=6)


def normalize(a, mean=0.5, spread=0.16):
    return mean + (a - a.mean()) / (a.std() + 1e-9) * spread


def grain(h, w, rings=7, warp=0.55, pores=0.3):
    """Veta de madera a lo largo del eje x (corte plano: anillos ondulados y poros alargados)."""
    y = np.arange(h)[:, None] / h
    big = noise(h, w, h * 0.5, w * 0.9)        # ondulación lenta de los anillos
    mid = noise(h, w, h * 0.15, w * 0.25)      # irregularidades
    phase = y * rings + warp * big + 0.08 * mid
    saw = phase - np.floor(phase)
    # madera temprana clara y tardía oscura, con borde nítido
    late = np.exp(-((saw - 0.8) / 0.12) ** 2)   # banda tardía, suave
    ring_term = -0.7 * late + 0.1 * np.sin(2 * np.pi * saw)
    streaks = noise(h, w, 1.5, 120)            # poros: finos en y, largos en x
    fine = noise(h, w, 1.2, 1.2)
    tone = noise(h, w, h * 0.6, w * 0.4)
    return normalize(ring_term + streaks * pores + fine * 0.05 + tone * 0.3, spread=0.085)


def wood_boards(h, w, n, horizontal=True, seam=2, vary=0.06):
    """Tablas (suelo o pared de friso) con juntas, tono y veta distintos por tabla."""
    size = h // n if horizontal else w // n
    out = np.zeros((h, w))
    for i in range(n):
        g = grain(size, w if horizontal else h, rings=rng.integers(3, 6), warp=rng.uniform(1, 2.2))
        g = np.roll(g, rng.integers(0, g.shape[1]), axis=1) + rng.uniform(-vary, vary)
        # bisel: sombra en un borde, luz en el otro
        edge = np.ones(size)
        edge[:seam] = 0.45
        edge[seam:seam + 2] = 0.8
        edge[-2:] = 1.08
        g = g * edge[:, None]
        if horizontal:
            out[i * size:(i + 1) * size, :] = g
        else:
            out[:, i * size:(i + 1) * size] = g.T
    return out


def floor_planks(size=1024, rows=6):
    """Tarima: tablas que corren en vertical (hacia el fondo) con juntas de testa escalonadas."""
    cols = rows
    pw = size // cols
    out = np.zeros((size, size))
    for c in range(cols):
        joint = rng.integers(0, size)
        g = grain(pw, size * 2, rings=rng.integers(3, 6), warp=rng.uniform(1, 2.4))
        a, b = g[:, :size], g[:, size:]
        col = np.where(np.arange(size)[None, :] < joint, a + rng.uniform(-.06, .06), b + rng.uniform(-.06, .06))
        col[:, max(joint - 1, 0):joint + 1] *= 0.55
        col[:2, :] *= 0.5
        col[2:3, :] *= 0.85
        col[-1:, :] *= 1.06
        out[:, c * pw:(c + 1) * pw] = col.T
    return out


def plaster(size=512):
    n = noise(size, size, 120, 120) * 0.35 + noise(size, size, 12, 12) * 0.3 + noise(size, size, 1.5, 1.5) * 0.45
    return normalize(n, spread=0.045)


def concrete(size=512):
    n = noise(size, size, 160, 160) * 0.5 + noise(size, size, 25, 25) * 0.35 + noise(size, size, 1.5, 1.5) * 0.4
    pits = (noise(size, size, 3, 3) < -2.4) * -0.8
    return normalize(n + pits, spread=0.07)


def brick(w=512, h=512, rows=8, cols=4):
    """Ladrillo visto en color (el mortero no se tiñe)."""
    bh, bw = h // rows, w // cols
    mortar = 6
    img = np.zeros((h, w, 3))
    m_col = np.array([0.74, 0.71, 0.66])
    img[:] = m_col * (1 + 0.08 * noise(h, w, 2, 2))[..., None]
    detail = noise(h, w, 2, 2) * 0.6 + noise(h, w, 30, 30)
    for r in range(rows):
        off = (bw // 2) * (r % 2)
        for c in range(cols + 1):
            x0 = c * bw - off + mortar // 2
            base = np.array([0.56, 0.27, 0.18]) * rng.uniform(0.8, 1.15) + rng.uniform(-0.04, 0.04, 3)
            ys = slice(r * bh + mortar // 2, (r + 1) * bh - mortar // 2)
            for x in range(x0, x0 + bw - mortar):
                xx = x % w
                shade = 1 + 0.07 * detail[ys, xx]
                img[ys, xx] = base * shade[:, None]
            # canto superior iluminado / inferior en sombra
            img[r * bh + mortar // 2, [i % w for i in range(x0, x0 + bw - mortar)]] *= 1.12
            img[(r + 1) * bh - mortar // 2 - 1, [i % w for i in range(x0, x0 + bw - mortar)]] *= 0.75
    return img


def cloth(size=128):
    """Trama de tela/papel para los lomos."""
    x = np.arange(size)
    weave = (np.sin(x[None, :] * np.pi / 2) * np.sin(x[:, None] * np.pi / 2)) * 0.25
    n = noise(size, size, 1.2, 1.2) * 0.5 + noise(size, size, 1, 12) * 0.4
    return normalize(weave + n, spread=0.06)


def painting(w=360, h=270):
    """Cuadro abstracto de campos de color (óleo sobre lienzo), para la decoración."""
    y = np.arange(h)[:, None] / h
    x = np.arange(w)[None, :] / w
    colors = [np.array(c) for c in ([0.55, 0.16, 0.12], [0.86, 0.45, 0.18], [0.24, 0.12, 0.10], [0.80, 0.62, 0.38])]
    img = np.ones((h, w, 3)) * colors[0]
    bands = [(0.08, 0.47, 1), (0.53, 0.80, 2), (0.84, 0.93, 3)]
    for top, bottom, ci in bands:
        wob_t = top + 0.012 * noise(1, w, 1, 40)[0]
        wob_b = bottom + 0.012 * noise(1, w, 1, 40)[0]
        edge = np.clip((y - wob_t) / 0.025, 0, 1) * np.clip((wob_b - y) / 0.025, 0, 1)
        edge *= np.clip((x - 0.07) / 0.03, 0, 1) * np.clip((0.93 - x) / 0.03, 0, 1)
        img = img * (1 - edge[..., None]) + colors[ci] * edge[..., None]
    strokes = noise(h, w, 1.5, 14) * 0.05 + noise(h, w, 30, 30) * 0.05
    canvas = (np.sin(np.arange(w) * 2.2)[None, :] * np.sin(np.arange(h) * 2.2)[:, None]) * 0.025
    return np.clip(img * (1 + strokes + canvas)[..., None], 0, 1)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    wood = grain(256, 1024, rings=8)
    save("wood-h.webp", wood)
    save("wood-v.webp", wood.T)
    save("wood-back.webp", wood_boards(512, 1024, 4, vary=0.04))
    save("floor.webp", floor_planks(1024), quality=80)
    save("panel-v.webp", wood_boards(1024, 512, 4, horizontal=False))
    save("plaster.webp", plaster())
    save("concrete.webp", concrete())
    save("brick.webp", brick())
    save("cloth.webp", cloth(), quality=90)
    save("painting.webp", painting(), quality=85)
    save_grain("grain.webp")
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, "KB")
