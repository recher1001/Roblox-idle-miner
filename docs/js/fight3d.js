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

  var W, U, G, Cb, Mdl, S, F;
  var THREE = null;
  var X = null; // Innenleben der 3D-Welt (world3d.js)
  var A = null; // Arena
  var st = null; // laufendes Duell
  var hud = null;
  var npc = null;
  var lastCfg = null;
  var tab = "ladder";
  var ready = false;

  var ANIMS = ["idle", "walk", "m1", "cast", "block", "air", "dash", "stun", "frozen", "ko"];
  var M1_MODES = ["punchR", "punchL", "punchR", "upper"];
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
  }
  function hexCss(c) {
    return "#" + ("000000" + (c >>> 0).toString(16)).slice(-6);
  }
  function play(name) {
    if (U && U.play) U.play(name);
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
  function lightning(x, z, color) {
    var g = geos();
    var grp = new THREE.Group();
    var y = 42;
    var px = x + (Math.random() - 0.5) * 6;
    var pz = z + (Math.random() - 0.5) * 6;
    var segs = 9;
    var matOuter = glowMat(color, 0.95, 2.2);
    var matCore = glowMat(0xffffff, 1, 1.2);
    var v1 = new THREE.Vector3();
    var v2 = new THREE.Vector3();
    for (var i = 0; i < segs; i++) {
      var ny = y - 42 / segs;
      var nx = i === segs - 1 ? x : x + (Math.random() - 0.5) * 4.5 * (1 - i / segs) + (px - x) * (1 - (i + 1) / segs);
      var nz = i === segs - 1 ? z : z + (Math.random() - 0.5) * 4.5 * (1 - i / segs) + (pz - z) * (1 - (i + 1) / segs);
      v1.set(px, y, pz);
      v2.set(nx, ny, nz);
      var len = v1.distanceTo(v2);
      var seg = new THREE.Mesh(g.box, matOuter);
      seg.userData.fxMat = true;
      seg.position.copy(v1).add(v2).multiplyScalar(0.5);
      seg.scale.set(0.55, 0.55, len);
      seg.lookAt(v2);
      grp.add(seg);
      var core = new THREE.Mesh(g.box, matCore);
      core.userData.fxMat = true;
      core.position.copy(seg.position);
      core.quaternion.copy(seg.quaternion);
      core.scale.set(0.2, 0.2, len);
      grp.add(core);
      px = nx;
      pz = nz;
      y = ny;
    }
    addFx(grp, 0.32, function (e, k) {
      var on = k < 0.15 || (k > 0.3 && k < 0.45) || (k > 0.6 && k < 0.7);
      grp.visible = on;
      matOuter.opacity = 0.95 * (1 - k * 0.5);
    });
    flash(x, 2, z, 5, color, 0.22);
    groundRing(x, z, 5, color, 0.4);
    sparks(x, 0.6, z, 26, [color, 0xffffff], { speed: 16, up: 10, life: 0.45 });
    shake(0.35, x, z);
    play("fZap");
  }
  function pillar(x, z, r, color, h) {
    var g = geos();
    var grp = new THREE.Group();
    var outer = mesh(g.cyl, glowMat(color, 0.8, 1.7));
    var inner = mesh(g.cyl, glowMat(0xfff0b0, 0.9, 1.2));
    inner.scale.set(0.55, 1, 0.55);
    grp.add(outer);
    grp.add(inner);
    grp.position.set(x, 0, z);
    var H = h || 20;
    addFx(grp, 0.7, function (e, k) {
      var up = Math.min(1, k * 6);
      var w = r * (k < 0.2 ? 0.5 + k * 2.5 : 1 - (k - 0.2) * 0.7);
      grp.scale.set(w, H * up, w);
      grp.position.y = (H * up) / 2;
      outer.material.opacity = 0.8 * (1 - k);
      inner.material.opacity = 0.9 * (1 - k);
      grp.rotation.y += 0.2;
    });
    groundRing(x, z, r * 1.6, color, 0.5);
    sparks(x, 1, z, 30, [color, 0xffd24a, 0xffffff], { speed: 8, up: 26, life: 0.7, gravity: 8 });
    shake(0.45, x, z);
    play("fBoom");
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
  function slashArc(f, idx, color) {
    var g = geos();
    var grp = new THREE.Group();
    var arc = mesh(g.arc, glowMat(color, 0.85, 1.8));
    var core = mesh(g.arcCore, glowMat(0xffffff, 0.9, 1));
    arc.rotation.x = Math.PI / 2;
    core.rotation.x = Math.PI / 2;
    var tilt = new THREE.Group();
    tilt.add(arc);
    tilt.add(core);
    tilt.rotation.z = [0.55, -0.55, 0.2, 1.45][idx] || 0;
    grp.add(tilt);
    grp.position.set(f.x, f.y + 2.9, f.z);
    grp.rotation.y = f.face;
    var dir = idx === 1 ? -1 : 1;
    var big = idx === 3;
    if (big) tilt.scale.setScalar(1.25);
    addFx(grp, big ? 0.24 : 0.17, function (e, k) {
      arc.rotation.z = dir * (-0.9 + 1.6 * k) - 0.5 * Math.PI * 0.95 + Math.PI * 0.5;
      core.rotation.z = arc.rotation.z;
      arc.material.opacity = 0.85 * (1 - k * k);
      core.material.opacity = 0.9 * (1 - k);
      grp.position.set(f.x, f.y + 2.9, f.z);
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
      g = Mdl.human(Mdl.lookFor(Mdl.hash(cfg.name), null, { player: true }));
    } else {
      g = Mdl.human(Mdl.lookFor(Mdl.hash("liga|" + cfg.name), cfg.rarity || "Common", {}));
    }
    g.traverse(function (c) {
      if (c.isMesh) c.castShadow = true;
    });
    return g;
  }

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

  function castMode(act) {
    if (!act || !act.def) return { mode: "cast", t: 1 };
    var def = act.def;
    var p = clamp(act.t / Math.max(0.05, act.dur), 0, 1);
    switch (def.Vfx) {
      case "spin":
        return { mode: "spin", t: p };
      case "quake":
      case "boom":
        return { mode: "slam", t: p };
      case "nova":
        return { mode: "castUp", t: p };
    }
    switch (def.Kind) {
      case "strike":
      case "storm":
      case "shield":
        return { mode: "castUp", t: p };
      case "lunge":
        if (act.lunge && act.lunge.victim && (def.Hits || 1) > 1) return { mode: act.hits % 2 ? "punchL" : "punchR", t: (act.t % 0.16) / 0.16 };
        return { mode: "dash", t: p };
      case "teleport":
        if ((def.Hits || 1) > 1) return { mode: act.hits % 2 ? "punchL" : "punchR", t: (act.t % 0.14) / 0.14 };
        return { mode: "upper", t: p };
      case "blast":
        return { mode: "slam", t: p };
    }
    return { mode: "cast", t: p };
  }

  function animFighter(v, f, dt, clockT) {
    var g = v.g;
    g.position.set(f.x, f.y + 0.03, f.z);
    g.rotation.y = f.face;
    v.phase += dt * (6 + 10 * Math.min(1.4, f.speedMove || 0));
    var fall = f.ko ? Math.min(1, (v.koT += dt) * 2.6) : 0;
    if (v.kind === "dummy") {
      var b = g.userData.body;
      v.wob = (v.wob || 0) * Math.exp(-dt * 4);
      b.rotation.x = Math.sin(clockT * 18) * v.wob * 0.35;
      b.rotation.z = Math.cos(clockT * 15) * v.wob * 0.2;
      g.rotation.x = -fall * 1.4;
    } else if (v.kind === "brainrot") {
      Mdl.animBrainrot(g, clockT, (f.speedMove || 0) > 0.1 || f.anim === "dash");
      g.rotation.x = -fall * 1.4;
      if (f.anim === "m1" || f.anim === "cast") g.rotation.x = -0.25 * Math.sin(clamp(f.act ? f.act.t / f.act.dur : 0, 0, 1) * Math.PI);
    } else {
      var mode = "guard";
      var t = clockT;
      var amt = 1;
      var act = f.act;
      if (st && st.victor === f.id && st.phase !== "fight") {
        mode = "victory";
      } else {
        switch (f.anim) {
          case "walk":
            mode = "run";
            t = v.phase;
            amt = clamp(f.speedMove, 0.3, 1);
            break;
          case "m1":
            mode = M1_MODES[act && act.idx !== undefined ? act.idx : 0];
            t = act ? act.t / act.dur : 1;
            break;
          case "cast":
            var cm = castMode(act);
            mode = cm.mode;
            t = cm.t;
            break;
          case "block":
            mode = "block";
            t = f.animT;
            break;
          case "air":
            mode = "air";
            t = f.animT;
            break;
          case "dash":
            mode = "dash";
            break;
          case "stun":
            mode = "stun";
            t = clockT;
            break;
          case "frozen":
            mode = "frozen";
            break;
          case "ko":
            mode = "ko";
            break;
        }
      }
      Mdl.animHuman(g, t, mode, amt);
      g.rotation.x = -fall * 1.4;
      if (f.anim === "dash" && !f.ko) g.rotation.x = 0.35;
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
      skills += '<button class="ft-sk" id="ftSk' + k + '" data-k="' + k + '" aria-label="Kraft ' + k + '"><span class="ft-ic"></span><span class="ft-key">' + (i + 1) + "·" + k + '</span><i class="ft-cd"></i><span class="ft-cdt"></span><span class="ft-lock"></span></button>';
    });
    el.innerHTML =
      '<div class="ft-layer" id="ftLayer"></div>' +
      '<div class="ft-top">' +
      '<div class="ft-side ft-me"><div class="ft-name"><span id="ftMeIcon"></span> <span id="ftMeName"></span></div><div class="ft-bar"><i class="ft-ghost" id="ftMeGhost"></i><i class="ft-fill" id="ftMeFill"></i><span class="ft-hp" id="ftMeHp"></span></div><div class="ft-guard"><i id="ftMeGuard"></i></div></div>' +
      '<div class="ft-mid"><div class="ft-timer" id="ftTimer">1:30</div><div class="ft-vs">VS</div></div>' +
      '<div class="ft-side ft-en"><div class="ft-name"><span id="ftEnName"></span> <span id="ftEnIcon"></span></div><div class="ft-bar"><i class="ft-ghost" id="ftEnGhost"></i><i class="ft-fill" id="ftEnFill"></i><span class="ft-hp" id="ftEnHp"></span></div><div class="ft-guard"><i id="ftEnGuard"></i></div></div>' +
      "</div>" +
      '<div class="ft-combo" id="ftCombo" hidden><b id="ftComboN">0</b><span>TREFFER</span></div>' +
      '<div class="ft-msg" id="ftMsg" hidden></div>' +
      '<div class="ft-skills" id="ftSkills">' + skills + "</div>" +
      '<div class="ft-help" id="ftHelp">🖱️ Klick / F: Schlag-Kombo · <b>Z X C V</b>: Kräfte · <b>Q</b>: Ausweichen · <b>R</b> halten: Blocken · <b>Leertaste</b>: Springen</div>' +
      '<button class="btn btn-red ft-quit" id="ftQuit">🏳️ Aufgeben</button>' +
      '<button class="ft-tb ft-atk" id="ftAtk" aria-label="Schlagen">👊</button>' +
      '<button class="ft-tb ft-dash" id="ftDash" aria-label="Ausweichen">💨<i class="ft-cd"></i></button>' +
      '<button class="ft-tb ft-block" id="ftBlock" aria-label="Blocken">🛡️</button>';
    var host = $("app") || doc.body;
    host.appendChild(el);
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
    hud.root.classList.toggle("train", st.cfg.kind === "training");
    $("ftQuit").textContent = st.cfg.kind === "training" ? "🚪 Training beenden" : "🏳️ Aufgeben";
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
      if (down) st.queue.m1 = true;
      st.m1Held = down;
    },
    tap: function () {
      if (st) st.queue.m1 = true;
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
    var side = cfg.pvp && !cfg.pvp.host ? 1 : -1;
    var myName = IM.Net && IM.Net.myName ? IM.Net.myName() : "Du";
    var me = sim.addFighter({ id: "me", name: myName, team: 0, x: A.x + side * 16, z: A.z, face: side < 0 ? Math.PI / 2 : -Math.PI / 2, hp: stats.hp, mult: stats.mult, power: stats.power, unlocked: stats.unlocked });
    var en;
    if (cfg.pvp) {
      en = sim.addFighter({ id: "en", name: cfg.name, team: 1, x: A.x - side * 16, z: A.z, face: side < 0 ? -Math.PI / 2 : Math.PI / 2, hp: cfg.pvp.hp, power: cfg.pvp.power, unlocked: ["Z", "X", "C", "V"], remote: true });
    } else {
      var b = cfg.bot;
      en = sim.addFighter({ id: "en", name: cfg.name, team: 1, x: A.x - side * 16, z: A.z, face: Math.PI * -0.5, hp: b.Hp, mult: b.Dmg || 1, power: b.Power, unlocked: Cb.KEYS.slice(0, b.Skills === undefined ? 4 : b.Skills), bot: b });
    }
    st = {
      cfg: cfg,
      sim: sim,
      me: me,
      en: en,
      myName: myName,
      pvp: cfg.pvp || null,
      phase: "intro",
      t: 0,
      fightT: 0,
      limit: cfg.kind === "training" ? 0 : cfg.pvp ? TIME_PVP : TIME_BOT,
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
    var pm = X.player.model;
    pm.rotation.order = "YXZ";
    st.vis = {};
    st.vis.me = { g: pm, kind: "human", base: pm.scale.x || 1, h: 6.2, phase: 0, hitT: 0, koT: 0, ex: fighterExtras(me, 0) };
    var eg = enemyModel(cfg);
    eg.rotation.order = "YXZ";
    var ebase = cfg.boss ? 1.75 : 1;
    eg.scale.setScalar(ebase);
    X.dynGroup.add(eg);
    st.vis.en = { g: eg, kind: eg.userData.kind || "human", base: ebase, h: cfg.boss ? 10 : 6.2, phase: 0, hitT: 0, koT: 0, ex: cfg.dummy ? null : fighterExtras(en, 1), own: true };
    st.enLabel = X.addLabel("wl-fighter", '<div class="wf-name">' + esc(cfg.name) + '</div><div class="wf-bar"><i></i></div>', en.x, 8, en.z, 999);
    st.enLabel.always = true;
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
    showMsg('<div class="ft-vsline"><span class="me">' + esc(myName) + '</span><b>VS</b><span class="en">' + esc(cfg.name) + "</span></div>", "intro", 1.2);
    return true;
  };

  function cleanup() {
    if (!st) return;
    var s0 = st;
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
    // Spielerfigur zurücksetzen
    var pm = X.player.model;
    pm.rotation.x = 0;
    pm.rotation.z = 0;
    pm.scale.setScalar(s0.vis.me.base);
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
    var stats = { hits: s0.me.stats.hits, dmg: Math.round(s0.me.stats.dmg), best: s0.me.stats.best, time: Math.round(s0.fightT) };
    var r = null;
    if (!(cfg.kind === "training" && !won)) {
      r = Cb.finishDuel({ kind: cfg.kind, stage: cfg.stage || 0, won: won, power: s0.me.power.Id, hits: s0.me.stats.hits });
    }
    if (s0.pvp && why === "quit" && !won) sendDuel(s0.pvp.id, { k: "quit", n: s0.pvp.n });
    cleanup();
    if (cfg.kind === "training" && !won) {
      U.toast("🥊 Training beendet. Treffer: " + stats.hits + " · Schaden: " + stats.dmg, "info");
      return;
    }
    showResult(cfg, won, r, stats, why);
  }

  Ft.askQuit = function () {
    if (!st || st.done) return;
    if (st.cfg.kind === "training") {
      finish(false, "quit");
      return;
    }
    U.confirm("Willst du wirklich aufgeben? Das zählt als Niederlage.", function () {
      if (st) finish(false, "quit");
    }, "🏳️ Aufgeben");
  };
  Ft.active = function () {
    return !!st;
  };

  function showResult(cfg, won, r, stats, why) {
    var c = Cb.data();
    var html = '<div class="popup duel-res ' + (won ? "win" : "lose") + '">';
    html += "<h2>" + (won ? "🏆 SIEG!" : "💥 NIEDERLAGE") + "</h2>";
    html += '<div class="face">' + (won ? (cfg.boss ? "👑" : "🥇") : "😵") + "</div>";
    html += '<p class="dr-vs">gegen <b>' + esc(cfg.name) + "</b>" + (why === "time" ? " · ⏱️ Zeit abgelaufen" : why === "left" ? " · Gegner hat das Spiel verlassen" : why === "quit" && won ? " · Gegner hat aufgegeben" : "") + "</p>";
    if (r) {
      html += '<div class="dr-rew">';
      if (r.Trophies) html += '<span class="dr-pill ' + (r.Trophies < 0 ? "neg" : "") + '">🏆 ' + (r.Trophies > 0 ? "+" : "") + r.Trophies + "</span>";
      if (r.Cash) html += '<span class="dr-pill">💵 +' + esc(U.h.money(r.Cash)) + "</span>";
      if (r.Gems) html += '<span class="dr-pill gem">💎 +' + r.Gems + "</span>";
      if (r.Xp) html += '<span class="dr-pill">⭐ +' + r.Xp + " XP</span>";
      if (r.Cxp) html += '<span class="dr-pill">✨ +' + r.Cxp + " Meisterschaft</span>";
      html += "</div>";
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
    html += '<div class="dr-stats"><span>👊 ' + stats.hits + " Treffer</span><span>💥 " + stats.dmg + " Schaden</span><span>🔗 beste Kombo " + stats.best + "</span></div>";
    html += '<div class="btns">';
    if (cfg.kind === "ladder" && won && cfg.stage + 1 < Cb.LADDER.length) html += U.h.btn("btn-gold btn-big", "➡️ Nächster Gegner", "duelNext");
    if (cfg.kind !== "pvp") html += U.h.btn(won ? "btn-blue btn-big" : "btn-green btn-big", "🔁 " + (won ? "Nochmal" : "Revanche"), "duelAgain");
    html += U.h.btn("btn-purple btn-big", "⚔️ Arena-Menü", "duelMenu");
    html += U.h.btn("btn-blue btn-big", "✔️ Weiter", "popupClose");
    html += "</div></div>";
    U.popup(html, { front: true, sound: won ? "fWin" : "fLose" });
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
    if (pendingOut && t - pendingOut.t > 20) {
      U.toast("⌛ " + pendingOut.name + " hat nicht geantwortet.", "info");
      pendingOut = null;
    }
    if (pendingIn && t - pendingIn.t > 20) {
      pendingIn = null;
      if (U.popupIsOpen() && $("popupLayer").querySelector("[data-action=duelAccept]")) U.closePopup();
    }
  }

  function update(dt) {
    var s = st;
    var me = s.me;
    var en = s.en;
    var clockT = X.clock();
    s.t += dt;
    var paused = !s.pvp && (U.popupIsOpen() || !!U.panel);
    // Zeitlupe & Treffer-Stopp
    var sdt = dt;
    if (s.stop > 0) {
      s.stop -= dt;
      sdt *= 0.08;
    }
    sdt *= s.slow;
    if (paused) sdt = 0;
    // Eingaben -> Kämpfer
    var inp = me.inp;
    if (s.phase === "fight" && !paused) {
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
    s.queue.m1 = false;
    s.queue.skill = null;
    s.queue.dash = false;
    // Phasen
    if (s.phase === "intro") {
      var cd = 3 - Math.floor(s.t / 0.8 - 0.5);
      if (s.t > 1.2 && cd !== s.cdShown && cd >= 1 && cd <= 3) {
        s.cdShown = cd;
        showMsg(String(cd), "count", 0.75);
        play("fCount");
      }
      if (s.t >= 3.6) {
        s.phase = "fight";
        showMsg("KÄMPFT!", "go", 0.8);
        play("fGo");
        if (S && S.cheer) S.cheer(1);
      }
      // Bots warten
      en.inp.mx = 0;
      en.inp.mz = 0;
    }
    if (s.phase === "fight" || s.phase === "ko") {
      if (s.phase === "fight" && !paused) s.fightT += dt;
      // Netz: Gegner-Position
      if (s.pvp) pvpUpdateRemote(dt);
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
      if (s.pvp) pvpSend(dt);
      // Zeit abgelaufen
      if (s.phase === "fight" && s.limit > 0 && s.fightT >= s.limit) timeUp();
    }
    if (s.phase === "ko") {
      s.koT += dt;
      s.slow = s.koT < 1.1 ? 0.3 : 1;
      if (s.koT > 2.6) {
        finish(s.sim.winner === 0, s.why);
        return;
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
      if (dist > 2.5) X.cam.yaw += angDiff(want, X.cam.yaw) * Math.min(1, dt * (s.phase === "intro" ? 6 : 2.2));
    }
    syncProjs(dt);
    updateFx(dt);
    updateCastLabels(dt);
    updateTexts(dt);
    updateHud(dt);
  }

  function timeUp() {
    var s = st;
    var mf = s.me.hp / s.me.maxHp;
    var ef = s.en.hp / s.en.maxHp;
    if (s.pvp && !s.pvp.host) {
      // Gast wartet kurz auf die Entscheidung des Gastgebers
      if (s.fightT < s.limit + 4) return;
    }
    var won = mf > ef;
    if (s.pvp && s.pvp.host) sendDuel(s.pvp.id, { k: "to", n: s.pvp.n, w: won ? 0 : 1 });
    endByTime(won);
  }
  function endByTime(won) {
    var s = st;
    if (!s || s.phase !== "fight") return;
    showMsg("⏱️ ZEIT!", "ko", 1.6);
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
        if (f) slashArc(f, e.idx, e.color);
        play("fWhoosh");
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
        break;
      case "dash":
        f = fighter(e.id);
        sparks(e.x, 0.6, e.z, 10, 0xffffff, { speed: 6, up: 3, life: 0.35, size: 0.4 });
        if (f) {
          (function (ff) {
            var acc = 0;
            addFx(null, 0.22, function (ee, k, dt) {
              acc += dt;
              if (acc > 0.025) {
                acc = 0;
                sparks(ff.x, ff.y + 2.5, ff.z, 3, ff.power.Color, { speed: 1, up: 0.5, life: 0.3, size: 0.6, gravity: 0, spread: 2.5 });
              }
            });
          })(f);
        }
        play("fDash");
        if (e.id === "me" && s.pvp) pvpAtk("dash", null);
        break;
      case "hit":
        onHit(e);
        break;
      case "netHit":
        // Mein Treffer auf den anderen Spieler: Bild sofort, Schaden schickt das Netz
        flash(e.x, e.y, e.z, 1.6, e.color, 0.12);
        sparks(e.x, e.y, e.z, 14, [e.color, 0xffffff], { speed: 14, up: 6 });
        textAt(e.x, e.y + 1.2, e.z, String(Math.round(e.dmg)), e.dmg >= 15 ? "big" : "", 0.9);
        visOf("en").hitT = 0.16;
        s.stop = Math.max(s.stop, 0.035);
        play(e.dmg >= 15 ? "fHitBig" : "fHit");
        pvpHit(e);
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
        flash(e.x, e.y, e.z, 1.8, e.color, 0.14);
        sparks(e.x, e.y, e.z, 12, [e.color, 0xffffff], { speed: 12, up: 5 });
        if (e.vfx === "ice" || e.vfx === "icebig") play("fIce");
        break;
      case "projEnd":
        break;
      case "explode":
        explosion(e.x, e.y, e.z, e.r, e.color, e.r >= 4.5);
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
          groundRing(f.x, f.z, 6, e.color, 0.5);
          sparks(f.x, f.y + 3, f.z, 18, [e.color, 0xffffff], { speed: 6, up: 6 });
        }
        break;
      case "lunge":
        f = fighter(e.id);
        if (f) {
          (function (ff, col) {
            var acc = 0;
            var dur = ff.act && ff.act.def ? ff.act.def.Dur : 0.5;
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
      case "land":
        groundRing(e.x, e.z, 4, 0xd8c8a8, 0.35, { boost: 0.8 });
        chips(e.x, 0.3, e.z, 6, 0x8a7a60, { speed: 6, up: 5 });
        shake(0.2, e.x, e.z);
        break;
    }
  }

  function puff(x, z, color) {
    sparks(x, 2.5, z, 22, [color, 0x220033], { speed: 7, up: 4, life: 0.5, size: 0.7, gravity: 0, spread: 2 });
    flash(x, 2.6, z, 3.4, color, 0.2);
    groundRing(x, z, 4, color, 0.35);
  }

  function onHit(e) {
    var s = st;
    var tgt = fighter(e.id);
    var v = visOf(e.id);
    if (v) v.hitT = 0.16;
    if (v && v.kind === "dummy") v.wob = 1;
    var col = e.color;
    flash(e.x, e.y, e.z, e.big ? 2.6 : 1.6, col, e.big ? 0.18 : 0.12);
    sparks(e.x, e.y, e.z, e.big ? 26 : 12, [col, 0xffffff, 0xffe08a], { speed: e.big ? 18 : 12, up: 6, life: 0.4 });
    if (e.big) groundRing(e.x, e.z, 5, col, 0.35, { y: Math.max(0.12, e.y - 3) });
    var mine = e.id === "me";
    var cls = mine ? "hurt" : e.big ? "big" : "";
    if (e.dmg > 0) textAt(e.x, e.y + 1.2, e.z, String(Math.round(e.dmg)), cls, e.big ? 1.1 : 0.85);
    s.stop = Math.max(s.stop, e.big ? 0.09 : 0.04);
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
    s.phase = "ko";
    s.koT = 0;
    s.victor = e.id === "me" ? "en" : "me";
    if (!s.why) s.why = "ko";
    flash(e.x, e.y + 1, e.z, 6, 0xffffff, 0.35);
    groundRing(e.x, e.z, 14, 0xffffff, 0.7);
    sparks(e.x, e.y + 1, e.z, 50, [0xffffff, 0xffd24a, 0xff6a3a], { speed: 22, up: 14, life: 0.8 });
    shake(0.8);
    showMsg(e.id === "me" ? "K.O." : "K.O.!", e.id === "me" ? "ko lose" : "ko", 2.4);
    play("fKo");
    if (S && S.cheer) S.cheer(1);
    // PvP: mein K.O. sofort melden
    if (s.pvp && e.id === "me") sendDuel(s.pvp.id, { k: "ko", n: s.pvp.n });
  }

  function onAoe(e) {
    var f = fighter(e.id);
    switch (e.vfx) {
      case "spin":
        (function (ff, col, r) {
          var g = geos();
          var grp = new THREE.Group();
          for (var i = 0; i < 2; i++) {
            var a = mesh(g.arc, glowMat(col, 0.8, 1.8));
            a.rotation.x = Math.PI / 2;
            a.rotation.z = i * Math.PI;
            a.scale.setScalar(r / 2.7);
            grp.add(a);
          }
          var dur = ff.act && ff.act.def ? ff.act.def.Dur : 0.5;
          addFx(grp, dur, function (ee, k) {
            grp.position.set(ff.x, ff.y + 2.4, ff.z);
            grp.rotation.y = k * Math.PI * 6;
            fade(ee, k * k);
          });
          groundRing(ff.x, ff.z, r, col, dur);
        })(f || { x: e.x, z: e.z, y: 0 }, e.color, e.r);
        play("fWhoosh");
        break;
      case "quake":
        groundRing(e.x, e.z, e.r * 1.2, 0xd8b070, 0.5);
        groundRing(e.x, e.z, e.r * 0.8, e.color, 0.4);
        chips(e.x, 0.6, e.z, hiQ() ? 30 : 12, [0x8a7a60, 0x6a5440, 0xffc21a], { speed: 14, up: 18 });
        rocks(e.x, e.z, e.r);
        shake(0.6, e.x, e.z);
        play("fBoom");
        break;
      case "nova":
        shell(e.x, 2.5, e.z, e.r, e.color, 0.6, 1.8);
        groundRing(e.x, e.z, e.r * 1.3, e.color, 0.6);
        groundRing(e.x, e.z, e.r * 0.9, 0xffd24a, 0.45);
        sparks(e.x, 2, e.z, 60, [e.color, 0xffd24a, 0xffffff], { speed: 26, up: 14, life: 0.7 });
        if (hiQ()) smoke(e.x, 2, e.z, e.r * 0.8, 1.2);
        shake(0.85, e.x, e.z);
        play("fBoom");
        break;
      case "boom":
        explosion(e.x, 1.5, e.z, e.r, e.color, false);
        break;
      default:
        groundRing(e.x, e.z, e.r, e.color, 0.4);
        sparks(e.x, 1.5, e.z, 20, e.color, { speed: 12, up: 6 });
    }
  }
  function rocks(x, z, r) {
    var g = geos();
    var n = hiQ() ? 8 : 5;
    for (var i = 0; i < n; i++) {
      (function (a) {
        var m = new THREE.Mesh(g.dodeca, solidMat(0x8a7a64, { rough: 1 }));
        m.userData.fxMat = true;
        var rr = r * (0.6 + Math.random() * 0.4);
        m.position.set(x + Math.cos(a) * rr, -0.5, z + Math.sin(a) * rr);
        var sc = 0.7 + Math.random() * 0.8;
        m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        addFx(m, 0.9, function (ee, k) {
          var up = k < 0.2 ? k / 0.2 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
          m.scale.set(sc, sc * 1.8 * up, sc);
          m.position.y = -0.3 + up * 0.9;
        });
      })((i / n) * Math.PI * 2 + Math.random() * 0.4);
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
    play("fBoom");
  }
  function onBlast(e) {
    switch (e.vfx) {
      case "bolt":
        lightning(e.x, e.z, e.color);
        break;
      case "pillar":
        pillar(e.x, e.z, e.r, e.color, 22);
        break;
      case "mega":
        explosion(e.x, 2, e.z, e.r, e.color, true);
        pillar(e.x, e.z, e.r * 0.7, 0xffd24a, 30);
        shake(1);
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
        flash(e.x, 1, e.z, 3, e.color, 0.18);
        sparks(e.x, 1, e.z, 16, [e.color, 0xffffff], { speed: 12, up: 8 });
        groundRing(e.x, e.z, e.r, e.color, 0.35);
        play("fIce");
        break;
      case "boom":
        explosion(e.x, 1, e.z, e.r, 0xff6a2a, false);
        break;
      default:
        explosion(e.x, 1, e.z, e.r, e.color, false);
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
    var g = geos();
    var grp = new THREE.Group();
    var outer = mesh(g.cyl, glowMat(e.color, 0.6, 1.8));
    outer.rotation.x = Math.PI / 2;
    outer.scale.set(e.width * 0.75, e.len, e.width * 0.75);
    outer.position.z = e.len / 2 + 1;
    var core = mesh(g.cyl, glowMat(0xffffff, 0.9, 1.2));
    core.rotation.x = Math.PI / 2;
    core.scale.set(e.width * 0.3, e.len, e.width * 0.3);
    core.position.z = e.len / 2 + 1;
    var rainbow = [0xff4a4a, 0xffd24a, 0x4aff7a, 0x4ac8ff, 0xd86bff];
    grp.add(outer);
    grp.add(core);
    var origin = mesh(g.sphere, glowMat(0xffffff, 0.9, 1.4));
    origin.scale.setScalar(e.width * 0.9);
    origin.position.z = 1;
    grp.add(origin);
    var acc = 0;
    addFx(grp, e.dur + 0.15, function (ee, k, dt) {
      grp.position.set(f.x, f.y + 3, f.z);
      grp.rotation.y = f.face;
      var pulse = 1 + Math.sin(ee.t * 40) * 0.12;
      outer.scale.x = e.width * 0.75 * pulse;
      outer.scale.z = e.width * 0.75 * pulse;
      outer.material.color.setHex(rainbow[Math.floor(ee.t * 12) % rainbow.length]).multiplyScalar(1.8);
      var a = ee.t > e.dur ? 1 - (ee.t - e.dur) / 0.15 : Math.min(1, ee.t * 10);
      outer.material.opacity = 0.6 * a;
      core.material.opacity = 0.9 * a;
      origin.material.opacity = 0.9 * a;
      acc += dt;
      if (acc > 0.04) {
        acc = 0;
        var d = Math.random() * e.len;
        sparks(f.x + Math.sin(f.face) * d, f.y + 3, f.z + Math.cos(f.face) * d, 2, rainbow[Math.floor(Math.random() * 5)], { speed: 5, up: 3, life: 0.35, size: 0.4, gravity: 0 });
      }
    });
    shake(0.3);
    play("fZap");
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
    return { pw: stats.power, hp: stats.hp };
  }
  Ft.invite = function (id) {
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
    if (pendingOut && now() - pendingOut.t < 20) {
      U.toast("⏳ Du wartest schon auf " + pendingOut.name + ".", "info");
      return;
    }
    var info = myPvpInfo();
    pendingOut = { id: id, n: nonce(), t: now(), name: p.name };
    sendDuel(id, { k: "inv", n: pendingOut.n, pw: info.pw, hp: info.hp });
    U.toast("⚔️ Herausforderung an " + p.name + " gesendet …", "info");
  };
  Ft.accept = function () {
    if (!pendingIn) return;
    var inv = pendingIn;
    pendingIn = null;
    U.closePopup();
    if (st) return;
    var info = myPvpInfo();
    sendDuel(inv.id, { k: "acc", n: inv.n, pw: info.pw, hp: info.hp });
    Ft.start({ kind: "pvp", name: inv.name, pvp: { id: inv.id, n: inv.n, host: false, power: inv.power, hp: inv.hp } });
  };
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
      if (st || !W || !W.ok || (pendingIn && pendingIn.id !== from)) {
        sendDuel(from, { k: "dec", n: m.n, busy: 1 });
        return;
      }
      pendingIn = { id: from, n: m.n, t: now(), name: name, power: m.pw, hp: m.hp };
      var pw = Cb.power(m.pw);
      U.popup('<div class="popup duel-inv"><h2>⚔️ Herausforderung!</h2><div class="face">' + pw.Icon + '</div><p><b>' + esc(name) + "</b> will gegen dich in der Arena kämpfen!</p><p class=\"note\">Kraft: " + esc(pw.Icon + " " + pw.Name) + " · ❤️ " + m.hp + '</p><div class="btns">' + U.h.btn("btn-green btn-big", "⚔️ Annehmen", "duelAccept") + U.h.btn("btn-red btn-big", "Ablehnen", "duelDecline") + "</div></div>", { front: true, sound: "alarm" });
      return;
    }
    if (m.k === "acc") {
      if (!pendingOut || pendingOut.id !== from || pendingOut.n !== m.n || st) return;
      pendingOut = null;
      if (U.popupIsOpen()) U.closePopup();
      Ft.start({ kind: "pvp", name: name, pvp: { id: from, n: m.n, host: true, power: m.pw, hp: m.hp } });
      return;
    }
    if (m.k === "dec") {
      if (!pendingOut || pendingOut.id !== from || pendingOut.n !== m.n) return;
      pendingOut = null;
      U.toast(m.busy ? "⚔️ " + name + " ist gerade beschäftigt." : "⚔️ " + name + " hat abgelehnt.", "info");
      return;
    }
    // Ab hier nur im laufenden Duell mit genau diesem Spieler
    if (!st || !st.pvp || st.pvp.id !== from || st.pvp.n !== m.n) return;
    st.lastRecv = now();
    var en = st.en;
    switch (m.k) {
      case "st":
        st.remoteTarget = m;
        if (!en.ko) {
          en.hp = Math.min(en.maxHp, m.hp);
          en.blocking = !!m.b;
          en.shield = m.sh;
          en.stunT = m.s ? Math.max(en.stunT, 0.15) : en.stunT;
          en.freezeT = m.fz ? Math.max(en.freezeT, 0.15) : en.freezeT;
          en.guard = m.g;
          en.slow = m.sl ? 0.5 : 0;
          if (!en.act) en.anim = ANIMS[m.a] || "idle";
          en.speedMove = m.a === 1 ? 1 : 0;
        }
        break;
      case "atk":
        if (st.phase !== "fight") break;
        if (m.kind === "dash") {
          st.sim.emit("dash", { id: "en", x: en.x, z: en.z, dx: 0, dz: 0 });
          break;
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
        if (!en.ko && st.phase === "fight") {
          st.sim.knockOut(en, st.me);
        }
        break;
      case "quit":
        if (st.phase === "fight" || st.phase === "intro") {
          st.why = "quit";
          st.phase = "fight";
          st.sim.knockOut(en, st.me);
        }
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

  function pvpUpdateRemote(dt) {
    var s = st;
    var en = s.en;
    var r = s.remoteTarget;
    if (r && !en.ko) {
      var k = 1 - Math.exp(-dt * 14);
      var dx = r.x - en.x;
      var dz = r.z - en.z;
      if (Math.abs(dx) + Math.abs(dz) > 12) {
        en.x = r.x;
        en.z = r.z;
      } else {
        en.x += dx * k;
        en.z += dz * k;
      }
      en.y += (r.y - en.y) * k;
      en.face += angDiff(r.f, en.face) * k;
    }
    // Verbindung weg?
    if (now() - s.lastRecv > 8 && s.phase === "fight") {
      s.why = "left";
      s.sim.knockOut(en, s.me);
    }
  }
  function pvpSend(dt) {
    var s = st;
    s.sendT += dt;
    if (s.sendT < 1 / 12) return;
    s.sendT = 0;
    var me = s.me;
    sendDuel(s.pvp.id, {
      k: "st",
      n: s.pvp.n,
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
    sendDuel(s.pvp.id, { k: "atk", n: s.pvp.n, kind: kind, key: key, x: +me.x.toFixed(2), z: +me.z.toFixed(2), f: +me.face.toFixed(3), tx: act && act.tx !== null && act.tx !== undefined ? +act.tx.toFixed(2) : null, tz: act && act.tz !== null && act.tz !== undefined ? +act.tz.toFixed(2) : null });
  }
  function pvpHit(e) {
    var s = st;
    sendDuel(s.pvp.id, { k: "hit", n: s.pvp.n, dmg: e.dmg, stun: e.stun, knock: e.knock, up: e.up, dx: e.dx, dz: e.dz, slow: e.slow, slowT: e.slowT, freeze: e.freeze, pull: e.pull, skill: e.skill ? 1 : 0, ub: e.unblockable ? 1 : 0 });
  }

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
      if (d > 8 || P.y > 6 || P.y < -2) return null;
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
    html += '<div class="duel-head">';
    html += '<div class="dh-box"><span class="dh-big">🏆 ' + c.Trophies + '</span><span class="dh-sub">Pokale (Rekord ' + c.Best + ")</span></div>";
    html += '<div class="dh-box"><span class="dh-big">' + c.Wins + " : " + c.Losses + '</span><span class="dh-sub">Siege : Niederlagen' + (c.Streak >= 2 ? " · 🔥" + c.Streak : "") + "</span></div>";
    html += '<div class="dh-box"><span class="dh-big">💪 Lv ' + cl.level + '</span><span class="dh-sub">Kampf-Level · ❤️ ' + Cb.playerStats(c).hp + '</span><div class="bar"><i style="width:' + Math.round(cl.frac * 100) + '%"></i></div></div>';
    html += '<div class="dh-box"><span class="dh-big">' + pw.Icon + " " + esc(pw.Name) + '</span><span class="dh-sub">Meisterschaft ' + ml.level + '</span><div class="bar"><i style="width:' + Math.round(ml.frac * 100) + '%"></i></div></div>';
    html += "</div>";
    var tabs = [["ladder", "🏟️ Liga"], ["mgr", "👔 Deine Manager"], ["train", "🥊 Training"], ["pvp", "🌍 Spieler"], ["powers", "✨ Kräfte"]];
    html += '<div class="tabs">';
    tabs.forEach(function (t) {
      html += '<button class="tab' + (tab === t[0] ? " on" : "") + '"' + h.attr("duelTab", t[0]) + ">" + t[1] + "</button>";
    });
    html += "</div>";
    if (tab === "ladder") {
      html += '<p class="note">Besiege die Manager-Liga der Reihe nach. Jeder erste Sieg gibt <b>doppelte Pokale</b>, manche sogar 💎 Gems. Am Ende wartet der Boss!</p>';
      html += controlsHtml();
      html += '<div class="cards duel-cards">';
      Cb.LADDER.forEach(function (b, i) {
        var done = i < c.Stage;
        var cur = i === c.Stage;
        var locked = i > c.Stage;
        var p = Cb.power(b.Power);
        var r = Cb.rewardFor("ladder", i, true, !done);
        html += '<div class="card duel-card' + (cur ? " cur" : "") + (locked ? " locked" : "") + (b.Boss ? " boss" : "") + '" style="--rc:' + rarColor(b.Rarity) + '">';
        html += '<div class="card-head"><span class="card-icon">' + (b.Boss ? "👑" : locked ? "🔒" : done ? "✅" : "⚔️") + "</span><div><h3>" + (i + 1) + ". " + esc(b.Name) + '</h3><div class="sub">' + esc(F.rarityDef(b.Rarity).Name) + " · " + p.Icon + " " + esc(p.Name) + " · ❤️ " + b.Hp + "</div></div></div>";
        html += '<div class="sub">Sieg: 🏆 +' + r.Trophies + (r.Gems ? " · 💎 +" + r.Gems : "") + " · ⭐ +" + r.Xp + " XP</div>";
        if (!locked) html += h.btn(cur ? "btn-gold" : "btn-blue", done ? "🔁 Nochmal" : "⚔️ Kämpfen!", "duelLadder", String(i), null, null, !W || !W.ok);
        html += "</div>";
      });
      html += "</div>";
    } else if (tab === "mgr") {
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
        html += '<div class="card-head"><span class="card-icon">' + (br ? br.Icon : "👔") + "</span><div><h3>" + esc(br ? br.Name : m.Name) + '</h3><div class="sub">' + esc(F.rarityDef(m.Rarity).Name) + " · " + p.Icon + " " + esc(p.Name) + " · ❤️ " + bot.Hp + "</div></div></div>";
        html += h.btn("btn-blue", "⚔️ Duell", "duelMgr", String(m.Uid), null, null, !W || !W.ok);
        html += "</div>";
      });
      html += "</div>";
    } else if (tab === "train") {
      html += '<p class="note">Übe Kombos an der Trainingspuppe – sie schlägt nicht zurück. Probier alle Kräfte aus! Puppe besiegen: ✨ Meisterschaft.</p>';
      html += controlsHtml();
      html += '<div class="tips"><p>💡 <b>Kombo:</b> 4× schlagen – der letzte Schlag schleudert den Gegner weg.</p><p>💡 <b>Kombo-Ketten:</b> Nach dem Schleudern sofort eine Kraft (z. B. Z) hinterher!</p><p>💡 <b>Blocken</b> hält Schläge von vorne auf. Zu viel Blocken bricht die Deckung.</p><p>💡 <b>Ausweichen</b> macht kurz unverwundbar.</p></div>';
      html += '<div class="grid-actions">' + h.btn("btn-gold btn-big", "🥊 Training starten", "duelTrain", null, null, null, !W || !W.ok) + h.btn("btn-blue btn-big", "🏟️ Zur Arena laufen", "duelGoArena", null, null, null, !W || !W.ok) + "</div>";
    } else if (tab === "pvp") {
      var N = IM.Net;
      html += '<p class="note">Fordere andere Spieler zum Live-Duell heraus! Sieg: 🏆 +12 · Niederlage: 🏆 −4.</p>';
      var peers = N && N.peers ? N.peers() : {};
      var ids = Object.keys(peers).filter(function (id) {
        return peers[id].name;
      });
      if (!ids.length) html += '<p class="note">Gerade ist niemand sonst online. Schick deinen Freunden den Link – dann könnt ihr gegeneinander kämpfen!</p>';
      html += '<div class="lb">';
      ids.forEach(function (id) {
        var p = peers[id];
        var waiting = pendingOut && pendingOut.id === id;
        html += '<div class="lb-row"><span class="lb-name">' + esc(p.name) + '</span><span class="lb-lv">Lv ' + p.level + "</span>" + h.btn("btn-small " + (waiting ? "btn-blue" : "btn-red"), waiting ? "⏳ Wartet …" : "⚔️ Herausfordern", "duelInvite", id, null, null, waiting || !W || !W.ok) + "</div>";
      });
      html += "</div>";
      html += '<p class="note">PvP-Bilanz: ' + c.PvpWins + " Siege · " + c.PvpLosses + " Niederlagen</p>";
    } else if (tab === "powers") {
      html += '<p class="note">Kräfte kaufst du mit 🏆 Pokalen. Jede Kraft hat 4 Fähigkeiten (Z, X, C, V). C und V werden mit mehr <b>Meisterschaft</b> frei – kämpfe mit der Kraft, um sie zu steigern.</p>';
      html += '<div class="cards duel-cards">';
      Cb.POWERS.forEach(function (p) {
        var owned = !!c.Owned[p.Id];
        var eq = c.Power === p.Id;
        var m = Cb.mastery(p.Id, c);
        html += '<div class="card power-card' + (eq ? " eq" : "") + '" style="--rc:' + hexCss(p.Color) + '">';
        html += '<div class="card-head"><span class="card-icon">' + p.Icon + "</span><div><h3>" + esc(p.Name) + '</h3><div class="sub">' + esc(p.Desc) + "</div></div></div>";
        if (owned) html += '<div class="sub">Meisterschaft ' + m.level + '</div><div class="bar"><i style="width:' + Math.round(m.frac * 100) + '%"></i></div>';
        html += '<div class="pw-skills">';
        p.Skills.forEach(function (s) {
          var ok = owned && m.level >= Cb.SKILL_UNLOCK[s.Key];
          html += '<div class="pw-sk' + (ok ? "" : " off") + '"><b>' + s.Key + "</b> " + s.Icon + " " + esc(s.Name) + '<span class="sub"> · ' + esc(Cb.describeSkill(s)) + (Cb.SKILL_UNLOCK[s.Key] > 1 ? " · ab M" + Cb.SKILL_UNLOCK[s.Key] : "") + "</span></div>";
        });
        html += "</div>";
        if (eq) html += '<div class="tag" style="--rc:var(--gold)">✅ Ausgerüstet</div>';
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
    U.registerPanel("duel", "⚔️ Arena-Duelle", panelHtml);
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
        if (String(x.Uid) === String(uid)) m = x;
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
    AC.duelDecline = function () {
      Ft.decline();
    };
    AC.duelAgain = function () {
      U.closePopup();
      if (lastCfg && lastCfg.kind !== "pvp") Ft.start(lastCfg);
    };
    AC.duelNext = function () {
      U.closePopup();
      if (lastCfg && lastCfg.kind === "ladder") {
        var n = lastCfg.stage + 1;
        if (n < Cb.LADDER.length && n <= Cb.data().Stage) Ft.start(ladderCfg(n));
      }
    };
    AC.duelMenu = function () {
      U.closePopup();
      U.openPanel("duel");
    };
    AC.powerBuy = function (id) {
      var r = Cb.buyPower(id);
      if (r[0]) {
        var p = Cb.power(id);
        play("purchase");
        U.toast("✨ Neue Kraft: " + p.Icon + " " + p.Name + "!", "success");
        Cb.equip(id);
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
  registerUi();
})(typeof window !== "undefined" ? window : globalThis);
