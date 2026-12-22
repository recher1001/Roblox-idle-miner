/* ==========================================================================
   mine3d.js - das Aussehen der Mine: Felswände, Türstöcke, Schienen, Loren,
   Erzadern, Laternen, Aufzug, Leiter und Zaun. Alle Modelle kommen aus Blender
   (assets3d.js) und werden als Instanzen gezeichnet (schnell auf iPad/Handy).
   Kollision und Klickflächen bleiben in world3d.js.
   ========================================================================== */
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var Mi = {};
  IM.Mine3D = Mi;

  var T = null;
  var api = null;
  var X0 = 17; // Mitte einer Ebene in der Welt (x -4..38)
  var tintMats = {};
  var NAMES = ["mineShell", "mineSide", "mineTimber", "mineCart", "mineHeap", "mineOre", "mineGem", "mineCrate", "mineProps", "mineProps2", "elevSeg", "elevTop", "elevWheel", "elevCabin", "mineLadder", "mineSteg", "mineFence", "mineBoards"];

  /** true, wenn alle Modelle da sind (sonst baut world3d.js die einfache Mine) */
  Mi.init = function (a) {
    var As = IM.Assets;
    Mi.ok = !!(As && As.has && NAMES.every(As.has));
    api = a;
    T = a.THREE;
    return Mi.ok;
  };

  // ---- Material für eingefärbte Modelle (Erz, Haufen) ----
  function tintMat(kind, color) {
    var k = kind + (color === undefined ? "" : color);
    if (tintMats[k]) return tintMats[k];
    var o = { vertexColors: true };
    var m;
    var glow = kind === "gem" ? 0.55 : kind === "ore" ? 0.16 : kind === "rock" ? 0.1 : 0.08;
    if (api.Q <= 0) m = new T.MeshLambertMaterial(o);
    else {
      o.roughness = kind === "gem" ? 0.18 : kind === "rock" ? 0.92 : 0.42;
      o.metalness = kind === "gem" ? 0.05 : kind === "rock" ? 0 : 0.25;
      m = new T.MeshStandardMaterial(o);
    }
    if (color !== undefined) oreColor(color, m.color);
    // leuchtet ein wenig in der eigenen Farbe
    m.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * " + glow.toFixed(2) + ";");
    };
    m.customProgramCacheKey = function () {
      return "tint" + glow;
    };
    if (IM.Tex && (kind === "rock" || kind === "heap")) IM.Tex.wrap(m, { layer: kind === "rock" ? IM.Tex.L.fels : IM.Tex.L.kies });
    m.userData.shared = true;
    tintMats[k] = m;
    return m;
  }
  function oreColor(hex, out) {
    var c = (out || new T.Color()).setHex(hex);
    var top = Math.max(c.r, c.g, c.b);
    if (top < 0.12) c.multiplyScalar(0.12 / Math.max(top, 0.005)); // Kohle nicht ganz schwarz
    return c;
  }
  /** Felsfarbe der Ebene: kräftiger und heller als der Rohwert */
  function rockColor(hex) {
    var c = new T.Color().setHex(hex);
    var hsl = c.getHSL({});
    c.setHSL(hsl.h, Math.min(0.5, hsl.s * 1.9 + 0.04), 0.5);
    var top = Math.max(c.r, c.g, c.b);
    return c.multiplyScalar(0.95 / top);
  }

  // ---- Instanzen ----
  var dummy = null;
  function xf(x, y, z, ry, sx, sy, sz, rx, rz) {
    if (!dummy) dummy = new T.Object3D();
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx || 0, ry || 0, rz || 0, "YXZ");
    dummy.scale.set(sx || 1, sy || sx || 1, sz || sx || 1);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  }
  // eigenes Leucht-Material: das gemeinsame wird auch ohne Instanzen benutzt
  function lampMat() {
    if (!tintMats.lamp) {
      tintMats.lamp = new T.MeshBasicMaterial({ vertexColors: true });
      tintMats.lamp.color.setRGB(1.7, 1.5, 1.2);
      tintMats.lamp.userData.shared = true;
    }
    return tintMats.lamp;
  }
  /** list: [{ m: Matrix4, c: Color }]; tint = Material-Art oder leer */
  function inst(group, name, list, tint, noCast) {
    if (!list.length) return [];
    var As = IM.Assets;
    var mats = As.mats(T, api.Q);
    return ["std", "metal", "glow"].map(function (part) {
      var geo = As.geo(T, name, part);
      if (!geo) return null;
      var mesh = new T.InstancedMesh(geo, tint ? tintMat(tint) : part === "glow" ? lampMat() : mats[part], list.length);
      list.forEach(function (e, i) {
        mesh.setMatrixAt(i, e.m);
        if (e.c) mesh.setColorAt(i, e.c);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.castShadow = part !== "glow" && api.Q >= 1 && !noCast;
      mesh.receiveShadow = part !== "glow" && api.Q >= 1;
      group.add(mesh);
      return mesh;
    }).filter(Boolean);
  }

  // ---- fester Teil: Schacht, Aufzug, Leiter, Zaun ----
  Mi.buildStatic = function (o) {
    var i;
    var P = o.pit;
    var LH = o.LH;
    // Leiter
    var lad = [];
    for (i = 0; i < Math.ceil((LH * o.MAXL + 6) / 14); i++) lad.push({ m: xf((P.lx0 + P.lx1) / 2, 2 - 14 * (i + 1), P.front - 1.3) });
    inst(o.group, "mineLadder", lad, "", true);
    // Stege
    var st = [];
    for (i = 1; i <= o.MAXL; i++) st.push({ m: xf(P.lx0, -LH * i, P.back + 12) });
    inst(o.group, "mineSteg", st);
    // Zaun: vorne eigene Gruppe (in der Minenansicht unsichtbar)
    var n = 7;
    var len = P.lx0 - 1 - P.x0;
    var fr = [];
    for (i = 0; i < n; i++) fr.push({ m: xf(P.lx0 - 1 - (i * len) / n, 0, P.front + 0.35, Math.PI, len / n / 6, 1, 1) });
    inst(o.front, "mineFence", fr);
    var fe = [];
    var d = (P.front - P.back) / 4;
    for (i = 0; i < 4; i++) {
      fe.push({ m: xf(P.x0 - 0.35, 0, P.front - i * d, Math.PI / 2, d / 6, 1, 1) });
      fe.push({ m: xf(P.x1 + 0.35, 0, P.back + i * d, -Math.PI / 2, d / 6, 1, 1) });
    }
    for (i = 0; i < 8; i++) fe.push({ m: xf(P.x0 + (i * (P.x1 - P.x0)) / 8, 0, P.back - 0.35, 0, (P.x1 - P.x0) / 48, 1, 1) });
    inst(o.group, "mineFence", fe);
    // Aufzug: Gerüst bis ganz nach unten, Kopf mit Seilrad, Korb
    var E = o.elev;
    var seg = [];
    for (var y = E.top; y > P.bottom; y -= 14) seg.push({ m: xf(E.x, y - 14, E.z) });
    inst(o.group, "elevSeg", seg);
    var top = api.asset("elevTop");
    top.position.set(E.x, E.top, E.z);
    o.group.add(top);
    var wheel = api.asset("elevWheel");
    wheel.position.set(E.x, E.top + 3.3, E.z);
    o.group.add(wheel);
    return { wheel: wheel, cabin: api.asset("elevCabin") };
  };

  /** Kiste (4 x 3 x 4), gestreckt auf die gewünschte Größe */
  Mi.crate = function (group, x, y, z, sx, sy, sz) {
    var g = api.asset("mineCrate");
    g.position.set(x, y, z);
    g.scale.set(sx / 4, sy / 3, sz / 4);
    group.add(g);
    return g;
  };
  /** Erzhaufen in einer Farbe; Höhe wird über scale.y gesteuert */
  Mi.heap = function (sx, sy, sz, hex) {
    var m = new T.Mesh(IM.Assets.geo(T, "mineHeap", "std"), tintMat("heap", hex));
    m.scale.set(sx, sy, sz);
    m.receiveShadow = api.Q >= 1;
    return m;
  };
  Mi.setHeap = function (mesh, hex) {
    mesh.material = tintMat("heap", hex);
  };
  Mi.cart = function () {
    return api.asset("mineCart");
  };

  // ---- Lichtschein der Laternen ----
  var glowTex = null;
  function halo(group, pts) {
    if (!glowTex) {
      var cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      var g = cv.getContext("2d");
      if (!g) return;
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,205,120,.75)");
      gr.addColorStop(0.25, "rgba(255,170,80,.28)");
      gr.addColorStop(1, "rgba(255,140,50,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      glowTex = new T.CanvasTexture(cv);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    var mat = new T.PointsMaterial({ map: glowTex, size: 9, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    mat.userData.shared = true;
    var p = new T.Points(geo, mat);
    p.frustumCulled = false;
    group.add(p);
  }

  // Vorderste Felsstelle an (x, y) der Rückwand, damit Erz wirklich im Fels steckt
  var wall = null;
  function wallZ(x, y) {
    if (!wall) {
      var a = IM.Assets.geo(T, "mineShell", "std").attributes.position.array;
      wall = [];
      for (var i = 0; i < a.length; i += 3) if (a[i + 1] > 1 && a[i + 1] < 12 && a[i + 2] < 3 && a[i] > -21.5) wall.push([a[i], a[i + 1], a[i + 2]]);
    }
    var best = 1e9;
    var z = 1;
    for (var k = 0; k < wall.length; k++) {
      var w = wall[k];
      var d = (w[0] - x) * (w[0] - x) + (w[1] - y) * (w[1] - y);
      if (d < best) {
        best = d;
        z = w[2];
      }
    }
    return z;
  }

  /** Alle offenen Ebenen; list: [{ i, y, rock, ore, rng }], locked: { y, rock } | null, floorY: Schuttboden */
  Mi.buildLevels = function (o) {
    var P = o.pit;
    var shell = [];
    var side = [];
    var frontSide = [];
    var timber = [];
    var carts = [];
    var heaps = [];
    var props = [[], []];
    var ore = [];
    var gem = [];
    var lamps = [];
    function rockAt(y, c) {
      shell.push({ m: xf(X0, y, P.back), c: c });
      side.push({ m: xf(P.x0, y, (P.back + P.front) / 2), c: c });
      side.push({ m: xf(P.x1, y, (P.back + P.front) / 2, Math.PI), c: c });
      frontSide.push({ m: xf(P.x0 + 13, y, P.front, Math.PI / 2), c: c });
      frontSide.push({ m: xf(P.x1 - 11, y, P.front, Math.PI / 2, 1, 1, 0.92), c: c });
    }
    o.list.forEach(function (L) {
      var c = rockColor(L.rock);
      var oc = oreColor(L.ore);
      var r = L.rng;
      rockAt(L.y, c);
      timber.push({ m: xf(X0, L.y, P.back) });
      carts.push({ m: xf(X0 + 16, L.y + 0.42, P.back + 3.2) });
      heaps.push({ m: xf(X0 + 16, L.y + 2.95, P.back + 3.2, 0, 3.5, 1.5, 2.4), c: oc });
      props[L.i % 2].push({ m: xf(X0 + 18.4, L.y + 0.1, P.back + 7.6, -0.5) });
      lamps.push(X0 - 9, L.y + 8.6, P.back + 8.2, X0 + 11, L.y + 8.6, P.back + 8.2);
      // Erzadern: schräge Linien im Fels, dazu eine Stelle genau dort, wo der Kumpel hackt
      var out = L.i >= 6 ? gem : ore;
      function put(wx, wy, s) {
        out.push({ m: xf(wx, L.y + wy, P.back + wallZ(wx - X0, wy) - 0.1, r(-0.25, 0.25), s, s, s, r(-0.25, 0.25), r(0, 6.28)), c: oc });
      }
      put(o.digX(L.i) + 0.6, 2.7, 1.25);
      put(o.digX(L.i) + 1.9, 3.7, 0.8);
      for (var v = 0; v < 3; v++) {
        var x = 6 + v * 10 + r(-1, 2);
        var y = r(3, 5);
        var up = r(0.35, 0.75);
        for (var k = 0; k < 4; k++) {
          var s = (1.35 - Math.abs(k - 1.4) * 0.28) * r(0.85, 1.15);
          if (x < 35.5) put(x, Math.min(9.8, y), s);
          x += r(1.5, 2.2);
          y += up * 2 + r(-0.5, 0.5);
        }
      }
    });
    var boards = [];
    if (o.locked) {
      rockAt(o.locked.y, rockColor(o.locked.rock));
      boards.push({ m: xf(X0, o.locked.y, P.back) });
    }
    // Schuttboden über den noch nicht gegrabenen Ebenen
    if (o.floorY !== null) {
      for (var f = 0; f < 3; f++) side.push({ m: xf(P.lx1 - 7 - f * 14 + 5, o.floorY + 0.02, (P.back + P.front) / 2, 0, 0.35, 1, 1, 0, Math.PI / 2), c: rockColor(o.floorRock) });
    }
    inst(o.group, "mineShell", shell, "rock");
    inst(o.group, "mineSide", side, "rock", true);
    inst(o.front, "mineSide", frontSide, "rock", true);
    inst(o.group, "mineTimber", timber);
    inst(o.group, "mineCart", carts);
    inst(o.group, "mineHeap", heaps, "heap", true);
    inst(o.group, "mineProps", props[0]);
    inst(o.group, "mineProps2", props[1]);
    inst(o.group, "mineOre", ore, "ore", true);
    inst(o.group, "mineGem", gem, "gem", true);
    inst(o.group, "mineBoards", boards);
    if (lamps.length && api.Q >= 1) halo(o.group, lamps);
  };
})(typeof window !== "undefined" ? window : globalThis);
