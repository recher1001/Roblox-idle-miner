/*
  party.js - Farben-Party: das Minispiel auf der schwebenden Bühne
  ================================================================
  Eine Farbe wird angesagt - alle rennen auf ein Feld in dieser Farbe, dann
  fallen die anderen Felder weg. Zehn Durchgänge, immer schneller.
  Der Ablauf wird nur aus Startzeit und Rundennummer berechnet. Wer oben ist,
  schickt den Mitspielern seine Startzeit; so sehen alle dasselbe, auch die
  Computer-Mitspieler. Eingang: Regenbogen-Tor am Marktplatz.
  Gespeichert in G.data.Extra.Farben = { Day, N, Best, Wins, Plays }
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Extra) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var U = IM.UI;
  var G = IM.Game;
  var doc = root.document;
  var Fp = {};
  IM.Party = Fp;
  var PACK = "assets_party";
  var GATE = [34, 133]; // Tor am Boden, schaut zum Brunnen (-x)
  var D = [172, 92, 226]; // Mitte der Spielfläche, Oberkante der Felder
  var N = 8;
  var S = 4.6;
  var H = (N * S) / 2;
  var FAR = [H + 3.1, H + 11.2]; // Balkon: vorn, hinten (Richtung -z)
  var COL = [
    { n: "Rot", c: 0xff3b4e, css: "#ff3b4e", s: "star" },
    { n: "Gelb", c: 0xffdc26, css: "#ffd21f", s: "sun" },
    { n: "Grün", c: 0x35c94a, css: "#35c94a", s: "tri" },
    { n: "Blau", c: 0x2f8dff, css: "#2f8dff", s: "drop" },
    { n: "Rosa", c: 0xff7ac8, css: "#ff7ac8", s: "heart" },
    { n: "Orange", c: 0xff7a10, css: "#ff8a1e", s: "square" },
  ];
  // so lange darf man laufen (Sekunden), dann fehlt der Boden, dann kommt er wieder
  var RUN = [5.4, 4.8, 4.3, 3.8, 3.4, 3.1, 2.8, 2.5, 2.25, 2.0];
  var GONE = 1.5;
  var BACK = 0.75;
  var LOBBY = 8;
  var W = RUN.length;
  var START = []; // Beginn jedes Durchgangs
  var t0 = LOBBY;
  RUN.forEach(function (r) {
    START.push(t0);
    t0 += r + GONE + BACK;
  });
  var END = t0;
  var CY = END + 7;
  var BOTS = ["Funki", "Momo", "Zappel", "Kiki", "Rumpel", "Lotti", "Bolle"];

  var X = null;
  var T = null;
  var st = null; // Bühne (three.js)
  var gate = null;
  var base = 0; // Beginn der Runde 0 (Sekunden)
  var seed = 0;
  var here = false;
  var me = { rid: -1, st: "watch", w: 0 }; // watch, play, out, won
  var heard = {}; // Startzeiten der anderen: id -> { b, s, t }
  var plan = null;
  var hud = null;
  var lastW = -1;
  var tick10 = -1;
  var sent = 0;
  Fp.here = false;
  Fp.D = D;

  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function now() {
    return Date.now() / 1000;
  }
  function rng(a, b) {
    var x = Math.imul((a | 0) ^ 0x9e3779b9, 2654435761) ^ Math.imul((b | 0) + 77, 1597334677);
    return function () {
      x = (x + 0x6d2b79f5) | 0;
      var t = Math.imul(x ^ (x >>> 15), 1 | x);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------
  // Speichern
  // ------------------------------------------------------------------
  function num(v, hi) {
    v = Math.floor(+v);
    return v > 0 ? Math.min(hi, v) : 0;
  }
  Fp.clean = function (r) {
    r = r && typeof r === "object" ? r : {};
    return { Day: typeof r.Day === "string" ? r.Day.slice(0, 12) : "", N: num(r.N, 9999), Best: num(r.Best, W), Wins: num(r.Wins, 1e7), Plays: num(r.Plays, 1e7) };
  };
  function data() {
    var d = E.data();
    if (!d.Farben) d.Farben = Fp.clean(null);
    if (d.Farben.Day !== E.today()) {
      d.Farben.Day = E.today();
      d.Farben.N = 0;
    }
    return d.Farben;
  }
  Fp.wins = function () {
    return G.data ? data().Wins : 0;
  };
  Fp.plays = function () {
    return G.data ? data().Plays : 0;
  };

  // ------------------------------------------------------------------
  // Ablauf: alles aus Uhr und Zufallszahl
  // ------------------------------------------------------------------
  /** { rid, t, w, ph, p } - ph: lobby, run, gone, back, end; p = 0..1 */
  function state(at) {
    var q = (at === undefined ? now() : at) - base;
    var rid = Math.floor(q / CY);
    var t = q - rid * CY;
    if (t < LOBBY) return { rid: rid, t: t, w: 0, ph: "lobby", p: t / LOBBY, left: LOBBY - t };
    if (t >= END) return { rid: rid, t: t, w: W - 1, ph: "end", p: (t - END) / (CY - END), left: CY - t };
    var w = 0;
    while (w + 1 < W && t >= START[w + 1]) w++;
    var k = t - START[w];
    if (k < RUN[w]) return { rid: rid, t: t, w: w, ph: "run", p: k / RUN[w], left: RUN[w] - k };
    k -= RUN[w];
    if (k < GONE) return { rid: rid, t: t, w: w, ph: "gone", p: k / GONE, left: GONE - k };
    return { rid: rid, t: t, w: w, ph: "back", p: (k - GONE) / BACK, left: BACK - k + GONE };
  }
  Fp.state = state;
  /** wie state(), vor dem Start der ersten Runde = Pause */
  function current() {
    return now() < base ? { rid: 0, t: 0, w: 0, ph: "lobby", p: 0, left: LOBBY + base - now() } : state();
  }
  /** Farben aller Felder und die Bots dieser Runde */
  function makePlan(rid) {
    var r = rng(seed, rid * 31 + 7);
    var P = { rid: rid, seed: seed, tiles: [], want: [], bots: [] };
    var last = -1;
    for (var w = 0; w < W; w++) {
      var n = w < 3 ? 4 : w < 6 ? 5 : 6; // Anzahl Farben
      var b = w < 4 ? 2 : 1; // große oder kleine Felder
      var m = N / b;
      var want;
      do want = Math.floor(r() * n);
      while (want === last);
      last = want;
      var cells = [];
      for (var i = 0; i < m * m; i++) {
        var c = Math.floor(r() * (n - 1));
        cells.push(c >= want ? c + 1 : c);
      }
      // gute Felder: gleichmäßig in Viertel verteilt, damit immer eins in der Nähe ist
      var good = b === 2 ? 5 - Math.floor(w / 2) : [0, 0, 0, 0, 14, 12, 10, 8, 7, 6][w];
      for (var g = 0; g < good; g++) {
        var hx = g % 2;
        var hz = (g >> 1) % 2;
        for (var q = 0; q < 20; q++) {
          var a = Math.floor(r() * (m / 2)) + hx * (m / 2);
          var e = Math.floor(r() * (m / 2)) + hz * (m / 2);
          if (cells[e * m + a] !== want) {
            cells[e * m + a] = want;
            break;
          }
        }
      }
      var L = [];
      for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) L.push(cells[Math.floor(z / b) * m + Math.floor(x / b)]);
      P.tiles.push(L);
      P.want.push(want);
    }
    // Bots: wann rennt wer wohin, und wer fällt wann
    BOTS.forEach(function (nm, i) {
      var x = (r() - 0.5) * H * 1.5;
      var z = (r() - 0.5) * H * 1.5;
      var B = { n: nm, x: x, z: z, way: [], out: -1 };
      var skill = 0.985 - i * 0.012;
      for (var w = 0; w < W && B.out < 0; w++) {
        var ok = r() < skill - w * 0.03;
        var best = null;
        for (var c = 0; c < N * N; c++) {
          var good = P.tiles[w][c] === P.want[w];
          if (good !== ok) continue;
          var tx = ((c % N) + 0.5) * S - H + (r() - 0.5) * 2.4;
          var tz = (Math.floor(c / N) + 0.5) * S - H + (r() - 0.5) * 2.4;
          var d = Math.hypot(tx - x, tz - z) + r() * 5;
          if (!best || d < best.d) best = { d: d, x: tx, z: tz };
        }
        if (!best) best = { x: x, z: z };
        var len = Math.hypot(best.x - x, best.z - z);
        var go = 0.35 + r() * Math.min(0.9, RUN[w] * 0.25);
        B.way.push({ x0: x, z0: z, x1: best.x, z1: best.z, go: go, dur: Math.max(0.15, Math.min(RUN[w] - go - 0.1, len / 15)), f: Math.atan2(best.x - x, best.z - z), len: len });
        x = best.x;
        z = best.z;
        if (!ok) B.out = w;
      }
      P.bots.push(B);
    });
    return P;
  }
  Fp._plan = makePlan;
  function getPlan(rid) {
    if (!plan || plan.rid !== rid || plan.seed !== seed) plan = makePlan(rid);
    return plan;
  }

  // ------------------------------------------------------------------
  // Mitspieler
  // ------------------------------------------------------------------
  function above(x, y, z) {
    return y > D[1] - 14 && y < D[1] + 40 && Math.abs(x - D[0]) < H + 9 && z - D[2] < H + 9 && z - D[2] > -H - 13;
  }
  function others() {
    var L = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    var out = [];
    for (var id in L) if (L[id].name && above(L[id].x, L[id].y, L[id].z)) out.push(id);
    return out.sort();
  }
  /** Startzeit eines Mitspielers (b = vergangene Sekunden) */
  Fp.onMsg = function (id, m) {
    var b = +m.b;
    var s = Math.floor(+m.s);
    if (!isFinite(b) || b < 0 || b > 1e7 || !(s >= 0 && s < 1e9)) return;
    heard[id] = { b: now() - b, s: s, t: now() };
    if (here) agree();
  };
  /** Bei verschiedenen Startzeiten gilt die ältere */
  function agree() {
    var best = null;
    for (var id in heard) {
      var q = heard[id];
      if (now() - q.t > 5) {
        delete heard[id];
        continue;
      }
      if (q.s === seed) continue;
      if (!best || q.b < best.b) best = q;
    }
    if (best && best.b < base - 0.4) {
      base = best.b;
      seed = best.s;
      fresh();
    }
  }
  function fresh() {
    plan = null;
    lastW = -1;
    me = { rid: -1, st: "watch", w: 0 };
  }
  function begin() {
    base = now();
    seed = Math.floor(Math.random() * 1e9);
    fresh();
    agree();
    tell(true);
  }
  function tell(force) {
    if (!force && now() - sent < 1.6) return;
    sent = now();
    if (IM.Net && IM.Net.sendParty) IM.Net.sendParty({ b: +(now() - base).toFixed(2), s: seed });
  }

  // ------------------------------------------------------------------
  // Bühne bauen
  // ------------------------------------------------------------------
  function shape(g, s, x, y, r) {
    // weißes Zeichen auf ein Canvas malen
    g.beginPath();
    var i, a;
    if (s === "star" || s === "sun") {
      var n = s === "star" ? 5 : 9;
      for (i = 0; i < n * 2; i++) {
        a = (i * Math.PI) / n - Math.PI / 2;
        var q = i % 2 ? r * (s === "star" ? 0.45 : 0.68) : r;
        g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
    } else if (s === "tri") {
      for (i = 0; i < 3; i++) {
        a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + r * 0.18 + Math.sin(a) * r);
      }
    } else if (s === "drop") {
      g.moveTo(x, y - r);
      g.bezierCurveTo(x + r * 0.3, y - r * 0.4, x + r * 0.78, y, x + r * 0.78, y + r * 0.32);
      g.arc(x, y + r * 0.28, r * 0.78, 0, Math.PI);
      g.bezierCurveTo(x - r * 0.78, y, x - r * 0.3, y - r * 0.4, x, y - r);
    } else if (s === "heart") {
      g.moveTo(x, y + r * 0.9);
      g.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.8, y - r * 1.15, x, y - r * 0.4);
      g.bezierCurveTo(x + r * 0.8, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
    } else {
      var k = r * 0.76;
      g.moveTo(x - k, y - k);
      g.lineTo(x + k, y - k);
      g.lineTo(x + k, y + k);
      g.lineTo(x - k, y + k);
    }
    g.closePath();
    g.lineJoin = "round";
    g.lineWidth = r * 0.22;
    g.stroke();
    g.fill();
  }
  function canvas(w, hh) {
    var c = doc.createElement("canvas");
    c.width = w;
    c.height = hh;
    return c;
  }
  function solids() {
    // Rand, Balkon, Stufe, Geländer
    var q = function (x0, y0, z0, x1, y1, z1) {
      return IM.World.addSolid(D[0] + x0, D[1] + y0, D[2] + z0, D[0] + x1, D[1] + y1, D[2] + z1, { noRay: true });
    };
    var a = H + 0.1;
    var b = H + 3.1;
    q(-b, -1.9, a, b, 0.08, b);
    q(-b, -1.9, -b, b, 0.08, -a);
    q(-b, -1.9, -a, -a, 0.08, a);
    q(a, -1.9, -a, b, 0.08, a);
    q(-13, 1.7, -FAR[1], 13, 2.64, -FAR[0]);
    q(-3.6, 0, -FAR[0] - 0.1, 3.6, 1.35, -FAR[0] + 1.5);
    q(-13, 2.6, -FAR[0] - 0.4, -4, 4.3, -FAR[0] - 0.1);
    q(4, 2.6, -FAR[0] - 0.4, 13, 4.3, -FAR[0] - 0.1);
    q(-13, 2.6, -FAR[1], -12.7, 5.2, -FAR[0]);
    q(12.7, 2.6, -FAR[1], 13, 5.2, -FAR[0]);
    q(-13, 2.6, -FAR[1], -3.4, 5.2, -FAR[1] + 0.4);
    q(3.4, 2.6, -FAR[1], 13, 5.2, -FAR[1] + 0.4);
    // Türme
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        q(s * (H + 1.65) - 1.3, 0, t * (H + 1.65) - 1.3, s * (H + 1.65) + 1.3, 9.6, t * (H + 1.65) + 1.3);
      });
    });
    // neun wandernde Blöcke unter den Füßen
    var L = [];
    for (var i = 0; i < 9; i++) L.push(q(0, -500, 0, S, -499, S));
    return L;
  }
  function buildStage() {
    var g = new T.Group();
    g.position.set(D[0], D[1], D[2]);
    g.add(Pl.model("fpBuehne"));
    // Felder
    var geo = IM.Assets.geo(T, "fpPlatte", "std");
    var mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    var glow = { value: 0.3 }; // nachts heller, damit Gelb und Orange verschieden bleiben
    mat.onBeforeCompile = function (s) {
      s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * uE;").replace("#include <common>", "#include <common>\n uniform float uE;");
      s.uniforms.uE = glow;
    };
    var tiles = new T.InstancedMesh(geo, mat, N * N);
    tiles.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * N * 3), 3);
    tiles.frustumCulled = false;
    tiles.receiveShadow = true;
    g.add(tiles);
    // Zeichen auf den Feldern
    var cv = canvas(384, 256);
    var c2 = cv.getContext("2d");
    c2.fillStyle = c2.strokeStyle = "#fff";
    COL.forEach(function (c, i) {
      shape(c2, c.s, 64 + (i % 3) * 128, 64 + Math.floor(i / 3) * 128, 44);
    });
    var atlas = new T.CanvasTexture(cv);
    atlas.anisotropy = 4;
    var pg = new T.PlaneGeometry(2.9, 2.9);
    pg.rotateX(-Math.PI / 2);
    pg.rotateY(Math.PI); // vom Balkon aus richtig herum
    pg.translate(0, 0.02, 0);
    var idx = new T.InstancedBufferAttribute(new Float32Array(N * N), 1);
    pg.setAttribute("aI", idx);
    var sign = new T.InstancedMesh(
      pg,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: { uM: { value: atlas } },
        vertexShader: "attribute float aI; varying vec2 vU; void main(){ float r=floor(aI/3.0+0.01); vU=(uv+vec2(aI-r*3.0,1.0-r))/vec2(3.0,2.0); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }",
        fragmentShader: "varying vec2 vU; uniform sampler2D uM; void main(){ float a=texture2D(uM,vU).a; if(a<0.02) discard; gl_FragColor=vec4(1.0,1.0,1.0,a*0.72); }",
      }),
      N * N
    );
    sign.frustumCulled = false;
    sign.instanceMatrix = tiles.instanceMatrix;
    g.add(sign);
    // Würfel mit der gesuchten Farbe
    var cube = new T.Group();
    cube.add(Pl.model("fpWuerfel"));
    var fc = canvas(256, 256);
    var ft = new T.CanvasTexture(fc);
    var fm = new T.MeshBasicMaterial({ map: ft, toneMapped: false });
    for (var i = 0; i < 4; i++) {
      var p = new T.Mesh(new T.PlaneGeometry(5.8, 5.8), fm);
      p.rotation.y = (i * Math.PI) / 2;
      p.position.set(Math.sin(p.rotation.y) * 3.04, 0, Math.cos(p.rotation.y) * 3.04);
      cube.add(p);
    }
    cube.position.y = 17;
    g.add(cube);
    X.scene.add(g);
    st = { g: g, tiles: tiles, sign: sign, idx: idx, cube: cube, fc: fc, ft: ft, face: "", pat: "", M: new T.Matrix4(), c: new T.Color(), bots: [], cubeS: 0, glow: glow };
    st.under = solids();
    Fp.stage = st;
  }
  function paintFace(txt, col) {
    var k = txt + "|" + col;
    if (st.face === k) return;
    st.face = k;
    var g = st.fc.getContext("2d");
    var c = col === null ? null : COL[col];
    g.fillStyle = c ? c.css : "#2a1c5a";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "rgba(255,255,255,.16)";
    g.fillRect(0, 0, 256, 88);
    g.fillStyle = "#fff";
    g.strokeStyle = "#2a1408";
    if (c) {
      g.strokeStyle = "rgba(0,0,0,.35)";
      shape(g, c.s, 128, 104, 74);
      g.fillStyle = "#fff";
      shape(g, c.s, 128, 104, 68);
    }
    g.font = "900 " + (c ? 54 : 104) + "px Lilita One, Fredoka, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 12;
    g.strokeStyle = "#2a1408";
    var y = c ? 218 : 132;
    g.strokeText(txt, 128, y);
    g.fillText(txt, 128, y);
    st.ft.needsUpdate = true;
    st.cubeS = 1;
  }
  function mkBots() {
    if (st.bots.length) return;
    BOTS.forEach(function (n, i) {
      var L = IM.Models.lookFor(900 + i * 13, null, { player: true, name: i % 2 ? "Mia" : null });
      L.shirt = COL[(i + 2) % 6].c;
      L.hat = ["cap", "none", "none", "none", "cap", "none", "none"][i];
      L.pickaxe = false;
      var g = IM.Models.human(L);
      g.rotation.order = "YXZ";
      g.visible = false;
      st.g.add(g);
      st.bots.push({ g: g, ph: i, lab: X.addLabel("wl-player", '<span class="wl-pname">🤖 ' + n + "</span>", 0, 0, 0, 60) });
    });
  }

  // ------------------------------------------------------------------
  // Hinauf und hinunter
  // ------------------------------------------------------------------
  function flash(cls) {
    var el = doc.createElement("div");
    el.className = "warp " + cls;
    doc.body.appendChild(el);
    root.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1200);
  }
  function look(yaw) {
    X.player.face = yaw;
    X.cam.yaw = yaw + Math.PI;
    X.cam.pitch = 0.5;
    if (X.cam.dist < 17) X.cam.dist = 17;
  }
  /** Sprung von a nach b mit Salto; nach = Funktion danach */
  function leap(b, dur, high, after, flip) {
    var P = X.player;
    var a = [P.p.x, P.p.y, P.p.z];
    var t = 0;
    sfx("boing", 0.7);
    Pl.setMode({
      id: "party",
      code: 4,
      clean: false,
      abort: function () {
        P.p.set(b[0], b[1], b[2]);
        Pl.setMode(null);
      },
      pose: function () {
        return flip === false || t > dur * 0.72 ? { mode: "hero", t: 0 } : { mode: "flip", t: (t / (dur * 0.36)) % 1 };
      },
      step: function (dt) {
        t += dt;
        var k = Math.min(1, t / dur);
        P.p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * high, a[2] + (b[2] - a[2]) * k);
        P.v.set(0, 0, 0);
        if (dur > 1.5) Pl.puff({ x: P.p.x, y: P.p.y + 1.5, z: P.p.z, s: 1.6, s2: 0.2, life: 0.9, c: [[1, 0.3, 0.4], [1, 0.85, 0.2], [0.3, 0.85, 0.4], [0.3, 0.6, 1], [1, 0.5, 0.8]][Math.floor(t * 14) % 5], kind: 1, add: true });
        if (k >= 1) {
          P.p.y = b[1] + 0.02;
          Pl.setMode(null);
          P.onGround = true;
          if (after) after();
        }
      },
      cam: null,
    });
  }
  function seat() {
    return [D[0] + (Math.random() - 0.5) * 16, D[1] + 2.66, D[2] - H - 6.5 - Math.random() * 2];
  }
  Fp.go = function () {
    X = Pl.X;
    if (!X || !gate) return [false, "Die Bühne ist noch nicht bereit"];
    if (Pl.mode() || Pl.busy() || (IM.Zones && IM.Zones.cur)) return [false, "Gerade nicht möglich"];
    if (IM.Brawl && IM.Brawl.carrying && IM.Brawl.carrying()) return [false, "Bring zuerst den Manager weg"];
    if (IM.Progress.inTutorial()) return [false, "Mach zuerst die Anleitung fertig"];
    U.closePanel();
    flash("up");
    sfx("riser", 0.4);
    sfx("bigwhoosh", 0.6);
    var P = X.player;
    var y0 = P.p.y;
    var t = 0;
    Pl.setMode({
      id: "warp",
      clean: true,
      abort: function () {
        Pl.setMode(null);
      },
      pose: function () {
        return { mode: "float", t: X.clock() };
      },
      step: function (dt) {
        t += dt;
        P.p.y = y0 + t * t * 14;
        P.v.set(0, 0, 0);
        if (t < 0.6) return;
        var s = seat();
        P.p.set(s[0], s[1], s[2]);
        look(0);
        Pl.setMode(null);
        P.onGround = true;
        begin();
        if (!Pl.seen("farben")) {
          Pl.note("farben");
          if (!others().length) base = now() + 3; // beim ersten Mal in Ruhe lesen
          Fp.teach = true;
        }
      },
      cam: null,
    });
    return [true, "🎨 Los geht's!"];
  };
  Fp.leave = function () {
    if (!X || !here || Pl.mode()) return;
    var b = [GATE[0] - 9, 0.1, GATE[1]];
    look(Math.atan2(b[0] - D[0], b[2] - D[2]));
    X.cam.pitch = 0.3;
    leap(b, 2.6, 26, function () {
      Pl.land(60);
      if (IM.Vfx) IM.Vfx.shock(b[0], b[2], 9, 0xffd23a, 0.5, 0.2);
      look(-Math.PI / 2);
    });
  };
  Fp.again = function () {
    if (!here || Pl.mode() || others().length) return;
    begin();
    base -= LOBBY - 3.2; // gleich weiter
    tell(true);
  };

  // ------------------------------------------------------------------
  // Mitspielen
  // ------------------------------------------------------------------
  function reward(w, won) {
    var d = data();
    d.Plays++;
    d.N++;
    var sh = d.N <= 8 ? (won ? 6 : w >= 7 ? 4 : w >= 4 ? 2 : w >= 2 ? 1 : 0) : won ? 1 : 0;
    var rec = w > d.Best;
    d.Best = Math.max(d.Best, w);
    if (won) d.Wins++;
    IM.Progress.addCounter("Farben");
    var got = E.give({ sec: 8 + w * 9 + (won ? 60 : 0), shards: sh, xp: 2 + w * 2 });
    G.save();
    return { got: got, rec: rec };
  }
  function fallen(s) {
    me.st = "out";
    var P = X.player;
    var y0 = P.p.y;
    var t = 0;
    sfx("whoosh", 0.9);
    me.res = reward(me.w, false);
    Pl.setMode({
      id: "party",
      code: 4,
      clean: false,
      abort: function () {
        Pl.setMode(null);
      },
      pose: function () {
        return { mode: "flip", t: (t * 2.2) % 1 };
      },
      step: function (dt) {
        t += dt;
        P.p.y = y0 - t * 9 - t * t * 24;
        P.v.set(0, 0, 0);
        if (t < 0.75) return;
        var q = seat();
        P.p.set(q[0], q[1], q[2]);
        look(0);
        P.onGround = true;
        Pl.setMode(null);
        sfx("boing", 0.6);
        if (IM.Vfx) IM.Vfx.shock(q[0], q[2], 6, COL[getPlan(s.rid).want[s.w]].c, 0.5, q[1] + 0.1);
      },
      cam: null,
    });
  }
  function onField(p) {
    return Math.abs(p.x - D[0]) < H + 3 && Math.abs(p.z - D[2]) < H + 3 && p.y > D[1] - 1;
  }
  function play(s, dt) {
    var P = X.player.p;
    var pl = getPlan(s.rid);
    if (me.rid !== s.rid) {
      me = { rid: s.rid, st: "watch", w: 0, hop: 0.7 + Math.random() * 0.5 };
      lastW = -1;
    }
    // Pause: alle hüpfen auf das Feld
    if (s.ph === "lobby" && me.st === "watch" && s.t > me.hop && !Pl.mode()) {
      me.st = "play";
      if (!onField(P)) {
        var a = Math.random() * 6.28;
        leap([D[0] + Math.cos(a) * 9, D[1] + 0.05, D[2] + Math.sin(a) * 9], 0.85, 6, null);
      }
    }
    if (me.st === "play" && s.ph !== "lobby") {
      if (s.ph === "end") {
        me.st = "won";
        me.w = W;
        me.res = reward(W, true);
        U.confetti(120);
        sfx("fanfare", 0.9);
        if (IM.Vfx) {
          IM.Vfx.shock(P.x, P.z, 16, 0xffd23a, 0.8, P.y + 0.1);
          Pl.sparkle(70, P.x, P.y + 5, P.z, [1, 0.85, 0.3], 12, 10);
        }
      } else if (P.y < D[1] - 1.6 && !Pl.mode()) fallen(s);
      else if (s.ph === "back" && me.w < s.w + 1) {
        me.w = s.w + 1;
        sfx("sparkle", 0.6);
      }
    }
    // Rand ist tabu, solange der Boden fehlt: sanft zurück auf die Fläche
    if (me.st === "play" && !Pl.mode() && s.ph !== "lobby") {
      var lim = H - 0.7;
      P.x = Math.max(D[0] - lim, Math.min(D[0] + lim, P.x));
      P.z = Math.max(D[2] - lim, Math.min(D[2] + lim, P.z));
    }
    // Töne
    if (s.ph === "run") {
      if (lastW !== s.w) {
        lastW = s.w;
        sfx("gong", 0.55);
      }
      var n = Math.ceil(s.left / 0.5);
      if (n <= 3 && n !== tick10) sfx("tick", 1);
      tick10 = n;
    } else if (s.ph === "gone" && tick10 !== -5) {
      tick10 = -5;
      sfx("whoosh", 0.8);
      sfx("punch", 0.4);
    }
    // die neun Blöcke unter den Füßen
    var cx = Math.floor((P.x - D[0] + H) / S);
    var cz = Math.floor((P.z - D[2] + H) / S);
    var i = 0;
    for (var z = cz - 1; z <= cz + 1; z++)
      for (var x = cx - 1; x <= cx + 1; x++) {
        var b = st.under[i++];
        var ok = x >= 0 && z >= 0 && x < N && z < N && (s.ph !== "gone" || pl.tiles[s.w][z * N + x] === pl.want[s.w]);
        b.x0 = D[0] - H + x * S;
        b.x1 = b.x0 + S;
        b.z0 = D[2] - H + z * S;
        b.z1 = b.z0 + S;
        b.y0 = ok ? D[1] - 0.9 : -500;
        b.y1 = ok ? D[1] : -499;
      }
    void dt;
  }

  // ------------------------------------------------------------------
  // Zeichnen
  // ------------------------------------------------------------------
  function ease(k) {
    return k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
  }
  function draw(s, clock, dt) {
    var pl = getPlan(s.rid);
    var w = s.ph === "end" ? W - 1 : s.w;
    var next = s.ph === "back" && s.w + 1 < W ? s.w + 1 : w; // kommt schon in neuen Farben hoch
    var want = pl.want[w];
    var pat = pl.seed + ":" + s.rid + ":" + next;
    if (st.pat !== pat) {
      st.pat = pat;
      for (var i = 0; i < N * N; i++) {
        st.c.setHex(COL[pl.tiles[next][i]].c).convertSRGBToLinear();
        st.tiles.instanceColor.setXYZ(i, st.c.r, st.c.g, st.c.b);
        st.idx.setX(i, pl.tiles[next][i]);
      }
      st.tiles.instanceColor.needsUpdate = true;
      st.idx.needsUpdate = true;
    }
    for (var c = 0; c < N * N; c++) {
      var x = ((c % N) + 0.5) * S - H;
      var z = (Math.floor(c / N) + 0.5) * S - H;
      var y = 0;
      var sc = 1;
      var good = pl.tiles[w][c] === want;
      var j = ((c * 37) % 11) / 11;
      if (s.ph === "run" && !good && s.left < 0.9) y = Math.sin(clock * 46 + c) * 0.09;
      else if (s.ph === "gone") {
        if (!good) {
          var k = ease((s.p * GONE - j * 0.12) / 0.55);
          y = -k * 16;
          sc = 1 - k * 0.85;
        } else y = Math.sin(Math.min(1, s.p * 3) * Math.PI) * 0.28;
      } else if (s.ph === "back" && !good) {
        var b = ease((s.p * BACK - j * 0.18) / 0.5);
        y = -(1 - b) * 9;
        sc = 0.4 + b * 0.6;
      } else if (s.ph === "lobby" || s.ph === "end") y = Math.sin(clock * 3 - (Math.abs(x) + Math.abs(z)) * 0.28) * 0.05 - 0.05;
      st.M.makeScale(sc, sc, sc);
      st.M.setPosition(x, y, z);
      st.tiles.setMatrixAt(c, st.M);
    }
    st.tiles.instanceMatrix.needsUpdate = true;
    st.glow.value = (X.Q > 1 ? 0.1 : 0.3) + 0.5 * (IM.Sky ? IM.Sky.o.night : 0);
    // Würfel
    if (s.ph === "lobby") paintFace(String(Math.ceil(s.left)), null);
    else if (s.ph === "end") paintFace("🏁", null);
    else if (s.ph === "back") paintFace("?", null);
    else paintFace(COL[want].n.toUpperCase(), want);
    st.cubeS = Math.max(0, st.cubeS - dt * 3);
    st.cube.scale.setScalar(1 + Math.sin(st.cubeS * Math.PI) * 0.22);
    st.cube.rotation.y = clock * 0.5;
    st.cube.position.y = 17 + Math.sin(clock * 1.4) * 0.5;
    // Bots
    var n = Math.max(0, BOTS.length - (here ? others().length : 0));
    st.alive = 0;
    st.bots.forEach(function (o, i) {
      var B = pl.bots[i];
      var on = i < n && (here || !!Fp.film);
      o.g.visible = on;
      o.lab.hideFight = !on || !!Fp.film;
      if (!on) return;
      var bx, bz, by = 0, mode = "idle", f = o.g.rotation.y, rx = 0;
      var out = B.out >= 0 && (s.w > B.out || s.ph === "end" || (s.w === B.out && (s.ph === "gone" || s.ph === "back")));
      if (s.ph === "lobby") {
        bx = B.x;
        bz = B.z;
        mode = i % 2 ? "idle" : "danceA";
        f = i;
      } else {
        var L = B.way[Math.min(s.w, B.way.length - 1)];
        var k = s.ph === "run" && s.w < B.way.length ? Math.max(0, Math.min(1, (s.p * RUN[s.w] - L.go) / L.dur)) : 1;
        bx = L.x0 + (L.x1 - L.x0) * k;
        bz = L.z0 + (L.z1 - L.z0) * k;
        if (k > 0 && k < 1 && L.len > 0.5) {
          mode = "walk";
          f = L.f;
        }
        if (s.ph === "end") mode = "victory";
      }
      if (out) {
        var q = (s.w > B.out || s.ph === "end" ? 9 : (s.ph === "gone" ? s.p * GONE : GONE + s.p * BACK)) - 0.12;
        if (q < 1.1) {
          by = -Math.max(0, q) * 9 - Math.max(0, q) * Math.max(0, q) * 24;
          mode = "jump";
          rx = q * 5;
        } else {
          // sitzt auf dem Balkon und feuert an
          bx = -10.5 + i * 3.4;
          bz = -H - 4.6;
          by = 2.66;
          f = 0;
          mode = i % 3 ? "cheer" : "idle";
        }
      } else st.alive++;
      o.ph += dt * (mode === "walk" ? 13 : 1);
      IM.Models.animHuman(o.g, mode === "walk" ? o.ph : mode === "danceA" ? clock * 1.6 : clock + i, mode, 1);
      o.g.position.set(bx, by, bz);
      var da = Math.atan2(Math.sin(f - o.g.rotation.y), Math.cos(f - o.g.rotation.y));
      o.g.rotation.y += da * Math.min(1, dt * 14);
      o.g.rotation.x = rx;
      o.lab.pos.set(D[0] + bx, D[1] + by + 7.2, D[2] + bz);
    });
  }

  // ------------------------------------------------------------------
  // Anzeige
  // ------------------------------------------------------------------
  function mkHud() {
    if (hud) return;
    hud = doc.createElement("div");
    hud.id = "fpHud";
    hud.innerHTML = '<div class="fp-card"><canvas width="128" height="128"></canvas><div class="fp-tx"><b></b><i class="fp-bar"><u></u></i><small></small></div></div><div class="fp-res"></div><div class="fp-btns">' + U.h.btn("btn-green", "🔁 Nochmal!", "fpAgain") + U.h.btn("btn-blue", "⬇️ Zum Marktplatz", "fpLeave") + "</div>";
    doc.getElementById("app").appendChild(hud);
    hud.q = {};
    ["canvas", "b", "u", "small", ".fp-res", ".fp-card"].forEach(function (k) {
      hud.q[k] = hud.querySelector(k);
    });
    hud.b1 = hud.querySelector('[data-action="fpAgain"]');
    hud.b2 = hud.querySelector('[data-action="fpLeave"]');
  }
  function text(el, t) {
    if (el._t !== t) {
      el._t = t;
      el.innerHTML = t;
    }
  }
  function drawHud(s) {
    mkHud();
    var pl = getPlan(s.rid);
    var q = hud.q;
    var want = pl.want[s.w];
    var ppl = others().length;
    var c = s.ph === "run" || s.ph === "gone" ? want : -1;
    if (hud.c !== c) {
      hud.c = c;
      var g = q.canvas.getContext("2d");
      g.clearRect(0, 0, 128, 128);
      q[".fp-card"].style.setProperty("--c", c < 0 ? "#8a6aff" : COL[c].css);
      if (c >= 0) {
        g.fillStyle = "#fff";
        g.strokeStyle = "#2a1408";
        shape(g, COL[c].s, 64, 64, 48);
        q[".fp-card"].classList.remove("pop");
        void q[".fp-card"].offsetWidth;
        q[".fp-card"].classList.add("pop");
      }
    }
    var big;
    if (s.ph === "lobby") big = me.st === "play" ? "Mach dich bereit!" : "Gleich geht es los!";
    else if (s.ph === "end") big = me.st === "won" ? "🏆 Gewonnen!" : "Runde vorbei";
    else if (s.ph === "back") big = me.st === "play" ? "Super!" : "Weiter geht's";
    else big = COL[want].n + "!";
    text(q.b, big);
    q.u.style.width = (s.ph === "run" || s.ph === "lobby" ? 100 - s.p * 100 : 0).toFixed(1) + "%";
    var sub = s.ph === "lobby" ? "Start in " + Math.ceil(s.left) : "Runde " + (s.w + 1) + " von " + W + " · 👥 " + ((st.alive || 0) + (me.st === "play" || me.st === "won" ? 1 : 0) + ppl);
    text(q.small, sub);
    var r = "";
    if (Fp.teach && s.ph !== "lobby" && s.ph !== "run") Fp.teach = false;
    if (Fp.teach) r = "<b>🎨 Farben-Party!</b><span>Renn auf die Farbe, die oben steht – die anderen Felder fallen weg!</span>";
    else
    if (me.st === "out" && me.res) r = "<b>" + (me.w ? me.w + (me.w === 1 ? " Runde" : " Runden") + " geschafft!" : "Hoppla! Gleich nochmal?") + (me.res.rec ? " ⭐ Rekord!" : "") + "</b><span>" + me.res.got + "</span>";
    else if (me.st === "won" && me.res) r = "<b>🏆 Alle " + W + " Runden geschafft!</b><span>" + me.res.got + "</span>";
    else if (me.st === "watch" && s.ph !== "lobby") r = "<b>👀 Schau kurz zu</b><span>Nächste Runde in " + Math.ceil(CY - s.t) + " s</span>";
    text(q[".fp-res"], r);
    hud.classList.toggle("res", !!r);
    var again = !ppl && (me.st === "out" || me.st === "won") && !Pl.mode();
    var off = me.st !== "play" && !Pl.mode();
    if (hud.a !== again) hud.b1.style.display = (hud.a = again) ? "" : "none";
    if (hud.o !== off) hud.b2.style.display = (hud.o = off) ? "" : "none";
  }
  function enter() {
    here = Fp.here = true;
    doc.body.classList.add("fpon");
    mkBots();
    Pl.dismount(true);
  }
  function exit() {
    here = Fp.here = Fp.teach = false;
    doc.body.classList.remove("fpon");
    if (hud) {
      hud.parentNode.removeChild(hud);
      hud = null;
    }
    if (/^party/.test(IM.Audio.playing() || "")) IM.Audio.music(null);
    st.bots.forEach(function (o) {
      o.g.visible = false;
      o.lab.hideFight = true;
    });
    me = { rid: -1, st: "watch", w: 0 };
  }
  /** true = kein Doppelsprung und kein Gleiter (sonst könnte man oben bleiben) */
  Fp.noAir = function () {
    return here && me.st === "play";
  };
  /** true = keine Meldungen und Fenster dazwischen */
  Fp.playing = function () {
    return here && (me.st === "play" || Fp.teach);
  };

  // ------------------------------------------------------------------
  function build(x) {
    X = x;
    T = X.THREE;
  }
  var tried = false;
  function tick(dt, clock) {
    var P = X.player.p;
    var main = !(IM.Zones && IM.Zones.cur);
    if (!gate) {
      if (IM.World.lateOk(PACK)) {
        gate = new T.Group();
        gate.add(Pl.model("fpTor"));
        gate.position.set(GATE[0], 0, GATE[1]);
        gate.rotation.y = -Math.PI / 2;
        X.scene.add(gate);
        buildStage();
      } else if (!tried && main && clock > 12) {
        tried = true;
        IM.World.late(PACK, function (ok) {
          if (!ok) tried = false;
        });
      }
      return;
    }
    var cine = IM.Cinema && IM.Cinema.active();
    var up = main && above(P.x, P.y, P.z);
    var mode = Pl.mode();
    gate.visible = main && P.y > -9 && Math.hypot(P.x - GATE[0], P.z - GATE[1]) < 260;
    st.g.visible = main && P.y > -9 && !(IM.Fight && IM.Fight.active()) && (up || Fp.film || P.y < 60 || cine);
    if (gate.visible && Math.random() < dt * 6 && Math.hypot(P.x - GATE[0], P.z - GATE[1]) < 70) {
      var a = Math.random() * 6.28;
      var cc = COL[Math.floor(Math.random() * 6)].c;
      Pl.puff({ x: GATE[0] + Math.cos(a) * 4, y: 0.6, z: GATE[1] + Math.sin(a) * 4, vy: 5, s: 0.8, s2: 0.1, life: 1.3, c: [((cc >> 16) & 255) / 255, ((cc >> 8) & 255) / 255, (cc & 255) / 255], kind: 1, add: true });
    }
    if (Fp.film) return; // der Film bewegt die Bühne selbst
    if (up && !cine && !here && !(mode && mode.id === "warp")) {
      if (!base) begin();
      enter();
    } else if (here && (!up || cine) && !(mode && mode.id === "party" && me.st === "out")) exit();
    if (!st.g.visible) return;
    var far = !here && Math.hypot(P.x - D[0], P.z - D[2]) > 240;
    if (!base) {
      base = now();
      seed = 12345;
    }
    if (far && clock % 0.5 > 0.1) return;
    var s = current();
    if (here) {
      agree();
      tell();
      s = current();
      play(s, dt);
      var cur = IM.Audio.playing();
      if (!cur || !/^party/.test(cur)) {
        IM.Audio.music(null);
        IM.Audio.music("party" + (s.rid % 3), 2);
      }
      IM.Audio.partyVol(0.8);
      drawHud(s);
    }
    draw(s, clock, dt);
  }
  function near(P) {
    if (!gate || IM.Progress.inTutorial()) return null;
    if (here) {
      if (me.st === "play" || P.y < D[1] + 1.5) return null;
      var q = Math.hypot(P.x - D[0], P.z - D[2] + FAR[1] - 0.5);
      return q < 3.4 ? { id: "fpdown", action: "Runter", object: "⬇️ Zum Marktplatz", hold: 0, x: D[0], y: D[1] + 7, z: D[2] - FAR[1], d: q, run: Fp.leave } : null;
    }
    var d = Math.hypot(P.x - GATE[0], P.z - GATE[1]);
    if (d > 5.4 || P.y > 5) return null;
    var n = others().length;
    return { id: "farben", action: "Mitspielen", object: "🎨 Farben-Party" + (n ? " · " + n + " dabei" : ""), hold: 0, x: GATE[0], y: 6.6, z: GATE[1], d: d, run: function () {
      var r = Fp.go();
      if (!r[0]) U.toast(r[1], "info");
    } };
  }

  Fp.admin = function (what) {
    var d = data();
    if (what === "farben") return Fp.go();
    if (what === "farbenneu") {
      if (!here) return [false, "Geh zuerst zur Farben-Party"];
      if (others().length) return [false, "Es spielen gerade andere mit"];
      begin();
      return [true, "🎨 Neue Runde"];
    }
    if (what === "farbensieg") {
      if (!here || me.st !== "play") return [false, "Du spielst gerade nicht mit"];
      if (others().length) return [false, "Es spielen gerade andere mit"];
      base = now() - (END + 0.05);
      seed = (seed + 1) % 1e9;
      plan = null;
      me.rid = 0;
      return [true, "🏆 Gewonnen!"];
    }
    if (what === "farbenreset") {
      E.data().Farben = Fp.clean(null);
      void d;
      G.save();
      return [true, "🎨 Farben-Party zurückgesetzt"];
    }
    return [false, "Unbekannt"];
  };
  /** Film: Bühne zur Zeit t einer festen Runde zeigen (null = wieder normal) */
  Fp.show = function (t, clock, dt) {
    if (!st) return null;
    if (t === null) {
      if (!Fp.film) return null;
      seed = Fp.film.seed;
      base = Fp.film.base;
      Fp.film = null;
      plan = null;
      st.bots.forEach(function (o) {
        o.g.visible = false;
        o.lab.hideFight = true;
      });
      return null;
    }
    if (!Fp.film) {
      mkBots();
      Fp.film = { seed: seed, base: base };
      seed = 205; // im vierten Durchgang fallen hier drei auf einmal
      plan = null;
    }
    var s = state(base + t);
    draw(s, clock, dt);
    st.g.visible = true;
    return { s: s, plan: plan, D: D, H: H, S: S, N: N, start: START[3], col: COL[plan.want[s.w]] };
  };
  Fp._ = function () {
    return { me: me, base: base, seed: seed, heard: heard, others: others, D: D, H: H, S: S, N: N, START: START, RUN: RUN, END: END, CY: CY, plan: getPlan, draw: draw, begin: begin, set: function (b, s) { base = b; seed = s; plan = null; } };
  };

  Pl.place({
    id: "farben",
    icon: "🎨",
    name: "Farben-Party",
    text: "Renn auf die richtige Farbe, bevor der Boden verschwindet",
    x: GATE[0],
    z: GATE[1],
    ly: 10.5,
    tx: -8,
    tz: 0,
    build: build,
    tick: tick,
    prompt: near,
  });
  U.ACTIONS.fpAgain = Fp.again;
  U.ACTIONS.fpLeave = Fp.leave;
})(typeof window !== "undefined" ? window : globalThis);
