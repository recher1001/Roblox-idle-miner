/*
  brawl3d.js - frei kämpfen, überall beim Herumlaufen
  ===================================================
  Faust-Knopf (Taste F) schlägt, dreimal hintereinander gibt eine Kombo.
  Gegner: wandernde Raufbolde, Monster (andere Dateien melden sie mit
  IM.Brawl.mob an) und echte Mitspieler. Bei Mitspielern entscheidet immer
  das Spiel des Getroffenen über Schaden, Abstand und Tempo.
  Man verliert nie etwas - außer dem Manager, den man gerade wegträgt.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play) return;
  var G = IM.Game;
  var P = IM.Progress;
  var F = IM.Formulas;
  var Pl = IM.Play;
  var doc = root.document;
  var Br = {};
  IM.Brawl = Br;
  var X = null;
  var T = null;
  var V = null;
  var Mdl = IM.Models;

  var SAFE_LV = 3; // darunter kann einen kein Mitspieler schlagen
  var REACH = 6.6;
  var me = { hp: 100, max: 100, hurtAt: -99, ko: 0, koDur: 2.6, inv: 0, step: 0, stepAt: -9, atk: null, cd: 0, pow: 0, flash: 0, queue: false, slow: 0 };
  Br.me = me;
  var mobs = [];
  var clock = 0;
  var carry = null; // { m, name, drop(why) , g }
  var fightT = -99; // zuletzt im Kampf (für Lebensbalken und Knöpfe)

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function now() {
    return Date.now() / 1000;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function esc(s) {
    return IM.UI.h.esc(String(s));
  }
  function floorAt(x, z, y) {
    var Z = IM.Zones && IM.Zones.cur;
    if (Z) return Z.floor(x, z);
    return IM.World.groundAt ? IM.World.groundAt(x, y === undefined ? 3 : y, z) : 0;
  }
  Br.floorAt = floorAt;
  function zoneId() {
    return IM.Zones && IM.Zones.cur ? IM.Zones.cur.id : "";
  }

  // ------------------------------------------------------------------
  // Speicherdaten
  // ------------------------------------------------------------------
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    var r = raw && raw.Brawl && typeof raw.Brawl === "object" ? raw.Brawl : {};
    function n(v, hi) {
      return typeof v === "number" && isFinite(v) ? clamp(Math.floor(v), 0, hi) : 0;
    }
    d.Brawl = { Peace: r.Peace === true, Mobs: n(r.Mobs, 1e9), Kos: n(r.Kos, 1e9), Down: n(r.Down, 1e9), Blade: n(r.Blade, 7), Hearts: n(r.Hearts, 20) };
  };
  Br.data = function () {
    if (!G.data) return { Peace: true, Mobs: 0, Kos: 0, Down: 0, Blade: 0, Hearts: 0 };
    if (!G.data.Brawl) G.sanitizeExtra({}, G.data);
    return G.data.Brawl;
  };
  Br.BLADES = [
    { Name: "Fäuste", Icon: "👊", Dmg: 10 },
    { Name: "Holzschwert", Icon: "🗡️", Dmg: 15 },
    { Name: "Eisenschwert", Icon: "⚔️", Dmg: 22 },
    { Name: "Waldklinge", Icon: "🌿", Dmg: 30 },
    { Name: "Piratensäbel", Icon: "🏴‍☠️", Dmg: 40 },
    { Name: "Kristallschwert", Icon: "💠", Dmg: 54 },
    { Name: "Sonnenklinge", Icon: "☀️", Dmg: 72 },
    { Name: "Vulkanklinge", Icon: "🌋", Dmg: 94 },
  ];
  Br.maxHp = function () {
    return 100 + Br.data().Hearts * 10;
  };
  Br.damage = function () {
    return Br.BLADES[Br.data().Blade].Dmg * (1 + Math.min(60, (G.data.PlayerLevel || 1) - 1) * 0.02) * (Br.boost || 1);
  };
  Br.isPeace = function () {
    return Br.data().Peace;
  };
  Br.setPeace = function (on) {
    Br.data().Peace = !!on;
    G.save();
  };

  // ------------------------------------------------------------------
  // Darf gerade gekämpft werden?
  // ------------------------------------------------------------------
  function blocked() {
    return !X || !G.data || Pl.busy() || !!Pl.mode() || IM.World.mineView || !!IM.World.cine || X.player.climbing || (!!IM.Party && IM.Party.here);
  }
  /** Mitspieler können mir gerade nichts tun */
  function shielded() {
    if (me.ko > 0 || me.inv > 0 || (doc && doc.hidden)) return true;
    // Wer einen geklauten Manager trägt, kann sich nicht hinter einem Menü verstecken
    if (carry && !IM.World.cine) return false;
    if (blocked() || Br.isPeace()) return true;
    if ((G.data.PlayerLevel || 1) < SAFE_LV) return true;
    if (IM.UI.panel || IM.UI.popupIsOpen()) return true;
    var p = X.player.p;
    return !zoneId() && Math.hypot(p.x - 14, p.z - 24) < 11 && !carry; // Startplatz
  }
  Br.shielded = shielded;
  /** für die Mitspieler: Leben in Prozent und Zeichen (1 geschützt, 2 K.O., 4 trägt etwas) */
  Br.net = function () {
    if (!X || !G.data) return null;
    return { h: Math.max(0, Math.round((me.hp / me.max) * 100)), g: (shielded() && me.ko <= 0 ? 1 : 0) | (me.ko > 0 ? 2 : 0) | (carry ? 4 : 0) };
  };
  Br.speed = function () {
    if (me.ko > 0) return 0;
    var k = me.atk ? 0.3 : 1;
    if (me.slow > 0) k *= 0.6;
    if (carry) k *= carry.speed || 0.82;
    return k;
  };
  Br.locked = function () {
    return me.ko > 0;
  };

  // ------------------------------------------------------------------
  // Gegner
  // ------------------------------------------------------------------
  /**
   * o: { id, zone, kind, name, icon, x, z, lv, hp, dmg, speed, see, leash, r, h, reach, wind, rest,
   *      hostile, human(bool), look, make() -> Object3D, anim(g,mob,dt), respawn, sec, xp, onKo(mob), boss, stay, tint }
   */
  Br.mob = function (o) {
    var lv = o.lv || 1;
    var m = {
      o: o,
      id: o.id,
      zone: o.zone || "",
      name: o.name,
      x: o.x,
      z: o.z,
      y: 0,
      hx: o.x,
      hz: o.z,
      face: Math.random() * 6.28,
      max: o.hp || Math.round(26 + lv * 13),
      dmg: o.dmg || 5 + lv * 1.6,
      sp: o.speed || 11,
      see: o.see === undefined ? 24 : o.see,
      leash: o.leash || 46,
      r: o.r || 1.4,
      h: o.h || 6,
      reach: o.reach || 5.2,
      wind: o.wind || 0.55,
      rest: o.rest || 0.9,
      st: "idle",
      t: Math.random() * 3,
      vx: 0,
      vz: 0,
      mad: false,
      ph: Math.random() * 6,
      sq: 0,
      lv: lv,
    };
    m.hp = m.max;
    m.y = floorAt(o.x, o.z);
    mobs.push(m);
    return m;
  };
  Br.mobs = function () {
    return mobs;
  };
  Br.removeMob = function (m) {
    hideMob(m);
    var i = mobs.indexOf(m);
    if (i >= 0) mobs.splice(i, 1);
  };
  Br.clearZone = function (z) {
    mobs
      .filter(function (m) {
        return m.zone === z;
      })
      .forEach(Br.removeMob);
  };
  function showMob(m) {
    if (m.g) return;
    var o = m.o;
    m.g = o.make ? o.make() : Mdl.human(o.look || Mdl.lookFor(Mdl.hash(o.name + o.id), "Rare", {}));
    if (o.scale) m.g.scale.setScalar(o.scale);
    m.s0 = m.g.scale.x;
    m.human = !!m.g.userData.limbs;
    if (o.weapon && m.human && m.g.userData.limbs.wrR) {
      var w = o.weapon();
      if (w) m.g.userData.limbs.wrR.add(w);
    }
    m.g.traverse(function (q) {
      if (q.isMesh) q.castShadow = X.Q >= 1 && !(q.material && q.material.transparent);
    });
    X.dynGroup.add(m.g);
    m.lab = X.addLabel("wl-mob", "", m.x, m.y + m.h, m.z, o.boss ? 120 : 46);
    m.sig = "";
    place(m, 0);
  }
  function hideMob(m) {
    if (!m.g) return;
    X.dynGroup.remove(m.g);
    X.disposeTree(m.g);
    X.removeLabel(m.lab);
    m.g = m.lab = null;
  }
  function label(m) {
    var show = m.hp > 0;
    var pct = Math.max(0, Math.round((m.hp / m.max) * 50) * 2);
    var bar = m.hp < m.max || m.mad || m.o.boss;
    var sig = (show ? 1 : 0) + "|" + (bar ? pct : -1) + "|" + (m.st === "wind" ? 1 : 0) + "|" + (m.say || "");
    if (sig === m.sig) return;
    m.sig = sig;
    m.lab.hideFight = !show;
    m.lab.el.innerHTML =
      (m.say ? '<div class="wl-bubble">' + esc(m.say) + "</div>" : "") +
      (m.st === "wind" ? '<i class="mob-warn">❗</i>' : "") +
      '<span class="mob-n">' + (m.o.icon || "") + " " + esc(m.name) + ' <em>Lv ' + m.lv + "</em></span>" +
      (bar ? '<span class="mob-hp"><i style="width:' + pct + '%"></i></span>' : "");
    m.lab.h = 0;
  }
  Br.say = function (m, text, sec) {
    m.say = text;
    m.sayT = sec || 3;
  };
  function dirTo(m, x, z) {
    return Math.atan2(x - m.x, z - m.z);
  }
  function turn(a, b, k) {
    var d = b - a;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return a + d * Math.min(1, k);
  }
  function setSt(m, st, t) {
    m.st = st;
    m.t = t || 0;
  }
  function solidAt(m, x, z) {
    return X.blocked(x, m.y + 1.6, z);
  }
  function walk(m, a, sp, dt) {
    m.face = turn(m.face, a, dt * 9);
    var nx = m.x + Math.sin(m.face) * sp * dt;
    var nz = m.z + Math.cos(m.face) * sp * dt;
    if (!solidAt(m, nx, m.z)) m.x = nx;
    else m.side = m.side || (Math.random() < 0.5 ? 1 : -1);
    if (!solidAt(m, m.x, nz)) m.z = nz;
    if (solidAt(m, nx, nz)) {
      // seitlich vorbei
      m.face += (m.side || 1) * dt * 7;
    }
    m.mv = sp;
  }
  function tickMob(m, dt, me3) {
    var o = m.o;
    var dx = me3.x - m.x;
    var dz = me3.z - m.z;
    var d = Math.hypot(dx, dz);
    m.mv = 0;
    m.t -= dt;
    if (m.sayT > 0) {
      m.sayT -= dt;
      if (m.sayT <= 0) m.say = "";
    }
    // Rückstoß
    if (Math.abs(m.vx) + Math.abs(m.vz) > 0.2) {
      var kx = m.x + m.vx * dt;
      var kz = m.z + m.vz * dt;
      if (!solidAt(m, kx, kz)) {
        m.x = kx;
        m.z = kz;
      }
      var fr = Math.exp(-dt * 5);
      m.vx *= fr;
      m.vz *= fr;
    }
    m.sq = Math.max(0, m.sq - dt * 4);
    if (m.st === "ko") {
      m.kt += dt;
      if (m.kt > 1.6 && m.g) hideMob(m);
      if (m.t <= 0 && o.respawn !== 0 && d > 26) {
        m.x = m.hx;
        m.z = m.hz;
        m.y = floorAt(m.x, m.z);
        m.hp = m.max;
        m.mad = false;
        setSt(m, "idle", 1);
      }
      return;
    }
    var target = !blocked() && me.ko <= 0 && !(IM.UI.panel || IM.UI.popupIsOpen());
    var away = Math.hypot(m.x - m.hx, m.z - m.hz);
    if (!m.mad && o.hostile && target && d < m.see && Math.abs(me3.y - m.y) < 9 && me.inv <= 0 && away < m.leash) {
      m.mad = true;
      sfx("tick", 0.4);
      if (o.shout) Br.say(m, o.shout, 2);
    }
    if (m.mad && (away > m.leash || d > m.leash * 1.3 || (!target && m.st !== "wind" && m.st !== "hit"))) {
      m.mad = false;
      setSt(m, "back", 6);
    }
    if (o.think && o.think(m, dt, d, dx, dz)) {
      /* eigene Regeln */
    } else if (m.st === "stun") {
      if (m.t <= 0) setSt(m, "idle", 0);
    } else if (m.st === "wind") {
      m.face = turn(m.face, dirTo(m, me3.x, me3.z), dt * 5);
      if (m.t <= 0) {
        setSt(m, "hit", 0.32);
        m.vx += Math.sin(m.face) * 20;
        m.vz += Math.cos(m.face) * 20;
        sfx("whoosh", 0.4);
        if (o.strike) o.strike(m);
        var reach = m.reach + 0.8;
        var ahead = Math.cos(Math.atan2(dx, dz) - m.face) > 0.2;
        if (d < reach && ahead && Math.abs(me3.y - m.y) < (o.tall || 3.2)) Br.hurt(m.dmg, dx / (d || 1), dz / (d || 1), { from: m, heavy: o.boss || o.heavy });
      }
    } else if (m.st === "hit") {
      if (m.t <= 0) setSt(m, "rest", m.rest * (0.7 + Math.random() * 0.6));
    } else if (m.mad) {
      if (m.st === "rest" && m.t > 0) {
        // etwas umkreisen, damit man Zeit zum Zuschlagen hat
        m.face = turn(m.face, dirTo(m, me3.x, me3.z), dt * 6);
        if (d < m.reach * 0.7) walk(m, dirTo(m, me3.x, me3.z) + Math.PI, m.sp * 0.4, dt);
      } else if (d > m.reach * 0.82) walk(m, dirTo(m, me3.x, me3.z), m.sp, dt);
      else if (attackers() < 2 || o.boss) {
        setSt(m, "wind", m.wind);
        sfx("charge", 0.18);
      } else m.face = turn(m.face, dirTo(m, me3.x, me3.z), dt * 6);
    } else if (m.st === "back") {
      if (away < 3 || m.t <= 0) setSt(m, "idle", 1);
      else walk(m, dirTo(m, m.hx, m.hz), m.sp * 0.8, dt);
      m.hp = Math.min(m.max, m.hp + m.max * dt * 0.25);
    } else if (m.st === "roam") {
      walk(m, m.dir, m.sp * 0.36, dt);
      if (m.t <= 0 || away > (o.roam || 12)) {
        if (away > (o.roam || 12)) m.dir = dirTo(m, m.hx, m.hz);
        else setSt(m, "idle", 1.5 + Math.random() * 3);
        if (m.t <= 0 && m.st === "roam") m.t = 1.5;
      }
    } else if (m.t <= 0 && !o.stay) {
      m.dir = away > (o.roam || 12) * 0.7 ? dirTo(m, m.hx, m.hz) : Math.random() * 6.28;
      setSt(m, "roam", 1.5 + Math.random() * 2.5);
    }
    // nicht ineinander stehen
    if (d < m.r + 1 && d > 0.01 && m.st !== "hit") {
      m.x -= (dx / d) * dt * 6;
      m.z -= (dz / d) * dt * 6;
    }
    for (var i = 0; i < mobs.length; i++) {
      var q = mobs[i];
      if (q === m || !q.g || q.st === "ko") continue;
      var ex = m.x - q.x;
      var ez = m.z - q.z;
      var ed = Math.hypot(ex, ez);
      if (ed < m.r + q.r + 0.6 && ed > 0.01) {
        m.x += (ex / ed) * dt * 5;
        m.z += (ez / ed) * dt * 5;
      }
    }
  }
  function attackers() {
    var n = 0;
    mobs.forEach(function (m) {
      if (m.st === "wind" || m.st === "hit") n++;
    });
    return n;
  }
  function place(m, dt) {
    if (!m.g) return;
    var fy = floorAt(m.x, m.z, m.y + 2);
    m.y += (fy - m.y) * Math.min(1, dt ? dt * 12 : 1);
    var g = m.g;
    g.position.set(m.x, m.y + (m.o.hover || 0), m.z);
    g.rotation.y = m.face;
    m.ph += dt * (m.mv > 0 ? 4 + m.mv * 0.75 : 1);
    if (m.o.anim) m.o.anim(g, m, dt, clock);
    else if (m.human) {
      var mode = "idle";
      var t = clock + m.ph;
      if (m.st === "ko") {
        mode = "fall";
        t = Math.min(1, m.kt / 0.7);
      } else if (m.st === "wind") {
        mode = m.o.slam ? "slam" : "hook";
        t = 0.12 * (1 - m.t / m.wind);
      } else if (m.st === "hit") {
        mode = m.o.slam ? "slam" : "hook";
        t = 0.3 + (1 - m.t / 0.32) * 0.5;
      } else if (m.st === "stun") mode = "idle";
      else if (m.o.pose && !m.mv) mode = m.o.pose;
      else if (m.mv > 0) {
        mode = m.o.carries ? "carry" : "walk";
        t = m.ph;
      }
      Mdl.animHuman(g, t, mode, m.mv > 0 ? Math.min(1, m.mv / 9) : 1);
      Mdl.blendHuman(g, dt, m.st === "hit" ? 26 : 14);
    } else {
      // Monster ohne Gelenke: wippen, ausholen, zustoßen, umkippen
      var s = m.s0;
      var hop = m.mv > 0 ? Math.abs(Math.sin(m.ph)) * 0.5 : Math.sin(clock * 2 + m.ph) * 0.06 + 0.06;
      var lean = 0;
      var sy = 1 + Math.sin(clock * 3 + m.ph) * 0.03 - m.sq * 0.35;
      if (m.st === "wind") {
        lean = -0.4 * (1 - m.t / m.wind);
        sy += 0.12 * (1 - m.t / m.wind);
      } else if (m.st === "hit") lean = 0.45 * Math.max(0, m.t / 0.32);
      if (m.st === "ko") {
        var k = Math.min(1, m.kt / 0.5);
        g.rotation.z = k * 1.5;
        sy = 1;
        s *= m.kt > 1.1 ? Math.max(0.01, 1 - (m.kt - 1.1) * 2) : 1;
        hop = 0;
      } else g.rotation.z = m.mv > 0 ? Math.sin(m.ph) * 0.06 : 0;
      g.rotation.x = lean;
      g.position.y += hop;
      g.scale.set(s * (2 - sy), s * sy, s * (2 - sy));
    }
    if (m.lab) {
      m.lab.pos.set(m.x, m.y + m.h + (m.o.hover || 0) + 0.8, m.z);
      label(m);
    }
  }

  // ------------------------------------------------------------------
  // Treffer
  // ------------------------------------------------------------------
  function pop(x, y, z, text, cls) {
    var L = X.addLabel("wl-dmg " + (cls || ""), text, x + (Math.random() - 0.5) * 1.6, y, z, 200);
    L.always = true;
    pops.push({ L: L, t: 0 });
    if (pops.length > 12) {
      X.removeLabel(pops[0].L);
      pops.shift();
    }
  }
  Br.pop = pop;
  var pops = [];
  function tickPops(dt) {
    for (var i = pops.length - 1; i >= 0; i--) {
      var p = pops[i];
      p.t += dt;
      p.L.pos.y += dt * (5 - p.t * 4);
      p.L.el.style.opacity = p.t > 0.5 ? Math.max(0, 1 - (p.t - 0.5) / 0.35) : 1;
      if (p.t > 0.85) {
        X.removeLabel(p.L);
        pops.splice(i, 1);
      }
    }
  }
  function spark(x, y, z, heavy, col) {
    Pl.sparkle(heavy ? 16 : 8, x, y, z, col || [1, 0.8, 0.35], heavy ? 17 : 11, heavy ? 1.2 : 0.8);
    if (V && X.Q > 0) V.flare(x, y, z, heavy ? 9 : 5.5, { color: 0xffe0a0, life: 0.14 });
  }
  /** einen Gegner treffen */
  Br.hitMob = function (m, dmg, dx, dz, heavy) {
    if (m.st === "ko" || m.hp <= 0) return;
    if (m.o.guard && m.o.guard(m, dx, dz)) {
      pop(m.x, m.y + m.h * 0.8, m.z, "BLOCK", "blk");
      sfx("block", 0.6);
      return;
    }
    var crit = Math.random() < 0.12;
    dmg = Math.max(1, Math.round(dmg * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1)));
    m.hp -= dmg;
    m.mad = true;
    m.sq = 1;
    pop(m.x, m.y + m.h * 0.85, m.z, String(dmg) + (crit ? "!" : ""), crit ? "crit" : "");
    spark(m.x - dx * m.r, m.y + m.h * 0.55, m.z - dz * m.r, heavy || crit, m.o.blood);
    sfx(heavy ? "heavy" : "punch", heavy ? 0.75 : 0.6);
    if (IM.Items && IM.Touch && root.navigator.vibrate && heavy)
      try {
        root.navigator.vibrate(18);
      } catch (e) {
        /* egal */
      }
    var kn = (m.o.boss ? 3 : heavy ? 24 : 9) / Math.max(1, m.r * 0.6);
    m.vx += dx * kn;
    m.vz += dz * kn;
    if (m.human) Mdl.flinch(m.g, heavy ? 1 : 0.6, Math.random() * 2 - 1);
    if (!m.o.boss && (heavy || m.st !== "wind")) setSt(m, "stun", heavy ? 0.7 : 0.28);
    if (m.o.onHit) m.o.onHit(m, dmg);
    if (m.hp <= 0) koMob(m, dx, dz);
  };
  function koMob(m, dx, dz) {
    m.hp = 0;
    m.kt = 0;
    m.mad = false;
    setSt(m, "ko", m.o.respawn === undefined ? 40 : m.o.respawn || 9e9);
    m.vx = dx * 22;
    m.vz = dz * 22;
    sfx(m.o.boss ? "boom" : "heavy", 0.8);
    X.cam.shake = Math.max(X.cam.shake || 0, m.o.boss ? 1 : 0.35);
    var o = m.o;
    var d = Br.data();
    d.Mobs++;
    P.addCounter("Mob");
    for (var i = 0; i < (o.boss ? 26 : 9); i++) Pl.puff({ x: m.x, y: m.y + 2.5, z: m.z, vx: (Math.random() - 0.5) * 13, vy: 9 + Math.random() * 8, vz: (Math.random() - 0.5) * 13, s: 0.75, life: 1.1, c: [1, 0.78, 0.18], a: 1, g: 26 });
    if (o.sec !== 0) {
      var cash = IM.Extra.pay((o.sec || 5 + m.lv * 0.8) * Pl.fair("mob" + m.id, 25));
      pop(m.x, m.y + m.h + 1.2, m.z, "+" + cash, "gold");
      sfx("coins", 0.5);
    }
    P.addXp(o.xp || 3 + Math.floor(m.lv / 2));
    if (!o.boss && Math.random() < 0.035 && IM.Items) {
      var id = IM.Items.roll(false);
      IM.Items.add(id, 1);
      IM.UI.toast("🎁 " + esc(m.name) + " hat etwas verloren: " + IM.Items.def(id).Icon + " " + IM.Items.def(id).Name, "gold");
    }
    if (o.onKo) o.onKo(m);
    listeners.forEach(function (fn) {
      fn(m);
    });
    P.ensureQuests();
  }
  var listeners = [];
  /** fn(mob) bei jedem besiegten Gegner */
  Br.onKo = function (fn) {
    listeners.push(fn);
  };

  /** ich werde getroffen. dx,dz = Richtung des Stoßes */
  Br.hurt = function (dmg, dx, dz, o) {
    o = o || {};
    if (me.ko > 0 || me.inv > 0 || blocked() || Br.god) return false;
    dmg = Math.max(1, Math.round(dmg));
    me.hp -= dmg;
    me.hurtAt = clock;
    fightT = clock;
    me.flash = 1;
    var p = X.player;
    var kn = o.heavy ? 34 : 17;
    p.v.x += dx * kn;
    p.v.z += dz * kn;
    if (o.heavy) p.v.y = Math.max(p.v.y, 16);
    Mdl.flinch(p.model, o.heavy ? 1 : 0.7, Math.random() * 2 - 1);
    pop(p.p.x, p.p.y + 6, p.p.z, "-" + dmg, "me");
    spark(p.p.x + dx * -1, p.p.y + 3.4, p.p.z + dz * -1, o.heavy, [1, 0.35, 0.3]);
    sfx(o.heavy ? "heavy" : "punch", 0.7);
    X.cam.shake = Math.max(X.cam.shake || 0, o.heavy ? 0.8 : 0.4);
    if (carry) {
      carry.grip = (carry.grip || 1) - (o.heavy ? 2 : 1);
      if (carry.grip <= 0) dropCarry("hit");
      else IM.UI.toast("😬 Halt ihn fest! Noch " + carry.grip + "x getroffen, dann fällt er runter.", "warn");
    }
    if (me.hp <= 0) knockOut(o);
    return true;
  };
  function knockOut(o) {
    me.hp = 0;
    me.ko = me.koDur;
    me.atk = null;
    me.queue = false;
    Br.data().Down++;
    dropCarry("ko");
    X.clearInput();
    sfx("sad", 0.5);
    IM.UI.toast(o.name ? "💫 " + esc(o.name) + " hat dich umgehauen! Gleich stehst du wieder." : "💫 Umgehauen! Gleich stehst du wieder.", "warn");
  }
  function standUp() {
    me.ko = 0;
    me.inv = 3;
    me.hp = Br.maxHp();
    mobs.forEach(function (m) {
      if (m.mad) {
        m.mad = false;
        setSt(m, "back", 6);
      }
    });
    if (zoneId()) IM.World.respawn(true);
    Pl.sparkle(20, X.player.p.x, X.player.p.y + 3, X.player.p.z, [0.6, 1, 0.7], 9, 1.1);
    sfx("sparkle", 0.6);
  }
  Br.heal = function (n) {
    var was = me.hp;
    me.hp = Math.min(Br.maxHp(), me.hp + n);
    if (X && me.hp > was) pop(X.player.p.x, X.player.p.y + 6.5, X.player.p.z, "+" + Math.round(me.hp - was) + " ❤️", "heal");
  };

  // ------------------------------------------------------------------
  // Tragen (geklaute Manager)
  // ------------------------------------------------------------------
  /** c: { g: Object3D, speed, drop(why) } */
  Br.setCarry = function (c) {
    if (carry && carry.g && carry.g.parent) carry.g.parent.remove(carry.g);
    carry = c;
    if (c && c.g) {
      X.dynGroup.add(c.g);
      Pl.dismount(true);
    }
    if (IM.Net && IM.Net.sendNow) IM.Net.sendNow();
  };
  Br.carrying = function () {
    return carry;
  };
  function dropCarry(why) {
    if (!carry) return;
    var c = carry;
    Br.setCarry(null);
    if (c.drop) c.drop(why);
  }
  Br.dropCarry = dropCarry;

  // ------------------------------------------------------------------
  // Zuschlagen
  // ------------------------------------------------------------------
  var CLIPS = ["punchL", "punchR", "hook"];
  var BCLIPS = ["slashR", "slashL", "slashDown"];
  var DUR = [0.34, 0.34, 0.5];
  function targets(maxD) {
    var p = X.player.p;
    var out = [];
    mobs.forEach(function (m) {
      if (!m.g || m.st === "ko" || m.o.friend) return;
      var d = Math.hypot(m.x - p.x, m.z - p.z) - m.r * 0.7;
      if (d < maxD && Math.abs(m.y - p.y) < 7) out.push({ d: d, x: m.x, y: m.y, z: m.z, mob: m, calm: !m.mad && !m.o.hostile });
    });
    // Friedliche Spieler dürfen nur Diebe hauen, die gerade etwas tragen
    var calm = Br.isPeace() || (G.data.PlayerLevel || 1) < SAFE_LV;
    var ps = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    Object.keys(ps).forEach(function (id) {
      var q = ps[id];
      if (!q.name || (calm && !(q.flags & 4))) return;
      var d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < maxD && Math.abs(q.y - p.y) < 6) out.push({ d: d, x: q.x, y: q.y, z: q.z, peer: q, id: id });
    });
    return out;
  }
  function nearest(maxD) {
    var best = null;
    targets(maxD).forEach(function (t) {
      // wer angreift, zählt vor friedlichen Leuten
      var s = t.d + (t.calm ? 5 : 0);
      if (!best || s < best.s) best = { s: s, t: t };
    });
    return best ? best.t : null;
  }
  Br.near = function (d) {
    return X && !blocked() ? nearest(d || 12) : null;
  };
  Br.punch = function () {
    if (!X || blocked() || me.ko > 0) return false;
    Pl.dismount(true);
    if (carry) {
      dropCarry("throw");
      return true;
    }
    if (IM.Winter && IM.Winter.throwBall()) return true;
    if (me.atk) {
      me.queue = me.atk.t > 0.1;
      return true;
    }
    if (me.cd > 0) return false;
    var s = clock - me.stepAt < 0.75 ? (me.step + 1) % 3 : 0;
    me.step = s;
    var blade = Br.data().Blade > 0;
    me.atk = { t: 0, dur: DUR[s], step: s, clip: (blade ? BCLIPS : CLIPS)[s], done: false };
    var p = X.player;
    var t = nearest(12);
    if (t) {
      var a = Math.atan2(t.x - p.p.x, t.z - p.p.z);
      p.face = a;
      var go = clamp((t.d - 2.6) * 6, 0, 34);
      p.v.x += Math.sin(a) * go;
      p.v.z += Math.cos(a) * go;
      fightT = clock;
    } else {
      p.v.x += Math.sin(p.face) * 6;
      p.v.z += Math.cos(p.face) * 6;
    }
    sfx(blade ? "slash" : "whoosh", 0.35);
    return true;
  };
  /** nur die Bewegung (Schneeball werfen) */
  Br.swing = function () {
    me.atk = { t: 0, dur: 0.27, step: 0, clip: CLIPS[0], done: true };
  };
  function strike(a) {
    var p = X.player;
    var heavy = a.step === 2;
    var dmg = Br.damage() * (heavy ? 1.7 : 1);
    if (V && X.Q > 0 && Br.data().Blade > 0) V.slash(p.p.x, p.p.y + 3.4, p.p.z, { yaw: p.face, dir: a.step === 1 ? -1 : 1, tilt: a.step === 2 ? 1.2 : 0.2, r: 5.4, color: [0xffffff, 0xffe0a0, 0xe8f4ff, 0x9affa0, 0xffd070, 0xb0a0ff, 0xffc040][Br.data().Blade], dur: 0.24 });
    var n = 0;
    targets(REACH + (Br.data().Blade > 0 ? 1 : 0)).forEach(function (t) {
      var ang = Math.atan2(t.x - p.p.x, t.z - p.p.z) - p.face;
      if (Math.cos(ang) < 0.15 && t.d > 1.5) return;
      if (n >= 3) return;
      n++;
      var dx = t.x - p.p.x;
      var dz = t.z - p.p.z;
      var l = Math.hypot(dx, dz) || 1;
      if (t.mob) Br.hitMob(t.mob, dmg, dx / l, dz / l, heavy);
      else hitPeer(t, dx / l, dz / l, a.step);
    });
    if (n) {
      fightT = clock;
      X.cam.shake = Math.max(X.cam.shake || 0, heavy ? 0.45 : 0.22);
      if (X.cam.kick !== undefined) X.cam.kick = heavy ? -4 : -1.5;
    } else if (Br.onMiss) Br.onMiss(p.p.x + Math.sin(p.face) * 4, p.p.y, p.p.z + Math.cos(p.face) * 4, dmg);
  }
  /** Rundumschlag mit Schockwelle (alle 7 s) - nur in den Abenteuer-Gebieten, in der normalen Welt gibt es nur Schläge */
  Br.power = function () {
    if (!X || !zoneId() || blocked() || me.ko > 0 || me.pow > 0 || carry) return false;
    me.pow = 7;
    me.atk = { t: 0, dur: 0.62, step: 3, clip: "slam", done: false, big: true };
    X.player.v.y = 24;
    X.player.onGround = false;
    fightT = clock;
    sfx("riser", 0.4);
    return true;
  };
  function blast() {
    var p = X.player.p;
    var col = (IM.Combat && IM.Combat.playerStats && IM.Combat.power(IM.Combat.playerStats().power).Color) || 0xffc04a;
    if (typeof col === "string") col = parseInt(col.replace("#", ""), 16) || 0xffc04a;
    sfx("boom", 0.6);
    X.cam.shake = 0.9;
    if (V) {
      V.shock(p.x, p.z, 15, col, 0.5, p.y);
      if (X.Q > 0) V.crack(p.x, p.z, 7, col, 1.4, p.y + 0.12);
      V.flare(p.x, p.y + 1, p.z, 16, { color: col, life: 0.25 });
    }
    Pl.dust(12, p.x, p.y, p.z, 12, 2.4, 3);
    targets(12.5).forEach(function (t) {
      var dx = t.x - p.x;
      var dz = t.z - p.z;
      var l = Math.hypot(dx, dz) || 1;
      if (t.mob) Br.hitMob(t.mob, Br.damage() * 2.2, dx / l, dz / l, true);
      else hitPeer(t, dx / l, dz / l, 3);
    });
  }
  function tickAtk(dt) {
    var a = me.atk;
    if (!a) return;
    a.t += dt;
    if (!a.done && a.t >= a.dur * (a.big ? 0.5 : 0.3)) {
      a.done = true;
      if (a.big) {
        X.player.v.y = Math.min(X.player.v.y, -40);
        blast();
      } else strike(a);
    }
    if (a.t >= a.dur) {
      me.atk = null;
      me.stepAt = clock;
      me.cd = a.step === 2 ? 0.16 : 0.02;
      if (me.queue) {
        me.queue = false;
        me.cd = 0;
        Br.punch();
      }
    }
  }
  /** Haltung der eigenen Figur */
  Br.pose = function () {
    if (!X) return null;
    if (me.ko > 0) return me.ko < 0.6 ? { mode: "getup", t: 1 - me.ko / 0.6 } : { mode: "fall", t: Math.min(1, (me.koDur - me.ko) / 0.7) };
    if (me.atk) return { mode: me.atk.clip, t: Math.min(1, me.atk.t / me.atk.dur) };
    if (carry && !Pl.mode()) return { mode: "carry", t: X.player.phase, amt: X.player.speed > 0.05 ? 1 : 0 };
    return null;
  };
  /** Zahl für die Mitspieler */
  Br.code = function () {
    if (me.ko > 0) return me.ko < 0.6 ? 46 : 43;
    if (me.atk) return me.atk.big ? 47 : 40 + me.atk.step;
    if (carry) return X.player.speed > 0.05 ? 44 : 45;
    return -1;
  };
  var NETPOSE = { 40: ["punchL", 0.34], 41: ["punchR", 0.34], 42: ["hook", 0.5], 43: ["fall", 0.7], 46: ["getup", 0.6], 47: ["slam", 0.62] };
  /** andere Spieler zeichnen; true = erledigt */
  Br.remote = function (r, p, dt, a) {
    var M = r.g;
    if (a === 44 || a === 45) {
      r.cph = (r.cph || 0) + dt * 12;
      Mdl.animHuman(M, r.cph, "carry", a === 44 ? 1 : 0);
      return true;
    }
    var q = NETPOSE[a];
    if (!q) return false;
    Mdl.animHuman(M, Math.min(1, r.t / q[1]), q[0], 1);
    return true;
  };

  // ------------------------------------------------------------------
  // Mitspieler
  // ------------------------------------------------------------------
  function hitPeer(t, dx, dz, step) {
    var q = t.peer;
    if (q.flags & 3) {
      if (!(q.flags & 2)) {
        pop(q.x, q.y + 6.5, q.z, q.level < SAFE_LV ? "🌱 neu hier" : "🕊️ geschützt", "blk");
        sfx("block", 0.4);
      }
      return;
    }
    spark(q.x - dx, q.y + 3.4, q.z - dz, step >= 2);
    sfx(step >= 2 ? "heavy" : "punch", 0.6);
    IM.Net.sendBrawl(t.id, { k: "hit", s: step });
  }
  var from = {}; // id -> { t, n, w }
  var paid = {};
  /** Nachricht eines Mitspielers (schon grob geprüft) */
  Br.onMsg = function (id, m, peer) {
    if (!X || !G.data) return;
    if (m.k === "hit") {
      if (shielded()) return;
      var p = X.player.p;
      var dx = p.x - peer.x;
      var dz = p.z - peer.z;
      var d = Math.hypot(dx, dz);
      if (d > (m.s === 3 ? 20 : 15) || Math.abs(p.y - peer.y) > 9) return;
      var f = from[id] || (from[id] = { t: 0, pw: 0 });
      var t = now();
      if (t - f.t < 0.2 || (m.s === 3 && t - f.pw < 6)) return;
      f.t = t;
      if (m.s === 3) f.pw = t;
      lastBy = { id: id, name: peer.name, t: t };
      Br.hurt([8, 8, 13, 18][m.s], dx / (d || 1), dz / (d || 1), { name: peer.name, heavy: m.s >= 2 });
      if (me.hp <= 0) IM.Net.sendBrawl(id, { k: "ko" });
    } else if (m.k === "ko") {
      var q = paid[id];
      if (q && now() - q < 90) return;
      paid[id] = now();
      var dd = Br.data();
      dd.Kos++;
      P.addCounter("Mob");
      P.addXp(8);
      IM.UI.toast("🥊 " + esc(peer.name) + " umgehauen! +" + IM.Extra.pay(25), "gold");
      sfx("fanfare", 0.4);
      P.ensureQuests();
    }
  };
  var lastBy = null;
  Br.lastBy = function () {
    return lastBy;
  };

  // ------------------------------------------------------------------
  // Raufbolde in der Hauptwelt: friedlich, bis man sie haut
  // ------------------------------------------------------------------
  var LINES = ["Na, traust du dich?", "Hau mich doch!", "Ich bin stärker als du!", "Meine Mine ist größer!", "Suchst du Streit?"];
  function spawnRowdies() {
    var spots = [[-58, 96], [44, 121], [-110, 30], [104, 32], [20, 168]];
    IM.Raid.RIVALS.forEach(function (rv, i) {
      Br.mob({
        id: "rowdy" + i,
        name: rv.Name,
        icon: rv.Icon,
        x: spots[i][0],
        z: spots[i][1],
        lv: [2, 5, 9, 15, 24][i],
        speed: 14 + i,
        roam: 26,
        see: 0,
        leash: 60,
        respawn: 60,
        sec: 10 + i * 4,
        xp: 6 + i * 3,
        look: rivalLook(i),
      });
    });
  }
  function rivalLook(i) {
    var L = Mdl.lookFor(Mdl.hash(IM.Raid.RIVALS[i].Name), ["Common", "Rare", "Epic", "Legendary", "Mythic"][i], { name: ["Kuno", "Greta", "Otto", "Helga", "Emil"][i] });
    if (i === 2) {
      L.hat = "none";
      L.wear = "viking";
    }
    return L;
  }
  Br.rivalLook = rivalLook;
  var chatT = 9;

  // ------------------------------------------------------------------
  // Anzeige: Knöpfe und eigenes Leben
  // ------------------------------------------------------------------
  var btn = null;
  var pbtn = null;
  var hpEl = null;
  var hitEl = null;
  function buildUi() {
    var tu = doc.getElementById("touchUi");
    btn = doc.createElement("button");
    btn.className = "tbtn tbtn-punch";
    btn.id = "punchBtn";
    btn.setAttribute("aria-label", "Schlagen");
    btn.textContent = "👊";
    pbtn = doc.createElement("button");
    pbtn.className = "tbtn tbtn-pow";
    pbtn.id = "powBtn";
    pbtn.setAttribute("aria-label", "Rundumschlag");
    pbtn.innerHTML = "💥<i></i>";
    tu.appendChild(btn);
    tu.appendChild(pbtn);
    btn.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Br.punch();
    });
    pbtn.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      Br.power();
    });
    hpEl = doc.createElement("div");
    hpEl.className = "br-hp";
    hpEl.hidden = true;
    hpEl.innerHTML = '<span>❤️</span><div><i></i></div><b></b>';
    doc.getElementById("app").appendChild(hpEl);
    hitEl = doc.createElement("div");
    hitEl.className = "br-hit";
    doc.getElementById("app").appendChild(hitEl);
    doc.addEventListener("keydown", function (e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || IM.UI.panel || IM.UI.popupIsOpen()) return;
      if (e.code === "KeyF") Br.punch();
      else if (e.code === "KeyR") Br.power();
    });
  }
  var uiSig = "";
  function tickUi() {
    var fightNow = clock - fightT < 6 || me.hp < me.max;
    var show = fightNow && !blocked();
    var wb = IM.Winter ? IM.Winter.balls() : 0;
    var ico = carry ? "🫳" : wb ? "❄️" : Br.BLADES[Br.data().Blade].Icon;
    if (btn.dataset.n !== String(wb || "")) btn.dataset.n = String(wb || "");
    var sig = (show ? Math.round((me.hp / me.max) * 100) : -1) + "|" + ico + "|" + Math.ceil(me.pow) + "|" + me.max;
    if (sig !== uiSig) {
      uiSig = sig;
      hpEl.hidden = !show;
      if (show) {
        hpEl.querySelector("i").style.width = (me.hp / me.max) * 100 + "%";
        hpEl.querySelector("b").textContent = Math.max(0, Math.ceil(me.hp));
        hpEl.classList.toggle("low", me.hp < me.max * 0.35);
      }
      btn.textContent = ico;
      pbtn.style.setProperty("--cd", clamp(me.pow / 7, 0, 1).toFixed(2));
      pbtn.classList.toggle("wait", me.pow > 0);
    }
    if (hitEl.__o !== (me.flash > 0.02)) {
      hitEl.__o = me.flash > 0.02;
      hitEl.style.display = hitEl.__o ? "block" : "none";
    }
    if (hitEl.__o) hitEl.style.opacity = me.flash.toFixed(2);
    var hot = !!nearest(16);
    if (btn.__hot !== hot) {
      btn.__hot = hot;
      doc.body.classList.toggle("foe", hot);
    }
  }

  // ------------------------------------------------------------------
  // jedes Bild
  // ------------------------------------------------------------------
  Br.tick = function (dt) {
    if (!X || !G.data) return;
    clock += dt;
    var P3 = X.player.p;
    me.max = Br.maxHp();
    if (me.hp > me.max) me.hp = me.max;
    me.cd = Math.max(0, me.cd - dt);
    me.pow = Math.max(0, me.pow - dt);
    me.inv = Math.max(0, me.inv - dt);
    me.slow = Math.max(0, me.slow - dt);
    me.flash = Math.max(0, me.flash - dt * 2.6);
    if (me.ko > 0) {
      me.ko -= dt;
      if (me.ko <= 0) standUp();
    } else if (clock - me.hurtAt > 5 && me.hp < me.max) me.hp = Math.min(me.max, me.hp + me.max * dt * 0.16);
    if (me.atk && blocked()) me.atk = null;
    tickAtk(dt);
    var z = zoneId();
    var hidden = Pl.busy() || IM.World.mineView;
    for (var i = mobs.length - 1; i >= 0; i--) {
      var m = mobs[i];
      var d = Math.hypot(m.x - P3.x, m.z - P3.z);
      var on = m.zone === z && d < (m.o.boss ? 190 : 110) && !hidden && !(m.o.off && m.o.off());
      if (!on) {
        if (m.g && (m.zone !== z || d > 135 || hidden || (m.o.off && m.o.off()))) hideMob(m);
        if (m.st === "ko") {
          m.t -= dt;
          if (m.t <= 0 && m.o.respawn !== 0) {
            m.hp = m.max;
            m.x = m.hx;
            m.z = m.hz;
            setSt(m, "idle", 1);
          }
        } else if (m.mad) {
          m.mad = false;
          setSt(m, "back", 6);
        }
        if (!m.g) continue;
      }
      if (!m.g && m.st !== "ko") {
        m.y = floorAt(m.x, m.z);
        showMob(m);
      }
      tickMob(m, dt, P3);
      if (m.g) place(m, dt);
      if (m.mad && d < 30) fightT = Math.max(fightT, clock - 4);
    }
    tickPops(dt);
    if (carry && carry.g) {
      var g = carry.g;
      g.position.set(P3.x + Math.sin(X.player.face) * 0.2, P3.y + 6.3, P3.z + Math.cos(X.player.face) * 0.2);
      g.rotation.set(-Math.PI / 2 + 0.05, 0, X.player.face + Math.PI / 2 + Math.sin(clock * 9) * 0.05, "YXZ");
      g.rotation.set(0, X.player.face + Math.PI / 2, Math.PI / 2 + Math.sin(clock * 10) * 0.06, "YXZ");
      if (g.userData.limbs) {
        Mdl.animHuman(g, clock * 2, "dive", 1);
        Mdl.blendHuman(g, dt, 12);
      }
      if (carry.tick) carry.tick(dt);
    }
    if (!z && !hidden) {
      chatT -= dt;
      if (chatT < 0) {
        chatT = 12 + Math.random() * 10;
        var r = mobs.filter(function (q) {
          return q.g && !q.mad && q.st !== "ko" && !q.zone && /^rowdy/.test(q.id) && Math.hypot(q.x - P3.x, q.z - P3.z) < 34;
        })[0];
        if (r && !P.inTutorial()) Br.say(r, LINES[Math.floor(Math.random() * LINES.length)], 3.5);
      }
    }
    tickUi();
  };

  Br.admin = {
    blade: function (n) {
      Br.data().Blade = clamp(Math.floor(+n || 0), 0, Br.BLADES.length - 1);
      return [true, "Waffe: " + Br.BLADES[Br.data().Blade].Name];
    },
    hearts: function (n) {
      Br.data().Hearts = clamp(Math.floor(+n || 0), 0, 20);
      me.hp = Br.maxHp();
      return [true, "❤️ " + Br.maxHp() + " Leben"];
    },
    god: function (on) {
      Br.god = !!on;
      return [true, Br.god ? "🛡️ Unverwundbar" : "Wieder verwundbar"];
    },
    boost: function (n) {
      Br.boost = clamp(+n || 1, 0.1, 1000);
      return [true, "💪 Schaden x" + Br.boost];
    },
    heal: function () {
      me.hp = Br.maxHp();
      me.pow = 0;
      return [true, "❤️ Geheilt"];
    },
    koAll: function () {
      var n = 0;
      mobs.forEach(function (m) {
        if (m.g && m.st !== "ko" && !m.o.friend) {
          Br.hitMob(m, m.max * 5, 0, 1, true);
          n++;
        }
      });
      return [n > 0, n ? "💥 " + n + " Gegner umgehauen" : "Hier ist kein Gegner"];
    },
    gang: function () {
      var p = X.player.p;
      for (var i = 0; i < 3; i++) Br.mob({ id: "gang" + Date.now() + i, zone: zoneId(), name: ["Rowdy", "Raufbold", "Rüpel"][i], icon: "😠", x: p.x + Math.sin(i * 2.1) * 14, z: p.z + Math.cos(i * 2.1) * 14, lv: Math.max(1, Math.min(30, G.data.PlayerLevel)), hostile: true, see: 60, respawn: 0 });
      return [true, "😠 Drei Raufbolde greifen an!"];
    },
  };

  Br.init = function () {
    if (X || !Pl.ready()) return;
    X = Pl.X;
    T = X.THREE;
    void T;
    V = IM.Vfx && IM.Vfx.init && IM.Vfx.init() ? IM.Vfx : null;
    Mdl = IM.Models;
    me.max = Br.maxHp();
    me.hp = me.max;
    buildUi();
    spawnRowdies();
  };
})(typeof window !== "undefined" ? window : globalThis);
