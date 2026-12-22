/*
  dance3d.js - Tanzfläche mit Jukebox und Tanzspiel
  =================================================
  Auf der leuchtenden Fläche tanzt jede Figur von allein im Takt. Die Jukebox
  spielt für alle auf dem Server dasselbe Lied (wechselt alle 2 Minuten, wer
  mag, wählt eins aus). Im Tanzspiel kommen Noten auf drei Bahnen: tippen,
  wenn sie unten ankommen. Tasten: A S D, Pfeile oder 1 2 3.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Scenery || !IM.Scenery.SPOTS.dance) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var A = IM.Audio;
  var doc = root.document;
  var D = {};
  IM.Dance = D;
  var X = null;
  var T = null;
  var C = IM.Scenery.SPOTS.dance; // Mitte der Fläche
  var N = 8; // Kacheln je Seite
  var S = 3.3; // Kachelgröße
  var HF = (N * S) / 2;
  var TOP = 0.6;
  var LANE = ["#ff4a8a", "#ffd23a", "#3ad8ff"];
  var LHEX = [0xff4a8a, 0xffd23a, 0x3ad8ff];
  // Schlagzahl -> Zeit der Tanzbewegung (damit die Füße im Takt sind)
  var DK = [0.383, 0.449, 0.4, 0.4, 0.4];

  function sfx(n, v) {
    A.sfx(n, v === undefined ? 0.6 : v);
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  // ------------------------------------------------------------------
  // Welches Lied läuft?
  // ------------------------------------------------------------------
  var over = null; // { i, until }
  function epoch() {
    return Date.now() / 1000;
  }
  function songIndex() {
    if (over && epoch() < over.until) return over.i;
    return Math.floor(epoch() / 120) % A.PARTY.length;
  }
  D.song = songIndex;
  function choose(i, quiet) {
    over = { i: i, until: epoch() + 150 };
    if (!quiet && IM.Net && IM.Net.juke) IM.Net.juke(i);
  }
  var lastTold = 0;
  if (IM.Net) IM.Net.onJuke = function (i, p) {
    choose(i, true);
    if (near && epoch() - lastTold > 10) {
      lastTold = epoch();
      IM.UI.toast("🎵 " + String(p.name).replace(/[<>&"]/g, "") + " spielt: " + A.PARTY[i].T.Name, "info");
    }
  };
  // Takt: aus dem laufenden Lied, sonst aus der Uhr
  function beat() {
    // im Film im Takt der Filmmusik
    if (IM.Cinema && IM.Cinema.active()) {
      var fb = A.beats();
      return fb === null ? (epoch() % 100000) * 2.1 : fb;
    }
    var bpm = A.PARTY[songIndex()].T.bpm;
    var pos = A.playing() && /^party/.test(A.playing()) ? A.songPos() : null;
    if (pos === null) pos = epoch() % 100000;
    return (pos * bpm) / 60;
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var tiles = null;
  var ball = null;
  var cones = [];
  var npcs = [];
  var spk = [];
  var juke = null;
  var glow = null;
  var near = false;
  function build() {
    X = Pl.X;
    T = X.THREE;
    var g = new T.Group();
    g.position.set(C[0], 0, C[1]);
    var mg = new IM.Models.Merger();
    var B = HF + 0.7;
    mg.add("rbox", 0, 0.18, 0, B * 2 + 2.4, 0.42, B * 2 + 2.4, 0x5a4a86);
    mg.add("rbox", 0, 0.32, 0, B * 2, 0.5, B * 2, 0x241a3c);
    // leuchtende Kante
    [[0, B, 1], [0, -B, 1], [B, 0, 0], [-B, 0, 0]].forEach(function (e, i) {
      mg.add("box", e[0], 0.6, e[1], e[2] ? B * 2 : 0.22, 0.12, e[2] ? 0.22 : B * 2, i % 2 ? 0xff4ad0 : 0x3ad8ff, 0, 0, 0, "glow");
    });
    // vier Masten mit Träger, daran die Diskokugel
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p, i) {
      var x = p[0] * (B + 0.5);
      var z = p[1] * (B + 0.5);
      mg.add("cyl", x, 0.35, z, 1.8, 0.7, 1.8, 0x3a3052);
      for (var k = 0; k < 4; k++) mg.add("cyl", x + (k & 1 ? 0.32 : -0.32), 8, z + (k & 2 ? 0.32 : -0.32), 0.16, 15.4, 0.16, 0xc8ccd8, 0, 0, 0, "metal");
      for (k = 0; k < 9; k++) mg.add("box", x, 1.6 + k * 1.6, z, 0.76, 0.1, 0.76, 0x9aa0b4, 0, 0, 0, "metal");
      mg.add("ball", x, 16.2, z, 1.2, 1.2, 1.2, [0xff4ad0, 0x3ad8ff, 0xffd23a, 0x7aff5a][i], 0, 0, 0, "glow");
      IM.World.addSolid(C[0] + x - 0.6, 0, C[1] + z - 0.6, C[0] + x + 0.6, 16, C[1] + z + 0.6, { noRay: true });
    });
    [[0, -1], [0, 1], [1, 0], [-1, 0]].forEach(function (p) {
      var L = (B + 0.5) * 2;
      for (var k = 0; k < 2; k++) mg.add("box", p[0] * (B + 0.5), 15 + k * 0.7, p[1] * (B + 0.5), p[0] ? 0.18 : L, 0.16, p[0] ? L : 0.18, 0xc8ccd8, 0, 0, 0, "metal");
      // Lichterkette
      for (k = -5; k <= 5; k++) mg.add("ball", p[0] ? p[0] * (B + 0.5) : (k * L) / 11.5, 14.5 - (k % 2 ? 0 : 0.35), p[0] ? (k * L) / 11.5 : p[1] * (B + 0.5), 0.46, 0.46, 0.46, [0xffe07a, 0xff7ab8, 0x7af0ff][(k + 6) % 3], 0, 0, 0, "glow");
    });
    // Kreuz-Seile zur Kugel
    var dl = Math.hypot(B, B) * 2;
    mg.add("box", 0, 15.2, 0, dl, 0.12, 0.12, 0x9aa0b4, 0, Math.PI / 4, 0, "metal");
    mg.add("box", 0, 15.2, 0, dl, 0.12, 0.12, 0x9aa0b4, 0, -Math.PI / 4, 0, "metal");
    mg.add("cyl", 0, 14, 0, 0.1, 2.6, 0.1, 0xd8dcea, 0, 0, 0, "metal");
    g.add(mg.build(true));
    IM.World.addSolid(C[0] - B - 1.2, -1, C[1] - B - 1.2, C[0] + B + 1.2, 0.39, C[1] + B + 1.2, { noRay: true });
    IM.World.addSolid(C[0] - B, -1, C[1] - B, C[0] + B, TOP, C[1] + B, { noRay: true });
    // Leuchtkacheln
    tiles = new T.InstancedMesh(new T.BoxGeometry(S - 0.16, 0.12, S - 0.16), new T.MeshBasicMaterial({ color: 0xffffff }), N * N);
    var m4 = new T.Matrix4();
    var c0 = new T.Color(0x2a1a5a);
    for (var i = 0; i < N * N; i++) {
      m4.makeTranslation((i % N) * S - HF + S / 2, TOP - 0.05, Math.floor(i / N) * S - HF + S / 2);
      tiles.setMatrixAt(i, m4);
      tiles.setColorAt(i, c0);
    }
    tiles.frustumCulled = false;
    g.add(tiles);
    ball = Pl.model("discoBall");
    ball.position.y = 12;
    g.add(ball);
    // Lichtkegel
    for (i = 0; i < 4; i++) {
      var geo = new T.CylinderGeometry(0.25, 2.7, 15, 20, 1, true);
      geo.translate(0, -7.5, 0);
      var cm = new T.Mesh(geo, new T.MeshBasicMaterial({ color: [0xff4ad0, 0x3ad8ff, 0xffd23a, 0x7aff5a][i], transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
      cm.position.set((i % 2 ? 1 : -1) * (B - 1), 15, (i < 2 ? -1 : 1) * (B - 1));
      g.add(cm);
      cones.push(cm);
    }
    // Jukebox und Boxen hinten (Blick zur Mine)
    juke = Pl.model("jukebox");
    juke.position.set(0, 0.36, B + 2.9);
    juke.rotation.y = Math.PI;
    juke.scale.setScalar(1.15);
    g.add(juke);
    IM.World.addSolid(C[0] - 2.4, 0, C[1] + B + 1.6, C[0] + 2.4, 7.5, C[1] + B + 4.4, { noRay: true });
    [-1, 1].forEach(function (s) {
      [0, 1].forEach(function (k) {
        var b = Pl.model("speaker");
        b.position.set(s * (6.4 + k * 0.2), k * 5, B + 2.6);
        b.rotation.y = Math.PI + s * 0.32;
        g.add(b);
        spk.push(b);
      });
      IM.World.addSolid(C[0] + s * 6.4 - 1.5, 0, C[1] + B + 1.3, C[0] + s * 6.4 + 1.5, 10, C[1] + B + 3.9, { noRay: true });
    });
    X.scene.add(g);
    if (X.Q >= 2) {
      glow = new T.PointLight(0xff4ad0, 0, 34, 1.5);
      glow.position.set(C[0], 8, C[1]);
      X.scene.add(glow);
    }
    // drei Stammgäste
    [["Disco-Dino", "-4------cc88dd---", -7.4, 6.6, 0], ["Glitzer-Gerd", "-1------4-4a----", 7.2, 6.2, 2], ["Tanja Takt", "-5-----46-1a9b--", 8, -5.4, 4]].forEach(function (d) {
      var L = IM.Look.of(d[0], IM.Look.clean(d[1]));
      L.pickaxe = false;
      var h = IM.Models.human(L);
      h.position.set(C[0] + d[2], TOP, C[1] + d[3]);
      h.rotation.y = Math.PI + (Math.random() - 0.5);
      X.scene.add(h);
      npcs.push({ g: h, i: d[4], k: Math.random() });
    });
  }

  // Farbmuster der Kacheln
  var col = null;
  function paint(b, hot) {
    if (!col) col = new T.Color();
    var bi = Math.floor(b);
    var f = b - bi;
    var pat = Math.floor(bi / 16) % 4;
    var pw = 0.35 + 0.65 * Math.pow(1 - f, 1.6);
    for (var i = 0; i < N * N; i++) {
      var x = i % N;
      var z = Math.floor(i / N);
      var h;
      var on;
      if (pat === 0) {
        on = (x + z + bi) % 2 === 0;
        h = (x * 0.05 + z * 0.09 + bi * 0.11) % 1;
      } else if (pat === 1) {
        var r = Math.max(Math.abs(x - 3.5), Math.abs(z - 3.5)) - 0.5;
        on = Math.floor(b * 2) % 4 === r;
        h = (r * 0.13 + bi * 0.07) % 1;
      } else if (pat === 2) {
        on = (x + bi) % 4 < 2;
        h = (z * 0.08 + bi * 0.13) % 1;
      } else {
        var q = Math.sin(i * 91.7 + bi * 13.3) * 43758.5;
        on = q - Math.floor(q) > 0.55;
        h = (q - Math.floor(q) + bi * 0.03) % 1;
      }
      var hx = hot && hot[i];
      if (hx) col.setHex(hx);
      else col.setHSL(h, 0.95, on ? 0.2 + 0.36 * pw : 0.09);
      tiles.setColorAt(i, col);
    }
    tiles.instanceColor.needsUpdate = true;
  }
  var still = 0;
  var ptT = 0;
  function tick(dt, clock) {
    if (!tiles) return;
    var P = X.player.p;
    var d = Math.hypot(P.x - C[0], P.z - C[1]);
    if (IM.Cinema && IM.Cinema.active()) d = Math.hypot(X.camera.position.x - C[0], X.camera.position.z - C[1]);
    if (d > 190 && !gm) {
      if (near) hush();
      return;
    }
    var b = gm && !gm.learn ? (gm.pos * gm.bpm) / 60 : beat();
    b = Math.max(0, b);
    var f = b - Math.floor(b);
    // ruhiger zeichnen, wenn weit weg
    ptT -= dt;
    if (ptT <= 0) {
      ptT = d < 60 ? 0.05 : 0.25;
      paint(b, gm && gm.hot);
    }
    ball.rotation.y = clock * 0.7;
    cones.forEach(function (c, i) {
      c.rotation.x = Math.sin(clock * 0.9 + i * 1.6) * 0.42 + (i < 2 ? -0.32 : 0.32);
      c.rotation.z = Math.cos(clock * 0.75 + i * 2.1) * 0.42 + (i % 2 ? -0.32 : 0.32);
      c.material.opacity = (IM.Sky && IM.Sky.isNight() ? 0.2 : 0.1) * (0.6 + 0.6 * (1 - f));
    });
    if (glow) {
      glow.color.setHSL((b * 0.06) % 1, 0.9, 0.6);
      glow.intensity = d < 70 ? 0.7 + 0.5 * (1 - f) : 0;
    }
    var pump = 1 + 0.05 * Math.pow(1 - f, 3);
    spk.forEach(function (s) {
      s.scale.set(pump, 1 + (pump - 1) * 0.6, pump);
    });
    juke.scale.set(1.15 * (2 - pump), 1.15 * pump, 1.15);
    npcs.forEach(function (n) {
      n.g.visible = d < 120;
      if (d > 85) return;
      var id = (n.i + Math.floor(b / 32)) % 5;
      IM.Models.animHuman(n.g, b * DK[id] + n.k * 0, Pl.DANCES[id].Id, 1);
      IM.Models.blendHuman(n.g, dt, 10);
    });
    // auf der Fläche tanzt man von allein
    var on = P.y < 3 && Math.abs(P.x - C[0]) < HF && Math.abs(P.z - C[1]) < HF && X.player.onGround;
    still = on && X.player.speed < 0.15 && !Pl.mode() && !Pl.busy() ? still + dt : 0;
    var dc = Pl.dancing();
    if (still > 0.9 && !dc) Pl.dance(Math.floor(b / 16) % 5, true);
    if (on && dc && dc.i < 5) dc.t = b * DK[dc.i];
    if (d < 40 && Math.random() < dt * 7) Pl.puff({ x: C[0] + (Math.random() - 0.5) * 2 * HF, y: 1, z: C[1] + (Math.random() - 0.5) * 2 * HF, vy: 2.4, s: 0.6, s2: 0.1, life: 1.6, c: [[1, 0.4, 0.8], [0.4, 0.9, 1], [1, 0.9, 0.4]][Math.floor(Math.random() * 3)], kind: 1, add: true });
    // Musik nur in der Nähe
    if (gm) return;
    var hear = d < 62 && P.y < 40 && !(IM.Cinema && IM.Cinema.active()) && !(IM.Fight && IM.Fight.active && IM.Fight.active());
    if (hear) {
      var id2 = A.PARTY[songIndex()].Id;
      var cur = A.playing();
      if (cur !== id2 && (!cur || cur === "day" || cur === "night" || /^party/.test(cur))) {
        A.music(null);
        A.music(id2, 2);
      }
      A.partyVol(clamp((62 - d) / 42, 0, 1) * 0.85);
      if (!near && d < 24 && !Pl.seen("dance")) {
        Pl.note("dance");
        E.banner("🪩 Tanzfläche!", "Stell dich drauf und tanze – oder starte das Tanzspiel");
      }
      near = true;
    } else if (near) hush();
  }
  function hush() {
    near = false;
    if (/^party/.test(A.playing() || "")) A.music(null);
  }

  // ------------------------------------------------------------------
  // Tanzspiel
  // ------------------------------------------------------------------
  var gm = null;
  D.game = function () {
    return gm;
  };
  var LEAD = 1.55; // so lange ist eine Note unterwegs
  /** Noten aus der Melodie des Liedes, immer gleich für jedes Lied */
  D.chart = function (i) {
    var Tk = A.PARTY[i].T;
    var s16 = 60 / Tk.bpm / 4;
    var out = [];
    var last = -9;
    var lane = 1;
    var prev = 0;
    var total = Math.round(33 / (s16 * 16)) * 16; // ganze Takte, rund 33 Sekunden
    for (var k = 32; k < total; k++) {
      var n = Tk.tune[k % 64];
      var part = k / total;
      if (n === null) {
        // später füllen Trommelschläge die Lücken
        if (part < 0.5 || Tk.clap[k % 16] !== "x") continue;
        n = prev + 5;
      }
      var gap = part < 0.35 ? 4 : part < 0.7 ? 3 : 2;
      if (k - last < Math.max(gap, Math.ceil(0.21 / s16))) continue;
      var d = n - prev;
      lane = d > 0 ? lane + 1 : d < 0 ? lane - 1 : lane;
      if (lane > 2) lane = d > 4 ? 0 : 1;
      if (lane < 0) lane = d < -4 ? 2 : 1;
      out.push({ t: k * s16, l: lane });
      // Doppelnoten im letzten Teil auf der Eins
      if (part > 0.6 && k % 32 === 0) out.push({ t: k * s16, l: (lane + 1) % 3 });
      prev = n;
      last = k;
    }
    return { notes: out, len: total * s16 };
  };
  function start() {
    if (Pl.mode() || Pl.busy() || gm) return;
    var i = songIndex();
    var c = D.chart(i);
    var P = X.player;
    P.p.set(C[0], TOP + 0.02, C[1]);
    P.v.set(0, 0, 0);
    P.face = Math.PI;
    P.speed = 0;
    gm = { i: i, bpm: A.PARTY[i].T.bpm, notes: c.notes, len: c.len, pos: -0.6, max: c.notes.length * 300, next: 0, pts: 0, combo: 0, best: 0, hit: 0, perf: 0, fever: 0, hot: {}, st: "play", t: 0, dance: 0, cp: null };
    var el = doc.createElement("div");
    el.id = "danceHud";
    el.innerHTML =
      '<div class="dn-road"><div class="dn-in">' + [0, 1, 2].map(function (l) { return '<div class="dn-lane" style="--c:' + LANE[l] + '"></div>'; }).join("") + '<div class="dn-notes"></div></div></div>' +
      '<div class="dn-pads">' + [0, 1, 2].map(function (l) { return '<div class="dn-pad" style="--c:' + LANE[l] + '"><i>' + ["A", "S", "D"][l] + '</i><span class="tap-hand">👆</span></div>'; }).join("") + "</div>" +
      '<div class="dn-tip" hidden></div><div class="dn-word"></div><div class="dn-top"><b class="dn-pts">0</b><span class="dn-combo"></span><div class="dn-bar"><i></i><u style="left:45%"></u><u style="left:70%"></u><u style="left:90%"></u></div><small>' + A.PARTY[i].T.Icon + " " + A.PARTY[i].T.Name + '</small></div><button class="btn btn-small btn-red dg-x">✖</button><div class="dg-end"></div>';
    doc.getElementById("app").appendChild(el);
    el.querySelector(".dg-x").addEventListener("click", stop);
    gm.el = el;
    gm.box = el.querySelector(".dn-notes");
    gm.pads = el.querySelectorAll(".dn-pad");
    gm.word = el.querySelector(".dn-word");
    doc.body.classList.add("partying");
    Pl.setMode({ id: "dance", code: 10, clean: true, abort: stop, step: step, cam: cam, pose: pose });
    Pl.mode().code = 10;
    if (Pl.seen("dancetut")) music();
    else {
      // beim ersten Mal: drei Noten in Ruhe üben, dann erst die Musik
      gm.learn = { l: 0, p: 0, el: null };
      A.partyVol(0.3);
    }
  }
  function music() {
    A.music(null);
    A.music(A.PARTY[gm.i].Id, 3);
    A.partyVol(1);
    gm.pos = -0.6;
    gm.last = 0;
    say(root.matchMedia && root.matchMedia("(pointer: coarse)").matches ? "Tippe die Bahnen im Takt!" : "Tasten A · S · D im Takt!", "info");
  }
  function stop() {
    if (!gm) return;
    if (gm.el.parentNode) gm.el.parentNode.removeChild(gm.el);
    gm = null;
    doc.body.classList.remove("partying");
    Pl.setMode(null);
    X.player.onGround = true;
    A.music(null);
  }
  D.stop = stop;
  function hint(t) {
    var e = gm.el.querySelector(".dn-tip");
    if (e.textContent !== t) e.textContent = t;
    e.hidden = !t;
  }
  function learnStep(dt) {
    var L = gm.learn;
    if (!L.el) {
      L.el = doc.createElement("div");
      L.el.className = "dn-n";
      L.el.style.cssText = "left:" + L.l * 33.333 + "%;--c:" + LANE[L.l];
      L.el.innerHTML = "<i></i>";
      gm.box.appendChild(L.el);
      if (!L.l) hint("Gleich kommt eine Note unten an …");
    }
    L.p = Math.min(1, L.p + dt / 1.7);
    L.el.style.transform = "translate3d(0," + (L.p * gm.box.clientHeight).toFixed(1) + "px,0)";
    if (L.p >= 1 && !L.now) {
      L.now = true;
      gm.pads[L.l].classList.add("now");
      hint(IM.UI.touch ? "JETZT hier tippen!" : "JETZT Taste " + ["A", "S", "D"][L.l] + " drücken!");
    }
  }
  function learnPress(l) {
    var L = gm.learn;
    if (l !== L.l || L.p < 0.93) {
      if (l !== L.l && L.now) hint("Tippe auf das Feld mit dem Finger!");
      return;
    }
    gm.pads[l].classList.remove("now");
    gm.box.removeChild(L.el);
    splash(l, 2);
    sfx("coins", 0.4);
    say("PERFEKT", "q2");
    if (l < 2) {
      gm.learn = { l: l + 1, p: 0, el: null };
      hint(l ? "Und noch eine!" : "Super! Weiter so …");
      return;
    }
    gm.learn = null;
    hint("");
    Pl.note("dancetut");
    music();
    say("Jetzt mit Musik!", "info");
  }
  function say(t, c) {
    var w = gm.word;
    w.textContent = t;
    w.className = "dn-word " + c;
    void w.offsetWidth;
    w.className = "dn-word go " + c;
  }
  function pose() {
    if (gm.st === "end") return { mode: gm.stars ? "victory" : "talk", t: gm.t };
    var b = gm.learn ? beat() : Math.max(0, (gm.pos * gm.bpm) / 60);
    return { mode: Pl.DANCES[gm.dance].Id, t: b * DK[gm.dance] };
  }
  function press(l) {
    if (!gm) return;
    if (gm.st === "end") {
      if (gm.t > 1.3) stop();
      return;
    }
    var pad = gm.pads[l];
    pad.classList.remove("hit");
    void pad.offsetWidth;
    pad.classList.add("hit");
    if (gm.learn) return learnPress(l);
    var best = null;
    var bd = 0.19;
    for (var k = gm.next; k < gm.notes.length && gm.notes[k].t < gm.pos + 0.25; k++) {
      var n = gm.notes[k];
      if (n.done || n.l !== l) continue;
      var a = Math.abs(n.t - gm.pos);
      if (a < bd) {
        bd = a;
        best = n;
      }
    }
    // daneben getippt zählt nicht als Fehler, nur zu spät
    if (best) score(best, bd < 0.085 ? 2 : 1);
  }
  D.press = press;
  /** im Film sofort im neuen Takt zeichnen */
  D.wake = function () {
    ptT = 0;
  };
  function score(n, q) {
    n.done = true;
    if (n.el) {
      n.el.className = q ? "dn-n pop" : "dn-n miss";
      n.fade = 0.25;
    }
    if (q) {
      gm.combo++;
      gm.best = Math.max(gm.best, gm.combo);
      gm.hit++;
      if (q === 2) gm.perf++;
      gm.pts += q === 2 ? 300 : 150;
      if (gm.combo % 10 === 0) {
        say(gm.combo + "er Combo! 🔥", "q2");
        sfx("sparkle", 0.35);
        gm.dance = (gm.dance + 1) % 5;
        Pl.mode().code = 10 + gm.dance;
      } else say(q === 2 ? "PERFEKT" : "Gut", "q" + q);
      splash(n.l, q);
      if (navigator.vibrate && q === 2) {
        try { navigator.vibrate(12); } catch (e) { /* egal */ }
      }
    } else {
      if (gm.combo > 5) sfx("sad", 0.2);
      gm.combo = 0;
      say("Verpasst", "q0");
    }
    gm.el.querySelector(".dn-pts").textContent = gm.pts.toLocaleString("de-DE");
    gm.el.querySelector(".dn-combo").textContent = gm.combo > 2 ? gm.combo + "x" : "";
    gm.el.querySelector(".dn-bar i").style.width = Math.min(100, (gm.pts / gm.max) * 100) + "%";
    gm.el.classList.toggle("fire", gm.combo >= 10);
  }
  // Treffer lässt einen Ring aus Kacheln in der Bahnfarbe aufleuchten
  function splash(l, q) {
    gm.rings = gm.rings || [];
    gm.rings.push({ x: 5.5 - l * 2, r: 0, c: LHEX[l], m: q === 2 ? 5 : 3 });
    if (q === 2) Pl.sparkle(5, C[0] + (1 - l) * 6, TOP + 1, C[1] - 3, [[1, 0.35, 0.6], [1, 0.85, 0.3], [0.3, 0.85, 1]][l], 6, 0.8);
  }
  function step(dt) {
    var P = X.player;
    P.p.set(C[0], TOP + 0.02, C[1]);
    P.v.set(0, 0, 0);
    P.face = Math.PI;
    P.speed = 0;
    P.onGround = true;
    var o = gm;
    o.t += dt;
    // Kachel-Ringe
    o.hot = {};
    (o.rings || []).forEach(function (r) {
      r.r += dt * 13;
      for (var i = 0; i < N * N; i++) {
        var d = Math.hypot((i % N) - r.x, Math.floor(i / N) - 2.5);
        if (Math.abs(d - r.r) < 0.75) o.hot[i] = r.c;
      }
    });
    o.rings = (o.rings || []).filter(function (r) { return r.r < r.m; });
    if (o.st === "end") return;
    if (o.learn) return learnStep(dt);
    // Zeit: echte Uhr, sanft an die Musik angeglichen
    var now = root.performance.now() / 1000;
    var real = o.last ? Math.min(0.25, now - o.last) : 0;
    o.last = now;
    o.pos += real;
    var sp = A.songPos();
    if (sp !== null) {
      var df = sp - o.pos;
      if (Math.abs(df) > 0.6 && o.pos < 1.5) o.pos = sp;
      else o.pos += clamp(df, -0.9 * real, 0.9 * real) * 0.6;
    }
    for (var k = o.next; k < o.notes.length; k++) {
      var n = o.notes[k];
      var left = n.t - o.pos;
      if (left > LEAD) break;
      if (!n.el && !n.gone) {
        n.el = doc.createElement("div");
        n.el.className = "dn-n";
        n.el.style.cssText = "left:" + n.l * 33.333 + "%;--c:" + LANE[n.l];
        n.el.innerHTML = "<i></i>";
        o.box.appendChild(n.el);
      }
      if (!n.done && left < -0.19) score(n, 0);
      if (n.done) {
        n.fade -= real;
        if (n.fade <= 0 && n.el) {
          o.box.removeChild(n.el);
          n.el = null;
          n.gone = true;
        }
      } else n.el.style.transform = "translate3d(0," + ((1 - left / LEAD) * o.box.clientHeight).toFixed(1) + "px,0)";
    }
    while (o.next < o.notes.length && o.notes[o.next].gone) o.next++;
    if (o.pos > o.len + 0.4 || (o.next >= o.notes.length && o.pos > o.notes[o.notes.length - 1].t + 1.2)) finish();
  }
  function finish() {
    var o = gm;
    var k = o.pts / o.max;
    var stars = k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.45 ? 1 : 0;
    o.st = "end";
    o.t = 0;
    o.stars = stars;
    var d = E.data();
    var rec = o.pts > (d.DanceBest[o.i] || 0);
    var had = d.DanceBest[o.i] || 0;
    if (rec) d.DanceBest[o.i] = o.pts;
    var full = o.hit === o.notes.length;
    var txt = "";
    if (stars) {
      E.count("party", stars);
      var fair = Pl.fair("dance", 45);
      txt = E.give({ sec: Math.round((40 + 160 * k) * fair), shards: fair === 1 ? [0, 1, 2, 4][stars] + (full ? 2 : 0) : 0, xp: Math.round((4 + stars * 4) * fair) });
    } else txt = "Beim nächsten Mal klappt es!";
    IM.Progress.addCounter("Dance");
    IM.Progress.ensureQuests();
    IM.Game.save();
    var s = "";
    for (var i = 0; i < 3; i++) s += '<i class="' + (i < stars ? "on" : "") + '" style="animation-delay:' + (0.15 + i * 0.18) + 's">★</i>';
    o.el.classList.add("over");
    o.el.querySelector(".dg-end").innerHTML = '<div class="dg-stars">' + s + "</div><b>" + (full ? "KEINE EINZIGE VERPASST!" : ["Weiter üben!", "Guter Tanz!", "Super Tanz!", "TANZSTAR!"][stars]) + "</b><span>" + o.pts.toLocaleString("de-DE") + " Punkte" + (rec && had ? " – neuer Rekord!" : "") + " · beste Combo " + o.best + "x</span><span>" + txt + "</span><small>Tippen zum Weitermachen</small>";
    if (stars) {
      IM.UI.confetti(40 + stars * 40);
      sfx("fanfare", 0.7);
      sfx("crowd", 0.5);
      if (IM.Show && IM.Show.fireworks && stars === 3) IM.Show.fireworks(5);
    } else sfx("sad", 0.5);
    A.partyVol(0.35);
  }
  function cam(camera, dt, setFov, base) {
    var o = gm;
    var a = Math.PI + Math.sin(o.t * 0.22) * 0.5;
    var end = o.st === "end";
    var r = end ? 9.5 : 12.5;
    var W = o.w || (o.w = new T.Vector3());
    var L = o.l || (o.l = new T.Vector3());
    if (end) a = Math.PI + Math.sin(o.t * 0.4) * 0.6;
    W.set(C[0] + Math.sin(a) * r, TOP + (end ? 4.4 : 5.4), C[1] + Math.cos(a) * r);
    // die Figur steht im oberen Bild, unten laufen die Noten
    L.set(C[0], TOP + (end ? 2.2 : 0.1), C[1]);
    if (!o.cp) {
      o.cp = camera.position.clone();
      o.cl = L.clone();
    }
    o.cp.lerp(W, Math.min(1, dt * 4));
    o.cl.lerp(L, Math.min(1, dt * 5));
    camera.position.copy(o.cp);
    camera.lookAt(o.cl);
    var b = Math.max(0, (o.pos * o.bpm) / 60);
    setFov(base - 8 - (end ? 0 : 1.6 * Math.pow(1 - (b % 1), 3)));
    return true;
  }
  /** Bahn unter dem Finger: links von der Mitte-Bahn, Mitte, rechts */
  function laneAt(x) {
    var r = gm.pads[1].getBoundingClientRect();
    return x < r.left ? 0 : x > r.right ? 2 : 1;
  }
  root.addEventListener("pointerdown", function (e) {
    if (!gm || (e.target && e.target.closest && e.target.closest("button"))) return;
    press(laneAt(e.clientX));
  }, true);
  var KEYS = { KeyA: 0, KeyS: 1, KeyD: 2, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2, Digit1: 0, Digit2: 1, Digit3: 2, KeyJ: 0, KeyK: 1, KeyL: 2 };
  root.addEventListener("keydown", function (e) {
    if (!gm || e.repeat) return;
    if (KEYS[e.code] !== undefined) press(KEYS[e.code]);
    else if (e.code === "Escape" || e.code === "KeyQ") stop();
    else if (gm.st === "end" && /^(Space|Enter|KeyE)$/.test(e.code)) press(1);
  });

  // ---- Lied aussuchen ----
  function openJuke() {
    if (Pl.mode() || Pl.busy()) return;
    var el = doc.createElement("div");
    el.id = "jukeBox";
    function draw() {
      var d = E.data();
      el.innerHTML = '<div class="jk-card"><div class="wd-head"><b>🎵 Jukebox</b><button class="btn btn-small btn-red" data-x="1">✖</button></div><div class="jk-list">' + A.PARTY.map(function (s, i) {
        return '<button class="' + (songIndex() === i ? "on" : "") + '" data-i="' + i + '"><i>' + s.T.Icon + "</i><b>" + s.T.Name + "</b><small>" + (d.DanceBest[i] ? "Rekord " + d.DanceBest[i].toLocaleString("de-DE") : s.T.bpm + " Schläge") + "</small></button>";
      }).join("") + '</div><div class="wd-foot"><span>Alle auf dem Server hören dein Lied.</span><button class="btn btn-green btn-big" data-g="1">🕺 Tanzspiel</button></div></div>';
    }
    draw();
    function close() {
      if (el.parentNode) el.parentNode.removeChild(el);
      Pl.setMode(null);
    }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) {
        if (e.target === el) close();
        return;
      }
      if (b.dataset.i !== undefined) {
        var i = +b.dataset.i;
        if (i !== songIndex()) {
          choose(i);
          sfx("coins", 0.4);
        }
        draw();
      } else {
        close();
        if (b.dataset.g) start();
      }
    });
    doc.getElementById("app").appendChild(el);
    sfx("tick", 0.5);
    Pl.setMode({ id: "juke", clean: true, abort: close, step: function () { X.player.v.set(0, 0, 0); X.player.speed = 0; }, cam: null, pose: function () { return null; } });
  }

  Pl.place({
    id: "dance",
    icon: "🪩",
    name: "Tanzfläche",
    text: "Jukebox, Musik und das Tanzspiel",
    x: C[0],
    z: C[1],
    ly: 18,
    tx: 0,
    tz: -20,
    build: build,
    tick: tick,
    prompt: function (P) {
      if (P.y > 5) return null;
      var dj = Math.hypot(P.x - C[0], P.z - (C[1] + HF + 2.4));
      if (dj < 6.5) return { id: "juke", action: "Lied wählen", object: "🎵 Jukebox", hold: 0, x: C[0], y: 7, z: C[1] + HF + 2.6, d: dj - 2, run: openJuke };
      var d = Math.hypot(P.x - C[0], P.z - C[1]);
      return Math.abs(P.x - C[0]) < HF && Math.abs(P.z - C[1]) < HF ? { id: "dgame", action: "Tanzspiel", object: "🪩 " + A.PARTY[songIndex()].T.Name, hold: 0, x: C[0], y: 7, z: C[1], d: d * 0.4, run: start } : null;
    },
  });
  D.start = function () {
    if (Pl.mode() || Pl.busy() || !tiles) return [false, "Gerade nicht möglich"];
    IM.UI.closePanel();
    X.player.p.set(C[0], TOP + 0.02, C[1]);
    start();
    return [!!gm, gm ? "🪩 Los geht's!" : "Gerade nicht möglich"];
  };
})(typeof window !== "undefined" ? window : globalThis);
