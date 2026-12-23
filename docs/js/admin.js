/*
  admin.js - das Admin-Menü
  =========================
  Links die Bereiche, rechts die Befehle, oben "Für wen?" und eine Suche.
  Alle Auswahlen sind eigene Knöpfe und Kärtchen (keine Listen vom Browser: die
  klappen im Vollbild auf dem iPad von selbst wieder zu).
  Die Auswahl steht in Ad.vals; ui.js liest sie mit val("adLuck") usw.

  Für andere: Nachricht {t:"adm"} mit Prüfzahl aus dem Code. Der Empfänger lässt
  nur die Befehle aus REMOTE zu (Geschenke und harmloser Spaß), prüft jeden Wert
  gegen dieselben Listen wie das Menü und kann alles in den Einstellungen abschalten.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var C = IM.Config;
  var F = IM.Formulas;
  var B = IM.BigNum;
  var G = IM.Game;
  var U = IM.UI;
  var h = U.h;
  var esc = h.esc;
  var attr = h.attr;
  var Ad = {};
  IM.Admin = Ad;
  var KEY_OK = "IdleMiner_AdminGifts";

  Ad.vals = {
    adCash: "1M", adGems: "100", adXp: "1000", adTro: "1000", adRat: "1500", adStr: "5", adLv: "10", adReb: "5",
    adMgrArea: "Shaft", adMgrRarity: "Mythic", adMgrMut: "None",
    adPet: "DivineChicken", adLuck: "2", adLuckDur: "900",
    adBr: "StrawberryElephant", adBrMut: "", adBrArea: "Shaft", adFoe: "0", adOwn: "",
  };
  var V = Ad.vals;
  var who = "me"; // "me" | "all" | Spieler-ID
  var cat = "geld";
  var query = "";
  var picking = null; // offene Auswahl: { id, title }
  var pickQ = "";

  function world() {
    return IM.World && IM.World.ok ? IM.World : null;
  }
  function peers() {
    var p = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    return Object.keys(p).filter(function (id) {
      return p[id].name;
    }).map(function (id) {
      return p[id];
    });
  }
  function whoName() {
    if (who === "all") return "alle";
    var p = peers().filter(function (x) {
      return x.id === who;
    })[0];
    return p ? p.name : "?";
  }

  // ------------------------------------------------------------------
  // Auswahl-Listen: id -> [[wert, text, farbe]]
  // ------------------------------------------------------------------
  function muts(withRoll) {
    var l = withRoll ? [["", "🎲 Zufall"]] : [];
    l.push(["None", "Keine"]);
    return l.concat(C.Mutations.map(function (m) {
      return [m.Id, m.Icon + " " + m.Name + " x" + m.Mult, m.Color];
    }));
  }
  var AREAS = [["Shaft", "⛏️ Ebene"], ["Elevator", "🛗 Aufzug"], ["Warehouse", "🏪 Händler"]];
  var OPT = {
    adMgrArea: function () { return AREAS; },
    adBrArea: function () { return AREAS; },
    adMgrRarity: function () {
      return C.Managers.Rarities.map(function (r) {
        return [r.Id, r.Name, r.Color];
      });
    },
    adMgrMut: function () { return muts(false); },
    adBrMut: function () { return muts(true); },
    adPet: function () {
      return C.Pets.List.map(function (p) {
        var r = F.petRarity(p.Rarity);
        return [p.Id, p.Icon + " " + p.Name, r ? r.Color : "", F.formatPetMultiplier(p.Multiplier)];
      });
    },
    adBr: function () {
      return C.Brainrots.List.map(function (b) {
        var r = F.rarityDef(b.Rarity);
        return [b.Id, b.Icon + " " + b.Name, r.Color, r.Name + " · +" + Math.round(b.Income * 100) + "%"];
      });
    },
    adLuck: function () {
      return C.Brainrots.LuckLevels.map(function (l) {
        return [String(l), l + "x"];
      });
    },
    adLuckDur: function () {
      return C.Brainrots.LuckDurations.map(function (s) {
        return [String(s), s / 60 + " Min"];
      });
    },
    adFoe: function () {
      return IM.Combat.LADDER.map(function (b, i) {
        return [String(i), i + 1 + ". " + b.Name];
      });
    },
    adOwn: function () {
      return G.data.Managers.slice().sort(function (a, b) {
        return F.rarityIndex(b.Rarity) - F.rarityIndex(a.Rarity);
      }).map(function (m) {
        var b = F.brainrotDef(m.Brainrot);
        var mu = F.mutationDef(m.Mutation);
        var r = F.rarityDef(m.Rarity);
        return [m.Id, (mu ? mu.Icon : "") + (b ? b.Icon + " " : "👔 ") + m.Name, r.Color, r.Name + " · " + h.areaName(m.Area) + (m.AssignedTo ? "" : " · Reserve")];
      });
    },
  };
  function has(id, v) {
    return OPT[id]().some(function (o) {
      return o[0] === v;
    });
  }

  // ------------------------------------------------------------------
  // Was auch für andere geht. vals = welche Auswahl mitgeschickt wird.
  // ------------------------------------------------------------------
  var TUNE = {
    speed: [0.4, 6], jump: [0.4, 5], grav: [0.15, 2], size: [0.35, 3],
  };
  var REMOTE = {
    cash: { v: ["adCash"] }, gems: { v: ["adGems"] }, xp: { v: ["adXp"] }, trophies: { v: ["adTro"] },
    levels1: {}, levels10: {}, unlockall: {}, maxupgrades: {}, cooldowns: {}, rebirth1: {}, rebirth10: {},
    boostcash: {}, boostspeed: {}, allpets: {}, petslots: {}, items: {}, rdpicks: {}, daily: {}, quests: {},
    managergive: { v: ["adMgrArea", "adMgrRarity", "adMgrMut"] }, managers: { v: ["adMgrRarity"] },
    eggfree: { a: function (x) { return !!IM.Formulas.eggDef(x); } }, petgive: { v: ["adPet"] }, luck: { v: ["adLuck", "adLuckDur"] },
    brspawn: { v: ["adBr", "adBrMut", "adBrArea"] }, brbase: { v: ["adBr", "adBrMut", "adBrArea"] },
    mkspawn: { a: function (x) { return has("adMgrRarity", x); } },
    plevel: { a: function (x) { return x === "1" || x === "10"; } },
    event: { a: function (x) { return C.Events.List.some(function (e) { return e.Id === x; }); } },
    chest: { a: function (x) { return !!IM.Progress.chestKind(x); } },
    rdshield: { a: function (x) { return x === "3600"; } },
    extra: { a: function (x) { return x === "spin" || x === "pass"; } },
    fun: { a: function (x) { return ["shards", "clothes", "fireworks", "fever", "chicken", "vein"].indexOf(x) >= 0; } },
    goplace: { a: function (x) { return !!IM.Play && IM.Play.places().some(function (p) { return p.id === x; }); } },
    tune: { a: function (x) { var t = String(x).split(":"); return x === "reset" || (!!TUNE[t[0]] && parseFloat(t[1]) >= TUNE[t[0]][0] && parseFloat(t[1]) <= TUNE[t[0]][1]); } },
    launch: {}, freeze: {}, bring: { pos: true },
  };
  function remoteOk(cmd, arg) {
    var r = REMOTE[cmd];
    if (!r) return false;
    return !r.a || r.a(String(arg));
  }

  // ------------------------------------------------------------------
  // Bausteine. nb zählt sichtbare Knöpfe: leere Abschnitte verschwinden
  // ------------------------------------------------------------------
  var nb = 0;
  function b(color, label, cmd, arg, on) {
    if (who !== "me" && !remoteOk(cmd, arg)) return "";
    nb++;
    return '<button class="btn btn-' + color + ' btn-small ad-b' + (on ? " on" : "") + '"' + attr("ad", cmd, arg) + ">" + label + (on ? " ✓" : "") + "</button>";
  }
  function many(color, cmd, list) {
    return list.map(function (t) {
      return b(color, t[1], cmd, t[0], t[2]);
    }).join("");
  }
  function row(html) {
    return html ? '<div class="ad-row">' + html + "</div>" : "";
  }
  function lbl(t) {
    return '<div class="ad-lbl">' + t + "</div>";
  }
  function chips(id) {
    return '<div class="ad-chips">' + OPT[id]().map(function (o) {
      return '<button class="ad-chip' + (V[id] === o[0] ? " on" : "") + '"' + (o[2] ? ' style="--rc:' + o[2] + '"' : "") + attr("adSet", id, o[0]) + ">" + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }
  function pick(id, title) {
    var cur = OPT[id]().filter(function (o) {
      return o[0] === V[id];
    })[0];
    return '<button class="ad-pick"' + (cur && cur[2] ? ' style="--rc:' + cur[2] + '"' : "") + attr("adPick", id, title) + "><span><small>" + title + "</small><b>" + (cur ? esc(cur[1]) : "Auswählen …") + "</b>" + (cur && cur[3] ? "<i>" + esc(cur[3]) + "</i>" : "") + "</span><em>Ändern</em></button>";
  }
  function num(id, quick) {
    return '<div class="ad-num"><input id="' + id + '" data-adv="1" value="' + esc(V[id]) + '" autocomplete="off" enterkeyhint="done" />' + quick.map(function (q) {
      return '<button class="ad-chip' + (V[id] === q ? " on" : "") + '"' + attr("adSet", id, q) + ">" + q + "</button>";
    }).join("") + "</div>";
  }

  // ------------------------------------------------------------------
  // Bereiche. Jeder liefert Abschnitte: [Titel, HTML]
  // ------------------------------------------------------------------
  var CATS = [
    { id: "geld", icon: "💰", name: "Geld & Gems", f: function () {
      return [
        ["💰 Geld", function () { return num("adCash", ["1M", "1B", "1T", "1e30", "1e60"]) + row(b("green", "Geben", "cash") + b("blue", "Genau so viel", "setcash") + b("gold", "x10", "multcash") + b("orange", "Halbieren", "halfcash") + b("red", "Auf 0", "zerocash")); }],
        ["💎 Gems", function () { return num("adGems", ["10", "100", "1000", "10000"]) + row(b("green", "Geben", "gems") + b("blue", "Genau so viele", "setgems") + b("red", "Auf 0", "zerogems")); }],
        ["⚡ Verstärker (15 Minuten)", function () { return row(b("green", "💰 2x Geld", "boostcash") + b("blue", "⚡ 2x Tempo", "boostspeed")); }],
        ["⏰ Offline-Geld testen", function () { return row(many("blue", "offline", [["3600", "1 Stunde"], ["28800", "8 Stunden"]])); }],
      ];
    } },
    { id: "glueck", icon: "🍀", name: "Glück & Laufband", f: function () {
      var l = G.luck();
      return [
        ["🍀 Glück" + (who === "me" ? (l > 1 ? ": gerade " + l + "x" : ": gerade aus") : ""), function () { return chips("adLuck") + chips("adLuckDur") + row(b("green", "🍀 " + V.adLuck + "x Glück für " + V.adLuckDur / 60 + " Min an", "luck") + b("red", "Glück aus", "luckoff")); }],
        ["🎪 Manager aufs Laufband schicken", function () { return row(C.Managers.Rarities.map(function (r) { return b("purple", r.Name, "mkspawn", r.Id); }).join("")) + row(b("orange", "Laufband leeren", "clearmarket")); }],
        ["🧠 Brainrot", function () { return pick("adBr", "Welcher Brainrot?") + lbl("Mutation") + chips("adBrMut") + lbl("Arbeitet als") + chips("adBrArea") + row(b("purple", "🎪 Aufs Laufband", "brspawn") + b("green", "🏠 In die Basis", "brbase") + b("blue", "📦 In die Reserve", "brreserve") + b("red", "Alle Brainrots löschen", "brtakeall")); }],
        ["👥 Laufband so lang wie bei … Spielern", function () { return row(many("cyan", "belttest", [["1", "1"], ["2", "2"], ["4", "4"], ["6", "6"], ["8", "8"], ["0", "Wie echt"]])); }],
      ];
    } },
    { id: "manager", icon: "👔", name: "Manager", f: function () {
      var own = F.findManager(G.data, V.adOwn);
      return [
        ["👔 Neuer Manager", function () { return lbl("Seltenheit") + chips("adMgrRarity") + lbl("Mutation") + chips("adMgrMut") + lbl("Arbeitet als") + chips("adMgrArea") + row(b("green", "Manager geben", "managergive") + b("gold", "Auf alle freien Plätze", "managers")); }],
        ["✏️ Einen Manager ändern", function () {
          var s = b("blue", "", "mgredit", "x");
          if (!s) return "";
          var html = pick("adOwn", "Welcher Manager?");
          if (!own) return html;
          html += lbl("Seltenheit") + row(C.Managers.Rarities.map(function (r) { return b("purple", r.Name, "mgredit", "rar:" + r.Id, own.Rarity === r.Id); }).join(""));
          html += lbl("Mutation") + row(muts(false).map(function (m) { return b("cyan", m[1], "mgredit", "mut:" + m[0], (own.Mutation || "None") === m[0]); }).join(""));
          return html + row(b("green", "👯 Verdoppeln", "mgredit", "copy") + b("gold", "🏠 Einsetzen", "mgredit", "base") + b("blue", "📦 In die Reserve", "mgredit", "rest") + b("red", "🗑️ Löschen", "mgredit", "del"));
        }],
        ["👥 Alle Manager", function () { return row(b("blue", "⏱️ Fähigkeiten sofort bereit", "cooldowns") + b("purple", "⭐ Beste einsetzen", "best") + b("red", "Alle entlassen", "firemanagers")); }],
      ];
    } },
    { id: "mine", icon: "⛏️", name: "Mine & Rebirth", f: function () {
      return [
        ["⛏️ Ebenen", function () { return row(b("green", "+1 Ebene", "levels1") + b("green", "+10 Ebenen", "levels10") + b("gold", "Alle Ebenen", "unlockall")); }],
        ["⬆️ Upgrades", function () { return row(b("gold", "Alle auf Maximum", "maxupgrades") + b("red", "Zurücksetzen", "resetupgrades")); }],
        ["⭐ Rebirth" + (who === "me" ? ": gerade " + G.data.Rebirths : ""), function () { return row(b("purple", "Rebirth jetzt (gratis)", "rebirth") + b("green", "+1", "rebirth1") + b("green", "+10", "rebirth10") + b("red", "Auf 0", "zerorebirth")) + (who === "me" ? num("adReb", ["1", "5", "25", "100"]) + row(b("blue", "Genau so viele", "setrebirth")) : ""); }],
      ];
    } },
    { id: "pets", icon: "🐾", name: "Pets", f: function () {
      return [
        ["🐾 Pet geben", function () { return pick("adPet", "Welches Pet?") + row(b("green", "Pet geben", "petgive") + b("gold", "Von jedem eins", "allpets")); }],
        ["🥚 Ei gratis öffnen", function () { return row(many("purple", "eggfree", C.Eggs.map(function (e) { return [e.Id, e.Name]; }))); }],
        ["✨ Verschmelzen", function () { return row(b("gold", "9 Pets zum Verschmelzen", "extra", "fusepets") + b("purple", "🌈 Regenbogen-Pet", "extra", "fuserainbow")); }],
        ["📦 Platz", function () { return row(b("orange", "Alle Slots frei", "petslots") + b("red", "Alle Pets löschen", "pettake")); }],
      ];
    } },
    { id: "level", icon: "📈", name: "Level & Aufgaben", f: function () {
      return [
        ["📈 Spieler-Level" + (who === "me" ? ": gerade " + G.data.PlayerLevel : ""), function () { return row(b("green", "+1 Level", "plevel", "1") + b("green", "+10 Level", "plevel", "10")) + (who === "me" ? num("adLv", ["1", "10", "50", "100"]) + row(b("blue", "Genau dieses Level", "setlevel")) : ""); }],
        ["✨ XP", function () { return num("adXp", ["100", "1000", "10000"]) + row(b("green", "XP geben", "xp")); }],
        ["📋 Aufgaben", function () { return row(b("gold", "✅ Alle Aufgaben fertig", "quests") + b("blue", "📖 Anleitung überspringen", "tutskip") + b("blue", "📖 Anleitung von vorn", "tutagain") + many("cyan", "fun", [["tour", "🧭 Tour von vorn"], ["tournext", "🧭 Schritt fertig"], ["learn", "👆 Üben wieder an"]])); }],
        ["🎁 Tägliche Belohnung", function () { return row(b("green", "Heute wieder frei", "daily")); }],
      ];
    } },
    { id: "kampf", icon: "⚔️", name: "Kampf", f: function () {
      var Cb = IM.Combat;
      if (!Cb || !Cb.data()) return [];
      var cd = Cb.data();
      var ck = (IM.Fight && IM.Fight.cheat) || {};
      return [
        ["🏆 Pokale" + (who === "me" ? ": gerade " + cd.Trophies : ""), function () { return num("adTro", ["100", "1000", "10000"]) + row(b("gold", "Pokale geben", "trophies") + b("red", "Auf 0", "zerotrophies")); }],
        ["✨ Kräfte und Stärke", function () { return row(b("green", "Alle Kräfte", "allpowers") + b("gold", "Meisterschaft max", "mastery") + b("green", "Kampf-Level max", "clevel") + b("green", "Liga ganz frei", "ladderall") + b("red", "Kräfte zurücksetzen", "nopowers") + b("red", "Liga zurücksetzen", "ladderreset")); }],
        ["🛡️ Nur gegen Bots", function () { return row(b("purple", "🛡️ Unbesiegbar", "ftcheat", "god", ck.god) + b("purple", "⏱️ Ohne Wartezeit", "ftcheat", "noCd", ck.noCd) + b("purple", "💥 Ein Schlag K.O.", "ftcheat", "hit", ck.hit)); }],
        ["🥊 Kampf starten", function () { return world() && who === "me" ? pick("adFoe", "Gegen wen?") + row(b("red", "⚔️ Los!", "fightstart") + b("purple", "💰 Einsatz-Duell testen", "staketest")) : ""; }],
        ["👊 Kämpfen beim Herumlaufen", function () {
          if (!world() || who !== "me" || !IM.Brawl) return "";
          var Br = IM.Brawl;
          return row(b("purple", "🛡️ Unverwundbar", "brawl", "god", Br.god) + many("purple", "brawl", [["boost:1", "Schaden x1"], ["boost:5", "x5"], ["boost:100", "x100"]]) + b("green", "❤️ Heilen", "brawl", "heal") + b("red", "💥 Alle Gegner K.O.", "brawl", "ko") + b("orange", "😠 Raufbolde rufen", "brawl", "gang")) +
            row(Br.BLADES.map(function (x, i) { return b("blue", x.Icon + " " + x.Name, "brawl", "blade:" + i, Br.data().Blade === i); }).join("")) +
            row(many("green", "brawl", [["hearts:0", "❤️ 0 Extra-Herzen"], ["hearts:5", "5"], ["hearts:20", "20"]]));
        }],
        ["🎯 Rang" + (who === "me" ? ": " + Cb.tier(cd.Rating).Name + " (" + cd.Rating + ")" : ""), function () { return num("adRat", ["800", "1500", "2500", "4000"]) + row(b("purple", "Rating setzen", "rating")); }],
        ["🔥 Siegesserie (Kopfgeld)", function () { return num("adStr", ["0", "5", "20"]) + row(b("purple", "Serie setzen", "pvpstreak")); }],
      ];
    } },
    { id: "beute", icon: "🥷", name: "Überfall & Items", f: function () {
      if (!IM.Raid || !world()) return [];
      return [
        ["🥷 Überfälle", function () { return row(b("gold", "🗝️ Dietriche voll", "rdpicks") + b("blue", "Neue Beute bei Rivalen", "rdnew") + b("orange", "🚨 Test-Überfall", "rdtest")); }],
        ["🛡️ Schutzschild", function () { return row(b("green", "1 Stunde", "rdshield", "3600") + b("red", "Aus", "rdshield", "0")); }],
        ["🎒 Items", function () { return row(b("gold", "Je 5 Items", "items") + b("red", "Items löschen", "itemsclear")); }],
      ];
    } },
    { id: "welt", icon: "🌦️", name: "Welt & Ereignisse", f: function () {
      var S = IM.Sky || {};
      return [
        ["🎁 Truhe rufen", function () { return row(C.Progress.Chest.Kinds.map(function (k) { return b("orange", k.Name, "chest", k.Id); }).join("")); }],
        ["🔥 Event starten", function () { return row(C.Events.List.map(function (e) { return b("orange", e.Name, "event", e.Id); }).join("")); }],
        ["🐲 Weltboss (nur für dich)", function () { return world() ? row(IM.Boss.KINDS.map(function (k, i) { return b("red", k.Icon + " " + k.Name, "bossnow", String(i)); }).join("") + b("blue", "🔁 Nochmal erlauben", "bossagain")) : ""; }],
        ["☄️ Meteorit (nur für dich)", function () { return world() ? row(IM.Meteor.KINDS.map(function (k, i) { return b("orange", k.Icon + " " + k.Name, "meteor", String(i)); }).join("")) : ""; }],
        ["🕐 Tageszeit (nur bei dir)", function () { return world() ? row(many("blue", "skytime", [["0.02", "🌅 Morgen"], ["0.25", "☀️ Mittag"], ["0.595", "🌇 Abend"], ["0.8", "🌙 Nacht"], ["echt", "🔁 Wie bei allen"]])) : ""; }],
        ["🌦️ Wetter (nur bei dir)", function () { return world() ? row(S.KINDS.map(function (k) { return b("cyan", k.Icon + " " + k.Name, "skyweather", k.Id); }).join("") + b("cyan", "🔁 Wie bei allen", "skyweather", "echt")) : ""; }],
        ["🔊 Klang anhören (nur bei dir)", function () { return world() ? row(many("blue", "klang", [["wald", "🌲 Wald"], ["kueste", "🌊 Küste"], ["frost", "❄️ Frost"], ["vulkan", "🌋 Vulkan"], ["tal", "🏜️ Tal"], ["mine", "⛏️ Mine"], ["brawl", "🥊 Kampf-Musik"], ["boss", "🐲 Boss-Musik"], ["echt", "🔁 Wieder echt"]])) : ""; }],
        ["✨ Überraschungen", function () { return world() ? row(many("cyan", "fun", [["fever", "🔥 Fieber"], ["chicken", "🐔 Goldhuhn"], ["ghost", "👻 Geisterstunde"], ["nugget", "✨ Nuggets neu"], ["vein", "🌟 Goldader"], ["crystals", "💠 Kristalle neu"], ["fireworks", "🎆 Feuerwerk"], ["map", "🗺️ Schatzsuche"], ["weekend", "🎉 Wochenende an/aus"]])) : ""; }],
        ["🎣 Nächster Fisch", function () { return world() ? row(many("blue", "fun", [["hai", "🦈 Hai"], ["mond", "🐳 Mondwal"]])) : ""; }],
      ];
    } },
    { id: "orte", icon: "🗺️", name: "Orte", f: function () {
      if (!world() || !IM.Play || !IM.Play.ready()) return [];
      return [
        [who === "me" ? "🗺️ Hinspringen" : "🗺️ Dorthin schicken", function () { return row(IM.Play.places().map(function (p) { return b("green", p.icon + " " + p.name, "goplace", p.id); }).join("") + b("cyan", "🏝️ Himmelsinseln", "fun", "isles") + b("cyan", "🪩 Tanzspiel", "fun", "dance")); }],
        ["🏘️ Basen-Straße", function () { return who === "me" && IM.Street && world() ? row(IM.Street.admin.rows().map(function (q) { return b(q[2], esc(q[1]), "street", q[0], q[3]); }).join("")) : ""; }],
        ["🗺️ Abenteuer-Gebiete", function () {
          if (who !== "me" || !IM.Zones) return "";
          return row(IM.Zones.list().map(function (z) { return b("gold", z.icon + " " + z.name, "zone", z.id); }).join("") + b("cyan", "🏠 Zurück zur Mine", "zone", "home") + b("purple", "🔓 Alle Gebiete frei", "zone", "free", IM.Zones.free));
        }],
        ["📖 Geschichte", function () {
          if (who !== "me" || !IM.Story) return "";
          return row(b("green", "✅ Mission geschafft", "story", "next") + many("gold", "story", [["c0", "Kapitel 1"], ["c1", "Kapitel 2"], ["c2", "Kapitel 3"], ["c3", "Kapitel 4"], ["c4", "Kapitel 5"], ["c5", "Freie Aufträge"]]) + b("blue", "🎈 An/Aus", "story", "off", !!(G.data.Story && G.data.Story.Off)));
        }],
        ["🏔️ Frostgipfel", function () { return who === "me" && IM.Frost ? row(IM.Frost.admin.list.map(function (x) { return b("cyan", x[1], "frost", x[0]); }).join("")) : ""; }],
        ["👥 Zu Spielern", function () { return who === "me" ? row(peers().map(function (p) { return b("purple", "➡️ " + esc(p.name), "goto", p.id); }).join("")) : row(b("purple", "🧲 Zu mir holen", "bring")); }],
      ].concat((IM.Zones ? IM.Zones.list() : []).filter(function (z) { return z.admin; }).map(function (z) {
        // eigene Befehle eines Gebiets: def.admin() -> [[arg, Text, Farbe, an?]], ausgeführt von def.adminDo(arg)
        return [z.icon + " " + z.name, function () { return who === "me" ? row((typeof z.admin === "function" ? z.admin() : z.admin).map(function (q) { return b(q[2] || "green", q[1], "zonedo", z.id + ":" + q[0], q[3]); }).join("")) : ""; }];
      }));
    } },
    { id: "figur", icon: "🧍", name: "Figur & Spaß", f: function () {
      var W = world();
      if (!W) return [];
      var T = who === "me" ? W.tune : {};
      function t(key, list) {
        return row(list.map(function (x) {
          return b("blue", x[1], "tune", key + ":" + x[0], T[key] === x[0]);
        }).join(""));
      }
      return [
        ["🏃 Tempo", function () { return t("speed", [[0.5, "Halb"], [1, "Normal"], [1.5, "1,5x"], [2, "2x"], [3, "3x"], [5, "5x"]]); }],
        ["🦘 Springen", function () { return t("jump", [[1, "Normal"], [1.4, "Hoch"], [2, "Sehr hoch"], [3, "Rakete"]]); }],
        ["🌙 Schwerkraft", function () { return t("grav", [[1, "Normal"], [0.5, "Leicht"], [0.2, "Wie auf dem Mond"]]); }],
        ["📏 Größe", function () { return t("size", [[0.4, "Winzig"], [0.7, "Klein"], [1, "Normal"], [1.6, "Groß"], [2.6, "Riese"]]); }],
        ["🪽 Fliegen", function () { return row(b("purple", "Fliegen", "fly", "1", T.fly)) + (T.fly ? '<p class="note">Springen halten = hoch, langsam laufen = runter</p>' : ""); }],
        ["😄 Spaß", function () { return row(b("orange", "🚀 Hochschießen", "launch") + b("cyan", "🧊 5 Sekunden einfrieren", "freeze") + b("pink", "🎆 Feuerwerk", "fun", "fireworks") + b("red", "Alles normal", "tune", "reset")); }],
        ["👕 Kleidung", function () { return row(many("cyan", "fun", [["clothes", "👕 Alle Kleidung"], ["shards", "💠 +100 Splitter"], ["ward", "Kleiderschrank öffnen"], ["noclothes", "Schrank leeren"]])); }],
      ];
    } },
    { id: "kraft", icon: "🌟", name: "Pässe & Extras", f: function () {
      var d = G.data;
      var html = function (list, act, own) {
        if (who !== "me") return "";
        nb++;
        return row(list.map(function (p) {
          var on = own(p);
          return '<button class="btn btn-purple btn-small ad-b' + (on ? " on" : "") + '"' + attr(act, p.Id, on ? "0" : "1") + ">" + p.Icon + " " + esc(p.Name) + (on ? " ✓" : "") + "</button>";
        }).join(""));
      };
      return [
        ["⚡ Admin-Kräfte", function () { return html(C.Admin.Powers, "adPower", function (p) { return F.hasPower(d, p.Id); }); }],
        ["🎟️ Gamepässe", function () { return html(C.Shop.Passes, "adPass", function (p) { return !!d.Passes[p.Id]; }); }],
        ["🎄 Winterzauber", function () { return row(many("red", "extra", [["wintergo", "🎄 Zum Baum"], ["wintersled", "🎅 Schlitten rufen"], ["wintergift", "🎁 Geschenk erneuern"], ["winterball", "❄️ Schneebälle"], ["winteran", "❄️ Winter an"], ["winteraus", "🌱 Winter aus"], ["winterauto", "📅 Nach Kalender"]])); }],
        ["🎆 Silvester", function () { return row(many("purple", "extra", [["silvester", "🎆 Mitternacht proben"], ["silvesterrakete", "🚀 5 Raketen"], ["silvestergeschenk", "🎁 Neujahrs-Geschenk"]])); }],
        ["🎒 Extras", function () { return row(many("pink", "extra", [["spin", "🎡 +5 Drehs"], ["jackpot", "👑 Jackpot drehen"], ["pass", "🎫 +5 Pass-Stufen"], ["fish", "🐟 Fische voll"], ["buch", "📖 Sammelbuch voll"], ["buchleer", "📖 Sammelbuch leer"], ["entezeig", "🦆 Ente zeigen"], ["entealle", "🦆 Alle Goldenten"], ["fusego", "✨ Zaubermaschine"], ["rennen", "🏁 Himmelsrennen"], ["rennensieg", "🚀 Rennen: Dauer-Turbo"], ["rennenitem", "⚡ Rennen: Turbo"], ["rennenreset", "🏁 Bestzeit löschen"], ["rennengeist", "👻 Geist an/aus"], ["farben", "🎨 Farben-Party"], ["farbenneu", "🎨 Neue Runde"], ["farbensieg", "🏆 Runde gewinnen"], ["farbenreset", "🎨 Party zurücksetzen"], ["tauschbot", "🤝 Test-Tausch"], ["tauschtina", "🔄 Tina öffnen"], ["tauschneu", "🔄 Tina: Tag neu"], ["enteneu", "🦆 Enten neu verstecken"], ["all", "🔓 Alles frei"], ["reset", "♻️ Zurücksetzen"]])); }],
      ];
    } },
    { id: "filme", icon: "🎬", name: "Filme", f: function () {
      if (!world() || !IM.Cinema) return [];
      return [
        ["🎬 Videos", function () { return row(many("gold", "scene", [["intro", "Anleitung"], ["title", "Startbildschirm"]]) + many("cyan", "fun", [["filmneu", "Nur das Neue"], ["filmking", "👑 Drei Riesen"], ["filmbrawl", "👊 Freier Kampf"], ["filmbase", "🏘️ Basen-Straße"], ["park", "Mega-Park"], ["night", "Erste Nacht"], ["filmisles", "Himmelsinseln"]])); }],
        ["🎞️ Kleine Szenen", function () { return row(many("purple", "scene", [["rebirth", "⭐ Rebirth"], ["hatch", "🥚 Ei"], ["manager", "👔 Legendärer"], ["brainrot", "🧠 Brainrot"], ["level", "⛏️ Neue Ebene"], ["chest:Gold", "🎁 Goldtruhe"], ["chest:Diamond", "💎 Diamanttruhe"], ["back", "⏰ Zurück"], ["hire", "🤝 Erster Manager"], ["robbed", "🚨 Bestohlen"], ["heist", "🥷 Beute"], ["jackpot", "👑 Jackpot"]])); }],
        ["💥 Kräfte", function () { return row(IM.Combat.POWERS.map(function (p) { return b("red", p.Icon + " " + p.Name, "scene", "power:" + p.Id); }).join("")); }],
      ];
    } },
    { id: "save", icon: "💾", name: "Spielstand", f: function () {
      if (who !== "me") return [];
      return [["💾 Spielstand", function () { nb++; return row('<button class="btn btn-green btn-small"' + attr("saveNow") + ">Jetzt speichern</button>" + '<button class="btn btn-red btn-small"' + attr("resetSave") + ">♻️ Ganz von vorn anfangen</button>" + '<button class="btn btn-blue btn-small"' + attr("adminLock") + ">🔒 Admin sperren</button>"); }]];
    } },
  ];

  function sections(c) {
    var out = [];
    c.f().forEach(function (s) {
      nb = 0;
      var html = s[1]();
      if (html && nb > 0) out.push({ t: s[0], h: html });
    });
    return out;
  }
  function secHtml(s) {
    return '<section class="ad-sec" data-k="' + esc(s.t.split(":")[0]) + '"><h3>' + s.t + "</h3>" + s.h + "</section>";
  }
  function plain(s) {
    return (s.t + " " + s.h.replace(/<[^>]*>/g, " ")).toLowerCase();
  }

  function pickerHtml() {
    var q = pickQ.toLowerCase();
    var list = OPT[picking.id]().filter(function (o) {
      return !q || (o[1] + " " + (o[3] || "")).toLowerCase().indexOf(q) >= 0;
    });
    var html = '<div class="ad-sheet"><div class="ad-shead"><button class="btn btn-blue btn-small"' + attr("adPick") + '>◀ Zurück</button><b>' + picking.title + '</b><input id="adPickQ" data-adv="1" placeholder="🔍 Suchen" value="' + esc(pickQ) + '" autocomplete="off" /></div><div class="ad-grid">';
    list.slice(0, 120).forEach(function (o) {
      html += '<button class="ad-card' + (V[picking.id] === o[0] ? " on" : "") + '" style="--rc:' + (o[2] || "#c9964f") + '"' + attr("adSet", picking.id, o[0]) + "><b>" + esc(o[1]) + "</b>" + (o[3] ? "<small>" + esc(o[3]) + "</small>" : "") + "</button>";
    });
    if (!list.length) html += '<p class="note">Nichts gefunden.</p>';
    return html + "</div></div>";
  }

  U.registerPanel("admin", "🛠️ Admin", function () {
    var ps = peers();
    if (who !== "me" && who !== "all" && whoName() === "?") who = "me";
    if (who === "all" && !ps.length) who = "me";
    if (picking) return pickerHtml();
    var html = '<div class="ad"><div class="ad-top"><span class="ad-for">Für:</span><div class="ad-who">';
    [{ id: "me", name: "🙋 Mich" }].concat(ps.length ? [{ id: "all", name: "🌍 Alle (" + ps.length + ")" }] : [], ps).forEach(function (p) {
      html += '<button class="ad-chip' + (who === p.id ? " on" : "") + '"' + attr("adWho", p.id) + ">" + esc(p.name) + "</button>";
    });
    if (!ps.length) html += '<span class="ad-none">Andere Spieler erscheinen hier, sobald sie online sind.</span>';
    html += '</div><input id="adQ" data-adv="1" placeholder="🔍 Suchen" value="' + esc(query) + '" autocomplete="off" /></div>';
    var all = CATS.map(function (c) {
      return { c: c, s: query || c.id === cat || who !== "me" ? sections(c) : null };
    }).filter(function (x) {
      return x.s === null || x.s.length;
    });
    var cur = all.filter(function (x) {
      return x.c.id === cat;
    })[0] || all[0];
    html += '<div class="ad-main"><nav class="ad-nav">' + all.map(function (x) {
      return '<button class="' + (!query && x === cur ? "on" : "") + '"' + attr("adCat", x.c.id) + "><i>" + x.c.icon + "</i><span>" + x.c.name + "</span></button>";
    }).join("") + '</nav><div class="ad-body" id="adBody">';
    if (who !== "me") html += '<p class="ad-note">🎁 Du änderst jetzt etwas bei <b>' + esc(whoName()) + "</b>. Verschenken und Spaß geht, wegnehmen nicht.</p>";
    var q = query.toLowerCase();
    var n = 0;
    (q ? all : cur ? [cur] : []).forEach(function (x) {
      (x.s || sections(x.c)).forEach(function (s) {
        if (q && plain(s).indexOf(q) < 0 && x.c.name.toLowerCase().indexOf(q) < 0) return;
        n++;
        html += secHtml(s);
      });
    });
    if (!n) html += '<p class="note">Nichts gefunden.</p>';
    return html + "</div></div></div>";
  });

  // ------------------------------------------------------------------
  // Aktionen
  // ------------------------------------------------------------------
  function top0() {
    var el = doc.getElementById("adBody");
    if (el) el.scrollTop = 0;
  }
  var ACT = U.ACTIONS;
  ACT.adCat = function (id) {
    cat = id;
    query = "";
    var q = doc.getElementById("adQ");
    if (q) q.value = "";
    top0();
  };
  ACT.adWho = function (id) {
    who = id;
    top0();
  };
  ACT.adPick = function (id, title) {
    picking = id ? { id: id, title: title } : null;
    pickQ = "";
  };
  ACT.adSet = function (id, v) {
    V[id] = v;
    var el = doc.getElementById(id);
    if (el && el.tagName === "INPUT") el.value = v;
    if (picking) picking = null;
    U.play("click");
  };
  doc.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute("data-adv")) return;
    if (t.id === "adQ") query = t.value.trim();
    else if (t.id === "adPickQ") pickQ = t.value.trim();
    else V[t.id] = t.value;
    U.refreshPanel(true);
  });

  /** alle Knöpfe des Menüs: true = verschickt, false = hier ausführen */
  Ad.intercept = function (cmd, arg) {
    if (who === "me") return false;
    if (!remoteOk(cmd, arg)) return false;
    var vals = {};
    (REMOTE[cmd].v || []).forEach(function (id) {
      vals[id] = String(V[id]).slice(0, 24);
    });
    var m = { c: cmd, a: arg === null || arg === undefined ? "" : String(arg), v: vals };
    var P = world() ? world().player.p : null;
    if (REMOTE[cmd].pos && P) m.p = [Math.round(P.x), Math.round(P.y + 1), Math.round(P.z)];
    var to = who === "all" ? peers().map(function (p) { return p.id; }) : [who];
    to.forEach(function (id) {
      var x = JSON.parse(JSON.stringify(m));
      x.n = Math.floor(Math.random() * 1e9);
      x.k = token(x, IM.Net.selfId, id);
      IM.Net.sendAdmin(id, x);
    });
    U.toast("📨 An " + whoName() + " geschickt", "success");
    U.play("purchase");
    return true;
  };

  // ------------------------------------------------------------------
  // Befehle, die es vorher nicht gab
  // ------------------------------------------------------------------
  function int(id, lo, hi) {
    var n = Math.floor(Number(V[id]));
    return n >= lo && n <= hi ? n : null;
  }
  var tuneT = 0;
  function setTune(arg, sec) {
    var T = world() && world().tune;
    if (!T) return [false, "Geht nur in der 3D-Welt"];
    if (arg === "reset") {
      T.speed = T.jump = T.grav = T.size = 1;
      T.fly = false;
    } else {
      var p = String(arg).split(":");
      var lim = TUNE[p[0]];
      if (!lim) return [false, "Unbekannt"];
      T[p[0]] = Math.max(lim[0], Math.min(lim[1], parseFloat(p[1]) || 1));
    }
    clearTimeout(tuneT);
    if (sec) tuneT = setTimeout(function () { setTune("reset"); }, sec * 1000);
    if (IM.Net && IM.Net.sendNow) IM.Net.sendNow();
    return [true, arg === "reset" ? "🧍 Alles wieder normal" : "🧍 Figur geändert"];
  }
  var CMD = {
    setcash: function () {
      var a = B.parse(V.adCash);
      if (!a || B.isNegative(a)) return [false, "Ungültiger Betrag (z. B. 1.5M oder 2e30)"];
      G.data.Cash = a;
      return [true, "💰 Geld: " + F.money(a)];
    },
    setgems: function () {
      var n = int("adGems", 0, 1e9);
      if (n === null) return [false, "Ungültige Anzahl"];
      G.data.Gems = n;
      return [true, "💎 Gems: " + n];
    },
    setrebirth: function () {
      var n = int("adReb", 0, 1e6);
      if (n === null) return [false, "Ungültige Anzahl"];
      G.data.Rebirths = n;
      return [true, "⭐ Rebirths: " + n];
    },
    setlevel: function () {
      var n = int("adLv", 1, C.Progress.MaxLevel);
      if (n === null) return [false, "Level von 1 bis " + C.Progress.MaxLevel];
      G.data.PlayerLevel = n;
      G.data.Xp = 0;
      return [true, "📈 Level " + n];
    },
    tutagain: function () {
      G.data.TutorialStep = 0;
      G.data.TutorialDone = false;
      G.data.Quests = [];
      IM.Progress.ensureQuests();
      return [true, "📖 Anleitung beginnt von vorn"];
    },
    best: function () {
      return G.assignBest();
    },
    mgredit: function (arg) {
      var m = F.findManager(G.data, V.adOwn);
      if (!m) return [false, "Erst einen Manager auswählen"];
      var p = String(arg).split(":");
      if (p[0] === "rar") {
        if (m.Brainrot) return [false, "Ein Brainrot behält seine Seltenheit"];
        m.Rarity = p[1];
      } else if (p[0] === "mut") m.Mutation = p[1] === "None" ? null : p[1];
      else if (p[0] === "copy") {
        var r = G.hire(m.Area, { Free: true, Silent: true, Rarity: m.Rarity, Brainrot: m.Brainrot, Mutation: m.Mutation, Ability: m.Ability, Name: m.Name, Look: m.Look });
        return r[0] ? [true, "👯 Verdoppelt"] : r;
      } else if (p[0] === "base") return G.placeInBase(m) ? [true, "🏠 Eingesetzt"] : [false, "Alle Plätze haben schon bessere Manager"];
      else if (p[0] === "rest") return G.unassign(m.Id);
      else if (p[0] === "del") {
        V.adOwn = "";
        return G.fire(m.Id)[0] ? [true, "🗑️ Gelöscht"] : [false, "Nicht gefunden"];
      } else return [false, "Unbekannt"];
      G.managersChanged();
      return [true, "✏️ Geändert"];
    },
    goto: function (id) {
      var p = IM.Net.peers()[id];
      if (!p || !world()) return [false, "Spieler ist nicht mehr da"];
      U.closePanel();
      world().debug.teleport(p.x + 3, p.y + 0.5, p.z + 3);
      return [true, "➡️ Bei " + p.name];
    },
    zonedo: function (arg) {
      var i = String(arg).indexOf(":");
      var d = IM.Zones && IM.Zones.get(String(arg).slice(0, i));
      var run = d && (d.adminDo || d.adminRun);
      return run && world() ? run(String(arg).slice(i + 1)) : [false, "Geht nur in der 3D-Welt"];
    },
    tune: function (arg) { return setTune(arg); },
    fly: function () {
      var T = world() && world().tune;
      if (!T) return [false, "Geht nur in der 3D-Welt"];
      T.fly = !T.fly;
      return [true, T.fly ? "🪽 Fliegen an: Springen halten = hoch" : "🪽 Fliegen aus"];
    },
    launch: function () {
      if (!world()) return [false, "Geht nur in der 3D-Welt"];
      U.closePanel();
      world().player.v.y = 85;
      world().player.p.y += 0.4;
      return [true, "🚀 Hui!"];
    },
    freeze: function () {
      if (!world()) return [false, "Geht nur in der 3D-Welt"];
      world().tune.frozen = Date.now() + 5000;
      return [true, "🧊 Eingefroren!"];
    },
  };
  /** von ui.js gerufen, wenn der Befehl dort nicht bekannt ist */
  Ad.command = function (cmd, arg) {
    return CMD[cmd] ? CMD[cmd](arg) : null;
  };

  // ------------------------------------------------------------------
  // Etwas von einem anderen Admin bekommen
  // ------------------------------------------------------------------
  function token(m, from, to) {
    var s = [C.Admin.Code, from, to, m.n, m.c, m.a, JSON.stringify(m.v || {})].join("|");
    var x = 2166136261;
    for (var i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619) >>> 0;
    return x;
  }
  Ad.gifts = true;
  try {
    Ad.gifts = root.localStorage.getItem(KEY_OK) !== "0";
  } catch (e) {
    /* egal */
  }
  ACT.adGifts = function (v) {
    Ad.gifts = v === "1";
    try {
      root.localStorage.setItem(KEY_OK, v);
    } catch (e) {
      /* egal */
    }
  };
  var seen = [];
  var stamps = [];
  function busy() {
    return (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active()) || (IM.Play && IM.Play.mode && IM.Play.mode());
  }
  Ad.onMsg = function (from, m, peer) {
    if (!Ad.gifts || !G.data || typeof m.c !== "string" || typeof m.a !== "string" || m.a.length > 24) return;
    var R = Object.prototype.hasOwnProperty.call(REMOTE, m.c) ? REMOTE[m.c] : null;
    if (!R || typeof m.n !== "number" || seen.indexOf(m.n) >= 0 || !m.v || typeof m.v !== "object") return;
    var v = {};
    var ids = R.v || [];
    for (var i = 0; i < ids.length; i++) {
      var x = m.v[ids[i]];
      if (typeof x !== "string" || x.length > 24) return;
      if (OPT[ids[i]] ? !has(ids[i], x) : ids[i] !== "adCash" && !/^\d{1,7}$/.test(x)) return;
      v[ids[i]] = x;
    }
    if (m.k !== token({ n: m.n, c: m.c, a: m.a, v: v }, from, IM.Net.selfId) || !remoteOk(m.c, m.a)) return;
    // höchstens 20 in 10 Sekunden
    var t = Date.now();
    stamps = stamps.filter(function (s) {
      return t - s < 10000;
    });
    if (stamps.length >= 20) return;
    stamps.push(t);
    seen.push(m.n);
    if (seen.length > 60) seen.shift();
    var moves = m.c === "bring" || m.c === "goplace" || m.c === "launch" || m.c === "freeze" || m.c === "tune";
    if (moves && busy()) return;
    var r;
    var name = peer && peer.name ? peer.name : "Jemand";
    if (m.c === "bring") {
      if (!world() || !Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(function (q) { return typeof q === "number" && isFinite(q) && Math.abs(q) < 4000; })) return;
      U.closePanel();
      world().debug.teleport(m.p[0] + 3, m.p[1], m.p[2] + 3);
      r = [true, "🧲 " + name + " hat dich zu sich geholt"];
    } else if (m.c === "tune") {
      r = setTune(m.a, 60);
      if (r[0]) r = [true, "🪄 " + name + " hat dich verzaubert (1 Minute)"];
    } else {
      // die eigene Auswahl kurz beiseitelegen
      var keep = {};
      Object.keys(v).forEach(function (id) {
        keep[id] = V[id];
        V[id] = v[id];
      });
      try {
        r = U.adminCommand(m.c, m.a || undefined, true);
      } finally {
        Object.keys(keep).forEach(function (id) {
          V[id] = keep[id];
        });
      }
      if (r && r[0]) r = [true, "🎁 Von " + name + (r[1] ? ": " + r[1] : "!")];
    }
    if (r && r[0]) U.toast(r[1], "gold");
  };
  Ad._test = { token: token, REMOTE: REMOTE, CATS: CATS };
})(typeof window !== "undefined" ? window : globalThis);
