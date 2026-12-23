"""
Farben-Party: schwebende Buehne, Bodenplatte, Farbwuerfel und Regenbogen-Tor.
Aufruf:  cd tools && python blender_party.py [Name …]  -> docs/js/assets_party.js
"""
import math, random, sys, os, json
import bpy
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack, wood_col, blob
from blender_haus import stab, bewege, stern, kreis

PI = math.pi
TAU = 2 * PI
GOLD, DUNKEL, LILA, NACHT = 0xffc83a, 0x2a2140, 0x6a3ad8, 0x3a2a6a
# dieselben sechs Farben wie in party.js
F6 = (0xff3b4e, 0xffd21f, 0x35c94a, 0x2f8dff, 0xff7ac8, 0xff8a1e)
H = 18.4        # halbe Spielflaeche (8 x 8 Platten zu 4.6)


def ballon(x, y, z, r, col, seil):
    prof = [(0, -1.28 * r), (.12 * r, -1.2 * r), (.45 * r, -.85 * r), (.82 * r, -.38 * r), (1.0 * r, .12 * r), (.9 * r, .6 * r), (.6 * r, .94 * r), (.25 * r, 1.1 * r), (0, 1.13 * r)]
    a, b = lin(col), lin(0xffffff)
    lathe(x, y, z, prof, lambda p, n: mix(a * .82, mix(a, b, .28), smooth(y - r, y + r, p.y)), 18, "gloss")
    cyl(x, y - 1.42 * r, z, .2 * r, .06 * r, .2 * r, col, 8, "gloss")
    stab((x, y - 1.4 * r, z), seil, .035, 0xf4efe4, seg=4)


def buehne():
    # Rahmen um die Spielflaeche: vier Balken mit runder Lippe
    R, W = H + .1, 3.0
    def rahmen(y0, y1, a, b, col, bev, mat="std"):
        cube(-b, y0, a, b, y1, b, col, bev, mat)
        cube(-b, y0, -b, b, y1, -a, col, bev, mat)
        cube(-b, y0, -a, -a, y1, a, col, bev, mat)
        cube(a, y0, -a, b, y1, a, col, bev, mat)
    rahmen(-1.9, -.02, R, R + W, lambda p, n: mix(lin(NACHT), lin(LILA), smooth(-1.9, 0, p.y)), .22)
    rahmen(-.1, .12, R + .05, R + .5, GOLD, .06, "metal")
    rahmen(-.1, .1, R + W - .45, R + W - .05, GOLD, .06, "metal")
    # bunte Felder auf dem Rand
    n = 14
    for s in range(4):
        k0 = len(B.parts)
        for i in range(n):
            x = -(R + 1.3) + (i + .5) * 2 * (R + 1.3) / n
            cube(x - 1.05, -.06, R + .75, x + 1.05, .07, R + W - .7, F6[(i + s * 2) % 6], .05, "gloss")
        bewege(k0, M(0, 0, 0, 0, s * PI / 2, 0))
    # Lampen aussen herum
    for s in range(4):
        k0 = len(B.parts)
        for i in range(18):
            x = -(R + W) + (i + .5) * 2 * (R + W) / 18
            ico(.24, 1, M(x, -.95, R + W + .06), 0xffe79a if i % 2 else 0xffffff, "glow")
        bewege(k0, M(0, 0, 0, 0, s * PI / 2, 0))
    # offener Rost unter der Flaeche: nur Traeger, damit man durchfaellt
    for i in range(5):
        x = -H + i * H / 2
        cube(x - .16, -6.2, -H - 1, x + .16, -5.8, H + 1, DUNKEL, 0, "metal")
    for s in (-1, 1):
        for t in (-1, 1):
            stab((s * (H + 1.6), -1.8, t * (H + 1.6)), (s * (H - .5), -6, t * (H - .5)), .3, DUNKEL, "metal", 6)
    # vier Tuerme mit Lautsprechern und Stern
    for ci, (s, t) in enumerate(((1, 1), (1, -1), (-1, -1), (-1, 1))):
        k0 = len(B.parts)
        col = F6[ci]
        cube(-1.35, 0, -1.35, 1.35, .5, 1.35, GOLD, .1, "metal")
        for a in (-1, 1):
            for b in (-1, 1):
                cube(a * 1.0 - .13, .5, b * 1.0 - .13, a * 1.0 + .13, 9.4, b * 1.0 + .13, DUNKEL, .03, "metal")
        for q in range(4):
            y = .8 + q * 2.15
            for a in (-1, 1):
                stab((-1, y, a), (1, y + 2.0, a), .07, DUNKEL, "metal", 5)
                stab((a, y, -1), (a, y + 2.0, 1), .07, DUNKEL, "metal", 5)
        for y in (2.4, 5.0):
            rb(0, y + 1.1, 0, 2.5, 2.3, 2.3, .28, 2, 0x1c1630, mat="gloss")
            torus(0, y + 1.1, 1.18, .78, .12, col, "gloss", rot=(PI / 2, 0, 0), a=22, b=6)
            ico(.62, 2, M(0, y + 1.1, 1.1, 0, 0, 0, 1, 1, .35), 0x4a4266, "gloss")
            ico(.24, 1, M(0, y + 1.1, 1.32, 0, 0, 0, 1, 1, .5), col, "glow")
        cube(-1.4, 9.3, -1.4, 1.4, 9.75, 1.4, GOLD, .1, "metal")
        plate(stern(1.75, .5), -.28, .28, 0xffe27a, "glow", M(0, 11.4, 0), .06)
        bewege(k0, M(s * (H + 1.65), 0, t * (H + 1.65), 0, math.atan2(-s, -t), 0))
        # Ballonbuendel daneben
        rnd = random.Random(ci)
        for i in range(6):
            if t > 0:
                a = math.atan2(s, t) + (i - 2.5) * .34
                q = H + 8.6 + (i % 2) * 2.6
                x, z = math.sin(a) * q * 1.26, math.cos(a) * q * 1.26
            else:
                # hinten seitlich, damit der Balkon frei bleibt
                x, z = s * (H + 9.5 + (i % 2) * 4.2), -(H - 9.5) + (i - 2.5) * 3.3
            ballon(x, 7.5 + rnd.uniform(0, 5.5), z, 1.75 + rnd.uniform(0, .5), F6[(ci + i) % 6], (s * (H + 2.9), -.6, t * (H + 2.9)))
    # Zuschauer-Balkon hinten (-z)
    z0, z1 = -(H + 11.2), -(H + 3.1)
    cube(-13, 1.7, z0, 13, 2.6, z1, lambda p, n: mix(lin(NACHT), lin(LILA), smooth(1.7, 2.6, p.y)), .2)
    for i in range(13):
        for j in range(4):
            x, z = -12.5 + i * 1.925, z0 + .35 + j * 1.86
            cube(x, 2.56, z, x + 1.85, 2.66, z + 1.78, 0xefe6ff if (i + j) % 2 else 0xcdb8ff, .04, "gloss")
    for i in range(3):
        cube(-9 + i * 9 - .4, -1.6, z1 - .4, -9 + i * 9 + .4, 1.8, z1 + .4, DUNKEL, .06)
    # Gelaender: vorn mit Luecke, hinten und an den Seiten hoch
    def gel(xa, za, xb, zb, h, col):
        d = math.hypot(xb - xa, zb - za)
        m = max(1, round(d / 2.2))
        for i in range(m + 1):
            x, z = xa + (xb - xa) * i / m, za + (zb - za) * i / m
            cyl(x, 2.6, z, .13, .13, h, 0xfff2d8, 8)
            ico(.2, 1, M(x, 2.62 + h, z), GOLD, "metal")
        stab((xa, 2.55 + h * .9, za), (xb, 2.55 + h * .9, zb), .1, col, "gloss", 6)
        stab((xa, 2.55 + h * .45, za), (xb, 2.55 + h * .45, zb), .07, col, "gloss", 6)
    gel(-12.8, z1 - .25, -4, z1 - .25, 1.5, F6[4])
    gel(4, z1 - .25, 12.8, z1 - .25, 1.5, F6[4])
    gel(-12.8, z0 + .25, -12.8, z1 - .25, 2.3, F6[3])
    gel(12.8, z0 + .25, 12.8, z1 - .25, 2.3, F6[3])
    gel(-12.8, z0 + .25, -3.4, z0 + .25, 2.3, F6[1])
    gel(3.4, z0 + .25, 12.8, z0 + .25, 2.3, F6[1])
    # Stufe in der Luecke
    cube(-3.6, .1, z1 - .1, 3.6, 1.35, z1 + 1.5, 0x8a5ae8, .1)
    # Rutsche nach unten (Ausgang) hinten in der Mitte
    n = 14
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        f = lambda t: (2.6 - 9 * t * t, z0 - t * 11)
        (ya, za), (yb, zb) = f(t0), f(t1)
        cube(-2.1, min(ya, yb) - .3, zb - .1, 2.1, max(ya, yb) + .02, za + .1, F6[i % 6], .02, "gloss")
        for s in (-1, 1):
            stab((s * 2.2, ya + .5, za), (s * 2.2, yb + .5, zb), .24, 0xfff2d8, "gloss", 6)
    # zwei Fahnenbaenke und Pokal auf dem Balkon
    for s in (-1, 1):
        cube(s * 10.4 - 1.5, 2.66, z0 + 1, s * 10.4 + 1.5, 3.5, z0 + 2.3, 0xff7ac8 if s > 0 else 0x2f8dff, .25, "gloss")
    lathe(-6.9, 2.66, z0 + 1.7, [(0, 0), (.95, 0), (.95, .35), (.35, .6), (.28, 1.3), (.75, 1.75), (1.05, 2.9), (.95, 2.95), (.6, 1.95), (0, 1.8)], GOLD, 18, "metal")
    for s in (-1, 1):
        torus(-6.9 + s * 1.05, 4.95, z0 + 1.7, .42, .1, GOLD, "metal", a=14, b=6)
    # kleine Propeller unten
    for s, t in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        x, z = s * (H + 1.6), t * (H + 1.6)
        cyl(x, -4.1, z, 1.3, 1.5, 2.2, DUNKEL, 16, "gloss", bev=.1)
        torus(x, -4.1, z, 1.5, .16, GOLD, "metal", a=20, b=6)
        cyl(x, -4.6, z, .55, 1.05, .6, 0x7ae8ff, 14, "glow")
    finish("fpBuehne", 1.6, .5, ground=False)


def platte():
    rb(0, -.45, 0, 4.44, .9, 4.44, .26, 2, lambda p, n: mix(lin(0x9a9a9a), lin(0xffffff), smooth(-.8, -.1, p.y)), mat="std")
    finish("fpPlatte", .5, .2, ground=False)


def wuerfel():
    """Rahmen des Farbwuerfels, die vier leuchtenden Seiten kommen vom Spiel"""
    s = 3.1
    for a in (-1, 1):
        for b in (-1, 1):
            rb(a * s, 0, b * s, .7, 6.9, .7, .2, 2, GOLD, mat="metal")
            rb(a * s, b * s, 0, .7, .7, 6.4, .2, 2, GOLD, mat="metal")
            rb(0, a * s, b * s, 6.4, .7, .7, .2, 2, GOLD, mat="metal")
            for c in (-1, 1):
                ico(.52, 2, M(a * s, c * s, b * s), 0xfff2a0, "glow")
    rb(0, 0, 0, 5.7, 5.7, 5.7, .1, 1, 0x1c1630)
    cube(-3, 3.1, -3, 3, 3.5, 3, LILA, .1)
    # Propeller oben
    cyl(0, 3.4, 0, .5, .35, 2.0, DUNKEL, 12, "metal")
    ico(.6, 2, M(0, 5.6, 0, 0, 0, 0, 1, .7, 1), F6[0], "gloss")
    for i in range(3):
        k0 = len(B.parts)
        rb(2.0, 0, 0, 3.6, .14, .8, .06, 1, F6[1 + i], mat="gloss", rot=(.25, 0, 0))
        bewege(k0, M(0, 5.35, 0, 0, i * TAU / 3, 0))
    finish("fpWuerfel", 1.0, .4, ground=False)


def tor():
    """Regenbogen-Tor am Marktplatz, Blick nach +z"""
    lathe(0, 0, 0, [(5.6, 0), (5.6, .28), (5.2, .4), (0, .4)], 0xf4efe4, 36)
    # Tortenstuecke in sechs Farben
    for i in range(6):
        a0, a1 = i * TAU / 6 + .03, (i + 1) * TAU / 6 - .03
        pts = [(math.cos(a0 + (a1 - a0) * k / 8) * 4.7, math.sin(a0 + (a1 - a0) * k / 8) * 4.7) for k in range(9)]
        pts = [(math.cos(a0 + (a1 - a0) / 2) * .5, math.sin(a0 + (a1 - a0) / 2) * .5)] + pts
        plate(pts, .36, .5, F6[i], "gloss", M(0, 0, 0, -PI / 2, 0, 0))
    torus(0, .45, 0, 4.95, .16, GOLD, "metal", a=40, b=6)
    # Regenbogen
    cols = (F6[0], F6[5], F6[1], F6[2], F6[3], F6[4])
    for i, c in enumerate(cols):
        torus(0, .4, -2.4, 5.5 - i * .52, .3, c, "gloss", rot=(-PI / 2, 0, 0), a=56, b=8, a0=0, a1=.5)
    # Wolken an den Fuessen
    rnd = random.Random(4)
    for s in (-1, 1):
        for i in range(9):
            a = i * 2.4
            blob(s * 4.2 + math.cos(a) * 1.2 * (i % 3) * .6, .55 + (i % 3) * .5, -2.4 + math.sin(a) * .9, .72 + rnd.uniform(0, .35), .85, lambda p, n: mix(lin(0xc8dcff), lin(0xffffff), smooth(.2, 1.4, p.y)), 2)
    # Farbeimer
    for x, z, c, r in ((-6.6, .8, F6[3], .2), (6.5, .4, F6[0], -.15), (6.9, 2.2, F6[1], .1)):
        k0 = len(B.parts)
        lathe(0, 0, 0, [(0, 0), (.62, 0), (.78, 1.25), (.84, 1.25), (.84, 1.38), (.7, 1.38), (.68, 1.16), (0, 1.16)], 0xd8dce8, 18, "metal")
        cyl(0, 1.1, 0, .69, .69, .1, c, 18, "gloss")
        rb(0, .62, .74, .3, .8, .1, .05, 1, c, mat="gloss")
        blob(.2, .02, 1.15, .5, .12, c, 2, "gloss", 1.5, 1)
        torus(0, 1.3, 0, .8, .04, 0x8a90a0, "metal", rot=(PI / 2 - .5, 0, 0), a=18, b=5, a0=0, a1=.5)
        bewege(k0, M(x, 0, z, 0, r, 0))
    # Stern oben
    plate(stern(1.1, .5), -.22, .22, 0xffe27a, "glow", M(0, 6.9, -2.4), .05)
    finish("fpTor", 1.5, .55)


def maschine():
    """Zaubermaschine: drei gleiche Pets hinein, ein goldenes heraus. Blick nach +z"""
    lathe(0, 0, 0, [(4.7, 0), (4.7, .3), (4.35, .46), (0, .46)], 0xf4efe4, 40)
    lathe(0, .44, 0, [(3.9, 0), (3.9, .5), (3.6, .66), (0, .66)], LILA, 36, "gloss")
    torus(0, .95, 0, 3.86, .14, GOLD, "metal", a=44, b=6)
    for i in range(20):
        a = (i + .5) * TAU / 20
        ico(.17, 1, M(math.cos(a) * 4.5, .44, math.sin(a) * 4.5), 0xfff2a0 if i % 2 else 0xff9ad8, "glow")
    # Bauch: dickes Ei
    a, b, c = lin(0x7a2fe0), lin(0xb35cff), lin(0xff8ae0)
    prof = [(0, 0), (2.0, 0), (2.75, .7), (3.05, 1.7), (2.95, 2.8), (2.5, 3.9), (1.75, 4.8), (.9, 5.3), (0, 5.45)]
    lathe(0, 1.0, 0, prof, lambda p, n: mix(mix(a, b, smooth(1, 3.6, p.y)), c, smooth(3.4, 6.4, p.y)), 36, "gloss")
    for y, r in ((1.95, 2.92), (4.45, 2.82)):
        torus(0, y, 0, r, .15, GOLD, "metal", a=40, b=6)
    for i in range(12):
        w = i * TAU / 12
        if abs(math.atan2(math.sin(w - PI / 2), math.cos(w - PI / 2))) > .6:
            ico(.16, 1, M(math.cos(w) * 3.08, 3.2, math.sin(w) * 3.08), GOLD, "metal")
    # Tuer mit Rutsche
    cyl(0, 2.75, 2.45, 1.55, 1.55, .9, 0x1c1030, 30, "std", rot=(PI / 2, 0, 0))
    torus(0, 2.75, 2.92, 1.6, .28, GOLD, "metal", rot=(PI / 2, 0, 0), a=34, b=8)
    for i in range(10):
        w = i * TAU / 10
        ico(.15, 1, M(math.cos(w) * 1.6, 2.75 + math.sin(w) * 1.6, 3.2), 0xffffff if i % 2 else 0xffe27a, "glow")
    for i in range(6):
        t0, t1 = i / 6, (i + 1) / 6
        ya, yb = 1.5 - 1.45 * t0 ** .8, 1.5 - 1.45 * t1 ** .8
        cube(-1.15, min(ya, yb) - .1, 2.9 + t0 * 2.5, 1.15, max(ya, yb) + .06, 2.9 + t1 * 2.5 + .04, F6[i], .03, "gloss")
    for s in (-1, 1):
        stab((s * 1.25, 1.75, 2.9), (s * 1.25, .35, 5.4), .16, GOLD, "metal", 8)
    # Pfote ueber der Tuer
    k0 = len(B.parts)
    ico(.5, 2, M(0, 0, 0, 0, 0, 0, 1.15, .95, .4), 0xffffff, "gloss")
    for x, y in ((-.62, .42), (-.24, .78), (.24, .78), (.62, .42)):
        ico(.24, 2, M(x, y, 0, 0, 0, 0, .9, 1.15, .6), 0xffffff, "gloss")
    bewege(k0, M(0, 4.95, 2.32, -.62, 0, 0, 1.05))
    # drei Trichter
    for x, y, z, col in ((-2.7, 5.9, .1, F6[4]), (0, 7.5, -.4, F6[1]), (2.7, 5.9, .1, F6[3])):
        if x:
            stab((x * .62, 4.6, z), (x, y + .1, z), .46, 0xd8dce8, "metal", 14)
        else:
            stab((0, 6.0, z), (0, y + .1, z), .46, 0xd8dce8, "metal", 14)
        k = lin(col)
        lathe(x, y, z, [(.42, 0), (.6, .25), (1.45, 1.35), (1.55, 1.42), (1.35, 1.42), (.5, .5), (0, .45)], lambda p, n, k=k: mix(k * .75, mix(k, lin(0xffffff), .15), smooth(.0, 1.3, p.y - y) if p.y >= y else 0), 26, "gloss")
        torus(x, y + 1.4, z, 1.46, .12, GOLD, "metal", a=28, b=6)
    # Auspuff hinten und Hebel
    stab((-1.7, 4.4, -1.9), (-2.2, 6.6, -2.6), .3, 0x8a90a8, "metal", 12)
    torus(-2.22, 6.7, -2.62, .34, .1, GOLD, "metal", rot=(.3, 0, .2), a=16, b=6)
    stab((3.0, 3.0, -.9), (4.0, 3.9, -.9), .13, 0xd8dce8, "metal", 8)
    ico(.36, 2, M(4.1, 4.0, -.9), F6[0], "gloss")
    # drei Startplaetze davor
    for x, z, col in ((-4.6, 7.0, F6[4]), (0, 8.2, F6[1]), (4.6, 7.0, F6[3])):
        lathe(x, 0, z, [(1.5, 0), (1.5, .16), (1.3, .24), (0, .24)], 0xf4efe4, 24)
        cyl(x, .26, z, 1.15, 1.15, .08, col, 24, "gloss")
        plate(stern(.62, .5), 0, .05, 0xffffff, "gloss", M(x, .3, z, -PI / 2, 0, 0))
    finish("fpMaschine", 1.4, .5)


def rad():
    n = 10
    pts = []
    for i in range(n):
        for d, r in ((-.32, 1.0), (-.2, 1.32), (.2, 1.32), (.32, 1.0)):
            w = (i + d) * TAU / n
            pts.append((math.cos(w) * r, math.sin(w) * r))
    plate(pts, -.2, .2, GOLD, "metal", M(), .05)
    cyl(0, 0, .22, .5, .5, .12, F6[0], 18, "gloss", rot=(PI / 2, 0, 0))
    for i in range(5):
        w = i * TAU / 5
        cyl(math.cos(w) * .74, math.sin(w) * .74, .21, .13, .13, .06, 0x8a5a10, 10, "metal", rot=(PI / 2, 0, 0))
    finish("fpRad", .6, .3, ground=False)


ALL = (buehne, platte, wuerfel, tor, maschine, rad)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_party.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("party")
