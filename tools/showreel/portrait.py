"""Convierte el retrato de la web en puntos, para que las cuentas del
showreel puedan formarlo. Hace dos versiones: «oro», donde hay más puntos
cuanta más luz (se ve sobre fondo oscuro), y «tinta», donde hay más puntos
cuanta más sombra (se ve sobre papel, como un grabado de periódico).

Solo hace falta volver a usarlo si cambia img/foto-perfil.jpg.
Uso: python3 tools/showreel/portrait.py   (necesita numpy y Pillow)
"""
import base64
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '../../img/foto-perfil.jpg')
CROP = (20, 80, 500, 760)               # cabeza, cuello de la camisa y corbata
CW, CH = CROP[2] - CROP[0], CROP[3] - CROP[1]
SCALE = 2                                # resolución de trabajo
COUNT = {'gold': 13500, 'ink': 15500}

# Silueta dibujada a mano sobre el recorte (deja fuera el fondo de la foto)
OUTLINE = [
    (38, 168), (62, 158), (60, 135), (56, 95), (62, 84), (72, 106), (95, 95), (115, 68), (140, 38), (165, 28), (200, 20),
    (240, 26), (290, 34), (320, 32), (350, 40), (375, 46), (396, 60), (404, 78), (400, 98), (410, 112),
    (419, 130), (425, 152), (429, 172), (435, 200), (438, 230), (439, 255), (437, 270), (433, 283),
    (438, 290), (431, 301), (426, 311), (428, 325), (433, 345), (439, 360), (441, 375), (438, 389),
    (425, 395), (411, 395), (405, 402), (402, 409), (393, 415), (391, 430), (392, 440), (388, 451),
    (379, 462), (377, 472), (371, 489), (356, 503), (330, 515), (305, 513), (286, 509), (285, 530),
    (286, 550), (312, 565), (320, 590), (322, 630), (334, 680), (0, 680), (0, 620), (20, 570), (45, 520),
    (40, 480), (42, 440), (60, 412), (84, 395), (95, 385), (80, 365), (68, 340), (58, 310), (47, 285),
    (37, 250), (37, 225), (50, 195), (48, 182),
]


def blur(a, r):
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype('uint8'))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), float) / 255


def smooth(a, lo, hi):
    x = np.clip((a - lo) / (hi - lo), 0, 1)
    return x * x * (3 - 2 * x)


photo = np.asarray(Image.open(SRC).convert('RGB').crop(CROP), float) / 255
lum = photo @ np.array([.36, .50, .14])
mask = Image.new('L', (CW * 4, CH * 4), 0)
ImageDraw.Draw(mask).polygon([(x * 4, y * 4) for x, y in OUTLINE], fill=255)
mask = np.asarray(mask.resize((CW, CH), Image.LANCZOS), float) / 255
soft = blur(mask, 2.0)
yy, xx = np.mgrid[0:CH, 0:CW].astype(float)
bottom = np.clip((CH - 8 - yy) / 190, 0, 1) ** 1.2          # se deshace hacia abajo
hair = blur(mask * (lum < .30) * (yy < 400), 7) * (1 - smooth(blur(lum, 5), .16, .30))

# Oro: la luz manda; se realza el contraste local para que se lean los rizos
local = lum - blur(lum, 38) * .45
gold = np.clip((local - .012) / .50, 0, 1) ** .82
gold = np.clip(gold + hair * .55 * np.clip((local + .02) / .22, 0, 1) ** 1.1, 0, 1)
gold = np.where(gold < .05, 0, gold) * soft * bottom

# Tinta: la sombra manda; los brillos de la piel y la camisa quedan en papel
tone = np.clip(lum + (lum - blur(lum, 14)) * 1.1, 0, 1) ** .62
ink = np.clip((.80 - tone) / .62, 0, 1) ** 1.35
edge = np.clip(mask - blur(mask, 3.2), 0, 1) * 1.5              # perfil bien cerrado
ink = np.clip(ink + edge * (xx > 280) * (yy < 520) * .55, 0, 1)
ink = np.where(ink < .03, 0, ink) * mask * np.clip((CH - 8 - yy) / 250, 0, 1) ** 1.1


def stipple(density, n, seed):
    """Reparte n puntos según la densidad (centroides de Voronoi ponderados)."""
    w, h = CW * SCALE, CH * SCALE
    im = Image.fromarray(density.astype('float32')).resize((w, h), Image.BICUBIC)
    d = np.clip(np.asarray(im, float), 0, 1)
    weight = d ** 1.1
    flat = weight.ravel() + 1e-7
    rng = np.random.default_rng(seed)
    pick = rng.choice(flat.size, n, replace=False, p=weight.ravel() / weight.sum())
    pts = np.stack([pick % w, pick // w], 1) + rng.random((n, 2))
    gy, gx = np.mgrid[0:h, 0:w].astype(np.float32)

    def nearest(p):
        lab = np.full((h, w), -1, np.int32)
        lab[np.clip(p[:, 1].astype(int), 0, h - 1), np.clip(p[:, 0].astype(int), 0, w - 1)] = np.arange(n)
        px, py = p.astype(np.float32).T

        def dist(l):
            q = (px[l] - gx) ** 2 + (py[l] - gy) ** 2
            q[l < 0] = 1e12
            return q
        best = dist(lab)
        for s in (64, 32, 16, 8, 4, 2, 1, 1):
            for dy in (-s, 0, s):
                for dx in (-s, 0, s):
                    if not (dx or dy):
                        continue
                    r = np.full_like(lab, -1)
                    r[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = lab[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]
                    q = dist(r)
                    m = q < best
                    lab[m] = r[m]
                    best[m] = q[m]
        return lab.ravel()

    for _ in range(24):
        lab = nearest(pts)
        s = np.bincount(lab, flat, n)
        ok = s > 0
        nx = np.bincount(lab, flat * gx.ravel(), n)
        ny = np.bincount(lab, flat * gy.ravel(), n)
        pts[ok, 0] = nx[ok] / s[ok]
        pts[ok, 1] = ny[ok] / s[ok]
    val = np.bincount(lab, d.ravel(), n) / np.maximum(1, np.bincount(lab, minlength=n))
    return pts / SCALE, val


def pack(pts, val):
    xy = np.clip(pts / [CW, CH] * 65535, 0, 65535).astype('<u2')
    return base64.b64encode(xy.tobytes() + np.clip(val * 255, 0, 255).astype('u1').tobytes()).decode()


if __name__ == '__main__':
    out = ['// Generado por portrait.py a partir de img/foto-perfil.jpg. No editar a mano.',
           f'window.PORTRAIT = {{ w: {CW}, h: {CH}']
    for i, (name, dens) in enumerate((('gold', gold), ('ink', ink))):
        pts, val = stipple(dens, COUNT[name], 5 + i)
        out.append(f', {name}: {{ n: {COUNT[name]}, d: "{pack(pts, val)}" }}')
        if os.environ.get('PREVIEW'):
            fg, bg = ((242, 201, 76), (10, 10, 15)) if name == 'gold' else ((16, 14, 10), (247, 245, 240))
            im = Image.new('RGB', (CW * 4, CH * 4), bg)
            dr = ImageDraw.Draw(im)
            for (x, y), v in zip(pts * 4, val):
                r = 2.6 + 2.4 * v
                dr.ellipse((x - r, y - r, x + r, y + r), fill=fg)
            im.resize((CW * 2, CH * 2), Image.LANCZOS).save(os.path.join(os.environ['PREVIEW'], name + '.png'))
    out.append(' };')
    with open(os.path.join(HERE, 'portrait-data.js'), 'w') as f:
        f.write('\n'.join(out) + '\n')
    print('portrait-data.js listo')
