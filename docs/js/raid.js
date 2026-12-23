/*
  raid.js - Nachbarn, Freunde-Bonus und was Mitspieler von mir sehen
  ==================================================================
  Die Nachbarn (Bots) an der Basen-Straße, der Bonus für jeden Mitspieler und
  die Manager, die für alle sichtbar in der Basis stehen. Niemand kann einem
  anderen etwas wegnehmen.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var RC = C.Raid;
  var F = IM.Formulas;
  var G = IM.Game;
  var Cb = IM.Combat;
  var R = {};
  IM.Raid = R;

  var AREAS = ["Shaft", "Elevator", "Warehouse"];
  function now() {
    return Date.now() / 1000;
  }
  function num(v, def, lo, hi) {
    return typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def;
  }

  // ------------------------------------------------------------------
  // Speicherdaten (Weltboss)
  // ------------------------------------------------------------------
  function sanitize(raw, d) {
    var r = raw && typeof raw.Raid === "object" && raw.Raid ? raw.Raid : {};
    d.Raid = { BossWins: Math.floor(num(r.BossWins, 0, 0, 1e9)), BossSlot: num(r.BossSlot, 0, 0, 1e12) };
  }
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    sanitize(raw, d);
  };
  R.data = function () {
    if (!G.data) return null;
    if (!G.data.Raid) sanitize({}, G.data);
    return G.data.Raid;
  };

  // ------------------------------------------------------------------
  // Freunde-Bonus: mehr Spieler online = mehr Einkommen für alle
  // ------------------------------------------------------------------
  var partyN = 0;
  var partyAt = 0;
  R.partyMult = function () {
    var t = Date.now();
    if (t - partyAt > 1000) {
      partyAt = t;
      partyN = IM.Net && IM.Net.count ? IM.Net.count() : 0;
    }
    return 1 + Math.min(RC.PartyBonusMax, partyN * RC.PartyBonus);
  };

  // ------------------------------------------------------------------
  // Nachbarn und Raufbolde (Bots)
  // ------------------------------------------------------------------
  /** laufen durch die Hauptwelt und raufen gern (brawl3d.js) */
  R.RIVALS = [
    { Name: "Kuno Kieselstein", Icon: "🪨" },
    { Name: "Ronja Rostnagel", Icon: "🔩" },
    { Name: "Käpt'n Kohle", Icon: "🏴‍☠️" },
    { Name: "Gräfin Goldzahn", Icon: "🦷" },
    { Name: "Doktor Dunkelstein", Icon: "🦹" },
  ];
  /** Nachbarn an der Basen-Straße (street.js): je Basis einer */
  R.NEIGH = [
    { Name: "Nachbar Norbert", Icon: "🧔", Lv: 1, W: { Common: 80, Rare: 20 } },
    { Name: "Tante Trude", Icon: "👵", Lv: 1, W: { Common: 70, Rare: 30 } },
    { Name: "Bohrer-Bodo", Icon: "🔧", Lv: 3, W: { Common: 45, Rare: 55 } },
    { Name: "Glitzer-Gitta", Icon: "💅", Lv: 4, W: { Common: 35, Rare: 60, Epic: 5 } },
    { Name: "Funken-Fritz", Icon: "🧨", Lv: 6, W: { Rare: 88, Epic: 12 } },
    { Name: "Käthe Kristall", Icon: "🔮", Lv: 8, W: { Rare: 80, Epic: 20 } },
    { Name: "Pickel-Paule", Icon: "⛏️", Lv: 11, W: { Rare: 65, Epic: 35 } },
    { Name: "Baroness Brillant", Icon: "👒", Lv: 14, W: { Rare: 50, Epic: 47, Legendary: 3 } },
  ];
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Je Nachbar 4 Manager in der Basis; für alle Spieler gleich, alle 20 Minuten andere */
  var team = null;
  R.shift = 0;
  R.team = function (i) {
    var w = Math.floor(now() / RC.RefreshSeconds) + R.shift;
    if (!team || team.w !== w) team = { w: w, list: R.NEIGH.map(crew.bind(null, w)) };
    return team.list[i] || [];
  };
  function crew(w, rv, i) {
    var rnd = rng(w * 7919 + (i + 5) * 104729 + 17);
    var out = [];
    for (var j = 0; j < 4; j++) {
      var tot = 0;
      var k;
      for (k in rv.W) tot += rv.W[k];
      var x = rnd() * tot;
      var rar = "Common";
      for (k in rv.W) {
        rar = k;
        x -= rv.W[k];
        if (x <= 0) break;
      }
      out.push({
        key: i + ":" + j,
        Name: C.Managers.Names[Math.floor(rnd() * C.Managers.Names.length)],
        Area: AREAS[rnd() < 0.7 ? 0 : rnd() < 0.5 ? 1 : 2],
        Rarity: rar,
        Brainrot: null,
        Mutation: null,
        Look: 1 + Math.floor(rnd() * 999999998),
      });
    }
    return out;
  }

  // ------------------------------------------------------------------
  // Was andere von mir sehen: die vier besten Manager und die Siegesserie
  // ------------------------------------------------------------------
  function power(m) {
    var br = F.brainrotDef(m.Brainrot);
    return F.rarityIndex(m.Rarity) * 1000 + F.mutationMult(m.Mutation) * 10 + (br ? br.Income : 0);
  }
  function sorted() {
    return G.data.Managers.slice().sort(function (a, b) {
      return power(b) - power(a) || (a.Id < b.Id ? -1 : 1);
    });
  }
  R.publicInfo = function () {
    if (!G.data || !Cb.data()) return null;
    return {
      s: 1, // ältere Fassungen des Spiels: hier gibt es nichts zu holen
      b: Cb.data().PvpStreak || 0,
      m: sorted()
        .slice(0, 4)
        .map(function (m) {
          return { i: m.Id, n: m.Name.slice(0, 24), r: m.Rarity, b: m.Brainrot || "", u: m.Mutation || "", a: m.Area, k: m.Look || 0 };
        }),
    };
  };
  /** Angaben eines Mitspielers prüfen (kommt aus dem Netz) */
  R.cleanInfo = function (x) {
    if (!x || typeof x !== "object") return null;
    var out = { b: num(x.b, 0, 0, 999) | 0, m: [] };
    if (Array.isArray(x.m)) {
      x.m.slice(0, 4).forEach(function (m) {
        var c = R.cleanMgr(m);
        if (c) out.m.push(c);
      });
    }
    return out;
  };
  R.cleanMgr = function (m) {
    if (!m || typeof m !== "object" || typeof m.i !== "string" || !/^M\d{1,9}$/.test(m.i) || AREAS.indexOf(m.a) < 0) return null;
    var br = typeof m.b === "string" ? F.brainrotDef(m.b) : null;
    var rar = br ? br.Rarity : typeof m.r === "string" ? F.rarityDef(m.r).Id : "Common";
    var name = String(m.n || "")
      .replace(/[^A-Za-z0-9_ÄÖÜäöüß .'-]/g, "")
      .slice(0, 24);
    return { Id: m.i, Name: br ? br.Name : name || "Manager", Rarity: rar, Brainrot: br ? br.Id : null, Mutation: typeof m.u === "string" && F.mutationDef(m.u) ? m.u : null, Area: m.a, Look: num(m.k, 1, 0, 1e9) | 0 };
  };
})(typeof window !== "undefined" ? window : globalThis);
