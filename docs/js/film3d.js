/*
  film3d.js - die Video-Anleitung (der große Film beim ersten Start)
  ==================================================================
  Opa Bruno gräbt mit dir bis zum Erdkern und zeigt dir alles. Bei jedem Schritt
  sieht man, WO man drücken muss: echte Knöpfe leuchten, ein Finger (iPad)
  oder Mauszeiger tippt darauf, und in der 3D-Welt passiert es sofort.
  Motor, Kapitel, Übergänge und Sprechblasen stehen in cinema.js.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Cn = IM.Cinema;
  var HP = Math.PI;
  var BRUNO = { pitch: 0.72, rate: 1.1 }; // Stimme von Opa Bruno

  Cn.introShots = function () {
    var K = Cn.kit();
    var X = K.X, THREE = K.T, W = K.W, U = K.U, F = K.F, Mdl = K.Mdl, S = K.S, Vx = K.Vx, A = K.A;
    var BAR = K.BAR, EASE = K.EASE, STAGE_Y = K.STAGE_Y, lerp = K.lerp, clamp = K.clamp, sfx = K.sfx, esc = K.esc;
    var touch = !!U.touch;
    var D = IM.Graben;
    var G3 = IM.Graben3D;
    var ax = S.ARENA.x;
    var az = S.ARENA.z;
    var name = IM.Net && IM.Net.myName ? IM.Net.myName() : "Minenboss";
    var shots = [];
    var ORE = [0xffc21a, 0x4fd8ff, 0xb06bff, 0x7aff9a];

    function cam(a, b, la, lb, f0, f1, ease) {
      return function (k, t, o, p, l) {
        var e = EASE[ease || "io"](k);
        p.set(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e));
        l.set(lerp(la[0], lb[0], e), lerp(la[1], lb[1], e), lerp(la[2], lb[2], e));
        o.fov = lerp(f0, f1, e);
      };
    }
    // ---- Figuren ----
    function bruno(c, x, y, z, face) {
      var L = IM.Story.brunoLook();
      return c.actor(Mdl.human(L), x, y, z, face);
    }
    function hammy(c, x, y, z, face, s) {
      return c.pet("Hamster", x, y, z, face, s || 1.05);
    }
    function gemMesh(c, col, s) {
      var m = Vx.lump(col, { kind: col === 0xffd23a || col === ORE[0] ? "gold" : "gem" });
      m.scale.setScalar(s);
      c.add(m);
      return m;
    }

    // ==================================================================
    // START
    // ==================================================================
    shots.push({
      ch: "Start",
      dur: BAR * 3,
      level: 1,
      flash: "#000",
      flashMs: 900,
      cam: function (k, t, o, p, l) {
        // tief über den See, über die Baumwipfel hoch und auf die Mine zu
        var e = lerp(k, EASE.out(k), 0.6);
        var up = EASE.io(clamp(k / 0.42, 0, 1));
        var x = lerp(-34, 31.7, EASE.io(k)) + Math.sin(k * 3.14) * 26;
        var z = lerp(455, 71, e);
        var y = lerp(4.5, 44, up);
        y = lerp(y, 26, EASE.io(clamp((k - 0.45) / 0.55, 0, 1)));
        p.set(x, Math.max(y, IM.Scenery.height(x, z) + 9), z);
        l.set(lerp(-20, 10, e), lerp(26, 6, e), lerp(120, 0, e));
        o.fov = lerp(74, 52, e);
        o.roll = Math.sin(k * 6.283) * 0.07;
      },
      enter: function (c) {
        sfx("bigwhoosh");
        c.at(BAR, function () {
          Cn.slam('<span class="lg">MISSION</span><span class="lg b">ERDKERN</span>', "logo", BAR * 1700);
          sfx("mega");
          Vx.shake(0.7);
          A.level(3);
        });
        for (var i = 0; i < 5; i++)
          c.at(BAR * 1.1 + i * 0.3, function () {
            Vx.firework(14 + (Math.random() - 0.5) * 70, 24 + Math.random() * 16, -16 + (Math.random() - 0.5) * 30);
          });
      },
    });

    // Opa Bruno schenkt dir die Mine und wirft dir die Spitzhacke zu
    shots.push({
      dur: BAR * 3.6,
      tr: "iris",
      level: 1,
      cam: function (k, t, o, p, l) {
        var T1 = BAR * 1.75;
        if (t < T1) {
          var a = EASE.io(t / T1);
          p.set(lerp(13, 14.6, a) - 30, lerp(4.6, 4.9, a), lerp(62, 57.5, a));
          l.set(lerp(15.5, 17.6, a) - 30, 4.5, 49);
          o.fov = lerp(54, 44, a);
        } else if (t < T1 + 1.05) {
          // der Wurf in Zeitlupe
          var b = (t - T1) / 1.05;
          p.set(lerp(14.5, 12.5, b) - 30, 3.2, lerp(61, 59.5, b));
          l.set(lerp(14.5, 11.5, b) - 30, lerp(5.6, 5.2, b), 49.4);
          o.fov = 52;
          o.roll = lerp(-0.07, 0.05, b);
        } else {
          var d = EASE.out((t - T1 - 1.05) / (BAR * 3.6 - T1 - 1.05));
          p.set(lerp(12.6, 11.4, d) - 30, lerp(2.6, 3, d), lerp(56.4, 59.4, d));
          l.set(-20.6, lerp(4.6, 5.2, d), 50);
          o.fov = lerp(44, 56, d);
        }
      },
      enter: function (c) {
        var b = bruno(c, -12, 0.05, 49, 0.1);
        b.mode = "talk";
        var h = c.hero(-21, 0.05, 50, 1.3);
        h.mode = "idle";
        Mdl.mood(h.g, "big", "open");
        var ha = hammy(c, -24.4, 0.05, 51.5, 0.9);
        c.say(b, "Hallo " + name + "! Ich bin Opa Bruno.", 0.25, 1.75, BRUNO);
        c.say(b, "Hilf mir! Wir graben bis zum Erdkern!", 2.0, 1.4, BRUNO);
        var T1 = BAR * 1.75;
        var pk = Vx.pickaxe(1);
        var pg = new THREE.Group();
        pg.add(pk);
        pg.scale.setScalar(0.62);
        pg.visible = false;
        c.add(pg);
        c.pg = pg;
        c.at(T1 - 0.18, function () {
          b.g.rotation.y = -HP / 2 + 0.25;
          b.play("punchR", 0.5);
          sfx("whoosh");
        });
        c.at(T1 + 0.06, function () {
          pg.visible = true;
          Cn.slow(0.35, 0.8);
          b.mode = "gWave";
        });
        c.at(T1 + 1.05, function () {
          pg.visible = false;
          Cn.hold(h.g, Vx.pickaxe(1), 0.6);
          h.g.rotation.y = 0.45;
          h.play("upper", 0.5);
          h.mode = "victory";
          Mdl.mood(h.g, "happy", "grin");
          ha.joy = true;
          Vx.flare(-20.5, 7.6, 50.4, 16, { color: 0xffd23a, life: 0.5 });
          Vx.sparks(-20.5, 7.6, 50.4, 34, [0xffd34a, 0xffffff, 0x4fd8ff], { speed: 10, up: 8, life: 1 });
          Vx.shock(-21, 50, 9, 0xffd24a, 0.6);
          Vx.shake(0.4);
          Cn.caption({ t: "Deine erste Spitzhacke!", mid: true });
          sfx("fanfare");
          A.level(2);
        });
      },
      upd: function (c, t) {
        var k = clamp((t - BAR * 1.75) / 1.05, 0, 1);
        c.pg.position.set(lerp(-13, -20.4, k), 5.2 + Math.sin(k * HP) * 3.2, lerp(49, 50.2, k));
        c.pg.rotation.set(0, 0, k * 15);
      },
    });

    // Laufen, springen, umschauen
    shots.push({
      ch: "Laufen",
      dur: BAR * 3.2,
      tr: "wipe",
      letter: false,
      cam: function (k, t, o, p, l) {
        var x = this.xx === undefined ? -52 : this.xx;
        p.set(x + 14.5, 4.4 + Math.sin(k * HP) * 1.4, 53 + lerp(9, -4, EASE.io(k)));
        l.set(x - 1, 4.4, 53);
        o.fov = 58;
      },
      cap: { no: 1, t: "Laufen und springen", s: touch ? "Links der <b>Joystick</b>, rechts der <b>Sprung-Knopf</b>. Wische, um dich umzuschauen." : "Lauf mit den <b>Tasten</b> und zieh mit der <b>Maus</b>, um dich umzuschauen.", mid: true },
      say: "Lauf herum und spring. Doppelt springen macht einen Salto!",
      sayO: BRUNO,
      enter: function (c, s) {
        var h = c.hero(-52, 0.05, 53, HP / 2);
        Cn.hold(h.g, Vx.pickaxe(1), 0.5);
        h.mode = "run";
        h.speed = 1.25;
        Mdl.mood(h.g, null, "grin");
        c.h = h;
        c.pet1 = hammy(c, -55, 0.05, 55, HP / 2);
        c.pet1.sp = 1.1;
        c.v = 0;
        s.xx = -52;
        var JUMPS = [BAR * 1.35, BAR * 2.2];
        if (touch) {
          var joy = c.hud("#joy", false);
          var knob = doc_("joyKnob");
          c.hud("#jumpBtn", false);
          c.at(0.1, function () {
            var f = c.finger();
            if (!joy) return;
            f.tg = joy;
            f.off = function (tt) {
              if (tt > JUMPS[0] - 0.55) return null;
              var a = -1.57 + Math.sin(tt * 3.4) * 0.6;
              var r = Math.min(1, tt * 2.5) * joy.offsetWidth * 0.27;
              if (knob) knob.style.transform = "translate(" + (Math.cos(a) * r).toFixed(1) + "px," + (Math.sin(a) * r).toFixed(1) + "px)";
              return { x: Math.cos(a) * r, y: Math.sin(a) * r };
            };
          });
          c.at(JUMPS[0] - 0.6, function () {
            c.finger().off = null;
          });
          c.tap("#jumpBtn", JUMPS[0], null);
          c.tap("#jumpBtn", JUMPS[1], null);
          c.tap("#jumpBtn", JUMPS[1] + 0.3, null);
        } else {
          var press = c.keys([["", "W", ""], ["A", "S", "D"], ["Leertaste"]]);
          for (var i = 0; i < 6; i++)
            (function (i) {
              c.at(0.15 + i * 0.95, function () {
                press("W", true);
                press("A", i % 2 === 0);
                press("D", i % 2 === 1);
              });
            })(i);
          [JUMPS[0], JUMPS[1], JUMPS[1] + 0.3].forEach(function (t) {
            c.at(t, function () {
              press("Leertaste", true);
              sfx("tick");
            });
            c.at(t + 0.16, function () {
              press("Leertaste", false);
            });
          });
        }
        JUMPS.forEach(function (t, i) {
          c.at(t, function () {
            c.v = 17;
            c.air = 0.001;
            sfx("whoosh");
            Vx.sparks(c.h.g.position.x, 0.4, 53, 12, [0xe8dcc0, 0xffffff], { speed: 6, up: 4, life: 0.5 });
          });
          if (i)
            c.at(t + 0.3, function () {
              c.v = 17;
              h.play("flip", 0.62);
              sfx("bigwhoosh", 0.6);
              Cn.slow(0.55, 0.6);
              Vx.shock(c.h.g.position.x, 53, 5, 0x9ae8ff, 0.4, c.h.g.position.y);
            });
        });
      },
      upd: function (c, t, k, dt) {
        var P = c.h.g.position;
        P.x += dt * 11.5;
        P.z = 53 + Math.sin(t * 3.4) * 1.5;
        c.h.g.rotation.y = HP / 2 - Math.cos(t * 3.4) * 0.3;
        if (c.air) {
          c.v -= 44 * dt;
          P.y += c.v * dt;
          c.h.mode = "jump";
          if (P.y <= 0.05) {
            P.y = 0.05;
            c.air = 0;
            c.h.mode = "run";
            Vx.sparks(P.x, 0.3, P.z, 14, [0xe8dcc0, 0xffffff], { speed: 7, up: 4, life: 0.5 });
            sfx("punch", 0.4);
          }
        }
        c.pet1.g.position.set(P.x - 3.4, 0.05, P.z + 2.4);
        this.xx = P.x;
      },
      exit: function () {
        var kn = doc_("joyKnob");
        if (kn) kn.style.transform = "";
      },
    });

    // ==================================================================
    // GRABEN
    // ==================================================================
    /** Höhle aus echten Blöcken: Boden, Rückwand, linke Wand. ore(i, r) -> Inhalt der Rückwand */
    function cave(c, l, ore, w) {
      w = w || 3;
      var cells = [];
      var id = {};
      for (var i = -w; i <= w; i++) {
        for (var k = -1; k < 4; k++) cells.push({ x: i * 4, y: STAGE_Y - 2, z: k * 4, l: l });
        for (var r = 0; r < 4; r++) {
          id[i + "," + r] = cells.length;
          cells.push({ x: i * 4, y: STAGE_Y + 2 + r * 4, z: -4, l: l, t: ore(i, r) });
          // dahinter noch eine Reihe, damit Löcher tief aussehen
          cells.push({ x: i * 4, y: STAGE_Y + 2 + r * 4, z: -8, l: l, t: (i * 7 + r * 3 + 21) % 4 === 0 ? 1 : undefined });
        }
      }
      for (var k2 = 0; k2 < 4; k2++) for (var r2 = 0; r2 < 4; r2++) cells.push({ x: -w * 4 - 4, y: STAGE_Y + 2 + r2 * 4, z: k2 * 4, l: l, t: (k2 + r2 * 2) % 3 === 0 ? 0 : undefined, f: [2] });
      var dome = c.stage(D.LAYERS[l].ores[2].Color, D.LAYERS[l].dark);
      dome.children[1].visible = dome.children[2].visible = false;
      var set = G3.set(cells);
      c.add(set.g);
      c.set = set;
      c.id = id;
      return set;
    }
    /** Hackschlag: trifft bei jeder Zeit in hits (Ende der Schwungbewegung) */
    function digPose(h, hits, t) {
      var u = 0.6;
      for (var i = 0; i < hits.length; i++) {
        var d = t - hits[i];
        if (d < -0.24) break;
        u = d < 0 ? -0.35 * Math.pow(-d / 0.24, 0.6) : Math.min(0.62, (d / 0.3) * 0.62);
      }
      h.mode = "dig";
      h.speed = 0;
      h.t = (HP / 2 + u * HP * 2) / 1.6;
    }
    function chips(x, y, z, l, col, big) {
      Vx.debris(x, y, z, big ? 16 : 6, { color: D.LAYERS[l].rock[0], speed: big ? 11 : 7, up: 12, size: big ? 0.7 : 0.4, floor: STAGE_Y + 0.2, life: 1.2 });
      Vx.sparks(x, y, z, big ? 34 : 14, [col, 0xffffff], { speed: big ? 13 : 9, up: 8, life: 0.7 });
      Vx.shake(big ? 0.45 : 0.2);
      sfx(big ? "boom" : "heavy", big ? 0.5 : 0.6);
    }

    shots.push({
      ch: "Graben",
      dur: BAR * 3.6,
      tr: "iris",
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        p.set(lerp(9.5, 6.5, e), STAGE_Y + lerp(7.4, 5.4, e), lerp(13, 9.6, e));
        l.set(lerp(-1, -0.4, e), STAGE_Y + 3.4, -2.5);
        o.fov = lerp(60, 54, e);
      },
      cap: { no: 2, t: "Grab dich nach unten!", s: touch ? "Halte den Knopf <b>⛏️</b> gedrückt – oder tippe auf einen Block." : "Halte die <b>Maus</b> auf einem Block gedrückt – oder die Taste <b>F</b>." },
      say: "Grab dich mit der Spitzhacke nach unten! Überall stecken Erze.",
      sayO: BRUNO,
      enter: function (c) {
        cave(c, 0, function (i, r) {
          return [[1, 0, undefined, 2], [0, 2, 0, undefined], [2, undefined, 1, 0]][(i + 9) % 3][r];
        });
        var h = c.hero(0, STAGE_Y + 0.03, 1.2, HP - 0.12);
        Cn.hold(h.g, G3.pickModel(0), 1);
        Mdl.mood(h.g, null, "grin");
        c.h = h;
        var pet = hammy(c, -5.2, STAGE_Y + 0.03, 2.6, 2.2);
        pet.joy = true;
        // vier Blöcke: links, Mitte unten, Mitte oben, rechts
        var goal = [[0, 0], [0, 1], [1, 0], [1, 1]];
        c.hits = [];
        c.fly = [];
        var bag = c.el("cn-cash", "🎒 <b>0 / 20</b>").querySelector("b");
        var have = 0;
        if (touch) {
          var btn = c.hud("#digBtn");
          c.at(0.15, function () {
            c.finger().tg = btn || { x: root.innerWidth * 0.82, y: root.innerHeight * 0.82 };
            c.finger().d.classList.add("dn");
          });
        }
        goal.forEach(function (q, n) {
          var t0 = 0.75 + n * BAR * 0.78;
          var cell = c.id[q[0] + "," + q[1]];
          var x = q[0] * 4, y = STAGE_Y + 2 + q[1] * 4;
          var ty = c.set.cells[cell].t;
          var col = ty === undefined ? D.LAYERS[0].rock[0] : D.LAYERS[0].ores[ty].Color;
          if (!touch)
            c.at(Math.max(0, t0 - 0.55), function () {
              c.finger().tg = { x: x, y: y, z: -2 };
            });
          if (n === 2)
            c.at(t0 - 0.5, function () {
              c.go = 1;
            });
          for (var j = 0; j < 3; j++)
            (function (j) {
              c.hits.push(t0 + j * 0.36);
              c.at(t0 + j * 0.36, function () {
                c.set.hit(cell, (j + 1) / 3);
                chips(x, y, -1.9, 0, col, j === 2);
                if (j < 2) return;
                c.set.kill(cell);
                sfx("coins", 0.4);
                for (var f = 0; f < 4; f++) c.fly.push({ m: gemMesh(c, col, 0.5), t: 0, d: f * 0.07, x: x, y: y });
                c.at(c.t + 0.6, function () {
                  have += 2;
                  bag.textContent = have + " / 20";
                  bag.parentNode.classList.toggle("bump");
                });
              });
            })(j);
        });
        c.noFinger(BAR * 3.2);
      },
      upd: function (c, t, k, dt) {
        digPose(c.h, c.hits, t);
        if (c.go) {
          c.go += dt * 3;
          c.h.g.position.x = lerp(0, 3.4, EASE.io(clamp(c.go - 1, 0, 1)));
        }
        c.set.tick(dt);
        var P = c.h.g.position;
        c.fly.forEach(function (f) {
          f.t += dt;
          var q = clamp((f.t - f.d) / 0.6, 0, 1);
          f.m.visible = q > 0 && q < 1;
          f.m.position.set(lerp(f.x + Math.sin(f.d * 40) * 1.4, P.x, q), lerp(f.y, P.y + 3, q) + Math.sin(q * HP) * 2.4, lerp(-2, P.z + 0.8, q));
          f.m.rotation.set(f.t * 6, f.t * 8, 0);
        });
      },
    });

    // ==================================================================
    // VERKAUFEN: Geldregen beim Händler
    // ==================================================================
    shots.push({
      ch: "Verkaufen",
      dur: BAR * 3,
      tr: "wipe",
      a: [-26.5, 3, -4.5],
      b: [-25, 6.6, -2],
      la: [-34.5, 5.4, -15],
      lb: [-37, 6.4, -20],
      ease: "io",
      fov: [52, 62],
      cap: { no: 3, t: "Rucksack voll? Verkaufen!", s: "Lauf zum <b>Händler</b> neben der Grube. Er zahlt dir 💵 Geld." },
      say: "Ist dein Rucksack voll? Dann verkauf alles beim Händler!",
      sayO: BRUNO,
      enter: function (c) {
        var h = c.hero(-33, 0.05, -14, 0.62);
        h.mode = "cheer";
        Mdl.mood(h.g, "happy", "open");
        var ha = hammy(c, -29.6, 0.05, -13.2, 0.35);
        ha.joy = true;
        c.money([[0.2, 0], [BAR * 0.9, 120], [BAR * 1.8, 850], [BAR * 2.8, 4200]]);
        for (var i = 0; i < 12; i++) {
          c.at(0.15 + i * BAR * 0.23, function () {
            Vx.sparks(-37, 7, -20, 24, 0xffffff, { pool: "coin", speed: 9, up: 24, life: 1.8, size: 1.15, gravity: 30, spread: 6 });
            Vx.sparks(-37, 7, -20, 12, 0xffd34a, { speed: 9, up: 14, life: 0.8 });
            sfx("coins", 0.7);
          });
        }
        c.at(0.15, function () {
          Vx.flare(-37, 8, -20, 34, { color: 0xffc83a, life: 0.6 });
          sfx("sparkle");
        });
        c.cs = [];
        for (var j = 0; j < 14; j++) {
          var g = K.coin(0.42 + (j % 3) * 0.14);
          c.add(g);
          c.cs.push({ g: g, a: j * 0.45 });
        }
      },
      upd: function (c, t) {
        c.cs.forEach(function (q, i) {
          var a = q.a + t * 1.6;
          q.g.position.set(-33 + Math.cos(a) * 3.6, 1 + i * 0.5 + Math.sin(t * 3 + i) * 0.4, -14 + Math.sin(a) * 3.6);
          q.g.rotation.y = t * 5 + i;
        });
      },
    });

    // ==================================================================
    // AUSRÜSTUNG: echter Knopf, Karte, dreimal tippen
    // ==================================================================
    shots.push({
      ch: "Ausrüstung",
      dur: BAR * 3.3,
      tr: "wipe",
      letter: false,
      a: [4.5, STAGE_Y + 3.2, 13],
      b: [-1.5, STAGE_Y + 4.4, 10.5],
      la: [3.6, STAGE_Y + 3.2, 0],
      ease: "io",
      fov: [54, 50],
      cap: { no: 4, t: "Bessere Hacke, mehr Erz", s: "Tippe auf <b>⛏️ Ausrüstung</b>: bessere Hacken und größere Rucksäcke.", mid: true },
      say: "Mit dem Geld kaufst du bessere Hacken und größere Rucksäcke!",
      sayO: BRUNO,
      enter: function (c) {
        c.stage(0xffb040, 0x7a3a10);
        var h = c.hero(0, STAGE_Y, 0, 0.35);
        c.h = h;
        h.mode = "idle";
        Mdl.mood(h.g, null, "grin");
        var TI = [0, 3, 7, 14];
        var held = null;
        function take(n) {
          if (held && held.parent) held.parent.remove(held);
          held = G3.pickModel(TI[n]);
          Cn.hold(h.g, held, 1.25);
        }
        take(0);
        c.tap(c.hud('#sidebar [data-arg="gear"]'), 1.1, function () {
          sfx("boing", 0.5);
          var P = D.PICKS[TI[1]];
          c.card = c.el("cn-card", '<span class="ci">⛏️</span><div class="ct"><i class="nm">' + P.Name + '</i><small>Kraft <b class="lv">' + P.Power + '</b></small></div><span class="cb">Kaufen</span>');
          c.btn = c.card.querySelector(".cb");
        });
        [2.2, 3.05, 3.9].forEach(function (t, i) {
          c.tap(
            function () {
              return c.btn;
            },
            t,
            function () {
              var P = D.PICKS[TI[i + 1]];
              c.btn.classList.add("cn-press");
              setTimeout(function () {
                if (c.btn) c.btn.classList.remove("cn-press");
              }, 150);
              c.card.querySelector(".nm").textContent = P.Name;
              c.card.querySelector(".lv").textContent = P.Power.toLocaleString("de-DE");
              take(i + 1);
              h.play("upper", 0.5);
              h.mode = "victory";
              Vx.column(0, STAGE_Y, 0, 1.8, 26, { color: P.Color, core: 0xffffff, life: 1, op: 0.55 });
              Vx.sparks(1, STAGE_Y + 5, 0.5, 34, [P.Color, 0xffffff, 0xffd34a], { speed: 11, up: 12, life: 1 });
              Vx.flare(1, STAGE_Y + 6, -1, 14 + i * 6, { color: P.Color, life: 0.4 });
              Vx.shake(0.25 + i * 0.15);
              sfx("sparkle");
              sfx("coins", 0.5);
            }
          );
        });
        c.at(4.4, function () {
          Cn.slam("VIEL STÄRKER!", "up", 1000);
          sfx("fanfare", 0.6);
        });
        c.noFinger(4.5);
      },
    });

    // ==================================================================
    // SCHICHTEN: mit dem Aufzug an allen vorbei bis zum Erdkern
    // ==================================================================
    shots.push({
      ch: "Schichten",
      dur: BAR * 3.4,
      flash: "rgba(255,190,80,.9)",
      cam: function (k, t, o, p, l) {
        var y = this.y === undefined ? STAGE_Y + 34 : this.y;
        p.set(lerp(11, 7.5, k), y + lerp(5.5, 4, k), lerp(15, 12.5, k));
        l.set(-0.5, y + 3, -2);
        o.fov = lerp(64, 58, k);
        o.roll = Math.sin(t * 1.3) * 0.025;
      },
      cap: { no: 5, t: "Zehn Schichten warten", s: "Stein, Moos, Gold, Eis, Lava … Ganz unten liegt der <b>Erdkern</b>!" },
      say: "Je tiefer du kommst, desto wertvoller das Erz. Ganz unten ist der Erdkern!",
      sayO: BRUNO,
      enter: function (c, s) {
        var LS = [0, 1, 2, 4, 6, 7, 9];
        c.LS = LS;
        var cells = [];
        LS.forEach(function (l, n) {
          for (var r = 0; r < 3; r++)
            for (var i = -4; i <= 3; i++) {
              var h = (i * 13 + r * 7 + l * 5 + 80) % 7;
              cells.push({ x: i * 4, y: STAGE_Y + 34 - n * 12 - r * 4, z: -5, l: l, t: h < 2 ? 0 : h === 3 ? 1 : h === 5 && r === 1 ? 2 : undefined });
            }
        });
        var dome = (c.dome = c.stage(D.LAYERS[0].ores[2].Color, D.LAYERS[0].dark));
        dome.children[1].visible = dome.children[2].visible = false;
        var set = G3.set(cells);
        c.add(set.g);
        // Aufzug
        var m = new Mdl.Merger();
        m.add("rbox", 0, -0.25, 0, 6.4, 0.5, 5.2, 0x8a5a34);
        m.add("rbox", 0, -0.6, 0, 6.8, 0.3, 5.6, 0x3a3a46, 0, 0, 0, "metal");
        [-3, 3].forEach(function (x) {
          m.add("rbox", x, 3.9, -2.2, 0.35, 7.8, 0.35, 0xffc22a, 0, 0, 0, "metal");
          m.add("ball2", x, 7.2, -1.9, 0.6, 0.6, 0.6, 0xffe9a0, 0, 0, 0, "glow");
        });
        m.add("rbox", 0, 7.8, -2.2, 6.4, 0.45, 0.5, 0xffc22a, 0, 0, 0, "metal");
        m.add("cyl", 0, 48, -2.2, 0.14, 80, 0.14, 0x2a2a34, 0, 0, 0, "metal");
        c.lift = c.add(m.build());
        c.h = c.hero(0, 0, 0, 0.55);
        c.h.mode = "gWave";
        c.h.speed = 0.5;
        Cn.hold(c.h.g, G3.pickModel(7), 1);
        c.pet1 = hammy(c, 0, 0, 0, 0.75, 1);
        c.pet1.joy = true;
        c.cur = -1;
        sfx("riser", 0.7);
      },
      upd: function (c, t, k) {
        var y = STAGE_Y + lerp(33, -44, EASE.io(clamp(k * 1.06, 0, 1)));
        this.y = y;
        c.lift.position.set(-1, y, 0);
        c.h.g.position.set(-2.2, y + 0.03, 0.4);
        c.h.t %= 1;
        c.pet1.g.position.set(0.8, y + 0.03, 0.8);
        c.dome.position.y = y;
        var n = clamp(Math.floor((STAGE_Y + 36 - (y + 3)) / 12), 0, c.LS.length - 1);
        if (n !== c.cur) {
          c.cur = n;
          var L = D.LAYERS[c.LS[n]];
          c.stageU.uC.value.set(L.ores[2].Color);
          c.stageU.uC2.value.set(L.dark);
          var last = n === c.LS.length - 1;
          Cn.slam(L.Icon + " " + esc(L.Name).toUpperCase(), last ? "gold big" : "up", last ? 1500 : 620);
          Vx.sparks(-1, y + 3, -2, last ? 70 : 24, [L.ores[1].Color, L.ores[2].Color, 0xffffff], { speed: last ? 15 : 9, up: 9, life: 1 });
          Vx.shake(last ? 0.8 : 0.25);
          sfx(last ? "fanfare" : "heavy", 0.5);
        }
      },
    });

    // ==================================================================
    // HELFER befreien
    // ==================================================================
    shots.push({
      ch: "Helfer",
      dur: BAR * 3.2,
      tr: "iris",
      cam: function (k, t, o, p, l) {
        var e = EASE.io(clamp((t - BAR * 1.1) / 1.4, 0, 1));
        p.set(lerp(6.5, 0.5, e), STAGE_Y + lerp(4.8, 5, e), lerp(9.5, 15, e));
        l.set(lerp(0.4, 0, e), STAGE_Y + lerp(3, 3.6, e), lerp(-3, 0, e));
        o.fov = lerp(52, 54, e);
      },
      cap: { no: 6, t: "Befreie Helfer", s: "Siehst du einen <b>gelben Helm</b>? Hack den Block auf! Helfer verdienen von allein ein bisschen mit." },
      say: "Hinter gelben Helmen steckt jemand fest. Befreie ihn, dann hilft er dir!",
      sayO: BRUNO,
      enter: function (c) {
        cave(c, 1, function (i, r) {
          return i === 0 && r === 0 ? "helmet" : [0, undefined, 1, undefined, 2][(i * 3 + r * 2 + 20) % 5];
        });
        var h = c.hero(-1.4, STAGE_Y + 0.03, 1.4, HP - 0.35);
        Cn.hold(h.g, G3.pickModel(3), 1);
        c.h = h;
        c.hits = [0.7, 1.1, 1.5];
        var cell = c.id["0,0"];
        c.hits.forEach(function (t, j) {
          c.at(t, function () {
            c.set.hit(cell, (j + 1) / 3);
            chips(0, STAGE_Y + 2, -1.9, 1, 0xffd23a, j === 2);
            if (j === 2) c.set.kill(cell);
          });
        });
        var T1 = 1.5;
        c.at(T1, function () {
          var a = (c.a = c.human(Mdl.hash("film3"), "Legendary", { miner: true }, 0, STAGE_Y + 0.03, -4, 0));
          a.mode = "jump";
          c.out = 0;
          Mdl.mood(a.g, "happy", "open");
          c.say(a, "Danke! Ich komme mit!", 0.5 + T1, 1.7, false);
          Vx.flare(0, STAGE_Y + 3, -3, 16, { color: 0xffd23a, life: 0.5 });
          Vx.sparks(0, STAGE_Y + 3, -2, 46, [0xffd34a, 0xffffff], { speed: 12, up: 12, life: 1.1 });
          sfx("fanfare", 0.8);
          c.done = true;
          h.mode = "cheer";
          h.speed = 1;
          h.g.rotation.y = 0.2;
        });
        // die anderen kommen dazu
        ["Rare", "Epic", "Mythic"].forEach(function (r, i) {
          c.at(T1 + 0.9 + i * 0.35, function () {
            var x = [-6.2, 6.2, 9.6][i];
            var b = c.human(Mdl.hash("film" + i), r, { miner: true }, x, STAGE_Y + 0.03, 0.4 - (i % 2), x < 0 ? 0.3 : -0.3);
            b.mode = "victory";
            Vx.column(x, STAGE_Y, 0.4, 1.6, 14, { color: [0x4a9aff, 0xb45cff, 0xff4a6a][i], core: 0xffffff, life: 0.8, op: 0.45 });
            sfx("sparkle", 0.7);
          });
        });
        c.at(BAR * 2.35, function () {
          Cn.slam("💤 VERDIENEN AUCH NACHTS", "up", 1300);
          sfx("coins");
        });
      },
      upd: function (c, t, k, dt) {
        if (!c.done) digPose(c.h, c.hits, t);
        c.set.tick(dt);
        if (c.a) {
          c.out += dt;
          var q = clamp(c.out / 0.6, 0, 1);
          c.a.g.position.set(lerp(0, 2.4, q), STAGE_Y + 0.03 + Math.sin(q * HP) * 2, lerp(-4, 0.8, q));
          if (q >= 1 && c.a.mode === "jump") c.a.mode = "gWave";
          if (c.a.mode === "gWave") c.a.t %= 1;
        }
      },
    });

    // ==================================================================
    // HÖHLEN und Wächter
    // ==================================================================
    shots.push({
      ch: "Höhlen",
      dur: BAR * 3.6,
      tr: "fade",
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        p.set(lerp(-9, 11, e), STAGE_Y + lerp(3.4, 6, e), lerp(14, 14.5, e));
        l.set(lerp(1.5, -0.5, e), STAGE_Y + 4.4, 0);
        o.fov = lerp(62, 58, e);
        o.roll = lerp(-0.05, 0.03, e);
      },
      cap: { no: 7, t: "Höhlen und Wächter", s: "Unten warten Truhen, Monster und drei <b>Wächter</b>. Spring über ihre Welle!" },
      say: "In den Höhlen warten Monster und Wächter. Spring über ihre Wellen und hol dir den Schatz!",
      sayO: BRUNO,
      enter: function (c) {
        cave(c, 2, function (i, r) {
          return [undefined, 0, undefined, 2, 1][(i * 3 + r * 2 + 20) % 5];
        }, 6);
        c.b = c.add(IM.Hoehlen.figure(2));
        c.b.userData.rig.body.children[0].material.color.multiplyScalar(1.6);
        c.b.position.set(5.5, STAGE_Y + 0.03, 1);
        c.b.rotation.y = -HP / 2;
        c.h = c.hero(-6, STAGE_Y + 0.03, 1, HP / 2);
        c.h.mode = "guard";
        Cn.hold(c.h.g, G3.pickModel(7), 1);
        Mdl.mood(c.h.g, null, "smirk", "angry");
        var ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), Vx.glow(0x6ae04a, 0.9, 1.6));
        ring.userData.fxMat = true;
        ring.material.side = THREE.DoubleSide;
        ring.rotation.x = -HP / 2;
        ring.visible = false;
        c.ring = c.add(ring);
        c.slam = [BAR * 0.7, BAR * 1.75];
        c.slam.forEach(function (t) {
          c.at(t, function () {
            Vx.shake(0.9);
            Vx.debris(2.5, STAGE_Y + 0.5, 1, 14, { color: D.LAYERS[2].rock[0], speed: 12, up: 14, floor: STAGE_Y + 0.2 });
            sfx("boom", 0.8);
          });
          c.at(t + 0.18, function () {
            c.jump = 0.0001;
            c.h.play("flip", 0.7);
            sfx("whoosh");
          });
        });
        c.at(BAR * 1.95, function () {
          Cn.slow(0.35, 0.5);
        });
        // dann ist man dran
        [0, 0.32, 0.64].forEach(function (d, i) {
          c.at(BAR * 2.35 + d, function () {
            c.h.play(["punchR", "punchL", "slam"][i], 0.4);
            Vx.flare(3.4, STAGE_Y + 5, 2, i === 2 ? 14 : 8, { color: 0xffffff, life: 0.25 });
            Vx.sparks(3.6, STAGE_Y + 5, 1.6, i === 2 ? 60 : 24, [0x9aff6a, 0xffffff, 0xffd34a], { speed: 13, up: 9, life: 0.8 });
            Vx.shake(i === 2 ? 0.8 : 0.35);
            sfx(i === 2 ? "mega" : "punch", 0.7);
            if (i === 2) {
              c.ko = 0.0001;
              Cn.slow(0.4, 0.4);
            }
          });
        });
        c.at(BAR * 3, function () {
          Cn.slam("+4 💎 UND EIN HELFER!", "gold big", 1300);
          Vx.sparks(5, STAGE_Y + 3, 1, 60, 0xffffff, { pool: "coin", speed: 11, up: 20, life: 1.6, gravity: 28, spread: 3 });
          c.h.mode = "victory";
          Mdl.mood(c.h.g, "happy", "grin");
          sfx("fanfare");
        });
      },
      upd: function (c, t, k, dt) {
        var P = c.h.g.position;
        if (c.jump) {
          c.jump += dt;
          var q = clamp(c.jump / 0.7, 0, 1);
          P.y = STAGE_Y + 0.03 + Math.sin(q * HP) * 5;
          if (q >= 1) c.jump = 0;
        }
        P.x = lerp(-6, 1.2, EASE.io(clamp((t - BAR * 2.05) / 0.6, 0, 1)));
        var act = null;
        c.ring.visible = false;
        c.slam.forEach(function (s) {
          var u = t - s;
          if (u > -0.6 && u < 0.55) act = { kind: "slam", idx: 0, u: u < 0 ? 0.42 * (1 + u / 0.6) : 0.42 + (u / 0.55) * 0.58 };
          if (u > 0 && u < 0.8) {
            c.ring.visible = true;
            c.ring.position.set(3.5, STAGE_Y + 0.4, 1);
            c.ring.scale.setScalar(2 + u * 20);
          }
        });
        if (c.ko) c.ko += dt;
        var fall = c.ko ? clamp(c.ko / 0.9, 0, 1) : 0;
        IM.Boss.animate(c.b, t, dt || 0.016, { walk: 0, phase: 0, act: act, fall: fall });
        c.b.rotation.x = -1.35 * fall * fall;
      },
    });

    // Eier und Pets
    shots.push({
      dur: BAR * 1.6,
      tr: "iris",
      a: [5, STAGE_Y + 3, 13],
      b: [1.5, STAGE_Y + 3.4, 8.6],
      la: [0, STAGE_Y + 3.4, 0],
      lb: [0, STAGE_Y + 3.4, 0],
      ease: "in",
      fov: [56, 44],
      cap: { no: 8, t: "Brüte Eier aus", s: "Was wohl drin ist …?" },
      say: "Und in Eiern stecken Tiere, die dir helfen!",
      sayO: BRUNO,
      enter: function (c) {
        c.stage(0xff5ab0, 0x5a2aff);
        var e = Cn.eggMesh(0xffe0f0, 0xff4fa8);
        c.add(e);
        c.egg = e;
        sfx("riser", 0.7);
        [0.55, 0.95, 1.25, 1.45].forEach(function (b, i) {
          c.at(b * BAR, function () {
            c.kick = 1;
            sfx("block");
            Vx.flare(0, STAGE_Y + 3.4, 2, 8 + i * 4, { color: i > 1 ? 0xff8ac8 : 0xffffff, life: 0.25 });
            Vx.sparks(0, STAGE_Y + 4, 1.5, 12 + i * 8, [0xffffff, 0xff8ac8], { speed: 7, up: 8 });
            Vx.shake(0.2 + i * 0.14);
          });
        });
      },
      upd: function (c, t, k, dt) {
        c.kick = Math.max(0, (c.kick || 0) - dt * 4);
        var drop = Math.min(1, t / 0.35);
        var bounce = t > 0.35 && t < 0.75 ? Math.sin(((t - 0.35) / 0.4) * HP) * 0.9 : 0;
        c.egg.position.set(0, STAGE_Y + 2.7 + (1 - drop * drop) * 12 + bounce, 0);
        c.egg.rotation.z = Math.sin(t * (18 + k * 34)) * (0.04 + k * k * 0.3);
        var q = 2.5 * (1 + c.kick * 0.13);
        c.egg.scale.set(q * (1 + c.kick * 0.06), q * (1 - c.kick * 0.08), q);
      },
    });
    shots.push({
      dur: BAR * 2.2,
      flash: "#ffd0ea",
      flashMs: 520,
      cam: function (k, t, o, p, l) {
        var e = EASE.out(k);
        p.set(lerp(-3, 2, k), STAGE_Y + lerp(1.8, 4, e), lerp(8, 15, e));
        l.set(0, STAGE_Y + lerp(2.6, 3.4, e), 0);
        o.fov = lerp(64, 50, e);
      },
      cap: { t: "🐾 Pets laufen dir hinterher", s: "Jedes Pet macht dich <b>noch reicher</b>." },
      enter: function (c) {
        c.stage(0xff5ab0, 0x5a2aff);
        Vx.explosion(0, STAGE_Y + 3.4, 0, 5.5, 0xff5ab0, { air: true, hot: 0xffffff, dark: 0x7a2aff });
        Vx.debris(0, STAGE_Y + 3, 0, 14, { color: 0xffe0f0, speed: 11, up: 16, size: 0.5, floor: STAGE_Y + 0.2 });
        Vx.shock(0, 0, 12, 0xffffff, 0.6, STAGE_Y + 0.1);
        sfx("shatter");
        sfx("sparkle");
        sfx("crowd", 0.5);
        c.ps = ["Unicorn", "Hamster", "CrystalDragon", "Fox", "Penguin", "TRex", "Robot"].map(function (id, i) {
          var a = c.pet(id, 0, STAGE_Y + 0.05, 0, 0, 0.01);
          a.joy = true;
          a.k = i ? 0.98 : 1.6;
          return a;
        });
      },
      upd: function (c, t) {
        c.ps.forEach(function (a, i) {
          var g = EASE.out(clamp((t - i * 0.07) / 0.5, 0, 1));
          a.g.scale.setScalar(Math.max(0.01, a.k * g));
          if (!i) a.g.rotation.y = (1 - EASE.out(clamp(t / 1, 0, 1))) * 8 + Math.sin(t * 2) * 0.2;
          else {
            var an = (i < 4 ? -1 : 1) * (0.5 + (i < 4 ? 3 - i : i - 4) * 0.42);
            a.g.position.set(Math.sin(an) * 7.6 * g, STAGE_Y + 0.05, (1.4 - Math.cos(an) * 3.4) * g);
            a.g.rotation.y = -an * 0.35;
          }
          a.joy = i === 0 ? t < 1.6 : Math.sin(t * 2 + i * 2) > -0.4;
        });
      },
    });

    // ==================================================================
    // NEUSTART
    // ==================================================================
    shots.push({
      ch: "Neustart",
      dur: BAR * 3.2,
      tr: "wipe",
      cam: function (k, t, o, p, l) {
        var a = 2.4 - k * 1.7;
        var up = EASE.in(clamp((k - 0.5) / 0.5, 0, 1));
        var r = lerp(14, 19, k);
        p.set(-14 + Math.sin(a) * r, lerp(2.6, 11, k) + up * 24, 50 + Math.cos(a) * r);
        l.set(-14, 4 + up * 36, 50);
        o.fov = lerp(50, 70, k);
      },
      letter: false,
      cap: { no: 9, t: "Am Erdkern: Neustart ⭐", s: "Du fängst oben neu an – aber dein Erz ist <b>für immer mehr wert</b>.", mid: true },
      say: "Bist du am Erdkern? Dann starte neu. Dein Erz ist für immer mehr wert!",
      sayO: BRUNO,
      enter: function (c) {
        var h = c.hero(-14, 0.05, 50, 0.4);
        c.h = h;
        h.mode = "guard";
        var b = c.hud('#sidebar [data-arg="rebirth"]');
        Mdl.mood(h.g, null, "smirk", "angry");
        c.tap(b, 1.0, function () {
          h.play("charge", BAR * 0.95);
          h.mode = "victory";
          Vx.dark(0.75, 0.5);
          Vx.crack(-14, 50, 8, 0xffd24a, BAR * 2.4);
          Vx.aura(
            function () {
              return h.g.position;
            },
            0xffc83a,
            { life: BAR * 2.4, h: 11, r: 3, color2: 0xb06bff }
          );
          sfx("charge");
        });
        c.noFinger(1.3);
        c.at(BAR * 1.5, function () {
          Vx.column(-14, 0, 50, 3.4, 140, { color: 0xffc83a, core: 0xfff6d0, life: BAR * 1.7, op: 0.6 });
          Vx.shock(-14, 50, 24, 0xffd24a, 0.9);
          Vx.debris(-14, 0.5, 50, 18, { speed: 18, up: 28 });
          Vx.shake(1);
          Cn.slow(0.35, 0.5);
          sfx("ult");
          Cn.slam("x2 GELD", "gold big", BAR * 1300);
          Mdl.mood(h.g, "big", "grin");
        });
      },
      upd: function (c, t, k) {
        var up = EASE.in(clamp((k - 0.5) / 0.5, 0, 1));
        c.h.g.position.y = 0.05 + up * 38 + (t > BAR * 1.5 ? 1 : 0);
        c.h.g.rotation.y += up * 0.2;
      },
      exit: function () {
        Vx.dark(0, 0);
      },
    });

    // ==================================================================
    // KAMPF
    // ==================================================================
    function duo(c, d, noWeapon) {
      var p = c.hero(ax - d, 0.05, az, HP / 2);
      var en = c.human(Mdl.hash("liga|Film"), "Legendary", {}, ax + d, 0.05, az, -HP / 2);
      p.mode = "guard";
      en.mode = "guard";
      Mdl.mood(p.g, null, "smirk", "angry");
      Mdl.mood(en.g, null, "smirk", "angry");
      if (!noWeapon) Cn.hold(p.g, Vx.pickaxe(1), 0.5);
      return { p: p, e: en };
    }
    shots.push({
      ch: "Kampf",
      dur: BAR * 2,
      tr: "wipe",
      level: 3,
      cam: function (k, t, o, p, l) {
        if (t < BAR) {
          var kk = t / BAR;
          p.set(ax + lerp(48, 30, EASE.out(kk)), lerp(30, 6, EASE.out(kk)), az + lerp(30, 14, EASE.out(kk)));
          l.set(ax, 4, az);
          o.fov = 62;
        } else {
          var q = t / BAR - 1;
          p.set(ax - 1, 3.4, az + lerp(17, 15, q));
          l.set(ax, 4, az);
          o.fov = lerp(58, 52, q);
        }
      },
      cap: { no: 10, t: "Kämpfe in der Arena!", s: "Gegen starke Gegner, Bosse – und <b>echte Spieler</b>." },
      say: "Und in der Arena zeigst du, wer der Boss ist!",
      sayO: BRUNO,
      enter: function (c) {
        c.d = duo(c, 9);
        S.cheer(1);
        sfx("crowd");
        sfx("gong");
        c.at(BAR, function () {
          Cn.flash("#fff", 250);
          Cn.slam('<span class="vsl">' + esc(name) + '</span><b class="vsx">VS</b><span class="vsr">BOSS</span>', "vs", BAR * 900);
          sfx("mega", 0.8);
          Vx.shake(0.8);
          Vx.aura(
            function () {
              return c.d.p.g.position;
            },
            0xffb020,
            { life: 2 }
          );
          Vx.aura(
            function () {
              return c.d.e.g.position;
            },
            0xff2a4a,
            { life: 2 }
          );
        });
      },
    });
    shots.push({
      dur: BAR * 2.2,
      cam: function (k, t, o, p, l) {
        var a = -0.5 + k * 1.5;
        p.set(ax + Math.sin(a) * 12, lerp(2.4, 4, k), az + Math.cos(a) * 12);
        l.set(ax + 1, 3.4 + k * 1.6, az);
        o.fov = lerp(60, 48, k);
        o.roll = Math.sin(k * 5) * 0.08;
      },
      cap: { t: "Schlag-Kombo", s: touch ? "Tippe 👊 immer weiter – 4 Schläge hintereinander!" : "Klick immer weiter – 4 Schläge hintereinander!" },
      lines: "rgba(255,255,255,.7)",
      enter: function (c) {
        var d = duo(c, 1.9);
        c.d = d;
        var modes = ["punchR", "punchL", "punchR", "upper"];
        var fist = touch ? c.el("cn-fist", "👊") : null;
        for (var i = 0; i < 4; i++) {
          (function (i) {
            var t0 = 0.35 + i * BAR * 0.33;
            var go = function () {
              d.p.play(modes[i], 0.42);
              sfx("whoosh");
              Vx.slash(ax - 1.4, 3.2, az, { yaw: HP / 2, tilt: [0.5, -0.5, 0.1, 1.5][i], r: i === 3 ? 7 : 5, color: 0xffb020, dir: i === 1 ? -1 : 1, dur: 0.3 });
            };
            if (touch) c.tap(fist, t0, go);
            else c.tap({ x: ax + 1.6, y: 3.6, z: az }, t0, go);
            c.at(t0 + 0.13, function () {
              Vx.flare(ax + 1.2, 3.6, az, i === 3 ? 15 : 8, { color: 0xffc83a, life: 0.2 });
              Vx.shock(ax + 1.4, az, i === 3 ? 9 : 4, 0xffd24a, 0.35);
              Vx.sparks(ax + 1.4, 3.6, az, i === 3 ? 34 : 16, [0xffffff, 0xffc83a], { speed: 16, up: 7 });
              Vx.shake(i === 3 ? 0.9 : 0.4);
              sfx(i === 3 ? "mega" : "punch");
              d.e.play("stun", 0.5);
              Mdl.mood(d.e.g, "big", "open", "sad");
              Cn.slam(i + 1 + (i ? " TREFFER" : ""), "hits", 350);
              if (i === 3) {
                c.fly = 0.0001;
                Cn.slow(0.2, 0.8);
              }
            });
          })(i);
        }
      },
      upd: function (c, t, k, dt) {
        if (c.fly) {
          c.fly += dt;
          var f = c.fly;
          c.d.e.g.position.set(ax + 1.9 + f * 9, 0.05 + Math.max(0, f * 17 - f * f * 14), az);
          c.d.e.g.rotation.x = -f * 5;
          c.d.e.mode = "ko";
        } else c.d.e.g.position.x = ax + 1.9 + Math.min(0.8, t * 0.4);
      },
    });
    function ult(power, color, title, icon, sub) {
      var P = IM.Combat.power(power);
      return {
        dur: BAR * 2.1,
        flash: K.hexCss(color),
        cam: function (k, t, o, p, l) {
          if (t < 0.85) {
            var a = 2.2 - t * 1.5;
            p.set(ax - 9 + Math.sin(a) * 5.4, 2 + t * 1.6, az + Math.cos(a) * 5.4);
            l.set(ax - 9, 4, az);
            o.fov = lerp(62, 40, EASE.out(t / 0.85));
            o.roll = 0.14 - t * 0.12;
          } else {
            var kk = (t - 0.85) / (BAR * 2.1 - 0.85);
            p.set(ax - 21, lerp(8, 13, kk), az + lerp(17, 24, kk));
            l.set(ax + 5, lerp(8, 6, kk), az);
            o.fov = lerp(68, 62, kk);
          }
        },
        cap: { t: icon + " " + title, s: sub },
        enter: function (c) {
          var d = duo(c, 9, power !== "pick");
          c.d = d;
          d.e.g.position.x = ax + 7;
          Mdl.mood(d.p.g, "big", "open", "angry");
          Vx.dark(0.8, 0.12);
          Vx.aura(
            function () {
              return d.p.g.position;
            },
            color,
            { life: 1.4, h: 11, r: 2.8 }
          );
          Vx.crack(ax - 9, az, 6, color, 2);
          d.p.play("charge", 0.95);
          sfx("charge");
          Cn.lines(true, K.hexCss(color));
          c.at(0.85, function () {
            Cn.flash(K.hexCss(color), 260);
            Cn.lines(false);
            sfx("ult");
            d.p.play(power === "crystal" ? "cast" : "castUp", 1.6);
            Mdl.mood(d.e.g, "big", "open", "sad");
            Vx.ultimate(power, {
              x: ax + 7,
              z: az,
              tx: ax + 7,
              tz: az,
              face: HP / 2,
              color: P.Color,
              target: function () {
                return { x: ax + 7, y: 0, z: az };
              },
              get: function () {
                return { x: ax - 9, y: 0, z: az, face: HP / 2 };
              },
            });
          });
          c.at(1.75, function () {
            d.e.mode = "ko";
            d.e.g.rotation.x = -1.4;
          });
        },
        exit: function () {
          Vx.dark(0, 0);
        },
      };
    }
    shots.push(ult("fire", 0xff5a14, "Inferno", "🔥", "7 Kräfte mit je 4 Fähigkeiten warten auf dich."));
    shots.push(ult("crystal", 0xd86bff, "Prisma-Strahl", "🌈", "Hol dir Pokale und steig in der Rangliste auf!"));
    // ohne Arena: beim Herumlaufen einfach zuschlagen
    (function () {
      var FX = 146; // Blumenwiese beim Angelsee
      var FZ = 190;
      var HIT = [0.75, 1.2, 1.65, 2.25];
      shots.push({
        dur: BAR * 1.9,
        tr: "wipe",
        level: 3,
        cam: function (k, t, o, p, l) {
          var a = HP + 0.2 - k * 0.45;
          p.set(FX + Math.sin(a) * 12.5, lerp(3, 4.6, k), FZ + Math.cos(a) * 12.5);
          l.set(FX + 1, 3.3, FZ);
          o.fov = lerp(58, 50, k);
        },
        cap: { t: "👊 Kämpfen geht überall!", s: touch ? "Lauf zu jemandem hin und tippe auf den <b>Schlag-Knopf</b>." : "Lauf zu jemandem hin und <b>klick</b> einfach." },
        say: "Grummelige Raufbolde? Ein paar Klapse, und alle sind wieder nett!",
        sayO: BRUNO,
        enter: function (c) {
          var h = c.hero(FX - 2.2, 0.05, FZ, HP / 2);
          var e = c.actor(Mdl.human(IM.Brawl.rivalLook(0)), FX + 2.2, 0.05, FZ, -HP / 2);
          h.mode = e.mode = "guard";
          Mdl.mood(h.g, null, "grin", "angry");
          Mdl.mood(e.g, null, "smirk", "angry");
          c.h = h;
          c.e = e;
          c.push = 0;
          HIT.forEach(function (T, i) {
            var last = i === HIT.length - 1;
            c.at(T - 0.16, function () {
              h.play(["punchR", "punchL", "punchR", "slam"][i], last ? 0.6 : 0.36);
              sfx("whoosh", 0.5);
            });
            c.at(T, function () {
              sfx(last ? "mega" : "punch", last ? 0.8 : 0.7);
              Vx.sparks(FX + 1.6, 4, FZ, last ? 46 : 16, [0xffffff, 0xffd23a, 0xff8a3a], { speed: last ? 15 : 9, up: 5, life: 0.5 });
              Vx.flare(FX + 1.5, 4, FZ, last ? 9 : 4, { color: 0xfff0b0, life: 0.18 });
              Vx.shake(last ? 0.8 : 0.25);
              Mdl.mood(e.g, "big", "open", "sad");
              if (!last) e.play("stun", 0.35);
              else c.push = 1;
            });
          });
          c.at(HIT[3] + 0.75, function () {
            Mdl.mood(e.g, "big", "grin");
            Vx.sparks(FX + 8, 5, FZ, 30, [0xff7ab8, 0xffffff, 0x7aff9a], { speed: 5, up: 7, life: 1 });
            sfx("sparkle", 0.7);
          });
        },
        upd: function (c, t) {
          var q = clamp((t - HIT[3]) / 0.6, 0, 1);
          c.e.g.position.x = FX + 2.2 + EASE.out(q) * 6;
          c.e.g.position.y = 0.05 + Math.sin(q * HP) * 2.4;
          c.e.g.rotation.x = -Math.sin(q * HP) * 0.9;
        },
      });
    })();

    // Basen-Straße: alle Spieler wohnen nebeneinander
    if (IM.Street && S.BASES && S.BASES.length > 3) {
      shots.push({
        dur: BAR * 2.4,
        tr: "wipe",
        level: 3,
        cam: function (k, t, o, p, l) {
          var x = this.x === undefined ? 118 : this.x;
          if (t < BAR * 0.8) {
            var e = EASE.out(t / (BAR * 0.8));
            p.set(lerp(52, 72, e), lerp(30, 19, e), lerp(104, 68, e));
            l.set(lerp(120, 126, e), 3, 45);
            o.fov = 60;
          } else {
            p.set(x - 13.5, 5.4, 64.6);
            l.set(x + 4, 4.6, 60);
            o.fov = 60;
            o.roll = Math.sin(t * 9) * 0.012;
          }
        },
        cap: { t: "🏘️ Die Basen-Straße", s: "Hier wohnen <b>alle Spieler</b> nebeneinander. Besuch deine Nachbarn!" },
        say: "Hier wohnen alle Spieler. Besuch doch mal deine Nachbarn!",
        sayO: BRUNO,
        lines: "rgba(255,255,255,.35)",
        enter: function (c) {
          var sh = this;
          sh.x = 122;
          var h = c.hero(122, 0.05, 62, -HP / 2);
          h.mode = "run";
          Mdl.mood(h.g, "big", "grin");
          var d = c.actor(Mdl.human(IM.Brawl.rivalLook(1)), 134, 0.05, 62.6, -HP / 2);
          d.mode = "run";
          Mdl.mood(d.g, "happy", "grin");
          c.h = h;
          c.d = d;
          sfx("whoosh", 0.6);
          c.at(BAR * 0.8, function () {
            c.say(d, "Hallo, Nachbar!", 0, 1.6);
          });
        },
        upd: function (c, t) {
          var x = 126 - Math.max(0, t - BAR * 0.8) * 13;
          this.x = x;
          c.h.g.position.x = x;
          c.h.g.position.y = 0.05 + Math.abs(Math.sin(t * 9)) * 0.25;
          c.d.g.position.x = x + 8.5 + Math.sin(t * 2) * 1.2;
        },
      });
    }

    // ==================================================================
    // PARK
    // ==================================================================
    shots.push({
      ch: "Park",
      dur: BAR * 2.3,
      tr: "iris",
      cam: function (k, t, o, p, l) {
        var st = IM.Ride._state();
        var lo = S.LOOP;
        var f = IM.Ride._frame(st.train.s);
        p.set(lo.x - 20 + k * 8, 15 + k * 5, lo.z - 36);
        l.set(f.p.x * 0.6 + lo.x * 0.4, f.p.y * 0.7 + 5, f.p.z);
        o.fov = 62;
      },
      cap: { no: 11, t: "Hab Spaß im Mega-Park", s: "🎢 Achterbahn · 🧗 Kletterturm · 🎣 Angelsee · 💣 Kanone" },
      say: "Und wenn du Pause brauchst: Ab in den Mega-Park!",
      sayO: BRUNO,
      enter: function () {
        var st = IM.Ride._state();
        st.train.run = true;
        st.train.lap = (st.sLoop[0] - 46 - st.sStart + st.L) % st.L;
        sfx("crowd", 0.7);
        sfx("bigwhoosh");
      },
      exit: function () {
        var st = IM.Ride._state();
        st.train.run = false;
        st.train.s = st.sStart;
      },
    });
    // ==================================================================
    // KRISTALLE HACKEN: tippen, wenn der Ring passt
    // ==================================================================
    var DAY = 0.3;
    function daytime(v) {
      var q = Cn._cur();
      if (q) q.film.day = v;
    }
    function gun(c, tg, t) {
      // Finger bleibt am Ziel und tippt genau bei t
      c.at(t, function () {
        var f = c.finger();
        f.tg = tg;
        f.dn = 0.2;
        f.d.classList.remove("dn");
        void f.d.offsetWidth;
        f.d.classList.add("dn");
      });
    }
    /** Ringe wie im Hack-Spiel: hits = Zeiten, at() = Stelle in der Welt */
    function ringGame(c, hits, spot, color, onHit) {
      var el = c.el("cn-dig", '<div class="dg-ring"><div class="dg-in"></div><div class="dg-out"></div><b></b></div>');
      var ring = el.firstChild;
      var out = ring.querySelector(".dg-out");
      var word = ring.querySelector("b");
      c.at(0.2, function () {
        c.finger().tg = spot;
      });
      hits.forEach(function (T, i) {
        gun(c, spot, T);
        c.at(T, function () {
          word.textContent = i ? "PERFEKT x" + (i + 1) : "PERFEKT!";
          word.className = "q2";
          void word.offsetWidth;
          word.className = "q2 go";
          ring.classList.add("ok");
          Vx.sparks(spot.x, spot.y, spot.z, 30, [0xffffff, color], { speed: 13, up: 7, life: 0.6 });
          Vx.flare(spot.x, spot.y, spot.z, 7, { color: color, life: 0.28 });
          Vx.debris(spot.x, spot.y, spot.z, 9, { color: color, em: color, ei: 0.35, size: 0.42, speed: 9, up: 14, floor: spot.floor, life: 1.2 });
          Vx.shake(0.32);
          sfx("block", 0.8);
          sfx("coins", 0.45);
          onHit(i);
        });
      });
      return function (t) {
        var q = c.where(spot);
        if (q) ring.style.transform = "translate(" + q.x.toFixed(1) + "px," + q.y.toFixed(1) + "px)";
        var n = -1;
        for (var i = 0; i < hits.length; i++)
          if (t < hits[i]) {
            n = i;
            break;
          }
        var lead = 0.72;
        var on = n >= 0 && hits[n] - t < lead && (!n || t - hits[n - 1] > 0.12);
        ring.classList.toggle("on", on);
        if (on) {
          ring.classList.remove("ok");
          var k = 1 - (hits[n] - t) / lead;
          out.style.transform = "scale(" + (1 + 2.1 * (1 - k)).toFixed(3) + ")";
          out.style.opacity = Math.min(1, k * 5).toFixed(2);
        } else if (n < 0 && t > hits[hits.length - 1] + 0.25) ring.classList.remove("ok");
      };
    }
    // Hacke schlägt genau bei den Treffern ein
    function swing(h, hits, t) {
      var u = 0.65;
      for (var i = 0; i < hits.length; i++) {
        var sw = t - hits[i] + 0.07;
        if (sw < 0) break;
        u = sw < 0.07 ? -0.16 + (sw / 0.07) * 0.16 : sw < 0.16 ? 0 : sw < 0.42 ? ((sw - 0.16) / 0.26) * 0.65 : 0.65;
      }
      h.speed = 0;
      h.t = (HP / 2 + u * HP * 2) / 1.6 / 5;
    }

    // ==================================================================
    // HIMMELSINSELN
    // ==================================================================
    var IC = IM.Isles.C;
    var GP = S.SPOTS.portal;
    shots.push({
      ch: "Inseln",
      dur: BAR * 1.7,
      tr: "iris",
      level: 1,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        p.set(GP[0] - lerp(27, 17, e), lerp(3.4, 5.4, e), GP[1] + lerp(13, 5.5, e));
        l.set(GP[0] - lerp(6, 1, e), lerp(6.4, 6, e), GP[1]);
        o.fov = lerp(60, 50, e);
      },
      cap: { no: 12, t: "Ab durchs Portal!", s: "Es steht gleich neben dem Startplatz." },
      say: "Dieses Portal bringt dich hoch zu den Himmelsinseln!",
      sayO: BRUNO,
      enter: function (c) {
        var h = c.hero(GP[0] - 20, 0.05, GP[1], HP / 2);
        h.mode = "run";
        h.speed = 1.3;
        c.h = h;
        c.p1 = hammy(c, GP[0] - 23, 0.05, GP[1] + 1.8, HP / 2);
        c.p1.sp = 1.2;
        sfx("riser", 0.6);
        c.at(BAR * 1.5, function () {
          h.g.visible = false;
          Vx.flare(GP[0], 6, GP[1], 15, { color: 0x8af0ff, life: 0.4 });
          Vx.sparks(GP[0] - 0.6, 5, GP[1], 50, [0xffffff, 0x4ae8ff, 0xb07aff], { speed: 13, up: 8, life: 0.9 });
          Cn.flash("rgba(190,240,255,.95)", 420);
          sfx("bigwhoosh");
        });
      },
      upd: function (c, t) {
        [c.h, c.p1].forEach(function (a, i) {
          var x = GP[0] - 20 - i * 3 + clamp(t / (BAR * 1.5), 0, 1) * 20;
          var d = GP[0] - x;
          a.g.position.x = x;
          a.g.position.y = d < 4.6 ? 1.22 : d < 5.5 ? 0.8 : d < 6.4 ? 0.38 : 0.05;
        });
      },
    });
    // oben: Rundflug, dann von Stein zu Stein
    (function () {
      var T1 = BAR * 1.15;
      // Sprungstellen: Rand der Insel, zwei Trittsteine, nächste Insel
      var HOP = [[4.6, 0.03, -19.6], [7, 2.02, -28.5], [9, 4.02, -34.8], [9.6, 6.03, -42.6]];
      var J0 = T1 + 0.25;
      var JD = 0.62;
      shots.push({
        dur: BAR * 2.9,
        flash: "rgba(190,240,255,.95)",
        flashMs: 600,
        level: 3,
        cam: function (k, t, o, p, l) {
          if (t < T1) {
            var e = EASE.io(t / T1);
            p.set(IC[0] + lerp(-74, -46, e), IC[1] + lerp(-16, 22, e), IC[2] + lerp(70, 72, e));
            l.set(IC[0], IC[1] + lerp(0, 5, e), IC[2] - 6);
            o.fov = lerp(64, 56, e);
            o.roll = lerp(-0.12, 0, e);
          } else {
            var f = (t - T1) / (BAR * 2.9 - T1);
            p.set(IC[0] + lerp(23, 25, f), IC[1] + lerp(4.4, 9.6, f), IC[2] + lerp(-20, -36, f));
            l.set(IC[0] + lerp(5, 9, f), IC[1] + lerp(3, 8, f), IC[2] + lerp(-23, -41, f));
            o.fov = 58;
          }
        },
        cap: { t: "Die Himmelsinseln", s: "Spring von Stein zu Stein und such die <b>Kristalle</b>!" },
        enter: function (c) {
          var h = c.hero(IC[0] + HOP[0][0], IC[1] + HOP[0][1], IC[2] + HOP[0][2], HP - 0.26);
          Cn.hold(h.g, Vx.pickaxe(1), 0.5);
          c.h = h;
          sfx("sparkle", 0.7);
          c.at(T1, function () {
            Cn.flash("rgba(255,255,255,.7)", 200);
          });
          for (var i = 0; i < 3; i++)
            (function (i) {
              c.at(J0 + i * JD, function () {
                h.play(i === 1 ? "flip" : "jump", JD - 0.1);
                sfx("whoosh", 0.6);
              });
              c.at(J0 + (i + 1) * JD - 0.12, function () {
                var q = HOP[i + 1];
                Vx.shock(IC[0] + q[0], IC[2] + q[2], 3.6, 0x8af0ff, 0.35, IC[1] + q[1] + 0.1);
                Vx.sparks(IC[0] + q[0], IC[1] + q[1] + 0.4, IC[2] + q[2], 14, [0xffffff, 0x8af0ff, 0xffd23a], { speed: 6, up: 5, life: 0.5 });
                sfx("tick", 0.7);
              });
            })(i);
          c.at(J0 + JD * 3, function () {
            h.mode = "victory";
            Mdl.mood(h.g, "happy", "grin");
          });
        },
        upd: function (c, t) {
          var i = clamp(Math.floor((t - J0) / JD), 0, 2);
          var k = clamp((t - J0 - i * JD) / (JD - 0.12), 0, 1);
          var a = HOP[i];
          var b = HOP[i + 1];
          c.h.g.position.set(IC[0] + lerp(a[0], b[0], k), IC[1] + lerp(a[1], b[1], k) + Math.sin(k * HP) * 3.1, IC[2] + lerp(a[2], b[2], k));
        },
      });
    })();
    // Riesenkristall: Splitter regnen
    (function () {
      var HIT = [BAR * 0.62, BAR * 0.98, BAR * 1.34];
      var END = BAR * 1.5;
      shots.push({
        dur: BAR * 2.6,
        tr: "wipe",
        cam: function (k, t, o, p, l) {
          var n = this.n;
          if (!n) return;
          var e = EASE.io(k);
          p.set(n.x + lerp(12.5, 10.4, e), n.y + lerp(7, 5, e), n.z + lerp(-7.5, -4.6, e));
          l.set(n.x + 1.2, n.y + 3.9, n.z + 0.9);
          o.fov = lerp(60, 54, e);
        },
        cap: { t: "💠 Hol dir Kristallsplitter", s: "Damit kaufst du <b>Hüte und Flügel</b>." },
        say: "Kristalle geben dir Splitter. Damit kaufst du dir coole Sachen!",
        sayO: BRUNO,
        enter: function (c, s) {
          var L = IM.Isles._().nodes;
          var n = (s.n = L[L.length - 1]);
          var spot = { x: n.x, y: n.y + 3.7, z: n.z + 0.4, floor: n.y + 0.1 };
          c.n = n;
          // eigener Kristall, der echte wartet so lange
          n.g.visible = false;
          var g = n.g.clone();
          g.visible = true;
          g.scale.setScalar(n.s);
          c.add(g);
          var f = Math.atan2(-3.4, -2.4);
          var h = c.hero(n.x + 3.6, n.y + 0.03, n.z + 2.6, f);
          Cn.hold(h.g, Vx.pickaxe(1), 0.6);
          h.mode = "dig";
          c.h = h;
          c.g = g;
          c.bump = 0;
          c.ring = ringGame(c, HIT, spot, 0xffd23a, function (i) {
            c.bump = 1;
            g.scale.setScalar(n.s * (1 - (i + 1) * 0.07));
          });
          c.bits = [];
          c.at(END, function () {
            g.visible = false;
            h.done = true;
            h.speed = 1;
            h.t = 0;
            h.mode = "victory";
            h.g.rotation.y = 2.4;
            Mdl.mood(h.g, "happy", "grin");
            c.noFinger(END);
            for (var i = 0; i < 14; i++) {
              var m = gemMesh(c, [0x5ae0ff, 0xffd23a, 0xff7ad8, 0xb07aff][i % 4], 0.42 + (i % 3) * 0.12);
              m.position.set(n.x, n.y + 3.4, n.z);
              c.bits.push({ m: m, a: i * 2.4, r: 2.6 + (i % 5) * 0.5, d: i * 0.03 });
            }
            Vx.sparks(n.x, n.y + 4, n.z, 70, [0xffffff, 0xffd23a, 0x8af0ff], { speed: 16, up: 12, life: 1.3 });
            Vx.shock(n.x, n.z, 13, 0xffd23a, 0.7, n.y + 0.12);
            Vx.shake(0.7);
            Cn.slam("+14 💠", "up", 1700);
            sfx("shatter", 0.8);
            sfx("fanfare", 0.7);
          });
        },
        upd: function (c, t, k, dt) {
          c.ring(t);
          c.bump = Math.max(0, c.bump - dt * 5);
          c.g.rotation.z = Math.sin(t * 60) * 0.03 * c.bump;
          if (!c.h.done) swing(c.h, HIT, t);
          c.bits.forEach(function (b) {
            // aufsteigen und um die Figur kreisen
            var q = clamp((t - END - b.d) / 0.8, 0, 1);
            var e = EASE.out(q);
            var a = b.a + t * 1.6;
            b.m.position.set(lerp(c.n.x, c.n.x + 3 + Math.cos(a) * b.r, e), c.n.y + 3.4 + Math.sin(q * HP) * 3 + Math.sin(t * 3 + b.a) * 0.6, lerp(c.n.z, c.n.z + 2 + Math.sin(a) * b.r, e));
            b.m.rotation.set(t * 2 + b.a, t * 3, 0);
          });
        },
        exit: function (c) {
          if (c.n) c.n.g.visible = true;
        },
      });
    })();

    // ==================================================================
    // KLEIDERSCHRANK - im Takt umziehen
    // ==================================================================
    function wear(o) {
      var Lk = IM.Look;
      var code = Lk.SLOTS.map(function (s) {
        if (o[s.k] === undefined) return "-";
        if (!s.list) return o[s.k].toString(36);
        for (var i = 0; i < s.list.length; i++) if (s.list[i].Id === o[s.k]) return i.toString(36);
        return "-";
      }).join("");
      return Lk.of(name, Lk.clean(code));
    }
    // ==================================================================
    // ABENTEUER - das Reise-Tor und die vier Gebiete.
    // Die Gebiete sind fertige Bilder aus dem Spiel mit langsamer Fahrt:
    // so muss der Film sie nicht erst bauen und ruckelt nirgends.
    // ==================================================================
    if (IM.Zones && IM.Zones.GATE) {
      var ZG = IM.Zones.GATE;
      var LAND = [
        { id: "wald", t: "🌲 Der Flüsterwald", s: "Glühpilze, Rehe – und der <b>Waldkönig</b>!", say: "Im Flüsterwald wartet der Waldkönig!", a: [1.24, 3, 1], b: [1.08, -3, -1] },
        { id: "kueste", t: "🏖️ Die Nebelküste", s: "Such <b>Schätze</b> im Wrack und kämpfe gegen die <b>Königskrabbe</b>!", say: "An der Nebelküste gibt es Schätze!", a: [1.08, -3, 0], b: [1.22, 3, 1] },
        { id: "frost", t: "🏔️ Der Frostgipfel", s: "Kletter hoch, rodel runter – und besiege den <b>Eisriesen</b>!", say: "Ganz oben im Schnee wohnt der Eisriese!", a: [1.26, 0, -3], b: [1.06, 0, 1] },
        { id: "vulkan", t: "🌋 Der Dino-Vulkan", s: "Flieg auf einem <b>Flugsaurier</b>, spring über Lava – und reite auf einem <b>T-Rex</b>!", say: "Und auf der Vulkaninsel leben echte Dinos!", a: [1.08, 2, 0], b: [1.26, -3, 1] },
      ];
      var pics = LAND.map(function (q) {
        var im = new root.Image();
        im.src = "img/zone_" + q.id + ".webp";
        return im;
      });
      // Opa Bruno und der Sonnenstein: vier Splitter fliegen zusammen
      (function () {
        var SX = 146;
        var SZ = 190;
        var COL = [0xffb020, 0x4ae07a, 0x3ab8ff, 0xc9a4ff];
        shots.push({
          ch: "Abenteuer",
          dur: BAR * 2,
          tr: "iris",
          level: 3,
          cam: function (k, t, o, p, l) {
            var e = EASE.io(k);
            p.set(SX + lerp(9, 1, e), lerp(3.2, 4.4, e), SZ - lerp(13, 15.5, e));
            l.set(SX, lerp(5.4, 5.9, e), SZ);
            o.fov = lerp(62, 54, e);
          },
          cap: { no: 13, t: "Finde den Sonnenstein!", s: "Jedes Kapitel bringt dir einen Splitter – immer nur <b>ein Ziel</b> und nie Zeitdruck." },
          say: "Mein Sonnenstein ist zersprungen! Hilfst du mir, ihn zu finden?",
          sayO: BRUNO,
          enter: function (c) {
            var THREE = K.T;
            var b = bruno(c, SX + 4.6, 0.05, SZ - 1.5, HP + 0.75);
            b.mode = "talk";
            var h = c.hero(SX - 4.6, 0.05, SZ - 1.5, HP - 0.75);
            Mdl.mood(h.g, "big", "open");
            c.h = h;
            Vx.dark(0.55, 0.4);
            c.gem = COL.map(function (q) {
              var m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: q, emissive: q, emissiveIntensity: 0.9, roughness: 0.2, flatShading: true }));
              return c.add(m);
            });
            c.sun = c.add(new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffc020, emissiveIntensity: 1.3, roughness: 0.2, flatShading: true })));
            c.sun.visible = false;
            sfx("riser", 0.6);
            c.at(BAR * 1.15, function () {
              c.sun.visible = true;
              c.gem.forEach(function (g) {
                g.visible = false;
              });
              Vx.dark(0, 0.3);
              Vx.flare(SX, 6.4, SZ, 26, { color: 0xffe9a0, life: 0.6 });
              Vx.sparks(SX, 6.4, SZ, 90, [0xffffff, 0xffd23a].concat(COL), { speed: 17, up: 8, life: 1.2 });
              Cn.flash("rgba(255,240,190,.95)", 420);
              Vx.shake(0.5);
              sfx("fanfare", 0.7);
              h.play("castUp", 1.4);
            });
          },
          upd: function (c, t) {
            var q = clamp(t / (BAR * 1.15), 0, 1);
            var r = lerp(5.2, 0.5, EASE.in(q));
            c.gem.forEach(function (g, i) {
              var w = t * (1.4 + q * 7) + (i * HP) / 2;
              g.position.set(SX + Math.cos(w) * r, 6.2 + Math.sin(t * 2 + i) * 0.3, SZ + Math.sin(w) * r * 0.6);
              g.scale.set(0.55, 1.1, 0.55);
              g.rotation.y = w;
            });
            var z = clamp((t - BAR * 1.15) / 0.35, 0, 1);
            c.sun.position.set(SX, 6.4 + Math.sin(t * 2) * 0.2, SZ);
            c.sun.scale.set(1.35 * z + 0.01, 2.5 * z + 0.01, 1.35 * z + 0.01);
            c.sun.rotation.y = t * 1.6;
          },
          exit: function () {
            Vx.dark(0, 0);
          },
        });
      })();
      shots.push({
        dur: BAR * 1.5,
        level: 3,
        cam: function (k, t, o, p, l) {
          var e = EASE.io(k);
          p.set(ZG[0] - lerp(19, 12, e), lerp(5, 6.5, e), ZG[1] - lerp(11, 5, e));
          l.set(ZG[0] - lerp(5, 0, e), lerp(4.4, 6, e), ZG[1]);
          o.fov = lerp(60, 48, e);
        },
        cap: { t: "🗺️ Geh auf Abenteuer!", s: "Durch das <b>Reise-Tor</b> in riesige neue Gebiete – mit Missionen, wann du willst." },
        say: "Das Reise-Tor bringt dich auf große Abenteuer!",
        sayO: BRUNO,
        enter: function (c) {
          var h = c.hero(ZG[0] - 17, 0.05, ZG[1], HP / 2);
          h.mode = "run";
          h.speed = 1.3;
          c.h = h;
          c.p1 = hammy(c, ZG[0] - 20, 0.05, ZG[1] + 1.8, HP / 2);
          c.p1.sp = 1.2;
          sfx("riser", 0.6);
          c.at(BAR * 1.25, function () {
            h.g.visible = c.p1.g.visible = false;
            Vx.flare(ZG[0], 6, ZG[1], 15, { color: 0xffd060, life: 0.4 });
            Vx.sparks(ZG[0] - 0.6, 5, ZG[1], 50, [0xffffff, 0xffd060, 0xff8a3a], { speed: 13, up: 8, life: 0.9 });
            Cn.flash("rgba(255,240,200,.95)", 420);
            sfx("bigwhoosh");
          });
        },
        upd: function (c, t) {
          [c.h, c.p1].forEach(function (a, i) {
            var x = ZG[0] - 17 - i * 3 + clamp(t / (BAR * 1.25), 0, 1) * 17;
            var d = ZG[0] - x;
            a.g.position.x = x;
            a.g.position.y = d < 4.6 ? 1.22 : d < 5.5 ? 0.8 : d < 6.4 ? 0.38 : 0.05;
          });
        },
      });
      LAND.forEach(function (q, i) {
        shots.push({
          dur: BAR * 1.5,
          flash: "rgba(255,250,235,.9)",
          flashMs: 380,
          level: 3,
          hand: 0,
          cam: function (k, t, o, p, l) {
            // dahinter: Blick in den Himmel, falls das Bild nicht geladen ist
            p.set(ZG[0] - 60, 40 + k * 4, ZG[1] + 90);
            l.set(ZG[0] + 60, 62, ZG[1] - 200);
            o.fov = 60;
          },
          cap: { t: q.t, s: q.s },
          say: q.say,
          sayO: BRUNO,
          enter: function (c) {
            var im = pics[i];
            c.pic = c.el("cn-post", im.complete && im.naturalWidth ? '<img alt="" src="' + im.src + '">' : "").firstChild;
            sfx(["whoosh", "sparkle", "splash", "whoosh", "roar"][i], 0.6);
          },
          upd: function (c, t) {
            if (!c.pic) return;
            var k = clamp(t / (BAR * 1.5), 0, 1);
            c.pic.style.transform = "translate3d(" + lerp(q.a[1], q.b[1], k).toFixed(3) + "%," + lerp(q.a[2], q.b[2], k).toFixed(3) + "%,0) scale(" + lerp(q.a[0], q.b[0], k).toFixed(4) + ")";
          },
        });
      });
    }

    // ---- die Riesen: einmal alle zusammen, dann kracht es ----
    function there() {
      return IM.World.lateOk("assets_wald") && IM.World.lateOk("assets_kueste") && IM.World.lateOk("assets_frost");
    }
    function four() {
      return !!IM.Vulkan && IM.World.lateOk("assets_vulkan");
    }
    function giants(c, solo) {
      var L = [];
      function put(ns, x, z, ry, scale) {
        var g = null;
        try {
          g = IM[ns] && IM[ns].figure ? IM[ns].figure() : null;
        } catch (e) {
          if (root.console) root.console.warn(e);
        }
        if (!g) return null;
        g.position.set(ax + x, 0, az + z);
        g.rotation.y = ry;
        g.scale.setScalar(scale);
        g.traverse(function (m) {
          if (m.isMesh) m.castShadow = true;
        });
        c.add(g);
        L.push(g);
        return g;
      }
      var all = !solo && four();
      c.wald = put("Wald", all ? -4.6 : 0, -13, 0, 1.12);
      c.rex = all ? put("Vulkan", 5, -13.5, -0.12, 1.12) : null;
      c.krabbe = put("Kueste", all ? 16.5 : 13.5, -7, -0.5, 1.05);
      c.eis = put("Frost", all ? -16 : -13.5, -8, 0.5, 0.95);
      return L;
    }
    /** up: Arme hoch (0..1), t: Zeit für kleines Wippen */
    function roar(c, up, t) {
      var s = Math.sin(t * 22) * 0.08 * up;
      if (c.wald)
        c.wald.userData.k.arms.forEach(function (q, i) {
          q.rotation.x = -0.15 - 2.5 * up + (i ? s : -s);
          q.rotation.z = (i ? -1 : 1) * 0.35 * up;
        });
      if (c.krabbe)
        c.krabbe.userData.K.c.forEach(function (q, i) {
          q.rotation.x = -1.35 * up + (i ? s : -s) * 2;
        });
      if (c.rex) {
        var K2 = c.rex.userData.K;
        K2.head.rotation.x = -0.5 * up;
        K2.jaw.rotation.x = 0.12 + 0.7 * up + s;
        K2.tail.rotation.y = Math.sin(t * 3) * 0.3;
      }
      if (c.eis) {
        var p = c.eis.userData.p;
        p.l.rotation.x = 0.1 - 2.6 * up + s;
        p.r.rotation.x = 0.1 - 2.6 * up - s;
        p.b.rotation.x = -0.18 * up;
      }
    }
    if (IM.Wald && IM.Wald.figure) {
      shots.push({
        when: there,
        dur: BAR * 2.1,
        flash: "rgba(255,255,255,.95)",
        flashMs: 300,
        level: 2,
        cam: function (k, t, o, p, l) {
          var e = EASE.out(k);
          p.set(ax + lerp(-7, 5, k), lerp(1.6, 3.2, e), az + lerp(13, 21, e));
          l.set(ax, lerp(6, 8.6, e), az - 9);
          o.fov = lerp(62, 70, e);
          o.roll = lerp(-0.06, 0.04, k);
        },
        cap: { t: "👑 Riesige Bosse", s: "Waldkönig, Königskrabbe, Eisriese, Magma-Rex – <b>traust du dich</b>?" },
        say: "Und dann sind da noch … die Riesen!",
        sayO: BRUNO,
        enter: function (c) {
          giants(c);
          c.h = c.hero(ax, 0.05, az + 6, HP);
          c.h.mode = "guard";
          Cn.hold(c.h.g, Vx.pickaxe(1), 0.5);
          Vx.dark(0.55, 0.15);
          sfx("boom", 0.7);
          [0.35, 0.8, 1.25].forEach(function (T, i) {
            var x = [-13.5, 13.5, 0][i];
            c.at(T, function () {
              Vx.bolt(ax + x + 3, 34, az - 12, ax + x, 1, az - 10, { color: [0x8ad8ff, 0xff8a5a, 0x9aff7a][i], life: 0.35 });
              Vx.shock(ax + x, az - 9, 11, [0x8ad8ff, 0xff8a5a, 0x9aff7a][i], 0.6);
              Vx.shake(0.7);
              sfx("thunder", 0.6);
            });
          });
          c.at(BAR * 1.05, function () {
            Cn.slam("BOSS-ALARM!", "gold big", BAR * 900);
            sfx("mega", 0.8);
            Vx.shake(1);
            S.cheer(1);
          });
        },
        upd: function (c, t) {
          roar(c, EASE.out(clamp((t - BAR * 0.95) / 0.4, 0, 1)), t);
        },
        exit: function () {
          Vx.dark(0, 0);
        },
      });
      shots.push({
        when: there,
        dur: BAR * 2,
        level: 3,
        cam: function (k, t, o, p, l) {
          var hit = t > 1.35;
          if (!hit) {
            p.set(ax + lerp(12, 8, t / 1.35), lerp(4, 2.4, t / 1.35), az + lerp(14, 11, t / 1.35));
            l.set(ax, lerp(4, 9, t / 1.35), az - 3);
            o.fov = 62;
          } else {
            var q = clamp((t - 1.35) / (BAR * 2 - 1.35), 0, 1);
            p.set(ax + lerp(17, 22, q), lerp(7, 10, q), az + lerp(15, 19, q));
            l.set(ax, lerp(7, 4, q), az - 8);
            o.fov = lerp(66, 60, q);
          }
        },
        cap: { t: "💥 Weich den roten Kreisen aus!", s: "Dann schlag zu – für <b>Splitter, Gold und Kisten</b>." },
        lines: "rgba(255,255,255,.6)",
        enter: function (c) {
          c.wald = null;
          c.eis = null;
          giants(c, true);
          [c.eis, c.krabbe].forEach(function (g) {
            if (g) g.visible = false;
          });
          c.h = c.hero(ax, 0.05, az + 7, HP);
          c.h.mode = "run";
          c.h.speed = 1.5;
          Cn.hold(c.h.g, Vx.pickaxe(1.6), 0.5);
          sfx("bigwhoosh", 0.7);
          c.at(0.7, function () {
            c.h.play("slam", 0.8);
            Vx.aura(
              function () {
                return c.h.g.position;
              },
              0xffb020,
              { life: 0.8 }
            );
          });
          c.at(1.35, function () {
            Cn.flash("rgba(255,250,220,.95)", 260);
            Vx.explosion(ax, 8, az - 10, 9, 0xffb020);
            Vx.shock(ax, az - 10, 20, 0xffd060, 0.8);
            Vx.crack(ax, az - 9, 10, 0xffb020, 2);
            Vx.debris(ax, 4, az - 10, 18, {});
            Vx.shake(1.3);
            sfx("mega");
            S.cheer(1);
          });
          c.at(1.9, function () {
            for (var i = 0; i < 4; i++) Vx.sparks(ax - 6 + i * 4, 9, az - 8, 34, [0xffd23a, 0xfff0a0, 0xffb020], { speed: 9, up: 13, life: 1.6 });
            sfx("fanfare", 0.7);
          });
        },
        upd: function (c, t) {
          var j = clamp((t - 0.55) / 0.8, 0, 1);
          c.h.g.position.set(ax, 0.05 + Math.sin(j * HP * 0.62) * 9.5 * (t < 1.35 ? 1 : Math.max(0, 1 - (t - 1.35) * 2.2)), az + 7 - clamp(t / 1.35, 0, 1) * 11.5);
          if (c.wald) {
            roar(c, t < 1.35 ? 1 - j * 0.4 : 0, t);
            var f = EASE.in(clamp((t - 1.45) / 0.9, 0, 1));
            c.wald.rotation.x = -f * 1.2;
            c.wald.position.y = -f * 1.5;
          }
        },
        exit: function () {
          S.cheer(0);
        },
      });
    }

    var WP = S.SPOTS.wardrobe;
    shots.push({
      ch: "Stil",
      dur: BAR * 3.2,
      tr: "wipe",
      level: 2,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        // zwischen Torbogen und Wegweiser durch
        p.set(WP[0] - lerp(11.6, 13.4, e), lerp(5.4, 4.3, e), WP[1] - lerp(3.9, 6.4, e));
        l.set(WP[0] - lerp(3.6, 4.6, e), 4.1, WP[1] + 0.4);
        o.fov = lerp(62, 52, e);
      },
      cap: { no: 14, t: "Zieh an, was du willst", s: "Hüte, Flügel, Brillen am <b>Kleiderschrank</b> – alle sehen deinen Look!", mid: true },
      say: "Am Kleiderschrank ziehst du dich um. Schau mal, wie cool!",
      sayO: BRUNO,
      enter: function (c) {
        var set = [
          null,
          { hat: "cowboy", fit: "vest", topC: 3, legC: 8, glass: "round" },
          { hat: "frog", fit: "overalls", topC: 5, back: "pack" },
          { hat: "wizard", fit: "hoodie", topC: 9, back: "bat", glass: "star" },
          { hat: "tophat", fit: "suit", topC: 1, glass: "mono", back: "cape" },
          { hat: "ice", fit: "royal", topC: 7, back: "angel" },
        ];
        var men = set.map(function (o) {
          var L = o ? wear(o) : IM.Look.mine();
          L.pickaxe = false;
          var a = c.actor(Mdl.human(L), WP[0] - 6.4, 0.05, WP[1] + 0.4, -HP / 2);
          a.g.visible = !o;
          a.mode = "idle";
          return a;
        });
        c.men = men;
        c.cur = 0;
        c.turn = 9;
        c.at(0.35, function () {
          men[0].mode = "gWave";
        });
        for (var i = 1; i < men.length; i++)
          (function (i) {
            c.at(BAR * (0.75 + (i - 1) * 0.375), function () {
              men[c.cur].g.visible = false;
              c.cur = i;
              c.turn = 0;
              men[i].g.visible = true;
              men[i].mode = i === 5 ? "victory" : ["gWave", "danceA", "talk", "victory"][i % 4];
              Mdl.mood(men[i].g, "happy", "grin");
              var last = i === 5;
              Vx.flare(WP[0] - 7.2, 4, WP[1] + 0.4, last ? 13 : 8, { color: ORE[i % 4], life: 0.28 });
              Vx.sparks(WP[0] - 6.6, 3.6, WP[1] + 0.4, last ? 70 : 26, [0xffffff, ORE[i % 4], 0xffd34a], { speed: last ? 13 : 9, up: 7, life: last ? 1.2 : 0.6 });
              sfx("whoosh", 0.7);
              sfx(last ? "fanfare" : "coins", 0.5);
              if (last) {
                Vx.shock(WP[0] - 6.4, WP[1] + 0.4, 9, 0xffd24a, 0.6);
                Vx.shake(0.3);
                S.cheer(1);
              }
            });
          })(i);
      },
      upd: function (c, t, k, dt) {
        // kurzer Dreher beim Umziehen
        c.turn += dt;
        var q = clamp(c.turn / 0.36, 0, 1);
        c.men[c.cur].g.rotation.y = -HP / 2 - 0.62 + (1 - EASE.out(q)) * -HP * 1.6;
        var s = 1 + Math.sin(q * HP) * 0.1;
        c.men[c.cur].g.scale.set(2 - s, s, 2 - s);
      },
      exit: function () {
        S.cheer(0);
      },
    });

    // ==================================================================
    // DEINE BASIS - im Takt füllt sich der Hof
    // ==================================================================
    function haus() {
      return !!IM.Haus && !!IM.Street && IM.World.lateOk("assets_haus");
    }
    if (IM.Haus && IM.Street) {
      root.setTimeout(function () {
        IM.World.late("assets_haus");
        if (IM.Party) IM.World.late("assets_party");
      }, 9000);
      var CODES = ["---------", "a--------", "a--4-----", "a--44----", "a--44b---", "a--44bl--", "a-544bl--", "a7544blmm"];
      shots.push({
        ch: "Basis",
        when: haus,
        dur: BAR * 3,
        tr: "wipe",
        level: 3,
        cam: function (k, t, o, p, l) {
          var b = S.BASES[IM.Street.mine()];
          var e = EASE.io(k);
          p.set(b.x + lerp(9, 3.5, e), lerp(10.6, 8.4, e), b.z + lerp(27, 31, e));
          l.set(b.x + lerp(1, 0.4, e), lerp(3.4, 4.6, e), b.z + 2);
          o.fov = lerp(52, 56, e);
        },
        cap: { t: "🏠 Deine Basis", s: "Such dir <b>Farbe, Dach und Deko</b> aus – deine Freunde geben dir Herzen!", mid: true },
        say: "Mach es dir schön! Alle können deine Basis besuchen.",
        sayO: BRUNO,
        enter: function (c) {
          var b = S.BASES[IM.Street.mine()];
          IM.Haus.show(CODES[0]);
          var h = c.hero(b.x + 0.6, 0.35, b.z + 9.4, 0.3);
          h.mode = "idle";
          Mdl.mood(h.g, "happy", "grin");
          c.h = h;
          c.pop = 0;
          hammy(c, b.x - 3, 0.35, b.z + 10.4, 0.4).joy = true;
          for (var i = 1; i < CODES.length; i++)
            (function (i) {
              c.at(BAR * (0.5 + (i - 1) * 0.25), function () {
                var last = i === CODES.length - 1;
                IM.Haus.show(CODES[i]);
                c.pop = 1;
                if (i % 2) h.play("castUp", 0.7);
                sfx(last ? "fanfare" : "coins", 0.6);
                sfx("whoosh", 0.4);
                var q = [[0, 6, 0], [-8.5, 3, 10.5], [8.5, 3, 10.5], [-8.6, 3, 3.2], [8.6, 3, 3.2], [0, 10, 13], [0, 13, -8]][i - 1];
                Vx.sparks(b.x + q[0], q[1], b.z + q[2], last ? 80 : 30, [0xffffff, 0xffd23a, ORE[i % 4]], { speed: last ? 15 : 8, up: 7, life: last ? 1.3 : 0.7 });
                if (last) {
                  h.mode = "victory";
                  Vx.shake(0.3);
                }
              });
            })(i);
          c.at(BAR * 2.3, function () {
            for (var i = 0; i < 3; i++) Vx.sparks(b.x - 6 + i * 6, 6, b.z + 8, 16, [0xff5a8a, 0xff8ab0], { speed: 4, up: 8, life: 1.4 });
            c.say(h, "❤️ Danke!", 0, 1.6);
            sfx("sparkle", 0.8);
          });
        },
        upd: function (c, t, k, dt) {
          c.pop = Math.max(0, c.pop - dt * 3.6);
          var g = IM.Haus.site();
          if (g) g.scale.y = 1 + Math.sin((1 - c.pop) * HP * 3) * 0.12 * c.pop;
        },
        exit: function () {
          IM.Haus.show(null);
        },
      });
      // ---- Goldente: Quak! Wer steckt denn da? ----
      shots.push({
        when: haus,
        dur: BAR * 2.2,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var e = EASE.out(clamp(t / (BAR * 1.1), 0, 1));
          p.set(WP[0] + lerp(15, 8.6, e), lerp(5.4, 3.7, e), WP[1] + lerp(-10, -9.4, e));
          l.set(WP[0] + lerp(1, 1.7, e), lerp(3.4, 2.6, e), WP[1] + lerp(0, -0.6, e));
          o.fov = lerp(56, 46, e);
        },
        cap: { t: "🦆 Quak! Finde die Goldenten", s: "<b>40 Stück</b> sind versteckt. Im Sammelbuch stehen Rätsel dazu!" },
        say: "Quak? Hinter dem Schrank sitzt ja eine Goldente!",
        sayO: BRUNO,
        enter: function (c) {
          if (IM.Enten) IM.Enten.film = true; // die echte Ente hier hinten wartet so lange
          var g = c.add(IM.Play.model("hsGoldente"));
          g.position.set(WP[0] + 2.8, 0.05, WP[1] - 0.4);
          g.scale.setScalar(1.05);
          c.duck = g;
          var h = c.hero(WP[0] + 6.4, 0.05, WP[1] + 3.2, -2.5);
          h.mode = "idle";
          c.h = h;
          sfx("quak", 0.9);
          c.at(BAR * 0.5, function () {
            sfx("quak", 0.9);
            Mdl.mood(h.g, "big", "open");
          });
          c.at(BAR * 1.15, function () {
            h.mode = "victory";
            Mdl.mood(h.g, "happy", "grin");
            c.found = true;
            sfx("quak", 1);
            sfx("fanfare", 0.7);
            Cn.slam("GEFUNDEN!", "gold big", 1500);
            Vx.sparks(WP[0] + 2.4, 3, WP[1] - 0.4, 70, [0xffffff, 0xffd23a, 0xffb020], { speed: 13, up: 10, life: 1.2 });
            Vx.shock(WP[0] + 2.4, WP[1] - 0.4, 9, 0xffd23a, 0.7);
          });
        },
        upd: function (c, t) {
          var q = c.found ? clamp((t - BAR * 1.15) / 0.8, 0, 1) : 0;
          var w = c.found ? 1 : Math.max(0, Math.sin(t * 3.2));
          c.duck.position.y = 0.05 + (c.found ? Math.sin(q * HP) * 3.4 : Math.abs(Math.sin(t * 9)) * 0.16 * w);
          c.duck.rotation.y = 1.9 + (c.found ? EASE.out(q) * HP * 2 : Math.sin(t * 2.4) * 0.35);
          c.duck.rotation.z = Math.sin(t * 9) * 0.07 * w;
        },
        exit: function () {
          if (IM.Enten) IM.Enten.film = false;
        },
      });
    }

    // ==================================================================
    // TAUSCH-TINA - drei hinein, ein Besserer kommt heraus
    // ==================================================================
    if (IM.Tausch) {
      var TT = [-34, 133];
      shots.push({
        ch: "Tauschen",
        when: function () {
          return !!IM.Tausch.wagon();
        },
        dur: BAR * 3,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var e = EASE.io(k);
          p.set(TT[0] + lerp(21, 18, e), lerp(7.8, 6, e), TT[1] + lerp(5, -4, e));
          l.set(TT[0] + 2, lerp(4.8, 4.9, e), TT[1] + lerp(1.2, 1.4, e));
          o.fov = lerp(50, 47, e);
        },
        cap: { t: "🔄 Tausch-Tina", s: "<b>Drei gleiche</b> gegen etwas <b>Besseres</b>! Mit Freunden kannst du auch tauschen." },
        say: "Drei rein, ein Besserer raus? Das ist ja Zauberei!",
        sayO: BRUNO,
        enter: function (c) {
          var w = IM.Tausch.wagon();
          IM.Tausch.film = true;
          c.w = w;
          c.shake = 0;
          c.in3 = [];
          for (var i = 0; i < 3; i++) {
            var m = c.human(Mdl.hash("tausch" + i), "Epic", {}, TT[0] + 6.4, 0.05, TT[1] - 4 + i * 4, -HP / 2);
            Mdl.mood(m.g, "happy", "grin");
            c.in3.push(m);
          }
          var h = c.hero(TT[0] + 5.6, 0.05, TT[1] + 8.6, -HP * 0.8);
          h.mode = "idle";
          Mdl.mood(h.g, "happy", "grin");
          c.h = h;
          [0.55, 0.8, 1.05].forEach(function (b, i) {
            c.at(BAR * b, function () {
              c.in3[i].hop = c.t || 0;
              c.in3[i].go = true;
              sfx("whoosh", 0.7);
            });
            c.at(BAR * b + 0.5, function () {
              c.in3[i].g.visible = false;
              c.shake = 1;
              sfx("coins", 0.6);
              Vx.sparks(TT[0] + 1, 5, TT[1], 26, [0xb06aff, 0xffffff, 0xffd23a], { speed: 7, up: 8, life: 0.7 });
            });
          });
          c.at(BAR * 1.45, function () {
            c.shake = 2;
            sfx("riser", 0.7);
          });
          c.at(BAR * 1.95, function () {
            c.shake = 0.8;
            var g = c.human(Mdl.hash("tauschgold"), "Legendary", {}, TT[0] + 1, 1, TT[1], HP / 2);
            Mdl.mood(g.g, "happy", "open");
            c.gold = g;
            c.goldT = -1;
            h.mode = "victory";
            w.joy = 3;
            sfx("fanfare", 0.8);
            Cn.slam("LEGENDÄR!", "gold big", 1500);
            Vx.sparks(TT[0] + 3, 5, TT[1], 90, [0xffffff, 0xffd23a, 0xffb020], { speed: 14, up: 11, life: 1.2 });
            Vx.shock(TT[0] + 6.5, TT[1], 10, 0xffd23a, 0.8);
            Vx.shake(0.3);
          });
        },
        upd: function (c, t, k, dt) {
          c.in3.forEach(function (m, i) {
            if (!m.go || !m.g.visible) return;
            m.q = Math.min(1, (m.q || 0) + dt / 0.5);
            m.g.position.set(TT[0] + lerp(6.4, 0.6, m.q), 0.05 + lerp(0, 1, m.q) + Math.sin(m.q * HP) * 4.6, TT[1] + lerp(-4 + i * 4, 0, m.q));
            m.g.rotation.x = -m.q * HP * 2;
            m.g.scale.setScalar(lerp(1, 0.55, m.q));
          });
          if (c.gold) {
            c.gq = Math.min(1, (c.gq || 0) + dt / 0.75);
            c.gold.g.position.set(TT[0] + lerp(0.6, 5.2, c.gq), 0.05 + lerp(1.4, 0, c.gq) + Math.sin(c.gq * HP) * 5, TT[1] + c.gq * 3.4);
            c.gold.g.scale.setScalar(lerp(0.5, 1.12, EASE.out(c.gq)));
            c.gold.g.rotation.y = HP / 2 + (1 - c.gq) * HP * 2;
            c.gold.mode = c.gq < 1 ? "jump" : "victory";
          }
          c.shake = Math.max(0, c.shake - dt * (c.shake > 1 ? 0.4 : 1.8));
          var s = Math.min(1, c.shake);
          c.w.g.rotation.z = Math.sin(t * 38) * 0.035 * s;
          c.w.g.scale.y = 1 + Math.sin(t * 26) * 0.05 * s;
        },
        exit: function () {
          var w = IM.Tausch.wagon();
          IM.Tausch.film = false;
          if (w) {
            w.g.rotation.z = 0;
            w.g.scale.y = 1;
          }
        },
      });
    }

    // ==================================================================
    // ZAUBERMASCHINE - drei gleiche Pets werden ein goldenes
    // ==================================================================
    if (IM.Fusion) {
      shots.push({
        ch: "Zaubern",
        when: function () {
          return !!IM.Fusion._().m;
        },
        dur: BAR * 3,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var A = IM.Fusion._().AT;
          var e = EASE.io(Math.max(0, Math.min(1, (k - 0.4) / 0.35)));
          p.set(A[0] - lerp(7, 3.4, e) + k * 1.5, lerp(7.2, 4.6, e), A[1] - lerp(20.5, 17.6, e));
          l.set(A[0], lerp(4.2, 3.0, e), A[1] - lerp(2, 7, e));
          o.fov = 50;
        },
        cap: { t: "✨ Pets verschmelzen", s: "Drei <b>gleiche</b> Pets werden ein <b>goldenes</b>. Drei goldene? <b>Regenbogen!</b>" },
        say: "Bitte alle einsteigen!",
        enter: function (c) {
          daytime(0.4);
          IM.Fusion.film = true;
          var A = IM.Fusion._().AT;
          c.A = A;
          c.m = IM.Fusion._().m;
          c.p3 = IM.Fusion.PAD.map(function (q, i) {
            var a = c.pet("Unicorn_G", A[0] + q[0], 0.3, A[1] + q[1], Math.PI, 1.15);
            a.joy = true;
            c.at(BAR * (0.35 + i * 0.22), function () {
              a.go = 0;
              sfx("boing", 0.6);
            });
            return a;
          });
          c.sh = 0;
          var h = c.hero(A[0] + 7.6, 0.05, A[1] - 6.4, -2.4);
          h.mode = "idle";
          Mdl.mood(h.g, "happy", "open");
          c.at(BAR * 1.15, function () {
            sfx("riser", 0.7);
            c.big = true;
          });
          c.at(BAR * 1.75, function () {
            c.big = false;
            h.mode = "victory";
            var g = c.pet("Unicorn_R", A[0], 1, A[1] - 3, Math.PI, 0.6);
            g.joy = true;
            c.neu = g;
            c.nt = 0;
            sfx("ult", 0.7);
            sfx("sparkle", 1);
            Cn.slam("REGENBOGEN!", "gold big", 1400);
            Vx.sparks(A[0], 4, A[1] - 5, 100, [0xff5a8a, 0xffd23a, 0x5ae87a, 0x5ab8ff], { speed: 14, up: 11, life: 1.2 });
            Vx.shock(A[0], A[1] - 8, 11, 0xff7ac8, 0.8);
            Vx.shake(0.3);
          });
        },
        upd: function (c, t, k, dt) {
          var A = c.A;
          c.p3.forEach(function (a, i) {
            if (a.go === undefined) return;
            a.go = Math.min(1, a.go + dt / 0.55);
            var q = IM.Fusion.PAD[i];
            var f = IM.Fusion.FUN[i];
            a.g.visible = a.go < 1;
            a.g.position.set(A[0] + lerp(q[0], f[0], a.go), lerp(0.3, f[1], a.go) + Math.sin(a.go * HP * 2) * 5, A[1] + lerp(q[1], f[2], a.go));
            a.g.rotation.x = -a.go * HP * 4;
            a.g.scale.setScalar(1.15 - a.go * 0.5);
            if (a.go >= 1 && !a.done) {
              a.done = true;
              c.sh = 1;
              sfx("coins", 0.5);
              Vx.sparks(A[0] + f[0], f[1], A[1] + f[2], 16, [0xff9ad8, 0xffffff, 0xffd23a], { speed: 6, up: 7, life: 0.7 });
            }
          });
          c.sh = c.big ? Math.min(1.6, c.sh + dt * 1.6) : Math.max(0, c.sh - dt * 2.4);
          IM.Fusion.wob(c.sh, t);
          c.m.r[0].rotation.z += dt * (2 + c.sh * 14);
          c.m.r[1].rotation.z -= dt * (2 + c.sh * 14);
          if (c.neu) {
            c.nt = Math.min(1, c.nt + dt / 0.7);
            c.neu.g.position.set(A[0], 0.35 + (1 - c.nt) * 1.4 + Math.sin(c.nt * HP * 2) * 4.4, A[1] - 3 - c.nt * 5.2);
            c.neu.g.scale.setScalar(0.6 + c.nt * 0.95);
            c.neu.g.rotation.y = Math.PI + (1 - c.nt) * 9;
          }
        },
        exit: function () {
          IM.Fusion.film = false;
          IM.Fusion.wob(0, 0);
        },
      });
    }

    // ==================================================================
    // FARBEN-PARTY - eine Farbe zählt, der Rest fällt weg
    // ==================================================================
    if (IM.Party) {
      shots.push({
        ch: "Farben-Party",
        when: function () {
          return !!IM.Party.stage;
        },
        dur: BAR * 3,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var D = IM.Party.D;
          var a = lerp(-1.98, -1.16, EASE.io(k)); // zwischen den Lautsprecher-Türmen bleiben
          var r = lerp(40, 31, EASE.io(k));
          p.set(D[0] + Math.cos(a) * r, D[1] + lerp(17, 15.5, EASE.io(k)), D[2] + Math.sin(a) * r);
          l.set(D[0], D[1] + lerp(3, 1.6, k), D[2]);
          o.fov = 54;
        },
        cap: { t: "🎨 Farben-Party", s: "Renn auf die <b>richtige Farbe</b> – der Rest fällt weg! Alle spielen zusammen." },
        say: "Schnell, schnell! Und bloß nicht runterschauen!",
        enter: function (c) {
          daytime(0.35);
          var f = IM.Party.show(30.55, 0, 0);
          c.f = f;
          var best = null;
          // der Held rennt quer über die Bühne auf ein gutes Feld
          f.plan.tiles[3].forEach(function (col, i) {
            if (col !== f.plan.want[3]) return;
            var x = ((i % f.N) + 0.5) * f.S - f.H;
            var z = (Math.floor(i / f.N) + 0.5) * f.S - f.H;
            var d = Math.abs(x) + Math.abs(z + 5);
            if (!best || d < best.d) best = { d: d, x: x, z: z };
          });
          c.to = best;
          var h = c.hero(f.D[0] + best.x - 13, f.D[1], f.D[2] + best.z - 6, Math.atan2(13, 6));
          h.mode = "run";
          Mdl.mood(h.g, "happy", "open");
          c.h = h;
          Cn.slam(f.col.n.toUpperCase() + "!", "big", 1300);
          sfx("gong", 0.7);
          c.at(2.5, function () {
            sfx("whoosh", 1);
            Vx.shake(0.35);
            h.mode = "victory";
          });
        },
        upd: function (c, t, k, dt) {
          IM.Party.show(30.55 + t, t + 3, dt);
          var q = Math.min(1, t / 1.5);
          c.h.g.position.set(c.f.D[0] + c.to.x - 13 * (1 - q), c.f.D[1] + (t > 2.5 ? Math.sin(Math.min(1, (t - 2.5) / 0.5) * Math.PI) * 0.28 : 0), c.f.D[2] + c.to.z - 6 * (1 - q));
          if (q >= 1 && t < 2.5) c.h.mode = "idle";
        },
        exit: function () {
          IM.Party.show(null);
        },
      });
    }

    // ==================================================================
    // HIMMELSRENNEN - auf Reittieren durch den Looping
    // ==================================================================
    if (IM.Race) {
      shots.push({
        ch: "Rennen",
        when: function () {
          return !!IM.Race._().st;
        },
        dur: BAR * 3,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var c = this._c;
          if (!c || !c.f) return;
          var f = c.f;
          if (!c.v) c.v = p.clone();
          var q = EASE.io(Math.min(1, k / 0.75));
          p.set(lerp(-160, -199, q), lerp(133, 142, q), lerp(-44, -63, q));
          l.copy(f.p).lerp(c.v.set(-190, 143, -16), lerp(0.15, 0.6, q));
          o.fov = 58;
        },
        cap: { t: "🏁 Himmelsrennen", s: "Auf deinem <b>Reittier</b> über die Regenbogenbahn – gegen Bots und echte Spieler!" },
        say: "Festhalten! Da vorne ist ein Looping!",
        enter: function (c) {
          daytime(0.35);
          this._c = c;
          c.s0 = IM.Race._().loop - 78;
          c.f = IM.Race.show(c.s0, 0, 0);
          sfx("go", 0.6);
          c.at(1.9, function () {
            sfx("bigwhoosh", 0.8);
          });
        },
        upd: function (c, t, k, dt) {
          c.f = IM.Race.show(c.s0 + t * 34, dt, t);
        },
        exit: function () {
          IM.Race.show(null);
        },
      });
    }

    // ==================================================================
    // WINTERZAUBER - nur in der Weihnachtszeit
    // ==================================================================
    if (IM.Winter) {
      shots.push({
        ch: "Winter",
        when: function () {
          return IM.Winter.on() && !!IM.Winter._().tree;
        },
        dur: BAR * 3,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var x = -94 + t * 15;
          var e = EASE.io(Math.max(0, Math.min(1, (k - 0.45) / 0.4)));
          p.set(x + lerp(19, 6, e), lerp(18, 7, e), lerp(103, 78, e));
          l.set(lerp(x + 6, -77, e), lerp(22, 11, e), lerp(82, 112, e));
          o.fov = 54;
        },
        cap: { t: "🎄 Winterzauber", s: "Der Schlitten wirft <b>Geschenke</b> ab. Unterm Baum liegt <b>jeden Tag</b> eins für dich!" },
        say: "Ho, ho, ho! Festhalten!",
        enter: function (c) {
          daytime(0.35);
          IM.Winter.film = true;
          c.s = IM.Winter.makeSled();
          sfx("schellen", 0.8);
          c.at(0.95, function () {
            sfx("schellen", 0.7);
          });
          c.at(1.9, function () {
            sfx("schellen", 0.6);
          });
          c.at(BAR * 1.9, function () {
            sfx("glocken", 1);
            Vx.sparks(-76, 20, 112, 60, [0xffd23a, 0xffffff, 0xff5a5a], { speed: 12, up: 9, life: 1.4 });
          });
        },
        upd: function (c, t, k, dt) {
          var x = -94 + t * 15;
          c.s.g.position.set(x, 21 + Math.sin(t * 1.4) * 1.2, 82);
          c.s.g.rotation.set(-Math.cos(t * 1.4) * 0.07, HP / 2, 0, "YXZ");
          IM.Winter.liven(c.s, dt, t);
          if (Math.random() < dt * 30) Vx.sparks(x - 5, 21, 82, 1, [0xffe9a0, 0xffffff], { speed: 2, up: 1, life: 0.9 });
        },
        exit: function (c) {
          IM.Winter.film = false;
          if (c.s) c.s.g.parent.remove(c.s.g);
        },
      });
    }

    // ==================================================================
    // TANZEN - Abendparty auf der Tanzfläche, Noten im Takt
    // ==================================================================
    var DP = S.SPOTS.dance;
    var DKA = 0.383; // danceA im Takt
    function party(c, front) {
      daytime(0.6);
      IM.Dance.wake();
      var L = [];
      function put(a, mode) {
        a.mode = mode || "danceA";
        a.speed = 0;
        L.push(a);
        return a;
      }
      var h = put(c.hero(DP[0], 0.62, DP[1] - 5 + (front || 0), HP));
      Mdl.mood(h.g, "happy", "grin");
      var br = put(bruno(c, DP[0] - 4.6, 0.62, DP[1] - 3.4, HP));
      Mdl.mood(br.g, "happy", "open");
      [["Rare", 4.8, -3.2], ["Legendary", -8.6, -1], ["Mythic", 9, -0.6]].forEach(function (q, i) {
        put(c.human(Mdl.hash("film" + [1, 3, 4][i]), q[0], {}, DP[0] + q[1], 0.62, DP[1] + q[2], HP));
      });
      [["Hamster", -2.4, -8.2], ["Penguin", 2.6, -8], ["Unicorn", 6.6, -7.4], ["Fox", -6.6, -7.2]].forEach(function (q) {
        c.pet(q[0], DP[0] + q[1], 0.62, DP[1] + q[2], HP, 1).joy = true;
      });
      c.party = function (t) {
        var b = A.beats();
        if (b === null) b = (t / BAR) * 4;
        L.forEach(function (a) {
          a.t = b * DKA;
        });
      };
      for (var i = 0; i < 7; i++)
        c.at(0.4 + i * 0.7, function () {
          Vx.firework(DP[0] - 24 + Math.random() * 48, 24 + Math.random() * 10, DP[1] + 26 + Math.random() * 10);
        });
    }
    shots.push({
      ch: "Tanzen",
      dur: BAR * 3.1,
      tr: "iris",
      level: 3,
      cam: function (k, t, o, p, l) {
        var a = lerp(-0.3, 0.14, EASE.io(k));
        p.set(DP[0] + Math.sin(a) * 19, lerp(11, 6, EASE.out(k)), DP[1] - Math.cos(a) * 18.5);
        l.set(DP[0] - 3.4, lerp(6.4, 5, k), DP[1]);
        o.fov = lerp(68, 62, EASE.out(k));
      },
      cap: { no: 15, t: "Tanz im Takt", s: touch ? "Tippe, wenn die Noten <b>unten ankommen</b>." : "Drücke <b>A S D</b>, wenn die Noten unten sind." },
      say: "Und auf der Tanzfläche geht die Party ab! Tippe im Takt.",
      sayO: BRUNO,
      enter: function (c) {
        party(c);
        var COL = ["#ff4a8a", "#ffd23a", "#3ad8ff"];
        var el = c.el(
          "cn-dnc",
          '<div class="dn-road"><div class="dn-in">' + COL.map(function (q) { return '<div class="dn-lane" style="--c:' + q + '"></div>'; }).join("") + '<div class="dn-notes"></div></div></div><div class="dn-pads">' +
            COL.map(function (q, i) { return '<div class="dn-pad" style="--c:' + q + '"><i>' + ["A", "S", "D"][i] + "</i></div>"; }).join("") + '</div><div class="dn-word"></div>'
        );
        var box = el.querySelector(".dn-notes");
        var pads = el.querySelectorAll(".dn-pad");
        var word = el.querySelector(".dn-word");
        c.notes = [];
        c.box = box;
        [0, 1, 2, 1, 0, 2, 1].forEach(function (l, i) {
          var T = BAR * (0.9 + i * 0.25);
          var n = root.document.createElement("div");
          n.className = "dn-n";
          n.style.cssText = "left:" + l * 33.333 + "%;--c:" + COL[l];
          n.innerHTML = "<i></i>";
          box.appendChild(n);
          c.notes.push({ e: n, T: T });
          c.at(i ? T - BAR * 0.22 : 0.3, function () {
            c.finger().tg = pads[l];
          });
          gun(c, pads[l], T);
          c.at(T, function () {
            n.className = "dn-n pop";
            pads[l].classList.remove("hit");
            void pads[l].offsetWidth;
            pads[l].classList.add("hit");
            word.textContent = i > 1 ? "PERFEKT x" + (i + 1) : "PERFEKT!";
            word.className = "dn-word q2";
            void word.offsetWidth;
            word.className = "dn-word q2 go";
            sfx("tick", 0.7);
          });
        });
      },
      upd: function (c, t) {
        c.party(t);
        var H = c.box.clientHeight;
        c.notes.forEach(function (n) {
          var q = clamp(1 - (n.T - t) / 1.25, 0, 1);
          n.e.style.opacity = q > 0 ? 1 : 0;
          n.e.style.transform = "translate3d(0," + (q * H).toFixed(1) + "px,0)";
        });
      },
      exit: function () {
        daytime(DAY);
      },
    });
    shots.push({
      dur: BAR * 2.4,
      tr: "wipe",
      letter: false,
      cam: function (k, t, o, p, l) {
        var a = 0.4 - k * 0.7;
        p.set(DP[0] + Math.sin(a) * 16, lerp(8, 5.4, k), DP[1] - 2.5 - Math.cos(a) * 16);
        l.set(DP[0], 4.6, DP[1] - 3);
        o.fov = lerp(66, 60, EASE.out(k));
      },
      cap: { t: "☰ Alles andere steckt hinter „Mehr“", s: "Zum Beispiel <b>🎒 Extras</b>: Pfeile zu jedem Ort, Glücksrad, Reittiere und Tänze.", mid: true },
      say: "Alles andere findest du unter Mehr. Bei Extras zeigt dir ein Pfeil jeden Ort.",
      sayO: BRUNO,
      enter: function (c) {
        party(c, -1);
        c.tap(c.hud("#moreBtn"), 1.2, null);
        sfx("fanfare", 0.6);
      },
      upd: function (c, t) {
        c.party(t);
      },
      exit: function () {
        daytime(DAY);
      },
    });

    // ==================================================================
    // LOS GEHT'S - endet genau an der Spieler-Kamera
    // ==================================================================
    // Zum Schluss ein schneller Zusammenschnitt: vier kurze Stücke, vier Worte
    [
      ["Grab dich nach unten", "GRABEN!"],
      ["Höhlen und Wächter", "MUTIG SEIN!"],
      ["Drei riesige", "KÄMPFEN!"],
      ["Himmelsinseln", "ENTDECKEN!"],
    ].forEach(function (q, i) {
      var from = shots.filter(function (z) {
        return z.cap && z.cap.t && z.cap.t.indexOf(q[0]) >= 0;
      })[0];
      if (!from) return;
      var cut = {};
      for (var key in from) cut[key] = from[key];
      cut.ch = cut.tr = cut.cap = cut.say = undefined;
      cut.dur = BAR * 0.75;
      cut.flash = "rgba(255,255,255,.95)";
      cut.flashMs = 220;
      cut.cam = function (k, t, o, pp, l) {
        // doppelt so schnell durch die alte Fahrt
        return from.cam.call(from, Math.min(1, (t * 2) / from.dur), Math.min(from.dur - 0.01, t * 2), o, pp, l);
      };
      cut.enter = function (c) {
        if (from.enter) from.enter.call(from, c);
        // Finger, Knöpfe und spätere Ereignisse gehören zur langen Fassung
        c.evs = [];
        c.at(0.05, function () {
          Cn.slam(q[1], "gold big", BAR * 650);
          sfx(i === 2 ? "mega" : "bigwhoosh", 0.6);
          Vx.shake(0.35);
        });
      };
      shots.push(cut);
    });
    shots.push({
      ch: "Los!",
      dur: BAR * 3,
      tr: "iris",
      level: 3,
      me: true,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        var pl = X.player.p;
        var cp = Math.cos(X.cam.pitch);
        var ex = pl.x + Math.sin(X.cam.yaw) * cp * X.cam.dist;
        var ey = pl.y + 4.6 + Math.sin(X.cam.pitch) * X.cam.dist;
        var ez = pl.z + Math.cos(X.cam.yaw) * cp * X.cam.dist;
        p.set(lerp(-130, ex, e), lerp(95, ey, e), lerp(210, ez, e));
        l.set(pl.x, pl.y + 4.6, pl.z);
        o.fov = lerp(60, 70, e);
        o.roll = lerp(-0.2, 0, e);
      },
      hand: 0,
      say: "Jetzt du! Folge dem gelben Pfeil. Viel Spaß!",
      sayO: BRUNO,
      enter: function (c) {
        c.at(0.35, function () {
          Cn.slam("LOS GEHT'S!", "gold big", BAR * 2100);
          sfx("fanfare");
          Vx.shake(0.4);
        });
        c.at(0.7, function () {
          Cn.caption({ t: esc(name) + ", jetzt du!", s: "Folge dem gelben Pfeil – er zeigt dir den ersten Schritt.", mid: true });
        });
        for (var i = 0; i < 8; i++)
          c.at(0.3 + i * 0.4, function () {
            Vx.firework(14 + (Math.random() - 0.5) * 60, 28 + Math.random() * 16, -10 + (Math.random() - 0.5) * 40);
          });
      },
    });
    return shots;
  };
  function doc_(id) {
    return root.document.getElementById(id);
  }
})(typeof window !== "undefined" ? window : globalThis);
