"""
Bilder für Shop, Items und Rebirth: kleine 3D-Gegenstände, Blick von vorn (+z).
Aufruf:  cd tools && python blender_shop.py [Name …]  -> docs/js/assets_shop.js
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack

TAU = 2 * math.pi
add = B.add
GOLD, GOLD2 = 0xffc83a, 0xe08a12


def stern(r, q=.45, n=5, d=math.pi / 2):
    return [(math.cos(i * math.pi / n + d) * r * (1 if i % 2 == 0 else q), math.sin(i * math.pi / n + d) * r * (1 if i % 2 == 0 else q)) for i in range(2 * n)]


def kreis(r, n=24, x=0, y=0):
    return [(x + math.cos(i / n * TAU) * r, y + math.sin(i / n * TAU) * r) for i in range(n)]


def muenze(m, r=.42):
    """Münze, Achse z"""
    plate(kreis(r, 26), -.06, .06, GOLD2, "metal", m, .03)
    plate(kreis(r * .8, 26), -.075, .075, GOLD, "metal", m, .02)
    plate(stern(r * .5), -.1, .1, 0xffe27a, "metal", m, .015)


def buendel(m, dx=1.5, dy=.42, dz=.8):
    """Geldbündel"""
    n = len(B.parts)
    rb(0, 0, 0, dx, dy, dz, .05, 1, lambda p, n: mix(lin(0x3da653), lin(0xd9f0c8), .55 if abs(n.y) < .5 and int((p.y + 9) * 26) % 2 else 0))
    rb(0, 0, 0, dx * .24, dy * 1.07, dz * 1.04, .04, 1, 0xf4e2ae)
    plate(kreis(dz * .2, 16, dx * .33, 0), dy * .48, dy * .55, 0xc9f2b8, "std", M(0, 0, 0, -math.pi / 2), .01)
    plate(kreis(dz * .2, 16, -dx * .33, 0), dy * .48, dy * .55, 0xc9f2b8, "std", M(0, 0, 0, -math.pi / 2), .01)
    plate(kreis(dz * .17, 16, 0, 0), dy * .5, dy * .6, 0x2f8a44, "std", M(0, 0, 0, -math.pi / 2), .01)
    for p in B.parts[n:]:
        p["bm"].transform(m)


def sh_geld():
    for x, y, z, r in ((-.75, .22, 0, .06), (.8, .22, .05, -.08), (0, .65, -.03, .03)):
        buendel(M(x, y, z, 0, r, 0))
    buendel(M(.02, 1.08, 0, 0, -.12, 0))
    muenze(M(-.95, .42, .62, -.2, .25, 0), .42)
    muenze(M(.1, .38, .74, -.25, -.1, .3), .38)
    muenze(M(1.05, .4, .6, -.15, -.35, 0), .4)
    finish("shGeld", .7, .4)


def sh_tempo():
    # großer goldener Blitz mit Rand
    p = [(-.15, 1.25), (.75, 1.25), (.3, .32), (.85, .32), (-.5, -1.35), (-.12, -.22), (-.75, -.22)]
    c = (sum(a for a, b in p) / 7, sum(b for a, b in p) / 7)
    gr = [(c[0] + (a - c[0]) * 1.17, c[1] + (b - c[1]) * 1.13) for a, b in p]
    plate(gr, -.2, .12, 0x2b4fc8, "gloss", None, .06)
    plate(p, -.1, .3, lambda q, n: mix(lin(0xff9a12), lin(0xfff07a), smooth(-1.2, 1.1, q.y)), "gloss", None, .07)
    for x, y, r in ((-1.15, .7, .12), (1.2, -.5, .15), (1.15, .95, .09), (-1.05, -.95, .1)):
        plate(stern(r * 1.6, .32, 4), -.04, .06, 0xfff6c0, "glow", M(x, y, 0), .01)
    finish("shTempo", .6, .3, False, .6)


def sh_koffer():
    br, br2 = lin(0x9a5a2a), lin(0x6e3a16)
    rb(0, .3, 0, 2.3, .6, 1.4, .1, 2, lambda p, n: mix(br, br2, smooth(.2, .8, nz(p, 5, 2)) * .5))
    cube(-1.05, .5, -.6, 1.05, .63, .6, 0x3a1c10, .02)
    # Deckel offen nach hinten
    m = M(0, .6, -.68, -.35)
    n = len(B.parts)
    rb(0, .66, -.08, 2.3, 1.32, .3, .1, 2, lambda p, n: mix(br, br2, smooth(.2, .8, nz(p, 5, 6)) * .5))
    cube(-1.02, .12, .04, 1.02, 1.2, .1, 0xc23a48, .02)
    for x in (-1.08, 1.08):
        for y in (.08, 1.24):
            rb(x, y, -.08, .24, .24, .36, .05, 1, GOLD, None, "metal")
    for q in B.parts[n:]:
        q["bm"].transform(m)
    for x in (-1.08, 1.08):
        for z in (-.6, .6):
            for y in (.08, .5):
                rb(x, y, z, .24, .22, .24, .05, 1, GOLD, None, "metal")
    for x in (-.6, .6):
        rb(x, .42, .72, .26, .3, .08, .03, 1, GOLD, None, "metal")
    torus(0, .32, .74, .22, .05, 0x4a2410, "std", rot=(math.pi / 2, 0, 0), a=16, b=6)
    for i, (x, z, y, r) in enumerate(((-.62, -.2, .72, .05), (.1, -.22, .74, -.07), (.72, -.2, .72, .12), (-.35, .22, .78, -.1), (.42, .24, .8, .08), (0, -.05, 1.08, .3))):
        buendel(M(x, y, z, 0, r, 0, .5, .6, .62))
    muenze(M(-.85, .82, .35, -.5, .2, 0), .24)
    muenze(M(.95, .82, .36, -.6, -.3, 0), .24)
    finish("shKoffer", .8, .5)


def sh_glueck():
    def herz(k):
        out = []
        for i in range(28):
            t = i / 28 * TAU
            out.append((16 * math.sin(t) ** 3 / 17 * k, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * k + k * .98))
        return out[::-1]
    for i in range(4):
        m = M(0, .35, 0) @ Matrix.Rotation(i * math.pi / 2 + math.pi / 4, 4, "Z")
        g = lambda p, n: mix(lin(0x7ee04a), lin(0x1d9a3c), smooth(.1, 1.15, (p - Vector((0, .35, 0))).length))
        plate(herz(.62), -.09, .1, g, "gloss", m @ M(0, 0, 0, -.12), .06)
        plate([(-.03, .1), (.03, .1), (.012, .95), (-.012, .95)], .1, .16, 0xc8f59a, "gloss", m @ M(0, 0, 0, -.12), .01)
    for i in range(7):
        t = i / 7
        cyl(.05 + .34 * t * t, .3 - t * 1.45, -.06, .07, .065, .25, 0x2f9a3a, 8)
    ico(.1, 2, M(0, .35, .13), 0xf2ffb0, "gloss")
    for x, y, r in ((-1.15, 1.35, .12), (1.25, 1.1, .1), (-1.2, -.7, .09)):
        plate(stern(r * 1.6, .32, 4), -.04, .06, 0xfff6c0, "glow", M(x, y, 0), .01)
    finish("shGlueck", .6, .35, False, .6)


def sh_rad():
    cols = [0xff5a5a, 0xffb52e, 0x5fd35a, 0x3fb4f5, 0xb06af0, 0xff7ac0, 0xffd84a, 0x35c9b0]
    c = Vector((0, 1.35, 0))
    m = Matrix.Translation(c)
    plate(kreis(1.22, 40), -.16, .06, GOLD2, "metal", m, .04)
    for i in range(8):
        a0, a1 = i / 8 * TAU, (i + 1) / 8 * TAU
        plate([(0, 0)] + [(math.cos(a0 + (a1 - a0) * q / 4) * 1.06, math.sin(a0 + (a1 - a0) * q / 4) * 1.06) for q in range(5)], .04, .12, cols[i], "gloss", m)
        a = (a0 + a1) / 2
        plate(stern(.16), .12, .17, 0xffffff, "std", m @ M(math.cos(a) * .72, math.sin(a) * .72, 0), .01)
    torus(0, 0, 0, 1.12, .1, GOLD, "metal", rot=(0, 0, 0), a=40, b=8)
    B.parts[-1]["bm"].transform(m @ Matrix.Rotation(math.pi / 2, 4, "X"))
    for i in range(16):
        a = i / 16 * TAU
        ico(.06, 1, m @ M(math.cos(a) * 1.13, math.sin(a) * 1.13, .1), 0xfff3b0, "glow")
    ico(.24, 2, m @ M(0, 0, .12, 0, 0, 0, 1, 1, .6), GOLD, "metal")
    plate([(-.2, .32), (.2, .32), (0, -.2)], .1, .26, 0xf03a3a, "gloss", m @ M(0, 1.16, 0), .04)
    for s in (-1, 1):
        cube(-.12, -.75, -.5, .12, .75, -.24, 0x8a4f24, .04, rot=(0, 0, s * .42))
        B.parts[-1]["bm"].transform(M(s * .42, .4, 0))
    rb(0, .02, -.3, 1.9, .24, .7, .08, 1, 0x6e3a16)
    finish("shRad", .7, .35)


def sh_schluessel():
    # Ring mit drei Dietrichen
    torus(0, 1.25, 0, .5, .09, GOLD, "metal", rot=(math.pi / 2, 0, 0), a=30, b=8)
    for i, (a, c, c2) in enumerate(((.5, 0xffd44e, 0xe8961a), (0, 0xdfe8f2, 0x8fa2b8), (-.5, 0xffa24e, 0xb8541a))):
        m = M(math.sin(-a) * -.42, 1.25 - math.cos(a) * .42, .02 + .1 * (i == 1)) @ Matrix.Rotation(a, 4, "Z")
        n = len(B.parts)
        lp = [(0, -.22)]
        plate(kreis(.27, 20, 0, -.18), -.07, .07, c, "metal", None, .03)
        plate(kreis(.13, 16, 0, -.18), -.09, .09, c2, "metal", None, .01)
        rb(0, -1.05, 0, .15, 1.35, .13, .04, 1, c, None, "metal")
        for j, (y, w) in enumerate(((-1.62, .34), (-1.4, .22), (-1.2, .3))[: 3 if i != 1 else 2]):
            rb(.06 + w / 2, y, 0, w, .13, .11, .03, 1, c, None, "metal")
        torus(0, -.42, 0, .1, .045, c2, "metal", a=14, b=6)
        for q in B.parts[n:]:
            q["bm"].transform(m)
    finish("shPick", .6, .3, False, .6)


def sh_rauch():
    ico(.78, 3, M(0, .78, 0), lambda p, n: mix(lin(0x2b3346), lin(0x5b6a8a), smooth(-.4, .9, n.y)), "gloss")
    torus(0, .78, 0, .78, .06, 0x6fd8ff, "glow", a=36, b=6)
    cyl(0, 1.5, 0, .22, .2, .2, 0xb8c2d0, 14, "metal", bev=.03)
    for i in range(6):
        t = i / 6
        cyl(.02 + .26 * t * t, 1.68 + t * .42, 0, .04, .038, .1, 0xc9a070, 6)
    ico(.12, 2, M(.3, 2.16, 0), 0xffc040, "glow")
    plate(stern(.3, .4, 5), 0, .04, 0xe6f6ff, "std", M(0, .82, .76, -.05), .01)
    rnd = random.Random(2)
    for i in range(16):
        a = i * 2.4
        r = rnd.uniform(.24, .44)
        d = .95 + .22 * (i % 3)
        ico(r, 2, M(math.cos(a) * d, r * .75 + .12 * (i % 2), math.sin(a) * d * .75 - .1), lambda p, n: mix(lin(0x9ab4cc), lin(0xf4faff), smooth(-.5, .7, n.y)))
    finish("shSmoke", .8, .4)


def sh_siegel():
    def schild(k):
        r = [(0, 1.18), (.45, 1.02), (.95, .92), (.98, .2), (.8, -.45), (.45, -.95), (0, -1.28)]
        r = r + [(-x, y) for x, y in r[-2:0:-1]]
        return [(x * k, y * k) for x, y in r][::-1]
    plate(schild(1.08), -.2, .06, lambda p, n: mix(lin(GOLD2), lin(0xffe27a), smooth(-1.2, 1.1, p.y)), "metal", None, .06)
    plate(schild(.88), -.02, .16, lambda p, n: mix(lin(0x1b4fd0), lin(0x5fc0ff), smooth(-1, 1, p.y + p.x * .4)), "gloss", None, .05)
    plate(stern(.52), .12, .3, 0xfff2c0, "metal", M(0, .02, 0), .04)
    for x, y in ((0, 1.08), (.86, .82), (-.86, .82), (0, -1.16)):
        ico(.09, 1, M(x, y, .1), 0xfff2c0, "metal")
    finish("shSeal", .6, .3, False, .6)


def sh_trank():
    gl = lambda p, n: mix(lin(0x18a04a), lin(0x9dffa0), smooth(.1, 1.3, p.y + n.x * -.3))
    lathe(0, 0, 0, [(0, 0), (.62, .02), (.86, .3), (.9, .62), (.72, 1.0), (.36, 1.24), (.3, 1.5), (.4, 1.56), (.4, 1.68), (0, 1.68)], gl, 28, "gloss", 60)
    cyl(0, 1.66, 0, .27, .32, .34, 0xb07a44, 14, bev=.04)
    torus(0, 1.3, 0, .35, .07, GOLD, "metal", a=24, b=6)
    plate([(0, -.3), (.32, .06), (.32, .2), (.2, .32), (.08, .32), (0, .22), (-.08, .32), (-.2, .32), (-.32, .2), (-.32, .06)], 0, .07, 0xffffff, "std", M(0, .6, .88, -.05), .02)
    for i, (x, y, r) in enumerate(((-.5, .95, .08), (.5, .4, .1), (-.42, .35, .07), (.38, .98, .06))):
        ico(r, 1, M(x, y, math.sqrt(max(0, .84 - x * x)) * .92), 0xe8ffd8, "glow")
    finish("shPotion", .7, .3)


def sh_handschuh():
    g = lambda p, n: mix(lin(0xf0a01a), lin(0xffe77a), smooth(-.6, .9, n.y * .6 + n.z * .3 + p.y * .2))
    rb(0, 1.02, 0, 1.18, 1.0, .56, .22, 3, g, None, "metal")
    for i, (x, h) in enumerate(((-.44, .72), (-.15, .86), (.15, .82), (.44, .66))):
        rb(x, 1.45 + h / 2, .02, .27, h, .36, .13, 3, g, None, "metal", rot=(0, 0, -x * .22))
    rb(-.76, 1.12, .1, .3, .78, .36, .14, 3, g, None, "metal", rot=(0, 0, .62))
    rb(0, .34, 0, 1.0, .5, .6, .16, 2, 0xffffff)
    rb(0, .14, 0, 1.2, .3, .74, .12, 2, 0xe23a4a, None, "gloss")
    plate(stern(.26), .26, .36, 0xffffff, "glow", M(0, 1.05, 0), .02)
    finish("shGold", .7, .35)


def sh_stern():
    """Rebirth-Stern: dick, facettiert, mit Ring"""
    bm = bmesh.new()
    p = stern(1.25, .5)
    v = [bm.verts.new((x, y, 0)) for x, y in p]
    a, b = bm.verts.new((0, 0, .52)), bm.verts.new((0, 0, -.52))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((v[i], v[j], a))
        bm.faces.new((v[j], v[i], b))
    add(bm, lambda p, n: mix(mix(lin(0xf08a10), lin(0xffd23a), smooth(-1.2, .4, p.y)), lin(0xfff6b0), smooth(.35, .95, n.y * .7 + n.z * .35 - n.x * .3)), "metal", 5, .3)
    for q in range(3):
        an = q / 3 * TAU + .4
        ico(.13 - .02 * q, 2, M(math.cos(an) * 1.72, math.sin(an) * .42, math.sin(an) * .9), [0x7ad8ff, 0xff8ad8, 0xb6ff7a][q], "glow")
    n = len(B.parts)
    torus(0, 0, 0, 1.72, .035, 0xc79bff, "glow", a=60, b=6)
    B.parts[-1]["bm"].transform(M(0, 0, 0, .43, 0, 0))
    finish("shStar", .5, .2, False, .7)


def sh_erz():
    """Goldnugget-Haufen mit Edelsteinen"""
    st = lambda p, n: mix(lin(0x4c4658), lin(0x9a90a8), nz(p, 1.6, 3) * .7 + max(0, n.y) * .35)
    B.chunk(0, .42, -.1, 1.3, .7, .95, 4, 120, st, 11)
    B.chunk(-.85, .28, .35, .6, .45, .5, 9, 70, st, 10)
    g = lambda p, n: mix(lin(0xd9801a), lin(0xffe070), smooth(-.3, .9, n.y * .7 + n.z * .4))
    for i, (x, y, z, r) in enumerate(((-.35, 1.05, .1, .36), (.38, .98, .22, .42), (.05, .62, .82, .3), (.95, .4, .55, .34), (-.95, .72, .5, .24))):
        B.chunk(x, y, z, r * 1.15, r * .85, r, 20 + i, 60, g, 9)
        B.parts[-1]["mat"] = "metal"
    for x, y, z, r, h, rx, rz, c in ((-.05, 1.2, -.25, .2, 1.05, .05, .1, 0x43c8ff), (.42, 1.15, -.3, .16, .8, .1, -.35, 0x6ad8ff), (-.5, 1.1, -.25, .15, .75, .1, .4, 0xb07aff), (-.6, .55, .8, .13, .5, .8, .3, 0xff6ab8), (.6, .3, .95, .12, .42, .9, -.3, 0x6cf08a)):
        bm = bmesh.new()
        rr = [[bm.verts.new((math.cos(i / 6 * TAU) * r * q, yy, math.sin(i / 6 * TAU) * r * q)) for i in range(6)] for q, yy in ((.75, -.2), (1, h * .25), (.9, h * .7))]
        t = bm.verts.new((r * .15, h, 0))
        for A, C in zip(rr, rr[1:]):
            for i in range(6):
                bm.faces.new((A[i], C[i], C[(i + 1) % 6], A[(i + 1) % 6]))
        for i in range(6):
            bm.faces.new((rr[-1][i], t, rr[-1][(i + 1) % 6]))
        bmesh.ops.transform(bm, matrix=M(x, y, z, rx, 0, rz), verts=bm.verts[:])
        add(bm, lambda p, n, c=lin(c): c * (.75 + .5 * abs(n.x)) + .12 * max(0, n.y), "gloss", 5, .4)
    finish("shErz", .8, .5)


def sh_kiste():
    """offene Holzkiste voller Erz"""
    h1, h2 = lin(0xc58a4c), lin(0x8a5426)
    holz = lambda f: (lambda p, n: mix(h2, h1, nz((p.x * .5, p.y * 6, p.z * .5), 1.5, 5)) * f)
    for i in range(3):
        y = .02 + i * .33
        for z in (-.72, .72):
            cube(-1.05, y, z - .06, 1.05, y + .3, z + .06, holz(.92 + .08 * i), .025)
        for x in (-1.02, 1.02):
            cube(x - .06, y, -.7, x + .06, y + .3, .7, holz(.86 + .08 * i), .025)
    for x in (-.98, .98):
        for z in (-.7, .7):
            cube(x - .13, 0, z - .13, x + .13, 1.1, z + .13, holz(.75), .03)
            for y in (.18, .9):
                ico(.05, 1, M(x, y, z + (.14 if z > 0 else -.14)), 0xd8dde6, "metal")
    cube(-.95, .1, -.65, .95, .7, .65, 0x3a2a20, 0)
    rnd = random.Random(5)
    st = [lambda p, n: mix(lin(0x5a5468), lin(0xaaa0b8), max(0, n.y)), lambda p, n: mix(lin(0xd9801a), lin(0xffe070), smooth(-.3, .9, n.y * .7 + n.z * .4))]
    for i in range(17):
        x, z = -.75 + (i % 5) * .37, -.45 + (i // 5) * .34
        r = rnd.uniform(.2, .3)
        k = i % 3 != 0
        B.chunk(x + rnd.uniform(-.06, .06), .82 + rnd.uniform(0, .12) + .22 * (1 - abs(x)) * (1 - abs(z)), z, r, r * .85, r, 40 + i, 34, st[k], 8)
        if k:
            B.parts[-1]["mat"] = "metal"
    finish("shKiste", .8, .5)


ALL = (sh_erz, sh_kiste, sh_geld, sh_tempo, sh_koffer, sh_glueck, sh_rad, sh_schluessel, sh_rauch, sh_siegel, sh_trank, sh_handschuh, sh_stern)
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want:
        import json, os
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_shop.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in ALL:
        if not want or f.__name__ in want:
            f()
    write_pack("shop")
