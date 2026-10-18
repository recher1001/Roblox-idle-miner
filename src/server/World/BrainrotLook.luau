--!strict
--[[
	BrainrotLook
	============
	Macht aus einer normalen Manager-Figur einen Brainrot: großer Emoji-Kopf,
	Körper in Brainrot-Farbe, Leuchten + Partikel in Seltenheitsfarbe.
	Wird am Laufband und in der Basis (Station) benutzt.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Formulas = require(Shared.Formulas)

local BrainrotLook = {}

function BrainrotLook.apply(figure: Model, def: Config.BrainrotDef, scale: number?)
	local rarity = Formulas.rarityDef(def.Rarity)
	local secret = def.Rarity == "Secret" or def.Rarity == "OG"
	if scale and scale ~= 1 then
		figure:ScaleTo(scale)
		-- wieder auf den Boden stellen
		local floor = figure:GetAttribute("FloorCFrame")
		if typeof(floor) == "CFrame" then
			local box, size = figure:GetBoundingBox()
			local lift = floor.Position.Y - (box.Position.Y - size.Y / 2)
			figure:PivotTo(figure:GetPivot() + Vector3.new(0, lift, 0))
		end
	end
	local head = figure:FindFirstChild("Head", true)
	local body = figure:FindFirstChild("Body", true) or figure:FindFirstChild("UpperTorso", true)
	for _, d in figure:GetDescendants() do
		if d:IsA("BasePart") then
			if d:GetAttribute("RarityColor") or d.Name == "Body" or d.Name == "Legs" then
				d.Color = def.Color
			elseif d.Name == "Hat" then
				d.Color = rarity.Color
				d.Material = Enum.Material.Neon
			end
		elseif d:IsA("Decal") and d.Parent == head then
			d.Transparency = 1
		end
	end
	if head and head:IsA("BasePart") then
		head.Transparency = 1
		local gui = Instance.new("BillboardGui")
		gui.Name = "BrainrotHead"
		gui.Size = UDim2.fromScale(3.4, 3.4)
		gui.StudsOffset = Vector3.new(0, 0.4, 0)
		gui.LightInfluence = 0
		gui.MaxDistance = 150
		gui.Parent = head
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.TextScaled = true
		label.Text = def.Icon
		label.Parent = gui
	end
	local anchor = if body and body:IsA("BasePart") then body else figure.PrimaryPart
	if anchor then
		local light = Instance.new("PointLight")
		light.Color = rarity.Color
		light.Range = if secret then 16 else 12
		light.Brightness = if secret then 3 else 2
		light.Parent = anchor
		local particles = Instance.new("ParticleEmitter")
		particles.Name = "BrainrotAura"
		particles.Texture = "rbxasset://textures/particles/sparkles_main.dds"
		particles.Rate = if def.Rarity == "OG" then 30 elseif secret then 18 else 8
		particles.Lifetime = NumberRange.new(0.8, 1.6)
		particles.Speed = NumberRange.new(1.5, 3)
		particles.SpreadAngle = Vector2.new(180, 180)
		particles.LightEmission = 1
		particles.Size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.6),
			NumberSequenceKeypoint.new(1, 0),
		})
		particles.Color = if secret
			then ColorSequence.new({
				ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 60, 60)),
				ColorSequenceKeypoint.new(0.25, Color3.fromRGB(255, 220, 40)),
				ColorSequenceKeypoint.new(0.5, Color3.fromRGB(60, 255, 120)),
				ColorSequenceKeypoint.new(0.75, Color3.fromRGB(60, 160, 255)),
				ColorSequenceKeypoint.new(1, Color3.fromRGB(220, 80, 255)),
			})
			else ColorSequence.new(rarity.Color)
		particles.Parent = anchor
	end
end

return BrainrotLook
