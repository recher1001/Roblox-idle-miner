/*
  items.js - Items (Dietriche, Rauchbomben ...) und Duelle mit Einsatz
  ====================================================================
  Items gewinnt man in Kämpfen. Sie helfen beim Stehlen.
  Einsatz-Duell: Beide legen einen Manager, ein Pet oder ein Item hinein und
  bestätigen. Beim Start nimmt jedes Spiel den eigenen Einsatz heraus und legt
  ihn in den „Topf“ (Escrow). Wer gewinnt, bekommt beides. Wer das Spiel
  mittendrin schließt, verliert seinen Einsatz.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var F = IM.Formulas;
  var G = IM.Game;
  var P = IM.Progress;
  var It = {};
  IM.Items = It;

  It.LIST = [
    { Id: "pick", Pic: "shPick", Icon: "🗝️", Name: "Dietrich", Color: "#ffc21a", W: 44, Desc: "Ein zusätzlicher Versuch beim Stehlen" },
    { Id: "smoke", Pic: "shSmoke", Icon: "💨", Name: "Rauchbombe", Color: "#7fd0ff", W: 25, Arm: true, Desc: "Die Wache hat 30 % weniger Leben" },
    { Id: "potion", Pic: "shPotion", Icon: "🧪", Name: "Krafttrank", Color: "#5de07a", W: 17, Arm: true, Desc: "+30 % Leben im nächsten Kampf gegen Bots" },
    { Id: "seal", Pic: "shSeal", Icon: "🛡️", Name: "Schutzsiegel", Color: "#6aa8ff", W: 9, Desc: "Sofort 15 Minuten Schutzschild" },
    { Id: "gold", Pic: "shGold", Icon: "🌟", Name: "Goldener Handschuh", Color: "#ffd94a", W: 5, Arm: true, Desc: "Der nächste gestohlene Manager wird zu Gold" },
  ];
  var BY = {};
  It.LIST.forEach(function (i) {
    BY[i.Id] = i;
  });
  It.def = function (id) {
    return typeof id === "string" && Object.prototype.hasOwnProperty.call(BY, id) ? BY[id] : null;
  };
  var MAX = 999;

  function U() {
    return IM.UI;
  }
  function esc(s) {
    return U().h.esc(String(s));
  }
  function now() {
    return Date.now() / 1000;
  }

  // ------------------------------------------------------------------
  // Speichern
  // ------------------------------------------------------------------
  function cleanManager(m) {
    if (!m || typeof m !== "object" || typeof m.Id !== "string" || !/^M\d{1,9}$/.test(m.Id) || ["Shaft", "Elevator", "Warehouse"].indexOf(m.Area) < 0) return null;
    var br = F.brainrotDef(m.Brainrot);
    return {
      Id: m.Id,
      Name: br ? br.Name : String(m.Name || "Manager").slice(0, 24),
      Area: m.Area,
      Rarity: br ? br.Rarity : F.rarityDef(m.Rarity).Id,
      Ability: String(m.Ability || "").slice(0, 16),
      Brainrot: br ? br.Id : null,
      Mutation: F.mutationDef(m.Mutation) ? m.Mutation : null,
      Look: Math.max(1, Math.floor(+m.Look || 1)),
      Stolen: typeof m.Stolen === "string" ? m.Stolen.slice(0, 24) : "",
    };
  }
  function sanitize(raw, d) {
    var r = raw && typeof raw.Items === "object" && raw.Items ? raw.Items : {};
    var out = { N: {}, Arm: {}, Pot: null, Won: 0, Lost: 0 };
    It.LIST.forEach(function (i) {
      var n = r.N ? Math.floor(+r.N[i.Id]) : 0;
      out.N[i.Id] = n > 0 ? Math.min(MAX, n) : 0;
      if (i.Arm && r.Arm && r.Arm[i.Id] === true) out.Arm[i.Id] = true;
    });
    out.Won = Math.max(0, Math.min(1e9, Math.floor(+r.Won) || 0));
    out.Lost = Math.max(0, Math.min(1e9, Math.floor(+r.Lost) || 0));
    if (r.Pot && typeof r.Pot === "object") {
      var t = r.Pot.t;
      var p = null;
      if (t === "m") {
        var m = cleanManager(r.Pot.m);
        if (m) p = { t: "m", m: m };
      } else if (t === "p" && F.petDef(r.Pot.p)) p = { t: "p", p: r.Pot.p };
      else if (t === "i" && It.def(r.Pot.p)) p = { t: "i", p: r.Pot.p };
      if (p) {
        p.who = P.cleanName(r.Pot.who) || "";
        out.Pot = p;
      }
    }
    d.Items = out;
  }
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    sanitize(raw, d);
  };
  It.data = function () {
    if (!G.data) return null;
    if (!G.data.Items) sanitize({}, G.data);
    return G.data.Items;
  };

  It.count = function (id) {
    var d = It.data();
    return d && It.def(id) ? d.N[id] || 0 : 0;
  };
  It.add = function (id, n) {
    var d = It.data();
    if (!d || !It.def(id)) return;
    d.N[id] = Math.max(0, Math.min(MAX, (d.N[id] || 0) + (n || 1)));
    if (!d.N[id]) delete d.Arm[id];
  };
  /** scharf gestelltes Item verbrauchen: true, wenn eins da war */
  It.take = function (id) {
    var d = It.data();
    if (!d || !d.Arm[id] || !d.N[id]) return false;
    It.add(id, -1);
    delete d.Arm[id];
    return true;
  };
  It.use = function (id) {
    var def = It.def(id);
    var d = It.data();
    if (!def || !d.N[id]) return [false, "Davon hast du keins. Gewinne Kämpfe!"];
    if (def.Arm) {
      if (d.Arm[id]) delete d.Arm[id];
      else d.Arm[id] = true;
      return [true, d.Arm[id] ? def.Icon + " " + def.Name + " ist bereit" : null];
    }
    if (id === "seal") {
      if (!IM.Raid) return [false, "Geht gerade nicht."];
      It.add(id, -1);
      var r = IM.Raid.data();
      r.Shield = Math.max(r.Shield, now()) + 900;
      G.save();
      return [true, "🛡️ 15 Minuten Schutz!"];
    }
    return [true, "🗝️ Wird beim Stehlen von selbst benutzt"];
  };

  // ------------------------------------------------------------------
  // Belohnungen aus Kämpfen
  // ------------------------------------------------------------------
  function roll(lucky) {
    var tot = 0;
    It.LIST.forEach(function (i) {
      tot += i.W + (lucky && i.W < 20 ? 8 : 0);
    });
    var x = Math.random() * tot;
    for (var j = 0; j < It.LIST.length; j++) {
      x -= It.LIST[j].W + (lucky && It.LIST[j].W < 20 ? 8 : 0);
      if (x <= 0) return It.LIST[j].Id;
    }
    return "pick";
  }
  It.roll = roll;
  var CHANCE = { ladder: 0.35, quick: 0.35, manager: 0.2, raid: 0.3, pvp: 0.5 };
  /** Items nach einem Sieg; gibt die Liste der Ids zurück */
  It.drop = function (kind, stage, first) {
    var out = [];
    if (kind === "boss") out.push(roll(true), roll(true));
    else if (kind === "ladder" && first) out.push(roll(stage >= 5));
    else if (CHANCE[kind] && Math.random() < CHANCE[kind]) out.push(roll(kind === "raid" && stage >= 4));
    out.forEach(function (id) {
      It.add(id, 1);
    });
    return out;
  };
  function pic(i) {
    return U().bild("obj:" + i.Pic, i.Icon);
  }
  It.dropHtml = function (list) {
    if (!list || !list.length) return "";
    return (
      '<div class="item-drop">' +
      list
        .map(function (id) {
          var d = It.def(id);
          return '<span class="it-pill" style="--rc:' + d.Color + '"><i>' + pic(d) + "</i><b>+1 " + esc(d.Name) + "</b><small>" + esc(d.Desc) + "</small></span>";
        })
        .join("") +
      "</div>"
    );
  };

  /** Item-Leiste (im Überfall-Menü) */
  It.barHtml = function () {
    var d = It.data();
    var h = U().h;
    var html = '<h3 class="raid-h">🎒 Deine Items <span class="sub">gewinnst du in Kämpfen – tippe zum Benutzen</span></h3><div class="items">';
    It.LIST.forEach(function (i) {
      var n = d.N[i.Id] || 0;
      html += '<button class="item' + (n ? "" : " none") + (d.Arm[i.Id] ? " arm" : "") + '" style="--rc:' + i.Color + '"' + h.attr("itemUse", i.Id) + '><span class="it-ic">' + pic(i) + '</span><span class="it-n">' + n + "</span><b>" + esc(i.Name) + "</b><small>" + (d.Arm[i.Id] ? "✅ bereit" : esc(i.Desc)) + "</small></button>";
    });
    return html + "</div>";
  };

  // ------------------------------------------------------------------
  // Einsatz-Duelle
  // ------------------------------------------------------------------
  /** Angebot übers Netz: { t: "m"|"p"|"i", ... } */
  function wire(o) {
    if (!o) return null;
    if (o.t === "m") {
      var m = o.m;
      return { t: "m", m: { i: m.Id, n: m.Name, r: m.Rarity, b: m.Brainrot || "", u: m.Mutation || "", a: m.Area, k: m.Look || 0, o: m.Stolen || "", ab: m.Ability || "" } };
    }
    return { t: o.t, p: o.p, i: o.i || "" };
  }
  It.wire = wire;
  /** Angebot aus dem Netz prüfen */
  It.cleanOffer = function (o) {
    if (!o || typeof o !== "object") return null;
    if (o.t === "m") {
      var m = IM.Raid.cleanMgr(o.m);
      if (!m) return null;
      m.Ability = typeof o.m.ab === "string" ? o.m.ab.slice(0, 16) : "";
      return { t: "m", m: m };
    }
    if (o.t === "p" && typeof o.p === "string" && F.petDef(o.p)) return { t: "p", p: o.p, i: typeof o.i === "string" ? o.i.slice(0, 12) : "" };
    if (o.t === "i" && It.def(o.p)) return { t: "i", p: o.p, i: "" };
    return null;
  };
  /** Habe ich das noch? */
  It.owns = function (o) {
    if (!o) return false;
    if (o.t === "m") return !!F.findManager(G.data, o.m.Id);
    if (o.t === "p") return !!G.findPet(o.i);
    return It.count(o.p) > 0;
  };
  It.same = function (a, b) {
    if (!a || !b || a.t !== b.t) return false;
    return a.t === "m" ? a.m.Id === b.m.Id : a.p === b.p && (a.i || "") === (b.i || "");
  };
  function value(o) {
    // grober Wert nur für den Hinweis „viel mehr wert“
    if (o.t === "m") return F.rarityIndex(o.m.Rarity) * (o.m.Brainrot ? 2 : 1);
    if (o.t === "p") {
      var def = F.petDef(o.p);
      var ix = 0;
      C.Pets.Rarities.forEach(function (r, i) {
        if (r.Id === def.Rarity) ix = i + 1;
      });
      return ix + (def.Tier || 0);
    }
    return 2;
  }
  It.view = function (o, lazy) {
    var ic;
    var name;
    var tag;
    var col;
    var sub = "";
    if (o.t === "m") {
      var rd = F.rarityDef(o.m.Rarity);
      var mut = F.mutationDef(o.m.Mutation);
      var img = null;
      var fc = lazy ? face(o.m) : "";
      try {
        img = fc ? null : IM.World && IM.World.ok && IM.World.portrait ? IM.World.portrait(o.m) : null;
      } catch (e) {
        img = null;
      }
      ic = fc ? fc : img ? '<img alt="" src="' + img + '">' : F.managerIcon(o.m);
      name = o.m.Name;
      tag = rd.Name;
      col = rd.Color;
      sub = mut ? mut.Icon + " " + mut.Name + " x" + mut.Mult : o.m.Brainrot ? "🧠 Brainrot" : "Manager";
    } else if (o.t === "p") {
      var pd = F.petDef(o.p);
      var pr = F.petRarity(pd.Rarity);
      ic = U().bild("pet:" + pd.Id, pd.Icon);
      name = pd.Name;
      tag = pr.Name;
      col = pr.Color;
      sub = "Pet · " + F.formatPetMultiplier(pd.Multiplier);
    } else {
      var id = It.def(o.p);
      ic = pic(id);
      name = id.Name;
      tag = "Item";
      col = id.Color;
      sub = id.Desc;
    }
    return { ic: ic, name: name, tag: tag, col: col, sub: sub };
  };
  It.offerHtml = function (o, title) {
    var v = It.view(o);
    return '<div class="offer" style="--rc:' + v.col + '"><small>' + title + '</small><span class="of-ic">' + v.ic + "</span><b>" + esc(v.name) + '</b><span class="tag" style="--rc:' + v.col + '">' + esc(v.tag) + "</span><small>" + esc(v.sub) + "</small></div>";
  };
  It.dealHtml = function (mine, theirs, who) {
    var warn = value(mine) >= value(theirs) + 2 ? '<p class="deal-warn">⚠️ Dein Einsatz ist viel mehr wert als der von ' + esc(who) + "!</p>" : "";
    return '<div class="deal">' + It.offerHtml(mine, "Du setzt") + '<span class="deal-vs">VS</span>' + It.offerHtml(theirs, esc(who) + " setzt") + "</div>" + warn;
  };

  // ---- Auswahl ----
  var ch = null; // { who, id, theirs, tab }
  /** Gesicht des Managers: 3D-Porträt, das nach und nach nachgeladen wird */
  function face(m) {
    var w = IM.World;
    if (!(w && w.ok && w.portraitLazy)) return "";
    var p = w.portraitLazy(m);
    if (p.url) return '<span class="card-icon has-portrait"><img class="card-portrait" alt="" src="' + p.url + '"></span>';
    return p.key ? '<span class="card-icon has-portrait" data-pk="' + p.key + '">' + F.managerIcon(m) + "</span>" : "";
  }
  function choices(tab) {
    var d = G.data;
    if (tab === "m") {
      return d.Managers.slice()
        .sort(function (a, b) {
          return F.rarityIndex(b.Rarity) - F.rarityIndex(a.Rarity);
        })
        .slice(0, 80)
        .map(function (m) {
          var mut = F.mutationDef(m.Mutation);
          return { key: "m:" + m.Id, face: face(m), ic: F.managerIcon(m), name: m.Name, sub: (mut ? mut.Icon + " " : "") + F.rarityDef(m.Rarity).Name, col: F.rarityDef(m.Rarity).Color };
        });
    }
    if (tab === "p") {
      return F.sortPetsByPower(d.Pets).map(function (p) {
        var def = F.petDef(p.Pet);
        var r = F.petRarity(def.Rarity);
        return { key: "p:" + p.Id, ic: U().bild("pet:" + def.Id, def.Icon), name: def.Name, sub: r.Name + " · " + F.formatPetMultiplier(def.Multiplier), col: r.Color };
      });
    }
    return It.LIST.filter(function (i) {
      return It.count(i.Id) > 0;
    }).map(function (i) {
      return { key: "i:" + i.Id, ic: pic(i), name: i.Name, sub: It.count(i.Id) + "×", col: i.Color };
    });
  }
  function fromKey(key) {
    var t = key.charAt(0);
    var id = key.slice(2);
    if (t === "m") {
      var m = F.findManager(G.data, id);
      return m ? { t: "m", m: m } : null;
    }
    if (t === "p") {
      var p = G.findPet(id);
      return p ? { t: "p", p: p.Pet, i: p.Id } : null;
    }
    return It.count(id) > 0 ? { t: "i", p: id, i: "" } : null;
  }
  It.value = value;
  It.pic = pic;
  It.choices = choices;
  It.fromKey = fromKey;
  function chooser() {
    var h = U().h;
    var html = '<div class="popup stake-pop"><h2>💰 Dein Einsatz</h2>';
    html += '<p class="note">' + (ch.theirs ? "<b>" + esc(ch.who) + "</b> hat schon gewählt. Was legst du hinein?" : "Was legst du hinein? <b>" + esc(ch.who) + "</b> wählt danach auch etwas.") + "</p>";
    if (ch.theirs) html += '<div class="deal one">' + It.offerHtml(ch.theirs, esc(ch.who) + " setzt") + "</div>";
    html += '<div class="tabs">';
    [["m", "👔 Manager"], ["p", "🐾 Pets"], ["i", "🎒 Items"]].forEach(function (t) {
      html += '<button class="tab' + (ch.tab === t[0] ? " on" : "") + '"' + h.attr("stakeTab", t[0]) + ">" + t[1] + "</button>";
    });
    html += '</div><div class="stake-list">';
    var list = choices(ch.tab);
    list.forEach(function (c) {
      html += '<button class="stake-it" style="--rc:' + c.col + '"' + h.attr("stakePick", c.key) + ">" + (c.face || "<span>" + c.ic + "</span>") + "<b>" + esc(c.name) + "</b><small>" + esc(c.sub) + "</small></button>";
    });
    if (!list.length) html += '<p class="note">' + (ch.tab === "m" ? "Du hast noch keine Manager." : ch.tab === "p" ? "Du hast noch keine Pets. Öffne ein Ei!" : "Du hast noch keine Items. Gewinne Kämpfe gegen Bots!") + "</p>";
    html += '</div><p class="deal-warn">⚠️ Verlierst du das Duell, ist dein Einsatz weg. Setze nur, was du auch verlieren willst.</p>';
    html += '<div class="btns">' + h.btn("btn-red btn-big", "Abbrechen", "stakeCancel") + "</div></div>";
    U().popup(html, { front: true, sound: "none" });
  }
  /** Auswahl öffnen. cb(angebot | null) */
  It.choose = function (who, theirs, cb) {
    ch = { who: who, theirs: theirs || null, cb: cb, tab: G.data.Managers.length ? "m" : G.data.Pets.length ? "p" : "i" };
    chooser();
  };
  It.choosing = function () {
    return !!ch;
  };
  It.dropChoice = function () {
    if (!ch) return;
    ch = null;
    U().closePopup();
  };

  // ---- Topf ----
  /** etwas aus dem eigenen Besitz nehmen (auch für tausch.js) */
  It.takeOut = function (o) {
    if (o.t === "m") G.fire(o.m.Id);
    else if (o.t === "p") {
      G.data.Pets = G.data.Pets.filter(function (p) {
        return p.Id !== o.i;
      });
    } else It.add(o.p, -1);
  };
  /** eigenen Einsatz herausnehmen und in den Topf legen */
  It.putIn = function (o, who) {
    var d = It.data();
    if (d.Pot || !It.owns(o)) return false;
    d.Pot = o.t === "m" ? { t: "m", m: cleanManager(F.findManager(G.data, o.m.Id)), who: who } : { t: o.t, p: o.p, who: who };
    It.takeOut(o);
    if (o.t === "m" && G.autoFill) G.autoFill();
    G.save();
    return true;
  };
  function give(o) {
    if (o.t === "m") {
      var m = o.m;
      var r = G.hire(m.Area, { Rarity: m.Rarity, Brainrot: m.Brainrot, Mutation: m.Mutation, Look: m.Look, Name: m.Name, Ability: m.Ability, Stolen: m.Stolen || "", Free: true, Silent: true });
      if (r[0]) {
        G.placeInBase(r[2]);
        return true;
      }
    } else if (o.t === "p") {
      if (G.addPet(o.p, true)) return true;
    } else {
      It.add(o.p, 1);
      return true;
    }
    G.addGems(5); // kein Platz mehr: Trostpreis
    return false;
  }
  It.give = give;
  /** Ende des Duells: Gewinner bekommt beides. Gibt HTML für das Ergebnis zurück */
  It.settle = function (won, theirs, who) {
    var d = It.data();
    var pot = d.Pot;
    d.Pot = null;
    if (!pot) return "";
    var html;
    if (won) {
      give(pot);
      var loot = theirs;
      if (loot.t === "m") loot = { t: "m", m: Object.assign({}, loot.m, { Stolen: "" }) };
      give(loot);
      d.Won++;
      html = '<p class="dr-new big">💰 Du bekommst alles!</p><div class="deal">' + It.offerHtml(loot, "Gewonnen von " + esc(who)) + It.offerHtml(pot, "Zurück zu dir") + "</div>";
    } else {
      d.Lost++;
      html = '<p class="dr-new">💸 Dein Einsatz geht an ' + esc(who) + '.</p><div class="deal">' + It.offerHtml(pot, "Verloren") + "</div>";
    }
    G.save();
    return html;
  };
  /** Kampf kam nicht zustande: Einsatz zurück */
  It.refund = function () {
    var d = It.data();
    if (!d.Pot) return;
    var p = d.Pot;
    d.Pot = null;
    give(p);
    G.save();
  };
  /** Beim Laden: mitten im Duell geschlossen = Einsatz verloren */
  function leftover() {
    var d = It.data();
    if (!d || !d.Pot || (IM.Fight && IM.Fight.active())) return;
    var p = d.Pot;
    d.Pot = null;
    d.Lost++;
    G.save();
    U().popup('<div class="popup"><h2>💸 Einsatz verloren</h2><p>Du hast das Spiel mitten im Einsatz-Duell' + (p.who ? " gegen <b>" + esc(p.who) + "</b>" : "") + " geschlossen. Das zählt als Niederlage.</p>" + '<div class="deal">' + It.offerHtml(p, "Verloren") + '</div><div class="btns">' + U().h.btn("btn-blue btn-big", "Okay", "popupClose") + "</div></div>", { sound: "none" });
  }

  It.admin = {
    all: function (n) {
      It.LIST.forEach(function (i) {
        It.add(i.Id, n || 5);
      });
      return [true, "🎒 Je " + (n || 5) + " Items bekommen"];
    },
    clear: function () {
      It.LIST.forEach(function (i) {
        It.add(i.Id, -MAX);
      });
      return [true, "🎒 Items gelöscht"];
    },
    /** Einsatz-Duell gegen einen Bot (zum Ausprobieren) */
    test: function () {
      var bl = C.Brainrots.List;
      var br = bl[Math.floor(Math.random() * Math.min(5, bl.length))];
      var theirs = { t: "m", m: { Id: "M0", Name: br.Name, Area: "Shaft", Rarity: br.Rarity, Brainrot: br.Id, Mutation: null, Ability: "", Look: 1, Stolen: "" } };
      It.choose("Test-Bot", theirs, function (mine) {
        if (!mine) return;
        var cfg = IM.Fight._quickBot();
        cfg.name = "Test-Bot";
        cfg.stake = { mine: mine, theirs: theirs };
        IM.Fight.start(cfg);
      });
      return [true, null];
    },
  };

  It.init = function () {
    var AC = U().ACTIONS;
    AC.itemUse = function (id) {
      var r = It.use(id);
      if (r[1]) U().toast(r[1], r[0] ? "success" : "info");
      if (U().refreshPanel) U().refreshPanel(true);
    };
    AC.stakeTab = function (t) {
      if (!ch) return;
      ch.tab = t;
      U().closePopup();
      chooser();
    };
    AC.stakePick = function (key) {
      if (!ch) return;
      var o = fromKey(String(key));
      if (!o) return;
      var c = ch;
      ch = null;
      U().closePopup();
      c.cb(o);
    };
    AC.stakeCancel = function () {
      var c = ch;
      ch = null;
      U().closePopup();
      if (c) c.cb(null);
    };
    var wait = root.setInterval(function () {
      if (!G.data || !G.data.Items) return;
      root.clearInterval(wait);
      leftover();
    }, 500);
  };
})(typeof window !== "undefined" ? window : globalThis);
