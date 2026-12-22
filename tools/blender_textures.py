"""
Kachelbare Oberflächen aus echter Geometrie (Blender/Cycles, von oben gerendert).

  blend/bin/python tools/blender_textures.py            alle Kacheln + Atlas
  blend/bin/python tools/blender_textures.py gras rinde nur diese neu (Rest aus dem Zwischenspeicher)

Jede Kachel: R = Helligkeit (128 = neutral, wird mit der Farbe des Modells malgenommen),
G/B = Normale. 16 Kacheln (4x4) ergeben docs/img/tex.webp. Damit es nahtlos wird,
liegt jede Kachel 3x3-mal nebeneinander und die Kamera sieht nur die mittlere.
"""
import bpy, sys, os, math
import numpy as np

N = 512
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.environ.get("TEXCACHE", "/tmp/texcache")
os.makedirs(CACHE, exist_ok=True)
NAMES = ["gras", "erde", "fels", "rinde", "bretter", "pflaster", "laub", "putz", "dach", "metall", "sand", "waldboden", "stoff", "moos", "kies", "eis"]


# ---------------- Bausteine: Netz aus vielen kleinen Teilen ----------------
class Mesh:
    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], 0

    def add(self, v, f, c):
        v = np.asarray(v, float)
        self.v.append(v)
        self.f.append(np.asarray(f, int) + self.n)
        self.c.append(np.broadcast_to(np.asarray(c, float), (len(v),)).copy())
        self.n += len(v)


def pnoise(n, beta, seed, sx=1.0, sy=1.0):
    """nahtloses Rauschen (über das Spektrum), Mittel 0, Streuung 1"""
    r = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n) * n * sx
    fy = np.fft.fftfreq(n) * n * sy
    k = np.sqrt(fx[None, :] ** 2 + fy[:, None] ** 2)
    k[0, 0] = 1
    a = np.fft.fft2(r.standard_normal((n, n))) * k ** (-beta)
    a[0, 0] = 0
    h = np.real(np.fft.ifft2(a))
    return h / h.std()


def voronoi(n, pts):
    """nahtlos: Abstand zum nächsten und zweitnächsten Punkt und dessen Nummer"""
    g = (np.arange(n) + 0.5) / n
    X, Y = np.meshgrid(g, g)
    d1 = np.full((n, n), 9.0)
    d2 = np.full((n, n), 9.0)
    idx = np.zeros((n, n), int)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(X - px)
        dy = np.abs(Y - py)
        d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
        m = d < d1
        d2 = np.where(m, d1, np.minimum(d2, d))
        idx = np.where(m, i, idx)
        d1 = np.where(m, d, d1)
    return d1, d2, idx


def field(m, h, c):
    """Höhenfeld (n x n, Kachel 0..1) als 3x3-Netz"""
    n = h.shape[0]
    H = np.tile(h, (3, 3))
    Cc = np.tile(np.broadcast_to(c, h.shape), (3, 3))
    pad = n // 6
    a, b = n - pad, 2 * n + pad + 1
    H, Cc = H[a:b, a:b], Cc[a:b, a:b]
    s = H.shape[0]
    g = (np.arange(s) - pad) / n
    X, Y = np.meshgrid(g, g)
    i = np.arange(s * s).reshape(s, s)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    m.add(np.stack([X.ravel(), Y.ravel(), H.ravel()], 1), f, Cc.ravel())


def many(m, base_v, base_f, xs, ys, zs, size, rot, tilt, tdir, col, sy=None):
    """viele Kopien eines Teils, am Rand auf der anderen Seite wiederholt"""
    base_v = np.asarray(base_v, float)
    base_f = np.asarray(base_f, int)
    pad = 0.13
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            k = (xs + ox > -pad) & (xs + ox < 1 + pad) & (ys + oy > -pad) & (ys + oy < 1 + pad)
            cnt = int(k.sum())
            if not cnt:
                continue
            s = size[k][:, None]
            v = base_v[None] * np.stack([s, s if sy is None else sy[k][:, None], s], -1)
            t, td = tilt[k][:, None], tdir[k][:, None]
            # kippen um die y-Achse, dann drehen
            x = v[..., 0] * np.cos(t) + v[..., 2] * np.sin(t)
            z = -v[..., 0] * np.sin(t) + v[..., 2] * np.cos(t)
            y = v[..., 1]
            r = rot[k][:, None] + td * 0
            X = x * np.cos(r) - y * np.sin(r) + xs[k][:, None] + ox
            Y = x * np.sin(r) + y * np.cos(r) + ys[k][:, None] + oy
            Z = z + zs[k][:, None]
            nv = len(base_v)
            f = (base_f[None] + (np.arange(cnt) * nv)[:, None, None]).reshape(-1, 3)
            m.add(np.stack([X, Y, Z], -1).reshape(-1, 3), f, np.repeat(col[k], nv))


def pebble(seed=1, seg=9):
    """abgeflachter Kiesel"""
    r = np.random.default_rng(seed)
    v, f = [[0, 0, 0.55]], []
    for j, (rr, z) in enumerate([(0.55, 0.47), (0.9, 0.2), (1.0, -0.2)]):
        for i in range(seg):
            a = 2 * math.pi * i / seg
            q = rr * (1 + r.uniform(-0.12, 0.12))
            v.append([math.cos(a) * q, math.sin(a) * q, z + r.uniform(-0.05, 0.05)])
    for i in range(seg):
        f.append([0, 1 + i, 1 + (i + 1) % seg])
        for j in range(2):
            a, b = 1 + j * seg + i, 1 + j * seg + (i + 1) % seg
            f += [[a, a + seg, b + seg], [a, b + seg, b]]
    return v, f


def leaf(w=0.42, curl=0.18, seg=5):
    """Blatt mit Mittelrippe entlang x"""
    v, f = [], []
    for i in range(seg + 1):
        t = i / seg
        ww = w * math.sin(math.pi * min(1, t * 0.92 + 0.06)) ** 0.8
        z = curl * math.sin(t * math.pi) + 0.02
        v += [[t - 0.5, -ww, z + ww * 0.35], [t - 0.5, 0, z], [t - 0.5, ww, z + ww * 0.35]]
    for i in range(seg):
        a = i * 3
        f += [[a, a + 3, a + 4], [a, a + 4, a + 1], [a + 1, a + 4, a + 5], [a + 1, a + 5, a + 2]]
    return v, f


def rnd(seed, n):
    r = np.random.default_rng(seed)
    return r, r.uniform(0, 1, n), r.uniform(0, 1, n)


# ---------------- die Kacheln ----------------
def gras(m):
    field(m, pnoise(96, 1.6, 3) * 0.004, 0.10)
    r, x, y = rnd(5, 9500)
    n = len(x)
    # Halm: schmal, nach oben spitz und gebogen
    seg = 4
    v, f = [], []
    for i in range(seg + 1):
        t = i / seg
        w = 0.055 * (1 - t * 0.92)
        bx = 0.75 * t ** 1.7
        v += [[bx, -w, t * 0.8 - 0.05 * t * t], [bx, w, t * 0.8 - 0.05 * t * t]]
    for i in range(seg):
        a = i * 2
        f += [[a, a + 2, a + 3], [a, a + 3, a + 1]]
    clump = (np.sin(x * 2 * math.pi * 3 + np.sin(y * 2 * math.pi * 2)) * np.sin(y * 2 * math.pi * 3)) * 0.5 + 0.5
    size = r.uniform(0.05, 0.105, n) * (0.75 + 0.5 * clump)
    many(m, v, f, x, y, np.zeros(n), size, r.uniform(0, 6.283, n), r.uniform(-0.1, 0.5, n), np.zeros(n), np.clip(r.normal(0.5, 0.13, n) + 0.12 * clump, 0.2, 0.95))


def erde(m):
    h = pnoise(384, 1.55, 11) * 0.008 + np.abs(pnoise(384, 1.1, 12)) * 0.002
    field(m, h, np.clip(0.48 + 0.06 * pnoise(384, 1.3, 13), 0.2, 0.8))
    r, x, y = rnd(14, 420)
    n = len(x)
    for k in range(3):
        v, f = pebble(k)
        q = slice(k, None, 3)
        cnt = len(x[q])
        s = r.pareto(2.6, cnt).clip(0, 5) * 0.0045 + 0.0045
        many(m, v, f, x[q], y[q], np.full(cnt, 0.001), s, r.uniform(0, 6.28, cnt), r.uniform(-0.3, 0.3, cnt), np.zeros(cnt), r.uniform(0.45, 0.8, cnt), s * r.uniform(0.6, 1, cnt))


def fels(m):
    r = np.random.default_rng(21)
    d1, d2, idx = voronoi(384, r.uniform(0, 1, (26, 2)))
    lvl = r.uniform(0, 1, 26)[idx]
    crack = np.clip((d2 - d1) / 0.02, 0, 1)
    n1, n2 = pnoise(384, 1.7, 22), pnoise(384, 1.15, 23)
    lay = pnoise(384, 1.6, 24, 0.5, 2.2)
    h = lvl * 0.030 + n1 * 0.012 + n2 * 0.0024 + lay * 0.006 - (1 - crack) * 0.012
    field(m, h, np.clip(0.52 + 0.07 * lay + 0.05 * n2 - 0.12 * (1 - crack), 0.15, 0.9))


def rinde(m):
    n = 384
    w = pnoise(n, 1.7, 31, 1.0, 1.6)
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    ph = 9 * 2 * math.pi * X + w * 0.9 + 0.5 * np.sin(2 * math.pi * Y * 2)
    rid = np.abs(np.sin(ph * 0.5 * 2 / 2))
    br = pnoise(n, 1.2, 32, 0.6, 2.0)
    cut = np.clip((np.abs(np.sin(2 * math.pi * (Y * 5 + 0.13 * w + 0.25 * np.floor(ph / math.pi)))) - 0.12) / 0.2, 0, 1)
    h = rid ** 0.7 * 0.05 * (0.65 + 0.35 * cut) + br * 0.003 + pnoise(n, 0.9, 33, 1.5, 0.5) * 0.0012
    field(m, h, np.clip(0.28 + 0.36 * rid ** 0.8 + 0.04 * br, 0.1, 0.9))


def bretter(m):
    n = 512
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    k = 4
    b = np.floor(Y * k).astype(int)
    r = np.random.default_rng(41)
    fy = Y * k - b
    edge = np.minimum(fy, 1 - fy) / k
    warp = pnoise(n, 1.9, 42, 3.0, 1.0)
    off = r.uniform(0, 9, k)[b]
    # Maserung läuft längs, mit Astlöchern
    kn = np.zeros((n, n))
    for i in range(5):
        cx, cy = r.uniform(0, 1), (r.integers(0, k) + r.uniform(0.3, 0.7)) / k
        dx = np.abs(X - cx)
        dx = np.minimum(dx, 1 - dx)
        d = np.hypot(dx * 0.55, Y - cy)
        kn += np.exp(-(d / 0.030) ** 2)
    ring = np.sin((fy * 5.5 + off + warp * 0.32 + kn * 3.0) * 2 * math.pi)
    fine = pnoise(n, 0.7, 43, 12.0, 0.35)
    joint = np.ones((n, n))
    cut = r.uniform(0, 1, k)[b]
    dj = np.abs(X - cut)
    dj = np.minimum(dj, 1 - dj)
    gap = np.clip(np.minimum(edge / 0.007, dj / 0.0035), 0, 1)
    h = 0.018 * gap ** 0.5 + ring * 0.0009 + fine * 0.0006 + r.uniform(-1, 1, k)[b] * 0.002
    nail = np.zeros((n, n))
    for i in range(k):
        for sx in (0.022, -0.022):
            for ny in (0.28, 0.72):
                d = np.hypot(X - (cut[int((i + 0.5) / k * n), 0] + sx) % 1, Y - (i + ny) / k)
                nail = np.maximum(nail, d < 0.006)
    h -= nail * 0.002
    c = (0.5 + r.uniform(-0.09, 0.09, k)[b] + 0.07 * ring + 0.045 * fine - 0.16 * kn) * (0.3 + 0.7 * gap) * (1 - 0.5 * nail)
    field(m, h, np.clip(c, 0.05, 0.95))


def pflaster(m):
    n = 448
    r = np.random.default_rng(51)
    pts = []
    rows, cols = 6, 5
    for j in range(rows):
        for i in range(cols):
            pts.append(((i + 0.5 * (j % 2) + 0.5 + r.uniform(-0.17, 0.17)) / cols % 1, (j + 0.5 + r.uniform(-0.14, 0.14)) / rows))
    d1, d2, idx = voronoi(n, pts)
    e = np.clip((d2 - d1 - 0.012) / 0.055, 0, 1)
    top = 1 - (1 - e) ** 2.6
    s = pnoise(n, 1.5, 52)
    fine = pnoise(n, 1.0, 53)
    lvl = r.uniform(-1, 1, len(pts))[idx]
    h = top * (0.040 + 0.006 * lvl) + top * (s * 0.0035 + fine * 0.0010) + (1 - top) * fine * 0.0018
    c = np.where(e > 0.02, 0.5 + 0.13 * lvl + 0.04 * s + 0.03 * fine, 0.27 + 0.05 * fine)
    field(m, h, np.clip(c, 0.1, 0.9))


def laub(m):
    field(m, pnoise(64, 1.6, 61) * 0.01 - 0.09, 0.05)
    for k in range(3):
        r, x, y = rnd(62 + k, 620)
        n = len(x)
        v, f = leaf(0.30 + 0.05 * k, 0.1 + 0.08 * k)
        many(m, v, f, x, y, r.uniform(-0.07, 0.0, n) + k * 0.018, r.uniform(0.075, 0.125, n), r.uniform(0, 6.283, n), r.uniform(-0.55, 0.55, n), np.zeros(n), np.clip(r.normal(0.42 + 0.09 * k, 0.09, n), 0.15, 0.9))


def putz(m):
    n = 384
    a = pnoise(n, 1.35, 71)
    b = pnoise(n, 0.85, 72)
    h = a * 0.0028 + np.maximum(b, 0) * 0.0016
    field(m, h, np.clip(0.53 + 0.035 * pnoise(n, 1.8, 73) + 0.015 * b, 0.2, 0.85))


def dach(m):
    n = 512
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    rows, cols = 6, 6
    r = np.random.default_rng(81)
    h = np.zeros((n, n))
    c = np.zeros((n, n))
    # drei Lagen von oben nach unten: die untere Kante liegt auf der nächsten Reihe
    for j in range(-1, rows + 2):
        off = 0.5 * (j % 2)
        yy = Y * rows - j  # 0 = Unterkante der Reihe
        i = np.floor(X * cols + off).astype(int) % cols
        fx = X * cols + off - np.floor(X * cols + off)
        jr = j % rows
        tone = np.random.default_rng(810 + jr).uniform(-1, 1, cols)[i]
        low = 0.42 * (1 - np.sqrt(np.clip(1 - ((fx - 0.5) / 0.5) ** 2, 0, 1)))  # runde Unterkante
        ins = (yy > low - 0.42) & (yy < 1.6)
        side = np.clip(np.minimum(fx, 1 - fx) / 0.05, 0, 1)
        z = 0.040 - 0.026 * (yy + 0.42) + 0.004 * tone + 0.012 * side ** 0.5 - 0.008 + 0.006 * (1 - ((fx - 0.5) * 2) ** 2)
        up = ins & (z > h)
        h = np.where(up, z, h)
        c = np.where(up, 0.5 + 0.12 * tone, c)
    fine = pnoise(n, 1.1, 82)
    field(m, h + fine * 0.0008, np.clip(c + 0.035 * fine, 0.08, 0.92))


def metall(m):
    n = 512
    a = pnoise(n, 0.55, 91, 16.0, 0.25)
    b = pnoise(n, 1.7, 92)
    r = np.random.default_rng(93)
    h = a * 0.00035 + b * 0.0012
    c = 0.52 + 0.035 * a + 0.045 * b
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    for i in range(34):  # Kratzer
        x0, y0, an, le = r.uniform(0, 1), r.uniform(0, 1), r.uniform(-0.5, 0.5), r.uniform(0.03, 0.13)
        dx = (X - x0 + 0.5) % 1 - 0.5
        dy = (Y - y0 + 0.5) % 1 - 0.5
        u = dx * math.cos(an) + dy * math.sin(an)
        w = -dx * math.sin(an) + dy * math.cos(an)
        s = (np.abs(u) < le) * np.exp(-(w / 0.0018) ** 2)
        h -= s * 0.0014
        c += s * 0.16
    field(m, h, np.clip(c, 0.1, 0.95))


def sand(m):
    n = 448
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    w = pnoise(n, 1.9, 101)
    rip = np.sin(2 * math.pi * (Y * 6 + 0.9 * np.sin(2 * math.pi * X) * 0.35) + w * 0.9)
    fine = pnoise(n, 0.45, 102)
    h = (rip * 0.5 + 0.5) ** 1.5 * 0.009 + w * 0.003 + fine * 0.0007
    field(m, h, np.clip(0.52 + 0.04 * rip + 0.05 * fine + 0.03 * w, 0.2, 0.9))


def waldboden(m):
    h = pnoise(256, 1.6, 111) * 0.008
    field(m, h, np.clip(0.30 + 0.05 * pnoise(256, 1.2, 112), 0.1, 0.6))
    r, x, y = rnd(113, 900)  # Nadeln und Zweige
    n = len(x)
    v = [[-0.5, -0.02, 0.02], [0.5, -0.02, 0.03], [0.5, 0.02, 0.03], [-0.5, 0.02, 0.02], [-0.5, 0, 0.05], [0.5, 0, 0.055]]
    f = [[0, 1, 5], [0, 5, 4], [4, 5, 2], [4, 2, 3]]
    many(m, v, f, x, y, r.uniform(0.006, 0.02, n), r.uniform(0.03, 0.085, n), r.uniform(0, 6.283, n), r.uniform(-0.1, 0.1, n), np.zeros(n), r.uniform(0.3, 0.62, n))
    for k in range(2):
        r, x, y = rnd(115 + k, 170)
        n = len(x)
        v, f = leaf(0.34, 0.14 + 0.1 * k)
        many(m, v, f, x, y, r.uniform(0.012, 0.03, n), r.uniform(0.05, 0.095, n), r.uniform(0, 6.283, n), r.uniform(-0.3, 0.3, n), np.zeros(n), r.uniform(0.4, 0.88, n))


def stoff(m):
    n = 512
    g = np.arange(n) / n
    X, Y = np.meshgrid(g, g)
    k = 26
    a, b = np.abs(np.sin(math.pi * X * k)), np.abs(np.sin(math.pi * Y * k))
    over = (np.floor(X * k) + np.floor(Y * k)) % 2
    h = np.where(over > 0, a ** 0.5 * (0.6 + 0.4 * np.sin(math.pi * ((Y * k) % 1))), b ** 0.5 * (0.6 + 0.4 * np.sin(math.pi * ((X * k) % 1)))) * 0.012
    field(m, h + pnoise(n, 1.7, 121) * 0.002, np.clip(0.5 + 0.03 * pnoise(n, 1.0, 122), 0.2, 0.8))


def moos(m):
    r = np.random.default_rng(131)
    d1, d2, idx = voronoi(384, r.uniform(0, 1, (60, 2)))
    b = np.sqrt(np.clip(1 - (d1 / 0.10) ** 2, 0, 1))
    h = b * 0.045 + pnoise(384, 1.3, 132) * 0.004 + np.abs(pnoise(384, 0.6, 133)) * 0.0035
    field(m, h, np.clip(0.34 + 0.24 * b + 0.05 * pnoise(384, 0.7, 134), 0.1, 0.9))


def kies(m):
    field(m, pnoise(96, 1.5, 141) * 0.004 - 0.01, 0.16)
    for k in range(4):
        r, x, y = rnd(142 + k, 300)
        n = len(x)
        v, f = pebble(20 + k, 11)
        s = r.uniform(0.014, 0.036, n)
        many(m, v, f, x, y, r.uniform(-0.012, 0.010, n), s, r.uniform(0, 6.28, n), r.uniform(-0.3, 0.3, n), np.zeros(n), np.clip(r.normal(0.5, 0.14, n), 0.18, 0.9), s * r.uniform(0.65, 1.0, n))


def eis(m):
    r = np.random.default_rng(151)
    d1, d2, idx = voronoi(448, r.uniform(0, 1, (15, 2)))
    cr = np.exp(-((d2 - d1) / 0.007) ** 2)
    a = pnoise(448, 1.9, 152)
    h = a * 0.004 - cr * 0.004 + r.uniform(-1, 1, 15)[idx] * 0.0015
    field(m, h, np.clip(0.5 + 0.05 * a + 0.28 * cr, 0.2, 0.95))


# ---------------- rendern ----------------
def shader(kind):
    mt = bpy.data.materials.new(kind)
    mt.use_nodes = True
    nt = mt.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    if kind == "n":
        g = nt.nodes.new("ShaderNodeNewGeometry")
        ma = nt.nodes.new("ShaderNodeVectorMath")
        ma.operation = "MULTIPLY_ADD"
        ma.inputs[1].default_value = (0.5, 0.5, 0.5)
        ma.inputs[2].default_value = (0.5, 0.5, 0.5)
        em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(g.outputs["Normal"], ma.inputs[0])
        nt.links.new(ma.outputs[0], em.inputs[0])
        nt.links.new(em.outputs[0], out.inputs[0])
    else:
        a = nt.nodes.new("ShaderNodeAttribute")
        a.attribute_name = "g"
        d = nt.nodes.new("ShaderNodeBsdfDiffuse")
        nt.links.new(a.outputs["Fac"], d.inputs[0])
        nt.links.new(d.outputs[0], out.inputs[0])
    return mt


def render(path, spp):
    s = bpy.context.scene
    s.cycles.samples = spp
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    a = np.empty(N * N * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(N, N, 4)[..., :3]


def bake(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.max_bounces = 2
    s.cycles.use_denoising = False
    s.cycles.pixel_filter_type = "GAUSSIAN"
    s.render.resolution_x = s.render.resolution_y = N
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_depth = "16"
    s.view_settings.view_transform = "Raw"
    s.render.dither_intensity = 0
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    m = Mesh()
    globals()[name](m)
    v, f, c = np.concatenate(m.v), np.concatenate(m.f), np.concatenate(m.c)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.astype(np.float32).ravel())
    me.loops.add(len(f) * 3)
    me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, len(f) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    me.update(calc_edges=True)
    at = me.attributes.new("g", "FLOAT", "POINT")
    at.data.foreach_set("value", c.astype(np.float32))
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    cam = bpy.data.cameras.new("c")
    cam.type = "ORTHO"
    cam.ortho_scale = 1
    co = bpy.data.objects.new("c", cam)
    co.location = (0.5, 0.5, 3)
    s.collection.objects.link(co)
    s.camera = co
    me.materials.append(shader("d"))
    d = render(f"{CACHE}/d{os.getpid()}.png", 40)[..., 0]
    me.materials.clear()
    me.materials.append(shader("n"))
    n = render(f"{CACHE}/n{os.getpid()}.png", 24)
    # Helligkeit auf Mitte 0.5 bringen und etwas spreizen
    d = d / d.mean()
    d = 0.5 * np.clip(d, 0, 2) ** 0.9
    d = np.clip(d + (0.5 - d.mean()), 0.02, 0.98)
    out = np.stack([d, n[..., 0], n[..., 1]], -1)
    np.save(f"{CACHE}/{name}.npy", out.astype(np.float32))
    print(name, "tris", len(f), "hell", d.min().round(2), d.std().round(3), "n", n[..., 0].std().round(3), flush=True)


def save(arr, path, quality=None):
    h, w = arr.shape[:2]
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = arr
    im = bpy.data.images.new("o", w, h, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw = path
    im.file_format = "WEBP" if path.endswith("webp") else "PNG"
    im.save(quality=quality) if quality else im.save()


if __name__ == "__main__":
    want = sys.argv[1:]
    for nm in NAMES:
        if (nm in want) if want else True:
            bake(nm)
    if os.environ.get("NOATLAS"):
        sys.exit()
    atlas = np.zeros((4 * N, 4 * N, 3), np.float32)
    for i, nm in enumerate(NAMES):
        # Kachel 0 oben links; Blender zählt Zeilen von unten
        y, x = 3 - i // 4, i % 4
        atlas[y * N : (y + 1) * N, x * N : (x + 1) * N] = np.load(f"{CACHE}/{nm}.npy")
    save(atlas, ROOT + "/docs/img/tex.webp", 88)
    print("tex.webp", os.path.getsize(ROOT + "/docs/img/tex.webp") // 1024, "KB")
    g = np.repeat(atlas[..., :1], 3, -1)
    save(g, CACHE + "/hell.png")
