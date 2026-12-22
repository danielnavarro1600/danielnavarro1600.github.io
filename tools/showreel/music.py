"""Música y sonido del showreel, sintetizados desde cero con numpy.

Va a 120 pulsaciones por minuto (un compás = 2 s). Los tiempos en los que
algo encaja en pantalla (el retrato en el 8, la cifra −80 % en el 27…) son
los mismos que en film.js y aquí caen siempre sobre un golpe. Hay un motivo:
una sola nota de piano que es «el dato». Abre la pieza sola, reaparece sola
en el segundo 22 (la decisión) y la cierra en el 58.

Uso: python3 tools/showreel/music.py salida.wav
"""
import sys
import wave

import numpy as np

SR, DUR = 48000, 60.0
N = int(SR * DUR)
BEAT = 0.5
rng = np.random.default_rng(1600)


class Bus:
    """Una pista estéreo con su envío a la reverberación."""
    def __init__(self):
        self.d = np.zeros((2, N + SR * 6))
        self.s = np.zeros((2, N + SR * 6))

    def put(self, sig, t, gain=1.0, pan=0.0, send=0.25):
        i = int(round(t * SR))
        if i < 0:
            sig, i = sig[..., -i:], 0
        n = min(sig.shape[-1], self.d.shape[1] - i)
        if n <= 0:
            return
        a = (pan + 1) * np.pi / 4
        x = sig[..., :n] * gain
        st = x if x.ndim == 2 else np.stack([x * np.cos(a), x * np.sin(a)]) * 1.2
        self.d[:, i:i + n] += st
        self.s[:, i:i + n] += st * send


piano, strings, bass, arp, drums, fx = (Bus() for _ in range(6))


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tv(d):
    return np.arange(int(d * SR)) / SR


def band(x, lo=None, hi=None, order=2):
    n = x.shape[-1]
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-9
    g = np.ones_like(f)
    if lo:
        g /= np.sqrt(1 + (lo / f) ** (2 * order))
    if hi:
        g /= np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x) * g, n)


# ------------------------------------------------------------ instrumentos
def felt(m, d=4.0, vel=.7):
    """Piano de fieltro: cuerdas algo inarmónicas y un macillo blando."""
    t, f = tv(d), hz(m)
    b = 0.00018 * 2 ** ((m - 60) / 14)
    out = np.zeros((2, len(t)))
    for k in range(1, 15):
        fk = f * k * np.sqrt(1 + b * k * k)
        if fk > 9500:
            break
        amp = k ** -1.15 * np.exp(-(k - 1) * (.42 - .22 * vel)) * (1 if k != 7 else .5)
        dec = (.55 + .34 * k ** .9) * 2 ** ((m - 62) / 22)
        e = .72 * np.exp(-t * dec * 1.9) + .28 * np.exp(-t * dec * .45)
        for c, det in enumerate((-.35, .4)):
            out[c] += amp * e * np.sin(2 * np.pi * (fk + det * k ** .5) * t + rng.random() * .6)
    thump = band(rng.standard_normal(len(t)), 90, 700) * np.exp(-t * 55) * .22
    out = (out + thump) * np.minimum(1, t / .004) * np.minimum(1, (d - t) / .12)
    return out * vel


TABLE = {}


def saw(phase, top):
    if top not in TABLE:
        x = np.arange(4096) / 4096
        TABLE[top] = sum(np.sin(2 * np.pi * k * x) / k for k in range(1, top + 1)) * .6
    return np.interp(phase % 1, np.arange(4097) / 4096, np.append(TABLE[top], TABLE[top][0]))


def ensemble(m, d, a=.5, r=.9, bright=2200):
    """Sección de cuerda: diez arcos por nota, cada uno con su vibrato."""
    t, f = tv(d + r), hz(m)
    top = max(2, min(40, int(9000 / f)))
    out = np.zeros((2, len(t)))
    for v in range(10):
        det = rng.normal(0, .055)
        vib = .05 * np.sin(2 * np.pi * (4.6 + rng.random() * 1.2) * t + rng.random() * 6.3) * np.minimum(1, t / 1.2)
        ph = np.cumsum(f * 2 ** ((det + vib) / 12)) / SR + rng.random()
        p = (v / 9 - .5) * 1.5
        s = saw(ph, top)
        out[0] += s * np.cos((p + 1) * np.pi / 4)
        out[1] += s * np.sin((p + 1) * np.pi / 4)
    env = np.minimum(1, t / a) ** 1.4 * np.clip((d + r - t) / r, 0, 1) ** 1.6
    air = band(rng.standard_normal((2, len(t))), 2500, 7000) * .012
    return (band(out / 10, 90, bright, 1) + air) * env


def pluck(m, d=.7, soft=.5):
    """Cuerda pulsada y apagada (Karplus-Strong en frecuencia)."""
    t, f = tv(d), hz(m)
    s = np.zeros_like(t)
    for k in range(1, 12):
        if f * k > 9000:
            break
        s += np.sin(2 * np.pi * f * k * t) * k ** -1.1 * np.exp(-t * (5 + 3.2 * k * (.6 + soft)))
    return s * np.minimum(1, t / .002) * np.minimum(1, (d - t) / .05)


def glass(m, d=1.8, dec=3.2):
    """Una cuenta que suena: cristal con parciales de campana."""
    t, f = tv(d), hz(m)
    s = np.zeros_like(t)
    for r, a, q in ((1, 1, 1), (2.756, .42, 1.7), (5.404, .2, 2.8), (8.93, .08, 4.2)):
        if f * r < 15000:
            s += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dec * q)
    return s * np.minimum(1, t / .0015) * np.minimum(1, (d - t) / .05)


def sub(m, d, a=.02, r=.12):
    t, f = tv(d), hz(m)
    s = np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .14 * np.sin(6 * np.pi * f * t)
    return np.tanh(s * 1.1) * np.minimum(1, t / a) * np.clip((d - t) / r, 0, 1)


def kick(p=1.0):
    t = tv(.5)
    s = np.sin(2 * np.pi * np.cumsum(47 + 110 * np.exp(-t * 34)) / SR) * np.exp(-t * 8.5)
    return np.tanh((s + band(rng.standard_normal(len(t)), 1500, 5000) * np.exp(-t * 220) * .3) * 1.5) * p


def tom(m, p=1.0):
    t = tv(.9)
    f = hz(m)
    s = np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * np.exp(-t * 22))) / SR) * np.exp(-t * 5.5)
    return np.tanh((s + band(rng.standard_normal(len(t)), 200, 1800) * np.exp(-t * 40) * .35) * 1.3) * p


def snap():
    t = tv(.3)
    n = rng.standard_normal(len(t))
    e = np.exp(-t * 60) + .8 * np.exp(-np.maximum(0, t - .013) * 34) * (t > .013)
    return band(n * e, 1100, 6500) * 1.3


def shaker(a=1.0):
    t = tv(.09)
    return band(rng.standard_normal(len(t)), 6500, 13000) * np.sin(np.pi * np.minimum(1, t / .08)) ** 1.5 * a


def tick(f=3100):
    t = tv(.05)
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 160) + band(rng.standard_normal(len(t)), 4000, 11000) * np.exp(-t * 260) * .5


def boom(size=1.0, d=4.0):
    t = tv(d)
    s = np.sin(2 * np.pi * np.cumsum(33 + 58 * np.exp(-t * 7)) / SR) * np.exp(-t * 1.5)
    n = band(rng.standard_normal((2, len(t))), 50, 1500) * np.exp(-t * 4.5) * .5
    return np.tanh((s + n) * 1.4) * size


def swell(d, lo=250, hi=7000, tone=None):
    """Subida que se corta en seco justo cuando algo encaja."""
    t = tv(d)
    n = rng.standard_normal((2, len(t)))
    out = np.zeros_like(n)
    K = 28
    w = np.linspace(0, K, len(t))
    for c in range(K + 1):
        fc = lo * (hi / lo) ** (c / K)
        out += band(n, fc * .6, fc * 1.5) * np.clip(1 - np.abs(w - c), 0, 1)
    p = t / d
    if tone:
        out += .5 * sum(np.sin(2 * np.pi * hz(m) * t) for m in tone) / len(tone)
    return out * p ** 2.6 * np.minimum(1, (d - t) / .012)


def beads(t0, t1, dens, lo=84, hi=108, gain=.03, scale=(0, 2, 4, 7, 9), shape=None, send=.7, dec=9):
    """Lluvia de cuentas: cientos de notas diminutas afinadas en re."""
    n = int((t1 - t0) * dens)
    notes = [m for m in range(lo, hi) if (m - 62) % 12 in scale]
    for _ in range(n):
        u = rng.random()
        if shape:
            while rng.random() > shape(u):
                u = rng.random()
        fx.put(glass(int(rng.choice(notes)), .5, dec), t0 + u * (t1 - t0), gain * (.25 + rng.random() ** 2), float(rng.uniform(-.95, .95)), send)


# ------------------------------------------------------------ armonía
def chord(t, d, notes, gain=1.0, a=.5, r=.9, bright=2200, send=.45):
    for m in notes:
        strings.put(ensemble(m, d, a, r, bright), t, .15 * gain, 0, send)


def pch(t, notes, vel=.6, d=4.5, roll=.012, gain=.30):
    for i, m in enumerate(notes):
        piano.put(felt(m, d, vel), t + i * roll, gain, 0, .42)


def note(t, m, vel=.75, d=4.5, gain=.36, send=.5):
    piano.put(felt(m, d, vel), t, gain, 0, send)


def datum(t, gain=1.0):
    """El motivo: la nota del dato, un re con un halo de cristal."""
    note(t, 74, .85, 6, .46 * gain, .75)
    fx.put(glass(86, 3.5, 1.5), t, .075 * gain, .1, .9)


# 1 · Un dato (0-8) ----------------------------------------------------
datum(.5)
note(1.5, 74, .45, 4, .26, .8)
strings.put(ensemble(38, 8, 3.2, 1.2, 600), 0.4, .13, 0, .3)
beads(2.4, 8, 95, shape=lambda u: .35 + .65 * u, gain=.026)
chord(2.4, 1.7, (54, 59, 61, 66), .6, 1.0)
chord(4.0, 2.0, (55, 59, 62, 66), .8, .7)
chord(6.0, 1.95, (57, 59, 62, 64, 69), 1.05, .7, .1, 3000)
for t, m, v in ((2.75, 78, .5), (3.5, 73, .42), (4.0, 71, .4), (5.25, 78, .55), (6.0, 76, .55), (6.5, 74, .5), (7.0, 76, .6), (7.5, 81, .65)):
    note(t, m, v, 4, .32, .65)
bass.put(sub(35, 1.7, .4), 2.4, .20)
bass.put(sub(31, 2.0, .2), 4.0, .24)
bass.put(sub(33, 1.9, .2), 6.0, .28)
for k in range(8):                                           # pulso que se acelera hacia el encaje
    drums.put(tom(38, .5 + k * .05), 4 + k * .5, .16 + .02 * k, -.1, .5)
for k in range(16):
    drums.put(tick(2600 + 60 * k), 6 + k * .125, .02 + .003 * k, .4 * (-1) ** k, .3)
fx.put(swell(2.2, 300, 8000, (69, 76)), 5.8, .20, 0, .35)

# 2 · El retrato (8-14) --------------------------------------------------
fx.put(boom(1.1), 8, .46, 0, .5)
for m in (74, 78, 81, 86):
    fx.put(glass(m + 12, 4, 1.4), 8, .05, (m - 80) / 10, .9)
pch(8, (50, 57, 62, 66, 69), .8)
chord(8, 2.0, (50, 57, 62, 66, 69), 1.15, .12, .8, 3200)
chord(10, 2.0, (50, 55, 62, 66, 71), 1.05, .4, .8, 3000)
chord(12, 1.9, (52, 57, 61, 64, 69), 1.05, .4, .4, 3200)
pch(10, (43, 55, 62, 66), .62)
pch(12, (45, 57, 61, 64), .62)
THEME = ((0, 81, .85), (.75, 78, .65), (1, 81, .75), (1.5, 86, .85), (2.5, 85, .7), (3, 83, .72), (3.5, 81, .65), (4, 78, .75), (4.75, 76, .6), (5, 73, .62), (5.5, 76, .6))
for t, m, v in THEME:
    note(8 + t, m, v, 4, .34, .5)
for t, m in ((8, 38), (10, 31), (12, 33)):
    bass.put(sub(m, 1.95), t, .34, 0, .05)
beads(8, 9.2, 70, shape=lambda u: (1 - u) ** 2, gain=.03)
fx.put(swell(.9, 500, 9000), 9.4, .035, .3, .5)              # el dato subraya el nombre
beads(13, 14.2, 140, shape=lambda u: u, gain=.03)
fx.put(swell(1.2, 200, 9000), 12.8, .15, 0, .3)


# Ritmo y punteo de los tramos con impulso
def groove(t0, t1, full=True, hats=True, lift=0):
    n = int(round((t1 - t0) / BEAT))
    for k in range(n):
        t, q = t0 + k * BEAT, k % 4
        if q == 0 or (full and q == 2):
            drums.put(kick(), t, .50, 0, .04)
        if full and q == 1 and k % 8 == 5:
            drums.put(kick(.7), t + .25, .42, 0, .04)
        if q in (1, 3):
            drums.put(snap(), t, .15, .08, .4)
            if full:
                drums.put(tom(50, .7), t, .10, -.2, .4)
        if hats:
            for j in range(4):
                drums.put(shaker((.5, .9, .6, 1)[j]), t + j * .125, .075, .35 if j % 2 else -.25, .12)
    if lift:
        for k in range(lift):
            drums.put(tom(43 + k % 4 * 2, .6 + .4 * k / lift), t1 - (lift - k) * .125, .22, -.5 + k / lift, .4)


PAT = (0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 4, 3, 1, 2, 3, 4)


def arpeggio(t0, t1, notes, gain=.10, up=12):
    for k in range(int(round((t1 - t0) / .125))):
        m = notes[PAT[k % 16] % len(notes)] + up
        arp.put(pluck(m, .6, .35 + .3 * rng.random()), t0 + k * .125, gain * (1.25 if k % 4 == 0 else .7 + .2 * rng.random()), .5 * (-1) ** k, .35)


def pulse(t0, t1, m, gain=.34):
    for k in range(int(round((t1 - t0) / .25))):
        if k % 8 in (3, 6):
            continue
        bass.put(sub(m + (12 if k % 8 == 7 else 0), .23, .006, .07), t0 + k * .25, gain * (1 if k % 2 == 0 else .72), 0, .03)


# 3 · Del dato a la decisión (14-24) -------------------------------------
fx.put(boom(.8), 14, .38, 0, .4)
SEQ = ((14, 16, 35, (47, 54, 59, 62, 66)), (16, 18, 31, (43, 55, 59, 62, 66)), (18, 20, 38, (50, 54, 57, 62, 69)), (20, 21.95, 33, (45, 57, 59, 64, 69)))
for a, b, r, ch in SEQ:
    chord(a, b - a, ch, .8, .15, .4, 2600)
    pch(a, ch[1:], .6, 3)
    arpeggio(a, b, ch)
    pulse(a, b, r)
groove(14, 21, True, True)
beads(14, 16, 80, gain=.022)
beads(15.7, 16.4, 120, shape=lambda u: 1 - u, gain=.026)
for k in range(14):                                          # cada corriente encuentra su carril
    fx.put(glass((74, 78, 81, 83, 86, 90, 93)[k % 7], 1.2, 5), 16 + k * .0625, .04, -.8 + k * .12, .6)
for k in range(24):                                          # el cubo se monta capa a capa
    fx.put(glass(62 + (0, 4, 7, 9, 12, 16)[k % 6] + 12 * (k // 12), .8, 7), 18 + k * .05, .035, -.6 + k * .05, .5)
for m in (74, 81, 85, 88):
    fx.put(glass(m, 3, 2), 20, .05, (m - 80) / 10, .8)
drums.put(tom(38), 20, .34, 0, .5)
for k in range(8):
    drums.put(tom(38 + k, .5 + .07 * k), 21 + k * .125, .22, -.5 + k * .14, .4)
fx.put(swell(1.5, 200, 10000, (69, 73, 76)), 20.45, .30, 0, .2)
# 22: todo se reduce a un dato
datum(22, 1.15)
fx.put(boom(.9, 5), 22, .34, 0, .8)
chord(22.1, 1.8, (50, 57, 64), .5, .8, .6, 1500)
note(22.75, 78, .5, 4, .3, .7)
note(23.0, 81, .55, 4, .3, .7)
note(23.5, 76, .5, 4, .3, .7)

# 4 · Caso de cliente (24-34) ---------------------------------------------
for k in range(20):                                          # la torre crece
    arp.put(pluck((52, 55, 59, 62, 66)[k % 5] + 12 * (k // 5), .5), 24 + k * .0833, .05 + .003 * k, -.4 + k * .04, .4)
beads(24, 25.6, 90, gain=.022)
SEQ = ((24, 26, 28, (52, 55, 59, 62, 66)), (26, 28, 35, (47, 54, 59, 62, 66)), (28, 30, 31, (43, 55, 59, 62, 69)), (30, 32, 38, (50, 57, 62, 64, 66)), (32, 33.9, 33, (45, 57, 61, 64, 69)))
for a, b, r, ch in SEQ:
    chord(a, b - a, ch, .75, .15, .5, 2600)
    pch(a, ch[1:], .55, 3)
    if a >= 26:
        arpeggio(a, b, ch)
        pulse(a, b, r)
    else:
        bass.put(sub(r + 12, 1.95), a, .3)
groove(26, 34, True, True, 4)
for t in (26.0, 30.0):                                       # las capas que sobran salen disparadas
    beads(t, t + .9, 260, 78, 104, .03, shape=lambda u: 1 - .6 * u, dec=12)
    for k in range(16):
        fx.put(glass(98 - k * 2 + (k % 2), .4, 14), t + k * .034, .04, .6 - k * .06, .4)
    fx.put(swell(.95, 400, 9000), t + .05, .12, 0, .3)
for t, sz in ((27.0, 1.0), (31.0, 1.1), (32.5, .9)):         # y encajan
    fx.put(boom(sz, 2.5), t, .30, 0, .35)
    for m in (74, 78, 81, 86):
        fx.put(glass(m + (0 if t < 30 else 2 if t < 32 else -1), 2.6, 2.4), t, .06, (m - 80) / 9, .7)
fx.put(swell(.7, 400, 9000), 31.8, .10, 0, .3)
for t, m, v in ((26.5, 78, .6), (27, 83, .8), (28, 81, .65), (28.5, 78, .6), (29, 74, .6), (30.5, 76, .6), (31, 81, .8), (32, 85, .7), (32.5, 88, .85), (33.25, 85, .6), (33.5, 81, .6)):
    note(t, m, v, 3.5, .30, .45)

# 5 · Nueve dominios (34-39): una nota por dominio ---------------------------
SCALE = (62, 64, 66, 67, 69, 71, 73, 74, 76)
for k, m in enumerate(SCALE):
    t = 34.5 + k * .25
    note(t, m + 12, .6 + .03 * k, 3, .30, .5)
    fx.put(glass(m + 24, 2, 3), t, .055, -.7 + k * .17, .7)
    drums.put(tom(38 + k, .5), t, .14, -.5 + k * .12, .4)
chord(34, 2.0, (43, 55, 59, 62, 66), .7, .3, .5, 2200)
chord(36, .98, (45, 57, 61, 64, 69), .95, .2, .08, 3200)
bass.put(sub(31, 1.95), 34, .32)
bass.put(sub(33, .95), 36, .34)
for k in range(8):
    for j in range(2):
        drums.put(shaker(.6 + .3 * j), 34 + k * .25 + j * .125, .055, .3, .1)
fx.put(swell(1.2, 300, 9000, (69, 76)), 35.8, .20, 0, .25)
fx.put(boom(1.05), 37, .42, 0, .45)
pch(37, (47, 54, 59, 62, 66), .8)
chord(37, 1.9, (47, 54, 59, 61, 66), 1.0, .06, .8, 3000)
bass.put(sub(35, 1.95), 37, .34)
for m in (74, 78, 85, 90):
    fx.put(glass(m, 3.4, 1.8), 37, .055, (m - 82) / 10, .8)
arpeggio(37, 39, (47, 54, 59, 61, 66), .075)
for t, m in ((37.75, 85), (38, 83), (38.5, 78)):
    note(t, m, .55, 3.5, .28, .55)

# 6 · Formación (39-42): tres anillos, tres acordes -----------------------------
beads(39, 39.5, 100, gain=.022)
for t, r, ch, top in ((39.5, 43, (55, 59, 62, 66), 83), (40.0, 42, (54, 57, 62, 66), 86), (40.5, 40, (52, 55, 59, 66), 90)):
    pch(t, (r,) + ch, .7, 3.5)
    note(t, top, .75, 3.5, .32, .5)
    fx.put(glass(top, 2.8, 2), t, .06, (t - 40) * 1.2, .8)
    drums.put(tom(r, .8), t, .24, (t - 40) * .8, .45)
chord(39.5, .5, (55, 59, 62, 66), .8, .06, .3)
chord(40.0, .5, (54, 57, 62, 66), .85, .06, .3)
chord(40.5, .9, (52, 55, 59, 66), .9, .06, .5)
bass.put(sub(31, .48), 39.5, .3)
bass.put(sub(30, .48), 40.0, .3)
bass.put(sub(28, .95), 40.5, .3)
chord(41.4, 1.55, (52, 57, 62, 64, 69), .9, .3, .1, 2800)
bass.put(sub(33, 1.5), 41.5, .3)
for k in range(12):
    arp.put(pluck((57, 62, 64, 69, 74, 76)[k % 6] + 12, .5), 41.5 + k * .125, .06 + .005 * k, .5 * (-1) ** k, .35)
fx.put(swell(1.3, 300, 9000), 41.7, .15, 0, .25)

# 7 · Trayectoria (42-47): un peldaño, un acorde, siempre hacia arriba --------------
STEPS = ((43, 31, (55, 59, 62, 67), 79), (44, 33, (57, 61, 64, 69), 81), (45, 35, (59, 62, 66, 71), 83), (46, 38, (57, 62, 66, 69, 74), 86))
for i, (t, r, ch, top) in enumerate(STEPS):
    pch(t, (r + 12,) + ch, .7 + .06 * i, 3.5)
    note(t, top, .8 + .05 * i, 4, .36, .5)
    chord(t, .98 if i < 3 else 1.3, ch, .8 + .13 * i, .05, .3 if i < 3 else .8, 2600 + 400 * i)
    arpeggio(t, t + 1, ch, .085 + .008 * i)
    pulse(t, t + 1, r)
    drums.put(kick(), t, .52, 0, .04)
    drums.put(kick(.8), t + .5, .42, 0, .04)
    drums.put(snap(), t + .5, .16, .08, .4)
    fx.put(boom(.55 + .15 * i, 2), t, .26, 0, .35)
    fx.put(glass(top + 12, 2.4, 2.4), t, .06, -.4 + .27 * i, .7)
    for j in range(8):
        drums.put(shaker((.5, .9, .6, 1)[j % 4]), t + j * .125, .07, .3 * (-1) ** j, .12)

# 8 · Certificaciones (47-51): 34 estrellas ------------------------------------------
for i in range(34):
    m = (74, 76, 78, 81, 83)[i % 5] + 12 * (i // 12) + (0 if i % 2 else 12)
    fx.put(glass(min(m, 110), 1.6, 4), 47.4 + i * 1.6 / 34, .042, float(np.sin(i / 34 * 6.28)) * .85, .8)
chord(47.1, 1.9, (43, 55, 59, 62, 66), .8, .5, .3, 2200)
bass.put(sub(31, 1.9, .1), 47.1, .3)
for k in range(8):
    drums.put(tick(2800), 47 + k * .25, .035, .5 * (-1) ** k, .3)
fx.put(swell(1.0, 400, 9000), 48.0, .13, 0, .3)
fx.put(boom(.9), 49, .36, 0, .5)
pch(49, (52, 55, 59, 62, 66), .75)
chord(49, 2.0, (52, 55, 59, 62, 66), 1.0, .08, .8, 2800)
bass.put(sub(28, 1.95), 49, .32)
for m in (78, 83, 86, 90):
    fx.put(glass(m, 3.4, 1.7), 49, .05, (m - 84) / 8, .85)
for k in range(20):                                          # las 20 de inteligencia artificial
    fx.put(glass(86 + (0, 2, 4, 7, 9)[k % 5], 1.0, 6), 49.55 + k * .012, .03, -.7 + k * .07, .8)
for t, m, v in ((49.5, 86, .6), (50, 83, .55), (50.5, 81, .55)):
    note(t, m, v, 3.5, .30, .6)

# 9 · El valle amanece (51-55): crecida de toda la cuerda ---------------------------------
chord(51, 2.0, (43, 50, 55, 59, 62, 66, 71), 1.0, .5, .7, 2600, .55)
chord(53, 1.95, (45, 52, 57, 59, 64, 69, 73, 76), 1.35, .4, .05, 4200, .55)
bass.put(sub(31, 2.0, .1), 51, .34)
bass.put(sub(33, 1.95, .05), 53, .38)
for t, m, v in ((51, 78, .7), (51.5, 81, .7), (52, 86, .85), (52.75, 85, .7), (53, 83, .75), (53.5, 85, .8), (54, 88, .9), (54.5, 90, .95)):
    note(t, m, v, 3.5, .36, .55)
    strings.put(ensemble(m, .7, .12, .4, 4200), t, .13, 0, .5)
arpeggio(51, 53, (55, 59, 62, 66, 71), .075)
arpeggio(53, 55, (57, 61, 64, 69, 73), .10)
for k in range(16):
    drums.put(tom(38 + (k % 4) * 2, .4 + .6 * k / 16), 53 + k * .125, .10 + .012 * k, -.6 + k * .08, .5)
for t in (51, 52, 53, 53.5, 54, 54.5):
    drums.put(kick(.9), t, .42, 0, .1)
fx.put(swell(2.4, 250, 11000, (69, 73, 76, 81)), 52.55, .30, 0, .3)

# 10 · Papel (55-60): se va todo; queda el piano y el dato ---------------------------------
fx.put(boom(.7, 5), 55, .26, 0, .9)
for m in (74, 81, 86, 90):
    fx.put(glass(m, 4.5, 1.1), 55, .045, (m - 82) / 10, .95)
beads(55, 57, 45, 88, 110, .018, shape=lambda u: .3 + .7 * u, dec=12)
for t, ns, v in ((55.0, (55, 62, 66), .5), (56.0, (57, 62, 64), .5), (57.0, (43, 55, 62, 66, 71), .72)):
    pch(t, ns, v, 4.5, .02)
for t, m, v in ((55.5, 81, .5), (56.25, 78, .5), (56.5, 81, .55), (57.0, 86, .7), (57.5, 85, .55)):
    note(t, m, v, 4.5, .32, .55)
chord(57, .98, (55, 62, 66, 71), .45, .3, .4, 1800)
for t, g in ((57.0, 1), (57.5, .55), (58.0, .8)):            # la cuenta bota sobre el papel
    t1 = tv(.18)
    fx.put(band(rng.standard_normal(len(t1)), 180, 1400) * np.exp(-t1 * 60), t, .20 * g, .35, .25)
    fx.put(glass(93, .5, 16), t, .05 * g, .35, .4)
pch(58, (38, 50, 57, 62, 66), .72, 5, .018)
datum(58, 1.1)
chord(58, 1.2, (50, 57, 62, 66), .5, .5, 1.4, 1700)
note(58.5, 81, .42, 4, .26, .7)
note(59.0, 86, .36, 4, .22, .8)
bass.put(sub(38, 2.0, .05, 1.2), 58, .22)


# ------------------------------------------------------------ mezcla
def ir(seconds, seed):
    r, t = np.random.default_rng(seed), tv(seconds)
    n = r.standard_normal((2, len(t)))
    wet = band(n, 180, 6500, 1) * np.exp(-t * 2.3) + band(n, 180, 1800, 1) * np.exp(-t * 1.5) * .7
    wet[:, :int(.018 * SR)] = 0
    for k in range(9):                                       # primeras reflexiones
        wet[k % 2, int((.011 + .0061 * k * (1 + .13 * (k % 3))) * SR)] += 6 * .72 ** k
    return wet / np.sqrt(np.sum(wet ** 2, axis=1, keepdims=True))


def conv(x, h):
    n = 1 << int(np.ceil(np.log2(x.shape[1] + h.shape[1])))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(h, n), n)[:, :x.shape[1]]


# El bombo aparta un poco la cuerda y el bajo: así respira la mezcla
trig = np.abs(drums.d).max(0)
trig = band(trig, None, 40, 1)
duck = 1 - .32 * np.clip(trig / (np.percentile(trig, 99.5) + 1e-9), 0, 1)
strings.d *= duck
bass.d *= .5 + .5 * duck
arp.d *= duck
LEVEL = {'piano': (piano, 1.0), 'strings': (strings, 2.1), 'bass': (bass, .68), 'arp': (arp, 1.7), 'drums': (drums, .82), 'fx': (fx, .95)}
if '--stems' in sys.argv:                                    # para revisar la mezcla
    np.savez('/tmp/stems.npz', **{k: (b.d[:, :N] * g).astype('f4') for k, (b, g) in LEVEL.items()})
dry = sum(b.d * g for b, g in LEVEL.values())
send = sum(b.s * g for b, g in LEVEL.values())
mix = dry + conv(band(send, 140, None), ir(3.6, 7)) * .62
mix = mix[:, :N]
mix = band(mix, 28, 17500)

# Arco de intensidad: susurro al principio, silencio en la decisión, crecida
# hasta el amanecer y casi nada sobre el papel
FADER = ((0, .50), (2.3, .42), (6, .62), (7.95, .80), (8, 1.0), (13, .92), (14, 1.0), (21.9, 1.1), (22, .58), (24, .55), (26, .95), (33.8, 1.05), (34, .70),
         (36.5, .85), (37, 1.0), (39, .70), (42, .80), (43, .92), (46, 1.12), (47, .85), (47.3, .55), (48.9, .75), (49, .98), (50.9, .80), (51, .85),
         (54.9, 1.35), (55, .60), (56.9, .50), (57, .62), (58, .66), (60, .55))
mix *= np.interp(np.arange(N) / SR, *zip(*FADER))


def leveler(x, thr, ratio, att, rel):
    """Compresor de bus, suave, con un único control para los dos canales."""
    hop = 240
    e = np.sqrt(np.add.reduceat((x ** 2).mean(0), np.arange(0, x.shape[1], hop)) / hop + 1e-12)
    db, g, out = 20 * np.log10(e), 0.0, []
    for v in db:
        want = min(0, (thr - v) * (1 - 1 / ratio))
        k = att if want < g else rel
        g += (want - g) * k
        out.append(g)
    gain = 10 ** (np.interp(np.arange(x.shape[1]), np.arange(len(out)) * hop, out) / 20)
    return x * gain


mix /= np.percentile(np.abs(mix), 99.9)
mix = leveler(mix, -10, 1.7, .35, .03)
mix = np.tanh(mix * .95) / np.tanh(.95)
t = np.arange(N) / SR
mix *= np.clip(t / .03, 0, 1) * np.clip((DUR - t) / .9, 0, 1) ** 1.3
mix *= .8 / np.abs(mix).max()                                # ≈ −14 LUFS con el pico a −2 dB
pcm = np.clip(mix.T * 32767 + rng.uniform(-.5, .5, (N, 2)), -32768, 32767).astype('<i2')
with wave.open(sys.argv[1] if len(sys.argv) > 1 else 'music.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('música lista:', DUR, 's')
