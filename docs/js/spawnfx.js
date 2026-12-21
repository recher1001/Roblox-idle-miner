/*
  spawnfx.js - großer Auftritt für seltene Manager und Brainrots am Laufband
  ==========================================================================
  Je seltener, desto größer: Lichtsäule, Sturz vom Himmel, Einschlag,
  Blitze, Feuerwerk, leuchtender Kreis unter den Füßen und eine Karte mit
  Porträt oben am Bildrand.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var F = IM.Formulas;
  var S = {};
  IM.SpawnFx = S;
  var doc = root.document;
  var STARS = ["", "SELTENER GAST!", "LEGENDÄR!", "MYTHISCH!", "BRAINROT!", "GEHEIM!!", "O.G.!!!"];

  /** 0 = kein Auftritt, 2 = legendär, 3 = mythisch, 4 = Brainrot-Gott, 5 = geheim, 6 = OG */
  S.tier = function (e) {
    var br = F.brainrotDef(e.Brainrot);
    var i = { Legendary: 2, Mythic: 3, BrainrotGod: 4, Secret: 5, OG: 6 }[br ? br.Rarity : e.Rarity] || 0;
    if (br && i < 3) i = 3;
    if (!i && e.Mutation && F.mutationMult(e.Mutation) >= 3) i = 2;
    return i;
  };
  function hex(c) {
    var m = /(\d+)\D+(\d+)\D+(\d+)/.exec(c);
    if (m && c.charAt(0) !== "#") return (+m[1] << 16) | (+m[2] << 8) | +m[3];
    return parseInt(String(c).replace("#", ""), 16) || 0xffc21a;
  }
  function sfx(n, v) {
    if (IM.Audio && IM.Audio.sfx) IM.Audio.sfx(n, v);
  }
  function busy() {
    return (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active());
  }

  /** Neuer Manager am Laufband. pos() = Ort der Figur (läuft mit) */
  S.arrive = function (mf, e, age, pos) {
    var t = S.tier(e);
    if (!t) return;
    var V = IM.Vfx;
    var col = hex(F.rarityDef(e.Rarity).Color);
    mf.fx = { t: age < 4 ? 0 : 99, tier: t, col: col, ring: null, land: false, pos: pos, spark: 0 };
    if (age >= 4 || !V) return;
    var p = pos();
    var r = 2 + t * 0.35;
    if (busy()) {
      mf.fx.t = 99;
      return;
    }
    // 1. Das Licht kommt
    V.column(p.x, 0, p.z, r, 60 + t * 8, {
      color: col,
      life: 2.6 + t * 0.2,
      op: 0.8,
      follow: function (g) {
        var q = pos();
        g.position.x = q.x;
        g.position.z = q.z;
      },
    });
    V.shock(p.x, p.z, 7 + t, col, 0.7);
    sfx("charge", 0.7);
    if (t >= 4) {
      for (var i = 0; i < t - 1; i++) {
        (function (i) {
          V.later(0.12 + i * 0.13, function () {
            var q = pos();
            var a = i * 2.3;
            V.bolt(q.x + Math.cos(a) * 9, 38, q.z + Math.sin(a) * 9, q.x + Math.cos(a) * 2, 1, q.z + Math.sin(a) * 2, { color: col });
          });
        })(i);
      }
    }
    if (t > 2) card(e, t);
  };

  /** Jedes Bild: Figur fällt herein, landet, leuchtet */
  S.pose = function (mf, dt) {
    var x = mf.fx;
    var g = mf.g;
    var V = IM.Vfx;
    x.t += dt;
    var FALL = 0.85;
    if (mf.base === undefined) mf.base = g.scale.x || 1;
    if (x.t < 0.35) g.scale.setScalar(0.001);
    else if (x.t < FALL) {
      var k = (x.t - 0.35) / (FALL - 0.35);
      g.position.y += 34 * (1 - k * k);
      g.rotation.y = Math.PI / 2 + (1 - k) * 9;
      g.scale.setScalar(mf.base);
    } else if (x.t < FALL + 0.55) {
      var l = (x.t - FALL) / 0.55;
      var sq = Math.sin(l * Math.PI * 2.5) * (1 - l) * 0.32;
      g.scale.set(mf.base * (1 + sq), mf.base * (1 - sq), mf.base * (1 + sq));
      g.rotation.y = Math.PI / 2;
    } else if (x.t < 50 && g.scale.x !== mf.base) {
      g.scale.setScalar(mf.base);
      g.rotation.y = Math.PI / 2;
    }
    if (!x.land && x.t >= FALL) {
      x.land = true;
      if (x.t < 5 && V && !busy()) land(x);
    }
    if (mf.label && x.t < FALL) mf.label.el.style.opacity = "0";
    // leuchtet auf dem ganzen Weg weiter
    if (V && x.t > FALL && g.visible && !busy()) {
      x.spark -= dt;
      if (x.spark <= 0) {
        x.spark = 1.5;
        var q = x.pos();
        V.shock(q.x, q.z, 3.6 + x.tier * 0.35, x.col, 1.4);
        if (x.tier >= 4)
          V.aura(
            function () {
              return g.parent ? x.pos() : null;
            },
            x.col,
            { life: 1.7, h: 9, r: 2.7, op: 0.3 }
          );
      }
    }
  };
  function land(x) {
    var V = IM.Vfx;
    var q = x.pos();
    var t = x.tier;
    V.explosion(q.x, 1, q.z, 3 + t * 0.6, x.col, {});
    V.shock(q.x, q.z, 12 + t * 2, 0xffffff, 0.6);
    V.shock(q.x, q.z, 9 + t * 2, x.col, 0.9);
    V.debris(q.x, 0.4, q.z, 5 + t * 2, { speed: 8, up: 16, size: 0.4, life: 1.2 });
    V.flare(q.x, 5, q.z, 12 + t * 4, { color: x.col, life: 0.55 });
    sfx(t >= 4 ? "mega" : "heavy", 0.7);
    V.later(0.25, function () {
      sfx("fanfare", 0.6);
    });
    for (var i = 0; i < (t - 1) * 2; i++) {
      (function (i) {
        V.later(0.3 + i * 0.22, function () {
          var p = x.pos();
          V.firework(p.x + (Math.random() - 0.5) * 22, 16 + Math.random() * 10, p.z + (Math.random() - 0.5) * 12, i % 2 ? x.col : undefined);
        });
      })(i);
    }
    // Boden bebt, wenn man in der Nähe steht
    var X = IM.World.internals();
    var d = Math.hypot(X.player.p.x - q.x, X.player.p.z - q.z);
    if (d < 70) X.cam.shake = Math.max(X.cam.shake || 0, (0.35 + t * 0.1) * (1 - d / 80));
  }

  // ---- Karte mit Porträt ----
  var box = null;
  var hideT = 0;
  function card(e, t) {
    if (!doc || (doc.hidden && !S.test)) return;
    var U = IM.UI;
    var esc = U.h.esc;
    var r = F.rarityDef(e.Rarity);
    var br = F.brainrotDef(e.Brainrot);
    var mut = F.mutationDef(e.Mutation);
    if (!box) {
      box = doc.createElement("div");
      box.className = "arrive";
      box.hidden = true;
      (doc.getElementById("app") || doc.body).appendChild(box);
    }
    var img = null;
    try {
      img = IM.World.portrait({ Rarity: e.Rarity, Brainrot: e.Brainrot, Mutation: e.Mutation, Look: e.Look, Name: e.Name, Uid: e.Uid });
    } catch (err) {
      img = null;
    }
    box.style.setProperty("--rc", r.Color);
    box.className = "arrive t" + t;
    box.innerHTML = '<span class="ar-rays"></span><span class="ar-face">' + (img ? '<img alt="" src="' + img + '">' : br ? br.Icon : "👔") + '</span><div><small>' + (br && t < 4 ? "BRAINROT!" : t === 2 && e.Rarity !== "Legendary" && mut ? esc(mut.Name.toUpperCase()) + "!" : STARS[t]) + "</small><b>" + esc(br ? br.Name : e.Name) + "</b><span>" + (mut ? mut.Icon + " " + esc(mut.Name) + " · " : "") + "läuft auf dem Laufband!</span></div>";
    box.hidden = false;
    void box.offsetWidth;
    box.classList.add("in");
    root.clearTimeout(hideT);
    hideT = root.setTimeout(function () {
      box.classList.remove("in");
      hideT = root.setTimeout(function () {
        box.hidden = true;
      }, 500);
    }, 4200 + t * 350);
  }
  void C;
})(typeof window !== "undefined" ? window : globalThis);
