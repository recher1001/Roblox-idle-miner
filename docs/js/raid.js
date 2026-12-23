/*
  raid.js - Überfälle: Manager stehlen, Schutzschild, Rache, Freunde-Bonus
  =======================================================================
  Rivalen-Minen (Bots) sind immer da. Echte Spieler, die online sind, kann
  man auch überfallen: Der andere darf selbst verteidigen oder seine Wachen
  kämpfen lassen. Ob ein Manager den Besitzer wechselt, entscheidet immer das
  Spiel des Bestohlenen - es prüft Schutz, Zeiten und Regeln selbst.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var RC = C.Raid;
  var F = IM.Formulas;
  var G = IM.Game;
  var P = IM.Progress;
  var Cb = IM.Combat;
  var R = {};
  IM.Raid = R;

  var AREAS = ["Shaft", "Elevator", "Warehouse"];
  function U() {
    return IM.UI;
  }
  function now() {
    return Date.now() / 1000;
  }
  function esc(s) {
    return U().h.esc(String(s));
  }
  function num(v, def, lo, hi) {
    return typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def;
  }
  function toast(t, k) {
    if (IM.UI) IM.UI.toast(t, k || "info");
  }
  function nonce() {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789";
    var o = "";
    for (var i = 0; i < 8; i++) o += a[Math.floor(Math.random() * a.length)];
    return o;
  }

  // ------------------------------------------------------------------
  // Speicherdaten
  // ------------------------------------------------------------------
  function sanitize(raw, d) {
    var r = raw && typeof raw.Raid === "object" && raw.Raid ? raw.Raid : {};
    var t = now();
    var out = {
      Picks: Math.floor(num(r.Picks, RC.MaxPicks, 0, RC.MaxPicks)),
      PickAt: num(r.PickAt, 0, 0, t + RC.PickSeconds),
      Shield: num(r.Shield, 0, 0, t + 24 * 3600),
      Stolen: Math.floor(num(r.Stolen, 0, 0, 1e9)),
      Lost: Math.floor(num(r.Lost, 0, 0, 1e9)),
      Defended: Math.floor(num(r.Defended, 0, 0, 1e9)),
      BossWins: Math.floor(num(r.BossWins, 0, 0, 1e9)),
      BossSlot: num(r.BossSlot, 0, 0, 1e12),
      Win: num(r.Win, 0, 0, 1e12),
      Taken: {},
      Revenge: [],
    };
    if (r.Taken && typeof r.Taken === "object") {
      Object.keys(r.Taken)
        .slice(0, 80)
        .forEach(function (k) {
          if (/^\d{1,2}:\d$/.test(k)) out.Taken[k] = true;
        });
    }
    if (Array.isArray(r.Revenge)) {
      r.Revenge.slice(0, 5).forEach(function (v) {
        if (v && typeof v.Name === "string" && typeof v.Mgr === "string") out.Revenge.push({ Name: P.cleanName(v.Name) || "Spieler", Mgr: v.Mgr.slice(0, 40), Rarity: F.rarityDef(v.Rarity).Id, At: num(v.At, 0, 0, t) });
      });
    }
    d.Raid = out;
  }
  var prev = G.sanitizeExtra;
  G.sanitizeExtra = function (raw, d) {
    if (prev) prev(raw, d);
    sanitize(raw, d);
  };
  R.data = function () {
    if (!G.data) return null;
    if (!G.data.Raid) sanitize({}, G.data);
    return G.data.Raid;
  };

  // ------------------------------------------------------------------
  // Dietriche (Energie) und Schutzschild
  // ------------------------------------------------------------------
  R.picks = function () {
    var r = R.data();
    var t = now();
    if (r.Picks >= RC.MaxPicks) r.PickAt = 0;
    else {
      if (!r.PickAt) r.PickAt = t + RC.PickSeconds;
      while (r.Picks < RC.MaxPicks && r.PickAt && t >= r.PickAt) {
        r.Picks++;
        r.PickAt = r.Picks < RC.MaxPicks ? r.PickAt + RC.PickSeconds : 0;
      }
    }
    return { n: r.Picks, max: RC.MaxPicks, next: r.PickAt ? Math.max(0, r.PickAt - t) : 0 };
  };
  var fromItem = false; // letzter Dietrich kam aus den Items
  function pickBack() {
    if (fromItem) IM.Items.add("pick", 1);
    else R.data().Picks = Math.min(RC.MaxPicks, R.data().Picks + 1);
  }
  function usePick() {
    var p = R.picks();
    var r = R.data();
    fromItem = false;
    if (p.n <= 0) {
      if (IM.Items.count("pick") <= 0) return false;
      IM.Items.add("pick", -1);
      fromItem = true;
      return true;
    }
    r.Picks--;
    if (!r.PickAt) r.PickAt = now() + RC.PickSeconds;
    return true;
  }
  R.shieldLeft = function () {
    return Math.max(0, R.data().Shield - now());
  };
  function safeWhy() {
    var d = G.data;
    if ((d.PlayerLevel || 1) < RC.SafeLevel || d.Managers.length < RC.SafeManagers) return "new";
    if (R.shieldLeft() > 0) return "shield";
    return "";
  }

  // ------------------------------------------------------------------
  // Freunde-Bonus: mehr Spieler online = mehr Einkommen für alle
  // ------------------------------------------------------------------
  var partyN = 0;
  var partyAt = 0;
  R.partyMult = function () {
    var t = Date.now();
    if (t - partyAt > 1000) {
      partyAt = t;
      partyN = IM.Net && IM.Net.count ? IM.Net.count() : 0;
    }
    return 1 + Math.min(RC.PartyBonusMax, partyN * RC.PartyBonus);
  };

  // ------------------------------------------------------------------
  // Rivalen (Bots)
  // ------------------------------------------------------------------
  R.RIVALS = [
    { Name: "Kuno Kieselstein", Icon: "🪨", Mine: "Kiesgrube", Lv: 1, W: { Common: 60, Rare: 40 } },
    { Name: "Ronja Rostnagel", Icon: "🔩", Mine: "Schrott-Schacht", Lv: 5, W: { Rare: 70, Epic: 30 } },
    { Name: "Käpt'n Kohle", Icon: "🏴‍☠️", Mine: "Piraten-Stollen", Lv: 10, W: { Rare: 30, Epic: 60, Legendary: 10 } },
    { Name: "Gräfin Goldzahn", Icon: "🦷", Mine: "Goldpalast", Lv: 18, W: { Epic: 55, Legendary: 42, Mythic: 3 } },
    { Name: "Doktor Dunkelstein", Icon: "🦹", Mine: "Schattenmine", Lv: 28, W: { Legendary: 78, Mythic: 20, BrainrotGod: 2 } },
  ];
  /** Nachbarn an der Basen-Straße (street.js): je Basis einer, leichter als die Rivalen */
  R.NEIGH = [
    { Name: "Nachbar Norbert", Icon: "🧔", Lv: 1, W: { Common: 80, Rare: 20 } },
    { Name: "Tante Trude", Icon: "👵", Lv: 1, W: { Common: 70, Rare: 30 } },
    { Name: "Bohrer-Bodo", Icon: "🔧", Lv: 3, W: { Common: 45, Rare: 55 } },
    { Name: "Glitzer-Gitta", Icon: "💅", Lv: 4, W: { Common: 35, Rare: 60, Epic: 5 } },
    { Name: "Funken-Fritz", Icon: "🧨", Lv: 6, W: { Rare: 88, Epic: 12 } },
    { Name: "Käthe Kristall", Icon: "🔮", Lv: 8, W: { Rare: 80, Epic: 20 } },
    { Name: "Pickel-Paule", Icon: "⛏️", Lv: 11, W: { Rare: 65, Epic: 35 } },
    { Name: "Baroness Brillant", Icon: "👒", Lv: 14, W: { Rare: 50, Epic: 47, Legendary: 3 } },
  ];
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function winNo() {
    return Math.floor(now() / RC.RefreshSeconds);
  }
  R.refreshLeft = function () {
    return (winNo() + 1) * RC.RefreshSeconds - now();
  };
  var offerCache = null;
  /** Je Rivale 3 Manager; für alle Spieler gleich, alle 20 Minuten neu */
  R.offers = function () {
    var w = winNo() + (R.shift || 0);
    var r = R.data();
    if (r.Win !== w) {
      r.Win = w;
      r.Taken = {};
    }
    if (offerCache && offerCache.w === w) return offerCache.list;
    var list = R.RIVALS.concat(R.NEIGH).map(function (rv, i) {
      var rnd = rng(w * 7919 + i * 104729 + 17);
      var out = [];
      for (var j = 0; j < (i < R.RIVALS.length ? 3 : 4); j++) {
        var tot = 0;
        var k;
        for (k in rv.W) tot += rv.W[k];
        var x = rnd() * tot;
        var rar = "Common";
        for (k in rv.W) {
          rar = k;
          x -= rv.W[k];
          if (x <= 0) break;
        }
        var br = null;
        if (rar === "BrainrotGod") {
          var bl = C.Brainrots.List.filter(function (b) {
            return b.Rarity === rar;
          });
          br = bl[Math.floor(rnd() * bl.length)];
        }
        var mut = null;
        var mr = rnd();
        if (mr < 0.12) {
          var small = C.Mutations.filter(function (m) {
            return m.Mult <= 3;
          });
          if (small.length) mut = small[Math.floor(rnd() * small.length)].Id;
        }
        out.push({
          key: i + ":" + j,
          Name: br ? br.Name : C.Managers.Names[Math.floor(rnd() * C.Managers.Names.length)],
          Area: AREAS[rnd() < 0.7 ? 0 : rnd() < 0.5 ? 1 : 2],
          Rarity: rar,
          Brainrot: br ? br.Id : null,
          Mutation: mut,
          Look: 1 + Math.floor(rnd() * 999999998),
        });
      }
      return out;
    });
    offerCache = { w: w, list: list };
    return list;
  };

  function guardBot(m, hard) {
    var b = Cb.managerBot(m);
    if (IM.Items.take("smoke")) {
      hard = (hard || 1) * 0.7;
      toast("💨 Rauchbombe! Die Wache ist geschwächt.", "success");
    }
    var i = Math.min(8, F.rarityIndex(m.Rarity));
    b.Hp = Math.round(b.Hp * (hard || 1) * (i > 5 ? 1.2 : 1));
    return b;
  }
  function canStart() {
    var W = IM.World;
    if (!W || !W.ok) return "Überfälle gibt es nur in der 3D-Welt.";
    if (IM.Fight.active()) return "Du kämpfst gerade.";
    if ((G.data.PlayerLevel || 1) < RC.MinLevel) return "Überfälle gibt es ab Level " + RC.MinLevel + ".";
    if (G.data.Managers.length >= C.Managers.MaxOwned) return "Du hast keinen Platz für noch einen Manager.";
    return "";
  }

  R.startNpc = function (key) {
    var why = canStart();
    if (why) return [false, why];
    var p = String(key).split(":");
    var rv = R.RIVALS[+p[0]];
    var of = (R.offers()[+p[0]] || [])[+p[1]];
    var r = R.data();
    if (!rv || !of || r.Taken[of.key]) return [false, "Dieser Manager ist nicht mehr da."];
    if ((G.data.PlayerLevel || 1) < rv.Lv) return [false, rv.Name + " schaffst du erst ab Level " + rv.Lv + "."];
    if (!usePick()) return [false, "Kein Dietrich mehr! Der nächste kommt bald – oder gewinne einen im Kampf."];
    G.save();
    var br = F.brainrotDef(of.Brainrot);
    var ok = IM.Fight.start({
      kind: "raid",
      stage: F.rarityIndex(of.Rarity),
      name: of.Name,
      sub: "bewacht: " + rv.Mine,
      rarity: of.Rarity,
      bot: guardBot(of),
      boss: br ? br.Id : null,
      manager: of,
      mutation: of.Mutation,
      onEnd: function (won) {
        if (!won) return '<p class="dr-new">' + rv.Icon + " " + esc(rv.Name) + " lacht dich aus. Versuch es gleich nochmal!</p>";
        R.data().Taken[of.key] = true;
        return gained(of, rv.Name);
      },
    });
    if (!ok) pickBack();
    return ok ? [true, null] : [false, "Der Kampf kann gerade nicht starten."];
  };

  // ------------------------------------------------------------------
  // Beute
  // ------------------------------------------------------------------
  function mgrLine(m) {
    var mut = F.mutationDef(m.Mutation);
    return (mut ? mut.Icon + " " : "") + F.managerIcon(m) + " " + esc(m.Name);
  }
  function lootCard(m, title, sub) {
    var rd = F.rarityDef(m.Rarity);
    var W = IM.World;
    var img = null;
    try {
      img = W && W.ok && W.portrait ? W.portrait(m) : null;
    } catch (e) {
      img = null;
    }
    return (
      '<div class="loot-card" style="--rc:' + rd.Color + '"><span class="loot-face">' + (img ? '<img alt="" src="' + img + '">' : F.managerIcon(m)) + "</span><div><b>" + title + '</b><span class="loot-name">' + mgrLine(m) + '</span><span class="tag" style="--rc:' + rd.Color + '">' + esc(rd.Name) + "</span><span class=\"sub\">" + sub + "</span></div></div>"
    );
  }
  // Kurzer Film "Beute nach Hause", sobald der Kampf und sein Ergebnis zu sind
  var film = null;
  function playFilm() {
    if (!film || now() - film.t < 2) return;
    if (now() - film.t > 90) {
      film = null;
      return;
    }
    if (IM.Fight.active() || !U() || U().popupIsOpen() || U().panel || busy()) return;
    var f = film;
    film = null;
    U().scene("heist", true, [f.m, f.back], null);
  }
  // Auf dem Kletterturm, in der Bahn … stört kein Film
  function busy() {
    return !!(IM.Play && IM.Play.mode && IM.Play.mode()) || !!(IM.Cinema && IM.Cinema.active());
  }
  function gained(of, from) {
    var mine = of.Stolen && of.Stolen === IM.Net.myName();
    var mut = of.Mutation;
    if (!mut && F.mutationDef("Gold") && IM.Items.take("gold")) mut = "Gold";
    var r = G.hire(of.Area, { Rarity: of.Rarity, Brainrot: of.Brainrot, Mutation: mut, Look: of.Look, Name: of.Name, Ability: of.Ability, Free: true, Silent: true, Stolen: mine ? "" : from });
    if (!r[0]) return '<p class="dr-new">' + esc(r[1]) + "</p>";
    G.placeInBase(r[2]);
    var d = R.data();
    d.Stolen++;
    P.addCounter("Raid");
    P.ensureQuests();
    if (IM.Audio && IM.Audio.sfx) IM.Audio.sfx("fanfare", 0.7);
    G.save();
    film = { m: r[2], back: mine, t: now() };
    return lootCard(r[2], mine ? "🎉 Wieder zu Hause!" : "🥷 Gestohlen!", (r[2].AssignedTo ? "arbeitet jetzt in deiner Mine" : "wartet in der Reserve") + (mine ? "" : " · +" + Math.round(RC.LootBonus * 100) + " % Beute-Bonus"));
  }

  // ------------------------------------------------------------------
  // Was andere bei mir sehen und stehlen dürfen
  // ------------------------------------------------------------------
  function power(m) {
    var br = F.brainrotDef(m.Brainrot);
    return F.rarityIndex(m.Rarity) * 1000 + F.mutationMult(m.Mutation) * 10 + (br ? br.Income : 0);
  }
  function sorted() {
    return G.data.Managers.slice().sort(function (a, b) {
      return power(b) - power(a) || (a.Id < b.Id ? -1 : 1);
    });
  }
  R.isProtected = function (m) {
    return sorted().slice(0, RC.Protected).indexOf(m) >= 0;
  };
  /** kurze Liste für die Mitspieler */
  R.publicInfo = function () {
    var d = G.data;
    if (!d || !Cb.data()) return null;
    var why = safeWhy();
    var list = sorted();
    // Mit Schutz sieht man sie nur auf ihren Podesten stehen (s verbietet das Klauen)
    var pick = why ? list.slice(0, 4) : list.slice(RC.Protected, RC.Protected + 4);
    // Beute von anderen dürfen sich die Besitzer immer zurückholen
    list.forEach(function (m) {
      if (m.Stolen && pick.indexOf(m) < 0 && pick.length < 8 && /^[A-Za-z0-9_ÄÖÜäöüß]+$/.test(m.Stolen)) pick.push(m);
    });
    return {
      s: why === "new" ? 2 : why ? 1 : 0,
      b: Cb.data().PvpStreak || 0,
      m: pick.map(function (m) {
        return { i: m.Id, n: m.Name.slice(0, 24), r: m.Rarity, b: m.Brainrot || "", u: m.Mutation || "", a: m.Area, k: m.Look || 0, o: m.Stolen || "" };
      }),
    };
  };
  /** Angaben eines Mitspielers prüfen (kommt aus dem Netz) */
  R.cleanInfo = function (x) {
    if (!x || typeof x !== "object") return null;
    var out = { s: num(x.s, 1, 0, 2) | 0, b: num(x.b, 0, 0, 999) | 0, m: [] };
    if (Array.isArray(x.m)) {
      x.m.slice(0, 8).forEach(function (m) {
        var c = R.cleanMgr(m);
        if (c) out.m.push(c);
      });
    }
    return out;
  };
  R.cleanMgr = function (m) {
    if (!m || typeof m !== "object" || typeof m.i !== "string" || !/^M\d{1,9}$/.test(m.i) || AREAS.indexOf(m.a) < 0) return null;
    var br = typeof m.b === "string" ? F.brainrotDef(m.b) : null;
    var rar = br ? br.Rarity : typeof m.r === "string" ? F.rarityDef(m.r).Id : "Common";
    var name = String(m.n || "")
      .replace(/[^A-Za-z0-9_ÄÖÜäöüß .'-]/g, "")
      .slice(0, 24);
    return { Id: m.i, Name: br ? br.Name : name || "Manager", Rarity: rar, Brainrot: br ? br.Id : null, Mutation: typeof m.u === "string" && F.mutationDef(m.u) ? m.u : null, Area: m.a, Look: num(m.k, 1, 0, 1e9) | 0, Stolen: typeof m.o === "string" ? P.cleanName(m.o) : "" };
  };

  // ------------------------------------------------------------------
  // Überfall auf echte Spieler
  // ------------------------------------------------------------------
  var out = null; // mein laufender Überfall { id, n, name, mgr, t, state }
  var inc = null; // Überfall auf mich { id, n, name, mgr, t, state, pw, hp, rt }
  var lastFrom = {}; // Sperre je Angreifer
  R._st = function () {
    return { out: out, inc: inc };
  };

  function tell(to, msg) {
    if (IM.Net && IM.Net.sendRaid) IM.Net.sendRaid(to, msg);
  }
  function me() {
    var s = Cb.playerStats();
    return { pw: s.power, hp: s.hp, rt: Cb.data().Rating };
  }

  R.startPeer = function (id, mid) {
    var why = canStart();
    if (why) return [false, why];
    var N = IM.Net;
    var p = N.peers()[id];
    if (!p || !p.name || !p.raid) return [false, "Dieser Spieler ist nicht mehr da."];
    var m = null;
    p.raid.m.forEach(function (x) {
      if (x.Id === mid) m = x;
    });
    if (!m) return [false, "Dieser Manager ist nicht mehr da."];
    var back = !!m.Stolen && m.Stolen === N.myName();
    if (p.raid.s && !back) return [false, p.name + " hat gerade einen Schutzschild."];
    if (out && now() - out.t < 25) return [false, "Du wartest schon auf eine Antwort."];
    if (!back && !usePick()) return [false, "Kein Dietrich mehr! Der nächste kommt bald – oder gewinne einen im Kampf."];
    // Wer angreift, verliert den eigenen Schutz
    if (!back) R.data().Shield = 0;
    var i = me();
    out = { id: id, n: nonce(), name: p.name, mgr: m, t: now(), state: "ask", back: back };
    tell(id, { k: "rq", n: out.n, mid: mid, pw: i.pw, hp: i.hp, rt: i.rt });
    toast("🥷 Du schleichst dich in die Mine von " + p.name + " …");
    G.save();
    return [true, null];
  };

  /** Basen-Straße: Manager eines Mitspielers hochgehoben. Rückgabe: Fehlertext oder "" */
  R.grabPeer = function (id, mid) {
    var why = canStart();
    if (why) return why;
    var p = IM.Net.peers()[id];
    if (!p || !p.name || !p.raid) return "Dieser Spieler ist nicht mehr da.";
    var m = p.raid.m.filter(function (x) {
      return x.Id === mid;
    })[0];
    if (!m) return "Dieser Manager ist nicht mehr da.";
    var back = !!m.Stolen && m.Stolen === IM.Net.myName();
    if (p.raid.s && !back) return p.name + " hat gerade einen Schutzschild.";
    if (out && now() - out.t < 25) return "Einen Moment noch …";
    if (!back) R.data().Shield = 0;
    out = { id: id, n: nonce(), name: p.name, mgr: m, t: now(), state: "carry", back: back };
    tell(id, { k: "gb", n: out.n, mid: mid });
    return "";
  };
  R.grabEnd = function (home) {
    if (!out || out.state !== "carry") return;
    tell(out.id, { k: home ? "hm" : "dp", n: out.n });
    if (home) {
      out.state = "won";
      out.t = now();
    } else out = null;
  };
  /** Manager eines Rivalen ist im eigenen Lager angekommen */
  R.bring = function (of, from) {
    var html = gained(of, from);
    U().popup('<div class="popup raid-pop" style="--rc:' + F.rarityDef(of.Rarity).Color + '">' + html + '<div class="btns">' + U().h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>");
  };

  // Angreifer: Kampf gegen die Wache (der andere verteidigt nicht selbst)
  function fightGuard() {
    var o = out;
    var br = F.brainrotDef(o.mgr.Brainrot);
    o.state = "guard";
    o.t = now();
    var ok = IM.Fight.start({
      kind: "raid",
      stage: F.rarityIndex(o.mgr.Rarity),
      name: o.mgr.Name,
      sub: "Wache von " + o.name,
      rarity: o.mgr.Rarity,
      bot: guardBot(o.mgr, 1.15),
      boss: br ? br.Id : null,
      manager: o.mgr,
      mutation: o.mgr.Mutation,
      onEnd: function (won) {
        if (!won) {
          tell(o.id, { k: "lost", n: o.n });
          if (out === o) out = null;
          return '<p class="dr-new">🛡️ Die Wache von ' + esc(o.name) + " war stärker.</p>";
        }
        o.state = "won";
        o.t = now();
        tell(o.id, { k: "win", n: o.n });
        return waitHtml(o);
      },
    });
    if (!ok) {
      tell(o.id, { k: "lost", n: o.n });
      out = null;
    }
  }
  function waitHtml(o) {
    return '<div class="loot-wait" id="lootWait" data-n="' + o.n + '"><p class="dr-new">🥷 ' + mgrLine(o.mgr) + " packt seine Sachen …</p></div>";
  }
  function fillWait(o, html) {
    var el = root.document ? root.document.getElementById("lootWait") : null;
    if (el && el.getAttribute("data-n") === o.n) {
      el.innerHTML = html;
      return true;
    }
    return false;
  }

  // Bestohlener: Manager hergeben (mit Bestätigung, damit er nicht verloren geht)
  function release(v) {
    var m = F.findManager(G.data, v.mid);
    if (!m) {
      tell(v.id, { k: "no", n: v.n });
      if (inc === v) inc = null;
      return null;
    }
    v.state = "release";
    v.tries = 0;
    v.next = 0;
    v.mgrObj = m;
    return m;
  }
  function sendRelease(v) {
    var m = v.mgrObj;
    tell(v.id, { k: "rk", n: v.n, m: { i: m.Id, n: m.Name, r: m.Rarity, b: m.Brainrot || "", u: m.Mutation || "", a: m.Area, k: m.Look || 0, o: m.Stolen || "", ab: m.Ability } });
  }
  function released(v) {
    // Angreifer hat bestätigt: jetzt wirklich abgeben
    var m = v.mgrObj;
    var d = R.data();
    G.fire(m.Id);
    if (G.autoFill) G.autoFill();
    var back = m.Stolen && m.Stolen === v.name;
    if (!back) {
      d.Lost++;
      d.Shield = Math.max(d.Shield, now() + RC.ShieldSeconds);
      d.Revenge.unshift({ Name: v.name, Mgr: m.Name, Rarity: m.Rarity, At: now() });
      d.Revenge = d.Revenge.slice(0, 5);
    }
    if (inc === v) inc = null;
    G.save();
    IM.Net.sendNow && IM.Net.sendNow();
    var card = function () {
      U().popup(
        '<div class="popup raid-pop" style="--rc:var(--red)"><h2>' + (back ? "↩️ Zurückgeholt" : "🚨 Bestohlen!") + "</h2>" + lootCard(m, esc(v.name) + (back ? " hat sich geholt:" : " hat dir geklaut:"), back ? "Er gehörte vorher " + esc(v.name) : "Hol ihn dir zurück!") + (back ? "" : '<p class="note">🛡️ Du hast jetzt ' + Math.round(RC.ShieldSeconds / 60) + " Minuten Schutzschild. Unter <b>⚔️ Kampf → 🥷 Überfall</b> kannst du dich rächen – das kostet keinen Dietrich.</p>") + '<div class="btns">' + U().h.btn("btn-red btn-big", back ? "Okay" : "Na warte!", "popupClose") + "</div></div>",
        { sound: "alarm" }
      );
    };
    if (U() && (back || U().popupIsOpen() || busy() || !U().scene("robbed", true, [v.name, m], card))) card();
  }

  function defendPopup(v) {
    var u = U();
    var pw = Cb.power(v.pw);
    u.popup(
      '<div class="popup raid-pop" style="--rc:var(--red)"><h2>🚨 Überfall!</h2><p><b>' + esc(v.name) + "</b> will dir einen Manager stehlen!</p>" + lootCard(v.mgr, "In Gefahr:", "Angreifer: " + pw.Icon + " " + esc(pw.Name) + " · ❤️ " + v.hp) + '<p class="note">Gewinnst du, bekommst du 🏆 Pokale und einen Schutzschild.</p><div class="btns">' + u.h.btn("btn-green btn-big", "⚔️ Selbst verteidigen", "raidDefend") + u.h.btn("btn-blue btn-big", "💂 Wachen schicken", "raidGuards") + '</div><div class="raid-bar"><i></i></div></div>',
      { front: true, sound: "alarm" }
    );
  }
  function closeDefend() {
    var el = root.document && root.document.getElementById("popupLayer");
    if (U().popupIsOpen() && el && el.querySelector("[data-action=raidDefend]")) U().closePopup();
  }
  function guards() {
    if (!inc || inc.state !== "ask") return;
    inc.state = "guard";
    inc.t = now();
    tell(inc.id, { k: "rg", n: inc.n });
    toast("💂 Deine Wache kämpft gegen " + inc.name + " …");
  }
  R.defend = function () {
    if (!inc || inc.state !== "ask" || IM.Fight.active()) return;
    var v = inc;
    var i = me();
    v.state = "duel";
    v.t = now();
    tell(v.id, { k: "acc", n: v.n, pw: i.pw, hp: i.hp, rt: i.rt });
    U().closePopup();
    var ok = IM.Fight.start({
      kind: "pvp",
      raid: "def",
      name: v.name,
      pvp: { id: v.id, n: v.n, host: false, power: v.pw, hp: v.hp, rating: v.rt, streak: v.streak },
      onEnd: function (won, why) {
        if (won) {
          var d = R.data();
          d.Defended++;
          d.Shield = Math.max(d.Shield, now() + RC.WinShieldSeconds);
          if (inc === v) inc = null;
          void why;
          return '<p class="dr-new big">🛡️ Mine verteidigt! ' + mgrLine(v.mgr) + " bleibt bei dir. " + Math.round(RC.WinShieldSeconds / 60) + " Minuten Schutzschild.</p>";
        }
        release(v);
        return '<p class="dr-new">😱 ' + mgrLine(v.mgr) + " wurde gestohlen!</p>";
      },
    });
    if (!ok) guards();
  };
  R.sendGuards = function () {
    U().closePopup();
    guards();
  };

  // Eingehende Nachrichten (schon grob geprüft in net.js)
  R.onMsg = function (from, m, peer) {
    if (!G.data || !IM.UI) return;
    var name = (peer && peer.name) || "Spieler";
    var t = now();
    if (m.k === "rq" || m.k === "gb") {
      if (inc && inc.id !== from && t - inc.t < 300) return tell(from, { k: "dec", n: m.n, w: 1 });
      if (inc && inc.id === from) {
        // schon einer am Laufen
        if (inc.n === m.n) return;
        if (inc.state !== "ask" && t - inc.t < 60) return tell(from, { k: "dec", n: m.n, w: 1 });
      }
      var mg = F.findManager(G.data, m.mid);
      if (!mg) return tell(from, { k: "dec", n: m.n, w: 2 });
      var back = !!mg.Stolen && mg.Stolen === name;
      if (!back) {
        var why = safeWhy();
        if (why) return tell(from, { k: "dec", n: m.n, w: why === "new" ? 4 : 3 });
        if (R.isProtected(mg)) return tell(from, { k: "dec", n: m.n, w: 2 });
        if (lastFrom[from] && t - lastFrom[from] < 45) return tell(from, { k: "dec", n: m.n, w: 1 });
      }
      lastFrom[from] = t;
      if (m.k === "gb") {
        // jemand trägt gerade einen Manager aus meiner Basis
        inc = { id: from, n: m.n, name: name, mid: mg.Id, mgr: mg, t: t, state: "carry" };
        if (IM.Audio) IM.Audio.sfx("gong", 0.5);
        U().news("🚨 " + name + " trägt " + mg.Name + " weg! Hau zu, dann fällt er runter!", "warn", function () {
          if (IM.Street) IM.Street.home();
        }, true);
        return;
      }
      inc = { id: from, n: m.n, name: name, mid: mg.Id, mgr: mg, t: t, state: "ask", pw: m.pw, hp: m.hp, rt: m.rt, streak: peer && peer.raid ? peer.raid.b : 0 };
      var W = IM.World;
      if (IM.Fight.active() || !W || !W.ok || (root.document && root.document.hidden) || (IM.Cinema && IM.Cinema.active())) return guards();
      defendPopup(inc);
      return;
    }
    // ---- Antworten an mich als Angreifer ----
    if (out && out.id === from && out.n === m.n) {
      if (m.k === "dec") {
        var wasCarry = out.state === "carry";
        if (wasCarry) out.back = true;
        toast(["", "🥷 " + out.name + " ist gerade beschäftigt.", "🥷 Dieser Manager ist nicht mehr zu haben.", "🛡️ " + out.name + " hat einen Schutzschild.", "🌱 " + out.name + " ist noch neu und wird geschützt."][m.w] || "🥷 Das hat nicht geklappt.");
        if (!out.back) pickBack();
        out = null;
        if (wasCarry && IM.Brawl) IM.Brawl.dropCarry("leave");
        return;
      }
      if (m.k === "rg" && out.state === "ask") {
        if (IM.Fight.active()) return;
        fightGuard();
        return;
      }
      if (m.k === "acc" && out.state === "ask") {
        if (IM.Fight.active()) return;
        var o = out;
        o.state = "duel";
        o.t = t;
        if (U().popupIsOpen()) U().closePopup();
        toast("🚨 " + o.name + " verteidigt selbst!", "warn");
        IM.Fight.start({
          kind: "pvp",
          raid: "att",
          name: o.name,
          pvp: { id: from, n: m.n, host: true, power: m.pw, hp: m.hp, rating: m.rt, streak: peer && peer.raid ? peer.raid.b : 0 },
          onEnd: function (won, why) {
            if (!won) {
              if (out === o) out = null;
              return '<p class="dr-new">🛡️ ' + esc(o.name) + " hat die Mine verteidigt.</p>";
            }
            if (why === "left") {
              if (out === o) out = null;
              return '<p class="dr-new">' + esc(o.name) + " ist weg – und der Manager leider auch.</p>";
            }
            o.state = "won";
            o.t = now();
            return waitHtml(o);
          },
        });
        return;
      }
      if (m.k === "rk" && (out.state === "won" || out.state === "duel" || out.state === "guard")) {
        tell(from, { k: "ra", n: m.n });
        out.state = "won";
        out.loot = m.m;
        return;
      }
      if (m.k === "no") {
        fillWait(out, '<p class="dr-new">Der Manager ist nicht mehr da.</p>');
        out = null;
        return;
      }
    }
    if (m.k === "rk") {
      // Bestätigung noch einmal schicken, falls sie verloren ging
      if (R.lastLoot === m.n) tell(from, { k: "ra", n: m.n });
      return;
    }
    // ---- Nachrichten an mich als Verteidiger ----
    if (inc && inc.id === from && inc.n === m.n) {
      if (m.k === "hm" && inc.state === "carry" && t - inc.t > 4) {
        release(inc);
      } else if (m.k === "dp" && inc.state === "carry") {
        R.data().Defended++;
        toast("🎉 " + inc.name + " hat " + inc.mgr.Name + " fallen gelassen. Er bleibt bei dir!", "success");
        inc = null;
      } else if (m.k === "win" && inc.state === "guard" && t - inc.t > 6 && t - inc.t < 420) {
        release(inc);
      } else if (m.k === "lost" && inc.state === "guard") {
        R.data().Defended++;
        toast("💂 Deine Wache hat " + inc.name + " verjagt!", "success");
        inc = null;
        G.save();
      } else if (m.k === "ra" && inc.state === "release") {
        released(inc);
      }
    }
  };

  // jede halbe Sekunde
  R.tick = function () {
    if (!G.data) return;
    var t = now();
    R.picks();
    playFilm();
    if (inc) {
      if (inc.state === "ask" && t - inc.t > 14) {
        closeDefend();
        guards();
      } else if (inc.state === "guard" && t - inc.t > 430) inc = null;
      else if (inc.state === "carry" && t - inc.t > 240) inc = null;
      else if (inc.state === "duel" && !IM.Fight.active() && t - inc.t > 400) inc = null;
      else if (inc.state === "release" && t >= inc.next) {
        if (inc.tries >= 12) {
          // keine Bestätigung: der Manager bleibt hier
          toast("😮‍💨 Glück gehabt: " + inc.mgr.Name + " ist dir geblieben.");
          inc = null;
        } else {
          inc.tries++;
          inc.next = t + 0.9;
          sendRelease(inc);
        }
      }
    }
    if (out) {
      if (out.state === "ask" && t - out.t > 24) {
        toast("⌛ " + out.name + " antwortet nicht.");
        if (!out.back) pickBack();
        out = null;
      } else if (out.state === "won" && out.loot && !IM.Fight.active()) {
        var o = out;
        out = null;
        R.lastLoot = o.n;
        var html = gained(o.loot, o.name);
        if (o.back) {
          var d = R.data();
          for (var i = 0; i < d.Revenge.length; i++) {
            if (d.Revenge[i].Name === o.name && d.Revenge[i].Mgr === o.loot.Name) {
              d.Revenge.splice(i, 1);
              break;
            }
          }
        }
        if (!fillWait(o, html)) toast("🥷 " + o.loot.Name + " gehört jetzt dir!", "success");
      } else if (out.state === "won" && t - out.t > 25) {
        fillWait(out, '<p class="dr-new">📡 Die Verbindung ist abgerissen – der Manager ist entwischt.</p>');
        out = null;
      }
    }
  };

  // ------------------------------------------------------------------
  // Menü
  // ------------------------------------------------------------------
  function hue(m) {
    return F.rarityDef(m.Rarity).Color;
  }
  function targetBtn(m, action, a, b, label, dis) {
    var rd = F.rarityDef(m.Rarity);
    var mut = F.mutationDef(m.Mutation);
    return (
      '<div class="tgt" style="--rc:' + hue(m) + '"><span class="tgt-ic">' + F.managerIcon(m) + '</span><div class="tgt-tx"><b>' + esc(m.Name) + '</b><span style="color:' + rd.Color + '">' + esc(rd.Name) + (mut ? " · " + mut.Icon + " x" + mut.Mult : "") + "</span></div>" + U().h.btn("btn-small " + (dis ? "btn-blue" : "btn-red"), label, action, a, b, null, dis) + "</div>"
    );
  }
  R.panelHtml = function () {
    var h = U().h;
    var d = G.data;
    var r = R.data();
    var lv = d.PlayerLevel || 1;
    var pk = R.picks();
    var html = "";
    var picks = "";
    for (var i = 0; i < pk.max; i++) picks += '<i class="' + (i < pk.n ? "on" : "") + '">🗝️</i>';
    var sh = R.shieldLeft();
    var worn = d.Managers.filter(function (m) {
      return m.Stolen && m.AssignedTo;
    }).length;
    html += '<div class="raid-top"><div class="rt-box"><span class="rt-k">Dietriche</span><span class="rt-picks">' + picks + "</span><span class=\"rt-s\">" + (pk.next ? "nächster in " + F.formatDuration(Math.ceil(pk.next)) : "alle bereit") + "</span></div>";
    html += '<div class="rt-box"><span class="rt-k">Beute-Bonus</span><span class="rt-v">+' + Math.round((F.lootBonus(d) - 1) * 100) + ' %</span><span class="rt-s">' + worn + " gestohlene arbeiten</span></div>";
    html += '<div class="rt-box"><span class="rt-k">Schutzschild</span><span class="rt-v">' + (sh > 0 ? "🛡️ " + F.formatDuration(Math.ceil(sh)) : "aus") + '</span><span class="rt-s">' + r.Stolen + " gestohlen · " + r.Lost + " verloren</span></div></div>";
    if (lv < RC.MinLevel) return html + '<p class="note">🔒 Überfälle gibt es ab <b>Level ' + RC.MinLevel + "</b>. Mach weiter so!</p>";
    html += '<p class="note">Besiege die Wache und der Manager gehört <b>dir</b>! Gestohlene Manager bringen +' + Math.round(RC.LootBonus * 100) + " % Einkommen extra. Deine besten " + RC.Protected + " Manager kann niemand stehlen.</p>";
    if (IM.Street && IM.World && IM.World.ok) html += '<div class="mine-card"><div class="mc-head"><span class="mc-ic">🏘️</span><div><h3>Basen-Straße</h3><span class="sub">Lauf in die Basen am Laufband und trag Manager einfach weg!</span></div>' + h.btn("btn-green btn-small", "🏠 Hin", "streetHome") + "</div></div>";
    var N = IM.Net;
    var peers = N && N.peers ? N.peers() : {};
    var ids = Object.keys(peers).filter(function (id) {
      return peers[id].name && peers[id].raid;
    });
    var myName = N && N.myName ? N.myName() : "";
    html += IM.Items.barHtml();
    var noPick = pk.n <= 0 && IM.Items.count("pick") <= 0;
    var ph = "";
    ids.forEach(function (id) {
      var p = peers[id];
      var back = p.raid.m.filter(function (m) {
        return m.Stolen && m.Stolen === myName;
      });
      var norm = p.raid.s
        ? []
        : p.raid.m.filter(function (m) {
            return back.indexOf(m) < 0;
          }).slice(0, 4);
      ph += '<div class="mine-card pl"><div class="mc-head"><span class="mc-ic">⛏️</span><div><h3>' + esc(p.name) + '</h3><span class="sub">Level ' + p.level + (Cb.bounty(p.raid.b) ? " · 🎯 Kopfgeld " + Cb.bounty(p.raid.b) + " 🏆" : "") + "</span></div>" + (p.raid.s ? '<span class="mc-tag">' + (p.raid.s === 2 ? "🌱 neu" : "🛡️ geschützt") + "</span>" : "") + "</div>";
      back.forEach(function (m) {
        ph += targetBtn(m, "raidPeer", id, m.Id, "↩️ Rache!", false);
      });
      norm.forEach(function (m) {
        ph += targetBtn(m, "raidPeer", id, m.Id, "🥷 Stehlen", noPick);
      });
      if (!back.length && !norm.length) ph += '<p class="sub">Hier gibt es gerade nichts zu holen.</p>';
      ph += "</div>";
    });
    if (ph) html += '<h3 class="raid-h">🌍 Spieler online</h3><div class="mines">' + ph + "</div>";
    if (r.Revenge.length) {
      html += '<p class="note">😤 Offene Rache: ' + r.Revenge.map(function (v) {
        return "<b>" + esc(v.Mgr) + "</b> bei " + esc(v.Name);
      }).join(", ") + " – sobald der Dieb online ist, kannst du ihn zurückholen.</p>";
    }
    html += '<h3 class="raid-h">🏚️ Rivalen-Minen <span class="sub">neue Manager in ' + F.formatDuration(Math.ceil(R.refreshLeft())) + '</span></h3><div class="mines">';
    var off = R.offers();
    R.RIVALS.forEach(function (rv, i2) {
      var lock = lv < rv.Lv;
      html += '<div class="mine-card' + (lock ? " locked" : "") + '"><div class="mc-head"><span class="mc-ic mc-pic">' + IM.UI.bild("rival:" + i2, rv.Icon) + "</span><div><h3>" + esc(rv.Name) + '</h3><span class="sub">' + esc(rv.Mine) + "</span></div>" + (lock ? '<span class="mc-tag">🔒 ab Level ' + rv.Lv + "</span>" : "") + "</div>";
      if (!lock)
        off[i2].forEach(function (m) {
          var gone = !!r.Taken[m.key];
          html += targetBtn(m, "raidNpc", m.key, null, gone ? "✅ gestohlen" : "🥷 Stehlen", gone || noPick);
        });
      html += "</div>";
    });
    html += "</div>";
    if (!ids.length) html += '<p class="note">👥 Schick deinen Freunden den Link: Dann könnt ihr euch gegenseitig Manager stehlen – und jeder Mitspieler bringt allen <b>+' + Math.round(RC.PartyBonus * 100) + " % Einkommen</b>.</p>";
    return html;
  };

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------
  R.admin = {
    picks: function () {
      R.data().Picks = RC.MaxPicks;
      R.data().PickAt = 0;
      return [true, "🗝️ Dietriche voll"];
    },
    refresh: function () {
      R.shift = (R.shift || 0) + 1000 + Math.floor(Math.random() * 1e5);
      R.data().Taken = {};
      return [true, "🏚️ Neue Manager bei allen Rivalen"];
    },
    shield: function (sec) {
      R.data().Shield = sec > 0 ? now() + sec : 0;
      return [true, sec > 0 ? "🛡️ Schutzschild an" : "Schutzschild aus"];
    },
    test: function () {
      // so sieht ein Überfall auf dich aus (es geht nichts verloren)
      var list = sorted();
      var m = list[list.length - 1];
      if (!m) return [false, "Du hast keinen Manager"];
      defendPopup({ name: "Test-Dieb", pw: "shadow", hp: 140, mgr: m });
      return [true, null];
    },
  };

  R.init = function () {
    var u = IM.UI;
    if (IM.Net) IM.Net.onRaid = R.onMsg;
    root.setInterval(function () {
      try {
        R.tick();
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    }, 500);
    function run(r) {
      if (!r[0]) u.toast(r[1], "warn");
      else if (r[1]) u.toast(r[1], "success");
    }
    u.ACTIONS.raidNpc = function (k) {
      run(R.startNpc(k));
    };
    u.ACTIONS.raidPeer = function (id, mid) {
      run(R.startPeer(id, mid));
    };
    u.ACTIONS.raidDefend = function () {
      if (!inc) return u.closePopup();
      R.defend();
    };
    u.ACTIONS.raidGuards = R.sendGuards;
    u.ACTIONS.streetHome = function () {
      if (IM.Fight.active() || !IM.Street) return;
      u.closePanel();
      var r = IM.Street.home();
      if (!r[0]) u.toast(r[1], "warn");
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
