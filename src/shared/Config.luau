--!strict
--[[
	Config
	======
	Zentrale Balancing-Datei. ALLE Spielwerte (Kosten, Raten, Multiplikatoren, Zeiten)
	stehen hier, damit das Spiel ohne Code-Änderungen balanciert werden kann.

	Einheiten:
	  - Zeiten in Sekunden
	  - Geldwerte als normale Zahlen (werden intern in BigNum umgewandelt)
	  - "Growth"-Werte sind Faktoren pro Level (1.15 = +15 % pro Level)
]]

local Config = {}

----------------------------------------------------------------------
-- Allgemein
----------------------------------------------------------------------
Config.StartingCash = 50
Config.CurrencySymbol = "$"
Config.MinCycleDuration = 0.6 -- kein Arbeitszyklus wird schneller als das

----------------------------------------------------------------------
-- Schächte (Mine-Ebenen). Reihenfolge = Tiefe.
--   UnlockCost  : Preis zum Freischalten (erste Ebene ist gratis)
--   BaseYield   : Erzwert pro Abbau-Zyklus auf Level 1
--   BaseCycle   : Dauer eines Abbau-Zyklus auf Level 1
----------------------------------------------------------------------
export type ShaftDef = {
	Name: string,
	Ore: string,
	OreColor: Color3,
	RockColor: Color3,
	UnlockCost: number,
	BaseYield: number,
	BaseCycle: number,
}

Config.Shafts = {
	{
		Name = "Kohleflöz",
		Ore = "Kohle",
		OreColor = Color3.fromRGB(45, 45, 50),
		RockColor = Color3.fromRGB(96, 84, 74),
		UnlockCost = 0,
		BaseYield = 8,
		BaseCycle = 4,
	},
	{
		Name = "Kupferader",
		Ore = "Kupfer",
		OreColor = Color3.fromRGB(214, 120, 64),
		RockColor = Color3.fromRGB(104, 82, 70),
		UnlockCost = 300,
		BaseYield = 60,
		BaseCycle = 4.5,
	},
	{
		Name = "Eisengrube",
		Ore = "Eisen",
		OreColor = Color3.fromRGB(176, 170, 165),
		RockColor = Color3.fromRGB(90, 86, 84),
		UnlockCost = 7500,
		BaseYield = 700,
		BaseCycle = 5,
	},
	{
		Name = "Silberstollen",
		Ore = "Silber",
		OreColor = Color3.fromRGB(220, 228, 235),
		RockColor = Color3.fromRGB(78, 82, 92),
		UnlockCost = 150e3,
		BaseYield = 8e3,
		BaseCycle = 5.5,
	},
	{
		Name = "Goldader",
		Ore = "Gold",
		OreColor = Color3.fromRGB(255, 200, 40),
		RockColor = Color3.fromRGB(98, 78, 58),
		UnlockCost = 4e6,
		BaseYield = 95e3,
		BaseCycle = 6,
	},
	{
		Name = "Smaragdhöhle",
		Ore = "Smaragd",
		OreColor = Color3.fromRGB(40, 210, 110),
		RockColor = Color3.fromRGB(60, 78, 70),
		UnlockCost = 150e6,
		BaseYield = 1.1e6,
		BaseCycle = 6.5,
	},
	{
		Name = "Rubinkammer",
		Ore = "Rubin",
		OreColor = Color3.fromRGB(230, 40, 70),
		RockColor = Color3.fromRGB(84, 58, 62),
		UnlockCost = 6e9,
		BaseYield = 13e6,
		BaseCycle = 7,
	},
	{
		Name = "Saphirgrotte",
		Ore = "Saphir",
		OreColor = Color3.fromRGB(50, 110, 255),
		RockColor = Color3.fromRGB(56, 62, 92),
		UnlockCost = 300e9,
		BaseYield = 160e6,
		BaseCycle = 7.5,
	},
	{
		Name = "Diamantmine",
		Ore = "Diamant",
		OreColor = Color3.fromRGB(170, 245, 255),
		RockColor = Color3.fromRGB(64, 72, 86),
		UnlockCost = 15e12,
		BaseYield = 2e9,
		BaseCycle = 8,
	},
	{
		Name = "Mythrilkern",
		Ore = "Mythril",
		OreColor = Color3.fromRGB(190, 90, 255),
		RockColor = Color3.fromRGB(58, 44, 78),
		UnlockCost = 800e12,
		BaseYield = 25e9,
		BaseCycle = 8.5,
	},
} :: { ShaftDef }

----------------------------------------------------------------------
-- Ab Ebene 11 werden die Ebenen automatisch erzeugt (bis Config.ShaftCount).
-- Jede Ebene: Ertrag x YieldGrowth, Freischalten x UnlockGrowth gegenüber
-- der vorherigen. Die Erze wiederholen sich mit Stufe (Kohle II, Kohle III ...).
-- In der Grube sind immer SectionSize Ebenen gleichzeitig sichtbar (Abschnitt).
----------------------------------------------------------------------
Config.ShaftCount = 500

export type OreDef = { Name: string, Color: Color3 }

Config.ShaftGen = {
	YieldGrowth = 11,
	UnlockGrowth = 12,
	CycleBase = 8.5,
	CyclePerLevel = 0.004, -- tiefere Ebenen brauchen minimal länger
	CycleMax = 12,
	SectionSize = 10,
	Ores = {
		{ Name = "Kohle", Color = Color3.fromRGB(60, 60, 70) },
		{ Name = "Kupfer", Color = Color3.fromRGB(255, 120, 40) },
		{ Name = "Eisen", Color = Color3.fromRGB(190, 190, 200) },
		{ Name = "Silber", Color = Color3.fromRGB(230, 240, 255) },
		{ Name = "Gold", Color = Color3.fromRGB(255, 210, 0) },
		{ Name = "Smaragd", Color = Color3.fromRGB(0, 230, 110) },
		{ Name = "Rubin", Color = Color3.fromRGB(255, 20, 70) },
		{ Name = "Saphir", Color = Color3.fromRGB(30, 110, 255) },
		{ Name = "Diamant", Color = Color3.fromRGB(140, 250, 255) },
		{ Name = "Mythril", Color = Color3.fromRGB(190, 80, 255) },
		{ Name = "Obsidian", Color = Color3.fromRGB(90, 40, 140) },
		{ Name = "Amethyst", Color = Color3.fromRGB(200, 90, 255) },
		{ Name = "Topas", Color = Color3.fromRGB(255, 170, 30) },
		{ Name = "Jade", Color = Color3.fromRGB(40, 220, 150) },
		{ Name = "Platin", Color = Color3.fromRGB(225, 230, 250) },
		{ Name = "Titan", Color = Color3.fromRGB(120, 180, 230) },
		{ Name = "Opal", Color = Color3.fromRGB(255, 160, 230) },
		{ Name = "Bernstein", Color = Color3.fromRGB(255, 140, 0) },
		{ Name = "Kristall", Color = Color3.fromRGB(120, 255, 255) },
		{ Name = "Meteorit", Color = Color3.fromRGB(255, 90, 40) },
		{ Name = "Plasma", Color = Color3.fromRGB(255, 40, 220) },
		{ Name = "Sternenstaub", Color = Color3.fromRGB(255, 245, 120) },
		{ Name = "Void", Color = Color3.fromRGB(140, 0, 255) },
		{ Name = "Chrono", Color = Color3.fromRGB(0, 255, 190) },
		{ Name = "Kosmos", Color = Color3.fromRGB(60, 140, 255) },
	} :: { OreDef },
}

----------------------------------------------------------------------
-- Upgrade-Tracks pro Stationstyp
--   Jeder Track hat ein eigenes Level (Start 1).
--   Kosten für Level L -> L+1:  BaseCost * Growth^(L-1)
--   Für Schächte wird BaseCost zusätzlich mit dem BaseYield des Schachts skaliert
--   (CostFactor * BaseYield), damit tiefere Ebenen teurer sind.
--
--   Effekt-Formeln (siehe Formulas.luau):
--     Speed    : Multiplikator = 1 + PerLevel * (L-1)      (Zyklus wird kürzer)
--     Value    : Multiplikator = 1 + PerLevel * (L-1), * MilestoneMultiplier je MilestoneEvery Level
--     Capacity : Schacht -> Lagerplatz in "Zyklen"  = BaseCycles + PerLevel*(L-1)
--                Aufzug/Lager -> Ladung = BaseLoad * LoadGrowth^(L-1)
----------------------------------------------------------------------
export type TrackDef = {
	Id: string,
	Name: string,
	Description: string,
	Icon: string,
	MaxLevel: number,
	BaseCost: number?, -- feste Basis (Aufzug/Lager)
	CostFactor: number?, -- Faktor auf BaseYield (Schächte)
	Growth: number,
	PerLevel: number?,
	MilestoneEvery: number?,
	MilestoneMultiplier: number?,
	BaseCycles: number?,
	BaseLoad: number?,
	LoadGrowth: number?,
}

Config.Tracks = {
	Shaft = {
		{
			Id = "Speed",
			Name = "Abbautempo",
			Description = "Kumpel graben schneller",
			Icon = "⚡",
			MaxLevel = 100,
			CostFactor = 3,
			Growth = 1.16,
			PerLevel = 0.05,
		},
		{
			Id = "Value",
			Name = "Erzwert",
			Description = "Mehr Geld pro Abbau",
			Icon = "💎",
			MaxLevel = 800,
			CostFactor = 2,
			Growth = 1.13,
			PerLevel = 0.25,
			MilestoneEvery = 25,
			MilestoneMultiplier = 2,
		},
		{
			Id = "Capacity",
			Name = "Lagerplatz",
			Description = "Mehr Erz im Schachtlager",
			Icon = "📦",
			MaxLevel = 300,
			CostFactor = 1.5,
			Growth = 1.12,
			PerLevel = 2,
			BaseCycles = 10,
		},
	} :: { TrackDef },

	Elevator = {
		{
			Id = "Speed",
			Name = "Aufzugstempo",
			Description = "Aufzug fährt schneller",
			Icon = "⚡",
			MaxLevel = 100,
			BaseCost = 60,
			Growth = 1.22,
			PerLevel = 0.06,
		},
		{
			Id = "Capacity",
			Name = "Ladekapazität",
			Description = "Mehr Erz pro Fahrt",
			Icon = "📦",
			MaxLevel = 1500,
			BaseCost = 40,
			Growth = 1.17,
			BaseLoad = 40,
			LoadGrowth = 1.15,
		},
	} :: { TrackDef },

	Warehouse = {
		{
			Id = "Speed",
			Name = "Transporttempo",
			Description = "Transporter laufen schneller",
			Icon = "⚡",
			MaxLevel = 100,
			BaseCost = 60,
			Growth = 1.22,
			PerLevel = 0.06,
		},
		{
			Id = "Capacity",
			Name = "Transportmenge",
			Description = "Mehr Erz pro Verkauf",
			Icon = "📦",
			MaxLevel = 1500,
			BaseCost = 40,
			Growth = 1.17,
			BaseLoad = 35,
			LoadGrowth = 1.15,
		},
		{
			Id = "Value",
			Name = "Verkaufspreis",
			Description = "Höherer Preis beim Händler",
			Icon = "💰",
			MaxLevel = 500,
			BaseCost = 150,
			Growth = 1.2,
			PerLevel = 0.04,
			MilestoneEvery = 50,
			MilestoneMultiplier = 1.5,
		},
	} :: { TrackDef },
}

-- Basis-Zyklusdauern für Aufzug und Lager
Config.Elevator = {
	BaseTrip = 3, -- Grundzeit einer Fahrt
	PerShaftTrip = 0.8, -- zusätzliche Zeit pro freigeschaltetem Schacht
	TripShaftCap = 10, -- ab so vielen Schächten wird die Fahrt nicht länger
	-- Ladung von Aufzug/Händler wächst mit (Ertrag tiefste Ebene / Ertrag Ebene 1) ^ DepthExponent
	DepthExponent = 0.85,
}

Config.Warehouse = {
	BaseCycle = 3.5,
}

-- Kauf-Mengen im Upgrade-Menü (-1 = Maximum)
Config.BuyAmounts = { 1, 10, -1 }

----------------------------------------------------------------------
-- Manager
--   Ohne Manager muss der Spieler jeden Zyklus selbst starten (Tippen).
--   Ein Manager automatisiert seine Station, gibt einen passiven Tempo-Bonus
--   und hat eine aktive Fähigkeit, die alle Arbeiter der Station boostet.
----------------------------------------------------------------------
export type RarityDef = {
	Id: string,
	Name: string,
	Weight: number,
	Color: Color3,
	PassiveSpeed: number, -- dauerhafter Tempo-Multiplikator
	AbilityMultiplier: number, -- Multiplikator der aktiven Fähigkeit
	AbilityDuration: number,
	AbilityCooldown: number,
	Discount: number, -- Rabatt-Fähigkeit (0.3 = 30 % günstiger)
}

export type AbilityDef = {
	Id: string,
	Name: string,
	Icon: string,
	Description: string, -- %s wird durch den Wert ersetzt
}

Config.Managers = {
	HireBaseCost = {
		Shaft = 50,
		Elevator = 60,
		Warehouse = 60,
	} :: { [string]: number },
	HireCostGrowth = 3.5, -- pro bereits eingestelltem Manager dieses Bereichs
	MaxOwned = 600, -- genug für 500 Ebenen + Aufzug + Händler
	-- Seltenheiten (Gewicht = relative Wahrscheinlichkeit)
	Rarities = {
		{
			Id = "Common",
			Name = "Gewöhnlich",
			Weight = 55,
			Color = Color3.fromRGB(170, 178, 189),
			PassiveSpeed = 1.0,
			AbilityMultiplier = 2,
			AbilityDuration = 30,
			AbilityCooldown = 240,
			Discount = 0.2,
		},
		{
			Id = "Rare",
			Name = "Selten",
			Weight = 28,
			Color = Color3.fromRGB(70, 160, 255),
			PassiveSpeed = 1.1,
			AbilityMultiplier = 2.5,
			AbilityDuration = 45,
			AbilityCooldown = 220,
			Discount = 0.3,
		},
		{
			Id = "Epic",
			Name = "Episch",
			Weight = 12,
			Color = Color3.fromRGB(176, 92, 255),
			PassiveSpeed = 1.2,
			AbilityMultiplier = 3,
			AbilityDuration = 60,
			AbilityCooldown = 200,
			Discount = 0.4,
		},
		{
			Id = "Legendary",
			Name = "Legendär",
			Weight = 4.5,
			Color = Color3.fromRGB(255, 184, 40),
			PassiveSpeed = 1.35,
			AbilityMultiplier = 4,
			AbilityDuration = 75,
			AbilityCooldown = 180,
			Discount = 0.5,
		},
		{
			Id = "Mythic",
			Name = "Mythisch",
			Weight = 0.5,
			Color = Color3.fromRGB(255, 70, 140),
			PassiveSpeed = 1.6,
			AbilityMultiplier = 6,
			AbilityDuration = 90,
			AbilityCooldown = 150,
			Discount = 0.65,
		},
		-- Brainrot-Seltenheiten: NIE aus normalen Würfen (Gewicht 0), nur sehr
		-- selten auf dem Manager-Laufband oder per Admin (siehe Config.Brainrots)
		{
			Id = "BrainrotGod",
			Name = "Brainrot-Gott",
			Weight = 0,
			Color = Color3.fromRGB(255, 215, 60),
			PassiveSpeed = 2.5,
			AbilityMultiplier = 10,
			AbilityDuration = 120,
			AbilityCooldown = 120,
			Discount = 0.8,
		},
		{
			Id = "Secret",
			Name = "Geheim",
			Weight = 0,
			Color = Color3.fromRGB(0, 255, 200),
			PassiveSpeed = 4,
			AbilityMultiplier = 20,
			AbilityDuration = 150,
			AbilityCooldown = 90,
			Discount = 0.9,
		},
		{
			Id = "OG",
			Name = "OG",
			Weight = 0,
			Color = Color3.fromRGB(255, 50, 80),
			PassiveSpeed = 6,
			AbilityMultiplier = 40,
			AbilityDuration = 180,
			AbilityCooldown = 60,
			Discount = 0.95,
		},
	} :: { RarityDef },
	-- Mit Glücks-Gamepass werden die Gewichte ab "Rare" damit multipliziert
	LuckyMultiplier = 2,
	-- Mögliche Fähigkeiten je Bereich
	AbilitiesByArea = {
		Shaft = { "Speed", "Value", "Discount" },
		Elevator = { "Speed", "Capacity", "Discount" },
		Warehouse = { "Speed", "Capacity", "Discount" },
	} :: { [string]: { string } },
	Abilities = {
		Speed = { Id = "Speed", Name = "Turbo", Icon = "⚡", Description = "Arbeiter %s schneller" },
		Value = { Id = "Value", Name = "Goldader", Icon = "💎", Description = "Erzwert %s" },
		Capacity = { Id = "Capacity", Name = "Schwerlast", Icon = "📦", Description = "Ladung %s" },
		Discount = { Id = "Discount", Name = "Sparfuchs", Icon = "🏷️", Description = "Upgrades %s günstiger" },
	} :: { [string]: AbilityDef },
	Names = {
		"Gustav",
		"Helga",
		"Bruno",
		"Frieda",
		"Otto",
		"Greta",
		"Karl",
		"Ilse",
		"Heinz",
		"Erna",
		"Fritz",
		"Lotte",
		"Willi",
		"Hanna",
		"Kurt",
		"Rosi",
		"Egon",
		"Trude",
		"Paul",
		"Mia",
	},
}

----------------------------------------------------------------------
-- Manager-Laufband (wie bei Steal a Brainrot): Manager laufen auf einem
-- roten Teppich vor allen Minen entlang. Kaufen geht NUR dort (E drücken),
-- man muss also seine Basis verlassen. Wer zuerst kauft, bekommt ihn.
--   Preis = normale Einstell-Kosten x RarityPrice der Seltenheit
----------------------------------------------------------------------
Config.ManagerMarket = {
	SpawnInterval = 5, -- alle X Sekunden kommt ein neuer Manager
	Speed = 8, -- Studs pro Sekunde
	MaxActive = 24,
	RarityPrice = {
		Common = 1,
		Rare = 2.5,
		Epic = 6,
		Legendary = 15,
		Mythic = 50,
		BrainrotGod = 400,
		Secret = 5000,
		OG = 50000,
	} :: { [string]: number },
	AreaWeights = { Shaft = 6, Elevator = 2, Warehouse = 2 } :: { [string]: number },
}

----------------------------------------------------------------------
-- Mutationen (wie in Steal a Brainrot)
--   Jeder Manager auf dem Laufband kann eine Mutation haben. Sie
--   multipliziert sein Tempo (und bei Brainrots den Einkommens-Bonus) -
--   und auch den Preis. Chance pro Laufband-Manager, Glück erhöht sie.
----------------------------------------------------------------------
export type MutationDef = {
	Id: string,
	Name: string,
	Icon: string,
	Chance: number, -- pro Laufband-Manager
	Mult: number, -- Tempo, Brainrot-Einkommen und Preis
	Color: Color3,
	Material: Enum.Material,
}

Config.Mutations = {
	-- von selten nach häufig (so wird auch gewürfelt)
	{
		Id = "Rainbow",
		Name = "Regenbogen",
		Icon = "🌈",
		Chance = 1 / 1500,
		Mult = 10,
		Color = Color3.fromRGB(255, 80, 200),
		Material = Enum.Material.Neon,
	},
	{
		Id = "Galaxy",
		Name = "Galaxie",
		Icon = "🌌",
		Chance = 1 / 600,
		Mult = 5,
		Color = Color3.fromRGB(90, 40, 170),
		Material = Enum.Material.Glass,
	},
	{
		Id = "Lava",
		Name = "Lava",
		Icon = "🌋",
		Chance = 1 / 250,
		Mult = 3,
		Color = Color3.fromRGB(255, 90, 20),
		Material = Enum.Material.CrackedLava,
	},
	{
		Id = "Diamond",
		Name = "Diamant",
		Icon = "💎",
		Chance = 1 / 80,
		Mult = 1.5,
		Color = Color3.fromRGB(120, 230, 255),
		Material = Enum.Material.Glass,
	},
	{
		Id = "Gold",
		Name = "Gold",
		Icon = "🥇",
		Chance = 1 / 25,
		Mult = 1.25,
		Color = Color3.fromRGB(255, 200, 40),
		Material = Enum.Material.Foil,
	},
} :: { MutationDef }

----------------------------------------------------------------------
-- Brainrot-Manager (wie in Steal a Brainrot)
--   Kommen NUR auf dem Manager-Laufband vor - und das extrem selten.
--   Sie sind sehr stark: hohes Tempo/Fähigkeit (Seltenheit) und dazu ein
--   dauerhafter Einkommens-Bonus, solange sie in der Basis arbeiten.
--   Admins können sie auf das Laufband spawnen (Server oder global),
--   in Basen/Aufbewahrung geben, löschen und Glück (2x - 64x) einschalten.
----------------------------------------------------------------------
export type BrainrotDef = {
	Id: string,
	Name: string,
	Icon: string, -- Emoji als "Kopf" der Figur
	Rarity: string, -- "BrainrotGod", "Secret" oder "OG"
	Weight: number, -- relative Häufigkeit innerhalb der Seltenheit
	Income: number, -- +Einkommen, solange in der Basis (1 = +100 %)
	Color: Color3,
}

Config.Brainrots = {
	-- Chance pro Laufband-Manager (ein Manager alle 5 s = 720 pro Stunde)
	--   Brainrot-Gott: 1 zu 3.000      -> etwa alle 4 Stunden pro Server
	--   Geheim:        1 zu 60.000     -> etwa alle 3-4 Tage pro Server
	--   OG:            1 zu 1.000.000  -> etwa alle 2 Monate pro Server
	--                  (mit 64x Glück etwa einmal am Tag)
	TierChance = {
		BrainrotGod = 1 / 3000,
		Secret = 1 / 60000,
		OG = 1 / 1000000,
	} :: { [string]: number },
	-- Glück (Admin-Abuse): wählbare Stufen und Dauern
	LuckLevels = { 2, 4, 8, 16, 32, 64 },
	LuckDurations = { 5 * 60, 15 * 60, 30 * 60, 60 * 60 },
	List = {
		-- 🌟 Brainrot-Götter
		{
			Id = "Tralalero",
			Name = "Tralalero Tralala",
			Icon = "🦈",
			Rarity = "BrainrotGod",
			Weight = 10,
			Income = 0.5,
			Color = Color3.fromRGB(70, 150, 255),
		},
		{
			Id = "Bombardiro",
			Name = "Bombardiro Crocodilo",
			Icon = "🐊",
			Rarity = "BrainrotGod",
			Weight = 10,
			Income = 0.5,
			Color = Color3.fromRGB(80, 170, 60),
		},
		{
			Id = "TungSahur",
			Name = "Tung Tung Sahur",
			Icon = "🪵",
			Rarity = "BrainrotGod",
			Weight = 10,
			Income = 0.6,
			Color = Color3.fromRGB(170, 120, 70),
		},
		{
			Id = "Cappuccino",
			Name = "Cappuccino Assassino",
			Icon = "☕",
			Rarity = "BrainrotGod",
			Weight = 8,
			Income = 0.75,
			Color = Color3.fromRGB(140, 90, 50),
		},
		{
			Id = "Patapim",
			Name = "Brr Brr Patapim",
			Icon = "🌳",
			Rarity = "BrainrotGod",
			Weight = 8,
			Income = 0.75,
			Color = Color3.fromRGB(60, 140, 60),
		},
		{
			Id = "Bananini",
			Name = "Chimpanzini Bananini",
			Icon = "🐒",
			Rarity = "BrainrotGod",
			Weight = 6,
			Income = 1,
			Color = Color3.fromRGB(255, 220, 60),
		},
		{
			Id = "Ballerina",
			Name = "Ballerina Cappuccina",
			Icon = "🩰",
			Rarity = "BrainrotGod",
			Weight = 6,
			Income = 1,
			Color = Color3.fromRGB(255, 150, 200),
		},
		{
			Id = "Cocofanto",
			Name = "Cocofanto Elefanto",
			Icon = "🥥",
			Rarity = "BrainrotGod",
			Weight = 4,
			Income = 1.5,
			Color = Color3.fromRGB(150, 110, 80),
		},
		-- 🤫 Geheim
		{
			Id = "VaccaSaturno",
			Name = "La Vacca Saturno Saturnita",
			Icon = "🐄",
			Rarity = "Secret",
			Weight = 10,
			Income = 3,
			Color = Color3.fromRGB(230, 200, 140),
		},
		{
			Id = "Graipuss",
			Name = "Graipuss Medussi",
			Icon = "🍇",
			Rarity = "Secret",
			Weight = 8,
			Income = 3.5,
			Color = Color3.fromRGB(150, 70, 200),
		},
		{
			Id = "Tralaleritos",
			Name = "Los Tralaleritos",
			Icon = "🦈",
			Rarity = "Secret",
			Weight = 8,
			Income = 4,
			Color = Color3.fromRGB(40, 110, 230),
		},
		{
			Id = "Nuclearo",
			Name = "Nuclearo Dinossauro",
			Icon = "🦖",
			Rarity = "Secret",
			Weight = 5,
			Income = 5,
			Color = Color3.fromRGB(120, 255, 80),
		},
		{
			Id = "Combinasion",
			Name = "La Grande Combinasion",
			Icon = "🎰",
			Rarity = "Secret",
			Weight = 4,
			Income = 6,
			Color = Color3.fromRGB(255, 90, 90),
		},
		{
			Id = "DragonCannelloni",
			Name = "Dragon Cannelloni",
			Icon = "🐉",
			Rarity = "Secret",
			Weight = 2,
			Income = 10,
			Color = Color3.fromRGB(255, 80, 30),
		},
		-- 👑 OG - der allerseltenste und beste ("And on and on we'll go!")
		{
			Id = "StrawberryElephant",
			Name = "Strawberry Elephant",
			Icon = "🍓",
			Rarity = "OG",
			Weight = 1,
			Income = 25,
			Color = Color3.fromRGB(255, 60, 110),
		},
	} :: { BrainrotDef },
}

----------------------------------------------------------------------
-- Avatare: Kumpel und Manager tragen die Roblox-Avatare der Freunde
-- des Spielers (mit Bauarbeiterhelm). Ohne Freunde: eigener Avatar,
-- sonst die Block-Figur.
----------------------------------------------------------------------
Config.Avatars = {
	Enabled = true,
	UseFriends = true,
	OwnAvatarFallback = true,
	MaxFriends = 60, -- so viele Freunde werden geladen
	MinerHatColor = Color3.fromRGB(255, 204, 40),
	MaxAvatarsPerServer = 250, -- Schutz für die Performance
}

----------------------------------------------------------------------
-- Rebirth / Prestige
--   Prestige-Punkte (nur für die Gems pro Rebirth):
--   Punkte = floor(PointsScale * (1 + log10(RunCash / MinRunCash)) ^ PointsPower)
--   (logarithmisch: lohnt sich immer, explodiert aber nicht)
--   Einkommen x IncomeFactor pro Rebirth (siehe unten)
----------------------------------------------------------------------
Config.Rebirth = {
	MinRunCash = 1e6, -- Preis des ersten Rebirths
	PointsScale = 10,
	PointsPower = 2.6,
	-- Jeder Rebirth: Einkommen x IncomeFactor (dauerhaft, 1. Rebirth x10,
	-- 2. x100 ...), dafür kosten Ebenen und Upgrades x PriceFactor mehr
	-- (etwas weniger als das Einkommen -> der Rebirth lohnt sich trotzdem).
	IncomeFactor = 10,
	PriceFactor = 8,
	-- Der Rebirth selbst kostet Geld und wird jedes Mal teurer, damit man ihn
	-- sich nicht gleich wieder leisten kann: MinRunCash x CostGrowth^Rebirths
	CostGrowth = 25,
	MaxScaledRebirths = 250, -- Schutz vor zu großen Zahlen (10^250)
	-- Gems pro Rebirth = GemsBase + Wurzel(Punkte) * GemsPerSqrtPoint, höchstens GemsMax
	-- (bewusst knapp: Gems sollen auch für Robux interessant bleiben)
	GemsBase = 5,
	GemsPerSqrtPoint = 0.5,
	GemsMax = 40,
}

----------------------------------------------------------------------
-- Offline-Einnahmen
----------------------------------------------------------------------
Config.Offline = {
	MaxHours = 8,
	MaxHoursWithPass = 24,
	Efficiency = 1.0, -- Anteil des normalen Einkommens
	MinSeconds = 60, -- darunter kein Popup
	DoubleGemCost = 10, -- "x2 einsammeln" kostet so viele Gems
}

----------------------------------------------------------------------
-- Stehlen aus fremden Aufzugslagern
----------------------------------------------------------------------
Config.Steal = {
	Enabled = true,
	HoldDuration = 4, -- so lange muss der Prompt gehalten werden
	MaxActivationDistance = 10,
	Percent = 0.15, -- Anteil des Aufzugslagers
	CapSecondsOfThiefIncome = 180, -- max. Beute = so viele Sekunden Einkommen des Diebs
	MinCap = 250, -- ... aber mindestens so viel
	ThiefCooldown = 60, -- Dieb kann so oft stehlen
	VictimCooldown = 120, -- Opfer kann so oft bestohlen werden
	NewPlayerProtection = 600, -- Schutz nur beim ALLERERSTEN Beitreten
	JoinLockSeconds = 60, -- bei jedem weiteren Beitreten: Basis so lange gesperrt
	GuardRadius = 18, -- steht der Besitzer so nah an seinem Aufzug, scheitert der Diebstahl
	-- Basis abschließen (Steal-a-Brainrot-Stil): gratis, mit Abklingzeit
	LockDuration = 60,
	LockCooldown = 180,
}

----------------------------------------------------------------------
-- Manager klauen (Steal-a-Brainrot-Stil)
--   Halte E am Manager einer fremden Station -> du trägst ihn. Bring ihn
--   in deine eigene Basis, dann gehört er dir. Wirst du geschlagen, stirbst
--   oder die Zeit läuft ab, geht er zurück zu seinem Besitzer.
--   Tiefere Ebenen sind schwerer: längeres Halten + Leiter klettern.
----------------------------------------------------------------------
Config.ManagerSteal = {
	Enabled = true,
	HoldBase = 2, -- Sekunden halten (Aufzug/Händler und Ebene 1)
	HoldPerLevel = 0.5, -- + so viel pro Ebene tiefer
	HoldMax = 12,
	MaxActivationDistance = 9,
	CarryTime = 90, -- so lange hat der Dieb Zeit, nach Hause zu kommen
	ThiefCooldown = 120,
	VictimCooldown = 180,
}

----------------------------------------------------------------------
-- Kampf-Items (wie in Steal a Brainrot). Der Schläger ist gratis beim
-- Spawnen, die Slaps gibt es im Shop. Jeder Treffer lässt einen
-- geklauten Manager fallen.
--   Knockback = Stoßkraft, Freeze = Sekunden eingefroren, Range = Reichweite
----------------------------------------------------------------------
export type CombatItemDef = {
	Id: string,
	Name: string,
	Icon: string,
	Description: string,
	Currency: string?, -- "Cash" | "Gems" | nil (gratis)
	Cost: number,
	Cooldown: number,
	Range: number,
	Knockback: number,
	Freeze: number,
	Color: Color3,
}

Config.Combat = {
	Enabled = true,
	Items = {
		{
			Id = "Bat",
			Name = "Schläger",
			Icon = "🏏",
			Description = "Dein Start-Item: Diebe verlieren den Manager",
			Currency = nil,
			Cost = 0,
			Cooldown = 0.8,
			Range = 9,
			Knockback = 45,
			Freeze = 0,
			Color = Color3.fromRGB(160, 110, 60),
		},
		{
			Id = "Slap",
			Name = "Klatscher",
			Icon = "👋",
			Description = "Haut Gegner weit weg",
			Currency = "Cash",
			Cost = 25e3,
			Cooldown = 1.2,
			Range = 10,
			Knockback = 85,
			Freeze = 0,
			Color = Color3.fromRGB(255, 200, 150),
		},
		{
			Id = "FreezeSlap",
			Name = "Freeze-Slap",
			Icon = "🧊",
			Description = "Friert Gegner 3 Sekunden ein",
			Currency = "Gems",
			Cost = 75,
			Cooldown = 8,
			Range = 10,
			Knockback = 0,
			Freeze = 3,
			Color = Color3.fromRGB(120, 220, 255),
		},
		{
			Id = "MegaSlap",
			Name = "Mega-Slap",
			Icon = "💥",
			Description = "Schleudert Gegner quer über die Map",
			Currency = "Cash",
			Cost = 25e6,
			Cooldown = 2.5,
			Range = 11,
			Knockback = 160,
			Freeze = 0,
			Color = Color3.fromRGB(255, 80, 40),
		},
		{
			Id = "GalaxySlap",
			Name = "Galaxie-Slap",
			Icon = "🌌",
			Description = "Schleudert weg UND friert 2 Sekunden ein",
			Currency = "Gems",
			Cost = 300,
			Cooldown = 6,
			Range = 12,
			Knockback = 120,
			Freeze = 2,
			Color = Color3.fromRGB(150, 70, 255),
		},
	} :: { CombatItemDef },
	-- Basis schützen: Eindringlinge werden aus abgeschlossenen Basen geschoben
	PushOutInterval = 0.25,
}

----------------------------------------------------------------------
-- Stehl-Gadgets: im Shop für Geld, aber erst ab X Rebirths freigeschaltet.
-- Aktivieren = Item ausrüsten und klicken/tippen.
----------------------------------------------------------------------
export type GadgetDef = {
	Id: string,
	Name: string,
	Icon: string,
	Description: string,
	Cost: number, -- Geld
	Rebirths: number, -- so viele Rebirths braucht man zum Kaufen
	Cooldown: number,
	Duration: number,
	Color: Color3,
}

Config.Gadgets = {
	{
		Id = "Cloak",
		Name = "Unsichtbarkeitsmantel",
		Icon = "🧥",
		Description = "10 s unsichtbar - auch deine Pets und der getragene Manager",
		Cost = 1e6,
		Rebirths = 1,
		Cooldown = 45,
		Duration = 10,
		Color = Color3.fromRGB(150, 160, 255),
	},
	{
		Id = "Boots",
		Name = "Turbo-Schuhe",
		Icon = "👟",
		Description = "6 s doppelt so schnell - auch beim Tragen eines Managers",
		Cost = 100e6,
		Rebirths = 3,
		Cooldown = 30,
		Duration = 6,
		Color = Color3.fromRGB(255, 120, 0),
	},
	{
		Id = "Web",
		Name = "Netzwerfer",
		Icon = "🕸️",
		Description = "Friert den nächsten Gegner vor dir (bis 45 Studs) 2,5 s ein",
		Cost = 10e9,
		Rebirths = 5,
		Cooldown = 20,
		Duration = 2.5,
		Color = Color3.fromRGB(235, 235, 245),
	},
	{
		Id = "LaserBreaker",
		Name = "Laser-Brecher",
		Icon = "🔓",
		Description = "8 s durch Laserwände gehen und in geschützten Basen klauen",
		Cost = 1e12,
		Rebirths = 10,
		Cooldown = 90,
		Duration = 8,
		Color = Color3.fromRGB(255, 40, 90),
	},
} :: { GadgetDef }
Config.GadgetSettings = {
	BootsMultiplier = 2,
	WebRange = 45,
}

----------------------------------------------------------------------
-- Sprinten (Shift oder Strg halten, auf dem Handy Sprint-Button)
----------------------------------------------------------------------
Config.Sprint = {
	Multiplier = 1.7, -- Laufgeschwindigkeit x
	FovBoost = 10, -- Sichtfeld wird beim Sprinten etwas weiter (Tempo-Gefühl)
}

----------------------------------------------------------------------
-- Gems & Belohnungen
----------------------------------------------------------------------
----------------------------------------------------------------------
-- Bestenlisten (große Tafeln auf dem Platz, serverübergreifend über
-- OrderedDataStores). Werte werden logarithmisch gespeichert, damit auch
-- riesige BigNums (1e300+) in eine Ganzzahl passen.
----------------------------------------------------------------------
Config.Leaderboards = {
	StoreVersion = "v1", -- ändern = Bestenlisten zurücksetzen
	UpdateInterval = 60, -- Sekunden zwischen Speichern + Neuladen
	Size = 10, -- Plätze pro Tafel
	-- "TotalCash" = insgesamt verdient (sinkt nie, auch nicht beim Rebirth)
	-- "Cash"      = aktueller Kontostand
	MoneyStat = "TotalCash",
	MoneyOffset = Vector3.new(-80, 0, 138), -- relativ zur Mitte der Welt
	IncomeOffset = Vector3.new(80, 0, 138),
}

----------------------------------------------------------------------
-- AFK-Zone (Platte hinter dem Brunnen): wer drinsteht, bekommt pro
-- Intervall Gems + das Offline-Einkommen seiner Minen für diese Zeit
----------------------------------------------------------------------
Config.Afk = {
	Interval = 60, -- Sekunden
	Gems = 1, -- pro Intervall
	IncomeSeconds = 60, -- Offline-Einkommen für so viele Sekunden pro Intervall
	Radius = 14, -- Größe der Zone (Studs)
}

Config.Gems = {
	PlaytimeInterval = 600, -- alle X Sekunden online...
	PlaytimeAmount = 2, -- ...gibt es so viele Gems
}

-- Tägliche Login-Belohnung. Serie bricht nach 48h ohne Login ab.
-- Cash-Belohnungen sind "Sekunden Einkommen" (mind. MinCash).
export type DailyReward = { Gems: number, IncomeSeconds: number, MinCash: number }
Config.Daily = {
	StreakResetHours = 48,
	Rewards = {
		{ Gems = 5, IncomeSeconds = 300, MinCash = 100 },
		{ Gems = 5, IncomeSeconds = 600, MinCash = 250 },
		{ Gems = 10, IncomeSeconds = 900, MinCash = 500 },
		{ Gems = 10, IncomeSeconds = 1200, MinCash = 1000 },
		{ Gems = 15, IncomeSeconds = 1800, MinCash = 2500 },
		{ Gems = 20, IncomeSeconds = 2700, MinCash = 5000 },
		{ Gems = 40, IncomeSeconds = 3600, MinCash = 10000 },
	} :: { DailyReward },
}

----------------------------------------------------------------------
-- Server-Events ("Goldrausch")
----------------------------------------------------------------------
Config.Events = {
	Enabled = true,
	MinInterval = 600,
	MaxInterval = 1200,
	List = {
		{
			Id = "GoldRush",
			Name = "GOLDRAUSCH!",
			Description = "2x Einkommen für alle",
			Duration = 90,
			CashMultiplier = 2,
			SpeedMultiplier = 1,
		},
		{
			Id = "Frenzy",
			Name = "ARBEITSFIEBER!",
			Description = "Alle Arbeiter 2x schneller",
			Duration = 90,
			CashMultiplier = 1,
			SpeedMultiplier = 2,
		},
	},
}

----------------------------------------------------------------------
-- Shop
--   Gem-Items: Boosts mit Laufzeit (stapelbar bis MaxBoostSeconds)
--   Robux: ProductId / GamePassId auf 0 lassen, bis du eigene IDs hast.
----------------------------------------------------------------------
export type GemItem = {
	Id: string,
	Name: string,
	Description: string,
	Icon: string,
	Cost: number,
	Boost: string?, -- "Cash" | "Speed" | "Shield"
	Duration: number?,
	InstantIncomeSeconds: number?,
}

export type ProductDef = {
	Id: string,
	Name: string,
	Description: string,
	Icon: string,
	ProductId: number,
	Gems: number?,
	IncomeSeconds: number?,
	PetSlots: number?, -- zusätzliche Pet-Slots (bis Config.Pets.RobuxSlots)
}

export type PassDef = {
	Id: string,
	Name: string,
	Description: string,
	Icon: string,
	GamePassId: number,
}

Config.Shop = {
	MaxBoostSeconds = 24 * 3600,
	SlotRefundGems = 100, -- falls ein Robux-Slot über dem Limit gekauft wurde
	GemItems = {
		{
			Id = "Cash2x",
			Name = "2x Geld",
			Description = "Doppeltes Einkommen für 15 Minuten",
			Icon = "💰",
			Cost = 25,
			Boost = "Cash",
			Duration = 900,
		},
		{
			Id = "Speed2x",
			Name = "2x Tempo",
			Description = "Alle Arbeiter doppelt so schnell (15 Min)",
			Icon = "⚡",
			Cost = 25,
			Boost = "Speed",
			Duration = 900,
		},
		{
			Id = "Shield",
			Name = "Diebstahl-Schild",
			Description = "30 Minuten unbestehlbar",
			Icon = "🛡️",
			Cost = 15,
			Boost = "Shield",
			Duration = 1800,
		},
		{
			Id = "CashCase",
			Name = "Geldkoffer",
			Description = "Sofort 30 Minuten Einkommen",
			Icon = "💼",
			Cost = 30,
			InstantIncomeSeconds = 1800,
		},
	} :: { GemItem },
	Products = {
		{
			Id = "Gems100",
			Name = "100 Gems",
			Description = "Ein Beutel Edelsteine",
			Icon = "💎",
			ProductId = 0,
			Gems = 100,
		},
		{
			Id = "Gems550",
			Name = "550 Gems",
			Description = "Eine Kiste Edelsteine",
			Icon = "💎",
			ProductId = 0,
			Gems = 550,
		},
		{
			Id = "Gems1200",
			Name = "1200 Gems",
			Description = "Ein Schatz voller Edelsteine",
			Icon = "💎",
			ProductId = 0,
			Gems = 1200,
		},
		{
			Id = "PetSlot",
			Name = "+1 Pet-Slot",
			Description = "Ein Pet mehr ausrüsten (bis 10 Slots)",
			Icon = "🐾",
			ProductId = 0,
			PetSlots = 1,
		},
		{
			Id = "CashBag",
			Name = "Geldsack",
			Description = "Sofort 2 Stunden Einkommen",
			Icon = "💰",
			ProductId = 0,
			IncomeSeconds = 7200,
		},
	} :: { ProductDef },
	Passes = {
		{
			Id = "DoubleCash",
			Name = "2x Geld",
			Description = "Für immer doppeltes Einkommen",
			Icon = "💰",
			GamePassId = 0,
		},
		{
			Id = "LongOffline",
			Name = "Nachtschicht",
			Description = "24h statt 8h Offline-Einnahmen",
			Icon = "🌙",
			GamePassId = 0,
		},
		{
			Id = "LuckyManagers",
			Name = "Glücks-Manager",
			Description = "2x Chance auf seltene Manager",
			Icon = "🍀",
			GamePassId = 0,
		},
	} :: { PassDef },
}

----------------------------------------------------------------------
-- Pets & Eier
--   Pets erhöhen das Einkommen. Boni der ausgerüsteten Pets werden
--   ADDIERT: zwei x2-Pets = 1 + 1 + 1 = x3 (verhindert Explosionen).
--   Eier kosten Geld (Preis wächst mit deiner tiefsten Ebene) oder Gems.
--   Chancen stehen in Prozent und ergeben je Ei genau 100.
--   Pets bleiben beim Rebirth erhalten.
----------------------------------------------------------------------
export type PetRarityDef = { Id: string, Name: string, Color: Color3 }
export type PetDef = { Id: string, Name: string, Icon: string, Rarity: string, Multiplier: number }
export type EggChance = { Pet: string, Chance: number }
export type EggDef = {
	Id: string,
	Name: string,
	Icon: string,
	Color: Color3,
	Currency: string, -- "Cash" | "Gems"
	BaseCost: number, -- Cash: Mindestpreis, Gems: fester Preis
	DepthFactor: number?, -- Cash: Preis = max(BaseCost, Freischaltpreis der tiefsten Ebene * Faktor)
	Chances: { EggChance },
}

Config.Pets = {
	BaseSlots = 3, -- so viele Pets gleichzeitig ausrüsten
	CashSlotCosts = { 50e3, 5e6 }, -- Spielgeld für Slot 4 und 5 (also bis 5 Slots)
	RobuxSlots = 5, -- per Robux zusätzlich kaufbar (Developer Product "PetSlot")
	MaxSlots = 10, -- absolutes Limit (3 + 2 Geld + 5 Robux)
	MaxOwned = 100, -- Inventar-Platz
	MultiOpen = { 1, 3 }, -- Eier gleichzeitig öffnen
	AnnounceBelow = 1.01, -- Chance (%) ab der der ganze Server es erfährt
	Rarities = {
		{ Id = "Common", Name = "Gewöhnlich", Color = Color3.fromRGB(180, 190, 205) },
		{ Id = "Uncommon", Name = "Ungewöhnlich", Color = Color3.fromRGB(60, 230, 90) },
		{ Id = "Rare", Name = "Selten", Color = Color3.fromRGB(40, 160, 255) },
		{ Id = "Epic", Name = "Episch", Color = Color3.fromRGB(190, 70, 255) },
		{ Id = "Legendary", Name = "Legendär", Color = Color3.fromRGB(255, 190, 0) },
		{ Id = "Mythic", Name = "Mythisch", Color = Color3.fromRGB(255, 50, 130) },
		{ Id = "Secret", Name = "Geheim", Color = Color3.fromRGB(0, 255, 230) },
	} :: { PetRarityDef },
	List = {
		-- Erd-Ei
		{ Id = "Hamster", Name = "Hamster", Icon = "🐹", Rarity = "Common", Multiplier = 1.1 },
		{ Id = "Bunny", Name = "Hase", Icon = "🐰", Rarity = "Uncommon", Multiplier = 1.2 },
		{ Id = "Fox", Name = "Fuchs", Icon = "🦊", Rarity = "Rare", Multiplier = 1.35 },
		{ Id = "Owl", Name = "Eule", Icon = "🦉", Rarity = "Epic", Multiplier = 1.6 },
		{ Id = "GoldHedgehog", Name = "Gold-Igel", Icon = "🦔", Rarity = "Legendary", Multiplier = 2.5 },
		-- Kristall-Ei
		{ Id = "Penguin", Name = "Pinguin", Icon = "🐧", Rarity = "Common", Multiplier = 1.3 },
		{ Id = "Frog", Name = "Frosch", Icon = "🐸", Rarity = "Uncommon", Multiplier = 1.5 },
		{ Id = "Koala", Name = "Koala", Icon = "🐨", Rarity = "Rare", Multiplier = 1.8 },
		{ Id = "Unicorn", Name = "Einhorn", Icon = "🦄", Rarity = "Epic", Multiplier = 2.5 },
		{ Id = "CrystalDragon", Name = "Kristall-Drache", Icon = "🐉", Rarity = "Legendary", Multiplier = 4 },
		-- Magma-Ei
		{ Id = "Salamander", Name = "Salamander", Icon = "🦎", Rarity = "Common", Multiplier = 1.6 },
		{ Id = "Scorpion", Name = "Skorpion", Icon = "🦂", Rarity = "Uncommon", Multiplier = 2 },
		{ Id = "LavaCrab", Name = "Lava-Krabbe", Icon = "🦀", Rarity = "Rare", Multiplier = 2.5 },
		{ Id = "TRex", Name = "T-Rex", Icon = "🦖", Rarity = "Epic", Multiplier = 3.5 },
		{ Id = "LavaDragon", Name = "Lava-Drache", Icon = "🐲", Rarity = "Legendary", Multiplier = 6 },
		{ Id = "MagmaGolem", Name = "Magma-Golem", Icon = "🗿", Rarity = "Mythic", Multiplier = 10 },
		-- Gold-Ei
		{ Id = "Goldfish", Name = "Goldfisch", Icon = "🐠", Rarity = "Common", Multiplier = 2 },
		{ Id = "Lion", Name = "Löwe", Icon = "🦁", Rarity = "Uncommon", Multiplier = 2.5 },
		{ Id = "Tiger", Name = "Tiger", Icon = "🐯", Rarity = "Rare", Multiplier = 3 },
		{ Id = "Peacock", Name = "Pfau", Icon = "🦚", Rarity = "Epic", Multiplier = 4.5 },
		{ Id = "GoldMonkey", Name = "Gold-Affe", Icon = "🐵", Rarity = "Legendary", Multiplier = 7 },
		{ Id = "GoldGriffin", Name = "Gold-Greif", Icon = "🦅", Rarity = "Mythic", Multiplier = 12 },
		-- Galaxie-Ei
		{ Id = "Alien", Name = "Alien", Icon = "👽", Rarity = "Common", Multiplier = 3 },
		{ Id = "SpaceOctopus", Name = "Weltraum-Krake", Icon = "🐙", Rarity = "Uncommon", Multiplier = 4 },
		{ Id = "StarWhale", Name = "Sternen-Wal", Icon = "🐳", Rarity = "Rare", Multiplier = 5.5 },
		{ Id = "Robot", Name = "Robo-Kumpel", Icon = "🤖", Rarity = "Epic", Multiplier = 8 },
		{ Id = "StarShark", Name = "Sternen-Hai", Icon = "🦈", Rarity = "Legendary", Multiplier = 15 },
		{ Id = "BlackHole", Name = "Schwarzes Loch", Icon = "🌌", Rarity = "Mythic", Multiplier = 30 },
		{ Id = "PrimeCrystal", Name = "Ur-Kristall", Icon = "💠", Rarity = "Secret", Multiplier = 100 },
		-- Regenbogen-Ei
		{ Id = "RainbowCat", Name = "Regenbogen-Katze", Icon = "🐱", Rarity = "Common", Multiplier = 5 },
		{ Id = "Butterfly", Name = "Schmetterling", Icon = "🦋", Rarity = "Uncommon", Multiplier = 7 },
		{ Id = "Flamingo", Name = "Flamingo", Icon = "🦩", Rarity = "Rare", Multiplier = 10 },
		{ Id = "NeonParrot", Name = "Neon-Papagei", Icon = "🦜", Rarity = "Epic", Multiplier = 15 },
		{ Id = "MagicBat", Name = "Zauber-Fledermaus", Icon = "🦇", Rarity = "Legendary", Multiplier = 25 },
		{ Id = "RainbowGhost", Name = "Regenbogen-Geist", Icon = "👻", Rarity = "Mythic", Multiplier = 50 },
		{ Id = "CosmoKraken", Name = "Kosmo-Krake", Icon = "🦑", Rarity = "Secret", Multiplier = 150 },
		{ Id = "DivineChicken", Name = "Göttliches Huhn", Icon = "🐔", Rarity = "Secret", Multiplier = 777 },
	} :: { PetDef },
}

Config.Eggs = {
	{
		Id = "Dirt",
		Name = "Erd-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(196, 140, 80),
		Currency = "Cash",
		BaseCost = 400,
		DepthFactor = 0.5,
		Chances = {
			{ Pet = "Hamster", Chance = 60 },
			{ Pet = "Bunny", Chance = 28 },
			{ Pet = "Fox", Chance = 9 },
			{ Pet = "Owl", Chance = 2 },
			{ Pet = "GoldHedgehog", Chance = 1 },
		},
	},
	{
		Id = "Crystal",
		Name = "Kristall-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(80, 220, 255),
		Currency = "Cash",
		BaseCost = 25e3,
		DepthFactor = 3,
		Chances = {
			{ Pet = "Penguin", Chance = 55 },
			{ Pet = "Frog", Chance = 30 },
			{ Pet = "Koala", Chance = 11 },
			{ Pet = "Unicorn", Chance = 3 },
			{ Pet = "CrystalDragon", Chance = 1 },
		},
	},
	{
		Id = "Magma",
		Name = "Magma-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(255, 90, 30),
		Currency = "Cash",
		BaseCost = 2e6,
		DepthFactor = 20,
		Chances = {
			{ Pet = "Salamander", Chance = 55 },
			{ Pet = "Scorpion", Chance = 30 },
			{ Pet = "LavaCrab", Chance = 10.5 },
			{ Pet = "TRex", Chance = 3 },
			{ Pet = "LavaDragon", Chance = 1 },
			{ Pet = "MagmaGolem", Chance = 0.5 },
		},
	},
	{
		Id = "Gold",
		Name = "Gold-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(255, 205, 0),
		Currency = "Gems",
		BaseCost = 50,
		Chances = {
			{ Pet = "Goldfish", Chance = 50 },
			{ Pet = "Lion", Chance = 32 },
			{ Pet = "Tiger", Chance = 13.5 },
			{ Pet = "Peacock", Chance = 3 },
			{ Pet = "GoldMonkey", Chance = 1 },
			{ Pet = "GoldGriffin", Chance = 0.5 },
		},
	},
	{
		Id = "Galaxy",
		Name = "Galaxie-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(110, 60, 255),
		Currency = "Gems",
		BaseCost = 150,
		Chances = {
			{ Pet = "Alien", Chance = 50 },
			{ Pet = "SpaceOctopus", Chance = 32 },
			{ Pet = "StarWhale", Chance = 13.488 },
			{ Pet = "Robot", Chance = 3 },
			{ Pet = "StarShark", Chance = 1 },
			{ Pet = "BlackHole", Chance = 0.5 },
			{ Pet = "PrimeCrystal", Chance = 0.012 },
		},
	},
	{
		Id = "Rainbow",
		Name = "Regenbogen-Ei",
		Icon = "🥚",
		Color = Color3.fromRGB(255, 60, 200),
		Currency = "Gems",
		BaseCost = 400,
		Chances = {
			{ Pet = "RainbowCat", Chance = 50 },
			{ Pet = "Butterfly", Chance = 32 },
			{ Pet = "Flamingo", Chance = 13.4 },
			{ Pet = "NeonParrot", Chance = 3 },
			{ Pet = "MagicBat", Chance = 1 },
			{ Pet = "RainbowGhost", Chance = 0.5 },
			{ Pet = "CosmoKraken", Chance = 0.088 },
			{ Pet = "DivineChicken", Chance = 0.012 },
		},
	},
} :: { EggDef }

----------------------------------------------------------------------
-- Pet-Handel zwischen Spielern (nur Pets, nie Geld)
--   Jeder Handel kostet beide Spieler 1 Trading-Ticket. Tickets gibt's
--   günstig für Geld im Shop.
----------------------------------------------------------------------
Config.Trading = {
	TicketCost = 250, -- Geld pro Ticket (bewusst günstig)
	StartTickets = 5, -- so viele Tickets hat jeder neue Spieler
	MaxTickets = 99,
	MaxPetsPerSide = 8,
	InviteTimeout = 30, -- Sekunden, bis eine Anfrage verfällt
	ConfirmCountdown = 3, -- Sekunden nach "Bereit" beider Seiten (Schutz vor Tricks)
}

----------------------------------------------------------------------
-- Admin-System
--   Der Owner (du) hat IMMER alle Rechte, kann nicht entfernt und von
--   Admins nicht negativ beeinflusst werden (nichts wegnehmen, kein Kick).
--   Admins vergibt nur der Owner im Admin-Menü, inkl. einzelner Rechte.
----------------------------------------------------------------------
export type AdminPermissionDef = { Id: string, Name: string, Icon: string, Default: boolean }
export type PowerDef = { Id: string, Name: string, Icon: string, Description: string }

Config.Admin = {
	OwnerName = "recher1001",
	-- Optional, aber sicherer: deine Roblox-UserId (Zahl aus roblox.com/users/<ID>/profile).
	-- Bei 0 wird die ID beim Serverstart automatisch über den Namen ermittelt.
	OwnerUserId = 0,
	-- In Roblox Studio ist jeder Test-Spieler Owner (zum Testen). false = nur echter Owner.
	StudioEveryoneOwner = true,
	StoreName = "IdleMiner_Admins_v1",
	Permissions = {
		{ Id = "Cash", Name = "Geld geben/nehmen", Icon = "💰", Default = true },
		{ Id = "Gems", Name = "Gems geben/nehmen", Icon = "💎", Default = true },
		{ Id = "Progress", Name = "Ebenen, Manager, Cooldowns", Icon = "🔓", Default = true },
		{ Id = "Powers", Name = "Kräfte geben/nehmen", Icon = "⚡", Default = true },
		{ Id = "Pets", Name = "Pets & Tickets geben", Icon = "🐾", Default = true },
		{ Id = "Events", Name = "Events starten", Icon = "🔥", Default = false },
		{ Id = "Brainrots", Name = "Brainrots & Glück", Icon = "🧠", Default = false },
		{ Id = "Kick", Name = "Spieler kicken", Icon = "👢", Default = false },
		{ Id = "Reset", Name = "Spielstand zurücksetzen", Icon = "♻️", Default = false },
	} :: { AdminPermissionDef },
	-- OP-Kräfte, die Admins vergeben/wegnehmen können (werden gespeichert)
	Powers = {
		{
			Id = "Carpet",
			Name = "Fliegender Teppich",
			Icon = "🧞",
			Description = "Fliegen! Leertaste/▲ hoch, Q/▼ runter",
		},
		{
			Id = "Speed",
			Name = "Super-Speed",
			Icon = "⚡",
			Description = "Item im Inventar: ausrüsten = 4x schneller",
		},
		{
			Id = "Jump",
			Name = "Mega-Sprung",
			Icon = "🦘",
			Description = "Item im Inventar: ausrüsten = Mega-Sprung",
		},
		{ Id = "Shield", Name = "Unbestehlbar", Icon = "🛡️", Description = "Niemand kann dich bestehlen" },
		{ Id = "MineTurbo", Name = "Turbo-Mine", Icon = "🚀", Description = "Alle Arbeiter 3x schneller" },
		{ Id = "GoldenTouch", Name = "Goldener Händler", Icon = "💰", Description = "3x Einkommen" },
		{
			Id = "Hammer",
			Name = "Admin-Hammer",
			Icon = "🔨",
			Description = "Item: friert alle Gegner im großen Umkreis 15 s ein",
		},
	} :: { PowerDef },
	HammerRadius = 45,
	HammerFreeze = 15,
	HammerCooldown = 4,
	-- Was andere Admins dem Owner antun dürfen (stellt der Owner im
	-- Admin-Menü ein, Standard: alles verboten). Actions = Admin-Befehle.
	OwnerProtection = {
		{ Id = "Cash", Name = "Geld wegnehmen", Icon = "💰", Actions = { "halfcash", "zerocash" } },
		{ Id = "Gems", Name = "Gems wegnehmen", Icon = "💎", Actions = { "zerogems" } },
		{
			Id = "Progress",
			Name = "Rebirth, Upgrades, Manager",
			Icon = "⬆️",
			Actions = { "zerorebirth", "resetupgrades", "firemanagers", "brainrottake" },
		},
		{ Id = "Items", Name = "Kräfte & Items", Icon = "⚔️", Actions = { "powertake", "itemtake" } },
		{ Id = "Pets", Name = "Pets wegnehmen", Icon = "🐾", Actions = { "pettake" } },
		{ Id = "Player", Name = "Einfrieren & Herholen", Icon = "🧊", Actions = { "freeze", "bring" } },
		{ Id = "Kick", Name = "Mich kicken", Icon = "👢", Actions = { "kick" } },
		{ Id = "Reset", Name = "Spielstand zurücksetzen", Icon = "♻️", Actions = { "reset" } },
	} :: { { Id: string, Name: string, Icon: string, Actions: { string } } },
	WalkSpeed = 64,
	JumpPower = 125,
	MineTurboMultiplier = 3,
	GoldenTouchMultiplier = 3,
	CarpetSpeed = 70,
}

----------------------------------------------------------------------
-- Datenspeicherung
----------------------------------------------------------------------
Config.Data = {
	StoreName = "IdleMiner_PlayerData_v1",
	KeyPrefix = "Player_",
	AutosaveInterval = 60,
	SaveSoonDelay = 7, -- nach wichtigen Aktionen so schnell speichern (Sekunden)
	MaxRetries = 5,
	RetryBaseDelay = 1, -- exponentielles Backoff: 1, 2, 4, 8 ...
	SessionLockTimeout = 600, -- ein fremder Lock gilt nach X Sekunden als verwaist
	LockWaitAttempts = 6, -- so oft wird bei fremdem Lock gewartet
	LockWaitDelay = 5,
	MaxReceiptHistory = 50,
}

----------------------------------------------------------------------
-- Netzwerk / Exploit-Schutz: Token-Bucket pro Spieler und Aktion
--   Rate = Tokens pro Sekunde, Burst = maximale Tokens
----------------------------------------------------------------------
Config.RateLimits = {
	Default = { Rate = 4, Burst = 8 },
	Work = { Rate = 12, Burst = 20 },
	Upgrade = { Rate = 10, Burst = 20 },
	HireManager = { Rate = 2, Burst = 4 },
	RequestSync = { Rate = 1, Burst = 3 },
	AdminAction = { Rate = 8, Burst = 16 },
	AdminInfo = { Rate = 4, Burst = 8 },
	ToggleCarpet = { Rate = 2, Burst = 4 },
	BuyCombatItem = { Rate = 2, Burst = 4 },
	OpenEgg = { Rate = 3, Burst = 5 },
	EquipPet = { Rate = 10, Burst = 20 },
	TradeOffer = { Rate = 8, Burst = 16 },
	TradeRequest = { Rate = 1, Burst = 3 },
} :: { [string]: { Rate: number, Burst: number } }

----------------------------------------------------------------------
-- Welt / Plots
----------------------------------------------------------------------
Config.World = {
	MaxPlots = 6,
	PlotSpacing = 130,
	LevelHeight = 14,
	LabelUpdateInterval = 0.5,
	TickInterval = 0.1,
	SyncInterval = 0.25,
}

----------------------------------------------------------------------
-- Beleuchtung
----------------------------------------------------------------------
Config.Lighting = {
	ClockTime = 14.6,
	Brightness = 3,
	Ambient = Color3.fromRGB(96, 84, 120),
	OutdoorAmbient = Color3.fromRGB(150, 140, 170),
	FogColor = Color3.fromRGB(190, 170, 255),
	Bloom = { Intensity = 0.8, Size = 30, Threshold = 1.4 },
	ColorCorrection = {
		Brightness = 0.05,
		Contrast = 0.16,
		Saturation = 0.38, -- kräftige, satte Farben
		TintColor = Color3.fromRGB(255, 246, 255),
	},
	Atmosphere = {
		Density = 0.26,
		Offset = 0.12,
		Color = Color3.fromRGB(200, 180, 255),
		Decay = Color3.fromRGB(150, 100, 200),
		Glare = 0.4,
		Haze = 1.2,
	},
	SunRays = { Intensity = 0.08, Spread = 0.9 },
}

----------------------------------------------------------------------
-- Sounds (rbxasset:// sind eingebaute Roblox-Sounds; durch eigene
-- "rbxassetid://123" ersetzen. Leerer String = stumm)
----------------------------------------------------------------------
Config.Sounds = {
	Click = "rbxasset://sounds/clickfast.wav",
	Purchase = "rbxasset://sounds/electronicpingshort.wav",
	Error = "rbxasset://sounds/clickfast.wav",
	Coin = "rbxasset://sounds/electronicpingshort.wav",
	Reveal = "rbxasset://sounds/electronicpingshort.wav",
	Alarm = "rbxasset://sounds/clickfast.wav",
	Rebirth = "rbxasset://sounds/electronicpingshort.wav",
	Swing = "rbxasset://sounds/swordslash.wav",
	Hit = "rbxasset://sounds/swordlunge.wav",
} :: { [string]: string }

return Config
