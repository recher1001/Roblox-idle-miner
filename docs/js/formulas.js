/*
  Formulas
  ========
  Spielformeln an einem Ort: Helfer, Pets, Multiplikatoren, Belohnungen.
  Was ein Block wert ist und wie viel er aushält, steht in graben.js.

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

  // ------------------------------------------------------------------
  // Helfer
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

  F.findManager = function (data, id) {
    for (var i = 0; i < data.Managers.length; i++) {
      if (data.Managers[i].Id === id) return data.Managers[i];
    }
    return null;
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
    return B.new(egg.BaseCost);
  };

  /** Jeder Neustart: +100 % Verkaufspreis, für immer */
  F.rebirthMultiplier = function (rebirths) {
    return B.new(1 + clamp(rebirths, 0, 1e6));
  };

  /**
   * Alles, was den Verkaufserlös multipliziert (Neustarts, Pets, Level, Sammlung, Boosts).
   */
  F.cashMultiplier = function (data, ctx) {
    var mult = 1;
    if (F.isBoostActive(data, "Cash", ctx.Now)) mult *= 2;
    if (ctx.Passes.DoubleCash) mult *= 2;
    mult *= ctx.EventCashMultiplier;
    if (F.hasPower(data, "GoldenTouch")) mult *= C.Admin.GoldenTouchMultiplier;
    mult *= F.petMultiplier(data);
    mult *= F.levelBonus(data);
    if (F.bookBonus) mult *= F.bookBonus(data);
    mult *= ctx.PartyMultiplier || 1;
    return B.mulNum(F.rebirthMultiplier(data.Rebirths), mult);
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

  // ------------------------------------------------------------------
  // Neustart
  // ------------------------------------------------------------------
  F.rebirthGems = function (rebirths) {
    var cfg = C.Rebirth;
    return Math.min(cfg.GemsMax, cfg.GemsBase + cfg.GemsPer * rebirths);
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
