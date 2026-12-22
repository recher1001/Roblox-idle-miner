"""
Berge rund um die Spielwelt: Grundform + Verwitterung (viele Regentropfen tragen Erde ab).

  python tools/terrain.py        (braucht numpy, scipy, numba, pillow)

Schreibt  docs/js/terrain.data.js  Höhen, grob (für Bäume, Felsen und das Netz)
          docs/img/terrain.webp    R/G = Normale, B = Schatten in Rinnen (fein, für den Shader)
"""
import numpy as np, base64, os, sys, zlib
from numba import njit
from scipy import ndimage as nd
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
X0, X1, Z0, Z1 = -1150.0, 1150.0, -1050.0, 1350.0   # wie buildTerrain in scenery3d.js
WX0, WX1, WZ0, WZ1 = -200.0, 200.0, -160.0, 260.0
N = 1024
OUT = 288


def grad(n, freq, seed):
    """weiches Rauschen (Perlin), etwa -1..1"""
    r = np.random.default_rng(seed)
    a = r.uniform(0, 2 * np.pi, (freq + 3, freq + 3))
    gx, gy = np.cos(a), np.sin(a)
    p = np.linspace(0, freq, n)
    X, Y = np.meshgrid(p, p)
    return lambda dx=0, dy=0: _p(gx, gy, np.clip(X + dx, 0, freq + 1.99), np.clip(Y + dy, 0, freq + 1.99))


def _p(gx, gy, X, Y):
    i, j = X.astype(int), Y.astype(int)
    fx, fy = X - i, Y - j
    u = fx ** 3 * (fx * (fx * 6 - 15) + 10)
    v = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    d = lambda a, b: gx[j + b, i + a] * (fx - a) + gy[j + b, i + a] * (fy - b)
    return ((d(0, 0) * (1 - u) + d(1, 0) * u) * (1 - v) + (d(0, 1) * (1 - u) + d(1, 1) * u) * v) * 1.55


def fbm(f, o, seed, wx=0, wy=0):
    s = 0
    for k in range(o):
        s = s + grad(N, f * 2 ** k, seed + k)(wx * 2 ** k, wy * 2 ** k) * 0.5 ** k
    return s


def ridge(f, o, seed, wx=0, wy=0):
    s, w, a, t = 0, 1.0, 1.0, 0.0
    for k in range(o):
        v = 1 - np.abs(grad(N, f * 2 ** k, seed + k)(wx * 2 ** k, wy * 2 ** k))
        v = np.clip(v, 0, 1) ** 2 * w
        w = np.clip(v * 1.5, 0, 1)
        s = s + v * a
        t += a
        a *= 0.5
    return s / t


def sm(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


@njit(cache=False)
def rain(h, hard, n, seed, life=70):
    """Tropfen laufen bergab, nehmen Erde mit und legen sie unten ab"""
    np.random.seed(seed)
    S = h.shape[0]
    R = 3
    wts = np.zeros((2 * R + 1, 2 * R + 1))
    for j in range(-R, R + 1):
        for i in range(-R, R + 1):
            wts[j + R, i + R] = max(0.0, R + 0.5 - (i * i + j * j) ** 0.5)
    wts /= wts.sum()
    for _ in range(n):
        x = np.random.uniform(R + 1, S - R - 3)
        y = np.random.uniform(R + 1, S - R - 3)
        dx = dy = 0.0
        sp, wa, sed = 1.0, 1.0, 0.0
        for _l in range(life):
            i, j = int(x), int(y)
            u, v = x - i, y - j
            a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
            gx = (b - a) * (1 - v) + (d - c) * v
            gy = (c - a) * (1 - u) + (d - b) * u
            h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
            dx = dx * 0.08 - gx * 0.92
            dy = dy * 0.08 - gy * 0.92
            l = (dx * dx + dy * dy) ** 0.5
            if l < 1e-6:
                break
            dx /= l
            dy /= l
            x += dx
            y += dy
            if x < R + 1 or y < R + 1 or x > S - R - 3 or y > S - R - 3:
                break
            i2, j2 = int(x), int(y)
            u2, v2 = x - i2, y - j2
            h1 = h[j2, i2] * (1 - u2) * (1 - v2) + h[j2, i2 + 1] * u2 * (1 - v2) + h[j2 + 1, i2] * (1 - u2) * v2 + h[j2 + 1, i2 + 1] * u2 * v2
            dh = h1 - h0
            cap = max(-dh, 0.02) * sp * wa * 5.0
            if sed > cap or dh > 0:
                q = min(dh, sed) if dh > 0 else (sed - cap) * 0.12
                sed -= q
                h[j, i] += q * (1 - u) * (1 - v)
                h[j, i + 1] += q * u * (1 - v)
                h[j + 1, i] += q * (1 - u) * v
                h[j + 1, i + 1] += q * u * v
            else:
                q = min((cap - sed) * 0.28 * hard[j, i], -dh)
                for jj in range(-R, R + 1):
                    for ii in range(-R, R + 1):
                        h[j + jj, i + ii] -= q * wts[jj + R, ii + R]
                sed += q
            sp = max(0.05, sp * sp - dh * 0.35) ** 0.5
            sp = min(sp, 5.0)
            wa *= 0.985


def main():
    x = np.linspace(X0, X1, N)
    z = np.linspace(Z0, Z1, N)
    X, Z = np.meshgrid(x, z)
    dx = np.maximum(np.maximum(WX0 - X, 0), X - WX1)
    dz = np.maximum(np.maximum(WZ0 - Z, 0), Z - WZ1)
    D = np.hypot(dx, dz)
    # vorne offen: See, dahinter niedrigere Berge (wie bisher)
    front = np.where(Z > WZ1, sm(0, 60, Z - WZ1) * (1 - sm(60, 160, np.abs(X))), 0)
    warpx = fbm(3, 4, 50) * 0.42
    warpy = fbm(3, 4, 70) * 0.42
    mm = sm(45, 430, D + warpx * 90) * (1 - front * 0.75)
    mm = mm * (1 - 0.8 * sm(-150, 60, Z - WZ1) * (1 - sm(160, 460, Z - WZ1)))
    mm = np.where(Z < WZ0, np.minimum(1, mm * 1.2), mm)
    big = ridge(4, 7, 11, warpx, warpy)
    mass = 0.55 + 0.45 * fbm(2, 2, 33)
    H = D * 0.13 + (fbm(9, 5, 5, warpx, warpy) * 0.5 + 0.5) * 34 * sm(0, 80, D)
    H = H + np.clip(big, 0, 1) ** 1.35 * 400 * mm * np.clip(mass, 0.3, 1.1) + 40 * mm
    cell = (X1 - X0) / (N - 1)
    hard = 0.55 + 0.45 * np.clip(fbm(12, 3, 90) * 0.8 + 0.5, 0, 1)
    h = (H / cell).astype(np.float64)
    rain(h, hard, 700000, 1)
    # Schutthalden: zu steile Stellen rutschen ein wenig nach
    for _ in range(10):
        g = nd.gaussian_filter(h, 0.8)
        gy, gx = np.gradient(h)
        st = np.hypot(gx, gy)
        h += (g - h) * sm(1.15, 2.1, st)
    rain(h, hard, 220000, 2, 50)
    h = nd.gaussian_filter(h, 0.55)
    keep = sm(0, 26, D)
    H = h * cell * keep
    H = np.where(D > 0, np.maximum(H, 0.02 * D), 0)
    # Normale und Rinnen-Schatten
    gz, gx = np.gradient(H, (Z1 - Z0) / (N - 1), cell)
    l = np.sqrt(gx * gx + gz * gz + 1)
    ao = np.zeros_like(H)
    for s in (3, 9, 27):
        ao += np.clip((nd.gaussian_filter(H, s) - H) / (s * cell * 0.55), -0.5, 1) / 3
    ao = 1 - np.clip(ao + 0.12, 0, 0.9)
    img = np.stack([-gx / l * 0.5 + 0.5, -gz / l * 0.5 + 0.5, ao], -1)
    os.makedirs(ROOT + "/docs/img", exist_ok=True)
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(ROOT + "/docs/img/terrain.webp", quality=90, method=6)
    # grobe Höhen: auf die Bildpunkte des kleinen Rasters gemittelt
    s = nd.gaussian_filter(H, N / OUT * 0.42)
    q = np.linspace(0, N - 1, OUT)
    Y, Xq = np.meshgrid(q, q, indexing="ij")
    c = nd.map_coordinates(s, [Y, Xq], order=1)
    v = np.clip(np.round(c / 0.02), 0, 65535).astype(np.int32)
    d = np.diff(v, axis=1, prepend=0)
    d[:, 0] = np.diff(v[:, 0], prepend=0)
    # Unterschiede als zwei Ebenen (hohes und niedriges Byte): packt sich auf dem Server gut
    u = (d & 0xFFFF).astype(np.uint16)
    b = np.concatenate([(u >> 8).astype(np.uint8).ravel(), (u & 255).astype(np.uint8).ravel()]).tobytes()
    with open(ROOT + "/docs/js/terrain.data.js", "w") as f:
        f.write("/* erzeugt von tools/terrain.py: Höhen der Landschaft, Zeilen als Unterschiede */\n")
        f.write('(function(r){var I=r.IM=r.IM||{};I.TerrainData={n:%d,x0:%g,x1:%g,z0:%g,z1:%g,k:0.02,b:"%s"};})(typeof window!=="undefined"?window:globalThis);\n' % (OUT, X0, X1, Z0, Z1, base64.b64encode(b).decode()))
    print("max", H.max(), "bytes", len(b), os.path.getsize(ROOT + "/docs/img/terrain.webp"), "gz", len(zlib.compress(b, 9)))
    # Vorschau
    sun = np.array([0.55, 0.42, -0.72]); sun /= np.linalg.norm(sun)
    sh = np.clip((-gx * sun[0] + sun[1] - gz * sun[2]) / l, 0, 1) * ao
    if len(sys.argv) > 1:
        Image.fromarray((sh * 255).astype(np.uint8)).save(sys.argv[1])


main()
