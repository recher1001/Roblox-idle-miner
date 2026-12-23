/*
  progress.js - Spieler-Level, Aufgaben (Quests) und Schatztruhen
  ================================================================
  Hängt sich an die Spiel-Ereignisse (G.on) und an G.tick.
  Gespeichert wird alles in G.data (PlayerLevel, Xp, Quests, Counters ...).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var B = IM.BigNum;
  var C = IM.Config;
  var F = IM.Formulas;
  var G = IM.Game;
  var P = {};
  var PC = C.Progress;

  var COUNTERS = ["Block", "Ore", "Fossil", "Cave", "Upgrade", "Sell", "Manager", "Chest", "Egg", "Lucky", "Duel", "Boss", "Crystal", "Dress", "Dance", "Deko", "Ente", "Tausch", "Farben", "Fuse", "Rennen"];

  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function num(v, def, lo, hi) {
    if (typeof v !== "number" || v !== v || v === Infinity || v === -Infinity) return def;
    if (lo !== undefined && v < lo) return lo;
    if (hi !== undefined && v > hi) return hi;
    return v;
  }
  function int(v, def, lo, hi) {
    return Math.floor(num(v, def, lo, hi));
  }
  function randInt(lo, hi) {
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }

  // ------------------------------------------------------------------
  // Aufgaben-Typen
  // ------------------------------------------------------------------
  var TYPES = {
    Ore: { Icon: "⛏️", Counter: "Ore", Seconds: 60 },
    Block: { Icon: "🧱", Counter: "Block", Seconds: 60 },
    Sell: { Icon: "💰", Counter: "Sell", Seconds: 60 },
    Pick: { Icon: "⛏️", Seconds: 40 },
    Bag: { Icon: "🎒", Seconds: 40 },
    Unlock: { Icon: "🕳️", Seconds: 120 },
    Fossil: { Icon: "🦴", Counter: "Fossil", Seconds: 150 },
    Cave: { Icon: "👾", Counter: "Cave", Seconds: 120 },
    Manager: { Icon: "👷", Counter: "Manager", Seconds: 150 },
    Chest: { Icon: "🎁", Counter: "Chest", Seconds: 120 },
    Egg: { Icon: "🥚", Counter: "Egg", Seconds: 120 },
    Lucky: { Icon: "🍀", Counter: "Lucky", Seconds: 120 },
    Duel: { Icon: "⚔️", Counter: "Duel", Seconds: 150 },
    Boss: { Icon: "🐲", Counter: "Boss", Seconds: 240 },
    Crystal: { Icon: "🏝️", Counter: "Crystal", Seconds: 180 },
    Dress: { Icon: "👕", Counter: "Dress", Seconds: 90 },
    Dance: { Icon: "🪩", Counter: "Dance", Seconds: 180 },
    Deko: { Icon: "🏠", Counter: "Deko", Seconds: 90 },
    Ente: { Icon: "🦆", Counter: "Ente", Seconds: 120 },
    Fuse: { Icon: "✨", Counter: "Fuse", Seconds: 120 },
    Farben: { Icon: "🎨", Counter: "Farben", Seconds: 120 },
    Rennen: { Icon: "🏁", Counter: "Rennen", Seconds: 120 },
    Tausch: { Icon: "🔄", Counter: "Tausch", Seconds: 120 },
    Earn: { Icon: "💵", Seconds: 60 },
  };
  P.TYPES = TYPES;

  // Die ersten Aufgaben führen durchs Spiel
  var TUTORIAL = [
    { Type: "Ore", Target: 8 },
    { Type: "Sell", Target: 1 },
    { Type: "Pick", Target: 1 },
    { Type: "Block", Target: 25 },
    { Type: "Bag", Target: 1 },
    { Type: "Unlock", Target: 1 },
    { Type: "Chest", Target: 1 },
  ];

  // Danach zeigt die Entdecker-Tour die besonderen Orte (auch bei alten Spielständen).
  // Sh = Kristallsplitter; had = schon vor der Tour geschafft, dann gleich abholen
  var TOUR = [
    { Type: "Crystal", Target: 1, Sh: 8, had: function (e) { return e.S.crystal > 0; } },
    { Type: "Dress", Target: 1, Sh: 5, had: function (e) { return !!e.Look; } },
    { Type: "Dance", Target: 1, Sh: 8, had: function (e) { return e.S.party > 0; } },
    { Type: "Cave", Target: 1, Sh: 8, had: function () { return counter(G.data, "Cave") > 0; } },
    { Type: "Deko", Target: 1, Sh: 10, had: function () { return false; } },
    { Type: "Ente", Target: 1, Sh: 10, had: function () { return !!IM.Enten && IM.Enten.count() > 0; } },
    { Type: "Farben", Target: 1, Sh: 10, had: function () { return !!IM.Party && IM.Party.plays() > 0; } },
    { Type: "Rennen", Target: 1, Sh: 12, had: function () { return !!IM.Race && IM.Race.plays() > 0; } },
  ];
  P.TOUR = TOUR;
  function world3d() {
    return !!(IM.World && IM.World.ok && IM.Isles && IM.Dance && IM.Dig);
  }
  function tourOn(d) {
    return (d.TutorialStep || 0) >= TUTORIAL.length && (d.TourStep || 0) < TOUR.length && world3d();
  }
  function slots(d) {
    return (d.TutorialStep || 0) < TUTORIAL.length ? 1 : PC.QuestSlots + (tourOn(d) ? 1 : 0);
  }
  /** läuft gerade eine Aufgabe dieser Art? */
  P.wants = function (type) {
    return !!G.data && G.data.Quests.some(function (q) {
      return q.Type === type && !q.Done;
    });
  };
  P.tourQuest = function () {
    return (G.data && G.data.Quests.filter(function (q) {
      return q.Tour;
    })[0]) || null;
  };
  P.restartTour = function () {
    var d = G.data;
    if (!world3d() || P.inTutorial()) return [false, "Erst die Anleitung fertig machen"];
    d.TourStep = 0;
    d.Quests = d.Quests.filter(function (q) {
      return !q.Tour;
    });
    var q = makeQuest(d, TOUR[0]);
    q.Tour = true;
    q.Sh = TOUR[0].Sh;
    d.Quests.push(q);
    G.save();
    return [true, "🧭 Entdecker-Tour beginnt von vorn"];
  };

  function counter(d, name) {
    return d.Counters[name] || 0;
  }
  function addCounter(name, n) {
    var d = G.data;
    if (!d) return;
    d.Counters[name] = (d.Counters[name] || 0) + (n || 1);
  }
  P.addCounter = addCounter;

  /** Stand der Aufgaben, die einen Wert erreichen sollen */
  function reached(d, type) {
    return type === "Pick" ? d.Dig.Pick : type === "Bag" ? d.Dig.Bag : IM.Graben.layerOf(d.Dig.Run);
  }
  function limit(type) {
    return (type === "Pick" ? IM.Graben.PICKS : type === "Bag" ? IM.Graben.BAGS : IM.Graben.LAYERS).length - 1;
  }

  /** Text einer Aufgabe */
  P.questText = function (q) {
    var n = q.Target;
    switch (q.Type) {
      case "Ore":
        return "Grabe " + n + " Erze aus";
      case "Block":
        return "Hacke " + n + " Blöcke weg";
      case "Sell":
        return n === 1 ? "Verkaufe deine Erze" : "Verkaufe " + n + "-mal Erze";
      case "Pick":
        return "Kaufe die " + IM.Graben.PICKS[n].Name;
      case "Bag":
        return "Kaufe: " + IM.Graben.BAGS[n].Name;
      case "Unlock":
        return "Grab dich bis " + IM.Graben.stationRow(n) * IM.Graben.METER + " m: " + IM.Graben.LAYERS[n].Name;
      case "Fossil":
        return n === 1 ? "Finde ein Fossil" : "Finde " + n + " Fossilien";
      case "Cave":
        return n === 1 ? "Besiege ein Höhlen-Monster" : "Besiege " + n + " Höhlen-Monster";
      case "Manager":
        return n === 1 ? "Befreie einen Helfer unter der Erde" : "Befreie " + n + " Helfer unter der Erde";
      case "Chest":
        return n === 1 ? "Öffne 1 Schatztruhe" : "Öffne " + n + " Schatztruhen";
      case "Egg":
        return n === 1 ? "Öffne 1 Ei" : "Öffne " + n + " Eier";
      case "Lucky":
        return "Finde " + n + " Glücksfunde";
      case "Duel":
        return n === 1 ? "Gewinne 1 Duell in der Arena" : "Gewinne " + n + " Duelle in der Arena";
      case "Boss":
        return "Kämpfe gegen den Weltboss";
      case "Crystal":
        return n === 1 ? "Hacke 1 Himmelskristall auf" : "Hacke " + n + " Himmelskristalle auf";
      case "Dress":
        return "Zieh dir etwas Neues an";
      case "Deko":
        return "Schmücke deine Basis";
      case "Fuse":
        return n === 1 ? "Verschmelze drei gleiche Pets" : "Verschmelze " + n + "-mal drei gleiche Pets";
      case "Rennen":
        return n === 1 ? "Fahr ein Himmelsrennen bis ins Ziel" : "Fahr " + n + " Himmelsrennen bis ins Ziel";
      case "Farben":
        return n === 1 ? "Spiel einmal bei der Farben-Party mit" : "Spiel " + n + "-mal bei der Farben-Party mit";
      case "Tausch":
        return n === 1 ? "Tausche einmal bei Tausch-Tina" : "Tausche " + n + "-mal";
      case "Ente":
        return n === 1 ? "Finde 1 versteckte Goldente" : "Finde " + n + " versteckte Goldenten";
      case "Dance":
        return n === 1 ? "Spiele 1x das Tanzspiel" : "Spiele " + n + "x das Tanzspiel";
      case "Earn":
        return "Verdiene " + F.money(B.from(q.TargetBig));
    }
    return "Aufgabe";
  };

  /** Fortschritt 0..1 und Anzeige-Text */
  P.questProgress = function (q) {
    var d = G.data;
    if (q.Done) return { ratio: 1, text: "Fertig!" };
    var cur = 0;
    var t = TYPES[q.Type];
    if (t && t.Counter) {
      cur = counter(d, t.Counter) - q.Base;
    } else if (q.Type === "Earn") {
      var target = B.from(q.TargetBig);
      var got = B.clampPositive(B.sub(d.TotalCash, B.from(q.BaseBig)));
      var r = B.isZero(target) ? 1 : B.toNumber(B.div(got, target));
      r = Math.max(0, Math.min(1, r || 0));
      return { ratio: r, text: F.money(B.min(got, target)) + " / " + F.money(target) };
    } else if (q.Type === "Unlock") {
      // hier zählt jeder Meter, sonst steht der Balken ewig auf null
      var row = IM.Graben.stationRow(q.Target);
      var m = IM.Graben.METER;
      return { ratio: Math.min(1, d.Dig.Run / row), text: Math.min(row, d.Dig.Run) * m + " / " + row * m + " m" };
    } else cur = reached(d, q.Type) >= q.Target ? q.Target : 0;
    if (q.Type === "Pick" || q.Type === "Bag") {
      var g = IM.Graben[q.Type === "Bag" ? "BAGS" : "PICKS"][q.Target];
      if (cur) return { ratio: 1, text: "Fertig!" };
      var cost = B.new(g.Cost);
      return { ratio: Math.min(0.99, B.toNumber(B.div(d.Cash, cost)) || 0), text: F.money(B.min(d.Cash, cost)) + " / " + F.money(cost) };
    }
    cur = Math.max(0, Math.min(q.Target, cur));
    return { ratio: q.Target > 0 ? cur / q.Target : 1, text: cur + " / " + q.Target };
  };

  /** Belohnung (Geld wird beim Abholen mit dem aktuellen Einkommen berechnet) */
  P.questReward = function (q) {
    var d = G.data;
    var min = 15 * Math.max(1, Math.min(d.PlayerLevel, 20));
    var cash = B.max(B.mulNum(G.income(), q.Seconds), B.new(min));
    return { Cash: cash, Gems: q.Gems || 0, Xp: PC.Xp.QuestBase + PC.Xp.QuestPerLevel * Math.min(d.PlayerLevel, 50) };
  };

  function questValid(d, q) {
    if (!TYPES[q.Type]) return false;
    if (q.Done) return true;
    if (q.Type === "Pick" || q.Type === "Bag" || q.Type === "Unlock") return q.Target <= limit(q.Type) && q.Target <= reached(d, q.Type) + 1;
    return true;
  }

  function makeQuest(d, spec) {
    var type = spec.Type;
    var q = { Id: "Q" + ++d.QuestSerial, Type: type, Target: spec.Target || 1, Base: 0, Seconds: TYPES[type].Seconds, Gems: 0, Done: false };
    if (TYPES[type].Counter) q.Base = counter(d, TYPES[type].Counter);
    if (type === "Earn") {
      var target = B.max(B.mulNum(G.income(), 150), B.new(120));
      q.BaseBig = B.serialize(d.TotalCash);
      q.TargetBig = B.serialize(target);
      q.Target = 1;
    }
    // jede 4. Aufgabe bringt ein paar Gems
    if (d.QuestSerial % 4 === 0) q.Gems = 2;
    return q;
  }

  function candidates(d) {
    var lv = Math.max(1, d.PlayerLevel);
    var list = [];
    ["Pick", "Bag", "Unlock"].forEach(function (t) {
      var n = reached(d, t) + 1;
      if (n <= limit(t)) list.push({ Type: t, Target: n, W: t === "Unlock" ? 4 : 3 });
    });
    list.push({ Type: "Ore", Target: 20 + 5 * Math.min(lv, 16), W: 3 });
    list.push({ Type: "Block", Target: 40 + 10 * Math.min(lv, 16), W: 2 });
    list.push({ Type: "Sell", Target: 3, W: 1 });
    list.push({ Type: "Chest", Target: 1, W: 1 });
    list.push({ Type: "Earn", W: 3 });
    if (lv >= 4) list.push({ Type: "Fossil", Target: 1, W: 1 });
    if (lv >= 6) list.push({ Type: "Manager", Target: 1, W: 1 });
    if (lv >= 3) list.push({ Type: "Duel", Target: Math.min(3, 1 + Math.floor(lv / 12)), W: 2 });
    if (lv >= 5) list.push({ Type: "Boss", Target: 1, W: 1 });
    if (world3d() && (d.TourStep || 0) >= TOUR.length) {
      list.push({ Type: "Crystal", Target: 2, W: 1 });
      list.push({ Type: "Dance", Target: 1, W: 1 });
      list.push({ Type: "Cave", Target: 2, W: 2 });
      if (IM.Fusion && IM.Fusion.ready()) list.push({ Type: "Fuse", Target: 1, W: 3 });
      if (IM.Race) list.push({ Type: "Rennen", Target: 1, W: 2 });
      if (IM.Party) list.push({ Type: "Farben", Target: 2, W: 2 });
      if (IM.Tausch && IM.Tausch.can()) list.push({ Type: "Tausch", Target: 1, W: 1 });
    }
    if (lv >= 3) list.push({ Type: "Egg", Target: Math.min(3, 1 + Math.floor(lv / 8)), W: 1 });
    return list;
  }

  P.inTutorial = function () {
    return !!G.data && (G.data.TutorialStep || 0) < TUTORIAL.length;
  };
  P.tutorialLength = TUTORIAL.length;

  function newQuest(d) {
    var used = {};
    d.Quests.forEach(function (q) {
      used[q.Type] = true;
    });
    // Anleitung: immer nur eine Aufgabe, Schritt für Schritt.
    // Schritte, die schon erledigt sind, werden übersprungen.
    while ((d.TutorialStep || 0) < TUTORIAL.length) {
      var tq = makeQuest(d, TUTORIAL[d.TutorialStep || 0]);
      tq.Tut = true;
      tq.Base = 0; // was man schon getan hat, zählt mit
      if (questValid(d, tq) && !questComplete(d, tq)) return tq;
      d.TutorialStep = (d.TutorialStep || 0) + 1;
    }
    // Entdecker-Tour: genau eine Aufgabe davon ist immer dabei
    if (tourOn(d) && !d.Quests.some(function (q) { return q.Tour; })) {
      var st = TOUR[d.TourStep || 0];
      var oq = makeQuest(d, st);
      oq.Tour = true;
      oq.Sh = st.Sh;
      oq.Gems = 0;
      if (st.had(IM.Extra.data())) oq.Done = true;
      return oq;
    }
    var list = candidates(d).filter(function (c) {
      return !used[c.Type];
    });
    if (!list.length) list = candidates(d);
    var total = 0;
    list.forEach(function (c) {
      total += c.W;
    });
    var r = Math.random() * total;
    for (var i = 0; i < list.length; i++) {
      r -= list[i].W;
      if (r <= 0) return makeQuest(d, list[i]);
    }
    return makeQuest(d, list[list.length - 1]);
  }
  function questComplete(d, q) {
    return P.questProgress(q).ratio >= 1;
  }

  P.ensureQuests = function () {
    var d = G.data;
    if (!d) return;
    var changed = false;
    for (var i = d.Quests.length - 1; i >= 0; i--) {
      if (!questValid(d, d.Quests[i])) {
        d.Quests.splice(i, 1);
        changed = true;
      }
    }
    var guard = 0;
    while (d.Quests.length < slots(d) && guard++ < 10) {
      d.Quests.push(newQuest(d));
      changed = true;
    }
    d.Quests.forEach(function (q) {
      if (!q.Done && questComplete(d, q)) {
        q.Done = true;
        changed = true;
        G.emit("effect", "QuestDone", { Id: q.Id, Text: P.questText(q) });
      }
    });
    return changed;
  };

  P.claimQuest = function (id) {
    var d = G.data;
    var idx = -1;
    for (var i = 0; i < d.Quests.length; i++) if (d.Quests[i].Id === id) idx = i;
    if (idx < 0) return [false, "Aufgabe nicht gefunden"];
    var q = d.Quests[idx];
    if (!q.Done && !questComplete(d, q)) return [false, "Noch nicht geschafft: " + P.questText(q)];
    var rw = P.questReward(q);
    d.Quests.splice(idx, 1);
    d.QuestsDone += 1;
    var wasTutorial = !!q.Tut;
    if (q.Tut) d.TutorialStep = (d.TutorialStep || 0) + 1;
    if (q.Tour) d.TourStep = (d.TourStep || 0) + 1;
    if (q.Sh && IM.Extra) IM.Extra.shards(q.Sh);
    G.addCash(rw.Cash);
    if (rw.Gems) G.addGems(rw.Gems);
    G.emit("effect", "QuestClaim", { Text: P.questText(q), Amount: rw.Cash, Gems: rw.Gems, Xp: rw.Xp });
    if (rw.Gems) G.emit("effect", "Gems", { Amount: rw.Gems });
    P.addXp(rw.Xp);
    if (d.Quests.length < slots(d)) d.Quests.splice(idx, 0, newQuest(d));
    P.ensureQuests();
    if (wasTutorial && !P.inTutorial()) G.emit("effect", "TutorialDone", {});
    if (q.Tour) G.emit("effect", d.TourStep >= TOUR.length ? "TourDone" : "TourNext", { Shards: q.Sh });
    G.save();
    return [true, null];
  };

  /**
   * Wohin soll der Spieler für eine Aufgabe? (für Pfeil & Hinweise)
   * { kind: "dig"|"sell"|"chest"|"egg"|"place"|"button"|"hint", button, hint }
   */
  P.guideFor = function (q) {
    var d = G.data;
    if (!q || q.Done) return null;
    switch (q.Type) {
      case "Ore":
      case "Block":
      case "Unlock":
      case "Fossil":
        if (IM.Graben.full()) return { kind: "sell", hint: "Dein Rucksack ist voll! Tippe auf „Nach oben“ und verkaufe am goldenen Kreis." };
        return { kind: "dig", hint: q.Type === "Unlock" ? "Immer weiter nach unten graben!" : q.Type === "Fossil" ? "Fossilien sind helle Knochen im Fels. Grab dich um!" : IM.Graben3D && IM.Graben3D.here() ? "Halte ⛏️ gedrückt und sammle Erze!" : "Lauf zur Grube und halte die Hacke auf einen Block!" };
      case "Manager":
        return { kind: "dig", hint: "Blöcke mit einem gelben Helm: Darin steckt ein Helfer fest!" };
      case "Cave":
        return { kind: "dig", hint: "In jeder Schicht ist eine Höhle mit Monstern. Grab dich hin!" };
      case "Sell":
        if (!IM.Graben.load()) return { kind: "dig", hint: "Erst Erze ausgraben, dann verkaufen!" };
        return { kind: "sell", hint: IM.Graben3D && IM.Graben3D.under > 0.2 ? "Tippe auf „Nach oben“, dann wird alles verkauft!" : "Lauf in den goldenen Kreis, dann wird alles verkauft!" };
      case "Pick":
      case "Bag":
        var it = IM.Graben[q.Type === "Bag" ? "BAGS" : "PICKS"][q.Target];
        if (!B.lt(d.Cash, B.new(it.Cost))) return { kind: "button", button: "gear", hint: "Du hast genug Geld! Tippe auf ⛏️ Ausrüstung." };
        return IM.Graben.full() || B.gte(B.add(d.Cash, IM.Graben.loadValue()), B.new(it.Cost)) ? { kind: "sell", hint: "Verkaufe deine Erze, dann reicht das Geld!" } : { kind: "dig", hint: "Grab noch ein paar Erze aus, dann reicht das Geld!" };
      case "Chest":
        return G.chest ? { kind: "chest", hint: "Lauf zur Schatztruhe und öffne sie!" } : { kind: "wait", hint: "Bald erscheint eine Schatztruhe – halte Ausschau!" };
      case "Egg":
        return { kind: "egg", hint: "Lauf zum Eier-Stand und öffne ein Ei!" };
      case "Crystal":
        return IM.Isles && IM.Isles.up() ? { kind: "hint", hint: "Geh zu einem glitzernden Kristall und hacke ihn auf!" } : { kind: "place", place: "isles", hint: "Lauf durchs Portal hoch zu den Himmelsinseln!" };
      case "Dress":
        return IM.Isles && IM.Isles.up() ? { kind: "hint", hint: "Der Kleiderschrank steht hier oben neben dem Portal!" } : { kind: "place", place: "ward", hint: "Lauf zum Kleiderschrank!" };
      case "Deko":
        return { kind: "place", place: "basis", hint: "Lauf zum Tor deiner Basis und richte sie ein!" };
      case "Fuse":
        return { kind: "place", place: "fusion", hint: "Lauf zur Zaubermaschine neben dem Eierstand!" };
      case "Rennen":
        return { kind: "place", place: "rennen", hint: "Lauf zum Start mit dem goldenen Pokal!" };
      case "Farben":
        return { kind: "place", place: "farben", hint: "Lauf durch das Regenbogen-Tor am Marktplatz!" };
      case "Tausch":
        return { kind: "place", place: "tina", hint: "Lauf zum bunten Wagen von Tausch-Tina!" };
      case "Ente":
        return { kind: "place", place: "ward", hint: "Quak! Hinter dem Kleiderschrank hat sich eine Goldente versteckt!" };
      case "Dance":
        return { kind: "place", place: "dance", hint: "Lauf zur Tanzfläche und starte das Tanzspiel!" };
    }
    return null;
  };
  P.currentGuide = function () {
    var d = G.data;
    if (!d) return null;
    var q = null;
    for (var i = 0; i < d.Quests.length; i++) {
      if (!d.Quests[i].Done) {
        q = d.Quests[i];
        break;
      }
    }
    if (!q) return null;
    // Nach der Anleitung nur noch dezent: Pfeil nur für Truhen
    var g = P.guideFor(q);
    if (!P.inTutorial() && (!g || g.kind !== "chest")) return null;
    return g;
  };

  // ------------------------------------------------------------------
  // Spieler-Level
  // ------------------------------------------------------------------
  P.addXp = function (n) {
    var d = G.data;
    if (!d || !(n > 0)) return;
    d.Xp += Math.floor(n);
    var guard = 0;
    while (d.PlayerLevel < PC.MaxLevel && d.Xp >= F.xpNeeded(d.PlayerLevel) && guard++ < 50) {
      d.Xp -= F.xpNeeded(d.PlayerLevel);
      d.PlayerLevel += 1;
      var gems = d.PlayerLevel % PC.LevelGemsEvery === 0 ? PC.LevelGems : 0;
      if (gems) G.addGems(gems);
      G.emit("effect", "LevelUp", { Level: d.PlayerLevel, Gems: gems, Bonus: Math.round((F.levelBonus(d) - 1) * 100) });
    }
    if (d.PlayerLevel >= PC.MaxLevel) d.Xp = 0;
  };

  // ------------------------------------------------------------------
  // Schatztruhen
  // ------------------------------------------------------------------
  G.chest = null;
  var nextChestAt = 0;
  var chestUid = 1;

  function pickChestKind() {
    var kinds = PC.Chest.Kinds;
    var total = 0;
    kinds.forEach(function (k) {
      total += k.Weight;
    });
    var r = Math.random() * total;
    for (var i = 0; i < kinds.length; i++) {
      r -= kinds[i].Weight;
      if (r <= 0) return kinds[i];
    }
    return kinds[0];
  }
  P.chestKind = function (id) {
    for (var i = 0; i < PC.Chest.Kinds.length; i++) if (PC.Chest.Kinds[i].Id === id) return PC.Chest.Kinds[i];
    return null;
  };

  P.spawnChest = function (kindId, spot) {
    var now = G.now();
    var kind = (kindId && P.chestKind(kindId)) || pickChestKind();
    var lastSpot = G.chest ? G.chest.Spot : -1;
    var s = typeof spot === "number" ? spot : randInt(0, PC.Chest.Spots - 1);
    if (typeof spot !== "number" && s === lastSpot) s = (s + 1) % PC.Chest.Spots;
    G.chest = { Uid: chestUid++, Kind: kind.Id, Spot: s, Until: now + PC.Chest.Lifetime };
    nextChestAt = now + randInt(PC.Chest.MinInterval, PC.Chest.MaxInterval);
    G.emit("effect", "ChestSpawn", { Kind: kind.Id, Name: kind.Name, Spot: s });
    return G.chest;
  };

  P.chestReward = function (kind) {
    var cash = B.max(B.mulNum(G.income(), kind.Seconds), B.new(kind.Min * Math.max(1, Math.min(20, G.data.PlayerLevel))));
    return { Cash: cash, Gems: kind.Gems || 0, Xp: kind.Xp };
  };

  P.openChest = function () {
    var c = G.chest;
    if (!c) return [false, "Keine Truhe da"];
    var kind = P.chestKind(c.Kind);
    G.chest = null;
    if (!kind) return [false, "Keine Truhe da"];
    var d = G.data;
    var rw = P.chestReward(kind);
    G.addCash(rw.Cash);
    if (rw.Gems) G.addGems(rw.Gems);
    if (kind.Boost) G.addBoost(kind.Boost, kind.BoostSeconds);
    d.ChestsOpened += 1;
    addCounter("Chest");
    G.emit("effect", "ChestOpen", { Kind: kind.Id, Name: kind.Name, Amount: rw.Cash, Gems: rw.Gems, Boost: kind.Boost || null, BoostSeconds: kind.BoostSeconds || 0 });
    if (rw.Gems) G.emit("effect", "Gems", { Amount: rw.Gems });
    P.addXp(rw.Xp);
    P.ensureQuests();
    G.save();
    return [true, null];
  };

  // ------------------------------------------------------------------
  // Hooks ins Spiel
  // ------------------------------------------------------------------
  G.sanitizeExtra = function (raw, d) {
    d.PlayerLevel = int(raw.PlayerLevel, 1, 1, PC.MaxLevel);
    d.Xp = int(raw.Xp, 0, 0, 1e12);
    d.QuestsDone = int(raw.QuestsDone, 0, 0, 1e9);
    d.QuestSerial = int(raw.QuestSerial, 0, 0, 1e9);
    // Wer noch das alte Spiel hatte, lernt das Graben auch neu
    d.TutorialStep = isObj(raw.Dig) ? int(raw.TutorialStep, 0, 0, TUTORIAL.length) : 0;
    d.TourStep = int(raw.TourStep, 0, 0, TOUR.length);
    d.ChestsOpened = int(raw.ChestsOpened, 0, 0, 1e9);
    d.PlayerName = typeof raw.PlayerName === "string" ? P.cleanName(raw.PlayerName) : "";
    d.Counters = {};
    COUNTERS.forEach(function (k) {
      d.Counters[k] = int(isObj(raw.Counters) ? raw.Counters[k] : 0, 0, 0, 1e12);
    });
    d.Quests = [];
    if (Array.isArray(raw.Quests) && isObj(raw.Dig)) {
      raw.Quests.forEach(function (q) {
        if (d.Quests.length >= PC.QuestSlots + 1 || !isObj(q) || !TYPES[q.Type] || typeof q.Id !== "string") return;
        var c = {
          Id: q.Id.slice(0, 20),
          Type: q.Type,
          Target: int(q.Target, 1, 1, 1e9),
          Base: int(q.Base, 0, 0, 1e12),
          Seconds: int(q.Seconds, TYPES[q.Type].Seconds, 10, 3600),
          Gems: int(q.Gems, 0, 0, 10),
          Done: q.Done === true,
          Tut: q.Tut === true,
        };
        if (q.Tour === true) {
          c.Tour = true;
          c.Sh = int(q.Sh, 0, 0, 10);
        }
        if (q.Type === "Earn") {
          c.BaseBig = B.serialize(B.clampPositive(B.from(q.BaseBig)));
          c.TargetBig = B.serialize(B.clampPositive(B.from(q.TargetBig)));
        }
        d.Quests.push(c);
      });
    }
  };

  P.cleanName = function (s) {
    s = String(s || "")
      .replace(/[^A-Za-z0-9_ÄÖÜäöüß]/g, "")
      .slice(0, 16);
    return s.length >= 3 ? s : "";
  };

  G.tickExtra = function (now) {
    var d = G.data;
    if (!d) return;
    P.ensureQuests();
    if (nextChestAt === 0) nextChestAt = now + PC.Chest.FirstDelay;
    if (G.chest && now > G.chest.Until) {
      G.chest = null;
      G.emit("effect", "ChestGone", {});
    }
    if (!G.chest && now >= nextChestAt) P.spawnChest();
  };

  P.resetRuntime = function () {
    G.chest = null;
    nextChestAt = 0;
  };

  G.on(function (kind, a, b) {
    if (!G.data) return;
    var X = PC.Xp;
    var p = b || {};
    if (kind === "effect") {
      if (a === "Purchase") {
        addCounter("Upgrade");
        P.addXp(X.Buy);
      } else if (a === "Unlock") {
        P.addXp(X.UnlockBase + X.UnlockPer * (p.Index || 1));
      } else if (a === "Sale") {
        addCounter("Sell");
      } else if (a === "Lucky") {
        addCounter("Lucky");
      } else if (a === "Rebirth") {
        P.ensureQuests();
      }
    } else if (kind === "reveal") {
      addCounter("Manager");
      P.addXp(X.Manager);
    } else if (kind === "hatch") {
      var n = a && a.Pets ? a.Pets.length : 1;
      addCounter("Egg", n);
      P.addXp(X.Egg * n);
    }
  });

  IM.Progress = P;
})(typeof window !== "undefined" ? window : globalThis);
