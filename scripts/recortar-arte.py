"""Recorta las ilustraciones de Partyed desde los píxeles originales.

Los PNG exportados traen una transparencia que borra parte de las líneas, así que
se ignora y se vuelve a calcular: la figura es lo blanco más el contorno negro,
y el fondo (gris) queda fuera.
Uso: python3 scripts/recortar-arte.py <carpeta con los PNG originales>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SCALE = 4
GOLD = (255, 204, 61)
FILES = {
    '01_sin_contexto': ('contexto', False),
    '02_dedocracia': ('dedocracia', False),
    '03_confesionario': ('confesionario', False),
    '04_sin_salida': ('salida', False),
    '05_corona': ('corona', True),
    '06_trofeo': ('trofeo', True),
    '07_mascota_cartas': ('mascota', False),
}


def cut(path, gold):
    rgb = Image.open(path).convert('RGB')
    big = np.array(rgb.resize((rgb.width * SCALE, rgb.height * SCALE), Image.LANCZOS)).astype(float)
    white = big.min(axis=2) > 175
    black = big.max(axis=2) < 40
    # El negro solo cuenta junto a algo blanco: así no entran las zonas oscuras del fondo.
    ink, _ = ndimage.label(black)
    near = np.unique(ink[black & ndimage.binary_dilation(white, iterations=3 * SCALE)])
    outline = np.isin(ink, near[near > 0])
    shape = ndimage.binary_closing(white | outline, iterations=SCALE)
    # Los huecos chicos son parte del dibujo; los grandes (las asas) se ven a través.
    holes, total = ndimage.label(ndimage.binary_fill_holes(shape) & ~shape)
    sizes = ndimage.sum(np.ones_like(holes), holes, range(1, total + 1))
    shape |= np.isin(holes, np.flatnonzero(sizes < 250 * SCALE * SCALE) + 1)
    labels, count = ndimage.label(shape)
    keep = np.zeros_like(shape)
    for i in range(1, count + 1):
        part = labels == i
        rows = np.where(part.any(axis=1))[0]
        # Fuera los restos de dibujos vecinos (tocan arriba o abajo) y las motas.
        if rows[0] <= SCALE or rows[-1] >= shape.shape[0] - SCALE - 1:
            continue
        if (part & white).sum() > 40 * SCALE * SCALE:
            keep |= part
    tone = np.clip((big.mean(axis=2) - 40) / 160, 0, 1)
    color = GOLD if gold else (255, 255, 255)
    out = np.dstack([tone * c for c in color] + [keep * 255.0]).astype('uint8')
    image = Image.fromarray(out, 'RGBA').resize(rgb.size, Image.LANCZOS)
    return image.crop(image.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())


if __name__ == '__main__':
    source = Path(sys.argv[1])
    target = Path(__file__).resolve().parent.parent / 'public' / 'img'
    for name, (output, gold) in FILES.items():
        cut(source / f'{name}_lineart.png', gold).save(target / f'{output}.png', optimize=True)
