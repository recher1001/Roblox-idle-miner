"""
Schönere Hauptwelt: Arena, großes Schild, Leben auf den Wiesen.
Aufruf:  cd tools && python blender_welt.py   -> docs/js/assets_welt.js
Achsen wie im Spiel: x rechts, y oben, z nach vorn.
Arena-Teile haben ihren Ursprung in der Arena-Mitte (Radius = x).
"""
import math, os, random, sys, tempfile
import numpy as np
import bpy, bmesh
from mathutils import Vector
import blender_assets as B
from blender_assets import (lin, mix, smooth, nz, M, cube, cyl, lathe, ico, torus, sweep, plate, finish, write_pack,
                            stone_course, wood_col, tile_roof, lantern, flowerbox, barrel, crate)

TAU = 2 * math.pi
add = B.add
HERE = os.path.dirname(os.path.abspath(__file__))
_font = None


def font():
    """Spielschrift (woff2) für Blender umwandeln"""
    global _font
    if not _font:
        from fontTools.ttLib import TTFont
        f = TTFont(os.path.join(HERE, "../docs/fonts/lilita-latin.woff2"))
        f.flavor = None
        p = os.path.join(tempfile.mkdtemp(), "lilita.ttf")
        f.save(p)
        _font = bpy.data.fonts.load(p)
    return _font


def text(s, size, depth, color, m, mat="std", offset=0.0, bevel=0.0, res=3, deg=30):
    """3D-Schrift, Mitte bei (0,0), schaut nach +z"""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.font, cu.size, cu.extrude = s, font(), size, depth / 2
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.offset, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = offset, bevel, 0, res
    ob = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    ys = [v.co.y for v in bm.verts]
    xs = [v.co.x for v in bm.verts]
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    add(bm, color, mat, deg)
    bpy.data.objects.remove(ob)


# ---------------------------------------------------------------- Arena
SAND, SAND2, SAND3 = 0xe2c998, 0xcdb07c, 0xf2e2bc
TAN = math.tan(math.pi / 36)
LOD = 0


def sandy(base, s=0.0):
    b = lin(base)
    return lambda p, n: b * (.78 + .42 * nz((p.x, p.y * 1.6, p.z), .55, s)) * (.82 + .18 * smooth(0, 5, p.y))


def wedge(x0, x1, y0, y1, color, bev=0.0, mat="std", k=1.0):
    """Ringstück: Breite wächst mit dem Radius"""
    bm = bmesh.new()
    v = {}
    for x in (x0, x1):
        for y in (y0, y1):
            for s in (-1, 1):
                v[x, y, s] = bm.verts.new((x, y, s * (x * TAN * k + .02)))
    for q in ([(x0, y0), (x0, y1), (x1, y1), (x1, y0)],):
        for s in (-1, 1):
            bm.faces.new([v[a, b, s] for a, b in q])
        for i in range(4):
            a, b = q[i], q[(i + 1) % 4]
            bm.faces.new([v[a[0], a[1], -1], v[b[0], b[1], -1], v[b[0], b[1], 1], v[a[0], a[1], 1]])
    if bev and not LOD:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=1, affect="EDGES", profile=.7)
    add(bm, color, mat, 30)


def arch_poly(w, y0, y1, r, spring, sill, n):
    """Wandfläche mit Bogenöffnung (Umriss in z,y)"""
    p = [(-w, y0), (-w, y1), (w, y1), (w, y0)]
    if sill > y0:
        # Fenster: Schlitz nach unten schließen
        p = [(-w, y1), (w, y1), (w, sill), (r, sill)]
        p += [(math.cos(a / n * math.pi) * r, spring + math.sin(a / n * math.pi) * r) for a in range(n + 1)]
        return p + [(-r, sill), (-w, sill)]
    p += [(r, y0)] + [(math.cos(a / n * math.pi) * r, spring + math.sin(a / n * math.pi) * r) for a in range(n + 1)] + [(-r, y0)]
    return p


RY = M(0, 0, 0, 0, math.pi / 2, 0)


def arch_ring(x, r, y, n, col):
    """Bogensteine"""
    for i in range(n):
        a = (i + .5) / n * math.pi
        big = i == n // 2
        cube(x - .1, y + math.sin(a) * (r + .32) - (.55 if big else .42), math.cos(a) * (r + .32) - r * math.pi / n * .5, x + (.42 if big else .26), y + math.sin(a) * (r + .32) + (.55 if big else .42), math.cos(a) * (r + .32) + r * math.pi / n * .5, col, .05 if not LOD else 0, rot=(-(a - math.pi / 2), 0, 0))


def arena_seg(name):
    n = 5 if LOD else 10
    sd, sd2, sd3 = sandy(SAND, 2), sandy(SAND2, 5), sandy(SAND3, 1)
    wd = wood_col(0x9a6434, 2)
    # Innenwand: Steinsockel, Holzfelder, rot-goldene Kante
    wedge(40.5, 41.9, 0, 4.4, sd2)
    wedge(40.3, 40.6, 0, .9, sd, .08)
    for i in range(3):
        z = (i - 1) * 2.3
        cube(40.34, 1.05, z - 1.05, 40.55, 3.7, z + 1.05, wd, .05 if not LOD else 0)
        if not LOD:
            cube(40.24, 1.25, z - .16, 40.4, 3.5, z + .16, wood_col(0x6e4320, i), .04)
    wedge(40.2, 40.75, 3.75, 4.35, lin_f(0xc9302c), .06)
    wedge(40.1, 42.1, 4.35, 4.85, sd3, .1)
    if not LOD:
        wedge(40.05, 40.2, 4.5, 4.7, 0xffc21a, 0, "metal")
    # Tribüne: Stufen mit bemalter Kante
    for t in range(4):
        x0 = 41.9 + 2.4 * t + (.1 if t else 0)
        top = 5.2 + 4.2 * t
        wedge(x0, x0 + 2.6, 0 if t == 0 else top - 4.4, top, sd if t % 2 else sd2)
        wedge(x0 - .14, x0 + .5, top - .5, top + .07, [lin_f(0xd8433a), lin_f(0x3f74d0)][t % 2], .06)
        if not LOD:
            wedge(x0 - .1, x0 + .1, top - 2.5, top - 2.2, sd3)
    # Außenwand mit zwei Bogenreihen
    w = 51.9 * TAN + .02
    back = lambda p, n: mix(lin(0x17100c), lin(0x5a3a20), smooth(9, 1, p.y) * .35)
    wedge(50.0, 50.9, 0, 17.8, back)
    plate(arch_poly(w, 0, 8.4, 2.35, 4.9, 0, n), 50.6, 51.9, sd, m=RY)
    plate(arch_poly(w, 9.0, 16.6, 1.9, 13.2, 10.4, n), 50.6, 51.8, sd, m=RY)
    wedge(50.6, 51.8, 9.0, 10.41, sd)
    if not LOD:
        # Tür unten mit Eisenbändern, Laterne
        cube(50.88, 0, -2.3, 51.05, 5.0, 2.3, wd, 0)
        ico(2.3, 1, M(50.95, 4.95, 0, 0, 0, 0, .05, 1, 1), wd, "std", 30)
        for y in (1.2, 3.6):
            cube(51.0, y, -2.3, 51.14, y + .3, 2.3, 0x4a4652, 0, "metal")
        cube(51.0, 0, -.06, 51.1, 6.8, .06, 0x3a2412, 0)
        # Balkon oben
        for i in range(5):
            lathe(51.55, 10.4, (i - 2) * .78, [(.17, 0), (.1, .25), (.2, .6), (.1, 1.0), (.17, 1.2)], sd3, 6)
    cube(51.25, 11.55, -2.1, 51.95, 11.85, 2.1, sd3, .05 if not LOD else 0)
    arch_ring(51.9, 2.35, 4.9, 5 if LOD else 9, sd3)
    arch_ring(51.8, 1.9, 13.2, 5 if LOD else 7, sd3)
    # Gesimse
    wedge(50.6, 52.35, 8.3, 9.05, sd3, .14)
    wedge(50.6, 52.1, 0, .9, sd2, .1)
    wedge(50.0, 52.6, 16.5, 17.4, sd3, .16)
    if not LOD:
        for i in range(6):
            z = (i - 2.5) * 1.5
            cube(51.8, 15.95, z - .28, 52.4, 16.55, z + .28, sd2, .05)
    wedge(51.2, 52.3, 17.4, 18.4, sd)
    for s in (-1, 1):
        cube(51.2, 18.4, s * 2.25 - 1.0, 52.3, 19.5, s * 2.25 + 1.0, sd3, .1 if not LOD else 0)
    # Halbsäulen an der Fuge
    a = -math.pi / 36
    for y0, y1, r in ((.9, 8.3, .72), (9.05, 16.5, .6)):
        c, s = 52.05 * math.cos(a) / math.cos(a), -52.05 * TAN
        k = 6 if LOD else 10
        cyl(c, y0, s, r + .22, r + .22, .5, sd3, k)
        cyl(c, y0 + .5, s, r, r * .88, y1 - y0 - 1.3, sd3, k)
        cyl(c, y1 - .8, s, r * .9, r + .28, .45, sd3, k)
        cube(c - r - .35, y1 - .36, s - r - .35, c + r + .35, y1 + .02, s + r + .35, sd3, 0)
    finish(name, 3.2, .72, True, .3)


def lin_f(h):
    c = lin(h)
    return lambda p, n: c * (.85 + .3 * nz(p, 1.3, 6))


def arena_tuch():
    """Lange Fahne für die Außenwand, weiß (wird eingefärbt)"""
    c = lin(0xffffff)
    g = lambda p, n: c * (.72 + .28 * (math.sin(p.z * 3.4) * .5 + .5)) * (.8 + .2 * smooth(8, 15, p.y))
    bm = bmesh.new()
    N, K = 6, 8
    V = [[None] * (N + 1) for _ in range(K + 1)]
    for j in range(K + 1):
        for i in range(N + 1):
            z = (i / N - .5) * 2.7
            y = 15.4 - 7.6 * j / K
            if j == K:
                y -= 1.1 * (1 - abs(i / N - .5) * 2)
            V[j][i] = bm.verts.new((52.65 + math.sin(z * 3.4 + j * .5) * .1 + .12 * math.sin(j / K * 3), y, z))
    for j in range(K):
        for i in range(N):
            bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)], vec=(-.07, 0, 0))
    add(bm, g, "std", 60)
    finish("arenaTuch", 2, .4, False)
    # goldenes Zeichen und Stange, nicht eingefärbt
    cyl(52.6, 15.35, -1.65, .13, .13, 3.3, 0xffc21a, 8, "metal", rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        ico(.26, 1, M(52.6, 15.35, s * 1.7), 0xffd34a, "metal")
    torus(52.86, 12.2, 0, .85, .11, 0xffc21a, "metal", rot=(0, 0, math.pi / 2), a=16, b=5)
    for s in (-1, 1):
        cube(52.8, 11.35, -.08, 52.94, 13.05, .08, 0xffd34a, 0, "metal", rot=(s * .75, 0, 0))
        plate([(-.62, 0), (0, .26), (.62, 0), (0, .1)], 0, .12, 0xffe08a, "metal", m=M(52.82, 12.2, 0) @ M(0, 0, 0, s * .75, 0, 0) @ M(0, .72, 0, 0, math.pi / 2, 0))
    finish("arenaGold", 1.5, .3, False)


def pick(m, s, head=0xffd34a, stiel=0x8a5a30):
    """Spitzhacke, flach in x/y, Länge ca. 2*s"""
    st = len(B.parts)
    cube(-.09 * s, -1 * s, -.09 * s, .09 * s, .95 * s, .09 * s, wood_col(stiel, 3), .02 * s)
    out, inn = [], []
    for i in range(13):
        t = (i / 12 - .5) * 2
        out.append((t * s, (.92 - .42 * t * t + .1) * s))
        inn.append((t * s * .97, (.92 - .42 * t * t - .1 * (1 - t * t) - .02) * s))
    plate(out + inn[::-1], -.11 * s, .11 * s, head, "metal")
    cube(-.17 * s, .74 * s, -.15 * s, .17 * s, 1.08 * s, .15 * s, 0x6a5a4a, .02 * s, "metal")
    for p in B.parts[st:]:
        bmesh.ops.transform(p["bm"], matrix=m, verts=p["bm"].verts[:])


def arena_tor():
    sd, sd2, sd3 = sandy(SAND, 3), sandy(SAND2, 4), sandy(SAND3, 2)
    wd = wood_col(0x7a4a26, 2)
    rnd = random.Random(5)
    for s in (-1, 1):
        # runder Außenturm mit Ziegelhelm
        x, z = 51.0, s * 11.6
        lathe(x, 0, z, [(0, 0), (4.0, 0), (4.0, 1.2), (3.5, 1.7), (3.3, 9), (3.7, 9.2), (3.7, 9.9), (3.3, 10.1), (3.2, 19), (3.9, 19.8), (3.9, 21.2), (3.3, 21.2), (0, 21.2)], sd, 20, deg=28)
        for i in range(10):
            a = i / 10 * TAU
            cube(x + math.cos(a) * 3.55 - .45, 21.1, z + math.sin(a) * 3.55 - .6, x + math.cos(a) * 3.55 + .45, 22.4, z + math.sin(a) * 3.55 + .6, sd3, .08, rot=(0, -a, 0))
        # Steinreihen andeuten
        for i in range(26):
            a, y = rnd.uniform(-2.2, 2.2), rnd.choice((2.6, 4.2, 5.8, 7.4, 11.4, 13, 14.6, 16.2, 17.6))
            r = 3.36 if y < 9 else 3.26
            cube(x + math.cos(a) * r - .12, y, z + math.sin(a) * r - .55, x + math.cos(a) * r + .1, y + .6, z + math.sin(a) * r + .55, sandy(rnd.choice((SAND2, SAND3, 0xbfa070)), i), .05, rot=(0, -a, 0))
        for r in range(6):
            r0, r1 = 3.7 - r * .6, 3.7 - (r + 1) * .6
            y0 = 21.4 + r * 1.15
            k = 14 - r * 2
            for i in range(k):
                a = (i + (r % 2) * .5) / k * TAU
                c = lin(rnd.choice((0xd8412f, 0xc4372a, 0xe5563a))) * rnd.uniform(.88, 1.08)
                rm = (r0 + r1) / 2 + .15
                cube(x + math.cos(a) * rm - .18, y0, z + math.sin(a) * rm - math.pi * rm / k * 1.08, x + math.cos(a) * rm + .12, y0 + 1.42, z + math.sin(a) * rm + math.pi * rm / k * 1.08, lambda p, n, c=c: c, 0, rot=(0, -a, .48))
        cyl(x, 21.3, z, 3.35, .1, 6.9, 0x8a2a20, 12)
        ico(.45, 2, M(x, 28.3, z), 0xffd34a, "metal")
        cyl(x, 28.3, z, .09, .07, 3.4, 0xffc21a, 6, "metal")
        plate([(0, 0), (3.0, -.75), (0, -1.5)], -.05, .05, [0x3a7ae0, 0xe0453a][s > 0], m=M(x, 31.5, z, 0, -.5 * s, 0))
        # Fenster, Schild
        for y in (5.5, 14):
            cube(x + 3.05, y, z - .45, x + 3.4, y + 2.2, z + .45, 0xffcf7a, 0, "glow")
            for d in (-.62, .62):
                cube(x + 3.0, y - .2, z + d - .16, x + 3.62, y + 2.4, z + d + .16, sd3, .05)
            cube(x + 3.0, y + 2.2, z - .85, x + 3.7, y + 2.65, z + .85, sd3, .06)
            cube(x + 3.0, y - .45, z - .85, x + 3.75, y - .1, z + .85, sd3, .06)
        # Innenpfeiler mit Feuerschale (Platz wie im alten Tor)
        px, pz = 42 * math.cos(.22), s * 42 * math.sin(.22)
        cube(px - 2.2, 0, pz - 2.2, px + 2.2, 10.6, pz + 2.2, sd, .16)
        cube(px - 2.5, 0, pz - 2.5, px + 2.5, 1.1, pz + 2.5, sd2, .14)
        cube(px - 2.65, 10.4, pz - 2.65, px + 2.65, 11.3, pz + 2.65, sd3, .16)
        lathe(px, 11.3, pz, [(0, 0), (.8, 0), (.5, .5), (1.5, 1.3), (1.6, 1.7), (1.3, 1.6), (0, 1.3)], 0x4a4652, 12, "metal")
        cube(px - 2.32, 3.4, pz - 1.1, px - 2.1, 8.6, pz + 1.1, lin_f([0x3f74d0, 0xc9302c][s > 0]), .04)
        ico(.7, 1, M(px - 2.35, 6.4, pz, 0, 0, 0, .2, 1, 1), 0xffc21a, "metal")
        # Gangwand
        for i in range(3):
            xx = 44.8 + i * 2
            cube(xx - .95, 0, s * (xx * .1763) - .5, xx + .95, 5.3 + 4.2 * i, s * (xx * .1763) + .35, sd if i % 2 else sd2, .1, rot=(0, -s * .1745, 0))
            cube(xx - 1.0, 5.2 + 4.2 * i, s * (xx * .1763) - .6, xx + 1.0, 5.8 + 4.2 * i, s * (xx * .1763) + .45, sd3, .1, rot=(0, -s * .1745, 0))
    # Torbogen: Mauer mit großer Öffnung
    pts = [(-9.4, 8), (-9.4, 18.6), (9.4, 18.6), (9.4, 8)] + [(math.cos(a / 14 * math.pi) * 8.0, 8 + math.sin(a / 14 * math.pi) * 3.6) for a in range(15)]
    plate(pts, 49.6, 52.4, sd, m=RY)
    for i in range(13):
        a = (i + .5) / 13 * math.pi
        zz, yy = math.cos(a) * 8.2, 8 + math.sin(a) * 3.8
        sl = math.atan2(math.cos(a) * 3.8, -math.sin(a) * 8.2)
        for xx in (52.4, 49.6):
            cube(xx - .3, yy - .55, zz - 1.0, xx + .3, yy + .6, zz + 1.0, sd3 if i % 2 else sd2, .08, rot=(-sl if False else math.atan2(-math.cos(a) * 3.8, math.sin(a) * 8.2) * -1, 0, 0))
    cube(49.2, 18.4, -9.4, 52.8, 19.3, 9.4, sd3, .16)
    for i in range(6):
        z = (i - 2.5) * 2.9
        cube(49.9, 19.3, z - .85, 52.2, 20.6, z + .85, sd3, .12)
    # Holztafel mit goldener Schrift, beide Seiten
    for s in (1, -1):
        xx = 52.4 if s > 0 else 49.6
        cube(xx - .1, 12.35, -6.5, xx + s * .45, 17.5, 6.5, lin_f(0x7a1f24), .08)
        for y in (12.1, 17.2):
            cube(xx - .1, y, -6.8, xx + s * .7, y + .5, 6.8, 0xffc21a, .08, "metal")
        for z in (-6.75, 6.75):
            cube(xx - .1, 12.1, z - .28, xx + s * .7, 17.7, z + .28, 0xffc21a, .08, "metal")
        face = M(xx + s * .75, 14.95, 0, 0, s * math.pi / 2, 0)
        text("ARENA", 4.6, .5, 0xffd34a, face, "metal", .02, .06)
        text("ARENA", 4.6, .3, 0x3a0c10, face @ M(0, -.12, -.22), "std", .16)
    # gekreuzte Spitzhacken über der Tafel
    for s in (1, -1):
        for d in (-1, 1):
            pick(M(51 + s * .4, 22.3, 0, 0, s * math.pi / 2, 0) @ M(0, 0, d * .14, 0, 0, d * .75), 2.6)
    ico(1.0, 2, M(51, 22.4, 0), 0xc9302c)
    torus(51, 22.4, 0, 1.0, .18, 0xffc21a, "metal", rot=(0, 0, math.pi / 2), a=18, b=6)
    # Laternen am Tor
    for z in (-7.6, 7.6):
        lantern(53.0, 8.2, z)
        cube(52.4, 9.2, z - .07, 53.1, 9.34, z + .07, 0x3a3440, 0, "metal")
    finish("arenaTor", 3.2, .72, True, .3)


# ---------------------------------------------------------------- großes Schild
def plakat():
    rnd = random.Random(3)
    wd, wd2 = wood_col(0x7a4a26, 2), wood_col(0x9c6a38, 5)
    for s in (-1, 1):
        x = s * 20.6
        for i, (a, h) in enumerate(((2.1, .9), (1.8, .8), (1.5, .8))):
            y = [0, .9, 1.7][i]
            cube(x - a, y, -a, x + a, y + h, a, lambda p, n, i=i: lin(0x9a93a0) * (.75 + .5 * nz(p, 1.2, i)), .14)
        cube(x - .95, 2.4, -.95, x + .95, 30.2, .95, wd, .14)
        for y in (8, 14.6, 28.9):
            cube(x - 1.1, y, -1.1, x + 1.1, y + .6, 1.1, 0x5a5f6e, .06, "metal")
        sweep([(x - s * .5, 9.4, 0), (x - s * 3.6, 13.0, 0), (x - s * 6.2, 14.9, 0)], [.45, .42, .4], wd, 6)
        for z in (-1, 1):
            sweep([(x, 9.4, z * .6), (x, 4.6, z * 3.0), (x, 0, z * 4.6)], [.45, .45, .5], wd, 6)
    cube(-21.4, 14.7, -.8, 21.4, 16.0, .8, wd, .14)
    cube(-21.4, 28.0, -.8, 21.4, 29.2, .8, wd, .14)
    # Bretterwand
    n = 6
    for i in range(n):
        y = 16.0 + i * 2.0
        c = lin(0x43249c) * rnd.uniform(.85, 1.15)
        cube(-20, y + .03, -.45, 20, y + 1.97, .45, lambda p, nn, c=c: mix(c, c * 1.5, nz((p.x * .5, p.y * 3, 0), .8, 3) * .6), .08)
    for z in (-1, 1):
        for y in (16.0, 27.55):
            cube(-20, y, z * .45, 20, y + .45, z * .85, 0xffc21a, .06, "metal")
        for x in (-19.8, 19.8):
            cube(x - .25, 16, z * .45, x + .25, 28, z * .85, 0xffc21a, .06, "metal")
    tile_roof(-22.6, 22.6, 0, 2.2, 30.4, 32.6, [0xd8412f, 0xc4372a, 0xe5563a, 0xb93024], rnd, .8, 3, 1.5)
    for s in (1, -1):
        f = M(3.3 * s, 22.0, s * .95, 0, 0 if s > 0 else math.pi, 0)
        for word, y, sz in (("MISSION", 25.0, 4.7), ("ERDKERN", 19.9, 6.5)):
            t = f @ M(0, y - 22.0, 0)
            text(word, sz, .9, lambda p, n, y=y, sz=sz: mix(lin(0xff9a1a), lin(0xffe24a), smooth(y - sz * .4, y + sz * .4, p.y)), t @ M(0, 0, .3), "std", .02, .1)
            text(word, sz, .5, 0x1c0c50, t @ M(0, -.2, 0), "std", .26)
        g = M(-15.3 * s, 21.8, s * 1.3, 0, 0 if s > 0 else math.pi, 0)
        pick(g @ M(0, 0, 0, 0, 0, -.6 * 1), 4.3, 0xd8e4f4, 0x9c6a38)
        for i, (x, y, h, c) in enumerate(((-3, -4.4, 3.2, 0x5ae6ff), (-1.4, -4.6, 2.3, 0xff5ad2), (2.6, -4.5, 2.8, 0x7dff9b), (3.8, -4.6, 1.8, 0xffb03a))):
            q = g @ M(x, y, .1, .15, 0, (-1) ** i * .22)
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=.72, radius2=.55, depth=h * .7)
            bmesh.ops.transform(bm, matrix=q @ M(0, h * .35, 0, -math.pi / 2, 0, 0), verts=bm.verts[:])
            add(bm, c, "glow", 20)
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=.55, radius2=.001, depth=h * .35)
            bmesh.ops.transform(bm, matrix=q @ M(0, h * .875, 0, -math.pi / 2, 0, 0), verts=bm.verts[:])
            add(bm, c, "glow", 20)
        # Strahler und Blumenkästen
        for x in (-14, -5, 5, 14):
            sweep([(x, 29.0, s * .6), (x, 30.1, s * 2.4), (x, 29.4, s * 3.5)], [.12, .11, .1], 0x3a3440, 5, "metal")
            cyl(x, 28.7, s * 3.5, .85, .3, .8, 0x3a3440, 10, "metal")
            ico(.42, 1, M(x, 28.75, s * 3.5), 0xffe6a0, "glow")
        for x in (-11.5, 0, 11.5):
            flowerbox(x, 15.0, s * .72, 6.5, "z", s, rnd)
    for x in (-20.6, 20.6):
        for z in (-1.5, 1.5):
            lantern(x, 11, z)
    finish("plakat", 3, .7, True, .3)


# ---------------------------------------------------------------- Leben auf den Wiesen
STONE = [0xa8a2ac, 0x928c9a, 0xbab4b8, 0x9c948e]


def pebble(x, y, z, r, sy, seed, c=None):
    c = lin(c or STONE[seed % 4])
    moss = lin(0x6a9a38)
    from mathutils import noise
    def f(v):
        v *= 1 + noise.noise(v * (1.2 / r) + Vector((seed * 3.1, 0, 0))) * .45
    ico(r, 1, M(x, y, z, seed, seed * 2, 0, 1, sy, .9), lambda p, n: mix(c * (.75 + .4 * nz(p, 1.5, seed)), moss, smooth(.75, 1, n.y) * .45), "std", 50, f)


def bluete(x, y, z, r, c):
    ico(r, 1, M(x, y, z, 0, x * 9, 0, 1, .55, 1), c, "std", 40, ao=.3)
    ico(r * .45, 1, M(x, y + r * .4, z), 0xffd23a, "std", ao=.2)


def halm(x, z, h, c, lean=0.0):
    a = x * 7 + z * 3
    plate([(-.06, 0), (.06, 0), (.02, h)], -.01, .01, c, m=M(x, 0, z, lean, a, lean), deg=10)


def bueschel(x, z, rnd, n=8, s=1.0):
    for i in range(n):
        halm(x + rnd.uniform(-.35, .35) * s, z + rnd.uniform(-.35, .35) * s, rnd.uniform(.5, 1.1) * s, rnd.choice((0x4f9a2a, 0x6ab838, 0x3f8424)), rnd.uniform(-.35, .35))


def kiesel():
    rnd = random.Random(2)
    pebble(0, .12, 0, .55, .62, 1)
    pebble(.85, .08, .25, .38, .65, 2)
    pebble(-.7, .06, .3, .3, .7, 3)
    bueschel(-.2, -.45, rnd, 6, .9)
    for x, z, h, c in ((.35, -.5, .7, 0xffffff), (-.5, -.55, .85, 0xffd23a)):
        cyl(x, 0, z, .035, .03, h, 0x4f9a2a, 3)
        bluete(x, h, z, .17, c)
    finish("kiesel", 1.2, .6)


def bank():
    wd = wood_col(0xb4763c, 3)
    for s in (-1, 1):
        for z in (-.55, .6):
            cube(s * 1.7 - .14, 0, z - .14, s * 1.7 + .14, 1.25, z + .14, 0x3c3a48, .04, "metal")
        cube(s * 1.7 - .13, 1.15, -.8, s * 1.7 + .13, 1.4, .85, 0x3c3a48, .04, "metal")
        cube(s * 1.7 - .13, 1.2, -.85, s * 1.7 + .13, 3.0, -.6, 0x3c3a48, .04, "metal", rot=(-.14, 0, 0))
        torus(s * 1.7, 1.95, .1, .62, .09, 0x3c3a48, "metal", rot=(0, 0, math.pi / 2), a=16, b=5, a0=-.05, a1=.5)
    for i in range(4):
        cube(-2.1, 1.4, -.6 + i * .37, 2.1, 1.56, -.28 + i * .37, wd, .04)
    for i in range(3):
        cube(-2.1, 1.85 + i * .4, -.72 - i * .055, 2.1, 2.17 + i * .4, -.58 - i * .055, wd, .04, rot=(-.14, 0, 0))
    finish("bank", 1.6, .65)


def heu():
    a, b, c = lin(0xe8bf52), lin(0xc4922e), lin(0xf7dc82)
    st = lambda p, n: mix(b, mix(a, c, nz((p.x * 3, p.y * 9, p.z * 3), 1, 2)), .35 + .65 * nz(p, 2.2, 1))
    for x, y, z, ry in ((0, 1.25, 0, .2), (2.9, 1.25, .9, 1.3)):
        cyl(x - math.cos(ry) * 1.15, y, z + math.sin(ry) * 1.15, 1.25, 1.25, 2.3, st, 16, rot=(0, ry, -math.pi / 2), bev=.16)
        for d in (-.55, .55):
            cyl(x + math.cos(ry) * (d - .06), y, z - math.sin(ry) * (d - .06), 1.27, 1.27, .12, 0xd8483a, 16, rot=(0, ry, -math.pi / 2))
    cube(-.9, 0, 2.0, 1.3, 1.15, 3.2, st, .12)
    rnd = random.Random(4)
    for i in range(26):
        x, z = rnd.uniform(-1.8, 4.2), rnd.uniform(-1.8, 3.8)
        cube(x - .4, .02, z - .025, x + .4, .06, z + .025, 0xe8c65a, 0, rot=(0, rnd.uniform(0, 3), .06))
    # Heugabel
    sweep([(2.0, .1, 2.5), (1.35, 3.6, 1.0)], [.07, .06], wood_col(0x9c6a38), 5)
    for d in (-.25, 0, .25):
        sweep([(1.35 + d * .3, 3.5, 1.0), (1.35 + d, 3.9, .95), (1.33 + d, 4.6, .75)], [.05, .05, .02], 0x8a8f9c, 4, "metal")
    finish("heu", 2, .65)


def mauer():
    rnd = random.Random(9)
    for row in range(4):
        x = -3.4 + (row % 2) * .3
        y = row * .52
        while x < 3.2 - row * .12:
            w = rnd.uniform(.7, 1.25)
            c = STONE[rnd.randrange(4)]
            m = lin(0x6a9a38)
            cc = lin(c) * rnd.uniform(.85, 1.1)
            cube(x + .02, y, -.5 + row * .04, min(x + w, 3.5), y + .5 + rnd.uniform(-.04, .06), .5 - row * .04, lambda p, n, cc=cc, m=m: mix(cc * (.8 + .35 * nz(p, 1.8, 2)), m, smooth(.6, 1, n.y) * nz(p, 1, 7) * .7), .1, rot=(0, rnd.uniform(-.05, .05), rnd.uniform(-.03, .03)))
            x += w
    for x in (-2.6, -.4, 1.9):
        bueschel(x, .75, rnd, 8, 1.0)
    for i in range(7):
        x = -3 + i
        h = rnd.uniform(.5, .95)
        cyl(x, 0, .85 + .15 * (i % 2), .035, .03, h, 0x4f9a2a, 3)
        bluete(x, h, .85 + .15 * (i % 2), .18, [0xff5a7a, 0xffffff, 0xb784ff, 0xffd23a][i % 4])
    finish("mauer", 1.5, .7)


def karre():
    """alte Lore voller Blumen auf einem Gleisstück"""
    wd = wood_col(0x8a5a30, 1)
    for i in range(6):
        cube(-1.5, .02, -2.6 + i * 1.0, 1.5, .25, -2.2 + i * 1.0, wd, .04)
    for s in (-1, 1):
        cube(s * .95 - .09, .25, -2.9, s * .95 + .09, .46, 3.0, 0x8a8f9c, 0, "metal")
        for z in (-.95, .95):
            cyl(s * 1.02 - .1, .84, z, .48, .48, .2, 0x4a4652, 12, "metal", rot=(0, 0, -math.pi / 2))
            cyl(s * 1.02 - .13, .84, z, .16, .16, .26, 0xffc21a, 8, "metal", rot=(0, 0, -math.pi / 2))
    red = lambda p, n: lin(0x2f8ad0) * (.75 + .35 * nz(p, 1.5, 4))
    bm = bmesh.new()
    lo = [bm.verts.new((x, .95, z)) for x, z in ((-1, -1.3), (1, -1.3), (1, 1.3), (-1, 1.3))]
    hi = [bm.verts.new((x, 2.5, z)) for x, z in ((-1.4, -1.75), (1.4, -1.75), (1.4, 1.75), (-1.4, 1.75))]
    for i in range(4):
        bm.faces.new((lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]))
    bm.faces.new(lo); bm.faces.new(hi)
    add(bm, red)
    for s in (-1, 1):
        cube(s * 1.4 - .12, 2.35, -1.85, s * 1.4 + .12, 2.65, 1.85, 0x5a5f6e, .05, "metal")
        cube(-1.5, 2.35, s * 1.75 - .12, 1.5, 2.65, s * 1.75 + .12, 0x5a5f6e, .05, "metal")
        for z in (-1.0, 1.0):
            cube(s * 1.23 - .1, .95, z - .12, s * 1.23 + .1, 2.4, z + .12, 0x5a5f6e, 0, "metal", rot=(0, 0, -s * .25))
    rnd = random.Random(6)
    ico(1.0, 2, M(0, 2.45, 0, 0, 0, 0, 1.3, .5, 1.6), lambda p, n: mix(lin(0x2f6a24), lin(0x7cc040), max(0, n.y) * .6 + .4 * nz(p, 2, 1)))
    for i in range(26):
        a = i * 2.4
        r = math.sqrt((i + .5) / 26)
        x, z = math.cos(a) * r * 1.25, math.sin(a) * r * 1.6
        y = 2.5 + .52 * math.sqrt(max(0, 1 - r * r)) + rnd.uniform(.02, .18)
        bluete(x, y, z, rnd.uniform(.2, .3), [0xff4a6a, 0xffffff, 0xff9a2a, 0xc07aff, 0xff7ac0][i % 5])
    for s in (-1, 1):
        for z in (-1.2, .3, 1.3):
            ico(.3, 1, M(s * 1.5, 2.25, z, 0, 0, 0, .8, 1.5, 1), 0x5aa030)
    bueschel(-1.6, 2.4, rnd, 8)
    bueschel(1.5, -2.2, rnd, 8)
    finish("karre", 2, .65)


def beet():
    rnd = random.Random(12)
    for i in range(14):
        a = i / 14 * TAU
        pebble(math.cos(a) * 2.7, .22, math.sin(a) * 2.7, rnd.uniform(.5, .66), .75, i)
    cyl(0, 0, 0, 2.6, 2.4, .35, 0x5a3a24, 16)
    ico(1, 2, M(0, .3, 0, 0, 0, 0, 2.2, .55, 2.2), lambda p, n: mix(lin(0x2f6a24), lin(0x6ab838), nz(p, 1.6, 3)))
    cols = [0xff3f58, 0xffffff, 0xffc62a, 0xa868ff]
    for ring, (n, r, h, c) in enumerate(((16, 2.0, .75, 0), (11, 1.35, 1.05, 1), (6, .7, 1.35, 2), (1, 0, 1.6, 3))):
        for i in range(n):
            a = (i + ring * .3) / n * TAU
            x, z = math.cos(a) * r, math.sin(a) * r
            cyl(x, .3, z, .04, .035, h - .25, 0x4f9a2a, 3)
            bluete(x, h + rnd.uniform(0, .1), z, .3, cols[c])
    finish("beet", 1.8, .6)


def brunnen():
    """Wunschbrunnen"""
    rnd = random.Random(8)
    for row in range(4):
        for i in range(12):
            a = (i + row % 2 * .5) / 12 * TAU
            c = lin(STONE[rnd.randrange(4)]) * rnd.uniform(.88, 1.1)
            cube(math.cos(a) * 1.75 - .28, row * .6, math.sin(a) * 1.75 - .45, math.cos(a) * 1.75 + .28, row * .6 + .57, math.sin(a) * 1.75 + .45, lambda p, n, c=c: c * (.8 + .35 * nz(p, 1.6, 1)), .09, rot=(0, -a, 0))
    lathe(0, 2.36, 0, [(1.35, 0), (2.15, 0), (2.2, .2), (2.1, .38), (1.4, .38), (1.35, 0)], 0xcfc8d0, 24)
    cyl(0, 1.5, 0, 1.5, 1.5, .12, 0x3ab4e8, 20, "glow")
    wd = wood_col(0x8a5a30, 2)
    for s in (-1, 1):
        cube(s * 1.85 - .2, 2.4, -.22, s * 1.85 + .2, 6.2, .22, wd, .05)
        sweep([(s * 1.7, 5.0, 0), (s * .8, 5.9, 0)], [.13, .13], wd, 5)
    tile_roof(-2.6, 2.6, 0, 1.5, 6.1, 7.7, [0x3f8ad8, 0x3478c4, 0x5a9ee4], rnd, .5, 4, .65)
    cyl(-2.1, 4.6, 0, .2, .2, 4.2, wd, 8, rot=(0, 0, -math.pi / 2))
    sweep([(2.1, 4.6, 0), (2.45, 4.6, 0), (2.45, 3.9, 0), (2.8, 3.9, 0)], [.07] * 4, 0x4a4652, 5, "metal")
    cyl(0, 3.4, 0, .04, .04, 1.1, 0xd8b878, 4)
    lathe(0, 2.75, 0, [(0, 0), (.36, 0), (.46, .7), (.38, .7), (.3, .1), (0, .1)], wood_col(0xa8703a, 3), 12)
    for y in (2.85, 3.25):
        cyl(0, y, 0, .44, .45, .08, 0x5a5f6e, 12, "metal")
    for i in range(9):
        a = i / 9 * TAU + .3
        if i % 3:
            bueschel(math.cos(a) * 2.4, math.sin(a) * 2.4, rnd, 6)
        else:
            cyl(math.cos(a) * 2.5, 0, math.sin(a) * 2.5, .04, .03, .8, 0x4f9a2a, 3)
            bluete(math.cos(a) * 2.5, .8, math.sin(a) * 2.5, .24, [0xff5a7a, 0xffd23a, 0xffffff][i // 3])
    finish("wunschbrunnen", 2.4, .7)


def holz():
    rnd = random.Random(3)
    ring, bark = lin(0xe2b478), lin(0x6e4a2a)
    for row in range(4):
        for i in range(6 - row):
            x = (i - (5 - row) / 2) * .92
            y = .45 + row * .8
            r = rnd.uniform(.4, .46)
            c = lambda p, n, x=x, y=y: (mix(ring, lin(0xb07a44), .5 + .5 * math.sin(math.hypot(p.x - x, p.y - y) * 26)) if abs(n.z) > .7 else bark * (.7 + .6 * nz((p.x * 4, p.y * 4, p.z), 1, 2)))
            cyl(x, y, -1.6 + rnd.uniform(-.12, .12), r, r, 3.2, c, 9, rot=(math.pi / 2, 0, 0), bev=.05)
    for s in (-1, 1):
        for z in (-1.1, 1.1):
            cube(s * 2.95 - .13, 0, z - .13, s * 2.95 + .13, 3.1, z + .13, wood_col(0x8a5a30), .04)
    # Hackklotz mit Axt
    cyl(4.6, 0, .6, .8, .72, 1.15, lambda p, n: ring * (.75 + .25 * math.sin(math.hypot(p.x - 4.6, p.z - .6) * 22)) if n.y > .7 else bark, 12, bev=.05)
    sweep([(4.7, 1.2, .6), (5.5, 2.3, .3), (5.9, 2.9, .2)], [.08, .08, .1], wood_col(0xb4763c), 5)
    plate([(-.1, -.34), (.55, -.5), (.62, .45), (-.1, .28)], -.06, .06, 0xc4ccd8, "metal", m=M(4.75, 1.35, .6, 0, .35, .9))
    finish("holzstapel", 1.6, .7)


def picknick():
    rnd = random.Random(5)
    n = 8
    for i in range(n):
        for k in range(n):
            x, z = (i - n / 2) * .7, (k - n / 2) * .7
            c = 0xf4f0ea if (i + k) % 2 else 0xe2453a
            cube(x, .05 + .05 * math.sin(i * .9 + k), z, x + .7, .12 + .05 * math.sin(i * .9 + k), z + .7, c, 0)
    # Korb
    wk = lambda p, n: lin(0xc48a48) * (.7 + .4 * ((int(p.y * 9) + int((p.x + p.z) * 7 + 50)) % 2))
    cube(-1.6, .12, -1.7, .3, 1.1, -.4, wk, .1)
    cube(-1.68, 1.02, -1.78, .38, 1.2, -.32, wood_col(0xa8703a), .05)
    torus(-.65, 1.1, -1.05, .8, .08, wood_col(0x9c6430), "std", rot=(math.pi / 2, 0, 0), a=16, b=5, a0=.5, a1=1)
    # Teller, Kuchen, Melone, Flasche
    for x, z in ((1.3, -1.2), (1.4, 1.2), (-1.2, 1.4)):
        lathe(x, .16, z, [(0, 0), (.36, 0), (.52, .1), (.36, .05), (0, .05)], 0xffffff, 14)
    lathe(1.3, .22, -1.2, [(0, 0), (.36, 0), (.36, .3), (0, .3)], 0xf4c878, 12)
    lathe(1.3, .5, -1.2, [(.38, 0), (.4, .06), (.3, .14), (0, .16)], 0xff8ab4, 12)
    ico(.1, 1, M(1.3, .72, -1.2), 0xe0202a)
    ico(.62, 2, M(.2, .55, .5), lambda p, n: lin(0x2f8a30) * (1.3 if int(math.atan2(p.z - .5, p.x - .2) * 3.2 + 20) % 2 else .7))
    for i, (x, z) in enumerate(((1.35, 1.2), (-1.2, 1.35))):
        plate([(-.42, 0), (.42, 0), (.3, -.28), (0, -.42), (-.3, -.28)], -.09, .09, 0xff4a52, m=M(x, .55, z, -.5, i * 1.3, 0))
    lathe(-.2, .12, 1.9, [(0, 0), (.17, 0), (.17, .7), (.07, .95), (.07, 1.2), (0, 1.2)], 0x3f9a5a, 10, "metal")
    # Sonnenschirm
    cyl(2.3, 0, -.1, .08, .07, 5.2, 0xf4f0ea, 8, rot=(0, 0, .06))
    for i in range(10):
        a0, a1 = i / 10 * TAU, (i + 1) / 10 * TAU
        bm = bmesh.new()
        t = bm.verts.new((2.0, 5.5, -.1))
        m0, m1 = [bm.verts.new((2.0 + math.cos(a) * 1.6, 5.1, -.1 + math.sin(a) * 1.6)) for a in (a0, a1)]
        e0, e1 = [bm.verts.new((2.0 + math.cos(a) * 2.7, 4.35, -.1 + math.sin(a) * 2.7)) for a in (a0, a1)]
        t2 = bm.verts.new((2.0, 5.4, -.1))
        k0, k1 = [bm.verts.new((2.0 + math.cos(a) * 2.7, 4.25, -.1 + math.sin(a) * 2.7)) for a in (a0, a1)]
        for f in ((t, m1, m0), (m0, m1, e1, e0), (t2, k0, k1), (e0, e1, k1, k0), (t, m0, e0, k0, t2), (t2, k1, e1, m1, t)):
            bm.faces.new(f)
        add(bm, 0xffc62a if i % 2 else 0xff6a3a, "std", 20)
    ico(.14, 1, M(2.0, 5.55, -.1), 0xffffff)
    finish("picknick", 1.8, .6)


def zaun():
    wd = wood_col(0xa9713c, 1)
    for x in (-3, 0, 3):
        cyl(x, 0, 0, .24, .2, 2.5, wd, 7, bev=.05)
        cyl(x, 2.5, 0, .22, .02, .25, wd, 7)
    for y, t in ((.9, .03), (1.8, -.03)):
        for s in (-1, 1):
            cyl(s * 1.5 - 1.75, y + t * s, .16, .13, .11, 3.5, wood_col(0xb98246, y), 6, rot=(0, 0, -math.pi / 2 + t * s))
    rnd = random.Random(7)
    for x in (-3, .1, 2.8):
        bueschel(x, .25, rnd, 7)
    for i, x in enumerate((-2.2, -1.3, 1.1, 2.0)):
        cyl(x, 0, .45, .04, .03, .9, 0x4f9a2a, 3)
        bluete(x, .9, .45, .24, [0xffd23a, 0xffffff, 0xff7ac0, 0xffd23a][i])
    finish("zaun", 1.5, .65)


# ---------------------------------------------------------------- kleine Teile, die durch die Luft fliegen
def grau(v=.95, d=.55, seed=0):
    """helle Graustufen: das Spiel färbt sie um"""
    return lambda p, n: np.array([1, 1, 1]) * (v - d * (.45 * nz(p, 1.7, seed) + .35 * smooth(.5, -.8, n.y)))


def fx_stein():
    B.chunk(0, 0, 0, .8, .66, .74, 21, 34, grau(1, .6, 3), 10)
    B.parts[-1]["deg"] = 8
    finish("fxStein", 1.0, .4, False, .5)


def fx_gold():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=.8)
    rnd = random.Random(5)
    D = [Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() for _ in range(9)]
    for v in bm.verts:
        n = v.co.normalized()
        k = .74 + max(max(0, n.dot(d) - .55) * .85 for d in D)
        v.co = n * k * (1 + .1 * nz(n * 3, 1, 4))
        v.co.y *= .8
        v.co.x *= 1.15
    add(bm, lambda p, n: np.array([1, 1, 1]) * (.5 + .5 * smooth(.6, .95, p.length)), "std", 32)
    finish("fxGold", .8, .7, False, .35)


def fx_gem():
    """geschliffener Stein: Tafel, Krone, Rundiste, Spitze (8 Seiten)"""
    bm = bmesh.new()
    def ring(r, y, o, k=8):
        return [bm.verts.new((math.cos((i + o) / k * TAU) * r, y, math.sin((i + o) / k * TAU) * r)) for i in range(k)]
    T, K, R, R2, S = ring(.52, .62, 0), ring(.84, .4, .5), ring(1, .16, 0), ring(1, .06, 0), ring(.6, -.5, .5)
    e = bm.verts.new((0, -1.05, 0))
    bm.faces.new(T[::-1])
    for i in range(8):
        j = (i + 1) % 8
        for f in ((T[i], T[j], K[i]), (K[i], T[j], K[j]), (K[i], K[j], R[j]), (R[i], K[i], R[j]), (R[i], R[j], R2[j], R2[i]),
                  (R2[i], R2[j], S[i]), (S[i], R2[j], S[j]), (S[i], S[j], e)):
            bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    r2 = random.Random(3)
    ton = {}
    def c(p, n):
        k = (round(n.x, 1), round(n.y, 1), round(n.z, 1))
        ton.setdefault(k, r2.uniform(.5, 1))
        return np.array([1, 1, 1]) * ton[k]
    add(bm, c, "std", 4, 0)
    finish("fxGem", .5, .1, False, .9)


def fx_muenze():
    """Münze (Achse y wie der alte Zylinder, Radius .5) mit Rand und Stern auf beiden Seiten"""
    lathe(0, 0, 0, [(0, -.045), (.37, -.045), (.4, -.085), (.47, -.085), (.5, -.055), (.5, .055), (.47, .085), (.4, .085), (.37, .045), (0, .045)],
          lambda p, n: np.array([1, 1, 1]) * (.62 if math.hypot(p.x, p.z) < .39 else 1), 16, "std", 30)
    st = [(math.sin(i * TAU / 10) * (.27 if i % 2 == 0 else .115), math.cos(i * TAU / 10) * (.27 if i % 2 == 0 else .115)) for i in range(10)]
    plate(st, -.075, .075, 0xffffff, m=M(0, 0, 0, math.pi / 2))
    finish("fxMuenze", .2, .5, False, .5)


def erz_stein():
    """Erzfels mit Kristallen (Kristalle hell -> das Spiel färbt sie)"""
    a, b, hi, moss = lin(0x7c7488), lin(0x3f3a4a), lin(0xb4acc0), lin(0x4f8a2c)
    def fels(p, n):
        c = mix(b, a, nz(p, .9, 2) * .7 + max(0, n.y) * .5)
        c = mix(c, hi, smooth(.6, .8, nz((p.x, p.y * 3, p.z), 1.1, 6)) * .45)
        return mix(c, moss, smooth(.75, .95, n.y + (nz(p, 1.6, 3) - .5) * .7) * .55)
    for x, y, z, sx, sy, sz, sd, t in ((0, .9, 0, 2.0, 1.55, 1.7, 3, 150), (1.75, .5, .7, 1.15, .95, 1.1, 8, 80), (-1.8, .45, .6, 1.05, .85, 1.0, 12, 80), (.5, .35, 1.75, .8, .6, .7, 15, 60)):
        B.chunk(x, y, z, sx, sy, sz, sd, t, fels, 13)
    rnd = random.Random(4)
    for x, y, z, r, h, rx, rz in ((-.2, 1.9, .1, .42, 2.0, .1, .08), (.65, 1.85, .2, .32, 1.5, .2, -.42), (-.95, 1.7, .3, .32, 1.45, .25, .5), (.1, 1.4, 1.1, .3, 1.35, .95, -.1),
                                  (1.35, 1.15, .9, .26, 1.1, .6, -.9), (-1.5, 1.05, .9, .26, 1.1, .6, .95), (.45, 2.0, -.6, .26, 1.1, -.5, -.2), (-.75, 1.3, 1.1, .2, .85, 1.0, .45), (1.0, 1.0, 1.3, .19, .8, 1.1, -.5)):
        bm = bmesh.new()
        n, rr = 6, []
        for q, yy in ((.75, -.3), (1, h * .22), (.92, h * .7)):
            rr.append([bm.verts.new((math.cos(i / n * TAU) * r * q, yy, math.sin(i / n * TAU) * r * q)) for i in range(n)])
        t = bm.verts.new((r * .2, h, r * .1))
        for A, C in zip(rr, rr[1:]):
            for i in range(n):
                bm.faces.new((A[i], C[i], C[(i + 1) % n], A[(i + 1) % n]))
        for i in range(n):
            bm.faces.new((rr[-1][i], t, rr[-1][(i + 1) % n]))
        bmesh.ops.transform(bm, matrix=M(x, y, z, rx, rnd.uniform(0, 1), rz), verts=bm.verts[:])
        o = Vector((x, y, z))
        add(bm, lambda p, nn, o=o, h=h: np.array([1, 1, 1]) * (.38 + .5 * smooth(0, h, (p - o).length) + .16 * abs(nn.x)), "metal", 5, .5)
    finish("erzStein", 1.6, .6)


if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.join(os.path.dirname(os.path.abspath(B.OUT)), "assets_welt.js")
    if want and os.path.exists(path):
        import json
        t = open(path).read()
        B.MODELS.update(json.loads(t[t.index("merge(") + 6:t.rindex(");")]))
    for f in (arena_tuch, arena_tor, plakat, kiesel, bank, heu, mauer, karre, beet, brunnen, holz, picknick, zaun, fx_stein, fx_gold, fx_gem, fx_muenze, erz_stein):
        if not want or f.__name__ in want:
            f()
    if not want or "arena_seg" in want:
        for LOD in (0, 1):
            arena_seg("arenaTeil" + ("_l" if LOD else ""))
    write_pack("welt")
