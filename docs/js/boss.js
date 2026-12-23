/*
  boss.js - Weltboss: alle Spieler kämpfen gemeinsam gegen einen Steinriesen
  ==========================================================================
  Alle 15 Minuten (nach der Uhr, also für alle gleichzeitig) erwacht der Riese
  in der Arena. Jedes Spiel rechnet seinen eigenen Kampf; der Schaden aller
  Spieler wird zusammengezählt. Je mehr mitmachen, desto mehr Leben hat er -
  aber gemeinsam geht es trotzdem schneller.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var BC = C.Boss;
  var F = IM.Formulas;
  var G = IM.Game;
  var Cb = IM.Combat;
  var Bo = {};
  IM.Boss = Bo;

  var KINDS = [
    { Id: "stone", Name: "Grubrak der Steinriese", Icon: "🗿", Power: "dyn", Std: 0xffffff, Glow: [1.6, 1.4, 1.2], Color: "#ff8a3a" },
    { Id: "frost", Name: "Frostgrubrak", Icon: "🧊", Power: "ice", Std: 0xa8d4ff, Glow: [0.35, 1.5, 3.2], Color: "#6ad8ff" },
    { Id: "lava", Name: "Magmarak der Glühende", Icon: "🌋", Power: "fire", Std: 0xff9c86, Glow: [2.6, 1.0, 0.45], Color: "#ff4a2a" },
  ];
  Bo.KINDS = KINDS;

  var forced = null; // vom Admin gerufen (nur für dich)
  var hits = {}; // id -> { s, d, name, t }
  var mine = { s: 0, d: 0 };
  var deadSlot = 0;
  var players = 1;
  var consoled = 0;
  var fight = null; // laufender Kampf { slot, st, total, sent, ... }
  var figure = null; // Riese, der in der Arena wartet
  var said = {};

  function now() {
    return Date.now() / 1000;
  }
  function esc(s) {
    return IM.UI.h.esc(String(s));
  }
  function raidData() {
    return IM.Raid ? IM.Raid.data() : null;
  }

  /** Aktueller Boss: { id, open, left, next, kind } */
  Bo.now = function () {
    var t = now();
    if (forced && t < forced.end) return { id: forced.id, open: true, left: forced.end - t, next: 0, kind: KINDS[forced.kind], solo: true };
    forced = null;
    var slot = Math.floor(t / BC.Period);
    var into = t - slot * BC.Period;
    var open = into < BC.Open;
    return { id: slot, open: open, left: open ? BC.Open - into : 0, next: BC.Period - into, kind: KINDS[slot % KINDS.length], solo: false };
  };
  Bo.done = function (id) {
    var r = raidData();
    return deadSlot === id || (!!r && r.BossSlot === id);
  };

  function others(slot) {
    var sum = 0;
    var n = 0;
    Object.keys(hits).forEach(function (id) {
      if (hits[id].s === slot && hits[id].d > 0) {
        sum += hits[id].d;
        n++;
      }
    });
    return { sum: sum, n: n };
  }
  function totalHp(slot) {
    var n = 1 + others(slot).n;
    if (n > players) players = n;
    return BC.BaseHp + BC.HpPerPlayer * (players - 1);
  }

  // ------------------------------------------------------------------
  // Figur (Blender-Modell, Teile einzeln bewegt)
  // ------------------------------------------------------------------
  Bo.model = function (kind) {
    var W = IM.World;
    var As = IM.Assets;
    if (!As || !As.has || !As.has("golemBody")) return null;
    var X = W.internals();
    var THREE = X.THREE;
    var q = X.Q;
    var base = As.mats(THREE, q);
    var std = base.std.clone();
    std.color.setHex(kind.Std);
    std.userData = {};
    var glow = base.glow.clone();
    glow.color.setRGB(kind.Glow[0], kind.Glow[1], kind.Glow[2]);
    glow.userData = {};
    var g = new THREE.Group();
    var rig = {};
    function part(id, name, x, y, z, mirror) {
      var p = new THREE.Group();
      p.position.set(x, y, z);
      ["std", "glow"].forEach(function (k) {
        var geo = As.geo(THREE, name, k);
        if (!geo) return;
        var m = new THREE.Mesh(geo, k === "std" ? std : glow);
        m.castShadow = k === "std";
        m.receiveShadow = k === "std";
        if (mirror) m.scale.x = -1;
        p.add(m);
      });
      g.add(p);
      rig[id] = p;
      return p;
    }
    part("body", "golemBody", 0, 2.25, 0);
    part("head", "golemHead", 0, 5.55, 0.35);
    part("armL", "golemArmL", 1.95, 5.35, 0);
    part("armR", "golemArmR", -1.95, 5.35, 0);
    part("legL", "golemLeg", 0.72, 2.25, 0);
    part("legR", "golemLeg", -0.72, 2.25, 0, true);
    g.userData.kind = "golem";
    g.userData.rig = rig;
    g.userData.glow = glow;
    g.userData.glowBase = kind.Glow;
    g.userData.cur = {};
    return g;
  };
  function swing(u) {
    // ausholen (bis 0.4), zuschlagen (bis 0.6), zurück
    if (u < 0.4) return -2.5 * Math.sin((u / 0.4) * Math.PI * 0.5);
    if (u < 0.6) return -2.5 + 3.3 * ((u - 0.4) / 0.2);
    return 0.8 * (1 - (u - 0.6) / 0.4);
  }
  /** s: { walk 0..1, act: {kind, idx, u}, pose, fall 0..1, phase } */
  Bo.animate = function (g, t, dt, s) {
    var r = g.userData.rig;
    var o = { bx: 0, bz: 0, by: Math.sin(t * 1.6) * 0.06, hx: Math.sin(t * 1.1) * 0.05, hy: Math.sin(t * 0.6) * 0.18, lx: 0, rx: 0, lz: 0.16 + Math.sin(t * 1.6) * 0.03, rz: -0.16 - Math.sin(t * 1.6) * 0.03, ll: 0, lr: 0, hot: 1 };
    if (s.walk > 0.05) {
      var w = Math.sin(s.phase * 0.55);
      o.ll = w * 0.6 * s.walk;
      o.lr = -w * 0.6 * s.walk;
      o.lx = -w * 0.55 * s.walk;
      o.rx = w * 0.55 * s.walk;
      o.bz = w * 0.07;
      o.by += Math.abs(Math.cos(s.phase * 0.55)) * 0.16;
      o.bx = 0.12;
    }
    if (s.act) {
      var u = Math.max(0, Math.min(1, s.act.u));
      var a = swing(u);
      o.hot = 1.6;
      if (s.act.kind === "m1" && s.act.idx < 3) {
        if (s.act.idx % 2) {
          o.lx = a;
          o.bx = 0.25 * u;
        } else {
          o.rx = a;
          o.bx = 0.25 * u;
        }
      } else {
        o.lx = o.rx = a * 1.1;
        o.lz = 0.35;
        o.rz = -0.35;
        o.bx = u < 0.4 ? -0.3 * (u / 0.4) : 0.45 * (1 - (u - 0.4) / 0.6);
        o.hx = -0.2;
      }
    }
    if (s.pose) {
      var up = s.pose === "victory" ? Math.abs(Math.sin(t * 4)) : 1;
      o.lx = o.rx = -2.5 + 0.3 * Math.sin(t * 9);
      o.lz = 0.55;
      o.rz = -0.55;
      o.bx = -0.2;
      o.hx = -0.35;
      o.by += up * 0.15;
      o.hot = 2;
    }
    if (s.fall > 0) {
      o.lx = o.rx = -0.4;
      o.lz = 1.1;
      o.rz = -1.1;
      o.hx = -0.5;
      o.hot = 1 - s.fall;
    }
    var c = g.userData.cur;
    var k = 1 - Math.exp(-dt * (s.act ? 26 : 9));
    Object.keys(o).forEach(function (n) {
      c[n] = c[n] === undefined ? o[n] : c[n] + (o[n] - c[n]) * k;
    });
    r.body.rotation.set(c.bx, 0, c.bz);
    r.body.position.y = 2.25 + c.by;
    // Kopf und Arme hängen am Oberkörper
    var ty = Math.cos(c.bx);
    var tz = Math.sin(c.bx);
    r.head.position.set(-c.bz * 3.3, r.body.position.y + 3.3 * ty, 0.35 + 3.3 * tz);
    r.head.rotation.set(c.hx + c.bx * 0.5, c.hy, 0);
    r.armL.position.set(1.95 - c.bz * 3.1, r.body.position.y + 3.1 * ty, 3.1 * tz);
    r.armR.position.set(-1.95 - c.bz * 3.1, r.body.position.y + 3.1 * ty, 3.1 * tz);
    r.armL.rotation.set(c.lx, 0, c.lz);
    r.armR.rotation.set(c.rx, 0, c.rz);
    r.legL.rotation.x = c.ll;
    r.legR.rotation.x = c.lr;
    var gb = g.userData.glowBase;
    var h = c.hot * (0.9 + 0.12 * Math.sin(t * 5));
    g.userData.glow.color.setRGB(gb[0] * h, gb[1] * h, gb[2] * h);
  };

  // ------------------------------------------------------------------
  // Mitkämpfen
  // ------------------------------------------------------------------
  Bo.join = function () {
    var W = IM.World;
    var b = Bo.now();
    if (!W || !W.ok) return [false, "Den Weltboss gibt es nur in der 3D-Welt."];
    if (IM.Fight.active()) return [false, "Du kämpfst gerade."];
    if (!b.open) return [false, "Der Weltboss schläft noch: " + F.formatDuration(Math.ceil(b.next))];
    if (Bo.done(b.id)) return [false, "Diesen Boss hast du schon besiegt. Der nächste kommt in " + F.formatDuration(Math.ceil(b.next)) + "."];
    if (mine.s !== b.id) mine = { s: b.id, d: 0 };
    players = 1;
    var hp = totalHp(b.id);
    var golem = Bo.model(b.kind);
    var cfg = {
      kind: "boss",
      world: true,
      solo: b.solo,
      stage: 0,
      name: b.kind.Name,
      sub: "👑 WELTBOSS",
      rarity: "Mythic",
      boss: golem ? null : "Tralalero",
      golem: golem,
      scale: golem ? 2.3 : 2.6,
      h: 15.5,
      rad: 3.4,
      armor: true,
      limit: Math.max(20, b.left),
      revive: BC.ReviveSeconds,
      bot: { Name: b.kind.Name, Rarity: "Mythic", Power: b.kind.Power, Hp: hp, Dmg: 0.85, React: 0.75, Aggro: 0.8, Block: 0, Dodge: 0, SkillP: 0.45, Skills: 4 },
      onFrame: frame,
      before: function (won, why) {
        cfg.stage = rank(b.id).pos;
        if (won) return true;
        // Trostpreis nur einmal je Boss und nur, wenn man mitgeholfen hat
        if (why === "quit" || mine.d < 100 || consoled === b.id) return false;
        consoled = b.id;
        return true;
      },
      onEnd: function (won, why, stats) {
        return ended(b, won, why, stats);
      },
    };
    removeFigure();
    fight = { slot: b.id, total: hp, sentAt: 0, base: mine.d, seen: 0, over: false, solo: b.solo };
    if (!IM.Fight.start(cfg)) {
      fight = null;
      return [false, "Der Kampf kann gerade nicht starten."];
    }
    return [true, null];
  };

  /** jedes Bild im Boss-Kampf: Schaden der anderen abziehen, eigenen melden */
  function frame(s) {
    if (!fight || !s) return;
    var en = s.en;
    var total = totalHp(fight.slot);
    en.maxHp = total;
    mine.d = fight.base + s.me.stats.dmg;
    var o = others(fight.slot);
    var left = total - o.sum - mine.d;
    if (en.ko && !fight.over && s.sim.winner === 0) {
      fight.over = true;
      send(true);
    }
    if (!en.ko && s.phase === "fight") {
      en.hp = Math.max(0, left);
      if (left <= 0 || (fight.kill && o.sum + mine.d > total * 0.55)) {
        fight.over = true;
        send(true);
        s.sim.knockOut(en, s.me);
      }
    }
    var t = now();
    if (t - fight.sentAt > 0.33) send(fight.over);
    // Schaden der Mitspieler als Zahlen zeigen
    if (o.sum - fight.seen >= 1 && t - (fight.numAt || 0) > 0.4) {
      if (fight.seen > 0 && IM.Fight.textAt) IM.Fight.textAt(en.x + (Math.random() - 0.5) * 6, 9 + Math.random() * 3, en.z, String(Math.round(o.sum - fight.seen)), "ally", 0.9);
      fight.seen = o.sum;
      fight.numAt = t;
    }
    // Rangliste im Kampf
    if (t - (fight.lbAt || 0) > 0.5) {
      fight.lbAt = t;
      var el = root.document.getElementById("bossLb");
      if (el) {
        var rk = rank(fight.slot);
        el.hidden = false;
        el.innerHTML =
          '<b>🐲 Team-Schaden</b>' +
          rk.list
            .slice(0, 5)
            .map(function (p, i) {
              return '<span class="' + (p.me ? "me" : "") + '"><i>' + (i + 1) + ".</i> " + esc(p.name) + "<em>" + Math.round(p.d) + "</em></span>";
            })
            .join("");
      }
    }
  }
  function send(dead) {
    if (!fight) return;
    fight.sentAt = now();
    if (fight.solo) return;
    if (IM.Net && IM.Net.sendBoss) IM.Net.sendBoss({ s: fight.slot, d: Math.round(mine.d), k: dead ? 1 : 0 });
  }
  function rank(slot) {
    var list = [{ name: IM.Net ? IM.Net.myName() : "Du", d: mine.s === slot ? mine.d : 0, me: true }];
    Object.keys(hits).forEach(function (id) {
      if (hits[id].s === slot && hits[id].d > 0) list.push({ name: hits[id].name, d: hits[id].d, me: false });
    });
    list.sort(function (a, b) {
      return b.d - a.d;
    });
    var pos = 0;
    list.forEach(function (p, i) {
      if (p.me) pos = i;
    });
    return { list: list, pos: pos };
  }
  function ended(b, won, why, stats) {
    var rk = rank(b.id);
    var html = "";
    void stats;
    if (fight) send(fight.over);
    fight = null;
    var lb = root.document.getElementById("bossLb");
    if (lb) lb.hidden = true;
    if (won) {
      deadSlot = b.id;
      var r = raidData();
      if (r) {
        r.BossSlot = b.solo ? r.BossSlot : b.id;
        r.BossWins++;
      }
      if (b.solo) forced = null;
      IM.Progress.addCounter("Boss");
      IM.Progress.ensureQuests();
      // Boss-Truhe
      IM.Progress.spawnChest(rk.pos === 0 ? "Diamond" : "Gold");
      html += '<p class="dr-new big">' + b.kind.Icon + " Der Riese ist besiegt! Eine Boss-Truhe ist in der Welt erschienen – lauf zum Lichtstrahl!</p>";
      if (rk.list.length > 1) {
        html += '<div class="boss-rank">';
        rk.list.slice(0, 5).forEach(function (p, i) {
          html += '<span class="' + (p.me ? "me" : "") + '">' + (["🥇", "🥈", "🥉"][i] || i + 1 + ".") + " " + esc(p.name) + "<b>" + Math.round(p.d) + "</b></span>";
        });
        html += "</div>";
      }
      G.save();
    } else if (why === "time") html += '<p class="dr-new">😤 Der Riese ist wieder eingeschlafen. Holt beim nächsten Mal mehr Freunde dazu!</p>';
    return html;
  }

  function onMsg(id, m, p) {
    var h = hits[id];
    var t = now();
    if (h && h.s === m.s) {
      // unmögliche Sprünge begrenzen
      var max = h.d + 60 + (t - h.t) * 400;
      h.d = Math.max(h.d, Math.min(m.d, max));
      h.t = t;
      h.name = p.name;
    } else hits[id] = { s: m.s, d: Math.min(m.d, BC.BaseHp * 4), t: t, name: p.name };
    if (m.k && fight && fight.slot === m.s) fight.kill = true;
    var ids = Object.keys(hits);
    if (ids.length > 80) delete hits[ids[0]];
  }
  Bo._onMsg = onMsg;
  Bo._fight = function () {
    return fight;
  };

  // ------------------------------------------------------------------
  // Der Riese wartet in der Arena
  // ------------------------------------------------------------------
  function removeFigure() {
    if (!figure) return;
    var X = IM.World.internals();
    X.dynGroup.remove(figure.g);
    X.removeLabel(figure.label);
    figure = null;
  }
  function tickFigure(dt) {
    var W = IM.World;
    if (!W || !W.ok || !IM.Scenery || !IM.Scenery.ARENA) return;
    var b = Bo.now();
    var want = b.open && !Bo.done(b.id) && !IM.Fight.active() && !(IM.Cinema && IM.Cinema.active());
    if (!want) return removeFigure();
    if (figure && figure.id !== b.id) removeFigure();
    var A = IM.Scenery.ARENA;
    if (!figure) {
      var g = Bo.model(b.kind);
      if (!g) return;
      var X = W.internals();
      g.scale.setScalar(2.3);
      g.position.set(A.x, 0.05, A.z);
      g.rotation.y = Math.PI / 2;
      X.dynGroup.add(g);
      figure = { id: b.id, g: g, t: 0, label: X.addLabel("wl-boss", '<b>🐲 WELTBOSS</b><span>' + esc(b.kind.Name) + "</span>", A.x, 19.5, A.z, 420) };
    }
    figure.t += dt;
    var roar = figure.t % 9;
    Bo.animate(figure.g, figure.t, dt, { walk: 0, phase: 0, fall: 0, pose: roar > 7 ? "roar" : null, act: null });
  }

  function announce() {
    var b = Bo.now();
    if (!G.data || (G.data.PlayerLevel || 1) < 2) return;
    if (b.open && !Bo.done(b.id) && said.open !== b.id) {
      said.open = b.id;
      if (b.left > 20 && !IM.Fight.active()) {
        IM.UI.play("alarm");
      }
    }
  }

  /** kleiner Knopf oben in der Anzeige */
  Bo.chip = function () {
    var W = IM.World;
    if (!W || !W.ok || !G.data || (G.data.PlayerLevel || 1) < 2) return "";
    var b = Bo.now();
    if (b.open && !Bo.done(b.id)) return '<button class="chip chip-boss" data-action="bossJoin">🐲 Weltboss! Mitkämpfen · ' + F.formatDuration(b.left) + "</button>";
    if (!b.open && b.next < 60) return '<span class="chip chip-boss soon">🐲 Weltboss in ' + F.formatDuration(b.next) + "</span>";
    return "";
  };

  Bo.panelHtml = function () {
    var h = IM.UI.h;
    var b = Bo.now();
    var r = raidData();
    var done = Bo.done(b.id);
    var kind = b.open && !done ? b.kind : KINDS[(Math.floor(now() / BC.Period) + 1) % KINDS.length];
    var o = others(b.id);
    var html = '<div class="boss-card" style="--bc:' + kind.Color + '"><div class="boss-ic">' + IM.UI.bild("boss:" + KINDS.indexOf(kind), kind.Icon) + '</div><div class="boss-tx"><h3>' + esc(kind.Name) + "</h3>";
    if (b.open && !done) {
      html += '<p>Er ist wach! Noch <b>' + F.formatDuration(b.left) + "</b>" + (o.n ? " · " + o.n + " kämpfen schon" : "") + "</p>";
      html += h.btn("btn-red btn-big", "⚔️ Mitkämpfen!", "bossJoin");
    } else html += "<p>" + (done && b.open ? "Besiegt! 🎉 " : "") + "Der nächste erwacht in <b>" + F.formatDuration(Math.ceil(b.next)) + "</b></p>";
    html += "</div></div>";
    html += '<div class="raid-top"><div class="rt-box"><span class="rt-k">Sieg bringt</span><span class="rt-v">💎 2–3</span><span class="rt-s">Pokale, Geld, viel XP</span></div><div class="rt-box"><span class="rt-k">Boss-Truhe</span><span class="rt-v">🎁 Gold</span><span class="rt-s">Platz 1: Diamant-Truhe</span></div><div class="rt-box"><span class="rt-k">Schon besiegt</span><span class="rt-v">🐲 ' + (r ? r.BossWins : 0) + '×</span><span class="rt-s">alle 15 Minuten</span></div></div>';
    html += '<p class="note">Der Weltboss kommt für <b>alle Spieler gleichzeitig</b>. Euer Schaden zählt zusammen! Gehst du K.O., bist du nach ' + BC.ReviveSeconds + " Sekunden wieder da. Weiche den roten Kreisen am Boden aus.</p>";
    return html;
  };

  Bo.admin = {
    call: function (kind) {
      var k = Math.max(0, Math.min(KINDS.length - 1, parseInt(kind, 10) || 0));
      forced = { id: 1e11 + Math.floor(now()), end: now() + BC.Open, kind: k };
      deadSlot = 0;
      return [true, "🐲 " + KINDS[k].Name + " ist da (nur für dich)"];
    },
    again: function () {
      deadSlot = 0;
      raidData().BossSlot = 0;
      return [true, "🐲 Du darfst den Boss noch einmal besiegen"];
    },
  };

  var last = 0;
  Bo.init = function () {
    if (IM.Net) IM.Net.onBoss = onMsg;
    IM.UI.ACTIONS.bossJoin = function () {
      var r = Bo.join();
      if (!r[0]) IM.UI.toast(r[1], "warn");
    };
    root.setInterval(function () {
      try {
        announce();
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    }, 1000);
    var loop = function (ts) {
      var dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
      last = ts;
      try {
        tickFigure(dt);
      } catch (e) {
        if (root.console && !said.err) root.console.error(e);
        said.err = true;
      }
      root.requestAnimationFrame(loop);
    };
    root.requestAnimationFrame(loop);
  };
})(typeof window !== "undefined" ? window : globalThis);
