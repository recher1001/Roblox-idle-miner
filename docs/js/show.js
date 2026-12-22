/*
  show.js - Fieber-Modus, Feuerwerk und neue Zwischenfilme
  =========================================================
  Fieber: Alles, was man selbst macht, heizt ein. Ist die Flamme voll, gibt
  es 15 Sekunden lang doppeltes Geld.
  Filme: Rundflug über den Freizeitpark, die erste Nacht.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var E = IM.Extra;
  var doc = root.document;
  var Sh = {};
  IM.Show = Sh;

  // ------------------------------------------------------------------
  // Fieber
  // ------------------------------------------------------------------
  var DUR = 15;
  var HEAT = { flip: 0.05, boing: 0.05, coin: 0.025, fish: 0.4, ghost: 0.25, nugget: 0.3, chicken: 1, obby: 1, cannon: 0.3, ride: 0.3 };
  var heat = 0;
  var fever = 0; // Sekunden übrig
  var idle = 0;
  var edge = null;
  Sh.heat = function (n) {
    if (fever > 0 || !G.data || IM.Progress.inTutorial()) return;
    heat = Math.min(1, heat + n);
    idle = 0;
    if (heat >= 1) start();
  };
  function start() {
    heat = 0;
    fever = DUR;
    E.count("fever");
    E.xp(4);
    if (IM.UI && IM.UI.banner) IM.UI.banner("🔥 FIEBER!", "15 Sekunden doppeltes Geld");
    IM.Audio.sfx("riser", 0.4);
    IM.Audio.sfx("fanfare", 0.5);
    if (!edge) {
      edge = doc.createElement("div");
      edge.className = "fever-edge";
      doc.body.appendChild(edge);
    }
    edge.classList.add("on");
  }
  Sh.fever = function () {
    start();
    return [true, "🔥 Fieber läuft!"];
  };
  /** Geld-Faktor */
  Sh.mult = function () {
    return fever > 0 ? 2 : 1;
  };
  Sh.chip = function () {
    if (fever > 0) return '<span class="chip chip-fever on">🔥 FIEBER x2 · ' + Math.ceil(fever) + "s</span>";
    if (heat >= 0.3) return '<span class="chip chip-fever" style="--h:' + Math.round(heat * 20) * 5 + '%">🔥 Fieber ' + Math.round(heat * 20) * 5 + " %</span>";
    return "";
  };
  var cnt = E.count;
  E.count = function (k, n) {
    cnt(k, n);
    if (HEAT[k]) Sh.heat(HEAT[k] * (k === "coin" ? n || 1 : 1));
  };
  var WORK = { Work: 0.03, Purchase: 0.02, Sale: 0.02, Ability: 0.05, ChestOpen: 0.3, QuestClaim: 0.12 };
  G.on(function (kind, a) {
    if (kind === "effect" && WORK[a]) Sh.heat(WORK[a]);
  });

  // ------------------------------------------------------------------
  // Feuerwerk
  // ------------------------------------------------------------------
  Sh.fireworks = function (n) {
    var V = IM.Vfx;
    if (!V || !IM.World.ok || !V.init()) return;
    for (var i = 0; i < n; i++)
      V.later(0.2 + i * 0.32, function () {
        var X = IM.World.internals();
        var p = X.player.p;
        if (IM.Fight.active()) return;
        var a = X.cam.yaw + Math.PI + (Math.random() - 0.5) * 1.1;
        var d = 26 + Math.random() * 14;
        V.firework(p.x + Math.sin(a) * d, Math.max(0, p.y) + 15 + Math.random() * 9, p.z + Math.cos(a) * d);
      });
  };
  var lastFw = 0;
  G.on(function (kind, a, p) {
    if (kind !== "effect") return;
    if (a !== "LevelUp") return;
    // mehrere Level auf einmal: nur ein Feuerwerk
    var now = Date.now();
    if (now - lastFw < 3000) return;
    lastFw = now;
    if (p && p.Level % 5 === 0) Sh.fireworks(7);
    else Sh.fireworks(3);
  });

  // ------------------------------------------------------------------
  // Filme
  // ------------------------------------------------------------------
  function e(k) {
    return k * k * (3 - 2 * k);
  }
  function mix(a, b, k) {
    return a + (b - a) * k;
  }
  function pan(a, b, la, lb, f0, f1) {
    return function (k, t, o, p, l) {
      var u = e(k);
      p.set(mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u));
      l.set(mix(la[0], lb[0], u), mix(la[1], lb[1], u), mix(la[2], lb[2], u));
      o.fov = mix(f0, f1 === undefined ? f0 : f1, u);
    };
  }
  var A = function () {
    return IM.Audio;
  };
  /** Rundflug über den Freizeitpark */
  Sh.park = function (after) {
    var S = IM.Scenery;
    var Cn = IM.Cinema;
    var ob = S.SPOTS.obby;
    var po = S.SPOTS.pond;
    var lo = S.LOOP;
    var st = IM.Ride._state();
    return Cn.play({
      music: "film",
      me: false,
      level: 2,
      day: 0.3,
      cls: "film",
      tapSkip: false,
      endFlash: "rgba(255,255,255,.6)",
      onEnd: function () {
        st.train.run = false;
        st.train.s = st.sStart;
        if (after) after();
      },
      shots: [
        {
          dur: 3.4,
          flash: "#000",
          flashMs: 700,
          cam: pan([34, 34, 262], [16, 84, 240], [14, 14, 180], [0, 10, 50], 62, 70),
          cap: { t: "Willkommen im Mega-Park!", s: "Rund um deine Mine gibt es jetzt ganz viel zu erleben." },
          enter: function () {
            A().sfx("bigwhoosh");
          },
        },
        {
          dur: 4.2,
          tr: "wipe",
          cam: function (k, t, o, p, l) {
            var f = IM.Ride._frame(st.train.s);
            p.set(lo.x - 20 + k * 8, 15 + k * 5, lo.z - 36);
            l.set(f.p.x * 0.6 + lo.x * 0.4, f.p.y * 0.7 + 5, f.p.z);
            o.fov = 64;
          },
          cap: { t: "🎢 Achterbahn", s: "Mit Looping über die ganze Karte. Lehne dich zur Seite und sammle Münzen!" },
          enter: function () {
            st.train.run = true;
            st.train.lap = (st.sLoop[0] - 62 - st.sStart + st.L) % st.L;
            A().sfx("crowd", 0.6);
          },
        },
        {
          dur: 3.4,
          tr: "wipe",
          cam: function (k, t, o, p, l) {
            var a = 0.4 + k * 1.7;
            var y = mix(6, 66, e(k));
            p.set(ob[0] + Math.sin(a) * 36, y, ob[1] + Math.cos(a) * 36);
            l.set(ob[0], y - 4, ob[1]);
            o.fov = 66;
          },
          cap: { t: "🧗 Kletterturm", s: "Schaffst du es bis zum Gipfel? Danach gleitest du mit dem Schirm hinunter!" },
          enter: function () {
            A().sfx("whoosh");
          },
        },
        {
          dur: 3.2,
          tr: "wipe",
          cam: pan([po[0] - 26, 14, po[1] - 26], [po[0] - 12, 6, po[1] - 24], [po[0], 1, po[1]], [po[0], 1.5, po[1] - 2], 58, 50),
          cap: { t: "🎣 Angelsee", s: "20 Fische – manche beißen nur nachts, bei Regen oder bei Gewitter." },
          enter: function () {
            A().sfx("splash");
          },
        },
        {
          dur: 3.2,
          tr: "wipe",
          cam: pan([S.SPOTS.cannon[0] + 13, 5, S.SPOTS.cannon[1] + 12], [S.SPOTS.cannon[0] + 8, 3.5, S.SPOTS.cannon[1] + 10], [S.SPOTS.cannon[0], 4, S.SPOTS.cannon[1]], [S.SPOTS.cannon[0], 5, S.SPOTS.cannon[1] - 4], 60, 52),
          cap: { t: "💣 Kanone & Trampoline", s: "Doppelsprung = Salto. Sprung gedrückt halten = gleiten." },
          enter: function (c) {
            var h = c.hero(S.SPOTS.cannon[0] + 5.5, 0.05, S.SPOTS.cannon[1] + 3, 0.6);
            h.mode = "victory";
            A().sfx("boom", 0.6);
          },
        },
        {
          dur: 3.4,
          tr: "iris",
          cam: pan([-9, 5, 95], [-6, 4, 100], [-1, 4.4, 111], [-1, 4, 111], 62, 50),
          cap: { t: "🎒 Alles findest du unter „Extras“", s: "Glücksrad, Minenpass, Erfolge, Reittiere – und Pfeile zu jedem Ort." },
          enter: function (c) {
            var h = c.hero(-1, 0.05, 110, 3.55);
            h.mode = "victory";
            A().sfx("fanfare");
            for (var i = 0; i < 5; i++)
              c.at(0.2 + i * 0.4, function () {
                IM.Vfx.firework(-14 + Math.random() * 34, 15 + Math.random() * 9, 134);
              });
          },
        },
      ],
    });
  };
  /** Ankunft auf den Himmelsinseln */
  Sh.isles = function (after) {
    var C = IM.Isles.C;
    var N = IM.Isles._();
    var big = N.nodes[N.nodes.length - 1];
    function v(x, y, z) {
      return [C[0] + x, C[1] + y, C[2] + z];
    }
    return IM.Cinema.play({
      music: "title",
      me: false,
      level: 1,
      day: 0.27,
      cls: "film",
      tapSkip: true,
      endFlash: "rgba(255,255,255,.7)",
      onEnd: after || null,
      shots: [
        {
          dur: 3.8,
          flash: "#fff",
          flashMs: 600,
          cam: pan(v(-78, -22, 74), v(-58, 24, 82), v(0, -4, 0), v(0, 6, -10), 58, 62),
          cap: { t: "Die Himmelsinseln", s: "Hoch über deiner Mine wachsen Kristalle." },
          enter: function () {
            A().sfx("bigwhoosh");
          },
        },
        {
          dur: 3.6,
          tr: "wipe",
          cam: pan(v(27, 9, -30), v(21, 7, -62), v(10, 8, -49), v(6, 26, -92), 60, 64),
          cap: { t: "Spring von Stein zu Stein", s: "Ganz oben wartet der Riesenkristall. Die goldene Schleuder wirft dich hinauf!" },
          enter: function () {
            A().sfx("whoosh");
          },
        },
        {
          dur: 3.6,
          tr: "wipe",
          cam: pan([big.x + 13, big.y + 5, big.z + 11], [big.x + 9, big.y + 3, big.z + 10], [big.x, big.y + 4, big.z], [big.x, big.y + 3.6, big.z], 56, 48),
          cap: { t: "💠 Kristalle geben Splitter", s: "Damit kaufst du Hüte, Flügel und Brillen im Kleiderschrank." },
          enter: function (c) {
            var h = c.hero(big.x + 4.4, big.y + 0.03, big.z + 2.6, -1.05);
            h.mode = "victory";
            A().sfx("sparkle");
            for (var i = 0; i < 4; i++)
              c.at(0.3 + i * 0.6, function () {
                IM.Vfx.sparks(big.x, big.y + 5, big.z, 24, [0xffffff, 0xffd23a, 0x8af0ff], { speed: 9, up: 9, life: 1.1 });
              });
          },
        },
      ],
    });
  };
  /** Die erste Nacht: Zeitraffer vom Abend in die Nacht */
  Sh.night = function (after) {
    var Cn = IM.Cinema;
    var t0 = 0;
    var film = {
      music: "title",
      level: 0,
      cls: "film",
      tapSkip: false,
      endFlash: "rgba(10,14,40,.8)",
      onEnd: after || null,
      shots: [
        {
          dur: 5,
          flash: "#000",
          flashMs: 800,
          cam: pan([34, 7, 128], [22, 20, 150], [0, 9, 60], [-6, 16, 40], 60, 66),
          cap: { t: "Die Nacht bricht an …", s: "" },
          enter: function () {
            film.day = 0.52;
            t0 = 0.52;
          },
          upd: function (c, t, k) {
            film.day = t0 + e(k) * 0.2;
          },
        },
        {
          dur: 3.6,
          flash: "#000",
          flashMs: 500,
          cam: pan([-30, 9, 112], [-16, 7, 106], [10, 5, 82], [14, 6, 82], 58, 54),
          cap: { t: "👻 Jetzt kommen die Geister!", s: "Fünf Stück spuken über die Wiesen. Lauf hinein und fang sie." },
          enter: function (c) {
            film.day = 0.74;
            A().sfx("ghost");
            var g = IM.Play.model("ghost");
            g.position.set(2, 2, 92);
            c.add(g);
            c.gh = g;
          },
          upd: function (c, t) {
            c.gh.position.set(2 + Math.sin(t * 1.1) * 5, 2 + Math.sin(t * 2.4) * 0.6, 92 + Math.cos(t * 0.8) * 3);
            c.gh.rotation.y = -0.9 + Math.sin(t) * 0.5;
          },
        },
        {
          dur: 3.4,
          flash: "#000",
          flashMs: 500,
          cam: pan([150, 5, 196], [156, 9, 200], [172, 4, 226], [172, 16, 240], 60, 66),
          cap: { t: "🎣 Und nachts beißen andere Fische", s: "Vielleicht sogar das Mondwal-Baby?" },
          enter: function () {
            film.day = 0.8;
          },
        },
      ],
    };
    return Cn.play(film);
  };
  if (IM.Sky) {
    var hold0 = IM.Sky.hold; // Kleiderschrank
    IM.Sky.hold = function () {
      var c = IM.Cinema && IM.Cinema._cur && IM.Cinema._cur();
      return c && c.film.day !== undefined ? c.film.day : hold0 ? hold0() : null;
    };
  }
  Sh.film = function (id) {
    if (!IM.World.ok || IM.Fight.active() || IM.Cinema.active() || IM.Play.mode()) return [false, "Gerade nicht möglich"];
    IM.UI.closePanel();
    if (id === "park") Sh.park();
    else if (id === "isles") Sh.isles();
    else Sh.night();
    return [true, "🎬 Film läuft"];
  };

  // ------------------------------------------------------------------
  // jede Runde
  // ------------------------------------------------------------------
  var calm = 0;
  var noFilms = /[?&]skipintro/.test(root.location.search); // Tests
  var musT = 0;
  function quiet() {
    var U = IM.UI;
    return IM.World.ok && !IM.World.mineView && !U.panel && !U.popupIsOpen() && !IM.Fight.active() && !IM.Cinema.active() && !IM.Play.mode() && !(IM.Raid && IM.Raid.busy && IM.Raid.busy()) && !doc.getElementById("accGate");
  }
  Sh.tick = function (dt) {
    if (!G.data) return;
    if (fever > 0) {
      fever -= dt;
      if (fever <= 0 && edge) edge.classList.remove("on");
    } else if (heat > 0) {
      idle += dt;
      if (idle > 2.5) heat = Math.max(0, heat - dt * 0.05);
    }
    musT -= dt;
    if (musT < 0) {
      musT = 1;
      var au = IM.Audio;
      if (au.worldMusic && !IM.Cinema.active() && !IM.Fight.active()) au.worldMusic(IM.Sky && IM.Sky.isNight() ? "night" : "day");
    }
    // Filme nur, wenn gerade nichts los ist
    var X = IM.World.internals();
    calm = !noFilms && quiet() && X.player.onGround && X.player.speed < 0.1 && !IM.Progress.inTutorial() ? calm + dt : 0;
    if (calm < 4 || G.data.PlayerLevel < 2 || !IM.Cinema.want(false)) return;
    if (!IM.Play.seen("park")) {
      IM.Play.note("park");
      calm = 0;
      Sh.park();
    } else if (IM.Sky && IM.Sky.isNight() && !IM.Play.seen("night")) {
      IM.Play.note("night");
      calm = -20;
      Sh.night();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
