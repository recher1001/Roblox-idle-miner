/*
  more3d.js - Statue, Schatzkarte, Wochenend-Bonus, Fotomodus
  =============================================================
  Statue: dein bester Manager steht groß auf dem Platz.
  Schatzkarte: dreimal am Tag, "heiß und kalt" suchen und graben.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var F = IM.Formulas;
  var Pl = IM.Play;
  var E = IM.Extra;
  var doc = root.document;
  var Mo = {};
  IM.More = Mo;
  var X = null;
  var T = null;

  // ------------------------------------------------------------------
  // Statue
  // ------------------------------------------------------------------
  var SP = [15, 104];
  var statue = null;
  function best() {
    var b = null;
    var bv = -1;
    G.data.Managers.forEach(function (m) {
      var mu = F.mutationDef(m.Mutation);
      var v = F.rarityIndex(m.Rarity) * 10 + (m.Brainrot ? 4 : 0) + (mu ? mu.Mult : 0);
      if (v > bv) {
        bv = v;
        b = m;
      }
    });
    return b;
  }
  function buildPedestal() {
    var mg = new IM.Models.Merger();
    mg.add("cyl", SP[0], 0.35, SP[1], 9.4, 0.7, 9.4, 0x8f887c);
    mg.add("cyl", SP[0], 1.0, SP[1], 7.6, 0.7, 7.6, 0xa49c8e);
    mg.add("cyl", SP[0], 2.2, SP[1], 5.4, 1.9, 5.4, 0x6b4a2a);
    mg.add("cyl", SP[0], 3.25, SP[1], 6.2, 0.4, 6.2, 0xffc42e);
    mg.add("cyl", SP[0], 1.42, SP[1], 6.0, 0.25, 6.0, 0xffc42e);
    X.scene.add(mg.build(X.Q >= 1));
    IM.World.addSolid(SP[0] - 3.9, 0, SP[1] - 3.9, SP[0] + 3.9, 1.35, SP[1] + 3.9, { noRay: true });
    IM.World.addSolid(SP[0] - 2.7, 0, SP[1] - 2.7, SP[0] + 2.7, 3.45, SP[1] + 2.7, { noRay: true });
    statue = { key: "", g: null, lb: null, t: 0 };
  }
  function tickStatue(dt, clock) {
    statue.t -= dt;
    if (statue.t < 0) {
      statue.t = 1.5;
      var m = best();
      var key = m ? m.Id + "|" + m.Name + "|" + m.Rarity + "|" + m.Mutation : "-";
      if (key !== statue.key) {
        statue.key = key;
        if (statue.g) {
          X.dynGroup.remove(statue.g);
          X.disposeTree(statue.g);
          X.removeLabel(statue.lb);
          statue.g = null;
        }
        if (m) {
          statue.g = IM.World.managerFigure(m);
          statue.g.scale.setScalar(1.75);
          statue.g.position.set(SP[0], 3.45, SP[1]);
          X.dynGroup.add(statue.g);
          var L = doc.createElement("div");
          L.textContent = m.Name;
          statue.lb = X.addLabel("wl-npc wl-place", '<div class="wl-t">🏆 ' + L.innerHTML + "</div>", SP[0], 14.6, SP[1], 80);
        }
      }
    }
    var g = statue.g;
    if (!g) return;
    var P = X.player.p;
    if (Math.hypot(P.x - SP[0], P.z - SP[1]) > 90) return;
    g.rotation.y = Math.PI + Math.sin(clock * 0.35) * 0.55;
    if (g.userData.limbs) IM.Models.animHuman(g, clock, "victory", 1);
    else if (IM.Models.animBrainrot) IM.Models.animBrainrot(g, clock, false);
    if (Math.random() < dt * 3) Pl.puff({ x: SP[0] + Math.random() * 6 - 3, y: 4 + Math.random() * 8, z: SP[1] + Math.random() * 6 - 3, vy: 1, s: 1.1, s2: 0.2, life: 1, c: [1, 0.85, 0.4], add: true, kind: 1 });
  }

  // ------------------------------------------------------------------
  // Schatzkarte
  // ------------------------------------------------------------------
  var PER_DAY = 3;
  var hunt = null; // { x, z, dig }
  var digs = null;
  function left() {
    var d = E.data();
    if (d.MapDay !== E.today()) {
      d.MapDay = E.today();
      d.MapN = 0;
    }
    return Math.max(0, PER_DAY - d.MapN);
  }
  Mo.mapsLeft = left;
  Mo._hunt = function () {
    return hunt;
  };
  Mo.hunting = function () {
    return !!hunt;
  };
  function spot() {
    var S = IM.Scenery;
    var P = X.player.p;
    for (var i = 0; i < 200; i++) {
      var x = -165 + Math.random() * 330;
      var z = -110 + Math.random() * 330;
      if (!S.plantOk(x, z) || Math.hypot(x - P.x, z - P.z) < 70) continue;
      if (Math.abs(z - 80) < 24 || (Math.abs(x) < 54 && z < 26 && z > -62)) continue;
      if (X.blocked(x, 1, z) || X.blocked(x + 2, 1, z) || X.blocked(x - 2, 1, z) || X.blocked(x, 1, z + 2) || X.blocked(x, 1, z - 2)) continue;
      return [x, z];
    }
    return [90, 40];
  }
  Mo.startHunt = function (free) {
    if (!X || hunt || Pl.mode() || Pl.busy()) return [false, "Gerade nicht möglich"];
    if (!free && left() <= 0) {
      IM.UI.toast("🗺️ Heute hast du alle 3 Schatzkarten benutzt. Morgen gibt es neue!", "info");
      return [false, "Keine Karten mehr"];
    }
    var s = spot();
    hunt = { x: s[0], z: s[1], last: 999, beep: 0, free: !!free, t: 0 };
    IM.UI.toast("🗺️ Irgendwo ist ein Schatz vergraben! Je heißer, desto näher bist du.", "gold");
    IM.Audio.sfx("sparkle", 0.6);
    return [true, "🗺️ Schatzsuche läuft"];
  };
  var HOT = [
    [10, "🔥🔥🔥 GLÜHEND HEISS!", "#ff3a1a"],
    [24, "🔥 Heiß!", "#ff7a1a"],
    [48, "🌤️ Warm", "#ffc02a"],
    [90, "🌬️ Kühl", "#6ac8ff"],
    [9999, "❄️ Eiskalt", "#a8d8ff"],
  ];
  function hud(html) {
    var el = doc.getElementById("huntHud");
    if (!el) {
      if (!html) return;
      el = doc.createElement("div");
      el.id = "huntHud";
      el.className = "fun-hud";
      doc.getElementById("app").appendChild(el);
    }
    el.hidden = !html;
    if (html && el._h !== html) {
      el._h = html;
      el.innerHTML = html;
    }
  }
  function endHunt() {
    hunt = null;
    hud("");
  }
  function tickHunt(dt) {
    if (digs) {
      digs.t += dt;
      if (digs.t > 5 && digs.g) {
        X.dynGroup.remove(digs.g);
        digs = null;
      } else if (digs.g) {
        var u = Math.min(1, digs.t / 0.7);
        digs.g.position.y = -2.6 + 2.7 * u + Math.sin(u * Math.PI) * 2.2;
        digs.g.rotation.y = digs.t * 1.2;
        if (Math.random() < dt * 20) Pl.sparkle(1, digs.g.position.x, 2.5, digs.g.position.z, [1, 0.85, 0.3], 9, 1);
      }
    }
    if (!hunt) return;
    var P = X.player.p;
    if (Pl.busy()) {
      hud("");
      return;
    }
    hunt.t += dt;
    var d = Math.hypot(P.x - hunt.x, P.z - hunt.z);
    var h = HOT.filter(function (q) {
      return d < q[0];
    })[0];
    var tr = Math.abs(d - hunt.last) < 0.05 ? "" : d < hunt.last ? " <em>▲ wärmer</em>" : ' <em style="color:#8ad0ff">▼ kälter</em>';
    hunt.beep -= dt;
    if (hunt.beep < 0) {
      hunt.beep = Math.max(0.35, Math.min(2.4, d / 26));
      hunt.last = d;
      if (tr) hunt.tr = tr;
      IM.Audio.sfx("tick", 0.45);
    }
    if (!Pl.mode()) hud('<div class="fun-num" style="border-color:' + h[2] + '">' + h[1] + (hunt.tr || "") + '</div> <button class="btn btn-small btn-red" data-action="huntStop">✖</button>');
    else hud("");
    // ein Kreuz im Gras, wenn man ganz nah ist
    if (d < 13 && !hunt.mark) {
      hunt.mark = new T.Group();
      [0.8, -0.8].forEach(function (a) {
        var b = new T.Mesh(new T.BoxGeometry(4.6, 0.16, 0.9), new T.MeshBasicMaterial({ color: 0xd8281e }));
        b.rotation.y = a;
        hunt.mark.add(b);
      });
      hunt.mark.position.set(hunt.x, 0.14, hunt.z);
      X.dynGroup.add(hunt.mark);
    }
  }
  function doDig() {
    if (!hunt) return;
    var x = hunt.x;
    var z = hunt.z;
    if (hunt.mark) X.dynGroup.remove(hunt.mark);
    var d = E.data();
    left();
    if (!hunt.free) d.MapN++;
    endHunt();
    var g = Pl.model(Math.random() < 0.25 ? "chestDiamond" : "chestGold");
    g.position.set(x, -2.6, z);
    X.dynGroup.add(g);
    digs = { g: g, t: 0 };
    Pl.dust(18, x, 0, z, 10, 1.8, 6);
    if (IM.Vfx) IM.Vfx.debris(x, 0.4, z, 18, { color: 0x7a5230, speed: 9, up: 16, floor: 0.1 });
    IM.Audio.sfx("boom", 0.5);
    IM.Audio.sfx("fanfare", 0.7);
    X.cam.shake = 0.5;
    IM.UI.confetti(90);
    IM.UI.banner("🗺️ Schatz gefunden!", E.give({ sec: 300, item: 1, xp: 25 }) + " · Noch " + left() + " Karten heute");
    G.save();
  }
  // ------------------------------------------------------------------
  // Wochenende: +50 % Geld für alle
  // ------------------------------------------------------------------
  Mo.force = false;
  Mo.weekend = function () {
    var d = new Date().getDay();
    return Mo.force || d === 0 || d === 6;
  };
  Mo.mult = function () {
    return Mo.weekend() ? 1.5 : 1;
  };
  var told = false;

  // ------------------------------------------------------------------
  // Fotomodus
  // ------------------------------------------------------------------
  var photo = null;
  var POSES = [["victory", "🏆"], ["danceE", "🌊"], ["hero", "🦸"], ["sit", "🧘"], ["glide", "🪂"], ["danceA", "🕺"]];
  Mo.photo = function () {
    if (!X || Pl.mode() || Pl.busy() || IM.World.mineView) {
      IM.UI.toast("📷 Fotos gehen nur, wenn du in der Welt herumläufst.", "warn");
      return;
    }
    IM.UI.closePanel();
    photo = { i: 0, t: 0 };
    Pl.setMode({
      id: "photo",
      clean: true,
      pose: function () {
        return { mode: POSES[photo.i][0], t: photo.t };
      },
      abort: Mo.photoEnd,
      step: function (dt) {
        photo.t += dt;
        X.player.v.set(0, 0, 0);
        X.player.speed = 0;
      },
    });
    X.cam.yaw = X.player.face; // Kamera nach vorn, damit man das Gesicht sieht
    X.cam.pitch = 0.12;
    doc.body.classList.add("photo");
    hudPhoto(true);
    IM.UI.toast("📷 Wische, um die Kamera zu drehen, und such dir eine Pose aus!", "gold");
  };
  function hudPhoto(on) {
    var el = doc.getElementById("photoHud");
    if (!el) {
      el = doc.createElement("div");
      el.id = "photoHud";
      el.className = "fun-hud";
      el.innerHTML = '<button class="btn btn-pink" data-action="photoPose">💃 Pose</button> <button class="btn btn-gold btn-big" data-action="photoShot">📸 Foto!</button> <button class="btn btn-red" data-action="photoEnd">✖ Fertig</button>';
      doc.body.appendChild(el);
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-action]");
        if (!b) return;
        e.stopPropagation();
        Mo[b.getAttribute("data-action")]();
      });
    }
    el.hidden = !on;
  }
  Mo.photoPose = function () {
    if (!photo) return;
    photo.i = (photo.i + 1) % POSES.length;
    photo.t = 0;
    IM.Audio.sfx("tick", 0.5);
  };
  Mo.photoEnd = function () {
    if (!photo) return;
    photo = null;
    doc.body.classList.remove("photo");
    hudPhoto(false);
    Pl.setMode(null);
  };
  Mo.photoShot = function () {
    IM.World.shot = function (canvas) {
      var url = "";
      try {
        url = canvas.toDataURL("image/jpeg", 0.92);
      } catch (e) {
        /* egal */
      }
      IM.Audio.sfx("tick", 1);
      if (!url) return;
      Mo.photoEnd();
      Mo.last = url;
      IM.UI.popup('<div class="popup photo-pop"><h2>📸 Dein Foto</h2><img alt="Foto" src="' + url + '"><p class="note">' + (IM.UI.touch ? "Zum Sichern: Finger auf dem Bild gedrückt halten." : "Rechtsklick oder Knopf zum Speichern.") + '</p><div class="btns"><a class="btn btn-green btn-big" download="idle-miner.jpg" href="' + url + '">💾 Speichern</a><button class="btn btn-blue btn-big" data-action="popupClose">Fertig</button></div></div>');
    };
  };

  // ------------------------------------------------------------------
  Pl.place({
    id: "statue",
    icon: "🏆",
    name: "Statue",
    text: "Dein bester Manager steht hier auf dem Sockel",
    x: SP[0],
    z: SP[1],
    ly: -50, // eigenes Schild
    build: function (x) {
      X = x;
      T = X.THREE;
      buildPedestal();
      var A = IM.UI.ACTIONS;
      A.huntStop = function () {
        if (hunt && hunt.mark) X.dynGroup.remove(hunt.mark);
        endHunt();
      };
      A.huntStart = function () {
        IM.UI.closePanel();
        Mo.startHunt(false);
      };
      A.photoStart = Mo.photo;
    },
    tick: function (dt, clock) {
      tickStatue(dt, clock);
      tickHunt(dt);
      if (!told && Mo.weekend() && !IM.Progress.inTutorial() && clock > 25 && !Pl.busy()) {
        told = true;
        E.banner("🎉 Wochenende!", "Heute gibt es überall 50 % mehr Geld");
      }
    },
    prompt: function (P) {
      if (!hunt) return null;
      var d = Math.hypot(P.x - hunt.x, P.z - hunt.z);
      return d < 5 && P.y < 3 ? { id: "dig", action: "Graben", object: "🗺️ Schatz", hold: 0.8, x: hunt.x, y: 5, z: hunt.z, d: 0, run: doDig } : null;
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
