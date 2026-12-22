"""
Modelle für das Gebiet Frostgipfel (docs/js/zfrost.js).
Aufruf:  python blender_frost.py [Name ...]     -> docs/js/assets_frost.js
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Euler, Matrix, Vector, noise
import blender_assets as B
from blender_assets import add, cube, cyl, lathe, ico, remeshed, rb, blob, sweep, torus, plate, chunk, eye, bark_col, finish, write_pack, lin, mix, smooth, nz, M

SNOW_A, SNOW_B = lin(0x9dbce2), lin(0xdfeaf8)
ICE_A, ICE_B, ICE_C = lin(0x2f8fd8), lin(0x7fd4f6), lin(0xecfbff)
WOOD = bark_col(0x6b4427, 0xa9743f)
DARKW = bark_col(0x4a2e1b, 0x7a4e2c)


def snow(p, n):
    """Schnee: oben weiß, unten bläulich"""
    return mix(SNOW_A, SNOW_B, .35 + .65 * smooth(-.4, .6, n.y)) * (.95 + .08 * nz(p, 2.2))


def snowy(base, lo=.45, hi=.75, seed=0):
    """Farbe mit Schnee auf den Oberseiten"""
    c0 = base if callable(base) else (lambda p, n, c=lin(base): c * (.82 + .32 * nz(p, 1.6, 4)))
    return lambda p, n: mix(c0(p, n), SNOW_B * .97, smooth(lo, hi, n.y + (nz(p, 2.1, seed) - .5) * .5))


def ice(y0=0, y1=6):
    return lambda p, n: mix(mix(ICE_A, ICE_B, smooth(y0, y1, p.y) * .9 + .25 * nz(p, .8)), ICE_C, .55 * max(0, n.y) + .25 * abs(n.x))


def mound(blobs, tris=260, voxel=.16, sm=8):
    add(remeshed(blobs, voxel, tris, .03, .8, 1, 0, sm), snow, "std", 180)


def icicle(x, y, z, r, h):
    cyl(x, y, z, r, .01, h, lambda p, n: mix(ICE_B, ICE_C, smooth(y - h, y, p.y)), 6, "gloss", rot=(math.pi, 0, 0), deg=40)


def m_fRock():
    chunk(0, .65, 0, 1.5, 1.2, 1.35, 3, 240, snowy(lambda p, n: mix(lin(0x5f7596), lin(0x93a9c6), nz(p, .9, 3)), .42, .66))
    finish("fRock", 2.2, .6)


def m_fCrystal():
    """Kristallgruppe, hell: wird je Exemplar eingefärbt"""
    rnd = random.Random(12)
    for i in range(8):
        h = 4.6 if i == 0 else rnd.uniform(1.3, 3.1)
        r = .72 if i == 0 else rnd.uniform(.26, .46)
        a, t = i * 2.4, .06 if i == 0 else rnd.uniform(.25, .6)
        off = 0 if i == 0 else rnd.uniform(.6, 1.15)
        bm = bmesh.new()
        ring = [[bm.verts.new((math.cos(j / 6 * 6.28318) * r * k, y, math.sin(j / 6 * 6.28318) * r * k)) for j in range(6)] for y, k in ((-.3, .75), (h * .72, 1.0), (h, .03))]
        for A, C in zip(ring, ring[1:]):
            for j in range(6):
                bm.faces.new((A[j], A[(j + 1) % 6], C[(j + 1) % 6], C[j]))
        bm.faces.new(ring[0]); bm.faces.new(ring[-1])
        bmesh.ops.transform(bm, matrix=Matrix.Translation((math.cos(a) * off, 0, math.sin(a) * off)) @ Euler((math.sin(a) * t, a, -math.cos(a) * t)).to_matrix().to_4x4(), verts=bm.verts[:])
        add(bm, lambda p, n: lin(0xffffff) * (.34 + .3 * smooth(0, 4.4, p.y) + .36 * abs(n.x * .6 + n.z * .4)), "glow", 5)
    finish("fCrystal", 1.5, .3)


def m_fStar():
    """Eiskristall zum Sammeln: Schneestern"""
    for k in range(6):
        m = M(0, 1.5, 0, 0, 0, k / 6 * 6.28318)
        plate([(-.13, .1), (-.1, 1.25), (0, 1.5), (.1, 1.25), (.13, .1)], -.12, .12, 0xc8f4ff, "glow", m)
        for s in (-1, 1):
            plate([(0, .62), (s * .5, 1.02), (s * .56, .88), (0, .42)], -.09, .09, 0x4ac8ff, "glow", m)
    ico(.36, 1, M(0, 1.5, 0, 0, 0, 0, 1, 1, .7), 0xffffff, "glow", 5)
    finish("fStar", 1, .1, False)


def m_fTent():
    """Runde Zelt-Kuppel aus bunten Bahnen, Eingang +z"""
    n, rings, R = 12, 6, 4.4
    bm = bmesh.new()
    V = []
    for i in range(rings + 1):
        t = i / rings * math.pi / 2 * .985
        V.append([bm.verts.new((math.cos(j / n * 6.28318 + math.pi / n) * math.cos(t) * R, math.sin(t) * 4.5, math.sin(j / n * 6.28318 + math.pi / n) * math.cos(t) * R)) for j in range(n)])
    for i in range(rings):
        for j in range(n):
            if j == 2 and i < 3:
                continue
            bm.faces.new((V[i][j], V[i][(j + 1) % n], V[i + 1][(j + 1) % n], V[i + 1][j]))
    bm.faces.new(V[-1])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.1)

    def col(p, nn):
        k = int(math.floor((math.atan2(p.z, p.x) / 6.28318 * n - .5) % n)) % 2
        return mix(lin(0xff6a2a) if k else lin(0xffb52e), SNOW_B, smooth(3.6, 4.2, p.y + (nz(p, 1.3) - .5) * 1.4)) * (.86 + .2 * nz(p, 1.2))
    add(bm, col, "std", 40)
    for j in range(0, n, 2):
        a = j / n * 6.28318 + math.pi / n
        sweep([(math.cos(a) * math.cos(t) * (R + .06), math.sin(t) * 4.58, math.sin(a) * math.cos(t) * (R + .06)) for t in [q / 7 * 1.5 for q in range(8)]], [.09] * 8, 0x2a6ad0, 5)
    cube(-1.15, .02, 3.0, 1.15, .16, 5.2, 0x3a7ad8, .03)
    rb(-1.6, .5, -.6, 2.2, .7, 3.8, .3, 2, 0x35b0a0)
    rb(-1.6, .85, -2.0, 1.6, .5, .9, .22, 2, 0xffffff)
    mound([(3.8, 0, 1.6, .9, .7), (4.2, 0, -.4, 1.0, .6), (-3.9, 0, 1.4, 1.0, .6), (-4.1, 0, -1.2, .9, .8), (0, 0, -4.4, 1.2, .6), (2.4, 0, -3.8, 1.0, .6), (-2.4, 0, -3.9, 1.0, .6)], 420)
    finish("fTent", 2.6, .7)


def m_fBowl():
    """Feuerschale auf Steinfuß"""
    st = lambda p, n: mix(lin(0x7d8fae), lin(0xaebcd4), nz(p, 1.4, 2))
    cyl(0, 0, 0, 1.5, 1.25, .5, snowy(st), 8, bev=.08)
    cyl(0, .5, 0, .85, .65, 1.1, st, 8, bev=.06)
    lathe(0, 1.5, 0, [(.5, 0), (1.35, .45), (1.7, 1.05), (1.72, 1.2), (1.5, 1.2), (1.2, .75), (0, .55)], 0xc98a3a, 16, "metal", 40)
    for i in range(6):
        a = i / 6 * 6.28318
        cyl(math.cos(a) * .15, 2.15, math.sin(a) * .15, .16, .13, 1.4, DARKW, 6, rot=(math.sin(a) * 1.05, 0, -math.cos(a) * 1.05))
    finish("fBowl", 1.4, .7)


def m_fSnowman():
    for y, r in ((1.05, 1.35), (2.85, 1.0), (4.3, .74)):
        ico(r, 3, M(0, y, 0, 0, 0, 0, 1, .93, 1), snow, fn=lambda c: c.__iadd__(noise.noise_vector(c * 1.6) * .05))
    cyl(0, 4.3, .66, .16, .015, 1.0, 0xff7a1a, 8, rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        blob(s * .27, 4.55, .64, .1, 1, 0x101018, 1, "gloss")
        sweep([(s * .85, 3.1, 0), (s * 1.6, 3.5, .15), (s * 2.1, 4.1, .2)], [.09, .07, .05], DARKW, 5)
    for i in range(5):
        a = (i - 2) * .32
        blob(math.sin(a) * .36, 4.12 - math.cos(a) * .1, .66, .06, 1, 0x101018, 0, "gloss")
    for y in (2.5, 2.95, 3.35):
        blob(0, y, .97 - abs(y - 2.85) * .28, .1, 1, 0x2a3a5a, 1, "gloss")
    torus(0, 3.62, 0, .66, .2, lambda p, n: lin(0xe8344a) if int((math.atan2(p.z, p.x) + 7) * 3) % 2 else lin(0xffffff), a=24, b=7)
    rb(.45, 3.0, .78, .4, 1.2, .16, .07, 1, 0xe8344a, rot=(-.12, .3, .12))
    lathe(0, 4.82, 0, [(1.05, 0), (1.05, .12), (.62, .14), (.66, 1.15), (0, 1.2)], 0x2b2f52, 20, deg=40)
    torus(0, 5.06, 0, .64, .09, 0xffc83a, a=20, b=6)
    finish("fSnowman", 1.6, .55)


def m_fPenguin():
    """Pinguin, schaut nach +z"""
    dk, wh = lin(0x26335c), lin(0xffffff)

    def col(p, n):
        return mix(dk * (.9 + .3 * nz(p, 2)), wh, smooth(.05, .3, p.z - abs(p.x) * .45 + (.12 if p.y < 1.5 else -.05)))
    lathe(0, 0, 0, [(0, .12), (.62, .2), (.86, .7), (.84, 1.2), (.66, 1.75), (.58, 2.0), (.62, 2.3), (.48, 2.7), (0, 2.88)], col, 22, deg=180)
    for s in (-1, 1):
        eye(s * .24, 2.38, .5, .12, (0, 0, 1), 0x101018)
        rb(s * .34, .1, .35, .5, .18, .75, .08, 1, 0xff9a2a)
        sweep([(s * .72, 1.7, 0), (s * 1.02, 1.15, .05), (s * 1.05, .7, .15)], [.16, .2, .06], lambda p, n: dk, 7)
    cyl(0, 2.18, .5, .15, .02, .42, 0xffa52a, 7, rot=(math.pi / 2, 0, 0))
    torus(0, 1.92, 0, .6, .13, 0xe8344a, a=20, b=6)
    rb(.3, 1.6, .68, .26, .62, .1, .05, 1, 0xe8344a, rot=(-.1, .3, .1))
    finish("fPenguin", 1, .4)


def m_fBell():
    """Gipfelglocke im Holzgestell"""
    for s in (-1, 1):
        for z in (-1, 1):
            sweep([(s * 2.3, 0, z * 1.3), (s * 1.9, 6.2, 0)], [.3, .24], WOOD, 7)
        cube(s * 2.15 - .16, 1.6, -1.05, s * 2.15 + .16, 1.95, 1.05, WOOD, .05)
        plate([(0, 0), (3.6, 0), (3.6, .3), (0, .3)], -1.5, 1.5, snowy(0xc0522f, .5, .8), m=M(0, 8.0, 0, 0, 0, -.46) @ M() if s > 0 else M(0, 8.0, 0, 0, 0, .46) @ M(0, 0, 0, 0, math.pi, 0))
    cyl(-2.8, 6.2, 0, .27, .27, 5.6, WOOD, 8, rot=(0, 0, -math.pi / 2))
    cyl(0, 6.2, 0, .12, .12, 1.9, DARKW, 6)
    finish("fBell", 2, .65)


def m_fBellCup():
    lathe(0, 0, 0, [(0, 0), (.42, -.06), (.72, -.45), (.86, -1.2), (1.25, -1.95), (1.42, -2.1), (1.3, -2.12), (.75, -1.3), (0, -.3)], 0xffc23a, 24, "metal", 50)
    ico(.24, 2, M(0, -2.1, 0), 0xc9803a, "metal")
    finish("fBellCup", 1, .5, False)


def m_fSled():
    """Schlitten, fährt nach +z"""
    red = 0xe8323f
    for s in (-1, 1):
        sweep([(s * .95, .5, -2.2), (s * .95, .16, -2.0), (s * .95, .14, 1.2), (s * .95, .35, 2.1), (s * .95, 1.0, 2.6), (s * .95, 1.5, 2.45), (s * .95, 1.45, 2.15)], [.1, .13, .13, .13, .12, .1, .06], red, 7, "gloss")
        for z in (-1.4, .1, 1.4):
            cyl(s * .95, .15, z, .1, .1, .75, WOOD, 6)
    for i in range(5):
        x = -.92 + i * .46
        cube(x - .2, .86, -2.1, x + .2, 1.02, 1.95, lambda p, n: lin(0xd89a52) * (.8 + .35 * nz((p.x * 3, p.y, p.z * .5), 1.5)), .04)
    sweep([(-.95, 1.35, 2.3), (0, 1.5, 2.45), (.95, 1.35, 2.3)], [.1, .1, .1], red, 6, "gloss")
    rb(0, 1.2, -.75, 1.7, .4, 1.9, .18, 2, 0x2f7ae0)
    rb(0, 1.55, -1.65, 1.7, .9, .35, .15, 2, 0x2f7ae0)
    cyl(1.0, 1.0, -1.9, .06, .05, 2.6, 0xffffff, 5, rot=(-.12, 0, 0))
    plate([(0, 0), (1.1, .32), (0, .64)], -.03, .03, 0xffc83a, m=M(1.0, 2.75, -2.15, 0, math.pi / 2, 0))
    finish("fSled", 1.3, .6)


def m_fGate():
    """Start- und Zielbogen der Rodelbahn"""
    for s in (-1, 1):
        cyl(s * 6.6, 0, 0, .55, .55, 8.6, lambda p, n: lin(0xe8323f) if int(math.floor(p.y * .8)) % 2 else lin(0xffffff), 14, "gloss", cuts=20)
        blob(s * 6.6, 8.95, 0, .8, 1, 0xffd23a, 2, "metal")
        mound([(s * 6.6, 0, 0, 1.2, .6), (s * 7.2, 0, .6, .8, .5)], 110)
    rb(0, 8.0, 0, 13, 2.4, .5, .22, 2, 0x2f7ae0)
    rb(0, 9.3, 0, 13.1, .45, .8, .2, 2, snow)
    for i in range(14):
        cube(-5.9 + i * .84, 6.95, -.3, -5.9 + i * .84 + .42, 7.3, .3, 0xffffff, 0)
        cube(-5.9 + i * .84 + .42, 6.95, -.3, -5.9 + i * .84 + .84, 7.3, .3, 0x1a2a50, 0)
    for i in range(3):
        plate(B.star_poly(.75), -.36, .36, 0xffd23a, "glow", M((i - 1) * 3.6, 8.25, 0))
    finish("fGate", 1.6, .55)


def m_fFlags():
    """Bunte Fähnchen an einer Leine, 14 lang entlang x"""
    cs = [0x2f8af0, 0xffffff, 0xe8323f, 0x35c46a, 0xffc83a]
    f = lambda x: 6 - 1.5 * (1 - (x / 7) ** 2)
    for s in (-1, 1):
        cyl(s * 7, 0, 0, .18, .13, 6.2, DARKW, 7, deg=60)
    sweep([(x, f(x), 0) for x in [-7 + i for i in range(15)]], [.045] * 15, 0xf2f2f2, 4)
    for i in range(13):
        x = -6.3 + i * 1.05
        plate([(-.42, 0), (.42, 0), (.36, -.95), (0, -.78), (-.36, -.95)], -.02, .02, cs[i % 5], m=M(x, f(x), 0, .12 * math.sin(i * 1.7), 0, 0))
    finish("fFlags", 1, .2)


def m_fForge():
    """Schmiede: offene Halle mit Ofen, Front +z"""
    st = lambda p, n: mix(lin(0x7486a6), lin(0xa9b9d4), nz((p.x, p.y * 1.4, p.z), 1.1, 2))
    cube(-6, 0, -4.4, 6, .5, 4.4, st, .15)
    for i in range(6):
        y = .98 + i * .95
        cyl(-5.6, y, -3.9, .5, .5, 11.2, WOOD, 9, rot=(0, 0, -math.pi / 2), deg=60)
        for s in (-1, 1):
            cyl(s * 5.4, y, -4.2, .5, .5, 4.2 if s > 0 else 7.4, WOOD, 9, rot=(math.pi / 2, 0, 0), deg=60)
    for x in (-5.4, 0, 5.4):
        cyl(x, .5, 3.6, .42, .38, 5.9, DARKW, 9, deg=60)
    cyl(-6.2, 6.4, 3.6, .38, .38, 12.4, DARKW, 9, rot=(0, 0, -math.pi / 2), deg=60)
    # Dach: First entlang x, Neigung nach +z / -z, dicke Schneedecke
    for s in (-1, 1):
        m = M(0, 9.2, -.1, 0, -s * math.pi / 2, 0) @ M(0, 0, 0, 0, 0, -.5)
        plate([(0, 0), (6.2, 0), (6.2, .3), (0, .3)], -7.0, 7.0, 0xb8452c, m=m)
        rb(0, 0, 0, 6.0, .75, 13.6, .34, 4, snow)
        bmesh.ops.transform(B.parts[-1]["bm"], matrix=m @ M(3.0, .6, 0), verts=B.parts[-1]["bm"].verts[:])
    for i in range(15):
        icicle(-6.6 + i * .94, 6.35, 5.3, .13, .5 + .7 * abs(math.sin(i * 2.3)))
    for x in (-5.6, 5.6):
        plate([(-4.6, 0), (4.6, 0), (0, 2.6)], -.15, .15, WOOD, m=M(x, 6.3, -.1, 0, math.pi / 2, 0))
    cube(-4.6, .5, -3.4, -.6, 3.6, -.4, st, .25, seg=2)
    cube(-3.8, 1.2, -.75, -1.4, 2.9, -.3, 0x3a2418, .1)
    cube(-3.6, 1.3, -.5, -1.6, 2.7, -.22, lambda p, n: mix(lin(0xff5a1a), lin(0xffe27a), smooth(2.6, 1.3, p.y)), .05, "glow")
    lathe(-2.6, 3.5, -1.9, [(1.5, 0), (1.1, 1.0), (.85, 1.6), (.8, 8.0), (1.0, 8.1), (1.0, 8.5), (.6, 8.5)], snowy(st, .7, .9), 12, deg=40)
    for i, c in enumerate((0xc8d4e8, 0xffc23a, 0xc8d4e8)):
        cyl(1.2 + i * 1.25, 2.2, -3.25, .09, .09, 2.2, WOOD, 6)
        cube(.8 + i * 1.25, 4.1, -3.45, 1.6 + i * 1.25, 4.6, -3.05, c, .08, "metal")
    finish("fForge", 3.2, .75)


def m_fAnvil():
    cyl(0, 0, 0, 1.0, .85, 1.3, DARKW, 12, deg=50)
    rb(0, 1.7, 0, 1.1, .8, .8, .12, 1, 0x6a7a98, mat="metal")
    rb(0, 2.4, 0, 2.0, .5, .95, .1, 1, 0x8898b8, mat="metal")
    cyl(1.0, 2.4, 0, .3, .03, 1.1, 0x8898b8, 10, "metal", rot=(0, 0, -math.pi / 2))
    cube(-.8, 2.66, -.12, .5, 2.8, .14, lambda p, n: mix(lin(0xffd25a), lin(0xff5a1a), smooth(.4, -.8, p.x)), .02, "glow")
    finish("fAnvil", 1.2, .6)


def cave(inner):
    R, H = (29.0, 23.0) if inner else (31.5, 25.5)
    n, rings = (44, 13) if inner else (36, 10)
    bm = bmesh.new()
    V = []
    for i in range(rings):
        t = i / rings * math.pi / 2
        row = []
        for j in range(n):
            a = j / n * 6.28318
            d = Vector((math.cos(a) * math.cos(t), math.sin(t), math.sin(a) * math.cos(t)))
            k = 1 + (.16 if inner else .1) * noise.noise(d * (3.4 if inner else 2.4) + Vector((3, 1, 0)))
            row.append(bm.verts.new((d.x * R * k, d.y * H * k - 1.5, d.z * R * k)))
        V.append(row)
    top = bm.verts.new((0, H * 1.02 - 1.5, 0))
    for i in range(rings - 1):
        for j in range(n):
            a = (j + .5) / n * 6.28318 - math.pi / 2
            if abs(math.atan2(math.sin(a), math.cos(a))) * R < 7.4 and V[i + 1][j].co.y < 13:
                continue
            bm.faces.new((V[i][j], V[i][(j + 1) % n], V[i + 1][(j + 1) % n], V[i + 1][j]))
    for j in range(n):
        bm.faces.new((V[-1][j], V[-1][(j + 1) % n], top))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    return bm


def m_fCaveIn():
    """Innenseite der Eishöhle (wird nur von innen gezeichnet), Eingang +z"""
    def col(p, n):
        c = mix(lin(0x2a86d6), lin(0x8fdcf8), .25 + .5 * nz(p, .16, 2) + .2 * smooth(-2, 20, p.y))
        v = noise.voronoi(p * .13)[0]
        c = mix(c, lin(0xe4fbff), smooth(.12, 0, v[1] - v[0]) * .7)
        return mix(c, lin(0x7a6af0), smooth(.5, .8, nz(p, .07, 9)) * .6)
    add(cave(True), col, "gloss", 5, 0)
    finish("fCaveIn", 1, 0, False)


def m_fCaveOut():
    add(cave(False), lambda p, n: mix(mix(lin(0x6ab8e8), lin(0xc8ecfb), nz(p, .4)), SNOW_B, smooth(.25, .5, n.y + (nz(p, .3) - .5) * .4)), "std", 40, 0)
    finish("fCaveOut", 1, 0, False)


def m_fIcicles():
    """Eiszapfen-Büschel, hängt an y = 0"""
    rnd = random.Random(6)
    for i in range(9):
        d = 0 if i == 0 else rnd.uniform(.5, 1.7)
        icicle(math.cos(i * 2.4) * d, .3, math.sin(i * 2.4) * d, rnd.uniform(.2, .42) * (1.5 if i == 0 else 1), rnd.uniform(1.6, 4.0) * (1.6 if i == 0 else 1))
    finish("fIcicles", 1, .1, False)


def m_fArch():
    """Eistor vor der Höhle, innen 13 breit, 11 hoch"""
    rnd = random.Random(8)
    N = 13
    for i in range(N):
        t = i / (N - 1) * math.pi
        x, y, r = math.cos(t) * 8.6, math.sin(t) * 12.4, rnd.uniform(1.7, 2.4)
        chunk(x, y, rnd.uniform(-.6, .6), r, r * 1.15, r * 1.1, 30 + i, 90, lambda p, n: mix(ice(-2, 14)(p, n), SNOW_B, smooth(.5, .8, n.y)), 9)
        B.parts[-1]["mat"] = "gloss"
        if 2 < i < N - 3:
            for k in range(3):
                icicle(x + rnd.uniform(-1, 1), y - 1.2, rnd.uniform(-.9, 1.2), rnd.uniform(.18, .34), rnd.uniform(1.2, 2.8))
    mound([(8.8, 0, 1, 2.6, .5), (-8.8, 0, 1, 2.6, .5), (0, 14.4, 0, 2.2, .5), (3.2, 13.8, 0, 1.7, .5), (-3.2, 13.8, 0, 1.7, .5)], 380, .3, 6)
    finish("fArch", 3, .5)


# ---------------------------------------------------------------- Eisriese
def fur(p, n):
    return mix(lin(0x4f93dc), SNOW_B, .12 + .7 * smooth(.0, .7, n.y + (nz(p, .9) - .5) * .8))


def crystals(pts):
    for x, y, z, r, h, rx, rz in pts:
        cyl(x, y, z, r, r * .06, h, ice(y - 1, y + h), 6, "gloss", rot=(rx, .4, rz), deg=5)


def m_fgBody():
    """Rumpf, Drehpunkt Hüfte"""
    add(remeshed([(0, .5, 0, 2.6, .85), (0, 2.8, .2, 3.1, 1), (0, 5.0, -.1, 2.9, .85), (2.5, 5.9, -.2, 1.75, .9), (-2.5, 5.9, -.2, 1.75, .9), (0, 6.2, -.8, 2.0, .8)], .22, 1500, .16, .9, 3, None, 3), fur, "std", 70)
    for i in range(3):
        rb(0, 1.6 + i * 1.35, 2.55 + .25 * math.sin(i * 1.4), 3.0 - i * .25, 1.15, 1.2, .3, 2, ice(-1, 6), mat="gloss", rot=(-.12 + i * .1, 0, 0), deg=30)
    ico(.62, 1, M(0, 3.05, 3.5, 0, 0, 0, 1, 1.25, .6), lambda p, n: mix(lin(0x2ad0ff), lin(0xeaffff), max(0, n.z)), "glow", 5)
    torus(0, .15, 0, 2.6, .42, 0x9a5a2c, a=24, b=7)
    ico(.75, 1, M(0, .15, 2.7, 0, 0, 0, 1, 1, .5), 0xffc23a, "metal", 5)
    crystals([(2.6, 6.7, -.4, .62, 3.0, -.15, -.35), (3.4, 6.3, -.5, .45, 2.1, -.2, -.75), (1.8, 6.8, -1.0, .42, 2.0, -.5, -.1), (-2.6, 6.7, -.4, .62, 3.2, -.15, .35), (-3.4, 6.3, -.5, .45, 1.9, -.2, .75), (-1.8, 6.8, -1.0, .42, 2.3, -.5, .1), (0, 5.6, -2.2, .55, 2.6, -1.0, 0)])
    finish("fgBody", 3, .6, False)


def m_fgHead():
    add(remeshed([(0, 1.0, 0, 1.55, .95), (0, .35, .45, 1.3, .75)], .14, 700, .08, 1.4, 5, None, 3), fur, "std", 70)
    rb(0, 1.0, 1.05, 2.1, 1.35, .7, .3, 2, 0x5aa6e0, mat="gloss")
    for s in (-1, 1):
        ico(.3, 2, M(s * .52, 1.2, 1.42, 0, 0, s * -.2, 1.15, .85, .5), lambda p, n: mix(lin(0x2ad0ff), lin(0xf4ffff), max(0, n.z)), "glow")
        rb(s * .55, 1.62, 1.42, .95, .28, .4, .12, 1, snow, rot=(0, 0, s * .32))
        sweep([(s * 1.25, 1.7, 0), (s * 2.1, 2.2, .1), (s * 2.35, 3.1, .3)], [.42, .32, .04], ice(1, 4), 7, "gloss", 30)
    ico(.24, 1, M(0, .92, 1.5, 0, 0, 0, 1.2, .8, .8), 0x3a78c0, "gloss")
    cube(-.7, .42, 1.28, .7, .6, 1.42, 0x1a2c58, .04)
    for i in range(7):
        x, a = (i - 3) * .36, (i - 3) * .42
        icicle(x, .3, 1.15 - abs(x) * .3, .24, 1.7 - abs(x) * .75)
        crystals([(math.sin(a) * 1.1, 2.0, math.cos(a) * .9 - .2, .26, 1.7 - abs(i - 3) * .25, math.cos(a) * .15, -math.sin(a) * .3)])
    finish("fgHead", 1.6, .55, False)


def giant_arm(name, s):
    add(remeshed([(0, -.3, 0, 1.25, 1), (s * .35, -2.0, .1, 1.05, 1.25), (s * .45, -3.9, .3, 1.3, 1.1)], .18, 520, .12, 1.0, 4 + s, None, 3), fur, "std", 70)
    for x, y, z, r, k in [(s * .45, -5.6, .45, 1.75, 240)] + [(s * .45 - .95 + i * .95, -6.6, 1.35, .58, 60) for i in range(3)]:
        chunk(x, y, z, r, r, r, 21 + s, k, ice(-8, -4))
        B.parts[-1]["mat"] = "gloss"
    crystals([(s * 1.3, -4.6, .3, .35, 1.6, 0, -s * .9), (s * .9, -3.2, -.3, .3, 1.3, -.3, -s * .8)])
    finish(name, 2, .55, False)


def m_fgArmL():
    giant_arm("fgArmL", 1)


def m_fgArmR():
    giant_arm("fgArmR", -1)


def m_fgLeg():
    add(remeshed([(0, -.6, 0, 1.3, 1), (0, -2.2, .1, 1.35, 1.1)], .18, 360, .12, 1.0, 9, None, 3), fur, "std", 70)
    rb(0, -3.7, .4, 2.6, 1.3, 3.2, .45, 3, ice(-5, -2), mat="gloss", deg=30)
    finish("fgLeg", 2, .55, False)


def m_fSnowball():
    ico(1.6, 2, M(), snow, fn=lambda c: c.__iadd__(noise.noise_vector(c * .9) * .16))
    finish("fSnowball", 1, .1, False)


ALL = [k[2:] for k in list(globals()) if k.startswith("m_")]
if __name__ == "__main__":
    want = sys.argv[1:] or ALL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_frost.js")
    if want != ALL and os.path.exists(path):
        t = open(path).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6: t.rindex(");")]))
    for n in want:
        globals()["m_" + n]()
    write_pack("frost")
