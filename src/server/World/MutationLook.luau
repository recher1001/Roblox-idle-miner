--!strict
--[[
	MutationLook
	============
	Färbt eine Manager-Figur passend zur Mutation (Gold, Diamant, Lava,
	Galaxie, Regenbogen) und hängt Effekte dran. Regenbogen-Teile bekommen
	den Tag "RainbowPart" - der Client lässt ihre Farbe durchlaufen.
]]

local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)

local MutationLook = {}

local RAINBOW = ColorSequence.new({
	ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 60, 60)),
	ColorSequenceKeypoint.new(0.25, Color3.fromRGB(255, 220, 40)),
	ColorSequenceKeypoint.new(0.5, Color3.fromRGB(60, 255, 120)),
	ColorSequenceKeypoint.new(0.75, Color3.fromRGB(60, 160, 255)),
	ColorSequenceKeypoint.new(1, Color3.fromRGB(220, 80, 255)),
})

local function particles(anchor: BasePart, color: ColorSequence, rate: number)
	local p = Instance.new("ParticleEmitter")
	p.Name = "MutationFx"
	p.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	p.Rate = rate
	p.Lifetime = NumberRange.new(0.6, 1.4)
	p.Speed = NumberRange.new(1, 2.5)
	p.SpreadAngle = Vector2.new(180, 180)
	p.LightEmission = 1
	p.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.5),
		NumberSequenceKeypoint.new(1, 0),
	})
	p.Color = color
	p.Parent = anchor
end

--- recolor = false bei Freunde-Avataren (nur Effekte, Kleidung bleibt)
function MutationLook.apply(figure: Model, def: Config.MutationDef, recolor: boolean)
	figure:SetAttribute("Mutation", def.Id)
	if recolor then
		for _, d in figure:GetDescendants() do
			if d:IsA("BasePart") and d.Transparency < 1 then
				d.Color = def.Color
				d.Material = def.Material
				if def.Id == "Diamond" then
					d.Reflectance = 0.3
				elseif def.Id == "Rainbow" then
					CollectionService:AddTag(d, "RainbowPart")
				end
			end
		end
	end
	local anchor = figure:FindFirstChild("Body", true)
		or figure:FindFirstChild("UpperTorso", true)
		or figure.PrimaryPart
	if not anchor or not anchor:IsA("BasePart") then
		return
	end
	if def.Id == "Gold" then
		local s = Instance.new("Sparkles")
		s.Name = "MutationFx"
		s.SparkleColor = def.Color
		s.Parent = anchor
	elseif def.Id == "Diamond" then
		particles(anchor, ColorSequence.new(Color3.fromRGB(200, 250, 255)), 10)
	elseif def.Id == "Lava" then
		local fire = Instance.new("Fire")
		fire.Name = "MutationFx"
		fire.Color = Color3.fromRGB(255, 120, 20)
		fire.SecondaryColor = Color3.fromRGB(255, 40, 0)
		fire.Size = 4
		fire.Heat = 6
		fire.Parent = anchor
	elseif def.Id == "Galaxy" then
		particles(anchor, ColorSequence.new(Color3.fromRGB(170, 90, 255), Color3.fromRGB(60, 140, 255)), 16)
		local light = Instance.new("PointLight")
		light.Name = "MutationFx"
		light.Color = Color3.fromRGB(150, 80, 255)
		light.Range = 12
		light.Brightness = 2
		light.Parent = anchor
	elseif def.Id == "Rainbow" then
		particles(anchor, RAINBOW, 22)
	end
end

return MutationLook
