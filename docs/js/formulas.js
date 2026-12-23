/*
  Formulas (Port von src/shared/Formulas.luau)
  ============================================
  Alle Spielformeln an einem Ort - identisch zum Roblox-Spiel.
  Stationen werden über Keys adressiert: "Shaft:1" ... "Shaft:500",
  "Elevator", "Warehouse".

  ctx = { Now, Passes, EventCashMultiplier, EventSpeedMultiplier }
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var B = IM.BigNum;
  var C = IM.Config;
  var F = {};

  function idiv(a, b) {
    return Math.floor(a / b);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  F.clamp = clamp;

  function hsvToCss(h, s, v) {
    var i = Math.floor(h * 6);
    var f = h * 6 - i;
    var p = v * (1 - s);
    var q = v * (1 - f * s);
    var t = v * (1 - (1 - f) * s);
    var r, g, b;
    switch (((i % 6) + 6) % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }
    return "rgb(" + Math.round(r * 255) + "," + Math.round(g * 255) + "," + Math.round(b * 255) + ")";
  }

  // ------------------------------------------------------------------
  // Ebenen
  // ------------------------------------------------------------------
  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  function roman(n) {
    if (n <= ROMAN.length) return ROMAN[n - 1];
    var tens = idiv(n, 10);
    var rest = n % 10;
    return new Array(tens + 1).join("X") + (rest > 0 ? ROMAN[rest - 1] : "");
  }

  var shaftCache = {};

  F.shaftCount = function () {
    return C.ShaftCount;
  };

  F.shaftDef = function (index) {
    var cached = shaftCache[index];
    if (cached) return cached;
    var gen = C.ShaftGen;
    var ores = gen.Ores;
    var ore = ores[(index - 1) % ores.length];
    var tier = idiv(index - 1, ores.length) + 1;
    var hand = C.Shafts[index - 1];
    var info;
    if (hand) {
      info = {
        Index: index,
        Name: hand.Name,
        Ore: hand.Ore,
        OreColor: hand.OreColor,
        RockColor: hand.RockColor,
        BaseCycle: hand.BaseCycle,
        BaseYield: B.new(hand.BaseYield),
        UnlockCost: B.new(hand.UnlockCost),
        Tier: 1,
      };
    } else {
      var last = C.Shafts[C.Shafts.length - 1];
      var steps = index - C.Shafts.length;
      var h = (index * 0.061) % 1;
      var suffix = tier > 1 ? " " + roman(tier) : "";
      info = {
        Index: index,
        Name: ore.Name + suffix + "-Ader",
        Ore: ore.Name + suffix,
        OreColor: ore.Color,
        RockColor: hsvToCss(h, 0.32, 0.42),
        BaseCycle: Math.min(gen.CycleMax, gen.CycleBase + gen.CyclePerLevel * index),
        BaseYield: B.mul(B.new(last.BaseYield), B.powNum(gen.YieldGrowth, steps)),
        UnlockCost: B.mul(B.new(last.UnlockCost), B.powNum(gen.UnlockGrowth, steps)),
        Tier: tier,
      };
    }
    shaftCache[index] = info;
    return info;
  };

  F.sectionOf = function (index) {
    return idiv(index - 1, C.ShaftGen.SectionSize) + 1;
  };
  F.sectionCount = function () {
    return Math.ceil(C.ShaftCount / C.ShaftGen.SectionSize);
  };

  // ------------------------------------------------------------------
  // Station-Keys
  // ------------------------------------------------------------------
  F.shaftKey = function (index) {
    return "Shaft:" + index;
  };

  /** Liefert [Bereich, Index]. Ungültige Keys -> [null, null] */
  F.parseKey = function (key) {
    if (key === "Elevator" || key === "Warehouse") return [key, null];
    var m = typeof key === "string" ? /^Shaft:(\d+)$/.exec(key) : null;
    if (m) {
      var n = parseInt(m[1], 10);
      if (n >= 1 && n <= C.ShaftCount) return ["Shaft", n];
    }
    return [null, null];
  };

  F.getStation = function (data, key) {
    var p = F.parseKey(key);
    if (p[0] === "Shaft") return data.Shafts[p[1] - 1] || null;
    if (p[0] === "Elevator") return data.Elevator;
    if (p[0] === "Warehouse") return data.Warehouse;
    return null;
  };

  F.allStationKeys = function (data) {
    var keys = [];
    for (var i = 1; i <= data.Shafts.length; i++) keys.push(F.shaftKey(i));
    keys.push("Elevator");
    keys.push("Warehouse");
    return keys;
  };

  F.stationDisplayName = function (key) {
    var p = F.parseKey(key);
    if (p[0] === "Shaft") return "Ebene " + p[1] + ": " + F.shaftDef(p[1]).Name;
    if (p[0] === "Elevator") return "Aufzug";
    if (p[0] === "Warehouse") return "Lager & Verkauf";
    return String(key);
  };

  // ------------------------------------------------------------------
  // Tracks
  // ------------------------------------------------------------------
  F.tracksFor = function (area) {
    return C.Tracks[area] || [];
  };

  F.trackDef = function (area, trackId) {
    var list = F.tracksFor(area);
    for (var i = 0; i < list.length; i++) {
      if (list[i].Id === trackId) return list[i];
    }
    return null;
  };

  F.level = function (station, trackId) {
    var l = station.Levels[trackId];
    return typeof l === "number" && l >= 1 ? l : 1;
  };

  function linearMult(def, level) {
    if (!def) return 1;
    var mult = 1 + (def.PerLevel || 0) * (level - 1);
    if (def.MilestoneEvery && def.MilestoneMultiplier) {
      mult *= Math.pow(def.MilestoneMultiplier, idiv(level, def.MilestoneEvery));
    }
    return mult;
  }
  F.linearMult = linearMult;

  function depthFactor(data) {
    var n = Math.max(data.Shafts.length, 1);
    var ratio = B.div(F.shaftDef(n).BaseYield, F.shaftDef(1).BaseYield);
    return B.pow(ratio, C.Elevator.DepthExponent);
  }
  F.depthFactor = depthFactor;

  function loadFor(def, level) {
    if (!def) return B.new(1);
    var base = def.BaseLoad || 1;
    var growth = def.LoadGrowth || 1;
    return B.mul(B.new(base), B.powNum(growth, level - 1));
  }

  // ------------------------------------------------------------------
  // Manager
  // ------------------------------------------------------------------
  F.rarityDef = function (id) {
    var list = C.Managers.Rarities;
    for (var i = 0; i < list.length; i++) {
      if (list[i].Id === id) return list[i];
    }
    return list[0];
  };

  F.rarityIndex = function (id) {
    var list = C.Managers.Rarities;
    for (var i = 0; i < list.length; i++) {
      if (list[i].Id === id) return i + 1;
    }
    return 1;
  };

  var brainrotById = {};
  C.Brainrots.List.forEach(function (d) {
    brainrotById[d.Id] = d;
  });
  F.brainrotDef = function (id) {
    return id && Object.prototype.hasOwnProperty.call(brainrotById, id) ? brainrotById[id] : null;
  };

  var mutationById = {};
  C.Mutations.forEach(function (d) {
    mutationById[d.Id] = d;
  });
  F.mutationDef = function (id) {
    return id && Object.prototype.hasOwnProperty.call(mutationById, id) ? mutationById[id] : null;
  };
  F.mutationMult = function (id) {
    var def = F.mutationDef(id);
    return def ? def.Mult : 1;
  };

  F.managerIcon = function (manager) {
    var def = F.brainrotDef(manager.Brainrot);
    return def ? def.Icon : "👔";
  };

  /** Einkommens-Bonus aller Brainrot-Manager, die in der Basis arbeiten */
  F.brainrotMultiplier = function (data) {
    var bonus = 0;
    for (var i = 0; i < data.Managers.length; i++) {
      var m = data.Managers[i];
      if (m.AssignedTo) {
        var def = F.brainrotDef(m.Brainrot);
        if (def) bonus += def.Income * F.mutationMult(m.Mutation);
      }
    }
    return 1 + bonus;
  };

  // Index StationKey -> Manager (wird bei Änderungen neu gebaut)
  F.invalidateManagers = function (data) {
    data.__mgrIndex = null;
  };

  F.managerFor = function (data, key) {
    var idx = data.__mgrIndex;
    if (!idx || idx.list !== data.Managers || idx.count !== data.Managers.length) {
      var map = {};
      for (var i = 0; i < data.Managers.length; i++) {
        var m = data.Managers[i];
        if (m.AssignedTo) map[m.AssignedTo] = m;
      }
      idx = { list: data.Managers, count: data.Managers.length, map: map };
      Object.defineProperty(data, "__mgrIndex", { value: idx, writable: true, configurable: true, enumerable: false });
    }
    return Object.prototype.hasOwnProperty.call(idx.map, key) ? idx.map[key] : null;
  };

  F.findManager = function (data, id) {
    for (var i = 0; i < data.Managers.length; i++) {
      if (data.Managers[i].Id === id) return data.Managers[i];
    }
    return null;
  };

  F.isAbilityActive = function (manager, now) {
    return !!manager && manager.ActiveUntil > now;
  };

  function abilityMult(manager, abilityId, now) {
    if (manager && manager.Ability === abilityId && manager.ActiveUntil > now) {
      return F.rarityDef(manager.Rarity).AbilityMultiplier;
    }
    return 1;
  }

  function passiveSpeed(manager) {
    if (manager) return F.rarityDef(manager.Rarity).PassiveSpeed * F.mutationMult(manager.Mutation);
    return 1;
  }
  F.passiveSpeed = passiveSpeed;

  F.abilityValueText = function (manager) {
    var rarity = F.rarityDef(manager.Rarity);
    if (manager.Ability === "Discount") return Math.floor(rarity.Discount * 100 + 0.5) + "%";
    return "x" + rarity.AbilityMultiplier;
  };

  F.abilityDescription = function (manager) {
    var def = C.Managers.Abilities[manager.Ability];
    if (!def) return "";
    return def.Description.replace("%s", F.abilityValueText(manager));
  };

  F.managerHireCost = function (data, area) {
    var base = C.Managers.HireBaseCost[area] || 100;
    var hired = data.ManagersHired[area] || 0;
    return B.mul(B.new(base), B.powNum(C.Managers.HireCostGrowth, hired));
  };

  /** Preis eines Managers auf dem Laufband (Seltenere kosten mehr) */
  F.marketPrice = function (data, area, rarityId, mutationId) {
    var mult = (C.ManagerMarket.RarityPrice[rarityId] || 1) * F.mutationMult(mutationId);
    return B.mulNum(F.managerHireCost(data, area), mult);
  };

  // ------------------------------------------------------------------
  // Globale Multiplikatoren
  // ------------------------------------------------------------------
  F.isBoostActive = function (data, boostId, now) {
    var u = data.Boosts[boostId];
    return typeof u === "number" && u > now;
  };

  F.hasPower = function (data, powerId) {
    return !!data.Powers && data.Powers[powerId] === true;
  };

  // ------------------------------------------------------------------
  // Pets & Eier
  // ------------------------------------------------------------------
  var petById = {};
  C.Pets.List.forEach(function (d) {
    petById[d.Id] = d;
  });
  var petRarityById = {};
  var petRarityIndex = {};
  C.Pets.Rarities.forEach(function (d, i) {
    petRarityById[d.Id] = d;
    petRarityIndex[d.Id] = i + 1;
  });

  /** Verschmolzene Pets heißen "Hamster_G" (golden) und "Hamster_R" (Regenbogen) */
  F.PET_TIERS = [
    { Suffix: "", Name: "", Bonus: 1 },
    { Suffix: "_G", Name: "Golden", Bonus: 2, Color: "#ffc83a" },
    { Suffix: "_R", Name: "Regenbogen", Bonus: 5, Color: "#ff7ac8" },
  ];
  F.petBase = function (petId) {
    return String(petId).replace(/_[GR]$/, "");
  };
  var fused = {};
  F.petDef = function (petId) {
    if (typeof petId !== "string") return null;
    if (Object.prototype.hasOwnProperty.call(petById, petId)) return petById[petId];
    if (Object.prototype.hasOwnProperty.call(fused, petId)) return fused[petId];
    var m = /^(.+)_([GR])$/.exec(petId);
    if (!m || !Object.prototype.hasOwnProperty.call(petById, m[1])) return null;
    var b = petById[m[1]];
    var t = m[2] === "G" ? 1 : 2;
    var nm = b.Name;
    if (t === 1) nm = /^Gold/.test(nm) ? "Echt" + nm.charAt(0).toLowerCase() + nm.slice(1) : "Gold-" + nm;
    else nm = /^Regenbogen/.test(nm) ? "Super-" + nm : "Regenbogen-" + nm;
    return (fused[petId] = { Id: petId, Name: nm, Icon: b.Icon, Rarity: b.Rarity, Multiplier: Math.round((1 + (b.Multiplier - 1) * F.PET_TIERS[t].Bonus) * 100) / 100, Tier: t, Base: b.Id });
  };
  F.petRarity = function (rarityId) {
    return petRarityById[rarityId] || C.Pets.Rarities[0];
  };
  F.petRarityIndex = function (rarityId) {
    return petRarityIndex[rarityId] || 1;
  };
  F.eggDef = function (eggId) {
    for (var i = 0; i < C.Eggs.length; i++) {
      if (C.Eggs[i].Id === eggId) return C.Eggs[i];
    }
    return null;
  };
  F.petChance = function (petId) {
    for (var i = 0; i < C.Eggs.length; i++) {
      var ch = C.Eggs[i].Chances;
      for (var j = 0; j < ch.length; j++) {
        if (ch[j].Pet === petId) return ch[j].Chance;
      }
    }
    return null;
  };
  F.formatChance = function (chance) {
    var text = chance >= 10 ? chance.toFixed(1) : chance.toFixed(3);
    text = text.replace(/0+$/, "").replace(/\.$/, "");
    return text + "%";
  };
  F.formatPetMultiplier = function (m) {
    if (m >= 100) return "x" + Math.floor(m + 0.5);
    var text = m.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return "x" + text;
  };

  F.petSlots = function (data) {
    return Math.min(C.Pets.MaxSlots, C.Pets.BaseSlots + data.PetSlotsBought + data.PetSlotsExtra);
  };

  F.nextCashSlotCost = function (data) {
    var cost = C.Pets.CashSlotCosts[data.PetSlotsBought];
    if (cost === undefined || F.petSlots(data) >= C.Pets.MaxSlots) return null;
    return B.new(cost);
  };

  F.petMultiplier = function (data) {
    var bonus = 0;
    var counted = 0;
    var slots = F.petSlots(data);
    for (var i = 0; i < data.Pets.length; i++) {
      var pet = data.Pets[i];
      if (pet.Equipped && counted < slots) {
        var def = F.petDef(pet.Pet);
        if (def) {
          bonus += def.Multiplier - 1;
          counted += 1;
        }
      }
    }
    return 1 + bonus;
  };

  F.equippedCount = function (data) {
    var n = 0;
    for (var i = 0; i < data.Pets.length; i++) if (data.Pets[i].Equipped) n++;
    return n;
  };

  function petNum(id) {
    var n = parseInt(String(id).replace(/^P/, ""), 10);
    return isNaN(n) ? 0 : n;
  }

  F.sortPetsByPower = function (pets) {
    var sorted = pets.slice();
    sorted.sort(function (a, b) {
      var da = F.petDef(a.Pet), db = F.petDef(b.Pet);
      var ma = da ? da.Multiplier : 0;
      var mb = db ? db.Multiplier : 0;
      if (ma !== mb) return mb - ma;
      return petNum(a.Id) - petNum(b.Id);
    });
    return sorted;
  };

  F.eggCost = function (data, egg) {
    var base = B.new(egg.BaseCost);
    if (egg.Currency !== "Cash" || !egg.DepthFactor) return base;
    var depthCost = B.mulNum(F.shaftDef(data.Shafts.length).UnlockCost, egg.DepthFactor);
    return B.max(base, depthCost);
  };

  F.rebirthMultiplier = function (rebirths) {
    var cfg = C.Rebirth;
    return B.powNum(cfg.IncomeFactor, clamp(rebirths, 0, cfg.MaxScaledRebirths));
  };

  F.priceFactor = function (data) {
    var cfg = C.Rebirth;
    return B.powNum(cfg.PriceFactor, clamp(data.Rebirths, 0, cfg.MaxScaledRebirths));
  };

  /**
   * Alles, was den Verkaufserlös multipliziert (ohne Lager-Verkaufspreis).
   * Als BigNum, weil 10^250 (Rebirths) in einer normalen Zahl zu groß wäre.
   */
  F.cashMultiplier = function (data, ctx) {
    var mult = 1;
    if (F.isBoostActive(data, "Cash", ctx.Now)) mult *= 2;
    if (ctx.Passes.DoubleCash) mult *= 2;
    mult *= ctx.EventCashMultiplier;
    if (F.hasPower(data, "GoldenTouch")) mult *= C.Admin.GoldenTouchMultiplier;
    mult *= F.petMultiplier(data);
    mult *= F.brainrotMultiplier(data);
    mult *= F.levelBonus(data);
    mult *= F.lootBonus(data);
    if (F.bookBonus) mult *= F.bookBonus(data);
    mult *= ctx.PartyMultiplier || 1;
    return B.mulNum(F.rebirthMultiplier(data.Rebirths), mult);
  };

  /** Beute-Bonus: jeder gestohlene Manager, der arbeitet, bringt extra */
  F.lootBonus = function (data) {
    var rc = C.Raid;
    if (!rc) return 1;
    var n = 0;
    for (var i = 0; i < data.Managers.length; i++) if (data.Managers[i].Stolen && data.Managers[i].AssignedTo) n++;
    return 1 + Math.min(rc.LootBonusMax, n * rc.LootBonus);
  };

  /** Dauerhafter Bonus durch das Spieler-Level (+2 % pro Level) */
  F.levelBonus = function (data) {
    var lv = data.PlayerLevel > 1 ? data.PlayerLevel : 1;
    var pc = C.Progress;
    return pc ? 1 + pc.LevelIncomeBonus * (lv - 1) : 1;
  };

  /** XP, die man von Level lv auf lv+1 braucht */
  F.xpNeeded = function (lv) {
    return Math.round(25 * Math.pow(Math.max(1, lv), 1.5) + 25);
  };

  F.globalSpeedMultiplier = function (data, ctx) {
    var mult = ctx.EventSpeedMultiplier;
    if (F.isBoostActive(data, "Speed", ctx.Now)) mult *= 2;
    if (F.hasPower(data, "MineTurbo")) mult *= C.Admin.MineTurboMultiplier;
    return mult;
  };

  function clampDuration(d) {
    return Math.max(C.MinCycleDuration, d);
  }

  // ------------------------------------------------------------------
  // Schacht
  // ------------------------------------------------------------------
  F.shaftBaseYield = function (data, index) {
    var station = data.Shafts[index - 1];
    if (!station) return B.zero();
    var def = F.shaftDef(index);
    var valueMult = linearMult(F.trackDef("Shaft", "Value"), F.level(station, "Value"));
    return B.mulNum(def.BaseYield, valueMult);
  };

  F.shaftYield = function (data, index, ctx) {
    var manager = F.managerFor(data, F.shaftKey(index));
    return B.mulNum(F.shaftBaseYield(data, index), abilityMult(manager, "Value", ctx.Now));
  };

  F.shaftDuration = function (data, index, ctx, ignoreAbility) {
    var station = data.Shafts[index - 1];
    if (!station) return Infinity;
    var def = F.shaftDef(index);
    var manager = F.managerFor(data, F.shaftKey(index));
    var speed = linearMult(F.trackDef("Shaft", "Speed"), F.level(station, "Speed"));
    speed *= passiveSpeed(manager);
    if (!ignoreAbility) speed *= abilityMult(manager, "Speed", ctx.Now);
    speed *= F.globalSpeedMultiplier(data, ctx);
    return clampDuration(def.BaseCycle / speed);
  };

  F.shaftCapacity = function (data, index) {
    var station = data.Shafts[index - 1];
    if (!station) return B.zero();
    var def = F.trackDef("Shaft", "Capacity");
    var level = F.level(station, "Capacity");
    var cycles = ((def && def.BaseCycles) || 10) + ((def && def.PerLevel) || 0) * (level - 1);
    return B.mulNum(F.shaftBaseYield(data, index), cycles);
  };

  // ------------------------------------------------------------------
  // Aufzug
  // ------------------------------------------------------------------
  F.elevatorBaseTrip = function (data) {
    var shafts = Math.min(data.Shafts.length, C.Elevator.TripShaftCap);
    return C.Elevator.BaseTrip + C.Elevator.PerShaftTrip * shafts;
  };

  F.elevatorDuration = function (data, ctx, ignoreAbility) {
    var manager = F.managerFor(data, "Elevator");
    var base = F.elevatorBaseTrip(data);
    var speed = linearMult(F.trackDef("Elevator", "Speed"), F.level(data.Elevator, "Speed"));
    speed *= passiveSpeed(manager);
    if (!ignoreAbility) speed *= abilityMult(manager, "Speed", ctx.Now);
    speed *= F.globalSpeedMultiplier(data, ctx);
    return clampDuration(base / speed);
  };

  F.elevatorLoad = function (data, ctx, ignoreAbility) {
    var manager = F.managerFor(data, "Elevator");
    var load = B.mul(loadFor(F.trackDef("Elevator", "Capacity"), F.level(data.Elevator, "Capacity")), depthFactor(data));
    if (!ignoreAbility) load = B.mulNum(load, abilityMult(manager, "Capacity", ctx.Now));
    return load;
  };

  // ------------------------------------------------------------------
  // Lager / Verkauf
  // ------------------------------------------------------------------
  F.warehouseDuration = function (data, ctx, ignoreAbility) {
    var manager = F.managerFor(data, "Warehouse");
    var speed = linearMult(F.trackDef("Warehouse", "Speed"), F.level(data.Warehouse, "Speed"));
    speed *= passiveSpeed(manager);
    if (!ignoreAbility) speed *= abilityMult(manager, "Speed", ctx.Now);
    speed *= F.globalSpeedMultiplier(data, ctx);
    return clampDuration(C.Warehouse.BaseCycle / speed);
  };

  F.warehouseLoad = function (data, ctx, ignoreAbility) {
    var manager = F.managerFor(data, "Warehouse");
    var load = B.mul(loadFor(F.trackDef("Warehouse", "Capacity"), F.level(data.Warehouse, "Capacity")), depthFactor(data));
    if (!ignoreAbility) load = B.mulNum(load, abilityMult(manager, "Capacity", ctx.Now));
    return load;
  };

  F.sellPriceMultiplier = function (data) {
    return linearMult(F.trackDef("Warehouse", "Value"), F.level(data.Warehouse, "Value"));
  };

  F.saleValue = function (data, oreValue, ctx) {
    return B.mul(B.mulNum(oreValue, F.sellPriceMultiplier(data)), F.cashMultiplier(data, ctx));
  };

  // ------------------------------------------------------------------
  // Einkommen pro Sekunde (Engpass-Rechnung)
  // ------------------------------------------------------------------
  F.incomePerSecond = function (data, ctx, requireAutomation) {
    var shaftSum = B.zero();
    for (var i = 1; i <= data.Shafts.length; i++) {
      var automated = F.managerFor(data, F.shaftKey(i)) !== null;
      if (automated || !requireAutomation) {
        var rate = B.divNum(F.shaftBaseYield(data, i), F.shaftDuration(data, i, ctx, true));
        shaftSum = B.add(shaftSum, rate);
      }
    }
    var elevatorRate = B.zero();
    if (!requireAutomation || F.managerFor(data, "Elevator")) {
      elevatorRate = B.divNum(F.elevatorLoad(data, ctx, true), F.elevatorDuration(data, ctx, true));
    }
    var warehouseRate = B.zero();
    if (!requireAutomation || F.managerFor(data, "Warehouse")) {
      warehouseRate = B.divNum(F.warehouseLoad(data, ctx, true), F.warehouseDuration(data, ctx, true));
    }
    var bottleneck = B.min(shaftSum, B.min(elevatorRate, warehouseRate));
    return F.saleValue(data, bottleneck, ctx);
  };

  // ------------------------------------------------------------------
  // Upgrade-Kosten
  // ------------------------------------------------------------------
  function trackBaseCost(area, index, def) {
    if (area === "Shaft" && index) return B.mulNum(F.shaftDef(index).BaseYield, def.CostFactor || 1);
    return B.new(def.BaseCost || 10);
  }

  F.discountFor = function (data, key, now) {
    var manager = F.managerFor(data, key);
    if (manager && manager.Ability === "Discount" && manager.ActiveUntil > now) {
      return F.rarityDef(manager.Rarity).Discount;
    }
    return 0;
  };

  function costForLevels(base, growth, level, n, discount) {
    var first = B.mul(base, B.powNum(growth, level - 1));
    var seriesFactor;
    if (growth === 1) {
      seriesFactor = B.new(n);
    } else {
      seriesFactor = B.divNum(B.sub(B.powNum(growth, n), B.one()), growth - 1);
    }
    return B.mulNum(B.mul(first, seriesFactor), 1 - discount);
  }

  /** Angebot für einen Upgrade-Kauf. amount = 1, 10 oder -1 (Maximum leistbar) */
  F.upgradeQuote = function (data, key, trackId, amount, now) {
    var p = F.parseKey(key);
    var area = p[0], index = p[1];
    if (!area) return null;
    var station = F.getStation(data, key);
    var def = F.trackDef(area, trackId);
    if (!station || !def) return null;
    var level = F.level(station, trackId);
    var remaining = def.MaxLevel - level;
    if (remaining <= 0) return { Levels: 0, Cost: B.zero(), Affordable: false, Maxed: true };
    var base = B.mul(trackBaseCost(area, index, def), F.priceFactor(data));
    var discount = F.discountFor(data, key, now);
    var n;
    if (amount === -1) {
      var first = costForLevels(base, def.Growth, level, 1, discount);
      if (B.lt(data.Cash, first)) {
        n = 1;
      } else if (def.Growth === 1) {
        n = Math.floor(B.toNumber(B.div(data.Cash, first)));
      } else {
        var ratio = B.add(B.mulNum(B.div(data.Cash, first), def.Growth - 1), B.one());
        n = Math.floor(B.log10(ratio) / Math.log10(def.Growth));
        if (n >= 1 && B.gt(costForLevels(base, def.Growth, level, n, discount), data.Cash)) n -= 1;
        n = Math.max(n, 1);
      }
    } else {
      n = Math.max(1, Math.floor(amount));
    }
    if (!(n >= 1)) n = 1;
    n = clamp(n, 1, remaining);
    var cost = costForLevels(base, def.Growth, level, n, discount);
    return { Levels: n, Cost: cost, Affordable: B.gte(data.Cash, cost), Maxed: false };
  };

  F.trackEffectText = function (data, key, trackId, level) {
    var p = F.parseKey(key);
    var area = p[0], index = p[1];
    var def = area ? F.trackDef(area, trackId) : null;
    if (!area || !def) return "";
    if (trackId === "Speed") {
      var base;
      if (area === "Shaft" && index) base = F.shaftDef(index).BaseCycle;
      else if (area === "Elevator") base = F.elevatorBaseTrip(data);
      else base = C.Warehouse.BaseCycle;
      var duration = Math.max(C.MinCycleDuration, base / linearMult(def, level));
      return duration.toFixed(2) + " Sek";
    } else if (trackId === "Value") {
      if (area === "Shaft" && index) {
        var y = B.mulNum(F.shaftDef(index).BaseYield, linearMult(def, level));
        return B.formatMoney(y, C.CurrencySymbol);
      }
      return "x" + linearMult(def, level).toFixed(2) + " Preis";
    } else if (trackId === "Capacity") {
      if (area === "Shaft") {
        var cycles = (def.BaseCycles || 10) + (def.PerLevel || 0) * (level - 1);
        return cycles + " Erze";
      }
      return B.format(B.mul(loadFor(def, level), depthFactor(data))) + " pro Fahrt";
    }
    return "";
  };

  // ------------------------------------------------------------------
  // Schacht freischalten
  // ------------------------------------------------------------------
  F.nextShaftCost = function (data) {
    var nextIndex = data.Shafts.length + 1;
    if (nextIndex > C.ShaftCount) return null;
    return B.mul(F.shaftDef(nextIndex).UnlockCost, F.priceFactor(data));
  };

  // ------------------------------------------------------------------
  // Rebirth
  // ------------------------------------------------------------------
  F.rebirthPointsFor = function (runCash) {
    var cfg = C.Rebirth;
    var ratio = B.divNum(runCash, cfg.MinRunCash);
    if (B.lt(ratio, B.one())) return 0;
    var pts = Math.floor(cfg.PointsScale * Math.pow(1 + B.log10(ratio), cfg.PointsPower));
    return isFinite(pts) ? pts : 0;
  };

  F.rebirthCost = function (data) {
    var cfg = C.Rebirth;
    return B.mulNum(B.powNum(cfg.CostGrowth, data.Rebirths), cfg.MinRunCash);
  };

  F.rebirthPointsAvailable = function (data) {
    if (B.lt(data.Cash, F.rebirthCost(data))) return 0;
    return Math.max(1, F.rebirthPointsFor(data.RunCash));
  };

  F.rebirthGems = function (points) {
    var cfg = C.Rebirth;
    var gems = cfg.GemsBase + Math.floor(Math.sqrt(Math.max(points, 0)) * cfg.GemsPerSqrtPoint);
    return Math.min(gems, cfg.GemsMax);
  };

  // ------------------------------------------------------------------
  // Offline / Daily
  // ------------------------------------------------------------------
  F.offlineCapSeconds = function (passes) {
    var hours = passes.LongOffline ? C.Offline.MaxHoursWithPass : C.Offline.MaxHours;
    return hours * 3600;
  };

  F.dailyReward = function (streakDay) {
    var rewards = C.Daily.Rewards;
    return rewards[(streakDay - 1) % rewards.length];
  };

  F.dailyAvailable = function (data, now) {
    return Math.floor(now / 86400) > Math.floor(data.LastDailyClaim / 86400);
  };

  F.nextDailyStreak = function (data, now) {
    if (data.LastDailyClaim <= 0 || now - data.LastDailyClaim > C.Daily.StreakResetHours * 3600) return 1;
    return data.DailyStreak + 1;
  };

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }
  F.formatDuration = function (seconds) {
    seconds = Math.max(0, Math.floor(seconds || 0));
    var h = idiv(seconds, 3600);
    var m = idiv(seconds % 3600, 60);
    var s = seconds % 60;
    if (h > 0) return h + "h " + pad2(m) + "m";
    if (m > 0) return m + "m " + pad2(s) + "s";
    return s + "s";
  };

  F.money = function (a) {
    return B.formatMoney(a, C.CurrencySymbol);
  };

  IM.Formulas = F;
})(typeof window !== "undefined" ? window : globalThis);
