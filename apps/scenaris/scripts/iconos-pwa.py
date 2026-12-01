"""Iconos de la PWA de Scenaris (provisionales: montañas blancas sobre petròli, sin logo ni nombres).

    python3 apps/scenaris/scripts/iconos-pwa.py

Genera en public/icons/: icon-192/512, maskable-192/512 (dibujo dentro de la zona segura del 80 %) y
apple-touch-icon (180 px). Necesita Pillow. Sustituir cuando haya logo definitivo (docs/pendientes.md).
"""
from pathlib import Path
from PIL import Image, ImageDraw

SALIDA = Path(__file__).resolve().parent.parent / 'public' / 'icons'
PETROLI = (23, 79, 90)
CORAU = (221, 138, 120)


def icono(lado: int, ocupa: float) -> Image.Image:
    im = Image.new('RGB', (lado, lado), PETROLI)
    d = ImageDraw.Draw(im)
    a = lado * ocupa
    x0, y0 = (lado - a) / 2, (lado - a) / 2
    base = y0 + a * 0.82
    d.polygon([(x0, base), (x0 + a * 0.38, y0 + a * 0.22), (x0 + a * 0.62, base)], fill=(255, 255, 255))
    d.polygon([(x0 + a * 0.40, base), (x0 + a * 0.70, y0 + a * 0.40), (x0 + a, base)], fill=(210, 228, 232))
    d.ellipse([x0 + a * 0.72, y0 + a * 0.08, x0 + a * 0.90, y0 + a * 0.26], fill=CORAU)
    return im


def main() -> None:
    SALIDA.mkdir(parents=True, exist_ok=True)
    for lado in (192, 512):
        icono(lado, 0.78).save(SALIDA / f'icon-{lado}.png', optimize=True)
        icono(lado, 0.6).save(SALIDA / f'maskable-{lado}.png', optimize=True)
    icono(180, 0.76).save(SALIDA / 'apple-touch-icon.png', optimize=True)


if __name__ == '__main__':
    main()
