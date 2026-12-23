/*
  silvester.js - Neujahrs-Feuerwerk (31. Dezember abends bis 1. Januar)
  =====================================================================
  Abends steigen ab und zu Raketen auf. Um Mitternacht zählen alle zusammen
  herunter, dann kommt das große Feuerwerk mit der Jahreszahl am Himmel. Am
  1. Januar gibt es einmal ein Neujahrs-Geschenk. Alles geht nach der Uhr des
  Geräts, darum sehen es alle im selben Moment. Alle Funken sind ein einziges
  Punkte-Objekt (ein Zeichenaufruf), das nur da ist, wenn es gebraucht wird.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Extra) return;
  var E = IM.Extra;
  var U = IM.UI;
  var G = IM.Game;
  var Si = {};
  IM.Silvester = Si;
  var HOUR = 3600;
  var EVE = -6 * HOUR; // ab 18 Uhr
  var END = 2 * HOUR; // Raketen bis 2 Uhr
  var DAY = 24 * HOUR; // Geschenk den ganzen 1. Januar
  var SHOW = 75; // Sekunden großes Feuerwerk
  var DARK = 0.8; // Tageszeit während der Feier
  var COLS = [0xffd24a, 0xff4fa8, 0x4fd8ff, 0x7aff7a, 0xb06bff, 0xff7a3a, 0xff5a5a, 0xf4f8ff];
  var X = null;
  var T = null;
  var demo = 0; // Admin: Zeitpunkt der Probe-Mitternacht
  var pts = null;
  var P = null; // Daten der Funken
  var N = 0;
  var head = 0;
  var alive = 0;
  var rockets = [];
  var nextT = 0;
  var lastS = null;
  var skyK = 0;
  var upK = 0;
  var feier = false;
  var year = 0; // so lange, bis die Jahreszahl kommt
  var tmp = null;
  var told = false;
  var wait = 0;

  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v);
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  /** Mitternacht, um die es gerade geht (Millisekunden) oder 0 */
  function zero() {
    if (demo) return demo;
    var d = new Date();
    var y = d.getFullYear();
    if (d.getMonth() === 11 && d.getDate() === 31) return new Date(y + 1, 0, 1).getTime();
    if (d.getMonth() === 0 && d.getDate() === 1) return new Date(y, 0, 1).getTime();
    return 0;
  }
  function yearOf(z) {
    var d = new Date(z);
    return d.getMonth() > 5 ? d.getFullYear() + 1 : d.getFullYear();
  }
  var secAt = 0;
  var zeroVal = 0;
  /** Sekunden seit Mitternacht (vorher negativ), null = kein Silvester */
  function clockS() {
    var n = Date.now();
    if (n - secAt > 1000 || n < secAt || demo) {
      secAt = n;
      zeroVal = zero();
    }
    if (!zeroVal) return null;
    var s = (n - zeroVal) / 1000;
    return s < EVE || s >= DAY ? null : s;
  }
  Si.clean = function (r) {
    r = r && typeof r === "object" ? r : {};
    var y = typeof r.Year === "number" && isFinite(r.Year) ? Math.floor(r.Year) : 0;
    return { Year: Math.max(0, Math.min(9999, y)) };
  };
  function data() {
    var d = E.data();
    if (!d.Silvester) d.Silvester = Si.clean(null);
    return d.Silvester;
  }
  /** um Mitternacht herum ist es überall Nacht (sky3d.js fragt nach) */
  Si.phase = function (p) {
    if (skyK <= 0) return p;
    var k = skyK * skyK * (3 - 2 * skyK);
    return (p + ((DARK - p + 1) % 1) * k) % 1;
  };
  Si.chip = function () {
    var s = clockS();
    if (s === null || s >= 0 || s < -HOUR) return "";
    var r = Math.ceil(-s);
    return '<span class="chip" style="background:#5a3ad8">🎆 ' + yearOf(zeroVal) + " in " + Math.floor(r / 60) + ":" + ("0" + (r % 60)).slice(-2) + "</span>";
  };

  // ------------------------------------------------------------------
  // Funken
  // ------------------------------------------------------------------
  function build() {
    X = IM.World.internals();
    T = X.THREE;
    N = X.Q > 1 ? 3200 : X.Q === 1 ? 2200 : 1400;
    P = { p: new Float32Array(N * 3), c: new Float32Array(N * 3), v: new Float32Array(N * 3), b: new Float32Array(N * 3), to: new Float32Array(N * 3), t: new Float32Array(N), life: new Float32Array(N), g: new Float32Array(N), drag: new Float32Array(N), hold: new Float32Array(N) };
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(P.p, 3));
    geo.setAttribute("color", new T.BufferAttribute(P.c, 3));
    var cv = root.document.createElement("canvas");
    cv.width = cv.height = 32;
    var q = cv.getContext("2d");
    var gr = q.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.3, "rgba(255,255,255,.75)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    q.fillStyle = gr;
    q.fillRect(0, 0, 32, 32);
    pts = new T.Points(geo, new T.PointsMaterial({ size: X.Q > 0 ? 3.2 : 3.8, map: new T.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false;
    pts.visible = false;
    pts.userData.keep = true;
    X.scene.add(pts);
    tmp = new T.Color();
  }
  function spark(x, y, z, vx, vy, vz, col, life, g, drag) {
    var i = head;
    head = (head + 1) % N;
    var j = i * 3;
    if (P.life[i] <= 0) alive++;
    P.p[j] = x;
    P.p[j + 1] = y;
    P.p[j + 2] = z;
    P.v[j] = vx;
    P.v[j + 1] = vy;
    P.v[j + 2] = vz;
    tmp.set(col);
    P.b[j] = tmp.r * 1.7;
    P.b[j + 1] = tmp.g * 1.7;
    P.b[j + 2] = tmp.b * 1.7;
    P.t[i] = 0;
    P.life[i] = life;
    P.g[i] = g;
    P.drag[i] = drag;
    P.hold[i] = 0;
    return i;
  }
  function count(n) {
    return Math.round(n * (X.Q > 1 ? 1 : X.Q === 1 ? 0.7 : 0.45));
  }
  function burst(x, y, z, kind, col) {
    var i, n, a, r, u, s;
    var c2 = COLS[Math.floor(Math.random() * COLS.length)];
    if (kind === "ring" || kind === "herz") {
      // eine Form, die zum Spieler schaut
      n = count(80);
      var ax = X.cam.yaw + rand(-0.3, 0.3);
      for (i = 0; i < n; i++) {
        a = (i / n) * Math.PI * 2;
        var fx = Math.cos(a);
        var fy = Math.sin(a);
        if (kind === "herz") {
          fx = Math.pow(Math.sin(a), 3);
          fy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
        }
        spark(x, y, z, fx * Math.cos(ax) * 38, fy * 38, -fx * Math.sin(ax) * 38, col, rand(1.9, 2.4), 5, 1.6);
      }
      if (kind === "ring") for (i = 0; i < count(40); i++) spark(x, y, z, rand(-12, 12), rand(-12, 12), rand(-12, 12), c2, rand(1.2, 1.8), 5, 1.6);
      return;
    }
    var gold = kind === "weide";
    n = count(gold ? 130 : 150);
    for (i = 0; i < n; i++) {
      u = rand(-1, 1);
      a = rand(0, Math.PI * 2);
      r = Math.sqrt(1 - u * u);
      s = gold ? rand(22, 32) : i % 3 ? rand(41, 46) : rand(18, 26);
      spark(x, y, z, r * Math.cos(a) * s, u * s, r * Math.sin(a) * s, gold ? 0xffb63a : i % 3 ? col : c2, gold ? rand(2.8, 4) : rand(1.6, 2.4), gold ? 8 : 6, gold ? 1.1 : 1.6);
    }
  }
  /** Rakete: steigt auf und platzt */
  function rocket(front) {
    if (!pts) build();
    if (rockets.length > 7) return;
    var pl = X.player.p;
    var a = front || Math.random() < 0.65 ? X.cam.yaw + Math.PI + rand(-0.75, 0.75) : rand(0, Math.PI * 2);
    var d = rand(62, 105);
    var ks = ["kugel", "kugel", "kugel", "ring", "weide", "weide", "herz"];
    rockets.push({ x: pl.x + Math.sin(a) * d, z: pl.z + Math.cos(a) * d, y: Math.max(0, pl.y), to: Math.max(0, pl.y) + rand(36, 60), t: 0, d: rand(0.9, 1.3), e: 0, k: ks[Math.floor(Math.random() * ks.length)], c: COLS[Math.floor(Math.random() * COLS.length)] });
    if (Math.random() < 0.5) sfx("whoosh", 0.12);
  }
  /** Jahreszahl aus Funken */
  function digits(text) {
    if (!pts) build();
    var cv = root.document.createElement("canvas");
    cv.width = 120;
    cv.height = 40;
    var q = cv.getContext("2d");
    q.font = "bold 40px Arial, sans-serif";
    q.textAlign = "center";
    q.textBaseline = "middle";
    q.fillStyle = "#fff";
    q.fillText(text, 60, 22);
    var px = q.getImageData(0, 0, 120, 40).data;
    var list = [];
    var step = X.Q > 0 ? 2 : 3;
    for (var y = 0; y < 40; y += step) for (var x = 0; x < 120; x += step) if (px[(y * 120 + x) * 4 + 3] > 130) list.push([(x - 60) * 0.95, (20 - y) * 0.95]);
    var yaw = X.cam.yaw;
    var pl = X.player.p;
    var cx = pl.x - Math.sin(yaw) * 88;
    var cz = pl.z - Math.cos(yaw) * 88;
    var cy = Math.max(0, pl.y) + 52;
    list.forEach(function (o) {
      var i = spark(cx, cy, cz, rand(-3, 3), rand(-1, 3), rand(-3, 3), o[1] > 0 ? 0xffd24a : 0xff9a3a, rand(5.2, 6.4), 5, 0.6);
      var j = i * 3;
      P.hold[i] = 4.2;
      P.to[j] = cx + o[0] * Math.cos(yaw);
      P.to[j + 1] = cy + o[1];
      P.to[j + 2] = cz - o[0] * Math.sin(yaw);
    });
  }
  function run(dt) {
    var i, j, k, f;
    for (i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.t += dt;
      k = Math.min(1, r.t / r.d);
      f = r.y + (r.to - r.y) * (1 - (1 - k) * (1 - k));
      r.e -= dt;
      if (r.e <= 0) {
        r.e = 0.03;
        spark(r.x + rand(-0.3, 0.3), f, r.z + rand(-0.3, 0.3), rand(-1, 1), -4, rand(-1, 1), 0xffc46a, 0.6, 2, 1);
      }
      if (k >= 1) {
        rockets.splice(i, 1);
        burst(r.x, r.to, r.z, r.k, r.c);
        sfx("boom", rand(0.1, 0.24));
      }
    }
    if (!alive) {
      if (pts.visible) pts.visible = false;
      return;
    }
    pts.visible = true;
    alive = 0;
    for (i = 0; i < N; i++) {
      if (P.life[i] <= 0) continue;
      j = i * 3;
      P.t[i] += dt;
      k = P.t[i] / P.life[i];
      if (k >= 1) {
        P.life[i] = 0;
        P.c[j] = P.c[j + 1] = P.c[j + 2] = 0;
        continue;
      }
      alive++;
      if (P.t[i] < P.hold[i]) {
        f = Math.min(1, dt * 6);
        P.p[j] += (P.to[j] - P.p[j]) * f;
        P.p[j + 1] += (P.to[j + 1] - P.p[j + 1]) * f;
        P.p[j + 2] += (P.to[j + 2] - P.p[j + 2]) * f;
      } else {
        f = Math.max(0, 1 - P.drag[i] * dt);
        P.v[j] *= f;
        P.v[j + 1] = P.v[j + 1] * f - P.g[i] * dt;
        P.v[j + 2] *= f;
        P.p[j] += P.v[j] * dt;
        P.p[j + 1] += P.v[j + 1] * dt;
        P.p[j + 2] += P.v[j + 2] * dt;
      }
      // zum Schluss glitzern und verblassen
      f = k < 0.55 ? 1 : (1 - k) / 0.45;
      if (k > 0.6 || P.hold[i]) f *= 0.55 + Math.random() * 0.75;
      P.c[j] = P.b[j] * f;
      P.c[j + 1] = P.b[j + 1] * f;
      P.c[j + 2] = P.b[j + 2] * f;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.geometry.attributes.color.needsUpdate = true;
  }

  // ------------------------------------------------------------------
  // Ablauf
  // ------------------------------------------------------------------
  function slam(t, ms) {
    if (IM.Cinema && IM.Cinema.slam && !(IM.Cinema.active && IM.Cinema.active())) IM.Cinema.slam(t, "big", ms);
  }
  function gift(z) {
    var y = yearOf(z);
    if (data().Year >= y || IM.Progress.inTutorial()) return;
    data().Year = y;
    var got = E.give({ sec: 3600, gems: 5, spin: 3, shards: 30, item: 1 });
    G.save();
    sfx("fanfare", 0.8);
    U.popup('<div class="popup wz-win" style="--rc:#5a3ad8"><h2>🎆 Frohes neues Jahr ' + y + '!</h2><div class="wz-box">🎁</div><p>Danke, dass du dabei bist! Hier ist dein <b>Neujahrs-Geschenk</b>:</p><p class="wz-got">' + got + '</p><div class="btns">' + U.h.btn("btn-green btn-big", "Danke!", "popupClose") + "</div></div>");
    U.confetti(150);
  }
  Si.tick = function (dt) {
    var s = clockS();
    var fight = IM.Fight && IM.Fight.active();
    var away = fight || (IM.Zones && IM.Zones.cur) || (IM.Race && IM.Race.active());
    // zur Feier wird es Nacht (nicht im Kampf oder in den Gebieten)
    var dark = s !== null && s > (demo ? -14 : -150) && s < (demo ? SHOW - 20 : 600);
    // kurz vor Mitternacht schaut die Kamera in den Himmel (beim Laufen wieder normal)
    var see = s !== null && s > -4 && s < 26 && !away && !(IM.Play.mode && IM.Play.mode());
    if (see !== feier) {
      feier = see;
      root.document.body.classList.toggle("feier", see);
    }
    if (see || upK > 0) {
      if (!X) build();
      var v = X.player.v;
      if (Math.abs(v.x) + Math.abs(v.z) > 2) see = false;
      upK = Math.max(0, Math.min(1, upK + (see ? dt * 0.5 : -dt * 0.8)));
      X.cam.up = away ? 0 : upK * upK * (3 - 2 * upK);
    }
    if (year > 0) {
      year -= dt;
      if (year <= 0 && !away) {
        digits(String(yearOf(zeroVal || Date.now())));
        sfx("bigwhoosh", 0.4);
      }
    }
    skyK = Math.max(0, Math.min(1, skyK + (dark ? dt : -dt) / (demo ? 5 : 25)));
    if (pts && (alive || rockets.length)) {
      if (away) {
        rockets = [];
        pts.visible = false;
      } else run(Math.min(dt, 0.1));
    }
    if (s === null) {
      lastS = null;
      return;
    }
    if (demo && s > SHOW) {
      demo = 0;
      secAt = 0;
      lastS = null;
      return;
    }
    if (lastS !== null && !fight) {
      var c = Math.ceil(-s);
      if (s < 0 && c <= 10 && c !== Math.ceil(-lastS)) {
        slam(String(c), 750);
        sfx("count", 0.7);
      }
      if (lastS < 0 && s >= 0 && s < 5) {
        slam("FROHES NEUES JAHR!", 3200);
        sfx("gong", 0.9);
        sfx("crowd", 0.9);
        U.confetti(150);
        if (!away) {
          year = 3.3;
          for (var i = 0; i < 4; i++) rocket(true);
        }
        nextT = 6.5; // erst die Jahreszahl allein
        wait = 0;
      }
    }
    lastS = s;
    if (!told && !demo && s < -600 && U.calm()) {
      told = true;
      U.news("🎆 Heute um Mitternacht: großes Feuerwerk für alle!", "gold", null, true);
    }
    if (s >= 0 && !demo) {
      // das Geschenk kommt erst nach dem Feuerwerk oder kurz nach dem Start
      wait += dt;
      if (wait > (s < SHOW ? SHOW : 12) && U.calm() && !away) {
        wait = 0;
        gift(zeroVal);
      }
    }
    if (away || s > END) return;
    nextT -= dt;
    if (nextT <= 0) {
      var big = s >= 0 && s < SHOW;
      nextT = big ? rand(0.35, 0.95) : s >= SHOW && s < 1200 ? rand(3, 7) : rand(8, 16);
      if (big || (IM.Sky && IM.Sky.isNight() && (s < -15 || s >= SHOW))) rocket(big && Math.random() < 0.6);
    }
  };

  Si.admin = function (what) {
    if (what === "silvester") {
      if (IM.Zones && IM.Zones.cur) return [false, "Nur in der normalen Welt"];
      demo = Date.now() + 13500;
      secAt = 0;
      lastS = null;
      U.closePanel();
      return [true, "🎆 Gleich geht es los!"];
    }
    if (what === "silvesterrakete") {
      for (var i = 0; i < 5; i++) rocket(true);
      U.closePanel();
      return [true, "🚀 Raketen gestartet"];
    }
    if (what === "silvestergeschenk") {
      data().Year = 0;
      gift(zero() || Date.now());
      return [true, "🎁 Neujahrs-Geschenk"];
    }
    return [false, "Unbekannt"];
  };
  Si._ = function () {
    return { s: clockS(), alive: alive, rockets: rockets.length, skyK: skyK, demo: demo, N: N };
  };
})(typeof window !== "undefined" ? window : globalThis);
