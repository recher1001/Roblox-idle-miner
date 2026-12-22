/*
  combat.js - Kampfsystem (Logik, ohne Grafik)
  ============================================
  * Kräfte mit je 4 Fähigkeiten (Tasten Z X C V) und Abklingzeiten
  * Schlag-Kombo (4 Treffer, letzter schleudert weg), Ausweichen (Dash),
    Blocken mit Schild-Ausdauer, Betäubung, Rückstoß, Verlangsamen, Einfrieren
  * Bots (Manager) mit Schwierigkeit: reagieren, blocken, ausweichen, Kombos
  * Speicherdaten: Pokale, Siege, Meisterschaft je Kraft, Liga-Fortschritt
  Die Simulation (Cb.Sim) ist reine Mathematik und läuft auch in Node-Tests.
  fight3d.js zeigt sie in 3D an und schickt Eingaben hinein.
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var Cb = {};
  IM.Combat = Cb;

  // ------------------------------------------------------------------
  // Kräfte und Fähigkeiten
  // ------------------------------------------------------------------
  // Kind: proj | aoe | cone | zone | strike | lunge | teleport | beam | shield | mines | blast | storm
  var POWERS = [
    {
      Id: "pick",
      Name: "Spitzhacke",
      Icon: "⛏️",
      Color: 0xffc21a,
      Price: 0,
      Desc: "Der treue Start-Stil: harte Schläge und Erzbrocken.",
      Skills: [
        { Key: "Z", Name: "Wirbelhieb", Icon: "🌀", Kind: "aoe", Cd: 5, Windup: 0.12, Dur: 0.55, Radius: 5.5, Dmg: 5, Hits: 3, Interval: 0.13, Stun: 0.35, Knock: 5, Vfx: "spin" },
        { Key: "X", Name: "Erzbrocken", Icon: "🪨", Kind: "proj", Cd: 6, Windup: 0.18, Dur: 0.4, Speed: 48, R: 1.2, Dmg: 14, Stun: 0.5, Knock: 11, Range: 40, Vfx: "ore" },
        { Key: "C", Name: "Bodenstampfer", Icon: "💥", Kind: "aoe", Cd: 10, Windup: 0.38, Dur: 0.7, Offset: 3.5, Radius: 6.5, Dmg: 18, Up: 26, Stun: 0.9, Knock: 6, Vfx: "quake" },
        { Key: "V", Name: "Goldrausch", Icon: "💰", Kind: "lunge", Cd: 18, Windup: 0.15, Dur: 1.15, Dist: 18, Speed: 48, Dmg: 6, Hits: 5, Interval: 0.08, Final: { Dmg: 10, Knock: 26, Up: 14, Stun: 0.8 }, Stun: 0.3, Vfx: "gold" },
      ],
    },
    {
      Id: "fire",
      Name: "Feuer",
      Icon: "🔥",
      Color: 0xff5a1a,
      Price: 15,
      Desc: "Feuerbälle, Flammen und ein gewaltiges Inferno.",
      Skills: [
        { Key: "Z", Name: "Feuerball", Icon: "☄️", Kind: "proj", Cd: 4.5, Windup: 0.16, Dur: 0.4, Speed: 52, R: 1.1, Dmg: 13, Explode: 3.6, Stun: 0.45, Knock: 9, Range: 40, Vfx: "fire" },
        { Key: "X", Name: "Flammenwelle", Icon: "🌊", Kind: "cone", Cd: 7, Windup: 0.14, Dur: 0.6, Range: 9.5, Arc: 0.55, Dmg: 6, Hits: 3, Interval: 0.15, Stun: 0.3, Knock: 4, Vfx: "flame" },
        { Key: "C", Name: "Feuersäule", Icon: "🌋", Kind: "strike", Cd: 11, Windup: 0.2, Dur: 0.45, Range: 26, Delay: 0.75, Radius: 4.2, Dmg: 22, Up: 30, Stun: 0.8, Knock: 4, Vfx: "pillar" },
        { Key: "V", Name: "Inferno", Icon: "🔥", Kind: "aoe", Cd: 20, Windup: 0.6, Dur: 1.0, Radius: 11, Dmg: 34, Up: 18, Stun: 1.0, Knock: 30, Vfx: "nova" },
      ],
    },
    {
      Id: "ice",
      Name: "Eis",
      Icon: "❄️",
      Color: 0x7fe0ff,
      Price: 40,
      Desc: "Verlangsamt und friert Gegner ein.",
      Skills: [
        { Key: "Z", Name: "Eissplitter", Icon: "🧊", Kind: "proj", Cd: 4, Windup: 0.14, Dur: 0.35, Speed: 58, R: 0.9, Dmg: 7, Count: 3, Spread: 0.2, Slow: 0.45, SlowT: 1.6, Stun: 0.2, Knock: 3, Range: 40, Vfx: "ice" },
        { Key: "X", Name: "Frostboden", Icon: "🌨️", Kind: "zone", Cd: 9, Windup: 0.2, Dur: 0.4, Offset: 5, Radius: 7, Life: 4, Tick: 0.5, Dmg: 3, Slow: 0.55, SlowT: 0.8, Vfx: "frost" },
        { Key: "C", Name: "Eisgefängnis", Icon: "🥶", Kind: "proj", Cd: 12, Windup: 0.2, Dur: 0.4, Speed: 42, R: 1.3, Dmg: 11, Freeze: 1.5, Range: 40, Vfx: "icebig" },
        { Key: "V", Name: "Schneesturm", Icon: "🌪️", Kind: "zone", Cd: 20, Windup: 0.35, Dur: 0.7, Radius: 11.5, Life: 3.2, Tick: 0.3, Dmg: 5, Slow: 0.5, SlowT: 0.6, Stun: 0.15, Vfx: "blizzard" },
      ],
    },
    {
      Id: "bolt",
      Name: "Blitz",
      Icon: "⚡",
      Color: 0xffe94a,
      Price: 80,
      Desc: "Blitzschnell: Sprints, Ketten und Gewitter.",
      Skills: [
        { Key: "Z", Name: "Blitzschlag", Icon: "⚡", Kind: "strike", Cd: 5, Windup: 0.12, Dur: 0.35, Range: 28, Delay: 0.38, Radius: 3.2, Dmg: 15, Stun: 0.6, Knock: 3, Vfx: "bolt" },
        { Key: "X", Name: "Funkensprint", Icon: "💨", Kind: "lunge", Cd: 6, Windup: 0.05, Dur: 0.32, Dist: 20, Speed: 95, Dmg: 12, Hits: 1, Stun: 0.5, Knock: 8, Iframes: true, Vfx: "spark" },
        { Key: "C", Name: "Kettenblitz", Icon: "🔗", Kind: "proj", Cd: 9, Windup: 0.15, Dur: 0.35, Speed: 85, R: 1.0, Dmg: 13, Stun: 1.0, Knock: 4, Range: 45, Vfx: "chain" },
        { Key: "V", Name: "Gewitter", Icon: "🌩️", Kind: "storm", Cd: 20, Windup: 0.3, Dur: 0.6, Range: 30, Count: 6, Every: 0.28, Delay: 0.3, Radius: 3.4, Dmg: 9, Stun: 0.45, Knock: 2, Vfx: "bolt" },
      ],
    },
    {
      Id: "dyn",
      Name: "Dynamit",
      Icon: "💣",
      Color: 0xff3a3a,
      Price: 140,
      Desc: "Explosionen, Minen und die Mega-Sprengung.",
      Skills: [
        { Key: "Z", Name: "Dynamitstange", Icon: "🧨", Kind: "proj", Cd: 5, Windup: 0.2, Dur: 0.4, Lob: true, Range: 24, MinRange: 8, R: 0.8, Dmg: 17, Explode: 4.6, Up: 14, Stun: 0.6, Knock: 14, Vfx: "tnt" },
        { Key: "X", Name: "Minenfeld", Icon: "💣", Kind: "mines", Cd: 10, Windup: 0.2, Dur: 0.4, Count: 3, Offset: 6, Radius: 2.6, Life: 12, Dmg: 13, Up: 20, Stun: 0.7, Knock: 8, Vfx: "mine" },
        { Key: "C", Name: "Rückstoß", Icon: "💥", Kind: "blast", Cd: 8, Windup: 0.1, Dur: 0.45, Radius: 6.5, Dmg: 13, Knock: 32, Up: 10, Stun: 0.6, Vfx: "boom" },
        { Key: "V", Name: "Mega-Sprengung", Icon: "☢️", Kind: "strike", Cd: 22, Windup: 0.3, Dur: 0.6, Range: 30, Delay: 1.25, Radius: 9, Dmg: 42, Up: 26, Stun: 1.2, Knock: 34, Vfx: "mega" },
      ],
    },
    {
      Id: "crystal",
      Name: "Kristall",
      Icon: "💎",
      Color: 0xd86bff,
      Price: 220,
      Desc: "Speere, Schutzschild und ein Prisma-Strahl.",
      Skills: [
        { Key: "Z", Name: "Kristallspeer", Icon: "🔱", Kind: "proj", Cd: 4.5, Windup: 0.16, Dur: 0.38, Speed: 72, R: 1.0, Dmg: 16, Pierce: true, Stun: 0.45, Knock: 8, Range: 45, Vfx: "crystal" },
        { Key: "X", Name: "Kristallschild", Icon: "🛡️", Kind: "shield", Cd: 12, Windup: 0.1, Dur: 0.35, Shield: 40, Life: 5, Vfx: "shield" },
        { Key: "C", Name: "Splitterregen", Icon: "🌠", Kind: "storm", Cd: 10, Windup: 0.25, Dur: 0.5, Range: 26, Count: 5, Every: 0.12, Delay: 0.45, Radius: 2.8, Scatter: 3.5, Dmg: 8, Stun: 0.35, Knock: 3, Vfx: "shard" },
        { Key: "V", Name: "Prisma-Strahl", Icon: "🌈", Kind: "beam", Cd: 22, Windup: 0.35, Dur: 1.75, Len: 30, Width: 2.4, Hits: 11, Interval: 0.12, Dmg: 4.5, Stun: 0.25, Knock: 2, Vfx: "beam" },
      ],
    },
    {
      Id: "shadow",
      Name: "Schatten",
      Icon: "🌑",
      Color: 0x8a4aff,
      Price: 320,
      Desc: "Teleportieren, heranziehen, Albtraum-Kombo.",
      Skills: [
        { Key: "Z", Name: "Schattenklinge", Icon: "🗡️", Kind: "lunge", Cd: 4, Windup: 0.08, Dur: 0.35, Dist: 13, Speed: 70, Dmg: 13, Hits: 1, Stun: 0.55, Knock: 6, Vfx: "shadow" },
        { Key: "X", Name: "Schattenschritt", Icon: "👣", Kind: "teleport", Cd: 8, Windup: 0.1, Dur: 0.45, Range: 24, Dmg: 12, Stun: 0.75, Knock: 7, Vfx: "shadow" },
        { Key: "C", Name: "Dunkle Kugel", Icon: "🔮", Kind: "proj", Cd: 9, Windup: 0.18, Dur: 0.4, Speed: 40, R: 1.4, Dmg: 10, Pull: 24, Stun: 0.85, Range: 40, Vfx: "orb" },
        { Key: "V", Name: "Albtraum", Icon: "👁️", Kind: "teleport", Cd: 22, Windup: 0.12, Dur: 1.15, Range: 26, Dmg: 5, Hits: 8, Interval: 0.09, Final: { Dmg: 12, Knock: 30, Up: 20, Stun: 1.0 }, Stun: 0.35, Vfx: "nightmare" },
      ],
    },
  ];
  var BY_ID = {};
  POWERS.forEach(function (p) {
    BY_ID[p.Id] = p;
  });
  Cb.POWERS = POWERS;
  Cb.power = function (id) {
    return BY_ID[id] || BY_ID.pick;
  };
  Cb.KEYS = ["Z", "X", "C", "V"];
  // Meisterschafts-Stufe, ab der eine Fähigkeit frei ist
  Cb.SKILL_UNLOCK = { Z: 1, X: 1, C: 4, V: 8 };

  // Grund-Kombo (für alle Kräfte gleich, sieht je nach Kraft anders aus)
  var M1 = [
    { Dmg: 4.5, Range: 4.4, Windup: 0.09, Dur: 0.3, Stun: 0.4, Knock: 2.5 },
    { Dmg: 4.5, Range: 4.4, Windup: 0.09, Dur: 0.3, Stun: 0.4, Knock: 2.5 },
    { Dmg: 5.5, Range: 4.6, Windup: 0.1, Dur: 0.32, Stun: 0.45, Knock: 3 },
    { Dmg: 9, Range: 5.0, Windup: 0.14, Dur: 0.5, Stun: 0.65, Knock: 24, Up: 14 },
  ];
  Cb.M1 = M1;
  var COMBO_WINDOW = 0.75;
  var M1_REST = 0.5;
  var DASH = { Cd: 1.8, Dur: 0.2, Speed: 58, Iframes: 0.2 };
  var GUARD_MAX = 50;
  var WALK = 16;
  var GRAV = 85;
  var JUMP = 30;
  Cb.DASH = DASH;

  // ------------------------------------------------------------------
  // Speicherdaten, Stufen, Belohnungen
  // ------------------------------------------------------------------
  var MAX_MASTERY = 50;
  var MAX_CLEVEL = 50;
  Cb.xpForLevel = function (lv) {
    return 40 + 15 * (lv - 1);
  };
  function levelFromXp(xp, max) {
    var lv = 1;
    var guard = 0;
    while (lv < max && xp >= Cb.xpForLevel(lv) && guard++ < 500) {
      xp -= Cb.xpForLevel(lv);
      lv++;
    }
    var need = Cb.xpForLevel(lv);
    return { level: lv, xp: lv >= max ? 0 : xp, need: need, frac: lv >= max ? 1 : Math.max(0, Math.min(1, xp / need)) };
  }
  Cb.levelFromXp = levelFromXp;

  function int(v, def, min, max) {
    v = typeof v === "number" && isFinite(v) ? Math.floor(v) : def;
    if (v < min) v = min;
    if (max !== undefined && v > max) v = max;
    return v;
  }
  Cb.sanitize = function (raw, d) {
    var c = raw && typeof raw.Combat === "object" && raw.Combat ? raw.Combat : {};
    var out = {
      Trophies: int(c.Trophies, 0, 0, 1e7),
      Best: int(c.Best, 0, 0, 1e7),
      Wins: int(c.Wins, 0, 0, 1e9),
      Losses: int(c.Losses, 0, 0, 1e9),
      PvpStreak: int(c.PvpStreak, 0, 0, 1e6),
      PvpWins: int(c.PvpWins, 0, 0, 1e9),
      PvpLosses: int(c.PvpLosses, 0, 0, 1e9),
      Rating: int(c.Rating, 1000, 100, 4000),
      BestRating: int(c.BestRating, 1000, 100, 4000),
      Parries: int(c.Parries, 0, 0, 1e9),
      Stage: int(c.Stage, 0, 0, 100),
      Streak: int(c.Streak, 0, 0, 1e6),
      BestStreak: int(c.BestStreak, 0, 0, 1e6),
      Kos: int(c.Kos, 0, 0, 1e9),
      Xp: int(c.Xp, 0, 0, 1e9),
      Power: typeof c.Power === "string" && BY_ID[c.Power] ? c.Power : "pick",
      Owned: { pick: true },
      Mastery: {},
      Tutorial: c.Tutorial === true,
    };
    if (c.Owned && typeof c.Owned === "object") {
      POWERS.forEach(function (p) {
        if (c.Owned[p.Id] === true) out.Owned[p.Id] = true;
      });
    }
    if (!out.Owned[out.Power]) out.Power = "pick";
    POWERS.forEach(function (p) {
      out.Mastery[p.Id] = int(c.Mastery && typeof c.Mastery === "object" ? c.Mastery[p.Id] : 0, 0, 0, 1e9);
    });
    if (out.Trophies > out.Best) out.Best = out.Trophies;
    if (out.Rating > out.BestRating) out.BestRating = out.Rating;
    d.Combat = out;
  };

  function G() {
    return IM.Game;
  }
  Cb.data = function () {
    var g = G();
    if (!g || !g.data) return null;
    if (!g.data.Combat) Cb.sanitize({}, g.data);
    return g.data.Combat;
  };
  Cb.mastery = function (id, data) {
    var c = data || Cb.data();
    return levelFromXp(c ? c.Mastery[id] || 0 : 0, MAX_MASTERY);
  };
  Cb.clevel = function (data) {
    var c = data || Cb.data();
    return levelFromXp(c ? c.Xp : 0, MAX_CLEVEL);
  };
  Cb.skillUnlocked = function (powerId, key, data) {
    return Cb.mastery(powerId, data).level >= Cb.SKILL_UNLOCK[key];
  };
  // Werte des eigenen Kämpfers
  Cb.playerStats = function (data) {
    var c = data || Cb.data();
    var cl = Cb.clevel(c).level;
    var pid = c ? c.Power : "pick";
    var ml = Cb.mastery(pid, c).level;
    return {
      power: pid,
      hp: 100 + 4 * (cl - 1),
      mult: 1 + 0.015 * (ml - 1),
      mastery: ml,
      clevel: cl,
      unlocked: Cb.KEYS.filter(function (k) {
        return ml >= Cb.SKILL_UNLOCK[k];
      }),
    };
  };

  Cb.buyPower = function (id) {
    var c = Cb.data();
    var p = BY_ID[id];
    if (!c || !p) return [false, "Unbekannte Kraft"];
    if (c.Owned[id]) return [false, "Schon freigeschaltet"];
    if (c.Trophies < p.Price) return [false, "Du brauchst " + p.Price + " 🏆 (du hast " + c.Trophies + ")"];
    c.Trophies -= p.Price;
    c.Owned[id] = true;
    c.Power = id;
    G().emit("effect", "PowerUnlock", { Id: id, Name: p.Name, Icon: p.Icon });
    G().save();
    return [true, null];
  };
  Cb.equip = function (id) {
    var c = Cb.data();
    if (!c || !c.Owned[id]) return [false, "Noch nicht freigeschaltet"];
    c.Power = id;
    G().save();
    return [true, null];
  };

  // PvP-Rang aus dem Rating (wie im Schach: Elo)
  var TIERS = [
    { Min: 0, Name: "Holz", Icon: "🪵", Color: "#c08a5a" },
    { Min: 900, Name: "Bronze", Icon: "🥉", Color: "#e0935a" },
    { Min: 1050, Name: "Silber", Icon: "🥈", Color: "#d6e2f2" },
    { Min: 1200, Name: "Gold", Icon: "🥇", Color: "#ffd23a" },
    { Min: 1350, Name: "Platin", Icon: "💠", Color: "#6af0e0" },
    { Min: 1500, Name: "Diamant", Icon: "💎", Color: "#6ac8ff" },
    { Min: 1700, Name: "Meister", Icon: "👑", Color: "#d88aff" },
    { Min: 1900, Name: "Legende", Icon: "🔱", Color: "#ff5a7a" },
  ];
  Cb.TIERS = TIERS;
  Cb.tier = function (rating) {
    var i = 0;
    for (var k = 0; k < TIERS.length; k++) if (rating >= TIERS[k].Min) i = k;
    var t = TIERS[i];
    var next = TIERS[i + 1] || null;
    return { index: i, Name: t.Name, Icon: t.Icon, Color: t.Color, Min: t.Min, next: next, frac: next ? Math.max(0, Math.min(1, (rating - t.Min) / (next.Min - t.Min))) : 1 };
  };
  /** Änderung des Ratings nach einem Duell */
  Cb.eloDelta = function (mine, other, won) {
    var e = 1 / (1 + Math.pow(10, (other - mine) / 400));
    var d = Math.round(32 * ((won ? 1 : 0) - e));
    if (won) return Math.max(1, d);
    return Math.min(-1, d);
  };

  // Manager-Liga (Bots)
  var LADDER = [
    { Name: "Kumpel Kalle", Rarity: "Common", Power: "pick", Hp: 70, Dmg: 0.55, React: 0.75, Aggro: 0.45, Block: 0.05, Dodge: 0.05, SkillP: 0.15, Skills: 2 },
    { Name: "Schaufel-Susi", Rarity: "Common", Power: "pick", Hp: 95, Dmg: 0.65, React: 0.6, Aggro: 0.55, Block: 0.1, Dodge: 0.1, SkillP: 0.25, Skills: 3 },
    { Name: "Bohrer-Bernd", Rarity: "Rare", Power: "fire", Hp: 120, Dmg: 0.75, React: 0.5, Aggro: 0.6, Block: 0.15, Dodge: 0.15, SkillP: 0.3, Skills: 3 },
    { Name: "Lore-Lena", Rarity: "Rare", Power: "ice", Hp: 145, Dmg: 0.82, React: 0.45, Aggro: 0.65, Block: 0.2, Dodge: 0.2, SkillP: 0.35, Skills: 4 },
    { Name: "Funken-Fritz", Rarity: "Epic", Power: "bolt", Hp: 175, Dmg: 0.9, React: 0.38, Aggro: 0.7, Block: 0.25, Dodge: 0.25, SkillP: 0.4, Skills: 4, Gems: 2 },
    { Name: "Dynamit-Dora", Rarity: "Epic", Power: "dyn", Hp: 205, Dmg: 0.98, React: 0.34, Aggro: 0.72, Block: 0.28, Dodge: 0.3, SkillP: 0.45, Skills: 4 },
    { Name: "Gold-Gustav", Rarity: "Legendary", Power: "crystal", Hp: 240, Dmg: 1.05, React: 0.3, Aggro: 0.75, Block: 0.32, Dodge: 0.32, SkillP: 0.5, Skills: 4, Gems: 3 },
    { Name: "Diamant-Dana", Rarity: "Legendary", Power: "shadow", Hp: 280, Dmg: 1.12, React: 0.26, Aggro: 0.8, Block: 0.35, Dodge: 0.36, SkillP: 0.55, Skills: 4 },
    { Name: "Mythos-Max", Rarity: "Mythic", Power: "fire", Hp: 330, Dmg: 1.2, React: 0.22, Aggro: 0.85, Block: 0.4, Dodge: 0.4, SkillP: 0.6, Skills: 4, Gems: 4 },
    { Name: "Boss Tralalero", Rarity: "Mythic", Power: "shadow", Hp: 520, Dmg: 1.3, React: 0.2, Aggro: 0.9, Block: 0.4, Dodge: 0.42, SkillP: 0.65, Skills: 4, Boss: "Tralalero", Gems: 10 },
  ];
  Cb.LADDER = LADDER;
  // Training: Puppe, die nicht zurückschlägt
  Cb.DUMMY = { Name: "Trainingspuppe", Rarity: "Common", Power: "pick", Hp: 400, Dmg: 0, React: 1, Aggro: 0, Block: 0, Dodge: 0, SkillP: 0, Skills: 0, Dummy: true };
  var RARITY_BOT = {
    Common: { Hp: 80, Dmg: 0.6, React: 0.65, Aggro: 0.5, Block: 0.08, Dodge: 0.08, SkillP: 0.2, Skills: 2 },
    Rare: { Hp: 120, Dmg: 0.75, React: 0.5, Aggro: 0.6, Block: 0.15, Dodge: 0.15, SkillP: 0.3, Skills: 3 },
    Epic: { Hp: 170, Dmg: 0.9, React: 0.4, Aggro: 0.68, Block: 0.24, Dodge: 0.24, SkillP: 0.4, Skills: 4 },
    Legendary: { Hp: 230, Dmg: 1.03, React: 0.31, Aggro: 0.75, Block: 0.3, Dodge: 0.3, SkillP: 0.5, Skills: 4 },
    Mythic: { Hp: 300, Dmg: 1.15, React: 0.25, Aggro: 0.82, Block: 0.36, Dodge: 0.36, SkillP: 0.58, Skills: 4 },
  };
  Cb.rarityBot = function (rarity) {
    return RARITY_BOT[rarity] || RARITY_BOT.Mythic;
  };
  // Bot aus einem eigenen Manager (Training gegen die eigene Crew)
  Cb.managerBot = function (m) {
    var base = Cb.rarityBot(m.Rarity);
    var ids = ["pick", "fire", "ice", "bolt", "dyn", "crystal", "shadow"];
    var h = 0;
    var s = String(m.Look || m.Id || m.Name || "x");
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var o = {};
    Object.keys(base).forEach(function (k) {
      o[k] = base[k];
    });
    o.Name = m.Name || "Manager";
    o.Rarity = m.Rarity;
    o.Power = ids[h % ids.length];
    o.Manager = m.Id || null;
    if (m.Brainrot) {
      o.Boss = m.Brainrot;
      o.Hp = Math.round(o.Hp * 1.3);
    }
    return o;
  };

  // Belohnung berechnen (ohne sie zu geben) - für Anzeige und Vergabe
  Cb.rewardFor = function (kind, stage, won, firstClear) {
    var g = G();
    var B = IM.BigNum;
    var inc = g && g.data ? g.income() : null;
    var r = { Trophies: 0, Cash: null, Xp: 0, Cxp: 0, Gems: 0 };
    if (kind === "ladder") {
      var st = LADDER[stage] || LADDER[0];
      if (won) {
        r.Trophies = (4 + stage * 2) * (firstClear ? 2 : 1);
        r.Xp = 30 + stage * 14;
        r.Cxp = 45 + stage * 12;
        r.Gems = firstClear ? st.Gems || 0 : 0;
        r.Seconds = 45 + stage * 20;
      } else {
        r.Xp = 8;
        r.Cxp = 15 + stage * 3;
        r.Seconds = 0;
      }
    } else if (kind === "manager") {
      r.Trophies = won ? 2 : 0;
      r.Xp = won ? 20 : 5;
      r.Cxp = won ? 35 : 12;
      r.Seconds = won ? 30 : 0;
    } else if (kind === "pvp") {
      r.Trophies = won ? 12 : -4;
      r.Xp = won ? 80 : 15;
      r.Cxp = won ? 80 : 25;
      r.Seconds = won ? 90 : 0;
    } else if (kind === "raid") {
      // Überfall auf eine Rivalen-Mine (stage = Seltenheit 1..8)
      r.Trophies = won ? 4 + stage * 2 : 0;
      r.Xp = won ? 30 + stage * 10 : 8;
      r.Cxp = won ? 45 + stage * 8 : 15;
      r.Seconds = won ? 30 + stage * 10 : 0;
    } else if (kind === "boss") {
      // Weltboss: stage = Platz (0 = meister Schaden)
      r.Trophies = won ? Math.max(8, 20 - stage * 3) : 3;
      r.Xp = won ? 150 : 40;
      r.Cxp = won ? 120 : 40;
      r.Gems = won ? (stage === 0 ? 3 : 2) : 0;
      r.Seconds = won ? 300 : 45;
    } else if (kind === "quick") {
      // Übungs-Bot aus dem Schnellen Duell
      r.Trophies = won ? 5 : 0;
      r.Xp = won ? 35 : 8;
      r.Cxp = won ? 50 : 18;
      r.Seconds = won ? 45 : 0;
    } else {
      // Training
      r.Cxp = won ? 20 : 0;
      r.Seconds = 0;
    }
    if (B && r.Seconds > 0 && inc) {
      var lv = g.data.PlayerLevel || 1;
      r.Cash = B.max(B.mulNum(inc, r.Seconds), B.new(150 * lv));
    }
    return r;
  };

  /** Kopfgeld (Pokale) für den Sieg über jemanden mit Siegesserie */
  Cb.bounty = function (streak) {
    return streak >= 2 ? Math.min(40, 5 * (Math.floor(streak) - 1)) : 0;
  };

  /** Ergebnis eines Duells eintragen. info: { kind, stage, won, power, hits, damage, kos } */
  Cb.finishDuel = function (info) {
    var c = Cb.data();
    var g = G();
    if (!c) return null;
    var first = info.kind === "ladder" && info.won && info.stage >= c.Stage;
    var r = Cb.rewardFor(info.kind, info.stage || 0, !!info.won, first);
    if (info.kind !== "training") {
      if (info.won) {
        c.Wins += 1;
        c.Streak += 1;
        if (c.Streak > c.BestStreak) c.BestStreak = c.Streak;
      } else {
        c.Losses += 1;
        c.Streak = 0;
      }
      if (info.kind === "pvp") {
        if (info.won) {
          c.PvpWins += 1;
          c.PvpStreak += 1;
          // Kopfgeld auf Spieler mit Siegesserie
          var bty = Cb.bounty(info.oppStreak);
          if (bty) {
            r.Trophies += bty;
            r.Bounty = bty;
          }
        } else {
          c.PvpLosses += 1;
          c.PvpStreak = 0;
        }
        var opp = typeof info.oppRating === "number" && isFinite(info.oppRating) ? clamp(info.oppRating, 100, 4000) : 1000;
        var tb = Cb.tier(c.Rating);
        r.Rating = Cb.eloDelta(c.Rating, opp, !!info.won);
        c.Rating = clamp(c.Rating + r.Rating, 100, 4000);
        if (c.Rating > c.BestRating) c.BestRating = c.Rating;
        r.RatingNow = c.Rating;
        var ta = Cb.tier(c.Rating);
        r.TierUp = ta.index > tb.index ? ta : null;
      }
    }
    if (first) c.Stage = Math.max(c.Stage, (info.stage || 0) + 1);
    // Serien-Bonus auf Pokale
    if (r.Trophies > 0 && c.Streak >= 3) r.Trophies += Math.min(5, c.Streak - 2);
    c.Trophies = Math.max(0, c.Trophies + r.Trophies);
    if (c.Trophies > c.Best) c.Best = c.Trophies;
    var pid = BY_ID[info.power] ? info.power : c.Power;
    var cxp = r.Cxp + Math.min(40, Math.floor((info.hits || 0) / 2));
    var before = Cb.mastery(pid, c).level;
    var cbefore = Cb.clevel(c).level;
    c.Mastery[pid] = (c.Mastery[pid] || 0) + cxp;
    c.Xp += cxp;
    r.Cxp = cxp;
    r.MasteryUp = Cb.mastery(pid, c).level > before ? Cb.mastery(pid, c).level : 0;
    r.CLevelUp = Cb.clevel(c).level > cbefore ? Cb.clevel(c).level : 0;
    r.NewSkills = Cb.KEYS.filter(function (k) {
      return before < Cb.SKILL_UNLOCK[k] && Cb.mastery(pid, c).level >= Cb.SKILL_UNLOCK[k];
    });
    c.Kos += info.won ? 1 : 0;
    c.Parries = Math.min(1e9, (c.Parries || 0) + Math.max(0, Math.floor(info.parries || 0)));
    r.First = first;
    if (g) {
      if (r.Cash) g.addCash(r.Cash);
      if (r.Gems) g.addGems(r.Gems);
      if (IM.Progress && r.Xp) IM.Progress.addXp(r.Xp);
      if (info.won && info.kind !== "training" && IM.Progress && IM.Progress.addCounter) IM.Progress.addCounter("Duel");
      if (IM.Progress && IM.Progress.ensureQuests) IM.Progress.ensureQuests();
      g.emit("effect", "DuelEnd", { Won: !!info.won, Kind: info.kind, Reward: r });
      if (r.Gems) g.emit("effect", "Gems", { Amount: r.Gems });
      g.save();
    }
    return r;
  };

  // ------------------------------------------------------------------
  // Simulation
  // ------------------------------------------------------------------
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function angDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * opts: { arena: {x, z, r}, rand: fn }
   * Kämpfer werden mit addFighter angelegt. step(dt) rechnet, events sammelt
   * alles, was angezeigt werden soll (Treffer, Zauber, Explosionen ...).
   */
  function Sim(opts) {
    opts = opts || {};
    this.arena = opts.arena || { x: 0, z: 0, r: 34 };
    this.rand = opts.rand || Math.random;
    this.fighters = [];
    this.projs = [];
    this.zones = [];
    this.events = [];
    this.t = 0;
    this.nextId = 1;
    this.over = false;
    this.winner = null;
  }
  Cb.Sim = Sim;

  /**
   * spec: { id, name, team, x, z, face, hp, mult, power, unlocked:[keys], bot:{...}, remote:bool }
   */
  Sim.prototype.addFighter = function (spec) {
    var f = {
      id: spec.id || "f" + this.nextId++,
      name: spec.name || "Kämpfer",
      team: spec.team || 0,
      x: spec.x || 0,
      z: spec.z || 0,
      y: 0,
      vy: 0,
      kx: 0,
      kz: 0,
      mx: 0,
      mz: 0,
      face: spec.face || 0,
      hp: spec.hp || 100,
      maxHp: spec.hp || 100,
      mult: spec.mult || 1,
      defMul: spec.defMul || 1,
      power: Cb.power(spec.power),
      unlocked: spec.unlocked || ["Z", "X", "C", "V"],
      act: null,
      stunT: 0,
      freezeT: 0,
      iT: 0,
      slowT: 0,
      slow: 0,
      shield: 0,
      shieldT: 0,
      blocking: false,
      guard: GUARD_MAX,
      blockAt: -9,
      parryCd: 0,
      god: !!spec.god,
      rad: spec.rad || 0, // Körpergröße über normal (Weltboss)
      armor: !!spec.armor, // lässt sich kaum stören (Weltboss)
      noCd: !!spec.noCd,
      combo: 0,
      comboT: 0,
      m1Cd: 0,
      dashCd: 0,
      dashT: 0,
      dashX: 0,
      dashZ: 0,
      cds: { Z: 0, X: 0, C: 0, V: 0 },
      hitsTaken: 0,
      hitsTakenT: 0,
      chain: 0,
      chainT: 0,
      stats: { dmg: 0, hits: 0, taken: 0, skills: 0, best: 0, parries: 0 },
      inp: { mx: 0, mz: 0, m1: false, skill: null, dash: false, block: false, jump: false },
      remote: !!spec.remote,
      bot: spec.bot || null,
      ai: spec.bot ? { think: 0, next: 0.6, strafe: 1, mode: "approach", dodgeSeen: null, m1Hold: 0, plan: null } : null,
      ko: false,
      anim: "idle",
      animT: 0,
      speedMove: 0,
      airborne: false,
    };
    this.fighters.push(f);
    return f;
  };

  /** Neue Runde: alles auf Anfang, Statistik bleibt. spots: { id: {x, z, face} } */
  Sim.prototype.resetRound = function (spots) {
    this.projs = [];
    this.zones = [];
    this.events = [];
    this.over = false;
    this.winner = null;
    this.fighters.forEach(function (f) {
      var s = spots[f.id];
      if (s) {
        f.x = s.x;
        f.z = s.z;
        f.face = s.face;
      }
      f.y = f.vy = f.kx = f.kz = f.mx = f.mz = 0;
      f.hp = f.maxHp;
      f.act = null;
      f.stunT = f.freezeT = f.iT = f.slowT = f.slow = f.shield = f.shieldT = 0;
      f.blocking = false;
      f.guard = GUARD_MAX;
      f.blockAt = -9;
      f.parryCd = 0;
      f.combo = f.comboT = f.m1Cd = f.dashCd = f.dashT = 0;
      f.bufM1 = false;
      f.bufSkill = null;
      for (var k in f.cds) f.cds[k] = 0;
      f.hitsTaken = f.hitsTakenT = f.chain = f.chainT = 0;
      f.inp = { mx: 0, mz: 0, m1: false, skill: null, dash: false, block: false, jump: false };
      if (f.ai) f.ai = { think: 0, next: 0.6, strafe: 1, mode: "approach", dodgeSeen: null, m1Hold: 0, plan: null };
      f.ko = false;
      f.anim = "idle";
      f.animT = 0;
      f.speedMove = 0;
      f.airborne = false;
    });
  };

  Sim.prototype.emit = function (type, o) {
    o = o || {};
    o.type = type;
    this.events.push(o);
    return o;
  };
  Sim.prototype.drain = function () {
    var e = this.events;
    this.events = [];
    return e;
  };
  Sim.prototype.get = function (id) {
    for (var i = 0; i < this.fighters.length; i++) if (this.fighters[i].id === id) return this.fighters[i];
    return null;
  };
  Sim.prototype.enemiesOf = function (f) {
    var out = [];
    for (var i = 0; i < this.fighters.length; i++) {
      var o = this.fighters[i];
      if (o !== f && o.team !== f.team && !o.ko) out.push(o);
    }
    return out;
  };
  Sim.prototype.nearestEnemy = function (f, maxD) {
    var best = null;
    var bd = maxD === undefined ? 1e9 : maxD;
    var list = this.enemiesOf(f);
    for (var i = 0; i < list.length; i++) {
      var d = Math.hypot(list[i].x - f.x, list[i].z - f.z);
      if (d < bd) {
        bd = d;
        best = list[i];
      }
    }
    return best;
  };
  function faceTo(f, t) {
    f.face = Math.atan2(t.x - f.x, t.z - f.z);
  }

  // ---- Treffer ----
  /**
   * h: { dmg, stun, knock, up, dx, dz, slow, slowT, freeze, pull, skill, unblockable, src }
   */
  Sim.prototype.hit = function (att, tgt, h) {
    if (!tgt || tgt.ko || this.over) return false;
    // Aktionen anderer Spieler werden hier nur gezeigt; ihren Schaden schickt deren Spiel
    if (att && att.remote) return false;
    if (tgt.iT > 0) {
      this.emit("miss", { id: tgt.id, x: tgt.x, y: tgt.y + 3, z: tgt.z });
      return false;
    }
    var dmg = h.dmg * (att ? att.mult : 1);
    // Fernkampf / Zauber gegen entfernte Ziele: Treffer an das Netz weitergeben
    if (tgt.remote) {
      this.emit("netHit", { id: tgt.id, att: att ? att.id : null, dmg: Math.round(dmg * 10) / 10, stun: h.stun || 0, knock: h.knock || 0, up: h.up || 0, dx: h.dx || 0, dz: h.dz || 0, slow: h.slow || 0, slowT: h.slowT || 0, freeze: h.freeze || 0, pull: h.pull || 0, skill: !!h.skill, unblockable: !!h.unblockable, x: tgt.x, y: tgt.y + 3, z: tgt.z, color: att ? att.power.Color : 0xffffff });
      if (att) {
        att.stats.hits++;
        att.stats.dmg += dmg;
        att.chain++;
        att.chainT = 1.4;
        if (att.chain > att.stats.best) att.stats.best = att.chain;
      }
      return true;
    }
    return this.applyHit(att, tgt, dmg, h);
  };

  /** Treffer wirklich anwenden (lokal oder vom Netz) */
  Sim.prototype.applyHit = function (att, tgt, dmg, h) {
    if (!tgt || tgt.ko || this.over) return false;
    if (tgt.iT > 0) return false;
    var dx = h.dx;
    var dz = h.dz;
    if (att && !dx && !dz) {
      dx = tgt.x - att.x;
      dz = tgt.z - att.z;
    }
    var dl = Math.hypot(dx || 0, dz || 0) || 1;
    dx = (dx || 0) / dl;
    dz = (dz || 0) / dl;
    var knock = h.knock || 0;
    var stun = h.stun || 0;
    var up = h.up || 0;
    // Blocken (nur von vorne)
    if (tgt.blocking && !h.unblockable && !(tgt.act && tgt.act.def)) {
      var fx = Math.sin(tgt.face);
      var fz = Math.cos(tgt.face);
      if (fx * -dx + fz * -dz > 0.15) {
        if (this.tryParry(att, tgt, h)) return true;
        var raw = dmg;
        dmg *= h.skill ? 0.35 : 0.1;
        tgt.guard -= raw;
        knock *= 0.3;
        up = 0;
        stun = 0;
        if (tgt.guard <= 0) {
          tgt.guard = 0;
          tgt.blocking = false;
          tgt.stunT = 1.2;
          tgt.act = null;
          this.emit("guardBreak", { id: tgt.id, x: tgt.x, y: tgt.y + 3, z: tgt.z });
        } else {
          this.emit("block", { id: tgt.id, x: tgt.x, y: tgt.y + 3, z: tgt.z, dmg: dmg });
        }
      }
    }
    // Schild schluckt Schaden
    if (tgt.shield > 0 && dmg > 0) {
      var ab = Math.min(tgt.shield, dmg);
      tgt.shield -= ab;
      dmg -= ab;
      this.emit("shieldHit", { id: tgt.id, x: tgt.x, y: tgt.y + 3, z: tgt.z, left: tgt.shield });
      if (tgt.shield <= 0) {
        tgt.shieldT = 0;
        this.emit("shieldBreak", { id: tgt.id });
      }
    }
    dmg *= tgt.god ? 0 : tgt.defMul || 1;
    dmg = Math.max(0, Math.round(dmg * 10) / 10);
    tgt.hp = Math.max(0, tgt.hp - dmg);
    tgt.stats.taken += dmg;
    if (att) {
      att.stats.hits++;
      att.stats.dmg += dmg;
      att.chain++;
      att.chainT = 1.4;
      if (att.chain > att.stats.best) att.stats.best = att.chain;
    }
    // Riesen lassen sich kaum stören
    if (tgt.armor) {
      stun = 0;
      knock = 0;
      up = 0;
    }
    // Kombo-Bremse: nach vielen Treffern am Stück kurz unverwundbar
    tgt.hitsTaken++;
    tgt.hitsTakenT = 1.3;
    var breaker = !tgt.armor && tgt.hitsTaken >= 9;
    if (stun > 0) {
      tgt.stunT = Math.max(tgt.stunT, stun);
      if (tgt.act && !tgt.act.armor) tgt.act = null;
      tgt.dashT = 0;
      tgt.blocking = false;
    }
    if (h.freeze && !tgt.armor) {
      tgt.freezeT = Math.max(tgt.freezeT, h.freeze);
      tgt.act = null;
    }
    if (h.slow) {
      tgt.slow = Math.max(tgt.slow, h.slow);
      tgt.slowT = Math.max(tgt.slowT, h.slowT || 1);
    }
    if (h.pull && att && !tgt.armor) {
      var px = att.x - tgt.x;
      var pz = att.z - tgt.z;
      var pl = Math.hypot(px, pz) || 1;
      var want = Math.max(0, pl - 3);
      tgt.kx = (px / pl) * Math.min(h.pull, want * 4);
      tgt.kz = (pz / pl) * Math.min(h.pull, want * 4);
    } else if (knock > 0) {
      tgt.kx = dx * knock;
      tgt.kz = dz * knock;
    }
    if (up > 0) {
      tgt.vy = Math.max(tgt.vy, up);
      tgt.y = Math.max(tgt.y, 0.05);
    }
    if (breaker && tgt.hp > 0) {
      tgt.hitsTaken = 0;
      tgt.iT = 1.0;
      tgt.stunT = Math.min(tgt.stunT, 0.25);
      tgt.kx = dx * 26;
      tgt.kz = dz * 26;
      this.emit("comboBreak", { id: tgt.id, x: tgt.x, y: tgt.y + 3, z: tgt.z });
    }
    this.emit("hit", { id: tgt.id, att: att ? att.id : null, dmg: dmg, x: tgt.x, y: tgt.y + 3.2, z: tgt.z, big: knock > 15 || dmg >= 15, color: att ? att.power.Color : 0xffffff, chain: att ? att.chain : 0 });
    if (tgt.hp <= 0) this.knockOut(tgt, att);
    return true;
  };

  /**
   * Perfekter Block: wer den Block genau im richtigen Moment beginnt, wehrt
   * alles ab. Bei Nahkampf ist der Angreifer danach kurz betäubt.
   */
  var PARRY = 0.2;
  Cb.PARRY = PARRY;
  Sim.prototype.tryParry = function (att, tgt, h) {
    if (this.t - tgt.blockAt > PARRY || tgt.parryCd > 0) return false;
    if (tgt.bot && this.rand() > (tgt.bot.Block || 0) * 0.35) return false;
    tgt.parryCd = 0.9;
    tgt.guard = Math.min(GUARD_MAX, tgt.guard + 15);
    tgt.iT = Math.max(tgt.iT, 0.25);
    tgt.dashCd = 0;
    tgt.stats.parries++;
    var near = !!att && Math.hypot(att.x - tgt.x, att.z - tgt.z) < 8;
    if (near && !att.remote) this.parried(att, tgt);
    this.emit("parry", { id: tgt.id, att: att ? att.id : null, near: near, x: tgt.x, y: tgt.y + 3, z: tgt.z, color: tgt.power.Color, skill: !!h.skill });
    return true;
  };
  /** Mein Angriff wurde perfekt geblockt */
  Sim.prototype.parried = function (f, by) {
    if (f.ko || this.over) return;
    f.act = null;
    f.dashT = 0;
    f.stunT = Math.max(f.stunT, 1.0);
    f.combo = 3;
    f.comboT = 0;
    if (by) {
      var dx = f.x - by.x;
      var dz = f.z - by.z;
      var l = Math.hypot(dx, dz) || 1;
      f.kx = (dx / l) * 9;
      f.kz = (dz / l) * 9;
    }
  };

  Sim.prototype.knockOut = function (tgt, att) {
    if (tgt.ko) return;
    tgt.ko = true;
    tgt.act = null;
    tgt.blocking = false;
    tgt.hp = 0;
    tgt.vy = Math.max(tgt.vy, 16);
    this.emit("ko", { id: tgt.id, att: att ? att.id : null, x: tgt.x, y: tgt.y + 2, z: tgt.z });
    // Sieger?
    var teams = {};
    this.fighters.forEach(function (f) {
      if (!f.ko) teams[f.team] = true;
    });
    var alive = Object.keys(teams);
    if (alive.length <= 1) {
      this.over = true;
      this.winner = alive.length ? +alive[0] : null;
      this.emit("over", { winner: this.winner });
    }
  };

  // ---- Aktionen starten ----
  Sim.prototype.canAct = function (f) {
    return !f.ko && !this.over && f.stunT <= 0 && f.freezeT <= 0 && !f.act && f.dashT <= 0;
  };

  Sim.prototype.startM1 = function (f) {
    if (!this.canAct(f) || f.m1Cd > 0) return false;
    var idx = f.comboT > 0 ? (f.combo + 1) % 4 : 0;
    var d = M1[idx];
    var t = this.nearestEnemy(f, 9);
    if (t) faceTo(f, t);
    f.combo = idx;
    f.comboT = 0;
    f.blocking = false;
    f.act = { kind: "m1", idx: idx, def: null, m: d, t: 0, done: false, dur: d.Dur };
    this.emit("m1", { id: f.id, idx: idx, x: f.x, z: f.z, face: f.face, color: f.power.Color, power: f.power.Id });
    return true;
  };

  Sim.prototype.startSkill = function (f, key) {
    if (!this.canAct(f)) return false;
    if (f.cds[key] > 0) return false;
    if (f.unlocked.indexOf(key) < 0) return false;
    var def = null;
    for (var i = 0; i < f.power.Skills.length; i++) if (f.power.Skills[i].Key === key) def = f.power.Skills[i];
    if (!def) return false;
    var t = this.nearestEnemy(f, def.Range ? def.Range + 6 : 30);
    if (t) faceTo(f, t);
    f.cds[key] = def.Cd;
    f.blocking = false;
    f.stats.skills++;
    var act = { kind: "skill", def: def, key: key, t: 0, fired: false, hits: 0, nextHit: 0, dur: def.Dur, tx: t ? t.x : null, tz: t ? t.z : null, tid: t ? t.id : null, armor: def.Kind === "beam" || def.Kind === "lunge" };
    f.act = act;
    this.emit("cast", { id: f.id, key: key, name: def.Name, vfx: def.Vfx, kind: def.Kind, x: f.x, z: f.z, face: f.face, color: f.power.Color, windup: def.Windup, power: f.power.Id });
    return true;
  };

  Sim.prototype.startDash = function (f) {
    if (f.ko || this.over || f.stunT > 0 || f.freezeT > 0 || f.dashCd > 0) return false;
    if (f.act && f.act.kind === "skill") return false;
    var dx = f.inp.mx;
    var dz = f.inp.mz;
    var l = Math.hypot(dx, dz);
    if (l < 0.2) {
      // ohne Richtung: nach hinten ausweichen
      dx = -Math.sin(f.face);
      dz = -Math.cos(f.face);
      l = 1;
    }
    f.act = null;
    f.dashX = dx / l;
    f.dashZ = dz / l;
    f.dashT = DASH.Dur;
    f.dashCd = DASH.Cd;
    f.iT = Math.max(f.iT, DASH.Iframes);
    f.blocking = false;
    this.emit("dash", { id: f.id, x: f.x, z: f.z, dx: f.dashX, dz: f.dashZ });
    return true;
  };

  // ---- Fähigkeiten ausführen ----
  function hitArgs(def, f, extra) {
    var h = { dmg: def.Dmg, stun: def.Stun || 0, knock: def.Knock || 0, up: def.Up || 0, slow: def.Slow || 0, slowT: def.SlowT || 0, freeze: def.Freeze || 0, pull: def.Pull || 0, skill: true };
    if (extra) Object.keys(extra).forEach(function (k) {
      h[k] = extra[k];
    });
    return h;
  }

  Sim.prototype.areaHit = function (f, x, z, r, h, yMax) {
    var list = this.enemiesOf(f);
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var d = Math.hypot(o.x - x, o.z - z);
      if (d <= r + 0.9 + o.rad && o.y < (yMax || 9)) {
        var hh = {};
        Object.keys(h).forEach(function (k) {
          hh[k] = h[k];
        });
        hh.dx = o.x - x;
        hh.dz = o.z - z;
        if (Math.abs(hh.dx) + Math.abs(hh.dz) < 0.01) {
          hh.dx = Math.sin(f.face);
          hh.dz = Math.cos(f.face);
        }
        if (this.hit(f, o, hh)) n++;
      }
    }
    return n;
  };

  Sim.prototype.targetPoint = function (f, act, def, dist) {
    var t = act.tid ? this.get(act.tid) : null;
    if (t && !t.ko) {
      var d = Math.hypot(t.x - f.x, t.z - f.z);
      if (d <= (def.Range || 30) + 4) return { x: t.x, z: t.z };
    }
    var dd = dist || Math.min(def.Range || 12, 12);
    return { x: f.x + Math.sin(f.face) * dd, z: f.z + Math.cos(f.face) * dd };
  };

  Sim.prototype.fire = function (f, act) {
    var def = act.def;
    var fx = Math.sin(f.face);
    var fz = Math.cos(f.face);
    var self = this;
    switch (def.Kind) {
      case "proj": {
        var n = def.Count || 1;
        for (var i = 0; i < n; i++) {
          var a = f.face + (n > 1 ? (i - (n - 1) / 2) * (def.Spread || 0.2) : 0);
          var p = { id: this.nextId++, owner: f.id, team: f.team, x: f.x + Math.sin(a) * 1.6, z: f.z + Math.cos(a) * 1.6, y: f.y + 3, vx: Math.sin(a) * (def.Speed || 40), vz: Math.cos(a) * (def.Speed || 40), vy: 0, r: def.R || 1, life: (def.Range || 40) / (def.Speed || 40), def: def, color: f.power.Color, vfx: def.Vfx, hitIds: {}, lob: !!def.Lob };
          if (def.Lob) {
            var tp = this.targetPoint(f, act, def, 14);
            var dist = clamp(Math.hypot(tp.x - f.x, tp.z - f.z), def.MinRange || 6, def.Range || 24);
            var T = 0.75;
            p.vx = Math.sin(f.face) * (dist / T);
            p.vz = Math.cos(f.face) * (dist / T);
            p.vy = (0 - 3 + 0.5 * GRAV * T * T) / T;
            p.life = T + 0.5;
          }
          this.projs.push(p);
          this.emit("proj", { pid: p.id, owner: f.id, vfx: def.Vfx, color: f.power.Color, x: p.x, y: p.y, z: p.z, r: p.r });
        }
        break;
      }
      case "aoe": {
        var cx = f.x + fx * (def.Offset || 0);
        var cz = f.z + fz * (def.Offset || 0);
        act.cx = cx;
        act.cz = cz;
        this.emit("aoe", { id: f.id, vfx: def.Vfx, x: cx, z: cz, r: def.Radius, color: f.power.Color });
        if (!def.Hits || def.Hits <= 1) this.areaHit(f, cx, cz, def.Radius, hitArgs(def, f));
        else {
          act.hits = 0;
          act.nextHit = act.t;
        }
        break;
      }
      case "cone":
        act.hits = 0;
        act.nextHit = act.t;
        this.emit("cone", { id: f.id, vfx: def.Vfx, x: f.x, z: f.z, face: f.face, range: def.Range, color: f.power.Color, dur: def.Hits * def.Interval });
        break;
      case "strike": {
        var tp2 = this.targetPoint(f, act, def, 10);
        this.zones.push({ id: this.nextId++, owner: f.id, team: f.team, x: tp2.x, z: tp2.z, r: def.Radius, delay: def.Delay || 0.5, life: (def.Delay || 0.5) + 0.05, once: true, def: def, vfx: def.Vfx, color: f.power.Color, hitIds: {} });
        this.emit("telegraph", { owner: f.id, vfx: def.Vfx, x: tp2.x, z: tp2.z, r: def.Radius, t: def.Delay || 0.5, color: f.power.Color });
        break;
      }
      case "storm": {
        var base = this.targetPoint(f, act, def, 12);
        for (var k = 0; k < (def.Count || 4); k++) {
          var sx = base.x;
          var sz = base.z;
          var sc = def.Scatter || 0;
          if (k > 0 || sc) {
            sx += (this.rand() - 0.5) * 2 * (sc || 5);
            sz += (this.rand() - 0.5) * 2 * (sc || 5);
          }
          var dl = (def.Delay || 0.3) + k * (def.Every || 0.2);
          this.zones.push({ id: this.nextId++, owner: f.id, team: f.team, x: sx, z: sz, r: def.Radius, delay: dl, life: dl + 0.05, once: true, follow: k > 0 && !def.Scatter ? act.tid : null, def: def, vfx: def.Vfx, color: f.power.Color, hitIds: {} });
          this.emit("telegraph", { owner: f.id, vfx: def.Vfx, x: sx, z: sz, r: def.Radius, t: dl, color: f.power.Color });
        }
        break;
      }
      case "zone": {
        var zx = f.x + fx * (def.Offset || 0);
        var zz = f.z + fz * (def.Offset || 0);
        var zid = this.nextId++;
        this.zones.push({ id: zid, owner: f.id, team: f.team, x: zx, z: zz, r: def.Radius, delay: 0, life: def.Life, tick: def.Tick, tickT: 0, def: def, vfx: def.Vfx, color: f.power.Color });
        this.emit("zone", { zid: zid, owner: f.id, vfx: def.Vfx, x: zx, z: zz, r: def.Radius, life: def.Life, color: f.power.Color });
        break;
      }
      case "mines": {
        for (var m = 0; m < (def.Count || 3); m++) {
          var ma = f.face + (m - ((def.Count || 3) - 1) / 2) * 0.55;
          var mx = f.x + Math.sin(ma) * (def.Offset || 6);
          var mz = f.z + Math.cos(ma) * (def.Offset || 6);
          var c = this.clampPoint(mx, mz, 2);
          var mid = this.nextId++;
          this.zones.push({ id: mid, owner: f.id, team: f.team, x: c.x, z: c.z, r: def.Radius, delay: 0.5, life: def.Life, mine: true, once: true, def: def, vfx: def.Vfx, color: f.power.Color, hitIds: {} });
          this.emit("mine", { zid: mid, owner: f.id, x: c.x, z: c.z, r: def.Radius, life: def.Life, color: f.power.Color });
        }
        break;
      }
      case "blast":
        this.emit("aoe", { id: f.id, vfx: def.Vfx, x: f.x, z: f.z, r: def.Radius, color: f.power.Color });
        this.areaHit(f, f.x, f.z, def.Radius, hitArgs(def, f));
        f.vy = 26;
        f.kx = -fx * 18;
        f.kz = -fz * 18;
        f.iT = Math.max(f.iT, 0.25);
        break;
      case "shield":
        f.shield = def.Shield;
        f.shieldT = def.Life;
        this.emit("shield", { id: f.id, amount: def.Shield, life: def.Life, color: f.power.Color });
        break;
      case "lunge":
        act.lunge = { left: def.Dist, hitIds: {} };
        act.hits = 0;
        act.nextHit = act.t;
        if (def.Iframes) f.iT = Math.max(f.iT, def.Dist / def.Speed + 0.05);
        this.emit("lunge", { id: f.id, vfx: def.Vfx, x: f.x, z: f.z, face: f.face, color: f.power.Color });
        break;
      case "teleport": {
        var tg = act.tid ? this.get(act.tid) : null;
        if (tg && !tg.ko && Math.hypot(tg.x - f.x, tg.z - f.z) <= (def.Range || 24) + 4) {
          var bx = tg.x - Math.sin(tg.face) * (2.6 + tg.rad);
          var bz = tg.z - Math.cos(tg.face) * (2.6 + tg.rad);
          var cp = this.clampPoint(bx, bz, 1.5);
          this.emit("teleport", { id: f.id, fromX: f.x, fromZ: f.z, x: cp.x, z: cp.z, color: f.power.Color, vfx: def.Vfx });
          f.x = cp.x;
          f.z = cp.z;
          faceTo(f, tg);
          act.tgt = tg.id;
        } else {
          // ohne Ziel: kurzer Sprung nach vorne
          var cp2 = this.clampPoint(f.x + fx * 10, f.z + fz * 10, 1.5);
          this.emit("teleport", { id: f.id, fromX: f.x, fromZ: f.z, x: cp2.x, z: cp2.z, color: f.power.Color, vfx: def.Vfx });
          f.x = cp2.x;
          f.z = cp2.z;
        }
        act.hits = 0;
        act.nextHit = act.t + 0.05;
        break;
      }
      case "beam":
        act.hits = 0;
        act.nextHit = act.t;
        this.emit("beam", { id: f.id, vfx: def.Vfx, x: f.x, z: f.z, face: f.face, len: def.Len, width: def.Width, dur: def.Hits * def.Interval, color: f.power.Color });
        break;
    }
    void self;
  };

  // laufende Mehrfach-Treffer
  Sim.prototype.tickAct = function (f, act, dt) {
    var def = act.def;
    var fx = Math.sin(f.face);
    var fz = Math.cos(f.face);
    if (def.Kind === "aoe" && def.Hits > 1) {
      while (act.hits < def.Hits && act.t >= act.nextHit) {
        act.hits++;
        act.nextHit += def.Interval;
        var last = act.hits === def.Hits;
        this.areaHit(f, f.x + fx * (def.Offset || 0), f.z + fz * (def.Offset || 0), def.Radius, hitArgs(def, f, last ? {} : { knock: 1.5, up: 0 }));
      }
    } else if (def.Kind === "cone") {
      while (act.hits < def.Hits && act.t >= act.nextHit) {
        act.hits++;
        act.nextHit += def.Interval;
        var list = this.enemiesOf(f);
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          var dx = o.x - f.x;
          var dz = o.z - f.z;
          var d = Math.hypot(dx, dz);
          if (d > def.Range + 0.8 + o.rad || o.y > 8) continue;
          if (d > 0.5 && (dx * fx + dz * fz) / d < def.Arc) continue;
          this.hit(f, o, hitArgs(def, f, { dx: dx, dz: dz }));
        }
      }
    } else if (def.Kind === "lunge" && act.lunge) {
      var L = act.lunge;
      if (L.left > 0) {
        var step = Math.min(L.left, def.Speed * dt);
        L.left -= step;
        var np = this.clampPoint(f.x + fx * step, f.z + fz * step, 1.2);
        f.x = np.x;
        f.z = np.z;
        var en = this.enemiesOf(f);
        for (var j = 0; j < en.length; j++) {
          var e = en[j];
          if (L.hitIds[e.id]) continue;
          if (Math.hypot(e.x - f.x, e.z - f.z) < 2.6 + e.rad && e.y < 6) {
            L.hitIds[e.id] = true;
            L.victim = e.id;
            if ((def.Hits || 1) <= 1) this.hit(f, e, hitArgs(def, f, { dx: fx, dz: fz }));
            else {
              L.left = 0; // anhalten und Kombo
              act.hits = 0;
              act.nextHit = act.t;
            }
          }
        }
        if (L.left <= 0 && !L.victim && (def.Hits || 1) > 1) act.t = Math.max(act.t, def.Dur - 0.2);
      }
      if (L.victim && (def.Hits || 1) > 1) this.multiHit(f, act, def, L.victim);
    } else if (def.Kind === "teleport") {
      var tid = act.tgt;
      if (tid) this.multiHit(f, act, def, tid);
    } else if (def.Kind === "beam") {
      while (act.hits < def.Hits && act.t >= act.nextHit) {
        act.hits++;
        act.nextHit += def.Interval;
        var en2 = this.enemiesOf(f);
        for (var b = 0; b < en2.length; b++) {
          var q = en2[b];
          var qx = q.x - f.x;
          var qz = q.z - f.z;
          var along = qx * fx + qz * fz;
          var perp = Math.abs(qx * fz - qz * fx);
          if (along > 0 && along < def.Len && perp < def.Width + 0.8 + q.rad) this.hit(f, q, hitArgs(def, f, { dx: fx, dz: fz }));
        }
      }
    }
  };

  // Treffer-Serie auf ein Ziel (Goldrausch, Albtraum, Teleport-Schlag)
  Sim.prototype.multiHit = function (f, act, def, tid) {
    var t = this.get(tid);
    var n = def.Hits || 1;
    while (act.hits < n && act.t >= act.nextHit) {
      act.hits++;
      act.nextHit += def.Interval || 0.1;
      if (!t || t.ko) return;
      var d = Math.hypot(t.x - f.x, t.z - f.z);
      if (d > 6) {
        // Ziel weggeflogen: nachziehen
        var k = (d - 2.4) / d;
        var np = this.clampPoint(f.x + (t.x - f.x) * k, f.z + (t.z - f.z) * k, 1.2);
        f.x = np.x;
        f.z = np.z;
      }
      faceTo(f, t);
      var last = act.hits === n;
      if (last && def.Final) this.hit(f, t, hitArgs(def, f, { dmg: def.Final.Dmg, knock: def.Final.Knock, up: def.Final.Up, stun: def.Final.Stun }));
      else this.hit(f, t, hitArgs(def, f, { knock: 0.8, up: t.y > 0.5 ? 6 : 0 }));
    }
  };

  Sim.prototype.clampPoint = function (x, z, pad) {
    var A = this.arena;
    var dx = x - A.x;
    var dz = z - A.z;
    var d = Math.hypot(dx, dz);
    var max = A.r - (pad || 1);
    if (d > max) {
      dx = (dx / d) * max;
      dz = (dz / d) * max;
    }
    return { x: A.x + dx, z: A.z + dz };
  };

  // ---- M1 Treffer ----
  Sim.prototype.m1Hit = function (f, act) {
    var m = act.m;
    var fx = Math.sin(f.face);
    var fz = Math.cos(f.face);
    var list = this.enemiesOf(f);
    var any = false;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var dx = o.x - f.x;
      var dz = o.z - f.z;
      var d = Math.hypot(dx, dz);
      if (d > m.Range + 0.6 + o.rad + f.rad || Math.abs(o.y - f.y) > 4.5) continue;
      if (d > 1 && (dx * fx + dz * fz) / d < 0.2) continue;
      this.hit(f, o, { dmg: m.Dmg, stun: m.Stun, knock: m.Knock, up: m.Up || 0, dx: dx, dz: dz, skill: false });
      any = true;
    }
    if (!any) this.emit("whiff", { id: f.id });
    // kleiner Schritt nach vorne (Kombo bleibt dran)
    var np = this.clampPoint(f.x + fx * 0.9, f.z + fz * 0.9, 1.2);
    f.x = np.x;
    f.z = np.z;
  };

  // ------------------------------------------------------------------
  // Bot-KI
  // ------------------------------------------------------------------
  Sim.prototype.think = function (f, dt) {
    var ai = f.ai;
    var b = f.bot;
    var inp = f.inp;
    inp.m1 = false;
    inp.skill = null;
    inp.dash = false;
    inp.jump = false;
    var t = this.nearestEnemy(f);
    if (!t || b.Dummy) {
      inp.mx = 0;
      inp.mz = 0;
      inp.block = false;
      return;
    }
    var dx = t.x - f.x;
    var dz = t.z - f.z;
    var d = Math.hypot(dx, dz) || 0.001;
    var ux = dx / d;
    var uz = dz / d;
    d = Math.max(0.001, d - f.rad); // große Kämpfer reichen weiter
    ai.think -= dt;
    // Gefahr erkennen: Gegner holt aus oder Geschoss fliegt auf mich zu
    var danger = null;
    if (t.act && t.act.t < 0.25 && d < (t.act.def ? (t.act.def.Range || t.act.def.Radius || 8) + 3 : 6)) danger = t.act;
    if (!danger) {
      for (var i = 0; i < this.projs.length; i++) {
        var p = this.projs[i];
        if (p.team === f.team) continue;
        var px = f.x - p.x;
        var pz = f.z - p.z;
        var pd = Math.hypot(px, pz);
        if (pd < 12 && (px * p.vx + pz * p.vz) / (pd * Math.hypot(p.vx, p.vz) + 1e-6) > 0.85) {
          danger = p;
          break;
        }
      }
    }
    if (!danger) {
      for (var z = 0; z < this.zones.length; z++) {
        var zo = this.zones[z];
        if (zo.team === f.team || zo.mine) continue;
        if (zo.delay > 0 && Math.hypot(zo.x - f.x, zo.z - f.z) < zo.r + 1.5) {
          danger = zo;
          break;
        }
      }
    }
    if (danger && danger !== ai.dodgeSeen) {
      ai.dodgeSeen = danger;
      var roll = this.rand();
      if (roll < b.Dodge && f.dashCd <= 0) {
        // seitlich ausweichen
        var side = this.rand() < 0.5 ? 1 : -1;
        inp.mx = -uz * side * 0.8 - ux * 0.4;
        inp.mz = ux * side * 0.8 - uz * 0.4;
        inp.dash = true;
        return;
      }
      if (roll < b.Dodge + b.Block && !danger.lob) {
        ai.blockFor = 0.5 + this.rand() * 0.4;
      }
    }
    if (ai.blockFor > 0) {
      ai.blockFor -= dt;
      inp.block = true;
      faceTo(f, t);
      inp.mx = 0;
      inp.mz = 0;
      return;
    }
    inp.block = false;
    // Entscheidungen im Takt der Reaktionszeit
    if (ai.think <= 0) {
      ai.think = b.React * (0.6 + this.rand() * 0.8);
      ai.strafe = this.rand() < 0.5 ? 1 : -1;
      // Fähigkeit?
      if (this.rand() < b.SkillP) {
        var keys = Cb.KEYS.slice(0, b.Skills || 4);
        var opts = [];
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          if (f.cds[key] > 0 || f.unlocked.indexOf(key) < 0) continue;
          var def = null;
          for (var s = 0; s < f.power.Skills.length; s++) if (f.power.Skills[s].Key === key) def = f.power.Skills[s];
          if (!def) continue;
          var reach = def.Kind === "aoe" || def.Kind === "blast" || def.Kind === "zone" ? (def.Radius || 5) + (def.Offset || 0) : def.Kind === "cone" ? def.Range : def.Kind === "lunge" ? def.Dist : def.Kind === "shield" ? 99 : def.Range || 20;
          if (d <= reach * 0.9) opts.push(key);
        }
        if (opts.length) {
          ai.plan = opts[Math.floor(this.rand() * opts.length)];
        }
      }
      ai.mode = f.hp < f.maxHp * 0.25 && this.rand() < 0.3 ? "kite" : this.rand() < b.Aggro ? "press" : "circle";
    }
    if (ai.plan) {
      inp.skill = ai.plan;
      ai.plan = null;
      return;
    }
    // Bewegung
    var want = ai.mode === "kite" ? 12 : 3.2;
    if (ai.mode === "circle") want = 7;
    if (d > want + 0.8) {
      inp.mx = ux + -uz * ai.strafe * 0.25;
      inp.mz = uz + ux * ai.strafe * 0.25;
    } else if (d < want - 1.5) {
      inp.mx = -ux;
      inp.mz = -uz;
    } else {
      inp.mx = -uz * ai.strafe * 0.7;
      inp.mz = ux * ai.strafe * 0.7;
    }
    // Schlagen, wenn nah
    if (d < 4.6 && ai.mode !== "kite") {
      ai.m1Hold -= dt;
      if (ai.m1Hold <= 0) {
        ai.m1Hold = 0.05 + b.React * 0.35 * this.rand();
        inp.m1 = true;
        inp.mx *= 0.2;
        inp.mz *= 0.2;
      }
    }
    // gelegentlich springen
    if (this.rand() < 0.002) inp.jump = true;
  };

  // ------------------------------------------------------------------
  // Schritt
  // ------------------------------------------------------------------
  Sim.prototype.step = function (dt) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    var i;
    for (i = 0; i < this.fighters.length; i++) this.stepFighter(this.fighters[i], dt);
    this.separate();
    this.stepProjs(dt);
    this.stepZones(dt);
  };

  Sim.prototype.stepFighter = function (f, dt) {
    // Zeiten
    f.stunT = Math.max(0, f.stunT - dt);
    f.freezeT = Math.max(0, f.freezeT - dt);
    f.iT = Math.max(0, f.iT - dt);
    f.m1Cd = Math.max(0, f.m1Cd - dt);
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.parryCd = Math.max(0, f.parryCd - dt);
    f.comboT = Math.max(0, f.comboT - dt);
    for (var k in f.cds) if (f.cds[k] > 0) f.cds[k] = f.noCd ? 0 : Math.max(0, f.cds[k] - dt);
    if (f.slowT > 0) {
      f.slowT -= dt;
      if (f.slowT <= 0) f.slow = 0;
    }
    if (f.shieldT > 0) {
      f.shieldT -= dt;
      if (f.shieldT <= 0 && f.shield > 0) {
        f.shield = 0;
        this.emit("shieldBreak", { id: f.id });
      }
    }
    f.hitsTakenT -= dt;
    if (f.hitsTakenT <= 0) f.hitsTaken = 0;
    f.chainT -= dt;
    if (f.chainT <= 0) f.chain = 0;
    if (!f.blocking) f.guard = Math.min(GUARD_MAX, f.guard + dt * 12);
    // Ferngesteuert (anderer Spieler): Position kommt vom Netz, Aktionen nur als Bild
    if (f.remote) {
      f.animT += dt;
      if (f.act) this.runAct(f, dt);
      return;
    }
    // Rückstoß und Schwerkraft
    if (f.kx || f.kz) {
      var np = this.clampPoint(f.x + f.kx * dt, f.z + f.kz * dt, 1.2);
      // mit Wucht gegen die Bande: Abpraller, kurz benommen
      var wo = Math.hypot(f.x + f.kx * dt - np.x, f.z + f.kz * dt - np.z);
      if (wo > 0.001 && f.kx * f.kx + f.kz * f.kz > 196 && !(f.wallT > this.t) && !f.ko) {
        f.wallT = this.t + 2.5;
        this.emit("wall", { id: f.id, x: np.x, y: f.y + 3, z: np.z });
        f.kx *= -0.35;
        f.kz *= -0.35;
        f.vy = Math.max(f.vy, 14);
        if (!f.remote && !this.fighters.some(function (o) { return o.remote; })) f.stunT = Math.max(f.stunT || 0, 0.45);
      }
      f.x = np.x;
      f.z = np.z;
      var fr = Math.exp(-dt * (f.y > 0.05 ? 1.5 : 6));
      f.kx *= fr;
      f.kz *= fr;
      if (Math.abs(f.kx) + Math.abs(f.kz) < 0.3) {
        f.kx = 0;
        f.kz = 0;
      }
    }
    if (f.y > 0 || f.vy > 0) {
      f.vy -= GRAV * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0;
        if (f.vy < -25 && !f.ko) this.emit("land", { id: f.id, x: f.x, z: f.z });
        f.vy = 0;
      }
    }
    f.airborne = f.y > 0.05;
    if (f.ko) {
      f.anim = "ko";
      f.animT += dt;
      return;
    }
    if (f.bot) this.think(f, dt);
    var inp = f.inp;
    // Dash
    if (f.dashT > 0) {
      f.dashT -= dt;
      var dp = this.clampPoint(f.x + f.dashX * DASH.Speed * dt, f.z + f.dashZ * DASH.Speed * dt, 1.2);
      f.x = dp.x;
      f.z = dp.z;
      f.face = Math.atan2(f.dashX, f.dashZ);
      this.setAnim(f, "dash", dt);
      inp.dash = false;
      return;
    }
    if (inp.dash) {
      inp.dash = false;
      if (this.startDash(f)) {
        this.setAnim(f, "dash", dt);
        return;
      }
    }
    if (f.stunT > 0 || f.freezeT > 0) {
      f.blocking = false;
      this.setAnim(f, f.freezeT > 0 ? "frozen" : "stun", dt);
      inp.m1 = false;
      inp.skill = null;
      return;
    }
    // laufende Aktion
    if (f.act) {
      var act = f.act;
      this.runAct(f, dt);
      // während einer Aktion nur langsam bewegen (Beam: gar nicht)
      if (f.act && (f.act.kind === "m1" || (f.act.def && f.act.def.Kind !== "lunge" && f.act.def.Kind !== "beam" && f.act.def.Kind !== "teleport"))) this.move(f, dt, 0.25);
      if (f.act) {
        this.setAnim(f, act.kind === "m1" ? "m1" : "cast", dt);
        // Eingaben merken (Kombo puffern)
        if (inp.m1 && act.kind === "m1" && act.t > act.m.Windup) f.bufM1 = true;
        if (inp.skill) f.bufSkill = inp.skill;
        inp.m1 = false;
        inp.skill = null;
        return;
      }
    }
    // neue Aktionen
    var skill = inp.skill || f.bufSkill;
    var m1 = inp.m1 || f.bufM1;
    f.bufSkill = null;
    f.bufM1 = false;
    inp.skill = null;
    inp.m1 = false;
    var wasB = f.blocking;
    f.blocking = !!inp.block && f.guard > 0;
    if (f.blocking && !wasB) f.blockAt = this.t;
    if (skill && !f.blocking && this.startSkill(f, skill)) {
      this.setAnim(f, "cast", dt);
      return;
    }
    if (m1 && !f.blocking && this.startM1(f)) {
      this.setAnim(f, "m1", dt);
      return;
    }
    if (inp.jump && !f.airborne) {
      f.vy = JUMP;
      f.y = 0.05;
      inp.jump = false;
    }
    this.move(f, dt, f.blocking ? 0.35 : 1);
    if (f.blocking) this.setAnim(f, "block", dt);
    else if (f.airborne) this.setAnim(f, "air", dt);
    else this.setAnim(f, f.speedMove > 0.1 ? "walk" : "idle", dt);
  };

  Sim.prototype.runAct = function (f, dt) {
    var act = f.act;
    act.t += dt;
    if (act.kind === "m1") {
      if (!act.done && act.t >= act.m.Windup) {
        act.done = true;
        this.m1Hit(f, act);
      }
      if (act.t >= act.dur) {
        f.act = null;
        f.comboT = COMBO_WINDOW;
        if (act.idx === 3) {
          f.m1Cd = M1_REST;
          f.comboT = 0;
        }
      }
    } else {
      if (!act.fired && act.t >= act.def.Windup) {
        act.fired = true;
        this.fire(f, act);
      }
      if (act.fired && f.act === act) this.tickAct(f, act, dt);
      if (f.act === act && act.t >= act.dur) f.act = null;
    }
  };

  Sim.prototype.setAnim = function (f, a, dt) {
    if (f.anim !== a) {
      f.anim = a;
      f.animT = 0;
    } else f.animT += dt;
  };

  Sim.prototype.move = function (f, dt, mul) {
    var mx = f.inp.mx || 0;
    var mz = f.inp.mz || 0;
    var l = Math.hypot(mx, mz);
    if (l > 1) {
      mx /= l;
      mz /= l;
      l = 1;
    }
    var sp = WALK * mul * (1 - (f.slow || 0));
    if (l > 0.05) {
      var np = this.clampPoint(f.x + mx * sp * dt, f.z + mz * sp * dt, 1.2);
      f.x = np.x;
      f.z = np.z;
      if (!f.act && !f.blocking) {
        // Blick: zum Gegner, wenn nah (Soft-Lock), sonst in Laufrichtung
        var want = Math.atan2(mx, mz);
        var t = this.nearestEnemy(f, 7);
        if (t) want = Math.atan2(t.x - f.x, t.z - f.z);
        f.face += angDiff(want, f.face) * Math.min(1, dt * 14);
      }
    } else if (f.blocking || !f.act) {
      var t2 = this.nearestEnemy(f, f.blocking ? 40 : 7);
      if (t2) f.face += angDiff(Math.atan2(t2.x - f.x, t2.z - f.z), f.face) * Math.min(1, dt * 12);
    }
    f.speedMove = l * mul;
  };

  Sim.prototype.separate = function () {
    var F = this.fighters;
    for (var i = 0; i < F.length; i++) {
      for (var j = i + 1; j < F.length; j++) {
        var a = F[i];
        var b = F[j];
        if (a.ko || b.ko) continue;
        var dx = b.x - a.x;
        var dz = b.z - a.z;
        var d = Math.hypot(dx, dz);
        var minD = 2 + (a.rad + b.rad) * 0.8;
        if (d < minD && Math.abs(a.y - b.y) < 4) {
          if (d < 1e-3) {
            dx = 1;
            dz = 0;
            d = 1;
          }
          var push = (minD - d) / 2;
          var wa = a.remote || a.armor ? 0 : b.remote || b.armor ? 1 : 0.5;
          var wb = 1 - wa;
          if (a.remote && b.remote) continue;
          a.x -= (dx / d) * push * 2 * wa;
          a.z -= (dz / d) * push * 2 * wa;
          b.x += (dx / d) * push * 2 * wb;
          b.z += (dz / d) * push * 2 * wb;
        }
      }
    }
  };

  Sim.prototype.stepProjs = function (dt) {
    var keep = [];
    for (var i = 0; i < this.projs.length; i++) {
      var p = this.projs[i];
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.lob) {
        p.vy -= GRAV * dt;
        p.y += p.vy * dt;
      }
      p.life -= dt;
      var owner = this.get(p.owner);
      var gone = false;
      var A = this.arena;
      if (Math.hypot(p.x - A.x, p.z - A.z) > A.r + 2) gone = true;
      if (p.lob && p.y <= 0.3) {
        p.y = 0.3;
        this.explode(p, owner);
        gone = true;
      }
      if (!gone && !p.lob && !p.noDmg) {
        for (var j = 0; j < this.fighters.length; j++) {
          var f = this.fighters[j];
          if (f.team === p.team || f.ko || p.hitIds[f.id]) continue;
          var d = Math.hypot(f.x - p.x, f.z - p.z);
          if (d < p.r + 1.0 + f.rad && p.y > f.y - 0.5 && p.y < f.y + 6.5) {
            p.hitIds[f.id] = true;
            if (p.def.Explode) {
              this.explode(p, owner);
              gone = true;
              break;
            }
            if (owner) this.hit(owner, f, hitArgs(p.def, owner, { dx: p.vx, dz: p.vz }));
            this.emit("projHit", { pid: p.id, x: p.x, y: p.y, z: p.z, vfx: p.vfx, color: p.color });
            if (!p.def.Pierce) {
              gone = true;
              break;
            }
          }
        }
      }
      if (!gone && p.life <= 0) {
        if (p.def.Explode) this.explode(p, owner);
        gone = true;
      }
      if (gone) this.emit("projEnd", { pid: p.id, x: p.x, y: p.y, z: p.z });
      else keep.push(p);
    }
    this.projs = keep;
  };

  Sim.prototype.explode = function (p, owner) {
    var r = p.def.Explode || 3;
    this.emit("explode", { x: p.x, y: Math.max(0.5, p.y), z: p.z, r: r, vfx: p.vfx, color: p.color });
    if (owner && !p.noDmg) this.areaHit(owner, p.x, p.z, r, hitArgs(p.def, owner));
  };

  Sim.prototype.stepZones = function (dt) {
    var keep = [];
    for (var i = 0; i < this.zones.length; i++) {
      var z = this.zones[i];
      var owner = this.get(z.owner);
      if (z.follow && z.delay > 0.12) {
        var ft = this.get(z.follow);
        if (ft && !ft.ko) {
          z.x += (ft.x - z.x) * Math.min(1, dt * 3);
          z.z += (ft.z - z.z) * Math.min(1, dt * 3);
        }
      }
      if (z.delay > 0) {
        z.delay -= dt;
        z.life -= dt;
        if (z.delay > 0) {
          keep.push(z);
          continue;
        }
        if (z.once && !z.mine) {
          this.emit("blast", { x: z.x, z: z.z, r: z.r, vfx: z.vfx, color: z.color, owner: z.owner });
          if (owner && !z.noDmg) this.areaHit(owner, z.x, z.z, z.r, hitArgs(z.def, owner));
          continue;
        }
      }
      z.life -= dt;
      if (z.mine) {
        var trig = false;
        for (var j = 0; j < this.fighters.length; j++) {
          var f = this.fighters[j];
          if (f.team === z.team || f.ko) continue;
          if (Math.hypot(f.x - z.x, f.z - z.z) < z.r && f.y < 3) trig = true;
        }
        if (trig || z.life <= 0) {
          this.emit("blast", { x: z.x, z: z.z, r: z.r + 1, vfx: "boom", color: z.color, owner: z.owner, mine: true });
          if (owner && !z.noDmg && trig) this.areaHit(owner, z.x, z.z, z.r + 1, hitArgs(z.def, owner));
          this.emit("zoneEnd", { zid: z.id });
          continue;
        }
        keep.push(z);
        continue;
      }
      if (z.tick) {
        z.tickT -= dt;
        if (z.tickT <= 0) {
          z.tickT += z.tick;
          if (owner && !z.noDmg) this.areaHit(owner, z.x, z.z, z.r, hitArgs(z.def, owner, { knock: 0, up: 0 }), 6);
        }
      }
      if (z.life > 0) keep.push(z);
      else this.emit("zoneEnd", { zid: z.id });
    }
    this.zones = keep;
  };

  // Für Netz-Duelle: Aktion des anderen Spielers nur zeigen (kein Schaden)
  Sim.prototype.replay = function (f, kind, key, x, z, face, tx, tz) {
    if (!f || f.ko) return;
    f.x = x;
    f.z = z;
    f.face = face;
    var saveStun = f.stunT;
    var saveFreeze = f.freezeT;
    f.stunT = 0;
    f.freezeT = 0;
    f.act = null;
    f.dashT = 0;
    f.m1Cd = 0;
    if (key && f.cds[key] !== undefined) f.cds[key] = 0;
    if (kind === "m1") {
      var ci = Math.max(0, Math.min(3, key | 0));
      f.combo = (ci + 3) % 4;
      f.comboT = ci > 0 ? 1 : 0;
    }
    var ok = kind === "m1" ? this.startM1(f) : this.startSkill(f, key);
    if (ok && f.act) {
      f.act.visual = true;
      f.face = face;
      if (tx !== undefined && tx !== null) {
        f.act.tx = tx;
        f.act.tz = tz;
      }
    }
    f.stunT = saveStun;
    f.freezeT = saveFreeze;
  };

  // ------------------------------------------------------------------
  // Hilfen für Anzeige
  // ------------------------------------------------------------------
  Cb.skillDef = function (powerId, key) {
    var p = Cb.power(powerId);
    for (var i = 0; i < p.Skills.length; i++) if (p.Skills[i].Key === key) return p.Skills[i];
    return null;
  };
  Cb.describeSkill = function (s) {
    var parts = [];
    if (s.Dmg) parts.push(Math.round(s.Dmg * (s.Hits || s.Count || 1) + (s.Final ? s.Final.Dmg : 0)) + " Schaden");
    if (s.Freeze) parts.push("friert ein");
    if (s.Slow) parts.push("verlangsamt");
    if (s.Pull) parts.push("zieht heran");
    if (s.Shield) parts.push(s.Shield + " Schild");
    if (s.Up) parts.push("schleudert hoch");
    parts.push(s.Cd + " s Abklingzeit");
    return parts.join(" · ");
  };

  // Spiel-Hooks: Speicherdaten
  var g = IM.Game;
  if (g) {
    var prev = g.sanitizeExtra;
    g.sanitizeExtra = function (raw, d) {
      if (prev) prev(raw, d);
      Cb.sanitize(raw, d);
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
