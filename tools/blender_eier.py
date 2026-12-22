"""
Sechs Eier (Pets-Menü, Marktstand, Schlüpf-Film) und die Startplatte.
Aufruf:  cd tools && python blender_eier.py   -> docs/js/assets_eier.js
Jedes Ei: Radius 1, unten y = -1.05, oben y = 1.38 (wie Cinema.eggMesh).
"""
import math, random, sys
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, lathe, ico, torus, plate, finish, write_pack, chunk

TAU = 2 * math.pi
add = B.add
EINS = np.array([1., 1., 1.])


def ei(n, k=1.0):
    """Einheitsrichtung -> Punkt auf dem Ei"""
    w = 1 - n.y * .2 if n.y > 0 else 1
    return Vector((n.x * w, n.y * (1.38 if n.y > 0 else 1.05), n.z * w)) * k


def richtung(a, y):
    r = math.sqrt(max(0, 1 - y * y))
    return Vector((math.cos(a) * r, y, math.sin(a) * r))


def sitz(a, y, k=1.0, dreh=0.0, s=1.0):
    """Matrix auf der Schale: lokale Achse y zeigt nach außen"""
    n = richtung(a, y)
    p = ei(n, k)
    e = 1e-3
    t1 = ei(richtung(a + e, y)) - ei(n)
    t2 = ei(richtung(a, y + e)) - ei(n)
    m = t2.cross(t1).normalized()
    if m.dot(p) < 0:
        m = -m
    q = m.to_track_quat("Y", "Z").to_matrix().to_4x4()
    return Matrix.Translation(p) @ q @ Matrix.Rotation(dreh, 4, "Y") @ Matrix.Scale(s, 4)


def schale(color, mat="gloss", sub=4, fn=None, deg=180, k=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        n = v.co.normalized()
        v.co = ei(n, k * (fn(n) if fn else 1))
    add(bm, color, mat, deg)


def ei_dirt():
    rnd = random.Random(4)
    rand = lambda n: .42 + .16 * math.sin(math.atan2(n.z, n.x) * 5 + 1) + .1 * math.sin(math.atan2(n.z, n.x) * 9)
    A, D, H, G1, G2 = lin(0xa9703e), lin(0x74451f), lin(0xd29a5c), lin(0x4fa52c), lin(0x9bdc4a)

    def fn(n):
        return 1.045 + .03 * nz(n, 5, 2) if n.y > rand(n) else 1 + .02 * nz(n, 4, 1)

    def col(p, n):
        d = Vector((p.x / (1 - max(0, p.y / 1.38) * .2), p.y / (1.38 if p.y > 0 else 1.05), p.z / (1 - max(0, p.y / 1.38) * .2)))
        if d.y > rand(d) - .015:
            return mix(G1, G2, smooth(.35, .95, d.y) * .8 + .3 * nz(p, 6, 3))
        w = math.sin(p.y * 9 + 1.3 * nz(p, 1.5, 2) * 4)
        return mix(mix(A, D, smooth(.15, .6, w) * .75), H, smooth(-.5, -.9, w) * .6)
    schale(col, "std", 4, fn, 40)
    for i in range(13):
        a, y = i * 2.4, -.72 + (i * .37 % 1) * .95
        m = sitz(a, y, .97, i, rnd.uniform(.1, .19))
        c = lin([0x9a948e, 0xc2bab0, 0x7c7680][i % 3])
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
        for v in bm.verts:
            v.co *= rnd.uniform(.85, 1.12)
            v.co.y *= .7
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
        add(bm, lambda p, n, c=c: c * (.75 + .35 * max(0, n.y)), "std", 20)
    # Halme und Blümchen oben
    for i in range(26):
        a, y = i * 2.4, 1 - (i + .5) / 26 * .42
        h = rnd.uniform(.2, .36)
        bm = bmesh.new()
        m = sitz(a, y, 1.02, rnd.uniform(0, 6))
        b = [bm.verts.new(m @ Vector(q)) for q in ((-.045, 0, 0), (.045, 0, 0), (.02 + .06, h, .04))]
        b2 = [bm.verts.new(v.co + Vector((0, 0, .012))) for v in b]
        bm.faces.new(b)
        bm.faces.new(b2[::-1])
        add(bm, lambda p, n: mix(G1, G2, smooth(1.1, 1.6, p.y)), "std", 180)
    for i, (a, y, c) in enumerate(((.6, .86, 0xffffff), (2.6, .8, 0xffd23a), (4.5, .9, 0xff7ac0), (5.6, .66, 0xffffff))):
        m = sitz(a, y, 1.0)
        cyl(0, 0, 0, .018, .014, .3, 0x4f9a2a, 4)
        B.parts[-1]["bm"].transform(m)
        bm = bmesh.new()
        for k in range(5):
            w = k / 5 * TAU
            vs = [bm.verts.new((math.cos(w + d) * r, .3 + h, math.sin(w + d) * r)) for d, r, h in ((0, .02, 0), (-.5, .1, .03), (0, .15, .05), (.5, .1, .03))]
            bm.faces.new(vs)
            bm.faces.new([bm.verts.new(v.co + Vector((0, -.01, 0))) for v in vs[::-1]])
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
        add(bm, c, "std", 20)
        ico(.04, 1, m @ M(0, .32, 0), 0xffb020 if c != 0xffd23a else 0xff8a20)
    finish("eiDirt", .8, .45, False, .5)


def kristall(m, r, h, col, mat="gloss", n=6):
    bm = bmesh.new()
    rr = [[bm.verts.new((math.cos(i / n * TAU) * r * q, y, math.sin(i / n * TAU) * r * q)) for i in range(n)] for q, y in ((.7, -.25 * h), (1, h * .2), (.92, h * .68))]
    t = bm.verts.new((r * .15, h, 0))
    for A, C in zip(rr, rr[1:]):
        for i in range(n):
            bm.faces.new((A[i], C[i], C[(i + 1) % n], A[(i + 1) % n]))
    for i in range(n):
        bm.faces.new((rr[-1][i], t, rr[-1][(i + 1) % n]))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    add(bm, col, mat, 5, .5)


def ei_crystal():
    rnd = random.Random(7)
    a, b, c = lin(0x2fb6ea), lin(0xaef4ff), lin(0x7a7cf0)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
    for v in bm.verts:
        v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * .05
        v.co = ei(v.co.normalized(), 1)
    add(bm, lambda p, n: mix(mix(c, a, smooth(-.9, .3, p.y)), b, smooth(.2, 1, nz(n * 2, 3, 5) * .7 + n.y * .35)), "gloss", 4, .2)
    for i in range(11):
        w = i / 11 * TAU + rnd.uniform(-.15, .15)
        y = -.78 + (i % 3) * .14
        k = [lin(0x58dcff), lin(0xb58aff), lin(0xe6fbff)][i % 3]
        h = rnd.uniform(.5, .85)
        m = sitz(w, y, .93, i) @ M(0, 0, 0, 0, 0, 0)
        # etwas nach oben kippen
        m = Matrix.Translation(m.translation) @ (m.to_quaternion().slerp(Vector((0, 1, 0)).to_track_quat("Y", "Z"), .45)).to_matrix().to_4x4()
        kristall(m, rnd.uniform(.12, .19), h, lambda p, n, k=k, o=m.translation.copy(), h=h: mix(k * .5, EINS * .5 + k * .5, smooth(0, h, (p - o).length)) * (.85 + .25 * abs(n.x)))
    for w, y in ((.3, .55), (2.2, .72), (4.0, .5)):
        for j in range(3):
            kristall(sitz(w + (j - 1) * .16, y + (j % 2) * .1, .95, j), .075, .26 + .1 * (j == 1), lambda p, n: mix(lin(0xb58aff), EINS, .35 + .3 * abs(n.x)))
    finish("eiCrystal", .8, .4, False, .55)


def zellen(sub, jit, seed):
    """unregelmäßige Fünf- und Sechsecke auf der Kugel (Dual der Kugel aus Dreiecken)"""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        v.co = (v.co + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))) * jit).normalized()
    out = []
    for v in bm.verts:
        c = v.co.copy()
        q = c.to_track_quat("Y", "Z").inverted()
        ps = [f.calc_center_median().normalized() for f in v.link_faces]
        ps.sort(key=lambda p: math.atan2((q @ p).z, (q @ p).x))
        out.append((c, ps))
    bm.free()
    return out


def ei_magma():
    heiss, gelb = lin(0xff4a0a), lin(0xffd23a)
    schale(lambda p, n: mix(heiss * 1.1, gelb * 1.1, smooth(.35, .75, nz(p, 3, 2))), "glow", 3, None, 180, .955)
    A, D = lin(0x4a3a40), lin(0x241a22)
    for i, (c, ps) in enumerate(zellen(2, .1, 5)):
        bm = bmesh.new()
        mid = sum(ps, Vector()) / len(ps)
        k = 1.02 + .035 * (i * .618 % 1)
        ringe = [[bm.verts.new(ei((mid + (p - mid) * s).normalized(), h)) for p in ps] for s, h in ((.9, .93), (.86, k), (.6, k + .03))]
        t = bm.verts.new(ei(mid.normalized(), k + .04))
        for a, b in zip(ringe, ringe[1:]):
            for j in range(len(ps)):
                l = (j + 1) % len(ps)
                bm.faces.new((a[j], a[l], b[l], b[j]))
        for j in range(len(ps)):
            bm.faces.new((ringe[-1][j], ringe[-1][(j + 1) % len(ps)], t))
        ro = ei(mid.normalized()).length
        add(bm, lambda p, n, i=i, ro=ro: mix(mix(D, A, .4 + .6 * nz(p, 4, i)), lin(0xd8481a), smooth(ro + .0, ro - .08, p.length) * .85), "std", 14, .4)
    for a, y, h in ((.4, -.75, .32), (1.5, -.7, .4), (2.5, -.78, .3), (3.6, -.72, .42), (4.6, -.76, .3), (5.6, -.7, .36)):
        m = sitz(a, y, .95)
        m = Matrix.Translation(m.translation) @ (m.to_quaternion().slerp(Vector((0, 1, 0)).to_track_quat("Y", "Z"), .5)).to_matrix().to_4x4()
        kristall(m, .13, h * 1.3, lambda p, n: mix(lin(0x2a1e26), lin(0xff6a1a), smooth(-.5, -.95, p.y) * .8), "std", 5)
    finish("eiMagma", .6, .3, False, .6)


def ei_gold():
    g1, g2 = lin(0xffc93a), lin(0xb36a08)
    band = lambda y: abs(y - .02) < .17

    def fn(n):
        a = math.atan2(n.z, n.x)
        if abs(n.y - .02) < .17:
            return 1.0
        return 1 - .035 * (1 - abs(math.cos(a * 6))) ** 2 * smooth(1, .75, abs(n.y))
    schale(lambda p, n: mix(g2, g1, smooth(-.5, .6, math.cos(math.atan2(p.z, p.x) * 12)) * .55 + .45), "metal", 4, fn, 180)
    for y, r in ((-.17, .055), (.2, .055)):
        n = richtung(0, y)
        torus(0, ei(n).y, 0, ei(n).x + .0, r, 0xffe07a, "metal", rot=(0, 0, 0), a=36, b=8)
    n = richtung(0, .72)
    torus(0, ei(n).y, 0, ei(n).x, .035, 0xffe07a, "metal", a=28, b=6)
    n = richtung(0, -.74)
    torus(0, ei(n).y, 0, ei(n).x, .04, 0xffe07a, "metal", a=28, b=6)
    for i in range(10):
        c = [0xff2a4a, 0x2a9aff, 0x3ad86a, 0xc04aff, 0xff2a4a][i % 5]
        m = sitz(i / 10 * TAU, .02, .985, 0, .13)
        bm = bmesh.new()
        r0 = [bm.verts.new((math.cos(k / 6 * TAU) * r, y, math.sin(k / 6 * TAU) * r)) for r, y in ((1, 0), (.95, .45), (.55, .85)) for k in range(6)]
        for q in (0, 6):
            for k in range(6):
                l = (k + 1) % 6
                bm.faces.new((r0[q + k], r0[q + l], r0[q + 6 + l], r0[q + 6 + k]))
        bm.faces.new(r0[12:])
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
        add(bm, lambda p, n, c=lin(c): c * (.8 + .7 * abs(n.y)), "gloss", 5, .2)
    # Perlen und Krone
    for i in range(12):
        ico(.045, 1, sitz((i + .5) / 12 * TAU, .72, 1.02), 0xfff6e0, "gloss")
    for i in range(6):
        a = i / 6 * TAU
        plate([(-.13, 0), (.13, 0), (.09, .2), (0, .36), (-.09, .2)], -.03, .03, 0xffd34a, "metal", m=M(math.cos(a) * .22, 1.27, math.sin(a) * .22, 0, math.pi / 2 - a, 0) @ M(0, 0, 0, .25))
        ico(.05, 1, M(math.cos(a) * .3, 1.64, math.sin(a) * .3), 0xff2a4a if i % 2 else 0x2a9aff, "gloss")
    torus(0, 1.31, 0, .24, .055, 0xffe07a, "metal", a=20, b=6)
    finish("eiGold", .6, .5, False, .45)


def stern(r, k=.45, z=5):
    return [(math.sin(i / (2 * z) * TAU) * (r if i % 2 == 0 else r * k), math.cos(i / (2 * z) * TAU) * (r if i % 2 == 0 else r * k)) for i in range(2 * z)]


def ei_galaxy():
    d, v, p1, b = lin(0x160a3a), lin(0x5a22c8), lin(0xff4ad0), lin(0x2a8cff)

    def col(p, n):
        w = nz((p.x + p.y * .5, p.y * 1.3, p.z), 1.5, 3) * 1.2 + .25 * math.sin(math.atan2(p.z, p.x) * 2 + p.y * 3.2)
        c = mix(d, v, smooth(.3, .75, w))
        c = mix(c, p1, smooth(.72, 1.05, w) * .85)
        return mix(c, b, smooth(.55, .8, nz(p, 1.9, 9)) * .6)
    schale(col, "gloss", 4)
    rnd = random.Random(2)
    for i in range(34):
        a, y = i * 2.4, -.85 + i / 33 * 1.78
        r = rnd.choice([.05, .06, .075, .13])
        m = sitz(a, min(.97, y), 1.005, rnd.uniform(0, 3))
        plate(stern(r, .32 if r > .1 else .45, 4), -.012, .012, [0xffffff, 0xfff0a0, 0xbfe0ff][i % 3], "glow", m=m @ M(0, 0, 0, math.pi / 2))
    # Ring mit Planet
    R = M(0, .1, 0, .32, 0, .22)
    for r0, r1, c in ((1.3, 1.42, 0xffd66a), (1.47, 1.62, 0xff8ae0), (1.66, 1.71, 0x8ad8ff)):
        bm = bmesh.new()
        q = [[bm.verts.new((math.cos(i / 48 * TAU) * r, y, math.sin(i / 48 * TAU) * r)) for i in range(48)] for r, y in ((r0, -.012), (r1, -.012), (r1, .012), (r0, .012))]
        for e in range(4):
            for i in range(48):
                j = (i + 1) % 48
                bm.faces.new((q[e][i], q[e][j], q[(e + 1) % 4][j], q[(e + 1) % 4][i]))
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        add(bm, c, "metal", 30, .3)
    ico(.2, 2, R @ M(1.5, 0, .35), lambda p, n: mix(lin(0x3ad8c8), lin(0xe8fff0), smooth(.5, .8, nz((p.x, p.y * 6, p.z), 2, 1))), "gloss")
    plate(stern(.22, .42), -.05, .05, 0xffe88a, "glow", m=M(0, 1.56, 0))
    finish("eiGalaxy", .5, .25, False, .7)


REGENBOGEN = [0xff3a4e, 0xff8a2a, 0xffd62a, 0x4ad85a, 0x2ab8ff, 0x5a5af0, 0xc04af0]


def ei_rainbow():
    seg, rows = 48, 28
    bm = bmesh.new()
    farbe = {}
    ys = [1 - 2 * i / rows for i in range(rows + 1)]
    ring = []
    for i, y in enumerate(ys):
        if i in (0, rows):
            ring.append([bm.verts.new(ei(Vector((0, y, 0))))])
            continue
        l = []
        for k in range(seg):
            a = k / seg * TAU
            n = richtung(a, max(-.999, min(.999, math.sin(y * math.pi / 2) + .055 * math.sin(a * 4 + .6) * math.cos(y * math.pi / 2))))
            l.append(bm.verts.new(ei(n)))
        ring.append(l)
    baender = [[] for _ in range(7)]
    for i in range(rows):
        A, C = ring[i], ring[i + 1]
        for k in range(seg):
            j = (k + 1) % seg
            vs = (A[0], C[j], C[k]) if len(A) == 1 else (A[k], A[j], C[0]) if len(C) == 1 else (A[k], A[j], C[j], C[k])
            baender[min(6, i * 7 // rows)].append([v.co.copy() for v in vs])
    bm.free()
    for q, fs in enumerate(baender):
        b2 = bmesh.new()
        for f in fs:
            b2.faces.new([b2.verts.new(c) for c in f])
        bmesh.ops.remove_doubles(b2, verts=b2.verts[:], dist=1e-4)
        def nf(p, n):
            d = Vector((p.x, p.y / (1.9 if p.y > 0 else 1.1), p.z))
            return d.normalized()
        c0 = lin(REGENBOGEN[q])
        parts_vor = len(B.parts)
        add(b2, lambda p, n, c=c0: c, "gloss", 180, 1, nf)
        # Normalen zeigen nach außen (offene Bänder)
        for f in B.parts[-1]["bm"].faces:
            if f.normal.dot(f.calc_center_median()) < 0:
                f.normal_flip()
    # Wolken unten
    rnd = random.Random(6)
    for i in range(15):
        a = i / 15 * TAU
        r = rnd.uniform(.2, .32)
        ico(r, 2, M(math.cos(a) * (.82 + .08 * (i % 2)), -.86 + .12 * (i % 3), math.sin(a) * (.82 + .08 * (i % 2))), lambda p, n: mix(lin(0xcfe0ff), EINS, smooth(-.7, .3, n.y)))
    for i, (a, y) in enumerate(((.5, .3), (1.6, .62), (2.7, .15), (3.8, .5), (4.9, .28), (5.8, .7), (2.1, -.2), (4.3, -.15))):
        plate(stern(.13), -.02, .035, 0xffffff if i % 2 else 0xfff2a0, "glow" if i % 2 else "gloss", m=sitz(a, y, 1.0, i) @ M(0, 0, 0, math.pi / 2))
    # Einhorn-Horn oben
    prev = None
    for i in range(7):
        r = .17 * (1 - i / 7)
        torus(0, 1.36 + i * .085, 0, r * .72, .055 * (1 - i / 9), [0xffe58a, 0xffc23a][i % 2], "metal", a=14, b=6)
    cyl(0, 1.34, 0, .13, .01, .66, 0xffd65a, 10, "metal")
    finish("eiRainbow", .6, .35, False, .6)


def start_platte():
    """runde Steinplatte mit Kompassstern (Radius 4.2)"""
    s1, s2, s3 = lin(0xb9ae9c), lin(0x8f8576), lin(0xddd2bc)
    lathe(0, 0, 0, [(0, .04), (3.0, .04), (3.0, 0)], lambda p, n: mix(s2, s1, nz(p, 2, 1)) * .8, 32)
    rnd = random.Random(3)
    for r0, r1, k, h in ((3.02, 4.15, 22, .17), (2.02, 2.94, 16, .13)):
        for i in range(k):
            a0, a1 = (i + .035) / k * TAU, (i + .965) / k * TAU
            t = rnd.uniform(-.015, .015)
            poly = [(math.cos(a0 + (a1 - a0) * q) * r, math.sin(a0 + (a1 - a0) * q) * r) for r, qs in ((r0, (0, .5, 1)), (r1, (1, .5, 0))) for q in qs]
            f = rnd.uniform(.82, 1.1)
            plate(poly, 0, h + t, lambda p, n, f=f: mix(mix(s2, s1, .3 + .7 * nz(p, 1.5, 4)), s3, smooth(.6, .9, nz(p, 2.4, 8)) * .6) * f, "std", M(0, 0, 0, -math.pi / 2), .035)
    for i in range(8):
        a = i / 8 * TAU
        L, w = (1.95, .34) if i % 2 == 0 else (1.25, .26)
        for s in (-1, 1):
            c = lin(0xffc53a) if (s > 0) else lin(0xc27a14)
            if i % 2:
                c = lin(0x4ab8e8) if s > 0 else lin(0x2473b4)
            bm = bmesh.new()
            q = [bm.verts.new(v) for v in ((0, .15, 0), (0, .1, L), (s * w, .1, w * 1.2), (0, .0, 0), (0, .0, L), (s * w, .0, w * 1.2))]
            for f in ((0, 1, 2), (1, 4, 5, 2), (0, 2, 5, 3)):
                bm.faces.new([q[j] for j in f])
            bmesh.ops.transform(bm, matrix=M(0, 0, 0, 0, a, 0), verts=bm.verts[:])
            add(bm, lambda p, n, c=c: c, "metal", 8)
    lathe(0, .1, 0, [(.42, 0), (.42, .08), (.3, .13), (0, .15)], 0xfff0c0, 16, "metal")
    finish("startPlatte", .8, .5)


if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        import json, os
        path = os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_eier.js")
        if os.path.exists(path):
            t = open(path).read()
            B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in (ei_dirt, ei_crystal, ei_magma, ei_gold, ei_galaxy, ei_rainbow, start_platte):
        if not want or f.__name__ in want:
            f()
    write_pack("eier")
