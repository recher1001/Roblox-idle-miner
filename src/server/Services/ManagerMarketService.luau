--!strict
--[[
	ManagerMarketService
	====================
	Manager-Laufband wie in Steal a Brainrot: Auf dem roten Teppich vor allen
	Minen laufen ständig Manager (zufällige Seltenheit + Bereich) entlang.
	Kaufen geht nur dort per Prompt (E) - man muss also seine Basis verlassen.
	Wer zuerst kauft, bekommt ihn. Der Preis richtet sich nach dem Käufer
	(normale Einstell-Kosten x Seltenheits-Faktor), der Client zeigt ihn an.

	Brainrots: Extrem selten läuft ein Brainrot-Gott oder ein Geheimer
	Brainrot-Manager mit (Config.Brainrots) - der ganze Server wird gewarnt.
	Admins können Brainrots spawnen und Glück (2x - 64x) einschalten, für
	diesen Server oder global (alle Server per MessagingService; globales
	Glück wird gespeichert, damit auch neue Server es kennen).
]]

local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local MessagingService = game:GetService("MessagingService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BigNum = require(Shared.BigNum)
local Clock = require(Shared.Clock)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)

local ManagerService = require(script.Parent.ManagerService)
local SessionService = require(script.Parent.SessionService)
local BrainrotLook = require(script.Parent.Parent.World.BrainrotLook)
local MutationLook = require(script.Parent.Parent.World.MutationLook)
local MineBuilder = require(script.Parent.Parent.World.MineBuilder)
local WorldSetup = require(script.Parent.Parent.World.WorldSetup)

local ManagerMarketService = {}

local CFG = Config.ManagerMarket
local BCFG = Config.Brainrots
local AREA_NAMES = { Shaft = "⛏️ Schacht", Elevator = "🛗 Aufzug", Warehouse = "🏪 Händler" }
local AREA_LIST = { "Shaft", "Elevator", "Warehouse" }
local TOPIC = "IdleMiner_Market"
local LUCK_KEY = "GlobalLuck"

type Entry = {
	Model: Model,
	Area: string,
	Rarity: string,
	Brainrot: string?,
	Mutation: string?,
	Distance: number,
	Sold: boolean,
	Offset: CFrame, -- Pivot relativ zum Boden-Punkt
}
type Luck = { Mult: number, Until: number }

local entries: { Entry } = {}
local folder: Folder
local rng = Random.new()
local serverLuck: Luck = { Mult = 1, Until = 0 }
local globalLuck: Luck = { Mult = 1, Until = 0 }
local handledMessages: { [string]: boolean } = {}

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

----------------------------------------------------------------------
-- Glück
----------------------------------------------------------------------
--- Aktuelles Glück (das höhere von Server- und globalem Glück)
function ManagerMarketService.luck(): number
	local now = Clock.now()
	local mult = 1
	if serverLuck.Until > now then
		mult = math.max(mult, serverLuck.Mult)
	end
	if globalLuck.Until > now then
		mult = math.max(mult, globalLuck.Mult)
	end
	return mult
end

--- Für die Clients (Glücks-Anzeige im HUD)
local function publishLuck()
	local now = Clock.now()
	local s = serverLuck.Until > now
	local g = globalLuck.Until > now
	workspace:SetAttribute("LuckServer", if s then serverLuck.Mult else 1)
	workspace:SetAttribute("LuckServerUntil", if s then serverLuck.Until else 0)
	workspace:SetAttribute("LuckGlobal", if g then globalLuck.Mult else 1)
	workspace:SetAttribute("LuckGlobalUntil", if g then globalLuck.Until else 0)
end

local function notifyAll(text: string, kind: string)
	for _, player in Players:GetPlayers() do
		SessionService.notify(player, text, kind)
	end
end

local function rollRarity(): Config.RarityDef
	local luck = ManagerMarketService.luck()
	local weights: { [string]: number } = {}
	local order: { string } = {}
	for i, r in Config.Managers.Rarities do
		-- Glück macht Episch und besser häufiger
		weights[r.Id] = if i >= 3 then r.Weight * luck else r.Weight
		table.insert(order, r.Id)
	end
	return Formulas.rarityDef(weightedPick(weights, order))
end

local function pickBrainrot(tier: string): Config.BrainrotDef?
	local weights: { [string]: number } = {}
	local order: { string } = {}
	for _, def in BCFG.List do
		if def.Rarity == tier then
			weights[def.Id] = def.Weight
			table.insert(order, def.Id)
		end
	end
	if #order == 0 then
		return nil
	end
	return Formulas.brainrotDef(weightedPick(weights, order))
end

--- Würfelt eine Mutation (Glück erhöht die Chancen)
local function rollMutation(): Config.MutationDef?
	local luck = ManagerMarketService.luck()
	local roll = rng:NextNumber()
	local acc = 0
	for _, def in Config.Mutations do
		acc += math.min(def.Chance * luck, 0.15)
		if roll < acc then
			return def
		end
	end
	return nil
end

--- Würfelt, ob ein Brainrot kommt (sehr selten, Glück erhöht die Chance)
local function rollBrainrot(): Config.BrainrotDef?
	local luck = ManagerMarketService.luck()
	local roll = rng:NextNumber()
	local acc = 0
	for _, tier in { "OG", "Secret", "BrainrotGod" } do
		acc += math.min((BCFG.TierChance[tier] or 0) * luck, 0.5)
		if roll < acc then
			return pickBrainrot(tier)
		end
	end
	return nil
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
	local price = Formulas.marketPrice(data, entry.Area, entry.Rarity, entry.Mutation)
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
	ManagerService.hire(session, entry.Area, false, entry.Rarity, true, entry.Brainrot, entry.Mutation)
	local rarity = Formulas.rarityDef(entry.Rarity)
	local brainrot = Formulas.brainrotDef(entry.Brainrot)
	local mutation = Formulas.mutationDef(entry.Mutation)
	local mutationText = if mutation then mutation.Icon .. " " .. mutation.Name .. " " else ""
	if brainrot then
		notifyAll(
			string.format(
				"🧠 %s hat %s%s %s (%s) gekauft!",
				player.DisplayName,
				mutationText,
				brainrot.Icon,
				brainrot.Name,
				rarity.Name
			),
			"gold"
		)
	elseif mutation and mutation.Mult >= 3 then
		notifyAll(
			string.format(
				"%s %s hat einen %s-%s-Manager gekauft!",
				mutation.Icon,
				player.DisplayName,
				mutation.Name,
				rarity.Name
			),
			"gold"
		)
	elseif Formulas.rarityIndex(entry.Rarity) >= 4 then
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

-- Mutation: nil = würfeln, "None" = keine, sonst MutationDef.Id
type SpawnOptions = { Brainrot: string?, Area: string?, Mutation: string?, Silent: boolean? }

local function spawnManager(options: SpawnOptions?): Entry?
	local path = WorldSetup.Conveyor
	local forced = options ~= nil and options.Brainrot ~= nil
	if not path or (#entries >= CFG.MaxActive and not forced) then
		return nil
	end
	local brainrot = if options and options.Brainrot then Formulas.brainrotDef(options.Brainrot) else rollBrainrot()
	local rarity = if brainrot then Formulas.rarityDef(brainrot.Rarity) else rollRarity()
	local mutation = if options and options.Mutation then Formulas.mutationDef(options.Mutation) else rollMutation()
	local area = if options
			and options.Area
			and table.find(AREA_LIST, options.Area)
		then options.Area
		else weightedPick(CFG.AreaWeights, AREA_LIST)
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
	if brainrot then
		BrainrotLook.apply(figure, brainrot, 1.5)
	end
	if mutation then
		MutationLook.apply(figure, mutation, true)
	end
	figure:SetAttribute("Area", area)
	figure:SetAttribute("Rarity", rarity.Id)
	figure:SetAttribute("Brainrot", if brainrot then brainrot.Id else nil)
	figure:SetAttribute("Mutation", if mutation then mutation.Id else nil)

	local anchor = figure.PrimaryPart
	if not anchor then
		figure:Destroy()
		return nil
	end
	local height = if brainrot then 12 else 6.4
	local gui = Instance.new("BillboardGui")
	gui.Name = "Tag"
	gui.Size = if brainrot then UDim2.fromScale(11, 3.6) else UDim2.fromScale(7, 2.2)
	gui.StudsOffset = Vector3.new(0, height, 0)
	gui.MaxDistance = if brainrot then 250 else 90
	gui.LightInfluence = 0
	gui.Parent = anchor
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.RichText = true
	local mutationLine = if mutation
		then string.format("%s %s x%s\n", mutation.Icon, string.upper(mutation.Name), tostring(mutation.Mult))
		else ""
	label.Text = mutationLine
		.. if brainrot
			then string.format(
				'%s\n%s %s\n<font size="14">+%d%% Einkommen • %s</font>',
				string.upper(rarity.Name),
				brainrot.Icon,
				brainrot.Name,
				math.floor(brainrot.Income * (if mutation then mutation.Mult else 1) * 100 + 0.5),
				AREA_NAMES[area] or area
			)
			else string.format('%s\n<font size="14">%s-Manager</font>', rarity.Name, AREA_NAMES[area] or area)
	label.TextColor3 = rarity.Color
	label.TextStrokeTransparency = 0
	label.Parent = gui
	if mutation then
		gui.Size = UDim2.fromScale(gui.Size.X.Scale, gui.Size.Y.Scale * 1.35)
		gui.StudsOffset += Vector3.new(0, 0.6, 0)
	end
	if Formulas.rarityIndex(rarity.Id) >= 4 and not brainrot then
		local sparkle = Instance.new("Sparkles")
		sparkle.SparkleColor = rarity.Color
		sparkle.Parent = anchor
	end
	local prompt = Instance.new("ProximityPrompt")
	prompt.ActionText = "Kaufen"
	prompt.ObjectText = (if mutation then mutation.Icon .. " " .. mutation.Name .. " " else "")
		.. (if brainrot then brainrot.Name else rarity.Name)
		.. " "
		.. (AREA_NAMES[area] or area)
	prompt.HoldDuration = if brainrot then 0.6 else 0.25
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Parent = anchor
	local entry: Entry = {
		Model = figure,
		Area = area,
		Rarity = rarity.Id,
		Brainrot = if brainrot then brainrot.Id else nil,
		Mutation = if mutation then mutation.Id else nil,
		Distance = 0,
		Sold = false,
		Offset = start:ToObjectSpace(figure:GetPivot()),
	}
	prompt.Triggered:Connect(function(player)
		buy(player, entry)
	end)
	table.insert(entries, entry)
	figure.Parent = folder
	local silent = options ~= nil and options.Silent == true
	if brainrot and not silent then
		notifyAll(
			string.format(
				"🧠 %s auf dem Laufband: %s%s %s! Schnell hin! 🏃",
				string.upper(rarity.Name),
				if mutation then mutation.Icon .. " " .. mutation.Name .. " " else "",
				brainrot.Icon,
				brainrot.Name
			),
			"gold"
		)
	elseif mutation and mutation.Mult >= 5 and not silent then
		notifyAll(
			string.format(
				"%s Ein %s-Manager (%s) ist auf dem Laufband!",
				mutation.Icon,
				string.upper(mutation.Name),
				rarity.Name
			),
			"gold"
		)
	end
	return entry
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

----------------------------------------------------------------------
-- Admin: Brainrots spawnen & Glück (Server oder global)
----------------------------------------------------------------------
local function handleMessage(msg: any)
	if type(msg) ~= "table" or type(msg.Id) ~= "string" or handledMessages[msg.Id] then
		return
	end
	handledMessages[msg.Id] = true
	if msg.Kind == "Spawn" and type(msg.Brainrot) == "string" then
		spawnManager({
			Brainrot = msg.Brainrot,
			Area = if type(msg.Area) == "string" then msg.Area else nil,
			Mutation = if type(msg.Mutation) == "string" then msg.Mutation else "None",
		})
	elseif msg.Kind == "Luck" and type(msg.Mult) == "number" and type(msg.Until) == "number" then
		local was = globalLuck.Until > Clock.now()
		globalLuck = { Mult = msg.Mult, Until = msg.Until }
		publishLuck()
		if msg.Mult > 1 and msg.Until > Clock.now() then
			notifyAll(
				string.format(
					"🍀 GLOBAL x%d GLÜCK auf dem Manager-Laufband für %s!",
					msg.Mult,
					Formulas.formatDuration(msg.Until - Clock.now())
				),
				"gold"
			)
		elseif was then
			notifyAll("🍀 Das globale Glück ist vorbei.", "info")
		end
	end
end

--- Schickt eine Nachricht an alle Server (auch an diesen - sofort lokal ausgeführt)
local function broadcast(msg: { [string]: any })
	msg.Id = HttpService:GenerateGUID(false)
	handleMessage(msg)
	task.spawn(function()
		local ok, err = pcall(function()
			MessagingService:PublishAsync(TOPIC, msg)
		end)
		if not ok then
			warn("[ManagerMarket] Global senden fehlgeschlagen:", err)
		end
	end)
end

local function luckStore(): DataStore?
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(Config.Admin.StoreName)
	end)
	return if ok then result else nil
end

local function saveGlobalLuck()
	local luck = { Mult = globalLuck.Mult, Until = globalLuck.Until }
	task.spawn(function()
		local store = luckStore()
		if store then
			pcall(function()
				store:SetAsync(LUCK_KEY, luck)
			end)
		end
	end)
end

--- Spawnt einen Brainrot aufs Laufband (dieser Server oder alle Server)
function ManagerMarketService.spawnBrainrot(
	brainrotId: string,
	area: string?,
	global: boolean,
	mutationId: string?
): (boolean, string)
	local def = Formulas.brainrotDef(brainrotId)
	if not def then
		return false, "Unbekannter Brainrot"
	end
	local mutation = Formulas.mutationDef(mutationId)
	local name = (if mutation then mutation.Icon .. " " .. mutation.Name .. " " else "") .. def.Icon .. " " .. def.Name
	if global then
		broadcast({ Kind = "Spawn", Brainrot = def.Id, Area = area, Mutation = if mutation then mutation.Id else nil })
		return true, name .. " spawnt GLOBAL auf allen Laufbändern"
	end
	if not spawnManager({ Brainrot = def.Id, Area = area, Mutation = if mutation then mutation.Id else "None" }) then
		return false, "Laufband noch nicht bereit"
	end
	return true, name .. " auf das Laufband gespawnt"
end

--- Glück einschalten (mult 1 = ausschalten)
function ManagerMarketService.setLuck(mult: number, seconds: number, global: boolean): (boolean, string)
	mult = math.clamp(math.floor(mult), 1, 64)
	seconds = math.clamp(seconds, 0, 24 * 3600)
	local untilTime = if mult > 1 then Clock.now() + seconds else 0
	if global then
		broadcast({ Kind = "Luck", Mult = mult, Until = untilTime })
		saveGlobalLuck()
	else
		local was = serverLuck.Until > Clock.now()
		serverLuck = { Mult = mult, Until = untilTime }
		publishLuck()
		if mult > 1 then
			notifyAll(
				string.format(
					"🍀 x%d GLÜCK auf dem Manager-Laufband für %s! (Admin-Abuse 👑)",
					mult,
					Formulas.formatDuration(seconds)
				),
				"gold"
			)
		elseif was then
			notifyAll("🍀 Das Glück auf diesem Server ist vorbei.", "info")
		end
	end
	if mult <= 1 then
		return true, if global then "Globales Glück beendet" else "Server-Glück beendet"
	end
	return true,
		string.format(
			"x%d Glück %s für %s",
			mult,
			if global then "GLOBAL" else "auf diesem Server",
			Formulas.formatDuration(seconds)
		)
end

function ManagerMarketService.start()
	folder = Instance.new("Folder")
	folder.Name = "ManagerMarket"
	folder.Parent = workspace
	publishLuck()
	task.spawn(function()
		local ok, err = pcall(function()
			MessagingService:SubscribeAsync(TOPIC, function(message)
				handleMessage(message.Data)
			end)
		end)
		if not ok then
			warn("[ManagerMarket] Global empfangen nicht möglich:", err)
		end
		-- Läuft gerade globales Glück? (für Server, die später starten)
		local store = luckStore()
		if store then
			local okGet, saved = pcall(function()
				return store:GetAsync(LUCK_KEY)
			end)
			if okGet and type(saved) == "table" and type(saved.Mult) == "number" and type(saved.Until) == "number" then
				if saved.Until > Clock.now() and globalLuck.Until < saved.Until then
					globalLuck = { Mult = saved.Mult, Until = saved.Until }
				end
			end
		end
		-- abgelaufenes Glück auch für die Clients zurücksetzen
		while true do
			publishLuck()
			task.wait(1)
		end
	end)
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
				spawnManager({ Silent = true })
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
