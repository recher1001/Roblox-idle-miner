/*
  race.js - Himmelsrennen: mit dem Reittier über die Regenbogenbahn
  =================================================
  Zwei Runden hoch über der Karte gegen Bots und Mitspieler. Das Tier
  rennt von allein, man lenkt, springt und benutzt Fundstücke.
  Jeder Rechner bewegt sein eigenes Tier; die anderen bekommen nur
  Strecke und Spur geschickt ("rn", Inhalt wird hier geprüft).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Pl = IM.Play;
  var E = IM.Extra;
  var U = IM.UI;
  var G = IM.Game;
  var doc = root.document;
  var Rc = {};
  IM.Race = Rc;
  var X = null;
  var T = null;
  var PACK = "assets_rennen";
  var AT = [112, 158]; // Startplatz am Boden
  var C = [-150, 128, 60]; // Mitte der Strecke
  var W = 7; // halbe Breite der Bahn
  var LIM = 5.5; // so weit darf man zur Seite
  var LAPS = 2;
  var LOOP = { x: -42, z: -66, r: 16, dz: -20 };
  var WAY = [
    [-70, 0, 80], [-30, 0, 80], [10, 0, 80], [52, 0, 79], [86, 3, 68], [106, 9, 43], [107, 14, 10], [92, 19, -14], [58, 20, -14], [32, 14, -36], [12, 4, -58], [-10, 0, -66],
    "loop",
    [-74, 0, -86], [-101, 3, -78], [-121, 8, -48], [-110, 12, -12], [-119, 10, 25], [-118, 4, 58], [-99, 0, 77],
  ];
  var KINDS = {
    turbo: { i: "⚡", n: "Turbo" },
    ball: { i: "🥥", n: "Kokosnuss" },
    schild: { i: "🛡️", n: "Schutzblase" },
  };
  var BOTS = [
    { n: "Turbo-Toni", m: "chick" },
    { n: "Flitz-Frieda", m: "shark" },
    { n: "Raketen-Ralf", m: "cart" },
    { n: "Zisch-Zora", m: "cloud" },
    { n: "Düsen-Dora", m: "dragon" },
  ];
  var COLS = [0xff4a5a, 0xffc83a, 0x35d06a, 0x2f9dff, 0xb35cff, 0xff7ac8];
  var N = 720;
  var L = 0;
  var P = null;
  var D = null;
  var Uu = null;
  var gap = [0, 0];
  var st = null; // Strecke im Bild
  var gate = null;
  var race = null;
  var hud = null;
  var invite = null;
  var rem = {}; // Mitspieler im Rennen
  Rc.film = false;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function wrap(s) {
    s %= L;
    return s < 0 ? s + L : s;
  }
  function now() {
    return Date.now() / 1000;
  }
  function num(v, hi) {
    return typeof v === "number" && isFinite(v) ? clamp(v, 0, hi) : 0;
  }
  function sfx(n, v) {
    IM.Audio.sfx(n, v);
  }
  Rc.clean = function (r) {
    r = r && typeof r === "object" ? r : {};
    return { Best: num(r.Best, 999), Wins: Math.floor(num(r.Wins, 1e7)), Plays: Math.floor(num(r.Plays, 1e7)), Day: typeof r.Day === "string" ? r.Day.slice(0, 12) : "" };
  };
  function data() {
    var d = E.data();
    if (!d.Rennen) d.Rennen = Rc.clean(null);
    return d.Rennen;
  }
  function time(t) {
    var m = Math.floor(t / 60);
    var s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1).replace(".", ",");
  }

  // ------------------------------------------------------------------
  // Strecke berechnen
  // ------------------------------------------------------------------
  function compute() {
    var pts = [];
    WAY.forEach(function (p) {
      if (p === "loop") {
        for (var i = 0; i <= 14; i++) {
          var a = (i / 14) * Math.PI * 2;
          pts.push(new T.Vector3(C[0] + LOOP.x - Math.sin(a) * LOOP.r - (i / 14 - 0.5) * 8, C[1] + LOOP.r * (1 - Math.cos(a)), C[2] + LOOP.z + (i / 14) * LOOP.dz));
        }
        return;
      }
      pts.push(new T.Vector3(C[0] + p[0], C[1] + p[1], C[2] + p[2]));
    });
    var c = new T.CatmullRomCurve3(pts, true, "centripetal");
    c.arcLengthDivisions = 3000;
    L = c.getLength();
    var i;
    P = [];
    D = [];
    Uu = [];
    for (i = 0; i < N; i++) {
      P.push(c.getPointAt(i / N));
      D.push(c.getTangentAt(i / N));
    }
    var ds = L / N;
    var raw = [];
    for (i = 0; i < N; i++) {
      var k = D[(i + 5) % N].clone().sub(D[(i + N - 5) % N]).multiplyScalar(1 / (10 * ds));
      var u = k.multiplyScalar(26);
      u.y += 1;
      u.addScaledVector(D[i], -u.dot(D[i])).normalize();
      raw.push(u);
    }
    for (i = 0; i < N; i++) {
      var s = new T.Vector3();
      for (var j = -9; j <= 9; j++) s.add(raw[(i + j + N) % N]);
      s.addScaledVector(D[i], -s.dot(D[i])).normalize();
      Uu.push(s);
    }
  }
  function mk() {
    return { p: new T.Vector3(), t: new T.Vector3(), u: new T.Vector3(), l: new T.Vector3() };
  }
  /** Ort, Richtung, Oben und Links an der Stelle s */
  function frame(s, o) {
    var f = (wrap(s) / L) * N;
    var i = Math.floor(f) % N;
    var j = (i + 1) % N;
    f -= Math.floor(f);
    o.p.lerpVectors(P[i], P[j], f);
    o.t.lerpVectors(D[i], D[j], f).normalize();
    o.u.lerpVectors(Uu[i], Uu[j], f);
    o.u.addScaledVector(o.t, -o.u.dot(o.t)).normalize();
    o.l.crossVectors(o.u, o.t);
    return o;
  }
  /** Stelle der Strecke, die dem Punkt (von der Mitte aus) am nächsten ist */
  function near(x, y, z) {
    var b = 0;
    var bd = 1e9;
    for (var i = 0; i < N; i++) {
      var d = Math.pow(P[i].x - C[0] - x, 2) + Math.pow(P[i].y - C[1] - y, 2) + Math.pow(P[i].z - C[2] - z, 2);
      if (d < bd) {
        bd = d;
        b = i;
      }
    }
    return (b / N) * L;
  }

  // ------------------------------------------------------------------
  // Bauen
  // ------------------------------------------------------------------
  function roadTex() {
    var c = doc.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var x = c.getContext("2d");
    var R = ["#ff4a5a", "#ff9a3a", "#ffd83a", "#4ad86a", "#3aa8ff", "#a86aff"];
    var i;
    // Bahn 0..192, Rand 192..224 weiß/rot, 224..240 Seite, 240..256 Leuchtband
    for (i = 0; i < 6; i++) {
      x.fillStyle = R[i];
      x.fillRect(i * 32, 0, 33, 256);
    }
    var g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,255,255,0.0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.14)");
    g.addColorStop(1, "rgba(255,255,255,0.0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 192, 256);
    x.fillStyle = "rgba(255,255,255,0.55)";
    for (i = 1; i < 3; i++) x.fillRect(i * 64 - 2, 20, 4, 120);
    for (i = 0; i < 4; i++) {
      x.fillStyle = i % 2 ? "#ffffff" : "#ff3b4e";
      x.fillRect(192, i * 64, 32, 64);
    }
    x.fillStyle = "#4a2a9a";
    x.fillRect(224, 0, 16, 256);
    x.fillStyle = "#fff2a8";
    x.fillRect(240, 0, 16, 256);
    var t = new T.CanvasTexture(c);
    t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    t.encoding = T.sRGBEncoding;
    return t;
  }
  function road() {
    var pos = [];
    var nor = [];
    var uv = [];
    var idx = [];
    // Querschnitt: von (x, y) nach (x, y), Bild von u nach u
    var S = [
      [W - 1, 0, 1 - W, 0, 0.004, 0.746, 0, 1],
      [W, 0.35, W - 1, 0.02, 0.76, 0.865, 0.3, 1],
      [1 - W, 0.02, -W, 0.35, 0.865, 0.76, -0.3, 1],
      [W, -0.9, W, 0.35, 0.89, 0.92, 1, 0],
      [-W, 0.35, -W, -0.9, 0.92, 0.89, -1, 0],
      [1.2 - W, -1.3, W - 1.2, -1.3, 0.9, 0.92, 0, -1],
      [-W, -0.9, 1.2 - W, -1.3, 0.95, 0.99, -0.4, -1],
      [W - 1.2, -1.3, W, -0.9, 0.99, 0.95, 0.4, -1],
    ];
    var M = [240, 360, 480, 600][X.Q];
    var f = mk();
    var ga = Math.round((gap[0] / L) * M);
    var gb = Math.round((gap[1] / L) * M);
    gap = [(ga / M) * L, (gb / M) * L];
    var v = 0;
    var n = new T.Vector3();
    S.forEach(function (q) {
      for (var i = 0; i <= M; i++) {
        frame((i / M) * L, f);
        for (var e = 0; e < 2; e++) {
          var x = q[e * 2];
          var y = q[e * 2 + 1];
          pos.push(f.p.x + f.l.x * x + f.u.x * y, f.p.y + f.l.y * x + f.u.y * y, f.p.z + f.l.z * x + f.u.z * y);
          n.copy(f.l).multiplyScalar(q[6]).addScaledVector(f.u, q[7]).normalize();
          nor.push(n.x, n.y, n.z);
          uv.push(q[4 + e], ((i / M) * Math.round(L / 13)) % 1e4);
        }
        if (i < M && (i < ga || i >= gb)) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 2;
      }
    });
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    var tx = roadTex();
    var m = X.Q > 0 ? new T.MeshStandardMaterial({ map: tx, roughness: 0.85, metalness: 0, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12, color: 0xd4d4d4, side: T.DoubleSide }) : new T.MeshBasicMaterial({ map: tx, side: T.DoubleSide });
    return new T.Mesh(g, m);
  }
  /** Ein Modell sehr oft auf einmal zeichnen */
  function many(name, n) {
    var src = Pl.model(name);
    src.updateMatrixWorld(true);
    var o = { g: new T.Group(), m: [], n: n };
    src.traverse(function (q) {
      if (!q.isMesh) return;
      // Leuchtteile brauchen hier ein eigenes Material, sonst bleiben sie schwarz
      var glow = q.material === IM.Assets.mats(T, X.Q).glow;
      var i = new T.InstancedMesh(q.geometry, glow ? new T.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }) : q.material, n);
      i.frustumCulled = false;
      i.castShadow = false;
      i.receiveShadow = false;
      i.userData.base = q.matrixWorld.clone();
      o.g.add(i);
      o.m.push(i);
    });
    return o;
  }
  var mA = null;
  var mB = null;
  var vA = null;
  var vB = null;
  var qA = null;
  var qB = null;
  var fA = null;
  function setAt(o, i, s, x, h, yaw, size) {
    var f = frame(s, fA);
    mA.makeBasis(f.l, f.u, f.t);
    qA.setFromRotationMatrix(mA);
    if (yaw) qA.multiply(qB.setFromAxisAngle(vB.set(0, 1, 0), yaw));
    vA.copy(f.p).addScaledVector(f.l, x).addScaledVector(f.u, h);
    putAt(o, i, vA, qA, size);
  }
  function putAt(o, i, p, q, size) {
    mB.compose(p, q, vB.set(size, size, size));
    o.m.forEach(function (m) {
      mA.multiplyMatrices(mB, m.userData.base);
      m.setMatrixAt(i, mA);
      m.instanceMatrix.needsUpdate = true;
    });
  }
  function build() {
    mA = new T.Matrix4();
    mB = new T.Matrix4();
    vA = new T.Vector3();
    vB = new T.Vector3();
    qA = new T.Quaternion();
    qB = new T.Quaternion();
    fA = mk();
    compute();
    st = { g: new T.Group(), near: new T.Group(), bots: [], box: [], hur: [], pad: [], coin: [], fly: [] };
    var s;
    var i;
    var g0 = near(-114, 11, 6);
    gap = [g0 - 8, g0 + 8];
    st.g.add(road());
    // Turbofelder, Hürden, Kisten, Münzen
    [[-20, 0, 80, 3], [107, 12, 28, -3], [58, 20, -14, 3], [-6, 0, -66, 3], [-6, 0, -66, -3], [-119, 7, -54, 0], [-111, 11, -18, 0], [-119, 5, 52, 3]].forEach(function (q) {
      st.pad.push({ s: near(q[0], q[1], q[2]), x: q[3] });
    });
    [[36, 0, 80, [3.6, -1.6]], [100, 8, 54, [1.6, -3.6]], [92, 19, -14, [3.6, -3.6]], [32, 14, -36, [0]], [-90, 2, -83, [3.6, -1.6]], [-118, 9, 34, [-3.6, 3.6]]].forEach(function (q) {
      var a = near(q[0], q[1], q[2]);
      q[3].forEach(function (x) {
        st.hur.push({ s: a, x: x });
      });
    });
    [[8, 0, 80], [107, 14, 4], [14, 5, -56], [-120, 7, -52], [-118, 3, 62]].forEach(function (q) {
      var a = near(q[0], q[1], q[2]);
      [-3.8, 0, 3.8].forEach(function (x) {
        st.box.push({ s: a, x: x, off: 0 });
      });
    });
    var mid = near(LOOP.x, LOOP.r * 2, LOOP.z + LOOP.dz / 2);
    for (s = 26; s < L - 14; s += 6.5) {
      if (s > gap[0] - 6 && s < gap[1] + 3) continue;
      if (
        st.box.concat(st.hur).some(function (b) {
          return Math.abs(b.s - s) < 5;
        })
      )
        continue;
      st.coin.push({ s: s, x: Math.abs(s - mid) < 60 ? 0 : 4.1 * Math.sin(s * 0.045), got: -1 });
    }
    st.mPad = many("rnTurbo", st.pad.length);
    st.pad.forEach(function (p, k) {
      setAt(st.mPad, k, p.s, p.x, 0.02, 0, 1);
    });
    st.mHur = many("rnHuerde", st.hur.length);
    st.hur.forEach(function (p, k) {
      setAt(st.mHur, k, p.s, p.x, 0, 0, 0.92);
    });
    st.mBox = many("rnKiste", st.box.length);
    var cg = new T.CylinderGeometry(0.72, 0.72, 0.2, X.Q > 1 ? 18 : 10);
    cg.rotateX(Math.PI / 2);
    var cm = X.Q > 0 ? new T.MeshStandardMaterial({ color: 0xffc82a, metalness: 0.55, roughness: 0.28, emissive: 0x9a5a00, emissiveIntensity: 0.6 }) : new T.MeshBasicMaterial({ color: 0xffc82a });
    var ci = new T.InstancedMesh(cg, cm, st.coin.length);
    ci.frustumCulled = false;
    ci.userData.base = new T.Matrix4();
    st.mCoin = { g: ci, m: [ci] };
    [st.mPad.g, st.mHur.g, st.mBox.g, ci].forEach(function (m) {
      st.near.add(m);
    });
    // Tor an der Startlinie
    var tor = Pl.model("rnTor");
    var f = frame(0, fA);
    tor.position.copy(f.p);
    tor.quaternion.setFromRotationMatrix(mA.makeBasis(f.l, f.u, f.t));
    st.g.add(tor);
    var line = new T.Mesh(new T.PlaneGeometry(W * 2 - 2, 3), new T.MeshBasicMaterial({ map: checker() }));
    line.quaternion.copy(tor.quaternion).multiply(qB.setFromAxisAngle(vB.set(1, 0, 0), -Math.PI / 2));
    line.position.copy(f.p).addScaledVector(f.u, 0.05);
    st.g.add(line);
    // Wolken tragen die Bahn, Ballons schweben daneben
    var cl = [];
    for (i = 0; i < 15; i++) {
      s = (i / 15) * L;
      frame(s, fA);
      if (Math.abs(s - mid) < 46) continue;
      cl.push([fA.p.x + Math.sin(i * 5.1) * 5, fA.p.y - 5.4 - (i % 3), fA.p.z + Math.cos(i * 3.7) * 5, 1.5 + (i % 3) * 0.35, i * 1.3]);
    }
    for (i = 0; i < 7; i++) cl.push([C[0] - 60 + i * 24, C[1] - 6 + ((i * 7) % 5) * 5, C[2] + Math.sin(i * 2.2) * 34, 2.1, i]);
    st.mCl = many("rnWolke", cl.length);
    cl.forEach(function (q, k) {
      qA.setFromAxisAngle(vB.set(0, 1, 0), q[4]);
      putAt(st.mCl, k, vA.set(q[0], q[1], q[2]), qA, q[3]);
    });
    st.g.add(st.mCl.g);
    st.bal = [[-22, 14, 112, 1.7], [66, 4, 40, 1.4], [138, 8, 26, 1.8], [40, 26, -52, 1.6], [-84, 10, -30, 1.5], [-152, 6, 10, 1.9], [-40, 6, 40, 1.5]];
    st.mBal = many("rnBallon", st.bal.length);
    st.g.add(st.mBal.g);
    st.g.add(st.near);
    X.scene.add(st.g);
    // Geschosse und Blase
    st.ball = new T.Mesh(new T.IcosahedronGeometry(0.75, 2), X.Q > 0 ? new T.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.95 }) : new T.MeshLambertMaterial({ color: 0x7a4a22 }));
    st.bub = new T.Mesh(new T.IcosahedronGeometry(3.1, 3), new T.MeshBasicMaterial({ color: 0x8ae8ff, transparent: true, opacity: 0.15, depthWrite: false }));
    st.bub.visible = false;
    st.g.add(st.bub);
  }
  function checker() {
    var c = doc.createElement("canvas");
    c.width = 128;
    c.height = 32;
    var x = c.getContext("2d");
    for (var i = 0; i < 16; i++)
      for (var j = 0; j < 4; j++) {
        x.fillStyle = (i + j) % 2 ? "#ffffff" : "#1a1630";
        x.fillRect(i * 8, j * 8, 8, 8);
      }
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.magFilter = T.NearestFilter;
    return t;
  }

  // ------------------------------------------------------------------
  // Teilnehmer
  // ------------------------------------------------------------------
  function racer(o) {
    var r = { d: 0, x: 0, h: 0, v: 0, vx: 0, vh: 0, boost: 0, stun: 0, item: "", shield: 0, fall: 0, spin: 0, coins: 0, fin: 0, last: 0, pads: {} };
    for (var k in o) r[k] = o[k];
    r.f = mk();
    return r;
  }
  function mkBots() {
    if (st.bots.length) return;
    BOTS.forEach(function (q, i) {
      var lk = IM.Models.lookFor(700 + i * 17, null, { player: true, name: i % 2 ? "Mia" : null });
      lk.shirt = COLS[i];
      lk.hat = "helmet";
      lk.hatColor = COLS[i];
      lk.pickaxe = false;
      var g = IM.Models.human(lk);
      g.visible = false;
      st.g.add(g);
      var m = Pl.makeMount(q.m);
      m.g.visible = false;
      st.g.add(m.g);
      st.bots.push({ g: g, m: m, lab: X.addLabel("wl-player", '<span class="wl-pname">🤖 ' + q.n + "</span>", 0, 0, 0, 60) });
      st.bots[i].lab.hideFight = true;
    });
  }
  function showBots(n) {
    st.bots.forEach(function (b, i) {
      b.g.visible = b.m.g.visible = i < n;
      b.lab.hideFight = i >= n || Rc.film;
    });
  }

  // ------------------------------------------------------------------
  // Geist: die eigene Bestzeit fährt halb durchsichtig mit
  // ------------------------------------------------------------------
  var GKEY = "IdleMiner_RennenGeist";
  var GSTEP = 0.2;
  function ghostLoad() {
    try {
      var g = JSON.parse(root.localStorage.getItem(GKEY) || "null");
      // nur, wenn er zur gespeicherten Bestzeit gehört (anderes Konto, anderes Gerät)
      if (!g || !Array.isArray(g.p) || g.p.length < 30 || g.p.length > 9000 || Math.abs(g.b - data().Best) > 0.02) return null;
      for (var i = 0; i < g.p.length; i++) if (typeof g.p[i] !== "number" || !isFinite(g.p[i])) return null;
      return g;
    } catch (e) {
      return null;
    }
  }
  function ghostSave() {
    try {
      root.localStorage.setItem(GKEY, JSON.stringify({ b: data().Best, m: race.def.Id, p: race.rec_ }));
    } catch (e) {
      /* voll oder gesperrt: dann eben ohne Geist */
    }
  }
  var noGhost = false;
  function mkGhost() {
    var g = noGhost ? null : ghostLoad();
    if (!g) return null;
    var def = E.MOUNTS.filter(function (m) {
      return m.Id === g.m;
    })[0] || E.MOUNTS[0];
    var o = st.ghost;
    if (!o || o.id !== def.Id) {
      if (o) {
        st.g.remove(o.g);
        st.g.remove(o.m.g);
      }
      var mat = (o && o.mat) || new T.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.3, depthWrite: false });
      o = st.ghost = { id: def.Id, mat: mat, m: Pl.makeMount(def.Id), g: IM.Models.human(IM.Models.lookFor(700, null, { player: true })), lab: (o && o.lab) || X.addLabel("wl-player", '<span class="wl-pname">👻 Bestzeit</span>', 0, 0, 0, 70) };
      [o.g, o.m.g].forEach(function (q) {
        q.traverse(function (c) {
          if (c.isMesh) {
            c.material = mat;
            c.castShadow = false;
          }
        });
        st.g.add(q);
      });
    }
    o.data = g;
    o.kind = def.Id;
    o.r = racer({ bot: true });
    ghostShow(false);
    return o;
  }
  function ghostShow(on) {
    var o = st && st.ghost;
    if (!o) return;
    o.g.visible = o.m.g.visible = !!on;
    o.lab.hideFight = !on;
  }
  function tickGhost(dt, clock) {
    var o = race.ghost;
    if (!o) return;
    var p = o.data.p;
    var n = p.length / 3;
    var k = Math.max(0, race.t) / GSTEP;
    var i = Math.floor(k);
    if (race.state === "end" || i >= n - 1) return ghostShow(false);
    k -= i;
    var r = o.r;
    var j = i * 3;
    var x = (p[j + 1] + (p[j + 4] - p[j + 1]) * k) / 10;
    r.v = (p[j + 3] - p[j]) / 10 / GSTEP;
    r.vx += ((dt > 0 ? (x - r.x) / dt : 0) - r.vx) * Math.min(1, dt * 6);
    r.x = x;
    r.d = (p[j] + (p[j + 3] - p[j]) * k) / 10;
    r.h = (p[j + 2] + (p[j + 5] - p[j + 2]) * k) / 10;
    pose(r, o.m, o.g, dt, clock);
    anim(o.g, o.kind, o.m);
    spot(r, 9, o.lab.pos);
    // ganz nah verblasst er, damit er nie im Weg ist
    var near = Math.min(X.camera.position.distanceTo(o.g.position) - 7, Math.hypot(r.d - race.me.d, r.x - race.me.x) - 1);
    ghostShow(near > 0);
    o.mat.opacity = 0.34 * clamp(near / 5, 0, 1);
  }
  var qT = null;
  /** Tier und Reiter an ihre Stelle setzen */
  function pose(r, m, M, dt, clock) {
    var f = frame(r.d, r.f);
    if (!qT) qT = new T.Quaternion();
    mA.makeBasis(f.l, f.u, f.t);
    qT.setFromRotationMatrix(mA);
    qT.multiply(qB.setFromAxisAngle(vB.set(0, 1, 0), clamp(r.vx * 0.022, -0.4, 0.4) + r.spin));
    qT.multiply(qB.setFromAxisAngle(vB.set(0, 0, 1), clamp(-r.vx * 0.012, -0.22, 0.22)));
    vA.copy(f.p).addScaledVector(f.l, r.x).addScaledVector(f.u, r.h);
    m.g.position.copy(vA);
    m.g.quaternion.copy(qT);
    var b = Pl.animMount(m, dt, r.v / 21, r.h > 0.2, clock);
    var seat = m.r.seat;
    vB.set(0, seat[1] + b - 1.75, seat[2]).applyQuaternion(qT);
    M.position.copy(vA).add(vB);
    M.quaternion.copy(qT);
  }
  function anim(M, id, m) {
    IM.Models.animHuman(M, id === "cart" ? 0.5 : m.ph, id === "cart" ? "coaster" : "ride", 1);
  }
  /** Weltpunkt eines Teilnehmers */
  function spot(r, up, out) {
    var f = frame(r.d, fA);
    return out.copy(f.p).addScaledVector(f.l, r.x).addScaledVector(f.u, r.h + up);
  }

  // ------------------------------------------------------------------
  // Ein Schritt für einen Teilnehmer (ich oder Bot)
  // ------------------------------------------------------------------
  function drive(r, dt, steer, jump, vmax) {
    var me = r === race.me;
    if (r.spin > 0) r.spin = Math.max(0, r.spin - dt * 13);
    if (r.shield > 0) r.shield -= dt;
    if (r.fall > 0) {
      // von der Bahn gefallen: die Wolke setzt einen wieder ab
      r.fall -= dt;
      r.vh -= 40 * dt;
      r.h += r.vh * dt;
      r.d += r.v * 0.35 * dt;
      if (r.fall <= 0) {
        r.d = Math.floor(r.d / L) * L + gap[1] + 5;
        r.h = 5;
        r.vh = 0;
        r.v = 18;
        r.vx = 0;
        if (me) puffs(r, [0.95, 0.97, 1], 12);
      }
      return;
    }
    if (r.boost > 0) r.boost -= dt;
    if (r.stun > 0) r.stun -= dt;
    var want = r.stun > 0 ? 12 : vmax + Math.min(10, r.coins) * 0.12 + (r.boost > 0 ? 20 : 0);
    var f = frame(r.d, fA);
    want -= f.t.y * 9;
    r.v += (want - r.v) * Math.min(1, dt * (r.boost > 0 ? 7 : r.v > want ? 2.2 : 1.5));
    r.vx += (steer * 19 - r.vx) * Math.min(1, dt * 9);
    r.x += r.vx * dt;
    if (Math.abs(r.x) > LIM) {
      r.x = clamp(r.x, -LIM, LIM);
      r.vx = 0;
    }
    if (jump && r.h <= 0.02) {
      r.vh = 16.5;
      r.h = 0.03;
      if (me) sfx("whoosh", 0.35);
    }
    var a = wrap(r.d);
    r.d += r.v * dt;
    var b = a + r.v * dt;
    if (r.h > 0 || r.vh > 0) {
      r.vh -= 46 * dt;
      r.h += r.vh * dt;
      if (r.h <= 0) {
        r.h = 0;
        r.vh = 0;
        if (me) puffs(r, [0.95, 0.95, 1], 5);
      }
    }
    if (r.h <= 0 && b > gap[0] + 1 && b < gap[1] - 1.5) {
      r.fall = 1.05;
      r.vh = -2;
      if (me) {
        sfx("sad", 0.5);
        Cn("Ups!", "");
      }
      return;
    }
    function cross(s) {
      return (a <= s && b > s) || (b > L && b - L > s && a > s + 50);
    }
    var i;
    for (i = 0; i < st.pad.length; i++) {
      var p = st.pad[i];
      if (r.h < 1 && Math.abs(r.x - p.x) < 2.9 && cross(p.s)) {
        r.boost = 0.95;
        if (me) {
          sfx("bigwhoosh", 0.45);
          X.cam.shake = Math.max(X.cam.shake || 0, 0.12);
          puffs(r, [0.4, 1, 0.9], 12);
        }
      }
    }
    for (i = 0; i < st.hur.length; i++) {
      var q = st.hur[i];
      if (r.h < 1.35 && Math.abs(r.x - q.x) < 2.75 && cross(q.s)) {
        if (r.shield > 0) r.shield = 0;
        else {
          r.stun = 0.45;
          r.v *= 0.45;
          r.boost = 0;
          r.vh = 8;
          r.h = 0.03;
        }
        if (me) {
          sfx("punch", 0.6);
          X.cam.shake = Math.max(X.cam.shake || 0, 0.35);
          puffs(r, [1, 0.5, 0.4], 10);
        }
      }
    }
    for (i = 0; i < st.box.length; i++) {
      var o = st.box[i];
      if (o.off < race.clock && r.h < 3 && Math.abs(r.x - o.x) < 2 && cross(o.s)) {
        o.off = race.clock + 3;
        if (!r.item) {
          var z = Math.random();
          var lead = place(r) === 1;
          r.item = z < 0.45 ? "turbo" : z < (lead ? 0.55 : 0.82) ? "ball" : "schild";
          r.wait = 0.8 + Math.random() * 3;
        }
        if (me) {
          sfx("sparkle", 0.6);
          puffs(r, [0.8, 0.5, 1], 14);
        }
      }
    }
    if (me)
      st.coin.forEach(function (c) {
        if (c.got === race.lap || r.h > 3 || Math.abs(r.x - c.x) > 1.9 || !cross(c.s)) return;
        c.got = race.lap;
        r.coins++;
        sfx("coins", 0.3);
      });
  }
  function puffs(r, c, n) {
    spot(r, 1, vA);
    Pl.sparkle(n, vA.x, vA.y, vA.z, c, 8, 1);
  }
  function use(r) {
    if (!r.item || r.fall > 0 || r.stun > 0) return;
    var it = r.item;
    r.item = "";
    var me = r === race.me;
    if (it === "turbo") {
      r.boost = 1.5;
      if (me) {
        sfx("bigwhoosh", 0.55);
        puffs(r, [1, 0.85, 0.3], 14);
      }
    } else if (it === "schild") {
      r.shield = 7;
      if (me) sfx("block", 0.5);
    } else {
      var best = null;
      race.all.forEach(function (q) {
        if (q === r || q.fin || q.net) return;
        var d = q.d - r.d;
        if (d > 2 && d < 130 && (!best || d < best.d - r.d)) best = q;
      });
      var m = st.ball.clone();
      st.g.add(m);
      race.balls.push({ m: m, r: { d: r.d + 3, x: r.x, h: 1.5 }, to: best, t: 0, from: r });
      if (me) sfx("whoosh", 0.6);
    }
  }
  function hit(r) {
    if (r.shield > 0) {
      r.shield = 0;
      if (r === race.me) sfx("shatter", 0.5);
      return;
    }
    r.stun = 0.8;
    r.boost = 0;
    r.v *= 0.4;
    r.spin = Math.PI * 4;
    puffs(r, [0.75, 0.55, 0.35], 16);
    if (r === race.me) {
      sfx("punch", 0.7);
      X.cam.shake = Math.max(X.cam.shake || 0, 0.4);
    } else spotSnd(r, "punch");
  }
  function spotSnd(r, n) {
    if (Math.abs(r.d - race.me.d) < 60) sfx(n, 0.35);
  }
  function tickBalls(dt) {
    race.balls = race.balls.filter(function (b) {
      b.t += dt;
      b.r.d += 86 * dt;
      if (b.to) b.r.x += (b.to.x - b.r.x) * Math.min(1, dt * 7);
      spot(b.r, 0, b.m.position);
      b.m.rotation.x += dt * 14;
      var dead = b.t > 2.6;
      if (b.to && b.r.d >= b.to.d - 1) {
        if (b.to.h < 2.2 && !(b.to.fall > 0)) hit(b.to);
        dead = true;
      }
      if (dead) st.g.remove(b.m);
      return !dead;
    });
  }

  // ------------------------------------------------------------------
  // Rennen
  // ------------------------------------------------------------------
  function peersHere() {
    var ps = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    var n = 0;
    for (var id in ps) if (ps[id].name) n++;
    return n;
  }
  function send(m) {
    if (IM.Net && IM.Net.sendRace) IM.Net.sendRace(m);
  }
  function mountId() {
    var id = E.data().Mount;
    var d = id && E.MOUNTS.filter(function (m) {
      return m.Id === id;
    })[0];
    return d && d.has(E.data()) ? d : E.MOUNTS[0];
  }
  function flash() {
    var el = doc.createElement("div");
    el.className = "warp";
    doc.body.appendChild(el);
    root.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1200);
  }
  /** Los geht es: allein sofort, mit anderen nach kurzer Wartezeit */
  Rc.start = function (join) {
    if (!X || race) return false;
    if (!st) {
      load();
      U.toast("🏁 Die Strecke wird noch gebaut – gleich noch mal!", "info");
      return false;
    }
    if (Pl.mode() || Pl.busy() || (IM.Zones && IM.Zones.cur)) return false;
    if (U.popupIsOpen()) U.closePopup();
    U.closePanel();
    var with_ = join && invite && invite.at - now() > 0.6 ? invite : null;
    var alone = !with_ && !peersHere();
    var def = mountId();
    var id = with_ ? with_.id : Math.floor(Math.random() * 1e9);
    var used = {};
    for (var k in rem) if (rem[k].id === id) used[rem[k].sl] = 1;
    // hinten anfangen, damit man etwas zu überholen hat
    var slot = [4, 5, 3, 2, 1, 0].filter(function (i) {
      return !used[i] && !(with_ && i === 4);
    })[0] || 0;
    race = { alone: alone, id: id, at: now() + (alone ? 4.2 : 10), t: -9, clock: 0, lap: 0, balls: [], me: null, all: [], bots: [], sent: 0, state: "wait", cnt: 9, tx: 0, jump: false, def: def, slot: slot, hudT: 0, cx: 0, order: "" };
    if (with_) race.at = with_.at;
    invite = null;
    if (!with_ && !alone) send({ a: "st", r: id, w: +(race.at - now()).toFixed(2) });
    mkBots();
    var me = (race.me = racer({ me: true, name: "Du", icon: def.Icon, vmax: 40.5 + (def.Speed - 1.35) * 3.4 }));
    race.all.push(me);
    grid(me, slot);
    var hard = Math.min(12, data().Wins) * 0.25 - 1.6; // leicht anfangen, mit jedem Sieg schwerer
    var free = [];
    for (var i = 0; i < 6; i++) if (i !== slot && !used[i]) free.push(i);
    var nb = alone ? 5 : Math.max(2, 5 - Object.keys(used).length);
    BOTS.slice(0, nb).forEach(function (q, j) {
      var b = racer({ name: q.n, icon: icon(q.m), vmax: 39.2 + hard + j * 0.55, bot: st.bots[j], lane: 0, think: 0, kind: q.m, idx: j });
      grid(b, free[j % free.length]);
      race.bots.push(b);
      race.all.push(b);
    });
    showBots(nb);
    race.rec_ = [];
    race.ghost = mkGhost();
    st.coin.forEach(function (c) {
      c.got = -1;
    });
    st.box.forEach(function (c) {
      c.off = 0;
    });
    race.m = Pl.makeMount(def.Id);
    st.g.add(race.m.g);
    flash();
    sfx("bigwhoosh", 0.7);
    doc.body.classList.add("rnon");
    var idx = E.MOUNTS.indexOf(def);
    race.mode = {
      id: "race",
      code: 30 + idx,
      clean: true,
      pose: function () {
        return def.Id === "cart" ? { mode: "coaster", t: 0.5 } : { mode: "ride", t: race ? race.m.ph : 0 };
      },
      rot: function (M) {
        if (race) pose(race.me, race.m, M, race.dt || 0.016, X.clock());
      },
      prompt: function () {
        return { none: true };
      },
      abort: function () {
        Rc.leave(true);
      },
      step: step,
      cam: cam,
    };
    Pl.setMode(race.mode);
    if (IM.Audio.playing() !== "party2") {
      IM.Audio.music(null);
      IM.Audio.music("party2", 1);
    }
    mkHud();
    return true;
  };
  function icon(id) {
    var q = E.MOUNTS.filter(function (m) {
      return m.Id === id;
    })[0];
    return q ? q.Icon : "🐷";
  }
  function grid(r, sl) {
    r.d = -7 - Math.floor(sl / 2) * 7 - (sl % 2) * 3;
    r.x = sl % 2 ? -3 : 3;
    r.lane = r.x;
    r.v = 0;
  }
  function place(r) {
    var n = 1;
    race.all.forEach(function (q) {
      if (q !== r && ahead(q, r)) n++;
    });
    return n;
  }
  function ahead(a, b) {
    if (a.fin && b.fin) return a.fin < b.fin;
    if (a.fin || b.fin) return !!a.fin;
    return a.d > b.d;
  }
  function think(b, dt) {
    var me = race.me;
    b.think -= dt;
    var s = wrap(b.d);
    if (b.think <= 0) {
      b.think = 0.5 + Math.random() * 0.9;
      b.lane = clamp(b.lane + (Math.random() - 0.5) * 5, -4.6, 4.6);
      // Turbofelder und Kisten ansteuern
      st.pad.concat(st.box).forEach(function (p) {
        var d = p.s - s;
        if (d > 4 && d < 40 && Math.random() < 0.4) b.lane = p.x + (Math.random() - 0.5) * 2;
      });
    }
    var jump = false;
    st.hur.forEach(function (h) {
      var d = h.s - s;
      if (d < 0 || d > b.v * 0.2 || Math.abs(b.x - h.x) > 3) return;
      if (b.skip === h.s) return;
      if (Math.random() < 0.07) b.skip = h.s;
      else jump = true;
    });
    if (gap[0] - s > 0 && gap[0] - s < b.v * 0.1) jump = true;
    if (b.item) {
      b.wait -= dt;
      if (b.wait < 0) {
        // Bots werfen höchstens zweimal im Rennen auf den Spieler
        if (b.item === "ball" && me.d > b.d && (race.shots || 0) >= 2) b.item = "turbo";
        else if (b.item === "ball" && me.d > b.d) race.shots = (race.shots || 0) + 1;
        use(b);
      }
    }
    var lead = b.d - me.d;
    var v = b.vmax * (1 + clamp(-lead / 320, -0.15, 0.13));
    drive(b, dt, clamp((b.lane - b.x) * 0.45, -0.8, 0.8), jump, v);
  }
  /** Tiere schieben sich zur Seite, statt ineinander zu stecken */
  function apart(dt) {
    var A = race.all;
    for (var i = 0; i < A.length; i++)
      for (var j = i + 1; j < A.length; j++) {
        var a = A[i];
        var b = A[j];
        if (Math.abs(a.d - b.d) > 5 || Math.abs(a.h - b.h) > 2.5 || a.fall > 0 || b.fall > 0) continue;
        var x = a.x - b.x;
        if (Math.abs(x) > 2.7) continue;
        var w = (2.7 - Math.abs(x)) * Math.min(1, dt * 7) * (x < 0 || (x === 0 && i % 2) ? -1 : 1);
        // der Spieler wird nur ein bisschen geschoben, Mitspieler gar nicht
        if (!a.net) a.x = clamp(a.x + w * (a.me ? 0.25 : 0.75), -LIM, LIM);
        if (!b.net) b.x = clamp(b.x - w * (b.me ? 0.25 : 0.75), -LIM, LIM);
      }
  }
  function step(dt) {
    var o = race;
    if (!o) return;
    o.dt = dt;
    o.clock += dt;
    // allein zählt die Spielzeit, zusammen die echte Uhr
    o.t = o.alone && o.state !== "wait" ? o.t + dt : now() - o.at;
    var me = o.me;
    var pl = X.player;
    if (o.state === "wait") {
      var c = Math.ceil(-o.t);
      if (c < o.cnt && c <= 3 && c > 0) {
        Cn(String(c), "count");
        sfx("count", 0.7);
      }
      o.cnt = c;
      if (o.t >= 0) {
        o.state = "run";
        Cn("LOS!", "big");
        sfx("go", 0.9);
        me.boost = 0.5;
        o.bots.forEach(function (b) {
          b.boost = 0.4 + Math.random() * 0.8;
        });
      }
    } else {
      var mv = IM.World.readMove();
      var j = IM.World.wantsJump();
      if (j && !o.jump) o.want = 0.16;
      o.jump = j;
      if (o.want > 0) o.want -= dt;
      var go = o.want > 0 && me.h <= 0.02 && !me.fin;
      if (go) o.want = 0;
      var steer = me.fin ? clamp(-me.x * 0.3, -1, 1) : clamp(-mv.s, -1, 1);
      if (me.fin && gap[0] - wrap(me.d) > 0 && gap[0] - wrap(me.d) < 5) go = true;
      if (me.fin) me.shield = 1;
      drive(me, dt, steer, go, me.fin ? 26 : me.vmax);
      if (o.auto && !me.fin) me.boost = 1;
      o.bots.forEach(function (b) {
        think(b, dt);
      });
      apart(dt);
      tickBalls(dt);
      // eigene Fahrt aufzeichnen (Stelle, Seite, Höhe)
      while (!me.fin && o.rec_.length / 3 <= o.t / GSTEP && o.rec_.length < 9000) o.rec_.push(Math.round(me.d * 10), Math.round(me.x * 10), Math.round(Math.max(-9, me.h) * 10));
      o.lap = Math.max(0, Math.floor(me.d / L));
      o.all.forEach(function (r) {
        if (!r.net && !r.fin && r.d >= LAPS * L) {
          r.fin = Math.max(0.1, o.t);
          if (r === me) finish();
        }
      });
      if (o.lap === LAPS - 1 && !o.said && !me.fin) {
        o.said = true;
        Cn("Letzte Runde!", "");
        sfx("gong", 0.5);
      }
    }
    tickRemote(dt);
    // die eigene Figur ist für alle anderen Spieler an derselben Stelle
    spot(me, 0, pl.p);
    pl.v.set(0, 0, 0);
    var f = frame(me.d, me.f);
    pl.face = Math.atan2(f.t.x, f.t.z);
    pl.speed = 0;
    pl.onGround = false;
    pl.climbing = false;
    st.bub.visible = me.shield > 0 && !me.fin;
    if (st.bub.visible) spot(me, 2.6, st.bub.position);
    if (me.boost > 0 && X.Q > 0 && Math.random() < dt * 40) {
      spot(me, 1.2, vA).addScaledVector(f.t, -2);
      Pl.puff({ x: vA.x, y: vA.y, z: vA.z, vx: -f.t.x * 9, vy: 0, vz: -f.t.z * 9, s: 1.3, s2: 0.2, life: 0.4, c: Math.random() < 0.5 ? [1, 0.8, 0.3] : [0.4, 1, 0.9], add: true });
    }
    o.sent -= dt;
    if (o.sent < 0 && peersHere()) {
      o.sent = 0.2;
      send({ a: "p", r: o.id, sl: o.slot, d: +me.d.toFixed(1), x: +me.x.toFixed(1), h: +Math.max(0, me.h).toFixed(1), v: +me.v.toFixed(1), f: +me.fin.toFixed(2) });
    }
    drawHud(dt);
  }
  function finish() {
    var o = race;
    var me = o.me;
    var d = data();
    var pos = place(me);
    d.Plays++;
    o.pos = pos;
    var rec = !d.Best || me.fin < d.Best;
    if (rec) {
      d.Best = +me.fin.toFixed(2);
      if (!o.auto) ghostSave();
    }
    IM.Progress.addCounter("Rennen");
    var fair = Pl.fair("race", 40);
    var r = { sec: Math.round([0, 150, 100, 70, 45, 35, 30][Math.min(6, pos)] * fair) + me.coins, xp: 6 };
    if (pos === 1) {
      d.Wins++;
      E.count("race");
      if (d.Day !== E.today()) {
        d.Day = E.today();
        r.spin = 1;
      }
      if (fair === 1 && d.Wins % 3 === 0) r.gems = 1;
    }
    o.got = E.give(r);
    o.rec = rec;
    o.state = "end";
    Cn(pos === 1 ? "SIEG!" : pos + ". Platz", pos === 1 ? "big" : "");
    sfx(pos <= 3 ? "fanfare" : "gong", 0.9);
    sfx("crowd", 0.6);
    if (pos <= 3) U.confetti();
    G.save();
  }
  function Cn(t, cls) {
    if (IM.Cinema && IM.Cinema.slam) IM.Cinema.slam(t, cls || "", 900);
  }
  /** Zurück auf den Boden */
  Rc.leave = function (quiet) {
    if (!race) return;
    var o = race;
    race = null;
    o.balls.forEach(function (b) {
      st.g.remove(b.m);
    });
    st.g.remove(o.m.g);
    st.bub.visible = false;
    ghostShow(false);
    showBots(0);
    doc.body.classList.remove("rnon");
    if (hud) {
      hud.parentNode.removeChild(hud);
      hud = null;
    }
    if (IM.Audio.playing() === "party2") IM.Audio.music(null);
    if (Pl.mode() === o.mode) Pl.setMode(null);
    var pl = X.player;
    pl.p.set(AT[0], 0.6, AT[1] - 9);
    pl.v.set(0, 0, 0);
    pl.face = 0;
    X.cam.yaw = Math.PI;
    X.camera.up.set(0, 1, 0);
    if (!quiet) flash();
  };
  Rc.plays = function () {
    return data().Plays;
  };
  Rc.again = function () {
    Rc.leave(true);
    Rc.start();
  };
  /** true = keine Meldungen dazwischen */
  Rc.busy = function () {
    return !!race && race.state !== "end";
  };
  Rc.active = function () {
    return !!race;
  };

  // ------------------------------------------------------------------
  // Kamera
  // ------------------------------------------------------------------
  var cP = null;
  var cU = null;
  var cL = null;
  function cam(camera, dt, setFov, base) {
    var o = race;
    if (!o) return false;
    if (!cP) {
      cP = new T.Vector3();
      cU = new T.Vector3(0, 1, 0);
      cL = new T.Vector3();
    }
    var me = o.me;
    var f = frame(me.d, me.f);
    var wait = o.state === "wait" ? clamp((-o.t - 0.6) / 3, 0, 1) : 0;
    var a = wait * wait * (3 - 2 * wait) * (me.x > 0 ? -2.5 : 2.5);
    var out = o.state === "end" ? 1 : 0;
    o.end = (o.end || 0) + (out - (o.end || 0)) * Math.min(1, dt * 1.6);
    a += o.end * (2.4 + Math.sin(X.clock() * 0.25) * 0.4);
    var back = 13.5 + o.end * 1.5 - Math.min(1, wait * 2) * 5;
    var hi = 7.4 - o.end * 2.6 + wait * 1.2;
    o.cx += (me.x - o.cx) * Math.min(1, dt * 6);
    vA.copy(f.p).addScaledVector(f.l, o.cx * 0.78 + Math.sin(a) * back).addScaledVector(f.t, -Math.cos(a) * back).addScaledVector(f.u, hi + Math.max(0, me.h) * 0.35);
    var cut = !o.cut;
    o.cut = true;
    if (cut) {
      cP.copy(vA);
      cU.copy(f.u);
    }
    // relativ zum Tier dämpfen, damit die Kamera bei Turbo nicht zurückfällt
    cP.lerp(vA, 1 - Math.exp(-dt * (o.state === "run" ? 26 : 9)));
    cU.lerp(f.u, 1 - Math.exp(-dt * 9)).normalize();
    camera.position.copy(cP);
    var sh = X.cam.shake || 0;
    if (sh > 0) {
      camera.position.x += (Math.random() - 0.5) * sh * 2;
      camera.position.y += (Math.random() - 0.5) * sh * 2;
      X.cam.shake = Math.max(0, sh - dt * 1.4);
    }
    camera.up.copy(cU);
    var near_ = Math.max(wait, o.end);
    cL.copy(f.p).addScaledVector(f.l, o.cx * (0.86 + near_ * 0.14)).addScaledVector(f.u, 2.6 + near_ * 1).addScaledVector(f.t, 9 * (1 - near_));
    camera.lookAt(cL);
    setFov(base + (me.boost > 0 ? 13 : 3) * (1 - near_));
    return true;
  }

  // ------------------------------------------------------------------
  // Mitspieler
  // ------------------------------------------------------------------
  Rc.onMsg = function (id, m, p) {
    if (m.a === "st") {
      var w = num(m.w, 12);
      if (w < 1 || (invite && invite.id === m.r)) return;
      if (typeof m.r !== "number") return;
      invite = { id: m.r, at: now() + w, name: p.name };
      return;
    }
    if (m.a !== "p" || typeof m.r !== "number") return;
    var o = rem[id] || (rem[id] = { d: num(m.d + 40, 5000) - 40, x: 0, h: 0 });
    o.id = m.r;
    o.sl = Math.floor(num(m.sl, 5));
    o.td = num(m.d + 40, 5000) - 40;
    o.tx = num(m.x + 6, 12) - 6;
    o.th = num(m.h, 9);
    o.v = num(m.v, 90);
    o.f = num(m.f, 999);
    o.seen = now();
    o.name = p.name;
  };
  function tickRemote(dt) {
    var t = now();
    for (var id in rem) {
      var o = rem[id];
      if (t - o.seen > 2.5) {
        delete rem[id];
        continue;
      }
      o.td += o.v * dt;
      if (Math.abs(o.td - o.d) > 60) o.d = o.td;
      o.d += o.v * dt + (o.td - o.d) * Math.min(1, dt * 5);
      o.x += (o.tx - o.x) * Math.min(1, dt * 8);
      o.h += (o.th - o.h) * Math.min(1, dt * 12);
    }
    if (!race) return;
    // Mitfahrer in die Rangliste aufnehmen
    race.all = race.all.filter(function (r) {
      return !r.net || (rem[r.net] && rem[r.net].id === race.id) || r.fin;
    });
    for (id in rem) {
      if (rem[id].id !== race.id) continue;
      var r = null;
      race.all.forEach(function (q) {
        if (q.net === id) r = q;
      });
      if (!r) race.all.push((r = racer({ net: id, name: rem[id].name, icon: "🙂" })));
      r.d = rem[id].d;
      r.x = rem[id].x;
      if (rem[id].f) r.fin = rem[id].f;
    }
  }
  /** Darstellung eines Mitspielers auf der Bahn (von play3d.js) */
  Rc.remote = function (id, r, dt, clock) {
    var o = rem[id];
    if (!o || !st || !r.mnt || now() - o.seen > 1.5) return false;
    if (!o.r) o.r = racer({});
    o.r.d = o.d;
    o.r.x = o.x;
    o.r.h = o.h;
    o.r.v = o.v;
    pose(o.r, r.mnt, r.g, dt, clock);
    anim(r.g, r.mnt.id, r.mnt);
    return true;
  };

  // ------------------------------------------------------------------
  // Anzeige
  // ------------------------------------------------------------------
  function mkHud() {
    if (hud) hud.parentNode.removeChild(hud);
    hud = doc.createElement("div");
    hud.id = "rnHud";
    hud.innerHTML =
      '<div class="rn-pos"><b>1.</b><small></small></div><div class="rn-bar"><i></i></div><div class="rn-top"><span class="rn-lap"></span><span class="rn-time"></span></div>' +
      '<button class="rn-item" type="button" aria-label="Fundstück benutzen"></button><button class="btn btn-red btn-small rn-out" type="button">✕</button><div class="rn-end"></div>';
    doc.getElementById("app").appendChild(hud);
    var q = function (s) {
      return hud.querySelector(s);
    };
    hud.pos = q(".rn-pos b");
    hud.of = q(".rn-pos small");
    hud.bar = q(".rn-bar");
    hud.lap = q(".rn-lap");
    hud.time = q(".rn-time");
    hud.item = q(".rn-item");
    hud.end = q(".rn-end");
    hud.item.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (race && race.state === "run") use(race.me);
    });
    q(".rn-out").addEventListener("click", function () {
      Rc.leave();
    });
    race.dots = {};
  }
  function drawHud(dt) {
    var o = race;
    if (!hud) return;
    o.hudT -= dt;
    if (o.hudT > 0) return;
    o.hudT = 0.09;
    function set(el, k, v) {
      if (el["_" + k] === v) return;
      el["_" + k] = v;
      if (k === "h") el.innerHTML = v;
      else el.textContent = v;
    }
    var me = o.me;
    var pos = me.fin ? place(me) : place(me);
    set(hud.pos, "t", pos + ".");
    hud.pos.parentNode.className = "rn-pos p" + Math.min(4, pos);
    set(hud.of, "t", "von " + o.all.length);
    set(hud.lap, "t", o.state === "wait" ? (-o.t > 4.5 ? "Mitspieler können noch dazukommen" : "Gleich geht’s los") : "Runde " + Math.min(LAPS, o.lap + 1) + " / " + LAPS);
    set(hud.time, "t", o.state === "wait" ? "" : time(me.fin || Math.max(0, o.t)));
    var it = KINDS[me.item];
    set(hud.item, "h", it ? it.i + (U.touch ? "" : "<u>F</u>") : "");
    hud.item.classList.toggle("on", !!it && o.state === "run");
    // Streckenleiste mit allen Tieren
    o.all.forEach(function (r) {
      var k = r.net || r.name;
      var e = o.dots[k];
      if (!e) {
        e = o.dots[k] = doc.createElement("span");
        e.textContent = r.icon;
        if (r === me) e.className = "me";
        hud.bar.appendChild(e);
      }
      e.style.left = (clamp(r.fin ? 1 : r.d / (LAPS * L), 0, 1) * 100).toFixed(1) + "%";
    });
    if (o.state === "end") {
      var li = o.all.slice().sort(function (a, b) {
        return ahead(a, b) ? -1 : 1;
      });
      var h = "<b>" + (o.pos === 1 ? "🏆 Gewonnen!" : "🏁 " + o.pos + ". Platz") + "</b><ol>";
      li.forEach(function (r, i) {
        h += "<li" + (r === me ? ' class="me"' : "") + "><i>" + (i + 1) + "</i>" + r.icon + " <span>" + U.h.esc(r.name) + "</span><em>" + (r.fin ? time(r.fin) : "…") + "</em></li>";
      });
      h += "</ol><p>" + (o.rec ? "🌟 Neue Bestzeit! " : "Bestzeit " + time(data().Best) + " · ") + o.got + "</p>";
      if (hud.end._l !== h) {
        hud.end._l = h;
        if (!hud.end.firstChild) hud.end.innerHTML = '<div></div><div class="rn-btns"><button class="btn btn-green" data-action="rnAgain">🏁 Nochmal</button><button class="btn btn-blue" data-action="rnLeave">⬇️ Runter</button></div>';
        hud.end.firstChild.innerHTML = h;
        hud.classList.add("end");
      }
    }
  }
  doc.addEventListener("keydown", function (e) {
    if (race && race.state === "run" && !e.repeat && (e.code === "KeyF" || e.code === "KeyE")) use(race.me);
    if (race && race.state === "end" && !e.repeat && (e.code === "KeyE" || e.code === "Enter")) Rc.again();
  });
  /** Einladung: großer Knopf, solange ein Mitspieler am Start wartet */
  var inv = null;
  function tickInvite() {
    var w = invite ? invite.at - now() : 0;
    var on = w > 1 && !race && !Pl.mode() && !Pl.busy() && !IM.Progress.inTutorial() && !(IM.Zones && IM.Zones.cur) && !(IM.Party && IM.Party.here) && !(IM.Fight && IM.Fight.active()) && U.calm() && !U.panel;
    if (!on) {
      if (inv) inv.parentNode.removeChild(inv);
      inv = null;
      return;
    }
    if (!inv) {
      inv = doc.createElement("button");
      inv.type = "button";
      inv.className = "btn btn-purple rn-inv";
      inv.setAttribute("data-action", "rnJoin");
      inv.innerHTML = "🏁 <span></span>";
      doc.getElementById("app").appendChild(inv);
      sfx("gong", 0.35);
    }
    var t = "Mitrennen mit " + invite.name + "? " + Math.ceil(w);
    if (inv.lastChild.textContent !== t) inv.lastChild.textContent = t;
  }

  // ------------------------------------------------------------------
  // Ort am Boden und Takt
  // ------------------------------------------------------------------
  var asked = 0;
  function load() {
    if (asked > now()) return;
    asked = now() + 20;
    IM.World.late(PACK, function () {});
  }
  function init(x) {
    X = x;
    T = X.THREE;
  }
  var drawn = 0;
  function tick(dt, clock) {
    var Ps = X.player.p;
    var main = !(IM.Zones && IM.Zones.cur);
    if (!st) {
      if (IM.World.lateOk(PACK)) {
        gate = new T.Group();
        gate.add(Pl.model("rnStand"));
        gate.position.set(AT[0], 0, AT[1]);
        gate.rotation.y = Math.PI;
        X.scene.add(gate);
        build();
      } else if (main && clock > 15) load();
      return;
    }
    var fight = IM.Fight && IM.Fight.active();
    var on = !!race || Rc.film;
    gate.visible = main && !on && Ps.y > -9 && Math.hypot(Ps.x - AT[0], Ps.z - AT[1]) < 260;
    st.g.visible = on || (main && Ps.y > -9 && !fight && !IM.World.mineView);
    st.near.visible = on;
    if (!race) tickRemote(dt);
    if (invite || inv) tickInvite();
    if (!st.g.visible) return;
    drawn -= dt;
    if (on || drawn < 0) {
      drawn = 0.1;
      qA.identity();
      st.bal.forEach(function (b, i) {
        putAt(st.mBal, i, vA.set(C[0] + b[0], C[1] + b[1] + Math.sin(clock * 0.6 + i * 2) * 1.6, C[2] + b[2]), qA.setFromAxisAngle(vB.set(0, 1, 0), clock * 0.1 + i), b[3]);
      });
    }
    if (on) draw(dt, clock);
  }
  function draw(dt, clock) {
    var t = race ? race.clock : clock;
    st.box.forEach(function (b, i) {
      var k = clamp((t - b.off) * 4, 0, 1);
      setAt(st.mBox, i, b.s, b.x, 2 + Math.sin(clock * 2.5 + i) * 0.25, clock * 1.4 + i, b.off > t ? 0.001 : Math.max(0.001, k) * 1.05);
    });
    var lap = race ? race.lap : -2;
    st.coin.forEach(function (c, i) {
      setAt(st.mCoin, i, c.s, c.x, 1.7, clock * 3 + i * 0.4, c.got === lap ? 0.001 : 1);
    });
    if (!race) return;
    tickGhost(dt, clock);
    race.bots.forEach(function (b) {
      var o = b.bot;
      pose(b, o.m, o.g, dt, clock);
      anim(o.g, b.kind, o.m);
      spot(b, 9, o.lab.pos);
      // nicht direkt vor der Kamera im Weg stehen
      var c = X.camera.position;
      var q = o.g.position;
      var near = c.distanceTo(q) < (race.state === "run" ? 7.5 : 4.5);
      if (!near && X.player.model) {
        // auch nicht zwischen Kamera und eigener Figur
        var h = X.player.model.position;
        var dx = h.x - c.x;
        var dy = h.y - c.y;
        var dz = h.z - c.z;
        var k = clamp(((q.x - c.x) * dx + (q.y - c.y) * dy + (q.z - c.z) * dz) / (dx * dx + dy * dy + dz * dz + 0.01), 0, 1);
        near = k > 0.02 && k < 0.82 && Math.hypot(c.x + dx * k - q.x, c.y + dy * k - q.y, c.z + dz * k - q.z) < 3.4;
      }
      o.g.visible = o.m.g.visible = !near;
    });
  }
  function prompt(P) {
    if (!gate || race || IM.Progress.inTutorial()) return null;
    if (Math.hypot(P.x - AT[0], P.z - AT[1]) > 7.5) return null;
    var b = data().Best;
    return { id: "rennen", action: "Rennen", object: "🏁 Himmelsrennen" + (b ? " · Bestzeit " + time(b) : ""), hold: 0, x: AT[0], y: 6, z: AT[1], d: Math.hypot(P.x - AT[0], P.z - AT[1]) - 2, run: function () {
      Rc.start();
    } };
  }

  // ------------------------------------------------------------------
  // Admin, Film
  // ------------------------------------------------------------------
  Rc.admin = function (what) {
    if (what === "rennen") {
      U.closePanel();
      return Rc.start() ? [true, "🏁 Himmelsrennen"] : [false, "Gerade geht es nicht"];
    }
    if (what === "rennensieg" || what === "rennenitem") {
      if (!race || race.state !== "run") return [false, "Du fährst gerade kein Rennen"];
      if (what === "rennenitem") race.me.item = "turbo";
      else race.auto = true;
      return [true, what === "rennenitem" ? "⚡ Turbo bekommen" : "🚀 Dauer-Turbo"];
    }
    if (what === "rennengeist") {
      noGhost = !noGhost;
      if (race) {
        ghostShow(false);
        race.ghost = noGhost ? null : mkGhost();
      }
      return [true, noGhost ? "👻 Geist aus" : data().Best ? "👻 Geist an" : "👻 Geist an – er kommt nach deiner ersten Bestzeit"];
    }
    if (what === "rennenreset") {
      E.data().Rennen = Rc.clean(null);
      G.save();
      return [true, "🏁 Bestzeit gelöscht"];
    }
    return [false, "Unbekannt"];
  };
  /** Film: die Bots an der Stelle s fahren lassen (null = aus) */
  Rc.show = function (s, dt, clock) {
    if (!st) return null;
    if (s === null) {
      Rc.film = false;
      showBots(0);
      return null;
    }
    if (!Rc.film) {
      Rc.film = true;
      mkBots();
      showBots(5);
      st.g.visible = st.near.visible = true;
      st.demo = BOTS.map(function (q, i) {
        return racer({ kind: q.m, x: [3, -2.5, 0.5, 4, -4][i], off: -i * 7 + (i % 2) * 2 });
      });
    }
    st.demo.forEach(function (r, i) {
      var o = st.bots[i];
      r.d = s + r.off + Math.sin(clock * 0.9 + i * 2) * 3;
      r.x = [3, -2.5, 0.5, 4, -4][i] + Math.sin(clock * 1.3 + i) * 0.9;
      r.vx = Math.cos(clock * 1.3 + i) * 6;
      r.v = 48;
      pose(r, o.m, o.g, dt, clock);
      anim(o.g, r.kind, o.m);
    });
    return frame(s, fA);
  };
  Rc._ = function () {
    return { race: race, st: st, L: L, loop: st ? near(LOOP.x, LOOP.r * 2, LOOP.z + LOOP.dz / 2) : 0, gap: gap, rem: rem, invite: invite, frame: frame, mk: mk, AT: AT };
  };
  U.ACTIONS.rnAgain = Rc.again;
  U.ACTIONS.rnLeave = function () {
    Rc.leave();
  };
  U.ACTIONS.rnJoin = function () {
    Rc.start(true);
  };
  Pl.place({
    id: "rennen",
    icon: "🏁",
    name: "Himmelsrennen",
    text: "Mit dem Reittier über die Regenbogenbahn",
    x: AT[0],
    z: AT[1],
    ly: 13.5,
    tx: 0,
    tz: -9,
    build: init,
    tick: tick,
    prompt: prompt,
  });
})(typeof window !== "undefined" ? window : globalThis);
