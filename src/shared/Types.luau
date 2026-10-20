--!strict
--[[
	Types
	=====
	Gemeinsame Datentypen für Server und Client.
]]

local BigNum = require(script.Parent.BigNum)

export type BigNum = BigNum.BigNum

-- "Shaft" | "Elevator" | "Warehouse"
export type Area = string

export type StationData = {
	Levels: { [string]: number }, -- TrackId -> Level
	Stock: BigNum, -- Schacht: Schachtlager, Aufzug: Aufzugslager (stehlbar!), Lager: ungenutzt
}

export type ManagerData = {
	Id: string,
	Name: string,
	Area: Area,
	Rarity: string,
	Ability: string,
	FriendUserId: number?, -- Avatar eines Freundes (nil = Standardfigur)
	Brainrot: string?, -- BrainrotDef.Id (seltener Laufband-Manager) oder nil
	Mutation: string?, -- MutationDef.Id (Gold, Diamant, ...) oder nil
	AssignedTo: string?, -- StationKey ("Shaft:2", "Elevator", "Warehouse") oder nil
	ActiveUntil: number, -- Server-Zeit (Epoch-Sekunden)
	CooldownUntil: number,
}

export type PetData = {
	Id: string, -- eindeutige Nummer im Inventar ("P12")
	Pet: string, -- PetDef.Id aus Config.Pets.List
	Equipped: boolean,
}

export type PlayerData = {
	Version: number,
	Cash: BigNum,
	RunCash: BigNum, -- seit dem letzten Rebirth verdient
	TotalCash: BigNum, -- insgesamt verdient
	Gems: number,
	RebirthPoints: number,
	Rebirths: number,
	Shafts: { StationData },
	Elevator: StationData,
	Warehouse: StationData,
	Managers: { ManagerData },
	ManagersHired: { [string]: number },
	NextManagerId: number,
	Boosts: { [string]: number }, -- BoostId -> läuft ab um (Epoch)
	LastOnline: number,
	PlaytimeSeconds: number,
	PlaytimeGemTimer: number,
	DailyStreak: number,
	LastDailyClaim: number,
	LockCooldownUntil: number,
	ReceiptIds: { string },
	Powers: { [string]: boolean }, -- Admin-Kräfte (Teppich, Speed ...)
	Pets: { PetData },
	NextPetId: number,
	PetSlotsBought: number, -- mit Spielgeld gekaufte Ausrüst-Slots
	PetSlotsRobux: number, -- mit Robux gekaufte Ausrüst-Slots
	TradeTickets: number,
	EggsOpened: number,
	Items: { [string]: boolean }, -- gekaufte Kampf-Items (Slaps)
	Stats: {
		StealsDone: number,
		TimesRobbed: number,
	},
}

-- Laufzeitzustand eines Arbeitszyklus (nicht gespeichert)
export type CycleState = {
	Running: boolean,
	Start: number,
	End: number,
	Id: number,
}

-- Admin-Infos für den Client (nil = kein Admin)
export type AdminEntry = { UserId: number, Name: string, Permissions: { [string]: boolean } }
export type AdminInfo = {
	IsOwner: boolean,
	Permissions: { [string]: boolean },
	Admins: { AdminEntry }?, -- nur für den Owner
	OwnerAllow: { [string]: boolean }?, -- nur für den Owner: was andere Admins ihm antun dürfen
}

-- Laufender Pet-Handel aus Sicht eines Spielers
export type TradeView = {
	Id: number,
	PartnerUserId: number,
	PartnerName: string,
	MyOffer: { PetData },
	TheirOffer: { PetData },
	MyReady: boolean,
	TheirReady: boolean,
	ConfirmAt: number?, -- Server-Zeit, zu der der Handel ausgeführt wird
}

-- Was der Client vom Server bekommt
export type Snapshot = {
	Data: PlayerData, -- Shafts/Managers fehlen, wenn unverändert (Client ergänzt sie)
	Passes: { [string]: boolean },
	ProtectedUntil: number,
	LockedUntil: number,
	Event: { Id: string, EndsAt: number }?,
	PlotIndex: number,
	DailyAvailable: boolean,
	Admin: AdminInfo?,
	Section: number, -- angezeigter Abschnitt der Grube
	ShaftStockAny: boolean, -- liegt irgendwo Erz in den Schachtlagern?
}

-- Kontext für Berechnungen (Boosts, Gamepasses, Events)
export type CalcContext = {
	Now: number,
	Passes: { [string]: boolean },
	EventCashMultiplier: number,
	EventSpeedMultiplier: number,
}

return {}
