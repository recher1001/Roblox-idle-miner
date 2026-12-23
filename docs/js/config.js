/*
  Config (Port von src/shared/Config.luau)
  ========================================
  Zentrale Balancing-Datei. ALLE Spielwerte stehen hier - exakt wie im
  Roblox-Spiel. Zeiten in Sekunden, Farben als CSS-Farben.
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
  C.MinCycleDuration = 0.6;

  // ------------------------------------------------------------------
  // Schächte 1-10 (handgemacht)
  // ------------------------------------------------------------------
  C.Shafts = [
    { Name: "Kohleflöz", Ore: "Kohle", OreColor: rgb(45, 45, 50), RockColor: rgb(96, 84, 74), UnlockCost: 0, BaseYield: 8, BaseCycle: 4 },
    { Name: "Kupferader", Ore: "Kupfer", OreColor: rgb(214, 120, 64), RockColor: rgb(104, 82, 70), UnlockCost: 300, BaseYield: 60, BaseCycle: 4.5 },
    { Name: "Eisengrube", Ore: "Eisen", OreColor: rgb(176, 170, 165), RockColor: rgb(90, 86, 84), UnlockCost: 7500, BaseYield: 700, BaseCycle: 5 },
    { Name: "Silberstollen", Ore: "Silber", OreColor: rgb(220, 228, 235), RockColor: rgb(78, 82, 92), UnlockCost: 150e3, BaseYield: 8e3, BaseCycle: 5.5 },
    { Name: "Goldader", Ore: "Gold", OreColor: rgb(255, 200, 40), RockColor: rgb(98, 78, 58), UnlockCost: 4e6, BaseYield: 95e3, BaseCycle: 6 },
    { Name: "Smaragdhöhle", Ore: "Smaragd", OreColor: rgb(40, 210, 110), RockColor: rgb(60, 78, 70), UnlockCost: 150e6, BaseYield: 1.1e6, BaseCycle: 6.5 },
    { Name: "Rubinkammer", Ore: "Rubin", OreColor: rgb(230, 40, 70), RockColor: rgb(84, 58, 62), UnlockCost: 6e9, BaseYield: 13e6, BaseCycle: 7 },
    { Name: "Saphirgrotte", Ore: "Saphir", OreColor: rgb(50, 110, 255), RockColor: rgb(56, 62, 92), UnlockCost: 300e9, BaseYield: 160e6, BaseCycle: 7.5 },
    { Name: "Diamantmine", Ore: "Diamant", OreColor: rgb(170, 245, 255), RockColor: rgb(64, 72, 86), UnlockCost: 15e12, BaseYield: 2e9, BaseCycle: 8 },
    { Name: "Mythrilkern", Ore: "Mythril", OreColor: rgb(190, 90, 255), RockColor: rgb(58, 44, 78), UnlockCost: 800e12, BaseYield: 25e9, BaseCycle: 8.5 },
  ];

  // Ab Ebene 11 automatisch erzeugt (bis ShaftCount)
  C.ShaftCount = 500;
  C.ShaftGen = {
    YieldGrowth: 11,
    UnlockGrowth: 12,
    CycleBase: 8.5,
    CyclePerLevel: 0.004,
    CycleMax: 12,
    SectionSize: 10,
    Ores: [
      { Name: "Kohle", Color: rgb(60, 60, 70) },
      { Name: "Kupfer", Color: rgb(255, 120, 40) },
      { Name: "Eisen", Color: rgb(190, 190, 200) },
      { Name: "Silber", Color: rgb(230, 240, 255) },
      { Name: "Gold", Color: rgb(255, 210, 0) },
      { Name: "Smaragd", Color: rgb(0, 230, 110) },
      { Name: "Rubin", Color: rgb(255, 20, 70) },
      { Name: "Saphir", Color: rgb(30, 110, 255) },
      { Name: "Diamant", Color: rgb(140, 250, 255) },
      { Name: "Mythril", Color: rgb(190, 80, 255) },
      { Name: "Obsidian", Color: rgb(90, 40, 140) },
      { Name: "Amethyst", Color: rgb(200, 90, 255) },
      { Name: "Topas", Color: rgb(255, 170, 30) },
      { Name: "Jade", Color: rgb(40, 220, 150) },
      { Name: "Platin", Color: rgb(225, 230, 250) },
      { Name: "Titan", Color: rgb(120, 180, 230) },
      { Name: "Opal", Color: rgb(255, 160, 230) },
      { Name: "Bernstein", Color: rgb(255, 140, 0) },
      { Name: "Kristall", Color: rgb(120, 255, 255) },
      { Name: "Meteorit", Color: rgb(255, 90, 40) },
      { Name: "Plasma", Color: rgb(255, 40, 220) },
      { Name: "Sternenstaub", Color: rgb(255, 245, 120) },
      { Name: "Void", Color: rgb(140, 0, 255) },
      { Name: "Chrono", Color: rgb(0, 255, 190) },
      { Name: "Kosmos", Color: rgb(60, 140, 255) },
    ],
  };

  // ------------------------------------------------------------------
  // Upgrade-Tracks
  // ------------------------------------------------------------------
  C.Tracks = {
    Shaft: [
      { Id: "Speed", Name: "Abbautempo", Description: "Kumpel graben schneller", Icon: "⚡", MaxLevel: 100, CostFactor: 3, Growth: 1.16, PerLevel: 0.05 },
      { Id: "Value", Name: "Erzwert", Description: "Mehr Geld pro Abbau", Icon: "💎", MaxLevel: 800, CostFactor: 2, Growth: 1.13, PerLevel: 0.25, MilestoneEvery: 25, MilestoneMultiplier: 2 },
      { Id: "Capacity", Name: "Lagerplatz", Description: "Mehr Erz im Schachtlager", Icon: "📦", MaxLevel: 300, CostFactor: 1.5, Growth: 1.12, PerLevel: 2, BaseCycles: 10 },
    ],
    Elevator: [
      { Id: "Speed", Name: "Aufzugstempo", Description: "Aufzug fährt schneller", Icon: "⚡", MaxLevel: 100, BaseCost: 60, Growth: 1.22, PerLevel: 0.06 },
      { Id: "Capacity", Name: "Ladekapazität", Description: "Mehr Erz pro Fahrt", Icon: "📦", MaxLevel: 1500, BaseCost: 40, Growth: 1.17, BaseLoad: 40, LoadGrowth: 1.15 },
    ],
    Warehouse: [
      { Id: "Speed", Name: "Transporttempo", Description: "Transporter laufen schneller", Icon: "⚡", MaxLevel: 100, BaseCost: 60, Growth: 1.22, PerLevel: 0.06 },
      { Id: "Capacity", Name: "Transportmenge", Description: "Mehr Erz pro Verkauf", Icon: "📦", MaxLevel: 1500, BaseCost: 40, Growth: 1.17, BaseLoad: 35, LoadGrowth: 1.15 },
      { Id: "Value", Name: "Verkaufspreis", Description: "Höherer Preis beim Händler", Icon: "💰", MaxLevel: 500, BaseCost: 150, Growth: 1.2, PerLevel: 0.04, MilestoneEvery: 50, MilestoneMultiplier: 1.5 },
    ],
  };

  C.Elevator = { BaseTrip: 3, PerShaftTrip: 0.8, TripShaftCap: 10, DepthExponent: 0.85 };
  C.Warehouse = { BaseCycle: 3.5 };
  C.BuyAmounts = [1, 10, -1];

  // ------------------------------------------------------------------
  // Manager
  // ------------------------------------------------------------------
  C.Managers = {
    HireBaseCost: { Shaft: 50, Elevator: 60, Warehouse: 60 },
    HireCostGrowth: 3.5,
    MaxOwned: 600,
    Rarities: [
      { Id: "Common", Name: "Gewöhnlich", Weight: 55, Color: rgb(170, 178, 189), PassiveSpeed: 1.0, AbilityMultiplier: 2, AbilityDuration: 30, AbilityCooldown: 240, Discount: 0.2 },
      { Id: "Rare", Name: "Selten", Weight: 28, Color: rgb(70, 160, 255), PassiveSpeed: 1.1, AbilityMultiplier: 2.5, AbilityDuration: 45, AbilityCooldown: 220, Discount: 0.3 },
      { Id: "Epic", Name: "Episch", Weight: 12, Color: rgb(176, 92, 255), PassiveSpeed: 1.2, AbilityMultiplier: 3, AbilityDuration: 60, AbilityCooldown: 200, Discount: 0.4 },
      { Id: "Legendary", Name: "Legendär", Weight: 4.5, Color: rgb(255, 184, 40), PassiveSpeed: 1.35, AbilityMultiplier: 4, AbilityDuration: 75, AbilityCooldown: 180, Discount: 0.5 },
      { Id: "Mythic", Name: "Mythisch", Weight: 0.5, Color: rgb(255, 70, 140), PassiveSpeed: 1.6, AbilityMultiplier: 6, AbilityDuration: 90, AbilityCooldown: 150, Discount: 0.65 },
      // Brainrot-Seltenheiten: NIE aus normalen Würfen (Gewicht 0)
      { Id: "BrainrotGod", Name: "Brainrot-Gott", Weight: 0, Color: rgb(255, 215, 60), PassiveSpeed: 2.5, AbilityMultiplier: 10, AbilityDuration: 120, AbilityCooldown: 120, Discount: 0.8 },
      { Id: "Secret", Name: "Geheim", Weight: 0, Color: rgb(0, 255, 200), PassiveSpeed: 4, AbilityMultiplier: 20, AbilityDuration: 150, AbilityCooldown: 90, Discount: 0.9 },
      { Id: "OG", Name: "OG", Weight: 0, Color: rgb(255, 50, 80), PassiveSpeed: 6, AbilityMultiplier: 40, AbilityDuration: 180, AbilityCooldown: 60, Discount: 0.95 },
    ],
    LuckyMultiplier: 2,
    AbilitiesByArea: {
      Shaft: ["Speed", "Value", "Discount"],
      Elevator: ["Speed", "Capacity", "Discount"],
      Warehouse: ["Speed", "Capacity", "Discount"],
    },
    Abilities: {
      Speed: { Id: "Speed", Name: "Turbo", Icon: "⚡", Description: "Arbeiter %s schneller" },
      Value: { Id: "Value", Name: "Goldader", Icon: "💎", Description: "Erzwert %s" },
      Capacity: { Id: "Capacity", Name: "Schwerlast", Icon: "📦", Description: "Ladung %s" },
      Discount: { Id: "Discount", Name: "Sparfuchs", Icon: "🏷️", Description: "Upgrades %s günstiger" },
    },
    Names: ["Gustav", "Helga", "Bruno", "Frieda", "Otto", "Greta", "Karl", "Ilse", "Heinz", "Erna", "Fritz", "Lotte", "Willi", "Hanna", "Kurt", "Rosi", "Egon", "Trude", "Paul", "Mia"],
  };

  // Manager-Laufband
  C.ManagerMarket = {
    SpawnInterval: 5,
    TravelTime: 76, // Sekunden über das ganze Laufband (belt3d.js: 2,67 Einheiten pro Sekunde)
    MaxActive: 24,
    RarityPrice: { Common: 1, Rare: 2.5, Epic: 6, Legendary: 15, Mythic: 50, BrainrotGod: 400, Secret: 5000, OG: 50000 },
    AreaWeights: { Shaft: 6, Elevator: 2, Warehouse: 2 },
  };

  // Mutationen (von selten nach häufig - so wird gewürfelt)
  C.Mutations = [
    { Id: "Rainbow", Name: "Regenbogen", Icon: "🌈", Chance: 1 / 1500, Mult: 10, Color: rgb(255, 80, 200) },
    { Id: "Galaxy", Name: "Galaxie", Icon: "🌌", Chance: 1 / 600, Mult: 5, Color: rgb(90, 40, 170) },
    { Id: "Lava", Name: "Lava", Icon: "🌋", Chance: 1 / 250, Mult: 3, Color: rgb(255, 90, 20) },
    { Id: "Diamond", Name: "Diamant", Icon: "💎", Chance: 1 / 80, Mult: 1.5, Color: rgb(120, 230, 255) },
    { Id: "Gold", Name: "Gold", Icon: "🥇", Chance: 1 / 25, Mult: 1.25, Color: rgb(255, 200, 40) },
  ];

  // Brainrot-Manager
  C.Brainrots = {
    TierChance: { BrainrotGod: 1 / 3000, Secret: 1 / 60000, OG: 1 / 1000000 },
    LuckLevels: [2, 4, 8, 16, 32, 64],
    LuckDurations: [5 * 60, 15 * 60, 30 * 60, 60 * 60],
    List: [
      { Id: "Tralalero", Name: "Tralalero Tralala", Icon: "🦈", Rarity: "BrainrotGod", Weight: 10, Income: 0.5, Color: rgb(70, 150, 255) },
      { Id: "Bombardiro", Name: "Bombardiro Crocodilo", Icon: "🐊", Rarity: "BrainrotGod", Weight: 10, Income: 0.5, Color: rgb(80, 170, 60) },
      { Id: "TungSahur", Name: "Tung Tung Sahur", Icon: "🪵", Rarity: "BrainrotGod", Weight: 10, Income: 0.6, Color: rgb(170, 120, 70) },
      { Id: "Cappuccino", Name: "Cappuccino Assassino", Icon: "☕", Rarity: "BrainrotGod", Weight: 8, Income: 0.75, Color: rgb(140, 90, 50) },
      { Id: "Patapim", Name: "Brr Brr Patapim", Icon: "🌳", Rarity: "BrainrotGod", Weight: 8, Income: 0.75, Color: rgb(60, 140, 60) },
      { Id: "Bananini", Name: "Chimpanzini Bananini", Icon: "🐒", Rarity: "BrainrotGod", Weight: 6, Income: 1, Color: rgb(255, 220, 60) },
      { Id: "Ballerina", Name: "Ballerina Cappuccina", Icon: "🩰", Rarity: "BrainrotGod", Weight: 6, Income: 1, Color: rgb(255, 150, 200) },
      { Id: "Cocofanto", Name: "Cocofanto Elefanto", Icon: "🥥", Rarity: "BrainrotGod", Weight: 4, Income: 1.5, Color: rgb(150, 110, 80) },
      { Id: "VaccaSaturno", Name: "La Vacca Saturno Saturnita", Icon: "🐄", Rarity: "Secret", Weight: 10, Income: 3, Color: rgb(230, 200, 140) },
      { Id: "Graipuss", Name: "Graipuss Medussi", Icon: "🍇", Rarity: "Secret", Weight: 8, Income: 3.5, Color: rgb(150, 70, 200) },
      { Id: "Tralaleritos", Name: "Los Tralaleritos", Icon: "🦈", Rarity: "Secret", Weight: 8, Income: 4, Color: rgb(40, 110, 230) },
      { Id: "Nuclearo", Name: "Nuclearo Dinossauro", Icon: "🦖", Rarity: "Secret", Weight: 5, Income: 5, Color: rgb(120, 255, 80) },
      { Id: "Combinasion", Name: "La Grande Combinasion", Icon: "🎰", Rarity: "Secret", Weight: 4, Income: 6, Color: rgb(255, 90, 90) },
      { Id: "DragonCannelloni", Name: "Dragon Cannelloni", Icon: "🐉", Rarity: "Secret", Weight: 2, Income: 10, Color: rgb(255, 80, 30) },
      { Id: "StrawberryElephant", Name: "Strawberry Elephant", Icon: "🍓", Rarity: "OG", Weight: 1, Income: 25, Color: rgb(255, 60, 110) },
    ],
  };

  // ------------------------------------------------------------------
  // Rebirth
  // ------------------------------------------------------------------
  C.Rebirth = {
    MinRunCash: 1e6,
    PointsScale: 10,
    PointsPower: 2.6,
    IncomeFactor: 10,
    PriceFactor: 8,
    CostGrowth: 25,
    MaxScaledRebirths: 250,
    GemsBase: 5,
    GemsPerSqrtPoint: 0.5,
    GemsMax: 40,
  };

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
    MinInterval: 600,
    MaxInterval: 1200,
    List: [
      { Id: "GoldRush", Name: "GOLDRAUSCH!", Description: "2x Einkommen für alle", Duration: 90, CashMultiplier: 2, SpeedMultiplier: 1 },
      { Id: "Frenzy", Name: "ARBEITSFIEBER!", Description: "Alle Arbeiter 2x schneller", Duration: 90, CashMultiplier: 1, SpeedMultiplier: 2 },
    ],
  };

  // ------------------------------------------------------------------
  // Shop (nur Gem-Items - Robux gibt es im Browser nicht)
  // ------------------------------------------------------------------
  C.Shop = {
    MaxBoostSeconds: 24 * 3600,
    GemItems: [
      { Id: "Cash2x", Pic: "shGeld", Name: "2x Geld", Description: "Doppeltes Geld, 15 Min", Icon: "💰", Cost: 25, Boost: "Cash", Duration: 900 },
      { Id: "Speed2x", Pic: "shTempo", Name: "2x Tempo", Description: "Alle doppelt so schnell, 15 Min", Icon: "⚡", Cost: 25, Boost: "Speed", Duration: 900 },
      { Id: "CashCase", Pic: "shKoffer", Name: "Geldkoffer", Description: "Geld für 30 Min sofort", Icon: "💼", Cost: 30, InstantIncomeSeconds: 1800 },
      { Id: "Luck2x", Pic: "shGlueck", Name: "2x Glück", Description: "Bessere Manager, 15 Min", Icon: "🍀", Cost: 35, Luck: 2, Duration: 900 },
      { Id: "Spin", Pic: "shRad", Name: "Extra-Dreh", Description: "Einmal am Glücksrad", Icon: "🎡", Cost: 15, Spins: 1 },
      { Id: "Pick3", Pic: "shPick", Name: "3 Dietriche", Description: "3 Extra-Versuche beim Klauen", Icon: "🗝️", Cost: 20, Item: "pick", Count: 3, Raid: true },
      { Id: "Smoke2", Pic: "shSmoke", Name: "2 Rauchbomben", Description: "Wache hat weniger Leben", Icon: "💨", Cost: 20, Item: "smoke", Count: 2, Raid: true },
      { Id: "Seal", Pic: "shSeal", Name: "Schutzsiegel", Description: "15 Min Schutz vor Dieben", Icon: "🛡️", Cost: 25, Item: "seal", Count: 1, Raid: true },
    ],
    // Gamepässe: im Browser nur über das Admin-Menü vergebbar
    Passes: [
      { Id: "DoubleCash", Name: "2x Geld", Description: "Für immer doppeltes Einkommen", Icon: "💰" },
      { Id: "LongOffline", Name: "Nachtschicht", Description: "24h statt 8h Offline-Einnahmen", Icon: "🌙" },
      { Id: "LuckyManagers", Name: "Glücks-Manager", Description: "2x Chance auf seltene Manager", Icon: "🍀" },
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
      Id: "Dirt", Name: "Erd-Ei", Icon: "🥚", Color: rgb(196, 140, 80), Currency: "Cash", BaseCost: 400, DepthFactor: 0.5,
      Chances: [{ Pet: "Hamster", Chance: 60 }, { Pet: "Bunny", Chance: 28 }, { Pet: "Fox", Chance: 9 }, { Pet: "Owl", Chance: 2 }, { Pet: "GoldHedgehog", Chance: 1 }],
    },
    {
      Id: "Crystal", Name: "Kristall-Ei", Icon: "🥚", Color: rgb(80, 220, 255), Currency: "Cash", BaseCost: 25e3, DepthFactor: 3,
      Chances: [{ Pet: "Penguin", Chance: 55 }, { Pet: "Frog", Chance: 30 }, { Pet: "Koala", Chance: 11 }, { Pet: "Unicorn", Chance: 3 }, { Pet: "CrystalDragon", Chance: 1 }],
    },
    {
      Id: "Magma", Name: "Magma-Ei", Icon: "🥚", Color: rgb(255, 90, 30), Currency: "Cash", BaseCost: 2e6, DepthFactor: 20,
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
  // Admin (im Browser: Einzelspieler, Freischalten per Code)
  // ------------------------------------------------------------------
  C.Admin = {
    OwnerName: "recher1001",
    // Code zum Freischalten des Admin-Menüs (Einstellungen -> Admin).
    // Achtung: Auf einer statischen Webseite kann jeder den Quelltext lesen.
    Code: "314159",
    // Öffentlicher Teil des Chef-Schlüssels (owner.js): nur damit unterschriebene Befehle
    // wirken bei anderen Spielern. Der geheime Teil steht nirgends im Quelltext.
    OwnerKey: "a13ebb5529413056d499f602cc6c80fd1c514e5688a50cc02d13a9e401fc8109",
    Powers: [
      { Id: "MineTurbo", Name: "Turbo-Mine", Icon: "🚀", Description: "Alle Arbeiter 3x schneller" },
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
    LevelIncomeBonus: 0.02, // +2 % Einkommen pro Spieler-Level
    LevelGemsEvery: 5,
    LevelGems: 5,
    MaxLevel: 999,
    Xp: { Work: 1, UpgradeLevel: 2, UpgradeMax: 40, UnlockBase: 40, UnlockPer: 10, Manager: 15, Brainrot: 60, Egg: 8, Ability: 3, Chest: 30, QuestBase: 40, QuestPerLevel: 4, Lucky: 3 },
    LuckyChance: 0.03, // Glücksfund pro Abbau
    LuckyMult: 2,
    GemDropChance: 1 / 1500, // seltener Gem-Fund pro Abbau
    Chest: {
      FirstDelay: 35,
      MinInterval: 110,
      MaxInterval: 190,
      Lifetime: 120,
      Spots: 8,
      Kinds: [
        { Id: "Wood", Name: "Holztruhe", Weight: 80, Seconds: 90, Min: 150, Xp: 30, Color: rgb(176, 110, 52) },
        { Id: "Gold", Name: "Goldtruhe", Weight: 17, Seconds: 300, Min: 600, Xp: 60, Color: rgb(255, 196, 40), Boost: "Cash", BoostSeconds: 120 },
        { Id: "Diamond", Name: "Diamanttruhe", Weight: 3, Seconds: 600, Min: 2000, Xp: 120, Gems: 5, Color: rgb(110, 230, 255), Boost: "Speed", BoostSeconds: 180 },
      ],
    },
  };

  C.Data = {
    StorageKey: "IdleMiner_Web_v1",
    AdminKey: "IdleMiner_Web_Admin",
    AutosaveInterval: 10,
  };
  C.World = { TickInterval: 0.1 };

  // Überfälle (Manager stehlen), Freunde-Bonus und Weltboss
  C.Raid = {
    MinLevel: 3, // ab diesem Spieler-Level darf man überfallen
    SafeLevel: 5, // darunter kann man nicht bestohlen werden
    SafeManagers: 5, // mit weniger Managern auch nicht
    Protected: 3, // die besten Manager sind immer sicher
    MaxPicks: 3, // Dietriche
    PickSeconds: 5 * 60,
    ShieldSeconds: 15 * 60, // Schutz nach einem Diebstahl
    WinShieldSeconds: 5 * 60, // Schutz nach erfolgreicher Verteidigung
    RefreshSeconds: 20 * 60, // neue Manager bei den Rivalen
    LootBonus: 0.03,
    LootBonusMax: 0.45,
    PartyBonus: 0.1, // je Mitspieler online
    PartyBonusMax: 0.5,
  };
  C.Boss = {
    Period: 600, // alle 10 Minuten
    Open: 240, // so lange bleibt er
    BaseHp: 1500,
    HpPerPlayer: 900,
    ReviveSeconds: 4,
  };

  IM.Config = C;
})(typeof window !== "undefined" ? window : globalThis);
