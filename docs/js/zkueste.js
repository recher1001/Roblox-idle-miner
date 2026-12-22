/*
  zkueste.js - Nebelküste: Strand, Hafen, Schiffswrack, Leuchtturm, Krabbenbucht
  ==============================================================================
  Modelle: tools/blender_kueste.py -> assets_kueste.js. Alles geht auch ohne
  Mission: Muscheln, Flaschenpost, Schätze, Kanone zur Insel, Angeln am Steg.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Zones || !IM.Brawl) return;
  var G = IM.Game;
  var Zs = IM.Zones;
  var Br = IM.Brawl;
  var Pl = IM.Play;
  var Mdl = IM.Models;
  var S = Zs.smooth;
  var Ku = {};
  IM.Kueste = Ku;
  var X = null;
  var T = null;
  var Z = null;
  var V = null;
  var OX = -3000;
  var OZ = 3000;
  var WY = 8; // Meeresspiegel
  var TW = [140, 78, 24]; // Leuchtturm: x, z, Bodenhöhe
  var BAY = [-165, -50, 9]; // Arena der Königskrabbe
  var SHIP = [45, 49, 8.7];
  var ISLE = [32, 150];
  var PIER = [-70, 36, 9.4]; // Anfang des Stegs, Höhe der Bretter
  var WAYS = [
    [[0, -34], [0, 8], [-30, 22], [-70, 30]],
    [[0, 0], [30, 14], [70, 12], [108, 34], [134, 62]],
    [[-70, 12], [-105, -14], [-126, -46]],
  ];
  // Treppe: genau wie in tools/blender_kueste.py
  var TURM = { a0: 4.71, da: 0.2, n: 69, rise: 0.55, ga: -0.34, gb: 3.5 };
  TURM.top = TURM.n * TURM.rise;

  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function story(typ, id, n) {
    if (IM.Story && IM.Story.event) IM.Story.event(typ, { zone: "kueste", id: id, n: n || 1 });
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function wayDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < WAYS.length; i++) b = Math.min(b, Zs.pathDist(WAYS[i], x, z));
    return b;
  }

  // ------------------------------------------------------------------
  // Landschaft (z nach Süden = Meer)
  // ------------------------------------------------------------------
  function coast(x) {
    var c = 52 + 8 * Math.sin(x * 0.021 + 0.6) + 5 * Math.sin(x * 0.05 + 2);
    c += 26 * S(60, 0, Math.abs(x - 140)); // Landzunge
    return c - 66 * S(66, 14, Math.abs(x - BAY[0])); // Bucht
  }
  function height(x, z) {
    var n = Zs.fbm(x * 0.02 + 3, z * 0.02 - 5, 3) - 0.5;
    var d = coast(x) - z; // > 0 an Land
    var h;
    if (d > 0) h = 8 + d * 0.055 + S(44, 88, d) * (4 + n * 9) + S(95, 150, d) * 3;
    else h = 8 + d * 0.105 + S(-26, -90, d) * -6;
    // Insel und Sandbank
    var pd = Zs.pathDist([[18, 64], ISLE], x, z);
    if (d < 0) h = Math.max(h, 4.4 - S(9, 26, pd) * 5);
    var di = Math.hypot(x - ISLE[0], (z - ISLE[1]) * 1.15);
    h = Math.max(h, 11.2 - S(4, 34, di) * 7.6 - S(30, 46, di) * 5);
    // Klippen im Norden
    var cl = S(-92, -118, z + n * 46 + 10 * Math.sin(x * 0.045));
    h += cl * (30 + 34 * (n + 0.5) + S(-125, -210, z) * 22);
    // Halbinsel mit Leuchtturm
    var dt = Math.hypot(x - TW[0], z - TW[1]);
    var e = z > TW[1] ? 34 : 50;
    h = Math.max(h, 7 + (TW[2] - 7) * S(e, 17, dt + n * 5));
    if (dt < 19) h = TW[2];
    // Bucht: Kessel aus Felsen, offen zum Meer und zum Weg
    var bx = x - BAY[0];
    var bz = z - BAY[1];
    var db = Math.hypot(bx, bz);
    if (db < 82) {
      var a = Math.atan2(bz, bx);
      var open = Math.max(S(0.6, 0.36, Math.abs(a - 0.1)), S(0.95, 0.6, Math.abs(a - 1.6)));
      var wall = S(33, 45, db + n * 6) * S(82, 60, db) * (1 - open);
      h = Math.max(h, 9 + wall * (24 + n * 16));
      var fl = S(40, 28, db);
      h = h + (BAY[2] - h) * fl * (bz > 14 ? S(34, 14, bz) : 1);
    }
    // ebene Plätze: Wrack, Hafen
    var sx = Math.abs(x - SHIP[0]) - 22;
    var sz = Math.abs(z - SHIP[1]) - 7;
    h += (SHIP[2] - h) * S(9, 1, Math.max(sx, sz));
    h += (10.2 - h) * S(16, 6, Math.max(Math.abs(x + 78) - 26, Math.abs(z - 18) - 9));
    // weit draußen an den Seiten höher
    var r = Math.hypot(x, z);
    if (d > 0) h += S(214, 262, r) * S(4, 40, d) * (26 + n * 40);
    return h;
  }
  var base = Zs.painter({ a: 0x5f9e2c, b: 0x9cc845, dry: 0xc0c050, dryAt: 50, seed: 6 });
  var SAND = Zs.lin(0xe2bd80);
  var WAY = Zs.lin(0xcfa264);
  var SEA1 = Zs.lin(0x5cc0a4);
  var SEA2 = Zs.lin(0x147888);
  var ROCK = Zs.lin(0xd0935c);
  function mixTo(c, d, k) {
    for (var i = 0; i < 3; i++) c[i] += (d[i] - c[i]) * k;
  }
  function paint(x, z, h, ny) {
    var o = base(x, z, h, ny);
    var c = o.c.slice();
    var n = Zs.fbm(x * 0.09, z * 0.09 + 4, 2);
    var d = coast(x) - z;
    var bay = S(44, 36, Math.hypot(x - BAY[0], z - BAY[1]));
    var sand = Math.max(1 - S(11, 12.4, h + (n - 0.5) * 2.2), bay);
    var way = (1 - S(2.4, 5, wayDist(x, z) + (n - 0.5) * 3)) * 0.9;
    var rock = S(0.86, 0.72, ny + (n - 0.5) * 0.12);
    mixTo(c, WAY, way);
    mixTo(c, SAND, sand);
    var wd = WY - h;
    mixTo(c, SEA1, S(0, 1.6, wd) * 0.7);
    mixTo(c, SEA2, S(1.6, 6, wd) * 0.9);
    var st = 0.82 + 0.3 * Math.sin(h * 1.1 + n * 5);
    mixTo(c, [ROCK[0] * st, ROCK[1] * st, ROCK[2] * st], rock);
    void d;
    return { c: c, w: [0, rock * 0.22, Math.max(sand, way) * (1 - rock) * 0.34 * (wd > 0 ? 0.6 : 1), 0], g: (1 - S(0.15, 0.5, sand)) * (1 - S(0.2, 0.6, way)) * (1 - S(0.1, 0.4, rock)), t: o.t };
  }

  // ------------------------------------------------------------------
  // Meer: Farbe nach Tiefe, Schaum und Brandung am Ufer
  // ------------------------------------------------------------------
  function sea(z) {
    var w = z.group.children.filter(function (o) {
      return o.geometry && o.geometry.type === "CircleGeometry";
    })[0];
    if (!w) return;
    var n = z.n;
    var D = new Uint8Array(n * n * 4);
    for (var i = 0; i < n * n; i++) {
      D[i * 4] = clamp(Math.round(((z.H[i] - 2) / 8) * 255), 0, 255);
      D[i * 4 + 3] = 255;
    }
    var tx = new T.DataTexture(D, n, n, T.RGBAFormat);
    tx.minFilter = tx.magFilter = T.LinearFilter;
    tx.needsUpdate = true;
    var m = IM.Scenery.waterMaterial(0x0a7fae, 0x35d8d0);
    var ob = m.onBeforeCompile;
    var wide = n * 4;
    m.onBeforeCompile = function (sh) {
      ob(sh);
      sh.uniforms.uDep = { value: tx };
      var code =
        "vec2 du = (vWP.xz - vec2(" + (z.x0 - 2).toFixed(1) + "," + (z.z0 - 2).toFixed(1) + "))/" + wide.toFixed(1) + ";\n" +
        "float dep = 8.0 - (texture2D(uDep, du).r*8.0 + 2.0); if (du.x<0.004||du.y<0.004||du.x>0.996||du.y>0.996) dep = 7.0;\n" +
        "vec3 dc = mix(vec3(0.10,0.56,0.50), vec3(0.0,0.30,0.40), smoothstep(0.1,2.6,dep)); dc = mix(dc, vec3(0.0,0.115,0.29), smoothstep(2.4,5.6,dep));\n" +
        "float nn = wvh(vWP.xz*0.035 + uTime*0.012); float n2 = wvh(vWP.xz*0.13 - uTime*0.02);\n" +
        "float ph = dep*0.62 + uTime*0.16 + nn*1.1; float b = fract(ph); foam = smoothstep(0.86,0.97,b)*(1.0-smoothstep(0.985,1.0,b));\n" +
        "foam *= smoothstep(2.9,0.5,dep)*smoothstep(0.30,0.52,n2+0.12*(1.0-dep)); foam = max(foam, smoothstep(0.34,0.04,dep - 0.12*sin(uTime*0.9+nn*9.0))*smoothstep(0.28,0.5,n2+0.12));\n" +
        "diffuseColor.rgb = mix(dc, vec3(0.80,0.88,0.90), foam); diffuseColor.a = max(mix(0.3, 0.95, smoothstep(0.0,2.2,dep)), foam*0.92);\n";
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform sampler2D uDep;\nfloat foam = 0.0;\nvoid main() {");
      if (/fr2\);\n/.test(sh.fragmentShader)) sh.fragmentShader = sh.fragmentShader.replace("diffuseColor.a = mix(0.74, 0.98, fr2);\n", "diffuseColor.a = mix(0.74, 0.98, fr2);\n" + code).replace("clamp(fz, 0.0, 0.9)); }", "clamp(fz, 0.0, 0.34)*(1.0-foam)); }");
      else sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + code);
    };
    m.customProgramCacheKey = function () {
      return "waterKueste" + X.Q;
    };
    w.material = m;
    w.geometry = new T.CircleGeometry(1450, 64);
    w.userData.live = true;
    z.sea = w;
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var bob = []; // schaukelt auf dem Wasser
  var folk = [];
  var gulls = [];
  var picks = [];
  var chests = [];
  var guns = [];
  var fogs = [];
  var lamp = null;
  var lit = false;
  var clear = 0; // 0 Nebel .. 1 klar
  var reached = {};

  function part(name, p) {
    return [IM.Assets.geo(T, name, p), IM.Assets.mats(T, X.Q)[p] || IM.Assets.mats(T, X.Q).std];
  }
  function box(z, x, zz, rx, rz, h) {
    var y = z.h(x, zz);
    z.solid(x - rx, y - 2, zz - rz, x + rx, y + h, zz + rz, { noRay: true });
  }
  function put(z, name, x, zz, ry, s, y) {
    var g = z.model(name, x, zz, ry, s);
    if (y !== undefined) g.position.y = y;
    return g;
  }
  function floats(g, a, b) {
    g.userData.live = true;
    bob.push({ g: g, y: g.position.y, a: a || 0.03, b: b || 0.12, p: Math.random() * 6 });
    return g;
  }
  function turm(z) {
    var x = TW[0];
    var c = TW[1];
    var y0 = TW[2];
    var o = { noRay: true };
    var top = y0 + TURM.top;
    put(z, "leuchtturm", x, c, 0, 1, y0);
    [[5, 2.2], [3.9, 3.9], [2.2, 5]].forEach(function (b) {
      z.solid(x - b[0], y0 - 3, c - b[1], x + b[0], top - 0.42, c + b[1]);
    });
    function sq(a, r, s, ya, yb) {
      var px = x + Math.cos(a) * r;
      var pz = c + Math.sin(a) * r;
      z.solid(px - s, ya, pz - s, px + s, yb, pz + s, o);
    }
    var i;
    for (i = 0; i < TURM.n; i++) {
      var a = TURM.a0 + i * TURM.da;
      var y = y0 + (i + 1) * TURM.rise;
      [5.6, 7.1, 8.6].forEach(function (r) {
        sq(a, r, 0.85, y - 0.6, y);
      });
      sq(a - 0.05, 10.3, 0.5, y - 0.9, y + 3.2);
      sq(a + 0.05, 10.3, 0.5, y - 0.6, y + 3.5);
    }
    // Balkon in Streifen
    function on(px, pz) {
      var r = Math.hypot(px, pz);
      if (r < 5.4) return true;
      var w = Math.atan2(pz, px);
      if (w < TURM.ga) w += Math.PI * 2;
      return r < 9.8 && w < TURM.gb;
    }
    for (var zz = -9.75; zz < 9.75; zz += 0.75) {
      var st = null;
      for (var xx = -10; xx <= 10.3; xx += 0.5) {
        var q = xx < 10 && on(xx + 0.25, zz + 0.375);
        if (q && st === null) st = xx;
        if (!q && st !== null) {
          z.solid(x + st, top - 0.42, c + zz, x + xx, top, c + zz + 0.75, o);
          st = null;
        }
      }
    }
    var w1 = TURM.ga + Math.PI * 2 - 0.6;
    for (var w = TURM.ga; w < TURM.gb; w += 0.09) sq(w, 10.3, 0.5, top, top + 3.4);
    for (w = TURM.gb; w < w1; w += 0.13) sq(w, 5.9, 0.4, top, top + 3.4);
    for (var r = 5.8; r < 10; r += 0.7) sq(TURM.gb + 0.07, r, 0.4, top, top + 3.4);
    z.solid(x - 2.1, top, c - 2.1, x + 2.1, top + 8, c + 2.1, o);
    // Lampe mit zwei Strahlen
    var g = new T.Group();
    g.position.set(x + OX, top + 3, c + OZ);
    g.userData.live = true;
    var core = new T.Mesh(new T.SphereGeometry(1.15, 18, 12), new T.MeshBasicMaterial({ color: 0x9ab0c0 }));
    g.add(core);
    var cg = new T.CylinderGeometry(1, 13, 150, 20, 1, true);
    cg.rotateX(-Math.PI / 2);
    cg.translate(0, 0, 76);
    var bm = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }", fragmentShader: "varying vec2 vU; uniform float uA; void main(){ float k=pow(vU.y,1.6); gl_FragColor=vec4(vec3(1.0,0.86,0.5)*k*uA,1.0); }" });
    var piv = new T.Group();
    piv.add(new T.Mesh(cg, bm));
    var b2 = new T.Mesh(cg, bm);
    b2.rotation.y = Math.PI;
    piv.add(b2);
    piv.visible = false;
    piv.userData.live = true;
    g.add(piv);
    z.group.add(g);
    lamp = { g: g, core: core, piv: piv, m: bm };
    z.prompts.push(function (P) {
      var d = Math.hypot(P.x - OX - x, P.z - OZ - c);
      return d < 9.8 && P.y > top - 2 ? { id: "leuchtfeuer", action: lit ? "Blinken lassen" : "Anzünden", object: "🔥 Leuchtfeuer", hold: lit ? 0 : 0.8, x: x + OX, y: top + 3, z: c + OZ, d: d * 0.5, run: ignite } : null;
    });
  }
  function schiff(z) {
    var x = SHIP[0];
    var c = SHIP[1];
    var y = SHIP[2];
    put(z, "schiff", x, c, 0, 1, y);
    function s(x0, y0, z0, x1, y1, z1, ray) {
      z.solid(x + x0, y + y0, c + z0, x + x1, y + y1, c + z1, ray ? null : { noRay: true });
    }
    for (var i = -18; i < 18; i += 3) {
      var w = i < 0 ? 6.3 * Math.pow(Math.max(0.03, 1 - Math.pow(Math.abs(i + 1.5) / 19.5, 2.6)), 0.75) : 6;
      var h = i < 0 ? 2.8 : 7.4;
      s(i, -1, w - 0.4, i + 3, h, w + 0.4);
      if (i < -9 || i >= -3) s(i, -1, -w - 0.4, i + 3, h, -w + 0.4);
    }
    s(17.8, -1, -6, 18.4, 7.4, 6);
    // Deck mit Loch, Achterdeck, Stufe
    s(0.8, 6, -6, 5.2, 6.6, 6, true);
    s(5.2, 6, -6, 9.2, 6.6, -1.7, true);
    s(5.2, 6, 1.5, 9.2, 6.6, 6, true);
    s(9.2, 6, -6, 18.2, 6.6, 6, true);
    s(11, 6.6, -6, 18.2, 8.65, 6);
    s(9.9, 6.6, -4.6, 11, 7.6, -1.9);
    // Reling
    s(1, 6.6, 5.7, 18.2, 11, 6.3);
    s(1, 6.6, -6.3, 18.2, 11, -5.7);
    s(17.9, 8.6, -6, 18.5, 12, 6);
    // Rampe
    for (i = 0; i < 12; i++) s(-8.1 + i * 0.78, -0.6 + i * 0.55, 0.5, -8.1 + (i + 1) * 0.78 + (i === 11 ? 0.4 : 0), (i + 1) * 0.55, 4.7);
    s(2.5, 0, -0.8, 3.7, 14, 0.4);
    s(12.3, 8.6, -0.8, 12.9, 10.8, 0.8);
    s(12.2, 0, -4.6, 16.8, 3.4, -2.1);
    s(11.6, 0, 2.7, 15.6, 2.5, 4.9);
    z.prompts.push(function (P) {
      var d = Math.hypot(P.x - OX - x - 12, P.z - OZ - c);
      return d < 4 && P.y > y + 7 ? { id: "steuerrad", action: "Drehen", object: "☸️ Steuerrad", hold: 0, x: x + 12.3 + OX, y: y + 12, z: c + OZ, d: d, run: horn } : null;
    });
  }
  function horn() {
    sfx("gong", 0.6);
    sfx("splash", 0.4);
    X.cam.shake = 0.5;
    story("use", "steuerrad");
    IM.UI.toast(["⚓ Leinen los! … Na ja, fast.", "🏴 Volle Kraft voraus!", "🦀 Die Krabben jubeln dir zu!"][Math.floor(Math.random() * 3)], "info");
  }
  function hafen(z) {
    var x = PIER[0];
    var y = PIER[2];
    var i;
    for (i = 0; i < 4; i++) put(z, "steg", x, PIER[1] + i * 12, 0, 1, y);
    z.solid(x - 3.2, y - 0.8, PIER[1], x + 3.2, y, PIER[1] + 48, { noRay: true });
    [["hausBlau", -100, 10, 0.25], ["hausRosa", -83, 5, 0.05], ["hausGelb", -56, 6, -0.12]].forEach(function (h) {
      put(z, h[0], h[1], h[2], h[3], 1.15);
      box(z, h[1], h[2], 5.2, 4.6, 12);
    });
    floats(put(z, "kutter", x - 9, 74, 0.05, 1, WY - 1.1), 0.03, 0.18);
    z.solid(x - 12, WY - 3, 66, x - 6, WY + 2.6, 83, { noRay: true });
    floats(put(z, "boot", x + 7, 62, 0.1, 1, WY - 0.45), 0.05, 0.14);
    floats(put(z, "boot", x + 13, 71, 0.7, 1, WY - 0.45), 0.05, 0.14);
    put(z, "boot", -30, 44, 1.2, 1, z.h(-30, 44) - 0.1).rotation.z = 0.12;
    [[-48, 98], [8, 102], [66, 104], [-118, 84]].forEach(function (b) {
      floats(put(z, "boje", b[0], b[1], 0, 1.1, WY + 0.1), 0.14, 0.2);
    });
    z.model("mineCrate", -64, 30, 0.4, 0.7);
    z.model("mineCrate", -60.5, 29, 1.0, 0.9);
    box(z, -62, 29.5, 3, 1.8, 2.6);
    z.prompts.push(function (P) {
      var d = Math.hypot(P.x - OX - x, P.z - OZ - PIER[1] - 45);
      return d < 6 && P.y > y - 1 && IM.Fun.fishAt ? { id: "kangel", action: "Angeln", object: "🎣 Meer", hold: 0, x: x + OX, y: y + 5, z: OZ + PIER[1] + 45, d: d, run: function () { IM.Fun.fishAt([x + OX, y, OZ + PIER[1] + 46], WY, z.group); } } : null;
    });
  }
  function build(z) {
    Z = z;
    X = Pl.X;
    T = X.THREE;
    V = IM.Vfx && IM.Vfx.init && IM.Vfx.init() ? IM.Vfx : null;
    sea(z);
    var K = Zs.kit();
    var r = Zs.rng(4711);
    [["hafen", -70, 26, "Hafen", "⚓", 22, 8, -10], ["wrack", SHIP[0], SHIP[1], "Schiffswrack", "🏴‍☠️", 24, -6, -14], ["leuchtturm", TW[0], TW[1], "Leuchtturm", "🗼", 18, -2, -15], ["bucht", BAY[0], BAY[1], "Krabbenbucht", "🦀", 30, 33, -2], ["insel", ISLE[0], ISLE[1], "Schatzinsel", "🏝️", 18, 0, -9]].forEach(function (q) {
      var s = z.spot(q[0], q[1], q[2], q[3], q[4]);
      s.r = q[5];
      s.dx = q[6];
      s.dz = q[7];
      if (q[0] === "leuchtturm") s.lift = 1;
      X.addLabel("wl-base", "<b>" + q[4] + " " + q[3] + "</b>", s.x, s.y + (q[0] === "leuchtturm" ? 52 : q[0] === "wrack" ? 25 : 16), s.z, 190);
    });
    turm(z);
    schiff(z);
    hafen(z);
    z.homeGate(-24, -44, 0.45);
    // Palmen und Grün
    var ok = function (x, y, m) {
      return Math.hypot(x, y) < 300 && wayDist(x, y) > 4 + m && z.free(x, y, 4 + m) && Math.hypot(x, y + 34) > 9 && !(x > -112 && x < -44 && y > -4 && y < 40);
    };
    var palms = [];
    for (var i = 0; i < 1400 && palms.length < [26, 40, 54, 62][X.Q]; i++) {
      var x = r(-225, 225);
      var y = r(-85, 60);
      var h = z.h(x, y);
      if (h < 9.3 || h > 17 || !ok(x, y, 2)) continue;
      if (palms.some(function (p) { return Math.hypot(p.x - x, p.z - y) < 8; })) continue;
      palms.push({ x: x, z: y, s: r(0.95, 1.4), ry: r(0, 6.28), k: r(0.95, 1.15) });
    }
    [[-6, 4, 1.1], [7, 3, 1.3], [-2, -8, 1.0], [10, -4, 0.9]].forEach(function (p, j) {
      palms.push({ x: ISLE[0] + p[0], z: ISLE[1] + p[1], s: p[2], ry: j * 1.7 });
    });
    z.scatter({ near: K.palm.near, far: K.asset("palmFern", K.palm.near[0][1]), list: palms, dist: 95, max: 900, solid: [0.5, 9], sink: 0.2, tall: 14 });
    K.sow(z, r, ok, [
      ["bush", 110, 0.7, 1.4, 1],
      ["oak2", 26, 0.8, 1.15, 4],
      ["blossom", 16, 0.8, 1.1, 4],
      ["flower", 260, 0.9, 1.5, 0],
      ["fern", 110, 0.8, 1.4, 0],
    ], 230);
    // Felsen: rund und warm
    var st = [];
    for (i = 0; i < 1500 && st.length < 70; i++) {
      x = r(-220, 220);
      y = r(-100, 90);
      h = z.h(x, y);
      if (h < 6.6 || h > 15 || !ok(x, y, 2)) continue;
      st.push({ x: x, z: y, s: r(0.35, 1.1), ry: r(0, 6.28), k: r(0.9, 1.1) });
    }
    z.scatter({ near: [part("felsstein", "fix")], list: st, dist: 260, solid: [1.6, 1.4], sink: 0.25, tall: 4 });
    var big = [];
    [[92, 70, 1.0], [178, 96, 1.3], [118, 104, 1.1], [168, 58, 1.0], [-118, -78, 1.5], [-128, -28, 1.1], [-203, -70, 1.6], [-206, -28, 1.4], [-190, -92, 1.5], [-150, -96, 1.4], [-120, 60, 0.9], [205, 20, 1.6], [70, -86, 1.6], [-50, -90, 1.7], [20, -98, 1.5], [150, -76, 1.8], [215, -40, 2.0]].forEach(function (b, j) {
      big.push({ x: b[0], z: b[1], s: b[2], ry: j * 1.3, y: Math.max(z.h(b[0], b[1]), 5) - 2 });
    });
    z.scatter({ near: [part("felsklotz", "fix")], list: big, dist: 800, max: 900, solid: [6, 7], tall: 14 });
    [["felsbogen", 98, 158, 0.5, 1.5], ["felsnadel", -118, 142, 0, 1.4], ["felsnadel", -138, 158, 2, 0.9], ["felsnadel", 196, 128, 1, 1.3], ["felsklotz", -10, 214, 1, 1.4]].forEach(function (f) {
      put(z, f[0], f[1], f[2], f[3], f[4], 2);
      z.solid(f[1] - 9, 0, f[2] - 6, f[1] + 9, 6, f[2] + 6, { noRay: true });
    });
    // Strandsachen
    [[-14, 40, 0.3], [10, 36, 2], [88, 36, 1], [-40, 38, 4]].forEach(function (p) {
      z.model("schirm", p[0], p[1], p[2], 1.1);
    });
    z.model("sandburg", -2, 45, 0.5, 1.1);
    z.model("sandburg", 80, 44, 1.2, 0.9);
    var sl = [];
    for (i = 0; i < 400 && sl.length < 26; i++) {
      x = r(-140, 130);
      y = coast(x) - r(-3, 16);
      h = z.h(x, y);
      if (h > 7.3 && h < 10) sl.push({ x: x, z: y, s: r(0.5, 0.95), ry: r(0, 6), c: [0xffffff, 0xffc0d8, 0xffe0a0][i % 3] });
    }
    z.scatter({ near: [part("seestern", "gloss")], list: sl, dist: 90, shadow: false, tall: 1 });
    Zs.fire(z, -22, 14);
    z.model("log", -26, 17, 0.7, 1);
    z.model("log", -18, 17.5, 2.4, 1);
    leute();
    sachen(r);
    moewen();
    nebel();
    gegner();
    z.prompts.push(prompt);
  }

  // ------------------------------------------------------------------
  // Leute
  // ------------------------------------------------------------------
  function lookJette() {
    var L = Mdl.lookFor(77, "Rare", { name: "Greta" });
    L.fem = true;
    L.hair = 0xd8562a;
    L.hairStyle = "ponytail";
    L.hat = "cap";
    L.hatColor = 0xffffff;
    L.shirt = 0x2f6fd0;
    L.pants = 0xf4f0e4;
    return L;
  }
  function lookOle() {
    var L = Mdl.lookFor(31, "Common", { name: "Otto" });
    L.fem = false;
    L.hair = 0xf0ece0;
    L.beard = 0xf0ece0;
    L.hat = "beanie";
    L.hatColor = 0xffc21a;
    L.outfit = "overalls";
    L.shirt = 0xffffff;
    L.pants = 0x2f8f9a;
    return L;
  }
  var NPCS = [
    { id: "kapitaen", name: "Käpt'n Jette", icon: "🧭", x: -62, z: 23, ry: 2.2, look: lookJette, say: "Ahoi! Oben im Leuchtturm kann man das Feuer anzünden. Dann verschwindet der Nebel!" },
    { id: "fischer", name: "Ole", icon: "🎣", x: -71.6, z: 58, ry: 2.7, look: lookOle, say: "Moin! Am Ende vom Steg beißen die dicken Fische. Und in der Bucht wohnt die Königskrabbe …" },
  ];
  function leute() {
    NPCS.forEach(function (n) {
      var g = Mdl.human(n.look(), { hi: true });
      var y = n.id === "fischer" ? PIER[2] : Z.h(n.x, n.z);
      g.position.set(n.x + OX, y, n.z + OZ);
      g.rotation.y = n.ry;
      g.traverse(function (o) {
        o.userData.live = true;
        if (o.isMesh) o.castShadow = X.Q >= 1;
      });
      Z.group.add(g);
      X.addLabel("wl-base", "<b>" + n.icon + " " + n.name + "</b>", n.x + OX, y + 7.6, n.z + OZ, 60);
      folk.push({ n: n, g: g, ry: n.ry });
    });
  }
  function talk(n) {
    if (IM.Story && IM.Story.talk) IM.Story.talk(n.id);
    else IM.UI.toast(n.icon + " " + n.name + ": " + n.say, "info");
  }

  // ------------------------------------------------------------------
  // Muscheln, Flaschenpost, Schätze, Kanonen
  // ------------------------------------------------------------------
  var POST = ["„Hilfe, mir ist langweilig! Dein Delfin“", "„Wer das liest, hat heute Glück.“", "„Suche Freund zum Sandburgenbauen.“", "„Grab da, wo ein rotes X ist!“", "„Die Königskrabbe hat Angst vor Kitzeln.“"];
  function sachen(r) {
    var i;
    var sp = [[-22, 47], [16, 41], [28, 36], [70, 40], [98, 28], [-50, 44], [-96, 32], [-122, 10], [ISLE[0] + 10, ISLE[1] + 8], [ISLE[0] - 11, ISLE[1] - 4], [-150, -34], [-182, -44]];
    sp.forEach(function (p, j) {
      item("muschel", p[0], p[1], j, 1.05);
    });
    [[-36, 60], [22, 74], [84, 62], [-112, 42], [ISLE[0] - 2, ISLE[1] - 24]].forEach(function (p, j) {
      item("flaschenpost", p[0], p[1], j, 1.15);
    });
    void r;
    [[ISLE[0], ISLE[1] + 1], [104, 12], [-138, -72]].forEach(function (p, j) {
      schatz("dig" + j, p[0], p[1], j * 0.9, false);
    });
    schatz("truhe", SHIP[0] + 8, SHIP[1] - 3.2, 0, true);
    for (i = 0; i < 2; i++) kanone([[-34, 30], [ISLE[0] - 6, ISLE[1] - 9]][i], [[ISLE[0] + 2, ISLE[1] + 11], [-6, 38]][i], i);
  }
  function item(kind, x, z, i, s) {
    var g = Pl.model(kind);
    var y = Z.h(x, z);
    var wet = y < WY - 0.1;
    g.position.set(x + OX, wet ? WY - 0.5 : y + 0.1, z + OZ);
    g.scale.setScalar(s);
    g.rotation.y = i;
    g.userData.live = true;
    Z.group.add(g);
    picks.push({ kind: kind, g: g, y: g.position.y, wet: wet, i: i, t: 0 });
  }
  var got = { muschel: 0, flaschenpost: 0 };
  function pick(o) {
    o.t = 80;
    o.g.visible = false;
    got[o.kind]++;
    var p = o.g.position;
    Pl.sparkle(12, p.x, p.y + 1.4, p.z, o.kind === "muschel" ? [1, 0.6, 0.8] : [0.4, 1, 0.8], 8, 1);
    sfx("sparkle", 0.5);
    var pay = IM.Extra.pay((o.kind === "muschel" ? 8 : 20) * Pl.fair("k" + o.kind + o.i, 70));
    IM.Extra.xp(1);
    if (o.kind === "muschel") Br.pop(p.x, p.y + 3, p.z, "🐚 +" + pay, "gold");
    else IM.UI.toast("🍾 Flaschenpost: " + POST[o.i] + " +" + pay, "gold");
    story("collect", o.kind);
  }
  function schatz(id, x, z, ry, open) {
    var y = open ? SHIP[2] + 0.2 : Z.h(x, z);
    var o = { id: id, x: x + OX, y: y, z: z + OZ, t: 0, a: 0, open: open, on: false };
    o.g = new T.Group();
    o.g.add(Pl.model("chestGold"));
    o.lid = Pl.model("lidGold");
    o.lid.position.set(0, 2.1, -1.3);
    o.g.add(o.lid);
    o.g.position.set(o.x, y, o.z);
    o.g.rotation.y = ry;
    o.g.userData.live = o.lid.userData.live = true;
    o.g.visible = open;
    Z.group.add(o.g);
    if (!open) {
      var m = new T.MeshBasicMaterial({ color: 0xf03a2a });
      o.xm = new T.Group();
      [0.8, -0.8].forEach(function (a) {
        var b = new T.Mesh(new T.BoxGeometry(4, 0.12, 0.7), m);
        b.rotation.y = a;
        o.xm.add(b);
      });
      o.xm.position.set(o.x, y + 0.12, o.z);
      o.xm.userData.live = true;
      Z.group.add(o.xm);
    }
    chests.push(o);
  }
  function openChest(o) {
    o.t = 200;
    o.on = true;
    o.a = 0;
    o.g.visible = true;
    if (o.xm) o.xm.visible = false;
    Pl.dust(10, o.x, o.y, o.z, 6, 1.6, 4);
    sfx("riser", 0.3);
    root.setTimeout(function () {
      sfx("coins", 0.8);
      Pl.sparkle(26, o.x, o.y + 3, o.z, [1, 0.8, 0.3], 12, 1.3);
      IM.UI.toast((o.open ? "🏴‍☠️ Piratentruhe" : "💰 Schatz ausgegraben") + "! +" + IM.Extra.pay(60 * Pl.fair("schatz" + o.id, 190)), "gold");
      IM.Extra.xp(4);
      story("use", o.open ? "truhe" : "schatz");
    }, 550);
  }
  function kanone(a, b, i) {
    var ry = Math.atan2(b[0] - a[0], b[1] - a[1]);
    var y = Z.h(a[0], a[1]);
    var g = new T.Group();
    g.add(Pl.model("cannonBase"));
    var pv = new T.Group();
    pv.position.y = 3.2;
    pv.rotation.x = -0.85;
    pv.add(Pl.model("cannonBarrel"));
    g.add(pv);
    g.position.set(a[0] + OX, y, a[1] + OZ);
    g.rotation.y = ry;
    pv.userData.live = true;
    Z.group.add(g);
    Z.solid(a[0] - 2, y - 1, a[1] - 2, a[0] + 2, y + 3.4, a[1] + 2, { noRay: true });
    guns.push({ x: a[0] + OX, y: y, z: a[1] + OZ, tx: b[0] + OX, tz: b[1] + OZ, ry: ry, pv: pv, i: i });
  }
  function fire(c) {
    if (Pl.mode() || Pl.busy()) return;
    var pl = X.player;
    var t = 0;
    var fly = false;
    var y0 = c.y + 3.2;
    var y1 = Z.floor(c.tx, c.tz);
    var D = 2.6;
    var vh = Math.hypot(c.tx - c.x, c.tz - c.z) / D;
    var up = 38;
    var vy = 0;
    function end() {
      Pl.setMode(null);
      pl.v.set(0, 0, 0);
      Z.lx = undefined;
    }
    Pl.setMode({
      id: "kkanone",
      pose: function () {
        return fly ? { mode: "dive", t: t } : null;
      },
      hide: function () {
        return !fly;
      },
      rot: function (M) {
        if (!fly) return;
        M.rotation.order = "YXZ";
        M.rotation.y = c.ry;
        M.rotation.x = 1.35 - Math.atan2(vy, vh);
      },
      abort: end,
      step: function (dt) {
        t += dt;
        pl.onGround = false;
        pl.face = c.ry;
        if (!fly) {
          pl.p.set(c.x, c.y + 1, c.z);
          pl.v.set(0, 0, 0);
          if (Math.random() < 0.7) Pl.sparkle(1, c.x, c.y + 4.8, c.z, [1, 0.6, 0.2], 4, 0.7);
          if (t < 1.1) return;
          fly = true;
          t = 0;
          sfx("boom", 0.8);
          sfx("bigwhoosh", 0.5);
          X.cam.shake = 1;
          Pl.dust(18, c.x, c.y + 4, c.z, 14, 3, 6);
          return;
        }
        var k = Math.min(1, t / D);
        pl.p.set(c.x + (c.tx - c.x) * k, y0 + (y1 - y0) * k + 4 * up * k * (1 - k), c.z + (c.tz - c.z) * k);
        vy = (y1 - y0 + 4 * up * (1 - 2 * k)) / D;
        pl.v.set(0, 0, 0);
        if (Math.random() < 0.8) Pl.puff({ x: pl.p.x, y: pl.p.y + 2, z: pl.p.z, s: 1.4, s2: 3, life: 0.7, c: [1, 0.96, 0.9], a: 0.35, drag: 1 });
        if (k < 1) return;
        end();
        pl.p.y = y1 + 0.05;
        Pl.land(80);
        pl.onGround = true;
        X.cam.yaw = c.ry + Math.PI;
        X.cam.pitch = 0.3;
        story("use", "kanone");
        IM.UI.toast(c.i ? "💣 Zurück am Strand!" : "🏝️ Willkommen auf der Schatzinsel!", "gold");
      },
      cam: function (camera, dt, setFov, b0) {
        var s = Math.sin(c.ry);
        var q = Math.cos(c.ry);
        if (!fly) {
          camera.position.set(c.x - s * 11 + q * 6, c.y + 6, c.z - q * 11 - s * 6);
          camera.lookAt(c.x, c.y + 4.5, c.z);
          return true;
        }
        camera.position.set(pl.p.x - s * 14, pl.p.y + 5, pl.p.z - q * 14);
        camera.lookAt(pl.p.x + s * 12, pl.p.y + 1 + vy * 0.06, pl.p.z + q * 12);
        setFov(b0 + 12);
        return true;
      },
    });
  }
  function prompt(P) {
    var best = null;
    function add(o) {
      if (!best || o.d < best.d) best = o;
    }
    var i;
    for (i = 0; i < folk.length; i++) {
      var f = folk[i];
      var p = f.g.position;
      var d = Math.hypot(P.x - p.x, P.z - p.z);
      if (d < 7 && Math.abs(P.y - p.y) < 5) add({ id: "talk" + f.n.id, action: "Reden", object: f.n.icon + " " + f.n.name, hold: 0, x: p.x, y: p.y + 6, z: p.z, d: d - 1, run: talk.bind(null, f.n) });
    }
    for (i = 0; i < chests.length; i++) {
      var o = chests[i];
      d = Math.hypot(P.x - o.x, P.z - o.z);
      if (o.t <= 0 && d < 5 && Math.abs(P.y - o.y) < 4) add({ id: "sch" + o.id, action: o.open ? "Öffnen" : "Graben", object: o.open ? "🏴‍☠️ Truhe" : "❌ Schatz", hold: o.open ? 0.3 : 0.8, x: o.x, y: o.y + 4, z: o.z, d: d, run: openChest.bind(null, o) });
    }
    for (i = 0; i < guns.length; i++) {
      var c = guns[i];
      d = Math.hypot(P.x - c.x, P.z - c.z);
      if (d < 7) add({ id: "kan" + i, action: "Reinklettern", object: c.i ? "💣 Zurück zum Strand" : "💣 Zur Schatzinsel", hold: 0, x: c.x, y: c.y + 7, z: c.z, d: d, run: fire.bind(null, c) });
    }
    return best;
  }

  // ------------------------------------------------------------------
  // Möwen: sitzen, bis man kommt, fliegen dann eine Runde
  // ------------------------------------------------------------------
  function moewen() {
    var S0 = [[-73.1, 11.5, 73.2], [-66.9, 11.5, 91.2], [6, 0, 45], [22.2, 18.9, 49], [-18, 0, 50], [TW[0] + 12, 0, TW[1] - 10], [ISLE[0] + 8, 0, ISLE[1] - 4], [86, 0, 46]];
    S0.slice(0, X.Q <= 0 ? 4 : 8).forEach(function (p, i) {
      var g = new T.Group();
      g.add(Pl.model("gullBody"));
      var w = [1, -1].map(function (s) {
        var m = Pl.model("gullWing");
        m.position.set(0.3 * s, 1.4, 0);
        m.scale.x = s;
        m.userData.live = true;
        g.add(m);
        return m;
      });
      g.userData.live = true;
      Z.group.add(g);
      gulls.push({ g: g, w: w, x: p[0] + OX, y: p[1] || Z.h(p[0], p[2]), z: p[2] + OZ, t: i % 2 ? 0 : 5 + i * 2, fly: i % 2 === 1, i: i, a: 0 });
    });
  }
  function tickGulls(dt, clock, P) {
    gulls.forEach(function (u) {
      var g = u.g;
      u.t += dt;
      if (!u.fly) {
        g.position.set(u.x, u.y, u.z);
        g.rotation.set(0, u.i * 2 + Math.sin(clock * 0.5 + u.i) * 0.7, 0);
        u.w[0].rotation.set(0, 1.25, -1.2);
        u.w[1].rotation.set(0, -1.25, 1.2);
        if (Math.hypot(P.x - u.x, P.z - u.z) < 9 && Math.abs(P.y - u.y) < 12) {
          u.fly = true;
          u.t = 0;
          u.a = Math.atan2(u.x - P.x, u.z - P.z);
          sfx("bird", 0.4);
          if (Math.random() < 0.35) {
            Br.pop(u.x, u.y + 3, u.z, "🪶 +" + IM.Extra.pay(6 * Pl.fair("gull" + u.i, 60)), "gold");
            sfx("coins", 0.3);
          }
        }
        return;
      }
      // Kreis, der am Sitzplatz beginnt und endet
      var D = 17;
      var k = u.t / D;
      if (k >= 1) {
        if (Math.hypot(P.x - u.x, P.z - u.z) > 14) u.fly = false;
        u.t = 0;
        return;
      }
      var R = 24 + u.i * 3;
      var q = k * Math.PI * 2;
      var cx = u.x + Math.sin(u.a) * R;
      var cz = u.z + Math.cos(u.a) * R;
      var an = u.a + Math.PI + q;
      g.position.set(cx + Math.sin(an) * R, u.y + Math.sin(k * Math.PI) * (15 + u.i), cz + Math.cos(an) * R);
      g.rotation.set(-Math.cos(k * Math.PI) * 0.45, an + Math.PI / 2, 0.35, "YXZ");
      var fl = Math.sin(clock * 11 + u.i) * (Math.sin(clock * 0.9 + u.i) > 0.1 ? 0.7 : 0.12);
      u.w[0].rotation.set(0, 0, fl + 0.1);
      u.w[1].rotation.set(0, 0, -fl - 0.1);
    });
  }

  // ------------------------------------------------------------------
  // Nebel und Leuchtfeuer
  // ------------------------------------------------------------------
  function nebel() {
    var c = root.document.createElement("canvas");
    c.width = c.height = 64;
    var k = c.getContext("2d");
    if (!k) return;
    var g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,.85)");
    g.addColorStop(0.5, "rgba(255,255,255,.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    k.fillStyle = g;
    k.fillRect(0, 0, 64, 64);
    var tx = new T.CanvasTexture(c);
    [[-60, 175, 90], [20, 205, 110], [110, 190, 100], [190, 130, 90], [-150, 140, 90], [-205, 70, 80], [60, 235, 120], [225, 60, 70], [-20, 260, 130]].forEach(function (p, i) {
      if (X.Q <= 0 && i % 2) return;
      var s = new T.Sprite(new T.SpriteMaterial({ map: tx, color: 0xf4fbff, transparent: true, depthWrite: false, fog: false, opacity: 0.6 }));
      s.scale.set(p[2] * 1.7, p[2] * 0.42, 1);
      s.position.set(p[0] + OX, WY + p[2] * 0.12, p[1] + OZ);
      s.userData.live = true;
      s.renderOrder = 4;
      Z.group.add(s);
      fogs.push({ s: s, x: s.position.x, i: i });
    });
  }
  var skyWas = null;
  var skyT = 0;
  function sun(on) {
    var Sk = IM.Sky;
    if (!Sk) return;
    if (on && !skyWas) {
      skyWas = { t: Sk.time, w: Sk.weather };
      if (Sk.time === null || Sk.time === undefined) Sk.time = 0.2;
      if (Sk.weather === null || Sk.weather === undefined) Sk.weather = "clear";
      skyT = root.setInterval(function () {
        if (!Zs.cur && !Zs.held && !Zs.going()) sun(false);
      }, 400);
    } else if (!on && skyWas) {
      root.clearInterval(skyT);
      Sk.time = skyWas.t;
      Sk.weather = skyWas.w;
      skyWas = null;
    }
  }
  function ignite() {
    var p = lamp.g.position;
    Pl.sparkle(30, p.x, p.y, p.z, [1, 0.8, 0.35], 16, 1.5);
    if (V && X.Q > 0) V.flare(p.x, p.y, p.z, 26, { color: 0xffe0a0, life: 0.5 });
    story("use", "leuchtfeuer");
    if (lit) {
      lamp.blink = 2;
      sfx("sparkle", 0.6);
      return;
    }
    lit = true;
    lamp.piv.visible = true;
    sun(true);
    sfx("fire", 0.6);
    sfx("fanfare", 0.6);
    IM.UI.banner("☀️ Das Leuchtfeuer brennt!", "Der Nebel verschwindet. +" + IM.Extra.pay(45 * Pl.fair("leuchtfeuer", 240)));
    IM.UI.confetti(60);
  }
  function setLit(on) {
    lit = on;
    if (!on) {
      lamp.piv.visible = false;
      sun(false);
    }
  }
  function tickFog(dt, clock) {
    clear += clamp((lit ? 1 : 0) - clear, -dt * 0.5, dt * 0.28);
    var f = Z.def.fog;
    f[1] = 0.0015 - clear * 0.0008;
    f[2] = 0.6 - clear * 0.2;
    for (var i = 0; i < fogs.length; i++) {
      var o = fogs[i];
      o.s.position.x = o.x + Math.sin(clock * 0.05 + o.i) * 14;
      o.s.material.opacity = (0.5 - clear * 0.5) * (IM.Sky && IM.Sky.o ? 1 - 0.7 * IM.Sky.o.night : 1);
      o.s.visible = clear < 0.98;
    }
    lamp.blink = Math.max(0, (lamp.blink || 0) - dt);
    var bl = lamp.blink > 0 ? 0.5 + 0.5 * Math.sin(clock * 22) : 1;
    lamp.core.material.color.setHex(lit ? 0xffe9a0 : 0x9ab0c0);
    if (lit) {
      lamp.core.material.color.multiplyScalar(0.7 + bl);
      lamp.piv.rotation.y = clock * 0.7;
      lamp.m.uniforms.uA.value = 0.34 * clear * bl;
    }
  }

  // ------------------------------------------------------------------
  // Gegner: Krabben und die Königskrabbe
  // ------------------------------------------------------------------
  function crabAnim(g, m, dt, clock) {
    var s = m.s0;
    var mv = m.mv > 0;
    m.side2 = (m.side2 || 0) + ((mv && m.st !== "wind" ? 1.1 : 0) - (m.side2 || 0)) * Math.min(1, dt * 8);
    g.rotation.y = m.face + m.side2; // Krabben laufen seitwärts
    g.rotation.z = mv ? Math.sin(m.ph * 2) * 0.09 : 0;
    g.rotation.x = 0;
    var sy = 1 + Math.sin(clock * 3 + m.ph) * 0.03 - m.sq * 0.3;
    if (mv) g.position.y += Math.abs(Math.sin(m.ph * 2)) * 0.25;
    if (m.st === "wind") g.rotation.x = -0.45 * (1 - m.t / m.wind);
    else if (m.st === "hit") g.rotation.x = 0.4 * Math.max(0, m.t / 0.32);
    if (m.st === "ko") {
      // auf den Rücken plumpsen
      var k = Math.min(1, m.kt / 0.45);
      g.rotation.z = k * Math.PI;
      g.position.y += Math.sin(k * Math.PI) * 2.4 + k * 2;
      sy = 1;
      s *= m.kt > 1.1 ? Math.max(0.01, 1 - (m.kt - 1.1) * 2) : 1;
    }
    g.scale.set(s * (2 - sy), s * sy, s * (2 - sy));
  }
  function gegner() {
    [[-16, 32, 6], [18, 30, 6], [74, 34, 7], [98, 38, 8], [-108, 26, 7], [-122, 2, 8], [ISLE[0] + 12, ISLE[1] - 2, 9], [-8, 44, 6]].forEach(function (p, i) {
      Br.mob({
        id: "krabbe" + i, zone: "kueste", kind: "krabbe", name: "Strandkrabbe", icon: "🦀", x: p[0] + OX, z: p[1] + OZ, lv: p[2], hp: 52 + p[2] * 9, dmg: 7 + p[2] * 0.7, speed: 12.5, roam: 9, see: 10, hostile: true, leash: 34, r: 1.7, h: 4, reach: 4.8, wind: 0.75, rest: 1.2, respawn: 35, sec: 9 + p[2], xp: 6,
        shout: ["Zwick!", "Mein Strand!", "Zack zack!"][i % 3],
        make: function () {
          return Pl.model("crab");
        },
        scale: 1.05,
        anim: crabAnim,
        onKo: function () {
          story("kill", "krabbe");
        },
      });
    });
    king = Br.mob({
      id: "koenigskrabbe", zone: "kueste", kind: "koenigskrabbe", name: "Königskrabbe", icon: "👑", boss: true, x: BAY[0] + OX, z: BAY[1] + OZ, lv: 12, hp: 1250, dmg: 16, speed: 9, see: 26, hostile: true, leash: 52, r: 4.2, h: 8.6, roam: 5, stay: true, respawn: 90, sec: 0, xp: 40, shout: "WER STÖRT DEN KÖNIG?!", scale: 1.15, make: makeKing, anim: kingAnim, think: kingThink, onKo: kingKo,
    });
  }
  var king = null;
  var marks = [];
  /** Figur des Bosses für den Film (film3d.js) */
  Ku.figure = function () {
    T = T || Pl.X.THREE;
    return makeKing();
  };
  function makeKing() {
    var g = new T.Group();
    var b = new T.Group();
    b.add(Pl.model("kkBody"));
    g.add(b);
    var K = { b: b, c: [], l: [] };
    [1, -1].forEach(function (s) {
      var c = Pl.model("kkClaw");
      c.position.set(3.4 * s, 3, 1.6);
      c.scale.x = s;
      b.add(c);
      K.c.push(c);
      for (var i = 0; i < 3; i++) {
        var l = Pl.model("kkLeg");
        l.position.set(3.1 * s, 2.35, 0.9 - i * 1.3);
        l.scale.x = s;
        l.rotation.y = s * (-0.35 + i * 0.4);
        g.add(l);
        K.l.push(l);
      }
    });
    g.userData.K = K;
    return g;
  }
  /** Warnfläche am Boden: r = Kreis, oder w/l = Bahn in Richtung ry. fn nach t Sekunden */
  function mark(o) {
    var m = new T.Group();
    var geo = o.r ? new T.CircleGeometry(o.r, 36) : new T.PlaneGeometry(o.w, o.l);
    geo.rotateX(-Math.PI / 2);
    if (!o.r) geo.translate(0, 0, o.l / 2);
    var a = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.28, depthWrite: false }));
    var b = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.45, depthWrite: false }));
    b.position.y = 0.04;
    m.add(a);
    m.add(b);
    m.position.set(o.x, Z.floor(o.x, o.z) + 0.22, o.z);
    m.rotation.y = o.ry || 0;
    m.traverse(function (q) {
      q.renderOrder = 2;
    });
    X.dynGroup.add(m);
    o.g = m;
    o.fill = b;
    o.T = o.t;
    marks.push(o);
    return o;
  }
  function unmark(i) {
    X.dynGroup.remove(marks[i].g);
    X.disposeTree(marks[i].g);
    marks.splice(i, 1);
  }
  function tickMarks(dt) {
    for (var i = marks.length - 1; i >= 0; i--) {
      var o = marks[i];
      o.t -= dt;
      var k = clamp(1 - o.t / o.T, 0.02, 1);
      if (o.r) o.fill.scale.set(k, 1, k);
      else o.fill.scale.z = k;
      if (o.bub) o.bub.position.y = o.g.position.y + 1.4 + Math.pow(1 - k, 1.4) * 26;
      if (o.t > 0) continue;
      if (o.bub) {
        X.dynGroup.remove(o.bub);
        X.disposeTree(o.bub);
      }
      unmark(i);
      o.fn(o);
    }
  }
  function noMarks() {
    for (var i = marks.length - 1; i >= 0; i--) {
      if (marks[i].bub) X.dynGroup.remove(marks[i].bub);
      unmark(i);
    }
  }
  function splashAt(x, z, r, dmg, heavy) {
    var P = X.player.p;
    var y = Z.floor(x, z);
    Pl.dust(10, x, y, z, r * 1.6, 1.8, 4);
    if (V) V.shock(x, z, r * 1.15, 0xffd08a, 0.4, y + 0.2);
    var dx = P.x - x;
    var dz = P.z - z;
    var d = Math.hypot(dx, dz);
    if (d < r + 0.3 && P.y - y < 5) Br.hurt(dmg, dx / (d || 1), dz / (d || 1), { name: "Die Königskrabbe", heavy: heavy });
  }
  function kingThink(m, dt, d) {
    if (!m.mad) {
      if (m.b) {
        m.b = null;
        noMarks();
      }
      return false;
    }
    var b = m.b || (m.b = { st: "rest", t: 1.6, last: -1, n: 0 });
    var P = X.player.p;
    var a = Math.atan2(P.x - m.x, P.z - m.z);
    var wild = m.hp < m.max * 0.5;
    b.t -= dt;
    function turn(k) {
      var q = a - m.face;
      m.face += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * k);
    }
    m.st = "rest";
    m.t = 1;
    if (wild && !b.wild) {
      b.wild = true;
      Br.say(m, "JETZT WERD ICH SAUER!", 2.5);
      sfx("roar", 0.6);
    }
    if (b.st === "rest") {
      turn(3);
      if (d > 8.5 && b.t < 1.3) {
        m.x += Math.sin(m.face) * m.sp * dt;
        m.z += Math.cos(m.face) * m.sp * dt;
        m.mv = m.sp;
      }
      if (b.t <= 0) {
        var n = b.n++ % (wild ? 4 : 3);
        b.st = ["slam", "bubble", "dash", "spin"][n];
        b.f = m.face;
        if (b.st === "slam") {
          b.t = b.T = 1.15;
          var r = Math.min(9, d);
          mark({ x: m.x + Math.sin(a) * r, z: m.z + Math.cos(a) * r, r: 5.6, t: 1.15, fn: function (o) { splashAt(o.x, o.z, 5.6, 17, true); sfx("boom", 0.7); X.cam.shake = 0.7; } });
        } else if (b.st === "bubble") {
          b.t = b.T = 2.7;
          for (var i = 0; i < (wild ? 7 : 5); i++) {
            var u = i ? Math.random() * 6.28 : 0;
            var q = i ? 5 + Math.random() * 9 : 0;
            var o = mark({ x: P.x + Math.sin(u) * q, z: P.z + Math.cos(u) * q, r: 3.6, t: 1.3 + i * 0.2, fn: function (w) { splashAt(w.x, w.z, 3.6, 10, false); sfx("splash", 0.5); } });
            o.bub = new T.Mesh(new T.SphereGeometry(1.5, 16, 12), new T.MeshStandardMaterial({ color: 0x9af0ff, transparent: true, opacity: 0.6, roughness: 0.05 }));
            o.bub.position.set(o.x, 40, o.z);
            X.dynGroup.add(o.bub);
          }
        } else if (b.st === "dash") {
          b.t = b.T = 1.25;
          b.f = a;
          mark({ x: m.x, z: m.z, w: 8, l: 30, ry: a, t: 1.25, fn: function () { b.st = "run"; b.t = 0.85; b.hit = false; sfx("bigwhoosh", 0.6); } });
        } else {
          b.t = b.T = 1.5;
          Br.say(m, "Spring!", 1.3);
          mark({ x: m.x, z: m.z, r: 13, t: 1.5, fn: function (w) {
            sfx("mega", 0.5);
            X.cam.shake = 0.8;
            if (V) V.shock(w.x, w.z, 14, 0xffa03a, 0.5, Z.floor(w.x, w.z) + 0.3);
            var pd = Math.hypot(P.x - w.x, P.z - w.z);
            if (pd < 13 && P.y - Z.floor(P.x, P.z) < 1.6) Br.hurt(18, (P.x - w.x) / (pd || 1), (P.z - w.z) / (pd || 1), { name: "Die Königskrabbe", heavy: true });
          } });
        }
        sfx("charge", 0.35);
      }
    } else if (b.st === "run") {
      m.face = b.f + Math.PI / 2; // seitwärts!
      var nx = m.x + Math.sin(b.f) * 34 * dt;
      var nz = m.z + Math.cos(b.f) * 34 * dt;
      m.mv = 30;
      if (!b.hit && d < 5.6) b.hit = Br.hurt(16, Math.sin(b.f), Math.cos(b.f), { name: "Die Königskrabbe", heavy: true });
      if (Math.hypot(nx - m.hx, nz - m.hz) > 27) b.t = 0;
      else {
        m.x = nx;
        m.z = nz;
      }
      if (b.t <= 0) {
        b.st = "dizzy";
        b.t = 2.6;
        Br.say(m, "💫 Uiii … schwindelig!", 2.4);
      }
    } else {
      if (b.st === "dizzy") m.vx = m.vz = 0;
      if (b.t <= 0) {
        b.st = "rest";
        b.t = wild ? 1.5 : 2.1;
      }
    }
    return true;
  }
  function kingAnim(g, m, dt, clock) {
    var K = g.userData.K;
    var b = m.b || { st: "", t: 0 };
    var s = m.s0;
    var k = b.T ? clamp(1 - b.t / b.T, 0, 1) : 0;
    var cl = [Math.sin(clock * 2) * 0.12, Math.sin(clock * 2 + 1.5) * 0.12];
    var y = Math.sin(clock * 2.2) * 0.12;
    var tilt = 0;
    var spin = 0;
    if (b.st === "slam") cl[0] = cl[1] = k < 0.86 ? -1.5 * Math.min(1, k * 1.6) : 0.5;
    else if (b.st === "bubble") {
      tilt = -0.25;
      y += Math.abs(Math.sin(clock * 9)) * 0.35;
    } else if (b.st === "dash") y += Math.sin(clock * 40) * 0.08;
    else if (b.st === "spin") {
      y -= k * 0.8;
      cl[0] = cl[1] = -0.6;
      if (k > 0.85) spin = ((k - 0.85) / 0.15) * 6.28;
    } else if (b.st === "dizzy") {
      tilt = Math.sin(clock * 5) * 0.16;
      cl[0] = cl[1] = 0.45;
      y -= 0.7;
    }
    if (m.st === "ko") {
      var q = Math.min(1, m.kt / 0.6);
      g.rotation.z = q * Math.PI;
      g.position.y += Math.sin(q * Math.PI) * 5 + q * 5;
      s *= m.kt > 1.1 ? Math.max(0.01, 1 - (m.kt - 1.1) * 2) : 1;
    } else g.rotation.z = 0;
    g.scale.setScalar(s);
    g.rotation.y = m.face + spin;
    K.b.position.y += (y - m.sq * 0.3 - K.b.position.y) * Math.min(1, dt * 16);
    K.b.rotation.x = tilt;
    K.c.forEach(function (c, i) {
      c.rotation.x += (cl[i] - c.rotation.x) * Math.min(1, dt * 18);
      c.rotation.y = (i ? -1 : 1) * (0.1 + Math.sin(clock * 3) * 0.06);
    });
    K.l.forEach(function (l, i) {
      l.rotation.z = m.mv > 0 ? Math.sin(m.ph * 1.4 + i * 2.1) * 0.28 * l.scale.x : 0;
    });
  }
  function kingKo(m) {
    noMarks();
    m.b = null;
    story("kill", "koenigskrabbe");
    story("boss", "koenigskrabbe");
    var f = Pl.fair("koenigskrabbe", 80);
    IM.UI.banner("👑 Königskrabbe besiegt!", "+" + IM.Extra.pay(150 * f));
    IM.UI.confetti(140);
    sfx("fanfare", 0.8);
    IM.Extra.xp(15);
    if (f === 1 && IM.Items) {
      var id = IM.Items.roll(false);
      IM.Items.add(id, 1);
      IM.UI.toast("🎁 Dazu: " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name, "gold");
    }
    G.save();
  }
  // Lebensbalken oben
  var bar = null;
  function tickBar() {
    var on = !!(king && king.mad && king.st !== "ko" && Zs.cur === Z);
    if (!bar) {
      if (!on) return;
      bar = root.document.createElement("div");
      bar.style.cssText = "position:absolute;left:50%;top:64px;transform:translateX(-50%);width:min(340px,42vw);z-index:6;pointer-events:none;text-align:center;font-weight:800;color:#fff;text-shadow:0 1px 3px #000";
      bar.innerHTML = '👑 Königskrabbe<div style="height:14px;border-radius:9px;background:rgba(20,10,10,.6);border:2px solid #fff;overflow:hidden"><i style="display:block;height:100%;background:linear-gradient(#ff8a5a,#e8302a)"></i></div>';
      root.document.getElementById("app").appendChild(bar);
    }
    if (bar.hidden === on) bar.hidden = !on;
    if (on) bar.querySelector("i").style.width = Math.max(0, (king.hp / king.max) * 100).toFixed(1) + "%";
  }

  // ------------------------------------------------------------------
  // jedes Bild
  // ------------------------------------------------------------------
  var acc = 0;
  function tick(z, dt, clock) {
    var P = X.player.p;
    var i;
    if (z.sea) z.sea.position.y = WY + Math.sin(clock * 0.55) * 0.09;
    for (i = 0; i < bob.length; i++) {
      var o = bob[i];
      o.g.position.y = o.y + Math.sin(clock * 1.1 + o.p) * o.b;
      o.g.rotation.z = Math.sin(clock * 0.9 + o.p) * o.a;
      o.g.rotation.x = Math.sin(clock * 0.7 + o.p * 2) * o.a * 0.6;
    }
    for (i = 0; i < folk.length; i++) {
      var f = folk[i];
      var d = Math.hypot(P.x - f.g.position.x, P.z - f.g.position.z);
      f.g.visible = d < 170;
      if (d > 80) continue;
      var w = d < 16 ? Math.atan2(P.x - f.g.position.x, P.z - f.g.position.z) : f.ry;
      var q = w - f.g.rotation.y;
      f.g.rotation.y += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 4);
      Mdl.animHuman(f.g, clock + i * 3, d < 16 && d > 7 ? "gWave" : "idle", 1);
      Mdl.blendHuman(f.g, dt, 8);
      if (Mdl.faceTick) Mdl.faceTick(f.g, dt);
    }
    for (i = 0; i < picks.length; i++) {
      var k = picks[i];
      if (k.t > 0) {
        k.t -= dt;
        if (k.t <= 0) k.g.visible = true;
        continue;
      }
      var g = k.g;
      var pd = Math.hypot(P.x - g.position.x, P.z - g.position.z);
      if (pd > 90) continue;
      g.position.y = k.y + (k.wet ? Math.sin(clock * 1.7 + k.i) * 0.15 : 0.35 + Math.sin(clock * 2 + k.i) * 0.2);
      g.rotation.y = clock * 0.9 + k.i;
      if (k.wet) g.rotation.z = 0.3 + Math.sin(clock * 1.3 + k.i) * 0.2;
      if (pd < 34 && Math.random() < dt * 1.6) Pl.puff({ x: g.position.x + Math.random() * 2 - 1, y: g.position.y + Math.random() * 2, z: g.position.z, vy: 1.4, s: 0.9, s2: 0.2, life: 0.8, c: [1, 0.9, 0.7], add: true, kind: 1 });
      if (pd < 2.8 && P.y < g.position.y + 4 && !Pl.mode()) pick(k);
    }
    for (i = 0; i < chests.length; i++) {
      var c = chests[i];
      if (!c.on) continue;
      c.t -= dt;
      c.a = Math.min(1, c.a + dt * 1.6);
      if (!c.open) c.g.position.y = c.y - 2.4 * Math.pow(1 - Math.min(1, c.a * 1.6), 2);
      c.lid.rotation.x = -1.7 * S(0.3, 1, c.a);
      if (!c.open && c.t < 190) c.g.visible = false;
      if (c.t <= 0) {
        c.on = false;
        c.lid.rotation.x = 0;
        if (c.xm) c.xm.visible = true;
      }
    }
    tickGulls(dt, clock, P);
    tickFog(dt, clock);
    tickMarks(dt);
    tickBar();
    acc -= dt;
    if (acc < 0) {
      acc = 0.5;
      if (marks.length && !(king && king.mad)) noMarks();
      z.spots.forEach(function (s) {
        if (reached[s.id] || s.id === "gate" || Math.hypot(P.x - s.x, P.z - s.z) > s.r) return;
        reached[s.id] = 1;
        story("reach", s.id);
      });
    }
  }
  function enter() {
    reached = {};
    if (!skyWas) {
      setLit(false);
      clear = 0;
    }
    story("enter", "kueste");
  }
  Ku.state = function () {
    return { lit: lit, clear: clear, king: king, got: got, gulls: gulls, marks: marks };
  };

  Zs.def({
    id: "kueste",
    name: "Nebelküste",
    icon: "🏖️",
    text: "Strand, Leuchtturm und Königskrabbe",
    ox: OX,
    oz: OZ,
    R: 236,
    M: 130,
    lv: 6,
    height: height,
    paint: paint,
    spawn: [0, -32, 0],
    fog: [0x8fd4f0, 0.0015, 0.6],
    water: { y: WY, deep: 0x0a7fae, shallow: 0x35d8d0 },
    npcs: NPCS,
    build: build,
    tick: tick,
    enter: enter,
    // Admin-Menü: [Befehl, Text]
    admin: [["hafen", "⚓ Hafen"], ["wrack", "🏴‍☠️ Wrack"], ["leuchtturm", "🗼 Leuchtturm"], ["turmoben", "🔝 Turm oben"], ["bucht", "🦀 Bucht"], ["insel", "🏝️ Insel"], ["feuer", "🔥 Leuchtfeuer an/aus"], ["boss", "👑 Königskrabbe neu"], ["sachen", "🐚 Alles wieder da"]],
    adminRun: function (a) {
      if (Zs.cur !== Z || !Z) {
        var was = Zs.free;
        Zs.free = true;
        IM.UI.closePanel();
        var ok = Zs.enter("kueste", a);
        Zs.free = was;
        return ok ? [true, "🏖️ Auf zur Nebelküste!"] : [false, "Geht gerade nicht"];
      }
      if (a === "feuer") {
        if (lit) setLit(false);
        else ignite();
        return [true, lit ? "🔥 Leuchtfeuer an" : "🌫️ Leuchtfeuer aus"];
      }
      if (a === "boss") {
        king.hp = king.max;
        king.mad = false;
        king.b = null;
        king.st = "idle";
        king.t = 1;
        king.x = king.hx;
        king.z = king.hz;
        noMarks();
        return [true, "👑 Die Königskrabbe wartet in der Bucht"];
      }
      if (a === "sachen") {
        picks.forEach(function (p) {
          p.t = Math.min(p.t, 0.01);
        });
        chests.forEach(function (c) {
          c.t = Math.min(c.t, 0.01);
        });
        return [true, "🐚 Muscheln, Flaschen und Schätze sind wieder da"];
      }
      IM.UI.closePanel();
      var P = X.player;
      var s = Z.spots.filter(function (q) {
        return q.id === a;
      })[0];
      if (a === "turmoben") P.p.set(OX + TW[0] + 3, TW[2] + TURM.top + 0.3, OZ + TW[1] + 6.5);
      else if (s) P.p.set(s.x + s.dx, Z.floor(s.x + s.dx, s.z + s.dz) + 0.3, s.z + s.dz);
      else return [false, "Unbekannt"];
      P.v.set(0, 0, 0);
      Z.lx = undefined;
      Z.near(P.p);
      return [true, "🏖️ Da bist du!"];
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
