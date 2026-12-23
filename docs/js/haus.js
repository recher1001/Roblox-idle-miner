/*
  haus.js - die eigene Basis einrichten
  =====================================
  Dachfarbe, Dachschmuck, Torschmuck und sechs Plätze im Hof. Alles steht in
  einem kurzen Code (ein Zeichen je Platz, "-" = Standard), der im Spielstand
  liegt und an die Mitspieler geht: So sehen alle dieselbe Basis.
  Wer eine fremde Basis besucht, kann ihr ein Herz geben.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Scenery || !IM.Extra) return;
  var G = IM.Game;
  var F = IM.Formulas;
  var E = IM.Extra;
  var Pl = IM.Play;
  var doc = root.document;
  var H = {};
  IM.Haus = H;
  var BASES = IM.Scenery.BASES;
  var PACK = "assets_haus";

  // ------------------------------------------------------------------
  // Listen (nur hinten anfügen: die Stelle ist der Code)
  // ------------------------------------------------------------------
  function duels(n) {
    return function () {
      return (G.data.Counters && G.data.Counters.Duel) >= n;
    };
  }
  function boss(k) {
    return function () {
      return !!(G.data[k] && G.data[k].Boss);
    };
  }
  var COLS = [0xf2513e, 0xff7a1a, 0xffb01f, 0x8ad83a, 0x20b87a, 0x18b4cc, 0x3a86ff, 0x3a4ad8, 0x8a5bff, 0xd84ad8, 0xff62ac, 0xf4f0ea, 0x8a94a8, 0x33384a, 0x8a5a34, 0xffd94a];
  // m: Modell, s: Größe, h: Höhe für die Kollision, r: halbe Breite
  var DEKO = [
    { Id: "none", Name: "Leer" },
    { Id: "kisten", Name: "Kisten", m: "hsKisten", s: 0.95, h: 1.9, r: 1.5 },
    { Id: "topf", Name: "Blumentopf", m: "hsTopf", s: 1.05, h: 1.9, r: 1.3 },
    { Id: "fass", Name: "Apfelfass", m: "hsFass", h: 2.6, r: 1.1 },
    { Id: "kugel", Name: "Kugelbaum", m: "hsKugel", h: 5, r: 0.9 },
    { Id: "laterne", Name: "Laterne", m: "hsLaterne", Cost: 4, h: 5, r: 0.6 },
    { Id: "post", Name: "Briefkasten", m: "hsPost", Cost: 5, h: 4, r: 0.8 },
    { Id: "feuer", Name: "Lagerfeuer", m: "hsFeuer", Cost: 6, h: 0.8, r: 1.4 },
    { Id: "kaktus", Name: "Sombrero-Kaktus", m: "hsKaktus", Cost: 7, h: 4.5, r: 1.1 },
    { Id: "grill", Name: "Grill", m: "hsGrill", Cost: 8, h: 2.7, r: 1.2 },
    { Id: "palme", Name: "Palme", m: "hsPalme", Cost: 9, h: 5, r: 0.7 },
    { Id: "zwerg", Name: "Gartenzwerg", m: "hsZwerg", Cost: 10, h: 4, r: 1.1 },
    { Id: "liege", Name: "Liegestuhl", m: "hsLiege", s: 0.92, Cost: 10, h: 0.8, r: 1.4 },
    { Id: "schnee", Name: "Schneemann", m: "hsSchnee", s: 0.95, Cost: 12, h: 4.5, r: 1.1 },
    { Id: "brunnen", Name: "Springbrunnen", m: "hsBrunnen", s: 0.95, Cost: 14, h: 1.2, r: 1.7 },
    { Id: "teleskop", Name: "Teleskop", m: "hsTeleskop", Cost: 14, h: 3, r: 0.9 },
    { Id: "pilz", Name: "Pilzhaus", m: "hsPilz", s: 0.95, Cost: 15, h: 3, r: 1.3 },
    { Id: "kristall", Name: "Kristalle", m: "hsKristall", Cost: 16, h: 3, r: 1.3 },
    { Id: "donut", Name: "Riesen-Donut", m: "hsDonut", Cost: 18, h: 4, r: 1 },
    { Id: "musik", Name: "Musikbox", m: "hsMusik", Cost: 18, h: 2.8, r: 1.5 },
    { Id: "kaugummi", Name: "Kaugummi-Kugel", m: "hsKaugummi", s: 0.95, Cost: 20, h: 5, r: 1 },
    { Id: "ente", Name: "Quietsche-Ente", m: "hsEnte", s: 1.1, Cost: 22, h: 3, r: 1.5 },
    { Id: "automat", Name: "Spielautomat", m: "hsAutomat", Cost: 25, h: 5, r: 1.1 },
    { Id: "roboter", Name: "Roboter", m: "hsRoboter", Cost: 30, h: 4.4, r: 1.1 },
    { Id: "schatz", Name: "Schatzberg", m: "hsSchatz", Cost: 35, h: 1.3, r: 1.5 },
    { Id: "hacke", Name: "Goldene Spitzhacke", m: "hsHacke", Cost: 40, h: 2.5, r: 1.3 },
    { Id: "pokal", Name: "Pokal", m: "hsPokal", Need: "Gewinne 5 Duelle", has: duels(5), h: 4, r: 1.2 },
    { Id: "dinoei", Name: "Dino-Ei", m: "hsDinoei", Need: "Bring ein Dino-Ei ins Nest", has: function () { return !!(G.data.Vulkan && G.data.Vulkan.Eggs); }, h: 3, r: 1.3 },
  ];
  var DACH = [
    { Id: "none", Name: "Ohne" },
    { Id: "hahn", Name: "Wetterhahn", m: "hsHahnFuss", mv: ["hsHahnDreh", 0, 2.2, 0, "y"], Cost: 6 },
    { Id: "schuessel", Name: "Satelliten-Schüssel", m: "hsSchuessel", Cost: 8 },
    { Id: "windrad", Name: "Buntes Windrad", m: "hsWindradFuss", mv: ["hsWindradDreh", 0, 3.5, 0.62, "z"], Cost: 12 },
    { Id: "eis", Name: "Riesen-Eis", m: "hsEis", Cost: 18, y: -0.4 },
    { Id: "rakete", Name: "Rakete", m: "hsRakete", s: 1.25, Cost: 22 },
    { Id: "ente", Name: "Quietsche-Ente", m: "hsEnte", s: 1.35, Cost: 25, y: -0.35 },
    { Id: "ballon", Name: "Heißluftballon", mv: ["hsBallon", 0, 1.4, 0, "f"], Cost: 30 },
    { Id: "krone", Name: "Riesen-Krone", m: "hsKrone", s: 1.3, Cost: 45, y: -0.3 },
  ];
  var TOR = [
    { Id: "hacke", Name: "Spitzhacken", m: "hsTorHacke" },
    { Id: "blume", Name: "Blumenranke", m: "hsTorBlume", Cost: 8 },
    { Id: "herz", Name: "Herzen", m: "hsTorHerz", Cost: 8 },
    { Id: "stern", Name: "Sterne", m: "hsTorStern", Cost: 8 },
    { Id: "licht", Name: "Lichterkette", m: "hsTorLicht", Cost: 10, y: -0.25 },
    { Id: "zucker", Name: "Zuckerstangen", m: "hsTorZucker", Cost: 12 },
    { Id: "schwert", Name: "Schwerter", m: "hsTorSchwert", Cost: 15, y: 0.6 },
    { Id: "dino", Name: "Dino-Schädel", m: "hsTorDino", Need: "Besiege den Magma-Rex", has: boss("Vulkan") },
  ];
  // Reihenfolge = Stelle im Code
  var SLOTS = [
    { k: "farbe", cols: COLS },
    { k: "dach", list: DACH, x: 0, y: 11.35, z: -9.7 },
    { k: "tor", list: TOR, x: 0, y: 9.45, z: 12.9 },
    { k: "deko", list: DEKO, x: -8.5, y: 0.3, z: 10.5, Name: "Vorne links" },
    { k: "deko", list: DEKO, x: 8.5, y: 0.3, z: 10.5, Name: "Vorne rechts" },
    { k: "deko", list: DEKO, x: -8.6, y: 0.3, z: 3.2, Name: "Mitte links" },
    { k: "deko", list: DEKO, x: 8.6, y: 0.3, z: 3.2, Name: "Mitte rechts" },
    { k: "deko", list: DEKO, x: -8.4, y: 0.3, z: -4.3, Name: "Hinten links" },
    { k: "deko", list: DEKO, x: 8.4, y: 0.3, z: -4.3, Name: "Hinten rechts" },
  ];
  H.SLOTS = SLOTS;
  var EMPTY = "---------";
  var START = "-----2-1-"; // so sieht eine neue Basis aus
  // So wohnen die Nachbarn: gute Ideen zum Abschauen
  var BOT = ["014j9--1b", "612s8--5-", "233m0d-4-", "8---b-g-l", "4-1-24--e", "a72i-2---", "554-m-c-k", "184--n-f-"];
  function max(s) {
    return (s.list || s.cols).length;
  }
  /** Code prüfen (kommt auch von anderen Spielern) */
  H.clean = function (c) {
    if (typeof c !== "string" || !/^[0-9a-z-]{1,20}$/.test(c)) return "";
    var out = "";
    SLOTS.forEach(function (s, i) {
      var ch = c.charAt(i) || "-";
      var n = ch === "-" ? -1 : parseInt(ch, 36);
      out += n >= 0 && n < max(s) ? ch : "-";
    });
    return out;
  };
  H.known = function (key) {
    var p = String(key).split(":");
    var L = { hsdeko: DEKO, hsdach: DACH, hstor: TOR }[p[0]];
    return !!L && L.some(function (x) { return x.Id === p[1] && (x.Cost || x.Need); });
  };
  function data() {
    var d = E.data();
    if (!d.Haus) d.Haus = { C: START, L: 0, Day: "", N: 0, G: [] };
    return d.Haus;
  }
  H.data = data;
  H.cleanData = function (r) {
    r = r && typeof r === "object" ? r : {};
    var L = typeof r.L === "number" && isFinite(r.L) ? Math.max(0, Math.min(1e6, Math.floor(r.L))) : 0;
    var N = typeof r.N === "number" && isFinite(r.N) ? Math.max(0, Math.min(99, Math.floor(r.N))) : 0;
    return { C: H.clean(r.C) || START, L: L, Day: typeof r.Day === "string" ? r.Day.slice(0, 12) : "", N: N, G: Array.isArray(r.G) ? r.G.filter(function (x) { return typeof x === "string"; }).slice(0, 40).map(function (x) { return x.slice(0, 24); }) : [] };
  };
  H.code = function () {
    return G.data ? data().C : "";
  };
  H.hearts = function () {
    return G.data ? data().L : 0;
  };
  function at(code, i) {
    var ch = (code || EMPTY).charAt(i);
    return !ch || ch === "-" ? -1 : parseInt(ch, 36);
  }
  function put(code, i, n) {
    return code.substr(0, i) + (n < 0 ? "-" : n.toString(36)) + code.substr(i + 1);
  }
  function has(s, it) {
    if (!it.Cost && !it.Need) return true;
    if (E.data().Own["hs" + s.k + ":" + it.Id]) return true;
    return !!(it.has && it.has());
  }
  /** jeder geschmückte Platz (Dach, Tor, Hof) bringt 1 % Geld */
  function cosy(code) {
    var n = 0;
    for (var i = 1; i < SLOTS.length; i++) if (at(code, i) > 0) n++;
    return n;
  }
  H.cosy = function () {
    return cosy(H.code());
  };
  var book0 = F.bookBonus;
  F.bookBonus = function (d) {
    return (book0 ? book0(d) : 1) * (d === G.data && d.Extra ? 1 + H.cosy() * 0.01 : 1);
  };
  H.colorOf = function (code, i, std) {
    var n = at(code, 0);
    void i;
    return n < 0 ? std : COLS[n];
  };
  H.bot = function (i) {
    return BOT[i % BOT.length];
  };

  // ------------------------------------------------------------------
  // Aufbauen: alles einer Basis zu wenigen Netzen verschmolzen
  // ------------------------------------------------------------------
  var X = null;
  var T = null;
  var sites = []; // je Basis: { code, g, mv, sol }
  function ready() {
    return IM.World.lateOk(PACK);
  }
  function def(i, code) {
    var s = SLOTS[i];
    var n = at(code, i);
    if (s.k === "tor" && n < 0) n = 0;
    return n >= 0 && s.list ? s.list[n] : null;
  }
  function face(s) {
    return s.k !== "deko" ? 0 : s.x < 0 ? 0.42 : -0.42;
  }
  function merge(items, part) {
    var As = IM.Assets;
    var nV = 0;
    var nI = 0;
    var L = [];
    items.forEach(function (q) {
      var g = As.geo(T, q.name, part);
      if (!g) return;
      L.push([g, q]);
      nV += g.attributes.position.count;
      nI += g.index.count;
    });
    if (!L.length) return null;
    var P = new Float32Array(nV * 3);
    var N = new Float32Array(nV * 3);
    var C = new Float32Array(nV * 3);
    var I = nV > 65000 ? new Uint32Array(nI) : new Uint16Array(nI);
    var v = 0;
    var k = 0;
    L.forEach(function (e) {
      var g = e[0];
      var q = e[1];
      var p = g.attributes.position.array;
      var n = g.attributes.normal.array;
      C.set(g.attributes.color.array, v * 3);
      var c = Math.cos(q.ry);
      var s = Math.sin(q.ry);
      for (var i = 0; i < p.length; i += 3) {
        var o = v * 3 + i;
        P[o] = q.x + (p[i] * c + p[i + 2] * s) * q.s;
        P[o + 1] = q.y + p[i + 1] * q.s;
        P[o + 2] = q.z + (p[i + 2] * c - p[i] * s) * q.s;
        N[o] = n[i] * c + n[i + 2] * s;
        N[o + 1] = n[i + 1];
        N[o + 2] = n[i + 2] * c - n[i] * s;
      }
      var ix = g.index.array;
      for (i = 0; i < ix.length; i++) I[k + i] = ix[i] + v;
      v += p.length / 3;
      k += ix.length;
    });
    var out = new T.BufferGeometry();
    out.setAttribute("position", new T.BufferAttribute(P, 3));
    out.setAttribute("normal", new T.BufferAttribute(N, 3));
    out.setAttribute("color", new T.BufferAttribute(C, 3));
    out.setIndex(new T.BufferAttribute(I, 1));
    out.computeBoundingSphere();
    return out;
  }
  function clear(S) {
    if (!S.g) return;
    X.scene.remove(S.g);
    S.own.forEach(function (g) {
      g.dispose();
    });
    S.g = null;
    S.mv = [];
  }
  function build(i, code) {
    var S = sites[i];
    clear(S);
    S.code = code;
    var b = BASES[i];
    var g = new T.Group();
    g.position.set(b.x, 0, b.z);
    S.own = [];
    S.mv = [];
    S.parts = [];
    var items = [];
    SLOTS.forEach(function (s, k) {
      var d = def(k, code);
      if (!d) return;
      var ry = face(s);
      var y = s.y + (d.y || 0);
      if (d.m) items.push({ name: d.m, x: s.x, y: y, z: s.z, ry: ry, s: d.s || 1, k: k });
      if (d.mv) {
        var m = IM.Assets.model(T, d.mv[0], X.Q);
        if (m) {
          m.position.set(s.x + d.mv[1], y + d.mv[2], s.z + d.mv[3]);
          m.userData.y = m.position.y;
          g.add(m);
          S.mv.push({ g: m, a: d.mv[4], k: k });
        }
      }
    });
    var mats = IM.Assets.mats(T, X.Q);
    ["std", "metal", "gloss", "glow", "fix"].forEach(function (part) {
      var geo = merge(items, part);
      if (!geo) return;
      S.own.push(geo);
      var m = new T.Mesh(geo, mats[part] || mats.std);
      m.castShadow = X.Q >= 1 && part !== "glow";
      m.receiveShadow = m.castShadow;
      g.add(m);
    });
    X.scene.add(g);
    S.g = g;
  }
  /** Was steht im Hof? (Kollision; immer, auch wenn man weit weg ist) */
  function solids(i, code) {
    var S = sites[i];
    S.scode = code;
    for (var k = 3; k < SLOTS.length; k++) {
      var d = def(k, code);
      var so = S.sol[k];
      var s = SLOTS[k];
      var b = BASES[i];
      if (d && d.m) {
        so.x0 = b.x + s.x - d.r;
        so.x1 = b.x + s.x + d.r;
        so.z0 = b.z + s.z - d.r;
        so.z1 = b.z + s.z + d.r;
        so.y0 = 0;
        so.y1 = 0.3 + d.h;
      } else so.y0 = so.y1 = -30;
    }
  }
  var asked = false;
  var t0 = 0;
  /** von street.js: Basis i soll so aussehen; near = Spieler ist in der Nähe */
  H.apply = function (i, code, dist) {
    var S = sites[i];
    if (!S) return;
    code = code || EMPTY;
    if (S.scode !== code) solids(i, code);
    if (dist > 175) {
      if (S.g) clear(S);
      S.code = "";
      return;
    }
    if (dist > 150 && !S.g) return;
    if (!ready()) {
      if (!asked && Date.now() - t0 > 5000) load();
      return;
    }
    if (S.code !== code) build(i, code);
  };
  /** Für den Film: die eigene Basis zeigt kurz diesen Code (null = wieder die echte) */
  H.film = null;
  H.show = function (code) {
    H.film = code;
    var i = IM.Street.mine();
    if (!sites[i] || !ready()) return;
    var c = code || H.code() || EMPTY;
    IM.Street.paint(i, H.colorOf(c, i, null));
    build(i, c);
  };
  H.site = function () {
    var S = sites[IM.Street.mine()];
    return S && S.g;
  };
  function load(cb) {
    asked = true;
    IM.World.late(PACK, function (ok) {
      if (!ok) asked = false;
      if (cb) cb(ok);
    });
  }
  H.init = function (x) {
    X = x;
    T = x.THREE;
    t0 = Date.now();
    BASES.forEach(function (b, i) {
      var S = { code: "", scode: "", g: null, mv: [], own: [], sol: [] };
      for (var k = 3; k < SLOTS.length; k++) S.sol[k] = IM.World.addSolid(b.x, -30, b.z, b.x, -30, b.z, { noRay: true });
      sites[i] = S;
    });
  };
  var smoke = 0;
  H.tick = function (dt, clock, on) {
    var P = X.player.p;
    sites.forEach(function (S, i) {
      if (!S.g) return;
      S.g.visible = on;
      if (!on) return;
      for (var k = 0; k < S.mv.length; k++) {
        var m = S.mv[k];
        if (m.a === "z") m.g.rotation.z = clock * 1.3 + i;
        else if (m.a === "y") m.g.rotation.y = Math.sin(clock * 0.31 + i) * 1.3 + Math.sin(clock * 1.7) * 0.12;
        else {
          m.g.position.y = m.g.userData.y + Math.sin(clock * 0.9 + i) * 0.45;
          m.g.rotation.y = clock * 0.16 + i;
          m.g.rotation.z = Math.sin(clock * 0.7 + i) * 0.04;
        }
      }
    });
    if (!on) return;
    // Rauch und Funken aus Feuer und Grill
    smoke -= dt;
    if (smoke > 0) return;
    smoke = 0.16;
    sites.forEach(function (S, i) {
      if (!S.g) return;
      var b = BASES[i];
      if (Math.hypot(P.x - b.x, P.z - b.z) > 60) return;
      for (var k = 3; k < SLOTS.length; k++) {
        var d = def(k, S.code);
        if (!d || (d.Id !== "feuer" && d.Id !== "grill" && d.Id !== "musik")) continue;
        var s = SLOTS[k];
        if (Math.random() > 0.5) continue;
        var f = d.Id === "feuer";
        if (d.Id === "musik") continue;
        Pl.puff({ x: b.x + s.x + (Math.random() - 0.5) * 0.6, y: f ? 1.6 : 3.2, z: b.z + s.z + (Math.random() - 0.5) * 0.6, vx: 0.2, vy: f ? 2.6 : 1.4, vz: 0, s: f ? 0.16 : 0.5, life: f ? 0.9 : 1.6, c: f ? [1, 0.6, 0.15] : [0.85, 0.85, 0.88], a: f ? 0.9 : 0.25 });
      }
    });
  };

  // ------------------------------------------------------------------
  // Herzen
  // ------------------------------------------------------------------
  function today(d) {
    var t = E.today();
    if (d.Day !== t) {
      d.Day = t;
      d.N = 0;
      d.G = [];
    }
  }
  function hearts(i) {
    var b = BASES[i];
    for (var n = 0; n < 16; n++) Pl.puff({ x: b.x + (Math.random() - 0.5) * 12, y: 3 + Math.random() * 6, z: b.z + 4 + Math.random() * 6, vx: 0, vy: 3 + Math.random() * 3, vz: 0, s: 0.55, life: 1.6, c: [1, 0.35, 0.55], a: 1 });
  }
  /** kann man dieser Basis heute noch ein Herz geben? key = Name des Spielers oder "bot3" */
  H.canLike = function (key) {
    var d = data();
    today(d);
    return d.G.indexOf(String(key).slice(0, 24)) < 0 && d.G.length < 40;
  };
  H.like = function (i, key, name, peer) {
    if (!H.canLike(key)) return;
    data().G.push(String(key).slice(0, 24));
    hearts(i);
    if (IM.Audio) IM.Audio.sfx("sparkle", 0.6);
    E.shards(1);
    G.save();
    if (peer && IM.Net && IM.Net.sendHeart) IM.Net.sendHeart(peer);
    IM.UI.toast("❤️ " + name + " freut sich! Du bekommst 💠 1.", "success");
  };
  if (IM.Net)
    IM.Net.onHeart = function (p) {
      if (!G.data) return;
      var d = data();
      today(d);
      d.L++;
      var gift = d.N < 15;
      if (gift) {
        d.N++;
        E.shards(2);
      }
      G.save();
      IM.UI.toast("❤️ " + IM.UI.h.esc(p.name) + " mag deine Basis!" + (gift ? " +2 💠" : ""), "gold");
      if (IM.Audio) IM.Audio.sfx("sparkle", 0.6);
      if (IM.Street && IM.Street.mine) hearts(IM.Street.mine());
    };

  // ------------------------------------------------------------------
  // Umbau-Modus
  // ------------------------------------------------------------------
  var st = null;
  var cam = null;
  var thumbs = {};
  var queue = [];
  var TABS = [["hof", "🌳", "Hof"], ["dach", "🏠", "Dach"], ["tor", "🚪", "Tor"], ["farbe", "🎨", "Farbe"]];
  function hex(n) {
    return "#" + ("000000" + n.toString(16)).slice(-6);
  }
  function thumb(it, big) {
    if (!it || !(it.m || it.mv)) return "<i" + (big ? "" : ' class="no"') + ">🚫</i>";
    var key = (it.m || "") + (it.mv ? it.mv[0] : "");
    if (thumbs[key]) return '<img alt="" src="' + thumbs[key] + '">';
    if (!queue.some(function (q) { return q.key === key; })) queue.push({ key: key, it: it });
    return '<i data-th="' + key + '"></i>';
  }
  function pump() {
    var q = queue.shift();
    if (!q) return;
    var url = IM.World.snap(
      function () {
        var g = new T.Group();
        if (q.it.m) g.add(IM.Assets.model(T, q.it.m, 1));
        if (q.it.mv) {
          var m = IM.Assets.model(T, q.it.mv[0], 1);
          m.position.set(q.it.mv[1], q.it.mv[2], q.it.mv[3]);
          g.add(m);
        }
        return g;
      },
      { fit: 1, s: q.it.m === "hsAutomat" ? 0.35 : 0.3, e: 0.66 }
    );
    if (!url) return;
    thumbs[q.key] = url;
    var L = doc.querySelectorAll('#ward [data-th="' + q.key + '"]');
    for (var i = 0; i < L.length; i++) L[i].outerHTML = '<img alt="" src="' + url + '">';
  }
  function slotOf() {
    return st.tab === "hof" ? st.spot : st.tab === "farbe" ? 0 : st.tab === "dach" ? 1 : 2;
  }
  function render() {
    var el = doc.getElementById("ward");
    if (!el || !st) return;
    var old = el.querySelector(".wd-list");
    var id = st.tab + st.spot;
    var top = old && st.last === id ? old.scrollTop : 0;
    st.last = id;
    queue = [];
    var k = slotOf();
    var s = SLOTS[k];
    var html = '<div class="wd-head"><b>Meine Basis</b><span class="hs-cosy">💰 +' + cosy(st.code) + ' %</span><span class="wd-cash">💠 ' + E.data().Shards + '</span></div><div class="wd-tabs">';
    TABS.forEach(function (t) {
      html += '<button class="' + (t[0] === st.tab ? "on" : "") + '" data-action="hsTab" data-arg="' + t[0] + '"><i>' + t[1] + "</i>" + t[2] + "</button>";
    });
    html += '</div><div class="wd-list">';
    if (st.tab === "farbe") {
      html += '<h4>Dach, Fahnen und Teppich</h4><div class="wd-cols">';
      COLS.forEach(function (c, i) {
        html += '<button aria-label="Farbe" class="' + (at(st.code, 0) === i ? "on" : "") + '" style="background:' + hex(c) + '" data-action="hsPick" data-arg="' + i + '"></button>';
      });
      html += "</div>";
    } else {
      if (st.tab === "hof") {
        // kleiner Plan: erst Platz antippen, dann aussuchen
        html += '<div class="hs-plan"><span>🏠</span>';
        [7, 8, 5, 6, 3, 4].forEach(function (n) {
          var it = def(n, st.code);
          html += '<button class="' + (n === st.spot ? "on" : "") + '" data-action="hsSpot" data-arg="' + n + '" aria-label="' + SLOTS[n].Name + '">' + (it && it.m ? thumb(it) : "<em>+</em>") + "</button>";
        });
        html += "<span>🚪</span></div>";
      }
      html += '<div class="wd-grid">';
      var cur = at(st.code, k);
      s.list.forEach(function (it, i) {
        var ok = has(s, it);
        var on = cur === i || (cur < 0 && i === 0);
        html += '<button class="wd-it' + (on ? " on" : "") + (ok ? "" : " lock") + '" data-action="hsPick" data-arg="' + i + '">' + thumb(it, true) + "<b>" + it.Name + "</b>" + (ok ? "" : it.Cost ? "<u>💠 " + it.Cost + "</u>" : "<u>🔒</u>") + "</button>";
      });
      html += "</div>";
    }
    html += "</div>";
    var w = st.want;
    if (w) {
      var c = w.it.Cost;
      var can = c && E.data().Shards >= c;
      html += '<div class="wd-foot"><span>' + (c ? "<b>" + w.it.Name + "</b> für 💠 " + c + (can ? "" : "<small>Dir fehlen " + (c - E.data().Shards) + ". 💠 gibt es für Abenteuer, Tanzen und Herzen.</small>") : "🔒 " + w.it.Need) + "</span>" + (c ? '<button class="btn btn-green" data-action="hsBuy"' + (can ? "" : " disabled") + ">Kaufen</button>" : "") + '<button class="btn btn-blue" data-action="hsUndo">Zurück</button></div>';
    } else html += '<div class="wd-foot"><button class="btn btn-purple" data-action="hsDice">🎲 Zufall</button><button class="btn btn-green btn-big" data-action="hsClose">✔ Fertig</button></div>';
    el.innerHTML = html;
    el.querySelector(".wd-list").scrollTop = top;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function show(k) {
    var i = st.i;
    build(i, st.code);
    solids(i, st.code);
    if (IM.Street) IM.Street.paint(i, H.colorOf(st.code, i, null));
    if (k === undefined) return;
    // Das neue Stück fällt mit einem Plumps herunter
    var s = SLOTS[k];
    st.pop = 1;
    var b = BASES[i];
    for (var n = 0; n < 12; n++) {
      var a = (n / 12) * Math.PI * 2;
      Pl.puff({ x: b.x + s.x + Math.cos(a) * 1.4, y: s.y + 0.3, z: b.z + s.z + Math.sin(a) * 1.4, vx: Math.cos(a) * 4, vy: 1.4, vz: Math.sin(a) * 4, s: 0.6, life: 0.6, c: [1, 0.97, 0.9], a: 0.7 });
    }
  }
  function save() {
    data().C = H.clean(st.code) || EMPTY;
    G.save();
    if (IM.Net && IM.Net.pushState) IM.Net.pushState();
  }
  H.isOpen = function () {
    return !!st;
  };
  H.open = function (tab) {
    if (st || !IM.World.ok || !Pl.ready() || Pl.mode() || Pl.busy() || !IM.Street) return false;
    if (IM.Brawl && IM.Brawl.carrying()) return false;
    if (IM.Zones && (IM.Zones.cur || IM.Zones.going())) {
      IM.Zones.leave(true);
      root.setTimeout(function () {
        H.open(tab);
      }, 1100);
      return true;
    }
    if (!ready()) {
      IM.UI.toast("🔨 Die Möbel kommen gleich …", "info");
      load(function (ok) {
        if (ok) H.open(tab);
        else IM.UI.toast("Keine Verbindung. Versuch es gleich noch einmal.", "warn");
      });
      return true;
    }
    IM.UI.closePanel();
    var i = IM.Street.mine();
    var b = BASES[i];
    var P = X.player.p;
    if (Math.hypot(P.x - b.x, P.z - b.z) > 40) IM.Street.home();
    st = { i: i, code: H.code() || EMPTY, tab: tab || "hof", spot: 3, t: 0, yaw: 0, vy: 0, pop: 0 };
    cam = null;
    build(i, st.code);
    var el = doc.createElement("div");
    el.id = "ward";
    el.className = "haus";
    doc.getElementById("app").appendChild(el);
    doc.body.classList.add("dressing");
    render();
    Pl.setMode({
      id: "haus",
      clean: true,
      abort: H.close,
      step: step,
      cam: camera,
      hide: function () {
        return true;
      },
    });
    sfx("whoosh", 0.5);
    return true;
  };
  function step(dt) {
    var pl = X.player;
    pl.v.set(0, 0, 0);
    pl.speed = 0;
    if (!st) return;
    if (pl.shadow) pl.shadow.visible = false;
    st.t += dt;
    if (!st.drag) {
      st.yaw += st.vy * dt;
      st.vy *= Math.exp(-dt * 4);
      st.yaw = Math.max(-0.9, Math.min(0.9, st.yaw));
    }
    var S = sites[st.i];
    if (st.pop && S.g) {
      st.pop = Math.max(0, st.pop - dt * 3.2);
      S.g.scale.y = 1 + Math.sin((1 - st.pop) * Math.PI * 3) * 0.05 * st.pop;
    }
    pump();
  }
  function camera(c, dt, setFov) {
    if (!st) return false;
    var b = BASES[st.i];
    var s = SLOTS[slotOf()];
    var asp = root.innerWidth / Math.max(1, root.innerHeight);
    var fov = 46;
    // Ziel, Abstand und Höhe je Reiter
    var V = st.tab === "hof" ? { x: s.x * 0.95, y: 2.2, z: s.z, d: 15.5, p: s.z > 9 ? 0.85 : 0.72, a: (s.x < 0 ? -1 : 1) * (s.z > 9 ? 0.5 : -0.12) } : st.tab === "dach" ? { x: 0, y: 12.4, z: -8, d: 25, p: 0.24, a: 0.3 } : st.tab === "tor" ? { x: 0, y: 8.6, z: 13, d: 19, p: 0.1, a: 0.12 } : { x: 0, y: 5.6, z: 0, d: 40, p: 0.34, a: 0.22 };
    if (!cam) cam = { x: V.x, y: V.y, z: V.z, d: V.d + 14, p: V.p + 0.2, a: V.a - 0.5 };
    var k = 1 - Math.exp(-dt * 5);
    for (var q in V) cam[q] += (V[q] - cam[q]) * k;
    var a = cam.a + st.yaw;
    // Motiv in die Mitte der freien linken Seite rücken
    var side = Math.tan((fov / 2) * (Math.PI / 180)) * cam.d * asp * (asp > 1 ? 0.46 : 0);
    var cp = Math.cos(cam.p) * cam.d;
    var rx = Math.cos(a);
    var rz = -Math.sin(a);
    var tx = b.x + cam.x + rx * side;
    var tz = b.z + cam.z + rz * side;
    c.position.set(tx + Math.sin(a) * cp, cam.y + Math.sin(cam.p) * cam.d, tz + Math.cos(a) * cp);
    c.lookAt(tx, cam.y, tz);
    setFov(fov);
    return true;
  }
  H.close = function () {
    if (!st) return;
    if (st.want) {
      st.code = st.want.back;
      st.want = null;
      show();
    }
    var S = sites[st.i];
    if (S.g) S.g.scale.y = 1;
    st = null;
    queue = [];
    var el = doc.getElementById("ward");
    if (el) el.parentNode.removeChild(el);
    doc.body.classList.remove("dressing");
    Pl.setMode(null);
    sfx("whoosh", 0.4);
  };
  var A = IM.UI.ACTIONS;
  A.hsOpen = function (t) {
    if (!H.open(t || "hof")) IM.UI.toast("Das geht gerade nicht", "info");
  };
  A.hsClose = H.close;
  A.hsTab = function (t) {
    if (!st) return;
    if (st.want) A.hsUndo();
    st.tab = t;
    st.yaw = 0;
    sfx("tick", 0.5);
    render();
  };
  A.hsSpot = function (n) {
    if (!st) return;
    if (st.want) A.hsUndo();
    st.spot = Math.max(3, Math.min(8, parseInt(n, 10) || 3));
    st.yaw = 0;
    sfx("tick", 0.5);
    render();
  };
  A.hsPick = function (n) {
    if (!st) return;
    n = parseInt(n, 10);
    var k = slotOf();
    var s = SLOTS[k];
    if (!(n >= 0 && n < max(s))) return;
    if (st.want) {
      st.code = st.want.back;
      st.want = null;
    }
    var back = st.code;
    st.code = put(st.code, k, n);
    if (s.list && !has(s, s.list[n])) {
      st.want = { s: s, it: s.list[n], back: back };
      sfx("tick", 0.6);
    } else {
      save();
      IM.Progress.addCounter("Deko");
      sfx(s.cols ? "tick" : "drop", 0.6);
    }
    show(s.list ? k : undefined);
    render();
  };
  A.hsBuy = function () {
    if (!st || !st.want || !st.want.it.Cost) return;
    var w = st.want;
    var d = E.data();
    if (d.Shards < w.it.Cost) return;
    d.Shards -= w.it.Cost;
    d.Own["hs" + w.s.k + ":" + w.it.Id] = 1;
    st.want = null;
    save();
    IM.Progress.addCounter("Deko");
    sfx("coins", 0.8);
    sfx("sparkle", 0.7);
    if (IM.UI.confetti) IM.UI.confetti(50);
    st.pop = 1;
    render();
  };
  A.hsUndo = function () {
    if (!st || !st.want) return;
    st.code = st.want.back;
    st.want = null;
    show();
    render();
  };
  A.hsDice = function () {
    if (!st) return;
    dice();
    save();
    sfx("sparkle", 0.6);
    show(slotOf());
    render();
  };
  function dice() {
    var c = st ? st.code : H.code() || EMPTY;
    SLOTS.forEach(function (s, i) {
      var pool = [];
      (s.list || s.cols).forEach(function (it, n) {
        if (!s.list || (has(s, it) && (n || s.k !== "deko"))) pool.push(n);
      });
      if (pool.length) c = put(c, i, pool[Math.floor(Math.random() * pool.length)]);
    });
    if (st) st.code = c;
    else data().C = c;
  }
  // mit dem Finger um die Basis herum schauen
  root.addEventListener("pointerdown", function (e) {
    if (!st || (e.target && e.target.closest && e.target.closest("#ward"))) return;
    st.drag = e.pointerId;
    st.dx = e.clientX;
    st.vy = 0;
  }, true);
  root.addEventListener("pointermove", function (e) {
    if (!st || st.drag !== e.pointerId) return;
    var dx = e.clientX - st.dx;
    st.dx = e.clientX;
    st.yaw = Math.max(-0.9, Math.min(0.9, st.yaw - dx * 0.005));
    st.vy = -dx * 0.12;
  }, true);
  ["pointerup", "pointercancel"].forEach(function (n) {
    root.addEventListener(n, function (e) {
      if (st && st.drag === e.pointerId) st.drag = null;
    }, true);
  });
  root.addEventListener("keydown", function (e) {
    if (st && (e.code === "Escape" || e.code === "KeyQ")) H.close();
  });
  // beim Einrichten ist immer schönes Licht
  if (IM.Sky) {
    var hold0 = IM.Sky.hold;
    IM.Sky.hold = function () {
      return st ? 0.3 : hold0 ? hold0() : null;
    };
  }

  H.admin = function (what) {
    var own = E.data().Own;
    if (what === "alles") {
      [["deko", DEKO], ["dach", DACH], ["tor", TOR]].forEach(function (l) {
        l[1].forEach(function (it) {
          if (it.Cost || it.Need) own["hs" + l[0] + ":" + it.Id] = 1;
        });
      });
    } else if (what === "zufall") {
      dice();
    } else if (what === "leer") {
      Object.keys(own).forEach(function (k) {
        if (k.indexOf("hs") === 0) delete own[k];
      });
      data().C = START;
      if (st) st.code = START;
    } else if (what === "herz") {
      data().L += 10;
      hearts(IM.Street.mine());
    } else if (what === "herzneu") {
      data().Day = "";
    } else return H.open("hof") ? [true, "🔨 Basis einrichten"] : [false, "Gerade nicht möglich"];
    G.save();
    if (st) {
      show();
      render();
    }
    if (IM.Net && IM.Net.pushState) IM.Net.pushState();
    return [true, { alles: "🔨 Alle Deko gehört dir", zufall: "🎲 Neu eingerichtet", leer: "🧹 Deko weg", herz: "❤️ +10 Herzen", herzneu: "❤️ Du kannst wieder Herzen verteilen" }[what]];
  };
})(typeof window !== "undefined" ? window : globalThis);
