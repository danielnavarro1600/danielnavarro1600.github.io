"""Música original del showreel, sintetizada desde cero con numpy.

Va a 96 pulsaciones por minuto (un compás = 2,5 s), así que cada cambio
de escena cae en un compás y los golpes, campanas y barridos coinciden
con lo que pasa en pantalla (los mismos tiempos que reel.js).

Uso: python3 tools/showreel/music.py salida.wav [segundos]
"""
import sys, wave
import numpy as np

SR = 48000
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 60.0
N = int(SR * DUR)
BEAT = 0.625
BAR = 2.5
rng = np.random.default_rng(1600)

L = np.zeros(N); Rt = np.zeros(N)          # mezcla seca
SL = np.zeros(N); SR_ = np.zeros(N)        # envío a reverb


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def put(sig, t, gain=1.0, pan=0.0, send=0.25):
    """Suma una señal mono en el instante t (s), con panorama y envío a reverb."""
    i = int(round(t * SR))
    if i >= N:
        return
    if i < 0:
        sig = sig[-i:]; i = 0
    sig = sig[: N - i] * gain
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gl
    Rt[i:i + len(sig)] += sig * gr
    SL[i:i + len(sig)] += sig * gl * send
    SR_[i:i + len(sig)] += sig * gr * send


def spectral(sig, lo=None, hi=None, slope=2):
    """Filtro suave en frecuencia (paso alto en lo, paso bajo en hi)."""
    n = len(sig)
    F = np.fft.rfft(sig)
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-9
    g = np.ones_like(f)
    if lo:
        g *= 1 / np.sqrt(1 + (lo / f) ** (2 * slope))
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** (2 * slope))
    return np.fft.irfft(F * g, n)


def env(n, a, r, curve=4.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    rel = np.clip((t - (n / SR - r)) / max(r, 1e-4), 0, 1)
    return e * (1 - rel) ** 1.5


def tvec(d):
    return np.arange(int(d * SR)) / SR


# ---------------------------------------------------------------- voces
def pad_note(m, d, bright=10):
    t = tvec(d)
    s = np.zeros_like(t)
    for det in (-0.09, 0.0, 0.11):
        f = hz(m + det)
        ph = rng.random() * 6.28
        for k in range(1, bright + 1):
            if f * k > 9000:
                break
            s += np.sin(2 * np.pi * f * k * t + ph * k) / k ** 1.25
    return s / 3


def bell(m, d=2.2, ratio=3.5, idx=2.4, decay=2.6):
    t = tvec(d)
    f = hz(m)
    mod = np.sin(2 * np.pi * f * ratio * t) * idx * np.exp(-t * 6)
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t * decay) * np.minimum(1, t / 0.002)


def pluck(m, d=0.6):
    t = tvec(d)
    f = hz(m)
    mod = np.sin(2 * np.pi * f * 2 * t) * 1.6 * np.exp(-t * 14)
    s = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 7.5)
    return s * np.minimum(1, t / 0.003)


def kick(d=0.5, punch=1.0):
    t = tvec(d)
    f = 45 + 95 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 7) * punch
    click = rng.standard_normal(len(t)) * np.exp(-t * 300) * 0.25
    return np.tanh((s + click) * 1.6)


def clap(d=0.4):
    t = tvec(d)
    n = rng.standard_normal(len(t))
    e = np.exp(-t * 22) + 0.6 * np.exp(-((t - 0.012) % 0.011) * 400) * (t < 0.035)
    s = spectral(n * e, 900, 5200)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.3
    return s * 1.4 + tone


def hat(d=0.09, open_=False):
    t = tvec(0.35 if open_ else d)
    n = rng.standard_normal(len(t))
    s = spectral(n, 7000, 16000) * np.exp(-t * (9 if open_ else 55))
    return s


def sub(m, d, pulse=False):
    t = tvec(d)
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2 * t + 0.4) + 0.22 * np.sin(2 * np.pi * f * 3 * t + 1.1) + 0.1 * np.sin(2 * np.pi * f * 4 * t)
    e = env(len(t), 0.008 if pulse else 0.05, 0.06 if pulse else 0.4)
    if pulse:
        e *= np.exp(-t * 3.2)
    return np.tanh(s * e * 1.3)


def impact(d=3.5, size=1.0):
    t = tvec(d)
    f = 30 + 60 * np.exp(-t * 6)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    noise = spectral(rng.standard_normal(len(t)), 60, 2500) * np.exp(-t * 6) * 0.3
    return np.tanh((boom + noise) * 1.5) * size


def riser(d=2.0, lo=300, hi=6000):
    t = tvec(d)
    p = t / d
    n = rng.standard_normal(len(t))
    out = np.zeros_like(t)
    # barrido en trozos: el filtro sube con el tiempo
    chunks = 24
    for c in range(chunks):
        a, b = c * len(t) // chunks, (c + 1) * len(t) // chunks
        fc = lo * (hi / lo) ** (c / chunks)
        out[a:b] = spectral(n[a:b], fc * 0.6, fc * 1.6)
    glide = np.sin(2 * np.pi * np.cumsum(200 * 2 ** (p * 3)) / SR) * 0.15
    return (out + glide) * p ** 2.2


def whoosh_down(d=1.0):
    t = tvec(d)
    p = t / d
    f = 1800 * (1 - p) ** 2 + 90
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
    n = spectral(rng.standard_normal(len(t)), 400, 4000) * 0.35
    return (s + n) * np.sin(np.pi * np.minimum(1, p * 1.15)) ** 2


def sparkle(m):
    return bell(m, 1.2, ratio=5.0, idx=1.2, decay=5.0)


# ---------------------------------------------------------------- armonía
CH = {
    'Bm': (47, [59, 62, 66, 73]),
    'G': (43, [55, 59, 62, 66]),
    'D': (38, [57, 62, 66, 76]),
    'A': (45, [57, 61, 64, 71]),
    'Dend': (38, [50, 57, 62, 66, 69, 76]),
}
PROG = ['Bm', 'G', 'D', 'A']
NBARS = int(round(DUR / BAR))
chords = [PROG[b % 4] for b in range(NBARS)]
chords[-2:] = ['Dend', 'Dend']
PENTA = [62, 64, 66, 69, 71]  # re mayor pentatónica


def section(b):
    t = b * BAR
    if t < 5: return 'intro'
    if t < 10: return 'name'
    if t < 17.5: return 'flow'
    if t < 42.5: return 'groove'
    if t < 47.5: return 'break'
    if t < 50: return 'method'
    if t < 55: return 'drop'
    return 'end'


# Pad: un acorde por compás, con fundido entre compases
for b in range(NBARS):
    root, notes = CH[chords[b]]
    sec = section(b)
    d = BAR + 1.6 if b < NBARS - 1 else BAR + 0.1
    lvl = {'intro': .8, 'name': .7, 'flow': .6, 'groove': .5, 'break': .85, 'method': .45, 'drop': .55, 'end': .9}[sec]
    if b == 0:
        lvl_env = np.linspace(0, 1, int(d * SR)) ** 1.5
    else:
        lvl_env = 1
    for j, m in enumerate(notes):
        s = pad_note(m, d, bright=6 if sec in ('intro', 'break') else 9)
        s = s * env(len(s), 0.5 if b else 2.0, 1.4) * lvl_env
        put(s, b * BAR - (0.25 if b else 0), 0.085 * lvl, pan=(j / max(1, len(notes) - 1) - .5) * .9, send=.6)

# Bajo
for b in range(NBARS):
    root, _ = CH[chords[b]]
    sec = section(b)
    t0 = b * BAR
    if sec in ('name', 'flow', 'break', 'end'):
        put(sub(root, BAR + .2), t0, .1, send=.05)
    elif sec in ('groove', 'drop'):
        for k in range(8):
            if k in (3, 7) and b % 2:
                continue
            put(sub(root + (12 if k in (6,) else 0), BEAT / 2 + .05, pulse=True), t0 + k * BEAT / 2, .14, send=.02)
    elif sec == 'method':
        for k in range(4):
            put(sub(root, BEAT * .9, pulse=True), t0 + k * BEAT, .15, send=.02)

# Arpegio (punteo) en flujo, groove y final del mundo
ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 1, 3, 2]
for b in range(NBARS):
    sec = section(b)
    if sec not in ('flow', 'groove', 'drop'):
        continue
    _, notes = CH[chords[b]]
    for k in range(16):
        m = notes[ARP[k] % len(notes)] + 12
        acc = 1.0 if k % 4 == 0 else 0.65
        put(pluck(m, .5), b * BAR + k * BEAT / 4, .12 * acc * (0.8 if sec == 'flow' else 1), pan=(0.35 if k % 2 else -0.35), send=.35)

# Batería
for b in range(NBARS):
    sec = section(b)
    t0 = b * BAR
    if sec == 'flow':
        for k in (0, 2):
            put(kick(punch=.8), t0 + k * BEAT, .3, send=.03)
        for k in range(8):
            put(hat(), t0 + k * BEAT / 2, .05 * (1.0 if k % 2 else .55), pan=.25, send=.05)
    elif sec in ('groove', 'drop'):
        kpat = [0, 2, 2.75] if b % 2 else [0, 2]
        for k in kpat:
            put(kick(), t0 + k * BEAT, .38, send=.03)
        for k in (1, 3):
            put(clap(), t0 + k * BEAT, .22, pan=-.05, send=.3)
        for k in range(16):
            put(hat(), t0 + k * BEAT / 4, .045 * (1.0 if k % 2 == 0 else .55), pan=.3, send=.04)
        put(hat(open_=True), t0 + 3.5 * BEAT, .05, pan=-.3, send=.1)
    elif sec == 'method':
        for k in range(4):
            put(kick(punch=1.1), t0 + k * BEAT, .42, send=.05)

# Golpes de escena
for t, s in [(5.0, .55), (17.5, .75), (22.5, .7), (27.5, .45), (32.5, .45), (37.5, .45), (42.5, .5), (50.0, .9), (55.0, .8)]:
    put(impact(size=1.0), t, .32 * s, send=.55)
for t in (10.0,):
    put(impact(size=.6), t, .3, send=.6)
# Platos invertidos (subida de ruido) antes de los cambios grandes
for t, d in [(5.0, 1.6), (17.5, 2.0), (42.5, 1.4), (50.0, 2.4), (55.0, 1.4)]:
    put(riser(d), t - d, .12, send=.4)

# Intro: una campana por palabra y la línea final
for t, m in [(1.25, 71), (2.5, 74), (3.75, 78)]:
    put(bell(m, 3.0), t, .16, pan=.0, send=.7)
    put(bell(m - 12, 3.0, ratio=2.0, idx=1.0), t, .08, send=.6)
put(bell(83, 2.0, ratio=5, idx=1.0, decay=3), 3.95, .06, pan=.4, send=.8)

# Flujo: cada estación suena cuando llega el río (mismo cálculo que reel.js)
def ein(p): return 4 * p ** 3 if p < .5 else 1 - (-2 * p + 2) ** 3 / 2
def inv(y):
    lo, hi = 0.0, 1.0
    for _ in range(40):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if ein(m) < y else (lo, m)
    return (lo + hi) / 2
for i, k in enumerate((1, 3, 5, 7)):
    t = 10.45 + 4.75 * inv(k / 8)
    put(bell([66, 69, 71, 74][i] + 12, 2.0), t, .13, pan=-.6 + i * .4, send=.6)

# Caso 02: las barras se encogen (barrido hacia abajo) y las cifras
for t in (18.75, 19.375):
    put(whoosh_down(1.0), t, .3, send=.3)
    put(bell(78, 1.6), t + 0.95, .07, send=.5)
for i, t in enumerate((23.1, 23.52, 23.94)):
    put(bell([74, 78, 81][i], 1.5, ratio=2.0, idx=1.4), t, .1, pan=.4, send=.5)

# Caso 01: una nota por dominio, subiendo la escala
for i in range(9):
    m = PENTA[i % 5] + 12 + (12 if i >= 5 else 0)
    put(bell(m, 1.4, ratio=2.0, idx=1.6, decay=3.5), 28.75 + i * .2, .085, pan=-.6 + i * .15, send=.5)

# Trayectoria: un peldaño, una nota
for i in range(4):
    put(bell([62, 66, 69, 74][i] + 12, 1.8, ratio=2.0, idx=1.2), 33.0 + i * .5, .12, pan=-.3 + i * .2, send=.5)

# Formación
for i, t in enumerate((38.1, 38.55, 39.0)):
    put(bell([69, 73, 76][i] + 12, 1.8), t, .09, send=.6)

# Certificaciones: un destello por estrella y un acorde al aparecer la IA
for i in range(34):
    m = PENTA[int(rng.integers(0, 5))] + 24
    put(sparkle(m), 43.0 + i * .052, .03 + .01 * rng.random(), pan=float(rng.uniform(-.8, .8)), send=.8)
for m in (74, 78, 81, 86):
    put(bell(m, 3.5, ratio=3.0, idx=1.2, decay=1.4), 45.1, .06, send=.8)

# Método: acordes en cada palabra y subida hacia el mundo 3D
_, An = CH['A']
for k in range(4):
    for m in An:
        put(pluck(m + 12, .45), 47.5 + k * BEAT, .07, send=.3)
put(riser(1.25, 400, 9000), 48.75, .28, send=.3)

# Cierre: campana final con la dirección de la web
for m in (74, 78, 81):
    put(bell(m, 4.0, ratio=2.0, idx=1.0, decay=1.1), 56.9, .07, send=.8)
put(bell(86, 4.0, ratio=3.5, idx=1.0, decay=1.3), 57.2, .05, send=.9)

# ---------------------------------------------------------------- reverb
def ir(seconds, seed):
    r = np.random.default_rng(seed)
    t = tvec(seconds)
    n = r.standard_normal(len(t)) * np.exp(-t * 2.2)
    n = spectral(n, 120, 7000)
    n[: int(0.012 * SR)] = 0
    return n / np.sqrt(np.sum(n ** 2))


def conv(x, h):
    n = len(x) + len(h)
    nfft = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)
    return y[: len(x)]


wl = conv(SL, ir(3.2, 1)) * 0.9
wr = conv(SR_, ir(3.2, 2)) * 0.9
mixL, mixR = L + wl, Rt + wr

# Fundido final y pequeño compresor de bus
tail = np.clip((DUR - np.arange(N) / SR) / 1.6, 0, 1) ** 1.5
mixL *= tail; mixR *= tail
start = np.clip(np.arange(N) / SR / 0.05, 0, 1)
mixL *= start; mixR *= start
peak = max(np.max(np.abs(mixL)), np.max(np.abs(mixR)))
mixL, mixR = mixL / peak, mixR / peak
mixL, mixR = np.tanh(mixL * 1.1) * 0.88, np.tanh(mixR * 1.1) * 0.88

out = np.stack([mixL, mixR], 1)
pcm = np.clip(out * 32767 + rng.uniform(-.5, .5, out.shape), -32768, 32767).astype('<i2')
with wave.open(sys.argv[1] if len(sys.argv) > 1 else 'music.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok', DUR, 's')
