"""
Figuren des Spiels: einfacher, runder Spielzeug-Stil. Wird von blender_assets.py benutzt.
Rahmen: Rumpf y 2..4, Kopf ab Halsansatz (y 0 = 4.02), Arm ab Schulter, Bein ab Hüfte.
Alle Kleidungsteile liegen als Schalen auf der Körperform, nichts steht als Kiste ab.
"""
import math
import bmesh
from mathutils import Vector

B = None  # Modul blender_assets (add, blob, rb, cyl, ...)
W = 0xffffff


def se(v, n):
    return math.copysign(abs(v) ** (2 / n), v)


def L(a, b):
    return a if B.LOD == 0 else b


def grid(rows, color=W, mat="std", closed=False, cap0=False, cap1=False, deg=80, ao=1.0):
    """Fläche aus Punktreihen; closed = Reihen sind Ringe, cap = Ende mit Mittelpunkt schließen"""
    bm = bmesh.new()
    V = [[bm.verts.new(p) for p in r] for r in rows]
    n = len(V[0])
    for a, b in zip(V, V[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    for do, r in ((cap0, V[0]), (cap1, V[-1])):
        if do:
            c = bm.verts.new(sum((v.co for v in r), Vector()) / n)
            for i in range(n):
                bm.faces.new((c, r[i], r[(i + 1) % n]))
    B.add(bm, color, mat, deg, ao)


def shell(P, N, th, color=W, mat="std", deg=62, edge=.55, ao=1.0):
    """Offene Schale mit rundem Rand: P[j][i] Punkte auf dem Körper, N Normalen, th Dicke"""
    J, I = len(P), len(P[0])
    bm = bmesh.new()
    O = [[bm.verts.new(P[j][i] + N[j][i] * (th * (edge if j in (0, J - 1) or i in (0, I - 1) else 1))) for i in range(I)] for j in range(J)]
    rim = [(0, i) for i in range(I)] + [(j, I - 1) for j in range(1, J)] + [(J - 1, i) for i in range(I - 2, -1, -1)] + [(j, 0) for j in range(J - 2, 0, -1)]
    R = [bm.verts.new(P[j][i] - N[j][i] * .05) for j, i in rim]
    for j in range(J - 1):
        for i in range(I - 1):
            bm.faces.new((O[j][i], O[j][i + 1], O[j + 1][i + 1], O[j + 1][i]))
    for k in range(len(rim)):
        a, b = rim[k], rim[(k + 1) % len(rim)]
        bm.faces.new((O[a[0]][a[1]], O[b[0]][b[1]], R[(k + 1) % len(rim)], R[k]))
    # Boden (innen) schließen, damit die Normalen sicher nach außen zeigen
    c = bm.verts.new(sum((v.co for v in R), Vector()) / len(R))
    fs = [bm.faces.new((R[(k + 1) % len(R)], R[k], c)) for k in range(len(R))]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.delete(bm, geom=fs, context="FACES_ONLY")
    # add() richtet Normalen neu aus: bei offenen Schalen selbst übernehmen
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    col = color
    if not callable(col):
        base = B.lin(color)
        col = lambda p, n: base
    B.parts.append(dict(bm=bm, color=col, mat=mat, deg=deg, ao=ao, nfn=None))


def loft(ys, f, seg, n=4.0, color=W, mat="std", deg=80, r0=0, r1=0, k=3, ao=1.0):
    """Körper aus Ringen: f(y) -> (hx, hz, cx, cz); r0/r1 runden Unter- und Oberkante"""
    y0, y1 = ys[0], ys[-1]
    Y = [(y, 0) for y in ys if y0 + r0 < y < y1 - r1]
    k = L(k, 2)
    lo = [(y0 + r0 * (1 - math.sin(a)), r0 * (1 - math.cos(a))) for a in [math.pi / 2 * (1 - i / k) for i in range(k + 1)]] if r0 else [(y0, 0)]
    hi = [(y1 - r1 * (1 - math.sin(a)), r1 * (1 - math.cos(a))) for a in [math.pi / 2 * i / k for i in range(k + 1)]] if r1 else [(y1, 0)]
    rows = []
    for y, ins in lo + Y + hi:
        hx, hz, cx, cz = f(y)
        rows.append([Vector((cx + (hx - ins) * se(math.cos(t), n), y, cz + (hz - ins) * se(math.sin(t), n))) for t in [i / seg * 2 * math.pi + .0001 for i in range(seg)]])
    grid(rows, color, mat, True, True, True, deg, ao)


# ------------------------------------------------------------ Rumpf
TN = 3.8


def lerp3(y, K):
    if y <= K[0][0]:
        return K[0][1]
    for (a, va), (b, vb) in zip(K, K[1:]):
        if y <= b:
            t = (y - a) / (b - a)
            t = t * t * (3 - 2 * t)
            return va + (vb - va) * t
    return K[-1][1]


def th_(y):
    hx = lerp3(y, [(1.98, .94), (2.5, .9), (3.35, 1.0), (4.02, .99)])
    hz = lerp3(y, [(1.98, .5), (2.5, .47), (3.3, .55), (4.02, .5)])
    r = .3
    if y > 4.02 - r:
        t = min(1, (y - (4.02 - r)) / r)
        ins = r * (1 - math.sqrt(max(0, 1 - t * t)))
        hx, hz = hx - ins, hz - ins
    return hx, hz


def tfront(x, y, s=1):
    """Punkt und Normale vorn (s=1) oder hinten (s=-1) auf dem Rumpf"""
    hx, hz = th_(y)
    q = min(.999, abs(x / hx))
    z = hz * (1 - q ** TN) ** (1 / TN)
    n = Vector((math.copysign(q ** (TN - 1), x) / hx, 0, (z / hz) ** (TN - 1) / hz * s))
    if y > 3.75:
        n.y = (y - 3.75) * 5 * n.length
    return Vector((x, y, z * s)), n.normalized()


def tpanel(xl, xr, y0, y1, th, s=1, color=W, mat="std", nx=3, ny=5, lift=0, edge=.55):
    fl = xl if callable(xl) else (lambda y: xl)
    fr = xr if callable(xr) else (lambda y: xr)
    P, N = [], []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        rp, rn = [], []
        for i in range(nx + 1):
            p, n = tfront(fl(y) + (fr(y) - fl(y)) * i / nx, y, s)
            rp.append(p + n * lift); rn.append(n)
        P.append(rp); N.append(rn)
    shell(P, N, th, color, mat, edge=edge)


def tring(y0, y1, th, color=W, mat="std", a0=0, a1=360, r=None, ny=2):
    """Ring um den Rumpf (Gürtel, Streifen); a0..a1 lässt vorn eine Lücke"""
    seg = L(28, 16)
    full = a1 - a0 >= 359.5
    r = min(th * .7, (y1 - y0) / 3) if r is None else r
    rows = []
    prof = [(y0, -.04), (y0, th - r), (y0 + r, th)] + [(y0 + (y1 - y0) * j / ny, th) for j in range(1, ny)] + [(y1 - r, th), (y1, th - r), (y1, -.04)]
    for y, o in prof:
        hx, hz = th_(y)
        row = []
        for i in range(seg if full else seg + 1):
            t = math.radians(a0 + (a1 - a0) * i / seg)
            row.append(Vector(((hx + o) * se(math.sin(t), TN), y, (hz + o) * se(math.cos(t), TN))))
        rows.append(row)
    if full:
        grid(rows, color, mat, True, deg=50)
    else:
        bm = bmesh.new()
        V = [[bm.verts.new(p) for p in q] for q in rows]
        for a, b in zip(V, V[1:]):
            for i in range(seg):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bm.faces.new([q[0] for q in V]); bm.faces.new([q[-1] for q in V])
        B.add(bm, color, mat, 50)


# ------------------------------------------------------------ Kopf
HA, HB, HC, HN, HY = .78, .77, .77, 3.4, .76


def headp(az, y, off=0.0):
    """Punkt auf dem Kopf: az = Winkel (0 vorn, + zu +x), y = Höhe"""
    q = max(-1, min(1, (y - HY) / HB))
    k = (1 - abs(q) ** HN) ** (1 / HN)
    s, c = math.sin(az), math.cos(az)
    g = (abs(s) ** HN + abs(c) ** HN) ** (-1 / HN)
    p = Vector((HA * k * g * s, y, HC * k * g * c))
    n = Vector((math.copysign(abs(p.x / HA) ** (HN - 1), p.x) / HA, math.copysign(abs(q) ** (HN - 1), q) / HB, math.copysign(abs(p.z / HC) ** (HN - 1), p.z) / HC))
    if n.length < 1e-6:
        n = Vector((0, 1, 0))
    n.normalize()
    return p + n * off, n


def phi_y(f):
    return HY + HB * se(math.sin(f), HN)


def y_phi(y):
    q = max(-1, min(1, (y - HY) / HB))
    return math.copysign(math.asin(abs(q) ** (HN / 2)), q)


def hcap(line, off, seg=28, rows=7, color=W, mat="std", edge=0.0, mod=None, top=0.0, deg=80):
    """Haube auf dem Kopf ab der Linie line(az)"""
    seg, rows = L(int(seg * .86), 14), L(rows, 4)
    R = []
    for j in range(rows + 2):
        r = []
        for i in range(seg):
            az = i / seg * 2 * math.pi
            f0 = y_phi(line(az))
            t = max(0, j - 1) / rows
            f = f0 + (math.pi / 2 - f0) * t * .97
            o = edge if j == 0 else off * (.8 if j == 1 else 1) + top * t * t
            if mod and j:
                o += mod(az, t)
            r.append(headp(az, phi_y(f), o)[0])
        R.append(r)
    grid(R, color, mat, True, False, True, deg)


def lock(pts, w, h, color=W, seg=5, twist=0):
    """Haarsträhne: pts = [(Punkt, Normale)], w Breite, h Dicke (Listen oder Zahl)"""
    P = [p for p, n in pts]
    m = len(P)
    seg = L(seg, 4)
    R = []
    for i in range(m):
        d = (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]).normalized()
        n = pts[i][1]
        u = d.cross(n)
        u = u.normalized() if u.length > 1e-4 else Vector((1, 0, 0))
        n = u.cross(d).normalized()
        ww = max(.01, w[i] if isinstance(w, (list, tuple)) else w)
        hh = max(.01, h[i] if isinstance(h, (list, tuple)) else h)
        R.append([P[i] + u * math.cos(k / seg * 2 * math.pi) * ww + n * math.sin(k / seg * 2 * math.pi) * hh for k in range(seg)])
    grid(R, color, "std", True, True, True, 80)


def hl(a, b, n=5, o0=.05, o1=.05, bow=.07):
    """Strähnenweg auf dem Kopf von (az Grad, y) nach (az, y) mit leichtem Bogen"""
    n = L(n, 3)
    r = []
    for i in range(n + 1):
        t = i / n
        f = y_phi(a[1]) + (y_phi(b[1]) - y_phi(a[1])) * t
        r.append(headp(math.radians(a[0] + (b[0] - a[0]) * t), phi_y(f), o0 + (o1 - o0) * t + bow * math.sin(t * math.pi)))
    return r


def taper(n, w, a=.55, b=.12, peak=.4):
    n = L(n, 3)
    return [w * (a + (1 - a) * min(1, i / n / peak) if i / n < peak else 1 - (1 - b) * ((i / n - peak) / (1 - peak)) ** 1.6) for i in range(n + 1)]


def adeg(az):
    d = math.degrees(az) % 360
    return d if d <= 180 else 360 - d


def hairline(front=1.23, side=.72, back=.28):
    """Haaransatz: Stirn, Koteletten, um das Ohr herum, Nacken"""
    K = [(0, front), (34, front), (56, front - .16), (68, side), (80, side), (92, side + .32), (108, side + .2), (130, back + .1), (180, back)]
    return lambda az: lerp3(adeg(az), K)


def curtain(a0, a1, yt, yb, off, th=.1, na=18, ny=6, flare=0.0, curl=0.0, wave=.022, freq=9):
    """Langes Haar: hängt als Vorhang vom Kopf herunter"""
    na, ny = L(na, 10), L(ny, 3)
    O, I = [], []
    for j in range(ny + 1):
        ro, ri = [], []
        for i in range(na + 1):
            u = i / na
            az = math.radians(a0 + (a1 - a0) * u)
            b = yb(u)
            t = j / ny
            y = yt + (b - yt) * t
            p, n = headp(az, max(y, .78), off)
            p.y = y
            d = Vector((n.x, 0, n.z)).normalized()
            o = flare * t - curl * max(0, t - .55) ** 2 * 5 + wave * math.sin(u * math.pi * freq + j * .25)
            e = 1 if 0 < i < na else .55
            ro.append(p + d * (o + (e - 1) * th * .5))
            ri.append(p + d * (o - th * (1 if j < ny else .6)))
        O.append(ro); I.append(ri)
    ring = [O[j] + I[j][::-1] for j in range(ny + 1)]
    grid(ring, HAIR, "std", True, True, True, 75)


def HAIR(p, n):
    # Spitzen und Oberseiten etwas heller
    v = .80 + .20 * B.smooth(.2, 1.7, p.y) + .06 * max(0, n.y)
    return B.lin(W) * min(1, v)


def fin(name):
    if B.parts:
        B.finish(name + ("_l" if B.LOD else ""), .8, .6, False, .45)


# ------------------------------------------------------------ alles bauen
def human_parts():
    rb, blob, cyl, lin, mix, smooth = B.rb, B.blob, B.cyl, B.lin, B.mix, B.smooth
    # ---- Kopf: weicher Würfel mit schmalerem Kinn
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=L(5, 2), use_grid_fill=True)
    for v in bm.verts:
        d = v.co
        d = Vector([math.tan(q * .7) / math.tan(.7) for q in d])
        r = (abs(d.x / HA) ** HN + abs(d.y / HB) ** HN + abs(d.z / HC) ** HN) ** (-1 / HN)
        v.co = d * r + Vector((0, HY, 0))
    B.add(bm, W, "std", 180)
    for s in (-1, 1):  # Ohren
        blob(s * .8, .72, -.03, .17, 1.25, W, L(2, 1), "std", .62, .95)
        if not B.LOD:
            blob(s * .885, .72, .0, .075, 1.35, lambda p, n: lin(0xd8a896), 1, "std", .5, .9)
    blob(0, .62, .785, .105, .82, W, L(2, 1), "std", 1.05, .8)  # Nase
    loft([-.2, .12], lambda y: (.36, .34, 0, -.02), L(16, 8), 2.4)
    fin("h_head")

    # ---- Rumpf
    loft([1.98, 2.5, 2.95, 3.4, 3.72, 4.02] if not B.LOD else [1.98, 2.5, 3.35, 3.72, 4.02], lambda y: (lerp3(y, [(1.98, .94), (2.5, .9), (3.35, 1.0), (4.02, .99)]), lerp3(y, [(1.98, .5), (2.5, .47), (3.3, .55), (4.02, .5)]), 0, 0), L(24, 14), TN, r0=.06, r1=.3, k=3)
    fin("h_torso")
    # Hosenbund unter dem Hemd
    loft([1.78, 2.12], lambda y: (.93, .49, 0, 0), L(24, 12), TN, r0=.14)
    fin("h_hips")
    # Kragen und Saum für das T-Shirt
    B.torus(0, 4.0, 0, .43, .075, W, "std", (0, 0, 0), L(16, 10), L(5, 4))
    tring(1.97, 2.13, .035)
    fin("h_tee")
    # Aufdruck: Kristall mit Hacke, weiß
    tpanel(lambda y: -.02 - .2 * (1 - abs(y - 3.2) / .28), lambda y: -.0 + .2 * (1 - abs(y - 3.2) / .28), 2.93, 3.47, .02, 1, W, "fix", 2, 4, 0, .8)
    fin("h_print")
    tring(2.02, 2.22, .06)
    fin("h_belt")
    tpanel(-.19, .19, 1.99, 2.25, .1, 1, 0xffd34a, "metal", 2, 2)
    tpanel(-.09, .09, 2.06, 2.18, .13, 1, 0x7a5a1a, "metal", 1, 1)
    fin("h_buckle")
    # Latzhose
    tring(1.97, 2.42, .05)
    tpanel(lambda y: -.62 + .1 * smooth(2.4, 3.3, y), lambda y: .62 - .1 * smooth(2.4, 3.3, y), 2.3, 3.36, .065, 1, nx=4, ny=5)
    for s in (-1, 1):
        for z in (1, -1):
            tpanel(s * .5 - .12, s * .5 + .12, 3.2 if z > 0 else 2.3, 3.96, .05 if z > 0 else .055, z, nx=1, ny=6, lift=.012 if z > 0 else 0)
    tpanel(-.33, .33, 2.62, 3.02, .055, 1, lambda p, n: lin(0xd8d8d8), "std", 2, 2, .055)
    tpanel(-.33, .33, 2.95, 3.05, .03, 1, lambda p, n: lin(0xb8b8b8), "std", 2, 1, .11)
    fin("h_bib")
    for s in (-1, 1):
        p, n = tfront(s * .5, 3.24)
        blob(p.x, p.y, p.z + .085, .1, 1, 0xffd34a, 1, "metal", 1, .5)
    fin("h_bibBtn")
    # Weste: rundum, vorn offen
    tring(2.14, 3.0, .085, a0=1, a1=359, ny=2)
    for s in (-1, 1):
        a = (lambda y: .12 + .3 * smooth(3.3, 3.95, y))
        tpanel(a if s > 0 else (lambda y: -.86), (lambda y: .86) if s > 0 else (lambda y: -a(y)), 2.96, 3.92, .085, 1, nx=3, ny=6)
    tpanel(-.86, .86, 2.96, 3.92, .085, -1, nx=4, ny=5)
    for s in (-1, 1):
        tpanel(s * .6 - .2, s * .6 + .2, 2.3, 2.62, .05, 1, lambda p, n: lin(0xdcdcdc), "std", 1, 1, .08)
    fin("h_vest")
    refl = lambda p, n: mix(lin(0xcfd8e4), lin(0xffffff), .5 + .5 * n.y)
    tring(2.7, 2.86, .115, refl, "fix", 1, 359, ny=1)
    for s in (-1, 1):
        for z in (1, -1):
            tpanel(s * .58 - .09, s * .58 + .09, 2.84, 3.92, .03, z, refl, "fix", 1, 5, .085)
    fin("h_vstripe")
    leather = lambda p, n: lin(0x9a6034) * (.85 + .2 * smooth(1.7, 2.2, p.y))
    tring(2.0, 2.22, .1, 0x6a3f20, "fix")
    for s in (-1, 1):
        rb(s * .74, 1.93, .58, .42, .46, .24, .1, 1, leather, None, "fix")
        rb(s * .74, 2.1, .62, .46, .16, .24, .06, 1, 0x7a4a28, None, "fix")
    cyl(.68, 2.1, .6, .05, .05, .34, 0xd83a2a, 6, "fix")
    cyl(-.78, 2.1, .6, .045, .045, .4, 0x8a5a32, 6, "fix")
    rb(-.78, 2.52, .6, .26, .12, .12, .03, 1, 0xa8b0bc, None, "metal")
    fin("h_toolbelt")
    # Anzug
    v = lambda y: .05 + .36 * smooth(2.55, 3.95, y)
    for s in (-1, 1):
        lo, hi = (lambda y: s * v(y)), (lambda y: s * (v(y) + .27 * math.sin(min(1, max(0, (y - 2.6) / 1.05)) * math.pi * .62) + .02))
        tpanel(lo if s > 0 else hi, hi if s > 0 else lo, 2.62, 3.95, .06, 1, nx=2, ny=8, lift=.01)
        tpanel(s * .62 - .2, s * .62 + .2, 2.42, 2.52, .045, 1, nx=1, ny=1)
    fin("h_lapel")
    tpanel(lambda y: -v(y) - .02, lambda y: v(y) + .02, 2.6, 3.97, .025, 1, nx=4, ny=6)
    for s in (-1, 1):
        tpanel(.05 if s > 0 else -.36, .36 if s > 0 else -.05, 3.8, 3.99, .07, 1, nx=2, ny=2, lift=.02)
    fin("h_shirtfront")
    tpanel(lambda y: -.05 - .09 * smooth(3.7, 2.75, y) * smooth(2.5, 2.68, y), lambda y: .05 + .09 * smooth(3.7, 2.75, y) * smooth(2.5, 2.68, y), 2.52, 3.75, .055, 1, W, "gloss", 2, 8, .03)
    tpanel(lambda y: -.08 - .05 * smooth(3.7, 3.9, y), lambda y: .08 + .05 * smooth(3.7, 3.9, y), 3.68, 3.9, .1, 1, W, "gloss", 2, 2, .03)
    fin("h_tie")
    for y in (2.3, 2.52):
        p, n = tfront(.12, y)
        blob(p.x, y, p.z + .02, .06, 1, 0xffd34a, 1, "metal", 1, .6)
    fin("h_suitBtn")
    # Kapuzenpulli: Kapuze liegt weich im Nacken, Bauchtasche, Bündchen
    n_, R = L(20, 10), []
    for i in range(n_ + 1):
        a = math.radians(-128 + 256 * i / n_)
        q = abs(a) / math.radians(128)
        c = Vector((math.sin(a) * .56, 3.93 + .1 * math.cos(a * .5) - .1 * q, -.1 - math.cos(a) * .46))
        r = .24 * (1 - q * q * .62)
        o = Vector((math.sin(a), 0, -math.cos(a)))
        R.append([c + o * math.cos(k / 8 * 6.28318) * r + Vector((0, 1, 0)) * math.sin(k / 8 * 6.28318) * r * .95 for k in range(L(8, 8))])
    grid(R, W, "std", True, True, True)
    blob(0, 3.5, -.6, .5, .82, W, L(2, 1), "std", 1.15, .42)
    tpanel(lambda y: -.62 + .26 * smooth(2.55, 2.85, y), lambda y: .62 - .26 * smooth(2.55, 2.85, y), 2.24, 2.86, .075, 1, nx=4, ny=4)
    tring(1.95, 2.17, .055, lambda p, n: lin(W) * (.9 + .1 * math.sin(math.atan2(p.x, p.z) * 40)))
    fin("h_hood")
    for s in (-1, 1):
        B.sweep([(s * .2, 3.82, .53), (s * .22, 3.6, .59), (s * .235, 3.38, .6)], [.035] * 3, W, L(6, 4), "fix")
        blob(s * .235, 3.33, .6, .055, 1.3, W, 1, "fix")
    fin("h_cord")
    # Rüstung (Mythisch)
    gold = lambda p, n: mix(lin(0xc88a1a), lin(0xffe27a), smooth(2.2, 3.9, p.y))
    tring(2.36, 2.86, .1, gold, "metal", ny=2)
    for z in (1, -1):
        tpanel(-.84, .84, 2.8, 3.92, .13, z, gold, "metal", 6, 6)
    tring(2.18, 2.4, .13, 0xffe27a, "metal")
    for s in (-1, 1):
        tpanel(s * .45 - .3 if s > 0 else -.76, .76 if s > 0 else -.15, 3.0, 3.1, .05, 1, 0xffe9a0, "metal", 3, 1, .12)
    ico = lambda x, y, z, r, c: B.ico(r, 1, B.M(x, y, z, 0, 0, 0, 1, 1.25, .5), c, "glow", 20)
    ico(0, 3.4, .68, .24, 0xff5ad2)
    fin("h_plate")
    for i in range(L(13, 9)):  # Pelzkragen
        a = i / L(13, 9) * 6.28318
        blob(math.sin(a) * .72, 3.98 - .03 * (i % 2), math.cos(a) * .4, .27, .82, lambda p, n: mix(lin(0xc4cad8), lin(W), .6 + .4 * n.y), L(2, 1), "fix")
    fin("h_collar")
    # Schulterstücke mit Fransen
    loft([-.02, .17], lambda y: (.5, .48, 0, 0), L(18, 10), 2.6, 0xffd34a, "metal", r1=.12, k=2)
    for i in range(L(12, 6)):
        a = i / L(12, 6) * 6.28318
        cyl(math.cos(a) * .47, -.24, math.sin(a) * .45, .045, .055, .26, 0xffe08a, 5, "metal")
    fin("h_epaulet")
    loft([-.3, .2], lambda y: (.56, .55, 0, 0), L(18, 10), 2.8, gold, "metal", r1=.28, k=3)
    parts = B.parts
    parts[-1]["color"] = lambda p, n: mix(lin(0xc88a1a), lin(0xffe27a), smooth(-.3, .2, p.y))
    B.cone5(0, .1, 0, .24, .86, 0, 0, 6, "glow", 0x6adcff)
    B.cone5(.28, .06, .12, .16, .6, .4, -.5, 6, "glow", 0xff7ae0)
    B.cone5(-.28, .06, -.08, .16, .54, -.3, .5, 6, "glow", 0x9a8aff)
    fin("h_crystalPad")
    # Umhang: ein Tuch mit Falten
    P, N = [], []
    na, ny = L(20, 8), L(9, 5)
    for j in range(ny + 1):
        t = j / ny
        rp, rn = [], []
        for i in range(na + 1):
            u = i / na * 2 - 1
            w = 1.0 + .34 * t
            fold = math.cos(u * 9.4) * (.03 + .09 * t)
            rp.append(Vector((u * w, 3.96 - 2.75 * t, -.6 - .5 * t ** 1.3 + fold + .2 * u * u * (1 - t * .6))))
            rn.append(Vector((0, 0, -1)))
        P.append(rp); N.append(rn)
    shell(P, N, .06, lambda p, n: lin(W) * (.72 + .28 * smooth(1.1, 3.4, p.y)), "std", 80)
    P2 = [[p + Vector((0, 0, .02)) for p in r] for r in P]
    shell(P2, [[Vector((0, 0, 1)) for _ in r] for r in P], .02, lambda p, n: lin(0xb0b0b0), "std", 80)
    fin("h_cape")
    for s in (-1, 1):
        blob(s * .86, 3.95, -.36, .15, .8, 0xffd34a, 1, "metal")
    fin("h_clasp")

    # ---- Arme (Schulter-Rahmen), leicht konisch, runde Schulter
    aw = lambda y: lerp3(y, [(-1.75, .325), (-1.45, .345), (-.86, .375), (-.4, .4), (.06, .41)])
    arm = lambda e=0: (lambda y: (aw(y) + e, aw(y) + e, 0, 0))
    ys = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]
    sg = L(12, 8)
    loft(ys(-1.02, .06, 2), arm(), sg, 3.0, r0=.3, r1=.36, k=3)
    fin("h_armUpS")
    # kurzer Ärmel mit Saum
    loft(ys(-.66, .08, 2), lambda y: (aw(y) + .045 + .03 * smooth(-.2, -.66, y),) * 2 + (0, 0), sg, 3.0, r0=.05, r1=.38, k=3)
    loft([-.7, -.56], lambda y: (.475, .475, 0, 0), sg, 3.0, r0=.04, r1=.04, k=2)
    fin("h_sleeveS")
    loft(ys(-1.04, .08, 3), arm(.045), sg, 3.0, r0=.3, r1=.38, k=3)
    fin("h_armUpL")
    loft(ys(-1.52, -.6, 2), arm(.04), sg, 3.0, r0=.05, r1=.3, k=2)
    loft([-1.58, -1.4], lambda y: (.41, .41, 0, 0), sg, 3.0, lambda p, n: lin(W) * (.9 + .1 * math.sin(math.atan2(p.x, p.z) * 18)), r0=.05, r1=.05, k=2)
    fin("h_armLowL")
    loft([-1.6, -1.42], lambda y: (.47, .47, 0, 0), sg, 3.0, 0xffffff, "fix", r0=.06, r1=.06, k=2)
    fin("h_cuff")
    loft(ys(-1.62, -.6, 2), arm(), sg, 3.0, r0=.05, r1=.28, k=2)
    fin("h_armLowS")
    # Hand: weicher Fäustling mit angedeuteten Fingern und Daumen
    for nm, sd in (("h_fistL", -1), ("h_fistR", 1)):
        loft(ys(-2.06, -1.5, 3), lambda y: (lerp3(y, [(-2.06, .31), (-1.8, .37), (-1.5, .31)]), lerp3(y, [(-2.06, .35), (-1.8, .41), (-1.5, .31)]), 0, .02), sg, 2.8, r0=.2, r1=.1, k=3)
        # Daumen
        lock([(Vector(p), Vector((0, 0, 1))) for p in ((-sd * .2, -1.62, .3), (-sd * .25, -1.76, .42), (-sd * .2, -1.92, .45))], [.12, .125, .07], [.11, .11, .06], W, 7)
        fin(nm)

    # ---- Beine (Hüft-Rahmen)
    lw = lambda y: lerp3(y, [(-1.75, .43), (-1.3, .42), (-.92, .42), (-.3, .465), (.14, .465)])
    leg = lambda e=0: (lambda y: (lw(y) + e, lw(y) + e, 0, 0))
    loft(ys(-1.08, .14, 3), leg(), sg, 3.4, r0=.3, r1=.3, k=3)
    fin("h_thigh")
    loft(ys(-1.66, -.62, 2), leg(.005), sg, 3.4, r0=.04, r1=.3, k=2)
    loft([-1.66, -1.5], lambda y: (.475, .475, 0, 0), sg, 3.4, r0=.045, r1=.045, k=2)
    fin("h_shin")
    # Turnschuh: Kappe vorn flach, Schaft hinten hoch
    def shoe(p):
        t = smooth(-.1, .72, p.z)
        y = p.y
        if y > -1.8:
            y = -1.8 + (y + 1.8) * (1 - .52 * t)
        return Vector((p.x * (1 - .06 * smooth(.3, .75, p.z)), y, p.z))
    rb(0, 0, 0, .98, .6, 1.3, .24, L(3, 2), W, lambda p: shoe(p + Vector((0, -1.7, .12))), "std", deg=180)
    B.torus(0, -1.47, -.02, .36, .09, W, "std", (0, 0, 0), L(12, 8), L(5, 4))
    fin("h_shoe")
    if not B.LOD:
        for i in range(3):
            z = .3 + i * .13
            y = shoe(Vector((0, -1.4, z))).y
            B.sweep([(-.2, y - .02, z), (0, y + .035, z), (.2, y - .02, z)], [.028] * 3, W, 5, "fix")
        rb(0, 0, 0, .7, .16, .26, .07, 2, 0xf4f4f4, lambda p: p + Vector((0, -1.83, .7)), "fix", deg=180)
    else:
        rb(0, -1.83, .7, .7, .14, .22, .05, 1, 0xf4f4f4, None, "fix")
    fin("h_lace")
    rb(0, -1.92, .12, 1.06, .16, 1.4, .075, L(3, 1), W, lambda p: Vector((p.x * (1 - .16 * smooth(.35, .7, p.z) - .06 * smooth(-.4, -.7, p.z)), p.y, p.z)), "std", deg=70)
    fin("h_sole")

    # ---- Haare (Kopf-Rahmen)
    H = HAIR
    groove = lambda k, a: (lambda az, t: a * math.sin(az * k) * (1 - t))
    # unter Hüten: nur Seiten und Nacken
    hcap(hairline(1.3), L(.055, .1), 30, 6, H, mod=groove(15, .012))
    fin("h_hairBase")
    # Kurz: Seiten kurz, oben Strähnen, vorn ein Schwung zur Seite
    hcap(hairline(1.27), .07, 30, 7, H, top=.05)
    for i, (a, b, w) in enumerate((((-24, 1.5), (58, 1.2), .2), ((-34, 1.48), (34, 1.17), .21), ((-44, 1.46), (8, 1.19), .2), ((-54, 1.44), (-16, 1.2), .18), ((-64, 1.42), (-38, 1.16), .16), ((-78, 1.4), (-60, 1.02), .14), ((40, 1.5), (78, 1.02), .16))):
        lock(hl(a, b, 6, .1, .06, .11), taper(6, w), taper(6, .12, .7, .2), H)
    if not B.LOD:
        for i in range(6):
            x = -.5 + i * .2
            lock([(Vector((x * (1 - .1 * k), 1.56 + .09 * math.sin(k / 4 * 3.14) - .012 * k * k, .42 - k * .3)), Vector((0, 1, 0))) for k in range(5)], taper(4, .14, .8, .3), .08, H)
        for s in (-1, 1):
            for k in range(4):
                lock(hl((s * (100 + k * 22), 1.35), (s * (106 + k * 22), .62 - .06 * k), 4, .05, .03, .035), taper(4, .16), .05, H)
    fin("h_hairShort")
    # Stachelig
    hcap(hairline(1.27), .07, 28, 6, H)
    sp = [(0, 0, 1.0)] + [(i / 6 * 360 + 15, .34, .95) for i in range(6)] + [(i / 10 * 360, .66, .8) for i in range(10)]
    for i, (a, r, ln) in enumerate(sp if not B.LOD else sp[::2]):
        a = math.radians(a)
        b = Vector((math.sin(a) * r, 1.5 - .12 * (r > .5), math.cos(a) * r))
        d = Vector((math.sin(a) * r * 1.0, 1.0, math.cos(a) * r * 1.0 + .12)).normalized()
        q = Vector((math.cos(a), 0, -math.sin(a)))
        ln *= .52 + .1 * (i % 3)
        lock([(b + d * ln * t + Vector((0, 0, .1 * t * t)), Vector((math.sin(a), .2, math.cos(a)))) for t in (-.1, .25, .6, 1)], [.23, .2, .13, .012], [.2, .16, .1, .012], H)
    for a, b in (((-30, 1.45), (-24, 1.1)), ((-4, 1.47), (2, 1.13)), ((22, 1.45), (32, 1.1))):
        lock(hl(a, b, 4, .08, .12, .08), taper(4, .15), .08, H)
    fin("h_hairSpiky")
    # Locken
    hcap(hairline(1.24), .08, 26, 6, H)
    ga = 2.39996
    for i in range(L(44, 16)):
        t = (i + .5) / L(44, 16)
        y = 1.62 - t * .78
        az = i * ga
        if y < 1.17 and adeg(az) < 62:
            continue
        p, n = headp(az, min(1.525, y), .1)
        if t < .18:
            p.y = 1.62
        r = L(.2, .3) + .03 * (i % 3)
        B.ico(r, L(2, 1), B.M(p.x, p.y, p.z), H, "std", 180)
        if not B.LOD and i % 2 == 0:
            u = n.cross(Vector((0, 1, 0)))
            u = u.normalized() if u.length > .1 else Vector((1, 0, 0))
            w = n.cross(u)
            c = p + n * (r * .62)
            lock([(c + (u * math.cos(q) + w * math.sin(q)) * r * .5, n) for q in [k / 7 * 5 for k in range(8)]], taper(7, .075, .5, .3), .07, H, 5)
    fin("h_hairCurly")
    # Irokese
    hcap(hairline(1.25), .035, 28, 6, lambda p, n: H(p, n) * .8)
    for i in range(L(9, 5)):
        t = i / (L(9, 5) - 1)
        z = .66 - 1.5 * t
        b = Vector((0, 1.44 - .5 * max(0, t - .62) * 2.6, z * .92))
        d = Vector((0, 1, .28 - 1.25 * t)).normalized()
        ln = .78 - .3 * abs(t - .3)
        lock([(b + d * ln * q, Vector((0, 0, 1))) for q in (-.15, .3, .68, 1)], [.17, .17, .13, .03], [.17, .17, .13, .03], H, 8)
    fin("h_hairMohawk")

    # Pony und Scheitel für lange Frisuren
    def fringe(side=1):
        for i, (a, b, w) in enumerate((((12, 1.5), (52, 1.05), .2), ((8, 1.49), (30, 1.12), .19), ((2, 1.49), (8, 1.16), .18), ((-6, 1.49), (-14, 1.16), .18), ((-12, 1.49), (-36, 1.1), .19), ((-18, 1.5), (-56, 1.03), .2))):
            lock(hl(a, b, 6, .09, .07, .08), taper(6, w, .6, .35), .09, H)

    def crown(k):
        if B.LOD:
            return
        for s in (-1, 1):
            for i in range(k):
                a = s * (60 + i * 100 / k)
                lock(hl((s * 25 + a * .3, 1.525), (a, .95), 5, .06, .06, .06), taper(5, .2, .6, .5), .075, H)
    # Bob
    hcap(hairline(1.24), .08, 28, 6, H, top=.04)
    fringe(); crown(4)
    fin("h_hairBob")
    curtain(62, 298, 1.3, lambda u: .1 + .05 * math.cos((u - .5) * 6.28), .13, .13, 24, 7, .1, .16)
    fin("h_tailBob")
    # Lang
    curtain(66, 294, 1.3, lambda u: -.95 + .75 * abs(u * 2 - 1) ** 3, .13, .14, 26, 9, .03, .02, .03, 11)
    fin("h_tailLong")
    # Dutt
    hcap(hairline(1.25), .075, 30, 7, H, mod=groove(14, .014))
    fringe()
    B.ico(.4, L(3, 1), B.M(0, 1.84, -.36), H, "std", 180, fn=None)
    for v in B.parts[-1]["bm"].verts:
        d = v.co - Vector((0, 1.84, -.36))
        a = math.atan2(d.x, d.z)
        d *= 1 + .06 * math.sin(a * 5 + d.y * 9)
        d.y *= .9
        v.co = Vector((0, 1.84, -.36)) + d
    B.torus(0, 1.58, -.33, .27, .07, 0xff4f8b, "fix", (-.2, 0, 0), L(18, 10), 6)
    fin("h_hairBun")
    # Pferdeschwanz
    hcap(hairline(1.25), .075, 30, 7, H, mod=groove(14, .014))
    fringe()
    fin("h_hairPony")
    N3 = Vector((0, .3, -1))
    for dx, w, l in ((0, .27, 1), (-.13, .17, .86), (.13, .17, .9)):
        pts = [(0, 1.12, -.8), (dx * .8, 1.16, -1.06), (dx * 1.4, .86, -1.3), (dx * 1.5, .38, -1.34), (dx * 1.2, -.12, -1.2), (dx * .5, -.5, -1.1)]
        lock([(Vector((p[0], 1.1 + (p[1] - 1.1) * l, p[2] - (0 if dx == 0 else .04))), N3) for p in pts], [.12, w * .85, w, w * .92, w * .62, .03], [.12, w * .75, w * .85, w * .75, w * .5, .03], H, 8)
    fin("h_tailPony")
    B.torus(0, 1.13, -.95, .15, .065, 0xff4f8b, "fix", (math.pi / 2 - .1, 0, 0), L(16, 8), 6)
    fin("h_ponyTie")
    # Bart: Backen und Kinn, Mund bleibt frei
    P, N = [], []
    na = L(26, 12)
    for j in range(6):
        rp, rn = [], []
        for i in range(na + 1):
            d = -98 + 196 * i / na
            a = abs(d)
            top = lerp3(a, [(0, .17), (20, .2), (36, .42), (60, .52), (98, .74)])
            bot = lerp3(a, [(0, -.06), (30, -.02), (60, .1), (98, .5)])
            y = bot + (top - bot) * j / 5
            p, n = headp(math.radians(d), max(.03, y), 0)
            p.y = y
            rp.append(p); rn.append(Vector((n.x, min(0, n.y), n.z)).normalized())
        P.append(rp); N.append(rn)
    shell(P, N, .1, H, "std", 75, .5)
    if not B.LOD:
        for d, w, y0, y1 in ((-40, .14, .36, -.02), (-22, .14, .2, -.1), (-6, .14, .16, -.16), (10, .14, .16, -.15), (26, .14, .22, -.09), (44, .13, .38, 0)):
            q = [headp(math.radians(d + 3 * k), max(.05, y0 + (y1 - y0) * k / 3), .08) for k in range(4)]
            for k in range(4):
                q[k][0].y = y0 + (y1 - y0) * k / 3
            lock([(p, Vector((n.x, 0, n.z)).normalized()) for p, n in q], taper(3, w, .6, .3), .055, H, 6)
    fin("h_beard")

    # ---- Hüte: folgen der Kopfform
    rim = lambda y: (lambda az: y)
    def brim(y, a0, a1, out, droop, th=.07, mat="gloss", color=W, off=.1, lift=0):
        na = L(20, 10)
        T, U = [], []
        for j in range(5):
            t = j / 4
            rt, ru = [], []
            for i in range(na + 1):
                u = i / na * 2 - 1
                az = math.radians(a0 + (a1 - a0) * i / na)
                p, n = headp(az, y, off)
                d = Vector((n.x * .55, 0, n.z)).normalized() if a1 - a0 < 200 else Vector((n.x, 0, n.z)).normalized()
                e = out(u) * t
                q = p + d * e
                q.y = y - droop(u) * t * t + lift
                rt.append(q + Vector((0, th * (1 if j < 4 else .3), 0))); ru.append(q - Vector((0, 0 if j < 4 else -th * .2, 0)))
            T.append(rt); U.append(ru)
        grid(T + U[::-1], color, mat, False, False, False, 60)
    # Schutzhelm
    hcap(rim(1.2), .17, 32, 8, W, "gloss", .05)
    for x, w, h in ((0, .15, .1), (-.42, .09, .06), (.42, .09, .06)):
        pts = []
        for k in range(L(12, 6) + 1):
            a = math.radians(-62 + 124 * k / L(12, 6))
            y = HY + (HB + .17) * se(math.cos(a), 2.6)
            z = (HC + .17) * se(math.sin(a), 2.6)
            pts.append((Vector((x, y - .03, z)), Vector((0, math.cos(a), math.sin(a)))))
        lock(pts, w, h, W, 8); B.parts[-1]["mat"] = "gloss"
    brim(1.2, -180, 180, lambda u: .1 + .3 * smooth(.62, 0, abs(u)), lambda u: .05, .07, off=.14)
    rb(0, 1.52, .98, .46, .36, .16, .07, 1, 0x3a3e48, None, "metal")
    cyl(0, 1.52, 1.03, .15, .17, .1, 0xc8ccd6, L(14, 8), "metal", rot=(math.pi / 2, 0, 0))
    cyl(0, 1.52, 1.1, .13, .12, .05, 0xfff2a8, L(14, 8), "glow", rot=(math.pi / 2, 0, 0))
    fin("h_helmet")
    # Kappe: sechs Bahnen, gewölbter Schirm
    seam = lambda p, n: lin(W) * (.74 if abs(((math.atan2(p.x, p.z) / 1.0472) + 100) % 1 - .5) > .46 and p.y > 1.3 else 1)
    hcap(rim(1.2), .12, 36, 8, seam, "std", .03, mod=lambda az, t: -.012 if abs(((az / 1.0472) % 1) - .5) > .46 else 0)
    brim(1.2, -58, 58, lambda u: .78 * math.sqrt(max(0, 1 - (u * .92) ** 2)) + .02, lambda u: .1 + .2 * u * u, .06, "std", lambda p, n: lin(0xd4d4d4), .1)
    blob(0, 1.68, 0, .09, .7, W, 1)
    P = [[headp(math.radians(-20 + 40 * i / 4), 1.27 + .22 * j / 2, .12) for i in range(5)] for j in range(3)]
    shell([[q[0] for q in r] for r in P], [[q[1] for q in r] for r in P], .03, W, "fix")
    fin("h_cap")
    # Strickmütze
    rib = lambda k: (lambda p, n: lin(W) * (.86 + .14 * math.cos(math.atan2(p.x, p.z) * k)))
    hcap(rim(1.25), .15, 48, 7, rib(24), "std", .03, mod=lambda az, t: .014 * math.cos(az * 24) * (1 - t), top=.22)
    for q in (1,):
        R = []
        for y, o in ((1.12, .05), (1.1, .16), (1.16, .21), (1.36, .21), (1.42, .16), (1.4, .05)):
            R.append([headp(i / L(48, 20) * 6.28318, y, o + .012 * math.cos(i / L(48, 20) * 6.28318 * 24))[0] for i in range(L(48, 20))])
        grid(R, lambda p, n: mix(lin(0xb8b8b8), lin(W), .5 + .5 * math.cos(math.atan2(p.x, p.z) * 24)), "std", True)
    B.ico(.25, L(3, 1), B.M(0, 1.95, 0), W, "fix", 180)
    for v_ in B.parts[-1]["bm"].verts:
        d = v_.co - Vector((0, 1.95, 0))
        v_.co = Vector((0, 1.95, 0)) + d * (1 + .3 * (B.nz(v_.co, 11) - .5))
    fin("h_beanie")
    # Zylinder, Cowboyhut, Krone
    s1 = L(28, 14)
    B.lathe(0, 1.36, 0, [(0, .05), (1.2, .1), (1.26, .15), (1.18, .19), (.84, .12), (.8, .2), (.8, .5), (.84, 1.2), (.86, 1.28), (.8, 1.33), (0, 1.33)], W, s1, "gloss", 60)
    cyl(0, 1.5, 0, .85, .84, .24, 0xd81a3a, s1, "fix", deg=60)
    fin("h_tophat")
    B.lathe(0, 1.3, 0, [(0, .0), (.9, .04), (1.3, .08), (1.52, .28), (1.55, .34), (1.48, .34), (1.26, .17), (.86, .13), (.84, .4), (.78, .72), (.62, .86), (.3, .76), (0, .72)], lambda p, n: lin(0x9a6230) * (.8 + .3 * smooth(1.3, 2.1, p.y)), s1, "fix", 70)
    for v_ in B.parts[-1]["bm"].verts:
        p = v_.co
        r = math.hypot(p.x, p.z)
        if r > .95:  # Krempe seitlich hoch, vorn und hinten tief
            p.y += (r - .95) * (abs(p.x / r) ** 2 * .75 - .3)
        elif p.y > 1.95:
            p.y -= .14 * math.exp(-(p.x / .2) ** 2)
            p.x *= 1 - .14 * smooth(0, .7, p.z)
    cyl(0, 1.44, 0, .875, .865, .2, 0x3a2414, s1, "fix", deg=60)
    ico(.0, 1.55, .9, .11, 0xffd34a); B.parts[-1]["mat"] = "metal"
    fin("h_cowboy")
    B.lathe(0, 1.3, 0, [(.8, 0), (.95, .0), (.98, .06), (.95, .12), (.93, .36), (.8, .36), (.8, 0)], 0xffd34a, s1, "metal", 50)
    for i in range(8):
        a = i / 8 * 6.28318
        c, s = math.cos(a), math.sin(a)
        big = i % 2 == 0
        h = .62 if big else .42
        lock([(Vector((s * (.865 + .1 * t), 1.6 + h * t, c * (.865 + .1 * t))), Vector((s, 0, c))) for t in (0, .35, .75, 1)], [.33, .27, .11, .02], [.055, .05, .04, .02], 0xffd34a, 8)
        B.parts[-1]["mat"] = "metal"
        blob(s * .975, 1.6 + h + .05, c * .975, .08, 1, 0xffe79a, 1, "metal")
        B.ico(.12 if big else .085, 1, B.M(s * .95, 1.52, c * .95, 0, a, 0, 1, 1.2, .5), 0xff2a5a if i % 4 == 0 else 0x3ac8ff if big else 0x7dff9b, "glow", 20)
    fin("h_crown")
