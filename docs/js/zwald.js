/*
  zwald.js - Flüsterwald: der große Zauberwald
  ============================================
  Lager mit Förster Falk, Bach mit Holzbrücke, Blumenlichtung, See mit Wasserfall,
  Hütte von Oma Hilde, Moos-Ruine, Pilzhain mit Trampolin-Pilzen und der
  Riesenbaum mit dem Waldkönig. Alles macht auch ohne Mission Spaß.
  Modelle: tools/blender_wald.py -> assets_wald.js. Koordinaten hier sind
  Gebietskoordinaten (Mitte 0,0), Welt = + OX/OZ.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Zones || !IM.Brawl) return;
  var G = IM.Game;
  var P = IM.Progress;
  var Zs = IM.Zones;
  var Br = IM.Brawl;
  var Mdl = IM.Models;
  var Pl = IM.Play;
  var doc = root.document;
  var Wa = {};
  IM.Wald = Wa;
  var OX = -3000;
  var OZ = 0;
  var X = null;
  var T = null;
  var Z = null;
  var Q = 1;
  var clock = 0;
  var sm = Zs.smooth;

  // ------------------------------------------------------------------
  // Landschaft
  // ------------------------------------------------------------------
  var WY = 4; // Wasserhöhe
  // Ort: x, z, Radius ohne Bäume, Bodenhöhe
  var PL = {
    lager: [0, 165, 22, 7.6],
    lichtung: [0, 18, 44, 7],
    huette: [-118, 94, 20, 8.2],
    ruine: [122, 2, 23, 15],
    riesenbaum: [0, -150, 34, 9.5],
    hain: [96, -98, 24, 7.6],
  };
  var KEYS = Object.keys(PL);
  var WAYS = [
    [[0, 186], [0, 150], [5, 118], [0, 92], [0, 64], [0, 18]],
    [[0, 18], [8, -28], [-6, -72], [0, -120]],
    [[0, 18], [48, 32], [88, 14], [122, 2]],
    [[4, 124], [-48, 118], [-86, 104], [-118, 94]],
    [[8, -28], [48, -52], [96, -98]],
    [[0, 18], [-46, 4], [-84, -40]],
    [[122, 2], [128, -44], [96, -98]],
  ];
  var LAKE = [-136, -46, 48];
  var POND = [196, 118, 24];
  var RIVER = [[-104, -8], [-62, 42], [-26, 74], [0, 78], [30, 74], [62, 62], [118, 84], [196, 118]];
  var CLIFF = [-190, -68, 30];

  function dist(a, x, z) {
    return Math.hypot(x - a[0], z - a[1]);
  }
  function wayDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < WAYS.length; i++) b = Math.min(b, Zs.pathDist(WAYS[i], x, z));
    return b;
  }
  function height(x, z) {
    var r = Math.hypot(x, z);
    var h = Math.max(5.6, 9 + (Zs.fbm(x * 0.012 + 3, z * 0.012 + 8, 4) - 0.5) * 34 + (Zs.fbm(x * 0.05, z * 0.05, 2) - 0.5) * 3);
    if (r < 330) h = 7 + (h - 7) * (0.12 + 0.88 * sm(5, 34, wayDist(x, z)));
    for (var i = 0; i < KEYS.length; i++) {
      var p = PL[KEYS[i]];
      h = p[3] + (h - p[3]) * sm(p[2], p[2] + 26, dist(p, x, z));
    }
    // Felsen mit Wasserfall
    var c = dist(CLIFF, x, z);
    if (c < 60) h += 25 * sm(CLIFF[2], CLIFF[2] - 9, c + (Zs.fbm(x * 0.09, z * 0.09, 2) - 0.5) * 5);
    // Berge rundherum: erst bewaldete Hänge, dann zackiger Fels
    if (r > 236) {
      var n = Zs.fbm(x * 0.0085 + 40, z * 0.0085 - 12, 4);
      var ridge = 1 - Math.abs(2 * n - 1);
      h += sm(236, 330, r) * (10 + 44 * Zs.fbm(x * 0.013, z * 0.013, 2)) + sm(300, 400, r) * (6 + 135 * ridge * ridge * ridge) + sm(310, 350, r) * (Zs.fbm(x * 0.05, z * 0.05, 3) - 0.5) * 30 * ridge;
    }
    h = 0.4 + (h - 0.4) * sm(LAKE[2] * 0.62, LAKE[2] + 7, dist(LAKE, x, z) + (c < 60 ? 0 : (Zs.fbm(x * 0.04, z * 0.04, 2) - 0.5) * 10));
    h = 0.8 + (h - 0.8) * sm(POND[2] * 0.6, POND[2] + 7, dist(POND, x, z));
    var rv = Zs.pathDist(RIVER, x, z);
    if (rv < 20) h = 1.7 + (h - 1.7) * sm(3.2, 11, rv);
    return h;
  }
  function deepForest(x, z) {
    var r = Math.hypot(x, z);
    return 0.5 * sm(44, 70, dist(PL.lichtung, x, z)) * (1 - sm(225, 262, r)) * sm(4, 14, wayDist(x, z));
  }
  var paint = Zs.painter({
    a: 0x3a8a24, b: 0x64a830, dry: 0x7ea83a, dryAt: 90, floor: 0x3c7a20, seed: 9, water: WY, beach: 1.3, snow: 128,
    way: wayDist, wayW: 4.4, forest: deepForest, bare: [[0, 160, 9], [-114, 104, 6]],
  });

  Zs.def({
    id: "wald",
    name: "Flüsterwald",
    icon: "🌲",
    text: "Leuchtpilze, Rehe und der Waldkönig",
    ox: OX,
    oz: OZ,
    R: 246,
    M: 150,
    lv: 2,
    height: height,
    paint: paint,
    spawn: [0, 186, Math.PI],
    fog: [0xbfe6d8, 0.0021, 0.45],
    water: { y: WY, deep: 0x176a86, shallow: 0x4cc4b4 },
    build: build,
    tick: tick,
    enter: enter,
    npcs: [
      { id: "foerster", name: "Falk", x: 7, z: 158, ry: 0.5 },
      { id: "kraeuter", name: "Oma Hilde", x: -109, z: 100, ry: 0.8 },
    ],
    klang: [["bach", OX, OZ + 78, 0.7], ["bach", OX - 150, OZ - 52, 1], ["bach", OX + 62, OZ + 62, 0.5], ["wind", OX, OZ - 190, 0.4]],
    admin: adminList,
    adminDo: adminDo,
  });
  var D = Zs.get("wald");

  // ------------------------------------------------------------------
  // Speicherdaten: wann welche Truhe geöffnet wurde, Siege
  // ------------------------------------------------------------------
  var CHESTS = ["wasserfall", "turm", "stamm", "pilz", "bruecke"];
  var REFILL = 1800;
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    var r = raw && raw.Wald && typeof raw.Wald === "object" ? raw.Wald : {};
    var c = r.C && typeof r.C === "object" ? r.C : {};
    var o = { C: {}, K: 0 };
    CHESTS.forEach(function (k) {
      if (typeof c[k] === "number" && isFinite(c[k])) o.C[k] = c[k];
    });
    if (typeof r.K === "number" && isFinite(r.K)) o.K = Math.max(0, Math.min(1e9, Math.floor(r.K)));
    d.Wald = o;
  };
  function save() {
    if (!G.data) return { C: {}, K: 0 };
    if (!G.data.Wald) G.data.Wald = { C: {}, K: 0 };
    return G.data.Wald;
  }

  // ---- kleine Helfer ----
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function event(typ, id, n) {
    if (IM.Story && IM.Story.event) IM.Story.event(typ, { zone: "wald", id: id, n: n || 1 });
  }
  function live(o) {
    o.traverse(function (q) {
      q.userData.live = true;
    });
    return o;
  }
  function gift(sec, xp, items) {
    var t = "+" + IM.Extra.pay(sec);
    P.addXp(xp);
    for (var i = 0; i < (items || 0) && IM.Items; i++) {
      var id = IM.Items.roll(false);
      IM.Items.add(id, 1);
      t += " · " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name;
    }
    return t;
  }
  function burst(x, y, z, n) {
    var C = [[1, 0.85, 0.25], [1, 0.45, 0.6], [0.45, 1, 0.6], [0.5, 0.8, 1]];
    for (var i = 0; i < n; i++) Pl.puff({ x: x, y: y, z: z, vx: (Math.random() - 0.5) * 16, vy: 9 + Math.random() * 11, vz: (Math.random() - 0.5) * 16, s: 0.7, life: 1.2, c: C[i % 4], a: 1, g: 24, kind: i % 2 });
  }
  function boxAt(x, z, r, h, y0) {
    var y = y0 === undefined ? Z.h(x, z) : y0;
    return Z.solid(x - r, y - 1, z - r, x + r, y + h, z + r, { noRay: true });
  }
  function put(name, x, z, ry, s, sink) {
    return Z.model(name, x, z, ry, s || 1, sink || 0);
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var hops = [];
  var pilze = [];
  var bells = [];
  var chests = [];
  var npcs = [];
  var deer = [];
  var hares = [];
  var FX = {};

  function trees(K, still) {
    // ferne Bäume: nur Laub und ein einfacher Stamm (spart sehr viele Dreiecke)
    var tg = new T.CylinderGeometry(0.36, 0.62, 9, 5, 1, true);
    tg.translate(0, 4.5, 0);
    var n = tg.attributes.position.count;
    var c = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) c.set([0.16, 0.09, 0.045], i * 3);
    tg.setAttribute("color", new T.BufferAttribute(c, 3));
    var on = IM.Trees && IM.Trees.on;
    ["oak", "oak2", "blossom", "herbst", "herbst2", "pine"].forEach(function (k) {
      var o = {};
      Object.keys(K[k]).forEach(function (q) {
        o[q] = K[k][q];
      });
      if (on) o.far = [K[k].far[0], [tg, still]];
      o.max = 330;
      o.dist = 72;
      K["w" + k] = o;
      // Hänge: immer die ferne Fassung
      K["f" + k] = { near: on ? (k === "pine" ? [K[k].far[0]] : [K[k].far[0], [tg, still]]) : K[k].far, dist: 1200, max: 1200, shadow: false, sink: 0.2, tall: 18 };
    });
  }
  function clear(x, z, m) {
    if (wayDist(x, z) < 5.5 + m * 0.7 || dist(LAKE, x, z) < LAKE[2] + 6 || dist(POND, x, z) < POND[2] + 5 || Zs.pathDist(RIVER, x, z) < 9 + m || dist(CLIFF, x, z) < CLIFF[2] + 3) return false;
    for (var i = 0; i < KEYS.length; i++) if (dist(PL[KEYS[i]], x, z) < PL[KEYS[i]][2] + m) return false;
    for (i = 0; i < keep.length; i++) if (dist(keep[i], x, z) < keep[i][2] + m) return false;
    return true;
  }
  var keep = []; // weitere freie Kreise

  function build(z) {
    Z = z;
    X = Pl.X;
    T = X.THREE;
    Q = X.Q;
    var K = Zs.kit();
    var r = Zs.rng(4242);
    var still = IM.Scenery.plantMaterial(0, "z0");
    trees(K, still);
    ["blumeRot", "blumeLila", "blumeGelb"].forEach(function (n) {
      K[n] = { near: K.asset(n, still), dist: 100, shadow: false, tall: 3 };
    });
    var names = { lager: ["Waldlager", "🏕️"], huette: ["Kräuterhütte", "🏡"], ruine: ["Moos-Ruine", "🏛️"], riesenbaum: ["Riesenbaum", "🌳"] };
    ["lager", "huette", "ruine", "riesenbaum"].forEach(function (k) {
      var s = z.spot(k, PL[k][0], PL[k][1], names[k][0], names[k][1]);
      s.r = PL[k][2];
      s.dx = 0;
      s.dz = k === "riesenbaum" ? 40 : k === "lager" ? 12 : 13;
    });
    var bs = z.spot("bruecke", 0, 78, "Alte Holzbrücke", "🌉");
    bs.r = 12;
    bs.dz = 16;

    lager();
    bruecke();
    huette();
    ruine();
    hain();
    baum(K);
    fall();
    lichtung();

    // ---- Bewuchs ----
    var inside = function (x, y, m) {
      return Math.hypot(x, y) < 252 && clear(x, y, m);
    };
    K.sow(z, r, inside, [
      ["woak", 470, 0.95, 1.75, 3],
      ["woak2", 330, 0.95, 1.7, 3],
      ["wherbst", 44, 0.9, 1.5, 3],
      ["wblossom", 26, 0.9, 1.3, 3],
      ["wpine", 210, 1.0, 1.9, 3],
      ["bush", 330, 0.7, 1.5, 0.6],
      ["fern", 620, 0.9, 1.9, 0],
      ["mushroom", 150, 0.7, 1.6, 0],
      ["rock", 60, 0.7, 2.6, 1],
      ["rock2", 40, 0.8, 2.4, 1],
      ["stump", 22, 0.9, 1.6, 1],
      ["log", 18, 0.9, 1.4, 2],
      ["blumeLila", 120, 0.9, 1.3, 0],
      ["blumeGelb", 110, 0.9, 1.3, 0],
      ["blumeRot", 70, 0.9, 1.3, 0],
    ], 252);
    var slope = function (x, y) {
      var q = Math.hypot(x, y);
      if (q < 250 || q > 368) return false;
      // nicht an Steilwände und Grate
      return Math.abs(height(x + 4, y) - height(x - 4, y)) + Math.abs(height(x, y + 4) - height(x, y - 4)) < 13;
    };
    K.sow(z, r, slope, [["fpine", 620, 1.3, 2.5, 0], ["foak2", 330, 1.2, 2.1, 0], ["fherbst", 110, 1.2, 2.0, 0], ["foak", 260, 1.2, 2.1, 0]], 368);
    // Blumen am Wegrand und auf der Wiese
    var qk = [0.4, 0.75, 1, 1][Q];
    ["blumeRot", "blumeLila", "blumeGelb"].forEach(function (n, i) {
      var L = [];
      for (var k = 0; k < 170 * qk; k++) {
        var a = r(0, 6.283);
        var q = 45 * Math.sqrt(r());
        var x = Math.sin(a) * q;
        var y = 18 + Math.cos(a) * q;
        // in Farbinseln
        if (wayDist(x, y) < 3.6 || Zs.fbm(x * 0.045 + i * 31, y * 0.045 - i * 17, 2) < 0.47 || z.h(x, y) < WY + 1) continue;
        L.push({ x: x, z: y, s: r(0.95, 1.4), ry: r(0, 6.283), k: r(0.92, 1.1) });
      }
      for (k = 0; k < 120 * qk; k++) {
        var w = WAYS[Math.floor(r(0, 6.99))];
        var j = Math.floor(r(0, w.length - 1.01));
        var t = r();
        x = w[j][0] + (w[j + 1][0] - w[j][0]) * t + r(-10, 10);
        y = w[j][1] + (w[j + 1][1] - w[j][1]) * t + r(-10, 10);
        if (wayDist(x, y) < 4 || z.h(x, y) < WY + 1 || dist(PL.riesenbaum, x, y) < 30) continue;
        L.push({ x: x, z: y, s: r(0.8, 1.2), ry: r(0, 6.283), k: r(0.92, 1.1) });
      }
      z.scatter({ near: K[n].near, list: L, dist: 100, shadow: false, tall: 3 });
    });
    var top = [];
    for (var k = 0; k < 16; k++) {
      var a = k * 0.393 + 0.2;
      if (Math.cos(a - Math.atan2(LAKE[0] - CLIFF[0], LAKE[1] - CLIFF[1])) < 0.93) top.push({ x: CLIFF[0] + Math.sin(a) * 19, z: CLIFF[1] + Math.cos(a) * 19, s: r(1, 1.8), ry: a * 3 });
    }
    z.scatter({ near: K.bush.near, far: K.bush.far, list: top, dist: 130, max: 330, tall: 5, sink: 0.2 });
    sammeln();
    truhen();
    tiere();
    leute();
    gegner();
    koenig();
    light();
    z.homeGate(-15, 186, Math.PI * 0.75);
    z.prompts.push(prompt);
  }

  function label(k, y) {
    var s = Z.spots.filter(function (q) {
      return q.id === k;
    })[0];
    X.addLabel("wl-base", "<b>" + s.icon + " " + s.name + "</b>", s.x, s.y + y, s.z, 120);
  }
  function lamp(x, z, ry) {
    put("waldLampe", x, z, ry, 1);
    boxAt(x, z, 0.35, 6);
  }
  function lager() {
    var c = PL.lager;
    [[-13, -5, 1.15], [14, -6, -1.1]].forEach(function (t) {
      put("tent", c[0] + t[0], c[1] + t[1], t[2], 1, 0.1);
      boxAt(c[0] + t[0], c[1] + t[1], 4.2, 7);
    });
    Zs.fire(Z, 0, 160, 1.1);
    [[-5, 162, 0.5], [4.6, 163.5, -0.6]].forEach(function (t) {
      put("log", t[0], t[1], t[2], 1, 0.1);
      boxAt(t[0], t[1], 1.2, 1.4);
    });
    lamp(-5.5, 146, 0.2);
    lamp(6, 172, 2.8);
    for (var i = 0; i < 6; i++) {
      var a = 2.0 + i * 0.36;
      put("waldZaun", Math.sin(a) * 21, 165 + Math.cos(a) * 21, a, 1, 0.1);
      put("waldZaun", Math.sin(-a) * 21, 165 + Math.cos(-a) * 21, -a, 1, 0.1);
    }
    label("lager", 11);
  }
  function bruecke() {
    var s = 1.42;
    var y0 = 6.7;
    var g = put("bridge", 0, 78, 0, s, 0);
    g.position.y = y0;
    for (var i = 0; i < 12; i++) {
      var a = -10 + i * (20 / 12);
      var b = a + 20 / 12;
      var m = (a + b) / 2 / s;
      var top = y0 + s * (1.3 * (1 - (m / 7.2) * (m / 7.2)) + 0.12);
      Z.solid(-3.3, top - 0.7, 78 + a, 3.3, top, 78 + b);
      [-1, 1].forEach(function (q) {
        Z.solid(q * 3.2 - 0.25, top - 0.5, 78 + a, q * 3.2 + 0.25, top + 2.9, 78 + b, { noRay: true });
      });
    }
    lamp(5.6, 90, 3.4);
    lamp(-5.6, 66, 0.2);
    label("bruecke", 9);
    keep.push([0, 78, 14]);
  }
  function huette() {
    var c = PL.huette;
    put("hut", c[0], c[1], 0.7, 1.25, 0.15);
    boxAt(c[0], c[1], 5.6, 12);
    put("kraeuterBeet", c[0] + 12, c[1] - 7, 0.4, 1);
    boxAt(c[0] + 12, c[1] - 7, 1.6, 0.8);
    put("kraeuterBeet", c[0] - 1, c[1] + 14, -0.2, 1);
    boxAt(c[0] - 1, c[1] + 14, 1.6, 0.8);
    lamp(c[0] + 5, c[1] + 12, -0.6);
    for (var i = 0; i < 8; i++) {
      var a = 2.9 + i * 0.36;
      put("waldZaun", c[0] + Math.sin(a) * 18.5, c[1] + Math.cos(a) * 18.5, a, 1, 0.1);
    }
    label("huette", 17);
    FX.smoke = [c[0] + OX + 3.4, Z.h(c[0], c[1]) + 15.4, c[1] + OZ - 3.2];
  }
  function ruine() {
    var c = PL.ruine;
    put("ruineBoden", c[0], c[1], 0, 1.25, 0);
    put("ruineTurm", c[0] + 13, c[1] - 9, -0.75, 1.15, 0.3);
    var y = Z.h(c[0] + 13, c[1] - 9);
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2;
      // Tür zeigt zur Mitte
      if (Math.abs(Math.atan2(Math.sin(a + 0.75), Math.cos(a + 0.75))) < 0.45) continue;
      boxAt(c[0] + 13 + Math.sin(a) * 6.2, c[1] - 9 + Math.cos(a) * 6.2, 1.25, 7, y);
    }
    [[-14, -8, 0.5], [-3, -17, 0.1], [12, 13, 2.6]].forEach(function (t) {
      put("ruineMauer", c[0] + t[0], c[1] + t[1], t[2], 1.1, 0.2);
      for (var k = -1; k <= 1; k++) boxAt(c[0] + t[0] + Math.cos(t[2]) * k * 3.4, c[1] + t[1] - Math.sin(t[2]) * k * 3.4, 1.5, 4.6 - k * 1.2);
    });
    [[-9, 9], [9, 6], [-9, -2]].forEach(function (t, k) {
      put("ruinPillar", c[0] + t[0], c[1] + t[1], k, 1, 0.1);
      boxAt(c[0] + t[0], c[1] + t[1], 1.2, 8);
    });
    put("ruinArch", c[0] - 17, c[1] + 8, 1.2, 1, 0.1);
    [-1, 1].forEach(function (s) {
      boxAt(c[0] - 17 + Math.cos(1.2) * 4.2 * s, c[1] + 8 - Math.sin(1.2) * 4.2 * s, 1.4, 9);
    });
    label("ruine", 14);
  }
  function mush(name, x, z, s, h, R) {
    put(name, x, z, x, s, 0.15);
    var y = Z.h(x, z) - 0.15;
    Z.solid(x - R * 0.17 * s, y, z - R * 0.17 * s, x + R * 0.17 * s, y + h * s, z + R * 0.17 * s, { noRay: true });
    Z.solid(x - R * 0.68 * s, y + (h - 0.2) * s, z - R * 0.68 * s, x + R * 0.68 * s, y + (h + R * 0.27) * s, z + R * 0.68 * s, { noRay: true });
    Z.solid(x - R * 0.42 * s, y + h * s, z - R * 0.42 * s, x + R * 0.42 * s, y + (h + R * 0.42) * s, z + R * 0.42 * s, { noRay: true });
    return y + (h + R * 0.42) * s;
  }
  /** Trampolin-Pilz; pow = Sprungkraft */
  function hop(x, z, s, pow, y) {
    var g = live(put("hopPilz", x, z, x + z, s, 0.05));
    var fy = y === undefined ? Z.h(x, z) : y;
    g.position.y = fy - 0.05;
    hops.push({ g: g, x: x + OX, z: z + OZ, y: fy + 2.1 * s, r: 2.9 * s, h: 2.6 * s, pow: pow || 62, s: s, k: 0 });
    if (y === undefined) keep.push([x, z, 5]);
  }
  function hain() {
    var c = PL.hain;
    var top = mush("riesenPilz", c[0] - 8, c[1] - 4, 1.1, 11, 5.6);
    hop(c[0] - 1, c[1] + 6, 1, 64);
    hop(c[0] - 8, c[1] - 4, 0.62, 58, top - 0.1);
    Wa.pilzTop = mush("zauberPilz", c[0] + 8, c[1] - 11, 1.9, 9, 4.6);
    mush("zauberPilz", c[0] + 14, c[1] + 7, 1, 9, 4.6);
    mush("riesenPilz", c[0] + 2, c[1] + 17, 0.62, 11, 5.6);
    mush("zauberPilz", c[0] - 17, c[1] + 9, 0.7, 9, 4.6);
    hop(c[0] - 13, c[1] + 2, 0.8);
    hop(c[0] + 6, c[1] + 2, 0.9, 60);
    X.addLabel("wl-base", "<b>🍄 Pilzhain</b><span>Spring auf die Pilze!</span>", c[0] + OX, Z.h(c[0], c[1]) + 11, c[1] + OZ, 110);
    // einzelne Riesenpilze im Wald
    [[-52, 150, 0.8], [60, 128, 0.9], [-76, -96, 1], [54, -150, 0.9], [168, 50, 0.8], [-170, 40, 0.9]].forEach(function (p, i) {
      mush(i % 2 ? "zauberPilz" : "riesenPilz", p[0], p[1], p[2], i % 2 ? 9 : 11, i % 2 ? 4.6 : 5.6);
      keep.push([p[0], p[1], 9]);
    });
  }
  function lichtung() {
    hop(-20, 34, 1);
    hop(24, 2, 1);
    hop(30, 30, 0.85);
    hop(-26, 120, 0.9);
    hop(34, 152, 0.9);
    hop(-10, -58, 0.9);
    // hohler Stamm zum Durchlaufen
    var x = -30;
    var z = 6;
    put("hohlStamm", x, z, 0, 1.12, 0.35);
    var y = Z.h(x, z);
    Z.solid(x - 4.4, y - 1, z - 7, x - 3.1, y + 6, z + 7, { noRay: true });
    Z.solid(x + 3.1, y - 1, z - 7, x + 4.4, y + 6, z + 7, { noRay: true });
    Z.solid(x - 3.1, y + 6.1, z - 7, x + 3.1, y + 7.1, z + 7, { noRay: true });
    keep.push([x, z, 9]);
  }
  // Äste des Riesenbaums, wie in tools/blender_wald.py
  var LIMBS = [[0.3, 33, 20], [1.35, 37, 17], [2.5, 32, 21], [3.5, 38, 17], [4.4, 34, 19], [5.4, 40, 15]];
  var TREE = [0, -206];
  var TS = 1.4;
  function baum(K) {
    put("riesenStamm", TREE[0], TREE[1], 0, TS, 0.5);
    var y = Z.h(TREE[0], TREE[1]);
    boxAt(TREE[0], TREE[1], 8.6, 46);
    var L = [];
    function leaf(x, h, z, s) {
      s *= TS;
      L.push({ x: TREE[0] + x * TS, z: TREE[1] + z * TS, y: y + h * TS - 9.5 * s, s: s, ry: x + h, k: 1 });
    }
    LIMBS.forEach(function (l, i) {
      var a = l[0] + 0.2;
      leaf(Math.cos(a) * l[2], l[1] + 1, Math.sin(a) * l[2], 2);
      leaf(Math.cos(a - 0.5) * l[2] * 0.75, l[1] + 4, Math.sin(a - 0.5) * l[2] * 0.75, 1.9);
      leaf(Math.cos(a) * l[2] * 0.42, l[1] + 6 + (i % 2) * 3, Math.sin(a) * l[2] * 0.42, 2.1);
    });
    leaf(1.5, 45, 0, 2.4);
    leaf(-3, 50, 2, 2);
    var on = IM.Trees && IM.Trees.on;
    Z.scatter({ near: on ? [K.oak.near[0]] : K.oak.near, far: on ? [K.oak.far[0]] : null, list: L, dist: 190, max: 1200, tall: 70 });
    // Arena: Ring aus Steinen, Fackeln und Pilzen
    var c = PL.riesenbaum;
    var A = Zs.kit();
    var ring = [];
    for (var i = 0; i < 22; i++) {
      var a = (i / 22) * Math.PI * 2;
      var s = Math.sin(a);
      var k = Math.cos(a);
      if (k > 0.93 || k < -0.86) continue;
      ring.push({ x: c[0] + s * 34, z: c[1] + k * 34, s: 1.3 + (i % 3) * 0.6, sy: 2 + (i % 4) * 0.5, ry: i * 1.7 });
    }
    Z.scatter({ near: A.rock2.near, list: ring, dist: 400, max: 600, tall: 8, solid: [0.8, 1.4], sink: 0.12 });
    [[-10, 32], [10, 32], [-24, 20], [24, 20], [-22, -20], [22, -20]].forEach(function (p) {
      lamp(c[0] + p[0], c[1] + p[1], p[0] < 0 ? 0 : 3.14);
    });
    X.addLabel("wl-base", "<b>🌳 Riesenbaum</b><span>👑 Hier schläft der Waldkönig</span>", c[0] + OX, Z.h(c[0], c[1]) + 13, c[1] + 33 + OZ, 130);
  }

  // ---- Wasserfall: ein Band, das über den Felsen läuft ----
  function fall() {
    var ux = LAKE[0] - CLIFF[0];
    var uz = LAKE[1] - CLIFF[1];
    var l = Math.hypot(ux, uz);
    ux /= l;
    uz /= l;
    var n = 26;
    var g = new T.PlaneGeometry(1, 1, 6, n);
    var A = g.attributes.position;
    var last = 99;
    for (var j = 0; j <= n; j++) {
      var d = 8 + (j / n) * 26;
      var y = Math.max(WY - 0.3, Z.h(CLIFF[0] + ux * d, CLIFF[1] + uz * d) + 0.7);
      last = y = Math.min(last, y);
      for (var i = 0; i <= 6; i++) {
        var q = (i / 6 - 0.5) * (12 + 6 * (j / n));
        var h2 = Math.max(y, Z.h(CLIFF[0] + ux * d - uz * q, CLIFF[1] + uz * d + ux * q) + 0.35);
        A.setXYZ(j * 7 + i, CLIFF[0] + ux * d - uz * q + OX, d > 31 ? WY + 0.15 : h2, CLIFF[1] + uz * d + ux * q + OZ);
      }
    }
    var m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { uTime: X.time, uN: FX.uN },
        vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader:
          "varying vec2 vUv; uniform float uTime; uniform float uN; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ float t=uTime*1.5; float a=n(vec2(vUv.x*13.,vUv.y*5.+t*2.2))*.6+n(vec2(vUv.x*27.,vUv.y*9.+t*3.4))*.4; float e=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x); vec3 c=mix(vec3(.22,.62,.74),vec3(.95,1.,1.),smoothstep(.35,.72,a)+smoothstep(.22,.05,vUv.y)*.5)*(1.-uN*.65); gl_FragColor=vec4(c,e*(.62+.38*a)*smoothstep(1.,.93,vUv.y)*smoothstep(0.,.06,vUv.y)); }",
      })
    );
    m.renderOrder = 2;
    Z.group.add(m);
    FX.fall = { x: CLIFF[0] + ux * 31 + OX, z: CLIFF[1] + uz * 31 + OZ, ux: -uz, uz: ux };
    // Sprungpilz neben dem Felsen
    hop(CLIFF[0] + 12, CLIFF[1] + 33, 1.1, 82);
    Wa.fallTop = [CLIFF[0] - 2, CLIFF[1] + 10];
  }

  // ------------------------------------------------------------------
  // Lichtstrahlen, Glühwürmchen, Schmetterlinge (je ein Zeichenaufruf)
  // ------------------------------------------------------------------
  FX.uN = { value: 0 };
  FX.uG = { value: 1 };
  FX.uP = { value: null };
  function light() {
    var r = Zs.rng(99);
    var list = [];
    [[-34, 44], [30, 44], [-40, 10], [40, 20], [12, 52], [-12, -14], [26, -16], [6, 122], [-8, 108], [12, 140], [-30, 122], [-70, 108], [-100, 84], [66, 26], [100, 14], [112, -12], [134, 10], [4, -44], [-10, -80], [8, -98], [-20, -132], [22, -136], [88, -90], [104, -106], [60, -62], [-70, -30]].forEach(function (p, i) {
      if (Q < 1 && i % 2) return;
      list.push([p[0] + OX, Z.h(p[0], p[1]) - 1, p[1] + OZ, r(3.5, 7.5)]);
    });
    var g = new T.InstancedBufferGeometry();
    var pl = new T.PlaneGeometry(1, 1);
    pl.translate(0, 0.5, 0);
    g.index = pl.index;
    g.setAttribute("position", pl.attributes.position);
    g.setAttribute("uv", pl.attributes.uv);
    var a = new Float32Array(list.length * 4);
    list.forEach(function (q, i) {
      a.set(q, i * 4);
    });
    g.setAttribute("aS", new T.InstancedBufferAttribute(a, 4));
    g.instanceCount = list.length;
    var m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { uTime: X.time, uN: FX.uN },
        vertexShader:
          "attribute vec4 aS; varying vec2 vUv; varying float vF; varying float vI; void main(){ vUv=uv; vI=aS.x*.37+aS.z; vec3 ax=normalize(vec3(.42,1.,.24)); vec3 v=normalize(cameraPosition-aS.xyz-ax*12.); vec3 rt=normalize(cross(ax,v)); vec3 p=aS.xyz+ax*position.y*34.+rt*position.x*aS.w*(1.+.35*position.y); float d=length(cameraPosition-p); vF=smoothstep(6.,20.,d)*smoothstep(190.,110.,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }",
        fragmentShader:
          "varying vec2 vUv; varying float vF; varying float vI; uniform float uTime; uniform float uN; void main(){ float x=vUv.x; float s=.62+.38*sin(x*17.+vI+uTime*.25)*sin(x*7.-uTime*.17+vI*2.); float a=smoothstep(0.,.35,x)*smoothstep(1.,.65,x)*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.45,vUv.y)*s*vF*(.8+.2*sin(uTime*.5+vI)); gl_FragColor=vec4(mix(vec3(1.,.9,.56),vec3(.45,.75,1.),uN)*a*mix(.27,.12,uN),1.); }",
      })
    );
    m.frustumCulled = false;
    m.renderOrder = 4;
    Z.group.add(m);

    // Glühwürmchen: Kasten um den Spieler, der sich mitbewegt
    var n = [36, 90, 150, 220][Q];
    var pg = new T.BufferGeometry();
    var pp = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) pp.set([r(0, 70), r(0, 1), r(0, 70)], i * 3);
    pg.setAttribute("position", new T.BufferAttribute(pp, 3));
    FX.uP.value = new T.Vector3();
    var pts = new T.Points(
      pg,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: X.time, uN: FX.uN, uG: FX.uG, uP: FX.uP, uS: (FX.uS = { value: 600 }) },
        vertexShader:
          "uniform float uTime; uniform vec3 uP; uniform float uS; uniform float uG; uniform float uN; varying float vA; varying vec3 vC; void main(){ float k=position.x*1.7+position.z; vec2 g=uP.xz+mod(position.xz+vec2(sin(uTime*.4+k),cos(uTime*.33+k*1.3))*2.5-uP.xz+35.,70.)-35.; vec3 p=vec3(g.x,uP.y-.5+position.y*position.y*13.+sin(uTime*.8+k)*.8,g.y); vec4 v=viewMatrix*vec4(p,1.); float e=length(g-uP.xz); vA=smoothstep(35.,24.,e)*(.35+.65*pow(.5+.5*sin(uTime*(1.2+fract(k)*1.6)+k*5.),2.))*mix(.62,1.,uN)*uG; vC=mix(vec3(1.,.95,.45),vec3(.5,1.,.55),fract(k*3.1)); gl_Position=projectionMatrix*v; gl_PointSize=min(38.,uS*(.34+.2*fract(k*7.))*(1.+uN*.5)/max(1.,-v.z)); }",
        fragmentShader: "varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); gl_FragColor=vec4((vC*a*a+vec3(.9)*smoothstep(.35,.1,d))*vA,1.); }",
      })
    );
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    Z.group.add(pts);

    // Schmetterlinge über der Wiese
    var bn = [8, 16, 26, 34][Q];
    var bg = new T.InstancedBufferGeometry();
    bg.setAttribute("position", new T.BufferAttribute(new Float32Array([0, 0, 0.28, 0, 0, -0.28, 0.75, 0, 0.5, 0, 0, -0.28, 0.6, 0, -0.55, 0.75, 0, 0.5, 0, 0, 0.28, -0.75, 0, 0.5, 0, 0, -0.28, 0, 0, -0.28, -0.75, 0, 0.5, -0.6, 0, -0.55]), 3));
    var bs = new Float32Array(bn * 4);
    var bc = new Float32Array(bn * 3);
    var cs = [[1, 0.55, 0.1], [0.35, 0.6, 1], [1, 0.9, 0.3], [1, 0.45, 0.75], [1, 1, 1]];
    for (i = 0; i < bn; i++) {
      var an = r(0, 6.283);
      var qd = 40 * Math.sqrt(r());
      var bx = Math.sin(an) * qd;
      var bz = 18 + Math.cos(an) * qd;
      bs.set([bx + OX, Z.h(bx, bz) + 2.4, bz + OZ, r(0, 60)], i * 4);
      bc.set(cs[i % 5], i * 3);
    }
    bg.setAttribute("aS", new T.InstancedBufferAttribute(bs, 4));
    bg.setAttribute("aC", new T.InstancedBufferAttribute(bc, 3));
    bg.instanceCount = bn;
    var bm = new T.Mesh(
      bg,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { uTime: X.time, uN: FX.uN },
        vertexShader:
          "attribute vec4 aS; attribute vec3 aC; uniform float uTime; varying vec3 vC; void main(){ float t=uTime*.5+aS.w; float f=sin(uTime*13.+aS.w*3.)*.9; vec3 q=vec3(position.x*cos(f),abs(position.x)*sin(f),position.z); float a=t*1.1+sin(t*.7)*2.; float c=cos(a),s=sin(a); q=vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c); vec3 p=aS.xyz+vec3(sin(t)*5.+sin(t*2.3)*2.,sin(t*1.7)*1.2+1.,cos(t*.8)*5.)+q; vC=aC*(.65+.6*abs(position.x)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }",
        fragmentShader: "varying vec3 vC; uniform float uN; void main(){ gl_FragColor=vec4(vC*(1.-uN*.6),1.); }",
      })
    );
    bm.frustumCulled = false;
    Z.group.add(bm);
  }

  // ------------------------------------------------------------------
  // Sammeln, Glocken, Truhen
  // ------------------------------------------------------------------
  var PILZ = [[-22, 146], [36, 116], [-66, 134], [-134, 110], [-96, 36], [30, 52], [70, 88], [146, -24], [122, -74], [54, -128], [-44, -112], [-62, -62]];
  function sammeln() {
    PILZ.forEach(function (p) {
      var g = live(put("leuchtPilz", p[0], p[1], p[0], 1.15, 0.05));
      pilze.push({ g: g, x: g.position.x, y: g.position.y, z: g.position.z, t: 0 });
      keep.push([p[0], p[1], 4]);
    });
    [[104, 16, -0.6], [-84, -60, 0.9], [78, -114, 0.6]].forEach(function (p, i) {
      put("waldGlocke", p[0], p[1], p[2], 1.1, 0.1);
      var y = Z.h(p[0], p[1]);
      var g = live(put("waldGlockeB", p[0], p[1], p[2], 1.1, 0));
      g.rotation.order = "YXZ";
      g.position.y = y + 6.7;
      [-1, 1].forEach(function (s) {
        boxAt(p[0] + Math.cos(p[2]) * 2.6 * s, p[1] - Math.sin(p[2]) * 2.6 * s, 0.5, 7);
      });
      bells.push({ i: i, g: g, x: p[0] + OX, y: y, z: p[1] + OZ, on: false, sw: 0 });
      keep.push([p[0], p[1], 7]);
    });
  }
  function chest(id, x, z, y, gold) {
    var g = live(put(gold ? "chestGold" : "chestWood", x, z, 0.4, 1, 0));
    var fy = y === undefined ? Z.h(x, z) : y;
    g.position.y = fy;
    var c = { id: id, g: g, x: x + OX, y: fy, z: z + OZ, gold: !!gold, open: 0 };
    chests.push(c);
    return c;
  }
  function truhen() {
    chest("wasserfall", Wa.fallTop[0], Wa.fallTop[1], undefined, true);
    chest("turm", PL.ruine[0] + 14, PL.ruine[1] - 10);
    chest("stamm", -30, 4);
    chest("pilz", PL.hain[0] + 8, PL.hain[1] - 11, Wa.pilzTop, true);
    chest("bruecke", 0.5, 78);
    keep.push([Wa.fallTop[0], Wa.fallTop[1], 6]);
  }
  function full(c) {
    return c.id ? Date.now() / 1000 - (save().C[c.id] || 0) > REFILL : !c.used;
  }
  function openChest(c) {
    if (c.open || !full(c)) return;
    c.open = 0.01;
    if (c.id) save().C[c.id] = Math.floor(Date.now() / 1000);
    c.used = true;
    var t = gift(c.gold ? 90 : 45, c.gold ? 14 : 8, c.gold || Math.random() < 0.4 ? 1 : 0);
    IM.UI.toast("🎁 Schatz! " + t, "gold");
    sfx("fanfare", 0.4);
    sfx("coins", 0.6);
    burst(c.x, c.y + 2, c.z, 26);
    event("collect", "truhe");
    G.save();
  }
  function collect(m) {
    m.t = 150;
    m.g.visible = false;
    var n = pilze.filter(function (q) {
      return q.t > 0;
    }).length;
    Pl.sparkle(16, m.x, m.y + 1.5, m.z, [0.4, 1, 0.85], 9, 0.9);
    sfx("sparkle", 0.6);
    Br.pop(m.x, m.y + 4, m.z, "🍄 " + n + "/12  +" + IM.Extra.pay(5), "gold");
    P.addXp(2);
    event("collect", "leuchtpilz");
    if (n === 12) {
      IM.UI.toast("🍄 Alle 12 Leuchtpilze! " + gift(120, 20, 2), "gold");
      sfx("fanfare", 0.5);
    }
  }
  var wonder = 0;
  function ring(b) {
    b.sw = 1;
    sfx("gong", 0.8);
    if (IM.Vfx) IM.Vfx.shock(b.x, b.z, 16, 0xffd860, 0.9, b.y + 0.3);
    Pl.sparkle(18, b.x, b.y + 5, b.z, [1, 0.85, 0.4], 10, 1);
    event("use", "glocke");
    if (b.on) return;
    b.on = true;
    P.addXp(4);
    var n = bells.filter(function (q) {
      return q.on;
    }).length;
    if (n < 3) IM.UI.toast("🔔 Waldglocke " + n + " von 3 – " + ["", "zwei schlafen noch.", "eine schläft noch!"][n], "info");
    else startWonder();
  }
  function startWonder() {
    wonder = 50;
    IM.UI.toast("✨ Waldwunder! Lauf zur Lichtung – dort liegt ein Schatz!", "gold");
    sfx("fanfare", 0.6);
    dropChest(4, 14);
  }
  function dropChest(x, z) {
    chests = chests.filter(function (c) {
      if (c.id || !c.used) return true;
      Z.group.remove(c.g);
      return false;
    });
    var c = chest("", x, z, undefined, true);
    c.g.updateMatrixWorld(true);
    c.fall = 1;
    Pl.sparkle(30, c.x, c.y + 4, c.z, [1, 0.85, 0.3], 12, 1.2);
    return c;
  }

  // ------------------------------------------------------------------
  // Tiere
  // ------------------------------------------------------------------
  function tiere() {
    [[-14, 40, 1], [16, 34, 0], [-6, -2, 2], [-54, -14, 0], [92, 34, 1], [-96, 116, 0]].forEach(function (p, i) {
      var g = new T.Group();
      var b = new T.Group();
      g.add(b);
      b.add(Pl.model("rehBody"));
      var nk = new T.Group();
      nk.position.set(0, 3.7, 1.55);
      nk.add(Pl.model("rehKopf"));
      if (p[2] === 1) nk.add(Pl.model("rehGeweih"));
      b.add(nk);
      var legs = [[-0.45, 1.05], [0.45, 1.05], [-0.45, -1.2], [0.45, -1.2]].map(function (l) {
        var q = Pl.model("rehBein");
        q.position.set(l[0], 2.6, l[1]);
        b.add(q);
        return q;
      });
      var s = p[2] === 1 ? 1.15 : p[2] === 2 ? 0.62 : 0.95;
      g.scale.setScalar(s);
      g.position.set(p[0] + OX, Z.h(p[0], p[1]), p[1] + OZ);
      Z.group.add(live(g));
      deer.push({ g: g, b: b, nk: nk, legs: legs, s: s, hx: g.position.x, hz: g.position.z, face: i * 1.3, st: "graze", t: 2 + i, ph: i, friend: 0, v: 0, nod: 1 });
    });
    [[10, 28], [-18, 14], [22, 12], [-8, 132], [40, 26], [6, -36], [-70, 100], [104, -4]].forEach(function (p, i) {
      var g = put("hase", p[0], p[1], i, 0.85, 0);
      live(g);
      hares.push({ g: g, hx: g.position.x, hz: g.position.z, face: i, t: i * 0.4, hop: 0, c: 0 });
    });
  }
  function okStep(x, z, y) {
    return Z.floor(x, z) > WY + 0.6 && !X.blocked(x, y + 1.5, z) && Math.abs(Z.floor(x, z) - y) < 3;
  }
  function turn(a, b, k) {
    var d = b - a;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return a + d * Math.min(1, k);
  }
  /** nächstes Geheimnis, das das Reh zeigen kann */
  function secret(x, z) {
    var best = null;
    pilze.forEach(function (m) {
      if (m.t <= 0) best = near(best, m, x, z);
    });
    chests.forEach(function (c) {
      if (full(c) && c.id !== "pilz" && c.id !== "wasserfall" && c.id !== "bruecke") best = near(best, c, x, z);
    });
    return best;
  }
  function near(b, q, x, z) {
    var d = Math.hypot(q.x - x, q.z - z);
    return !b || d < b.d ? { d: d, x: q.x, z: q.z } : b;
  }
  function pet(d) {
    d.friend = 60;
    d.st = "joy";
    d.t = 1.2;
    var p = d.g.position;
    for (var i = 0; i < 3; i++) Br.pop(p.x, p.y + 5 + i, p.z, "❤️", "heal");
    sfx("sparkle", 0.5);
    P.addXp(Pl.fair("reh", 60) === 1 ? 5 : 1);
    event("use", "reh");
    IM.UI.toast(secret(p.x, p.z) ? "🦌 Das Reh mag dich. Lauf ihm nach, es zeigt dir etwas!" : "🦌 Das Reh mag dich!", "success");
  }
  function tickTiere(dt, p3, sp) {
    deer.forEach(function (d) {
      var p = d.g.position;
      var dx = p3.x - p.x;
      var dz = p3.z - p.z;
      var dd = Math.hypot(dx, dz);
      if (dd > 130) return;
      d.t -= dt;
      var want = 0;
      var dir = d.face;
      if (d.friend > 0 && d.st !== "joy") {
        d.friend -= dt;
        var s = secret(p.x, p.z);
        if (s && s.d > 5) {
          dir = Math.atan2(s.x - p.x, s.z - p.z);
          want = dd < 20 ? 13 : 0;
          if (!want) dir = Math.atan2(dx, dz);
          d.st = "lead";
        } else {
          d.friend = 0;
          d.st = "joy";
          d.t = 1.5;
        }
      } else if (d.st === "joy") {
        if (d.t <= 0) {
          d.st = "graze";
          d.t = 4;
        }
      } else if (dd < 9 && sp > 0.8 && d.st !== "flee") {
        d.st = "flee";
        d.t = 1.3;
        d.dir = Math.atan2(-dx, -dz) + (Math.random() - 0.5);
      } else if (d.st === "flee") {
        want = 19;
        dir = d.dir;
        if (d.t <= 0) {
          d.st = "look";
          d.t = 5;
        }
      } else if (dd < 18 && sp < 0.3) {
        // neugierig: kommt näher, wenn man still steht
        d.st = "look";
        dir = Math.atan2(dx, dz);
        want = dd > 6 ? 4.5 : 0;
        d.t = 2;
      } else if (d.st === "walk") {
        want = 4;
        dir = d.dir;
        if (d.t <= 0) {
          d.st = "graze";
          d.t = 3 + Math.random() * 6;
        }
      } else if (d.t <= 0) {
        d.st = "walk";
        d.t = 2 + Math.random() * 3;
        d.dir = Math.hypot(p.x - d.hx, p.z - d.hz) > 22 ? Math.atan2(d.hx - p.x, d.hz - p.z) : Math.random() * 6.283;
      }
      d.v += (want - d.v) * Math.min(1, dt * 5);
      d.face = turn(d.face, dir + (d.side || 0), dt * (d.st === "flee" ? 7 : 3.5));
      if (d.v > 0.2) {
        var nx = p.x + Math.sin(d.face) * d.v * dt;
        var nz = p.z + Math.cos(d.face) * d.v * dt;
        if (okStep(nx, nz, p.y)) {
          p.x = nx;
          p.z = nz;
          d.side = (d.side || 0) * Math.exp(-dt * 1.2);
        } else {
          d.side = (d.side || 0) + dt * 6;
          if (d.dir !== undefined) d.dir += dt * 3;
        }
      }
      var run = Math.min(1, d.v / 12);
      d.ph += dt * (3 + d.v * 0.75);
      p.y += (Z.floor(p.x, p.z) - p.y) * Math.min(1, dt * 12);
      d.b.position.y = d.st === "joy" ? Math.abs(Math.sin(clock * 9)) * 1.1 : Math.abs(Math.sin(d.ph)) * run * 0.7;
      d.b.rotation.x = Math.sin(d.ph * 2) * run * 0.08;
      d.g.rotation.y = d.face;
      var am = Math.min(1, d.v / 3) * (0.45 + run * 0.35);
      for (var i = 0; i < 4; i++) d.legs[i].rotation.x = Math.sin(d.ph + (i === 0 || i === 3 ? 0 : Math.PI) + (i > 1 ? run : 0)) * am;
      var nod = d.st === "graze" ? 1.75 + Math.sin(clock * 5 + d.ph) * 0.06 : 0.12 + Math.sin(clock * 1.3 + d.hx) * 0.06;
      d.nod += (nod - d.nod) * Math.min(1, dt * 4);
      d.nk.rotation.x = d.nod;
      d.nk.rotation.y = d.st === "graze" ? 0 : Math.sin(clock * 0.7 + d.hz) * 0.3;
    });
    hares.forEach(function (h) {
      var p = h.g.position;
      var dx = p3.x - p.x;
      var dz = p3.z - p.z;
      var dd = Math.hypot(dx, dz);
      if (dd > 90) return;
      h.t -= dt;
      h.c -= dt;
      if (h.hop > 0) {
        h.hop -= dt * h.rate;
        var nx = p.x + Math.sin(h.face) * h.v * dt;
        var nz = p.z + Math.cos(h.face) * h.v * dt;
        if (okStep(nx, nz, p.y)) {
          p.x = nx;
          p.z = nz;
        } else h.face += 2;
      } else if (h.t <= 0) {
        var fear = dd < 13;
        h.hop = 1;
        h.rate = fear ? 3.6 : 2.6;
        h.v = fear ? 15 : 5;
        h.t = fear ? 0.3 : 0.6 + Math.random() * 3;
        var home = Math.hypot(p.x - h.hx, p.z - h.hz) > 26;
        h.face = home ? Math.atan2(h.hx - p.x, h.hz - p.z) : fear ? Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 1.6 : Math.random() * 6.283;
      }
      var k = Math.max(0, h.hop);
      p.y = Z.floor(p.x, p.z) + Math.sin(k * Math.PI) * 1.2;
      h.g.rotation.set(Math.cos(k * Math.PI) * -0.3 * (k > 0 ? 1 : 0), h.face, 0);
      if (dd < 2.6 && h.c <= 0) {
        h.c = 25;
        Br.pop(p.x, p.y + 3, p.z, "🐰 Erwischt! +" + IM.Extra.pay(6), "gold");
        P.addXp(3);
        sfx("boing", 0.5);
        event("use", "hase");
      }
    });
  }

  // ------------------------------------------------------------------
  // Leute
  // ------------------------------------------------------------------
  var SAY = {
    foerster: ["Psst! Leuchtpilze zeigen dir den Weg.", "Läute alle drei Waldglocken – dann passiert ein Wunder!", "Der Waldkönig ist stark. Spring, wenn er stampft!", "Bleib still stehen, dann kommen die Rehe."],
    kraeuter: ["Hallo, mein Schatz! Magst du einen Tee?", "Im Pilzhain kann man hüpfen – bis ganz nach oben!", "Hinter dem See liegt oben am Wasserfall etwas Goldenes.", "Unter der alten Brücke habe ich mal etwas glitzern sehen …"],
  };
  function look(id) {
    var L = Mdl.lookFor(id === "foerster" ? 811 : 907, "Common", { name: id === "foerster" ? "Falk" : "Hilde" });
    if (id === "foerster") {
      L.fem = false;
      L.hairStyle = "short";
      L.hair = L.beard = 0xc4662a;
      L.face.brow = 0xa8521e;
      L.outfit = "vest";
      L.shirt = 0xe8dcc0;
      L.jacket = 0x3f8a3a;
      L.pants = 0x6a4a2a;
      L.hat = "cowboy";
      L.hatColor = 0x2f7a32;
      L.sleeves = "long";
    } else {
      L.fem = true;
      L.hairStyle = "bun";
      L.hair = 0xf0ece4;
      L.face.brow = 0xb8b0a4;
      L.beard = 0;
      L.outfit = "overalls";
      L.shirt = 0xff8ab0;
      L.pants = 0x8a5ad0;
      L.face.glasses = L.glasses = "round";
      L.face.mouth = "smile";
      L.face.blush = true;
      L.hat = "none";
      L.sleeves = "long";
    }
    return L;
  }
  function leute() {
    D.npcs.forEach(function (n) {
      n.look = look(n.id);
      var g = live(Mdl.human(n.look));
      g.position.set(n.x + OX, Z.h(n.x, n.z), n.z + OZ);
      g.rotation.y = n.ry;
      Z.group.add(g);
      boxAt(n.x, n.z, 0.8, 5);
      var o = { d: n, g: g, x: g.position.x, y: g.position.y, z: g.position.z, face: n.ry, say: 0, k: 0 };
      o.lab = X.addLabel("wl-mob", "", o.x, o.y + 7.4, o.z, 60);
      o.lab.el.innerHTML = '<span class="mob-n">' + (n.id === "foerster" ? "🌲 " : "🌿 ") + n.name + "</span>";
      npcs.push(o);
    });
  }
  function talk(o) {
    if (IM.Story && IM.Story.talk) return IM.Story.talk(o.d.id);
    var L = SAY[o.d.id];
    o.lab.el.innerHTML = '<div class="wl-bubble">' + L[o.k++ % L.length] + '</div><span class="mob-n">' + o.d.name + "</span>";
    o.lab.h = 0;
    o.say = 5;
    if (Mdl.talk) Mdl.talk(o.g, 2.5);
    sfx("tick", 0.4);
  }

  // ------------------------------------------------------------------
  // Gegner
  // ------------------------------------------------------------------
  function gegner() {
    var S = [["stumpling", [[-34, 134], [44, 100], [-60, 74], [62, 0], [-24, -76], [34, -92], [140, -30], [-150, 62]]], ["shroomling", [[30, 128], [-84, 60], [70, -40], [112, -70], [78, -76], [-50, -84], [150, 34]]]];
    S.forEach(function (s, k) {
      s[1].forEach(function (p, i) {
        Br.mob({
          id: s[0] + i,
          kind: s[0],
          zone: "wald",
          name: k ? "Pilzling" : "Wurzelwicht",
          icon: k ? "🍄" : "🪵",
          x: p[0] + OX,
          z: p[1] + OZ,
          lv: 1 + Math.floor((i + k) / 2),
          hp: 28 + i * 6,
          dmg: 5 + i * 0.6,
          speed: k ? 12 : 10,
          h: 4.6,
          r: 1.5,
          see: 13,
          hostile: true,
          leash: 40,
          roam: 9,
          wind: 0.65,
          respawn: 45,
          sec: 6 + i,
          xp: 4 + Math.floor(i / 2),
          blood: k ? [1, 0.5, 0.6] : [0.7, 1, 0.4],
          make: function () {
            var g = Pl.model(s[0]);
            g.scale.setScalar(1.25);
            return g;
          },
          onKo: function () {
            event("kill", s[0]);
          },
        });
      });
    });
  }

  // ------------------------------------------------------------------
  // Der Waldkönig
  // ------------------------------------------------------------------
  var boss = null;
  var B = { st: "sleep", t: 0, n: 0, half: false };
  var marks = [];
  var things = [];
  var bar = null;
  function koenig() {
    var c = PL.riesenbaum;
    boss = Br.mob({
      id: "waldkoenig",
      zone: "wald",
      name: "Waldkönig",
      icon: "👑",
      x: c[0] + OX,
      z: c[1] - 8 + OZ,
      lv: 8,
      hp: 560,
      boss: true,
      see: 0,
      leash: 9999,
      r: 3.6,
      h: 21,
      scale: 1.25,
      respawn: 240,
      sec: 60,
      xp: 40,
      blood: [0.7, 1, 0.35],
      make: makeKing,
      anim: animKing,
      think: think,
      onHit: function (m, dmg) {
        if (B.st === "sleep") wake(m);
        if (B.st === "tired") m.hp -= Math.round(dmg * 0.5);
        if (IM.Audio && IM.Audio.danger) IM.Audio.danger("boss");
      },
      onKo: function (m) {
        clearFight();
        set("sleep", 0);
        save().K++;
        Z.respawn = null;
        event("boss", "waldkoenig");
        event("kill", "waldkoenig");
        burst(m.x, m.y + 8, m.z, 40);
        if (IM.Vfx) for (var i = 0; i < 4; i++) IM.Vfx.later(i * 0.4, firework(m, i));
        sfx("fanfare", 0.8);
        dropChest(c[0], c[1] + 8);
        G.save();
        banner("👑 Waldkönig besiegt!", "Er verneigt sich vor dir. Öffne seine Schatztruhe!");
      },
    });
  }
  function firework(m, i) {
    return function () {
      IM.Vfx.firework(m.x + (i - 1.5) * 9, m.y + 22 + (i % 2) * 6, m.z);
    };
  }
  function banner(t, s) {
    var el = doc.createElement("div");
    el.className = "zone-fade";
    el.style.cssText = "background:none;opacity:1;visibility:visible;pointer-events:none;place-content:start center;padding-top:22vh;transition:opacity .5s;text-shadow:0 3px 0 #1c4a1c,0 0 14px #0008";
    el.innerHTML = "<b>" + t + "</b><span>" + s + "</span>";
    doc.getElementById("app").appendChild(el);
    root.setTimeout(function () {
      el.style.opacity = 0;
    }, 2300);
    root.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2900);
  }
  /** Figur des Bosses für den Film (film3d.js) */
  Wa.figure = function () {
    T = T || Pl.X.THREE;
    return makeKing();
  };
  function makeKing() {
    var g = new T.Group();
    var b = new T.Group();
    g.add(b);
    b.add(Pl.model("koenigBody"));
    var ud = { b: b, arms: [], legs: [] };
    [1, -1].forEach(function (s) {
      var a = new T.Group();
      a.position.set(2.7 * s, 9.9, 0.1);
      var m = Pl.model("koenigArm");
      m.scale.x = s;
      a.add(m);
      b.add(a);
      ud.arms.push(a);
      var l = new T.Group();
      l.position.set(1.35 * s, 4, 0);
      var q = Pl.model("koenigBein");
      q.scale.x = s;
      l.add(q);
      g.add(l);
      ud.legs.push(l);
    });
    // gespiegelte Teile brauchen gedrehte Flächen: macht THREE selbst (negative Determinante)
    g.userData.k = ud;
    return g;
  }
  function animKing(g, m, dt) {
    var u = g.userData.k;
    var s = m.s0;
    var w = { y: 0, rx: 0, rz: 0, a0: -0.15, a1: -0.15, o: 0.12, l: 0 };
    var br = Math.sin(clock * 2) * 0.03;
    if (m.st === "ko") {
      var k = Math.min(1, m.kt / 1.2);
      w.rx = 0.5 * k;
      w.y = -5 * k;
      w.a0 = w.a1 = 0.6;
    } else if (B.st === "sleep") {
      w.y = -3.4;
      w.rx = 0.38 + Math.sin(clock * 1.1) * 0.03;
      w.a0 = w.a1 = -0.55;
    } else if (B.st === "wake") {
      var q = 1 - B.t / 1.7;
      w.y = -3.4 * (1 - Math.min(1, q * 2));
      w.rx = 0.38 - q * 0.75;
      w.a0 = w.a1 = -2.6 * Math.min(1, q * 1.6);
      w.o = 0.5;
    } else if (B.st === "slam") {
      q = 1 - B.t / B.d;
      w.a0 = w.a1 = -2.9 * sm(0, 0.55, q);
      w.rx = -0.22 * q;
      w.y = q * 0.8;
    } else if (B.st === "slammed") {
      w.a0 = w.a1 = -0.95;
      w.rx = 0.55;
      w.y = -1.4;
    } else if (B.st === "roots") {
      w.a0 = -1.0 + Math.sin(clock * 12) * 0.18;
      w.a1 = -1.0 - Math.sin(clock * 12) * 0.18;
      w.rx = 0.3;
      w.o = 0.3;
    } else if (B.st === "throw") {
      q = 1 - B.t / B.d;
      w.a0 = q < 0.7 ? -3.0 * sm(0, 0.5, q) : -3.0 + 2.4 * sm(0.7, 0.85, q);
      w.rx = q < 0.7 ? -0.2 : 0.25;
    } else if (B.st === "tired") {
      w.rx = 0.42 + Math.sin(clock * 5) * 0.04;
      w.y = -1.6;
      w.a0 = w.a1 = -0.35 + Math.sin(clock * 5) * 0.05;
      w.rz = Math.sin(clock * 2.4) * 0.07;
    } else if (m.mv > 0) {
      w.l = Math.sin(m.ph * 0.8) * 0.5;
      w.a0 = -0.15 - w.l * 0.8;
      w.a1 = -0.15 + w.l * 0.8;
      w.rz = Math.sin(m.ph * 0.8) * 0.06;
      w.y = Math.abs(Math.cos(m.ph * 0.8)) * 0.4 - 0.2;
    }
    var f = Math.min(1, dt * (B.st === "slammed" ? 30 : 11)) || 1;
    var b = u.b;
    b.position.y += (w.y - b.position.y) * f;
    b.rotation.x += (w.rx + br - b.rotation.x) * f;
    b.rotation.z += (w.rz - b.rotation.z) * f;
    u.arms[0].rotation.x += (w.a0 - u.arms[0].rotation.x) * f;
    u.arms[1].rotation.x += (w.a1 - u.arms[1].rotation.x) * f;
    u.arms[0].rotation.z += (w.o - u.arms[0].rotation.z) * f;
    u.arms[1].rotation.z += (-w.o - u.arms[1].rotation.z) * f;
    var bend = b.position.y < -1 ? -1.25 * Math.min(1, -b.position.y / 3.4) : 0;
    u.legs[0].rotation.x += (w.l + bend - u.legs[0].rotation.x) * f;
    u.legs[1].rotation.x += (-w.l + bend - u.legs[1].rotation.x) * f;
    u.legs[0].position.y = u.legs[1].position.y = 4 + Math.min(0, b.position.y) * 0.62;
    var sq = 1 + m.sq * 0.05;
    g.scale.set(s * sq, s / sq, s * sq);
    if (m.st === "ko" && m.kt > 1.1) g.scale.multiplyScalar(Math.max(0.01, 1 - (m.kt - 1.1) * 2));
  }
  function set(st, t) {
    B.st = st;
    B.t = B.d = t;
  }
  /** Leben passt sich ein Stück weit an die eigene Stärke an: immer ein richtiger Kampf */
  function wake(m) {
    m.max = Math.round(560 * Math.pow(Math.max(1, Br.damage() / Math.max(1, Br.boost || 1) / 10), 0.75));
    m.hp = m.max;
    B.half = false;
    B.n = 0;
    set("wake", 1.7);
    sfx("roar", 0.9);
    X.cam.shake = 0.9;
    banner("👑 Der Waldkönig erwacht!", "Lauf aus den roten Kreisen – und hau zu, wenn er müde ist!");
    if (IM.Audio && IM.Audio.danger) IM.Audio.danger("boss");
    // wer umfällt, steht am Rand der Arena wieder auf
    Z.respawn = [0, -108, Math.PI];
  }
  function sleep(m) {
    clearFight();
    set("back", 9);
    m.mad = false;
  }
  function clearFight() {
    marks.forEach(function (k) {
      Z.group.remove(k.g);
      k.g.material.dispose();
    });
    marks = [];
    things.forEach(function (k) {
      Z.group.remove(k.g);
    });
    things = [];
    Br.mobs()
      .filter(function (q) {
        return /^koenigswicht/.test(q.id);
      })
      .forEach(Br.removeMob);
  }
  var markGeo = null;
  /** roter Kreis, der sich füllt; danach fn() */
  function mark(x, z, r, sec, fn) {
    if (!markGeo) {
      markGeo = new T.PlaneGeometry(2, 2);
      markGeo.rotateX(-Math.PI / 2);
      markGeo.userData.shared = true;
    }
    var mt = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      uniforms: { uK: { value: 0 }, uTime: X.time },
      vertexShader: "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vP; uniform float uK; uniform float uTime; void main(){ float d=length(vP); if(d>1.) discard; float e=smoothstep(.9,.95,d); float f=step(d,uK); float a=e*.95+f*.42+.2; gl_FragColor=vec4(mix(vec3(1.,.16,.08),vec3(1.,.75,.2),e*(.5+.5*sin(uTime*14.))),a); }",
    });
    var g = new T.Mesh(markGeo, mt);
    g.scale.set(r, 1, r);
    g.position.set(x, Z.floor(x, z) + 0.35, z);
    g.renderOrder = 3;
    Z.group.add(g);
    marks.push({ g: g, x: x, z: z, r: r, t: 0, d: sec, fn: fn });
  }
  function hitIn(x, z, r, dmg, top, heavy) {
    var p = X.player.p;
    var dx = p.x - x;
    var dz = p.z - z;
    var d = Math.hypot(dx, dz);
    if (d < r + 0.4 && p.y - Z.floor(p.x, p.z) < top) Br.hurt(dmg, dx / (d || 1), dz / (d || 1), { name: "Der Waldkönig", heavy: heavy });
  }
  function think(m, dt, d) {
    var pl = X.player;
    var c = PL.riesenbaum;
    var fight = B.st !== "sleep" && B.st !== "back";
    var inR = Math.hypot(pl.p.x - OX - c[0], pl.p.z - OZ - c[1]) < 52;
    var busy = IM.UI.panel || IM.UI.popupIsOpen();
    m.mv = 0;
    m.t = 1;
    m.st = "idle";
    B.t -= dt;
    m.mad = fight;
    if (fight && (Br.me.ko > 0 || !inR)) {
      B.gone = (B.gone || 0) + dt;
      if (Br.me.ko > 0 || B.gone > 3) sleep(m);
      return true;
    }
    B.gone = 0;
    if (busy && fight) {
      B.t += dt; // Menü offen: Pause
      return true;
    }
    var ph = m.hp < m.max * 0.5;
    var a = Math.atan2(pl.p.x - m.x, pl.p.z - m.z);
    if (B.st === "sleep") {
      m.face = turn(m.face, 0, dt * 3);
      m.hp = m.max;
      B.z = (B.z || 0) - dt;
      if (B.z < 0 && d < 90) {
        B.z = 2.4;
        Br.pop(m.x + 3, m.y + 15, m.z, "💤", "");
      }
      if (d < 17 && Br.me.inv <= 0 && !busy) wake(m);
    } else if (B.st === "back") {
      var hd = Math.hypot(m.hx - m.x, m.hz - m.z);
      m.hp = Math.min(m.max, m.hp + m.max * dt * 0.4);
      if (hd < 2 || B.t < 0) {
        m.x = m.hx;
        m.z = m.hz;
        set("sleep", 0);
      } else go(m, Math.atan2(m.hx - m.x, m.hz - m.z), 13, dt);
    } else if (B.st === "wake") {
      m.face = turn(m.face, a, dt * 4);
      if (B.t < 0) set("chase", 1.2);
    } else if (B.st === "chase") {
      if (d > 9) go(m, a, ph ? 13 : 10.5, dt);
      else m.face = turn(m.face, a, dt * 5);
      if (B.t < 0 || (d < 9 && B.t < 0.9)) attack(m, d, ph);
    } else if (B.st === "slam") {
      if (B.t < 0) {
        set("slammed", 0.45);
        sfx("boom", 0.8);
        X.cam.shake = 1;
        if (IM.Vfx) {
          IM.Vfx.shock(m.x, m.z, 17, 0xc8ff70, 0.6, m.y + 0.3);
          if (Q > 0) IM.Vfx.crack(m.x, m.z, 9, 0xffd060, 1.4, m.y + 0.2);
        }
        Pl.dust(16, m.x, m.y, m.z, 16, 3, 4);
      }
    } else if (B.st === "slammed") {
      if (B.t < 0) tired(m, 2.6);
    } else if (B.st === "roots") {
      m.face = turn(m.face, a, dt * 3);
      B.r -= dt;
      if (B.r < 0 && B.left > 0) {
        B.left--;
        B.r = ph ? 0.42 : 0.55;
        var lead = B.left % 2 ? 0.35 : 0;
        root1(pl.p.x + pl.v.x * lead, pl.p.z + pl.v.z * lead, ph ? 0.95 : 1.1);
      }
      if (B.left <= 0 && B.t < 0) tired(m, 2.4);
    } else if (B.st === "throw") {
      m.face = turn(m.face, a, dt * 5);
      if (!B.thrown && B.t < B.d * 0.25) {
        B.thrown = true;
        nut(m, pl.p.x + pl.v.x * 0.5, pl.p.z + pl.v.z * 0.5);
        if (ph) {
          nut(m, pl.p.x + 9 * Math.cos(a), pl.p.z - 9 * Math.sin(a));
          nut(m, pl.p.x - 9 * Math.cos(a), pl.p.z + 9 * Math.sin(a));
        }
      }
      if (B.t < 0) tired(m, 2.2);
    } else if (B.st === "tired") {
      if (B.t < 0) set("chase", 1.6);
    }
    if (fight && ph && !B.half) {
      B.half = true;
      sfx("roar", 0.8);
      IM.UI.toast("🌿 Der Waldkönig wird wütend und ruft seine Wichte!", "warn");
      for (var i = 0; i < 2; i++) helper(m, i);
    }
    return true;
  }
  function go(m, a, sp, dt) {
    m.face = turn(m.face, a, dt * 4);
    var nx = m.x + Math.sin(m.face) * sp * dt;
    var nz = m.z + Math.cos(m.face) * sp * dt;
    if (Math.hypot(nx - m.hx, nz - m.hz) > 34) return;
    m.x = nx;
    m.z = nz;
    m.mv = sp;
  }
  function tired(m, t) {
    set("tired", t);
    Br.pop(m.x, m.y + 17, m.z, "😮‍💨 Jetzt zuhauen!", "gold");
  }
  function attack(m, d, ph) {
    var L = d < 15 ? ["slam", "roots", "slam", "throw"] : ["throw", "roots"];
    var k = L[B.n++ % L.length];
    if (k === "slam") {
      set("slam", ph ? 1.15 : 1.4);
      sfx("charge", 0.5);
      if (!B.hint) {
        B.hint = true;
        IM.UI.toast(IM.UI.touch ? "👣 Er stampft gleich! Lauf raus oder spring ⤒ im richtigen Moment!" : "👣 Er stampft gleich! Lauf raus oder spring im richtigen Moment!", "warn");
      }
      mark(m.x, m.z, 14, B.d, function () {
        hitIn(m.x, m.z, 14, 16, 1.4, true);
      });
    } else if (k === "roots") {
      B.left = ph ? 6 : 4;
      B.r = 0.25;
      set("roots", B.left * 0.55 + 0.6);
      sfx("riser", 0.4);
    } else {
      B.thrown = false;
      set("throw", 1.3);
      sfx("charge", 0.4);
    }
  }
  function root1(x, z, sec) {
    mark(x, z, 4.4, sec, function () {
      hitIn(x, z, 4.4, 13, 5, true);
      sfx("heavy", 0.6);
      var g = live(Pl.model("wurzel"));
      g.position.set(x, Z.floor(x, z) - 7, z);
      g.rotation.y = Math.random() * 6;
      Z.group.add(g);
      Pl.dust(7, x, Z.floor(x, z), z, 8, 2, 4);
      things.push({
        g: g,
        t: 0,
        life: 1.2,
        f: function (o) {
          g.position.y = Z.floor(x, z) - 7 * (o.t < 0.12 ? 1 - o.t / 0.12 : o.t > 0.8 ? (o.t - 0.8) / 0.4 : 0);
        },
      });
    });
  }
  function nut(m, x, z) {
    var g = live(Pl.model("eichel"));
    g.scale.setScalar(1.7);
    var x0 = m.x + Math.cos(m.face) * 4;
    var z0 = m.z - Math.sin(m.face) * 4;
    var y0 = m.y + 15;
    g.position.set(x0, y0, z0);
    Z.group.add(g);
    sfx("whoosh", 0.5);
    mark(x, z, 5.6, 1.3, function () {
      hitIn(x, z, 5.6, 14, 6, true);
      sfx("boom", 0.5);
      if (IM.Vfx) IM.Vfx.shock(x, z, 7, 0xffb040, 0.45, Z.floor(x, z) + 0.3);
      Pl.dust(9, x, Z.floor(x, z), z, 10, 2.2, 4);
    });
    things.push({
      g: g,
      t: 0,
      life: 1.3,
      f: function (o) {
        var k = Math.min(1, o.t / 1.3);
        var y1 = Z.floor(x, z) + 1;
        g.position.set(x0 + (x - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 11, z0 + (z - z0) * k);
        g.rotation.x += 0.2;
      },
    });
  }
  function helper(m, i) {
    Br.mob({
      id: "koenigswicht" + i,
      kind: "stumpling",
      zone: "wald",
      name: "Königswicht",
      icon: "🪵",
      x: m.x + (i ? 14 : -14),
      z: m.z + 6,
      lv: 3,
      hp: 30,
      dmg: 5,
      speed: 11,
      h: 4,
      see: 60,
      hostile: true,
      leash: 90,
      respawn: 0,
      sec: 4,
      xp: 3,
      make: function () {
        return Pl.model("stumpling");
      },
      onKo: function () {
        Br.heal(20); // kleine Hilfe im Kampf
        event("kill", "stumpling");
      },
    });
  }
  function tickBoss(dt) {
    for (var i = marks.length - 1; i >= 0; i--) {
      var k = marks[i];
      if (!k) continue;
      k.t += dt;
      k.g.material.uniforms.uK.value = Math.min(1, k.t / k.d);
      if (k.t >= k.d) {
        marks.splice(i, 1);
        Z.group.remove(k.g);
        k.g.material.dispose();
        k.fn();
      }
    }
    for (i = things.length - 1; i >= 0; i--) {
      var o = things[i];
      if (!o) continue;
      o.t += dt;
      if (o.t >= o.life) {
        Z.group.remove(o.g);
        things.splice(i, 1);
      } else o.f(o);
    }
    var show = !!boss && B.st !== "sleep" && B.st !== "back" && boss.st !== "ko" && Zs.cur === Z;
    if (!bar && show) {
      bar = doc.createElement("div");
      bar.style.cssText = "position:absolute;left:50%;top:calc(var(--safe-t,0px) + 62px);transform:translateX(-50%);z-index:6;width:min(340px,42vw);text-align:center;pointer-events:none;font-weight:900;color:#fff;text-shadow:0 2px 0 #12330f,0 0 6px #000a";
      bar.innerHTML = '👑 Waldkönig<div style="height:14px;border-radius:9px;background:#0a200acc;border:2px solid #fff;overflow:hidden"><i style="display:block;height:100%;border-radius:6px;background:linear-gradient(#ffd84a,#ff7a2a);transition:width .15s"></i></div>';
      doc.getElementById("app").appendChild(bar);
    }
    if (bar) {
      if (bar.__s !== show) {
        bar.__s = show;
        bar.style.display = show ? "" : "none";
      }
      var w = Math.max(0, Math.round((boss.hp / boss.max) * 200) / 2) + "%";
      if (show && bar.__w !== w) {
        bar.__w = w;
        bar.querySelector("i").style.width = w;
      }
    }
  }

  // ------------------------------------------------------------------
  // jedes Bild
  // ------------------------------------------------------------------
  var been = {};
  function enter() {
    been = {};
    if (boss && B.st !== "sleep") {
      clearFight();
      set("sleep", 0);
      boss.x = boss.hx;
      boss.z = boss.hz;
    }
    Z.respawn = null;
    event("enter", "wald");
  }
  function prompt(p) {
    var best = null;
    function take(o) {
      if (!best || o.d < best.d) best = o;
    }
    npcs.forEach(function (o) {
      var d = Math.hypot(p.x - o.x, p.z - o.z);
      if (d < 7) take({ id: "npc" + o.d.id, action: "Reden", object: o.d.name, hold: 0, x: o.x, y: o.y + 4, z: o.z, d: d, run: function () { talk(o); } });
    });
    bells.forEach(function (b) {
      var d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < 6.5 && b.sw < 0.6) take({ id: "glocke" + b.i, action: "Läuten", object: "🔔 Waldglocke", hold: 0, x: b.x, y: b.y + 5, z: b.z, d: d, run: function () { ring(b); } });
    });
    chests.forEach(function (c, i) {
      var d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < 5.5 && Math.abs(p.y - c.y) < 5 && !c.open && full(c)) take({ id: "truhe" + i, action: "Öffnen", object: "🎁 Schatztruhe", hold: 0, x: c.x, y: c.y + 3, z: c.z, d: d, run: function () { openChest(c); } });
    });
    deer.forEach(function (r, i) {
      var q = r.g.position;
      var d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < 7 && r.friend <= 0 && r.st !== "joy" && r.st !== "flee") take({ id: "reh" + i, action: "Streicheln", object: r.s < 0.7 ? "🦌 Rehkitz" : "🦌 Reh", hold: 0, x: q.x, y: q.y + 4, z: q.z, d: d + 1, run: function () { pet(r); } });
    });
    return best;
  }
  var acc = 0;
  var mist = 0;
  function tick(z, dt, t) {
    clock = t;
    var pl = X.player;
    var p = pl.p;
    var night = IM.Sky && IM.Sky.o ? IM.Sky.o.night || 0 : 0;
    FX.uN.value = night;
    FX.uP.value.set(p.x, Z.floor(p.x, p.z), p.z);
    FX.uS.value = (IM.World.pixelHeight() || 600) / (2 * Math.tan((X.camera.fov * Math.PI) / 360));
    wonder = Math.max(0, wonder - dt);
    FX.uG.value += ((wonder > 0 ? 2.6 : 1) - FX.uG.value) * Math.min(1, dt * 2);
    if (wonder > 0 && Math.random() < dt * 9) {
      var a = Math.random() * 6.283;
      Pl.puff({ x: p.x + Math.sin(a) * 14, y: p.y + 12, z: p.z + Math.cos(a) * 14, vx: 0, vy: -3, vz: 0, s: 1, s2: 0.2, life: 2.4, c: [[1, 0.8, 0.3], [0.5, 1, 0.7], [1, 0.5, 0.9], [0.5, 0.8, 1]][Math.floor(Math.random() * 4)], kind: 1, add: true });
    }
    if (wonder <= 0 && Wa.wasWonder)
      bells.forEach(function (b) {
        b.on = false;
      });
    Wa.wasWonder = wonder > 0;
    // Trampolin-Pilze
    for (var i = 0; i < hops.length; i++) {
      var h = hops[i];
      if (h.k > 0) {
        h.k = Math.max(0, h.k - dt * 1.7);
        var q = Math.sin((1 - h.k) * 16) * h.k * 0.42;
        h.g.scale.set(h.s * (1 + q * 0.5), h.s * (1 - q), h.s * (1 + q * 0.5));
      }
      if (pl.v.y <= 1 && p.y < h.y + 0.3 && p.y > h.y - h.h && Math.hypot(p.x - h.x, p.z - h.z) < h.r && !Pl.mode() && Br.me.ko <= 0) {
        pl.v.y = h.pow * (wonder > 0 ? 1.15 : 1);
        p.y = Math.max(p.y, h.y);
        pl.onGround = false;
        pl.airT = 1;
        h.k = 1;
        sfx("boing", 0.7);
        Pl.sparkle(12, p.x, h.y + 0.4, p.z, [1, 0.5, 0.75], 10, 0.8);
        event("use", "huepfpilz");
      }
    }
    // Leuchtpilze einsammeln: einfach drüberlaufen
    for (i = 0; i < pilze.length; i++) {
      var m = pilze[i];
      if (m.t > 0) {
        m.t -= dt;
        if (m.t <= 0) m.g.visible = true;
      } else {
        var d = Math.hypot(p.x - m.x, p.z - m.z);
        if (d < 70) m.g.scale.setScalar(1.15 + Math.sin(clock * 3 + i) * 0.06);
        if (d < 3.4 && Math.abs(p.y - m.y) < 5) collect(m);
      }
    }
    bells.forEach(function (b) {
      if (b.sw > 0) {
        b.sw = Math.max(0, b.sw - dt * 0.35);
        b.g.rotation.x = Math.sin(clock * 5.5) * b.sw * 0.75;
      }
    });
    chests.forEach(function (c) {
      if (c.open) c.open += dt;
      var on = c.open ? c.open < 1.6 : full(c);
      if (!c.open || c.open > 1.6) c.open = 0;
      if (c.g.visible !== on) c.g.visible = on;
      if (c.open) c.g.scale.setScalar(1 + Math.sin(c.open * 20) * 0.08 * Math.max(0, 1 - c.open));
      if (c.fall > 0) {
        c.fall = Math.max(0, c.fall - dt * 1.4);
        c.g.position.y = c.y + c.fall * c.fall * 22;
      }
    });
    npcs.forEach(function (o) {
      var d = Math.hypot(p.x - o.x, p.z - o.z);
      if (d > 90) return;
      o.face = turn(o.face, d < 14 ? Math.atan2(p.x - o.x, p.z - o.z) : o.d.ry, dt * 4);
      o.g.rotation.y = o.face;
      Mdl.animHuman(o.g, clock + o.d.ry, d < 18 && d > 7 && !o.say ? "gWave" : "idle", 1);
      Mdl.blendHuman(o.g, dt, 8);
      if (o.say > 0) {
        o.say = Math.max(0, o.say - dt);
        if (!o.say) {
          o.lab.el.innerHTML = '<span class="mob-n">' + (o.d.id === "foerster" ? "🌲 " : "🌿 ") + o.d.name + "</span>";
          o.lab.h = 0;
        }
      }
    });
    tickTiere(dt, p, pl.speed);
    tickBoss(dt);
    mist -= dt;
    if (mist < 0 && Q > 0) {
      mist = 0.13;
      if (Math.hypot(p.x - FX.fall.x, p.z - FX.fall.z) < 110) {
        var s = (Math.random() - 0.5) * 12;
        Pl.puff({ x: FX.fall.x + FX.fall.ux * s, y: WY + 0.4, z: FX.fall.z + FX.fall.uz * s, vx: (Math.random() - 0.5) * 3, vy: 2.5, vz: (Math.random() - 0.5) * 3, s: 2, s2: 5, life: 1.5, c: [0.9, 0.97, 1], a: 0.35, drag: 1 });
      }
      if (Math.hypot(p.x - FX.smoke[0], p.z - FX.smoke[2]) < 100 && Math.random() < 0.5) Pl.puff({ x: FX.smoke[0], y: FX.smoke[1], z: FX.smoke[2], vx: 0.6, vy: 2.4, vz: 0.3, s: 1.1, s2: 3.6, life: 3, c: [0.92, 0.92, 0.95], a: 0.4 });
    }
    acc -= dt;
    if (acc < 0) {
      acc = 0.4;
      Z.spots.forEach(function (s2) {
        if (been[s2.id] || s2.id === "gate") return;
        if (Math.hypot(p.x - s2.x, p.z - s2.z) < (s2.r || 12) + 4) {
          been[s2.id] = 1;
          event("reach", s2.id);
        }
      });
    }
  }

  // ------------------------------------------------------------------
  // Admin (admin.js zeigt die Liste, solange es das Gebiet gibt)
  // ------------------------------------------------------------------
  function adminList() {
    var L = [["go:lager", "🏕️ Lager", "green"], ["go:bruecke", "🌉 Brücke", "green"], ["go:lichtung", "🌼 Lichtung", "green"], ["go:huette", "🏡 Hütte", "green"], ["go:ruine", "🏛️ Ruine", "green"], ["go:hain", "🍄 Pilzhain", "green"], ["go:see", "💧 Wasserfall", "green"], ["go:riesenbaum", "🌳 Riesenbaum", "green"]];
    return L.concat([["boss", "👑 Waldkönig wecken", "red"], ["bossko", "👑 Waldkönig besiegen", "red"], ["wunder", "✨ Waldwunder", "purple"], ["pilze", "🍄 Leuchtpilze neu", "blue"], ["truhen", "🎁 Truhen wieder voll", "gold"], ["reh", "🦌 Rehe rufen", "blue"], ["gegner", "🪵 Gegner neu", "orange"]]);
  }
  function jump(x, z) {
    X.player.p.set(x + OX, Z.h(x, z) + 0.3, z + OZ);
    X.player.v.set(0, 0, 0);
    Z.lx = undefined;
    Z.near(X.player.p);
  }
  var GO = { lager: [0, 180], bruecke: [0, 96], lichtung: [0, 48], huette: [-104, 110], ruine: [116, 18], hain: [96, -78], see: [-96, -36], riesenbaum: [0, -112] };
  function adminDo(arg) {
    if (Zs.cur !== Z || !Z) {
      if (!Zs.enter("wald")) {
        var was = Zs.free;
        Zs.free = true;
        var ok = Zs.enter("wald");
        Zs.free = was;
        if (!ok) return [false, "Geht gerade nicht"];
      }
      root.setTimeout(function () {
        if (Zs.cur && Zs.cur === Z) adminDo(arg);
      }, 700);
      IM.UI.closePanel();
      return [true, "🌲 Auf in den Flüsterwald!"];
    }
    var p = X.player.p;
    if (arg.indexOf("go:") === 0) {
      var g = GO[arg.slice(3)];
      if (!g) return [false, "Unbekannt"];
      jump(g[0], g[1]);
      IM.UI.closePanel();
      return [true, "🌲 Hier bist du!"];
    }
    if (arg === "boss" || arg === "bossko") {
      if (boss.st === "ko") {
        boss.st = "idle";
        boss.kt = 0;
        boss.hp = boss.max;
        boss.x = boss.hx;
        boss.z = boss.hz;
        set("sleep", 0);
      }
      IM.UI.closePanel();
      if (arg === "boss") {
        jump(0, -124);
        Br.me.inv = 0;
        wake(boss);
        return [true, "👑 Er ist wach!"];
      }
      jump(0, -120);
      root.setTimeout(function () {
        if (boss.st !== "ko") Br.hitMob(boss, boss.max * 9, 0, -1, true);
      }, 400);
      return [true, "👑 Bumm!"];
    }
    if (arg === "wunder") {
      startWonder();
      return [true, null];
    }
    if (arg === "pilze") {
      pilze.forEach(function (m) {
        m.t = 0;
        m.g.visible = true;
      });
      return [true, "🍄 Alle 12 Leuchtpilze sind wieder da"];
    }
    if (arg === "truhen") {
      save().C = {};
      return [true, "🎁 Alle Truhen sind wieder voll"];
    }
    if (arg === "reh") {
      deer.forEach(function (d, i) {
        d.g.position.set(p.x + Math.sin(i) * 9, p.y, p.z + Math.cos(i) * 9);
        d.st = "look";
        d.t = 6;
      });
      return [true, "🦌 Die Rehe sind da"];
    }
    if (arg === "gegner") {
      Br.mobs().forEach(function (m) {
        if (m.zone === "wald" && m.st === "ko" && m !== boss && m.o.respawn !== 0) {
          m.st = "idle";
          m.t = 1;
          m.hp = m.max;
          m.x = m.hx;
          m.z = m.hz;
        }
      });
      return [true, "🪵 Alle Gegner sind wieder da"];
    }
    return [false, "Unbekannt"];
  }
  // für Tests
  Wa.dbg = { B: B, boss: function () { return boss; }, jump: jump, hops: hops, pilze: pilze, bells: bells, chests: function () { return chests; }, deer: deer, marks: function () { return marks; }, ring: ring, open: openChest };
})(typeof window !== "undefined" ? window : globalThis);
