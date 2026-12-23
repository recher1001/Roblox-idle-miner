/*
  hoehlen.js - Höhlen unter der Erde
  ==================================
  In jeder Schicht liegt eine Höhle mit Monstern und einer Schatztruhe, in
  der Moosgrotte, der Pilzwelt und am Erdkern dazu die Halle eines Wächters.
  Wo sie liegen, steht in graben.js (D.caves) - jeden Tag woanders, aber für
  alle Spieler gleich. Gekämpft wird mit brawl3d.js.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Graben) return;
  var G = IM.Game;
  var D = IM.Graben;
  var L = D.F;
  var S = L.S;
  var Pl = IM.Play;
  var H = {};
  IM.Hoehlen = H;
  var X = null;
  var T = null;
  var caves = [];
  var waves = [];
  var clock = 0;

  function sfx(n, v) {
    IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }

  // ------------------------------------------------------------------
  // Wer wohnt wo?
  // ------------------------------------------------------------------
  function own(name, tint, scale) {
    return function () {
      var g = Pl.model(name);
      if (scale) g.scale.setScalar(scale);
      return tint ? dye(g, tint) : g;
    };
  }
  /** Modell umfärben: Grundfarbe raus, nur Hell und Dunkel bleibt, dann neue Farbe drauf */
  var grey = {};
  function greyGeo(geo) {
    if (grey[geo.uuid]) return grey[geo.uuid];
    var g = geo.clone();
    var c = g.attributes.color;
    var hi = 0.001;
    for (var i = 0; i < c.count; i++) hi = Math.max(hi, c.getX(i) * 0.4 + c.getY(i) * 0.5 + c.getZ(i) * 0.1);
    for (i = 0; i < c.count; i++) {
      var l = (c.getX(i) * 0.4 + c.getY(i) * 0.5 + c.getZ(i) * 0.1) / hi;
      l = 0.25 + l * 0.75;
      c.setXYZ(i, l, l, l);
    }
    g.userData.shared = true;
    return (grey[geo.uuid] = g);
  }
  function dye(g, hex) {
    var col = new T.Color(hex);
    var mats = IM.Assets.mats(T, X.Q);
    var seen = {};
    g.traverse(function (m) {
      if (!m.isMesh || (m.material !== mats.std && m.material !== mats.gloss)) return;
      var u = m.material.uuid;
      if (!seen[u]) {
        seen[u] = new T.MeshStandardMaterial({ vertexColors: true, color: col, roughness: m.material.roughness || 0.8, metalness: 0.05 });
      }
      m.material = seen[u];
      m.geometry = greyGeo(m.geometry);
      m.userData.disposable = true;
    });
    return g;
  }
  function golem(std, glow, scale) {
    return function () {
      var g = IM.Boss.model({ Std: std, Glow: glow });
      // unter der Erde heller, sonst verschwindet der dunkle Stein
      g.userData.rig.body.children[0].material.color.multiplyScalar(2.1);
      g.scale.setScalar(scale);
      return g;
    };
  }
  function golemAnim(g, m, dt, t) {
    var act = null;
    if (m.st === "wind") act = { kind: m.o.boss ? "slam" : "m1", idx: m.n || 0, u: 0.4 * (1 - m.t / m.wind) };
    else if (m.st === "hit") act = { kind: m.o.boss ? "slam" : "m1", idx: m.n || 0, u: 0.42 + 0.58 * (1 - m.t / 0.32) };
    var ko = m.st === "ko" ? Math.min(1, m.kt / 0.9) : 0;
    IM.Boss.animate(g, t + m.ph * 0.1, dt || 0.016, { walk: m.mv > 0 ? 1 : 0, phase: m.ph * 2.2, act: act, fall: ko });
    g.rotation.x = -1.35 * ko * ko;
    var s = m.s0 * (m.st === "ko" && m.kt > 1.2 ? Math.max(0.01, 1 - (m.kt - 1.2) * 2.5) : 1);
    g.scale.setScalar(s);
  }
  // je Schicht: Name, Figur, Rüstwerte; hp und Schaden wachsen mit der Tiefe
  var WHO = [
    { name: "Wurzelwicht", icon: "🪵", make: own("stumpling"), h: 4.4, shout: "Knarz!" },
    { name: "Steinkrabbe", icon: "🦀", make: own("crab", 0x9aa4b4), h: 3.6, shout: "Klack klack!" },
    { name: "Mooskopf", icon: "🌿", make: own("shroomling", 0x8fe070), h: 4.2, shout: "Blubb!" },
    { name: "Goldkrabbe", icon: "🦀", make: own("crab", 0xffd24a), h: 3.6, shout: "Mein Gold!" },
    { name: "Eisling", icon: "🧊", make: own("yetiling"), h: 4.6, shout: "Brrr!" },
    { name: "Giftpilz", icon: "🍄", make: own("shroomling", 0xc890ff), h: 4.2, shout: "Puff!" },
    { name: "Lavaling", icon: "🌋", golem: [0xff9c86, [2.6, 1.0, 0.45], 0.55], h: 5, shout: "Heiß!" },
    { name: "Kristallwächter", icon: "🔮", golem: [0xa8d4ff, [0.35, 1.5, 3.2], 0.58], h: 5.2, shout: "Halt!" },
    { name: "Sternengeist", icon: "👾", make: own("ghost", 0xb49cff, 1.5), h: 5.4, hover: 1, shout: "Huuu!" },
    { name: "Kernling", icon: "☀️", golem: [0xffd9a0, [3, 1.7, 0.5], 0.62], h: 5.4, shout: "Der Kern ist unser!" },
  ];
  var BOSS = {
    2: { name: "Moosriese Morbus", icon: "🗿", golem: [0x9fdc84, [0.7, 2.4, 0.6], 1.12], h: 9.6, r: 2.8, hp: 420, dmg: 13, shout: "Wer hackt an meiner Decke?!", col: 0x6ae04a, gems: 4, rar: "Epic" },
    5: { name: "Pilzkönig Sporax", icon: "🍄", make: own("shroomling", 0xff9af0, 2.5), h: 9.4, r: 3, hp: 900, dmg: 18, shout: "Verbeugt euch!", col: 0xff6ae0, gems: 6, rar: "Legendary" },
    9: { name: "Kerngigant Pyros", icon: "👑", golem: [0xffb060, [3.2, 1.5, 0.35], 1.22], h: 10.4, r: 3.1, hp: 1900, dmg: 24, shout: "Der Erdkern gehört MIR!", col: 0xff8a2a, gems: 10, rar: "Mythic" },
  };
  H.BOSS = BOSS;
  /** Figur eines Wächters (Film) */
  H.figure = function (l) {
    var b = BOSS[l];
    return b.golem ? golem.apply(null, b.golem)() : b.make();
  };
  H.WHO = WHO;

  // Einrichtung je Schicht: [Modell, Größe, Farbe]
  var DEKO = [
    [["campfire", 0.8], ["mineCrate", 0.55], ["stump", 0.8]],
    [["mineCart", 0.85], ["mineProps", 0.8], ["mineCrate", 0.55]],
    [["leuchtPilz", 1.2], ["fern", 0.9], ["mushroom", 1.6]],
    [["mineProps2", 0.8], ["chestGold", 0.5], ["mineCart", 0.85]],
    [["iceSpike", 0.55], ["iceSpike", 0.4], ["mineCrate", 0.55]],
    [["leuchtPilz", 1.7], ["leuchtPilz", 1.1], ["mushroom", 2.2]],
    [["campfire", 1], ["dStein", 0.5], ["mineCrate", 0.55]],
    [["crysBig", 0.6], ["crysBig", 0.4], ["fCrystal", 0.7]],
    [["fCrystal", 0.8], ["crysBig", 0.45], ["portal", 0.35]],
    [["crysBig", 0.6], ["chestDiamond", 0.6], ["campfire", 1.1]],
  ];

  function build() {
    caves.forEach(function (c) {
      c.mobs.forEach(IM.Brawl.removeMob);
      if (c.g) {
        IM.Graben3D.group.remove(c.g);
        X.disposeTree(c.g);
      }
    });
    caves = D.caves.map(function (c, n) {
      var q = {
        c: c, l: c.l, kind: c.kind, mobs: [], props: [], g: null,
        x0: L.X0 + c.i * S, x1: L.X0 + (c.i + c.w) * S, z0: L.Z0 + c.k * S, z1: L.Z0 + (c.k + c.d) * S,
        y: -(c.j + c.h) * S, top: -c.j * S, row: c.j + c.h,
        name: c.kind === "boss" ? BOSS[c.l].name : "Höhle: " + WHO[c.l].name,
      };
      q.x = (q.x0 + q.x1) / 2;
      q.z = (q.z0 + q.z1) / 2;
      people(q, n);
      return q;
    });
  }
  function people(q, n) {
    var l = q.l;
    if (q.kind === "boss") {
      var b = BOSS[l];
      q.mobs.push(IM.Brawl.mob({
        id: "waechter" + l, kind: "waechter", name: b.name, icon: b.icon, boss: true, x: q.x, y: q.y, z: q.z, lv: 5 + l * 4,
        hp: b.hp, dmg: b.dmg, speed: 7.5, see: 26, leash: 60, hostile: true, r: b.r, h: b.h, reach: 7.6, tall: 6, wind: 1.05, rest: 1.5, roam: 4,
        respawn: 240, sec: 150, xp: 60 + l * 12, shout: b.shout, blood: null,
        make: b.golem ? golem.apply(null, b.golem) : b.make,
        anim: b.golem ? golemAnim : null,
        strike: function (m) {
          slam(m, b.col, b.dmg);
        },
        onKo: function (m) {
          won(m, l);
        },
      }));
      return;
    }
    var w = WHO[l];
    for (var i = 0; i < 3; i++) {
      var lv = 1 + l * 3 + i;
      q.mobs.push(IM.Brawl.mob({
        id: "hoehle" + l + "_" + i, kind: "hoehle", name: w.name, icon: w.icon, x: q.x0 + 4 + i * 6, y: q.y, z: q.z0 + (i % 2 ? 5 : 11), lv: lv,
        hp: 34 + l * 17, dmg: 4 + l * 1.5, speed: 8.5, see: 17, leash: 40, hostile: true, r: 1.6, h: w.h, hover: w.hover || 0, reach: 4.9, wind: 0.75, rest: 1.2, roam: 5,
        respawn: 90, sec: 12, xp: 6 + l * 2, shout: i ? "" : w.shout,
        make: w.golem ? golem.apply(null, w.golem) : w.make,
        anim: w.golem ? golemAnim : null,
        strike: w.golem ? function (m) {
          m.n = 1 - (m.n || 0);
        } : null,
        onKo: function () {
          IM.Progress.addCounter("Cave");
        },
      }));
    }
  }

  // ------------------------------------------------------------------
  // Wächter: jeder Schlag schickt eine Welle über den Boden - drüberspringen!
  // ------------------------------------------------------------------
  var waveGeo = null;
  function slam(m, col, dmg) {
    if (!waveGeo) waveGeo = new T.RingGeometry(0.86, 1, 48);
    var g = new T.Mesh(waveGeo, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
    g.material.color.multiplyScalar(1.5);
    g.rotation.x = -Math.PI / 2;
    g.position.set(m.x, m.y + 0.35, m.z);
    g.renderOrder = 4;
    X.dynGroup.add(g);
    waves.push({ g: g, m: m, x: m.x, y: m.y, z: m.z, r: 2, hit: false, dmg: dmg * 0.7 });
    sfx("boom", 0.5);
    X.cam.shake = Math.max(X.cam.shake || 0, 0.7);
    IM.World.emit("chip", m.x + Math.sin(m.face) * 4, m.y + 1, m.z + Math.cos(m.face) * 4, 16, { color: [col, 0x8a7a6a], speed: 10, up: 11, life: 0.8, size: 0.6, gravity: 26, spread: 3 });
    if (!H.said) {
      H.said = true;
      IM.UI.toast("🌊 Spring über die Welle!", "gold");
    }
  }
  function tickWaves(dt) {
    var P = X.player.p;
    for (var i = waves.length - 1; i >= 0; i--) {
      var w = waves[i];
      w.r += dt * 17;
      var k = w.r / 26;
      if (k >= 1) {
        X.dynGroup.remove(w.g);
        w.g.material.dispose();
        waves.splice(i, 1);
        continue;
      }
      w.g.scale.setScalar(w.r);
      w.g.material.opacity = 0.9 * (1 - k * k);
      var d = Math.hypot(P.x - w.x, P.z - w.z);
      if (!w.hit && Math.abs(d - w.r) < 1.1 && P.y < w.y + 1.3 && P.y > w.y - 2) {
        w.hit = true;
        IM.Brawl.hurt(w.dmg, (P.x - w.x) / (d || 1), (P.z - w.z) / (d || 1), { from: w.m, name: w.m.name });
      }
    }
  }
  function won(m, l) {
    var b = BOSS[l];
    var g = G.data.Dig;
    var first = !g.Boss[l];
    g.Boss[l] = (g.Boss[l] || 0) + 1;
    IM.Progress.addCounter("Cave", 3);
    IM.UI.confetti(first ? 140 : 60);
    IM.World.emit("coin", m.x, m.y + 4, m.z, 70, { speed: 12, up: 20, life: 1.6, size: 0.8, gravity: 26 });
    sfx("fanfare", 0.9);
    if (first) {
      G.addGems(b.gems);
      IM.UI.banner(b.icon + " " + b.name + " besiegt!", "+" + b.gems + " 💎 und ein Helfer kommt frei!");
      root.setTimeout(function () {
        G.hire({ Rarity: b.rar });
        IM.Progress.addCounter("Manager");
      }, 2600);
    } else if (IM.Items) {
      var id = IM.Items.roll(true);
      IM.Items.add(id, 1);
      IM.UI.toast(b.icon + " Besiegt! Beute: " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name, "gold");
    }
    IM.Progress.ensureQuests();
    G.save();
  }

  // ------------------------------------------------------------------
  // Einrichtung: erst bauen, wenn jemand in die Nähe kommt
  // ------------------------------------------------------------------
  function furnish(q) {
    q.g = new T.Group();
    var list = DEKO[q.l];
    var spots = q.kind === "boss"
      ? [[2.6, 2.6], [-2.6, 2.6], [2.6, -2.6], [-2.6, -2.6], [2.4, 0], [-2.4, 0]]
      : [[2.2, 2.2], [-2.2, -2.2], [-2.2, 2.2]];
    spots.forEach(function (p, i) {
      var d = list[i % list.length];
      if (!IM.Assets.has(d[0])) return;
      var m = Pl.model(d[0]);
      var x = p[0] > 0 ? q.x0 + p[0] : q.x1 + p[0];
      var z = p[1] > 0 ? q.z0 + p[1] : p[1] < 0 ? q.z1 + p[1] : q.z;
      m.position.set(x, q.y, z);
      m.scale.setScalar(d[1] * (q.kind === "boss" ? 1.35 : 1));
      m.rotation.y = Math.atan2(q.x - x, q.z - z);
      q.g.add(m);
      q.props.push({ m: m, i: Math.floor((x - L.X0) / S), k: Math.floor((z - L.Z0) / S) });
    });
    IM.Graben3D.group.add(q.g);
  }
  var checkT = 0;
  var inside = null;
  H.tick = function (dt, c, row) {
    if (!X) {
      if (!IM.Brawl || !Pl.ready()) return;
      X = Pl.X;
      T = X.THREE;
    }
    if (H.src !== D.caves) {
      H.src = D.caves;
      build();
    }
    clock = c;
    if (waves.length) tickWaves(Math.min(dt, 0.05));
    checkT -= dt;
    if (checkT > 0) return;
    checkT = 0.3;
    var P = X.player.p;
    var now = null;
    caves.forEach(function (q) {
      var near = Math.abs(q.row - row) < 10;
      if (near && !q.g) furnish(q);
      if (q.g) {
        q.g.visible = near;
        // ohne Boden kein Tisch: weggegrabene Stellen
        if (near) q.props.forEach(function (p) {
          p.m.visible = D.cell(p.i, q.row, p.k) !== 0;
        });
      }
      if (P.y < q.top && P.y > q.y - 1 && P.x > q.x0 && P.x < q.x1 && P.z > q.z0 && P.z < q.z1) now = q;
    });
    if (now !== inside) {
      inside = now;
      if (now && !IM.World.cine) {
        var boss = now.kind === "boss";
        IM.UI.toast(boss ? BOSS[now.l].icon + " " + BOSS[now.l].name + " wartet hier!" : "👾 Eine Monster-Höhle! Hier liegt eine Truhe.", boss ? "warn" : "gold");
        sfx(boss ? "dark" : "tick", 0.5);
      }
    }
  };
  function dist(q, P) {
    return Math.hypot(q.x - P.x, (q.y - P.y) * 1.5, q.z - P.z);
  }
  /** Lampe der nächsten Höhle [x, y, z] oder null (graben3d.js) */
  H.lamp = function (P) {
    var best = null;
    caves.forEach(function (q) {
      var d = dist(q, P);
      if (d < 46 && (!best || d < best.d)) best = { d: d, q: q };
    });
    return best ? [best.q.x, best.q.top - 1.4, best.q.z] : null;
  };
  H.nearest = function (kind, y) {
    var best = null;
    caves.forEach(function (q) {
      if (q.kind !== kind) return;
      var d = Math.abs(q.y - y);
      if (!best || d < best.d) best = { d: d, q: q };
    });
    return best && best.q;
  };
  H.list = function () {
    return caves;
  };
})(typeof window !== "undefined" ? window : globalThis);
