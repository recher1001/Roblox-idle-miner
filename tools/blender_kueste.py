"""
Modelle für die Nebelküste (docs/js/zkueste.js).
Aufruf:  python tools/blender_kueste.py   ->  docs/js/assets_kueste.js
Koordinaten wie im Spiel: x rechts, y oben, z nach vorn.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
import blender_assets as B
from blender_assets import lin, mix, smooth, nz, M, add, cube, cyl, lathe, ico, rb, sweep, torus, plate, wood_col, two, eye, finish, remeshed

WHITE, RED, BLUE, TEAL, GOLD = 0xfff6e4, 0xf0483a, 0x2f8fe0, 0x24b8b0, 0xffc02a
DECK = [0xdba868, 0xd09a5c, 0xc48a4e]
HULL = [0xc88c50, 0xb87a42, 0xd49a5e, 0xa96e3a]
BOX = ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))


def plank(a, b, h, t, color):
    """Brett von a nach b (Unterkante), Höhe h, Dicke t"""
    a, b = Vector(a), Vector(b)
    d = b - a
    s = Vector((d.z, 0, -d.x)).normalized() * t / 2
    u = Vector((0, h, 0))
    bm = bmesh.new()
    v = [bm.verts.new(p) for p in (a - s, a + s, b + s, b - s, a - s + u, a + s + u, b + s + u, b - s + u)]
    for f in BOX:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.05, segments=1, affect="EDGES")
    add(bm, color, "std", 30)


# ---- Leuchtturm: diese Zahlen stehen genauso in zkueste.js (TURM)
A0, DA, STEPS, RISE = 4.71, .2, 69, .55
TOP = STEPS * RISE
GA, GB = -.34, 3.5  # Balkon von..bis (Winkel)


def pol(a, r, y):
    return Vector((math.cos(a) * r, y, math.sin(a) * r))


def wedge(a, b, r0, r1, y0, y1, color):
    bm = bmesh.new()
    p, q = [[bm.verts.new(pol(t, r, y)) for r, y in ((r0, y0), (r1, y0), (r1, y1), (r0, y1))] for t in (a, b)]
    for k in range(4):
        bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
    bm.faces.new(p); bm.faces.new(q)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.05, segments=1, affect="EDGES")
    add(bm, color, "std", 35)


def m_leuchtturm():
    lathe(0, 0, 0, [(7.4, -4), (7.3, .2), (7.0, .8), (6.0, 1.0)], two(0xe8d6b4, 0xb89a72, -2, 1), 28)
    rad = lambda y: 5.75 - y / TOP + .25 * math.exp(-y / TOP * 14)
    ys = [.9 + (TOP - 2.2) * i / 7 for i in range(8)]
    for i in range(7):
        a, b = ys[i], ys[i + 1]
        c = lin(RED if i % 2 else WHITE)
        lathe(0, 0, 0, [(rad(a), a), (rad((a + b) / 2), (a + b) / 2), (rad(b), b)], lambda p, n, c=c: c * (.93 + .1 * nz(p, .5, 2)), 28, "std", 80)
    lathe(0, 0, 0, [(rad(TOP - 1.3), TOP - 1.3), (5.0, TOP - 1.1), (5.4, TOP - .5), (5.4, TOP - .35)], WHITE, 28)
    for a, y in ((5.6, 7), (1.2, 12.5), (3.3, 18), (5.6, 23.5), (1.2, 29), (3.3, 33)):
        m = Matrix.Translation(pol(a, rad(y) - .05, y)) @ Matrix.Rotation(math.pi / 2 - a, 4, "Y")
        for r, d, c in ((1.15, .5, GOLD), (.78, .65, 0x7fd8f4)):
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r * .95, depth=d)
            bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
            add(bm, c, "gloss", 35)
    m = Matrix.Translation(pol(4.0, 5.75, 1.0)) @ Matrix.Rotation(math.pi / 2 - 4.0, 4, "Y")
    arch = lambda w, h: [(-w, 0), (w, 0), (w, h)] + [(math.cos(t) * w, h + math.sin(t) * w) for t in [math.pi * k / 8 for k in range(1, 8)]] + [(-w, h)]
    plate(arch(1.85, 3.0), -.3, .45, GOLD, "std", m)
    plate(arch(1.45, 2.9), -.3, .6, BLUE, "gloss", m)
    ico(.17, 1, m @ M(.9, 2.2, .75), GOLD, "metal")
    for i in range(STEPS):
        a, y = A0 + i * DA, (i + 1) * RISE
        wedge(a - DA * .56, a + DA * .56, 4.7, 9.7, y - .42, y, wood_col(DECK[i % 3], i))
        if i % 3 == 0:
            sweep([pol(a, 9.2, y - .4), pol(a, rad(y) - .1, y - 3.2)], [.16, .2], 0x9a6434, 6)
        if i % 2 == 0:
            cyl(*pol(a, 9.55, y - .1), .12, .1, 2.15, WHITE, 6)
    pts = [pol(A0 + (i / 2 - .5) * DA, 9.55, (i / 2 + 1) * RISE + 2.0) for i in range(STEPS * 2 - 1)]
    sweep(pts, [.15] * len(pts), WHITE, 6)
    cyl(*pol(A0 - .1, 9.55, 0), .2, .18, 2.6, WHITE, 8)
    ico(.34, 2, M(*pol(A0 - .1, 9.55, 2.75)), GOLD, "metal")
    lathe(0, 0, 0, [(0, TOP - .4), (5.4, TOP - .4), (5.4, TOP), (0, TOP)], wood_col(DECK[1], 4), 28)
    for i in range(20):
        a, b = GA + (GB - GA) * i / 20, GA + (GB - GA) * (i + 1) / 20
        wedge(a + .01, b - .01, 5.2, 9.7, TOP - .42, TOP, wood_col(DECK[i % 3], i + 50))
        if i % 3 == 1:
            sweep([pol(a, 9.1, TOP - .4), pol(a, 4.9, TOP - 3.6)], [.18, .24], WHITE, 6)
    m1 = GA + 2 * math.pi - .55
    for h in (1.2, 2.25):
        sweep([pol(GA + .06 + (GB - GA - .06) * i / 30, 9.5, TOP + h) for i in range(31)] + [pol(GB, 5.3, TOP + h)], [.13] * 32, WHITE, 6)
        sweep([pol(GB + (m1 - GB) * i / 16, 5.25, TOP + h) for i in range(17)], [.13] * 17, WHITE, 6)
    for i in range(13):
        cyl(*pol(GA + .06 + (GB - GA - .06) * i / 12, 9.5, TOP), .13, .11, 2.3, WHITE, 6)
    for i in range(8):
        cyl(*pol(GB + (m1 - GB) * i / 7, 5.25, TOP), .13, .11, 2.3, WHITE, 6)
    lathe(0, TOP, 0, [(2.75, 0), (2.75, 1.1), (2.5, 1.2)], RED, 20)
    lathe(0, TOP, 0, [(0, 1.2), (1.0, 1.2), (1.0, 1.7), (0, 1.75)], 0x8a8f9a, 14, "metal")
    for i in range(8):
        cyl(*pol(i / 8 * 2 * math.pi, 2.5, TOP + 1.1), .1, .1, 4.1, WHITE, 6)
    lathe(0, TOP, 0, [(2.9, 5.1), (3.3, 5.2), (3.2, 5.5), (2.5, 6.6), (1.3, 7.6), (.35, 8.1), (.2, 8.6), (0, 8.7)], two(0xff5a44, 0xd8362c, TOP + 5, TOP + 8), 24, "gloss", 50)
    ico(.45, 2, M(0, TOP + 9.0, 0), GOLD, "metal")
    finish("leuchtturm", 3, .6, True, .4)


# ---- Schiffswrack: Bug bei -x, vorn offen, hinten Deck
def half(x, y):
    w = 6.3 * max(0, 1 - (abs(x) / 19.5) ** 2.6) ** .75 if x < 0 else 6.3 - (x / 18) ** 2
    return w * (.8 + .2 * smooth(0, 5, y))


def m_schiff():
    rnd = random.Random(4)
    R = .95
    for s in (-1, 1):
        for j in range(8):
            for k in range(12):
                a = -18 + k * 3
                b, y = a + 3, j * R - .25
                if a < 0 and (j >= [2, 3, 3, 2, 3, 4][k] or (s < 0 and k in (3, 4))):
                    continue
                c = BLUE if j == 6 and a >= 0 else 0xfff0d0 if j == 7 and a >= 0 else HULL[(j * 5 + k * 3) % 4]
                plank((a + .04, y, s * half(a, y)), (b - .04, y + (rnd.uniform(-.25, .1) if a < 0 else 0), s * half(b, y)), R - .06, .32, wood_col(c, j * 7 + k))
        for x in (-16.5, -13.5, -10.5, -7.5, -4.5, -1.5, 1.2, 6, 11, 16):
            hh = 7.6 if x > 0 else 6.2 + 1.2 * math.sin(x * 2.1)
            sweep([(x, -.2, s * .3)] + [(x, y, s * (half(x, y) - .3) * (1 if y > .5 else .9)) for y in (0, 1.5, 3, 4.5, hh)], [.32, .34, .33, .3, .28, .2], wood_col(0x9a6434, x), 7)
    sweep([(16, -.35, 0), (-10, -.35, 0), (-17, .1, 0), (-20, 2.6, 0), (-21.6, 6, 0), (-22.6, 8.6, 0)], [.5, .55, .55, .5, .42, .3], wood_col(0x9a6434, 3), 8)
    ico(.75, 2, M(-22.8, 9.2, 0), GOLD, "metal")
    for i in range(12):
        cube(2 if i % 4 == 1 else rnd.uniform(-9, -4), .02, -4.6 + i * .8, 17.4, .2, -3.9 + i * .8, wood_col(HULL[i % 4], i), .04)
    for j in range(9):
        y = j * R - .25
        cube(17.85, y, -half(18, y), 18.25, y + R - .05, half(18, y), wood_col(HULL[j % 4], j), .05)
    for z in (-2.7, 0, 2.7):
        cube(18.15, 4.1, z - .95, 18.45, 6.2, z + .95, GOLD, .08, "gloss")
        cube(18.2, 4.35, z - .7, 18.55, 5.95, z + .7, 0xffe08a, .04, "glow")
    for i in range(14):
        z = -5.6 + i * .8
        for x0, x1 in (((1, 11.2),) if not 5 <= i <= 8 else ((1, 5.2), (9.2, 11.2))):
            cube(x0 + rnd.uniform(-.5, .2), 6.35, z + .03, x1, 6.6, z + .77, wood_col(DECK[i % 3], i * 3), .04)
        cube(11, 8.4, z + .02, 18.2, 8.65, z + .77, wood_col(DECK[(i + 1) % 3], i * 5), .04)
    for x in (2, 5, 9.6):
        cube(x, 5.95, -5.6, x + .4, 6.36, 5.6, wood_col(0x9a6434, x), .05)
    cube(10.95, 6.5, -5.5, 11.2, 8.42, 5.5, wood_col(0xb87a42, 9), .04)
    cube(9.9, 6.6, -4.6, 11, 7.6, -1.9, wood_col(0xd49a5e, 9), .06)
    for s in (-1, 1):
        for x0, x1, y in ((1.2, 10.8, 7.3), (11.2, 18, 9.0)):
            at = lambda t: x0 + (x1 - x0) * t
            n = int((x1 - x0) / 1.2)
            for i in range(n + 1):
                cyl(at(i / n), y - .7 if x0 < 10 else y - .4, s * (half(at(i / n), 7) - .1), .14, .1, 1.7, 0xfff0d0, 7)
            sweep([(at(i / 5), y + 1.1, s * (half(at(i / 5), 7) - .1)) for i in range(6)], [.2] * 6, wood_col(0xb87a42, 5), 7)
    sweep([(18.1, 10.1, -5.2), (18.1, 10.1, 5.2)], [.2, .2], wood_col(0xb87a42, 5), 7)
    # Rampe vom Sand aufs Deck
    a, L = math.atan2(6.6, 9.4), math.hypot(6.6, 9.4)
    for i in range(5):
        cube(-3.4 - L / 2, 3.12, .5 + i * .85, -3.4 + L / 2, 3.36, 1.28 + i * .85, wood_col(HULL[i % 4], i + 30), .05, rot=(0, 0, a))
    for i in range(9):
        t = (i + .5) / 9
        cube(-8.22 + 9.4 * t, 6.6 * t + .1, .5, -7.98 + 9.4 * t, 6.6 * t + .34, 4.7, 0x9a6434, .04, rot=(0, 0, a))
    # Mast mit gestreiftem Segel, Ausguck, Fahne
    sweep([(3.2, 0, -.2), (3.0, 7, -.2), (2.2, 15, .4), (1.6, 21, .9)], [.62, .58, .46, .3], wood_col(0xb87a42, 6), 9)
    sweep([(2.7, 16.2, -6.4), (2.3, 16.6, .2), (2.7, 15.8, 7)], [.18, .28, .18], wood_col(0xb87a42, 7), 7)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=16, y_segments=10, size=1)
    for v in bm.verts:
        u, w = v.co.x, v.co.y
        v.co = Vector((1.9 - 1.5 * (1 - w * w) * (1 - .3 * u * u), 13 + w * 3.1 - 1.2 * nz((u * 2.2, 3, 0), 1.6) * smooth(.2, -1, w), u * 5.8 + .3))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.08)
    add(bm, lambda p, n: lin(RED if int((p.z + 20) / 1.65) % 2 else 0xfff6e0) * (.92 + .1 * nz(p, 1)), "std", 80)
    lathe(1.75, 18.4, .75, [(0, 0), (1.3, 0), (1.55, 1.3), (1.45, 1.35), (1.2, .15), (0, .15)], wood_col(0xc88c50, 2), 14)
    plate([(0, 0), (3.2, -.3), (2.5, .9), (3.2, 2), (0, 1.8)], -.04, .04, TEAL, "std", M(1.55, 20, 1.1, 0, -math.pi / 2, 0))
    for s in (-1, 1):
        for x in (4.5, 7.5):
            sweep([(1.9, 17.5, .5), (x, 7.6, s * (half(x, 7) - .1))], [.07, .07], 0xe8d29a, 5)
    # Steuerrad, Laternen, Fracht
    cyl(12.6, 8.6, 0, .3, .22, 1.7, wood_col(0xb87a42, 1), 8)
    torus(12.35, 11, 0, 1.15, .13, wood_col(0xb87a42, 1), rot=(0, 0, math.pi / 2), a=20, b=7)
    c = Vector((12.35, 11, 0))
    for i in range(4):
        d = Vector((0, math.sin(i * math.pi / 4), math.cos(i * math.pi / 4))) * 1.55
        sweep([c - d, c + d], [.08, .08], 0x9a6434, 6)
    for z in (-4.9, 4.9):
        cyl(17.6, 8.6, z, .12, .1, 3.4, 0x6e4426, 6)
        ico(.5, 2, M(17.6, 12.3, z), 0xffd070, "glow")
        lathe(17.6, 12.7, z, [(.65, 0), (.2, .5), (0, .6)], GOLD, 10, "metal")
    for x, y, z, s, r in ((15.6, .2, -3.2, 2.0, .2), (13.2, .2, -3.6, 1.6, .7), (15.5, 2.2, -3.1, 1.4, .5)):
        rb(x, y + s / 2, z, s, s, s, .12, 1, wood_col(0xd49a5e, x), rot=(0, r, 0))
    for x, z in ((12.6, 3.7), (14.6, 3.9)):
        lathe(x, .2, z, [(0, 0), (.75, 0), (.98, .9), (.98, 1.4), (.75, 2.3), (0, 2.3)], wood_col(0xb87a42, x), 14)
        for y in (.65, 1.95):
            torus(x, y, z, .9, .08, GOLD, "metal", a=16, b=5)
    finish("schiff", 3.5, .7, True, .36)


# ---- Boote
def hull(L, W, H, color, stripe, inner, n=12):
    bm = bmesh.new()
    rows, rim = [], ([], [])
    for k in range(n + 1):
        t = k / n
        z = -L / 2 + L * t
        w = W / 2 * (min(1, .72 + t * 1.2) if t < .3 else max(.02, 1 - ((t - .3) / .7) ** 2.4))
        top = H * (1 + .28 * t ** 3 + .06 * (1 - t) ** 2)
        base = H * .55 * smooth(.72, 1, t)
        row = []
        for j in range(9):
            x = math.cos(math.pi * j / 8)
            y = 1 - math.sin(math.pi * j / 8) ** .8
            row.append(bm.verts.new((abs(x) ** .7 * (1 if x > 0 else -1) * w, base + (top - base) * y, z + .06 * L * y * smooth(.7, 1, t))))
        rows.append(row)
        for s in (0, 1):
            rim[s].append((w * (1 - 2 * s), top, z + .06 * L * smooth(.7, 1, t)))
    for a, b in zip(rows, rows[1:]):
        for j in range(8):
            bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    bm.faces.new(rows[0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.16)
    c0, c1, ci = lin(color), lin(stripe), lin(inner)
    add(bm, lambda p, nn: ci if nn.x * p.x < -.05 or nn.y > .55 else c1 if p.y > H * .72 else c0, "std", 50)
    for s in (0, 1):
        sweep(rim[s], [.13] * (n + 1), wood_col(0xb87a42, s), 6)


def m_boot():
    hull(8, 3.4, 1.5, TEAL, 0xffffff, 0xc48a4e)
    for z in (-2.4, -.2, 1.8):
        w = 1.4 if z < 1 else 1.05
        cube(-w, .85, z - .4, w, 1.0, z + .4, wood_col(0xdba868, z), .04)
    for s in (-1, 1):
        sweep([(s * .7, 1.2, 1.8), (s * 1.9, 1.75, -.6), (s * 3.1, 1.0, -3.0)], [.09, .09, .08], 0xdba868, 6)
        rb(s * 3.3, .85, -3.5, .16, .5, 1.4, .07, 1, RED, rot=(.25, s * -.45, 0))
    finish("boot", 1.6, .6, False, .4)


def m_kutter():
    hull(17, 6.4, 3.4, RED, 0xffffff, 0xc48a4e, 14)
    cube(-2.7, 1.9, -7.6, 2.7, 2.1, 5.6, wood_col(0xdba868, 1), .03)
    rb(0, 4.3, -2.6, 3.9, 4.6, 4.2, .35, 2, WHITE)
    rb(0, 6.8, -2.5, 4.7, .5, 5.0, .22, 2, BLUE, mat="gloss")
    for s in (-1, 1):
        cube(s * 1.9 - .1, 4.3, -3.9, s * 1.9 + .1, 5.7, -1.2, 0x7fd8f4, .05, "gloss")
        torus(s * 2.05, 3.3, -2.6, .62, .2, 0xff8a2a, rot=(0, 0, math.pi / 2), a=16, b=8)
    cube(-1.5, 4.3, -.6, 1.5, 5.7, -.42, 0x7fd8f4, .05, "gloss")
    cyl(0, 7, -3.6, .55, .5, 1.7, GOLD, 12, bev=.08)
    sweep([(0, 2, 2.2), (0, 12.6, 2.0)], [.24, .14], wood_col(0xb87a42, 1), 8)
    for e, n in (((0, 5.6, 9.2), 7), ((0, 6.9, -7.6), 8)):
        a, b = Vector((0, 12.4, 2)), Vector(e)
        at = lambda t: a.lerp(b, t) - Vector((0, math.sin(t * math.pi) * .7, 0))
        sweep([at(i / 10) for i in range(11)], [.04] * 11, 0xfff0d0, 4)
        for i in range(1, n + 1):
            plate([(-.42, 0), (.42, 0), (0, -.95)], -.03, .03, [RED, GOLD, BLUE, 0x3ac86a, 0xff7ac0][i % 5], "std", Matrix.Translation(at(i / (n + 1))) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
    finish("kutter", 2.6, .65, False, .4)


# ---- Hafen
def m_steg():
    """x -3.2..3.2, z 0..12, Oberkante y=0, Pfosten bis -9"""
    for i in range(12):
        cube(-3.2, -.3, i + .04, 3.2, 0, i + .96, wood_col(DECK[i % 3], i), .05)
    for s in (-1, 1):
        cube(s * 2.4 - .2, -.75, 0, s * 2.4 + .2, -.3, 12, wood_col(0x9a6434, s), .04)
        for z in (1.2, 7.2):
            cyl(s * 3.1, -9, z, .42, .38, 10.6, wood_col(0xa86c38, z), 9, deg=60)
            lathe(s * 3.1, 1.6, z, [(.46, 0), (.46, .25), (.25, .5), (0, .55)], 0xffffff, 9)
        sweep([(s * 3.1, 1.2 - .6 * math.sin(i / 8 * math.pi), 1.2 + 6 * i / 8) for i in range(9)], [.1] * 9, 0xffe0a0, 6)
    finish("steg", 2, .5, False, .45)


def house(name, wall, roof):
    W, D, H, trim = 8.4, 7.2, 5.4, 0xffffff
    rb(0, .1, 0, W + .7, 1.8, D + .7, .2, 1, two(0xf0dcb8, 0xc0a078, 0, 1))
    rb(0, 1 + H / 2, 0, W, H, D, .3, 2, lambda p, n: lin(wall) * (.9 if int((p.y + 20) / .62) % 2 else 1.0))
    ov, x0, x1 = 1.1, -W / 2 - .9, W / 2 + .9
    bm = bmesh.new()
    for s in (-1, 1):
        for i in range(7):
            t0, t1 = i / 7, min(1, (i + 1.18) / 7)
            za, zb = s * (D / 2 + ov) * (1 - t0), s * (D / 2 + ov) * (1 - t1)
            ya, yb = H + .7 + 4.7 * t0, H + .7 + 4.7 * t1
            v = [bm.verts.new(p) for p in ((x0, ya + .28, za), (x1, ya + .28, za), (x1, yb + .06, zb), (x0, yb + .06, zb), (x0, ya - .1, za), (x1, ya - .1, za), (x1, yb - .3, zb), (x0, yb - .3, zb))]
            for f in BOX:
                bm.faces.new([v[k] for k in f])
    add(bm, roof, "std", 25)
    sweep([(x0 - .1, H + 5.6, 0), (x1 + .1, H + 5.6, 0)], [.28, .28], trim, 7)
    f = D / 2
    for s in (-1, 1):
        plate([(-f, H + .9), (0, H + 5.3), (f, H + .9)], -.15, .15, wall, "std", Matrix.Translation((s * (W / 2 - .15), 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
        for z in (-1.9, 1.9):
            cube(s * W / 2 - .14, 3.0, z - .95, s * W / 2 + .14, 5.0, z + .95, trim, .06)
            cube(s * W / 2 - .2, 3.2, z - .75, s * W / 2 + .2, 4.8, z + .75, 0x7fd8f4, .03, "gloss")
        x = s * 2.75
        cube(x - .95, 3.0, f - .1, x + .95, 5.0, f + .14, trim, .06)
        cube(x - .75, 3.2, f - .1, x + .75, 4.8, f + .2, 0x7fd8f4, .03, "gloss")
        rb(x, 2.75, f + .35, 2.0, .45, .6, .1, 1, wood_col(0xb87a42, s))
        for i in range(4):
            ico(.26, 1, M(x - .7 + i * .47, 3.05 + (i % 2) * .08, f + .38), [0xff5a7a, 0xffd23a, 0xffffff][i % 3])
    cube(-1.2, 1, f - .1, 1.2, 4.9, f + .16, trim, .08)
    cube(-.95, 1, f - .1, .95, 4.65, f + .26, roof, .06, "gloss")
    ico(.14, 1, M(.68, 2.7, f + .32), GOLD, "metal")
    rb(2.6, H + 4.6, -1.6, 1.1, 3.0, 1.1, .12, 1, 0xfff0d8)
    rb(2.6, H + 6.2, -1.6, 1.4, .4, 1.4, .1, 1, roof)
    finish(name, 2.6, .6, True, .42)


def m_haeuser():
    house("hausBlau", 0x5ab8f0, 0xf0583a)
    house("hausRosa", 0xff9a8a, 0x2f8fd0)
    house("hausGelb", 0xffd860, 0x28a89a)


def m_kleines():
    lathe(0, 0, 0, [(0, -.6), (1.1, -.3), (1.35, .3), (1.1, .9), (.45, 2.6), (.4, 2.9), (0, 2.95)], lambda p, n: lin(0xffffff if .9 < p.y < 1.75 else RED), 16, "gloss", 50)
    ico(.35, 2, M(0, 3.25, 0), 0xffe08a, "glow")
    finish("boje", 1.5, .4, False)
    # Sonnenschirm mit Handtuch und Ball
    sweep([(0, 0, 0), (.5, 7.2, 0)], [.13, .11], 0xffffff, 8)
    n, bm = 16, bmesh.new()
    top = bm.verts.new((.52, 7.6, 0))
    rs = [[bm.verts.new((.5 + math.cos(i / n * 6.2832) * r, y - (.12 if i % 2 else 0), math.sin(i / n * 6.2832) * r)) for i in range(n)] for r, y in ((1.5, 7.25), (2.8, 6.55), (3.7, 5.65))]
    for i in range(n):
        bm.faces.new((top, rs[0][i], rs[0][(i + 1) % n]))
        for a, b in zip(rs, rs[1:]):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.07)
    add(bm, lambda p, nn: lin(0xff4a5a if int((math.atan2(p.z, p.x - .5) / 6.2832 + 1) * 8) % 2 else 0xfffaf0), "std", 30)
    rb(2.6, .1, 1.2, 2.5, .16, 5.2, .07, 4, lambda p, nn: lin(0x2ac0d8 if int((p.z + 20) / .9) % 2 else 0xffffff), rot=(0, .2, 0))
    ico(.85, 3, M(-1.9, .82, 1.9, .5, .3, .4), lambda p, nn: lin([0xff4a5a, 0xfffaf0, BLUE, 0xfffaf0, 0xffd23a, 0xfffaf0][int((math.atan2(p.z - 1.9, p.x + 1.9) / 6.2832 + 1) * 6) % 6]), "gloss")
    finish("schirm", 2.5, .55)
    # Sandburg
    sand = two(0xffe6a8, 0xe0b878, 0, 2.6)
    rb(0, .35, 0, 4.4, .9, 4.4, .25, 2, sand)
    for x, z, r, h in ((-1.6, -1.6, .75, 1.9), (1.6, -1.6, .75, 1.9), (-1.6, 1.6, .75, 1.7), (1.6, 1.6, .75, 1.7), (0, 0, 1.15, 3.0)):
        cyl(x, .4, z, r, r * .82, h, sand, 12, bev=.06)
        cyl(x, .4 + h, z, r * .95, .05, r * 1.3, sand, 12, deg=60)
    for s in (-1, 1):
        cube(-1.6, .6, s * 1.6 - .25, 1.6, 1.5, s * 1.6 + .25, sand, .08)
        cube(s * 1.6 - .25, .6, -1.6, s * 1.6 + .25, 1.5, 1.6, sand, .08)
    sweep([(0, 4.6, 0), (0, 6.2, 0)], [.05, .05], 0xb87a42, 5)
    plate([(0, 0), (1.1, -.35), (0, -.75)], -.03, .03, 0xff4a5a, "std", M(0, 6.15, 0))
    finish("sandburg", 1.6, .6)


def m_sammeln():
    bm = bmesh.new()
    n, rows = 25, []
    for j in range(7):
        t = j / 6
        r = .16 + 1.5 * t
        row = []
        for i in range(n):
            a = -1.25 + 2.5 * i / (n - 1)
            e = 1 + .05 * math.cos(a * 16) * t
            row.append(bm.verts.new((math.sin(a) * r * e, .22 + math.cos(a) * r * e * .92, (.55 * math.sin(t * math.pi * .62) + math.cos(a * 16) * .05 * t) * (1 - .3 * abs(a)))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.09)
    add(bm, lambda p, nn: mix(lin(0xffffff), lin(0xff7aa8), smooth(.3, 1.8, math.hypot(p.x, p.y)) * (.6 + .4 * math.cos(math.hypot(p.x, p.y) * 9))), "gloss", 60)
    finish("muschel", .9, .45)
    lathe(0, 0, 0, [(0, 0), (.42, 0), (.5, .1), (.5, 1.2), (.42, 1.45), (.2, 1.7), (.18, 2.1), (.24, 2.12), (.24, 2.24), (0, 2.24)], 0x3ad8a0, 14, "gloss", 50)
    cyl(0, 2.2, 0, .17, .19, .34, 0xc89058, 8)
    cube(-.36, .3, .4, .36, 1.15, .56, 0xfff0c0, .04)
    finish("flaschenpost", .9, .4, False)
    bm = bmesh.new()
    c = bm.verts.new((0, .42, 0))
    ring = []
    for i in range(10):
        a, r = i / 10 * 6.2832, 1.15 if i % 2 == 0 else .45
        ring.append((bm.verts.new((math.cos(a) * r * .55, .33, math.sin(a) * r * .55)), bm.verts.new((math.cos(a) * r, .05, math.sin(a) * r))))
    for i in range(10):
        p, q = ring[i], ring[(i + 1) % 10]
        bm.faces.new((c, p[0], q[0])); bm.faces.new((p[0], p[1], q[1], q[0]))
    add(bm, two(0xffa03a, 0xff6a3a, 0, .4), "gloss", 180)
    finish("seestern", .6, .4)


# ---- Tiere
def m_krabbenkoenig():
    red, hi, bel = lin(0xf0402a), lin(0xff8a4a), lin(0xffdca0)
    col = lambda p, n: mix(bel, mix(red, hi, max(0, n.y) * .6 + .25 * nz(p, .8, 2)), smooth(1.5, 2.5, p.y + n.y * .5))

    def shape(c):
        c.x *= 1.42
        c.y *= .74 if c.y > 0 else .5
        c.y += max(0, c.y) * .13 * math.cos(c.x * 1.9)
    ico(3.0, 4, M(0, 2.9, 0), col, "gloss", fn=shape)
    for s in (-1, 1):
        for i in range(4):
            a = -.95 + i * .55
            cyl(s * math.cos(a) * 4.05, 3.15, math.sin(a) * 2.9, .42, .05, 1.0, 0xffd890, 8, "gloss", rot=(math.sin(a) * .9, 0, -s * 1.25), deg=60)
        sweep([(s * 1.05, 4.6, 1.7), (s * 1.25, 5.6, 2.1)], [.34, .3], 0xff6a3a, 9, "gloss")
        eye(s * 1.28, 6.15, 2.2, .82, (s * -.12, -.05, 1))
        sweep([(s * .5, 7.05, 2.75), (s * 1.3, 7.05, 2.9), (s * 2.0, 7.35, 2.6)], [.12, .2, .1], 0x8a1c14, 6)
        ico(.35, 2, M(s * 2.1, 3.1, 2.75, 0, 0, 0, 1.2, .7, .5), 0xffa0a0)
        rb(s * .33, 2.5, 3.24, .3, .36, .2, .08, 1, 0xffffff)
    sweep([(-.9, 3.0, 3.05), (-.4, 2.72, 3.16), (0, 2.66, 3.18), (.4, 2.72, 3.16), (.9, 3.0, 3.05)], [.08, .15, .16, .15, .08], 0x5a1210, 8)
    lathe(0, 5.0, -.4, [(1.35, -.15), (1.45, 0), (1.45, .55), (1.3, .6), (1.25, 0)], GOLD, 20, "metal")
    for i in range(6):
        a = i / 6 * 6.2832 + .5236
        cyl(math.cos(a) * 1.38, 5.45, -.4 + math.sin(a) * 1.38, .42, .06, 1.15, GOLD, 6, "metal")
        ico(.2, 1, M(math.cos(a + .52) * 1.46, 5.28, -.4 + math.sin(a + .52) * 1.46), [BLUE, 0x3ac86a, 0xff5ab0][i % 3], "gloss")
    finish("kkBody", 3, .5, False, .45)
    # Schere: Ursprung = Schulter, zeigt nach vorn (rechts; links gespiegelt)
    c = two(0xff6a3a, 0xf0402a, -1, 1.5)
    sweep([(0, 0, 0), (1.0, .15, .7), (1.3, .3, 1.9)], [.6, .62, .7], c, 10, "gloss")
    ico(1.0, 3, M(1.2, .5, 3.5, 0, -.12, 0, 1.45, 1.25, 1.95), c, "gloss")
    for x, r, L, s in ((.55, .72, 2.9, -1), (1.75, .56, 2.3, 1)):
        P = [(x + (math.sin(k / 8 * math.pi) * .55 - k / 8 * .25) * s, .5, 4.6 + L * k / 8) for k in range(9)]
        sweep(P, [r * (1 - k / 8) ** .6 + .04 for k in range(9)], lambda p, nn: mix(lin(0xf8502e), lin(0xfff0d0), smooth(5.6, 7.2, p.z)), 9, "gloss", 180)
    finish("kkClaw", 2, .45, False, .5)
    # Bein: Ursprung = Hüfte, nach +x
    sweep([(0, 0, 0), (1.6, 1.0, 0), (2.9, .9, 0)], [.42, .4, .34], c, 9, "gloss")
    ico(.42, 2, M(2.9, .9, 0), 0xffa05a, "gloss")
    sweep([(2.9, .9, 0), (3.7, -.7, 0), (4.0, -2.35, 0)], [.34, .24, .06], two(0xff6a3a, 0xffd890, -2.3, 0), 9, "gloss")
    finish("kkLeg", 1.5, .4, False, .5)


def m_moewe():
    w, g = lin(0xffffff), lin(0xa8c0d8)

    def body(c):
        k = 1 - .45 * smooth(.1, -.62, c.z) ** 1.5
        c.x *= .95 * k
        c.y = c.y * k + .18 * smooth(-.2, -.6, c.z)
        c.z *= 1.75
    ico(.62, 3, M(0, 1.15, 0), lambda p, n: mix(w, g, smooth(.3, .9, n.y) * smooth(.5, -.2, p.z)), fn=body)
    ico(.46, 3, M(0, 1.85, .85), 0xffffff)
    cyl(0, 1.78, 1.2, .16, .03, .62, 0xffa01e, 7, "gloss", rot=(math.pi / 2 + .12, 0, 0), deg=60)
    for s in (-1, 1):
        ico(.1, 1, M(s * .3, 1.95, 1.16), 0x20242e, "gloss")
        cyl(s * .22, 0, .05, .05, .05, .75, 0xffa01e, 5)
        cube(s * .22 - .14, 0, 0, s * .22 + .14, .07, .42, 0xffa01e, 0)
    finish("gullBody", 1, .35, True, .55)
    poly = [(0, .5), (.9, .62), (1.9, .42), (2.75, -.15), (1.9, -.22), (1.0, -.42), (0, -.5)]
    bm = bmesh.new()
    arc = lambda x: .16 * math.sin(min(1, x / 2.75) * math.pi)
    up, dn = [[bm.verts.new((x, h + arc(x), z)) for x, z in poly] for h in (.09, -.03)]
    bm.faces.new(up); bm.faces.new(dn)
    for i in range(7):
        bm.faces.new((up[i], up[(i + 1) % 7], dn[(i + 1) % 7], dn[i]))
    add(bm, lambda p, n: mix(mix(g, w, .25), lin(0x3a4458), smooth(2.05, 2.3, p.x)) if n.y > -.2 else w, "std", 40)
    finish("gullWing", 1, .2, False, .6)


# ---- Felsen
def cliff(name, blobs, tris, seed, grass=True, vox=.55):
    """Runder, warmer Küstenfels mit Schichten und Grasmütze"""
    bm = remeshed(blobs, vox, tris, .55, .22, seed, None, 3)
    a, b, c, d, d2 = lin(0xffe2b0), lin(0xe8b67c), lin(0xc88a5a), lin(0x8ed04a), lin(0x56a83a)

    def col(p, n):
        s = .5 + .5 * math.sin(p.y * 1.5 + 2.2 * noise.noise(Vector((p.x * .12, p.y * .2, p.z * .12 + seed))))
        k = mix(mix(c, b, s), a, smooth(.45, 1, s) * .7 + .25 * max(0, n.y)) * (.86 + .26 * nz(p, .45, seed))
        return mix(k, mix(d2, d, nz(p, .4, 3)), smooth(.5, .78, n.y) * smooth(3, 7, p.y)) if grass else k
    add(bm, col, "fix", 48)
    finish(name, 5, .7, True, .32)


def m_felsen():
    cliff("felsbogen", [(-9, 3, 0, 5.6, 1.2), (-9.5, 9, .5, 4.6, 1.2), (-6.5, 14.5, 0, 4.4, .8), (-1, 17, 0, 4.0, .75), (4.5, 15.5, 0, 4.4, .8), (8.5, 10, -.5, 4.8, 1.2), (9, 3, 0, 5.8, 1.2)], 1400, 3)
    cliff("felsnadel", [(0, 2, 0, 5.4, 1), (.4, 8, .2, 4.4, 1.2), (-.2, 14, 0, 3.8, 1.1), (.3, 19, 0, 3.4, .8)], 700, 8)
    cliff("felsklotz", [(0, 2, 0, 6, .9), (4.6, 1.5, 1, 4.4, .9), (-4.4, 1.4, -.6, 4.6, .8), (.8, 6, -.4, 4.4, .8)], 700, 14)
    cliff("felsstein", [(0, .8, 0, 2.6, .8), (1.9, .5, .6, 1.7, .8), (-1.4, .4, -.8, 1.7, .8)], 240, 21, False, .3)


def m_palmfern():
    sweep([(0, 0, 0), (.9, 5, .1), (3.0, 10, 0)], [.6, .4, .3], 0x8f7048, 5)
    for i in range(8):
        a, up = i * .785, .4 if i % 2 else 0
        bm = bmesh.new()
        rows = []
        for k in range(4):
            r = k / 3 * 5
            w = [.25, 1.0, .95, .1][k]
            c = Vector((3 + math.cos(a) * r, 10.1 + up * r - r * r * .1, math.sin(a) * r))
            sd = Vector((-math.sin(a), 0, math.cos(a))) * w
            dn = Vector((0, w * .5, 0))
            rows.append([bm.verts.new(q) for q in (c + sd - dn, c, c - sd - dn)])
        for p, q in zip(rows, rows[1:]):
            for u in (0, 1):
                bm.faces.new((p[u], q[u], q[u + 1], p[u + 1]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.04)
        add(bm, lambda p, n: mix(lin(0x2f6a24), lin(0xa8cc4a), smooth(1, 6, math.hypot(p.x - 3, p.z)) * .8), "std", 80, .6)
    finish("palmFern", 3, .7)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for k in list(globals()):
        if k.startswith("m_"):
            globals()[k]()
    B.write_pack("kueste")
