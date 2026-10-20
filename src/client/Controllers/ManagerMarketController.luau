--!strict
--[[
	ManagerMarketController
	=======================
	Zeigt über jedem Manager auf dem 👔 Manager-Laufband den Preis FÜR DICH
	(Einstell-Kosten x Seltenheit) - grün, wenn du ihn dir leisten kannst,
	sonst rot. Auch der Kaufen-Prompt zeigt den Preis an.
	Außerdem lässt er alle Teile mit dem Tag "RainbowPart" (🌈 Regenbogen-
	Mutation) in Regenbogenfarben leuchten.
]]

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BigNum = require(Shared.BigNum)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)

local ClientState = require(script.Parent.Parent.ClientState)
local Theme = require(script.Parent.Parent.UI.Theme)
local Util = require(script.Parent.Parent.UI.Util)

local ManagerMarketController = {}

type Tag = { Model: Model, Gui: BillboardGui, Label: TextLabel, Prompt: ProximityPrompt? }

local tags: { [Model]: Tag } = {}
local container: Folder

local function refresh(tag: Tag)
	local snap = ClientState.Snapshot
	local area = tag.Model:GetAttribute("Area")
	local rarity = tag.Model:GetAttribute("Rarity")
	if not snap or type(area) ~= "string" or type(rarity) ~= "string" then
		return
	end
	local mutation = tag.Model:GetAttribute("Mutation")
	local price = Formulas.marketPrice(snap.Data, area, rarity, if type(mutation) == "string" then mutation else nil)
	local affordable = BigNum.gte(snap.Data.Cash, price)
	local text = BigNum.formatMoney(price, Config.CurrencySymbol)
	tag.Label.Text = "💵 " .. text
	tag.Label.TextColor3 = if affordable then Theme.Colors.Green else Theme.Colors.Red
	if tag.Prompt then
		tag.Prompt.ActionText = "Kaufen (" .. text .. ")"
	end
end

local function track(model: Instance)
	if not model:IsA("Model") or tags[model] then
		return
	end
	if not model.PrimaryPart then
		task.wait(1)
	end
	local anchor = model.PrimaryPart or model:FindFirstChildWhichIsA("BasePart", true)
	if not anchor or not model.Parent or tags[model] then
		return
	end
	local gui: BillboardGui = Util.new("BillboardGui", {
		Name = "Price",
		Adornee = anchor,
		Size = UDim2.fromScale(6, 1.2),
		StudsOffset = Vector3.new(0, if model:GetAttribute("Brainrot") then 9.4 else 4.6, 0),
		LightInfluence = 0,
		MaxDistance = 90,
		ResetOnSpawn = false,
		Parent = container,
	})
	local label = Util.label({
		Size = UDim2.fromScale(1, 1),
		Text = "",
		TextScaled = true,
		Font = Theme.Fonts.Title,
		Parent = gui,
	})
	Util.textStroke(2).Parent = label
	local prompt = model:FindFirstChildWhichIsA("ProximityPrompt", true)
	local tag: Tag = { Model = model, Gui = gui, Label = label, Prompt = prompt }
	tags[model] = tag
	refresh(tag)
end

local function untrack(model: Instance)
	local tag = tags[model :: Model]
	if tag then
		tag.Gui:Destroy()
		tags[model :: Model] = nil
	end
end

function ManagerMarketController.start()
	container = Instance.new("Folder")
	container.Name = "ManagerMarketPrices"
	container.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

	task.spawn(function()
		local folder = workspace:WaitForChild("ManagerMarket", 60)
		if not folder then
			return
		end
		folder.ChildAdded:Connect(function(child)
			task.spawn(track, child)
		end)
		folder.ChildRemoved:Connect(untrack)
		for _, child in folder:GetChildren() do
			task.spawn(track, child)
		end
	end)

	-- 🌈 Regenbogen-Mutation: Farbe läuft durch (10x pro Sekunde reicht)
	task.spawn(function()
		while true do
			local hue = (os.clock() * 0.25) % 1
			for i, part in CollectionService:GetTagged("RainbowPart") do
				if part:IsA("BasePart") then
					part.Color = Color3.fromHSV((hue + i * 0.07) % 1, 0.85, 1)
				end
			end
			task.wait(0.1)
		end
	end)

	ClientState.Changed:Connect(function()
		for _, tag in tags do
			refresh(tag)
		end
	end)
end

return ManagerMarketController
