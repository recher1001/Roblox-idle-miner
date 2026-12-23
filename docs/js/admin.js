/*
  admin.js - das Admin-Menü
  =========================
  Links die Bereiche, rechts die Befehle, oben "Für wen?" und eine Suche.
  Alle Auswahlen sind eigene Knöpfe und Kärtchen (keine Listen vom Browser: die
  klappen im Vollbild auf dem iPad von selbst wieder zu).
  Die Auswahl steht in Ad.vals; ui.js liest sie mit val("adLuck") usw.

  Für andere: nur der Chef mit seinem geheimen Schlüssel (owner.js) darf das, dann
  aber alles, auch wegnehmen. Jede Nachricht {t:"adm"} ist unterschrieben und gilt
  nur für einen Empfänger, einmal und kurze Zeit. Vor jedem Wegnehmen merkt sich das
  Gerät des Empfängers den Spielstand, damit der Chef es rückgängig machen kann.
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

  Ad.vals = {
    adCash: "1M", adGems: "100", adXp: "1000", adTro: "1000", adRat: "1500", adStr: "5", adLv: "10", adReb: "5",
    adMgrArea: "Shaft", adMgrRarity: "Mythic", adMgrMut: "None",
    adPet: "DivineChicken", adLuck: "2", adLuckDur: "900",
    adBr: "StrawberryElephant", adBrMut: "", adBrArea: "Shaft", adFoe: "0", adOwn: "", adKey: "",
  };
  var V = Ad.vals;
  var who = "me"; // "me" | "all" | Spieler-ID
  var cat = "geld";
  var query = "";
  var keyOpen = false;
  var keyBusy = false;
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
  function mgrRow(m, rest) {
    var b = F.brainrotDef(m.Brainrot);
    var mu = F.mutationDef(m.Mutation);
    var r = F.rarityDef(m.Rarity);
    return [m.Id, (mu ? mu.Icon : "") + (b ? b.Icon + " " : "👔 ") + m.Name, r.Color, r.Name + " · " + h.areaName(m.Area) + (rest ? " · Reserve" : "")];
  }
  var info = {}; // Spieler-ID -> was sein Gerät über ihn gemeldet hat
  var exec = false; // gerade läuft ein Befehl vom Chef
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
      if (who !== "me" && !exec) {
        // die Manager des anderen (von seinem Gerät geschickt)
        return ((info[who] && info[who].mgr) || []).map(function (m) {
          return mgrRow(m, m.Rest);
        });
      }
      return G.data.Managers.slice().sort(function (a, b) {
        return F.rarityIndex(b.Rarity) - F.rarityIndex(a.Rarity);
      }).map(function (m) {
        return mgrRow(m, !m.AssignedTo);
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
  // Diese Befehle brauchen Werte aus dem Menü
  var VALS = {
    cash: ["adCash"], setcash: ["adCash"], gems: ["adGems"], setgems: ["adGems"], xp: ["adXp"], trophies: ["adTro"], rating: ["adRat"], pvpstreak: ["adStr"],
    setlevel: ["adLv"], setrebirth: ["adReb"], managergive: ["adMgrArea", "adMgrRarity", "adMgrMut"], managers: ["adMgrRarity"], petgive: ["adPet"],
    luck: ["adLuck", "adLuckDur"], brspawn: ["adBr", "adBrMut", "adBrArea"], brbase: ["adBr", "adBrMut", "adBrArea"], brreserve: ["adBr", "adBrMut", "adBrArea"],
    fightstart: ["adFoe"], mgredit: ["adOwn"],
  };
  // Nur am eigenen Gerät sinnvoll
  var LOCAL = { goto: 1, street: 1, staketest: 1, belttest: 1, klang: 1, offline: 1 };
  // Nimmt etwas weg: vorher fragen, und der Empfänger merkt sich den Spielstand
  var TAKES = {
    setcash: 1, halfcash: 1, zerocash: 1, setgems: 1, zerogems: 1, firemanagers: 1, brtakeall: 1, rebirth: 1, zerorebirth: 1, setrebirth: 1, resetupgrades: 1, pettake: 1,
    setlevel: 1, zerotrophies: 1, rating: 1, nopowers: 1, ladderreset: 1, itemsclear: 1, tutagain: 1, wipe: 1, "mgredit del": 1, "fun noclothes": 1,
    "extra reset": 1, "extra buchleer": 1, "extra rennenreset": 1, "extra farbenreset": 1, "extra enteneu": 1, "frost reset": 1,
  };
  function takes(cmd, arg) {
    return !!(TAKES[cmd] || TAKES[cmd + " " + arg] || (cmd === "story" && /^c\d/.test(arg)) || (/^(power|pass)$/.test(cmd) && /:0$/.test(arg)) || (cmd === "brawl" && arg === "hearts:0"));
  }
  // Übernimmt den Bildschirm: nicht mitten in einem Kampf, Film oder Spiel
  function moves(cmd, arg) {
    return /^(bring|goplace|launch|freeze|tune|fly|zone|zonedo|scene|fightstart|bossnow|rdtest|wipe|undo)$/.test(cmd) ||
      (cmd === "fun" && /^(isles|dance|ward|map|film.*|park|night)$/.test(arg)) ||
      (cmd === "extra" && /^(rennen|farben|fusego|tauschbot|tauschtina|jackpot|wintergo|silvester|entezeig)$/.test(arg)) || (cmd === "story" && arg !== "off");
  }
  function boss() {
    return !!IM.Owner && IM.Owner.ok();
  }
  function remoteOk(cmd) {
    return !LOCAL[cmd] && (who !== "all" || cmd !== "mgredit");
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
  /** Zahl oder Schalter dessen, für den das Menü gerade gilt (null = unbekannt) */
  function cur(mine, key) {
    if (who === "me") return mine();
    var x = info[who];
    return x ? x[key] : null;
  }
  function now_(mine, key) {
    var v = cur(mine, key);
    return v === null || v === undefined ? "" : ": gerade " + v;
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
        ["💰 Geld" + now_(function () { return F.money(G.data.Cash); }, "cash"), function () { return num("adCash", ["1M", "1B", "1T", "1e30", "1e60"]) + row(b("green", "Geben", "cash") + b("blue", "Genau so viel", "setcash") + b("gold", "x10", "multcash") + b("orange", "Halbieren", "halfcash") + b("red", "Auf 0", "zerocash")); }],
        ["💎 Gems" + now_(function () { return G.data.Gems; }, "gems"), function () { return num("adGems", ["10", "100", "1000", "10000"]) + row(b("green", "Geben", "gems") + b("blue", "Genau so viele", "setgems") + b("red", "Auf 0", "zerogems")); }],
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
      var own = who === "me" ? F.findManager(G.data, V.adOwn) : ((info[who] && info[who].mgr) || []).filter(function (m) {
        return m.Id === V.adOwn;
      })[0];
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
        ["⭐ Rebirth" + now_(function () { return G.data.Rebirths; }, "rb"), function () { return row(b("purple", "Rebirth jetzt (gratis)", "rebirth") + b("green", "+1", "rebirth1") + b("green", "+10", "rebirth10") + b("red", "Auf 0", "zerorebirth")) + num("adReb", ["1", "5", "25", "100"]) + row(b("blue", "Genau so viele", "setrebirth")); }],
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
        ["📈 Spieler-Level" + now_(function () { return G.data.PlayerLevel; }, "lv"), function () { return row(b("green", "+1 Level", "plevel", "1") + b("green", "+10 Level", "plevel", "10")) + num("adLv", ["1", "10", "50", "100"]) + row(b("blue", "Genau dieses Level", "setlevel")); }],
        ["✨ XP", function () { return num("adXp", ["100", "1000", "10000"]) + row(b("green", "XP geben", "xp")); }],
        ["📋 Aufgaben", function () { return row(b("gold", "✅ Alle Aufgaben fertig", "quests") + b("blue", "📖 Anleitung überspringen", "tutskip") + b("blue", "📖 Anleitung von vorn", "tutagain") + many("cyan", "fun", [["tour", "🧭 Tour von vorn"], ["tournext", "🧭 Schritt fertig"], ["learn", "👆 Üben wieder an"]])); }],
        ["🎁 Tägliche Belohnung", function () { return row(b("green", "Heute wieder frei", "daily")); }],
      ];
    } },
    { id: "kampf", icon: "⚔️", name: "Kampf", f: function () {
      var Cb = IM.Combat;
      if (!Cb || !Cb.data()) return [];
      var cd = Cb.data();
      var ck = (who === "me" ? IM.Fight && IM.Fight.cheat : info[who] && info[who].ck) || {};
      return [
        ["🏆 Pokale" + now_(function () { return cd.Trophies; }, "tro"), function () { return num("adTro", ["100", "1000", "10000"]) + row(b("gold", "Pokale geben", "trophies") + b("red", "Auf 0", "zerotrophies")); }],
        ["✨ Kräfte und Stärke", function () { return row(b("green", "Alle Kräfte", "allpowers") + b("gold", "Meisterschaft max", "mastery") + b("green", "Kampf-Level max", "clevel") + b("green", "Liga ganz frei", "ladderall") + b("red", "Kräfte zurücksetzen", "nopowers") + b("red", "Liga zurücksetzen", "ladderreset")); }],
        ["🛡️ Nur gegen Bots", function () { return row(b("purple", "🛡️ Unbesiegbar", "ftcheat", "god", ck.god) + b("purple", "⏱️ Ohne Wartezeit", "ftcheat", "noCd", ck.noCd) + b("purple", "💥 Ein Schlag K.O.", "ftcheat", "hit", ck.hit)); }],
        ["🥊 Kampf starten", function () { return world() ? pick("adFoe", "Gegen wen?") + row(b("red", "⚔️ Los!", "fightstart") + b("purple", "💰 Einsatz-Duell testen", "staketest")) : ""; }],
        ["👊 Kämpfen beim Herumlaufen", function () {
          if (!world() || !IM.Brawl) return "";
          var Br = IM.Brawl;
          var blade = cur(function () { return Br.data().Blade; }, "blade");
          return row(b("purple", "🛡️ Unverwundbar", "brawl", "god", cur(function () { return Br.god; }, "brg")) + many("purple", "brawl", [["boost:1", "Schaden x1"], ["boost:5", "x5"], ["boost:100", "x100"]]) + b("green", "❤️ Heilen", "brawl", "heal") + b("red", "💥 Alle Gegner K.O.", "brawl", "ko") + b("orange", "😠 Raufbolde rufen", "brawl", "gang")) +
            row(Br.BLADES.map(function (x, i) { return b("blue", x.Icon + " " + x.Name, "brawl", "blade:" + i, blade === i); }).join("")) +
            row(many("green", "brawl", [["hearts:0", "❤️ 0 Extra-Herzen"], ["hearts:5", "5"], ["hearts:20", "20"]]));
        }],
        ["🎯 Rang" + now_(function () { return Cb.tier(cd.Rating).Name + " (" + cd.Rating + ")"; }, "rat"), function () { return num("adRat", ["800", "1500", "2500", "4000"]) + row(b("purple", "Rating setzen", "rating")); }],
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
        ["🐲 Weltboss (nur für einen selbst)", function () { return world() ? row(IM.Boss.KINDS.map(function (k, i) { return b("red", k.Icon + " " + k.Name, "bossnow", String(i)); }).join("") + b("blue", "🔁 Nochmal erlauben", "bossagain")) : ""; }],
        ["☄️ Meteorit (nur für einen selbst)", function () { return world() ? row(IM.Meteor.KINDS.map(function (k, i) { return b("orange", k.Icon + " " + k.Name, "meteor", String(i)); }).join("")) : ""; }],
        ["🕐 Tageszeit (nur auf dem einen Gerät)", function () { return world() ? row(many("blue", "skytime", [["0.02", "🌅 Morgen"], ["0.25", "☀️ Mittag"], ["0.595", "🌇 Abend"], ["0.8", "🌙 Nacht"], ["echt", "🔁 Wie bei allen"]])) : ""; }],
        ["🌦️ Wetter (nur auf dem einen Gerät)", function () { return world() ? row(S.KINDS.map(function (k) { return b("cyan", k.Icon + " " + k.Name, "skyweather", k.Id); }).join("") + b("cyan", "🔁 Wie bei allen", "skyweather", "echt")) : ""; }],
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
          if (!IM.Zones) return "";
          return row(IM.Zones.list().map(function (z) { return b("gold", z.icon + " " + z.name, "zone", z.id); }).join("") + b("cyan", "🏠 Zurück zur Mine", "zone", "home") + b("purple", "🔓 Alle Gebiete frei", "zone", "free", cur(function () { return IM.Zones.free; }, "zf")));
        }],
        ["📖 Geschichte", function () {
          if (!IM.Story) return "";
          return row(b("green", "✅ Mission geschafft", "story", "next") + many("gold", "story", [["c0", "Kapitel 1"], ["c1", "Kapitel 2"], ["c2", "Kapitel 3"], ["c3", "Kapitel 4"], ["c4", "Kapitel 5"], ["c5", "Freie Aufträge"]]) + b("blue", "🎈 An/Aus", "story", "off", who === "me" && !!(G.data.Story && G.data.Story.Off)));
        }],
        ["🏔️ Frostgipfel", function () { return IM.Frost ? row(IM.Frost.admin.list.map(function (x) { return b("cyan", x[1], "frost", x[0]); }).join("")) : ""; }],
        ["👥 Zu Spielern", function () { return who === "me" ? row(peers().map(function (p) { return b("purple", "➡️ " + esc(p.name), "goto", p.id); }).join("")) : row(b("purple", "🧲 Zu mir holen", "bring")); }],
      ].concat((IM.Zones ? IM.Zones.list() : []).filter(function (z) { return z.admin; }).map(function (z) {
        // eigene Befehle eines Gebiets: def.admin() -> [[arg, Text, Farbe, an?]], ausgeführt von def.adminDo(arg)
        return [z.icon + " " + z.name, function () { return z.admin ? row((typeof z.admin === "function" ? z.admin() : z.admin).map(function (q) { return b(q[2] || "green", q[1], "zonedo", z.id + ":" + q[0], who === "me" && q[3]); }).join("")) : ""; }];
      }));
    } },
    { id: "figur", icon: "🧍", name: "Figur & Spaß", f: function () {
      var W = world();
      if (!W) return [];
      var T = who === "me" ? W.tune : (info[who] && info[who].tune) || {};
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
        nb++;
        return row(list.map(function (p) {
          var on = own(p);
          return '<button class="btn btn-purple btn-small ad-b' + (on ? " on" : "") + '"' + attr("ad", act, p.Id + ":" + (on ? "0" : "1")) + ">" + p.Icon + " " + esc(p.Name) + (on ? " ✓" : "") + "</button>";
        }).join(""));
      };
      return [
        ["⚡ Admin-Kräfte", function () { return html(C.Admin.Powers, "power", function (p) { return who === "me" ? F.hasPower(d, p.Id) : !!info[who] && info[who].pow.indexOf(p.Id) >= 0; }); }],
        ["🎟️ Gamepässe", function () { return html(C.Shop.Passes, "pass", function (p) { return who === "me" ? !!d.Passes[p.Id] : !!info[who] && info[who].pas.indexOf(p.Id) >= 0; }); }],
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
      if (who !== "me") {
        return [["💾 Spielstand", function () { return row(b("green", "↩️ Letztes Wegnehmen rückgängig", "undo") + b("red", "♻️ Ganz von vorn anfangen lassen", "wipe")) + '<p class="note">Rückgängig holt den Spielstand von direkt vor dem letzten Wegnehmen zurück (bis zu 3 Schritte).</p>'; }]];
      }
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

  function keyHtml() {
    return '<div class="ad-sheet"><div class="ad-shead"><button class="btn btn-blue btn-small"' + attr("adKey", "0") + '>◀ Zurück</button><b>🔑 Dein geheimer Schlüssel</b></div>' +
      '<div class="ad-key"><p class="note">Nur wer ihn hat, kann bei anderen Spielern etwas ändern. Gib ihn auf jedem Gerät einmal ein und zeig ihn niemandem.</p>' +
      '<div class="ad-num"><input id="adKey" data-adv="1" placeholder="XXXX-XXXX-XXXX-XXXX" value="' + esc(V.adKey) + '" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" />' +
      '<button class="btn btn-green btn-small"' + attr("adKey", "go") + ">" + (keyBusy ? "⏳ Prüfe …" : "Freischalten") + "</button></div></div></div>";
  }
  U.registerPanel("admin", "🛠️ Admin", function () {
    var ps = boss() ? peers() : [];
    if (keyOpen) return keyHtml();
    if (who !== "me" && who !== "all" && whoName() === "?") who = "me";
    if (who === "all" && !ps.length) who = "me";
    if (picking) return pickerHtml();
    var html = '<div class="ad"><div class="ad-top"><span class="ad-for">Für:</span><div class="ad-who">';
    [{ id: "me", name: "🙋 Mich" }].concat(ps.length ? [{ id: "all", name: "🌍 Alle (" + ps.length + ")" }] : [], ps).forEach(function (p) {
      html += '<button class="ad-chip' + (who === p.id ? " on" : "") + '"' + attr("adWho", p.id) + ">" + esc(p.name) + "</button>";
    });
    if (!boss()) html += '<button class="ad-chip"' + attr("adKey", "1") + ">🔑 Auch andere: Schlüssel eingeben</button>";
    else if (!ps.length) html += '<span class="ad-none">Andere Spieler erscheinen hier, sobald sie online sind.</span>';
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
    if (who !== "me") html += '<p class="ad-note">🛠️ Du änderst jetzt etwas bei <b>' + esc(whoName()) + "</b>. Vor dem Wegnehmen wird gefragt, und unter 💾 Spielstand kannst du es rückgängig machen.</p>";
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
    V.adOwn = "";
    if (id !== "me" && id !== "all") ask(id);
    top0();
  };
  ACT.adKey = function (what) {
    if (what !== "go") {
      keyOpen = what === "1";
      V.adKey = "";
      return;
    }
    if (keyBusy) return;
    keyBusy = true;
    Ad.enterKey(V.adKey).then(function (ok) {
      keyBusy = false;
      if (ok) keyOpen = false;
      V.adKey = "";
      U.refreshPanel(true);
    });
  };
  /** Schlüssel prüfen; auch vom Code-Feld in den Einstellungen */
  Ad.enterKey = function (text) {
    return IM.Owner.unlock(text).then(function (ok) {
      U.toast(ok ? "👑 Hallo Chef! Du kannst jetzt auch bei anderen alles ändern" : "Der Schlüssel stimmt nicht", ok ? "success" : "warn");
      return ok;
    });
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

  // Unterwegs: Nummer -> { to, c }. Die Antwort sagt, ob es geklappt hat.
  var sent = {};
  var lastT = 0;
  function post(id, m) {
    var x = JSON.parse(JSON.stringify(m));
    x.n = Math.floor(Math.random() * 1e15);
    x.t = lastT = Math.max(Date.now(), lastT + 1);
    var body = JSON.stringify(x);
    var sig = IM.Owner.sign(IM.Net.selfId, id, body);
    if (!sig) return;
    sent[x.n] = { to: id, c: m.c, at: x.t };
    Object.keys(sent).forEach(function (n) {
      if (x.t - sent[n].at > 60000) delete sent[n];
    });
    IM.Net.sendAdmin(id, { b: body, s: sig });
  }
  function ask(id) {
    if (boss()) post(id, { c: "info", a: "", v: {} });
  }
  function ship(ids, name, cmd, arg) {
    var vals = {};
    (VALS[cmd] || []).forEach(function (id) {
      vals[id] = String(V[id]).slice(0, 40);
    });
    var m = { c: cmd, a: arg === null || arg === undefined ? "" : String(arg), v: vals };
    var P = world() ? world().player.p : null;
    if (cmd === "bring") {
      if (!P) return;
      m.p = [Math.round(P.x), Math.round(P.y + 1), Math.round(P.z)];
    }
    ids.forEach(function (id) {
      post(id, m);
    });
    U.toast("📨 An " + name + " geschickt", "success");
    U.play("purchase");
  }
  /** alle Knöpfe des Menüs: true = verschickt, false = hier ausführen */
  Ad.intercept = function (cmd, arg) {
    if (who === "me") return false;
    if (!boss() || !remoteOk(cmd)) return true;
    var name = whoName();
    // wer gemeint ist, steht schon jetzt fest – nicht erst nach der Rückfrage
    var ids = who === "all" ? peers().map(function (p) { return p.id; }) : [who];
    if (!takes(cmd, arg)) ship(ids, name, cmd, arg);
    else {
      U.confirm("Bei " + (who === "all" ? "ALLEN " + ids.length + " Spielern" : name) + " wirklich etwas wegnehmen oder zurücksetzen?", function () {
        ship(ids, name, cmd, arg);
      });
    }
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
    power: function (arg) {
      var p = String(arg).split(":");
      return C.Admin.Powers.some(function (x) { return x.Id === p[0]; }) ? G.admin.setPower(p[0], p[1] === "1") : [false, "Unbekannt"];
    },
    pass: function (arg) {
      var p = String(arg).split(":");
      return C.Shop.Passes.some(function (x) { return x.Id === p[0]; }) ? G.admin.setPass(p[0], p[1] === "1") : [false, "Unbekannt"];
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
  // Befehle vom Chef bekommen
  // ------------------------------------------------------------------
  var WINDOW = 600000; // so lange gilt eine Nachricht (Uhren gehen verschieden)
  var KEY_SEEN = "IdleMiner_AdmSeen";
  var KEY_UNDO = "IdleMiner_AdminUndo";
  function load(key) {
    try {
      var l = JSON.parse(root.localStorage.getItem(key) || "[]");
      return Array.isArray(l) ? l : [];
    } catch (e) {
      return [];
    }
  }
  function store(key, l) {
    try {
      root.localStorage.setItem(key, JSON.stringify(l));
      return true;
    } catch (e) {
      return false;
    }
  }
  // schon benutzte Nummern, auch nach dem Neuladen
  var seen = load(KEY_SEEN).filter(function (x) {
    return Array.isArray(x) && typeof x[0] === "number" && typeof x[1] === "number";
  });
  var rate = {};
  function busy() {
    return (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active()) || (IM.Play && IM.Play.mode && IM.Play.mode());
  }
  /** Sicherungen: [Konto, Spielstand]. Nur die vom gerade angemeldeten Konto gelten. */
  function account() {
    return (IM.Account && IM.Account.name) || "";
  }
  function saves() {
    return load(KEY_UNDO).filter(function (x) {
      return Array.isArray(x) && x[0] === account() && typeof x[1] === "string";
    });
  }
  function remember() {
    var l = saves();
    l.push([account(), G.serialize()]);
    l = l.slice(-3);
    // wenig Platz: lieber weniger Schritte als gar keiner
    while (l.length && !store(KEY_UNDO, l)) l.shift();
    return l.length > 0;
  }
  function undo() {
    var l = saves();
    var t = l.pop();
    if (!t) return [false, "Nichts zum Rückgängigmachen"];
    var r = G.importSave(t[1]);
    if (!r[0]) return r;
    store(KEY_UNDO, l);
    U.closePanel();
    U.resetView();
    return [true, "↩️ Dein alter Spielstand ist zurück"];
  }
  function wipe() {
    var name = G.data.PlayerName;
    G.resetSave();
    if (name) G.data.PlayerName = name;
    G.save();
    U.closePanel();
    U.resetView();
    return [true, "♻️ Neuer Spielstand"];
  }
  /** Was der Chef im Menü über mich sieht: nur Spielwerte */
  function report() {
    var d = G.data;
    var cd = IM.Combat && IM.Combat.data();
    var W = world();
    var ck = (IM.Fight && IM.Fight.cheat) || {};
    var on = function (o) {
      return Object.keys(o || {}).filter(function (k) { return o[k]; });
    };
    return {
      cash: F.money(d.Cash), gems: d.Gems, rb: d.Rebirths, lv: d.PlayerLevel, tro: cd ? cd.Trophies : 0, rat: cd ? cd.Rating : 0,
      pow: on(d.Powers), pas: on(d.Passes), ck: { god: !!ck.god, noCd: !!ck.noCd, hit: !!ck.hit },
      brg: !!(IM.Brawl && IM.Brawl.god), blade: IM.Brawl ? IM.Brawl.data().Blade : 0, zf: !!(IM.Zones && IM.Zones.free),
      tune: W ? { speed: W.tune.speed, jump: W.tune.jump, grav: W.tune.grav, size: W.tune.size, fly: !!W.tune.fly } : {},
      mgr: d.Managers.slice().sort(function (a, b) {
        return F.rarityIndex(b.Rarity) - F.rarityIndex(a.Rarity);
      }).slice(0, 150).map(function (m) {
        return [m.Id, m.Name, m.Rarity, m.Brainrot || "", m.Mutation || "", m.Area, m.AssignedTo ? 0 : 1];
      }),
    };
  }
  /** Bericht prüfen: Er kommt von einem fremden Gerät */
  function cleanInfo(x) {
    if (!x || typeof x !== "object") return null;
    var n = function (v) { return typeof v === "number" && isFinite(v) ? v : 0; };
    var t = function (v, l) { return typeof v === "string" ? v.slice(0, l) : ""; };
    var ids = function (l) { return Array.isArray(l) ? l.slice(0, 40).filter(function (k) { return typeof k === "string"; }) : []; };
    var ck = x.ck || {};
    var tu = x.tune || {};
    return {
      cash: esc(t(x.cash, 30)), gems: n(x.gems), rb: n(x.rb), lv: n(x.lv), tro: n(x.tro), rat: n(x.rat), pow: ids(x.pow), pas: ids(x.pas),
      ck: { god: ck.god === true, noCd: ck.noCd === true, hit: ck.hit === true }, brg: x.brg === true, blade: n(x.blade), zf: x.zf === true,
      tune: { speed: n(tu.speed), jump: n(tu.jump), grav: n(tu.grav), size: n(tu.size), fly: tu.fly === true },
      mgr: (Array.isArray(x.mgr) ? x.mgr.slice(0, 150) : []).filter(function (m) {
        return Array.isArray(m) && /^M\d{1,12}$/.test(m[0]);
      }).map(function (m) {
        return { Id: m[0], Name: t(m[1], 30), Rarity: t(m[2], 20), Brainrot: t(m[3], 40) || null, Mutation: t(m[4], 20) || null, Area: AREAS.some(function (a) { return a[0] === m[5]; }) ? m[5] : "Shaft", Rest: !!m[6] };
      }),
    };
  }
  var WHY = { busy: "ist gerade beschäftigt (Kampf, Film oder Spiel)", clock: "– die Uhr eines der beiden Geräte geht falsch", no: "– das ging dort nicht", space: "– dort ist kein Platz für die Sicherung, darum wurde nichts weggenommen" };
  /** Antwort auf einen meiner Befehle */
  Ad.onReply = function (from, m, peer) {
    var q = typeof m.n === "number" ? sent[m.n] : null;
    if (!q || q.to !== from) return;
    delete sent[m.n];
    if (q.c === "info") {
      var x = m.ok === 1 ? cleanInfo(m.i) : null;
      if (x) info[from] = x;
      if (who === from && U.panel === "admin") U.refreshPanel(true);
      return;
    }
    if (m.ok !== 1) U.toast("⚠️ " + peer.name + " " + (Object.prototype.hasOwnProperty.call(WHY, m.w) ? WHY[m.w] : WHY.no), "warn");
    else if (who === from) {
      clearTimeout(askT);
      askT = setTimeout(function () { ask(from); }, 250);
    }
  };
  var askT = 0;
  Ad.onMsg = function (from, m, peer) {
    if (!G.data || typeof m.b !== "string" || m.b.length > 1000 || typeof m.s !== "string") return;
    // Prüfen kostet Rechenzeit: höchstens 12 pro Sekunde und Spieler
    var t = Date.now();
    var q = rate[from] || (rate[from] = { t: t, n: 0 });
    if (t - q.t > 1000) {
      q.t = t;
      q.n = 0;
    }
    if (++q.n > 12 || !IM.Owner || !IM.Owner.verify(from, IM.Net.selfId, m.b, m.s)) return;
    var x;
    try {
      x = JSON.parse(m.b);
    } catch (e) {
      return;
    }
    if (!x || typeof x.c !== "string" || typeof x.a !== "string" || typeof x.n !== "number" || typeof x.t !== "number" || !x.v || typeof x.v !== "object") return;
    function reply(ok, why, i) {
      IM.Net.sendAdminReply(from, { n: x.n, ok: ok ? 1 : 0, w: why || "", i: i });
    }
    if (Math.abs(t - x.t) > WINDOW) return reply(false, "clock");
    // jede Nachricht nur einmal
    if (seen.some(function (y) { return y[0] === x.n; })) return;
    seen = seen.filter(function (y) {
      return Math.abs(t - y[1]) < 2 * WINDOW;
    });
    seen.push([x.n, x.t]);
    store(KEY_SEEN, seen);
    if (x.c === "info") return reply(true, "", report());
    if (LOCAL[x.c]) return reply(false, "no");
    var v = {};
    var ids = VALS[x.c] || [];
    exec = true;
    var fits = ids.every(function (id) {
      var y = x.v[id];
      v[id] = y;
      return typeof y === "string" && y.length <= 40 && (OPT[id] ? has(id, y) : id === "adCash" || /^\d{1,9}$/.test(y));
    });
    exec = false;
    if (!fits) return reply(false, "no");
    if (moves(x.c, x.a) && busy()) return reply(false, "busy");
    if (takes(x.c, x.a) && !remember()) return reply(false, "space");
    var r;
    var keep = {};
    // die eigene Auswahl kurz beiseitelegen
    ids.forEach(function (id) {
      keep[id] = V[id];
      V[id] = v[id];
    });
    exec = true;
    try {
      if (x.c === "bring") {
        if (!world() || !Array.isArray(x.p) || x.p.length !== 3 || !x.p.every(function (z) { return typeof z === "number" && isFinite(z) && Math.abs(z) < 6000; })) r = [false];
        else {
          U.closePanel();
          world().debug.teleport(x.p[0] + 3, x.p[1], x.p[2] + 3);
          r = [true, "🧲 Du wurdest geholt"];
        }
      } else if (x.c === "undo") r = undo();
      else if (x.c === "wipe") r = wipe();
      else if (x.c === "tune") r = setTune(x.a, 60);
      else r = U.adminCommand(x.c, x.a || undefined, true);
    } catch (e) {
      r = [false];
      if (root.console) root.console.error(e);
    } finally {
      exec = false;
      ids.forEach(function (id) {
        V[id] = keep[id];
      });
    }
    var ok = !!(r && r[0]);
    if (!ok && takes(x.c, x.a)) {
      // nichts passiert: die Sicherung wieder wegwerfen
      var l = saves();
      l.pop();
      store(KEY_UNDO, l);
    }
    if (ok) U.toast("👑 Admin " + peer.name + (r[1] ? ": " + r[1] : " hat etwas geändert"), "gold");
    reply(ok, ok ? "" : "no");
  };
  Ad._test = { CATS: CATS, post: post, info: info, takes: takes, LOCAL: LOCAL };
})(typeof window !== "undefined" ? window : globalThis);
