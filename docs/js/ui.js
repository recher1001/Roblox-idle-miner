/*
  UI
  ==
  Anzeige und Fenster: HUD, Aufgaben, Ausrüstung, Helfer, Neustart, Shop,
  Täglich, Pets, Menü, Admin, Popups und Meldungen. Die Welt zeichnet world3d.js.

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

  U.panel = null;
  U.ps = { mgrLimit: 60, exportCode: "" };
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
    if ((IM.Party && IM.Party.playing()) || (IM.Race && IM.Race.busy())) return false;
    var m = IM.Play && IM.Play.mode && IM.Play.mode();
    return !(m && (m.id === "dig" || m.id === "dance" || m.id === "fuse" || m.id === "talk"));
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
    if (!U.calm() || U.panel) return;
    var h = held.shift();
    if (h) h.fn();
    if (!held.length) {
      clearInterval(heldT);
      heldT = 0;
    }
  }
  /**
   * Kleine Meldung am rechten Rand (nie mitten im Bild).
   * go = Funktion: Antippen bringt einen hin (Pfeil, Fenster ...)
   */
  U.toast = function (text, kind, go) {
    var box = $("toasts");
    if (!box) return;
    // offenes Fenster: nur Antworten auf das, was man selbst drückt
    if (kind !== "warn" && (!U.calm() || (U.panel && kind !== "success"))) {
      hold(text, function () {
        U.toast(text, kind, go);
      });
      return;
    }
    // dieselbe Meldung nicht doppelt zeigen
    for (var i = box.children.length - 1; i >= 0; i--) if (box.children[i].textContent.replace(" ›", "") === text) box.removeChild(box.children[i]);
    var t = doc.createElement(go ? "button" : "div");
    t.className = "toast " + (kind || "info") + (go ? " go" : "");
    t.textContent = text + (go ? " ›" : "");
    var gone = false;
    function out() {
      if (gone) return;
      gone = true;
      t.classList.add("out");
      setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
      }, 320);
    }
    if (go)
      t.addEventListener("click", function () {
        out();
        go();
      });
    box.appendChild(t);
    while (box.children.length > (root.innerHeight < 520 ? 1 : 2)) box.removeChild(box.firstChild);
    setTimeout(out, go ? 6500 : Math.min(5200, 2300 + text.length * 28));
    if (kind === "warn") play("error");
    if (kind === "gold") play("reveal");
  };

  /**
   * Neuigkeit aus der Welt (Wetter, Truhe, wer dazukommt ...). Kommt nur, wenn gerade
   * Platz ist: nie zwei kurz hintereinander, am Anfang gar nicht. big = immer wichtig.
   */
  U.newsLevel = 1; // 2 alle, 1 nur wichtige, 0 aus
  try {
    var nl0 = parseInt(root.localStorage.getItem("IdleMiner_News"), 10);
    if (nl0 >= 0 && nl0 <= 2) U.newsLevel = nl0;
  } catch (e) {
    /* egal */
  }
  var newsAt = 0;
  U.news = function (text, kind, go, big) {
    var t = Date.now();
    if (U.newsLevel < (big ? 1 : 2) || doc.body.classList.contains("infight")) return;
    if (IM.Progress.inTutorial() && (!big || (G.data.TutorialStep || 0) < 4)) return;
    if (!big && t - newsAt < 15000) return;
    newsAt = t;
    U.toast(text, kind, go);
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
    // Glücksfund steigt unter der ganzen Anzeige auf (Geld, XP, Ereignis-Leiste): 70 px Aufstieg einrechnen
    var hud = $("hud");
    f.style.top = (cls === "lucky" ? (hud || el).getBoundingClientRect().bottom + 78 : rect.top + rect.height * 0.2) + "px";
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
    if (!U.calm() || U.panel || doc.querySelector(".ach-pop")) {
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
    var mut = F.mutationDef(m.Mutation);
    var big = F.rarityIndex(m.Rarity) >= F.rarityIndex("Legendary");
    var html = '<div class="popup reveal' + (big ? " big" : "") + '" style="--rc:' + r.Color + '">';
    html += "<h2>👷 Helfer befreit!</h2>";
    var w = world();
    var img = w && w.portrait ? w.portrait(m) : null;
    html += '<div class="face rv-face"><span class="rays"></span>' + (img ? '<img class="portrait" alt="" src="' + img + '">' : '<span class="rv-icon">👷</span>') + "</div>";
    if (mut) html += '<div><span class="tag" style="--rc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name.toUpperCase()) + " x" + mut.Mult + "</span></div>";
    html += '<h2 style="color:' + r.Color + '">' + esc(m.Name) + "</h2>";
    html += "<div>" + esc(r.Name) + " · verdient +" + sharePct(m) + "</div>";
    html += '<div class="note">' + (IM.Graben.team(G.data).indexOf(m) >= 0 ? "Gräbt ab jetzt für dich mit – auch wenn du weg bist!" : "Deine sechs besten Helfer arbeiten schon. Diese Figur wartet bei den anderen.") + "</div>";
    html += '<div class="btns">' + btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>";
    return html;
  }
  /** So viel vom eigenen Verdienst bringt ein Helfer nebenbei dazu */
  function sharePct(m) {
    return String(Math.round(IM.Graben.helperShare(m) * 1000) / 10).replace(".", ",") + " %";
  }

  // ------------------------------------------------------------------
  // Spiel-Ereignisse
  // ------------------------------------------------------------------
  var saleAcc = null;
  var saleTimer = null;
  function flushSale() {
    saleTimer = null;
    if (saleAcc && !B.isZero(saleAcc)) {
      U.floater("+" + money(saleAcc), $("hudCash"));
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
    var list = h.Pets.slice()
      .sort(function (x, y) {
        return x.Chance - y.Chance;
      })
      .map(function (r) {
        var def = F.petDef(r.Pet);
        var rar = def ? F.petRarity(def.Rarity) : null;
        return { Id: r.Pet, Icon: def ? def.Icon : "🐾", Name: def ? def.Name : "Pet", Color: rar ? rar.Color : "#fff", RarityName: rar ? rar.Name : "" };
      });
    list.egg = h.EggId;
    return list;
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
      U.news("👋 " + ((b && b.Name) || "Jemand") + " ist da!", "info");
      return;
    }
    if (kind === "effect" && a === "PlayerChat") {
      if (!w3) U.toast("💬 " + esc(b.Name) + ": " + esc(b.Text), "info");
      return;
    }
    if (kind === "news") {
      U.news(a, b);
    } else if (kind === "notify") {
      U.toast(a, b);
    } else if (kind === "effect") {
      var p = b || {};
      if (a === "Sale") {
        saleAcc = saleAcc ? B.add(saleAcc, p.Amount) : p.Amount;
        if (!saleTimer) saleTimer = setTimeout(flushSale, 250);
      } else if (a === "Purchase") {
        play("purchase");
      } else if (a === "Unlock") {
        play("reveal");
      } else if (a === "Gems") {
        U.floater("+" + p.Amount + " 💎", $("hudGems"), "gem");
      } else if (a === "Cash") {
        U.floater("+" + money(p.Amount), $("hudCash"));
        play("coin");
      } else if (a === "Rebirth") {
        var rebirthPop = function () {
          U.popup('<div class="popup" style="--rc:var(--gold)"><h2>⭐ NEUSTART!</h2><div class="face">⭐</div><p>Deine Erze sind jetzt für immer <b>x' + esc(p.Multiplier) + "</b> so viel wert!</p><p class=\"note\">Helfer, Pets, Gems und deine Sammlung bleiben. Hacke und Rucksack fangen von vorn an.</p><div class=\"btns\">" + btn("btn-gold btn-big", "Los geht's!", "popupClose") + "</div></div>", { sound: "rebirth", front: true });
        };
        if (!scene("rebirth", true, [p.Multiplier], rebirthPop)) rebirthPop();
      } else if (a === "Lucky") {
        play("lucky");
      } else if (a === "LevelUp") {
        U.banner("⬆️ LEVEL " + p.Level + "!", "Für immer +" + p.Bonus + " % Geld" + (p.Gems ? " · +" + p.Gems + " 💎" : ""));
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
        if (IM.Progress.inTutorial()) {
          // in der Anleitung kommt die Belohnung von allein, wenn man nicht tippt
          setTimeout(function () {
            var tq = G.data.Quests.filter(function (q) {
              return q.Id === p.Id && q.Done;
            })[0];
            if (tq) U.ACTIONS.quest(p.Id);
          }, 3500);
        } else U.toast("✅ Aufgabe geschafft! Hol dir die Belohnung ab.", "success");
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
      } else if (a === "TutorialDone" && IM.Story && IM.Story.tutDone()) {
        // story.js zeigt, wie es weitergeht
      } else if (a === "TutorialDone") {
        var P2 = !!IM.Progress.tourQuest();
        U.popup('<div class="popup" style="--rc:var(--gold)"><h2>🎉 Anleitung geschafft!</h2><div class="face">🏆</div><p>Super gemacht! Ab jetzt hast du immer <b>3 Aufgaben</b> gleichzeitig.</p>' + (P2 ? '<p class="note">🧭 Und jetzt kommt die <b>Entdecker-Tour</b>: Himmelsinseln 🏝️, Kleiderschrank 👕, Tanzfläche 🪩 und Höhlen-Monster 👾 – mit Kristallsplittern 💠 als Belohnung!</p>' : '<p class="note">Sammle XP für <b>Level-Ups</b>, suche <b>Schatztruhen</b> 🎁 und grab dich bis zum <b>Erdkern</b>!</p>') + '<div class="btns">' + (P2 ? btn("btn-gold btn-big", "🧭 Zeig mir den Weg!", "tourGo") : "") + btn("btn-green btn-big", "Weiter geht's!", "popupClose") + "</div></div>", { sound: "rebirth" });
        U.confetti(70);
      } else if (a === "ChestSpawn") {
        play("chest");
        U.guideChest = false;
        U.news("🎁 " + p.Name + " ist da!", "gold", world() ? function () { U.guideChest = true; } : null, true);
      } else if (a === "ChestOpen") {
        play("claim");
        var boostTxt = p.Boost ? (p.Boost === "Cash" ? "💰 2x Geld" : "⚡ Doppelt so schnell graben") + " für " + F.formatDuration(p.BoostSeconds) : "";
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
        U.guideChest = false;
      }
    } else if (kind === "reveal") {
      var bigR = F.rarityIndex(a.Rarity) >= F.rarityIndex("Legendary");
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
      if (G.data.Managers.length === 1 ? !scene("hire", false, [a], showCard) : !bigR || !scene("reveal", true, [a], showCard)) showCard();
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
      "<p>Du warst " + esc(F.formatDuration(o.Seconds)) + " weg. Deine Helfer haben verdient:</p>" +
      '<div class="big-number">' + esc(money(o.Amount)) + "</div>" +
      (o.Capped ? '<p class="note">Maximal ' + F.offlineCapSeconds(G.data.Passes) / 3600 + " Stunden werden gezählt.</p>" : "") +
      '<div class="btns">' +
      btn("btn-green btn-big", "Einsammeln", "offlineClaim", "0") +
      btn("btn-purple btn-big", "x2 für " + C.Offline.DoubleGemCost + " 💎", "offlineClaim", "1", null, null, !canDouble) +
      "</div></div>"
    );
  }

  /** 3D-Bild eines Eis oder Pets ("ei:Dirt", "pet:Fox"); bis es fertig ist, steht das Emoji da */
  function bild(key, icon) {
    var w = IM.World;
    var t = w && w.ok && w.thing ? w.thing(key) : null;
    if (t && t.url) return '<img class="bild3" alt="" src="' + t.url + '">';
    return t ? '<i class="bild3 bw" data-pk="' + key + '">' + icon + "</i>" : icon;
  }
  U.bild = bild;

  function hatchPopup(h) {
    var egg = F.eggDef(h.EggId);
    var eggIcon = egg ? egg.Icon : "🥚";
    var html = '<div class="popup hatch"><h2>' + (egg ? eggIcon + " " + esc(egg.Name) : "🥚") + "</h2>";
    // Phase 1: Eier wackeln
    html += '<div class="hatch-stage" data-action="hatchSkip">';
    h.Pets.forEach(function (r, i) {
      html += '<span class="egg-big" style="animation-delay:' + i * 0.08 + 's">' + bild("ei:" + (egg ? egg.Id : ""), eggIcon) + "</span>";
    });
    html += '<div class="hatch-tip">' + (U.touch ? "Tippen" : "Klicken") + " zum Überspringen</div></div>";
    // Phase 2: Ergebnis
    html += '<div class="hatch-result" hidden><div class="hatch-row">';
    h.Pets.forEach(function (r, i) {
      var def = F.petDef(r.Pet);
      if (!def) return;
      var rar = F.petRarity(def.Rarity);
      html +=
        '<div class="pet hatch-pet" style="--rc:' + rar.Color + ";animation-delay:" + i * 0.15 + 's"><span class="rays"></span><div class="pi">' + bild("pet:" + def.Id, def.Icon) + "</div>" + esc(def.Name) +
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
    // Danach: eine Aufgabe, die anderen kommen mit „Mehr“ dazu.
    var open = doc.body.classList.contains("more");
    var ready = d.Quests.filter(function (q) {
      return q.Done;
    }).length;
    var list = d.Quests.slice().sort(function (x, y) {
      return (y.Done ? 2 : y.Tour ? 1.5 : P.questProgress(y).ratio) - (x.Done ? 2 : x.Tour ? 1.5 : P.questProgress(x).ratio);
    });
    // die Geschichte steht oben; eingeklappt dazu nur, was abgeholt werden kann
    var story = IM.Story && !tut ? IM.Story.card(open) : "";
    if (!open)
      list = (story
        ? list.filter(function (q) {
            return q.Done;
          })
        : list
      ).slice(0, 1);
    if (box.hidden !== tut) box.hidden = tut;
    var html = '<div class="q-head">📋 Aufgaben' + (ready ? ' <i class="q-n">' + ready + "</i>" : "") + "</div>" + story;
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
      var target = doc.querySelector('.sidebar [data-action="panel"][data-arg="' + glow + '"]');
      // steckt der Knopf noch hinter „Mehr“, leuchtet zuerst der
      if (target && target.classList.contains("mb-x") && !doc.body.classList.contains("more")) target = $("moreBtn");
      doc.querySelectorAll(".guide-glow").forEach(function (el) {
        if (el === target) return;
        el.classList.remove("guide-glow");
        el.removeAttribute("data-guide");
      });
      if (target && !target.classList.contains("guide-glow")) {
        target.classList.add("guide-glow");
        target.setAttribute("data-guide", glow);
      }
    }
    var w = world();
    if (w && w.setGuide) w.setGuide(U.guideChest && G.chest ? { kind: "chest" } : (IM.Story && IM.Story.guide()) || g);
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
      rebirth: G.data.Rebirths > 0 || d.Dig.Stop >= 3,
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
        if (el.classList.contains("mb-x")) el = $("moreBtn");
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
    var hi = IM.Graben.helperIncome(d);
    setTextIf($("hudIncome"), B.isZero(hi) ? "" : "👷 +" + money(hi) + "/s");
    $("hudGems").textContent = "💎 " + fmt(B.new(d.Gems));
    setTextIf($("hudRebirth"), "⭐ " + d.Rebirths);
    if ($("hudRebirth").hidden !== !d.Rebirths) $("hudRebirth").hidden = !d.Rebirths;
    var need = F.xpNeeded(d.PlayerLevel);
    setTextIf($("xpLv"), "Lv " + d.PlayerLevel);
    setTextIf($("xpTxt"), fmt(B.new(d.Xp)) + " / " + fmt(B.new(need)) + " XP");
    var ob = $("onlineBtn");
    if (ob && IM.Net && IM.Net.count) setTextIf(ob, "👥 " + (IM.Net.count() + 1));
    var xf = $("xpFill");
    if (xf) xf.style.width = Math.min(100, (d.Xp / need) * 100).toFixed(1) + "%";
    var chips = "";
    // Ohne „Mehr“ nur, was gerade läuft und bald vorbei ist
    var more = doc.body.classList.contains("more");
    function chip(text, color, minor) {
      if (minor && !more) return;
      chips += '<span class="chip" style="background:' + color + '">' + esc(text) + "</span>";
    }
    if (G.event && G.event.EndsAt > now) chip("🔥 " + G.event.Name + " " + F.formatDuration(G.event.EndsAt - now), "var(--orange)");
    if (F.isBoostActive(d, "Cash", now)) chip("💰 2x Geld " + F.formatDuration(d.Boosts.Cash - now), "rgb(20,170,70)");
    if (F.isBoostActive(d, "Speed", now)) chip("⚡ 2x Tempo " + F.formatDuration(d.Boosts.Speed - now), "var(--blue)");
    var luck = G.luck();
    if (luck > 1) chip("🍀 " + luck + "x Glück " + F.formatDuration(d.Luck.Until - now), "rgb(20,170,70)");
    C.Admin.Powers.forEach(function (p) {
      if (F.hasPower(d, p.Id)) chip(p.Icon + " " + p.Name, "var(--purple)", true);
    });
    C.Shop.Passes.forEach(function (p) {
      if (d.Passes[p.Id]) chip(p.Icon + " " + p.Name, "var(--pink)", true);
    });
    if (IM.Raid && IM.Raid.partyMult) {
      var pm = IM.Raid.partyMult();
      if (pm > 1) chip("🤝 Freunde-Bonus +" + Math.round((pm - 1) * 100) + " %", "rgb(20,150,120)", true);
    }
    var wc = world() && IM.Sky ? IM.Sky.chip() : null;
    if (wc) chip(wc, "rgb(70,96,190)", true);
    // Ereignisse bei der Mine stören in den Abenteuer-Gebieten nur
    var away = !!(IM.Zones && IM.Zones.cur);
    if (!away && IM.Boss && IM.Boss.chip && !(IM.Fight && IM.Fight.active())) chips = IM.Boss.chip() + chips;
    if (!away && IM.Meteor && !(IM.Fight && IM.Fight.active())) {
      // immer nur ein großes Ereignis auf einmal anzeigen
      var mc = IM.Meteor.chip();
      if (mc) chips = mc + chips.replace(/<(button|span) class="chip chip-boss.*?<\/\1>/, "");
    }
    if (!away && IM.Fun && IM.Fun.chip && !(IM.Fight && IM.Fight.active()) && chips.indexOf("chip-boss") < 0) chips = IM.Fun.chip() + chips;
    if (!away && IM.Silvester) chips = IM.Silvester.chip() + chips;
    if (!away && IM.Winter) chips = IM.Winter.chip() + chips;
    if (IM.Show && !(IM.Fight && IM.Fight.active())) chips = IM.Show.chip() + chips;
    if (!more) {
      var one = chips.split(/(?=<(?:span|button) class="chip)/).filter(function (c) {
        return c && !/ soon"|chip-fever" /.test(c);
      });
      chips = one.slice(0, 2).join("");
    }
    if (chips !== chipCache) {
      chipCache = chips;
      $("hudChips").innerHTML = chips;
      hudBottom();
    }
    $("dotRebirth").hidden = !G.canRebirth();
    $("dotGear").hidden = !IM.Graben.canBuy().length;
    $("dotDaily").hidden = !F.dailyAvailable(d, now);
    $("adminBtn").hidden = !U.adminUnlocked;
    $("dotMore").hidden = more || ["dotRebirth", "dotDaily", "dotExtras"].every(function (id) {
      return $(id).hidden || $(id).parentNode.hidden;
    });
  }

  U.h = { esc: esc, btn: btn, tap: tap, attr: attr, money: money, fmt: fmt };

  // ------------------------------------------------------------------
  // Fenster
  // ------------------------------------------------------------------
  var PANEL_TITLES = {
    gear: "⛏️ Ausrüstung",
    lift: "🛗 Aufzug",
    managers: "👷 Helfer",
    rebirth: "⭐ Neustart",
    shop: "🛒 Shop",
    daily: "🎁 Täglich",
    pets: "🐾 Pets",
    menu: "⚙️ Menü",
    admin: "🛠️ Admin",
    players: "🏆 Spieler online",
  };
  var panelHtmlCache = "";

  /** Die übrigen Knöpfe und alle Aufgaben zeigen oder wegräumen */
  U.more = function (on) {
    if (doc.body.classList.contains("more") === on) return;
    doc.body.classList.toggle("more", on);
    var b = $("moreBtn");
    if (b) b.setAttribute("aria-expanded", String(on));
    if (!G.data) return;
    updateHud();
    renderQuests();
    if (world()) U.layout3d();
  };

  U.openPanel = function (name) {
    if (!PANEL_TITLES[name]) return;
    U.more(false);
    if (name === "admin" && !U.adminUnlocked) return;
    U.panel = name;
    doc.body.classList.add("paneled");
    $("panelTitle").textContent = PANEL_TITLES[name];
    $("panel").dataset.p = name;
    $("overlay").hidden = false;
    panelHtmlCache = "";
    $("panelBody").innerHTML = "";
    $("panelBody").scrollTop = 0;
    U.refreshPanel(true);
  };

  U.closePanel = function () {
    U.panel = null;
    doc.body.classList.remove("paneled");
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
    panelHtmlCache = html;
    morph(body, html);
  };
  /**
   * Neues HTML einspielen, aber nur die Unterschiede anfassen: Eingaben, Rollen,
   * Fokus und Bilder bleiben, und es ruckelt nicht.
   */
  var tpl = doc.createElement("template");
  function morph(el, html) {
    tpl.innerHTML = html;
    morphKids(el, tpl.content);
  }
  function morphKids(a, b) {
    var x = a.firstChild;
    var y = b.firstChild;
    while (y) {
      var ny = y.nextSibling;
      if (!x) {
        a.appendChild(y);
      } else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.id || "") !== (y.id || "") || (x.nodeType === 1 && x.getAttribute("data-k") !== y.getAttribute("data-k"))) {
        var nx0 = x.nextSibling;
        a.replaceChild(y, x);
        x = nx0;
      } else {
        if (x.nodeType !== 1) {
          if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
        } else if (!x.isEqualNode(y)) {
          morphAttrs(x, y);
          if (x.nodeName !== "TEXTAREA") morphKids(x, y);
          else if (x.getAttribute("data-keep") === "0") x.value = y.value;
        }
        x = x.nextSibling;
      }
      y = ny;
    }
    while (x) {
      var nx = x.nextSibling;
      a.removeChild(x);
      x = nx;
    }
  }
  function morphAttrs(x, y) {
    var i;
    var A = x.attributes;
    for (i = A.length - 1; i >= 0; i--) if (!y.hasAttribute(A[i].name)) x.removeAttribute(A[i].name);
    var Bn = y.attributes;
    for (i = 0; i < Bn.length; i++) if (x.getAttribute(Bn[i].name) !== Bn[i].value) x.setAttribute(Bn[i].name, Bn[i].value);
  }
  U.morph = morph;

  var PANELS = {};
  /** Weitere Fenster aus anderen Dateien (z. B. Arena-Duelle) */
  U.registerPanel = function (name, title, fn) {
    PANEL_TITLES[name] = title;
    PANELS[name] = fn;
  };

  // --- Ausrüstung -----------------------------------------------------
  function gearCard(kind) {
    var D = IM.Graben;
    var d = G.data;
    var list = kind === "Bag" ? D.BAGS : D.PICKS;
    var i = d.Dig[kind];
    var now = list[i];
    var n = list[i + 1];
    var val2 = function (x) {
      return kind === "Bag" ? x.Size + " Erze" : fmt(B.new(x.Power)) + " Kraft";
    };
    var html = '<div class="gear-card"><div class="gear-pic">' + bild((kind === "Bag" ? "bag:" : "pick:") + i, kind === "Bag" ? "🎒" : "⛏️") + "<em>" + (i + 1) + "/" + list.length + "</em></div>";
    html += '<div class="gear-t"><small>' + (kind === "Bag" ? "Dein Rucksack" : "Deine Hacke") + "</small><h3>" + esc(now.Name) + "</h3><b>" + val2(now) + "</b></div>";
    if (n) {
      var cost = B.new(n.Cost);
      var ok = !B.lt(d.Cash, cost);
      html += '<div class="gear-go"><div class="gear-next">' + bild((kind === "Bag" ? "bag:" : "pick:") + (i + 1), kind === "Bag" ? "🎒" : "⛏️") + "<span><small>Als Nächstes</small><b>" + esc(n.Name) + "</b><i>" + val2(n) + "</i></span></div>";
      html += '<div class="bar"><i style="width:' + Math.min(100, (B.toNumber(B.div(d.Cash, cost)) || 0) * 100).toFixed(1) + '%"></i></div>';
      html += btn("btn-green btn-big", (ok ? "Kaufen · " : "🔒 ") + esc(money(cost)), "gearBuy", kind, null, null, !ok) + "</div>";
    } else html += '<div class="gear-go"><div class="tag" style="--rc:var(--gold)">👑 Das Beste, was es gibt!</div></div>';
    return html + "</div>";
  }
  PANELS.gear = function () {
    var D = IM.Graben;
    var d = G.data;
    var html = '<div class="gear">' + gearCard("Pick") + gearCard("Bag") + "</div>";
    var ks = Object.keys(d.Dig.Load);
    html += '<h3>🎒 Im Rucksack: ' + D.load() + " von " + D.size() + (ks.length ? " · wert " + esc(money(D.loadValue())) : "") + "</h3>";
    if (ks.length) {
      html += '<div class="gear-ores">';
      ks.sort(function (a, b) {
        return b - a;
      }).forEach(function (k) {
        var o = D.ore(+k);
        html += '<span style="--oc:#' + ("00000" + o.Color.toString(16)).slice(-6) + '">' + o.Icon + " " + esc(o.Name) + " <b>" + d.Dig.Load[k] + "</b></span>";
      });
      html += '</div><p class="note">Verkaufen kannst du oben im goldenen Kreis neben der Grube.</p>';
    } else html += '<p class="note">Noch leer. Halte den Knopf ⛏️ gedrückt (Taste F) oder zeig mit der Maus auf einen Block und halte gedrückt!</p>';
    return html;
  };

  // --- Aufzug ---------------------------------------------------------
  PANELS.lift = function () {
    var D = IM.Graben;
    var st = G.data.Dig.Stop;
    var html = '<p class="note">Der Aufzug hält in jeder Schicht, die du schon erreicht hast.</p><div class="lift">';
    html += btn("btn-green", "☀️ <b>Nach oben</b><small>Verkaufen und einkaufen</small>", "liftGo", "0");
    D.LAYERS.forEach(function (l, i) {
      if (!i) return;
      html += btn(i <= st ? "btn-blue" : "btn-dark", (i <= st ? l.Icon : "🔒") + " <b>" + esc(i <= st + 1 ? l.Name : "???") + "</b><small>" + D.stationRow(i) * D.METER + " m</small>", "liftGo", String(i), null, null, i > st);
    });
    return html + "</div>";
  };

  // --- Helfer ---------------------------------------------------------
  function mgrSort(list) {
    return list.slice().sort(function (a, b) {
      return IM.Graben.helperShare(b) - IM.Graben.helperShare(a) || parseInt(a.Id.slice(1), 10) - parseInt(b.Id.slice(1), 10);
    });
  }

  // Gesicht des Managers: 3D-Porträt (wenn möglich), sonst Emoji
  function cardFace(m) {
    var w = IM.World;
    if (w && w.ok && w.portraitLazy) {
      var p = w.portraitLazy(m);
      if (p.url) return '<span class="card-icon has-portrait"><img class="card-portrait" alt="" src="' + p.url + '"></span>';
      if (p.key) return '<span class="card-icon has-portrait" data-pk="' + p.key + '">' + "👷" + "</span>";
    }
    return '<span class="card-icon">' + "👷" + "</span>";
  }

  function managerCard(m, works) {
    var r = F.rarityDef(m.Rarity);
    var mut = F.mutationDef(m.Mutation);
    var html = '<div class="card" style="--rc:' + r.Color + '">';
    html += '<div class="card-head">' + cardFace(m) + "<div><h3>" + esc(m.Name) + "</h3>";
    html += '<span class="tag" style="--rc:' + r.Color + ";color:" + r.Color + '">' + esc(r.Name) + "</span> ";
    if (mut) html += '<span class="tag" style="--rc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name) + " x" + mut.Mult + "</span>";
    html += "</div></div>";
    html += '<div class="sub">' + (works ? "⛏️ gräbt mit" : "💤 wartet") + " · +" + sharePct(m) + " Geld nebenbei</div>";
    html += '<div class="row-btns">' + btn("btn-small btn-red", "👋 Verabschieden", "mgrFire", m.Id) + "</div></div>";
    return html;
  }

  PANELS.managers = function () {
    var d = G.data;
    var D = IM.Graben;
    var list = mgrSort(d.Managers);
    var team = D.team(d);
    var html = '<div class="team-top"><b>👷 ' + team.length + " von " + D.HELPERS + "</b><p>Deine <b>sechs besten Helfer</b> graben von allein mit" + (team.length ? ": <b>+" + esc(money(D.helperIncome(d))) + " pro Sekunde</b>, auch wenn du weg bist." : " – sogar wenn du weg bist.") + "</p></div>";
    if (!list.length) return html + '<div class="empty"><div class="face">⛑️</div><h3>Noch keine Helfer</h3><p>Unter der Erde stecken Bergleute fest! Such Blöcke mit einem <b>gelben Helm</b> und hacke sie frei. Je tiefer, desto besser sind sie.</p></div>';
    html += '<div class="cards">';
    list.slice(0, U.ps.mgrLimit).forEach(function (m) {
      html += managerCard(m, team.indexOf(m) >= 0);
    });
    html += "</div>";
    if (list.length > U.ps.mgrLimit) html += '<div class="grid-actions">' + btn("btn-blue", "Mehr anzeigen (" + (list.length - U.ps.mgrLimit) + ")", "mgrMore") + "</div>";
    return html;
  };

  // --- Neustart --------------------------------------------------------
  PANELS.rebirth = function () {
    var d = G.data;
    var D = IM.Graben;
    var can = G.canRebirth();
    var goal = D.stationRow(D.LAYERS.length - 1);
    var html = '<div class="rb"><div class="rb-star' + (can ? " can" : "") + '">' + bild("obj:shStar", "⭐") + "<b>" + d.Rebirths + "</b><small>" + (d.Rebirths === 1 ? "Neustart" : "Neustarts") + "</small></div>";
    html += '<div class="rb-main"><div class="rb-vs">';
    html += "<div><small>Deine Erze sind wert</small><b>x" + esc(fmt(F.rebirthMultiplier(d.Rebirths))) + "</b></div><i>➜</i>";
    html += '<div class="hi"><small>Danach</small><b>x' + esc(fmt(F.rebirthMultiplier(d.Rebirths + 1))) + "</b></div></div>";
    html += '<div class="rb-gem">Dazu bekommst du <b>💎 ' + F.rebirthGems(d.Rebirths + 1) + "</b> geschenkt!</div>";
    html += '<div class="bar rb-bar"><i style="width:' + Math.min(100, (d.Dig.Run / goal) * 100).toFixed(1) + '%"></i><span>☀️ Erdkern: ' + Math.min(goal, d.Dig.Run) * D.METER + " von " + goal * D.METER + " m</span></div>";
    html += btn("btn-purple btn-big rb-go", can ? "⭐ NEU STARTEN!" : "🔒 Grab dich zum Erdkern", "rebirth", null, null, null, !can);
    html += "</div></div>";
    html += '<div class="rb-two"><div class="ok"><h3>✅ Bleibt bei dir</h3><p><span>👷 Helfer</span> <span>🐾 Pets</span> <span>💎 Gems</span> <span>📖 Sammlung</span> <span>🎒 Items</span></p></div>';
    html += '<div class="no"><h3>🔄 Fängt neu an</h3><p><span>💰 Geld</span> <span>⛏️ Hacke</span> <span>🎒 Rucksack</span> <span>🛗 Aufzug</span></p></div></div>';
    html += '<p class="note rb-note">Mit mehr Geld pro Erz bist du viel schneller wieder unten – und jedes Mal wird es leichter!</p>';
    return html;
  };

  // --- Shop -----------------------------------------------------------
  PANELS.shop = function () {
    var d = G.data;
    var now = G.now();
    var card = function (item) {
      var left = item.Boost && F.isBoostActive(d, item.Boost, now) ? d.Boosts[item.Boost] : item.Luck && d.Luck && d.Luck.Until > now ? d.Luck.Until : 0;
      var have = item.Item ? IM.Items.count(item.Item) : item.Spins ? IM.Extra.data().Spins : 0;
      var h = '<div class="card shop-card' + (left ? " on" : "") + '"><div class="shop-pic">' + bild("obj:" + item.Pic, item.Icon) + (have ? "<em>" + have + "x</em>" : "") + "</div>";
      h += "<h3>" + esc(item.Name) + '</h3><div class="sub">' + (left ? "Läuft noch " + until(left) : esc(item.Description)) + "</div>";
      return h + btn("btn-pink", "💎 " + item.Cost, "shopItem", item.Id, null, null, d.Gems < item.Cost) + "</div>";
    };
    var html = '<div class="shop-top"><span class="shop-gems">💎 <b>' + d.Gems + "</b></span><p>" + (d.Gems < 15 ? "<b>So bekommst du Gems:</b> " : "Mehr Gems: ") + "🎁 jeden Tag abholen · ⭐ Neustart · ⏱️ 10 Minuten spielen</p></div>";
    html += '<h3 class="shop-h">⚡ Boosts</h3><div class="cards shop-cards">' + C.Shop.GemItems.map(card).join("") + "</div>";
    return html;
  };

  // --- Täglich --------------------------------------------------------
  PANELS.daily = function () {
    var d = G.data;
    var now = G.now();
    var avail = F.dailyAvailable(d, now);
    var next = F.nextDailyStreak(d, now);
    var cycleStart = Math.floor((next - 1) / C.Daily.Rewards.length) * C.Daily.Rewards.length;
    var html = '<div class="day-top"><span class="day-fire">🔥 <b>' + (avail ? next - 1 : d.DailyStreak) + "</b> " + ((avail ? next - 1 : d.DailyStreak) === 1 ? "Tag" : "Tage") + "</span><p>Komm jeden Tag wieder: Die Geschenke werden immer größer!</p></div>";
    var pics = ["shGeld", "shGeld", "chestWood", "shGeld", "chestGold", "shKoffer", "chestDiamond"];
    html += '<div class="daily-grid">';
    C.Daily.Rewards.forEach(function (r, i) {
      var day = cycleStart + i + 1;
      var got = avail ? day < next : day <= d.DailyStreak;
      var cash = B.max(B.mulNum(G.income(), r.IncomeSeconds), B.new(r.MinCash));
      html += '<div class="daily-day' + (got ? " done" : day === next && avail ? " next" : "") + (i === 6 ? " big" : "") + '"><b>Tag ' + day + '</b><div class="day-pic">' + bild("obj:" + pics[i], i === 6 ? "🏆" : "🎁") + (got ? "<em>✅</em>" : "") + "</div><span>💎 " + r.Gems + "</span><small>" + esc(money(cash)) + "</small></div>";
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
    var acts = '<div class="grid-actions">' + btn("btn-green", "⭐ Beste ausrüsten", "petBest");
    if (IM.Fusion) {
      var fr = IM.Fusion.ready();
      acts += btn(fr ? "btn-gold" : "btn-purple", "✨ Verschmelzen" + (fr ? " (" + fr + ")" : ""), "fuseOpen");
    }
    if (slotCost) acts += btn("btn-orange", "➕ Slot " + (slots + 1) + " · " + esc(money(slotCost)), "petSlot", null, null, null, B.lt(d.Cash, slotCost));
    acts += btn("btn-red", "🗑️ Gewöhnliche freilassen", "petWeak", "Common") + btn("btn-red", "🗑️ bis Ungewöhnlich", "petWeak", "Uncommon") + "</div>";
    acts += '<p class="note">Die Boni der ausgerüsteten Pets werden addiert (zwei x2-Pets = x3). Pets bleiben beim Neustart.</p>';
    var html = '<div class="pet-sum"><span>💰 <b>' + F.formatPetMultiplier(F.petMultiplier(d)) + "</b> Einkommen</span><span>🐾 <b>" + eq + " / " + slots + "</b> dabei</span><span>🎒 <b>" + d.Pets.length + " / " + C.Pets.MaxOwned + "</b></span></div>";
    html += "<h3>🥚 Eier</h3><div class=\"cards\">";
    C.Eggs.forEach(function (egg) {
      var cost = F.eggCost(d, egg);
      var isGems = egg.Currency === "Gems";
      var label = isGems ? "💎 " + fmt(cost) : money(cost);
      html += '<div class="card egg-card" style="--rc:' + egg.Color + '"><div class="egg-pic">' + bild("ei:" + egg.Id, egg.Icon) + '</div><div class="egg-info"><h3>' + esc(egg.Name) + '</h3><div class="sub">' + esc(label) + "</div></div>";
      html += '<div class="egg-pets">';
      egg.Chances.forEach(function (c) {
        var def = F.petDef(c.Pet);
        if (!def) return;
        var rar = F.petRarity(def.Rarity);
        html += '<span style="--rc:' + rar.Color + '" title="' + esc(def.Name) + '">' + bild("pet:" + def.Id, def.Icon) + "<b>" + F.formatPetMultiplier(def.Multiplier) + "</b><small>" + F.formatChance(c.Chance) + "</small></span>";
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
    html += d.Pets.length === 0 ? '<p class="note">Noch keine Pets – öffne ein Ei!</p>' : acts;
    html += '<div class="pet-grid">';
    F.sortPetsByPower(d.Pets).forEach(function (p) {
      var def = F.petDef(p.Pet);
      if (!def) return;
      var rar = F.petRarity(def.Rarity);
      html += '<div class="pet' + (p.Equipped ? " eq" : "") + (def.Tier ? " t" + def.Tier : "") + '" style="--rc:' + rar.Color + '"' + tap("petToggle", p.Id) + ' title="' + (p.Equipped ? "Ablegen" : "Ausrüsten") + '">';
      html += '<button class="x"' + attr("petRelease", p.Id) + ' title="Freilassen">✕</button>';
      html += '<div class="pi">' + bild("pet:" + def.Id, def.Icon) + "</div>" + esc(def.Name) + '<br><span style="color:' + rar.Color + '">' + esc(rar.Name) + "</span><br>" + F.formatPetMultiplier(def.Multiplier) + (p.Equipped ? " ✅" : "") + "</div>";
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
    html += '<p class="note">' + stTxt + " · Alle Spieler sind in derselben Welt. Ihr grabt zusammen in derselben Grube!</p>";
    html += "<h3>👤 Dein Name</h3>";
    html += '<div class="field"><input id="nameBox" maxlength="16" autocomplete="off" placeholder="Dein Name" value="' + esc(N.myName()) + '" />' + btn("btn-green", "✔️ Speichern", "setName") + btn("btn-blue", "🎲", "randomName") + "</div>";
    html += '<p class="note">3–16 Buchstaben oder Zahlen. Sei nett – keine echten Namen!</p>';
    html += "<h3>🏆 Rangliste (Gesamtgeld)</h3><div class=\"lb\">";
    N.leaderboard().forEach(function (r, i) {
      var medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "#" + (i + 1);
      html += '<div class="lb-row' + (r.me ? " lb-me" : "") + '"><span class="lb-pos">' + medal + '</span><span class="lb-name">' + esc(r.name) + (r.me ? " (du)" : "") + '</span><span class="lb-lv">Lv ' + r.level + (r.rebirths ? " · ⭐" + r.rebirths : "") + '</span><span class="lb-cash">' + esc(money(r.cash)) + "</span>" + (r.me || !IM.Tausch || !world() ? "" : btn("btn-small btn-green", "🤝 Tauschen", "trAsk", r.id)) + "</div>";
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
        html += '<div class="film-card"><span class="fc-ic">🎬</span><div class="fc-tx"><b>Anleitung</b><span>Das Video zeigt dir in dreieinhalb Minuten, wie alles geht. <b class="fc-new">NEU:</b> Himmelsrennen, Pets verschmelzen, Farben-Party, tauschen, Basis einrichten, Goldenten und vier riesige Gebiete!</span></div><div class="fc-bt">' + btn("btn-gold btn-big", "▶ Video ansehen", "introFilm") + btn("btn-purple btn-small", "✨ Nur das Neue", "introFilm", "Abenteuer") + "</div></div>";
      }
      html += '<div class="set-list">';
      html += setRow("🔊 Ton", "Alle Geräusche und die Musik", '<button class="tab' + (d.Settings.Sound ? " on" : "") + '"' + attr("soundOpt", "1") + '>An</button><button class="tab' + (d.Settings.Sound ? "" : " on") + '"' + attr("soundOpt", "0") + ">Aus</button>");
      if (IM.Audio && w3m) {
        var ao = IM.Audio.opts;
        html += setRow("🎵 Musik", "", setTab("music", 1, ao.music, "An") + setTab("music", 0, !ao.music, "Aus"));
        if (ao.music) html += setRow("🎶 Musik beim Laufen", "Leise Musik für Tag und Nacht", setTab("wmusic", 1, ao.wmusic, "An") + setTab("wmusic", 0, !ao.wmusic, "Aus"));
        html += setRow("🍃 Umgebung", "Wind, Tiere, Wasser und Schritte", setTab("amb", 2, ao.amb === 2, "An") + setTab("amb", 1, ao.amb === 1, "Leise") + setTab("amb", 0, !ao.amb, "Aus"));
        html += setRow("🎬 Szenen", "Kleine Filme bei besonderen Momenten", setTab("cuts", 2, ao.cuts === 2, "Alle") + setTab("cuts", 1, ao.cuts === 1, "Nur wichtige") + setTab("cuts", 0, ao.cuts === 0, "Aus"));
        html += setRow("🗣️ Stimmen", "So reden Opa Bruno und die anderen in den Filmen", setTab("voice", 1, ao.voice === 1, "Murmeln") + (IM.Audio.hasVoice() ? setTab("voice", 2, ao.voice === 2, "Vorlesen") : "") + setTab("voice", 0, !ao.voice, "Aus"));
        html += setRow("🎯 Kampf-Kamera", "Dreht sich von selbst zum Gegner", setTab("lock", 1, ao.lock !== false, "An") + setTab("lock", 0, ao.lock === false, "Aus"));
      }
      var nw = function (v, text) {
        return '<button class="tab' + (U.newsLevel === v ? " on" : "") + '"' + attr("newsOpt", String(v)) + ">" + text + "</button>";
      };
      html += setRow("🔔 Neuigkeiten", "Kleine Schilder am Rand: Truhen, Boss, Wetter …", nw(2, "Alle") + nw(1, "Nur wichtige") + nw(0, "Aus"));
      if (IM.Brawl && w3m) {
        var pc = IM.Brawl.isPeace();
        html += setRow("👊 Kämpfen beim Herumlaufen", "Aus: Niemand kann dich hauen und du haust niemanden", '<button class="tab' + (pc ? "" : " on") + '"' + attr("peaceOpt", "0") + '>An</button><button class="tab' + (pc ? " on" : "") + '"' + attr("peaceOpt", "1") + ">Aus</button>");
      }
      if (IM.Tausch && w3m) {
        var tp = IM.Tausch.open;
        html += setRow("🤝 Tausch-Anfragen", "Dürfen andere dich fragen, ob du tauschen willst?", '<button class="tab' + (tp ? " on" : "") + '"' + attr("trOpt", "1") + '>An</button><button class="tab' + (tp ? "" : " on") + '"' + attr("trOpt", "0") + ">Aus</button>");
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
      if (w3m) html += '<div class="grid-actions">' + btn("btn-blue", "🏠 Zurück zum Start", "respawn") + "</div>";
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
      var g = d.Dig;
      var rows = [["Insgesamt verdient", esc(money(d.TotalCash))], ["Spielzeit", F.formatDuration(d.PlaytimeSeconds)], ["Blöcke weggehackt", fmt(B.new(g.Blocks))], ["Tiefster Punkt", g.Depth * IM.Graben.METER + " m"], ["Neustarts", d.Rebirths], ["Helfer befreit", d.Stats.ManagersFound], ["Fossilien gefunden", (d.Counters || {}).Fossil || 0], ["Eier geöffnet", d.EggsOpened]];
      if (cd) rows.push(["Kämpfe gewonnen", cd.Wins], ["Duelle gegen Spieler", cd.PvpWins + " : " + cd.PvpLosses]);
      if (IM.Items && IM.Items.data()) rows.push(["Einsatz-Duelle gewonnen", IM.Items.data().Won + " : " + IM.Items.data().Lost]);
      if (rd) rows.push(["Weltbosse besiegt", rd.BossWins]);
      html += kvHtml(rows);
    } else if (t === "help") {
      html += kvHtml([["WASD / Pfeile", "Laufen"], ["F halten", "Graben – beim Laufen nach vorn, im Stehen nach unten"], ["Maus auf Block halten", "Genau diesen Block weghacken"], ["Leertaste", "Springen"], ["Shift", "Langsam gehen (Joystick: nur leicht schieben)"], ["Maus ziehen", "Kamera drehen"], ["Mausrad", "Zoom"], ["E", "Aufzug, Stände, Türen"], ["Leertaste in der Luft", "Noch mal drücken = Salto, halten = gleiten"], ["Y", "Auf dein Reittier steigen"], ["U · M · R · G", "Ausrüstung · Helfer · Neustart · Shop"], ["T · P · O · K", "Täglich · Pets · Menü · Kampf"], ["📱 Handy / iPad", "Joystick links, wischen zum Umschauen, ⛏️ halten zum Graben oder einen Block antippen"], ["📱 In der Luft", "⤒ noch mal = Salto, ⤒ halten = gleiten, 🐷 = reiten"], ["⚔️ Im Kampf", "Klick / F schlagen · Z X C V Kräfte · Q ausweichen · R blocken"], ["🎣 Angeln", "Tippen, wenn der Schwimmer untergeht, dann halten und loslassen"], ["X", "Admin-Menü (wenn freigeschaltet)"], ["Esc", "Fenster schließen"]]);
    } else {
      html += "<h3>🛠️ Admin</h3>";
      if (U.adminUnlocked) {
        html += '<p class="note">✅ Admin-Befehle sind freigeschaltet.</p><div class="grid-actions">' + btn("btn-red", "🛠️ Admin-Menü öffnen", "panel", "admin") + btn("btn-blue", "🔒 Admin sperren", "adminLock") + "</div>";
      } else {
        html += '<div class="field"><input id="adminCode" class="keyin" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" placeholder="XXXX-XXXX-XXXX-XXXX" />' + btn("btn-red", "Freischalten", "adminUnlock") + "</div>";
      }
      html += "<h3>♻️ Neu anfangen</h3>" + btn("btn-red", "♻️ Spielstand löschen", "resetSave");
      html += "<h3>ℹ️ Über das Spiel</h3>";
      html += '<p class="note">Alle Spieler sind in derselben Welt: Ihr seht euch, könnt euch schreiben, zusammen graben, den Weltboss besiegen und Duelle kämpfen.</p>';
    }
    return html;
  };

  function val(id) {
    // Admin-Menü: Auswahl liegt in admin.js, nicht in Browser-Listen
    if (IM.Admin && IM.Admin.vals[id] !== undefined) return String(IM.Admin.vals[id]);
    var el = $(id);
    return el ? el.value : "";
  }

  /** Szene nur ansehen – am Spielstand ändert sich nichts */
  function adminScene(id) {
    // auch zeigen, wenn Szenen in den Einstellungen aus sind
    var o = IM.Audio.opts;
    var was = o.cuts;
    o.cuts = 2;
    try {
      return adminScene2(id);
    } finally {
      o.cuts = was;
    }
  }
  function adminScene2(id) {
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
    else if (id === "level") ok = Cn.level(Math.max(1, IM.Graben.layerOf(G.data.Dig.Run)), null);
    else if (id === "hatch") {
      var egg = C.Eggs[C.Eggs.length - 1];
      var pets = egg.Chances.slice().sort(function (x, y) {
        return x.Chance - y.Chance;
      });
      ok = Cn.hatch(egg.Color, null, hatchList({ EggId: egg.Id, Pets: [{ Pet: pets[0].Pet, Chance: pets[0].Chance }] }), null);
    } else if (id === "manager") {
      ok = Cn.reveal({ Id: "m0", Name: "Otto", Rarity: "Legendary", Uid: Math.floor(Math.random() * 1e6), Look: Math.floor(Math.random() * 1e6) }, null);
    } else if (id.indexOf("chest:") === 0) {
      var ck = IM.Progress.chestKind(id.slice(6));
      ok = Cn.chest(ck.Id || id.slice(6), ck.Color, money(B.new(1234567)), ck.Name, null);
    } else if (id === "back") ok = Cn.back(money(B.new(1234567)), F.formatDuration(28800), null);
    else if (id === "hire") {
      var tm = G.data.Managers[0] || { Id: "m0", Name: "Otto", Rarity: "Epic", Look: Math.floor(Math.random() * 1e6) };
      ok = Cn.hire(tm, null);
    } else if (id === "jackpot") ok = Cn.jackpot("1 Stunde Geld + 5 💎", null);
    else if (id.indexOf("power:") === 0) ok = Cn.power(id.slice(6), null);
    return ok === false ? [false, "Die Szene kann gerade nicht laufen"] : [true, null];
  }

  U.adminCommand = adminCommand;
  function adminCommand(cmd, arg, remote) {
    var A = G.admin;
    var r;
    if (!remote && IM.Admin.intercept(cmd, arg)) return;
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
      case "pick": r = A.pick(parseInt(arg, 10)); break;
      case "bag": r = A.bag(parseInt(arg, 10)); break;
      case "maxgear": r = A.maxGear(); break;
      case "layers": r = A.layers(parseInt(arg, 10)); break;
      case "fillbag": r = A.fillBag(); break;
      case "emptybag": r = A.emptyBag(); break;
      case "finds": r = A.allFinds(arg === "1"); break;
      case "dig": r = IM.Graben3D ? IM.Graben3D.admin(arg) : [false, "Nur in der 3D-Welt"]; if (r[0] && /^go/.test(arg)) U.closePanel(); break;
      case "managergive": r = A.giveManager(val("adMgrRarity"), val("adMgrMut") === "None" ? null : val("adMgrMut"), parseInt(arg, 10) || 1); break;
      case "firemanagers":
        if (remote) {
          r = A.fireManagers();
          break;
        }
        U.confirm("Wirklich ALLE Helfer entlassen?", function () {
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
      case "eggfree": r = A.freeEgg(arg); if (r[0]) U.closePanel(); break;
      case "allpets": r = A.allPets(); break;
      case "petslots": r = A.petSlots(); break;
      case "pettake":
        if (remote) {
          r = A.clearPets();
          break;
        }
        U.confirm("Wirklich ALLE Pets löschen?", function () {
          result(A.clearPets());
        });
        return;
      case "event": r = A.event(arg); break;
      case "daily": r = A.daily(); break;
      case "offline": r = A.offline(parseInt(arg, 10)); break;
      case "luck": r = A.luck(parseInt(val("adLuck"), 10), parseInt(val("adLuckDur"), 10)); break;
      case "luckoff": r = A.luck(1, 0); break;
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
      case "items": r = IM.Items.admin.all(5); break;
      case "itemsclear": r = IM.Items.admin.clear(); break;
      case "staketest":
        U.closePanel();
        r = IM.Items.admin.test();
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
      case "fun": if (arg === "crystals") r = IM.Isles.reset(); else if (arg === "isles") r = IM.Isles.go(true); else if (arg === "dance") r = IM.Dance.start(); else if (arg === "shards") r = IM.Look.admin("shards"); else if (arg === "clothes") r = IM.Look.admin("all"); else if (arg === "noclothes") r = IM.Look.admin("reset"); else if (arg === "ward") r = IM.Look.admin("open"); else if (arg === "map") { r = IM.More.startHunt(true); if (r[0]) U.closePanel(); } else if (arg === "weekend") { IM.More.force = !IM.More.force; r = [true, IM.More.weekend() ? "🎉 Wochenend-Bonus an" : "Wochenend-Bonus aus"]; } else if (arg === "fever") r = IM.Show.fever(); else if (arg === "filmneu") { U.closePanel(); r = [IM.Cinema.intro(null, "Abenteuer"), "🎬 Video: das Neue"]; } else if (arg === "filmking" || arg === "filmbrawl" || arg === "filmbase") { U.closePanel(); r = [IM.Cinema.intro(null, arg === "filmking" ? "Drei riesige" : arg === "filmbase" ? "Basen-Straße" : "Kämpfen geht"), arg === "filmking" ? "👑 Die drei Riesen" : arg === "filmbase" ? "🏘️ Die Basen-Straße" : "👊 Kämpfen geht überall"]; } else if (arg === "tour") r = IM.Progress.restartTour(); else if (arg === "tournext") { var tq0 = IM.Progress.tourQuest(); r = tq0 ? [true, "🧭 Schritt fertig – jetzt abholen!"] : [false, "Die Tour läuft gerade nicht"]; if (tq0) tq0.Done = true; } else if (arg === "learn") { delete IM.Extra.data().Seen.digtut; delete IM.Extra.data().Seen.dancetut; r = [true, "👆 Hack-Spiel und Tanzspiel zeigen wieder, wie es geht"]; } else if (arg === "filmisles") r = IM.Show.film("isles"); else if (arg === "park" || arg === "night") r = IM.Show.film(arg); else if (arg === "fireworks") { IM.Show.fireworks(12); r = [true, "🎆 Feuerwerk!"]; } else r = arg === "chicken" ? IM.Fun.chicken() : arg === "ghost" ? IM.Fun.ghostReset() : arg === "nugget" ? IM.Fun.nugReset() : IM.Fun.forceFish(arg); break;
      case "extra": r = IM.Extra.admin.run(arg); break;
      case "brawl": {
        var bw = String(arg).split(":");
        var ba = IM.Brawl.admin;
        r = bw[0] === "god" ? ba.god(!IM.Brawl.god) : bw[0] === "ko" ? ba.koAll() : ba[bw[0]] ? ba[bw[0]](bw[1]) : [false, "Unbekannt"];
        break;
      }
      case "story":
        r = IM.Story.admin(arg);
        if (r[0]) U.closePanel();
        break;
      case "zone":
        if (arg === "free") {
          IM.Zones.free = !IM.Zones.free;
          r = [true, IM.Zones.free ? "🔓 Alle Gebiete offen" : "🔒 Gebiete wieder nach Level"];
        } else {
          U.closePanel();
          if (arg === "home") IM.Zones.leave();
          else {
            // der Admin darf überall hin, auch wenn das Gebiet noch zu ist
            var zf = IM.Zones.free;
            IM.Zones.free = true;
            IM.Zones.enter(arg);
            IM.Zones.free = zf;
          }
          r = [true, "🗺️ Los geht's!"];
        }
        break;
      case "skytime": r = IM.Sky.admin.time(arg); break;
      case "klang": r = IM.Audio.test(arg); break;
      case "frost": r = IM.Frost.admin.run(arg); break;
      case "street":
        r = IM.Street.admin.run(arg);
        if (r[0] && /^(go|home|win)/.test(arg)) U.closePanel();
        break;
      case "skyweather": r = IM.Sky.admin.weather(arg); break;
      case "pvpstreak": {
        var sk = Math.max(0, Math.min(100, parseInt(val("adStr"), 10) || 0));
        IM.Combat.data().PvpStreak = sk;
        r = [true, "🎯 Siegesserie: " + sk + " – Kopfgeld " + IM.Combat.bounty(sk) + " Pokale"];
        break;
      }
      default: r = IM.Admin.command(cmd, arg) || [false, "Unbekannter Befehl"];
    }
    if (remote) {
      G.save();
      return r;
    }
    result(r, "purchase");
    G.save();
  }

  // ------------------------------------------------------------------
  // Aktionen
  // ------------------------------------------------------------------
  /** Admin ist, wer gerade einen gültigen Schlüssel hat (owner.js) */
  function checkAdmin() {
    var on = IM.Owner.ok();
    if (U.adminUnlocked && !on) {
      U.adminUnlocked = false;
      if (U.panel === "admin") U.closePanel();
      U.toast("🔑 Der Schlüssel ist abgelaufen – heute gilt ein neuer", "info");
    }
    U.adminUnlocked = on;
  }

  var keyBusy = false;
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
    respawn: function () {
      var w = world();
      if (!w) return;
      U.closePanel();
      w.respawn();
    },
    gearBuy: function (kind) {
      var r = IM.Graben.buy(kind);
      result(r, "purchase");
      if (r[0]) U.confetti(35);
    },
    digUp: function () {
      if (IM.Graben3D) IM.Graben3D.up();
    },
    liftGo: function (l) {
      U.closePanel();
      if (IM.Graben3D) IM.Graben3D.ride(parseInt(l, 10) || 0);
    },
    mgrMore: function () {
      U.ps.mgrLimit += 60;
    },
    mgrFire: function (id) {
      var m = F.findManager(G.data, id);
      if (!m) return;
      U.confirm(m.Name + " (" + F.rarityDef(m.Rarity).Name + ") wirklich gehen lassen?", function () {
        result(G.fire(id));
      }, "Verabschieden");
    },
    rebirth: function () {
      U.confirm("Neu starten? Geld, Hacke, Rucksack und Aufzug fangen von vorn an – dafür sind deine Erze für immer x" + fmt(F.rebirthMultiplier(G.data.Rebirths + 1)) + " so viel wert!", function () {
        var r = G.rebirth(false);
        if (!r[0]) U.toast(r[1], "warn");
        else U.closePanel();
      }, "⭐ Neu starten!");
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
    peaceOpt: function (v) {
      IM.Brawl.setPeace(v === "1");
      U.refreshPanel(true);
    },
    newsOpt: function (v) {
      U.newsLevel = parseInt(v, 10) || 0;
      try {
        root.localStorage.setItem("IdleMiner_News", String(U.newsLevel));
      } catch (e) {
        /* egal */
      }
    },
    setOpt: function (key, v) {
      var n = parseInt(v, 10);
      IM.Audio.setOpt(key, key === "cuts" || key === "voice" || key === "amb" ? n : n === 1);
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
    soundOpt: function (v) {
      G.data.Settings.Sound = v === "1";
      G.save();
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
      if (!IM.Owner.looksLike(code)) return U.toast("Ein Schlüssel hat 16 Zeichen: XXXX-XXXX-XXXX-XXXX", "warn");
      if (keyBusy) return;
      keyBusy = true;
      U.toast("⏳ Prüfe …", "info");
      IM.Admin.enterKey(code).then(function (ok) {
        keyBusy = false;
        if (!ok) return;
        U.adminUnlocked = true;
        U.openPanel("admin");
      });
    },
    adminLock: function () {
      function lock() {
        IM.Owner.forget();
        U.adminUnlocked = false;
        if (U.panel === "admin") U.closePanel();
        U.toast("🔒 Admin gesperrt", "info");
      }
      if (IM.Owner.main()) U.confirm("Danach brauchst du hier wieder deinen Haupt-Schlüssel. Hast du ihn aufgeschrieben?", lock, "Sperren");
      else lock();
    },
    ad: function (cmd, arg) {
      if (!U.adminUnlocked) return;
      adminCommand(cmd, arg);
    },
    popupClose: function () {
      U.closePopup();
    },
    confirmYes: function () {
      var fn = confirmYes;
      U.closePopup();
      if (fn) fn();
    },
    more: function () {
      U.more(!doc.body.classList.contains("more"));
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
      U.toast("⭐ Level " + d.PlayerLevel + ": +" + Math.round((F.levelBonus(d) - 1) * 100) + " % Geld. Noch " + fmt(B.new(F.xpNeeded(d.PlayerLevel) - d.Xp)) + " XP bis Level " + (d.PlayerLevel + 1) + "!", "info");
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
    U.ps.exportCode = "";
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
    if (!r) return;
    var st = doc.documentElement.style;
    var x = visibleRect($("xpBar"));
    if (x) st.setProperty("--xpb", Math.round(x.bottom + 5) + "px"); // Rucksack und Tiefe sitzen direkt darunter
    var g = visibleRect(doc.querySelector(".gr-hud"));
    st.setProperty("--hudb", Math.round(Math.max(r.bottom, g ? g.bottom : 0) + 8) + "px");
  }
  U.hudBottom = hudBottom;
  // wächst die Anzeige (Einkommen, Rucksack), rückt alles darunter mit
  if (window.ResizeObserver)
    ["hud", "xpBar"].forEach(function (id) {
      if ($(id)) new ResizeObserver(hudBottom).observe($(id));
    });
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
    var sig = [Math.round(hud.left), Math.round(hud.right), Math.round(hud.bottom), root.innerWidth, vh, U.touch ? 1 : 0, sb.querySelectorAll(".menu-btn:not([hidden])").length, doc.body.classList.contains("more")].join(",");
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
  var toastTop = "";
  function layoutQuests() {
    var box = $("quests");
    var act = doc.querySelector(".actions");
    if (!box || !act) return;
    var ra = act.getBoundingClientRect();
    var top = Math.round(ra.bottom + 8);
    if (box.style.top !== top + "px") box.style.top = top + "px";
    var limit = root.innerHeight - 8;
    // Meldungen gleich unter den Aufgaben am Rand
    var qr = visibleRect(box);
    var tt = Math.round((qr ? qr.bottom : ra.bottom) + 8) + "px";
    if (tt !== toastTop) doc.body.style.setProperty("--toast-top", (toastTop = tt));
    var jump = visibleRect($("jumpBtn"));
    if (jump) limit = Math.min(limit, jump.top - 8);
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
    U.adminUnlocked = IM.Owner.ok();
    root.setInterval(checkAdmin, 5000);
    // daneben tippen: „Mehr“ wieder zuklappen
    doc.addEventListener("pointerdown", function (e) {
      if (doc.body.classList.contains("more") && !(e.target.closest && e.target.closest(".sidebar, .actions, .quests, #chatPop, #hudChips"))) U.more(false);
    });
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
  };

  // ------------------------------------------------------------------
  // Tastatur
  // ------------------------------------------------------------------
  function onKey(e) {
    var t = e.target;
    var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
    var typing = tag === "input" || tag === "textarea" || tag === "select";
    if (e.key === "Escape") {
      if (popupOpen) U.closePopup();
      else if (U.panel) U.closePanel();
      else if (IM.Fight && IM.Fight.active()) IM.Fight.askQuit();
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
    onKey3d(e, k);
  }

  // 3D-Welt: WASD, Pfeile, Leertaste, Shift und E steuert world3d.js
  var PANEL_KEYS_3D = { u: "gear", m: "managers", r: "rebirth", g: "shop", t: "daily", p: "pets", o: "menu", k: "duel" };
  function onKey3d(e, k) {
    // Im Arena-Kampf steuert fight3d.js alle Tasten
    if (IM.Fight && IM.Fight.active()) return;
    if (e.repeat) return;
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
  }

  U.welcome = function () {
    var ctrl = U.touch ? "🕹️ Links <b>laufen</b> · rechts <b>wischen</b> · ⛏️ <b>halten</b> zum Graben" : "⌨️ <b>WASD</b> laufen · <b>Maus ziehen</b> zum Umschauen · auf Blöcke <b>klicken und halten</b> zum Graben";
    U.popup(
      '<div class="popup welcome" style="--rc:var(--gold)"><h2>⛏️ Willkommen!</h2><div class="face">👷</div>' +
        "<p>Grab dich bis zum <b>Erdkern</b>! Folge einfach den gelben Pfeilen.</p>" +
        '<p class="note">' + ctrl + "</p>" +
        '<div class="btns">' + btn("btn-green btn-big", "Los geht's!", "popupClose") + "</div></div>"
    );
  };

  U.frame = function () {
    if (!G.data) return;
    var nowMs = Date.now();
    var w = world();
    var full = nowMs - lastText > 200;
    if (w) w.frame();
    if (full) {
      lastText = nowMs;
      updateHud();
      renderQuests();
      checkOrientation();
      if (w) {
        w.texts();
        layout3d();
        layoutQuests();
      }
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
