/*
  zvulkan.js - Gebiet "Dino-Vulkan"
  =================================
  Dschungel mit freundlichen Dinos, davor ein Riesen-Gerippe, hinten der Vulkan.
  - Lavasee: "Der Boden ist Lava!" - Steine, die unter den Füßen versinken
  - Geysire: hochschießen, gleiten, oben auf dem Plateau landen
  - Flugsaurier: Rundflug um den Vulkan durch Feuerringe
  - Dino-Nest: verlorene Eier einsammeln (sie stapeln sich auf dem Kopf)
  - Krater: der Magma-Rex
  Lava tut nur kurz weh und wirft einen zurück ans Ufer. Man verliert nichts.
  Modelle: tools/blender_vulkan.py -> assets_vulkan.js (kommt nach dem Start)
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Zones || !IM.Brawl) return;
  var G = IM.Game;
  var Pl = IM.Play;
  var Zs = IM.Zones;
  var Br = IM.Brawl;
  var Mdl = IM.Models;
  var S = Zs.smooth;
  var Vu = {};
  IM.Vulkan = Vu;
  var X = null;
  var T = null;
  var Z = null;
  var V = null;
  var OX = 3000;
  var OZ = 3000;
  var VC = [0, -100]; // Mitte des Kraters
  var AY = 48; // Boden der Arena im Krater
  var MY = 45.6; // Lava im Krater
  var LC = [-108, 26]; // Lavasee
  var LY = 8; // Lava im See
  var MEAD = [104, 66]; // Dino-Wiese
  var NEST = [128, 88];
  var PLAT = [142, -58, 52]; // Plateau der Flugsaurier: x, z, Höhe
  var CAMP = [-38, 104];
  var BONES = [0, 66];
  var WAYS = [
    [[0, 130], [0, 40], [0, 16]],
    [[0, 44], [40, 50], [74, 58]],
    [[0, 38], [-34, 34], [-58, 28]],
    [[0, 100], [-26, 102]],
    [[72, 50], [88, 22], [100, -6]],
  ];
  // Lavaflüsse vom Krater nach unten
  var FLOWS = [
    { p: [[-25, -69], [-46, -44], [-62, -22], [-82, 0], [-98, 14]], w: 3.4 },
    { p: [[25, -69], [40, -46], [46, -28], [54, -16]], w: 3 },
  ];
  var POOL = [54, -12, 8.5]; // kleiner Lavateich am Ende des zweiten Flusses

  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function story(typ, id, n) {
    if (IM.Story && IM.Story.event) IM.Story.event(typ, { zone: "vulkan", id: id, n: n || 1 });
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function touch() {
    return IM.UI.touch;
  }

  // ------------------------------------------------------------------
  // Spielstand
  // ------------------------------------------------------------------
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    var r = raw && raw.Vulkan && typeof raw.Vulkan === "object" ? raw.Vulkan : {};
    function n(v, hi) {
      return typeof v === "number" && isFinite(v) ? clamp(v, 0, hi) : 0;
    }
    d.Vulkan = { Best: n(r.Best, 9999), Eggs: Math.floor(n(r.Eggs, 1e6)), Boss: Math.floor(n(r.Boss, 1e6)), Runs: Math.floor(n(r.Runs, 1e6)), Fly: Math.floor(n(r.Fly, 1e6)), Rings: Math.floor(n(r.Rings, 99)) };
  };
  Vu.data = function () {
    if (!G.data) return { Best: 0, Eggs: 0, Boss: 0, Runs: 0, Fly: 0, Rings: 0 };
    return G.data.Vulkan || (G.data.Vulkan = { Best: 0, Eggs: 0, Boss: 0, Runs: 0, Fly: 0, Rings: 0 });
  };

  // ------------------------------------------------------------------
  // Landschaft (z nach Süden, der Vulkan steht im Norden)
  // ------------------------------------------------------------------
  function wayDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < WAYS.length; i++) b = Math.min(b, Zs.pathDist(WAYS[i], x, z));
    return b;
  }
  function flowDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < FLOWS.length; i++) b = Math.min(b, Zs.pathDist(FLOWS[i].p, x, z) - FLOWS[i].w);
    return b;
  }
  function lakeDist(x, z) {
    var dx = x - LC[0];
    var dz = z - LC[1];
    var a = Math.atan2(dz, dx);
    return Math.hypot(dx, dz) - (41 + 3 * Math.sin(a * 3 + 1) + 2 * Math.sin(a * 5));
  }
  function cone(d, n) {
    if (d < 27) return AY;
    if (d < 36) return AY - S(26.5, 28, d) * 5.5 + S(34, 36, d) * 6;
    var up = 64 + n * 9;
    if (d < 43) return AY + 0.5 + (up - AY) * S(35.5, 42, d);
    return 11 + (up - 11) * Math.pow(clamp((122 - d) / 79, 0, 1), 1.42);
  }
  function height(x, z) {
    var n = Zs.fbm(x * 0.02 + 9, z * 0.02 + 2, 3) - 0.5;
    var n2 = Zs.fbm(x * 0.06 - 3, z * 0.06, 2) - 0.5;
    var h = 11.5 + n * 7;
    var r = Math.hypot(x, z);
    // Ring aus Felsbergen
    h += S(196, 262, r) * (34 + n * 46);
    // Wiese, Lager, Startplatz flach
    var f = Math.max(S(56, 36, Math.hypot(x - MEAD[0], z - MEAD[1])), S(28, 15, Math.hypot(x - CAMP[0], z - CAMP[1])), S(24, 10, Math.hypot(x, z - 124)), S(9, 4, wayDist(x, z)) * 0.8);
    h += (11 - h) * f;
    // Vulkan
    var dv = Math.hypot(x - VC[0], z - VC[1]);
    if (dv < 124) {
      var c = cone(dv, n + n2 * 0.5) + (dv > 44 ? n2 * 9 * S(122, 100, dv) * S(44, 58, dv) : 0);
      h += (c - h) * S(124, 106, dv);
      if (dv < 44) h = c;
      // Rampe im Süden
      if (z > VC[1]) {
        var ax = Math.abs(x);
        var rp = clamp(AY - (z + 56) * 0.487, 11, AY);
        if (dv > 25.5) h += (rp - h) * S(11, 6.5, ax + (dv > 46 ? n2 * 3 : 0));
      }
    }
    // Flussbett
    var fd = flowDist(x, z);
    if (fd < 5) h -= S(4.5, 0, fd) * 2.4;
    var pd = Math.hypot(x - POOL[0], z - POOL[1]) - POOL[2];
    if (pd < 7) h += (9.3 + S(-1, 2.5, pd) * 2.6 - h) * S(7, 2.5, pd);
    // Lavasee
    var ld = lakeDist(x, z);
    if (ld < 16) h += (4 + S(-3.5, 1.5, ld) * 7 + Math.max(0, ld) * 0.05 - h) * S(16, 3, ld);
    // Plateau: steile Säule
    var dp = Math.hypot(x - PLAT[0], z - PLAT[1]) + n2 * 5;
    if (dp < 40) {
      h = Math.max(h, 11 + (PLAT[2] - 11) * S(30, 21, dp));
      if (dp < 20) h = PLAT[2];
    }
    return h;
  }
  var base = Zs.painter({ a: 0x2f8226, b: 0x68a830, dry: 0x96a23c, dryAt: 60, seed: 12 });
  var BLACK = Zs.lin(0x3a3440);
  var ASH = Zs.lin(0x7a6a68);
  var WAY = Zs.lin(0xc8965a);
  var GLOW = Zs.lin(0xff7a22);
  var CLIFF = Zs.lin(0xb87848);
  function mixTo(c, d, k) {
    for (var i = 0; i < 3; i++) c[i] += (d[i] - c[i]) * k;
  }
  function paint(x, z, h, ny) {
    var o = base(x, z, h, ny);
    var c = o.c.slice();
    var n = Zs.fbm(x * 0.08, z * 0.08 + 4, 2);
    var dv = Math.hypot(x - VC[0], z - VC[1]);
    var ld = lakeDist(x, z);
    var fd = Math.min(flowDist(x, z), Math.hypot(x - POOL[0], z - POOL[1]) - POOL[2]);
    var hot = Math.max(S(118, 92, dv + (n - 0.5) * 30), S(15, 5, ld + (n - 0.5) * 9), S(9, 3, fd + (n - 0.5) * 5));
    var far = S(190, 220, Math.hypot(x, z)) * S(24, 40, h);
    var rock = S(0.86, 0.72, ny + (n - 0.5) * 0.12);
    var way = (1 - S(2.6, 5.2, wayDist(x, z) + (n - 0.5) * 3)) * (dv > 60 ? 1 : 0);
    var st = 0.78 + 0.34 * Math.sin(h * 0.9 + n * 5);
    mixTo(c, [CLIFF[0] * st, CLIFF[1] * st, CLIFF[2] * st], Math.max(rock, far * 0.8));
    mixTo(c, WAY, way * (1 - hot));
    mixTo(c, BLACK, hot);
    mixTo(c, ASH, hot * S(0.45, 0.8, n) * 0.55);
    if (way > 0) mixTo(c, ASH, way * hot * 0.7);
    // Schein der Lava am Ufer
    var gl = Math.max(S(3.4, 0, Math.abs(ld)), S(3, 0, Math.abs(fd)), dv < 40 && dv > 25 ? S(3.2, 0, Math.min(Math.abs(dv - 27), Math.abs(dv - 36))) : 0);
    mixTo(c, GLOW, gl * 0.55);
    var g = (1 - S(0.05, 0.4, hot)) * (1 - S(0.2, 0.6, way)) * (1 - S(0.1, 0.4, rock)) * (1 - far);
    return { c: c, w: [way * (1 - hot) * 0.35, Math.max(rock, hot * 0.8, far) * 0.26, 0, 0], g: g, t: o.t };
  }

  // ------------------------------------------------------------------
  // Lava: eine Fläche mit Kruste, glühenden Rissen und Fließen
  // ------------------------------------------------------------------
  function lavaMat(flow) {
    var u = T.UniformsUtils.merge([T.UniformsLib.fog, {}]);
    u.uTime = X.time;
    return new T.ShaderMaterial({
      uniforms: u,
      fog: true,
      vertexShader: "varying vec2 vP;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix*vec4(position,1.0); vP = " + (flow ? "uv" : "w.xz") + "; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader:
        "varying vec2 vP; uniform float uTime;\n#include <common>\n#include <fog_pars_fragment>\n" +
        "float h2(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\n" +
        "float nz(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }\n" +
        "vec2 vo(vec2 p){ vec2 i=floor(p), f=fract(p); float a=9.0, b=9.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h2(i+g), h2(i+g+17.3)); o=0.5+0.42*sin(uTime*0.35+6.283*o); vec2 r=g+o-f; float d=dot(r,r); if(d<a){b=a;a=d;} else if(d<b) b=d; } return sqrt(vec2(a,b)); }\n" +
        "void main(){ vec2 p = vP*" + (flow ? "vec2(0.42,0.2)" : "0.15") + "; " +
        (flow ? "p.y -= uTime*0.42; " : "p += vec2(uTime*0.02, sin(uTime*0.05)*0.4); ") +
        "p += 0.35*vec2(nz(p*2.3+uTime*0.06), nz(p*2.3+9.0-uTime*0.05)); vec2 v = vo(p); float e = v.y - v.x;\n" +
        "float n = nz(vP*0.055 + uTime*0.03)*0.65 + nz(vP*0.6)*0.35; float cr = smoothstep(0.05, 0.05 + 0.34*n + " + (flow ? "0.3" : "0.12") + ", e);\n" +
        "vec3 hot = mix(vec3(1.0,0.30,0.03), vec3(1.0,0.78,0.22), smoothstep(0.16,0.0,e)); vec3 crust = mix(vec3(0.34,0.055,0.02), vec3(0.085,0.045,0.05), smoothstep(0.35,0.75,n)*" + (flow ? "0.6" : "1.0") + ");\n" +
        "vec3 c = mix(hot*1.25, crust + vec3(0.5,0.10,0.0)*(1.0-smoothstep(0.1,0.6,e)), cr*" + (flow ? "0.75" : "0.93") + "); c += vec3(0.32,0.09,0.0)*(0.5+0.5*sin(uTime*1.3 + n*12.0))*(1.0-cr*0.6);\n" +
        "gl_FragColor = vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n#include <fog_fragment>\n}",
    });
  }
  /** Oberfläche der Lava an dieser Stelle, sonst -1e9 */
  function lavaAt(x, z) {
    if (lakeDist(x, z) < 1) return LY;
    var dv = Math.hypot(x - VC[0], z - VC[1]);
    if (dv > 27 && dv < 36 && !(z > VC[1] && Math.abs(x) < 8.2)) return MY;
    if (Math.hypot(x - POOL[0], z - POOL[1]) < POOL[2] + 1.5) return 10.2;
    if (dv < 122 && dv > 36 && flowDist(x, z) < 0.4) return Z.h(x, z) + 0.85;
    return -1e9;
  }
  Vu.lavaAt = function (x, z) {
    return lavaAt(x - OX, z - OZ);
  };
  function ribbon(f, mat) {
    var pts = f.p.map(function (q) {
      return new T.Vector3(q[0], 0, q[1]);
    });
    var L = 0;
    var ps = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var n = Math.max(1, Math.round(pts[i].distanceTo(pts[i + 1]) / 2.5));
      for (var k = 0; k < n; k++) ps.push(pts[i].clone().lerp(pts[i + 1], k / n));
    }
    ps.push(pts[pts.length - 1]);
    var pos = [];
    var uv = [];
    var idx = [];
    var W = 4;
    ps.forEach(function (p, i) {
      var a = ps[Math.max(0, i - 1)];
      var b = ps[Math.min(ps.length - 1, i + 1)];
      var dx = b.x - a.x;
      var dz = b.z - a.z;
      var l = Math.hypot(dx, dz) || 1;
      if (i) L += p.distanceTo(ps[i - 1]);
      var mid = Z.h(p.x, p.z);
      for (var j = 0; j <= W; j++) {
        var o = (j / W - 0.5) * 2 * (f.w + 1.6);
        var x = p.x + (-dz / l) * o;
        var z = p.z + (dx / l) * o;
        pos.push(x + OX, Math.max(mid + 0.9, Math.min(Z.h(x, z) + 0.75, mid + 2.2)) - Math.abs(j / W - 0.5) * 0.5, z + OZ);
        uv.push(o, L);
        if (i && j) {
          var q = i * (W + 1) + j;
          idx.push(q, q - 1, q - W - 2, q, q - W - 2, q - W - 1);
        }
      }
    });
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    mat.side = T.DoubleSide;
    Z.group.add(new T.Mesh(g, mat));
  }
  function lava() {
    var m = lavaMat(false);
    function flat(geo, x, y, z) {
      geo.rotateX(-Math.PI / 2);
      var o = new T.Mesh(geo, m);
      o.position.set(x + OX, y, z + OZ);
      Z.group.add(o);
    }
    flat(new T.CircleGeometry(56, 40), LC[0], LY, LC[1]);
    flat(new T.RingGeometry(26, 38, 48, 1), VC[0], MY, VC[1]);
    flat(new T.CircleGeometry(POOL[2] + 4, 20), POOL[0], 10.2, POOL[1]);
    var f = lavaMat(true);
    FLOWS.forEach(function (q) {
      ribbon(q, f);
    });
  }

  // ------------------------------------------------------------------
  // Lava berührt: hochhüpfen, kurz qualmen, zurück ans Ufer
  // ------------------------------------------------------------------
  var safe = null;
  var burn = 0;
  var safeT = 0;
  function tickLava(dt) {
    var pl = X.player;
    var P = pl.p;
    var x = P.x - OX;
    var z = P.z - OZ;
    if (burn > 0) {
      burn -= dt;
      if (Math.random() < dt * 40) Pl.puff({ x: P.x, y: P.y + 1, z: P.z, vy: 5, s: 0.8, s2: 2.4, life: 0.6, c: [0.25, 0.2, 0.2], a: 0.6, drag: 1 });
      if (burn > 0) return;
      if (safe) {
        P.set(safe.x, safe.y + 0.3, safe.z);
        pl.v.set(0, 0, 0);
        Z.lx = undefined;
        Z.near(P);
        Pl.dust(10, P.x, P.y, P.z, 7, 1.4);
        sfx("whoosh", 0.4);
      }
      return;
    }
    if (Pl.mode() || Pl.busy()) return;
    var ly = lavaAt(x, z);
    if (P.y < ly + 0.15) {
      burn = 0.62;
      pl.v.set(pl.v.x * 0.3, 46, pl.v.z * 0.3);
      pl.onGround = false;
      X.cam.shake = 0.5;
      sfx("fire", 0.7);
      sfx("boing", 0.4);
      Pl.sparkle(22, P.x, P.y + 1, P.z, [1, 0.5, 0.1], 13, 1.2);
      Br.pop(P.x, P.y + 6, P.z, ["🔥 Autsch!", "🔥 Heiß, heiß!", "🔥 Popo verbrannt!"][Math.floor(Math.random() * 3)], "crit");
      if (Br.me.hp > 14) Br.hurt(8, 0, 0, { name: "Die Lava" });
      if (run) stopRun(true);
      dropEggs();
      return;
    }
    safeT -= dt;
    if (safeT > 0 || !pl.onGround) return;
    safeT = 0.2;
    if (run || Math.abs(P.y - Z.floor(P.x, P.z)) > 0.6) return;
    for (var i = 0; i < 8; i++) if (lavaAt(x + Math.sin(i * 0.785) * 1.8, z + Math.cos(i * 0.785) * 1.8) > P.y - 6) return;
    safe = { x: P.x, y: P.y, z: P.z };
  }

  // ------------------------------------------------------------------
  // "Der Boden ist Lava!" - Steine, die versinken
  // ------------------------------------------------------------------
  var STONES = [[-63, 27], [-69, 24], [-75, 28], [-80, 22], [-86, 18], [-92, 22], [-97, 28], [-103, 33], [-110, 31], [-116, 26], [-121, 20], [-127, 23], [-132, 29], [-138, 32], [-144, 28]];
  var stones = [];
  var run = null; // { t }
  var START = [-59, 28];
  var GOAL = [-158, 27];
  function buildStones() {
    STONES.forEach(function (p, i) {
      var g = Pl.model("dStein");
      var s = 1.18;
      var y = LY + 2 + (i % 3) * 0.25;
      g.position.set(p[0] + OX, y, p[1] + OZ);
      g.scale.setScalar(s);
      g.rotation.y = i * 1.9;
      g.userData.live = true;
      Z.group.add(g);
      var r = 1.55 * s;
      var so = Z.solid(p[0] - r, y - 1.4, p[1] - r, p[0] + r, y, p[1] + r, { noRay: true });
      stones.push({ g: g, so: so, y: y, x: p[0] + OX, z: p[1] + OZ, r: r, t: 0, k: 0, i: i });
    });
    z0flag(START, 0x2ec27a);
    z0flag(GOAL, 0xffc21a);
  }
  function z0flag(p, col) {
    var y = Z.h(p[0], p[1]);
    [-3.4, 3.4].forEach(function (o) {
      Z.model("dFackel", p[0], p[1] + o, 0, 1);
      Z.solid(p[0] - 0.3, y, p[1] + o - 0.3, p[0] + 0.3, y + 5, p[1] + o + 0.3, { noRay: true });
      Zs.flame(Z.group, p[0] + OX, y + 4.9, p[1] + o + OZ, 0.55);
    });
    var b = new T.Mesh(new T.BoxGeometry(0.16, 1.5, 6.6), new T.MeshStandardMaterial({ color: col, roughness: 0.8 }));
    b.position.set(p[0] + OX, y + 6.9, p[1] + OZ);
    [-3.4, 3.4].forEach(function (o) {
      var c = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 3.4, 6), new T.MeshStandardMaterial({ color: 0x7a5030, roughness: 0.9 }));
      c.position.set(p[0] + OX, y + 6, p[1] + o + OZ);
      Z.group.add(c);
    });
    Z.group.add(b);
  }
  function stopRun(fail) {
    if (!run) return;
    var t = Math.round(run.t * 10) / 10;
    run = null;
    if (hud) hud.hidden = true;
    if (fail) return;
    var d = Vu.data();
    var rec = !d.Best || t < d.Best;
    if (rec) d.Best = t;
    d.Runs++;
    sfx("fanfare", 0.7);
    IM.UI.confetti(rec ? 90 : 50);
    IM.UI.toast("🌋 Geschafft in " + String(t).replace(".", ",") + " s" + (rec ? " · 🏆 Rekord!" : " · Rekord " + String(d.Best).replace(".", ",") + " s") + " +" + IM.Extra.pay(70 * Pl.fair("lavalauf", 90)), "gold");
    IM.Extra.xp(6);
    story("use", "lavalauf");
    G.save();
  }
  var hud = null;
  function tickStones(dt, clock, P) {
    var on = null;
    var pl = X.player;
    for (var i = 0; i < stones.length; i++) {
      var s = stones[i];
      var here = burn <= 0 && Math.abs(P.x - s.x) < s.r + 0.6 && Math.abs(P.z - s.z) < s.r + 0.6 && P.y > s.so.y1 - 0.5 && P.y < s.so.y1 + 0.6 && pl.onGround;
      if (here) {
        on = s;
        if (!s.t) sfx("tick", 0.5);
        s.t += dt;
      } else if (s.t > 0) s.t = Math.max(0, s.t > 0.9 ? s.t + dt * 0.8 : s.t - dt);
      // nach kurzem Zittern sinkt der Stein, dann taucht er wieder auf
      var k = S(0.9, 2.1, s.t);
      if (s.t > 4.2) {
        s.t = 0;
        k = 0;
      }
      s.k += (k - s.k) * Math.min(1, dt * (k < s.k ? 4 : 10));
      var y = s.y - s.k * 4.4 + Math.sin(clock * 1.4 + i) * 0.06;
      s.so.y1 = y;
      s.so.y0 = y - 1.4;
      s.g.position.y = y;
      var z = s.t > 0.35 && s.t < 0.95 ? 0.07 : 0;
      s.g.position.x = s.x + Math.sin(clock * 60 + i) * z;
      s.g.rotation.x = Math.sin(clock * 47) * z * 0.5;
      if (here && Math.random() < dt * 9) Pl.puff({ x: s.x + (Math.random() - 0.5) * 4, y: LY + 0.5, z: s.z + (Math.random() - 0.5) * 4, vy: 5, s: 0.5, s2: 0.1, life: 0.8, c: [1, 0.6, 0.15], add: true, kind: 1 });
    }
    if (on && !run && on.i < 2) {
      run = { t: 0, last: 0 };
      sfx("go", 0.6);
      IM.UI.toast("🌋 Der Boden ist Lava! Bleib nicht stehen!", "info");
    }
    if (!run) return;
    run.t += dt;
    if (!hud) {
      hud = root.document.createElement("div");
      hud.className = "vu-timer";
      root.document.getElementById("app").appendChild(hud);
    }
    hud.hidden = false;
    var tx = "🌋 " + run.t.toFixed(1).replace(".", ",") + " s";
    if (hud.textContent !== tx) hud.textContent = tx;
    if (on) run.last = on.i;
    else if (pl.onGround) {
      if (P.x < GOAL[0] + OX + 13 && Math.abs(P.z - GOAL[1] - OZ) < 16) stopRun(false);
      else if (P.x > START[0] + OX - 2 || run.t > 90) stopRun(true);
    }
    if (run && run.t > 120) stopRun(true);
  }

  // ------------------------------------------------------------------
  // Geysire
  // ------------------------------------------------------------------
  var GEYS = [[84, 6, 92, 0], [98, -10, 96, 2.4], [112, -22, 116, 4.8]];
  var geys = [];
  var spoutMat = null;
  function buildGeysers() {
    spoutMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { uTime: X.time },
      vertexShader: "varying vec2 vU; uniform float uTime; void main(){ vU=uv; vec3 p=position; p.xz *= 1.0 + 0.14*sin(uTime*17.0+p.y*3.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
      fragmentShader: "varying vec2 vU; uniform float uTime; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ float a=n(vec2(vU.x*12.0, vU.y*5.0-uTime*5.0))*0.6+n(vec2(vU.x*24.0,vU.y*14.0-uTime*9.0))*0.4; float k=smoothstep(0.25,0.7,a+0.25*(1.0-vU.y)); gl_FragColor=vec4(mix(vec3(0.45,0.85,0.95),vec3(1.0),k),(0.35+0.6*k)*smoothstep(1.0,0.55,vU.y)); }",
    });
    GEYS.forEach(function (p, i) {
      Z.model("dGeysir", p[0], p[1], i, 0.9);
      var y = Z.h(p[0], p[1]);
      var g = new T.Mesh(new T.CylinderGeometry(1.9, 0.95, 1, 16, 8, true), spoutMat);
      g.geometry.translate(0, 0.5, 0);
      g.position.set(p[0] + OX, y + 0.6, p[1] + OZ);
      g.userData.live = true;
      g.visible = false;
      g.renderOrder = 3;
      Z.group.add(g);
      geys.push({ x: p[0] + OX, y: y, z: p[1] + OZ, pow: p[2], off: p[3], g: g, st: 0, big: i === 2 });
      X.addLabel("wl-base", "<b>💨 " + (i === 2 ? "Riesen-Geysir" : "Geysir") + "</b>", p[0] + OX, y + 7, p[1] + OZ, 46);
    });
  }
  var carry = 0; // so lange trägt der Riesen-Geysir einen Richtung Plateau
  function tickGeysers(dt, clock, P) {
    var pl = X.player;
    if (carry > 0) {
      carry -= dt;
      var cx = PLAT[0] + OX - P.x;
      var cz = PLAT[1] + OZ - P.z;
      var cd = Math.hypot(cx, cz);
      if ((pl.onGround && carry < 2.3) || cd < 5) carry = 0;
      else {
        pl.v.x = (cx / cd) * 25;
        pl.v.z = (cz / cd) * 25;
      }
    }
    geys.forEach(function (o) {
      var t = (clock + o.off) % 6.5;
      var d = Math.hypot(P.x - o.x, P.z - o.z);
      // steht man drauf, geht es gleich los statt lange zu warten
      if (d < 3.4 && pl.onGround && P.y < o.y + 3 && t > 1.7 && t < 5.2 && !o.soon) o.soon = 1.15;
      if (o.soon) {
        o.soon -= dt;
        t = o.soon > 0 ? 5.6 : 0;
        if (o.soon <= 0) {
          o.soon = 0;
          o.now = 1.5;
        }
      }
      if (o.now > 0) {
        o.now -= dt;
        t = 1.5 - o.now;
      }
      var on = t < 1.5;
      var hot = t > 5.3;
      if (d > 130) {
        o.g.visible = false;
        o.on = on;
        return;
      }
      if (on && !o.on) {
        if (d < 60) sfx("splash", 0.5 * (1 - d / 70));
        Pl.dust(14, o.x, o.y + 1, o.z, 9, 1.6, 4);
      }
      o.on = on;
      var h = on ? Math.sin(Math.min(1, t / 0.35) * 1.57) * (o.big ? 30 : 20) * (t > 1.1 ? Math.max(0.02, (1.5 - t) / 0.4) : 1) : 0.02;
      o.g.visible = on;
      o.g.scale.set(1, h, 1);
      if (hot && Math.random() < dt * 30) Pl.puff({ x: o.x + (Math.random() - 0.5) * 2, y: o.y + 1.4, z: o.z + (Math.random() - 0.5) * 2, vy: 6, s: 0.6, s2: 2, life: 0.8, c: [0.9, 1, 1], a: 0.5, drag: 1 });
      if (on && Math.random() < dt * 40) Pl.puff({ x: o.x + (Math.random() - 0.5) * 3, y: o.y + h * (0.6 + Math.random() * 0.4), z: o.z + (Math.random() - 0.5) * 3, vy: 3, s: 1.6, s2: 4.5, life: 1.1, c: [0.94, 1, 1], a: 0.42, drag: 1.4 });
      if (!on || t > 1.0 || Pl.mode() || Pl.busy() || d > 3.1 || P.y > o.y + 6) return;
      if (o.shot && clock - o.shot < 1.6) return;
      o.shot = clock;
      Pl.dismount(true);
      pl.onGround = false;
      pl.p.y = Math.max(P.y, o.y + 1.6);
      pl.v.y = o.pow;
      if (o.big) {
        var a = Math.atan2(PLAT[0] + OX - P.x, PLAT[1] + OZ - P.z);
        pl.v.x = Math.sin(a) * 24;
        pl.v.z = Math.cos(a) * 24;
        X.cam.yaw = a + Math.PI;
        carry = 2.6;
      }
      sfx("bigwhoosh", 0.7);
      X.cam.shake = 0.4;
      Pl.sparkle(20, P.x, P.y + 1, P.z, [0.6, 0.95, 1], 12, 1);
      IM.Extra.count("boing");
      story("use", "geysir");
      if (!Pl.seen("geysir")) {
        Pl.note("geysir");
        IM.UI.toast(touch() ? "💨 Hui! ⤒ gedrückt halten = gleiten. Der große Geysir bringt dich aufs Plateau!" : "💨 Hui! Leertaste gedrückt halten = gleiten. Der große Geysir bringt dich aufs Plateau!", "gold");
      }
    });
  }

  // ------------------------------------------------------------------
  // Dinos
  // ------------------------------------------------------------------
  /** Figur aus Teilen; K: head, jaw, tail, legs, wings, neck */
  function dino(kind) {
    var g = new T.Group();
    var K = { b: new T.Group(), legs: [], wings: [] };
    g.add(K.b);
    function part(name, p, x, y, z, sx) {
      var m = Pl.model(name);
      m.position.set(x, y, z);
      if (sx) m.scale.x = sx;
      (p || K.b).add(m);
      return m;
    }
    var two = [1, -1];
    if (kind === "rex" || kind === "magmarex") {
      var n = kind === "rex" ? "dRex" : "dMag";
      part(n + "Body", 0, 0, 0, 0);
      K.head = part(n + "Head", 0, 0, 7.9, 2.9);
      K.jaw = part(n + "Jaw", K.head, 0, 0.05, 0.1);
      K.tail = part(n + "Tail", 0, 0, 4.6, -3.2);
      two.forEach(function (s) {
        K.legs.push(part(n + "Leg", g, 1.35 * s, 4.5, -0.4, s));
      });
      K.y = 4.5;
    } else if (kind === "tri") {
      part("dTriBody", 0, 0, 0, 0);
      K.head = part("dTriHead", 0, 0, 3.7, 2.3);
      [[1, 1.4], [-1, 1.4], [1, -1.6], [-1, -1.6]].forEach(function (q) {
        K.legs.push(part("dTriLeg", g, q[0] * 1.05, 2.3, q[1], q[0]));
      });
    } else if (kind === "bra") {
      part("dBraBody", 0, 0, 0, 0);
      K.neck = part("dBraNeck", 0, 0, 11.2, 5);
      K.tail = part("dBraTail", 0, 0, 9, -5);
      [[1, 3], [-1, 3], [1, -3], [-1, -3]].forEach(function (q) {
        K.legs.push(part("dBraLeg", g, q[0] * 2.3, 8, q[1], q[0]));
      });
    } else if (kind === "pter") {
      part("dPteBody", 0, 0, 0, 0);
      two.forEach(function (s) {
        K.wings.push(part("dPteWing", 0, 0.5 * s, 0.8, 0.2, s));
      });
    } else {
      part("dRapBody", 0, 0, 0, 0);
      two.forEach(function (s) {
        K.legs.push(part("dRapLeg", g, 0.6 * s, 1.95, -0.2, s));
      });
    }
    g.traverse(function (o) {
      o.userData.live = true;
      if (o.isMesh) o.castShadow = X.Q >= 1;
    });
    g.userData.K = K;
    return g;
  }
  Vu.figure = function (kind) {
    X = X || Pl.X;
    T = T || X.THREE;
    return dino(kind || "magmarex");
  };
  /** Beine und Wippen: ph = Schrittphase, run 0..1 */
  function legs(K, ph, run, big) {
    var A = (big ? 0.42 : 0.75) * run;
    var s = Math.sin(ph) * A;
    if (K.legs.length === 4) {
      K.legs[0].rotation.x = s;
      K.legs[1].rotation.x = -s;
      K.legs[2].rotation.x = -s;
      K.legs[3].rotation.x = s;
    } else if (K.legs.length === 2) {
      K.legs[0].rotation.x = s;
      K.legs[1].rotation.x = -s;
    }
    K.b.position.y = Math.abs(Math.cos(ph)) * 0.3 * run * (big ? 0.7 : 1);
  }
  Vu.legs = legs;
  var herd = [];
  function buildHerd() {
    // [Art, x, z, Größe, Radius der Runde, Name]
    var L = [
      ["bra", 92, 86, 1, 13, "Lange Lore", "🦕"],
      ["bra", 134, 46, 0.62, 9, "Kleine Lore", "🦕"],
      ["tri", 80, 58, 1, 8, "Hubert", "🦏"],
      ["tri", 112, 40, 0.8, 7, "Horni", "🦏"],
      ["tri", 116, 100, 0.55, 5, "Mini-Horni", "🦏"],
      ["rex", 142, 76, 0.42, 6, "Rexi", "🦖"],
    ];
    L.forEach(function (q, i) {
      if (X.Q <= 0 && (i === 1 || i === 3)) return;
      var g = dino(q[0]);
      g.scale.setScalar(q[3]);
      Z.group.add(g);
      var hi = { bra: 27, tri: 6.6, rex: 10 }[q[0]] * q[3];
      var lab = X.addLabel("wl-base", "<b>" + q[6] + " " + q[5] + "</b>", q[1] + OX, Z.h(q[1], q[2]) + hi + 1.5, q[2] + OZ, 60);
      herd.push({ kind: q[0], g: g, K: g.userData.K, cx: q[1], cz: q[2], x: q[1] + q[4], z: q[2], s: q[3], R: q[4], a: i * 1.3, sp: { bra: 2.1, tri: 3, rex: 6 }[q[0]], st: "eat", t: 2 + i, ph: i, run: 0, name: q[5], icon: q[6], hi: hi, lab: lab, i: i, happy: 0, r: { bra: 6, tri: 2.6, rex: 1.6 }[q[0]] * q[3] });
    });
  }
  function pet(h) {
    var p = h.g.position;
    h.happy = 2.6;
    h.st = "eat";
    h.t = 3;
    sfx(h.kind === "tri" ? "oink" : "roar", 0.4);
    Pl.sparkle(14, p.x, p.y + h.hi * 0.8, p.z, [1, 0.45, 0.6], 7, 1);
    Br.pop(p.x, p.y + h.hi + 1, p.z, "❤️ +" + IM.Extra.pay(10 * Pl.fair("pet" + h.i, 60)), "gold");
    story("use", "streicheln");
  }
  function tickHerd(dt, clock, P) {
    for (var i = 0; i < herd.length; i++) {
      var h = herd[i];
      var g = h.g;
      var d = Math.hypot(P.x - h.x - OX, P.z - h.z - OZ);
      g.visible = d < 210;
      if (!g.visible) continue;
      h.t -= dt;
      h.happy = Math.max(0, h.happy - dt);
      if (h.t <= 0) {
        h.st = h.st === "eat" ? "go" : "eat";
        h.t = h.st === "eat" ? 4 + Math.random() * 6 : 5 + Math.random() * 6;
        h.a += h.st === "go" ? 0.9 + Math.random() : 0;
      }
      var go = h.st === "go" && d > h.r + 3 && h.happy <= 0;
      var tx = h.cx + Math.cos(h.a) * h.R;
      var tz = h.cz + Math.sin(h.a) * h.R;
      var td = Math.hypot(tx - h.x, tz - h.z);
      if (go && td < 1) h.a += 0.8;
      h.run += ((go ? 1 : 0) - h.run) * Math.min(1, dt * 3);
      var want = go ? Math.atan2(tx - h.x, tz - h.z) : d < 20 && h.kind !== "bra" ? Math.atan2(P.x - h.x - OX, P.z - h.z - OZ) : g.rotation.y;
      var q = want - g.rotation.y;
      g.rotation.y += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 1.6);
      if (go) {
        h.x += Math.sin(g.rotation.y) * h.sp * dt * h.run;
        h.z += Math.cos(g.rotation.y) * h.sp * dt * h.run;
      }
      // nicht durch den Spieler laufen
      if (d < h.r + 0.9 && P.y < g.position.y + 5 && !Pl.mode()) {
        var k = (h.r + 0.9 - d) / (d || 1);
        P.x += (P.x - h.x - OX) * k;
        P.z += (P.z - h.z - OZ) * k;
      }
      h.ph += dt * (h.kind === "bra" ? 1.7 : h.kind === "tri" ? 3.6 : 7) * h.run;
      var y = Z.h(h.x, h.z);
      g.position.set(h.x + OX, y + (h.happy > 0 && h.kind !== "bra" ? Math.abs(Math.sin(clock * 9)) * 0.9 : 0), h.z + OZ);
      h.lab.pos.set(g.position.x, y + h.hi + 1.5, g.position.z);
      legs(h.K, h.ph, h.run, h.kind === "bra");
      var eat = h.st === "eat" && h.happy <= 0 ? 1 : 0;
      h.eat = (h.eat || 0) + (eat - (h.eat || 0)) * Math.min(1, dt * 1.3);
      if (h.K.neck) {
        h.K.neck.rotation.x = h.eat * (0.55 + 0.1 * Math.sin(clock * 1.3)) + Math.sin(clock * 0.6 + i) * 0.04 - (h.happy > 0 ? 0.12 : 0);
        h.K.neck.rotation.y = Math.sin(clock * 0.4 + i) * 0.22;
        h.K.tail.rotation.y = Math.sin(clock * 0.8 + i) * 0.16;
      } else if (h.K.head) {
        h.K.head.rotation.x = h.kind === "tri" ? h.eat * (0.32 + 0.09 * Math.sin(clock * 5)) : Math.sin(clock * 2 + i) * 0.08;
        h.K.head.rotation.y = Math.sin(clock * 0.7 + i) * 0.25;
        if (h.K.jaw) h.K.jaw.rotation.x = 0.12 + (h.happy > 0 ? 0.35 * Math.abs(Math.sin(clock * 9)) : 0.08 * Math.sin(clock * 3));
        if (h.K.tail) h.K.tail.rotation.y = Math.sin(clock * (h.happy > 0 ? 14 : 2.2) + i) * 0.3;
      }
    }
  }

  // ------------------------------------------------------------------
  // Flugsaurier: kreisen am Himmel, einer wartet auf dem Plateau
  // ------------------------------------------------------------------
  var birds = [];
  var ptero = null; // der zum Mitfliegen
  function wings(K, a) {
    K.wings[0].rotation.z = a;
    K.wings[1].rotation.z = -a;
  }
  function buildBirds() {
    for (var i = 0; i < (X.Q <= 0 ? 2 : 4); i++) {
      var g = dino("pter");
      g.scale.setScalar(1.5 + (i % 2) * 0.7);
      Z.group.add(g);
      birds.push({ g: g, K: g.userData.K, R: 60 + i * 17, y: 84 + i * 9, sp: 0.16 + i * 0.02, p: i * 1.9, cx: i % 2 ? 50 : 0, cz: i % 2 ? -20 : -80 });
    }
    var p = dino("pter");
    p.scale.setScalar(2.1);
    p.position.set(PLAT[0] + 4 + OX, PLAT[2] + 0.5, PLAT[1] - 5 + OZ);
    p.rotation.y = -0.7;
    Z.group.add(p);
    ptero = { g: p, K: p.userData.K, x: p.position.x, y: p.position.y, z: p.position.z, ry: -0.7, away: false };
    X.addLabel("wl-base", "<b>🪽 Fluffi</b>", ptero.x, ptero.y + 6.5, ptero.z, 70);
    Z.prompts.push(function (P) {
      var d = Math.hypot(P.x - ptero.x, P.z - ptero.z);
      return d < 8.5 && P.y > PLAT[2] - 3 && !ptero.away ? { id: "fluffi", action: "Losfliegen", object: "🪽 Rundflug", hold: 0, x: ptero.x, y: ptero.y + 5, z: ptero.z, d: d, run: startFly } : null;
    });
  }
  function tickBirds(dt, clock) {
    birds.forEach(function (b, i) {
      var a = b.p + clock * b.sp;
      b.g.position.set(b.cx + Math.sin(a) * b.R + OX, b.y + Math.sin(clock * 0.5 + i) * 5, b.cz + Math.cos(a) * b.R + OZ);
      b.g.rotation.set(0, a + Math.PI / 2, 0.28, "YXZ");
      wings(b.K, Math.sin(clock * 5 + i) * (Math.sin(clock * 0.7 + i) > 0 ? 0.55 : 0.1) + 0.08);
    });
    if (!ptero.away) {
      ptero.g.position.set(ptero.x, ptero.y + Math.sin(clock * 2) * 0.06, ptero.z);
      ptero.g.rotation.set(0, ptero.ry, 0);
      wings(ptero.K, -0.75 + Math.sin(clock * 2) * 0.06 + (Math.sin(clock * 0.45) > 0.93 ? Math.sin(clock * 16) * 0.6 : 0));
    }
  }
  // Rundflug: feste Strecke, mit dem Joystick weicht man zu den Ringen aus
  var ROUTE = [[142, 56, -58], [120, 62, -8], [104, 40, 40], [100, 30, 84], [56, 34, 118], [10, 26, 96], [-34, 30, 66], [-84, 24, 44], [-124, 26, 14], [-116, 44, -38], [-78, 70, -92], [-30, 88, -136], [34, 84, -128], [44, 72, -84], [10, 66, -62], [-6, 44, -8], [-14, 26, 46], [-30, 18, 88]];
  var curve = null;
  var rings = [];
  var ringMat = null;
  function buildRings() {
    curve = new T.CatmullRomCurve3(ROUTE.map(function (p) {
      return new T.Vector3(p[0] + OX, p[1], p[2] + OZ);
    }));
    ringMat = new T.MeshBasicMaterial({ color: 0xffb02a });
    var g = new T.TorusGeometry(4.2, 0.38, 10, 30);
    for (var i = 0; i < 12; i++) {
      var u = 0.07 + (i / 11) * 0.84;
      var m = new T.Mesh(g, ringMat);
      m.userData.live = true;
      m.visible = false;
      Z.group.add(m);
      rings.push({ u: u, m: m, ox: Math.sin(i * 2.4) * 7, oy: Math.cos(i * 1.7) * 4, got: false });
    }
  }
  function frame(u, o) {
    curve.getPointAt(clamp(u, 0, 1), o.p);
    curve.getTangentAt(clamp(u, 0, 1), o.t);
    o.yaw = Math.atan2(o.t.x, o.t.z);
    o.rx = Math.cos(o.yaw);
    o.rz = -Math.sin(o.yaw);
  }
  function startFly() {
    if (Pl.mode() || Pl.busy() || !Z) return;
    if (Br.dropCarry) Br.dropCarry("fly");
    dropEggs();
    var pl = X.player;
    var F = { p: new T.Vector3(), t: new T.Vector3() };
    var len = curve.getLength();
    var st = { s: 0, ox: 0, oy: 0, vx: 0, vy: 0, t: 0, got: 0, bank: 0 };
    var cam = new T.Vector3();
    var look = new T.Vector3();
    var first = true;
    ptero.away = true;
    rings.forEach(function (r) {
      frame(r.u, F);
      r.got = false;
      r.m.visible = true;
      r.m.position.set(F.p.x + F.rx * r.ox, F.p.y + r.oy, F.p.z + F.rz * r.ox);
      r.m.rotation.set(0, F.yaw, 0);
      r.m.scale.setScalar(1);
    });
    sfx("roar", 0.5);
    IM.UI.toast(touch() ? "🪽 Mit dem Joystick durch die Feuerringe steuern!" : "🪽 Mit W A S D durch die Feuerringe steuern!", "gold");
    function end(ok) {
      Pl.setMode(null);
      rings.forEach(function (r) {
        r.m.visible = false;
      });
      ptero.away = false;
      if (!Zs.cur) return;
      pl.p.set(CAMP[0] + 8 + OX, Z.h(CAMP[0] + 8, CAMP[1] - 10) + 1.5, CAMP[1] - 10 + OZ);
      pl.v.set(0, 14, 0);
      Z.lx = undefined;
      Z.near(pl.p);
      X.cam.yaw = 0;
      X.cam.pitch = 0.2;
      if (!ok) return;
      var d = Vu.data();
      d.Fly++;
      var rec = st.got > d.Rings;
      if (rec) d.Rings = st.got;
      sfx("fanfare", 0.7);
      IM.UI.confetti(40 + st.got * 5);
      IM.UI.toast("🪽 Gelandet! ⭕ " + st.got + "/12 Ringe" + (rec ? " · 🏆 Rekord!" : "") + " +" + IM.Extra.pay((25 + st.got * 5) * Pl.fair("fluffi", 60)), "gold");
      IM.Extra.xp(3 + Math.floor(st.got / 3));
      story("use", "rundflug");
      G.save();
    }
    Pl.setMode({
      id: "fluffi",
      clean: true,
      pose: function () {
        return { mode: "coaster", t: 0.2 };
      },
      rot: function (M) {
        M.position.set(pl.p.x, pl.p.y, pl.p.z);
        M.rotation.order = "YXZ";
        M.rotation.set(ptero.g.rotation.x, ptero.g.rotation.y, ptero.g.rotation.z);
      },
      abort: function () {
        end(false);
      },
      step: function (dt) {
        if (Zs.cur !== Z) return end(false);
        st.t += dt;
        var mv = IM.World.readMove();
        var v = 15 + 13 * S(0, 2, st.t);
        st.s += v * dt;
        var u = st.s / len;
        st.vx += (-mv.s * 17 - st.vx) * Math.min(1, dt * 5);
        st.vy += (mv.f * 12 - st.vy) * Math.min(1, dt * 5);
        var free = S(0, 0.04, u) * S(1, 0.93, u);
        st.ox = clamp(st.ox + st.vx * dt, -12, 12) * (free < 1 ? 1 - (1 - free) * dt * 4 : 1);
        st.oy = clamp(st.oy + st.vy * dt, -7, 8) * (free < 1 ? 1 - (1 - free) * dt * 4 : 1);
        frame(u, F);
        var x = F.p.x + F.rx * st.ox;
        var y = F.p.y + st.oy;
        var z = F.p.z + F.rz * st.ox;
        y = Math.max(y, Z.floor(x, z) + 5);
        var g = ptero.g;
        st.bank += (-st.vx * 0.035 - st.bank) * Math.min(1, dt * 5);
        g.position.set(x, y, z);
        g.rotation.order = "YXZ";
        g.rotation.set(-F.t.y * 0.8 - st.vy * 0.015, F.yaw, st.bank);
        wings(ptero.K, Math.sin(st.t * (F.t.y > 0.05 ? 11 : 6)) * (F.t.y > -0.1 ? 0.6 : 0.16) + 0.05);
        pl.p.set(x, y + 1.35, z);
        pl.v.set(0, 0, 0);
        pl.onGround = false;
        pl.face = F.yaw;
        var tw = 1 + Math.sin(st.t * 6) * 0.06;
        for (var i = 0; i < rings.length; i++) {
          var r = rings[i];
          if (r.got) {
            r.m.scale.multiplyScalar(1 + dt * 3);
            if (r.m.scale.x > 2.2) r.m.visible = false;
            continue;
          }
          r.m.scale.setScalar(tw);
          if (r.m.position.distanceToSquared(pl.p) < 32) {
            r.got = true;
            st.got++;
            sfx("sparkle", 0.6);
            sfx("coins", 0.35);
            Pl.sparkle(24, r.m.position.x, r.m.position.y, r.m.position.z, [1, 0.7, 0.2], 16, 1.4);
            Br.pop(x, y + 5, z, "⭕ " + st.got, "gold");
          }
        }
        if (Math.random() < dt * 20) Pl.puff({ x: x + F.rx * 5 * (Math.random() > 0.5 ? 1 : -1), y: y + 1, z: z, s: 0.5, s2: 1.4, life: 0.5, c: [1, 1, 1], a: 0.3, drag: 1 });
        if (u >= 1) end(true);
      },
      cam: function (camera, dt, setFov, b0) {
        var s = Math.sin(F.yaw);
        var c = Math.cos(F.yaw);
        cam.set(pl.p.x - s * 16, pl.p.y + 5.5, pl.p.z - c * 16);
        look.set(pl.p.x + s * 14, pl.p.y + 0.5 + F.t.y * 10, pl.p.z + c * 14);
        if (first) camera.position.copy(cam);
        first = false;
        camera.position.lerp(cam, Math.min(1, dt * 6));
        var f = Z.floor(camera.position.x, camera.position.z) + 2;
        if (camera.position.y < f) camera.position.y = f;
        camera.lookAt(look);
        setFov(b0 + 12);
        return true;
      },
    });
  }

  // ------------------------------------------------------------------
  // Dino-Eier: auf dem Kopf stapeln und ins Nest bringen
  // ------------------------------------------------------------------
  var EGGS = [[40, 74], [-22, 58], [70, 100], [52, 26], [-66, 60], [150, 20]];
  var eggs = [];
  var stack = []; // Eier auf dem Kopf
  var babies = [];
  var nestEggs = [];
  function buildEggs() {
    Z.model("dNest", NEST[0], NEST[1], 0, 1.25);
    var y = Z.h(NEST[0], NEST[1]);
    Z.solid(NEST[0] - 3, y - 1, NEST[1] - 3, NEST[0] + 3, y + 1.3, NEST[1] + 3, { noRay: true });
    for (var i = 0; i < 3; i++) {
      var n = Pl.model("dEi");
      n.position.set(NEST[0] + Math.sin(i * 2.1) * 1.7 + OX, y + 0.7, NEST[1] + Math.cos(i * 2.1) * 1.7 + OZ);
      n.scale.setScalar(0.95);
      n.rotation.z = 0.2;
      n.userData.live = true;
      n.visible = false;
      Z.group.add(n);
      nestEggs.push(n);
    }
    EGGS.forEach(function (p, i) {
      var g = Pl.model("dEi");
      var yy = Z.h(p[0], p[1]);
      g.position.set(p[0] + OX, yy - 0.1, p[1] + OZ);
      g.rotation.z = 0.18;
      g.userData.live = true;
      Z.group.add(g);
      eggs.push({ g: g, x: p[0] + OX, y: yy, z: p[1] + OZ, t: 0, i: i });
    });
    Z.prompts.push(function (P) {
      var i;
      for (i = 0; i < eggs.length; i++) {
        var e = eggs[i];
        var d = Math.hypot(P.x - e.x, P.z - e.z);
        if (e.t <= 0 && d < 5 && stack.length < 3) return { id: "ei" + i, action: "Aufheben", object: "🥚 Dino-Ei", hold: 0, x: e.x, y: e.y + 4, z: e.z, d: d, run: takeEgg.bind(null, e) };
      }
      d = Math.hypot(P.x - NEST[0] - OX, P.z - NEST[1] - OZ);
      return stack.length && d < 8 ? { id: "nest", action: "Ins Nest legen", object: "🪺 " + stack.length + (stack.length > 1 ? " Dino-Eier" : " Dino-Ei"), hold: 0, x: NEST[0] + OX, y: y + 5, z: NEST[1] + OZ, d: d - 1, run: layEggs } : null;
    });
  }
  function takeEgg(e) {
    e.t = 1e9;
    e.g.visible = false;
    var g = Pl.model("dEi");
    g.scale.setScalar(0.62);
    X.dynGroup.add(g);
    stack.push({ g: g, e: e, w: 0 });
    sfx("boing", 0.5);
    Pl.sparkle(12, e.x, e.y + 2, e.z, [0.3, 1, 0.8], 8, 0.9);
    IM.UI.toast(stack.length < 3 ? "🥚 " + stack.length + "/3 auf dem Kopf! Bring sie ins Nest. Nicht in die Lava fallen!" : "🥚🥚🥚 Voll! Ab zum Nest auf der Dino-Wiese!", "info");
  }
  function dropEggs() {
    if (!stack.length) return;
    stack.forEach(function (s) {
      X.dynGroup.remove(s.g);
      s.e.t = 0;
      s.e.g.visible = true;
    });
    stack = [];
    sfx("sad", 0.4);
  }
  function layEggs() {
    var n = stack.length;
    var d = Vu.data();
    stack.forEach(function (s) {
      X.dynGroup.remove(s.g);
      s.e.t = 75 + Math.random() * 30;
    });
    stack = [];
    d.Eggs += n;
    for (var i = 0; i < n; i++) nestEggs[i].visible = true;
    sfx("claim", 0.6);
    IM.UI.toast("🪺 " + (n > 1 ? n + " Eier" : "1 Ei") + " im Nest! +" + IM.Extra.pay(22 * n * Pl.fair("nest", 40)), "gold");
    IM.Extra.xp(n * 2);
    story("use", "dinoei", n);
    G.save();
    root.setTimeout(function () {
      if (!Z) return;
      sfx("sparkle", 0.6);
      for (var i = 0; i < n; i++) {
        var p = nestEggs[i].position;
        nestEggs[i].visible = false;
        Pl.sparkle(16, p.x, p.y + 1, p.z, [1, 0.95, 0.7], 10, 1);
        if (Zs.cur === Z) baby(p.x, p.z);
      }
    }, 2600);
  }
  function baby(x, z) {
    if (babies.length > 4) return;
    var g = dino("rap");
    g.scale.setScalar(0.3);
    X.dynGroup.add(g);
    babies.push({ g: g, K: g.userData.K, x: x, z: z, t: 70, ph: 0, i: babies.length, vy: 14, y: Z.floor(x, z) + 1 });
    sfx("cluck", 0.5);
  }
  function tickEggs(dt, clock, P) {
    var i;
    for (i = 0; i < eggs.length; i++) {
      var e = eggs[i];
      if (e.t > 0) {
        if (e.t < 1e8) e.t -= dt;
        if (e.t <= 0) e.g.visible = true;
        continue;
      }
      e.g.rotation.z = 0.18 + (Math.sin(clock * 0.9 + i) > 0.7 ? Math.sin(clock * 22) * 0.09 : 0);
      if (Math.hypot(P.x - e.x, P.z - e.z) < 60 && Math.random() < dt * 1.5) Pl.puff({ x: e.x + Math.random() * 2 - 1, y: e.y + 1 + Math.random() * 2, z: e.z, vy: 1.6, s: 0.9, s2: 0.2, life: 0.8, c: [0.5, 1, 0.85], add: true, kind: 1 });
    }
    // wackeliger Stapel auf dem Kopf
    var pl = X.player;
    for (i = 0; i < stack.length; i++) {
      var s = stack[i];
      var lag = Math.min(1, pl.speed || 0) * (i + 1) * 0.22;
      s.w += (lag - s.w) * Math.min(1, dt * 5);
      s.g.position.set(P.x - Math.sin(pl.face) * s.w + Math.sin(clock * 5 + i) * 0.05 * (i + 1), P.y + 6.1 + i * 1.25, P.z - Math.cos(pl.face) * s.w);
      s.g.rotation.set(-s.w * 0.4, pl.face, Math.sin(clock * 6 + i) * 0.07);
      s.g.visible = !Pl.busy();
    }
    // Küken-Dinos laufen eine Weile hinterher
    for (i = babies.length - 1; i >= 0; i--) {
      var b = babies[i];
      b.t -= dt;
      var a = pl.face + Math.PI + (i - 1) * 0.6;
      var tx = P.x + Math.sin(a) * (4 + i * 0.7);
      var tz = P.z + Math.cos(a) * (4 + i * 0.7);
      var d = Math.hypot(tx - b.x, tz - b.z);
      if (b.t <= 0 || d > 90 || Zs.cur !== Z) {
        Pl.sparkle(8, b.x, b.y + 1, b.z, [1, 0.8, 0.4], 6, 0.8);
        X.dynGroup.remove(b.g);
        babies.splice(i, 1);
        continue;
      }
      var sp = d > 1.2 ? Math.min(26, 5 + d * 2.2) : 0;
      var f = Math.atan2(tx - b.x, tz - b.z);
      if (sp) {
        b.x += Math.sin(f) * sp * dt;
        b.z += Math.cos(f) * sp * dt;
        var q = f - b.g.rotation.y;
        b.g.rotation.y += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 10);
      }
      b.ph += dt * (sp ? 14 : 2);
      legs(b.K, b.ph, sp ? 1 : 0.05);
      var fl = Math.max(Z.floor(b.x, b.z), Vu.lavaAt(b.x, b.z) + 0.2);
      b.vy -= 50 * dt;
      b.y += b.vy * dt;
      if (b.y < fl) {
        b.y = fl;
        b.vy = Math.random() < dt * 0.8 ? 11 : 0;
      }
      b.g.position.set(b.x, b.y, b.z);
    }
  }

  // ------------------------------------------------------------------
  // Feueropale und Truhen
  // ------------------------------------------------------------------
  var OPALS = [[-20, 30], [24, 34], [-52, 2], [-70, -30], [30, 2], [72, -34], [-30, -26], [28, -20], [16, -84], [-15, -112], [-158, 40], [-150, 8], [150, -64], [134, -50], [-84, 74], [60, 76]];
  var opals = [];
  var got = 0;
  function buildOpals() {
    OPALS.forEach(function (p, i) {
      var g = Pl.model("dOpal");
      var y = Z.h(p[0], p[1]);
      g.position.set(p[0] + OX, y + 0.4, p[1] + OZ);
      g.scale.setScalar(1.05);
      g.userData.live = true;
      Z.group.add(g);
      opals.push({ g: g, y: y + 0.4, t: 0, i: i });
    });
  }
  function tickOpals(dt, clock, P) {
    for (var i = 0; i < opals.length; i++) {
      var o = opals[i];
      if (o.t > 0) {
        o.t -= dt;
        if (o.t <= 0) o.g.visible = true;
        continue;
      }
      var p = o.g.position;
      var d = Math.hypot(P.x - p.x, P.z - p.z);
      if (d > 110) continue;
      p.y = o.y + 0.4 + Math.sin(clock * 2 + i) * 0.25;
      o.g.rotation.y = clock * 1.1 + i;
      if (d < 40 && Math.random() < dt * 1.8) Pl.puff({ x: p.x + Math.random() * 2 - 1, y: p.y + Math.random() * 2, z: p.z, vy: 2, s: 0.8, s2: 0.2, life: 0.8, c: [1, 0.6, 0.3], add: true, kind: 1 });
      if (d < 2.9 && Math.abs(P.y - p.y) < 5 && !Pl.mode()) {
        o.t = 80;
        o.g.visible = false;
        got++;
        Pl.sparkle(14, p.x, p.y + 1.4, p.z, [1, 0.5, 0.2], 9, 1);
        sfx("sparkle", 0.5);
        Br.pop(p.x, p.y + 3.4, p.z, "🔶 +" + IM.Extra.pay(12 * Pl.fair("opal" + i, 70)), "gold");
        IM.Extra.xp(1);
        story("collect", "feueropal");
      }
    }
  }
  var chests = [];
  function chest(id, x, z, ry) {
    var o = { id: id, x: x + OX, y: Z.h(x, z), z: z + OZ, t: 0, a: 0 };
    o.g = new T.Group();
    o.g.add(Pl.model("chestGold"));
    o.lid = Pl.model("lidGold");
    o.lid.position.set(0, 2.1, -1.3);
    o.g.add(o.lid);
    o.g.position.set(o.x, o.y, o.z);
    o.g.rotation.y = ry;
    o.g.userData.live = o.lid.userData.live = true;
    Z.group.add(o.g);
    Z.solid(x - 1.8, o.y - 1, z - 1.4, x + 1.8, o.y + 2.4, z + 1.4, { noRay: true });
    chests.push(o);
    Z.prompts.push(function (P) {
      var d = Math.hypot(P.x - o.x, P.z - o.z);
      return o.t <= 0 && d < 6 && Math.abs(P.y - o.y) < 4 ? { id: "vtr" + id, action: "Öffnen", object: "🎁 Dino-Truhe", hold: 0.3, x: o.x, y: o.y + 4, z: o.z, d: d, run: function () {
        o.t = 220;
        sfx("riser", 0.3);
        root.setTimeout(function () {
          sfx("coins", 0.8);
          Pl.sparkle(26, o.x, o.y + 3, o.z, [1, 0.8, 0.3], 12, 1.3);
          IM.UI.toast("🎁 Dino-Truhe! +" + IM.Extra.pay(75 * Pl.fair("vtruhe" + id, 210)), "gold");
          IM.Extra.xp(4);
          story("use", "dinotruhe");
        }, 500);
      } } : null;
    });
  }
  function tickChests(dt) {
    chests.forEach(function (c) {
      c.t = Math.max(0, c.t - dt);
      c.a += ((c.t > 0 ? 1 : 0) - c.a) * Math.min(1, dt * 5);
      c.lid.rotation.x = -1.7 * c.a;
    });
  }

  // ------------------------------------------------------------------
  // Leute
  // ------------------------------------------------------------------
  function lookProf() {
    var L = Mdl.lookFor(64, "Epic", { name: "Paul" });
    L.fem = false;
    L.hair = 0xf4f2ee;
    L.beard = 0xf4f2ee;
    L.hat = "cowboy";
    L.shirt = 0xd8b878;
    L.pants = 0x8a6a42;
    L.glasses = "round";
    L.back = "pack";
    return L;
  }
  function lookMila() {
    var L = Mdl.lookFor(19, "Rare", { name: "Mila" });
    L.fem = true;
    L.hair = 0x3a2418;
    L.hairStyle = "ponytail";
    L.hat = IM.Look && IM.Look.known && IM.Look.known("hat:dino") ? "dino" : "frog";
    L.hatColor = 0x35a86a;
    L.shirt = 0xff8a3a;
    L.pants = 0x3a6ab8;
    return L;
  }
  var NPCS = [
    { id: "professor", name: "Professor Knöchel", icon: "🦴", x: -31, z: 97, ry: 1.2, look: lookProf, say: "Ich suche seit 40 Jahren Knochen. Und jetzt laufen die hier einfach herum!" },
    { id: "mila", name: "Mila", icon: "🦕", x: 119, z: 80, ry: -2.0, look: lookMila, say: "Psst! Die Eier schlafen. Bringst du mir die verlorenen ins Nest?" },
  ];
  var folk = [];
  function leute() {
    NPCS.forEach(function (n) {
      var g = Mdl.human(n.look(), { hi: true });
      var y = Z.h(n.x, n.z);
      if (n.id === "mila") g.scale.multiplyScalar(0.82);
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
  function tickFolk(dt, clock, P) {
    for (var i = 0; i < folk.length; i++) {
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
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  function smokeTex() {
    var c = root.document.createElement("canvas");
    c.width = c.height = 64;
    var k = c.getContext("2d");
    if (!k) return null;
    var g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,.9)");
    g.addColorStop(0.5, "rgba(255,255,255,.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    k.fillStyle = g;
    k.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }
  var smoke = [];
  function buildSmoke() {
    var tx = smokeTex();
    if (!tx) return;
    var n = X.Q <= 0 ? 5 : 11;
    for (var i = 0; i < n; i++) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: tx, color: 0x6a5a60, transparent: true, depthWrite: false, opacity: 0 }));
      s.userData.live = true;
      s.renderOrder = 4;
      Z.group.add(s);
      smoke.push({ s: s, k: i / n, a: i * 2.4 });
    }
    // Feuerschein über dem Krater
    var gl = new T.Sprite(new T.SpriteMaterial({ map: tx, color: 0xff7a20, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.5 }));
    gl.scale.set(120, 62, 1);
    gl.position.set(VC[0] + OX, 72, VC[1] + OZ);
    gl.userData.live = true;
    Z.group.add(gl);
    smoke.glow = gl;
  }
  function tickSmoke(dt, clock) {
    for (var i = 0; i < smoke.length; i++) {
      var o = smoke[i];
      o.k += dt * 0.035;
      if (o.k > 1) o.k -= 1;
      var k = o.k;
      o.s.position.set(VC[0] + OX + Math.sin(o.a) * 9 + k * k * 70, 60 + k * 130, VC[1] + OZ + Math.cos(o.a) * 9 - k * 20);
      var w = 26 + k * 78;
      o.s.scale.set(w, w * 0.85, 1);
      o.s.material.opacity = 0.62 * S(0, 0.12, k) * S(1, 0.5, k);
      o.s.material.color.setHex(k < 0.18 ? 0xa86a4a : 0x6a5c62);
    }
    if (smoke.glow) smoke.glow.material.opacity = 0.34 + 0.1 * Math.sin(clock * 1.7) + 0.05 * Math.sin(clock * 5.3) + (rumble > 0 ? 0.3 : 0);
  }
  // ab und zu grummelt der Vulkan und spuckt Funken
  var rumble = 0;
  var nextRumble = 14;
  function tickRumble(dt, P) {
    nextRumble -= dt;
    if (nextRumble < 0) {
      nextRumble = 24 + Math.random() * 22;
      rumble = 2.4;
      var d = Math.hypot(P.x - VC[0] - OX, P.z - VC[1] - OZ);
      sfx("donner", clamp(0.7 - d / 500, 0.15, 0.6));
      if (!Pl.mode()) X.cam.shake = Math.max(X.cam.shake || 0, d < 130 ? 0.35 : 0.15);
    }
    if (rumble <= 0) return;
    rumble -= dt;
    for (var i = 0; i < 2; i++) {
      if (Math.random() > dt * 34) continue;
      var a = Math.random() * 6.28;
      Pl.puff({ x: VC[0] + OX + Math.sin(a) * 20, y: 60, z: VC[1] + OZ + Math.cos(a) * 20, vx: Math.sin(a) * 14, vy: 34 + Math.random() * 22, vz: Math.cos(a) * 14, g: 26, s: 3, s2: 0.6, life: 2.2, c: [1, 0.55, 0.12], add: true, kind: 1 });
    }
  }
  function build(z) {
    Z = z;
    X = Pl.X;
    T = X.THREE;
    V = IM.Vfx && IM.Vfx.init && IM.Vfx.init() ? IM.Vfx : null;
    var K = Zs.kit();
    var r = Zs.rng(1234);
    [["lager", CAMP[0], CAMP[1], "Forscherlager", "⛺", 20, 10, -8, 13], ["wiese", MEAD[0], MEAD[1], "Dino-Wiese", "🦕", 30, -30, -4, 34], ["nest", NEST[0], NEST[1], "Dino-Nest", "🪺", 12, -8, -8, 9], ["lavasee", START[0], START[1], "Lavasee", "🌋", 12, 9, 2, 13], ["geysire", GEYS[1][0], GEYS[1][1], "Geysire", "💨", 24, -14, 14, 13], ["plateau", PLAT[0], PLAT[1], "Flugsaurier-Plateau", "🪽", 17, -6, 6, 16], ["krater", VC[0], VC[1], "Krater", "🔥", 25, 0, 42, 30], ["gerippe", BONES[0], BONES[1], "Riesen-Gerippe", "🦴", 14, 0, 26, 17]].forEach(function (q) {
      var s = z.spot(q[0], q[1], q[2], q[3], q[4]);
      s.r = q[5];
      s.dx = q[6];
      s.dz = q[7];
      if (q[0] !== "nest" && q[0] !== "lavasee") X.addLabel("wl-base", "<b>" + q[4] + " " + q[3] + "</b>", s.x, s.y + q[8], s.z, 200);
      else X.addLabel("wl-base", "<b>" + q[4] + " " + q[3] + "</b>", s.x, s.y + q[8], s.z, 90);
    });
    lava();
    z.homeGate(24, 126, -0.35 + Math.PI);
    gerippe(z);
    lager(z);
    buildStones();
    buildGeysers();
    buildHerd();
    buildBirds();
    buildRings();
    buildEggs();
    buildOpals();
    chest("lava", -166, 24, Math.PI / 2);
    chest("plateau", PLAT[0] + 9, PLAT[1] + 6, -0.8);
    pflanzen(z, K, r);
    buildSmoke();
    leute();
    gegner();
    z.prompts.push(function (P) {
      var best = null;
      var i;
      var d;
      for (i = 0; i < folk.length; i++) {
        var f = folk[i];
        var p = f.g.position;
        d = Math.hypot(P.x - p.x, P.z - p.z);
        if (d < 7 && (!best || d - 1.5 < best.d)) best = { id: "talk" + f.n.id, action: "Reden", object: f.n.icon + " " + f.n.name, hold: 0, x: p.x, y: p.y + 6, z: p.z, d: d - 1.5, run: talk.bind(null, f.n) };
      }
      for (i = 0; i < herd.length; i++) {
        var h = herd[i];
        d = Math.hypot(P.x - h.x - OX, P.z - h.z - OZ) - h.r;
        if (d < 4.5 && h.happy <= 0 && Math.abs(P.y - h.g.position.y) < 5 && (!best || d + 1.5 < best.d)) best = { id: "pet" + i, action: "Streicheln", object: h.icon + " " + h.name, hold: 0, x: h.g.position.x, y: h.g.position.y + Math.min(7, h.hi * 0.7), z: h.g.position.z, d: d + 1.5, run: pet.bind(null, h) };
      }
      return best;
    });
  }
  function gerippe(z) {
    var x = BONES[0];
    var c = BONES[1];
    z.model("dBones", x, c, 0, 1.12, 0.6);
    var y = z.h(x, c);
    for (var i = 0; i < 7; i++) {
      var zz = c + (-10.6 + i * 3.3 + 0.7) * 1.12;
      var w = (5.4 + 1.6 * Math.sin(((i + 0.6) / 7) * 3.14)) * 1.12;
      [-1, 1].forEach(function (s) {
        z.solid(x + s * w * 0.86 - 0.55, y - 2, zz - 0.5, x + s * w * 0.86 + 0.55, y + 8, zz + 0.5, { noRay: true });
      });
    }
    // Kopf liegt neben dem Weg
    z.model("dSkull", x + 9.5, c + 25, -0.55, 1.15, 0.2);
    y = z.h(x + 9.5, c + 25);
    z.solid(x + 6.6, y - 1, c + 22.4, x + 11.6, y + 4.6, c + 31, { noRay: true });
  }
  function lager(z) {
    var x = CAMP[0];
    var c = CAMP[1];
    z.model("dZelt", x - 9, c + 3, 1.25, 1.1);
    var y = z.h(x - 9, c + 3);
    z.solid(x - 13, y - 1, c - 1.5, x - 7, y + 4.6, c + 6, { noRay: true });
    z.model("dTisch", x + 1, c - 9, 0.4, 1.1);
    z.solid(x - 1.4, z.h(x + 1, c - 9) - 1, c - 10.6, x + 3.4, z.h(x + 1, c - 9) + 2.6, c - 7.4, { noRay: true });
    Zs.fire(z, x + 5, c + 4);
    z.model("log", x + 1, c + 7, 0.9, 1);
    z.model("log", x + 9.5, c + 6.5, 2.3, 1);
    [[x + 10, c - 13], [x - 5, c - 12], [x + 13, c + 1]].forEach(function (p) {
      z.model("dFackel", p[0], p[1], 0, 1);
      var h = z.h(p[0], p[1]);
      z.solid(p[0] - 0.3, h, p[1] - 0.3, p[0] + 0.3, h + 5, p[1] + 0.3, { noRay: true });
      Zs.flame(z.group, p[0] + OX, h + 4.9, p[1] + OZ, 0.55);
    });
    [[x - 4, c + 9, 0.7], [x - 2, c + 10.5, 0.9]].forEach(function (p) {
      z.model("mineCrate", p[0], p[1], p[2] * 2, p[2]);
      z.solid(p[0] - 1.2, z.h(p[0], p[1]) - 1, p[1] - 1.2, p[0] + 1.2, z.h(p[0], p[1]) + 2.2, p[1] + 1.2, { noRay: true });
    });
    // Fackeln an der Rampe
    [[16, 13], [-8, 26], [-34, 38], [-54, 47]].forEach(function (q) {
      [-8.6, 8.6].forEach(function (s) {
        z.model("dFackel", s, q[0], 0, 1);
        var h = z.h(s, q[0]);
        z.solid(s - 0.3, h, q[0] - 0.3, s + 0.3, h + 5, q[0] + 0.3, { noRay: true });
        Zs.flame(z.group, s + OX, h + 4.9, q[0] + OZ, 0.6);
      });
    });
  }
  function pflanzen(z, K, r) {
    function hot(x, y) {
      return Math.hypot(x - VC[0], y - VC[1]) < 112 || lakeDist(x, y) < 13 || flowDist(x, y) < 8 || Math.hypot(x - POOL[0], y - POOL[1]) < 20;
    }
    var ok = function (x, y, m) {
      return Math.hypot(x, y) < 214 && wayDist(x, y) > 4 + m && !hot(x, y) && z.free(x, y, 3 + m) && Math.hypot(x, y - 124) > 13 + m && Math.hypot(x - PLAT[0], y - PLAT[1]) > 36 && Math.hypot(x - NEST[0], y - NEST[1]) > 10 && !EGGS.some(function (e) {
        return Math.hypot(e[0] - x, e[1] - y) < 4 + m * 0.5;
      }) && Math.hypot(x - 24, y - 126) > 12;
    };
    var palms = [];
    var i;
    var x;
    var y;
    for (i = 0; i < 2600 && palms.length < [44, 80, 118, 140][X.Q]; i++) {
      x = r(-212, 212);
      y = r(-60, 212);
      if (!ok(x, y, 2) || z.h(x, y) > 30) continue;
      if (palms.some(function (p) { return Math.hypot(p.x - x, p.z - y) < 7; })) continue;
      palms.push({ x: x, z: y, s: r(1.0, 1.65), ry: r(0, 6.28), k: r(0.9, 1.15) });
    }
    z.scatter({ near: K.palm.near, far: K.asset("palmFern", K.palm.near[0][1]), list: palms, dist: 95, max: 900, solid: [0.5, 9], sink: 0.2, tall: 16 });
    // Riesenfarne: Blätter, durch die man laufen kann
    var farn = [];
    var plant = IM.Scenery.plantMaterial(0.009, "zt");
    for (i = 0; i < 3000 && farn.length < [70, 150, 240, 320][X.Q]; i++) {
      x = r(-210, 210);
      y = r(-60, 212);
      if (!ok(x, y, 1) || z.h(x, y) > 34 || Zs.fbm(x * 0.03, y * 0.03, 2) < 0.4) continue;
      farn.push({ x: x, z: y, s: r(0.65, 1.35), ry: r(0, 6.28), k: r(0.5, 0.72) });
    }
    z.scatter({ near: K.asset("dFarn", plant), list: farn, dist: 230, shadow: X.Q >= 2, sink: 0.1, tall: 5 });
    var bl = [];
    for (i = 0; i < 1500 && bl.length < [40, 80, 130, 170][X.Q]; i++) {
      x = r(-190, 190);
      y = r(-50, 200);
      if (!ok(x, y, 0) || z.h(x, y) > 26 || Zs.fbm(x * 0.05 + 7, y * 0.05, 2) < 0.52) continue;
      bl.push({ x: x, z: y, s: r(0.6, 1.1), ry: r(0, 6.28), c: [0xffffff, 0xffd0f0, 0xfff0a0][i % 3] });
    }
    z.scatter({ near: K.asset("dBlume", plant), list: bl, dist: 130, shadow: false, tall: 3 });
    K.sow(z, r, ok, [
      ["bush", 130, 0.8, 1.6, 1],
      ["oak2", 44, 0.9, 1.3, 4],
      ["flower", 240, 0.9, 1.5, 0],
      ["fern", 170, 0.9, 1.6, 0],
    ], 210);
    // Basaltsäulen und Glutsteine rund um den Vulkan
    var bas = [];
    var gl = [];
    for (i = 0; i < 5000 && (bas.length < 46 || gl.length < 90); i++) {
      x = r(-170, 170);
      y = r(-190, 90);
      if (!hot(x, y) || wayDist(x, y) < 9 || (Math.abs(x) < 13 && y > VC[1]) || !z.free(x, y, 5)) continue;
      if (Math.hypot(x - VC[0], y - VC[1]) < 47 || lakeDist(x, y) < 4 || flowDist(x, y) < 4.5 || Math.hypot(x - POOL[0], y - POOL[1]) < 14) continue;
      if (GEYS.some(function (g) { return Math.hypot(g[0] - x, g[1] - y) < 10; }) || Math.hypot(x - GOAL[0], y - GOAL[1]) < 14 || Math.hypot(x - PLAT[0], y - PLAT[1]) < 34) continue;
      if (OPALS.some(function (g) { return Math.hypot(g[0] - x, g[1] - y) < 6; })) continue;
      if (i % 3 === 0 && bas.length < 46) {
        if (bas.some(function (p) { return Math.hypot(p.x - x, p.z - y) < 13; })) continue;
        bas.push({ x: x, z: y, s: r(0.75, 1.7), ry: r(0, 6.28), k: r(0.85, 1.15) });
      } else if (gl.length < 90) gl.push({ x: x, z: y, s: r(0.35, 1.25), ry: r(0, 6.28), k: r(0.9, 1.1) });
    }
    // Rand des Kraters
    for (i = 0; i < 16; i++) {
      var a = (i / 16) * 6.283 + 0.2;
      if (Math.abs(Math.sin(a)) < 0.42 && Math.cos(a) > 0) continue;
      bas.push({ x: VC[0] + Math.sin(a) * 41, z: VC[1] + Math.cos(a) * 41, s: r(1.1, 1.7), ry: a, k: 1, y: 55 });
    }
    // Kante der Arena und Ufer des Lavasees: flache Säulen, damit der Rand nicht zackig aussieht
    var edge = [];
    for (i = 0; i < 44; i++) {
      a = (i / 44) * 6.283;
      x = Math.sin(a) * 27.4;
      y = Math.cos(a) * 27.4;
      if (y > 0 && Math.abs(x) < 8.5) continue;
      edge.push({ x: VC[0] + x, z: VC[1] + y, s: r(0.5, 0.62), sy: 0.5, ry: r(0, 6.28), k: r(0.8, 1.05), y: AY - 3.1 });
    }
    z.scatter({ near: K.asset("dBasalt"), list: edge, dist: 200, sink: 0, tall: 4 });
    z.scatter({ near: K.asset("dBasalt"), list: bas, dist: 500, max: 900, solid: [3, 3.4], sink: 0.2, tall: 12 });
    z.scatter({ near: K.asset("dGlut"), list: gl, dist: 300, solid: [1.3, 1.6], sink: 0.3, tall: 4 });
    // Felsen am Plateau, damit die Säule nicht nackt ist
    var st = [];
    for (i = 0; i < 12; i++) {
      a = (i / 12) * 6.283;
      st.push({ x: PLAT[0] + Math.sin(a) * 30, z: PLAT[1] + Math.cos(a) * 30, s: r(1.2, 2.2), ry: a, k: r(0.9, 1.1) });
    }
    z.scatter({ near: K.asset("dBasalt"), list: st, dist: 500, max: 900, solid: [3, 3.4], sink: 0.6, tall: 14 });
    var pp = [];
    [[-9, 9], [10, -9], [-12, -6]].forEach(function (p, j) {
      pp.push({ x: PLAT[0] + p[0], z: PLAT[1] + p[1], s: 0.9 + j * 0.1, ry: j, k: 1 });
    });
    z.scatter({ near: K.palm.near, far: K.asset("palmFern", K.palm.near[0][1]), list: pp, dist: 95, max: 900, solid: [0.5, 9], sink: 0.2, tall: 14 });
  }

  // ------------------------------------------------------------------
  // Gegner: Raptorlinge und der Magma-Rex
  // ------------------------------------------------------------------
  function rapAnim(g, m, dt, clock) {
    var K = g.userData.K;
    var s = m.s0;
    var run = m.mv > 0 ? Math.min(1, m.mv / 8) : 0;
    legs(K, m.ph * 1.1, run);
    var lean = run * 0.12;
    var sy = 1 + Math.sin(clock * 4 + m.ph) * 0.02 - m.sq * 0.3;
    if (m.st === "wind") lean = -0.45 * (1 - m.t / m.wind);
    else if (m.st === "hit") {
      lean = 0.55 * Math.max(0, m.t / 0.32);
      g.position.y += Math.sin(Math.max(0, m.t / 0.32) * Math.PI) * 1.4;
    }
    K.b.rotation.z = run ? Math.sin(m.ph * 1.1) * 0.08 : 0;
    g.rotation.x = lean;
    g.rotation.z = 0;
    if (m.st === "ko") {
      var k = Math.min(1, m.kt / 0.5);
      g.rotation.z = k * 1.5;
      g.position.y += Math.sin(k * Math.PI) * 1.6;
      sy = 1;
      s *= m.kt > 1.1 ? Math.max(0.01, 1 - (m.kt - 1.1) * 2) : 1;
    }
    g.scale.set(s * (2 - sy), s * sy, s * (2 - sy));
  }
  var king = null;
  var marks = [];
  var bombs = [];
  function gegner() {
    [[26, 14, 14], [-24, 16, 14], [38, 32, 14], [-46, 48, 15], [62, 14, 15], [-72, -44, 16], [70, -44, 16], [-150, 58, 16]].forEach(function (p, i) {
      Br.mob({
        id: "raptorling" + i, zone: "vulkan", kind: "raptorling", name: "Raptorling", icon: "🦖", x: p[0] + OX, z: p[1] + OZ, lv: p[2], hp: 80 + p[2] * 10, dmg: 9 + p[2] * 0.6, speed: 14, roam: 10, see: 14, hostile: true, leash: 38, r: 1.5, h: 5.6, reach: 5, wind: 0.62, rest: 1.1, respawn: 40, sec: 12 + p[2], xp: 8,
        shout: ["Raaawr! …Piep.", "Mein Dschungel!", "Hap hap!"][i % 3],
        make: function () {
          return dino("rap");
        },
        scale: 1.02,
        anim: rapAnim,
        onKo: function () {
          story("kill", "raptorling");
        },
      });
    });
    king = Br.mob({
      id: "magmarex", zone: "vulkan", kind: "magmarex", name: "Magma-Rex", icon: "🌋", boss: true, x: VC[0] + OX, z: VC[1] - 6 + OZ, lv: 18, hp: 1900, dmg: 18, speed: 10, see: 26, hostile: true, leash: 44, r: 4, h: 15, roam: 5, stay: true, respawn: 90, sec: 0, xp: 55, tall: 6, shout: "GRRR! MEIN BAUCH BRENNT!", scale: 1.5, make: function () { return dino("magmarex"); }, anim: rexAnim, think: rexThink, onKo: rexKo,
    });
  }
  /** Warnfläche am Boden: r = Kreis, oder w/l = Bahn in Richtung ry. fn nach t Sekunden */
  function mark(o) {
    var m = new T.Group();
    var geo = o.r ? new T.CircleGeometry(o.r, 36) : new T.PlaneGeometry(o.w, o.l);
    geo.rotateX(-Math.PI / 2);
    if (!o.r) geo.translate(0, 0, o.l / 2);
    m.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x4ae8ff, transparent: true, opacity: 0.26, depthWrite: false })));
    var b = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
    b.position.y = 0.04;
    m.add(b);
    m.position.set(o.x, Z.floor(o.x, o.z) + 0.22, o.z);
    if (!o.r) m.position.y = AY + 0.22;
    m.rotation.y = o.ry || 0;
    m.children.forEach(function (q) {
      q.renderOrder = 2;
    });
    X.dynGroup.add(m);
    o.g = m;
    o.fill = b;
    o.T = o.t;
    marks.push(o);
    return o;
  }
  function kill(o) {
    X.dynGroup.remove(o.g);
    X.disposeTree(o.g);
    if (o.bomb) X.dynGroup.remove(o.bomb);
  }
  function tickMarks(dt) {
    for (var i = marks.length - 1; i >= 0; i--) {
      var o = marks[i];
      o.t -= dt;
      var k = clamp(1 - o.t / o.T, 0.02, 1);
      if (o.r) o.fill.scale.set(k, 1, k);
      else o.fill.scale.z = k;
      if (o.bomb) {
        o.bomb.position.y = o.g.position.y + 1 + (1 - k) * 46;
        o.bomb.rotation.x += dt * 5;
        o.bomb.rotation.z += dt * 3;
        if (Math.random() < dt * 30) Pl.puff({ x: o.x, y: o.bomb.position.y + 1.5, z: o.z, vy: 4, s: 1.6, s2: 0.4, life: 0.5, c: [1, 0.5, 0.1], add: true, kind: 1 });
      }
      if (o.t > 0) continue;
      kill(o);
      marks.splice(i, 1);
      o.fn(o);
    }
  }
  function noMarks() {
    marks.forEach(kill);
    marks = [];
  }
  function boom(x, z, r, dmg, heavy) {
    var P = X.player.p;
    var y = Z.floor(x, z);
    Pl.dust(8, x, y, z, r * 1.6, 1.8, 4);
    Pl.sparkle(14, x, y + 0.6, z, [1, 0.5, 0.1], r * 2.2, 1.2);
    if (V) V.shock(x, z, r * 1.15, 0xff8a2a, 0.4, y + 0.2);
    var dx = P.x - x;
    var dz = P.z - z;
    var d = Math.hypot(dx, dz);
    if (d < r + 0.3 && P.y - y < 5) Br.hurt(dmg, dx / (d || 1), dz / (d || 1), { name: "Der Magma-Rex", heavy: heavy });
  }
  function rexThink(m, dt, d) {
    if (!m.mad) {
      if (m.b) {
        m.b = null;
        noMarks();
      }
      return false;
    }
    var b = m.b || (m.b = { st: "rest", t: 1.7, n: 0 });
    var P = X.player.p;
    var a = Math.atan2(P.x - m.x, P.z - m.z);
    var wild = m.hp < m.max * 0.5;
    b.t -= dt;
    m.st = "rest";
    m.t = 1;
    function turn(k) {
      var q = a - m.face;
      m.face += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * k);
    }
    function inside(x, z) {
      return Math.hypot(x - VC[0] - OX, z - VC[1] - OZ) < 21;
    }
    if (wild && !b.wild) {
      b.wild = true;
      Br.say(m, "RÜÜÜLPS! DAS BRENNT!", 2.5);
      sfx("roar", 0.7);
      rumble = 2.4;
      X.cam.shake = 0.8;
    }
    if (b.st === "rest") {
      turn(3);
      if (d > 9 && b.t < 1.4) {
        var nx = m.x + Math.sin(m.face) * m.sp * dt;
        var nz = m.z + Math.cos(m.face) * m.sp * dt;
        if (inside(nx, nz)) {
          m.x = nx;
          m.z = nz;
          m.mv = m.sp;
        }
      }
      if (b.t <= 0) {
        b.st = ["bite", "fire", "rain", "stomp", "dash"][b.n++ % (wild ? 5 : 4)];
        b.f = a;
        if (b.st === "bite") {
          b.t = b.T = 1.05;
          var r = Math.min(9.5, d);
          mark({ x: m.x + Math.sin(a) * r, z: m.z + Math.cos(a) * r, r: 5.4, t: 1.05, fn: function (o) { boom(o.x, o.z, 5.4, 18, true); sfx("heavy", 0.8); X.cam.shake = 0.6; } });
        } else if (b.st === "fire") {
          b.t = b.T = 1.35;
          m.face = a;
          mark({ x: m.x + Math.sin(a) * 5, z: m.z + Math.cos(a) * 5, w: 7.5, l: 32, ry: a, t: 1.35, fn: function () { b.st = "blaze"; b.t = b.T = 1.1; b.hit = 0; sfx("fire", 0.9); sfx("roar", 0.5); } });
        } else if (b.st === "rain") {
          b.t = b.T = 2.9;
          sfx("roar", 0.6);
          rumble = 2;
          for (var i = 0; i < (wild ? 9 : 6); i++) {
            var u = i ? Math.random() * 6.28 : 0;
            var q = i ? 5 + Math.random() * 11 : 0;
            var bx = P.x + Math.sin(u) * q;
            var bz = P.z + Math.cos(u) * q;
            if (Math.hypot(bx - VC[0] - OX, bz - VC[1] - OZ) > 25) continue;
            var o = mark({ x: bx, z: bz, r: 3.5, t: 1.35 + i * 0.18, fn: function (w) { boom(w.x, w.z, 3.5, 11, false); sfx("boom", 0.35); } });
            o.bomb = Pl.model("dBombe");
            o.bomb.scale.setScalar(1.35);
            o.bomb.position.set(bx, 90, bz);
            X.dynGroup.add(o.bomb);
          }
        } else if (b.st === "stomp") {
          b.t = b.T = 1.5;
          Br.say(m, "Spring!", 1.3);
          mark({ x: m.x, z: m.z, r: 14, t: 1.5, fn: function (w) {
            sfx("mega", 0.5);
            X.cam.shake = 0.9;
            if (V) V.shock(w.x, w.z, 15, 0xff8a2a, 0.5, AY + 0.3);
            Pl.dust(16, w.x, AY, w.z, 18, 2.4, 5);
            var pd = Math.hypot(P.x - w.x, P.z - w.z);
            if (pd < 14 && P.y - Z.floor(P.x, P.z) < 1.6) Br.hurt(19, (P.x - w.x) / (pd || 1), (P.z - w.z) / (pd || 1), { name: "Der Magma-Rex", heavy: true });
          } });
        } else {
          b.t = b.T = 1.2;
          mark({ x: m.x, z: m.z, w: 8, l: 30, ry: a, t: 1.2, fn: function () { b.st = "run"; b.t = 0.9; b.hit = false; sfx("bigwhoosh", 0.6); } });
        }
        sfx("charge", 0.35);
      }
    } else if (b.st === "blaze") {
      // Feuerstrahl: bleibt kurz stehen, trifft in der Bahn
      m.face = b.f;
      var sx = Math.sin(b.f);
      var sz = Math.cos(b.f);
      for (var k = 0; k < 3; k++) {
        var v = 26 + Math.random() * 12;
        Pl.puff({ x: m.x + sx * 8, y: m.y + 8.5, z: m.z + sz * 8, vx: sx * v + (Math.random() - 0.5) * 6, vy: -9 + Math.random() * 3, vz: sz * v + (Math.random() - 0.5) * 6, s: 1.6, s2: 5, life: 0.75, c: [1, 0.45 + Math.random() * 0.3, 0.1], add: true, kind: 1, drag: 0.4 });
      }
      b.hit -= dt;
      var px = P.x - m.x;
      var pz = P.z - m.z;
      var al = px * sx + pz * sz;
      if (b.hit <= 0 && al > 3 && al < 37 && Math.abs(px * sz - pz * sx) < 3.9 && P.y < AY + 7) {
        b.hit = 0.55;
        Br.hurt(9, sx, sz, { name: "Der Magma-Rex" });
      }
      if (b.t <= 0) {
        b.st = "dizzy";
        b.t = 1.9;
        Br.say(m, "Hust, hust!", 1.6);
      }
    } else if (b.st === "run") {
      m.face = b.f;
      var rx = m.x + Math.sin(b.f) * 34 * dt;
      var rz = m.z + Math.cos(b.f) * 34 * dt;
      m.mv = 30;
      if (!b.hit && d < 5.8) b.hit = Br.hurt(17, Math.sin(b.f), Math.cos(b.f), { name: "Der Magma-Rex", heavy: true });
      if (!inside(rx, rz)) b.t = 0;
      else {
        m.x = rx;
        m.z = rz;
      }
      if (b.t <= 0) {
        b.st = "dizzy";
        b.t = 2.7;
        Br.say(m, "💫 Uff … Drehwurm!", 2.4);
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
  function rexAnim(g, m, dt, clock) {
    var K = g.userData.K;
    var b = m.b || { st: "", t: 0 };
    var s = m.s0;
    var k = b.T ? clamp(1 - b.t / b.T, 0, 1) : 0;
    var run = m.mv > 0 ? Math.min(1, m.mv / 9) : 0;
    legs(K, m.ph * 0.8, run, true);
    var tilt = run * 0.08;
    var hx = Math.sin(clock * 1.6) * 0.05;
    var jaw = 0.12 + Math.abs(Math.sin(clock * 1.6)) * 0.08;
    var y = 0;
    var tail = Math.sin(clock * 1.8) * 0.22;
    if (b.st === "bite") {
      tilt = k < 0.82 ? -0.3 * k : 0.55;
      jaw = k < 0.86 ? 0.75 * k : 0;
      hx = k < 0.82 ? -0.3 * k : 0.3;
    } else if (b.st === "fire") {
      tilt = -0.32 * k;
      hx = -0.35 * k;
      jaw = 0.25;
    } else if (b.st === "blaze") {
      tilt = 0.18;
      hx = 0.12 + Math.sin(clock * 30) * 0.02;
      jaw = 0.8;
    } else if (b.st === "rain") {
      hx = -0.75 * Math.sin(Math.min(1, k * 2.2) * 1.57) * (k > 0.8 ? (1 - k) * 5 : 1);
      jaw = 0.8 * Math.sin(Math.min(1, k * 2.2) * 1.57);
    } else if (b.st === "stomp") {
      y = k < 0.75 ? 0 : Math.sin(((k - 0.75) / 0.25) * Math.PI) * 5;
      tilt = k < 0.75 ? 0.2 * k : -0.1;
    } else if (b.st === "dash") {
      tilt = 0.28 * k;
      K.b.position.y += Math.sin(clock * 40) * 0.06;
    } else if (b.st === "dizzy") {
      hx = 0.35;
      jaw = 0.35;
      tilt = Math.sin(clock * 5) * 0.1;
    }
    if (m.st === "ko") {
      var q = Math.min(1, m.kt / 0.7);
      g.rotation.z = q * 1.5;
      s *= m.kt > 1.1 ? Math.max(0.01, 1 - (m.kt - 1.1) * 2) : 1;
      jaw = 0.6;
    } else g.rotation.z = 0;
    g.position.y += y;
    g.scale.setScalar(s);
    var e = Math.min(1, dt * 14);
    // Oberkörper kippt um die Hüfte
    K.tl = (K.tl || 0) + (tilt + m.sq * 0.1 - (K.tl || 0)) * e;
    K.b.rotation.x = K.tl;
    K.b.position.z = -Math.sin(K.tl) * 4.5;
    K.b.position.y += (1 - Math.cos(K.tl)) * 4.5;
    K.head.rotation.x += (hx - K.head.rotation.x) * e;
    K.jaw.rotation.x += (jaw - K.jaw.rotation.x) * e;
    K.tail.rotation.y = tail;
    K.tail.rotation.x = -K.tl * 0.7;
    if (Math.random() < dt * 8 && g.visible) Pl.puff({ x: m.x + (Math.random() - 0.5) * 6, y: m.y + 4 + Math.random() * 8, z: m.z + (Math.random() - 0.5) * 6, vy: 5, s: 0.9, s2: 0.2, life: 0.9, c: [1, 0.5, 0.12], add: true, kind: 1 });
  }
  function rexKo(m) {
    noMarks();
    m.b = null;
    Vu.data().Boss++;
    story("kill", "magmarex");
    story("boss", "magmarex");
    var f = Pl.fair("magmarex", 80);
    IM.UI.banner("🌋 Magma-Rex besiegt!", "+" + IM.Extra.pay(200 * f));
    IM.UI.confetti(150);
    sfx("fanfare", 0.8);
    rumble = 3;
    IM.Extra.xp(20);
    if (f === 1 && IM.Items) {
      var id = IM.Items.roll(true);
      IM.Items.add(id, 1);
      IM.UI.toast("🎁 Dazu: " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name, "gold");
    }
    G.save();
  }
  var bar = null;
  function tickBar() {
    var on = !!(king && king.mad && king.st !== "ko" && Zs.cur === Z);
    if (!bar) {
      if (!on) return;
      bar = root.document.createElement("div");
      bar.className = "vu-boss";
      bar.innerHTML = "🌋 Magma-Rex<div><i></i></div>";
      root.document.getElementById("app").appendChild(bar);
    }
    if (bar.hidden === on) bar.hidden = !on;
    if (on) bar.querySelector("i").style.width = Math.max(0, (king.hp / king.max) * 100).toFixed(1) + "%";
  }

  // ------------------------------------------------------------------
  // jedes Bild
  // ------------------------------------------------------------------
  var acc = 0;
  var reached = {};
  function tick(z, dt, clock) {
    var P = X.player.p;
    tickStones(dt, clock, P);
    tickLava(dt);
    tickGeysers(dt, clock, P);
    tickHerd(dt, clock, P);
    tickBirds(dt, clock);
    tickEggs(dt, clock, P);
    tickOpals(dt, clock, P);
    tickChests(dt);
    tickFolk(dt, clock, P);
    tickSmoke(dt, clock);
    tickRumble(dt, P);
    tickMarks(dt);
    tickBar();
    // Glutfunken steigen über der Lava auf
    if (X.Q > 0 && Math.random() < dt * 14) {
      var a = Math.random() * 6.28;
      var q = 8 + Math.random() * 40;
      var x = P.x + Math.sin(a) * q;
      var zz = P.z + Math.cos(a) * q;
      var ly = lavaAt(x - OX, zz - OZ);
      if (ly > 0) Pl.puff({ x: x, y: ly + 0.3, z: zz, vx: 1, vy: 4 + Math.random() * 5, s: 0.55, s2: 0.1, life: 1.8, c: [1, 0.55, 0.12], add: true, kind: 1 });
    }
    acc -= dt;
    if (acc < 0) {
      acc = 0.5;
      if (marks.length && !(king && king.mad)) noMarks();
      z.spots.forEach(function (s) {
        if (reached[s.id] || s.id === "gate" || Math.hypot(P.x - s.x, P.z - s.z) > s.r || Math.abs(P.y - s.y) > 14) return;
        reached[s.id] = 1;
        story("reach", s.id);
      });
    }
  }
  function enter() {
    reached = {};
    burn = 0;
    safe = null;
    dropEggs();
    stopRun(true);
    story("enter", "vulkan");
  }
  /** beim Verlassen aufräumen (zones.js ruft tick dann nicht mehr) */
  var left = 0;
  root.setInterval(function () {
    if (Zs.cur === Z || !Z) {
      left = 0;
      return;
    }
    if (left) return;
    left = 1;
    if (stack.length) dropEggs();
    babies.forEach(function (b) {
      X.dynGroup.remove(b.g);
    });
    babies = [];
    stopRun(true);
    noMarks();
    if (bar) bar.hidden = true;
  }, 500);
  Vu.state = function () {
    return { king: king, marks: marks, stones: stones, run: run, geys: geys, herd: herd, stack: stack, babies: babies, eggs: eggs, opals: opals, got: got, burn: burn, safe: safe, ptero: ptero, rings: rings };
  };
  Vu.fly = startFly;

  Zs.def({
    id: "vulkan",
    name: "Dino-Vulkan",
    icon: "🌋",
    text: "Dinos, Geysire und ganz viel Lava",
    ox: OX,
    oz: OZ,
    R: 216,
    M: 130,
    lv: 16,
    height: height,
    paint: paint,
    spawn: [0, 124, Math.PI],
    fog: [0xffcfa0, 0.0014, 0.5],
    npcs: NPCS,
    klang: [["feuer", OX + LC[0], OZ + LC[1], 1.6], ["feuer", OX + POOL[0], OZ + POOL[1], 1], ["feuer", OX + VC[0], OZ + VC[1], 1.4]],
    build: build,
    tick: tick,
    enter: enter,
    boden: function (x, z) {
      var h = Math.max(0, Math.hypot(x - OX - VC[0], z - OZ - VC[1]));
      return h < 105 || lakeDist(x - OX, z - OZ) < 8 ? "stein" : "";
    },
    /** nächstes Ziel für den Pfeil */
    find: function (typ, id, P) {
      if (!Z) return null;
      if (id === "raptorling" || id === "feueropal") {
        var near = null;
        var nd = 1e9;
        (id === "raptorling" ? Br.mobs().filter(function (m) { return m.o.kind === id && m.st !== "ko"; }) : opals.filter(function (o) { return o.t <= 0; }).map(function (o) { return o.g.position; })).forEach(function (q) {
          var e = Math.hypot(P.x - q.x, P.z - q.z) + Math.abs((q.y || 0) - P.y) * 3;
          if (e < nd) {
            nd = e;
            near = q;
          }
        });
        return near ? { x: near.x, y: near.y + 5, z: near.z } : null;
      }
      if (id !== "dinoei") return null;
      if (stack.length > 2 || (stack.length && !eggs.some(function (e) { return e.t <= 0; }))) return { x: NEST[0] + OX, y: 19, z: NEST[1] + OZ };
      var best = null;
      var bd = 1e9;
      eggs.forEach(function (e) {
        var d = Math.hypot(P.x - e.x, P.z - e.z);
        if (e.t <= 0 && d < bd) {
          bd = d;
          best = e;
        }
      });
      return best ? { x: best.x, y: best.y + 5, z: best.z } : { x: NEST[0] + OX, y: 19, z: NEST[1] + OZ };
    },
    // Admin-Menü: [Befehl, Text]
    admin: [["lager", "⛺ Lager"], ["wiese", "🦕 Dino-Wiese"], ["nest", "🪺 Nest"], ["lavasee", "🌋 Lavasee"], ["geysire", "💨 Geysire"], ["plateau", "🪽 Plateau"], ["krater", "🔥 Krater"], ["flug", "🪽 Rundflug starten"], ["eier", "🥚 3 Eier auf den Kopf"], ["boss", "🌋 Magma-Rex neu"], ["sachen", "🔶 Alles wieder da"], ["reiten", "🦖 Dino-Reittiere frei"]],
    adminRun: function (a) {
      if (a === "reiten") {
        var d = Vu.data();
        d.Eggs = Math.max(3, d.Eggs);
        d.Boss = Math.max(1, d.Boss);
        G.save();
        return [true, "🦖 Triceratops und T-Rex freigeschaltet (🎒 Extras → Reittiere)"];
      }
      if (Zs.cur !== Z || !Z) {
        var was = Zs.free;
        Zs.free = true;
        IM.UI.closePanel();
        var ok = Zs.enter("vulkan", a);
        Zs.free = was;
        return ok ? [true, "🌋 Auf zum Dino-Vulkan!"] : [false, "Geht gerade nicht"];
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
        return [true, "🌋 Der Magma-Rex wartet im Krater"];
      }
      if (a === "sachen") {
        opals.concat(eggs, chests).forEach(function (p) {
          if (p.t > 0 && p.t < 1e8) p.t = 0.01;
        });
        return [true, "🔶 Opale, Eier und Truhen sind wieder da"];
      }
      if (a === "eier") {
        eggs.forEach(function (e) {
          if (stack.length < 3 && !(e.t > 1e8)) takeEgg(e);
        });
        return [true, "🥚 Nicht wackeln!"];
      }
      IM.UI.closePanel();
      if (a === "flug") {
        startFly();
        return [true, "🪽 Guten Flug!"];
      }
      var P = X.player;
      var s = Z.spots.filter(function (q) {
        return q.id === a;
      })[0];
      if (!s) return [false, "Unbekannt"];
      P.p.set(s.x + s.dx, Z.floor(s.x + s.dx, s.z + s.dz) + 0.3, s.z + s.dz);
      P.v.set(0, 0, 0);
      Z.lx = undefined;
      Z.near(P.p);
      return [true, "🌋 Da bist du!"];
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
