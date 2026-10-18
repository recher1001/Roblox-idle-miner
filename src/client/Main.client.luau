--!strict
--[[
	Client-Einstiegspunkt: baut die komplette UI per Code und startet die
	Controller. Der Client sendet nur Anfragen - alle Werte kommen vom Server.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

ReplicatedStorage:WaitForChild("Shared")
ReplicatedStorage:WaitForChild("Remotes")

local Client = script.Parent
local ClientState = require(Client.ClientState)
local Remote = require(Client.Remote)

local UI = Client.UI
local Root = require(UI.Root)
local HUD = require(UI.HUD)
local Panels = UI.Panels
local UpgradesPanel = require(Panels.UpgradesPanel)
local ManagersPanel = require(Panels.ManagersPanel)
local RebirthPanel = require(Panels.RebirthPanel)
local ShopPanel = require(Panels.ShopPanel)
local DailyPanel = require(Panels.DailyPanel)
local PetsPanel = require(Panels.PetsPanel)
local TradePanel = require(Panels.TradePanel)
local AdminPanel = require(Panels.AdminPanel)

local Controllers = Client.Controllers
local CameraController = require(Controllers.CameraController)
local CarpetController = require(Controllers.CarpetController)
local SprintController = require(Controllers.SprintController)
local NpcController = require(Controllers.NpcController)
local PetFollowController = require(Controllers.PetFollowController)
local AfkController = require(Controllers.AfkController)
local PromptController = require(Controllers.PromptController)
local ManagerMarketController = require(Controllers.ManagerMarketController)
local Effects = require(Controllers.Effects)
local MineVisuals = require(Controllers.MineVisuals)
local StationBadges = require(Controllers.StationBadges)

ClientState.start()
Root.start()

HUD.start(CameraController.toggle, CameraController.isActive)
UpgradesPanel.start()
ManagersPanel.start()
RebirthPanel.start()
ShopPanel.start()
DailyPanel.start()
PetsPanel.start()
TradePanel.start()
AdminPanel.start() -- nur für Owner/Admins sichtbar

Effects.start()
StationBadges.start()
CameraController.start()
CarpetController.start()
SprintController.start()
NpcController.start()
PetFollowController.start()
AfkController.start()
PromptController.start()
ManagerMarketController.start()
MineVisuals.start()

-- Einmal den kompletten Stand (inkl. Manager- und Ebenen-Listen) anfordern,
-- falls der erste Sync vor dem Verbinden kam
ClientState.NeedsFullSync:Connect(function()
	Remote.send("RequestSync")
end)
task.spawn(function()
	task.wait(1)
	Remote.request("RequestSync")
end)
