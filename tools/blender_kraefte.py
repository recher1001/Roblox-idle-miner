"""
Bilder für die sieben Kräfte und die acht PvP-Ränge, Blick von vorn (+z).
Aufruf:  cd tools && python blender_kraefte.py [Name …]  -> docs/js/assets_kraefte.js
"""
import math, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, cyl, cube, lathe, ico, torus, plate, rb, finish, write_pack
from blender_shop import stern, kreis

TAU = 2 * math.pi
add = B.add


def flamme(h, r, c0, c1, m, mat="gloss", wob=.18, ph=0):
    """Flammenzunge: Drehkörper, nach oben spitz und geschwungen"""
    bm = bmesh.new()
    seg, n = 14, 12
    rings = []
    for i in range(n + 1):
        t = i / n
        q = r * (math.sin(min(1, t * 1.25 + .16) * math.pi) ** .8 if t < .67 else math.sin((.67 * 1.25 + .16) * math.pi) ** .8 * (1 - (t - .67) / .33) ** .9)
        dx = wob * math.sin(t * 5 + ph) * t
        if i == n:
            rings.append([bm.verts.new((dx, h, 0))])
        else:
            rings.append([bm.verts.new((dx + math.cos(a / seg * TAU) * max(.02, q), h * t, math.sin(a / seg * TAU) * max(.02, q) * .8)) for a in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            if len(b) == 1:
                bm.faces.new((a[i], b[0], a[(i + 1) % seg]))
            else:
                bm.faces.new((a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]))
    bm.faces.new(rings[0])
    bm.transform(m)
    a, b = lin(c0), lin(c1)
    add(bm, lambda p, nn: mix(a, b, smooth(-.9, 1.3, p.y)), mat, 180, .5)


def kristall(h, r, m, c0, c1, n=6, mat="gloss"):
    a, b = lin(c0), lin(c1)
    k = len(B.parts)
    lathe(0, 0, 0, [(r * .75, 0), (r, h * .16), (r * .92, h * .72), (0, h)], lambda p, nn: mix(a, b, smooth(-.5, .9, nn.y * .8 + nn.x * .4 + p.y / h * .5)), n, mat, 5)
    for p in B.parts[k:]:
        p["bm"].transform(m)


def splitter(n, r, c, seed, mat="gloss", y=0):
    rnd = random.Random(seed)
    for i in range(n):
        a = i / n * TAU + rnd.uniform(-.2, .2)
        ico(rnd.uniform(.05, .13), 1, M(math.cos(a) * r * rnd.uniform(.9, 1.12), y + math.sin(a) * r * rnd.uniform(.9, 1.1), rnd.uniform(-.2, .3), a, a * 2, a), c if not isinstance(c, (list, tuple)) else c[i % len(c)], mat)


def hacke(m, kopf=0xd8dfe8, k2=0x7d8896, gold=False):
    n = len(B.parts)
    cyl(0, -1.35, 0, .13, .1, 2.6, lambda p, nn: mix(lin(0x6b3f1c), lin(0xb87a3e), nz(p, 4, 3)), 10, "std")
    cyl(0, -1.45, 0, .17, .17, .35, 0x3a2416, 10, "std")
    out = [(-1.35, .72), (-.95, 1.12), (-.4, 1.36), (0, 1.42), (.4, 1.36), (.95, 1.12), (1.35, .72), (.88, .92), (.38, 1.03), (0, 1.05), (-.38, 1.03), (-.88, .92)]
    plate(out, -.15, .15, lambda p, nn: mix(lin(k2), lin(kopf), smooth(.7, 1.45, p.y) * .8 + .3 * max(0, nn.z)), "metal", None, .06)
    rb(0, 1.2, 0, .42, .5, .46, .08, 2, 0xffc21a, None)
    for q in B.parts[n:]:
        q["bm"].transform(m)


def kr_pick():
    hacke(M(0, -.05, 0, 0, 0, -.72))
    hacke(M(0, -.05, -.3, 0, 0, .72))
    ico(.42, 2, M(0, -.02, .32), lambda p, n: mix(lin(0xd98a10), lin(0xfff0a0), smooth(-.5, .8, n.y)), "metal")
    splitter(7, 1.35, [0xffc83a, 0xffe27a], 3, "metal")
    finish("krPick", .8, .35, False, .6)


def bogen(pts, n=5):
    """weiche geschlossene Linie durch die Punkte (Catmull-Rom); Punkte mit 1 am Ende bleiben spitz"""
    out = []
    N = len(pts)
    for i in range(N):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % N], pts[(i + 2) % N]
        sp1, sp2 = len(p1) > 2, len(p2) > 2
        t1 = (0, 0) if sp1 else ((p2[0] - p0[0]) / 2, (p2[1] - p0[1]) / 2)
        t2 = (0, 0) if sp2 else ((p3[0] - p1[0]) / 2, (p3[1] - p1[1]) / 2)
        for k in range(n):
            t = k / n
            h0, h1, h2, h3 = 2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2
            out.append(tuple(h0 * p1[j] + h1 * t1[j] + h2 * p2[j] + h3 * t2[j] for j in (0, 1)))
    return out


FL = [(0, -1.45), (.85, -1.2), (1.2, -.45), (1.02, .3), (.98, .85, 1), (.62, .42, 1), (.5, 1.05), (.05, 1.75, 1), (-.02, 1.0), (-.38, .55, 1), (-.62, .8), (-.8, 1.15, 1), (-1.05, .35), (-1.2, -.45), (-.85, -1.2)]


def flamme2(s, z, d, c0, c1, mat="gloss", y=0, dreh=0, bev=.09):
    a, b = lin(c0), lin(c1)
    pts = [(x * s, (v + 1.45) * s * 1.0 - 1.45 + y) for x, v in bogen(FL)]
    plate(pts, z - d, z + d, lambda p, n: mix(a, b, smooth(-1.4, 1.2, p.y)), mat, M(0, 0, 0, 0, 0, dreh), bev * s)


def kr_fire():
    flamme2(1.0, -.1, .22, 0xff5a12, 0xe01a0a)
    flamme2(.74, .15, .16, 0xffa01a, 0xff6a12, y=.04)
    flamme2(.48, .36, .13, 0xffe04a, 0xffb020, y=.08)
    flamme2(.25, .5, .08, 0xffffff, 0xfff2a0, "glow", y=.12, bev=0)
    for x, y, r in ((-1.25, .95, .1), (1.2, 1.25, .12), (.62, 1.65, .08), (-.55, 1.6, .08), (1.4, .35, .07)):
        ico(r, 1, M(x, y, .1, 0, 0, .4, 1, 1.4, 1), 0xffb03a, "glow")
    finish("krFire", .7, .25, False, .75)


def kr_ice():
    for a, h, r in ((0, 2.5, .5), (.52, 1.9, .4), (-.52, 2.0, .42), (1.05, 1.35, .32), (-1.05, 1.4, .33)):
        kristall(h, r, M(math.sin(-a) * -.1, -1.15, -.1 - abs(a) * .1, 0, 0, -a), 0x3a9ae8, 0xf0fdff)
    kristall(1.25, .3, M(.32, -1.15, .5, .35, 0, -.25), 0x58b8f4, 0xffffff)
    kristall(1.0, .27, M(-.34, -1.15, .55, .4, 0, .3), 0x58b8f4, 0xffffff)
    # Schneeflocke
    for i in range(6):
        m = M(0, .28, 1.0, 0, 0, i * math.pi / 3)
        rb(0, .36, 0, .1, .72, .1, .03, 1, 0xffffff, lambda p, m=m: m @ p, "glow") if False else plate([(-.05, 0), (.05, 0), (.05, .72), (0, .8), (-.05, .72)], -.05, .05, 0xffffff, "glow", m, .01)
        for s in (-1, 1):
            plate([(0, .4), (s * .22, .6), (s * .17, .66), (0, .5)][::s], -.045, .045, 0xffffff, "glow", m, .01)
    splitter(6, 1.5, 0xe8fbff, 5, "gloss", .3)
    finish("krIce", .7, .3, False, .7)


def kr_bolt():
    p = [(-.15, 1.45), (.85, 1.45), (.34, .38), (.98, .38), (-.55, -1.5), (-.12, -.22), (-.85, -.22)]
    gr = [(a * 1.18 - .02, b * 1.12) for a, b in p]
    plate(gr, -.22, .1, 0x3a2a9a, "gloss", None, .06)
    plate(p, -.12, .32, lambda q, n: mix(lin(0xffae12), lin(0xfffa9a), smooth(-1.3, 1.3, q.y)), "gloss", None, .08)
    for s, x, y, r in ((.42, -1.15, .55, .3), (.36, 1.2, -.55, -.3), (.26, 1.1, .95, .5)):
        plate([(a * s, b * s) for a, b in p], -.06, .1, 0xfff27a, "glow", M(x, y, .1, 0, 0, r), .02)
    splitter(6, 1.35, 0xfff6b0, 2, "glow")
    finish("krBolt", .7, .3, False, .7)


def kr_dyn():
    pap = lambda p, n: mix(lin(0xb01a1a), lin(0xff4a3a), smooth(-.6, .9, n.z * .5 + n.x * .4 + .1))
    pos = [(-.46, 0), (.46, 0), (0, .42), (0, -.4)]
    for i, (x, z) in enumerate(pos):
        cyl(x, -1.3, z, .4, .4, 2.0, pap, 18, "gloss")
        cyl(x, .7, z, .34, .34, .07, 0xf2dcb0, 18, "std")
        cyl(x, .74, z, .05, .04, .32, 0x4a3a2a, 6, "std", rot=(.2, 0, -x * .8))
    for y in (-.85, .15):
        for x, z in pos:
            torus(x, y, z, .41, .05, 0x2a2018, a=18, b=6)
    plate(kreis(.5, 22), .0, .1, 0xffe9b0, "gloss", M(0, -.35, .86), .02)
    # Totenkopf-freundlich: kleiner Stern der Explosion
    plate(stern(.36, .5, 8), .08, .14, 0xff7a1a, "gloss", M(0, -.35, .86), .01)
    pr = None
    for i in range(9):
        t = i / 8
        ico(.06, 1, M(.75 * t ** 1.2, .98 + .75 * math.sin(t * 2.0), .1), 0x5a4632)
    plate(stern(.42, .42, 7), -.05, .05, 0xffc83a, "glow", M(.8, 1.66, .15, 0, 0, .2), 0)
    ico(.16, 2, M(.8, 1.66, .2), 0xffffff, "glow")
    splitter(5, .55, 0xffe27a, 8, "glow", 1.6)
    finish("krDyn", .8, .4, False, .55)


def kr_crystal():
    bm = bmesh.new()
    n = 8
    top = [bm.verts.new((math.cos(i / n * TAU) * .72, .72, math.sin(i / n * TAU) * .72)) for i in range(n)]
    mid = [bm.verts.new((math.cos((i + .5) / n * TAU) * 1.2, .28, math.sin((i + .5) / n * TAU) * 1.2)) for i in range(n)]
    sp = bm.verts.new((0, -1.3, 0))
    bm.faces.new(top[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((top[i], top[j], mid[i]))
        bm.faces.new((top[j], mid[j], mid[i]))
        bm.faces.new((mid[i], mid[j], sp))
    a, b, c = lin(0x7a1ac8), lin(0xe07aff), lin(0xfff0ff)
    add(bm, lambda p, nn: mix(mix(a, b, smooth(-.7, .5, nn.y + .5 * nn.x)), c, smooth(.55, 1, nn.y) * .8), "gloss", 5, .5)
    for x, h, r in ((-1.25, 1.2, .5), (1.25, 1.2, -.5), (-.95, .75, .9), (.95, .75, -.9)):
        kristall(h, .2, M(x, -.75, -.1, 0, 0, r * .6), 0x5ac8ff if abs(x) < 1 else 0xb04aff, 0xffffff)
    for x, y, r in ((.75, 1.1, .3), (-.95, .85, .2), (1.15, .35, .16)):
        plate(stern(r, .25, 4), -.02, .02, 0xffffff, "glow", M(x, y, .8), 0)
    finish("krCrystal", .7, .3, False, .7)


def kr_shadow():
    # dunkle Flamme, davor eine Maske mit glühenden Augen und zwei gekreuzte Klingen
    flamme2(1.12, -.35, .16, 0x8a4aff, 0x3a129a, y=-.05)
    flamme2(.92, -.12, .14, 0x4a1aa8, 0x1c0a48, y=.02)
    for s in (-1, 1):
        m = M(s * -.55, -1.35, .1, 0, 0, s * -.62)
        plate([(-.12, 0), (.12, 0), (.13, 1.9), (0, 2.35), (-.13, 1.9)], -.05, .05, lambda p, n: mix(lin(0x9a8ae0), lin(0xffffff), smooth(-1, 1.4, p.y)), "metal", m, .03)
        plate([(-.34, -.1), (.34, -.1), (.34, .06), (-.34, .06)], -.09, .09, 0xffc83a, "metal", m, .03)
        plate([(-.08, -.55), (.08, -.55), (.08, -.1), (-.08, -.1)], -.07, .07, 0x3a1a6a, "std", m, .02)
    kap = [(0, -.95), (.5, -.72), (.78, -.15), (.8, .4), (.55, .85), (0, 1.05), (-.55, .85), (-.8, .4), (-.78, -.15), (-.5, -.72)]
    plate(bogen(kap, 3), .1, .5, lambda p, n: mix(lin(0x180a34), lin(0x5a34b4), smooth(-.9, 1.1, p.y + .4 * n.y)), "gloss", None, .14)
    for s in (-1, 1):
        au = [(.1, -.06), (.3, -.2), (.56, .02), (.66, .36), (.36, .2)]
        plate(au if s > 0 else [(-x, y) for x, y in au][::-1], .42, .6, 0xf2b0ff, "glow", M(0, .1, 0), .02)
    finish("krShadow", .7, .25, False, .7)


# ---------- Ränge ----------
def wappen(c0, c1, c2, mat="metal", innen=None):
    sh = [(-1.0, .95), (0, 1.18), (1.0, .95), (1.02, .1), (.72, -.62), (0, -1.25), (-.72, -.62), (-1.02, .1)]
    a, b = lin(c0), lin(c1)
    f = lambda p, n: mix(a, b, smooth(-1.1, 1.2, p.y + .5 * n.y))
    plate(sh[::-1], -.2, .2, f, mat, None, .09)
    plate([(x * .8, y * .8) for x, y in sh][::-1], .1, .27, c2 if innen is None else innen, "gloss", None, .04)


def lorbeer(c, n=7, r=1.42):
    for s in (-1, 1):
        for i in range(n):
            a = -1.25 + i * .34
            x, y = math.cos(a) * r, math.sin(a) * r - .05
            ico(1, 1, M(s * x, y, -.05, 0, .3 * s, s * (a + .5), .13, .3, .07), c, "metal")


def fluegel(c, c2):
    for s in (-1, 1):
        for i in range(5):
            L = 1.5 - i * .2
            m = M(s * .75, .55 - i * .26, -.18 - i * .02, 0, 0, s * (-1.05 - i * .16))
            plate([(-.16, 0), (.16, 0), (.2, L * .7), (0, L), (-.18, L * .7)], -.05, .05, lambda p, n, k=i: mix(lin(c), lin(c2), k / 5), "gloss", m, .03)


def krone(y, s, c=0xffd23a):
    m = M(0, y, 0, 0, 0, 0, s, s, s)
    k = len(B.parts)
    lathe(0, 0, 0, [(.5, 0), (.55, .06), (.55, .2), (.5, .24), (.46, .2), (.46, 0)], c, 24, "metal", 40)
    for i in range(8):
        a = i / 8 * TAU + math.pi / 8
        cyl(math.cos(a) * .5, .18, math.sin(a) * .5, .13, .01, .42, c, 4, "metal")
        ico(.075, 1, M(math.cos(a) * .5, .62, math.sin(a) * .5), [0xff4a6a, 0x4ac8ff][i % 2], "gloss")
    for p in B.parts[k:]:
        p["bm"].transform(m)


def rg_holz():
    wood = lambda p, n: mix(lin(0x7a4a22), lin(0xc88a4c), .5 + .5 * math.sin(p.x * 14 + 2 * nz(p, 1.5, 2)))
    sh = [(-1.0, .95), (0, 1.12), (1.0, .95), (1.02, .1), (.72, -.62), (0, -1.2), (-.72, -.62), (-1.02, .1)]
    plate(sh[::-1], -.2, .2, wood, "std", None, .08)
    for y in (.55, -.2):
        plate([(-1.06, y), (1.06, y), (1.06, y + .2), (-1.06, y + .2)], -.05, .28, 0x5a5f6a, "metal", None, .02)
        for x in (-.8, 0, .8):
            ico(.08, 1, M(x, y + .1, .3), 0xaab2be, "metal")
    finish("rgHolz", .8, .35, False, .6)


def rang(name, c0, c1, c2, sterne, star, extra=None):
    def f():
        wappen(c0, c1, c2)
        n = sterne
        for i in range(n):
            x = (i - (n - 1) / 2) * .55
            r = .46 if n == 1 else .33 if n == 2 else .27
            plate(stern(r), .2, .38, star, "metal", M(x, .12 + (.16 if n == 3 and i == 1 else 0), 0), .03)
        if extra:
            extra()
        finish(name, .8, .3, False, .65)
    f.__name__ = name
    return f


def rg_dia():
    fluegel(0xffffff, 0x8ad8ff)
    wappen(0x4a8ad8, 0xe8f8ff, 0x1a4aa8)
    k = len(B.parts)
    kr = [(-.55, .3), (-.3, .55), (.3, .55), (.55, .3), (0, -.5)]
    plate(kr[::-1], .2, .55, lambda p, n: mix(lin(0x4ab8ff), lin(0xffffff), smooth(-.4, .8, n.y + .5 * n.x + p.y * .6)), "gloss", M(0, -.02, 0), .14)
    finish("rgDiamant", .8, .3, False, .7)


def rg_meister():
    fluegel(0xf4e0ff, 0xb06aff)
    wappen(0x7a2ac8, 0xe8b8ff, 0x4a1a90)
    krone(-.3, .82)
    for p in B.parts[-17:]:
        p["bm"].transform(Matrix.Translation((0, 0, .5)))
    for i in range(3):
        plate(stern(.2), .24, .36, 0xffe27a, "metal", M((i - 1) * .42, -.6 + (.0 if i == 1 else .08), 0), .02)
    finish("rgMeister", .8, .3, False, .65)


def rg_legende():
    for i in range(12):
        a = i / 12 * TAU
        plate([(-.13, 0), (.13, 0), (0, 1.0)], -.04, .04, 0xffd84a if i % 2 else 0xff7a3a, "glow" if i % 2 else "gloss", M(math.cos(a) * .85, math.sin(a) * .85, -.3, 0, 0, a - math.pi / 2), 0)
    fluegel(0xfff0b0, 0xff8a3a)
    wappen(0xd87a10, 0xfff0a0, 0xc01a3a)
    # Dreizack
    m = M(0, -.1, .3)
    plate([(-.07, -.85), (.07, -.85), (.07, .1), (-.07, .1)], 0, .14, 0xffe27a, "metal", m, .02)
    plate([(-.5, .1), (.5, .1), (.5, .62), (.42, .8), (.34, .6), (.34, .26), (.08, .26), (.08, .72), (0, .95), (-.08, .72), (-.08, .26), (-.34, .26), (-.34, .6), (-.42, .8), (-.5, .62)], 0, .16, 0xffe27a, "metal", m, .02)
    krone(1.05, .62)
    finish("rgLegende", .8, .3, False, .65)


ALL = {
    "krPick": kr_pick, "krFire": kr_fire, "krIce": kr_ice, "krBolt": kr_bolt, "krDyn": kr_dyn, "krCrystal": kr_crystal, "krShadow": kr_shadow,
    "rgHolz": rg_holz,
    "rgBronze": rang("rgBronze", 0x8a4a22, 0xf0a870, 0x6a3214, 1, 0xf6b884),
    "rgSilber": rang("rgSilber", 0x7a8aa0, 0xf4f8ff, 0x3a4a68, 2, 0xf0f6ff),
    "rgGold": rang("rgGold", 0xc87a10, 0xfff0a0, 0x8a3a10, 3, 0xffe27a, lambda: lorbeer(0xffc83a)),
    "rgPlatin": rang("rgPlatin", 0x2a9a90, 0xd8fff8, 0x0e4a58, 3, 0xffffff, lambda: lorbeer(0x8af0e0)),
    "rgDiamant": rg_dia, "rgMeister": rg_meister, "rgLegende": rg_legende,
}
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    B.parts.clear()
    if want:
        import json, os
        t = open(os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_kraefte.js")).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for k, f in ALL.items():
        if not want or k in want:
            f()
    write_pack("kraefte")
