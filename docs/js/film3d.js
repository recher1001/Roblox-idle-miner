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
      var L = IM.Story.brunoLook();
      return c.actor(Mdl.human(L), x, y, z, face);
    }
    function hammy(c, x, y, z, face, s) {
      return c.pet("Hamster", x, y, z, face, s || 1.05);
    }
    // Erzbrocken mit Kristallen
    function oreRock(c, x, y, z, col, s) {
      if (IM.Assets && IM.Assets.has("erzStein")) {
        var eg = new THREE.Group();
        var fels = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
        var kri = Vx.solid(col, { em: col, ei: 0.14, rough: 0.12, metal: 0.05 });
        kri.vertexColors = true;
        [["std", fels], ["metal", kri]].forEach(function (q) {
          var em = new THREE.Mesh(IM.Assets.geo(THREE, "erzStein", q[0]), q[1]);
          em.castShadow = em.receiveShadow = true;
          em.userData.fxMat = true;
          eg.add(em);
        });
        eg.position.set(x, y, z);
        eg.scale.setScalar((s || 1) * 0.86);
        c.add(eg);
        return eg;
      }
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
      var m = Vx.lump(col, { kind: col === 0xffd23a || col === ORE[0] ? "gold" : "gem" });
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

    // Basen-Straße: Manager klauen und nach Hause rennen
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
        cap: { t: "🏘️ Die Basen-Straße", s: "Klau <b>Manager</b> aus fremden Basen und renn nach Hause!" },
        say: "Hier wohnen alle Spieler. Aber pass auf deine Manager auf!",
        sayO: BRUNO,
        lines: "rgba(255,255,255,.35)",
        enter: function (c) {
          var sh = this;
          sh.x = 122;
          var h = c.hero(122, 0.05, 62, -HP / 2);
          h.mode = "carry";
          Mdl.mood(h.g, "big", "grin");
          var m = c.human(Mdl.hash("film4"), "Legendary", {}, 0, 0, 0, 0);
          h.g.add(m.g);
          m.g.position.set(2.6, 7.7, 0);
          m.g.rotation.set(0, 0, HP / 2);
          m.g.scale.setScalar(0.85);
          Mdl.mood(m.g, "big", "open");
          var d = c.actor(Mdl.human(IM.Brawl.rivalLook(1)), 134, 0.05, 62.6, -HP / 2);
          d.mode = "run";
          Mdl.mood(d.g, null, "open", "angry");
          c.h = h;
          c.d = d;
          sfx("whoosh", 0.6);
          c.at(BAR * 0.8, function () {
            sfx("gong", 0.6);
            c.say(d, "Halt! Dieb!", 0, 1.6);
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
    // GOLDADER - das Hack-Spiel: tippen, wenn der Ring passt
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

    (function () {
      var vx = 10.5;
      var spot = { x: vx, y: lvY + 4.4, z: -36.6, floor: lvY + 0.1 };
      var HIT = [BAR * 1.25, BAR * 1.75, BAR * 2.25];
      var END = BAR * 2.42;
      shots.push({
        ch: "Goldader",
        dur: BAR * 3.5,
        tr: "wipe",
        level: 2,
        cam: function (k, t, o, p, l) {
          var a = EASE.out(clamp(t / (BAR * 0.95), 0, 1));
          var b = EASE.io(clamp((t - END) / 0.9, 0, 1));
          p.set(lerp(lerp(vx + 1, vx + 5.4, a), vx + 2.6, b), lvY + lerp(lerp(4.6, 5.8, a), 4.6, b), lerp(lerp(-31.5, -26.4, a), -26.2, b));
          l.set(lerp(vx, vx - 0.7, a), lvY + lerp(lerp(4.4, 4.0, a), 3.7, b), -36);
          o.fov = lerp(lerp(40, 56, a), 50, b);
        },
        cap: { no: 12, t: "Finde die Goldader", s: (touch ? "Tippe" : "Klicke") + " genau dann, wenn der <b>Ring passt</b>!" },
        say: "Glitzert es in der Mine? Eine Goldader! Triff sie genau im richtigen Moment.",
        sayO: BRUNO,
        enter: function (c) {
          var v = IM.Play.model("goldVein");
          v.scale.setScalar(0.92);
          v.position.set(vx, lvY + 4.2, -38.1);
          c.add(v);
          c.v = v;
          c.bump = 0;
          var h = c.hero(vx - 1.2, lvY + 0.05, -34.9, HP - 0.28);
          Cn.hold(h.g, Vx.pickaxe(1), 0.6);
          h.mode = "dig";
          c.h = h;
          var pet = hammy(c, vx - 5.4, lvY + 0.05, -32.6, 2.4);
          c.ring = ringGame(c, HIT, spot, 0xffc22a, function (i) {
            c.bump = 1;
            v.scale.setScalar(0.92 - i * 0.05);
            pet.joy = true;
          });
          sfx("sparkle", 0.8);
          for (var i = 0; i < 9; i++)
            c.at(i * 0.27, function () {
              Vx.sparks(vx + (Math.random() - 0.5) * 6, lvY + 2.6 + Math.random() * 3.6, -36.4, 3, [0xffe07a, 0xffffff], { speed: 2, up: 3, life: 0.8 });
            });
          c.at(END, function () {
            v.visible = false;
            h.done = true;
            h.speed = 1;
            h.t = 0;
            h.mode = "victory";
            h.g.rotation.y = 0.3;
            Mdl.mood(h.g, "happy", "grin");
            c.noFinger(END);
            Vx.debris(vx, lvY + 4.4, -36.6, 26, { color: 0xffc22a, em: 0xffa000, ei: 0.4, size: 0.75, speed: 14, up: 19, floor: lvY + 0.1, life: 1.8 });
            Vx.sparks(vx, lvY + 4.6, -36.2, 60, [0xffffff, 0xffd23a, 0xff9a1a], { speed: 16, up: 11, life: 1.2 });
            Vx.shock(vx, -36.4, 12, 0xffd23a, 0.7, lvY + 0.12);
            Vx.shake(0.75);
            Cn.slam("GOLD!", "gold big", 1500);
            sfx("boom", 0.8);
            sfx("fanfare", 0.8);
          });
        },
        upd: function (c, t, k, dt) {
          c.ring(t);
          c.bump = Math.max(0, c.bump - dt * 5);
          c.v.position.x = vx + Math.sin(t * 70) * 0.1 * c.bump;
          if (!c.h.done) swing(c.h, HIT, t);
        },
      });
    })();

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
      cap: { no: 13, t: "Ab durchs Portal!", s: "Es steht gleich neben dem Startplatz." },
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
    // ABENTEUER - das Reise-Tor und die drei Gebiete.
    // Die Gebiete sind fertige Bilder aus dem Spiel mit langsamer Fahrt:
    // so muss der Film sie nicht erst bauen und ruckelt nirgends.
    // ==================================================================
    if (IM.Zones && IM.Zones.GATE) {
      var ZG = IM.Zones.GATE;
      var LAND = [
        { id: "tal", t: "🥷 Das Rivalental", s: "Hier wohnen die <b>stärksten Rivalen</b> mit den besten Managern.", say: "Im Rivalental wohnen die stärksten Rivalen!", a: [1.2, -3, 1], b: [1.08, 3, -1] },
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
          cap: { no: 14, t: "Finde den Sonnenstein!", s: "Jedes Kapitel bringt dir einen Splitter – immer nur <b>ein Ziel</b> und nie Zeitdruck." },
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
      cap: { no: 15, t: "Zieh an, was du willst", s: "Hüte, Flügel, Brillen am <b>Kleiderschrank</b> – alle sehen deinen Look!", mid: true },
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
      cap: { no: 16, t: "Tanz im Takt", s: touch ? "Tippe, wenn die Noten <b>unten ankommen</b>." : "Drücke <b>A S D</b>, wenn die Noten unten sind." },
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
      cap: { t: "🎒 Alles findest du unter „Extras“", s: "Pfeile zu jedem Ort, Glücksrad, Reittiere, Tänze und Erfolge.", mid: true },
      say: "Alle Orte findest du unter Extras. Der Pfeil zeigt dir den Weg.",
      sayO: BRUNO,
      enter: function (c) {
        party(c, -1);
        c.tap(c.hud('#sidebar [data-arg="extras"]'), 1.2, null);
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
      ["Bau Erz ab!", "GRABEN!"],
      ["Basen-Straße", "KLAUEN!"],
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
