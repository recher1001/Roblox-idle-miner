/*
  fusion.js - Pets verschmelzen an der Zaubermaschine
  ===================================================
  Drei gleiche Pets werden ein goldenes (doppelter Bonus), drei goldene ein
  Regenbogen-Pet (fünffacher Bonus). Die Maschine steht neben dem Eierstand;
  verschmelzen geht auch im Pets-Menü. Regeln: G.fusePets (game.js).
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
  var esc = U.h.esc;
  var doc = root.document;
  var Fu = {};
  IM.Fusion = Fu;
  var AT = [66, 105]; // schaut zur Straße (-z)
  var X = null;
  var T = null;
  var m = null; // { g, body, r1, r2 }
  var sc = null; // laufende Szene
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }

  /** was sich verschmelzen lässt, das Stärkste zuerst */
  Fu.list = function () {
    if (!G.data) return [];
    var n = {};
    G.data.Pets.forEach(function (p) {
      n[p.Pet] = (n[p.Pet] || 0) + 1;
    });
    return Object.keys(n)
      .map(function (id) {
        return { id: id, n: n[id], def: F.petDef(id) };
      })
      .filter(function (q) {
        return q.def && (q.def.Tier || 0) < 2 && q.n >= 2;
      })
      .sort(function (a, b) {
        return (b.n >= 3) - (a.n >= 3) || b.def.Multiplier - a.def.Multiplier;
      });
  };
  Fu.ready = function () {
    return Fu.list().reduce(function (s, q) {
      return s + Math.floor(q.n / 3);
    }, 0);
  };
  function next(def) {
    return F.petDef((def.Base || def.Id) + F.PET_TIERS[(def.Tier || 0) + 1].Suffix);
  }
  function petBox(def, cls) {
    return '<span class="fu-pet t' + (def.Tier || 0) + (cls || "") + '">' + U.bild("pet:" + def.Id, def.Icon) + "<b>" + F.formatPetMultiplier(def.Multiplier) + "</b></span>";
  }
  Fu.open = function () {
    var L = Fu.list();
    var all = Fu.ready();
    var h = '<div class="popup fu-win" style="--rc:#b35cff"><h2>✨ Pets verschmelzen</h2><p>Drei <b>gleiche</b> Pets werden ein <b style="color:#c97400">goldenes</b>: doppelter Bonus!<br>Drei goldene werden ein <b class="fu-rb">Regenbogen-Pet</b>: fünffacher Bonus!</p>';
    if (!L.length) h += '<p class="note">Du hast noch keine zwei gleichen Pets. Öffne ein paar Eier!</p>';
    h += '<div class="fu-list">';
    L.forEach(function (q) {
      var to = next(q.def);
      var ok = q.n >= 3;
      h += '<div class="fu-row' + (ok ? " ok" : "") + '">' + petBox(q.def) + '<span class="fu-n">' + Math.min(q.n, 99) + " / 3</span><i>➜</i>" + petBox(to, ok ? "" : " dim") + '<span class="fu-nm">' + esc(to.Name) + "</span>" + U.h.btn("btn-green btn-small", ok ? "✨ Los!" : "Noch 1", "fuse", q.id, null, null, !ok) + "</div>";
    });
    h += '</div><div class="btns">' + (all > 1 ? U.h.btn("btn-gold", "✨ Alle " + all + " verschmelzen", "fuseAll") : "") + U.h.btn("btn-blue", "Fertig", "popupClose") + "</div></div>";
    U.popup(h);
  };
  function count(n) {
    E.count("fuse", n);
    IM.Progress.addCounter("Fuse", n);
    E.xp(4 * n);
  }
  function win(from, neu) {
    var def = F.petDef(neu.Pet);
    var o = F.petDef(from);
    U.popup(
      '<div class="popup fu-win fu-done t' + def.Tier + '" style="--rc:' + F.PET_TIERS[def.Tier].Color + '"><h2>✨ ' + esc(def.Name) + '!</h2><div class="fu-big"><span class="rays"></span>' + U.bild("pet:" + def.Id, def.Icon) + "</div><p>Bonus <s>" + F.formatPetMultiplier(o.Multiplier) + "</s> ➜ <b>" + F.formatPetMultiplier(def.Multiplier) + "</b>" + (neu.Equipped ? "<br>✅ läuft schon mit dir mit" : "") + '</p><div class="btns">' +
        U.h.btn("btn-green btn-big", "Super!", "popupClose") + (Fu.ready() ? U.h.btn("btn-gold btn-big", "✨ Weiter", "fuseOpen") : "") + "</div></div>"
    );
    U.confetti(def.Tier > 1 ? 140 : 70);
    sfx(def.Tier > 1 ? "fanfare" : "sparkle", 0.9);
  }
  Fu.fuse = function (id) {
    if (sc) return;
    var r = G.fusePets(id);
    if (!r[0]) return U.toast(r[1], "warn");
    count(1);
    U.closePopup();
    var near = X && m && !Pl.mode() && !Pl.busy() && !(IM.Zones && IM.Zones.cur) && !IM.World.mineView && Math.hypot(X.player.p.x - AT[0], X.player.p.z - AT[1]) < 34 && X.player.p.y > -2 && X.player.p.y < 8;
    if (near) {
      U.closePanel();
      scene(id, r[2]);
    } else {
      win(id, r[2]);
      if (U.refreshPanel) U.refreshPanel();
    }
  };
  Fu.all = function () {
    var made = [];
    var guard = 60;
    for (var L = Fu.list(); L.length && L[0].n >= 3 && guard--; L = Fu.list()) {
      var r = G.fusePets(L[0].id);
      if (!r[0]) break;
      made.push(r[2]);
    }
    if (!made.length) return;
    count(made.length);
    // was gleich weiterverschmolzen wurde, nicht zeigen
    made = made.filter(function (p) {
      return G.findPet(p.Id);
    });
    U.closePopup();
    U.popup('<div class="popup fu-win" style="--rc:#ffc83a"><h2>✨ ' + made.length + (made.length === 1 ? " neues Pet!" : " neue Pets!") + '</h2><div class="fu-many">' + made.slice(0, 12).map(function (p) {
      return petBox(F.petDef(p.Pet));
    }).join("") + '</div><div class="btns">' + U.h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>");
    U.confetti(110);
    sfx("fanfare", 0.9);
    if (U.refreshPanel) U.refreshPanel();
  };

  // ------------------------------------------------------------------
  // Maschine
  // ------------------------------------------------------------------
  function build(x) {
    X = x;
    T = X.THREE;
  }
  function put() {
    var g = new T.Group();
    g.position.set(AT[0], 0, AT[1]);
    g.rotation.y = Math.PI;
    var body = Pl.model("fpMaschine");
    g.add(body);
    var rs = [[-3.05, 2.5, 1.5, -0.95], [3.05, 2.5, 1.5, 0.95]].map(function (q) {
      var h = new T.Group();
      h.position.set(q[0], q[1], q[2]);
      h.rotation.y = q[3];
      var r = Pl.model("fpRad");
      h.add(r);
      g.add(h);
      return r;
    });
    X.scene.add(g);
    m = { g: g, body: body, r: rs };
    var s = function (x0, y0, z0, x1, y1, z1) {
      IM.World.addSolid(AT[0] + x0, y0, AT[1] + z0, AT[0] + x1, y1, AT[1] + z1);
    };
    s(-4.4, 0, -4.4, 4.4, 0.46, 4.4);
    s(-3, 0.4, -2.8, 3, 6.4, 2.8);
  }
  function wob(k, t) {
    m.body.scale.set(1 + Math.sin(t * 31) * 0.035 * k, 1 + Math.sin(t * 27 + 1) * 0.06 * k, 1 + Math.sin(t * 31 + 2) * 0.035 * k);
    m.body.rotation.z = Math.sin(t * 40) * 0.02 * k;
  }
  // Startplätze und Trichter in Weltkoordinaten (Modell um 180 Grad gedreht)
  var PAD = [[4.6, -7.0], [0, -8.2], [-4.6, -7.0]];
  var FUN = [[2.7, 7.0, -0.1], [0, 8.6, 0.4], [-2.7, 7.0, -0.1]];
  function scene(from, neu) {
    var def = F.petDef(neu.Pet);
    var gold = def.Tier === 1;
    var P = X.player;
    var pets = PAD.map(function (q, i) {
      var g = IM.Pets3D.make(from);
      g.position.set(AT[0] + q[0], 0.3, AT[1] + q[1]);
      g.rotation.y = 0;
      X.scene.add(g);
      return { g: g, q: q, f: FUN[i], at: 0.7 + i * 0.32, in: false };
    });
    var out = IM.Pets3D.make(neu.Pet);
    out.visible = false;
    X.scene.add(out);
    sc = { t: 0, pets: pets, out: out, cp: null, boom: false, sh: 0 };
    var cp = new T.Vector3();
    var cl = new T.Vector3();
    function done(show) {
      if (!sc) return;
      pets.forEach(function (o) {
        X.scene.remove(o.g);
      });
      X.scene.remove(out);
      wob(0, 0);
      m.body.rotation.z = 0;
      sc = null;
      doc.removeEventListener("pointerdown", skip, true);
      doc.removeEventListener("keydown", skip, true);
      Pl.setMode(null);
      P.onGround = true;
      if (show !== false) win(from, neu);
    }
    function skip() {
      if (sc && sc.t > 0.5 && sc.t < 3) sc.t = 3;
      else if (sc && sc.t > 3.9) done();
    }
    doc.addEventListener("pointerdown", skip, true);
    doc.addEventListener("keydown", skip, true);
    // zur Seite treten, damit man alles sieht
    P.p.set(AT[0] + 7.4, 0.1, AT[1] - 5.2);
    P.face = -2.3;
    Pl.setMode({
      id: "fuse",
      clean: true,
      abort: function () {
        done(false);
      },
      pose: function () {
        return { mode: sc && sc.boom ? "cheer" : "idle", t: X.clock() };
      },
      step: function (dt) {
        P.v.set(0, 0, 0);
        P.speed = 0;
        var s = sc;
        s.t += dt;
        var t = s.t;
        pets.forEach(function (o, i) {
          var k = Math.min(1, Math.max(0, (t - o.at) / 0.55));
          o.g.visible = k < 1;
          if (k <= 0) IM.Pets3D.anim(o.g, t, 0, dt, true);
          else if (k < 1) {
            o.g.position.set(AT[0] + o.q[0] + (o.f[0] - o.q[0]) * k, 0.3 + (o.f[1] - 0.3) * k + Math.sin(k * Math.PI) * 5, AT[1] + o.q[1] + (o.f[2] - o.q[1]) * k);
            o.g.rotation.x = -k * 6.28;
            o.g.scale.setScalar(1 - k * 0.4);
            if (!o.go) {
              o.go = true;
              sfx("boing", 0.6);
            }
          } else if (!o.in) {
            o.in = true;
            s.sh = 1;
            sfx("coins", 0.6);
            Pl.sparkle(14, AT[0] + o.f[0], o.f[1], AT[1] + o.f[2], [[1, 0.5, 0.8], [1, 0.85, 0.2], [0.3, 0.6, 1]][i], 6, 7);
          }
        });
        if (t > 1.95 && !s.rise) {
          s.rise = true;
          sfx("riser", 0.8);
        }
        s.sh = t > 1.95 && t < 3 ? Math.max(s.sh, (t - 1.9) * 1.5) : Math.max(0, s.sh - dt * 3);
        wob(s.sh, t);
        m.r[0].rotation.z += dt * (2 + s.sh * 16);
        m.r[1].rotation.z -= dt * (2 + s.sh * 16);
        if (t > 1.95 && t < 3 && Math.random() < dt * 30) {
          var f = FUN[Math.floor(Math.random() * 3)];
          Pl.puff({ x: AT[0] + f[0], y: f[1] + 0.6, z: AT[1] + f[2], vy: 9, vx: (Math.random() - 0.5) * 4, s: 0.9, s2: 0.2, life: 0.7, c: gold ? [1, 0.8, 0.25] : [[1, 0.35, 0.6], [0.4, 0.9, 0.5], [0.4, 0.7, 1]][Math.floor(Math.random() * 3)], kind: 1, add: true });
        }
        if (t >= 3 && !s.boom) {
          s.boom = true;
          s.sh = 1;
          out.visible = true;
          sfx("ult", 0.7);
          sfx("sparkle", 1);
          if (IM.Vfx) {
            IM.Vfx.shake(0.3);
            IM.Vfx.shock(AT[0], AT[1] - 8, 11, gold ? 0xffd23a : 0xff7ac8, 0.7, 0.2);
          }
          Pl.sparkle(80, AT[0], 4, AT[1] - 5, gold ? [1, 0.8, 0.25] : [1, 0.6, 0.95], 13, 10);
        }
        if (s.boom) {
          var q = Math.min(1, (t - 3) / 0.7);
          out.position.set(AT[0], 0.35 + (1 - q) * 1.4 + Math.sin(q * Math.PI) * 4.6, AT[1] - 3 - q * 5.2);
          out.scale.setScalar(0.5 + q * 0.95);
          out.rotation.y = Math.PI + (1 - q) * 9;
          IM.Pets3D.anim(out, t, 0, dt, q >= 1);
          if (!gold && Math.random() < dt * 24) Pl.sparkle(1, out.position.x + (Math.random() - 0.5) * 4, 1 + Math.random() * 4, out.position.z, [Math.random(), Math.random(), 1], 1, 2);
        }
        if (t > 5) done();
      },
      cam: function (camera, dt, setFov, base) {
        var z = sc && sc.boom ? 1 : 0;
        cp.set(AT[0] - 5 + z * 2.6, 6.6 - z * 1.8, AT[1] - 23 + z * 4.4);
        cl.set(AT[0] + 0.6, 4 - z * 1.0, AT[1] - 2 - z * 5);
        if (!sc.cp) {
          sc.cp = camera.position.clone();
          sc.cl = new T.Vector3(P.p.x, P.p.y + 4, P.p.z);
        }
        sc.cp.lerp(cp, Math.min(1, dt * 5));
        sc.cl.lerp(cl, Math.min(1, dt * 6));
        camera.position.copy(sc.cp);
        camera.lookAt(sc.cl);
        setFov(base - 6);
        return true;
      },
    });
  }
  function tick(dt, clock) {
    if (!m) {
      if (IM.World.lateOk("assets_party")) put();
      return;
    }
    var P = X.player.p;
    m.g.visible = Fu.film || (!(IM.Zones && IM.Zones.cur) && P.y > -9);
    if (sc || Fu.film || !m.g.visible || Math.hypot(P.x - AT[0], P.z - AT[1]) > 90) return;
    m.r[0].rotation.z += dt * 0.8;
    m.r[1].rotation.z -= dt * 0.8;
    // alle paar Sekunden rülpst sie einen Stern
    var b = clock % 5;
    wob(b < 0.6 ? Math.sin((b / 0.6) * Math.PI) * 0.6 : 0, clock);
    if (b < dt) Pl.sparkle(8, AT[0], 8.8, AT[1] + 0.4, [1, 0.8, 0.95], 4, 6);
  }
  function near(P) {
    if (!m || sc || IM.Progress.inTutorial() || P.y > 5) return null;
    var d = Math.hypot(P.x - AT[0], P.z - AT[1] + 6);
    if (d > 6.4) return null;
    var n = Fu.ready();
    return { id: "fusion", action: "Verschmelzen", object: "✨ Zaubermaschine" + (n ? " · " + n + " bereit" : ""), hold: 0, x: AT[0], y: 7.4, z: AT[1] - 4, d: d, run: Fu.open };
  }
  Fu.admin = function (what) {
    if (what === "fusepets") {
      var n = 0;
      ["Hamster", "Unicorn_G", "LavaDragon"].forEach(function (id) {
        for (var i = 0; i < 3; i++) if (G.addPet(id, false)) n++;
      });
      return n ? [true, "✨ Neun Pets zum Verschmelzen bekommen"] : [false, "Inventar voll"];
    }
    if (what === "fuserainbow") {
      var L = IM.Config.Pets.List;
      var p = G.addPet(L[Math.floor(Math.random() * L.length)].Id + "_R", true);
      return p ? [true, "🌈 " + F.petDef(p.Pet).Name] : [false, "Inventar voll"];
    }
    if (what === "fusego") {
      if (Pl.mode() || (IM.Zones && IM.Zones.cur)) return [false, "Gerade nicht möglich"];
      U.closePanel();
      IM.World.debug.teleport(AT[0], 0.2, AT[1] - 9);
      return [true, "✨ Zaubermaschine"];
    }
    return [false, "Unbekannt"];
  };
  Fu._ = function () {
    return { AT: AT, sc: sc, m: m };
  };
  Fu.wob = wob;
  Fu.PAD = PAD;
  Fu.FUN = FUN;

  Pl.place({
    id: "fusion",
    icon: "✨",
    name: "Zaubermaschine",
    text: "Drei gleiche Pets werden ein goldenes, drei goldene ein Regenbogen-Pet",
    x: AT[0],
    z: AT[1] - 5,
    ly: 11.6,
    tx: 0,
    tz: -6,
    build: build,
    tick: tick,
    prompt: near,
  });
  U.ACTIONS.fuse = Fu.fuse;
  U.ACTIONS.fuseAll = Fu.all;
  U.ACTIONS.fuseOpen = function () {
    U.closePopup();
    Fu.open();
  };
})(typeof window !== "undefined" ? window : globalThis);
