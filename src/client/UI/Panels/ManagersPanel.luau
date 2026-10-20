--!strict
--[[
	ManagersPanel
	=============
	Übersichtlich in Reitern:
	  ⛏️ Schächte | 🛗 Aufzug | 🏪 Händler | 📦 Reserve
	Jeder Stations-Reiter zeigt oben den Hinweis aufs 👔 Manager-Laufband
	(Startpreis + Chancen - gekauft wird nur dort!) und darunter
	jede Station: Manager mit Seltenheit, Fähigkeit (aktivieren) oder "Zuweisen".
	Die Reserve listet alle nicht zugewiesenen Manager (entlassen möglich).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BigNum = require(Shared.BigNum)
local Clock = require(Shared.Clock)
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)
local Types = require(Shared.Types)

local ClientState = require(script.Parent.Parent.Parent.ClientState)
local Remote = require(script.Parent.Parent.Parent.Remote)
local Components = require(script.Parent.Parent.Components)
local PanelManager = require(script.Parent.Parent.PanelManager)
local Popups = require(script.Parent.Parent.Popups)
local Theme = require(script.Parent.Parent.Theme)
local Util = require(script.Parent.Parent.Util)

type ManagerData = Types.ManagerData

local ManagersPanel = {}

local AREA_INFO: { [string]: { Name: string, Icon: string, Plural: string } } = {
	Shaft = { Name = "Schacht", Icon = "⛏️", Plural = "Schächte" },
	Elevator = { Name = "Aufzug", Icon = "🛗", Plural = "Aufzug" },
	Warehouse = { Name = "Händler", Icon = "🏪", Plural = "Händler" },
}
local TABS = { "Shaft", "Elevator", "Warehouse", "Reserve" }

local window: Components.Window
local list: ScrollingFrame
local tabButtons: { [string]: Components.Button } = {}
local abilityButtons: { [string]: Components.Button } = {} -- ManagerId -> Button
local hireInfo: TextLabel? = nil
local currentTab = "Shaft"
local shaftSection = 1 -- Seite der Schacht-Liste (je SectionSize Ebenen)
local expandedKey: string? = nil
local lastSignature = ""

local function money(b: BigNum.BigNum): string
	return BigNum.formatMoney(b, Config.CurrencySymbol)
end

local function stationName(key: string): string
	local area, index = Formulas.parseKey(key)
	if area == "Shaft" and index then
		return string.format("⛏️ Ebene %d", index)
	end
	local info = AREA_INFO[area or "Shaft"]
	return info.Icon .. " " .. info.Name
end

----------------------------------------------------------------------
-- Bausteine
----------------------------------------------------------------------
local function rarityPill(parent: Instance, rarity: Config.RarityDef, position: UDim2)
	local pill: Frame = Util.new("Frame", {
		Size = UDim2.fromOffset(0, 26),
		AutomaticSize = Enum.AutomaticSize.X,
		Position = position,
		BackgroundColor3 = Color3.new(1, 1, 1),
		Parent = parent,
	}, {
		Util.round(),
		Util.gradient(Theme.lighten(rarity.Color, 0.2), Theme.darken(rarity.Color, 0.15)),
		Util.stroke(Color3.new(1, 1, 1), 1.5, 0.3),
		Util.padding(0, 10),
	})
	local l = Util.label({
		Size = UDim2.fromScale(0, 1),
		AutomaticSize = Enum.AutomaticSize.X,
		Text = rarity.Name,
		TextSize = 15,
		Parent = pill,
	})
	Util.textStroke(1).Parent = l
end

local function avatarBadge(parent: Instance, m: ManagerData, position: UDim2, size: number)
	local rarity = Formulas.rarityDef(m.Rarity)
	local badge: Frame = Util.new("Frame", {
		Size = UDim2.fromOffset(size, size),
		Position = position,
		BackgroundColor3 = Color3.new(1, 1, 1),
		Parent = parent,
	}, {
		Util.round(),
		Util.gradient(Theme.lighten(rarity.Color, 0.3), Theme.darken(rarity.Color, 0.2)),
		Util.stroke(rarity.Color, 3),
	})
	if m.FriendUserId then
		Util.new("ImageLabel", {
			Size = UDim2.fromScale(1, 1),
			BackgroundTransparency = 1,
			Image = string.format("rbxthumb://type=AvatarHeadShot&id=%d&w=150&h=150", m.FriendUserId),
			Parent = badge,
		}, { Util.round() })
	else
		Util.label({
			Size = UDim2.fromScale(1, 1),
			Text = Formulas.managerIcon(m),
			TextSize = size * (if m.Brainrot then 0.7 else 0.5),
			Parent = badge,
		})
	end
end

--- Name + Seltenheit + Fähigkeit
local function managerText(parent: Instance, m: ManagerData, x: number, width: number)
	local rarity = Formulas.rarityDef(m.Rarity)
	local brainrot = Formulas.brainrotDef(m.Brainrot)
	local mutation = Formulas.mutationDef(m.Mutation)
	local ability = Config.Managers.Abilities[m.Ability]
	local name = Util.label({
		Size = UDim2.fromOffset(width, 28),
		Position = UDim2.fromOffset(x, 10),
		Text = (if mutation then mutation.Icon .. " " else "") .. m.Name,
		Font = Theme.Fonts.Title,
		TextSize = 22,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextTruncate = Enum.TextTruncate.AtEnd,
		AutomaticSize = Enum.AutomaticSize.None,
		Parent = parent,
	})
	Util.textStroke(1.2).Parent = name
	rarityPill(parent, rarity, UDim2.fromOffset(x, 40))
	local abilityLabel = Util.label({
		Size = UDim2.fromOffset(width, 22),
		Position = UDim2.fromOffset(x, 70),
		Text = (if mutation then string.format("%s x%s • ", mutation.Icon, tostring(mutation.Mult)) else "")
			.. (if brainrot
				then string.format(
					"🧠 +%d%% Einkommen • ",
					math.floor(brainrot.Income * Formulas.mutationMult(m.Mutation) * 100 + 0.5)
				)
				else "")
			.. string.format(
				"%s %s: %s",
				ability and ability.Icon or "",
				ability and ability.Name or "",
				Formulas.abilityDescription(m)
			),
		TextSize = 16,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextTruncate = Enum.TextTruncate.AtEnd,
		Parent = parent,
	})
	Util.textStroke(1).Parent = abilityLabel
end

----------------------------------------------------------------------
-- Inhalt der Reiter
----------------------------------------------------------------------
local function hireCard(area: string, order: number)
	local info = AREA_INFO[area]
	local card =
		Components.card({ Size = UDim2.new(1, 0, 0, 96), LayoutOrder = order, Parent = list }, Theme.Colors.Green)
	local title = Util.label({
		Size = UDim2.new(1, -300, 0, 32),
		Position = UDim2.fromOffset(18, 12),
		Text = "👔 " .. info.Name .. "-Manager am Laufband kaufen",
		Font = Theme.Fonts.Title,
		TextSize = 23,
		TextXAlignment = Enum.TextXAlignment.Left,
		Parent = card,
	})
	Util.textStroke(1.2).Parent = title
	local chances = {}
	local total = 0
	for _, r in Config.Managers.Rarities do
		total += r.Weight
	end
	for _, r in Config.Managers.Rarities do
		if r.Weight <= 0 then
			continue -- Brainrots kommen extra (siehe unten)
		end
		table.insert(
			chances,
			string.format(
				'<font color="#%s">%s %g%%</font>',
				r.Color:ToHex(),
				r.Name,
				math.floor(r.Weight / total * 1000 + 0.5) / 10
			)
		)
	end
	local godColor = Formulas.rarityDef("BrainrotGod").Color:ToHex()
	table.insert(chances, string.format('<font color="#%s">🧠 Brainrots: extrem selten!</font>', godColor))
	local chanceLabel = Util.label({
		Size = UDim2.new(1, -300, 0, 40),
		Position = UDim2.fromOffset(18, 48),
		Text = table.concat(chances, "  "),
		TextSize = 15,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		Parent = card,
	})
	Util.textStroke(1).Parent = chanceLabel
	local hireLabel = Util.label({
		Text = "",
		Size = UDim2.fromOffset(270, 80),
		Position = UDim2.new(1, -14, 0.5, 0),
		AnchorPoint = Vector2.new(1, 0.5),
		TextSize = 18,
		TextWrapped = true,
		Parent = card,
	})
	Util.textStroke(1.2).Parent = hireLabel
	hireInfo = hireLabel
end

local function stationRow(data: Types.PlayerData, key: string, order: number)
	local manager = Formulas.managerFor(data, key)
	local accent = if manager then Formulas.rarityDef(manager.Rarity).Color else nil
	local card = Components.card({ Size = UDim2.new(1, 0, 0, 100), LayoutOrder = order * 100, Parent = list }, accent)
	local label = Util.label({
		Size = UDim2.fromOffset(140, 100),
		Position = UDim2.fromOffset(16, 0),
		Text = stationName(key),
		Font = Theme.Fonts.Title,
		TextSize = 21,
		TextXAlignment = Enum.TextXAlignment.Left,
		Parent = card,
	})
	Util.textStroke(1.2).Parent = label

	if manager then
		avatarBadge(card, manager, UDim2.fromOffset(156, 16), 68)
		managerText(card, manager, 236, 250)
		local ability: Components.Button
		ability = Components.button({
			Text = "",
			Color = Theme.Colors.Gold,
			Size = UDim2.fromOffset(170, 66),
			Position = UDim2.new(1, -78, 0.5, 0),
			AnchorPoint = Vector2.new(1, 0.5),
			TextSize = 19,
			Parent = card,
			Sound = "Purchase",
			OnClick = function()
				local r = Remote.request("ActivateAbility", { ManagerId = manager.Id })
				if r.ok then
					ability.Pop()
				end
			end,
		})
		abilityButtons[manager.Id] = ability
		Components.button({
			Text = "↩️",
			Color = Theme.Colors.CardLight,
			Size = UDim2.fromOffset(54, 54),
			Position = UDim2.new(1, -14, 0.5, 0),
			AnchorPoint = Vector2.new(1, 0.5),
			TextSize = 26,
			Parent = card,
			OnClick = function()
				Remote.send("UnassignManager", { ManagerId = manager.Id })
			end,
		})
		return
	end

	local area = Formulas.parseKey(key) or "Shaft"
	local hint = Util.label({
		Size = UDim2.fromOffset(280, 100),
		Position = UDim2.fromOffset(160, 0),
		Text = 'Kein Manager\n<font size="15">Du musst selbst tippen!</font>',
		TextSize = 20,
		TextXAlignment = Enum.TextXAlignment.Left,
		Parent = card,
	})
	Util.textStroke(1).Parent = hint
	local candidates = {}
	for _, m in data.Managers do
		if m.Area == area and not m.AssignedTo then
			table.insert(candidates, m)
		end
	end
	if #candidates > 0 then
		Components.button({
			Text = if expandedKey == key then "Schließen" else string.format("Zuweisen (%d)", #candidates),
			Color = Theme.Colors.Blue,
			Size = UDim2.fromOffset(210, 66),
			Position = UDim2.new(1, -14, 0.5, 0),
			AnchorPoint = Vector2.new(1, 0.5),
			TextSize = 21,
			Parent = card,
			OnClick = function()
				expandedKey = if expandedKey == key then nil else key
				ManagersPanel.rebuild(true)
			end,
		})
	else
		local tip = Util.label({
			Size = UDim2.fromOffset(220, 80),
			Position = UDim2.new(1, -14, 0.5, 0),
			AnchorPoint = Vector2.new(1, 0.5),
			Text = '👔 Manager kaufen\n<font size="14">am Laufband vor den Minen</font>',
			TextSize = 18,
			TextWrapped = true,
			Parent = card,
		})
		Util.textStroke(1).Parent = tip
	end
	if expandedKey == key then
		table.sort(candidates, function(a, b)
			return Formulas.rarityIndex(a.Rarity) > Formulas.rarityIndex(b.Rarity)
		end)
		for i, m in candidates do
			local pick = Components.card({
				Size = UDim2.new(0.94, 0, 0, 100),
				LayoutOrder = order * 100 + i,
				Parent = list,
			}, Formulas.rarityDef(m.Rarity).Color)
			avatarBadge(pick, m, UDim2.fromOffset(14, 16), 68)
			managerText(pick, m, 94, 330)
			Components.button({
				Text = "✅ Zuweisen",
				Color = Theme.Colors.Green,
				Size = UDim2.fromOffset(170, 62),
				Position = UDim2.new(1, -14, 0.5, 0),
				AnchorPoint = Vector2.new(1, 0.5),
				TextSize = 20,
				Parent = pick,
				OnClick = function()
					expandedKey = nil
					Remote.send("AssignManager", { ManagerId = m.Id, Key = key })
				end,
			})
		end
	end
end

local function reserveRow(m: ManagerData, order: number)
	local card = Components.card({
		Size = UDim2.new(1, 0, 0, 100),
		LayoutOrder = order,
		Parent = list,
	}, Formulas.rarityDef(m.Rarity).Color)
	avatarBadge(card, m, UDim2.fromOffset(14, 16), 68)
	managerText(card, m, 94, 360)
	local info = AREA_INFO[m.Area]
	local areaLabel = Util.label({
		Size = UDim2.fromOffset(150, 24),
		Position = UDim2.new(1, -170, 0, 12),
		Text = info.Icon .. " " .. info.Name,
		TextSize = 16,
		Parent = card,
	})
	Util.textStroke(1).Parent = areaLabel
	Components.button({
		Text = "Entlassen",
		Color = Theme.Colors.Red,
		Size = UDim2.fromOffset(150, 48),
		Position = UDim2.new(1, -14, 1, -12),
		AnchorPoint = Vector2.new(1, 1),
		TextSize = 18,
		Parent = card,
		OnClick = function()
			Popups.confirm(
				string.format("%s wirklich entlassen?\nDas kann nicht rückgängig gemacht werden.", m.Name),
				function()
					Remote.send("FireManager", { ManagerId = m.Id })
				end
			)
		end,
	})
end

local function emptyHint(text: string, order: number)
	local l = Util.label({
		Size = UDim2.new(1, 0, 0, 80),
		LayoutOrder = order,
		Text = text,
		TextSize = 19,
		TextWrapped = true,
		Parent = list,
	})
	Util.textStroke(1).Parent = l
end

----------------------------------------------------------------------
-- Aufbau / Aktualisierung
----------------------------------------------------------------------
local function reserveCount(data: Types.PlayerData): number
	local n = 0
	for _, m in data.Managers do
		if not m.AssignedTo then
			n += 1
		end
	end
	return n
end

local function signature(data: Types.PlayerData): string
	local parts = { currentTab, tostring(#data.Shafts), tostring(expandedKey), tostring(shaftSection) }
	for _, m in data.Managers do
		table.insert(parts, m.Id .. ":" .. tostring(m.AssignedTo))
	end
	return table.concat(parts, "|")
end

local function updateDynamic()
	local snap = ClientState.Snapshot
	if not snap then
		return
	end
	local data = snap.Data
	local now = Clock.now()
	for id, button in abilityButtons do
		local m = Formulas.findManager(data, id)
		if m then
			local def = Config.Managers.Abilities[m.Ability]
			if m.ActiveUntil > now then
				button.SetText("✨ Aktiv\n" .. Formulas.formatDuration(m.ActiveUntil - now))
				button.SetEnabled(false)
			elseif m.CooldownUntil > now then
				button.SetText("⏳ Lädt\n" .. Formulas.formatDuration(m.CooldownUntil - now))
				button.SetEnabled(false)
			else
				button.SetText((def and def.Icon or "⚡") .. " " .. (def and def.Name or "Boost") .. "\nAKTIVIEREN")
				button.SetEnabled(true)
			end
		end
	end
	if hireInfo and AREA_INFO[currentTab] then
		local cost = Formulas.managerHireCost(data, currentTab)
		local full = #data.Managers >= Config.Managers.MaxOwned
		hireInfo.Text = if full
			then "📦 Reserve voll!\nEntlasse erst einen Manager."
			else string.format('Verlass deine Basis 🏃\n<font size="15">Gewöhnlich ab %s</font>', money(cost))
	end
	for tab, b in tabButtons do
		b.SetColor(if tab == currentTab then Theme.Colors.Selected else Theme.Colors.CardLight)
	end
	local reserve = tabButtons.Reserve
	if reserve then
		reserve.SetText(string.format("📦 Reserve (%d)", reserveCount(data)))
	end
end

function ManagersPanel.rebuild(force: boolean?)
	local snap = ClientState.Snapshot
	if not snap then
		return
	end
	local data = snap.Data
	local sig = signature(data)
	if not force and sig == lastSignature then
		updateDynamic()
		return
	end
	lastSignature = sig
	for _, child in list:GetChildren() do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then
			child:Destroy()
		end
	end
	table.clear(abilityButtons)
	hireInfo = nil

	if currentTab == "Reserve" then
		local reserve = {}
		for _, m in data.Managers do
			if not m.AssignedTo then
				table.insert(reserve, m)
			end
		end
		table.sort(reserve, function(a, b)
			return Formulas.rarityIndex(a.Rarity) > Formulas.rarityIndex(b.Rarity)
		end)
		if #reserve == 0 then
			emptyHint("Keine Manager in der Reserve.\nNeue Manager werden automatisch freien Stationen zugewiesen.", 1)
		end
		for i, m in reserve do
			reserveRow(m, i)
		end
	else
		hireCard(currentTab, 0)
		if currentTab == "Shaft" then
			local size = Config.ShaftGen.SectionSize
			local maxSection = Formulas.sectionOf(math.max(#data.Shafts, 1))
			shaftSection = math.clamp(shaftSection, 1, maxSection)
			local first = (shaftSection - 1) * size + 1
			-- Seitenwahl
			local pager: Frame = Util.new("Frame", {
				Size = UDim2.new(1, 0, 0, 56),
				LayoutOrder = 1,
				BackgroundTransparency = 1,
				Parent = list,
			})
			Components.button({
				Text = "◀",
				Color = Theme.Colors.Purple,
				Size = UDim2.fromOffset(70, 54),
				TextSize = 26,
				Parent = pager,
				OnClick = function()
					shaftSection -= 1
					ManagersPanel.rebuild(true)
				end,
			}).SetEnabled(shaftSection > 1)
			local pageLabel = Util.label({
				Size = UDim2.new(1, -160, 1, 0),
				Position = UDim2.fromOffset(80, 0),
				Text = string.format(
					"Ebenen %d–%d  (Seite %d/%d)",
					first,
					math.min(first + size - 1, #data.Shafts),
					shaftSection,
					maxSection
				),
				Font = Theme.Fonts.Title,
				TextSize = 22,
				Parent = pager,
			})
			Util.textStroke(1.5).Parent = pageLabel
			Components.button({
				Text = "▶",
				Color = Theme.Colors.Purple,
				Size = UDim2.fromOffset(70, 54),
				Position = UDim2.fromScale(1, 0),
				AnchorPoint = Vector2.new(1, 0),
				TextSize = 26,
				Parent = pager,
				OnClick = function()
					shaftSection += 1
					ManagersPanel.rebuild(true)
				end,
			}).SetEnabled(shaftSection < maxSection)
			for i = first, math.min(first + size - 1, #data.Shafts) do
				stationRow(data, Formulas.shaftKey(i), i)
			end
		else
			stationRow(data, currentTab, 1)
		end
	end
	updateDynamic()
end

function ManagersPanel.start()
	window = Components.window("Manager", "👔", Theme.Colors.Blue, Vector2.new(900, 600), function()
		PanelManager.close()
	end)

	local tabBar: Frame = Util.new("Frame", {
		Size = UDim2.new(1, 0, 0, 58),
		BackgroundTransparency = 1,
		Parent = window.Content,
	}, { Util.list(Enum.FillDirection.Horizontal, 8, Enum.HorizontalAlignment.Left) })
	for i, tab in TABS do
		local info = AREA_INFO[tab]
		tabButtons[tab] = Components.button({
			Text = if info then info.Icon .. " " .. info.Plural else "📦 Reserve",
			Color = Theme.Colors.CardLight,
			Size = UDim2.fromOffset(165, 54),
			TextSize = 19,
			LayoutOrder = i,
			Parent = tabBar,
			OnClick = function()
				currentTab = tab
				expandedKey = nil
				ManagersPanel.rebuild(true)
			end,
		})
	end

	-- Beste Manager automatisch auf die wichtigsten Stationen setzen
	Components.button({
		Text = "⭐ Beste Manager",
		Color = Theme.Colors.Gold,
		Size = UDim2.fromOffset(176, 54),
		TextSize = 18,
		LayoutOrder = #TABS + 1,
		Parent = tabBar,
		Shine = true,
		OnClick = function()
			Remote.send("AssignBestManagers")
		end,
	})

	list = Components.scrollList({
		Size = UDim2.new(1, 0, 1, -68),
		Position = UDim2.fromOffset(0, 68),
		Parent = window.Content,
	}, 10)

	PanelManager.register("Managers", window, function()
		expandedKey = nil
		ManagersPanel.rebuild(true)
	end)

	ClientState.Changed:Connect(function()
		if PanelManager.isOpen("Managers") then
			ManagersPanel.rebuild(false)
		end
	end)
	task.spawn(function()
		while true do
			task.wait(1)
			if PanelManager.isOpen("Managers") then
				updateDynamic()
			end
		end
	end)
end

return ManagersPanel
