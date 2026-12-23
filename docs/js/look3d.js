/*
  look3d.js - Kleiderschrank: so sieht die eigene Figur aus
  =========================================================
  Das Aussehen ist ein kurzer Code (ein Zeichen je Auswahl, "-" = wie vom Namen
  vorgegeben). Er steht in den Extras im Spielstand und geht an andere Spieler,
  darum sehen alle dieselbe Figur - auch in Kämpfen und Filmen.
  Besondere Stücke kosten Kristallsplitter (💠) oder hängen an einem Ziel.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var doc = root.document;
  var Lk = {};
  IM.Look = Lk;

  // ------------------------------------------------------------------
  // Listen (nur hinten anfügen: die Stelle ist der Code)
  // ------------------------------------------------------------------
  function reb(n) { return function () { return (G.data.Rebirths || 0) >= n; }; }
  function wins(n) { return function () { return (G.data.Counters && G.data.Counters.Duel) >= n; }; }
  function pass(n) { return function () { return IM.Extra.data().PassGot >= n; }; }
  function stat(k, n) { return function () { return IM.Extra.data().S[k] >= n; }; }
  var HATS = [
    { Id: "none", Name: "Ohne" },
    { Id: "cap", Name: "Kappe", tint: 1 },
    { Id: "beanie", Name: "Wollmütze", tint: 1 },
    { Id: "helmet", Name: "Minenhelm", tint: 1 },
    { Id: "party", Name: "Partyhut", Cost: 8 },
    { Id: "cowboy", Name: "Cowboyhut", Cost: 10 },
    { Id: "cat", Name: "Katzenohren", Cost: 15, tint: 1 },
    { Id: "prop", Name: "Propellerkappe", Cost: 20 },
    { Id: "chef", Name: "Kochmütze", Cost: 20 },
    { Id: "phones", Name: "Kopfhörer", Need: "Hole 10 Sterne auf der Tanzfläche", has: stat("party", 10), tint: 1 },
    { Id: "tophat", Name: "Zylinder", Cost: 30, tint: 1 },
    { Id: "frog", Name: "Froschkapuze", Cost: 35, tint: 1 },
    { Id: "viking", Name: "Wikingerhelm", Need: "Gewinne 15 Kämpfe", has: wins(15) },
    { Id: "wizard", Name: "Zauberhut", Need: "Minenpass Stufe 15", has: pass(15), tint: 1 },
    { Id: "halo", Name: "Heiligenschein", Cost: 60 },
    { Id: "crown", Name: "Goldkrone", Need: "Mache 5 Neustarts", has: reb(5) },
    { Id: "ice", Name: "Kristallkrone", Cost: 120 },
    { Id: "dino", Name: "Dino-Kapuze", Cost: 90, tint: 1 },
    { Id: "santa", Name: "Weihnachtsmütze", Need: "Fang 3 Geschenke (🎄 im Winter)", has: stat("gift", 3), tint: 1 },
  ];
  var BACKS = [
    { Id: "none", Name: "Nichts" },
    { Id: "cape", Name: "Umhang", Cost: 10, tint: 1 },
    { Id: "pack", Name: "Rucksack", Cost: 15 },
    { Id: "jet", Name: "Düsenrucksack", Cost: 45 },
    { Id: "bat", Name: "Fledermaus", Need: "Fange 25 Nachtgeister", has: stat("ghost", 25) },
    { Id: "angel", Name: "Engelsflügel", Cost: 80 },
    { Id: "ice", Name: "Kristallflügel", Cost: 150 },
  ];
  var FITS = [
    { Id: "hoodie", Name: "Hoodie" },
    { Id: "tee", Name: "T-Shirt" },
    { Id: "overalls", Name: "Latzhose" },
    { Id: "vest", Name: "Warnweste", Cost: 6 },
    { Id: "suit", Name: "Anzug", Cost: 18 },
    { Id: "royal", Name: "Königsrobe", Cost: 70 },
  ];
  var GLASS = [
    { Id: "none", Name: "Ohne" },
    { Id: "round", Name: "Runde Brille" },
    { Id: "sun", Name: "Sonnenbrille", Cost: 6 },
    { Id: "star", Name: "Sternbrille", Cost: 12 },
    { Id: "heart", Name: "Herzbrille", Cost: 12 },
    { Id: "mono", Name: "Monokel", Cost: 15 },
  ];
  function free(list) {
    return list.map(function (x) { return { Id: x[0], Name: x[1] }; });
  }
  var HAIR = free([["short", "Kurz"], ["spiky", "Stachelig"], ["curly", "Locken"], ["mohawk", "Irokese"], ["bob", "Bob"], ["ponytail", "Zopf"], ["bun", "Dutt"], ["long", "Lang"], ["bald", "Glatze"]]);
  var EYE = free([["round", "Normal"], ["big", "Groß"], ["happy", "Lachend"], ["cool", "Lässig"], ["wink", "Zwinkern"], ["star", "Sterne"]]);
  var MOUTH = free([["smile", "Lächeln"], ["grin", "Grinsen"], ["open", "Offen"], ["smirk", "Frech"]]);
  var BEARD = free([["none", "Ohne"], ["stache", "Schnurrbart"], ["beard", "Vollbart"]]);
  var C_SKIN = [0xffdcb5, 0xf6c99a, 0xe8b07a, 0xc88a5a, 0x9a6038, 0x6a4026];
  var C_HAIR = [0x2b1d14, 0x5a3a20, 0x8b5a2b, 0xdcb36e, 0xb84a26, 0x151515, 0xd8d2c4, 0xff5aa8, 0x3a8aff, 0x3ac86a, 0x9a4af0, 0xffffff];
  var C_EYE = [0x5a3a1e, 0x2f6fd0, 0x3f8f4a, 0x40a0b0, 0x9a4af0, 0xe03a3a];
  var C_WEAR = [0xe83a3a, 0xff7a00, 0xffc21a, 0x8ad83a, 0x2ec27a, 0x2ab8c8, 0x2a8cff, 0x3a4ad8, 0x8a4aff, 0xe84ad0, 0xff8ab8, 0xffffff, 0x9aa4b4, 0x3a3f4c, 0x16161c, 0x8a5a34];

  // Reihenfolge = Stelle im Code
  var SLOTS = [
    { k: "skin", cols: C_SKIN, Name: "Hautfarbe" },
    { k: "hair", list: HAIR, Name: "Frisur" },
    { k: "hairC", cols: C_HAIR, Name: "Haarfarbe" },
    { k: "eye", list: EYE, Name: "Augen" },
    { k: "eyeC", cols: C_EYE, Name: "Augenfarbe" },
    { k: "mouth", list: MOUTH, Name: "Mund" },
    { k: "beard", list: BEARD, Name: "Bart" },
    { k: "glass", list: GLASS, Name: "Brille" },
    { k: "hat", list: HATS, Name: "Hut" },
    { k: "hatC", cols: C_WEAR, Name: "Hutfarbe" },
    { k: "fit", list: FITS, Name: "Kleidung" },
    { k: "topC", cols: C_WEAR, Name: "Oberteil" },
    { k: "legC", cols: C_WEAR, Name: "Hose" },
    { k: "shoeC", cols: C_WEAR, Name: "Schuhe" },
    { k: "back", list: BACKS, Name: "Rücken" },
    { k: "backC", cols: C_WEAR, Name: "Umhangfarbe" },
  ];
  var AT = {};
  SLOTS.forEach(function (s, i) {
    AT[s.k] = i;
  });
  Lk.SLOTS = SLOTS;
  var EMPTY = new Array(SLOTS.length + 1).join("-");
  /** Code prüfen (kommt auch von anderen Spielern) */
  Lk.clean = function (c) {
    if (typeof c !== "string" || !/^[0-9a-z-]{1,40}$/.test(c)) return "";
    var out = "";
    for (var i = 0; i < SLOTS.length; i++) {
      var ch = c.charAt(i) || "-";
      var n = ch === "-" ? -1 : parseInt(ch, 36);
      out += n >= 0 && n < (SLOTS[i].list || SLOTS[i].cols).length ? ch : "-";
    }
    return out === EMPTY ? "" : out;
  };
  /** gehört das Kleidungsstück "hat:frog" zum Spiel? */
  Lk.known = function (key) {
    var p = String(key).split(":");
    var s = SLOTS[AT[p[0]]];
    return !!(s && s.list && s.list.some(function (x) { return x.Id === p[1] && (x.Cost || x.Need); }));
  };
  function data() {
    return G.data ? IM.Extra.data() : null;
  }
  Lk.code = function () {
    var d = data();
    return (d && d.Look) || "";
  };
  function has(slot, it) {
    var d = data();
    if (!it.Cost && !it.Need) return true;
    if (d.Own[slot + ":" + it.Id]) return true;
    return !!(it.has && it.has());
  }
  Lk.owned = function () {
    var n = 0;
    SLOTS.forEach(function (s) {
      if (s.list) s.list.forEach(function (it) {
        if ((it.Cost || it.Need) && has(s.k, it)) n++;
      });
    });
    return n;
  };
  function val(code, k) {
    var ch = code.charAt(AT[k]);
    if (!ch || ch === "-") return null;
    var s = SLOTS[AT[k]];
    var n = parseInt(ch, 36);
    return s.list ? s.list[n].Id : s.cols[n];
  }
  /** Aussehen aus Name + Code */
  Lk.of = function (name, code) {
    var L = IM.Models.lookFor(IM.Models.hash(name || "player"), null, { player: true });
    if (!code) return L;
    var v;
    if ((v = val(code, "skin")) !== null) L.skin = v;
    if ((v = val(code, "hairC")) !== null) {
      L.hair = v;
      L.face.brow = v === 0xffffff || v === 0xd8d2c4 ? 0x9a9488 : v;
      if (L.beard) L.beard = v;
      if (L.face.stache) L.face.stache = v;
    }
    if ((v = val(code, "eye")) !== null) L.face.eye = v;
    if ((v = val(code, "eyeC")) !== null) L.face.eyeColor = v;
    if ((v = val(code, "mouth")) !== null) L.face.mouth = v;
    if ((v = val(code, "beard")) !== null) {
      L.beard = v === "beard" ? L.hair : 0;
      L.face.stache = v === "none" ? 0 : L.hair;
    }
    if ((v = val(code, "glass")) !== null) L.face.glasses = v;
    if ((v = val(code, "hair")) !== null) {
      L.hairStyle = v;
      L.fem = v === "bob" || v === "ponytail" || v === "bun" || v === "long";
    }
    var top = val(code, "topC");
    if (top === null) top = L.shirt;
    var leg = val(code, "legC");
    if (leg !== null) L.pants = leg;
    if ((v = val(code, "shoeC")) !== null) L.shoes = v;
    var fit = val(code, "fit") || L.outfit;
    L.outfit = fit;
    L.shirt = top;
    L.sleeves = "long";
    if (fit === "tee") L.sleeves = "short";
    else if (fit === "vest") {
      L.jacket = top;
      L.shirt = 0x39405a;
      L.sleeves = "short";
    } else if (fit === "suit") {
      L.jacket = top;
      L.shirt = 0xf6f6fa;
      L.tie = top === 0xe83a3a ? 0x16161c : 0xe0263a;
      if (leg === null) L.pants = IM.Models.lerpHex(top, 0x000000, 0.35);
    } else if (fit === "royal") {
      L.jacket = top;
      L.shirt = top;
      L.epaulets = true;
    } else if (fit === "overalls") L.sleeves = "short";
    if ((v = val(code, "hat")) !== null) {
      L.hat = v;
      L.hatColor = v === "frog" ? 0x5ac84a : v === "dino" ? 0x2fa46a : v === "helmet" ? 0xffc21a : v === "tophat" ? 0x1c1c26 : v === "wizard" ? 0x5a3ad8 : v === "cat" ? 0x3a3440 : v === "santa" ? 0xd8202e : v === "crown" ? 0xffd34a : IM.Models.lerpHex(top, 0x000000, 0.2);
    }
    if ((v = val(code, "hatC")) !== null) L.hatColor = v;
    if ((v = val(code, "back")) !== null && v !== "none") {
      L.back = v;
      if (v === "cape") {
        var bc = val(code, "backC");
        L.cape = bc === null ? 0xc81a3a : bc;
      }
    }
    return L;
  };
  function myName() {
    return (G.data && G.data.PlayerName) || "player";
  }
  Lk.mine = function () {
    return Lk.of(myName(), Lk.code());
  };
  Lk.key = function () {
    return myName() + "|" + Lk.code();
  };
  /** Mitspieler nach Namen (Duelle) */
  Lk.byName = function (name) {
    var c = "";
    if (name === myName()) c = Lk.code();
    else if (IM.Net && IM.Net.peers) {
      var L = IM.Net.peers();
      for (var id in L) if (L[id].name === name && L[id].look) c = L[id].look;
    }
    return Lk.of(name, c);
  };

  // ------------------------------------------------------------------
  // Umkleide: kleine Bühne mit Spiegel, Auswahl rechts
  // ------------------------------------------------------------------
  var TABS = [
    ["hat", "🎩", "Hüte", ["hat", "hatC"]],
    ["fit", "👕", "Kleidung", ["fit", "topC", "legC", "shoeC"]],
    ["back", "🪽", "Rücken", ["back", "backC"]],
    ["face", "😎", "Gesicht", ["glass", "eye", "eyeC", "mouth", "beard", "skin"]],
    ["hair", "💇", "Haare", ["hair", "hairC"]],
  ];
  var SY = 620; // Höhe der Bühne (weit über der Welt)
  var X = null;
  var T = null;
  var st = null; // offene Umkleide
  var stage = null;
  var thumbs = {};
  var queue = [];

  function buildStage() {
    var Mdl = IM.Models;
    var g = new T.Group();
    var mg = new Mdl.Merger();
    mg.add("cyl", 0, -0.35, 0, 11, 0.7, 11, 0x6a3a20);
    mg.add("cyl", 0, 0.02, 0, 9.6, 0.12, 9.6, 0xffc83a, 0, 0, 0, "metal");
    mg.add("cyl", 0, 0.06, 0, 9, 0.12, 9, 0x8a4ad8);
    mg.add("cyl", 0, -1.2, 0, 46, 0.9, 46, 0xa8683c);
    for (var i = -8; i <= 8; i++) mg.box(i * 2.6 - 0.05, -0.76, -20, i * 2.6 + 0.05, -0.72, 20, 0x7a4624);
    // Vorhang im Halbkreis
    for (i = 0; i < 46; i++) {
      var a = Math.PI * (0.9 + (i / 45) * 1.2);
      var r = 15 + (i % 2) * 0.7;
      mg.add("cyl", Math.cos(a) * r, 7, Math.sin(a) * r, 1.9, 17, 1.9, i % 2 ? 0xb8204a : 0x9a1840);
    }
    for (i = 0; i < 24; i++) {
      a = Math.PI * (0.9 + (i / 23) * 1.2);
      mg.add("ball", Math.cos(a) * 14, 14.6, Math.sin(a) * 14, 0.7, 0.7, 0.7, i % 2 ? 0xffe9a0 : 0xffc83a, 0, 0, 0, "glow");
      mg.add("box", Math.cos(a) * 14.4, 15.2, Math.sin(a) * 14.4, 2.2, 1.6, 0.8, 0xffc83a, 0, -a + Math.PI / 2, 0, "metal");
    }
    g.add(mg.build(false));
    if (IM.Assets.has("wardrobe")) {
      var w = IM.Play.model("wardrobe");
      w.position.set(-8.6, -0.7, -8);
      w.rotation.y = 0.62;
      g.add(w);
      var c = IM.Play.model("chestGold");
      c.position.set(8.4, -0.7, -7.6);
      c.rotation.y = -0.6;
      c.scale.setScalar(1.4);
      g.add(c);
    }
    // weicher Lichtkegel
    var cone = new T.Mesh(new T.CylinderGeometry(1.6, 5.4, 17, 32, 1, true), new T.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.09, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    cone.position.y = 8.4;
    g.add(cone);
    g.position.y = SY;
    var key = new T.PointLight(0xffe8c8, 0.28, 40, 1.2);
    key.position.set(5, 9, 10);
    g.add(key);
    return g;
  }
  function setModel() {
    var L = Lk.of(myName(), st.code);
    var g = IM.Models.human(L, { hi: true });
    g.position.set(0, SY + 0.12, 0);
    if (st.fig) {
      g.rotation.y = st.fig.rotation.y;
      if (st.fig.userData.blend) g.userData.blend = st.fig.userData.blend;
      X.scene.remove(st.fig);
      X.disposeTree(st.fig);
    }
    st.fig = g;
    X.scene.add(g);
  }
  function put(code, k, n) {
    var c = code || EMPTY;
    return c.substr(0, AT[k]) + (n < 0 ? "-" : n.toString(36)) + c.substr(AT[k] + 1);
  }
  var VIEW = { hat: { y: 5.1, d: 7.4 }, hair: { y: 4.9, d: 6.4 }, glass: { y: 4.75, d: 4.9, s: 0.15 }, eye: { y: 4.75, d: 4.4, s: 0.1 }, mouth: { y: 4.7, d: 4.4, s: 0.1 }, beard: { y: 4.7, d: 4.6, s: 0.2 }, fit: { y: 2.9, d: 9.4 }, back: { y: 3.5, d: 11.5, s: Math.PI + 0.55 } };
  function thumb(k, i) {
    var base = st.code;
    // Vorschau ohne Hut bei Frisuren, sonst sieht man nichts
    if (k === "hair") base = put(base, "hat", 0);
    if (k === "eye") base = put(base, "glass", 0);
    var code = put(base, k, i);
    var key = k + i + "|" + myName() + code;
    if (thumbs[key]) return '<img alt="" src="' + thumbs[key] + '">';
    if (!queue.some(function (q) { return q.key === key; })) queue.push({ key: key, code: code, k: k });
    return '<i data-th="' + key.replace(/"/g, "") + '"></i>';
  }
  function pumpThumbs() {
    var q = queue.shift();
    if (!q) return;
    var url = IM.World.snap(function () {
      return IM.Models.human(Lk.of(myName(), q.code));
    }, VIEW[q.k]);
    if (!url) return;
    var ks = Object.keys(thumbs);
    if (ks.length > 150) delete thumbs[ks[0]];
    thumbs[q.key] = url;
    var L = doc.querySelectorAll("#ward [data-th]");
    for (var i = 0; i < L.length; i++) if (L[i].getAttribute("data-th") === q.key.replace(/"/g, "")) L[i].outerHTML = '<img alt="" src="' + url + '">';
  }
  function hex(n) {
    return "#" + ("000000" + n.toString(16)).slice(-6);
  }
  function current(k) {
    var ch = st.code.charAt(AT[k]);
    return !ch || ch === "-" ? -1 : parseInt(ch, 36);
  }
  function usesColor(k) {
    if (k === "hatC" || k === "backC") {
      var s = SLOTS[AT[k === "hatC" ? "hat" : "back"]];
      var n = current(s.k);
      if (k === "hatC" && n < 0) return Lk.of(myName(), st.code).hat !== "none";
      return n >= 0 && !!s.list[n].tint;
    }
    return true;
  }
  function render() {
    var el = doc.getElementById("ward");
    if (!el || !st) return;
    var tab = TABS.filter(function (t) { return t[0] === st.tab; })[0];
    var old = el.querySelector(".wd-list");
    var top = old && st.lastTab === st.tab ? old.scrollTop : 0;
    st.lastTab = st.tab;
    queue = [];
    var d = data();
    var html = '<div class="wd-head"><b>Kleiderschrank</b><span class="wd-cash">💠 ' + d.Shards + '</span></div><div class="wd-tabs">';
    TABS.forEach(function (t) {
      html += '<button class="' + (t[0] === st.tab ? "on" : "") + '" data-action="wardTab" data-arg="' + t[0] + '"><i>' + t[1] + "</i>" + t[2] + "</button>";
    });
    html += '</div><div class="wd-list">';
    var many = tab[3].length > 2;
    tab[3].forEach(function (k) {
      var s = SLOTS[AT[k]];
      if (s.cols) {
        if (!usesColor(k)) return;
        html += "<h4>" + s.Name + '</h4><div class="wd-cols">';
        s.cols.forEach(function (c, i) {
          html += '<button aria-label="Farbe" class="' + (current(k) === i ? "on" : "") + '" style="background:' + hex(c) + '" data-action="wardPick" data-arg="' + k + ":" + i + '"></button>';
        });
        html += "</div>";
        return;
      }
      if (many) html += "<h4>" + s.Name + "</h4>";
      html += '<div class="wd-grid">';
      var shown = Lk.of(myName(), st.code);
      s.list.forEach(function (it, i) {
        var ok = has(k, it);
        var cur = current(k);
        var on = cur === i || (cur < 0 && ((k === "hat" && shown.hat === it.Id) || (k === "hair" && shown.hairStyle === it.Id) || (k === "fit" && shown.outfit === it.Id) || (k === "back" && it.Id === "none") || (k === "glass" && it.Id === "none") || (k === "eye" && shown.face.eye === it.Id) || (k === "mouth" && shown.face.mouth === it.Id) || (k === "beard" && it.Id === (shown.beard ? "beard" : shown.face.stache ? "stache" : "none"))));
        html += '<button class="wd-it' + (on ? " on" : "") + (ok ? "" : " lock") + '" data-action="wardPick" data-arg="' + k + ":" + i + '">' + thumb(k, i) + "<b>" + it.Name + "</b>" + (ok ? "" : it.Cost ? "<u>💠 " + it.Cost + "</u>" : "<u>🔒</u>") + "</button>";
      });
      html += "</div>";
    });
    html += "</div>";
    // Fußzeile: fertig oder kaufen
    var tr = st.want;
    if (tr) {
      var can = tr.it.Cost && d.Shards >= tr.it.Cost;
      html += '<div class="wd-foot"><span>' + (tr.it.Cost ? "<b>" + tr.it.Name + "</b> für 💠 " + tr.it.Cost + (can ? "" : "<small>Dir fehlen " + (tr.it.Cost - d.Shards) + ". Splitter gibt es auf den Himmelsinseln.</small>") : "🔒 " + tr.it.Need) + "</span>" + (tr.it.Cost ? '<button class="btn btn-green" data-action="wardBuy"' + (can ? "" : " disabled") + ">Kaufen</button>" : "") + '<button class="btn btn-blue" data-action="wardUndo">Zurück</button></div>';
    } else html += '<div class="wd-foot"><button class="btn btn-purple" data-action="wardDice">🎲 Zufall</button><button class="btn btn-green btn-big" data-action="wardClose">✔ Fertig</button></div>';
    el.innerHTML = html;
    el.querySelector(".wd-list").scrollTop = top;
  }
  function sfx(n, v) {
    IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  Lk.open = function (tab) {
    var Pl = IM.Play;
    if (!IM.World.ok || !Pl.ready() || Pl.mode() || Pl.busy() || st) return false;
    X = Pl.X;
    T = X.THREE;
    IM.UI.closePanel();
    if (!stage) stage = buildStage();
    X.scene.add(stage);
    st = { code: Lk.code() || EMPTY, tab: tab || "hat", rot: 0.35, vr: 0, t: 0, pose: null, zoom: 0 };
    setModel();
    var el = doc.createElement("div");
    el.id = "ward";
    doc.getElementById("app").appendChild(el);
    doc.body.classList.add("dressing");
    render();
    Pl.setMode({
      id: "look",
      clean: true,
      abort: function () {
        Lk.close();
      },
      step: step,
      cam: function (camera, dt, setFov, base) {
        var near = st.tab === "hat" || st.tab === "face" || st.tab === "hair" ? 1 : 0;
        st.zoom += (near - st.zoom) * Math.min(1, dt * 6);
        var z = st.zoom;
        var asp = root.innerWidth / Math.max(1, root.innerHeight);
        // Figur in die Mitte der freien linken Hälfte rücken
        var d = 12.6 - z * 3.4;
        var side = Math.tan((38 / 2) * (Math.PI / 180)) * d * asp * 0.44;
        camera.position.set(side, SY + 3.9 + z * 1.2, d);
        camera.lookAt(side, SY + 3.05 + z * 1.95, 0);
        setFov(38);
        void base;
        return true;
      },
    });
    sfx("whoosh", 0.5);
    return true;
  };
  function step(dt) {
    var pl = X.player;
    pl.v.set(0, 0, 0);
    pl.speed = 0;
    if (!st) return;
    st.t += dt;
    if (!st.drag) {
      st.vr *= Math.exp(-dt * 3);
      st.rot += st.vr * dt;
      if (st.turn) {
        // Dreh dich: neues Stück von allen Seiten zeigen
        st.turn = Math.max(0, st.turn - dt);
        st.rot += dt * 9 * Math.min(1, st.turn * 2);
      } else if (st.tab === "back" && Math.abs(st.vr) < 0.2) {
        var goal = Math.PI + 0.5;
        st.rot += Math.atan2(Math.sin(goal - st.rot), Math.cos(goal - st.rot)) * Math.min(1, dt * 3);
      } else if (Math.abs(st.vr) < 0.2 && st.t - (st.dragAt || -9) > 2.5) st.rot += Math.atan2(Math.sin(0.35 - st.rot), Math.cos(0.35 - st.rot)) * Math.min(1, dt * 2.4);
    }
    var f = st.fig;
    f.rotation.y = st.rot;
    f.position.y = SY + 0.12;
    if (st.pose) {
      st.pose.t += dt;
      IM.Models.animHuman(f, st.pose.t, st.pose.m, 1);
      if (st.pose.t > st.pose.d) st.pose = null;
    } else IM.Models.animHuman(f, st.t, "idle", 0);
    IM.Models.blendHuman(f, dt, 12);
    pumpThumbs();
  }
  Lk.close = function () {
    if (!st) return;
    X.scene.remove(st.fig);
    X.disposeTree(st.fig);
    X.scene.remove(stage);
    st = null;
    queue = [];
    var el = doc.getElementById("ward");
    if (el) el.parentNode.removeChild(el);
    doc.body.classList.remove("dressing");
    IM.Play.setMode(null);
    X.player.onGround = true;
    sfx("whoosh", 0.4);
  };
  Lk.isOpen = function () {
    return !!st;
  };
  function save() {
    data().Look = Lk.clean(st.code);
    G.save();
    if (IM.Net && IM.Net.pushState) IM.Net.pushState();
  }
  /** Aufgabe "Zieh dir etwas Neues an" */
  function dressed() {
    IM.Progress.addCounter("Dress");
    IM.Progress.ensureQuests();
  }
  function cheer(big) {
    st.turn = big ? 1.1 : 0;
    st.pose = { m: big ? "gFlex" : "gLook", t: 0, d: big ? 1.7 : 0.9 };
    var V = IM.Vfx;
    if (big && V) {
      V.sparks(0, SY + 3.5, 0, 26, [0xffffff, 0xffe07a, 0x8af0ff], { speed: 9, up: 4, life: 0.7 });
      V.flare(0, SY + 3.4, -1.4, 9, { color: 0xffe9a0, life: 0.5 });
    }
  }
  function action() {
    var A = IM.UI.ACTIONS;
    A.wardOpen = function (t) {
      if (!Lk.open(t || "hat")) IM.UI.toast("Das geht gerade nicht", "info");
    };
    A.wardClose = Lk.close;
    A.wardTab = function (t) {
      if (!st) return;
      if (st.want) A.wardUndo();
      st.tab = t;
      sfx("tick", 0.5);
      render();
    };
    A.wardPick = function (arg) {
      if (!st) return;
      var p = String(arg).split(":");
      var s = SLOTS[AT[p[0]]];
      var i = parseInt(p[1], 10);
      if (!s || !(s.list || s.cols)[i]) return;
      if (st.want) {
        st.code = st.want.back;
        st.want = null;
      }
      var back = st.code;
      st.code = put(st.code, p[0], i);
      if (s.list && !has(p[0], s.list[i])) {
        st.want = { slot: p[0], it: s.list[i], back: back };
        sfx("tick", 0.6);
        cheer(false);
      } else {
        save();
        dressed();
        sfx(s.cols ? "tick" : "whoosh", 0.5);
        if (s.list && i) cheer(s.list[i].Cost || s.list[i].Need);
      }
      setModel();
      render();
    };
    A.wardBuy = function () {
      if (!st || !st.want || !st.want.it.Cost) return;
      var d = data();
      var w = st.want;
      if (d.Shards < w.it.Cost) return;
      d.Shards -= w.it.Cost;
      d.Own[w.slot + ":" + w.it.Id] = 1;
      st.want = null;
      save();
      dressed();
      sfx("coins", 0.8);
      sfx("sparkle", 0.7);
      cheer(true);
      if (IM.UI.confetti) IM.UI.confetti(50);
      render();
    };
    A.wardUndo = function () {
      if (!st || !st.want) return;
      st.code = st.want.back;
      st.want = null;
      setModel();
      render();
    };
    A.wardDice = function () {
      if (!st) return;
      SLOTS.forEach(function (s) {
        var L = s.list || s.cols;
        var pool = [];
        L.forEach(function (it, i) {
          if (!s.list || has(s.k, it)) pool.push(i);
        });
        if (s.k !== "skin") st.code = put(st.code, s.k, pool[Math.floor(Math.random() * pool.length)]);
      });
      save();
      sfx("sparkle", 0.6);
      setModel();
      cheer(true);
      render();
    };
  }
  // in der Umkleide ist immer schönes Licht
  if (IM.Sky) {
    var hold0 = IM.Sky.hold;
    IM.Sky.hold = function () {
      return st ? 0.27 : hold0 ? hold0() : null;
    };
  }
  // Figur mit dem Finger drehen
  function drag(e, down) {
    if (!st) return;
    if (down) {
      if (e.target && e.target.closest && e.target.closest("#ward")) return;
      st.drag = e.pointerId;
      st.dx = e.clientX;
      st.vr = 0;
      st.turn = 0;
    } else if (st.drag === e.pointerId) {
      var dx = e.clientX - st.dx;
      st.dx = e.clientX;
      st.rot += dx * 0.012;
      st.vr = dx * 0.35;
      st.dragAt = st.t;
    }
  }
  root.addEventListener("pointerdown", function (e) { drag(e, true); }, true);
  root.addEventListener("pointermove", function (e) { drag(e, false); }, true);
  ["pointerup", "pointercancel"].forEach(function (n) {
    root.addEventListener(n, function (e) {
      if (st && st.drag === e.pointerId) st.drag = null;
    }, true);
  });
  root.addEventListener("keydown", function (e) {
    if (st && (e.code === "Escape" || e.code === "KeyQ")) Lk.close();
  });
  Lk.admin = function (what, n) {
    var d = data();
    if (what === "shards") {
      IM.Extra.shards(n || 100);
      G.save();
      return [true, "💠 +" + (n || 100) + " Kristallsplitter"];
    }
    if (what === "all") {
      SLOTS.forEach(function (s) {
        if (s.list) s.list.forEach(function (it) {
          if (it.Cost || it.Need) d.Own[s.k + ":" + it.Id] = 1;
        });
      });
      G.save();
      return [true, "👕 Alle Kleidungsstücke gehören dir"];
    }
    if (what === "reset") {
      d.Own = {};
      d.Look = "";
      G.save();
      return [true, "👕 Kleiderschrank geleert"];
    }
    return Lk.open("hat") ? [true, "👕 Kleiderschrank"] : [false, "Gerade nicht möglich"];
  };

  // ---- der Schrank steht am Weg neben dem Startpunkt ----
  var SP = IM.Scenery && IM.Scenery.SPOTS.wardrobe;
  if (IM.Play && SP) {
    action();
    IM.Play.place({
      id: "ward",
      icon: "👕",
      name: "Kleiderschrank",
      text: "Hüte, Flügel, Brillen und Frisuren",
      x: SP[0],
      z: SP[1],
      ly: 10.5,
      tx: -6,
      tz: 0,
      build: function (x) {
        var g = IM.Play.model("wardrobe");
        g.position.set(SP[0], 0, SP[1]);
        g.rotation.y = -Math.PI / 2;
        x.scene.add(g);
        IM.World.addSolid(SP[0] - 1.5, 0, SP[1] - 3.2, SP[0] + 1.5, 9, SP[1] + 3.2, { noRay: true });
      },
      prompt: function (P) {
        var d = Math.hypot(P.x - SP[0] + 2, P.z - SP[1]);
        return d < 6.5 && P.y < 4 ? { id: "ward", action: "Umziehen", object: "👕 Kleiderschrank", hold: 0, x: SP[0] - 1.5, y: 6, z: SP[1], d: d - 1, run: function () { Lk.open("hat"); } } : null;
      },
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
