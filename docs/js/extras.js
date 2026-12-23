/*
  extras.js - alles zum Sammeln: Erfolge, Album, Minenpass, Glücksrad,
  Reittiere und Laufspuren
  =====================================================================
  Alles liegt hinter EINEM Knopf (🎒 Extras), damit der Bildschirm frei bleibt.
  Der Spielstand steht in G.data.Extra und wandert mit dem Konto mit.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var F = IM.Formulas;
  var B = IM.BigNum;
  var doc = root.document;
  var E = {};
  IM.Extra = E;

  // ------------------------------------------------------------------
  // Listen
  // ------------------------------------------------------------------
  // Wann: "" immer, sonst nur nachts (N), tags (T) oder bei Wetter
  var FISH = [
    { Id: "forelle", Name: "Bachforelle", Icon: "🐟", R: 0, C: 0x9a8a5a, When: "", Cm: [18, 45] },
    { Id: "karpfen", Name: "Karpfen", Icon: "🐟", R: 0, C: 0xb98a3a, When: "", Cm: [25, 80] },
    { Id: "barsch", Name: "Streifenbarsch", Icon: "🐠", R: 0, C: 0x5a9a4a, When: "", Cm: [12, 40] },
    { Id: "stiefel", Name: "Alter Stiefel", Icon: "🥾", R: 0, C: 0x6a4a2a, When: "", Cm: [28, 32] },
    { Id: "krebs", Name: "Flusskrebs", Icon: "🦞", R: 1, C: 0xc84a2a, When: "", Cm: [8, 18] },
    { Id: "hecht", Name: "Hecht", Icon: "🐟", R: 1, C: 0x4a7a4a, When: "", Cm: [40, 120] },
    { Id: "sonnen", Name: "Sonnenfisch", Icon: "🐠", R: 1, C: 0xffb82a, When: "T", Cm: [15, 50] },
    { Id: "laterne", Name: "Laternenfisch", Icon: "🐡", R: 1, C: 0x6ad8ff, When: "N", Cm: [10, 35] },
    { Id: "kugel", Name: "Kugelfisch", Icon: "🐡", R: 1, C: 0xe8c86a, When: "", Cm: [12, 40] },
    { Id: "tintling", Name: "Tintling", Icon: "🦑", R: 2, C: 0xb05ac8, When: "N", Cm: [20, 90] },
    { Id: "regen", Name: "Regenbogenforelle", Icon: "🌈", R: 2, C: 0xff8ac8, When: "rain", Cm: [30, 70] },
    { Id: "blitzaal", Name: "Blitzaal", Icon: "⚡", R: 2, C: 0xffe84a, When: "storm", Cm: [60, 180] },
    { Id: "eisfisch", Name: "Eisfisch", Icon: "🧊", R: 2, C: 0xa8e8ff, When: "snow", Cm: [20, 60] },
    { Id: "nebel", Name: "Nebelrochen", Icon: "🌫️", R: 2, C: 0xa0a8b8, When: "fog", Cm: [50, 160] },
    { Id: "bluete", Name: "Blütenkoi", Icon: "🌸", R: 2, C: 0xffa0c0, When: "petals", Cm: [25, 75] },
    { Id: "kiste", Name: "Versunkene Truhe", Icon: "🧰", R: 2, C: 0xa8702a, When: "", Cm: [40, 60] },
    { Id: "gold", Name: "Goldbarren-Barsch", Icon: "🏆", R: 3, C: 0xffc81a, When: "", Cm: [30, 90] },
    { Id: "kristall", Name: "Kristallwels", Icon: "💎", R: 3, C: 0x8a6aff, When: "N", Cm: [80, 240] },
    { Id: "hai", Name: "Grubenhai", Icon: "🦈", R: 3, C: 0x5a7a9a, When: "", Cm: [150, 420] },
    { Id: "mond", Name: "Mondwal-Baby", Icon: "🐳", R: 4, C: 0xc8d8ff, When: "N", Cm: [200, 600] },
  ];
  var FR = [
    { Name: "Gewöhnlich", Color: "#8a9099", W: 60, Sec: 25, Xp: 4 },
    { Name: "Ungewöhnlich", Color: "#3aa84a", W: 26, Sec: 60, Xp: 8 },
    { Name: "Selten", Color: "#2f80e8", W: 10, Sec: 150, Xp: 18 },
    { Name: "Episch", Color: "#9a4ae8", W: 3.2, Sec: 420, Xp: 40 },
    { Name: "Legendär", Color: "#ff9a1a", W: 0.8, Sec: 1200, Xp: 100 },
  ];
  E.FISH = FISH;
  E.fishModel = function (id) {
    return id === "kiste" ? "chestWood" : id === "eisfisch" ? "fiEis" : "fi" + id.charAt(0).toUpperCase() + id.slice(1);
  };
  E.FISH_R = FR;

  // Reittiere: Speed = Tempo beim Laufen
  var MOUNTS = [
    { Id: "pig", Name: "Rennschwein", Icon: "🐷", Speed: 1.35, Need: "Erreiche Level 4", has: function () { return G.data.PlayerLevel >= 4; } },
    { Id: "cart", Name: "Raketen-Lore", Icon: "🛒", Speed: 1.5, Need: "Fahre 5-mal Achterbahn", has: function (d) { return d.S.ride >= 5; } },
    { Id: "chick", Name: "Riesen-Goldhuhn", Icon: "🐔", Speed: 1.55, Need: "Fange 5 Goldhühner", has: function (d) { return d.S.chicken >= 5; } },
    { Id: "cloud", Name: "Gewitterwolke", Icon: "☁️", Speed: 1.65, Need: "Minenpass Stufe 12", has: function (d) { return d.PassGot >= 12; } },
    { Id: "shark", Name: "Land-Hai", Icon: "🦈", Speed: 1.75, Need: "Entdecke 12 Fischarten", has: function () { return E.fishKinds() >= 12; } },
    { Id: "dragon", Name: "Grubendrache", Icon: "🐲", Speed: 1.9, Need: "Minenpass Stufe 25", has: function (d) { return d.PassGot >= 25; } },
    { Id: "tri", Name: "Triceratops", Icon: "🦏", Speed: 1.6, Need: "Bring 3 Dino-Eier ins Nest (🌋 Dino-Vulkan)", has: function () { return vulkan("Eggs") >= 3; } },
    { Id: "rex", Name: "T-Rex", Icon: "🦖", Speed: 2, Need: "Besiege den Magma-Rex (🌋 Dino-Vulkan)", has: function () { return vulkan("Boss") >= 1; } },
    { Id: "duck", Name: "Riesen-Goldente", Icon: "🦆", Speed: 2, Need: "Finde alle 40 Goldenten", has: function () { return !!IM.Enten && IM.Enten.all(); } },
    { Id: "ren", Name: "Rentier", Icon: "🦌", Speed: 1.7, Need: "Fang 12 Geschenke vom Schlitten (🎄 im Winter)", has: function (d) { return d.S.gift >= 12; } },
  ];
  function vulkan(k) {
    return (G.data && G.data.Vulkan && G.data.Vulkan[k]) || 0;
  }
  E.MOUNTS = MOUNTS;
  var TRAILS = [
    { Id: "", Name: "Keine", Icon: "🚫", Need: "", has: function () { return true; } },
    { Id: "star", Name: "Sternenstaub", Icon: "✨", Need: "Mache 25 Saltos", has: function (d) { return d.S.flip >= 25; } },
    { Id: "rainbow", Name: "Regenbogen", Icon: "🌈", Need: "Minenpass Stufe 5", has: function (d) { return d.PassGot >= 5; } },
    { Id: "fire", Name: "Feuerspur", Icon: "🔥", Need: "Gewinne 10 Kämpfe", has: function () { return (G.data.Counters && G.data.Counters.Duel) >= 10; } },
    { Id: "bubble", Name: "Seifenblasen", Icon: "🫧", Need: "Fange 20 Fische", has: function (d) { return d.S.fish >= 20; } },
    { Id: "coin", Name: "Münzregen", Icon: "🪙", Need: "Finde 30 Goldnuggets", has: function (d) { return d.S.nugget >= 30; } },
  ];
  E.TRAILS = TRAILS;

  // Erfolge: je drei Stufen (Bronze, Silber, Gold)
  var ACH = [
    { Id: "flip", Icon: "🤸", Name: "Akrobat", Text: "Mache % Saltos", T: [10, 100, 500] },
    { Id: "glide", Icon: "🪂", Name: "Überflieger", Text: "Gleite % Sekunden", T: [30, 300, 1500] },
    { Id: "boing", Icon: "🎪", Name: "Hüpfball", Text: "Springe %-mal auf Trampoline", T: [10, 80, 400] },
    { Id: "cannon", Icon: "💣", Name: "Kanonenkugel", Text: "Fliege %-mal mit der Kanone", T: [3, 20, 100] },
    { Id: "ride", Icon: "🎢", Name: "Achterbahn-Fan", Text: "Fahre %-mal Achterbahn", T: [1, 15, 60] },
    { Id: "coin", Icon: "🪙", Name: "Münzjäger", Text: "Sammle % Münzen auf der Achterbahn", T: [50, 600, 3000] },
    { Id: "fish", Icon: "🎣", Name: "Angler", Text: "Fange % Fische", T: [5, 50, 250] },
    { Id: "kinds", Icon: "📖", Name: "Fischforscher", Text: "Entdecke % Fischarten", T: [5, 12, 20], val: function () { return E.fishKinds(); } },
    { Id: "obby", Icon: "🧗", Name: "Kletterkönig", Text: "Schaffe den Parkour %-mal", T: [1, 10, 50] },
    { Id: "nugget", Icon: "✨", Name: "Spürnase", Text: "Finde % Goldnuggets", T: [5, 40, 200] },
    { Id: "chicken", Icon: "🐔", Name: "Hühnerfänger", Text: "Fange % Goldhühner", T: [1, 10, 50] },
    { Id: "ghost", Icon: "👻", Name: "Geisterjäger", Text: "Fange % Nachtgeister", T: [5, 50, 250] },
    { Id: "fever", Icon: "🔥", Name: "Fieberkopf", Text: "Starte %-mal den Fieber-Modus", T: [3, 30, 150] },
    { Id: "dance", Icon: "🕺", Name: "Partymaus", Text: "Tanze %-mal", T: [3, 30, 150] },
    { Id: "party", Icon: "🪩", Name: "Tanzstar", Text: "Hole % Sterne auf der Tanzfläche", T: [3, 40, 200] },
    { Id: "crystal", Icon: "💠", Name: "Kristallsammler", Text: "Baue % Kristalle auf den Himmelsinseln ab", T: [3, 40, 200] },
    { Id: "tief", Icon: "🌍", Name: "Tiefgräber", Text: "Erreiche Schicht %", T: [3, 6, 10], val: function () { return IM.Graben.layerOf(G.data.Dig.Depth || 0) + 1; } },
    { Id: "fossil", Icon: "🦴", Name: "Knochenjäger", Text: "Grabe % Fossilien aus", T: [2, 25, 120], val: function () { return G.data.Counters.Fossil || 0; } },
    { Id: "cave", Icon: "👾", Name: "Höhlenheld", Text: "Besiege % Höhlen-Monster", T: [3, 40, 200], val: function () { return G.data.Counters.Cave || 0; } },
    { Id: "wear", Icon: "🎩", Name: "Modestar", Text: "Besitze % besondere Kleidungsstücke", T: [1, 8, 18], val: function () { return IM.Look ? IM.Look.owned() : 0; } },
    { Id: "race", Icon: "🏁", Name: "Rennfahrer", Text: "Gewinne % Himmelsrennen", T: [1, 10, 50] },
    { Id: "fuse", Icon: "✨", Name: "Verschmelzer", Text: "Verschmelze %-mal drei gleiche Pets", T: [1, 10, 60] },
    { Id: "gift", Icon: "🎁", Name: "Geschenkejäger", Text: "Fang % Winter-Geschenke", T: [5, 40, 150] },
    { Id: "snow", Icon: "⛄", Name: "Schneeballprofi", Text: "Triff % Schneemänner um", T: [3, 25, 120] },
    { Id: "farben", Icon: "🎨", Name: "Farbenkönig", Text: "Gewinne die Farben-Party %-mal", T: [1, 10, 50], val: function () { return IM.Party ? IM.Party.wins() : 0; } },
    { Id: "tausch", Icon: "🤝", Name: "Tauschmeister", Text: "Tausche %-mal mit Tina oder Freunden", T: [1, 15, 80], val: function () { return IM.Tausch ? IM.Tausch.sum() : 0; } },
    { Id: "ente", Icon: "🦆", Name: "Entenforscher", Text: "Finde % versteckte Goldenten", T: [3, 16, 40], val: function () { return IM.Enten ? IM.Enten.count() : 0; } },
    { Id: "wheel", Icon: "🎡", Name: "Glückspilz", Text: "Drehe %-mal am Glücksrad", T: [3, 20, 100] },
    { Id: "work", Icon: "⛏️", Name: "Fleißiger Kumpel", Text: "Hacke % Blöcke auf", T: [100, 1500, 10000], val: function () { return G.data.Counters.Block || 0; } },
    { Id: "duel", Icon: "⚔️", Name: "Champion", Text: "Gewinne % Kämpfe", T: [3, 25, 120], val: function () { return G.data.Counters.Duel || 0; } },
    { Id: "boss", Icon: "👹", Name: "Bosskiller", Text: "Besiege den Weltboss %-mal", T: [1, 10, 50], val: function () { return G.data.Counters.Boss || 0; } },
    { Id: "chest", Icon: "🎁", Name: "Schatzsucher", Text: "Öffne % Truhen", T: [5, 50, 250], val: function () { return G.data.ChestsOpened || 0; } },
    { Id: "reb", Icon: "⭐", Name: "Neustarter", Text: "Mache % Neustarts", T: [1, 10, 50], val: function () { return G.data.Rebirths || 0; } },
  ];
  E.ACH = ACH;
  var TIER = [
    { Name: "Bronze", Icon: "🥉", Sec: 120, Xp: 20 },
    { Name: "Silber", Icon: "🥈", Sec: 400, Xp: 60 },
    { Name: "Gold", Icon: "🥇", Sec: 1200, Xp: 150, Gems: 3 },
  ];

  // Minenpass: 30 Stufen, alles gratis
  var PASS = [];
  (function () {
    var special = {
      3: { spin: 1, t: "🎡 1 Glücksrad-Dreh" },
      5: { t: "🌈 Regenbogen-Spur" },
      7: { spin: 2, t: "🎡 2 Glücksrad-Drehs" },
      10: { gems: 5, t: "💎 5 Gems" },
      12: { t: "☁️ Reittier Gewitterwolke" },
      15: { item: 3, t: "🎒 3 Items" },
      18: { spin: 3, t: "🎡 3 Glücksrad-Drehs" },
      20: { gems: 10, t: "💎 10 Gems" },
      25: { t: "🐲 Reittier Grubendrache" },
      30: { gems: 25, spin: 5, t: "💎 25 Gems + 🎡 5 Drehs" },
    };
    for (var i = 1; i <= 30; i++) {
      var s = special[i];
      if (s) PASS.push({ spin: s.spin || 0, gems: s.gems || 0, item: s.item || 0, sec: 0, t: s.t, big: true });
      else if (i % 4 === 0) PASS.push({ item: 1, sec: 0, t: "🎒 1 Item" });
      else PASS.push({ sec: 120 + i * 20, t: "💰 " + Math.round((120 + i * 20) / 60) + " Min Geld" });
    }
  })();
  E.PASS = PASS;
  function passNeed(lv) {
    return 40 + lv * 12;
  }

  // Glücksrad
  var WHEEL = [
    { t: "💰", s: "5 Min Geld", W: 24, sec: 300, c: "#f7b52c" },
    { t: "🎒", s: "1 Item", W: 16, item: 1, c: "#5ac85a" },
    { t: "💰", s: "10 Min Geld", W: 18, sec: 600, c: "#ff8a3a" },
    { t: "💎", s: "2 Gems", W: 9, gems: 2, c: "#3ab0f0" },
    { t: "🎫", s: "60 Pass-XP", W: 14, xp: 60, c: "#b46af0" },
    { t: "💰", s: "20 Min Geld", W: 9, sec: 1200, c: "#f25a5a" },
    { t: "🎡", s: "Nochmal!", W: 7, spin: 2, c: "#ff8ac0" },
    { t: "👑", s: "JACKPOT 1 Std", W: 3, sec: 3600, gems: 5, c: "#ffd83a", big: true },
  ];
  E.WHEEL = WHEEL;

  // ------------------------------------------------------------------
  // Spielstand
  // ------------------------------------------------------------------
  var STATS = ["race", "gift", "snow", "fuse", "flip", "glide", "boing", "cannon", "ride", "coin", "fish", "obby", "nugget", "chicken", "ghost", "fever", "dance", "wheel", "crystal", "party", "wear"];
  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function int(v, lo, hi) {
    return typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo;
  }
  function has(list, id) {
    return list.some(function (x) {
      return x.Id === id;
    });
  }
  function clean(r) {
    r = isObj(r) ? r : {};
    var d = { S: {}, Fish: {}, Best: {}, Ach: {}, PassXp: int(r.PassXp, 0, 1e9), PassLv: int(r.PassLv, 0, 9999), PassGot: int(r.PassGot, 0, 9999), Spins: int(r.Spins, 0, 999), WheelDay: typeof r.WheelDay === "string" ? r.WheelDay.slice(0, 12) : "", NugDay: typeof r.NugDay === "string" ? r.NugDay.slice(0, 12) : "", Nug: [], Mount: has(MOUNTS, r.Mount) ? r.Mount : "", Trail: has(TRAILS, r.Trail) ? r.Trail : "", ObbyBest: 0, MapDay: typeof r.MapDay === "string" ? r.MapDay.slice(0, 12) : "", MapN: int(r.MapN, 0, 99), RideBest: int(r.RideBest, 0, 9999), Seen: {}, Look: IM.Look ? IM.Look.clean(r.Look) : "", Shards: int(r.Shards, 0, 1e7), Own: {}, CrT: {}, DanceBest: {} };
    if (IM.Book) d.Book = IM.Book.clean(r.Book);
    if (IM.Haus) d.Haus = IM.Haus.cleanData(r.Haus);
    if (IM.Tausch) d.Tausch = IM.Tausch.clean(r.Tausch);
    if (IM.Winter) d.Winter = IM.Winter.clean(r.Winter);
    if (IM.Silvester) d.Silvester = IM.Silvester.clean(r.Silvester);
    if (IM.Race) d.Rennen = IM.Race.clean(r.Rennen);
    if (IM.Party) d.Farben = IM.Party.clean(r.Farben);
    if (IM.Enten) d.Enten = IM.Enten.clean(r.Enten);
    STATS.forEach(function (k) {
      d.S[k] = int(isObj(r.S) ? r.S[k] : 0, 0, 1e9);
    });
    FISH.forEach(function (f) {
      var n = int(isObj(r.Fish) ? r.Fish[f.Id] : 0, 0, 1e9);
      if (n) {
        d.Fish[f.Id] = n;
        d.Best[f.Id] = int(isObj(r.Best) ? r.Best[f.Id] : 0, f.Cm[0], f.Cm[1] * 2);
      }
    });
    ACH.forEach(function (a) {
      var n = int(isObj(r.Ach) ? r.Ach[a.Id] : 0, 0, 3);
      if (n) d.Ach[a.Id] = n;
    });
    if (Array.isArray(r.Nug)) d.Nug = r.Nug.filter(function (n) { return typeof n === "number" && n >= 0 && n < 50; }).slice(0, 50);
    if (typeof r.ObbyBest === "number" && r.ObbyBest > 5 && r.ObbyBest < 3600) d.ObbyBest = Math.round(r.ObbyBest * 100) / 100;
    // Kleiderschrank, Kristalle, Tanz-Rekorde
    if (isObj(r.Own)) Object.keys(r.Own).slice(0, 220).forEach(function (k) { if ((IM.Look && IM.Look.known(k)) || (IM.Haus && IM.Haus.known(k))) d.Own[k] = 1; });
    if (isObj(r.CrT)) for (var ci = 0; ci < 12; ci++) if (r.CrT[ci]) d.CrT[ci] = int(r.CrT[ci], 0, 4e9);
    if (isObj(r.DanceBest)) for (var di = 0; di < 8; di++) if (r.DanceBest[di]) d.DanceBest[di] = int(r.DanceBest[di], 0, 999999);
    if (isObj(r.Seen)) Object.keys(r.Seen).slice(0, 80).forEach(function (k) { d.Seen[k.slice(0, 16)] = 1; });
    return d;
  }
  var before = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (before) before(raw, d);
    d.Extra = clean(raw.Extra);
  };
  E.data = function () {
    if (!G.data.Extra || !G.data.Extra.S) G.data.Extra = clean(G.data.Extra);
    return G.data.Extra;
  };
  E.fishKinds = function () {
    return Object.keys(E.data().Fish).length;
  };
  function today() {
    var t = new Date();
    return t.getFullYear() + "-" + (t.getMonth() + 1) + "-" + t.getDate();
  }
  E.today = today;

  // ------------------------------------------------------------------
  // Belohnungen
  // ------------------------------------------------------------------
  /** Geld für so viele Sekunden Einkommen (mit Mindestbetrag) */
  E.pay = function (sec) {
    var cash = B.max(B.mulNum(G.income(), sec), B.new(Math.ceil(sec * 1.5 * Math.max(1, G.data.PlayerLevel))));
    G.addCash(cash);
    return F.money(cash);
  };
  function giveItems(n) {
    var out = [];
    for (var i = 0; i < n && IM.Items; i++) {
      var id = IM.Items.roll(false);
      IM.Items.add(id, 1);
      var d = IM.Items.def(id);
      out.push(d.Icon + " " + d.Name);
    }
    return out.join(", ");
  }
  function give(r) {
    var parts = [];
    if (r.sec) parts.push("💰 " + E.pay(r.sec));
    if (r.gems) {
      G.addGems(r.gems);
      parts.push("💎 " + r.gems);
    }
    if (r.item) parts.push(giveItems(r.item));
    if (r.spin) {
      E.data().Spins += r.spin;
      parts.push("🎡 +" + r.spin);
    }
    if (r.shards) {
      E.shards(r.shards);
      parts.push("💠 " + r.shards);
    }
    if (r.xp) {
      E.xp(r.xp);
      parts.push("🎫 +" + r.xp + " Pass-XP");
    }
    return parts.join(" · ");
  }
  E.give = give;
  /** Kristallsplitter: nur für Kleidung */
  E.shards = function (n) {
    var d = E.data();
    d.Shards = Math.max(0, Math.min(1e7, d.Shards + Math.floor(n)));
    return d.Shards;
  };
  /** Pass-Punkte (kommen von fast allem, was Spaß macht) */
  E.xp = function (n) {
    var d = E.data();
    d.PassXp += Math.max(0, Math.floor(n));
    var up = false;
    while (d.PassXp >= passNeed(Math.min(d.PassLv, 30)) && d.PassLv < 9999) {
      d.PassXp -= passNeed(Math.min(d.PassLv, 30));
      d.PassLv++;
      up = true;
    }
    if (up && IM.UI && IM.UI.toast) {
      IM.UI.news("🎫 Minenpass Stufe " + d.PassLv + "! Belohnung unter 🎒 Extras", "gold");
      if (IM.Audio) IM.Audio.sfx("sparkle", 0.6);
    }
  };
  /** etwas zählen (für Erfolge) */
  E.count = function (k, n) {
    var d = E.data();
    if (d.S[k] === undefined) return;
    d.S[k] += n === undefined ? 1 : n;
  };
  function achVal(a) {
    return Math.floor(a.val ? a.val() : E.data().S[a.Id] || 0);
  }
  var achT = 0;
  var pinged = {};
  function achReady(a) {
    var got = E.data().Ach[a.Id] || 0;
    return got < 3 && achVal(a) >= a.T[got];
  }
  E.ready = function () {
    if (!G.data) return 0;
    var d = E.data();
    var n = 0;
    ACH.forEach(function (a) {
      if (achReady(a)) n++;
    });
    n += Math.max(0, d.PassLv - d.PassGot);
    if (wheelFree() || d.Spins > 0) n++;
    if (IM.Book) n += IM.Book.ready();
    return n;
  };
  function wheelFree() {
    return E.data().WheelDay !== today();
  }
  E.tick = function (dt) {
    if (IM.Book) IM.Book.tick(dt);
    achT -= dt;
    if (achT > 0 || !G.data) return;
    achT = 1.5;
    if (IM.Progress.inTutorial() || (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active())) return;
    ACH.forEach(function (a) {
      var got = E.data().Ach[a.Id] || 0;
      if (achReady(a) && !pinged[a.Id + got]) {
        pinged[a.Id + got] = 1;
        E.banner("🏅 Erfolg: " + a.Name, a.Text.replace("%", a.T[got]) + " – geschafft!");
      }
    });
    // neue Reittiere / Spuren melden
    [["m", MOUNTS], ["t", TRAILS]].forEach(function (l) {
      l[1].forEach(function (m) {
        if (!m.Id || !m.has(E.data()) || E.data().Seen[l[0] + m.Id]) return;
        E.data().Seen[l[0] + m.Id] = 1;
        E.banner(m.Icon + " " + (l[0] === "m" ? "Neues Reittier" : "Neue Laufspur") + "!", m.Name + " – anziehen unter 🎒 Extras");
        if (l[0] === "m" && !E.data().Mount) E.data().Mount = m.Id;
      });
    });
    var dot = doc.getElementById("dotExtras");
    if (dot) {
      var n = E.ready();
      dot.hidden = !n;
      if (n) dot.textContent = n > 9 ? "9+" : n;
    }
  };
  // kleine Fahne oben, nicht im Weg der Daumen
  var bq = [];
  var bOn = false;
  E.banner = function (t, s) {
    bq.push([t, s]);
    if (!bOn) nextBanner();
  };
  function nextBanner() {
    if (bq.length && (!IM.UI.calm() || IM.UI.panel || !doc.getElementById("banner").hidden)) {
      // nach dem Fenster, Film oder Minispiel
      bOn = true;
      setTimeout(nextBanner, 500);
      return;
    }
    var b = bq.shift();
    if (!b) {
      bOn = false;
      return;
    }
    bOn = true;
    var el = doc.createElement("div");
    el.className = "ach-pop";
    el.innerHTML = "<b></b><span></span>";
    el.firstChild.textContent = b[0];
    el.lastChild.textContent = b[1];
    doc.body.appendChild(el);
    if (IM.Audio) IM.Audio.sfx("sparkle", 0.6);
    root.setTimeout(function () {
      el.classList.add("out");
      root.setTimeout(function () {
        el.remove();
        nextBanner();
      }, 400);
    }, 3000);
  }

  // ------------------------------------------------------------------
  // Fenster
  // ------------------------------------------------------------------
  var TABS = [["wheel", "🎡 Glücksrad"], ["pass", "🎫 Minenpass"], ["ach", "🏅 Erfolge"], ["fish", "📖 Sammelbuch"], ["look", "👕 Stil"], ["play", "🗺️ Orte"]];
  var tab = "wheel";
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function btn(cls, text, act, arg, off) {
    return '<button class="btn ' + cls + '" data-action="' + act + '"' + (arg !== undefined && arg !== null ? ' data-arg="' + esc(arg) + '"' : "") + (off ? " disabled" : "") + ">" + text + "</button>";
  }
  function bar(v, m) {
    return '<div class="bar"><i style="width:' + Math.min(100, Math.round((v / m) * 100)) + '%"></i></div>';
  }
  var spin = null; // { from, to, i }
  var wheelDeg = 0;
  var last = "";
  function wheelHtml(d) {
    var n = WHEEL.length;
    var cols = WHEEL.map(function (w, i) {
      return w.c + " " + (i * 360) / n + "deg " + ((i + 1) * 360) / n + "deg";
    }).join(",");
    var html = '<div class="wh-row"><div class="wh-box"><div class="wh-pin"></div><div class="wh" id="wheelDisc" style="background:conic-gradient(' + cols + ");transform:rotate(" + wheelDeg + 'deg)">';
    WHEEL.forEach(function (w, i) {
      html += '<div class="wh-s' + (w.big ? " big" : "") + '" style="transform:rotate(' + ((i + 0.5) * 360) / n + 'deg)"><b>' + w.t + "</b><span>" + w.s + "</span></div>";
    });
    html += '</div><div class="wh-hub">⛏️</div></div><div class="wh-side">';
    var free = wheelFree();
    html += "<h3>" + (free ? "Heute gratis drehen!" : d.Spins > 0 ? "Du hast " + d.Spins + " Extra-Drehs" : "Morgen wieder gratis") + "</h3>";
    html += btn("btn-gold btn-big", spin ? "🎡 dreht …" : "🎡 Drehen" + (free ? " (gratis)" : d.Spins > 0 ? " (" + d.Spins + ")" : ""), "exSpin", null, !!spin || (!free && d.Spins <= 0));
    html += '<div class="wh-last">' + (last ? "Gewonnen: <b>" + esc(last) + "</b>" : "Jeden Tag ein Dreh geschenkt. Mehr Drehs gibt es im Minenpass.") + "</div></div></div>";
    return html;
  }
  function passHtml(d) {
    var need = passNeed(Math.min(d.PassLv, 30));
    var html = '<p class="note">Alles gratis! Punkte bekommst du für <b>Aufgaben, Angeln, Achterbahn, Parkour, Kämpfe, Meteoriten</b> und vieles mehr.</p>';
    html += '<div class="ps-head"><b>Stufe ' + d.PassLv + "</b>" + bar(d.PassXp, need) + "<span>" + d.PassXp + " / " + need + "</span></div>";
    if (d.PassLv > d.PassGot) html += '<div class="grid-actions">' + btn("btn-green btn-big", "🎁 " + (d.PassLv - d.PassGot) + "x abholen", "exPass") + "</div>";
    html += '<div class="ps-grid">';
    PASS.forEach(function (p, i) {
      var lv = i + 1;
      var st = d.PassGot >= lv ? "got" : d.PassLv >= lv ? "rdy" : "";
      html += '<div class="ps-it ' + st + (p.big ? " big" : "") + '"><u>' + lv + "</u><span>" + p.t + "</span>" + (st === "got" ? "<i>✅</i>" : st === "rdy" ? "<i>🎁</i>" : "") + "</div>";
    });
    html += "</div>";
    if (d.PassLv >= 30) html += '<p class="note">🏆 Pass geschafft! Ab jetzt bringt jede Stufe 10 Minuten Geld.</p>';
    return html;
  }
  function achHtml(d) {
    var list = ACH.slice().sort(function (a, b) {
      return (achReady(b) ? 1 : 0) - (achReady(a) ? 1 : 0);
    });
    var done = 0;
    ACH.forEach(function (a) {
      done += d.Ach[a.Id] || 0;
    });
    var html = '<p class="note">Geschafft: <b>' + done + " / " + ACH.length * 3 + "</b> Medaillen</p><div class=\"ach-grid\">";
    list.forEach(function (a) {
      var got = d.Ach[a.Id] || 0;
      var v = achVal(a);
      var goal = a.T[Math.min(2, got)];
      var ok = achReady(a);
      html += '<div class="ach' + (ok ? " rdy" : got >= 3 ? " got" : "") + '"><div class="ach-i">' + a.Icon + '</div><div class="ach-t"><b>' + a.Name + " " + ["", "🥉", "🥈", "🥇"][got] + "</b><small>" + a.Text.replace("%", goal) + "</small>" + (got >= 3 ? "" : bar(Math.min(v, goal), goal) + "<small>" + Math.min(v, goal) + " / " + goal + "</small>") + "</div>" + (ok ? btn("btn-green btn-small", "Abholen", "exAch", a.Id) : "") + "</div>";
    });
    return html + "</div>";
  }
  function when(f) {
    return { "": "immer", N: "nur nachts 🌙", T: "nur am Tag ☀️", rain: "nur bei Regen 🌧️", storm: "nur bei Gewitter ⛈️", snow: "nur bei Schnee ❄️", fog: "nur bei Nebel 🌫️", petals: "nur bei Blütenregen 🌸" }[f.When];
  }
  E.when = when;
  function fishHtml(d) {
    var html = '<p class="note">Entdeckt: <b>' + E.fishKinds() + " / " + FISH.length + "</b> · Manche Fische gibt es nur nachts oder bei bestimmtem Wetter.</p><div class=\"fs-grid\">";
    FISH.forEach(function (f) {
      var n = d.Fish[f.Id];
      var r = FR[f.R];
      html += '<div class="fs' + (n ? "" : " no") + '" style="--rc:' + r.Color + '"><div class="fs-i">' + (n || (IM.World && IM.World.ok) ? IM.UI.bild("fi:" + f.Id, n ? f.Icon : "❔") : "❔") + "</div><b>" + (n ? f.Name : "???") + "</b><small>" + (n ? n + "x · größter " + d.Best[f.Id] + " cm" : when(f)) + "</small><em>" + r.Name + "</em></div>";
    });
    return html + "</div>";
  }
  function bookHtml(d) {
    return IM.Book.html(fishHtml(d));
  }
  function lookHtml(d) {
    var html = '<div class="lk-ward"><div class="lk-i">👕</div><div><b>Kleiderschrank</b><small>Hüte, Flügel, Brillen, Frisuren … bezahlt mit 💠 Kristallsplittern (du hast ' + d.Shards + ")</small></div>" + btn("btn-gold", "Öffnen", "wardOpen", "") + "</div>";
    if (IM.Haus && IM.World && IM.World.ok) html += '<div class="lk-ward hs"><div class="lk-i">🏠</div><div><b>Meine Basis</b><small>Dach, Tor und Hof schmücken. Jedes Stück bringt <b>+1 % Geld</b> (jetzt +' + IM.Haus.cosy() + " %) · ❤️ " + IM.Haus.hearts() + " von Besuchern</small></div>" + btn("btn-gold", "Einrichten", "hsOpen", "") + "</div>";
    html += '<h3>🐷 Reittiere</h3><p class="note">Auf- und absteigen: ' + (IM.UI.touch ? "Knopf mit dem Tier neben dem Sprung-Knopf" : "Taste <b>Y</b>") + '.</p><div class="lk-grid">';
    MOUNTS.forEach(function (m) {
      var ok = m.has(d);
      var on = d.Mount === m.Id;
      html += '<div class="lk' + (on ? " on" : ok ? "" : " no") + '"><div class="lk-i">' + IM.UI.bild("mnt:" + m.Id, m.Icon) + "</div><b>" + m.Name + "</b><small>" + (ok ? "Tempo +" + Math.round((m.Speed - 1) * 100) + " %" : "🔒 " + m.Need) + "</small>" + (ok ? btn(on ? "btn-gold btn-small" : "btn-green btn-small", on ? "✅ Dabei" : "Nehmen", "exMount", m.Id) : "") + "</div>";
    });
    html += '</div><h3>✨ Laufspuren</h3><div class="lk-grid">';
    TRAILS.forEach(function (m) {
      var ok = m.has(d);
      var on = d.Trail === m.Id;
      html += '<div class="lk' + (on ? " on" : ok ? "" : " no") + '"><div class="lk-i">' + m.Icon + "</div><b>" + m.Name + "</b><small>" + (ok ? "&nbsp;" : "🔒 " + m.Need) + "</small>" + (ok ? btn(on ? "btn-gold btn-small" : "btn-green btn-small", on ? "✅ An" : "Anziehen", "exTrail", m.Id) : "") + "</div>";
    });
    return html + "</div>";
  }
  function playHtml(d) {
    var P = (IM.Play && IM.Play.places()) || [];
    var html = '<p class="note">Tippe auf einen Ort, dann zeigt dir der gelbe Pfeil den Weg.</p><div class="lk-grid">';
    P.forEach(function (p) {
      if (p.hide && p.hide()) return;
      html += '<div class="lk ort"><img alt="" loading="lazy" src="img/orte/' + p.id + '.webp"><b>' + p.icon + " " + esc(p.name) + "</b><small>" + esc(p.text) + "</small>" + btn("btn-blue btn-small", "👉 Zeig mir", "exGo", p.id) + "</div>";
    });
    if (IM.More) {
      var n = IM.More.mapsLeft();
      html += '<div class="lk ort"><img alt="" loading="lazy" src="img/orte/karte.webp"><b>🗺️ Schatzkarte</b><small>Such mit „heiß und kalt“ und grab den Schatz aus. Heute noch ' + n + "</small>" + (IM.More.hunting() ? btn("btn-red btn-small", "✖ Abbrechen", "huntStop", "") : btn("btn-gold btn-small", "🔍 Suchen", "huntStart", "")) + "</div>";
      html += '<div class="lk ort"><img alt="" loading="lazy" src="img/orte/foto.webp"><b>📷 Fotomodus</b><small>Pose aussuchen und ein Bild von dir machen</small>' + btn("btn-pink btn-small", "📸 Los", "photoStart", "") + "</div>";
    }
    html += "</div>";
    if (d.ObbyBest) html += '<p class="note">🧗 Deine beste Parkour-Zeit: <b>' + d.ObbyBest.toFixed(1) + " s</b></p>";
    if (d.RideBest) html += '<p class="note">🎢 Meiste Münzen auf der Achterbahn: <b>' + d.RideBest + "</b></p>";
    return html;
  }
  function panel() {
    var d = E.data();
    var n = { wheel: wheelFree() || d.Spins > 0, pass: d.PassLv > d.PassGot, ach: ACH.some(achReady), fish: IM.Book && IM.Book.ready() > 0 };
    var html = '<div class="tabs">';
    TABS.forEach(function (t) {
      html += '<button class="tab' + (tab === t[0] ? " on" : "") + '" data-action="exTab" data-arg="' + t[0] + '">' + t[1] + (n[t[0]] ? ' <span class="tdot">!</span>' : "") + "</button>";
    });
    html += "</div>";
    return html + { wheel: wheelHtml, pass: passHtml, ach: achHtml, fish: IM.Book ? bookHtml : fishHtml, look: lookHtml, play: playHtml }[tab](d);
  }

  function doSpin(fixed) {
    var d = E.data();
    if (spin) return;
    if (fixed === undefined) {
      if (wheelFree()) d.WheelDay = today();
      else if (d.Spins > 0) d.Spins--;
      else return;
    }
    var i = fixed;
    if (i === undefined) {
      var sum = 0;
      WHEEL.forEach(function (w) {
        sum += w.W;
      });
      var x = Math.random() * sum;
      for (i = 0; i < WHEEL.length - 1; i++) {
        x -= WHEEL[i].W;
        if (x < 0) break;
      }
    }
    var n = WHEEL.length;
    var goal = 360 - ((i + 0.5) * 360) / n + (Math.random() - 0.5) * (300 / n);
    var to = wheelDeg - (wheelDeg % 360) + 360 * 6 + goal;
    spin = { i: i, from: wheelDeg, to: to, t0: Date.now(), dur: 4600, seg: 0 };
    G.save();
    E.count("wheel");
    IM.UI.refreshPanel(true);
    root.requestAnimationFrame(spinStep);
  }
  E.spin = doSpin;
  function spinStep() {
    if (!spin) return;
    var k = Math.min(1, (Date.now() - spin.t0) / spin.dur);
    var e = 1 - Math.pow(1 - k, 3.6);
    wheelDeg = spin.from + (spin.to - spin.from) * e;
    var el = doc.getElementById("wheelDisc");
    if (el) el.style.transform = "rotate(" + wheelDeg.toFixed(2) + "deg)";
    var seg = Math.floor(wheelDeg / (360 / WHEEL.length));
    if (seg !== spin.seg) {
      spin.seg = seg;
      if (el && IM.Audio) IM.Audio.sfx("tick", 0.35);
    }
    if (k < 1) {
      root.requestAnimationFrame(spinStep);
      return;
    }
    var w = WHEEL[spin.i];
    spin = null;
    wheelDeg = wheelDeg % 360;
    last = give(w);
    G.save();
    if (IM.Audio) IM.Audio.sfx(w.big ? "fanfare" : "coins", 0.8);
    IM.UI.confetti(w.big ? 160 : 40);
    if (w.big) {
      if (!IM.UI.scene || !IM.UI.scene("jackpot", true, [last], null)) IM.UI.banner("👑 JACKPOT!", last);
    }
    else IM.UI.toast("🎡 " + w.s + ": " + last, "gold");
    IM.UI.refreshPanel(true);
  }

  // ------------------------------------------------------------------
  // Anschluss an die Oberfläche
  // ------------------------------------------------------------------
  E.init = function () {
    var U = IM.UI;
    U.registerPanel("extras", "🎒 Extras", panel);
    var A = U.ACTIONS;
    if (IM.Book) IM.Book.init();
    A.exTab = function (t) {
      tab = t;
      var b = doc.getElementById("panelBody");
      if (b) b.scrollTop = 0;
      U.refreshPanel(true);
    };
    A.exSpin = function () {
      doSpin();
    };
    A.exPass = function () {
      var d = E.data();
      var got = [];
      while (d.PassGot < d.PassLv) {
        var p = PASS[d.PassGot] || { sec: 600 };
        d.PassGot++;
        var g = give(p);
        got.push(g || p.t);
        if (got.length > 60) break;
      }
      if (got.length) {
        U.confetti(80);
        if (IM.Audio) IM.Audio.sfx("fanfare", 0.7);
        U.toast("🎫 " + got.slice(-3).join(" · "), "gold");
      }
      G.save();
      U.refreshPanel(true);
    };
    A.exAch = function (id) {
      var a = ACH.filter(function (x) {
        return x.Id === id;
      })[0];
      if (!a || !achReady(a)) return;
      var d = E.data();
      var t = TIER[d.Ach[id] || 0];
      d.Ach[id] = (d.Ach[id] || 0) + 1;
      U.toast(t.Icon + " " + a.Name + ": " + give({ sec: t.Sec, gems: t.Gems, xp: t.Xp }), "gold");
      U.confetti(50);
      if (IM.Audio) IM.Audio.sfx("coins", 0.8);
      G.save();
      U.refreshPanel(true);
    };
    A.exMount = function (id) {
      var d = E.data();
      var m = MOUNTS.filter(function (x) {
        return x.Id === id;
      })[0];
      if (!m || !m.has(d)) return;
      d.Mount = d.Mount === id ? "" : id;
      G.save();
      U.refreshPanel(true);
      if (IM.Play) IM.Play.syncMount();
    };
    A.exTrail = function (id) {
      var d = E.data();
      var m = TRAILS.filter(function (x) {
        return x.Id === (id || "");
      })[0];
      if (!m || !m.has(d)) return;
      d.Trail = m.Id;
      G.save();
      U.refreshPanel(true);
    };
    A.exGo = function (id) {
      if (IM.Play) IM.Play.guideTo(id);
      U.closePanel();
    };
    A.extrasOpen = function (t) {
      if (t) tab = t;
      U.openPanel("extras");
    };
    // Pass-Punkte für Dinge, die es schon gab
    G.on(function (kind, a) {
      if (kind !== "effect" || !G.data) return;
      if (a === "QuestClaim") E.xp(12);
      else if (a === "ChestOpen") E.xp(8);
      else if (a === "LevelUp") E.xp(15);
    });
  };
  E.open = function (t) {
    tab = t;
    IM.UI.openPanel("extras");
  };

  E.admin = {
    run: function (what, n) {
      var d = E.data();
      if (what === "spin") d.Spins += 5;
      else if (what === "jackpot") {
        E.open("wheel");
        doSpin(WHEEL.length - 1);
      } else if (what === "pass") {
        var goal = d.PassLv + 5;
        var guard = 0;
        while (d.PassLv < goal && guard++ < 50) E.xp(passNeed(30));
      } else if (what === "fish")
        FISH.forEach(function (f) {
          d.Fish[f.Id] = (d.Fish[f.Id] || 0) + 1;
          d.Best[f.Id] = Math.max(d.Best[f.Id] || 0, Math.round((f.Cm[0] + f.Cm[1]) / 2));
        });
      else if (what === "all") {
        STATS.forEach(function (k) {
          d.S[k] = Math.max(d.S[k], 500);
        });
        d.PassLv = Math.max(d.PassLv, 30);
        d.PassGot = Math.max(d.PassGot, 30);
        if (G.data.PlayerLevel < 4) return [false, "Reittiere brauchen Level 4"];
      } else if (what === "buch" || what === "buchleer") IM.Book.admin(what === "buch" ? "voll" : "leer");
      else if (/^tausch/.test(what)) return IM.Tausch.admin(what);
      else if (/^fuse/.test(what)) return IM.Fusion.admin(what);
      else if (/^winter/.test(what)) return IM.Winter.admin(what);
      else if (/^silvester/.test(what)) return IM.Silvester.admin(what);
      else if (/^rennen/.test(what)) return IM.Race.admin(what);
      else if (/^farben/.test(what)) return IM.Party.admin(what);
      else if (/^ente/.test(what)) return IM.Enten.admin(what);
      else if (what === "reset") G.data.Extra = clean({});
      else return [false, "Unbekannt"];
      void n;
      G.save();
      return [true, { spin: "🎡 +5 Drehs", jackpot: "👑 Jackpot!", pass: "🎫 +5 Stufen", fish: "🐟 Fische voll", buch: "📖 Sammelbuch voll", buchleer: "📖 Sammelbuch leer", all: "🔓 Alles freigeschaltet", reset: "♻️ Extras zurückgesetzt" }[what]];
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
