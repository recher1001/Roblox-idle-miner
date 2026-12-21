/*
  world3d.js - begehbare 3D-Welt wie im Roblox-Spiel
  ===================================================
  Gleicher Aufbau wie MineBuilder.luau / WorldSetup.luau:
    * Grube mit 10 Ebenen pro Abschnitt, Aufzug links, breite Leiter vorne rechts
    * Aufzugslager (Depot), Händler-Haus mit Schienen und Lore
    * rotes Manager-Laufband vor der Mine (Kaufen mit E)
    * Shop-Stand und Eier-Stand, Brunnen, Bäume, Berge
  Steuerung:
    * Tastatur: WASD / Pfeile laufen, Leertaste springen, Shift sprinten, E benutzen
    * Maus: ziehen = Kamera drehen, Rad = Zoom, Klick auf Ebene/Aufzug/Händler = arbeiten
    * Touch: Joystick links, ziehen = Kamera, Sprung-Knopf, Prompt antippen
  Die Spiellogik (game.js) bleibt unverändert, hier wird nur angezeigt und gesteuert.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var W = { ok: false, mineView: false };
  IM.World = W;

  var THREE, G, F, C, B, U;

  // ------------------------------------------------------------------
  // Maße wie in MineBuilder.luau
  // ------------------------------------------------------------------
  var LH = 14;
  var MAXL = 10;
  var PIT_MIN_X = -10;
  var PIT_MAX_X = 38;
  var PIT_BACK_Z = -40;
  var PIT_FRONT_Z = -14;
  var LEVEL_MIN_X = -4;
  var PIT_BOTTOM = -LH * MAXL - 6;
  var PLOT_HALF = 65;
  var LADDER_X0 = 30;
  var LADDER_X1 = 38;
  var LADDER_Z = -15.2; // Kletterposition (Spielermitte)
  var ELEV_X = -7;
  var ELEV_Z = -34;
  var ELEV_TOP = 18;
  var DEPOT = [-19, 0, -31];
  var WH = [-44, 0, -31];
  var SPAWN = [14, 0, 24];
  var CONV_Z = 80;
  var CONV_LEN = 110;
  var CONV_FROM = -CONV_LEN / 2 + 2;
  var CONV_TO = CONV_LEN / 2 - 2;
  var SHOP_STALL = [-44, 0, 112];
  var EGG_STALL = [44, 0, 112];
  var PLAZA = [0, 0, 128];

  var COL = {
    Grass: 0x6e9448,
    Meadow: 0x78a24e,
    Dirt: 0x785c40,
    Rock: 0x5c544e,
    DarkRock: 0x3a3432,
    Wood: 0x8c603a,
    DarkWood: 0x604028,
    Metal: 0x787c84,
    DarkMetal: 0x404248,
    Gold: 0xffc440,
    Roof: 0xb03c30,
    Wall: 0xe2d0b0,
    Lamp: 0xffc478,
    Skin: 0xf0c4a0,
    Shirt: 0x406eb0,
    Pants: 0x3a3e54,
    Helmet: 0xffcc28,
    Walk: 0xc9c2d6,
  };

  // Spieler-Physik (ähnlich Roblox: 16 Studs/s, Sprint x1,7)
  var R = 0.95;
  var H = 5.2;
  var WALK = 16;
  var SPRINT_MULT = 1.7;
  var GRAV = 110;
  var JUMP = 38;
  var STEP = 1.15;
  var CLIMB = 12;
  var EPS = 1e-4;
  var PROMPT_DIST = 10.5;

  var FONT = '"Fredoka", "Trebuchet MS", "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
  var EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Segoe UI Symbol", sans-serif';

  // ------------------------------------------------------------------
  // Hilfen
  // ------------------------------------------------------------------
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function parseColor(c) {
    if (typeof c === "number") return c;
    var s = String(c || "");
    var m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(s);
    if (m) {
      var r = clamp(Math.round(+m[1]), 0, 255);
      var g = clamp(Math.round(+m[2]), 0, 255);
      var b = clamp(Math.round(+m[3]), 0, 255);
      return (r << 16) | (g << 8) | b;
    }
    if (/^#[0-9a-f]{6}$/i.test(s)) return parseInt(s.slice(1), 16);
    return 0xffffff;
  }
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function (a, b) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var r = s / 4294967296;
      return a === undefined ? r : a + (b - a) * r;
    };
  }
  function $(id) {
    return doc.getElementById(id);
  }
  function esc(s) {
    return U.h.esc(s);
  }

  // ------------------------------------------------------------------
  // Materialien & Geometrie
  // ------------------------------------------------------------------
  var unitBox = null;
  var BOXP = null;
  var BOXN = null;
  var matCache = {};
  var vcLambert = null;
  var vcBasic = null;

  function lambert(hex) {
    var k = "l" + hex;
    if (!matCache[k]) matCache[k] = new THREE.MeshLambertMaterial({ color: hex });
    return matCache[k];
  }
  function basic(hex) {
    var k = "b" + hex;
    if (!matCache[k]) matCache[k] = new THREE.MeshBasicMaterial({ color: hex });
    return matCache[k];
  }
  function boxMesh(sx, sy, sz, hex, neon) {
    var m = new THREE.Mesh(unitBox, neon ? basic(hex) : lambert(hex));
    m.scale.set(sx, sy, sz);
    return m;
  }

  // Viele Teile zu einem Mesh zusammenfassen (schnell auf Handy/iPad)
  var tmpM4 = null;
  var tmpN3 = null;
  var tmpQ = null;
  var tmpE = null;
  var tmpS = null;
  var tmpP = null;
  var tmpV = null;

  function Merger() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  Merger.prototype.add = function (cx, cy, cz, sx, sy, sz, hex, rx, ry, rz) {
    tmpP.set(cx, cy, cz);
    tmpE.set(rx || 0, ry || 0, rz || 0);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(sx, sy, sz);
    tmpM4.compose(tmpP, tmpQ, tmpS);
    tmpN3.getNormalMatrix(tmpM4);
    var r = ((hex >> 16) & 255) / 255;
    var g = ((hex >> 8) & 255) / 255;
    var b = (hex & 255) / 255;
    for (var i = 0; i < BOXP.length; i += 3) {
      tmpV.set(BOXP[i], BOXP[i + 1], BOXP[i + 2]).applyMatrix4(tmpM4);
      this.p.push(tmpV.x, tmpV.y, tmpV.z);
      tmpV.set(BOXN[i], BOXN[i + 1], BOXN[i + 2]).applyMatrix3(tmpN3).normalize();
      this.n.push(tmpV.x, tmpV.y, tmpV.z);
      this.c.push(r, g, b);
    }
  };
  Merger.prototype.box = function (x0, y0, z0, x1, y1, z1, hex) {
    this.add((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, hex);
  };
  Merger.prototype.mesh = function (neon) {
    if (!this.p.length) return null;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, neon ? vcBasic : vcLambert);
  };

  // ------------------------------------------------------------------
  // Kollision: achsenparallele Kisten
  // ------------------------------------------------------------------
  var solidsStatic = [];
  var solidsLevel = [];
  var targetsStatic = [];
  var targetsLevel = [];

  function solid(list, x0, y0, z0, x1, y1, z1, opts) {
    var s = { x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, mv: !!(opts && opts.mv), noRay: !!(opts && opts.noRay) };
    list.push(s);
    return s;
  }
  function target(list, x0, y0, z0, x1, y1, z1, kind, arg) {
    list.push({ x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, kind: kind, arg: arg });
  }
  // sichtbar + fest
  function part(mg, list, x0, y0, z0, x1, y1, z1, hex) {
    mg.box(x0, y0, z0, x1, y1, z1, hex);
    if (list) solid(list, x0, y0, z0, x1, y1, z1);
  }

  function overlaps(s, x, y, z) {
    return x + R > s.x0 + EPS && x - R < s.x1 - EPS && y + H > s.y0 + EPS && y < s.y1 - EPS && z + R > s.z0 + EPS && z - R < s.z1 - EPS;
  }
  function hitAny(x, y, z) {
    var lists = [solidsStatic, solidsLevel];
    for (var li = 0; li < 2; li++) {
      var L = lists[li];
      for (var i = 0; i < L.length; i++) if (overlaps(L[i], x, y, z)) return L[i];
    }
    return null;
  }
  function inside(s, x, y, z) {
    return x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && z > s.z0 && z < s.z1;
  }
  // Strahl gegen Kiste: Abstand t oder Infinity
  function rayBox(o, d, s, tmax) {
    var t0 = 0;
    var t1 = tmax;
    var mins = [s.x0, s.y0, s.z0];
    var maxs = [s.x1, s.y1, s.z1];
    var os = [o.x, o.y, o.z];
    var ds = [d.x, d.y, d.z];
    for (var a = 0; a < 3; a++) {
      if (Math.abs(ds[a]) < 1e-9) {
        if (os[a] < mins[a] || os[a] > maxs[a]) return Infinity;
      } else {
        var inv = 1 / ds[a];
        var ta = (mins[a] - os[a]) * inv;
        var tb = (maxs[a] - os[a]) * inv;
        if (ta > tb) {
          var tt = ta;
          ta = tb;
          tb = tt;
        }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) return Infinity;
      }
    }
    return t0;
  }
  // nächstes festes Teil auf dem Strahl (Teile, in denen der Start liegt, zählen nicht)
  function rayBlock(o, d, tmax) {
    var best = tmax;
    var lists = [solidsStatic, solidsLevel];
    for (var li = 0; li < 2; li++) {
      var L = lists[li];
      for (var i = 0; i < L.length; i++) {
        var s = L[i];
        if (s.noRay) continue;
        if (W.mineView && s.mv) continue;
        if (inside(s, o.x, o.y, o.z)) continue;
        var t = rayBox(o, d, s, best);
        if (t < best) best = t;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------
  // Texturen (Schilder, Emojis)
  // ------------------------------------------------------------------
  function canvas2d(w, h) {
    var cv = doc.createElement("canvas");
    cv.width = w;
    cv.height = h;
    var g = null;
    try {
      g = cv.getContext("2d");
    } catch (e) {
      g = null;
    }
    return { cv: cv, g: g };
  }
  function textTexture(text, w, h, bg, fg) {
    var c = canvas2d(w, h);
    var g = c.g;
    if (g) {
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
      }
      var size = Math.round(h * 0.62);
      g.font = "800 " + size + "px " + FONT;
      while (g.measureText(text).width > w * 0.92 && size > 10) {
        size -= 2;
        g.font = "800 " + size + "px " + FONT;
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = Math.max(2, size * 0.14);
      g.strokeStyle = "rgba(0,0,0,0.65)";
      g.strokeText(text, w / 2, h / 2 + size * 0.04);
      g.fillStyle = fg;
      g.fillText(text, w / 2, h / 2 + size * 0.04);
    }
    var t = new THREE.CanvasTexture(c.cv);
    t.anisotropy = 4;
    return t;
  }
  function signPlane(text, w, h, bg, fg) {
    var px = 512;
    var tex = textTexture(text, px, Math.max(32, Math.round((px * h) / w)), bg, fg);
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: !bg });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.userData.disposable = true;
    return m;
  }
  var emojiMats = {};
  function emojiMaterial(icon) {
    if (emojiMats[icon]) return emojiMats[icon];
    var c = canvas2d(128, 128);
    if (c.g) {
      c.g.font = "96px " + EMOJI_FONT;
      c.g.textAlign = "center";
      c.g.textBaseline = "middle";
      c.g.fillText(icon, 64, 72);
    }
    var tex = new THREE.CanvasTexture(c.cv);
    emojiMats[icon] = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    return emojiMats[icon];
  }
  function emojiSprite(icon, scale) {
    var s = new THREE.Sprite(emojiMaterial(icon));
    s.scale.set(scale, scale, 1);
    return s;
  }

  function disposeTree(obj) {
    obj.traverse(function (o) {
      if (o.geometry && o.geometry !== unitBox && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.userData && o.userData.disposable && o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }

  // ------------------------------------------------------------------
  // Figuren (Kumpel, Manager, Spieler)
  // ------------------------------------------------------------------
  function figure(o) {
    var g = new THREE.Group();
    var limbs = {};
    function limb(name, x, y, hex) {
      var piv = new THREE.Group();
      piv.position.set(x, y, 0);
      var m = boxMesh(1, 2, 1, hex);
      m.position.y = -1;
      piv.add(m);
      g.add(piv);
      limbs[name] = piv;
      return piv;
    }
    limb("hipL", -0.5, 2, o.pants);
    limb("hipR", 0.5, 2, o.pants);
    var torso = boxMesh(2, 2, 1, o.shirt);
    torso.position.y = 3;
    g.add(torso);
    limb("shL", -1.5, 4, o.arms || o.skin);
    var shR = limb("shR", 1.5, 4, o.arms || o.skin);
    if (o.icon) {
      var sp = emojiSprite(o.icon, o.iconScale || 2.6);
      sp.position.y = 5.2;
      g.add(sp);
    } else {
      var head = boxMesh(1.25, 1.25, 1.25, o.skin);
      head.position.y = 4.62;
      g.add(head);
      var e1 = boxMesh(0.2, 0.26, 0.06, 0x24202a);
      e1.position.set(-0.26, 4.74, 0.63);
      g.add(e1);
      var e2 = boxMesh(0.2, 0.26, 0.06, 0x24202a);
      e2.position.set(0.26, 4.74, 0.63);
      g.add(e2);
      if (o.hat === "helmet") {
        var hm = boxMesh(1.5, 0.5, 1.5, o.hatColor);
        hm.position.y = 5.45;
        g.add(hm);
        var lamp = boxMesh(0.42, 0.36, 0.14, 0xfff2a8, true);
        lamp.position.set(0, 5.45, 0.8);
        g.add(lamp);
      } else if (o.hat === "cap") {
        var cp = boxMesh(1.4, 0.45, 1.4, o.hatColor);
        cp.position.y = 5.45;
        g.add(cp);
        var brim = boxMesh(1.3, 0.15, 0.7, o.hatColor);
        brim.position.set(0, 5.27, 0.95);
        g.add(brim);
      } else if (o.hat === "hair") {
        var hr = boxMesh(1.35, 0.4, 1.35, o.hatColor);
        hr.position.y = 5.38;
        g.add(hr);
        var back = boxMesh(1.35, 0.8, 0.3, o.hatColor);
        back.position.set(0, 4.95, -0.55);
        g.add(back);
      }
    }
    if (o.pickaxe) {
      var handle = boxMesh(0.22, 0.22, 2.6, COL.Wood);
      handle.position.set(0, -1.9, 0.9);
      shR.add(handle);
      var pick = boxMesh(1.7, 0.28, 0.32, COL.Metal);
      pick.position.set(0, -1.9, 2.1);
      shR.add(pick);
    }
    g.userData.limbs = limbs;
    return g;
  }
  function animFigure(f, phase, amt, dig) {
    var L = f.userData.limbs;
    if (!L) return;
    var s = Math.sin(phase) * 0.8 * amt;
    L.hipL.rotation.x = s;
    L.hipR.rotation.x = -s;
    L.shL.rotation.x = -s;
    L.shR.rotation.x = dig ? -1.1 + Math.sin(phase * 1.6) * 0.9 : s;
  }

  // ------------------------------------------------------------------
  // Zustand
  // ------------------------------------------------------------------
  var renderer = null;
  var scene = null;
  var camera = null;
  var canvas = null;
  var labelsLayer = null;
  var promptEl = null;
  var staticGroup = null;
  var levelGroup = null;
  var dynGroup = null;
  var cabin = null;
  var cabinLoad = null;
  var rope = null;
  var cart = null;
  var cartLoad = null;
  var depotFill = null;
  var gem = null;
  var water = null;
  var cloudGroup = null;
  var lastFrame = 0;
  var clock = 0;
  var contextLost = false;

  var player = {
    p: null,
    v: null,
    face: Math.PI,
    onGround: false,
    climbing: false,
    climbedUp: false,
    moveLock: false,
    ladderCooldown: 0,
    model: null,
    phase: 0,
    speed: 0,
    climbHintShown: false,
  };
  var cam = { yaw: 0, pitch: 0.52, dist: 28, d: 28 };
  var mv = { y: 10, target: -7 };

  var input = {
    keys: {},
    jx: 0,
    jy: 0,
    jumpHeld: false,
    sprintToggle: false,
  };

  var levelSig = "";
  var levelInfo = { sec: 1, first: 1, last: 0, lastSlot: 0, lockedSlot: 0, lockedIndex: 0 };
  var levelRefs = {}; // index -> { crateFill, miner, label refs }
  var miners = [];
  var mgrFigs = {};
  var marketFigs = {};
  var petSprites = [];
  var petSig = "";
  var labels = [];
  var stationLabels = {};
  var unlockLabel = null;

  // ------------------------------------------------------------------
  // Beschriftungen (wie BillboardGuis)
  // ------------------------------------------------------------------
  function addLabel(cls, html, x, y, z, maxDist) {
    var el = doc.createElement("div");
    el.className = "wl " + cls;
    el.innerHTML = html;
    el.style.display = "none";
    labelsLayer.appendChild(el);
    var L = { el: el, pos: new THREE.Vector3(x, y, z), maxDist: maxDist, shown: false, occluded: false, html: html, z: -1, mvOnly: false, always: false };
    labels.push(L);
    return L;
  }
  function removeLabel(L) {
    if (!L) return;
    var i = labels.indexOf(L);
    if (i >= 0) labels.splice(i, 1);
    if (L.el.parentNode) L.el.parentNode.removeChild(L.el);
  }
  function setHtml(el, html) {
    if (el && el.__html !== html) {
      el.__html = html;
      el.innerHTML = html;
    }
  }
  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }
  function setHidden(el, hidden) {
    if (el && el.hidden !== hidden) el.hidden = hidden;
  }

  var projV = null;
  function updateLabels() {
    var w = labelsLayer.clientWidth;
    var h = labelsLayer.clientHeight;
    var cp = camera.position;
    var topBand = h < 560 ? 70 : 128;
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      var show = true;
      var dist = cp.distanceTo(L.pos);
      if (L.mvOnly && !W.mineView) show = false;
      else if (!L.always && !W.mineView && dist > L.maxDist) show = false;
      else if (L.occluded) show = false;
      var x = 0;
      var y = 0;
      if (show) {
        projV.copy(L.pos).project(camera);
        if (projV.z > 1 || projV.z < -1 || projV.x < -1.25 || projV.x > 1.25 || projV.y < -1.3 || projV.y > 1.4) show = false;
        x = ((projV.x + 1) / 2) * w;
        y = ((1 - projV.y) / 2) * h;
        if (y < topBand) show = false;
      }
      if (show !== L.shown) {
        L.shown = show;
        L.el.style.display = show ? "" : "none";
      }
      if (show) {
        L.el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
        var zi = String(Math.max(1, 2000 - Math.round(dist)));
        if (L.el.style.zIndex !== zi) L.el.style.zIndex = zi;
      }
    }
  }
  function updateOcclusion() {
    var cp = camera.position;
    var d = new THREE.Vector3();
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      if (L.always) {
        L.occluded = false;
        continue;
      }
      d.copy(L.pos).sub(cp);
      var len = d.length();
      if (len < 0.01 || (!W.mineView && len > L.maxDist)) {
        L.occluded = false;
        continue;
      }
      d.multiplyScalar(1 / len);
      L.occluded = rayBlock(cp, d, len - 0.8) < len - 0.8;
    }
  }

  W.screenPos = function (key) {
    var L = stationLabels[key];
    if (!L || !camera) return null;
    projV.copy(L.pos).project(camera);
    if (projV.z > 1 || projV.z < -1) return null;
    var w = labelsLayer.clientWidth;
    var h = labelsLayer.clientHeight;
    return { x: ((projV.x + 1) / 2) * w, y: ((1 - projV.y) / 2) * h };
  };

  // ------------------------------------------------------------------
  // Statische Welt
  // ------------------------------------------------------------------
  function buildSky() {
    var geo = new THREE.SphereGeometry(700, 24, 12);
    var cols = [];
    var pos = geo.attributes.position;
    var top = new THREE.Color(0x4f8cff);
    var mid = new THREE.Color(0xa9d2ff);
    var low = new THREE.Color(0xd9c8ff);
    var c = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 700;
      if (y > 0.25) c.copy(mid).lerp(top, Math.min(1, (y - 0.25) / 0.75));
      else c.copy(low).lerp(mid, clamp((y + 0.1) / 0.35, 0, 1));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    var mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    var sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -10;
    scene.add(sky);
    W.sky = sky;
    var sun = emojiSprite("☀️", 60);
    sun.material = sun.material.clone();
    sun.material.fog = false;
    sun.position.set(220, 300, -380);
    sky.add(sun);
    // Wolken
    cloudGroup = new THREE.Group();
    var cm = new Merger();
    var r = rng(4242);
    for (var k = 0; k < 14; k++) {
      var cx = r(-320, 320);
      var cy = r(90, 140);
      var cz = r(-260, 300);
      for (var j = 0; j < 4; j++) {
        cm.add(cx + r(-14, 14), cy + r(-3, 3), cz + r(-8, 8), r(14, 26), r(5, 8), r(10, 18), 0xffffff);
      }
    }
    var clouds = cm.mesh(true);
    if (clouds) {
      clouds.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, fog: false });
      cloudGroup.add(clouds);
    }
    scene.add(cloudGroup);
  }

  function buildGround(mg, S) {
    // Plot rund um die Grube (Oberkante y = 0)
    function ground(x0, z0, x1, z1, hex) {
      part(mg, S, x0, -2, z0, x1, 0, z1, hex);
      mg.box(x0, -8, z0, x1, -2, z1, COL.Dirt);
    }
    ground(-PLOT_HALF, PIT_FRONT_Z, PLOT_HALF, 60, COL.Grass);
    ground(-PLOT_HALF, -60, PLOT_HALF, PIT_BACK_Z, COL.Grass);
    ground(-PLOT_HALF, PIT_BACK_Z, PIT_MIN_X, PIT_FRONT_Z, COL.Grass);
    ground(PIT_MAX_X, PIT_BACK_Z, PLOT_HALF, PIT_FRONT_Z, COL.Grass);
    // Umgebung
    part(mg, S, -200, -2, 60, 200, 0, 100, COL.Walk); // Gehweg mit Laufband
    part(mg, S, -200, -2, 100, 200, 0, 260, COL.Meadow);
    part(mg, S, -200, -2, -60, -PLOT_HALF, 0, 60, COL.Meadow);
    part(mg, S, PLOT_HALF, -2, -60, 200, 0, 60, COL.Meadow);
    part(mg, S, -200, -2, -160, 200, 0, -60, COL.Meadow);
    // Plot-Rand (flach)
    var edge = 0xf2ecff;
    mg.box(-PLOT_HALF, 0, 59.4, PLOT_HALF, 0.08, 60, edge);
    mg.box(-PLOT_HALF, 0, -60, PLOT_HALF, 0.08, -59.4, edge);
    mg.box(-PLOT_HALF, 0, -60, -PLOT_HALF + 0.6, 0.08, 60, edge);
    mg.box(PLOT_HALF - 0.6, 0, -60, PLOT_HALF, 0.08, 60, edge);
    // Spawn-Platte
    mg.box(SPAWN[0] - 4, 0, SPAWN[2] - 4, SPAWN[0] + 4, 0.1, SPAWN[2] + 4, 0x5a48c8);
    mg.box(SPAWN[0] - 2.6, 0.1, SPAWN[2] - 2.6, SPAWN[0] + 2.6, 0.14, SPAWN[2] + 2.6, 0x9a80ff);
    // Weltgrenze (unsichtbar)
    solid(S, -201, -10, -161, -199, 80, 261, { noRay: true });
    solid(S, 199, -10, -161, 201, 80, 261, { noRay: true });
    solid(S, -201, -10, -161, 201, 80, -159, { noRay: true });
    solid(S, -201, -10, 259, 201, 80, 261, { noRay: true });
  }

  function buildPit(mg, S) {
    // Grubenwände
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_BACK_Z - 4, PIT_MAX_X + 4, -2, PIT_BACK_Z, COL.Rock);
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_BACK_Z, PIT_MIN_X, -2, PIT_FRONT_Z, COL.Rock);
    part(mg, S, PIT_MAX_X, PIT_BOTTOM, PIT_BACK_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z, COL.Rock);
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM - 4, PIT_BACK_Z - 4, PIT_MAX_X + 4, PIT_BOTTOM, PIT_FRONT_Z + 4, COL.DarkRock);
    // Vorderwand: in der Minenansicht ausgeblendet
    var fm = new Merger();
    fm.box(PIT_MIN_X - 4, PIT_BOTTOM, PIT_FRONT_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z + 4, COL.Rock);
    W.frontWall = fm.mesh(false);
    staticGroup.add(W.frontWall);
    solid(S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_FRONT_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z + 4, { mv: true });
    // Unsichtbare Absperrung um die Öffnung, vorne rechts Lücke für die Leiter
    solid(S, PIT_MIN_X - 1, 0, PIT_FRONT_Z, LADDER_X0, 40, PIT_FRONT_Z + 1, { noRay: true });
    solid(S, PIT_MIN_X - 1, 0, PIT_BACK_Z - 1, PIT_MAX_X + 1, 40, PIT_BACK_Z, { noRay: true });
    solid(S, PIT_MIN_X - 1, 0, PIT_BACK_Z, PIT_MIN_X, 40, PIT_FRONT_Z, { noRay: true });
    solid(S, PIT_MAX_X, 0, PIT_BACK_Z, PIT_MAX_X + 1, 40, PIT_FRONT_Z + 1, { noRay: true });
    // Aufzugsschacht abtrennen (dort käme man nicht mehr heraus)
    solid(S, LEVEL_MIN_X - 0.4, PIT_BOTTOM, PIT_BACK_Z, LEVEL_MIN_X, 0, PIT_FRONT_Z, { noRay: true });
    // Sichtbares Geländer
    var rail = COL.DarkWood;
    var x;
    for (x = PIT_MIN_X; x <= LADDER_X0 - 1; x += 5) mg.box(x - 0.25, 0, PIT_FRONT_Z + 0.1, x + 0.25, 3.4, PIT_FRONT_Z + 0.6, rail);
    mg.box(PIT_MIN_X, 3.0, PIT_FRONT_Z + 0.1, LADDER_X0, 3.5, PIT_FRONT_Z + 0.6, COL.Wood);
    for (x = PIT_MIN_X; x <= PIT_MAX_X; x += 6) mg.box(x - 0.25, 0, PIT_BACK_Z - 0.6, x + 0.25, 3.4, PIT_BACK_Z - 0.1, rail);
    mg.box(PIT_MIN_X, 3.0, PIT_BACK_Z - 0.6, PIT_MAX_X, 3.5, PIT_BACK_Z - 0.1, COL.Wood);
    var z;
    for (z = PIT_BACK_Z; z <= PIT_FRONT_Z; z += 6.5) {
      mg.box(PIT_MIN_X - 0.6, 0, z - 0.25, PIT_MIN_X - 0.1, 3.4, z + 0.25, rail);
      mg.box(PIT_MAX_X + 0.1, 0, z - 0.25, PIT_MAX_X + 0.6, 3.4, z + 0.25, rail);
    }
    mg.box(PIT_MIN_X - 0.6, 3.0, PIT_BACK_Z, PIT_MIN_X - 0.1, 3.5, PIT_FRONT_Z, COL.Wood);
    mg.box(PIT_MAX_X + 0.1, 3.0, PIT_BACK_Z, PIT_MAX_X + 0.6, 3.5, PIT_FRONT_Z, COL.Wood);

    // Leiter (Gold) + Stege zu jeder Ebene
    var top = 2;
    var bottom = top - (LH * MAXL + 4);
    mg.box(LADDER_X0, bottom, PIT_FRONT_Z - 1.6, LADDER_X0 + 0.5, top, PIT_FRONT_Z - 1.0, COL.Gold);
    mg.box(LADDER_X1 - 0.5, bottom, PIT_FRONT_Z - 1.6, LADDER_X1, top, PIT_FRONT_Z - 1.0, COL.Gold);
    var rungs = new THREE.InstancedMesh(unitBox, lambert(0xe8b030), Math.floor((top - bottom) / 2));
    var m4 = new THREE.Matrix4();
    for (var n = 0; n < rungs.count; n++) {
      m4.compose(new THREE.Vector3((LADDER_X0 + LADDER_X1) / 2, top - 1 - n * 2, PIT_FRONT_Z - 1.3), new THREE.Quaternion(), new THREE.Vector3(LADDER_X1 - LADDER_X0 - 1, 0.3, 0.3));
      rungs.setMatrixAt(n, m4);
    }
    rungs.instanceMatrix.needsUpdate = true;
    staticGroup.add(rungs);
    for (var slot = 1; slot <= MAXL; slot++) {
      var y = -LH * slot;
      part(mg, S, LADDER_X0, y - 1, PIT_BACK_Z + 12, LADDER_X1, y, -17.2, COL.DarkWood);
      // Geländer am Steg (Seite zur Grube)
      mg.box(LADDER_X0 - 0.4, y, PIT_BACK_Z + 12, LADDER_X0, y + 3, -17.2, COL.Wood);
      solid(S, LADDER_X0 - 0.4, y, PIT_BACK_Z + 12, LADDER_X0, y + 3, -17.2);
    }
    var sign = signPlane("⬇️ LEITER ⬇️", 6, 2, "#ffc440", "#28180a");
    sign.position.set((LADDER_X0 + LADDER_X1) / 2, 6, PIT_FRONT_Z + 1.5);
    staticGroup.add(sign);
    mg.box((LADDER_X0 + LADDER_X1) / 2 - 0.25, 0, PIT_FRONT_Z + 1.2, (LADDER_X0 + LADDER_X1) / 2 + 0.25, 5, PIT_FRONT_Z + 1.4, COL.DarkWood);
  }

  function buildElevatorStatic(mg) {
    var height = ELEV_TOP - PIT_BOTTOM;
    [
      [-3, -3],
      [3, -3],
      [-3, 3],
      [3, 3],
    ].forEach(function (o) {
      mg.add(ELEV_X + o[0], PIT_BOTTOM + height / 2, ELEV_Z + o[1], 0.7, height, 0.7, COL.DarkMetal);
    });
    mg.add(ELEV_X, ELEV_TOP, ELEV_Z, 7.4, 1, 7.4, COL.DarkMetal);
    var wheel = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.8, 20), lambert(COL.Gold));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(ELEV_X, ELEV_TOP + 2.8, ELEV_Z);
    staticGroup.add(wheel);
    W.wheel = wheel;
    // Plattform zum Depot
    mg.box(ELEV_X - 3, -0.6, ELEV_Z + 3.2, ELEV_X + 3, 0, ELEV_Z + 6, COL.DarkMetal);
    // Kabine
    cabin = new THREE.Group();
    var cm = new Merger();
    cm.add(0, 0.2, 0, 5, 0.4, 5, COL.DarkMetal);
    cm.add(0, 5.8, 0, 5, 0.4, 5, COL.Gold);
    [
      [-2.3, -2.3],
      [2.3, -2.3],
      [-2.3, 2.3],
      [2.3, 2.3],
    ].forEach(function (o) {
      cm.add(o[0], 3, o[1], 0.4, 5.6, 0.4, COL.Gold);
    });
    cm.add(0, 1.4, -2.3, 5, 2, 0.3, COL.Metal);
    cabin.add(cm.mesh(false));
    cabinLoad = boxMesh(4, 1.4, 4, COL.DarkRock);
    cabinLoad.position.y = 1.1;
    cabin.add(cabinLoad);
    cabin.position.set(ELEV_X, 0, ELEV_Z);
    dynGroup.add(cabin);
    rope = boxMesh(0.25, 1, 0.25, 0x1e1e1e);
    dynGroup.add(rope);
    // Depot (Aufzugslager)
    crateParts(mg, DEPOT[0], 0, DEPOT[2], 6, 4, 6);
    solid(solidsStatic, DEPOT[0] - 3, 0, DEPOT[2] - 3, DEPOT[0] + 3, 4, DEPOT[2] + 3);
    depotFill = boxMesh(5.2, 1, 5.2, COL.DarkRock);
    depotFill.visible = false;
    dynGroup.add(depotFill);
    // Klickfläche
    target(targetsStatic, ELEV_X - 3.5, PIT_BOTTOM, ELEV_Z - 3.5, ELEV_X + 3.5, ELEV_TOP + 4, ELEV_Z + 3.5, "work", "Elevator");
    target(targetsStatic, DEPOT[0] - 3, 0, DEPOT[2] - 3, DEPOT[0] + 3, 4, DEPOT[2] + 3, "work", "Elevator");
  }

  function crateParts(mg, cx, y, cz, sx, sy, sz) {
    var t = 0.4;
    mg.add(cx, y + t / 2, cz, sx, t, sz, COL.Wood);
    mg.add(cx, y + sy / 2, cz + sz / 2 - t / 2, sx, sy, t, COL.Wood);
    mg.add(cx, y + sy / 2, cz - sz / 2 + t / 2, sx, sy, t, COL.Wood);
    mg.add(cx + sx / 2 - t / 2, y + sy / 2, cz, t, sy, sz, COL.Wood);
    mg.add(cx - sx / 2 + t / 2, y + sy / 2, cz, t, sy, sz, COL.Wood);
  }
  function setFill(mesh, baseY, maxH, ratio, cx, cz) {
    ratio = clamp(ratio, 0, 1);
    if (ratio <= 0) {
      if (mesh.visible) mesh.visible = false;
      return;
    }
    var h = Math.max(0.05, maxH * ratio);
    mesh.visible = true;
    mesh.scale.y = h;
    mesh.position.set(cx, baseY + h / 2, cz);
  }

  function buildWarehouse(mg, S) {
    var cx = WH[0];
    var cz = WH[2];
    var w = 20;
    var d = 18;
    var h = 12;
    part(mg, S, cx - w / 2, 0, cz - d / 2, cx + w / 2, h, cz - d / 2 + 1, COL.Wall);
    part(mg, S, cx - w / 2, 0, cz + d / 2 - 1, cx + w / 2, h, cz + d / 2, COL.Wall);
    part(mg, S, cx - w / 2, 0, cz - d / 2, cx - w / 2 + 1, h, cz + d / 2, COL.Wall);
    part(mg, S, cx + w / 2 - 1, 0, cz - d / 2, cx + w / 2, h, cz - 3, COL.Wall);
    part(mg, S, cx + w / 2 - 1, 0, cz + 3, cx + w / 2, h, cz + d / 2, COL.Wall);
    part(mg, S, cx + w / 2 - 1, 7, cz - 3, cx + w / 2, h, cz + 3, COL.Wall);
    mg.box(cx - w / 2 + 1, 0, cz - d / 2 + 1, cx + w / 2 - 1, 0.1, cz + d / 2 - 1, 0x9a8a72);
    // Dach
    [-1, 1].forEach(function (side) {
      mg.add(cx, h + 2.4, cz + (side * d) / 4, w + 2, 1, d / 2 + 2.5, COL.Roof, side * 0.42, 0, 0);
    });
    mg.add(cx, h + 0.6, cz, w, 1.2, d, COL.Wall);
    // Münzen
    for (var n = 1; n <= 6; n++) {
      mg.add(cx - 6 + n * 0.9, 0.9 + (n % 2) * 0.4, cz - 5, 1.6, 1.6, 0.4, COL.Gold);
    }
    // Theke
    part(mg, S, cx - 4, 0, cz + 2, cx + 4, 3, cz + 4, COL.DarkWood);
    var lamp = boxMesh(1, 1, 1, COL.Lamp, true);
    lamp.position.set(cx, h - 1.5, cz);
    staticGroup.add(lamp);
    var sign = signPlane("💰 HÄNDLER", 10, 3, "#604028", "#ffc440");
    sign.position.set(cx, h - 2, cz + d / 2 + 0.06);
    staticGroup.add(sign);
    // Schienen Depot -> Tor
    [-1, 1].forEach(function (dz) {
      mg.box(-33, 0, DEPOT[2] + dz - 0.15, DEPOT[0] - 4, 0.2, DEPOT[2] + dz + 0.15, COL.DarkMetal);
    });
    for (var x = -33; x <= DEPOT[0] - 4; x += 1.5) mg.box(x - 0.3, 0, DEPOT[2] - 1.4, x + 0.3, 0.12, DEPOT[2] + 1.4, COL.DarkWood);
    // Lore
    cart = new THREE.Group();
    var cm = new Merger();
    cm.add(0, 1.4, 0, 3.2, 1.6, 2.4, COL.Metal);
    [
      [-1, 1.2],
      [1, 1.2],
      [-1, -1.2],
      [1, -1.2],
    ].forEach(function (o) {
      cm.add(o[0], 0.45, o[1], 0.9, 0.9, 0.3, COL.DarkMetal);
    });
    cart.add(cm.mesh(false));
    cartLoad = boxMesh(2.8, 0.8, 2, COL.Gold);
    cartLoad.position.y = 2.3;
    cart.add(cartLoad);
    cart.position.set(DEPOT[0] - 4, 0, DEPOT[2]);
    dynGroup.add(cart);
    target(targetsStatic, cx - w / 2 - 1, 0, cz - d / 2 - 1, cx + w / 2 + 1, h + 5, cz + d / 2 + 1, "work", "Warehouse");
  }

  function buildConveyor(mg, S) {
    var x0 = -CONV_LEN / 2;
    var x1 = CONV_LEN / 2;
    part(mg, S, x0, 0, CONV_Z - 4.5, x1, 0.3, CONV_Z + 4.5, 0xc81432);
    var neon = new Merger();
    [-1, 1].forEach(function (side) {
      neon.box(x0, 0, CONV_Z + side * 4.9 - 0.4, x1, 0.4, CONV_Z + side * 4.9 + 0.4, 0xffc828);
    });
    // Streifen auf dem Teppich
    for (var x = x0 + 3; x < x1; x += 6) mg.box(x - 0.2, 0.3, CONV_Z - 4.3, x + 0.2, 0.32, CONV_Z + 4.3, 0xa80f28);
    staticGroup.add(neon.mesh(true));
    [x0 + 4, x1 - 4].forEach(function (x) {
      part(mg, S, x - 0.5, 0, CONV_Z + 6.5, x + 0.5, 10, CONV_Z + 7.5, 0x3c2878);
      var L = addLabel("wl-sign", "👔 MANAGER-LAUFBAND – hier Manager kaufen!", x, 12.5, CONV_Z + 7, 140);
      L.el.style.color = "rgb(255,220,60)";
    });
  }

  var STALLS = [
    { pos: SHOP_STALL, a: 0x1e82ff, b: 0xf5f8ff, sign: "SHOP", keeper: "🛒 Händler Hans", prompt: "Shop öffnen", panel: "shop", eggs: false, overalls: 0x1e82ff },
    { pos: EGG_STALL, a: 0xff46aa, b: 0xffe23c, sign: "EIER", keeper: "🥚 Eier-Emma", prompt: "Eier & Pets", panel: "pets", eggs: true, overalls: 0xdc3c96 },
  ];
  function buildStall(mg, S, st) {
    var ox = st.pos[0];
    var oz = st.pos[2];
    // Stand zeigt nach -Z (zur Mine)
    [-7.5, 7.5].forEach(function (x) {
      part(mg, S, ox + x - 0.5, 0, oz - 4.1, ox + x + 0.5, 9.4, oz - 3.1, COL.DarkWood);
      part(mg, S, ox + x - 0.5, 0, oz + 3.1, ox + x + 0.5, 11.4, oz + 4.1, COL.DarkWood);
    });
    part(mg, S, ox - 7.5, 0, oz - 3.95, ox + 7.5, 3.4, oz - 3.25, COL.Wood);
    mg.box(ox - 8.1, 3.4, oz - 4.4, ox + 8.1, 3.8, oz - 2.8, 0x9a9aa4);
    // Rückwand
    part(mg, S, ox - 7.5, 0, oz + 3.4, ox + 7.5, 10.5, oz + 3.9, COL.Wood);
    // gestreiftes Dach
    for (var k = 0; k < 8; k++) {
      var x = ox - 7 + k * 2;
      mg.add(x, 10.55, oz, 2, 0.4, 8.6, k % 2 === 0 ? st.a : st.b, -0.27, 0, 0);
    }
    // Ware
    var r = rng(st.eggs ? 77 : 55);
    for (var n = 0; n < 6; n++) {
      var gx = ox - 6 + n * 2.4;
      if (st.eggs) {
        var egg = new THREE.Mesh(eggGeo(), lambert([0xfff4e0, 0xffd23c, 0x7ad7ff, 0xc77dff, 0xff7ab8, 0x8dffa0][n]));
        egg.position.set(gx, 4.6, oz - 3.6);
        egg.scale.set(0.8, 1.05, 0.8);
        staticGroup.add(egg);
      } else {
        mg.add(gx, 4.4, oz - 3.6, 1.3, 1.2, 1.3, [0x30a0ff, 0xff4d6d, 0x50e070, 0xffc828, 0xc070ff, 0xff8a30][n], 0, r(0, 1), 0);
      }
    }
    // Schild
    part(mg, S, ox - 12, 0, oz - 4.1, ox - 11, 4.5, oz - 3.1, COL.DarkWood);
    var sign = signPlane(st.sign, 6.5, 4.2, "#8c603a", "#ffffff");
    sign.position.set(ox - 11.5, 5.6, oz - 4.2);
    sign.rotation.y = Math.PI;
    staticGroup.add(sign);
    // Verkäufer
    var keeper = figure({ shirt: 0xffffff, pants: st.overalls, skin: COL.Skin, hat: "cap", hatColor: st.a });
    keeper.position.set(ox, 0, oz);
    keeper.rotation.y = Math.PI;
    dynGroup.add(keeper);
    st.keeperFig = keeper;
    addLabel("wl-sign wl-small", esc(st.keeper), ox, 13.5, oz, 110);
    target(targetsStatic, ox - 8.5, 0, oz - 4.5, ox + 8.5, 12, oz + 4.5, "panel", st.panel);
  }
  var eggGeoCache = null;
  function eggGeo() {
    if (!eggGeoCache) {
      eggGeoCache = new THREE.SphereGeometry(0.9, 14, 10);
      eggGeoCache.userData.shared = true;
    }
    return eggGeoCache;
  }

  function buildPlaza(mg, S) {
    var px = PLAZA[0];
    var pz = PLAZA[2];
    var basin = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.5, 3, 28), lambert(0xd8d0e8));
    basin.position.set(px, 1.5, pz);
    staticGroup.add(basin);
    solid(S, px - 10.5, 0, pz - 10.5, px + 10.5, 3, pz + 10.5);
    water = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 11.8, 0.4, 28), new THREE.MeshLambertMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.85 }));
    water.position.set(px, 3.05, pz);
    staticGroup.add(water);
    var pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 9, 12), lambert(0xe8e0f8));
    pillar.position.set(px, 7.5, pz);
    staticGroup.add(pillar);
    solid(S, px - 1.6, 0, pz - 1.6, px + 1.6, 12, pz + 1.6);
    var bowl = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 3, 1.4, 20), lambert(0xd8d0e8));
    bowl.position.set(px, 11.6, pz);
    staticGroup.add(bowl);
    gem = new THREE.Mesh(new THREE.OctahedronGeometry(2.8), basic(0xff5ad2));
    gem.position.set(px, 16, pz);
    staticGroup.add(gem);
    // großes Schild
    part(mg, S, px - 20, 0, 159.5, px - 18.5, 28, 161, COL.DarkWood);
    part(mg, S, px + 18.5, 0, 159.5, px + 20, 28, 161, COL.DarkWood);
    var sign = signPlane("⛏️ IDLE MINER", 42, 12, "#3c1e9c", "#ffc828");
    sign.position.set(px, 22, 159.4);
    sign.rotation.y = Math.PI;
    staticGroup.add(sign);
    var back = boxMesh(43, 12.6, 0.8, 0x2a1470);
    back.position.set(px, 22, 160.2);
    staticGroup.add(back);
    // Wimpelketten über dem Gehweg
    [62, 98].forEach(function (z) {
      [-150, -90, -30, 30, 90, 150].forEach(function (x) {
        part(mg, S, x - 0.4, 0, z - 0.4, x + 0.4, 17, z + 0.4, 0xffffff);
      });
      mg.box(-150, 15.8, z - 0.08, 150, 15.95, z + 0.08, 0x333333);
      var r = rng(z);
      var cols = [0xff3c5a, 0xffc828, 0x2ea0ff, 0x46e07a, 0xc35cff];
      for (var fx = -148; fx < 150; fx += 3) mg.add(fx, 14.7, z, 0.12, 2.2, 1.8, cols[Math.floor(r() * cols.length)], 0, Math.PI / 2, 0);
    });
  }

  function buildNature(mg, neon, S) {
    var r = rng(1337);
    var spots = [];
    function free(x, z, minD) {
      for (var i = 0; i < spots.length; i++) {
        var dx = spots[i][0] - x;
        var dz = spots[i][1] - z;
        if (dx * dx + dz * dz < minD * minD) return false;
      }
      return true;
    }
    function okMeadow(x, z) {
      if (Math.abs(x) < PLOT_HALF + 4 && z < 62) return false; // eigener Plot
      if (z > 56 && z < 104) return false; // Gehweg
      var near = function (p, d) {
        var dx = p[0] - x;
        var dz = p[2] - z;
        return dx * dx + dz * dz < d * d;
      };
      if (near(SHOP_STALL, 20) || near(EGG_STALL, 20) || near(PLAZA, 30)) return false;
      if (Math.abs(x) < 26 && z < 175) return false;
      if (Math.abs(x) < 25 && z > 150 && z < 170) return false;
      return true;
    }
    function tree(x, z) {
      var h = r(7, 12);
      part(mg, S, x - 0.9, 0, z - 0.9, x + 0.9, h, z + 0.9, 0x825032);
      var pink = r() < 0.15;
      for (var k = 0; k < 4; k++) {
        var s = r(4.5, 7);
        var col = pink ? 0xff78c8 : new THREE.Color().setHSL(r(0.24, 0.36), 0.7, r(0.33, 0.45)).getHex();
        mg.add(x + r(-2.5, 2.5), h + r(-0.5, 3), z + r(-2.5, 2.5), s, s, s, col, r(-0.3, 0.3), r(0, 1.5), r(-0.3, 0.3));
      }
    }
    function crystals(x, z) {
      var cols = [0xff5ad2, 0x5ae6ff, 0xb46bff, 0x7dff9b];
      var col = cols[Math.floor(r() * cols.length)];
      for (var k = 0; k < 4; k++) {
        var h = r(3, 7);
        neon.add(x + r(-2.5, 2.5), h / 2 - 0.5, z + r(-2.5, 2.5), 1.6, h, 1.6, col, r(-0.3, 0.3), r(0, 1), r(-0.3, 0.3));
      }
    }
    var tries = 0;
    var placed = 0;
    while (placed < 46 && tries < 600) {
      tries++;
      var x = r(-190, 190);
      var z = r(-150, 250);
      if (z < -70) continue; // Berge
      if (!okMeadow(x, z) || !free(x, z, 9)) continue;
      spots.push([x, z]);
      placed++;
      if (placed % 3 === 0) crystals(x, z);
      else tree(x, z);
    }
    for (var f = 0; f < 40; f++) {
      var fx = r(-190, 190);
      var fz = r(104, 250);
      if (!okMeadow(fx, fz)) continue;
      var fc = [0xff5a7a, 0xffe14a, 0xffffff, 0xb784ff][f % 4];
      mg.add(fx, 0.5, fz, 0.6, 1, 0.6, 0x3c8c32);
      mg.add(fx, 1.2, fz, 1.1, 0.5, 1.1, fc);
    }
    // Kristalle hinter der Mine
    for (var n = 0; n < 6; n++) crystals(PIT_MIN_X - 30 + n * 16 + r(-4, 4), -72);
    // Berge
    for (var m = 0; m < 12; m++) {
      var mx = -200 + m * 36 + r(-8, 8);
      var s = r(34, 56);
      var h = r(14, 34);
      var mz = -128 - r(0, 22);
      var col = new THREE.Color().setHSL(r(0.7, 0.78), 0.18, r(0.42, 0.52)).getHex();
      mg.add(mx, h / 2 - 4, mz, s, h, s, col, 0, r(-0.4, 0.4), 0);
      mg.add(mx, h - 4 + 2, mz, s * 0.55, 6, s * 0.55, 0xf4f0ff, 0, r(-0.4, 0.4), 0);
      solid(S, mx - s / 2, -4, mz - s / 2, mx + s / 2, h - 4, mz + s / 2);
    }
  }

  function buildStatic() {
    staticGroup = new THREE.Group();
    scene.add(staticGroup);
    var mg = new Merger();
    var neon = new Merger();
    var S = solidsStatic;
    buildGround(mg, S);
    buildPit(mg, S);
    buildElevatorStatic(mg);
    buildWarehouse(mg, S);
    buildConveyor(mg, S);
    STALLS.forEach(function (st) {
      buildStall(mg, S, st);
    });
    buildPlaza(mg, S);
    buildNature(mg, neon, S);
    var a = mg.mesh(false);
    if (a) staticGroup.add(a);
    var b = neon.mesh(true);
    if (b) staticGroup.add(b);
    // Beschriftungen Aufzug / Depot / Händler
    stationLabels.Elevator = addLabel("wl-st", stationHtml("Elevator"), ELEV_X, ELEV_TOP - 1, ELEV_Z + 3.6, 170);
    stationLabels.Depot = addLabel("wl-sign wl-small", "📦 Aufzugslager", DEPOT[0], 7, DEPOT[2], 90);
    stationLabels.Warehouse = addLabel("wl-st", stationHtml("Warehouse"), WH[0], 17, WH[2] + 6, 170);
    stationLabels.Elevator.refs = stationRefs(stationLabels.Elevator.el);
    stationLabels.Warehouse.refs = stationRefs(stationLabels.Warehouse.el);
  }

  // ------------------------------------------------------------------
  // Ebenen (pro Abschnitt)
  // ------------------------------------------------------------------
  function stationHtml(key) {
    var h = U.h;
    var title = key === "Elevator" ? "🛗 Aufzug" : key === "Warehouse" ? "🏪 Händler" : "";
    return (
      '<div class="wl-hint" hidden></div>' +
      '<div class="wl-t">' + title + "</div>" +
      '<div class="wl-s"></div>' +
      '<div class="wl-b">' + h.btn("btn-small btn-gold", "⬆️ Lv <span class=\"wl-lv\"></span>", "upg", key) + '<span class="wl-badge"></span></div>'
    );
  }
  function stationRefs(el) {
    return {
      hint: el.querySelector(".wl-hint"),
      title: el.querySelector(".wl-t"),
      sub: el.querySelector(".wl-s"),
      lv: el.querySelector(".wl-lv"),
      badge: el.querySelector(".wl-badge"),
    };
  }

  function clearLevels() {
    if (levelGroup) {
      scene.remove(levelGroup);
      disposeTree(levelGroup);
    }
    levelGroup = new THREE.Group();
    scene.add(levelGroup);
    solidsLevel = [];
    targetsLevel = [];
    Object.keys(levelRefs).forEach(function (k) {
      removeLabel(levelRefs[k].label);
    });
    levelRefs = {};
    miners = [];
    removeLabel(unlockLabel);
    unlockLabel = null;
  }

  function buildLevels() {
    clearLevels();
    var d = G.data;
    var sec = U.currentSection();
    var first = (sec - 1) * MAXL + 1;
    var count = d.Shafts.length;
    var total = C.ShaftCount;
    var mg = new Merger();
    var neon = new Merger();
    var S = solidsLevel;
    levelInfo = { sec: sec, first: first, last: 0, lastSlot: 0, lockedSlot: 0, lockedIndex: 0 };
    for (var slot = 1; slot <= MAXL; slot++) {
      var i = first + slot - 1;
      var y = -LH * slot;
      if (i <= count) {
        buildLevel(mg, neon, S, i, slot, y);
        levelInfo.last = i;
        levelInfo.lastSlot = slot;
      } else if (i === count + 1 && i <= total) {
        buildLocked(mg, S, i, slot, y);
        levelInfo.lockedSlot = slot;
        levelInfo.lockedIndex = i;
      } else {
        part(mg, S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y + LH - 2, PIT_FRONT_Z, COL.DarkRock);
      }
    }
    var a = mg.mesh(false);
    if (a) levelGroup.add(a);
    var b = neon.mesh(true);
    if (b) levelGroup.add(b);
    // Nächste Ebene liegt im nächsten Abschnitt: Freischalten unten in der Grube
    if (!levelInfo.lockedSlot && count < total && sec === U.deepestSection()) {
      var nd = F.shaftDef(count + 1);
      unlockLabel = addLabel("wl-st wl-unlock", '<div class="wl-t">🔒 Ebene ' + (count + 1) + ": " + esc(nd.Name) + "</div>" + '<div class="wl-b"><button class="btn btn-small btn-green wl-ub" data-action="unlock"></button></div>', 18, PIT_BOTTOM + 9, PIT_FRONT_Z - 6, 80);
      unlockLabel.refs = { btn: unlockLabel.el.querySelector(".wl-ub") };
    }
    // Spieler steckt jetzt in Fels? -> zurück an die Oberfläche
    if (hitAny(player.p.x, player.p.y, player.p.z)) respawn(true);
  }

  function buildLevel(mg, neon, S, i, slot, y) {
    var def = F.shaftDef(i);
    var rock = parseColor(def.RockColor);
    var ore = parseColor(def.OreColor);
    part(mg, S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y, PIT_BACK_Z + 12, rock);
    part(mg, S, LEVEL_MIN_X, y, PIT_BACK_Z + 6, PIT_MAX_X, y + 0.2, PIT_BACK_Z + 12, COL.Wood);
    // Erzadern in der Rückwand
    var r = rng(i * 7919);
    var target2 = i >= 5 ? neon : mg;
    for (var k = 0; k < 9; k++) {
      var vx = r(6, PIT_MAX_X - 3);
      var vy = y + r(1.5, LH - 4);
      var s = r(1.4, 3);
      target2.add(vx, vy, PIT_BACK_Z + 0.4, s, s * r(0.6, 1.1), 1.6, ore, 0, 0, r(-0.6, 0.6));
    }
    // Stützbalken
    [LEVEL_MIN_X + 1, 18, PIT_MAX_X - 1].forEach(function (x) {
      part(mg, S, x - 0.5, y, PIT_BACK_Z + 10.5, x + 0.5, y + LH - 2, PIT_BACK_Z + 11.5, COL.DarkWood);
    });
    mg.box(LEVEL_MIN_X, y + LH - 3, PIT_BACK_Z + 10.5, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 11.5, COL.DarkWood);
    neon.add(18, y + LH - 4, PIT_BACK_Z + 10, 0.9, 1.2, 0.9, COL.Lamp);
    // Schachtlager (Kiste neben dem Aufzug)
    crateParts(mg, -1, y, PIT_BACK_Z + 6, 4, 3, 4);
    solid(S, -3, y, PIT_BACK_Z + 4, 1, y + 3, PIT_BACK_Z + 8);
    var fill = boxMesh(3.2, 1, 3.2, ore);
    fill.visible = false;
    levelGroup.add(fill);
    // Kumpel
    var miner = figure({ shirt: COL.Shirt, pants: COL.Pants, skin: COL.Skin, hat: "helmet", hatColor: COL.Helmet, pickaxe: true });
    miner.position.set(3, y + 0.2, PIT_BACK_Z + 3.4);
    levelGroup.add(miner);
    var key = F.shaftKey(i);
    miners.push({ fig: miner, key: key, y: y + 0.2, index: i });
    // Klickfläche
    target(targetsLevel, LEVEL_MIN_X, y, PIT_BACK_Z, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 12, "work", key);
    // Beschriftung
    var L = addLabel("wl-st", stationHtml(key), 24, y + LH - 5.5, PIT_BACK_Z + 12.5, 80);
    L.el.style.setProperty("--ac", def.OreColor);
    L.refs = stationRefs(L.el);
    L.refs.title.textContent = "Ebene " + i + " · " + def.Name;
    levelRefs[i] = { label: L, fill: fill, y: y, key: key };
  }

  function buildLocked(mg, S, i, slot, y) {
    var def = F.shaftDef(i);
    part(mg, S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y, PIT_BACK_Z + 12, parseColor(def.RockColor));
    for (var n = 0; n < 4; n++) {
      mg.add((LEVEL_MIN_X + PIT_MAX_X) / 2, y + 2 + n * 2.6, PIT_BACK_Z + 11, PIT_MAX_X - LEVEL_MIN_X, 1.2, 0.4, COL.DarkWood, 0, 0, n % 2 === 0 ? 0.035 : -0.035);
    }
    solid(S, LEVEL_MIN_X, y, PIT_BACK_Z + 10.6, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 11.4);
    var sign = signPlane("🔒 Ebene " + i + ": " + def.Name, 16, 6, "#8c603a", "#ffecc8");
    sign.position.set(18, y + 6, PIT_BACK_Z + 11.85);
    levelGroup.add(sign);
    target(targetsLevel, LEVEL_MIN_X, y, PIT_BACK_Z, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 12.2, "unlock", null);
    unlockLabel = addLabel("wl-st wl-unlock", '<div class="wl-b"><button class="btn btn-small btn-green wl-ub" data-action="unlock"></button></div>', 18, y + LH - 2.5, PIT_BACK_Z + 12.5, 80);
    unlockLabel.refs = { btn: unlockLabel.el.querySelector(".wl-ub") };
  }

  function levelSignature() {
    var d = G.data;
    return U.currentSection() + "|" + d.Shafts.length;
  }

  // ------------------------------------------------------------------
  // Manager an den Stationen
  // ------------------------------------------------------------------
  function managerSpot(key) {
    if (key === "Elevator") return { x: ELEV_X - 7, y: 0, z: ELEV_Z + 8, r: (-20 * Math.PI) / 180 };
    if (key === "Warehouse") return { x: -32, y: 0, z: -25, r: (20 * Math.PI) / 180 };
    var idx = parseInt(String(key).split(":")[1], 10);
    var ref = levelRefs[idx];
    if (!ref) return null;
    return { x: 3, y: ref.y + 0.2, z: PIT_BACK_Z + 9, r: (20 * Math.PI) / 180 };
  }
  function managerFigure(m) {
    var r = F.rarityDef(m.Rarity);
    var br = F.brainrotDef(m.Brainrot);
    var col = parseColor(r.Color);
    var g;
    if (br) {
      g = new THREE.Group();
      var sp = emojiSprite(br.Icon, 4.6);
      sp.position.y = 2.6;
      g.add(sp);
      g.userData.limbs = null;
    } else {
      g = figure({ shirt: col, pants: COL.Pants, skin: COL.Skin, hat: "cap", hatColor: col, arms: col });
    }
    var mut = F.mutationDef(m.Mutation);
    if (mut) {
      var disc = new THREE.Mesh(discGeo(), new THREE.MeshBasicMaterial({ color: parseColor(mut.Color), transparent: true, opacity: 0.55, depthWrite: false }));
      disc.userData.disposable = true;
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.06;
      g.add(disc);
    }
    var spark = emojiSprite("⚡", 1.6);
    spark.position.set(0, 7.2, 0);
    spark.visible = false;
    g.add(spark);
    g.userData.spark = spark;
    return g;
  }
  var discGeoCache = null;
  function discGeo() {
    if (!discGeoCache) {
      discGeoCache = new THREE.CircleGeometry(2.2, 24);
      discGeoCache.userData.shared = true;
    }
    return discGeoCache;
  }

  function syncManagers() {
    var d = G.data;
    var now = G.now();
    var keys = ["Elevator", "Warehouse"];
    for (var i = levelInfo.first; i <= levelInfo.last; i++) keys.push(F.shaftKey(i));
    var want = {};
    keys.forEach(function (key) {
      var m = F.managerFor(d, key);
      var spot = managerSpot(key);
      if (!m || !spot) return;
      want[key] = true;
      var sig = m.Id + "|" + m.Rarity + "|" + (m.Brainrot || "") + "|" + (m.Mutation || "") + "|" + spot.y;
      var cur = mgrFigs[key];
      if (!cur || cur.sig !== sig) {
        if (cur) {
          cur.g.parent.remove(cur.g);
          disposeTree(cur.g);
        }
        var g = managerFigure(m);
        g.position.set(spot.x, spot.y, spot.z);
        g.rotation.y = spot.r;
        dynGroup.add(g);
        cur = mgrFigs[key] = { g: g, sig: sig };
      }
      var active = m.ActiveUntil > now;
      if (cur.g.userData.spark.visible !== active) cur.g.userData.spark.visible = active;
    });
    Object.keys(mgrFigs).forEach(function (key) {
      if (!want[key]) {
        var cur = mgrFigs[key];
        cur.g.parent.remove(cur.g);
        disposeTree(cur.g);
        delete mgrFigs[key];
      }
    });
  }

  // ------------------------------------------------------------------
  // Laufband (Manager laufen von links nach rechts)
  // ------------------------------------------------------------------
  function marketTagHtml(e) {
    var r = F.rarityDef(e.Rarity);
    var br = F.brainrotDef(e.Brainrot);
    var mut = F.mutationDef(e.Mutation);
    var html = "";
    if (mut) html += '<span class="mk-mut" style="--mc:' + mut.Color + '">' + mut.Icon + " " + esc(mut.Name.toUpperCase()) + " x" + mut.Mult + "</span>";
    html += '<div class="wl-t" style="color:' + r.Color + '">' + (br ? br.Icon + " " + esc(br.Name) : esc(r.Name)) + "</div>";
    html += '<div class="wl-s">' + (br ? esc(r.Name) + " · +" + Math.round(br.Income * F.mutationMult(e.Mutation) * 100) + "%" : U.h.areaName(e.Area)) + "</div>";
    html += '<div class="wl-price"></div>';
    return html;
  }
  function syncMarket(now) {
    var seen = {};
    for (var i = 0; i < G.market.length; i++) {
      var e = G.market[i];
      seen[e.Uid] = true;
      var mf = marketFigs[e.Uid];
      if (!mf) {
        var r = F.rarityDef(e.Rarity);
        var g = managerFigure({ Rarity: e.Rarity, Brainrot: e.Brainrot, Mutation: e.Mutation });
        g.rotation.y = Math.PI / 2;
        dynGroup.add(g);
        var L = addLabel("wl-tag", marketTagHtml(e), 0, 0, 0, 75);
        L.el.style.setProperty("--rc", r.Color);
        L.priceEl = L.el.querySelector(".wl-price");
        mf = marketFigs[e.Uid] = { g: g, label: L, entry: e, phase: Math.random() * 6, brainrot: !!F.brainrotDef(e.Brainrot) };
      }
      var p = clamp(G.marketProgress(e, now), 0, 1);
      var x = CONV_FROM + (CONV_TO - CONV_FROM) * p;
      mf.g.position.set(x, 0.3, CONV_Z);
      mf.label.pos.set(x, F.brainrotDef(e.Brainrot) ? 8.6 : 8.2, CONV_Z);
    }
    Object.keys(marketFigs).forEach(function (uid) {
      if (!seen[uid]) {
        var mf = marketFigs[uid];
        dynGroup.remove(mf.g);
        disposeTree(mf.g);
        removeLabel(mf.label);
        delete marketFigs[uid];
      }
    });
  }
  function marketTexts() {
    var d = G.data;
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      var price = G.marketPrice(mf.entry);
      var can = B.gte(d.Cash, price);
      setText(mf.priceEl || mf.label.priceEl, U.h.money(price));
      var el = mf.label.priceEl;
      if (el && el.classList.contains("poor") === can) el.classList.toggle("poor", !can);
    });
  }

  // ------------------------------------------------------------------
  // Pets folgen dem Spieler
  // ------------------------------------------------------------------
  function syncPets() {
    var eq = G.data.Pets.filter(function (p) {
      return p.Equipped;
    });
    var sig = eq
      .map(function (p) {
        return p.Id + ":" + p.Pet;
      })
      .join(",");
    if (sig === petSig) return;
    petSig = sig;
    petSprites.forEach(function (s) {
      dynGroup.remove(s);
    });
    petSprites = [];
    eq.forEach(function (p) {
      var def = F.petDef(p.Pet);
      if (!def) return;
      var s = emojiSprite(def.Icon, 2.4);
      s.position.copy(player.p);
      dynGroup.add(s);
      petSprites.push(s);
    });
  }
  function updatePets(dt) {
    var n = petSprites.length;
    for (var k = 0; k < n; k++) {
      var s = petSprites[k];
      var ang = player.face + Math.PI + (k - (n - 1) / 2) * 0.55;
      var rad = 4 + Math.floor(k / 5) * 2;
      var tx = player.p.x + Math.sin(ang) * rad;
      var tz = player.p.z + Math.cos(ang) * rad;
      var ty = player.p.y + 2.2 + Math.sin(clock * 3 + k) * 0.35;
      var a = Math.min(1, dt * 6);
      s.position.x += (tx - s.position.x) * a;
      s.position.y += (ty - s.position.y) * a;
      s.position.z += (tz - s.position.z) * a;
      if (s.position.distanceTo(player.p) > 60) s.position.set(tx, ty, tz);
    }
  }

  // ------------------------------------------------------------------
  // Animationen der Mine
  // ------------------------------------------------------------------
  function cycleProgress(key, now) {
    var c = G.cycles[key];
    if (!c || !c.Running) return -1;
    var len = c.End - c.Start;
    if (len <= 0) return 1;
    return clamp((now - c.Start) / len, 0, 1);
  }
  function animateMine(now, dt) {
    // Kumpel: zur Ader laufen, hacken, zurück zur Kiste
    for (var i = 0; i < miners.length; i++) {
      var m = miners[i];
      var p = cycleProgress(m.key, now);
      var x0 = 3;
      var x1 = 8 + ((m.index * 37) % 20);
      var x = x0;
      var dig = false;
      var walking = false;
      var dir = Math.PI; // zur Rückwand schauen
      if (p >= 0) {
        if (p < 0.35) {
          x = x0 + (x1 - x0) * (p / 0.35);
          walking = true;
          dir = Math.PI / 2;
        } else if (p < 0.65) {
          x = x1;
          dig = true;
        } else {
          x = x1 - (x1 - x0) * ((p - 0.65) / 0.35);
          walking = true;
          dir = -Math.PI / 2;
        }
      }
      m.fig.position.x = x;
      m.fig.rotation.y = dir;
      animFigure(m.fig, clock * (dig ? 9 : 10), walking || dig ? 1 : 0, dig);
    }
    // Aufzugskabine
    var ep = cycleProgress("Elevator", now);
    var deepest = Math.max(1, levelInfo.lastSlot);
    var depth = ep < 0 ? 0 : ep < 0.5 ? ep * 2 : (1 - ep) * 2;
    var cy = -LH * deepest * depth;
    cabin.position.y = cy + 0.2;
    cabinLoad.visible = ep >= 0.5;
    var ropeLen = ELEV_TOP - (cy + 6);
    rope.scale.y = Math.max(0.1, ropeLen);
    rope.position.set(ELEV_X, cy + 6 + ropeLen / 2, ELEV_Z);
    if (W.wheel) W.wheel.rotation.x = cy * 0.4;
    // Lore zum Händler
    var wp = cycleProgress("Warehouse", now);
    var t = wp < 0 ? 0 : wp < 0.5 ? wp * 2 : (1 - wp) * 2;
    cart.position.x = DEPOT[0] - 4 + (-33 + 1.6 - (DEPOT[0] - 4)) * t;
    cartLoad.visible = wp >= 0 && wp < 0.5;
    // Verkäufer winken, Brunnen
    if (gem) {
      gem.rotation.y += dt * 1.2;
      gem.position.y = 16 + Math.sin(clock * 1.5) * 0.6;
    }
    if (cloudGroup) cloudGroup.position.x = ((clock * 2) % 200) - 100;
    // Laufband-Figuren
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      mf.phase += dt * 7;
      animFigure(mf.g, mf.phase, 1, false);
      if (mf.brainrot) mf.g.children[0].position.y = 2.6 + Math.abs(Math.sin(mf.phase * 0.5)) * 0.6;
    });
    STALLS.forEach(function (st, k) {
      if (st.keeperFig) animFigure(st.keeperFig, clock * 2 + k, 0.15, false);
    });
  }

  function fillRatio(stock, cap) {
    if (B.isZero(stock)) return 0;
    if (!cap || B.isZero(cap)) return 1;
    var r = B.toNumber(B.div(stock, cap));
    return isFinite(r) ? r : 1;
  }

  // Texte (alle 200 ms)
  W.texts = function () {
    if (!W.ok) return;
    var d = G.data;
    var ctx = G.context();
    var h = U.h;
    for (var i = levelInfo.first; i <= levelInfo.last; i++) {
      var ref = levelRefs[i];
      var st = d.Shafts[i - 1];
      if (!ref || !st) continue;
      var cap = F.shaftCapacity(d, i);
      var refs = ref.label.refs;
      setText(refs.sub, "📦 " + h.fmt(st.Stock) + " / " + h.fmt(cap) + " · ⏱ " + F.shaftDuration(d, i, ctx).toFixed(1) + "s · " + h.money(F.shaftYield(d, i, ctx)));
      setText(refs.lv, String(F.level(st, "Value")));
      setHtml(refs.badge, h.badgeHtml(ref.key));
      var running = G.cycles[ref.key] && G.cycles[ref.key].Running;
      var full = B.gte(st.Stock, cap);
      var hasMgr = !!F.managerFor(d, ref.key);
      setHidden(refs.hint, !(!running && (full || !hasMgr)));
      setText(refs.hint, full ? "📦 Voll!" : U.touch ? "👆 Tippen!" : "👆 Klicken!");
      if (refs.hint.classList.contains("full") !== full) refs.hint.classList.toggle("full", full);
      setFill(ref.fill, ref.y + 0.4, 2.4, fillRatio(st.Stock, cap), -1, PIT_BACK_Z + 6);
    }
    // Aufzug
    var E = stationLabels.Elevator.refs;
    setText(E.sub, "Ladung " + h.fmt(F.elevatorLoad(d, ctx)) + " · 📦 Lager " + h.fmt(d.Elevator.Stock));
    setText(E.lv, String(F.level(d.Elevator, "Capacity")));
    setHtml(E.badge, h.badgeHtml("Elevator"));
    var eRun = G.cycles.Elevator && G.cycles.Elevator.Running;
    setHidden(E.hint, !(!eRun && !F.managerFor(d, "Elevator") && !B.isZero(G.totalShaftStock())));
    setText(E.hint, U.touch ? "👆 Aufzug antippen!" : "👆 Aufzug anklicken!");
    setText(stationLabels.Depot.el, "📦 Aufzugslager: " + h.fmt(d.Elevator.Stock));
    var load = F.elevatorLoad(d, ctx);
    setFill(depotFill, 0.4, 3.4, B.isZero(d.Elevator.Stock) ? 0 : 0.25 + 0.75 * clamp(fillRatio(d.Elevator.Stock, B.mulNum(load, 4)), 0, 1), DEPOT[0], DEPOT[2]);
    // Händler
    var Wr = stationLabels.Warehouse.refs;
    setText(Wr.sub, "x" + F.sellPriceMultiplier(d).toFixed(2) + " Preis · Ladung " + h.fmt(F.warehouseLoad(d, ctx)));
    setText(Wr.lv, String(F.level(d.Warehouse, "Capacity")));
    setHtml(Wr.badge, h.badgeHtml("Warehouse"));
    var wRun = G.cycles.Warehouse && G.cycles.Warehouse.Running;
    setHidden(Wr.hint, !(!wRun && !F.managerFor(d, "Warehouse") && !B.isZero(d.Elevator.Stock)));
    setText(Wr.hint, U.touch ? "👆 Händler antippen!" : "👆 Händler anklicken!");
    // Freischalten
    if (unlockLabel && unlockLabel.refs) {
      var cost = F.nextShaftCost(d);
      if (cost) {
        setText(unlockLabel.refs.btn, "⛏️ Freischalten " + h.money(cost));
        unlockLabel.refs.btn.disabled = B.lt(d.Cash, cost);
      }
    }
    marketTexts();
    syncManagers();
    syncPets();
    if (W.mineView) {
      var mvl = $("mvLabel");
      var deep = U.deepestSection();
      var sec = levelInfo.sec;
      setText(mvl, "Ebenen " + levelInfo.first + "-" + Math.max(levelInfo.first, levelInfo.last || levelInfo.first) + " · " + sec + "/" + deep);
      var prev = $("mvPrev");
      var next = $("mvNext");
      if (prev) prev.disabled = sec <= 1;
      if (next) next.disabled = sec >= deep;
    }
  };

  // ------------------------------------------------------------------
  // Spieler
  // ------------------------------------------------------------------
  function respawn(quiet) {
    player.p.set(SPAWN[0], 0.1, SPAWN[2]);
    player.v.set(0, 0, 0);
    player.climbing = false;
    player.face = Math.PI;
    cam.yaw = 0;
    if (!quiet && U) U.toast("🏠 Zurück an deiner Mine", "info");
  }
  W.respawn = function () {
    if (W.ok) respawn(false);
  };

  function ladderZone(P) {
    return P.x > LADDER_X0 + 0.6 && P.x < LADDER_X1 - 0.6 && P.z > -16.6 && P.z < -13.55 && P.y > PIT_BOTTOM - 1 && P.y < 0.7;
  }

  function moveAxis(axis, d) {
    if (d === 0) return;
    var P = player.p;
    if (axis === 0) P.x += d;
    else if (axis === 1) P.y += d;
    else P.z += d;
    var lists = [solidsStatic, solidsLevel];
    for (var li = 0; li < 2; li++) {
      var L = lists[li];
      for (var i = 0; i < L.length; i++) {
        var s = L[i];
        if (!overlaps(s, P.x, P.y, P.z)) continue;
        if (axis === 1) {
          if (d < 0) {
            P.y = s.y1;
            if (player.v.y < 0) player.v.y = 0;
            player.onGround = true;
          } else {
            P.y = s.y0 - H;
            if (player.v.y > 0) player.v.y = 0;
          }
        } else {
          var up = s.y1 - P.y;
          if (up > 0 && up <= STEP && player.onGround && !player.climbing && !hitAny(P.x, s.y1 + 0.001, P.z)) {
            P.y = s.y1 + 0.001;
            continue;
          }
          if (axis === 0) P.x = d > 0 ? s.x0 - R : s.x1 + R;
          else P.z = d > 0 ? s.z0 - R : s.z1 + R;
        }
      }
    }
  }

  function readMove() {
    var k = input.keys;
    var f = 0;
    var s = 0;
    if (k.KeyW || k.ArrowUp) f += 1;
    if (k.KeyS || k.ArrowDown) f -= 1;
    if (k.KeyD || k.ArrowRight) s += 1;
    if (k.KeyA || k.ArrowLeft) s -= 1;
    f += input.jy;
    s += input.jx;
    var len = Math.sqrt(f * f + s * s);
    // nach dem Aussteigen erst loslassen, sonst läuft man sofort zurück
    if (player.moveLock) {
      if (len < 0.05) player.moveLock = false;
      return { f: 0, s: 0 };
    }
    if (len > 1) {
      f /= len;
      s /= len;
    }
    return { f: f, s: s };
  }
  function sprinting() {
    return !!(input.keys.ShiftLeft || input.keys.ShiftRight || input.sprintToggle);
  }
  function wantsJump() {
    return !!(input.keys.Space || input.jumpHeld);
  }

  function stepPlayer(dt) {
    var P = player.p;
    var V = player.v;
    var mvIn = W.mineView ? { f: 0, s: 0 } : readMove();
    var speed = WALK * (sprinting() ? SPRINT_MULT : 1);
    if (player.ladderCooldown > 0) player.ladderCooldown -= dt;
    if (!player.climbing && player.ladderCooldown <= 0 && ladderZone(P)) {
      player.climbing = true;
      player.climbedUp = P.y < -2;
      P.x = clamp(P.x, LADDER_X0 + 1, LADDER_X1 - 1);
      V.set(0, 0, 0);
      if (!player.climbHintShown) {
        player.climbHintShown = true;
        U.toast(U.touch ? "🪜 Leiter: Joystick hoch/runter · unten „Absteigen“ antippen" : "🪜 Leiter: W/↑ hoch · S/↓ runter · E absteigen · Leertaste abspringen", "info");
      }
    }
    if (player.climbing) {
      var vy = mvIn.f * CLIMB * (sprinting() ? 1.5 : 1);
      var vx = mvIn.s * 6;
      // seitlich: Kamera-Rechts auf x projizieren
      var rx = Math.cos(cam.yaw);
      P.x = clamp(P.x + vx * rx * dt, LADDER_X0 + 1, LADDER_X1 - 1);
      P.z += (LADDER_Z - P.z) * Math.min(1, dt * 10);
      if (P.y < -2) player.climbedUp = true;
      player.onGround = false;
      moveAxis(1, vy * dt);
      if (P.y > 0) {
        if (player.climbedUp && vy > 0) {
          exitTop();
        } else {
          P.y = 0;
        }
      }
      if (wantsJump() && !input.jumpLatch) {
        input.jumpLatch = true;
        player.climbing = false;
        player.ladderCooldown = 0.5;
        if (P.y > -1.5) {
          V.set(0, 20, 12);
        } else {
          V.set(0, 22, -12);
        }
      }
      if (!wantsJump()) input.jumpLatch = false;
      player.speed = Math.abs(vy) > 0.1 ? 1 : 0;
      player.face = 0;
      if (P.y < PIT_BOTTOM - 20) respawn(true);
      return;
    }
    // Laufen relativ zur Kamera
    var fx = -Math.sin(cam.yaw);
    var fz = -Math.cos(cam.yaw);
    var rxx = Math.cos(cam.yaw);
    var rz = -Math.sin(cam.yaw);
    var wx = (fx * mvIn.f + rxx * mvIn.s) * speed;
    var wz = (fz * mvIn.f + rz * mvIn.s) * speed;
    var accel = player.onGround ? 14 : 5;
    var a = Math.min(1, dt * accel);
    V.x += (wx - V.x) * a;
    V.z += (wz - V.z) * a;
    if (wantsJump() && player.onGround && !W.mineView) {
      V.y = JUMP;
      player.onGround = false;
      input.jumpLatch = true;
    }
    if (!wantsJump()) input.jumpLatch = false;
    V.y -= GRAV * dt;
    if (V.y < -120) V.y = -120;
    var dist = Math.sqrt(V.x * V.x + V.y * V.y + V.z * V.z) * dt;
    var n = clamp(Math.ceil(dist / 0.45), 1, 24);
    var h = dt / n;
    for (var k = 0; k < n; k++) {
      moveAxis(0, V.x * h);
      moveAxis(2, V.z * h);
      player.onGround = false;
      moveAxis(1, V.y * h);
    }
    var hs = Math.sqrt(wx * wx + wz * wz);
    if (hs > 0.5) {
      var want = Math.atan2(wx, wz);
      var diff = want - player.face;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.face += diff * Math.min(1, dt * 12);
    }
    player.speed = Math.sqrt(V.x * V.x + V.z * V.z) / WALK;
    if (P.y < PIT_BOTTOM - 30) respawn(true);
  }
  function exitTop() {
    player.climbing = false;
    player.moveLock = true;
    player.ladderCooldown = 0;
    player.p.set(clamp(player.p.x, LADDER_X0 + 1.2, LADDER_X1 - 1.2), 0.05, PIT_FRONT_Z + 1.7);
    player.v.set(0, 0, 0);
  }
  function exitToCatwalk(slot) {
    player.climbing = false;
    player.moveLock = true;
    player.ladderCooldown = 0;
    player.p.set(clamp(player.p.x, LADDER_X0 + 1.2, LADDER_X1 - 1.2), -LH * slot + 0.05, -18.6);
    player.v.set(0, 0, 0);
    player.face = Math.PI;
  }

  // ------------------------------------------------------------------
  // Prompts (wie ProximityPrompt, Taste E / antippen)
  // ------------------------------------------------------------------
  var prompt = { cur: null, holding: false, held: 0, shownKey: "", auto: false };

  function catwalkSlotNear() {
    var P = player.p;
    var maxSlot = levelInfo.lockedSlot || levelInfo.lastSlot || 0;
    if (!levelInfo.lockedSlot && levelInfo.lastSlot === MAXL) maxSlot = MAXL;
    for (var s = 1; s <= maxSlot; s++) {
      if (Math.abs(P.y - -LH * s) < 2.6) return s;
    }
    return 0;
  }

  function findPrompt() {
    if (W.mineView) return null;
    var P = player.p;
    if (player.climbing) {
      var slot = catwalkSlotNear();
      if (slot) {
        var idx = levelInfo.first + slot - 1;
        return { id: "cw" + slot, action: "Absteigen", object: "Ebene " + idx, hold: 0, x: P.x, y: P.y + 3, z: P.z - 2.5, run: function () { exitToCatwalk(slot); } };
      }
      if (P.y > -4) return { id: "top", action: "Aussteigen", object: "Oberfläche", hold: 0, x: P.x, y: P.y + 3, z: P.z + 2, run: exitTop };
      return null;
    }
    var best = null;
    var bestD = PROMPT_DIST;
    var d = G.data;
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      var gp = mf.g.position;
      var dx = gp.x - P.x;
      var dz = gp.z - P.z;
      var dd = Math.sqrt(dx * dx + dz * dz);
      if (dd < bestD && Math.abs(gp.y - P.y) < 6) {
        bestD = dd;
        var e = mf.entry;
        var r = F.rarityDef(e.Rarity);
        var br = F.brainrotDef(e.Brainrot);
        var price = G.marketPrice(e);
        best = {
          id: "mk" + uid,
          action: "Kaufen " + U.h.money(price),
          object: br ? br.Icon + " " + br.Name : r.Name + " · " + U.h.areaName(e.Area),
          hold: br ? 0.6 : 0.25,
          poor: B.lt(d.Cash, price),
          x: gp.x,
          y: 6,
          z: gp.z,
          run: function () {
            U.ACTIONS.buyMarket(String(uid));
          },
        };
      }
    });
    STALLS.forEach(function (st) {
      var dx = st.pos[0] - P.x;
      var dz = st.pos[2] - 4.2 - P.z;
      var dd = Math.sqrt(dx * dx + dz * dz);
      if (dd < bestD + 1.5 && P.y < 4) {
        bestD = dd - 1.5;
        best = { id: "st" + st.panel, action: st.prompt, object: st.keeper, hold: 0, x: st.pos[0], y: 6.5, z: st.pos[2] - 4.4, run: function () { U.openPanel(st.panel); } };
      }
    });
    // Leiter von oben
    if (P.y > -1 && P.y < 3 && P.x > LADDER_X0 && P.x < LADDER_X1 && P.z > PIT_FRONT_Z - 0.5 && P.z < PIT_FRONT_Z + 4) {
      best = { id: "ladder", action: "Hinunterklettern", object: "⬇️ Leiter", hold: 0, x: (LADDER_X0 + LADDER_X1) / 2, y: 4, z: PIT_FRONT_Z, run: function () {
        player.p.set(clamp(player.p.x, LADDER_X0 + 1.2, LADDER_X1 - 1.2), -0.5, LADDER_Z);
        player.climbing = true;
        player.climbedUp = false;
        player.v.set(0, 0, 0);
      } };
    }
    return best;
  }

  function renderPrompt(dt) {
    var p = findPrompt();
    if (!p) {
      if (!promptEl.hidden) promptEl.hidden = true;
      prompt.cur = null;
      prompt.holding = false;
      prompt.held = 0;
      return;
    }
    if (!prompt.cur || prompt.cur.id !== p.id) {
      prompt.holding = false;
      prompt.auto = false;
      prompt.held = 0;
    }
    prompt.cur = p;
    var key = p.id + "|" + p.action + "|" + p.object + "|" + (p.poor ? 1 : 0) + "|" + (U.touch ? 1 : 0);
    if (prompt.shownKey !== key) {
      prompt.shownKey = key;
      $("ppKey").textContent = U.touch ? "👆" : "E";
      $("ppObj").textContent = p.object;
      $("ppAct").textContent = p.action;
      promptEl.classList.toggle("poor", !!p.poor);
    }
    if (promptEl.hidden) promptEl.hidden = false;
    projV.set(p.x, p.y, p.z).project(camera);
    var w = labelsLayer.clientWidth;
    var h = labelsLayer.clientHeight;
    var x = ((projV.x + 1) / 2) * w;
    var y = ((1 - projV.y) / 2) * h;
    if (projV.z > 1 || projV.z < -1) {
      x = w / 2;
      y = h * 0.62;
    }
    var pos = placePrompt(x, y, w, h);
    x = pos.x;
    y = pos.y;
    promptEl.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-50%)";
    // Halten
    if (prompt.holding) {
      prompt.held += dt;
      if (prompt.held >= p.hold) {
        prompt.holding = false;
        prompt.auto = false;
        prompt.held = 0;
        try {
          p.run();
        } catch (err) {
          if (root.console) root.console.error(err);
        }
      }
    }
    var frac = p.hold > 0 ? clamp(prompt.held / p.hold, 0, 1) : 0;
    promptEl.style.setProperty("--p", frac.toFixed(3));
  }
  // auto = true (Antippen): läuft bis zum Ende, auch wenn man loslässt
  // Prompt darf keine Knöpfe verdecken (Menü, Joystick, Sprung ...)
  var avoidRects = [];
  var avoidAt = 0;
  var AVOID_IDS = ["hud", "sidebar", "actions", "joy", "jumpBtn", "sprintBtn", "mineViewUi"];
  function refreshAvoid() {
    avoidRects = [];
    var host = labelsLayer.getBoundingClientRect();
    AVOID_IDS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      avoidRects.push({ l: r.left - host.left - 6, t: r.top - host.top - 6, r: r.right - host.left + 6, b: r.bottom - host.top + 6 });
    });
  }
  function placePrompt(x, y, w, h) {
    var now = Date.now();
    if (now - avoidAt > 300) {
      avoidAt = now;
      refreshAvoid();
    }
    var pw = promptEl.offsetWidth || 220;
    var ph = promptEl.offsetHeight || 64;
    var hw = pw / 2;
    var hh = ph / 2;
    x = clamp(x, hw + 6, Math.max(hw + 6, w - hw - 6));
    y = clamp(y, hh + 6, Math.max(hh + 6, h - hh - 6));
    for (var n = 0; n < 6; n++) {
      var hit = null;
      for (var i = 0; i < avoidRects.length; i++) {
        var R = avoidRects[i];
        if (x - hw < R.r && x + hw > R.l && y - hh < R.b && y + hh > R.t) {
          hit = R;
          break;
        }
      }
      if (!hit) break;
      // erst seitlich, dann nach unten, dann nach oben ausweichen
      var right = hit.r + hw;
      var left = hit.l - hw;
      if (hit.l < w / 2 && right + hw <= w && hit.r < w * 0.45) x = right;
      else if (hit.r > w / 2 && left - hw >= 0 && hit.l > w * 0.55) x = left;
      else if (hit.b + ph <= h) y = hit.b + hh;
      else y = hit.t - hh;
    }
    return { x: x, y: y };
  }

  function promptPress(auto) {
    if (!prompt.cur) return false;
    prompt.holding = true;
    prompt.auto = !!auto;
    prompt.held = 0;
    if (prompt.cur.hold <= 0) {
      var p = prompt.cur;
      prompt.holding = false;
      try {
        p.run();
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    return true;
  }
  function promptRelease() {
    if (prompt.auto) return;
    prompt.holding = false;
    prompt.held = 0;
    promptEl.style.setProperty("--p", "0");
  }
  W.promptPress = promptPress;
  W.promptRelease = promptRelease;

  // ------------------------------------------------------------------
  // Kamera
  // ------------------------------------------------------------------
  var camTarget = null;
  var camDir = null;
  function mvLimits() {
    var levels = Math.max(levelInfo.lastSlot, levelInfo.lockedSlot, 1);
    return { min: -LH * (levels + 1) + 8, max: 6 };
  }
  function updateCamera(dt) {
    if (W.mineView) {
      var lim = mvLimits();
      mv.target = clamp(mv.target, lim.min, lim.max);
      mv.y += (mv.target - mv.y) * (1 - Math.exp(-dt * 8));
      camera.position.set(14, mv.y, 6);
      camera.lookAt(14, mv.y - 4, -40);
      return;
    }
    camTarget.set(player.p.x, player.p.y + 4.6, player.p.z);
    var cp = Math.cos(cam.pitch);
    camDir.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp);
    var hit = rayBlock(camTarget, camDir, cam.dist + 1);
    var want = Math.max(2, Math.min(cam.dist, hit - 0.8));
    if (want < cam.d) cam.d = want;
    else cam.d += (want - cam.d) * Math.min(1, dt * 4);
    camera.position.copy(camTarget).addScaledVector(camDir, cam.d);
    camera.lookAt(camTarget);
  }

  W.toggleMineView = function (on) {
    if (!W.ok) return;
    var want = on === undefined ? !W.mineView : !!on;
    if (want === W.mineView) return;
    W.mineView = want;
    if (W.frontWall) W.frontWall.visible = !want;
    if (want) {
      mv.target = -LH * 0.5;
      mv.y = 10;
      input.keys = {};
    }
    doc.body.classList.toggle("mineview", want);
    var ui = $("mineViewUi");
    if (ui) ui.hidden = !want;
    var b = $("mineViewBtn");
    if (b) b.classList.toggle("on", want);
    updateOcclusion();
  };
  W.mvScroll = function (dir) {
    mv.target += dir * LH;
  };
  W.focusTop = function () {
    mv.target = -LH * 0.5;
  };

  // ------------------------------------------------------------------
  // Klick / Tippen in die Welt
  // ------------------------------------------------------------------
  var raycaster = null;
  var ndc = null;
  function pickAt(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var o = raycaster.ray.origin;
    var d = raycaster.ray.direction;
    var best = null;
    var bestT = 900;
    [targetsStatic, targetsLevel].forEach(function (L) {
      for (var i = 0; i < L.length; i++) {
        var t = rayBox(o, d, L[i], bestT);
        if (t < bestT) {
          bestT = t;
          best = L[i];
        }
      }
    });
    if (!best) return null;
    var block = rayBlock(o, d, bestT);
    if (block < bestT - 0.05) return null;
    return best;
  }
  function clickWorld(clientX, clientY) {
    var t = pickAt(clientX, clientY);
    if (!t) return;
    if (t.kind === "work") U.ACTIONS.work(t.arg);
    else if (t.kind === "unlock") U.ACTIONS.unlock();
    else if (t.kind === "panel") U.openPanel(t.arg);
    U.afterAction();
  }
  W.pickAt = pickAt;

  // ------------------------------------------------------------------
  // Eingaben
  // ------------------------------------------------------------------
  var ptrs = {};
  var ptrCount = 0;
  var pinchDist = 0;
  var hoverAt = 0;

  function isTyping(t) {
    var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
    return tag === "input" || tag === "textarea" || tag === "select";
  }
  var MOVE_CODES = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, ShiftLeft: 1, ShiftRight: 1 };

  function onKeyDown(e) {
    if (!W.ok) return;
    if (isTyping(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var code = e.code;
    if (W.mineView) {
      if (U.popupIsOpen()) return;
      if (code === "KeyW" || code === "ArrowUp") {
        W.mvScroll(1);
        e.preventDefault();
      } else if (code === "KeyS" || code === "ArrowDown") {
        W.mvScroll(-1);
        e.preventDefault();
      } else if ((code === "KeyA" || code === "ArrowLeft") && !e.repeat) {
        U.ACTIONS.section("-1");
        e.preventDefault();
      } else if ((code === "KeyD" || code === "ArrowRight") && !e.repeat) {
        U.ACTIONS.section("1");
        e.preventDefault();
      }
      return;
    }
    if (MOVE_CODES[code]) {
      // Leertaste auf einem fokussierten Knopf: Knopf drücken, nicht springen
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (code === "Space" && (tag === "button" || (e.target && e.target.getAttribute && e.target.getAttribute("data-action")))) return;
      input.keys[code] = true;
      if (code === "Space" || code.indexOf("Arrow") === 0) e.preventDefault();
      return;
    }
    if (code === "KeyE" && !e.repeat) {
      if (promptPress()) e.preventDefault();
    }
  }
  function onKeyUp(e) {
    if (MOVE_CODES[e.code]) input.keys[e.code] = false;
    if (e.code === "KeyE") promptRelease();
  }

  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    if (e.pointerType === "touch") U.setTouch(true);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* egal */
    }
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, t: Date.now(), button: e.button };
    ptrCount = Object.keys(ptrs).length;
    if (ptrCount === 2) pinchDist = pinchLen();
    e.preventDefault();
  }
  function pinchLen() {
    var ids = Object.keys(ptrs);
    if (ids.length < 2) return 0;
    var a = ptrs[ids[0]];
    var b = ptrs[ids[1]];
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  }
  function onPointerMove(e) {
    var p = ptrs[e.pointerId];
    if (!p) {
      if (e.pointerType === "mouse" && Date.now() - hoverAt > 90) {
        hoverAt = Date.now();
        var t = pickAt(e.clientX, e.clientY);
        canvas.style.cursor = t ? "pointer" : "";
      }
      return;
    }
    var dx = e.clientX - p.x;
    var dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    var tot = Math.abs(p.x - p.sx) + Math.abs(p.y - p.sy);
    if (tot > (e.pointerType === "touch" ? 10 : 6)) p.moved = true;
    if (!p.moved) return;
    if (ptrCount >= 2) {
      var nd = pinchLen();
      if (pinchDist > 0 && nd > 0) {
        if (W.mineView) mv.target += (nd - pinchDist) * 0.05;
        else cam.dist = clamp(cam.dist * (pinchDist / nd), 8, 70);
      }
      pinchDist = nd;
      return;
    }
    if (W.mineView) {
      mv.target += dy * 0.09;
      return;
    }
    var sens = e.pointerType === "touch" ? 0.008 : 0.0065;
    cam.yaw -= dx * sens;
    cam.pitch = clamp(cam.pitch + dy * sens * 0.8, -0.35, 1.35);
  }
  function onPointerUp(e) {
    var p = ptrs[e.pointerId];
    if (!p) return;
    delete ptrs[e.pointerId];
    ptrCount = Object.keys(ptrs).length;
    if (ptrCount < 2) pinchDist = 0;
    if (e.type === "pointerup" && !p.moved && p.button === 0 && Date.now() - p.t < 700) {
      clickWorld(e.clientX, e.clientY);
    }
  }
  function onWheel(e) {
    e.preventDefault();
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 30;
    if (W.mineView) mv.target -= dy * 0.04;
    else cam.dist = clamp(cam.dist * (1 + dy * 0.0012), 8, 70);
  }

  // Joystick & Knöpfe (Touch)
  function setupTouch() {
    var joy = $("joy");
    var knob = $("joyKnob");
    var joyId = null;
    var center = { x: 0, y: 0 };
    var RAD = 50;
    function setKnob(dx, dy) {
      knob.style.transform = "translate(" + dx + "px," + dy + "px)";
    }
    function joyMove(e) {
      var dx = e.clientX - center.x;
      var dy = e.clientY - center.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > RAD) {
        dx = (dx / len) * RAD;
        dy = (dy / len) * RAD;
      }
      setKnob(dx, dy);
      input.jx = dx / RAD;
      input.jy = -dy / RAD;
    }
    joy.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      U.setTouch(true);
      joyId = e.pointerId;
      try {
        joy.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
      var r = joy.getBoundingClientRect();
      center.x = r.left + r.width / 2;
      center.y = r.top + r.height / 2;
      joyMove(e);
    });
    joy.addEventListener("pointermove", function (e) {
      if (e.pointerId === joyId) joyMove(e);
    });
    var joyEnd = function (e) {
      if (e.pointerId !== joyId) return;
      joyId = null;
      input.jx = 0;
      input.jy = 0;
      setKnob(0, 0);
    };
    joy.addEventListener("pointerup", joyEnd);
    joy.addEventListener("pointercancel", joyEnd);
    joy.addEventListener("lostpointercapture", joyEnd);

    var jump = $("jumpBtn");
    jump.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      input.jumpHeld = true;
      try {
        jump.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
    });
    var jumpEnd = function () {
      input.jumpHeld = false;
    };
    jump.addEventListener("pointerup", jumpEnd);
    jump.addEventListener("pointercancel", jumpEnd);
    jump.addEventListener("lostpointercapture", jumpEnd);

    var sprint = $("sprintBtn");
    sprint.addEventListener("click", function () {
      input.sprintToggle = !input.sprintToggle;
      sprint.classList.toggle("on", input.sprintToggle);
    });

    promptEl.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      try {
        promptEl.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
      promptPress(true);
    });
    var pEnd = function () {
      promptRelease();
    };
    promptEl.addEventListener("pointerup", pEnd);
    promptEl.addEventListener("pointercancel", pEnd);
  }

  function clearInput() {
    input.keys = {};
    input.jumpHeld = false;
    input.jx = 0;
    input.jy = 0;
    var knob = $("joyKnob");
    if (knob) knob.style.transform = "";
    prompt.auto = false;
    promptRelease();
  }

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
  function webglAvailable() {
    try {
      var c = doc.createElement("canvas");
      return !!(root.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) {
      return false;
    }
  }

  var sizeW = -1;
  var sizeH = -1;
  function resize() {
    if (!renderer) return;
    var host = $("world3d");
    var w = Math.max(1, host.clientWidth);
    var h = Math.max(1, host.clientHeight);
    sizeW = host.clientWidth;
    sizeH = host.clientHeight;
    var dpr = Math.min(root.devicePixelRatio || 1, w * h > 1400000 ? 1.25 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 78 : 70;
    camera.updateProjectionMatrix();
  }

  W.init = function () {
    THREE = root.THREE;
    G = IM.Game;
    F = IM.Formulas;
    C = IM.Config;
    B = IM.BigNum;
    U = IM.UI;
    if (!THREE || !webglAvailable()) return false;
    var host = $("world3d");
    if (!host) return false;
    try {
      canvas = doc.createElement("canvas");
      canvas.id = "worldCanvas";
      canvas.setAttribute("aria-label", "3D-Welt");
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
    } catch (e) {
      if (root.console) root.console.warn("WebGL nicht verfügbar", e);
      renderer = null;
      return false;
    }
    host.insertBefore(canvas, host.firstChild);
    labelsLayer = $("labels");
    promptEl = $("prompt");

    unitBox = new THREE.BoxGeometry(1, 1, 1);
    var ni = unitBox.toNonIndexed();
    BOXP = ni.attributes.position.array;
    BOXN = ni.attributes.normal.array;
    tmpM4 = new THREE.Matrix4();
    tmpN3 = new THREE.Matrix3();
    tmpQ = new THREE.Quaternion();
    tmpE = new THREE.Euler();
    tmpS = new THREE.Vector3();
    tmpP = new THREE.Vector3();
    tmpV = new THREE.Vector3();
    projV = new THREE.Vector3();
    camTarget = new THREE.Vector3();
    camDir = new THREE.Vector3();
    raycaster = new THREE.Raycaster();
    ndc = new THREE.Vector2();
    vcLambert = new THREE.MeshLambertMaterial({ vertexColors: true });
    vcBasic = new THREE.MeshBasicMaterial({ vertexColors: true });

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa9d2ff);
    scene.fog = new THREE.Fog(0xc7b8ff, 220, 640);
    camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1600);
    scene.add(new THREE.HemisphereLight(0xeef0ff, 0x6a5a80, 0.72));
    var sunLight = new THREE.DirectionalLight(0xfff6e8, 0.75);
    sunLight.position.set(60, 120, 40);
    scene.add(sunLight);
    var amb = new THREE.AmbientLight(0x60547a, 0.35);
    scene.add(amb);

    dynGroup = new THREE.Group();
    scene.add(dynGroup);
    player.p = new THREE.Vector3(SPAWN[0], 0.1, SPAWN[2]);
    player.v = new THREE.Vector3();

    buildSky();
    buildStatic();
    player.model = figure({ shirt: 0xff7a00, pants: 0x2c3e8c, skin: COL.Skin, hat: "hair", hatColor: 0x5a3a20, arms: COL.Skin });
    dynGroup.add(player.model);
    var shadow = new THREE.Mesh(discGeo(), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(0.6, 0.6, 0.6);
    dynGroup.add(shadow);
    player.shadow = shadow;

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    });
    canvas.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      contextLost = true;
    });
    canvas.addEventListener("webglcontextrestored", function () {
      contextLost = false;
    });
    root.addEventListener("keydown", onKeyDown);
    root.addEventListener("keyup", onKeyUp);
    root.addEventListener("blur", clearInput);
    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) clearInput();
    });
    root.addEventListener("resize", resize);
    if (root.visualViewport) root.visualViewport.addEventListener("resize", resize);
    setupTouch();
    W.ok = true;
    resize();
    return true;
  };

  // Nach Reset / Import / Rebirth
  W.reset = function () {
    if (!W.ok) return;
    levelSig = "";
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      dynGroup.remove(mf.g);
      disposeTree(mf.g);
      removeLabel(mf.label);
    });
    marketFigs = {};
    petSig = "~";
  };

  var occAt = 0;
  W.frame = function () {
    if (!W.ok || !G.data) return;
    var nowMs = root.performance && root.performance.now ? root.performance.now() : Date.now();
    var dt = lastFrame ? (nowMs - lastFrame) / 1000 : 0.016;
    lastFrame = nowMs;
    // langsame Geräte: bis 0,1 s pro Bild in kleinen Schritten rechnen
    dt = clamp(dt, 0, 0.1);
    var host = canvas.parentNode;
    if (host && (host.clientWidth !== sizeW || host.clientHeight !== sizeH)) resize();
    clock += dt;
    var sig = levelSignature();
    if (sig !== levelSig) {
      levelSig = sig;
      buildLevels();
      syncManagers();
      W.texts();
    }
    var now = G.now();
    var steps = Math.max(1, Math.ceil(dt / (1 / 30)));
    for (var si = 0; si < steps; si++) stepPlayer(dt / steps);
    // Spielerfigur
    var M = player.model;
    M.position.copy(player.p);
    M.rotation.y = player.face;
    player.phase += dt * (6 + 8 * Math.min(1.6, player.speed));
    animFigure(M, player.phase, player.climbing ? (player.speed > 0 ? 0.6 : 0) : Math.min(1, player.speed), false);
    if (!player.onGround && !player.climbing) {
      M.userData.limbs.shL.rotation.x = -2.6;
      M.userData.limbs.shR.rotation.x = -2.6;
    }
    // Schatten auf dem Boden darunter
    var groundY = findGroundBelow();
    player.shadow.visible = groundY !== null && !player.climbing;
    if (groundY !== null) player.shadow.position.set(player.p.x, groundY + 0.05, player.p.z);
    syncMarket(now);
    animateMine(now, dt);
    updatePets(dt);
    updateCamera(dt);
    if (nowMs - occAt > 120) {
      occAt = nowMs;
      updateOcclusion();
    }
    updateLabels();
    renderPrompt(dt);
    if (W.sky) W.sky.position.copy(camera.position);
    if (!contextLost) renderer.render(scene, camera);
  };

  function findGroundBelow() {
    var P = player.p;
    var best = null;
    var lists = [solidsStatic, solidsLevel];
    for (var li = 0; li < 2; li++) {
      var L = lists[li];
      for (var i = 0; i < L.length; i++) {
        var s = L[i];
        if (s.noRay) continue;
        if (P.x > s.x0 && P.x < s.x1 && P.z > s.z0 && P.z < s.z1 && s.y1 <= P.y + 0.01) {
          if (best === null || s.y1 > best) best = s.y1;
        }
      }
    }
    return best;
  }

  // Für Tests
  W.debug = {
    player: player,
    cam: cam,
    input: input,
    teleport: function (x, y, z) {
      player.p.set(x, y, z);
      player.v.set(0, 0, 0);
      player.climbing = false;
    },
    levelInfo: function () {
      return levelInfo;
    },
    prompt: function () {
      return prompt.cur ? { id: prompt.cur.id, action: prompt.cur.action, object: prompt.cur.object } : null;
    },
    screenOf: function (x, y, z) {
      projV.set(x, y, z).project(camera);
      var rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((projV.x + 1) / 2) * rect.width, y: rect.top + ((1 - projV.y) / 2) * rect.height, z: projV.z };
    },
    marketCount: function () {
      return Object.keys(marketFigs).length;
    },
    labelCount: function () {
      return labels.length;
    },
    drawCalls: function () {
      return renderer.info.render.calls;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
