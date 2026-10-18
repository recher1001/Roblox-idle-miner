--!strict
--[[
	ManagerMarketService
	====================
	Manager-Laufband wie in Steal a Brainrot: Auf dem roten Teppich vor allen
	Minen laufen ständig Manager (zufällige Seltenheit + Bereich) entlang.
	Kaufen geht nur dort per Prompt (E) - man muss also seine Basis verlassen.
	Wer zuerst kauft, bekommt ihn. Der Preis richtet sich nach dem Käufer
	(normale Einstell-Kosten x Seltenheits-Faktor), der Client zeigt ihn an.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BigNum = require(Shared.BigNum)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)

local ManagerService = require(script.Parent.ManagerService)
local SessionService = require(script.Parent.SessionService)
local MineBuilder = require(script.Parent.Parent.World.MineBuilder)
local WorldSetup = require(script.Parent.Parent.World.WorldSetup)

local ManagerMarketService = {}

local CFG = Config.ManagerMarket
local AREA_NAMES = { Shaft = "⛏️ Schacht", Elevator = "🛗 Aufzug", Warehouse = "🏪 Händler" }

type Entry = { Model: Model, Area: string, Rarity: string, Distance: number, Sold: boolean }

local entries: { Entry } = {}
local folder: Folder
local rng = Random.new()

local function weightedPick(weights: { [string]: number }, order: { string }): string
	local total = 0
	for _, key in order do
		total += weights[key] or 0
	end
	local roll = rng:NextNumber(0, total)
	for _, key in order do
		roll -= weights[key] or 0
		if roll <= 0 then
			return key
		end
	end
	return order[1]
end

local function rollRarity(): Config.RarityDef
	local weights: { [string]: number } = {}
	local order: { string } = {}
	for _, r in Config.Managers.Rarities do
		weights[r.Id] = r.Weight
		table.insert(order, r.Id)
	end
	return Formulas.rarityDef(weightedPick(weights, order))
end

local function remove(entry: Entry)
	local index = table.find(entries, entry)
	if index then
		table.remove(entries, index)
	end
	if entry.Model.Parent then
		entry.Model:Destroy()
	end
end

local function buy(player: Player, entry: Entry)
	local session = SessionService.get(player)
	if not session or entry.Sold or not entry.Model.Parent then
		return
	end
	local data = session.Data
	if #data.Managers >= Config.Managers.MaxOwned then
		SessionService.notify(player, string.format("Maximal %d Manager!", Config.Managers.MaxOwned), "warn")
		return
	end
	local price = Formulas.marketPrice(data, entry.Area, entry.Rarity)
	if not SessionService.spendCash(session, price) then
		SessionService.notify(
			player,
			"Nicht genug Geld – kostet " .. BigNum.formatMoney(price, Config.CurrencySymbol),
			"warn"
		)
		return
	end
	entry.Sold = true
	remove(entry)
	ManagerService.hire(session, entry.Area, false, entry.Rarity, true)
	local rarity = Formulas.rarityDef(entry.Rarity)
	if Formulas.rarityIndex(entry.Rarity) >= 4 then
		for _, other in Players:GetPlayers() do
			if other ~= player then
				SessionService.notify(
					other,
					string.format(
						"👔 %s hat einen %sen Manager vom Laufband gekauft!",
						player.DisplayName,
						rarity.Name
					),
					"gold"
				)
			end
		end
	end
end

local function spawnManager()
	local path = WorldSetup.Conveyor
	if not path or #entries >= CFG.MaxActive then
		return
	end
	local rarity = rollRarity()
	local area = weightedPick(CFG.AreaWeights, { "Shaft", "Elevator", "Warehouse" })
	local direction = (path.To - path.From).Unit
	local start = CFrame.lookAt(path.From, path.From + direction)
	local figure = MineBuilder.buildFigure("MarketManager", start, rarity.Color, rarity.Color, false)
	for _, d in figure:GetDescendants() do
		if d:IsA("BasePart") then
			d.Anchored = true
			d.CanCollide = false
			if d:GetAttribute("RarityColor") then
				d.Color = rarity.Color
			end
		end
	end
	figure:SetAttribute("Area", area)
	figure:SetAttribute("Rarity", rarity.Id)

	local anchor = figure.PrimaryPart
	if anchor then
		local gui = Instance.new("BillboardGui")
		gui.Name = "Tag"
		gui.Size = UDim2.fromScale(7, 2.2)
		gui.StudsOffset = Vector3.new(0, 6.4, 0)
		gui.MaxDistance = 90
		gui.LightInfluence = 0
		gui.Parent = anchor
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.Font = Enum.Font.FredokaOne
		label.TextScaled = true
		label.RichText = true
		label.Text = string.format('%s\n<font size="14">%s-Manager</font>', rarity.Name, AREA_NAMES[area] or area)
		label.TextColor3 = rarity.Color
		label.TextStrokeTransparency = 0
		label.Parent = gui
		if Formulas.rarityIndex(rarity.Id) >= 4 then
			local sparkle = Instance.new("Sparkles")
			sparkle.SparkleColor = rarity.Color
			sparkle.Parent = anchor
		end
		local prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = "Kaufen"
		prompt.ObjectText = rarity.Name .. " " .. (AREA_NAMES[area] or area)
		prompt.HoldDuration = 0.25
		prompt.MaxActivationDistance = 10
		prompt.RequiresLineOfSight = false
		prompt.Parent = anchor
		local entry: Entry = { Model = figure, Area = area, Rarity = rarity.Id, Distance = 0, Sold = false }
		prompt.Triggered:Connect(function(player)
			buy(player, entry)
		end)
		table.insert(entries, entry)
	end
	figure.Parent = folder
end

local function step(dt: number)
	local path = WorldSetup.Conveyor
	if not path then
		return
	end
	local total = (path.To - path.From).Magnitude
	local direction = (path.To - path.From).Unit
	for i = #entries, 1, -1 do
		local entry = entries[i]
		entry.Distance += CFG.Speed * dt
		if entry.Distance >= total or not entry.Model.Parent then
			remove(entry)
		else
			local pos = path.From + direction * entry.Distance
			-- leichtes Wippen beim Laufen
			local bob = math.abs(math.sin(entry.Distance * 0.9)) * 0.3
			entry.Model:PivotTo(CFrame.lookAt(pos, pos + direction) + Vector3.new(0, bob, 0))
		end
	end
end

function ManagerMarketService.start()
	folder = Instance.new("Folder")
	folder.Name = "ManagerMarket"
	folder.Parent = workspace
	RunService.Heartbeat:Connect(function(dt)
		local ok, err = pcall(function()
			step(dt)
		end)
		if not ok then
			warn("[ManagerMarket]", err)
		end
	end)
	task.spawn(function()
		-- warten, bis die Welt steht, dann das Laufband schon gefüllt starten
		while not WorldSetup.Conveyor do
			task.wait(0.5)
		end
		local path = WorldSetup.Conveyor
		if path then
			local gap = CFG.Speed * CFG.SpawnInterval
			local count = math.floor((path.To - path.From).Magnitude / gap)
			for k = 1, math.min(count, CFG.MaxActive) do
				spawnManager()
				local entry = entries[#entries]
				if entry then
					entry.Distance = (count - k) * gap
				end
			end
		end
		while true do
			task.wait(CFG.SpawnInterval)
			local ok, err = pcall(function()
				spawnManager()
			end)
			if not ok then
				warn("[ManagerMarket]", err)
			end
		end
	end)
end

return ManagerMarketService
