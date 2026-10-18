--!strict
--[[
	RebirthService
	==============
	Prestige: setzt Geld, Ebenen, Upgrades und Lager zurück und gibt dafür
	Prestige-Punkte (dauerhafter Einkommens-Multiplikator) und Gems.
	Manager bleiben erhalten (Schacht-Manager tieferer Ebenen gehen in die Reserve).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BigNum = require(Shared.BigNum)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)

local DataTemplate = require(script.Parent.Parent.Modules.DataTemplate)
local DataService = require(script.Parent.DataService)
local ManagerService = require(script.Parent.ManagerService)
local MineService = require(script.Parent.MineService)
local NetService = require(script.Parent.NetService)
local PlotService = require(script.Parent.PlotService)
local SessionService = require(script.Parent.SessionService)

type Session = SessionService.Session

local RebirthService = {}

--- force = Admin: Rebirth sofort, auch ohne die nötige Summe
function RebirthService.rebirth(session: Session, force: boolean?): (boolean, string?)
	local data = session.Data
	local points = if force then Formulas.rebirthPointsFor(data.RunCash) else Formulas.rebirthPointsAvailable(data)
	if points <= 0 and not force then
		return false,
			"Der Rebirth kostet "
				.. BigNum.formatMoney(Formulas.rebirthCost(data), Config.CurrencySymbol)
				.. " – spare noch etwas!"
	end
	local gems = Formulas.rebirthGems(points)

	data.RebirthPoints += points
	data.Rebirths += 1
	data.Cash = BigNum.new(Config.StartingCash)
	data.RunCash = BigNum.zero()
	data.Shafts = { DataTemplate.newStation("Shaft") }
	data.Elevator = DataTemplate.newStation("Elevator")
	data.Warehouse = DataTemplate.newStation("Warehouse")
	for _, m in data.Managers do
		if m.AssignedTo and not Formulas.getStation(data, m.AssignedTo) then
			m.AssignedTo = nil
		end
	end
	SessionService.addGems(session, gems)
	ManagerService.autoFill(session)

	session.ViewSection = 0
	SessionService.shaftsChanged(session)
	SessionService.managersChanged(session)
	MineService.resetCycles(session)
	PlotService.refreshLevels(session)
	session.Dirty = true
	DataService.saveSoon(session.Profile)

	local mult = Formulas.rebirthMultiplier(data.RebirthPoints)
	SessionService.effect(session.Player, "Rebirth", { Multiplier = BigNum.format(BigNum.new(mult)) })
	SessionService.effect(session.Player, "Gems", { Amount = gems })
	return true, nil
end

function RebirthService.start()
	NetService.register("Rebirth", {}, function(session)
		return RebirthService.rebirth(session)
	end)
end

return RebirthService
