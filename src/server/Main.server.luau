--!strict
--[[
	Server-Einstiegspunkt. Startet alle Services in der richtigen Reihenfolge.
	Jeder Service registriert seine eigenen Hooks und Remote-Aktionen.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Net = require(ReplicatedStorage:WaitForChild("Shared").Net)

local Services = script.Parent.Services
local World = script.Parent.World

local WorldSetup = require(World.WorldSetup)
local DataService = require(Services.DataService)
local SessionService = require(Services.SessionService)
local NetService = require(Services.NetService)
local AvatarService = require(Services.AvatarService)
local PlotService = require(Services.PlotService)
local MineService = require(Services.MineService)
local UpgradeService = require(Services.UpgradeService)
local ManagerService = require(Services.ManagerService)
local ManagerMarketService = require(Services.ManagerMarketService)
local RebirthService = require(Services.RebirthService)
local OfflineService = require(Services.OfflineService)
local ShopService = require(Services.ShopService)
local StealService = require(Services.StealService)
local CombatService = require(Services.CombatService)
local RewardService = require(Services.RewardService)
local EventService = require(Services.EventService)
local PetService = require(Services.PetService)
local TradeService = require(Services.TradeService)
local AfkService = require(Services.AfkService)
local LeaderboardService = require(Services.LeaderboardService)
local AdminService = require(Services.AdminService)

Net.setupServer()
WorldSetup.applyLighting()

DataService.start()
AvatarService.start()
PlotService.start()
MineService.start()
UpgradeService.start()
ManagerService.start()
ManagerMarketService.start()
RebirthService.start()
OfflineService.start()
ShopService.start()
PetService.start()
TradeService.start()
AfkService.start()
LeaderboardService.start()
StealService.start()
CombatService.start()
RewardService.start()
EventService.start()
AdminService.start()
NetService.start()

-- SessionService zuletzt: erst dann kommen Spieler-Sessions herein
SessionService.start()

print("[IdleMiner] Server gestartet")
