/*
  zfrost.js - Frostgipfel: verschneiter Berg mit Serpentinen, Eishöhle,
  Schlittersee, Schmiede, Gipfelglocke, Rodelbahn und dem Eisriesen.
  Alles geht auch ohne Mission. Modelle: tools/blender_frost.py
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Zones || !IM.Brawl) return;
  var G = IM.Game;
  var Zs = IM.Zones;
  var Br = IM.Brawl;
  var Mdl = IM.Models;
  var Pl = IM.Play;
  var Fr = {};
  IM.Frost = Fr;
  var X = null;
  var T = null;
  var Z = null;
  var V = null;
  var smooth = Zs.smooth;
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function story(typ, id, n) {
    if (IM.Story && IM.Story.event) IM.Story.event(typ, { zone: "frost", id: id, n: n || 1 });
  }
  function pay(key, sec, base, xp) {
    var k = Pl.fair("frost_" + key, sec);
    if (xp) IM.Progress.addXp(k < 1 ? 1 : xp);
    return "+" + IM.Extra.pay(base * k);
  }

  // ---- Spielstand ----
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    var r = raw && raw.Frost && typeof raw.Frost === "object" ? raw.Frost : {};
    function n(v, hi) {
      return typeof v === "number" && isFinite(v) ? clamp(v, 0, hi) : 0;
    }
    d.Frost = { Best: n(r.Best, 999), Runs: Math.floor(n(r.Runs, 1e9)), Boss: Math.floor(n(r.Boss, 1e9)), Top: r.Top === true, All: Math.floor(n(r.All, 1e9)) };
  };
  Fr.data = function () {
    if (!G.data) return { Best: 0, Runs: 0, Boss: 0, Top: false, All: 0 };
    if (!G.data.Frost) G.sanitizeExtra({}, G.data);
    return G.data.Frost;
  };

  // ------------------------------------------------------------------
  // Lage der Orte (Gebietskoordinaten)
  // ------------------------------------------------------------------
  var CAMP = [0, 112];
  var FORGE = [82, 62];
  var LAKE = [-116, 84, 44];
  var CAVE = [-118, -58];
  var BOSS = [-138, -140, 27];
  var TOP = [0, -72];
  var SPA = [190, 26];
  // Wege: [x, z, Höhe]
  var WAYS = [
    [[0, 176, 9], CAMP.concat(9), [0, 66, 9.5], [-52, 45, 16], [-60, 36, 18], [48, 23, 31], [56, 13, 33], [-44, 1, 47], [-51, -9, 49], [34, -21, 62], [40, -30, 64], [-26, -40, 76], [-31, -48, 78], [10, -58, 91], [2, -68, 96]],
    [CAMP.concat(9), [40, 92, 9.2], [70, 72, 9.5]],
    [CAMP.concat(9), [-40, 100, 8.6], [-68, 92, 7.6]],
    [[-68, 80, 7.6], [-86, 32, 9], [-112, 6, 10], [-118, -36, 10]],
    [[-112, 6, 10], [-162, -10, 11], [-178, -66, 12], [-152, -112, 11.5]],
  ];
  // Flächen: x, z, Höhe, Radius, Übergang
  var FLAT = [
    [CAMP[0], CAMP[1], 9, 24, 16], [FORGE[0], FORGE[1], 9.5, 14, 16], [LAKE[0], LAKE[1], 7, 45, 14], [CAVE[0], CAVE[1], 10, 27, 14],
    [BOSS[0], BOSS[1], 11.5, 30, 14], [TOP[0], TOP[1], 96, 15, 12], [SPA[0], SPA[1], 11, 15, 14],
  ];
  // ---- Rodelbahn ----
  var RUN = [[0, -90, 95.4], [-20, -99, 89], [-50, -99, 79], [-72, -113, 71], [-50, -128, 65], [0, -127, 57], [46, -128, 50], [68, -143, 45], [46, -158, 40], [0, -158, 34], [-46, -159, 29], [-66, -174, 26], [-44, -188, 23], [10, -188, 20], [70, -176, 18], [118, -146, 16], [146, -100, 14.5], [152, -50, 13.5], [140, 0, 12.8], [146, 40, 12.2], [140, 84, 11.6], [112, 118, 11], [76, 132, 10.4], [46, 130, 10]];
  var STEP = 2.5;
  var TR = null;
  var JUMPS = [0.36, 0.69];
  function track() {
    if (TR) return TR;
    var P = [];
    var i, k;
    for (i = 0; i < RUN.length - 1; i++) {
      var a = RUN[Math.max(0, i - 1)];
      var b = RUN[i];
      var c = RUN[i + 1];
      var d = RUN[Math.min(RUN.length - 1, i + 2)];
      for (k = 0; k < 20; k++) {
        var t = k / 20;
        P.push([0, 1, 2].map(function (q) {
          return 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
        }));
      }
    }
    P.push(RUN[RUN.length - 1]);
    // gleichmäßig nach Länge
    var R = [P[0]];
    var left = STEP;
    for (i = 1; i < P.length; i++) {
      var A = P[i - 1];
      var L = Math.hypot(P[i][0] - A[0], P[i][1] - A[1]);
      var at = 0;
      while (L - at >= left) {
        at += left;
        left = STEP;
        k = at / L;
        R.push([A[0] + (P[i][0] - A[0]) * k, A[1] + (P[i][1] - A[1]) * k, A[2] + (P[i][2] - A[2]) * k]);
      }
      left -= L - at;
    }
    var n = R.length;
    TR = { n: n, len: (n - 1) * STEP, x: [], y: [], z: [], base: [], yaw: [], cur: [], bank: [] };
    R.forEach(function (p, j) {
      TR.x.push(p[0]);
      TR.z.push(p[1]);
      TR.base.push(p[2]);
      var q = R[Math.min(n - 1, j + 1)];
      var o = R[Math.max(0, j - 1)];
      TR.yaw.push(Math.atan2(q[0] - o[0], q[1] - o[1]));
      // Schanzen
      var h = 0;
      JUMPS.forEach(function (J) {
        var f = (j - J * n) * STEP;
        if (f > -16 && f <= 0) h = Math.max(h, 2.6 * smooth(-16, 0, f));
      });
      TR.y.push(p[2] + h);
    });
    for (i = 0; i < n; i++) {
      var y0 = TR.yaw[Math.max(0, i - 2)];
      var y1 = TR.yaw[Math.min(n - 1, i + 2)];
      TR.cur.push(Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)) / (4 * STEP));
    }
    for (i = 0; i < n; i++) {
      var s = 0;
      for (k = -4; k <= 4; k++) s += TR.cur[clamp(i + k, 0, n - 1)];
      TR.bank.push(clamp((s / 9) * 9, -0.62, 0.62));
    }
    return TR;
  }
  /** Stelle auf der Bahn: o seitlich, h über der Rinne */
  function onTrack(s, o, h, out) {
    var R = track();
    var f = clamp(s / STEP, 0, R.n - 1.001);
    var i = Math.floor(f);
    f -= i;
    function m(a) {
      return a[i] + (a[i + 1] - a[i]) * f;
    }
    var dy = R.yaw[i + 1] - R.yaw[i];
    var yaw = R.yaw[i] + Math.atan2(Math.sin(dy), Math.cos(dy)) * f;
    var b = m(R.bank);
    var up = 0.045 * o * o + (h || 0);
    // rechts = (cos yaw, -sin yaw), Kurve nach links hebt die rechte Seite
    var r = o * Math.cos(b) - up * Math.sin(b);
    out.x = m(R.x) - Math.cos(yaw) * r;
    out.z = m(R.z) + Math.sin(yaw) * r;
    out.y = m(R.y) + o * Math.sin(b) + up * Math.cos(b) + Math.abs(Math.sin(b)) * 1.2;
    out.yaw = yaw;
    out.bank = b;
    out.cur = m(R.cur);
    out.slope = (R.y[i] - R.y[Math.min(R.n - 1, i + 1)]) / STEP;
    return out;
  }

  // ------------------------------------------------------------------
  // Gelände
  // ------------------------------------------------------------------
  var hit = { d: 0, y: 0 };
  function near(pts, x, z) {
    var bd = 1e9;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i];
      var b = pts[i + 1];
      var dx = b[0] - a[0];
      var dz = b[1] - a[1];
      var t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = x - a[0] - dx * t;
      var ez = z - a[1] - dz * t;
      var d = ex * ex + ez * ez;
      if (d < bd) {
        bd = d;
        hit.y = a[2] + (b[2] - a[2]) * t;
      }
    }
    hit.d = Math.sqrt(bd);
    return hit;
  }
  function wayDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < WAYS.length; i++) b = Math.min(b, near(WAYS[i], x, z).d);
    return b;
  }
  var coarse = null;
  function runPts() {
    if (!coarse) {
      var R = track();
      coarse = [];
      for (var i = 0; i < R.n; i += 3) coarse.push([R.x[i], R.z[i], R.base[i]]);
      coarse.push([R.x[R.n - 1], R.z[R.n - 1], R.base[R.n - 1]]);
    }
    return coarse;
  }
  function height(x, z) {
    var r = Math.hypot(x, z);
    var n = Zs.fbm(x * 0.045 + 3, z * 0.045 - 8, 3) - 0.5;
    var h = Math.max(7.6, 10 + (Zs.fbm(x * 0.014 + 21, z * 0.014 + 4, 3) - 0.5) * 17 + n * 3);
    var dz = z - TOP[1];
    var S = 1.02 - Math.hypot(x * 0.75, dz > 0 ? dz * 0.815 : dz) / 100;
    var s = S < -0.1 ? 0 : S < 0.1 ? ((S + 0.1) * (S + 0.1)) / 0.4 : S;
    h += 88 * s + n * 15 * smooth(0.05, 0.3, s);
    if (r > 224) {
      var k = smooth(224, 262, r + n * 26);
      var k2 = smooth(282, 335, r + (Zs.fbm(x * 0.02 + 9, z * 0.02, 2) - 0.5) * 50);
      h += k * (30 + 34 * Zs.fbm(x * 0.013, z * 0.013, 3)) + k2 * 44 + n * 16 * k;
    }
    var i, w;
    for (i = 0; i < FLAT.length; i++) {
      var f = FLAT[i];
      var d = Math.hypot(x - f[0], z - f[1]);
      if (d < f[3] + f[4]) h = f[2] + (h - f[2]) * smooth(f[3], f[3] + f[4], d);
    }
    for (i = 0; i < WAYS.length; i++) {
      w = near(WAYS[i], x, z);
      if (w.d < 15) h = w.y + (h - w.y) * smooth(4.5, 15, w.d);
    }
    w = near(runPts(), x, z);
    if (w.d < 24) h = w.y - 1 + (h - w.y + 1) * smooth(9, 24, w.d);
    var ds = Math.hypot(x - SPA[0], z - SPA[1]);
    if (ds < 9) h -= 2.4 * smooth(9, 5, ds);
    return h;
  }
  var GRAS = Zs.lin(0x6ab84a);
  function paint(x, z, h, ny) {
    var n = Zs.fbm(x * 0.05 + 9, z * 0.05, 3);
    var n2 = Zs.fbm(x * 0.14, z * 0.14 + 5, 2);
    var way = wayDist(x, z) + (n2 - 0.5) * 2.4;
    var trail = 1 - smooth(2.6, 6, way);
    trail = Math.max(trail, 0.7 * (1 - smooth(9, 17, Math.hypot(x - CAMP[0], z - CAMP[1]) + (n2 - 0.5) * 9)));
    var steep = smooth(0.82, 0.68, ny + (n - 0.5) * 0.2);
    var spa = 1 - smooth(12, 19, Math.hypot(x - SPA[0], z - SPA[1]) + (n2 - 0.5) * 7);
    // Schnee in hellem Blau-Weiß, Mulden bläulicher; Fels in Blau-Violett
    var k = 0.8 + n * 0.3 + (ny - 0.9) * 0.8;
    var c = [0.4 * k, 0.51 * k, 0.69 * (0.4 + 0.6 * k)];
    var f = [0.2 + n2 * 0.1, 0.27 + n2 * 0.12, 0.46 + n2 * 0.1];
    for (var i = 0; i < 3; i++) {
      c[i] += (f[i] - c[i]) * steep;
      c[i] += ([0.3, 0.33, 0.42][i] - c[i]) * trail * 0.5;
      if (spa > 0.02) c[i] += (GRAS[i] * (0.8 + n2 * 0.45) - c[i]) * spa;
    }
    return { c: c, w: [trail * 0.42 * (1 - steep), steep * 0.3, 0, 0.36 * (1 - steep) * (1 - spa) * (1 - trail)], g: spa > 0.6 ? 1 : 0, t: [0.36, 0.7, 0.24] };
  }
  Zs.def({
    id: "frost",
    name: "Frostgipfel",
    icon: "🏔️",
    text: "Hoch zum Gipfel – und mit dem Schlitten zurück!",
    ox: 3000,
    oz: -3000,
    R: 240,
    M: 130,
    lv: 5,
    height: height,
    paint: paint,
    spawn: [0, 160, Math.PI],
    fog: [0xbfe0ff, 0.0011, 0.35],
    build: build,
    tick: tick,
    enter: function () {
      story("enter", "frost");
      onIce.x = onIce.z = 0;
    },
  });

  // ------------------------------------------------------------------
  // Bausteine
  // ------------------------------------------------------------------
  /** Kopie eines Baum-Materials, das immer verschneit ist */
  var snowMats = {};
  function snowMat(m) {
    if (snowMats[m.uuid]) return snowMats[m.uuid];
    var c = m.clone();
    c.onBeforeCompile = function (sh, r) {
      m.onBeforeCompile(sh, r);
      sh.uniforms.uSnow = { value: 0.95 };
      sh.vertexShader = sh.vertexShader.replace("vSnowK = uSnow * smoothstep(0.1, 0.7, normal.y);", "vSnowK = uSnow * smoothstep(0.1, 0.7, normal.y) * (0.3 + 0.75*fract(sin(dot(floor(position*0.9), vec3(12.9,78.2,37.7)))*437.5));");
    };
    var key = m.customProgramCacheKey();
    c.customProgramCacheKey = function () {
      return key + "frost";
    };
    snowMats[m.uuid] = c;
    return c;
  }
  function snowKind(k) {
    var o = {};
    Object.keys(k).forEach(function (q) {
      o[q] = k[q];
    });
    ["near", "far"].forEach(function (q) {
      if (o[q]) o[q] = o[q].map(function (p) {
        return [p[0], snowMat(p[1])];
      });
    });
    return o;
  }
  function box(z, x, zz, r, h) {
    var y = z.h(x, zz);
    z.solid(x - r, y - 2, zz - r, x + r, y + h, zz + r, { noRay: true });
  }
  function live(z, name, x, zz, ry, s) {
    var g = z.model(name, x, zz, ry, s);
    g.userData.live = true;
    return g;
  }
  function label(z, x, zz, h, a, b, dist) {
    return X.addLabel("wl-base", "<b>" + a + "</b><span>" + b + "</span>", x + z.ox, z.h(x, zz) + h, zz + z.oz, dist || 120);
  }
  /** Knopf an einem festen Ort; when() = false versteckt ihn */
  function button(z, id, x, zz, r, action, object, run, when, hold, up) {
    var wx = x + z.ox;
    var wz = zz + z.oz;
    var y = z.h(x, zz);
    z.prompts.push(function (P) {
      var d = Math.hypot(P.x - wx, P.z - wz);
      if (d > r || Math.abs(P.y - y) > 8 || (when && !when())) return null;
      return { id: "fr_" + id, action: typeof action === "function" ? action() : action, object: object, hold: hold || 0, x: wx, y: y + (up || 5), z: wz, d: d, run: run };
    });
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var npcs = [];
  var fires = [];
  var gems = [];
  var cave = null;
  function build(z) {
    Z = z;
    X = Pl.X;
    T = X.THREE;
    V = IM.Vfx;
    var K = Zs.kit();
    var r = Zs.rng(4711);
    if (!K.snowpine) {
      K.snowpine = snowKind(K.pine);
      // dunkler Kern im Baum: der Stamm scheint nicht mehr durch
      var core = new T.CylinderGeometry(0.12, 2.5, 11, 9, 5);
      core.translate(0, 8.1, 0);
      var cp = core.attributes.position;
      for (var ci = 0; ci < cp.count; ci++) {
        var ck = 0.8 + 0.35 * Zs.fbm(cp.getX(ci) * 2 + 5, cp.getZ(ci) * 2 + cp.getY(ci), 2);
        cp.setX(ci, cp.getX(ci) * ck);
        cp.setZ(ci, cp.getZ(ci) * ck);
      }
      core.computeVertexNormals();
      var cm = new T.MeshLambertMaterial({ color: 0x4d7f86 });
      if (IM.Trees && IM.Trees.on) ["near", "far"].forEach(function (q) {
        K.snowpine[q].push([core, cm]);
      });
      K.snowbush = snowKind(K.bush);
      K.rockSnow = { near: K.asset("fRock"), dist: 260, solid: [1.1, 1.5], sink: 0.15, tall: 4 };
    }
    // Orte
    function spot(id, p, name, icon, rr, dx, dz) {
      var s = z.spot(id, p[0], p[1], name, icon);
      s.r = rr;
      s.dx = dx;
      s.dz = dz;
      return s;
    }
    spot("lager", CAMP, "Bergsteiger-Lager", "⛺", 26, 0, 14);
    spot("schmiede", FORGE, "Schmiede", "⚒️", 16, -14, 9);
    spot("eishoehle", CAVE, "Eishöhle", "💎", 34, 0, 42);
    spot("gipfel", TOP, "Gipfel", "🏔️", 17, 0, 8);
    spot("see", LAKE, "Schlittersee", "🐧", 48, 34, 20);
    spot("riese", BOSS, "Eisriese", "🥶", 34, -10, 36);
    spot("quelle", SPA, "Heiße Quelle", "♨️", 18, -13, 0);
    spot("rodeln", [6, -86], "Rodelbahn", "🛷", 8, 0, 5);

    // Lager
    [[-13, -6, 0.9], [13, -8, -0.9], [-15, 9, 1.5]].forEach(function (t) {
      z.model("fTent", CAMP[0] + t[0], CAMP[1] + t[1], t[2], 1.05, 0.05);
      box(z, CAMP[0] + t[0], CAMP[1] + t[1], 3.6, 4.5);
    });
    Zs.fire(z, CAMP[0], CAMP[1] - 4, 1.1);
    z.model("log", CAMP[0] - 5.5, CAMP[1] - 3, 0.3, 0.9, 0.1);
    z.model("log", CAMP[0] + 5, CAMP[1] - 1, -0.6, 0.9, 0.1);
    [[0, 90, 0], [0, 134, 0], [-34, 104, 1.2], [-60, 41, 0.2], [55, 18, 0.2], [-50, -4, 0.2], [40, -25, 0.2]].forEach(function (f) {
      z.model("fFlags", f[0], f[1], f[2], 1);
    });
    label(z, CAMP[0], CAMP[1], 11, "⛺ Bergsteiger-Lager", "Weg hoch zum Gipfel ⬆️", 150);
    z.homeGate(24, 158, -2.4);

    // Schmiede
    var fry = Math.atan2(CAMP[0] - FORGE[0], CAMP[1] - FORGE[1]);
    z.model("fForge", FORGE[0], FORGE[1], fry, 1.15);
    var fs = Math.sin(fry);
    var fc = Math.cos(fry);
    function fpt(a, b) {
      return [FORGE[0] + fc * a + fs * b, FORGE[1] - fs * a + fc * b];
    }
    [[-5, -4.6], [0, -4.6], [5, -4.6], [-3, -2.2], [-6.2, -1.5], [6.2, -2.5]].forEach(function (p) {
      var q = fpt(p[0], p[1]);
      box(z, q[0], q[1], 1.6, 8);
    });
    var av = fpt(2.4, 3.2);
    z.model("fAnvil", av[0], av[1], fry + 0.3, 1.05);
    box(z, av[0], av[1], 0.8, 2.8);
    label(z, FORGE[0], FORGE[1], 14, "⚒️ Schmiede", "Knut macht alles heiß", 110);
    button(z, "anvil", av[0], av[1], 6, "Hämmern", "🔨 Amboss", function () {
      var p = [av[0] + z.ox, z.h(av[0], av[1]) + 3, av[1] + z.oz];
      sfx("block", 0.7);
      Pl.sparkle(22, p[0], p[1], p[2], [1, 0.7, 0.25], 15, 1);
      X.cam.shake = 0.25;
      if (V) V.flare(p[0], p[1], p[2], 7, { color: 0xffc070, life: 0.15 });
      Br.pop(p[0], p[1] + 2, p[2], pay("anvil", 40, 3, 2), "gold");
      story("use", "amboss");
    });

    buildLake(z, r);
    buildCave(z, r, K);
    buildTop(z);
    buildRun(z);
    buildSpa(z, r);
    buildSky(z, r);

    // Feuerstellen: vier Schalen, alle an = Belohnung
    [[10, 124], [-66, 40], [-57, -6], [13, -77]].forEach(function (p, i) {
      z.model("fBowl", p[0], p[1], i, 1);
      box(z, p[0], p[1], 1.3, 2.6);
      var y = z.h(p[0], p[1]);
      var fl = Zs.flame(z.group, p[0] + z.ox, y + 2.3, p[1] + z.oz, 1.25);
      fl.visible = false;
      var f = { on: false, fl: fl, x: p[0] + z.ox, y: y, z: p[1] + z.oz };
      fires.push(f);
      button(z, "fire" + i, p[0], p[1], 6, "Anzünden", "🔥 Feuerschale", function () {
        light(f);
      }, function () {
        return !f.on;
      }, 0.5);
    });

    // Eiskristalle
    [[22, 82], [-92, 58], [-140, 104], [-126, -72], [-104, -48], [60, 26], [-52, -8], [44, -28], [-150, -30], [100, 40], [176, 40], [-12, -62]].forEach(function (p, i) {
      var g = live(z, "fStar", p[0], p[1], i, 1.15);
      gems.push({ g: g, x: p[0] + z.ox, y: z.h(p[0], p[1]) + 1.2, z: p[1] + z.oz, t: 0, i: i });
    });

    // Menschen
    addNpc(z, { id: "bergfuehrer", name: "Senta", icon: "🧗", x: 5, z: 100, ry: 0.2, look: Mdl.lookFor(5177, "Rare", { name: "Senta" }), say: ["Oben wartet die schnellste Rodelbahn der Welt!", "Zünde alle vier Feuerschalen an!", "Läute oben mal die Glocke …"] });
    var kp = fpt(-1, 4.6);
    addNpc(z, { id: "schmied", name: "Knut", icon: "⚒️", x: kp[0], z: kp[1], ry: fry, look: Mdl.lookFor(8123, "Epic", { name: "Knut" }), say: ["Hau ruhig mal auf den Amboss!", "Der Eisriese hebt die Fäuste? Dann lauf weg!", "In der Eishöhle glitzert es wie verrückt."] });

    // Überraschungen
    var sm = live(z, "fSnowman", 34, 118, -1.2, 1.1);
    box(z, 34, 118, 1.2, 4);
    Fr.snowman = { g: sm, hop: 0, x: 34 + z.ox, z: 118 + z.oz, y: z.h(34, 118) };
    var jokes = ["Brr … endlich mal wer!", "Ich hab eine Karotte im Gesicht.", "Nicht so heiß umarmen!", "Was macht ein Schneemann im Sommer? Pfütze!"];
    button(z, "snowman", 34, 118, 6, "Umarmen", "⛄ Schneemann", function () {
      Fr.snowman.hop = 1;
      sfx("boing", 0.5);
      IM.UI.toast("⛄ „" + jokes[Math.floor(Math.random() * jokes.length)] + "“ " + pay("snowman", 300, 8, 3), "gold");
      Pl.sparkle(16, Fr.snowman.x, Fr.snowman.y + 4, Fr.snowman.z, [1, 1, 1], 10, 1);
    }, null, 0, 7);
    chest(z, "c1", "chestGold", -24, -204, 0.4, 25);
    chest(z, "c2", "chestDiamond", CAVE[0], CAVE[1] - 20, 0, 40);
    chest(z, "c3", "chestWood", 60, 176, 2.6, 12);

    // Bewuchs
    var ok = function (x, y, m) {
      if (Math.hypot(x, y) > 300 || wayDist(x, y) < 5 + m || near(runPts(), x, y).d < 11 + m || !z.free(x, y, m)) return false;
      return z.h(x, y) < 78;
    };
    K.sow(z, r, ok, [
      ["snowpine", 220, 0.75, 1.5, 2.5],
      ["snowpine", 60, 1.3, 1.9, 4],
      ["snowbush", 36, 0.7, 1.3, 1],
      ["rockSnow", 120, 0.6, 2.6, 0],
      ["iceSpike", 26, 0.5, 1.1, 1],
    ], 300);

    spawnMobs(z);
  }
  function addNpc(z, o) {
    var g = Mdl.human(o.look, {});
    var y = z.h(o.x, o.z);
    g.position.set(o.x + z.ox, y, o.z + z.oz);
    g.rotation.y = o.ry;
    // Gelenke bewegen sich: alle Teile live lassen
    g.traverse(function (q) {
      q.userData.live = true;
      if (q.isMesh) q.castShadow = X.Q >= 1;
    });
    z.group.add(g);
    box(z, o.x, o.z, 0.7, 5);
    X.addLabel("wl-base", "<b>" + o.icon + " " + o.name + "</b>", g.position.x, y + 7.4, g.position.z, 60);
    var n = { o: o, g: g, k: 0, lab: null, t: 0 };
    npcs.push(n);
    button(z, "npc_" + o.id, o.x, o.z, 7, "Reden", o.icon + " " + o.name, function () {
      if (Mdl.talk) Mdl.talk(g, 2.5);
      n.t = 3;
      if (IM.Story && IM.Story.talk) return IM.Story.talk(o.id);
      IM.UI.toast(o.icon + " " + o.name + ": „" + o.say[n.k++ % o.say.length] + "“", "info");
    }, null, 0, 6);
  }
  function chest(z, id, name, x, zz, ry, sec) {
    var g = live(z, name, x, zz, ry, 1);
    var c = { t: 0 };
    button(z, id, x, zz, 6, "Öffnen", "🎁 Versteckte Truhe", function () {
      c.t = 1;
      g.visible = false;
      root.setTimeout(function () {
        g.visible = true;
        c.t = 0;
      }, 240000);
      var p = g.position;
      Pl.sparkle(30, p.x, p.y + 2, p.z, [1, 0.85, 0.3], 14, 1.2);
      sfx("coins", 0.8);
      var it = "";
      if (IM.Items && Pl.fair("frost_i" + id, 600) >= 1) {
        var i = IM.Items.roll(false);
        IM.Items.add(i, 1);
        it = " und " + IM.Items.def(i).Icon + " " + IM.Items.def(i).Name;
      }
      IM.UI.toast("🎁 Gefunden! " + pay(id, 600, sec, 6) + it, "gold");
      story("collect", "truhe");
    }, function () {
      return !c.t;
    }, 0.4);
  }
  function light(f) {
    f.on = true;
    f.fl.visible = true;
    sfx("bigwhoosh", 0.4);
    Pl.sparkle(24, f.x, f.y + 3.4, f.z, [1, 0.6, 0.2], 12, 1.1);
    var n = fires.filter(function (q) {
      return q.on;
    }).length;
    story("use", "feuerstelle");
    if (n < 4) IM.UI.toast("🔥 " + n + " von 4 Feuern brennen! " + pay("fire", 30, 5, 3), "gold");
    else {
      IM.UI.toast("🔥 Alle Feuer brennen! Der Berg leuchtet. " + pay("fires", 600, 45, 15), "gold");
      IM.UI.confetti(70);
      Fr.data().All++;
      skyShow();
    }
  }

  // ------------------------------------------------------------------
  // Schlittersee mit Pinguinen
  // ------------------------------------------------------------------
  var onIce = { x: 0, z: 0 };
  var pengs = [];
  var GOAL = [LAKE[0] - 20, LAKE[1] + 16, 7];
  function iceDisc(z, x, zz, y, r, key) {
    var m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.1 });
    if (X.Q <= 0) m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uR = { value: r };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vIc;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvIc = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vIc; uniform float uR;\nvec2 ih(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5); }\nfloat iv(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); float a=9.0; float b=9.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 d=g+ih(i+g)-f; float l=dot(d,d); if(l<a){b=a;a=l;} else if(l<b) b=l; } return sqrt(b)-sqrt(a); }")
        .replace("#include <color_fragment>", "float rr=length(vIc)/uR; float c1=iv(vIc*0.085+3.0); float c2="+(X.Q>2?"iv(vIc*0.31)":"1.0")+"; vec3 ic=mix(vec3(0.10,0.42,0.68),vec3(0.36,0.74,0.90),smoothstep(0.05,0.6,c1)*0.55+rr*rr*0.4); ic=mix(ic,vec3(0.86,0.97,1.0),(1.0-smoothstep(0.0,0.035,c1))*0.75+(1.0-smoothstep(0.0,0.05,c2))*0.16); ic=mix(ic,vec3(0.84,0.92,1.0),smoothstep(0.86,1.0,rr+0.05*sin(vIc.x*0.6)*sin(vIc.y*0.5))); diffuseColor.rgb=ic;");
    };
    m.customProgramCacheKey = function () {
      return "frostIce" + X.Q;
    };
    var g = new T.CircleGeometry(r, 56);
    g.rotateX(-Math.PI / 2);
    var d = new T.Mesh(g, m);
    d.position.set(x + z.ox, y, zz + z.oz);
    d.receiveShadow = X.Q >= 1;
    z.group.add(d);
    void key;
    return d;
  }
  function flatRing(z, x, zz, y, a, b, col) {
    var g = new T.RingGeometry(a, b, 36);
    g.rotateX(-Math.PI / 2);
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.position.set(x + z.ox, y, zz + z.oz);
    z.group.add(m);
    return m;
  }
  function buildLake(z, r) {
    iceDisc(z, LAKE[0], LAKE[1], 7.06, LAKE[2]);
    label(z, LAKE[0], LAKE[1], 12, "🐧 Schlittersee", "Schubs einen Pinguin ins Ziel!", 90);
    flatRing(z, GOAL[0], GOAL[1], 7.1, 0, 2.2, 0xe8323f);
    flatRing(z, GOAL[0], GOAL[1], 7.1, 4.6, GOAL[2], 0x2f7ae0);
    for (var i = 0; i < 6; i++) {
      var a = i * 1.05;
      var g = live(z, "fPenguin", LAKE[0] + Math.sin(a) * r(8, 28), LAKE[1] + Math.cos(a) * r(8, 28), a * 2, i === 5 ? 1.5 : r(0.85, 1.05));
      g.rotation.order = "YXZ";
      pengs.push({ g: g, x: g.position.x - z.ox, z: g.position.z - z.oz, vx: 0, vz: 0, a: a * 2, t: r(1, 4), sl: 0, k: 0 });
    }
  }
  function tickLake(z, dt, clock, P, pv) {
    var lx = P.x - z.ox - LAKE[0];
    var lz = P.z - z.oz - LAKE[1];
    var ice = Math.hypot(lx, lz) < LAKE[2] - 1 && P.y < 8.6 && !Pl.mode();
    if (ice) {
      // rutschen: der eigene Schwung bleibt lange erhalten
      var k = Math.min(1, dt * 1.15);
      onIce.x += (pv.x * 1.45 - onIce.x) * k;
      onIce.z += (pv.z * 1.45 - onIce.z) * k;
      var nx = P.x + (onIce.x - pv.x) * dt;
      var nz = P.z + (onIce.z - pv.z) * dt;
      if (!X.blocked(nx, P.y + 1.5, nz)) {
        P.x = nx;
        P.z = nz;
      }
      var sp = Math.hypot(onIce.x, onIce.z);
      if (sp > 12 && Math.random() < dt * 24) Pl.puff({ x: P.x, y: P.y + 0.2, z: P.z, vx: -onIce.x * 0.15, vy: 2, vz: -onIce.z * 0.15, s: 0.4, s2: 1.1, life: 0.5, c: [0.92, 0.97, 1], a: 0.6, drag: 2 });
    } else {
      onIce.x = pv.x;
      onIce.z = pv.z;
    }
    if (Math.hypot(lx, lz) > 130) return;
    pengs.forEach(function (p, i) {
      var dx = p.x + z.ox - P.x;
      var dz = p.z + z.oz - P.z;
      var d = Math.hypot(dx, dz) || 1;
      var v = Math.hypot(p.vx, p.vz);
      var s0 = p.g.scale.x;
      if (d < 2.2 + s0 * 0.7 && P.y < 10 && p.k <= 0) {
        var push = Math.max(13, Math.hypot(onIce.x, onIce.z) * 1.35);
        p.vx = (dx / d) * push;
        p.vz = (dz / d) * push;
        p.k = 0.4;
        p.hit = true;
        sfx("boing", 0.45);
        Pl.sparkle(8, p.x + z.ox, 9, p.z + z.oz, [0.8, 0.95, 1], 8, 0.7);
      }
      p.k -= dt;
      if (v > 1.2) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        var f = Math.exp(-dt * 0.55);
        p.vx *= f;
        p.vz *= f;
        p.a = Math.atan2(p.vx, p.vz);
        var ex = p.x - LAKE[0];
        var ez = p.z - LAKE[1];
        var e = Math.hypot(ex, ez);
        if (e > LAKE[2] - 2) {
          // Bande
          var dot = (p.vx * ex + p.vz * ez) / e;
          if (dot > 0) {
            p.vx -= (1.7 * dot * ex) / e;
            p.vz -= (1.7 * dot * ez) / e;
          }
          p.x = LAKE[0] + (ex / e) * (LAKE[2] - 2);
          p.z = LAKE[1] + (ez / e) * (LAKE[2] - 2);
        }
      } else {
        if (p.hit) {
          p.hit = false;
          if (Math.hypot(p.x - GOAL[0], p.z - GOAL[1]) < GOAL[2]) {
            IM.UI.toast("🐧 Volltreffer! Der Pinguin jubelt. " + pay("curl", 60, 15, 6), "gold");
            sfx("coins", 0.7);
            Pl.sparkle(26, p.x + z.ox, 10, p.z + z.oz, [1, 0.85, 0.3], 14, 1.2);
            story("use", "pinguin");
          }
        }
        p.vx = p.vz = 0;
        p.t -= dt;
        if (p.t < 0) {
          p.t = 2 + Math.random() * 4;
          p.go = Math.random() < 0.6;
          p.b = Math.atan2(LAKE[0] - p.x, LAKE[1] - p.z) + (Math.random() - 0.5) * 2.4;
        }
        if (d < 14 && !p.go) p.b = Math.atan2(-dx, -dz);
        if (p.b !== undefined) p.a += Math.atan2(Math.sin(p.b - p.a), Math.cos(p.b - p.a)) * Math.min(1, dt * 4);
        if (p.go) {
          p.x += Math.sin(p.a) * 2.2 * dt;
          p.z += Math.cos(p.a) * 2.2 * dt;
        }
      }
      p.sl += ((v > 3 ? 1 : 0) - p.sl) * Math.min(1, dt * 9);
      p.g.position.set(p.x + z.ox, 7.08 + p.sl * 0.75 * s0, p.z + z.oz);
      p.g.rotation.set(p.sl * 1.45, p.a, p.go && v < 1 ? Math.sin(clock * 9 + i) * 0.16 : 0);
    });
  }

  // ------------------------------------------------------------------
  // Eishöhle
  // ------------------------------------------------------------------
  function buildCave(z, r, K) {
    var cx = CAVE[0] + z.ox;
    var cz = CAVE[1] + z.oz;
    var As = IM.Assets;
    var low = X.Q <= 0;
    var mi = low ? new T.MeshLambertMaterial({ vertexColors: true, side: T.BackSide }) : new T.MeshStandardMaterial({ vertexColors: true, side: T.BackSide, roughness: 0.35 });
    mi.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * 0.42;");
    };
    mi.customProgramCacheKey = function () {
      return "frostCave";
    };
    cave = { x: cx, z: cz, o: new T.Group(), inside: false };
    cave.o.userData.live = true;
    var gi = As.geo(T, "fCaveIn", "gloss");
    if (!gi) return;
    var a = new T.Mesh(gi, mi);
    a.castShadow = X.Q >= 1;
    a.position.set(cx, 10, cz);
    z.group.add(a);
    var o = Pl.model("fCaveOut");
    cave.o.add(o);
    cave.o.position.set(cx, 9.6, cz);
    z.group.add(cave.o);
    z.model("fArch", CAVE[0], CAVE[1] + 30, 0, 1.0, 0.4);
    [-1, 1].forEach(function (s) {
      box(z, CAVE[0] + s * 9, CAVE[1] + 30, 2, 14);
    });
    for (var i = 0; i < 26; i++) {
      var w = (i / 26) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) * 28.5 < 9) continue;
      var bx = CAVE[0] + Math.sin(w) * 29.5;
      var bz = CAVE[1] + Math.cos(w) * 29.5;
      z.solid(bx - 3.6, 0, bz - 3.6, bx + 3.6, 34, bz + 3.6, { noRay: true });
    }
    iceDisc(z, CAVE[0], CAVE[1], 10.05, 26);
    // leuchtende Kristalle mit Lichtfleck
    var cols = [0x4ad8ff, 0xb07aff, 0xff7ad0, 0x5affc8, 0x6a9aff];
    var list = [];
    var glow = [];
    for (i = 0; i < 30; i++) {
      w = r(0.42, 5.86);
      var q = i < 22 ? r(20, 25) : r(12, 19);
      var it = { x: CAVE[0] + Math.sin(w) * q, z: CAVE[1] + Math.cos(w) * q, s: i % 5 === 0 ? r(1.5, 2) : r(0.6, 1.15), ry: r(0, 6), c: cols[i % 5], y: 9.9 };
      if (Math.abs(it.x - CAVE[0]) < 5 && it.z < CAVE[1] - 12) continue;
      list.push(it);
      glow.push(it);
    }
    [[-11, 36], [12, 37], [-14, 44], [15, 46]].forEach(function (p, j) {
      list.push({ x: CAVE[0] + p[0], z: CAVE[1] + p[1], s: 1.1, ry: j, c: cols[j] });
    });
    z.scatter({ near: K.asset("fCrystal"), list: list, dist: 260, solid: [0.7, 4], shadow: false, tall: 8 });
    var ice = [];
    for (i = 0; i < 26; i++) {
      w = r(0, 6.28);
      q = r(1, 19);
      ice.push({ x: CAVE[0] + Math.sin(w) * q, z: CAVE[1] + Math.cos(w) * q, s: r(0.7, 1.5), ry: w, y: 9 + 21 * Math.sqrt(1 - (q * q) / 820) });
    }
    z.scatter({ near: K.asset("fIcicles"), list: ice, dist: 110, shadow: false, tall: 26 });
    var gm = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: X.time },
      vertexShader: "varying vec2 vU; varying vec3 vC; varying float vP; void main(){ vU=uv*2.0-1.0; vC=instanceColor; vP=instanceMatrix[3][0]; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec2 vU; varying vec3 vC; varying float vP; uniform float uTime; void main(){ float a=max(0.0,1.0-length(vU)); gl_FragColor=vec4(vC*a*a*(0.75+0.25*sin(uTime*1.7+vP)),1.0); }",
    });
    var gg = new T.PlaneGeometry(2, 2);
    gg.rotateX(-Math.PI / 2);
    var im = new T.InstancedMesh(gg, gm, glow.length);
    var m4 = new T.Matrix4();
    var c = new T.Color();
    glow.forEach(function (g, j) {
      m4.makeScale(5.5 * g.s, 1, 5.5 * g.s).setPosition(g.x + z.ox, 10.16 + j * 0.004, g.z + z.oz);
      im.setMatrixAt(j, m4);
      im.setColorAt(j, c.setHex(g.c));
    });
    im.frustumCulled = false;
    im.renderOrder = 2;
    cave.glow = im;
    z.group.add(im);
    label(z, CAVE[0], CAVE[1] + 32, 17, "💎 Eishöhle", "Hier leuchtet alles", 130);
  }

  // ------------------------------------------------------------------
  // Gipfel: Glocke, Polarlicht, Aufwind
  // ------------------------------------------------------------------
  var bell = null;
  var show = null; // Zeitraffer am Himmel { t, from }
  var hold0 = IM.Sky.hold;
  IM.Sky.hold = function () {
    var h = hold0 ? hold0() : null;
    if (h !== null && h !== undefined && h !== false) return h;
    if (!show || !Zs.cur || Zs.cur.id !== "frost") return null;
    var night = 0.8;
    var span = night - show.from;
    if (span < 0) span += 1;
    var p = show.t < 4 ? show.from + span * smooth(0, 4, show.t) : show.t < 24 ? night : night + (1 - span) * smooth(24, 29, show.t);
    return Math.max(0.0001, p % 1);
  };
  function skyShow() {
    if (!show) show = { t: 0, from: IM.Sky.time !== null ? IM.Sky.time : IM.Sky.phase() };
    else if (show.t > 4 && show.t < 24) show.t = 4;
  }
  function ringBell() {
    bell.w = 1.1;
    sfx("gong", 0.9);
    X.cam.shake = 0.3;
    if (V) V.shock(bell.x, bell.z, 26, 0xffe9a0, 1.1, bell.y + 0.4);
    IM.UI.toast("🔔 Schau nach oben: Polarlicht! " + pay("bell", 180, 12, 5), "gold");
    skyShow();
    story("use", "glocke");
  }
  function buildTop(z) {
    z.model("fBell", TOP[0] - 7, TOP[1] - 4, 0.5, 1);
    box(z, TOP[0] - 9, TOP[1] - 3, 0.7, 7);
    box(z, TOP[0] - 5, TOP[1] - 5, 0.7, 7);
    var cup = live(z, "fBellCup", TOP[0] - 7, TOP[1] - 4, 0.5, 1);
    cup.position.y += 5.2;
    bell = { g: cup, w: 0, x: TOP[0] - 7 + z.ox, y: 96, z: TOP[1] - 4 + z.oz };
    button(z, "bell", TOP[0] - 7, TOP[1] - 4, 7, "Läuten", "🔔 Gipfelglocke", ringBell);
    z.model("fFlags", TOP[0] + 1, TOP[1] + 11, 0, 1);
    z.model("fFlags", TOP[0] - 13, TOP[1] + 2, 1.45, 1);
    label(z, TOP[0], TOP[1], 13, "🏔️ Gipfel", "Rodeln, Glocke, Aussicht", 170);
    // Aufwind im Tal: nach dem ersten Aufstieg geht es schneller hoch
    var lp = [24, 132];
    var y = z.h(lp[0], lp[1]);
    var geo = new T.CylinderGeometry(3.2, 2.2, 26, 20, 1, true);
    geo.translate(0, 13, 0);
    var m = new T.Mesh(geo, new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { uTime: X.time },
      vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec2 vU; uniform float uTime; void main(){ float s=sin((vU.x*3.0+vU.y*1.6-uTime*0.7)*6.2832); float a=smoothstep(0.55,1.0,s)*0.5*(1.0-vU.y)*smoothstep(0.0,0.08,vU.y); gl_FragColor=vec4(0.75,0.95,1.0,a+0.05*(1.0-vU.y)); }",
    }));
    m.position.set(lp[0] + z.ox, y, lp[1] + z.oz);
    m.renderOrder = 3;
    z.group.add(m);
    flatRing(z, lp[0], lp[1], y + 0.15, 2.6, 3.4, 0x5ad8ff);
    label(z, lp[0], lp[1], 9, "🌬️ Aufwind", "Trägt dich zum Gipfel", 60);
    button(z, "lift", lp[0], lp[1], 6, function () {
      return Fr.data().Top || Zs.free ? "Hochfliegen" : "Erst einmal selbst hochsteigen";
    }, "🌬️ Aufwind", function () {
      if (Fr.data().Top || Zs.free) lift(z, lp);
      else IM.UI.toast("🏔️ Steig einmal selbst zum Gipfel – danach trägt dich der Wind.", "info");
    });
  }
  function lift(z, lp) {
    if (Pl.mode() || Pl.busy()) return;
    var pl = X.player;
    var t = 0;
    var a = [lp[0] + z.ox, z.h(lp[0], lp[1]), lp[1] + z.oz];
    var b = [TOP[0] + 5 + z.ox, 96.2, TOP[1] + 5 + z.oz];
    sfx("bigwhoosh", 0.7);
    Pl.setMode({
      id: "frostlift",
      pose: function () {
        return { mode: "glide", t: t };
      },
      step: function (dt) {
        t += dt / 5;
        var k = smooth(0, 1, t);
        var w = t * 9;
        var rr = 14 * Math.sin(Math.min(1, t) * Math.PI);
        pl.p.set(a[0] + (b[0] - a[0]) * k + Math.sin(w) * rr, a[1] + (b[1] - a[1]) * smooth(0, 0.8, t) + 12 * Math.sin(k * Math.PI), a[2] + (b[2] - a[2]) * k + Math.cos(w) * rr - rr * Math.cos(0));
        pl.face = Math.PI + Math.sin(w) * 0.5;
        pl.v.set(0, 0, 0);
        pl.onGround = false;
        if (Math.random() < 0.7) Pl.puff({ x: pl.p.x, y: pl.p.y - 1, z: pl.p.z, vy: -6, s: 1, s2: 2.4, life: 0.7, c: [0.9, 0.97, 1], a: 0.4 });
        if (t >= 1) {
          Pl.setMode(null);
          pl.p.set(b[0], b[1], b[2]);
          X.cam.yaw = 0;
        }
      },
    });
  }

  // ------------------------------------------------------------------
  // Rodelbahn
  // ------------------------------------------------------------------
  var stars = [];
  var boosts = [];
  var ride = null;
  Fr.ride = function () {
    return ride;
  };
  function buildRun(z) {
    var R = track();
    // Querschnitt: [seitlich, hoch, Farbe]
    var ICE = [0.07, 0.4, 0.72];
    var WH = [0.55, 0.66, 0.82];
    var prof = [[-6.9, -2.6, WH], [-6.7, 1.75, WH], [-6.7, 1.95, 0], [-5.9, 1.95, 0], [-5.8, 1.6, WH], [-4.4, 0.87, WH], [-2.8, 0.35, ICE], [0, 0, ICE], [2.8, 0.35, ICE], [4.4, 0.87, WH], [5.8, 1.6, WH], [5.9, 1.95, 0], [6.7, 1.95, 0], [6.7, 1.75, WH], [6.9, -2.6, WH]];
    var mat = X.Q > 0 ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, side: T.DoubleSide }) : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    var np = prof.length;
    var q = {};
    for (var c0 = 0; c0 < R.n - 1; c0 += 48) {
      var c1 = Math.min(R.n - 1, c0 + 48);
      var pos = [];
      var col = [];
      var idx = [];
      for (var i = c0; i <= c1; i++) {
        var stripe = Math.floor(i / 2) % 2 ? [0.82, 0.05, 0.07] : [0.8, 0.85, 0.92];
        for (var k = 0; k < np; k++) {
          var p = prof[k];
          onTrack(i * STEP, p[0], p[1] - 0.045 * p[0] * p[0], q);
          pos.push(q.x + z.ox, q.y, q.z + z.oz);
          var c = p[2] || stripe;
          var n = p[2] === ICE ? 0.86 + 0.28 * Zs.fbm(q.x * 0.25, q.z * 0.25, 2) : 1;
          col.push(c[0] * n, c[1] * n, c[2] * n);
          if (i < c1 && k < np - 1) {
            var o = (i - c0) * np + k;
            idx.push(o, o + 1, o + np, o + 1, o + np + 1, o + np);
          }
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      // Normalen sollen nach oben zeigen
      var N = g.attributes.normal;
      if (N.getY(7) < 0) for (k = 0; k < N.count * 3; k++) N.array[k] *= -1;
      fixWinding(g);
      var me = new T.Mesh(g, mat);
      me.receiveShadow = X.Q >= 1;
      z.group.add(me);
    }
    [6, R.len - 6].forEach(function (s, j) {
      onTrack(s, 0, 0, q);
      var gt = z.model("fGate", q.x, q.z, q.yaw, 1.08);
      gt.position.y = q.y - 0.4;
      X.addLabel("wl-base", j ? "<b>🏁 Ziel</b>" : "<b>🛷 Rodelbahn</b><span>Los geht's!</span>", q.x + z.ox, q.y + 12, q.z + z.oz, 90);
    });
    // Turbo-Pfeile und Sterne
    var ag = new T.BufferGeometry();
    ag.setAttribute("position", new T.Float32BufferAttribute([-1.6, 0, -0.8, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 1.6, 0, -0.8], 3));
    var am = new T.MeshBasicMaterial({ color: 0xffb01a, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    [0.1, 0.21, 0.32, 0.47, 0.58, 0.66, 0.8, 0.9].forEach(function (f, j) {
      var s = f * R.len;
      var o = [0, 2, -2, 1.5, 0, 0, -2, 2][j];
      for (var a = 0; a < 3; a++) {
        onTrack(s + a * 1.7, o, 0.14, q);
        var m = new T.Mesh(ag, am);
        m.rotation.order = "YXZ";
        m.position.set(q.x + z.ox, q.y, q.z + z.oz);
        m.rotation.set(Math.atan(q.slope), q.yaw, -q.bank);
        z.group.add(m);
      }
      boosts.push({ s: s, o: o });
    });
    for (var e = 0; e < 24; e++) {
      var s2 = (0.06 + (e / 24) * 0.9) * R.len;
      var o2 = Math.sin(e * 0.9) * 3;
      onTrack(s2, o2, 1.2, q);
      var sg = Pl.model("fStar");
      sg.scale.setScalar(0.9);
      sg.position.set(q.x + z.ox, q.y - 0.6, q.z + z.oz);
      sg.userData.live = true;
      z.group.add(sg);
      stars.push({ s: s2, o: o2, g: sg, got: false });
    }
    button(z, "sled", 4, -86, 9, "Rodeln", "🛷 Schlitten", startRide, null, 0, 6);
    var sl = z.model("fSled", 8, -85, 2.4, 1);
    sl.position.y += 0.1;
  }
  /** Dreiecke so drehen, dass sie zur Normale passen */
  function fixWinding(g) {
    var P = g.attributes.position;
    var N = g.attributes.normal;
    var I = g.index.array;
    var a = new T.Vector3();
    var b = new T.Vector3();
    var c = new T.Vector3();
    var n = new T.Vector3();
    for (var i = 0; i < I.length; i += 3) {
      a.fromBufferAttribute(P, I[i]);
      b.fromBufferAttribute(P, I[i + 1]).sub(a);
      c.fromBufferAttribute(P, I[i + 2]).sub(a);
      n.fromBufferAttribute(N, I[i]);
      if (b.cross(c).dot(n) < 0) {
        var t = I[i + 1];
        I[i + 1] = I[i + 2];
        I[i + 2] = t;
      }
    }
  }
  function startRide() {
    if (Pl.mode() || Pl.busy() || !Z) return;
    if (Br.dropCarry) Br.dropCarry("sled");
    var R = track();
    var pl = X.player;
    var sled = Pl.model("fSled");
    X.dynGroup.add(sled);
    sled.rotation.order = "YXZ";
    var q = {};
    var c1 = new T.Vector3();
    var c2 = new T.Vector3();
    var look = null;
    var st = (ride = { s: 7, o: 0, vo: 0, v: 0, t: 0, h: 0, vy: 0, air: false, got: 0, boost: 0, cd: 2.4, tilt: 0, n: 9 });
    stars.forEach(function (e) {
      e.got = false;
      e.g.visible = true;
    });
    if (!Pl.seen("frsled")) {
      Pl.note("frsled");
      IM.UI.toast(IM.UI.touch ? "🛷 Mit dem Joystick lenken. Fahr über die gelben Pfeile!" : "🛷 Mit A und D lenken. Fahr über die gelben Pfeile!", "gold");
    }
    function end() {
      ride = null;
      X.dynGroup.remove(sled);
      Pl.setMode(null);
      onTrack(R.len, 0, 0, q);
      pl.p.set(q.x + Z.ox - 5, Z.h(q.x - 5, q.z) + 0.3, q.z + Z.oz);
      pl.v.set(-10, 8, 0);
      X.cam.yaw = q.yaw + Math.PI;
      X.cam.pitch = 0.2;
    }
    function finish() {
      var d = Fr.data();
      var t = Math.round(st.t * 100) / 100;
      var rec = !d.Best || t < d.Best;
      if (rec) d.Best = t;
      d.Runs++;
      end();
      IM.UI.toast("🛷 " + t.toFixed(1).replace(".", ",") + " s · ⭐ " + st.got + "/24" + (rec ? " · 🏆 Rekord!" : "") + " " + pay("sled", 45, 20 + st.got * 1.5, 8), "gold");
      if (rec || st.got > 19) IM.UI.confetti(60);
      sfx("coins", 0.9);
      story("use", "rodeln");
      G.save();
    }
    st.end = end;
    Pl.setMode({
      id: "frostsled",
      clean: true,
      pose: function () {
        return { mode: "coaster", t: st.air ? 1 : 0.5 };
      },
      rot: function (M) {
        M.position.set(pl.p.x, pl.p.y - 0.55, pl.p.z);
        M.rotation.set(sled.rotation.x, sled.rotation.y, sled.rotation.z);
      },
      step: function (dt) {
        if (Zs.cur !== Z) return end();
        if (st.cd > 0) {
          st.cd -= dt;
          var n = Math.ceil(st.cd / 0.8);
          if (n !== st.n && n > 0) {
            st.n = n;
            sfx("count", 0.5);
            Br.pop(pl.p.x, pl.p.y + 5, pl.p.z, String(n), "crit");
          }
          if (st.cd <= 0) {
            st.v = 26;
            sfx("bigwhoosh", 0.7);
          }
        } else {
          st.t += dt;
          var mv = IM.World.readMove();
          onTrack(st.s, st.o, 0, q);
          var want = 40 + q.slope * 55 + (mv.f > 0.3 ? 4 : mv.f < -0.3 ? -14 : 0) + (st.boost > 0 ? 24 : 0) - Math.min(16, Math.abs(q.cur) * 230);
          st.boost -= dt;
          st.v += (want - st.v) * Math.min(1, dt * (st.boost > 0 ? 3 : 0.9));
          st.vo += (mv.s * 15 - st.vo) * Math.min(1, dt * 6);
          st.o += (st.vo + (st.air ? 0 : q.cur * st.v * 2.2 - st.o * 0.35)) * dt;
          if (Math.abs(st.o) > 4.9) {
            st.o = clamp(st.o, -4.9, 4.9);
            if (Math.random() < dt * 30) Pl.sparkle(2, pl.p.x, pl.p.y + 0.6, pl.p.z, [0.85, 0.95, 1], 9, 0.6);
          }
          var s0 = st.s;
          var y0 = TR.y[Math.floor(st.s / STEP)];
          st.s += st.v * dt;
          JUMPS.forEach(function (J) {
            var js = Math.floor(J * R.n) * STEP;
            if (s0 < js && st.s >= js) {
              st.air = true;
              st.h = 2.6;
              st.vy = 15;
              sfx("whoosh", 0.7);
              IM.Extra.count("glide");
            }
          });
          if (st.air) {
            st.vy -= 30 * dt;
            st.h += st.vy * dt;
            if (st.h <= 0) {
              st.air = false;
              st.h = 0;
              X.cam.shake = 0.5;
              Pl.dust(12, pl.p.x, pl.p.y, pl.p.z, 10, 1.5);
              sfx("punch", 0.45);
              st.boost = Math.max(st.boost, 0.5);
            }
          }
          void y0;
          boosts.forEach(function (b) {
            if (s0 < b.s + 3 && st.s >= b.s && Math.abs(b.o - st.o) < 2.4 && st.boost < 0.7) {
              st.boost = 1.1;
              sfx("bigwhoosh", 0.45);
            }
          });
          stars.forEach(function (e) {
            if (e.got || st.s < e.s - 1.5 || s0 > e.s + 1.5 || Math.abs(e.o - st.o) > 2.3 || st.h > 3.4) return;
            e.got = true;
            e.g.visible = false;
            st.got++;
            sfx("tick", 0.6);
            Pl.sparkle(8, e.g.position.x, e.g.position.y + 1.4, e.g.position.z, [0.6, 0.95, 1], 11, 0.9);
          });
          if (st.s >= R.len - 4) return finish();
        }
        onTrack(st.s, st.o, st.h, q);
        pl.p.set(q.x + Z.ox, q.y + 0.1, q.z + Z.oz);
        pl.v.set(0, 0, 0);
        pl.onGround = true;
        pl.face = q.yaw;
        st.tilt += (st.vo * 0.03 - st.tilt) * Math.min(1, dt * 8);
        sled.position.copy(pl.p);
        sled.rotation.set(Math.atan(q.slope) * (st.air ? 0.2 : 1) - (st.air ? clamp(st.vy * 0.012, -0.2, 0.25) : 0), q.yaw - st.tilt * 0.9, -q.bank - st.o * 0.07 + st.tilt * 0.5);
        if (!st.air && st.cd <= 0 && Math.random() < 0.85)
          for (var i = -1; i < 2; i += 2) Pl.puff({ x: pl.p.x - Math.sin(q.yaw) * 2 + Math.cos(q.yaw) * i, y: pl.p.y + 0.3, z: pl.p.z - Math.cos(q.yaw) * 2 - Math.sin(q.yaw) * i, vx: Math.cos(q.yaw) * i * 4, vy: 3 + Math.random() * 3, vz: -Math.sin(q.yaw) * i * 4, s: 0.6, s2: 1.8, life: 0.6, c: [0.95, 0.98, 1], a: 0.6, g: 6 });
      },
      cam: function (camera, dt, setFov, base) {
        var a = {};
        onTrack(Math.max(0, st.s - 11), st.o * 0.55, 0, a);
        c1.set(a.x + Z.ox, a.y + 5.6, a.z + Z.oz);
        if (st.s < 11) {
          c1.x += Math.sin(a.yaw) * (st.s - 11);
          c1.z += Math.cos(a.yaw) * (st.s - 11);
        }
        onTrack(st.s + 13, st.o * 0.6, 0, a);
        c2.set(a.x + Z.ox, a.y + 1.6 + st.h * 0.5, a.z + Z.oz);
        if (!look) {
          look = c2.clone();
          camera.position.copy(c1);
        }
        camera.position.lerp(c1, Math.min(1, dt * 9));
        look.lerp(c2, Math.min(1, dt * 8));
        var f = Z.floor(camera.position.x, camera.position.z) + 1.4;
        if (camera.position.y < f) camera.position.y = f;
        if (X.cam.shake > 0) {
          X.cam.shake = Math.max(0, X.cam.shake - dt * 1.6);
          camera.position.y += (Math.random() - 0.5) * X.cam.shake;
        }
        camera.lookAt(look);
        camera.rotateZ(clamp(q.bank * 0.28, -0.2, 0.2));
        setFov(base + 4 + st.v * 0.26);
        return true;
      },
    });
  }

  // ------------------------------------------------------------------
  // Heiße Quelle (grüner Fleck im Schnee)
  // ------------------------------------------------------------------
  function buildSpa(z, r) {
    var g = new T.CircleGeometry(7.6, 40);
    g.rotateX(-Math.PI / 2);
    var w = new T.Mesh(g, IM.Scenery.waterMaterial(0x1a9ab0, 0x6ae8dc));
    w.position.set(SPA[0] + z.ox, 10.5, SPA[1] + z.oz);
    z.group.add(w);
    for (var i = 0; i < 11; i++) {
      var a = (i / 11) * 6.283;
      z.model("fRock", SPA[0] + Math.sin(a) * 8.6, SPA[1] + Math.cos(a) * 8.6, a * 3, r(0.6, 0.95), 0.2);
    }
    var K = Zs.kit();
    var fl = [];
    for (i = 0; i < 26; i++) {
      a = r(0, 6.28);
      var d = r(10, 15);
      fl.push({ x: SPA[0] + Math.sin(a) * d, z: SPA[1] + Math.cos(a) * d, s: r(0.8, 1.3), ry: a });
    }
    z.scatter(Object.assign ? Object.assign({}, K.flower, { list: fl }) : { near: K.flower.near, dist: 75, shadow: false, tall: 2, list: fl });
    label(z, SPA[0], SPA[1], 8, "♨️ Heiße Quelle", "Macht dich wieder fit", 80);
  }

  // ------------------------------------------------------------------
  // Himmel und Ferne: Wolkenmeer, Nachbarberge, Polarlicht, Glitzer, Flocken
  // ------------------------------------------------------------------
  var aur = null;
  function buildSky(z, r) {
    var i, j;
    // Wolkenmeer
    var seg = X.Q > 0 ? 72 : 36;
    var pos = [];
    var idx = [];
    var RR = [300, 380, 460, 560, 700, 900, 1250];
    for (i = 0; i < RR.length; i++)
      for (j = 0; j <= seg; j++) {
        var a = (j / seg) * 6.2832;
        var x = Math.sin(a) * RR[i];
        var zz = Math.cos(a) * RR[i];
        pos.push(x, 34 + (Zs.fbm(x * 0.012 + 40, zz * 0.012 + 40, 3) - 0.5) * 46, zz);
        if (i < RR.length - 1 && j < seg) {
          var o = i * (seg + 1) + j;
          idx.push(o, o + seg + 1, o + 1, o + 1, o + seg + 1, o + seg + 2);
        }
      }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    var sea = new T.Mesh(g, new T.MeshLambertMaterial({ color: 0xd4e2f4, side: T.DoubleSide }));
    sea.position.set(z.ox, 0, z.oz);
    z.group.add(sea);
    // Nachbarberge: ein Ring mit Graten und Rinnen, der sich im Dunst verliert
    pos = [];
    idx = [];
    var col = [];
    var sg = [100, 220, 340, 340][X.Q];
    var rows = [9, 18, 28, 28][X.Q];
    var peak = function (x, y) {
      var s = 0;
      var am = 0.56;
      var f = 0.0052;
      var w = 1;
      for (var q = 0; q < 5; q++) {
        var v = 1 - Math.abs(Zs.fbm(x * f + 31 + q * 7, y * f - 12, 1) * 2 - 1);
        v *= v * w;
        w = clamp(v * 1.7, 0, 1);
        s += v * am;
        am *= 0.52;
        f *= 2.1;
      }
      return s;
    };
    for (i = 0; i <= rows; i++)
      for (j = 0; j <= sg; j++) {
        a = (j / sg) * 6.2832;
        var d = 440 + (i / rows) * 520;
        x = Math.sin(a) * d;
        zz = Math.cos(a) * d;
        var e = Math.sin((i / rows) * Math.PI);
        var k = peak(x, zz);
        pos.push(x, 4 + (k * 225 + (Zs.fbm(x * 0.07, zz * 0.07, 2) - 0.5) * 34) * Math.pow(e, 0.6), zz);
        if (i < rows && j < sg) {
          o = i * (sg + 1) + j;
          idx.push(o, o + sg + 1, o + 1, o + 1, o + sg + 1, o + sg + 2);
        }
      }
    g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // steil = blauer Fels, flach = Schnee, ein wenig Dunst über allem
    for (i = 0; i < g.attributes.normal.count; i++) {
      var u = smooth(0.4, 0.68, g.attributes.normal.getY(i) + (Zs.fbm(pos[i * 3] * 0.05, pos[i * 3 + 2] * 0.05 + pos[i * 3 + 1] * 0.05, 3) - 0.5) * 0.9);
      col.push(0.2 + 0.36 * u, 0.33 + 0.33 * u, 0.56 + 0.26 * u);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    var mt = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
    mt.position.set(z.ox, 0, z.oz);
    z.group.add(mt);

    // Polarlicht: drei Vorhänge
    aur = { value: 0 };
    var am = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      fog: false,
      uniforms: { uTime: X.time, uA: aur },
      vertexShader: "uniform float uTime; varying vec2 vU; void main(){ vU=uv; vec3 p=position; float s=uv.x*18.0; p.x+=sin(s+uTime*0.25)*22.0; p.z+=cos(s*0.7-uTime*0.2)*30.0; p.y+=sin(s*0.5+uTime*0.3)*9.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
      fragmentShader: "uniform float uTime; uniform float uA; varying vec2 vU; float h(float n){return fract(sin(n)*43758.5);} float n(float x){float i=floor(x);float f=fract(x);f=f*f*(3.0-2.0*f);return mix(h(i),h(i+1.0),f);} void main(){ float r=n(vU.x*60.0+uTime*0.35)*0.6+n(vU.x*170.0-uTime*0.5)*0.4; float y=vU.y; float a=smoothstep(0.0,0.07,y)*pow(1.0-y,1.6)*(0.25+r)*smoothstep(0.0,0.12,vU.x)*smoothstep(1.0,0.88,vU.x); vec3 c=mix(vec3(0.12,1.0,0.55),vec3(0.2,0.75,1.0),smoothstep(0.1,0.45,y)); c=mix(c,vec3(0.85,0.3,1.0),smoothstep(0.35,0.85,y)); gl_FragColor=vec4(c*a*uA,1.0); }",
    });
    [[-60, 0], [40, -150], [-10, 170]].forEach(function (p, k) {
      var pg = new T.PlaneGeometry(620, 120, 60, 1);
      var m = new T.Mesh(pg, am);
      m.position.set(z.ox + p[0], 235 + k * 14, z.oz + p[1] - 120);
      m.rotation.y = k * 0.5 - 0.4;
      m.renderOrder = 6;
      m.frustumCulled = false;
      z.group.add(m);
      (aur.m = aur.m || []).push(m);
    });

    // Glitzer im Schnee und Flocken in der Luft
    var cnt = [0, 2600, 6000, 9000][X.Q];
    if (!cnt) return;
    var P = new Float32Array(cnt * 3);
    var S = new Float32Array(cnt);
    for (i = 0; i < cnt; i++) {
      a = r(0, 6.2832);
      d = Math.sqrt(r(0, 1)) * 232;
      x = Math.sin(a) * d;
      zz = Math.cos(a) * d;
      P[i * 3] = x + z.ox;
      P[i * 3 + 1] = z.h(x, zz) + 0.07;
      P[i * 3 + 2] = zz + z.oz;
      S[i] = r(0, 100);
      if (Math.hypot(x - LAKE[0], zz - LAKE[1]) < LAKE[2] || wayDist(x, zz) < 3 || Math.hypot(x - SPA[0], zz - SPA[1]) < 16) P[i * 3 + 1] = -50;
    }
    g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(P, 3));
    g.setAttribute("aS", new T.BufferAttribute(S, 1));
    var gl = new T.Points(g, new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uTime: X.time, uN: IM.Sky.uNight },
      vertexShader: "attribute float aS; uniform float uTime; uniform float uN; varying float vA; void main(){ vec4 mv=viewMatrix*vec4(position,1.0); float d=-mv.z; float t=pow(max(0.0,sin(uTime*(0.8+fract(aS)*1.6)+aS*7.0+position.x*0.4+cameraPosition.x*0.35+cameraPosition.z*0.3)),14.0); vA=t*smoothstep(75.0,30.0,d)*(1.0-uN*0.5); gl_PointSize=vA>0.01?clamp(260.0/d,3.0,15.0):0.0; gl_Position=projectionMatrix*mv; }",
      fragmentShader: "varying float vA; void main(){ vec2 p=abs(gl_PointCoord-0.5)*2.0; float s=max(0.0,1.0-p.x-p.y*7.0)+max(0.0,1.0-p.y-p.x*7.0)+max(0.0,0.5-length(p))*1.4; gl_FragColor=vec4(vec3(0.85,0.95,1.0)*s*vA,1.0); }",
    }));
    gl.frustumCulled = false;
    z.group.add(gl);
    var fn = [0, 120, 220, 320][X.Q];
    P = new Float32Array(fn * 3);
    for (i = 0; i < fn * 3; i++) P[i] = r(0, 60);
    g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(P, 3));
    var fk = new T.Points(g, new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: X.time, uN: IM.Sky.uNight },
      vertexShader: "uniform float uTime; varying float vA; void main(){ vec3 q=position+vec3(sin(uTime*0.5+position.y)*1.5+uTime*1.2,-uTime*(1.4+fract(position.x)),cos(uTime*0.4+position.x)*1.5); q=mod(q-cameraPosition+30.0,60.0)-30.0; vec4 mv=viewMatrix*vec4(q+cameraPosition,1.0); float d=max(1.0,-mv.z); vA=smoothstep(2.0,6.0,d)*smoothstep(30.0,18.0,length(q)); gl_PointSize=clamp(70.0/d,1.5,9.0); gl_Position=projectionMatrix*mv; }",
      fragmentShader: "varying float vA; uniform float uN; void main(){ float a=smoothstep(0.5,0.15,length(gl_PointCoord-0.5)); gl_FragColor=vec4(vec3(1.0-uN*0.4),a*vA*0.85); }",
    }));
    fk.frustumCulled = false;
    fk.renderOrder = 4;
    z.group.add(fk);
    z.flakes = fk;
  }

  // ------------------------------------------------------------------
  // Gegner
  // ------------------------------------------------------------------
  var giant = null;
  function spawnMobs(z) {
    [[-50, 66, 3], [-78, 44, 3], [38, 74, 3], [-96, 8, 4], [-130, 2, 4], [20, 27, 4], [-20, -3, 5], [8, -24, 5], [102, 6, 4], [-168, -34, 5]].forEach(function (p, i) {
      Br.mob({
        id: "yetiling" + i,
        zone: "frost",
        kind: "yetiling",
        name: "Yetiling",
        icon: "👹",
        x: p[0] + z.ox,
        z: p[1] + z.oz,
        lv: p[2],
        speed: 12,
        roam: 9,
        see: 18,
        hostile: true,
        leash: 40,
        r: 1.7,
        h: 5,
        wind: 0.65,
        rest: 1.1,
        shout: ["Uga!", "Meins!", "Brrr!"][i % 3],
        respawn: 45,
        make: function () {
          return Pl.model("yetiling");
        },
        onKo: function () {
          story("kill", "yetiling");
        },
      });
    });
    giant = Br.mob({
      id: "eisriese",
      zone: "frost",
      kind: "eisriese",
      name: "Eisriese Grimbart",
      icon: "🥶",
      x: BOSS[0] + z.ox,
      z: BOSS[1] + z.oz,
      lv: 7,
      hp: 460,
      dmg: 18,
      r: 3.4,
      h: 16,
      see: 27,
      leash: 38,
      hostile: true,
      boss: true,
      stay: true,
      respawn: 150,
      sec: 90,
      xp: 45,
      shout: "Wer weckt mich da?!",
      make: makeGiant,
      anim: animGiant,
      think: giantThink,
      blood: [0.6, 0.9, 1],
      onKo: function () {
        clearMarks();
        Fr.data().Boss++;
        story("boss", "eisriese");
        IM.UI.confetti(90);
        var it = "";
        if (IM.Items) {
          var id = IM.Items.roll(true);
          IM.Items.add(id, 1);
          it = " Beute: " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name;
        }
        IM.UI.toast("🥶 Eisriese besiegt!" + it, "gold");
        G.save();
      },
    });
    var K = Zs.kit();
    var ring = [];
    for (var i = 0; i < 26; i++) {
      var a = (i / 26) * 6.2832;
      // Eingang im Südwesten (Weg) frei lassen
      var da = a - Math.atan2(-14, 28);
      if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < 0.36) continue;
      ring.push({ x: BOSS[0] + Math.sin(a) * 31, z: BOSS[1] + Math.cos(a) * 31, s: 1 + (i % 3) * 0.3, ry: i });
    }
    z.scatter({ near: K.iceSpike.near, list: ring, dist: 420, solid: [1, 6], tall: 10 });
    label(z, BOSS[0] - 14, BOSS[1] + 29, 11, "🥶 Eisriese", "Rote Kreise? Weg da!", 110);
  }
  /** Figur des Bosses für den Film (film3d.js) */
  Fr.figure = function () {
    T = T || Pl.X.THREE;
    return makeGiant();
  };
  function makeGiant() {
    var g = new T.Group();
    var b = new T.Group();
    b.position.y = 4.3;
    b.add(Pl.model("fgBody"));
    g.add(b);
    function part(n, x, y, zz, to) {
      var p = new T.Group();
      p.add(Pl.model(n));
      p.position.set(x, y, zz);
      to.add(p);
      return p;
    }
    g.userData.p = { b: b, h: part("fgHead", 0, 7.3, 0.5, b), l: part("fgArmL", 3.5, 6, 0.1, b), r: part("fgArmR", -3.5, 6, 0.1, b), a: part("fgLeg", 1.7, 4.35, 0, g), c: part("fgLeg", -1.7, 4.35, 0, g), arm: 0, bend: 0 };
    return g;
  }
  function animGiant(g, m, dt, clock) {
    var p = g.userData.p;
    var A = m.ai || {};
    var k = Math.min(1, dt * 9);
    var arm = 0.1 + Math.sin(clock * 1.5) * 0.06;
    var arm2 = arm;
    var bend = Math.sin(clock * 1.5) * 0.025;
    var w = m.mv > 0 ? Math.sin(m.ph * 0.6) : 0;
    if (m.st === "ko") {
      var q = Math.min(1, m.kt / 0.9);
      g.rotation.x = -q * q * 1.5;
      g.position.y += Math.sin(q * 1.5) * 1.5;
      if (m.kt > 1.1) g.scale.setScalar(Math.max(0.01, 1 - (m.kt - 1.1) * 2));
      return;
    }
    g.scale.setScalar(1);
    g.rotation.x = 0;
    if (A.act === "slam") {
      arm = arm2 = A.hit ? -0.75 : -2.75;
      bend = A.hit ? 0.55 : -0.22;
    } else if (A.act === "spikes") {
      arm = A.hit ? -0.9 : -2.5;
      bend = A.hit ? 0.4 : -0.12;
    } else if (A.act === "ball") {
      arm2 = A.hit ? -0.6 : -2.9;
      bend = A.hit ? 0.25 : -0.18;
    } else {
      arm += w * 0.55;
      arm2 -= w * 0.55;
    }
    var s = A.hit ? Math.min(1, dt * 22) : k;
    p.l.rotation.x += (arm - p.l.rotation.x) * s;
    p.r.rotation.x += (arm2 - p.r.rotation.x) * s;
    p.l.rotation.z = 0.12;
    p.r.rotation.z = -0.12;
    p.b.rotation.x += (bend + m.sq * 0.08 - p.b.rotation.x) * s;
    p.b.position.y = 4.3 + Math.abs(w) * 0.3 + Math.sin(clock * 1.5) * 0.08;
    p.h.rotation.x = -p.b.rotation.x * 0.6 + (A.act === "tired" ? 0.35 + Math.sin(clock * 5) * 0.05 : 0);
    p.h.rotation.y = Math.sin(clock * 0.7) * 0.12;
    p.a.rotation.x = -w * 0.5;
    p.c.rotation.x = w * 0.5;
  }
  // rote Warnkreise, Eiszacken und Schneebälle
  var marks = [];
  var markGeo = null;
  function mark(x, z, r, sec, fn) {
    if (!markGeo) {
      markGeo = new T.CircleGeometry(1, 40);
      markGeo.rotateX(-Math.PI / 2);
    }
    var g = new T.Group();
    var y = Z.floor(x, z);
    [0.28, 0.5].forEach(function (o, i) {
      var m = new T.Mesh(markGeo, new T.MeshBasicMaterial({ color: i ? 0xff2a3a : 0xff5a4a, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
      m.position.y = 0.16 + i * 0.03;
      m.renderOrder = 2;
      g.add(m);
    });
    g.position.set(x, y, z);
    g.scale.set(r, 1, r);
    X.dynGroup.add(g);
    marks.push({ g: g, t: 0, sec: sec, fn: fn, x: x, z: z, r: r });
  }
  function clearMarks() {
    marks.forEach(function (m) {
      X.dynGroup.remove(m.g);
      if (m.b) X.dynGroup.remove(m.b);
    });
    marks = [];
  }
  function hurtIn(x, z, r, dmg) {
    var P = X.player.p;
    var dx = P.x - x;
    var dz = P.z - z;
    var d = Math.hypot(dx, dz);
    // wer hoch genug springt, ist sicher
    if (d < r && P.y - Z.floor(P.x, P.z) < 3) Br.hurt(dmg, dx / (d || 1), dz / (d || 1), { from: giant, name: "Eisriese", heavy: true });
  }
  function tickMarks(dt) {
    for (var i = marks.length - 1; i >= 0; i--) {
      var m = marks[i];
      m.t += dt;
      var k = m.t / m.sec;
      if (m.b && m.ice) {
        // Eiszacken: hoch und wieder weg
        var q = m.t - m.sec;
        m.b.scale.set(1, clamp(q < 0.12 ? q / 0.12 : 1 - (q - 0.7) * 3, 0.01, 1), 1);
        if (q > 1) {
          X.dynGroup.remove(m.b);
          marks.splice(i, 1);
        }
        continue;
      }
      if (m.b) m.b.position.set(m.bx + (m.x - m.bx) * k, m.by + (m.g.position.y + 1 - m.by) * k + Math.sin(k * Math.PI) * 13, m.bz + (m.z - m.bz) * k);
      m.g.children[1].scale.setScalar(clamp(k, 0.02, 1));
      if (k < 1) continue;
      X.dynGroup.remove(m.g);
      if (m.b) X.dynGroup.remove(m.b);
      marks.splice(i, 1);
      m.fn(m);
    }
  }
  function giantThink(m, dt, d) {
    var A = m.ai || (m.ai = { act: "", t: 1, n: 0 });
    if (!m.mad) {
      if (A.act) clearMarks();
      A.act = "";
      A.t = 0.8;
      return false;
    }
    var P = X.player.p;
    A.t -= dt;
    var want = Math.atan2(P.x - m.x, P.z - m.z);
    if (!A.hit && A.act !== "tired") m.face += Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face)) * Math.min(1, dt * (A.act ? 1.2 : 4));
    m.st = A.act && A.act !== "tired" && !A.hit ? "wind" : "rest";
    if (!A.act) {
      if (d > 10) {
        m.x += Math.sin(m.face) * 9 * dt;
        m.z += Math.cos(m.face) * 9 * dt;
        m.mv = 9;
      }
      if (A.t > 0) return true;
      A.n++;
      A.hit = false;
      var sx = Math.sin(want);
      var sz = Math.cos(want);
      if (d < 13 && A.n % 3 !== 0) {
        A.act = "slam";
        A.t = 1.25;
        Br.say(m, "ZERMATSCH!", 1.2);
        mark(m.x + sx * 5, m.z + sz * 5, 10.5, 1.25, function (k) {
          A.hit = true;
          sfx("boom", 0.8);
          X.cam.shake = 0.9;
          if (V) {
            V.shock(k.x, k.z, 13, 0xcfefff, 0.6, k.g.position.y + 0.2);
            V.crack(k.x, k.z, 9, 0x3a6aa0, 2, k.g.position.y + 0.14);
          }
          Pl.dust(16, k.x, k.g.position.y, k.z, 15, 2);
          hurtIn(k.x, k.z, 10.5, 20);
        });
      } else if (A.n % 2) {
        A.act = "ball";
        A.t = 1.5;
        Br.say(m, "Fang!", 1.2);
        var b = Pl.model("fSnowball");
        X.dynGroup.add(b);
        mark(P.x, P.z, 5.5, 1.5, function (k) {
          sfx("punch", 0.8);
          Pl.dust(18, k.x, k.g.position.y, k.z, 12, 1.8);
          hurtIn(k.x, k.z, 5.5, 14);
        });
        var q = marks[marks.length - 1];
        q.b = b;
        q.bx = m.x + sx * 2;
        q.by = m.y + 14;
        q.bz = m.z + sz * 2;
      } else {
        A.act = "spikes";
        A.t = 1.9;
        Br.say(m, "Eiszapfen!", 1.2);
        for (var i = 0; i < 6; i++) spikeAt(m.x + sx * (7 + i * 5), m.z + sz * (7 + i * 5), 1.0 + i * 0.13);
      }
      sfx("charge", 0.35);
    } else if (A.act === "tired") {
      if (A.t <= 0) {
        A.act = "";
        A.t = 0.5;
      }
    } else {
      if (A.act === "spikes" && A.t < 0.9) A.hit = true;
      if (A.act === "ball" && A.t < 1.25) A.hit = true;
      if (A.t <= 0) {
        // verschnaufen: jetzt kann man draufhauen
        A.t = A.act === "slam" ? 2.6 : 1.7;
        A.act = "tired";
        A.hit = false;
      }
    }
    return true;
  }
  function spikeAt(x, z, sec) {
    mark(x, z, 3.1, sec, function (k) {
      var s = Pl.model("iceSpike");
      s.position.set(k.x, k.g.position.y - 0.3, k.z);
      s.scale.set(1, 0.01, 1);
      X.dynGroup.add(s);
      marks.push({ g: k.g, b: s, ice: true, t: sec, sec: sec });
      sfx("block", 0.4);
      hurtIn(k.x, k.z, 3.4, 16);
    });
  }

  // ------------------------------------------------------------------
  // Jeder Schritt
  // ------------------------------------------------------------------
  var slow = 0;
  var inAt = {};
  var REACH = ["lager", "schmiede", "eishoehle", "gipfel"];
  function reached(s) {
    story("reach", s.id);
    var k = "fr_" + s.id;
    var top = s.id === "gipfel";
    if (top && !Fr.data().Top) {
      Fr.data().Top = true;
      IM.UI.confetti(90);
      IM.UI.toast("🏔️ Du bist ganz oben! " + pay("top1", 9, 60, 25) + " Jetzt: Schlitten! 🛷", "gold");
      G.save();
    } else if (!Pl.seen(k)) {
      IM.UI.toast(s.icon + " Entdeckt: " + s.name + " " + pay(k, 9, 10, 6), "gold");
    }
    Pl.note(k);
  }
  function tick(z, dt, clock) {
    var pl = X.player;
    var P = pl.p;
    var far = 1e9;
    tickLake(z, dt, clock, P, pl.v);
    tickMarks(dt);
    npcs.forEach(function (n) {
      var d = Math.hypot(P.x - n.g.position.x, P.z - n.g.position.z);
      if (d > 70) return;
      n.t -= dt;
      var w = d < 11 ? Math.atan2(P.x - n.g.position.x, P.z - n.g.position.z) : n.o.ry;
      n.g.rotation.y += Math.atan2(Math.sin(w - n.g.rotation.y), Math.cos(w - n.g.rotation.y)) * Math.min(1, dt * 4);
      Mdl.animHuman(n.g, clock + n.o.x, d < 18 && d > 8 ? "gWave" : "idle", 1);
      Mdl.blendHuman(n.g, dt, 8);
      if (Mdl.faceTick) Mdl.faceTick(n.g, dt);
    });
    gems.forEach(function (e) {
      if (e.t > 0) {
        e.t -= dt;
        if (e.t <= 0) e.g.visible = true;
        return;
      }
      var d = Math.hypot(P.x - e.x, P.z - e.z);
      if (d > 90) return;
      e.g.rotation.y = clock * 1.6 + e.i;
      e.g.position.y = e.y + Math.sin(clock * 2.2 + e.i) * 0.35;
      far = Math.min(far, d);
      if (d < 3 && Math.abs(P.y - e.y) < 6 && !Pl.mode()) {
        e.t = 90;
        e.g.visible = false;
        sfx("coins", 0.6);
        Pl.sparkle(20, e.x, e.y + 2, e.z, [0.5, 0.9, 1], 13, 1.1);
        Br.pop(e.x, e.y + 4, e.z, "❄️ " + pay("gem" + e.i, 80, 5, 3), "gold");
        story("collect", "eiskristall");
      }
    });
    if (ride || stars.length)
      for (var i = 0; i < stars.length; i++) {
        var sg = stars[i].g;
        sg.visible = !stars[i].got && Math.abs(sg.position.x - P.x) + Math.abs(sg.position.z - P.z) < 150;
        if (sg.visible) sg.rotation.y = clock * 2 + i;
      }
    var sm = Fr.snowman;
    if (sm && Math.hypot(P.x - sm.x, P.z - sm.z) < 40) {
      sm.hop = Math.max(0, sm.hop - dt * 1.2);
      sm.g.position.y = sm.y + Math.abs(Math.sin(sm.hop * 9)) * sm.hop * 2;
      var sw = Math.atan2(P.x - sm.x, P.z - sm.z);
      sm.g.rotation.y += Math.atan2(Math.sin(sw - sm.g.rotation.y), Math.cos(sw - sm.g.rotation.y)) * Math.min(1, dt * 1.5);
    }
    if (bell && bell.w > 0) {
      bell.w = Math.max(0, bell.w - dt * 0.22);
      bell.g.rotation.x = Math.sin(clock * 5) * bell.w * 0.7;
    }
    if (show) {
      show.t += dt;
      if (show.t > 29) show = null;
    }
    // Polarlicht: nachts hell, tags nur oben ganz zart
    if (aur) {
      var a = Math.max(IM.Sky.uNight.value * 1.25, smooth(60, 92, P.y) * 0.3);
      aur.value += (a - aur.value) * Math.min(1, dt * 2);
      for (i = 0; i < aur.m.length; i++) aur.m[i].visible = aur.value > 0.02;
    }
    // Höhle: innen die Außenhülle weglassen, sonst sähe man nichts
    if (cave) {
      var cd = Math.hypot(P.x - cave.x, P.z - cave.z);
      var inn = cd < 30 && P.y < 30;
      if (inn !== cave.inside) {
        cave.inside = inn;
        cave.o.visible = !inn;
      }
      if (z.flakes) z.flakes.visible = !inn;
      if (cave.glow) cave.glow.visible = cd < 90;
    }
    slow -= dt;
    if (slow > 0) return;
    slow = 0.4;
    // heiße Quelle: Dampf und heilen
    var sd = Math.hypot(P.x - z.ox - SPA[0], P.z - z.oz - SPA[1]);
    if (sd < 100) for (i = 0; i < 2; i++) Pl.puff({ x: z.ox + SPA[0] + (Math.random() - 0.5) * 11, y: 11, z: z.oz + SPA[1] + (Math.random() - 0.5) * 11, vx: 0.4, vy: 2.2, vz: 0.2, s: 1.6, s2: 5, life: 3, c: [1, 1, 1], a: 0.28 });
    if (sd < 8 && Br.heal) Br.heal(4);
    if (Pl.mode()) return;
    z.spots.forEach(function (s) {
      if (REACH.indexOf(s.id) < 0) return;
      var on = Math.hypot(P.x - s.x, P.z - s.z) < s.r * (s.id === "eishoehle" ? 0.85 : 1) && Math.abs(P.y - s.y) < 12;
      if (on && !inAt[s.id]) reached(s);
      inAt[s.id] = on;
    });
  }

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------
  Fr.admin = {
    list: [["lager", "⛺ Lager"], ["schmiede", "⚒️ Schmiede"], ["see", "🐧 See"], ["eishoehle", "💎 Eishöhle"], ["gipfel", "🏔️ Gipfel"], ["riese", "🥶 Eisriese"], ["quelle", "♨️ Quelle"], ["rodeln", "🛷 Rodeln"], ["glocke", "🌌 Polarlicht"], ["feuer", "🔥 Feuer an/aus"], ["boss", "🔁 Eisriese neu"], ["kristalle", "❄️ Kristalle neu"], ["reset", "🧹 Fortschritt löschen"]],
    run: function (id) {
      var in_ = Zs.cur && Zs.cur.id === "frost";
      if (id === "reset") {
        G.data.Frost = { Best: 0, Runs: 0, Boss: 0, Top: false, All: 0 };
        return [true, "🧹 Frostgipfel: alles auf Anfang"];
      }
      if (["glocke", "feuer", "boss", "kristalle"].indexOf(id) >= 0) {
        if (!in_) return [false, "Erst zum Frostgipfel reisen"];
        if (id === "glocke") skyShow();
        if (id === "kristalle") gems.forEach(function (e) {
          e.t = 0;
          e.g.visible = true;
        });
        if (id === "boss") {
          giant.t = 0;
          giant.hp = giant.max;
          giant.mad = false;
          giant.st = "idle";
          giant.x = giant.hx;
          giant.z = giant.hz;
          giant.ai = null;
          clearMarks();
        }
        if (id === "feuer") {
          var on = fires.some(function (f) {
            return !f.on;
          });
          fires.forEach(function (f) {
            f.on = f.fl.visible = on;
          });
        }
        return [true, "🏔️ Erledigt!"];
      }
      IM.UI.closePanel();
      if (!in_) {
        var was = Zs.free;
        Zs.free = true;
        var okk = Zs.enter("frost", id);
        Zs.free = was;
        return [okk, okk ? "🏔️ Los geht's!" : "Gerade nicht möglich"];
      }
      if (id === "rodeln") {
        startRide();
        return [true, "🛷 Festhalten!"];
      }
      var s = Z.spots.filter(function (q) {
        return q.id === id;
      })[0];
      if (!s) return [false, "Unbekannt"];
      if (ride) ride.end();
      X.player.p.set(s.x + (s.dx || 0), 0, s.z + (s.dz || 0));
      X.player.p.y = Z.floor(X.player.p.x, X.player.p.z) + 0.3;
      X.player.v.set(0, 0, 0);
      Z.lx = undefined;
      return [true, s.icon + " " + s.name];
    },
  };
  root.setTimeout(function () {
    if (!IM.Admin) return;
    var old = IM.Admin.command;
    IM.Admin.command = function (cmd, arg) {
      return cmd === "frost" ? Fr.admin.run(arg) : old ? old.apply(IM.Admin, arguments) : null;
    };
  }, 0);
})(typeof window !== "undefined" ? window : globalThis);
