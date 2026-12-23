/*
  graben.js - der Kern des Spiels: selber graben
  ==============================================
  Regeln ohne Grafik: das Blockfeld (10 Schichten bis zum Erdkern), Erze, Funde,
  Spitzhacken, Rucksäcke, Verkaufen, Helfer und Wiedergeburt.
  Die Grafik und die Steuerung stehen in graben3d.js.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var B = IM.BigNum;
  var C = IM.Config;
  var F = IM.Formulas;
  var G = IM.Game;
  var D = {};
  IM.Graben = D;

  // ------------------------------------------------------------------
  // Schichten. rock: zwei Felsfarben, tex: Oberfläche, dark: Farbe der Dunkelheit
  // ore: [häufig, selten, Schatz]; glow: Erz leuchtet von selbst
  // ------------------------------------------------------------------
  function ore(name, icon, color, kind) {
    return { Name: name, Icon: icon, Color: color, Kind: kind || "ore" };
  }
  D.LAYERS = [
    { Name: "Erdschicht", Icon: "🌱", tex: "erde", rock: [0x9a6238, 0x7d4d2b], dark: 0x1a100a, ores: [ore("Kohle", "⚫", 0x3c3c46), ore("Kupfer", "🟠", 0xe8793a), ore("Bernstein", "🍯", 0xffa81e, "gem")], fossil: ["Urmuschel", "🐚"] },
    { Name: "Steinschicht", Icon: "🪨", tex: "fels", rock: [0x8d96a3, 0x717a88], dark: 0x0c0f14, ores: [ore("Eisen", "🔩", 0xd9b49a), ore("Silber", "⚪", 0xe9f1f8), ore("Bergkristall", "🔷", 0xa9dcff, "gem")], fossil: ["Urkrebs", "🦐"] },
    { Name: "Moosgrotte", Icon: "🌿", tex: "moos", rock: [0x5f8f58, 0x4a7352], dark: 0x07130b, ores: [ore("Malachit", "🟢", 0x23b877), ore("Jade", "🥬", 0x7fe08a), ore("Smaragd", "💚", 0x12e06a, "gem")], fossil: ["Riesenfarn", "🌿"] },
    { Name: "Goldstollen", Icon: "🏜️", tex: "sand", rock: [0xd8a862, 0xbd8a47], dark: 0x1a1006, ores: [ore("Messing", "🟡", 0xc9a02c), ore("Gold", "🌟", 0xffc81e), ore("Topas", "🔶", 0xff9d1e, "gem")], fossil: ["Mammutzahn", "🦣"] },
    { Name: "Eiskammern", Icon: "❄️", tex: "eis", rock: [0x9fd4f2, 0x79b8e0], dark: 0x06121f, ores: [ore("Blaueis", "🧊", 0x3f9ff0), ore("Platin", "🔘", 0xeef6ff), ore("Saphir", "💙", 0x2458ff, "gem")], fossil: ["Säbelzahn", "🦷"] },
    { Name: "Pilzwelt", Icon: "🍄", tex: "erde", rock: [0x7d5a9c, 0x634583], dark: 0x110820, glow: 0.5, ores: [ore("Pilzstein", "🍄", 0xff6aa8), ore("Amethyst", "🟣", 0xb45cff), ore("Opal", "🌸", 0xff9ff0, "gem")], fossil: ["Riesenlibelle", "🪰"] },
    { Name: "Lavazone", Icon: "🌋", tex: "fels", rock: [0x5a4744, 0x45322f], dark: 0x1c0703, glow: 0.75, ores: [ore("Obsidian", "🖤", 0x6a4cc0), ore("Feuerstein", "🔥", 0xff6a1e), ore("Rubin", "❤️", 0xff1e46, "gem")], fossil: ["Dino-Kralle", "🦖"] },
    { Name: "Kristallreich", Icon: "🔮", tex: "eis", rock: [0x4d78b8, 0x3b5f9c], dark: 0x04101e, glow: 0.8, ores: [ore("Leuchtquarz", "🔹", 0x4fe6ff), ore("Mondstein", "🌙", 0xcfd8ff), ore("Diamant", "💎", 0x9ff6ff, "gem")], fossil: ["Dino-Schädel", "🦕"] },
    { Name: "Sternenhöhle", Icon: "🌌", tex: "fels", rock: [0x3f3a78, 0x302b60], dark: 0x05040f, glow: 0.9, ores: [ore("Meteorit", "☄️", 0xff8a5a), ore("Sternenstaub", "✨", 0xfff08a), ore("Nachtjuwel", "🌠", 0x8a5cff, "gem")], fossil: ["Alien-Abdruck", "👽"] },
    { Name: "Erdkern", Icon: "☀️", tex: "fels", rock: [0x8a4a2a, 0x70331c], dark: 0x240a02, glow: 1, ores: [ore("Kernglut", "🟥", 0xff4a1e), ore("Mythril", "💠", 0x5affd8), ore("Urkristall", "👑", 0xfff0b0, "gem")], fossil: ["Drachenknochen", "🐉"] },
  ];
  D.ROWS = 16; // Blöcke je Schicht
  D.METER = 2; // ein Block sind 2 Meter
  D.LAST = D.LAYERS.length * D.ROWS;
  D.layerOf = function (row) {
    return Math.max(0, Math.min(D.LAYERS.length - 1, Math.floor(row / D.ROWS)));
  };
  /** Erz mit der Nummer 0..29 */
  D.ore = function (n) {
    return D.LAYERS[Math.floor(n / 3)].ores[n % 3];
  };

  // ------------------------------------------------------------------
  // Ausrüstung
  // ------------------------------------------------------------------
  D.PICKS = [
    ["Holzhacke", 0xa9753f], ["Steinhacke", 0x9aa2ad], ["Kupferhacke", 0xe8793a], ["Eisenhacke", 0xd4dbe4], ["Stahlhacke", 0x7f9dbb],
    ["Jadehacke", 0x3fd68a], ["Goldhacke", 0xffc81e], ["Topashacke", 0xff9d1e], ["Frosthacke", 0x7fd8ff], ["Saphirhacke", 0x2f62ff],
    ["Amethysthacke", 0xb45cff], ["Rubinhacke", 0xff2a50], ["Lavahacke", 0xff6a1e], ["Diamanthacke", 0x9ff6ff], ["Mondhacke", 0xcfd8ff],
    ["Sternenhacke", 0xfff08a], ["Meteorhacke", 0xff8a5a], ["Mythrilhacke", 0x5affd8], ["Regenbogenhacke", 0xff5ad8], ["Kernhacke", 0xfff0b0],
  ].map(function (p, i) {
    return { Name: p[0], Color: p[1], Power: Math.pow(2, i), Cost: i ? 60 * Math.pow(3, i - 1) : 0 };
  });
  D.BAGS = [
    ["Stofftasche", 20], ["Schulbeutel", 30], ["Wanderrucksack", 45], ["Lederrucksack", 60], ["Bergmannssack", 80],
    ["Großer Rucksack", 100], ["Gold-Rucksack", 125], ["Expeditionssack", 150], ["Polar-Rucksack", 180], ["Saphir-Rucksack", 210],
    ["Zauberbeutel", 250], ["Drachenleder-Sack", 290], ["Lavasack", 330], ["Kristallkoffer", 380], ["Mondkoffer", 430],
    ["Sternensack", 490], ["Meteorkiste", 560], ["Mythrilkiste", 640], ["Regenbogenbeutel", 720], ["Unendlicher Sack", 1000],
  ].map(function (p, i) {
    return { Name: p[0], Size: p[1], Cost: i ? 90 * Math.pow(3, i - 1) : 0 };
  });

  // ------------------------------------------------------------------
  // Helfer: die besten sechs verdienen nebenbei ein bisschen mit
  // ------------------------------------------------------------------
  D.HELPERS = 6;
  D.SHARE = { Common: 0.004, Rare: 0.008, Epic: 0.015, Legendary: 0.03, Mythic: 0.06 };
  D.helperShare = function (m) {
    return (D.SHARE[m.Rarity] || 0.004) * F.mutationMult(m.Mutation);
  };
  /** die arbeitenden Helfer, bester zuerst */
  D.team = function (d) {
    return d.Managers.slice()
      .sort(function (a, b) {
        return D.helperShare(b) - D.helperShare(a);
      })
      .slice(0, D.HELPERS);
  };

  // ------------------------------------------------------------------
  // Geld
  // ------------------------------------------------------------------
  function oreBase(layer) {
    return 3 * Math.pow(5.2, layer);
  }
  D.oreValue = function (n) {
    return oreBase(Math.floor(n / 3)) * [1, 3, 12][n % 3];
  };
  /** So viel verdient man mit dieser Hacke ungefähr pro Sekunde beim Graben (Grundwert) */
  function digRate(d) {
    return oreBase(Math.min(D.LAYERS.length - 1, d.Dig.Pick / 1.77)) * 0.9;
  }
  /** Maßstab für alle Belohnungen, die "Geld für x Sekunden" geben */
  F.incomePerSecond = function (d, ctx) {
    return B.mulNum(F.cashMultiplier(d, ctx), digRate(d));
  };
  D.helperIncome = function (d, ctx) {
    d = d || G.data;
    ctx = ctx || G.context();
    var s = 0;
    D.team(d).forEach(function (m) {
      s += D.helperShare(m);
    });
    return B.mulNum(F.incomePerSecond(d, ctx), s * F.globalSpeedMultiplier(d, ctx));
  };
  /** vollständige Schichten in der Sammlung: je +5 % Verkaufspreis */
  D.sets = function (d) {
    var n = 0;
    for (var l = 0; l < D.LAYERS.length; l++) if (D.setDone(d, l)) n++;
    return n;
  };
  D.setDone = function (d, l) {
    if (!d.Dig) return false;
    var f = d.Dig.Found;
    return !!(f["o" + l * 3] && f["o" + (l * 3 + 1)] && f["o" + (l * 3 + 2)] && f["f" + l]);
  };
  F.bookBonus = function (d) {
    return 1 + 0.05 * D.sets(d);
  };

  // ------------------------------------------------------------------
  // Rucksack
  // ------------------------------------------------------------------
  D.load = function (d) {
    d = d || G.data;
    var n = 0;
    for (var k in d.Dig.Load) n += d.Dig.Load[k];
    return n;
  };
  D.size = function (d) {
    return D.BAGS[(d || G.data).Dig.Bag].Size;
  };
  D.full = function () {
    return D.load() >= D.size();
  };
  D.loadValue = function () {
    var d = G.data;
    var s = 0;
    for (var k in d.Dig.Load) s += d.Dig.Load[k] * D.oreValue(+k);
    return B.mulNum(F.cashMultiplier(d, G.context()), s);
  };
  D.sell = function () {
    var d = G.data;
    var n = D.load();
    if (!n) return [false, "Dein Rucksack ist leer. Grab erst ein paar Erze aus!"];
    var v = D.loadValue();
    d.Dig.Load = {};
    G.addCash(v);
    G.emit("effect", "Sale", { Amount: v, Items: n });
    IM.Progress.ensureQuests();
    G.save();
    return [true, null];
  };
  D.next = function (kind) {
    var d = G.data;
    var list = kind === "Bag" ? D.BAGS : D.PICKS;
    return list[d.Dig[kind] + 1] || null;
  };
  D.buy = function (kind) {
    var d = G.data;
    var n = D.next(kind);
    if (!n) return [false, "Das ist schon das Beste!"];
    if (!G.spendCash(B.new(n.Cost))) return [false, "Dafür fehlt dir noch Geld: " + F.money(B.new(n.Cost))];
    d.Dig[kind]++;
    G.emit("effect", "Purchase", { Levels: 1, Kind: kind, Name: n.Name });
    IM.Progress.ensureQuests();
    G.save();
    return [true, (kind === "Bag" ? "🎒 " : "⛏️ ") + n.Name + "!"];
  };
  D.canBuy = function () {
    var d = G.data;
    return ["Pick", "Bag"].filter(function (k) {
      var n = D.next(k);
      return n && !B.lt(d.Cash, B.new(n.Cost));
    });
  };

  // ------------------------------------------------------------------
  // Blockfeld. Spalten i (x), Reihen j (nach unten), k (z).
  // Links ist ein Rand mit den Aufzug-Kammern, sonst ein Block Grundfels.
  // ------------------------------------------------------------------
  var S = 4;
  var NI = 20;
  var NK = 12;
  var NJ = D.LAST + 1;
  var L = (D.F = { S: S, NI: NI, NK: NK, NJ: NJ, X0: -34, Z0: -56, I0: 3, I1: 18, K0: 1, K1: 10 });
  L.x0 = L.X0 + L.I0 * S;
  L.x1 = L.X0 + (L.I1 + 1) * S;
  L.z0 = L.Z0 + L.K0 * S;
  L.z1 = L.Z0 + (L.K1 + 1) * S;
  var T = (D.T = { AIR: 0, ROCK: 1, A: 2, B: 3, C: 4, CHEST: 5, TNT: 6, FOSSIL: 7, HELPER: 8, LUCK: 9, BED: 255 });
  var cells = new Uint8Array(NI * NJ * NK);
  var gen = new Uint8Array(cells.length); // wie oft nachgewachsen
  D.cells = cells;
  D.damage = {}; // Zelle -> Rest-Leben 0..1
  D.fix = {}; // Zellen, die immer gleich nachwachsen (Truhen in den Höhlen)
  D.dug = {}; // Zelle -> Zeit, wann sie nachwächst
  D.caves = [];
  D.changed = null; // graben3d.js: function (idx)

  var idx = (D.idx = function (i, j, k) {
    return i + NI * (k + NK * j);
  });
  D.cell = function (i, j, k) {
    if (j < 0) return T.AIR;
    if (i < 0 || k < 0 || i >= NI || k >= NK || j >= NJ) return T.BED;
    return cells[idx(i, j, k)];
  };
  D.ijk = function (n) {
    var j = Math.floor(n / (NI * NK));
    n -= j * NI * NK;
    var k = Math.floor(n / NI);
    return [n - k * NI, j, k];
  };
  D.solidAt = function (x, y, z) {
    var i = Math.floor((x - L.X0) / S);
    var k = Math.floor((z - L.Z0) / S);
    if (i < 0 || k < 0 || i >= NI || k >= NK) return false;
    return D.cell(i, Math.floor(-y / S), k) !== T.AIR;
  };
  D.inField = function (x, z, pad) {
    pad = pad || 0;
    return x > L.x0 - pad && x < L.x1 + pad && z > L.z0 - pad && z < L.z1 + pad;
  };

  function hash(a, b, c, s) {
    var h = Math.imul(a + 11, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791) ^ Math.imul(s + 1, 2654435761);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  D.hash = hash;
  /** Jeden Tag liegen die Schätze woanders - für alle Spieler gleich */
  D.seed = Math.floor(Date.now() / 86400000);

  function roll(i, j, k, g) {
    var r = hash(i, j, k, D.seed * 31 + g * 977);
    // Erze kommen in Nestern vor: ein Nachbar-Raster gibt den Ton an
    var nest = hash(i >> 1, j >> 1, k >> 1, D.seed * 17 + 5);
    var easy = j < 2;
    if (!easy) {
      if (r < 0.004) return T.CHEST;
      if (r < 0.012) return T.TNT;
      if (r < 0.0155) return T.FOSSIL;
      if (r < 0.0172) return T.HELPER;
      if (r < 0.0232) return T.LUCK;
    }
    r = hash(k, i, j, D.seed * 13 + g * 71 + 3);
    if (r < 0.02 + (nest > 0.9 ? 0.16 : 0)) return T.C;
    if (r < 0.11 + (nest > 0.6 && nest <= 0.9 ? 0.2 : 0)) return T.B;
    if (r < 0.32 + (nest < 0.35 ? 0.28 : 0)) return T.A;
    return T.ROCK;
  }

  D.stationRow = function (l) {
    return l * D.ROWS;
  };
  function carve(c) {
    for (var i = c.i; i < c.i + c.w; i++)
      for (var j = c.j; j < c.j + c.h; j++)
        for (var k = c.k; k < c.k + c.d; k++) cells[idx(i, j, k)] = T.AIR;
  }
  /** Feld neu anlegen */
  D.build = function () {
    D.damage = {};
    D.dug = {};
    D.fix = {};
    D.caves = [];
    gen.fill(0);
    var i, j, k, l;
    for (j = 0; j < NJ; j++)
      for (k = 0; k < NK; k++)
        for (i = 0; i < NI; i++) {
          var inn = i >= L.I0 && i <= L.I1 && k >= L.K0 && k <= L.K1 && j < D.LAST;
          cells[idx(i, j, k)] = inn ? roll(i, j, k, 0) : T.BED;
        }
    for (l = 1; l < D.LAYERS.length; l++) carve({ i: 1, j: D.stationRow(l), k: 4, w: 2, h: 2, d: 4 });
    // Höhlen: je Schicht eine mit Monstern und Schatz, in Schicht 3, 6 und 10 dazu die Halle des Wächters
    for (l = 0; l < D.LAYERS.length; l++) {
      var h = function (n) {
        return hash(l, n, 5, D.seed * 7);
      };
      var c = { l: l, i: 5 + Math.floor(h(1) * 9), j: l * D.ROWS + 5 + Math.floor(h(2) * 3), k: 2 + Math.floor(h(3) * 4), w: 5, h: 2, d: 4, kind: "mob" };
      carve(c);
      c.chest = idx(c.i + 2, c.j + 1, c.k + 1);
      D.fix[c.chest] = cells[c.chest] = T.CHEST;
      D.caves.push(c);
      if (l === 2 || l === 5 || l === 9) {
        var b = { l: l, i: 6 + Math.floor(h(4) * 3), j: l * D.ROWS + 11, k: 2, w: 9, h: 3, d: 8, kind: "boss" };
        carve(b);
        D.caves.push(b);
      }
    }
  };

  /** Leben eines Blocks */
  D.hp = function (type, row) {
    var h = (row < 1 ? 2 : 3) * Math.pow(3.4, row / D.ROWS);
    return type === T.A ? h * 1.15 : type === T.B ? h * 1.4 : type === T.C ? h * 2 : type === T.FOSSIL || type === T.CHEST ? h * 1.6 : type === T.TNT ? h * 0.5 : h;
  };
  D.power = function () {
    var d = G.data;
    return D.PICKS[d.Dig.Pick].Power * (D.boost || 1);
  };
  /** Schläge pro Sekunde */
  D.speed = function () {
    return 3 * Math.min(4, F.globalSpeedMultiplier(G.data, G.context()));
  };

  var GROW = 240; // Sekunden, bis ein leerer Block nachwächst
  D.clear = function (n) {
    cells[n] = T.AIR;
    delete D.damage[n];
    D.dug[n] = G.now() + GROW + Math.random() * 60;
    if (D.changed) D.changed(n);
  };

  function find(id, n) {
    var f = G.data.Dig.Found;
    var fresh = !f[id];
    f[id] = (f[id] || 0) + (n || 1);
    return fresh;
  }

  /**
   * Einmal auf einen Block schlagen.
   * -> null (geht nicht) | { full } | { left 0..1 } | { broke, type, layer, row, ore, fresh, cash, cells }
   */
  D.hit = function (n, power) {
    var t = cells[n];
    if (t === T.AIR || t === T.BED) return null;
    var c = D.ijk(n);
    var row = c[1];
    var isOre = t >= T.A && t <= T.C;
    if (isOre && D.full()) return { full: true };
    var left = (D.damage[n] === undefined ? 1 : D.damage[n]) - (power || D.power()) / D.hp(t, row);
    if (left > 0.0001) {
      D.damage[n] = left;
      return { left: left, type: t, row: row };
    }
    return D.take(n);
  };

  D.take = function (n) {
    var d = G.data;
    var t = cells[n];
    var c = D.ijk(n);
    var row = c[1];
    var l = D.layerOf(row);
    var r = { broke: true, type: t, layer: l, row: row, n: n };
    D.clear(n);
    d.Dig.Blocks++;
    var xp = 1;
    if (t >= T.A && t <= T.C) {
      var o = l * 3 + t - T.A;
      r.ore = o;
      if (D.full()) r.full = true;
      else {
        // mit Glück zählt ein Erz doppelt
        r.count = Math.random() < Math.min(0.6, (G.luck() - 1) * 0.15) ? 2 : 1;
        if (D.load() + r.count > D.size()) r.count = 1;
        d.Dig.Load[o] = (d.Dig.Load[o] || 0) + r.count;
      }
      r.fresh = find("o" + o);
      xp = [2, 3, 7][t - T.A];
      IM.Progress.addCounter("Ore");
    } else if (t === T.FOSSIL) {
      r.fresh = find("f" + l);
      r.cash = G.reward(90);
      xp = 15;
      IM.Progress.addCounter("Fossil");
    } else if (t === T.LUCK) {
      r.cash = G.reward(25);
      xp = 5;
      G.emit("effect", "Lucky", { Amount: r.cash });
    } else if (t === T.CHEST) {
      r.cash = G.reward(60);
      r.gems = Math.random() < 0.25 ? 1 : 0;
      if (r.gems) G.addGems(1);
      xp = 15;
      IM.Progress.addCounter("Chest");
    } else if (t === T.HELPER) {
      r.helper = G.hire({ Layer: l });
      xp = 0; // gibt es schon beim Auftauchen
    }
    var hadSet = r.fresh && D.setDone(d, l);
    if (hadSet) r.set = true;
    IM.Progress.addCounter("Block");
    IM.Progress.addXp(Math.round(xp * (1 + l * 0.2)));
    if (t === T.TNT) r.blast = true;
    return r;
  };

  /** Sprengfass: alles im Umkreis bricht heraus; liefert die Ergebnisse */
  D.blast = function (n, rad) {
    var c = D.ijk(n);
    var out = [];
    rad = rad || 1;
    for (var dj = -rad; dj <= rad; dj++)
      for (var dk = -rad; dk <= rad; dk++)
        for (var di = -rad; di <= rad; di++) {
          var i = c[0] + di, j = c[1] + dj, k = c[2] + dk;
          var t = D.cell(i, j, k);
          if (j < 0 || t === T.AIR || t === T.BED) continue;
          if (t >= T.A && t <= T.C && D.full()) continue;
          out.push(D.take(idx(i, j, k)));
        }
    return out;
  };

  /** Wie tief steht man? Merkt sich die Rekord-Tiefe und offene Aufzug-Kammern */
  D.reach = function (row) {
    var g = G.data.Dig;
    if (row > g.Depth) g.Depth = row;
    if (row > g.Run) {
      g.Run = row;
      var l = D.layerOf(row);
      if (l > g.Stop) {
        g.Stop = l;
        G.emit("effect", "Unlock", { Index: l });
        IM.Progress.ensureQuests();
        G.save();
      }
    }
  };

  /** Leere Blöcke wachsen nach, wenn niemand in der Nähe ist. near(i,j,k) -> bool */
  D.grow = function (near) {
    var now = G.now();
    var m = 0;
    for (var n in D.dug) {
      if (D.dug[n] > now || ++m > 60) continue;
      var c = D.ijk(+n);
      if (near(c[0], c[1], c[2])) continue;
      delete D.dug[n];
      gen[n]++;
      cells[n] = D.fix[n] || roll(c[0], c[1], c[2], gen[n]);
      if (D.changed) D.changed(+n);
    }
  };

  // ------------------------------------------------------------------
  // Speichern
  // ------------------------------------------------------------------
  D.fresh = function () {
    return { Pick: 0, Bag: 0, Load: {}, Depth: 0, Run: 0, Stop: 0, Blocks: 0, Found: {}, Boss: {} };
  };
  function int(v, lo, hi) {
    v = Math.floor(+v || 0);
    return v < lo ? lo : v > hi ? hi : v;
  }
  D.clean = function (raw) {
    var g = D.fresh();
    if (!raw || typeof raw !== "object") return g;
    g.Pick = int(raw.Pick, 0, D.PICKS.length - 1);
    g.Bag = int(raw.Bag, 0, D.BAGS.length - 1);
    g.Depth = int(raw.Depth, 0, D.LAST);
    g.Run = int(raw.Run, 0, D.LAST);
    g.Stop = int(raw.Stop, 0, D.LAYERS.length - 1);
    g.Blocks = int(raw.Blocks, 0, 1e12);
    var room = D.BAGS[g.Bag].Size;
    for (var k = 0; k < D.LAYERS.length * 3; k++) {
      var n = int(raw.Load && raw.Load[k], 0, room);
      if (n) g.Load[k] = n;
      room -= n;
      n = int(raw.Found && raw.Found["o" + k], 0, 1e9);
      if (n) g.Found["o" + k] = n;
    }
    for (k = 0; k < D.LAYERS.length; k++) {
      n = int(raw.Found && raw.Found["f" + k], 0, 1e9);
      if (n) g.Found["f" + k] = n;
      if (raw.Boss && raw.Boss[k] > 0) g.Boss[k] = int(raw.Boss[k], 0, 1e9);
    }
    return g;
  };

  D.build();
})(typeof window !== "undefined" ? window : globalThis);
