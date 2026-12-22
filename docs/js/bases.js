/*
  bases.js - Rivalental: echte Basen, aus denen man Manager heraustragen kann
  ============================================================================
  Fünf starke Rivalen haben hier ihre Basis. Manager packen (E halten), zum
  eigenen Lager rennen, fertig. Wer getroffen wird, verliert ihn wieder.
  Die Basen der Mitspieler stehen in der Hauptwelt (street.js).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Zones || !IM.Raid) return;
  var G = IM.Game;
  var F = IM.Formulas;
  var P = IM.Progress;
  var Zs = IM.Zones;
  var Br = IM.Brawl;
  var Mdl = IM.Models;
  var Bs = {};
  IM.Bases = Bs;
  var X = null;
  var Z = null;
  var CAMP = [0, 62];
  var SPOT = [[-104, 8], [104, -4], [-128, -128], [128, -132], [0, -196]];
  var PLOT = []; // Mitspieler wohnen jetzt an der Straße in der Hauptwelt (street.js)
  var COL = [0xd8a03a, 0xd0623a, 0x4a5a78, 0xe0b83a, 0x7a4ad0];
  var WAYS = SPOT.concat(PLOT).map(function (p) {
    return [CAMP, [(CAMP[0] + p[0]) * 0.5 + p[1] * 0.08, (CAMP[1] + p[1]) * 0.5 - p[0] * 0.05], p];
  });
  WAYS.push([[0, 120], CAMP]);
  var POND = [-34, -66, 30];

  function esc(s) {
    return IM.UI.h.esc(String(s));
  }
  function wayDist(x, z) {
    var b = 1e9;
    for (var i = 0; i < WAYS.length; i++) b = Math.min(b, Zs.pathDist(WAYS[i], x, z));
    return b;
  }
  function height(x, z) {
    var r = Math.hypot(x, z);
    var h = 7 + (Zs.fbm(x * 0.013 + 5, z * 0.013 - 3, 4) - 0.5) * 26 + (Zs.fbm(x * 0.05, z * 0.05, 2) - 0.5) * 3;
    h = Math.max(4.6, h);
    var wd = wayDist(x, z);
    h = 6.2 + (h - 6.2) * (0.25 + 0.75 * Zs.smooth(6, 34, wd));
    [CAMP].concat(SPOT, PLOT).forEach(function (p, i) {
      var d = Math.hypot(x - p[0], z - p[1]);
      var R = i ? 22 : 17;
      h = 6 + (h - 6) * Zs.smooth(R, R + 20, d);
    });
    var pd = Math.hypot(x - POND[0], z - POND[1]);
    h = 0.8 + (h - 0.8) * Zs.smooth(POND[2] * 0.45, POND[2] + 6, pd);
    // Tafelberge rundherum
    if (r > 226) {
      var k = Zs.smooth(226, 262, r + (Zs.fbm(x * 0.03, z * 0.03, 2) - 0.5) * 30);
      var k2 = Zs.smooth(286, 330, r + (Zs.fbm(x * 0.02 + 9, z * 0.02, 2) - 0.5) * 50);
      h += k * (34 + 26 * Zs.fbm(x * 0.012, z * 0.012, 3)) + k2 * 46 + (Zs.fbm(x * 0.06, z * 0.06, 2) - 0.5) * 8 * k;
    }
    return h;
  }
  Zs.def({
    id: "tal",
    name: "Rivalental",
    icon: "🥷",
    text: "Klau Manager aus fremden Basen",
    ox: 3000,
    boden: function (x, z) { return wayDist(x - 3000, z) < 3 ? "erde" : "gras"; },
    oz: 0,
    R: 236,
    M: 130,
    lv: 3,
    height: height,
    paint: Zs.painter({ a: 0x7f9a35, b: 0xa8a548, dry: 0xb89a4a, way: wayDist, wayW: 5, water: 3, seed: 4, bare: SPOT.concat(PLOT, [CAMP]).map(function (p) { return [p[0], p[1], 13]; }) }),
    spawn: [0, 104, Math.PI],
    fog: [0xe8c898, 0.0017, 0.35],
    water: { y: 3, deep: 0x1c5e7a, shallow: 0x4ab0a8 },
    build: build,
    tick: tick,
  });

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var peds = []; // { base, j, x, y, z, m(Angebot), g, lab, peer, sig }
  var bases = [];
  function ring(z, cx, cz, r, open) {
    // Palisade mit Tor in Richtung open
    var n = Math.floor((2 * Math.PI * r) / 6);
    var list = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + open;
      var da = Math.abs(Math.atan2(Math.sin(a - open), Math.cos(a - open)));
      if (da * r < 7.5) continue;
      var x = cx + Math.sin(a) * r;
      var zz = cz + Math.cos(a) * r;
      list.push({ x: x, z: zz, ry: a, s: 1 });
      var y = z.h(x, zz);
      var w = Math.abs(Math.cos(a)) * 3 + 0.5;
      var d = Math.abs(Math.sin(a)) * 3 + 0.5;
      z.solid(x - w, y - 2, zz - d, x + w, y + 5.6, zz + d, { noRay: true });
    }
    return list;
  }
  function build(z) {
    Z = z;
    X = IM.Play.X;
    var A = Zs.kit();
    var fence = [];
    var r = Zs.rng(77);
    var all = [CAMP].concat(SPOT, PLOT);
    SPOT.forEach(function (p, i) {
      var rv = IM.Raid.RIVALS[i];
      var open = Math.atan2(CAMP[0] - p[0], CAMP[1] - p[1]);
      fence = fence.concat(ring(z, p[0], p[1], 19, open));
      var s = z.spot("base" + i, p[0], p[1], rv.Mine, rv.Icon);
      s.r = 24;
      s.dx = Math.sin(open) * 26;
      s.dz = Math.cos(open) * 26;
      var bk = open + Math.PI;
      z.model(i % 2 ? "tent" : "hut", p[0] + Math.sin(bk) * 10, p[1] + Math.cos(bk) * 10, open, i % 2 ? 1.05 : 0.86, 0.1);
      box(z, p[0] + Math.sin(bk) * 10, p[1] + Math.cos(bk) * 10, 4.4, 7);
      z.model("tower", p[0] + Math.sin(open + 0.62) * 21.5, p[1] + Math.cos(open + 0.62) * 21.5, open, 0.95, 0.2);
      box(z, p[0] + Math.sin(open + 0.62) * 21.5, p[1] + Math.cos(open + 0.62) * 21.5, 2.8, 13);
      z.model("orePile", p[0] + Math.sin(bk - 0.95) * 12, p[1] + Math.cos(bk - 0.95) * 12, i, 0.9, 0.1);
      flag(z, p[0] + Math.sin(open - 0.4) * 17, p[1] + Math.cos(open - 0.4) * 17, COL[i]);
      var b = { i: i, x: s.x, z: s.z, y: s.y, open: open, name: rv.Name, lv: rv.Lv };
      bases.push(b);
      for (var j = 0; j < 3; j++) pedestal(z, p, open, j, { npc: i, j: j });
      sign(z, p[0] + Math.sin(open) * 21, p[1] + Math.cos(open) * 21, open, rv.Icon + " " + rv.Mine, "ab Level " + rv.Lv);
    });
    PLOT.forEach(function (p, i) {
      var open = Math.atan2(CAMP[0] - p[0], CAMP[1] - p[1]);
      fence = fence.concat(ring(z, p[0], p[1], 19, open));
      var s = z.spot("plot" + i, p[0], p[1], "Spieler-Basis", "👤");
      s.r = 24;
      s.dx = Math.sin(open) * 26;
      s.dz = Math.cos(open) * 26;
      z.model("tent", p[0] - Math.sin(open) * 10, p[1] - Math.cos(open) * 10, open, 1.05, 0.1);
      box(z, p[0] - Math.sin(open) * 10, p[1] - Math.cos(open) * 10, 4.4, 7);
      flag(z, p[0] + Math.sin(open - 0.4) * 17, p[1] + Math.cos(open - 0.4) * 17, 0x2a8cff);
      var pb = { peer: "", x: s.x, z: s.z, y: s.y, open: open };
      pb.lab = X.addLabel("wl-base", "", s.x + Math.sin(open) * 18, s.y + 10, s.z + Math.cos(open) * 18, 170);
      bases.push(pb);
      for (var j = 0; j < 3; j++) pedestal(z, p, open, j, { plot: i, j: j, pb: pb });
    });
    // eigenes Lager
    var c = z.spot("camp", CAMP[0], CAMP[1], "Dein Lager", "🏕️");
    c.r = 20;
    c.dx = 0;
    c.dz = 8;
    [[-10, -4, 1.1], [11, -5, -1.0]].forEach(function (t) {
      z.model("tent", CAMP[0] + t[0], CAMP[1] + t[1], t[2], 0.95, 0.1);
      box(z, CAMP[0] + t[0], CAMP[1] + t[1], 4, 7);
    });
    Zs.fire(z, CAMP[0], CAMP[1] - 10);
    flag(z, CAMP[0] - 6, CAMP[1] + 8, 0x2ec27a);
    flag(z, CAMP[0] + 6, CAMP[1] + 8, 0x2ec27a);
    z.model("chestGold", CAMP[0] + 3.4, CAMP[1] - 1.5, -0.4, 0.8);
    var T = X.THREE;
    var pad = new T.Mesh(new T.RingGeometry(5.4, 6.4, 40), new T.MeshBasicMaterial({ color: 0x5affa0, transparent: true, opacity: 0.75, depthWrite: false }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(c.x, c.y + 0.12, c.z);
    pad.userData.live = true;
    z.group.add(pad);
    z.pad = pad;
    X.addLabel("wl-base mine", "<b>🏕️ Dein Lager</b><span>Hierher tragen!</span>", c.x, c.y + 10, c.z, 260);
    z.homeGate(-20, 106, Math.PI * 0.72);
    if (A.pal) z.scatter({ near: A.pal, list: fence, dist: 260, max: 420, tall: 8 });
    // Bewuchs
    var ok = function (x, y, m) {
      var rr = Math.hypot(x, y);
      if (rr > 300 || wayDist(x, y) < 6 + m) return false;
      if (Math.hypot(x - POND[0], y - POND[1]) < POND[2] + 2) return false;
      return all.every(function (p) {
        return Math.hypot(x - p[0], y - p[1]) > 27 + m;
      }) && Math.hypot(x + 20, y - 106) > 13;
    };
    A.sow(z, r, ok, [
      ["herbst", 120, 0.8, 1.35, 4],
      ["herbst2", 90, 0.75, 1.3, 4],
      ["oak2", 40, 0.8, 1.2, 4],
      ["pine", 70, 0.9, 1.6, 3],
      ["bush", 150, 0.7, 1.4, 1],
      ["rock", 120, 0.6, 3.4, 1],
      ["stump", 24, 0.8, 1.4, 1],
      ["log", 16, 0.8, 1.2, 2],
      ["flower", 160, 0.8, 1.3, 0],
      ["fern", 140, 0.8, 1.4, 0],
    ], 300);
    spawnGuards();
    // Tipps am Lager
    z.prompts.push(prompt);
  }
  function box(z, x, zz, r, h) {
    var y = z.h(x, zz);
    z.solid(x - r, y - 2, zz - r, x + r, y + h, zz + r, { noRay: true });
  }
  var flagGeo = null;
  function flag(z, x, zz, col) {
    var g = z.model("banner", x, zz, 0, 1, 0.1);
    var T = X.THREE;
    if (!flagGeo) {
      flagGeo = new T.PlaneGeometry(3.7, 6.2, 6, 8);
      flagGeo.translate(2.05, -3.1, 0);
      var P0 = flagGeo.attributes.position;
      for (var i = 0; i < P0.count; i++) if (P0.getY(i) < -6.1) P0.setY(i, -6.2 + 1.3 * (1 - Math.abs(P0.getX(i) - 2.05) / 1.85));
      flagGeo.computeVertexNormals();
    }
    var m = new T.MeshStandardMaterial({ color: col, side: T.DoubleSide, roughness: 0.9 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = X.time;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += sin(uTime*2.4 + position.y*0.9 + position.x*0.6)*0.05*(-position.y);");
    };
    m.customProgramCacheKey = function () {
      return "flag";
    };
    var f = new T.Mesh(flagGeo, m);
    f.position.y = 10.6;
    f.castShadow = X.Q >= 1;
    g.add(f);
    g.rotation.y = Math.atan2(CAMP[0] - x, CAMP[1] - zz);
    return g;
  }
  function sign(z, x, zz, ry, text, sub) {
    var y = z.h(x, zz);
    X.addLabel("wl-base", "<b>" + esc(text) + "</b><span>" + esc(sub) + "</span>", x + z.ox, y + 10.5, zz + z.oz, 170);
    void ry;
  }
  function pedestal(z, p, open, j, ref) {
    var a = open + Math.PI + (j - 1) * 1.05;
    var rr = j === 1 ? 1.5 : 9.5;
    var x = p[0] + Math.sin(a) * rr;
    var zz = p[1] + Math.cos(a) * rr;
    z.model("pedestal", x, zz, open, 0.9, 0.1);
    var y = z.h(x, zz);
    z.solid(x - 1.9, y - 2, zz - 1.9, x + 1.9, y + 1.55, zz + 1.9, { noRay: true });
    peds.push({ ref: ref, x: x + z.ox, y: y + 1.5, z: zz + z.oz, face: open, sig: "", g: null, m: null, back: 0 });
  }

  // ------------------------------------------------------------------
  // Wachen
  // ------------------------------------------------------------------
  function spawnGuards() {
    IM.Raid.RIVALS.forEach(function (rv, i) {
      var b = bases[i];
      for (var k = 0; k < (i > 2 ? 3 : 2); k++) {
        var a = b.open + (k - 0.5) * 0.9;
        Br.mob({
          id: "wache" + i + k,
          zone: "tal",
          name: k ? "Wache" : rv.Name,
          icon: k ? "💂" : rv.Icon,
          x: b.x + Math.sin(a) * (k === 2 ? 3 : 13),
          z: b.z + Math.cos(a) * (k === 2 ? 3 : 13),
          lv: Math.max(1, rv.Lv - (k ? 1 : 0)),
          speed: 17 + i * 0.6,
          roam: 7,
          see: 15,
          hostile: true,
          leash: 95,
          shout: ["Halt! Dieb!", "Weg von den Managern!", "Erwischt!"][(i + k) % 3],
          respawn: 28,
          sec: 8 + i * 5,
          xp: 5 + i * 3,
          look: k ? guardLook(i, k) : Br.rivalLook(i),
        });
      }
    });
  }
  function guardLook(i, k) {
    return Mdl.lookFor(9000 + i * 31 + k * 7, ["Common", "Uncommon", "Rare", "Epic", "Legendary"][i], { miner: true });
  }
  function alarm(ref, x, z) {
    var n = 0;
    Br.mobs().forEach(function (m) {
      if (m.zone === "tal" && m.st !== "ko" && ref.npc !== undefined && m.id.indexOf("wache" + ref.npc) === 0) {
        m.mad = true;
        m.st = "idle";
        m.t = 0.5 + n * 0.35;
        Br.say(m, n ? "Hinterher!" : "DIEB! Bleib stehen!", 2.5);
        n++;
      }
    });
    void x;
    void z;
    return n;
  }

  // ------------------------------------------------------------------
  // Manager auf den Podesten
  // ------------------------------------------------------------------
  function peerFor(i) {
    var ps = IM.Net.peers();
    var ids = Object.keys(ps)
      .filter(function (id) {
        return ps[id].name && ps[id].raid;
      })
      .sort();
    return ids[i] ? { id: ids[i], p: ps[ids[i]] } : null;
  }
  function offerOf(pd) {
    var r = pd.ref;
    if (r.npc !== undefined) {
      var of = IM.Raid.offers()[r.npc][r.j];
      return of && !IM.Raid.data().Taken[of.key] ? of : null;
    }
    var q = peerFor(r.plot);
    pd.peer = q;
    if (!q) return null;
    var m = q.p.raid.m[r.j];
    if (!m) return null;
    var mine = m.Stolen && m.Stolen === IM.Net.myName();
    if (q.p.raid.s && !mine) return null;
    return m;
  }
  function syncPeds() {
    peds.forEach(function (pd) {
      var m = pd.busy ? null : offerOf(pd);
      var sig = m ? [m.Name, m.Rarity, m.Brainrot, m.Mutation, m.Look, m.Id || m.key].join("|") : "";
      if (sig === pd.sig) return;
      pd.sig = sig;
      pd.m = m;
      if (pd.g) {
        X.dynGroup.remove(pd.g);
        X.disposeTree(pd.g);
        X.removeLabel(pd.lab);
        pd.g = null;
      }
      if (!m) return;
      pd.g = figure(m);
      pd.g.position.set(pd.x, pd.y, pd.z);
      pd.g.rotation.y = pd.face;
      X.dynGroup.add(pd.g);
      var rd = F.rarityDef(m.Rarity);
      pd.lab = X.addLabel("wl-ped", '<b style="color:' + rd.Color + '">' + esc(m.Name) + "</b><span>" + esc(rd.Name) + "</span>", pd.x, pd.y + 7.4 + (pd.ref.j === 1 ? 2.2 : 0), pd.z, 42);
    });
    PLOT.forEach(function (_, i) {
      var b = bases[SPOT.length + i];
      var q = peerFor(i);
      var html = q ? "<b>👤 " + esc(q.p.name) + "</b><span>" + (q.p.raid.s === 2 ? "🌱 neu – geschützt" : q.p.raid.s ? "🛡️ Schutzschild" : "Spieler-Basis") + "</span>" : "<b>Freie Basis</b><span>Hier zieht der nächste Mitspieler ein</span>";
      if (html !== b.sig) {
        b.sig = html;
        b.lab.el.innerHTML = html;
        b.lab.h = 0;
      }
    });
  }
  function figure(m) {
    var g = IM.World.managerFigure(m);
    return g;
  }

  // ------------------------------------------------------------------
  // Klauen
  // ------------------------------------------------------------------
  var run = null; // { pd, m, grip }
  Bs.running = function () {
    return run;
  };
  function prompt(P3) {
    if (Br.carrying()) return null;
    var best = null;
    peds.forEach(function (pd) {
      if (!pd.g || pd.busy) return;
      var d = Math.hypot(P3.x - pd.x, P3.z - pd.z);
      if (d > 6 || (best && best.d < d)) return;
      var lv = pd.ref.npc !== undefined ? IM.Raid.RIVALS[pd.ref.npc].Lv : IM.Config.Raid.MinLevel;
      var low = (G.data.PlayerLevel || 1) < lv && !Zs.free;
      best = { id: "grab" + pd.ref.npc + "_" + pd.ref.plot + "_" + pd.ref.j, action: low ? "Erst ab Level " + lv : "Klauen", object: F.managerIcon(pd.m) + " " + pd.m.Name, hold: low ? 0 : 0.7, x: pd.x, y: pd.y + 4, z: pd.z, d: d, poor: low, run: function () { grab(pd); } };
    });
    return best;
  }
  function full() {
    return G.data.Managers.length >= IM.Config.Managers.MaxOwned;
  }
  function grab(pd) {
    if (!pd.m || pd.busy || Br.carrying()) return;
    var r = pd.ref;
    var lv = r.npc !== undefined ? IM.Raid.RIVALS[r.npc].Lv : IM.Config.Raid.MinLevel;
    if ((G.data.PlayerLevel || 1) < lv && !Zs.free) return IM.UI.toast("🔒 Das schaffst du ab Level " + lv + ".", "warn");
    if (full()) return IM.UI.toast("🏠 Du hast keinen Platz für noch einen Manager.", "warn");
    if (r.plot !== undefined) {
      var why = IM.Raid.grabPeer(pd.peer.id, pd.m.Id);
      if (why) return IM.UI.toast(why, "warn");
    }
    var m = pd.m;
    pd.busy = true;
    syncPeds();
    run = { pd: pd, m: m, grip: 3, t: 0, peer: r.plot !== undefined ? pd.peer.id : "" };
    Br.setCarry({
      g: figure(m),
      m: m,
      speed: 0.84,
      grip: 3,
      drop: function (why) {
        lose(why);
      },
    });
    alarm(r, pd.x, pd.z);
    if (IM.Audio) IM.Audio.sfx("gong", 0.5);
    IM.UI.toast("🥷 Lauf zu deinem Lager! Folge dem Pfeil.", "gold");
  }
  function lose(why) {
    var u = run;
    run = null;
    if (!u) return;
    var pd = u.pd;
    pd.busy = false;
    pd.sig = "";
    if (u.peer) IM.Raid.grabEnd(false);
    if (why === "leave") return;
    // der Manager plumpst hin und rennt zurück
    var g = figure(u.m);
    var p = X.player.p;
    g.position.set(p.x + 1.5, p.y, p.z + 1.5);
    X.dynGroup.add(g);
    runners.push({ g: g, tx: pd.x, tz: pd.z, t: 0, lab: X.addLabel("wl-mob", '<div class="wl-bubble">' + (why === "throw" ? "Aua! Ich geh wieder heim." : "Puh, gerettet!") + "</div>", p.x, p.y + 7, p.z, 70) });
    IM.UI.toast(why === "throw" ? "Losgelassen." : "😵 Fallen gelassen! Hau zuerst die Wachen um, dann klappt es.", "warn");
  }
  var runners = [];
  function tickRunners(dt, clock) {
    for (var i = runners.length - 1; i >= 0; i--) {
      var r = runners[i];
      r.t += dt;
      var g = r.g;
      var dx = r.tx - g.position.x;
      var dz = r.tz - g.position.z;
      var d = Math.hypot(dx, dz) || 1;
      if (r.t > 0.7) {
        g.position.x += (dx / d) * 21 * dt;
        g.position.z += (dz / d) * 21 * dt;
        g.rotation.y = Math.atan2(dx, dz);
      }
      g.position.y = Z.floor(g.position.x, g.position.z);
      if (g.userData.limbs) {
        Mdl.animHuman(g, clock * 13, r.t > 0.7 ? "walk" : "getup", 1);
        Mdl.blendHuman(g, dt, 14);
      } else Mdl.animBrainrot && g.userData.kind && Mdl.animBrainrot(g, clock, true);
      r.lab.pos.set(g.position.x, g.position.y + 7.4, g.position.z);
      if (d < 3 || r.t > 9) {
        X.dynGroup.remove(g);
        X.disposeTree(g);
        X.removeLabel(r.lab);
        runners.splice(i, 1);
      }
    }
  }
  function arrive() {
    var u = run;
    run = null;
    Br.setCarry(null);
    u.pd.busy = false;
    u.pd.sig = "";
    var p = X.player.p;
    for (var i = 0; i < 26; i++) IM.Play.puff({ x: p.x, y: p.y + 4, z: p.z, vx: (Math.random() - 0.5) * 16, vy: 10 + Math.random() * 10, vz: (Math.random() - 0.5) * 16, s: 0.7, life: 1.3, c: [1, 0.8, 0.2], a: 1, g: 24 });
    if (u.peer) {
      IM.Raid.grabEnd(true);
      IM.UI.toast("🏕️ Geschafft! Der Manager packt noch seine Sachen …", "success");
      return;
    }
    var rv = IM.Raid.RIVALS[u.pd.ref.npc];
    IM.Raid.data().Taken[u.m.key] = true;
    IM.Raid.bring(u.m, rv.Name);
    if (Bs.onSteal) Bs.onSteal(u.m, u.pd.ref.npc);
  }
  Bs.goal = function () {
    if (!run || !Z || Zs.cur !== Z) return null;
    return { x: Z.ox + CAMP[0], y: 13, z: Z.oz + CAMP[1] };
  };
  Bs.near = function (i) {
    var b = bases[i || 0];
    return b ? { x: b.x, y: b.y + 8, z: b.z } : null;
  };
  var acc = 0;
  function tick(z, dt, clock) {
    acc -= dt;
    if (acc < 0) {
      acc = 0.5;
      syncPeds();
    }
    var pl = X.player;
    peds.forEach(function (pd) {
      if (!pd.g || Math.hypot(pd.x - pl.p.x, pd.z - pl.p.z) > 90) return;
      if (pd.g.userData.limbs) {
        Mdl.animHuman(pd.g, clock + pd.x, Math.hypot(pd.x - pl.p.x, pd.z - pl.p.z) < 16 ? "gWave" : "idle", 1);
        Mdl.blendHuman(pd.g, dt, 8);
      } else if (Mdl.animBrainrot) Mdl.animBrainrot(pd.g, clock, false);
    });
    tickRunners(dt, clock);
    if (z.pad) {
      var s = 1 + Math.sin(clock * 4) * 0.05 + (run ? 0.12 : 0);
      z.pad.scale.set(s, s, s);
      z.pad.material.opacity = run ? 0.95 : 0.4;
    }
    if (run && Math.hypot(pl.p.x - Z.ox - CAMP[0], pl.p.z - Z.oz - CAMP[1]) < 7) arrive();
  }
  Bs.camp = CAMP;
  Bs.peds = peds;
  Bs.refresh = function () {
    peds.forEach(function (p) {
      p.sig = "?";
    });
    acc = 0;
  };
})(typeof window !== "undefined" ? window : globalThis);
