/*
  Game
  ====
  Spielstand, Geld, Helfer, Neustart, Offline-Geld, Belohnungen, Events,
  Shop, Pets und Admin-Befehle für den eigenen Spielstand. Das Graben selbst
  (Schichten, Hacken, Rucksack) steht in graben.js.

  Kein DOM-Zugriff hier drin - die Oberfläche (ui.js) liest nur den
  Zustand und ruft die Aktionen auf. Alle Aktionen geben [ok, meldung] zurück.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var B = IM.BigNum;
  var C = IM.Config;
  var F = IM.Formulas;

  var G = {};
  G.VERSION = 1;
  G.clockOffset = 0; // nur für Tests
  G.data = null;
  G.event = null; // { Id, Name, EndsAt, Cash, Speed }
  G.offline = null; // { Amount, Seconds, Capped }
  G.hiddenAt = 0;
  G.paused = false;
  G.nextEventAt = 0;
  G.listeners = [];
  G.storage = null; // localStorage oder Ersatz (Tests)

  G.now = function () {
    return Date.now() / 1000 + G.clockOffset;
  };

  // ------------------------------------------------------------------
  // Ereignisse an die Oberfläche
  // ------------------------------------------------------------------
  G.on = function (fn) {
    G.listeners.push(fn);
  };
  function emit(kind, a, b) {
    for (var i = 0; i < G.listeners.length; i++) {
      try {
        G.listeners[i](kind, a, b);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
  }
  G.emit = emit;
  // Neuigkeiten aus der Welt (gebremst, siehe U.news)
  function news(text, kind) {
    emit("news", text, kind);
  }
  function notify(text, kind) {
    emit("notify", text, kind || "info");
  }
  function effect(kind, payload) {
    emit("effect", kind, payload || {});
  }

  function rand() {
    return Math.random();
  }
  function randInt(lo, hi) {
    return lo + Math.floor(rand() * (hi - lo + 1));
  }

  // ------------------------------------------------------------------
  // Spielstand
  // ------------------------------------------------------------------
  G.newData = function () {
    return {
      Version: G.VERSION,
      Cash: B.new(C.StartingCash),
      TotalCash: B.zero(),
      Gems: 0,
      Rebirths: 0,
      Dig: IM.Graben ? IM.Graben.fresh() : null,
      Managers: [],
      NextManagerId: 1,
      Boosts: {},
      LastOnline: 0,
      PlaytimeSeconds: 0,
      PlaytimeGemTimer: 0,
      DailyStreak: 0,
      LastDailyClaim: 0,
      Powers: {},
      Passes: {},
      Luck: { Mult: 1, Until: 0 },
      Pets: [],
      NextPetId: 1,
      PetSlotsBought: 0,
      PetSlotsExtra: 0,
      EggsOpened: 0,
      Stats: { ManagersFound: 0 },
      Settings: { Sound: true },
      PlayerLevel: 1,
      Xp: 0,
      Quests: [],
      QuestsDone: 0,
      QuestSerial: 0,
      Counters: {},
      ChestsOpened: 0,
      PlayerName: "",
    };
  };

  function num(v, def, lo, hi) {
    if (typeof v !== "number" || v !== v || v === Infinity || v === -Infinity) return def;
    if (lo !== undefined && v < lo) return lo;
    if (hi !== undefined && v > hi) return hi;
    return v;
  }
  function int(v, def, lo, hi) {
    return Math.floor(num(v, def, lo, hi));
  }
  function posBig(v) {
    return B.clampPositive(B.from(v));
  }
  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function validRarity(id) {
    return C.Managers.Rarities.some(function (r) {
      return r.Id === id;
    });
  }
  /**
   * Spielstand aus dem alten Spiel (Schächte, Aufzug, Laufband) umwandeln:
   * Pets, Gems, Level, Reittiere, Haus und Helfer bleiben. Das alte Geld ist im
   * neuen Spiel nichts wert, dafür gibt es eine bessere Hacke und Gems.
   */
  function fromOldGame(raw, d) {
    var shafts = Array.isArray(raw.Shafts) ? raw.Shafts.length : 1;
    if (shafts <= 1 && !d.Rebirths) return;
    d.Cash = B.new(C.StartingCash);
    d.TotalCash = B.zero();
    d.Gems += Math.min(150, d.Rebirths * 10 + Math.floor(shafts / 2));
    d.Rebirths = 0;
    d.Dig.Pick = Math.min(4, 1 + Math.floor(shafts / 4));
    d.Dig.Bag = Math.min(3, 1 + Math.floor(shafts / 6));
    d.FromOld = true;
  }

  /** Prüft einen geladenen Spielstand gegen das erwartete Format */
  G.sanitize = function (raw) {
    var d = G.newData();
    if (!isObj(raw)) {
      // neuer Spielstand: auch Kampf, Extras, Geschichte … sofort anlegen
      if (G.sanitizeExtra) G.sanitizeExtra({}, d);
      return d;
    }
    d.Cash = posBig(raw.Cash);
    d.TotalCash = posBig(raw.TotalCash);
    d.Gems = int(raw.Gems, 0, 0, 1e12);
    d.Rebirths = int(raw.Rebirths, 0, 0, 1e6);

    d.Dig = IM.Graben.clean(raw.Dig);
    if (!isObj(raw.Dig)) fromOldGame(raw, d);
    else if (raw.FromOld === true) d.FromOld = true;

    // Helfer
    var usedIds = {};
    var maxId = 0;
    if (Array.isArray(raw.Managers)) {
      raw.Managers.forEach(function (m) {
        if (d.Managers.length >= C.Managers.MaxOwned) return;
        if (!isObj(m) || typeof m.Id !== "string" || usedIds[m.Id]) return;
        // seltene Figuren aus dem alten Spiel werden mythische Helfer
        var oldRare = m.Rarity === "BrainrotGod" || m.Rarity === "Secret" || m.Rarity === "OG";
        if (!validRarity(m.Rarity) && !oldRare) return;
        usedIds[m.Id] = true;
        var look = int(m.Look, 0, 0) || randInt(1, 999999999);
        var mgr = {
          Id: m.Id,
          Name: oldRare || typeof m.Name !== "string" ? C.Managers.Names[look % C.Managers.Names.length] : m.Name.slice(0, 40),
          Rarity: oldRare ? "Mythic" : m.Rarity,
          Mutation: F.mutationDef(m.Mutation) ? m.Mutation : null,
          Look: look,
        };
        var idNum = parseInt(String(m.Id).replace(/^M/, ""), 10);
        if (!isNaN(idNum)) maxId = Math.max(maxId, idNum);
        d.Managers.push(mgr);
      });
    }
    d.NextManagerId = Math.max(int(raw.NextManagerId, 1, 1), maxId + 1);
    if (isObj(raw.Boosts)) {
      ["Cash", "Speed"].forEach(function (k) {
        var v = num(raw.Boosts[k], 0, 0);
        if (v > 0) d.Boosts[k] = v;
      });
    }
    d.LastOnline = num(raw.LastOnline, 0, 0);
    d.PlaytimeSeconds = num(raw.PlaytimeSeconds, 0, 0);
    d.PlaytimeGemTimer = num(raw.PlaytimeGemTimer, 0, 0, C.Gems.PlaytimeInterval);
    d.DailyStreak = int(raw.DailyStreak, 0, 0);
    d.LastDailyClaim = num(raw.LastDailyClaim, 0, 0);

    if (isObj(raw.Powers)) {
      C.Admin.Powers.forEach(function (p) {
        if (raw.Powers[p.Id] === true) d.Powers[p.Id] = true;
      });
    }
    if (isObj(raw.Passes)) {
      C.Shop.Passes.forEach(function (p) {
        if (raw.Passes[p.Id] === true) d.Passes[p.Id] = true;
      });
    }
    if (isObj(raw.Luck)) {
      var lm = num(raw.Luck.Mult, 1, 1, 64);
      d.Luck = { Mult: C.Luck.Levels.indexOf(lm) !== -1 ? lm : 1, Until: num(raw.Luck.Until, 0, 0) };
    }

    // Pets
    var petIds = {};
    var maxPet = 0;
    if (Array.isArray(raw.Pets)) {
      raw.Pets.forEach(function (p) {
        if (d.Pets.length >= C.Pets.MaxOwned) return;
        if (!isObj(p) || typeof p.Id !== "string" || petIds[p.Id] || !F.petDef(p.Pet)) return;
        petIds[p.Id] = true;
        d.Pets.push({ Id: p.Id, Pet: p.Pet, Equipped: p.Equipped === true });
        var n = parseInt(String(p.Id).replace(/^P/, ""), 10);
        if (!isNaN(n)) maxPet = Math.max(maxPet, n);
      });
    }
    d.NextPetId = Math.max(int(raw.NextPetId, 1, 1), maxPet + 1);
    d.PetSlotsBought = int(raw.PetSlotsBought, 0, 0, C.Pets.CashSlotCosts.length);
    d.PetSlotsExtra = int(raw.PetSlotsExtra, 0, 0, C.Pets.ExtraSlots);
    // nicht mehr Pets ausgerüstet als Slots
    var slots = F.petSlots(d);
    var eq = 0;
    d.Pets.forEach(function (p) {
      if (p.Equipped) {
        eq++;
        if (eq > slots) p.Equipped = false;
      }
    });
    d.EggsOpened = int(raw.EggsOpened, 0, 0);
    if (isObj(raw.Stats)) {
      d.Stats.ManagersFound = int(raw.Stats.ManagersFound, 0, 0);
    }
    if (isObj(raw.Settings)) {
      d.Settings.Sound = raw.Settings.Sound !== false;
    }
    if (G.sanitizeExtra) G.sanitizeExtra(raw, d);
    return d;
  };

  // ------------------------------------------------------------------
  // Kontext / Geld
  // ------------------------------------------------------------------
  G.context = function () {
    var now = G.now();
    var ev = G.event && G.event.EndsAt > now ? G.event : null;
    return {
      Now: now,
      Passes: G.data.Passes,
      EventCashMultiplier: ev ? ev.Cash : 1,
      EventSpeedMultiplier: ev ? ev.Speed : 1,
      PartyMultiplier: (IM.Raid && IM.Raid.partyMult ? IM.Raid.partyMult() : 1) * (IM.Sky && IM.World && IM.World.ok ? IM.Sky.mult() : 1) * (IM.Show ? IM.Show.mult() : 1) * (IM.More && IM.World && IM.World.ok ? IM.More.mult() : 1),
    };
  };

  G.addCash = function (amount) {
    if (B.isNegative(amount) || B.isZero(amount)) return;
    var d = G.data;
    d.Cash = B.add(d.Cash, amount);
    d.TotalCash = B.add(d.TotalCash, amount);
  };
  G.spendCash = function (amount) {
    var d = G.data;
    if (B.isNegative(amount) || B.lt(d.Cash, amount)) return false;
    d.Cash = B.clampPositive(B.sub(d.Cash, amount));
    return true;
  };
  G.addGems = function (amount) {
    if (!(amount > 0)) return;
    G.data.Gems += Math.floor(amount);
  };
  G.spendGems = function (amount) {
    if (amount < 0 || G.data.Gems < amount) return false;
    G.data.Gems -= amount;
    return true;
  };

  /** So viel verdient man beim Graben ungefähr pro Sekunde: Maßstab für Belohnungen */
  G.income = function () {
    return F.incomePerSecond(G.data, G.context());
  };
  /** Belohnung in "Sekunden graben": gibt das Geld sofort und liefert den Betrag */
  G.reward = function (seconds, minimum) {
    var a = incomeFor(seconds, minimum === undefined ? 5 : minimum);
    G.addCash(a);
    return a;
  };
  function incomeFor(seconds, minimum) {
    return B.max(B.mulNum(G.income(), seconds), B.new(minimum));
  }

  // ------------------------------------------------------------------
  // Helfer: man befreit sie unter der Erde, die besten arbeiten von allein mit
  // ------------------------------------------------------------------
  /** opts: { Layer, Rarity, Mutation, Name, Look, Silent } -> Helfer oder null (alles voll) */
  G.hire = function (opts) {
    opts = opts || {};
    var d = G.data;
    if (d.Managers.length >= C.Managers.MaxOwned) return null;
    var names = C.Managers.Names;
    var mut = opts.Mutation === undefined ? rollMutation() : F.mutationDef(opts.Mutation);
    var m = {
      Id: "M" + d.NextManagerId,
      Name: typeof opts.Name === "string" && opts.Name ? opts.Name : names[randInt(0, names.length - 1)],
      Rarity: (opts.Rarity ? F.rarityDef(opts.Rarity) : rollRarity(opts.Layer || 0)).Id,
      Mutation: mut ? mut.Id : null,
      Look: typeof opts.Look === "number" && opts.Look > 0 ? Math.floor(opts.Look) : randInt(1, 999999999),
    };
    d.NextManagerId += 1;
    d.Stats.ManagersFound += 1;
    d.Managers.push(m);
    if (!opts.Silent) emit("reveal", m);
    return m;
  };

  G.fire = function (managerId) {
    var list = G.data.Managers;
    for (var i = 0; i < list.length; i++) {
      if (list[i].Id === managerId) {
        list.splice(i, 1);
        return [true, null];
      }
    }
    return [false, "Helfer nicht gefunden"];
  };

  G.luck = function () {
    var l = G.data.Luck;
    return l && l.Until > G.now() ? l.Mult : 1;
  };

  function weightedPick(weights, order) {
    var total = 0;
    order.forEach(function (k) {
      total += weights[k] || 0;
    });
    var roll = rand() * total;
    for (var i = 0; i < order.length; i++) {
      roll -= weights[order[i]] || 0;
      if (roll <= 0) return order[i];
    }
    return order[0];
  }
  G.weightedPick = weightedPick;

  function rollRarity(layer) {
    var luck = G.luck();
    var lucky = G.data.Passes.LuckyManagers === true;
    var weights = {};
    var order = [];
    C.Managers.Rarities.forEach(function (r, i) {
      var w = r.Weight;
      if (lucky && i >= 1) w *= C.Managers.LuckyMultiplier;
      // tiefer unten und mit Glück kommen Episch und besser häufiger
      if (i >= 2) w *= luck * (1 + layer * 0.35);
      weights[r.Id] = w;
      order.push(r.Id);
    });
    return F.rarityDef(weightedPick(weights, order));
  }
  G.rollRarity = rollRarity;

  function rollMutation() {
    var luck = G.luck();
    var roll = rand();
    var acc = 0;
    for (var i = 0; i < C.Mutations.length; i++) {
      var def = C.Mutations[i];
      acc += Math.min(def.Chance * luck, 0.15);
      if (roll < acc) return def;
    }
    return null;
  }
  G.rollMutation = rollMutation;

  // ------------------------------------------------------------------
  // Neustart (intern "Rebirth")
  // ------------------------------------------------------------------
  /** Geht, sobald man in diesem Durchgang im Erdkern war */
  G.canRebirth = function () {
    return G.data.Dig.Run >= IM.Graben.stationRow(IM.Graben.LAYERS.length - 1);
  };
  G.rebirth = function (force) {
    var d = G.data;
    if (!force && !G.canRebirth()) return [false, "Grab dich erst bis zum ☀️ Erdkern durch!"];
    d.Rebirths += 1;
    var gems = F.rebirthGems(d.Rebirths);
    d.Cash = B.new(C.StartingCash);
    d.Dig.Pick = 0;
    d.Dig.Bag = 0;
    d.Dig.Load = {};
    d.Dig.Run = 0;
    d.Dig.Stop = 0;
    if (IM.Graben3D && IM.Graben3D.restart) IM.Graben3D.restart(); // erst hochbringen, sonst zählt die Tiefe sofort wieder
    G.addGems(gems);
    G.save();
    effect("Rebirth", { Multiplier: B.format(F.rebirthMultiplier(d.Rebirths)) });
    effect("Gems", { Amount: gems });
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Offline (OfflineService)
  // ------------------------------------------------------------------
  G.computeOffline = function (elapsed) {
    var cap = F.offlineCapSeconds(G.data.Passes);
    var seconds = F.clamp(elapsed, 0, cap);
    var ctx = G.context();
    ctx.EventCashMultiplier = 1;
    ctx.EventSpeedMultiplier = 1;
    ctx.PartyMultiplier = 1; // Freunde und Wetter zählen nur, wenn man da ist
    var income = IM.Graben.helperIncome(G.data, ctx);
    var amount = B.mulNum(income, seconds * C.Offline.Efficiency);
    return { Amount: amount, Seconds: seconds, Capped: elapsed > cap };
  };

  /** Prüft, ob es Offline-Einnahmen gibt (nach Laden oder Tab-Rückkehr) */
  G.checkOffline = function (elapsed, quietTip) {
    if (!(elapsed >= C.Offline.MinSeconds)) return false;
    var r = G.computeOffline(elapsed);
    if (B.isZero(r.Amount)) {
      if (elapsed > 300 && !quietTip) news("Tipp: Befreie Helfer unter der Erde, dann verdienst du auch offline!", "info");
      return false;
    }
    if (G.offline) {
      // noch nicht eingesammelt: zusammenrechnen
      r.Amount = B.add(r.Amount, G.offline.Amount);
      r.Seconds += G.offline.Seconds;
      r.Capped = r.Capped || G.offline.Capped;
    }
    G.offline = r;
    emit("offline", r);
    return true;
  };

  G.claimOffline = function (double) {
    var p = G.offline;
    if (!p) return [false, "Nichts einzusammeln"];
    var amount = p.Amount;
    if (double) {
      if (!G.spendGems(C.Offline.DoubleGemCost)) return [false, "Nicht genug Gems"];
      amount = B.mulNum(amount, 2);
    }
    G.offline = null;
    G.addCash(amount);
    effect("Cash", { Amount: amount });
    G.save();
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Belohnungen (RewardService)
  // ------------------------------------------------------------------
  G.claimDaily = function () {
    var d = G.data;
    var now = G.now();
    if (!F.dailyAvailable(d, now)) return [false, "Heute schon abgeholt - komm morgen wieder!"];
    var streak = F.nextDailyStreak(d, now);
    var reward = F.dailyReward(streak);
    d.DailyStreak = streak;
    d.LastDailyClaim = now;
    G.addGems(reward.Gems);
    var cash = B.max(B.mulNum(G.income(), reward.IncomeSeconds), B.new(reward.MinCash));
    G.addCash(cash);
    effect("Gems", { Amount: reward.Gems });
    effect("Cash", { Amount: cash });
    notify("🎁 Tag " + streak + " abgeholt! Serie läuft weiter 🔥", "success");
    G.save();
    return [true, null];
  };

  function tickPlaytime(dt) {
    var d = G.data;
    d.PlaytimeSeconds += dt;
    d.PlaytimeGemTimer += dt;
    if (d.PlaytimeGemTimer >= C.Gems.PlaytimeInterval) {
      d.PlaytimeGemTimer = 0;
      G.addGems(C.Gems.PlaytimeAmount);
      effect("Gems", { Amount: C.Gems.PlaytimeAmount });
      notify("Danke fürs Spielen! +" + C.Gems.PlaytimeAmount + " 💎", "success");
    }
  }

  // ------------------------------------------------------------------
  // Events (EventService)
  // ------------------------------------------------------------------
  G.triggerEvent = function (eventId) {
    var now = G.now();
    if (G.event && G.event.EndsAt > now) return [false, "Es läuft schon ein Event"];
    var list = C.Events.List;
    var ev = list[randInt(0, list.length - 1)];
    if (eventId) {
      list.forEach(function (e) {
        if (e.Id === eventId) ev = e;
      });
    }
    G.event = { Id: ev.Id, Name: ev.Name, Description: ev.Description, EndsAt: now + ev.Duration, Cash: ev.CashMultiplier, Speed: ev.SpeedMultiplier };
    emit("serverEvent", { Started: true, Name: ev.Name, Description: ev.Description });
    return [true, null];
  };

  function scheduleEvent(now) {
    G.nextEventAt = now + C.Events.MinInterval + rand() * (C.Events.MaxInterval - C.Events.MinInterval);
  }

  function tickEvents(now) {
    if (G.event && G.event.EndsAt <= now) {
      var name = G.event.Name;
      G.event = null;
      emit("serverEvent", { Started: false, Name: name });
    }
    if (!C.Events.Enabled) return;
    if (G.nextEventAt <= 0) scheduleEvent(now);
    if (now >= G.nextEventAt) {
      scheduleEvent(now);
      G.triggerEvent(null);
    }
  }

  // ------------------------------------------------------------------
  // Shop (ShopService)
  // ------------------------------------------------------------------
  function addBoost(boostId, duration) {
    var now = G.now();
    var current = G.data.Boosts[boostId] || 0;
    var newUntil = Math.max(now, current) + duration;
    G.data.Boosts[boostId] = Math.min(newUntil, now + C.Shop.MaxBoostSeconds);
  }
  G.addBoost = addBoost;

  G.buyGemItem = function (itemId) {
    var item = null;
    C.Shop.GemItems.forEach(function (i) {
      if (i.Id === itemId) item = i;
    });
    if (!item) return [false, "Unbekannter Artikel"];
    if (!G.spendGems(item.Cost)) return [false, "Nicht genug Gems"];
    if (item.Boost && item.Duration) {
      addBoost(item.Boost, item.Duration);
      notify(item.Icon + " " + item.Name + " aktiviert!", "success");
    }
    if (item.Luck) {
      // stärkeres Glück bleibt stärker, die Zeit wird angehängt
      var lk = G.data.Luck && G.data.Luck.Until > G.now() ? G.data.Luck : { Mult: 1, Until: G.now() };
      G.data.Luck = { Mult: Math.max(lk.Mult, item.Luck), Until: Math.min(lk.Until + item.Duration, G.now() + C.Shop.MaxBoostSeconds) };
      notify(item.Icon + " " + item.Name + " aktiviert!", "success");
    }
    if (item.Spins) {
      IM.Extra.data().Spins += item.Spins;
      notify("🎡 Extra-Dreh! Das Glücksrad findest du unter Extras.", "success");
    }
    if (item.Item) {
      IM.Items.add(item.Item, item.Count || 1);
      notify(item.Icon + " " + item.Name + " eingepackt!", "success");
    }
    if (item.InstantIncomeSeconds) {
      var cash = incomeFor(item.InstantIncomeSeconds, 100);
      G.addCash(cash);
      effect("Cash", { Amount: cash });
    }
    G.save();
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Pets (PetService)
  // ------------------------------------------------------------------
  function rollPet(egg) {
    var total = 0;
    egg.Chances.forEach(function (c) {
      total += c.Chance;
    });
    var roll = rand() * total;
    for (var i = 0; i < egg.Chances.length; i++) {
      roll -= egg.Chances[i].Chance;
      if (roll <= 0) return egg.Chances[i];
    }
    return egg.Chances[0];
  }
  G.rollPet = rollPet;

  G.findPet = function (uid) {
    var pets = G.data.Pets;
    for (var i = 0; i < pets.length; i++) if (pets[i].Id === uid) return pets[i];
    return null;
  };

  G.addPet = function (petId, autoEquip) {
    var d = G.data;
    if (!F.petDef(petId) || d.Pets.length >= C.Pets.MaxOwned) return null;
    var pet = { Id: "P" + d.NextPetId, Pet: petId, Equipped: !!autoEquip && F.equippedCount(d) < F.petSlots(d) };
    d.NextPetId += 1;
    d.Pets.push(pet);
    return pet;
  };

  G.openEgg = function (eggId, count, free) {
    var egg = F.eggDef(eggId);
    if (!egg) return [false, "Unbekanntes Ei"];
    if (C.Pets.MultiOpen.indexOf(count) === -1) return [false, "Ungültige Anzahl"];
    var d = G.data;
    if (d.Pets.length + count > C.Pets.MaxOwned) return [false, "Inventar voll (" + C.Pets.MaxOwned + ")! Lass Pets frei."];
    var cost = B.mulNum(F.eggCost(d, egg), count);
    if (free) {
      // Geschenk (Admin)
    } else if (egg.Currency === "Gems") {
      if (!G.spendGems(B.toNumber(cost))) return [false, "Nicht genug Gems"];
    } else if (!G.spendCash(cost)) {
      return [false, "Nicht genug Geld"];
    }
    var results = [];
    for (var i = 0; i < count; i++) {
      var chance = rollPet(egg);
      var pet = G.addPet(chance.Pet, true);
      var def = F.petDef(chance.Pet);
      if (pet && def) {
        results.push({ Id: pet.Id, Pet: pet.Pet, Chance: chance.Chance, Equipped: pet.Equipped });
        if (chance.Chance <= C.Pets.AnnounceBelow) {
          notify("🎉 Du hast " + def.Icon + " " + def.Name + " (" + F.formatChance(chance.Chance) + ") geschlüpft!", "gold");
        }
      }
    }
    d.EggsOpened += count;
    G.save();
    emit("hatch", { EggId: egg.Id, Pets: results });
    return [true, null, results];
  };

  G.equipPet = function (uid, on) {
    var d = G.data;
    var pet = G.findPet(uid);
    if (!pet) return [false, "Pet nicht gefunden"];
    if (on && !pet.Equipped) {
      var slots = F.petSlots(d);
      if (F.equippedCount(d) >= slots) return [false, "Alle " + slots + " Slots belegt! Kaufe mehr Slots oder lege ein Pet ab."];
    }
    pet.Equipped = !!on;
    return [true, null];
  };

  G.equipBest = function () {
    var d = G.data;
    var slots = F.petSlots(d);
    d.Pets.forEach(function (p) {
      p.Equipped = false;
    });
    F.sortPetsByPower(d.Pets).forEach(function (p, i) {
      if (i < slots) p.Equipped = true;
    });
    return [true, null];
  };

  /** Drei gleiche Pets verschmelzen: normal -> golden -> Regenbogen */
  G.canFuse = function (petId) {
    var def = F.petDef(petId);
    if (!def || (def.Tier || 0) >= 2) return 0;
    return G.data.Pets.filter(function (p) {
      return p.Pet === petId;
    }).length;
  };
  G.fusePets = function (petId) {
    if (G.canFuse(petId) < 3) return [false, "Dafür brauchst du drei gleiche Pets"];
    var d = G.data;
    var def = F.petDef(petId);
    // zuerst die nehmen, die gerade nicht mitlaufen
    var use = d.Pets.filter(function (p) {
      return p.Pet === petId;
    })
      .sort(function (a, b) {
        return (a.Equipped ? 1 : 0) - (b.Equipped ? 1 : 0);
      })
      .slice(0, 3);
    var on = use.some(function (p) {
      return p.Equipped;
    });
    d.Pets = d.Pets.filter(function (p) {
      return use.indexOf(p) < 0;
    });
    var neu = G.addPet((def.Base || def.Id) + F.PET_TIERS[(def.Tier || 0) + 1].Suffix, on);
    G.save();
    return [true, null, neu];
  };

  G.releasePet = function (uid) {
    var pets = G.data.Pets;
    for (var i = 0; i < pets.length; i++) {
      if (pets[i].Id === uid) {
        pets.splice(i, 1);
        return [true, null];
      }
    }
    return [false, "Pet nicht gefunden"];
  };

  G.releaseWeak = function (rarityId) {
    var maxIndex = F.petRarityIndex(rarityId);
    if (maxIndex > 2) return [false, "Nur Gewöhnlich/Ungewöhnlich auf einmal"];
    var d = G.data;
    var kept = [];
    var released = 0;
    d.Pets.forEach(function (p) {
      var def = F.petDef(p.Pet);
      var weak = !!def && !def.Tier && F.petRarityIndex(def.Rarity) <= maxIndex;
      if (weak && !p.Equipped) released++;
      else kept.push(p);
    });
    if (released === 0) return [false, "Nichts zum Freilassen"];
    d.Pets = kept;
    notify("🐾 " + released + " Pets freigelassen", "info");
    return [true, null];
  };

  G.buyPetSlot = function () {
    var cost = F.nextCashSlotCost(G.data);
    if (!cost) return [false, "Alle Geld-Slots gekauft!"];
    if (!G.spendCash(cost)) return [false, "Nicht genug Geld"];
    G.data.PetSlotsBought += 1;
    notify("🐾 Neuer Pet-Slot! Jetzt " + F.petSlots(G.data) + " Slots", "success");
    G.save();
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Tick
  // ------------------------------------------------------------------
  var lastTick = 0;
  G.tick = function () {
    if (!G.data) return;
    var now = G.now();
    var dt = lastTick > 0 ? now - lastTick : 0;
    lastTick = now;
    if (G.paused) return;
    // gegen Sprünge (Tab war eingefroren): max. 1,5 s Spielzeit pro Tick
    dt = F.clamp(dt, 0, 1.5);
    G.addCash(B.mulNum(IM.Graben.helperIncome(), dt));
    tickEvents(now);
    tickPlaytime(dt);
    if (G.tickExtra) G.tickExtra(now, dt);
  };

  // ------------------------------------------------------------------
  // Speichern / Laden
  // ------------------------------------------------------------------
  function storage() {
    if (G.storage) return G.storage;
    try {
      if (typeof root.localStorage !== "undefined" && root.localStorage) return root.localStorage;
    } catch (e) {
      /* gesperrt (z. B. privater Modus) */
    }
    return null;
  }

  G.serialize = function () {
    var d = G.data;
    d.LastOnline = G.hiddenAt > 0 ? G.hiddenAt : G.now();
    return JSON.stringify(d);
  };

  G.saveFailed = false;
  G.save = function () {
    if (!G.data) return false;
    var s = storage();
    if (!s) {
      G.saveFailed = true;
      return false;
    }
    try {
      s.setItem(C.Data.StorageKey, G.serialize());
      G.saveFailed = false;
      return true;
    } catch (e) {
      G.saveFailed = true;
      return false;
    }
  };

  G.loadRaw = function () {
    var s = storage();
    if (!s) return null;
    try {
      var text = s.getItem(C.Data.StorageKey);
      if (!text) return null;
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  };

  /** Sicherheitskopie vom alten Spiel, bevor er umgewandelt wird */
  function keepOld(raw) {
    var s = storage();
    try {
      if (s && !s.getItem("IdleMiner_AltesSpiel")) s.setItem("IdleMiner_AltesSpiel", JSON.stringify(raw));
    } catch (e) {
      /* kein Platz: dann ohne Kopie */
    }
  }

  /** Startet das Spiel (lädt den Spielstand oder legt einen neuen an) */
  G.start = function () {
    var raw = G.loadRaw();
    G.isNewPlayer = raw === null;
    if (raw && !raw.Dig) keepOld(raw);
    G.data = G.sanitize(raw);
    G.event = null;
    G.offline = null;
    G.hiddenAt = 0;
    G.paused = false;
    lastTick = 0;
    G.nextEventAt = 0;
    var lastOnline = G.data.LastOnline;
    if (lastOnline > 0) G.checkOffline(G.now() - lastOnline, false);
    G.save();
  };

  /** Neuer Spielstand (Einstellungen -> Zurücksetzen) */
  G.resetSave = function () {
    var s = storage();
    if (s) {
      try {
        s.removeItem(C.Data.StorageKey);
      } catch (e) {
        /* egal */
      }
    }
    G.start();
  };

  G.exportSave = function () {
    var json = G.serialize();
    return btoa(unescape(encodeURIComponent(json)));
  };

  G.importSave = function (text) {
    var raw;
    try {
      var t = String(text || "").trim();
      var json = t.charAt(0) === "{" ? t : decodeURIComponent(escape(atob(t)));
      raw = JSON.parse(json);
    } catch (e) {
      return [false, "Ungültiger Spielstand-Code"];
    }
    if (!isObj(raw) || !(raw.Dig || raw.Shafts)) return [false, "Ungültiger Spielstand-Code"];
    var s = storage();
    if (s) {
      try {
        s.setItem(C.Data.StorageKey, JSON.stringify(raw));
      } catch (e) {
        return [false, "Speichern nicht möglich"];
      }
    }
    G.start();
    return [true, "Spielstand geladen!"];
  };

  /** Tab versteckt: Simulation anhalten, Zeit merken */
  G.onHidden = function () {
    if (!G.data || G.hiddenAt > 0) return;
    G.hiddenAt = G.now();
    G.paused = true;
    G.save();
  };

  /** Tab wieder sichtbar: verpasste Zeit wie Offline-Zeit gutschreiben */
  G.onVisible = function () {
    if (!G.data || G.hiddenAt <= 0) return;
    var elapsed = G.now() - G.hiddenAt;
    G.hiddenAt = 0;
    G.paused = false;
    lastTick = 0;
    if (elapsed >= C.Offline.MinSeconds) G.checkOffline(elapsed, true);
    G.save();
  };

  /** Seite wird geschlossen: nicht abgeholte Offline-Einnahmen gutschreiben */
  G.onUnload = function () {
    if (!G.data) return;
    if (G.offline) G.claimOffline(false);
    G.save();
  };

  // ------------------------------------------------------------------
  // Admin (Einzelspieler)
  // ------------------------------------------------------------------
  var A = {};
  G.admin = A;

  A.cash = function (amount) {
    if (!amount || B.isNegative(amount) || B.isZero(amount)) return [false, "Ungültiger Betrag"];
    G.addCash(amount);
    return [true, "💰 +" + F.money(amount)];
  };
  A.multCash = function (factor) {
    G.data.Cash = B.mulNum(G.data.Cash, factor);
    return [true, "💰 Geld x" + factor];
  };
  A.halfCash = function () {
    G.data.Cash = B.mulNum(G.data.Cash, 0.5);
    return [true, "Geld halbiert"];
  };
  A.zeroCash = function () {
    G.data.Cash = B.zero();
    return [true, "Geld auf 0"];
  };
  A.gems = function (n) {
    n = Math.floor(n);
    if (!(n > 0) || n > 1e9) return [false, "Ungültige Anzahl"];
    G.addGems(n);
    return [true, "💎 +" + n];
  };
  A.zeroGems = function () {
    G.data.Gems = 0;
    return [true, "Gems auf 0"];
  };
  // --- Graben ---
  function D() {
    return IM.Graben;
  }
  A.pick = function (tier) {
    G.data.Dig.Pick = F.clamp(Math.floor(tier), 0, D().PICKS.length - 1);
    return [true, "⛏️ " + D().PICKS[G.data.Dig.Pick].Name];
  };
  A.bag = function (tier) {
    G.data.Dig.Bag = F.clamp(Math.floor(tier), 0, D().BAGS.length - 1);
    return [true, "🎒 " + D().BAGS[G.data.Dig.Bag].Name];
  };
  A.maxGear = function () {
    A.pick(99);
    A.bag(99);
    return [true, "⬆️ Beste Hacke und bester Rucksack"];
  };
  /** Aufzug bis zu dieser Schicht frei (0 = nur oben) */
  A.layers = function (l) {
    var g = G.data.Dig;
    l = F.clamp(Math.floor(l), 0, D().LAYERS.length - 1);
    g.Stop = l;
    g.Run = D().stationRow(l);
    g.Depth = Math.max(g.Depth, g.Run);
    return [true, l ? "🛗 Aufzug fährt bis " + D().LAYERS[l].Name : "🛗 Aufzug nur noch oben"];
  };
  A.fillBag = function () {
    var l = D().layerOf(G.data.Dig.Run);
    var n = D().size() - D().load();
    if (n < 1) return [false, "Der Rucksack ist schon voll"];
    for (var i = 0; i < n; i++) {
      var o = l * 3 + (i % 3);
      G.data.Dig.Load[o] = (G.data.Dig.Load[o] || 0) + 1;
    }
    return [true, "🎒 Rucksack gefüllt"];
  };
  A.emptyBag = function () {
    G.data.Dig.Load = {};
    return [true, "🎒 Rucksack leer"];
  };
  A.allFinds = function (on) {
    var f = (G.data.Dig.Found = {});
    if (on)
      D().LAYERS.forEach(function (_, l) {
        f["f" + l] = 1;
        for (var k = 0; k < 3; k++) f["o" + (l * 3 + k)] = 1;
      });
    return [true, on ? "📖 Sammlung voll" : "📖 Sammlung leer"];
  };
  A.giveManager = function (rarityId, mutationId, count) {
    var n = 0;
    count = F.clamp(Math.floor(count || 1), 1, 20);
    for (var i = 0; i < count; i++) if (G.hire({ Rarity: rarityId, Mutation: mutationId || null, Silent: count > 1 })) n++;
    return n ? [true, "👷 " + n + " Helfer gegeben"] : [false, "Maximal " + C.Managers.MaxOwned + " Helfer"];
  };
  A.fireManagers = function () {
    var n = G.data.Managers.length;
    G.data.Managers = [];
    return [true, "🔥 " + n + " Helfer entlassen"];
  };
  A.rebirth = function () {
    return G.rebirth(true);
  };
  A.rebirthAdd = function (n) {
    n = Math.floor(n);
    if (!(n > 0)) return [false, "Ungültige Anzahl"];
    G.data.Rebirths = Math.min(G.data.Rebirths + n, 1e6);
    return [true, "⭐ +" + n + " Neustarts"];
  };
  A.zeroRebirth = function () {
    G.data.Rebirths = 0;
    return [true, "Neustarts auf 0"];
  };
  A.boost = function (boostId, seconds) {
    addBoost(boostId, seconds);
    return [true, "Boost aktiviert"];
  };
  A.setPass = function (passId, on) {
    if (on) G.data.Passes[passId] = true;
    else delete G.data.Passes[passId];
    return [true, on ? "Gamepass gegeben" : "Gamepass entfernt"];
  };
  A.setPower = function (powerId, on) {
    if (on) G.data.Powers[powerId] = true;
    else delete G.data.Powers[powerId];
    return [true, on ? "Kraft gegeben" : "Kraft entfernt"];
  };
  A.givePet = function (petId) {
    var p = G.addPet(petId, true);
    return p ? [true, "🐾 Pet gegeben"] : [false, "Inventar voll"];
  };
  A.freeEgg = function (eggId) {
    var r = G.openEgg(eggId, 1, true);
    return r[0] ? [true, "🥚 Ei wird geöffnet"] : r;
  };
  A.allPets = function () {
    var n = 0;
    C.Pets.List.forEach(function (def) {
      if (G.addPet(def.Id, false)) n++;
    });
    return n > 0 ? [true, "🐾 " + n + " Pets gegeben"] : [false, "Inventar voll"];
  };
  A.clearPets = function () {
    G.data.Pets = [];
    return [true, "Pets gelöscht"];
  };
  A.petSlots = function () {
    G.data.PetSlotsBought = C.Pets.CashSlotCosts.length;
    G.data.PetSlotsExtra = C.Pets.ExtraSlots;
    return [true, "🐾 " + F.petSlots(G.data) + " Pet-Slots"];
  };
  A.event = function (eventId) {
    return G.triggerEvent(eventId);
  };
  A.daily = function () {
    // kurz vor Mitternacht (UTC) "abgeholt" -> heute wieder frei, Serie bleibt
    G.data.LastDailyClaim = Math.floor(G.now() / 86400) * 86400 - 1;
    return [true, "🎁 Tägliche Belohnung wieder verfügbar"];
  };
  A.offline = function (seconds) {
    var had = G.offline;
    if (!G.checkOffline(seconds, true)) {
      if (!had) return [false, "Offline verdienen nur deine Helfer – du hast noch keine!"];
    }
    return [true, null];
  };
  /** Glück: mult = 1 schaltet aus */
  A.luck = function (mult, seconds) {
    if (mult <= 1) {
      G.data.Luck = { Mult: 1, Until: 0 };
      return [true, "🍀 Glück aus"];
    }
    if (C.Luck.Levels.indexOf(mult) === -1) return [false, "Ungültiges Glück"];
    G.data.Luck = { Mult: mult, Until: G.now() + seconds };
    notify("🍀 " + mult + "x GLÜCK für " + F.formatDuration(seconds) + "!", "gold");
    return [true, null];
  };
  // --- Spieler-Level, Aufgaben, Truhen ---
  A.xp = function (n) {
    if (!(n > 0) || n > 1e9) return [false, "Ungültige Anzahl"];
    IM.Progress.addXp(n);
    return [true, "📈 +" + Math.floor(n) + " XP"];
  };
  A.playerLevel = function (n) {
    var d = G.data;
    var max = IM.Config.Progress.MaxLevel;
    if (d.PlayerLevel >= max) return [false, "Schon das höchste Level"];
    for (var i = 0; i < n && d.PlayerLevel < max; i++) IM.Progress.addXp(Math.max(1, Math.ceil(F.xpNeeded(d.PlayerLevel) - d.Xp)));
    return [true, "📈 Level " + d.PlayerLevel];
  };
  A.finishQuests = function () {
    var list = G.data.Quests.map(function (q) {
      q.Done = true;
      return q.Id;
    });
    var n = 0;
    list.forEach(function (id) {
      if (IM.Progress.claimQuest(id)[0]) n++;
    });
    return n ? [true, "✅ " + n + " Aufgabe(n) abgeschlossen"] : [false, "Keine Aufgaben da"];
  };
  A.skipTutorial = function () {
    if (!IM.Progress.inTutorial()) return [false, "Die Anleitung ist schon fertig"];
    G.data.TutorialStep = IM.Progress.tutorialLength;
    G.data.Quests = [];
    IM.Progress.ensureQuests();
    return [true, "📖 Anleitung übersprungen"];
  };
  A.chest = function (kind) {
    if (G.chest) G.chest = null;
    IM.Progress.spawnChest(kind);
    return G.chest ? [true, null] : [false, "Truhe konnte nicht erscheinen"];
  };
  // --- Kampf ---
  A.trophies = function (n) {
    if (!(n > 0) || n > 1e7) return [false, "Ungültige Anzahl"];
    var c = IM.Combat.data();
    c.Trophies = Math.min(1e7, c.Trophies + Math.floor(n));
    c.Best = Math.max(c.Best, c.Trophies);
    return [true, "🏆 +" + Math.floor(n)];
  };
  A.zeroTrophies = function () {
    IM.Combat.data().Trophies = 0;
    return [true, "Pokale auf 0"];
  };
  A.allPowers = function (on) {
    var c = IM.Combat.data();
    if (on)
      IM.Combat.POWERS.forEach(function (p) {
        c.Owned[p.Id] = true;
      });
    else {
      c.Owned = { pick: true };
      c.Power = "pick";
    }
    return [true, on ? "✨ Alle Kräfte freigeschaltet" : "Kräfte zurückgesetzt"];
  };
  function combatXp(max) {
    var x = 0;
    for (var i = 1; i < max; i++) x += IM.Combat.xpForLevel(i);
    return x;
  }
  A.maxMastery = function () {
    var c = IM.Combat.data();
    IM.Combat.POWERS.forEach(function (p) {
      c.Mastery[p.Id] = combatXp(50);
    });
    return [true, "Meisterschaft aller Kräfte auf 50"];
  };
  A.maxCombatLevel = function () {
    IM.Combat.data().Xp = combatXp(50);
    return [true, "💪 Kampf-Level 50"];
  };
  A.ladder = function (open) {
    IM.Combat.data().Stage = open ? IM.Combat.LADDER.length : 0;
    return [true, open ? "Alle Liga-Gegner frei" : "Liga zurückgesetzt"];
  };
  A.rating = function (n) {
    if (!(n >= 100) || n > 4000) return [false, "Rating von 100 bis 4000"];
    var c = IM.Combat.data();
    c.Rating = Math.floor(n);
    c.BestRating = Math.max(c.BestRating, c.Rating);
    var t = IM.Combat.tier(c.Rating);
    return [true, t.Icon + " " + t.Name + " (" + c.Rating + ")"];
  };
  IM.Game = G;
})(typeof window !== "undefined" ? window : globalThis);
