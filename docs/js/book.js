/*
  book.js - Das Sammelbuch
  ========================
  Fünf Seiten: Brainrots, Pets, Manager, Fische und Goldenten. Jeder neue Eintrag bringt
  für immer +1 % Geld. Bei Brainrots und Managern zählt jede Farbe (Gold,
  Diamant, Lava, Galaxie, Regenbogen) einzeln. Einmal entdeckt bleibt
  entdeckt, auch wenn man die Figur verkauft oder einen Rebirth macht.

  Gespeichert in G.data.Extra.Book = { B: {id: bits}, M: {seltenheit: bits}, P: {id: 1}, Got: {"seite:stufe": 1} }
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var F = IM.Formulas;
  var G = IM.Game;
  var E = IM.Extra;
  if (!E) return;
  var K = {};
  IM.Book = K;

  // Farben: Bit 0 = normal, danach von häufig nach selten
  var MUTS = [{ Id: "", Name: "Normal", Icon: "⚪", Color: "#cfd6de" }].concat(
    C.Mutations.slice().sort(function (a, b) {
      return b.Chance - a.Chance;
    })
  );
  var HUMAN = C.Managers.Rarities.filter(function (r) {
    return r.Weight > 0;
  });
  var PAGES = [
    { Id: "br", Name: "🧠 Brainrots" },
    { Id: "pet", Name: "🐾 Pets" },
    { Id: "mgr", Name: "👔 Manager" },
    { Id: "fish", Name: "🐟 Fische" },
    { Id: "ente", Name: "🦆 Goldenten" },
  ];
  var GOALS = [
    { P: 0.25, T: "1 🎡", spins: 1 },
    { P: 0.5, T: "5 💎", gems: 5 },
    { P: 0.75, T: "20 💠 + 2 🎡", spins: 2, shards: 20 },
    { P: 1, T: "25 💎 + 40 💠", gems: 25, shards: 40 },
  ];
  var PR = {};
  C.Pets.Rarities.forEach(function (r) {
    PR[r.Id] = r;
  });
  K.PAGES = PAGES;
  K.MUTS = MUTS;

  function bits(n) {
    var c = 0;
    for (; n; n >>= 1) c += n & 1;
    return c;
  }
  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  K.clean = function (r) {
    r = isObj(r) ? r : {};
    var full = (1 << MUTS.length) - 1;
    var d = { B: {}, M: {}, P: {}, Got: {}, On: r.On === 1 ? 1 : 0 };
    function b(from, to, id) {
      var v = isObj(from) ? from[id] : 0;
      if (typeof v === "number" && v > 0 && v === v) to[id] = Math.floor(v) & full;
    }
    C.Brainrots.List.forEach(function (x) {
      b(r.B, d.B, x.Id);
    });
    HUMAN.forEach(function (x) {
      b(r.M, d.M, x.Id);
    });
    C.Pets.List.forEach(function (x) {
      if (isObj(r.P) && r.P[x.Id]) d.P[x.Id] = 1;
    });
    PAGES.forEach(function (p) {
      GOALS.forEach(function (g, i) {
        if (isObj(r.Got) && r.Got[p.Id + i]) d.Got[p.Id + i] = 1;
      });
    });
    return d;
  };
  function data() {
    var d = E.data();
    if (!d.Book || !d.Book.B) d.Book = K.clean(d.Book);
    return d.Book;
  }

  /** [entdeckt, alle] einer Seite */
  K.count = function (page) {
    var d = data();
    var n = 0;
    if (page === "fish") return [E.fishKinds(), E.FISH.length];
    if (page === "ente") return IM.Enten ? [IM.Enten.count(), IM.Enten.N] : [0, 40];
    if (page === "pet") return [Object.keys(d.P).length, C.Pets.List.length];
    var o = page === "br" ? d.B : d.M;
    Object.keys(o).forEach(function (k) {
      n += bits(o[k]);
    });
    return [n, (page === "br" ? C.Brainrots.List.length : HUMAN.length) * MUTS.length];
  };
  var total = -1;
  K.total = function () {
    if (total < 0) {
      total = 0;
      PAGES.forEach(function (p) {
        total += K.count(p.Id)[0];
      });
    }
    return total;
  };
  K.dirty = function () {
    total = -1;
  };
  /** Geld-Bonus: jeder Eintrag +1 % */
  F.bookBonus = function (d) {
    return d === G.data ? 1 + K.total() * 0.01 : 1;
  };

  // ------------------------------------------------------------------
  // Entdecken
  // ------------------------------------------------------------------
  var fresh = {}; // seit dem letzten Öffnen neu ("br:Id", "pet:Id" ...)
  var waiting = [];
  function mutBit(id) {
    for (var i = 1; i < MUTS.length; i++) if (MUTS[i].Id === id) return i;
    return 0;
  }
  function note(key, name) {
    total = -1;
    if (!data().On) return; // der erste Blick in einen alten Spielstand bleibt still
    fresh[key] = 1;
    waiting.push(name);
  }
  K.seePet = function (id) {
    id = F.petBase(id);
    var d = data();
    var def = F.petDef(id);
    if (!def || d.P[id]) return;
    d.P[id] = 1;
    note("pet:" + id, def.Icon + " " + def.Name);
  };
  K.seeManager = function (m) {
    var d = data();
    var def = F.brainrotDef(m.Brainrot);
    var o = def ? d.B : d.M;
    var id = def ? def.Id : m.Rarity;
    if (
      !def &&
      !HUMAN.some(function (r) {
        return r.Id === id;
      })
    )
      return;
    var i = mutBit(m.Mutation);
    if ((o[id] || 0) & (1 << i)) return;
    o[id] = (o[id] || 0) | (1 << i);
    note((def ? "br:" : "mgr:") + id, (def ? def.Icon + " " + def.Name : "👔 " + F.rarityDef(id).Name) + (i ? " " + MUTS[i].Icon : ""));
  };
  function scan() {
    G.data.Managers.forEach(K.seeManager);
    G.data.Pets.forEach(function (p) {
      K.seePet(p.Pet);
    });
    data().On = 1;
  }
  K.scan = scan;
  var addPet = G.addPet;
  G.addPet = function (id, eq) {
    var p = addPet(id, eq);
    if (p) K.seePet(id);
    return p;
  };
  G.on(function (kind, m) {
    if (kind === "reveal" && m && G.data) K.seeManager(m);
  });

  var t = 1;
  var sayT = 0;
  var fishN = -1;
  K.tick = function (dt) {
    if (!G.data) return;
    t -= dt;
    sayT -= dt;
    if (t > 0) return;
    t = 1.5;
    scan();
    var fn = E.fishKinds();
    if (fn !== fishN) {
      fishN = fn;
      total = -1;
    }
    // Alles Neue in einer einzigen, kurzen Meldung
    if (waiting.length && sayT <= 0 && !(IM.Cinema && IM.Cinema.active()) && !IM.UI.popupIsOpen()) {
      var n = waiting.length;
      IM.UI.toast("📖 Neu im Sammelbuch: " + (n > 2 ? n + " Einträge" : waiting.join(", ")) + " · +" + n + " % Geld", "gold");
      waiting = [];
      sayT = 25;
    }
  };

  // ------------------------------------------------------------------
  // Belohnungen
  // ------------------------------------------------------------------
  function goalReady(page, i) {
    var c = K.count(page);
    return !data().Got[page + i] && c[0] >= Math.ceil(c[1] * GOALS[i].P);
  }
  function pageReady(page) {
    return GOALS.some(function (g, i) {
      return goalReady(page, i);
    });
  }
  K.ready = function () {
    var n = 0;
    PAGES.forEach(function (p) {
      GOALS.forEach(function (g, i) {
        if (goalReady(p.Id, i)) n++;
      });
    });
    return n;
  };
  K.claim = function (key) {
    var page = key.slice(0, -1);
    var i = +key.slice(-1);
    if (!GOALS[i] || !goalReady(page, i)) return null;
    data().Got[key] = 1;
    var g = GOALS[i];
    if (g.gems) G.addGems(g.gems);
    if (g.spins) E.data().Spins += g.spins;
    if (g.shards) E.data().Shards += g.shards;
    G.save();
    return g.T;
  };

  // ------------------------------------------------------------------
  // Anzeige (Reiter "Sammelbuch" unter Extras)
  // ------------------------------------------------------------------
  var page = "br";
  K.page = function (p) {
    if (p) page = p;
    return page;
  };
  function dots(v) {
    return (
      '<div class="bk-dots">' +
      MUTS.map(function (m, i) {
        return '<i class="' + (v & (1 << i) ? "on" : "") + '" style="--dc:' + m.Color + '" title="' + m.Name + '"></i>';
      }).join("") +
      "</div>"
    );
  }
  function card(key, got, name, small, color, rar, extra) {
    var isNew = fresh[key];
    return '<div class="fs' + (got ? "" : " no") + '" style="--rc:' + color + '">' + (isNew ? '<u class="bk-new">Neu!</u>' : "") + '<div class="fs-i">' + small.pic + "</div><b>" + (got ? name : "???") + "</b>" + (extra || "") + "<small>" + small.text + "</small><em>" + rar + "</em></div>";
  }
  function eggOf(id) {
    var e = C.Eggs.filter(function (x) {
      return x.Chances.some(function (c) {
        return c.Pet === id;
      });
    })[0];
    return e ? "aus dem " + e.Name : "sehr geheim";
  }
  K.html = function (fishHtml) {
    var d = data();
    var c = K.count(page);
    var html = '<div class="bk-sub">';
    PAGES.forEach(function (p) {
      var n = K.count(p.Id);
      html += '<button class="bk-tab' + (page === p.Id ? " on" : "") + '" data-action="bkPage" data-arg="' + p.Id + '">' + p.Name + " <b>" + n[0] + "/" + n[1] + "</b>" + (pageReady(p.Id) ? ' <span class="tdot">!</span>' : "") + "</button>";
    });
    html += "</div>";
    html += '<div class="bk-head"><div class="bk-sum"><b>+' + K.total() + ' %</b><span>Geld für immer</span></div><div class="bk-way"><div class="bar"><i style="width:' + (c[0] / c[1]) * 100 + '%"></i></div><div class="bk-goals">';
    GOALS.forEach(function (g, i) {
      var got = d.Got[page + i];
      var ok = goalReady(page, i);
      html += ok ? '<button class="btn btn-green btn-small" data-action="bkGet" data-arg="' + page + i + '">🎁 ' + g.T + "</button>" : '<span class="' + (got ? "got" : "") + '">' + (got ? "✅ " : "") + "<b>" + Math.ceil(c[1] * g.P) + "</b> " + g.T + "</span>";
    });
    html += '</div></div></div><p class="note">Jeder neue Eintrag bringt <b>+1 % Geld</b>. Entdeckt bleibt entdeckt!' + (page === "br" || page === "mgr" ? " Jeder Punkt ist eine Farbe: normal " + MUTS.slice(1).map(function (m) { return m.Icon; }).join(" ") : "") + "</p>";
    if (page === "fish") return html + fishHtml;
    if (page === "ente") return html + (IM.Enten ? IM.Enten.html() : "");
    html += '<div class="fs-grid">';
    if (page === "br")
      C.Brainrots.List.forEach(function (b) {
        var v = d.B[b.Id] || 0;
        var r = F.rarityDef(b.Rarity);
        html += card("br:" + b.Id, v, b.Name, { pic: IM.UI.bild("br:" + b.Id, v ? b.Icon : "❔"), text: "+" + Math.round(b.Income * 100) + " % am Arbeitsplatz" }, r.Color, r.Name, dots(v));
      });
    else if (page === "pet")
      C.Pets.List.forEach(function (p) {
        var r = PR[p.Rarity];
        html += card("pet:" + p.Id, d.P[p.Id], p.Name, { pic: IM.UI.bild("pet:" + p.Id, d.P[p.Id] ? p.Icon : "❔"), text: eggOf(p.Id) }, r.Color, r.Name);
      });
    else
      HUMAN.forEach(function (r) {
        var v = d.M[r.Id] || 0;
        html += card("mgr:" + r.Id, v, r.Name, { pic: IM.UI.bild("mg:" + r.Id, "👔"), text: bits(v) + " von " + MUTS.length + " Farben" }, r.Color, "Manager", dots(v));
      });
    return html + "</div>";
  };
  K.seen = function () {
    fresh = {};
  };
  K.init = function () {
    var U = IM.UI;
    U.ACTIONS.bkPage = function (p) {
      fresh = {};
      page = p;
      U.refreshPanel(true);
    };
    U.ACTIONS.bkGet = function (key) {
      var g = K.claim(key);
      if (!g) return;
      U.toast("📖 Sammelbuch: " + g, "gold");
      U.confetti(90);
      if (IM.Audio) IM.Audio.sfx("fanfare", 0.7);
      U.refreshPanel(true);
    };
  };
  K.admin = function (what) {
    var d = data();
    var full = (1 << MUTS.length) - 1;
    if (what === "voll") {
      C.Brainrots.List.forEach(function (b) {
        d.B[b.Id] = full;
      });
      HUMAN.forEach(function (r) {
        d.M[r.Id] = full;
      });
      C.Pets.List.forEach(function (p) {
        d.P[p.Id] = 1;
      });
    } else E.data().Book = K.clean({ On: 1 });
    total = -1;
    waiting = [];
    G.save();
  };
})(typeof window !== "undefined" ? window : globalThis);
