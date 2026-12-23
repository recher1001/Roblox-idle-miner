"""
Modelle für das Gebiet Dino-Vulkan (docs/js/zvulkan.js).
Aufruf:  python blender_vulkan.py [Name ...]     -> docs/js/assets_vulkan.js
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Euler, Matrix, Vector, noise
import blender_assets as B
from blender_assets import add, cube, cyl, lathe, ico, remeshed, rb, blob, sweep, torus, plate, chunk, eye, bark_col, finish, write_pack, lin, mix, smooth, nz, M

CLAW = 0xfff0c8
DARK = lin(0x2a2430)
LAVA, GLUT = lin(0xff5a12), lin(0xffc83a)
WOOD = bark_col(0x6b4427, 0xa9743f)


def skin(top, bot, y0, y1, spot=None, f=1.5, thr=.62):
    """Haut: Bauch hell, Rücken kräftig, dazu Flecken"""
    a, b = lin(bot), lin(top)
    s = lin(spot) if spot is not None else None

    def c(p, n):
        k = smooth(y0, y1, p.y + n.y * .5)
        o = mix(a, b, k) * (.93 + .14 * nz(p, 2.2, 3))
        if s is not None:
            o = mix(o, s, smooth(thr, thr + .1, nz(p, f, 9)) * k * .85)
        return o
    return c


def magma(y0=0, y1=8):
    """Dunkler Stein mit glühenden Rissen"""
    def c(p, n):
        d = noise.voronoi(Vector((p.x * .5, p.y * .5, p.z * .5)))[0]
        k = (1 - smooth(.02, .13, d[1] - d[0])) * smooth(.38, .55, nz(p, .55, 2))
        base = mix(DARK, lin(0x5a4a56), .5 * nz(p, 1.4) + .5 * max(0, n.y))
        return mix(base, mix(LAVA, GLUT, k * k), k)
    return c


def claws(xs, y, z, r=.16, h=.5):
    for x in xs:
        cyl(x, y, z, r, .0, h, CLAW, 6, "metal", rot=(math.pi / 2 + .35, 0, 0), deg=60)


def ridge(pts, col, mat, w=.3):
    """Rückenplatten: [(y, z, höhe, neigung)]"""
    for y, z, h, rx in pts:
        m = M(0, y, z, rx, math.pi / 2, 0)
        plate([(-h * .62, 0), (-h * .2, h * .8), (h * .05, h * 1.08), (h * .5, h * .5), (h * .62, 0)], -w / 2, w / 2, col, mat, m, 0, 20)


# ---------------------------------------------------------------- T-Rex (normal und aus Magma)
def rex(pre, colf, spine, smat, eyes, tris, saddle=False):
    """colf(y0, y1): Haut mit hellem Bauch unter y0 und voller Farbe ab y1 (je Teil eigene Höhe)"""
    col = colf(4.2, 6.2)
    add(remeshed([(0, 4.6, -.5, 1.95, .98), (0, 5.4, .8, 1.85, .98), (0, 6.0, 1.7, 1.5, 1), (0, 6.9, 2.35, 1.15, 1), (0, 7.7, 2.7, .95, 1), (0, 4.6, -2.0, 1.35, .95), (0, 4.65, -2.9, 1.05, .95)], .2, tris, .05, 1.1, 3), col, "std", 180)
    for s in (-1, 1):  # kleine Arme
        sweep([(s * 1.35, 5.5, 1.9), (s * 1.75, 4.95, 2.4), (s * 1.6, 4.7, 3.05)], [.42, .32, .22], col, 8)
        for q in (-.13, .13):
            cyl(s * 1.6 + q, 4.72, 3.15, .1, 0, .42, CLAW, 5, "metal", rot=(math.pi / 2 + .5, 0, 0), deg=60)
    ridge([(8.45, 2.0, .9, -.75), (7.7, 1.35, 1.1, -.7), (7.0, .4, 1.25, -.4), (6.55, -.7, 1.2, -.1), (6.0, -1.8, 1.0, .1), (5.6, -2.7, .8, .2)], spine, smat)
    if saddle:
        B.saddle(6.55, .25, 1.05, 0x2a4ab8)
    finish(pre + "Body", 2.6, .6, False, .35)
    # Kopf: Drehpunkt im Nacken
    col = colf(-.1, .75)
    add(remeshed([(0, .55, .3, 1.3, .95), (0, .75, .9, 1.2, .8), (0, .5, 1.9, 1.02, .78), (0, .45, 2.75, .88, .72)], .16, int(tris * .6), .03, 1.3, 5), col, "std", 180)
    for s in (-1, 1):
        eye(s * .92, 1.15, 1.15, .36, (s * .75, .1, .75), eyes)
        rb(s * .88, 1.58, 1.12, .75, .3, .95, .13, 1, spine if smat != "glow" else 0x3a2c34, rot=(.12, s * .3, -s * .28))
        ico(.13, 1, M(s * .34, .92, 3.38, 0, 0, 0, 1, .8, .7), 0x2a1a1a)
        for i in range(5):
            cyl(s * (.78 - i * .05), .12, 1.35 + i * .42, .14, 0, .42, 0xffffff, 5, "metal", rot=(math.pi, 0, 0), deg=60)
    for x in (-.4, 0, .4):
        cyl(x, .1, 3.35 - abs(x) * .2, .13, 0, .38, 0xffffff, 5, "metal", rot=(math.pi, 0, 0), deg=60)
    finish(pre + "Head", 1.8, .55, False, .4)
    col = colf(-.3, 1.2)
    add(remeshed([(0, -.3, .5, .85, .55), (0, -.32, 1.4, .8, .45), (0, -.3, 2.3, .7, .42)], .14, int(tris * .25), .02, 1.3, 6), col, "std", 180)
    rb(0, -.02, 1.6, .9, .16, 1.9, .07, 2, 0xe8566a)
    for s in (-1, 1):
        for i in range(4):
            cyl(s * (.62 - i * .05), -.12, 1.3 + i * .42, .11, 0, .34, 0xffffff, 5, "metal", deg=60)
    finish(pre + "Jaw", 1.2, .5, False, .4)
    # Schwanz: Drehpunkt am Ansatz
    col = colf(-.7, .5)
    add(remeshed([(0, 0, 0, 1.08, .95), (0, .05, -1.1, .88, .95), (0, .2, -2.2, .68, .95), (0, .45, -3.2, .5, .95), (0, .8, -4.1, .34, 1), (0, 1.15, -4.8, .22, 1)], .14, int(tris * .4), .03, 1.2, 7), col, "std", 180)
    ridge([(.9, -.6, .7, .15), (.85, -1.6, .62, .2), (.8, -2.6, .5, .25), (.95, -3.5, .4, .35)], spine, smat)
    finish(pre + "Tail", 1.8, .5, False, .4)
    # Bein: Drehpunkt an der Hüfte
    col = colf(-9, -4)
    add(remeshed([(0, -.4, 0, 1.12, 1.1), (0, -1.5, .15, .82, 1), (0, -2.5, -.35, .55, 1.1), (0, -3.3, -.45, .46, 1.1), (0, -4.0, .0, .6, .55), (0, -4.05, .75, .62, .5)], .15, int(tris * .4), .03, 1.2, 8), col, "std", 180)
    claws((-.36, 0, .36), -4.12, 1.2, .17, .55)
    finish(pre + "Leg", 1.8, .5, False, .4)


def m_reit():
    """Dinos mit Sattel zum Reiten: Sattel als eigenes Teil, T-Rex ohne die mittleren Platten"""
    B.saddle(4.86, .1, 1.2, 0xd83a6a)
    finish("dTriSat", 1.2, .5, False, .45)
    col = skin(0x35a86a, 0xf2e6a8, 4.2, 6.2, 0x1f7a56)
    add(remeshed([(0, 4.6, -.5, 1.95, .98), (0, 5.4, .8, 1.85, .98), (0, 6.0, 1.7, 1.5, 1), (0, 6.9, 2.35, 1.15, 1), (0, 7.7, 2.7, .95, 1), (0, 4.6, -2.0, 1.35, .95), (0, 4.65, -2.9, 1.05, .95)], .2, 1500, .05, 1.1, 3), col, "std", 180)
    for s in (-1, 1):
        sweep([(s * 1.35, 5.5, 1.9), (s * 1.75, 4.95, 2.4), (s * 1.6, 4.7, 3.05)], [.42, .32, .22], col, 8)
        for q in (-.13, .13):
            cyl(s * 1.6 + q, 4.72, 3.15, .1, 0, .42, CLAW, 5, "metal", rot=(math.pi / 2 + .5, 0, 0), deg=60)
    ridge([(8.45, 2.0, .9, -.75), (5.9, -1.9, .8, .1), (5.6, -2.7, .7, .2)], 0xffa52a, "metal")
    B.saddle(6.75, -.2, 1.5, 0x2a4ab8)
    finish("dRexSat", 2.6, .6, False, .35)


def m_rex():
    rex("dRex", lambda a, b: skin(0x35a86a, 0xf2e6a8, a, b, 0x1f7a56), 0xffa52a, "metal", 0x2a1a10, 1700)


def m_magmarex():
    rex("dMag", lambda a, b: magma(), 0xff7a1a, "glow", 0xc02a00, 2300)


# ---------------------------------------------------------------- Triceratops
def m_tri():
    col = skin(0x5a8ae0, 0xf0e2c0, 1.6, 3.6, 0x3a5ab8, 1.2)
    add(remeshed([(0, 3.1, -.9, 1.75, .92), (0, 3.3, .6, 1.8, .92), (0, 3.2, 1.7, 1.4, .92), (0, 2.9, -2.5, 1.0, .9), (0, 2.6, -3.5, .65, .9), (0, 2.3, -4.4, .38, .9)], .18, 1500, .04, 1.1, 2), col, "std", 180)
    finish("dTriBody", 2.4, .55, True, .35)
    col = skin(0x5a8ae0, 0xf0e2c0, -.7, .5, 0x3a5ab8, 1.2)
    add(remeshed([(0, .2, .9, 1.2, .95), (0, -.05, 1.9, .95, .9), (0, -.25, 2.7, .62, .9)], .15, 800, .03, 1.2, 4), col, "std", 180)
    # Nackenschild
    n = 18
    pts = [(math.cos(i / (n - 1) * math.pi * 1.16 - .25) * 2.35 * (1.06 if i % 2 else .97), math.sin(i / (n - 1) * math.pi * 1.16 - .25) * 2.35 * (1.06 if i % 2 else .97)) for i in range(n)]
    plate(pts, -.16, .16, lambda p, nn: mix(lin(0xffb84a), lin(0xe8503a), smooth(.9, 2.3, math.hypot(p.x, p.y - .6))), "std", M(0, .75, .1, -.42), 0, 40)
    for i in range(1, n - 1, 2):
        ico(.2, 1, M(pts[i][0], .75 + pts[i][1] * .91, .1 - pts[i][1] * .41), 0xfff0c8, "metal")
    for s in (-1, 1):
        sweep([(s * .62, 1.0, 1.35), (s * .78, 1.7, 2.1), (s * .8, 2.05, 3.0), (s * .74, 2.2, 3.7)], [.3, .25, .15, .02], 0xfff0c8, 9, "metal")
        eye(s * .98, .55, 1.55, .27, (s, .05, .55), 0x2a1a10)
    cyl(0, .35, 2.75, .27, 0, .95, CLAW, 8, "metal", rot=(.45, 0, 0), deg=60)
    cyl(0, -.45, 2.95, .42, .06, .62, 0x4a3a3a, 9, "std", rot=(math.pi / 2 + .55, 0, 0), deg=70)
    finish("dTriHead", 1.6, .5, False, .4)
    cyl(0, -2.0, 0, .5, .62, 2.1, skin(0x5a8ae0, 0xf0e2c0, -9, -4, 0x3a5ab8, 1.2), 12, deg=70)
    blob(0, -2.0, .08, .62, .5, 0x3a5ab8, 2)
    for x in (-.28, 0, .28):
        ico(.17, 1, M(x, -2.12, .58), CLAW, "metal")
    finish("dTriLeg", 1.2, .4, False, .45)


# ---------------------------------------------------------------- Langhals
def m_bra():
    col = skin(0x8a6ad8, 0xf4dcc8, 6.2, 9.5, 0x6a48b8, .55)
    add(remeshed([(0, 9.0, -2.6, 3.9, .92), (0, 9.3, .4, 4.1, .92), (0, 9.6, 3.0, 3.4, .95), (0, 11.0, 5.0, 2.2, 1)], .4, 1500, .06, .5, 2), col, "std", 180)
    finish("dBraBody", 5, .5, True, .4)

    # Hals: Drehpunkt am Ansatz (0,11.2,5)
    ncol = skin(0x8a6ad8, 0xf4dcc8, -20, 2, 0x6a48b8, .55)
    P = [(0, 0, 0), (0, 2.6, 1.5), (0, 5.6, 2.5), (0, 8.8, 3.0), (0, 11.8, 3.3), (0, 14.4, 3.9)]
    bl = []
    for i in range(len(P) - 1):
        for k in range(3):
            t = (i + k / 3) / (len(P) - 1)
            a, b = P[i], P[i + 1]
            bl.append((0, a[1] + (b[1] - a[1]) * k / 3, a[2] + (b[2] - a[2]) * k / 3, 2.15 - 1.15 * t ** .7, 1))
    bl += [(0, 14.7, 4.3, 1.3, .9), (0, 14.6, 5.4, 1.12, .8), (0, 14.4, 6.4, .95, .75)]
    add(remeshed(bl, .27, 1500, .04, .6, 5), ncol, "std", 180)
    for s in (-1, 1):
        eye(s * 1.0, 15.25, 4.75, .36, (s, .1, .5), 0x2a1a10)
        ico(.12, 1, M(s * .38, 14.85, 7.18), 0x4a2a5a)
        ico(.3, 1, M(s * .95, 14.35, 5.6, 0, 0, 0, .5, .7, 1), 0xff9ab0)
    torus(0, 14.0, 6.15, .72, .06, 0x4a2a5a, "std", (0, 0, 0), 20, 5, .08, .42)
    for i in range(9):  # Zacken im Nacken
        t = i / 9
        k = t * (len(P) - 1)
        a, b = P[int(k)], P[int(k) + 1]
        f = k - int(k)
        r = 2.15 - 1.15 * t ** .7
        cyl(0, a[1] + (b[1] - a[1]) * f + r * .35, a[2] + (b[2] - a[2]) * f - r * .86, .42, 0, 1.05, 0xffb02a, 5, "metal", rot=(-1.05, 0, 0), deg=30)
    finish("dBraNeck", 3, .45, False, .45)

    P = [(0, 0, 0, 2.5), (0, -.5, -2.4, 2.0), (0, -1.4, -5, 1.5), (0, -2.8, -7.6, 1.05), (0, -4.0, -10.2, .72), (0, -4.6, -12.8, .45), (0, -4.4, -15, .22)]
    add(remeshed([(p[0] + (q[0] - p[0]) * k / 3, p[1] + (q[1] - p[1]) * k / 3, p[2] + (q[2] - p[2]) * k / 3, p[3] + (q[3] - p[3]) * k / 3, .95) for p, q in zip(P, P[1:]) for k in range(3)], .24, 900, .03, .6, 6), skin(0x8a6ad8, 0xf4dcc8, -9, 1, 0x6a48b8, .55), "std", 180)
    finish("dBraTail", 3, .4, False, .45)
    P = [(0, 1.0, .1, 1.6), (0, -.8, .15, 1.75), (0, -2.8, .1, 1.5), (0, -5.0, 0, 1.25), (0, -7.0, .05, 1.3)]
    add(remeshed([(0, p[1] + (q[1] - p[1]) * k / 4, p[2] + (q[2] - p[2]) * k / 4, p[3] + (q[3] - p[3]) * k / 4, 1) for p, q in zip(P, P[1:]) for k in range(4)], .26, 600, .03, .6, 9), skin(0x7a5ac8, 0x9a7ae0, -8, 1), "std", 180)
    blob(0, -7.5, .15, 1.55, .5, 0x6a48b8, 2)
    for x in (-.75, 0, .75):
        ico(.38, 1, M(x, -7.75, 1.35), CLAW, "metal")
    finish("dBraLeg", 3, .4, False, .45)


# ---------------------------------------------------------------- Flugsaurier
def m_pter():
    col = skin(0xe8703a, 0xffe2b0, .1, .9, 0xc04a2a, 1.4)
    add(remeshed([(0, .5, 0, .85, .8), (0, .6, .9, .75, .8), (0, .5, -1.0, .6, .8), (0, 1.0, 1.7, .5, .95), (0, 1.35, 2.3, .62, .85)], .13, 800, .03, 1.3, 2), col, "std", 180)
    cyl(0, 1.32, 2.6, .42, .03, 2.3, 0xffb84a, 10, "metal", rot=(math.pi / 2 + .06, 0, 0), deg=60)
    cyl(0, 1.12, 2.55, .32, .03, 1.95, 0xe89a2a, 10, "metal", rot=(math.pi / 2 + .12, 0, 0), deg=60)
    sweep([(0, 1.65, 2.2), (0, 2.1, 1.5), (0, 2.35, .7)], [.32, .24, .04], 0xc04a2a, 8)
    for s in (-1, 1):
        eye(s * .46, 1.6, 2.5, .2, (s, .1, .6), 0x2a1a10)
        sweep([(s * .4, .1, -.9), (s * .45, -.2, -1.7), (s * .45, -.15, -2.3)], [.2, .13, .09], 0xe89a2a, 6)
    finish("dPteBody", 1.6, .5, False, .45)
    bone = 0xc04a2a
    for sd in (1, -1):
        bm = bmesh.new()
        A = [(0, 0, .5), (1.9, .35, 1.1), (3.4, .3, .7), (6.4, -.1, -1.5)]
        E = [(0, 0, -1.2), (1.7, .05, -1.15), (3.3, .05, -1.3), (6.4, -.1, -1.5)]
        va = [bm.verts.new((x, y + sd * .035, z)) for x, y, z in A]
        ve = [bm.verts.new((x, y + sd * .035, z)) for x, y, z in E[:3]]
        for i in range(2):
            bm.faces.new((va[i], va[i + 1], ve[i + 1], ve[i]))
        bm.faces.new((va[2], va[3], ve[2]))
        add(bm, lambda p, n: mix(lin(0xffc070), lin(0xe8703a), smooth(.5, 5, p.x)), "std", 60, .4)
    sweep([(0, 0, .5), (1.9, .35, 1.1), (3.4, .3, .7), (6.4, -.1, -1.5)], [.2, .17, .13, .03], bone, 7)
    finish("dPteWing", 1.4, .3, False, .55)


# ---------------------------------------------------------------- Raptorling
def m_rap():
    col = skin(0xff8a3a, 0xffeab8, 1.6, 2.6, 0xc8482a, 1.9, .56)
    add(remeshed([(0, 2.1, -.2, .92, .95), (0, 2.5, .6, .8, 1), (0, 3.1, 1.0, .52, 1), (0, 3.75, 1.25, .82, .9), (0, 3.55, 2.0, .58, .72), (0, 2.1, -1.2, .55, .95), (0, 2.2, -2.0, .36, .95), (0, 2.4, -2.8, .2, .95)], .13, 1500, .03, 1.4, 2), col, "std", 180)
    for s in (-1, 1):
        eye(s * .58, 4.0, 1.65, .3, (s * .7, .05, .8), 0x1a5a2a)
        sweep([(s * .62, 2.6, 1.0), (s * .85, 2.2, 1.35), (s * .75, 2.05, 1.7)], [.2, .15, .1], col, 6)
        cyl(s * .75, 2.05, 1.72, .08, 0, .25, CLAW, 5, "metal", rot=(math.pi / 2 + .4, 0, 0))
        ico(.07, 1, M(s * .2, 3.75, 2.52), 0x4a1a10)
        for i in range(2):
            cyl(s * (.3 - i * .06), 3.28, 2.1 + i * .22, .07, 0, .17, 0xffffff, 5, "metal", rot=(math.pi, 0, 0))
    for i, (y, z, h) in enumerate(((4.5, .95, .55), (4.05, .55, .5), (3.25, .15, .5), (3.0, -.5, .45), (2.7, -1.1, .4))):
        cyl(0, y - .12, z, .2, 0, h + .15, 0x2ac8b0, 4, "metal", rot=(-.7, 0, 0), deg=20)
    finish("dRapBody", 2, .55, True, .38)
    col = skin(0xff8a3a, 0xffeab8, -9, -4, 0xc8482a, 1.9, .56)
    sweep([(0, 0, 0), (0, -.6, .25), (0, -1.15, -.15), (0, -1.7, .05)], [.45, .32, .2, .2], col, 8)
    blob(0, -1.78, .22, .3, .5, 0xc8482a, 1, sz=1.5)
    claws((-.16, .16), -1.82, .55, .09, .28)
    finish("dRapLeg", 1, .4, False, .45)


# ---------------------------------------------------------------- Eier, Nest, Knochen
def m_dinoei():
    def egg(c):
        c.y *= 1.3 if c.y > 0 else 1.05
        c.x *= 1 - .16 * max(0, c.y)
        c.z *= 1 - .16 * max(0, c.y)

    def col(p, n):
        d = noise.voronoi(Vector((p.x * 1.5, p.y * 1.5, p.z * 1.5 + 4)))[0][0]
        return mix(lin(0x2ab8a0), lin(0xfff4d8), smooth(.28, .36, d))
    ico(1, 3, M(0, 1.05, 0), col, "gloss", fn=egg)
    finish("dEi", 1.4, .4, True, .5)


def m_nest():
    rnd = random.Random(5)
    for k in range(3):
        R = 3.6 - k * .35
        for i in range(17):
            a = i / 17 * 6.283 + k * .2
            cyl(math.cos(a) * R - math.sin(a) * 1.0, .32 + k * .42, math.sin(a) * R + math.cos(a) * 1.0, .24, .17, 2.1, WOOD, 6, rot=(math.pi / 2 + rnd.uniform(-.14, .14), -a + math.pi + rnd.uniform(-.25, .25), 0), deg=60)
    lathe(0, 0, 0, [(3.5, .1), (3.3, .75), (2.0, .5), (0, .4)], lambda p, n: mix(lin(0xb88a3a), lin(0xe8c870), nz(p, 2.5)), 18)
    finish("dNest", 1.6, .6)


BONE_A, BONE_B = lin(0xc8b490), lin(0xfff6e0)


def bone(p, n):
    return mix(BONE_A, BONE_B, .45 + .4 * n.y + .3 * nz(p, 1.2))


def m_bones():
    """Riesen-Gerippe zum Durchlaufen (Länge entlang z)"""
    for i in range(13):
        z = -17 + i * 2.75
        y = 10.4 + 1.2 * math.sin(i / 12 * 3.14)
        rb(0, y, z, 1.35, 1.15, 1.7, .4, 2, bone, deg=70)
        cyl(0, y + .3, z - .2, .38, .16, 1.5, bone, 6, rot=(-.4, 0, 0), deg=60)
    for i in range(7):
        z = -10.6 + i * 3.3
        w = 5.4 + 1.6 * math.sin((i + .6) / 7 * 3.14)
        for s in (-1, 1):
            sweep([(s * .4, 10.9, z), (s * w * .7, 10.6, z + .1), (s * w, 7.4, z + .4), (s * w * .98, 3.6, z + .7), (s * w * .72, .0, z + 1.0), (s * w * .66, -1.2, z + 1.05)], [.5, .52, .5, .42, .34, .3], bone, 8)
    finish("dBones", 5, .45, True, .45)
    # Schädel
    add(remeshed([(0, 2.7, 0, 2.3, .85), (0, 2.5, 2.2, 1.9, .75), (0, 2.2, 4.2, 1.6, .7), (0, 2.1, 5.6, 1.25, .7)], .25, 900, .05, .7, 2), bone, "std", 60)
    add(remeshed([(0, .55, 1.0, 1.7, .35), (0, .55, 3.0, 1.45, .32), (0, .6, 4.9, 1.15, .32)], .22, 400, .03, .7, 4), bone, "std", 60)
    for s in (-1, 1):
        ico(.72, 2, M(s * 1.72, 3.35, 1.1, 0, 0, 0, .6, 1, 1.1), 0x2a1c18)
        ico(.3, 1, M(s * .6, 2.75, 6.2), 0x2a1c18)
        for i in range(6):
            cyl(s * (1.75 - i * .12), 1.45, 1.6 + i * .78, .24, 0, .85, 0xffffff, 6, "metal", rot=(math.pi, 0, 0), deg=60)
            cyl(s * (1.45 - i * .1), .8, 1.95 + i * .74, .2, 0, .6, 0xffffff, 6, "metal", deg=60)
    finish("dSkull", 3, .55, True, .4)


# ---------------------------------------------------------------- Steine
def hexa(x, z, r, h, y0, col, a=0):
    cyl(x, y0, z, r * 1.02, r, h - y0, col, 6, "std", rot=(0, a, 0), bev=.07, deg=30)


def basalt(p, n):
    c = mix(lin(0x2e2a38), lin(0x5c566c), .55 * nz(p, 1.3, 2) + .45 * max(0, n.y))
    return mix(c, lin(0x7a8a4a), smooth(.8, .95, n.y) * smooth(.5, .75, nz(p, .8, 7)) * .5)


def m_basalt():
    """Gruppe aus Sechseck-Säulen"""
    rnd = random.Random(8)
    R = .92
    for q in range(-3, 4):
        for r in range(-3, 4):
            x, z = R * 1.75 * (q + r / 2), R * 1.52 * r
            d = math.hypot(x, z)
            if d > 4.2:
                continue
            hexa(x, z, R, max(.7, 7.4 - d * 1.5 + rnd.uniform(-.9, .9)), -1.2, basalt, math.pi / 6)
    finish("dBasalt", 2.5, .6)


def m_stein():
    """Trittstein auf der Lava: Oberkante bei y=0"""
    cyl(0, -1.5, 0, 1.7, 2.35, 1.5, lambda p, n: mix(mix(LAVA, GLUT, .4), basalt(p, n) * 1.25, smooth(-1.25, -.7, p.y + .3 * nz(p, 2))), 7, bev=.16, deg=30, cuts=2)
    finish("dStein", 1.2, .3, False, .6)


def m_glutfels():
    """Fels mit glühenden Rissen"""
    def c(p, n):
        d = noise.voronoi(Vector((p.x * .8, p.y * .8, p.z * .8)))[0]
        k = (1 - smooth(.02, .1, d[1] - d[0])) * smooth(2.4, .2, p.y)
        return mix(basalt(p, n), mix(LAVA, GLUT, k), k)
    chunk(0, 1.0, 0, 1.7, 1.45, 1.5, 5, 420, c)
    finish("dGlut", 1.6, .5)


def m_geysir():
    """Sinterbecken mit Schlot, in der Mitte offen"""
    col = lambda p, n: mix(mix(lin(0xe08a4a), lin(0xf8f0dc), smooth(.1, 1.0, p.y + .3 * nz(p, 1.4))), lin(0xffc85a), smooth(.6, .8, nz(p, .9, 5)) * .5)
    lathe(0, 0, 0, [(4.4, -.6), (4.1, .25), (3.7, .5), (3.4, .42), (2.6, .55), (2.2, 1.0), (1.75, 1.45), (1.35, 1.5), (1.1, 1.2), (1.0, .4)], col, 22, deg=60)
    lathe(0, .42, 0, [(1.05, 0), (0, 0)], 0x3ad8e0, 14, "gloss")
    lathe(0, .5, 0, [(3.5, 0), (2.6, .0)], 0x4ae0e0, 22, "gloss")
    finish("dGeysir", 1.4, .5)


def m_opal():
    """Feueropal zum Sammeln"""
    bm = bmesh.new()
    n = 7
    R = [(0, .0), (.62, .75), (.8, 1.25), (.42, 1.85), (0, 2.05)]
    rings = [[bm.verts.new((math.cos(i / n * 6.283 + k * .45) * r, y, math.sin(i / n * 6.283 + k * .45) * r)) for i in range(n)] if r else [bm.verts.new((0, y, 0))] for k, (r, y) in enumerate(R)]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j])); bm.faces.new((a[i], b[j], b[i]))
    add(bm, lambda p, n: mix(mix(lin(0xff3a5a), lin(0xffc83a), smooth(.2, 1.9, p.y)), lin(0x5affd8), smooth(.35, .8, n.x * .6 + n.z * .5) * .8), "glow", 5)
    finish("dOpal", 1, .1, False)


# ---------------------------------------------------------------- Pflanzen und Lager
def m_farn():
    """Riesenfarn"""
    rnd = random.Random(3)
    for i in range(11):
        a = i / 11 * 6.283 + rnd.uniform(-.2, .2)
        L = rnd.uniform(3.6, 4.8)
        for sd in (0,):
            bm = bmesh.new()
            pts = []
            for k in range(6):
                t = k / 5
                w = .62 * math.sin(t * 2.6 + .35) * (1 if k < 5 else .1)
                y = 3.4 * math.sin(t * 2.15) * L / 4.2
                pts.append((bm.verts.new((t * L, y + .16, -w)), bm.verts.new((t * L, y - .02, 0)), bm.verts.new((t * L, y + .16, w))))
            for p, q in zip(pts, pts[1:]):
                bm.faces.new((p[0], q[0], q[1], p[1])); bm.faces.new((p[1], q[1], q[2], p[2]))
            bmesh.ops.transform(bm, matrix=M(0, .2, 0, 0, a, 0), verts=bm.verts[:])
            add(bm, lambda p, n: mix(lin(0x2a7a2e), lin(0xa8e04a), smooth(.5, 4.4, math.hypot(p.x, p.z)) * .8 + .2 * nz(p, 2)), "std", 60, .7, nfn=lambda c, n: Vector((c.x * .12, 1, c.z * .12)).normalized())
    blob(0, .3, 0, .55, .9, 0x6b4427, 1)
    finish("dFarn", 2.5, .45, True, .45)


def m_blume():
    """Feuerblume"""
    sweep([(0, 0, 0), (.1, 1.1, 0), (0, 2.2, .1)], [.13, .1, .1], 0x4a9a3a, 6)
    for i in range(3):
        a = i * 2.1
        ico(.6, 1, M(math.cos(a) * .55, .35, math.sin(a) * .55, 0, -a, .5, 1, .12, .5), 0x5ab84a)
    for k, (n, r, t) in enumerate(((7, .75, .55), (6, .5, 1.0))):
        for i in range(n):
            a = i / n * 6.283 + k * .4
            ico(.42, 1, M(math.cos(a) * r * .75, 2.3 + k * .22, math.sin(a) * r * .75, 0, -a, t, 1.15, .22, .7), lambda p, n: mix(lin(0xff3a2a), lin(0xffb02a), smooth(.7, .1, math.hypot(p.x, p.z))), "std")
    ico(.26, 1, M(0, 2.55, 0), 0xffe25a, "glow")
    finish("dBlume", 1, .35, True, .5)


def m_zelt():
    """Forscherzelt mit Sonnendach"""
    can = lambda p, n: mix(lin(0xc89a58), lin(0xf4dca4), .5 + .4 * n.y + .2 * nz(p, 1.5))
    for s in (-1, 1):
        plate([(-4.2, 0), (4.2, 0), (4.2, 5.4), (-4.2, 5.4)], -.09, .09, can, "std", M(s * 3.4, .1, 0, 0, s * math.pi / 2, 0) @ M(0, 0, 0, -.69), 0, 30)
    plate([(-3.35, 0.1), (3.35, .1), (0, 4.2)], -.08, .08, can, "std", M(0, 0, -4.05), 0, 30)
    for s in (-1, 1):
        plate([(s * 3.35, .1), (s * 1.3, .1), (0, 4.2)], -.08, .08, can, "std", M(0, 0, 4.0), 0, 30)
    cyl(0, 4.35, -4.7, .15, .15, 9.4, WOOD, 7, rot=(math.pi / 2, 0, 0))
    for x in (-3.4, 3.4):
        for z in (4.4, 8.4):
            cyl(x, 0, z, .16, .13, 5.0, WOOD, 7)
    plate([(-3.9, 0), (3.9, 0), (3.9, 4.8), (-3.9, 4.8)], -.07, .07, lambda p, n: lin(0xe8503a) if int((p.x + 20) / 1.3) % 2 else lin(0xfff0d0), "std", M(0, 5.05, 4.0, math.pi / 2 - .06), 0, 30)
    finish("dZelt", 3, .6)


def m_tisch():
    """Forschertisch mit Karte, Lupe und Knochen"""
    cube(-2.2, 2.0, -1.2, 2.2, 2.3, 1.2, WOOD, .06)
    for x in (-1.9, 1.9):
        for z in (-.9, .9):
            cube(x - .16, 0, z - .16, x + .16, 2.0, z + .16, WOOD, .04)
    cube(-1.6, 2.3, -.9, .5, 2.34, .8, lambda p, n: mix(lin(0xf4e2b0), lin(0x5aa8d8) if nz(p, 1.3) > .62 else lin(0xe0c080), smooth(.45, .55, nz(p, 1.7, 3))), .01)
    torus(1.2, 2.45, -.3, .4, .07, 0xe0a828, "metal", a=18, b=6)
    ico(.36, 2, M(1.2, 2.45, -.3, 0, 0, 0, 1, .15, 1), 0xbff0ff, "gloss")
    cyl(1.45, 2.42, 0, .08, .08, .8, 0x6b4427, 6, rot=(math.pi / 2, .7, 0))
    for s in (-1, 1):
        for q in (-.12, .12):
            ico(.17, 1, M(1.2 + s * .55, 2.42, .8 + q), bone)
    cyl(.65, 2.42, .8, .1, .1, 1.1, bone, 7, rot=(0, 0, -math.pi / 2))
    finish("dTisch", 1.4, .55)


def m_fackel():
    cyl(0, 0, 0, .2, .26, 4.6, WOOD, 7, deg=60)
    lathe(0, 4.4, 0, [(.24, 0), (.62, .55), (.66, .85), (.5, .8), (0, .5)], 0x4a4450, 10, "metal")
    ico(.42, 1, M(0, 5.0, 0, 0, 0, 0, 1, .5, 1), 0xffa52a, "glow")
    for y in (1.2, 3.6):
        torus(0, y, 0, .25, .07, 0xe8c870, "std", a=12, b=5)
    finish("dFackel", 1.2, .4)


def m_bombe():
    """Lavabrocken im Flug"""
    ico(1, 2, M(), magma(), "std", 40, fn=lambda c: c.__iadd__(noise.noise_vector(c * 1.3) * .3))
    finish("dBombe", 1, .1, False)


ALL = [k[2:] for k in list(globals()) if k.startswith("m_")]
if __name__ == "__main__":
    want = sys.argv[1:] or ALL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_vulkan.js")
    if want != ALL and os.path.exists(path):
        t = open(path).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6: t.rindex(");")]))
    for n in want:
        globals()["m_" + n]()
    write_pack("vulkan")
