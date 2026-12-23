"""
Deko für die eigene Basis: Hof, Dach und Tor (Mitte unten bei 0/0/0, Blick nach +z).
Aufruf:  cd tools && python blender_haus.py [Name …]  -> docs/js/assets_haus.js
"""
import math, random, sys
import bpy
from mathutils import Matrix, Vector
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack, wood_col, blob

PI = math.pi
TAU = 2 * PI
GOLD, GOLD2, DUNKEL = 0xffc83a, 0xe08a12, 0x2a2430


def stern(r, q=.45, n=5, d=PI / 2):
    return [(math.cos(i * PI / n + d) * r * (1 if i % 2 == 0 else q), math.sin(i * PI / n + d) * r * (1 if i % 2 == 0 else q)) for i in range(2 * n)]


def kreis(r, n=24, x=0, y=0):
    return [(x + math.cos(i / n * TAU) * r, y + math.sin(i / n * TAU) * r) for i in range(n)]


def herz(r):
    p = []
    for i in range(28):
        t = i / 28 * TAU
        p.append((r * math.sin(t) ** 3, r * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    return p


def stab(a, b, r, col, mat="std", seg=8, r1=None):
    """Zylinder von a nach b"""
    a, b = Vector(a), Vector(b)
    d = b - a
    n = len(B.parts)
    cyl(0, 0, 0, r, r if r1 is None else r1, d.length, col, seg, mat)
    m = Matrix.Translation(a) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
    for p in B.parts[n:]:
        p["bm"].transform(m)


def bewege(n, m):
    for p in B.parts[n:]:
        p["bm"].transform(m)


def auge(x, y, z, r, rot=0):
    ico(r, 2, M(x, y, z, 0, rot, 0, 1, 1, .5), 0xffffff, "gloss")
    ico(r * .55, 2, M(x + math.sin(rot) * r * .4, y, z + r * .38, 0, rot, 0, 1, 1, .4), 0x18121e, "gloss")


# ---------------------------------------------------------------- Hof
def topf():
    lathe(0, 0, 0, [(0, 0), (.95, 0), (1.25, 1.3), (1.45, 1.3), (1.45, 1.75), (1.2, 1.75), (1.1, 1.5), (0, 1.5)], lambda p, n: mix(lin(0xb8562c), lin(0xe88a52), .4 + .6 * nz(p, 1.5)), 22)
    torus(0, .75, 0, 1.12, .07, 0xffe0b0, a=22, b=6)
    rnd = random.Random(3)
    for i in range(16):
        a, r = i * 2.4, .25 + (i % 4) * .24
        blob(math.cos(a) * r, 1.75 + rnd.uniform(0, .35), math.sin(a) * r, .42, .8, lambda p, n: mix(lin(0x2f7a28), lin(0x7cc24a), smooth(1.4, 2.4, p.y)), 1)
    cols = [0xff4f7a, 0xffd23a, 0xffffff, 0xff8a2a, 0xb06aff]
    for i in range(11):
        a, r = i * 2.4 + .6, .2 + (i % 3) * .42
        x, z, h = math.cos(a) * r, math.sin(a) * r, 2.35 + rnd.uniform(.1, .9) - r * .35
        stab((x * .6, 1.7, z * .6), (x, h, z), .045, 0x4c9430, seg=5)
        n = len(B.parts)
        for k in range(6):
            b = k / 6 * TAU
            ico(.15, 1, M(math.cos(b) * .2, 0, math.sin(b) * .2, 0, 0, 0, 1, .45, 1), cols[i % 5], ao=.4)
        ico(.12, 1, M(0, .07, 0), 0xffc21a if i % 5 != 1 else 0x8a4a1a, ao=.4)
        bewege(n, M(x, h, z, .5 * math.sin(a), 0, -.5 * math.cos(a)))
    finish("hsTopf", .8, .5)


def fass():
    lathe(0, 0, 0, [(0, 0), (.95, 0), (1.15, .7), (1.2, 1.3), (1.15, 1.9), (.98, 2.6), (.84, 2.6), (.84, 2.3), (0, 2.3)], lambda p, n: lin(0x9a6232) * (.72 + .4 * nz(Vector((math.atan2(p.x, p.z) * 5, p.y * .4, 0)), 1.5)), 24)
    for y, r in ((.38, 1.09), (1.3, 1.23), (2.2, 1.1)):
        torus(0, y, 0, r, .09, 0x6a7080, "metal", a=24, b=6)
    rnd = random.Random(4)
    for i in range(12):
        a, r = i * 2.4, .16 + (i % 4) * .2
        y = 2.55 + (.8 - r) * .5
        ico(.29, 2, M(math.cos(a) * r, y, math.sin(a) * r), (0xe03a2a, 0xf05a3a, 0xc8d23a)[i % 3], "gloss")
        cyl(math.cos(a) * r, y + .24, math.sin(a) * r, .03, .02, .16, 0x5a3a1a, 5)
    finish("hsFass", .8, .5)


def kugelbaum():
    cube(-.95, 0, -.95, .95, 1.5, .95, wood_col(0x9a6a3a, 1), .1)
    for y in (.16, 1.18):
        cube(-1.03, y, -1.03, 1.03, y + .22, 1.03, 0x5a3a20, .05)
    cyl(0, 1.3, 0, .16, .13, 3.6, 0x7a4e2a, 8)
    gr = lambda p, n: mix(lin(0x2c7a2a), lin(0x86cc50), .45 * nz(p, 2.4) + .5 * max(0, n.y))
    for y, r in ((2.6, 1.02), (4.15, .78), (5.3, .5)):
        ico(r, 3, M(0, y, 0), gr, fn=lambda c, r=r: setattr(c, "xyz", c * (1 + .06 * math.sin(c.x * 11 / r) * math.sin(c.y * 9 / r + 1) * math.sin(c.z * 10 / r))))
    for i in range(18):
        a, k = i * 2.4, (2.6, 4.15)[i % 2]
        r = (1.02, .78)[i % 2]
        h = -.7 + 1.4 * ((i * 7) % 18) / 18
        s = math.sqrt(max(0, 1 - h * h))
        ico(.09, 1, M(math.cos(a) * s * r, k + h * r, math.sin(a) * s * r), (0xff5a7a, 0xffffff)[i // 2 % 2], ao=.3)
    finish("hsKugel", .8, .5)


def laternenpfahl():
    lathe(0, 0, 0, [(0, 0), (.75, 0), (.75, .3), (.45, .5), (.28, .9), (.2, 1.2), (.17, 4.6), (.3, 4.75), (0, 5.2)], 0x353044, 16, "metal")
    for s in (-1, 1):
        torus(s * .62, 4.35, 0, .62, .07, 0x353044, "metal", rot=(PI / 2, 0, 0), a=24, b=6, a0=0 if s < 0 else .0, a1=.5)
        x = s * 1.24
        cyl(x, 4.05, 0, .06, .06, .32, 0x353044, 6, "metal")
        cyl(x, 3.85, 0, .46, .12, .3, 0x353044, 8, "metal")
        cyl(x, 2.98, 0, .3, .4, .87, 0xffd27a, 8, "glow")
        cyl(x, 2.84, 0, .26, .36, .14, 0x353044, 8, "metal")
        for i in range(4):
            a = PI / 4 + i * PI / 2
            stab((x + math.cos(a) * .32, 2.95, math.sin(a) * .32), (x + math.cos(a) * .42, 3.88, math.sin(a) * .42), .035, 0x353044, "metal", 5)
    finish("hsLaterne", .8, .5)


def briefkasten():
    stab((0, 0, 0), (0, 2.5, 0), .16, wood_col(0x8a5a30, 2), seg=8)
    n = len(B.parts)
    cube(-.75, 0, -1.05, .75, .75, 1.05, 0x2a8cff, .06, "gloss")
    cyl(0, 0, -1.05, .75, .75, 2.1, 0x3a9cff, 20, "gloss", rot=(PI / 2, 0, 0))
    bewege(n + 1, M(0, .75, 0))
    plate([(math.cos(i / 14 * PI) * .68, .72 + math.sin(i / 14 * PI) * .68) for i in range(15)] + [(-.68, .08), (.68, .08)], 1.03, 1.12, 0xffffff, "gloss", None, .03)
    cube(-.2, .98, 1.1, .2, 1.1, 1.22, 0x9aa4b4, .03, "metal")
    plate(herz(.34), 1.1, 1.17, 0xff4a6a, "gloss", M(0, .55, 0))
    cube(.76, .5, -.2, .86, 1.55, -.02, 0xff3a3a, .03, "gloss")
    cube(.76, 1.2, -.2, .86, 1.6, .5, 0xff3a3a, .03, "gloss")
    bewege(n, M(0, 2.4, 0))
    # Brief schaut heraus
    cube(-.42, 3.75, -.35, .42, 4.28, -.29, 0xfffbe8, .02, rot=(0, 0, .1))
    for i in range(7):
        a = i / 7 * TAU
        blob(math.cos(a) * .42, .18, math.sin(a) * .42, .28, .7, 0x5aa83a, 1)
        ico(.11, 1, M(math.cos(a + .4) * .55, .42, math.sin(a + .4) * .55), (0xffd23a, 0xff7aa8)[i % 2], ao=.3)
    finish("hsPost", .8, .5)


def kaktus():
    lathe(0, 0, 0, [(0, 0), (.95, 0), (1.15, 1.1), (1.3, 1.1), (1.3, 1.45), (0, 1.45)], 0xe0733a, 20)
    zig = [(-1 + i * .25, .35 if i % 2 else .75) for i in range(9)]
    for i in range(20):
        a = i / 20 * TAU
        ico(.11, 1, M(math.cos(a) * 1.06, .62 + (.14 if i % 2 else -.1), math.sin(a) * 1.06), (0xffffff, 0x2ab8c8)[i % 2], ao=.3)
    cyl(0, 1.4, 0, 1.1, 1.1, .08, 0xe8cf96, 18)
    gr = lambda p, n: mix(lin(0x2f8a3e), lin(0x7ed06a), .5 + .5 * math.sin(math.atan2(p.z, p.x) * 12))

    def arm(x, y, z, r, h):
        prof = [(r * math.cos(t), h + r * math.sin(t)) for t in [k * PI / 2 / 5 for k in range(6)]]
        lathe(x, y, z, [(r * .92, 0), (r, h * .5)] + prof[:-1] + [(0, h + r)], gr, 24, deg=80)
    arm(0, 1.4, 0, .62, 2.6)
    for s, y, h in ((-1, 2.3, 1.0), (1, 2.9, .8)):
        stab((s * .4, y, 0), (s * 1.15, y, 0), .3, 0x4aa850, seg=12)
        ico(.3, 2, M(s * 1.15, y, 0), 0x4aa850)
        arm(s * 1.15, y, 0, .3, h)
    auge(-.24, 3.75, .55, .17)
    auge(.24, 3.75, .55, .17)
    torus(0, 3.4, .5, .2, .035, 0x18321e, rot=(PI / 2 - .1, 0, 0), a=16, b=5, a0=.55, a1=.95)
    # Sombrero
    n = len(B.parts)
    lathe(0, 0, 0, [(0, .0), (1.25, .0), (1.5, .28), (1.42, .34), (1.1, .12), (.62, .12), (.5, .75), (.25, 1.0), (0, 1.03)], 0xf2c25a, 24)
    torus(0, .22, 0, .62, .08, 0xe03a3a, a=24, b=6)
    for i in range(16):
        a = i / 16 * TAU
        ico(.08, 1, M(math.cos(a) * 1.46, .33, math.sin(a) * 1.46), (0xe03a3a, 0x2ec27a, 0xffffff)[i % 3], ao=.3)
    bewege(n, M(0, 4.42, 0, .1, 0, .14))
    finish("hsKaktus", .8, .5)


def grill():
    for i in range(3):
        a = i / 3 * TAU + PI / 2
        stab((math.cos(a) * 1.05, 0, math.sin(a) * 1.05), (math.cos(a) * .45, 1.7, math.sin(a) * .45), .08, 0x8a8f9c, "metal", 6)
    lathe(0, 1.6, 0, [(0, 0), (.6, .1), (1.05, .5), (1.2, .95), (1.25, .95), (1.25, 1.05), (1.1, 1.05), (1.0, .8), (0, .75)], 0xd8332c, 24, "gloss")
    cyl(0, 2.36, 0, .98, .98, .1, lambda p, n: mix(lin(0x3a1408), lin(0xff7a1a), nz(p, 4)), 20, "glow")
    for i in range(9):
        x = -.96 + i * .24
        w = math.sqrt(max(.04, 1.1 - x * x))
        stab((x, 2.68, -w), (x, 2.68, w), .03, 0xaab0bc, "metal", 5)
    for i, (x, z, r) in enumerate(((-.5, -.25, .4), (0, .1, .1), (.42, -.2, -.3), (.2, .6, 1.2))):
        n = len(B.parts)
        stab((-.36, 0, 0), (.36, 0, 0), .14, 0xb8502a, "gloss", 10)
        for s in (-1, 1):
            ico(.14, 1, M(s * .36, 0, 0), 0xb8502a, "gloss")
        for k in (-.18, .02, .22):
            cube(k - .03, .1, -.09, k + .03, .16, .09, 0x4a1a0a, 0)
        bewege(n, M(x, 2.84, z, 0, r, 0))
    cyl(-.5, 2.72, .45, .3, .28, .16, 0x7a3a1c, 14)
    cyl(-.5, 2.88, .45, .3, .1, .05, 0xffcf4a, 4)
    # Deckel lehnt daneben, Ketchup und Senf auf dem Brett
    cube(1.15, 2.42, -.5, 2.0, 2.56, .5, wood_col(0xa8723c, 1), .04)
    for z, c in ((-.2, 0xe0301e), (.2, 0xffc81a)):
        lathe(1.6, 2.56, z, [(0, 0), (.15, 0), (.16, .4), (.06, .52), (.03, .72), (0, .72)], c, 12, "gloss")
    lathe(-1.35, .62, -.35, [(0, .62), (.5, .55), (1.0, .28), (1.2, 0), (1.12, 0), (0, .4)], 0xd8332c, 24, "gloss")
    bewege(len(B.parts) - 1, M(0, 0, 0))
    finish("hsGrill", .8, .5)


def liege():
    # Sonnenschirm mit Streifen
    stab((-1.0, 0, -.9), (-1.0, 5.2, -.9), .09, 0xf4f0e6, seg=8)
    n = len(B.parts)
    for i in range(12):
        a0, a1 = i / 12 * TAU, (i + 1) / 12 * TAU
        pts = [(0, 0), (.95, -.24), (1.8, -.72), (2.15, -1.15)]
        import bmesh
        bm = bmesh.new()
        rows = []
        for r, y in pts:
            rows.append([bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)) for a in ((a0,) if r == 0 else (a0, (a0 + a1) / 2, a1))])
        for k in range(1, len(rows)):
            u, v = rows[k - 1], rows[k]
            if len(u) == 1:
                bm.faces.new((u[0], v[0], v[1])); bm.faces.new((u[0], v[1], v[2]))
            else:
                bm.faces.new((u[0], v[0], v[1], u[1])); bm.faces.new((u[1], v[1], v[2], u[2]))
        g = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.06)
        B.add(bm, (0xff5a5a, 0xffffff)[i % 2], "std", 20)
    ico(.14, 2, M(0, .05, 0), GOLD, "metal")
    bewege(n, M(-1.0, 5.2, -.9, .12, 0, -.1))
    # Liegestuhl
    n = len(B.parts)
    wd = wood_col(0xc08a50, 1)
    for s in (-1, 1):
        cube(s * .78 - .07, .62, -1.1, s * .78 + .07, .78, 1.75, wd, .03)
        stab((s * .78, 0, 1.45), (s * .78, .7, 1.45), .07, wd, seg=6)
        stab((s * .78, 0, -.8), (s * .78, .7, -.8), .07, wd, seg=6)
        stab((s * .78, .7, -.55), (s * .78, 2.3, -1.75), .07, wd, seg=6)
    for i in range(9):
        cube(-.72, .76, -.5 + i * .25, .72, .84, -.27 + i * .25, (0x2ab8c8, 0xffffff)[i % 2], .02)
    for i in range(7):
        t = i * .25 + .1
        cube(-.72, -.04, 0, .72, .04, .23, (0xffffff, 0x2ab8c8)[i % 2], .02)
        bewege(len(B.parts) - 1, M(0, .86 + t * .8, -.6 - t * .6, PI / 2 + .64 - PI, 0, 0))
    rb(0, 2.15, -1.5, 1.2, .3, .55, .13, 3, 0xffd23a, rot=(.7, 0, 0))
    bewege(n, M(.3, 0, .1, 0, -.12, 0))
    # Wasserball
    ico(.42, 3, M(-1.25, .42, .95, .4, .3, 0), lambda p, n: lin((0xff4a4a, 0xffffff, 0x2a8cff, 0xffffff, 0xffd23a, 0xffffff)[int((math.atan2(p.z - .95, p.x + 1.25) + PI) / TAU * 5.999)]), "gloss")
    finish("hsLiege", .9, .5)


def brunnen():
    st = lambda p, n: lin(0xb8b2c4) * (.72 + .45 * nz(p, 1.6, 2))
    wa = lambda p, n: mix(lin(0x2aa0e8), lin(0xaef0ff), nz(p, 1.8, 5) ** 1.5)
    lathe(0, 0, 0, [(0, 0), (1.9, 0), (1.9, .25), (1.7, .35), (1.75, .95), (1.95, 1.0), (1.95, 1.25), (1.6, 1.25), (1.55, .9), (0, .9)], st, 20)
    cyl(0, .9, 0, 1.56, 1.56, .14, wa, 20, "gloss")
    lathe(0, .9, 0, [(.5, 0), (.4, .4), (.25, .7), (.25, 1.3), (.45, 1.5), (1.05, 1.75), (1.1, 1.95), (.95, 1.95), (.6, 1.8), (0, 1.8)], st, 18)
    cyl(0, 2.72, 0, .96, .96, .1, wa, 18, "gloss")
    lathe(0, 2.7, 0, [(.22, 0), (.16, .5), (.3, .8), (.55, 1.0), (.55, 1.12), (0, 1.12)], st, 14)
    for i in range(8):
        a = i / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        pts = [Vector((c * (1.0 + .32 * t), 2.85 - 1.85 * t * t, s * (1.0 + .32 * t))) for t in [k / 5 for k in range(6)]]
        for u, v in zip(pts, pts[1:]):
            stab(u, v, .09, 0xc4f4ff, "gloss", 6)
        ico(.14, 1, M(c * 1.33, 1.06, s * 1.33, 0, 0, 0, 1, .4, 1), 0xffffff)
    for i in range(6):
        a = i / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        pts = [Vector((c * (.1 + .75 * t), 3.85 + 1.2 * t - 2.2 * t * t, s * (.1 + .75 * t))) for t in [k / 5 for k in range(6)]]
        for u, v in zip(pts, pts[1:]):
            stab(u, v, .06, 0xc4f4ff, "gloss", 5)
    for i in range(7):
        a = i * 2.4
        cyl(math.cos(a) * 1.15, 1.02, math.sin(a) * 1.15, .12, .12, .04, GOLD, 10, "metal")
    finish("hsBrunnen", .8, .5)


def kristall():
    B.chunk(0, .1, 0, 1.6, .7, 1.4, 5, 90, lambda p, n: lin(0x5a5468) * (.7 + .5 * nz(p, 1.5)))
    for i, (x, z, r, h, rx, rz, c) in enumerate(((0, 0, .55, 4.3, 0, .04, 0x7ae8ff), (-.75, .15, .38, 2.7, .1, .36, 0xb48aff), (.72, .1, .4, 3.0, .05, -.32, 0xff8ae0), (.15, .75, .3, 2.0, .42, -.1, 0x8affc8), (-.2, -.7, .34, 2.4, -.36, .1, 0x7aa8ff), (.95, .7, .2, 1.3, .4, -.5, 0xffe07a), (-1.05, .7, .22, 1.4, .4, .5, 0xff9ab8))):
        n = len(B.parts)
        k = lambda p, n, c=c, h=h: mix(lin(c) * .55, lin(0xffffff), .75 * smooth(0, h, p.y) * (.6 + .4 * abs(n.x)))
        cyl(0, 0, 0, r * .8, r, h * .72, k, 6, "gloss", deg=10)
        cyl(0, h * .72, 0, r, .02, h * .28, k, 6, "gloss", deg=10)
        bewege(n, M(x, .15, z, rx, i * .7, rz))
    for i in range(6):
        a = i * 2.4
        ico(.12, 1, M(math.cos(a) * 1.25, .55 + .1 * (i % 3), math.sin(a) * 1.1), 0xc8faff, "glow")
    finish("hsKristall", .8, .5)


def schneemann():
    sn = lambda p, n: mix(lin(0xb8cdf0), lin(0xffffff), .55 + .5 * n.y)
    for y, r in ((1.05, 1.25), (2.75, .92), (4.05, .68)):
        ico(r, 3, M(0, y, 0, 0, 0, 0, 1, .93, 1), sn)
    for x in (-.24, .24):
        ico(.1, 2, M(x, 4.22, .62), DUNKEL, "gloss")
    cyl(0, 4.02, .6, .13, .01, .8, 0xff8a1a, 10, rot=(PI / 2, 0, 0))
    for i in range(5):
        a = (i - 2) * .32
        ico(.05, 1, M(math.sin(a) * .42, 3.76 + abs(i - 2) * .05, .6 - abs(i - 2) * .02), DUNKEL)
    for y in (2.35, 2.75, 3.15):
        ico(.11, 2, M(0, y, .9 - abs(y - 2.7) * .16), DUNKEL, "gloss")
    torus(0, 3.42, 0, .66, .19, 0xe03a3a, a=24, b=8)
    rb(.45, 2.85, .82, .36, 1.1, .16, .07, 2, 0xe03a3a, rot=(.1, .3, -.12))
    for y in (2.4, 2.55):
        cube(.32, y, .86, .66, y + .07, .96, 0xffffff, 0, rot=(.1, .3, -.12))
    n = len(B.parts)
    cyl(0, 0, 0, .95, .95, .1, 0x2a2436, 22)
    cyl(0, .1, 0, .6, .66, .95, 0x2a2436, 22, bev=.05)
    torus(0, .22, 0, .63, .1, 0x2ec27a, a=22, b=6)
    bewege(n, M(0, 4.55, 0, -.08, 0, .14))
    for s in (-1, 1):
        stab((s * .8, 3.0, .1), (s * 2.0, 3.7, .35), .07, 0x6a4426, seg=6)
        stab((s * 1.7, 3.5, .28), (s * 2.0, 4.05, .2), .045, 0x6a4426, seg=5)
        stab((s * 1.75, 3.55, .3), (s * 2.25, 3.5, .5), .045, 0x6a4426, seg=5)
    finish("hsSchnee", .9, .45)


def zwerg():
    # Gartenzwerg mit Spitzhacke
    for s in (-1, 1):
        rb(s * .42, .3, .18, .62, .6, 1.0, .22, 4, 0x5a3418, mat="gloss")
    lathe(0, .4, 0, [(0, 0), (.75, 0), (1.02, .5), (1.0, 1.0), (.72, 1.7), (0, 1.75)], 0x2a6ae0, 22)
    torus(0, 1.05, 0, 1.0, .12, 0x4a2a14, a=22, b=6)
    cube(-.2, .88, .92, .2, 1.24, 1.12, GOLD, .04, "metal")
    for s in (-1, 1):
        stab((s * .72, 1.8, 0), (s * 1.12, 1.15, .45), .24, 0x2a6ae0, seg=10)
        ico(.26, 2, M(s * 1.14, 1.05, .52), 0xffcf9e)
    ico(.68, 3, M(0, 2.5, 0), 0xffd2a2)
    # Bart
    lathe(0, 1.35, .3, [(0, 0), (.3, .25), (.62, .8), (.7, 1.15), (.4, 1.3), (0, 1.3)], lambda p, n: mix(lin(0xd8d8e6), lin(0xffffff), .5 + .5 * math.sin(p.x * 16)), 18)
    for s in (-1, 1):
        ico(.26, 2, M(s * .22, 2.4, .66, 0, 0, s * -.4, 1.3, .6, .6), 0xffffff)
        ico(.1, 2, M(s * .24, 2.72, .62), DUNKEL, "gloss")
        ico(.13, 1, M(s * .45, 2.5, .52), 0xff9a8a)
    ico(.2, 2, M(0, 2.55, .74), 0xff9a80, "gloss")
    n = len(B.parts)
    lathe(0, 0, 0, [(0, .0), (.82, 0), (.84, .18), (.66, .7), (.4, 1.4), (.14, 2.1), (0, 2.2)], 0xe0302a, 22)
    torus(0, .1, 0, .78, .13, 0xffffff, a=22, b=6)
    bewege(n, M(0, 2.8, -.02, -.12, 0, .1))
    stab((1.2, .1, .75), (1.2, 3.0, .75), .08, wood_col(0x9a6a3a), seg=8)
    n = len(B.parts)
    for s in (-1, 1):
        plate([(0, .14), (.55, .06), (.95, -.24), (.55, -.12), (0, -.14)], -.08, .08, 0xb8c0cc, "metal", M(0, 0, 0, 0, 0 if s > 0 else PI, 0), .02)
    bewege(n, M(1.2, 2.95, .75, 0, .5, 0))
    finish("hsZwerg", .8, .5)


def automat():
    """Spielautomat"""
    prof = [(-1.05, 0), (1.05, 0), (1.05, 2.2), (.55, 2.45), (.3, 4.3), (.75, 4.55), (.75, 5.4), (-1.05, 5.4)]
    n = len(B.parts)
    plate(prof, -1.0, 1.0, 0x6a35d8, "gloss", None, .05)
    for s in (-1, 1):
        plate(prof, s * 1.03 - .06, s * 1.03 + .06, 0xffc21a, "gloss", M(0, 0, 0, 0, 0, 0, 1.03, 1.012, 1), .02)
        plate(stern(.55), s * 1.12 - .03, s * 1.12 + .03, 0xff5ad0, "gloss", M(-.25, 1.4, 0), .01)
    bewege(n, M(0, 0, 0, 0, -PI / 2, 0))
    # Bildschirm mit kleinem Bergmann-Spiel
    n = len(B.parts)
    cube(-.86, -.8, -.03, .86, .8, .03, 0x120c24, .02)
    bild = ["..........", "..y....g..", "....y.....", "bbb....bbb", "..........", "...p......", "..ppp..y..", "gggggggggg"]
    col = {"y": 0xffe04a, "g": 0x4aff7a, "b": 0x4ab8ff, "p": 0xff5ab8}
    for r, z in enumerate(bild):
        for c, k in enumerate(z):
            if k != ".":
                cube(-.8 + c * .16, .62 - r * .17, .03, -.8 + c * .16 + .14, .62 - r * .17 + .14, .06, col[k], 0, "glow")
    bewege(n, M(0, 3.38, .47, -.134, 0, 0))
    cube(-.92, 4.62, .74, .92, 5.3, .8, 0xffffff, .02, "glow")
    n = len(B.parts)
    for i, c in enumerate((0xff3a5a, 0xff8a1a, 0x2ab84a, 0x2a7aff, 0xb03aff)):
        cube(-.75 + i * .31, 4.74, .8, -.75 + i * .31 + .25, 5.18, .84, c, .02)
    # Pult: Knüppel und Knöpfe
    n = len(B.parts)
    stab((0, 0, 0), (0, .5, 0), .05, 0xc0c6d0, "metal")
    ico(.17, 2, M(0, .56, 0), 0xff3a3a, "gloss")
    bewege(n, M(-.5, 2.3, .85, .25, 0, .1))
    for x, z, c in ((.1, .8, 0xffd23a), (.42, .72, 0x4aff7a), (.72, .8, 0x4ab8ff)):
        cyl(x, 2.32, z, .13, .13, .1, c, 12, "glow")
    cube(-.55, .7, 1.04, .55, 1.6, 1.1, 0x241a3a, .03)
    for s in (-1, 1):
        cube(s * .25 - .08, 1.15, 1.1, s * .25 + .08, 1.4, 1.14, 0xffc21a, 0, "glow")
    finish("hsAutomat", .8, .45)


def kaugummi():
    """Kaugummi-Automat"""
    lathe(0, 0, 0, [(0, 0), (.9, 0), (.9, .3), (.3, .55), (.26, 1.6), (.7, 1.85), (.95, 2.0), (1.05, 2.9), (.85, 3.1), (0, 3.1)], 0xe0262e, 24, "gloss")
    torus(0, 3.05, 0, .92, .1, 0xd8dce6, "metal", a=24, b=6)
    rnd = random.Random(7)
    cs = [0xff4a6a, 0xffd23a, 0x4ab8ff, 0x5ae07a, 0xff8a2a, 0xb06aff, 0xffffff]
    N = 62
    for i in range(N):
        h = -.72 + 1.6 * (i + .5) / N
        r = math.sqrt(max(0, 1 - h * h)) * 1.05
        a = i * 2.39996
        ico(.235, 2, M(math.cos(a) * r, 4.08 + h * 1.05, math.sin(a) * r), cs[(i * 5) % 7], "gloss")
    lathe(0, 5.0, 0, [(.85, 0), (.8, .14), (.4, .34), (.2, .4), (.2, .55), (0, .6)], 0xe0262e, 22, "gloss")
    torus(0, 5.0, 0, .82, .08, 0xd8dce6, "metal", a=24, b=6)
    cyl(0, 2.45, 1.0, .3, .3, .16, 0xd8dce6, 16, "metal", rot=(PI / 2, 0, 0))
    cube(-.26, 2.39, 1.12, .26, 2.51, 1.24, 0x9aa4b4, .02, "metal", rot=(0, 0, .5))
    cube(-.26, 1.88, .72, .26, 2.14, 1.0, 0xd8dce6, .03, "metal")
    finish("hsKaugummi", .8, .45)


def teleskop():
    for i in range(3):
        a = i / 3 * TAU + .5
        stab((math.cos(a) * 1.15, 0, math.sin(a) * 1.15), (0, 2.6, 0), .08, wood_col(0x9a6232, 1), seg=7)
        ico(.12, 1, M(math.cos(a) * 1.15, .06, math.sin(a) * 1.15), GOLD, "metal")
    ico(.24, 2, M(0, 2.65, 0), GOLD, "metal")
    n = len(B.parts)
    cyl(0, -1.0, 0, .3, .42, 2.7, 0x24489a, 20, "gloss")
    for y, r in ((-.95, .34), (.3, .4), (1.6, .47)):
        torus(0, y, 0, r, .07, GOLD, "metal", a=22, b=6)
    cyl(0, 1.6, 0, .4, .4, .12, 0x9ae0ff, 20, "gloss")
    cyl(0, -1.6, 0, .17, .2, .65, 0x2a2436, 14)
    cyl(-.52, -.5, 0, .1, .12, 1.0, GOLD, 12, "metal")
    for i in range(7):
        a = i * 2.4
        plate(stern(.1), .0, .03, 0xffe89a, "glow", M(math.cos(a) * .38, -.6 + i * .32, math.sin(a) * .38, 0, PI / 2 - a, 0))
    bewege(n, M(0, 3.0, 0, .85, 0, 0))
    finish("hsTeleskop", .8, .5)


def roboter():
    gr, bl = 0xd8dee8, 0x2ab0e8
    for s in (-1, 1):
        rb(s * .5, .25, .1, .7, .5, 1.0, .16, 3, 0x4a5268, mat="gloss")
        stab((s * .5, .4, 0), (s * .5, 1.2, 0), .18, 0x8a94a8, "metal", 10)
        for y in (.65, .9):
            torus(s * .5, y, 0, .19, .05, 0x5a6478, "metal", a=14, b=5)
    rb(0, 2.0, 0, 1.9, 1.7, 1.3, .3, 5, gr, mat="gloss")
    rb(0, 2.05, .63, 1.2, .95, .12, .05, 2, 0x2a3048, mat="gloss")
    plate(herz(.3), .68, .74, 0xff5a7a, "glow", M(-.28, 2.05, 0))
    for i, c in enumerate((0x5aff8a, 0xffd23a, 0x4ab8ff)):
        ico(.09, 2, M(.32, 2.35 - i * .28, .7), c, "glow")
    cyl(0, 2.8, 0, .3, .3, .3, 0x5a6478, 12, "metal")
    rb(0, 3.7, 0, 1.7, 1.3, 1.25, .34, 5, gr, mat="gloss")
    rb(0, 3.72, .56, 1.35, .8, .2, .1, 3, 0x1a2038, mat="gloss")
    for s in (-1, 1):
        cyl(s * .32, 3.78, .66, .2, .2, .05, 0x7af0ff, 16, "glow", rot=(PI / 2, 0, 0))
        cyl(s * .85, 3.7, 0, .26, .22, .2, bl, 14, "gloss", rot=(0, 0, -s * PI / 2))
        ico(.3, 2, M(s * 1.1, 2.55, 0), bl, "gloss")
    torus(0, 3.52, .66, .2, .035, 0x7af0ff, "glow", rot=(PI / 2, 0, 0), a=16, b=5, a0=.55, a1=.95)
    stab((0, 4.3, 0), (0, 4.85, 0), .05, 0x8a94a8, "metal")
    ico(.18, 2, M(0, 4.95, 0), 0xff5a5a, "glow")
    # winkt mit einer Hand
    stab((1.1, 2.55, 0), (1.75, 3.2, .1), .15, 0x8a94a8, "metal", 10)
    stab((1.75, 3.2, .1), (1.85, 4.1, .2), .15, 0x8a94a8, "metal", 10)
    ico(.17, 2, M(1.75, 3.2, .1), bl, "gloss")
    stab((-1.1, 2.55, 0), (-1.45, 1.7, .15), .15, 0x8a94a8, "metal", 10)
    for x, y, z, r in ((1.87, 4.25, .22, 0), (-1.5, 1.55, .17, PI)):
        n = len(B.parts)
        cyl(0, 0, 0, .22, .26, .2, bl, 12, "gloss")
        for s in (-1, 1):
            rb(s * .2, .38, 0, .13, .42, .2, .05, 2, gr, mat="gloss", rot=(0, 0, s * .2))
        bewege(n, M(x, y, z, 0, 0, r))
    finish("hsRoboter", .8, .5)


def donut():
    lathe(0, 0, 0, [(0, 0), (1.1, 0), (1.1, .25), (.35, .45), (.22, .9), (.22, 1.1), (0, 1.1)], 0xf4f0ff, 20, "gloss")
    n = len(B.parts)
    torus(0, 0, 0, 1.25, .62, lambda p, n: mix(lin(0xb8702c), lin(0xf0b464), .5 + .5 * n.y), a=40, b=18)
    import bmesh

    def welle(c):
        a = math.atan2(c.z, c.x)
        if c.y < .25:
            c.y = max(c.y, .02 + .16 * math.sin(a * 7) + .07 * math.sin(a * 11 + 1))
    torus(0, .06, 0, 1.25, .655, lambda p, n: mix(lin(0xff5aa8), lin(0xff9ad0), .5 + .5 * n.y), "gloss", a=56, b=18)
    for v in B.parts[-1]["bm"].verts:
        welle(v.co)
    rnd = random.Random(9)
    cs = [0xffffff, 0xffd23a, 0x4ab8ff, 0x5ae07a, 0xb06aff, 0xff5a3a]
    for i in range(54):
        a = i * 2.39996
        q = PI / 2 + rnd.uniform(-1.05, 1.05)
        x, y, z = math.cos(a) * (1.25 + math.cos(q) * .67), .06 + math.sin(q) * .67, math.sin(a) * (1.25 + math.cos(q) * .67)
        k = len(B.parts)
        stab((-.13, 0, 0), (.13, 0, 0), .045, cs[i % 6], "gloss", 6)
        B.parts[-1]["ao"] = .3
        bewege(k, M(x, y, z, 0, rnd.uniform(0, 3), 0))
    bewege(n, M(0, 2.75, 0, 1.25, 0, .0))
    finish("hsDonut", .8, .4)


def hacke():
    """Riesige goldene Spitzhacke im Stein"""
    B.chunk(0, .55, 0, 1.75, 1.2, 1.5, 8, 150, lambda p, n: mix(lin(0x6a6478), lin(0xb0a8c0), max(0, n.y) * .8 + .2 * nz(p, 2)))
    n = len(B.parts)
    stab((0, 0, 0), (0, 4.6, 0), .2, lambda p, n: mix(lin(0x8a5020), lin(0xc88a4a), nz(Vector((p.x * 8, p.y * .8, p.z * 8)), 1)), seg=12)
    torus(0, 3.1, 0, .22, .07, GOLD, "metal", a=14, b=5)
    for s in (0, PI):
        plate([(-.1, .34), (.6, .34), (1.35, .1), (2.15, -.62), (2.2, -.78), (1.3, -.34), (.55, -.2), (-.1, -.2)], -.18, .18, lambda p, n: mix(lin(GOLD2), lin(0xffe27a), .5 + .5 * n.y), "metal", M(0, 4.35, 0, 0, s, 0), .05)
    rb(0, 4.42, 0, .75, .8, .6, .1, 2, 0xffd84a, mat="metal")
    bewege(n, M(.1, .9, 0, 0, .25, -.2))
    for i in range(7):
        a = i * 2.4
        ico(.17, 1, M(math.cos(a) * 1.5, .35 + (i % 3) * .3, math.sin(a) * 1.25), 0xffc83a, "metal")
    finish("hsHacke", .8, .5)


def pilze():
    def pilz(x, z, h, r, c, haus=False):
        lathe(x, 0, z, [(0, 0), (r * .55, 0), (r * .42, h * .4), (r * .36, h), (0, h)], lambda p, n: mix(lin(0xe0cfae), lin(0xfff8e4), smooth(0, h, p.y)), 18)
        lathe(x, h - r * .12, z, [(r * .35, .06), (r * .9, -.02), (r, .1), (r * .92, r * .38), (r * .6, r * .72), (r * .25, r * .88), (0, r * .9)], c, 24, "gloss")
        for i in range(9):
            a = i * 2.4
            t = .25 + (i % 3) * .28
            pr = [(0, .9), (.25, .88), (.6, .72), (.92, .38), (1, .1)]
            q = next(k for k in range(4) if pr[k + 1][0] >= t)
            u = (t - pr[q][0]) / (pr[q + 1][0] - pr[q][0])
            py = h - r * .12 + r * (pr[q][1] + (pr[q + 1][1] - pr[q][1]) * u)
            nei = Vector((math.cos(a) * t, .55, math.sin(a) * t)).normalized()
            k = len(B.parts)
            ico(r * .16, 2, M(0, 0, 0, 0, 0, 0, 1, .4, 1), 0xffffff)
            bewege(k, Matrix.Translation((x + math.cos(a) * r * t, py, z + math.sin(a) * r * t)) @ Vector((0, 1, 0)).rotation_difference(nei).to_matrix().to_4x4())
        if haus:
            plate([(-.3, 0), (.3, 0)] + [(math.cos(k / 8 * PI) * .3, .65 + math.sin(k / 8 * PI) * .3) for k in range(9)], .0, .12, 0x8a4a20, "std", M(x, .02, z + r * .5), .02)
            cyl(x + .55 * r * .4, h * .62, z + r * .36, .2, .2, .1, 0xffd27a, 14, "glow", rot=(PI / 2, .3, 0))
            ico(.05, 1, M(x + .18, .5, z + r * .5 + .14), GOLD, "metal")
    pilz(-.2, -.2, 2.6, 1.75, 0xe0302a, True)
    pilz(1.35, .75, 1.3, .8, 0xff8a2a)
    pilz(-1.4, .95, .95, .6, 0x9a4ae0)
    rnd = random.Random(2)
    for i in range(14):
        a = i / 14 * TAU
        n = len(B.parts)
        cyl(0, 0, 0, .09, .01, rnd.uniform(.4, .75), 0x5fb03a, 4)
        bewege(n, M(math.cos(a) * 1.55, 0, math.sin(a) * 1.4, .25 * math.sin(a), 0, -.25 * math.cos(a)))
    finish("hsPilz", .8, .5)


def ente():
    ge = lambda p, n: mix(lin(0xf0a010), lin(0xffe23a), .55 + .45 * n.y)
    lathe(0, 0, 0, [(0, 0), (.85, 0), (1.25, .3), (1.4, .8), (1.25, 1.3), (.8, 1.62), (0, 1.75)], ge, 28, "gloss", deg=80)
    B.parts[-1]["bm"].transform(M(0, 0, 0, 0, 0, 0, .92, 1, 1.25))
    n = len(B.parts)
    lathe(0, 0, 0, [(.62, 0), (.45, .5), (.16, .95), (0, 1.02)], ge, 18, "gloss", deg=80)
    bewege(n, M(0, 1.0, -1.35, -.75, 0, 0))
    ico(.92, 3, M(0, 2.45, .72), ge, "gloss")
    for s in (-1, 1):
        ico(.62, 3, M(s * 1.2, 1.05, -.12, .25, 0, s * .12, .3, .72, 1.25), 0xffcf1e, "gloss")
        ico(.2, 2, M(s * .42, 2.7, 1.42, 0, s * .35, 0, 1, 1.15, .6), 0xffffff, "gloss")
        ico(.13, 2, M(s * .44, 2.7, 1.52, 0, s * .35, 0, 1, 1.15, .6), 0x18121e, "gloss")
        ico(.045, 1, M(s * .4, 2.77, 1.62), 0xffffff, "glow")
    ico(.5, 3, M(0, 2.32, 1.55, .12, 0, 0, 1, .3, .85), 0xff7a1a, "gloss")
    ico(.42, 3, M(0, 2.18, 1.5, -.1, 0, 0, 1, .25, .8), 0xe85a10, "gloss")
    finish("hsEnte", .8, .4)


def goldente():
    """Versteckte Goldente mit Grubenhelm (enten.js), Blick nach +z"""
    ge = lambda p, n: mix(lin(0xc06a00), lin(0xffc928), .5 + .5 * n.y)
    lathe(0, 0, 0, [(0, 0), (.85, 0), (1.25, .3), (1.4, .8), (1.25, 1.3), (.8, 1.62), (0, 1.75)], ge, 20, "metal", deg=80)
    B.parts[-1]["bm"].transform(M(0, 0, 0, 0, 0, 0, .92, 1, 1.25))
    n = len(B.parts)
    lathe(0, 0, 0, [(.62, 0), (.45, .5), (.16, .95), (0, 1.02)], ge, 14, "metal", deg=80)
    bewege(n, M(0, 1.0, -1.35, -.75, 0, 0))
    ico(.92, 3, M(0, 2.45, .72), ge, "metal")
    for s in (-1, 1):
        ico(.62, 2, M(s * 1.2, 1.05, -.12, .25, 0, s * .12, .3, .72, 1.25), 0xffb81e, "metal")
        ico(.21, 2, M(s * .42, 2.62, 1.42, 0, s * .35, 0, 1, 1.15, .6), 0xffffff, "gloss")
        ico(.13, 2, M(s * .44, 2.62, 1.53, 0, s * .35, 0, 1, 1.15, .6), 0x18121e, "gloss")
        ico(.045, 1, M(s * .4, 2.7, 1.63), 0xffffff, "glow")
    ico(.5, 3, M(0, 2.24, 1.55, .12, 0, 0, 1, .3, .85), 0xff7a1a, "gloss")
    ico(.42, 2, M(0, 2.1, 1.5, -.1, 0, 0, 1, .25, .8), 0xe85a10, "gloss")
    # Grubenhelm mit Lampe
    n = len(B.parts)
    lathe(0, 0, 0, [(0, 0), (1.22, 0), (1.24, .09), (.93, .14), (.86, .5), (.55, .78), (0, .88)], 0xd8301e, 22, "gloss", deg=60)
    lathe(0, 0, 0, [(0, .94), (.5, .86), (.9, .52), (.96, .16), (.8, .1), (0, .1)], 0xf04a30, 22, "gloss", deg=60)
    B.parts[-1]["bm"].transform(M(0, 0, 0, 0, 0, 0, .14, 1, 1))
    cyl(0, .42, .82, .27, .27, .2, 0x4a4650, 14, rot=(PI / 2, 0, 0))
    ico(.23, 2, M(0, .52, 1.02, 0, 0, 0, 1, 1, .45), 0xfff2b0, "glow")
    bewege(n, M(0, 2.86, .66, -.14, 0, 0))
    finish("hsGoldente", .8, .4)


def reitente():
    """Reittier Riesen-Goldente: Koerper mit Sattel"""
    ge = lambda p, n: mix(lin(0xc06a00), lin(0xffc928), .5 + .5 * n.y)
    n0 = len(B.parts)
    lathe(0, 0, 0, [(0, 0), (.7, .02), (1.2, .4), (1.38, .95), (1.25, 1.5), (.8, 1.85), (0, 1.98)], ge, 26, "metal", deg=80)
    B.parts[-1]["bm"].transform(M(0, 0, 0, 0, 0, 0, .95, 1, 1.4))
    n = len(B.parts)
    lathe(0, 0, 0, [(.62, 0), (.45, .5), (.16, 1.0), (0, 1.08)], ge, 16, "metal", deg=80)
    bewege(n, M(0, 1.25, -1.62, -.8, 0, 0))
    lathe(0, 0, 0, [(.72, 0), (.56, .5), (.54, 1.1), (.4, 1.4)], ge, 18, "metal", deg=80)
    B.parts[-1]["bm"].transform(M(0, 1.25, 1.18, .16, 0, 0))
    ico(.86, 3, M(0, 3.0, 1.52), ge, "metal")
    for s in (-1, 1):
        for k in range(3):
            ico(.6, 2, M(s * 1.28, 1.25 - k * .16, -.1 - k * .34, .3, 0, s * .12, .22, .62 - k * .08, 1.2), 0xffc93a if k % 2 else 0xffb01e, "metal")
        ico(.2, 2, M(s * .4, 3.2, 2.2, 0, s * .35, 0, 1, 1.2, .6), 0xffffff, "gloss")
        ico(.125, 2, M(s * .42, 3.2, 2.3, 0, s * .35, 0, 1, 1.2, .6), 0x18121e, "gloss")
        ico(.045, 1, M(s * .38, 3.28, 2.4), 0xffffff, "glow")
        stab((s * .55, 2.75, 2.0), (s * .8, 2.45, .5), .045, 0x7a2a1a, seg=5)
    ico(.5, 3, M(0, 2.82, 2.36, .1, 0, 0, 1, .3, .95), 0xff7a1a, "gloss")
    ico(.42, 2, M(0, 2.66, 2.3, -.1, 0, 0, 1, .25, .85), 0xe85a10, "gloss")
    torus(0, 2.0, 1.28, .66, .1, 0xb02a3a, a=20, b=6)
    ico(.17, 2, M(0, 1.72, 1.98), 0xfff0a0, "glow")
    # Sattel
    lathe(0, 0, 0, [(0, 0), (.95, 0), (1.0, .12), (.8, .26), (0, .22)], 0xb02a3a, 20, deg=70)
    B.parts[-1]["bm"].transform(M(0, 1.86, -.2, 0, 0, 0, .9, 1, 1.05))
    torus(0, 1.98, -.2, .88, .06, GOLD, a=20, b=6, mat="metal")
    # Koenigskrone
    n = len(B.parts)
    lathe(0, 0, 0, [(.5, 0), (.54, .3), (.48, .3), (.44, .02)], GOLD, 18, "metal")
    for k in range(5):
        a = k / 5 * TAU
        cyl(math.cos(a) * .5, .26, math.sin(a) * .5, .15, .0, .36, GOLD, 5, "metal")
        ico(.075, 1, M(math.cos(a) * .52, .64, math.sin(a) * .52), [0xff4a5a, 0x4ac8ff, 0x6aff7a, 0xff8ae0, 0xffffff][k], "glow")
    bewege(n, M(0, 3.72, 1.42, -.12, 0, 0))
    bewege(n0, M(0, 1.0, 0))
    finish("hsReitente", .8, .5)
    # Bein mit Schwimmfuss, haengt an der Huefte
    stab((0, 0, 0), (0, -1.05, 0), .17, 0xff8a1a, "gloss", 9, .14)
    n = len(B.parts)
    plate([(-.18, -.35), (.18, -.35), (.55, .75), (.2, .6), (0, .86), (-.2, .6), (-.55, .75)], 0, .16, 0xff7a10, "gloss", M(0, 0, 0), .05)
    bewege(n, M(0, -1.06, .1, PI / 2, 0, 0))
    finish("hsReitenteBein", .6, .3)


def pokal():
    lathe(0, 0, 0, [(0, 0), (1.25, 0), (1.25, .5), (1.05, .6), (1.05, 1.1), (.85, 1.2), (0, 1.2)], 0x4a2a1a, 8)
    cube(-.5, .62, .92, .5, 1.02, 1.04, 0xffe27a, .02, "metal")
    go = lambda p, n: mix(lin(GOLD2), lin(0xffe884), .5 + .5 * n.y)
    lathe(0, 1.2, 0, [(.75, 0), (.65, .15), (.22, .4), (.18, .9), (.35, 1.1), (.85, 1.4), (1.18, 2.1), (1.28, 2.95), (1.36, 3.0), (1.36, 3.12), (1.2, 3.12), (1.05, 2.2), (0, 1.6)], go, 28, "metal")
    for s in (-1, 1):
        torus(s * 1.32, 3.35, 0, .55, .1, go, "metal", rot=(PI / 2, 0, 0), a=24, b=8)
    plate(stern(.48), 1.2, 1.34, 0xfff0a0, "metal", M(0, 3.45, 0, .06, 0, 0), .02)
    plate(stern(.55), -.12, .12, 0xffe04a, "metal", M(0, 4.95, 0), .04)
    finish("hsPokal", .8, .45)


def musikbox():
    """Boombox mit Lautsprechern"""
    rb(0, 1.7, 0, 3.4, 2.1, 1.1, .22, 4, 0x2a2436, mat="gloss")
    for s in (-1, 1):
        x = s * 1.05
        cyl(x, 1.6, .5, .74, .74, .12, 0xc8ced8, 24, "metal", rot=(PI / 2, 0, 0))
        cyl(x, 1.6, .56, .62, .62, .1, 0x18141f, 24, rot=(PI / 2, 0, 0))
        torus(x, 1.6, .68, .5, .06, (0xff4ab0, 0x4ae0ff)[s > 0], "glow", rot=(PI / 2, 0, 0), a=26, b=6)
        ico(.26, 2, M(x, 1.6, .62, 0, 0, 0, 1, 1, .6), 0xc8ced8, "metal")
        rb(s * 1.25, .35, 0, .5, .7, .9, .1, 2, 0x4a4258)
    cube(-.3, 1.2, .54, .3, 1.7, .6, 0x4a4258, .02, "metal")
    for i in range(6):
        h = (.25, .5, .38, .62, .3, .45)[i]
        cube(-.28 + i * .1, 1.85, .54, -.21 + i * .1, 1.85 + h, .6, (0x5aff8a, 0xffe04a, 0xff5a5a)[i // 2], 0, "glow")
    torus(0, 2.7, 0, 1.15, .1, 0xc8ced8, "metal", rot=(PI / 2, 0, 0), a=30, b=8, a0=.0, a1=.5)
    for i, c in enumerate((0xff4a4a, 0xffd23a, 0x4ab8ff, 0x5ae07a)):
        cyl(-.85 + i * .2 - .3, 2.72, .1, .07, .07, .1, c, 10, "gloss")
    # Noten
    for x, y, c in ((-1.7, 3.6, 0xff4ab0), (1.75, 3.9, 0x4ae0ff)):
        ico(.2, 2, M(x, y, .1, 0, 0, .4, 1.2, .85, .5), c, "glow")
        cube(x + .16, y, .05, x + .24, y + .85, .15, c, 0, "glow")
        cube(x + .16, y + .62, .05, x + .55, y + .85, .15, c, 0, "glow", rot=(0, 0, -.35))
    finish("hsMusik", .8, .45)


def palme():
    lathe(0, 0, 0, [(0, 0), (1.35, 0), (1.45, .35), (1.2, .55), (0, .7)], lambda p, n: mix(lin(0xd8b070), lin(0xf8e4b0), nz(p, 2)), 18)
    pts = [Vector((.55 * math.sin(t * 1.5) * t, .4 + 4.8 * t, 0)) for t in [i / 9 for i in range(10)]]
    for i, (u, v) in enumerate(zip(pts, pts[1:])):
        stab(u, v, .3 - i * .012, (0xa87a48, 0x8f6438)[i % 2], seg=10, r1=.34 - i * .014)
    top = pts[-1]
    import bmesh
    for i in range(9):
        a = i / 9 * TAU
        bm = bmesh.new()
        L = []
        for k in range(8):
            t = k / 7
            r = 2.5 * t
            y = .55 * math.sin(t * PI * .8) - 1.5 * t * t
            w = .42 * math.sin(PI * min(1, .12 + t * .92)) + .02
            L.append([bm.verts.new((r, y - w * .35, -w)), bm.verts.new((r, y, 0)), bm.verts.new((r, y - w * .35, w))])
        for u, v in zip(L, L[1:]):
            bm.faces.new((u[0], v[0], v[1], u[1])); bm.faces.new((u[1], v[1], v[2], u[2]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.05)
        bm.transform(M(top.x, top.y, 0, 0, a, 0))
        B.add(bm, lambda p, n: mix(lin(0x2f8a34), lin(0x8ad84a), .5 + .5 * n.y), "std", 40)
    for i in range(4):
        a = i / 4 * TAU + .4
        ico(.27, 2, M(top.x + math.cos(a) * .36, top.y - .2, math.sin(a) * .36), 0x6a3f1e, "gloss")
    finish("hsPalme", .9, .5)


def schatz():
    rnd = random.Random(6)
    lathe(0, 0, 0, [(0, 0), (1.9, 0), (1.6, .35), (1.0, .95), (.4, 1.35), (0, 1.45)], lambda p, n: mix(lin(GOLD2), lin(0xffd95a), nz(p, 4)), 22, "metal")
    for i in range(70):
        a = i * 2.39996
        r = 1.8 * math.sqrt((i + .5) / 70)
        y = 1.48 - 1.42 * (r / 1.85) ** 1.15
        n = len(B.parts)
        cyl(0, 0, 0, .2, .2, .06, 0xffd23a if i % 3 else 0xffe88a, 10, "metal")
        bewege(n, M(math.cos(a) * r, y, math.sin(a) * r, rnd.uniform(-.9, .9), 0, rnd.uniform(-.9, .9)))
    for i, c in enumerate((0xff3a5a, 0x3affa0, 0x4ab0ff, 0xb060ff, 0xff8ae0)):
        a = i / 5 * TAU + .3
        n = len(B.parts)
        cyl(0, 0, 0, .02, .26, .26, c, 6, "gloss", deg=5)
        cyl(0, .26, 0, .26, .15, .1, c, 6, "gloss", deg=5)
        bewege(n, M(math.cos(a) * 1.05, .9 + .12 * (i % 2), math.sin(a) * 1.05, .4, a, .3))
    # Krone obendrauf
    n = len(B.parts)
    lathe(0, 0, 0, [(.52, 0), (.55, .3), (.48, .3), (.45, 0)], 0xffd23a, 20, "metal")
    for i in range(6):
        a = i / 6 * TAU
        cyl(math.cos(a) * .52, .28, math.sin(a) * .52, .13, .02, .42, 0xffd23a, 5, "metal")
        ico(.08, 1, M(math.cos(a) * .52, .72, math.sin(a) * .52), 0xff3a5a, "gloss")
    bewege(n, M(0, 1.42, 0, .15, 0, .12))
    finish("hsSchatz", .7, .45)


def feuer():
    st = lambda p, n: lin(0x8a8496) * (.7 + .5 * nz(p, 2))
    for i in range(10):
        a = i / 10 * TAU
        B.chunk(math.cos(a) * 1.35, .2, math.sin(a) * 1.35, .42, .36, .38, 20 + i, 30, st, 8)
    cyl(0, .02, 0, 1.15, 1.15, .08, lambda p, n: mix(lin(0x1a1210), lin(0xff6a1a), nz(p, 3) ** 2), 16)
    for i in range(5):
        a = i / 5 * TAU
        stab((math.cos(a) * .95, .15, math.sin(a) * .95), (math.cos(a) * -.12, 1.15, math.sin(a) * -.12), .15, wood_col(0x7a4a26, i), seg=8)
    for x, z, r, h, c in ((0, 0, .6, 2.5, 0xff6a10), (.28, .2, .36, 1.7, 0xff8a1a), (-.3, .1, .34, 1.8, 0xff7a10), (0, .16, .36, 1.75, 0xffc22a), (.02, .3, .2, 1.1, 0xfff0a0)):
        lathe(x, .3, z, [(0, 0), (r * .8, .1 * h), (r, .26 * h), (r * .72, .52 * h), (r * .3, .8 * h), (0, h)], c, 9, "glow")
    # Stockbrot
    stab((-1.9, .1, .9), (-.35, 1.9, .35), .05, 0x7a5a34, seg=5)
    ico(.24, 2, M(-.45, 1.8, .38, 0, 0, .8, .8, 1.3, .8), 0xe0a050)
    finish("hsFeuer", .8, .5)


def kisten():
    rnd = random.Random(21)
    B.crate(-.35, -.5, 1.8, .3, 0)
    B.crate(.95, .65, 1.35, -.25, 0)
    B.crate(-.3, -.45, 1.3, -.2, 1.85)
    B.barrel(-1.0, 1.05, .62, 0, 0xffc21a)
    for i in range(14):
        a, r = i * 2.4, math.sqrt((i + .5) / 14) * .8
        cyl(.35 + math.cos(a) * r * .8, max(0, .4 - r * .4), 1.5 + math.sin(a) * r * .5, .24, .24, .09, 0xffc21a, 9, "metal", rot=(rnd.uniform(-.4, .4), 0, rnd.uniform(-.4, .4)))
    finish("hsKisten", .8, .5)


def dinoei():
    for i in range(26):
        a = i * 2.39996
        n = len(B.parts)
        stab((-.75, 0, 0), (.75, 0, 0), .085, (0xb08040, 0x8a5e2c, 0xc89a54)[i % 3], seg=5)
        bewege(n, M(math.cos(a) * 1.05, .2 + (i % 5) * .13, math.sin(a) * 1.05, 0, -a + PI / 2 + .3 * math.sin(i * 3), .18 * math.sin(i * 5)))
    prof = [(0, 0)] + [(1.05 * math.sin(t) * (1 - .16 * -math.cos(t)), 1.4 * (1 - math.cos(t))) for t in [k * PI / 26 for k in range(1, 26)]] + [(0, 2.85)]
    fl = [Vector((math.cos(a) * 1.0, y, math.sin(a) * 1.0)) for a, y in ((1.6, 1.6), (.5, 2.3), (2.6, 2.4), (3.6, 1.4), (5.0, 2.1), (.0, 1.2), (1.2, .9), (4.4, 1.2))]

    def f(p, n):
        d = min((Vector((p.x, p.y - .35, p.z)) - q).length for q in fl)
        return mix(lin(0xff8a2a), lin(0xfff0cc), smooth(.33, .42, d))
    lathe(0, .35, 0, prof, f, 56, "gloss", deg=80)
    finish("hsDinoei", .8, .45)


# ---------------------------------------------------------------- Dach (Mitte unten auf dem First)
def sockel(r=.9):
    rb(0, .1, 0, r * 2, .7, r * 2, .1, 2, 0x8a4a2a)


def hahn():
    sockel(.6)
    stab((0, .3, 0), (0, 2.2, 0), .09, 0x353044, "metal")
    finish("hsHahnFuss", .8, .4)
    for a, l in ((0, 1.3), (PI / 2, 1.3)):
        stab((-l * math.cos(a), .0, -l * math.sin(a)), (l * math.cos(a), .0, l * math.sin(a)), .05, 0x353044, "metal", 6)
    plate([(1.3, .0), (1.0, .22), (1.0, -.22)], -.05, .05, 0xff4a3a, "gloss", M(0, 0, 0, 0, 0, 0))
    n = len(B.parts)
    go = lambda p, n: mix(lin(GOLD2), lin(0xffe27a), smooth(0, 2, p.y))
    plate([(-.15, 0), (.2, 0), (.62, .35), (.78, .85), (.72, 1.35), (1.0, 1.42), (.74, 1.62), (.55, 1.86), (.3, 1.75), (.2, 1.3), (0, .95), (-.35, .95), (-.7, 1.45), (-1.15, 1.72), (-1.3, 1.35), (-1.2, .9), (-.85, .45), (-.45, .2)], -.12, .12, go, "metal", None, .05)
    plate([(.28, 1.72), (.34, 2.05), (.46, 1.9), (.56, 2.12), (.64, 1.9), (.78, 1.98), (.72, 1.7), (.5, 1.8)], -.08, .08, 0xe0302a, "gloss", None, .02)
    ico(.12, 1, M(.72, 1.22, 0), 0xe0302a, "gloss")
    for s in (-1, 1):
        ico(.07, 1, M(.58, 1.6, s * .13), DUNKEL, "gloss")
    bewege(n, M(0, .1, 0))
    finish("hsHahnDreh", .8, .3, False)


def windrad():
    sockel(.8)
    for x in (-1, 1):
        for z in (-1, 1):
            stab((x * .75, .4, z * .75), (x * .16, 3.4, z * .16), .08, 0xe8e2d4, seg=6)
    for y, w in ((1.3, .62), (2.3, .4)):
        for a in range(4):
            c, s = math.cos(a * PI / 2 + PI / 4), math.sin(a * PI / 2 + PI / 4)
            c2, s2 = math.cos(a * PI / 2 + 3 * PI / 4), math.sin(a * PI / 2 + 3 * PI / 4)
            stab((c * w * 1.3, y, s * w * 1.3), (c2 * w * 1.3, y, s2 * w * 1.3), .05, 0xe8e2d4, seg=5)
    rb(0, 3.5, -.1, .5, .5, 1.1, .12, 3, 0xe03a3a, mat="gloss")
    plate([(0, .12), (-.9, .55), (-.9, -.45), (0, -.12)], -.05, .05, 0xffd23a, "gloss", M(0, 3.5, -.6, 0, -PI / 2, 0))
    finish("hsWindradFuss", .8, .4)
    cs = (0xff4a5a, 0xffd23a, 0x4ab8ff, 0x5ae07a)
    for i in range(12):
        n = len(B.parts)
        plate([(-.12, .3), (.12, .3), (.34, 1.65), (-.34, 1.65)], -.03, .03, cs[i % 4], "gloss", M(0, 0, 0, 0, .35, 0))
        bewege(n, M(0, 0, 0, 0, 0, i / 12 * TAU))
    torus(0, 0, 0, 1.1, .035, 0xe8e2d4, "metal", rot=(PI / 2, 0, 0), a=30, b=5)
    ico(.3, 2, M(0, 0, 0, 0, 0, 0, 1, 1, .7), GOLD, "metal")
    finish("hsWindradDreh", .8, .3, False)


def schuessel():
    sockel(.8)
    stab((0, .4, 0), (0, 1.5, 0), .16, 0x8a94a8, "metal")
    n = len(B.parts)
    lathe(0, 0, 0, [(0, 0), (.7, .14), (1.35, .55), (1.75, 1.0), (1.7, 1.05), (1.3, .64), (.68, .26), (0, .14)], 0xe8ecf4, 30, "gloss")
    torus(0, 1.02, 0, 1.73, .07, 0xff5a3a, "gloss", a=30, b=6)
    for i in range(3):
        a = i / 3 * TAU
        stab((math.cos(a) * 1.3, .6, math.sin(a) * 1.3), (0, 1.75, 0), .045, 0x8a94a8, "metal", 5)
    ico(.2, 2, M(0, 1.8, 0), 0xff4a4a, "glow")
    bewege(n, M(0, 1.6, .05, .85, 0, 0))
    finish("hsSchuessel", .8, .4)


def krone():
    go = lambda p, n: mix(lin(GOLD2), lin(0xffe884), .45 + .5 * n.y + .1 * math.sin(p.y * 3))
    lathe(0, 0, 0, [(1.75, 0), (1.9, .12), (1.9, .55), (1.75, .65), (1.8, 1.2), (1.6, 1.2), (1.55, 0)], go, 32, "metal")
    lathe(0, .1, 0, [(1.5, 0), (1.45, .9), (1.0, 1.5), (0, 1.7)], 0xc0264a, 24)
    for i in range(8):
        a = i / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        plate([(-.55, 0), (.55, 0), (.12, 1.35), (0, 1.5), (-.12, 1.35)], -.1, .1, go, "metal", M(c * 1.72, 1.1, s * 1.72, 0, PI / 2 - a, 0), .03)
        ico(.2, 2, M(c * 1.72, 2.7, s * 1.72), 0xffe884, "metal")
        ico(.22, 1, M(c * 1.9, .34, s * 1.9), (0xff3a5a, 0x3ab8ff, 0x3ae07a, 0xb060ff)[i % 4], "gloss")
    finish("hsKrone", .8, .4)


def rakete():
    sockel(.95)
    for i in range(3):
        a = i / 3 * TAU + PI / 2
        c, s = math.cos(a), math.sin(a)
        plate([(.5, 2.1), (1.25, 1.1), (1.35, .3), (1.05, .45), (.55, 1.2)], -.09, .09, 0xe8332e, "gloss", M(0, .15, 0, 0, -a, 0), .03)
    lathe(0, 0, 0, [(.0, .85), (.42, .85), (.55, 1.05), (.88, 2.2), (.9, 3.1), (.72, 4.1), (.4, 4.75), (0, 5.2)], lambda p, n: lin(0xe8332e) if p.y > 4.0 or p.y < 1.25 else lin(0xf6f6fc), 26, "gloss", deg=70)
    torus(0, 3.2, .82, .36, .09, GOLD, "metal", rot=(PI / 2, 0, 0), a=22, b=7)
    cyl(0, 3.2, .78, .34, .34, .1, 0x7ae0ff, 20, "glow", rot=(PI / 2, 0, 0))
    for r, h, c in ((.34, .8, 0xff7a1a), (.2, .55, 0xffe07a)):
        lathe(0, .85 - h, 0, [(0, 0), (r * .7, h * .45), (r, h), (0, h)], c, 10, "glow")
    torus(0, 2.2, 0, .88, .05, 0x2a7aff, "gloss", a=26, b=6)
    finish("hsRakete", .8, .4)


def eis():
    n = len(B.parts)
    wa = lambda p, n: mix(lin(0xb8702c), lin(0xf0b464), smooth(.0, .3, abs(math.sin(math.atan2(p.x, p.z) * 7 + p.y * 3.2)) * abs(math.sin(math.atan2(p.x, p.z) * 7 - p.y * 3.2))))
    lathe(0, 0, 0, [(0, 0), (.4, .7), (.8, 1.6), (1.15, 2.5), (1.25, 2.55), (1.25, 2.8), (0, 2.8)], wa, 30)
    for x, y, z, r, c in ((0, 3.35, 0, 1.12, 0xff8ab8), (.05, 4.6, 0, .92, 0xfff0c8), (0, 5.65, 0, .7, 0x8a5030)):
        ico(r, 3, M(x, y, z), lambda p, n, c=c: lin(c) * (.85 + .2 * nz(p, 4)), "std", fn=lambda c: setattr(c, "xyz", c * (1 + .04 * math.sin(c.x * 9) * math.sin(c.z * 8 + c.y * 7))))
        for i in range(9):
            a = i / 9 * TAU
            ico(r * .28, 1, M(math.cos(a) * r * .84, y - r * .5, math.sin(a) * r * .84), c)
    ico(.28, 2, M(.1, 6.5, .1), 0xe0202a, "gloss")
    stab((.1, 6.7, .1), (.3, 7.15, .05), .03, 0x4a7a2a, seg=5)
    stab((.5, 5.4, -.2), (1.15, 7.1, -.5), .13, 0xc88a4a, seg=8)
    cs = [0xffd23a, 0x4ab8ff, 0x5ae07a, 0xffffff]
    for i in range(22):
        a = i * 2.4
        h = .1 + .8 * (i / 22)
        r = .72 * math.sqrt(1 - h * h * .8)
        rb(math.cos(a) * r, 5.65 + h * .66, math.sin(a) * r, .2, .06, .06, .02, 1, cs[i % 4], rot=(0, a, .4), ao=.3)
    bewege(n, M(0, -.35, 0, 0, 0, 0, .82))
    finish("hsEis", .8, .4)


def ballon():
    """kleiner Heißluftballon (schwebt)"""
    cs = (0xff4a5a, 0xffd23a, 0x4ab8ff, 0xffffff)
    lathe(0, 2.0, 0, [(.5, 0), (.62, .15), (1.35, 1.1), (1.85, 2.2), (1.85, 3.0), (1.45, 3.9), (.75, 4.45), (0, 4.6)], lambda p, n: lin(cs[int((math.atan2(p.z, p.x) + PI) / TAU * 11.999) % 4]), 36, "gloss", deg=70)
    torus(0, 4.6, 0, 1.92, .08, GOLD, "metal", a=32, b=6)
    for i in range(4):
        a = i / 4 * TAU + PI / 4
        stab((math.cos(a) * .55, 1.0, math.sin(a) * .55), (math.cos(a) * .55, 2.1, math.sin(a) * .55), .03, 0x6a4a2a, seg=5)
    rb(0, .55, 0, 1.25, .95, 1.25, .16, 3, lambda p, n: lin(0xb07a3c) * (.75 + .35 * (int(p.y * 9) % 2)))
    torus(0, 1.02, 0, .62, .1, 0x7a4a20, a=20, b=6)
    lathe(0, 1.35, 0, [(0, 0), (.16, .15), (.12, .4), (0, .7)], 0xffa02a, 8, "glow")
    finish("hsBallon", .8, .35, False)


# ---------------------------------------------------------------- Tor (Mitte unten auf dem Schild)
def t_hacke():
    """gekreuzte Spitzhacken (haben alle am Anfang)"""
    for s in (-1, 1):
        n = len(B.parts)
        cube(-.17, 0, -.17, .17, 3.4, .17, wood_col(0xb87c44, s + 2), .05)
        for q in (0, PI):
            plate([(-.05, .3), (.55, .26), (1.1, .02), (1.62, -.5), (1.1, -.32), (.5, -.2), (-.05, -.2)], -.17, .17, 0xb4bccc, "metal", M(0, 3.15, 0, 0, q, 0), .04)
        bewege(n, M(s * 1.05, -.2, s * .2 + .2, 0, 0, s * .55))
    ico(.42, 1, M(0, 1.45, .45), 0x7ae8ff, "gloss", deg=10)
    finish("hsTorHacke", .7, .35, False)


def t_herz():
    plate(herz(1.35), -.3, .3, 0xff3a6a, "gloss", M(0, 1.5, 0), .12)
    plate(herz(.95), .3, .36, 0xffa0c0, "glow", M(0, 1.52, 0), .02)
    for s in (-1, 1):
        plate(herz(.55), -.18, .18, 0xff7aa8, "gloss", M(s * 1.95, .95, 0, 0, 0, s * -.25), .07)
    finish("hsTorHerz", .7, .3, False)


def t_stern():
    plate(stern(1.6, .5), -.28, .28, 0xffc21a, "metal", M(0, 1.6, 0), .12)
    plate(stern(1.05, .5), .28, .35, 0xfff2a0, "glow", M(0, 1.6, 0), .02)
    for s in (-1, 1):
        plate(stern(.75, .5), -.18, .18, 0xffc21a, "metal", M(s * 2.2, .85, 0, 0, 0, s * .2), .07)
    finish("hsTorStern", .7, .3, False)


def t_schaedel():
    """Dino-Schädel"""
    kn = lambda p, n: mix(lin(0xc8b48a), lin(0xfff8e4), .5 + .5 * n.y)
    rb(0, 1.9, -.3, 2.6, 1.6, 1.8, .6, 6, kn)
    rb(0, 1.45, .9, 1.7, 1.0, 1.9, .4, 5, kn)
    rb(0, .5, .7, 1.5, .4, 2.1, .16, 3, kn, rot=(.12, 0, 0))
    for s in (-1, 1):
        ico(.42, 2, M(s * .78, 2.0, .58, 0, s * .5, 0, .8, 1, .5), 0x1a1210)
        ico(.16, 2, M(s * .78, 2.0, .78), 0xff5a1a, "glow")
        ico(.14, 2, M(s * .3, 1.75, 1.82), 0x1a1210)
        cyl(s * .85, 2.4, -.5, .26, .03, 1.1, 0xf0e2c0, 10, rot=(-.3, 0, -s * .6))
        for i in range(5):
            cyl(s * .7, 1.06, .3 + i * .35, .12, .01, .42, 0xffffff, 6, "gloss", rot=(PI, 0, 0))
        for i in range(4):
            cyl(s * .6, .6, .5 + i * .35, .1, .01, .34, 0xffffff, 6, "gloss")
    finish("hsTorDino", .7, .5, False)


def t_schwerter():
    for s in (-1, 1):
        n = len(B.parts)
        plate([(-.22, 0), (.22, 0), (.22, 2.9), (0, 3.4), (-.22, 2.9)], -.07, .07, 0xd4deee, "metal", None, .04)
        rb(0, -.05, 0, 1.2, .26, .3, .08, 2, GOLD, mat="metal")
        stab((0, -.9, 0), (0, -.1, 0), .12, 0x6a2a1a, seg=8)
        ico(.2, 2, M(0, -1.0, 0), 0xff3a4a, "gloss")
        bewege(n, M(s * 1.15, .9, s * .1, 0, 0, s * .72))
    plate([(-.95, 1.0), (0, 1.25), (.95, 1.0), (.85, -.2), (0, -1.0), (-.85, -.2)], -.12, .24, GOLD, "metal", M(0, 1.6, .1), .05)
    plate([(-.75, .85), (0, 1.05), (.75, .85), (.67, -.12), (0, -.78), (-.67, -.12)], .24, .32, 0x2a5ad8, "gloss", M(0, 1.6, .1), .03)
    plate(stern(.42), .32, .4, 0xffe27a, "metal", M(0, 1.72, .1), .02)
    finish("hsTorSchwert", .7, .35, False)


def t_bluete():
    rnd = random.Random(12)
    for i in range(46):
        t = i / 45 * 2 - 1
        x, y = t * 5.0, .2 + .9 * math.cos(t * PI / 2) + rnd.uniform(-.15, .15)
        blob(x, y, rnd.uniform(-.25, .25), .42, .8, lambda p, n: mix(lin(0x2f7a28), lin(0x7cc24a), .5 + .5 * n.y), 1)
    cs = [0xff5a9a, 0xffffff, 0xffa0c8, 0xffd23a]
    for i in range(30):
        t = i / 29 * 2 - 1
        x, y, z = t * 4.8, .35 + .95 * math.cos(t * PI / 2) + rnd.uniform(-.3, .35), rnd.uniform(.2, .5)
        n = len(B.parts)
        for k in range(5):
            b = k / 5 * TAU
            ico(.17, 1, M(math.cos(b) * .2, math.sin(b) * .2, 0, 0, 0, 0, 1, 1, .4), cs[i % 4], ao=.3)
        ico(.11, 1, M(0, 0, .08), 0xffc21a if i % 4 != 3 else 0x8a4a1a, ao=.3)
        bewege(n, M(x, y, z, -.3, rnd.uniform(-.5, .5), 0, rnd.uniform(.9, 1.4)))
    finish("hsTorBlume", .7, .45, False)


def t_licht():
    """bunte Lichterkette am Tor"""
    cs = [0xff4a5a, 0xffd23a, 0x4aff8a, 0x4ab8ff, 0xff5ad8]
    k = 0
    for a, b, n, d in ((-5.2, 0, 9, 1.1), (0, 5.2, 9, 1.1)):
        P = [Vector((a + (b - a) * i / n, .55 - d * 4 * (i / n) * (1 - i / n), .75)) for i in range(n + 1)]
        for u, v in zip(P, P[1:]):
            stab(u, v, .04, 0x2a3a2a, seg=5)
        for p in P[1:]:
            cyl(p.x, p.y - .12, p.z, .1, .08, .14, 0x2a3a2a, 8)
            lathe(p.x, p.y - .56, p.z, [(0, 0), (.16, .1), (.2, .26), (.1, .46), (0, .48)], cs[k % 5], 10, "glow")
            k += 1
    finish("hsTorLicht", .7, .2, False)


def t_zucker():
    """Zuckerstangen und Lolli"""
    for s in (-1, 1):
        n = len(B.parts)
        pts = [Vector((0, t * 2.0, 0)) for t in [i / 8 for i in range(9)]] + [Vector((.55 - .55 * math.cos(q), 2.0 + .55 * math.sin(q), 0)) for q in [i * PI / 9 for i in range(1, 9)]]
        for i, (u, v) in enumerate(zip(pts, pts[1:])):
            stab(u, v, .2, (0xf23a4a, 0xffffff)[i % 2], "gloss", 10)
        bewege(n, M(s * 1.7, 0, 0, 0, 0 if s < 0 else PI, 0))
    stab((0, 0, 0), (0, 1.6, 0), .1, 0xffffff, "gloss")
    cs = (0xff5aa8, 0xffffff, 0x4ab8ff, 0xffd23a)
    cyl(0, 2.4, -.2, 1.05, 1.05, .4, lambda p, n: lin(cs[int(((math.atan2(p.y - 2.4, p.x) + PI) / TAU + math.hypot(p.x, p.y - 2.4) * .55) * 4) % 4]), 48, "gloss", rot=(PI / 2, 0, 0), bev=.08)
    finish("hsTorZucker", .7, .3, False)


def tauschwagen():
    """Bunter Holzwagen von Tausch-Tina (tausch.js): offen nach +z, Boden innen y=.95"""
    rnd = random.Random(11)
    H, H2 = wood_col(0x8a5230, 2), wood_col(0x6a3c22, 5)
    TK, GE, RO = 0x18a89a, 0xffc62e, 0xe8385a
    # Raeder mit Speichen
    for x in (-2.75, 2.75):
        for z in (-2.35, 2.35):
            n = len(B.parts)
            torus(0, 0, 0, .98, .15, RO, "gloss", a=26, b=8)
            torus(0, 0, 0, 1.12, .07, 0x4a3a34, "metal", a=26, b=6)
            for k in range(8):
                a = k / 8 * TAU
                stab((math.cos(a) * .15, 0, math.sin(a) * .15), (math.cos(a) * .95, 0, math.sin(a) * .95), .07, GE, "gloss", 6)
            ico(.26, 2, M(0, 0, 0, 0, 0, 0, 1, .8, 1), GE, "metal")
            bewege(n, M(x, 1.15, z, PI / 2, 0, 0))
    # Boden, Rueckwand, Seiten aus einzelnen Brettern
    cube(-4.1, .62, -2.0, 4.1, .95, 2.0, H2, .06)
    for i in range(14):
        x = -3.9 + i * .557
        cube(x, .95, -1.95, x + .53, 7.0, -1.75, wood_col(0x9a6038 if i % 2 else 0x8a5230, i), .03)
    for s in (-1, 1):
        for i in range(7):
            z = -1.95 + i * .557
            cube(s * 3.82 - .1, .95, z, s * 3.82 + .1, 7.0, z + .53, lambda p, n, k=i: mix(lin(TK), lin(0x0f6f78), .25 + .5 * nz(p, 1.4, k)), .03)
        # rundes Fenster
        n = len(B.parts)
        torus(0, 0, 0, .78, .13, GE, "metal", a=24, b=8)
        cyl(0, -.05, 0, .74, .74, .1, 0xffe7a0, 24, "glow")
        for r in (0, PI / 2):
            stab((math.cos(r) * .75, .08, math.sin(r) * .75), (-math.cos(r) * .75, .08, -math.sin(r) * .75), .05, GE, "metal", 6)
        bewege(n, M(s * 3.95, 4.9, 0, 0, 0, -s * PI / 2))
    # Theke vorn
    for i in range(14):
        x = -3.9 + i * .557
        cube(x, .95, 1.75, x + .53, 3.2, 1.95, (lambda p, n, k=i: mix(lin(TK if k % 2 else 0x22c4b0), lin(0x0f6f78), .2 + .4 * nz(p, 1.4, k))), .03)
    cube(-4.2, 3.2, 1.45, 4.2, 3.48, 2.75, wood_col(0xb87a44, 3), .07)
    for x in (-3.4, 3.4):
        stab((x, 2.3, 1.9), (x, 3.2, 2.6), .1, H2)
    # goldene Zierleiste und Rauten
    cube(-4.0, 1.05, 1.93, 4.0, 1.22, 2.02, GE, .03, "metal")
    for i in range(7):
        plate([(0, .42), (.3, 0), (0, -.42), (-.3, 0)], 0, .08, (GE, RO, 0xff8a2a)[i % 3], "gloss", M(-3.0 + i, 2.15, 1.95), .02)
    # Eckpfosten
    for x in (-3.95, 3.95):
        for z in (-1.95, 1.9):
            cube(x - .16, .7, z - .16, x + .16, 7.2, z + .16, H2, .05)
            ico(.22, 2, M(x, .62, z), GE, "metal")
    # Tonnendach mit Streifen
    n = 18
    R, cy = 4.75, 4.75
    a0 = math.acos(4.35 / R)
    cols = (0xf4efe4, RO)
    seg = 11
    for j in range(seg):
        z0, z1 = -2.6 + j * 5.6 / seg, -2.6 + (j + 1) * 5.6 / seg
        poly = []
        for i in range(n + 1):
            a = a0 + (PI - 2 * a0) * i / n
            poly.append((math.cos(a) * R, cy + math.sin(a) * R))
        for i in range(n, -1, -1):
            a = a0 + (PI - 2 * a0) * i / n
            poly.append((math.cos(a) * (R - .22), cy + math.sin(a) * (R - .22)))
        # Streifen aus Teilstuecken, damit nichts ueberlappt
        for i in range(n):
            a, b = a0 + (PI - 2 * a0) * i / n, a0 + (PI - 2 * a0) * (i + 1) / n
            q = [(math.cos(a) * R, cy + math.sin(a) * R), (math.cos(b) * R, cy + math.sin(b) * R), (math.cos(b) * (R - .22), cy + math.sin(b) * (R - .22)), (math.cos(a) * (R - .22), cy + math.sin(a) * (R - .22))]
            plate(q, z0, z1, cols[j % 2], "std", None, 0, 40)
    # Giebel (nur hinten zu, vorn Bogen mit Zier)
    bog = [(math.cos(a0 + (PI - 2 * a0) * i / n) * 4.5, cy + math.sin(a0 + (PI - 2 * a0) * i / n) * 4.5) for i in range(n + 1)]
    plate(bog + [(-4.0, 6.9), (4.0, 6.9)], -1.95, -1.75, 0x9a6038)
    for k in range(n + 1):
        a = a0 + (PI - 2 * a0) * k / n
        if abs(math.cos(a)) < .42:
            continue
        ico(.2, 1, M(math.cos(a) * 4.72, cy + math.sin(a) * 4.72, 3.05), (GE, 0xfff2b0)[k % 2], ("metal", "glow")[k % 2])
    cube(-4.1, 6.72, 1.8, 4.1, 7.05, 2.05, GE, .05, "metal")
    # Schild: zwei Pfeile im Kreis
    m = len(B.parts)
    cyl(0, 0, -.14, 1.5, 1.5, .28, 0x3a2a6a, 32, rot=(PI / 2, 0, 0), bev=.05)
    torus(0, 0, 0, 1.5, .14, GE, "metal", rot=(PI / 2, 0, 0), a=32, b=8)
    for q, c in ((0, 0x4affa0), (PI, 0xffd23a)):
        pts = []
        for i in range(10):
            a = q + .35 + i / 9 * 2.0
            pts.append((math.cos(a) * 1.05, math.sin(a) * 1.05))
        for i in range(9, -1, -1):
            a = q + .35 + i / 9 * 2.0
            pts.append((math.cos(a) * .7, math.sin(a) * .7))
        for i in range(9):
            a, b = q + .35 + i / 9 * 2.0, q + .35 + (i + 1) / 9 * 2.0
            plate([(math.cos(a) * 1.05, math.sin(a) * 1.05), (math.cos(b) * 1.05, math.sin(b) * 1.05), (math.cos(b) * .7, math.sin(b) * .7), (math.cos(a) * .7, math.sin(a) * .7)], .14, .26, c, "glow")
        a = q + 2.35
        d = a + .62
        plate([(math.cos(a) * 1.32, math.sin(a) * 1.32), (math.cos(d) * .92, math.sin(d) * .92), (math.cos(a) * .42, math.sin(a) * .42)], .14, .26, c, "glow")
    bewege(m, M(0, 9.55, 3.0, 0, 0, 0, 1.12))
    # Laternen, Wimpel
    for x in (-3.3, 3.3):
        stab((x, 7.0, 2.4), (x, 6.55, 2.4), .03, DUNKEL, "metal", 5)
        cyl(x, 6.42, 2.4, .3, .12, .18, GE, 8, "metal")
        lathe(x, 5.85, 2.4, [(0, 0), (.2, .02), (.27, .28), (.2, .56), (0, .58)], 0xffe08a, 12, "glow")
        cyl(x, 5.74, 2.4, .22, .22, .12, GE, 8, "metal")
    for i in range(9):
        x = -2.7 + i * .675
        y = 7.06 - .22 * math.sin(PI * (i + .5) / 9)
        plate([(-.27, .0), (.27, .0), (0, -.5)], 0, .05, (RO, GE, 0x4ab8ff, 0x7ad84a, 0xb06aff)[i % 5], "std", M(x, y, 2.12), 0)
    # Waage auf der Theke
    m = len(B.parts)
    cyl(0, 0, 0, .42, .3, .16, GE, 16, "metal")
    stab((0, .1, 0), (0, 1.35, 0), .06, GE, "metal")
    stab((-.8, 1.2, 0), (.8, 1.45, 0), .05, GE, "metal")
    for s, y in ((-1, 1.2), (1, 1.45)):
        for k in range(3):
            a = k / 3 * TAU
            stab((s * .8, y, 0), (s * .8 + math.cos(a) * .3, y - .62, math.sin(a) * .3), .015, GE, "metal", 4)
        lathe(s * .8, y - .72, 0, [(0, 0), (.24, .03), (.36, .14), (.3, .14), (0, .07)], GE, 16, "metal")
    ico(.17, 1, M(-.8, .68, 0, .4, .3, 0), 0x4ad8ff, "gloss")
    ico(.17, 1, M(.8, .92, 0, .1, .8, 0), 0xff5ab8, "gloss")
    bewege(m, M(-2.9, 3.48, 2.05, 0, .25, 0, .95))
    # Ei, Muenzen und Buch rechts
    ico(.4, 3, M(2.6, 3.92, 2.0, 0, 0, .1, 1, 1.25, 1), lambda p, n: lin(0x7a5aff) if nz(p, 2.6, 4) > .55 else lin(0xf0eaff), "gloss")
    for i in range(6):
        cyl(3.4 + rnd.uniform(-.04, .04), 3.48 + i * .09, 2.15, .24, .24, .08, GE, 14, "metal")
    # Kisten und Koffer neben dem Wagen
    for x, z, r, w, c in ((4.95, 1.6, .2, .8, 0xa8713e), (5.0, .1, -.1, .68, 0x8f5a2c)):
        m = len(B.parts)
        cube(-w, 0, -w, w, w * 1.7, w, wood_col(c, 7), .05)
        for q in (-1, 1):
            cube(q * w * .86 - .1, -.0, -w - .04, q * w * .86 + .1, w * 1.72, w + .04, H2, .03)
        cube(-w - .04, w * 1.45, -w - .04, w + .04, w * 1.75, w + .04, H2, .03)
        bewege(m, M(x, 0, z, 0, r, 0))
    m = len(B.parts)
    rb(0, .62, 0, 1.7, 1.15, .6, .14, 2, 0xc0392b, mat="gloss")
    for x in (-.5, .5):
        cube(x - .09, .03, -.33, x + .09, 1.22, .33, 0x6a3c22, .02)
        cube(x - .12, .8, .3, x + .12, 1.0, .37, GE, .02, "metal")
    torus(0, 1.2, 0, .24, .05, 0x6a3c22, rot=(PI / 2, 0, 0), a=16, b=6, a0=0, a1=.5)
    bewege(m, M(4.95, 1.36, 1.55, 0, .35, 0, .72))
    # Treppe hinten entfaellt, vorn ein kleiner Teppich
    for k in range(8):
        cube(-2.6 + k * .65, .02, 3.0, -1.95 + k * .65, .1, 5.3, (RO, 0xf4c84a, 0x7a2a8a, 0xf4c84a)[k % 4], 0)
    for k in range(17):
        cube(-2.56 + k * .32, .02, 5.3, -2.44 + k * .32, .07, 5.62, 0xf4efe4, 0)
    finish("hsTausch", 1.6, .6)


ALL = (tauschwagen, goldente, reitente, kisten, t_hacke, topf, fass, kugelbaum, laternenpfahl, briefkasten, kaktus, grill, liege, brunnen, kristall, schneemann, zwerg, automat, kaugummi, teleskop, roboter, donut, hacke, pilze, ente, pokal, musikbox, palme, schatz, feuer, dinoei,
       hahn, windrad, schuessel, krone, rakete, eis, ballon, t_herz, t_stern, t_schaedel, t_schwerter, t_bluete, t_licht, t_zucker)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        import json, os
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_haus.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("haus")
