"""Mapa de normales de la madera del mueble (vista 3D).

Parte de la misma veta que el color (wood-h.webp): los poros y las vetas oscuras quedan
hundidos y la luz rasante los marca. Se suma un poro fino alargado en el sentido de la veta
para que de cerca la madera no parezca plástico. Repetible sin costuras (diferencias
circulares con np.roll).

Uso:  python3 script/textura_relieve.py
Salida: app/frontend/assets/textures/real/wood-h-nor.webp (normal OpenGL, verde hacia arriba)
"""
import os
import numpy as np
from PIL import Image

DIR = os.path.join(os.path.dirname(__file__), "..", "app", "frontend", "assets", "textures", "real")
rng = np.random.default_rng(11)


def periodic_noise(h, w, sy, sx):
    fy = np.fft.fftfreq(h)[:, None] * sy
    fx = np.fft.fftfreq(w)[None, :] * sx
    spectrum = np.fft.fft2(rng.standard_normal((h, w))) * np.exp(-(fx**2 + fy**2) * 3)
    spectrum[0, 0] = 0
    n = np.real(np.fft.ifft2(spectrum))
    return (n - n.mean()) / (n.std() + 1e-9)


def blur(a, r):
    """Desenfoque gaussiano periódico (FFT)."""
    h, w = a.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx**2 + fy**2))))


def main():
    img = np.asarray(Image.open(os.path.join(DIR, "wood-h.webp")).convert("L"), np.float32) / 255
    h, w = img.shape
    # Altura: la veta (suavizada) más poros finos estirados a lo largo de x
    height = blur(img, 1.2)
    height = (height - height.mean()) / (height.std() + 1e-9)
    pores = periodic_noise(h, w, 10, 160)
    pores = np.minimum(pores, 0) * 0.55  # solo hacia dentro: son huecos
    height = height * 0.8 + pores
    strength = 2.2
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * strength
    # En la imagen la fila 0 es arriba: dy de la imagen va hacia abajo, en OpenGL v va hacia arriba
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    rgb = ((n * 0.5 + 0.5) * 255).round().astype(np.uint8)
    Image.fromarray(rgb, "RGB").save(os.path.join(DIR, "wood-h-nor.webp"), "WEBP", quality=88, method=6)
    print("wood-h-nor.webp", rgb.shape)


if __name__ == "__main__":
    main()
