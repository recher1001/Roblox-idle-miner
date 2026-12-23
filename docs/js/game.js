/*
  Game
  ====
  Die komplette Spiellogik (Port der Roblox-Services):
    MineService, UpgradeService, ManagerService, ManagerMarketService,
    RebirthService, OfflineService, RewardService, EventService,
    ShopService, PetService und die Einzelspieler-Teile des AdminService.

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
  G.cycles = {};
  G.pending = {};
  G.market = [];
  G.event = null; // { Id, Name, EndsAt, Cash, Speed }
  G.offline = null; // { Amount, Seconds, Capped }
  G.hiddenAt = 0;
  G.paused = false;
  G.nextSpawnAt = 0;
  G.nextEventAt = 0;
  G.marketUid = 1;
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
  function newStation(area) {
    var levels = {};
    F.tracksFor(area).forEach(function (def) {
      levels[def.Id] = 1;
    });
    return { Levels: levels, Stock: B.zero() };
  }
  G.newStation = newStation;

  G.newData = function () {
    return {
      Version: G.VERSION,
      Cash: B.new(C.StartingCash),
      RunCash: B.zero(),
      TotalCash: B.zero(),
      Gems: 0,
      RebirthPoints: 0,
      Rebirths: 0,
      Shafts: [newStation("Shaft")],
      Elevator: newStation("Elevator"),
      Warehouse: newStation("Warehouse"),
      Managers: [],
      ManagersHired: {},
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
      Stats: { ManagersBought: 0, BrainrotsBought: 0, CyclesWorked: 0 },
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

  function sanitizeStation(raw, area) {
    var st = newStation(area);
    if (!isObj(raw)) return st;
    if (isObj(raw.Levels)) {
      F.tracksFor(area).forEach(function (def) {
        st.Levels[def.Id] = int(raw.Levels[def.Id], 1, 1, def.MaxLevel);
      });
    }
    st.Stock = posBig(raw.Stock);
    return st;
  }

  function validArea(a) {
    return a === "Shaft" || a === "Elevator" || a === "Warehouse";
  }
  function validRarity(id) {
    return C.Managers.Rarities.some(function (r) {
      return r.Id === id;
    });
  }
  function validAbility(area, ab) {
    var list = C.Managers.AbilitiesByArea[area];
    return !!list && list.indexOf(ab) !== -1;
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
    d.RunCash = posBig(raw.RunCash);
    d.TotalCash = posBig(raw.TotalCash);
    d.Gems = int(raw.Gems, 0, 0, 1e12);
    d.RebirthPoints = int(raw.RebirthPoints, 0, 0, 1e15);
    d.Rebirths = int(raw.Rebirths, 0, 0, 1e6);

    if (Array.isArray(raw.Shafts) && raw.Shafts.length > 0) {
      d.Shafts = [];
      for (var i = 0; i < raw.Shafts.length && i < C.ShaftCount; i++) {
        d.Shafts.push(sanitizeStation(raw.Shafts[i], "Shaft"));
      }
    }
    d.Elevator = sanitizeStation(raw.Elevator, "Elevator");
    d.Warehouse = sanitizeStation(raw.Warehouse, "Warehouse");

    // Manager
    var usedIds = {};
    var usedStations = {};
    var maxId = 0;
    if (Array.isArray(raw.Managers)) {
      raw.Managers.forEach(function (m) {
        if (d.Managers.length >= C.Managers.MaxOwned) return;
        if (!isObj(m) || typeof m.Id !== "string" || usedIds[m.Id]) return;
        if (!validArea(m.Area) || !validRarity(m.Rarity) || !validAbility(m.Area, m.Ability)) return;
        var assigned = null;
        if (typeof m.AssignedTo === "string" && !usedStations[m.AssignedTo]) {
          var p = F.parseKey(m.AssignedTo);
          if (p[0] === m.Area && F.getStation(d, m.AssignedTo)) assigned = m.AssignedTo;
        }
        if (assigned) usedStations[assigned] = true;
        usedIds[m.Id] = true;
        var brainrot = F.brainrotDef(m.Brainrot);
        var mgr = {
          Id: m.Id,
          Name: typeof m.Name === "string" ? m.Name.slice(0, 40) : "Manager",
          Area: m.Area,
          Rarity: brainrot ? brainrot.Rarity : m.Rarity,
          Ability: m.Ability,
          Brainrot: brainrot ? brainrot.Id : null,
          Mutation: F.mutationDef(m.Mutation) ? m.Mutation : null,
          AssignedTo: assigned,
          ActiveUntil: num(m.ActiveUntil, 0, 0),
          CooldownUntil: num(m.CooldownUntil, 0, 0),
          Look: int(m.Look, 0, 0),
        };
        if (typeof m.Stolen === "string" && m.Stolen) mgr.Stolen = m.Stolen.slice(0, 24);
        var idNum = parseInt(String(m.Id).replace(/^M/, ""), 10);
        if (!isNaN(idNum)) maxId = Math.max(maxId, idNum);
        d.Managers.push(mgr);
      });
    }
    d.NextManagerId = Math.max(int(raw.NextManagerId, 1, 1), maxId + 1);
    if (isObj(raw.ManagersHired)) {
      ["Shaft", "Elevator", "Warehouse"].forEach(function (a) {
        d.ManagersHired[a] = int(raw.ManagersHired[a], 0, 0, 1e6);
      });
    }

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
      d.Luck = { Mult: C.Brainrots.LuckLevels.indexOf(lm) !== -1 ? lm : 1, Until: num(raw.Luck.Until, 0, 0) };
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
      d.Stats.ManagersBought = int(raw.Stats.ManagersBought, 0, 0);
      d.Stats.BrainrotsBought = int(raw.Stats.BrainrotsBought, 0, 0);
      d.Stats.CyclesWorked = int(raw.Stats.CyclesWorked, 0, 0);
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
    d.RunCash = B.add(d.RunCash, amount);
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

  G.income = function () {
    return F.incomePerSecond(G.data, G.context(), false);
  };
  function incomeFor(seconds, minimum) {
    return B.max(B.mulNum(G.income(), seconds), B.new(minimum));
  }

  // ------------------------------------------------------------------
  // Mine (MineService)
  // ------------------------------------------------------------------
  G.ensureCycles = function () {
    var valid = {};
    F.allStationKeys(G.data).forEach(function (key) {
      valid[key] = true;
      if (!G.cycles[key]) G.cycles[key] = { Running: false, Start: 0, End: 0 };
    });
    Object.keys(G.cycles).forEach(function (key) {
      if (!valid[key]) {
        delete G.cycles[key];
        delete G.pending[key];
      }
    });
  };

  G.resetCycles = function () {
    Object.keys(G.cycles).forEach(function (key) {
      G.cycles[key].Running = false;
      delete G.pending[key];
    });
    G.ensureCycles();
  };

  function setCycle(key, running, start, finish) {
    var c = G.cycles[key];
    if (!c) {
      c = { Running: false, Start: 0, End: 0 };
      G.cycles[key] = c;
    }
    c.Running = running;
    c.Start = start;
    c.End = finish;
  }

  function totalShaftStock() {
    var sum = B.zero();
    G.data.Shafts.forEach(function (s) {
      sum = B.add(sum, s.Stock);
    });
    return sum;
  }
  G.totalShaftStock = totalShaftStock;

  G.tryStart = function (key) {
    var c = G.cycles[key];
    if (c && c.Running) return [false, null];
    var d = G.data;
    var ctx = G.context();
    var now = ctx.Now;
    var p = F.parseKey(key);
    var area = p[0], index = p[1];
    if (area === "Shaft") {
      var shaft = d.Shafts[index - 1];
      if (!shaft) return [false, "Ebene nicht freigeschaltet"];
      if (B.gte(shaft.Stock, F.shaftCapacity(d, index))) return [false, "Schachtlager voll! Aufzug starten."];
      G.pending[key] = F.shaftYield(d, index, ctx);
      setCycle(key, true, now, now + F.shaftDuration(d, index, ctx));
      return [true, null];
    } else if (area === "Elevator") {
      if (B.isZero(totalShaftStock())) return [false, "Nichts abzuholen - erst abbauen!"];
      G.pending[key] = F.elevatorLoad(d, ctx);
      setCycle(key, true, now, now + F.elevatorDuration(d, ctx));
      return [true, null];
    } else if (area === "Warehouse") {
      if (B.isZero(d.Elevator.Stock)) return [false, "Aufzugslager leer - Aufzug starten!"];
      G.pending[key] = F.warehouseLoad(d, ctx);
      setCycle(key, true, now, now + F.warehouseDuration(d, ctx));
      return [true, null];
    }
    return [false, "Unbekannte Station"];
  };

  function complete(key) {
    var d = G.data;
    var amount = G.pending[key] || B.zero();
    delete G.pending[key];
    var c = G.cycles[key];
    setCycle(key, false, c.Start, c.End);
    var p = F.parseKey(key);
    var area = p[0], index = p[1];
    if (area === "Shaft") {
      var shaft = d.Shafts[index - 1];
      if (shaft) {
        var cap = F.shaftCapacity(d, index);
        shaft.Stock = B.min(B.add(shaft.Stock, amount), cap);
        var pc = C.Progress;
        if (pc && !B.isZero(amount)) {
          // Glücksfund: Extra-Geld sofort aufs Konto
          if (rand() < pc.LuckyChance) {
            var bonus = F.saleValue(d, B.mulNum(amount, pc.LuckyMult), G.context());
            G.addCash(bonus);
            effect("Lucky", { Key: key, Amount: bonus });
          }
          // ganz selten ein Gem
          if (rand() < pc.GemDropChance) {
            G.addGems(1);
            effect("Gems", { Amount: 1, Key: key });
          }
        }
      }
    } else if (area === "Elevator") {
      var remaining = amount;
      var collected = B.zero();
      for (var i = 0; i < d.Shafts.length; i++) {
        if (B.isZero(remaining) || B.isNegative(remaining)) break;
        var s = d.Shafts[i];
        var take = B.min(s.Stock, remaining);
        if (!B.isZero(take)) {
          s.Stock = B.clampPositive(B.sub(s.Stock, take));
          remaining = B.sub(remaining, take);
          collected = B.add(collected, take);
        }
      }
      d.Elevator.Stock = B.add(d.Elevator.Stock, collected);
    } else if (area === "Warehouse") {
      var take2 = B.min(amount, d.Elevator.Stock);
      if (!B.isZero(take2)) {
        d.Elevator.Stock = B.clampPositive(B.sub(d.Elevator.Stock, take2));
        var cash = F.saleValue(d, take2, G.context());
        G.addCash(cash);
        effect("Sale", { Amount: cash });
      }
    }
  }

  /** Spieler-Aktion "Arbeiten" (Klick auf eine Station) */
  G.work = function (key) {
    if (!F.parseKey(key)[0] || !F.getStation(G.data, key)) return [false, "Unbekannte Station"];
    var c = G.cycles[key];
    if (c && c.Running) return [true, null];
    var r = G.tryStart(key);
    if (r[0]) {
      G.data.Stats.CyclesWorked += 1;
      effect("Work", { Key: key });
    }
    return r;
  };

  function tickMine(now) {
    Object.keys(G.cycles).forEach(function (key) {
      var c = G.cycles[key];
      if (c.Running && now >= c.End) complete(key);
    });
    var ms = G.data.Managers;
    for (var i = 0; i < ms.length; i++) {
      var key = ms[i].AssignedTo;
      if (key) {
        var c = G.cycles[key];
        if (c && !c.Running) G.tryStart(key);
      }
    }
  }

  // ------------------------------------------------------------------
  // Upgrades (UpgradeService)
  // ------------------------------------------------------------------
  G.upgrade = function (key, trackId, amount) {
    if (C.BuyAmounts.indexOf(amount) === -1) return [false, "Ungültige Menge"];
    var area = F.parseKey(key)[0];
    var station = F.getStation(G.data, key);
    if (!area || !station || !F.trackDef(area, trackId)) return [false, "Unbekanntes Upgrade"];
    var q = F.upgradeQuote(G.data, key, trackId, amount, G.now());
    if (!q) return [false, "Unbekanntes Upgrade"];
    if (q.Maxed) return [false, "Maximales Level erreicht!"];
    if (!q.Affordable || !G.spendCash(q.Cost)) return [false, "Nicht genug Geld"];
    station.Levels[trackId] = F.level(station, trackId) + q.Levels;
    effect("Purchase", { Key: key, Track: trackId, Levels: q.Levels, Cost: q.Cost });
    return [true, null];
  };

  G.unlockShaft = function () {
    var d = G.data;
    var nextIndex = d.Shafts.length + 1;
    var cost = F.nextShaftCost(d);
    if (!cost) return [false, "Alle Ebenen freigeschaltet!"];
    if (!G.spendCash(cost)) return [false, "Nicht genug Geld"];
    var def = F.shaftDef(nextIndex);
    d.Shafts.push(newStation("Shaft"));
    G.ensureCycles();
    G.autoFill();
    effect("Unlock", { Index: nextIndex, Name: def.Name });
    notify("⛏️ Neue Ebene: " + def.Name + "!", "success");
    G.save();
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Manager (ManagerService)
  // ------------------------------------------------------------------
  var AREA_LIST = ["Shaft", "Elevator", "Warehouse"];
  G.AREA_NAMES = { Shaft: "⛏️ Schacht", Elevator: "🛗 Aufzug", Warehouse: "🏪 Händler" };

  G.firstFreeStation = function (area) {
    var d = G.data;
    if (area === "Shaft") {
      for (var i = 1; i <= d.Shafts.length; i++) {
        var key = F.shaftKey(i);
        if (!F.managerFor(d, key)) return key;
      }
      return null;
    }
    return F.managerFor(d, area) ? null : area;
  };

  function managersChanged() {
    F.invalidateManagers(G.data);
  }
  G.managersChanged = managersChanged;

  /**
   * Manager einstellen. opts: { Rarity, Brainrot, Mutation, Free, Silent, Reserve }
   * Gibt [ok, meldung, manager] zurück.
   */
  G.hire = function (area, opts) {
    opts = opts || {};
    if (AREA_LIST.indexOf(area) === -1) return [false, "Ungültiger Bereich"];
    var d = G.data;
    if (d.Managers.length >= C.Managers.MaxOwned) {
      return [false, "Maximal " + C.Managers.MaxOwned + " Manager! Entlasse einen."];
    }
    if (!opts.Free) {
      if (!G.spendCash(F.managerHireCost(d, area))) return [false, "Nicht genug Geld"];
    }
    var brainrot = F.brainrotDef(opts.Brainrot);
    var rarity = brainrot ? F.rarityDef(brainrot.Rarity) : opts.Rarity ? F.rarityDef(opts.Rarity) : rollMarketRarity();
    var abilities = C.Managers.AbilitiesByArea[area];
    var names = C.Managers.Names;
    var manager = {
      Id: "M" + d.NextManagerId,
      Name: brainrot ? brainrot.Name : typeof opts.Name === "string" && opts.Name ? opts.Name : names[randInt(0, names.length - 1)],
      Area: area,
      Rarity: rarity.Id,
      Ability: abilities.indexOf(opts.Ability) >= 0 ? opts.Ability : abilities[randInt(0, abilities.length - 1)],
      Brainrot: brainrot ? brainrot.Id : null,
      Mutation: F.mutationDef(opts.Mutation) ? opts.Mutation : null,
      AssignedTo: opts.Reserve ? null : G.firstFreeStation(area),
      ActiveUntil: 0,
      CooldownUntil: 0,
      Look: typeof opts.Look === "number" && opts.Look > 0 ? Math.floor(opts.Look) : randInt(1, 999999999),
    };
    if (opts.Stolen) manager.Stolen = String(opts.Stolen).slice(0, 24);
    d.NextManagerId += 1;
    d.ManagersHired[area] = (d.ManagersHired[area] || 0) + 1;
    d.Managers.push(manager);
    managersChanged();
    if (!opts.Silent) emit("reveal", manager);
    return [true, null, manager];
  };

  /**
   * Bringt einen Manager in die Basis: freie Station oder - wenn alles
   * besetzt ist - Platz des schwächsten Managers (der geht in die Reserve).
   */
  function placeInBase(m) {
    if (m.AssignedTo) return true;
    var free = G.firstFreeStation(m.Area);
    var weakest = null;
    if (!free) {
      G.data.Managers.forEach(function (o) {
        if (o !== m && o.Area === m.Area && o.AssignedTo) {
          if (!weakest || managerPower(o) < managerPower(weakest)) weakest = o;
        }
      });
      if (!weakest || managerPower(weakest) >= managerPower(m)) return false;
      free = weakest.AssignedTo;
      weakest.AssignedTo = null;
    }
    m.AssignedTo = free;
    managersChanged();
    return true;
  }
  G.placeInBase = placeInBase;

  function managerPower(m) {
    var br = F.brainrotDef(m.Brainrot);
    return F.rarityIndex(m.Rarity) * 1000 + F.mutationMult(m.Mutation) + (br ? br.Income : 0);
  }

  G.assign = function (managerId, key) {
    var d = G.data;
    var m = F.findManager(d, managerId);
    if (!m) return [false, "Manager nicht gefunden"];
    var area = F.parseKey(key)[0];
    if (area !== m.Area || !F.getStation(d, key)) return [false, "Dieser Manager passt nicht zu dieser Station"];
    var current = F.managerFor(d, key);
    if (current && current !== m) current.AssignedTo = null;
    m.AssignedTo = key;
    managersChanged();
    return [true, null];
  };

  G.unassign = function (managerId) {
    var m = F.findManager(G.data, managerId);
    if (!m) return [false, "Manager nicht gefunden"];
    m.AssignedTo = null;
    managersChanged();
    return [true, null];
  };

  G.fire = function (managerId) {
    var list = G.data.Managers;
    for (var i = 0; i < list.length; i++) {
      if (list[i].Id === managerId) {
        list.splice(i, 1);
        managersChanged();
        return [true, null];
      }
    }
    return [false, "Manager nicht gefunden"];
  };

  function activate(m, now) {
    if (!m.AssignedTo || m.CooldownUntil > now) return false;
    var r = F.rarityDef(m.Rarity);
    m.ActiveUntil = now + r.AbilityDuration;
    m.CooldownUntil = m.ActiveUntil + r.AbilityCooldown;
    effect("Ability", { Key: m.AssignedTo, Ability: m.Ability });
    return true;
  }

  G.activateAbility = function (managerId) {
    var m = F.findManager(G.data, managerId);
    if (!m) return [false, "Manager nicht gefunden"];
    if (!m.AssignedTo) return [false, "Manager muss einer Station zugewiesen sein"];
    var now = G.now();
    if (m.CooldownUntil > now) return [false, "Fähigkeit lädt noch: " + F.formatDuration(m.CooldownUntil - now)];
    activate(m, now);
    return [true, null];
  };

  G.activateAll = function () {
    var now = G.now();
    var count = 0;
    G.data.Managers.forEach(function (m) {
      if (activate(m, now)) count++;
    });
    if (count === 0) return [false, "Keine Fähigkeit bereit"];
    return [true, count + " Fähigkeiten aktiviert!", count];
  };

  function byRarity(list) {
    list.sort(function (a, b) {
      var ra = F.rarityIndex(a.Rarity), rb = F.rarityIndex(b.Rarity);
      if (ra !== rb) return rb - ra;
      var ma = F.mutationMult(a.Mutation), mb = F.mutationMult(b.Mutation);
      if (ma !== mb) return mb - ma;
      return a.Id < b.Id ? -1 : a.Id > b.Id ? 1 : 0;
    });
  }

  function stationsFor(area) {
    if (area !== "Shaft") return [area];
    var keys = [];
    for (var i = G.data.Shafts.length; i >= 1; i--) keys.push(F.shaftKey(i));
    return keys;
  }

  /** Freie Stationen mit Managern aus der Reserve besetzen (beste zuerst) */
  G.autoFill = function () {
    var d = G.data;
    var filled = 0;
    AREA_LIST.forEach(function (area) {
      var reserve = d.Managers.filter(function (m) {
        return m.Area === area && !m.AssignedTo;
      });
      byRarity(reserve);
      var next = 0;
      stationsFor(area).forEach(function (key) {
        if (next >= reserve.length) return;
        if (!F.managerFor(d, key)) {
          reserve[next].AssignedTo = key;
          next++;
          filled++;
          managersChanged();
        }
      });
    });
    return filled;
  };

  /** Die seltensten Manager an die wichtigsten Stationen, Rest in die Reserve */
  G.assignBest = function () {
    var d = G.data;
    var count = 0;
    AREA_LIST.forEach(function (area) {
      var list = d.Managers.filter(function (m) {
        return m.Area === area;
      });
      list.forEach(function (m) {
        m.AssignedTo = null;
      });
      byRarity(list);
      stationsFor(area).forEach(function (key, i) {
        if (list[i]) {
          list[i].AssignedTo = key;
          count++;
        }
      });
    });
    managersChanged();
    if (count === 0) return [false, "Du hast noch keine Manager"];
    return [true, "⭐ " + count + " beste Manager eingesetzt!"];
  };

  // ------------------------------------------------------------------
  // Manager-Laufband (ManagerMarketService)
  // ------------------------------------------------------------------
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

  // Auf dem gemeinsamen Laufband zählt das beste Glück aller Spieler
  var onBelt = false;
  function beltLuck() {
    var l = G.luck();
    return onBelt && G.roomLuck ? Math.max(l, G.roomLuck()) : l;
  }

  function rollMarketRarity() {
    var luck = beltLuck();
    var lucky = G.data.Passes.LuckyManagers === true;
    var weights = {};
    var order = [];
    C.Managers.Rarities.forEach(function (r, i) {
      var w = r.Weight;
      if (lucky && i >= 1) w *= C.Managers.LuckyMultiplier;
      // Glück macht Episch und besser häufiger
      if (i >= 2) w *= luck;
      weights[r.Id] = w;
      order.push(r.Id);
    });
    return F.rarityDef(weightedPick(weights, order));
  }
  G.rollMarketRarity = rollMarketRarity;

  function pickBrainrot(tier) {
    var weights = {};
    var order = [];
    C.Brainrots.List.forEach(function (def) {
      if (def.Rarity === tier) {
        weights[def.Id] = def.Weight;
        order.push(def.Id);
      }
    });
    if (order.length === 0) return null;
    return F.brainrotDef(weightedPick(weights, order));
  }

  function rollMutation() {
    var luck = beltLuck();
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

  function rollBrainrot() {
    var luck = beltLuck();
    var roll = rand();
    var acc = 0;
    var tiers = ["OG", "Secret", "BrainrotGod"];
    for (var i = 0; i < tiers.length; i++) {
      acc += Math.min((C.Brainrots.TierChance[tiers[i]] || 0) * luck, 0.5);
      if (roll < acc) return pickBrainrot(tiers[i]);
    }
    return null;
  }
  G.rollBrainrot = rollBrainrot;

  /**
   * Neuer Manager auf dem Laufband. options: { Brainrot, Area, Mutation, Progress }
   * Mutation: undefined = würfeln, "None" = keine, sonst Id
   */
  G.spawnMarket = function (options) {
    options = options || {};
    var forced = !!options.Brainrot || !!options.Rarity;
    if (G.market.length >= C.ManagerMarket.MaxActive && !forced) return null;
    onBelt = true;
    var brainrot = options.Brainrot ? F.brainrotDef(options.Brainrot) : options.Rarity ? null : rollBrainrot();
    var rarity = brainrot ? F.rarityDef(brainrot.Rarity) : options.Rarity ? F.rarityDef(options.Rarity) : rollMarketRarity();
    var mutation;
    if (options.Mutation === "None") mutation = null;
    else if (options.Mutation) mutation = F.mutationDef(options.Mutation);
    else mutation = rollMutation();
    onBelt = false;
    var area = options.Area && AREA_LIST.indexOf(options.Area) !== -1 ? options.Area : weightedPick(C.ManagerMarket.AreaWeights, AREA_LIST);
    var now = G.now();
    var entry = {
      Uid: G.marketUid++,
      Area: area,
      Rarity: rarity.Id,
      Brainrot: brainrot ? brainrot.Id : null,
      Mutation: mutation ? mutation.Id : null,
      Look: options.Look || randInt(1, 999999999),
      Name: brainrot ? brainrot.Name : options.Name || C.Managers.Names[randInt(0, C.Managers.Names.length - 1)],
      SpawnedAt: now - (options.Progress || 0) * G.travelTime(),
    };
    if (options.Key) entry.Key = options.Key;
    G.market.push(entry);
    if (!options.Remote && G.onMarketSpawn) G.onMarketSpawn(entry);
    if (!options.Quiet) {
      var big3d = IM.World && IM.World.ok && IM.SpawnFx; // dort zeigt die Auftritts-Karte alles
      if (big3d) {
        if (brainrot) effect("Brainrot", { Brainrot: brainrot.Id });
      } else if (brainrot) {
        news("🧠 " + (mutation ? mutation.Icon + " " + mutation.Name + " " : "") + brainrot.Icon + " " + brainrot.Name + " (" + rarity.Name + ") läuft auf dem Laufband!", "gold");
        effect("Brainrot", { Brainrot: brainrot.Id });
      } else if (mutation && mutation.Mult >= 3) {
        news(mutation.Icon + " Ein " + mutation.Name + "-Manager läuft auf dem Laufband!", "gold");
      }
    }
    return entry;
  };

  /** Der Teppich wird mit mehr Spielern länger: gleiche Laufgeschwindigkeit, längerer Weg */
  G.beltScale = 1;
  G.travelTime = function () {
    return C.ManagerMarket.TravelTime * G.beltScale;
  };
  G.setBeltScale = function (scale) {
    var old = G.travelTime();
    G.beltScale = Math.max(1, scale || 1);
    // Er wächst nach beiden Seiten: alle Manager bleiben genau da, wo sie sind
    var shift = (G.travelTime() - old) / 2;
    G.market.forEach(function (e) {
      e.SpawnedAt -= shift;
    });
  };
  G.marketProgress = function (entry, now) {
    return (now - entry.SpawnedAt) / G.travelTime();
  };

  G.marketPrice = function (entry) {
    return F.marketPrice(G.data, entry.Area, entry.Rarity, entry.Mutation);
  };

  G.buyMarket = function (uid) {
    var entry = null;
    var idx = -1;
    for (var i = 0; i < G.market.length; i++) {
      if (G.market[i].Uid === uid) {
        entry = G.market[i];
        idx = i;
      }
    }
    if (!entry) return [false, "Zu spät - der Manager ist weg!"];
    var d = G.data;
    if (d.Managers.length >= C.Managers.MaxOwned) return [false, "Maximal " + C.Managers.MaxOwned + " Manager!"];
    var price = G.marketPrice(entry);
    if (!G.spendCash(price)) return [false, "Nicht genug Geld – kostet " + F.money(price)];
    G.market.splice(idx, 1);
    if (G.onMarketBuy) G.onMarketBuy(entry);
    var r = G.hire(entry.Area, { Rarity: entry.Rarity, Free: true, Brainrot: entry.Brainrot, Mutation: entry.Mutation, Look: entry.Look, Name: entry.Name });
    // Brainrots bringen nur in der Basis Einkommen -> sofort einsetzen
    if (entry.Brainrot && r[2]) placeInBase(r[2]);
    d.Stats.ManagersBought += 1;
    if (entry.Brainrot) d.Stats.BrainrotsBought += 1;
    G.save();
    return [true, null, r[2]];
  };

  function tickMarket(now) {
    for (var i = G.market.length - 1; i >= 0; i--) {
      if (G.marketProgress(G.market[i], now) >= 1) G.market.splice(i, 1);
    }
    if (now >= G.nextSpawnAt) {
      G.nextSpawnAt = now + C.ManagerMarket.SpawnInterval;
      if (!G.beltHost || G.beltHost()) G.spawnMarket(); // sonst schickt sie ein Mitspieler
    }
  }

  /** Laufband beim Start schon füllen, damit es nicht leer ist */
  G.fillMarket = function () {
    G.market = [];
    var n = Math.floor(G.travelTime() / C.ManagerMarket.SpawnInterval);
    for (var i = n - 1; i >= 1; i--) {
      G.spawnMarket({ Progress: (i * C.ManagerMarket.SpawnInterval) / G.travelTime(), Quiet: true });
    }
    G.nextSpawnAt = G.now() + C.ManagerMarket.SpawnInterval;
  };

  // ------------------------------------------------------------------
  // Rebirth (RebirthService)
  // ------------------------------------------------------------------
  G.rebirth = function (force) {
    var d = G.data;
    var points = force ? F.rebirthPointsFor(d.RunCash) : F.rebirthPointsAvailable(d);
    if (points <= 0 && !force) {
      return [false, "Der Rebirth kostet " + F.money(F.rebirthCost(d)) + " – spare noch etwas!"];
    }
    var gems = F.rebirthGems(points);
    d.RebirthPoints += points;
    d.Rebirths += 1;
    d.Cash = B.new(C.StartingCash);
    d.RunCash = B.zero();
    d.Shafts = [newStation("Shaft")];
    d.Elevator = newStation("Elevator");
    d.Warehouse = newStation("Warehouse");
    d.Managers.forEach(function (m) {
      if (m.AssignedTo && !F.getStation(d, m.AssignedTo)) m.AssignedTo = null;
    });
    managersChanged();
    G.addGems(gems);
    G.autoFill();
    G.resetCycles();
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
    var income = F.incomePerSecond(G.data, ctx, true);
    var amount = B.mulNum(income, seconds * C.Offline.Efficiency);
    return { Amount: amount, Seconds: seconds, Capped: elapsed > cap };
  };

  /** Prüft, ob es Offline-Einnahmen gibt (nach Laden oder Tab-Rückkehr) */
  G.checkOffline = function (elapsed, quietTip) {
    if (!(elapsed >= C.Offline.MinSeconds)) return false;
    var r = G.computeOffline(elapsed);
    if (B.isZero(r.Amount)) {
      if (elapsed > 300 && !quietTip) news("Tipp: Stelle Manager ein, dann verdienst du auch offline!", "info");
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
    tickMine(now);
    tickMarket(now);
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

  /** Startet das Spiel (lädt den Spielstand oder legt einen neuen an) */
  G.start = function () {
    var raw = G.loadRaw();
    G.isNewPlayer = raw === null;
    G.data = G.sanitize(raw);
    G.cycles = {};
    G.pending = {};
    G.event = null;
    G.offline = null;
    G.hiddenAt = 0;
    G.paused = false;
    lastTick = 0;
    G.nextEventAt = 0;
    managersChanged();
    G.ensureCycles();
    G.autoFill();
    G.fillMarket();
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
    if (!isObj(raw) || !raw.Shafts) return [false, "Ungültiger Spielstand-Code"];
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
    if (elapsed >= C.Offline.MinSeconds) {
      G.checkOffline(elapsed, true);
      G.fillMarket();
    }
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
  A.addLevels = function (n) {
    var d = G.data;
    var added = 0;
    while (added < n && d.Shafts.length < C.ShaftCount) {
      d.Shafts.push(newStation("Shaft"));
      added++;
    }
    if (added === 0) return [false, "Alle Ebenen sind schon frei"];
    G.ensureCycles();
    G.autoFill();
    return [true, "⛏️ +" + added + " Ebenen"];
  };
  A.unlockAll = function () {
    return A.addLevels(C.ShaftCount);
  };
  function maxStation(station, area) {
    F.tracksFor(area).forEach(function (def) {
      station.Levels[def.Id] = def.MaxLevel;
    });
  }
  A.maxUpgrades = function () {
    var d = G.data;
    d.Shafts.forEach(function (s) {
      maxStation(s, "Shaft");
    });
    maxStation(d.Elevator, "Elevator");
    maxStation(d.Warehouse, "Warehouse");
    return [true, "⬆️ Alle Upgrades auf Maximum"];
  };
  A.resetUpgrades = function () {
    var d = G.data;
    d.Shafts.forEach(function (s, i) {
      d.Shafts[i] = newStation("Shaft");
      d.Shafts[i].Stock = s.Stock;
    });
    var es = d.Elevator.Stock;
    d.Elevator = newStation("Elevator");
    d.Elevator.Stock = es;
    d.Warehouse = newStation("Warehouse");
    return [true, "Upgrades zurückgesetzt"];
  };
  /** Manager überall: jede freie Station bekommt einen Manager der Seltenheit */
  A.managersEverywhere = function (rarityId) {
    var count = 0;
    AREA_LIST.forEach(function (area) {
      while (G.firstFreeStation(area) && G.data.Managers.length < C.Managers.MaxOwned) {
        var r = G.hire(area, { Rarity: rarityId, Free: true, Silent: true });
        if (!r[0]) break;
        count++;
      }
    });
    if (count === 0) return [false, "Alle Stationen haben schon Manager"];
    return [true, "👔 " + count + " Manager eingesetzt"];
  };
  A.giveManager = function (area, rarityId, mutationId) {
    var r = G.hire(area, { Rarity: rarityId, Free: true, Mutation: mutationId });
    return r[0] ? [true, "👔 Manager gegeben"] : r;
  };
  A.fireManagers = function () {
    var n = G.data.Managers.length;
    G.data.Managers = [];
    managersChanged();
    return [true, "🔥 " + n + " Manager entlassen"];
  };
  A.cooldowns = function () {
    G.data.Managers.forEach(function (m) {
      m.CooldownUntil = 0;
      m.ActiveUntil = 0;
    });
    return [true, "⏱️ Alle Fähigkeiten bereit"];
  };
  A.rebirth = function () {
    return G.rebirth(true);
  };
  A.rebirthAdd = function (n) {
    n = Math.floor(n);
    if (!(n > 0)) return [false, "Ungültige Anzahl"];
    G.data.Rebirths = Math.min(G.data.Rebirths + n, 1e6);
    return [true, "⭐ +" + n + " Rebirths"];
  };
  A.zeroRebirth = function () {
    G.data.Rebirths = 0;
    G.data.RebirthPoints = 0;
    return [true, "Rebirths auf 0"];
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
      if (!had) return [false, "Offline verdienen nur Stationen MIT Manager!"];
    }
    return [true, null];
  };
  /** Glück: mult = 1 schaltet aus */
  A.luck = function (mult, seconds) {
    if (mult <= 1) {
      G.data.Luck = { Mult: 1, Until: 0 };
      return [true, "🍀 Glück aus"];
    }
    if (C.Brainrots.LuckLevels.indexOf(mult) === -1) return [false, "Ungültiges Glück"];
    G.data.Luck = { Mult: mult, Until: G.now() + seconds };
    notify("🍀 " + mult + "x GLÜCK für " + F.formatDuration(seconds) + "!", "gold");
    return [true, null];
  };
  A.brainrotSpawn = function (brainrotId, mutation, area) {
    if (!F.brainrotDef(brainrotId)) return [false, "Unbekannter Brainrot"];
    var e = G.spawnMarket({ Brainrot: brainrotId, Mutation: mutation, Area: area });
    return e ? [true, null] : [false, "Spawnen fehlgeschlagen"];
  };
  /** Brainrot direkt geben: target "base" (in die Basis) oder "reserve" */
  A.brainrotGive = function (brainrotId, mutation, area, target) {
    if (!F.brainrotDef(brainrotId)) return [false, "Unbekannter Brainrot"];
    if (AREA_LIST.indexOf(area) === -1) area = "Shaft";
    var r = G.hire(area, {
      Brainrot: brainrotId,
      Mutation: mutation === "None" ? null : mutation,
      Free: true,
      Reserve: target === "reserve",
    });
    if (!r[0]) return r;
    if (target !== "reserve") placeInBase(r[2]);
    return [true, null];
  };
  A.brainrotTake = function (managerId) {
    var m = F.findManager(G.data, managerId);
    if (!m || !m.Brainrot) return [false, "Brainrot nicht gefunden"];
    return G.fire(managerId);
  };
  A.brainrotTakeAll = function () {
    var before = G.data.Managers.length;
    G.data.Managers = G.data.Managers.filter(function (m) {
      return !m.Brainrot;
    });
    managersChanged();
    var n = before - G.data.Managers.length;
    return n > 0 ? [true, "🧠 " + n + " Brainrots gelöscht"] : [false, "Keine Brainrots vorhanden"];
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
  A.clearMarket = function () {
    G.market = [];
    return [true, "Laufband geleert"];
  };

  IM.Game = G;
})(typeof window !== "undefined" ? window : globalThis);
