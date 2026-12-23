/*
  cull.js - nur zeichnen, was man sieht
  =====================================
  Viele Bäume, Büsche und Steine teilen sich ein Netz (InstancedMesh). Die Grafikkarte
  rechnet sonst immer alle, auch die hinter der Kamera. Hier werden bei jeder größeren
  Kamerabewegung nur die sichtbaren (und die ganz nahen, wegen der Schatten) vorne in die
  Liste sortiert. Am Bild ändert sich dadurch nichts.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Cu = {};
  IM.Cull = Cu;
  var KEEP = 34; // so nah bleibt alles, auch hinter der Kamera (wirft Schatten ins Bild)
  var WIDE = 7; // Grad Rand, damit beim Drehen nichts aufploppt
  var T = null;
  var world = []; // Listen der Standardwelt
  var last = { x: 1e9, y: 0, z: 0, dx: 0, dy: 0, dz: 0, f: 0, a: 0, L: null };
  var pl = new Float32Array(16); // 4 Seiten-Ebenen
  var dir = null;
  var idxN = new Int32Array(4096);
  var idxF = new Int32Array(4096);

  /** Größe aller Teile zusammen: Mittelpunkt (nur Höhe) und Radius */
  function ballOf(meshes) {
    var lo = 1e9, hi = -1e9, r = 0;
    meshes.forEach(function (m) {
      var g = m.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      var b = g.boundingBox;
      lo = Math.min(lo, b.min.y);
      hi = Math.max(hi, b.max.y);
      r = Math.max(r, Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)));
    });
    return { y: (lo + hi) / 2, r: Math.hypot(r, (hi - lo) / 2) };
  }
  function side(meshes, src, col, dyn) {
    if (!meshes || !meshes.length) return null;
    // Puffer mit festem Platz für alle, geteilt von allen Teilen
    var m = new T.InstancedBufferAttribute(new Float32Array(src), 16);
    var c = col ? new T.InstancedBufferAttribute(new Float32Array(col), 3) : null;
    m.usage = T.DynamicDrawUsage;
    if (c) c.usage = T.DynamicDrawUsage;
    meshes.forEach(function (q) {
      q.instanceMatrix = m;
      if (c) q.instanceColor = c;
      q.frustumCulled = false;
    });
    return { m: m, c: c, meshes: meshes, prev: null, n: -1 };
  }
  /**
   * o = { src: Matrizen, col: Farben, near: [Netze], far: [Netze] | leer, dist: ab da far, max: Sichtweite }
   */
  Cu.make = function (o) {
    T = root.THREE;
    var n = o.src.length / 16;
    var b = ballOf(o.near.concat(o.far || []));
    var sp = new Float32Array(n * 4);
    for (var i = 0; i < n; i++) {
      var k = i * 16;
      var a = o.src;
      var sx = Math.hypot(a[k], a[k + 1], a[k + 2]);
      var sy = Math.hypot(a[k + 4], a[k + 5], a[k + 6]);
      sp[i * 4] = a[k + 12] + a[k + 4] * b.y;
      sp[i * 4 + 1] = a[k + 13] + a[k + 5] * b.y;
      sp[i * 4 + 2] = a[k + 14] + a[k + 6] * b.y;
      sp[i * 4 + 3] = b.r * Math.max(sx, sy) + 0.6; // + Wind
    }
    if (idxN.length < n) {
      idxN = new Int32Array(n + 512);
      idxF = new Int32Array(n + 512);
    }
    return { src: o.src, col: o.col, count: n, sp: sp, near: side(o.near, o.src, o.col), far: side(o.far, o.src, o.col), dist: o.dist || 1e9, max: o.max || 1e9 };
  };
  /** Netz der Standardwelt anmelden (steht fest, viele Stück); max = Sichtweite */
  Cu.add = function (mesh, max) {
    var g = mesh.geometry;
    if (mesh.count < 6 && !max) return;
    for (var k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute) return;
    mesh.updateMatrixWorld(true);
    world.push(Cu.make({ src: mesh.instanceMatrix.array, col: mesh.instanceColor && mesh.instanceColor.array, near: [mesh], max: max }));
  };
  Cu.world = function () {
    return world;
  };

  /** Großes Netz (Boden) in Stücke teilen, damit nur die im Bild gezeichnet werden */
  Cu.split = function (mesh, deep) {
    T = root.THREE;
    var g = mesh.geometry;
    var I = g.index.array;
    var P = g.attributes.position.array;
    var n = I.length / 3;
    var ord = new Uint32Array(n);
    for (var i = 0; i < n; i++) ord[i] = i;
    function mid(t, k) {
      return P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k];
    }
    var out = [];
    (function cut(L, d) {
      if (!d) return void out.push(L);
      var lo = [1e9, 1e9], hi = [-1e9, -1e9];
      for (var i = 0; i < L.length; i++)
        for (var k = 0; k < 2; k++) {
          var v = mid(L[i], k * 2);
          lo[k] = Math.min(lo[k], v);
          hi[k] = Math.max(hi[k], v);
        }
      var ax = hi[0] - lo[0] > hi[1] - lo[1] ? 0 : 2;
      L.sort(function (a, b) {
        return mid(a, ax) - mid(b, ax);
      });
      cut(L.slice(0, L.length >> 1), d - 1);
      cut(L.slice(L.length >> 1), d - 1);
    })(ord, deep);
    out.forEach(function (L, q) {
      var id = new Uint32Array(L.length * 3);
      var bb = new T.Box3();
      var v = new T.Vector3();
      for (var i = 0; i < L.length; i++)
        for (var k = 0; k < 3; k++) {
          var j = (id[i * 3 + k] = I[L[i] * 3 + k]);
          bb.expandByPoint(v.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]));
        }
      var c = new T.BufferGeometry();
      for (var a in g.attributes) c.setAttribute(a, g.attributes[a]);
      c.setIndex(new T.BufferAttribute(id, 1));
      c.boundingBox = bb;
      c.boundingSphere = bb.getBoundingSphere(new T.Sphere());
      if (!q) {
        mesh.geometry = c;
        mesh.frustumCulled = true;
        return;
      }
      var m = new T.Mesh(c, mesh.material);
      m.receiveShadow = mesh.receiveShadow;
      m.castShadow = mesh.castShadow;
      mesh.add(m);
    });
  };

  function put(S, idx, n, set) {
    var i, k;
    var same = S.n === n && S.prev;
    if (same) for (i = 0; i < n; i++) if (S.prev[i] !== idx[i]) { same = false; break; }
    if (!same) {
      if (!S.prev) S.prev = new Int32Array(set.count);
      var m = S.m.array;
      var c = S.c && S.c.array;
      var from = -1;
      for (i = 0; i < n; i++) {
        var q = idx[i];
        if (S.n > i && S.prev[i] === q) continue; // steht schon richtig
        if (from < 0) from = i;
        S.prev[i] = q;
        for (k = 0; k < 16; k++) m[i * 16 + k] = set.src[q * 16 + k];
        if (c) for (k = 0; k < 3; k++) c[i * 3 + k] = set.col[q * 3 + k];
      }
      if (from >= 0) {
        S.m.updateRange.offset = 0;
        S.m.updateRange.count = n * 16;
        S.m.needsUpdate = true;
        if (c) {
          S.c.updateRange.offset = 0;
          S.c.updateRange.count = n * 3;
          S.c.needsUpdate = true;
        }
      }
      S.n = n;
    }
    for (i = 0; i < S.meshes.length; i++) {
      S.meshes[i].count = n;
      S.meshes[i].visible = n > 0;
    }
  }
  function planes(cam) {
    // Seiten des Sichtfelds, etwas weiter offen als das Bild
    var e = cam.matrixWorld.elements;
    var h = Math.min(1.45, ((cam.fov / 2 + WIDE) * Math.PI) / 180);
    var ty = Math.tan(h);
    var tx = Math.tan(Math.min(1.45, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + (WIDE * Math.PI) / 180));
    for (var i = 0; i < 4; i++) {
      var s = i % 2 ? -1 : 1;
      var o = i < 2 ? 0 : 4;
      var t = i < 2 ? tx : ty;
      var l = 1 / Math.sqrt(1 + t * t);
      // Normale zeigt nach innen: seitlich * s - vorne(z) * t
      pl[i * 4] = (e[o] * s - e[8] * t) * l;
      pl[i * 4 + 1] = (e[o + 1] * s - e[9] * t) * l;
      pl[i * 4 + 2] = (e[o + 2] * s - e[10] * t) * l;
    }
  }
  function sort(set, x, y, z, q, all) {
    var sp = set.sp;
    var nn = 0;
    var nf = 0;
    var max = set.max * q;
    var dist = set.dist * q;
    for (var i = 0; i < set.count; i++) {
      var k = i * 4;
      var dx = sp[k] - x;
      var dy = sp[k + 1] - y;
      var dz = sp[k + 2] - z;
      var r = sp[k + 3];
      if (!all) {
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > max + r || d * 0.0045 > r) continue; // zu weit oder nur noch ein Punkt
        if (d > KEEP + r) {
          var out = false;
          for (var p = 0; p < 16; p += 4)
            if (dx * pl[p] + dy * pl[p + 1] + dz * pl[p + 2] < -r) {
              out = true;
              break;
            }
          if (out) continue;
        }
        if (set.far && d > dist) {
          idxF[nf++] = i;
          continue;
        }
      }
      idxN[nn++] = i;
    }
    put(set.near, idxN, nn, set);
    if (set.far) put(set.far, idxF, nf, set);
  }
  /** nach der Kamera, vor dem Zeichnen; lists = Pflanzen des Gebiets oder nichts (Standardwelt) */
  Cu.tick = function (cam, q, lists, all) {
    T = root.THREE;
    var L = lists || world;
    if (!L.length) return;
    cam.updateMatrixWorld();
    if (!dir) dir = new T.Vector3();
    cam.getWorldDirection(dir);
    var P = cam.position;
    var far = Math.abs(P.x - last.x) + Math.abs(P.y - last.y) + Math.abs(P.z - last.z);
    if (!all && L === last.L && far < 1.2 && dir.x * last.dx + dir.y * last.dy + dir.z * last.dz > 0.9988 && Math.abs(cam.fov - last.f) < 2 && Math.abs(cam.aspect - last.a) < 0.01) return;
    last.x = all ? 1e9 : P.x;
    last.y = P.y;
    last.z = P.z;
    last.dx = dir.x;
    last.dy = dir.y;
    last.dz = dir.z;
    last.f = cam.fov;
    last.a = cam.aspect;
    last.L = L;
    planes(cam);
    for (var i = 0; i < L.length; i++) sort(L[i], P.x, P.y, P.z, q, all);
  };
})(typeof window !== "undefined" ? window : globalThis);
