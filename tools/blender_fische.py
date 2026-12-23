"""
20 Fische fürs Album und den Fang. Länge etwa 3, schauen nach +z.
Aufruf:  cd tools && python blender_fische.py [fi_…]  -> docs/js/assets_fische.js
"""
import math, random, sys
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack

TAU = 2 * math.pi
add = B.add
EINS = np.array([1., 1., 1.])
SEIT = Matrix.Rotation(-math.pi / 2, 4, "Y")  # (x,y) -> (z,y): Umriss in Seitenansicht


def rumpf(prof, col, w=.55, mat="gloss", seg=18, deg=180, y0=0, bauch=1.0, rund=1.0):
    """prof: [(z, halbe Höhe, Mitte y)] von hinten nach vorn, w = Breite/Höhe"""
    bm = bmesh.new()
    rings = []
    for z, h, cy in prof:
        if h < 1e-3:
            rings.append([bm.verts.new((0, cy + y0, z))])
            continue
        r = []
        for i in range(seg):
            a = i / seg * TAU
            s, c = math.sin(a), math.cos(a)
            r.append(bm.verts.new((math.copysign(abs(c) ** rund, c) * h * w, cy + y0 + s * h * (bauch if s < 0 else 1), z)))
        rings.append(r)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    add(bm, col, mat, deg, .6)


def profil(L, H, form, n=17, dy=None):
    """form(t) t=0 Schwanz … 1 Maul"""
    out = []
    for i in range(n):
        t = i / (n - 1)
        t = .5 - .5 * math.cos(t * math.pi)
        out.append((-L + 2 * L * t, 0 if i in (0, n - 1) else H * form(t), dy(t) if dy else 0))
    return out


def form(k=.42, hinten=.16, spitz=.55):
    """bauchig bei t=k"""
    def f(t):
        if t > k:
            u = (t - k) / (1 - k)
            return max(.02, (1 - u ** 2.4) ** spitz)
        u = 1 - t / k
        return hinten + (1 - hinten) * (1 - smooth(0, 1, u) ** 1.0) * 1.0
    return f


def flosse(pts, c, t=.045, m=None, mat="gloss", rand=None):
    """Flosse: Umriss (z, y) in Seitenansicht, zur Spitze heller"""
    ca, cb = lin(c), lin(rand if rand else c)
    x0 = sum(p[0] for p in pts) / len(pts)
    y0 = sum(p[1] for p in pts) / len(pts)
    far = max(math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) for p in pts) or 1
    mm = (m or M()) @ SEIT
    o = mm @ Vector((pts[0][0], pts[0][1], 0))
    plate(pts, -t, t, lambda p, n: mix(ca, cb, smooth(.35, 1, (p - o).length / far)) * (.86 + .2 * (int((p - o).length * 9) % 2)), mat, mm, t * .6)


def auge(x, y, z, r=.2, iris=0x2a2018, weiss=0xffffff, dreh=.5):
    for s in (-1, 1):
        n = Vector((s, .12, dreh)).normalized()
        c = Vector((s * x, y, z))
        ico(r, 2, Matrix.Translation(c), weiss, "gloss")
        ico(r * .66, 2, Matrix.Translation(c + n * r * .5), iris, "gloss")
        ico(r * .22, 1, Matrix.Translation(c + n * r * .98 + Vector((0, r * .32, .02))), 0xffffff, "glow")


def mund(z, y, w, c=0x5a2030, h=.035):
    for i in range(7):
        a = (i - 3) / 3
        ico(h * (1.25 - .35 * abs(a)), 1, M(a * w, y + a * a * w * .35, z - a * a * w * .55), c)


def brust(x, y, z, r, c, rand=None, w=.7):
    """Brustflossen links und rechts"""
    for s in (-1, 1):
        m = Matrix.Translation((s * x, y, z)) @ Matrix.Rotation(-s * w, 4, "Y") @ Matrix.Rotation(s * .3, 4, "Z")
        flosse([(0, .1 * r), (-.45 * r, .32 * r), (-1.0 * r, .12 * r), (-1.05 * r, -.22 * r), (-.6 * r, -.42 * r), (0, -.18 * r)], c, .03, m, "gloss", rand)


def schwanz(z, r, c, rand=None, k=.45, y=0):
    flosse([(z, y), (z - .55 * r, y + .62 * r), (z - 1.05 * r, y + .95 * r), (z - .82 * r, y + .4 * r), (z - (1.05 - k) * r, y), (z - .82 * r, y - .4 * r), (z - 1.05 * r, y - .95 * r), (z - .55 * r, y - .62 * r)], c, .045, None, "gloss", rand)


def ruecken(pts, c, rand=None):
    flosse(pts, c, .04, None, "gloss", rand)


def farbe(oben, seite, bauch, y1=.35, y2=-.25, fleck=None, sc=3.2, st=.62, streif=None):
    a, b, c = lin(oben), lin(seite), lin(bauch)
    f = lin(fleck) if fleck is not None else None
    s = lin(streif[0]) if streif else None

    def fn(p, n):
        q = mix(mix(c, b, smooth(y2 - .12, y2 + .12, p.y)), a, smooth(y1 - .15, y1 + .2, p.y))
        if f is not None and p.y > y2:
            q = mix(q, f, smooth(st, st + .07, nz(p, sc, 5)))
        if s is not None:
            q = mix(q, s, smooth(.35, .6, math.sin(p.z * streif[1] + streif[2])) * smooth(y2 - .1, y2 + .15, p.y))
        # Schuppen-Schimmer
        return q * (.93 + .12 * (math.sin(p.z * 26) * math.sin(p.y * 26) > .2))
    return fn


def fi_forelle():
    rumpf(profil(1.35, .5, form(.5, .2, .6)), farbe(0x6a6a34, 0xc2a45a, 0xf4e6c0, .22, -.14, 0x5a3020, 5.5, .66), .58)
    schwanz(-1.2, .62, 0xb8883a, 0xe8b85a)
    ruecken([(.35, .42), (.05, .92), (-.45, .82), (-.4, .4)], 0x9a7a3a, 0xe0b45a)
    ruecken([(-.75, .28), (-.95, .5), (-1.0, .24)], 0xd8803a)
    ruecken([(-.35, -.38), (-.65, -.72), (-.75, -.3)], 0xd8903a)
    brust(.26, -.14, .62, .55, 0xe0a04a, 0xf8d08a)
    auge(.24, .12, .92, .15)
    mund(1.27, -.1, .13)
    finish("fiForelle", 1, .35, False, .6)


def fi_karpfen():
    rumpf(profil(1.3, .72, form(.52, .22, .55), dy=lambda t: .06 * math.sin(t * 3)), farbe(0x7a5a1a, 0xe0a83a, 0xfbe6b0, .42, -.3), .6)
    schwanz(-1.15, .72, 0xc07a22, 0xf0b04a)
    ruecken([(.45, .62), (.2, 1.02), (-.4, .92), (-.85, .62), (-.85, .3)], 0xa06a1c, 0xe8a83a)
    ruecken([(-.45, -.48), (-.75, -.86), (-.85, -.32)], 0xd88a2a)
    brust(.38, -.24, .55, .66, 0xd8902a, 0xffc860)
    auge(.32, .16, .86, .17)
    mund(1.24, -.14, .16, 0xd86a5a, .06)
    for s in (-1, 1):
        for i in range(4):
            cyl(s * (.16 + i * .05), -.2 - i * .06, 1.16 - i * .02, .03, .026, .09, 0xc88a3a, 5, rot=(math.pi, 0, s * .6))
    finish("fiKarpfen", 1, .35, False, .6)


def fi_barsch():
    rumpf(profil(1.2, .74, form(.55, .18, .55)), farbe(0x3a7a32, 0x8fce54, 0xf6f2c0, .4, -.3, streif=(0x24521e, 7.5, .6)), .5)
    schwanz(-1.05, .62, 0xf0702a, 0xffb04a)
    z = [(.5, .6)] + [(.42 - i * .15, 1.12 - .06 * i if i % 2 == 0 else .86 - .04 * i) for i in range(8)] + [(-.72, .4)]
    ruecken(z, 0x4a9a3a, 0x9ae06a)
    ruecken([(-.3, -.54), (-.6, -.95), (-.78, -.36)], 0xf0702a, 0xffb04a)
    brust(.33, -.2, .5, .6, 0xf0702a, 0xffc060)
    auge(.27, .18, .78, .2, 0x2a2018, 0xffe58a)
    mund(1.13, -.12, .15)
    finish("fiBarsch", 1, .35, False, .6)


def fi_stiefel():
    br = lambda p, n: mix(lin(0x5a3a20), lin(0x9a6a3c), nz(p, 2.2, 4)) * (.75 + .3 * smooth(-1, 1, p.y))
    prof = [(.52, -.55), (.55, -.2), (.5, .25), (.52, .8), (.58, 1.05), (.5, 1.05), (.44, .8), (.42, .3), (0, .2)]
    lathe(0, 0, -.35, prof, br, 20)
    rb(0, -.72, .28, .98, .74, 1.7, .32, 3, br, lambda p: Vector((p.x, p.y - .1 * smooth(0, .9, p.z), p.z)))
    rb(0, -1.12, .28, 1.08, .2, 1.84, .09, 2, 0x2e2018)
    rb(0, -1.2, -.42, .98, .28, .5, .06, 1, 0x241812)
    torus(0, 1.02, -.35, .54, .09, 0x7a5230, a=22, b=6)
    for i in range(4):
        y = -.2 + i * .26
        cyl(-.26, y, .19 + (i == 0) * .05, .035, .035, .52, 0xe8dcc0, 5, rot=(0, 0, -math.pi / 2 + (.16 if i % 2 else -.16)))
        for s in (-1, 1):
            ico(.06, 1, M(s * .27, y, .15), 0xd8b060, "metal")
    # Loch mit Zeh-Flicken und Algen
    plate([(-.2, -.18), (.2, -.2), (.22, .16), (-.17, .2)], 0, .04, 0xc85a4a, "std", M(.2, -.42, .82, -.95), .01)
    for i in range(6):
        a = i * 1.1
        flosse([(0, 0), (.06, .4), (-.03, .75), (-.1, .35)], 0x2f8a4a, .02, M(math.cos(a) * .4, 1.0, -.35 + math.sin(a) * .4, .5 * math.sin(a), a, -.5 * math.cos(a)), "std", 0x6ad07a)
    finish("fiStiefel", 1, .45, False, .55)


def fi_krebs():
    r1, r2 = lin(0xb8301a), lin(0xff7a4a)
    rot = lambda p, n: mix(r1, r2, smooth(-.4, .9, n.y + .2 * nz(p, 3, 2)))
    ico(1, 3, M(0, .05, .35, 0, 0, 0, .46, .4, .72), rot, "gloss")
    for i in range(5):
        k = 1 - i * .13
        ico(1, 2, M(0, .02 - i * .03, -.35 - i * .24, 0, 0, 0, .42 * k, .32 * k, .2), rot, "gloss")
    for a in (-.8, -.4, 0, .4, .8):
        ico(1, 2, M(math.sin(a) * .3, -.14, -1.5 - math.cos(a) * .16, 0, a, 0, .13, .06, .26), rot, "gloss")
    for s in (-1, 1):
        cyl(s * .36, 0, .7, .1, .08, .55, 0xd84a28, 8, "gloss", rot=(1.1, 0, -s * .85))
        ico(1, 2, M(s * .82, .16, 1.12, 0, s * -.15, 0, .28, .2, .42), rot, "gloss")
        for k in (-1, 1):
            cyl(s * .82 + k * .13, .16, 1.3, .13, .02, .62, 0xe85a34, 8, "gloss", rot=(math.pi / 2, -k * .16, 0))
            ico(.12, 1, M(s * .82 + k * .13, .16, 1.32), 0xe85a34, "gloss")
        for i in range(4):
            cyl(s * .34, -.08, .5 - i * .26, .055, .02, .62, 0xc8401f, 6, "gloss", rot=(.25 - i * .25, 0, -s * 2.0))
        cyl(s * .16, .3, .85, .04, .04, .2, 0xd84a28, 6, "gloss", rot=(.4, 0, -s * .2))
        cyl(s * .1, .12, 1.0, .028, .008, 1.0, 0xff8a5a, 5, "gloss", rot=(1.0, 0, -s * .5))
    auge(.2, .52, .95, .12, 0x181010)
    finish("fiKrebs", 1, .45, False, .55)


def fi_hecht():
    f = lambda t: .2 + .8 * smooth(0, .35, t) if t < .55 else (1 - .72 * smooth(.55, .97, t)) * (1 if t < .97 else .5)
    rumpf(profil(1.6, .4, f, 19), farbe(0x2e5a30, 0x6aa85a, 0xf0eec0, .16, -.14, 0xd8e88a, 6, .62), .68)
    schwanz(-1.48, .55, 0xa0602a, 0xd89a4a)
    ruecken([(-.75, .3), (-.85, .75), (-1.25, .62), (-1.25, .2)], 0x9a5a28, 0xd89a4a)
    ruecken([(-.75, -.3), (-.95, -.68), (-1.25, -.2)], 0x9a5a28, 0xd89a4a)
    brust(.24, -.14, .5, .5, 0xb0702a, 0xe0a85a)
    auge(.2, .14, .98, .13, 0x181810, 0xffe070)
    for s in (-1, 1):
        for i in range(6):
            cyl(s * (.13 + .012 * i), -.04, 1.42 - i * .085, .022, .003, .08, 0xffffff, 4)
    rb(0, -.09, 1.25, .26, .05, .72, .02, 1, 0x5a2030)
    finish("fiHecht", 1, .35, False, .6)


def fi_sonnen():
    rumpf(profil(1.0, .92, form(.5, .22, .5)), lambda p, n: mix(lin(0xff8a1a), lin(0xffe45a), smooth(-.7, .7, p.y + .2 * math.sin(p.z * 9))) * (1 - .28 * (math.sin(math.atan2(p.y, p.z) * 12) > .55) * (math.hypot(p.y, p.z) > .5)), .42)
    for i in range(13):
        a = .75 + i / 12 * (TAU - 1.5)
        L = 1.35 if i % 2 == 0 else 1.18
        c, s = math.cos(a), math.sin(a)
        flosse([(c * .82 - s * .15, s * .8 + c * .15), (c * L, s * L * .97), (c * .82 + s * .15, s * .8 - c * .15)], 0xff7a1a, .05, None, "gloss", 0xffe060)
    brust(.34, -.1, .3, .55, 0xff7a1a, 0xffd84a)
    auge(.28, .2, .62, .2)
    mund(.95, -.08, .14)
    finish("fiSonnen", 1, .35, False, .6)


def fi_laterne():
    rumpf(profil(1.05, .82, lambda t: form(.62, .2, .42)(t)), lambda p, n: mix(lin(0x101a4a), lin(0x2f5ab8), smooth(-.5, .7, p.y) + .25 * nz(p, 3, 2)), .62)
    schwanz(-.95, .6, 0x2a4ab0, 0x5ae0ff)
    ruecken([(-.1, .68), (-.4, 1.05), (-.72, .4)], 0x2a4ab0, 0x5ae0ff)
    brust(.44, -.3, .25, .55, 0x2a4ab0, 0x5ae0ff)
    prev = None
    for i in range(8):
        t = i / 7
        ico(.05 - .02 * t, 1, M(0, .72 + .62 * math.sin(t * 2.2), .35 + t * 1.05), 0x4a6ad0)
    ico(.2, 3, M(0, 1.2, 1.46), 0xb8fbff, "glow")
    torus(0, 1.2, 1.46, .27, .025, 0x5ae8ff, "glow", a=22, b=5)
    auge(.42, .28, .62, .2, 0x0a1030, 0xc8f8ff)
    # großes Maul mit Zähnen
    rb(0, -.24, .86, .74, .12, .2, .05, 1, 0x4a0a2a)
    for i in range(7):
        x = -.33 + i * .11
        cyl(x, -.32, .98 - abs(x) * .3, .04, .004, .17, 0xf4fbff, 5)
    for i in range(6):
        for s in (-1, 1):
            ico(.045, 1, M(s * .45 * (1 - i * .1), -.2 + .02 * i, .3 - i * .2), 0x6af0ff, "glow")
    finish("fiLaterne", 1, .35, False, .6)


def fi_kugel():
    a, b = lin(0xf0b83a), lin(0xfffbe8)
    ico(.92, 4, M(0, 0, 0, 0, 0, 0, 1, .95, 1.02), lambda p, n: mix(mix(b, a, smooth(-.35, .0, p.y)), lin(0xa8661a), smooth(.6, .68, nz(p, 3.4, 3)) * (p.y > .05)), "gloss")
    for i in range(46):
        y = 1 - (i + .5) / 46 * 2
        w = i * 2.39996
        r = math.sqrt(1 - y * y)
        n = Vector((math.cos(w) * r, y, math.sin(w) * r))
        if n.z > .72 or (abs(n.x) > .5 and n.z > .35 and n.y > 0):
            continue
        q = n.to_track_quat("Y", "Z").to_euler()
        cyl(n.x * .88, n.y * .84, n.z * .9, .07, .004, .3, 0xffe9a8, 5, rot=tuple(q))
    schwanz(-.85, .5, 0xe89a2a, 0xffd86a)
    ruecken([(-.25, .82), (-.5, 1.2), (-.7, .62)], 0xe89a2a, 0xffd86a)
    brust(.86, -.05, .15, .5, 0xe89a2a, 0xffd86a, 1.0)
    auge(.5, .32, .66, .24)
    torus(0, -.08, .93, .12, .06, 0xff8a7a, "gloss", rot=(math.pi / 2, 0, 0), a=16, b=6)
    finish("fiKugel", 1, .4, False, .6)


def fi_tintling():
    a, b = lin(0x7a2aa0), lin(0xf08aff)
    haut = lambda p, n: mix(a, b, smooth(-.6, 1.4, p.z * -.5 + n.y * .6) + .15 * nz(p, 4, 2))
    lathe(0, 0, 0, [(0, 1.5), (.18, 1.38), (.42, .9), (.52, .4), (.46, -.05), (.3, -.25), (0, -.3)], haut, 20, "gloss", 180)
    B.parts[-1]["bm"].transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    for s in (-1, 1):
        flosse([(-.75, 0), (-1.05, .62), (-1.5, .4), (-1.45, 0)], 0x8a3ab8, .05, Matrix.Rotation(-s * math.pi / 2, 4, "Z"), "gloss", 0xff9aff)
    for i in range(8):
        w = i / 8 * TAU + .2
        n = 9
        for j in range(n):
            t = j / (n - 1)
            r = .2 + .3 * t + .12 * math.sin(t * 5 + i)
            ico(.115 * (1 - .75 * t), 1, M(math.cos(w) * r, math.sin(w) * r - .1 * t, .25 + t * 1.15, 0, 0, 0, 1, 1, 1.5), haut, "gloss")
    auge(.42, .1, .12, .2, 0x1a0a2a, 0xfff2b0, .3)
    for i in range(9):
        ico(.05, 1, M(.42 * math.sin(i * 2.4), .36 + .06 * math.sin(i), -.3 - .1 * i), 0xffc8ff, "glow")
    finish("fiTintling", 1, .4, False, .6)


def fi_regen():
    cols = [lin(c) for c in (0xff4a6a, 0xff9a2a, 0xffe23a, 0x4ad86a, 0x3ab0ff, 0x9a5aff)]

    def c(p, n):
        t = (p.y + .5) / 1.0 * 5 + .5 * math.sin(p.z * 2.2)
        t = max(0, min(4.999, 5 - t))
        i = int(t)
        return mix(cols[i], cols[i + 1], smooth(.3, .7, t - i)) * (.95 + .1 * (math.sin(p.z * 26) * math.sin(p.y * 26) > .2))
    rumpf(profil(1.35, .56, form(.52, .2, .58)), c, .55)
    schwanz(-1.2, .78, 0xff5aa0, 0xffe86a)
    ruecken([(.45, .46), (.15, 1.05), (-.5, .85), (-.6, .36)], 0x7a5aff, 0x6af0ff)
    ruecken([(-.3, -.42), (-.6, -.85), (-.75, -.32)], 0x4ad86a, 0xffe86a)
    brust(.3, -.16, .6, .66, 0xff7a3a, 0xffe86a)
    auge(.26, .15, .9, .18)
    mund(1.28, -.1, .14)
    finish("fiRegen", 1, .35, False, .65)


def fi_blitzaal():
    n = 26
    prev = None
    bm = bmesh.new()
    rings = []
    seg = 12
    pos = lambda t: Vector((.42 * math.sin(t * 7.5), .1 * math.sin(t * 5), -1.75 + 3.3 * t))
    for i in range(n):
        t = i / (n - 1)
        p = pos(t)
        d = (pos(t + .01) - pos(t - .01)).normalized()
        q = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        r = .06 + .24 * smooth(0, .3, t) if t < .9 else .3 * (1 - ((t - .9) / .1) ** 2 * .75)
        rings.append([bm.verts.new(p + q @ Vector((math.cos(a / seg * TAU) * r * .85, math.sin(a / seg * TAU) * r, 0))) for a in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    add(bm, lambda p, n: mix(lin(0x1a2a5a), lin(0x3a6ad0), smooth(-.2, .25, p.y)) if n.y > -.35 else lin(0xffe25a), "gloss", 180, .5)
    # Zick-Zack-Kamm
    for i in range(12):
        t = .1 + i * .062
        p = pos(t)
        flosse([(.14, .2), (.02, .55 + .1 * (i % 2)), (-.14, .2)], 0xffd21a, .035, Matrix.Translation(p), "glow", 0xfff6a0)
    e = pos(.94)
    for s in (-1, 1):
        ico(.12, 2, M(e.x + s * .2, e.y + .1, e.z), 0xfff27a, "glow")
        ico(.075, 1, M(e.x + s * .27, e.y + .11, e.z + .06), 0x101030, "gloss")
    for (z, y, x, r) in ((-.9, .75, .5, .3), (.3, .85, -.55, .36), (1.1, .7, .55, .28), (-.2, -.6, .5, .26)):
        k = [(-.1, .5), (.3, .5), (.05, .1), (.3, .1), (-.2, -.6), (0, -.05), (-.25, -.05)]
        plate([(a * r * 1.6, b * r * 1.6) for a, b in k], -.03, .03, 0xfff27a, "glow", M(x, y, z, 0, 1.2, 0), .01)
    finish("fiBlitzaal", 1, .3, False, .65)


def fi_eisfisch():
    a, b = lin(0x5ac8f0), lin(0xf2ffff)
    rnd = random.Random(3)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    for v in bm.verts:
        c = v.co
        k = 1 - .5 * smooth(.0, -1, c.z)
        v.co = Vector((c.x * .42 * k, c.y * .66 * k, c.z * 1.25)) * rnd.uniform(.93, 1.07)
    add(bm, lambda p, n: mix(a, b, smooth(-.5, .8, n.y * .6 + n.z * .3 + .4 * nz(p, 2, 2))), "gloss", 4, .4)
    for y, z, h, r, rx in ((.5, .3, .7, .14, -.35), (.52, 0, .85, .15, -.6), (.45, -.35, .7, .13, -.85), (.32, -.65, .5, .1, -1.0)):
        cyl(0, y, z, r, .01, h, lambda p, n: mix(a, b, smooth(.5, 1.2, p.y)), 5, "gloss", rot=(rx, 0, 0), deg=5)
    for s in (-1, 1):
        cyl(0, s * .1, -1.1, .18, .01, .85, 0xb8f0ff, 5, "gloss", rot=(-math.pi / 2 - s * .6, 0, 0), deg=5)
        cyl(s * .32, -.15, .35, .13, .01, .7, 0xb8f0ff, 5, "gloss", rot=(-1.5, 0, s * .8), deg=5)
    cyl(0, 0, -1.1, .14, .01, .6, 0xe8fdff, 5, "gloss", rot=(-math.pi / 2, 0, 0), deg=5)
    auge(.3, .16, .72, .17, 0x1a4a8a)
    mund(1.17, -.1, .13, 0x3a7ab0)
    finish("fiEis", 1, .3, False, .7)


def fi_nebel():
    a, b = lin(0x5a6480), lin(0xc4ccdc)
    bm = bmesh.new()
    N = 22
    top, bot = [], []
    out = [(0, 1.25), (.35, 1.12), (.8, .62), (1.55, -.1), (1.0, -.35), (.55, -.75), (.12, -1.0)]
    out = out + [(-x, z) for x, z in out[-1:0:-1]]
    rr = []
    for k, h in ((1, 0), (.72, .1), (.42, .22), (.15, .3)):
        rr.append([(x * k, z * k + .05 * (1 - k), h) for x, z in out])
    for sgn, l in ((1, top), (-1, bot)):
        for r in rr:
            l.append([bm.verts.new((x, (h + .03) * sgn * (1 if sgn > 0 else .5) + .22 * (abs(x) / 1.55) ** 2, z)) for x, z, h in r])
    n = len(out)
    for l in (top, bot):
        for A, C in zip(l, l[1:]):
            for i in range(n):
                bm.faces.new((A[i], A[(i + 1) % n], C[(i + 1) % n], C[i]))
        bm.faces.new(l[-1])
    for i in range(n):
        bm.faces.new((top[0][i], top[0][(i + 1) % n], bot[0][(i + 1) % n], bot[0][i]))
    add(bm, lambda p, nn: mix(mix(a, b, smooth(.55, .62, nz(p, 3, 4))), EINS * .85, smooth(-.2, -.5, nn.y)), "gloss", 60, .5)
    for i in range(12):
        t = i / 11
        ico(.09 * (1 - .8 * t), 1, M(.18 * math.sin(t * 5), .05, -1.0 - t * 1.15, 0, 0, 0, 1, 1, 1.6), 0x7a84a0, "gloss")
    auge(.26, .34, .72, .14, 0x101828, 0xf0f8ff, .6)
    for i in range(8):
        w = i / 8 * TAU
        ico(.26, 2, M(math.cos(w) * 1.05, -.3, -.1 + math.sin(w) * .9, 0, 0, 0, 1.2, .5, 1), 0xe8eef8)
    finish("fiNebel", 1, .4, False, .65)


def fi_bluete():
    rumpf(profil(1.25, .6, form(.52, .2, .55)), farbe(0xff7ab0, 0xffd2e2, 0xffffff, .3, -.2, 0xff4a8a, 2.4, .58), .58)
    schwanz(-1.1, .95, 0xff8ac0, 0xffffff, .3)
    ruecken([(.45, .5), (.15, 1.0), (-.45, .95), (-.7, .36)], 0xff8ac0, 0xffffff)
    brust(.32, -.18, .55, .8, 0xffa0cc, 0xffffff)
    auge(.28, .15, .84, .18)
    mund(1.18, -.12, .13, 0xe0507a)

    def bl(x, y, z, r, rx, ry):
        m = M(x, y, z, rx, ry, 0)
        for i in range(5):
            w = i / 5 * TAU
            ico(1, 1, m @ M(math.cos(w) * r * .6, 0, math.sin(w) * r * .6, 0, -w, 0, r * .52, r * .16, r * .36), 0xffe0ee, "gloss")
        ico(r * .28, 1, m @ M(0, r * .1, 0), 0xffd23a, "gloss")
    bl(0, .62, .62, .3, .35, 0)
    bl(.3, .3, -.1, .17, 0, 0)
    bl(-.33, .1, .05, .17, 0, 0)
    bl(.2, .24, -.75, .13, 0, 0)
    for x, y, z in ((.7, .8, .3), (-.75, .5, -.5), (.6, -.5, -.8), (-.6, -.55, .7)):
        ico(1, 1, M(x, y, z, .6, x * 3, .4, .12, .03, .08), 0xffb0d0, "gloss")
    finish("fiBluete", 1, .35, False, .65)


def fi_gold():
    g = lambda p, n: mix(lin(0xc07810), lin(0xffe680), smooth(-.6, .8, n.y * .7 + p.y * .4 + .2 * n.z))
    rumpf(profil(1.25, .74, form(.54, .2, .5), 9), g, .6, "metal", 8, 6)
    schwanz(-1.05, .75, 0xe89a18, 0xffe27a)
    B.parts[-1]["mat"] = "metal"
    z = [(.5, .6)] + [(.42 - i * .15, 1.15 - .05 * i if i % 2 == 0 else .88 - .04 * i) for i in range(8)] + [(-.72, .4)]
    ruecken(z, 0xe89a18, 0xffe27a)
    B.parts[-1]["mat"] = "metal"
    brust(.4, -.2, .5, .6, 0xf0a820, 0xfff0a0)
    # Barren-Prägung und Krone
    for s in (-1, 1):
        plate([(-.34, -.2), (.34, -.2), (.26, .2), (-.26, .2)], 0, .07, 0xffd23a, "metal", M(s * .42, .02, -.05, 0, s * math.pi / 2, 0), .02)
        plate([(math.sin(i * TAU / 10) * (.13 if i % 2 == 0 else .055), math.cos(i * TAU / 10) * (.13 if i % 2 == 0 else .055)) for i in range(10)], .05, .1, 0xfff6c0, "glow", M(s * .43, .02, -.05, 0, s * math.pi / 2, 0), 0)
    auge(.32, .2, .76, .18)
    kr = [(-.26, 0), (.26, 0), (.32, .34), (.14, .18), (0, .42), (-.14, .18), (-.32, .34)]
    lathe(0, .72, .55, [(.24, 0), (.26, .1), (.24, .1)], 0xffd23a, 14, "metal")
    for i in range(6):
        w = i / 6 * TAU
        cyl(math.cos(w) * .23, .8, .55 + math.sin(w) * .23, .07, .01, .26, 0xffd23a, 5, "metal")
        ico(.045, 1, M(math.cos(w) * .23, 1.08, .55 + math.sin(w) * .23), [0xff4a5a, 0x4ac8ff][i % 2], "gloss")
    mund(1.15, -.12, .14, 0x8a4a10)
    finish("fiGold", 1, .35, False, .65)


def fi_kristall():
    a, b, c = lin(0x4a2ab8), lin(0xa88aff), lin(0xe8dcff)
    rumpf(profil(1.45, .6, lambda t: .14 + .86 * smooth(0, .75, t) if t < .8 else max(.05, 1 - ((t - .8) / .2) ** 2 * .75), 11), lambda p, n: mix(mix(a, b, smooth(-.5, .5, n.y + .4 * nz(p, 2, 3))), c, smooth(.6, 1, n.y) * .6), .85, "gloss", 9, 6)
    schwanz(-1.3, .55, 0x6a4ae0, 0xd8c8ff)
    rnd = random.Random(2)
    for i in range(9):
        z = .75 - i * .22
        h = .95 - abs(i - 3) * .1
        r = .15 - .006 * i
        k = [0xc8a8ff, 0x7ae8ff, 0xff9af0][i % 3]
        cyl(rnd.uniform(-.14, .14), .42 - .05 * max(0, i - 3), z, r * .8, r, h * .6, k, 6, "gloss", rot=(-.35, 0, rnd.uniform(-.3, .3)), deg=5)
        m = M(B.parts[-1]["bm"].verts[:][0].co.x * 0, 0, 0)
        cyl(rnd.uniform(-.2, .2), .4, z - .1, r * .8, .01, h * .8, 0xf0e6ff, 6, "glow", rot=(-.5, 0, rnd.uniform(-.4, .4)), deg=5)
    for s in (-1, 1):
        for j in range(2):
            for i in range(9):
                t = i / 8
                ico(.05 * (1 - .6 * t), 1, M(s * (.3 + .55 * t), -.1 - .12 * j + .25 * math.sin(t * 3) * (1 - j * 1.6), 1.22 - .2 * t + .1 * j), 0xd8c8ff, "gloss")
    brust(.5, -.22, .6, .62, 0x7a5aff, 0xe8dcff)
    auge(.44, .22, .92, .17, 0x1a0a4a, 0xc8ffff)
    rb(0, -.2, 1.32, .62, .05, .16, .02, 1, 0x2a1060)
    finish("fiKristall", 1, .3, False, .7)


def fi_hai():
    rumpf(profil(1.65, .62, lambda t: .13 + .87 * smooth(0, .55, t) if t < .6 else max(.03, 1 - ((t - .6) / .4) ** 2.2 * .92), 19, lambda t: .12 * smooth(.6, 1, t)), farbe(0x3a5a7a, 0x5f86a8, 0xf4f8fc, .3, -.02), .72)
    flosse([(-1.45, .02), (-1.75, .62), (-2.15, 1.05), (-1.95, .35), (-1.88, 0), (-2.05, -.5), (-1.72, -.22)], 0x4a6c8c, .06, None, "gloss")
    ruecken([(.35, .52), (-.05, 1.25), (-.32, 1.28), (-.25, .5)], 0x4a6c8c)
    for s in (-1, 1):
        flosse([(.25, 0), (-.35, .95), (-.6, .95), (-.28, 0)], 0x4a6c8c, .05, M(s * .36, -.2, .4) @ Matrix.Rotation(-s * 1.95, 4, "Z"), "gloss")
        for i in range(3):
            rb(s * (.41 - i * .012), .02, .58 - i * .13, .05, .34, .035, .01, 1, 0x24384c, rot=(.2, 0, 0))
    auge(.33, .26, 1.0, .12, 0x0a0a10)
    # Grinsen
    for i in range(11):
        a = (i - 5) / 5
        x = a * .32
        z = 1.42 - a * a * .5
        y = -.14 + a * a * .12
        cyl(x, y + .02, z, .06, .004, .13, 0xffffff, 4, rot=(math.pi, 0, 0))
        ico(.06, 1, M(x, y + .04, z - .03), 0x6a1a2a)
    # Grubenhelm mit Lampe
    lathe(0, .5, .72, [(.42, 0), (.4, .05), (.31, .07), (.28, .22), (.16, .32), (0, .36)], 0xffc21a, 18, "gloss", 50)
    cyl(0, .66, 1.0, .1, .12, .14, 0x5a5a60, 10, "metal", rot=(math.pi / 2, 0, 0))
    ico(.09, 2, M(0, .66, 1.14), 0xfff6c0, "glow")
    finish("fiHai", 1, .35, False, .6)


def fi_mond():
    a, b = lin(0x3a4ab0), lin(0x8a9cf0)
    rumpf(profil(1.35, .82, lambda t: .14 + .86 * smooth(0, .6, t) if t < .62 else (1 - ((t - .62) / .38) ** 2.6 * .9) if t < 1 else 0, 17), lambda p, n: mix(lin(0xf6f8ff) * (1 - .12 * (math.sin(p.x * 22) > .5) * (p.z > -.2)), mix(b, a, smooth(-.1, .8, p.y)), smooth(-.28, -.16, p.y + .1 * p.z)), .86)
    for s in (-1, 1):
        flosse([(0, 0), (-.2, .5), (-.62, .72), (-.6, .3), (-.3, 0)], 0x4a5ac0, .06, M(0, .08, -1.2, .35, 0, 0) @ Matrix.Rotation(-s * 1.35, 4, "Z"), "gloss", 0x9aaaff)
        flosse([(.15, 0), (-.15, .6), (-.45, .72), (-.25, 0)], 0x4a5ac0, .05, M(s * .6, -.3, .35) @ Matrix.Rotation(-s * 2.0, 4, "Z"), "gloss", 0x9aaaff)
    auge(.6, .08, .82, .15, 0x101030)
    mund(1.24, -.2, .36, 0x2a3480, .03)
    # Mondsichel auf der Stirn, Sterne
    mo = [(math.cos(w) * .24, math.sin(w) * .24) for w in [i / 14 * 4.2 + .95 for i in range(15)]]
    mo += [(.09 + math.cos(w) * .19, math.sin(w) * .19) for w in [i / 14 * 3.9 + 1.1 for i in range(14, -1, -1)]]
    plate(mo, -.03, .05, 0xfff2a8, "glow", M(0, .66, .9, -.75, 0, 0), 0)
    for i in range(12):
        w = i * 2.4
        z = .5 - i * .13
        r = .82 * (1 if z > -.2 else 1 + (z + .2) * .6)
        x = math.cos(w) * .5
        y = math.sqrt(max(0, 1 - (x / .72) ** 2)) * r * .98
        ico(.045 if i % 3 else .07, 1, M(x, y, z), 0xfff8d0, "glow")
    for i in range(5):
        for s in (-1, 0, 1):
            t = i / 4
            ico(.05 + .02 * t, 1, M(s * .32 * t * t, .85 + .6 * t - .25 * t * t * abs(s), -.05), 0xbfe8ff, "glow")
    finish("fiMond", 1, .35, False, .65)


ALL = (fi_forelle, fi_karpfen, fi_barsch, fi_stiefel, fi_krebs, fi_hecht, fi_sonnen, fi_laterne, fi_kugel, fi_tintling, fi_regen, fi_blitzaal, fi_eisfisch, fi_nebel, fi_bluete, fi_gold, fi_kristall, fi_hai, fi_mond)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        import json, os
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_fische.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("fische")
