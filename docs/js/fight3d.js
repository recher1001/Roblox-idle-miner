/*
  Idle Miner – Arena-Duelle in 3D
  ===============================
  Kämpfe in der Arena: gegen die Manager-Liga (Bots), gegen die eigenen
  Manager, gegen die Trainingspuppe oder live gegen andere Spieler.

  Die Regeln (Treffer, Kombos, Kräfte, Abklingzeiten, Bot-KI) stehen in
  combat.js. Hier: Steuerung, Kamera, Figuren, Effekte, Anzeige, Menü und
  die Duell-Nachrichten fürs Netz.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Ft = {};
  IM.Fight = Ft;
  var doc = root.document;

  var W, U, G, Cb, Mdl, S, F, Au;
  var THREE = null;
  var X = null; // Innenleben der 3D-Welt (world3d.js)
  var A = null; // Arena
  var st = null; // laufendes Duell
  var hud = null;
  var npc = null;
  var lastCfg = null;
  var tab = "";
  var ready = false;

  var ANIMS = ["idle", "walk", "m1", "cast", "block", "air", "dash", "stun", "frozen", "ko"];
  var TIME_BOT = 90;
  var TIME_PVP = 120;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function angDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function $(id) {
    return doc.getElementById(id);
  }
  function esc(s) {
    return U.h.esc(s);
  }
  function now() {
    return Date.now() / 1000;
  }
  function libs() {
    W = IM.World;
    U = IM.UI;
    G = IM.Game;
    Cb = IM.Combat;
    Mdl = IM.Models;
    S = IM.Scenery;
    F = IM.Formulas;
    Au = IM.Audio;
  }
  function hexCss(c) {
    return "#" + ("000000" + (c >>> 0).toString(16)).slice(-6);
  }
  // alte Ton-Namen -> neue Klänge (audio.js)
  var SND = { fHit: ["punch", 0.8], fHitBig: ["heavy", 1], fWhoosh: ["whoosh", 0.6], fCast: ["charge", 0.35], fBoom: ["boom", 1], fZap: ["thunder", 0.55], fBlock: ["block", 0.8], fBreak: ["shatter", 0.9], fDash: ["whoosh", 0.8], fCount: ["count", 1], fGo: ["go", 1], fKo: ["gong", 1], fIce: ["ice", 0.7] };
  function sfx(name, vol) {
    if (Au) Au.sfx(name, vol);
  }
  function play(name) {
    if (Au && SND[name]) Au.sfx(SND[name][0], SND[name][1]);
    else if (U && U.play) U.play(name);
  }

  // ------------------------------------------------------------------
  // Töne (kurz, ohne Dateien)
  // ------------------------------------------------------------------
  function addSounds() {
    if (!U.SOUNDS) return;
    var S2 = U.SOUNDS;
    S2.fHit = [[220, 0.05, "square", 0.05], [110, 0.07, "sawtooth", 0.05]];
    S2.fHitBig = [[160, 0.07, "square", 0.07], [70, 0.16, "sawtooth", 0.07]];
    S2.fWhoosh = [[520, 0.04, "triangle", 0.025], [380, 0.05, "triangle", 0.02]];
    S2.fCast = [[440, 0.06, "sine", 0.05], [660, 0.08, "sine", 0.05]];
    S2.fBoom = [[90, 0.18, "sawtooth", 0.08], [55, 0.3, "square", 0.06]];
    S2.fZap = [[1400, 0.03, "square", 0.04], [900, 0.05, "sawtooth", 0.05], [1600, 0.04, "square", 0.03]];
    S2.fBlock = [[900, 0.04, "square", 0.04], [700, 0.05, "triangle", 0.04]];
    S2.fBreak = [[300, 0.08, "sawtooth", 0.07], [150, 0.18, "sawtooth", 0.07]];
    S2.fDash = [[300, 0.05, "triangle", 0.04], [600, 0.05, "triangle", 0.03]];
    S2.fCount = [[660, 0.1, "square", 0.05]];
    S2.fGo = [[880, 0.08, "square", 0.06], [1320, 0.2, "square", 0.06]];
    S2.fKo = [[392, 0.15, "sawtooth", 0.08], [262, 0.2, "sawtooth", 0.08], [131, 0.4, "sawtooth", 0.08]];
    S2.fWin = [[523, 0.1, "triangle", 0.09], [659, 0.1, "triangle", 0.09], [784, 0.1, "triangle", 0.09], [1047, 0.3, "triangle", 0.09]];
    S2.fLose = [[392, 0.18, "sine", 0.07], [330, 0.18, "sine", 0.07], [262, 0.35, "sine", 0.07]];
    S2.fIce = [[1800, 0.04, "sine", 0.04], [2400, 0.08, "sine", 0.03]];
  }

  // ------------------------------------------------------------------
  // Gemeinsame Formen und Materialien für Effekte
  // ------------------------------------------------------------------
  var GEO = null;
  function geos() {
    if (GEO) return GEO;
    function sh(g) {
      g.userData.shared = true;
      return g;
    }
    GEO = {
      sphere: sh(new THREE.SphereGeometry(1, 20, 14)),
      ico: sh(new THREE.IcosahedronGeometry(1, 1)),
      ring: sh(new THREE.RingGeometry(0.84, 1, 56)),
      thinRing: sh(new THREE.RingGeometry(0.95, 1, 56)),
      disc: sh(new THREE.CircleGeometry(1, 48)),
      arc: sh(new THREE.TorusGeometry(2.7, 0.2, 6, 28, Math.PI * 0.95)),
      arcCore: sh(new THREE.TorusGeometry(2.7, 0.08, 4, 28, Math.PI * 0.95)),
      cyl: sh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true)),
      cylSolid: sh(new THREE.CylinderGeometry(1, 1, 1, 16)),
      cone: sh(new THREE.ConeGeometry(1, 1, 24, 1, true)),
      box: sh(new THREE.BoxGeometry(1, 1, 1)),
      octa: sh(new THREE.OctahedronGeometry(1, 0)),
      dodeca: sh(new THREE.DodecahedronGeometry(1, 0)),
      torus: sh(new THREE.TorusGeometry(1, 0.12, 8, 40)),
    };
    return GEO;
  }
  function glowMat(color, opacity, boost) {
    var m = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    if (boost) m.color.multiplyScalar(boost);
    return m;
  }
  function flatMat(color, opacity) {
    return new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, side: THREE.DoubleSide });
  }
  function solidMat(color, opts) {
    opts = opts || {};
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: opts.rough === undefined ? 0.5 : opts.rough, metalness: opts.metal || 0, emissive: opts.emissive || 0x000000, transparent: !!opts.opacity, opacity: opts.opacity || 1 });
    if (opts.emissive && opts.ei) m.emissiveIntensity = opts.ei;
    return m;
  }
  function mesh(geo, mat) {
    var m = new THREE.Mesh(geo, mat);
    m.userData.fxMat = true;
    return m;
  }
  function disposeObj(o) {
    if (!o) return;
    o.traverse(function (c) {
      if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
      if (c.material && c.userData.fxMat) {
        if (Array.isArray(c.material)) c.material.forEach(function (m) { m.dispose(); });
        else c.material.dispose();
      }
    });
  }

  // ------------------------------------------------------------------
  // Effekt-Liste
  // ------------------------------------------------------------------
  var fx = [];
  function addFx(obj, life, upd) {
    if (obj) X.scene.add(obj);
    var e = { o: obj, t: 0, life: life, upd: upd || null, dead: false };
    fx.push(e);
    return e;
  }
  function killFx(e) {
    if (e) e.dead = true;
  }
  function updateFx(dt) {
    var keep = [];
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      e.t += dt;
      var k = e.life > 0 ? e.t / e.life : 0;
      if (e.dead || (e.life > 0 && k >= 1)) {
        if (e.o) {
          X.scene.remove(e.o);
          disposeObj(e.o);
        }
        if (e.end) e.end();
        continue;
      }
      if (e.upd) {
        try {
          e.upd(e, k, dt);
        } catch (err) {
          e.dead = true;
        }
      }
      keep.push(e);
    }
    fx = keep;
  }
  function clearFx() {
    fx.forEach(function (e) {
      if (e.o) {
        X.scene.remove(e.o);
        disposeObj(e.o);
      }
    });
    fx = [];
  }
  function fade(e, k, from) {
    var a = (from === undefined ? 1 : from) * (1 - k);
    e.o.traverse(function (c) {
      if (c.material && c.userData.fxMat) c.material.opacity = a * (c.userData.baseOp === undefined ? 1 : c.userData.baseOp);
    });
  }
  function hiQ() {
    return X && X.Q >= 1;
  }
  function sparks(x, y, z, n, color, o) {
    o = o || {};
    if (!W.emit) return;
    W.emit("spark", x, y, z, n, { color: color, speed: o.speed || 12, up: o.up === undefined ? 6 : o.up, life: o.life || 0.4, size: o.size || 0.32, gravity: o.gravity === undefined ? 14 : o.gravity, spread: o.spread || 0.8 });
  }
  function chips(x, y, z, n, color, o) {
    o = o || {};
    if (!W.emit) return;
    W.emit("chip", x, y, z, n, { color: color, speed: o.speed || 9, up: o.up || 10, life: o.life || 0.9, size: o.size || 0.45, gravity: 30, spread: o.spread || 1.5 });
  }
  function shake(v, x, z) {
    if (!X) return;
    if (x !== undefined && st && st.me) {
      var d = Math.hypot(x - st.me.x, z - st.me.z);
      v *= clamp(1.4 - d / 30, 0.2, 1);
    }
    X.cam.shake = Math.max(X.cam.shake || 0, Math.min(1, v));
  }

  // Blitz / Licht-Kugel / Ringe ...
  function flash(x, y, z, r, color, life) {
    var g = geos();
    var m = mesh(g.sphere, glowMat(color, 0.9, 1.6));
    m.position.set(x, y, z);
    m.scale.setScalar(r * 0.3);
    addFx(m, life || 0.16, function (e, k) {
      m.scale.setScalar(r * (0.3 + 0.9 * k));
      m.material.opacity = 0.9 * (1 - k);
    });
  }
  function groundRing(x, z, r, color, life, opts) {
    opts = opts || {};
    var g = geos();
    var m = mesh(opts.thin ? g.thinRing : g.ring, glowMat(color, 0.9, opts.boost || 1.5));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, opts.y || 0.12, z);
    var r0 = opts.r0 === undefined ? r * 0.2 : opts.r0;
    m.scale.setScalar(r0);
    addFx(m, life || 0.45, function (e, k) {
      var kk = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(r0 + (r - r0) * kk);
      m.material.opacity = 0.9 * (1 - k);
    });
  }
  function shell(x, y, z, r, color, life, boost) {
    var g = geos();
    var m = mesh(g.ico, glowMat(color, 0.85, boost || 1.4));
    m.position.set(x, y, z);
    var core = mesh(g.sphere, glowMat(0xffffff, 0.9, 1));
    core.scale.setScalar(0.55);
    m.add(core);
    addFx(m, life || 0.4, function (e, k) {
      var kk = 1 - Math.pow(1 - k, 2.5);
      m.scale.setScalar(r * (0.25 + 0.85 * kk));
      m.material.opacity = 0.85 * (1 - k);
      core.material.opacity = 0.9 * Math.max(0, 1 - k * 2.2);
      m.rotation.y += 0.05;
    });
  }
  function smoke(x, y, z, r, life) {
    var g = geos();
    var m = mesh(g.ico, flatMat(0x4a4038, 0.5));
    m.position.set(x, y, z);
    addFx(m, life || 0.9, function (e, k) {
      m.scale.setScalar(r * (0.5 + 0.7 * k));
      m.position.y = y + k * 2.5;
      m.material.opacity = 0.45 * (1 - k);
    });
  }
  function explosion(x, y, z, r, color, big) {
    shell(x, y, z, r, color, big ? 0.55 : 0.4, 1.6);
    groundRing(x, z, r * 1.3, color, 0.5);
    if (hiQ()) smoke(x, y + 0.5, z, r * 0.8, 1.0);
    sparks(x, y, z, big ? 40 : 22, [color, 0xffffff, 0xffd24a], { speed: 18, up: 12, life: 0.6 });
    chips(x, 0.5, z, big ? 18 : 8, 0x6a5440, { speed: 12 });
    shake(big ? 0.75 : 0.45, x, z);
    play(big ? "fBoom" : "fHitBig");
  }
  function telegraph(x, z, r, t, color) {
    var g = geos();
    var grp = new THREE.Group();
    var edge = mesh(g.thinRing, glowMat(color, 0.9, 1.6));
    edge.rotation.x = -Math.PI / 2;
    var fill = mesh(g.disc, glowMat(color, 0.35, 1.2));
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.01;
    var base = mesh(g.disc, flatMat(0x200000, 0.18));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.01;
    grp.add(base);
    grp.add(edge);
    grp.add(fill);
    grp.position.set(x, 0.1, z);
    grp.scale.set(r, 1, r);
    addFx(grp, Math.max(0.1, t), function (e, k) {
      fill.scale.setScalar(Math.max(0.01, k));
      edge.material.opacity = 0.6 + 0.4 * Math.sin(k * 30);
    });
  }
  function textAt(x, y, z, html, cls, life) {
    if (!st) return;
    var el = doc.createElement("div");
    el.className = "fdmg " + (cls || "");
    el.innerHTML = html;
    hud.layer.appendChild(el);
    st.texts.push({ el: el, x: x + (Math.random() - 0.5) * 1.2, y: y, z: z + (Math.random() - 0.5) * 1.2, t: 0, life: life || 0.9, vy: 4.5 });
  }
  var projV = null;
  function updateTexts(dt) {
    if (!st || !st.texts.length) return;
    var w = hud.layer.clientWidth;
    var h = hud.layer.clientHeight;
    var keep = [];
    for (var i = 0; i < st.texts.length; i++) {
      var t = st.texts[i];
      t.t += dt;
      if (t.t >= t.life) {
        if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-dt * 2);
      projV.set(t.x, t.y, t.z).project(X.camera);
      if (projV.z > 1 || projV.z < -1) {
        t.el.style.display = "none";
      } else {
        t.el.style.display = "";
        var sx = ((projV.x + 1) / 2) * w;
        var sy = ((1 - projV.y) / 2) * h;
        var k = t.t / t.life;
        var sc = k < 0.12 ? 0.6 + (k / 0.12) * 0.7 : 1.3 - Math.min(0.3, (k - 0.12) * 1.2);
        t.el.style.transform = "translate(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px) translate(-50%,-50%) scale(" + sc.toFixed(3) + ")";
        t.el.style.opacity = k > 0.7 ? String(1 - (k - 0.7) / 0.3) : "1";
      }
      keep.push(t);
    }
    st.texts = keep;
  }

  // ------------------------------------------------------------------
  // Geschosse (sichtbar)
  // ------------------------------------------------------------------
  function projMesh(vfx, color, r) {
    var g = geos();
    var grp = new THREE.Group();
    var m;
    switch (vfx) {
      case "ore":
        m = new THREE.Mesh(g.dodeca, solidMat(0x8a7160, { rough: 0.9 }));
        m.userData.fxMat = true;
        m.scale.setScalar(r * 0.9);
        grp.add(m);
        var gold = mesh(g.octa, solidMat(0xffc21a, { metal: 0.8, rough: 0.3, emissive: 0x553300 }));
        gold.scale.setScalar(r * 0.45);
        gold.position.set(r * 0.5, r * 0.3, 0);
        grp.add(gold);
        grp.userData.spin = 8;
        break;
      case "ice":
      case "icebig":
      case "crystal":
        var col = vfx === "crystal" ? color : 0xbff4ff;
        m = mesh(g.octa, solidMat(col, { emissive: col, ei: 0.6, rough: 0.15, metal: 0.2, opacity: 0.92 }));
        m.scale.set(r * 0.55, r * 0.55, r * (vfx === "icebig" ? 1.3 : 2.1));
        grp.add(m);
        var gl = mesh(g.sphere, glowMat(col, 0.45, 1.3));
        gl.scale.setScalar(r * 1.1);
        grp.add(gl);
        grp.userData.align = true;
        break;
      case "tnt":
        m = new THREE.Mesh(g.cylSolid, solidMat(0xd42a2a, { rough: 0.6 }));
        m.userData.fxMat = true;
        m.scale.set(0.45, 1.8, 0.45);
        m.rotation.z = Math.PI / 2;
        grp.add(m);
        var fuse = mesh(g.sphere, glowMat(0xffd24a, 1, 2));
        fuse.scale.setScalar(0.28);
        fuse.position.set(1.0, 0.2, 0);
        grp.add(fuse);
        grp.userData.spin = 10;
        grp.userData.trail = 0xffa030;
        break;
      case "orb":
        m = mesh(g.sphere, solidMat(0x1a0830, { emissive: color, ei: 0.4, rough: 0.2 }));
        m.scale.setScalar(r * 0.8);
        grp.add(m);
        var halo = mesh(g.torus, glowMat(color, 0.8, 1.8));
        halo.scale.setScalar(r * 1.3);
        grp.add(halo);
        grp.userData.halo = halo;
        grp.userData.trail = color;
        break;
      default:
        // Feuer, Blitz usw.: leuchtender Kern mit Hülle
        var core = mesh(g.sphere, glowMat(0xffffff, 1, 1.2));
        core.scale.setScalar(r * 0.55);
        grp.add(core);
        var glow = mesh(g.ico, glowMat(color, 0.85, 2));
        glow.scale.setScalar(r * 1.05);
        grp.add(glow);
        grp.userData.glow = glow;
        grp.userData.trail = color;
        break;
    }
    if (!grp.userData.trail) grp.userData.trail = color;
    return grp;
  }
  function syncProjs(dt) {
    var seen = {};
    var list = st.sim.projs;
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      seen[p.id] = true;
      var v = st.projVis[p.id];
      if (!v) {
        v = st.projVis[p.id] = { o: projMesh(p.vfx, p.color, p.r || 1), acc: 0 };
        X.scene.add(v.o);
      }
      var o = v.o;
      o.position.set(p.x, p.y, p.z);
      if (o.userData.spin) {
        o.rotation.x += dt * o.userData.spin;
        o.rotation.y += dt * o.userData.spin * 0.7;
      }
      if (o.userData.align) o.rotation.y = Math.atan2(p.vx, p.vz);
      if (o.userData.halo) o.userData.halo.rotation.x += dt * 6;
      if (o.userData.glow) o.userData.glow.rotation.y += dt * 9;
      v.acc += dt;
      if (v.acc > 0.03) {
        v.acc = 0;
        sparks(p.x, p.y, p.z, hiQ() ? 2 : 1, o.userData.trail, { speed: 1.5, up: 1, life: 0.35, size: 0.4 * (p.r || 1), gravity: 0, spread: 0.6 });
      }
    }
    Object.keys(st.projVis).forEach(function (id) {
      if (!seen[id]) {
        var v2 = st.projVis[id];
        X.scene.remove(v2.o);
        disposeObj(v2.o);
        delete st.projVis[id];
      }
    });
  }
  function clearProjs() {
    if (!st) return;
    Object.keys(st.projVis).forEach(function (id) {
      X.scene.remove(st.projVis[id].o);
      disposeObj(st.projVis[id].o);
    });
    st.projVis = {};
  }

  // ------------------------------------------------------------------
  // Figuren
  // ------------------------------------------------------------------
  function dummyModel() {
    var g = new THREE.Group();
    var geo = geos();
    var wood = solidMat(0x8a5a32, { rough: 0.9 });
    var straw = solidMat(0xe0c070, { rough: 1 });
    var red = solidMat(0xd83030, { rough: 0.6 });
    var white = solidMat(0xffffff, { rough: 0.6 });
    function part(gm, mat, x, y, z, sx, sy, sz) {
      var m = new THREE.Mesh(gm, mat);
      m.userData.fxMat = true;
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      return m;
    }
    var body = new THREE.Group();
    body.add(part(geo.cylSolid, wood, 0, 1.6, 0, 0.35, 3.2, 0.35));
    body.add(part(geo.cylSolid, straw, 0, 3.6, 0, 1.15, 2.4, 1.0));
    body.add(part(geo.box, wood, 0, 3.9, 0, 3.6, 0.35, 0.35));
    body.add(part(geo.sphere, straw, 0, 5.5, 0, 0.95, 0.95, 0.95));
    body.add(part(geo.cylSolid, white, 0, 3.7, 0.95, 0.75, 0.08, 0.75));
    body.add(part(geo.cylSolid, red, 0, 3.7, 1.0, 0.5, 0.08, 0.5));
    body.add(part(geo.cylSolid, white, 0, 3.7, 1.05, 0.25, 0.08, 0.25));
    body.children.slice(4).forEach(function (c) {
      c.rotation.x = Math.PI / 2;
    });
    g.add(body);
    g.add(part(geo.cylSolid, wood, 0, 0.15, 0, 1.4, 0.3, 1.4));
    g.userData.body = body;
    g.userData.kind = "dummy";
    return g;
  }
  function lookSeedOf(m) {
    return m.Look || Mdl.hash(String(m.Id || "") + "|" + String(m.Name || "") + "|" + String(m.Uid || ""));
  }
  function enemyModel(cfg) {
    if (cfg.dummy) return dummyModel();
    if (cfg.golem) return cfg.golem;
    var g;
    if (cfg.boss && F.brainrotDef(cfg.boss)) {
      g = Mdl.brainrot(cfg.boss, { mutation: cfg.mutation || null });
      g.userData.kind = "brainrot";
      g.userData.boss = true;
    } else if (cfg.boss) {
      g = Mdl.brainrot("Tralalero", {});
      g.userData.kind = "brainrot";
      g.userData.boss = true;
    } else if (cfg.manager) {
      g = Mdl.human(Mdl.lookFor(lookSeedOf(cfg.manager), cfg.manager.Rarity, { name: cfg.manager.Name }), { mutation: cfg.mutation || null });
    } else if (cfg.pvp) {
      g = Mdl.human(IM.Look.byName(cfg.name), { hi: true });
    } else {
      g = Mdl.human(Mdl.lookFor(Mdl.hash("liga|" + cfg.name), cfg.rarity || "Common", { name: String(cfg.name || "").split(/[ -]/).pop() }));
    }
    g.traverse(function (c) {
      if (c.isMesh) c.castShadow = true;
    });
    return g;
  }

  /** Figur eines Liga-Gegners (fürs Bild im Menü) */
  /** Figur für Bilder in Menüs: Rivale nach Nummer */
  Ft.rivalFigur = function (i) {
    var rv = IM.Raid.RIVALS[i];
    return rv ? enemyModel({ name: rv.Name, rarity: ["Uncommon", "Rare", "Epic", "Legendary", "Mythic"][Math.min(4, i)] }) : null;
  };
  Ft.ligaFigur = function (i) {
    var b = Cb.LADDER[i];
    return enemyModel({ name: b.Name, rarity: b.Rarity, boss: b.Boss || null });
  };

  // Zusätze je Kämpfer: Betäubungs-Sterne, Eisblock, Schild, Boden-Ring
  function fighterExtras(f, team) {
    var g = geos();
    var o = {};
    var stars = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      var s = mesh(g.octa, glowMat(0xffe24a, 1, 1.8));
      s.scale.setScalar(0.32);
      var a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1);
      stars.add(s);
    }
    stars.visible = false;
    X.scene.add(stars);
    o.stars = stars;
    var ice = mesh(g.box, solidMat(0xaeeeff, { emissive: 0x2a7090, ei: 0.5, rough: 0.05, metal: 0.1, opacity: 0.55 }));
    ice.scale.set(3.2, 6.6, 3.2);
    ice.visible = false;
    X.scene.add(ice);
    o.ice = ice;
    var sh = mesh(g.ico, glowMat(f.power.Color, 0.28, 1.3));
    sh.scale.setScalar(4.2);
    sh.visible = false;
    var wire = mesh(g.ico, new THREE.MeshBasicMaterial({ color: f.power.Color, wireframe: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    wire.scale.setScalar(1.01);
    sh.add(wire);
    X.scene.add(sh);
    o.shield = sh;
    var ring = mesh(g.ring, glowMat(team === 0 ? 0x2a9cff : 0xff3a4a, 0.75, 1.4));
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(2.2);
    X.scene.add(ring);
    o.ring = ring;
    var blk = mesh(g.ico, glowMat(0x7fd0ff, 0.22, 1.2));
    blk.scale.set(2.6, 3.4, 2.6);
    blk.visible = false;
    X.scene.add(blk);
    o.block = blk;
    return o;
  }
  function removeExtras(o) {
    if (!o) return;
    ["stars", "ice", "shield", "ring", "block"].forEach(function (k) {
      if (o[k]) {
        X.scene.remove(o[k]);
        disposeObj(o[k]);
      }
    });
  }

  /** Bewegungszeit: der Treffer sitzt in jeder Bewegung bei "hit" */
  function warp(act, windup, hit) {
    var w = clamp(windup || 0.1, 0.02, act.dur * 0.8);
    if (act.t < w) return (act.t / w) * hit;
    return hit + clamp((act.t - w) / Math.max(0.05, act.dur - w), 0, 1) * (1 - hit);
  }
  var FLURRY = ["punchL", "punchR", "hook", "punchL", "kick", "punchR"];
  var FLURRY_W = ["slashR", "slashL", "slashR", "slashSpin"];
  function castMode(act, weapon) {
    if (!act || !act.def) return { mode: "cast", t: 1 };
    var def = act.def;
    var p = clamp(act.t / Math.max(0.05, act.dur), 0, 1);
    var hitP = warp(act, def.Windup, 0.36);
    var many = weapon ? FLURRY_W : FLURRY;
    switch (def.Vfx) {
      case "spin":
        return { mode: "spin", t: p };
      case "quake":
      case "boom":
        return { mode: weapon ? "slashDown" : "slam", t: hitP };
      case "nova":
        return { mode: "castUp", t: hitP };
    }
    switch (def.Kind) {
      case "strike":
      case "storm":
      case "shield":
        return { mode: "castUp", t: hitP };
      case "lunge":
        if (act.lunge && act.lunge.victim && (def.Hits || 1) > 1) return { mode: many[act.hits % many.length], t: ((act.t % 0.16) / 0.16) * 0.6 };
        return { mode: "dash", t: p };
      case "teleport":
        if ((def.Hits || 1) > 1) return { mode: many[act.hits % many.length], t: ((act.t % 0.14) / 0.14) * 0.6 };
        return { mode: weapon ? "slashDown" : "upper", t: hitP };
      case "blast":
        return { mode: weapon ? "slashDown" : "slam", t: hitP };
    }
    return { mode: "cast", t: hitP };
  }

  function animFighter(v, f, dt, clockT) {
    var g = v.g;
    g.position.set(f.x, f.y + 0.03, f.z);
    g.rotation.y = f.face;
    // echte Laufrichtung (weich), für passende Schritte
    if (dt > 0) {
      var kv = 1 - Math.exp(-dt * 16);
      v.vx = (v.vx || 0) + ((f.x - (v.px === undefined ? f.x : v.px)) / dt - (v.vx || 0)) * kv;
      v.vz = (v.vz || 0) + ((f.z - (v.pz === undefined ? f.z : v.pz)) / dt - (v.vz || 0)) * kv;
      v.px = f.x;
      v.pz = f.z;
    }
    v.phase += dt * (6 + 9 * Math.min(1.4, f.speedMove || 0));
    var fall = f.ko ? Math.min(1, (v.koT += dt) * 2.6) : 0;
    if (v.kind === "dummy") {
      var b = g.userData.body;
      v.wob = (v.wob || 0) * Math.exp(-dt * 4);
      b.rotation.x = Math.sin(clockT * 18) * v.wob * 0.35;
      b.rotation.z = Math.cos(clockT * 15) * v.wob * 0.2;
      g.rotation.x = -fall * 1.4;
    } else if (v.kind === "golem") {
      var gp = st && st.pose[f.id];
      if (gp) gp.t += dt;
      g.rotation.x = -fall * 1.35;
      IM.Boss.animate(g, clockT, dt, {
        walk: f.ko ? 0 : clamp(f.speedMove || 0, 0, 1),
        phase: v.phase,
        fall: fall,
        pose: gp ? gp.mode : null,
        act: f.act && !f.ko ? { kind: f.act.kind, idx: f.act.idx || 0, u: f.act.t / f.act.dur } : null,
      });
      // schwere Schritte
      if (!f.ko && (f.speedMove || 0) > 0.2 && f.y < 0.2) {
        var stp = Math.floor((v.phase * 0.55) / Math.PI);
        if (stp !== v.step) {
          v.step = stp;
          shake(0.16);
          sfx("heavy", 0.35);
          if (hiQ() && IM.Vfx) IM.Vfx.shock(f.x, f.z, 6, 0xd8c8a0, 0.35);
        }
      }
    } else if (v.kind === "brainrot") {
      Mdl.animBrainrot(g, clockT, (f.speedMove || 0) > 0.1 || f.anim === "dash");
      g.rotation.x = -fall * 1.4;
      if (f.anim === "m1" || f.anim === "cast") g.rotation.x = 0.3 * Math.sin(clamp(f.act ? f.act.t / f.act.dur : 0, 0, 1) * Math.PI);
      var bp = st && st.pose[f.id];
      if (bp) {
        bp.t += dt;
        var bk = bp.dur ? Math.min(1, bp.t / bp.dur) : 0;
        g.rotation.x = -0.28 * Math.sin(bk * Math.PI);
        g.position.y += bp.mode === "victory" ? Math.abs(Math.sin(bp.t * 5)) * 1.2 : bk > 0.74 ? 0 : Math.sin(bp.t * 70) * 0.05;
      }
    } else {
      var mode = "guard";
      var t = clockT;
      var amt = 1;
      var act = f.act;
      var ps = st && st.pose[f.id];
      var rate = 15;
      if (ps) {
        ps.t += dt;
        mode = ps.mode;
        t = ps.dur ? Math.min(1, ps.t / ps.dur) : ps.t;
        rate = 22;
      } else if (st && st.victor === f.id && st.phase !== "fight") {
        mode = "guard";
      } else {
        switch (f.anim) {
          case "walk":
            t = v.phase;
            rate = 18;
            // Schritte passen zur Richtung: vor, zurück oder seitlich
            var mvx = v.vx || 0;
            var mvz = v.vz || 0;
            var fw = mvx * Math.sin(f.face) + mvz * Math.cos(f.face);
            var sd = mvx * Math.cos(f.face) - mvz * Math.sin(f.face);
            var ml = Math.hypot(fw, sd) || 1;
            if (fw / ml > 0.8 && (f.speedMove || 0) > 0.75) {
              mode = "run";
              amt = 1;
            } else {
              mode = "strafe";
              amt = v.step3 || (v.step3 = [0, 0, 0]);
              amt[0] = fw / ml;
              amt[1] = sd / ml;
              amt[2] = clamp((f.speedMove || 0) * 1.1, 0.35, 1);
            }
            break;
          case "m1":
            var mi = act && act.idx !== undefined ? act.idx : 0;
            // jede zweite Kombo sieht anders aus
            if (mi === 0 && act && act !== v.lastM1) v.combo = (v.combo || 0) + 1;
            v.lastM1 = act;
            var set = v.weapon ? M1_WEAPON : M1_FIST;
            mode = set[(v.combo || 0) % set.length][mi];
            rate = 46;
            t = act ? warp(act, act.m && act.m.Windup, 0.3) : 1;
            break;
          case "cast":
            var cm = castMode(act, !!v.weapon);
            mode = cm.mode;
            t = cm.t;
            rate = mode === "spin" ? 60 : 36;
            break;
          case "block":
            rate = 30;
            mode = "block";
            t = f.animT;
            break;
          case "air":
            mode = "air";
            t = f.animT;
            break;
          case "dash":
            mode = "dash";
            rate = 30;
            break;
          case "stun":
            mode = f.y > 0.6 ? "tumble" : "stun";
            t = mode === "tumble" ? f.animT || 0 : clockT;
            rate = mode === "tumble" ? 22 : 14;
            break;
          case "frozen":
            mode = "frozen";
            break;
          case "ko":
            mode = "fall";
            t = v.koT;
            rate = 26;
            break;
        }
      }
      Mdl.animHuman(g, t, mode, amt);
      Mdl.blendHuman(g, dt, rate);
      // Körperneigung weich nachziehen
      var lean = 0;
      v.lean = (v.lean || 0) + (lean - (v.lean || 0)) * (1 - Math.exp(-dt * 14));
      g.rotation.x = v.lean;
      // Staub beim Laufen
      if (f.anim === "walk" && f.y < 0.1) {
        v.dust = (v.dust || 0) + dt;
        if (v.dust > 0.13) {
          v.dust = 0;
          if (hiQ()) sparks(f.x, 0.3, f.z, 1, 0xd8c8a0, { speed: 1.2, up: 1.6, life: 0.45, size: 0.55, gravity: 0, spread: 0.6 });
        }
      }
    }
    if (v.glows) {
      var hot = f.act ? 1 : 0.45;
      v.glows.forEach(function (m, i) {
        m.material.opacity = (0.35 + 0.15 * Math.sin(clockT * 11 + i * 2)) * (0.6 + hot);
        m.scale.setScalar(0.72 + 0.3 * hot + Math.sin(clockT * 17 + i) * 0.06);
      });
    }
    // Treffer: kurz zusammendrücken
    var base = v.base;
    if (v.hitT > 0) {
      v.hitT = Math.max(0, v.hitT - dt);
      var s = v.hitT / 0.16;
      g.scale.set(base * (1 + 0.1 * s), base * (1 - 0.12 * s), base * (1 + 0.1 * s));
    } else if (g.scale.x !== base) g.scale.setScalar(base);
    // Zusätze
    var e = v.ex;
    if (e) {
      var top = f.y + v.h;
      e.stars.visible = f.stunT > 0.2 && !f.ko && f.freezeT <= 0;
      if (e.stars.visible) {
        e.stars.position.set(f.x, top + 0.6, f.z);
        e.stars.rotation.y += dt * 6;
      }
      e.ice.visible = f.freezeT > 0 && !f.ko;
      if (e.ice.visible) e.ice.position.set(f.x, f.y + 3.1, f.z);
      e.shield.visible = f.shield > 0 && !f.ko;
      if (e.shield.visible) {
        e.shield.position.set(f.x, f.y + 2.8, f.z);
        e.shield.rotation.y += dt * 0.8;
        e.shield.material.opacity = 0.18 + 0.1 * Math.sin(clockT * 6);
      }
      e.block.visible = !!f.blocking && !f.ko;
      if (e.block.visible) {
        e.block.position.set(f.x + Math.sin(f.face) * 0.9, f.y + 2.8, f.z + Math.cos(f.face) * 0.9);
        e.block.material.opacity = 0.12 + 0.18 * (f.guard / 50);
      }
      e.ring.position.set(f.x, 0.1, f.z);
      e.ring.visible = !f.ko;
      if (f.slow > 0 && Math.random() < dt * 12) sparks(f.x, f.y + 1 + Math.random() * 3, f.z, 1, 0x9fe8ff, { speed: 1, up: 2, life: 0.5, size: 0.25, gravity: 0, spread: 2.2 });
    }
  }

  // ------------------------------------------------------------------
  // Regie: Kamera-Szenen im Kampf (Auftritt, Ultimate, K.O., Sieg)
  // ------------------------------------------------------------------
  var fcui = null;
  var cutPos = null;
  var cutLook = null;
  var cutFocus = null;
  function cutsOpt() {
    var o = Au && Au.opts ? Au.opts.cuts : 2;
    return o === undefined ? 2 : o;
  }
  function buildFc() {
    if (fcui) return fcui;
    var el = doc.createElement("div");
    el.className = "fcroot";
    el.hidden = true;
    el.innerHTML = '<div class="cn-lines"></div><div class="cn-bar top"></div><div class="cn-bar bot"></div><div class="fc-ban"></div><div class="cn-slam"></div><div class="fc-skip"></div><div class="cn-flash"></div>';
    doc.body.appendChild(el);
    fcui = { root: el, lines: el.querySelector(".cn-lines"), ban: el.querySelector(".fc-ban"), slam: el.querySelector(".cn-slam"), skip: el.querySelector(".fc-skip"), flash: el.querySelector(".cn-flash") };
    return fcui;
  }
  function fcFlash(color, ms) {
    var f = buildFc().flash;
    f.style.transition = "none";
    f.style.background = color || "#fff";
    f.style.opacity = "1";
    void f.offsetWidth;
    f.style.transition = "opacity " + (ms || 300) + "ms ease-out";
    f.style.opacity = "0";
  }
  function fcSlam(html, cls, ms) {
    var el = buildFc().slam;
    clearTimeout(fcui.slamT);
    el.innerHTML = html ? '<div class="sl ' + (cls || "") + '">' + html + "</div>" : "";
    if (html && ms)
      fcui.slamT = setTimeout(function () {
        if (el.firstChild) el.firstChild.classList.add("out");
      }, ms);
  }
  function fcLines(on, color) {
    var l = buildFc().lines;
    l.classList.toggle("on", !!on);
    if (color) l.style.setProperty("--lc", color);
  }
  function fcBanner(o) {
    var b = buildFc().ban;
    if (!o) {
      b.innerHTML = "";
      return;
    }
    b.innerHTML =
      '<div class="fb ' + (o.right ? "r" : "l") + (o.cls ? " " + o.cls : "") + '" style="--bc:' + (o.color || "#ffd23a") + '"><div class="fb-in">' +
      (o.icon ? '<span class="fb-ic">' + o.icon + "</span>" : "") +
      '<div class="fb-tx"><b>' + o.title + "</b>" + (o.sub ? "<span>" + o.sub + "</span>" : "") + "</div></div></div>";
  }
  function fcClear() {
    if (!fcui) return;
    fcBanner(null);
    fcSlam("");
    fcLines(false);
    fcui.skip.textContent = "";
  }
  /** Kamera übernehmen. cam(t, k, pos, look, out) – out.fov, out.roll */
  function startCut(dur, cam, o) {
    o = o || {};
    if (!cutPos) {
      cutPos = new THREE.Vector3();
      cutLook = new THREE.Vector3();
      cutFocus = new THREE.Vector3();
    }
    st.cut = { t: 0, dur: dur, cam: cam, o: o, freeze: !!o.freeze, shake: 0 };
    W.cine = { cam: cutCam, focus: cutFocus, block: false };
    buildFc().root.hidden = false;
    fcui.root.classList.toggle("bars", o.letter !== false);
    doc.body.classList.toggle("fcine", o.hud !== true);
  }
  function endCut(silent) {
    if (!st || !st.cut) return;
    var c = st.cut;
    st.cut = null;
    W.cine = null;
    X.cam.ab = 0;
    doc.body.classList.remove("fcine");
    fcui.root.classList.remove("bars");
    if (!silent && c.o.end) c.o.end();
  }
  function cutCam(camera, dt, setFov) {
    if (!st || !st.cut) return false;
    var c = st.cut;
    var out = { fov: 50, roll: 0 };
    c.cam(c.t, clamp(c.t / c.dur, 0, 1), cutPos, cutLook, out);
    // nicht durch die Arena-Mauer
    var dx = cutPos.x - A.x;
    var dz = cutPos.z - A.z;
    var R = A.wall - 2.2;
    var d = Math.hypot(dx, dz);
    if (cutPos.y < 15 && d > R) {
      cutPos.x = A.x + (dx / d) * R;
      cutPos.z = A.z + (dz / d) * R;
    }
    if (cutPos.y < 0.5) cutPos.y = 0.5;
    c.shake = Math.max(c.shake, X.cam.shake || 0);
    X.cam.shake = 0;
    c.shake = Math.max(0, c.shake - dt * 1.9);
    X.cam.ab = c.shake * c.shake * 0.02;
    var sh = c.shake * c.shake * 1.5;
    cutPos.x += Math.sin(c.t * 1.7) * 0.05 + (Math.random() - 0.5) * sh;
    cutPos.y += Math.sin(c.t * 2.1) * 0.05 + (Math.random() - 0.5) * sh;
    camera.position.copy(cutPos);
    camera.lookAt(cutLook);
    if (out.roll || sh) camera.rotateZ(out.roll + (Math.random() - 0.5) * sh * 0.03);
    setFov(camera.aspect < 1.5 ? out.fov * 1.15 : out.fov);
    cutFocus.copy(cutLook);
    return true;
  }
  /** Mehrere Einstellungen nacheinander: [{ dur, cam, enter, exit }] */
  function playSeq(list, o) {
    st.seq = { list: list, i: -1, o: o || {}, t: 0 };
    seqNext();
  }
  function seqNext() {
    var q = st && st.seq;
    if (!q) return;
    var c = q.list[q.i];
    if (c && c.exit) c.exit();
    q.i++;
    if (q.i >= q.list.length) {
      st.seq = null;
      fcClear();
      if (q.o.end) q.o.end();
      return;
    }
    var s = q.list[q.i];
    startCut(s.dur, s.cam, { letter: s.letter, freeze: s.freeze, end: seqNext });
    if (s.enter) s.enter();
    fcui.skip.textContent = q.o.skip ? (U.touch ? "Tippen zum Überspringen" : "Klick / Leertaste: Überspringen") : "";
  }
  function trySkip() {
    var q = st && st.seq;
    if (!q || !q.o.skip || q.t < (q.o.skipAfter || 0.35)) return false;
    var c = q.list[q.i];
    if (c && c.exit) c.exit();
    st.seq = null;
    endCut(true);
    fcClear();
    fcFlash("rgba(255,255,255,.7)", 220);
    if (IM.Vfx) IM.Vfx.dark(0, 0.2);
    if (q.o.end) q.o.end();
    return true;
  }
  /** Heldenpose: mit Waffe hochreißen, sonst Kraft sammeln */
  function heroPose(f, dur, up) {
    var v = visOf(f.id);
    if (v && v.weapon) {
      if (up) pose(f.id, "castUp", dur * 1.35);
      else {
        pose(f.id, "guard");
        IM.Vfx.later(dur * 0.6, function () {
          if (st && st.pose[f.id] && st.pose[f.id].mode === "guard") {
            pose(f.id, "slashR", dur * 0.5);
            swing(f, 0);
          }
        });
      }
    } else pose(f.id, up ? "castUp" : "charge", dur * (up ? 1.35 : 0.95));
  }
  function pose(id, mode, dur) {
    if (st) st.pose[id] = mode ? { mode: mode, t: 0, dur: dur || 0 } : null;
  }
  // Blickpunkte
  function headY(f) {
    var v = visOf(f.id);
    return f.y + (v ? v.h * 0.72 : 4.4);
  }
  /** Punkt um eine Figur: winkel 0 = genau vor dem Gesicht */
  function around(f, ang, dist, y, out) {
    var a = f.face + ang;
    return out.set(f.x + Math.sin(a) * dist, f.y + y, f.z + Math.cos(a) * dist);
  }
  function sizeOf(f) {
    var v = visOf(f.id);
    return v ? v.h / 6.2 : 1;
  }

  // ---- VS-Auftritt ----
  function subLine(f, cfg) {
    var bits = [f.power.Icon + " " + esc(f.power.Name)];
    if (f.id === "en") {
      if (cfg.sub) bits.push(esc(cfg.sub));
      else if (cfg.boss && cfg.kind === "ladder") bits.push("👑 BOSS");
      else if (cfg.kind === "ladder") bits.push("Liga-Gegner " + (cfg.stage + 1));
      else if (cfg.kind === "manager") bits.push("Dein Manager");
      else if (cfg.kind === "quick") bits.push("Übungs-Bot");
      else if (cfg.pvp) bits.push(tierHtml(cfg.pvp.rating));
    } else if (cfg.pvp || cfg.kind === "quick") bits.push(tierHtml(Cb.data().Rating));
    else bits.push("Kampf-Level " + Cb.clevel().level);
    return bits.join(" · ");
  }
  function tierHtml(r) {
    var t = Cb.tier(r || 1000);
    return t.Icon + " " + t.Name + " " + (r || 1000);
  }
  function auraFor(f, life, o) {
    if (!IM.Vfx) return;
    o = o || {};
    var k = sizeOf(f);
    IM.Vfx.aura(
      function () {
        return st ? { x: f.x, y: f.y, z: f.z } : null;
      },
      f.power.Color,
      { life: life, h: (o.h || 9) * k, r: (o.r || 2.5) * k, color2: o.color2, op: o.op || 0.55 }
    );
  }
  function portrait(f, right, dur) {
    var k = sizeOf(f);
    var side = right ? -1 : 1;
    return {
      dur: dur,
      enter: function () {
        fcFlash("rgba(255,255,255,.85)", 240);
        heroPose(f, dur, false);
        auraFor(f, dur, { op: 0.42 });
        fcLines(true, hexCss(f.power.Color));
        fcBanner({ right: right, title: esc(f.id === "me" ? st.myName : st.cfg.name), sub: subLine(f, st.cfg), icon: f.power.Icon, color: right ? "#ff4a5e" : "#3aa8ff" });
        sfx("bigwhoosh", 0.7);
        if (IM.Vfx) {
          IM.Vfx.later(dur * 0.74, function () {
            if (!st) return;
            IM.Vfx.shock(f.x, f.z, 9 * k, f.power.Color, 0.5);
            IM.Vfx.crack(f.x, f.z, 5 * k, f.power.Color, 1.6);
            IM.Vfx.flare(f.x, f.y + 3 * k, f.z, 22 * k, { color: f.power.Color, life: 0.3 });
            shake(0.55);
            sfx("heavy", 0.8);
          });
        }
      },
      exit: function () {
        fcBanner(null);
        fcLines(false);
        pose(f.id, null);
      },
      cam: function (t, kk, pos, look, out) {
        var e = 1 - Math.pow(1 - kk, 2.4);
        around(f, side * (0.85 - 0.5 * e), (9.5 - 2.2 * e) * k, (1.5 + 0.9 * e) * k, pos);
        around(f, side * 1.57, 1.7 * k, 3.9 * k, look);
        out.fov = 50 - 7 * e;
        out.roll = side * (0.1 - 0.05 * e);
      },
    };
  }
  function introSeq(short) {
    var s = st;
    var me = s.me;
    var en = s.en;
    var cfg = s.cfg;
    var mx = A.x;
    var mz = A.z;
    var list = [];
    if (!short) {
      list.push({
        dur: 1.7,
        enter: function () {
          fcSlam(cfg.kind === "boss" ? "🐲 WELTBOSS" : cfg.kind === "raid" ? "🥷 ÜBERFALL" : cfg.stake ? "💰 EINSATZ-DUELL" : cfg.raid === "def" ? "🚨 VERTEIDIGE DEINE MINE" : cfg.raid ? "🥷 ÜBERFALL" : cfg.boss && cfg.kind === "ladder" ? "👑 BOSS-KAMPF" : cfg.pvp ? "⚔️ SPIELER-DUELL" : cfg.kind === "ladder" ? "🏟️ LIGA-KAMPF" : cfg.kind === "quick" ? "⚡ SCHNELLES DUELL" : cfg.kind === "training" ? "🥊 TRAINING" : "⚔️ ARENA-DUELL", "arena", 1250);
          sfx("bigwhoosh");
          sfx("crowd", 0.8);
        },
        cam: function (t, k, pos, look, out) {
          var e = k * k * (3 - 2 * k);
          var a = 2.2 - 1.5 * e;
          var r = 66 - 40 * e;
          pos.set(mx + Math.sin(a) * r, 46 - 39 * e, mz + Math.cos(a) * r);
          look.set(mx, 3 + 2 * e, mz);
          out.fov = 62 - 10 * e;
          out.roll = 0.09 * (1 - e);
        },
      });
      if (!cfg.dummy) list.push(portrait(en, true, 1.55));
      list.push(portrait(me, false, 1.45));
    }
    list.push({
      dur: short ? 1.3 : 1.35,
      enter: function () {
        fcFlash("#fff", 300);
        if (short && s.need > 1) fcSlam("RUNDE " + s.round, "gold big", 900);
        else fcSlam('<span class="vsl">' + esc(s.myName) + '</span><i class="vsx">VS</i><span class="vsr">' + esc(cfg.name) + "</span>", "vs mid", 1000);
        auraFor(me, 1.3, { op: 0.7 });
        if (!cfg.dummy) auraFor(en, 1.3, { op: 0.7 });
        sfx("gong");
        shake(0.5);
      },
      exit: function () {
        fcSlam("");
      },
      cam: function (t, k, pos, look, out) {
        var dx = en.x - me.x;
        var dz = en.z - me.z;
        var l = Math.hypot(dx, dz) || 1;
        var px = -dz / l;
        var pz = dx / l;
        var sg = me.x < en.x ? 1 : -1;
        var r = 27 - 3 * k;
        pos.set(mx + px * r * sg + (dx / l) * (k - 0.5) * 5, 4.6, mz + pz * r * sg);
        look.set(mx, 4.6, mz);
        out.fov = 60;
      },
    });
    playSeq(list, {
      skip: !s.pvp,
      end: function () {
        if (!st) return;
        st.introDone = st.t;
        placeCam();
      },
    });
  }
  function placeCam() {
    var me = st.me;
    var en = st.en;
    X.cam.yaw = Math.atan2(me.x - en.x, me.z - en.z) + 0.3;
    X.cam.pitch = 0.3;
    X.cam.dist = st.cfg.golem ? 25 : st.cfg.boss ? 18 : 15;
    X.cam.d = X.cam.dist;
    st.lastYaw = X.cam.yaw;
  }

  // ---- Fähigkeiten in Szene setzen ----
  function ultScene(f, def) {
    var s = st;
    var big = def.Key === "V";
    var mine = f.id === "me";
    var opt = cutsOpt();
    var go = function () {
      launchUlt(f, def);
    };
    if (big ? !s.pvp && opt < 1 : s.pvp || !mine || opt < 2 || s.cfg.kind === "training") {
      if (big) go();
      return;
    }
    if (s.cut || s.seq) {
      s.cutQ.push(function () {
        ultScene(f, def);
      });
      return;
    }
    var dur = s.pvp ? 0.95 : big ? 1.3 : 0.5;
    var k = sizeOf(f);
    var col = f.power.Color;
    var css = hexCss(col);
    var side = Math.random() < 0.5 ? 1 : -1;
    if (big) {
      IM.Vfx.dark(0.85, 0.12);
      fcFlash(css, 260);
      fcLines(true, css);
      auraFor(f, dur + 0.25, { h: 13, r: 3.6, op: 0.34 });
      fcBanner({ right: !mine, title: esc(def.Name) + "!", sub: esc(mine ? s.myName : s.cfg.name) + " · " + f.power.Icon + " " + esc(f.power.Name), icon: def.Icon, color: css, cls: "ult" });
      sfx("ult");
      if (Au) Au.duck(0.45, dur);
      IM.Vfx.flare(f.x, f.y + 3.4 * k, f.z, 18 * k, { color: col, life: dur, hold: true, spin: 2.4, op: 0.28 });
      IM.Vfx.debris(f.x, 0.4, f.z, 9, { speed: 6, up: 20, size: 0.45, life: 1.3 });
      IM.Vfx.crack(f.x, f.z, 6 * k, col, 2.6);
      IM.Vfx.later(dur * 0.74, function () {
        if (!st) return;
        IM.Vfx.shock(f.x, f.z, 14 * k, col, 0.55);
        shake(0.7);
      });
    } else {
      fcFlash("rgba(255,255,255,.55)", 160);
      auraFor(f, dur + 0.2, { op: 0.5 });
      fcBanner({ right: !mine, title: esc(def.Name), sub: "", icon: def.Icon, color: css, cls: "mini" });
      sfx("charge", 0.6);
    }
    heroPose(f, dur, true);
    startCut(
      dur,
      function (t, kk, pos, look, out) {
        var e = 1 - Math.pow(1 - kk, 2.2);
        if (big) {
          // Halbkreis: vom Gesicht zur Schulter
          around(f, side * (0.95 - 0.6 * e), (9.6 - 2.6 * e) * k, (1 + 1.5 * e) * k, pos);
          look.set(f.x, f.y + (4.5 - 0.2 * e) * k, f.z);
          out.fov = 42 + 14 * e;
          out.roll = side * (0.16 - 0.2 * e);
        } else {
          around(f, side * (0.6 + 0.3 * e), (7 + e) * k, 2.2 * k, pos);
          look.set(f.x, f.y + 3.8 * k, f.z);
          out.fov = 44 + 6 * e;
          out.roll = side * 0.07;
        }
      },
      {
        freeze: true,
        letter: big,
        end: function () {
          if (!st) return;
          pose(f.id, null);
          fcClear();
          if (big) {
            IM.Vfx.dark(0, 0.9);
            fcFlash("rgba(255,255,255,.8)", 200);
            go();
            if (mine && !s.pvp && opt >= 2 && s.phase === "fight") wideCut(f, def);
          }
          runCutQ();
        },
      }
    );
  }
  function runCutQ() {
    if (st && !st.cut && st.cutQ.length) st.cutQ.shift()();
  }
  /** Weite Einstellung, während das Ultimate einschlägt */
  function wideCut(f, def) {
    var o = st.sim.get(f.id === "me" ? "en" : "me");
    var a0 = Math.atan2(o.x - f.x, o.z - f.z);
    var side = Math.random() < 0.5 ? 1 : -1;
    var late = def.Kind === "strike" ? (def.Delay || 0) + 0.3 : 0;
    var dur = clamp((def.Windup || 0) + Math.max(def.Dur, late) + 0.35, 1.1, 2.1);
    var mx = (f.x + o.x) / 2;
    var mz = (f.z + o.z) / 2;
    startCut(
      dur,
      function (t, k, pos, look, out) {
        var kk = 1 - Math.exp(-0.06);
        mx += ((f.x + o.x) / 2 - mx) * kk;
        mz += ((f.z + o.z) / 2 - mz) * kk;
        var sep = Math.hypot(o.x - f.x, o.z - f.z);
        var a = a0 + side * (2.1 - 0.5 * k);
        var r = clamp(13 + sep * 0.7, 16, 30);
        pos.set(mx + Math.sin(a) * r, 5 + 4 * k, mz + Math.cos(a) * r);
        look.set(mx, 4.5, mz);
        out.fov = 60 - 4 * k;
      },
      {
        end: runCutQ,
      }
    );
  }
  function launchUlt(f, def) {
    if (!st || !IM.Vfx || f.ko) return;
    var o = st.sim.get(f.id === "me" ? "en" : "me");
    var act = f.act;
    var tx = act && act.tx !== null && act.tx !== undefined ? act.tx : o.x;
    var tz = act && act.tz !== null && act.tz !== undefined ? act.tz : o.z;
    var id = f.power.Id;
    var p = {
      x: f.x,
      z: f.z,
      face: f.face,
      tx: tx,
      tz: tz,
      color: f.power.Color,
      len: def.Len,
      get: function () {
        return { x: f.x, y: f.y, z: f.z, face: f.face };
      },
    };
    if (id === "pick" || id === "shadow" || id === "bolt")
      p.target = function () {
        return { x: o.x, y: o.y, z: o.z };
      };
    var delay = id === "dyn" ? 0.3 : id === "bolt" ? 0.42 : 0;
    if (delay)
      IM.Vfx.later(delay, function () {
        if (st) IM.Vfx.ultimate(id, p);
      });
    else IM.Vfx.ultimate(id, p);
    X.cam.kick = 12;
  }

  // ---- K.O. und Sieg ----
  function koScene(vic, win) {
    var s = st;
    var a0 = Math.atan2(X.camera.position.x - vic.x, X.camera.position.z - vic.z);
    var k = sizeOf(vic);
    fcFlash("#fff", 420);
    fcLines(true, "#fff");
    fcSlam(s.why === "time" ? "⏱️ ZEIT!" : s.why === "quit" || s.why === "left" ? "AUFGEGEBEN" : "K.O.!", "ko" + (vic.id === "me" ? " lose" : ""), 1700);
    var dur = 2.1;
    startCut(
      dur,
      function (t, kk, pos, look, out) {
        var e = 1 - Math.pow(1 - kk, 2);
        var a = a0 + e * 1.9;
        var r = (9 + 5 * e) * k;
        pos.set(vic.x + Math.sin(a) * r, 1.6 + 3.2 * e, vic.z + Math.cos(a) * r);
        look.set(vic.x, Math.max(2, vic.y + 2.4 * k), vic.z);
        out.fov = 44 + 12 * e;
        out.roll = 0.14 * (1 - e);
      },
      {
        end: function () {
          if (!st) return;
          fcLines(false);
          fcSlam("");
          afterKo();
        },
      }
    );
    void win;
  }
  /** nach dem K.O.: Runde werten, weiter oder Schluss */
  function afterKo() {
    var s = st;
    var won = s.sim.winner === 0;
    if (s.why === "quit" || s.why === "left") {
      if (won) s.wins[0] = s.need;
      else s.wins[1] = s.need;
    } else if (!s.draw) s.wins[won ? 0 : 1]++;
    updatePips();
    if (s.wins[0] >= s.need || s.wins[1] >= s.need) {
      victoryScene(s.wins[0] >= s.need);
      return;
    }
    // nächste Runde
    s.round++;
    s.draw = false;
    s.why = null;
    s.victor = null;
    s.slow = 1;
    s.stop = 0;
    s.sim.resetRound(s.spots);
    s.vis.me.koT = s.vis.en.koT = 0;
    s.snaps = [];
    s.remoteTarget = null;
    s.fightT = 0;
    s.t = 0;
    s.cdShown = 0;
    s.introDone = 0;
    s.phase = "intro";
    clearProjs();
    clearFx();
    if (IM.Vfx) IM.Vfx.clear();
    s.zoneVis = {};
    hud.ghostMe = hud.ghostEn = 1;
    introSeq(true);
  }
  function victoryScene(won) {
    var s = st;
    s.phase = "end";
    s.slow = 1;
    var f = won ? s.me : s.en;
    var k = sizeOf(f);
    s.victor = f.id;
    if (S && S.cheer) S.cheer(won ? 1 : 0.4);
    if (Au) Au.music(null);
    var dur = won ? 3.4 : 2.6;
    playSeq(
      [
        {
          dur: dur,
          enter: function () {
            fcFlash("rgba(255,255,255,.9)", 350);
            f.face = Math.atan2(A.x - f.x, A.z - f.z);
            if (Math.hypot(f.x - A.x, f.z - A.z) < 3) f.face = 0.6;
            pose(f.id, "victory");
            auraFor(f, dur, { op: 0.13, color2: 0xffe08a });
            if (IM.Vfx) IM.Vfx.column(f.x - Math.sin(f.face) * 9, 0, f.z - Math.cos(f.face) * 9, 3 * k, 44, { color: f.power.Color, core: 0xffe08a, life: 0.9, op: 0.22 });
            fcBanner({ right: !won, title: won ? "SIEG!" : "NIEDERLAGE", sub: esc(won ? s.myName : s.cfg.name) + (s.need > 1 ? " gewinnt " + Math.max(s.wins[0], s.wins[1]) + ":" + Math.min(s.wins[0], s.wins[1]) : won ? " gewinnt!" : " gewinnt"), icon: won ? "🏆" : "💥", color: won ? "#ffc21a" : "#ff4a5e", cls: "win" });
            sfx(won ? "fanfare" : "sad");
            sfx("crowd", won ? 1 : 0.4);
            if (won && IM.Vfx)
              for (var i = 0; i < 8; i++)
                (function (i) {
                  IM.Vfx.later(0.25 + i * 0.32, function () {
                    if (!st) return;
                    var a = f.face + Math.PI + (i % 2 ? 1 : -1) * (0.15 + Math.random() * 0.7);
                    IM.Vfx.firework(f.x + Math.sin(a) * 22, 13 + Math.random() * 8, f.z + Math.cos(a) * 22);
                  });
                })(i);
          },
          exit: function () {
            pose(f.id, null);
          },
          cam: function (t, kk, pos, look, out) {
            var e = 1 - Math.pow(1 - kk, 2);
            around(f, -0.75 + 1.1 * e, (8.5 + 3 * e) * k, (1.2 + 1.2 * e) * k, pos);
            look.set(f.x, f.y + (4.2 + 0.7 * e) * k, f.z);
            out.fov = 50 + 6 * e;
            out.roll = -0.07 + 0.07 * e;
          },
        },
      ],
      {
        skip: true,
        skipAfter: 0.7,
        end: function () {
          if (st) finish(won, s.why);
        },
      }
    );
  }

  // ------------------------------------------------------------------
  // Waffen in der Hand (je Kraft)
  // ------------------------------------------------------------------
  var WEAPON = { pick: 1, ice: 1, crystal: 1, shadow: 1 };
  var M1_WEAPON = [
    ["slashR", "slashL", "slashSpin", "slashDown"],
    ["slashL", "slashR", "kick", "slashDown"],
  ];
  var M1_FIST = [
    ["punchL", "punchR", "hook", "upper"],
    ["punchL", "kick", "spinkick", "flipkick"],
    ["punchR", "hook", "kick", "slam"],
  ];
  function weaponModel(id) {
    var Vx = IM.Vfx;
    if (!Vx || !Vx.init || !Vx.init()) return null;
    var g = geos();
    if (id === "pick") return Vx.pickaxe(1);
    var grp = new THREE.Group();
    function part(gm, mat, x, y, z, sx, sy, sz, rz) {
      var m = new THREE.Mesh(gm, mat);
      m.userData.fxMat = true;
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      if (rz) m.rotation.z = rz;
      m.castShadow = true;
      grp.add(m);
      return m;
    }
    if (id === "ice" || id === "crystal") {
      var ice = id === "ice";
      var blade = Vx.solid(ice ? 0xc8f6ff : 0xf0a0ff, { rough: 0.05, metal: 0.15, em: ice ? 0x2a9ad8 : 0xb030ff, ei: 0.9, op: 0.94, flat: true });
      var hilt = Vx.solid(ice ? 0x2a4a7a : 0x4a1a6a, { rough: 0.4, metal: 0.6 });
      part(g.octa, blade, 0, 2.7, 0, 0.62, 3.1, 0.2);
      part(g.octa, blade, 0.62, 1.1, 0, 0.3, 0.9, 0.18, -0.7);
      part(g.octa, blade, -0.62, 1.1, 0, 0.3, 0.9, 0.18, 0.7);
      part(g.cylSolid, hilt, 0, -0.4, 0, 0.17, 1.5, 0.17);
      return grp;
    }
    // Sense
    var dark = Vx.solid(0x1a0a2a, { rough: 0.5, metal: 0.5 });
    var edge = Vx.solid(0xb06aff, { rough: 0.15, metal: 0.4, em: 0x8a2aff, ei: 1.4 });
    part(g.cylSolid, dark, 0, 0.6, 0, 0.15, 6, 0.15);
    for (var i = 0; i < 6; i++) {
      var a = i * 0.24;
      part(g.box, edge, 0.35 + i * 0.52, 3.5 - i * i * 0.07, 0, 0.66, 0.85 - i * 0.12, 0.12, -a);
    }
    part(g.octa, edge, -0.25, 3.5, 0, 0.35, 0.5, 0.3);
    return grp;
  }
  function armFighter(v, f) {
    if (v.kind !== "human" || !v.g.userData.limbs) return;
    var id = f.power.Id;
    v.fist = !WEAPON[id];
    if (!v.fist) {
      var w = weaponModel(id);
      if (w && IM.Cinema && IM.Cinema.hold) v.weapon = IM.Cinema.hold(v.g, w, id === "shadow" ? 0.62 : id === "pick" ? 0.62 : 0.7);
      return;
    }
    // glühende Fäuste
    v.glows = [];
    ["loR", "loL"].forEach(function (k) {
      var m = mesh(geos().sphere, glowMat(f.power.Color, 0.5, 1.8));
      m.userData.noGhost = true;
      m.position.set(0, -1.8, 0);
      m.scale.setScalar(0.85);
      v.g.userData.limbs[k].add(m);
      v.glows.push(m);
      if (id === "dyn" && k === "loR") {
        var red = new THREE.Mesh(geos().cylSolid, solidMat(0xd42a2a, { rough: 0.5 }));
        red.userData.fxMat = true;
        red.scale.set(0.34, 1.7, 0.34);
        red.position.set(0, -1.95, 0.35);
        red.rotation.x = Math.PI / 2;
        v.g.userData.limbs[k].add(red);
      }
    });
  }
  /** Schlag mit Bogen, Blitz und Nachbild */
  function swing(f, idx) {
    var Vx = IM.Vfx;
    var v = visOf(f.id);
    if (!Vx || !v) return;
    var col = f.power.Color;
    var k = sizeOf(f);
    var big = idx === 3;
    var follow = function (g) {
      g.position.set(f.x, f.y + 3.1 * k, f.z);
    };
    if (v.fist || v.kind !== "human") {
      var tilt = [0.25, -0.25, 1.1, 1.57][idx];
      Vx.slash(f.x, f.y + 3.1 * k, f.z, { yaw: f.face, tilt: tilt, dir: idx === 1 ? -1 : 1, r: (big ? 5.6 : 4.3) * k, color: col, dur: big ? 0.32 : 0.2, width: big ? 0.36 : 0.2, follow: follow });
      if (Vx.flare) Vx.flare(f.x + Math.sin(f.face) * 2.8 * k, f.y + 3.3 * k, f.z + Math.cos(f.face) * 2.8 * k, 5 * k, { color: col, life: 0.14 });
    } else {
      var tl = [0.38, -0.38, 0.05, 1.5][idx];
      Vx.slash(f.x, f.y + 3.2 * k, f.z, { yaw: f.face, tilt: tl, dir: idx === 1 ? -1 : 1, r: (big ? 7 : 5.6) * k, color: col, dur: big ? 0.36 : 0.25, width: big ? 0.46 : 0.34, follow: follow });
      if (idx === 2) Vx.slash(f.x, f.y + 3.2 * k, f.z, { yaw: f.face, tilt: 0.7, dir: -1, r: 5 * k, color: 0xffffff, dur: 0.2, width: 0.14, follow: follow });
    }
    if (big) Vx.ghost(v.g, col, 0.28, 0.4);
    sfx(v.fist ? "whoosh" : "slash", big ? 0.9 : 0.55);
  }
  function ghostTrail(f, dur, every, color) {
    var acc = 1;
    addFx(null, dur, function (e, k, dt) {
      acc += dt;
      if (acc < every || !st) return;
      acc = 0;
      var v = visOf(f.id);
      if (v && IM.Vfx) IM.Vfx.ghost(v.g, color === undefined ? f.power.Color : color, 0.32, 0.45);
    });
  }

  // ------------------------------------------------------------------
  // Anzeige (HUD)
  // ------------------------------------------------------------------
  function buildHud() {
    if (hud) return;
    var el = doc.createElement("div");
    el.className = "fight-hud";
    el.id = "fightHud";
    el.hidden = true;
    var skills = "";
    ["Z", "X", "C", "V"].forEach(function (k, i) {
      skills += '<button class="ft-sk' + (k === "V" ? " ult" : "") + '" id="ftSk' + k + '" data-k="' + k + '" aria-label="Kraft ' + k + '"><span class="ft-ic"></span><span class="ft-key">' + k + '</span><i class="ft-cd"></i><span class="ft-cdt"></span><span class="ft-lock"></span></button>';
    });
    el.innerHTML =
      '<div class="ft-layer" id="ftLayer"></div>' +
      '<div class="ft-top">' +
      '<div class="ft-side ft-me"><span class="ft-pic" id="ftMeIcon"></span><div class="ft-name"><span id="ftMeName"></span></div><div class="ft-bar"><i class="ft-ghost" id="ftMeGhost"></i><i class="ft-fill" id="ftMeFill"></i><span class="ft-hp" id="ftMeHp"></span></div><div class="ft-guard"><i id="ftMeGuard"></i></div></div>' +
      '<div class="ft-mid"><div class="ft-timer" id="ftTimer">1:30</div><div class="ft-pips" id="ftPips"></div><div class="ft-ping" id="ftPing" hidden></div></div>' +
      '<div class="ft-side ft-en"><span class="ft-pic" id="ftEnIcon"></span><div class="ft-name"><span id="ftEnName"></span></div><div class="ft-bar"><i class="ft-ghost" id="ftEnGhost"></i><i class="ft-fill" id="ftEnFill"></i><span class="ft-hp" id="ftEnHp"></span></div><div class="ft-guard"><i id="ftEnGuard"></i></div></div>' +
      "</div>" +
      '<div class="ft-combo" id="ftCombo" hidden><b id="ftComboN">0</b><span>TREFFER</span></div>' +
      '<div class="ft-msg" id="ftMsg" hidden></div>' +
      '<div class="boss-lb" id="bossLb" hidden></div>' +
      '<div class="ft-skills" id="ftSkills">' + skills + "</div>" +
      '<div class="ft-help" id="ftHelp"><span><b>Klick</b> Schlagen</span><span><b>Z X C V</b> Kräfte</span><span><b>Q</b> Ausweichen</span><span><b>R</b> Blocken</span><span><b>⎵</b> Springen</span></div>' +
      '<button class="btn btn-red ft-quit" id="ftQuit" aria-label="Aufgeben">🏳️</button>' +
      '<button class="ft-tb ft-atk" id="ftAtk" aria-label="Schlagen">👊</button>' +
      '<button class="ft-tb ft-dash" id="ftDash" aria-label="Ausweichen">💨<i class="ft-cd"></i></button>' +
      '<button class="ft-tb ft-block" id="ftBlock" aria-label="Blocken">🛡️</button>';
    var host = $("app") || doc.body;
    var emo = '<div class="ft-emo" id="ftEmo"><button class="ft-emb" id="ftEmb" aria-label="Emotes">😄</button><div class="ft-emr" id="ftEmr" hidden>';
    ((IM.Net && IM.Net.EMOTES) || []).forEach(function (x, i) {
      emo += '<button data-e="' + i + '">' + x + "</button>";
    });
    el.insertAdjacentHTML("beforeend", emo + "</div></div>");
    host.appendChild(el);
    $("ftEmb").addEventListener("click", function (e) {
      e.preventDefault();
      $("ftEmr").hidden = !$("ftEmr").hidden;
      e.currentTarget.blur();
    });
    $("ftEmr").addEventListener("click", function (e) {
      var i = e.target && e.target.dataset ? e.target.dataset.e : undefined;
      if (i === undefined) return;
      e.target.blur();
      $("ftEmr").hidden = true;
      Ft.emote(+i);
    });
    hud = {
      root: el,
      layer: $("ftLayer"),
      meFill: $("ftMeFill"),
      meGhost: $("ftMeGhost"),
      meHp: $("ftMeHp"),
      meGuard: $("ftMeGuard"),
      enFill: $("ftEnFill"),
      enGhost: $("ftEnGhost"),
      enHp: $("ftEnHp"),
      enGuard: $("ftEnGuard"),
      timer: $("ftTimer"),
      combo: $("ftCombo"),
      comboN: $("ftComboN"),
      msg: $("ftMsg"),
      dash: $("ftDash"),
      sk: {},
      ghostMe: 1,
      ghostEn: 1,
      lastCombo: 0,
      sig: {},
    };
    ["Z", "X", "C", "V"].forEach(function (k) {
      var b = $("ftSk" + k);
      hud.sk[k] = { el: b, ic: b.querySelector(".ft-ic"), cd: b.querySelector(".ft-cd"), cdt: b.querySelector(".ft-cdt"), lock: b.querySelector(".ft-lock") };
      bindPress(b, function () {
        queueSkill(k);
      });
    });
    bindPress($("ftAtk"), function () {
      if (!st) return;
      st.queue.m1 = true;
      st.m1Held = true;
    }, function () {
      if (st) st.m1Held = false;
    });
    bindPress($("ftDash"), function () {
      if (st) st.queue.dash = true;
    });
    bindPress($("ftBlock"), function () {
      if (st) st.blockTouch = true;
    }, function () {
      if (st) st.blockTouch = false;
    });
    $("ftQuit").addEventListener("click", function (e) {
      e.preventDefault();
      Ft.askQuit();
      if (e.target && e.target.blur) e.target.blur();
    });
  }
  function bindPress(el, down, up) {
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
      el.classList.add("down");
      down();
    });
    var end = function () {
      el.classList.remove("down");
      if (up) up();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("click", function (e) {
      e.preventDefault();
    });
  }
  function setText(el, t) {
    if (el && el.textContent !== t) el.textContent = t;
  }
  function setWidth(el, frac) {
    var w = (clamp(frac, 0, 1) * 100).toFixed(1) + "%";
    if (el.style.width !== w) el.style.width = w;
  }
  function showMsg(html, cls, dur) {
    if (!hud) return;
    hud.msg.className = "ft-msg " + (cls || "");
    hud.msg.innerHTML = html;
    hud.msg.hidden = false;
    // Animation neu starten
    void hud.msg.offsetWidth;
    hud.msg.classList.add("pop");
    if (st) st.msgT = dur || 1;
  }
  function setupHudFor() {
    var me = st.me;
    var en = st.en;
    setText($("ftMeName"), st.myName);
    setText($("ftMeIcon"), me.power.Icon);
    setText($("ftEnName"), st.cfg.name);
    setText($("ftEnIcon"), en.power.Icon);
    hud.ghostMe = 1;
    hud.ghostEn = 1;
    hud.lastCombo = 0;
    hud.combo.hidden = true;
    hud.msg.hidden = true;
    hud.root.classList.toggle("pvp", !!st.pvp);
    hud.root.classList.toggle("bigboss", !!st.cfg.boss);
    $("ftPing").hidden = !st.pvp;
    setText($("ftPing"), "📶 …");
    $("ftEmr").hidden = true;
    updatePips();
    hud.root.classList.toggle("train", st.cfg.kind === "training");
    $("ftQuit").textContent = st.cfg.kind === "training" ? "🚪" : "🏳️";
    $("ftQuit").title = st.cfg.kind === "training" ? "Training beenden" : "Aufgeben";
    ["Z", "X", "C", "V"].forEach(function (k) {
      var def = null;
      me.power.Skills.forEach(function (s) {
        if (s.Key === k) def = s;
      });
      var h = hud.sk[k];
      h.ic.textContent = def ? def.Icon : "?";
      h.el.title = def ? def.Name + " – " + Cb.describeSkill(def) : "";
      var locked = me.unlocked.indexOf(k) < 0;
      h.el.classList.toggle("locked", locked);
      h.lock.textContent = locked ? "🔒 M" + Cb.SKILL_UNLOCK[k] : "";
      h.el.style.setProperty("--pc", hexCss(me.power.Color));
    });
  }
  function updatePips() {
    var p = $("ftPips");
    if (!p || !st) return;
    if (st.need < 2) {
      p.innerHTML = '<span class="ft-vs">VS</span>';
      return;
    }
    var h = "";
    for (var i = st.need - 1; i >= 0; i--) h += '<i class="me' + (st.wins[0] > i ? " on" : "") + '"></i>';
    h += "<b>R" + st.round + "</b>";
    for (var j = 0; j < st.need; j++) h += '<i class="en' + (st.wins[1] > j ? " on" : "") + '"></i>';
    p.innerHTML = h;
  }
  function updateHud(dt) {
    var me = st.me;
    var en = st.en;
    var mf = me.hp / me.maxHp;
    var ef = en.hp / en.maxHp;
    hud.ghostMe = mf < hud.ghostMe ? Math.max(mf, hud.ghostMe - dt * 0.35) : mf;
    hud.ghostEn = ef < hud.ghostEn ? Math.max(ef, hud.ghostEn - dt * 0.35) : ef;
    setWidth(hud.meFill, mf);
    setWidth(hud.meGhost, hud.ghostMe);
    setWidth(hud.enFill, ef);
    setWidth(hud.enGhost, hud.ghostEn);
    setText(hud.meHp, Math.ceil(me.hp) + " / " + Math.round(me.maxHp));
    setText(hud.enHp, Math.ceil(en.hp) + " / " + Math.round(en.maxHp));
    setWidth(hud.meGuard, me.guard / 50);
    setWidth(hud.enGuard, en.guard / 50);
    hud.meFill.classList.toggle("low", mf < 0.3);
    hud.enFill.classList.toggle("low", ef < 0.3);
    if (st.limit > 0) {
      var left = Math.max(0, Math.ceil(st.limit - st.fightT));
      setText(hud.timer, Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2));
      hud.timer.classList.toggle("low", left <= 10);
    } else setText(hud.timer, "∞");
    // Kombo-Zähler
    var c = me.chain;
    if (c !== hud.lastCombo) {
      if (c >= 2) {
        hud.combo.hidden = false;
        setText(hud.comboN, String(c));
        hud.combo.classList.remove("pop");
        void hud.combo.offsetWidth;
        hud.combo.classList.add("pop");
        hud.combo.classList.toggle("hot", c >= 8);
      } else if (c === 0) hud.combo.hidden = true;
      hud.lastCombo = c;
    }
    // Abklingzeiten
    ["Z", "X", "C", "V"].forEach(function (k) {
      var h = hud.sk[k];
      var def = Cb.skillDef(me.power.Id, k);
      var left2 = me.cds[k] || 0;
      var frac = def && left2 > 0 ? left2 / def.Cd : 0;
      var sig = frac > 0 ? Math.round(frac * 60) : 0;
      if (h.sig !== sig) {
        h.sig = sig;
        h.cd.style.setProperty("--p", frac.toFixed(3));
        h.el.classList.toggle("cool", frac > 0);
        if (frac === 0 && h.wasCool && me.unlocked.indexOf(k) >= 0) {
          h.el.classList.remove("ready");
          void h.el.offsetWidth;
          h.el.classList.add("ready");
        }
        h.wasCool = frac > 0;
      }
      setText(h.cdt, left2 > 0 ? (left2 >= 1 ? Math.ceil(left2) : left2.toFixed(1)) : "");
    });
    var dl = me.dashCd / Cb.DASH.Cd;
    hud.dash.classList.toggle("cool", dl > 0);
    hud.dash.style.setProperty("--p", dl.toFixed(3));
    if (st.msgT > 0) {
      st.msgT -= dt;
      if (st.msgT <= 0) hud.msg.hidden = true;
    }
  }

  // ------------------------------------------------------------------
  // Eingaben
  // ------------------------------------------------------------------
  var SKILL_CODES = { KeyZ: "Z", KeyY: "Z", Digit1: "Z", Numpad1: "Z", KeyX: "X", Digit2: "X", Numpad2: "X", KeyC: "C", Digit3: "C", Numpad3: "C", KeyV: "V", Digit4: "V", Numpad4: "V" };
  function queueSkill(k) {
    if (!st) return;
    if (st.me.unlocked.indexOf(k) < 0) {
      U.toast("🔒 " + k + " wird ab Meisterschaft " + Cb.SKILL_UNLOCK[k] + " frei – kämpfe mit dieser Kraft!", "info");
      return;
    }
    if (st.me.cds[k] > 0) {
      var b = hud.sk[k].el;
      b.classList.remove("nope");
      void b.offsetWidth;
      b.classList.add("nope");
      return;
    }
    st.queue.skill = k;
  }
  var hook = {
    active: function () {
      return !!st;
    },
    update: function (dt) {
      update(dt);
    },
    tick: function (dt) {
      tickAlways(dt);
    },
    key: function (e, down) {
      if (!st) return false;
      var code = e.code;
      if (U.popupIsOpen && U.popupIsOpen()) return false;
      if (down && !e.repeat && (code === "Space" || code === "Enter" || code === "KeyE" || code === "Escape") && trySkip()) return true;
      if (SKILL_CODES[code]) {
        if (down && !e.repeat) queueSkill(SKILL_CODES[code]);
        return true;
      }
      if (code === "KeyF" || code === "KeyJ") {
        if (down && !e.repeat) st.queue.m1 = true;
        st.m1Key = down;
        return true;
      }
      if (code === "KeyQ" || code === "KeyK" || code === "ShiftLeft" || code === "ShiftRight") {
        if (down && !e.repeat) st.queue.dash = true;
        return true;
      }
      if (code === "KeyR" || code === "KeyG" || code === "KeyL") {
        st.blockKey = down;
        return true;
      }
      if (code === "KeyE") return true;
      return false;
    },
    pointer: function (down) {
      if (!st) return;
      if (down && trySkip()) return;
      if (down) st.queue.m1 = true;
      st.m1Held = down;
    },
    tap: function () {
      if (st && !trySkip()) st.queue.m1 = true;
    },
  };

  function readMove() {
    var k = X.input.keys;
    var f = 0;
    var s = 0;
    if (k.KeyW || k.ArrowUp) f += 1;
    if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1;
    if (k.KeyA || k.ArrowLeft) s -= 1;
    f += X.input.jy;
    s += X.input.jx;
    var len = Math.sqrt(f * f + s * s);
    if (len > 1) {
      f /= len;
      s /= len;
    }
    var yaw = X.cam.yaw;
    var fx = -Math.sin(yaw);
    var fz = -Math.cos(yaw);
    var rx = Math.cos(yaw);
    var rz = -Math.sin(yaw);
    return { x: fx * f + rx * s, z: fz * f + rz * s };
  }

  // ------------------------------------------------------------------
  // Duell starten / beenden
  // ------------------------------------------------------------------
  /**
   * cfg: { kind: ladder|manager|training|pvp, stage, name, rarity, bot (Werte),
   *        boss, manager, dummy, pvp: { id, n, host, power, hp } }
   */
  Ft.start = function (cfg) {
    libs();
    if (!W || !W.ok) {
      U.toast("⚔️ Duelle gibt es nur in der 3D-Welt.", "warn");
      return false;
    }
    if (st) return false;
    if (cfg.stake && !IM.Items.putIn(cfg.stake.mine, cfg.name)) {
      U.toast("Dein Einsatz ist nicht mehr da.", "warn");
      return false;
    }
    if (!ready) Ft.onWorldReady();
    X = W.internals();
    THREE = X.THREE;
    if (!projV) projV = new THREE.Vector3();
    buildHud();
    if (W.mineView) W.toggleMineView(false);
    if (U.panel) U.closePanel();
    lastCfg = cfg;
    var data = Cb.data();
    var stats = Cb.playerStats(data);
    var Ar = { x: A.x, z: A.z, r: A.r - 1.5 };
    var sim = new Cb.Sim({ arena: Ar });
    var ch = cfg.pvp ? {} : Ft.cheat;
    Ft.cancelQuick(true);
    var side = cfg.pvp && !cfg.pvp.host ? 1 : -1;
    var myName = IM.Net && IM.Net.myName ? IM.Net.myName() : "Du";
    var me = sim.addFighter({ id: "me", name: myName, team: 0, x: A.x + side * 16, z: A.z, face: side < 0 ? Math.PI / 2 : -Math.PI / 2, hp: Math.round(stats.hp * (!cfg.pvp && cfg.kind !== "training" && IM.Items.take("potion") ? 1.3 : 1)), mult: stats.mult * (ch.hit ? 60 : 1), power: stats.power, unlocked: ch.noCd ? Cb.KEYS.slice() : stats.unlocked, god: !!ch.god, noCd: !!ch.noCd });
    var en;
    if (cfg.pvp) {
      en = sim.addFighter({ id: "en", name: cfg.name, team: 1, x: A.x - side * 16, z: A.z, face: side < 0 ? -Math.PI / 2 : Math.PI / 2, hp: cfg.pvp.hp, power: cfg.pvp.power, unlocked: ["Z", "X", "C", "V"], remote: true });
    } else {
      var b = cfg.bot;
      en = sim.addFighter({ id: "en", name: cfg.name, team: 1, x: A.x - side * 16, z: A.z, face: Math.PI * -0.5, hp: b.Hp, mult: b.Dmg || 1, power: b.Power, unlocked: Cb.KEYS.slice(0, b.Skills === undefined ? 4 : b.Skills), bot: b, rad: cfg.rad || 0, armor: !!cfg.armor });
    }
    st = {
      cfg: cfg,
      sim: sim,
      me: me,
      en: en,
      myName: myName,
      pvp: cfg.pvp || null,
      phase: "intro",
      round: 1,
      wins: [0, 0],
      need: (cfg.pvp && !cfg.raid) || cfg.kind === "quick" ? 2 : 1,
      draw: false,
      spots: { me: { x: me.x, z: me.z, face: me.face }, en: { x: en.x, z: en.z, face: en.face } },
      cut: null,
      cutQ: [],
      seq: null,
      pose: {},
      introDone: 0,
      snaps: [],
      toff: null,
      ping: 0,
      pingT: 0,
      yawFree: 0,
      lastYaw: null,
      t: 0,
      fightT: 0,
      limit: cfg.limit ? cfg.limit : cfg.kind === "training" ? 0 : cfg.pvp ? TIME_PVP : TIME_BOT,
      queue: { m1: false, skill: null, dash: false },
      m1Held: false,
      m1Key: false,
      blockKey: false,
      blockTouch: false,
      jumpLatch: false,
      stop: 0,
      slow: 1,
      texts: [],
      projVis: {},
      zoneVis: {},
      castLbl: {},
      msgT: 0,
      victor: null,
      sendT: 0,
      lastRecv: now(),
      hitWin: { t: now(), n: 0 },
      remoteTarget: null,
      cdCount: 3,
      done: false,
      saved: { yaw: X.cam.yaw, pitch: X.cam.pitch, dist: X.cam.dist },
    };
    // Figuren
    var myLook = IM.Look.mine();
    myLook.pickaxe = false;
    var pm = Mdl.human(myLook, { hi: true });
    pm.traverse(function (c) {
      if (c.isMesh) c.castShadow = true;
    });
    pm.rotation.order = "YXZ";
    X.dynGroup.add(pm);
    X.player.model.visible = false;
    st.vis = {};
    st.vis.me = { g: pm, kind: "human", base: pm.scale.x || 1, h: 6.2, phase: 0, hitT: 0, koT: 0, ex: fighterExtras(me, 0) };
    armFighter(st.vis.me, me);
    var eg = enemyModel(cfg);
    eg.rotation.order = "YXZ";
    var ebase = cfg.scale || (cfg.boss ? 1.75 : 1);
    eg.scale.setScalar(ebase);
    X.dynGroup.add(eg);
    st.vis.en = { g: eg, kind: eg.userData.kind || "human", base: ebase, h: cfg.h || (cfg.boss ? 10 : 6.2), phase: 0, hitT: 0, koT: 0, ex: cfg.dummy ? null : fighterExtras(en, 1), own: true };
    if (!cfg.dummy && !cfg.golem) armFighter(st.vis.en, en);
    if (st.vis.en.ex && cfg.rad) st.vis.en.ex.ring.scale.setScalar(2.2 + cfg.rad);
    st.enLabel = X.addLabel("wl-fighter", '<div class="wf-name">' + esc(cfg.name) + '</div><div class="wf-bar"><i></i></div>', en.x, 8, en.z, 999);
    st.enLabel.always = true;
    st.enLabel.el.classList.toggle("train", cfg.kind === "training");
    st.enBar = st.enLabel.el.querySelector(".wf-bar i");
    // Spieler an den Start
    X.player.p.set(me.x, 0.05, me.z);
    X.player.v.set(0, 0, 0);
    X.player.face = me.face;
    X.player.climbing = false;
    X.cam.yaw = Math.atan2(me.x - en.x, me.z - en.z) + 0.42;
    X.cam.pitch = 0.42;
    X.cam.dist = 22;
    X.clearInput();
    W.hideRemote = {};
    if (cfg.pvp) W.hideRemote[cfg.pvp.id] = true;
    setupHudFor();
    hud.root.hidden = false;
    doc.body.classList.add("infight");
    if (npc) {
      npc.sign.hideFight = true;
      npc.label.hideFight = true;
    }
    if (S && S.cheer) S.cheer(0.6);
    if (Au) Au.music("battle", 1);
    // Bei Revanche und Training nur der kurze Auftritt (im PvP immer gleich lang)
    introSeq(cfg.pvp ? !!cfg.pvp.rematch : !!cfg.again || cutsOpt() < 1 || cfg.kind === "training");
    return true;
  };

  function cleanup() {
    if (!st) return;
    var s0 = st;
    if (st.cut || W.cine) endCut(true);
    fcClear();
    if (fcui) fcui.root.hidden = true;
    if (IM.Vfx) IM.Vfx.clear();
    if (Au) Au.music(null);
    st = null;
    Object.keys(s0.projVis).forEach(function (id) {
      X.scene.remove(s0.projVis[id].o);
      disposeObj(s0.projVis[id].o);
    });
    clearFx();
    s0.texts.forEach(function (t) {
      if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
    });
    Object.keys(s0.castLbl).forEach(function (k) {
      X.removeLabel(s0.castLbl[k].L);
    });
    X.removeLabel(s0.enLabel);
    removeExtras(s0.vis.me.ex);
    if (s0.vis.en.ex) removeExtras(s0.vis.en.ex);
    X.dynGroup.remove(s0.vis.en.g);
    X.disposeTree(s0.vis.en.g);
    X.dynGroup.remove(s0.vis.me.g);
    X.disposeTree(s0.vis.me.g);
    X.player.model.visible = true;
    X.player.p.set(A.x + A.wall + 18, 0.05, A.z + (Math.random() - 0.5) * 4);
    X.player.v.set(0, 0, 0);
    X.player.face = -Math.PI / 2;
    X.cam.yaw = Math.PI / 2;
    X.cam.pitch = s0.saved.pitch;
    X.cam.dist = s0.saved.dist;
    X.cam.shake = 0;
    X.clearInput();
    W.hideRemote = {};
    hud.root.hidden = true;
    doc.body.classList.remove("infight");
    if (npc) {
      npc.sign.hideFight = false;
      npc.label.hideFight = false;
    }
    if (S && S.cheer) S.cheer(0);
  }

  function finish(won, why) {
    if (!st || st.done) return;
    st.done = true;
    var s0 = st;
    var cfg = s0.cfg;
    var stats = { hits: s0.me.stats.hits, dmg: Math.round(s0.me.stats.dmg), best: s0.me.stats.best, time: Math.round(s0.fightT), parries: s0.me.stats.parries, wins: s0.wins.slice(), need: s0.need };
    var r = null;
    var pay = !(cfg.kind === "training" && !won);
    if (cfg.before && cfg.before(won, why) === false) pay = false;
    if (pay) {
      r = Cb.finishDuel({ kind: cfg.kind, stage: cfg.stage || 0, won: won, power: s0.me.power.Id, hits: s0.me.stats.hits, parries: s0.me.stats.parries, oppRating: cfg.pvp ? cfg.pvp.rating : null, oppStreak: cfg.pvp ? cfg.pvp.streak || 0 : 0 });
    }
    if (s0.pvp && why === "quit" && !won && s0.phase !== "end") sendDuel(s0.pvp.id, { k: "quit", n: s0.pvp.n });
    cleanup();
    if (cfg.kind === "training" && !won) {
      U.toast("🥊 Training beendet. Treffer: " + stats.hits + " · Schaden: " + stats.dmg, "info");
      return;
    }
    var extra = "";
    if (cfg.stake) extra = IM.Items.settle(won, cfg.stake.theirs, cfg.name);
    if (won && pay && !cfg.stake) r.Items = IM.Items.drop(cfg.kind, cfg.stage || 0, r.First);
    if (cfg.onEnd) {
      try {
        extra += cfg.onEnd(won, why, stats) || "";
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    showResult(cfg, won, r, stats, why, extra);
  }

  /** Nur für den Admin: gegen Bots (nie im PvP) */
  Ft.cheat = { god: false, noCd: false, hit: false };
  Ft.askQuit = function () {
    if (!st || st.done) return;
    if (st.cfg.kind === "training") {
      finish(false, "quit");
      return;
    }
    U.confirm("Willst du wirklich aufgeben? Das zählt als Niederlage." + (st.cfg.stake ? " Dein Einsatz ist dann weg!" : ""), function () {
      if (st) finish(false, "quit");
    }, "🏳️ Aufgeben");
  };
  Ft.active = function () {
    return !!st;
  };

  function showResult(cfg, won, r, stats, why, extra) {
    var c = Cb.data();
    var html = '<div class="popup duel-res ' + (won ? "win" : "lose") + '">';
    var world = cfg.kind === "boss";
    html += "<h2>" + (won ? (world ? "🐲 BOSS BESIEGT!" : "🏆 SIEG!") : world ? "⏱️ ENTKOMMEN" : "💥 NIEDERLAGE") + "</h2>";
    html += '<div class="face">' + (won ? (world ? "🐲" : cfg.kind === "raid" ? "🥷" : cfg.boss ? "👑" : "🥇") : world ? "😤" : "😵") + "</div>";
    html += '<p class="dr-vs">gegen <b>' + esc(cfg.name) + "</b>" + (why === "time" ? " · ⏱️ Zeit abgelaufen" : why === "left" ? " · Gegner hat das Spiel verlassen" : why === "quit" && won ? " · Gegner hat aufgegeben" : "") + (stats.need > 1 ? " · " + stats.wins[0] + ":" + stats.wins[1] + " Runden" : "") + "</p>";
    if (extra) html += extra;
    if (r) {
      html += '<div class="dr-rew">';
      if (r.Rating) html += '<span class="dr-pill ' + (r.Rating < 0 ? "neg" : "") + '">📈 ' + (r.Rating > 0 ? "+" : "") + r.Rating + " Rating</span>";
      if (r.Trophies) html += '<span class="dr-pill ' + (r.Trophies < 0 ? "neg" : "") + '">🏆 ' + (r.Trophies > 0 ? "+" : "") + r.Trophies + "</span>";
      if (r.Bounty) html += '<span class="dr-pill gem">🎯 Kopfgeld +' + r.Bounty + " 🏆</span>";
      if (r.Cash) html += '<span class="dr-pill">💵 +' + esc(U.h.money(r.Cash)) + "</span>";
      if (r.Gems) html += '<span class="dr-pill gem">💎 +' + r.Gems + "</span>";
      if (r.Xp) html += '<span class="dr-pill">⭐ +' + r.Xp + " XP</span>";
      if (r.Cxp) html += '<span class="dr-pill">✨ +' + r.Cxp + " Meisterschaft</span>";
      html += "</div>";
      if (r.Items) html += IM.Items.dropHtml(r.Items);
      if (r.RatingNow) {
        var ti = Cb.tier(r.RatingNow);
        html += '<div class="dr-tier" style="--tc:' + ti.Color + '"><span>' + U.bild("obj:rg" + ti.Name, ti.Icon) + "</span><div><b>" + ti.Name + " · " + r.RatingNow + '</b><div class="bar"><i style="width:' + Math.round(ti.frac * 100) + '%"></i></div></div></div>';
        if (r.TierUp) html += '<p class="dr-new big">🎉 Aufstieg: ' + r.TierUp.Icon + " " + r.TierUp.Name + "!</p>";
      }
      if (r.First && cfg.kind === "ladder") html += '<p class="dr-new">🎉 Erster Sieg gegen ' + esc(cfg.name) + "! Doppelte Pokale" + (r.Gems ? " und Gems" : "") + ".</p>";
      if (r.MasteryUp) html += '<p class="dr-new">✨ ' + esc(Cb.power(c.Power).Icon + " " + Cb.power(c.Power).Name) + "-Meisterschaft Stufe " + r.MasteryUp + "!</p>";
      if (r.NewSkills && r.NewSkills.length) {
        r.NewSkills.forEach(function (k) {
          var d = Cb.skillDef(c.Power, k);
          if (d) html += '<p class="dr-new big">🔓 Neue Kraft: <b>' + k + " – " + esc(d.Icon + " " + d.Name) + "</b></p>";
        });
      }
      if (r.CLevelUp) html += '<p class="dr-new">💪 Kampf-Level ' + r.CLevelUp + " – mehr Leben!</p>";
      if (c.Streak >= 2 && won) html += '<p class="dr-new">🔥 Siegesserie: ' + c.Streak + "</p>";
    }
    html += '<div class="dr-stats"><span>👊 ' + stats.hits + " Treffer</span><span>💥 " + stats.dmg + " Schaden</span><span>🔗 beste Kombo " + stats.best + "</span>" + (stats.parries ? "<span>✨ " + stats.parries + "× perfekt geblockt</span>" : "") + "</div>";
    html += '<div class="btns">';
    if (cfg.kind === "ladder" && won && cfg.stage + 1 < Cb.LADDER.length) html += U.h.btn("btn-gold btn-big", "➡️ Nächster Gegner", "duelNext");
    var special = cfg.raid || cfg.kind === "raid" || world;
    if (special) html += U.h.btn("btn-gold btn-big", world ? "🐲 Zum Weltboss" : "🥷 Überfälle", "duelMenu", world ? "boss" : "raid");
    if (cfg.kind === "pvp" && !special) html += U.h.btn("btn-green btn-big", "🔁 Revanche", "duelRematch", cfg.pvp.id);
    if ((cfg.kind === "pvp" && !special) || cfg.kind === "quick") html += U.h.btn("btn-gold btn-big", "⚡ Nächster Gegner", "duelQuick");
    if (cfg.kind !== "pvp" && !special) html += U.h.btn(won ? "btn-blue btn-big" : "btn-green btn-big", "🔁 " + (won ? "Nochmal" : "Revanche"), "duelAgain");
    if (!special) html += U.h.btn("btn-purple btn-big", "⚔️ Arena-Menü", "duelMenu");
    html += U.h.btn("btn-blue btn-big", "✔️ Weiter", "popupClose");
    html += "</div></div>";
    U.popup(html, { front: true, sound: won ? "coins" : "none" });
    if (won && U.confetti) U.confetti(won && cfg.boss ? 140 : 70);
  }

  // ------------------------------------------------------------------
  // Jedes Bild
  // ------------------------------------------------------------------
  function tickAlways(dt) {
    if (!ready) return;
    // Kampfmeister bewegt sich etwas
    if (npc) {
      npc.t += dt;
      var mode = Math.sin(npc.t * 0.35) > 0.6 ? "cheer" : "guard";
      Mdl.animHuman(npc.g, npc.t, mode, 1);
    }
    if (!st) {
      if (fx.length) updateFx(dt);
    }
    // Einladungen verfallen
    var t = now();
    tickQuick(t);
    if (pendingOut && t - pendingOut.t > (pendingOut.ttl || 20)) {
      U.toast("⌛ " + pendingOut.name + " hat nicht geantwortet.", "info");
      pendingOut = null;
    }
    if (pendingIn && t - pendingIn.t > (pendingIn.ttl || 20)) {
      if (pendingIn.stake) {
        sendDuel(pendingIn.id, { k: "dec", n: pendingIn.n });
        IM.Items.dropChoice();
      }
      pendingIn = null;
      if (U.popupIsOpen() && $("popupLayer").querySelector("[data-action=duelAccept],[data-action=duelStakeAnswer]")) U.closePopup();
    }
  }

  function update(dt) {
    var s = st;
    var me = s.me;
    var en = s.en;
    var clockT = X.clock();
    s.t += dt;
    var paused = !s.pvp && s.cfg.kind !== "boss" && (U.popupIsOpen() || !!U.panel);
    if (s.cfg.onFrame) s.cfg.onFrame(s);
    if (s.reviveT > 0 && s.phase === "fight") {
      s.reviveT -= dt;
      if (s.reviveT <= 0) revive();
      else {
        var rs = Math.ceil(s.reviveT);
        if (rs !== s.reviveN) {
          s.reviveN = rs;
          showMsg("😵 Zurück in " + rs, "", 1.1);
        }
      }
    }
    // Zeitlupe & Treffer-Stopp
    var sdt = dt;
    if (s.stop > 0) {
      s.stop -= dt;
      sdt *= 0.08;
    }
    sdt *= s.slow;
    if (paused) sdt = 0;
    // Szenen laufen in echter Zeit; bei "freeze" steht der Kampf
    if (s.seq) s.seq.t += dt;
    if (s.cut) {
      if (s.cut.freeze) sdt = 0;
      s.cut.t += dt;
      if (s.cut.t >= s.cut.dur) endCut();
      if (!st) return;
    }
    // Eingaben -> Kämpfer
    var inp = me.inp;
    if (s.phase === "fight" && !paused && !(s.cut && s.cut.freeze)) {
      var mv = readMove();
      inp.mx = mv.x;
      inp.mz = mv.z;
      if (s.queue.m1 || s.m1Held || s.m1Key) inp.m1 = true;
      if (s.queue.skill) inp.skill = s.queue.skill;
      if (s.queue.dash) inp.dash = true;
      inp.block = !!(s.blockKey || s.blockTouch);
      var wantJ = !!(X.input.keys.Space || X.input.jumpHeld);
      if (wantJ && !s.jumpLatch) inp.jump = true;
      s.jumpLatch = wantJ;
    } else {
      inp.mx = 0;
      inp.mz = 0;
      inp.block = false;
    }
    if (!(s.cut && s.cut.freeze)) {
      s.queue.m1 = false;
      s.queue.skill = null;
      s.queue.dash = false;
    }
    if (s.phase === "fight" && !s.cut) followCam(dt);
    // Phasen
    if (s.phase === "intro") {
      var it = s.introDone ? s.t - s.introDone : -1;
      var cd = 3 - Math.floor(it / 0.55);
      if (it >= 0 && cd !== s.cdShown && cd >= 1 && cd <= 3) {
        s.cdShown = cd;
        showMsg(String(cd), "count", 0.52);
        play("fCount");
      }
      if (it >= 1.65) {
        s.phase = "fight";
        showMsg("KÄMPFT!", "go", 0.8);
        play("fGo");
        if (S && S.cheer) S.cheer(1);
      }
      // Bots warten
      en.inp.mx = 0;
      en.inp.mz = 0;
    }
    if (s.pvp) {
      pvpUpdateRemote(dt);
      if (!st) return;
      pvpSend(dt);
    }
    if (s.phase === "fight" || s.phase === "ko" || s.phase === "end") {
      if (s.phase === "fight" && !paused && !(s.cut && s.cut.freeze)) s.fightT += dt;
      if (s.phase === "fight" && en.bot && en.bot.Dummy) {
        // Puppe heilt sich langsam (Training ohne Ende)
        en.hp = Math.min(en.maxHp, en.hp + dt * 6);
      }
      var n = Math.max(1, Math.ceil(sdt / 0.02));
      for (var i = 0; i < n; i++) {
        s.sim.step(sdt / n);
      }
      handleEvents(s.sim.drain());
      if (!st) return; // beendet (z. B. Netz)
      // Zeit abgelaufen
      if (s.phase === "fight" && s.limit > 0 && s.fightT >= s.limit) timeUp();
    }
    if (s.phase === "ko") {
      s.koT += dt;
      s.slow = s.koT < 0.16 ? 0.02 : s.koT < 1.35 ? 0.2 : 0.9;
    }
    if (s.phase === "fight" && Au && s.cfg.kind === "boss") {
      if (s.mus !== 3) {
        s.mus = 3;
        Au.level(3);
      }
    } else if (s.phase === "fight" && Au) {
      var low = Math.min(me.hp / me.maxHp, en.hp / en.maxHp);
      var lv = low < 0.3 ? 3 : low < 0.65 ? 2 : 1;
      if (lv !== s.mus) {
        s.mus = lv;
        Au.level(lv);
      }
    }
    // Figuren
    animFighter(s.vis.me, me, dt, clockT);
    animFighter(s.vis.en, en, dt, clockT);
    X.player.p.set(me.x, me.y + 0.05, me.z);
    X.player.face = me.face;
    X.player.speed = me.speedMove || 0;
    X.player.onGround = me.y <= 0.05;
    // Gegner-Leiste
    st.enLabel.pos.set(en.x, en.y + s.vis.en.h + 1.6, en.z);
    var ef = (clamp(en.hp / en.maxHp, 0, 1) * 100).toFixed(1) + "%";
    if (st.enBar.style.width !== ef) st.enBar.style.width = ef;
    st.enLabel.el.style.visibility = en.ko ? "hidden" : "";
    // Kamera: hinter mir, Blick zum Gegner (wenn nicht selbst gedreht)
    if (Date.now() - (X.cam.dragAt || 0) > 1400 && !en.ko) {
      // leicht seitlich (über die Schulter), damit man den Gegner sieht
      var want = Math.atan2(me.x - en.x, me.z - en.z) + 0.42;
      var dist = Math.hypot(me.x - en.x, me.z - en.z);
      if (dist > 2.5 && !me.ko) X.cam.yaw += angDiff(want, X.cam.yaw) * Math.min(1, dt * (s.phase === "intro" ? 6 : 2.2));
    }
    syncProjs(dt);
    updateFx(dt);
    updateCastLabels(dt);
    updateTexts(dt);
    updateHud(dt);
  }

  /** Kamera dreht sich von selbst mit, bis man sie selbst bewegt */
  function followCam(dt) {
    var s = st;
    var c = X.cam;
    if (s.lastYaw === null) s.lastYaw = c.yaw;
    if (Math.abs(angDiff(c.yaw, s.lastYaw)) > 0.004) s.yawFree = 1.6;
    s.yawFree = Math.max(0, s.yawFree - dt);
    if (s.yawFree <= 0 && !(Au && Au.opts && Au.opts.lock === false)) {
      var sep = Math.hypot(s.en.x - s.me.x, s.en.z - s.me.z);
      if (sep > 2.5) {
        // je näher, desto weiter schaut die Kamera über die Schulter
        var want = Math.atan2(s.me.x - s.en.x, s.me.z - s.en.z) + 0.3 + 0.55 * (1 - clamp((sep - 4) / 9, 0, 1));
        c.yaw += angDiff(want, c.yaw) * (1 - Math.exp(-dt * 2.6));
      }
    }
    s.lastYaw = c.yaw;
  }

  /** Weltboss: nach dem K.O. steht man wieder auf */
  function revive() {
    var s = st;
    var me = s.me;
    s.reviveT = 0;
    s.sim.over = false;
    s.sim.winner = null;
    var a = Math.atan2(me.x - s.en.x, me.z - s.en.z);
    me.ko = false;
    me.hp = me.maxHp;
    me.x = A.x + Math.sin(a) * 26;
    me.z = A.z + Math.cos(a) * 26;
    me.y = me.vy = me.kx = me.kz = 0;
    me.act = null;
    me.stunT = me.freezeT = me.slowT = me.slow = 0;
    me.iT = 2.2;
    me.guard = 50;
    me.anim = "idle";
    me.hitsTaken = me.combo = 0;
    s.vis.me.koT = 0;
    if (IM.Vfx) {
      IM.Vfx.column(me.x, 0, me.z, 2.4, 30, { color: me.power.Color, core: 0xffffff, life: 0.7, op: 0.5 });
      IM.Vfx.shock(me.x, me.z, 10, me.power.Color, 0.5);
    }
    sfx("fanfare", 0.4);
    showMsg("WEITER!", "go", 0.8);
  }
  Ft.textAt = function (x, y, z, html, cls, life) {
    if (st) textAt(x, y, z, html, cls, life);
  };

  function timeUp() {
    var s = st;
    if (s.cfg.kind === "boss") {
      if (s.me.ko) revive();
      endByTime(false);
      return;
    }
    var mf = s.me.hp / s.me.maxHp;
    var ef = s.en.hp / s.en.maxHp;
    if (s.pvp && !s.pvp.host) {
      // Gast wartet kurz auf die Entscheidung des Gastgebers
      if (s.fightT < s.limit + 4) return;
    }
    var won = mf > ef;
    if (s.pvp && s.pvp.host) sendDuel(s.pvp.id, { k: "to", n: s.pvp.n, r: s.round, w: won ? 0 : 1 });
    endByTime(won);
  }
  function endByTime(won) {
    var s = st;
    if (!s || s.phase !== "fight") return;
    s.why = "time";
    if (won) s.sim.knockOut(s.en, s.me);
    else s.sim.knockOut(s.me, s.en);
    handleEvents(s.sim.drain());
  }

  // ------------------------------------------------------------------
  // Ereignisse aus der Simulation -> Bild & Ton
  // ------------------------------------------------------------------
  function fighter(id) {
    return st.sim.get(id);
  }
  function visOf(id) {
    return id === "me" ? st.vis.me : id === "en" ? st.vis.en : null;
  }
  function castLabel(f, def) {
    var old = st.castLbl[f.id];
    if (old) X.removeLabel(old.L);
    var L = X.addLabel("wl-cast" + (f.id === "me" ? " me" : ""), '<div class="wc">' + esc(def.Icon + " " + def.Name) + "</div>", f.x, f.y + 8, f.z, 999);
    L.always = true;
    st.castLbl[f.id] = { L: L, t: 0, f: f };
  }
  function updateCastLabels(dt) {
    Object.keys(st.castLbl).forEach(function (k) {
      var c = st.castLbl[k];
      c.t += dt;
      var v = visOf(c.f.id);
      c.L.pos.set(c.f.x, c.f.y + (v ? v.h : 6) + 3.2 + c.t * 1.2, c.f.z);
      if (c.t > 1.1) {
        X.removeLabel(c.L);
        delete st.castLbl[k];
      }
    });
  }

  function handleEvents(list) {
    for (var i = 0; i < list.length; i++) {
      if (!st) return;
      try {
        onEvent(list[i]);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
  }

  function onEvent(e) {
    var s = st;
    var f;
    switch (e.type) {
      case "m1":
        f = fighter(e.id);
        if (f) swing(f, e.idx);
        if (e.id === "me" && s.pvp) pvpAtk("m1", e.idx);
        break;
      case "cast":
        f = fighter(e.id);
        if (!f) break;
        var def = f.act && f.act.def;
        if (def) castLabel(f, def);
        // Aufladen: leuchtende Kugel in den Händen
        (function (ff, col, w) {
          var g = geos();
          var m = mesh(g.sphere, glowMat(col, 0.9, 2));
          addFx(m, Math.max(0.12, w), function (ee, k) {
            m.position.set(ff.x + Math.sin(ff.face) * 1.6, ff.y + 3.4, ff.z + Math.cos(ff.face) * 1.6);
            m.scale.setScalar(0.3 + k * 0.9);
            m.material.opacity = 0.5 + 0.5 * k;
          });
        })(f, e.color, e.windup || 0.15);
        sparks(f.x, f.y + 3, f.z, 8, e.color, { speed: 4, up: 4, life: 0.4 });
        play("fCast");
        if (e.id === "me" && s.pvp) pvpAtk("sk", e.key);
        if (def && (e.key === "V" || e.key === "C")) ultScene(f, def);
        break;
      case "dash":
        f = fighter(e.id);
        sparks(e.x, 0.6, e.z, 10, 0xffffff, { speed: 6, up: 3, life: 0.35, size: 0.4 });
        if (f) {
          ghostTrail(f, 0.24, 0.05);
          if (IM.Vfx) IM.Vfx.shock(e.x, e.z, 3.4, 0xffffff, 0.3);
        }
        if (e.id === "me") X.cam.kick = Math.max(X.cam.kick || 0, 5);
        play("fDash");
        if (e.id === "me" && s.pvp) pvpAtk("dash", null);
        break;
      case "hit":
        onHit(e);
        break;
      case "netHit":
        // Mein Treffer auf den anderen Spieler: Bild sofort, Schaden schickt das Netz
        hitFx(e, e.dmg >= 9 && !e.skill ? true : e.dmg >= 15);
        textAt(e.x, e.y + 1.2, e.z, String(Math.round(e.dmg)), e.dmg >= 15 ? "big" : "", 0.9);
        visOf("en").hitT = 0.16;
        s.stop = Math.max(s.stop, 0.035);
        play(e.dmg >= 15 ? "fHitBig" : "fHit");
        pvpHit(e);
        break;
      case "parry":
        onParry(e);
        break;
      case "miss":
        textAt(e.x, e.y + 1, e.z, "AUSGEWICHEN", "miss", 0.7);
        break;
      case "block":
        sparks(e.x, e.y, e.z, 10, 0x7fd0ff, { speed: 10, up: 4, life: 0.3 });
        textAt(e.x, e.y + 1.2, e.z, "🛡️ " + (e.dmg > 0 ? Math.round(e.dmg) : "BLOCK"), "block", 0.7);
        play("fBlock");
        break;
      case "guardBreak":
        flash(e.x, e.y, e.z, 3, 0xffd24a, 0.25);
        sparks(e.x, e.y, e.z, 24, [0x7fd0ff, 0xffffff], { speed: 16, up: 8 });
        textAt(e.x, e.y + 1.6, e.z, "GUARD BREAK!", "crit", 1.1);
        shake(0.4);
        play("fBreak");
        break;
      case "shieldHit":
        sparks(e.x, e.y, e.z, 6, 0xd86bff, { speed: 8, up: 3, life: 0.3 });
        break;
      case "shieldBreak":
        f = fighter(e.id);
        if (f) {
          shell(f.x, f.y + 2.8, f.z, 5, f.power.Color, 0.3, 1.2);
          sparks(f.x, f.y + 3, f.z, 20, f.power.Color, { speed: 14, up: 6 });
        }
        play("fBreak");
        break;
      case "comboBreak":
        groundRing(e.x, e.z, 8, 0xffffff, 0.45);
        shell(e.x, e.y - 1, e.z, 4.5, 0xffffff, 0.3, 1);
        textAt(e.x, e.y + 1.6, e.z, "KOMBO-BREAKER!", "crit", 1.1);
        play("fBreak");
        break;
      case "ko":
        onKo(e);
        break;
      case "over":
        break;
      case "proj":
        break;
      case "projHit":
        IM.Vfx.flare(e.x, e.y, e.z, 9, { color: e.color, life: 0.18 });
        sparks(e.x, e.y, e.z, 12, [e.color, 0xffffff], { speed: 12, up: 5 });
        if (e.vfx === "ice" || e.vfx === "icebig" || e.vfx === "crystal") IM.Vfx.spikes(e.x, e.z, e.vfx === "icebig" ? 2.6 : 1.4, e.vfx === "icebig" ? 9 : 5, { ice: true, color: e.vfx === "crystal" ? 0xf0a0ff : 0xc8f4ff, rough: 0.06, em: e.color, ei: 0.4, size: e.vfx === "icebig" ? 0.8 : 0.45, life: 0.7, op: 0.9 });
        if (e.vfx === "chain") for (var ci = 0; ci < 4; ci++) IM.Vfx.bolt(e.x, e.y, e.z, e.x + (Math.random() - 0.5) * 9, 0.2, e.z + (Math.random() - 0.5) * 9, { color: 0xffe24a, w: 0.22, life: 0.3 });
        if (e.vfx === "ice" || e.vfx === "icebig") play("fIce");
        break;
      case "projEnd":
        break;
      case "explode":
        IM.Vfx.explosion(e.x, Math.max(1.2, e.y), e.z, e.r * 0.95, e.vfx === "tnt" ? 0xff8a2a : e.color);
        break;
      case "aoe":
        onAoe(e);
        break;
      case "cone":
        onCone(e);
        break;
      case "telegraph":
        telegraph(e.x, e.z, e.r, e.t, e.color);
        break;
      case "blast":
        onBlast(e);
        break;
      case "zone":
        onZone(e);
        break;
      case "zoneEnd":
        if (s.zoneVis[e.zid]) {
          killFx(s.zoneVis[e.zid]);
          delete s.zoneVis[e.zid];
        }
        break;
      case "mine":
        onMine(e);
        break;
      case "shield":
        f = fighter(e.id);
        if (f) {
          IM.Vfx.shock(f.x, f.z, 7, e.color, 0.5);
          IM.Vfx.flare(f.x, f.y + 3, f.z, 16, { color: e.color, life: 0.35 });
          IM.Vfx.spikes(f.x, f.z, 3.4, 9, { ice: true, color: 0xf0a0ff, rough: 0.05, em: 0xb030ff, ei: 0.8, size: 0.8, life: 0.9, op: 0.9 });
          sfx("shatter", 0.5);
          sparks(f.x, f.y + 3, f.z, 18, [e.color, 0xffffff], { speed: 6, up: 6 });
        }
        break;
      case "lunge":
        f = fighter(e.id);
        if (f) {
          (function (ff, col) {
            var acc = 0;
            var dur = ff.act && ff.act.def ? ff.act.def.Dur : 0.5;
            ghostTrail(ff, Math.min(0.45, dur), 0.045);
            IM.Vfx.slash(ff.x, ff.y + 3, ff.z, { yaw: ff.face, tilt: e.vfx === "shadow" ? 0.5 : 0, r: 6.5, color: col, dur: 0.34, width: 0.4, follow: function (g) { g.position.set(ff.x, ff.y + 3, ff.z); } });
            if (e.vfx === "spark") IM.Vfx.bolt(e.x, 3, e.z, e.x + Math.sin(e.face) * 18, 3, e.z + Math.cos(e.face) * 18, { color: 0xffe24a, w: 0.35, life: 0.3, jit: 1.6 });
            addFx(null, dur, function (ee, k, dt) {
              acc += dt;
              if (acc > 0.02) {
                acc = 0;
                sparks(ff.x, ff.y + 2.6, ff.z, hiQ() ? 4 : 2, [col, 0xffffff], { speed: 2, up: 1, life: 0.35, size: 0.7, gravity: 0, spread: 2 });
                if (e.vfx === "gold" && W.emit) W.emit("coin", ff.x, ff.y + 2.5, ff.z, 1, { speed: 6, up: 9, life: 0.9, size: 0.6 });
              }
            });
          })(f, e.color);
        }
        play("fDash");
        break;
      case "teleport":
        puff(e.fromX, e.fromZ, e.color);
        puff(e.x, e.z, e.color);
        play("fZap");
        break;
      case "beam":
        onBeam(e);
        break;
      case "whiff":
        break;
      case "wall":
        IM.Vfx.flare(e.x, e.y, e.z, 20, { color: 0xffffff, life: 0.26 });
        IM.Vfx.shock(e.x, e.z, 8, 0xffe0a0, 0.4);
        chips(e.x, e.y, e.z, 16, 0xb0a080, { speed: 14, up: 9 });
        textAt(e.x, e.y + 2, e.z, "💥 BANDE!", "crit", 1);
        st.stop = Math.max(st.stop, 0.13);
        shake(0.7);
        X.cam.kick = 8;
        play("fHitBig");
        if (S && S.cheer) S.cheer(1);
        break;
      case "land":
        groundRing(e.x, e.z, 4, 0xd8c8a8, 0.35, { boost: 0.8 });
        chips(e.x, 0.3, e.z, 6, 0x8a7a60, { speed: 6, up: 5 });
        shake(0.2, e.x, e.z);
        break;
    }
  }

  function puff(x, z, color) {
    sparks(x, 2.5, z, 22, [color, 0x220033], { speed: 7, up: 4, life: 0.5, size: 0.7, gravity: 0, spread: 2 });
    IM.Vfx.fireball(x, 2.8, z, 2.2, { color: color, hot: color, dark: 0x0a0014, life: 0.42 });
    IM.Vfx.flare(x, 2.8, z, 12, { color: color, life: 0.25 });
    IM.Vfx.shock(x, z, 5, color, 0.4);
  }
  function hitFx(e, big) {
    var Vx = IM.Vfx;
    Vx.flare(e.x, e.y, e.z, big ? 15 : 7.5, { color: e.color, life: big ? 0.24 : 0.15 });
    sparks(e.x, e.y, e.z, big ? 28 : 12, [e.color, 0xffffff, 0xffe08a], { speed: big ? 20 : 12, up: 6, life: 0.4 });
    if (big) {
      Vx.shock(e.x, e.z, 7, e.color, 0.42);
      Vx.slash(e.x, e.y, e.z, { yaw: Math.random() * 6, tilt: Math.random() * 3, r: 4.4, color: 0xffffff, dur: 0.18, width: 0.12 });
    }
  }
  function onParry(e) {
    var s = st;
    var Vx = IM.Vfx;
    var mine = e.id === "me";
    Vx.flare(e.x, e.y, e.z, 26, { color: 0xffffff, core: 0xfff0a0, life: 0.34 });
    Vx.shock(e.x, e.z, 11, 0xffe08a, 0.5);
    sparks(e.x, e.y, e.z, 30, [0xffffff, 0xffd24a], { speed: 22, up: 8, life: 0.45 });
    textAt(e.x, e.y + 2.4, e.z, mine ? "✨ PERFEKT GEBLOCKT!" : "✨ PARIERT!", "crit", 1.2);
    s.stop = Math.max(s.stop, 0.16);
    shake(0.45);
    X.cam.kick = -7;
    sfx("block", 1.2);
    sfx("gong", 0.5);
    if (mine && S && S.cheer) S.cheer(1);
    if (mine && s.pvp) sendDuel(s.pvp.id, { k: "par", n: s.pvp.n, r: s.round, near: e.near ? 1 : 0 });
  }

  function onHit(e) {
    var s = st;
    var tgt = fighter(e.id);
    var v = visOf(e.id);
    if (v) {
      v.hitT = 0.16;
      if (v.kind === "human") {
        Mdl.flinch(v.g, e.big ? 1.5 : 0.95, e.big ? 0.3 : (v.side = -(v.side || 1)), e.big ? 0.5 : 0.32);
      }
    }
    if (v && v.kind === "dummy") v.wob = 1;
    var col = e.color;
    hitFx(e, e.big);
    var mine = e.id === "me";
    var cls = mine ? "hurt" : e.big ? "big" : "";
    if (e.dmg > 0) textAt(e.x, e.y + 1.2, e.z, String(Math.round(e.dmg)), cls, e.big ? 1.1 : 0.85);
    s.stop = Math.max(s.stop, e.big ? 0.11 : 0.045);
    if (e.big) X.cam.kick = mine ? -5 : 6;
    if (e.big && !mine && v && v.g) IM.Vfx.ghost(v.g, 0xffffff, 0.2, 0.5);
    if (mine) shake(e.big ? 0.65 : 0.32);
    else if (e.big) shake(0.3);
    play(e.big ? "fHitBig" : "fHit");
    if (S && S.cheer && e.big) S.cheer(1);
    if (tgt && tgt.id === "en" && e.chain >= 5 && e.chain % 5 === 0) {
      var words = ["NICE!", "SUPER!", "WAHNSINN!", "UNAUFHALTBAR!", "LEGENDÄR!"];
      textAt(e.x, e.y + 3, e.z, words[Math.min(words.length - 1, e.chain / 5 - 1)], "crit", 1.1);
    }
  }

  function onKo(e) {
    var s = st;
    if (s.phase === "ko") return;
    // Weltboss: man fällt nur kurz um
    if (s.cfg.revive && e.id === "me" && s.why !== "time" && s.why !== "quit") {
      s.reviveT = s.cfg.revive;
      s.reviveN = 0;
      s.sim.over = false;
      s.sim.winner = null;
      if (s.cut) {
        endCut(true);
        fcClear();
        s.pose = {};
      }
      s.cutQ = [];
      shake(0.8);
      play("fKo");
      return;
    }
    s.phase = "ko";
    s.koT = 0;
    s.victor = e.id === "me" ? "en" : "me";
    if (!s.why) s.why = "ko";
    // laufende Szenen abbrechen, der K.O. hat Vorrang
    s.cutQ = [];
    if (s.cut) {
      endCut(true);
      fcClear();
      s.pose = {};
    }
    s.seq = null;
    IM.Vfx.dark(0, 0.3);
    IM.Vfx.flare(e.x, e.y + 1, e.z, 40, { color: 0xffffff, life: 0.4 });
    IM.Vfx.shock(e.x, e.z, 18, 0xffffff, 0.8);
    IM.Vfx.crack(e.x, e.z, 7, 0xffd24a, 3);
    sparks(e.x, e.y + 1, e.z, 50, [0xffffff, 0xffd24a, 0xff6a3a], { speed: 22, up: 14, life: 0.8 });
    shake(1);
    sfx("mega", 0.9);
    play("fKo");
    if (S && S.cheer) S.cheer(1);
    koScene(fighter(e.id), fighter(s.victor));
    // PvP: mein K.O. sofort melden
    if (s.pvp && e.id === "me") sendDuel(s.pvp.id, { k: "ko", n: s.pvp.n, r: s.round });
  }

  function onAoe(e) {
    var f = fighter(e.id);
    switch (e.vfx) {
      case "spin":
        (function (ff, col, r) {
          for (var i = 0; i < 6; i++) {
            (function (i) {
              IM.Vfx.later(i * 0.07, function () {
                if (!st) return;
                IM.Vfx.slash(ff.x, ff.y + 2.4 + (i % 3) * 0.7, ff.z, {
                  yaw: ff.face + i * 2.1,
                  tilt: i % 2 ? 0.16 : -0.16,
                  r: r + 1.4,
                  color: i % 2 ? col : 0xffffff,
                  dur: 0.3,
                  width: 0.4,
                  follow: function (g) {
                    g.position.x = ff.x;
                    g.position.z = ff.z;
                  },
                });
                sfx("whoosh", 0.6);
              });
            })(i);
          }
          IM.Vfx.shock(ff.x, ff.z, r + 1, col, 0.5);
        })(f || { x: e.x, z: e.z, y: 0, face: 0 }, e.color, e.r);
        play("fWhoosh");
        break;
      case "quake":
        IM.Vfx.shock(e.x, e.z, e.r * 1.4, 0xffc83a, 0.6);
        IM.Vfx.crack(e.x, e.z, e.r * 1.25, 0xffb020, 3);
        IM.Vfx.spikes(e.x, e.z, e.r * 0.85, hiQ() ? 14 : 8, { color: 0x9a8262, size: 1.15, life: 1.5 });
        IM.Vfx.debris(e.x, 0.6, e.z, 14, { speed: 13, up: 24, color: 0x8a7a60 });
        IM.Vfx.flare(e.x, 1.5, e.z, 22, { color: 0xffc83a, life: 0.25 });
        shake(0.75, e.x, e.z);
        sfx("boom", 1);
        break;
      case "nova":
        // das große Bild kommt aus launchUlt()
        IM.Vfx.shock(e.x, e.z, e.r * 1.5, 0xffd24a, 0.6);
        shake(0.9, e.x, e.z);
        if (cutsOpt() < 1 && !st.pvp) IM.Vfx.explosion(e.x, 2, e.z, e.r * 0.9, e.color);
        break;
      case "boom":
        IM.Vfx.explosion(e.x, 1.5, e.z, e.r * 0.9, 0xff6a2a);
        break;
      default:
        groundRing(e.x, e.z, e.r, e.color, 0.4);
        sparks(e.x, 1.5, e.z, 20, e.color, { speed: 12, up: 6 });
    }
  }
  function onCone(e) {
    var f = fighter(e.id);
    if (!f) return;
    var g = geos();
    var grp = new THREE.Group();
    var outer = mesh(g.cone, glowMat(e.color, 0.55, 1.8));
    outer.rotation.x = -Math.PI / 2;
    var w = e.range * 0.62;
    outer.scale.set(w, e.range, w * 0.55);
    outer.position.z = e.range / 2 + 0.8;
    var inner = mesh(g.cone, glowMat(0xffd24a, 0.6, 1.4));
    inner.rotation.x = -Math.PI / 2;
    inner.scale.set(w * 0.5, e.range * 0.8, w * 0.3);
    inner.position.z = e.range * 0.4 + 0.8;
    grp.add(outer);
    grp.add(inner);
    var acc = 0;
    for (var ci = 0; ci < 9; ci++) {
      (function (i) {
        IM.Vfx.later(i * 0.045, function () {
          if (!st) return;
          var d = 2 + (i / 9) * e.range;
          var a = f.face + (Math.random() - 0.5) * 0.7 * (i / 9);
          IM.Vfx.fireball(f.x + Math.sin(a) * d, f.y + 2.6, f.z + Math.cos(a) * d, 1.4 + (i / 9) * 2.4, { color: e.color, life: 0.5, rise: 2.4 });
        });
      })(ci);
    }
    addFx(grp, Math.max(0.3, e.dur + 0.15), function (ee, k, dt) {
      grp.position.set(f.x, f.y + 2.6, f.z);
      grp.rotation.y = f.face;
      var fl = 0.85 + Math.sin(k * 60) * 0.15;
      outer.material.opacity = 0.55 * fl * (1 - k * k);
      inner.material.opacity = 0.6 * fl * (1 - k);
      acc += dt;
      if (acc > 0.03) {
        acc = 0;
        var d = 2 + Math.random() * e.range;
        var a = f.face + (Math.random() - 0.5) * 1.1;
        sparks(f.x + Math.sin(a) * d, f.y + 2.4, f.z + Math.cos(a) * d, 2, [e.color, 0xffd24a], { speed: 3, up: 5, life: 0.4, size: 0.6, gravity: -4 });
      }
    });
    sfx("fire", 0.9);
  }
  function onBlast(e) {
    switch (e.vfx) {
      case "bolt":
        IM.Vfx.bolt(e.x + 6, 62, e.z - 4, e.x, 0, e.z, { color: 0xffe24a, w: 0.75, life: 0.36 });
        IM.Vfx.flare(e.x, 2, e.z, 20, { color: 0xffe24a, life: 0.24 });
        IM.Vfx.shock(e.x, e.z, e.r * 1.7, 0xffe24a, 0.45);
        IM.Vfx.crack(e.x, e.z, e.r, 0xffd23a, 2);
        sparks(e.x, 0.6, e.z, 24, [e.color, 0xffffff], { speed: 16, up: 10, life: 0.45 });
        shake(0.45, e.x, e.z);
        sfx("thunder", 0.8);
        break;
      case "pillar":
        IM.Vfx.column(e.x, 0, e.z, e.r * 0.95, 40, { color: 0xff5a14, core: 0xffe08a, life: 0.9 });
        IM.Vfx.fireball(e.x, 2, e.z, e.r * 1.1, { color: 0xff5a14, life: 0.8, rise: 8 });
        IM.Vfx.shock(e.x, e.z, e.r * 2, 0xff7a1a, 0.55);
        IM.Vfx.crack(e.x, e.z, e.r * 1.3, 0xff6a1a, 2.8);
        IM.Vfx.debris(e.x, 1, e.z, 9, { speed: 9, up: 26 });
        shake(0.65, e.x, e.z);
        sfx("fire", 1);
        sfx("boom", 0.7);
        break;
      case "mega":
        // Atompilz kommt aus launchUlt()
        if (cutsOpt() < 1 && !st.pvp) IM.Vfx.explosion(e.x, 2, e.z, e.r, 0xff7a1a);
        shake(1);
        fcFlash("rgba(255,240,200,.85)", 420);
        break;
      case "shard":
        (function () {
          var g = geos();
          var m = mesh(g.octa, solidMat(e.color, { emissive: e.color, ei: 0.7, rough: 0.1, opacity: 0.95 }));
          m.scale.set(0.8, 2.6, 0.8);
          m.position.set(e.x, 0.8, e.z);
          addFx(m, 0.5, function (ee, k) {
            m.material.opacity = 0.95 * (1 - k);
            m.scale.set(0.8 * (1 - k * 0.5), 2.6 * (1 - k * 0.6), 0.8 * (1 - k * 0.5));
          });
        })();
        IM.Vfx.flare(e.x, 1.4, e.z, 11, { color: e.color, life: 0.2 });
        IM.Vfx.spikes(e.x, e.z, 2, 6, { ice: true, color: 0xf0a0ff, rough: 0.05, em: 0xb030ff, ei: 0.8, size: 0.7, life: 0.9, op: 0.9 });
        sparks(e.x, 1, e.z, 16, [e.color, 0xffffff], { speed: 12, up: 8 });
        groundRing(e.x, e.z, e.r, e.color, 0.35);
        play("fIce");
        break;
      case "boom":
        IM.Vfx.explosion(e.x, 1.4, e.z, e.r * 1.1, 0xff7a2a);
        break;
      default:
        IM.Vfx.explosion(e.x, 1.4, e.z, e.r, e.color);
    }
  }
  function onZone(e) {
    var g = geos();
    var grp = new THREE.Group();
    var col = e.vfx === "blizzard" ? 0xdff6ff : 0x9fe8ff;
    var disc = mesh(g.disc, glowMat(col, 0.28, 1.1));
    disc.rotation.x = -Math.PI / 2;
    disc.userData.baseOp = 0.28;
    var edge = mesh(g.ring, glowMat(0xffffff, 0.7, 1.2));
    edge.rotation.x = -Math.PI / 2;
    edge.userData.baseOp = 0.7;
    grp.add(disc);
    grp.add(edge);
    IM.Vfx.shock(e.x, e.z, e.r * 1.1, 0xbff4ff, 0.6);
    if (e.vfx !== "blizzard") IM.Vfx.spikes(e.x, e.z, e.r * 0.92, 14, { ice: true, color: 0xc8f4ff, rough: 0.06, em: 0x3a9ac8, ei: 0.5, size: 0.55, life: e.life, lean: 0.5, op: 0.88 });
    var swirl = null;
    if (e.vfx === "blizzard") {
      swirl = mesh(g.cyl, glowMat(0xffffff, 0.14, 1));
      swirl.scale.set(1, 9 / e.r, 1);
      swirl.position.y = 4.5 / e.r;
      swirl.userData.baseOp = 0.14;
      grp.add(swirl);
    }
    grp.position.set(e.x, 0.12, e.z);
    grp.scale.set(e.r, e.r, e.r);
    var acc = 0;
    var fx0 = addFx(grp, e.life + 0.3, function (ee, k, dt) {
      var life = ee.t;
      var a = Math.min(1, life * 5) * (ee.t > e.life ? 1 - (ee.t - e.life) / 0.3 : 1);
      disc.material.opacity = 0.28 * a;
      edge.material.opacity = 0.7 * a;
      if (swirl) {
        swirl.material.opacity = 0.14 * a;
        swirl.rotation.y += dt * 4;
      }
      acc += dt;
      if (acc > 0.05) {
        acc = 0;
        var rr = Math.random() * e.r;
        var aa = Math.random() * Math.PI * 2;
        sparks(e.x + Math.cos(aa) * rr, e.vfx === "blizzard" ? 6 : 0.4, e.z + Math.sin(aa) * rr, hiQ() ? 3 : 1, 0xffffff, { speed: e.vfx === "blizzard" ? 8 : 1, up: e.vfx === "blizzard" ? -2 : 2, life: 0.8, size: 0.3, gravity: e.vfx === "blizzard" ? 4 : -1 });
      }
    });
    if (e.zid) st.zoneVis[e.zid] = fx0;
    play("fIce");
  }
  function onMine(e) {
    var g = geos();
    var grp = new THREE.Group();
    var body = new THREE.Mesh(g.cylSolid, solidMat(0x2a2a2a, { rough: 0.4, metal: 0.5 }));
    body.userData.fxMat = true;
    body.scale.set(0.9, 0.35, 0.9);
    grp.add(body);
    var light = mesh(g.sphere, glowMat(0xff2a2a, 1, 2.2));
    light.scale.setScalar(0.25);
    light.position.y = 0.3;
    grp.add(light);
    var edge = mesh(g.thinRing, glowMat(0xff3a3a, 0.4, 1.2));
    edge.rotation.x = -Math.PI / 2;
    edge.scale.setScalar(e.r);
    edge.position.y = -0.1;
    grp.add(edge);
    grp.position.set(e.x, 0.25, e.z);
    var e0 = addFx(grp, e.life + 1, function (ee) {
      var blink = Math.sin(ee.t * 12) > 0;
      light.visible = blink;
      edge.material.opacity = 0.2 + 0.2 * Math.sin(ee.t * 6);
    });
    if (e.zid) st.zoneVis[e.zid] = e0;
    sparks(e.x, 0.6, e.z, 6, 0xff6a3a, { speed: 4, up: 4, life: 0.3 });
  }
  function onBeam(e) {
    var f = fighter(e.id);
    if (!f) return;
    // Strahl kommt aus launchUlt(); hier nur das Beben
    shake(0.5);
    if (cutsOpt() < 1 && !st.pvp)
      IM.Vfx.beam(
        function () {
          return { x: f.x + Math.sin(f.face) * 1.6, y: f.y + 3.4, z: f.z + Math.cos(f.face) * 1.6, yaw: f.face };
        },
        e.len,
        2,
        { color: e.color, rainbow: true, life: e.dur + 0.1 }
      );
  }

  // ------------------------------------------------------------------
  // Netz-Duelle (PvP)
  // ------------------------------------------------------------------
  var pendingOut = null; // { id, n, t, name }
  var pendingIn = null; // { id, n, t, name, power, hp }
  function sendDuel(to, msg) {
    if (IM.Net && IM.Net.sendDuel) IM.Net.sendDuel(to, msg);
  }
  function nonce() {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789";
    var o = "";
    for (var i = 0; i < 8; i++) o += a[Math.floor(Math.random() * a.length)];
    return o;
  }
  function myPvpInfo() {
    var stats = Cb.playerStats();
    return { pw: stats.power, hp: stats.hp, rt: Cb.data().Rating };
  }
  Ft.invite = function (id, rematch) {
    libs();
    var N = IM.Net;
    if (!N || !N.peers) return;
    var p = N.peers()[id];
    if (!p || !p.name) {
      U.toast("Dieser Spieler ist nicht mehr da.", "warn");
      return;
    }
    if (!W || !W.ok) {
      U.toast("⚔️ Duelle gibt es nur in der 3D-Welt.", "warn");
      return;
    }
    if (st) return;
    if (pendingOut && now() - pendingOut.t < (pendingOut.ttl || 20)) {
      if (pendingOut.id === id && rematch) return;
      U.toast("⏳ Du wartest schon auf " + pendingOut.name + ".", "info");
      return;
    }
    var info = myPvpInfo();
    Ft.cancelQuick(true);
    pendingOut = { id: id, n: nonce(), t: now(), name: p.name, rematch: !!rematch };
    sendDuel(id, { k: "inv", n: pendingOut.n, pw: info.pw, hp: info.hp, rt: info.rt, rm: rematch ? 1 : 0 });
    U.toast(rematch ? "🔁 Revanche angefragt …" : "⚔️ Herausforderung an " + p.name + " gesendet …", "info");
  };
  /** Einsatz-Duell anbieten: erst selbst etwas wählen, dann der andere */
  Ft.inviteStake = function (id) {
    libs();
    var N = IM.Net;
    var p = N && N.peers ? N.peers()[id] : null;
    if (!p || !p.name) return U.toast("Dieser Spieler ist nicht mehr da.", "warn");
    if (!W || !W.ok) return U.toast("⚔️ Duelle gibt es nur in der 3D-Welt.", "warn");
    if (st || (pendingOut && now() - pendingOut.t < (pendingOut.ttl || 20))) return U.toast("⏳ Du wartest noch auf eine Antwort.", "info");
    IM.Items.choose(p.name, null, function (mine) {
      if (mine) sendStake(id, p.name, mine, null);
    });
  };
  function sendStake(id, name, mine, want) {
    var info = myPvpInfo();
    Ft.cancelQuick(true);
    pendingOut = { id: id, n: nonce(), t: now(), ttl: want ? 45 : 75, name: name, stake: mine, want: want };
    sendDuel(id, { k: "inv", n: pendingOut.n, pw: info.pw, hp: info.hp, rt: info.rt, rm: 0, sk: IM.Items.wire(mine), wt: want ? IM.Items.wire(want) : 0 });
    U.toast(want ? "💰 Einsatz geschickt – " + name + " muss noch bestätigen …" : "💰 Einsatz-Duell an " + name + " geschickt …", "info");
  }
  /** Der andere hat etwas gesetzt: jetzt wähle ich */
  function answerStake() {
    var inv = pendingIn;
    if (!inv || !inv.stake) return;
    U.closePopup();
    inv.t = now();
    IM.Items.choose(inv.name, inv.stake, function (mine) {
      if (pendingIn !== inv) return U.toast("⌛ Zu spät – das Angebot ist abgelaufen.", "info");
      pendingIn = null;
      if (!mine) return sendDuel(inv.id, { k: "dec", n: inv.n });
      sendStake(inv.id, inv.name, mine, inv.stake);
    });
  }
  function stakePopup(inv) {
    var pw = Cb.power(inv.power);
    var info = '<p class="note">' + esc(inv.name) + ": " + esc(pw.Icon + " " + pw.Name) + " · ❤️ " + inv.hp + " · " + tierHtml(inv.rating) + "</p>";
    var html = '<div class="popup duel-inv stake-pop"><h2>💰 Einsatz-Duell!</h2>';
    if (inv.mine) html += "<p>Der Gewinner bekommt <b>beides</b>!</p>" + IM.Items.dealHtml(inv.mine, inv.stake, inv.name) + info + '<div class="btns">' + U.h.btn("btn-green btn-big", "⚔️ Kämpfen!", "duelAccept") + U.h.btn("btn-red btn-big", "Abbrechen", "duelDecline") + "</div>";
    else html += "<p><b>" + esc(inv.name) + '</b> setzt das hier. Willst du auch etwas setzen? Der Gewinner bekommt <b>beides</b>!</p><div class="deal one">' + IM.Items.offerHtml(inv.stake, esc(inv.name) + " setzt") + "</div>" + info + '<div class="btns">' + U.h.btn("btn-gold btn-big", "💰 Einsatz wählen", "duelStakeAnswer") + U.h.btn("btn-red btn-big", "Ablehnen", "duelDecline") + "</div>";
    U.popup(html + "</div>", { front: true, sound: "alarm" });
  }
  Ft.accept = function () {
    if (!pendingIn) return;
    var inv = pendingIn;
    if (inv.stake && !inv.mine) return;
    pendingIn = null;
    U.closePopup();
    if (st) return;
    if (inv.stake && !IM.Items.owns(inv.mine)) {
      sendDuel(inv.id, { k: "dec", n: inv.n });
      U.toast("Dein Einsatz ist nicht mehr da.", "warn");
      return;
    }
    acceptFrom(inv);
  };
  /** Siegesserie eines Mitspielers (für das Kopfgeld) */
  function streakOf(id) {
    var p = IM.Net && IM.Net.peers ? IM.Net.peers()[id] : null;
    return p && p.raid ? p.raid.b : 0;
  }
  function acceptFrom(inv) {
    var info = myPvpInfo();
    sendDuel(inv.id, { k: "acc", n: inv.n, pw: info.pw, hp: info.hp, rt: info.rt });
    Ft.start({ kind: "pvp", name: inv.name, stake: inv.stake ? { mine: inv.mine, theirs: inv.stake } : null, pvp: { id: inv.id, n: inv.n, host: false, power: inv.power, hp: inv.hp, rating: inv.rating, rematch: inv.rematch, streak: streakOf(inv.id) } });
  }
  Ft.decline = function () {
    if (!pendingIn) return;
    sendDuel(pendingIn.id, { k: "dec", n: pendingIn.n });
    pendingIn = null;
    U.closePopup();
  };
  Ft.pendingInvite = function () {
    return pendingOut;
  };

  // Eingehende Duell-Nachrichten (schon geprüft in net.js)
  function onDuelMsg(from, m, peer) {
    libs();
    var name = peer && peer.name ? peer.name : "Spieler";
    if (m.k === "inv") {
      var inv = { id: from, n: m.n, t: now(), name: name, power: m.pw, hp: m.hp, rating: m.rt, rematch: !!m.rm };
      if (!st && W && W.ok) {
        // Beide suchen ein Schnelles Duell: sofort los
        if (m.auto && search) {
          Ft.cancelQuick(true);
          acceptFrom(inv);
          return;
        }
        // Einsatz-Duell: Antwort auf mein Angebot oder neues Angebot
        if (m.sk) {
          inv.stake = m.sk;
          if (m.wt) {
            if (!pendingOut || pendingOut.id !== from || !pendingOut.stake || pendingOut.want || !IM.Items.same(pendingOut.stake, m.wt)) {
              sendDuel(from, { k: "dec", n: m.n });
              return;
            }
            inv.mine = pendingOut.stake;
            pendingOut = null;
          } else {
            if (pendingOut && pendingOut.id === from) {
              if (IM.Net.selfId < from) return;
              pendingOut = null;
            }
            if (pendingIn || IM.Items.choosing()) {
              sendDuel(from, { k: "dec", n: m.n, busy: 1 });
              return;
            }
          }
          inv.ttl = inv.mine ? 40 : 70;
          pendingIn = inv;
          stakePopup(inv);
          return;
        }
        if (pendingOut && pendingOut.id === from && pendingOut.stake) {
          sendDuel(from, { k: "dec", n: m.n, busy: 1 });
          return;
        }
        // Beide haben sich gleichzeitig herausgefordert: die kleinere Kennung gewinnt
        if (pendingOut && pendingOut.id === from) {
          if (IM.Net.selfId < from) return;
          pendingOut = null;
          if (U.popupIsOpen()) U.closePopup();
          acceptFrom(inv);
          return;
        }
      }
      if (m.sk || IM.Items.choosing() || m.auto || st || !W || !W.ok || (pendingIn && pendingIn.id !== from)) {
        sendDuel(from, { k: "dec", n: m.n, busy: 1 });
        return;
      }
      pendingIn = inv;
      var pw = Cb.power(m.pw);
      U.popup('<div class="popup duel-inv"><h2>' + (m.rm ? "🔁 Revanche!" : "⚔️ Herausforderung!") + '</h2><div class="face">' + pw.Icon + '</div><p><b>' + esc(name) + "</b> will gegen dich in der Arena kämpfen!</p><p class=\"note\">Kraft: " + esc(pw.Icon + " " + pw.Name) + " · ❤️ " + m.hp + " · " + tierHtml(m.rt) + '</p><div class="btns">' + U.h.btn("btn-green btn-big", "⚔️ Annehmen", "duelAccept") + U.h.btn("btn-red btn-big", "Ablehnen", "duelDecline") + "</div></div>", { front: true, sound: "alarm" });
      return;
    }
    if (m.k === "acc") {
      if (!pendingOut || pendingOut.id !== from || pendingOut.n !== m.n || st) return;
      var wasRm = pendingOut.rematch;
      var stk = pendingOut.stake ? { mine: pendingOut.stake, theirs: pendingOut.want } : null;
      if (stk && !stk.theirs) return;
      pendingOut = null;
      if (U.popupIsOpen()) U.closePopup();
      Ft.start({ kind: "pvp", name: name, stake: stk, pvp: { id: from, n: m.n, host: true, power: m.pw, hp: m.hp, rating: m.rt, rematch: wasRm, streak: streakOf(from) } });
      return;
    }
    if (m.k === "dec") {
      if (!pendingOut || pendingOut.id !== from || pendingOut.n !== m.n) return;
      var quiet = pendingOut.auto;
      pendingOut = null;
      if (quiet) return;
      U.toast(m.busy ? "⚔️ " + name + " ist gerade beschäftigt." : "⚔️ " + name + " hat abgelehnt.", "info");
      return;
    }
    // Ab hier nur im laufenden Duell mit genau diesem Spieler
    if (!st || !st.pvp || st.pvp.id !== from || st.pvp.n !== m.n) return;
    st.lastRecv = now();
    var en = st.en;
    if (m.k === "pi") {
      sendDuel(from, { k: "po", n: m.n, ts: m.ts });
      return;
    }
    if (m.k === "po") {
      var rtt = (clockMs() - m.ts) * 1000;
      if (rtt >= 0 && rtt < 5000) st.ping = st.ping ? st.ping * 0.6 + rtt * 0.4 : rtt;
      setText($("ftPing"), "📶 " + Math.round(st.ping) + " ms");
      return;
    }
    if (m.k === "em") {
      showEmote(en, m.e);
      return;
    }
    // Nachrichten aus einer anderen Runde gelten nicht mehr
    if (m.k !== "quit" && m.r !== st.round) return;
    switch (m.k) {
      case "st":
        pushSnap(m);
        if (!en.ko && st.phase !== "end") {
          en.hp = Math.min(en.maxHp, m.hp);
          en.blocking = !!m.b;
          en.shield = m.sh;
          en.stunT = m.s ? Math.max(en.stunT, 0.15) : en.stunT;
          en.freezeT = m.fz ? Math.max(en.freezeT, 0.15) : en.freezeT;
          en.guard = m.g;
          en.slow = m.sl ? 0.5 : 0;
        }
        break;
      case "par":
        // Der andere hat meinen Schlag perfekt geblockt
        if (st.phase !== "fight") break;
        if (m.near) st.sim.parried(st.me, en);
        st.sim.emit("parry", { id: "en", att: "me", near: !!m.near, x: en.x, y: en.y + 3, z: en.z, color: en.power.Color });
        break;
      case "atk":
        if (st.phase !== "fight") break;
        if (m.kind === "dash") {
          st.sim.emit("dash", { id: "en", x: en.x, z: en.z, dx: 0, dz: 0 });
          break;
        }
        // Position genau übernehmen, damit der Angriff dort startet, wo er herkommt
        if (Math.hypot(m.x - en.x, m.z - en.z) < 8) {
          en.x += (m.x - en.x) * 0.5;
          en.z += (m.z - en.z) * 0.5;
        }
        st.sim.replay(en, m.kind === "m1" ? "m1" : "skill", m.kind === "m1" ? m.key : m.key, m.x, m.z, m.f, m.tx, m.tz);
        break;
      case "hit":
        if (st.phase !== "fight") break;
        var t = now();
        if (t - st.hitWin.t > 1) {
          st.hitWin.t = t;
          st.hitWin.n = 0;
        }
        if (++st.hitWin.n > 14) break;
        st.sim.applyHit(en, st.me, m.dmg, { stun: m.stun, knock: m.knock, up: m.up, dx: m.dx, dz: m.dz, slow: m.slow, slowT: m.slowT, freeze: m.freeze, pull: m.pull, skill: m.skill, unblockable: m.ub });
        break;
      case "ko":
        if (!en.ko && st.phase === "fight") st.sim.knockOut(en, st.me);
        // Beide gleichzeitig K.O.: Unentschieden, Runde wird wiederholt
        else if (st.phase === "ko" && st.me.ko && !st.draw) {
          st.draw = true;
          fcSlam("DOPPEL-K.O.!", "ko", 1400);
        }
        break;
      case "quit":
        leaveWin("quit");
        break;
      case "to":
        if (!st.pvp.host && st.phase === "fight" && st.fightT > st.limit - 6) endByTime(m.w === 1);
        break;
    }
  }
  Ft._onDuelMsg = onDuelMsg;
  // Für Tests
  Ft._state = function () {
    return st;
  };
  Ft._skip = function () {
    if (st && st.seq) st.seq.t = 9;
    return trySkip();
  };

  /** Gegner ist weg oder hat aufgegeben: Sieg */
  function leaveWin(why) {
    var s = st;
    if (!s || s.phase === "end" || s.done) return;
    s.draw = false;
    s.why = why;
    if (s.phase === "ko") {
      s.sim.winner = 0;
      return;
    }
    if (s.cut) {
      endCut(true);
      fcClear();
    }
    s.seq = null;
    s.pose = {};
    s.phase = "fight";
    s.sim.knockOut(s.en, s.me);
    handleEvents(s.sim.drain());
  }
  function clockMs() {
    return Math.round((Date.now() / 1000) % 100000 * 1000) / 1000;
  }
  /*
    Flüssige Bewegungen: Der andere schickt 15x pro Sekunde seine Position mit
    Zeitstempel. Wir zeigen ihn ~0,1 s später und gleiten genau zwischen zwei
    bekannten Punkten. Fehlt einer, wird kurz weitergerechnet.
  */
  var DELAY = 0.1;
  function pushSnap(m) {
    var s = st;
    var off = clockMs() - m.ts;
    if (s.toff === null || Math.abs(off - s.toff) > 3) {
      s.toff = off;
      s.snaps = [];
    } else s.toff = Math.min(off, s.toff + 0.0015);
    var L = s.snaps;
    if (L.length && m.ts <= L[L.length - 1].t) return;
    L.push({ t: m.ts, x: m.x, y: m.y, z: m.z, f: m.f, a: m.a });
    if (L.length > 14) L.shift();
  }
  function pvpUpdateRemote(dt) {
    var s = st;
    var en = s.en;
    s.pingT -= dt;
    if (s.pingT <= 0) {
      s.pingT = 2;
      sendDuel(s.pvp.id, { k: "pi", n: s.pvp.n, ts: clockMs() });
    }
    var L = s.snaps;
    if (L.length && !en.ko && s.phase === "fight" && !(s.cut && s.cut.freeze)) {
      var rt = clockMs() - s.toff - DELAY;
      var i = L.length - 1;
      while (i > 0 && L[i].t > rt) i--;
      var a = L[i];
      var b = L[Math.min(i + 1, L.length - 1)];
      var x, y, z, f;
      if (b.t > a.t && rt <= b.t) {
        var k = clamp((rt - a.t) / (b.t - a.t), 0, 1);
        x = a.x + (b.x - a.x) * k;
        y = a.y + (b.y - a.y) * k;
        z = a.z + (b.z - a.z) * k;
        f = a.f + angDiff(b.f, a.f) * k;
      } else {
        // zu spät: aus den letzten zwei Punkten kurz weiterrechnen
        var p0 = L[Math.max(0, L.length - 2)];
        a = L[L.length - 1];
        var ex = clamp(rt - a.t, 0, 0.12);
        var h = Math.max(0.03, a.t - p0.t);
        x = a.x + ((a.x - p0.x) / h) * ex;
        z = a.z + ((a.z - p0.z) / h) * ex;
        y = a.y;
        f = a.f;
        b = a;
      }
      var dx = x - en.x;
      var dz = z - en.z;
      var kk = Math.abs(dx) + Math.abs(dz) > 10 ? 1 : 1 - Math.exp(-dt * 30);
      en.x += dx * kk;
      en.z += dz * kk;
      en.y += (Math.max(0, y) - en.y) * kk;
      en.face += angDiff(f, en.face) * (1 - Math.exp(-dt * 24));
      if (!en.act) en.anim = ANIMS[b.a] || "idle";
      en.speedMove = b.a === 1 ? 1 : 0;
    }
    // Verbindung weg?
    if (now() - s.lastRecv > 8) leaveWin("left");
  }
  function pvpSend(dt) {
    var s = st;
    s.sendT += dt;
    if (s.sendT < 1 / 15) return;
    s.sendT = Math.min(s.sendT - 1 / 15, 1 / 15);
    var me = s.me;
    sendDuel(s.pvp.id, {
      k: "st",
      n: s.pvp.n,
      r: s.round,
      ts: clockMs(),
      x: +me.x.toFixed(2),
      z: +me.z.toFixed(2),
      y: +me.y.toFixed(2),
      f: +me.face.toFixed(3),
      hp: +me.hp.toFixed(1),
      a: Math.max(0, ANIMS.indexOf(me.anim)),
      b: me.blocking ? 1 : 0,
      sh: Math.round(me.shield),
      s: me.stunT > 0 ? 1 : 0,
      fz: me.freezeT > 0 ? 1 : 0,
      g: Math.round(me.guard),
      sl: me.slow > 0 ? 1 : 0,
    });
  }
  function pvpAtk(kind, key) {
    var s = st;
    var me = s.me;
    var act = me.act;
    sendDuel(s.pvp.id, { k: "atk", n: s.pvp.n, r: s.round, kind: kind, key: key, x: +me.x.toFixed(2), z: +me.z.toFixed(2), f: +me.face.toFixed(3), tx: act && act.tx !== null && act.tx !== undefined ? +act.tx.toFixed(2) : null, tz: act && act.tz !== null && act.tz !== undefined ? +act.tz.toFixed(2) : null });
  }
  function pvpHit(e) {
    var s = st;
    sendDuel(s.pvp.id, { k: "hit", n: s.pvp.n, r: s.round, dmg: e.dmg, stun: e.stun, knock: e.knock, up: e.up, dx: e.dx, dz: e.dz, slow: e.slow, slowT: e.slowT, freeze: e.freeze, pull: e.pull, skill: e.skill ? 1 : 0, ub: e.unblockable ? 1 : 0 });
  }

  // ---- Emotes im Kampf ----
  function showEmote(f, i) {
    var E = IM.Net && IM.Net.EMOTES;
    if (!E || !E[i] || !st) return;
    textAt(f.x, headY(f) + 4, f.z, E[i], "emote", 1.8);
    sfx("sparkle", 0.4);
  }
  Ft.emote = function (i) {
    if (!st) return;
    var t = now();
    if (st.emoT && t - st.emoT < 1) return;
    st.emoT = t;
    showEmote(st.me, i);
    if (st.pvp) sendDuel(st.pvp.id, { k: "em", n: st.pvp.n, e: i });
    else if (st.en.bot && !st.en.bot.Dummy) {
      var s0 = st;
      setTimeout(function () {
        if (st === s0) showEmote(st.en, Math.floor(Math.random() * 6));
      }, 700);
    }
  };

  // ---- Schnelles Duell: automatisch einen Gegner finden ----
  var search = null; // { t0, sent }
  var SEARCH_SEC = 12;
  Ft.searching = function () {
    return !!search;
  };
  Ft.quick = function () {
    libs();
    if (st || search) return;
    if (!W || !W.ok) {
      U.toast("⚔️ Duelle gibt es nur in der 3D-Welt.", "warn");
      return;
    }
    search = { t0: now(), sent: 0, tried: {} };
    if (U.panel) U.closePanel();
    var el = $("ftSearch");
    if (!el) {
      el = doc.createElement("div");
      el.id = "ftSearch";
      el.className = "ft-search";
      el.innerHTML = '<span class="fs-spin">⚔️</span><div><b>Suche Gegner …</b><span id="ftSearchT"></span></div><button type="button">✖</button>';
      el.querySelector("button").addEventListener("click", function () {
        Ft.cancelQuick();
      });
      doc.body.appendChild(el);
    }
    el.hidden = false;
    sfx("whoosh");
  };
  Ft.cancelQuick = function (silent) {
    if (!search) return;
    search = null;
    if ($("ftSearch")) $("ftSearch").hidden = true;
    if (IM.Net && IM.Net.sendLooking) IM.Net.sendLooking(false, 1000);
    if (!silent) U.toast("Suche beendet.", "info");
  };
  function tickQuick(t) {
    if (!search) return;
    var N = IM.Net;
    var left = SEARCH_SEC - (t - search.t0);
    setText($("ftSearchT"), Math.max(0, Math.ceil(left)) + " s – sonst Übungs-Bot");
    if (st) {
      Ft.cancelQuick(true);
      return;
    }
    if (N && N.sendLooking && t - search.sent > 1.5) {
      search.sent = t;
      N.sendLooking(true, Cb.data().Rating);
    }
    if (pendingOut && pendingOut.auto && t - pendingOut.t > 3) pendingOut = null;
    if (N && N.looking && !pendingOut) {
      var mine = Cb.data().Rating;
      var peers = N.peers();
      var list = N.looking().filter(function (id) {
        return (search.tried[id] || 0) < 2;
      });
      list.sort(function (a, b) {
        return Math.abs((peers[a].rating || 1000) - mine) - Math.abs((peers[b].rating || 1000) - mine);
      });
      // Nur einer von beiden lädt ein (kleinere Kennung), der andere nimmt automatisch an
      for (var i = 0; i < list.length; i++) {
        if (N.selfId < list[i]) {
          var info = myPvpInfo();
          search.tried[list[i]] = (search.tried[list[i]] || 0) + 1;
          pendingOut = { id: list[i], n: nonce(), t: t, name: peers[list[i]].name, auto: true };
          sendDuel(list[i], { k: "inv", n: pendingOut.n, pw: info.pw, hp: info.hp, rt: info.rt, auto: 1 });
          break;
        }
      }
    }
    if (left <= 0) {
      if (pendingOut && pendingOut.auto) pendingOut = null;
      Ft.cancelQuick(true);
      U.toast("Gerade sucht niemand sonst. Du kämpfst gegen einen 🤖 Übungs-Bot!", "info");
      Ft.start(quickBot());
    }
  }
  function quickBot() {
    var rt = Cb.data().Rating;
    var stage = clamp(Math.round((rt - 760) / 110) + Math.floor(Math.random() * 2), 1, 8);
    var base = Cb.LADDER[stage];
    var bot = {};
    Object.keys(base).forEach(function (k) {
      bot[k] = base[k];
    });
    delete bot.Boss;
    bot.Power = Cb.POWERS[Math.floor(Math.random() * Cb.POWERS.length)].Id;
    bot.Hp = Math.round(Cb.playerStats().hp * 1.1);
    bot.Dmg = Math.max(0.7, base.Dmg);
    bot.Skills = 4;
    return { kind: "quick", name: "🤖 " + (IM.Net ? IM.Net.randomName() : "Bot"), rarity: base.Rarity, bot: bot };
  }
  Ft._quickBot = quickBot;

  // ------------------------------------------------------------------
  // Arena-Welt: Kampfmeister & Schild
  // ------------------------------------------------------------------
  Ft.onWorldReady = function () {
    libs();
    if (ready || !W || !W.ok || !S || !S.ARENA) return;
    ready = true;
    X = W.internals();
    THREE = X.THREE;
    if (!projV) projV = new THREE.Vector3();
    A = S.ARENA;
    addSounds();
    W.combatHook = hook;
    // Kampfmeister am Tor
    var look = Mdl.lookFor(Mdl.hash("kampfmeister"), "Legendary", {});
    look.hat = "none";
    var g = Mdl.human(look);
    g.traverse(function (c) {
      if (c.isMesh) c.castShadow = true;
    });
    var nx = A.x + A.wall + 17;
    var nz = A.z - 9;
    g.position.set(nx, 0.05, nz);
    g.rotation.y = Math.PI / 2;
    g.scale.setScalar(1.15);
    X.dynGroup.add(g);
    npc = { g: g, x: nx, z: nz, t: 0 };
    var L = X.addLabel("wl-npc", '<div class="wl-t">⚔️ Kampfmeister</div><div class="wl-s">Duelle · Kräfte · Liga</div>', nx, 8.6, nz, 90);
    npc.label = L;
    var sign = X.addLabel("wl-arena", '<div class="wa">⚔️ ARENA</div>', A.x + A.wall + 1, 17, A.z, 220);
    npc.sign = sign;
    W.extraPrompt = function (P) {
      if (st) return null;
      var d = Math.hypot(P.x - nx, P.z - nz);
      if (d > 8 || P.y > 6 || P.y < -2) return nearPlayer(P);
      return { id: "duelNpc", action: "Duell starten", object: "⚔️ Kampfmeister", hold: 0, x: nx, y: 8, z: nz, d: d - 2, run: function () { U.openPanel("duel"); } };
    };
    if (IM.Net) IM.Net.onDuel = onDuelMsg;
    // Kamera bleibt im Kampf innerhalb der Arena-Mauer
    W.camLimit = function (pos, target) {
      if (!st) return;
      var R = A.wall - 2.5;
      var dx = pos.x - A.x;
      var dz = pos.z - A.z;
      if (dx * dx + dz * dz <= R * R) return;
      var tx = target.x - A.x;
      var tz = target.z - A.z;
      var vx = dx - tx;
      var vz = dz - tz;
      // |t + k v| = R lösen (0 <= k <= 1)
      var a = vx * vx + vz * vz;
      var b = 2 * (tx * vx + tz * vz);
      var c = tx * tx + tz * tz - R * R;
      var disc = b * b - 4 * a * c;
      if (a < 1e-6 || disc < 0) return;
      var k = clamp((-b + Math.sqrt(disc)) / (2 * a), 0, 1);
      var oy = pos.y - target.y;
      pos.x = target.x + vx * k;
      pos.z = target.z + vz * k;
      // näher dran: etwas höher, damit man über den Kämpfer schaut
      pos.y = target.y + oy * k + (1 - k) * 6;
    };
  };
  /** Anderer Spieler steht neben dir: direkt herausfordern */
  function nearPlayer(P) {
    var N = IM.Net;
    if (!N || !N.peers || pendingOut || pendingIn || search) return null;
    var peers = N.peers();
    var best = null;
    var bd = 6.5;
    Object.keys(peers).forEach(function (id) {
      var p = peers[id];
      if (!p.name) return;
      var d = Math.hypot(P.x - p.x, P.z - p.z) + Math.abs(P.y - p.y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    });
    if (!best) return null;
    return { id: "duelPeer" + best.id, action: "Zum Duell fordern", object: "⚔️ " + best.name, hold: 0.7, x: best.x, y: best.y + 8.6, z: best.z, d: bd, run: function () { Ft.invite(best.id); } };
  }
  Ft.goToArena = function () {
    libs();
    if (!W || !W.ok || st) return;
    if (W.mineView) W.toggleMineView(false);
    X = W.internals();
    X.player.p.set(A.x + A.wall + 20, 0.05, A.z - 2);
    X.player.v.set(0, 0, 0);
    X.player.climbing = false;
    X.player.face = -Math.PI / 2;
    X.cam.yaw = Math.PI / 2;
    U.closePanel();
  };

  // ------------------------------------------------------------------
  // Menü „⚔️ Arena-Duelle“
  // ------------------------------------------------------------------
  function controlsHtml() {
    if (U.touch) return '<p class="note">🎮 <b>👊</b> Schlag-Kombo (4 Schläge) · <b>Kraft-Knöpfe</b> · <b>💨</b> Ausweichen · <b>🛡️</b> halten: Blocken · <b>⤒</b> Springen</p>';
    return '<p class="note">🎮 <b>Klick / F</b>: Schlag-Kombo (4 Schläge, halten = weiter) · <b>Z X C V</b> (oder 1–4): Kräfte · <b>Q</b>: Ausweichen · <b>R</b> halten: Blocken · <b>Leertaste</b>: Springen</p>';
  }
  function mgrBild(m, icon) {
    var img = W && W.ok && W.portrait ? W.portrait(m) : null;
    return img ? '<img class="bild3" alt="" src="' + img + '">' : icon;
  }
  /** kurze Zeichen für eine Fähigkeit: Schaden und was sie Besonderes macht */
  function skillTags(s) {
    var o = [];
    if (s.Dmg) o.push("💥 " + Math.round(s.Dmg * (s.Hits || s.Count || 1) + (s.Final ? s.Final.Dmg : 0)));
    if (s.Shield) o.push("🛡️ " + s.Shield);
    if (s.Freeze) o.push("friert ein");
    else if (s.Slow) o.push("bremst");
    if (s.Pull) o.push("zieht ran");
    if (s.Up) o.push("wirft hoch");
    return o.join(" · ");
  }
  function rarColor(r) {
    var d = F.rarityDef(r);
    return d ? d.Color : "#fff";
  }
  function panelHtml() {
    libs();
    var h = U.h;
    var c = Cb.data();
    if (!c) return "";
    var html = "";
    if (!W || !W.ok) html += '<p class="note">⚠️ Duelle gibt es nur in der 3D-Welt. Dein Gerät zeigt gerade die 2D-Ansicht.</p>';
    var cl = Cb.clevel(c);
    var pw = Cb.power(c.Power);
    var ml = Cb.mastery(pw.Id, c);
    if (!tab) tab = (G.data.PlayerLevel || 1) >= IM.Config.Raid.MinLevel ? "raid" : "ladder";
    var bn = IM.Boss.now();
    var tabs = [["raid", "🥷 Überfall"], ["boss", "🐲 Weltboss" + (bn.open && !IM.Boss.done(bn.id) ? " ❗" : "")], ["pvp", "🌍 PvP"], ["ladder", "🏟️ Liga"], ["powers", "✨ Kräfte"], ["train", "🥊 Training"]];
    html += '<div class="tabs">';
    tabs.forEach(function (t) {
      html += '<button class="tab' + (tab === t[0] ? " on" : "") + '"' + h.attr("duelTab", t[0]) + ">" + t[1] + "</button>";
    });
    html += "</div>";
    if (tab !== "raid" && tab !== "boss" && tab !== "pvp") {
      html += '<div class="duel-head">';
      html += '<div class="dh-box"><span class="dh-big">🏆 ' + c.Trophies + '</span><span class="dh-sub">Pokale (Rekord ' + c.Best + ")</span></div>";
      html += '<div class="dh-box"><span class="dh-big">' + c.Wins + " : " + c.Losses + '</span><span class="dh-sub">Siege : Niederlagen' + (c.Streak >= 2 ? " · 🔥" + c.Streak : "") + "</span></div>";
      html += '<div class="dh-box"><span class="dh-big">💪 Lv ' + cl.level + '</span><span class="dh-sub">Kampf-Level · ❤️ ' + Cb.playerStats(c).hp + '</span><div class="bar"><i style="width:' + Math.round(cl.frac * 100) + '%"></i></div></div>';
      html += '<div class="dh-box"><span class="dh-big">' + pw.Icon + " " + esc(pw.Name) + '</span><span class="dh-sub">Meisterschaft ' + ml.level + '</span><div class="bar"><i style="width:' + Math.round(ml.frac * 100) + '%"></i></div></div>';
      html += "</div>";
    }
    if (tab === "raid") html += IM.Raid.panelHtml();
    else if (tab === "boss") html += IM.Boss.panelHtml();
    else if (tab === "ladder") {
      html += '<p class="note">Besiege alle der Reihe nach! Der erste Sieg gibt <b>doppelte Pokale</b>. Am Ende wartet der Boss.</p>';
      html += '<div class="cards duel-cards">';
      Cb.LADDER.forEach(function (b, i) {
        var done = i < c.Stage;
        var cur = i === c.Stage;
        var locked = i > c.Stage;
        var p = Cb.power(b.Power);
        var r = Cb.rewardFor("ladder", i, true, !done);
        html += '<div class="card duel-card' + (cur ? " cur" : "") + (locked ? " locked" : "") + (b.Boss ? " boss" : "") + '" style="--rc:' + rarColor(b.Rarity) + '">';
        html += '<div class="card-head"><span class="card-icon lg-pic">' + IM.UI.bild("liga:" + i, b.Boss ? "👑" : "⚔️") + '<em class="lg-tag">' + (b.Boss ? "👑" : locked ? "🔒" : done ? "✅" : "⚔️") + "</em></span><div><h3>" + (i + 1) + ". " + esc(b.Name) + '</h3><div class="sub">' + esc(F.rarityDef(b.Rarity).Name) + " · " + p.Icon + " " + esc(p.Name) + " · ❤️ " + b.Hp + "</div></div></div>";
        html += '<div class="sub">Sieg: 🏆 +' + r.Trophies + (r.Gems ? " · 💎 +" + r.Gems : "") + " · ⭐ +" + r.Xp + " XP</div>";
        if (!locked) html += h.btn(cur ? "btn-gold" : "btn-blue", done ? "🔁 Nochmal" : "⚔️ Kämpfen!", "duelLadder", String(i), null, null, !W || !W.ok);
        html += "</div>";
      });
      html += "</div>";
    } else if (tab === "train") {
      html += '<div class="grid-actions">' + h.btn("btn-gold btn-big", "🥊 Training starten", "duelTrain", null, null, null, !W || !W.ok) + h.btn("btn-blue btn-big", "🏟️ Zur Arena laufen", "duelGoArena", null, null, null, !W || !W.ok) + "</div>";
      html += controlsHtml();
      html += '<div class="tips"><p>💡 <b>Kombo:</b> 4× schlagen – der letzte Schlag schleudert den Gegner weg. Danach sofort eine Kraft hinterher!</p><p>💡 <b>Perfekt blocken:</b> Drück Blocken genau, wenn der Schlag kommt. Dann ist der Gegner betäubt!</p><p>💡 <b>Ausweichen</b> macht kurz unverwundbar. Zu viel Blocken bricht die Deckung.</p></div>';
      html += '<h3 class="raid-h">👔 Gegen eigene Manager</h3>';
      var list = G.data.Managers.slice().sort(function (a, b) {
        return F.rarityIndex(b.Rarity) - F.rarityIndex(a.Rarity) || (b.Brainrot ? 1 : 0) - (a.Brainrot ? 1 : 0);
      });
      html += '<p class="note">Kämpfe gegen deine eigenen Manager! Je seltener, desto stärker. Brainrots sind Bosse. Sieg: 🏆 +2 und Geld.</p>';
      if (!list.length) html += '<p class="note">Du hast noch keine Manager. Kauf welche am Laufband!</p>';
      var seen = {};
      var shown = 0;
      html += '<div class="cards duel-cards">';
      list.forEach(function (m) {
        if (shown >= 24) return;
        var key = m.Rarity + "|" + (m.Brainrot || "") + "|" + m.Name;
        if (seen[key]) return;
        seen[key] = true;
        shown++;
        var bot = Cb.managerBot(m);
        var p = Cb.power(bot.Power);
        var br = F.brainrotDef(m.Brainrot);
        html += '<div class="card duel-card' + (br ? " boss" : "") + '" style="--rc:' + rarColor(m.Rarity) + '">';
        html += '<div class="card-head"><span class="card-icon lg-pic">' + mgrBild(m, br ? br.Icon : "👔") + "</span><div><h3>" + esc(br ? br.Name : m.Name) + '</h3><div class="sub">' + esc(F.rarityDef(m.Rarity).Name) + " · " + p.Icon + " " + esc(p.Name) + " · ❤️ " + bot.Hp + "</div></div></div>";
        html += h.btn("btn-blue", "⚔️ Duell", "duelMgr", String(m.Id), null, null, !W || !W.ok);
        html += "</div>";
      });
      html += "</div>";
    } else if (tab === "pvp") {
      var N = IM.Net;
      var ti = Cb.tier(c.Rating);
      html += '<div class="rank-card" style="--tc:' + ti.Color + '"><span class="rk-ic">' + U.bild("obj:rg" + ti.Name, ti.Icon) + '</span><div class="rk-tx"><b>' + ti.Name + '</b><span>Rating ' + c.Rating + " · Rekord " + c.BestRating + '</span><div class="bar"><i style="width:' + Math.round(ti.frac * 100) + '%"></i></div><span>' + (ti.next ? "noch " + (ti.next.Min - c.Rating) + " bis " + ti.next.Icon + " " + ti.next.Name : "Höchster Rang!") + "</span></div>" + h.btn("btn-gold btn-big", "⚡ Schnelles Duell", "duelQuick", null, null, null, !W || !W.ok) + "</div>";
      html += '<p class="note">Wer zuerst <b>2 Runden</b> gewinnt, siegt. Sieg: 🏆 +12 und Rating · Niederlage: 🏆 −4. Findet sich niemand, übst du gegen einen 🤖 Bot (ohne Rating).' + (c.PvpStreak >= 2 ? " <b>🎯 Auf dich sind " + Cb.bounty(c.PvpStreak) + " Pokale Kopfgeld ausgesetzt!</b>" : " 🎯 Wer jemanden mit Siegesserie besiegt, bekommt Kopfgeld.") + "</p>";
      var peers = N && N.peers ? N.peers() : {};
      var ids = Object.keys(peers).filter(function (id) {
        return peers[id].name;
      });
      if (!ids.length) html += '<p class="note">Gerade ist niemand sonst online. Schick deinen Freunden den Link – dann könnt ihr gegeneinander kämpfen!</p>';
      html += '<div class="lb">';
      ids.forEach(function (id) {
        var p = peers[id];
        var waiting = pendingOut && pendingOut.id === id;
        html += '<div class="lb-row"><span class="lb-name">' + ((p.lf || 0) > now() ? "⚡ " : "") + esc(p.name) + '</span><span class="lb-lv">Lv ' + p.level + "</span>" + (streakOf(id) >= 2 ? '<span class="lb-bty">🎯 +' + Cb.bounty(streakOf(id)) + " 🏆</span>" : "") + h.btn("btn-small " + (waiting ? "btn-blue" : "btn-red"), waiting ? "⏳ Wartet …" : "⚔️ Duell", "duelInvite", id, null, null, waiting || !W || !W.ok) + (waiting ? "" : h.btn("btn-small btn-gold", "💰 Einsatz", "duelStake", id, null, null, !W || !W.ok)) + "</div>";
      });
      html += "</div>";
      html += '<div class="stake-info"><span>💰</span><p><b>Einsatz-Duell:</b> Ihr legt beide etwas hinein – einen Manager, ein Pet oder ein Item. Beide müssen zustimmen. Der Gewinner bekommt <b>beides</b>!</p></div>';
      html += '<p class="note">PvP-Bilanz: ' + c.PvpWins + " Siege · " + c.PvpLosses + " Niederlagen</p>";
    } else if (tab === "powers") {
      html += '<p class="note">Kauf dir Kräfte mit 🏆 Pokalen aus gewonnenen Kämpfen. Je öfter du mit einer Kraft kämpfst, desto höher steigt ihre <b>Meisterschaft</b> – so werden alle vier Angriffe frei.</p>';
      html += '<div class="cards pw-cards">';
      Cb.POWERS.forEach(function (p) {
        var owned = !!c.Owned[p.Id];
        var eq = c.Power === p.Id;
        var m = Cb.mastery(p.Id, c);
        html += '<div class="card power-card' + (eq ? " eq" : "") + '" style="--rc:' + hexCss(p.Color) + '">';
        html += '<div class="pw-top"><span class="pw-pic">' + U.bild("obj:kr" + p.Id.charAt(0).toUpperCase() + p.Id.slice(1), p.Icon) + "</span><div><h3>" + esc(p.Name) + '</h3><div class="sub">' + esc(p.Desc) + "</div>";
        if (owned) html += '<div class="pw-m"><span>Meisterschaft <b>' + m.level + '</b></span><div class="bar"><i style="width:' + Math.round(m.frac * 100) + '%"></i></div></div>';
        html += "</div></div>";
        html += '<div class="pw-skills">';
        p.Skills.forEach(function (s) {
          var ok = owned && m.level >= Cb.SKILL_UNLOCK[s.Key];
          var need = Cb.SKILL_UNLOCK[s.Key];
          html += '<div class="pw-sk' + (ok ? "" : " off") + '"><i>' + s.Icon + "</i><div><b>" + esc(s.Name) + "</b><small>" + (owned && !ok ? "🔒 ab Meisterschaft " + need : skillTags(s)) + "</small></div>" + (U.touch ? "" : "<kbd>" + s.Key + "</kbd>") + "</div>";
        });
        html += "</div>";
        if (eq) html += '<div class="pw-on">✅ Ausgerüstet</div>';
        else if (owned) html += h.btn("btn-green", "Ausrüsten", "powerEquip", p.Id);
        else html += h.btn("btn-gold", "Kaufen · 🏆 " + p.Price, "powerBuy", p.Id, null, null, c.Trophies < p.Price);
        html += "</div>";
      });
      html += "</div>";
    }
    return html;
  }

  function ladderCfg(i) {
    var b = Cb.LADDER[i];
    return { kind: "ladder", stage: i, name: b.Name, rarity: b.Rarity, bot: b, boss: b.Boss || null };
  }
  function registerUi() {
    libs();
    if (!U || !U.registerPanel || !U.ACTIONS) return;
    U.registerPanel("duel", "⚔️ Kampf", panelHtml);
    IM.Raid.init();
    IM.Items.init();
    IM.Boss.init();
    if (IM.Meteor) IM.Meteor.init();
    var AC = U.ACTIONS;
    AC.duelTab = function (t) {
      tab = t;
    };
    AC.duelLadder = function (i) {
      var n = parseInt(i, 10);
      var c = Cb.data();
      if (!(n >= 0 && n < Cb.LADDER.length) || n > c.Stage) return;
      Ft.start(ladderCfg(n));
    };
    AC.duelMgr = function (uid) {
      var m = null;
      G.data.Managers.forEach(function (x) {
        if (String(x.Id) === String(uid)) m = x;
      });
      if (!m) return;
      var br = F.brainrotDef(m.Brainrot);
      var mut = F.mutationDef(m.Mutation) ? m.Mutation : null;
      Ft.start({ kind: "manager", name: br ? br.Name : m.Name, rarity: m.Rarity, bot: Cb.managerBot(m), boss: br ? br.Id : null, manager: m, mutation: mut });
    };
    AC.duelTrain = function () {
      Ft.start({ kind: "training", name: "Trainingspuppe", bot: Cb.DUMMY, dummy: true });
    };
    AC.duelGoArena = function () {
      Ft.goToArena();
    };
    AC.duelInvite = function (id) {
      Ft.invite(id);
    };
    AC.duelAccept = function () {
      Ft.accept();
    };
    AC.duelStake = function (id) {
      Ft.inviteStake(id);
    };
    AC.duelStakeAnswer = function () {
      answerStake();
    };
    AC.duelDecline = function () {
      Ft.decline();
    };
    AC.duelAgain = function () {
      U.closePopup();
      if (lastCfg && lastCfg.kind !== "pvp") {
        lastCfg.again = true;
        Ft.start(lastCfg);
      }
    };
    AC.duelQuick = function () {
      if (U.popupIsOpen()) U.closePopup();
      Ft.quick();
    };
    AC.duelRematch = function (id) {
      U.closePopup();
      Ft.invite(id, true);
    };
    AC.duelNext = function () {
      U.closePopup();
      if (lastCfg && lastCfg.kind === "ladder") {
        var n = lastCfg.stage + 1;
        if (n < Cb.LADDER.length && n <= Cb.data().Stage) Ft.start(ladderCfg(n));
      }
    };
    Ft.startLadder = function (i) {
      if (Cb.LADDER[i]) return Ft.start(ladderCfg(i));
      return false;
    };
    AC.duelMenu = function (t) {
      if (typeof t === "string" && t) tab = t;
      U.closePopup();
      U.openPanel("duel");
    };
    AC.powerBuy = function (id) {
      var r = Cb.buyPower(id);
      if (r[0]) {
        var p = Cb.power(id);
        play("purchase");
        Cb.equip(id);
        var tell = function () {
          U.toast("✨ Neue Kraft: " + p.Icon + " " + p.Name + "!", "success");
          if (!U.panel) U.openPanel("duel");
        };
        var Ci = IM.Cinema;
        if (!Ci || !Ci.want(true) || Ft.active() || !Ci.power(id, tell)) tell();
      } else U.toast(r[1] || "Geht nicht", "warn");
    };
    AC.powerEquip = function (id) {
      var r = Cb.equip(id);
      if (r[0]) {
        var p = Cb.power(id);
        U.toast(p.Icon + " " + p.Name + " ausgerüstet", "info");
      }
    };
  }
  // boss.js wird nach dieser Datei geladen
  if (root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", registerUi);
    else registerUi();
  }
})(typeof window !== "undefined" ? window : globalThis);
