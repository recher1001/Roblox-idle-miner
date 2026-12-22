"""
Modelle für den Flüsterwald (docs/js/zwald.js).
Aufruf:  cd tools && python blender_wald.py   -> docs/js/assets_wald.js
Achsen wie im Spiel: x rechts, y oben, z nach vorn; Füße bei y = 0.
"""
import math, random
import bpy, bmesh
from mathutils import Vector, noise
import blender_assets as B
from blender_assets import (lin, mix, smooth, nz, M, cube, cyl, lathe, ico, remeshed, sweep, torus,
                            plate, finish, write_pack, moss_on, bark_col, wood_col)

TAU = 2 * math.pi
CREAM = 0xfff6e6
add = B.add


def soft(blobs, voxel, tris, color):
    """Kugeln zu einem glatten, runden Körper verschmelzen"""
    add(remeshed(blobs, voxel, tris, 0.0, 1, 0, None, 6), color, "std", 180)


def place_last(m):
    bm = B.parts[-1]["bm"]
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])


def leafy(x, y, z, r, sy=.8, seed=0, lo=0x2f6a24, hi=0x9ad84a, sub=2):
    """knubbeliges Moos- oder Laubkissen"""
    a, b = lin(lo), lin(hi)
    def f(c):
        c *= 1 + noise.noise(c * (1.6 / r) + Vector((seed, 0, 0))) * .35
    ico(r, sub, M(x, y, z, 0, seed, 0, 1, sy, 1), lambda p, n: mix(a, b, max(0, n.y) * .7 + nz(p, 1.4, seed) * .4), deg=180, fn=f)


def patch(name, cols, seed, n=9):
    """Blumenbüschel"""
    rnd = random.Random(seed)
    st, st2 = lin(0x2f7a22), lin(0x6ab838)
    for i in range(n):
        a = i * 2.4 + rnd.uniform(-.3, .3)
        r = 1.75 * math.sqrt((i + .4) / n)
        x, z, h = math.cos(a) * r, math.sin(a) * r, rnd.uniform(.75, 1.35)
        cyl(x, 0, z, .05, .035, h, lambda p, n_: mix(st, st2, p.y), 3)
        hx = cols[i % len(cols)]
        c, mid, s = lin(hx), lin(0xe8791a if hx == 0xffcf2a else 0xffd23a), rnd.uniform(.3, .44)
        bm = bmesh.new()
        top, bot = bm.verts.new((0, .02, 0)), bm.verts.new((0, -.12, 0))
        ring = []
        for k in range(10):
            t = k / 10 * TAU
            rr = s if k % 2 == 0 else s * .62
            ring.append(bm.verts.new((math.cos(t) * rr, .12 if k % 2 == 0 else .06, math.sin(t) * rr)))
        for k in range(10):
            bm.faces.new((top, ring[(k + 1) % 10], ring[k]))
            bm.faces.new((bot, ring[k], ring[(k + 1) % 10]))
        bmesh.ops.transform(bm, matrix=M(x, h, z, rnd.uniform(-.45, .45), rnd.random() * 6, rnd.uniform(-.45, .45)), verts=bm.verts[:])
        add(bm, lambda p, n_, x=x, z=z, h=h, c=c, mid=mid: mix(mid, c * (.82 + .3 * max(0, n_.y)), smooth(.05, .16, Vector((p.x - x, p.y - h, p.z - z)).length)), "std", 80, .2)
    finish(name, .6, .4)


def cap_col(base, dots, seed, scale=1.0, rim=0xf0dcc0):
    a, d, rm = lin(base), lin(dots), lin(rim)
    def f(p, n):
        if n.y < -.05:
            return rm * (.72 + .28 * math.sin(math.atan2(p.z, p.x) * 30))
        v = noise.voronoi(Vector((p.x * scale + seed, p.y * scale, p.z * scale)))[0][0]
        return mix(d, a * (.82 + .3 * nz(p, 1.1 * scale, seed)), smooth(.24, .29, v))
    return f


def hop():
    """Trampolin-Pilz: breiter, weicher Hut (Oberkante 2.1)"""
    lathe(0, 0, 0, [(0, 0), (1.5, 0), (1.15, .5), (1.0, 1.1), (0, 1.2)], 0xf6e6c8, 16, deg=70)
    lathe(0, 0, 0, [(.8, 1.15), (2.95, .98), (3.2, 1.18), (3.12, 1.5), (2.5, 1.9), (1.4, 2.12), (0, 2.18)], cap_col(0xff4f8a, 0xfff2e0, 3, .62, 0xffd9b8), 30, deg=75)
    torus(0, 1.16, 0, 3.0, .16, 0xffb84a, a=30, b=7)
    finish("hopPilz", 1.8, .6)


def giant(name, base, dots, seed, h, R, glow=None):
    bend = lambda t: math.sin(t * 2.2 + seed) * .7
    stem = lambda p, n: mix(lin(0xd9c49c), lin(CREAM), nz((p.x * 2, p.y * .3, p.z * 2), 1.3, seed)) * (.8 + .25 * smooth(0, 3, p.y))
    ys = [0, .6, 2, h * .45, h * .75, h]
    sweep([(bend(y / h) - bend(1), y, 0) for y in ys], [R * .34, R * .23, R * .17, R * .15, R * .16, R * .2], stem, 16, deg=80)
    lathe(0, h * .72, 0, [(R * .15, .5), (R * .3, 0), (R * .32, .12), (R * .17, .75)], CREAM, 18, deg=70)
    lathe(0, h, 0, [(R * .12, .1), (R * .96, -.5), (R * 1.02, -.2), (R * .98, .25), (R * .82, R * .26), (R * .5, R * .42), (0, R * .47)], cap_col(base, dots, seed, 1.9 / R, 0xf3dcc2), 34, deg=75)
    if glow:
        for i in range(14):
            a = i / 14 * TAU
            y = h - 1.0 - (i % 3) * .5
            sweep([(math.cos(a) * R * .9, h - .4, math.sin(a) * R * .9), (math.cos(a) * R * .9, y, math.sin(a) * R * .9)], [.05, .02], glow, 4, "glow")
            ico(.16, 1, M(math.cos(a) * R * .9, y, math.sin(a) * R * .9), glow, "glow")
    leafy(R * .3, .2, R * .18, R * .16, .7, seed)
    leafy(-R * .28, .15, -R * .2, R * .14, .7, seed + 4)
    finish(name, 3, .7)


def leucht():
    for x, z, s, c in ((0, 0, 1.25, 0x3ae0cc), (.95, .4, .8, 0x4af090), (-.75, .55, .65, 0x4ac0ff)):
        lathe(x, 0, z, [(0, 0), (.3 * s, 0), (.19 * s, .4 * s), (.17 * s, 1.2 * s), (0, 1.25 * s)], 0xe8fff6, 9, deg=70)
        cc, w = lin(c), lin(0xe8fffa)
        lathe(x, 0, z, [(.12 * s, 1.15 * s), (.72 * s, .98 * s), (.78 * s, 1.14 * s), (.56 * s, 1.6 * s), (.28 * s, 1.88 * s), (0, 1.95 * s)],
              lambda p, n, cc=cc: mix(cc * .7, w, max(0, n.y) ** 3 * .4) if n.y > -.05 else cc * .4, 16, "glow", 70)
    leafy(.1, .05, -.5, .5, .6, 2)
    finish("leuchtPilz", 1.2, .6)


# Äste: Winkel, Höhe des Endes, Länge (steht genauso in zwald.js)
LIMBS = [(.3, 33, 20), (1.35, 37, 17), (2.5, 32, 21), (3.5, 38, 17), (4.4, 34, 19), (5.4, 40, 15)]


def baum():
    """Uralter Riesenbaum, das Laub kommt im Spiel dazu. Höhle nach +z"""
    H = 34
    def f(c):
        t = c.y / H
        a = math.atan2(c.z, c.x)
        k = 1 + .75 * math.exp(-t * 9) * (1 + .55 * math.sin(a * 7 + 1)) + .07 * math.sin(a * 11 + c.y * .22) + .05 * math.sin(a * 5 - c.y * .35)
        d = abs(a - math.pi / 2)
        if c.y < 9 and d < .42:
            k *= 1 - .42 * smooth(.42, .16, d) * smooth(9, 6.4, c.y)
        c.x = c.x * k + math.sin(t * 2.4) * 1.6
        c.z = c.z * k
    def bk(p, n):
        a = math.atan2(p.z, p.x)
        d = abs(a - math.pi / 2)
        c = mix(lin(0x6a4828), lin(0xb48450), nz((p.x * 1.1, p.y * .16, p.z * 1.1), 1, 3))
        c = c * (.85 + .22 * math.sin(a * 22 + p.y * .4 + nz(p, .5) * 8))
        c = mix(c, lin(0x74b43c), smooth(.5, .75, nz(p, .28, 8)) * .8 * smooth(26, 4, p.y))
        return c * (1 - .9 * smooth(.34, .2, d) * smooth(8.6, 6.8, p.y))
    cyl(0, 0, 0, 6.4, 3.5, H, bk, 48, cuts=20, fn=f, deg=75)
    rb = lambda p, n: mix(mix(lin(0x6a4828), lin(0xa87a48), nz(p, .7, 2)), lin(0x7aba3e), smooth(.35, .8, n.y) * smooth(.4, .6, nz(p, .5, 4)))
    for i in range(10):
        a = .95 + math.pi / 2 + i / 9 * (TAU - 1.9)
        L = 13 + (i % 3) * 4
        w = .35 * math.sin(i * 2.7)
        sweep([(math.cos(a + w * q) * (6 + L * q), y, math.sin(a + w * q) * (6 + L * q)) for q, y in ((0, 5.4), (.22, 2.7), (.55, 1.0), (1, -.5))], [2.5, 1.75, 1.15, .4], rb, 11, deg=80)
    lb = bark_col(0x6a482a, 0xa07444)
    for a, y, l in LIMBS:
        q = (math.cos(a + .1) * l * .7, y - 2.2, math.sin(a + .1) * l * .7)
        sweep([(math.cos(a) * 2 + 1.4, y - 11, math.sin(a) * 2), (math.cos(a) * l * .35 + 1, y - 6, math.sin(a) * l * .35), q, (math.cos(a + .2) * l, y, math.sin(a + .2) * l)], [2.3, 1.7, 1.1, .5], lb, 10, deg=80)
        sweep([q, (q[0] + math.cos(a - .8) * 5, q[1] + 4.5, q[2] + math.sin(a - .8) * 5)], [.75, .3], lb, 7, deg=80)
    for i in range(9):
        a = 2.3 + i * .5
        y = 3.6 + i * 2.1
        r = 6.4 - y * .085 + 1.6 * math.exp(-y * .25)
        ico(1, 3, M(math.cos(a) * r, y, math.sin(a) * r, 0, 0, 0, 2.3, .42, 2.3), lambda p, n: mix(lin(0xffb04a), lin(0xfff0c8), smooth(.2, .9, n.y)) if n.y > 0 else lin(0xf6e3c4))
    ico(1, 3, M(.1, 3.2, 3.6, 0, 0, 0, 1.5, 2.4, .5), lambda p, n: mix(lin(0xff9a2a), lin(0xfff0a0), smooth(2.4, .3, (p - Vector((.1, 3.2, 4.1))).length)), "glow")
    finish("riesenStamm", 8, .75)


def glocke():
    wd = bark_col(0x6a4426, 0xa8773f)
    for s in (-1, 1):
        sweep([(s * 2.5, -.3, 0), (s * 2.35, 2.5, 0), (s * 2.0, 6.4, 0)], [.42, .34, .3], wd, 9)
        sweep([(s * 2.25, 4.3, 0), (s * 1.1, 6.1, 0)], [.17, .17], wd, 7)
        for k in range(4):
            a = k * 1.6 + s
            q = .5 - k * .06
            B.rb(s * 2.5 + math.cos(a) * .75, .25, math.sin(a) * .75, q * 1.7, q * 1.3, q * 1.6, .2, 2, moss_on(0xa39a92, k), rot=(0, a, 0))
        leafy(s * 2.2, 3.1, .25, .42, .9, s + 3)
        cube(-3.6, -.13, -1.25, 3.6, .13, 1.25, moss_on(0x9a6c40, 3, 1), .07, seg=2)
        place_last(M(0, 7.35, s * .95, s * .62, 0, 0))
    sweep([(-3.0, 6.3, 0), (0, 6.55, 0), (3.0, 6.3, 0)], [.36, .38, .36], wd, 9)
    leafy(-1.9, 7.5, .9, .7, .6, 5)
    leafy(1.5, 7.9, .2, .8, .55, 8)
    finish("waldGlocke", 2, .7)
    pat = lambda p, n: mix(lin(0xffb52a), lin(0x4ac8a0), smooth(.58, .75, nz(p, 1.5, 6)) * .7)
    lathe(0, 0, 0, [(0, -.35), (.34, -.4), (.62, -.7), (.78, -1.3), (.95, -1.9), (1.32, -2.35), (1.36, -2.55), (1.2, -2.55), (.8, -2.0), (0, -1.6)], pat, 26, "metal", 60)
    torus(0, -1.5, 0, .86, .06, 0xfff0a0, "metal", a=24, b=6)
    sweep([(0, 0, 0), (0, -2.6, 0)], [.09, .07], 0x6a4a2a, 6)
    ico(.27, 2, M(0, -2.7, 0), 0xffa82a, "metal")
    finish("waldGlockeB", 1, .5, False)


def reh():
    base, dark, belly = lin(0xc98242), lin(0xa0602c), lin(0xfff0d8)
    def fur(p, n):
        c = mix(base, dark, smooth(3.2, 4.2, p.y) * .5 * nz(p, 1.3))
        c = mix(c, belly, max(smooth(-.35, -.8, n.y), smooth(-1.75, -2.1, p.z) * smooth(3.4, 2.4, p.y)))
        v = noise.voronoi(Vector((p.x * 1.7, p.y * 1.7, p.z * 1.7)))[0][0]
        return mix(c, belly, (1 - smooth(.16, .22, v)) * smooth(2.8, 3.1, p.y) * smooth(.3, -.4, p.z))
    soft([(0, 3.0, .95, .92, 1.05), (0, 2.95, .1, .9, 1), (0, 3.05, -.8, .92, 1), (0, 3.1, -1.3, .75, 1), (0, 3.55, 1.45, .6, 1.1), (0, 4.0, 1.75, .46, 1)], .13, 900, fur)
    ico(.36, 2, M(0, 3.45, -2.05, .6, 0, 0, .75, 1.15, .7), lambda p, n: belly if n.z < 0 else dark)
    finish("rehBody", 1.6, .5, False)
    def head(p, n):
        c = mix(base, dark, smooth(2.1, 2.5, p.y) * .5)
        c = mix(c, belly, smooth(1.15, 1.45, p.z) * smooth(1.75, 1.4, p.y))
        return mix(c, belly, smooth(.2, .7, n.z) * smooth(1.1, .3, p.y) * .8)
    soft([(0, 0, 0, .5, 1), (0, .55, .22, .44, 1.1), (0, 1.1, .42, .42, 1.1), (0, 1.75, .62, .56, .95), (0, 1.58, 1.1, .4, .85), (0, 1.48, 1.45, .3, .85)], .1, 620, head)
    for s in (-1, 1):
        sweep([(s * .38, 2.1, .35), (s * .85, 2.45, .2), (s * 1.25, 2.55, .12)], [.13, .26, .03], lambda p, n: lin(0xffb8a0) if n.z > .45 else base, 8, deg=100)
        ico(.19, 2, M(s * .46, 1.85, .92, 0, 0, 0, .7, 1.15, .9), 0x1a0f0a, "metal")
        ico(.055, 1, M(s * .57, 1.95, 1.03), 0xffffff, "glow")
    ico(.15, 2, M(0, 1.56, 1.76, 0, 0, 0, 1.15, .8, .7), 0x2a1a16, "metal")
    finish("rehKopf", 1, .4, False)
    hn = lambda p, n: mix(lin(0x9a7244), lin(0xf0dcb0), smooth(2.6, 4.4, p.y))
    for s in (-1, 1):
        sweep([(s * .22, 2.2, .5), (s * .6, 2.9, .3), (s * 1.0, 3.6, .3), (s * .95, 4.4, .55)], [.12, .1, .08, .03], hn, 7)
        sweep([(s * .6, 2.9, .3), (s * .65, 3.4, .85)], [.08, .03], hn, 6)
        sweep([(s * 1.0, 3.6, .3), (s * 1.5, 4.2, .1)], [.07, .03], hn, 6)
    finish("rehGeweih", 1, .3, False)
    leg = lambda p, n: mix(lin(0x3a261a), mix(belly, base, smooth(-1.6, -.9, p.y)), smooth(-2.3, -2.15, p.y))
    sweep([(0, .15, 0), (0, -.5, .02), (0, -1.2, -.08), (0, -2.15, .02), (0, -2.45, .08)], [.34, .27, .15, .13, .17], leg, 9, deg=80)
    finish("rehBein", 1, .3, False)


def hase():
    base, belly = lin(0xb98a5a), lin(0xfff2dc)
    f = lambda p, n: mix(mix(base, lin(0x9a6c40), nz(p, 2)), belly, max(smooth(-.2, -.7, n.y), smooth(.95, 1.25, p.z) * .6))
    soft([(0, .72, -.35, .68, 1), (0, .75, .15, .55, 1), (0, 1.3, .65, .5, .95), (0, 1.2, .98, .3, .85)], .085, 520, f)
    ico(.27, 2, M(0, .8, -1.05), 0xffffff)
    for s in (-1, 1):
        sweep([(s * .2, 1.65, .55), (s * .27, 2.2, .4), (s * .33, 2.7, .25)], [.12, .18, .05], lambda p, n: lin(0xffb0a8) if n.z > .4 else base, 7, deg=100)
        ico(.12, 2, M(s * .36, 1.42, .95, 0, 0, 0, .8, 1.15, .9), 0x1a0f0a, "metal")
        ico(.24, 1, M(s * .3, .16, .4, 0, 0, 0, .8, .6, 1.5), 0xfff2dc)
        ico(.34, 1, M(s * .45, .25, -.35, 0, 0, 0, .7, .7, 1.5), 0xb98a5a)
    ico(.08, 1, M(0, 1.28, 1.29), 0xff8a8a)
    finish("hase", .9, .45)


def koenig():
    """Waldkönig: Körper, Arm (Drehpunkt Schulter), Bein (Drehpunkt Hüfte)"""
    bk = lambda p, n: mix(mix(lin(0x7a5230), lin(0xc4965c), nz((p.x * 1.3, p.y * .35, p.z * 1.3), 1.5, 3)), lin(0x74b83a), smooth(.62, .8, nz(p, .7, 5)) * .75)
    def f(c):
        a = math.atan2(c.z, c.x)
        t = c.y / 7.6
        k = 1 + .06 * math.sin(a * 9 + c.y * .7) + .3 * math.sin(t * 3.0) - .1 * smooth(.75, 1, t)
        c.x *= k
        c.z *= k * .92
    cyl(0, 3.4, 0, 2.35, 2.2, 7.6, bk, 34, cuts=9, fn=f, deg=75)
    for s in (-1, 1):
        ico(.62, 3, M(s * 1.02, 8.7, 2.3, 0, 0, 0, 1, 1.1, .6), 0xffb81a, "glow")
        ico(.3, 2, M(s * .95, 8.68, 2.62, 0, 0, 0, .8, 1.15, .45), 0x2a1408, "metal")
        ico(.1, 1, M(s * .84, 8.9, 2.78), 0xffffff, "glow")
        sweep([(s * .25, 9.2, 2.7), (s * 1.0, 9.6, 2.75), (s * 1.95, 9.95, 2.1)], [.24, .36, .16], lambda p, n: mix(lin(0x3f7a28), lin(0x9ad84a), max(0, n.y)), 8)
        ico(.42, 2, M(s * 1.75, 7.75, 2.2, 0, 0, 0, 1, .8, .4), 0xe88a5a)
    ico(.62, 3, M(0, 8.0, 2.85, 0, 0, 0, .95, .9, .95), bk)
    ico(1, 3, M(0, 6.85, 2.6, 0, 0, 0, 1.35, .5, .4), 0x3a160c)
    for x in (-.85, -.3, .3, .85):
        B.rb(x, 7.08, 2.98, .42, .42, .2, .08, 2, 0xfff0d0)
    for i in range(15):
        x = (i % 5 - 2) * .82 + (i // 5 % 2) * .3
        leafy(x, 6.2 - (i // 5) * .85 + abs(x) * .12, 2.45 - abs(x) * .28, .72 - (i // 5) * .08, 1.05, i, 0x4a9a2a, 0xc0ec60)
    an = bark_col(0x7a5230, 0xc09a60)
    for s in (-1, 1):
        leafy(s * 2.6, 10.6, 0, 1.45, .75, s + 2)
        leafy(s * 1.7, 10.9, -1.2, 1.2, .75, s + 7)
        lathe(s * 2.9, 11.3, .3, [(0, 0), (.2, 0), (.15, .8), (0, .85)], CREAM, 9)
        lathe(s * 2.9, 11.3, .3, [(.1, .7), (.68, .6), (.7, .75), (.45, 1.2), (0, 1.4)], cap_col(0xf0402e, 0xfff4e0, 2 + s, 1.6), 14, deg=70)
        sweep([(s * 1.0, 10.8, -.2), (s * 2.1, 12.6, -.5), (s * 2.3, 14.4, -.2), (s * 3.4, 15.9, .1)], [.5, .36, .26, .07], an, 9)
        sweep([(s * 2.1, 12.6, -.5), (s * 3.6, 13.2, .2), (s * 4.3, 14.3, .4)], [.28, .2, .06], an, 7)
        for q in ((3.4, 15.9, .1), (4.3, 14.3, .4), (2.4, 14.4, .1), (3.2, 13.2, .1)):
            leafy(s * q[0], q[1], q[2], .62, .8, q[0], 0x4a9a2a, 0xd0f068)
    leafy(0, 10.3, -1.9, 1.9, 1.1, 9)
    leafy(0, 7.8, -2.6, 1.5, 1.3, 12)
    torus(0, 11.05, 0, 1.85, .3, 0xffc020, "metal", a=30, b=8)
    for i in range(8):
        a = i / 8 * TAU + math.pi / 2
        plate([(-.42, 0), (.42, 0), (.55, .75), (0, 1.75), (-.55, .75)], -.1, .1, 0xffc83a, "metal", M(math.cos(a) * 1.88, 11.15, math.sin(a) * 1.88, 0, -a + math.pi / 2, 0))
        ico(.2, 2, M(math.cos(a) * 2.03, 11.75, math.sin(a) * 2.03), (0xff3a4a, 0x4af0a0)[i % 2], "glow")
    finish("koenigBody", 3, .6, False)
    sweep([(0, .2, 0), (.8, -1.4, .1), (1.1, -3.2, .3), (1.0, -4.6, .7)], [.95, .85, .7, .95], bk, 14, deg=80)
    leafy(.9, -3.6, .3, 1.15, .6, 3)
    B.rb(1.0, -5.6, .9, 2.4, 2.2, 2.3, .85, 4, bk)
    for k in range(4):
        B.rb(.2 + k * .55, -6.3, 1.9, .55, 1.1, .75, .25, 2, bk)
    finish("koenigArm", 2, .5, False)
    sweep([(0, .5, 0), (.1, -1.4, .1), (.15, -3.2, .1)], [1.15, 1.0, 1.25], bk, 14, deg=80)
    for k in range(4):
        a = (k - 1.5) * .6
        sweep([(.15, -3.0, .5), (.15 + math.sin(a) * 1.3, -3.4, .1 + math.cos(a) * 1.5), (.15 + math.sin(a) * 2.0, -3.95, .1 + math.cos(a) * 2.2)], [.6, .45, .15], bk, 8)
    leafy(.3, -1.2, .5, .8, .9, 6)
    finish("koenigBein", 2, .5, False)


def angriff():
    bk = lambda p, n: mix(mix(lin(0x6a4526), lin(0xb98a52), nz(p, 1.2, 3)), lin(0x8ad83a), smooth(3.4, 5.6, p.y))
    for i in range(6):
        a = i / 6 * TAU
        r = 1.6 if i % 2 else 2.4
        h = 5.6 - (i % 3) * .9
        sweep([(math.cos(a) * r, -1, math.sin(a) * r), (math.cos(a) * r * 1.25, h * .35, math.sin(a) * r * 1.25), (math.cos(a + .5) * r * .75, h * .75, math.sin(a + .5) * r * .75), (math.cos(a + .9) * r * .3, h, math.sin(a + .9) * r * .3)], [.75, .55, .34, .05], bk, 8)
    finish("wurzel", 2, .5)
    lathe(0, 0, 0, [(0, -1.55), (.25, -1.35), (.95, -.7), (1.12, .1), (1.0, .5)], lambda p, n: mix(lin(0xa85a1a), lin(0xffb84a), nz((p.x, p.y * .3, p.z), 1.6)), 20, "gloss", 80)
    lathe(0, 0, 0, [(.9, .32), (1.28, .4), (1.2, .85), (.7, 1.25), (0, 1.38)], lambda p, n: mix(lin(0x6a4526), lin(0xa87a48), noise.voronoi(p * 3.2)[0][0] * 2), 20, deg=60)
    cyl(0, 1.3, 0, .16, .12, .6, 0x6a4526, 7)
    finish("eichel", 1, .4, False)


def stones(k):
    return moss_on((0xc2b8aa, 0xa89e92, 0xd0c6b4)[k % 3], k, .95)


def ruine():
    rnd = random.Random(8)
    k = 0
    for r in range(6):
        x = -4.5 + (r % 2) * -.5
        while x < 4.4:
            w = rnd.uniform(1.2, 1.9)
            a, b = max(x, -4.5), min(x + w, 4.5)
            x += w
            top = 5.6 - 2.6 * smooth(.5, 4.2, (a + b) / 2) + rnd.uniform(-.4, .5)
            if b - a < .4 or r * .98 > top or (1.5 < r * .98 < 4 and a < -1 and b > -3.0):
                continue
            cube(a + .04, r * .98, -.62 + rnd.uniform(-.07, .07), b - .04, r * .98 + .94, .62 + rnd.uniform(-.07, .07), stones(k), .12)
            k += 1
    leafy(-3.6, 5.9, 0, .8, .55, 1)
    leafy(3.2, 3.2, .1, .8, .5, 4)
    for s in range(3):
        pts = [(-4 + s * .5 + math.sin(t * 1.3 + s) * .3, 5.6 - t * .9, .72) for t in range(6 - s)]
        sweep(pts, [.07] * len(pts), 0x3f7a28, 5)
        for q in pts:
            leafy(q[0], q[1], q[2] + .05, .3, .9, q[1] + s, sub=1)
    finish("ruineMauer", 2, .75)
    R = 5.4
    k = 0
    for r in range(11):
        for i in range(15):
            a = (i + (r % 2) * .5) / 15 * TAU
            da = abs(math.atan2(math.sin(a - math.pi / 2), math.cos(a - math.pi / 2)))
            top = 5 + 6 * (.5 + .5 * math.cos(a - 4.3)) + rnd.uniform(-.4, .4)
            if r > top or (da < .36 and r < 5):
                continue
            cube(-1.08, -.48, -.62, 1.08, .48, .62, stones(k), .13)
            place_last(M(math.cos(a) * R, r + .48, math.sin(a) * R, 0, math.pi / 2 - a, 0))
            k += 1
    for i in range(7):
        a = 3.4 + i * .42
        leafy(math.cos(a) * R, 5.6 + 6 * (.5 + .5 * math.cos(a - 4.3)), math.sin(a) * R, .85, .5, i)
    finish("ruineTurm", 3, .75)
    lay = M(0, 0, 0, -math.pi / 2, 0, 0)
    plate([(math.cos(j / 16 * TAU) * 2.2, math.sin(j / 16 * TAU) * 2.2) for j in range(16)], -.5, .22, moss_on(0xd8ceba, 1, .4), m=lay)
    for ring, (r0, r1, n) in enumerate(((2.35, 5.2, 10), (5.35, 8.4, 16))):
        for i in range(n):
            if ring and i in (3, 4, 11):
                continue
            a0, a1 = i / n * TAU, (i + 1) / n * TAU - .05
            pt = lambda rr, t: (math.cos(a0 + (a1 - a0) * t) * rr, math.sin(a0 + (a1 - a0) * t) * rr)
            plate([pt(r1, j / 4) for j in range(5)] + [pt(r0, 1 - j / 4) for j in range(5)], -.5, .2 + rnd.uniform(-.05, .05), moss_on((0xc8bfae, 0xb0a698, 0xd8ceba)[(i + ring) % 3], i, .55), m=lay)
    for i in range(6):
        plate([(0, .3), (.45, 1.0), (0, 1.95), (-.45, 1.0)], .2, .3, 0x4ac890, "gloss", M(0, 0, 0, -math.pi / 2, i / 6 * TAU, 0))
    finish("ruineBoden", 1, .5, False)


def stamm():
    """hohler Riesenstamm zum Durchlaufen, 13 lang entlang z"""
    n, L = 22, 13
    bk = bark_col(0x6a4526, 0xa87a48)
    bm = bmesh.new()
    rings = []
    zs = [-L / 2 + i * L / 9 for i in range(10)]
    for ro, seq in ((3.75, zs), (3.05, zs[::-1])):
        for z in seq:
            ring = []
            for i in range(n):
                a = i / n * TAU
                w = 1 + .05 * math.sin(a * 7 + z * .3) + .04 * math.sin(a * 3 - z * .5)
                jag = .7 * math.sin(a * 5) + .4 * math.sin(a * 9 + 2) if abs(z) > L / 2 - .1 else 0
                ring.append(bm.verts.new((math.cos(a) * ro * w, math.sin(a) * ro * w + 2.75, z + jag * .6)))
            rings.append(ring)
    for k in range(len(rings)):
        P, C = rings[k], rings[(k + 1) % len(rings)]
        for i in range(n):
            bm.faces.new((P[i], P[(i + 1) % n], C[(i + 1) % n], C[i]))
    def col(p, nn):
        if math.hypot(p.x, p.y - 2.75) < 3.35:
            return mix(lin(0x9a6838), lin(0xe0ac6c), nz((p.x, p.y, p.z * .2), 1.6))
        return mix(bk(p, nn), mix(lin(0x4f9a2c), lin(0xa0dc4a), nz(p, 2)), smooth(.35, .7, nn.y + (nz(p, .8, 3) - .5)))
    add(bm, col, "std", 60)
    for i in range(7):
        a = 1.2 + (i * 1.7 % 1.0)
        leafy(math.cos(a) * 3.6, 2.7 + math.sin(a) * 3.6, -5 + i * 1.6, .9, .5, i)
    finish("hohlStamm", 4, .55)


def kleines():
    for x in (-2.7, 0, 2.7):
        B.rb(x, 1.05, 0, .42, 2.3, .42, .12, 2, bark_col(0x7a5230, 0xb98a58))
    for y in (.85, 1.65):
        sweep([(-3.1, y, .05), (0, y + .08, -.03), (3.1, y - .03, .05)], [.15, .17, .15], wood_col(0x9a6c40), 7)
    leafy(-2.6, .15, .3, .45, .7, 1)
    finish("waldZaun", 1.2, .6)
    sweep([(0, -.3, 0), (.1, 2.5, 0), (-.1, 5.0, 0), (.45, 6.6, 0), (1.7, 7.0, 0), (2.3, 6.5, 0)], [.34, .24, .2, .18, .13, .07], bark_col(0x7a5230, 0xb98a58), 9)
    cyl(2.2, 5.75, 0, .55, .12, .4, 0x4a7a3a, 6, "metal")
    cyl(2.2, 4.75, 0, .4, .44, 1.0, lambda p, n: mix(lin(0xffc040), lin(0xfff0b0), smooth(.5, .1, abs(p.y - 5.2))), 6, "glow")
    cyl(2.2, 4.6, 0, .5, .45, .17, 0x4a7a3a, 6, "metal")
    sweep([(2.2, 6.55, 0), (2.2, 6.0, 0)], [.04, .04], 0x3a3a44, 5)
    leafy(.1, .2, .1, .7, .6, 3)
    finish("waldLampe", 1.6, .6)
    B.rb(0, .25, 0, 5.4, .7, 2.6, .2, 3, 0x6a4526)
    for i in range(6):
        for z in (1.32, -1.32):
            cube(-2.75 + i * .92, 0, z - .1, -2.75 + i * .92 + .86, .75, z + .1, wood_col(0xb08048, i), .05)
    for i in range(12):
        x, z = -2.2 + (i % 6) * .88, -.6 + (i // 6) * 1.2
        for k in range(4):
            a = k * 1.6 + i
            sweep([(x, .5, z), (x + math.cos(a) * .22, 1.0, z + math.sin(a) * .22), (x + math.cos(a) * .4, 1.35 + (k % 2) * .2, z + math.sin(a) * .4)], [.05, .09, .02], 0x5aa838, 4)
        ico(.2, 1, M(x, 1.55, z, 0, 0, 0, 1, 1.3, 1), (0xb06aff, 0xffffff, 0xff7ab0, 0xffcf2a)[i % 4])
    finish("kraeuterBeet", 1, .55)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    patch("blumeRot", (0xff3a32, 0xff5a2a, 0xfff6ee, 0xff3a32), 3)
    patch("blumeLila", (0xb45aff, 0xffffff, 0x7a6aff, 0xff7ad0), 5)
    patch("blumeGelb", (0xffcf2a, 0xffffff, 0xffcf2a, 0xff9ad8), 9)
    hop()
    giant("riesenPilz", 0xf0402e, 0xfff4e0, 5, 11, 5.6)
    giant("zauberPilz", 0x7a4ae0, 0xb99aff, 9, 9, 4.6, 0x4ad8f0)
    for f in (leucht, baum, glocke, reh, hase, koenig, angriff, ruine, stamm, kleines):
        f()
    write_pack("wald")
