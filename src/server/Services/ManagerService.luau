--!strict
--[[
	ManagerService
	==============
	Manager einstellen (zufällige Seltenheit + Fähigkeit), zuweisen,
	abziehen, entlassen und Fähigkeiten aktivieren.

	  * Ein Manager automatisiert seine Station (MineService startet Zyklen selbst)
	  * Passiver Tempo-Bonus je nach Seltenheit
	  * Aktive Fähigkeit (Turbo, Goldader, Schwerlast, Sparfuchs) mit Dauer
	    und Abklingzeit - boostet alle Arbeiter der Station
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Clock = require(Shared.Clock)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)
local Net = require(Shared.Net)
local Types = require(Shared.Types)

local AvatarService = require(script.Parent.AvatarService)
local DataService = require(script.Parent.DataService)
local NetService = require(script.Parent.NetService)
local PlotService = require(script.Parent.PlotService)
local SessionService = require(script.Parent.SessionService)

type Session = SessionService.Session
type ManagerData = Types.ManagerData

local ManagerService = {}

local rng = Random.new()

local AREAS = { Shaft = true, Elevator = true, Warehouse = true }
local AREA_LIST = { "Shaft", "Elevator", "Warehouse" }

local function rollRarity(lucky: boolean): Config.RarityDef
	local rarities = Config.Managers.Rarities
	local total = 0
	local weights: { number } = {}
	for i, r in rarities do
		local w = r.Weight
		if lucky and i > 1 then
			w *= Config.Managers.LuckyMultiplier
		end
		weights[i] = w
		total += w
	end
	local roll = rng:NextNumber(0, total)
	for i, r in rarities do
		roll -= weights[i]
		if roll <= 0 then
			return r
		end
	end
	return rarities[1]
end

--- Erste Station des Bereichs ohne Manager (Schächte von oben nach unten)
function ManagerService.firstFreeStation(data: Types.PlayerData, area: string): string?
	if area == "Shaft" then
		for i = 1, #data.Shafts do
			local key = Formulas.shaftKey(i)
			if not Formulas.managerFor(data, key) then
				return key
			end
		end
		return nil
	end
	return if Formulas.managerFor(data, area) then nil else area
end

-- Vom StealService gesetzt: Manager, die gerade geklaut/getragen werden, nicht umsetzen
ManagerService.isBusy = function(_session: Session, _managerId: string): boolean
	return false
end

--- silent = keine Reveal-Animation (z. B. Admin "Manager überall")
--- rarityId / free: nur für Admin (bestimmte Seltenheit, kostenlos)
function ManagerService.hire(
	session: Session,
	area: string,
	silent: boolean?,
	rarityId: string?,
	free: boolean?,
	brainrotId: string?,
	mutationId: string?
): (boolean, string?, any?)
	if not AREAS[area] then
		return false, "Ungültiger Bereich"
	end
	local data = session.Data
	if #data.Managers >= Config.Managers.MaxOwned then
		return false, string.format("Maximal %d Manager! Entlasse einen.", Config.Managers.MaxOwned)
	end
	if not free then
		local cost = Formulas.managerHireCost(data, area)
		if not SessionService.spendCash(session, cost) then
			return false, "Nicht genug Geld"
		end
	end
	local brainrot = Formulas.brainrotDef(brainrotId)
	local rarity = if brainrot
		then Formulas.rarityDef(brainrot.Rarity)
		elseif rarityId then Formulas.rarityDef(rarityId)
		else rollRarity(session.Passes.LuckyManagers == true)
	local abilities = Config.Managers.AbilitiesByArea[area]
	local names = Config.Managers.Names
	-- Manager bekommen den Avatar + Namen eines Freundes des Spielers
	local friend = if Config.Avatars.Enabled and not brainrot then AvatarService.pickFriend(session) else nil
	local manager: ManagerData = {
		Id = "M" .. tostring(data.NextManagerId),
		Name = if brainrot
			then brainrot.Name
			elseif friend then string.sub(friend.Name, 1, 24)
			else names[rng:NextInteger(1, #names)],
		FriendUserId = if friend then friend.UserId else nil,
		Brainrot = if brainrot then brainrot.Id else nil,
		Mutation = if Formulas.mutationDef(mutationId) then mutationId else nil,
		Area = area,
		Rarity = rarity.Id,
		Ability = abilities[rng:NextInteger(1, #abilities)],
		AssignedTo = ManagerService.firstFreeStation(data, area),
		ActiveUntil = 0,
		CooldownUntil = 0,
	}
	data.NextManagerId += 1
	data.ManagersHired[area] = (data.ManagersHired[area] or 0) + 1
	table.insert(data.Managers, manager)
	SessionService.managersChanged(session)
	if not silent then
		PlotService.updateVisuals(session)
		Net.event("ManagerReveal"):FireClient(session.Player, manager)
		DataService.saveSoon(session.Profile)
	end
	return true, nil, manager
end

function ManagerService.assign(session: Session, managerId: string, key: string): (boolean, string?)
	local data = session.Data
	local manager = Formulas.findManager(data, managerId)
	if not manager then
		return false, "Manager nicht gefunden"
	end
	local area = Formulas.parseKey(key)
	if area ~= manager.Area or not Formulas.getStation(data, key) then
		return false, "Dieser Manager passt nicht zu dieser Station"
	end
	local current = Formulas.managerFor(data, key)
	if current and current ~= manager then
		current.AssignedTo = nil -- Tausch: alter Manager geht in die Reserve
	end
	manager.AssignedTo = key
	SessionService.managersChanged(session)
	PlotService.updateVisuals(session)
	return true, nil
end

function ManagerService.unassign(session: Session, managerId: string): (boolean, string?)
	local manager = Formulas.findManager(session.Data, managerId)
	if not manager then
		return false, "Manager nicht gefunden"
	end
	manager.AssignedTo = nil
	SessionService.managersChanged(session)
	PlotService.updateVisuals(session)
	return true, nil
end

function ManagerService.fire(session: Session, managerId: string): (boolean, string?)
	local data = session.Data
	for i, m in data.Managers do
		if m.Id == managerId then
			table.remove(data.Managers, i)
			SessionService.managersChanged(session)
			PlotService.updateVisuals(session)
			return true, nil
		end
	end
	return false, "Manager nicht gefunden"
end

local function activate(session: Session, manager: ManagerData, now: number): boolean
	if not manager.AssignedTo or manager.CooldownUntil > now then
		return false
	end
	local rarity = Formulas.rarityDef(manager.Rarity)
	manager.ActiveUntil = now + rarity.AbilityDuration
	manager.CooldownUntil = manager.ActiveUntil + rarity.AbilityCooldown
	SessionService.effect(session.Player, "Ability", { Key = manager.AssignedTo, Ability = manager.Ability })
	return true
end

function ManagerService.activateAbility(session: Session, managerId: string): (boolean, string?)
	local manager = Formulas.findManager(session.Data, managerId)
	if not manager then
		return false, "Manager nicht gefunden"
	end
	if not manager.AssignedTo then
		return false, "Manager muss einer Station zugewiesen sein"
	end
	local now = Clock.now()
	if manager.CooldownUntil > now then
		return false, "Fähigkeit lädt noch: " .. Formulas.formatDuration(manager.CooldownUntil - now)
	end
	activate(session, manager, now)
	SessionService.managersChanged(session)
	PlotService.updateVisuals(session)
	return true, nil
end

--- "Alle boosten": aktiviert alle bereiten Fähigkeiten
function ManagerService.activateAll(session: Session): (boolean, string?, any?)
	local now = Clock.now()
	local count = 0
	for _, manager in session.Data.Managers do
		if activate(session, manager, now) then
			count += 1
		end
	end
	if count == 0 then
		return false, "Keine Fähigkeit bereit"
	end
	SessionService.managersChanged(session)
	PlotService.updateVisuals(session)
	return true, string.format("%d Fähigkeiten aktiviert!", count), count
end

----------------------------------------------------------------------
-- Automatisch / beste Manager einsetzen
----------------------------------------------------------------------
local function byRarity(list: { ManagerData })
	table.sort(list, function(a, b)
		local ra, rb = Formulas.rarityIndex(a.Rarity), Formulas.rarityIndex(b.Rarity)
		if ra ~= rb then
			return ra > rb
		end
		return a.Id < b.Id
	end)
end

--- Stationen eines Bereichs, wichtigste zuerst (tiefe Ebenen bringen am meisten)
local function stationsFor(data: Types.PlayerData, area: string): { string }
	if area ~= "Shaft" then
		return { area }
	end
	local keys = {}
	for i = #data.Shafts, 1, -1 do
		table.insert(keys, Formulas.shaftKey(i))
	end
	return keys
end

--- Freie Stationen mit Managern aus der Reserve besetzen (beste zuerst).
--- Bestehende Zuweisungen bleiben. Gibt die Anzahl neu besetzter Stationen zurück.
function ManagerService.autoFill(session: Session): number
	local data = session.Data
	local filled = 0
	for _, area in AREA_LIST do
		local reserve: { ManagerData } = {}
		for _, m in data.Managers do
			if m.Area == area and not m.AssignedTo and not ManagerService.isBusy(session, m.Id) then
				table.insert(reserve, m)
			end
		end
		byRarity(reserve)
		local nextIndex = 1
		for _, key in stationsFor(data, area) do
			if nextIndex > #reserve then
				break
			end
			if not Formulas.managerFor(data, key) then
				reserve[nextIndex].AssignedTo = key
				nextIndex += 1
				filled += 1
				Formulas.invalidateManagers(data)
			end
		end
	end
	if filled > 0 then
		SessionService.managersChanged(session)
		PlotService.updateVisuals(session)
	end
	return filled
end

--- "Beste Manager einsetzen": die seltensten Manager kommen an die
--- wichtigsten Stationen, der Rest geht in die Reserve.
function ManagerService.assignBest(session: Session): (boolean, string?)
	local data = session.Data
	local count = 0
	for _, area in AREA_LIST do
		local list: { ManagerData } = {}
		for _, m in data.Managers do
			if m.Area == area and not ManagerService.isBusy(session, m.Id) then
				m.AssignedTo = nil
				table.insert(list, m)
			end
		end
		byRarity(list)
		for i, key in stationsFor(data, area) do
			local m = list[i]
			if not m then
				break
			end
			m.AssignedTo = key
			count += 1
		end
	end
	SessionService.managersChanged(session)
	PlotService.updateVisuals(session)
	if count == 0 then
		return false, "Du hast noch keine Manager"
	end
	SessionService.notify(session.Player, string.format("⭐ %d beste Manager eingesetzt!", count), "success")
	return true, nil
end

function ManagerService.start()
	-- beim Beitreten: freie Stationen mit Reserve-Managern besetzen
	SessionService.onStart(22, function(session)
		ManagerService.autoFill(session)
	end)
	NetService.register("AssignBestManagers", {}, function(session)
		return ManagerService.assignBest(session)
	end)
	NetService.register("HireManager", { Area = "string" }, function()
		return false, "Manager kaufst du am 👔 Manager-Laufband vor den Minen!"
	end)
	NetService.register("AssignManager", { ManagerId = "string", Key = "string" }, function(session, payload)
		return ManagerService.assign(session, payload.ManagerId, payload.Key)
	end)
	NetService.register("UnassignManager", { ManagerId = "string" }, function(session, payload)
		return ManagerService.unassign(session, payload.ManagerId)
	end)
	NetService.register("FireManager", { ManagerId = "string" }, function(session, payload)
		return ManagerService.fire(session, payload.ManagerId)
	end)
	NetService.register("ActivateAbility", { ManagerId = "string" }, function(session, payload)
		return ManagerService.activateAbility(session, payload.ManagerId)
	end)
	NetService.register("ActivateAll", {}, function(session)
		return ManagerService.activateAll(session)
	end)
end

return ManagerService
