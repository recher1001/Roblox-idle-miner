"""
Winterzauber: Weihnachtsbaum, Schlitten, Rentier, Geschenke mit Fallschirm, Schneehaufen.
Aufruf:  cd tools && python blender_winter.py [Name …]  -> docs/js/assets_winter.js
"""
import math, random, sys, os, json
import bpy
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack, wood_col, blob, sweep, two
import blender_haus as Hs
from blender_haus import stab, bewege, stern, kreis

PI = math.pi
TAU = 2 * PI
GOLD, ROT, GRUEN, WEISS, DUNKEL = 0xffc83a, 0xd8202e, 0x1f9a4a, 0xf6f9ff, 0x231a2e
BUNT = (0xff3b4e, 0xffc83a, 0x2f8dff, 0xb35cff, 0x35d06a, 0xff7ac8)
SCHNEE = lambda p, n: mix(lin(0xb4caf0), lin(0xffffff), .55 + .5 * n.y)


def paket(x, y, z, w, h, d, col, band, ry=0, schleife=True):
    k = len(B.parts)
    rb(0, h / 2, 0, w, h, d, min(w, h, d) * .07, 2, col, mat="gloss")
    b = min(w, d) * .11
    cube(-b, -.0, -d / 2 - .03, b, h + .03, d / 2 + .03, band, .01, "gloss")
    cube(-w / 2 - .03, -.0, -b, w / 2 + .03, h + .03, b, band, .01, "gloss")
    if schleife:
        r = min(w, d) * .2
        for s in (-1, 1):
            torus(s * r * 1.05, h + r * .75, 0, r * .8, r * .3, band, "gloss", rot=(PI / 2, s * .3, s * .5), a=16, b=6)
            stab((0, h + .05, 0), (s * r * 1.6, h + .03, r * 1.7), r * .22, band, "gloss", 6)
        ico(r * .45, 2, M(0, h + r * .35, 0), band, "gloss")
    bewege(k, M(x, y, z, 0, ry, 0))


def stange(x, z, ry):
    """Zuckerstange, 5 hoch"""
    k0 = len(B.parts)
    pts = [(0, y * .5, 0) for y in range(8)] + [(1.0 - math.cos(i * PI / 7) * 1.0, 3.6 + math.sin(i * PI / 7) * 1.1, 0) for i in range(1, 8)] + [(2.0, 3.1, 0)]
    fein = []
    for i in range(len(pts) - 1):
        for k in range(6):
            fein.append(tuple(pts[i][j] + (pts[i + 1][j] - pts[i][j]) * k / 6 for j in range(3)))
    fein.append(pts[-1])
    sp = [0]
    for i in range(1, len(fein)):
        sp.append(sp[-1] + math.dist(fein[i], fein[i - 1]))
    def fz(p, n):
        k = min(range(len(fein)), key=lambda i: (fein[i][0] - p.x) ** 2 + (fein[i][1] - p.y) ** 2)
        a = math.atan2(p.z, n.x if fein[k][1] < 3.6 else n.x * .5 + n.y * .5)
        return lin(ROT) if math.sin(sp[k] * 4.2 + a) > 0 else lin(0xffffff)
    sweep(fein, [.3] * len(fein), fz, 14, "gloss")
    torus(0, .9, 0, .36, .14, GRUEN, "gloss", a=16, b=6)
    for s in (-1, 1):
        torus(s * .42, 1.05, .3, .3, .11, GRUEN, "gloss", rot=(PI / 2, 0, s * .4), a=14, b=5)
    ico(.16, 2, M(0, 1.0, .42), GOLD, "metal")
    lathe(0, 0, 0, [(1.0, -.05), (.8, .16), (.4, .3), (0, .34)], SCHNEE, 16, deg=80)
    bewege(k0, M(x, 0, z, 0, ry, 0))


def baum():
    rnd = random.Random(12)
    # Schneehuegel, Stamm
    lathe(0, 0, 0, [(8.6, -.05), (7.6, .16), (5.6, .42), (3, .62), (0, .7)], lambda p, n: mix(lin(0xbdd0f2), lin(0xffffff), smooth(8.6, 5, math.hypot(p.x, p.z)) * .5 + .5), 44, deg=80)
    cyl(0, .3, 0, 1.05, .8, 3.2, 0x6a4426, 14, fn=None)
    # Zweig-Kraenze: viele einzelne Zweige, Spitze haengt, Schnee obenauf
    lagen = 10
    for i in range(lagen):
        t = i / (lagen - 1)
        y = 3.4 + t * 14.0
        r = 6.3 * (1 - t) ** .92 + .75
        n = max(6, int(18 * (1 - t * .68)))
        g0, g1 = lin(0x0c4a26), lin(0x2f9a48)
        for ring in range(2):
            rr = r * (1 - ring * .3)
            for k in range(n):
                a = (k + .5 * (i % 2) + ring * .5) * TAU / n + rnd.uniform(-.08, .08)
                L = rr * rnd.uniform(.9, 1.06)
                w = min(1.15, TAU * rr / n * .72)
                q = len(B.parts)
                h = 1.5 + .5 * (1 - t)
                # Zweig entlang +x: flacher, spitzer Koerper mit gezacktem Rand
                zack = 3
                po = [(0, -w * .35)]
                for z in range(zack):
                    u = (z + 1) / (zack + .4)
                    po += [(L * (u - .06), -w * (1.05 - u * .8)), (L * (u - .02), -w * (.72 - u * .6))]
                po += [(L, 0)]
                for z in reversed(range(zack)):
                    u = (z + 1) / (zack + .4)
                    po += [(L * (u - .02), w * (.72 - u * .6)), (L * (u - .06), w * (1.05 - u * .8))]
                po += [(0, w * .35)]
                f = lambda p, nn, L=L: mix(g0, g1, smooth(.1, 1, math.hypot(p.x, p.z) / max(L, .1)) * .8 + rnd.uniform(0, .2))
                plate(po, -.14, .14, f, "std", M(0, 0, 0, PI / 2, 0, 0))
                bm = B.parts[-1]["bm"]
                for v in bm.verts:
                    u = max(0, v.co.x / L)
                    v.co.y += -h * u ** 1.5 + .22 * (1 - abs(v.co.z) / max(w, .1))
                # Schnee auf der Spitze
                if rnd.random() < (.75 if ring == 0 else .3):
                    s = rnd.uniform(.75, 1.1)
                    ico(.5 * s * min(1, w), 1, M(L * .7, -h * .7 ** 1.5 + .3, 0, 0, 0, -.62, 1.9, .42, 1.05), SCHNEE)
                bewege(q, M(0, y + ring * .55, 0, 0, a, 0))
    cyl(0, 17.4, 0, .75, .05, 2.2, 0x1f7a3a, 10)
    # Kugeln und Lichter, spiralig
    N = 74
    for k in range(N):
        t = (k + .5) / N
        y = 2.9 + t * 14.4
        r = 6.0 * (1 - t) ** .92 + .75
        a = k * 2.399
        x, z = math.cos(a) * r, math.sin(a) * r
        if k % 2:
            R = .46 - t * .16
            c = BUNT[(k // 2) % 6]
            ico(R, 2, M(x, y - .55, z), lambda p, n, c=c: mix(lin(c) * .7, lin(c), .5 + .5 * n.y), "metal" if k % 4 == 1 else "gloss")
            cyl(x, y - .57 + R, z, .1, .1, .14, GOLD, 8, "metal")
        else:
            ico(.22, 1, M(x * 1.02, y - .1, z * 1.02, 0, 0, 0, 1, 1.35, 1), (0xffe9a0, 0xff9a9a, 0xa0d8ff, 0xffe9a0)[(k // 2) % 4], "glow")
    # goldene Girlande
    pts = []
    for k in range(120):
        t = k / 119
        r = 5.95 * (1 - t) ** .92 + .9
        a = t * TAU * 6.2
        pts.append((math.cos(a) * r, 3.0 + t * 14.0 + .25 * math.sin(k * 1.05), math.sin(a) * r))
    sweep(pts, [.13] * 120, GOLD, 4, "metal")
    # Stern
    k0 = len(B.parts)
    plate(stern(1.55, .45), -.28, .28, 0xffd84a, "glow", M(), .1)
    plate(stern(1.0, .45), -.4, .4, 0xfff6c0, "glow", M(), .05)
    bewege(k0, M(0, 20.1, 0))
    # Geschenke darunter
    L = ((5.6, .5, 1.7, 1.5, 1.6, ROT, GOLD), (4.7, 1.25, 1.3, 1.1, 1.3, 0x2f8dff, WEISS), (6.2, 1.75, 1.6, 1.0, 1.4, GRUEN, ROT), (5.4, 2.6, 1.9, 1.9, 1.7, 0xb35cff, GOLD),
         (6.0, 3.6, 1.3, 1.6, 1.3, GOLD, ROT), (5.2, 4.4, 1.7, 1.1, 1.7, 0xff7ac8, WEISS), (6.1, 5.3, 1.5, 1.4, 1.5, 0x35d0c8, ROT))
    for r, a, w, h, d, c, b in L:
        paket(math.cos(a) * r, .3, math.sin(a) * r, w, h, d, c, b, -a + .4)
    for a in (-1.15, -.62, .62, 1.15):
        w = -PI / 2 + a
        stange(math.cos(w) * 10.2, math.sin(w) * 10.2, PI / 2 if a < 0 else -PI / 2)
    finish("wzBaum", 2.4, .62)


def schlitten():
    """faehrt nach +z, Sitz bei y 2.5"""
    r0, r1 = lin(0x9a0f1e), lin(0xe8283a)
    f = lambda p, n: mix(r0, r1, smooth(.8, 4.2, p.y))
    # Seitenwand mit Schwung
    po = [(-3.1, 1.2), (2.2, 1.2), (3.0, 1.6), (3.35, 2.4), (3.3, 3.2), (2.9, 3.55), (2.55, 3.2), (2.2, 2.7), (1.2, 2.45), (0, 2.6), (-1.1, 3.1), (-2.2, 4.1), (-3.1, 4.7), (-3.7, 4.6), (-3.75, 4.0), (-3.5, 2.6)]
    for s in (-1, 1):
        # plate liegt in x/y -> nach z drehen
        plate([(-a, b) for a, b in po], -.14, .14, f, "gloss", M(s * 1.75, 0, 0, 0, PI / 2, 0), .06)
        rand = [(s * 1.75, b, a) for a, b in po[4:15]]
        sweep(rand, [.14] * len(rand), GOLD, 7, "metal")
        plate(stern(.55, .45), -.05, .05, GOLD, "metal", M(s * 1.95, 2.2, -1.9, 0, PI / 2, 0))
        # Kufen
        ku = [(s * 1.6, .25, -3.6), (s * 1.6, .2, 0), (s * 1.6, .2, 3.0), (s * 1.6, .55, 4.2), (s * 1.6, 1.3, 4.75), (s * 1.6, 1.95, 4.45), (s * 1.6, 2.0, 4.0)]
        sweep(ku, [.17] * 7, GOLD, 8, "metal")
        for z in (-2.4, 0, 2.2):
            stab((s * 1.6, .25, z), (s * 1.5, 1.3, z), .13, GOLD, "metal", 7)
    cube(-1.75, 1.15, -3.3, 1.75, 1.45, 2.9, 0x7a0f1a, .05)
    cube(-1.7, 1.3, 2.4, 1.7, 3.0, 2.75, f, .1, "gloss", rot=(.25, 0, 0))
    cube(-1.7, 1.4, -3.6, 1.7, 4.3, -3.3, f, .1, "gloss", rot=(-.12, 0, 0))
    # Sitzbank
    rb(0, 2.05, .1, 3.2, .8, 1.5, .2, 3, 0xf4e2c0)
    rb(0, 3.0, -.75, 3.2, 1.7, .5, .2, 3, 0xf4e2c0, rot=(-.15, 0, 0))
    # Sack mit Geschenken
    ico(1.45, 3, M(0, 2.9, -2.1, 0, 0, 0, 1.05, 1.05, .85), lambda p, n: mix(lin(0x5a3416), lin(0xa06a34), .5 + .5 * n.y))
    torus(0, 4.15, -2.1, .95, .16, 0x7a4a20, a=18, b=6)
    paket(-.55, 4.0, -2.2, .8, .9, .8, 0x2f8dff, GOLD, .4)
    paket(.5, 4.05, -1.9, .85, .75, .8, GRUEN, ROT, -.3)
    paket(.05, 4.5, -2.4, .7, .8, .7, 0xffc83a, ROT, .8)
    # Laternen vorn
    for s in (-1, 1):
        ico(.3, 2, M(s * 1.55, 3.75, 2.95), 0xffe49a, "glow")
        cyl(s * 1.55, 3.95, 2.95, .3, .06, .3, GOLD, 10, "metal")
    finish("wzSchlitten", 1.2, .5)


def ren():
    """Rentier: Koerper ohne Beine, Blick +z, Ruecken bei y 3.3, Huefte y 2.1"""
    b0, b1, hell = lin(0x6a3c1c), lin(0xb87a42), lin(0xf0dcc0)
    f = lambda p, n: mix(mix(b0, b1, .5 + .5 * n.y), hell, smooth(-.35, -.85, n.y))
    lathe(0, 0, 0, [(0, -2.0), (.62, -1.85), (1.0, -1.2), (1.05, -.3), (1.0, .5), (1.05, 1.2), (.8, 1.8), (0, 2.0)], f, 22, deg=80)
    B.parts[-1]["bm"].transform(M(0, 2.55, 0, PI / 2, 0, 0, 1, 1, 1))
    # Hals, Kopf, Schnauze
    sweep([(0, 2.7, 1.3), (0, 3.4, 1.95), (0, 4.2, 2.35)], [.82, .62, .52], f, 14)
    ico(.78, 3, M(0, 4.6, 2.55, 0, 0, 0, .95, .95, 1.08), f)
    ico(.52, 3, M(0, 4.32, 3.2, 0, 0, 0, 1, .85, 1.1), lambda p, n: mix(lin(0xb88a5c), hell, .5 + .4 * n.y))
    ico(.26, 3, M(0, 4.52, 3.76), 0xff2a34, "glow")
    # Brustfell
    for i in range(7):
        a = (i - 3) * .32
        ico(.34, 2, M(math.sin(a) * .62, 2.75 - abs(i - 3) * -.1, 1.75 - abs(i - 3) * .1, .3, 0, 0, .8, 1.3, .6), 0xf4ead8)
    for s in (-1, 1):
        ico(.19, 2, M(s * .5, 4.82, 3.05, 0, s * .4, 0, 1, 1.25, .55), 0xffffff, "gloss")
        ico(.13, 2, M(s * .52, 4.82, 3.13, 0, s * .4, 0, 1, 1.25, .55), 0x1a1018, "gloss")
        ico(.045, 1, M(s * .48, 4.92, 3.2), 0xffffff, "glow")
        ico(.3, 2, M(s * .92, 4.85, 2.3, 0, 0, -s * .5, 1.35, .5, .75), f)
        # Geweih
        A = [(s * .35, 5.2, 2.4), (s * .75, 6.0, 2.1), (s * 1.25, 6.7, 2.0), (s * 1.3, 7.5, 2.3)]
        sweep(A, [.15, .13, .11, .05], 0xe8cfa0, 8)
        for p, q in (((s * .72, 5.95, 2.1), (s * .75, 6.6, 2.75)), ((s * 1.22, 6.65, 2.0), (s * 1.95, 7.1, 1.85)), ((s * 1.0, 6.4, 2.05), (s * .7, 7.2, 1.8))):
            stab(p, q, .1, 0xe8cfa0, "std", 7, .04)
    # Halsband mit Gloeckchen
    torus(0, 3.45, 1.98, .68, .14, ROT, "gloss", rot=(.75, 0, 0), a=22, b=7)
    for i in range(5):
        a = PI / 2 + (i - 2) * .55
        ico(.15, 2, M(math.cos(a) * .72, 3.45 - math.sin(a) * .52 + .1, 1.98 + math.sin(a) * .52), GOLD, "metal")
    # Decke und Sattel
    lathe(0, 0, 0, [(1.08, -.95), (1.14, -.9), (1.14, .8), (1.08, .85)], ROT, 24, "std", deg=60)
    B.parts[-1]["bm"].transform(M(0, 2.55, 0, PI / 2, 0, 0))
    for z in (-.88, .84):
        torus(0, 2.55, z, 1.13, .09, GOLD, "metal", rot=(PI / 2, 0, 0), a=26, b=6)
    lathe(0, 0, 0, [(0, 0), (.72, 0), (.78, .12), (.62, .28), (0, .2)], 0x7a3a1a, 18, deg=70)
    B.parts[-1]["bm"].transform(M(0, 3.58, -.05, 0, 0, 0, .9, 1, 1.15))
    ico(.3, 2, M(0, 3.05, -2.0, .5, 0, 0, .8, 1.2, .9), 0xf4ead8)
    finish("wzRen", .9, .45)
    # Bein, haengt an der Huefte (y 0 = Gelenk, Huf bei -2.1)
    g = lambda p, n: mix(lin(0x5a3216), b1, smooth(-2.0, -.2, p.y))
    sweep([(0, .25, 0), (0, -.7, .05), (0, -1.3, -.05), (0, -1.75, 0)], [.42, .3, .2, .19], g, 10)
    cyl(0, -2.1, .04, .29, .22, .38, 0x2a1a14, 10, "gloss")
    finish("wzRenBein", .6, .3, ground=False)


def geschenke():
    for i, (c, b) in enumerate(((ROT, GOLD), (0x2f8dff, WEISS), (GRUEN, ROT), (0xb35cff, GOLD))):
        paket(0, 0, 0, 1.9, 1.6, 1.9, c, b)
        finish("wzPaket%d" % i, .5, .3)
    # Fallschirm (Schnur-Treffpunkt bei y 0)
    n = 12
    for i in range(n):
        a0, a1 = i * TAU / n, (i + 1) * TAU / n
        c = lin(ROT if i % 2 else 0xffffff)
        ps, R = [], 2.6
        bm = None
        prof = [(0, 1.55), (.9, 1.42), (1.7, 1.02), (2.3, .42), (2.6, -.25)]
        import bmesh
        bm = bmesh.new()
        S = 3
        g = [[bm.verts.new((math.cos(a0 + (a1 - a0) * k / S) * r * (1 - .04 * (0 < k < S)), 3.4 + y + (.12 if 0 < k < S and r > 1 else 0), math.sin(a0 + (a1 - a0) * k / S) * r * (1 - .04 * (0 < k < S)))) for k in range(S + 1)] for r, y in prof[1:]]
        top = bm.verts.new((0, 3.4 + 1.55, 0))
        for k in range(S):
            bm.faces.new((top, g[0][k + 1], g[0][k]))
            for j in range(len(g) - 1):
                bm.faces.new((g[j][k], g[j][k + 1], g[j + 1][k + 1], g[j + 1][k]))
        ret = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.08)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        B.add(bm, lambda p, nn, c=c: c * (.75 + .25 * smooth(3, 5, p.y)), "std", 60)
        stab((math.cos(a0) * 2.58, 3.16, math.sin(a0) * 2.58), (0, 0, 0), .025, 0xf0e8d8, seg=4)
    finish("wzSchirm", .8, .3, ground=False)


def schneezeug():
    # Schneeballhaufen
    rnd = random.Random(4)
    lathe(0, 0, 0, [(2.2, -.05), (1.9, .2), (1.2, .4), (0, .5)], SCHNEE, 24, deg=80)
    for r, y, n, s in ((1.3, .55, 9, .5), (.7, 1.15, 5, .5), (0, 1.75, 1, .52)):
        for i in range(n):
            a = i * TAU / n + y
            ico(s * rnd.uniform(.94, 1.05), 2, M(math.cos(a) * r, y, math.sin(a) * r), SCHNEE)
    finish("wzBaelle", .7, .45)
    Hs.schneemann()
    B.MODELS["wzMann"] = B.MODELS.pop("hsSchnee")


ALL = (baum, schlitten, ren, geschenke, schneezeug)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_winter.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("winter")
