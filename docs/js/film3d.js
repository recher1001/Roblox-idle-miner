/*
  film3d.js - die Video-Anleitung (der große Film beim ersten Start)
  ==================================================================
  Opa Bruno schenkt dir seine Mine und zeigt dir alles. Bei jedem Schritt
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
    var lvY = -14; // Ebene 1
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
      var L = Mdl.lookFor(7, null, { miner: true, name: "Bruno" });
      L.hair = 0xf2efe6;
      L.hairStyle = "short";
      L.beard = 0xf6f3ea;
      L.skin = 0xf0c09a;
      L.shirt = 0xc8402f;
      L.pants = 0x2f5aa8;
      L.hatColor = 0xffc21a;
      L.pickaxe = false;
      L.face = { eye: "round", eyeColor: 0x3a7ab8, mouth: "smile", brow: 0xd8d4c8, blush: true, glasses: "none", stache: 0xf6f3ea, freckles: false };
      return c.actor(Mdl.human(L), x, y, z, face);
    }
    function hammy(c, x, y, z, face, s) {
      return c.pet("Hamster", x, y, z, face, s || 1.05);
    }
    // Erzbrocken mit Kristallen
    function oreRock(c, x, y, z, col, s) {
      var m = new Mdl.Merger();
      m.add("ball", 0, 1.1, 0, 3.6, 2.9, 3.0, 0x6d6276);
      m.add("ball", 1.2, 0.6, 0.7, 2.0, 1.7, 1.9, 0x5a5064);
      m.add("ball", -1.3, 0.5, 0.5, 1.8, 1.5, 1.8, 0x7b7084);
      [[-0.7, 2.4, 0.5, 0.35], [0.6, 2.6, 0.3, -0.3], [0, 2.1, 1.3, 0.05], [1.4, 1.6, 1.1, -0.8], [-1.6, 1.5, 0.9, 0.9], [-0.2, 2.9, -0.3, 0.1]].forEach(function (q, i) {
        m.add("cone", q[0], q[1], q[2], 0.62, 1.5 - (i % 3) * 0.25, 0.62, col, 0.25, 0, q[3], "gloss");
        m.add("cone", q[0], q[1], q[2], 0.4, 1.3 - (i % 3) * 0.25, 0.4, col, 0.25, 0.5, q[3], "glow");
      });
      var g = m.build();
      g.position.set(x, y, z);
      g.scale.setScalar(s || 1);
      c.add(g);
      return g;
    }
    function gemMesh(c, col, s) {
      var m = new THREE.Mesh(Vx.geo().octa, Vx.solid(col, { em: col, ei: 0.45, rough: 0.15, flat: true }));
      m.userData.fxMat = true;
      m.scale.setScalar(s);
      c.add(m);
      return m;
    }
    // Lore voller Erz
    function cart(c) {
      var m = new Mdl.Merger();
      m.add("rbox", 0, 1.15, 0, 3.4, 1.7, 2.5, 0x8a5a34);
      m.add("rbox", 0, 2.0, 0, 3.8, 0.35, 2.9, 0xffc22a, 0, 0, 0, "metal");
      m.add("rbox", 0, 0.4, 0, 3.6, 0.3, 2.6, 0x3a3a46, 0, 0, 0, "metal");
      [[-1.1, 1.2], [1.1, 1.2], [-1.1, -1.2], [1.1, -1.2]].forEach(function (w) {
        m.add("cyl", w[0], 0.42, w[1], 0.85, 0.3, 0.85, 0x2a2a34, HP / 2, 0, 0, "metal");
      });
      for (var i = 0; i < 13; i++) m.add("ball", Math.sin(i * 2.4) * 1.2, 2.25 + (i % 3) * 0.28, Math.cos(i * 1.7) * 0.8, 0.95, 0.9, 0.95, ORE[i % 4], i, i, 0, i % 2 ? "gloss" : "glow");
      return c.add(m.build());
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
        var e = EASE.io(k);
        var a = lerp(1.25, 0.3, e);
        var r = lerp(230, 60, EASE.out(k));
        p.set(14 + Math.sin(a) * r, lerp(130, 26, EASE.out(k)), 14 + Math.cos(a) * r);
        l.set(10, lerp(30, 6, e), 0);
        o.fov = lerp(78, 52, e);
        o.roll = lerp(0.24, 0, e);
      },
      enter: function (c) {
        sfx("bigwhoosh");
        c.at(BAR, function () {
          Cn.slam('<span class="lg">IDLE</span><span class="lg b">MINER</span>', "logo", BAR * 1700);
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
        c.say(b, "Meine Mine gehört jetzt dir!", 2.0, 1.4, BRUNO);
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
    // GELD VERDIENEN
    // ==================================================================
    shots.push({
      ch: "Abbauen",
      dur: BAR * 3,
      tr: "iris",
      trAt: [58, 52],
      cam: cam([10.5, lvY + 5.4, -16.5], [12.6, lvY + 4.6, -19.6], [13, lvY + 3.6, -31], [12.8, lvY + 3.8, -31], 60, 50, "out"),
      cap: { no: 2, t: "Bau Erz ab!", s: touch ? "<b>Tippe</b> eine Ebene an – jeder Schlag bringt Erz." : "<b>Klick</b> eine Ebene an – jeder Schlag bringt Erz." },
      say: "Tippe eine Ebene an. Jeder Schlag bringt Erz!",
      sayO: BRUNO,
      enter: function (c) {
        var h = c.hero(11, lvY + 0.1, -29.6, 1.15);
        Cn.hold(h.g, Vx.pickaxe(1), 0.62);
        Mdl.mood(h.g, null, "grin");
        var cols = [ORE[1], ORE[0], ORE[2]];
        c.rock = oreRock(c, 15.2, lvY + 0.1, -29.2, cols[0], 1);
        var pet = hammy(c, 8.2, lvY + 0.1, -27.6, 0.9, 0.9);
        pet.joy = true;
        c.fly = [];
        [0.75, 1.75, 2.75, 3.6, 4.45].forEach(function (t0, i) {
          if (t0 > BAR * 3 - 0.5) return;
          var big = i === 4;
          c.tap({ x: 15.2, y: lvY + 2.4, z: -28 }, t0, function () {
            h.play("slam", 0.62);
            sfx("whoosh", 0.8);
          });
          c.at(t0 + 0.27, function () {
            c.kick = 1;
            Vx.flare(14.6, lvY + 2.8, -28, big ? 11 : 6, { color: cols[i % 3], life: 0.22 });
            Vx.sparks(14.6, lvY + 2.8, -28.2, big ? 44 : 20, [cols[i % 3], 0xffffff], { speed: 12, up: 10, life: 0.8 });
            Vx.debris(15, lvY + 2.6, -28.6, big ? 16 : 6, { color: cols[i % 3], speed: 8, up: 13, size: 0.4, floor: lvY + 0.3, life: 1.3 });
            Vx.shake(big ? 0.8 : 0.35);
            sfx(big ? "boom" : "heavy", 0.75);
            if (big) Cn.slow(0.3, 0.45);
            for (var j = 0; j < 3; j++) {
              var m = gemMesh(c, cols[(i + j) % 3], 0.42);
              c.fly.push({ m: m, t: 0, d: j * 0.09, a: j * 2 });
            }
          });
        });
      },
      upd: function (c, t, k, dt) {
        c.kick = Math.max(0, (c.kick || 0) - dt * 5);
        c.rock.scale.set(1 + c.kick * 0.1, 1 - c.kick * 0.13, 1 + c.kick * 0.1);
        c.rock.rotation.z = Math.sin(t * 60) * 0.05 * c.kick;
        c.fly.forEach(function (f) {
          f.t += dt;
          var q = clamp((f.t - f.d) / 0.95, 0, 1);
          f.m.visible = q > 0 && q < 1;
          var e = EASE.in(q);
          f.m.position.set(lerp(15 + Math.sin(f.a) * q * 5, -7, e), lvY + 3 + Math.sin(q * HP) * 4, lerp(-28, -30, e));
          f.m.rotation.set(f.t * 6, f.t * 8, 0);
        });
      },
    });

    // Aufzug: Lore voller Erz, der Hamster sitzt oben drauf
    shots.push({
      ch: "Verkaufen",
      dur: BAR * 2.3,
      tr: "wipe",
      cam: function (k, t, o, p, l) {
        var y = this.cy || lvY;
        p.set(lerp(-1, 5, k), y + lerp(1.6, 4.4, k), lerp(-17.5, -15, k));
        l.set(-6.6, y + 2.6, -31);
        o.fov = lerp(46, 56, k);
        o.roll = lerp(-0.05, 0.04, k);
      },
      cap: { no: 3, t: "Der Aufzug holt es hoch", s: "Je besser der Aufzug, desto mehr Erz auf einmal." },
      say: "Der Aufzug bringt das Erz nach oben.",
      sayO: BRUNO,
      enter: function (c) {
        var g = new THREE.Group();
        var m = new Mdl.Merger();
        m.add("rbox", 0, 0, 0, 7.4, 0.5, 5.4, 0x8a5a34);
        m.add("rbox", 0, -0.32, 0, 7.8, 0.3, 5.8, 0x3a3a46, 0, 0, 0, "metal");
        [-3.4, 3.4].forEach(function (x) {
          m.add("rbox", x, 4, -2.4, 0.4, 8, 0.4, 0xffc22a, 0, 0, 0, "metal");
        });
        m.add("rbox", 0, 8, -2.4, 7.4, 0.5, 0.6, 0xffc22a, 0, 0, 0, "metal");
        [-2.6, 2.6].forEach(function (x) {
          m.add("ball2", x, 7.5, -2.1, 0.6, 0.6, 0.6, 0xffe9a0, 0, 0, 0, "glow");
          m.add("cyl", x, 48, -2.4, 0.12, 80, 0.12, 0x2a2a34, 0, 0, 0, "metal");
        });
        g.add(m.build());
        c.add(g);
        c.lift = g;
        c.cart = cart(c);
        c.cart.rotation.y = 0.35;
        c.pet1 = hammy(c, 0, 0, 0, 0.75, 1);
        c.pet1.joy = true;
        c.h = c.hero(0, 0, 0, 0.6);
        c.h.mode = "gWave";
        c.h.speed = 0.5;
        sfx("riser", 0.7);
        for (var i = 0; i < 8; i++)
          c.at(i * 0.45, function () {
            sfx("block", 0.25);
          });
        c.at(BAR * 1.95, function () {
          sfx("gong", 0.5);
          Vx.sparks(-7, 4, -30, 30, [0xffd34a, 0xffffff], { speed: 9, up: 10, life: 0.9 });
        });
      },
      upd: function (c, t, k) {
        var y = lerp(lvY + 0.3, 1.2, EASE.io(clamp(t / (BAR * 1.95), 0, 1)));
        this.cy = y;
        c.lift.position.set(-7, y, -31);
        c.cart.position.set(-8.2, y + 0.25, -30.6);
        c.cart.rotation.z = Math.sin(t * 9) * 0.012;
        c.pet1.g.position.set(-8.2, y + 3, -30.6);
        c.h.g.position.set(-4.9, y + 0.28, -30.2);
        c.h.t %= 1;
      },
    });

    // Händler: Geldregen
    shots.push({
      dur: BAR * 3,
      a: [-26.5, 3, -4.5],
      b: [-25, 6.6, -2],
      la: [-34.5, 5.4, -15],
      lb: [-37, 6.4, -20],
      ease: "io",
      fov: [52, 62],
      cap: { no: 4, t: "Der Händler zahlt dafür", s: "Mehr Erz = mehr 💵 Geld für deine Mine!" },
      say: "Oben kauft der Händler alles. Das gibt Geld!",
      sayO: BRUNO,
      enter: function (c) {
        var h = c.hero(-33, 0.05, -14, 0.62);
        h.mode = "cheer";
        Mdl.mood(h.g, "happy", "open");
        var ha = hammy(c, -29.6, 0.05, -13.2, 0.35);
        ha.joy = true;
        c.money([[0.2, 0], [BAR * 0.9, 1250], [BAR * 1.8, 48000], [BAR * 2.8, 1250000]]);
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

    // Upgrades: echter Knopf, Karte, dreimal tippen
    shots.push({
      ch: "Upgraden",
      dur: BAR * 3.3,
      tr: "wipe",
      letter: false,
      cam: cam([40, 20, 20], [26, 9, 8], [14, -3, -26], [13, -7, -30], 58, 60),
      cap: { no: 5, t: "Mach alles besser!", s: "Tippe auf <b>⬆️ Upgrades</b> – dann wird deine Mine schneller.", mid: true },
      say: "Mit dem Geld machst du alles besser. Tippe auf Upgrades!",
      sayO: BRUNO,
      enter: function (c) {
        var b = c.hud('#sidebar [data-arg="upgrades"]');
        c.tap(b, 1.15, function () {
          sfx("boing", 0.5);
          var d = c.el("cn-card", '<span class="ci">⛏️</span><div class="ct">Ebene 1<small>Erzwert <b class="lv">Lv 9</b></small></div><span class="cb">⬆️ Kaufen</span>');
          c.card = d;
          c.btn = d.querySelector(".cb");
        });
        [2.35, 3.2, 4.05].forEach(function (t, i) {
          c.tap(
            function () {
              return c.btn;
            },
            t,
            function () {
              c.btn.classList.add("cn-press");
              setTimeout(function () {
                if (c.btn) c.btn.classList.remove("cn-press");
              }, 150);
              c.card.querySelector(".lv").textContent = "Lv " + [10, 25, 50][i];
              var x = [14, -7, 30][i];
              Vx.column(x, 0, [-27, -34, -24][i], 1.7, 34, { color: [0x4fd8ff, 0x7aff7a, 0xffc83a][i], core: 0xffffff, life: 1.1, op: 0.6 });
              Vx.sparks(x, 2, -24, 30, [0xffd34a, 0x7aff7a, 0xffffff], { speed: 8, up: 22, life: 1.1, gravity: 5 });
              Vx.flare(x, 5, -24, 20 + i * 8, { color: 0xffe28a, life: 0.35 });
              Vx.shake(0.25 + i * 0.15);
              sfx("sparkle");
              sfx("coins", 0.5);
            }
          );
        });
        c.at(4.5, function () {
          Cn.slam("DOPPELT SO SCHNELL!", "up", 900);
          sfx("fanfare", 0.6);
        });
        c.noFinger(4.7);
      },
    });

    // Neue Ebene: Bohrfahrt in die Tiefe, die Bretter fliegen weg
    shots.push({
      dur: BAR * 2.4,
      flash: "rgba(255,190,80,.9)",
      cam: function (k, t, o, p, l) {
        var T1 = BAR * 0.95;
        if (t < T1) {
          var e = EASE.io(clamp(t / T1, 0, 1));
          p.set(lerp(24, 19, e), lerp(9, lvY * 2 + 6, e), lerp(0, -15, e));
          l.set(14, lerp(0, lvY * 2 + 3, e), -32);
          o.fov = lerp(70, 56, e);
          o.roll = (1 - e) * 0.14;
        } else {
          var f = EASE.out((t - T1) / (BAR * 2.4 - T1));
          p.set(lerp(9, 13, f), lvY + lerp(3.2, 6.4, f), lerp(-20.5, -14.5, f));
          l.set(lerp(12, 13.5, f), lvY + 3.4, -31);
          o.fov = lerp(66, 56, f);
        }
      },
      cap: { t: "Grab immer tiefer", s: "Neue Ebenen bringen <b>viel mehr</b> Geld." },
      enter: function (c) {
        var T1 = BAR * 0.95;
        Cn.lines(true, "rgba(255,230,170,.9)");
        sfx("riser", 0.7);
        [0.5, 0.75].forEach(function (q) {
          c.at(T1 * q, function () {
            Vx.shake(0.45);
            Vx.debris(14, lvY * 2 + 3, -28, 7, { color: 0x9a6a3a, speed: 9, up: 10, floor: lvY * 2, life: 1 });
            sfx("heavy");
          });
        });
        c.at(T1, function () {
          Cn.lines(false);
          Cn.flash("#ffe2a0", 420);
          var men = [[8.4, -28.4, 0.7], [18.6, -28.2, -0.7], [13.4, -31.4, 0]];
          men.forEach(function (q, i) {
            var a = c.human(Mdl.hash("tief" + i), null, { miner: true }, q[0], lvY + 0.1, q[1], q[2]);
            a.mode = "dig";
            a.speed = 1.3;
            a.t = i * 0.7;
            oreRock(c, q[0] + Math.sin(q[2]) * 3.2, lvY + 0.1, q[1] + Math.cos(q[2]) * 2.6, ORE[[2, 1, 3][i]], 0.72);
          });
          hammy(c, 13.4, lvY + 0.1, -25.2, 0, 1).joy = true;
          Vx.explosion(14, lvY + 3, -34, 5, 0xb06bff, { air: true });
          Vx.debris(14, lvY + 3, -28, 20, { color: 0x9a6a3a, speed: 13, up: 18, floor: lvY + 0.3 });
          Vx.sparks(14, lvY + 5, -29, 60, [0xb06bff, 0x4fd8ff, 0xffd34a], { speed: 14, up: 12, life: 1.4 });
          Vx.shake(0.9);
          Cn.slam("NEUE EBENE!", "gold big", 1500);
          sfx("boom");
          sfx("fanfare", 0.7);
        });
      },
    });

    // ==================================================================
    // MANAGER
    // ==================================================================
    var RAR = ["Common", "Rare", "Epic", "Legendary", "Mythic"];
    shots.push({
      ch: "Manager",
      dur: BAR * 3.4,
      tr: "iris",
      cam: function (k, t, o, p, l) {
        var T1 = BAR * 1.7;
        if (t < T1) {
          var e = EASE.io(t / T1);
          p.set(lerp(-17, 6, e), lerp(3.2, 4.4, e), lerp(92.5, 93, e));
          l.set(lerp(-7, 5, e), 4, 80);
          o.fov = lerp(58, 50, e);
        } else {
          var f = EASE.out((t - T1) / (BAR * 1.7));
          p.set(lerp(9, 3, f), lerp(3, 4.2, f), lerp(90.5, 96, f));
          l.set(lerp(5.8, 5, f), 4.4, 82);
          o.fov = lerp(44, 56, f);
        }
      },
      cap: { no: 6, t: "Kauf Manager am Laufband", s: "Sie arbeiten <b>ganz von allein</b> – sogar wenn du offline bist!" },
      say: "Kauf Manager! Sie arbeiten auch, wenn du schläfst.",
      sayO: BRUNO,
      exit: function () {
        W.hideMarket = false;
      },
      enter: function (c) {
        W.hideMarket = true;
        c.row = RAR.map(function (r, i) {
          return c.human(Mdl.hash("film" + i), r, {}, -14 + i * 6.5, 0.35, 80, 0);
        });
        RAR.forEach(function (r, i) {
          var d = F.rarityDef(r);
          c.at(0.12 + i * BAR * 0.32, function () {
            var a = c.row[i];
            var cc = d ? K.parseCol(d.Color) : 0xffffff;
            Vx.column(a.g.position.x, 1.2, 78.6, 1.7, 15, { color: cc, core: cc, life: 0.9, op: 0.45 });
            Vx.flare(a.g.position.x, 5, 80.5, 12, { color: cc, life: 0.4 });
            Cn.slam(esc(d ? d.Name : r).toUpperCase(), "rar", 400);
            K.slamVar("--sc", d ? d.Color : "#fff");
            a.play("gHop", 0.9);
            Vx.shake(0.2 + i * 0.08);
            sfx(i === 4 ? "ult" : "heavy", 0.6);
          });
        });
        var T1 = BAR * 1.7;
        c.at(T1, function () {
          Cn.slam("");
          c.h = c.hero(1.2, 0.05, 86.4, 2.45);
          var d = c.el("cn-card low", '<span class="ci">👔</span><div class="ct">Legendärer Manager<small>arbeitet <b>rund um die Uhr</b></small></div><span class="cb">💵 Kaufen</span>');
          c.btn = d.querySelector(".cb");
          c.card = d;
        });
        c.tap(
          function () {
            return c.btn;
          },
          T1 + 1.0,
          function () {
            c.btn.classList.add("cn-press");
            c.bought = 0.0001;
            var a = c.row[3];
            Vx.column(a.g.position.x, 1, 80, 2.6, 22, { color: 0xffbe00, core: 0xffffff, life: 1.3 });
            Vx.sparks(a.g.position.x, 4, 80.5, 46, [0xffd34a, 0xffffff], { speed: 12, up: 14, life: 1.2 });
            Vx.shock(a.g.position.x, 81, 10, 0xffbe00, 0.6);
            sfx("fanfare");
            sfx("crowd", 0.6);
            c.h.mode = "cheer";
          }
        );
        c.at(T1 + 1.25, function () {
          if (c.card) c.card.style.display = "none";
        });
        c.noFinger(T1 + 1.2);
        c.at(T1 + 1.75, function () {
          c.h.g.rotation.y = 0.35;
          c.h.mode = "gFlex";
          c.h.speed = 0.5;
        });
      },
      upd: function (c, t, k, dt) {
        if (c.h && c.h.mode === "gFlex") c.h.t %= 1;
        if (c.bought) {
          // Sprung vom Band zum Spieler
          c.bought += dt;
          var q = clamp(c.bought / 0.7, 0, 1);
          var a = c.row[3];
          a.g.position.set(lerp(5.5, 6.2, q), 0.35 * (1 - q) + 0.05 + Math.sin(q * HP) * 3.4, lerp(80, 86.2, q));
          a.mode = q < 1 ? "jump" : "victory";
          if (q >= 1 && !c.landed) {
            c.landed = 1;
            Vx.shock(6.2, 86.2, 7, 0xffd24a, 0.5);
            Vx.shake(0.35);
            sfx("punch");
          }
        }
      },
    });

    // Diebe: nachts schleicht einer davon, du holst ihn dir zurück
    shots.push({
      dur: BAR * 3.1,
      flash: "#140a30",
      flashMs: 500,
      cam: function (k, t, o, p, l) {
        var T1 = BAR * 1.35;
        var x = this.tx === undefined ? 0 : this.tx;
        if (t < T1) {
          p.set(x + lerp(7, 9, k), 3.4, 72);
          l.set(x + 1, 4.2, 60);
          o.fov = 48;
          o.roll = -0.05;
        } else {
          var e = clamp((t - T1) / (BAR * 1.75), 0, 1);
          p.set(x + lerp(-9, -3, e), lerp(2.4, 4, e), lerp(70, 73, e));
          l.set(x + 1.5, 4.2, 60);
          o.fov = lerp(60, 50, e);
          o.roll = 0.05 * (1 - e);
        }
      },
      cap: { t: "🥷 Achtung, Diebe!", s: "Andere können deine Manager klauen – <b>hol sie dir zurück!</b>" },
      say: "Aber pass auf! Diebe wollen deine Manager klauen.",
      sayO: BRUNO,
      enter: function (c, s) {
        s.tx = -14;
        Vx.dark(0.5, 0.3);
        var L = Mdl.lookFor(99, "Common", {});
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
        var th = c.actor(Mdl.human(L), -14, 0.05, 60, HP / 2);
        th.mode = "sneak";
        c.th = th;
        // der Geklaute liegt oben auf den Händen
        var v = c.human(Mdl.hash("film1"), "Rare", {}, -14, 6.6, 60, 0);
        v.mode = "float";
        Mdl.mood(v.g, "big", "open", "sad");
        c.v = v;
        sfx("dark", 0.6);
        c.say(v, "Hilfe!", 0.6, 1.3, false);
        c.at(BAR * 1.3, function () {
          c.h = c.hero(s.tx - 14, 0.05, 60, HP / 2);
          c.h.mode = "run";
          c.h.speed = 1.5;
          Mdl.mood(c.h.g, null, "open", "angry");
          c.say(c.h, "Halt, stehen bleiben!", 0.05 + BAR * 1.3, 1.1, false);
          th.mode = "carry";
          th.speed = 1.4;
          sfx("riser", 0.6);
          A.level(3);
        });
        c.at(BAR * 2.15, function () {
          // Sprungtritt in Zeitlupe
          c.hit = 0.0001;
          Cn.slow(0.22, 0.75);
          c.h.play("slam", 0.7);
          Vx.flare(c.th.g.position.x, 4, 60.6, 15, { color: 0xffc83a, life: 0.35 });
          Vx.sparks(c.th.g.position.x, 4, 60.6, 40, [0xffffff, 0xffc83a], { speed: 16, up: 8 });
          Vx.shake(0.8);
          sfx("mega");
          sfx("punch");
          Cn.slam("POW!", "gold big", 620);
        });
      },
      upd: function (c, t, k, dt) {
        var P = c.th.g.position;
        var fast = t > BAR * 1.3;
        if (!c.hit) {
          P.x += dt * (fast ? 11 : 4.4);
          c.v.g.position.set(P.x, 6.7 + Math.abs(Math.sin(t * (fast ? 12 : 5))) * 0.25, 60);
          c.v.g.rotation.set(0, 0, HP / 2 - 0.1);
          c.v.g.position.x += 2.6;
          if (c.h) c.h.g.position.x += dt * 21.5;
          if (c.h && c.h.g.position.x > P.x - 2.4) c.h.g.position.x = P.x - 2.4;
        } else {
          c.hit += dt;
          var f = c.hit;
          P.x += dt * 13;
          P.y = 0.05 + Math.max(0, f * 14 - f * f * 15);
          c.th.g.rotation.x = -Math.min(1.5, f * 7);
          c.th.mode = "tumble";
          // Manager landet auf den Füßen
          var q = clamp(f / 0.75, 0, 1);
          var x0 = c.h.g.position.x;
          c.v.g.rotation.set(0, lerp(0, 0.4, q), (HP / 2 - 0.1) * (1 - q));
          c.v.g.position.set(lerp(c.v.g.position.x, x0 + 3.6, Math.min(1, dt * 6)), lerp(6.7, 0.05, EASE.in(q)), 60.4);
          if (q >= 1 && !c.done) {
            c.done = 1;
            c.v.mode = "victory";
            Mdl.mood(c.v.g, "happy", "grin");
            c.h.mode = "cheer";
            c.h.g.rotation.y = 0.35;
            Mdl.mood(c.h.g, "happy", "grin");
            Vx.dark(0, 0.6);
            Vx.sparks(x0 + 2, 6, 60.5, 40, [0xffd34a, 0x7aff7a, 0xffffff], { speed: 9, up: 12, life: 1.2 });
            sfx("fanfare", 0.8);
          }
        }
        var want = c.hit ? c.h.g.position.x + 1.6 : P.x;
        this.tx += (want - this.tx) * Math.min(1, dt * 10);
      },
      exit: function () {
        Vx.dark(0, 0);
      },
    });

    // ==================================================================
    // SAMMELN
    // ==================================================================
    shots.push({
      ch: "Sammeln",
      dur: BAR * 3,
      tr: "fade",
      cam: function (k, t, o, p, l) {
        var i = Math.min(2, Math.floor(t / BAR));
        var kk = t / BAR - i;
        var a = [-0.5, 0.45, 0][i] + kk * 0.35 * (i % 2 ? -1 : 1);
        var r = lerp(17, 12.5, EASE.out(kk));
        p.set(Math.sin(a) * r, STAGE_Y + [2.2, 6, 3.5][i], Math.cos(a) * r);
        l.set(0, STAGE_Y + 4.2, 0);
        o.fov = lerp(58, 46, EASE.out(kk));
        o.roll = [0.06, -0.06, 0][i];
      },
      cap: { no: 7, t: "Finde geheime Brainrots", s: "Mega selten – und sie bringen <b>riesige</b> Boni!" },
      say: "Ganz selten findest du geheime Brainrots!",
      sayO: BRUNO,
      enter: function (c) {
        c.stage(0xb040ff, 0x3a0aff);
        var ids = ["Tralalero", "TungSahur", "StrawberryElephant"].map(function (id) {
          return F.brainrotDef(id) ? id : null;
        });
        IM.Config.Brainrots.List.forEach(function (b) {
          var j = ids.indexOf(null);
          if (j >= 0 && ids.indexOf(b.Id) < 0) ids[j] = b.Id;
        });
        c.bs = ids.map(function (id, i) {
          var a = c.actor(Mdl.brainrot(id, {}), 0, STAGE_Y, 0, 0);
          a.brain = true;
          a.g.visible = false;
          a.g.scale.setScalar(1.15);
          c.at(i * BAR + 0.02, function () {
            c.bs.forEach(function (x) {
              x.g.visible = x === a;
            });
            var d = F.brainrotDef(id);
            var col = [0xb040ff, 0xffb020, 0xff3a7a][i];
            c.stageU.uC.value.set(col);
            Vx.flare(0, STAGE_Y + 4, -3, 46, { color: col, life: 0.5 });
            Vx.shock(0, 0, 9, 0xffffff, 0.5, STAGE_Y + 0.1);
            Cn.slam(esc(d ? d.Name : id), "brain", BAR * 800);
            if (i) Cn.flash("rgba(255,255,255,.9)", 240);
            Vx.shake(0.6);
            sfx("heavy");
          });
          return a;
        });
      },
      upd: function (c, t) {
        c.bs.forEach(function (a, i) {
          var kk = (t - i * BAR) / 0.3;
          a.g.position.y = STAGE_Y + (kk < 1 && kk > 0 ? (1 - kk) * 7 : Math.abs(Math.sin(t * 6.6)) * 0.35);
          a.g.rotation.y = Math.sin(t * 2) * 0.35;
        });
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
    // REBIRTH
    // ==================================================================
    shots.push({
      ch: "Rebirth",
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
      cap: { no: 9, t: "Mach einen Rebirth ⭐", s: "Du startest neu – aber <b>für immer viel stärker</b>.", mid: true },
      say: "Mit einem Rebirth fängst du neu an und bist viel stärker!",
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
      cap: { no: 10, t: "Kämpfe in der Arena!", s: "Gegen Manager, Bosse – und <b>echte Spieler</b>." },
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
    // Tanzparty
    shots.push({
      dur: BAR * 2.3,
      tr: "wipe",
      letter: false,
      cam: function (k, t, o, p, l) {
        var a = -0.32 + k * 0.64;
        p.set(-26 + Math.sin(a) * 17.5, lerp(7, 5, k), 41 + Math.cos(a) * 17.5);
        l.set(-26, 3.9, 40);
        o.fov = lerp(60, 52, EASE.out(k));
      },
      cap: { t: "🎒 Alles findest du unter „Extras“", s: "Glücksrad, Reittiere, Tänze, Erfolge und Pfeile zu jedem Ort.", mid: true },
      enter: function (c) {
        var b = c.hud('#sidebar [data-arg="extras"]');
        c.tap(b, 1.1, null);
        var h = c.hero(-26, 0.05, 43, 0);
        var br = bruno(c, -31, 0.05, 41.4, 0.1);
        Mdl.mood(h.g, "happy", "grin");
        Mdl.mood(br.g, "happy", "open");
        h.mode = br.mode = "danceA";
        [["Rare", 5, 112.4], ["Legendary", -9.6, 110], ["Mythic", 9.6, 110]].forEach(function (q, i) {
          var m = c.human(Mdl.hash("film" + [1, 3, 4][i]), q[0], {}, q[1] - 26, 0.05, q[2] - 71, 0);
          m.mode = "danceA";
          m.t = h.t;
        });
        br.t = h.t;
        [["Hamster", -2.5, 116.4], ["Penguin", 2.7, 116.2], ["Unicorn", 7.4, 114.6], ["Fox", -7.4, 114.6]].forEach(function (q) {
          c.pet(q[0], q[1] - 26, 0.05, q[2] - 71, 0, 1).joy = true;
        });
        for (var i = 0; i < 7; i++)
          c.at(0.2 + i * 0.5, function () {
            Vx.firework(-46 + Math.random() * 40, 15 + Math.random() * 9, 14 + Math.random() * 8);
          });
        sfx("fanfare", 0.7);
      },
    });

    // ==================================================================
    // LOS GEHT'S - endet genau an der Spieler-Kamera
    // ==================================================================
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
