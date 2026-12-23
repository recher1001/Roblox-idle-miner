/*
  fun3d.js - kleine Abenteuer in der Welt
  =================================================
  Angelsee (20 Fische, je nach Tageszeit und Wetter), Kletterturm auf Zeit,
  Goldhuhn-Jagd (nach der Uhr, für alle gleich), Nachtgeister und die zwölf
  Goldnuggets des Tages. Alles meldet sich bei play3d.js an.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var Pl = IM.Play;
  var E = IM.Extra;
  var doc = root.document;
  var Fu = {};
  IM.Fun = Fu;
  var X = null;
  var T = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function sfx(n, v) {
    IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function rnd(a, b) {
    var x = Math.sin((a % 100003) * 12.9898 + b * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function hud(id, html) {
    var el = doc.getElementById(id);
    if (!el) {
      if (!html) return null;
      el = doc.createElement("div");
      el.id = id;
      el.className = "fun-hud";
      doc.getElementById("app").appendChild(el);
    }
    el.hidden = !html;
    if (html && el._h !== html) {
      el._h = html;
      el.innerHTML = html;
    }
    return el;
  }
  function std(o) {
    if (X.Q > 0) return new T.MeshStandardMaterial(Object.assign({ roughness: 0.7 }, o));
    var c = { color: o.color };
    if (o.emissive) c.emissive = o.emissive;
    if (o.transparent) {
      c.transparent = true;
      c.opacity = o.opacity;
    }
    return new T.MeshLambertMaterial(c);
  }
  function pulse(ms) {
    if (!root.navigator.vibrate) return;
    try {
      root.navigator.vibrate(ms);
    } catch (e) {
      /* egal */
    }
  }

  // ==================================================================
  // 1. Angelsee
  // ==================================================================
  var PO = IM.Scenery.SPOTS.pond;
  var PR = 15;
  var WY = 0.42;
  var pond = null;
  var SPOT = [PO[0], 0.95, PO[1] - 2.6]; // hier steht man auf dem Steg
  var BOB = [PO[0] + 0.6, WY, PO[1] + 7];
  var LY = 0; // Höhe des Wassers gegenüber dem See (Angeln in anderen Gebieten)
  var HOME = [SPOT, BOB, WY];
  function buildPond() {
    var mg = new IM.Models.Merger();
    var i;
    for (i = 0; i < 34; i++) {
      var a = (i / 34) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.26 && Math.cos(a) < 0) continue; // Platz für den Steg
      var s = 1.1 + rnd(i, 1) * 0.9;
      mg.add("ball", PO[0] + Math.sin(a) * (PR + 0.3), 0.25, PO[1] + Math.cos(a) * (PR + 0.3), s * 2.1, s * 1.15, s * 1.6, [0x8d8a84, 0x9b978f, 0x7a7772][i % 3], 0, a, 0);
    }
    for (i = 0; i < 26; i++) {
      // Schilf
      var b = 0.7 + rnd(i, 2) * 4.9;
      var r = PR - 1.2 - rnd(i, 3) * 1.6;
      var h = 2.2 + rnd(i, 4) * 1.8;
      var x = PO[0] + Math.sin(b) * r;
      var z = PO[1] - Math.cos(b) * r;
      mg.add("cyl", x, h / 2, z, 0.12, h, 0.12, 0x5a9a3a, 0.08, 0, rnd(i, 5) * 0.2 - 0.1);
      if (i % 2) mg.add("cyl", x, h + 0.1, z, 0.3, 0.9, 0.3, 0x6a3f1e);
    }
    for (i = 0; i < 9; i++) {
      // Seerosen
      var c = 0.9 + i * 0.52;
      var q = PR - 3.4 - rnd(i, 6) * 4;
      mg.add("cyl", PO[0] + Math.sin(c) * q, WY + 0.06, PO[1] - Math.cos(c) * q, 1.7, 0.08, 1.7, 0x4aa84a);
      if (i % 2) mg.add("ball", PO[0] + Math.sin(c) * q, WY + 0.32, PO[1] - Math.cos(c) * q, 0.65, 0.5, 0.65, 0xff9ac8);
    }
    X.scene.add(mg.build(X.Q >= 1));
    var wat = new T.Mesh(new T.CircleGeometry(PR + 0.4, 48), IM.Scenery.waterMaterial(0x1c5e8c, 0x3fa7b8));
    wat.rotation.x = -Math.PI / 2;
    wat.position.set(PO[0], WY, PO[1]);
    X.scene.add(wat);
    IM.Scenery.POND = [PO[0], PO[1]];
    var bed = new T.Mesh(new T.CircleGeometry(PR, 32), new T.MeshBasicMaterial({ color: 0x174a68 }));
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(PO[0], 0.2, PO[1]);
    X.scene.add(bed);
    var pier = Pl.model("pier");
    pier.position.set(PO[0], 0, PO[1] - PR - 1);
    X.scene.add(pier);
    IM.World.addSolid(PO[0] - 3, 0, PO[1] - PR - 1, PO[0] + 3, 0.92, PO[1] - 1, { noRay: true });
    // Angel, Schnur, Schwimmer, Fisch
    var g = new T.Group();
    var rod = new T.Mesh(new T.CylinderGeometry(0.03, 0.1, 6.4, 6), std({ color: 0x8a4f22 }));
    rod.geometry.translate(0, 3.2, 0);
    var grip = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 1.1, 8), std({ color: 0x2a2a34 }));
    grip.position.y = 0.5;
    rod.add(grip);
    g.add(rod);
    var lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.BufferAttribute(new Float32Array(33), 3));
    var line = new T.Line(lg, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    line.frustumCulled = false;
    g.add(line);
    var bob = new T.Group();
    var b1 = new T.Mesh(new T.SphereGeometry(0.34, 12, 8, 0, 7, 0, Math.PI / 2), std({ color: 0xf03a3a }));
    var b2 = new T.Mesh(new T.SphereGeometry(0.34, 12, 8, 0, 7, Math.PI / 2, Math.PI / 2), std({ color: 0xffffff }));
    bob.add(b1);
    bob.add(b2);
    g.add(bob);
    g.visible = false;
    X.scene.add(g);
    pond = { g: g, rod: rod, line: line, bob: bob, fish: null, shadow: [], wat: wat };
    // Fischschatten im See
    var sg = new T.CircleGeometry(0.5, 12);
    sg.rotateX(-Math.PI / 2);
    sg.scale(0.45, 1, 1.5);
    for (i = 0; i < 6; i++) {
      var m = new T.Mesh(sg, new T.MeshBasicMaterial({ color: 0x06263a, transparent: true, opacity: 0.4, depthWrite: false }));
      m.renderOrder = 3;
      X.scene.add(m);
      pond.shadow.push(m);
    }
  }
  var fs = null; // laufendes Angeln
  var forceFish = null;
  function pickFish() {
    if (forceFish) {
      var ff = forceFish;
      forceFish = null;
      return ff;
    }
    var w = IM.Sky ? IM.Sky.current() : "clear";
    var n = IM.Sky ? IM.Sky.isNight() : false;
    var pool = E.FISH.filter(function (f) {
      return !f.When || (f.When === "N" ? n : f.When === "T" ? !n : f.When === w);
    });
    var r = Math.random() * 100;
    var R = 0;
    for (var i = E.FISH_R.length - 1; i > 0; i--) {
      r -= E.FISH_R[i].W;
      if (r < 0) {
        R = i;
        break;
      }
    }
    for (; R >= 0; R--) {
      var L = pool.filter(function (f) {
        return f.R === R;
      });
      if (L.length) {
        // unbekannte Arten kommen etwas öfter
        var neu = L.filter(function (f) {
          return !E.data().Fish[f.Id];
        });
        if (neu.length && Math.random() < 0.5) L = neu;
        return L[Math.floor(Math.random() * L.length)];
      }
    }
    return pool[0];
  }
  var held = {};
  function holding() {
    for (var k in held) if (held[k]) return true;
    return false;
  }
  function press(id, on, ev) {
    if (!fs) return;
    if (on && ev && ev.target && ev.target.closest && ev.target.closest("button")) return;
    if (on && !held[id]) fs.tap = true;
    held[id] = on;
  }
  root.addEventListener("pointerdown", function (e) { press("p" + e.pointerId, true, e); }, true);
  ["pointerup", "pointercancel"].forEach(function (n) {
    root.addEventListener(n, function (e) { press("p" + e.pointerId, false); }, true);
  });
  root.addEventListener("keydown", function (e) {
    if (fs && !e.repeat && /^(Space|KeyE|Enter)$/.test(e.code)) press(e.code, true);
    if (fs && (e.code === "KeyQ" || e.code === "Backspace")) stopFish();
  });
  root.addEventListener("keyup", function (e) { press(e.code, false); });
  root.addEventListener("blur", function () { held = {}; });

  function startFish() {
    if (Pl.mode() || Pl.busy()) return;
    held = {};
    if (IM.World.late) IM.World.late("assets_fische");
    fs = { st: "cast", t: 0, tap: false, bobY: 0, dip: 0 };
    pond.g.visible = true;
    X.player.p.set(SPOT[0], SPOT[1], SPOT[2]);
    X.player.v.set(0, 0, 0);
    X.player.face = 0;
    X.player.speed = 0;
    var c0 = X.cam;
    void c0;
    Pl.setMode({
      id: "fish",
      code: 8,
      clean: true,
      pose: function () {
        return { mode: "fishing", t: X.clock(), amt: fs && (fs.st === "reel" || fs.st === "bite") ? 2 : fs && fs.st === "show" ? 1.5 : 1 };
      },
      abort: stopFish,
      step: stepFish,
      cam: function (camera, dt, setFov, base) {
        var q = fs && fs.st === "show" ? Math.min(1, fs.t * 2.2) : 0;
        q = q * q * (3 - 2 * q);
        wantC.set(SPOT[0] - 5.4 + q * 2.2, SPOT[1] + 6.4 - q * 1.6, SPOT[2] - 9.4 + q * 16.6);
        lookC.set(SPOT[0] + 1.5 - q * 1.5, LY + 1.8 + q * 2.3, SPOT[2] + 6 - q * 5.6);
        if (!fs.cp) {
          fs.cp = camera.position.clone();
          fs.cl = new T.Vector3(SPOT[0], LY + 3, SPOT[2]);
        }
        fs.cp.lerp(wantC, Math.min(1, dt * 5));
        fs.cl.lerp(lookC, Math.min(1, dt * 6));
        camera.position.copy(fs.cp);
        camera.lookAt(fs.cl);
        setFov(base - 4);
        return true;
      },
    });
    sfx("whoosh", 0.5);
  }
  var wantC = null;
  var lookC = null;
  function stopFish() {
    if (!fs) return;
    fs = null;
    held = {};
    pond.g.visible = false;
    if (pond.fish) {
      X.scene.remove(pond.fish);
      pond.fish = null;
    }
    hud("fishHud", "");
    Pl.setMode(null);
    X.player.onGround = true;
    X.cam.yaw = Math.PI;
    if (LY) {
      SPOT = HOME[0];
      BOB = HOME[1];
      WY = HOME[2];
      LY = 0;
      X.scene.add(pond.g);
    }
  }
  /** woanders angeln: Standplatz [x,y,z] mit Blick nach +z, Wasserhöhe, Gruppe des Gebiets */
  Fu.fishAt = function (stand, wy, group) {
    if (fs || !pond || Pl.mode() || Pl.busy()) return;
    LY = wy - HOME[2];
    WY = wy;
    SPOT = stand;
    BOB = [stand[0] + 0.6, wy, stand[2] + 9.6];
    group.add(pond.g);
    startFish();
  };
  function setSt(s) {
    fs.st = s;
    fs.t = 0;
    fs.tap = false;
  }
  function stepFish(dt) {
    var P = X.player.p;
    var o = fs;
    o.t += dt;
    P.set(SPOT[0], SPOT[1], SPOT[2]);
    X.player.v.set(0, 0, 0);
    X.player.onGround = true;
    var clock = X.clock();
    var bx = BOB[0];
    var by = WY;
    var bz = BOB[2];
    var bend = 0;
    var html = "";
    var out = '<button class="btn btn-small btn-red fish-x" data-action="fishStop">✖ Aufhören</button>';
    if (o.st === "cast") {
      var k = Math.min(1, o.t / 0.75);
      bx = SPOT[0] + 1 + (BOB[0] - SPOT[0] - 1) * k;
      bz = SPOT[2] + 5 + (BOB[2] - SPOT[2] - 5) * k;
      by = LY + 6 + (WY - LY - 6) * k * k + Math.sin(k * Math.PI) * 3;
      if (k >= 1) {
        setSt("wait");
        o.need = 1.6 + Math.random() * 3.6;
        o.nib = o.need * (0.35 + Math.random() * 0.3);
        o.f = pickFish();
        sfx("splash", 0.35);
        ring(bx, bz, 8);
      }
      html = '<div class="fun-num">🎣 …</div>';
    } else if (o.st === "wait") {
      by += Math.sin(clock * 2.4) * 0.05;
      if (o.t > o.nib && o.t < o.nib + 0.25) by -= 0.14;
      html = '<div class="fish-tip">Warte, bis der Schwimmer untergeht …</div>';
      if (o.tap && o.t > 0.4) {
        o.tap = false;
        if (o.t < o.need - 0.05) {
          o.need += 0.7;
          html = '<div class="fish-tip">Noch nicht! Geduld …</div>';
          o.nib = o.t + 0.6;
        }
      }
      if (o.t >= o.need) {
        setSt("bite");
        sfx("splash", 0.7);
        sfx("riser", 0.2);
        ring(bx, bz, 14);
        pulse(60);
      }
    } else if (o.st === "bite") {
      by -= 0.5 + Math.sin(o.t * 30) * 0.1;
      bend = 0.35;
      html = '<div class="fish-bite">❗ JETZT TIPPEN ❗</div>';
      if (o.tap) {
        setSt("reel");
        o.zone = 0.5;
        o.zv = 0;
        o.fx = 0.5;
        o.ft = 0.5;
        o.prog = 0.35;
        o.nx = 0;
        o.tick = 0;
      } else if (o.t > 1.7) {
        setSt("cast");
        IM.UI.toast("Weg war er! Beim nächsten Mal schneller tippen.", "info");
      }
    } else if (o.st === "reel") {
      var R = o.f.R;
      var W = [0.3, 0.27, 0.24, 0.21, 0.19][R];
      var sp = [0.35, 0.5, 0.68, 0.85, 1][R];
      o.zv += (holding() ? 1.9 : -1.9) * dt;
      o.zv *= Math.exp(-1.6 * dt);
      o.zone += o.zv * dt;
      if (o.zone < W / 2) {
        o.zone = W / 2;
        o.zv = Math.abs(o.zv) * 0.25;
      }
      if (o.zone > 1 - W / 2) {
        o.zone = 1 - W / 2;
        o.zv = -Math.abs(o.zv) * 0.25;
      }
      o.nx -= dt;
      if (o.nx < 0) {
        o.nx = 0.6 + Math.random() * (1.7 - R * 0.2);
        o.ft = clamp(o.fx + (Math.random() - 0.5) * (0.7 + R * 0.2), 0.06, 0.94);
      }
      o.fx += clamp(o.ft - o.fx, -sp * dt, sp * dt);
      var ok = Math.abs(o.fx - o.zone) < W / 2 + 0.02;
      o.prog = clamp(o.prog + (ok ? 0.34 - R * 0.025 : o.t < 1.2 ? 0 : -0.17) * dt, 0, 1);
      bend = 0.5 + Math.sin(clock * 11) * 0.12;
      bx += Math.sin(clock * 1.7) * 2.4;
      bz -= o.prog * 6;
      by -= 0.35;
      if (Math.random() < dt * 9) ring(bx, bz, 3);
      o.tick -= dt;
      if (ok && o.tick < 0) {
        o.tick = 0.2;
        sfx("reel", 0.4);
      }
      if (!o.bar) {
        html = '<div class="fish-tip">Halten = nach rechts, loslassen = nach links. Bleib auf dem Fisch!</div><div class="fish-bar"><i></i><b>🐟</b></div><div class="fish-prog"><i></i></div>';
      }
      if (o.prog >= 1) {
        caught();
        return;
      }
      if (o.prog <= 0) {
        sfx("sad", 0.4);
        IM.UI.toast("Der Fisch ist entwischt!", "info");
        setSt("cast");
        sfx("whoosh", 0.4);
      }
    } else if (o.st === "show") {
      bx = SPOT[0] + 0.6;
      bz = SPOT[2] + 4;
      by = LY + 3 - Math.min(1, o.t) * 0.4;
      var fi = pond.fish;
      if (fi) {
        var u = Math.min(1, o.t / 0.7);
        fi.position.set(BOB[0] + (SPOT[0] - BOB[0]) * u, LY + 1 + (3.7 - 1) * u + Math.sin(u * Math.PI) * 6, BOB[2] - 6 + (SPOT[2] + 2.1 - BOB[2] + 6) * u);
        fi.rotation.set(0, Math.PI / 2 + clock * 0.7 * (u >= 1 ? 1 : 0), Math.sin(clock * (u < 1 ? 20 : 5)) * 0.18);
        if (u >= 1 && Math.random() < dt * 12) Pl.sparkle(1, fi.position.x + Math.random() * 3 - 1.5, fi.position.y + Math.random() * 2, fi.position.z, o.rc, 2, 0.9);
      }
      html = o.card + '<div class="fish-tip">Tippen = noch mal angeln</div>';
      if (o.tap && o.t > 1.1) {
        X.scene.remove(pond.fish);
        pond.fish = null;
        o.cp = null;
        setSt("cast");
        sfx("whoosh", 0.5);
      }
    }
    if (!fs) return;
    var el = hud("fishHud", html + out);
    if (o.st === "reel" && el) {
      var bar = el.querySelector(".fish-bar");
      if (bar) {
        var w = [0.3, 0.27, 0.24, 0.21, 0.19][o.f.R];
        bar.firstChild.style.left = (o.zone - w / 2) * 100 + "%";
        bar.firstChild.style.width = w * 100 + "%";
        bar.lastChild.style.left = o.fx * 100 + "%";
        bar.classList.toggle("ok", Math.abs(o.fx - o.zone) < w / 2 + 0.02);
        el.querySelector(".fish-prog i").style.width = o.prog * 100 + "%";
      }
    }
    // Rute und Schnur
    var rod = pond.rod;
    rod.position.set(P.x + 0.35, P.y + 3.15, P.z + 1.55);
    var up = o.st === "cast" ? 0.1 + Math.sin(Math.min(1, o.t / 0.5) * Math.PI) * -0.9 : 0;
    rod.rotation.set(0.75 + up - bend * 0.7, 0, -0.08);
    rod.updateMatrixWorld();
    tip.set(0, 6.4, 0).applyMatrix4(rod.matrixWorld);
    pond.bob.position.set(bx, by, bz);
    pond.bob.visible = pond.line.visible = o.st !== "show";
    rod.visible = o.st !== "show";
    var a = pond.line.geometry.attributes.position;
    var sag = o.st === "wait" ? 1.4 : 0.15;
    for (var i = 0; i <= 10; i++) {
      var h = i / 10;
      a.setXYZ(i, tip.x + (bx - tip.x) * h, tip.y + (by + 0.3 - tip.y) * h - Math.sin(h * Math.PI) * sag, tip.z + (bz - tip.z) * h);
    }
    a.needsUpdate = true;
  }
  var tip = null;
  function ring(x, z, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28;
      Pl.puff({ x: x, y: WY + 0.1, z: z, vx: Math.sin(a) * 3, vy: 4 + Math.random() * 5, vz: Math.cos(a) * 3, s: 0.35, s2: 0.15, life: 0.6, c: [0.8, 0.93, 1], a: 0.8, g: 22 });
    }
  }
  function caught() {
    var o = fs;
    var f = o.f;
    var r = E.FISH_R[f.R];
    var d = E.data();
    var q = Math.pow(Math.random(), 1.6);
    var cm = Math.round(f.Cm[0] + (f.Cm[1] - f.Cm[0]) * q);
    var neu = !d.Fish[f.Id];
    var rec = !neu && cm > (d.Best[f.Id] || 0);
    d.Fish[f.Id] = (d.Fish[f.Id] || 0) + 1;
    d.Best[f.Id] = Math.max(d.Best[f.Id] || 0, cm);
    E.count("fish");
    E.xp(r.Xp + (neu ? 15 : 0));
    var cash = E.pay(r.Sec * 0.6 * (neu ? 3 : 1) * (0.7 + q * 0.8));
    if (f.R === 4) G.addGems(3);
    setSt("show");
    var own = E.fishModel(f.Id);
    var fine = IM.Assets.has(own);
    var m = fine ? Pl.model(own) : f.Id === "stiefel" ? null : Pl.model("fish");
    var g = new T.Group();
    if (fine) g.add(m);
    else if (m) {
      m.traverse(function (n) {
        if (n.isMesh) {
          n.material = n.material.clone();
          n.material.color.setHex(f.C);
          if (f.R >= 2 && n.material.emissive) {
            n.material.emissive.setHex(f.C);
            n.material.emissiveIntensity = 0.25;
          }
        }
      });
      g.add(m);
    } else {
      var b = new T.Mesh(new T.BoxGeometry(0.8, 1.5, 0.8), std({ color: 0x5a3a1e }));
      var s = new T.Mesh(new T.BoxGeometry(0.8, 0.6, 1.6), std({ color: 0x4a2e18 }));
      s.position.set(0, -0.6, 0.45);
      g.add(b);
      g.add(s);
    }
    g.scale.setScalar(clamp(0.55 + cm / 130, 0.6, 1.7));
    X.scene.add(g);
    pond.fish = g;
    var c = new T.Color(r.Color);
    o.rc = [c.r, c.g, c.b];
    o.card = '<div class="fish-card" style="--rc:' + r.Color + '"><em>' + r.Name + (neu ? " · NEU!" : rec ? " · REKORD!" : "") + "</em><b>" + f.Icon + " " + f.Name + "</b><span>" + cm + " cm · +" + cash + (f.R === 4 ? " · 💎 3" : "") + "</span></div>";
    sfx("splash", 0.6);
    sfx(f.R >= 2 ? "fanfare" : "coins", 0.6);
    if (f.R >= 3) {
      IM.UI.confetti(f.R === 4 ? 160 : 90);
      if (IM.Net && IM.Net.announce) IM.Net.announce(f.Icon + " " + f.Name + " (" + cm + " cm) geangelt!");
    }
    ring(BOB[0], BOB[2] - 6, 18);
    pulse(40);
  }
  Fu._fish = function () {
    return fs;
  };
  function tickPond(dt, clock) {
    pond.shadow.forEach(function (m, i) {
      var a = clock * (0.16 + i * 0.03) * (i % 2 ? 1 : -1) + i * 1.9;
      var r = 5 + i * 1.3 + Math.sin(clock * 0.4 + i) * 1.4;
      var x = Math.sin(a) * r;
      var z = Math.cos(a) * r;
      if (z < -1 && Math.abs(x) < 3.6) z = -1;
      m.position.set(PO[0] + x, WY + 0.03, PO[1] + z);
      m.rotation.y = a + (i % 2 ? Math.PI / 2 : -Math.PI / 2);
    });
    // Planschen
    var P = X.player.p;
    if (!Pl.mode() && P.y < 0.5 && X.player.speed > 0.3 && Math.hypot(P.x - PO[0], P.z - PO[1]) < PR && Math.random() < dt * 14) ring(P.x, P.z, 2);
  }
  Pl.place({
    id: "fish",
    icon: "🎣",
    name: "Angelsee",
    text: "20 Fischarten – je nach Tageszeit und Wetter",
    x: PO[0],
    z: PO[1] - PR,
    tz: -4,
    build: function (x) {
      X = x;
      T = X.THREE;
      wantC = new T.Vector3();
      lookC = new T.Vector3();
      tip = new T.Vector3();
      buildPond();
      IM.UI.ACTIONS.fishStop = stopFish;
      IM.UI.ACTIONS.funHint = function () {
        if (!ch) return;
        ch.want = true;
        IM.UI.toast("🐔 Folge dem Pfeil und berühre das Goldhuhn 3-mal!", "gold");
      };
    },
    tick: tickPond,
    prompt: function (p) {
      var d = Math.hypot(p.x - SPOT[0], p.z - SPOT[2]);
      return p.y > 0.5 && d < 5.5 ? { id: "fish", action: "Angeln", object: "🎣 Angelsee", hold: 0, x: SPOT[0], y: 6.5, z: SPOT[2] + 2, d: d - 2, run: startFish } : null;
    },
  });

  // ==================================================================
  // 2. Kletterturm
  // ==================================================================
  var OB = IM.Scenery.SPOTS.obby;
  var STEPS = 22;
  var RISE = 2.7;
  var CP = 11;
  var plats = [];
  var ob = null;
  var trophy = null;
  var beam = null;
  function buildObby() {
    var mg = new IM.Models.Merger();
    var H = STEPS * RISE + 1.2;
    var i;
    // Felsnadel aus vielen Schichten
    var n = 20;
    for (i = 0; i < n; i++) {
      var y0 = (i / n) * H;
      var r = 7.2 - (i / n) * 2.4 + (rnd(i, 11) - 0.5) * 1.5;
      mg.asset(i % 2 ? "rock" : "rock2", OB[0] + (rnd(i, 14) - 0.5) * 1.6, y0 + 0.4, OB[1] + (rnd(i, 15) - 0.5) * 1.6, undefined, i * 1.9, r * 0.86);
      if (i % 3 === 1) mg.add("ball", OB[0] + Math.sin(i * 2.3) * r * 0.95, y0 + 3.3, OB[1] + Math.cos(i * 2.3) * r * 0.95, 4.2, 0.9, 4.2, 0x5cb040);
      mg.add("cyl", OB[0] + (rnd(i, 12) - 0.5) * 0.8, y0 + H / n / 2, OB[1] + (rnd(i, 13) - 0.5) * 0.8, r * 1.2, H / n + 0.25, r * 1.2, [0x9a8f86, 0x877c76, 0xa89c8e, 0x7c7270][i % 4], 0, i * 0.9, 0);
    }
    if (IM.Assets)
      for (i = 0; i < 9; i++) {
        var a = i * 2.2;
        mg.asset("crystal", OB[0] + Math.sin(a) * 6.4, 2 + i * 6, OB[1] + Math.cos(a) * 6.4, [0xff6ad8, 0x5ad8ff, 0xffd24a][i % 3], a, 1.5);
      }
    IM.World.addSolid(OB[0] - 4.6, 0, OB[1] - 4.6, OB[0] + 4.6, H, OB[1] + 4.6, { noRay: true });
    // Gipfel
    mg.add("cyl", OB[0], H + 0.1, OB[1], 15, 0.9, 15, 0x6ac24a);
    mg.add("cyl", OB[0], H - 0.6, OB[1], 13.6, 0.9, 13.6, 0x8a5a30);
    IM.World.addSolid(OB[0] - 6.2, H - 0.9, OB[1] - 6.2, OB[0] + 6.2, H + 0.55, OB[1] + 6.2, { noRay: true });
    var COL = [0xff5a5a, 0xffa02e, 0xffd83a, 0x5ad05a, 0x3ab0f0, 0xa06af0, 0xff7ac0];
    for (i = 0; i < STEPS; i++) {
      var an = i * 0.62 + 0.2;
      var rr = i === CP ? 14.5 : 14 + Math.sin(i * 1.9) * 1.6;
      var o = { i: i, x: OB[0] + Math.sin(an) * rr, z: OB[1] + Math.cos(an) * rr, y: 1.2 + i * RISE, r: i === CP ? 4.4 : i > 17 ? 2.1 : 2.7, kind: i === 5 || i === 13 || i === 17 ? "move" : i === 8 || i === 9 || i === 15 || i === 16 ? "drop" : i === CP ? "cp" : "", t: 0, off: 0 };
      var hex = COL[i % 7];
      if (o.kind === "move" || o.kind === "drop") {
        var pm = new IM.Models.Merger();
        if (o.kind === "move") {
          pm.add("cyl", 0, -0.4, 0, o.r * 2, 0.8, o.r * 2, 0x3ad8e8);
          pm.add("cyl", 0, 0.04, 0, o.r * 1.3, 0.08, o.r * 1.3, 0xffffff);
        } else {
          pm.add("cyl", 0, -0.3, 0, o.r * 2, 0.6, o.r * 2, 0xb98a5a);
          pm.add("box", 0, 0.03, 0, o.r * 1.5, 0.08, 0.2, 0x5a3a1e, 0, 0.6, 0);
          pm.add("box", 0.3, 0.03, 0.2, 0.2, 0.08, o.r * 1.3, 0x5a3a1e, 0, 0.3, 0);
        }
        o.g = pm.build(X.Q >= 1);
        o.g.position.set(o.x, o.y, o.z);
        X.scene.add(o.g);
      } else {
        mg.add("cyl", o.x, o.y - 0.4, o.z, o.r * 2, 0.8, o.r * 2, o.kind === "cp" ? 0xffffff : hex);
        mg.add("cyl", o.x, o.y - 1, o.z, o.r * 1.4, 0.6, o.r * 1.4, 0x6a4a2a);
        if (o.kind === "cp") mg.add("cyl", o.x, o.y + 0.03, o.z, o.r * 1.7, 0.08, o.r * 1.7, 0x5aff8a);
      }
      var h = o.r * 0.86;
      o.h = h;
      o.s = IM.World.addSolid(o.x - h, o.y - 0.9, o.z - h, o.x + h, o.y, o.z + h, { noRay: true });
      plats.push(o);
    }
    X.scene.add(mg.build(X.Q >= 1));
    // Drehbalken auf der Zwischenstation
    var c = plats[CP];
    beam = new T.Mesh(new T.BoxGeometry(8.4, 0.7, 0.7), std({ color: 0xff4a4a }));
    beam.position.set(c.x, c.y + 0.75, c.z);
    beam.castShadow = X.Q >= 1;
    X.scene.add(beam);
    trophy = Pl.model("nugget");
    trophy.scale.setScalar(2.4);
    trophy.position.set(OB[0], H + 2.4, OB[1]);
    X.scene.add(trophy);
    ob = { H: H + 0.55, on: false, t: 0, best: 0, cp: false, ground: 0, done: 0, near: false };
  }
  function tickObby(dt, clock) {
    var pl = X.player;
    var P = pl.p;
    trophy.rotation.y = clock;
    trophy.position.y = ob.H + 2.2 + Math.sin(clock * 2) * 0.3;
    var close = Math.hypot(P.x - OB[0], P.z - OB[1]) < 40;
    plats.forEach(function (o) {
      if (!o.kind || o.kind === "cp") return;
      var on = close && pl.onGround && Math.abs(P.y - o.s.y1) < 0.25 && P.x > o.s.x0 - 0.9 && P.x < o.s.x1 + 0.9 && P.z > o.s.z0 - 0.9 && P.z < o.s.z1 + 0.9;
      if (o.kind === "move") {
        var nx = Math.sin(clock * 0.9 + o.i) * 3.2;
        var dx = nx - o.off;
        o.off = nx;
        o.s.x0 += dx;
        o.s.x1 += dx;
        o.g.position.x = o.x + nx;
        if (on) P.x += dx;
      } else {
        if (on && !o.t) {
          o.t = 0.001;
          sfx("tick", 0.4);
        }
        if (o.t) {
          o.t += dt;
          var fall = o.t > 0.75;
          o.g.position.set(o.x + (fall ? 0 : Math.sin(o.t * 60) * 0.08), o.y - (fall ? Math.pow(o.t - 0.75, 2) * 40 : 0), o.z);
          if (fall && !o.gone) {
            o.gone = true;
            o.s.y0 = o.s.y1 = -50;
            Pl.dust(6, o.x, o.y - 0.5, o.z, 5, 1);
          }
          o.g.visible = o.t < 1.6;
          if (o.t > 3.4) {
            o.t = 0;
            o.gone = false;
            o.s.y1 = o.y;
            o.s.y0 = o.y - 0.9;
            o.g.visible = true;
            o.g.position.set(o.x, o.y, o.z);
          }
        }
      }
    });
    beam.rotation.y = clock * 1.25;
    if (close && !Pl.busy() && !Pl.mode()) {
      var c = plats[CP];
      var bx = P.x - c.x;
      var bz = P.z - c.z;
      var bd = Math.hypot(bx, bz);
      if (bd < 4.2 && bd > 0.5 && P.y > c.y - 0.3 && P.y < c.y + 1.1) {
        var side = Math.abs(bx * Math.sin(beam.rotation.y) + bz * Math.cos(beam.rotation.y));
        if (side < 0.9 && !(ob.hit > 0)) {
          ob.hit = 0.6;
          var wx = bz / bd;
          var wz = -bx / bd;
          pl.v.set(wx * 16 + (bx / bd) * 6, 24, wz * 16 + (bz / bd) * 6);
          pl.onGround = false;
          sfx("punch", 0.6);
          X.cam.shake = 0.4;
        }
      }
      if (ob.hit > 0) ob.hit -= dt;
    }
    ob.done = Math.max(0, ob.done - dt);
    // Zeit läuft ab der ersten Platte
    var here = -1;
    if (close && pl.onGround && !pl.climbing)
      plats.forEach(function (o) {
        if (Math.abs(P.y - o.s.y1) < 0.3 && Math.abs(P.x - (o.s.x0 + o.s.x1) / 2) < o.h + 0.9 && Math.abs(P.z - (o.s.z0 + o.s.z1) / 2) < o.h + 0.9) here = o.i;
      });
    if (!ob.on && here === 0 && !Pl.busy()) {
      ob.on = true;
      ob.t = 0;
      ob.max = 0;
      ob.cp = false;
      ob.ground = 0;
      if (Pl.mounted()) Pl.dismount(true);
      sfx("go", 0.4);
      if (!Pl.seen("obby")) {
        Pl.note("obby");
        IM.UI.toast("🧗 Spring bis nach ganz oben! Braune Platten fallen herunter.", "gold");
      }
    }
    if (!ob.on) {
      hud("obbyHud", "");
      return;
    }
    ob.t += dt;
    if (here > ob.max) {
      ob.max = here;
      if (here >= CP && !ob.cp) {
        ob.cp = true;
        E.banner("🚩 Zwischenstation!", "Wenn du fällst, kommst du hierher zurück");
      }
    }
    ob.ground = P.y < 0.6 ? ob.ground + dt : 0;
    if (Pl.mounted()) Pl.dismount(true);
    if (Pl.busy() || !close || ob.ground > (ob.cp ? 25 : 6) || ob.t > 900) {
      ob.on = false;
      hud("obbyHud", "");
      return;
    }
    hud("obbyHud", '<div class="fun-num">⏱ ' + ob.t.toFixed(1).replace(".", ",") + " <em>" + Math.min(ob.max + 1, STEPS) + "/" + STEPS + "</em></div>");
    if (P.y > ob.H - 0.4 && pl.onGround && Math.hypot(P.x - OB[0], P.z - OB[1]) < 4) {
      ob.on = false;
      hud("obbyHud", "");
      var d = E.data();
      var t = Math.round(ob.t * 10) / 10;
      var rec = !d.ObbyBest || t < d.ObbyBest;
      if (rec) d.ObbyBest = Math.max(5.1, t);
      E.count("obby");
      var m = Pl.fair("obby", 180);
      E.xp(m < 1 ? 8 : 25);
      var cash = E.pay((t < 45 ? 300 : t < 90 ? 220 : 160) * m);
      IM.UI.banner("🏆 Gipfel erreicht!", ("Zeit: " + t.toFixed(1) + " s").replace(".", ",") + (rec ? " – Bestzeit!" : "") + "  +" + cash);
      IM.UI.confetti(120);
      sfx("fanfare", 0.8);
      Pl.sparkle(40, OB[0], ob.H + 3, OB[1], [1, 0.85, 0.3], 18, 1.4);
      if (IM.Vfx && IM.Vfx.firework) for (var i = 0; i < 4; i++) IM.Vfx.later(i * 0.35, fw(i));
      IM.UI.toast(IM.UI.touch ? "🪂 Und jetzt: springen und ⤒ gedrückt halten – gleite hinunter!" : "🪂 Und jetzt: springen und Leertaste halten – gleite hinunter!", "gold");
    }
  }
  function fw(i) {
    return function () {
      IM.Vfx.firework(OB[0] + Math.sin(i * 2) * 14, ob.H + 12 + i * 2, OB[1] + Math.cos(i * 2) * 14, [0xff5a5a, 0xffd83a, 0x5ad8ff, 0xff7ac0][i % 4]);
    };
  }
  Fu._obby = function () {
    return { ob: ob, plats: plats };
  };
  Pl.place({
    id: "obby",
    icon: "🧗",
    name: "Kletterturm",
    text: "Spring bis zum Gipfel – auf Zeit!",
    x: OB[0] + 6,
    z: OB[1] + 18,
    ly: 8,
    build: buildObby,
    tick: tickObby,
    prompt: function (p) {
      if (!ob || !ob.on || !ob.cp || p.y > 1) return null;
      return { id: "obbyCp", action: "Zur Zwischenstation", object: "🚩", hold: 0, x: p.x, y: 6, z: p.z, d: 1, run: function () {
        var c = plats[CP];
        IM.World.debug.teleport(c.x, c.y + 0.1, c.z);
        ob.ground = 0;
        ob.hit = 1.5;
        sfx("whoosh", 0.5);
      } };
    },
  });

  // ==================================================================
  // 3. Goldhuhn: alle 15 Minuten, für alle gleichzeitig
  // ==================================================================
  var CH_PERIOD = 900;
  var CH_OFF = 600;
  var CH_OPEN = 75;
  var chForce = 0;
  var ch = null;
  // Rundweg über Wiesen und Plaza (auf freie Bahn geprüft)
  var ROUTE = [[10,38], [77,43], [98,44], [114,66], [105,99], [81,134], [82,120], [29,149], [9,157], [-1,162], [-24,142], [-34,104], [-74,97], [-81,90], [-82,44], [-81,61], [-59,31], [-6,34], [-1,53], [15,44]];
  Fu.ROUTE = ROUTE;
  function now() {
    return Date.now() / 1000;
  }
  function chInfo() {
    var t = now();
    if (chForce && t - chForce < CH_OPEN) return { slot: Math.floor(chForce) + 9e8, t: t - chForce };
    var s = Math.floor((t - CH_OFF) / CH_PERIOD);
    return { slot: s, t: t - CH_OFF - s * CH_PERIOD };
  }
  function chSpline(u) {
    var n = ROUTE.length;
    var i = Math.floor(u) % n;
    if (i < 0) i += n;
    var f = u - Math.floor(u);
    var p = [ROUTE[(i - 1 + n) % n], ROUTE[i], ROUTE[(i + 1) % n], ROUTE[(i + 2) % n]];
    function c(k) {
      var a = p[0][k], b = p[1][k], c1 = p[2][k], d = p[3][k];
      return 0.5 * (2 * b + (c1 - a) * f + (2 * a - 5 * b + 4 * c1 - d) * f * f + (3 * b - a - 3 * c1 + d) * f * f * f);
    }
    return [c(0), c(1)];
  }
  Fu._route = chSpline;
  function tickChicken(dt, clock) {
    var m = chInfo();
    var on = m.t < CH_OPEN && !(ch && ch.done === m.slot) && !IM.Progress.inTutorial();
    if (!on) {
      if (ch && ch.g) {
        X.dynGroup.remove(ch.g.g);
        X.removeLabel(ch.lb);
        if (ch.done !== m.slot) Pl.dust(8, ch.g.g.position.x, 0, ch.g.g.position.z, 5, 1.4);
        ch.g = null;
      }
      return;
    }
    if (!ch || ch.slot !== m.slot || !ch.g) {
      ch = { slot: m.slot, g: Pl.makeMount("chick"), hits: 0, dash: 0, off: 0, cd: 0, snd: 1, done: 0, joy: 0 };
      ch.g.g.scale.setScalar(0.62);
      X.dynGroup.add(ch.g.g);
      ch.lb = X.addLabel("wl-npc wl-place", '<div class="wl-t">🐔 Goldhuhn</div>', 0, 5, 0, 260);
    }
    // läuft, bleibt stehen, läuft …: Weg = Integral aus Tempo
    var t = m.t;
    var u = rnd(m.slot, 3) * ROUTE.length + t * 0.36 + Math.sin(t * 0.9) * 0.3;
    var sp = 0.36 + Math.cos(t * 0.9) * 0.27;
    if (ch.dash > 0) {
      var st = Math.min(ch.dash, dt * 1.7);
      ch.dash -= st;
      ch.off += st;
      sp = 1.7;
    }
    u += ch.off;
    var a = chSpline(u);
    var b = chSpline(u + 0.05);
    var g = ch.g.g;
    g.position.set(a[0], ch.dash > 0 ? Math.abs(Math.sin(ch.dash * 7)) * 2.5 : 0, a[1]);
    g.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    Pl.animMount(ch.g, dt, sp * 4, ch.dash > 0, clock);
    if (Math.random() < dt * 16) Pl.sparkle(1, a[0], 1.5 + Math.random() * 2, a[1], [1, 0.82, 0.25], 3, 0.8);
    ch.lb.pos.set(a[0], 5.4, a[1]);
    ch.snd -= dt;
    var P = X.player.p;
    var d = Math.hypot(P.x - a[0], P.z - a[1]);
    if (ch.snd < 0 && d < 60) {
      ch.snd = 1.4 + Math.random() * 1.6;
      sfx("cluck", clamp(0.7 - d / 90, 0.08, 0.6));
    }
    ch.cd -= dt;
    if (ch.cd < 0 && d < 3.6 && P.y < 5 && !Pl.busy() && !Pl.mode()) {
      ch.hits++;
      ch.cd = 1;
      ch.dash = 1.5;
      sfx("cluck", 0.8);
      sfx("coins", 0.6);
      pulse(30);
      for (var i = 0; i < 14; i++) Pl.puff({ x: a[0], y: 2.4, z: a[1], vx: (Math.random() - 0.5) * 12, vy: 4 + Math.random() * 6, vz: (Math.random() - 0.5) * 12, s: 0.7, s2: 0.5, life: 1.2, c: i % 2 ? [1, 0.95, 0.8] : [1, 0.8, 0.2], a: 0.95, g: 7, drag: 2 });
      if (ch.hits >= 3) {
        ch.done = m.slot;
        E.count("chicken");
        E.xp(20);
        var cash = E.pay(240);
        IM.UI.banner("🐔 Goldhuhn gefangen!", "+" + cash + " · 🎫 +20");
        IM.UI.confetti(90);
        sfx("fanfare", 0.7);
        Pl.sparkle(30, a[0], 2, a[1], [1, 0.85, 0.3], 14, 1.3);
      } else {
        E.pay(20);
        IM.UI.toast("🐔 Erwischt! Noch " + (3 - ch.hits) + "-mal berühren!", "gold");
      }
    }
  }
  Fu.chicken = function () {
    chForce = now();
    return [true, "🐔 Goldhuhn läuft los!"];
  };
  /** kleine Anzeige oben (nur wenn sonst nichts los ist) */
  Fu.chip = function () {
    if (!X) return "";
    var m = chInfo();
    if (ch && ch.g && m.t < CH_OPEN) return '<button class="chip chip-boss chip-meteor" data-action="funHint" data-arg="chicken">🐔 Goldhuhn! ' + (ch.hits ? ch.hits + "/3 · " : "") + "Fang es! · " + Math.ceil(CH_OPEN - m.t) + "s</button>";
    return "";
  };
  Fu.guide = function () {
    return ch && ch.g && ch.want ? { x: ch.g.g.position.x, y: 3, z: ch.g.g.position.z } : null;
  };

  // ==================================================================
  // 4. Nachtgeister
  // ==================================================================
  var GN = 5;
  var ghosts = [];
  var ghGot = {};
  var ghNight = 0;
  function freeSpot(seed, k, r0) {
    for (var i = 0; i < 40; i++) {
      var x = -170 + rnd(seed, k * 41 + i) * 340;
      var z = -120 + rnd(seed, k * 41 + i + 977) * 350;
      if (Math.hypot(x - PO[0], z - PO[1]) < 20 || Math.hypot(x - OB[0], z - OB[1]) < 26 || Math.hypot(x - IM.Scenery.ARENA[0], z - IM.Scenery.ARENA[1]) < 50) continue;
      if (Math.abs(z - 80) < 24 || (Math.abs(x) < 52 && z < 24 && z > -60)) continue; // Boulevard, Grube
      var bad = false;
      for (var q = 0; q < 9 && !bad; q++) bad = X.blocked(x + ((q % 3) - 1) * r0, 1.2, z + (Math.floor(q / 3) - 1) * r0);
      if (!bad) return [x, z];
    }
    return [20, 60];
  }
  function tickGhosts(dt, clock) {
    var night = IM.Sky && IM.Sky.isNight() && !Pl.busy();
    var id = Math.floor((now() + 360) / 720) + (IM.Sky && IM.Sky.time !== null && IM.Sky.time !== undefined ? 0.5 : 0);
    if (night && ghNight !== id) {
      ghNight = id;
      ghGot = {};
      ghosts.forEach(function (g) {
        X.dynGroup.remove(g.g);
      });
      ghosts = [];
      for (var i = 0; i < GN; i++) {
        var s = freeSpot(id * 2, i, 3);
        var g = Pl.model("ghost");
        var mats = [];
        g.traverse(function (n) {
          if (!n.isMesh) return;
          n.material = n.material.clone();
          n.material.transparent = true;
          n.material.depthWrite = false;
          if (n.material.emissive) {
            n.material.emissive.setHex(0x8ad0ff);
            n.material.emissiveIntensity = 0.55;
          }
          n.castShadow = false;
          mats.push(n.material);
        });
        X.dynGroup.add(g);
        ghosts.push({ g: g, m: mats, x: s[0], z: s[1], k: i, a: 0, out: 0 });
      }
      if (!IM.Progress.inTutorial() && !Pl.seen("ghost")) {
        Pl.note("ghost");
        IM.UI.news("👻 Nachts spuken 5 Geister über die Wiesen – lauf hinein und fang sie!", "gold");
      }
    }
    var P = X.player.p;
    ghosts.forEach(function (o) {
      var show = night && !ghGot[o.k];
      o.a += ((show ? 1 : 0) - o.a) * Math.min(1, dt * 2);
      o.g.visible = o.a > 0.03;
      if (!o.g.visible) return;
      var t = clock * 0.5 + o.k * 2;
      var x = o.x + Math.sin(t) * 5;
      var z = o.z + Math.cos(t * 0.8) * 5;
      if (o.out > 0) {
        o.out -= dt;
        o.g.position.y += dt * 9;
        o.g.rotation.y += dt * 14;
      } else {
        o.g.position.set(x, 1 + Math.sin(clock * 1.8 + o.k) * 0.5, z);
        o.g.rotation.y = Math.atan2(P.x - x, P.z - z);
      }
      o.m.forEach(function (m) {
        m.opacity = o.a * 0.72;
      });
      if (Math.random() < dt * 5) Pl.puff({ x: x + Math.random() * 2 - 1, y: 1 + Math.random() * 3, z: z + Math.random() * 2 - 1, vy: 1, s: 0.8, s2: 0.2, life: 1, c: [0.4, 0.75, 1], add: true, kind: 1 });
      if (show && o.a > 0.5 && Math.hypot(P.x - x, P.z - z) < 3.4 && P.y < 6 && !Pl.mode()) {
        ghGot[o.k] = 1;
        o.out = 1.4;
        E.count("ghost");
        E.xp(6);
        var n = Object.keys(ghGot).length;
        var cash = E.pay(n === GN ? 150 : 40);
        sfx("ghost", 0.8);
        Pl.sparkle(20, x, 3, z, [0.5, 0.85, 1], 11, 1.2);
        IM.UI.toast("👻 " + (n === GN ? "Alle 5 Geister gefangen! " : "Geist " + n + " von " + GN + "! ") + "+" + cash, "gold");
      }
    });
  }
  Fu.ghostReset = function () {
    ghNight = -1;
    IM.Sky.time = 0.9;
    return [true, "👻 Geisterstunde!"];
  };

  // ==================================================================
  // 5. Goldnuggets des Tages
  // ==================================================================
  var NN = 12;
  var nug = null;
  function dayNum() {
    var p = E.today().split("-");
    return +p[0] * 400 + +p[1] * 32 + +p[2];
  }
  function buildNuggets() {
    if (nug)
      nug.forEach(function (o) {
        X.scene.remove(o.g);
      });
    nug = [];
    var d = E.data();
    if (d.NugDay !== E.today()) {
      d.NugDay = E.today();
      d.Nug = [];
    }
    for (var i = 0; i < NN; i++) {
      if (d.Nug.indexOf(i) >= 0) continue;
      var s = freeSpot(dayNum() + 7, i + 20, 1.6);
      var g = Pl.model("nugget");
      g.scale.setScalar(0.85);
      g.position.set(s[0], 1.2, s[1]);
      X.scene.add(g);
      nug.push({ g: g, i: i, x: s[0], z: s[1], day: d.NugDay });
    }
  }
  var nT = 0;
  function tickNuggets(dt, clock) {
    nT -= dt;
    if (!nug || (nT < 0 && E.data().NugDay !== E.today())) buildNuggets();
    if (nT < 0) nT = 5;
    var P = X.player.p;
    for (var k = 0; k < nug.length; k++) {
      var o = nug[k];
      o.g.rotation.y = clock * 1.6 + o.i;
      o.g.position.y = 1.3 + Math.sin(clock * 2.4 + o.i) * 0.25;
      var d = Math.hypot(P.x - o.x, P.z - o.z);
      if (d < 70 && Math.random() < dt * 2.2) Pl.puff({ x: o.x + Math.random() * 2 - 1, y: 1 + Math.random() * 2.4, z: o.z + Math.random() * 2 - 1, vy: 1.6, s: 1.1, s2: 0.2, life: 0.9, c: [1, 0.85, 0.35], add: true, kind: 1 });
      if (d < 3 && P.y < 5 && !Pl.mode() && !Pl.busy()) {
        X.scene.remove(o.g);
        nug.splice(k, 1);
        var da = E.data();
        da.Nug.push(o.i);
        E.count("nugget");
        E.xp(8);
        var n = da.Nug.length;
        var cash = E.pay(60);
        sfx("coins", 0.7);
        Pl.sparkle(16, o.x, 1.6, o.z, [1, 0.85, 0.3], 10, 1.1);
        if (n >= NN) {
          IM.UI.banner("✨ Alle 12 Nuggets!", E.give({ gems: 2, spin: 2 }) + " · Morgen gibt es neue!");
          IM.UI.confetti(120);
          sfx("fanfare", 0.7);
        } else IM.UI.toast("✨ Goldnugget " + n + " von " + NN + " (heute)! +" + cash, "gold");
        G.save();
        break;
      }
    }
  }
  Fu.nugReset = function () {
    E.data().Nug = [];
    nug && buildNuggets();
    return [true, "✨ 12 neue Nuggets versteckt"];
  };
  Fu._nug = function () {
    return nug;
  };
  Fu._ghosts = function () {
    return ghosts;
  };
  Fu._chick = function () {
    return ch;
  };
  Fu.forceFish = function (id) {
    forceFish = E.FISH.filter(function (f) {
      return f.Id === id;
    })[0] || null;
    return forceFish ? [true, "Nächster Fisch: " + forceFish.Icon + " " + forceFish.Name] : [false, "Fisch unbekannt"];
  };
  // läuft überall, darum an den See gehängt
  var tp = tickPond;
  Pl.places().filter(function (p) {
    return p.id === "fish";
  })[0].tick = function (dt, clock) {
    tp(dt, clock);
    tickChicken(dt, clock);
    tickGhosts(dt, clock);
    tickNuggets(dt, clock);
  };
  IM.Fun.ready = true;
})(typeof window !== "undefined" ? window : globalThis);
