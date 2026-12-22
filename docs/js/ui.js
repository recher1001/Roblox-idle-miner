/*
  UI
  ==
  Oberfläche im Stil des Roblox-Spiels: HUD, Mine mit Animationen,
  Manager-Laufband, Menüs (Upgrades, Manager, Rebirth, Shop, Täglich,
  Pets, Menü, Admin), Popups und Meldungen.

  Alle Klicks laufen über data-action Attribute (ein einziger Listener).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var B = IM.BigNum;
  var C = IM.Config;
  var F = IM.Formulas;
  var G = IM.Game;
  var doc = root.document;

  var U = {};
  IM.UI = U;

  U.section = null; // null = immer der tiefste Abschnitt
  U.panel = null;
  U.ps = { upgKey: null, mgrTab: "All", mgrStation: null, mgrLimit: 60, exportCode: "" };
  U.buyAmount = 1;
  U.pointerDown = false;
  U.adminUnlocked = false;
  U.touch = false;

  function world() {
    var w = IM.World;
    return w && w.ok ? w : null;
  }

  // ------------------------------------------------------------------
  // Hilfen
  // ------------------------------------------------------------------
  function $(id) {
    return doc.getElementById(id);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(b) {
    return F.money(b);
  }
  function fmt(b) {
    return B.format(b);
  }
  function attr(action, arg, arg2, arg3) {
    var s = ' data-action="' + esc(action) + '"';
    if (arg !== undefined && arg !== null) s += ' data-arg="' + esc(arg) + '"';
    if (arg2 !== undefined && arg2 !== null) s += ' data-arg2="' + esc(arg2) + '"';
    if (arg3 !== undefined && arg3 !== null) s += ' data-arg3="' + esc(arg3) + '"';
    return s;
  }
  /** Für Nicht-Buttons (Ebenen, Karten): per Tastatur fokussierbar */
  function tap(action, arg, arg2) {
    return attr(action, arg, arg2) + ' tabindex="0" role="button"';
  }
  function btn(cls, label, action, arg, arg2, arg3, disabled) {
    return '<button class="btn ' + cls + '"' + attr(action, arg, arg2, arg3) + (disabled ? " disabled" : "") + ">" + label + "</button>";
  }
  function until(t) {
    return '<span data-until="' + t + '">' + F.formatDuration(t - G.now()) + "</span>";
  }
  function rarityColor(id) {
    return F.rarityDef(id).Color;
  }
  function areaName(area) {
    return G.AREA_NAMES[area] || area;
  }
  function stationShort(key) {
    var p = F.parseKey(key);
    if (p[0] === "Shaft") return "Ebene " + p[1];
    if (p[0] === "Elevator") return "Aufzug";
    if (p[0] === "Warehouse") return "Händler";
    return key;
  }

  // ------------------------------------------------------------------
  // Sound (WebAudio, ohne Dateien)
  // ------------------------------------------------------------------
  var audio = null;
  function ensureAudio() {
    if (audio) return audio;
    try {
      var Ctx = root.AudioContext || root.webkitAudioContext;
      if (Ctx) audio = new Ctx();
    } catch (e) {
      audio = null;
    }
    return audio;
  }
  var SOUNDS = {
    click: [[660, 0.05, "square", 0.04]],
    purchase: [[880, 0.07, "sine", 0.08], [1320, 0.09, "sine", 0.07]],
    coin: [[1200, 0.05, "triangle", 0.05], [1600, 0.07, "triangle", 0.04]],
    error: [[200, 0.12, "sawtooth", 0.05]],
    reveal: [[523, 0.1, "sine", 0.08], [659, 0.1, "sine", 0.08], [784, 0.16, "sine", 0.08]],
    rebirth: [[392, 0.12, "sine", 0.09], [523, 0.12, "sine", 0.09], [659, 0.12, "sine", 0.09], [1047, 0.3, "sine", 0.09]],
    alarm: [[880, 0.12, "square", 0.05], [660, 0.12, "square", 0.05], [880, 0.12, "square", 0.05]],
    levelup: [[523, 0.09, "triangle", 0.09], [659, 0.09, "triangle", 0.09], [784, 0.09, "triangle", 0.09], [1047, 0.12, "triangle", 0.09], [1319, 0.28, "sine", 0.08]],
    quest: [[784, 0.08, "sine", 0.08], [1175, 0.16, "sine", 0.08]],
    claim: [[988, 0.06, "triangle", 0.07], [1319, 0.06, "triangle", 0.07], [1568, 0.06, "triangle", 0.07], [2093, 0.18, "sine", 0.06]],
    chest: [[392, 0.08, "square", 0.04], [523, 0.08, "square", 0.04], [659, 0.14, "square", 0.04]],
    lucky: [[1568, 0.05, "sine", 0.06], [2093, 0.05, "sine", 0.06], [2637, 0.12, "sine", 0.05]],
  };
  var lastSound = {};
  function play(name) {
    if (!G.data || !G.data.Settings.Sound) return;
    var now = Date.now();
    if (lastSound[name] && now - lastSound[name] < 60) return;
    lastSound[name] = now;
    var ctx = audio;
    if (!ctx || ctx.state !== "running") return;
    try {
      var t = ctx.currentTime;
      (SOUNDS[name] || []).forEach(function (n) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = n[2];
        osc.frequency.value = n[0];
        gain.gain.setValueAtTime(n[3], t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + n[1] + 0.02);
        t += n[1] * 0.8;
      });
    } catch (e) {
      /* kein Ton - egal */
    }
  }
  U.play = play;
  U.ensureAudio = ensureAudio;
  U.SOUNDS = SOUNDS;

  // ------------------------------------------------------------------
  // Meldungen
  // ------------------------------------------------------------------
  // Meldungen warten, solange ein Fenster, ein Film oder ein Minispiel offen ist
  var held = [];
  var heldT = 0;
  U.calm = function () {
    if (popupOpen || (IM.Cinema && IM.Cinema.active && IM.Cinema.active())) return false;
    var m = IM.Play && IM.Play.mode && IM.Play.mode();
    return !(m && (m.id === "dig" || m.id === "dance"));
  };
  function hold(key, fn) {
    held = held.filter(function (h) {
      return h.key !== key;
    });
    held.push({ key: key, fn: fn });
    if (held.length > 4) held.shift();
    if (!heldT) heldT = setInterval(release, 350);
  }
  function release() {
    if (!U.calm()) return;
    var h = held.shift();
    if (h) h.fn();
    if (!held.length) {
      clearInterval(heldT);
      heldT = 0;
    }
  }
  U.toast = function (text, kind) {
    var box = $("toasts");
    if (!box) return;
    if (kind !== "warn" && !U.calm()) {
      hold(text, function () {
        U.toast(text, kind);
      });
      return;
    }
    // dieselbe Meldung nicht doppelt zeigen
    for (var i = box.children.length - 1; i >= 0; i--) if (box.children[i].textContent === text) box.removeChild(box.children[i]);
    var t = doc.createElement("div");
    t.className = "toast " + (kind || "info");
    t.textContent = text;
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () {
      t.classList.add("out");
      setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
      }, 450);
    }, kind === "gold" ? 5000 : 3200);
    if (kind === "warn") play("error");
    if (kind === "gold") play("reveal");
  };

  function result(r, successSound) {
    if (!r) return;
    if (r[0]) {
      if (r[1]) U.toast(r[1], "success");
      if (successSound) play(successSound);
    } else if (r[1]) {
      U.toast(r[1], "warn");
    }
  }

  U.floater = function (text, el, cls) {
    var layer = $("floaters");
    if (!layer || !el) return;
    var rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    var f = doc.createElement("div");
    f.className = "floater" + (cls ? " " + cls : "");
    f.textContent = text;
    f.style.left = rect.left + rect.width / 2 + (Math.random() * 30 - 15) + "px";
    f.style.top = rect.top + rect.height * 0.2 + "px";
    layer.appendChild(f);
    while (layer.children.length > 25) layer.removeChild(layer.firstChild);
    setTimeout(function () {
      if (f.parentNode) f.parentNode.removeChild(f);
    }, 1150);
  };

  U.floaterAt = function (text, x, y, cls) {
    var layer = $("floaters");
    if (!layer) return;
    var f = doc.createElement("div");
    f.className = "floater" + (cls ? " " + cls : "");
    f.textContent = text;
    f.style.left = x + (Math.random() * 30 - 15) + "px";
    f.style.top = y + "px";
    layer.appendChild(f);
    while (layer.children.length > 25) layer.removeChild(layer.firstChild);
    setTimeout(function () {
      if (f.parentNode) f.parentNode.removeChild(f);
    }, 1150);
  };

  /** Konfetti-Regen (rein optisch) */
  U.confetti = function (count, x, y) {
    var layer = $("floaters");
    if (!layer) return;
    count = Math.min(count || 40, 80);
    var w = root.innerWidth;
    var colors = ["#ffd23f", "#ff4f8b", "#3ec1ff", "#5cff7a", "#b26bff", "#ff8a3d", "#ffffff"];
    for (var i = 0; i < count; i++) {
      var c = doc.createElement("i");
      c.className = "confetti";
      var sx = typeof x === "number" ? x : Math.random() * w;
      var sy = typeof y === "number" ? y : -20;
      c.style.left = sx + "px";
      c.style.top = sy + "px";
      c.style.background = colors[i % colors.length];
      c.style.setProperty("--dx", (Math.random() * 2 - 1) * (typeof x === "number" ? 220 : 80) + "px");
      c.style.setProperty("--dy", (typeof y === "number" ? 160 : 420) + Math.random() * 300 + "px");
      c.style.setProperty("--rot", Math.random() * 900 - 450 + "deg");
      c.style.animationDuration = 1.1 + Math.random() * 0.9 + "s";
      layer.appendChild(c);
      (function (el) {
        setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 2100);
      })(c);
    }
  };

  var bannerTimer = null;
  U.banner = function (title, sub) {
    if (!U.calm()) {
      hold("b" + title, function () {
        U.banner(title, sub);
      });
      return;
    }
    var b = $("banner");
    b.innerHTML = esc(title) + (sub ? "<small>" + esc(sub) + "</small>" : "");
    b.hidden = false;
    // Animation neu starten
    b.style.animation = "none";
    void b.offsetWidth;
    b.style.animation = "";
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      b.hidden = true;
    }, 3200);
  };

  // ------------------------------------------------------------------
  // Popups (Warteschlange)
  // ------------------------------------------------------------------
  var popupQueue = [];
  var popupOpen = null;
  var confirmYes = null;

  function showNextPopup() {
    var layer = $("popupLayer");
    if (popupOpen || popupQueue.length === 0) {
      if (!popupOpen) {
        layer.classList.remove("has");
        doc.body.classList.remove("popped");
        layer.innerHTML = "";
      }
      return;
    }
    popupOpen = popupQueue.shift();
    layer.innerHTML = popupOpen.html;
    layer.classList.add("has");
    doc.body.classList.add("popped");
    if (popupOpen.sound) play(popupOpen.sound);
    if (popupOpen.onShow) {
      try {
        popupOpen.onShow(layer.firstElementChild, popupOpen);
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    }
  }

  U.popup = function (html, opts) {
    opts = opts || {};
    var item = { html: html, sound: opts.sound, kind: opts.kind || "", onShow: opts.onShow || null };
    if (opts.front) popupQueue.unshift(item);
    else popupQueue.push(item);
    showNextPopup();
  };

  U.popupIsOpen = function () {
    return !!popupOpen;
  };

  U.closePopup = function () {
    popupOpen = null;
    confirmYes = null;
    showNextPopup();
  };

  U.confirm = function (text, onYes, yesLabel) {
    confirmYes = null;
    U.popup(
      '<div class="popup"><h2>Sicher?</h2><p>' + esc(text) + '</p><div class="btns">' +
        btn("btn-red btn-big", esc(yesLabel || "Ja"), "confirmYes") +
        btn("btn-blue btn-big", "Abbrechen", "popupClose") +
        "</div></div>",
      { front: true }
    );
    // nach dem Anzeigen setzen (popup() kann ein anderes Popup schließen)
    confirmYes = onYes;
  };

  function managerPopup(m) {
    var r = F.rarityDef(m.Rarity);
    var br = F.brainrotDef(m.Brainrot);
    var mut = F.mutationDef(m.Mutation);
    var ab = C.Managers.Abilities[m.Ability];
    var big = !!br || F.rarityIndex(m.Rarity) >= F.rarityIndex("Legendary");
    var html = '<div class="popup reveal' + (big ? " big" : "") + '" style="--rc:' + r.Color + '">';
    html += "<h2>" + (br ? "🧠 BRAINROT!" : "👔 Neuer Manager!") + "</h2>";
    var w = world();
    var img = w && w.portrait ? w.portrait(m) : null;
    html += '<div class="face rv-face"><span class="rays"></span>' + (img ? '<img class="portrait" alt="" src="' + img + '">' : '<span class="rv-icon">' + F.managerIcon(m) + "</span>") + "</div>";
    if (mut) html += '<div><span class="tag" style="--rc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name.toUpperCase()) + " x" + mut.Mult + "</span></div>";
    html += '<h2 style="color:' + r.Color + '">' + esc(r.Name) + "</h2>";
    html += "<div>" + esc(m.Name) + " · " + areaName(m.Area) + "</div>";
    html += '<div class="note">' + (ab ? ab.Icon + " " + ab.Name + ": " + esc(F.abilityDescription(m)) : "") + "<br>⚡ Tempo x" + (F.passiveSpeed(m)).toFixed(2).replace(/\.?0+$/, "");
    if (br) html += "<br>🧠 +" + Math.round(br.Income * F.mutationMult(m.Mutation) * 100) + "% Einkommen (solange in der Basis)";
    html += "<br>" + (m.AssignedTo ? "📍 Arbeitet jetzt: " + stationShort(m.AssignedTo) : "📦 In der Reserve (Manager-Menü)") + "</div>";
    html += '<div class="btns">' + btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>";
    return html;
  }

  // ------------------------------------------------------------------
  // Spiel-Ereignisse
  // ------------------------------------------------------------------
  var saleAcc = null;
  var saleTimer = null;
  function flushSale() {
    saleTimer = null;
    if (saleAcc && !B.isZero(saleAcc)) {
      var w = world();
      var pt = w ? w.screenPos("Warehouse") : null;
      if (w) {
        if (pt) U.floaterAt("+" + money(saleAcc), pt.x, pt.y);
        else U.floater("+" + money(saleAcc), $("hudCash"));
      } else {
        U.floater("+" + money(saleAcc), $("shopBox"));
      }
      play("coin");
    }
    saleAcc = null;
  }

  // Kleine Szenen (cinema.js). Gibt true zurück, wenn die Szene läuft; after() kommt danach.
  function scene(name, important, args, after) {
    var Cn = IM.Cinema;
    if (!Cn || !world() || doc.hidden || doc.body.classList.contains("infight")) return false;
    if (!Cn.want(important)) return false;
    try {
      return !!Cn[name].apply(Cn, args.concat([after]));
    } catch (err) {
      if (root.console) root.console.error(err);
      Cn.stop();
      return false;
    }
  }
  U.scene = scene;
  var backWait = 0;
  function hatchList(h) {
    return h.Pets.slice()
      .sort(function (x, y) {
        return x.Chance - y.Chance;
      })
      .map(function (r) {
        var def = F.petDef(r.Pet);
        var rar = def ? F.petRarity(def.Rarity) : null;
        return { Id: r.Pet, Icon: def ? def.Icon : "🐾", Name: def ? def.Name : "Pet", Color: rar ? rar.Color : "#fff", RarityName: rar ? rar.Name : "" };
      });
  }

  U.onGame = function (kind, a, b) {
    var w3 = world();
    if (w3 && w3.onEffect) {
      try {
        if (kind === "effect") w3.onEffect(a, b);
        else if (kind === "reveal" || kind === "hatch") w3.onEffect(kind, a);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    if (kind === "effect" && a === "PlayerJoin") {
      U.toast("👋 " + esc((b && b.Name) || "Jemand") + " ist der Welt beigetreten!", "info");
      return;
    }
    if (kind === "effect" && a === "PlayerChat") {
      if (!w3) U.toast("💬 " + esc(b.Name) + ": " + esc(b.Text), "info");
      return;
    }
    if (kind === "notify") {
      U.toast(a, b);
    } else if (kind === "effect") {
      var p = b || {};
      if (a === "Sale") {
        saleAcc = saleAcc ? B.add(saleAcc, p.Amount) : p.Amount;
        if (!saleTimer) saleTimer = setTimeout(flushSale, 250);
      } else if (a === "Work") {
        play("click");
      } else if (a === "Purchase") {
        play("purchase");
      } else if (a === "Unlock") {
        play("reveal");
        U.section = null;
        U.mineSig = "";
        if (p.Index % 5 === 0) scene("level", false, [p.Index], null);
      } else if (a === "Gems") {
        U.floater("+" + p.Amount + " 💎", $("hudGems"), "gem");
      } else if (a === "Cash") {
        U.floater("+" + money(p.Amount), $("hudCash"));
        play("coin");
      } else if (a === "Rebirth") {
        U.section = null;
        U.mineSig = "";
var rebirthPop = function () {
          U.popup('<div class="popup" style="--rc:var(--gold)"><h2>⭐ REBIRTH!</h2><div class="face">⭐</div><p>Dein Einkommen ist jetzt dauerhaft <b>x' + esc(p.Multiplier) + "</b>!</p><p class=\"note\">Manager, Pets und Gems bleiben. Ebenen und Upgrades kosten mehr.</p><div class=\"btns\">" + btn("btn-gold btn-big", "Los geht's!", "popupClose") + "</div></div>", { sound: "rebirth", front: true });
        };
        if (!scene("rebirth", true, [p.Multiplier], rebirthPop)) rebirthPop();
      } else if (a === "Ability") {
        play("purchase");
      } else if (a === "Brainrot") {
        play("alarm");
      } else if (a === "Lucky") {
        var wl = world();
        var lp = wl ? wl.screenPos(p.Key) : null;
        var txt = "🍀 Glücksfund! +" + money(p.Amount);
        if (lp) U.floaterAt(txt, lp.x, lp.y - 30, "lucky");
        else U.floater(txt, $("hudCash"), "lucky");
        play("lucky");
      } else if (a === "LevelUp") {
        U.banner("⬆️ LEVEL " + p.Level + "!", "Einkommen dauerhaft +" + p.Bonus + "%" + (p.Gems ? " · +" + p.Gems + " 💎" : ""));
        U.confetti(60);
        play("levelup");
        var xb = $("xpBar");
        if (xb) {
          xb.classList.remove("pop");
          void xb.offsetWidth;
          xb.classList.add("pop");
        }
      } else if (a === "QuestDone") {
        play("quest");
        U.toast("✅ Aufgabe geschafft! Hol dir die Belohnung ab.", "success");
        questSig = "";
      } else if (a === "QuestClaim") {
        var qb = $("quests");
        U.floater("+" + money(p.Amount), qb || $("hudCash"));
        var r0 = qb ? qb.getBoundingClientRect() : null;
        U.confetti(30, r0 ? r0.left + r0.width / 2 : undefined, r0 ? r0.top + 20 : undefined);
        play("claim");
        questSig = "";
      } else if (a === "TourNext") {
        // gleich weiter zum nächsten Ort (nicht, wenn gerade etwas anderes offen ist)
        setTimeout(function () {
          var nq = IM.Progress.tourQuest();
          if (nq && !nq.Done && U.calm() && !(IM.Fight && IM.Fight.active())) U.ACTIONS.quest(nq.Id);
        }, 1500);
      } else if (a === "TourDone") {
        if (IM.Extra) IM.Extra.shards(25);
        G.save();
        U.popup('<div class="popup" style="--rc:#8a5aff"><h2>🧭 Entdecker-Tour geschafft!</h2><div class="face">🏝️</div><div class="big-number">+25 💠</div><p>Du kennst jetzt alle besonderen Orte. Mit den <b>Kristallsplittern</b> kannst du dir im <b>Kleiderschrank</b> etwas Schickes kaufen!</p><p class="note">Pfeile zu jedem Ort findest du unter 🎒 Extras → 🗺️ Orte.</p><div class="btns">' + btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>", { sound: "rebirth" });
        U.confetti(90);
      } else if (a === "TutorialDone") {
        var P2 = !!IM.Progress.tourQuest();
        U.popup('<div class="popup" style="--rc:var(--gold)"><h2>🎉 Anleitung geschafft!</h2><div class="face">🏆</div><p>Super gemacht! Ab jetzt hast du immer <b>3 Aufgaben</b> gleichzeitig.</p>' + (P2 ? '<p class="note">🧭 Und jetzt kommt die <b>Entdecker-Tour</b>: Himmelsinseln 🏝️, Kleiderschrank 👕, Tanzfläche 🪩 und Goldader 🌟 – mit Kristallsplittern 💠 als Belohnung!</p>' : '<p class="note">Sammle XP für <b>Level-Ups</b>, suche <b>Schatztruhen</b> 🎁 und kaufe seltene <b>Manager</b>!</p>') + '<div class="btns">' + (P2 ? btn("btn-gold btn-big", "🧭 Zeig mir den Weg!", "tourGo") : "") + btn("btn-green btn-big", "Weiter geht's!", "popupClose") + "</div></div>", { sound: "rebirth" });
        U.confetti(70);
      } else if (a === "ChestSpawn") {
        play("chest");
        if (!doc.body.classList.contains("infight")) U.toast("🎁 Eine " + p.Name + " ist erschienen" + (world() ? " – folge dem Lichtstrahl!" : "! Tippe oben auf sie."), "gold");
      } else if (a === "ChestOpen") {
        play("claim");
        var boostTxt = p.Boost ? (p.Boost === "Cash" ? "💰 2x Geld" : "⚡ 2x Tempo") + " für " + F.formatDuration(p.BoostSeconds) : "";
        if (p.Kind === "Wood") {
          U.banner("🎁 " + p.Name + "!", "+" + money(p.Amount));
          U.confetti(25);
        } else {
          var chestCard = function () {
            U.popup('<div class="popup" style="--rc:' + (p.Kind === "Diamond" ? "rgb(110,230,255)" : "var(--gold)") + '"><h2>🎁 ' + esc(p.Name) + "!</h2><div class=\"face\">" + (p.Kind === "Diamond" ? "💎" : "💰") + '</div><div class="big-number">+' + esc(money(p.Amount)) + "</div>" + (p.Gems ? "<p>+" + p.Gems + " 💎 Gems</p>" : "") + (boostTxt ? "<p>" + esc(boostTxt) + "</p>" : "") + '<div class="btns">' + btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>", { sound: "reveal" });
            U.confetti(70);
          };
          var ck = IM.Progress.chestKind(p.Kind);
          if (!scene("chest", p.Kind === "Diamond", [p.Kind, ck ? ck.Color : "#ffd34a", money(p.Amount), p.Name], chestCard)) chestCard();
        }
        U.floater("+" + money(p.Amount), $("hudCash"));
      } else if (a === "ChestGone") {
        U.toast("Die Schatztruhe ist verschwunden… die nächste kommt bald!", "info");
      }
    } else if (kind === "reveal") {
      var bigR = !!a.Brainrot || F.rarityIndex(a.Rarity) >= F.rarityIndex("Legendary");
      var showCard = function () {
        U.popup(managerPopup(a), {
        sound: bigR ? "rebirth" : "reveal",
        onShow: function (el) {
          if (bigR) {
            setTimeout(function () {
              if (el && el.isConnected) U.confetti(70);
            }, 900);
          }
        },
        });
      };
      var first = !bigR && a.Name && G.data.Managers.length === 1 && G.data.Rebirths === 0 && IM.Progress.inTutorial();
      if (first ? !scene("hire", false, [a], showCard) : !bigR || !scene("reveal", true, [a], showCard)) showCard();
    } else if (kind === "hatch") {
      var rare = 1;
      a.Pets.forEach(function (r) {
        if (r.Chance < rare) rare = r.Chance;
      });
      var eggD = F.eggDef(a.EggId);
      // Die große Szene für die ersten Eier und für alles Seltene, sonst die schnelle Fassung
      var bigEgg = rare <= 0.2 || G.data.EggsOpened <= 5;
      var eggDone = function () {
        U.popup(hatchPopup(a), {
          onShow: function (el) {
            hatchAnim(a)(el);
            if (hatchSkip) hatchSkip();
          },
        });
      };
      if (!bigEgg || !scene("hatch", rare <= 0.05, [eggD ? eggD.Color : "#ffffff", null, hatchList(a)], eggDone)) U.popup(hatchPopup(a), { onShow: hatchAnim(a) });
    } else if (kind === "offline") {
      var backCard = function () {
        // zusammengerechneter Betrag, falls inzwischen mehr dazukam
        if (G.offline) U.popup(offlinePopup(G.offline), { sound: "coin", front: true, kind: "offline" });
      };
      if (a.Seconds < 600 || !world() || !IM.Cinema.want(false)) backCard();
      else if (!backWait) {
        // erst nach Anmeldung, Startbildschirm und offenen Fenstern
        backWait = setInterval(function () {
          if (G.offline && (!U.started || doc.hidden || IM.Cinema.active() || U.popupIsOpen() || doc.body.classList.contains("infight"))) return;
          clearInterval(backWait);
          backWait = 0;
          if (!G.offline) return;
          if (!scene("back", false, [money(G.offline.Amount), F.formatDuration(G.offline.Seconds)], backCard)) backCard();
        }, 400);
      }
    } else if (kind === "serverEvent") {
      if (a.Started) {
        U.banner("🔥 " + a.Name, a.Description);
        play("alarm");
      } else {
        U.toast("Event vorbei: " + a.Name, "info");
      }
    }
  };

  function offlinePopup(o) {
    var canDouble = G.data.Gems >= C.Offline.DoubleGemCost;
    return (
      '<div class="popup" style="--rc:var(--gold)"><h2>⏰ Willkommen zurück!</h2><div class="face">💰</div>' +
      "<p>Du warst " + esc(F.formatDuration(o.Seconds)) + " weg. Deine Manager haben verdient:</p>" +
      '<div class="big-number">' + esc(money(o.Amount)) + "</div>" +
      (o.Capped ? '<p class="note">Maximal ' + F.offlineCapSeconds(G.data.Passes) / 3600 + " Stunden werden gezählt.</p>" : "") +
      '<div class="btns">' +
      btn("btn-green btn-big", "Einsammeln", "offlineClaim", "0") +
      btn("btn-purple btn-big", "x2 für " + C.Offline.DoubleGemCost + " 💎", "offlineClaim", "1", null, null, !canDouble) +
      "</div></div>"
    );
  }

  function hatchPopup(h) {
    var egg = F.eggDef(h.EggId);
    var eggIcon = egg ? egg.Icon : "🥚";
    var html = '<div class="popup hatch"><h2>' + (egg ? eggIcon + " " + esc(egg.Name) : "🥚") + "</h2>";
    // Phase 1: Eier wackeln
    html += '<div class="hatch-stage" data-action="hatchSkip">';
    h.Pets.forEach(function (r, i) {
      html += '<span class="egg-big" style="animation-delay:' + i * 0.08 + 's">' + eggIcon + "</span>";
    });
    html += '<div class="hatch-tip">' + (U.touch ? "Tippen" : "Klicken") + " zum Überspringen</div></div>";
    // Phase 2: Ergebnis
    html += '<div class="hatch-result" hidden><div class="hatch-row">';
    h.Pets.forEach(function (r, i) {
      var def = F.petDef(r.Pet);
      if (!def) return;
      var rar = F.petRarity(def.Rarity);
      html +=
        '<div class="pet hatch-pet" style="--rc:' + rar.Color + ";animation-delay:" + i * 0.15 + 's"><span class="rays"></span><div class="pi">' + def.Icon + "</div>" + esc(def.Name) +
        '<br><span style="color:' + rar.Color + '">' + esc(rar.Name) + "</span><br>" + F.formatPetMultiplier(def.Multiplier) + " · " + F.formatChance(r.Chance) + (r.Equipped ? "<br>✅ ausgerüstet" : "") + "</div>";
    });
    html += '</div><div class="btns">' + btn("btn-green btn-big", "Super!", "popupClose") + (egg ? btn("btn-gold btn-big", eggIcon + " Nochmal", "eggAgain", egg.Id, String(h.Pets.length || 1)) : "") + "</div></div></div>";
    return html;
  }

  /** Ablauf: wackeln -> knacken -> Pets erscheinen */
  var hatchSkip = null;
  function hatchAnim(h) {
    return function (el) {
      if (!el) return;
      var best = 1;
      h.Pets.forEach(function (r) {
        if (r.Chance < best) best = r.Chance;
      });
      var done = false;
      var timers = [];
      function reveal() {
        if (done || !el.isConnected) return;
        done = true;
        timers.forEach(clearTimeout);
        hatchSkip = null;
        var stage = el.querySelector(".hatch-stage");
        var res = el.querySelector(".hatch-result");
        if (stage) stage.hidden = true;
        if (res) res.hidden = false;
        el.classList.add("flash");
        play(best <= 0.05 ? "rebirth" : "reveal");
        if (best <= 0.2) U.confetti(best <= 0.05 ? 80 : 40);
      }
      hatchSkip = reveal;
      [350, 800, 1200].forEach(function (t) {
        timers.push(setTimeout(function () {
          if (!done && el.isConnected) play("click");
        }, t));
      });
      timers.push(setTimeout(function () {
        var stage = el.querySelector(".hatch-stage");
        if (stage && !done) stage.classList.add("crack");
        play("chest");
      }, 1500));
      timers.push(setTimeout(reveal, 1850));
    };
  }

  // ------------------------------------------------------------------
  // HUD
  // ------------------------------------------------------------------
  var chipCache = "";
  function setTextIf(el, t) {
    if (el && el.textContent !== t) el.textContent = t;
  }

  // ------------------------------------------------------------------
  // Aufgaben & Anleitung
  // ------------------------------------------------------------------
  var questSig = "";
  function renderQuests() {
    var P = IM.Progress;
    var box = $("quests");
    if (!P || !box) return;
    var d = G.data;
    var tut = P.inTutorial();
    // In der Anleitung zeigt nur das Holzschild unten den nächsten Schritt.
    // Danach: eine Aufgabe, die anderen klappen beim Antippen auf.
    var open = !!U.ps.questsOpen;
    var ready = d.Quests.filter(function (q) {
      return q.Done;
    }).length;
    var list = d.Quests.slice().sort(function (x, y) {
      return (y.Done ? 2 : y.Tour ? 1.5 : P.questProgress(y).ratio) - (x.Done ? 2 : x.Tour ? 1.5 : P.questProgress(x).ratio);
    });
    if (!open) list = list.slice(0, 1);
    if (box.hidden !== tut) box.hidden = tut;
    var html = '<button class="q-head" data-action="questsOpen">📋 Aufgaben' + (ready ? ' <i class="q-n">' + ready + "</i>" : "") + "<em>" + (open ? "▴" : "▾") + "</em></button>";
    list.forEach(function (q) {
      var pr = P.questProgress(q);
      var t = P.TYPES[q.Type] || { Icon: "📋" };
      var pct = Math.round(pr.ratio * 100);
      html +=
        '<button class="q' + (q.Done ? " done" : "") + (q.Tour ? " tour" : "") + '" data-action="quest" data-arg="' + esc(q.Id) + '">' +
        '<span class="q-ic">' + (q.Done ? "🎁" : t.Icon) + "</span>" +
        '<span class="q-body"><span class="q-t">' + esc(U.touch ? P.questText(q).replace(/\bKlicke\b/g, "Tippe") : P.questText(q)) + "</span>" +
        '<span class="q-bar"><span style="width:' + pct + '%"></span></span>' +
        '<span class="q-p">' + (q.Done ? "Abholen!" : esc(pr.text)) + (q.Gems ? " · 💎" + q.Gems : "") + (q.Sh ? " · 💠" + q.Sh : "") + "</span></span></button>";
    });
    if (html !== questSig) {
      questSig = html;
      box.innerHTML = html;
    }
    // Anleitungs-Hinweis und Knopf-Hervorhebung
    var g = P.currentGuide();
    var gEl = $("guide");
    var hint = g && P.inTutorial() ? g.hint : "";
    if (hint && !U.touch) hint = hint.replace(/\bTippe\b/g, "Klicke").replace(/\bTipp\b/g, "Klick");
    if (gEl) {
      var tq = tut ? d.Quests[0] : null;
      var gh = "";
      if (tq && tq.Done) gh = '<b class="g-t">🎁 Geschafft! ' + (U.touch ? "Tippe hier" : "Klicke hier") + " für deine Belohnung</b>";
      else if (tq && hint) {
        var gp = P.questProgress(tq);
        gh = '<b class="g-t">👉 ' + esc(hint) + '</b><span class="g-row"><span class="g-bar"><i style="width:' + Math.round(gp.ratio * 100) + '%"></i></span><em>' + esc(gp.text) + "</em></span>";
      }
      if (gh && gEl.getAttribute("data-sig") !== gh) {
        gEl.innerHTML = gh + '<small class="g-step">' + Math.min((d.TutorialStep || 0) + 1, P.tutorialLength) + "/" + P.tutorialLength + "</small>";
        gEl.setAttribute("data-sig", gh);
      }
      gEl.classList.toggle("done", !!(tq && tq.Done));
      if (gEl.hidden !== !gh) gEl.hidden = !gh;
    }
    unlockButtons(tut);
    var glow = g && g.kind === "button" && P.inTutorial() ? g.button : "";
    doc.querySelectorAll(".guide-glow").forEach(function (el) {
      if (el.getAttribute("data-guide") !== glow) {
        el.classList.remove("guide-glow");
        el.removeAttribute("data-guide");
      }
    });
    if (glow) {
      var target = glow === "boost" ? doc.querySelector('[data-action="boostAll"]') : doc.querySelector('.sidebar [data-action="panel"][data-arg="' + glow + '"]');
      if (target && !target.classList.contains("guide-glow")) {
        target.classList.add("guide-glow");
        target.setAttribute("data-guide", glow);
      }
    }
    var w = world();
    if (w && w.setGuide) w.setGuide(g);
  }
  U.renderQuests = renderQuests;

  // Am Anfang nur die Knöpfe, die man schon braucht. Der Rest kommt Schritt für Schritt dazu.
  var shown = null;
  function unlockButtons(tut) {
    var d = G.data;
    var lv = d.PlayerLevel || 1;
    var all = !tut || d.Rebirths > 0 || U.adminUnlocked;
    var have = d.Managers.length > 0;
    var want = {
      managers: all || have,
      shop: all || lv >= 3,
      pets: all || lv >= 3 || d.Pets.length > 0,
      duel: all || lv >= 2,
      daily: all || lv >= 2,
      rebirth: all || lv >= 5,
      extras: all || lv >= 2,
    };
    var first = !shown;
    if (first) shown = {};
    Object.keys(want).forEach(function (k) {
      var on = want[k];
      if (shown[k] === on) return;
      shown[k] = on;
      var el = doc.querySelector('.sidebar [data-action="panel"][data-arg="' + k + '"]');
      if (!el) return;
      el.hidden = !on;
      if (on && !first) {
        el.classList.remove("mb-new");
        void el.offsetWidth;
        el.classList.add("mb-new");
        play("levelup");
      }
    });
    var set = function (el, on) {
      if (el && el.hidden !== !on) {
        el.hidden = !on;
        layoutSig = "";
      }
    };
    set(doc.querySelector(".btn-boost"), have);
    set($("mineViewBtn"), all || d.Shafts.length > 1 || lv >= 2);
    set($("chatBtn"), !!(IM.Net && (IM.Net.count() > 0 || (world() && lv >= 2))));
  }

  // Querformat erzwingen (Handy/iPad hochkant -> Hinweis)
  function checkOrientation() {
    var el = $("rotate");
    if (!el) return;
    var portrait = root.innerHeight > root.innerWidth * 1.05;
    var show = !!U.touch && portrait;
    if (el.hidden === show) el.hidden = !show;
    doc.body.classList.toggle("portrait-block", show);
  }
  U.checkOrientation = checkOrientation;

  function updateHud() {
    var d = G.data;
    var now = G.now();
    $("hudCash").textContent = money(d.Cash);
    $("hudIncome").textContent = "+" + money(G.income()) + "/s";
    $("hudGems").textContent = "💎 " + fmt(B.new(d.Gems));
    $("hudRebirth").textContent = "⭐ x" + fmt(F.rebirthMultiplier(d.Rebirths));
    var need = F.xpNeeded(d.PlayerLevel);
    setTextIf($("xpLv"), "Lv " + d.PlayerLevel);
    setTextIf($("xpTxt"), fmt(B.new(d.Xp)) + " / " + fmt(B.new(need)) + " XP");
    var ob = $("onlineBtn");
    if (ob && IM.Net && IM.Net.count) setTextIf(ob, "👥 " + (IM.Net.count() + 1));
    var xf = $("xpFill");
    if (xf) xf.style.width = Math.min(100, (d.Xp / need) * 100).toFixed(1) + "%";
    var chips = "";
    function chip(text, color) {
      chips += '<span class="chip" style="background:' + color + '">' + esc(text) + "</span>";
    }
    if (G.event && G.event.EndsAt > now) chip("🔥 " + G.event.Name + " " + F.formatDuration(G.event.EndsAt - now), "var(--orange)");
    if (F.isBoostActive(d, "Cash", now)) chip("💰 2x Geld " + F.formatDuration(d.Boosts.Cash - now), "rgb(20,170,70)");
    if (F.isBoostActive(d, "Speed", now)) chip("⚡ 2x Tempo " + F.formatDuration(d.Boosts.Speed - now), "var(--blue)");
    var luck = G.luck();
    if (luck > 1) chip("🍀 " + luck + "x Glück " + F.formatDuration(d.Luck.Until - now), "rgb(20,170,70)");
    C.Admin.Powers.forEach(function (p) {
      if (F.hasPower(d, p.Id)) chip(p.Icon + " " + p.Name, "var(--purple)");
    });
    C.Shop.Passes.forEach(function (p) {
      if (d.Passes[p.Id]) chip(p.Icon + " " + p.Name, "var(--pink)");
    });
    if (G.chest && !world()) {
      var ck = IM.Progress.chestKind(G.chest.Kind);
      if (ck) chips += '<button class="chip chip-chest" data-action="chest" style="background:' + ck.Color + '">🎁 ' + esc(ck.Name) + " öffnen! " + F.formatDuration(G.chest.Until - now) + "</button>";
    }
    if (IM.Raid && IM.Raid.partyMult) {
      var pm = IM.Raid.partyMult();
      if (pm > 1) chip("🤝 Freunde-Bonus +" + Math.round((pm - 1) * 100) + " %", "rgb(20,150,120)");
      var shl = IM.Raid.shieldLeft();
      if (shl > 0) chip("🛡️ Schutz " + F.formatDuration(Math.ceil(shl)), "var(--blue)");
    }
    var wc = world() && IM.Sky ? IM.Sky.chip() : null;
    if (wc) chip(wc, "rgb(70,96,190)");
    if (IM.Boss && IM.Boss.chip && !(IM.Fight && IM.Fight.active())) chips = IM.Boss.chip() + chips;
    if (IM.Meteor && !(IM.Fight && IM.Fight.active())) {
      // immer nur ein großes Ereignis auf einmal anzeigen
      var mc = IM.Meteor.chip();
      if (mc) chips = mc + chips.replace(/<(button|span) class="chip chip-boss.*?<\/\1>/, "");
    }
    if (IM.Fun && IM.Fun.chip && !(IM.Fight && IM.Fight.active()) && chips.indexOf("chip-boss") < 0) chips = IM.Fun.chip() + chips;
    if (IM.Show && !(IM.Fight && IM.Fight.active())) chips = IM.Show.chip() + chips;
    if (chips !== chipCache) {
      chipCache = chips;
      $("hudChips").innerHTML = chips;
      hudBottom();
    }
    $("dotRebirth").hidden = F.rebirthPointsAvailable(d) <= 0;
    $("dotDaily").hidden = !F.dailyAvailable(d, now);
    $("adminBtn").hidden = !U.adminUnlocked;
  }

  // ------------------------------------------------------------------
  // Mine
  // ------------------------------------------------------------------
  U.mineSig = "";
  var mineRefs = null;

  function deepestSection() {
    return F.sectionOf(Math.max(G.data.Shafts.length, 1));
  }
  function currentSection() {
    var deep = deepestSection();
    if (U.section === null || U.section > deep || U.section < 1) return deep;
    return U.section;
  }

  function badgeHtml(key) {
    var m = F.managerFor(G.data, key);
    if (!m) return '<span class="mgr-badge empty"' + tap("mgrStation", key) + ">➕ Manager</span>";
    var r = F.rarityDef(m.Rarity);
    var mut = F.mutationDef(m.Mutation);
    var active = m.ActiveUntil > G.now();
    return (
      '<span class="mgr-badge' + (active ? " active" : "") + '" style="--rc:' + r.Color + '"' + tap("mgrStation", key) + ">" +
      F.managerIcon(m) + (mut ? mut.Icon : "") + " " + esc(r.Name) + (active ? " ⚡" : "") + "</span>"
    );
  }

  U.currentSection = currentSection;
  U.deepestSection = deepestSection;
  U.h = { esc: esc, btn: btn, tap: tap, attr: attr, money: money, fmt: fmt, badgeHtml: badgeHtml, areaName: areaName };

  function buildMine() {
    var d = G.data;
    var sec = currentSection();
    var size = C.ShaftGen.SectionSize;
    var first = (sec - 1) * size + 1;
    var last = Math.min(d.Shafts.length, sec * size);
    var html = "";
    // Oberfläche
    html += '<div class="surface">';
    html += '<span class="cloud" style="top:8px;animation-delay:-12s">☁️</span><span class="cloud" style="top:30px;animation-delay:-41s">☁️</span><span class="sun">☀️</span>';
    html += '<div class="elev-top"' + tap("work", "Elevator") + ' id="elevTop"><div class="tap-hint" id="hint-Elevator" hidden>👆 Aufzug!</div><div class="big">🛗</div><div>Aufzugslager</div><div id="elevStock">0</div></div>';
    html += '<div class="road" id="road"></div>';
    html += '<div class="walker" id="walker">🛒</div>';
    html += '<div class="shop"' + tap("work", "Warehouse") + ' id="shopBox"><div class="tap-hint" id="hint-Warehouse" hidden>👆 Verkaufen!</div><div class="big">🏪</div><div>Händler</div><div id="whInfo"></div></div>';
    html += "</div>";
    html += '<div class="surface-bar">';
    html += '<div class="sb-group"><span class="sb-label">🛗 Aufzug</span><span id="badge-Elevator">' + badgeHtml("Elevator") + "</span>" + btn("btn-small btn-gold", "⬆️ Lv " + F.level(d.Elevator, "Capacity"), "upg", "Elevator") + "</div>";
    html += '<div class="sb-group"><span class="sb-label">🏪 Händler</span><span id="badge-Warehouse">' + badgeHtml("Warehouse") + "</span>" + btn("btn-small btn-gold", "⬆️ Lv " + F.level(d.Warehouse, "Capacity"), "upg", "Warehouse") + "</div>";
    html += "</div>";
    // Grube
    html += '<div class="ground" id="ground">';
    html += '<div class="elev-col"><div class="cabin" id="cabin"' + tap("work", "Elevator") + '><span class="big">🛗</span><span id="cabinLoad"></span></div></div>';
    for (var i = first; i <= last; i++) {
      var key = F.shaftKey(i);
      var def = F.shaftDef(i);
      html += '<div class="row" id="row-' + i + '">';
      html += "<div></div>";
      html += '<div class="tunnel"' + tap("work", key) + ' aria-label="Ebene ' + i + ' abbauen (Taste ' + ((i - first + 1) % 10) + ')"' + ' style="--ore:' + def.OreColor + ";background-color:" + def.RockColor + '">';
      html += '<div class="crate"><div class="big">🪨</div><span id="stock-' + i + '"></span></div>';
      html += '<div class="miner" id="miner-' + i + '">👷</div>';
      html += '<div class="tap-hint" id="hint-' + i + '" hidden>👆 Tippen!</div>';
      html += '<div class="prog"><i id="prog-' + i + '"></i></div>';
      html += "</div>";
      html += '<div class="info"><div class="info-title">Ebene ' + i + " · " + esc(def.Name) + "</div>";
      html += '<div class="info-sub" id="sub-' + i + '"></div>';
      html += '<div class="info-btns">' + btn("btn-small btn-gold", "⬆️ Lv <span id=\"lv-" + i + '"></span>', "upg", key) + '<span id="badge-' + key + '">' + badgeHtml(key) + "</span></div>";
      html += "</div></div>";
    }
    var next = d.Shafts.length + 1;
    if (sec === deepestSection() && next <= C.ShaftCount) {
      var nd = F.shaftDef(next);
      html += '<div class="unlock-row"><span>🔒 Ebene ' + next + ": " + esc(nd.Name) + "</span>" + '<button class="btn btn-green" id="unlockBtn"' + attr("unlock") + ">⛏️ Freischalten</button></div>";
    }
    html += "</div>";
    $("mine").innerHTML = html;
    mineRefs = { first: first, last: last, badges: {} };
    $("secLabel").textContent = "Ebenen " + first + "-" + Math.max(first, last) + " · Abschnitt " + sec + "/" + deepestSection();
    $("secPrev").disabled = sec <= 1;
    $("secNext").disabled = sec >= deepestSection();
    $("sectionNav").hidden = deepestSection() <= 1;
  }

  function cycleProgress(key, now) {
    var c = G.cycles[key];
    if (!c || !c.Running) return -1;
    var len = c.End - c.Start;
    if (len <= 0) return 1;
    return F.clamp((now - c.Start) / len, 0, 1);
  }

  function setHint(id, show, text, full) {
    var h = $(id);
    if (!h) return;
    if (h.hidden === show) h.hidden = !show;
    if (show && text && h.textContent !== text) h.textContent = text;
    if (h.classList.contains("full-hint") !== !!full) h.classList.toggle("full-hint", !!full);
  }

  function updateMineAnim() {
    if (!mineRefs) return;
    var d = G.data;
    var now = G.now();
    // Schächte
    for (var i = mineRefs.first; i <= mineRefs.last; i++) {
      var key = F.shaftKey(i);
      var miner = $("miner-" + i);
      if (!miner) continue;
      var tunnel = miner.parentNode;
      var w = tunnel.clientWidth;
      var x0 = 56;
      var x1 = Math.max(x0, w - 46 - 44);
      var p = cycleProgress(key, now);
      var x = x0;
      var face = "👷";
      var flip = false;
      if (p >= 0) {
        if (p < 0.35) {
          x = x0 + (x1 - x0) * (p / 0.35);
          flip = true;
        } else if (p < 0.65) {
          x = x1;
          face = "⛏️";
        } else {
          x = x1 - (x1 - x0) * ((p - 0.65) / 0.35);
        }
      }
      miner.style.transform = "translateX(" + x + "px)" + (flip ? " scaleX(-1)" : "");
      if (miner.textContent !== face) miner.textContent = face;
      var dig = face === "⛏️";
      if (miner.classList.contains("dig") !== dig) miner.classList.toggle("dig", dig);
      var bar = $("prog-" + i);
      if (bar) bar.style.width = (p >= 0 ? p * 100 : 0) + "%";
    }
    // Aufzug
    var cabin = $("cabin");
    if (cabin) {
      var ep = cycleProgress("Elevator", now);
      var lastRow = $("row-" + mineRefs.last);
      var maxY = lastRow ? lastRow.offsetTop + (lastRow.offsetHeight - cabin.offsetHeight) / 2 : 0;
      var depth = ep < 0 ? 0 : ep < 0.5 ? ep * 2 : (1 - ep) * 2;
      cabin.style.transform = "translateY(" + Math.max(4, depth * maxY) + "px)";
    }
    // Transporter
    var walker = $("walker");
    var road = $("road");
    if (walker && road) {
      var wp = cycleProgress("Warehouse", now);
      var r0 = road.offsetLeft;
      var r1 = road.offsetLeft + road.offsetWidth - 40;
      var wx = r0;
      var wflip = false;
      if (wp >= 0) {
        if (wp < 0.5) {
          wx = r0 + (r1 - r0) * (wp * 2);
          wflip = true;
        } else {
          wx = r1 - (r1 - r0) * ((wp - 0.5) * 2);
        }
      }
      walker.style.transform = "translateX(" + wx + "px)" + (wflip ? " scaleX(-1)" : "");
    }
  }

  function updateMineTexts() {
    if (!mineRefs) return;
    var d = G.data;
    var ctx = G.context();
    for (var i = mineRefs.first; i <= mineRefs.last; i++) {
      var key = F.shaftKey(i);
      var st = d.Shafts[i - 1];
      if (!st) continue;
      var cap = F.shaftCapacity(d, i);
      var stock = $("stock-" + i);
      if (stock) stock.textContent = fmt(st.Stock);
      var sub = $("sub-" + i);
      if (sub) sub.textContent = "📦 " + fmt(st.Stock) + " / " + fmt(cap) + " · ⏱ " + F.shaftDuration(d, i, ctx).toFixed(1) + "s · " + money(F.shaftYield(d, i, ctx));
      var lv = $("lv-" + i);
      if (lv) lv.textContent = String(F.level(st, "Value"));
      var running = G.cycles[key] && G.cycles[key].Running;
      var hasMgr = !!F.managerFor(d, key);
      var full = B.gte(st.Stock, cap);
      setHint("hint-" + i, !running && (full || !hasMgr), full ? "📦 Voll!" : "👆 Tippen!", full);
    }
    // Aufzug / Händler
    var es = $("elevStock");
    if (es) es.textContent = "📦 " + fmt(d.Elevator.Stock);
    var cl = $("cabinLoad");
    if (cl) cl.textContent = fmt(F.elevatorLoad(d, ctx));
    var wh = $("whInfo");
    if (wh) wh.textContent = "x" + F.sellPriceMultiplier(d).toFixed(2) + " Preis";
    var eRun = G.cycles.Elevator && G.cycles.Elevator.Running;
    var wRun = G.cycles.Warehouse && G.cycles.Warehouse.Running;
    setHint("hint-Elevator", !eRun && !F.managerFor(d, "Elevator") && !B.isZero(G.totalShaftStock()), "👆 Aufzug!");
    setHint("hint-Warehouse", !wRun && !F.managerFor(d, "Warehouse") && !B.isZero(d.Elevator.Stock), "👆 Verkaufen!");
    // Manager-Abzeichen
    var keys = ["Elevator", "Warehouse"];
    for (var j = mineRefs.first; j <= mineRefs.last; j++) keys.push(F.shaftKey(j));
    keys.forEach(function (k) {
      var holder = $("badge-" + k);
      if (!holder) return;
      var h = badgeHtml(k);
      if (mineRefs.badges[k] !== h) {
        mineRefs.badges[k] = h;
        holder.innerHTML = h;
      }
    });
    // Freischalten
    var ub = $("unlockBtn");
    if (ub) {
      var cost = F.nextShaftCost(d);
      if (cost) {
        var label = "⛏️ Freischalten " + money(cost);
        if (ub.textContent !== label) ub.textContent = label;
        ub.disabled = B.lt(d.Cash, cost);
      }
    }
  }

  function mineSignature() {
    var d = G.data;
    return currentSection() + "|" + d.Shafts.length + "|" + d.Rebirths + "|" + F.level(d.Elevator, "Capacity") + "|" + F.level(d.Warehouse, "Capacity");
  }

  // ------------------------------------------------------------------
  // Laufband
  // ------------------------------------------------------------------
  var beltEls = {};
  function marketCardHtml(e) {
    var r = F.rarityDef(e.Rarity);
    var br = F.brainrotDef(e.Brainrot);
    var mut = F.mutationDef(e.Mutation);
    var html = "";
    if (mut) html += '<span class="mk-mut" style="--mc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name.toUpperCase()) + " x" + mut.Mult + "</span>";
    html += '<div class="mk-face">' + (br ? br.Icon : "👔") + "</div>";
    html += '<div class="mk-rarity">' + esc(br ? br.Name : r.Name) + "</div>";
    html += '<div class="mk-area">' + (br ? esc(r.Name) + " · +" + Math.round(br.Income * F.mutationMult(e.Mutation) * 100) + "%" : areaName(e.Area)) + "</div>";
    html += '<div class="mk-price" data-price="' + e.Uid + '"></div>';
    return html;
  }

  function updateBelt(full) {
    var belt = $("belt");
    if (!belt) return;
    var now = G.now();
    var w = belt.clientWidth;
    var baseCard = w < 700 ? 116 : 132;
    var pxPerSec = (baseCard + 16) / C.ManagerMarket.SpawnInterval;
    var seen = {};
    G.market.forEach(function (e) {
      seen[e.Uid] = true;
      var el = beltEls[e.Uid];
      if (!el) {
        el = doc.createElement("div");
        el.className = "mk" + (e.Brainrot ? " brainrot" : "");
        el.style.setProperty("--rc", F.rarityDef(e.Rarity).Color);
        el.setAttribute("data-action", "buyMarket");
        el.setAttribute("data-arg", String(e.Uid));
        el.setAttribute("tabindex", "0");
        el.setAttribute("role", "button");
        el.innerHTML = marketCardHtml(e);
        belt.appendChild(el);
        beltEls[e.Uid] = el;
        full = true;
      }
      // feste Geschwindigkeit in Pixeln: Karten überlappen auch auf dem Handy nicht
      var age = now - e.SpawnedAt;
      var x = w - age * pxPerSec;
      el.style.transform = "translateX(" + x + "px)";
    });
    Object.keys(beltEls).forEach(function (uid) {
      if (!seen[uid]) {
        var el = beltEls[uid];
        if (el.parentNode) el.parentNode.removeChild(el);
        delete beltEls[uid];
      }
    });
    if (full) {
      G.market.forEach(function (e) {
        var el = beltEls[e.Uid];
        if (!el) return;
        var priceEl = el.querySelector(".mk-price");
        var price = G.marketPrice(e);
        var text = money(price);
        if (priceEl.textContent !== text) priceEl.textContent = text;
        var tooMuch = B.lt(G.data.Cash, price);
        if (priceEl.classList.contains("too-expensive") !== tooMuch) priceEl.classList.toggle("too-expensive", tooMuch);
      });
    }
  }

  // ------------------------------------------------------------------
  // Fenster
  // ------------------------------------------------------------------
  var PANEL_TITLES = {
    upgrades: "⬆️ Upgrades",
    managers: "👔 Manager",
    rebirth: "⭐ Rebirth",
    shop: "🛒 Shop",
    daily: "🎁 Täglich",
    pets: "🐾 Pets",
    menu: "⚙️ Menü",
    admin: "🛠️ Admin",
    players: "🏆 Spieler online",
  };
  var panelHtmlCache = "";

  U.openPanel = function (name) {
    if (!PANEL_TITLES[name]) return;
    if (name === "admin" && !U.adminUnlocked) return;
    U.panel = name;
    $("panelTitle").textContent = PANEL_TITLES[name];
    $("panel").dataset.p = name;
    $("overlay").hidden = false;
    panelHtmlCache = "";
    $("panelBody").scrollTop = 0;
    U.refreshPanel(true);
  };

  U.closePanel = function () {
    U.panel = null;
    U.ps.mgrStation = null;
    $("overlay").hidden = true;
    $("panelBody").innerHTML = "";
    panelHtmlCache = "";
  };

  U.refreshPanel = function (force) {
    if (!U.panel) return;
    if (U.pointerDown && !force) return;
    var fn = PANELS[U.panel];
    var html = fn ? fn() : "";
    if (html === panelHtmlCache && !force) return;
    var body = $("panelBody");
    // Eingaben merken (Admin-Felder, Import-Text)
    var values = {};
    var focusId = doc.activeElement && body.contains(doc.activeElement) ? doc.activeElement.id : null;
    body.querySelectorAll("input[id],select[id],textarea[id]").forEach(function (el) {
      values[el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    var scroll = body.scrollTop;
    panelHtmlCache = html;
    body.innerHTML = html;
    Object.keys(values).forEach(function (id) {
      var el = $(id);
      if (!el || !body.contains(el)) return;
      if (el.type === "checkbox") el.checked = values[id];
      else if (el.getAttribute("data-keep") !== "0") el.value = values[id];
    });
    body.scrollTop = scroll;
    if (focusId) {
      var f = $(focusId);
      if (f) f.focus();
    }
  };

  var PANELS = {};
  /** Weitere Fenster aus anderen Dateien (z. B. Arena-Duelle) */
  U.registerPanel = function (name, title, fn) {
    PANEL_TITLES[name] = title;
    PANELS[name] = fn;
  };

  // --- Upgrades -------------------------------------------------------
  PANELS.upgrades = function () {
    var d = G.data;
    var key = U.ps.upgKey;
    if (!key || !F.getStation(d, key)) key = F.shaftKey(d.Shafts.length);
    U.ps.upgKey = key;
    var p = F.parseKey(key);
    var area = p[0];
    var station = F.getStation(d, key);
    var now = G.now();
    var html = '<div class="tabs">';
    html += '<button class="tab' + (area === "Shaft" ? " on" : "") + '"' + attr("upgKey", F.shaftKey(area === "Shaft" ? p[1] : d.Shafts.length)) + ">⛏️ Ebenen</button>";
    html += '<button class="tab' + (key === "Elevator" ? " on" : "") + '"' + attr("upgKey", "Elevator") + ">🛗 Aufzug</button>";
    html += '<button class="tab' + (key === "Warehouse" ? " on" : "") + '"' + attr("upgKey", "Warehouse") + ">🏪 Händler</button>";
    html += "</div>";
    html += '<div class="upg-row">';
    if (area === "Shaft") {
      html += '<div class="field">' + btn("btn-small btn-blue", "◀", "upgKey", F.shaftKey(Math.max(1, p[1] - 1)), null, null, p[1] <= 1) + "<b>" + esc(F.stationDisplayName(key)) + "</b>" + btn("btn-small btn-blue", "▶", "upgKey", F.shaftKey(Math.min(d.Shafts.length, p[1] + 1)), null, null, p[1] >= d.Shafts.length) + "</div>";
    } else {
      html += "<h3>" + esc(F.stationDisplayName(key)) + "</h3>";
    }
    html += '<div class="tabs"><span class="lbl">Menge</span>';
    C.BuyAmounts.forEach(function (a) {
      html += '<button class="tab' + (U.buyAmount === a ? " on" : "") + '"' + attr("buyAmount", String(a)) + ">" + (a === -1 ? "MAX" : "x" + a) + "</button>";
    });
    html += "</div></div>";
    var disc = F.discountFor(d, key, now);
    if (disc > 0) html += '<p class="note">🏷️ Sparfuchs aktiv: ' + Math.round(disc * 100) + "% günstiger!</p>";
    html += '<div class="cards">';
    F.tracksFor(area).forEach(function (def) {
      var level = F.level(station, def.Id);
      var q = F.upgradeQuote(d, key, def.Id, U.buyAmount, now);
      html += '<div class="card"><div class="card-head"><span class="card-icon">' + def.Icon + "</span><div><h3>" + esc(def.Name) + '</h3><div class="sub">' + esc(def.Description) + "</div></div></div>";
      html += '<div class="sub">Level ' + level + " / " + def.MaxLevel + "</div>";
      html += '<div class="bar"><i style="width:' + Math.min(100, (level / def.MaxLevel) * 100) + '%"></i></div>';
      html += "<div>Jetzt: " + esc(F.trackEffectText(d, key, def.Id, level)) + "</div>";
      if (q && !q.Maxed) {
        html += '<div class="sub">Danach: ' + esc(F.trackEffectText(d, key, def.Id, level + q.Levels)) + "</div>";
        html += btn(q.Affordable ? "btn-green" : "btn-green", "+" + q.Levels + " Level · " + esc(money(q.Cost)), "buyTrack", key, def.Id, String(U.buyAmount), !q.Affordable);
      } else {
        html += '<div class="tag" style="--rc:var(--gold)">✅ MAXIMUM</div>';
      }
      html += "</div>";
    });
    html += "</div>";
    return html;
  };

  // --- Manager --------------------------------------------------------
  function mgrSort(list) {
    return list.slice().sort(function (a, b) {
      var ra = F.rarityIndex(a.Rarity), rb = F.rarityIndex(b.Rarity);
      if (ra !== rb) return rb - ra;
      var ma = F.mutationMult(a.Mutation), mb = F.mutationMult(b.Mutation);
      if (ma !== mb) return mb - ma;
      return parseInt(a.Id.slice(1), 10) - parseInt(b.Id.slice(1), 10);
    });
  }

  // Gesicht des Managers: 3D-Porträt (wenn möglich), sonst Emoji
  function cardFace(m) {
    var w = IM.World;
    if (w && w.ok && w.portraitLazy) {
      var p = w.portraitLazy(m);
      if (p.url) return '<span class="card-icon has-portrait"><img class="card-portrait" alt="" src="' + p.url + '"></span>';
      if (p.key) return '<span class="card-icon has-portrait" data-pk="' + p.key + '">' + F.managerIcon(m) + "</span>";
    }
    return '<span class="card-icon">' + F.managerIcon(m) + "</span>";
  }

  function managerCard(m, stationMode) {
    var now = G.now();
    var r = F.rarityDef(m.Rarity);
    var br = F.brainrotDef(m.Brainrot);
    var mut = F.mutationDef(m.Mutation);
    var ab = C.Managers.Abilities[m.Ability];
    var html = '<div class="card" style="--rc:' + r.Color + '">';
    html += '<div class="card-head">' + cardFace(m) + "<div><h3>" + esc(m.Name) + "</h3>";
    html += '<span class="tag" style="--rc:' + r.Color + ";color:" + r.Color + '">' + esc(r.Name) + "</span> ";
    if (mut) html += '<span class="tag" style="--rc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name) + " x" + mut.Mult + "</span>";
    html += "</div></div>";
    html += '<div class="sub">' + areaName(m.Area) + " · " + (m.AssignedTo ? "📍 " + stationShort(m.AssignedTo) : "📦 Reserve") + "</div>";
    html += '<div class="sub">' + (ab ? ab.Icon + " " + ab.Name + ": " + esc(F.abilityDescription(m)) : "") + " · ⚡ Tempo x" + F.passiveSpeed(m).toFixed(2).replace(/\.?0+$/, "") + "</div>";
    if (m.Stolen) html += '<div class="sub mgr-from">🥷 gestohlen von ' + esc(m.Stolen) + " · +" + Math.round(C.Raid.LootBonus * 100) + " % Beute-Bonus</div>";
    if (br) html += '<div class="sub">🧠 +' + Math.round(br.Income * F.mutationMult(m.Mutation) * 100) + "% Einkommen" + (m.AssignedTo ? "" : " (nur in der Basis!)") + "</div>";
    html += '<div class="row-btns">';
    if (m.AssignedTo) {
      if (m.ActiveUntil > now) html += btn("btn-small btn-gold", "⚡ aktiv " + until(m.ActiveUntil), "mgrAbility", m.Id, null, null, true);
      else if (m.CooldownUntil > now) html += btn("btn-small btn-blue", "⏳ " + until(m.CooldownUntil), "mgrAbility", m.Id, null, null, true);
      else html += btn("btn-small btn-gold", (ab ? ab.Icon : "⚡") + " Fähigkeit!", "mgrAbility", m.Id);
    }
    if (stationMode) {
      if (m.AssignedTo !== stationMode) html += btn("btn-small btn-green", "📍 Hier einsetzen", "mgrAssign", m.Id, stationMode);
    } else if (!m.AssignedTo) {
      html += btn("btn-small btn-green", "📍 Einsetzen", "mgrAssign", m.Id);
    }
    if (m.AssignedTo) html += btn("btn-small btn-blue", "📦 Reserve", "mgrUnassign", m.Id);
    html += btn("btn-small btn-red", "🗑️", "mgrFire", m.Id);
    html += "</div></div>";
    return html;
  }

  PANELS.managers = function () {
    var d = G.data;
    var html = '<div class="grid-actions">' + btn("btn-orange", "⚡ Alle boosten", "boostAll") + btn("btn-purple", "⭐ Beste einsetzen", "assignBest") + "</div>";
    html += '<p class="note">👔 Neue Manager kaufst du am <b>Manager-Laufband</b> oben – wer zuerst kauft, bekommt ihn! Ganz selten läuft dort ein 🧠 Brainrot mit. Manager automatisieren ihre Station, sind schneller und haben eine Fähigkeit. Du hast ' + d.Managers.length + " / " + C.Managers.MaxOwned + ".</p>";
    var station = U.ps.mgrStation;
    if (station && F.getStation(d, station)) {
      var area = F.parseKey(station)[0];
      html += "<h3>📍 " + esc(F.stationDisplayName(station)) + '</h3><div class="grid-actions">' + btn("btn-small btn-blue", "◀ Alle Manager", "mgrStation", "") + "</div>";
      var cur = F.managerFor(d, station);
      html += '<div class="cards">';
      if (cur) html += managerCard(cur, station);
      else html += '<div class="card"><h3>Kein Manager</h3><div class="sub">Setze einen aus deiner Reserve ein oder kaufe einen am Laufband.</div></div>';
      html += "</div><h3>📦 Passende Manager (" + areaName(area) + ")</h3>";
      var others = mgrSort(d.Managers.filter(function (m) {
        return m.Area === area && m.AssignedTo !== station;
      }));
      if (others.length === 0) html += '<p class="note">Keine weiteren Manager für diesen Bereich.</p>';
      html += '<div class="cards">';
      others.slice(0, U.ps.mgrLimit).forEach(function (m) {
        html += managerCard(m, station);
      });
      html += "</div>";
      if (others.length > U.ps.mgrLimit) html += '<div class="grid-actions">' + btn("btn-blue", "Mehr anzeigen", "mgrMore") + "</div>";
      return html;
    }
    var tab = U.ps.mgrTab;
    var counts = { All: d.Managers.length, Shaft: 0, Elevator: 0, Warehouse: 0, Reserve: 0 };
    d.Managers.forEach(function (m) {
      counts[m.Area]++;
      if (!m.AssignedTo) counts.Reserve++;
    });
    html += '<div class="tabs">';
    [["All", "Alle"], ["Shaft", "⛏️ Schacht"], ["Elevator", "🛗 Aufzug"], ["Warehouse", "🏪 Händler"], ["Reserve", "📦 Reserve"]].forEach(function (t) {
      html += '<button class="tab' + (tab === t[0] ? " on" : "") + '"' + attr("mgrTab", t[0]) + ">" + t[1] + " (" + counts[t[0]] + ")</button>";
    });
    html += "</div>";
    var list = mgrSort(d.Managers.filter(function (m) {
      if (tab === "All") return true;
      if (tab === "Reserve") return !m.AssignedTo;
      return m.Area === tab;
    }));
    if (list.length === 0) html += '<p class="note">Noch keine Manager hier. Schau aufs Laufband!</p>';
    html += '<div class="cards">';
    list.slice(0, U.ps.mgrLimit).forEach(function (m) {
      html += managerCard(m, null);
    });
    html += "</div>";
    if (list.length > U.ps.mgrLimit) html += '<div class="grid-actions">' + btn("btn-blue", "Mehr anzeigen (" + (list.length - U.ps.mgrLimit) + ")", "mgrMore") + "</div>";
    return html;
  };

  // --- Rebirth --------------------------------------------------------
  PANELS.rebirth = function () {
    var d = G.data;
    var cost = F.rebirthCost(d);
    var can = F.rebirthPointsAvailable(d) > 0;
    var points = Math.max(1, F.rebirthPointsFor(d.RunCash));
    var pct = B.isZero(cost) ? 100 : Math.min(100, Math.max(0, Math.pow(10, B.log10(d.Cash) - B.log10(cost)) * 100));
    if (!isFinite(pct)) pct = 0;
    var html = '<div style="text-align:center"><div class="face" style="font-size:64px">⭐</div>';
    html += '<div class="kv" style="justify-content:center">';
    html += "<span>Rebirths</span><span>" + d.Rebirths + "</span>";
    html += "<span>Einkommen jetzt</span><span>x" + esc(fmt(F.rebirthMultiplier(d.Rebirths))) + "</span>";
    html += "<span>Nach dem Rebirth</span><span style=\"color:var(--money)\">x" + esc(fmt(F.rebirthMultiplier(d.Rebirths + 1))) + "</span>";
    html += "<span>Preise danach</span><span>x" + esc(fmt(F.priceFactor({ Rebirths: d.Rebirths + 1 }))) + "</span>";
    html += "<span>Belohnung</span><span>💎 " + F.rebirthGems(points) + " Gems</span>";
    html += "<span>Kosten</span><span>" + esc(money(cost)) + "</span>";
    html += "</div>";
    html += '<div class="bar" style="margin:8px auto;max-width:420px"><i style="width:' + pct.toFixed(1) + '%"></i></div>';
    html += '<p class="note">Du hast ' + esc(money(d.Cash)) + " von " + esc(money(cost)) + ".</p>";
    html += btn("btn-purple btn-big", can ? "⭐ REBIRTH!" : "🔒 Noch zu wenig Geld", "rebirth", null, null, null, !can);
    html += '<p class="note">Beim Rebirth werden Geld, Ebenen und Upgrades zurückgesetzt. <b>Manager, Pets, Gems und Boosts bleiben!</b><br>Jeder Rebirth: Einkommen x' + C.Rebirth.IncomeFactor + ", Ebenen & Upgrades x" + C.Rebirth.PriceFactor + " teurer, der nächste Rebirth x" + C.Rebirth.CostGrowth + " teurer.</p></div>";
    return html;
  };

  // --- Shop -----------------------------------------------------------
  PANELS.shop = function () {
    var d = G.data;
    var now = G.now();
    var html = '<p class="note">Du hast <b>💎 ' + d.Gems + " Gems</b>. Gems gibt es beim Rebirth, für tägliche Belohnungen und alle 10 Minuten Spielzeit.</p>";
    html += '<div class="cards">';
    C.Shop.GemItems.forEach(function (item) {
      var active = item.Boost && F.isBoostActive(d, item.Boost, now);
      html += '<div class="card"><div class="card-head"><span class="card-icon">' + item.Icon + "</span><div><h3>" + esc(item.Name) + '</h3><div class="sub">' + esc(item.Description) + "</div></div></div>";
      if (active) html += '<div class="sub">Läuft noch ' + until(d.Boosts[item.Boost]) + " (stapelbar)</div>";
      html += btn("btn-pink", "💎 " + item.Cost, "shopItem", item.Id, null, null, d.Gems < item.Cost);
      html += "</div>";
    });
    html += "</div>";
    html += '<p class="note">💡 Robux-Artikel und Gamepässe gibt es nur im Roblox-Spiel.</p>';
    return html;
  };

  // --- Täglich --------------------------------------------------------
  PANELS.daily = function () {
    var d = G.data;
    var now = G.now();
    var avail = F.dailyAvailable(d, now);
    var next = F.nextDailyStreak(d, now);
    var cycleStart = Math.floor((next - 1) / C.Daily.Rewards.length) * C.Daily.Rewards.length;
    var html = '<p class="note">Hol dir jeden Tag deine Belohnung! Die Serie bricht nach ' + C.Daily.StreakResetHours + " Stunden ohne Abholen ab. Aktuelle Serie: <b>" + (avail ? next - 1 : d.DailyStreak) + " 🔥</b></p>";
    html += '<div class="daily-grid">';
    C.Daily.Rewards.forEach(function (r, i) {
      var day = cycleStart + i + 1;
      var cls = day < next || (!avail && day === next - 0 && false) ? " done" : day === next && avail ? " next" : "";
      if (!avail && day <= d.DailyStreak) cls = " done";
      html += '<div class="daily-day' + cls + '"><b>Tag ' + day + "</b><br>💎 " + r.Gems + "<br>💰 " + Math.round(r.IncomeSeconds / 60) + " Min<br><small>mind. " + esc(money(B.new(r.MinCash))) + "</small></div>";
    });
    html += "</div>";
    if (avail) {
      html += '<div style="text-align:center">' + btn("btn-green btn-big", "🎁 Tag " + next + " abholen!", "daily") + "</div>";
    } else {
      var nextMidnight = (Math.floor(now / 86400) + 1) * 86400;
      html += '<p style="text-align:center">✅ Heute abgeholt! Nächste Belohnung in ' + until(nextMidnight) + "</p>";
    }
    return html;
  };

  // --- Pets -----------------------------------------------------------
  PANELS.pets = function () {
    var d = G.data;
    var slots = F.petSlots(d);
    var eq = F.equippedCount(d);
    var slotCost = F.nextCashSlotCost(d);
    var html = '<div class="kv"><span>Pet-Bonus</span><span style="color:var(--money)">' + F.formatPetMultiplier(F.petMultiplier(d)) + " Einkommen</span><span>Ausgerüstet</span><span>" + eq + " / " + slots + " Slots</span><span>Inventar</span><span>" + d.Pets.length + " / " + C.Pets.MaxOwned + "</span></div>";
    html += '<div class="grid-actions">' + btn("btn-green", "⭐ Beste ausrüsten", "petBest");
    if (slotCost) html += btn("btn-orange", "➕ Slot " + (slots + 1) + " · " + esc(money(slotCost)), "petSlot", null, null, null, B.lt(d.Cash, slotCost));
    html += btn("btn-red", "🗑️ Gewöhnliche freilassen", "petWeak", "Common") + btn("btn-red", "🗑️ bis Ungewöhnlich", "petWeak", "Uncommon") + "</div>";
    html += '<p class="note">Die Boni der ausgerüsteten Pets werden addiert (zwei x2-Pets = x3). Pets bleiben beim Rebirth.</p>';
    html += "<h3>🥚 Eier</h3><div class=\"cards\">";
    C.Eggs.forEach(function (egg) {
      var cost = F.eggCost(d, egg);
      var isGems = egg.Currency === "Gems";
      var label = isGems ? "💎 " + fmt(cost) : money(cost);
      html += '<div class="card" style="--rc:' + egg.Color + '"><div class="card-head"><span class="card-icon">' + egg.Icon + "</span><div><h3>" + esc(egg.Name) + '</h3><div class="sub">' + esc(label) + " pro Ei</div></div></div>";
      html += '<div class="chances">';
      egg.Chances.forEach(function (c) {
        var def = F.petDef(c.Pet);
        if (def) html += '<span title="' + esc(def.Name) + '">' + def.Icon + " " + F.formatPetMultiplier(def.Multiplier) + " · " + F.formatChance(c.Chance) + "</span>";
      });
      html += '</div><div class="row-btns">';
      C.Pets.MultiOpen.forEach(function (n) {
        var total = B.mulNum(cost, n);
        var afford = isGems ? d.Gems >= B.toNumber(total) : B.gte(d.Cash, total);
        html += btn("btn-orange btn-small", n + "x öffnen", "egg", egg.Id, String(n), null, !afford);
      });
      html += "</div></div>";
    });
    html += "</div><h3>🐾 Deine Pets</h3>";
    if (d.Pets.length === 0) html += '<p class="note">Noch keine Pets – öffne ein Ei!</p>';
    html += '<div class="pet-grid">';
    F.sortPetsByPower(d.Pets).forEach(function (p) {
      var def = F.petDef(p.Pet);
      if (!def) return;
      var rar = F.petRarity(def.Rarity);
      html += '<div class="pet' + (p.Equipped ? " eq" : "") + '" style="--rc:' + rar.Color + '"' + tap("petToggle", p.Id) + ' title="' + (p.Equipped ? "Ablegen" : "Ausrüsten") + '">';
      html += '<button class="x"' + attr("petRelease", p.Id) + ' title="Freilassen">✕</button>';
      html += '<div class="pi">' + def.Icon + "</div>" + esc(def.Name) + '<br><span style="color:' + rar.Color + '">' + esc(rar.Name) + "</span><br>" + F.formatPetMultiplier(def.Multiplier) + (p.Equipped ? " ✅" : "") + "</div>";
    });
    html += "</div>";
    return html;
  };

  // --- Menü -----------------------------------------------------------
  PANELS.players = function () {
    var N = IM.Net;
    var html = "";
    if (!N || !N.leaderboard) return '<p class="note">Mehrspieler ist nicht verfügbar.</p>';
    var st = N.status();
    var stTxt = st === "online" ? "🟢 Verbunden" : st === "verbinde" ? "🟡 Suche andere Spieler …" : "⚪ Nur dieses Gerät";
    html += '<p class="note">' + stTxt + " · Alle Spieler sind in derselben Welt. Jeder hat seine eigene Mine.</p>";
    html += "<h3>👤 Dein Name</h3>";
    html += '<div class="field"><input id="nameBox" maxlength="16" autocomplete="off" placeholder="Dein Name" value="' + esc(N.myName()) + '" />' + btn("btn-green", "✔️ Speichern", "setName") + btn("btn-blue", "🎲", "randomName") + "</div>";
    html += '<p class="note">3–16 Buchstaben oder Zahlen. Sei nett – keine echten Namen!</p>';
    html += "<h3>🏆 Rangliste (Gesamtgeld)</h3><div class=\"lb\">";
    N.leaderboard().forEach(function (r, i) {
      var medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "#" + (i + 1);
      html += '<div class="lb-row' + (r.me ? " lb-me" : "") + '"><span class="lb-pos">' + medal + '</span><span class="lb-name">' + esc(r.name) + (r.me ? " (du)" : "") + '</span><span class="lb-lv">Lv ' + r.level + (r.rebirths ? " · ⭐" + r.rebirths : "") + '</span><span class="lb-cash">' + esc(money(r.cash)) + "</span></div>";
    });
    html += "</div>";
    if (N.count() === 0) html += '<p class="note">Gerade ist sonst niemand online. Schick deinen Freunden den Link – dann seht ihr euch hier!</p>';
    html += "<h3>💬 Schnell-Chat</h3><div class=\"chat-grid\">";
    N.PHRASES.forEach(function (ph, i) {
      html += btn("btn-small btn-cyan", esc(ph), "chatSay", String(i));
    });
    html += "</div>";
    return html;
  };

  function setTabFull(on, text) {
    return '<button class="tab' + (IM.Full.on === !!on ? " on" : "") + '"' + attr("fullOpt", String(on)) + ">" + text + "</button>";
  }
  function setTab(key, v, on, label) {
    return '<button class="tab' + (on ? " on" : "") + '"' + attr("setOpt", key, String(v)) + ">" + label + "</button>";
  }
  function setRow(label, small, tabs) {
    return '<div class="set-row"><span>' + label + (small ? "<small>" + small + "</small>" : "") + '</span><div class="tabs">' + tabs + "</div></div>";
  }
  function kvHtml(rows) {
    return '<div class="kv">' + rows.map(function (r) {
      return "<span>" + r[0] + "</span><span>" + r[1] + "</span>";
    }).join("") + "</div>";
  }
  var MENU_TABS = [["set", "⚙️ Einstellungen"], ["acc", "👤 Konto"], ["stat", "📊 Statistik"], ["help", "🕹️ Steuerung"], ["more", "🛠️ Mehr"]];
  PANELS.menu = function () {
    var d = G.data;
    var w3m = world();
    var t = U.ps.menuTab || "set";
    var html = '<div class="tabs menu-tabs">';
    MENU_TABS.forEach(function (m) {
      html += '<button class="tab' + (t === m[0] ? " on" : "") + '"' + attr("menuTab", m[0]) + ">" + m[1] + "</button>";
    });
    html += "</div>";
    if (G.saveFailed) html += '<p class="note" style="color:#ffb0b0">⚠️ Speichern ist in diesem Browser nicht möglich (privater Modus?). Dein Fortschritt geht beim Schließen verloren.</p>';
    if (t === "set") {
      if (w3m && IM.Cinema) {
        html += '<div class="film-card"><span class="fc-ic">🎬</span><div class="fc-tx"><b>Anleitung</b><span>Das Video zeigt dir in gut 2 Minuten, wie alles geht. <b class="fc-new">NEU:</b> Goldader, Himmelsinseln, Kleiderschrank und Tanzfläche!</span></div><div class="fc-bt">' + btn("btn-gold btn-big", "▶ Video ansehen", "introFilm") + btn("btn-purple btn-small", "✨ Nur das Neue", "introFilm", "Goldader") + "</div></div>";
      }
      html += '<div class="set-list">';
      html += setRow("🔊 Sound", "", btn(d.Settings.Sound ? "btn-green btn-small" : "btn-red btn-small", d.Settings.Sound ? "🔊 Sound: an" : "🔇 Sound: aus", "sound"));
      if (IM.Audio && w3m) {
        var ao = IM.Audio.opts;
        html += setRow("🎵 Musik", "", setTab("music", 1, ao.music, "An") + setTab("music", 0, !ao.music, "Aus"));
        if (ao.music) html += setRow("🎶 Musik beim Laufen", "Leise Musik für Tag und Nacht", setTab("wmusic", 1, ao.wmusic, "An") + setTab("wmusic", 0, !ao.wmusic, "Aus"));
        html += setRow("🎬 Szenen", "Kleine Filme bei besonderen Momenten", setTab("cuts", 2, ao.cuts === 2, "Alle") + setTab("cuts", 1, ao.cuts === 1, "Nur wichtige") + setTab("cuts", 0, ao.cuts === 0, "Aus"));
        if (IM.Audio.hasVoice()) html += setRow("🗣️ Stimme", "Opa Bruno erzählt in der Video-Anleitung", setTab("voice", 1, ao.voice, "An") + setTab("voice", 0, !ao.voice, "Aus"));
        html += setRow("🎯 Kampf-Kamera", "Dreht sich von selbst zum Gegner", setTab("lock", 1, ao.lock !== false, "An") + setTab("lock", 0, ao.lock === false, "Aus"));
      }
      if (IM.Full && IM.Full.ipad) {
        if (!IM.Full.standalone()) {
          html += setRow("🖥️ Vollbild", "Am besten über das Symbol auf dem Home-Bildschirm", btn("btn-green btn-small", "So geht’s", "fullGuide"));
          if (IM.Full.supported) html += setRow("🌐 Vollbild im Browser", "Geht aus, wenn du schnell nach unten wischst", setTabFull(1, "An") + setTabFull(0, "Aus"));
        }
      } else if (IM.Full && IM.Full.supported) {
        var fo = IM.Full.on;
        html += setRow("🖥️ Vollbild", "Geht beim Tippen von selbst an", '<button class="tab' + (fo ? " on" : "") + '"' + attr("fullOpt", "1") + '>Immer</button><button class="tab' + (fo ? "" : " on") + '"' + attr("fullOpt", "0") + ">Aus</button>");
      } else if (IM.Full && !IM.Full.standalone()) {
        html += setRow("🖥️ Vollbild", "Teilen ⬆️ antippen, dann „Zum Home-Bildschirm“ und von dort starten", "");
      }
      if (w3m && U.touch && IM.Touch) {
        var to = IM.Touch.opts;
        var tset = function (k, v, text) {
          return '<button class="tab' + (to[k] === v ? " on" : "") + '"' + attr("thumbOpt", k + ":" + v) + ">" + text + "</button>";
        };
        html += setRow("👆 Knopf-Größe", "Für deine Finger beim Laufen und Kämpfen", tset("size", 0, "Klein") + tset("size", 1, "Normal") + tset("size", 2, "Groß"));
        html += setRow("↕️ Knopf-Höhe", "So liegen die Knöpfe genau unter deinen Daumen", tset("high", 0, "Tief") + tset("high", 1, "Normal") + tset("high", 2, "Hoch"));
        html += setRow("🕹️ Joystick", "Kommt dorthin, wo dein Daumen liegt", tset("float", 1, "Beweglich") + tset("float", 0, "Fest"));
      }
      if (w3m && w3m.getQuality) {
        var q = w3m.getQuality();
        var qt = '<button class="tab' + (q.auto ? " on" : "") + '"' + attr("quality", "auto") + ">🤖 Auto</button>";
        ["Niedrig", "Mittel", "Hoch", "Ultra"].forEach(function (n, i) {
          qt += '<button class="tab' + (!q.auto && q.level === i ? " on" : "") + '"' + attr("quality", String(i)) + ">" + n + "</button>";
        });
        html += setRow("🎨 Grafik", "Jetzt: " + esc(q.name) + (q.auto ? " (automatisch)" : "") + ". Ruckelt es? Nimm eine niedrigere.", qt);
      }
      html += "</div>";
      if (w3m) html += '<div class="grid-actions">' + btn("btn-blue", "🏠 Zurück zur Mine", "respawn") + btn("btn-purple", "🗺️ 2D-Ansicht", "mineView") + "</div>";
    } else if (t === "acc") {
      if (IM.Account && IM.Account.panelHtml) html += IM.Account.panelHtml();
      html += "<h3>🏷️ Dein Name im Spiel</h3>";
      html += '<p class="note">So sehen dich die anderen Spieler: <b>' + esc(IM.Net ? IM.Net.myName() : d.PlayerName) + "</b></p>";
      html += '<div class="grid-actions">' + btn("btn-purple", "🏆 Spieler & Name", "players") + "</div>";
      html += "<h3>💾 Speichern</h3>";
      html += '<p class="note">Dein Spielstand wird automatisch alle ' + C.Data.AutosaveInterval + " Sekunden in diesem Browser gespeichert.</p>";
      html += '<div class="grid-actions">' + btn("btn-green", "💾 Jetzt speichern", "saveNow") + btn("btn-blue", "📤 Code erstellen", "exportSave") + (U.ps.exportCode ? btn("btn-cyan", "📋 Kopieren", "copyExport") : "") + "</div>";
      if (U.ps.exportCode) html += '<textarea id="exportBox" readonly data-keep="0">' + esc(U.ps.exportCode) + "</textarea>";
      html += '<p class="note">Mit dem Code kannst du deinen Spielstand auch ohne Konto mitnehmen:</p>';
      html += '<textarea id="importBox" placeholder="Spielstand-Code hier einfügen"></textarea><div class="grid-actions">' + btn("btn-orange", "📥 Code laden", "importSave") + "</div>";
    } else if (t === "stat") {
      var cd = IM.Combat && IM.Combat.data();
      var rd = IM.Raid && IM.Raid.data();
      var rows = [["Insgesamt verdient", esc(money(d.TotalCash))], ["Seit letztem Rebirth", esc(money(d.RunCash))], ["Spielzeit", F.formatDuration(d.PlaytimeSeconds)], ["Rebirths", d.Rebirths], ["Ebenen", d.Shafts.length + " / " + C.ShaftCount], ["Manager gekauft", d.Stats.ManagersBought], ["Brainrots gekauft", d.Stats.BrainrotsBought], ["Eier geöffnet", d.EggsOpened]];
      if (cd) rows.push(["Kämpfe gewonnen", cd.Wins], ["Duelle gegen Spieler", cd.PvpWins + " : " + cd.PvpLosses]);
      if (IM.Items && IM.Items.data()) rows.push(["Einsatz-Duelle gewonnen", IM.Items.data().Won + " : " + IM.Items.data().Lost]);
      if (rd) rows.push(["Manager gestohlen", rd.Stolen], ["Überfälle abgewehrt", rd.Defended], ["Weltbosse besiegt", rd.BossWins]);
      html += kvHtml(rows);
    } else if (t === "help") {
      if (w3m) html += kvHtml([["WASD / Pfeile", "Laufen"], ["Leertaste", "Springen"], ["Shift", "Langsam gehen"], ["Maus ziehen", "Kamera drehen"], ["Mausrad", "Zoom"], ["Klick", "Ebene / Aufzug / Händler arbeiten lassen"], ["E", "Kaufen am Laufband, Stände, Leiter"], ["1 – 0", "Ebene 1–10 abbauen"], ["Q · H", "Aufzug · Händler"], ["F", "Neue Ebene freischalten"], ["B", "Alle Fähigkeiten boosten"], ["Leertaste in der Luft", "Noch mal drücken = Salto, halten = gleiten"], ["Y", "Auf dein Reittier steigen"], ["C", "🗺️ 2D-Ansicht an/aus"], ["U · M · R · G · T · P · O", "Upgrades · Manager · Rebirth · Shop · Täglich · Pets · Menü"], ["X", "Admin-Menü (wenn freigeschaltet)"], ["Esc", "Fenster schließen"], ["⚔️ Im Kampf", "Klick / F schlagen · Z X C V Kräfte · Q ausweichen · R blocken"], ["📱 Touch", "Joystick links, wischen = Kamera, ⤒ = springen, 🐢 = langsam gehen, Knopf antippen = kaufen"], ["📱 In der Luft", "⤒ noch mal = Salto, ⤒ halten = gleiten, 🐷 = reiten"], ["🎣 Angeln", "Tippen, wenn der Schwimmer untergeht, dann halten und loslassen"]]);
      else html += kvHtml([["1 – 0", "Ebene 1–10 im Bild abbauen"], ["Leertaste", "Alles im Bild arbeiten lassen"], ["E", "Aufzug fahren"], ["H", "Beim Händler verkaufen"], ["F", "Neue Ebene freischalten"], ["B", "Alle Fähigkeiten boosten"], ["◀ ▶", "Abschnitt wechseln"], ["U · M · R · S · T · P · O", "Upgrades · Manager · Rebirth · Shop · Täglich · Pets · Menü"], ["X", "Admin-Menü (wenn freigeschaltet)"], ["Tab + Enter", "Alles auswählen und antippen"], ["Esc", "Fenster schließen"]]);
    } else {
      html += "<h3>🛠️ Admin</h3>";
      if (U.adminUnlocked) {
        html += '<p class="note">✅ Admin-Befehle sind freigeschaltet.</p><div class="grid-actions">' + btn("btn-red", "🛠️ Admin-Menü öffnen", "panel", "admin") + btn("btn-blue", "🔒 Admin sperren", "adminLock") + "</div>";
      } else {
        html += '<div class="field"><input id="adminCode" type="password" inputmode="numeric" autocomplete="off" placeholder="Code" />' + btn("btn-red", "Freischalten", "adminUnlock") + "</div>";
      }
      html += "<h3>♻️ Neu anfangen</h3>" + btn("btn-red", "♻️ Spielstand löschen", "resetSave");
      html += "<h3>ℹ️ Über das Spiel</h3>";
      html += '<p class="note">Alle Spieler sind in derselben Welt: Ihr seht euch, könnt euch schreiben, zusammen den Weltboss besiegen, Duelle kämpfen und euch gegenseitig Manager stehlen. Jeder hat seine eigene Mine.</p>';
    }
    return html;
  };

  // --- Admin ----------------------------------------------------------
  function options(list, selected) {
    return list
      .map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === selected ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      })
      .join("");
  }
  var AREA_OPTS = [["Shaft", "⛏️ Schacht"], ["Elevator", "🛗 Aufzug"], ["Warehouse", "🏪 Händler"]];
  function rarityOpts() {
    return C.Managers.Rarities.map(function (r) {
      return [r.Id, r.Name];
    });
  }
  function mutationOpts(withRoll) {
    var list = withRoll ? [["", "🎲 Würfeln"], ["None", "Keine"]] : [["None", "Keine"]];
    C.Mutations.slice()
      .reverse()
      .forEach(function (m) {
        list.push([m.Id, m.Icon + " " + m.Name + " x" + m.Mult]);
      });
    return list;
  }

  PANELS.admin = function () {
    var d = G.data;
    var now = G.now();
    var html = '<p class="note">Admin-Befehle für deinen eigenen Spielstand (Einzelspieler).</p>';
    // Geld
    html += '<div class="admin-sec"><h3>💰 Geld</h3><div class="field"><input id="adCash" value="1M" size="10" />' + btn("btn-green btn-small", "Geben", "ad", "cash") + btn("btn-gold btn-small", "Geld x10", "ad", "multcash") + btn("btn-orange btn-small", "Halbieren", "ad", "halfcash") + btn("btn-red btn-small", "Auf 0", "ad", "zerocash") + '</div><div class="note">Beispiele: 5000, 1.5M, 750B, 2e30, 1aa</div></div>';
    // Gems
    html += '<div class="admin-sec"><h3>💎 Gems</h3><div class="field"><input id="adGems" value="100" size="8" inputmode="numeric" />' + btn("btn-green btn-small", "Geben", "ad", "gems") + btn("btn-red btn-small", "Auf 0", "ad", "zerogems") + "</div></div>";
    // Fortschritt
    html += '<div class="admin-sec"><h3>🔓 Ebenen & Upgrades</h3><div class="grid-actions">' + btn("btn-green btn-small", "+1 Ebene", "ad", "levels1") + btn("btn-green btn-small", "+10 Ebenen", "ad", "levels10") + btn("btn-green btn-small", "Alle Ebenen", "ad", "unlockall") + btn("btn-gold btn-small", "Max. Upgrades", "ad", "maxupgrades") + btn("btn-red btn-small", "Upgrades zurücksetzen", "ad", "resetupgrades") + btn("btn-blue btn-small", "⏱️ Cooldowns weg", "ad", "cooldowns") + "</div></div>";
    // Manager
    html += '<div class="admin-sec"><h3>👔 Manager</h3><div class="field"><select id="adMgrArea">' + options(AREA_OPTS, "Shaft") + '</select><select id="adMgrRarity">' + options(rarityOpts(), "Mythic") + '</select><select id="adMgrMut">' + options(mutationOpts(false), "None") + "</select>" + btn("btn-green btn-small", "Manager geben", "ad", "managergive") + "</div>";
    html += '<div class="grid-actions">' + btn("btn-gold btn-small", "Manager überall (Seltenheit oben)", "ad", "managers") + btn("btn-purple btn-small", "⭐ Beste einsetzen", "assignBest") + btn("btn-red btn-small", "Alle entlassen", "ad", "firemanagers") + "</div></div>";
    // Rebirth
    html += '<div class="admin-sec"><h3>⭐ Rebirth</h3><div class="grid-actions">' + btn("btn-purple btn-small", "Rebirth jetzt (gratis)", "ad", "rebirth") + btn("btn-green btn-small", "+1 Rebirth", "ad", "rebirth1") + btn("btn-green btn-small", "+10 Rebirths", "ad", "rebirth10") + btn("btn-red btn-small", "Rebirths auf 0", "ad", "zerorebirth") + "</div></div>";
    // Boosts / Kräfte / Pässe
    html += '<div class="admin-sec"><h3>⚡ Boosts, Kräfte & Gamepässe</h3><div class="grid-actions">' + btn("btn-green btn-small", "💰 2x Geld 15 Min", "ad", "boostcash") + btn("btn-blue btn-small", "⚡ 2x Tempo 15 Min", "ad", "boostspeed");
    C.Admin.Powers.forEach(function (p) {
      var on = F.hasPower(d, p.Id);
      html += btn(on ? "btn-red btn-small" : "btn-purple btn-small", p.Icon + " " + p.Name + (on ? " ✕" : ""), "adPower", p.Id, on ? "0" : "1");
    });
    C.Shop.Passes.forEach(function (p) {
      var on = !!d.Passes[p.Id];
      html += btn(on ? "btn-red btn-small" : "btn-pink btn-small", p.Icon + " " + p.Name + (on ? " ✕" : ""), "adPass", p.Id, on ? "0" : "1");
    });
    html += "</div></div>";
    // Pets
    var petOpts = C.Pets.List.map(function (p) {
      return [p.Id, p.Icon + " " + p.Name + " " + F.formatPetMultiplier(p.Multiplier)];
    });
    html += '<div class="admin-sec"><h3>🐾 Pets</h3><div class="field"><select id="adPet">' + options(petOpts, "DivineChicken") + "</select>" + btn("btn-green btn-small", "Pet geben", "ad", "petgive") + '</div><div class="grid-actions">' + btn("btn-gold btn-small", "Alle Pets", "ad", "allpets") + btn("btn-orange btn-small", "Max. Slots", "ad", "petslots") + btn("btn-red btn-small", "Alle Pets löschen", "ad", "pettake") + "</div></div>";
    // Events / Daily / Offline
    html += '<div class="admin-sec"><h3>🔥 Events & Belohnungen</h3><div class="grid-actions">';
    C.Events.List.forEach(function (e) {
      html += btn("btn-orange btn-small", "🔥 " + e.Name, "ad", "event", e.Id);
    });
    html += btn("btn-green btn-small", "🎁 Täglich wieder frei", "ad", "daily") + btn("btn-blue btn-small", "⏰ 1h offline", "ad", "offline", "3600") + btn("btn-blue btn-small", "⏰ 8h offline", "ad", "offline", "28800") + "</div></div>";
    // Brainrots & Glück
    var luck = G.luck();
    html += '<div class="admin-sec"><h3>🧠 Brainrots & 🍀 Glück</h3>';
    html += '<div class="note">Glück jetzt: <b>' + (luck > 1 ? luck + "x (noch " + until(d.Luck.Until) + ")" : "aus") + "</b> – macht seltene Manager, Mutationen und Brainrots auf dem Laufband häufiger.</div>";
    html += '<div class="field"><select id="adLuck">' + options(C.Brainrots.LuckLevels.map(function (l) {
      return [String(l), l + "x Glück"];
    }), "2") + '</select><select id="adLuckDur">' + options(C.Brainrots.LuckDurations.map(function (s) {
      return [String(s), s / 60 + " Minuten"];
    }), "900") + "</select>" + btn("btn-green btn-small", "🍀 Glück an", "ad", "luck") + btn("btn-red btn-small", "Glück aus", "ad", "luckoff") + "</div>";
    var brOpts = C.Brainrots.List.map(function (b) {
      return [b.Id, b.Icon + " " + b.Name + " (" + F.rarityDef(b.Rarity).Name + ", +" + Math.round(b.Income * 100) + "%)"];
    });
    html += '<div class="field"><select id="adBr">' + options(brOpts, "StrawberryElephant") + '</select><select id="adBrMut">' + options(mutationOpts(true), "") + '</select><select id="adBrArea">' + options(AREA_OPTS, "Shaft") + "</select></div>";
    html += '<div class="grid-actions">' + btn("btn-gold btn-small", "🌟 Legendären schicken", "ad", "mkspawn", "Legendary") + btn("btn-pink btn-small", "💖 Mythischen schicken", "ad", "mkspawn", "Mythic") + "</div>";
    html += '<div class="grid-actions">' + btn("btn-purple btn-small", "🎪 Auf Laufband spawnen", "ad", "brspawn") + btn("btn-green btn-small", "🏠 In die Basis geben", "ad", "brbase") + btn("btn-blue btn-small", "📦 In die Aufbewahrung", "ad", "brreserve") + btn("btn-orange btn-small", "Laufband leeren", "ad", "clearmarket") + "</div>";
    var brs = d.Managers.filter(function (m) {
      return !!m.Brainrot;
    });
    if (brs.length > 0) {
      html += '<div class="note">Deine Brainrots:</div><div class="grid-actions">';
      brs.forEach(function (m) {
        var b = F.brainrotDef(m.Brainrot);
        var mut = F.mutationDef(m.Mutation);
        html += btn("btn-red btn-small", "🗑️ " + (mut ? mut.Icon : "") + b.Icon + " " + esc(b.Name) + " · " + (m.AssignedTo ? stationShort(m.AssignedTo) : "Reserve"), "ad", "brtake", m.Id);
      });
      html += btn("btn-red btn-small", "Alle Brainrots löschen", "ad", "brtakeall") + "</div>";
    }
    html += "</div>";
    // Spieler, Aufgaben, Truhen
    html += '<div class="admin-sec"><h3>📈 Spieler-Level, Aufgaben & Truhen</h3><div class="field"><input id="adXp" value="1000" size="8" inputmode="numeric" />' + btn("btn-green btn-small", "XP geben", "ad", "xp") + btn("btn-green btn-small", "+1 Level", "ad", "plevel", "1") + btn("btn-green btn-small", "+10 Level", "ad", "plevel", "10") + '</div><div class="grid-actions">' + btn("btn-gold btn-small", "✅ Aufgaben abschließen", "ad", "quests") + btn("btn-blue btn-small", "📖 Anleitung überspringen", "ad", "tutskip");
    C.Progress.Chest.Kinds.forEach(function (k) {
      html += btn("btn-orange btn-small", "🎁 " + k.Name, "ad", "chest", k.Id);
    });
    html += "</div></div>";
    // Kampf
    if (IM.Combat && IM.Combat.data()) {
      var Cb = IM.Combat;
      var cd = Cb.data();
      var ch = IM.Fight && IM.Fight.cheat ? IM.Fight.cheat : null;
      html += '<div class="admin-sec"><h3>⚔️ Kampf</h3><div class="note">🏆 ' + cd.Trophies + " · 💪 Kampf-Level " + Cb.clevel().level + " · Rating " + cd.Rating + " " + Cb.tier(cd.Rating).Icon + "</div>";
      html += '<div class="field"><input id="adTro" value="1000" size="8" inputmode="numeric" />' + btn("btn-gold btn-small", "🏆 Pokale geben", "ad", "trophies") + btn("btn-red btn-small", "Pokale auf 0", "ad", "zerotrophies") + "</div>";
      html += '<div class="grid-actions">' + btn("btn-green btn-small", "✨ Alle Kräfte", "ad", "allpowers") + btn("btn-red btn-small", "Kräfte zurücksetzen", "ad", "nopowers") + btn("btn-gold btn-small", "Meisterschaft max", "ad", "mastery") + btn("btn-green btn-small", "Kampf-Level max", "ad", "clevel") + btn("btn-green btn-small", "Liga ganz frei", "ad", "ladderall") + btn("btn-red btn-small", "Liga zurücksetzen", "ad", "ladderreset") + "</div>";
      html += '<div class="field"><input id="adRat" value="1500" size="6" inputmode="numeric" />' + btn("btn-purple btn-small", "Rating setzen", "ad", "rating") + "</div>";
      if (ch) {
        html += '<div class="note">Nur gegen Bots (im Spieler-Duell bleibt es fair):</div><div class="grid-actions">' + btn(ch.god ? "btn-red btn-small" : "btn-purple btn-small", "🛡️ Unbesiegbar" + (ch.god ? " ✕" : ""), "ad", "ftcheat", "god") + btn(ch.noCd ? "btn-red btn-small" : "btn-purple btn-small", "⏱️ Kräfte ohne Wartezeit" + (ch.noCd ? " ✕" : ""), "ad", "ftcheat", "noCd") + btn(ch.hit ? "btn-red btn-small" : "btn-purple btn-small", "💥 Ein Schlag K.O." + (ch.hit ? " ✕" : ""), "ad", "ftcheat", "hit") + "</div>";
        if (world())
          html += '<div class="field"><select id="adFoe">' + options(Cb.LADDER.map(function (b, i) {
            return [String(i), (i + 1) + ". " + b.Name];
          }), String(Cb.LADDER.length - 1)) + "</select>" + btn("btn-red btn-small", "⚔️ Kampf starten", "ad", "fightstart") + "</div>";
      }
      html += "</div>";
      // Überfälle, Weltboss, Kopfgeld
      if (IM.Raid && IM.Boss && world()) {
        html += '<div class="admin-sec"><h3>🥷 Überfälle & 🐲 Weltboss</h3><div class="grid-actions">' + btn("btn-gold btn-small", "🗝️ Dietriche voll", "ad", "rdpicks") + btn("btn-blue btn-small", "🏚️ Neue Beute bei Rivalen", "ad", "rdnew") + btn("btn-green btn-small", "🛡️ Schutz 1 Stunde", "ad", "rdshield", "3600") + btn("btn-red btn-small", "Schutz aus", "ad", "rdshield", "0") + btn("btn-orange btn-small", "🚨 Test-Überfall ansehen", "ad", "rdtest") + "</div>";
        html += '<div class="grid-actions">' + btn("btn-gold btn-small", "🎒 Je 5 Items", "ad", "items", "5") + btn("btn-red btn-small", "🎒 Items löschen", "ad", "itemsclear") + btn("btn-purple btn-small", "💰 Einsatz-Duell gegen Bot testen", "ad", "staketest") + "</div>";
        html += '<div class="note">Weltboss nur für dich rufen:</div><div class="grid-actions">';
        IM.Boss.KINDS.forEach(function (k, i) {
          html += btn("btn-red btn-small", k.Icon + " " + k.Name, "ad", "bossnow", String(i));
        });
        html += btn("btn-blue btn-small", "🔁 Boss nochmal erlauben", "ad", "bossagain") + "</div>";
        html += '<div class="note">Meteorit rufen (nur für dich):</div><div class="grid-actions">' + IM.Meteor.KINDS.map(function (k, i) {
          return btn("btn-orange btn-small", k.Icon + " " + k.Name, "ad", "meteor", String(i));
        }).join("") + "</div>";
        if (IM.Sky) {
          html += '<div class="note">🕐 Tageszeit (nur bei dir):</div><div class="grid-actions">' + [["0.02", "🌅 Morgen"], ["0.25", "☀️ Mittag"], ["0.595", "🌇 Abend"], ["0.8", "🌙 Nacht"], ["echt", "🔁 Wie bei allen"]].map(function (t) {
            return btn("btn-blue btn-small", t[1], "ad", "skytime", t[0]);
          }).join("") + "</div>";
          html += '<div class="note">🌦️ Wetter (nur bei dir, ohne Bonus):</div><div class="grid-actions">' + IM.Sky.KINDS.map(function (k) {
            return btn("btn-cyan btn-small", k.Icon + " " + k.Name, "ad", "skyweather", k.Id);
          }).join("") + btn("btn-cyan btn-small", "🔁 Wie bei allen", "ad", "skyweather", "echt") + "</div>";
        }
        if (IM.Play && IM.Play.ready()) {
          html += '<div class="note">🗺️ Zu einem Ort springen:</div><div class="grid-actions">' + IM.Play.places().map(function (p) {
            return btn("btn-green btn-small", p.icon + " " + p.name, "ad", "goplace", p.id);
          }).join("") + "</div>";
          html += '<div class="note">🎒 Extras:</div><div class="grid-actions">' + [["spin", "🎡 +5 Drehs"], ["jackpot", "👑 Jackpot drehen"], ["pass", "🎫 +5 Pass-Stufen"], ["fish", "🐟 Album füllen"], ["all", "🔓 Alles freischalten"], ["reset", "♻️ Extras zurücksetzen"]].map(function (t) {
            return btn("btn-pink btn-small", t[1], "ad", "extra", t[0]);
          }).join("") + [["chicken", "🐔 Goldhuhn jetzt"], ["ghost", "👻 Geisterstunde"], ["nugget", "✨ Nuggets neu"], ["hai", "🦈 Nächster Fisch: Hai"], ["mond", "🐳 Nächster Fisch: Mondwal"], ["fever", "🔥 Fieber jetzt"], ["park", "🎬 Film: Mega-Park"], ["night", "🎬 Film: Erste Nacht"], ["filmisles", "🎬 Film: Himmelsinseln"], ["filmneu", "🎬 Video: nur das Neue"], ["tour", "🧭 Tour von vorn"], ["tournext", "🧭 Tour: Schritt fertig"], ["learn", "👆 Üben wieder an"], ["fireworks", "🎆 Feuerwerk"], ["map", "🗺️ Schatzsuche"], ["weekend", "🎉 Wochenende an/aus"], ["vein", "🌟 Goldader jetzt"], ["crystals", "💠 Kristalle nachwachsen"], ["isles", "🏝️ Hoch zu den Inseln"], ["dance", "🪩 Tanzspiel starten"], ["shards", "💠 +100 Splitter"], ["clothes", "👕 Alle Kleidung"], ["noclothes", "👕 Schrank leeren"], ["ward", "👕 Kleiderschrank"]].map(function (t) {
            return btn("btn-cyan btn-small", t[1], "ad", "fun", t[0]);
          }).join("") + "</div>";
        }
        html += '<div class="note">Teppich testen – so lang wie bei … Spielern:</div><div class="grid-actions">' + [1, 2, 4, 6, 8].map(function (n) {
          return btn("btn-red btn-small", "👥 " + n, "ad", "belttest", String(n));
        }).join("") + btn("btn-blue btn-small", "Wie echt", "ad", "belttest", "0") + "</div>";
        html += '<div class="field"><input id="adStr" value="5" size="4" inputmode="numeric" />' + btn("btn-purple btn-small", "🎯 PvP-Siegesserie setzen (Kopfgeld)", "ad", "pvpstreak") + "</div></div>";
      }
      // Szenen
      if (IM.Cinema && world()) {
        html += '<div class="admin-sec"><h3>🎬 Szenen ansehen</h3><div class="grid-actions">' + btn("btn-gold btn-small", "🎬 Anleitung", "ad", "scene", "intro") + btn("btn-gold btn-small", "🏠 Startbildschirm", "ad", "scene", "title") + btn("btn-purple btn-small", "⭐ Rebirth", "ad", "scene", "rebirth") + btn("btn-orange btn-small", "🥚 Ei", "ad", "scene", "hatch") + btn("btn-blue btn-small", "👔 Legendärer Manager", "ad", "scene", "manager") + btn("btn-pink btn-small", "🧠 Brainrot", "ad", "scene", "brainrot") + btn("btn-green btn-small", "⛏️ Neue Ebene", "ad", "scene", "level") + btn("btn-gold btn-small", "🎁 Goldtruhe", "ad", "scene", "chest:Gold") + btn("btn-cyan btn-small", "💎 Diamanttruhe", "ad", "scene", "chest:Diamond") + btn("btn-green btn-small", "⏰ Willkommen zurück", "ad", "scene", "back") + btn("btn-blue btn-small", "🤝 Erster Manager", "ad", "scene", "hire") + btn("btn-red btn-small", "🚨 Bestohlen", "ad", "scene", "robbed") + btn("btn-purple btn-small", "🥷 Beute", "ad", "scene", "heist") + btn("btn-gold btn-small", "👑 Jackpot", "ad", "scene", "jackpot") + '</div><div class="note">Kräfte und ihre Ultimates:</div><div class="grid-actions">';
        Cb.POWERS.forEach(function (p) {
          html += btn("btn-red btn-small", p.Icon + " " + p.Name, "ad", "scene", "power:" + p.Id);
        });
        html += "</div></div>";
      }
    }
    html += '<div class="admin-sec"><h3>♻️ Spielstand</h3>' + btn("btn-red btn-small", "Spielstand zurücksetzen", "resetSave") + "</div>";
    void now;
    return html;
  };

  function val(id) {
    var el = $(id);
    return el ? el.value : "";
  }

  /** Szene nur ansehen – am Spielstand ändert sich nichts */
  function adminScene(id) {
    var Cn = IM.Cinema;
    if (!Cn || !world() || (IM.Fight && IM.Fight.active())) return [false, "Szenen gehen gerade nicht"];
    U.closePanel();
    ensureAudio();
    var ok = false;
    if (id === "intro") ok = Cn.intro(null);
    else if (id === "title") {
      Cn.title();
      ok = true;
    } else if (id === "rebirth") ok = Cn.rebirth(fmt(F.rebirthMultiplier(G.data.Rebirths + 1)), null);
    else if (id === "level") ok = Cn.level(Math.max(1, Math.min(G.data.Shafts.length, 5)), null);
    else if (id === "hatch") {
      var egg = C.Eggs[C.Eggs.length - 1];
      var pets = egg.Chances.slice().sort(function (x, y) {
        return x.Chance - y.Chance;
      });
      ok = Cn.hatch(egg.Color, null, hatchList({ Pets: [{ Pet: pets[0].Pet, Chance: pets[0].Chance }] }), null);
    } else if (id === "manager") ok = Cn.reveal({ Id: "m0", Name: "Test-Manager", Rarity: "Legendary", Area: "Shaft", Ability: "", Uid: Math.floor(Math.random() * 1e6), Look: Math.floor(Math.random() * 1e6) }, null);
    else if (id === "brainrot") {
      var bl = C.Brainrots.List;
      var br = bl[Math.floor(Math.random() * bl.length)];
      ok = Cn.reveal({ Id: "m0", Name: br.Name, Rarity: br.Rarity, Brainrot: br.Id, Area: "Shaft", Uid: 1 }, null);
    } else if (id.indexOf("chest:") === 0) {
      var ck = IM.Progress.chestKind(id.slice(6));
      ok = Cn.chest(ck.Id || id.slice(6), ck.Color, money(B.new(1234567)), ck.Name, null);
    } else if (id === "back") ok = Cn.back(money(B.new(1234567)), F.formatDuration(28800), null);
    else if (id === "hire" || id === "robbed" || id === "heist") {
      var tm = G.data.Managers[0] || { Id: "m0", Name: "Test-Manager", Rarity: "Epic", Area: "Shaft", Look: Math.floor(Math.random() * 1e6) };
      ok = id === "hire" ? Cn.hire(tm, null) : id === "robbed" ? Cn.robbed("Diebes-Dora", tm, null) : Cn.heist(tm, false, null);
    } else if (id === "jackpot") ok = Cn.jackpot("1 Stunde Geld + 5 💎", null);
    else if (id.indexOf("power:") === 0) ok = Cn.power(id.slice(6), null);
    return ok === false ? [false, "Die Szene kann gerade nicht laufen"] : [true, null];
  }

  function adminCommand(cmd, arg) {
    var A = G.admin;
    var r;
    switch (cmd) {
      case "cash": {
        var amount = B.parse(val("adCash"));
        r = amount ? A.cash(amount) : [false, "Ungültiger Betrag (z. B. 1.5M oder 2e30)"];
        break;
      }
      case "multcash": r = A.multCash(10); break;
      case "halfcash": r = A.halfCash(); break;
      case "zerocash": r = A.zeroCash(); break;
      case "gems": r = A.gems(parseInt(val("adGems"), 10)); break;
      case "zerogems": r = A.zeroGems(); break;
      case "levels1": r = A.addLevels(1); break;
      case "levels10": r = A.addLevels(10); break;
      case "unlockall": r = A.unlockAll(); break;
      case "maxupgrades": r = A.maxUpgrades(); break;
      case "resetupgrades": r = A.resetUpgrades(); break;
      case "cooldowns": r = A.cooldowns(); break;
      case "managergive": r = A.giveManager(val("adMgrArea"), val("adMgrRarity"), val("adMgrMut") === "None" ? null : val("adMgrMut")); break;
      case "managers": r = A.managersEverywhere(val("adMgrRarity") || "Common"); break;
      case "firemanagers":
        U.confirm("Wirklich ALLE Manager entlassen?", function () {
          result(A.fireManagers());
        });
        return;
      case "rebirth": r = A.rebirth(); break;
      case "rebirth1": r = A.rebirthAdd(1); break;
      case "rebirth10": r = A.rebirthAdd(10); break;
      case "zerorebirth": r = A.zeroRebirth(); break;
      case "boostcash": r = A.boost("Cash", 900); break;
      case "boostspeed": r = A.boost("Speed", 900); break;
      case "petgive": r = A.givePet(val("adPet")); break;
      case "allpets": r = A.allPets(); break;
      case "petslots": r = A.petSlots(); break;
      case "pettake":
        U.confirm("Wirklich ALLE Pets löschen?", function () {
          result(A.clearPets());
        });
        return;
      case "event": r = A.event(arg); break;
      case "daily": r = A.daily(); break;
      case "offline": r = A.offline(parseInt(arg, 10)); break;
      case "luck": r = A.luck(parseInt(val("adLuck"), 10), parseInt(val("adLuckDur"), 10)); break;
      case "luckoff": r = A.luck(1, 0); break;
      case "brspawn": r = A.brainrotSpawn(val("adBr"), val("adBrMut") || undefined, val("adBrArea")); break;
      case "brbase": r = A.brainrotGive(val("adBr"), val("adBrMut") || "None", val("adBrArea"), "base"); break;
      case "brreserve": r = A.brainrotGive(val("adBr"), val("adBrMut") || "None", val("adBrArea"), "reserve"); break;
      case "clearmarket": r = A.clearMarket(); break;
      case "brtake": r = A.brainrotTake(arg); break;
      case "brtakeall": r = A.brainrotTakeAll(); break;
      case "xp": r = A.xp(parseInt(val("adXp"), 10)); break;
      case "plevel": r = A.playerLevel(parseInt(arg, 10)); break;
      case "quests": r = A.finishQuests(); break;
      case "tutskip": r = A.skipTutorial(); break;
      case "chest": r = A.chest(arg); break;
      case "trophies": r = A.trophies(parseInt(val("adTro"), 10)); break;
      case "zerotrophies": r = A.zeroTrophies(); break;
      case "allpowers": r = A.allPowers(true); break;
      case "nopowers": r = A.allPowers(false); break;
      case "mastery": r = A.maxMastery(); break;
      case "clevel": r = A.maxCombatLevel(); break;
      case "ladderall": r = A.ladder(true); break;
      case "ladderreset": r = A.ladder(false); break;
      case "rating": r = A.rating(parseInt(val("adRat"), 10)); break;
      case "ftcheat": {
        var ck = IM.Fight.cheat;
        ck[arg] = !ck[arg];
        r = [true, (arg === "god" ? "🛡️ Unbesiegbar" : arg === "noCd" ? "⏱️ Keine Wartezeit" : "💥 Ein Schlag K.O.") + (ck[arg] ? ": an (ab dem nächsten Kampf)" : ": aus")];
        break;
      }
      case "fightstart":
        r = IM.Fight.startLadder(parseInt(val("adFoe"), 10)) === false ? [false, "Der Kampf kann gerade nicht starten"] : [true, null];
        break;
      case "scene": r = adminScene(arg); break;
      case "mkspawn":
        r = G.spawnMarket ? [!!G.spawnMarket({ Rarity: arg }), "🌟 Kommt aufs Laufband – großer Auftritt!"] : [false, "Geht nicht"];
        break;
      case "items": r = IM.Items.admin.all(5); break;
      case "itemsclear": r = IM.Items.admin.clear(); break;
      case "staketest":
        U.closePanel();
        r = IM.Items.admin.test();
        break;
      case "rdpicks": r = IM.Raid.admin.picks(); break;
      case "rdnew": r = IM.Raid.admin.refresh(); break;
      case "rdshield": r = IM.Raid.admin.shield(parseInt(arg, 10) || 0); break;
      case "rdtest":
        U.closePanel();
        r = IM.Raid.admin.test();
        break;
      case "bossnow":
        r = IM.Boss.admin.call(arg);
        if (r[0]) {
          U.closePanel();
          var bj = IM.Boss.join();
          if (!bj[0]) r = bj;
        }
        break;
      case "bossagain": r = IM.Boss.admin.again(); break;
      case "meteor": r = IM.Meteor.admin.call(arg); break;
      case "goplace": r = IM.Play.admin.go(arg); if (r[0]) U.closePanel(); break;
      case "fun": if (arg === "vein") { r = IM.Dig.admin(); } else if (arg === "crystals") r = IM.Isles.reset(); else if (arg === "isles") r = IM.Isles.go(true); else if (arg === "dance") r = IM.Dance.start(); else if (arg === "shards") r = IM.Look.admin("shards"); else if (arg === "clothes") r = IM.Look.admin("all"); else if (arg === "noclothes") r = IM.Look.admin("reset"); else if (arg === "ward") r = IM.Look.admin("open"); else if (arg === "map") { r = IM.More.startHunt(true); if (r[0]) U.closePanel(); } else if (arg === "weekend") { IM.More.force = !IM.More.force; r = [true, IM.More.weekend() ? "🎉 Wochenend-Bonus an" : "Wochenend-Bonus aus"]; } else if (arg === "fever") r = IM.Show.fever(); else if (arg === "filmneu") { U.closePanel(); r = [IM.Cinema.intro(null, "Goldader"), "🎬 Video: das Neue"]; } else if (arg === "tour") r = IM.Progress.restartTour(); else if (arg === "tournext") { var tq0 = IM.Progress.tourQuest(); r = tq0 ? [true, "🧭 Schritt fertig – jetzt abholen!"] : [false, "Die Tour läuft gerade nicht"]; if (tq0) tq0.Done = true; } else if (arg === "learn") { delete IM.Extra.data().Seen.digtut; delete IM.Extra.data().Seen.dancetut; r = [true, "👆 Hack-Spiel und Tanzspiel zeigen wieder, wie es geht"]; } else if (arg === "filmisles") r = IM.Show.film("isles"); else if (arg === "park" || arg === "night") r = IM.Show.film(arg); else if (arg === "fireworks") { IM.Show.fireworks(12); r = [true, "🎆 Feuerwerk!"]; } else r = arg === "chicken" ? IM.Fun.chicken() : arg === "ghost" ? IM.Fun.ghostReset() : arg === "nugget" ? IM.Fun.nugReset() : IM.Fun.forceFish(arg); break;
      case "extra": r = IM.Extra.admin.run(arg); break;
      case "skytime": r = IM.Sky.admin.time(arg); break;
      case "skyweather": r = IM.Sky.admin.weather(arg); break;
      case "belttest":
        IM.Belt.test = parseInt(arg, 10) || 0;
        r = [true, IM.Belt.test ? "👥 Teppich wie bei " + IM.Belt.test + " Spielern" : "👥 Teppich wieder normal"];
        break;
      case "pvpstreak": {
        var sk = Math.max(0, Math.min(100, parseInt(val("adStr"), 10) || 0));
        IM.Combat.data().PvpStreak = sk;
        r = [true, "🎯 Siegesserie: " + sk + " – Kopfgeld " + IM.Combat.bounty(sk) + " Pokale"];
        break;
      }
      default: r = [false, "Unbekannter Befehl"];
    }
    // Rebirth/Brainrot-Popups etc. melden sich selbst
    if (cmd === "brspawn" && r[0]) r = [true, "🎪 Brainrot läuft aufs Laufband!"];
    if ((cmd === "brbase" || cmd === "brreserve") && r[0]) r = [true, null];
    result(r, "purchase");
    U.mineSig = "";
    G.save();
  }

  // ------------------------------------------------------------------
  // Aktionen
  // ------------------------------------------------------------------
  function setAdmin(on) {
    U.adminUnlocked = on;
    try {
      if (on) root.localStorage.setItem(C.Data.AdminKey, "1");
      else root.localStorage.removeItem(C.Data.AdminKey);
    } catch (e) {
      /* egal */
    }
  }

  // Schnell-Chat (nur vorgegebene Sätze – kindersicher)
  function chatPop() {
    var el = $("chatPop");
    if (el || !IM.Net) return el;
    el = doc.createElement("div");
    el.id = "chatPop";
    el.className = "chat-pop";
    el.hidden = true;
    var html = '<div class="chat-emotes">';
    IM.Net.EMOTES.forEach(function (e, i) {
      html += '<button class="btn btn-small btn-gold" data-action="emote" data-arg="' + i + '">' + e + "</button>";
    });
    if (IM.Play && IM.Play.ready())
      IM.Play.DANCES.forEach(function (d, i) {
        html += '<button class="btn btn-small btn-pink" title="' + esc(d.Name) + '" data-action="dance" data-arg="' + i + '">' + d.Icon + "</button>";
      });
    html += '</div><div class="chat-list">';
    IM.Net.PHRASES.forEach(function (ph, i) {
      html += '<button class="btn btn-small btn-cyan" data-action="chatSay" data-arg="' + i + '">' + esc(ph) + "</button>";
    });
    html += "</div>";
    el.innerHTML = html;
    $("app").appendChild(el);
    return el;
  }
  function toggleChatPop() {
    var el = chatPop();
    if (!el) return;
    el.hidden = !el.hidden;
    if (!el.hidden) {
      var b = $("chatBtn");
      if (b) {
        var r = b.getBoundingClientRect();
        if (doc.body.classList.contains("mode3d")) {
          el.style.top = Math.round(r.bottom + 6) + "px";
          el.style.right = Math.round(root.innerWidth - r.right) + "px";
          el.style.bottom = "auto";
          el.style.left = "auto";
        } else {
          el.style.bottom = Math.round(root.innerHeight - r.top + 6) + "px";
          el.style.left = Math.max(6, Math.round(r.left - 120)) + "px";
          el.style.top = "auto";
          el.style.right = "auto";
        }
      }
    }
  }
  function hideChatPop() {
    var el = $("chatPop");
    if (el) el.hidden = true;
  }
  U.hideChatPop = hideChatPop;

  var ACTIONS = {
    panel: function (a) {
      U.openPanel(a);
    },
    close: function () {
      U.closePanel();
    },
    section: function (a) {
      var before = currentSection();
      var sec = before + parseInt(a, 10);
      sec = F.clamp(sec, 1, deepestSection());
      U.section = sec === deepestSection() ? null : sec;
      var w = world();
      if (w && sec !== before) w.focusTop();
    },
    mineView: function () {
      var w = world();
      if (w) w.toggleMineView();
    },
    mvScroll: function (a) {
      var w = world();
      if (w) w.mvScroll(parseInt(a, 10) || 0);
    },
    respawn: function () {
      var w = world();
      if (!w) return;
      w.toggleMineView(false);
      U.closePanel();
      w.respawn();
    },
    work: function (key) {
      var r = G.work(key);
      if (!r[0] && r[1]) U.toast(r[1], "warn");
    },
    upg: function (key) {
      U.ps.upgKey = key;
      U.openPanel("upgrades");
    },
    upgKey: function (key) {
      U.ps.upgKey = key;
    },
    buyAmount: function (a) {
      U.buyAmount = parseInt(a, 10);
    },
    buyTrack: function (key, track, amount) {
      result(G.upgrade(key, track, parseInt(amount, 10)));
    },
    unlock: function () {
      result(G.unlockShaft());
    },
    buyMarket: function (uid) {
      var r = G.buyMarket(parseInt(uid, 10));
      if (!r[0]) U.toast(r[1], "warn");
      else play("purchase");
    },
    boostAll: function () {
      var r = G.activateAll();
      result(r);
    },
    assignBest: function () {
      result(G.assignBest());
    },
    mgrStation: function (key) {
      U.ps.mgrStation = key || null;
      U.ps.mgrLimit = 60;
      if (U.panel !== "managers") U.openPanel("managers");
    },
    mgrTab: function (t) {
      U.ps.mgrTab = t;
      U.ps.mgrLimit = 60;
    },
    mgrMore: function () {
      U.ps.mgrLimit += 60;
    },
    mgrAbility: function (id) {
      result(G.activateAbility(id));
    },
    mgrAssign: function (id, key) {
      if (!key) {
        var m = F.findManager(G.data, id);
        if (!m) return;
        key = G.firstFreeStation(m.Area);
        if (!key) {
          U.toast("Keine freie Station – tippe in der Mine auf einen Manager-Platz, um zu tauschen.", "warn");
          return;
        }
      }
      result(G.assign(id, key));
    },
    mgrUnassign: function (id) {
      result(G.unassign(id));
    },
    mgrFire: function (id) {
      var m = F.findManager(G.data, id);
      if (!m) return;
      U.confirm(m.Name + " (" + F.rarityDef(m.Rarity).Name + ") wirklich entlassen?", function () {
        result(G.fire(id));
      }, "Entlassen");
    },
    rebirth: function () {
      U.confirm("Rebirth machen? Geld, Ebenen und Upgrades werden zurückgesetzt – dafür verdienst du für immer x" + C.Rebirth.IncomeFactor + " mehr!", function () {
        var r = G.rebirth(false);
        if (!r[0]) U.toast(r[1], "warn");
        else U.closePanel();
      }, "⭐ Rebirth!");
    },
    shopItem: function (id) {
      result(G.buyGemItem(id), "purchase");
    },
    daily: function () {
      result(G.claimDaily(), "reveal");
    },
    hatchSkip: function () {
      if (hatchSkip) hatchSkip();
    },
    eggAgain: function (id, n) {
      U.closePopup();
      var r = G.openEgg(id, parseInt(n, 10));
      if (!r[0]) U.toast(r[1], "warn");
    },
    egg: function (id, n) {
      var r = G.openEgg(id, parseInt(n, 10));
      if (!r[0]) U.toast(r[1], "warn");
    },
    petToggle: function (uid) {
      var p = G.findPet(uid);
      if (p) result(G.equipPet(uid, !p.Equipped), "click");
    },
    petRelease: function (uid) {
      var p = G.findPet(uid);
      var def = p ? F.petDef(p.Pet) : null;
      if (!def) return;
      U.confirm(def.Icon + " " + def.Name + " wirklich freilassen?", function () {
        result(G.releasePet(uid));
      }, "Freilassen");
    },
    petBest: function () {
      result(G.equipBest(), "purchase");
    },
    petWeak: function (rarity) {
      U.confirm("Alle nicht ausgerüsteten " + (rarity === "Common" ? "gewöhnlichen" : "gewöhnlichen und ungewöhnlichen") + " Pets freilassen?", function () {
        result(G.releaseWeak(rarity));
      }, "Freilassen");
    },
    petSlot: function () {
      result(G.buyPetSlot(), "purchase");
    },
    players: function () {
      U.openPanel("players");
    },
    introFilm: function (from) {
      U.closePanel();
      ensureAudio();
      if (!IM.Cinema || !IM.Cinema.intro(null, from)) U.toast("Das Video kann gerade nicht laufen.", "warn");
    },
    menuTab: function (t) {
      U.ps.menuTab = t;
      U.refreshPanel(true);
    },
    fullGuide: function () {
      IM.Full.guide();
    },
    fullOpt: function (v) {
      if (IM.Full) IM.Full.set(v === "1");
      U.refreshPanel(true);
    },
    thumbOpt: function (arg) {
      var a = String(arg).split(":");
      if (IM.Touch) IM.Touch.set(a[0], parseInt(a[1], 10) || 0);
      U.layout3d();
      U.refreshPanel(true);
    },
    setOpt: function (key, v) {
      var n = parseInt(v, 10);
      IM.Audio.setOpt(key, key === "cuts" ? n : n === 1);
      U.refreshPanel(true);
    },
    setName: function () {
      if (!IM.Net) return;
      var r = IM.Net.setName(val("nameBox"));
      if (r[0]) {
        U.toast("👤 Dein Name ist jetzt " + r[1], "success");
        var nb = $("nameBox");
        if (nb) nb.value = r[1];
        G.save();
      } else U.toast(r[1], "warn");
    },
    randomName: function () {
      if (!IM.Net) return;
      var nb = $("nameBox");
      if (nb) nb.value = IM.Net.randomName();
    },
    chatMenu: function () {
      toggleChatPop();
    },
    chatSay: function (i) {
      if (IM.Net && IM.Net.chat(parseInt(i, 10))) {
        play("click");
        hideChatPop();
      }
    },
    emote: function (i) {
      if (IM.Net && IM.Net.emote(parseInt(i, 10))) {
        play("click");
        hideChatPop();
      }
    },
    quality: function (q) {
      var w = world();
      if (!w || !w.setQuality) return;
      var reload = q === "auto" ? w.setQuality(0, true) : w.setQuality(parseInt(q, 10), false);
      U.toast("🎨 Grafik: " + w.getQuality().name, "info");
      if (reload) {
        G.save();
        root.setTimeout(function () {
          root.location.reload();
        }, 400);
      }
    },
    sound: function () {
      G.data.Settings.Sound = !G.data.Settings.Sound;
      G.save();
    },
    saveNow: function () {
      if (G.save()) U.toast("💾 Gespeichert!", "success");
      else U.toast("Speichern nicht möglich", "warn");
    },
    exportSave: function () {
      U.ps.exportCode = G.exportSave();
    },
    copyExport: function () {
      var text = U.ps.exportCode;
      var done = function () {
        U.toast("📋 Code kopiert!", "success");
      };
      try {
        if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
          root.navigator.clipboard.writeText(text).then(done, function () {
            fallbackCopy();
          });
        } else {
          fallbackCopy();
        }
      } catch (e) {
        fallbackCopy();
      }
      function fallbackCopy() {
        var box = $("exportBox");
        if (box) {
          box.focus();
          box.select();
          try {
            doc.execCommand("copy");
            done();
          } catch (err) {
            U.toast("Bitte den Code markieren und kopieren", "info");
          }
        }
      }
    },
    importSave: function () {
      var text = val("importBox");
      if (!text.trim()) {
        U.toast("Bitte zuerst einen Code einfügen", "warn");
        return;
      }
      U.confirm("Deinen aktuellen Spielstand durch den Code ersetzen?", function () {
        var r = G.importSave(text);
        result(r);
        if (r[0]) {
          U.closePanel();
          resetView();
        }
      }, "Laden");
    },
    resetSave: function () {
      U.confirm("Wirklich ALLES löschen und neu anfangen? Das kann nicht rückgängig gemacht werden!", function () {
        G.resetSave();
        U.closePanel();
        resetView();
        U.toast("♻️ Neuer Spielstand", "info");
      }, "Alles löschen");
    },
    adminUnlock: function () {
      var code = val("adminCode").trim();
      if (code === C.Admin.Code) {
        setAdmin(true);
        U.toast("🛠️ Admin-Befehle freigeschaltet!", "gold");
        U.openPanel("admin");
      } else {
        U.toast("Falscher Code", "warn");
      }
    },
    adminLock: function () {
      setAdmin(false);
      U.toast("🔒 Admin gesperrt", "info");
    },
    ad: function (cmd, arg) {
      if (!U.adminUnlocked) return;
      adminCommand(cmd, arg);
    },
    adPower: function (id, on) {
      if (!U.adminUnlocked) return;
      result(G.admin.setPower(id, on === "1"));
    },
    adPass: function (id, on) {
      if (!U.adminUnlocked) return;
      result(G.admin.setPass(id, on === "1"));
    },
    popupClose: function () {
      U.closePopup();
    },
    confirmYes: function () {
      var fn = confirmYes;
      U.closePopup();
      if (fn) fn();
    },
    questsOpen: function () {
      U.ps.questsOpen = !U.ps.questsOpen;
      questSig = "";
      renderQuests();
      layoutQuests();
    },
    guideTap: function () {
      var q = G.data.Quests[0];
      if (q && q.Done) U.ACTIONS.quest(q.Id);
    },
    /** Pfeil zur aktuellen Station der Entdecker-Tour */
    tourGo: function () {
      U.closePopup();
      var q = IM.Progress.tourQuest();
      if (q && !q.Done) U.ACTIONS.quest(q.Id);
    },
    quest: function (id) {
      var P = IM.Progress;
      var r = P.claimQuest(id);
      if (!r[0]) {
        var q = null;
        G.data.Quests.forEach(function (x) {
          if (x.Id === id) q = x;
        });
        var g = q ? P.guideFor(q) : null;
        if (q && q.Tour && IM.Tips) IM.Tips.done("tour");
        if (g && g.kind === "place" && IM.Play && IM.Play.ready()) IM.Play.guideTo(g.place);
        else U.toast(g ? "👉 " + g.hint : r[1], "info");
      }
    },
    levelInfo: function () {
      var d = G.data;
      U.toast("⭐ Level " + d.PlayerLevel + ": +" + Math.round((F.levelBonus(d) - 1) * 100) + "% Einkommen. Noch " + fmt(B.new(F.xpNeeded(d.PlayerLevel) - d.Xp)) + " XP bis Level " + (d.PlayerLevel + 1) + "!", "info");
    },
    chest: function () {
      var r = IM.Progress.openChest();
      if (!r[0]) U.toast(r[1], "warn");
    },
    fullscreen: function () {
      if (IM.Full) IM.Full.enter();
      setTimeout(function () {
        if (!$("rotate").hidden) U.toast("Bitte dreh dein Gerät einfach quer 🔄 (Bildschirm-Drehsperre aus?)", "info");
      }, 1200);
    },
    offlineClaim: function (dbl) {
      var r = G.claimOffline(dbl === "1");
      if (!r[0]) {
        U.toast(r[1], "warn");
        return;
      }
      U.closePopup();
    },
  };
  U.ACTIONS = ACTIONS;

  function resetView() {
    var w = world();
    if (w) w.reset();
    U.section = null;
    U.mineSig = "";
    U.ps.exportCode = "";
    Object.keys(beltEls).forEach(function (uid) {
      var el = beltEls[uid];
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    beltEls = {};
    popupQueue = popupQueue.filter(function (p) {
      return p.kind !== "offline";
    });
  }
  U.resetView = resetView;

  function runAction(el) {
    var name = el.getAttribute("data-action");
    var fn = ACTIONS[name];
    if (!fn) return;
    if (el.disabled) return;
    try {
      fn(el.getAttribute("data-arg"), el.getAttribute("data-arg2"), el.getAttribute("data-arg3"));
    } catch (err) {
      if (root.console) root.console.error(err);
      U.toast("Hoppla, da ging etwas schief.", "warn");
    }
    // Popups und Fenster sofort aktualisieren
    U.afterAction();
  }
  U.afterAction = function () {
    if (U.panel) U.refreshPanel(true);
    updateHud();
  };

  U.setTouch = function (on) {
    on = !!on;
    if (U.touch === on) return;
    U.touch = on;
    doc.body.classList.toggle("touch", on);
    var t = $("touchUi");
    if (t) t.hidden = !on || !world();
    layoutSig = "";
  };

  // ------------------------------------------------------------------
  // 3D-Layout: Menü & Knöpfe nie unter der Geld-Anzeige oder dem Joystick
  // ------------------------------------------------------------------
  var layoutSig = "";
  // Meldungen und Karten immer genau unter der Anzeige oben
  function hudBottom() {
    var r = visibleRect($("hud"));
    if (r) doc.documentElement.style.setProperty("--hudb", Math.round(r.bottom + 8) + "px");
  }
  function visibleRect(el) {
    if (!el || el.hidden) return null;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  }
  function layout3d() {
    var hud = visibleRect($("hud"));
    var sb = $("sidebar") || doc.querySelector(".sidebar");
    var act = doc.querySelector(".actions");
    if (!hud || !sb || !act) return;
    var vh = root.innerHeight;
    var sig = [Math.round(hud.left), Math.round(hud.right), Math.round(hud.bottom), root.innerWidth, vh, U.touch ? 1 : 0, sb.querySelectorAll(".menu-btn:not([hidden])").length].join(",");
    if (sig === layoutSig) return;
    layoutSig = sig;
    root.setTimeout(hudBottom, 60);
    var bottomLimit = vh - 8;
    var joy = visibleRect($("joy"));
    if (joy) bottomLimit = Math.min(bottomLimit, joy.top - 10);
    var hudEl = $("hud");
    // Seitenleiste: erst oben links versuchen, bei Platzmangel als Raster
    sb.style.top = "";
    sb.classList.remove("sb-grid", "sb-grid3", "sb-4");
    var r = sb.getBoundingClientRect();
    if (r.top + sb.offsetHeight > bottomLimit) {
      sb.classList.add("sb-grid");
      if (r.top + sb.offsetHeight > bottomLimit) sb.classList.add("sb-grid3");
      sb.classList.toggle("sb-4", r.top + sb.offsetHeight > bottomLimit);
      r = sb.getBoundingClientRect();
    }
    act.style.top = "";
    var ra = act.getBoundingClientRect();
    // HUD so schmal machen, dass links und rechts alles daneben passt
    var side = Math.max(r.right + 8, root.innerWidth - ra.left + 8);
    var hudMax = Math.floor(root.innerWidth - 2 * side);
    hudEl.style.maxWidth = hudMax >= 260 ? hudMax + "px" : "";
    hud = visibleRect(hudEl) || hud;
    var below = Math.round(hud.bottom + 8);
    var top = r.right + 4 < hud.left ? r.top : below;
    sb.style.top = top + "px";
    if (top + sb.offsetHeight > bottomLimit && !sb.classList.contains("sb-grid")) sb.classList.add("sb-grid");
    // Aktionsknöpfe rechts
    act.style.top = (ra.left - 4 > hud.right ? ra.top : below) + "px";
  }
  // Aufgaben rechts unter den Aktionsknöpfen; passt es nicht, nur die wichtigste zeigen
  function layoutQuests() {
    var box = $("quests");
    var act = doc.querySelector(".actions");
    if (!box || !act) return;
    var ra = act.getBoundingClientRect();
    var top = Math.round(ra.bottom + 8);
    if (box.style.top !== top + "px") box.style.top = top + "px";
    var limit = root.innerHeight - 8;
    var jump = visibleRect($("jumpBtn"));
    var slow = visibleRect($("slowBtn"));
    if (jump) limit = Math.min(limit, jump.top - 8);
    if (slow) limit = Math.min(limit, slow.top - 8);
    // Platz für den Aktions-Knopf über dem Sprung-Knopf lassen
    if (jump && root.innerHeight >= 600) limit -= 74;
    var items = box.querySelectorAll(".q");
    // erst alle zeigen, dann von hinten ausblenden bis es passt
    for (var i = 0; i < items.length; i++) items[i].classList.remove("hide");
    var order = [];
    for (var k = items.length - 1; k >= 0; k--) order.push(items[k]);
    // fertige Aufgaben zuletzt ausblenden
    order.sort(function (x, y) {
      return (x.classList.contains("done") ? 1 : 0) - (y.classList.contains("done") ? 1 : 0);
    });
    var n = 0;
    while (box.getBoundingClientRect().bottom > limit && n < order.length - 1) {
      order[n].classList.add("extra", "hide");
      n++;
    }
  }
  U.layout3d = function () {
    layoutSig = "";
    layout3d();
  };

  // ------------------------------------------------------------------
  // Start & Schleife
  // ------------------------------------------------------------------
  var lastText = 0;
  var lastPanel = 0;

  U.init = function () {
    try {
      U.adminUnlocked = root.localStorage.getItem(C.Data.AdminKey) === "1";
    } catch (e) {
      U.adminUnlocked = false;
    }
    doc.addEventListener("pointerdown", function (e) {
      U.pointerDown = true;
      var a = ensureAudio();
      if (a && a.state === "suspended") {
        try {
          a.resume();
        } catch (err) {
          /* egal */
        }
      }
      void e;
    }, true);
    var up = function () {
      U.pointerDown = false;
    };
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("pointercancel", up, true);
    doc.addEventListener("click", function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest("[data-action]") : null;
      if (el) {
        // Klick auf ✕ eines Pets soll das Pet nicht umschalten
        e.stopPropagation();
        runAction(el);
        // 3D: Fokus vom angeklickten Knopf nehmen, damit die Leertaste springt
        if (e.detail > 0 && world() && el.blur) el.blur();
        return;
      }
      // Klick neben das Fenster schließt es
      if (t === $("overlay")) U.closePanel();
    });
    doc.addEventListener("keydown", onKey);
    root.addEventListener("resize", function () {
      updateBelt(true);
    });
  };

  // ------------------------------------------------------------------
  // Tastatur
  // ------------------------------------------------------------------
  var PANEL_KEYS = { u: "upgrades", m: "managers", r: "rebirth", s: "shop", t: "daily", p: "pets", o: "menu", k: "duel" };

  function workAllVisible() {
    if (!mineRefs) return;
    for (var i = mineRefs.first; i <= mineRefs.last; i++) G.work(F.shaftKey(i));
    G.work("Elevator");
    G.work("Warehouse");
  }

  function onKey(e) {
    var t = e.target;
    var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
    var typing = tag === "input" || tag === "textarea" || tag === "select";
    if (e.key === "Escape") {
      var w0 = world();
      if (popupOpen) U.closePopup();
      else if (U.panel) U.closePanel();
      else if (IM.Fight && IM.Fight.active()) IM.Fight.askQuit();
      else if (w0 && w0.mineView) w0.toggleMineView(false);
      if (typing && t.blur) t.blur();
      return;
    }
    if (typing) {
      if (e.key === "Enter" && t.id === "adminCode") ACTIONS.adminUnlock();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Enter/Leertaste auf fokussierten Ebenen, Karten usw.
    if ((e.key === "Enter" || e.key === " ") && t && t.getAttribute && t.getAttribute("data-action") && tag !== "button") {
      e.preventDefault();
      runAction(t);
      return;
    }
    if (tag === "button" && (e.key === "Enter" || e.key === " ")) return; // Browser klickt selbst
    // Popup offen: Enter = erster Knopf
    if (popupOpen) {
      if (e.key === "Enter") {
        var first = $("popupLayer").querySelector("button:not([disabled])");
        if (first) {
          e.preventDefault();
          runAction(first);
        }
      }
      return;
    }
    if (e.repeat && e.key !== " " && !/^[0-9]$/.test(e.key)) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (world()) {
      onKey3d(e, k);
      return;
    }
    if (PANEL_KEYS[k]) {
      if (U.panel === PANEL_KEYS[k]) U.closePanel();
      else U.openPanel(PANEL_KEYS[k]);
      e.preventDefault();
      return;
    }
    if (k === "x" && U.adminUnlocked) {
      if (U.panel === "admin") U.closePanel();
      else U.openPanel("admin");
      return;
    }
    if (U.panel) return; // restliche Tasten nur in der Mine
    if (/^[0-9]$/.test(k) && mineRefs) {
      var idx = mineRefs.first + (k === "0" ? 9 : parseInt(k, 10) - 1);
      if (idx <= mineRefs.last) ACTIONS.work(F.shaftKey(idx));
    } else if (k === "e" || k === "a") {
      ACTIONS.work("Elevator");
    } else if (k === "h" || k === "v") {
      ACTIONS.work("Warehouse");
    } else if (k === " ") {
      e.preventDefault();
      workAllVisible();
    } else if (k === "b") {
      ACTIONS.boostAll();
    } else if (k === "f") {
      ACTIONS.unlock();
    } else if (k === "ArrowLeft" || k === "PageUp") {
      ACTIONS.section("-1");
    } else if (k === "ArrowRight" || k === "PageDown") {
      ACTIONS.section("1");
    } else {
      return;
    }
    updateHud();
  }

  // 3D-Welt: WASD, Pfeile, Leertaste, Shift und E steuert world3d.js
  var PANEL_KEYS_3D = { u: "upgrades", m: "managers", r: "rebirth", g: "shop", t: "daily", p: "pets", o: "menu", k: "duel" };
  function onKey3d(e, k) {
    // Im Arena-Kampf steuert fight3d.js alle Tasten
    if (IM.Fight && IM.Fight.active()) return;
    if (e.repeat && !/^[0-9]$/.test(k)) return;
    var w = world();
    if (PANEL_KEYS_3D[k]) {
      if (U.panel === PANEL_KEYS_3D[k]) U.closePanel();
      else U.openPanel(PANEL_KEYS_3D[k]);
      e.preventDefault();
      updateHud();
      return;
    }
    if (k === "x" && U.adminUnlocked) {
      if (U.panel === "admin") U.closePanel();
      else U.openPanel("admin");
      return;
    }
    if (k === "c") {
      w.toggleMineView();
      return;
    }
    if (U.panel) return;
    if (/^[0-9]$/.test(k)) {
      var sec = currentSection();
      var idx = (sec - 1) * C.ShaftGen.SectionSize + (k === "0" ? 10 : parseInt(k, 10));
      if (idx <= G.data.Shafts.length) ACTIONS.work(F.shaftKey(idx));
    } else if (k === "q") {
      ACTIONS.work("Elevator");
    } else if (k === "h" || k === "v") {
      ACTIONS.work("Warehouse");
    } else if (k === "b") {
      ACTIONS.boostAll();
    } else if (k === "f") {
      ACTIONS.unlock();
    } else {
      return;
    }
    updateHud();
  }

  U.welcome = function () {
    var tap = U.touch ? "Tippe" : "Klicke";
    var ctrl = world()
      ? U.touch
        ? "🕹️ <b>Joystick</b> links = laufen · rechts <b>wischen</b> = Kamera · <b>⤒</b> = springen"
        : "⌨️ <b>WASD</b> = laufen · <b>Leertaste</b> = springen · <b>Maus ziehen</b> = Kamera"
      : "";
    U.popup(
      '<div class="popup welcome" style="--rc:var(--gold)"><h2>⛏️ Willkommen, Minenboss!</h2><div class="face">👷</div>' +
        "<p>Grabe Erz, verkaufe es und werde der <b>reichste Minenboss</b>!</p>" +
        (IM.Net ? '<p class="note">👥 Alle Spieler sind in <b>derselben Welt</b> – du heißt <b>' + esc(IM.Net.myName()) + "</b> (ändern unter ⚙️ Menü).</p>" : "") +
        '<p class="note">📖 Folge einfach der <b>Anleitung</b> – ' + tap + " auf das, was der <b>Pfeil</b> zeigt. Für jede Aufgabe gibt es Belohnungen!" +
        (ctrl ? "<br>" + ctrl : "") +
        "</p>" +
        '<div class="btns">' + btn("btn-green btn-big", "Los geht's!", "popupClose") + "</div></div>"
    );
  };

  U.frame = function () {
    if (!G.data) return;
    var nowMs = Date.now();
    var w = world();
    var full = nowMs - lastText > 200;
    if (w) {
      w.frame();
    } else {
      var sig = mineSignature();
      if (sig !== U.mineSig) {
        U.mineSig = sig;
        buildMine();
        updateMineTexts();
      }
      updateMineAnim();
      updateBelt(full);
    }
    if (full) {
      lastText = nowMs;
      updateHud();
      renderQuests();
      checkOrientation();
      if (w) {
        w.texts();
        layout3d();
        layoutQuests();
      } else updateMineTexts();
      // Zeit-Anzeigen
      var now = G.now();
      doc.querySelectorAll("[data-until]").forEach(function (el) {
        var t = parseFloat(el.getAttribute("data-until"));
        var text = F.formatDuration(t - now);
        if (el.textContent !== text) el.textContent = text;
      });
    }
    if (U.panel && nowMs - lastPanel > 400) {
      lastPanel = nowMs;
      U.refreshPanel(false);
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
