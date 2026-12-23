/*
  tausch.js - Tauschen und Schenken
  =================================
  1) Mit Mitspielern: Beide legen bis zu vier Sachen hinein (Manager, Pets,
     Items). Beide drücken „Passt!“, dann läuft ein kurzer Countdown – ändert
     jemand etwas, geht alles wieder auf. Für die Übergabe nimmt jedes Spiel
     zuerst die eigenen Sachen heraus und legt sie in einen Topf. Erst wenn der
     andere sich meldet, kommen seine Sachen dazu. Reißt die Verbindung ab,
     kommt alles zurück (auch nach einem Neustart).
  2) Tausch-Tina am Marktplatz: drei gleiche Manager oder Pets gegen etwas
     Besseres, dazu jeden Tag ein besonderes Angebot.
  Gespeichert in G.data.Extra.Tausch = { Day, N, D, Sum, Pot }
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Extra || !IM.Items) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var It = IM.Items;
  var G = IM.Game;
  var F = IM.Formulas;
  var C = IM.Config;
  var U = IM.UI;
  var h = U.h;
  var esc = h.esc;
  var doc = root.document;
  var Tr = {};
  IM.Tausch = Tr;
  var MAX = 4; // Sachen je Seite
  var DAILY = 5; // so oft tauscht Tina am Tag
  var PACK = "assets_haus";
  var AT = [-34, 133]; // Wagen von Tina
  var KEY = "IdleMiner_Trade";

  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v);
  }
  function now() {
    return Date.now() / 1000;
  }

  // ------------------------------------------------------------------
  // Speichern
  // ------------------------------------------------------------------
  function num(v, hi) {
    v = Math.floor(+v);
    return v > 0 ? Math.min(hi, v) : 0;
  }
  /** Sachen aus dem Speicher oder dem Netz prüfen */
  function cleanList(L) {
    var out = [];
    var seen = {};
    if (!Array.isArray(L)) return out;
    L.slice(0, MAX).forEach(function (o) {
      var c = It.cleanOffer(o);
      if (!c) return;
      if (c.t === "m") c.m.Stolen = "";
      var k = c.t === "m" ? "m" + c.m.Id : c.t === "p" ? "p" + c.i : "";
      if (k && seen[k]) return;
      if (k) seen[k] = 1;
      out.push(c);
    });
    return out;
  }
  Tr.clean = function (r) {
    r = r && typeof r === "object" ? r : {};
    var pot = cleanList(r.Pot);
    return { Day: typeof r.Day === "string" ? r.Day.slice(0, 12) : "", N: num(r.N, 999), D: r.D ? 1 : 0, Sum: num(r.Sum, 1e9), Pot: pot.length ? pot.map(It.wire) : null };
  };
  function data() {
    var d = E.data();
    if (!d.Tausch) d.Tausch = Tr.clean(null);
    return d.Tausch;
  }
  function daily() {
    var d = data();
    var t = E.today();
    if (d.Day !== t) {
      d.Day = t;
      d.N = 0;
      d.D = 0;
    }
    return d;
  }
  Tr.sum = function () {
    return G.data ? data().Sum : 0;
  };
  function did() {
    data().Sum++;
    IM.Progress.addCounter("Tausch");
  }

  // ------------------------------------------------------------------
  // Mit Mitspielern
  // ------------------------------------------------------------------
  Tr.open = true; // Anfragen erlaubt?
  try {
    Tr.open = root.localStorage.getItem(KEY) !== "0";
  } catch (e) {
    /* egal */
  }
  var s = null; // laufender Tausch
  var ask = null; // meine Anfrage { id, name, n, t }
  var inc = null; // Anfrage an mich { id, name, n, t }
  var last = null; // zuletzt fertig (der andere fragt vielleicht noch nach)
  var hush = {}; // nach „Nein“ kurz Ruhe
  function nonce() {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789";
    var o = "";
    for (var i = 0; i < 8; i++) o += a[Math.floor(Math.random() * a.length)];
    return o;
  }
  function tell(id, msg) {
    if (id === "bot") return bot(msg);
    if (IM.Net && IM.Net.sendTrade) IM.Net.sendTrade(id, msg);
  }
  function peer(id) {
    var L = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    return L[id] && L[id].name ? L[id] : null;
  }
  function busy() {
    return !!(s || ask || inc || U.popupIsOpen() || It.choosing() || Pl.mode() || (IM.Fight && IM.Fight.active()) || (IM.Party && IM.Party.playing()) || (IM.Cinema && IM.Cinema.active()) || IM.Progress.inTutorial() || (IM.Brawl && IM.Brawl.carrying && IM.Brawl.carrying()));
  }
  Tr.active = function () {
    return !!s;
  };
  /** Tausch vorschlagen */
  Tr.ask = function (id) {
    var p = peer(id);
    if (!p) return U.toast("Dieser Spieler ist nicht mehr da.", "warn");
    if (s) return;
    if (IM.Progress.inTutorial()) return U.toast("Mach zuerst die Anleitung fertig.", "info");
    if (IM.Fight && IM.Fight.active()) return;
    if (ask) return U.toast("⏳ Du wartest schon auf " + ask.name + ".", "info");
    ask = { id: id, name: p.name, n: nonce(), t: now() };
    tell(id, { k: "rq", n: ask.n });
    sfx("whoosh", 0.4);
    U.toast("🤝 " + p.name + " gefragt …", "info");
    if (U.refreshPanel) U.refreshPanel(true);
  };
  function begin(id, name, n) {
    s = { id: id, name: name, n: n, phase: "open", mine: [], theirs: [], rev: 0, trev: 0, ok: false, tok: "", cd: 0, t: now(), tab: G.data.Managers.length ? "m" : G.data.Pets.length ? "p" : "i" };
    if (U.closePanel) U.closePanel();
    sfx("fanfare", 0.4);
    show();
  }
  function stop(text, kind) {
    s = null;
    if (doc.getElementById("trBody")) U.closePopup();
    if (text) U.toast(text, kind || "info");
  }
  function sig(o) {
    return o.t === "m" ? "m:" + o.m.Id : o.t === "p" ? "p:" + o.i : "i:" + o.p;
  }
  function changed() {
    s.rev++;
    s.ok = false;
    s.tok = "";
    s.cd = 0;
    tell(s.id, { k: "of", n: s.n, v: s.rev, L: s.mine.map(It.wire) });
    paint();
  }
  Tr.put = function (key) {
    if (!s || s.phase !== "open") return;
    var o = It.fromKey(key);
    if (!o) return;
    if (s.mine.length >= MAX) return U.toast("Mehr als " + MAX + " Sachen passen nicht hinein.", "info");
    if (o.t !== "i") {
      if (s.mine.some(function (q) { return sig(q) === key; })) return;
    } else if (s.mine.filter(function (q) { return sig(q) === key; }).length >= It.count(o.p)) return U.toast("Mehr davon hast du nicht.", "info");
    s.mine.push(o);
    sfx("tick", 0.6);
    changed();
  };
  Tr.out = function (i) {
    if (!s || s.phase !== "open" || !s.mine[i]) return;
    s.mine.splice(i, 1);
    sfx("tick", 0.5);
    changed();
  };
  function count(L, t) {
    return L.filter(function (o) { return o.t === t; }).length;
  }
  /** Passt alles in mein Inventar? */
  function room() {
    var d = G.data;
    if (d.Managers.length - count(s.mine, "m") + count(s.theirs, "m") > C.Managers.MaxOwned) return "Du hast keinen Platz für so viele Manager.";
    if (d.Pets.length - count(s.mine, "p") + count(s.theirs, "p") > C.Pets.MaxOwned) return "Du hast keinen Platz für so viele Pets.";
    return "";
  }
  Tr.ok = function () {
    if (!s || s.phase !== "open") return;
    if (s.ok) {
      changed();
      return;
    }
    if (!s.mine.length && !s.theirs.length) return U.toast("Legt erst etwas hinein.", "info");
    var no = room();
    if (no) return U.toast(no, "warn");
    s.ok = true;
    s.cd = 0;
    tell(s.id, { k: "ok", n: s.n, v: s.rev, w: s.trev });
    sfx("tick", 0.8);
    both();
    paint();
  };
  function both() {
    if (s.ok && s.tok === s.trev + ":" + s.rev && !s.cd) {
      s.cd = now() + 3;
      sfx("riser", 0.5);
    }
  }
  /** Übergabe: eigene Sachen in den Topf, dann auf den anderen warten */
  function lock() {
    var ok = !room();
    var need = {};
    s.mine.forEach(function (o) {
      if (!It.owns(o)) ok = false;
      if (o.t === "i") need[o.p] = (need[o.p] || 0) + 1;
    });
    for (var k in need) if (It.count(k) < need[k]) ok = false;
    if (!ok) {
      tell(s.id, { k: "by", n: s.n });
      stop("Etwas davon ist nicht mehr da. Der Tausch wurde abgebrochen.", "warn");
      return;
    }
    s.phase = "lock";
    s.t = now();
    s.go = 0;
    var W = s.mine.map(It.wire);
    s.mine.forEach(It.takeOut);
    data().Pot = W.length ? W : null;
    if (G.autoFill) G.autoFill();
    G.save();
    paint();
    if (s.tgo) finish();
  }
  function finish() {
    var q = s;
    data().Pot = null;
    q.theirs.forEach(It.give);
    did();
    G.save();
    last = { id: q.id, n: q.n, t: now() };
    tell(q.id, { k: "go", n: q.n });
    tell(q.id, { k: "fi", n: q.n });
    s = null;
    if (doc.getElementById("trBody")) U.closePopup();
    var html = '<div class="popup stake-pop tr-done"><h2>🎉 Getauscht!</h2>';
    if (q.theirs.length) html += "<p>Das ist jetzt deins:</p>" + '<div class="deal">' + q.theirs.map(function (o) { return It.offerHtml(o, "Von " + esc(q.name)); }).join("") + "</div>";
    else html += "<p>Du hast <b>" + esc(q.name) + "</b> etwas geschenkt. Wie nett von dir! 💝</p>";
    U.popup(html + '<div class="btns">' + h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>", { front: true });
    sfx("fanfare", 0.8);
    if (Pl.sparkle && Pl.X) {
      var P = Pl.X.player.p;
      Pl.sparkle(40, P.x, P.y + 4, P.z, [1, 0.85, 0.3], 9, 7);
    }
  }
  function refund() {
    var L = cleanList(data().Pot);
    data().Pot = null;
    L.forEach(It.give);
    if (L.length) G.save();
    return L.length;
  }
  Tr.cancel = function () {
    if (!s || s.phase !== "open") return;
    tell(s.id, { k: "by", n: s.n });
    stop("Tausch abgebrochen.", "info");
  };
  Tr.accept = function () {
    var q = inc;
    inc = null;
    U.closePopup();
    if (!q || s) return;
    tell(q.id, { k: "ac", n: q.n });
    begin(q.id, q.name, q.n);
  };
  Tr.decline = function (never) {
    var q = inc;
    inc = null;
    U.closePopup();
    if (never === "1") Tr.setOpen(false);
    if (!q) return;
    hush[q.id] = now() + 45;
    tell(q.id, { k: "no", n: q.n });
  };
  Tr.setOpen = function (v) {
    Tr.open = !!v;
    try {
      root.localStorage.setItem(KEY, v ? "1" : "0");
    } catch (e) {
      /* egal */
    }
    if (!v) U.toast("🔕 Keine Tausch-Anfragen mehr. In den Einstellungen kannst du sie wieder anmachen.", "info");
  };

  /** Nachricht vom Mitspieler (noch ungeprüft) */
  Tr.onMsg = function (id, m, p) {
    if (!G.data || typeof m.k !== "string" || typeof m.n !== "string" || !/^[a-z0-9]{4,12}$/.test(m.n)) return;
    if (m.k === "rq") {
      // beide fragen gleichzeitig: sofort los
      if (ask && ask.id === id) {
        if (IM.Net.selfId < id) return;
        ask = null;
        tell(id, { k: "ac", n: m.n });
        begin(id, p.name, m.n);
        return;
      }
      if ((inc && inc.n === m.n) || (s && s.n === m.n) || (last && last.n === m.n)) return; // kam doppelt an
      if (!Tr.open || busy() || (hush[id] || 0) > now()) return tell(id, { k: "no", n: m.n, b: Tr.open ? 1 : 2 });
      inc = { id: id, name: p.name, n: m.n, t: now() };
      U.popup('<div class="popup tr-ask"><h2>🤝 Tauschen?</h2><p><b>' + esc(p.name) + "</b> möchte mit dir tauschen.</p><p class=\"note\">Du siehst vorher genau, was du gibst und was du bekommst.</p>" + '<div class="btns">' + h.btn("btn-green btn-big", "🤝 Ja, gern!", "trYes") + h.btn("btn-red btn-big", "Nein", "trNo", "0") + '</div><div class="btns">' + h.btn("btn-blue btn-small", "🔕 Keine Anfragen mehr", "trNo", "1") + "</div></div>", { front: true, sound: "none" });
      sfx("gong", 0.5);
      return;
    }
    if (m.k === "ac" || m.k === "no") {
      if (!ask || ask.id !== id || ask.n !== m.n) return;
      var q = ask;
      ask = null;
      if (m.k === "no") {
        U.toast(m.b === 2 ? "🔕 " + q.name + " möchte gerade nicht tauschen." : m.b ? "⏳ " + q.name + " hat gerade zu tun." : q.name + " möchte nicht tauschen.", "info");
        if (U.refreshPanel) U.refreshPanel(true);
        return;
      }
      if (IM.Fight && IM.Fight.active()) return tell(id, { k: "by", n: m.n });
      while (U.popupIsOpen() && doc.querySelector(".popup-layer .popup:not(.tr-pop)")) {
        U.closePopup();
        break;
      }
      begin(id, q.name, q.n);
      return;
    }
    // schon fertig, aber der andere hat es nicht gehört
    if (m.k === "go" && !s && last && last.id === id && last.n === m.n) {
      tell(id, { k: "fi", n: m.n });
      return;
    }
    if (!s || s.id !== id || s.n !== m.n) return;
    if (m.k === "of" && s.phase === "open") {
      if (num(m.v, 1e6) <= s.trev) return;
      s.theirs = cleanList(m.L);
      s.trev = num(m.v, 1e6);
      s.ok = false;
      s.tok = "";
      s.cd = 0;
      sfx("tick", 0.5);
      paint();
    } else if (m.k === "ok" && s.phase === "open") {
      s.tok = num(m.v, 1e6) + ":" + num(m.w, 1e6);
      both();
      paint();
    } else if (m.k === "go") {
      s.tgo = true;
      if (s.phase === "lock") finish();
      else if (s.cd) s.cd = 0.001; // drüben ist der Countdown schon vorbei
    } else if (m.k === "fi" && s.phase === "lock") finish();
    else if (m.k === "by") {
      var back = s.phase === "lock" ? refund() : 0;
      stop(s.name + " hat abgebrochen." + (back ? " Deine Sachen sind wieder da." : ""), "info");
    }
  };

  // ---- Fenster ----
  function slots(L, own) {
    var html = "";
    for (var i = 0; i < MAX; i++) {
      var o = L[i];
      if (!o) html += '<span class="tr-sl leer"></span>';
      else {
        var v = It.view(o, true);
        html += (own ? "<button" + h.attr("trOut", String(i)) : "<span") + ' class="tr-sl" style="--rc:' + v.col + '"><i>' + v.ic + "</i><b>" + esc(v.name) + "</b><small>" + esc(v.tag) + "</small>" + (own ? "<em>✕</em></button>" : "</span>");
      }
    }
    return html;
  }
  function body() {
    var them = s.tok === s.trev + ":" + s.rev;
    var html = '<div class="tr-two"><div class="tr-deal">';
    html += '<div class="tr-side' + (s.ok ? " ok" : "") + '"><h4>Du gibst' + (s.ok ? " ✅" : "") + '</h4><div class="tr-sls">' + slots(s.mine, s.phase === "open") + "</div></div>";
    html += '<div class="tr-side' + (them ? " ok" : "") + '"><h4>' + esc(s.name) + " gibt" + (them ? " ✅" : "") + '</h4><div class="tr-sls">' + slots(s.theirs, false) + "</div></div></div>";
    html += '<div class="tr-pick"><div class="tabs">';
    [["m", "👔 Manager"], ["p", "🐾 Pets"], ["i", "🎒 Items"]].forEach(function (t) {
      html += '<button class="tab' + (s.tab === t[0] ? " on" : "") + '"' + h.attr("trTab", t[0]) + ">" + t[1] + "</button>";
    });
    html += '</div><div class="stake-list" id="trList">';
    var inIt = {};
    s.mine.forEach(function (o) {
      inIt[sig(o)] = (inIt[sig(o)] || 0) + 1;
    });
    var L = It.choices(s.tab).filter(function (c) {
      return s.tab === "i" ? (inIt[c.key] || 0) < It.count(c.key.slice(2)) : !inIt[c.key];
    });
    L.forEach(function (c) {
      html += '<button class="stake-it" style="--rc:' + c.col + '"' + h.attr("trPut", c.key) + ">" + (c.face || "<span>" + c.ic + "</span>") + "<b>" + esc(c.name) + "</b><small>" + esc(c.sub) + "</small></button>";
    });
    if (!L.length) html += '<p class="note">Hier hast du gerade nichts zum Tauschen.</p>';
    html += "</div></div></div>";
    var sum = function (Q) {
      return Q.reduce(function (a, o) { return a + 1 + It.value(o); }, 0);
    };
    var a = sum(s.mine);
    var b = sum(s.theirs);
    var note;
    if (s.phase === "lock") note = "⏳ Die Sachen werden übergeben …";
    else if (s.cd) note = '<b class="tr-cd">🤝 Gleich geht es los: <i id="trCd">3</i></b>';
    else if (a && !b) note = '<span class="deal-warn">🎁 Du bekommst nichts zurück. Das ist ein Geschenk!</span>';
    else if (a > b + 2 && b) note = '<span class="deal-warn">⚠️ Du gibst viel mehr, als du bekommst. Willst du das wirklich?</span>';
    else if (s.ok) note = "Warte auf " + esc(s.name) + " …";
    else if (them) note = "👍 " + esc(s.name) + " ist einverstanden. Du auch?";
    else note = "Tippe rechts auf Sachen, die du geben willst.";
    html += '<p class="tr-note">' + note + "</p>";
    html += '<div class="btns">' + (s.phase === "lock" ? "" : h.btn(s.ok ? "btn-gold btn-big" : "btn-green btn-big", s.ok ? "✋ Doch noch ändern" : "✅ Passt!", "trOk", null, null, null, !s.mine.length && !s.theirs.length) + h.btn("btn-red btn-big", "Abbrechen", "trCancel")) + "</div>";
    return html;
  }
  function show() {
    U.popup('<div class="popup tr-pop"><h2>🤝 Tauschen</h2><div id="trBody">' + body() + "</div></div>", { front: true, sound: "none" });
  }
  function paint() {
    var el = doc.getElementById("trBody");
    if (!el) {
      if (!U.popupIsOpen()) show();
      return;
    }
    var L = doc.getElementById("trList");
    var y = L ? L.scrollTop : 0;
    el.innerHTML = body();
    L = doc.getElementById("trList");
    if (L) L.scrollTop = y;
  }

  // ---- Takt (auch wenn gerade kein Bild gezeichnet wird) ----
  function beat() {
    var t = now();
    if (ask && t - ask.t > 25) {
      U.toast("⌛ " + ask.name + " hat nicht geantwortet.", "info");
      ask = null;
      if (U.refreshPanel) U.refreshPanel(true);
    }
    if (inc && t - inc.t > 24) {
      inc = null;
      if (doc.querySelector(".tr-ask")) U.closePopup();
    }
    if (last && t - last.t > 90) last = null;
    if (!s) return;
    if (s.phase === "open") {
      if (s.id !== "bot" && !peer(s.id)) return stop(s.name + " ist nicht mehr da.", "warn");
      if (IM.Fight && IM.Fight.active()) return Tr.cancel();
      if (!doc.getElementById("trBody") && !U.popupIsOpen()) show();
      if (s.cd) {
        var c = doc.getElementById("trCd");
        var n = Math.max(1, Math.ceil(s.cd - t));
        if (c && c.textContent !== String(n)) {
          c.textContent = n;
          sfx("tick", 0.8);
        }
        if (t >= s.cd) lock();
      }
    } else if (s.phase === "lock") {
      if (t - s.go > 0.7) {
        s.go = t;
        tell(s.id, { k: "go", n: s.n });
      }
      if (t - s.t > 14) {
        refund();
        stop("📡 Die Verbindung war weg. Deine Sachen sind wieder da.", "warn");
      }
    }
  }

  // ---- Test-Bot (Admin): legt etwas hinein und sagt Ja ----
  function bot(m) {
    root.setTimeout(function () {
      if (!s || s.id !== "bot") return;
      var P = { name: s.name };
      if (m.k === "of") {
        if (!s.botL) {
          var br = C.Brainrots.List[Math.floor(Math.random() * 5)];
          s.botL = [{ t: "m", m: { i: "M1", n: br.Name, r: br.Rarity, b: br.Id, u: "", a: "Shaft", k: 5, o: "", ab: "" } }, { t: "i", p: It.LIST[0].Id, i: "" }];
        }
        Tr.onMsg("bot", { k: "of", n: s.n, v: 1, L: s.botL }, P);
      } else if (m.k === "ok") Tr.onMsg("bot", { k: "ok", n: s.n, v: s.trev, w: s.rev }, P);
      else if (m.k === "go") Tr.onMsg("bot", { k: "go", n: s.n }, P);
    }, 900);
  }

  // ------------------------------------------------------------------
  // Tausch-Tina
  // ------------------------------------------------------------------
  var MR = ["Common", "Rare", "Epic", "Legendary", "Mythic"];
  var PR = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];
  var tab = "m";
  var pickAt = {}; // je Zeile: um wie viele Stellen weitergeblättert
  /** einfache Manager/Pets dieser Seltenheit, das Unwichtigste zuerst */
  function pool(t, r) {
    var d = G.data;
    if (t === "m") {
      return d.Managers.filter(function (m) {
        return m.Rarity === r && !m.Brainrot;
      }).sort(function (a, b) {
        return (a.Mutation ? 1 : 0) - (b.Mutation ? 1 : 0) || (a.AssignedTo ? 1 : 0) - (b.AssignedTo ? 1 : 0);
      }).map(function (m) {
        return { t: "m", m: m };
      });
    }
    return d.Pets.filter(function (p) {
      return F.petDef(p.Pet).Rarity === r && !F.petDef(p.Pet).Tier; // verschmolzene bleiben sicher
    }).sort(function (a, b) {
      return (a.Equipped ? 1 : 0) - (b.Equipped ? 1 : 0) || F.petDef(a.Pet).Multiplier - F.petDef(b.Pet).Multiplier;
    }).map(function (p) {
      return { t: "p", p: p.Pet, i: p.Id };
    });
  }
  function three(t, r) {
    var L = pool(t, r);
    var o = pickAt[t + r] || [0, 0, 0];
    var out = [];
    for (var i = 0; i < 3 && i < L.length; i++) {
      var k = (i + o[i]) % L.length;
      while (out.indexOf(L[k]) >= 0) k = (k + 1) % L.length;
      out.push(L[k]);
    }
    return { L: out, n: L.length };
  }
  function next(t, r) {
    var Q = t === "m" ? MR : PR;
    var i = Q.indexOf(r);
    if (i + 1 < Q.length) return t === "m" ? F.rarityDef(Q[i + 1]) : F.petRarity(Q[i + 1]);
    return t === "m" ? { Id: "BR", Name: "Brainrot", Color: "#ff62ac" } : null;
  }
  // ---- Angebot des Tages: für alle Spieler gleich ----
  function rng(seed) {
    var a = 2166136261;
    for (var i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
    return function () {
      a = Math.imul(a ^ (a >>> 15), 2246822507) + 0x6d2b79f5 | 0;
      var t = Math.imul(a ^ (a >>> 13), 3266489909);
      return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
    };
  }
  function deal() {
    var r = rng("tina" + E.today());
    r();
    var it = It.LIST[Math.floor(r() * It.LIST.length)];
    var n = 2 + Math.floor(r() * 2);
    var give;
    if (r() < 0.5) {
      var nm = C.Managers.Names[Math.floor(r() * C.Managers.Names.length)];
      give = { t: "m", m: { Id: "M0", Name: nm, Area: ["Shaft", "Elevator", "Warehouse"][Math.floor(r() * 3)], Rarity: r() < 0.3 ? "Legendary" : "Epic", Brainrot: null, Mutation: r() < 0.5 ? C.Mutations[0].Id : null, Ability: "", Look: 1 + Math.floor(r() * 999999), Stolen: "" } };
    } else {
      var Q = C.Pets.List.filter(function (p) { return ["Rare", "Epic", "Legendary"].indexOf(p.Rarity) >= 0; });
      give = { t: "p", p: Q[Math.floor(r() * Q.length)].Id, i: "" };
    }
    return { it: it, n: n, give: give };
  }
  /** Könnte man heute bei Tina noch etwas eintauschen? */
  Tr.can = function () {
    var d = daily();
    return d.N < DAILY && (MR.some(function (r) { return pool("m", r).length >= 3; }) || PR.slice(0, -1).some(function (r) { return pool("p", r).length >= 3; }));
  };
  function tina() {
    var d = daily();
    var left = Math.max(0, DAILY - d.N);
    var q = deal();
    var have = It.count(q.it.Id);
    var v = It.view(q.give, true);
    var html = '<div class="popup tr-tina"><h2>🔄 Tausch-Tina</h2><div class="tr-shop" id="tinaBody">';
    html += '<div class="tr-day" style="--rc:' + v.col + '"><b class="tr-star">⭐ Heute</b><div class="tr-row"><span class="tr-sl" style="--rc:' + q.it.Color + '"><i>' + It.pic(q.it) + "</i><b>" + q.n + "x " + esc(q.it.Name) + "</b><small>Du hast " + have + '</small></span><span class="tr-ar">➜</span><span class="tr-sl" style="--rc:' + v.col + '"><i>' + v.ic + "</i><b>" + esc(v.name) + "</b><small>" + esc(v.tag) + "</small></span></div>" + (d.D ? '<span class="tr-ok">✅ Erledigt</span>' : h.btn("btn-green", "Tauschen", "tinaDay", null, null, null, have < q.n)) + '<p class="note">Jeden Tag ein anderes Angebot!</p></div>';
    html += '<div class="tr-rest"><div class="tabs"><button class="tab' + (tab === "m" ? " on" : "") + '"' + h.attr("tinaTab", "m") + '>👔 Manager</button><button class="tab' + (tab === "p" ? " on" : "") + '"' + h.attr("tinaTab", "p") + '>🐾 Pets</button><span class="tr-left">Heute noch <b>' + left + "</b> von " + DAILY + "</span></div>";
    html += '<p class="note">Gib mir <b>drei gleiche</b> – ich gebe dir etwas <b>Besseres</b>! Tippe auf ein Bild, um etwas anderes zu nehmen.</p><div class="tr-scroll">';
    (tab === "m" ? MR : PR).forEach(function (r) {
      var nx = next(tab, r);
      if (!nx) return;
      var T3 = three(tab, r);
      var rd = tab === "m" ? F.rarityDef(r) : F.petRarity(r);
      html += '<div class="tr-row' + (T3.n < 3 ? " wenig" : "") + '">';
      for (var i = 0; i < 3; i++) {
        var o = T3.L[i];
        if (!o) html += '<span class="tr-sl leer" style="--rc:' + rd.Color + '"><small>' + esc(rd.Name) + "</small></span>";
        else {
          var w = It.view(o, true);
          html += '<button class="tr-sl" style="--rc:' + w.col + '"' + h.attr("tinaSwap", r + ":" + i) + "><i>" + w.ic + "</i><b>" + esc(w.name) + "</b><small>" + esc(w.tag) + "</small></button>";
        }
      }
      html += '<span class="tr-ar">➜</span><span class="tr-sl neu" style="--rc:' + nx.Color + '"><i>❓</i><b>' + esc(nx.Name) + "</b></span>" + h.btn("btn-green", T3.n < 3 ? T3.n + "/3" : "Tauschen", "tinaGo", r, null, null, T3.n < 3 || !left) + "</div>";
    });
    html += '</div></div></div><div class="btns">' + h.btn("btn-blue btn-big", "Tschüss!", "popupClose") + "</div></div>";
    return html;
  }
  function tinaShow(again) {
    var el = doc.getElementById("tinaBody");
    var sc = el && el.querySelector(".tr-scroll");
    var y = again && sc ? sc.scrollTop : 0;
    if (again && el) {
      var box = doc.createElement("div");
      box.innerHTML = tina();
      el.innerHTML = box.querySelector("#tinaBody").innerHTML;
      el.querySelector(".tr-scroll").scrollTop = y;
      return;
    }
    U.popup(tina(), { front: true, sound: "none" });
  }
  Tr.tina = function () {
    pickAt = {};
    tab = "m";
    sfx("whoosh", 0.4);
    tinaShow();
  };
  function prize(o) {
    It.give(o);
    did();
    G.save();
    U.closePopup();
    var v = It.view(o);
    U.popup('<div class="popup reveal big" style="--rc:' + v.col + '"><h2>🔄 Gutes Geschäft!</h2><div class="face rv-face"><span class="rays"></span><span class="tr-win">' + v.ic + '</span></div><h2 style="color:' + v.col + '">' + esc(v.tag) + "</h2><div>" + esc(v.name) + '</div><div class="btns">' + h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>", { front: true });
    sfx("fanfare", 0.8);
    if (Pl.sparkle) Pl.sparkle(50, AT[0] + 3, 6, AT[1], [1, 0.85, 0.3], 10, 8);
    if (tk) tk.joy = 2.5;
  }
  function rnd(L) {
    return L[Math.floor(Math.random() * L.length)];
  }
  function up(t, r) {
    var d = daily();
    if (d.N >= DAILY) return;
    var T3 = three(t, r);
    if (T3.L.length < 3 || !next(t, r)) return;
    var o;
    if (t === "p") {
      var id = PR[PR.indexOf(r) + 1];
      o = { t: "p", p: rnd(C.Pets.List.filter(function (p) { return p.Rarity === id; })).Id, i: "" };
    } else {
      var nx = MR[MR.indexOf(r) + 1];
      var area = T3.L[0].m.Area;
      var B = nx ? null : rnd(C.Brainrots.List.filter(function (b) { return b.Rarity === "BrainrotGod"; }));
      o = { t: "m", m: { Id: "M0", Name: B ? B.Name : rnd(C.Managers.Names), Area: area, Rarity: B ? B.Rarity : nx, Brainrot: B ? B.Id : null, Mutation: null, Ability: "", Look: 1 + Math.floor(Math.random() * 999999), Stolen: "" } };
    }
    T3.L.forEach(It.takeOut);
    d.N++;
    pickAt[t + r] = null;
    if (G.autoFill) G.autoFill();
    prize(o);
  }

  // ---- der Wagen ----
  var X = null;
  var tk = null; // { g, joy }
  var tried = false;
  function look() {
    var L = IM.Models.lookFor(41, null, { name: "Lena" });
    L.hair = 0xb8401a;
    L.hairStyle = "long";
    L.skin = 0xf2c49c;
    L.outfit = "vest";
    L.shirt = 0xfff2d8;
    L.jacket = 0x7a2a8a;
    L.pants = 0x2a6a7a;
    L.hat = "none";
    L.pickaxe = false;
    L.face = { eye: "happy", eyeColor: 0x2a9a6a, mouth: "grin", brow: 0x8a2a10, blush: true, glasses: "none", stache: 0, freckles: true };
    return L;
  }
  function build(x) {
    X = x;
    var ry = Math.PI / 2;
    IM.World.addSolid(AT[0] - 2.9, 0, AT[1] - 4.3, AT[0] + 2.8, 11, AT[1] + 4.3, { noRay: true });
    IM.World.addSolid(AT[0] - 0.8, 0, AT[1] - 5.9, AT[0] + 2.6, 2.4, AT[1] - 4.3, { noRay: true });
    var g = new X.THREE.Group();
    g.position.set(AT[0], 0, AT[1]);
    g.rotation.y = ry;
    X.scene.add(g);
    var fig = IM.Models.human(look(), { hi: X.Q > 0 });
    fig.position.set(0, 0.95, -0.4);
    fig.scale.setScalar(0.95);
    g.add(fig);
    g.visible = false;
    tk = { g: g, fig: fig, joy: 0, ok: false };
  }
  function tick(dt, clock) {
    if (!tk) return;
    var P = X.player.p;
    var on = !(IM.Zones && IM.Zones.cur);
    var d = Math.hypot(P.x - AT[0], P.z - AT[1]);
    if (!tk.ok) {
      if (IM.World.lateOk(PACK)) {
        tk.ok = true;
        var w = Pl.model("hsTausch");
        tk.g.add(w);
      } else if (!tried && on && clock > 6) {
        tried = true;
        IM.World.late(PACK, function (ok) {
          if (!ok) tried = false;
        });
      }
    }
    if (Tr.film) d = 12;
    tk.g.visible = on && tk.ok && d < 230 && (P.y > -9 || Tr.film);
    if (!tk.g.visible) return;
    tk.fig.visible = d < 90;
    if (d > 60) return;
    tk.joy = Math.max(0, tk.joy - dt);
    IM.Models.animHuman(tk.fig, clock, tk.joy ? "victory" : d < 16 && clock % 7 < 2.2 ? "gWave" : "idle", 0);
    var a = Math.atan2(P.x - AT[0], P.z - AT[1]) - Math.PI / 2;
    if (Tr.film) a = 0;
    a = Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(a), Math.cos(a))));
    tk.fig.rotation.y += ((d < 26 ? a : 0) - tk.fig.rotation.y) * Math.min(1, dt * 4);
  }
  /** Wagen und Tina (für den Film) */
  Tr.wagon = function () {
    return tk && tk.ok ? tk : null;
  };
  function near(P) {
    if (IM.Progress.inTutorial() || s || ask) return null;
    if (!(IM.Zones && IM.Zones.cur) && P.y < 6 && tk && tk.ok) {
      var d = Math.hypot(P.x - (AT[0] + 4.6), P.z - AT[1]);
      if (d < 5.2) return { id: "tina", action: "Tauschen", object: "🔄 Tausch-Tina", hold: 0, x: AT[0] + 3, y: 7.4, z: AT[1], d: d, run: Tr.tina };
    }
    if ((IM.Brawl && IM.Brawl.carrying && IM.Brawl.carrying()) || (IM.Party && IM.Party.here)) return null;
    var L = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    var best = null;
    for (var id in L) {
      var p = L[id];
      if (!p.name) continue;
      var q = Math.hypot(P.x - p.x, P.z - p.z);
      if (q < 5 && Math.abs(P.y - p.y) < 3 && (!best || q < best.q)) best = { q: q, id: id, p: p };
    }
    // zählt weniger als alles andere in der Nähe
    return best ? { id: "tausch:" + best.id, action: "Tauschen", object: "🤝 " + best.p.name, hold: 0.45, x: best.p.x, y: best.p.y + 8.6, z: best.p.z, d: best.q + 4, run: function () { Tr.ask(best.id); } } : null;
  }

  // ------------------------------------------------------------------
  Tr.admin = function (what) {
    var d = data();
    if (what === "tauschneu") {
      d.Day = "";
      G.save();
      return [true, "🔄 Tina tauscht heute wieder " + DAILY + "-mal"];
    }
    if (what === "tauschbot") {
      if (s || ask) return [false, "Es läuft schon ein Tausch"];
      U.closePanel();
      begin("bot", "Test-Bot", nonce());
      return [true, "🤝 Test-Tausch gestartet"];
    }
    if (what === "tauschtina") {
      U.closePanel();
      Tr.tina();
      return [true, "🔄 Tina ist da"];
    }
    return [false, "Unbekannt"];
  };
  Tr._ = function () {
    return { s: s, ask: ask, inc: inc, deal: deal, three: three, beat: beat };
  };

  Pl.place({
    id: "tina",
    icon: "🔄",
    name: "Tausch-Tina",
    text: "Gib ihr drei gleiche Manager oder Pets und bekomme etwas Besseres",
    x: AT[0] + 3,
    z: AT[1],
    ly: 12.6,
    tx: 6,
    build: build,
    tick: tick,
    prompt: near,
  });
  var A = U.ACTIONS;
  A.trAsk = Tr.ask;
  A.trYes = Tr.accept;
  A.trNo = Tr.decline;
  A.trPut = Tr.put;
  A.trOut = function (i) { Tr.out(+i); };
  A.trOk = Tr.ok;
  A.trCancel = Tr.cancel;
  A.trOpt = function (v) { Tr.setOpen(v === "1"); };
  A.trTab = function (t) {
    if (!s) return;
    s.tab = t;
    paint();
    var L = doc.getElementById("trList");
    if (L) L.scrollTop = 0;
  };
  A.tinaTab = function (t) {
    tab = t === "p" ? "p" : "m";
    tinaShow(true);
  };
  A.tinaSwap = function (v) {
    var q = String(v).split(":");
    var k = tab + q[0];
    if (!pickAt[k]) pickAt[k] = [0, 0, 0];
    if (three(tab, q[0]).n <= 3) return U.toast("Du hast nur diese hier.", "info");
    pickAt[k][+q[1]] += 3;
    sfx("tick", 0.6);
    tinaShow(true);
  };
  A.tinaGo = function (r) {
    up(tab, r);
  };
  A.tinaDay = function () {
    var d = daily();
    var q = deal();
    if (d.D || It.count(q.it.Id) < q.n) return;
    var L = q.give.t === "m" ? G.data.Managers.length < C.Managers.MaxOwned : G.data.Pets.length < C.Pets.MaxOwned;
    if (!L) return U.toast("Du hast dafür keinen Platz mehr.", "warn");
    It.add(q.it.Id, -q.n);
    d.D = 1;
    prize(q.give);
  };
  root.setInterval(beat, 200);
  // mitten in der Übergabe geschlossen: alles zurück
  var wait = root.setInterval(function () {
    if (!G.data || !G.data.Extra || !G.data.Items) return;
    root.clearInterval(wait);
    if (!s && refund()) U.toast("🤝 Ein Tausch wurde unterbrochen. Deine Sachen sind wieder da.", "info");
  }, 700);
})(typeof window !== "undefined" ? window : globalThis);
