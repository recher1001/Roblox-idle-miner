/*
  enten.js - 40 versteckte Goldenten
  ==================================
  In jeder Welt sind acht Goldenten versteckt. In der Nähe hört man sie quaken,
  zu jeder gibt es im Sammelbuch ein kleines Rätsel (oder für Splitter einen
  Pfeil). Gefundene Enten schwimmen im Brunnen am Marktplatz. Wer alle hat,
  darf auf der Riesen-Goldente reiten.
  Gespeichert in G.data.Extra.Enten = { F: { w3: 1 }, T: "w3" }
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Extra) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var G = IM.Game;
  var En = {};
  IM.Enten = En;
  var PACK = "assets_haus";
  var POND = [0, 3.18, 128]; // Brunnen am Marktplatz
  var TIP = 5; // Splitter für einen Pfeil
  // x, z im Gebiet, Höhe (null = Boden), Rätsel. Reihenfolge nie ändern, nur anhängen!
  var WELTEN = [
    { id: "", k: "m", n: "Minen-Welt", i: "⛏️", L: [
      [37, 39, null, "Ich probiere gerade Hüte an. Schau mal hinter den Kleiderschrank!"],
      [15, 253, null, "Bumm! Hinter der Kanone ist es ganz schön laut."],
      [118, -128, null, "Über mir rattert die Achterbahn."],
      [196, 236, null, "Am anderen Ufer vom Angelsee beißt keiner – da ist es schön ruhig."],
      [-170, -92, null, "Alle klettern hoch auf den Turm. Ich warte unten dahinter."],
      [118, -40, 105.02, "Ich wohne über den Wolken, auf der Insel im Westen."],
      [-150, 22, null, "Hinter den Basen, da wo niemand hinschaut."],
      [80, 128, null, "Ich höre Musik! Ich tanze hinter der Tanzfläche."],
    ] },
    { id: "wald", k: "w", n: "Flüsterwald", i: "🌲", L: [
      [20, 178, null, "Im Waldlager riecht es nach Würstchen. Ich sitze hinterm Zelt."],
      [15, 67, null, "Tripp, trapp über mir! Ich sitze unten bei der alten Holzbrücke."],
      [-132, 106, null, "Hinter der Kräuterhütte wächst mein Lieblingstee."],
      [138, -14, null, "Alte Steine, viel Moos und mittendrin: ich!"],
      [6, -186, null, "Der Riesenbaum ist mein Sonnenschirm. Geh einmal ganz herum."],
      [112, -116, null, "Zwischen den leuchtenden Pilzen falle ich gar nicht auf."],
      [-120, -82, null, "Ganz allein im tiefen Wald im Westen. Hört mich jemand?"],
      [96, 130, null, "Vom Lager immer Richtung Sonnenaufgang, da stehe ich zwischen den Bäumen."],
    ] },
    { id: "kueste", k: "k", n: "Nebelküste", i: "🏖️", L: [
      [-86, 14, null, "Am Hafen verstecke ich mich hinter den Kisten."],
      [59, 59, null, "Hinter dem Schiffswrack suche ich nach dem Schatz. Pssst!"],
      [152, 90, null, "Der Leuchtturm dreht sein Licht. Mich trifft es nie."],
      [-186, -66, null, "Die Krabben zwicken! Ich sitze ganz hinten in der Bucht."],
      [40, 162, null, "Auf der Schatzinsel sucht jeder die Truhe. Und keiner mich."],
      [91, -89, null, "Hoch über dem Strand habe ich die beste Aussicht."],
      [-100, -84, null, "Weit weg vom Wasser. Komisch für eine Ente, oder?"],
      [8, -88, null, "Hinter den Palmen, wo die Berge anfangen."],
    ] },
    { id: "frost", k: "f", n: "Frostgipfel", i: "❄️", L: [
      [-16, 126, null, "Brrr! Hinter den Zelten der Bergsteiger ist es windstill."],
      [96, 52, null, "Kling, klang! In der Schmiede wird mir warm."],
      [-138, -44, null, "Drinnen glitzert alles blau. Ich glitzere gelb."],
      [10, -62, null, "Höher geht es nicht. Ich habe eine Fahne neben mir."],
      [-150, 112, null, "Die Pinguine laufen Schlittschuh, ich schaue vom Ufer zu."],
      [-164, -160, null, "Hinter dem Eisriesen. Bitte leise, er schläft."],
      [204, 34, null, "Badewanne! In der heißen Quelle ist es am schönsten."],
      [120, -120, null, "Einsam im Schnee, weit weg von allen Wegen."],
    ] },
    { id: "vulkan", k: "v", n: "Dino-Vulkan", i: "🌋", L: [
      [-54, 114, null, "Die Forscher suchen Dinos. Mich haben sie übersehen."],
      [126, 44, null, "Die Langhälse fressen Blätter, ich sitze im Gras daneben."],
      [140, 98, null, "Ein Ei neben den Dino-Eiern bin ich nicht. Aber fast!"],
      [-78, 20, null, "Am Lavasee ist es heiß. Meine Füße qualmen schon!"],
      [114, -26, null, "Pfffft! Die Geysire kitzeln mich am Bauch."],
      [152, -68, null, "Oben bei den Flugsauriern. Ich kann auch fliegen, ein bisschen."],
      [-12, 60, null, "In den alten Knochen klappert es. Das bin ich."],
      [-120, -80, null, "Hinter dem Vulkan, wo sonst nur Asche liegt."],
    ] },
  ];
  var ALL = [];
  WELTEN.forEach(function (w, wi) {
    w.L.forEach(function (q, i) {
      ALL.push({ id: w.k + i, w: w, wi: wi, x: q[0], z: q[1], y: q[2], t: q[3] });
    });
  });
  En.ALL = ALL;
  En.WELTEN = WELTEN;
  En.N = ALL.length;
  function byId(id) {
    return ALL.filter(function (e) {
      return e.id === id;
    })[0] || null;
  }

  En.clean = function (r) {
    var d = { F: {}, T: "" };
    if (!r || typeof r !== "object") return d;
    ALL.forEach(function (e) {
      if (r.F && typeof r.F === "object" && r.F[e.id]) d.F[e.id] = 1;
    });
    if (byId(r.T) && !d.F[r.T]) d.T = r.T;
    return d;
  };
  function data() {
    var d = E.data();
    if (!d.Enten || !d.Enten.F) d.Enten = En.clean(d.Enten);
    return d.Enten;
  }
  En.data = data;
  En.count = function () {
    return Object.keys(data().F).length;
  };
  En.all = function () {
    return !!G.data && En.count() >= En.N;
  };
  function inWorld(w) {
    var F = data().F;
    return w.L.filter(function (q, i) {
      return F[w.k + i];
    }).length;
  }

  // ------------------------------------------------------------------
  // Figuren
  // ------------------------------------------------------------------
  var X = null;
  var here = null; // Kennung der Welt, deren Enten gerade stehen
  var ducks = [];
  var pond = [];
  var fly = []; // gerade gefundene Enten
  var asked = false;
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v);
  }
  function ready() {
    if (IM.Assets.has("hsGoldente")) return true;
    if (!asked) {
      asked = true;
      IM.World.late(PACK, function () {});
    }
    return false;
  }
  function zone() {
    return IM.Zones && IM.Zones.cur ? IM.Zones.cur : null;
  }
  /** Platz in der Welt; Höhe einmal ausrechnen (Boden, Steg, Fels) */
  En.pos = function (e) {
    var Z = zone();
    var ox = Z ? Z.ox : 0;
    var oz = Z ? Z.oz : 0;
    var x = e.x + ox;
    var z = e.z + oz;
    var y = e.y === null ? IM.World.groundAt(x, (Z ? Z.floor(x, z) : 0) + 0.5, z) : e.y;
    return [x, y, z];
  };
  function clear() {
    ducks.forEach(function (d) {
      X.scene.remove(d.g);
    });
    ducks = [];
  }
  function build(id) {
    clear();
    here = id;
    var F = data().F;
    ALL.forEach(function (e, i) {
      if (e.w.id !== id || F[e.id]) return;
      var p = En.pos(e);
      var g = Pl.model("hsGoldente");
      g.position.set(p[0], p[1], p[2]);
      g.rotation.y = i * 2.4;
      g.scale.setScalar(0.72);
      g.visible = false;
      X.scene.add(g);
      ducks.push({ e: e, g: g, p: p, q: 1, n: 0, hop: 0, ph: i, r: i * 2.4 });
    });
  }
  function fillPond() {
    pond.forEach(function (o) {
      X.scene.remove(o.g);
    });
    pond = [];
    var F = data().F;
    ALL.forEach(function (e, i) {
      if (F[e.id]) addPond(i);
    });
  }
  function addPond(i) {
    var g = Pl.model("hsGoldente");
    g.scale.setScalar(0.5);
    X.scene.add(g);
    // vier Bahnen, damit keine Ente durch die andere schwimmt
    pond.push({ g: g, r: [4.1, 6.1, 8.1, 10.1][i % 4], a: i * 2.39996, s: [0.2, -0.16, 0.13, -0.1][i % 4], ph: i * 1.7 });
    // gleichmäßig auf die Bahn verteilen
    [0, 1, 2, 3].forEach(function (b) {
      var L = pond.filter(function (o) {
        return o.r === [4.1, 6.1, 8.1, 10.1][b];
      });
      L.forEach(function (o, k) {
        o.a = L[0].a + (k / L.length) * Math.PI * 2;
      });
    });
  }

  // ------------------------------------------------------------------
  // Finden
  // ------------------------------------------------------------------
  function found(d) {
    var e = d.e;
    var D = data();
    if (D.F[e.id]) return;
    D.F[e.id] = 1;
    if (D.T === e.id) D.T = "";
    IM.Progress.addCounter("Ente");
    var n = En.count();
    var nw = inWorld(e.w);
    sfx("quak", 0.9);
    sfx("coins", 0.6);
    Pl.sparkle(26, d.p[0], d.p[1] + 1.6, d.p[2], [1, 0.82, 0.25], 12, 1.2);
    fly.push({ g: d.g, p: d.p, t: 0, i: ALL.indexOf(e) });
    ducks.splice(ducks.indexOf(d), 1);
    if (IM.Book && IM.Book.dirty) IM.Book.dirty();
    if (n >= En.N) {
      IM.UI.banner("👑 Alle " + En.N + " Goldenten!", E.give({ gems: 40, shards: 150, spin: 5 }) + " · Neues Reittier: Riesen-Goldente!");
      IM.UI.confetti(220);
      sfx("fanfare", 1);
      E.data().Mount = "duck";
    } else if (nw >= e.w.L.length) {
      IM.UI.banner("🦆 Alle Enten: " + e.w.n, E.give({ gems: 5, shards: 25, spin: 2, xp: 60 }) + " · Insgesamt " + n + " von " + En.N);
      IM.UI.confetti(140);
      sfx("fanfare", 0.8);
    } else {
      IM.UI.banner("🦆 Goldente " + nw + " von " + e.w.L.length, E.give({ sec: 90, shards: 3, xp: 12 }) + (n === 1 ? " · Sie schwimmt jetzt im Brunnen am Marktplatz!" : " · " + e.w.i + " " + e.w.n));
      IM.UI.confetti(50);
    }
    G.save();
  }
  En.pack = 0;
  var told = false;
  var poolT = 0;
  function calm() {
    return !Pl.mode() && !Pl.busy() && !IM.World.mineView && !(IM.Cinema && IM.Cinema.active()) && !(IM.Progress && IM.Progress.inTutorial());
  }
  function tick(dt, clock) {
    if (!X || !G.data || !ready()) return;
    var Z = zone();
    var id = Z ? Z.id : "";
    if (IM.Zones && IM.Zones.going && IM.Zones.going()) return;
    if (id !== here) build(id);
    var P = X.player.p;
    var show = !(IM.Fight && IM.Fight.active && IM.Fight.active());
    var ok = calm();
    for (var i = ducks.length - 1; i >= 0; i--) {
      var d = ducks[i];
      var dx = P.x - d.p[0];
      var dz = P.z - d.p[2];
      var dist = Math.hypot(dx, dz);
      var dy = Math.abs(P.y - d.p[1]);
      d.g.visible = show && !En.film && dist < 150 && dy < 90;
      if (!d.g.visible) continue;
      // Schwanz wackeln, beim Quaken hüpfen, den Spieler anschauen
      d.hop = Math.max(0, d.hop - dt * 2.4);
      var h = Math.sin((1 - d.hop) * Math.PI) * (d.hop > 0 ? 1 : 0);
      var br = Math.sin(clock * 2.6 + d.ph) * 0.02;
      d.g.position.y = d.p[1] + h * 1.1;
      d.g.scale.set(0.72 * (1 + br - h * 0.08), 0.72 * (1 - br + h * 0.12), 0.72 * (1 + br - h * 0.08));
      if (dist < 24) {
        var want = Math.atan2(dx, dz);
        d.r += Math.atan2(Math.sin(want - d.r), Math.cos(want - d.r)) * Math.min(1, dt * 5);
      }
      d.g.rotation.y = d.r;
      d.g.rotation.z = Math.sin(clock * 3.1 + d.ph) * 0.05;
      if (!ok) continue;
      if (dist > 60) d.n = 0;
      if (dist < 46 && dy < 26) {
        d.q -= dt;
        // nach ein paar Rufen Pause, sonst nervt es
        if (d.q < 0) {
          var near = 1 - dist / 46;
          d.n++;
          d.q = d.n % 6 === 0 ? 14 : 2.9 - near * 1.9;
          d.hop = 1;
          sfx("quak", 0.12 + near * 0.6);
          if (!told && En.count() < 3 && dist > 5) {
            told = true;
            IM.UI.toast("🦆 Quak! Hier ist irgendwo eine Goldente versteckt. Hör genau hin!", "gold");
          }
        }
        if (Math.random() < dt * 1.6) Pl.puff({ x: d.p[0] + Math.random() * 2.4 - 1.2, y: d.p[1] + 1 + Math.random() * 2.6, z: d.p[2] + Math.random() * 2.4 - 1.2, vy: 1.3, s: 0.8, s2: 0.1, life: 0.9, c: [1, 0.85, 0.35], add: true, kind: 1 });
      }
      if (dist < 3.6 && dy < 5) found(d);
    }
    for (var k = fly.length - 1; k >= 0; k--) {
      var f = fly[k];
      f.t += dt;
      var u = Math.min(1, f.t / 1.5);
      f.g.position.set(f.p[0], f.p[1] + Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * 6 + (u > 0.6 ? (u - 0.6) * 24 : 0), f.p[2]);
      f.g.rotation.set(0, f.t * 9, 0);
      f.g.scale.setScalar(0.72 * (u > 0.7 ? Math.max(0.01, 1 - (u - 0.7) / 0.3) : 1 + u * 0.5));
      if (Math.random() < dt * 26) Pl.puff({ x: f.g.position.x, y: f.g.position.y + 1, z: f.g.position.z, vx: Math.random() * 4 - 2, vz: Math.random() * 4 - 2, vy: -1, s: 1, s2: 0.1, life: 0.7, c: [1, 0.85, 0.3], add: true, kind: 1 });
      if (u >= 1) {
        X.scene.remove(f.g);
        fly.splice(k, 1);
        addPond(f.i);
      }
    }
    // Ententeich im Brunnen
    if (poolT === 0) {
      poolT = 1;
      fillPond();
    }
    var pv = show && !Z && Math.hypot(P.x - POND[0], P.z - POND[2]) < 130 && P.y < 80;
    for (var j = 0; j < pond.length; j++) {
      var o = pond[j];
      o.g.visible = pv;
      if (!pv) continue;
      o.a += o.s * dt;
      o.g.position.set(POND[0] + Math.cos(o.a) * o.r, POND[1] - 0.12 + Math.sin(clock * 1.9 + o.ph) * 0.08, POND[2] + Math.sin(o.a) * o.r);
      // Blick in Schwimmrichtung
      o.g.rotation.set(Math.sin(clock * 1.9 + o.ph) * 0.05, o.s > 0 ? -o.a : Math.PI - o.a, Math.sin(clock * 1.5 + o.ph) * 0.07);
    }
  }

  // ------------------------------------------------------------------
  // Pfeil (gelber Weg-Pfeil), kostet ein paar Splitter
  // ------------------------------------------------------------------
  function tipGoal() {
    if (!G.data) return null;
    var e = byId(data().T);
    if (!e || (zone() ? zone().id : "") !== e.w.id || (IM.Zones.going && IM.Zones.going())) return null;
    var p = En.pos(e);
    // Nah dran darf man selbst suchen
    if (Math.hypot(X.player.p.x - p[0], X.player.p.z - p[2]) < 14) return null;
    return { x: p[0], y: p[1] + 7, z: p[2] };
  }
  if (IM.Zones && IM.Zones.guide) {
    var guide0 = IM.Zones.guide;
    IM.Zones.guide = function () {
      var home = (IM.Street && IM.Street.goal()) || (IM.Bases && IM.Bases.goal && IM.Bases.goal());
      return (!home && X && !Pl.mode() && tipGoal()) || guide0();
    };
  }
  En.tip = function (id, free) {
    var e = byId(id);
    var D = data();
    if (!e || D.F[id]) return false;
    if (D.T === id) {
      D.T = "";
      IM.UI.toast("🦆 Pfeil ausgeschaltet", "info");
      return true;
    }
    if (!free) {
      if (E.data().Shards < TIP) {
        IM.UI.toast("💠 Dafür brauchst du " + TIP + " Kristallsplitter. Die gibt es auf den Himmelsinseln!", "warn");
        return false;
      }
      E.shards(-TIP);
    }
    D.T = id;
    G.save();
    IM.UI.closePanel();
    var w = zone() ? zone().id : "";
    IM.UI.toast(w === e.w.id ? "🦆 Folge dem gelben Pfeil!" : "🦆 Reise zuerst dorthin: " + e.w.i + " " + e.w.n + ". Dann zeigt dir der Pfeil den Weg.", "gold");
    return true;
  };

  // ------------------------------------------------------------------
  // Seite im Sammelbuch
  // ------------------------------------------------------------------
  En.html = function () {
    var D = data();
    var pic = IM.UI.bild("obj:hsGoldente", "🦆");
    var n = En.count();
    var html = '<div class="en-top"><div class="en-duck">' + IM.UI.bild("mnt:duck", "👑") + "</div><p>" + (n >= En.N ? "<b>Alle gefunden!</b> Du darfst auf der Riesen-Goldente reiten. Deine Enten schwimmen im Brunnen am Marktplatz." : "<b>In jeder Welt sind 8 Goldenten versteckt.</b> Wenn eine in der Nähe ist, hörst du sie quaken. Findest du alle " + En.N + ", bekommst du die <b>Riesen-Goldente</b> zum Reiten!") + "</p></div>";
    WELTEN.forEach(function (w) {
      var c = inWorld(w);
      html += '<div class="section-title">' + w.i + " " + w.n + ' <em class="en-c">' + c + " von " + w.L.length + (c >= w.L.length ? " ✅" : "") + '</em></div><div class="en-list">';
      w.L.forEach(function (q, i) {
        var id = w.k + i;
        var got = D.F[id];
        html += '<div class="en-it' + (got ? " got" : "") + '"><div class="en-p">' + pic + "</div><small>" + (got ? "Gefunden!" : q[3]) + "</small>" + (got ? "" : '<button class="btn btn-small ' + (D.T === id ? "btn-red" : "btn-blue") + '" data-action="enteTipp" data-arg="' + id + '">' + (D.T === id ? "✖ Pfeil aus" : "👉 Pfeil " + TIP + " 💠") + "</button>") + "</div>";
      });
      html += "</div>";
    });
    return html;
  };

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------
  En.admin = function (what) {
    var D = data();
    if (what === "entealle") {
      ALL.forEach(function (e) {
        D.F[e.id] = 1;
      });
      D.T = "";
    } else if (what === "enteneu") E.data().Enten = En.clean({});
    else if (what === "entezeig") {
      var w = zone() ? zone().id : "";
      var P = X.player.p;
      var best = null;
      ducks.forEach(function (d) {
        var q = Math.hypot(P.x - d.p[0], P.z - d.p[2]);
        if (d.e.w.id === w && (!best || q < best.q)) best = { q: q, id: d.e.id };
      });
      if (!best) return [false, "Hier sind alle Enten gefunden"];
      if (D.T !== best.id) En.tip(best.id, true);
      return [true, "🦆 Der Pfeil zeigt zur nächsten Ente"];
    } else return [false, "Unbekannt"];
    if (IM.Book && IM.Book.dirty) IM.Book.dirty();
    if (X && ready()) {
      here = null;
      clear();
      fillPond();
    }
    G.save();
    return [true, what === "entealle" ? "🦆 Alle 40 Goldenten gefunden" : "🦆 Die Enten sind wieder versteckt"];
  };
  En._ducks = function () {
    return ducks;
  };
  En._pond = function () {
    return pond;
  };

  Pl.place({
    id: "enten",
    icon: "🦆",
    name: "Ententeich",
    text: "Finde 40 versteckte Goldenten – im Brunnen siehst du, wie viele du schon hast",
    x: POND[0],
    z: POND[2] - 15,
    ly: -50, // eigenes Schild
    build: function (x) {
      X = x;
      IM.UI.ACTIONS.enteTipp = function (id) {
        En.tip(id);
      };
    },
    tick: tick,
  });
})(typeof window !== "undefined" ? window : globalThis);
