/*
  Config
  ======
  Zentrale Zahlen des Spiels. Zeiten in Sekunden, Farben als CSS-Farben.
  Schichten, Erze, Hacken und Rucksäcke stehen in graben.js.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});

  function rgb(r, g, b) {
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  var C = {};

  // ------------------------------------------------------------------
  // Allgemein
  // ------------------------------------------------------------------
  C.StartingCash = 50;
  C.CurrencySymbol = "$";

  // ------------------------------------------------------------------
  // Helfer (heißen im Spielstand noch "Managers")
  // ------------------------------------------------------------------
  C.Managers = {
    MaxOwned: 600,
    Rarities: [
      { Id: "Common", Name: "Gewöhnlich", Weight: 55, Color: rgb(170, 178, 189) },
      { Id: "Rare", Name: "Selten", Weight: 28, Color: rgb(70, 160, 255) },
      { Id: "Epic", Name: "Episch", Weight: 12, Color: rgb(176, 92, 255) },
      { Id: "Legendary", Name: "Legendär", Weight: 4.5, Color: rgb(255, 184, 40) },
      { Id: "Mythic", Name: "Mythisch", Weight: 0.5, Color: rgb(255, 70, 140) },
    ],
    LuckyMultiplier: 2,
    Names: ["Gustav", "Helga", "Bruno", "Frieda", "Otto", "Greta", "Karl", "Ilse", "Heinz", "Erna", "Fritz", "Lotte", "Willi", "Hanna", "Kurt", "Rosi", "Egon", "Trude", "Paul", "Mia"],
  };

  // Farben der Helfer (von selten nach häufig - so wird gewürfelt)
  C.Mutations = [
    { Id: "Rainbow", Name: "Regenbogen", Icon: "🌈", Chance: 1 / 1500, Mult: 3, Color: rgb(255, 80, 200) },
    { Id: "Galaxy", Name: "Galaxie", Icon: "🌌", Chance: 1 / 600, Mult: 2.5, Color: rgb(90, 40, 170) },
    { Id: "Lava", Name: "Lava", Icon: "🌋", Chance: 1 / 250, Mult: 2, Color: rgb(255, 90, 20) },
    { Id: "Diamond", Name: "Diamant", Icon: "💎", Chance: 1 / 80, Mult: 1.5, Color: rgb(120, 230, 255) },
    { Id: "Gold", Name: "Gold", Icon: "🥇", Chance: 1 / 25, Mult: 1.25, Color: rgb(255, 200, 40) },
  ];

  // Glück: seltenere Helfer, und Erze zählen öfter doppelt
  C.Luck = { Levels: [2, 4, 8, 16, 32, 64], Durations: [5 * 60, 15 * 60, 30 * 60, 60 * 60] };

  // ------------------------------------------------------------------
  // Neustart: geht, sobald man im Erdkern war. Jeder gibt für immer +100 % Verkaufspreis
  // ------------------------------------------------------------------
  C.Rebirth = { GemsBase: 10, GemsPer: 5, GemsMax: 40 };

  C.Offline = { MaxHours: 8, MaxHoursWithPass: 24, Efficiency: 1.0, MinSeconds: 60, DoubleGemCost: 10 };

  C.Gems = { PlaytimeInterval: 600, PlaytimeAmount: 2 };

  C.Daily = {
    StreakResetHours: 48,
    Rewards: [
      { Gems: 5, IncomeSeconds: 300, MinCash: 100 },
      { Gems: 5, IncomeSeconds: 600, MinCash: 250 },
      { Gems: 10, IncomeSeconds: 900, MinCash: 500 },
      { Gems: 10, IncomeSeconds: 1200, MinCash: 1000 },
      { Gems: 15, IncomeSeconds: 1800, MinCash: 2500 },
      { Gems: 20, IncomeSeconds: 2700, MinCash: 5000 },
      { Gems: 40, IncomeSeconds: 3600, MinCash: 10000 },
    ],
  };

  C.Events = {
    Enabled: true,
    MinInterval: 900,
    MaxInterval: 1800,
    List: [
      { Id: "GoldRush", Name: "GOLDRAUSCH!", Description: "Alle Erze sind doppelt so viel wert", Duration: 90, CashMultiplier: 2, SpeedMultiplier: 1 },
      { Id: "Frenzy", Name: "GRABFIEBER!", Description: "Du gräbst doppelt so schnell", Duration: 90, CashMultiplier: 1, SpeedMultiplier: 2 },
    ],
  };

  // ------------------------------------------------------------------
  // Shop (nur Gem-Items - Robux gibt es im Browser nicht)
  // ------------------------------------------------------------------
  C.Shop = {
    MaxBoostSeconds: 24 * 3600,
    GemItems: [
      { Id: "Cash2x", Pic: "shGeld", Name: "2x Geld", Description: "Doppeltes Geld, 15 Min", Icon: "💰", Cost: 25, Boost: "Cash", Duration: 900 },
      { Id: "Speed2x", Pic: "shTempo", Name: "2x Tempo", Description: "Doppelt so schnell graben, 15 Min", Icon: "⚡", Cost: 25, Boost: "Speed", Duration: 900 },
      { Id: "CashCase", Pic: "shKoffer", Name: "Geldkoffer", Description: "Geld für 30 Min sofort", Icon: "💼", Cost: 30, InstantIncomeSeconds: 1800 },
      { Id: "Luck2x", Pic: "shGlueck", Name: "2x Glück", Description: "Doppelte Erze und bessere Helfer, 15 Min", Icon: "🍀", Cost: 35, Luck: 2, Duration: 900 },
      { Id: "Spin", Pic: "shRad", Name: "Extra-Dreh", Description: "Einmal am Glücksrad", Icon: "🎡", Cost: 15, Spins: 1 },
    ],
    // Gamepässe: im Browser nur über das Admin-Menü vergebbar
    Passes: [
      { Id: "DoubleCash", Name: "2x Geld", Description: "Für immer doppeltes Einkommen", Icon: "💰" },
      { Id: "LongOffline", Name: "Nachtschicht", Description: "Deine Helfer arbeiten 24 statt 8 Stunden ohne dich", Icon: "🌙" },
      { Id: "LuckyManagers", Name: "Glücks-Helfer", Description: "2x Chance auf seltene Helfer", Icon: "🍀" },
    ],
  };

  // ------------------------------------------------------------------
  // Pets & Eier
  // ------------------------------------------------------------------
  C.Pets = {
    BaseSlots: 3,
    CashSlotCosts: [50e3, 5e6],
    ExtraSlots: 5, // im Roblox-Spiel per Robux, hier nur per Admin
    MaxSlots: 10,
    MaxOwned: 100,
    MultiOpen: [1, 3],
    AnnounceBelow: 0, // im Browser zeigt die Schlüpf-Animation das Pet (kein Extra-Hinweis)
    Rarities: [
      { Id: "Common", Name: "Gewöhnlich", Color: rgb(180, 190, 205) },
      { Id: "Uncommon", Name: "Ungewöhnlich", Color: rgb(60, 230, 90) },
      { Id: "Rare", Name: "Selten", Color: rgb(40, 160, 255) },
      { Id: "Epic", Name: "Episch", Color: rgb(190, 70, 255) },
      { Id: "Legendary", Name: "Legendär", Color: rgb(255, 190, 0) },
      { Id: "Mythic", Name: "Mythisch", Color: rgb(255, 50, 130) },
      { Id: "Secret", Name: "Geheim", Color: rgb(0, 255, 230) },
    ],
    List: [
      { Id: "Hamster", Name: "Hamster", Icon: "🐹", Rarity: "Common", Multiplier: 1.1 },
      { Id: "Bunny", Name: "Hase", Icon: "🐰", Rarity: "Uncommon", Multiplier: 1.2 },
      { Id: "Fox", Name: "Fuchs", Icon: "🦊", Rarity: "Rare", Multiplier: 1.35 },
      { Id: "Owl", Name: "Eule", Icon: "🦉", Rarity: "Epic", Multiplier: 1.6 },
      { Id: "GoldHedgehog", Name: "Gold-Igel", Icon: "🦔", Rarity: "Legendary", Multiplier: 2.5 },
      { Id: "Penguin", Name: "Pinguin", Icon: "🐧", Rarity: "Common", Multiplier: 1.3 },
      { Id: "Frog", Name: "Frosch", Icon: "🐸", Rarity: "Uncommon", Multiplier: 1.5 },
      { Id: "Koala", Name: "Koala", Icon: "🐨", Rarity: "Rare", Multiplier: 1.8 },
      { Id: "Unicorn", Name: "Einhorn", Icon: "🦄", Rarity: "Epic", Multiplier: 2.5 },
      { Id: "CrystalDragon", Name: "Kristall-Drache", Icon: "🐉", Rarity: "Legendary", Multiplier: 4 },
      { Id: "Salamander", Name: "Salamander", Icon: "🦎", Rarity: "Common", Multiplier: 1.6 },
      { Id: "Scorpion", Name: "Skorpion", Icon: "🦂", Rarity: "Uncommon", Multiplier: 2 },
      { Id: "LavaCrab", Name: "Lava-Krabbe", Icon: "🦀", Rarity: "Rare", Multiplier: 2.5 },
      { Id: "TRex", Name: "T-Rex", Icon: "🦖", Rarity: "Epic", Multiplier: 3.5 },
      { Id: "LavaDragon", Name: "Lava-Drache", Icon: "🐲", Rarity: "Legendary", Multiplier: 6 },
      { Id: "MagmaGolem", Name: "Magma-Golem", Icon: "🗿", Rarity: "Mythic", Multiplier: 10 },
      { Id: "Goldfish", Name: "Goldfisch", Icon: "🐠", Rarity: "Common", Multiplier: 2 },
      { Id: "Lion", Name: "Löwe", Icon: "🦁", Rarity: "Uncommon", Multiplier: 2.5 },
      { Id: "Tiger", Name: "Tiger", Icon: "🐯", Rarity: "Rare", Multiplier: 3 },
      { Id: "Peacock", Name: "Pfau", Icon: "🦚", Rarity: "Epic", Multiplier: 4.5 },
      { Id: "GoldMonkey", Name: "Gold-Affe", Icon: "🐵", Rarity: "Legendary", Multiplier: 7 },
      { Id: "GoldGriffin", Name: "Gold-Greif", Icon: "🦅", Rarity: "Mythic", Multiplier: 12 },
      { Id: "Alien", Name: "Alien", Icon: "👽", Rarity: "Common", Multiplier: 3 },
      { Id: "SpaceOctopus", Name: "Weltraum-Krake", Icon: "🐙", Rarity: "Uncommon", Multiplier: 4 },
      { Id: "StarWhale", Name: "Sternen-Wal", Icon: "🐳", Rarity: "Rare", Multiplier: 5.5 },
      { Id: "Robot", Name: "Robo-Kumpel", Icon: "🤖", Rarity: "Epic", Multiplier: 8 },
      { Id: "StarShark", Name: "Sternen-Hai", Icon: "🦈", Rarity: "Legendary", Multiplier: 15 },
      { Id: "BlackHole", Name: "Schwarzes Loch", Icon: "🌌", Rarity: "Mythic", Multiplier: 30 },
      { Id: "PrimeCrystal", Name: "Ur-Kristall", Icon: "💠", Rarity: "Secret", Multiplier: 100 },
      { Id: "RainbowCat", Name: "Regenbogen-Katze", Icon: "🐱", Rarity: "Common", Multiplier: 5 },
      { Id: "Butterfly", Name: "Schmetterling", Icon: "🦋", Rarity: "Uncommon", Multiplier: 7 },
      { Id: "Flamingo", Name: "Flamingo", Icon: "🦩", Rarity: "Rare", Multiplier: 10 },
      { Id: "NeonParrot", Name: "Neon-Papagei", Icon: "🦜", Rarity: "Epic", Multiplier: 15 },
      { Id: "MagicBat", Name: "Zauber-Fledermaus", Icon: "🦇", Rarity: "Legendary", Multiplier: 25 },
      { Id: "RainbowGhost", Name: "Regenbogen-Geist", Icon: "👻", Rarity: "Mythic", Multiplier: 50 },
      { Id: "CosmoKraken", Name: "Kosmo-Krake", Icon: "🦑", Rarity: "Secret", Multiplier: 150 },
      { Id: "DivineChicken", Name: "Göttliches Huhn", Icon: "🐔", Rarity: "Secret", Multiplier: 777 },
    ],
  };

  C.Eggs = [
    {
      Id: "Dirt", Name: "Erd-Ei", Icon: "🥚", Color: rgb(196, 140, 80), Currency: "Cash", BaseCost: 400,
      Chances: [{ Pet: "Hamster", Chance: 60 }, { Pet: "Bunny", Chance: 28 }, { Pet: "Fox", Chance: 9 }, { Pet: "Owl", Chance: 2 }, { Pet: "GoldHedgehog", Chance: 1 }],
    },
    {
      Id: "Crystal", Name: "Kristall-Ei", Icon: "🥚", Color: rgb(80, 220, 255), Currency: "Cash", BaseCost: 25e3,
      Chances: [{ Pet: "Penguin", Chance: 55 }, { Pet: "Frog", Chance: 30 }, { Pet: "Koala", Chance: 11 }, { Pet: "Unicorn", Chance: 3 }, { Pet: "CrystalDragon", Chance: 1 }],
    },
    {
      Id: "Magma", Name: "Magma-Ei", Icon: "🥚", Color: rgb(255, 90, 30), Currency: "Cash", BaseCost: 2e6,
      Chances: [{ Pet: "Salamander", Chance: 55 }, { Pet: "Scorpion", Chance: 30 }, { Pet: "LavaCrab", Chance: 10.5 }, { Pet: "TRex", Chance: 3 }, { Pet: "LavaDragon", Chance: 1 }, { Pet: "MagmaGolem", Chance: 0.5 }],
    },
    {
      Id: "Gold", Name: "Gold-Ei", Icon: "🥚", Color: rgb(255, 205, 0), Currency: "Gems", BaseCost: 50,
      Chances: [{ Pet: "Goldfish", Chance: 50 }, { Pet: "Lion", Chance: 32 }, { Pet: "Tiger", Chance: 13.5 }, { Pet: "Peacock", Chance: 3 }, { Pet: "GoldMonkey", Chance: 1 }, { Pet: "GoldGriffin", Chance: 0.5 }],
    },
    {
      Id: "Galaxy", Name: "Galaxie-Ei", Icon: "🥚", Color: rgb(110, 60, 255), Currency: "Gems", BaseCost: 150,
      Chances: [{ Pet: "Alien", Chance: 50 }, { Pet: "SpaceOctopus", Chance: 32 }, { Pet: "StarWhale", Chance: 13.488 }, { Pet: "Robot", Chance: 3 }, { Pet: "StarShark", Chance: 1 }, { Pet: "BlackHole", Chance: 0.5 }, { Pet: "PrimeCrystal", Chance: 0.012 }],
    },
    {
      Id: "Rainbow", Name: "Regenbogen-Ei", Icon: "🥚", Color: rgb(255, 60, 200), Currency: "Gems", BaseCost: 400,
      Chances: [{ Pet: "RainbowCat", Chance: 50 }, { Pet: "Butterfly", Chance: 32 }, { Pet: "Flamingo", Chance: 13.4 }, { Pet: "NeonParrot", Chance: 3 }, { Pet: "MagicBat", Chance: 1 }, { Pet: "RainbowGhost", Chance: 0.5 }, { Pet: "CosmoKraken", Chance: 0.088 }, { Pet: "DivineChicken", Chance: 0.012 }],
    },
  ];

  // ------------------------------------------------------------------
  // Admin (im Browser: Freischalten mit Schlüssel, siehe owner.js)
  // ------------------------------------------------------------------
  C.Admin = {
    OwnerName: "recher1001",
    // Öffentlicher Teil des Chef-Schlüssels (owner.js): er prüft Schlüssel und Befehle.
    // Der geheime Teil steht nirgends im Quelltext.
    OwnerKey: "a13ebb5529413056d499f602cc6c80fd1c514e5688a50cc02d13a9e401fc8109",
    Powers: [
      { Id: "MineTurbo", Name: "Turbo-Hacke", Icon: "🚀", Description: "3x schneller graben" },
      { Id: "GoldenTouch", Name: "Goldener Händler", Icon: "💰", Description: "3x Einkommen" },
    ],
    MineTurboMultiplier: 3,
    GoldenTouchMultiplier: 3,
  };

  // ------------------------------------------------------------------
  // Speichern / Welt
  // ------------------------------------------------------------------
  // ------------------------------------------------------------------
  // Fortschritt: Spieler-Level, Aufgaben, Schatztruhen, Glücksfunde
  // ------------------------------------------------------------------
  C.Progress = {
    QuestSlots: 3,
    LevelIncomeBonus: 0.02, // +2 % Geld pro Spieler-Level
    LevelGemsEvery: 5,
    LevelGems: 5,
    MaxLevel: 999,
    Xp: { Buy: 25, UnlockBase: 40, UnlockPer: 20, Manager: 15, Egg: 8, Chest: 30, QuestBase: 40, QuestPerLevel: 4 },
    Chest: {
      FirstDelay: 35,
      MinInterval: 200,
      MaxInterval: 320,
      Lifetime: 120,
      Spots: 8,
      Kinds: [
        { Id: "Wood", Name: "Holztruhe", Weight: 80, Seconds: 60, Min: 30, Xp: 30, Color: rgb(176, 110, 52) },
        { Id: "Gold", Name: "Goldtruhe", Weight: 17, Seconds: 180, Min: 90, Xp: 60, Color: rgb(255, 196, 40), Boost: "Cash", BoostSeconds: 120 },
        { Id: "Diamond", Name: "Diamanttruhe", Weight: 3, Seconds: 400, Min: 300, Xp: 120, Gems: 5, Color: rgb(110, 230, 255), Boost: "Speed", BoostSeconds: 180 },
      ],
    },
  };

  C.Data = {
    StorageKey: "IdleMiner_Web_v1",
    AutosaveInterval: 10,
  };
  C.World = { TickInterval: 0.1 };

  // Nachbarn, Freunde-Bonus und Weltboss
  C.Raid = {
    RefreshSeconds: 20 * 60, // andere Helfer bei den Nachbarn
    PartyBonus: 0.1, // je Mitspieler online
    PartyBonusMax: 0.5,
  };
  C.Boss = {
    // Boss, Meteorit (meteor.js) und Goldhuhn (fun3d.js) wechseln sich ab: alle 5 Minuten eins
    Period: 900,
    Open: 240, // so lange bleibt er
    BaseHp: 1500,
    HpPerPlayer: 900,
    ReviveSeconds: 4,
  };

  IM.Config = C;
})(typeof window !== "undefined" ? window : globalThis);
