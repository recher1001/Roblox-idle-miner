"""
Rendert Blattbüschel mit Blender (Cycles) in ein Bild mit Durchsicht:
docs/img/leaf.webp, 2x2 Felder: Laub | Nadelzweig / Blüten | Birke-Herbst.
Aufruf: python blender_leaves.py
"""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

N = 512
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "img", "leaf.webp")


def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = 40
    s.cycles.use_denoising = False
    s.render.resolution_x = s.render.resolution_y = N
    s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .75
    cam = bpy.data.cameras.new("c")
    cam.type = "ORTHO"
    cam.ortho_scale = 2
    co = bpy.data.objects.new("c", cam)
    co.location = (0, 0, 5)
    s.collection.objects.link(co)
    s.camera = co
    su = bpy.data.lights.new("s", "SUN")
    su.energy = 2.2
    su.angle = .5
    so = bpy.data.objects.new("s", su)
    so.rotation_euler = (.5, -.45, 0)
    s.collection.objects.link(so)
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    nt = m.node_tree
    at = nt.nodes.new("ShaderNodeVertexColor")
    at.layer_name = "Col"
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = .55
    nt.links.new(at.outputs[0], b.inputs["Base Color"])
    return m


def leaf(bm, cl, M, L, W, a, b, kind):
    """Blatt mit Mittelrippe, gewölbt; Farbe von a (Rand/Spitze) nach b"""
    n = 9
    rows = []
    for i in range(n + 1):
        t = i / n
        if kind == "oak":
            w = W * math.sin(math.pi * min(1, t * .96 + .02)) ** .75 * (1 + .16 * math.sin(t * 19))
        elif kind == "petal":
            w = W * math.sin(math.pi * (t * .86 + .06)) ** .6
        else:
            w = W * (1 - t) ** .8 * min(1, t * 7 + .12) * (1 + .12 * (i % 2))
        z = .16 * L * math.sin(t * 2.4)
        rows.append([Vector((s * w, t * L, z - abs(s) * w * .22)) for s in (-1, -.5, 0, .5, 1)])
    V = [[bm.verts.new(M @ p) for p in r] for r in rows]
    for i in range(n):
        for k in range(4):
            f = bm.faces.new((V[i][k], V[i][k + 1], V[i + 1][k + 1], V[i + 1][k]))
            f.smooth = True
            for lo, (ii, kk) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                t = ii / n
                vein = .78 if kk == 2 else 1
                sv = .93 if ii % 2 and kk not in (0, 4) else 1
                c = [(a[q] * (1 - t) + b[q] * t) * vein * sv for q in range(3)]
                lo[cl] = (*c, 1)


def stick(bm, cl, pts, r0, r1, c):
    P = [Vector(p) for p in pts]
    rg = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized()
        u = d.cross(Vector((0, 0, 1))).normalized()
        w = d.cross(u)
        r = r0 + (r1 - r0) * i / (len(P) - 1)
        rg.append([bm.verts.new(p + (u * math.cos(k * 1.0472) + w * math.sin(k * 1.0472)) * r) for k in range(6)])
    for A, B in zip(rg, rg[1:]):
        for k in range(6):
            f = bm.faces.new((A[k], A[(k + 1) % 6], B[(k + 1) % 6], B[k]))
            for lo in f.loops:
                lo[cl] = (*c, 1)


def cluster(kind, seed):
    mat = reset()
    rnd = random.Random(seed)
    bm = bmesh.new()
    cl = bm.loops.layers.color.new("Col")
    wood = lin(0x6a4a2c)
    if kind in ("laub", "herbst"):
        A, B = (0x4c8a2a, 0x8cc84a) if kind == "laub" else (0xd8862a, 0xffd060)
        for i in range(7):
            a = i / 7 * 6.283 + rnd.uniform(-.2, .2)
            r = rnd.uniform(.6, .72)
            stick(bm, cl, [(0, 0, -.3), (math.cos(a) * r * .5, math.sin(a) * r * .5, -.2), (math.cos(a) * r, math.sin(a) * r, -.05)], .02, .006, wood)
        for i in range(200):
            r = math.sqrt(rnd.random()) * .74
            a = rnd.random() * 6.283
            L = rnd.uniform(.17, .25)
            out = a + rnd.uniform(-.8, .8)
            k = rnd.uniform(.62, 1.12) * (1.05 - .25 * (i < 75))
            z = -.35 + i / 200 * .7
            M = Matrix.Translation((math.cos(a) * r * .92, math.sin(a) * r * .92, z)) @ Euler((rnd.uniform(-.5, .35), rnd.uniform(-.5, .5), out - math.pi / 2)).to_matrix().to_4x4()
            leaf(bm, cl, M, L, L * .3, [x * k for x in lin(A)], [x * k for x in lin(B)], "oak")
    elif kind == "blute":
        for i in range(6):
            a = i / 6 * 6.283
            stick(bm, cl, [(0, 0, -.3), (math.cos(a) * .3, math.sin(a) * .3, -.2), (math.cos(a) * .62, math.sin(a) * .62, -.05)], .025, .008, wood)
        for i in range(125):
            r = math.sqrt(rnd.random()) * .76
            a = rnd.random() * 6.283
            z = -.3 + i / 125 * .6
            T = Matrix.Translation((math.cos(a) * r, math.sin(a) * r, z)) @ Euler((rnd.uniform(-.6, .6), rnd.uniform(-.6, .6), rnd.random() * 6)).to_matrix().to_4x4()
            k = rnd.uniform(.8, 1.05)
            for q in range(5):
                M = T @ Matrix.Rotation(q * 1.2566, 4, "Z") @ Euler((.35, 0, 0)).to_matrix().to_4x4()
                leaf(bm, cl, M, .125, .062, [x * k for x in lin(0xf078b0)], [x * k for x in lin(0xffe2f0)], "petal")
            g = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.022, matrix=T @ Matrix.Translation((0, 0, .02)))
            for v in g["verts"]:
                for lo in v.link_loops:
                    lo[cl] = (*lin(0xffd040), 1)
    else:
        # Tannenzweig: Stiel unten Mitte, Spitze oben; ungleiche Seitenzweige mit Lücken, helle junge Spitzen
        def twig(p, q, z, w):
            stick(bm, cl, [(*p, z), ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z + .02), (*q, z - .03)], .013 * w, .004, wood)
            d = Vector((q[0] - p[0], q[1] - p[1], 0))
            n = int(d.length / .0115)
            for k in range(n):
                t = (k + .5) / n
                for s in (-1, 1):
                    ang = math.atan2(d.y, d.x) + s * rnd.uniform(.35, .95)
                    L = rnd.uniform(.085, .125) * (1 - .35 * t)
                    c = rnd.uniform(.7, 1.1) * (.8 + .45 * t)
                    M = Matrix.Translation((p[0] + d.x * t, p[1] + d.y * t, z + rnd.uniform(-.03, .05))) @ Euler((rnd.uniform(-.4, .4), 0, ang - math.pi / 2)).to_matrix().to_4x4()
                    g = t ** 2
                    A = [x * c for x in lin(0x2c6a38)]
                    E = [(x * (1 - g) + y * g) * c for x, y in zip(lin(0x5fa84e), lin(0xa8d868))]
                    leaf(bm, cl, M, L, .0125, A, E, "needle")
        stick(bm, cl, [(0, -.98, 0), (0, 0, 0), (0, .9, 0)], .028, .008, wood)
        twig((0, -.5), (0, .95), .03, 1)
        for i in range(9):
            for s in (-1, 1):
                y = -.84 + i * .178 + rnd.uniform(-.035, .035) + (.05 if s > 0 else 0)
                ln = (.86 * (1 - (i / 9.5) ** 1.5) + .1) * rnd.uniform(.86, 1.05) * (.8 if i == 0 else 1)
                up = rnd.uniform(.42, .6)
                e = (s * min(.93, ln), min(.93, y + ln * up))
                z = rnd.uniform(-.12, .1)
                twig((0, y), e, z, 1)
                # kleine Gabeln an den langen Zweigen
                for f in (.38, .66):
                    if ln < .4:
                        continue
                    b_ = (e[0] * f, y + (e[1] - y) * f)
                    l2 = ln * .3 * rnd.uniform(.8, 1.15)
                    twig(b_, (b_[0] + s * l2 * .45, min(.95, b_[1] + l2)), z + .03, .7)
                    twig(b_, (b_[0] + s * l2 * .95, b_[1] - l2 * .12), z - .03, .7)
    me = bpy.data.meshes.new("l")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("l", me)
    me.materials.append(mat)
    bpy.context.collection.objects.link(ob)
    p = "/tmp/leaf_%d_%s.exr" % (os.getpid(), kind)
    s = bpy.context.scene
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_mode = "RGBA"
    s.render.filepath = p
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(p)
    a = np.array(im.pixels[:], dtype=np.float32).reshape(N, N, 4)
    os.remove(p)
    return a


def bleed(a):
    """Farbe unter die durchsichtigen Stellen ziehen (sonst dunkle Säume)"""
    al = a[..., 3:4]
    rgb = np.where(al > .02, a[..., :3] / np.maximum(al, .02), 0)
    w = (al > .4).astype(np.float32)
    c = rgb * w
    mean = c.sum((0, 1)) / max(1, w.sum())
    out = c.copy()
    k = w.copy()
    for r in (1, 2, 4, 8, 16, 32):
        cs, ks = np.zeros_like(out), np.zeros_like(k)
        for dx, dy in ((r, 0), (-r, 0), (0, r), (0, -r), (r, r), (-r, -r), (r, -r), (-r, r)):
            cs += np.roll(out, (dx, dy), (0, 1))
            ks += np.roll(k, (dx, dy), (0, 1))
        f = k < .5
        out = np.where(f, cs / np.maximum(ks, 1e-3), out)
        k = np.where(f, np.minimum(ks, 1), k)
        k = (k > 0).astype(np.float32)
    out = np.where(k > 0, out, mean)
    return np.concatenate([out, al], -1)


if __name__ == "__main__":
    A = {k: bleed(cluster(k, i + 3)) for i, k in enumerate(("laub", "nadel", "blute", "herbst"))}
    # Bildzeilen laufen bei Blender von unten nach oben
    top = np.concatenate([A["laub"], A["nadel"]], 1)
    bot = np.concatenate([A["blute"], A["herbst"]], 1)
    full = np.concatenate([bot, top], 0)
    rgb = np.clip(full[..., :3], 0, 1)
    rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055)
    full = np.concatenate([rgb, np.clip(full[..., 3:], 0, 1)], -1).astype(np.float32)
    # Rand der Felder frei halten
    for y0 in (0, N):
        for x0 in (0, N):
            for e in range(3):
                full[y0 + e, x0:x0 + N, 3] = full[y0 + N - 1 - e, x0:x0 + N, 3] = 0
                full[y0:y0 + N, x0 + e, 3] = full[y0:y0 + N, x0 + N - 1 - e, 3] = 0
    im = bpy.data.images.new("o", 2 * N, 2 * N, alpha=True, float_buffer=False)
    im.colorspace_settings.name = "sRGB"
    im.alpha_mode = "CHANNEL_PACKED"
    im.pixels.foreach_set(full.ravel())
    im.filepath_raw = os.path.abspath(OUT)
    im.file_format = "WEBP"
    im.save(quality=88)
    print("geschrieben", os.path.getsize(OUT) // 1024, "KB")
