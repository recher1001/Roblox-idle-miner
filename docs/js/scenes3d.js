/*
  scenes3d.js - kleine Filme mitten im Spiel
  ==========================================
  Truhe öffnen, Willkommen zurück, erster Manager, bestohlen, Beute nach Hause
  bringen, Jackpot am Glücksrad. Alle sind kurz und mit einem Tippen weg.
  Einstellung "Szenen" (alle / nur wichtige / aus) gilt auch hier.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Cn = IM.Cinema;
  var HP = Math.PI;

  function mix(k, a, b) {
    return a + (b - a) * k;
  }
  function figure(K, c, m, x, y, z, face) {
    var br = K.F.brainrotDef(m.Brainrot);
    var g = br
      ? K.Mdl.brainrot(br.Id, { mutation: m.Mutation || null })
      : K.Mdl.human(K.Mdl.lookFor(m.Look || K.Mdl.hash(String(m.Id || "") + "|" + String(m.Name || "")), m.Rarity, { name: m.Name }), { mutation: m.Mutation || null });
    var a = c.actor(g, x, y, z, face);
    a.brain = !!br;
    return a;
  }
  // Goldhaufen für den Karren
  function cart(K, c) {
    var m = new K.Mdl.Merger();
    m.add("rbox", 0, 1.15, 0, 3.4, 1.7, 2.5, 0x8a5a34);
    m.add("rbox", 0, 2.0, 0, 3.8, 0.35, 2.9, 0x4a4a58, 0, 0, 0, "metal");
    [[-1.1, 1.3], [1.1, 1.3], [-1.1, -1.3], [1.1, -1.3]].forEach(function (w) {
      m.add("cyl", w[0], 0.45, w[1], 0.9, 0.3, 0.9, 0x2a2a34, HP / 2, 0, 0, "metal");
    });
    for (var i = 0; i < 18; i++) m.add("cyl", Math.sin(i * 2.4) * 1.2, 2.2 + (i % 4) * 0.24, Math.cos(i * 1.7) * 0.8, 1.1, 0.22, 1.1, 0xffc22a, i, i * 2, 0, "metal");
    return c.add(m.build());
  }

  // ------------------------------------------------------------------
  // Schatztruhe: fällt, wackelt, geht auf
  // ------------------------------------------------------------------
  Cn.chest = function (kind, color, amount, extra, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    var Y = K.STAGE_Y;
    var col = K.parseCol(color);
    var OPEN = 1.35;
    return K.small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.35)",
        shots: [
          {
            dur: 3.5,
            flash: "#fff",
            cam: function (k, t, o, p, l) {
              if (t < OPEN) {
                var a = t / OPEN;
                p.set(mix(a, 6, 2), Y + mix(a, 2, 3), mix(a, 13, 8.5));
                l.set(0, Y + 2, 0);
                o.fov = mix(a, 56, 46);
              } else {
                var b = K.EASE.out((t - OPEN) / (3.5 - OPEN));
                p.set(mix(b, -2, -4.5), Y + mix(b, 3, 5.4), mix(b, 9, 15));
                l.set(0, Y + mix(b, 2.6, 5), 0);
                o.fov = mix(b, 66, 54);
                o.roll = 0.08 * (1 - b);
              }
            },
            enter: function (c) {
              c.stage(color, 0x3a1a6a);
              c.ch = K.Mdl.chest(col, kind);
              c.ch.scale.setScalar(1.15);
              c.add(c.ch);
              K.sfx("bigwhoosh");
              c.at(0.32, function () {
                Vx.shock(0, 0, 8, col, 0.5, Y + 0.1);
                Vx.sparks(0, Y + 0.6, 0, 26, [0xffffff, col], { speed: 11, up: 5, life: 0.6 });
                Vx.shake(0.6);
                K.sfx("heavy");
              });
              [0.65, 0.92, 1.14].forEach(function (t, i) {
                c.at(t, function () {
                  c.kick = 1;
                  Vx.flare(0, Y + 2.4, 1.6, 6 + i * 4, { color: col, life: 0.22 });
                  Vx.shake(0.2 + i * 0.12);
                  K.sfx("block", 0.8);
                });
              });
              c.at(OPEN, function () {
                c.open = 0.0001;
                Cn.flash("#fff6d0", 380);
                Cn.slow(0.35, 0.45);
                Vx.column(0, Y + 1.5, 0, 1.6, 26, { color: col, core: 0xffffff, life: 2.1, op: 0.55 });
                Vx.flare(0, Y + 3, -1.5, 26, { color: col, life: 2.1, hold: true, spin: 0.7 });
                Vx.shake(0.9);
                K.sfx("shatter", 0.6);
                K.sfx("fanfare");
                Cn.slam('<small>' + K.esc(extra || "") + "</small>+" + K.esc(amount), "gold loot", 1900);
                for (var i = 0; i < 30; i++) {
                  var g = K.coin(0.34 + (i % 4) * 0.09);
                  c.add(g);
                  c.cs.push({ g: g, a: i * 2.4, v: 11 + (i % 7) * 1.7, r: 1.6 + (i % 5) * 1.1, d: i * 0.03 });
                }
              });
              c.at(OPEN + 0.25, function () {
                K.sfx("coins");
              });
              c.at(OPEN + 0.8, function () {
                K.sfx("coins", 0.7);
              });
              c.cs = [];
            },
            upd: function (c, t, k, dt) {
              c.kick = Math.max(0, (c.kick || 0) - dt * 4.5);
              var d = Math.min(1, t / 0.32);
              c.ch.position.set(0, Y + 0.05 + (1 - d * d) * 14 + (c.kick || 0) * 0.5, 0);
              c.ch.rotation.set(0, 0.25, c.open ? 0 : Math.sin(t * 46) * 0.09 * c.kick);
              var sq = t < 0.32 ? 0 : Math.max(0, 1 - (t - 0.32) * 5);
              c.ch.scale.set(1.15 * (1 + sq * 0.2), 1.15 * (1 - sq * 0.3), 1.15 * (1 + sq * 0.2));
              var lid = c.ch.userData.lid;
              if (c.open) c.open += dt;
              if (lid) lid.rotation.x = c.open ? -Math.min(1.9, c.open * 9) : -c.kick * 0.22;
              c.cs.forEach(function (q, i) {
                var s = c.open - q.d;
                q.g.visible = s > 0;
                if (s <= 0) return;
                var y = 2 + q.v * s - 15 * s * s;
                var land = y < 0.25;
                if (land && !q.r0) q.r0 = s;
                var rr = q.r * Math.min(2.1, q.r0 || s) * 1.5;
                q.g.position.set(Math.cos(q.a) * rr, Y + Math.max(0.12 + (i % 3) * 0.05, y), Math.sin(q.a) * rr + 0.6);
                if (!land) q.g.rotation.set(s * 7 + i, s * 9, 0);
                else q.g.rotation.set(HP / 2, 0, i);
              });
            },
          },
        ],
      },
      kind === "Diamond",
      after
    );
  };

  // ------------------------------------------------------------------
  // Willkommen zurück: deine Leute bringen dir das Gold
  // ------------------------------------------------------------------
  Cn.back = function (amount, time, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    return K.small(
      {
        cls: "small",
        me: false,
        shots: [
          {
            dur: 4.4,
            tr: "iris",
            level: 1,
            cam: function (k, t, o, p, l) {
              var e = K.EASE.io(k);
              p.set(mix(e, -40, -24), mix(e, 3.4, 4.8), mix(e, 58.6, 60));
              l.set(mix(e, -26, -24.5), mix(e, 3.6, 5), 49);
              o.fov = mix(e, 54, 74);
            },
            cap: { t: "Willkommen zurück!", s: "Deine Mine hat <b>" + K.esc(time) + "</b> ohne dich gearbeitet." },
            enter: function (c) {
              c.h = c.hero(-19, 0.05, 51, -1.0);
              c.h.mode = "gWave";
              c.h.speed = 0.6;
              K.Mdl.mood(c.h.g, "happy", "grin");
              c.cart = cart(K, c);
              c.men = [0, 1, 2].map(function (i) {
                var a = c.human(K.Mdl.hash("back" + i), i ? "Common" : "Rare", { miner: !!i }, 0, 0.05, 0, HP / 2);
                a.mode = "run";
                K.Mdl.mood(a.g, "happy", "grin");
                return a;
              });
              c.pet1 = c.pet("Hamster", 0, 2.9, 0, HP / 2, 0.9);
              c.pet1.joy = true;
              K.sfx("crowd", 0.6);
              for (var i = 0; i < 5; i++)
                c.at(0.2 + i * 0.32, function () {
                  K.sfx("block", 0.2);
                });
              c.at(1.95, function () {
                c.stop = true;
                Vx.sparks(-26.5, 3, 49, 30, 0xffffff, { pool: "coin", speed: 7, up: 20, life: 1.6, size: 1.1, gravity: 30, spread: 2 });
                Vx.sparks(-26.5, 3, 49, 34, [0xffd34a, 0xffffff], { speed: 9, up: 13, life: 1 });
                Vx.flare(-26.5, 4, 49.5, 18, { color: 0xffd23a, life: 0.5 });
                Vx.shake(0.35);
                Cn.slam("+" + K.esc(amount), "gold loot", 2300);
                K.sfx("coins");
                K.sfx("fanfare", 0.7);
                c.h.mode = "cheer";
                c.h.speed = 1;
                c.men.forEach(function (a, j) {
                  a.mode = j === 1 ? "cheer" : "victory";
                  a.g.rotation.y = 0.2;
                });
              });
            },
            upd: function (c, t) {
              if (!c.stop && c.h.t > 1) c.h.t %= 1;
              var x = mix(K.EASE.out(K.clamp(t / 1.95, 0, 1)), -52, -26.5);
              c.cart.position.set(x, 0.05 + (c.stop ? 0 : Math.abs(Math.sin(t * 14)) * 0.12), 49);
              c.pet1.g.position.set(x, 3.1, 49);
              if (!c.stop) {
                c.men[0].g.position.set(x - 3.6, 0.05, 49);
                c.men[1].g.position.set(x - 1.4, 0.05, 45.6);
                c.men[2].g.position.set(x - 5, 0.05, 52);
              }
            },
          },
        ],
      },
      false,
      after
    );
  };

  // ------------------------------------------------------------------
  // Der erste Manager: Handschlag und los
  // ------------------------------------------------------------------
  Cn.hire = function (m, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    return K.small(
      {
        cls: "small",
        me: false,
        shots: [
          {
            dur: 3.6,
            tr: "iris",
            level: 1,
            cam: function (k, t, o, p, l) {
              var e = K.EASE.io(k);
              p.set(mix(e, -31, -25), mix(e, 3, 4.6), mix(e, 61, 63));
              l.set(-26, 4.2, 50);
              o.fov = mix(e, 52, 46);
            },
            cap: { t: "Dein erster Manager!", s: "<b>" + K.esc(m.Name) + "</b> arbeitet ab jetzt ganz von allein." },
            enter: function (c) {
              c.h = c.hero(-28.6, 0.05, 50, 1.1);
              c.m = figure(K, c, m, -16, 0.05, 50, -HP / 2);
              c.m.mode = "run";
              K.Mdl.mood(c.h.g, "happy", "grin");
              K.sfx("whoosh");
              c.say(c.m, "Hallo Boss! Ich fange sofort an.", 1.2, 2.1, false);
              c.at(1.05, function () {
                c.there = true;
                c.m.mode = "gWave";
                c.m.g.rotation.y = -0.75;
              });
              c.at(2.05, function () {
                c.m.mode = "victory";
                c.h.mode = "cheer";
                c.h.g.rotation.y = 0.3;
                c.m.g.rotation.y = -0.3;
                Vx.sparks(-26, 6.4, 50.4, 44, [0xffd34a, 0x7aff7a, 0xffffff], { speed: 10, up: 11, life: 1.1 });
                Vx.flare(-26, 5, 48.5, 18, { color: 0xffd23a, life: 0.5 });
                Vx.shake(0.35);
                K.sfx("fanfare", 0.8);
                Vx.firework(-34, 17, 34);
                Vx.firework(-18, 19, 34);
              });
            },
            upd: function (c, t) {
              if (!c.there) c.m.g.position.x = mix(K.clamp(t / 1.05, 0, 1), -14, -23.4);
              else if (c.m.mode === "gWave") c.m.t %= 1;
            },
          },
        ],
      },
      false,
      after
    );
  };

  function thief(K, c, x, z, face) {
    var L = K.Mdl.lookFor(99, "Common", {});
    L.shirt = 0x1a1a24;
    L.pants = 0x14141c;
    L.shoes = 0x0a0a10;
    L.outfit = "hoodie";
    L.sleeves = "long";
    L.hat = "beanie";
    L.hatColor = 0x14141c;
    L.beard = 0;
    L.face.glasses = "sun";
    L.face.mouth = "smirk";
    return c.actor(K.Mdl.human(L), x, 0.05, z, face);
  }

  // ------------------------------------------------------------------
  // Bestohlen: der Dieb rennt mit deinem Manager davon
  // ------------------------------------------------------------------
  Cn.robbed = function (from, m, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    return K.small(
      {
        cls: "small",
        me: false,
        shots: [
          {
            dur: 3.3,
            flash: "#a0101a",
            level: 2,
            cam: function (k, t, o, p, l) {
              var x = this.x || -30;
              p.set(x + mix(k, 10, 15), mix(k, 2.6, 4), 62);
              l.set(x + mix(k, 0, -4), 4.4, 50);
              o.fov = 52;
              o.roll = -0.05;
            },
            cap: { t: "🚨 " + K.esc(from) + " klaut dir einen Manager!", s: "Hol dir <b>" + K.esc(m.Name) + "</b> zurück!" },
            enter: function (c, s) {
              s.x = -30;
              Vx.dark(0.45, 0.2);
              c.th = thief(K, c, -30, 50, HP / 2);
              c.th.mode = "carry";
              c.th.speed = 1.3;
              c.v = figure(K, c, m, -30, 6.7, 50, 0);
              c.v.mode = "float";
              if (!c.v.brain) K.Mdl.mood(c.v.g, "big", "open", "sad");
              c.h = c.hero(-43, 0.05, 50, HP / 2);
              c.h.mode = "run";
              c.h.speed = 1.2;
              K.Mdl.mood(c.h.g, "big", "open", "angry");
              c.say(c.v, "Hilfe, Boss!", 0.4, 1.4, false);
              c.say(c.h, "Das bekommst du zurück!", 1.9, 1.4, false);
              K.sfx("dark", 0.7);
              K.sfx("riser", 0.6);
              c.at(1.7, function () {
                c.h.mode = "guard";
                K.sfx("sad", 0.8);
              });
            },
            upd: function (c, t, k, dt) {
              var P = c.th.g.position;
              P.x += dt * (t < 1.7 ? 10 : 17);
              c.v.g.position.set(P.x + (c.v.brain ? 0 : 2.6), 6.7 + Math.abs(Math.sin(t * 12)) * 0.25, 50);
              c.v.g.rotation.set(0, 0, c.v.brain ? 0 : HP / 2 - 0.1);
              if (t < 1.7) c.h.g.position.x += dt * 9;
              if (Math.floor(t * 7) !== c.dust) {
                c.dust = Math.floor(t * 7);
                Vx.sparks(P.x - 1, 0.3, 50, 6, [0xd8c8a0, 0xffffff], { speed: 4, up: 3, life: 0.5 });
              }
              this.x = t < 1.7 ? P.x : this.x + (c.h.g.position.x + 3 - this.x) * Math.min(1, dt * 5);
            },
            exit: function () {
              Vx.dark(0, 0.2);
            },
          },
        ],
      },
      true,
      after
    );
  };

  // ------------------------------------------------------------------
  // Beute: du trägst den gestohlenen Manager nach Hause
  // ------------------------------------------------------------------
  Cn.heist = function (m, back, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    var rd = K.F.rarityDef(m.Rarity);
    var colS = rd ? rd.Color : "#ffd24a";
    var LAND = 1.85;
    return K.small(
      {
        cls: "small",
        me: false,
        shots: [
          {
            dur: 4,
            tr: "wipe",
            level: 2,
            cam: function (k, t, o, p, l) {
              if (t < LAND) {
                var x = this.x || -50;
                p.set(x + 13, mix(t / LAND, 2.2, 3.4), 58);
                l.set(x + 1, 4.6, 50);
                o.fov = 58;
                o.roll = 0.05;
              } else {
                var e = K.EASE.out((t - LAND) / (4 - LAND));
                p.set(mix(e, -24, -28), mix(e, 2.4, 4.6), mix(e, 58, 64));
                l.set(-25, 4.6, 50);
                o.fov = mix(e, 62, 48);
              }
            },
            cap: { t: back ? "🏠 Wieder zu Hause!" : "🥷 Beute gesichert!", s: "<b>" + K.esc(m.Name) + "</b> gehört jetzt dir." },
            enter: function (c, s) {
              s.x = -52;
              c.h = c.hero(-52, 0.05, 50, HP / 2);
              c.h.mode = "carry";
              c.h.speed = 1.35;
              K.Mdl.mood(c.h.g, null, "grin");
              c.v = figure(K, c, m, -52, 6.7, 50, 0);
              c.v.mode = "float";
              K.sfx("bigwhoosh");
              K.sfx("riser", 0.6);
              c.at(LAND - 0.45, function () {
                c.toss = 0.0001;
                c.h.play("upper", 0.5);
                c.h.mode = "idle";
                K.sfx("whoosh");
                Cn.slow(0.45, 0.6);
              });
              c.at(LAND + 0.3, function () {
                var col = K.parseCol(colS);
                c.v.mode = c.v.brain ? c.v.mode : "victory";
                c.h.mode = "cheer";
                c.h.g.rotation.y = 0.3;
                K.Mdl.mood(c.h.g, "happy", "open");
                if (!c.v.brain) K.Mdl.mood(c.v.g, "happy", "grin");
                Vx.shock(-22, 50, 10, col, 0.6);
                Vx.column(-22, 0, 48.6, 1.8, 24, { color: col, core: col, life: 1.6, op: 0.45 });
                Vx.sparks(-22, 4, 50.6, 50, [col, 0xffffff, 0xffd34a], { speed: 12, up: 13, life: 1.2 });
                Vx.shake(0.8);
                Cn.slam('<span style="color:' + K.esc(colS) + '">' + K.esc(rd ? rd.Name : "") + "</span>", "loot", 1500);
                K.sfx("mega", 0.7);
                K.sfx("fanfare");
                for (var i = 0; i < 3; i++) Vx.firework(-36 + i * 11, 16 + i * 2, 32);
              });
            },
            upd: function (c, t, k, dt) {
              var P = c.h.g.position;
              if (!c.toss) {
                P.x = mix(K.clamp(t / (LAND - 0.45), 0, 1), -52, -28);
                c.v.g.position.set(P.x + (c.v.brain ? 0 : 2.6), 6.7 + Math.abs(Math.sin(t * 12)) * 0.25, 50);
                c.v.g.rotation.set(0, 0, c.v.brain ? 0 : HP / 2 - 0.1);
                c.x0 = c.v.g.position.x;
              } else {
                c.toss += dt;
                var q = K.clamp(c.toss / 0.72, 0, 1);
                c.v.g.position.set(mix(q, c.x0, -22), mix(q, 6.7, 0.05) + Math.sin(q * HP) * 5, 50);
                c.v.g.rotation.set(0, mix(q, 0, -0.25), (c.v.brain ? 0 : HP / 2 - 0.1) * (1 - q) - Math.sin(q * HP) * 0.6);
              }
              this.x = P.x;
            },
          },
        ],
      },
      true,
      after
    );
  };

  // ------------------------------------------------------------------
  // Jackpot am Glücksrad
  // ------------------------------------------------------------------
  Cn.jackpot = function (text, after) {
    var K = Cn.kit();
    if (!K) return false;
    var Vx = K.Vx;
    var Y = K.STAGE_Y;
    return K.small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.35)",
        shots: [
          {
            dur: 3.8,
            flash: "#ffd23a",
            cam: function (k, t, o, p, l) {
              var a = -0.6 + K.EASE.out(k) * 0.75;
              var r = mix(K.EASE.out(k), 9, 16);
              p.set(Math.sin(a) * r, Y + mix(k, 2, 5), Math.cos(a) * r);
              l.set(0, Y + mix(k, 5, 6.6), 0);
              o.fov = mix(K.EASE.out(k), 66, 54);
            },
            enter: function (c) {
              c.stage(0xffb81a, 0x8a2aff);
              c.h = c.hero(0, Y + 0.05, 0, 0);
              c.h.mode = "cheer";
              K.Mdl.mood(c.h.g, "happy", "open");
              ["Hamster", "Unicorn"].forEach(function (id, i) {
                c.pet(id, i ? 5 : -5, Y + 0.05, 0.6, i ? -0.3 : 0.3, 1).joy = true;
              });
              // Krone
              var m = new K.Mdl.Merger();
              m.add("cyl", 0, 0, 0, 2.2, 0.55, 2.2, 0xffc22a, 0, 0, 0, "metal");
              for (var i = 0; i < 6; i++) {
                var a = (i / 6) * HP * 2;
                m.add("cone", Math.sin(a) * 0.86, 0.75, Math.cos(a) * 0.86, 0.6, 1.1, 0.6, 0xffc22a, 0, 0, 0, "metal");
                m.add("ball", Math.sin(a) * 0.86, 1.35, Math.cos(a) * 0.86, 0.3, 0.3, 0.3, i % 2 ? 0xff3a5a : 0x3ad0ff, 0, 0, 0, "glow");
              }
              c.crown = c.add(m.build());
              Vx.flare(0, Y + 6, -3, 34, { color: 0xffd23a, life: 3.7, hold: true, spin: 0.5 });
              K.sfx("riser", 0.5);
              c.at(0.75, function () {
                Cn.slam('JACKPOT!<small class="lo">' + K.esc(text) + "</small>", "gold loot", 2700);
                Vx.shock(0, 0, 12, 0xffd23a, 0.6, Y + 0.1);
                Vx.shake(0.8);
                K.sfx("mega");
                K.sfx("fanfare");
                K.sfx("crowd");
              });
              for (var j = 0; j < 9; j++)
                c.at(0.3 + j * 0.34, function () {
                  Vx.sparks((Math.random() - 0.5) * 14, Y + 13, (Math.random() - 0.5) * 5 - 1, 14, 0xffffff, { pool: "coin", speed: 4, up: 2, life: 1.8, size: 1.1, gravity: 16, spread: 6 });
                  Vx.sparks((Math.random() - 0.5) * 14, Y + 9, -2, 12, [0xffd34a, 0xff5ab0, 0x4fd8ff], { speed: 9, up: 6, life: 1 });
                  if (Math.random() < 0.6) K.sfx("coins", 0.4);
                });
            },
            upd: function (c, t) {
              var d = K.clamp(t / 0.75, 0, 1);
              c.crown.position.set(0, Y + mix(d * d, 18, 8.1) + (d < 1 ? 0 : Math.sin(t * 4) * 0.25), 0);
              c.crown.rotation.y = t * 2.2;
            },
          },
        ],
      },
      true,
      after
    );
  };
})(typeof window !== "undefined" ? window : globalThis);
