/*
  winter.js - Winterzauber (1. Dezember bis 6. Januar)
  ====================================================
  Auf der Wiese steht ein großer Weihnachtsbaum: jeden Tag ein Geschenk. Alle
  10 Minuten fliegt der Rentier-Schlitten über die Straße und wirft Geschenke
  an Fallschirmen ab (nach der Uhr, also bei allen Spielern gleichzeitig; jeder
  sammelt seine eigenen). Neben dem Baum liegen Schneebälle: Schlagen heißt
  dann werfen - auf Schneemänner, Raufbolde und Mitspieler (nur Spaß).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Extra) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var U = IM.UI;
  var G = IM.Game;
  var F = IM.Formulas;
  var Wi = {};
  IM.Winter = Wi;
  var PACK = "assets_winter";
  var KEY = "IdleMiner_Winter";
  var AT = [-76, 113];
  var PILE = [-66, 102.5];
  var MEN = [[-93, 103, 0.35], [-61, 118, -0.5], [-91, 124, 0.6]];
  var PERIOD = 600;
  var OFFSET = 130;
  var N = 8; // Geschenke je Flug
  var FLY = 25; // Sekunden für den Flug
  var DROP = 5; // so lange sinkt ein Geschenk
  var LIVE = 100; // danach verschwinden sie
  var H = 20; // über der Straße tief, außen hoch über die Achterbahn
  var LANE = 82;
  var X = null;
  var T = null;
  var forced = null; // { at, id }
  var tree = null;
  var men = [];
  var sled = null;
  var gifts = null; // { id, list }
  var balls = 0;
  var shots = [];
  var near = false;
  var over = null; // Admin: true = an, false = aus

  try {
    var raw = root.localStorage.getItem(KEY);
    if (raw === "1") over = true;
    else if (raw === "0") over = false;
  } catch (e) {
    /* egal */
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function season(d) {
    var m = d.getMonth();
    return m === 11 || (m === 0 && d.getDate() <= 6);
  }
  var onAt = 0;
  var onVal = false;
  /** ist gerade Winterzauber? */
  Wi.on = function () {
    if (over !== null) return over;
    var n = Date.now();
    if (n - onAt > 5000) {
      onAt = n;
      onVal = season(new Date(n));
    }
    return onVal;
  };
  /** so viel Schnee bleibt mindestens liegen */
  Wi.snow = function () {
    return Wi.on() ? 0.5 : 0;
  };
  function dayKey() {
    var d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  function holy() {
    var d = new Date();
    return d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26;
  }
  function int(v, hi) {
    return typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0;
  }
  Wi.clean = function (r) {
    r = r && typeof r === "object" ? r : {};
    return { Day: int(r.Day, 99999999), Slot: int(r.Slot, 1e9), Got: int(r.Got, 255), Pet: int(r.Pet, 9999) };
  };
  function data() {
    var d = E.data();
    if (!d.Winter) d.Winter = Wi.clean(null);
    return d.Winter;
  }
  function rnd(slot, k) {
    var x = Math.sin((slot % 100003) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function busy() {
    return !!((IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active()));
  }
  /** { id, t } - t = Sekunden seit Start des Fluges */
  function flight() {
    var n = Date.now() / 1000;
    if (forced) {
      if (n < forced.at + LIVE) return { id: forced.id, t: n - forced.at };
      forced = null;
    }
    var s = Math.floor((n - OFFSET) / PERIOD);
    return { id: s, t: n - OFFSET - s * PERIOD };
  }
  function start(delay) {
    forced = { at: Date.now() / 1000 + (delay || 0), id: 900000000 + (Math.floor(Date.now() / 1000) % 90000000) };
  }

  // ------------------------------------------------------------------
  // Baum, Schneebälle, Schneemänner
  // ------------------------------------------------------------------
  function put() {
    var g = new T.Group();
    g.position.set(AT[0], 0, AT[1]);
    g.add(Pl.model("wzBaum"));
    X.scene.add(g);
    var p = Pl.model("wzBaelle");
    p.position.set(PILE[0], 0, PILE[1]);
    X.scene.add(p);
    MEN.forEach(function (q) {
      var s = new T.Group();
      s.position.set(q[0], 0, q[1]);
      s.rotation.y = Math.PI + q[2];
      s.add(Pl.model("wzMann"));
      X.scene.add(s);
      men.push({ g: s, x: q[0], z: q[1], hp: 2, sh: 0, back: 0 });
    });
    tree = { g: g, pile: p, solid: false };
    solids();
  }
  function solids() {
    if (tree.solid || !Wi.on()) return;
    tree.solid = true;
    IM.World.addSolid(AT[0] - 1.6, 0, AT[1] - 1.6, AT[0] + 1.6, 16, AT[1] + 1.6);
    IM.World.addSolid(PILE[0] - 1.3, 0, PILE[1] - 1.3, PILE[0] + 1.3, 1.2, PILE[1] + 1.3);
  }
  function show(v) {
    tree.g.visible = v;
    tree.pile.visible = v;
    men.forEach(function (m) {
      m.g.visible = v && m.back <= 0;
    });
  }
  function tickMen(dt) {
    men.forEach(function (m) {
      if (m.back > 0) {
        m.back -= dt;
        if (m.back <= 0) {
          m.hp = 2;
          m.pop = 0;
          m.g.visible = true;
        }
        return;
      }
      if (m.pop !== undefined && m.pop < 1) m.pop = Math.min(1, m.pop + dt * 1.8);
      m.sh = Math.max(0, m.sh - dt * 2.6);
      var s = m.pop === undefined || m.pop >= 1 ? 1 : 1 + Math.sin(m.pop * Math.PI) * 0.25 - (1 - m.pop) * 0.9;
      m.g.scale.set(s, s * (1 - m.sh * 0.14), s);
      m.g.rotation.z = Math.sin(m.sh * 22) * 0.12 * m.sh;
    });
  }

  // ------------------------------------------------------------------
  // Tägliches Geschenk
  // ------------------------------------------------------------------
  function fresh() {
    return !!G.data && data().Day !== dayKey();
  }
  Wi.fresh = fresh;
  Wi.open = function () {
    if (!Wi.on() || !fresh()) return U.toast("🎄 Morgen liegt hier ein neues Geschenk!", "info");
    var d = data();
    d.Day = dayKey();
    var big = holy();
    var r = { sec: big ? 3600 : 1500, item: true, spin: big ? 3 : 1, xp: 25 };
    if (big) r.gems = 5;
    var got = E.give(r);
    var pet = null;
    // an Weihnachten einmal ein goldener Pinguin
    var y = new Date().getFullYear();
    if (big && d.Pet !== y) {
      pet = G.addPet("Penguin_G", true);
      if (pet) d.Pet = y;
    }
    E.count("gift", 1);
    G.save();
    var o = AT;
    Pl.sparkle(70, o[0], 3, o[1] - 7, [1, 0.85, 0.35], 12, 11);
    if (IM.Vfx && X.Q > 0) IM.Vfx.firework(o[0], 24, o[1], 0xffd23a);
    sfx("fanfare", 0.8);
    sfx("glocken", 0.9);
    U.popup(
      '<div class="popup wz-win" style="--rc:#e0323e"><h2>🎄 ' + (big ? "Frohe Weihnachten!" : "Dein Winter-Geschenk") + '</h2><div class="wz-box">' + (pet ? U.bild("pet:Penguin_G", "🐧") : "🎁") + "</div>" +
        (pet ? "<p><b>Ein goldener Pinguin</b> läuft jetzt mit dir mit!</p>" : "") + '<p class="wz-got">' + got + '</p><p class="note">Morgen liegt hier wieder eins.</p><div class="btns">' + U.h.btn("btn-green btn-big", "Danke!", "popupClose") + "</div></div>"
    );
    U.confetti(big ? 160 : 90);
  };

  // ------------------------------------------------------------------
  // Schlitten
  // ------------------------------------------------------------------
  function santa() {
    var L = IM.Story.brunoLook();
    L.hat = "santa";
    L.hatColor = 0xd8202e;
    L.shirt = 0xd8202e;
    L.pants = 0xb01824;
    L.outfit = "hoodie";
    L.jacket = 0;
    return IM.Models.human(L);
  }
  function makeSled() {
    var g = new T.Group();
    var s = Pl.model("wzSchlitten");
    g.add(s);
    var man = santa();
    man.position.set(0, 1.0, 0.1);
    g.add(man);
    var rs = [];
    var rows = X.Q > 0 ? 2 : 1;
    for (var r = 0; r < rows; r++)
      [-1, 1].forEach(function (sd) {
        var m = Pl.makeMount("ren");
        m.g.position.set(sd * 1.7, -0.4, 9.5 + r * 7.5);
        g.add(m.g);
        rs.push(m);
      });
    // Zügel
    var pts = [];
    [-1, 1].forEach(function (sd) {
      for (var r2 = 0; r2 < rows; r2++) {
        var z0 = r2 ? 11.2 : 3.2;
        pts.push(sd * 1.3, 2.9, z0, sd * 1.7, 3.0, 9.2 + r2 * 7.5);
      }
    });
    var lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    var ln = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x8a5a2a }));
    ln.userData.disposable = true;
    g.add(ln);
    X.scene.add(g);
    return { g: g, man: man, rs: rs, bell: 0 };
  }
  Wi.makeSled = makeSled;
  function dropSled() {
    if (!sled) return;
    X.scene.remove(sled.g);
    if (X.disposeTree) X.disposeTree(sled.g);
    sled = null;
  }
  function path(t) {
    var k = t / FLY;
    var x = -300 + k * 600;
    var up = clamp((Math.abs(x) - 66) / 80, 0, 1);
    return { x: x, y: H + Math.sin(t * 1.3) * 1.3 + up * up * (3 - 2 * up) * 34, z: LANE + Math.sin(t * 0.55) * 6 };
  }
  function animSled(dt, t, clock) {
    var p = path(t);
    var q = path(t + 0.1);
    var g = sled.g;
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(-Math.atan2(q.y - p.y, q.x - p.x), Math.atan2(q.x - p.x, q.z - p.z), 0, "YXZ");
    liven(sled, dt, clock);
    if (X.Q > 0 && Math.random() < dt * 26) Pl.sparkle(1, p.x - 4, p.y + 1, p.z + (Math.random() - 0.5) * 3, Math.random() < 0.5 ? [1, 0.9, 0.5] : [0.8, 0.9, 1], 2, 1);
  }
  function liven(s, dt, clock) {
    s.rs.forEach(function (m, i) {
      Pl.animMount(m, dt, 1.6, false, clock + i * 0.4);
    });
    IM.Models.animHuman(s.man, clock * 1.6, "sit", 1);
    var L = s.man.userData.limbs;
    if (L && L.armR) {
      L.armR.rotation.set(0, 0, 0);
      L.armR.rotation.z = -2.5 + Math.sin(clock * 7) * 0.35;
    }
  }
  Wi.liven = liven;
  function spotOf(id, i) {
    return { x: -92 + i * 25 + rnd(id, i) * 12, z: i % 2 ? 65.5 + rnd(id, i + 20) * 3 : 92 + rnd(id, i + 20) * 3.5 };
  }
  function dropAt(x) {
    return ((x + 300) / 600) * FLY;
  }
  function makeGifts(f) {
    var d = data();
    if (d.Slot !== f.id) {
      d.Slot = f.id;
      d.Got = 0;
    }
    var L = [];
    for (var i = 0; i < N; i++) {
      if (d.Got & (1 << i)) continue;
      var s = spotOf(f.id, i);
      var g = new T.Group();
      var box = Pl.model("wzPaket" + (i % 4));
      var ch = Pl.model("wzSchirm");
      ch.position.y = 1.7;
      g.add(box);
      g.add(ch);
      g.visible = false;
      X.scene.add(g);
      L.push({ i: i, g: g, box: box, ch: ch, x: s.x, z: s.z, t0: dropAt(s.x), land: false });
    }
    gifts = { id: f.id, list: L };
  }
  function dropGifts() {
    if (!gifts) return;
    gifts.list.forEach(function (o) {
      X.scene.remove(o.g);
    });
    gifts = null;
  }
  function pick(o) {
    X.scene.remove(o.g);
    gifts.list.splice(gifts.list.indexOf(o), 1);
    var d = data();
    if (d.Slot === gifts.id) d.Got |= 1 << o.i;
    var item = Math.random() < 0.12;
    var got = E.give({ sec: 60, item: item, xp: 3 });
    E.count("gift", 1);
    Pl.sparkle(26, o.x, o.g.position.y + 1.5, o.z, [[1, 0.4, 0.4], [0.4, 0.7, 1], [0.4, 1, 0.5], [0.8, 0.5, 1]][o.i % 4], 7, 9);
    sfx("coins", 0.6);
    sfx("glocken", 0.5);
    var lb = X.addLabel("wl-hit crit", "🎁 " + got, o.x, 5, o.z, 200);
    root.setTimeout(function () {
      X.removeLabel(lb);
    }, 1300);
    if (d.Got === 255) {
      E.data().Spins++;
      E.banner("🎁 Alle Geschenke gefangen!", "Dafür gibt es einen Dreh am Glücksrad");
      U.confetti(90);
      sfx("fanfare", 0.8);
    }
  }
  function tickFlight(dt, clock) {
    var f = flight();
    var P = X.player.p;
    var ok = !busy() && !IM.Progress.inTutorial();
    var fly = ok && f.t >= 0 && f.t < FLY;
    if (fly && !sled) {
      sled = makeSled();
      if (!Pl.seen("schlitten")) {
        Pl.note("schlitten");
        E.banner("🎅 Der Schlitten kommt!", "Fang die Geschenke auf der Straße");
      } else U.news("🎅 Der Schlitten fliegt über die Straße! 🎁", "gold");
    }
    if (sled && !fly) dropSled();
    if (sled) {
      animSled(dt, f.t, clock);
      sled.bell -= dt;
      var d = Math.hypot(sled.g.position.x - P.x, sled.g.position.z - P.z);
      if (sled.bell <= 0 && d < 170) {
        sled.bell = 0.95;
        sfx("schellen", clamp(1 - d / 180, 0.08, 0.6));
      }
    }
    if (gifts && (gifts.id !== f.id || f.t > LIVE || !ok)) dropGifts();
    if (ok && !gifts && f.t >= 0 && f.t < LIVE - 8 && (data().Slot !== f.id || data().Got !== 255)) makeGifts(f);
    if (!gifts) return;
    gifts.list.slice().forEach(function (o) {
      var t = f.t - o.t0;
      o.g.visible = t >= 0;
      if (t < 0) return;
      var k = Math.min(1, t / DROP);
      var s = path(o.t0);
      // erst fallen, dann am Schirm pendeln
      var e = Math.min(1, t / 1.4);
      var y = k < 1 ? s.y - 1 - e * e * 5 - ((s.y - 6) * Math.max(0, t - 0.6)) / (DROP - 0.6) : 0;
      y = Math.max(0, y);
      var m = 1 - Math.pow(1 - k, 1.6);
      o.g.position.set(o.x, y, s.z + (o.z - s.z) * m);
      var open = clamp((t - 0.5) * 2.2, 0, 1);
      var fold = o.land ? Math.max(0, 1 - (t - o.lt) * 1.6) : 1;
      o.ch.visible = open * fold > 0.02;
      o.ch.scale.set(0.05 + open * 0.95, (0.2 + open * 0.8) * fold + 0.01, 0.05 + open * 0.95);
      o.g.rotation.z = o.land ? 0 : Math.sin(t * 2 + o.i) * 0.16 * open;
      if (y <= 0 && !o.land) {
        o.land = true;
        o.lt = t;
        Pl.puff({ x: o.x, y: 0.4, z: o.z, vy: 2, s: 1.4, s2: 3.2, life: 0.6, c: [1, 1, 1] });
        if (Math.hypot(P.x - o.x, P.z - o.z) < 40) sfx("pop", 0.4);
      }
      if (o.land) {
        var h = Math.abs(Math.sin(clock * 3 + o.i));
        o.box.position.y = 0.2 + h * 0.7;
        o.box.rotation.y = clock * 0.9 + o.i;
        if (Math.random() < dt * 2.5) Pl.sparkle(1, o.x + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 2, o.z + (Math.random() - 0.5) * 2.4, [1, 0.9, 0.5], 0.8, 2);
      }
      if (Math.hypot(P.x - o.x, P.z - o.g.position.z) < 3.4 && Math.abs(P.y + 1.5 - y) < 5 && !Pl.mode()) pick(o);
    });
    if (gifts && !gifts.list.length && f.t > FLY) dropGifts();
  }
  Wi.chip = function () {
    if (!X || !Wi.on() || !gifts || busy() || (IM.Zones && IM.Zones.cur)) return "";
    var f = flight();
    var left = gifts.list.length;
    if (!left || f.t < 5) return "";
    return '<span class="chip" style="background:#d8202e">🎁 ' + (N - left) + " / " + N + "</span>";
  };

  // ------------------------------------------------------------------
  // Schneebälle
  // ------------------------------------------------------------------
  Wi.balls = function () {
    return Wi.on() && !(IM.Zones && IM.Zones.cur) ? balls : 0;
  };
  function take() {
    balls = 15;
    sfx("schnee", 0.8);
    Pl.sparkle(16, PILE[0], 1.6, PILE[1], [0.9, 0.95, 1], 5, 6);
    if (!Pl.seen("baelle")) {
      Pl.note("baelle");
      E.banner("❄️ 15 Schneebälle!", doc.body.classList.contains("touch") ? "Tippe auf ❄️ und triff die Schneemänner" : "Drück F und triff die Schneemänner");
    }
  }
  var doc = root.document;
  var ballGeo = null;
  var ballMat = null;
  function mesh() {
    if (!ballGeo) {
      ballGeo = new T.IcosahedronGeometry(0.48, 1);
      ballMat = new T.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 });
    }
    var m = new T.Mesh(ballGeo, ballMat);
    m.castShadow = true;
    m.userData.keep = true;
    return m;
  }
  function launch(x, y, z, vx, vy, vz, mine, who) {
    if (shots.length > 24) return;
    var m = mesh();
    m.position.set(x, y, z);
    X.scene.add(m);
    shots.push({ m: m, vx: vx, vy: vy, vz: vz, t: 0, mine: mine, who: who });
  }
  function aims(P) {
    var L = [];
    men.forEach(function (m) {
      if (m.back <= 0) L.push({ x: m.x, y: 3, z: m.z, man: m });
    });
    var ps = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    Object.keys(ps).forEach(function (id) {
      var q = ps[id];
      if (q.name && !q.z) L.push({ x: q.x, y: q.y + 3, z: q.z, peer: q, id: id });
    });
    return L;
  }
  /** Schlagen-Knopf: wirft, solange man Schneebälle hat */
  Wi.throwBall = function () {
    if (!Wi.balls()) return false;
    var pl = X.player;
    var P = pl.p;
    if (Wi.cd > 0) return true;
    Wi.cd = 0.28;
    balls--;
    var best = null;
    aims(P).forEach(function (a) {
      var dx = a.x - P.x;
      var dz = a.z - P.z;
      var d = Math.hypot(dx, dz);
      if (d > 48 || d < 1) return;
      var c = Math.cos(Math.atan2(dx, dz) - pl.face);
      if (c < 0.35) return;
      var s = d * (1.6 - c);
      if (!best || s < best.s) best = { s: s, a: a, d: d };
    });
    var V = 46;
    var yaw = pl.face;
    var vy = 9;
    if (best) {
      yaw = Math.atan2(best.a.x - P.x, best.a.z - P.z);
      pl.face = yaw;
      var tt = Math.max(0.05, (best.d - 1) / V);
      vy = (best.a.y - (P.y + 4)) / tt + 0.5 * 34 * tt;
    }
    var sx = P.x + Math.sin(yaw) * 1.4;
    var sz = P.z + Math.cos(yaw) * 1.4;
    launch(sx, P.y + 4, sz, Math.sin(yaw) * V, vy, Math.cos(yaw) * V, true);
    if (IM.Brawl && IM.Brawl.swing) IM.Brawl.swing();
    if (IM.Net && IM.Net.sendSnow) IM.Net.sendSnow({ x: sx, y: P.y + 4, z: sz, a: yaw, v: vy, n: ++seq });
    sfx("whoosh", 0.4);
    if (!balls) U.toast("❄️ Schneebälle alle – beim Baum liegen neue!", "info");
    return true;
  };
  Wi.cd = 0;
  var seq = Math.floor(Math.random() * 1e6);
  var last = {};
  /** Schneeball eines Mitspielers (Zahlen sind schon geprüft) */
  Wi.onMsg = function (id, m, p) {
    if (!X || !Wi.on() || (IM.Zones && IM.Zones.cur) || last[id] === m.n) return;
    last[id] = m.n;
    if (Math.hypot(m.x - X.player.p.x, m.z - X.player.p.z) > 120) return;
    launch(m.x, m.y, m.z, Math.sin(m.a) * 46, m.v, Math.cos(m.a) * 46, false, p.name);
  };
  function splash(x, y, z) {
    for (var i = 0; i < 7; i++) Pl.puff({ x: x, y: y, z: z, vx: (Math.random() - 0.5) * 9, vy: 2 + Math.random() * 5, vz: (Math.random() - 0.5) * 9, s: 0.7, s2: 0.15, life: 0.5, c: [0.95, 0.97, 1] });
    if (Math.hypot(x - X.player.p.x, z - X.player.p.z) < 60) sfx("schnee", 0.6);
  }
  function hitMan(m) {
    m.hp--;
    m.sh = 1;
    if (m.hp > 0) return;
    m.back = 9;
    m.g.visible = false;
    for (var i = 0; i < 16; i++) Pl.puff({ x: m.x + (Math.random() - 0.5) * 2, y: 0.5 + Math.random() * 4.5, z: m.z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 12, vy: 3 + Math.random() * 8, vz: (Math.random() - 0.5) * 12, s: 1.2, s2: 0.2, life: 0.9, c: [0.96, 0.98, 1] });
    var got = E.give({ sec: 15, xp: 1 });
    E.count("snow", 1);
    sfx("coins", 0.5);
    var lb = X.addLabel("wl-hit crit", "⛄ " + got, m.x, 6, m.z, 200);
    root.setTimeout(function () {
      X.removeLabel(lb);
    }, 1100);
  }
  function tickShots(dt) {
    Wi.cd = Math.max(0, Wi.cd - dt);
    for (var i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      var p = s.m.position;
      s.t += dt;
      s.vy -= 34 * dt;
      p.x += s.vx * dt;
      p.y += s.vy * dt;
      p.z += s.vz * dt;
      s.m.rotation.x += dt * 9;
      var end = s.t > 3 || p.y < 0.2;
      if (s.mine)
        aims(X.player.p).forEach(function (a) {
          if (end || Math.hypot(a.x - p.x, a.z - p.z) > (a.man ? 1.9 : 1.6) || Math.abs(a.y - p.y) > 3.4) return;
          end = true;
          if (a.man) hitMan(a.man);
        });
      else {
        var P = X.player.p;
        if (!end && Math.hypot(P.x - p.x, P.z - p.z) < 1.6 && p.y > P.y && p.y < P.y + 6) {
          end = true;
          if (!Pl.mode() && !busy()) {
            X.cam.shake = Math.max(X.cam.shake || 0, 0.35);
            var lb = X.addLabel("wl-hit", "❄️ " + U.h.esc(s.who || ""), P.x, P.y + 7, P.z, 200);
            (function (l) {
              root.setTimeout(function () {
                X.removeLabel(l);
              }, 1000);
            })(lb);
          }
        }
      }
      if (!end && IM.World.solidAt && IM.World.solidAt(p.x, p.y, p.z)) end = true;
      if (end) {
        splash(p.x, Math.max(0.4, p.y), p.z);
        X.scene.remove(s.m);
        shots.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------------
  // Jedes Bild
  // ------------------------------------------------------------------
  function music(d) {
    var A = IM.Audio;
    if (!A || !A.partyVol) return;
    var hear = Wi.on() && d < 46 && X.player.p.y < 30 && X.player.p.y > -4 && !busy() && !Pl.mode();
    if (hear) {
      var cur = A.playing();
      if (!cur || cur === "day" || cur === "night") {
        A.music(null);
        A.music("party6", 1);
      }
      if (A.playing() === "party6") A.partyVol(clamp((46 - d) / 30, 0, 1) * 0.6);
      near = true;
    } else if (near) {
      near = false;
      if (A.playing() === "party6") A.music(null);
    }
  }
  var hello = 0;
  var asked = 0;
  function tick(dt, clock) {
    var on = Wi.on();
    if (!tree) {
      if (!on) return;
      if (IM.World.lateOk(PACK)) put();
      else if (!asked) asked = clock + 3;
      else if (asked > 0 && clock > asked) {
        asked = -1;
        IM.World.late(PACK, function (ok) {
          if (!ok) asked = 0; // später noch einmal versuchen
        });
      }
      return;
    }
    var P = X.player.p;
    var here = on && !(IM.Zones && IM.Zones.cur) && P.y > -9 && !(IM.Party && IM.Party.here);
    show(here || Wi.film);
    if (!here || Wi.film) {
      if (sled) dropSled();
      if (gifts) dropGifts();
      if (near) music(999);
      return;
    }
    solids();
    var d = Math.hypot(P.x - AT[0], P.z - AT[1]);
    if (d < 120) {
      tickMen(dt);
      if (Math.random() < dt * 7) {
        var a = Math.random() * 6.28;
        var h = Math.random();
        var r = 6.2 * (1 - h) + 0.8;
        Pl.sparkle(1, AT[0] + Math.cos(a) * r, 3 + h * 15, AT[1] + Math.sin(a) * r, [[1, 0.85, 0.4], [1, 0.4, 0.4], [0.5, 0.8, 1]][Math.floor(Math.random() * 3)], 0.4, 0.6);
      }
    }
    music(d);
    tickShots(dt);
    if (P.y < -9) balls = 0;
    // beim ersten Besuch am Tag kommt der Schlitten gleich vorbei
    if (!hello && G.data && (G.data.PlayerLevel || 1) >= 2 && !IM.Progress.inTutorial() && !busy()) hello = clock + 40;
    if (hello > 0 && clock > hello) {
      hello = -1;
      var f = flight();
      if (!forced && f.t > LIVE && f.t < PERIOD - 150 && fresh()) start(0);
    }
    tickFlight(dt, clock);
  }
  function prompt(P) {
    if (!tree || !Wi.on() || IM.Progress.inTutorial() || P.y > 5 || P.y < -4) return null;
    var d = Math.hypot(P.x - AT[0], P.z - AT[1]);
    if (d < 13 && fresh()) {
      return { id: "baum", action: "Geschenk öffnen", object: "🎄 Weihnachtsbaum", hold: 0, x: AT[0], y: 6, z: AT[1] - 5, d: d, run: Wi.open };
    }
    d = Math.hypot(P.x - PILE[0], P.z - PILE[1]);
    if (d < 4.6 && balls < 15) return { id: "baelle", action: "Schneebälle nehmen", object: "❄️ Zum Werfen", hold: 0, x: PILE[0], y: 3.6, z: PILE[1], d: d, run: take };
    return null;
  }

  Wi.admin = function (what) {
    if (what === "winteran" || what === "winteraus" || what === "winterauto") {
      over = what === "winterauto" ? null : what === "winteran";
      onAt = 0;
      try {
        if (over === null) root.localStorage.removeItem(KEY);
        else root.localStorage.setItem(KEY, over ? "1" : "0");
      } catch (e) {
        /* egal */
      }
      return [true, over === null ? "❄️ Winter nach Kalender" : over ? "❄️ Winterzauber an" : "🌱 Winterzauber aus"];
    }
    if (!Wi.on()) return [false, "Erst den Winterzauber einschalten"];
    if (what === "wintersled") {
      if (IM.Zones && IM.Zones.cur) return [false, "Nur in der normalen Welt"];
      dropSled();
      dropGifts();
      start(1);
      U.closePanel();
      return [true, "🎅 Der Schlitten kommt!"];
    }
    if (what === "wintergift") {
      data().Day = 0;
      data().Pet = 0;
      return [true, "🎁 Geschenk liegt wieder unter dem Baum"];
    }
    if (what === "winterball") {
      balls = 15;
      return [true, "❄️ 15 Schneebälle"];
    }
    if (what === "wintergo") {
      if (Pl.mode() || (IM.Zones && IM.Zones.cur)) return [false, "Gerade nicht möglich"];
      U.closePanel();
      IM.World.debug.teleport(AT[0], 0.2, AT[1] - 13);
      return [true, "🎄 Weihnachtsbaum"];
    }
    return [false, "Unbekannt"];
  };
  Wi._ = function () {
    return { AT: AT, PILE: PILE, MEN: men, tree: tree, sled: sled, gifts: gifts, shots: shots, flight: flight, H: H };
  };

  Pl.place({
    id: "winter",
    icon: "🎄",
    name: "Weihnachtsbaum",
    text: "Jeden Tag ein Geschenk, dazu Schneebälle und Schneemänner",
    x: AT[0],
    z: AT[1] - 5,
    ly: 24,
    tx: 0,
    tz: -13,
    hide: function () {
      return !Wi.on();
    },
    build: function (x) {
      X = x;
      T = X.THREE;
    },
    tick: tick,
    prompt: prompt,
  });
})(typeof window !== "undefined" ? window : globalThis);
