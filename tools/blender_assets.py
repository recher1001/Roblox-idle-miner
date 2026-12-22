"""
Baut die 3D-Modelle des Spiels mit Blender (Python-Modul bpy) und schreibt sie
nach docs/js/assets3d.js. Aufruf:  python blender_assets.py [Name ...]
Alle Koordinaten sind wie im Spiel: x rechts, y oben, z nach vorn.
Schattierung (Umgebungsverdeckung) wird per Strahlen in die Eckfarben gebacken.
"""
import base64, json, math, os, random, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "js", "assets3d.js")
MODELS = {}
parts = []
SMALL = 0.0  # Quader mit kleinster Kante darunter bekommen keine Fase


def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return np.array([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c])


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return a * (1 - t) + b * t


def smooth(a, b, v):
    t = max(0.0, min(1.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def nz(p, f=1.0, o=0.0):
    return noise.noise(Vector((p[0] * f + o, p[1] * f + o * 0.7, p[2] * f - o))) * 0.5 + 0.5


def M(x=0, y=0, z=0, rx=0, ry=0, rz=0, sx=1, sy=None, sz=None):
    sy = sx if sy is None else sy
    sz = sx if sz is None else sz
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1))


def add(bm, color, mat="std", smooth_deg=35, ao=1.0, nfn=None):
    """Netz übernehmen. color: Hex oder Funktion(p, n) -> linear RGB"""
    if not callable(color):
        base = lin(color)
        color = lambda p, n, c=base: c
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    parts.append(dict(bm=bm, color=color, mat=mat, deg=smooth_deg, ao=ao, nfn=nfn))


def cube(x0, y0, z0, x1, y1, z1, color, bev=0.06, mat="std", rot=None, seg=1, ao=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    m = M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    if rot:
        m = m @ Euler(rot).to_matrix().to_4x4()
    m = m @ Matrix.Diagonal((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    if bev and min(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)) < SMALL:
        bev = 0
    if bev:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, affect="EDGES", profile=0.7)
    add(bm, color, mat, 30, ao)


def cyl(x, y, z, r0, r1, h, color, seg=12, mat="std", rot=None, bev=0, deg=40, cuts=0, fn=None, ao=1.0):
    """Zylinder: Mitte unten bei (x,y,z), steht entlang y"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=max(r1, 0.0001), depth=h)
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-math.pi / 2, 4, "X"), verts=bm.verts[:])
    bmesh.ops.translate(bm, vec=(0, h / 2, 0), verts=bm.verts[:])
    if cuts:
        side = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().y) > 0.5]
        bmesh.ops.subdivide_edges(bm, edges=side, cuts=cuts, use_grid_fill=True)
    if bev:
        ring = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-5 and (e.verts[0].co.y < 1e-4 or e.verts[0].co.y > h - 1e-4)]
        bmesh.ops.bevel(bm, geom=ring, offset=bev, segments=2, affect="EDGES", profile=0.7)
    if fn:
        for v in bm.verts:
            fn(v.co)
    m = Matrix.Translation((x, y, z))
    if rot:
        m = m @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    add(bm, color, mat, deg, ao)


def lathe(x, y, z, prof, color, seg=20, mat="std", deg=40, ao=1.0):
    """Drehkörper aus Profil [(r, y), ...]"""
    bm = bmesh.new()
    rings = []
    for r, yy in prof:
        if r < 1e-4:
            rings.append([bm.verts.new((x, y + yy, z))])
        else:
            rings.append([bm.verts.new((x + math.cos(i / seg * 2 * math.pi) * r, y + yy, z + math.sin(i / seg * 2 * math.pi) * r)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    add(bm, color, mat, deg, ao)


def ico(r, sub, m, color, mat="std", deg=180, fn=None, ao=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if fn:
        for v in bm.verts:
            fn(v.co)
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    add(bm, color, mat, deg, ao)


def remeshed(blobs, voxel, tris, puff=0.35, pf=0.9, seed=0, flat_y=None, sm=4):
    """Kugeln verschmelzen (Voxel-Remesh), knubbelig verformen und vereinfachen"""
    bm = bmesh.new()
    for x, y, z, r, sy in blobs:
        g = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
        bmesh.ops.transform(bm, matrix=M(x, y, z, 0, 0, 0, 1, sy, 1), verts=g["verts"])
    me = bpy.data.meshes.new("t")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("t", me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("r", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    s = ob.modifiers.new("s", "SMOOTH")
    s.iterations = sm
    bpy.context.view_layer.update()
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me2 = bpy.data.meshes.new_from_object(ev)
    me2.calc_loop_triangles()
    # Blattbüschel: Voronoi-Beulen entlang der Normalen
    co = [v.co.copy() for v in me2.vertices]
    no = [v.normal.copy() for v in me2.vertices]
    for v, c, n in zip(me2.vertices, co, no):
        d = noise.voronoi(Vector((c.x * pf + seed, c.y * pf, c.z * pf - seed)))[0][0]
        v.co = c + n * (0.5 - d) * puff * 2
        if flat_y is not None and v.co.y < flat_y:
            v.co.y = flat_y + (v.co.y - flat_y) * 0.25
    ob2 = bpy.data.objects.new("t2", me2)
    bpy.context.collection.objects.link(ob2)
    me2.calc_loop_triangles()
    dm = ob2.modifiers.new("d", "DECIMATE")
    dm.ratio = min(1, tris / max(1, len(me2.loop_triangles)))
    bpy.context.view_layer.update()
    ev = ob2.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me3 = bpy.data.meshes.new_from_object(ev)
    out = bmesh.new()
    out.from_mesh(me3)
    for o in (ob, ob2):
        bpy.data.objects.remove(o)
    return out


DIRS = []
for i in range(56):
    z = (i + 0.5) / 56
    r = math.sqrt(1 - z * z)
    a = i * 2.399963
    DIRS.append(Vector((r * math.cos(a), r * math.sin(a), z)))


def finish(name, dist=3.0, strength=0.75, ground=True, floor=0.25):
    """AO backen und Modell nach Material zusammenfassen"""
    global parts
    vs, fs = [], []
    for p in parts:
        o = len(vs)
        p["bm"].verts.ensure_lookup_table()
        p["bm"].verts.index_update()
        vs += [v.co.copy() for v in p["bm"].verts]
        fs += [[v.index + o for v in f.verts] for f in p["bm"].faces]
    if ground:
        o = len(vs)
        R = 60
        vs += [Vector((-R, 0, -R)), Vector((R, 0, -R)), Vector((R, 0, R)), Vector((-R, 0, R))]
        fs += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    tree = BVHTree.FromPolygons(vs, fs, epsilon=0)
    res = {}
    cache = {}

    def aoat(p, n):
        k = (round(p.x, 2), round(p.y, 2), round(p.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if k in cache:
            return cache[k]
        q = n.to_track_quat("Z", "Y")
        occ = 0.0
        org = p + n * 0.03
        for d in DIRS:
            hit = tree.ray_cast(org, q @ d, dist)
            if hit[0] is not None:
                occ += 1 - (hit[3] / dist) * 0.7
        v = 1 - strength * occ / len(DIRS)
        cache[k] = v = max(floor, v)
        return v

    for p in parts:
        bm = p["bm"]
        bm.normal_update()
        cosl = math.cos(math.radians(p["deg"]))
        g = res.setdefault(p["mat"], dict(p=[], n=[], c=[], i=[], map={}))
        for f in bm.faces:
            for l in f.loops:
                v = l.vert
                if p["deg"] >= 180:
                    n = v.normal.copy()
                else:
                    n = Vector()
                    for lf in v.link_faces:
                        if lf.normal.dot(f.normal) >= cosl:
                            n += lf.normal * lf.calc_area()
                    n = n.normalized() if n.length > 1e-9 else f.normal.copy()
                nn = p["nfn"](v.co, n) if p["nfn"] else n
                a = 1 - (1 - aoat(v.co, n)) * p["ao"]
                c = p["color"](v.co, n) * (a if p["mat"] != "glow" else 1)
                key = (round(v.co.x, 3), round(v.co.y, 3), round(v.co.z, 3), round(nn.x, 2), round(nn.y, 2), round(nn.z, 2), round(c[0], 2), round(c[1], 2), round(c[2], 2))
                k = g["map"].get(key)
                if k is None:
                    k = g["map"][key] = len(g["p"])
                    g["p"].append(tuple(v.co))
                    g["n"].append(tuple(nn))
                    g["c"].append(tuple(c))
                g["i"].append(k)
        bm.free()
    parts = []
    out = {}
    for mat, g in res.items():
        P = np.array(g["p"])
        lo, hi = P.min(0), P.max(0)
        ext = np.maximum(hi - lo, 1e-6)
        q = np.round((P - lo) / ext * 65535).astype("<u2")
        N = np.round(np.clip(np.array(g["n"]), -1, 1) * 127).astype("i1")
        # Wurzel: dunkle Farben bleiben fein abgestuft
        C = np.round(np.sqrt(np.clip(np.array(g["c"]), 0, 1)) * 255).astype("u1")
        I = np.array(g["i"], dtype="<u2" if len(P) < 65536 else "<u4")
        assert len(P) < 65536
        out[mat] = dict(
            v=len(P), t=len(I) // 3, lo=[round(float(x), 4) for x in lo], ex=[round(float(x), 5) for x in ext],
            p=base64.b64encode(q.tobytes()).decode(), n=base64.b64encode(N.tobytes()).decode(),
            c=base64.b64encode(C.tobytes()).decode(), i=base64.b64encode(I.tobytes()).decode())
    MODELS[name] = out
    print("%-14s" % name, {k: (o["v"], o["t"]) for k, o in out.items()}, flush=True)


# ---------------------------------------------------------------- Pflanzen
def bark_col(a, b):
    a, b = lin(a), lin(b)
    return lambda p, n: mix(a, b, nz((p.x * 3, p.y * 0.6, p.z * 3), 1.0, 3)) * (0.8 + 0.25 * smooth(0, 2, p.y))


def trunk(h, r0, r1, seg, cuts, ca, cb, bend=0.3, seed=0, flare=0.55):
    def f(c):
        t = c.y / h
        a = math.atan2(c.z, c.x)
        k = 1 + flare * math.exp(-t * 9) * (1 + 0.5 * math.sin(a * 5 + seed))
        c.x = c.x * k + math.sin(t * 2.4 + seed) * bend * t
        c.z = c.z * k + math.cos(t * 2.1 + seed) * bend * t * 0.7
    cyl(0, 0, 0, r0, r1, h, bark_col(ca, cb), seg, cuts=cuts, fn=f, deg=70)


def crown(blobs, voxel, tris, lo, mid, hi, puff, pf, seed, up=0.25, cy=9, y0=6, y1=13.5):
    bm = remeshed(blobs, voxel, tris, puff, pf, seed)
    lo, mid, hi = lin(lo), lin(mid), lin(hi)

    def col(p, n):
        t = smooth(y0, y1, p.y)
        c = mix(lo, mid, t * 1.5)
        c = mix(c, hi, max(0, n.y) * 0.5 * t + max(0, n.y - 0.55) * 0.7)
        return c * (0.86 + 0.3 * nz(p, 0.9, seed))

    def nf(p, n):
        s = Vector((p.x, (p.y - cy) * 0.9, p.z)).normalized()
        v = n * 0.62 + s * 0.38 + Vector((0, up, 0))
        return v.normalized()
    add(bm, col, "std", 180, 1.0, nf)


OAK = [(0, 9.8, 0, 3.3, .86), (2.5, 8.6, .8, 2.5, .85), (-2.4, 8.8, -.6, 2.6, .85), (.6, 8.3, -2.4, 2.4, .85), (-.8, 8.1, 2.4, 2.5, .85), (.3, 11.9, .3, 2.2, .85), (2.0, 10.6, -1.3, 1.8, .85), (-1.8, 10.7, 1.2, 1.8, .85)]
OAK2 = [(.2, 10.6, 0, 3.0, .95), (2.3, 9.2, -.9, 2.3, .85), (-2.2, 9.0, .8, 2.4, .85), (.9, 8.6, 2.3, 2.1, .85), (-.9, 8.8, -2.2, 2.2, .85), (-.4, 13.0, .1, 2.0, .9)]


def tree(name, blobs, cols, seed, tris, branches=True):
    trunk(8.4, .62, .36, 8, 4, 0x54371f, 0x8a6238, .35, seed)
    if branches:
        for i in range(4):
            a = seed + i * 1.7
            cyl(math.cos(a) * .1, 5.4 + i * .35, math.sin(a) * .1, .24, .1, 3.0, bark_col(0x54371f, 0x7d5832), 5, rot=(math.sin(a) * .85, 0, -math.cos(a) * .85), deg=70)
    crown(blobs, .3, tris, *cols, .42, .75, seed)
    finish(name, 4.0, .85)


def m_oak():
    tree("oak", OAK, (0x1b431a, 0x35802a, 0x93d04c), 1.3, 800)


def m_oak2():
    tree("oak2", OAK2, (0x25481a, 0x4b8a2a, 0xb2dc54), 4.2, 800)


def m_blossom():
    tree("blossom", OAK, (0x84305f, 0xe064a4, 0xffd0e6), 7.7, 800)


def m_oakfar():
    trunk(7, .6, .4, 5, 0, 0x54371f, 0x7d5832, 0, 0, .2)
    crown([(0, 9.8, 0, 3.9, .9), (2, 8.6, .7, 3, .85), (-1.9, 8.7, -.6, 3.1, .85)], .5, 130, 0x1f4a1c, 0x3f8a2a, 0xa6dc58, .3, .5, 2)
    finish("oakFar", 4.0, .85)


def m_blossomfar():
    trunk(7, .6, .4, 5, 0, 0x54371f, 0x7d5832, 0, 0, .2)
    crown([(0, 9.8, 0, 3.9, .9), (2, 8.6, .7, 3, .85), (-1.9, 8.7, -.6, 3.1, .85)], .5, 130, 0x84305f, 0xe064a4, 0xffd0e6, .3, .5, 2)
    finish("blossomFar", 4.0, .85)


def pine(name, tiers, seg, far=False):
    if not far:
        trunk(5, .5, .3, 7, 2, 0x46301e, 0x6f4f30, .1, 2)
    else:
        trunk(4, .5, .3, 5, 0, 0x46301e, 0x6f4f30, 0, 2, .1)
    lo, mid, hi, tip = lin(0x12352a), lin(0x24654a), lin(0x4fa56a), lin(0x9adf9a)
    for i, (r, h, y) in enumerate(tiers):
        bm = bmesh.new()
        n = seg
        top = bm.verts.new((0, y + h, 0))
        rings = []
        for k, (fr, fy) in enumerate(((.28, .62), (.66, .26), (1.0, 0.0)) if not far else ((1.0, 0.0),)):
            ring = []
            for j in range(n):
                a = j / n * 2 * math.pi + i * .5
                z = 1 if j % 2 == 0 else .74
                w = 1 + (z - 1) * fr
                drop = (0 if j % 2 else -.42) * fr
                ring.append(bm.verts.new((math.cos(a) * r * fr * w, y + h * fy + drop, math.sin(a) * r * fr * w)))
            rings.append(ring)
        for j in range(n):
            bm.faces.new((top, rings[0][(j + 1) % n], rings[0][j]))
        for a, b in zip(rings, rings[1:]):
            for j in range(n):
                bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        # Unterseite
        c = bm.verts.new((0, y + h * .22, 0))
        for j in range(n):
            bm.faces.new((c, rings[-1][j], rings[-1][(j + 1) % n]))

        def col(p, nn, r=r, y=y, i=i):
            d = math.hypot(p.x, p.z) / r
            if nn.y < -.1:
                return lo * .9
            c = mix(mix(lo, mid, d * 1.5), hi, smooth(.45, 1, d) * .8)
            c = mix(c, tip, smooth(.85, 1.02, d) * .45 + (i / 8) * .3)
            return c * (.9 + .25 * nz(p, 1.3, i))
        add(bm, col, "std", 62)
    finish(name, 3.4, .8)


def m_pine():
    pine("pine", [(4.5, 4.4, 1.7), (3.9, 4.2, 4.0), (3.2, 3.9, 6.3), (2.4, 3.5, 8.5), (1.55, 3.2, 10.6)], 14)


def m_pinefar():
    pine("pineFar", [(4.6, 5.6, 1.7), (3.5, 5.2, 5.4), (2.2, 5.0, 9.0)], 8, True)


def m_bush():
    crown([(0, 1.1, 0, 1.5, .85), (1.25, .8, .3, 1.1, .85), (-1.1, .85, -.2, 1.15, .85), (.2, .8, 1.1, 1.0, .85), (-.3, .8, -1.1, .95, .85)], .2, 260, 0x1c4519, 0x45872c, 0xa6d856, .26, 1.5, 3, .3, .6, 0, 2.6)
    for i in range(6):
        a = i * 2.4 + .3
        ico(.17, 0, M(math.cos(a) * 1.45, .95 + .5 * math.sin(i * 1.7), math.sin(a) * 1.3), 0xff4a5e, deg=180, ao=.3)
    finish("bush", 1.6, .8)


def rock(name, seed, tris, sy=.78):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    rnd = random.Random(seed)
    planes = []
    for i in range(15):
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        planes.append((d, rnd.uniform(.66, .9)))
    for v in bm.verts:
        for d, k in planes:
            e = v.co.dot(d) - k
            if e > 0:
                v.co -= d * e * .96
        v.co *= 1 + (noise.noise(v.co * 3 + Vector((seed, 0, 0)))) * .07
        v.co.x *= 1.18
        v.co.y *= sy
        if v.co.y < -.35:
            v.co.y = -.35
    me = bpy.data.meshes.new("r")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("r", me)
    bpy.context.collection.objects.link(ob)
    dm = ob.modifiers.new("d", "DECIMATE")
    dm.ratio = min(1, tris / 1280)
    bpy.context.view_layer.update()
    b2 = bmesh.new()
    b2.from_mesh(bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    bpy.data.objects.remove(ob)
    a, b, hi, moss, moss2 = lin(0x8d8a92), lin(0x57535e), lin(0xc4bfc0), lin(0x4f8a2c), lin(0x86bf44)

    def col(p, n):
        c = mix(b, a, nz(p, 2.2, seed) * .8 + max(0, n.y) * .5)
        c = mix(c, hi, smooth(.62, .8, nz((p.x, p.y * 3, p.z), 2.6, seed + 4)) * .5)
        m = smooth(.62, .86, n.y + (nz(p, 3.4, seed) - .5) * .7)
        return mix(c, mix(moss, moss2, nz(p, 5, 1)), m * .9)
    add(b2, col, "std", 26)
    finish(name, .9, .7)


def m_rock():
    rock("rock", 3, 120)


def m_rock2():
    rock("rock2", 11, 120, 1.05)


def m_crystal():
    rnd = random.Random(9)
    w, d = np.array([1., 1., 1.]), np.array([.42, .42, .5])
    for i in range(7):
        h = rnd.uniform(1.7, 3.6) * (1.55 if i == 0 else 1)
        r = rnd.uniform(.34, .58) * (1.25 if i == 0 else 1)
        a = i * 2.4 + rnd.uniform(-.3, .3)
        off = 0 if i == 0 else rnd.uniform(.55, 1.35)
        tilt = 0 if i == 0 else rnd.uniform(.25, .62)
        bm = bmesh.new()
        n = 5
        rings = []
        for rr, yy in ((r * .8, -.3), (r, h * .3), (r * .92, h * .72)):
            rings.append([bm.verts.new((math.cos(j / n * 6.2832) * rr, yy, math.sin(j / n * 6.2832) * rr)) for j in range(n)])
        t = bm.verts.new((r * .25, h, r * .1))
        for A, B in zip(rings, rings[1:]):
            for j in range(n):
                bm.faces.new((A[j], B[j], B[(j + 1) % n], A[(j + 1) % n]))
        for j in range(n):
            bm.faces.new((rings[-1][j], t, rings[-1][(j + 1) % n]))
        bm.faces.new(rings[0])
        bmesh.ops.transform(bm, matrix=M(math.cos(a) * off, 0, math.sin(a) * off, math.sin(a) * tilt, a, -math.cos(a) * tilt), verts=bm.verts[:])
        add(bm, lambda p, nn, s=i: mix(d, w, smooth(-.5, 4, p.y) * .75 + .28 * abs(nn.x) + .2 * nz(nn, 2, s)), "std", 5, .5)
    finish("crystal", 1.2, .5)


def m_flower():
    """Gänseblümchen: Sternblüte (weiß, gelbe Mitte), tönbar über die Instanzfarbe"""
    st = lin(0x3f8a2a)
    yel = lin(0xffc21a)
    for i, (x, z, h, tl) in enumerate(((0, 0, .95, 0), (.5, .3, .7, .35), (-.42, .36, .78, -.3))):
        cyl(x, 0, z, .04, .03, h, lambda p, n: st, 3)
        bm = bmesh.new()
        top = bm.verts.new((0, .1, 0))
        bot = bm.verts.new((0, -.07, 0))
        ring = []
        for k in range(16):
            a = k / 16 * 2 * math.pi
            rr = .36 if k % 2 == 0 else .17
            ring.append(bm.verts.new((math.cos(a) * rr, 0, math.sin(a) * rr)))
        for k in range(16):
            bm.faces.new((top, ring[k], ring[(k + 1) % 16]))
            bm.faces.new((bot, ring[(k + 1) % 16], ring[k]))
        bmesh.ops.transform(bm, matrix=M(x, h, z, tl * .6, i * 1.3, tl), verts=bm.verts[:])
        add(bm, lambda p, n, x=x, z=z, h=h: mix(yel, np.array([1., 1., 1.]) * (.85 + .15 * max(0, n.y)), smooth(.03, .13, math.hypot(p.x - x, p.z - z))), "std", 80, .3)
    finish("flower", .6, .5)


def m_mushroom():
    red, wh = lin(0xe8303a), lin(0xfff4e2)
    for x, z, s, seed in ((0, 0, 1, 1), (.75, .35, .62, 2), (-.55, .5, .5, 3)):
        lathe(x, 0, z, [(.0, 0), (.24 * s, 0), (.17 * s, .35 * s), (.16 * s, .8 * s), (0, .82 * s)], 0xf3e4c8, 7, deg=60)

        def cap(p, n, x=x, z=z, s=s):
            if n.y < -.05:
                return wh * .8
            v = noise.voronoi(Vector(((p.x - x) / s * 2.6 + seed, p.y / s * 2.6, (p.z - z) / s * 2.6)))[0][0]
            return mix(wh, red, smooth(.17, .24, v))
        lathe(x, 0, z, [(.1 * s, .72 * s), (.62 * s, .66 * s), (.66 * s, .76 * s), (.5 * s, 1.08 * s), (.26 * s, 1.26 * s), (0, 1.31 * s)], cap, 11, deg=60)
    finish("mushroom", .9, .75)


def m_log():
    inn, inn2 = lin(0xd9ad72), lin(0xb07f48)

    def wood(p, n):
        if abs(n.x) > .8:
            r = math.hypot(p.y - .75, p.z)
            return mix(inn, inn2, .5 + .5 * math.sin(r * 26))
        return bark_col(0x4e341f, 0x7d5832)(p, n)
    cyl(-2.3, .75, 0, .78, .7, 4.6, wood, 12, rot=(0, 0, -math.pi / 2), cuts=3, bev=.05)
    cyl(.8, 1.2, .2, .22, .15, 1.1, bark_col(0x4e341f, 0x7d5832), 6, rot=(.6, 0, -.3))
    ico(.5, 2, M(-.7, 1.36, 0, 0, 0, 0, 1.7, .32, 1.1), lambda p, n: mix(lin(0x4f8a2c), lin(0x86bf44), nz(p, 5, 1)))
    finish("log", 1.2, .75)


# ---------------------------------------------------------------- Gebäude
STONES = [0x9b94a0, 0x847d8c, 0xaaa2a6, 0x746e7c]


def stone_course(x0, x1, z, y, h, axis, rnd, depth=.55):
    """Reihe aus Bruchsteinen entlang x (axis='x') oder z"""
    p = x0
    while p < x1 - .05:
        w = min(rnd.uniform(1.1, 2.0), x1 - p)
        if x1 - p - w < .5:
            w = x1 - p
        d = depth + rnd.uniform(-.08, .12)
        c = STONES[rnd.randrange(4)]
        if axis == "x":
            cube(p + .03, y, z - d / 2, p + w - .03, y + h - .05, z + d / 2, c, .09)
        else:
            cube(z - d / 2, y, p + .03, z + d / 2, y + h - .05, p + w - .03, c, .09)
        p += w


def wood_col(h, seed=0):
    a = lin(h)
    return lambda p, n: a * (.78 + .4 * nz((p.x * .7, p.y * .7, p.z * .7), 2.2, seed))


def tile_roof(x0, x1, zc, half, y_eave, y_ridge, cols, rnd, over=1.2, rows=8, tw=1.15):
    """Satteldach (First entlang x) aus einzelnen Ziegeln"""
    run = half + over
    rise = (y_ridge - y_eave) / half
    ang = math.atan(rise)
    L = run / math.cos(ang)
    n = round((x1 - x0) / tw)
    w = (x1 - x0) / n
    rl = L / rows
    for s in (-1, 1):
        # Unterlage
        cx, cy, cz = (x0 + x1) / 2, y_ridge - math.sin(ang) * L / 2 - .15, zc + s * math.cos(ang) * L / 2
        cube(cx - (x1 - x0) / 2, cy - .1, cz - L / 2, cx + (x1 - x0) / 2, cy + .1, cz + L / 2, 0x5a3a28, 0, rot=(s * ang, 0, 0))
        for r in range(rows):
            t = (r + .5) * rl
            for k in range(n):
                xx = x0 + (k + .5) * w + (w * .25 if r % 2 else -w * .25)
                yy = y_ridge - math.sin(ang) * t + .12
                zz = zc + s * math.cos(ang) * t
                c = lin(cols[rnd.randrange(len(cols))]) * rnd.uniform(.86, 1.1)
                cube(xx - w * .48, yy - .1, zz - rl * .6, xx + w * .48, yy + .12, zz + rl * .6, (lambda p, nn, c=c: c), 0, rot=(s * (ang - .1), 0, 0))
    k = 0
    p = x0 - .2
    while p < x1:
        cyl(p, y_ridge + .1, zc, .42, .36, 1.35, cols[k % len(cols)], 8, rot=(0, 0, -math.pi / 2))
        p += 1.2
        k += 1


def window(x, y, z, w, h, axis, sgn, frame=0x6b4426, glow=True):
    """Sprossenfenster auf einer Wand"""
    def bx(a0, y0, a1, y1, d0, d1, c, **k):
        if axis == "z":
            cube(x + a0, y0, z + sgn * d0, x + a1, y1, z + sgn * d1, c, **k)
        else:
            cube(x + sgn * d0, y0, z + a0, x + sgn * d1, y1, z + a1, c, **k)
    bx(-w / 2, y, w / 2, y + h, .0, .08, 0xffd98a if glow else 0x8fd0f0, bev=0, mat="glow")
    t = .2
    bx(-w / 2 - t, y - t, w / 2 + t, y, 0, .3, frame)
    bx(-w / 2 - t, y + h, w / 2 + t, y + h + t, 0, .3, frame)
    bx(-w / 2 - t, y, -w / 2, y + h, 0, .3, frame)
    bx(w / 2, y, w / 2 + t, y + h, 0, .3, frame)
    bx(-.07, y, .07, y + h, 0, .2, frame, bev=0)
    bx(-w / 2, y + h / 2 - .07, w / 2, y + h / 2 + .07, 0, .2, frame, bev=0)
    bx(-w / 2 - .35, y - t - .22, w / 2 + .35, y - t, 0, .6, frame)


def flowerbox(x, y, z, w, axis, sgn, rnd):
    if axis == "z":
        cube(x - w / 2, y, z + sgn * .1, x + w / 2, y + .55, z + sgn * .85, wood_col(0x8a5a30))
    else:
        cube(x + sgn * .1, y, z - w / 2, x + sgn * .85, y + .55, z + w / 2, wood_col(0x8a5a30))
    n = int(w / .42)
    for i in range(n):
        o = -w / 2 + .25 + i * (w - .5) / max(1, n - 1)
        px, pz = (x + o, z + sgn * .48) if axis == "z" else (x + sgn * .48, z + o)
        ico(.27, 1, M(px, y + .66, pz), 0x4c9430)
        ico(.15, 1, M(px + .05, y + .92, pz + .06), [0xff5a7a, 0xffd23a, 0xffffff, 0xff8a3a][i % 4], ao=.3)


def awning(x0, x1, y, z, depth, drop, a, b, n, sgn=1):
    """Gestreifte Markise mit runden Zipfeln (nach +z / -z)"""
    w = (x1 - x0) / n
    ang = math.atan2(drop, depth)
    L = math.hypot(depth, drop)
    for i in range(n):
        c = a if i % 2 == 0 else b
        x = x0 + (i + .5) * w
        cube(x - w / 2, y - drop / 2 - .09, z + sgn * depth / 2 - L / 2, x + w / 2, y - drop / 2 + .09, z + sgn * depth / 2 + L / 2, c, 0, rot=(sgn * ang, 0, 0))
        cyl(x, y - drop - .02, z + sgn * depth - .07, w / 2, w / 2, .14, c, 12, rot=(math.pi / 2, 0, 0))


def barrel(x, z, s=1, y=0, top=None):
    lathe(x, y, z, [(0, 0), (.72 * s, 0), (.9 * s, .7 * s), (.92 * s, 1.1 * s), (.74 * s, 1.9 * s), (.62 * s, 1.9 * s), (.62 * s, 1.75 * s), (0, 1.75 * s)], lambda p, n: lin(0x9a6434) * (.75 + .3 * (int(math.atan2(p.z - z, p.x - x) * 14 / 6.2832 + 20) % 2) + .15 * nz(p, 2)), 14, deg=35)
    for yy in (.42, 1.4):
        rr = (.72 + .18 * min(1, yy / .7) if yy < 1 else .845) * s
        cyl(x, y + yy * s, z, rr + .05, rr + .05, .17 * s, 0x5a5f6e, 14, mat="metal")
    if top:
        rnd = random.Random(int(x * 10 + z))
        for i in range(9):
            a = i * 2.4
            r = .08 + .15 * (i % 4)
            ico(.24 * s, 1, M(x + math.cos(a) * r * s, y + 1.82 * s + .06 * (i % 3), z + math.sin(a) * r * s, i, i, 0, 1, .8, 1), top, "metal" if top == 0xffc21a else "std", deg=20)


def crate(x, z, s=1.6, ry=0, y=0):
    m = []
    c, d = wood_col(0xb98246, x), wood_col(0x7d5228, z)
    h = s / 2
    st = len(parts)
    cube(-h + .08, .08, -h + .08, h - .08, s - .08, h - .08, c, 0)
    t = s * .13
    for a in (-1, 1):
        for b in (-1, 1):
            cube(a * h - (t if a > 0 else 0), 0, b * h - (t if b > 0 else 0), a * h + (0 if a > 0 else t), s, b * h + (0 if b > 0 else t), d, .03)
            cube(-h, (0 if a < 0 else s - t), b * h - (t if b > 0 else 0), h, (t if a < 0 else s), b * h + (0 if b > 0 else t), d, .03)
            cube(b * h - (t if b > 0 else 0), (0 if a < 0 else s - t), -h, b * h + (0 if b > 0 else t), (t if a < 0 else s), h, d, .03)
    T = M(x, y, z, 0, ry, 0)
    for p in parts[st:]:
        f = p["color"]
        inv = T.inverted()
        bmesh.ops.transform(p["bm"], matrix=T, verts=p["bm"].verts[:])
        p["color"] = (lambda q, n, f=f, inv=inv: f(inv @ q, n))


def lantern(x, y, z):
    cyl(x, y, z, .24, .3, .1, 0x3a3440, 6, mat="metal")
    cyl(x, y + .1, z, .2, .26, .5, 0xffd070, 6, mat="glow")
    cyl(x, y + .6, z, .38, .06, .32, 0x3a3440, 6, mat="metal")


def m_house():
    global SMALL
    SMALL = .8
    rnd = random.Random(5)
    w, d, h = 10, 9, 12
    plaster, pl2 = lin(0xfff0d2), lin(0xe8cc9a)
    pc = lambda p, n: mix(pl2, plaster, .25 + .8 * nz(p, .5, 2) + .1 * smooth(0, 8, p.y))
    # Wände (Tür bei +x, z -3..3, 7 hoch)
    cube(-w, 0, -d, w, h, -d + 1, pc, 0)
    cube(-w, 0, d - 1, w, h, d, pc, 0)
    cube(-w, 0, -d, -w + 1, h, d, pc, 0)
    cube(w - 1, 0, -d, w, h, -3, pc, 0)
    cube(w - 1, 0, 3, w, h, d, pc, 0)
    cube(w - 1, 7, -3, w, h, 3, pc, 0)
    # Giebel
    for sx in (-1, 1):
        bm = bmesh.new()
        a = [bm.verts.new((sx * (w - .9), h - .3, -d)), bm.verts.new((sx * (w - .9), h - .3, d)), bm.verts.new((sx * (w - .9), h + 4.5, 0))]
        b = [bm.verts.new((v.co.x + sx * .9, v.co.y, v.co.z)) for v in a]
        bm.faces.new(a)
        bm.faces.new(b)
        for i in range(3):
            bm.faces.new((a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i]))
        add(bm, pc, "std", 10)
    # Steinsockel
    for y, hh in ((0, .95), (.95, .85)):
        stone_course(-w - .1, w + .1, d + .05, y, hh, "x", rnd)
        stone_course(-w - .1, w + .1, -d - .05, y, hh, "x", rnd)
        stone_course(-d, d, -w - .05, y, hh, "z", rnd)
        stone_course(-d, -3.4, w + .05, y, hh, "z", rnd)
        stone_course(3.4, d, w + .05, y, hh, "z", rnd)
    # Fachwerk
    bc = wood_col(0x7a4a26, 1)
    t = .42
    for z, s in ((d, 1), (-d, -1)):
        for x in (-w + .3, -3.6, 3.6, w - .3):
            cube(x - t, 1.8, z - .1 * s, x + t, h, z + .28 * s, bc)
        for y in (1.75, 7.75, h - .5):
            cube(-w, y, z - .1 * s, w, y + .7, z + .34 * s, bc)
        for sx in (-1, 1):
            cube(sx * 6.65 - 2.6, 9.55, z, sx * 6.65 + 2.6, 10.1, z + .24 * s, bc, rot=(0, 0, sx * .62))
    for x, s in ((w, 1), (-w, -1)):
        for z in (-d + .3, -3.5, 3.5, d - .3):
            cube(x - .1 * s, 1.8, z - t, x + .28 * s, h, z + t, bc)
        for y in (7.4, h - .5):
            cube(x - .1 * s, y, -d, x + .34 * s, y + .7, d, bc)
        cube(x, h + .2, -.4, x + .28 * s, h + 4.2, .4, bc)
        for sz in (-1, 1):
            cube(x, h + 1.9, sz * 3.6 - 2.4, x + .26 * s, h + 2.5, sz * 3.6 + 2.4, bc, rot=(sz * .47, 0, 0))
    # Dach
    tile_roof(-w - 1.3, w + 1.3, 0, d, h - .3, h + 4.7, [0xf0563a, 0xd8402c, 0xff6f48, 0xc23626], rnd, 1.5, 9)
    for sx in (-1, 1):
        for s in (-1, 1):
            ang = math.atan(5 / 9)
            L = 10.5 / math.cos(ang)
            cy, cz = h + 4.55 - math.sin(ang) * L / 2, s * math.cos(ang) * L / 2
            cube(sx * (w + 1.35) - .2, cy - .35, cz - L / 2, sx * (w + 1.35) + .2, cy + .35, cz + L / 2, wood_col(0x8a5630), rot=(s * ang, 0, 0))
    # Schornstein
    for i in range(5):
        for q in range(2):
            c = [0xb0563c, 0x96452f, 0xc46a4a][(i + q) % 3]
            cube(-6.6 + q * 1.1, h + 2 + i * .95, -4.2, -5.52 + q * 1.1, h + 2.9 + i * .95, -2.2, c, .06)
    cube(-6.9, h + 6.75, -4.5, -4.1, h + 7.2, -1.9, 0x8d8a92, .1)
    # Front (+z): Schaufenster mit Markise, Fenster
    window(0, 2.9, d, 5.2, 3.4, "z", 1)
    awning(-3.6, 3.6, 8.35, d + .2, 2.5, 1.15, 0xff4a5e, 0xfff6e6, 9)
    cube(-3.1, 2.0, d + .2, 3.1, 2.35, d + 1.5, wood_col(0xa8703c))
    for i, c in enumerate((0xffc21a, 0xffc21a, 0x4ad6ff, 0xffc21a, 0xff5ad2)):
        if c == 0xffc21a:
            for k in range(3):
                cyl(-2.4 + i * 1.2, 2.36 + k * .17, d + .85, .4, .4, .15, c, 12, mat="metal", bev=.03)
        else:
            ico(.42, 0, M(-2.4 + i * 1.2, 2.75, d + .85, 0, .4, 0, .8, 1.1, .8), c, "metal", 5)
    for sx in (-1, 1):
        window(sx * 6.8, 3.6, d, 2.5, 3.0, "z", 1)
        flowerbox(sx * 6.8, 2.55, d, 3.0, "z", 1, rnd)
        lantern(sx * 3.6, 6.4, d + .75)
        window(sx * 5, 3.6, -d, 2.5, 3.0, "z", -1)
    window(-w, 3.6, -4.5, 2.5, 3.0, "x", -1)
    window(-w, 3.6, 4.5, 2.5, 3.0, "x", -1)
    window(w, 3.6, 6.2, 2.2, 3.0, "x", 1)
    window(w, 3.6, -6.2, 2.2, 3.0, "x", 1)
    flowerbox(w, 2.55, 6.2, 2.6, "x", 1, rnd)
    flowerbox(w, 2.55, -6.2, 2.6, "x", 1, rnd)
    # Türrahmen
    dk = wood_col(0x5c3518, 3)
    for sz in (-1, 1):
        cube(w - 1.15, 0, sz * 3.3 - .35, w + .45, 7.4, sz * 3.3 + .35, dk, .08)
    cube(w - 1.15, 7, -3.8, w + .55, 7.9, 3.8, dk, .1)
    cyl(w + .5, 9.2, 0, 1.15, 1.15, .3, 0xffc21a, 20, mat="metal", rot=(0, 0, -math.pi / 2), bev=.06)
    cyl(w + .78, 9.2, 0, .8, .8, .1, 0xffe27a, 20, mat="metal", rot=(0, 0, -math.pi / 2))
    # Innen: Boden, Münzhaufen, Theke
    for i in range(9):
        cube(-w + 1 + i * 2, 0, -d + 1, -w + 2.95 + i * 2, .12, d - 1, wood_col(0xa07444, i), 0)
    for i in range(46):
        a = i * 2.4
        r = 2.6 * math.sqrt(i / 46)
        cyl(-3 + math.cos(a) * r, .1 + (2.6 - r) * .42, -5 + math.sin(a) * r * .8, .5, .5, .16, 0xffc21a, 9, mat="metal", rot=(rnd.uniform(-.5, .5), 0, rnd.uniform(-.5, .5)))
    cube(-4, 0, 2, 4, 2.7, 4, wood_col(0x7a4a26, 7))
    cube(-4.3, 2.7, 1.7, 4.3, 3.05, 4.3, wood_col(0xb98246, 8))
    # Deko draußen (dicht an der Wand)
    barrel(-8.6, d + 1.3, 1, 0, 0xffc21a)
    crate(8.4, d + 1.4, 1.7, .25)
    crate(8.5, d + 1.35, 1.1, -.3, 1.7)
    finish("house", 4.2, .8, True, .3)
    SMALL = 0.0


def stall(name, a, b, egg):
    global SMALL
    SMALL = .8
    rnd = random.Random(3 if egg else 8)
    dk = wood_col(0x7a4a26, 2)
    for x in (-7.5, 7.5):
        cube(x - .5, 0, -4.1, x + .5, 9.2, -3.1, dk, .1)
        cube(x - .5, 0, 3.1, x + .5, 11.2, 4.1, dk, .1)
        cube(x - .75, 0, -4.35, x + .75, .7, -2.85, 0x8d8a92, .12)
        cube(x - .75, 0, 2.85, x + .75, .7, 4.35, 0x8d8a92, .12)
        cube(x - .3, 9.6, -3.6, x + .3, 10.2, 3.6, dk, .06, rot=(-.27, 0, 0))
    # Theke
    for i in range(10):
        cube(-7 + i * 1.4 + .03, .1, -3.95, -7 + (i + 1) * 1.4 - .03, 3.3, -3.4, wood_col([0xc08a4c, 0xb07a40][i % 2], i), .05)
    cube(-8.1, 3.4, -4.5, 8.1, 3.85, -2.7, wood_col(0xe0b070, 4), .1)
    cube(-7, 1.4, -4.12, 7, 1.85, -3.9, a, .05)
    # Rückwand mit Regal
    for i in range(10):
        cube(-7 + i * 1.4 + .02, 0, 3.4, -7 + (i + 1) * 1.4 - .02, 10.4, 3.85, wood_col([0xa8703c, 0x9a6434][i % 2], i + 5), .04)
    for y in (4.6, 7.2):
        cube(-6.6, y, 2.4, 6.6, y + .25, 3.5, dk, .05)
        for i in range(7):
            c = [0xff5a7a, 0x4ad6ff, 0xffc21a, 0x7dff9b, 0xb46bff, 0xff8a3a, 0xffffff][(i + int(y)) % 7]
            x = -5.4 + i * 1.8
            if egg:
                ico(.55, 1, M(x, y + .95, 2.95, 0, 0, 0, .8, 1.15, .8), (lambda p, n, c=lin(c), q=i: mix(c, np.array([1, 1, 1.]), smooth(.62, .68, nz(p, 2.6, q)))))
            elif i % 2:
                lathe(x, y + .25, 2.95, [(0, 0), (.42, 0), (.5, .35), (.44, .75), (.16, 1.0), (.16, 1.25), (.24, 1.3), (0, 1.32)], c, 10, "std")
            else:
                cube(x - .5, y + .25, 2.5, x + .5, y + 1.15, 3.35, c, .08)
                cube(x - .1, y + .24, 2.46, x + .1, y + 1.17, 3.39, 0xffffff, .02)
    # Dach mit Zipfeln
    n = 10
    w = 17 / n
    for i in range(n):
        c = a if i % 2 == 0 else b
        x = -8.5 + (i + .5) * w
        cube(x - w / 2, 10.35, -4.9, x + w / 2, 10.65, 4.9, c, 0, rot=(-.27, 0, 0))
        cyl(x, 9.18, -4.66, w / 2, w / 2, .16, c, 12, rot=(math.pi / 2, 0, 0))
    cube(-8.6, 8.95, -4.85, 8.6, 9.25, -4.5, 0xffd23a, .06)
    for x in (-5.6, 5.6):
        lantern(x, 7.7, -4.3)
    # Ware auf der Theke
    if egg:
        for i, c in enumerate((0xfff4e0, 0xffd23c, 0x7ad7ff, 0xc77dff, 0xff7ab8, 0x8dffa0)):
            x = -6 + i * 2.4
            lathe(x, 3.85, -3.6, [(0, .1), (.5, 0), (.85, .3), (.9, .5), (.7, .42), (0, .3)], lambda p, n: lin(0xd8a452) * (.7 + .5 * nz(p, 7)), 12)
            ico(.82, 2, M(x, 5.05, -3.6, 0, 0, 0, .86, 1.2, .86), (lambda p, n, c=lin(c), q=i: mix(c, c * .45 if q % 2 else np.array([1, 1, 1.]), smooth(.6, .64, nz(p, 1.9, q * 3 + 1)))))
    else:
        for i in range(6):
            x = -6 + i * 2.4
            c = [0x30a0ff, 0xff4d6d, 0x50e070, 0xffc828, 0xc070ff, 0xff8a30][i]
            if i % 3 == 0:
                cube(x - .65, 3.85, -4.2, x + .65, 5.0, -2.95, c, .12)
                cube(x - .13, 3.84, -4.25, x + .13, 5.03, -2.9, 0xfff6e6, .02)
                cube(x - .7, 4.32, -4.25, x + .7, 4.58, -2.9, 0xfff6e6, .02)
            elif i % 3 == 1:
                lathe(x, 3.85, -3.6, [(0, 0), (.55, 0), (.72, .4), (.62, .9), (.22, 1.2), (.22, 1.5), (.34, 1.56), (0, 1.6)], c, 14, "metal")
            else:
                ico(.7, 0, M(x, 4.6, -3.6, .2, .4, .1, .8, 1.1, .8), c, "metal", 5)
    crate(9.6, 2.4, 1.7, .3)
    barrel(9.7, -.2, .9, 0, 0xff4a5e if not egg else 0xfff4e0)
    finish(name, 3.4, .78, True, .3)
    SMALL = 0.0


def m_stallShop():
    stall("stallShop", 0x2a8cff, 0xffffff, False)


def m_stallEgg():
    stall("stallEgg", 0xff4aa8, 0xffe84a, True)


def m_fountain():
    s1, s2 = lin(0xe6dcf2), lin(0xb4a6cc)
    sc = lambda p, n: mix(s2, s1, .3 + .8 * nz(p, .7, 1) + .15 * n.y)
    lathe(0, 0, 0, [(14.2, 0), (14.2, .5), (13.4, .7), (13.1, 2.5), (13.7, 2.8), (13.7, 3.25), (13.4, 3.4), (12.1, 3.4), (11.8, 3.2), (11.7, .4), (0, .4)], sc, 48, deg=28)
    for i in range(16):
        a = i / 16 * 2 * math.pi
        cube(math.cos(a) * 13.4 - .45, .4, math.sin(a) * 13.4 - .75, math.cos(a) * 13.4 + .45, 3.7, math.sin(a) * 13.4 + .75, sc, .12, rot=(0, -a, 0))
        ico(.5, 2, M(math.cos(a) * 13.35, 3.95, math.sin(a) * 13.35), 0xffc21a, "metal")
    lathe(0, 0, 0, [(3.4, .4), (3.4, 3.2), (2.6, 3.7), (1.5, 4.4), (1.15, 6.2), (1.5, 7.4), (1.2, 8.2), (1.6, 9.4), (2.2, 9.9)], sc, 20, deg=50)
    lathe(0, 0, 0, [(1.6, 9.6), (3.4, 10.4), (4.9, 11.4), (5.1, 12.1), (4.8, 12.3), (4.4, 12.0), (0, 11.9)], sc, 28, deg=40)
    lathe(0, 0, 0, [(1.2, 11.9), (.9, 12.6), (1.3, 13.0), (.5, 13.6), (0, 13.6)], 0xffc21a, 14, "metal")
    for i in range(8):
        a = i / 8 * 2 * math.pi
        cube(math.cos(a) * 1.35 - .12, 4.4, math.sin(a) * 1.35 - .18, math.cos(a) * 1.35 + .12, 8, math.sin(a) * 1.35 + .18, 0xffc21a, .05, "metal", rot=(0, -a, 0))
    finish("fountain", 4.0, .75)


# ---------------------------------------------------------------- Truhen
def chest(kind, wood, trim, trim_mat="metal", gem=None):
    wc = lambda p, n: lin(wood) * (.72 + .22 * (int((p.y + 5) / .45) % 2) + .3 * nz((p.x * .4, p.y * 2, p.z * .4), 2.4, 2))
    mat = "std" if kind == "Wood" else "metal"
    cube(-1.7, .12, -1.1, 1.7, 1.75, 1.1, wc, .06, mat)
    for x in (-1.72, 1.72):
        cube(x - .22, 0, -1.22, x + .22, 1.86, 1.22, trim, .07, trim_mat)
    for y in (.02, 1.5):
        cube(-1.8, y, -1.2, 1.8, y + .3, 1.2, trim, .06, trim_mat)
    for x in (-1.72, 1.72):
        for y in (.17, 1.65):
            for z in (-1.24, 1.24):
                ico(.1, 1, M(x, y, z), 0xfff2c0, "metal", ao=.3)
    cube(-.42, .85, 1.12, .42, 1.8, 1.34, trim, .08, trim_mat)
    cyl(0, 1.42, 1.3, .13, .13, .1, 0x1c1420, 10, rot=(math.pi / 2, 0, 0))
    cube(-.05, 1.05, 1.3, .05, 1.42, 1.4, 0x1c1420, 0)
    if gem:
        for x in (-1.0, 1.0):
            ico(.24, 0, M(x, .95, 1.14, 0, .4, 0, 1, 1.2, .6), gem, "glow", 5)
    # Schatz innen
    rnd = random.Random(4)
    for i in range(34):
        a = i * 2.4
        r = math.sqrt(i / 34)
        cyl(math.cos(a) * r * 1.35, 1.52 + (1 - r) * .4, math.sin(a) * r * .85, .24, .24, .08, 0xffd23a, 8, mat="glow", rot=(rnd.uniform(-.7, .7), 0, rnd.uniform(-.7, .7)))
    finish("chest" + kind, 1.4, .75)
    # Deckel: Scharnier bei (0,0,0), Truhe geht nach +z
    prof = [(math.cos(t) * 1.1, math.sin(t) * 1.0) for t in np.linspace(0, math.pi, 11)]
    for x0, x1, k, c, m2 in ((-1.7, 1.7, 1.0, wc, mat), (-1.94, -1.5, 1.12, trim, trim_mat), (1.5, 1.94, 1.12, trim, trim_mat), (-.25, .25, 1.1, trim, trim_mat)):
        bm = bmesh.new()
        A = [bm.verts.new((x0, y * k, 1.2 + z * k)) for z, y in prof]
        B = [bm.verts.new((x1, y * k, 1.2 + z * k)) for z, y in prof]
        for i in range(10):
            bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
        bm.faces.new(A)
        bm.faces.new(B)
        bm.faces.new((A[0], B[0], B[-1], A[-1]))
        add(bm, c, m2, 30)
    cube(-1.85, -.1, .02, 1.85, .22, 2.4, trim, .06, trim_mat)
    cube(-.3, -.35, 2.3, .3, .35, 2.56, trim, .07, trim_mat)
    if gem:
        ico(.3, 0, M(0, .72, 2.36, 0, .4, 0, 1, 1.2, .7), gem, "glow", 5)
    finish("lid" + kind, 1.2, .6, False)


def m_chestWood():
    chest("Wood", 0xa8683a, 0x8a8f9e)


def m_chestGold():
    chest("Gold", 0xe0402c, 0xffc21a, gem=0xff5a5a)


def m_chestDiamond():
    chest("Diamond", 0x2a78e8, 0xd4f4ff, gem=0x7af0ff)


# ---------------------------------------------------------------- Arena
def m_statue():
    """Goldener Held mit erhobener Spitzhacke auf einem Sockel"""
    s = lambda p, n: mix(lin(0x9a8a72), lin(0xe0d2b4), .2 + .8 * nz(p, .8, 1))
    for y, hw, hh in ((0, 3.0, .8), (.8, 2.6, .5), (1.3, 2.2, 3.2), (4.5, 2.6, .5)):
        cube(-hw, y, -hw, hw, y + hh, hw, s, .14)
    cube(-1.5, 2.1, 2.1, 1.5, 3.9, 2.4, 0xffc21a, .1, "metal")
    g, g2 = lin(0xffb81a), lin(0xffe27a)
    gc = lambda p, n: mix(g, g2, smooth(5, 14, p.y))
    st = len(parts)
    for x in (-.62, .62):
        cube(x - .56, 5, -.55, x + .56, 7.2, .55, gc, .14, "metal", seg=2)
        cube(x - .62, 5, -.6, x + .62, 5.6, .95, gc, .14, "metal", seg=2)
    cube(-1.25, 7.1, -.65, 1.25, 9.7, .65, gc, .2, "metal", seg=2)
    cube(-1.3, 7.1, -.7, 1.3, 7.5, .7, gc, .06, "metal")
    cube(-.85, 9.85, -.8, .85, 11.4, .8, gc, .28, "metal", seg=3)
    lathe(0, 11.1, 0, [(1.35, 0), (1.35, .16), (1.0, .2), (.95, .6), (.6, .95), (0, 1.05)], gc, 18, "metal", 50)
    cyl(0, 11.55, .95, .3, .24, .3, gc, 10, "metal", rot=(math.pi / 2, 0, 0))
    cube(-2.25, 7.4, -.5, -1.3, 9.6, .5, gc, .16, "metal", rot=(.15, 0, -.18), seg=2)
    cube(1.35, 9.3, -.5, 2.3, 11.6, .5, gc, .16, "metal", rot=(0, 0, -.25), seg=2)
    cyl(2.1, 10.2, 0, .16, .16, 5.2, 0x8a5630, 8, rot=(0, 0, -.12))
    bm = bmesh.new()
    pts = [(-2.4, -.75), (-1.2, .1), (0, .38), (1.2, .1), (2.4, -.75), (1.2, -.3), (0, -.16), (-1.2, -.3)]
    A = [bm.verts.new((x, y, .24 if abs(x) < 2 else .04)) for x, y in pts]
    B = [bm.verts.new((x, y, -.24 if abs(x) < 2 else -.04)) for x, y in pts]
    for i, j, k, l in ((0, 1, 7, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5, 5)):
        fa = [A[q] for q in dict.fromkeys((i, j, k, l))]
        fb = [B[q] for q in dict.fromkeys((i, j, k, l))]
        bm.faces.new(fa)
        bm.faces.new(fb)
    for i in range(8):
        bm.faces.new((A[i], A[(i + 1) % 8], B[(i + 1) % 8], B[i]))
    bmesh.ops.transform(bm, matrix=M(2.72, 15.2, 0, 0, 0, -.12), verts=bm.verts[:])
    add(bm, 0xe8eef8, "metal", 20)
    finish("statue", 3.0, .7)


def chunk(x, y, z, sx, sy, sz, seed, tris, col=None, cuts=13):
    """Kantiger Felsbrocken"""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    rnd = random.Random(seed)
    pl = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(.62, .84)) for _ in range(cuts)]
    for v in bm.verts:
        for d, k in pl:
            e = v.co.dot(d) - k
            if e > 0:
                v.co -= d * e * .97
        v.co *= 1 + noise.noise(v.co * 3 + Vector((seed, 0, 0))) * .05
    me = bpy.data.meshes.new("r")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("r", me)
    bpy.context.collection.objects.link(ob)
    dm = ob.modifiers.new("d", "DECIMATE")
    dm.ratio = min(1, tris / 1280)
    bpy.context.view_layer.update()
    b2 = bmesh.new()
    b2.from_mesh(bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    bpy.data.objects.remove(ob)
    bmesh.ops.transform(b2, matrix=M(x, y, z, 0, 0, 0, sx * 1.25, sy * 1.25, sz * 1.25), verts=b2.verts[:])
    a, b, hi, moss = lin(0x6e6880), lin(0x3e3a4c), lin(0xa8a0b8), lin(0x5a9a34)

    def dc(p, n):
        c = mix(b, a, nz(p, 1.6, seed) * .9 + max(0, n.y) * .4)
        c = mix(c, hi, smooth(.6, .8, nz((p.x, p.y * 3, p.z), 2.0, seed + 4)) * .4)
        return mix(c, moss, smooth(.7, .95, n.y + (nz(p, 3, seed) - .5) * .6) * .8)
    add(b2, col or dc, "std", 24)


def spike(x, y, z, r, h, rx, rz, col, mat="glow"):
    cyl(x, y, z, r, r * .12, h, col, 5, mat, rot=(rx, 0, rz), deg=5)


LAVA = 0xff7a1a


def m_golemBody():
    """Steinriese: Bauch und Brust, Drehpunkt an der Hüfte"""
    chunk(0, .55, 0, 1.15, .8, .85, 1, 260)
    chunk(0, 2.0, 0, 1.75, 1.35, 1.15, 2, 420)
    chunk(-1.35, 2.95, -.1, .95, .75, .9, 3, 220)
    chunk(1.35, 2.95, -.1, .95, .75, .9, 4, 220)
    chunk(0, 3.0, -.6, 1.2, .7, .8, 5, 220)
    ico(.42, 1, M(0, 2.15, 1.16, 0, 0, 0, 1, 1.15, .6), lambda p, n: mix(lin(LAVA), lin(0xffe27a), max(0, n.z)), "glow", 5)
    for a in range(6):
        t = a / 6 * 6.283 + .3
        cube(math.cos(t) * .8 - .34, 2.15 + math.sin(t) * .8 - .05, 1.12, math.cos(t) * .8 + .34, 2.15 + math.sin(t) * .8 + .05, 1.3, LAVA, 0, "glow", rot=(0, 0, t))
    for x, y, z, r, h, rx, rz in ((-.5, 3.4, -.7, .3, 1.5, -.5, .25), (.55, 3.35, -.75, .34, 1.9, -.55, -.2), (0, 3.4, -.95, .26, 1.2, -.9, 0), (-1.6, 3.4, -.2, .26, 1.1, -.2, .6), (1.65, 3.4, -.2, .28, 1.3, -.2, -.6)):
        spike(x, y, z, r, h, rx, rz, 0x6adcff)
    finish("golemBody", 1.6, .7, False)


def m_golemHead():
    chunk(0, .55, .1, .85, .72, .8, 11, 300)
    chunk(0, .12, .35, .72, .34, .62, 12, 160)
    chunk(0, .95, .45, .82, .22, .5, 13, 140)
    for x in (-.36, .36):
        ico(.17, 1, M(x, .62, .86, 0, 0, x * -.6, 1.25, .7, .6), 0xffd23a, "glow", 5)
    for i in range(4):
        cube(-.4 + i * .24, .16, .86, -.28 + i * .24, .36, 1.0, 0xe8dcc0, .02)
    for x in (-1, 1):
        spike(x * .55, 1.0, -.1, .2, .9, -.2, -x * .5, 0x6adcff)
    finish("golemHead", 1.0, .65, False)


def golem_arm(name, sd):
    chunk(0, -.75, 0, .55, .95, .55, sd, 200)
    chunk(0, -1.9, .08, .72, .8, .72, sd + 1, 240)
    chunk(0, -2.85, .16, .92, .82, .92, sd + 2, 300)
    for i in range(3):
        chunk(-.5 + i * .5, -3.35, .62, .28, .3, .34, sd + 5 + i, 70)
    cube(-.5, -1.35, -.5, .5, -1.27, .52, LAVA, 0, "glow")
    cube(-.62, -2.36, -.55, .62, -2.27, .68, LAVA, 0, "glow")
    finish(name, 1.2, .65, False)


def m_golemArmL():
    golem_arm("golemArmL", 21)


def m_golemArmR():
    golem_arm("golemArmR", 41)


def m_golemLeg():
    chunk(0, -.5, 0, .62, .7, .66, 61, 200)
    chunk(0, -1.5, .1, .8, .7, .86, 62, 240)
    cube(-.5, -.98, -.5, .5, -.9, .55, LAVA, 0, "glow")
    finish("golemLeg", 1.2, .65, False)


def m_lamp():
    dk = 0x3c3648
    lathe(0, 0, 0, [(0, 0), (.75, 0), (.75, .35), (.45, .6), (.26, 1.1), (.2, 6.4), (.36, 6.6), (.2, 6.9), (0, 6.9)], dk, 8, "metal", 50)
    for s in (-1, 1):
        cube(s * .8 - .75, 6.45, -.08, s * .8 + .75, 6.65, .08, dk, 0, "metal")
        lantern(s * 1.45, 5.55, 0)
    ico(.26, 1, M(0, 7.05, 0), 0xffc21a, "metal")
    finish("lamp", 1.4, .6)


# ---------------------------------------------------------------- Menschen (Teile für M.human)
# Alle Teile sitzen im Koordinatensystem des Rigs (Torso, Schulter, Hüfte, Kopf).
# Teil "std"/"gloss" wird im Spiel eingefärbt, "fix" (matt), "metal" und "glow" behalten ihre Farbe.
LOD = 0
WH_ = 0xffffff


def NN(a, b):
    return a if LOD == 0 else b


def rb(cx, cy, cz, sx, sy, sz, r, n, color=WH_, fn=None, mat="std", rot=(0, 0, 0), ao=1.0, deg=62):
    """Abgerundete Kiste: Mitte, Größe, Rundung r, n Unterteilungen je Kante"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    if r < .15 and n == 1:
        n = 0
    if LOD and n > 0:
        n -= 1
    if n > 0:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    hx, hy, hz = sx / 2 - r, sy / 2 - r, sz / 2 - r
    R = Euler(rot).to_matrix()
    for v in bm.verts:
        p = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        q = Vector((max(-hx, min(hx, p.x)), max(-hy, min(hy, p.y)), max(-hz, min(hz, p.z))))
        d = p - q
        if d.length > 1e-6:
            p = q + d.normalized() * r
        if fn:
            p = fn(p)
        v.co = R @ p + Vector((cx, cy, cz))
    add(bm, color, mat, deg, ao)


def blob(cx, cy, cz, r, sy=1.0, color=WH_, sub=0, mat="std", sx=1.0, sz=1.0, deg=180):
    ico(r, sub, M(cx, cy, cz, 0, 0, 0, sx, sy, sz), color, mat, deg)


def cone5(x, y, z, r, h, rx, rz, seg=5, mat="std", col=WH_):
    cyl(x, y, z, r, r * .12, h, col, seg, mat, rot=(rx, 0, rz), deg=40)


def dome(cx, cy, cz, rx, ry, rz, seg, y0=0.0, mat="gloss", rings=3):
    """Halbkugel als Drehkörper (Oberseite), y0 = unterer Rand relativ zum Mittelpunkt"""
    prof = [(rx, y0)]
    for i in range(1, rings + 1):
        t = i / rings * math.pi / 2
        prof.append((math.cos(t) * rx, y0 + math.sin(t) * ry))
    prof[-1] = (0, y0 + ry)
    bm = bmesh.new()
    rings_ = []
    for r, yy in prof:
        if r < 1e-4:
            rings_.append([bm.verts.new((cx, cy + yy, cz))])
        else:
            rings_.append([bm.verts.new((cx + math.cos(i / seg * 2 * math.pi) * r, cy + yy, cz + math.sin(i / seg * 2 * math.pi) * r * rz / rx)) for i in range(seg)])
    for a, b in zip(rings_, rings_[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bot = bm.verts.new((cx, cy + y0, cz))
    for i in range(seg):
        bm.faces.new((bot, rings_[0][(i + 1) % seg], rings_[0][i]))
    add(bm, WH_, mat, 70)


def hfinish(name):
    global parts
    if not parts:
        return
    finish(name + ("_l" if LOD else ""), .9, .55, False, .5)


def human_parts():
    f = lambda a, b: NN(a, b)
    # ---- Kopf
    rb(0, .75, 0, 1.5, 1.5, 1.5, .36, f(2, 2), WH_, None, "std", deg=70)
    if not LOD:
        rb(.8, .72, 0, .2, .42, .3, .08, 1)
        rb(-.8, .72, 0, .2, .42, .3, .08, 1)
    rb(0, .58, .8, .24, .27, .18, .08, 1)
    cyl(0, -.14, 0, .34, .34, .24, WH_, f(10, 6), deg=60)
    hfinish("h_head")
    # ---- Torso (Taille leicht schmaler)
    def tor(p):
        t = max(0, min(1, (p.y - 2.0) / 2.02))
        k = .9 + .1 * math.sin(t * math.pi / 2)
        return Vector((p.x * k, p.y, p.z * (.9 + .1 * t)))
    rb(0, 3.01, 0, 2, 2.02, 1, .32, f(2, 2), WH_, lambda p: tor(Vector((p.x, p.y + 3.01, p.z))) - Vector((0, 3.01, 0)))
    hfinish("h_torso")
    rb(0, 2.1, 0, 2.06, .24, 1.04, .1, 1)
    hfinish("h_belt")
    rb(0, 2.1, .53, .36, .2, .07, .03, 1, 0xffd34a, None, "metal")
    hfinish("h_buckle")
    # Latzhose
    rb(0, 2.8, .54, 1.5, 1.3, .1, .06, 1)
    rb(-.52, 3.6, .53, .26, 1.0, .1, .05, 1)
    rb(.52, 3.6, .53, .26, 1.0, .1, .05, 1)
    rb(-.52, 3.6, -.53, .26, 1.0, .1, .05, 1)
    rb(.52, 3.6, -.53, .26, 1.0, .1, .05, 1)
    rb(0, 2.65, .62, .62, .4, .07, .03, 1)
    hfinish("h_bib")
    for sx in (-1, 1):
        blob(sx * .52, 3.18, .62, .13, .6, 0xffd34a, 0, "metal", 1, .5)
    hfinish("h_bibBtn")
    # Weste mit Reflexstreifen
    rb(-.53, 3.05, 0, .86, 1.8, 1.1, .1, 1)
    rb(.53, 3.05, 0, .86, 1.8, 1.1, .1, 1)
    rb(0, 3.05, -.52, 2.06, 1.8, .1, .06, 1)
    hfinish("h_vest")
    rb(0, 2.72, 0, 2.1, .17, 1.15, .05, 1, WH_, None, "fix")
    rb(0, 3.45, 0, 2.1, .17, 1.15, .05, 1, WH_, None, "fix")
    hfinish("h_vstripe")
    rb(0, 2.22, 0, 2.14, .22, 1.16, .07, 1, WH_, None, "fix")
    for sx in (-1, 1):
        rb(sx * .75, 1.95, .5, .5, .5, .3, .08, 1, WH_, None, "fix")
    rb(.1, 1.9, -.58, .5, .5, .3, .08, 1, WH_, None, "fix")
    hfinish("h_toolbelt")
    # Anzug
    for sx in (-1, 1):
        rb(sx * .42, 3.35, .52, .3, 1.35, .09, .04, 1, WH_, None, "std", (0, 0, -sx * .35))
    hfinish("h_lapel")
    rb(0, 3.1, .5, .66, 1.85, .06, .03, 1)
    hfinish("h_shirtfront")
    rb(0, 3.2, .56, .22, 1.3, .06, .03, 1, WH_, None, "gloss")
    rb(0, 3.88, .56, .3, .26, .1, .05, 1, WH_, None, "gloss")
    hfinish("h_tie")
    for yy in (2.6, 2.95):
        blob(.55, yy, .55, .1, .6, 0xffd34a, 0, "metal", 1, .5)
    hfinish("h_suitBtn")
    # Kapuzenpulli
    rb(0, 3.95, -.62, 1.8, .75, .55, .26, 1)
    rb(0, 2.45, .56, 1.4, .62, .1, .05, 1)
    hfinish("h_hood")
    for sx in (-1, 1):
        rb(sx * .27, 3.45, .54, .07, .7, .06, .03, 1, WH_, None, "fix")
    hfinish("h_cord")
    # Rüstung (Mythisch)
    rb(0, 3.1, 0, 2.12, 1.7, 1.1, .26, f(2, 1), 0xf0c040, None, "metal")
    rb(0, 2.38, .0, 2.14, .26, 1.14, .08, 1, 0xffe27a, None, "metal")
    blob(0, 3.3, .58, .3, 1.2, 0xff5ad2, 1, "glow", 1, .5)
    hfinish("h_plate")
    rb(0, 3.97, 0, 2.3, .34, 1.32, .16, 1, WH_, None, "fix")
    hfinish("h_collar")
    # Schulterpolster
    rb(0, .02, 0, 1.2, .3, 1.15, .14, 1, 0xffd34a, None, "metal")
    for i in range(6):
        a = i / 6 * math.pi * 2
        cyl(math.cos(a) * .5, -.2, math.sin(a) * .5 + .0, .06, .06, .32, 0xffd34a, 4, "metal")
    hfinish("h_epaulet")
    rb(0, .05, 0, 1.3, .34, 1.2, .16, 1, 0xf0c040, None, "metal")
    cone5(0, .1, 0, .3, 1.0, 0, 0, 5, "glow", 0x6adcff)
    cone5(.35, .1, .15, .2, .7, .5, -.5, 5, "glow", 0xff7ae0)
    cone5(-.35, .1, -.1, .2, .6, -.4, .5, 5, "glow", 0x9a8aff)
    hfinish("h_crystalPad")
    # Umhang
    for i, (yy, zz, rxx) in enumerate(((3.45, -.7, .08), (2.45, -.8, .16), (1.55, -.95, .26))):
        rb(0, yy, zz, 2.3 + i * .15, 1.15, .12, .05, 1, WH_, None, "std", (rxx, 0, 0))
    hfinish("h_cape")
    for sx in (-1, 1):
        blob(sx * .95, 3.98, -.6, .2, .8, 0xffd34a, 1, "metal")
    hfinish("h_clasp")
    # ---- Arme (Schulter-Rahmen)
    rb(0, -.43, 0, .98, .98, .98, .26, 1)
    hfinish("h_sleeveS")
    rb(0, -.785, 0, .96, 1.7, .96, .26, 1)
    hfinish("h_sleeveL")
    rb(0, -1.55, 0, 1.02, .2, 1.02, .08, 1)
    hfinish("h_cuff")
    rb(0, -1.2, 0, .86, .92, .86, .22, 1)
    hfinish("h_forearm")
    for nm_, sd in (("h_handL", -1), ("h_handR", 1)):
        rb(0, -1.78, 0, .88, .58, .88, .26, 1)
        if not LOD:
            rb(-sd * .38, -1.7, .3, .22, .34, .26, .1, 1)
        hfinish(nm_)
    # Arme mit Ellbogen (Gelenk bei y = -0.86)
    rb(0, -.44, 0, .96, 1.06, .96, .27, 1)
    hfinish("h_armUpL")
    blob(0, -.86, 0, .46, 1, WH_, f(1, 1))
    rb(0, -1.22, 0, .9, .9, .9, .25, 1)
    hfinish("h_armLowL")
    blob(0, -.86, 0, .42, 1, WH_, f(1, 1))
    rb(0, -1.2, 0, .82, .92, .82, .22, 1)
    hfinish("h_armLowS")
    # Faust: Handrücken, drei Finger, Daumen
    for nm_, sd in (("h_fistL", -1), ("h_fistR", 1)):
        rb(0, -1.74, 0, .84, .5, .84, .2, 1)
        if LOD:
            rb(0, -1.95, .04, .82, .26, .8, .12, 1)
        else:
            for k in range(3):
                rb(0, -1.95, -.27 + k * .28, .84, .3, .27, .12, 1)
            rb(-sd * .32, -1.8, .4, .3, .42, .26, .11, 1, WH_, None, "std", (.25, 0, -sd * .15))
        hfinish(nm_)
    # Beine mit Knie (Gelenk bei y = -0.92)
    rb(0, -.42, 0, .98, 1.14, .98, .28, 1)
    hfinish("h_thigh")
    blob(0, -.92, 0, .475, 1, WH_, f(1, 1))
    rb(0, -1.26, 0, .92, .86, .92, .25, 1)
    hfinish("h_shin")
    # ---- Beine (Hüft-Rahmen)
    rb(0, -.76, 0, .98, 1.72, .98, .26, 1)
    hfinish("h_leg")
    rb(0, -1.74, .1, 1.04, .52, 1.22, .24, 1)
    hfinish("h_shoe")
    rb(0, -1.93, .09, 1.08, .14, 1.26, .06, 1)
    hfinish("h_sole")
    # ---- Haare (Kopf-Rahmen)
    rb(0, .98, -.7, 1.66, 1.0, .3, .13, 1)
    rb(.8, 1.1, -.25, .16, .84, .96, .07, 1)
    rb(-.8, 1.1, -.25, .16, .84, .96, .07, 1)
    hfinish("h_hairBase")
    rb(0, 1.56, 0, 1.72, .36, 1.72, .16, f(2, 1))
    rb(.05, 1.42, .76, 1.6, .2, .14, .07, 1)
    rb(-.42, 1.35, .79, .7, .3, .1, .05, 1, WH_, None, "std", (0, 0, .2))
    hfinish("h_hairShort")
    rb(0, 1.56, 0, 1.72, .3, 1.72, .16, 1)
    for i in range(7):
        a = i / 7 * math.pi * 2 + .3
        rr = .5 if i else 0
        cone5(math.sin(a) * rr, 1.62, math.cos(a) * rr - .05, .28, .7 + .15 * (i % 3), math.cos(a) * .5, -math.sin(a) * .5)
    hfinish("h_hairSpiky")
    rb(0, 1.55, 0, 1.72, .3, 1.72, .16, 1)
    for i in range(9):
        a = i / 9 * math.pi * 2
        blob(math.sin(a) * .62, 1.7, math.cos(a) * .62, .36, .85, WH_, f(1, 0))
    blob(0, 1.82, 0, .6, .6, WH_, f(1, 0))
    hfinish("h_hairCurly")
    rb(0, 1.56, 0, 1.72, .3, 1.72, .16, 1)
    rb(0, 2.05, -.1, .34, .85, 1.5, .12, 1)
    hfinish("h_hairMohawk")
    rb(0, 1.56, 0, 1.72, .32, 1.72, .16, 1)
    rb(0, 1.42, .76, 1.6, .2, .14, .07, 1)
    blob(0, 1.9, -.4, .42, 1.0, WH_, f(2, 1))
    hfinish("h_hairBun")
    rb(.84, .8, -.1, .2, 1.3, 1.0, .08, 1)
    rb(-.84, .8, -.1, .2, 1.3, 1.0, .08, 1)
    rb(0, .82, -.8, 1.84, 1.3, .22, .09, 1)
    hfinish("h_tailBob")
    rb(.86, .55, -.25, .22, 1.9, .9, .09, 1)
    rb(-.86, .55, -.25, .22, 1.9, .9, .09, 1)
    rb(0, .4, -.84, 1.9, 2.1, .24, .1, 1)
    hfinish("h_tailLong")
    rb(0, .55, -1.0, .38, 1.3, .3, .13, 1, WH_, None, "std", (.18, 0, 0))
    hfinish("h_tailPony")
    rb(0, 1.2, -.86, .44, .18, .22, .06, 1, 0xff4f8b, None, "fix")
    hfinish("h_ponyTie")
    # ---- Hüte
    dome(0, 1.25, 0, 1.0, .75, 1.0, f(14, 9), 0, "gloss", f(3, 2))
    rb(0, 1.28, .9, 1.1, .1, .6, .04, 1, WH_, None, "gloss")
    rb(0, 2.0, 0, .22, .1, 1.5, .05, 1, WH_, None, "gloss")
    rb(0, 1.7, .86, .5, .34, .22, .07, 1, 0x3a3a3a, None, "metal")
    rb(0, 1.7, 1.0, .36, .24, .06, .02, 1, 0xfff2a8, None, "glow")
    hfinish("h_helmet")
    dome(0, 1.3, 0, .95, .62, .95, f(14, 9), 0, "gloss", f(3, 2))
    rb(0, 1.35, .98, 1.3, .1, .8, .05, 1, WH_, None, "gloss")
    blob(0, 1.93, 0, .1, .8, WH_, 0, "fix")
    hfinish("h_cap")
    dome(0, 1.28, 0, .94, .95, .94, f(14, 9), 0, "gloss", f(3, 2))
    cyl(0, 1.2, 0, .98, .98, .3, WH_, f(14, 9), "gloss", deg=60)
    blob(0, 2.27, 0, .26, 1.0, WH_, f(1, 0), "fix")
    hfinish("h_beanie")
    cyl(0, 1.45, 0, 1.0, 1.0, .1, WH_, f(16, 10), "gloss", bev=0)
    cyl(0, 1.5, 0, .62, .62, 1.2, WH_, f(14, 10), "gloss", deg=60)
    cyl(0, 1.5, 0, .65, .65, .24, 0xd81a3a, f(14, 10), "fix", deg=60)
    hfinish("h_tophat")
    lathe(0, 1.46, 0, [(0, .0), (1.35, 0), (1.45, .22), (1.4, .26), (.7, .08), (.0, .06)], 0x8a5a2a, f(16, 10), "fix", 60)
    lathe(0, 1.48, 0, [(.66, 0), (.62, .55), (.4, .72), (.2, .64), (0, .62)], 0x8a5a2a, f(14, 9), "fix", 60)
    cyl(0, 1.5, 0, .68, .68, .2, 0x3a2414, f(14, 9), "fix", deg=60)
    hfinish("h_cowboy")
    cyl(0, 1.5, 0, .8, .8, .42, 0xffd34a, f(10, 8), "metal", deg=50)
    for i in range(8):
        a = i / 8 * math.pi * 2
        cyl(math.sin(a) * .74, 1.88, math.cos(a) * .74, .17, .02, .5, 0xffd34a, 4, "metal", deg=30)
        blob(math.sin(a) * .8, 1.66, math.cos(a) * .8, .1, 1, 0xff2a5a if i % 2 else 0x3ac8ff, 0, "glow")
    hfinish("h_crown")
    # Bart: nur Wangen und Kinn, der Mund bleibt frei
    rb(0, .08, .7, 1.3, .3, .32, .12, 1)
    rb(.58, .42, .66, .3, .62, .34, .1, 1)
    rb(-.58, .42, .66, .3, .62, .34, .1, 1)
    rb(.72, .25, .2, .16, .5, .9, .07, 1)
    rb(-.72, .25, .2, .16, .5, .9, .07, 1)
    hfinish("h_beard")


def m_human():
    global LOD
    for LOD in (0, 1):
        human_parts()
    LOD = 0


# ---------------------------------------------------------------- Laufband-Tunnel
def tunnel_parts():
    """Mini-Berg mit Minen-Eingang. Ursprung: Bodenmitte der Öffnung, Öffnung nach +x, Tiefe nach -x (15)."""
    a, b, hi, moss, dark = lin(0x8d8a98), lin(0x5a5668), lin(0xc4bfd0), lin(0x4f8a2c), lin(0x07060c)
    wood = lin(0x7a4a26)

    def rock(p, n):
        # Innenraum der Öffnung fast schwarz
        if p.x < 0.5 and abs(p.z) < 5.7 and p.y < 11.4:
            return dark * (.6 + .4 * smooth(-14, 0, p.x))
        c = mix(b, a, nz(p, .35, 3) * .8 + max(0, n.y) * .35)
        c = mix(c, hi, smooth(.6, .85, nz((p.x, p.y * 2, p.z), .8, 7)) * .35)
        return mix(c, moss, smooth(.55, .9, n.y + (nz(p, .5, 2) - .5) * .5) * .85)

    def wob(seed):
        return lambda q: Vector((q.x, q.y, q.z)) + Vector((noise.noise(q * .35 + Vector((seed, 0, 0))), noise.noise(q * .35 + Vector((0, seed, 0))), noise.noise(q * .35 + Vector((0, 0, seed))))) * 1.5

    def chunk(cx, cy, cz, sx, sy, sz, seed, tone):
        rb(cx, cy, cz, sx, sy, sz, min(sx, sy, sz) * .36, 1 if LOD else 2, lambda p, n: rock(p, n) * tone, wob(seed))
    # Felsbrocken: unten breit, oben schmal, links und rechts der Öffnung
    for sd, sg in enumerate((-1, 1)):
        k = sd * 20
        chunk(-7, 3.6, sg * 8.2, 15.5, 7.4, 6.6, 1 + k, 1.0 - .08 * sd)
        chunk(-4, 9.4, sg * 8.6, 10.5, 6.2, 5.6, 2 + k, .9 + .1 * sd)
        chunk(-10.5, 10.5, sg * 7.8, 9.5, 8.5, 6.0, 3 + k, 1.05)
        chunk(-1.8, 5.2, sg * 10.0, 6.4, 8.6, 3.8, 4 + k, .8 + .12 * sd)
        chunk(-8.5, 15.2, sg * 6.0, 9.0, 5.0, 7.5, 5 + k, .95)
    chunk(-7.5, 13.6, 0, 14.5, 4.6, 12.5, 11, 1.0)
    chunk(-6, 16.2, 0, 10.5, 4.0, 10.5, 12, .88)
    chunk(-13, 14.2, 0, 7.5, 5.0, 11, 13, 1.08)
    rb(-15.5, 7.8, 0, 1.4, 15.6, 22, .6, 1, rock)
    # Bogen-Ecken über der Öffnung
    for sz in (-1, 1):
        rb(-7.5, 10.3, sz * 4.4, 15.2, 2.6, 2.4, .9, 1, rock, None, "std", (sz * .6, 0, 0))
    # Boden innen
    rb(-7.5, .1, 0, 15, .24, 10.8, .08, 1, lambda p, n: dark * .8)
    # Graskappe: gewölbt, mit hängenden Rändern
    gr = lambda p, n: mix(moss, lin(0x86bf44), nz(p, .6, 1))
    ico(1, 2 if not LOD else 1, M(-6.5, 17.2, 0, 0, 0, 0, 8.6, 1.5, 8.2), gr, "std", 180)
    for i in range(0 if LOD else 12):
        ang = i / 12 * 2 * math.pi
        blob(-6.5 + math.cos(ang) * 8.4, 16.4 - .3 * (i % 3), math.sin(ang) * 8.0, .9, 1.2, gr, 1)
    # Efeu an den Felsen
    if not LOD:
        for i in range(14):
            sg = 1 if i % 2 else -1
            blob(-3 - (i // 2) * 1.6, 9.5 - (i % 5) * 1.3, sg * (10.9 - .15 * (i % 3)), .55, .8, lambda p, n: mix(lin(0x2f6a22), lin(0x5aa030), nz(p, 2, 3)), 1, "std", 1, .5)
    if not LOD:
        for i in range(12):
            ang = i * 2.4
            blob(-3 - 6 * (i % 4) * .8 + math.cos(ang) * 2, 18.6 + .1 * (i % 3), math.sin(ang) * 6, .22, 1, [0xff5a7a, 0xffd23a, 0xffffff, 0xb784ff][i % 4], 0)
    # Holzrahmen
    wc = lambda p, n: wood * (.8 + .35 * nz((p.x * 2, p.y * .5, p.z * 2), 1.5, 4))
    for sz in (-1, 1):
        rb(.3, 5.7, sz * 5.7, 1.3, 11.4, 1.3, .25, 1, wc)
        rb(.5, .35, sz * 5.7, 1.9, .7, 1.9, .3, 1, lambda p, n: lin(0x8d8a98))
    rb(.3, 11.25, 0, 1.4, 1.2, 13.6, .3, 1, wc)
    rb(.15, 10.3, 0, .6, .5, 11.4, .15, 1, wc)
    for sz in (-1, 1):
        rb(.3, 9.9, sz * 4.2, .5, .5, 3.2, .15, 1, wc, None, "std", (0, 0, sz * .7))
    # Brett für die Schrift (leer)
    rb(.45, 13.2, 0, .9, 2.8, 12, .15, 1, lambda p, n: lin(0x9a6a3c) * (.85 + .25 * nz((p.x, p.y * 3, p.z * .4), 1.2, 2)))
    rb(.55, 13.2, 0, .5, 3.1, 12.6, .15, 1, wc)
    # Goldbeschläge
    for sz in (-1, 1):
        rb(.98, 11.25, sz * 5.7, .22, 1.7, 1.5, .08, 1, 0xffc21a, None, "metal")
        rb(.98, 1.2, sz * 5.7, .22, 1.2, 1.5, .08, 1, 0xffc21a, None, "metal")
        for yy in (() if LOD else (12.1, 14.3)):
            blob(1.0, yy, sz * 5.7, .25, 1, 0xffd34a, 0, "metal", .5, 1)
    # Laternen
    for sz in (-1, 1):
        cyl(1.1, 10.1, sz * 3.2, .06, .06, .8, 0x3c3648, 4, "metal")
        lantern(1.1, 9.0, sz * 3.2)
    # Kristalle
    cols = [0xff5ad2, 0x5ae6ff, 0xb46bff, 0x7dff9b, 0xff8a3a]
    for i, (z, h, tz) in enumerate(((7.6, 3.4, .5), (9.2, 2.4, .8), (10.2, 4.0, -.3), (-7.8, 2.8, -.4), (-9.4, 3.8, -.7), (-10.4, 2.2, .3))):
        if LOD and i % 2:
            continue
        cone5(1.2, 0, z, .75, h, tz, 0, 5, "glow", cols[i % 5])
        cone5(2.0, 0, z * .96, .5, h * .6, tz * 1.5, .3, 5, "glow", cols[(i + 2) % 5])


def m_beltTunnel():
    global LOD
    for LOD in (0, 1):
        tunnel_parts()
        finish("beltTunnel" + ("_l" if LOD else ""), 3.0, .7, True, .3)
    LOD = 0


# ---------------------------------------------------------------- Sparvarianten (_l) für niedrige Stufen / Ferne
def m_lowveg():
    tree("oak_l", OAK, (0x1b431a, 0x35802a, 0x93d04c), 1.3, 330, False)
    tree("oak2_l", OAK2, (0x25481a, 0x4b8a2a, 0xb2dc54), 4.2, 330, False)
    tree("blossom_l", OAK, (0x84305f, 0xe064a4, 0xffd0e6), 7.7, 330, False)
    pine("pine_l", [(4.5, 4.4, 1.7), (3.9, 4.2, 4.0), (3.2, 3.9, 6.3), (2.4, 3.5, 8.5), (1.55, 3.2, 10.6)], 8)
    crown([(0, 1.1, 0, 1.5, .85), (1.25, .8, .3, 1.1, .85), (-1.1, .85, -.2, 1.15, .85), (.2, .8, 1.1, 1.0, .85), (-.3, .8, -1.1, .95, .85)], .3, 110, 0x1c4519, 0x45872c, 0xa6d856, .2, 1.5, 3, .3, .6, 0, 2.6)
    finish("bush_l", 1.6, .8)
    rock("rock_l", 3, 44)
    rock("rock2_l", 11, 44, 1.05)
    st = lin(0x3f8a2a)
    yel = lin(0xffc21a)
    for i, (x, z, h) in enumerate(((0, 0, .9), (.5, .3, .65))):
        cyl(x, 0, z, .05, .04, h, lambda p, n: st, 3)
        bm = bmesh.new()
        top = bm.verts.new((0, .1, 0))
        ring = [bm.verts.new((math.cos(k / 6 * 6.2832) * (.36 if k % 2 == 0 else .2), 0, math.sin(k / 6 * 6.2832) * (.36 if k % 2 == 0 else .2))) for k in range(6)]
        for k in range(6):
            bm.faces.new((top, ring[k], ring[(k + 1) % 6]))
        bmesh.ops.transform(bm, matrix=M(x, h, z, .2 * i, i, .2 * i), verts=bm.verts[:])
        add(bm, lambda p, n, x=x, z=z: mix(yel, np.array([1., 1., 1.]), smooth(.03, .13, math.hypot(p.x - x, p.z - z))), "std", 80, .3)
    finish("flower_l", .6, .5)


# ---------------------------------------------------------------- Requisiten
def m_headframe():
    """Förderturm: Holzgerüst mit großem Seilrad, Hütte am Fuß"""
    wc = wood_col(0x7a4a26, 3)
    gc = lambda p, n: lin(0x5a5f6e)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 4.2 - .4, 0, sz * 3 - .4, sx * 4.2 + .4, 15, sz * 3 + .4, wc, .1, rot=None)
    # Schrägstreben
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 2.6 - .3, 7, sz * 3 - .3, sx * 2.6 + .3, 22, sz * 3 + .3, wc, .08, rot=(0, 0, -sx * .22))
    for y in (3.5, 8, 12.5):
        cube(-4.6, y, -3.4, 4.6, y + .5, -2.6, wc, .06)
        cube(-4.6, y, 2.6, 4.6, y + .5, 3.4, wc, .06)
        cube(-4.6, y, -3.4, -3.8, y + .5, 3.4, wc, .06)
        cube(3.8, y, -3.4, 4.6, y + .5, 3.4, wc, .06)
    # Seilrad
    cyl(0, 21.5, 0, 4.6, 4.6, .8, 0x4a4f5e, 18, "metal", rot=(0, 0, math.pi / 2) if False else (math.pi / 2, 0, 0), bev=.1)
    cyl(0, 21.5, 0, 1.0, 1.0, 1.6, 0xffc21a, 10, "metal", rot=(math.pi / 2, 0, 0))
    for i in range(8):
        a = i / 8 * math.pi * 2
        cube(-.2, 17.5, -.2, .2, 25.5, .2, 0x4a4f5e, 0, "metal", rot=(0, 0, a))
    for i in range(1):
        cube(-.5, 21, -.3, .5, 21.9, .3, 0x4a4f5e, 0, "metal")
    # Seil
    cyl(0, 0, 0, .12, .12, 17.5, 0x2a2a30, 5)
    # Hütte
    cube(-5.5, 0, -6, 5.5, 4.5, -3, wood_col(0xb98246, 2), .08)
    cube(-6, 4.4, -6.4, 6, 5.4, -2.6, 0xb03c30, .1)
    finish("headframe", 3.5, .75)


def m_archway():
    """Holzbogen mit leerem Schild und Laternen, Pfosten bei z=+-5.2"""
    wc = wood_col(0x7a4a26, 5)
    for sz in (-1, 1):
        cube(-.7, 0, sz * 5.2 - .7, .7, 10, sz * 5.2 + .7, wc, .12)
        cube(-1.1, 0, sz * 5.2 - 1.1, 1.1, .8, sz * 5.2 + 1.1, 0x8d8a92, .15)
        cube(-.75, 9, sz * 5.2 - .75, .75, 10.2, sz * 5.2 + .75, 0xffc21a, .1, "metal")
        cube(-.4, 7.2, sz * 3.9 - 1.2, .4, 8, sz * 3.9 + 1.2, wc, .08, rot=(sz * .7, 0, 0))
    cube(-.8, 9.6, -6.4, .8, 10.8, 6.4, wc, .15)
    cube(-.4, 10.8, -5.2, .4, 13.2, 5.2, wood_col(0x9a6a3c, 8), .12)
    for sz in (-1, 1):
        cyl(.9, 8.4, sz * 2.4, .05, .05, 1.2, 0x3c3648, 4, "metal")
        lantern(.9, 7.5, sz * 2.4)
    finish("archway", 3.0, .75)


def m_signpost():
    """Wegweiser mit drei Pfeilbrettern: Mine (-z), Manager (+z), Arena (-135/+162), Beschriftung in scenery3d"""
    wc = wood_col(0x7a4a26, 2)
    cyl(0, 0, 0, .45, .4, 8.6, wc, 7, deg=60)
    ico(.55, 1, M(0, 8.7, 0), 0xffc21a, "metal")
    for i, (y, a) in enumerate(((7.2, math.pi / 2), (5.6, -math.pi / 2), (4.0, -2.27))):
        bm = bmesh.new()
        pts = [(-.9, -.55), (4.4, -.55), (5.8, 0), (4.4, .55), (-.9, .55)]
        A = [bm.verts.new((x, y_, .22)) for x, y_ in pts]
        B = [bm.verts.new((x, y_, -.22)) for x, y_ in pts]
        bm.faces.new(A)
        bm.faces.new(B[::-1])
        for k in range(5):
            bm.faces.new((A[k], A[(k + 1) % 5], B[(k + 1) % 5], B[k]))
        bmesh.ops.transform(bm, matrix=M(0, y, 0, 0, a, 0), verts=bm.verts[:])
        add(bm, wood_col([0xb98246, 0xa8703c, 0xc08a4c][i], i), "std", 30)
    finish("signpost", 2.0, .75)


def m_orePile():
    """Erzhaufen mit Loren-Wagen"""
    rnd = random.Random(7)
    rk = lambda p, n: mix(lin(0x57535e), lin(0x8d8a92), nz(p, 1.5, 3))
    ico(1, 2, M(0, .6, 0, 0, 0, 0, 3.4, 1.7, 3.0), rk, "std", 40)
    for i in range(18):
        a = rnd.uniform(0, 6.28)
        r = rnd.uniform(.5, 2.8)
        c = [0xffc21a, 0xff5ad2, 0x5ae6ff, 0xffffff][i % 4]
        ico(rnd.uniform(.4, .65), 0, M(math.cos(a) * r * .8, 2.0 * (1 - r / 3.3) + 1.25, math.sin(a) * r * .7), c, "metal" if i % 4 == 0 else "glow", 30)
    # Lore
    ox, oz = 6.5, 0
    cube(ox - 1.9, .9, oz - 1.4, ox + 1.9, 2.6, oz + 1.4, 0x5a5f6e, .15, "metal")
    cube(ox - 1.7, 2.4, oz - 1.2, ox + 1.7, 2.9, oz + 1.2, 0x7a4a26, .08)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(ox + sx * 1.2, .45, oz + sz * 1.55, .5, .5, .25, 0x2a2a30, 10, "metal", rot=(math.pi / 2, 0, 0))
    ico(1, 1, M(ox, 2.9, oz, 0, 0, 0, 1.6, .7, 1.1), rk, "std", 40)
    for i in range(5):
        ico(.3, 0, M(ox - 1 + i * .5, 3.3, oz + (i % 2) * .4 - .2), [0xffc21a, 0x5ae6ff, 0xff5ad2][i % 3], "glow")
    finish("orePile", 3.0, .7)


def m_windmill():
    """Windmühle für die Ferne"""
    st = lambda p, n: mix(lin(0xe8dcc0), lin(0xcdbf9c), nz(p, .8, 2))
    lathe(0, 0, 0, [(0, 0), (6.2, 0), (6.0, 1.2), (4.6, 18), (3.9, 19), (0, 19)], st, 14, deg=50)
    lathe(0, 18.5, 0, [(5.3, 0), (4.9, .5), (2.4, 4.4), (.3, 6.6), (0, 6.8)], 0xb03c30, 14, "std", 50)
    cube(-1.1, 0, 5.6, 1.1, 3.6, 6.4, wood_col(0x7a4a26, 1), .1)
    for y in (6, 11):
        for sx in (-1, 1):
            cube(sx * 3 - .6, y, 4.6, sx * 3 + .6, y + 1.8, 5.1, wood_col(0x7a4a26, 1), .08)
    cyl(0, 17.2, 5.0, 1.0, 1.0, 1.6, 0x4a3a2a, 8, rot=(math.pi / 2, 0, 0))
    for i in range(4):
        a = i * math.pi / 2 + .4
        cube(-.35, 1.2, 5.7, .35, 15.5, 6.1, wood_col(0x6a4020, 4), .05, rot=(0, 0, a - 0)) if False else None
        # Flügel um die Nabe bei (0,17.2,6.2)
        m = M(0, 17.2, 6.4, 0, 0, a)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.transform(bm, matrix=m @ Matrix.Translation((0, 6.8, 0)) @ Matrix.Diagonal((.5, 13.6, .22, 1)), verts=bm.verts[:])
        add(bm, wood_col(0x6a4020, 4), "std", 20)
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1)
        bmesh.ops.transform(bm2, matrix=m @ Matrix.Translation((1.3, 9.0, .1)) @ Matrix.Diagonal((2.4, 8.4, .12, 1)), verts=bm2.verts[:])
        add(bm2, 0xf4ecd8, "std", 20)
    ico(.9, 1, M(0, 17.2, 6.6), 0xffc21a, "metal")
    finish("windmill", 4.0, .7)


# ---------------------------------------------------------------- Brainrot-Teile
def m_brparts():
    """Auge (Radius .5, blickt nach +z) mit Pupille, Glanzpunkt und Lidrand; weicher Turnschuh (Zehen +z)"""
    global LOD
    for LOD in (0, 1):
        sub = 1 if not LOD else 0
        ico(.5, sub, M(0, 0, 0), lambda p, n: np.array([.98, .98, 1.0]) * (.8 + .2 * max(0, n.z)), "fix", 180)
        ico(.26, 1 if not LOD else 0, M(0, -.03, .4, 0, 0, 0, 1, 1.1, .5), 0x101018, "fix", 180)
        if not LOD:
            ico(.09, 0, M(-.1, .13, .47, 0, 0, 0, 1, 1, .5), 0xffffff, "glow", 180)
            # Lidrand: oberer Halbring
            bm = bmesh.new()
            n_ = 10
            A = [bm.verts.new((math.cos(t) * .53, math.sin(t) * .53, .0)) for t in np.linspace(.15, math.pi - .15, n_)]
            B = [bm.verts.new((math.cos(t) * .53, math.sin(t) * .53 - .0, .2)) for t in np.linspace(.15, math.pi - .15, n_)]
            C = [bm.verts.new((math.cos(t) * .42, math.sin(t) * .42, .33)) for t in np.linspace(.15, math.pi - .15, n_)]
            for i in range(n_ - 1):
                bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
                bm.faces.new((B[i], B[i + 1], C[i + 1], C[i]))
            add(bm, 0x2a2430, "fix", 60)
        finish("br_eye" + ("_l" if LOD else ""), .5, .3, False, .7)
        rb(0, .28, .12, 1.0, .58, 1.3, .26, 1 if not LOD else 0)
        finish("br_shoe" + ("_l" if LOD else ""), .8, .5, False, .5)
        rb(0, .06, .12, 1.06, .14, 1.36, .06, 0, 0xffffff, None, "fix")
        finish("br_sole" + ("_l" if LOD else ""), .8, .3, False, .7)
    LOD = 0


# ---------------------------------------------------------------- Mine
# Zellen-Koordinaten: x -21..21 (Welt -4..38), y 0 = Boden der Ebene, z 0 = Rückwand, 12 = vorne.
# Fels, Erz und Haufen sind neutral grau und werden im Spiel je Ebene eingefärbt.
LAMPS = [(-9, 8.6, 8.2), (11, 8.6, 8.2)]


def rock_strip(P, nu, seed, amp, tone, lo=-.1):
    """Felsfläche aus Punktgitter P[j][i] = (Punkt, Normale, Stärke); kantig, mit eingebackenem Lampenlicht"""
    bm = bmesh.new()
    rows = []
    for row in P:
        r = []
        for q, n, k in row:
            q, n = Vector(q), Vector(n)
            s = q + Vector((seed * 7.3, 0, seed * 3.1))
            d = noise.noise(s * .16) * .9 + noise.noise(s * .42) * .55
            v = noise.voronoi(s * .33)[0]
            d += (v[1] - v[0]) * .55
            r.append(bm.verts.new(q + n * (max(lo, d) * amp * k)))
        rows.append(r)
    rnd = random.Random(seed)
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            if rnd.random() < .5:
                bm.faces.new((a[i], a[i + 1], b[i + 1]))
                bm.faces.new((a[i], b[i + 1], b[i]))
            else:
                bm.faces.new((a[i], a[i + 1], b[i]))
                bm.faces.new((a[i + 1], b[i + 1], b[i]))
    n0 = Vector(P[len(P) // 2][len(P[0]) // 2][1])
    # Ausrichtung selbst festlegen: offene Fläche, Automatik rät sonst falsch
    bm.normal_update()
    if sum(f.normal.dot(n0) for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    parts.append(dict(bm=bm, color=tone, mat="std", deg=20, ao=1.0, nfn=None))


def lamp_light(p, n):
    e = 0.0
    for l in LAMPS:
        d = Vector(l) - p
        L = d.length
        e += max(0.0, .35 + .65 * n.dot(d / max(L, .01))) * 1 / (1 + (L / 4.2) ** 2)
    return e


def rock_tone(seed, lit=True, base=.40):
    warm = np.array([1.0, .72, .42])

    def f(p, n):
        v = base * (.62 + .55 * nz(p, .55, seed) + .18 * max(0, n.y))
        band = math.sin(p.y * 1.5 + nz(p, .22, seed + 3) * 7)
        v *= 1 + .16 * smooth(.55, .8, band) - .14 * smooth(.6, .9, -band)
        c = np.array([v, v, v])
        if lit:
            c = c + warm * v * lamp_light(p, n) * 1.15
        return np.minimum(c, 1)
    return f


def grid(us, vs, fn):
    return [[fn(u, v) for u in us] for v in vs]


def m_mineShell():
    """Unterseite + Vorderkante der Ebene, Boden, Rückwand und Stück hinter dem Aufzug"""
    us = np.linspace(-21, 21, 34)
    # Decke der Ebene darunter + Kante
    prof = [((-2.0, z), (0, -1, 0), 1 if 0 < z < 11 else .35) for z in (0, 2, 4, 6, 8, 10)] + [((-1.9, 11.6), (0, -.7, .7), .4), ((-1.0, 12.0), (0, 0, 1), .35), ((-.05, 11.95), (0, .3, .9), .1)]
    rock_strip([[((u, y, z), n, k) for u in us] for (y, z), n, k in prof], 34, 3, .75, rock_tone(3, False, .30))
    # Boden + Wand
    prof = [((.03, 6.2), (0, 1, 0), 0), ((.03, 4.4), (0, 1, 0), .12), ((.05, 2.6), (0, 1, .1), .12), ((.25, 1.2), (0, .7, .7), .5), ((1.4, .35), (0, .2, 1), .9)]
    prof += [((y, .3), (0, 0, 1), 1) for y in (2.7, 4, 5.3, 6.6, 7.9, 9.2, 10.4)] + [((11.4, .5), (0, -.3, 1), .8), ((12.05, .9), (0, -.5, 1), .5)]
    rock_strip([[((u, y, z), n, k) for u in us] for (y, z), n, k in prof], 34, 5, 1.15, rock_tone(5))
    # hinter dem Aufzug
    rock_strip([[((u, y, .2), (0, 0, 1), .7 if y > -2 else .2) for u in np.linspace(-27, -21, 6)] for y in np.linspace(-2, 12, 10)], 6, 9, .8, rock_tone(9, False, .32))
    for i, (x, z, r) in enumerate(((-6.5, 1.5, .8), (-5.2, 1.2, .5), (3.4, 1.4, .9), (13.2, 1.3, .7), (14.6, 1.6, .45), (-17.6, 1.3, .8))):
        chunk(x, r * .3, z, r, r * .75, r * .8, i + 2, 60, rock_tone(i + 20))
    finish("mineShell", 3.5, .7, False, .22)


def m_mineSide():
    """Seitenwand der Grube: z -13..13, y -2..12, blickt nach +x"""
    P = [[((.12, y, z), (1, 0, 0), (.3 if abs(z) > 12.9 or y < -1.9 or y > 11.9 else 1)) for z in np.linspace(-13, 13, 17)] for y in np.linspace(-2, 12, 10)]
    rock_strip(P, 17, 14, .85, rock_tone(14, False, .36), .12)
    finish("mineSide", 3.0, .7, False, .3)


def m_mineTimber():
    """Bohlenboden, Türstöcke, Streben, Schienen und Laternen einer Ebene"""
    rnd = random.Random(4)
    x = -21.0
    while x < 20.99:
        w = min(rnd.uniform(1.15, 1.75), 21 - x)
        t = .2 - rnd.uniform(0, .05)
        base = wood_col([0xa8703c, 0x9a6434, 0xb57c46][rnd.randrange(3)], rnd.uniform(0, 50))
        lit = (lambda p, n, b=base: np.minimum(b(p, n) * (1 + 1.1 * lamp_light(p, n) * np.array([1, .8, .55])), 1))
        cube(x + .03, .0, 5.7 + rnd.uniform(-.2, .15), x + w - .03, t, 12.0 + rnd.uniform(-.1, .22), lit, 0)
        x += w
    wc = wood_col(0x8a5a2e, 3)
    wl = lambda p, n: np.minimum(wc(p, n) * (1 + 1.0 * lamp_light(p, n) * np.array([1, .8, .55])), 1)
    for i, x in enumerate((-20, 1, 20)):
        cube(x - .5, .1, 10.5, x + .5, 11.2, 11.5, wl, .1)
        cube(x - .45, .0, 1.3, x + .45, 11.2, 2.2, wl, .1)
        cube(x - .55, 10.95, .9, x + .55, 11.95, 12.0, wl, .1)
        cube(x - .7, .15, 10.3, x + .7, .75, 11.7, 0x55505f, .08, "metal")
        cube(x - .62, 10.2, 10.38, x + .62, 10.75, 11.62, 0x55505f, .06, "metal")
        for sx in (-1, 1):
            ico(.13, 0, M(x + sx * .34, 10.47, 11.66), 0xe0b040, "metal")
    cube(-21, 11.0, 10.62, 21, 11.9, 11.38, wl, .08)
    for x, sg in ((-20, 1), (1, -1), (1, 1), (20, -1)):
        cube(x + sg * 1.7 - .28, 7.7, 10.75, x + sg * 1.7 + .28, 11.7, 11.25, wl, .06, rot=(0, 0, -sg * .78))
    # Laternen an Ketten
    for lx, ly, lz in LAMPS:
        cyl(lx, ly + 1.2, lz, .05, .05, 2.4, 0x2a2a30, 4, "metal")
        cyl(lx, ly - .75, lz, .52, .6, .16, 0x3a3440, 8, "metal")
        cyl(lx, ly - .6, lz, .4, .46, .95, 0xffd070, 8, "glow")
        cyl(lx, ly + .35, lz, .74, .14, .5, 0x3a3440, 8, "metal")
        for a in range(4):
            c, s_ = math.cos(a * math.pi / 2 + .4) * .52, math.sin(a * math.pi / 2 + .4) * .52
            cyl(lx + c, ly - .6, lz + s_, .045, .045, .95, 0x3a3440, 4, "metal")
        cube(lx - .3, 10.95, 1.0, lx + .3, 11.6, 11.0, wl, .05)
    # Schienen
    for i in range(18):
        x = -12.6 + i * 1.85
        cube(x - .38, .02, 1.75, x + .38, .24, 4.75, wood_col(0x6e4522, i), 0, rot=(0, rnd.uniform(-.06, .06), 0))
    for z in (2.35, 4.05):
        cube(-13.4, .24, z - .09, 20.4, .5, z + .09, 0xaab0c0, 0, "metal")
        cube(-13.4, .2, z - .2, 20.4, .28, z + .2, 0x6a6e80, 0, "metal")
    # Prellbock
    cube(20.0, .1, 1.9, 20.5, 1.5, 4.5, wood_col(0xb03c30, 2), .06)
    finish("mineTimber", 3.0, .62, False, .3)


def m_mineCart():
    """Lore, Räder auf y=0, Fahrtrichtung x, Spur 1.7"""
    def tub(w0, d0, w1, d1, y0, y1, c, mat):
        bm = bmesh.new()
        A = [bm.verts.new((sx * w0, y0, sz * d0)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        B = [bm.verts.new((sx * w1, y1, sz * d1)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        C = [bm.verts.new((sx * (w1 - .16), y1, sz * (d1 - .16))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        D = [bm.verts.new((sx * (w0 - .1), y0 + .3, sz * (d0 - .1))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        bm.faces.new(A)
        bm.faces.new(D)
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((A[i], A[j], B[j], B[i]))
            bm.faces.new((B[i], B[j], C[j], C[i]))
            bm.faces.new((C[i], C[j], D[j], D[i]))
        add(bm, c, mat, 20)
    ms = lambda p, n: mix(lin(0x5d6678), lin(0x8a5a40), smooth(.55, .8, nz(p, 1.6, 4)) * .6)
    tub(1.35, .85, 1.95, 1.35, .75, 2.55, ms, "metal")
    for sz in (-1, 1):
        cube(-2.05, 2.42, sz * 1.32 - .12, 2.05, 2.68, sz * 1.32 + .12, 0x3c4252, .04, "metal")
        for x in (-1.1, 0, 1.1):
            cube(x - .1, .85, sz * 1.12 - .1, x + .1, 2.5, sz * 1.12 + .1, 0x3c4252, 0, "metal", rot=(sz * .27, 0, 0))
    for sx in (-1, 1):
        cube(sx * 1.92 - .12, 2.42, -1.4, sx * 1.92 + .12, 2.68, 1.4, 0x3c4252, .04, "metal")
        cube(sx * 1.7 - .3, .62, -.25, sx * 1.7 + .3, .9, .25, 0x2a2a30, .04, "metal")
    cube(-1.5, .5, -.8, 1.5, .78, .8, wood_col(0x6e4522, 1), .04)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(sx * .95, .42, sz * .85 - .1, .44, .44, .2, 0x2f3340, 12, "metal", rot=(math.pi / 2, 0, 0))
            cyl(sx * .95, .42, sz * 1.0 - .1, .16, .16, .24, 0xe0b040, 6, "metal", rot=(math.pi / 2, 0, 0))
    finish("mineCart", 2.0, .6, True, .3)


def lump(x, y, z, r, seed, sy=.85, tris=24, v=.8, mat="std"):
    chunk(x, y, z, r, r * sy, r, seed, tris, lambda p, n: np.array([1, 1, 1]) * v * (.72 + .4 * nz(p, 1.3, seed)), 9)
    parts[-1]["mat"] = mat
    parts[-1]["deg"] = 5


def m_mineHeap():
    """Erzhaufen in Einheitsgröße: x/z -.5..5, y -.5..5 (wird gestreckt)"""
    rnd = random.Random(12)
    cyl(0, -.5, 0, .5 * 1.38, .30, .62, lambda p, n: np.array([.42, .42, .42]), 4, rot=(0, math.pi / 4, 0), deg=5)
    for i in range(17):
        a, r = i * 2.4, math.sqrt((i + .5) / 17) * .42
        lump(math.cos(a) * r, .16 - r * .7 + rnd.uniform(-.03, .05), math.sin(a) * r, rnd.uniform(.105, .15), i, .9, 20, rnd.uniform(.6, 1.0))
    finish("mineHeap", .5, .6, False, .3)


def m_mineOre():
    """Erzbrocken im Fels (Rückseite z=0)"""
    rnd = random.Random(2)
    for i in range(7):
        a, r = i * 2.4, math.sqrt(i / 7) * .85
        lump(math.cos(a) * r, math.sin(a) * r * .8, .08 - r * .15, .52 - r * .22 + rnd.uniform(0, .1), i + 3, 1, 34, rnd.uniform(.7, 1))
    finish("mineOre", 1.0, .55, False, .35)


def m_mineGem():
    """Edelstein-Druse im Fels (Rückseite z=0, wächst nach +z)"""
    rnd = random.Random(8)
    for i in range(9):
        a, r = i * 2.4, math.sqrt(i / 9) * .7
        h, w = 1.75 - r * 1.1 + rnd.uniform(-.2, .2), .3 - r * .12
        bm = bmesh.new()
        prof = [(w * .8, -.3), (w, h * .68), (0, h)]
        R1 = [bm.verts.new((math.cos(k * math.pi / 3) * prof[0][0], math.sin(k * math.pi / 3) * prof[0][0], prof[0][1])) for k in range(6)]
        R2 = [bm.verts.new((math.cos(k * math.pi / 3) * prof[1][0], math.sin(k * math.pi / 3) * prof[1][0], prof[1][1])) for k in range(6)]
        T = bm.verts.new((0, 0, h))
        for k in range(6):
            j = (k + 1) % 6
            bm.faces.new((R1[k], R1[j], R2[j], R2[k]))
            bm.faces.new((R2[k], R2[j], T))
        bmesh.ops.transform(bm, matrix=M(math.cos(a) * r, math.sin(a) * r, 0, -math.sin(a) * r * .95, math.cos(a) * r * .95, a), verts=bm.verts[:])
        add(bm, lambda p, n, h=h: np.array([1, 1, 1]) * (.42 + .58 * smooth(-.1, h, p.z)), "std", 5)
    finish("mineGem", 1.0, .35, False, .5)


def m_mineCrate():
    """offene Kiste 4 x 3 x 4, Boden y=0"""
    rnd = random.Random(3)
    cube(-1.9, 0, -1.9, 1.9, .25, 1.9, wood_col(0x7d5228, 2), 0)
    for k in range(3):
        y0, y1 = .06 + k * .96, .06 + k * .96 + .9
        for i, (x0, z0, x1, z1) in enumerate(((-1.85, 1.65, 1.85, 1.87), (-1.85, -1.87, 1.85, -1.65), (1.65, -1.85, 1.87, 1.85), (-1.87, -1.85, -1.65, 1.85))):
            cube(x0, y0, z0, x1, y1, z1, wood_col([0xb98246, 0xc48c4e, 0xa8743c][(k + i) % 3], k * 5 + i), .03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 1.8 - .22, 0, sz * 1.8 - .22, sx * 1.8 + .22, 3, sz * 1.8 + .22, wood_col(0x7d5228, sx + sz * 3), .05)
            for y in (.35, 2.4):
                cube(sx * 1.8 - .26, y, sz * 1.8 - .26, sx * 1.8 + .26, y + .28, sz * 1.8 + .26, 0x55505f, .03, "metal")
    finish("mineCrate", 2.5, .65, True, .3)


def m_mineProps():
    """Fässer, Kiste, Schaufel"""
    barrel(-1.1, 0, 1.25)
    barrel(.7, -.5, 1.0)
    crate(-.2, 1.5, 1.3, .3)
    cyl(1.5, .1, .4, .07, .07, 3.4, wood_col(0xb98246, 1), 5, rot=(0, 0, .28))
    cube(.98 + .42, -.05, .1, 1.62 + .42, .8, .3, 0x8a90a0, .05, "metal")
    finish("mineProps", 2.0, .6, True, .3)


def m_mineProps2():
    """Säcke, TNT-Kiste, Spitzhacke"""
    for i, (x, y, z, r) in enumerate(((-1.0, .5, 0, .85), (.5, .45, -.2, .8), (-.2, 1.2, -.1, .72))):
        sack = lambda p, n, i=i: lin([0xc9a878, 0xbf9c6c, 0xd4b484][i]) * (.8 + .3 * nz(p, 2, i))
        ico(r, 2, M(x, y, z, 0, i, 0, 1.05, .72, .85), sack, "std", 180)
        cyl(x, y + r * .6, z, .16, .24, .3, sack, 7)
    cube(-.8, 0, 1.0, .9, 1.1, 2.2, 0xc8302a, .05)
    for y in (.12, .78):
        cube(-.86, y, .95, .96, y + .2, 2.25, 0x7d5228, .02)
    for i in range(3):
        cyl(-.5 + i * .52, 1.05, 1.6, .2, .2, .55, 0xe8443a, 8)
        cyl(-.5 + i * .52, 1.55, 1.6, .03, .03, .35, 0xf4e0b0, 4, rot=(.3, 0, .2))
    cyl(1.5, .1, .2, .08, .08, 3.2, wood_col(0xb98246, 1), 5, rot=(0, 0, .22))
    cube(.0, 2.95, .1, 1.7, 3.2, .32, 0x8a90a0, .05, "metal", rot=(0, 0, .22))
    finish("mineProps2", 2.0, .6, True, .3)


def m_elevSeg():
    """Aufzugsgerüst, 14 hoch, Pfosten +-3, offen nach vorn (+z) und rechts (+x)"""
    st = lambda p, n: mix(lin(0x39465e), lin(0x5b6a86), nz(p, .8, 2)) * (1 - .25 * smooth(.7, .85, nz(p, 1.7, 6)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 3 - .32, 0, sz * 3 - .32, sx * 3 + .32, 14, sz * 3 + .32, st, .06, "metal")
            for y in (0.02, 7):
                cube(sx * 3 - .45, y, sz * 3 - .45, sx * 3 + .45, y + .5, sz * 3 + .45, 0xe0a030, .05, "metal")
    for y in (0, 7):
        cube(-3, y + .1, -3.15, 3, y + .45, -2.85, st, 0, "metal")
        cube(-3.15, y + .1, -3, -2.85, y + .45, 3, st, 0, "metal")
        for sg in (-1, 1):
            L = math.hypot(6, 6.6)
            cube(-L / 2, y + 3.72 - .1, -3.1, L / 2, y + 3.72 + .1, -2.95, st, 0, "metal", rot=(0, 0, sg * math.atan2(6.6, 6)))
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            bmesh.ops.transform(bm, matrix=M(-3.02, y + 3.72, 0, sg * math.atan2(6.6, 6), 0, 0) @ Matrix.Diagonal((.15, .2, L, 1)), verts=bm.verts[:])
            add(bm, st, "metal", 20)
    # Führungsschiene
    cube(-2.95, 0, -.14, -2.65, 14, .14, 0xaab0c0, 0, "metal")
    finish("elevSeg", 2.0, .5, False, .4)


def m_elevTop():
    """Kopf des Aufzugs: Bühne, Böcke, Dach. y=0 = Oberkante Gerüst, Achse des Rads bei y=3.3"""
    st = lambda p, n: mix(lin(0x39465e), lin(0x5b6a86), nz(p, .8, 2))
    wc = wood_col(0x8a5a2e, 5)
    for i in range(6):
        cube(-3.8 + i * 1.28, 0, -3.8, -3.8 + i * 1.28 + 1.2, .35, 3.8, wood_col([0xa8703c, 0x9a6434][i % 2], i), .04)
    for z in (-3.7, 3.45):
        cube(-3.9, -.4, z, 3.9, .1, z + .3, st, .04, "metal")
    for sx in (-1, 1):
        for sg in (-1, 1):
            cube(sx * 1.2 - .22, .2, -.25, sx * 1.2 + .22, 4.0, .25, st, .04, "metal", rot=(sg * .42, 0, 0))
        cube(sx * 1.2 - .4, 2.95, -.4, sx * 1.2 + .4, 3.65, .4, 0xe0a030, .08, "metal")
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 3.4 - .25, .2, sz * 3.4 - .25, sx * 3.4 + .25, 6.9, sz * 3.4 + .25, wc, .05)
    rnd = random.Random(5)
    tile_roof(-4.2, 4.2, 0, 3.6, 6.7, 9.6, [0xc8452e, 0xd65a38, 0xb53a28, 0xe07048], rnd, 1.0, 6, 1.2)
    for sx in (-1, 1):
        bm = bmesh.new()
        T = [bm.verts.new((sx * 3.4 + d, y, z)) for d in (-.12, .12) for y, z in ((6.8, -3.6), (6.8, 3.6), (9.3, 0))]
        for f in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
            bm.faces.new([T[k] for k in f])
        add(bm, wood_col(0xc08a4c, 3), "std", 20)
    finish("elevTop", 3.0, .6, False, .35)


def m_elevWheel():
    """Seilscheibe, Achse x, Radius 2.6"""
    bm = bmesh.new()
    N = 28
    pr = [(2.6, .42), (2.35, .22), (2.6 - .3, 0), (2.35, -.22), (2.6, -.42), (2.1, -.42), (2.1, .42)]
    R = [[bm.verts.new((x, math.cos(i / N * 2 * math.pi) * r, math.sin(i / N * 2 * math.pi) * r)) for r, x in pr] for i in range(N)]
    for i in range(N):
        for k in range(len(pr)):
            j, m = (i + 1) % N, (k + 1) % len(pr)
            bm.faces.new((R[i][k], R[j][k], R[j][m], R[i][m]))
    add(bm, 0xf0b02a, "metal", 30)
    for i in range(6):
        a = i * math.pi / 3
        cube(-.14, -.16, .3, .14, .16, 2.2, 0xd8902a, 0, "metal")
        bmesh.ops.transform(parts[-1]["bm"], matrix=M(0, 0, 0, a, 0, 0), verts=parts[-1]["bm"].verts[:])
    cyl(-.6, 0, 0, .55, .55, 1.2, 0x4a5266, 12, "metal", rot=(0, 0, -math.pi / 2), bev=0)
    P = [v.co.x for v in parts[-1]["bm"].verts]
    off = -(min(P) + max(P)) / 2
    bmesh.ops.transform(parts[-1]["bm"], matrix=Matrix.Translation((off, 0, 0)), verts=parts[-1]["bm"].verts[:])
    for ax in (1, 2):
        Q = [v.co[ax] for v in parts[-1]["bm"].verts]
        t = [0, 0, 0]
        t[ax] = -(min(Q) + max(Q)) / 2
        bmesh.ops.transform(parts[-1]["bm"], matrix=Matrix.Translation(t), verts=parts[-1]["bm"].verts[:])
    finish("elevWheel", 1.5, .5, False, .4)


def m_elevCabin():
    """Förderkorb 5 x 6 x 5, offen nach vorn und rechts"""
    for i in range(5):
        cube(-2.45 + i * .98, .05, -2.45, -2.45 + i * .98 + .94, .4, 2.45, wood_col([0xa8703c, 0x9a6434, 0xb57c46][i % 3], i), 0)
    cube(-2.55, 0, -2.55, 2.55, .2, 2.55, 0x4a5266, .05, "metal")
    g = 0xf0b02a
    for sx in (-1, 1):
        for sz in (-1, 1):
            cube(sx * 2.35 - .2, .1, sz * 2.35 - .2, sx * 2.35 + .2, 5.7, sz * 2.35 + .2, g, .06, "metal")
    cube(-2.7, 5.5, -2.7, 2.7, 5.85, 2.7, g, .08, "metal")
    lathe(0, 5.8, 0, [(2.5, 0), (1.0, .55), (.35, .7), (.35, 1.1), (0, 1.1)], 0x4a5266, 4, "metal", 20)
    parts[-1]["bm"].verts.ensure_lookup_table()
    bmesh.ops.transform(parts[-1]["bm"], matrix=Matrix.Translation((0, 5.8, 0)) @ Matrix.Rotation(math.pi / 4, 4, "Y") @ Matrix.Translation((0, -5.8, 0)), verts=parts[-1]["bm"].verts[:])
    for i in range(6):
        t = -1.95 + i * .78
        cyl(t, .4, -2.35, .06, .06, 2.2, 0x5b6a86, 5, "metal")
        cyl(-2.35, .4, t, .06, .06, 2.2, 0x5b6a86, 5, "metal")
    for y in (1.4, 2.55):
        cube(-2.3, y, -2.45, 2.3, y + .16, -2.25, g, 0, "metal")
        cube(-2.45, y, -2.3, -2.25, y + .16, 2.3, g, 0, "metal")
    cyl(0, 4.55, 0, .3, .36, .6, 0xffd070, 7, "glow")
    cyl(0, 5.1, 0, .5, .12, .35, 0x3a3440, 7, "metal")
    finish("elevCabin", 2.5, .55, False, .35)


def m_mineLadder():
    """Leiterstück 14 hoch, x -4..4"""
    for sx in (-1, 1):
        cyl(sx * 3.7, 0, 0, .3, .3, 14, 0xf0b02a, 7, "metal", deg=60)
        for y in (1.5, 8.5):
            cyl(sx * 3.7, y, 0, .38, .38, .4, 0x8a5a2e, 7, "metal", deg=60)
            cube(sx * 3.7 - .12, y + .1, -.0, sx * 3.7 + .12, y + .3, 1.2, 0x5b6a86, 0, "metal")
    for i in range(7):
        cyl(-3.6, 1 + i * 2, 0, .17, .17, 7.2, wood_col(0xd69a50, i), 6, rot=(0, 0, -math.pi / 2), deg=60)
        bm = parts[-1]["bm"]
        for ax, want in ((0, 0), (1, 1 + i * 2), (2, 0)):
            Q = [v.co[ax] for v in bm.verts]
            t = [0, 0, 0]
            t[ax] = want - (min(Q) + max(Q)) / 2
            bmesh.ops.transform(bm, matrix=Matrix.Translation(t), verts=bm.verts[:])
    finish("mineLadder", 1.5, .4, False, .5)


def m_mineSteg():
    """Steg zur Leiter: x 0..8, z 0..10.8, Oberkante y=0, Geländer links"""
    rnd = random.Random(6)
    z = 0.0
    while z < 10.79:
        w = min(rnd.uniform(.95, 1.35), 10.8 - z)
        cube(rnd.uniform(-.15, .05), -.3 - rnd.uniform(0, .04), z + .03, 8, 0, z + w - .03, wood_col([0xa8703c, 0x9a6434, 0xb57c46][rnd.randrange(3)], rnd.uniform(0, 50)), 0)
        z += w
    wc = wood_col(0x7a4a26, 2)
    for x in (.6, 4, 7.4):
        cube(x - .3, -.95, 0, x + .3, -.28, 10.8, wc, .05)
    for z in (.4, 5.4, 10.4):
        cube(-.35, -.9, z - .25, .15, 3.1, z + .25, wc, .06)
        ico(.3, 0, M(-.1, 3.2, z), 0xe0a030, "metal")
    for y in (1.3, 2.6):
        cube(-.22, y, .2, .02, y + .32, 10.6, wood_col(0xb98246, y), .04)
    for z in (1.2, 6.5):
        cube(-.2, -4.2, z - .25, .3, .0, z + .25, wc, .04, rot=(0, 0, -.0))
    finish("mineSteg", 2.5, .6, False, .3)


def m_mineFence():
    """Zaunstück am Grubenrand, x 0..6, mittig z=0"""
    wc = wood_col(0x7a4a26, 7)
    cube(-.32, -.6, -.32, .32, 3.5, .32, wc, .08)
    lathe(0, 3.45, 0, [(.42, 0), (.42, .18), (0, .5)], 0xe0a030, 6, "metal", 30)
    cube(-.1, 2.55, -.14, 6.1, 3.05, .14, wood_col(0xb98246, 1), .06, rot=(0, 0, .012))
    cube(-.1, 1.35, -.12, 6.1, 1.8, .12, wood_col(0xa8743c, 6), .06, rot=(0, 0, -.015))
    cube(-.42, -.05, -.42, .42, .4, .42, 0x8d8a92, .1)
    finish("mineFence", 2.0, .6, True, .35)


def m_mineBoards():
    """Vernagelte Ebene: Bretter vor dem Stollen, Ketten, Warnlampen"""
    rnd = random.Random(9)
    for i in range(6):
        y = 1.3 + i * 1.95
        a = [.03, -.045, .02, -.02, .05, -.03][i]
        x0, x1 = -21 + rnd.uniform(0, .3), 21 - rnd.uniform(0, .3)
        for k, (u, v) in enumerate(((x0, rnd.uniform(-3, 3)), (0, x1))):
            v = v if k else u + 21 + rnd.uniform(-2, 2)
            u = u if not k else x1 - 21 + rnd.uniform(-2, 0)
            cube(u, y - .62, 10.8 + k * .22, v, y + .62, 11.05 + k * .22, wood_col([0xa8703c, 0x9a6434, 0xb57c46, 0x8a5a2e][(i * 2 + k) % 4], i * 3 + k), .05, rot=(0, 0, a * .5))
            for x in (u + .7, v - .7):
                ico(.16, 0, M(x, y + (x - (u + v) / 2) * a * .5, 11.1 + k * .22), 0x3c3648, "metal")
    for x in (-20.3, 0, 20.3):
        cube(x - .5, 0, 10.3, x + .5, 12, 11.0, wood_col(0x7a4a26, x), .1)
    finish("mineBoards", 2.5, .6, False, .3)


# ---------------------------------------------------------------- Spaß-Modelle (Reittiere, Kanone, Achterbahn, Angelsee)
# Vorne ist +z, Hufe/Füße auf y=0. Beine und Flügel sind eigene Teile mit Drehpunkt im Ursprung.
def two(top, bot, y0, y1, amp=.06, f=1.4):
    """Farbverlauf unten -> oben mit leichten Flecken"""
    a, b = lin(bot), lin(top)
    return lambda p, n: mix(a, b, smooth(y0, y1, p.y + (n.y) * .25)) * (1 - amp + 2 * amp * nz(p, f, 3))


def eye(x, y, z, r, look=(0, 0, 1), iris=0x2a1a10):
    d = Vector(look).normalized()
    ico(r, 2, M(x, y, z), 0xffffff, "metal")
    c = Vector((x, y, z)) + d * r * .52
    ico(r * .62, 2, M(*c), iris, "metal")
    h = Vector((x, y, z)) + d * r * .92 + Vector((-.25 * r, .38 * r, 0))
    ico(r * .2, 1, M(*h), 0xffffff, "glow")


def saddle(y, z, w, col=0xb8322a):
    def bend(c):
        c.y -= (c.x / w) ** 2 * w * .55
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=8, y_segments=5, size=1)
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-math.pi / 2, 4, "X") @ Matrix.Diagonal((w, 1.05, 1, 1)), verts=bm.verts[:])
    r = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, .22, 0), verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)])
    for v in bm.verts:
        bend(v.co)
        v.co.y += max(0, abs(v.co.z) - .55) * .55
        v.co += Vector((0, y, z))
    add(bm, col, "std", 40)
    for sz in (-1, 1):
        cyl(-.55, y + .42, z + sz * .98, .11, .11, 1.1, 0xf0b02a, 8, "metal", rot=(0, 0, -math.pi / 2), deg=60)


def m_pigBody():
    pk = two(0xff9fb0, 0xf07f96, 1.2, 3.2)
    ico(1, 3, M(0, 2.25, -.1, 0, 0, 0, 1.3, 1.2, 1.85), pk)
    ico(1, 3, M(0, 2.7, 1.75, 0, 0, 0, 1.08, 1.0, .95), pk)
    cyl(0, 2.5, 2.45, .5, .46, .55, 0xff8aa0, 18, rot=(math.pi / 2, 0, 0), bev=.08)
    for s in (-1, 1):
        ico(.13, 1, M(s * .19, 2.5, 3.0, 0, 0, 0, 1, 1.4, .5), 0x9a3a50)
        eye(s * .55, 3.02, 2.42, .24, (s * .25, .05, 1))
        cyl(s * .72, 3.45, 1.6, .38, .02, .75, 0xf07f96, 4, rot=(.55, 0, -s * .5), deg=20)
        ico(.2, 1, M(s * .82, 2.45, 2.42, 0, 0, 0, 1, .7, .5), 0xff6a88)
    # Ringelschwanz
    for i in range(11):
        a = i * .85
        ico(.13 - i * .005, 1, M(math.cos(a) * .24, 2.7 + math.sin(a) * .24, -1.9 - i * .06), 0xf07f96)
    # Fliegerbrille
    for s in (-1, 1):
        cyl(s * .42, 3.5, 2.05, .34, .34, .22, 0x6a4326, 14, rot=(math.pi / 2 - .5, 0, 0))
        cyl(s * .42, 3.56, 2.16, .26, .26, .14, 0x7ad8ff, 14, "metal", rot=(math.pi / 2 - .5, 0, 0))
    saddle(3.3, -.25, 1.0)
    finish("pigBody", 2.5, .6, True, .35)


def m_pigLeg():
    cyl(0, -1.3, 0, .34, .44, 1.45, 0xf58ba0, 10, deg=60)
    cyl(0, -1.5, .02, .4, .36, .34, 0x6a3a34, 10, "metal", bev=.05, deg=60)
    finish("pigLeg", 1.2, .4, False, .5)


def m_chickBody():
    gd = two(0xffd23a, 0xe89a12, 1.4, 4.2, .05)
    bm = remeshed([(0, 2.6, -.2, 1.45, .95), (0, 3.1, -1.2, .95, 1), (0, 3.6, .85, .95, 1.1), (0, 4.4, 1.05, .82, 1)], .16, 1500, .05, 1.2, 2)
    add(bm, gd, "metal", 180)
    for i, (a, l) in enumerate(((-.55, 1.2), (-.28, 1.5), (0, 1.7), (.28, 1.5), (.55, 1.2))):
        ico(1, 2, M(math.sin(a) * .8, 3.9 + l * .25, -2.0, -.75, a * .6, -a * .6, .3, l * .62, .16), [0xffffff, 0xffe680][i % 2], "std")
    for i, (z, h) in enumerate(((.65, .42), (1.05, .55), (1.45, .4))):
        ico(1, 2, M(0, 5.2 + h * .3, z, 0, 0, 0, .15, h, .28), 0xe8322a)
    cyl(0, 4.45, 1.75, .3, .02, .7, 0xff8a1a, 6, "metal", rot=(math.pi / 2 + .12, 0, 0), deg=30)
    for s in (-1, 1):
        ico(.18, 1, M(s * .12, 4.02, 1.85, 0, 0, 0, .8, 1.4, .6), 0xe8322a)
        eye(s * .5, 4.72, 1.58, .22, (s * .55, 0, 1))
        ico(1, 3, M(s * 1.36, 2.85, -.35, .25, 0, s * .12, .24, .78, 1.15), two(0xffe06a, 0xf0a820, 2, 3.6), "metal")
    saddle(3.98, -.62, .8, 0x3a6ad8)
    finish("chickBody", 2.5, .55, True, .4)


def m_chickLeg():
    o = 0xff8a1a
    cyl(0, -1.5, 0, .13, .16, 1.6, o, 8, "metal", deg=60)
    for a in (-.5, 0, .5):
        cyl(0, -1.55, .05, .1, .06, .8, o, 6, "metal", rot=(math.pi / 2, a, 0), deg=60)
    cyl(0, -1.55, 0, .1, .06, .45, o, 6, "metal", rot=(-math.pi / 2, 0, 0), deg=60)
    finish("chickLeg", 1.0, .3, False, .6)


def m_sharkBody():
    bl = two(0x4f7fae, 0xe8f0f6, 1.75, 2.35, .04)
    def shape(c):
        t = c.z
        k = 1 - .55 * smooth(-.2, -1.05, t) - .22 * smooth(.35, 1.0, t)
        c.x *= k
        c.y *= k
        c.y += .12 * smooth(.3, 1, t)
    ico(1, 4, M(0, 2.2, 0, 0, 0, 0, 1.12, 1.12, 2.9), bl, fn=shape)
    ink = 0x4f7fae
    def fin(x, y, z, rx, ry, rz, w, h, t=.12):
        bm = bmesh.new()
        A = [(-.0, 0), (1, 0), (.25, 1), (-.12, 1.02)]
        f = [bm.verts.new((sx * t * (1 if a[1] < .5 else .25), a[1] * h, -a[0] * w)) for sx in (-1, 1) for a in A]
        bm.faces.new(f[:4]); bm.faces.new(f[4:])
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((f[i], f[j], f[4 + j], f[4 + i]))
        bmesh.ops.transform(bm, matrix=M(x, y, z, rx, ry, rz), verts=bm.verts[:])
        add(bm, ink, "std", 30)
    fin(0, 3.1, -.75, .15, 0, 0, 1.0, 1.35, .14)
    for s in (-1, 1):
        fin(s * .85, 1.8, .9, .5, 0, -s * 1.95, 1.2, 1.7)
        eye(s * .78, 2.65, 1.75, .22, (s, .1, .5), 0x101820)
        for i in range(3):
            cube(s * 1.0 - .04, 2.0, .95 - i * .24, s * 1.0 + .04, 2.55, 1.0 - i * .24, 0x2f5578, 0, rot=(0, 0, s * .1))
        for i in range(5):
            cyl(s * (.12 + i * .15), 1.86 - i * .012, 2.55 - i * i * .035, .09, .0, .26, 0xffffff, 4, "metal", rot=(math.pi, 0, 0), deg=20)
    ico(1, 3, M(0, 1.8, 2.15, 0, 0, 0, .7, .16, .62), 0xa83248)
    saddle(3.12, .35, .72, 0xffb02a)
    # Rollbrett darunter: ein Hai an Land braucht Räder
    cube(-.8, .82, -1.7, .8, 1.0, 1.7, wood_col(0xb5793f, 2), .06)
    for sz in (-1.2, 1.2):
        cyl(-.95, .45, sz, .1, .1, 1.9, 0x8d95a3, 8, "metal", rot=(0, 0, -math.pi / 2))
        for sx in (-1, 1):
            cyl(sx * .86 - .15, .42, sz, .42, .42, .3, 0xe8483a, 14, "std", rot=(0, 0, -math.pi / 2), bev=.06)
        cube(-.2, .45, sz - .15, .2, .85, sz + .15, 0x5b6470, 0, "metal")
    finish("sharkBody", 2.5, .6, True, .35)


def m_sharkTail():
    """Schwanzflosse, Drehpunkt vorne im Ursprung, zeigt nach -z"""
    cyl(0, 0, .1, .42, .16, 1.3, 0x4f7fae, 10, rot=(-math.pi / 2, 0, 0), deg=60)
    for s, h in ((1, 1.7), (-1, 1.15)):
        bm = bmesh.new()
        A = [(-.6, 0), (-1.35, 0), (-2.05, s * h), (-1.75, s * h)]
        f = [bm.verts.new((sx * (.13 if i < 2 else .03), a[1], a[0])) for sx in (-1, 1) for i, a in enumerate(A)]
        bm.faces.new(f[:4]); bm.faces.new(f[4:])
        for i in range(4):
            bm.faces.new((f[i], f[(i + 1) % 4], f[4 + (i + 1) % 4], f[4 + i]))
        add(bm, 0x4f7fae, "std", 30)
    finish("sharkTail", 1.5, .4, False, .5)


def m_cloudBody():
    bm = remeshed([(0, 1.5, 0, 1.3, .8), (1.15, 1.35, .3, .95, .85), (-1.15, 1.4, .1, 1.0, .85), (.3, 1.45, 1.35, .95, .85), (-.4, 1.35, -1.4, .95, .85), (.8, 1.9, -.7, .8, .9), (-.7, 1.95, .8, .8, .9)], .17, 1300, .1, .9, 5)
    add(bm, two(0xffffff, 0x9db4d8, .7, 2.4, .03), "std", 180)
    for s in (-1, 1):
        eye(s * .42, 1.7, 2.12, .24, (s * .15, .05, 1), 0x20304a)
        ico(.2, 1, M(s * .85, 1.35, 1.98, 0, 0, 0, 1, .6, .4), 0xff9ab0)
    ico(.16, 1, M(0, 1.36, 2.3, 0, 0, 0, 1.3, .7, .4), 0x3a2430)
    # kleiner Blitz unten
    for s in (-1, 1):
        for i, (x0, y0) in enumerate(((0, .65), (.16, .3), (-.02, .05))):
            cube(s * .9 + x0 - .09, y0 - .1, -.09, s * .9 + x0 + .09, y0 + .32, .09, 0xffe24a, 0, "glow", rot=(0, 0, .5 if i % 2 else -.4))
    finish("cloudBody", 2.5, .45, False, .55)


def m_dragonBody():
    gr = two(0xd8423a, 0xffb84a, 1.7, 2.6, .07, 2.2)
    bm = remeshed([(0, 2.5, -.2, 1.25, .95), (0, 2.45, .9, 1.05, .95), (0, 2.5, -1.3, .95, .95), (0, 3.2, 1.75, .62, 1), (0, 3.9, 2.15, .58, 1), (0, 4.6, 2.5, .72, .9), (0, 4.42, 3.2, .52, .8), (0, 2.45, -2.2, .6, .95), (0, 2.45, -3.0, .42, .95), (0, 2.6, -3.7, .28, .95)], .14, 2400, .04, 1.4, 3)
    add(bm, gr, "std", 180)
    for s in (-1, 1):
        eye(s * .5, 4.95, 2.85, .22, (s * .5, .1, 1), 0x2a6a1a)
        ico(.09, 1, M(s * .2, 4.6, 3.68), 0x5a1a16)
        cyl(s * .38, 5.15, 2.2, .16, .02, 1.0, 0xfff0c8, 7, "metal", rot=(-.75, 0, -s * .25), deg=60)
        cyl(s * .3, 4.1, 3.55, .06, .0, .2, 0xffffff, 5, "metal", rot=(math.pi, 0, 0))
    # Zacken auf Hals und Schwanz
    for i, (y, z, h) in enumerate(((5.35, 2.05, .5), (4.75, 1.68, .55), (4.05, 1.35, .6), (3.55, 1.05, .5), (3.5, -1.5, .55), (3.2, -2.1, .55), (3.0, -2.7, .45), (2.95, -3.3, .4))):
        cyl(0, y - .15, z, .26, .0, h + .2, 0xffb02a, 4, "metal", rot=(-.55, 0, 0), deg=20)
    cyl(0, 2.62, -3.85, .42, .0, .8, 0xffb02a, 4, "metal", rot=(-math.pi / 2, 0, 0), deg=20)
    saddle(3.52, .0, .85, 0x2a4ab8)
    finish("dragonBody", 2.6, .6, True, .35)


def m_dragonLeg():
    cyl(0, -1.55, 0, .36, .5, 1.7, two(0xd8423a, 0xb8322c, -1.5, 0), 9, deg=60)
    ico(1, 2, M(0, -1.62, .18, 0, 0, 0, .46, .26, .6), 0xc8382f)
    for x in (-.24, 0, .24):
        cyl(x, -1.72, .62, .1, .0, .3, 0xfff0c8, 5, "metal", rot=(math.pi / 2 + .3, 0, 0))
    finish("dragonLeg", 1.2, .4, False, .45)


def m_dragonWing():
    """rechter Flügel, Drehpunkt an der Schulter, zeigt nach +x"""
    bone = 0xb8322c
    tips = [(3.9, .9, -.1), (3.5, .1, -1.6), (2.5, -.25, -2.35), (1.2, -.2, -2.3)]
    e = Vector((1.5, .95, .35))
    def stick(a, b, r0, r1):
        a, b = Vector(a), Vector(b)
        d = b - a
        q = Vector((0, 1, 0)).rotation_difference(d.normalized())
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r0, radius2=r1, depth=d.length)
        bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4() @ Matrix.Rotation(-math.pi / 2, 4, "X"), verts=bm.verts[:])
        add(bm, bone, "std", 60)
    stick((0, 0, 0), e, .24, .17)
    for t in tips:
        stick(e, t, .14, .04)
    pts = [Vector((0, 0, 0))] + [Vector(t) for t in tips]
    ring = [Vector((0, -.1, -1.3))]
    for side in (1, -1):
        bm = bmesh.new()
        c = bm.verts.new(e + Vector((0, side * .03, 0)))
        prev = [bm.verts.new(p + Vector((0, side * .03, 0))) for p in [Vector((.1, 0, -.1)), Vector((.1, -.1, -1.5))]]
        bm.faces.new((c, prev[0], prev[1]))
        last = prev[1]
        for a, b in zip(tips[::-1], tips[::-1][1:] + [None]):
            v = bm.verts.new(Vector(a) + Vector((0, side * .03, 0)))
            mid = (last.co + v.co) / 2
            m = bm.verts.new(mid.lerp(c.co, .22) + Vector((0, .1, 0)))
            bm.faces.new((c, last, m))
            bm.faces.new((c, m, v))
            last = v
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.normal_update()
            if f.normal.y * side < 0:
                f.normal_flip()
        parts.append(dict(bm=bm, color=lambda p, n: mix(lin(0xffc04a), lin(0xf07a2a), smooth(.5, 3.4, p.x)), mat="std", deg=60, ao=.4, nfn=None))
    finish("dragonWing", 1.5, .35, False, .55)


def m_coasterCar():
    """Achterbahn-Lore, Räder auf y=0, fährt nach +z"""
    red = lambda p, n: mix(lin(0xc8241c), lin(0xff5a3a), smooth(.5, 2.4, p.y))
    prof = [(-1.15, -2.0), (1.15, -2.0), (1.3, .9), (.85, 2.1), (0, 2.5), (-.85, 2.1), (-1.3, .9)]
    def shell(y0, y1, s0, s1, c, mat, cap0, cap1):
        bm = bmesh.new()
        A = [bm.verts.new((x * s0, y0, z * s0)) for x, z in prof]
        B = [bm.verts.new((x * s1, y1, z * s1)) for x, z in prof]
        n = len(prof)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap0: bm.faces.new(A)
        if cap1: bm.faces.new(B)
        add(bm, c, mat, 25)
    shell(.55, 1.95, .86, 1.06, red, "metal", True, False)
    shell(1.95, 2.25, 1.1, 1.1, 0xffc82a, "metal", True, True)
    shell(2.26, 2.27, .94, .94, 0x3a2430, "std", True, True)
    # Sitz und Bügel
    cube(-.85, 2.2, -1.85, .85, 3.9, -1.45, 0x2f4a9a, .14, seg=2)
    cube(-.85, 2.2, -1.5, .85, 2.55, -.4, 0x3a5ac0, .12, seg=2)
    # Spitzhacken-Bug
    cyl(0, 1.5, 2.3, .16, .16, 1.0, wood_col(0x9a6434), 7, rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        cyl(0, 1.5, 3.05, .24, .02, 1.35, 0xc8d4e4, 6, "metal", rot=(0, 0, s * (math.pi / 2 - .32)), deg=30)
        cyl(s * .78, 1.7, 2.02, .34, .3, .3, 0xffd070, 12, "metal", rot=(math.pi / 2, 0, s * .0))
        ico(.26, 2, M(s * .78, 1.7, 2.32, 0, 0, 0, 1, 1, .5), 0xfff0b0, "glow")
        # Flammen auf der Seite
        for i in range(3):
            cyl(s * 1.24, 1.25 + (i % 2) * .22, .2 - i * .6, .2, .0, 1.0, 0xffc82a, 4, "metal", rot=(-math.pi / 2, 0, 0), deg=20)
        # Raketen hinten
        cyl(s * .62, 1.3, -1.7, .3, .36, .9, 0x8d95a3, 12, "metal", rot=(-math.pi / 2, 0, 0), bev=.04)
        ico(.24, 1, M(s * .62, 1.3, -2.58, 0, 0, 0, 1, 1, .3), 0xff9a3a, "glow")
        for z in (-1.2, 1.2):
            cyl(s * .85 - .12, .42, z, .42, .42, .24, 0x2f3340, 14, "metal", rot=(0, 0, -math.pi / 2), bev=.05)
            cyl(s * .85 - .16, .42, z, .16, .16, .32, 0xffc82a, 8, "metal", rot=(0, 0, -math.pi / 2))
    cube(-.8, .35, -1.4, .8, .6, 1.4, 0x3c4252, .05, "metal")
    finish("coasterCar", 2.2, .55, True, .35)


def m_cannonBase():
    w = wood_col(0x8a5a2e, 3)
    for s in (-1, 1):
        cube(s * 1.55 - .28, .9, -2.4, s * 1.55 + .28, 2.1, 2.0, w, .1)
        cube(s * 1.55 - .3, 2.0, -.9, s * 1.55 + .3, 3.6, .9, w, .12)
        cyl(s * 1.95 - .22, 1.45, .6, 1.45, 1.45, .44, wood_col(0xa86a34, 6), 18, rot=(0, 0, -math.pi / 2))
        cyl(s * 1.95 - .26, 1.45, .6, 1.52, 1.52, .2, 0x3c4252, 18, "metal", rot=(0, 0, -math.pi / 2))
        cyl(s * 1.95 - .32, 1.45, .6, .42, .42, .64, 0xe0a030, 12, "metal", rot=(0, 0, -math.pi / 2), bev=.06)
        cyl(s * 1.95 - .2, .75, -2.0, .75, .75, .4, wood_col(0xa86a34, 9), 14, rot=(0, 0, -math.pi / 2))
    cube(-1.5, 1.1, -2.2, 1.5, 1.6, -1.5, w, .08)
    cube(-1.5, 1.1, 1.0, 1.5, 1.6, 1.7, w, .08)
    # Kugeln daneben
    for x, y, z in ((3.6, .55, -1.2), (4.6, .55, -1.5), (3.9, .55, -2.2), (4.05, 1.4, -1.65)):
        ico(.56, 2, M(x, y, z), 0x3a3f4c, "metal")
    finish("cannonBase", 3.0, .7, True, .3)


def m_cannonBarrel():
    """Rohr, Drehpunkt im Ursprung, zeigt nach +z"""
    prof = [(0, -2.3), (.45, -2.25), (.5, -1.95), (1.35, -1.75), (1.5, -1.2), (1.45, .2), (1.3, 2.6), (1.32, 3.3), (1.62, 3.45), (1.62, 4.0), (1.28, 4.05), (1.12, 3.9), (1.1, 1.0), (0, .9)]
    bm = bmesh.new()
    lathe(0, 0, 0, prof, lambda p, n: lin(0x2f6a9a) * (.75 + .5 * nz(p, .8, 2)), 24, "metal", 35)
    bmesh.ops.transform(parts[-1]["bm"], matrix=Matrix.Rotation(math.pi / 2, 4, "X"), verts=parts[-1]["bm"].verts[:])
    for y, r in ((-1.0, 1.56), (1.4, 1.46), (2.9, 1.38)):
        lathe(0, 0, 0, [(r, y - .16), (r + .08, y - .1), (r + .08, y + .1), (r, y + .16)], 0xffc02a, 24, "metal", 35)
        bmesh.ops.transform(parts[-1]["bm"], matrix=Matrix.Rotation(math.pi / 2, 4, "X"), verts=parts[-1]["bm"].verts[:])
    ico(.5, 2, M(0, 0, -2.6), 0xffc02a, "metal")
    for i in range(5):
        a = i * 2 * math.pi / 5
        ico(.2, 1, M(math.cos(a) * .32, 1.5 + math.sin(a) * .0, .5 + math.sin(a) * .32, 0, 0, 0, 1, .3, 1), 0xffe680, "metal")
    cyl(-1.9, 0, 0, .3, .3, 3.8, 0x3c4252, 10, "metal", rot=(0, 0, -math.pi / 2))
    finish("cannonBarrel", 2.2, .55, False, .35)


def m_trampoline():
    for i in range(8):
        a = i * math.pi / 4 + .2
        cyl(math.cos(a) * 3.3, 0, math.sin(a) * 3.3, .16, .16, 1.0, 0x8d95a3, 8, "metal")
    cols = [0xff4a5a, 0xffc82a, 0x3ac86a, 0x3a9aff]
    n = 32
    for i in range(n):
        a0, a1 = i / n * 2 * math.pi, (i + 1) / n * 2 * math.pi
        bm = bmesh.new()
        pr = [(2.75, .92), (2.85, 1.12), (3.35, 1.2), (3.75, 1.0), (3.7, .78), (3.0, .74)]
        A = [bm.verts.new((math.cos(a0) * r, y, math.sin(a0) * r)) for r, y in pr]
        B = [bm.verts.new((math.cos(a1) * r, y, math.sin(a1) * r)) for r, y in pr]
        for k in range(len(pr)):
            j = (k + 1) % len(pr)
            bm.faces.new((A[k], A[j], B[j], B[k]))
        add(bm, cols[i // 4 % 4], "std", 50)
    finish("trampoline", 2.0, .55, True, .4)


def m_ghost():
    def hem(c):
        a = math.atan2(c.x, c.z)
        if c.y < .5:
            c.y += math.sin(a * 6) * .16 * (1 - c.y / .5)
    prof = [(1.18, 0), (1.08, .5), (.98, 1.1), (1.0, 1.7), (.92, 2.3), (.62, 2.78), (.25, 2.98), (0, 3.02)]
    lathe(0, 0, 0, prof, 0xffffff, 26, "std", 180)
    for v in parts[-1]["bm"].verts:
        hem(v.co)
    finish("ghost", 1.5, .25, False, .7)


def m_nugget():
    def lumpy(c):
        c *= .75 + .5 * noise.noise(c * 1.7 + Vector((4, 2, 1)))
    ico(.9, 2, M(0, .5, 0, 0, .4, 0, 1.15, .8, .95), 0xffc21a, "metal", 25, fn=lumpy)
    ico(.45, 1, M(.75, .3, .35), 0xffd24a, "metal", 25)
    finish("nugget", 1.2, .5, True, .5)


def m_fish():
    """Fisch zum Einfärben, 3 lang, schaut nach +z"""
    def shape(c):
        c.x *= 1 - .45 * smooth(.1, -1, c.z)
        c.y *= 1 - .5 * smooth(-.1, -1, c.z)
    ico(1, 3, M(0, 0, 0, 0, 0, 0, .42, .72, 1.25), lambda p, n: mix(lin(0xffffff), lin(0xb0b0b0), smooth(-.1, .5, p.y)) * (.8 + .4 * nz(p, 3.0, 2)), "std", fn=shape)
    def fin(pts, t=.05, c=0xc8c8c8):
        bm = bmesh.new()
        L = [bm.verts.new((-t, y, z)) for y, z in pts]
        Rr = [bm.verts.new((t, y, z)) for y, z in pts]
        bm.faces.new(L); bm.faces.new(Rr)
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            bm.faces.new((L[i], L[j], Rr[j], Rr[i]))
        add(bm, c, "std", 30)
    fin([(0, -1.0), (.75, -1.85), (.2, -1.6), (0, -1.5), (-.2, -1.6), (-.75, -1.85)])
    fin([(.55, .5), (1.05, .0), (.95, -.5), (.5, -.55)])
    fin([(-.5, .1), (-.95, -.25), (-.5, -.4)])
    for s in (-1, 1):
        cyl(s * .36, -.1, .45, .22, .04, .6, 0xc8c8c8, 4, rot=(-1.9, 0, s * .9), deg=20)
        ico(.16, 2, M(s * .32, .18, .78), 0xffffff, "metal")
        ico(.1, 1, M(s * .4, .18, .84), 0x101010, "metal")
    finish("fish", 1.5, .35, False, .6)


def m_pier():
    """Angelsteg: x -3..3, z 0..15 (Land bei z=0), Oberkante y=.9"""
    rnd = random.Random(12)
    z = 0
    while z < 14.9:
        w = rnd.uniform(.8, 1.1)
        cube(-3 + rnd.uniform(-.15, .1), .62, z + .04, 3 + rnd.uniform(-.1, .15), .9, min(15, z + w) - .04, wood_col([0xb57c46, 0xa8703c, 0xc08a52][rnd.randrange(3)], rnd.uniform(0, 50)), .04)
        z += w
    for z in (1.2, 7.5, 14.2):
        for s in (-1, 1):
            cyl(s * 2.9, -2.2, z, .34, .3, 5.0 if z > 3 else 3.3, wood_col(0x7a4a26, z), 8, deg=60)
            ico(.34, 1, M(s * 2.9, 2.85 if z > 3 else 1.15, z), 0xe0a030, "metal")
    for s in (-1, 1):
        for i in range(8):
            t = i / 7
            cyl(s * 2.9, 2.4 - math.sin(t * math.pi) * .8, 7.6 + t * 6.5, .07, .07, .95, 0xd8c08a, 5, rot=(math.pi / 2 - math.cos(t * math.pi) * -.35, 0, 0), deg=60)
    barrel(-2.1, 3.6, .62, .9)
    crate(2.1, 4.6, 1.3, .3, .9)
    # Ruten im Fass
    for i in range(3):
        cyl(-2.1 + i * .2, 1.6, 3.5, .06, .03, 4.2, 0x6a4326, 5, rot=(.1 * i - .1, 0, .12 * (i - 1)), deg=60)
    lantern(2.9, 2.95, 14.2)
    finish("pier", 2.5, .6, False, .35)


def m_coasterStation():
    """Bahnsteig der Achterbahn: Gleis läuft bei x=0 entlang z, Bahnsteig rechts x 2..9, z -9..9"""
    rnd = random.Random(21)
    z = -9
    while z < 8.95:
        w = rnd.uniform(1.0, 1.4)
        cube(2, 1.55, z + .04, 9.2, 1.95, min(9, z + w) - .04, wood_col([0xb57c46, 0xa8703c, 0xc08a52][rnd.randrange(3)], rnd.uniform(0, 50)), .05)
        z += w
    for x in (2.5, 8.7):
        for zz in (-8.4, -2.8, 2.8, 8.4):
            cube(x - .3, 0, zz - .3, x + .3, 1.6, zz + .3, 0x7a4a26, .06)
    for i in range(3):
        cube(9.2 + i * .9, 0, -2.4, 10.1 + i * .9, 1.45 - i * .48, 2.4, wood_col(0x9a6434, i), .05)
    # Dach auf Pfosten
    for zz in (-7.8, 7.8):
        for x in (2.7, 8.7):
            cyl(x, 1.9, zz, .28, .24, 7.2, wood_col(0x7a4a26, x + zz), 8, deg=60)
    for i in range(10):
        a, b = (0xe83a3a, 0xfff4dc)[i % 2], None
        x0 = .6 + i * .98
        h = 9.1 + math.sin(i / 9 * math.pi) * 1.5
        h2 = 9.1 + math.sin((i + 1) / 9 * math.pi if i < 9 else 0) * 1.5
        bm = bmesh.new()
        q = [(x0, h, -8.8), (x0 + .98, h2, -8.8), (x0 + .98, h2, 8.8), (x0, h, 8.8)]
        T = [bm.verts.new(p) for p in q]
        L = [bm.verts.new((p[0], p[1] - .22, p[2])) for p in q]
        bm.faces.new(T); bm.faces.new(L)
        for k in range(4):
            bm.faces.new((T[k], T[(k + 1) % 4], L[(k + 1) % 4], L[k]))
        add(bm, a, "std", 40)
    # Schild
    cube(1.2, 10.8, 8.3, 9.8, 13.4, 8.8, 0x5a3418, .12)
    cube(1.5, 11.1, 8.78, 9.5, 13.1, 8.9, 0xffc82a, .06)
    for i in range(9):
        for y in (10.85, 13.35):
            ico(.2, 1, M(1.5 + i, y, 8.9), [0xffe680, 0xff8a6a][i % 2], "glow")
    for zz in (-6, 0, 6):
        lantern(5.6, 8.0, zz)
    crate(7.9, -7.6, 1.6, .2, 1.95)
    barrel(7.7, 6.9, .9, 1.95)
    finish("coasterStation", 3.5, .65, True, .3)


ALL = [k[2:] for k in list(globals()) if k.startswith("m_")]
if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if not a.startswith("-")] or ALL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.abspath(OUT)
    if want != ALL and os.path.exists(path):
        txt = open(path).read()
        MODELS.update(json.loads(txt[txt.index("/*DATA*/") + 8: txt.index("/*END*/")]))
    for n in want:
        globals()["m_" + n]()
    head = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets3d_head.js")).read()
    body = head.replace("/*DATA*/null/*END*/", "/*DATA*/" + json.dumps(MODELS, separators=(",", ":")) + "/*END*/")
    open(path, "w").write(body)
    print("geschrieben:", path, len(body) // 1024, "KB")
