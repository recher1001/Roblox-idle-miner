/*
  sky-isles.js - Himmelsinseln: Kristallwelt hoch über der Karte
  ==============================================================
  Das Portal neben dem Startplatz führt hinauf. Oben wachsen Kristalle nach,
  die man im Hack-Spiel (dig3d.js) abbaut: 💠 Splitter für den Kleiderschrank.
  Wer genug hat, springt einfach hinunter und gleitet nach Hause.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Scenery || !IM.Scenery.SPOTS.portal) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var doc = root.document;
  var Is = {};
  IM.Isles = Is;
  var X = null;
  var T = null;
  var GP = IM.Scenery.SPOTS.portal; // Portal am Boden, schaut nach -x
  var C = [165, 105, -30]; // Mitte der Hauptinsel
  Is.C = C;
  // x, y, z, Größe (g = groß)
  var ISLES = [
    { x: 0, y: 0, z: 0, g: 1 },
    { x: 46, y: 0, z: 4 },
    { x: 10, y: 6, z: -49 },
    { x: -15, y: 7, z: 48 },
    { x: -46, y: 0, z: -4 },
    { x: 2, y: 31, z: -96 },
  ];
  // Trittsteine: x, y, z, schwebt
  var STONES = [[7, 2, -28.5], [9, 4, -34.8], [-7, 2.2, 28.5], [-11, 4.6, 34.6]];
  var KIND = [
    { Name: "Blauer Kristall", c: 0x5ae0ff, sh: 2, sec: 40, hits: 6, slow: 1.2, fast: 0.8, wait: 150 },
    { Name: "Violetter Kristall", c: 0xb07aff, sh: 4, sec: 70, hits: 7, slow: 1.1, fast: 0.7, wait: 210 },
    { Name: "Rosa Kristall", c: 0xff7ad8, sh: 6, sec: 100, hits: 8, slow: 1.05, fast: 0.62, wait: 270 },
    { Name: "Riesenkristall", c: 0xffd23a, sh: 14, sec: 300, hits: 12, slow: 1.0, fast: 0.52, wait: 600 },
  ];
  // Insel, dx, dz, Art, Größe
  var NODES = [
    { i: 0, x: 9, z: 13, k: 0, s: 0.75 },
    { i: 0, x: -12, z: 10, k: 0, s: 0.7 },
    { i: 1, x: 3, z: 1, k: 1, s: 0.85 },
    { i: 2, x: -4, z: -2, k: 1, s: 0.85 },
    { i: 3, x: 2, z: 3, k: 2, s: 0.95 },
    { i: 4, x: -3, z: 0, k: 1, s: 0.85 },
    { i: 5, x: 0, z: -2.5, k: 3, s: 1.35 },
  ];
  var PAD = { x: 14.5, y: 6, z: -45.5 }; // Schleuder zur hohen Insel
  var P0 = { x: -14, z: -12, f: 0.86 }; // Portal oben: Platz und Richtung zur Mitte
  var WD = { x: 13.5, z: -12.5 }; // Kleiderschrank oben

  function sfx(n, v) {
    IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function now() {
    return Date.now() / 1000;
  }
  function rnd(a, b) {
    var x = Math.sin((a % 100003) * 12.9898 + b * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  /** runde Trittfläche aus schmalen Kisten */
  function disc(x, z, r, y, h) {
    var n = Math.max(3, Math.round(r / 2.6));
    for (var i = 0; i < n; i++) {
      var a = ((i + 0.5) / n) * 2 - 1;
      var hw = Math.sqrt(1 - Math.pow(Math.max(0, Math.abs(a) - 0.35 / n), 2)) * r;
      IM.World.addSolid(x - hw, y - h, z + (a - 1 / n) * r, x + hw, y, z + (a + 1 / n) * r, { noRay: true });
    }
  }

  // ---- Portalwirbel ----
  var FS =
    "varying vec2 vUv; uniform float uT; uniform vec3 uA; uniform vec3 uB;" +
    "float n2(vec2 p){ return sin(p.x*3.1+uT*.7)*sin(p.y*2.7-uT*.9)*.5+.5; }" +
    "void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); if(r>1.) discard; float a=atan(p.y,p.x);" +
    "float s=sin(a*3.+log(r+.08)*7.-uT*2.6)*.5+.5; float s2=sin(a*5.-log(r+.05)*9.+uT*1.7)*.5+.5;" +
    "vec3 c=mix(uA,uB,s*.7+s2*.3); c+=vec3(1.)*pow(s*s2,3.)*.7; c+=vec3(1.)*smoothstep(.34,0.,r)*(.75+.25*sin(uT*3.));" +
    "c*=.75+.4*n2(p*2.); float e=smoothstep(1.,.86,r); c+=uA*smoothstep(.72,.98,r)*.9;" +
    "gl_FragColor=vec4(c,(.72+.28*s)*e+.15*e);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}";
  var swirls = [];
  /** Portal mit Wirbel ohne Stufen (Reise-Tore) */
  Is.gate = function (parent, x, y, z, f, a, b) {
    X = X || Pl.X;
    T = T || X.THREE;
    var g = new T.Group();
    g.add(Pl.model("portal"));
    var d = new T.Mesh(
      new T.CircleGeometry(4.35, 48),
      new T.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: FS, uniforms: { uT: X.time, uA: { value: new T.Color(a) }, uB: { value: new T.Color(b) } }, transparent: true, depthWrite: false, side: T.DoubleSide })
    );
    d.position.y = 6;
    g.add(d);
    g.position.set(x, y, z);
    g.rotation.y = f;
    parent.add(g);
    return g;
  };
  function portal(x, y, z, f, a, b) {
    var g = new T.Group();
    var m = Pl.model("portal");
    g.add(m);
    var mat = new T.ShaderMaterial({
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: FS,
      uniforms: { uT: { value: 0 }, uA: { value: new T.Color(a) }, uB: { value: new T.Color(b) } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    var d = new T.Mesh(new T.CircleGeometry(4.35, 48), mat);
    d.position.y = 6;
    g.add(d);
    g.position.set(x, y, z);
    g.rotation.y = f;
    X.scene.add(g);
    // Stufen und Säulen
    disc(x, z, 6.4, y + 0.38, 0.6);
    disc(x, z, 5.5, y + 0.8, 0.5);
    disc(x, z, 4.6, y + 1.22, 0.5);
    [-5.2, 5.2].forEach(function (s) {
      var px = x + Math.cos(f) * s;
      var pz = z - Math.sin(f) * s;
      IM.World.addSolid(px - 1, y, pz - 1, px + 1, y + 11, pz + 1, { noRay: true });
    });
    var o = { u: mat.uniforms, x: x, y: y, z: z, f: f };
    swirls.push(o);
    return o;
  }

  var nodes = [];
  var stones = [];
  var pad = null;
  var top = null;
  var ground = null;
  function build() {
    X = Pl.X;
    T = X.THREE;
    ground = portal(GP[0], 0, GP[1], -Math.PI / 2, 0x4ae8ff, 0x8a3aff);
    var g = new T.Group();
    g.position.set(C[0], C[1], C[2]);
    ISLES.forEach(function (s, i) {
      var m = Pl.model(s.g ? "isleBig" : "isleSmall");
      m.position.set(s.x, s.y, s.z);
      m.rotation.y = i * 1.3;
      m.traverse(function (c) {
        c.castShadow = false;
      });
      g.add(m);
      disc(C[0] + s.x, C[2] + s.z, s.g ? 21.6 : 9.2, C[1] + s.y + 0.02, 3);
    });
    // Brücken nach Osten und Westen
    var mg = new IM.Models.Merger();
    [[22, 37.5, 4], [-37.5, -22, -4]].forEach(function (b) {
      for (var x = b[0]; x < b[1]; x += 1.15) mg.add("rbox", x + 0.55, -0.22, b[2] + (rnd(x, 3) - 0.5) * 0.3, 1.02, 0.4, 4.6, [0x9a7ad8, 0x8468c4, 0xb094e8][Math.floor(rnd(x, 1) * 3)], 0, (rnd(x, 5) - 0.5) * 0.06, 0);
      [-2.3, 2.3].forEach(function (s) {
        for (var k = 0; k <= 4; k++) {
          var px = b[0] + ((b[1] - b[0]) * k) / 4;
          mg.add("cyl", px, 0.9, b[2] + s, 0.34, 2.4, 0.34, 0x5a4a86);
          mg.add("cone", px, 2.45, b[2] + s, 0.55, 0.95, 0.55, [0x6af0ff, 0xff8ae0][k % 2], 0, k, 0, "glow");
          if (k < 4) mg.add("cyl", px + (b[1] - b[0]) / 8, 1.7, b[2] + s, 0.12, (b[1] - b[0]) / 4, 0.12, 0xe8dcff, 0, 0, Math.PI / 2);
        }
      });
      IM.World.addSolid(C[0] + b[0] - 2, C[1] - 1, C[2] + b[2] - 2.4, C[0] + b[1] + 2, C[1] + 0.02, C[2] + b[2] + 2.4, { noRay: true });
    });
    g.add(mg.build(false));
    // Trittsteine schweben auf und ab
    STONES.forEach(function (s, i) {
      var sm = new IM.Models.Merger();
      sm.add("cyl", 0, -0.35, 0, 7.6, 0.7, 7.6, 0x5ae0b8);
      sm.add("cone", 0, -1.9, 0, 6.6, 2.6, 6.6, 0x7a68b0, Math.PI, 0, 0);
      sm.add("cone", 0, -3.6, 0, 1.4, 2.2, 1.4, [0x6af0ff, 0xb48aff][i % 2], Math.PI, 0, 0, "glow");
      var m = sm.build(false);
      m.position.set(s[0], s[1], s[2]);
      g.add(m);
      stones.push({ m: m, y: s[1], s: IM.World.addSolid(C[0] + s[0] - 3.2, C[1] + s[1] - 0.8, C[2] + s[2] - 3.2, C[0] + s[0] + 3.2, C[1] + s[1], C[2] + s[2] + 3.2, { noRay: true }) });
    });
    // Bäume und kleine Kristalle
    [[0, 15, 3, 1.15], [0, -4, 17, 0.95], [0, -18, -1, 1.05], [0, 3, -17, 0.9], [1, 5, -5, 0.8], [3, -5, -3, 0.85], [4, 3, 5, 0.8], [2, 3, 6, 0.75], [5, 5, 4, 0.8], [5, -6, 2, 0.7]].forEach(function (t, i) {
      var s = ISLES[t[0]];
      var m = Pl.model("crysTree");
      m.position.set(s.x + t[1], s.y, s.z + t[2]);
      m.rotation.y = i * 1.7;
      m.scale.setScalar(t[3]);
      g.add(m);
      IM.World.addSolid(C[0] + s.x + t[1] - 0.5, C[1] + s.y, C[2] + s.z + t[2] - 0.5, C[0] + s.x + t[1] + 0.5, C[1] + s.y + 5, C[2] + s.z + t[2] + 0.5, { noRay: true });
    });
    X.scene.add(g);
    top = portal(C[0] + P0.x, C[1], C[2] + P0.z, P0.f, 0xffd06a, 0xff4a9a);
    // Kleiderschrank oben
    var w = Pl.model("wardrobe");
    var wf = Math.atan2(-WD.x, -WD.z);
    w.position.set(C[0] + WD.x, C[1], C[2] + WD.z);
    w.rotation.y = wf;
    X.scene.add(w);
    IM.World.addSolid(C[0] + WD.x - 2.2, C[1], C[2] + WD.z - 2.2, C[0] + WD.x + 2.2, C[1] + 9, C[2] + WD.z + 2.2, { noRay: true });
    X.addLabel("wl-npc wl-place", '<div class="wl-t">👕 Kleiderschrank</div>', C[0] + WD.x, C[1] + 10.4, C[2] + WD.z, 70);
    X.addLabel("wl-npc wl-place", '<div class="wl-t">🏠 Zurück zur Mine</div>', C[0] + P0.x, C[1] + 12.6, C[2] + P0.z, 70);
    // Kristalle
    NODES.forEach(function (n, i) {
      var s = ISLES[n.i];
      var k = KIND[n.k];
      var o = { i: i, k: k, x: C[0] + s.x + n.x, y: C[1] + s.y, z: C[2] + s.z + n.z, s: n.s, g: new T.Group(), v: 1, bump: 0, isle: s };
      o.g.add(tinted("crysBig", k.c));
      o.g.position.set(o.x, o.y, o.z);
      o.g.rotation.y = i * 2.1;
      X.scene.add(o.g);
      var h = 1.7 * n.s;
      o.solid = IM.World.addSolid(o.x - h, o.y, o.z - h, o.x + h, o.y + 6 * n.s, o.z + h, { noRay: true });
      o.top = o.y + 6 * n.s;
      nodes.push(o);
    });
    // Schleuder
    var pm = new IM.Models.Merger();
    pm.add("cyl", 0, 0.15, 0, 5.2, 0.3, 5.2, 0x5a4a86);
    pm.add("cyl", 0, 0.34, 0, 4.4, 0.16, 4.4, 0xffd23a, 0, 0, 0, "glow");
    pm.add("cyl", 0, 0.42, 0, 3.4, 0.12, 3.4, 0x6a4ad8);
    for (var a = 0; a < 3; a++) pm.add("cone", 0, 0.52, 1.0 - a * 0.95, 1.5, 0.1, 0.9, 0xfff2a0, 0, 0, 0, "glow");
    pad = pm.build(false);
    pad.position.set(C[0] + PAD.x, C[1] + PAD.y, C[2] + PAD.z);
    X.scene.add(pad);
  }
  function tinted(name, hex) {
    var mg = new IM.Models.Merger();
    mg.asset(name, 0, 0, 0, hex);
    return mg.build(false);
  }

  // ---- Reise durchs Portal ----
  var cool = 0;
  function warp(up) {
    if (Pl.mode() || Pl.busy()) return false;
    cool = 2.5;
    var el = doc.createElement("div");
    el.className = "warp " + (up ? "up" : "down");
    doc.body.appendChild(el);
    sfx("riser", 0.4);
    sfx("bigwhoosh", 0.6);
    var t = 0;
    var P = X.player;
    var x0 = P.p.x;
    var y0 = P.p.y;
    var z0 = P.p.z;
    var gone = false;
    function end() {
      if (el.parentNode) el.parentNode.removeChild(el);
      Pl.setMode(null);
      P.onGround = true;
    }
    function land() {
      gone = true;
      if (up) {
        var f = P0.f;
        P.p.set(C[0] + P0.x + Math.sin(f) * 7.2, C[1] + 0.1, C[2] + P0.z + Math.cos(f) * 7.2);
        P.face = f;
        X.cam.yaw = f + Math.PI;
      } else {
        P.p.set(GP[0] - 8, 0.1, GP[1]);
        P.face = -Math.PI / 2;
        X.cam.yaw = Math.PI / 2;
      }
      P.v.set(0, 0, 0);
      P.speed = 0;
      sfx("sparkle", 0.7);
    }
    Pl.setMode({
      id: "warp",
      clean: true,
      abort: function () {
        if (!gone) land();
        end();
      },
      pose: function () {
        return gone ? { mode: "hero", t: 0 } : { mode: "float", t: X.clock() };
      },
      step: function (dt) {
        t += dt;
        if (!gone) {
          var k = Math.min(1, t / 0.55);
          var o = up ? ground : top;
          P.p.set(x0 + (o.x - x0) * k, y0 + (o.y + 3.2 - y0) * k * k, z0 + (o.z - z0) * k);
          P.v.set(0, 0, 0);
          if (t > 0.6) land();
        } else if (t > 1.05) {
          end();
          if (up) arrive();
        }
      },
      cam: null,
    });
    return true;
  }
  var told = false;
  /** sind Filme eingeschaltet? */
  function A0() {
    return IM.Audio.opts.cuts > 0;
  }
  function arrive() {
    if (IM.Vfx) IM.Vfx.shock(X.player.p.x, X.player.p.z, 12, 0xffd06a, 0.7, X.player.p.y + 0.12);
    if (!Pl.seen("isles")) {
      Pl.note("isles");
      var bn = function () {
        E.banner("🏝️ Die Himmelsinseln!", "Hack Kristalle auf und sammle 💠 für neue Kleidung");
      };
      if (!(A0() && IM.Show && IM.Show.isles(bn))) bn();
    } else if (!told) IM.UI.news("🏝️ Himmelsinseln – " + ready() + " Kristalle sind bereit", "gold");
    told = true;
  }
  function ready() {
    return nodes.filter(function (n) { return n.v > 0.95; }).length;
  }
  Is.go = function (up) {
    X = Pl.X;
    if (!X || !ground) return [false, "Noch nicht bereit"];
    IM.UI.closePanel();
    return warp(up !== false) ? [true, "🏝️ Los geht's"] : [false, "Gerade nicht möglich"];
  };
  /** Schleuder zur hohen Insel (und zurück braucht man nur zu springen) */
  function fling() {
    var P = X.player;
    var a = [P.p.x, P.p.y, P.p.z];
    var s = ISLES[5];
    var b = [C[0] + s.x + 1, C[1] + s.y + 0.1, C[2] + s.z + 5];
    var t = 0;
    var D = 1.35;
    sfx("boing", 0.9);
    sfx("bigwhoosh", 0.5);
    if (IM.Vfx) IM.Vfx.shock(a[0], a[2], 9, 0xffd23a, 0.5, a[1] + 0.2);
    Pl.setMode({
      id: "fling",
      code: 4,
      clean: true,
      abort: function () {
        Pl.setMode(null);
      },
      pose: function () {
        return t < 0.62 ? { mode: "flip", t: (t / 0.31) % 1 } : { mode: "hero", t: 0 };
      },
      step: function (dt) {
        t += dt;
        var k = Math.min(1, t / D);
        P.p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * 13, a[2] + (b[2] - a[2]) * k);
        P.v.set(0, 0, 0);
        P.face = Math.atan2(b[0] - a[0], b[2] - a[2]);
        Pl.puff({ x: P.p.x, y: P.p.y + 1.5, z: P.p.z, s: 1.3, s2: 0.2, life: 0.7, c: [1, 0.85, 0.35], kind: 1, add: true });
        if (k >= 1) {
          Pl.setMode(null);
          P.onGround = true;
          Pl.land(60);
          if (IM.Vfx) IM.Vfx.shock(b[0], b[2], 9, 0xffd23a, 0.5, b[1] + 0.1);
        }
      },
      cam: null,
    });
  }

  function dig(n) {
    var k = n.k;
    // von der Inselmitte aus hacken, da ist sicher Platz
    var cx = C[0] + n.isle.x;
    var cz = C[2] + n.isle.z;
    var dx = cx - n.x;
    var dz = cz - n.z;
    var d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    var r = 1.7 * n.s * 1.42 + 1.5;
    var f = Math.atan2(-dx, -dz);
    var rx = Math.cos(f);
    var rz = -Math.sin(f);
    n.busy = true;
    var ok = IM.Dig.start({
      x: n.x, y: n.y + 2.9 * n.s, z: n.z,
      px: n.x + dx * r, py: n.y + 0.03, pz: n.z + dz * r, face: f,
      hits: k.hits, slow: k.slow, fast: k.fast, w: 2.6 * n.s, h: 2.6 * n.s, color: k.c,
      cam: [dx * 4.6 + rx * 8.4, 5.4, dz * 4.6 + rz * 8.4], jubel: [rx * 6.4 - dx * 0.5, 4.4, rz * 6.4 - dz * 0.5],
      chip: function (q) {
        n.bump = q ? 1 : 0.35;
        n.v = Math.max(0.55, n.v - 0.4 / k.hits);
      },
      reward: function (stars, score) {
        E.count("crystal");
        IM.Progress.addCounter("Crystal");
        IM.Progress.ensureQuests();
        n.v = 0;
        E.data().CrT[n.i] = Math.floor(now() + k.wait);
        var got = E.give({ sec: Math.round(k.sec * (0.4 + score)), shards: Math.max(1, Math.round(k.sh * (0.5 + score * 0.75))), xp: 4 + stars * 3 });
        IM.Game.save();
        return got;
      },
      end: function () {
        n.busy = false;
        if (n.v > 0) n.v = 1;
      },
    });
    if (!ok) n.busy = false;
  }

  function tick(dt, clock) {
    if (!ground) return;
    var P = X.player.p;
    cool = Math.max(0, cool - dt);
    swirls.forEach(function (s) {
      if (Math.hypot(P.x - s.x, P.z - s.z) > 160 || Math.abs(P.y - s.y) > 70) return;
      s.u.uT.value = clock;
      if (Math.random() < dt * 5) {
        var a = Math.random() * 6.28;
        Pl.puff({ x: s.x + Math.cos(s.f) * Math.cos(a) * 4, y: s.y + 6 + Math.sin(a) * 4, z: s.z - Math.sin(s.f) * Math.cos(a) * 4, vx: Math.sin(s.f) * 3, vz: Math.cos(s.f) * 3, s: 0.8, s2: 0.1, life: 1.1, c: s === top ? [1, 0.75, 0.5] : [0.5, 0.9, 1], kind: 1, add: true });
      }
      // durchgehen reicht
      if (!cool && !Pl.mode() && !Pl.busy() && !IM.World.mineView && !IM.Progress.inTutorial()) {
        var rx = (P.x - s.x) * Math.cos(s.f) - (P.z - s.z) * Math.sin(s.f);
        var rz = (P.x - s.x) * Math.sin(s.f) + (P.z - s.z) * Math.cos(s.f);
        if (Math.abs(rx) < 3.4 && Math.abs(rz) < 1.1 && P.y > s.y + 0.6 && P.y < s.y + 8) warp(s === ground);
      }
    });
    var up = P.y > C[1] - 40 && Math.hypot(P.x - C[0], P.z - C[2]) < 190;
    stones.forEach(function (s, i) {
      var y = s.y + Math.sin(clock * 0.9 + i * 1.7) * 0.5;
      s.m.position.y = y;
      var ny = C[1] + y;
      var d = ny - s.s.y1;
      // mitfahren
      if (up && X.player.onGround && Math.abs(P.y - s.s.y1) < 0.3 && P.x > s.s.x0 - 0.95 && P.x < s.s.x1 + 0.95 && P.z > s.s.z0 - 0.95 && P.z < s.s.z1 + 0.95) P.y += d;
      s.s.y1 = ny;
      s.s.y0 = ny - 0.8;
    });
    nodes.forEach(function (n) {
      if (!n.busy) {
        var left = (E.data().CrT[n.i] || 0) - now();
        if (left > n.k.wait) E.data().CrT[n.i] = 0; // Uhr verstellt
        // wächst in den letzten 20 Sekunden nach
        var want = left > 20 ? 0 : left > 0 ? 1 - left / 20 : 1;
        if (n.v < want) n.v = Math.min(want, n.v + dt * 0.8);
      }
      n.bump = Math.max(0, n.bump - dt * 5);
      var s = n.s * Math.max(0.12, n.v);
      n.g.scale.set(s * (1 + n.bump * 0.05), s * (1 - n.bump * 0.05), s * (1 + n.bump * 0.05));
      n.g.position.x = n.x + Math.sin(clock * 75) * 0.1 * n.bump;
      n.solid.y1 = n.v > 0.5 ? n.top : n.y - 1;
      if (up && n.v > 0.95 && Math.random() < dt * 1.6) {
        var c = n.k.c;
        Pl.puff({ x: n.x + (Math.random() - 0.5) * 4 * n.s, y: n.y + Math.random() * 6 * n.s, z: n.z + (Math.random() - 0.5) * 4 * n.s, vy: 1.2, s: 1, s2: 0.1, life: 1.2, c: [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255], kind: 1, add: true });
      }
    });
    if (pad && up) {
      pad.position.y = C[1] + PAD.y + Math.sin(clock * 3) * 0.05;
      if (!Pl.mode() && !Pl.busy() && X.player.onGround && Math.hypot(P.x - pad.position.x, P.z - pad.position.z) < 1.9 && Math.abs(P.y - C[1] - PAD.y) < 1.2) fling();
    }
  }
  function prompt(P) {
    if (!ground || P.y < C[1] - 5) return null;
    var best = null;
    nodes.forEach(function (n) {
      if (Math.abs(P.y - n.y) > 3 || n.busy) return;
      var d = Math.hypot(P.x - n.x, P.z - n.z) - 1.7 * n.s;
      if (d > 5 || (best && best.d < d)) return;
      var left = Math.ceil((E.data().CrT[n.i] || 0) - now());
      if (left > 0) {
        best = { id: "cry" + n.i, action: "Wächst nach", object: Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2), poor: true, hold: 0, x: n.x, y: n.y + 3.5, z: n.z, d: d, run: function () {} };
        return;
      }
      best = { id: "cry" + n.i, action: "Aufhacken", object: "💠 " + n.k.Name, hold: 0, x: n.x, y: n.y + 7 * n.s, z: n.z, d: d, run: function () { dig(n); } };
    });
    var w = Math.hypot(P.x - C[0] - WD.x, P.z - C[2] - WD.z) - 2.6;
    if (w < 4.5 && Math.abs(P.y - C[1]) < 3 && (!best || w < best.d)) best = { id: "ward2", action: "Umziehen", object: "👕 Kleiderschrank", hold: 0, x: C[0] + WD.x * 0.86, y: C[1] + 6, z: C[2] + WD.z * 0.86, d: w, run: function () { IM.Look.open("hat"); } };
    return best;
  }
  Pl.place({
    id: "isles",
    icon: "🏝️",
    name: "Himmelsinseln",
    text: "Durchs Portal nach oben: Kristalle hacken, 💠 sammeln",
    x: GP[0],
    z: GP[1],
    ly: 13,
    tx: -12,
    tz: 0,
    build: build,
    tick: tick,
    prompt: prompt,
  });
  /** steht man gerade oben? */
  Is.up = function () {
    return !!(X && X.player && X.player.p.y > C[1] - 12 && Math.hypot(X.player.p.x - C[0], X.player.p.z - C[2]) < 150);
  };
  Is.reset = function () {
    E.data().CrT = {};
    IM.Game.save();
    return [true, "💠 Alle Kristalle sind nachgewachsen"];
  };
  /** für Tests */
  Is._ = function () {
    return { nodes: nodes, stones: stones, dig: dig, fling: fling, top: top, ground: ground, ISLES: ISLES };
  };
})(typeof window !== "undefined" ? window : globalThis);
