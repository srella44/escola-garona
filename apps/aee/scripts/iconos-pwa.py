"""Iconos de la PWA de la AEE a partir de public/logo-aee.png (el logo real, sin nombres de personas).

    python3 apps/aee/scripts/iconos-pwa.py

Genera en public/icons/: icon-192.png, icon-512.png (logo sobre blanco con margen), maskable-192.png y
maskable-512.png (logo dentro de la zona segura del 80 % para las máscaras de Android) y apple-touch-icon.png
(180 px, sin transparencia: iOS pone negro donde no hay color). Necesita Pillow.
"""
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
LOGO = RAIZ / 'public' / 'logo-aee.png'
SALIDA = RAIZ / 'public' / 'icons'
FONDO = (255, 255, 255, 255)


def icono(lado: int, ocupa: float) -> Image.Image:
    logo = Image.open(LOGO).convert('RGBA')
    ancho = round(lado * ocupa)
    alto = round(logo.height * ancho / logo.width)
    logo = logo.resize((ancho, alto), Image.LANCZOS)
    lienzo = Image.new('RGBA', (lado, lado), FONDO)
    lienzo.alpha_composite(logo, ((lado - ancho) // 2, (lado - alto) // 2))
    return lienzo.convert('RGB')


def main() -> None:
    SALIDA.mkdir(parents=True, exist_ok=True)
    for lado in (192, 512):
        icono(lado, 0.86).save(SALIDA / f'icon-{lado}.png', optimize=True)
        # Zona segura de las máscaras: un círculo del 80 % del lado; el logo (ancho) cabe en ~68 %.
        icono(lado, 0.68).save(SALIDA / f'maskable-{lado}.png', optimize=True)
    icono(180, 0.84).save(SALIDA / 'apple-touch-icon.png', optimize=True)


if __name__ == '__main__':
    main()
