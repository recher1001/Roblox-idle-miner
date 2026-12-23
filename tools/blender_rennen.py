"""
Himmelsrennen: Starttor, Stand am Boden, Turbofeld, Huerde, Wunderkiste, Wolke, Fesselballon.
Aufruf:  cd tools && python blender_rennen.py [Name …]  -> docs/js/assets_rennen.js
"""
import math, random, sys, os, json
import bpy
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack, wood_col, blob, sweep
import blender_haus as Hs
from blender_haus import stab, bewege, stern, kreis

PI = math.pi
TAU = 2 * PI
GOLD, ROT, BLAU, WEISS, DUNKEL, TUERKIS = 0xffc83a, 0xe8323e, 0x2f6fff, 0xffffff, 0x1c1830, 0x1fc8c0
BUNT = (0xff3b4e, 0xffc83a, 0x2f8dff, 0xb35cff, 0x35d06a, 0xff7ac8)


def karo(x0, x1, y0, y1, z, n, m, tief=.12):
    dx, dy = (x1 - x0) / n, (y1 - y0) / m
    for i in range(n):
        for j in range(m):
            cube(x0 + i * dx, y0 + j * dy, z - tief, x0 + (i + 1) * dx, y0 + (j + 1) * dy, z + tief, WEISS if (i + j) % 2 else DUNKEL, 0, "gloss")


def turm(x, h, col):
    cyl(x, -1.2, 0, 1.5, 1.7, 1.6, DUNKEL, 10, "metal")
    lathe(x, 0, 0, [(1.35, .3), (1.35, .9), (.95, 1.3), (.85, h - 1.6), (1.15, h - 1), (1.15, h - .2), (0, h - .2)], lambda p, n: mix(lin(col) * .7, lin(col), smooth(0, h, p.y)), 18, "gloss")
    for k in range(5):
        torus(x, 1.9 + k * (h - 4) / 4, 0, .98, .13, GOLD, "metal", a=20, b=6)
    ico(1.05, 3, M(x, h + .55, 0), GOLD, "metal")


def tor():
    W, H = 10.4, 11.5
    for s, c in ((-1, ROT), (1, BLAU)):
        turm(s * W, H, c)
        # Fahne
        stab((s * W, H + 1.2, 0), (s * W, H + 5.2, 0), .13, 0xe8ecf8, "metal", 7)
        plate([(0, 0), (s * 3.2, -.5), (s * 2.5, -1.1), (s * 3.2, -1.9), (0, -2.2)], -.05, .05, c, "std", M(s * W, H + 5.1, 0))
    # Banner mit Schachbrett
    karo(-W + 1, W - 1, H - 3.6, H - .8, 0, 18, 3, .28)
    for y in (H - 3.75, H - .65):
        cube(-W + .8, y - .16, -.42, W - .8, y + .16, .42, GOLD, .08, "metal")
    for i in range(16):
        x = -W + 1.6 + i * (2 * W - 3.2) / 15
        for z in (-.5, .5):
            ico(.2, 1, M(x, H - .62, z), 0xfff0a0 if i % 2 else 0xff9ad8, "glow")
    # Schild vorn und hinten: Pokal-Stern
    for s in (-1, 1):
        k = len(B.parts)
        cyl(0, 0, .35, 2.5, 2.5, .5, DUNKEL, 32, "gloss", rot=(PI / 2, 0, 0))
        torus(0, 0, .62, 2.4, .24, GOLD, "metal", rot=(PI / 2, 0, 0), a=36, b=7)
        plate(stern(1.75, .5), .6, .95, 0xffdc50, "glow", M(), .08)
        bewege(k, M(0, H - 2.1, 0, 0, 0 if s > 0 else PI, 0))
    finish("rnTor", 1.6, .5, ground=False)


def stand():
    """Startrampe am Boden, Blick nach +z"""
    lathe(0, 0, 0, [(6.2, -.05), (6.2, .25), (5.8, .42), (0, .42)], 0xf0eadc, 40)
    torus(0, .36, 0, 5.95, .16, GOLD, "metal", a=44, b=6)
    for i in range(16):
        a0, a1 = i * TAU / 16, (i + 1) * TAU / 16
        plate([(math.cos(a0) * 2.6, math.sin(a0) * 2.6), (math.cos(a0) * 5.5, math.sin(a0) * 5.5), (math.cos(a1) * 5.5, math.sin(a1) * 5.5), (math.cos(a1) * 2.6, math.sin(a1) * 2.6)], 0, .06, DUNKEL if i % 2 else WEISS, "gloss", M(0, .42, 0, -PI / 2, 0, 0))
    cyl(0, .42, 0, 2.5, 2.5, .1, TUERKIS, 30, "glow")
    plate(stern(1.9, .5), 0, .08, WEISS, "glow", M(0, .55, 0, -PI / 2, 0, 0))
    # Bogen
    for s, c in ((-1, ROT), (1, BLAU)):
        lathe(s * 5.0, .4, -1.2, [(.9, 0), (.9, .4), (.55, .7), (.5, 6.2), (.75, 6.5), (0, 6.5)], lambda p, n, c=c: mix(lin(c) * .7, lin(c), smooth(0, 6, p.y)), 16, "gloss")
        ico(.7, 3, M(s * 5.0, 7.3, -1.2), GOLD, "metal")
    pts = [(math.cos(PI - i * PI / 14) * 5.0, 6.2 + math.sin(i * PI / 14) * 2.6, -1.2) for i in range(15)]
    for i in range(14):
        sweep([pts[i], pts[i + 1]], [.62, .62], WEISS if i % 2 else DUNKEL, 10, "gloss")
    # Pokal obenauf
    k = len(B.parts)
    lathe(0, 0, 0, [(.7, 0), (.7, .25), (.2, .5), (.2, 1.0), (.75, 1.35), (1.05, 2.0), (1.1, 2.7), (.95, 2.7), (.6, 1.6), (0, 1.5)], GOLD, 22, "metal")
    for s in (-1, 1):
        torus(s * 1.15, 2.1, 0, .45, .11, GOLD, "metal", rot=(PI / 2, 0, 0), a=18, b=6)
    bewege(k, M(0, 9.2, -1.2, 0, 0, 0, 1.15))
    # Reifen aus Holz und Hufeisen als Schmuck
    for x, z in ((-5.6, 2.2), (5.6, 2.2)):
        torus(x, .75, z, .55, .28, DUNKEL, "std", a=18, b=8)
        torus(x + .1, 1.25, z, .55, .28, 0x3a3448, "std", a=18, b=8)
    finish("rnStand", 1.3, .5)


def turbo():
    cube(-2.4, -.02, -3.2, 2.4, .1, 3.2, 0x18305a, .06, "metal")
    for i in range(3):
        z = -2.4 + i * 1.85
        plate([(-1.9, z), (0, z + 1.35), (1.9, z), (1.9, z + .75), (0, z + 2.1), (-1.9, z + .75)], 0, .05, (0x40ffd0, 0x9affff, 0xffffff)[i], "glow", M(0, .1, 0, -PI / 2, 0, 0, 1, -1, 1))
    for s in (-1, 1):
        cube(s * 2.4 - .16, 0, -3.2, s * 2.4 + .16, .26, 3.2, GOLD, .05, "metal")
    finish("rnTurbo", .5, .2, ground=False)


def huerde():
    for s in (-1, 1):
        cube(s * 2.35 - .22, 0, -.7, s * 2.35 + .22, .2, .7, DUNKEL, .05, "metal")
        cube(s * 2.35 - .16, .1, -.16, s * 2.35 + .16, 2.1, .16, 0xf4f0e6, .05, "gloss")
        ico(.26, 2, M(s * 2.35, 2.25, 0), 0xff9a2a, "glow")
    n = 8
    for i in range(n):
        x0 = -2.3 + i * 4.6 / n
        for y in (.75, 1.55):
            cube(x0, y - .24, -.13, x0 + 4.6 / n, y + .24, .13, ROT if (i + (y > 1)) % 2 else WEISS, .02, "gloss")
    finish("rnHuerde", .6, .3, ground=False)


def kiste():
    rb(0, 0, 0, 2.1, 2.1, 2.1, .3, 3, 0x8a4aff, mat="gloss")
    for a in (-1, 1):
        for b in (-1, 1):
            for r in ((0, 0, 0), (PI / 2, 0, 0), (0, 0, PI / 2)):
                k = len(B.parts)
                cube(a * .98 - .13, -1.0, b * .98 - .13, a * .98 + .13, 1.0, b * .98 + .13, GOLD, .05, "metal")
                bewege(k, M(0, 0, 0, *r))
    for r in ((0, 0, 0), (0, PI / 2, 0), (0, PI, 0), (0, -PI / 2, 0), (PI / 2, 0, 0), (-PI / 2, 0, 0)):
        k = len(B.parts)
        plate(stern(.68, .5), 1.04, 1.14, 0xffe45a, "glow", M(), .02)
        bewege(k, M(0, 0, 0, *r))
    finish("rnKiste", .5, .25, ground=False)


def wolke():
    rnd = random.Random(3)
    f = lambda p, n: mix(lin(0xb8cbea), lin(0xffffff), smooth(-.7, .5, n.y))
    for x, y, z, r in ((0, 0, 0, 3.2), (3.1, -.4, .5, 2.4), (-3.2, -.3, -.4, 2.5), (1.4, -.2, -2.2, 2.1), (-1.5, -.3, 2.1, 2.2), (5.2, -.9, 0, 1.5), (-5.3, -.8, .3, 1.6)):
        ico(r, 3, M(x, y, z, 0, 0, 0, 1, .72, 1), f)
    finish("rnWolke", 2, .3, ground=False)


def ballon():
    """Fesselballon mit Korb, 13 hoch, Mitte des Ballons bei y 9"""
    n = 12
    prof = [(1.0, 4.4), (2.2, 5.6), (3.4, 7.4), (3.9, 9.4), (3.6, 11.3), (2.6, 12.8), (1.2, 13.6), (0, 13.8)]
    def f(p, nn):
        i = int((math.atan2(p.z, p.x) + PI) / TAU * n) % n
        c = lin((ROT, WEISS, GOLD, WEISS)[i % 4])
        return c * (.72 + .28 * smooth(4, 12, p.y))
    lathe(0, 0, 0, prof, f, 48, "gloss", deg=70)
    torus(0, 9.3, 0, 3.92, .16, BLAU, "gloss", a=48, b=6)
    torus(0, 4.4, 0, 1.0, .12, GOLD, "metal", a=20, b=6)
    for a in range(4):
        w = a * PI / 2 + PI / 4
        stab((math.cos(w) * 1.0, 4.4, math.sin(w) * 1.0), (math.cos(w) * .95, 1.7, math.sin(w) * .95), .05, 0x6a4426, seg=5)
    lathe(0, 0, 0, [(.85, 0), (1.05, .2), (1.2, 1.6), (1.05, 1.6), (.9, .3), (0, .25)], lambda p, n: mix(lin(0x7a4a20), lin(0xc08a48), .5 + .5 * math.sin(p.y * 14)), 18)
    torus(0, 1.65, 0, 1.13, .13, 0x5a3416, a=20, b=6)
    finish("rnBallon", 1.6, .35, ground=False)


ALL = (tor, stand, turbo, huerde, kiste, wolke, ballon)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_rennen.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("rennen")
