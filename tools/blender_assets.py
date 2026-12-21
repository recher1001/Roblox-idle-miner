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
    tree("oak", OAK, (0x1f4a1c, 0x3f8a2a, 0xa6dc58), 1.3, 1500)


def m_oak2():
    tree("oak2", OAK2, (0x2a4f16, 0x5a962a, 0xc6e460), 4.2, 1500)


def m_blossom():
    tree("blossom", OAK, (0x8a2f64, 0xe56aa8, 0xffd2e8), 7.7, 1500)


def m_oakfar():
    trunk(7, .6, .4, 5, 0, 0x54371f, 0x7d5832, 0, 0, .2)
    crown([(0, 9.8, 0, 3.9, .9), (2, 8.6, .7, 3, .85), (-1.9, 8.7, -.6, 3.1, .85)], .5, 130, 0x1f4a1c, 0x3f8a2a, 0xa6dc58, .3, .5, 2)
    finish("oakFar", 4.0, .85)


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
                return lo * .6
            c = mix(mix(lo, mid, d * 1.5), hi, smooth(.45, 1, d) * .8)
            c = mix(c, tip, smooth(.85, 1.02, d) * .45 + (i / 8) * .3)
            return c * (.9 + .25 * nz(p, 1.3, i))
        add(bm, col, "std", 62)
    finish(name, 3.4, .8)


def m_pine():
    pine("pine", [(4.5, 4.4, 1.7), (3.9, 4.2, 4.0), (3.2, 3.9, 6.3), (2.4, 3.5, 8.5), (1.55, 3.2, 10.6)], 18)


def m_pinefar():
    pine("pineFar", [(4.6, 5.6, 1.7), (3.5, 5.2, 5.4), (2.2, 5.0, 9.0)], 8, True)


def m_bush():
    crown([(0, 1.1, 0, 1.5, .85), (1.25, .8, .3, 1.1, .85), (-1.1, .85, -.2, 1.15, .85), (.2, .8, 1.1, 1.0, .85), (-.3, .8, -1.1, .95, .85)], .16, 420, 0x1f4a1c, 0x4c9430, 0xb4e060, .26, 1.5, 3, .3, .6, 0, 2.6)
    for i in range(9):
        a = i * 2.4
        ico(.15, 1, M(math.cos(a) * 1.45, .95 + .5 * math.sin(i * 1.7), math.sin(a) * 1.3), 0xff4a5e, deg=180, ao=.3)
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
    dm.ratio = tris / 5120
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
    rock("rock", 3, 300)


def m_rock2():
    rock("rock2", 11, 300, 1.05)


def m_crystal():
    rnd = random.Random(9)
    w, d = np.array([1., 1., 1.]), np.array([.42, .42, .5])
    for i in range(8):
        h = rnd.uniform(1.7, 3.6) * (1.55 if i == 0 else 1)
        r = rnd.uniform(.34, .58) * (1.25 if i == 0 else 1)
        a = i * 2.4 + rnd.uniform(-.3, .3)
        off = 0 if i == 0 else rnd.uniform(.55, 1.35)
        tilt = 0 if i == 0 else rnd.uniform(.25, .62)
        bm = bmesh.new()
        n = 6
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
    st = lin(0x3f8a2a)
    for i, (x, z, h) in enumerate(((0, 0, .95), (.5, .3, .7), (-.42, .36, .78), (.1, -.5, .62))):
        cyl(x, 0, z, .035, .03, h, lambda p, n: st, 3)
        for k in range(5):
            a = k / 5 * 2 * math.pi + i
            ico(.15, 1, M(x + math.cos(a) * .16, h, z + math.sin(a) * .16, 0, -a, .35, 1.1, .3, .75), lambda p, n: np.array([1., 1., 1.]) * (.8 + .2 * max(0, n.y)), ao=.4)
        ico(.1, 1, M(x, h + .05, z, 0, 0, 0, 1, .7, 1), 0xffc21a, ao=.2)
    finish("flower", .6, .5)


def m_mushroom():
    red, wh = lin(0xe8303a), lin(0xfff4e2)
    for x, z, s, seed in ((0, 0, 1, 1), (.75, .35, .62, 2), (-.55, .5, .5, 3)):
        lathe(x, 0, z, [(.0, 0), (.24 * s, 0), (.17 * s, .35 * s), (.16 * s, .8 * s), (0, .82 * s)], 0xf3e4c8, 9, deg=60)

        def cap(p, n, x=x, z=z, s=s):
            if n.y < -.05:
                return wh * .8
            v = noise.voronoi(Vector(((p.x - x) / s * 2.6 + seed, p.y / s * 2.6, (p.z - z) / s * 2.6)))[0][0]
            return mix(wh, red, smooth(.17, .24, v))
        lathe(x, 0, z, [(.1 * s, .72 * s), (.62 * s, .66 * s), (.66 * s, .76 * s), (.5 * s, 1.08 * s), (.26 * s, 1.26 * s), (0, 1.31 * s)], cap, 14, deg=60)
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
                cube(xx - w * .48, yy - .1, zz - rl * .6, xx + w * .48, yy + .12, zz + rl * .6, (lambda p, nn, c=c: c), .07, rot=(s * (ang - .1), 0, 0))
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


def stall(name, a, b, egg):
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
                ico(.55, 2, M(x, y + .95, 2.95, 0, 0, 0, .8, 1.15, .8), (lambda p, n, c=lin(c), q=i: mix(c, np.array([1, 1, 1.]), smooth(.62, .68, nz(p, 2.6, q)))))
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
            ico(.82, 3, M(x, 5.05, -3.6, 0, 0, 0, .86, 1.2, .86), (lambda p, n, c=lin(c), q=i: mix(c, c * .45 if q % 2 else np.array([1, 1, 1.]), smooth(.6, .64, nz(p, 1.9, q * 3 + 1)))))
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


def m_lamp():
    dk = 0x3c3648
    lathe(0, 0, 0, [(0, 0), (.75, 0), (.75, .35), (.45, .6), (.26, 1.1), (.2, 6.4), (.36, 6.6), (.2, 6.9), (0, 6.9)], dk, 10, "metal", 50)
    for s in (-1, 1):
        cube(s * .8 - .75, 6.45, -.08, s * .8 + .75, 6.65, .08, dk, .04, "metal")
        lantern(s * 1.45, 5.55, 0)
    ico(.26, 2, M(0, 7.05, 0), 0xffc21a, "metal")
    finish("lamp", 1.4, .6)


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
