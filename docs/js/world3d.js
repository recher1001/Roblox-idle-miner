/*
  world3d.js - begehbare 3D-Welt wie im Roblox-Spiel
  ===================================================
  Gleicher Aufbau wie MineBuilder.luau / WorldSetup.luau:
    * Grube mit 10 Ebenen pro Abschnitt, Aufzug links, breite Leiter vorne rechts
    * Aufzugslager (Depot), Händler-Haus mit Schienen und Lore
    * rotes Manager-Laufband vor der Mine (Kaufen mit E)
    * Shop-Stand und Eier-Stand, Brunnen, Bäume, Berge
  Steuerung:
    * Tastatur: WASD / Pfeile laufen, Leertaste springen, Shift langsam gehen, E benutzen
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
  var Mdl = null; // IM.Models
  var Q = 2; // Grafikstufe 0 = niedrig ... 3 = ultra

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

  // Spieler-Physik (immer flott unterwegs, mit Knopf oder Shift langsam)
  var R = 0.95;
  var H = 5.2;
  var WALK = 16;
  var RUN_MULT = 1.65;
  var SLOW_MULT = 0.7;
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
    if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0 });
    return matCache[k];
  }
  function basic(hex) {
    var k = "b" + hex;
    if (!matCache[k]) {
      matCache[k] = new THREE.MeshBasicMaterial({ color: hex });
      matCache[k].color.multiplyScalar(1.8); // leuchtet (Bloom)
    }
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

  // Sammelt Kisten und baut daraus wenige Meshes (über IM.Models.Merger)
  function Merger() {
    this.e = [];
  }
  Merger.prototype.add = function (cx, cy, cz, sx, sy, sz, hex, rx, ry, rz) {
    this.e.push([cx, cy, cz, sx, sy, sz, hex, rx || 0, ry || 0, rz || 0]);
  };
  Merger.prototype.box = function (x0, y0, z0, x1, y1, z1, hex) {
    this.add((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, hex);
  };
  Merger.prototype.mesh = function (neon) {
    if (!this.e.length) return null;
    var m = new Mdl.Merger();
    var bucket = neon ? "glow" : "world";
    for (var i = 0; i < this.e.length; i++) {
      var a = this.e[i];
      m.add("box", a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], bucket);
    }
    var grp = m.build(!neon);
    grp.traverse(function (o) {
      if (o.isMesh) o.receiveShadow = !neon;
    });
    return grp;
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
  function hasMast() {
    return !!(IM.Assets && IM.Assets.has && IM.Assets.has("mast"));
  }
  /** Seile und dreieckige Wimpel zwischen den Masten, alles in einem Netz */
  function pennants(xs, zs) {
    var P = [], C = [], F = [];
    var cols = [0xff3c5a, 0xffc828, 0x2ea0ff, 0x46e07a, 0xc35cff, 0xff8a2a];
    var c = new THREE.Color();
    function v(x, y, z, f) {
      P.push(x, y, z);
      C.push(c.r, c.g, c.b);
      F.push(f);
    }
    zs.forEach(function (z) {
      for (var i = 0; i + 1 < xs.length; i++) {
        var a = xs[i], w = xs[i + 1] - a, n = 20;
        var Y = function (t) {
          return 15.7 - 5.6 * t * (1 - t);
        };
        for (var k = 0; k < n; k++) {
          var t0 = k / n, t1 = (k + 1) / n, x0 = a + w * t0, x1 = a + w * t1;
          c.setHex(0xfff3dc);
          v(x0, Y(t0) + 0.06, z, 0), v(x0, Y(t0) - 0.06, z, 0), v(x1, Y(t1) - 0.06, z, 0);
          v(x0, Y(t0) + 0.06, z, 0), v(x1, Y(t1) - 0.06, z, 0), v(x1, Y(t1) + 0.06, z, 0);
          c.setHex(cols[(k + i * 2 + (z > 80 ? 3 : 0)) % cols.length]);
          var l = t0 + 0.14 / n, r = t1 - 0.14 / n, m = (t0 + t1) / 2;
          v(a + w * l, Y(l), z, 0), v(a + w * m, Y(m) - 2.5, z, 1), v(a + w * r, Y(r), z, 0);
        }
      }
    });
    var g = new THREE.BufferGeometry();
    var N = new Float32Array(P.length);
    for (var q = 2; q < N.length; q += 3) N[q] = 1;
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute("aF", new THREE.Float32BufferAttribute(F, 1));
    var m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = timeUniform;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nattribute float aF;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += aF * (sin(uTime * 2.6 + position.x * 0.45) * 0.45 + 0.25); transformed.x += aF * sin(uTime * 3.1 + position.x) * 0.12;");
    };
    m.customProgramCacheKey = function () {
      return "pennant1";
    };
    var me = new THREE.Mesh(g, m);
    me.castShadow = false;
    me.receiveShadow = false;
    return me;
  }
  function part(mg, list, x0, y0, z0, x1, y1, z1, hex) {
    mg.box(x0, y0, z0, x1, y1, z1, hex);
    if (list) solid(list, x0, y0, z0, x1, y1, z1);
  }

  function overlaps(s, x, y, z) {
    return x + R > s.x0 + EPS && x - R < s.x1 - EPS && y + H > s.y0 + EPS && y < s.y1 - EPS && z + R > s.z0 + EPS && z - R < s.z1 - EPS;
  }
  // In einem Abenteuer-Gebiet gelten nur dessen eigene Hindernisse
  function solidLists() {
    var Z = IM.Zones && IM.Zones.cur;
    return Z ? [Z.solids, Z.solids2] : [solidsStatic, solidsLevel];
  }
  function hitAny(x, y, z) {
    var Z = IM.Zones && IM.Zones.cur;
    var lists = Z ? [Z.at(x, z), Z.solids2] : solidLists();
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
    var lists = solidLists();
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
      if (!/^#[0-4]/.test(fg || "")) g.strokeText(text, w / 2, h / 2 + size * 0.04);
      g.fillStyle = fg;
      g.fillText(text, w / 2, h / 2 + size * 0.04);
    }
    var t = new THREE.CanvasTexture(c.cv);
    t.anisotropy = 4;
    t.encoding = THREE.sRGBEncoding;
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
    tex.encoding = THREE.sRGBEncoding;
    emojiMats[icon] = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    return emojiMats[icon];
  }
  function emojiSprite(icon, scale) {
    var s = new THREE.Sprite(emojiMaterial(icon));
    s.scale.set(scale, scale, 1);
    return s;
  }

  // Blender-Modell als Gruppe (null, wenn nicht vorhanden -> alter Aufbau)
  function assetModel(name) {
    var As = IM.Assets;
    return As && As.has && As.has(name) ? As.model(THREE, name, Q) : null;
  }

  function disposeTree(obj) {
    obj.traverse(function (o) {
      if (o.geometry && o.geometry !== unitBox && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();
      if (o.userData && o.userData.disposable && o.material && !(o.material.userData && o.material.userData.shared)) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }

  // ------------------------------------------------------------------
  // Figuren (Kumpel, Manager, Spieler)
  // ------------------------------------------------------------------
  function figure(o) {
    var look = o.look || Mdl.lookFor(o.seed || 1, o.rarity || "Common", o);
    return Mdl.human(look, { mutation: o.mutation || null });
  }
  function animFigure(f, phase, amt, dig, mode) {
    if (f.userData.kind === "brainrot") {
      Mdl.animBrainrot(f, phase / 7, amt > 0.05);
      return;
    }
    Mdl.animHuman(f, phase, mode || (dig ? "dig" : amt > 0.05 ? "walk" : "idle"), amt);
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
  var gemBase = 16;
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
  var cam = { yaw: 0, pitch: 0.52, dist: 28, d: 28, shake: 0, dragAt: 0 };
  var mv = { y: 10, target: -7 };

  var input = {
    keys: {},
    jx: 0,
    jy: 0,
    jumpHeld: false,
    slowToggle: false,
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
  // Schilder an Orten und Ständen: weichen einander aus und bleiben ganz im Bild
  var CALM = /\bwl-(st|sign|tag|npc|base|ped)\b/;
  var crowdAt = 0;
  function uncrowd() {
    var n = Date.now();
    if (n - crowdAt < 180) return;
    crowdAt = n;
    var c = [];
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      if (!L.calm || !L.vis) {
        L.crowd = false;
        continue;
      }
      if (L.shown) {
        L.w = L.el.offsetWidth;
        L.h = L.el.offsetHeight;
      }
      c.push(L);
    }
    if (W.mineView) {
      for (i = 0; i < c.length; i++) c[i].crowd = false;
      return;
    }
    // das nächste Schild gewinnt; ein sichtbares hat etwas Vorrang, damit nichts flackert
    c.sort(function (a, b) {
      return a.dist * (a.crowd ? 1 : 0.85) - b.dist * (b.crowd ? 1 : 0.85);
    });
    for (i = 0; i < c.length; i++) {
      var A = c[i];
      var pad = A.crowd ? 4 : -5;
      A.crowd = false;
      for (var j = 0; j < i && !A.crowd; j++) {
        var B = c[j];
        if (!B.crowd && Math.abs(A.sx - B.sx) < (A.w + B.w) / 2 + pad && A.sy - A.h < B.sy + pad && B.sy - B.h < A.sy + pad) A.crowd = true;
      }
    }
  }
  function addLabel(cls, html, x, y, z, maxDist) {
    var el = doc.createElement("div");
    el.className = "wl " + cls;
    el.innerHTML = html;
    el.style.display = "none";
    labelsLayer.appendChild(el);
    var L = { el: el, pos: new THREE.Vector3(x, y, z), maxDist: maxDist, shown: false, occluded: false, html: html, z: -1, mvOnly: false, who: cls === "wl-player", always: false, calm: CALM.test(cls), crowd: false, vis: false, sx: 0, sy: 0 };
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
  // Schilder der Welt nicht unter Knöpfen und Anzeigen zeigen
  var labelZones = [];
  var labelZonesAt = 0;
  function refreshLabelZones() {
    var n = Date.now();
    if (n - labelZonesAt < 400) return;
    labelZonesAt = n;
    labelZones = [];
    ["hud", "sidebar", "actions", "quests"].forEach(function (id) {
      var el = $(id);
      if (!el || el.hidden) return;
      var r = el.getBoundingClientRect();
      if (r.width) labelZones.push({ l: r.left - 40, r: r.right + 40, t: r.top - 10, b: r.bottom });
    });
  }
  function updateLabels() {
    var w = labelsLayer.clientWidth;
    var h = labelsLayer.clientHeight;
    var cp = camera.position;
    var topBand = h < 560 ? 70 : 128;
    refreshLabelZones();
    var race = !!IM.Race && IM.Race.active();
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      var show = true;
      var dist = cp.distanceTo(L.pos);
      if ((L.mvOnly && !W.mineView) || L.hideFight || (race && !L.who)) show = false;
      else if (!L.always && !W.mineView && dist > L.maxDist) show = false;
      else if (L.occluded) show = false;
      var x = 0;
      var y = 0;
      if (show) {
        projV.copy(L.pos).project(camera);
        if (projV.z > 1 || projV.z < -1 || projV.x < -1.25 || projV.x > 1.25 || projV.y < -1.3 || projV.y > 1.4) show = false;
        x = ((projV.x + 1) / 2) * w;
        y = ((1 - projV.y) / 2) * h;
        if (L.calm && !W.mineView && show) {
          // am Rand nach innen schieben, statt halb aus dem Bild zu ragen
          var hw = (L.w || 90) / 2 + 6;
          if (x < -hw * 0.3 || x > w + hw * 0.3) show = false;
          x = Math.max(hw, Math.min(w - hw, x));
        }
        if (y < topBand) show = false;
        else if (!W.mineView)
          for (var zi0 = 0; zi0 < labelZones.length; zi0++) {
            var Z = labelZones[zi0];
            var zw = L.calm ? Math.max(0, (L.w || 90) / 2 - 40) : 0;
            if (x > Z.l - zw && x < Z.r + zw && y > Z.t && y - (L.h || 30) < Z.b) {
              show = false;
              break;
            }
          }
      }
      L.vis = show;
      L.sx = x;
      L.sy = y;
      L.dist = dist;
      if (L.crowd) show = false;
      if (show !== L.shown) {
        L.shown = show;
        L.el.style.display = show ? "" : "none";
        if (show && !L.h) {
          L.h = L.el.offsetHeight;
          L.w = L.el.offsetWidth;
        }
      }
      if (show) {
        L.el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
        var zi = String(Math.max(1, 2000 - Math.round(dist)));
        if (L.el.style.zIndex !== zi) L.el.style.zIndex = zi;
      }
    }
    uncrowd();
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
    // Himmel, Nebel und Gelände kommen aus scenery3d.js (buildStatic)
    cloudGroup = buildClouds();
    W.clouds = cloudGroup;
    cloudGroup.userData.keep = true;
    scene.add(cloudGroup);
  }
  function buildGround(mg, S) {
    // Plot rund um die Grube (Oberkante y = 0)
    // Boden ist das Gelände-Mesh (scenery3d.js); hier nur Kollision
    function ground(x0, z0, x1, z1) {
      solid(S, x0, -2, z0, x1, 0, z1);
    }
    ground(-PLOT_HALF, PIT_FRONT_Z, PLOT_HALF, 60, COL.Grass);
    ground(-PLOT_HALF, -60, PLOT_HALF, PIT_BACK_Z, COL.Grass);
    ground(-PLOT_HALF, PIT_BACK_Z, PIT_MIN_X, PIT_FRONT_Z, COL.Grass);
    ground(PIT_MAX_X, PIT_BACK_Z, PLOT_HALF, PIT_FRONT_Z, COL.Grass);
    // Umgebung
    solid(S, -200, -2, 60, 200, 0, 100); // Gehweg mit Laufband
    solid(S, -200, -2, 100, 200, 0, 260);
    solid(S, -200, -2, -60, -PLOT_HALF, 0, 60);
    solid(S, PLOT_HALF, -2, -60, 200, 0, 60);
    solid(S, -200, -2, -160, 200, 0, -60);
    // Grubenrand (Erdschicht zwischen Gelände und Felswand)
    var rim = 0x6a4e34;
    mg.box(PIT_MIN_X - 4, -2.4, PIT_BACK_Z - 4, PIT_MAX_X + 4, -0.04, PIT_BACK_Z, rim);
    mg.box(PIT_MIN_X - 4, -2.4, PIT_FRONT_Z, PIT_MAX_X + 4, -0.04, PIT_FRONT_Z + 4, rim);
    mg.box(PIT_MIN_X - 4, -2.4, PIT_BACK_Z, PIT_MIN_X, -0.04, PIT_FRONT_Z, rim);
    mg.box(PIT_MAX_X, -2.4, PIT_BACK_Z, PIT_MAX_X + 4, -0.04, PIT_FRONT_Z, rim);
    // Plot-Rand: niedrige Steinkante
    var edge = 0xb8b0a2;
    mg.box(-PLOT_HALF, 0, 59.3, PLOT_HALF, 0.28, 60.1, edge);
    mg.box(-PLOT_HALF, 0, -60.1, PLOT_HALF, 0.28, -59.3, edge);
    mg.box(-PLOT_HALF - 0.1, 0, -60, -PLOT_HALF + 0.7, 0.28, 60, edge);
    mg.box(PLOT_HALF - 0.7, 0, -60, PLOT_HALF + 0.1, 0.28, 60, edge);
    // Spawn-Platte
    var sp = assetModel("startPlatte");
    if (sp) {
      sp.position.set(SPAWN[0], 0.02, SPAWN[2]);
      staticGroup.add(sp);
    } else mg.box(SPAWN[0] - 4, 0, SPAWN[2] - 4, SPAWN[0] + 4, 0.1, SPAWN[2] + 4, 0x5a48c8);
    if (!sp) mg.box(SPAWN[0] - 2.6, 0.1, SPAWN[2] - 2.6, SPAWN[0] + 2.6, 0.14, SPAWN[2] + 2.6, 0x9a80ff);
    // Weltgrenze (unsichtbar)
    solid(S, -201, -10, -161, -199, 80, 261, { noRay: true });
    solid(S, 199, -10, -161, 201, 80, 261, { noRay: true });
    solid(S, -201, -10, -161, 201, 80, -159, { noRay: true });
    solid(S, -201, -10, 259, 201, 80, 261, { noRay: true });
  }

  // Mine aus Blender-Modellen (mine3d.js); null -> einfacher Aufbau
  var mine = null;
  var cabinModel = null;
  var PIT_BOX = { x0: PIT_MIN_X, x1: PIT_MAX_X, back: PIT_BACK_Z, front: PIT_FRONT_Z, bottom: PIT_BOTTOM, lx0: LADDER_X0, lx1: LADDER_X1 };
  /** einfacher Zaun und Leiter, falls die Modelle fehlen */
  function buildPitSimple(mg) {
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
  }
  function buildPit(mg, S) {
    mine = IM.Mine3D && IM.Mine3D.init({ THREE: THREE, Q: Q, asset: assetModel }) ? IM.Mine3D : null;
    // Grubenwände
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_BACK_Z - 4, PIT_MAX_X + 4, -2, PIT_BACK_Z, COL.Rock);
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_BACK_Z, PIT_MIN_X, -2, PIT_FRONT_Z, COL.Rock);
    part(mg, S, PIT_MAX_X, PIT_BOTTOM, PIT_BACK_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z, COL.Rock);
    part(mg, S, PIT_MIN_X - 4, PIT_BOTTOM - 4, PIT_BACK_Z - 4, PIT_MAX_X + 4, PIT_BOTTOM, PIT_FRONT_Z + 4, COL.DarkRock);
    // Erdreich links und rechts (nur im Querschnitt der Minenansicht zu sehen)
    [[-120, PIT_MIN_X - 4], [PIT_MAX_X + 4, 150]].forEach(function (e, k) {
      mg.box(e[0], PIT_BOTTOM - 4, PIT_FRONT_Z - 6, e[1], -2, PIT_FRONT_Z, 0x4c3a30);
      var er = rng(77 + k);
      for (var n = 0; n < 60; n++) {
        var es = er(1, 3.6);
        mg.add(er(e[0] + 40, e[1] - 3), er(PIT_BOTTOM, -4), PIT_FRONT_Z, es * 1.5, es, 0.5, n % 3 ? 0x7d5a3e : 0x8d8794, 0, 0, er(-0.7, 0.7));
      }
    });
    // Vorderwand: in der Minenansicht ausgeblendet
    var fm = new Merger();
    fm.box(PIT_MIN_X - 4, PIT_BOTTOM, PIT_FRONT_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z + 4, COL.Rock);
    W.frontWall = new THREE.Group();
    W.frontWall.add(fm.mesh(false));
    staticGroup.add(W.frontWall);
    solid(S, PIT_MIN_X - 4, PIT_BOTTOM, PIT_FRONT_Z, PIT_MAX_X + 4, -2, PIT_FRONT_Z + 4, { mv: true });
    // Unsichtbare Absperrung um die Öffnung, vorne rechts Lücke für die Leiter
    solid(S, PIT_MIN_X - 1, 0, PIT_FRONT_Z, LADDER_X0, 40, PIT_FRONT_Z + 1, { noRay: true });
    solid(S, PIT_MIN_X - 1, 0, PIT_BACK_Z - 1, PIT_MAX_X + 1, 40, PIT_BACK_Z, { noRay: true });
    solid(S, PIT_MIN_X - 1, 0, PIT_BACK_Z, PIT_MIN_X, 40, PIT_FRONT_Z, { noRay: true });
    solid(S, PIT_MAX_X, 0, PIT_BACK_Z, PIT_MAX_X + 1, 40, PIT_FRONT_Z + 1, { noRay: true });
    // Aufzugsschacht abtrennen (dort käme man nicht mehr heraus)
    solid(S, LEVEL_MIN_X - 0.4, PIT_BOTTOM, PIT_BACK_Z, LEVEL_MIN_X, 0, PIT_FRONT_Z, { noRay: true });
    if (mine) {
      var built = mine.buildStatic({ group: staticGroup, front: W.frontWall, pit: PIT_BOX, LH: LH, MAXL: MAXL, elev: { x: ELEV_X, z: ELEV_Z, top: ELEV_TOP } });
      W.wheel = built.wheel;
      cabinModel = built.cabin;
      mg.box(PIT_MAX_X + 0.05, 0, PIT_FRONT_Z + 0.05, PIT_MAX_X + 0.75, 3.9, PIT_FRONT_Z + 0.75, COL.DarkWood);
    } else buildPitSimple(mg);
    for (var slot = 1; slot <= MAXL; slot++) {
      var y = -LH * slot;
      solid(S, LADDER_X0, y - 1, PIT_BACK_Z + 12, LADDER_X1, y, -17.2);
      // Geländer am Steg (Seite zur Grube)
      if (!mine) {
        mg.box(LADDER_X0, y - 1, PIT_BACK_Z + 12, LADDER_X1, y, -17.2, COL.DarkWood);
        mg.box(LADDER_X0 - 0.4, y, PIT_BACK_Z + 12, LADDER_X0, y + 3, -17.2, COL.Wood);
      }
      solid(S, LADDER_X0 - 0.4, y, PIT_BACK_Z + 12, LADDER_X0, y + 3, -17.2);
    }
    buildLadderSign(S);
  }
  /** Wegweiser neben der Leiter: massives Brett, von beiden Seiten lesbar, nie im Weg */
  function ladderFace(right) {
    var w = 1024;
    var h = 384;
    var c = canvas2d(w, h);
    var t = new THREE.CanvasTexture(c.cv);
    t.anisotropy = 8;
    t.encoding = THREE.sRGBEncoding;
    function rr(g, x, y, ww, hh, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + ww, y, x + ww, y + hh, r);
      g.arcTo(x + ww, y + hh, x, y + hh, r);
      g.arcTo(x, y + hh, x, y, r);
      g.arcTo(x, y, x + ww, y, r);
      g.closePath();
    }
    function draw() {
      var g = c.g;
      if (!g) return;
      var bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#ffd95a");
      bg.addColorStop(1, "#ffab1f");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#7a3f12";
      g.lineWidth = 12;
      rr(g, 24, 24, w - 48, h - 48, 38);
      g.stroke();
      g.fillStyle = "#3a1d0b";
      // Pfeil zur Leiter
      var ax = right ? w - 66 : 66;
      var d = right ? -1 : 1;
      g.beginPath();
      g.moveTo(ax, h / 2);
      g.lineTo(ax + d * 104, h / 2 - 96);
      g.lineTo(ax + d * 104, h / 2 - 40);
      g.lineTo(ax + d * 176, h / 2 - 40);
      g.lineTo(ax + d * 176, h / 2 + 40);
      g.lineTo(ax + d * 104, h / 2 + 40);
      g.lineTo(ax + d * 104, h / 2 + 96);
      g.closePath();
      g.fill();
      // kleine Leiter auf der anderen Seite
      var lx = right ? 74 : w - 74 - 108;
      rr(g, lx, 66, 20, h - 132, 9);
      g.fill();
      rr(g, lx + 88, 66, 20, h - 132, 9);
      g.fill();
      for (var k = 0; k < 5; k++) g.fillRect(lx + 14, 96 + k * 44, 80, 17);
      // Schrift genau dazwischen
      var x0 = right ? lx + 108 : ax + 176;
      var x1 = right ? ax - 176 : lx;
      var size = 190;
      g.textAlign = "center";
      g.textBaseline = "middle";
      do {
        size -= 4;
        g.font = "400 " + size + 'px "Lilita One", ' + FONT;
      } while (g.measureText("LEITER").width > x1 - x0 - 56 && size > 40);
      g.fillText("LEITER", (x0 + x1) / 2, h / 2 + size * 0.04);
      t.needsUpdate = true;
    }
    draw();
    // Spiel-Schrift kommt manchmal erst später an
    if (doc.fonts && doc.fonts.load) doc.fonts.load('100px "Lilita One"', "LEITER").then(draw, function () {});
    var m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.7), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
    m.userData.disposable = true;
    m.receiveShadow = Q >= 1;
    return m;
  }
  function buildLadderSign(S) {
    var g = new THREE.Group();
    g.position.set(LADDER_X1 + 5.6, 0, PIT_FRONT_Z + 2.6);
    var m = new Mdl.Merger();
    [-2.9, 2.9].forEach(function (x) {
      m.add("cyl", x, 0.18, 0, 1.3, 0.4, 1.3, 0x8a8494);
      m.add("rbox", x, 2.9, 0, 0.55, 5.9, 0.55, 0x6b3f20);
      m.add("ball", x, 6.75, 0, 0.8, 0.8, 0.8, 0xffc22a, 0, 0, 0, "gloss");
    });
    m.add("rbox", 0, 4.5, 0, 8, 3.5, 0.7, 0x7a4622);
    // Rahmenleisten
    m.add("rbox", 0, 6.15, 0, 8.4, 0.45, 1, 0x5a3218);
    m.add("rbox", 0, 2.85, 0, 8.4, 0.45, 1, 0x5a3218);
    g.add(m.build(true));
    [0, 1].forEach(function (back) {
      var f = ladderFace(!!back);
      f.position.set(0, 4.5, back ? -0.44 : 0.44);
      if (back) f.rotation.y = Math.PI;
      g.add(f);
    });
    staticGroup.add(g);
    solid(S, LADDER_X1 + 1.6, 0, PIT_FRONT_Z + 2.1, LADDER_X1 + 9.6, 6.6, PIT_FRONT_Z + 3.1, { noRay: true });
  }

  function buildElevatorStatic(mg) {
    var height = ELEV_TOP - PIT_BOTTOM;
    if (!mine) [
      [-3, -3],
      [3, -3],
      [-3, 3],
      [3, 3],
    ].forEach(function (o) {
      mg.add(ELEV_X + o[0], PIT_BOTTOM + height / 2, ELEV_Z + o[1], 0.7, height, 0.7, COL.DarkMetal);
    });
    if (!mine) {
      mg.add(ELEV_X, ELEV_TOP, ELEV_Z, 7.4, 1, 7.4, COL.DarkMetal);
      var wheel = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.8, 20), lambert(COL.Gold));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(ELEV_X, ELEV_TOP + 2.8, ELEV_Z);
      staticGroup.add(wheel);
      W.wheel = wheel;
    }
    // Plattform zum Depot
    mg.box(ELEV_X - 3, -0.6, ELEV_Z + 3.2, ELEV_X + 3, 0, ELEV_Z + 6, mine ? COL.Wood : COL.DarkMetal);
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
    cabin.add(cabinModel || cm.mesh(false));
    cabinLoad = mine ? mine.heap(4.2, 1.8, 4.2, 0x5a5560) : boxMesh(4, 1.4, 4, COL.DarkRock);
    cabinLoad.position.y = mine ? 1.3 : 1.1;
    cabin.add(cabinLoad);
    cabin.position.set(ELEV_X, 0, ELEV_Z);
    dynGroup.add(cabin);
    rope = boxMesh(0.25, 1, 0.25, 0x1e1e1e);
    dynGroup.add(rope);
    // Depot (Aufzugslager)
    if (mine) mine.crate(staticGroup, DEPOT[0], 0, DEPOT[2], 6, 4, 6);
    else crateParts(mg, DEPOT[0], 0, DEPOT[2], 6, 4, 6);
    solid(solidsStatic, DEPOT[0] - 3, 0, DEPOT[2] - 3, DEPOT[0] + 3, 4, DEPOT[2] + 3);
    depotFill = mine ? mine.heap(5.6, 1, 5.6, 0x5a5560) : boxMesh(5.2, 1, 5.2, COL.DarkRock);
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
    var house = assetModel("house");
    // Kollision (immer gleich); sichtbar nur im Rückfall ohne Modell
    var P = house
      ? function (m, list, x0, y0, z0, x1, y1, z1) {
          solid(list, x0, y0, z0, x1, y1, z1);
        }
      : part;
    P(mg, S, cx - w / 2, 0, cz - d / 2, cx + w / 2, h, cz - d / 2 + 1, COL.Wall);
    P(mg, S, cx - w / 2, 0, cz + d / 2 - 1, cx + w / 2, h, cz + d / 2, COL.Wall);
    P(mg, S, cx - w / 2, 0, cz - d / 2, cx - w / 2 + 1, h, cz + d / 2, COL.Wall);
    P(mg, S, cx + w / 2 - 1, 0, cz - d / 2, cx + w / 2, h, cz - 3, COL.Wall);
    P(mg, S, cx + w / 2 - 1, 0, cz + 3, cx + w / 2, h, cz + d / 2, COL.Wall);
    P(mg, S, cx + w / 2 - 1, 7, cz - 3, cx + w / 2, h, cz + 3, COL.Wall);
    // Theke
    P(mg, S, cx - 4, 0, cz + 2, cx + 4, 3, cz + 4, COL.DarkWood);
    var sign;
    if (house) {
      house.position.set(cx, 0, cz);
      staticGroup.add(house);
      // Schild über dem Schaufenster, vor Balken und Markise
      sign = signPlane("💰 HÄNDLER", 8.6, 2.6, "#604028", "#ffc440");
      sign.position.set(cx, 10, cz + d / 2 + 0.55);
    } else {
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
      var lamp = boxMesh(1, 1, 1, COL.Lamp, true);
      lamp.position.set(cx, h - 1.5, cz);
      staticGroup.add(lamp);
      sign = signPlane("💰 HÄNDLER", 10, 3, "#604028", "#ffc440");
      sign.position.set(cx, h - 2, cz + d / 2 + 0.06);
    }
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
    cart.add(mine ? mine.cart() : cm.mesh(false));
    cartLoad = mine ? mine.heap(3.5, 1.7, 2.4, COL.Gold) : boxMesh(2.8, 0.8, 2, COL.Gold);
    cartLoad.position.y = mine ? 2.6 : 2.3;
    cart.add(cartLoad);
    cart.position.set(DEPOT[0] - 4, 0, DEPOT[2]);
    dynGroup.add(cart);
    target(targetsStatic, cx - w / 2 - 1, 0, cz - d / 2 - 1, cx + w / 2 + 1, h + 5, cz + d / 2 + 1, "work", "Warehouse");
  }

  function buildConveyor(mg, S) {
    // Teppich mit Tunneln (belt3d.js): wird mit mehr Spielern länger
    IM.Belt.build({
      THREE: THREE,
      group: staticGroup,
      Q: Q,
      z: CONV_Z,
      sign: signPlane,
      asset: assetModel,
      solid: function (x0, y0, z0, x1, y1, z1) {
        return solid(S, x0, y0, z0, x1, y1, z1);
      },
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
    var model = assetModel(st.eggs ? "stallEgg" : "stallShop");
    var P = model
      ? function (m, list, x0, y0, z0, x1, y1, z1) {
          solid(list, x0, y0, z0, x1, y1, z1);
        }
      : part;
    [-7.5, 7.5].forEach(function (x) {
      P(mg, S, ox + x - 0.5, 0, oz - 4.1, ox + x + 0.5, 9.4, oz - 3.1, COL.DarkWood);
      P(mg, S, ox + x - 0.5, 0, oz + 3.1, ox + x + 0.5, 11.4, oz + 4.1, COL.DarkWood);
    });
    P(mg, S, ox - 7.5, 0, oz - 3.95, ox + 7.5, 3.4, oz - 3.25, COL.Wood);
    // Rückwand
    P(mg, S, ox - 7.5, 0, oz + 3.4, ox + 7.5, 10.5, oz + 3.9, COL.Wood);
    if (model) {
      model.position.set(ox, 0, oz);
      staticGroup.add(model);
      // Kiste und Fass neben dem Stand
      solid(S, ox + 8.75, 0, oz + 1.55, ox + 10.45, 1.7, oz + 3.25);
      solid(S, ox + 8.9, 0, oz - 1, ox + 10.5, 1.8, oz + 0.6);
      if (st.eggs) buildCounterEggs(ox, oz);
    } else {
      mg.box(ox - 8.1, 3.4, oz - 4.4, ox + 8.1, 3.8, oz - 2.8, 0x9a9aa4);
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
    }
    // Schild
    part(mg, S, ox - 12, 0, oz - 4.1, ox - 11, 4.5, oz - 3.1, COL.DarkWood);
    var sign = signPlane(st.sign, 6.5, 4.2, "#8c603a", "#ffffff");
    sign.position.set(ox - 11.5, 5.6, oz - 4.2);
    sign.rotation.y = Math.PI;
    staticGroup.add(sign);
    // Verkäufer
    var kl = Mdl.lookFor(Mdl.hash(st.keeper), "Common", { name: st.eggs ? "Mia" : "Otto" });
    kl.outfit = "overalls";
    kl.shirt = 0xffffff;
    kl.pants = st.overalls;
    kl.hat = "cap";
    kl.hatColor = st.a;
    if (kl.hairStyle === "spiky" || kl.hairStyle === "mohawk" || kl.hairStyle === "curly") kl.hairStyle = "short";
    kl.face.mouth = "grin";
    var keeper = Mdl.human(kl);
    keeper.position.set(ox, 0, oz);
    keeper.rotation.y = Math.PI;
    dynGroup.add(keeper);
    st.keeperFig = keeper;
    addLabel("wl-sign wl-small", esc(st.keeper), ox, 13.5, oz, 110);
    target(targetsStatic, ox - 8.5, 0, oz - 4.5, ox + 8.5, 12, oz + 4.5, "panel", st.panel);
  }
  /** die sechs Eier auf der Theke: davorstellen und aufmachen */
  var counterEggs = [];
  function buildCounterEggs(ox, oz) {
    counterEggs = [];
    C.Eggs.forEach(function (egg, i) {
      var m = assetModel("ei" + egg.Id);
      if (!m || i > 5) return;
      var x = ox - 6 + i * 2.4;
      m.position.set(x, 5.05, oz - 3.6);
      m.rotation.y = Math.PI;
      m.scale.setScalar(0.94);
      dynGroup.add(m);
      counterEggs.push({ m: m, egg: egg, x: x, z: oz - 3.6, k: 0, s: egg.Id === "Galaxy" ? 0.8 : 0.94 });
      target(targetsStatic, x - 0.95, 3.9, oz - 4.5, x + 0.95, 6.3, oz - 2.7, "egg", i);
    });
  }
  function openCounterEgg(i) {
    var e = counterEggs[i];
    if (!e) return;
    if (eggPoor(e.egg)) U.openPanel("pets");
    else U.ACTIONS.egg(e.egg.Id, "1");
  }
  function eggPoor(egg) {
    var cost = F.eggCost(G.data, egg);
    return egg.Currency === "Gems" ? G.data.Gems < B.toNumber(cost) : B.lt(G.data.Cash, cost);
  }
  function updateCounterEggs(dt) {
    if (!counterEggs.length) return;
    var near = Math.abs(player.p.x - counterEggs[0].x - 6) + Math.abs(player.p.z - counterEggs[0].z) < 130;
    var sel = prompt.cur && prompt.cur.eggNo !== undefined ? prompt.cur.eggNo : -1;
    counterEggs.forEach(function (e, i) {
      e.m.visible = near;
      if (!near) return;
      e.k += ((i === sel ? 1 : 0) - e.k) * Math.min(1, dt * 9);
      var t = clock + i * 1.7;
      // ab und zu ruckelt eins, als ob gleich etwas schlüpft
      var w = Math.max(0, 1 - ((t * 0.9) % 6)) * Math.sin(clock * 34) * 0.13;
      e.m.position.y = 5.05 + e.k * (0.55 + Math.sin(clock * 3) * 0.1);
      e.m.rotation.set(0, Math.PI + e.k * clock * 1.4, w);
      e.m.scale.setScalar(e.s + e.k * 0.22);
    });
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
    var fount = assetModel("fountain");
    var gemY = 16;
    if (fount) {
      fount.position.set(px, 0, pz);
      staticGroup.add(fount);
      // rundes Becken (Radius ~13.3) aus waagrechten Streifen
      for (var zs = -13; zs < 13; zs += 2) {
        var zm = Math.min(Math.abs(zs), Math.abs(zs + 2));
        var hw = Math.sqrt(13.3 * 13.3 - zm * zm);
        solid(S, px - hw, 0, pz + zs, px + hw, 3, pz + zs + 2);
      }
      water = new THREE.Mesh(new THREE.CylinderGeometry(11.7, 11.7, 0.4, 40), IM.Scenery.waterMaterial(0x1f6f9a, 0x5ac8d8));
      water.position.set(px, 3.05, pz);
      staticGroup.add(water);
      gemY = 17.4;
    } else {
      var basin = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.5, 3, 28), lambert(0xd8d0e8));
      basin.position.set(px, 1.5, pz);
      staticGroup.add(basin);
      solid(S, px - 10.5, 0, pz - 10.5, px + 10.5, 3, pz + 10.5);
      water = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 11.8, 0.4, 40), IM.Scenery.waterMaterial(0x1f6f9a, 0x5ac8d8));
      water.position.set(px, 3.05, pz);
      staticGroup.add(water);
      var pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 9, 12), lambert(0xe8e0f8));
      pillar.position.set(px, 7.5, pz);
      staticGroup.add(pillar);
      var bowl = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 3, 1.4, 20), lambert(0xd8d0e8));
      bowl.position.set(px, 11.6, pz);
      staticGroup.add(bowl);
    }
    solid(S, px - 1.6, 0, pz - 1.6, px + 1.6, 12, pz + 1.6);
    // geschliffener Edelstein: flache Facetten, die beim Drehen aufblitzen
    var gemG = new THREE.LatheGeometry([[0, -3.4], [2.5, 0.5], [1.65, 1.75], [0, 1.95]].map(function (v) {
      return new THREE.Vector2(v[0], v[1]);
    }), 8).toNonIndexed();
    gemG.computeVertexNormals();
    gem = new THREE.Mesh(gemG, Q <= 0 ? new THREE.MeshLambertMaterial({ color: 0xff5ad2, emissive: 0x9a1a78, flatShading: true }) : new THREE.MeshStandardMaterial({ color: 0xff5ad2, emissive: 0xc02a98, emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.25, flatShading: true }));
    gemBase = gemY;
    gem.position.set(px, gemY, pz);
    staticGroup.add(gem);
    // großes Schild
    var As = IM.Assets;
    if (As && As.has("plakat")) {
      // Blender: 3D-Buchstaben, Dach, Kristalle (tools/blender_welt.py)
      var pm = As.mats(THREE, Q);
      ["std", "metal", "glow"].forEach(function (pt) {
        var pg = As.geo(THREE, "plakat", pt);
        if (!pg) return;
        var pk = new THREE.Mesh(pg, pm[pt]);
        pk.position.set(px, 0, 160.2);
        pk.castShadow = Q >= 2 && pt !== "glow";
        pk.receiveShadow = Q >= 1 && pt !== "glow";
        staticGroup.add(pk);
      });
      [-20.6, 20.6].forEach(function (dx) {
        solid(S, px + dx - 1.8, 0, 158.4, px + dx + 1.8, 28, 162);
      });
    } else {
      part(mg, S, px - 20, 0, 159.5, px - 18.5, 28, 161, COL.DarkWood);
      part(mg, S, px + 18.5, 0, 159.5, px + 20, 28, 161, COL.DarkWood);
      var sign = signPlane("⛏️ IDLE MINER", 42, 12, "#3c1e9c", "#ffc828");
      sign.position.set(px, 22, 159.4);
      sign.rotation.y = Math.PI;
      staticGroup.add(sign);
      var back = boxMesh(43, 12.6, 0.8, 0x2a1470);
      back.position.set(px, 22, 160.2);
      staticGroup.add(back);
      var sign2 = signPlane("⛏️ IDLE MINER", 42, 12, "#3c1e9c", "#ffc828");
      sign2.position.set(px, 22, 160.7);
      staticGroup.add(sign2);
    }
    // Wimpelketten über dem Gehweg: bunte Masten (Blender), Seile hängen durch, Wimpel flattern
    var MX = [-150, -90, -30, 30, 90, 150];
    var mastAt = [];
    [62, 98].forEach(function (z) {
      MX.forEach(function (x) {
        mastAt.push([x, z]);
        solid(S, x - 0.5, 0, z - 0.5, x + 0.5, 17, z + 0.5);
        if (!hasMast()) mg.box(x - 0.3, 0, z - 0.3, x + 0.3, 17, z + 0.3, 0xe8463c);
      });
    });
    if (hasMast()) {
      var mm = IM.Assets.mats(THREE, Q);
      ["std", "gloss", "metal"].forEach(function (k) {
        var im = new THREE.InstancedMesh(IM.Assets.geo(THREE, "mast", k), mm[k], mastAt.length);
        var m4 = new THREE.Matrix4();
        mastAt.forEach(function (p, n) {
          im.setMatrixAt(n, m4.makeRotationY(n * 1.3).setPosition(p[0], 0, p[1]));
        });
        im.castShadow = Q >= 1;
        im.receiveShadow = Q >= 1;
        im.frustumCulled = false;
        staticGroup.add(im);
      });
    }
    staticGroup.add(pennants(MX, [62, 98]));
  }

  // Landschaft, Himmel, Arena (scenery3d.js)
  var sceneryApi = null;
  function setupScenery() {
    sceneryApi = {
      THREE: THREE,
      scene: scene,
      group: staticGroup,
      Q: Q,
      renderer: renderer,
      time: timeUniform,
      sunDir: sunOffset,
      solid: function (x0, y0, z0, x1, y1, z1, opts) {
        return solid(solidsStatic, x0, y0, z0, x1, y1, z1, opts);
      },
      blocked: function (x, z) {
        return !!(hitAny(x, 0.6, z) || hitAny(x, 3, z));
      },
      layout: {
        pit: { x0: PIT_MIN_X, x1: PIT_MAX_X, z0: PIT_BACK_Z, z1: PIT_FRONT_Z },
        spawn: SPAWN,
        plaza: PLAZA,
        stalls: [SHOP_STALL, EGG_STALL],
        convZ: CONV_Z,
        ladder: [(LADDER_X0 + LADDER_X1) / 2, 0, LADDER_Z],
        wh: WH,
        depot: DEPOT,
      },
    };
    IM.Scenery.setup(sceneryApi);
  }
  function buildScenery() {
    var out = IM.Scenery.build(sceneryApi);
    W.sky = out.sky;
    W.scenery = out;
  }

  function buildStatic() {
    staticGroup = new THREE.Group();
    scene.add(staticGroup);
    var mg = new Merger();
    var neon = new Merger();
    var S = solidsStatic;
    setupScenery();
    buildGround(mg, S);
    buildPit(mg, S);
    buildElevatorStatic(mg);
    buildWarehouse(mg, S);
    buildConveyor(mg, S);
    STALLS.forEach(function (st) {
      buildStall(mg, S, st);
    });
    buildPlaza(mg, S);
    buildScenery();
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
    levelGroup.userData.main = true;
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
    if (mine) buildMineLook();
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

  /** Stelle, an der der Kumpel hackt */
  function digX(i) {
    return 8 + ((i * 37) % 20);
  }
  /** Fels, Holz, Erz und Laternen aller offenen Ebenen als Instanzen */
  function buildMineLook() {
    if (mineFront) {
      W.frontWall.remove(mineFront);
      disposeTree(mineFront);
    }
    mineFront = new THREE.Group();
    W.frontWall.add(mineFront);
    var list = [];
    for (var s = 1; s <= levelInfo.lastSlot; s++) {
      var i = levelInfo.first + s - 1;
      var d = F.shaftDef(i);
      list.push({ i: i, y: -LH * s, rock: parseColor(d.RockColor), ore: parseColor(d.OreColor), rng: rng(i * 7919) });
    }
    var open = Math.max(levelInfo.lastSlot, levelInfo.lockedSlot);
    var lockDef = levelInfo.lockedSlot ? F.shaftDef(levelInfo.lockedIndex) : null;
    var lowest = F.shaftDef(levelInfo.lockedIndex || levelInfo.last || 1);
    mine.buildLevels({
      group: levelGroup,
      front: mineFront,
      pit: PIT_BOX,
      digX: digX,
      list: list,
      locked: lockDef ? { y: -LH * levelInfo.lockedSlot, rock: parseColor(lockDef.RockColor) } : null,
      floorY: open < MAXL ? -LH * (open + 1) + LH - 2 : null,
      floorRock: parseColor(lowest.RockColor),
    });
    var oc = parseColor(F.shaftDef(levelInfo.last || 1).OreColor);
    mine.setHeap(cabinLoad, oc);
    mine.setHeap(depotFill, oc);
  }
  var mineFront = null;

  function buildLevel(mg, neon, S, i, slot, y) {
    var def = F.shaftDef(i);
    var rock = parseColor(def.RockColor);
    var ore = parseColor(def.OreColor);
    if (mine) {
      solid(S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y, PIT_BACK_Z + 12);
      solid(S, LEVEL_MIN_X, y, PIT_BACK_Z + 6, PIT_MAX_X, y + 0.2, PIT_BACK_Z + 12);
      solid(S, LEVEL_MIN_X, y, PIT_BACK_Z, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 1.5);
      [LEVEL_MIN_X + 1, 18, PIT_MAX_X - 1].forEach(function (x) {
        solid(S, x - 0.5, y, PIT_BACK_Z + 10.5, x + 0.5, y + LH - 2, PIT_BACK_Z + 11.5);
      });
      solid(S, 30.9, y, PIT_BACK_Z + 1.5, 35.1, y + 3.2, PIT_BACK_Z + 4.6); // Lore
    } else buildLevelSimple(mg, neon, S, i, y, rock, ore);
    // Schachtlager (Kiste neben dem Aufzug)
    if (mine) mine.crate(levelGroup, -1, y, PIT_BACK_Z + 6, 4, 3, 4);
    else crateParts(mg, -1, y, PIT_BACK_Z + 6, 4, 3, 4);
    solid(S, -3, y, PIT_BACK_Z + 4, 1, y + 3, PIT_BACK_Z + 8);
    var fill = mine ? mine.heap(3.7, 1, 3.7, ore) : boxMesh(3.2, 1, 3.2, ore);
    fill.visible = false;
    levelGroup.add(fill);
    // Kumpel
    var miner = figure({ seed: 1000 + i * 37, miner: true, pickaxe: true });
    miner.position.set(3, y + 0.2, PIT_BACK_Z + 3.4);
    levelGroup.add(miner);
    var key = F.shaftKey(i);
    miners.push({ fig: miner, key: key, y: y + 0.2, index: i, ore: ore });
    // Klickfläche
    target(targetsLevel, LEVEL_MIN_X, y, PIT_BACK_Z, PIT_MAX_X, y + LH - 2, PIT_BACK_Z + 12, "work", key);
    // Beschriftung
    var L = addLabel("wl-st", stationHtml(key), 24, y + LH - 5.5, PIT_BACK_Z + 12.5, 80);
    L.el.style.setProperty("--ac", def.OreColor);
    L.refs = stationRefs(L.el);
    L.refs.title.textContent = "Ebene " + i + " · " + def.Name;
    levelRefs[i] = { label: L, fill: fill, y: y, key: key };
  }

  /** einfacher Aufbau ohne Modelle */
  function buildLevelSimple(mg, neon, S, i, y, rock, ore) {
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
  }

  function buildLocked(mg, S, i, slot, y) {
    var def = F.shaftDef(i);
    if (mine) solid(S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y, PIT_BACK_Z + 12);
    else part(mg, S, LEVEL_MIN_X, y - 2, PIT_BACK_Z, PIT_MAX_X, y, PIT_BACK_Z + 12, parseColor(def.RockColor));
    for (var n = 0; n < 4 && !mine; n++) {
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
    var mutId = F.mutationDef(m.Mutation) ? m.Mutation : null;
    if (br) {
      g = Mdl.brainrot(br.Id, { mutation: mutId });
    } else {
      g = Mdl.human(Mdl.lookFor(lookSeed(m), m.Rarity, { name: m.Name }), { mutation: mutId });
    }
    // Seltenheits-Ring am Boden
    if (F.rarityIndex(m.Rarity) >= F.rarityIndex("Epic")) {
      var ring = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
      ring.material.color.multiplyScalar(1.6);
      ring.userData.disposable = true;
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);
      g.userData.ring = ring;
    }
    var mut = F.mutationDef(m.Mutation);
    g.userData.mutation = mut ? mut.Id : null;
    g.userData.mutColor = mut ? parseColor(mut.Color) : 0;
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
  function lookSeed(m) {
    return m.Look || Mdl.hash(String(m.Id || "") + "|" + String(m.Name || "") + "|" + String(m.Uid || ""));
  }
  var ringGeoCache = null;
  function ringGeo() {
    if (!ringGeoCache) {
      ringGeoCache = new THREE.RingGeometry(2.4, 2.9, 32);
      ringGeoCache.userData.shared = true;
    }
    return ringGeoCache;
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
      var sig = m.Id + "|" + m.Rarity + "|" + (m.Brainrot || "") + "|" + (m.Mutation || "") + "|" + (m.Look || 0) + "|" + spot.y;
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
        var g = managerFigure({ Rarity: e.Rarity, Brainrot: e.Brainrot, Mutation: e.Mutation, Look: e.Look, Name: e.Name, Uid: e.Uid });
        g.rotation.y = Math.PI / 2;
        dynGroup.add(g);
        var L = addLabel("wl-tag", marketTagHtml(e), 0, 0, 0, 75);
        L.el.style.setProperty("--rc", r.Color);
        L.priceEl = L.el.querySelector(".wl-price");
        mf = marketFigs[e.Uid] = { g: g, label: L, entry: e, phase: Math.random() * 6, brainrot: !!F.brainrotDef(e.Brainrot) };
        if (IM.SpawnFx) {
          (function (fig) {
            IM.SpawnFx.arrive(mf, e, now - e.SpawnedAt, function () {
              return { x: fig.position.x, y: 0.3, z: CONV_Z };
            });
          })(((g.position.x = IM.Belt.x(clamp(G.marketProgress(e, now), 0, 1), IM.SpawnFx.tier(e) > 0)), g));
        }
      }
      var p = clamp(G.marketProgress(e, now), 0, 1);
      var x = IM.Belt.x(p, !!mf.fx);
      mf.hold = !!mf.fx && x > IM.Belt.x(p) + 0.05; // seltene posieren erst vor dem Tunnel
      mf.label.el.style.opacity = IM.Belt.out(x) < 1 ? IM.Belt.out(x).toFixed(2) : "";
      mf.g.position.set(x, 0.3, CONV_Z);
      mf.g.visible = !W.hideMarket;
      if (mf.fx) {
        IM.SpawnFx.pose(mf, clamp(clock - (mf.fxAt === undefined ? clock : mf.fxAt), 0, 0.1));
        mf.fxAt = clock;
      }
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
      dynGroup.remove(s.g);
    });
    petSprites = [];
    eq.forEach(function (p, i) {
      if (!F.petDef(p.Pet)) return;
      var g = IM.Pets3D.make(p.Pet);
      g.scale.setScalar(1.12);
      g.position.copy(player.p);
      if (Q >= 2)
        g.traverse(function (o) {
          if (o.isMesh) o.castShadow = o.userData.mat !== "glow";
        });
      dynGroup.add(g);
      petSprites.push({ g: g, vx: 0, vz: 0, gy: player.p.y, ct: i * 0.05, sp: 0, face: player.face, joy: 0, tier: F.petDef(p.Pet).Tier || 0 });
    });
  }
  /** Pets freuen sich (Sekunden) */
  W.petsJoy = function (sec) {
    petSprites.forEach(function (s, i) {
      s.joy = sec + i * 0.12;
    });
  };
  // Boden unter einem Punkt (Pets stehen auf Stegen, Treppen, Plattformen)
  function groundAt(x, y, z) {
    var Z = IM.Zones && IM.Zones.cur;
    var best = Z ? Z.floor(x, z) : y > -1.5 ? 0 : -999;
    solidLists().forEach(function (L) {
      for (var i = 0; i < L.length; i++) {
        var s = L[i];
        if (s.noRay || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
        if (s.y1 <= y + 1.6 && s.y1 > best) best = s.y1;
      }
    });
    return best < y - 12 ? y : best;
  }
  W.groundAt = groundAt;
  function updatePets(dt) {
    var n = petSprites.length;
    if (!n) return;
    var hide = !!(W.mineView || W.cine || (IM.Play && IM.Play.mode && IM.Play.mode()));
    var stand = player.speed < 0.05;
    for (var k = 0; k < n; k++) {
      var s = petSprites[k];
      var g = s.g;
      g.visible = !hide;
      if (hide) continue;
      var row = Math.floor(k / 4);
      var inRow = Math.min(4, n - row * 4);
      var ang = player.face + Math.PI + ((k % 4) - (inRow - 1) / 2) * 0.72;
      var rad = 4.6 + row * 2.8;
      var tx = player.p.x + Math.sin(ang) * rad;
      var tz = player.p.z + Math.cos(ang) * rad;
      var dx = tx - g.position.x;
      var dz = tz - g.position.z;
      var d = Math.hypot(dx, dz);
      if (d > 45 || Math.abs(g.position.y - player.p.y) > 25) {
        g.position.set(tx, player.p.y, tz);
        s.gy = player.p.y;
        d = 0;
      }
      // im Stehen nicht dauernd nachrücken
      var want = d < (stand ? 1.4 : 0.25) ? 0 : Math.min(30, d * 5);
      s.sp += (want - s.sp) * Math.min(1, dt * 9);
      if (d > 0.01 && s.sp > 0.05) {
        var st = Math.min(d, s.sp * dt);
        g.position.x += (dx / d) * st;
        g.position.z += (dz / d) * st;
      }
      var wf = s.sp > 1.2 ? Math.atan2(dx, dz) : Math.atan2(player.p.x - g.position.x, player.p.z - g.position.z);
      var df = wf - g.rotation.y;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      g.rotation.y += df * Math.min(1, dt * (s.sp > 1.2 ? 12 : 4));
      s.ct -= dt;
      if (s.ct < 0) {
        s.ct = 0.12;
        s.gy = groundAt(g.position.x, player.p.y, g.position.z);
      }
      // fliegt man selbst (Gleiter, Kanone), schweben sie mit
      var ty = !player.onGround && player.p.y - s.gy > 5 ? player.p.y - 0.5 : s.gy;
      g.position.y += (ty - g.position.y) * Math.min(1, dt * 11);
      s.joy = Math.max(0, s.joy - dt);
      IM.Pets3D.anim(g, clock, s.sp / 15, dt, s.joy > 0);
      // goldene und Regenbogen-Pets glitzern
      if (s.tier && IM.Play && IM.Play.sparkle && Math.random() < dt * (s.tier > 1 ? 5 : 2)) IM.Play.sparkle(1, g.position.x + (Math.random() - 0.5) * 2, g.position.y + 1 + Math.random() * 2, g.position.z + (Math.random() - 0.5) * 2, s.tier > 1 ? [0.5 + Math.random() / 2, 0.5 + Math.random() / 2, 1] : [1, 0.85, 0.4], 0.8, 1.6);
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
      var x1 = digX(m.index);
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
      animFigure(m.fig, walking || dig ? clock * (dig ? 9 : 10) : clock + m.index, walking || dig ? 1 : 0, dig);
      // Gesteinsbrocken beim Hacken
      if (dig) {
        var sw = Math.sin(clock * 9 * 1.6);
        if (sw < -0.8 && !m.hit) {
          m.hit = true;
          emitParticles("chip", x + 0.5, m.y + 1.2, PIT_BACK_Z + 1.6, 4, { color: m.ore, speed: 6, up: 5, life: 0.7, size: 0.32 });
        } else if (sw > 0) m.hit = false;
      }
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
      gem.position.y = gemBase + Math.sin(clock * 1.5) * 0.6;
    }
    if (cloudGroup) cloudGroup.position.x = ((clock * 2) % 200) - 100;
    // Laufband-Figuren
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      mf.phase += dt * 7;
      if (mf.hold) animFigure(mf.g, clock * 3, 0, false, "cheer");
      else animFigure(mf.g, mf.phase, 1, false);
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
    var Z = IM.Zones && IM.Zones.cur;
    if (Z) {
      Z.toSpawn(player);
      return;
    }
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
    var lists = solidLists();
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
  function walkingSlow() {
    return !!(input.keys.ShiftLeft || input.keys.ShiftRight) !== input.slowToggle;
  }
  function wantsJump() {
    return !!(input.keys.Space || input.jumpHeld);
  }

  // Figur verändern (Admin): Tempo, Sprung, Schwerkraft, Größe
  W.tune = { speed: 1, jump: 1, grav: 1, size: 1, fly: false, frozen: 0 };
  W.player = player;
  function stepPlayer(dt) {
    var P = player.p;
    var V = player.v;
    var TU = W.tune;
    var frozen = TU.frozen > Date.now();
    var mvIn = W.mineView || W.cine || frozen ? { f: 0, s: 0 } : readMove();
    var speed = WALK * (walkingSlow() ? SLOW_MULT : RUN_MULT) * TU.speed;
    var Pl = IM.Play;
    if (Pl && Pl.takeover(dt)) return;
    if (Pl) speed *= Pl.speed();
    if (IM.Brawl) {
      speed *= IM.Brawl.speed();
      if (IM.Brawl.locked()) frozen = true;
    }
    var Zn = IM.Zones && IM.Zones.cur;
    if (Zn) speed *= Zn.drag(P);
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
      var vy = mvIn.f * CLIMB * (walkingSlow() ? 0.8 : 1.5);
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
    // kurz nach der Kante darf man noch springen
    player.airT = player.onGround ? 0 : (player.airT || 0) + dt;
    if (wantsJump() && (player.onGround || (player.airT < 0.1 && V.y <= 0)) && !W.mineView && !frozen) {
      V.y = JUMP * TU.jump;
      player.onGround = false;
      player.airT = 1;
      input.jumpLatch = true;
    }
    if (Pl && !W.mineView) Pl.air(dt, wantsJump() && !input.jumpLatch, wantsJump());
    if (wantsJump() && !player.onGround) input.jumpLatch = true;
    if (!wantsJump()) input.jumpLatch = false;
    if (TU.fly) V.y += ((wantsJump() ? 30 : walkingSlow() ? -26 : 0) - V.y) * Math.min(1, dt * 8);
    else V.y -= GRAV * TU.grav * dt;
    if (V.y < -120) V.y = -120;
    var dist = Math.sqrt(V.x * V.x + V.y * V.y + V.z * V.z) * dt;
    var n = clamp(Math.ceil(dist / 0.45), 1, 24);
    var h = dt / n;
    // Ein Teilschritt mit Bodenkontakt reicht (sonst geht Springen beim Rennen nicht)
    var touch = false;
    var fallV = -V.y;
    var wasG = player.airT === 0;
    for (var k = 0; k < n; k++) {
      var ox = P.x;
      var oz = P.z;
      moveAxis(0, V.x * h);
      moveAxis(2, V.z * h);
      if (Zn) Zn.walk(P, ox, oz);
      player.onGround = false;
      moveAxis(1, V.y * h);
      if (Zn) Zn.land(P, V, player, wasG);
      touch = touch || player.onGround;
    }
    player.onGround = touch;
    if (Pl && touch && !wasG) Pl.land(fallV);
    var hs = Math.sqrt(wx * wx + wz * wz);
    if (hs > 0.5 && !(IM.Brawl && IM.Brawl.me.atk)) {
      var want = Math.atan2(wx, wz);
      var diff = want - player.face;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.face += diff * Math.min(1, dt * 12);
    }
    player.speed = Math.sqrt(V.x * V.x + V.z * V.z) / WALK;
    if (P.y < PIT_BOTTOM - 30 && !(Zn && Zn.deep)) respawn(true);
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
    if (W.mineView || fightOn()) return null;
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
      // Wer angetippt wurde, bleibt gewählt, auch wenn ein anderer näher vorbeiläuft
      if (prompt.holding && prompt.cur && prompt.cur.id === "mk" + uid && dd < PROMPT_DIST + 10) dd = -9;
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
        var no = st.eggs && counterEggs.length ? Math.round((P.x - st.pos[0] + 6) / 2.4) : -1;
        if (no >= 0 && no < counterEggs.length && P.z < st.pos[2] - 3) {
          var ce = counterEggs[no];
          var cost = F.eggCost(d, ce.egg);
          best = {
            id: "egg" + no, eggNo: no, object: ce.egg.Icon + " " + ce.egg.Name, hold: 0.25, poor: eggPoor(ce.egg),
            action: "Öffnen " + (ce.egg.Currency === "Gems" ? "💎 " + U.h.fmt(cost) : U.h.money(cost)),
            x: ce.x, y: 7.4, z: ce.z,
            run: function () { openCounterEgg(no); },
          };
          return;
        }
        best = { id: "st" + st.panel, action: st.prompt, object: st.keeper, hold: 0, x: st.pos[0], y: 6.5, z: st.pos[2] - 4.4, run: function () { U.openPanel(st.panel); } };
      }
    });
    // weitere Prompts (z. B. Kampfmeister an der Arena)
    if (W.extraPrompt) {
      var xp = W.extraPrompt(P);
      if (xp && xp.d < bestD) {
        bestD = xp.d;
        best = xp;
      }
    }
    var mp = IM.Meteor && IM.Meteor.prompt(P);
    if (mp && mp.d < bestD) {
      bestD = mp.d;
      best = mp;
    }
    var zp = IM.Zones && IM.Zones.prompt ? IM.Zones.prompt(P) : null;
    if (zp && (zp.d === undefined || zp.d < bestD)) {
      bestD = zp.d || 0;
      best = zp;
    }
    var plp = IM.Play && IM.Play.ready() ? IM.Play.prompt(P) : null;
    if (plp && plp.none) return null;
    if (plp && (plp.d === undefined || plp.d < bestD)) {
      bestD = plp.d || 0;
      best = plp;
    }
    if (IM.Play && IM.Play.mode()) return best;
    if (chestNear()) {
      var ck = IM.Progress.chestKind(G.chest.Kind);
      best = { id: "chest" + G.chest.Uid, action: "Öffnen", object: "🎁 " + (ck ? ck.Name : "Truhe"), hold: 0.5, x: chestObj.x, y: 5, z: chestObj.z, run: function () { U.ACTIONS.chest(); } };
    }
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

  var hadPrompt = false;
  function renderPrompt(dt) {
    var p = findPrompt();
    if (!!p !== hadPrompt) {
      hadPrompt = !!p;
      doc.body.classList.toggle("haspp", hadPrompt);
    }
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
      promptEl.classList.toggle("hot", !!p.hot);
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
    if (!U.touch) {
      var pos = placePrompt(x, y, w, h);
      x = pos.x;
      y = pos.y;
    }
    // mit Fingern sitzt der Knopf fest am Daumen (touch.css)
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
  var AVOID_IDS = ["hud", "sidebar", "actions", "joy", "jumpBtn", "slowBtn", "mineViewUi"];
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
  var fovNow = 0;
  function setFov(f) {
    if (Math.abs(f - fovNow) < 0.01 && Math.abs(camera.fov - f) < 0.01) return;
    fovNow = f;
    camera.fov = f;
    camera.updateProjectionMatrix();
  }
  function setNear(n) {
    if (camera.near === n) return;
    camera.near = n;
    camera.updateProjectionMatrix();
  }
  // Szenen (cinema.js) dürfen die Kamera übernehmen
  W.cine = null;
  function updateCamera(dt) {
    if (IM.Trees && IM.Trees.uSee) IM.Trees.uSee.value = 0;
    if (W.cine && W.cine.cam) {
      camera.up.set(0, 1, 0);
      setNear(0.3);
      if (W.cine.cam(camera, dt, setFov, baseFov()) !== false) return;
    }
    cam.kick = (cam.kick || 0) * Math.exp(-dt * 7);
    if (Math.abs(cam.kick) < 0.05) cam.kick = 0;
    if (IM.Play && IM.Play.mode() && !fightOn() && IM.Play.camera(camera, dt, setFov, baseFov())) return;
    setFov(baseFov() + cam.kick + (cam.run || 0));
    setNear(W.mineView ? 19.2 : 0.3);
    if (W.mineView) {
      var lim = mvLimits();
      mv.target = clamp(mv.target, lim.min, lim.max);
      mv.y += (mv.target - mv.y) * (1 - Math.exp(-dt * 8));
      camera.position.set(14, mv.y, 6);
      camera.lookAt(14, mv.y - 4, -40);
      return;
    }
    camTarget.set(player.p.x, player.p.y + 4.6, player.p.z);
    if (cam.shake > 0) {
      cam.shake = Math.max(0, cam.shake - dt * 2.2);
      var sh = cam.shake * cam.shake * 1.4;
      camTarget.x += (Math.random() - 0.5) * sh;
      camTarget.y += (Math.random() - 0.5) * sh;
      camTarget.z += (Math.random() - 0.5) * sh;
    }
    // cam.up 0..1: Blick in den Himmel (Feuerwerk), ohne die eigene Einstellung zu ändern
    var up = cam.up || 0;
    var pitch = cam.pitch + (Math.min(cam.pitch, 0.1) - cam.pitch) * up;
    var cp = Math.cos(pitch);
    camDir.set(Math.sin(cam.yaw) * cp, Math.sin(pitch), Math.cos(cam.yaw) * cp);
    var hit = rayBlock(camTarget, camDir, cam.dist + 1);
    var want = Math.max(2, Math.min(cam.dist + (Math.min(cam.dist, 11) - cam.dist) * up, hit - 0.8));
    if (want < cam.d) cam.d = want;
    else cam.d += (want - cam.d) * Math.min(1, dt * 4);
    camera.position.copy(camTarget).addScaledVector(camDir, cam.d);
    if (W.camLimit) W.camLimit(camera.position, camTarget);
    if (IM.Zones && IM.Zones.cur) IM.Zones.cur.camera(camera.position);
    camTarget.y += up * cam.d * 0.52;
    camera.lookAt(camTarget);
    if (IM.Trees && IM.Trees.uSee) IM.Trees.uSee.value = camera.position.distanceTo(camTarget);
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
    if (!t) {
      // Klick mit der Maus (M1): zuschlagen
      if (!U.touch && IM.Brawl) IM.Brawl.punch();
      return;
    }
    if (t.kind === "work") U.ACTIONS.work(t.arg);
    else if (t.kind === "unlock") U.ACTIONS.unlock();
    else if (t.kind === "panel") U.openPanel(t.arg);
    else if (t.kind === "egg") {
      if (Math.abs(player.p.x - counterEggs[t.arg].x) + Math.abs(player.p.z - counterEggs[t.arg].z) < 26) openCounterEgg(t.arg);
      else U.openPanel("pets");
    }
    else if (t.kind === "chest") U.ACTIONS.chest();
    U.afterAction();
  }
  W.pickAt = pickAt;

  // ------------------------------------------------------------------
  // Eingaben
  // ------------------------------------------------------------------
  var ptrs = {};
  var thumbs = {}; // Finger, die gerade den Joystick führen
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
    if (W.cine && W.cine.block) {
      if (code === "Space" || code.indexOf("Arrow") === 0) e.preventDefault();
      return;
    }
    if (fightOn()) {
      if (W.combatHook.key(e, true)) {
        e.preventDefault();
        return;
      }
    }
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
    if (fightOn()) W.combatHook.key(e, false);
    if (MOVE_CODES[e.code]) input.keys[e.code] = false;
    if (e.code === "KeyE") promptRelease();
  }

  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    if (e.pointerType === "touch") U.setTouch(true);
    if (W.cine && W.cine.block) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* egal */
    }
    if (e.pointerType === "touch" && W.thumb && W.thumb.zone(e.clientX, e.clientY) && W.thumb.down(e)) {
      thumbs[e.pointerId] = { sx: e.clientX, sy: e.clientY, moved: false, t: Date.now() };
      e.preventDefault();
      return;
    }
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, t: Date.now(), button: e.button };
    // Kampf: Maus-Klick = Schlag (sofort beim Drücken, Halten = Kombo)
    if (fightOn() && e.pointerType === "mouse" && e.button === 0) W.combatHook.pointer(true);
    // M1 beim Herumlaufen: ist ein Gegner nah, zählt schon das Drücken
    else if (!fightOn() && e.pointerType === "mouse" && e.button === 0 && IM.Brawl && IM.Brawl.near(13) && !pickAt(e.clientX, e.clientY)) ptrs[e.pointerId].hit = IM.Brawl.punch();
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
    var th = thumbs[e.pointerId];
    if (th) {
      if (Math.abs(e.clientX - th.sx) + Math.abs(e.clientY - th.sy) > 12) th.moved = true;
      W.thumb.move(e);
      return;
    }
    var p = ptrs[e.pointerId];
    if (!p) {
      if (e.pointerType === "mouse" && Date.now() - hoverAt > 90 && !fightOn()) {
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
    cam.dragAt = Date.now();
    if (fightOn() && p.button === 0 && e.pointerType === "mouse") W.combatHook.pointer(false);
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
    var th = thumbs[e.pointerId];
    if (th) {
      delete thumbs[e.pointerId];
      W.thumb.up(e);
      // nur kurz angetippt: zählt als Antippen der Welt
      if (e.type === "pointerup" && !th.moved && Date.now() - th.t < 280) {
        if (fightOn()) W.combatHook.tap();
        else clickWorld(e.clientX, e.clientY);
      }
      return;
    }
    var p = ptrs[e.pointerId];
    if (!p) return;
    delete ptrs[e.pointerId];
    ptrCount = Object.keys(ptrs).length;
    if (ptrCount < 2) pinchDist = 0;
    if (fightOn()) {
      if (e.pointerType === "mouse") W.combatHook.pointer(false);
      else if (e.type === "pointerup" && !p.moved && Date.now() - p.t < 400) W.combatHook.tap();
      return;
    }
    if (e.type === "pointerup" && !p.moved && !p.hit && p.button === 0 && Date.now() - p.t < 700) {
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
    var joyAt = 0;
    var center = { x: 0, y: 0 };
    var home = { x: 0, y: 0 }; // Ruheplatz (Mitte)
    var RAD = 50;
    function setKnob(dx, dy) {
      knob.style.transform = dx || dy ? "translate(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px)" : "";
    }
    function placeJoy() {
      joy.style.transform = "translate(" + (center.x - home.x).toFixed(1) + "px," + (center.y - home.y).toFixed(1) + "px)";
    }
    function joyMove(e) {
      var dx = e.clientX - center.x;
      var dy = e.clientY - center.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > RAD) {
        // Joystick rutscht mit dem Daumen mit: umdrehen geht sofort, man
        // muss nie weit wischen
        var over = len - RAD * 1.25;
        if (over > 0) {
          center.x += (dx / len) * over;
          center.y += (dy / len) * over;
          placeJoy();
        }
        dx = (dx / len) * RAD;
        dy = (dy / len) * RAD;
      }
      setKnob(dx, dy);
      var k = Math.min(1, len / RAD);
      if (k < 0.12) dx = dy = 0;
      input.jx = dx / RAD;
      input.jy = -dy / RAD;
    }
    /** Joystick mit diesem Finger beginnen; float = genau dort, wo der Daumen liegt */
    function joyStart(e, float) {
      // ein zweiter Finger übernimmt den Joystick nicht
      if (joyId !== null && e.pointerId !== joyId && Date.now() - joyAt < 400) return false;
      joyId = e.pointerId;
      joyAt = Date.now();
      joy.style.transform = "";
      joy.classList.add("on");
      var r = joy.getBoundingClientRect();
      var cs = root.getComputedStyle(joy);
      var w = parseFloat(cs.width) || r.width;
      home.x = parseFloat(cs.left) + w / 2;
      home.y = root.innerHeight - parseFloat(cs.bottom) - w / 2;
      var host = joy.parentNode.getBoundingClientRect();
      home.x += host.left;
      home.y = host.bottom - parseFloat(cs.bottom) - w / 2;
      RAD = w * 0.4;
      if (float) {
        center.x = e.clientX;
        center.y = e.clientY;
      } else {
        center.x = home.x;
        center.y = home.y;
      }
      placeJoy();
      joyMove(e);
      return true;
    }
    joy.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      U.setTouch(true);
      if (!joyStart(e, false)) return;
      try {
        joy.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
    });
    joy.addEventListener("pointermove", function (e) {
      if (e.pointerId !== joyId) return;
      joyAt = Date.now();
      joyMove(e);
    });
    var joyEnd = function (e) {
      if (e.pointerId !== joyId) return;
      joyId = null;
      input.jx = 0;
      input.jy = 0;
      setKnob(0, 0);
      joy.classList.remove("on");
      joy.style.transform = "";
    };
    joy.addEventListener("pointerup", joyEnd);
    joy.addEventListener("pointercancel", joyEnd);
    joy.addEventListener("lostpointercapture", joyEnd);
    // Linke untere Ecke des Bildes: dort entsteht der Joystick unter dem Daumen
    W.thumb = {
      zone: function (x, y) {
        if (W.mineView || (IM.Touch && IM.Touch.opts && IM.Touch.opts.float === 0)) return false;
        return x < root.innerWidth * 0.4 && y > root.innerHeight * 0.34;
      },
      down: function (e) {
        return joyId === null && joyStart(e, true);
      },
      move: function (e) {
        if (e.pointerId !== joyId) return;
        joyAt = Date.now();
        joyMove(e);
      },
      up: function (e) {
        joyEnd(e);
      },
      busy: function () {
        return joyId !== null;
      },
    };

    var jump = $("jumpBtn");
    var jumpId = null;
    var jumpAt = 0;
    jump.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      jumpId = e.pointerId;
      jumpAt = Date.now();
      input.jumpHeld = true;
      try {
        jump.setPointerCapture(e.pointerId);
      } catch (err) {
        /* egal */
      }
    });
    var jumpEnd = function (e) {
      if (jumpId === null || (e && e.pointerId !== jumpId)) return;
      jumpId = null;
      // ganz kurzes Tippen zählt auch: mindestens ein paar Bilder lang halten
      root.setTimeout(function () {
        if (jumpId === null) input.jumpHeld = false;
      }, Math.max(0, 110 - (Date.now() - jumpAt)));
    };
    jump.addEventListener("pointerup", jumpEnd);
    jump.addEventListener("pointercancel", jumpEnd);
    jump.addEventListener("lostpointercapture", jumpEnd);

    var slow = $("slowBtn");
    slow.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      input.slowToggle = !input.slowToggle;
      slow.classList.toggle("on", input.slowToggle);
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
    // alle Finger weg: Joystick, Sprung und Kamera loslassen
    if (IM.Touch) {
      IM.Touch.onAllUp = function () {
        if (joyId !== null) joyEnd({ pointerId: joyId });
        jumpEnd();
        root.setTimeout(function () {
          if (IM.Touch.count) return;
          ptrs = {};
          thumbs = {};
          ptrCount = 0;
          pinchDist = 0;
        }, 60);
      };
    }
  }

  function clearInput() {
    input.keys = {};
    input.jumpHeld = false;
    input.jx = 0;
    input.jy = 0;
    var knob = $("joyKnob");
    if (knob) knob.style.transform = "";
    var jy = $("joy");
    if (jy) {
      jy.style.transform = "";
      jy.classList.remove("on");
    }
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
  function baseFov() {
    return sizeW > 0 && sizeH > 0 && sizeW / sizeH < 0.8 ? 78 : 70;
  }
  function resize() {
    if (!renderer) return;
    var host = $("world3d");
    var w = Math.max(1, host.clientWidth);
    var h = Math.max(1, host.clientHeight);
    sizeW = host.clientWidth;
    sizeH = host.clientHeight;
    // mehr Pixel auf starken Geräten: Obergrenze je Stufe + Pixel-Budget
    var cap = [1, 1.5, 2, 2.5][Q];
    var budget = [1.1e6, 2.2e6, 3.6e6, 5.2e6][Q];
    var dpr = Math.min(root.devicePixelRatio || 1, cap, Math.max(1, Math.sqrt(budget / Math.max(1, w * h)))) * resK;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    sizePost(w, h);
    camera.aspect = w / h;
    camera.fov = baseFov();
    camera.updateProjectionMatrix();
  }

  /** Start: baut alles in einem Rutsch. main.js nimmt lieber W.initSteps (Ladebalken) */
  W.init = function () {
    if (!W.begin()) return false;
    W.initSteps.forEach(function (f) {
      f();
    });
    return true;
  };
  W.begin = function () {
    THREE = root.THREE;
    // Ohne Nachbearbeitung (niedrige Stufen): Farben direkt im Material kräftiger machen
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
      Q = detectQuality();
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: Q < 2 || !root.WebGL2RenderingContext, powerPreference: "high-performance" });
    } catch (e) {
      if (root.console) root.console.warn("WebGL nicht verfügbar", e);
      renderer = null;
      return false;
    }
    // Fehlerprüfung zwingt den Browser, auf jeden Shader einzeln zu warten
    renderer.debug.checkShaderErrors = /[?&]shaderlog\b/.test(root.location.search);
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

    if (IM.Sky) IM.Sky.patchEnv(THREE);
    // ohne Nachbearbeitung (niedrige Stufen): gleicher Farbton wie post.final, direkt im Material
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
      /vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/,
      "vec3 CustomToneMapping( vec3 color ) { vec3 c = color * toneMappingExposure * 0.6; c = clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14), 0.0, 1.0);" +
        "float l = dot(c, vec3(0.299, 0.587, 0.114)); c = max(mix(vec3(l), c, 1.2), vec3(0.0));" +
        "return clamp(mix(c, c * c * (3.0 - 2.0 * c), 0.28), 0.0, 1.0); }"
    );
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    if (IM.Tex) IM.Tex.init(THREE, Q, renderer);
    Mdl = IM.Models;
    Mdl.init(THREE, Q);
    worldMat = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : makeWorldMaterial();
    Mdl.mats.world = worldMat;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = Q >= 1;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9cc8f5);
    scene.fog = new THREE.Fog(0xd4e2f2, 240, 700);
    camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1600);
    Mdl.cam = camera;
    hemiLight = new THREE.HemisphereLight(0xcfe2ff, 0x4a5a32, 0.6);
    scene.add(hemiLight);
    sunLight = new THREE.DirectionalLight(0xfff0dc, 2.1);
    sunOffset = new THREE.Vector3(120, 105, 75);
    sunLight.position.copy(sunOffset);
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.35;
    scene.add(sunLight);
    sunLight.target.userData.keep = true;
    scene.add(sunLight.target);
    if (Q >= 1) {
      buildEnvironment();
      if (envTex) Mdl.setEnv(envTex);
    } else {
      ambLight = new THREE.AmbientLight(0x8090a0, 0.5);
      scene.add(ambLight);
    }

    dynGroup = new THREE.Group();
    dynGroup.userData.keep = true;
    scene.add(dynGroup);
    player.p = new THREE.Vector3(SPAWN[0], 0.1, SPAWN[2]);
    player.v = new THREE.Vector3();

    return true;
  };
  function initPlayer() {
    player.model = Mdl.human(Mdl.lookFor(Mdl.hash("player"), null, { player: true }), { hi: true });
    player.lookSeed = -1;
    dynGroup.add(player.model);
    var shadow = new THREE.Mesh(discGeo(), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(0.6, 0.6, 0.6);
    dynGroup.add(shadow);
    player.shadow = shadow;
  }
  function initLight() {
    if (IM.Sky) initSky();
    setupParticles();
    buildGuide();
    applyQuality();
  }
  function initInput() {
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
  }
  // Alle Shader auf einmal anstoßen und warten, bis die Grafikkarte sie nebenbei übersetzt hat
  // (sonst steht das erste Bild sekundenlang). Gibt true zurück, solange noch etwas fehlt.
  var comp = null;
  function initShaders() {
    if (!comp) {
      var gl = renderer.getContext();
      comp = { gl: gl, ext: gl.getExtension("KHR_parallel_shader_compile"), t: Date.now() };
      scene.updateMatrixWorld();
      // genau wie beim echten Bild: gleiches Ziel (sonst andere Shader), nur was sichtbar ist
      if (post) renderer.setRenderTarget(post.scene);
      scene.traverse = scene.traverseVisible;
      renderer.compile(scene, camera);
      delete scene.traverse;
      renderer.setRenderTarget(null);
      return !!comp.ext;
    }
    if (!comp.ext || Date.now() - comp.t > 12000) return false;
    var l = renderer.info.programs;
    for (var i = 0; i < l.length; i++) if (!comp.gl.getProgramParameter(l[i].program, comp.ext.COMPLETION_STATUS_KHR)) return true;
    return false;
  }
  var extrasBroken = false;
  function extra(fn) {
    return function () {
      if (extrasBroken || !IM.Fight || !IM.Fight.onWorldReady) return;
      try {
        fn();
      } catch (err) {
        extrasBroken = true;
        if (root.console) root.console.error(err);
      }
    };
  }
  W.initSteps = [
    function () {
      buildSky();
    },
    function () {
      buildStatic();
    },
    initPlayer,
    function () {
      buildGrass();
    },
    initLight,
    initInput,
    extra(function () {
      IM.Fight.onWorldReady();
    }),
    extra(function () {
      if (IM.Play) IM.Play.onWorldReady();
    }),
    extra(function () {
      if (IM.Zones) IM.Zones.init(W.internals());
    }),
    extra(function () {
      if (IM.Brawl) IM.Brawl.init();
    }),
    initShaders,
  ];

  // ==================================================================
  // GRAFIK: Qualitätsstufen, Umgebungslicht, Schatten, Bloom, Gras,
  // Wolken, Partikel, Schatztruhe, Anleitungs-Pfeil, Porträts
  // ==================================================================
  var QUALITY_KEY = "IdleMiner_Quality";
  var QUALITY_NAMES = ["Niedrig", "Mittel", "Hoch", "Ultra"];
  W.QUALITY_NAMES = QUALITY_NAMES;
  var qualityAuto = true;
  var sunLight = null;
  var hemiLight = null;
  var ambLight = null;
  var envTex = null;
  var post = null;
  var grassMesh = null;
  var grassMat = null;
  var worldMat = null;
  var timeUniform = { value: 0 };

  function detectQuality() {
    var stored = null;
    try {
      stored = root.localStorage.getItem(QUALITY_KEY);
    } catch (e) {
      stored = null;
    }
    if (stored !== null && stored !== "" && !isNaN(parseInt(stored, 10))) {
      qualityAuto = false;
      return clamp(parseInt(stored, 10), 0, 3);
    }
    qualityAuto = true;
    var touch = (root.navigator && root.navigator.maxTouchPoints > 0) || (root.matchMedia && root.matchMedia("(pointer: coarse)").matches);
    var big = Math.min(root.screen ? root.screen.width : 800, root.screen ? root.screen.height : 600) >= 700;
    if (touch) return big ? 2 : 1;
    return 3;
  }

  // Detail-Rauschen auf allen Welt-Oberflächen (wirkt wie Textur, ohne Bilder)
  function makeWorldMaterial() {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vWP;\n" +
            "float h31(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n" +
            "float vn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);" +
            "return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y)," +
            "mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}\n"
        )
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" +
            "float nA = vn(vWP*0.35);\nfloat nB = vn(vWP*1.6);\nfloat nC = vn(vWP*6.5);\n" +
            "diffuseColor.rgb *= 0.8 + 0.22*nA + 0.16*nB + 0.08*nC;\n"
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - 0.18*vn(vWP*2.3) - 0.3*uWet, 0.2, 1.0);");
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uWet = IM.Sky.uWet;
      sh.vertexShader = sh.vertexShader.replace("varying vec3 vWP;", "varying vec3 vWP;\nvarying float vUp;").replace("vWP = (", "vUp = normal.y;\nvWP = (");
      sh.fragmentShader = sh.fragmentShader
        .replace("varying vec3 vWP;", "varying vec3 vWP;\nvarying float vUp;\nuniform float uSnow;\nuniform float uWet;")
        .replace("diffuseColor.rgb *= 0.8 +", "diffuseColor.rgb *= 1.0 - 0.22*uWet*step(-1.0, vWP.y);\nif (uSnow > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40,0.47,0.59), smoothstep(0.45, 0.8, vUp + (nB-0.5)*0.3) * smoothstep(1.0-uSnow, 1.25-uSnow, nA*0.6+nB*0.5) * step(-1.2, vWP.y));\ndiffuseColor.rgb *= 0.8 +");
    };
    m.customProgramCacheKey = function () {
      return "worldNoise2";
    };
    return IM.Tex ? IM.Tex.wrap(m) : m;
  }

  function buildEnvironment() {
    // Umgebungslicht aus einem kleinen Himmel (für Reflexionen und weiches Licht)
    var envScene = new THREE.Scene();
    var g = new THREE.SphereGeometry(50, 24, 12);
    var cols = [];
    var top = new THREE.Color(0x5b8fe8);
    var mid = new THREE.Color(0xcfe4ff);
    var low = new THREE.Color(0x8a7c66);
    var c = new THREE.Color();
    var pos = g.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 50;
      if (y > 0) c.copy(mid).lerp(top, Math.min(1, y * 1.4));
      else c.copy(mid).lerp(low, Math.min(1, -y * 4));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    envScene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    var sunBall = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    sunBall.material.color.setRGB(20, 18, 14);
    sunBall.position.set(22, 36, 14);
    envScene.add(sunBall);
    try {
      var pm = new THREE.PMREMGenerator(renderer);
      envTex = pm.fromScene(envScene, 0.02).texture;
      pm.dispose();
      scene.environment = envTex;
    } catch (e) {
      envTex = null;
    }
  }

  // ---- Bloom / Kino-Look (eigene kleine Nachbearbeitung) ----
  var QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  function postMat(fs, uniforms) {
    return new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms: uniforms, depthTest: false, depthWrite: false });
  }
  function setupPost() {
    var gl2 = renderer.capabilities.isWebGL2;
    var ext = renderer.extensions;
    var hdr = gl2 && (ext.has("EXT_color_buffer_float") || ext.has("EXT_color_buffer_half_float"));
    var type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    var opt = { type: type, depthBuffer: false };
    post = {
      hdr: hdr,
      scene: new THREE.WebGLRenderTarget(4, 4, { type: type, samples: gl2 ? 4 : 0 }),
      a: new THREE.WebGLRenderTarget(4, 4, opt),
      b: new THREE.WebGLRenderTarget(4, 4, opt),
      c: new THREE.WebGLRenderTarget(4, 4, opt),
      d: new THREE.WebGLRenderTarget(4, 4, opt),
      g: new THREE.WebGLRenderTarget(4, 4, opt),
      cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      quad: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
      qs: new THREE.Scene(),
    };
    post.qs.add(post.quad);
    post.quad.frustumCulled = false;
    post.bright = postMat(
      "uniform sampler2D tDiffuse; uniform float uTh; varying vec2 vUv;" +
        "void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(c.r, max(c.g, c.b));" +
        "float k = smoothstep(uTh, uTh + 0.35, l); gl_FragColor = vec4(c * k, 1.0); }",
      { tDiffuse: { value: null }, uTh: { value: hdr ? 1.25 : 0.88 } }
    );
    post.blur = postMat(
      "uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;" +
        "void main(){ vec3 s = texture2D(tDiffuse, vUv).rgb * 0.2270;" +
        "s += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.3162; s += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.3162;" +
        "s += texture2D(tDiffuse, vUv + uDir * 3.2308).rgb * 0.0703; s += texture2D(tDiffuse, vUv - uDir * 3.2308).rgb * 0.0703;" +
        "gl_FragColor = vec4(s, 1.0); }",
      { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }
    );
    // Sonnenstrahlen: helles Bild vom Sonnenpunkt aus verwischen
    post.rays = postMat(
      "uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uAsp; varying vec2 vUv;" +
        "void main(){ vec2 d = (uSun - vUv) / 22.0; vec2 p = vUv + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); float w = 1.0; vec3 s = vec3(0.0);" +
        "for (int i = 0; i < 22; i++) { vec2 q = (p - uSun) * vec2(uAsp, 1.0); s += min(texture2D(tDiffuse, p).rgb, vec3(3.0)) * w * (1.0 - smoothstep(0.05, 0.5, length(q))); p += d; w *= 0.93; }" +
        "gl_FragColor = vec4(s / 14.0, 1.0); }",
      { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1.7 } }
    );
    post.final = postMat(
      "uniform sampler2D tScene; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tG; uniform float uExp; uniform float uBloom; uniform float uSunOn; uniform vec2 uSun; uniform float uAsp; uniform float uAb; uniform float uVig; varying vec2 vUv;" +
        "float disc(vec2 c, float r){ return smoothstep(r, r * 0.55, length((vUv - c) * vec2(uAsp, 1.0))); }" +
        "vec3 aces(vec3 x){ x *= 0.6; return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }" +
        "vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }" +
        "void main(){ vec3 c = texture2D(tScene, vUv).rgb;" +
        "if (uAb > 0.0005) { vec2 o = (vUv - 0.5) * uAb; c.r = texture2D(tScene, vUv + o).r; c.b = texture2D(tScene, vUv - o).b; }" +
        "vec3 bl = texture2D(tB1, vUv).rgb * 0.8 + texture2D(tB2, vUv).rgb * 1.2;" +
        "c += bl * uBloom;" +
        "if (uSunOn > 0.01) { c += texture2D(tG, vUv).rgb * uSunOn * vec3(1.0, 0.86, 0.62) * 0.75;" +
        "float vis = smoothstep(0.6, 2.2, dot(texture2D(tB1, clamp(uSun, 0.01, 0.99)).rgb, vec3(0.4))) * uSunOn; if (vis > 0.01) { vec2 ax = vec2(0.5) - uSun;" +
        "c += vis * (vec3(1.0, 0.6, 0.25) * disc(uSun + ax * 0.55, 0.045) * 0.09 + vec3(0.3, 0.8, 1.0) * disc(uSun + ax * 1.35, 0.09) * 0.05 + vec3(0.8, 0.4, 1.0) * disc(uSun + ax * 1.7, 0.035) * 0.08 + vec3(0.4, 1.0, 0.6) * disc(uSun + ax * 2.1, 0.13) * 0.03); } }" +
        "c *= uExp; c = aces(c);" +
        "float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 1.2);" +
        "c = mix(c, c * c * (3.0 - 2.0 * c), 0.28); c += mix(vec3(-0.006, 0.0, 0.014), vec3(0.014, 0.005, -0.012), smoothstep(0.15, 0.75, l));" +
        "vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * uVig;" +
        "c = toSRGB(clamp(c, 0.0, 1.0));" +
        "c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;" +
        "gl_FragColor = vec4(c, 1.0); }",
      { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, uExp: { value: 0.95 }, uBloom: { value: 0.32 }, tG: { value: null }, uSunOn: { value: 0 }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1.7 }, uAb: { value: 0 }, uVig: { value: 0.6 } }
    );
  }
  function sizePost(w, h) {
    if (!post) return;
    var pr = renderer.getPixelRatio();
    var W2 = Math.max(4, Math.floor(w * pr));
    var H2 = Math.max(4, Math.floor(h * pr));
    post.scene.setSize(W2, H2);
    post.a.setSize(Math.max(2, W2 >> 1), Math.max(2, H2 >> 1));
    post.b.setSize(Math.max(2, W2 >> 1), Math.max(2, H2 >> 1));
    post.c.setSize(Math.max(2, W2 >> 2), Math.max(2, H2 >> 2));
    post.d.setSize(Math.max(2, W2 >> 2), Math.max(2, H2 >> 2));
    post.g.setSize(Math.max(2, W2 >> 2), Math.max(2, H2 >> 2));
  }
  function quadPass(mat, target) {
    post.quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(post.qs, post.cam);
  }
  function renderPost() {
    renderer.setRenderTarget(post.scene);
    renderer.render(scene, camera);
    post.bright.uniforms.tDiffuse.value = post.scene.texture;
    quadPass(post.bright, post.a);
    var fz = post.final.uniforms;
    // Sonne im Bild? -> Strahlen
    if (!post.v) post.v = new THREE.Vector3();
    var sv = post.v.set(sunOffset.x, sunOffset.y, sunOffset.z).normalize().multiplyScalar(900).add(camera.position).project(camera);
    var fwd = sv.z < 1 && sv.z > -1;
    var off = Math.max(Math.abs(sv.x), Math.abs(sv.y));
    var on = fwd ? clamp(1.5 - off, 0, 0.5) * 2 : 0;
    fz.uSunOn.value = on * (1 - darkWas) * (IM.Sky ? IM.Sky.out.sunVis : 1);
    fz.uAsp.value = camera.aspect;
    if (on > 0) {
      fz.uSun.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5);
      post.rays.uniforms.uSun.value.copy(fz.uSun.value);
      post.rays.uniforms.uAsp.value = camera.aspect;
      post.rays.uniforms.tDiffuse.value = post.a.texture;
      quadPass(post.rays, post.g);
      fz.tG.value = post.g.texture;
    }
    fz.uExp.value = darkExp;
    fz.uAb.value = Math.min(0.02, (cam.shake || 0) * (cam.shake || 0) * 0.018 + (cam.ab || 0));
    fz.uVig.value = 0.6 + (W.cine ? 0.35 : 0) + darkWas * 0.5;
    var bu = post.blur.uniforms;
    bu.tDiffuse.value = post.a.texture;
    bu.uDir.value.set(1 / post.a.width, 0);
    quadPass(post.blur, post.b);
    bu.tDiffuse.value = post.b.texture;
    bu.uDir.value.set(0, 1 / post.a.height);
    quadPass(post.blur, post.a);
    // zweite, breitere Stufe
    bu.tDiffuse.value = post.a.texture;
    bu.uDir.value.set(1 / post.c.width, 0);
    quadPass(post.blur, post.c);
    bu.tDiffuse.value = post.c.texture;
    bu.uDir.value.set(0, 1 / post.c.height);
    quadPass(post.blur, post.d);
    var fu = post.final.uniforms;
    fu.tScene.value = post.scene.texture;
    fu.tB1.value = post.a.texture;
    fu.tB2.value = post.d.texture;
    quadPass(post.final, null);
  }

  // Alle Materialien neu übersetzen (nach Wechsel von Schatten/Farbmodus)
  function recompileAll() {
    scene.traverse(function (o) {
      if (!o.material) return;
      var list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(function (m) {
        m.needsUpdate = true;
      });
    });
  }

  var usePost = false;
  function applyQuality() {
    if (!renderer) return;
    // Schatten
    var shadows = Q >= 1;
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = Q >= 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = Q >= 3; // Stufe 2: jedes zweite Bild (updateSun)
    renderer.shadowMap.needsUpdate = true;
    if (sunLight) {
      sunLight.castShadow = shadows;
      var ms = Q >= 3 ? 2048 : Q === 2 ? 1536 : 2048;
      if (sunLight.shadow.mapSize.x !== ms) {
        sunLight.shadow.mapSize.set(ms, ms);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
      var half = Q >= 2 ? 75 : 120;
      var sc = sunLight.shadow.camera;
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.near = 1;
      sc.far = 420;
      sc.updateProjectionMatrix();
    }
    // Nachbearbeitung (Bloom) nur ab "Hoch"
    var wantPost = Q >= 2;
    if (wantPost && !post) {
      try {
        setupPost();
      } catch (e) {
        post = null;
      }
    }
    usePost = wantPost && !!post;
    renderer.toneMapping = usePost ? THREE.NoToneMapping : THREE.CustomToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.outputEncoding = usePost ? THREE.LinearEncoding : THREE.sRGBEncoding;
    // Blob-Schatten nur ohne Echtzeit-Schatten
    if (player.shadow) player.shadow.visible = Q < 2;
    if (grassMesh) {
      grassMesh.geometry.instanceCount = Math.max(1, GRASS[Q][0]);
      grassU.uS.value = GRASS[Q][1];
      grassMesh.visible = GRASS[Q][0] > 0;
      fernMesh.geometry.instanceCount = Math.max(1, FERN[Q][0]);
      fernMesh.visible = FERN[Q][0] > 0;
      fernU.uS.value = FERN[Q][1];
      flowerMesh.geometry.instanceCount = Math.max(1, FLOWERS[Q]);
      flowerMesh.visible = FLOWERS[Q] > 0;
    }
    if (W.clouds) W.clouds.visible = false;
    recompileAll();
    resize();
  }

  W.getQuality = function () {
    return { level: Q, name: QUALITY_NAMES[Q], auto: qualityAuto };
  };
  W.setQuality = function (q, auto) {
    var before = Q;
    if (auto) {
      try {
        root.localStorage.removeItem(QUALITY_KEY);
      } catch (e) {
        /* egal */
      }
      qualityAuto = true;
      Q = detectQuality();
    } else {
      Q = clamp(q, 0, 3);
      qualityAuto = false;
      try {
        root.localStorage.setItem(QUALITY_KEY, String(Q));
      } catch (e) {
        /* egal */
      }
    }
    fpsWatch = { t: 0, frames: 0, checks: 0 };
    resK = 1;
    applyQuality();
    resize();
    // Materialart (einfach/PBR) wird beim Start festgelegt -> neu laden
    return (before === 0) !== (Q === 0);
  };

  // Automatisch anpassen: erst etwas weniger Bildpunkte, dann eine Stufe runter.
  // Läuft es lange flüssig, geht es vorsichtig wieder hoch (nie über die Start-Stufe).
  var fpsWatch = { t: 0, frames: 0, checks: 0 };
  var resK = 1; // Anteil der Bildpunkte je Achse
  var shadowOdd = false;
  function watchFps(dt) {
    var f = fpsWatch;
    if (!qualityAuto || doc.hidden || W.cine) return;
    if (f.top === undefined) {
      f.top = Q;
      f.wait = 4; // Start: Laden und Übersetzen nicht mitzählen
      f.good = 0;
      f.lock = 0;
    }
    if (f.wait > 0) {
      f.wait -= dt;
      return;
    }
    f.t += dt;
    f.frames++;
    if (f.t < 3) return;
    var fps = f.frames / f.t;
    f.t = f.frames = 0;
    if (fps < 32) {
      f.good = 0;
      if (f.up) f.lock++; // hochschalten war zu viel: seltener probieren
      f.up = false;
      if (resK > 0.8 && fps > 18) resK = 0.8;
      else if (Q > 0) {
        Q -= 1;
        resK = 1;
        applyQuality();
      } else if (resK > 0.7) resK = 0.7;
      else return;
      resize();
      f.wait = 2;
    } else if (fps > 52) {
      f.good++;
      if (f.good < 8 * (1 + f.lock * 3) || f.lock > 2) return;
      f.good = 0;
      if (resK < 1) resK = 1;
      else if (Q < f.top) {
        Q += 1;
        resK = 0.8;
        applyQuality();
      } else return;
      f.up = true;
      resize();
      f.wait = 2;
    } else {
      f.good = 0;
      f.up = false;
    }
  }

  // ---- Gras, das im Wind weht ----
  // Ein dichtes Feld läuft mit der Kamera mit: jeder Büschel hat einen festen Platz in der
  // Welt (Kachel S x S, die sich wiederholt). So ist es überall dicht, kostet aber immer gleich viel.
  var grassF = null;
  var GRASS = [[0, 40], [3400, 46], [7200, 62], [11500, 80]]; // Büschel, Feldgröße je Stufe
  // dahinter: ein zweites, großes Feld aus sehr einfachen Büscheln, damit die Wiese auch von weitem lebt
  var FERN = [[0, 130], [9000, 130], [28000, 190], [70000, 240]];
  var fernMesh = null;
  var fernU = { uS: { value: 190 }, uC: { value: null }, uP: null, uMask: null, uN: { value: null }, uH: { value: null } };
  var grassU = { uS: { value: 60 }, uC: { value: null }, uP: { value: null }, uMask: { value: null } };
  function smooth01(a, b, v) {
    v = clamp((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  }
  function grassMask() {
    // R = wie dicht, G = trocken/saftig; 1 Bildpunkt = 1 Meter
    var w = 400;
    var h = 420;
    var d = new Uint8Array(w * h * 4);
    var S = IM.Scenery;
    var i, j;
    for (j = 0; j < h; j++) {
      for (i = 0; i < w; i++) {
        var x = i - 199.5;
        var z = j - 159.5;
        var k = (j * w + i) * 4;
        var sp = S.splat(x, z);
        var v = 1 - clamp((sp[0] + sp[1] + sp[2] - 0.06) / 0.3, 0, 1);
        var n = S.noise(x * 0.045, z * 0.045) * 0.65 + S.noise(x * 0.16 + 7, z * 0.16) * 0.35;
        v *= 0.45 + 0.75 * n;
        d[k] = Math.min(255, v * 255);
        // Blumen wachsen in Flecken: B = wie dicht, A = welche Sorte
        d[k + 2] = smooth01(0.44, 0.64, S.noise(x * 0.05 + 77, z * 0.05 + 13) * 0.6 + S.noise(x * 0.17 + 5, z * 0.17) * 0.4) * 255;
        d[k + 3] = S.noise(x * 0.024 + 9, z * 0.024 + 55) * 255;
        d[k + 1] = Math.min(255, (S.noise(x * 0.028 + 31, z * 0.028) * 0.6 + S.noise(x * 0.11, z * 0.11 + 9) * 0.4) * 255);
      }
    }
    function cut(x0, z0, x1, z1) {
      for (var b = Math.max(0, Math.floor(z0 + 160)); b < Math.min(h, Math.ceil(z1 + 160)); b++) for (var a = Math.max(0, Math.floor(x0 + 200)); a < Math.min(w, Math.ceil(x1 + 200)); a++) d[(b * w + a) * 4] = 0;
    }
    function disc(x, z, r) {
      for (var b = Math.max(0, Math.floor(z - r + 160)); b < Math.min(h, z + r + 161); b++)
        for (var a = Math.max(0, Math.floor(x - r + 200)); a < Math.min(w, x + r + 201); a++) if (Math.hypot(a - 199.5 - x, b - 159.5 - z) < r) d[(b * w + a) * 4] = 0;
    }
    // nicht in Gebäuden, der Grube und auf Plätzen
    solidLists().forEach(function (L) {
      L.forEach(function (s) {
        if (s.y0 < 0.8 && s.y1 > 0.25 && s.x1 - s.x0 < 120 && s.z1 - s.z0 < 120) cut(s.x0, s.z0, s.x1, s.z1);
      });
    });
    cut(PIT_MIN_X - 5, PIT_BACK_Z - 5, PIT_MAX_X + 5, PIT_FRONT_Z + 5);
    cut(WH[0] - 11, WH[2] - 10, WH[0] + 11, WH[2] + 10);
    cut(SPAWN[0] - 5, SPAWN[2] - 5, SPAWN[0] + 5, SPAWN[2] + 5);
    disc(PLAZA[0], PLAZA[2], 15);
    var Sq = S.SPOTS;
    cut(Sq.dance[0] - 16, Sq.dance[1] - 16, Sq.dance[0] + 16, Sq.dance[1] + 16);
    disc(Sq.portal[0], Sq.portal[1], 7.5);
    disc(Sq.wardrobe[0], Sq.wardrobe[1], 3);
    disc(Sq.pond[0], Sq.pond[1], 17);
    var t = new THREE.DataTexture(d, w, h);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  function buildGrass() {
    var MAX = GRASS[3][0];
    var geo = new THREE.InstancedBufferGeometry();
    var P = [];
    var B = []; // Höhe im Halm 0..1, Ton, Büschelmitte
    var I = [];
    var br = rng(77);
    for (var k = 0; k < 8; k++) {
      // gebogener Halm: unten breit, oben spitz (3 Dreiecke)
      var a = br(0, 6.283);
      var rr = Math.sqrt(br()) * 0.52;
      var pa = br(0, 6.283);
      var ox = Math.cos(pa) * rr;
      var oz = Math.sin(pa) * rr;
      var wd = br(0.026, 0.042);
      var dx = Math.cos(a) * wd;
      var dz = Math.sin(a) * wd;
      var fx = -Math.sin(a);
      var fz = Math.cos(a);
      var lean = br(0.08, 0.36);
      var hg = br(0.34, 0.86);
      var tone = br(0.8, 1.15);
      var n0 = P.length / 3;
      P.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz);
      P.push(ox + fx * lean * 0.3 - dx * 0.8, hg * 0.55, oz + fz * lean * 0.3 - dz * 0.8, ox + fx * lean * 0.3 + dx * 0.8, hg * 0.55, oz + fz * lean * 0.3 + dz * 0.8);
      P.push(ox + fx * lean, hg, oz + fz * lean);
      B.push(0, tone, 0, tone, 0.55, tone, 0.55, tone, 1, tone);
      I.push(n0, n0 + 1, n0 + 3, n0, n0 + 3, n0 + 2, n0 + 2, n0 + 3, n0 + 4);
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    var up = new Float32Array(P.length);
    for (var u = 1; u < up.length; u += 3) up[u] = 1;
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3));
    // Farbe nur für das Gras der Gebiete (zones.js)
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
    geo.setAttribute("aB", new THREE.Float32BufferAttribute(B, 2));
    geo.setIndex(I);
    // gleichmäßig verteilte Plätze: auch die ersten n füllen das Feld ohne Lücken
    var T4 = new Float32Array(MAX * 4);
    var r = rng(9001);
    for (var q = 0; q < MAX; q++) {
      T4[q * 4] = (q * 0.7548776662 + r(0, 0.006)) % 1;
      T4[q * 4 + 1] = (q * 0.569840291 + r(0, 0.006)) % 1;
      T4[q * 4 + 2] = r(0, 6.283);
      T4[q * 4 + 3] = r(0.7, 1.3);
    }
    geo.setAttribute("iT", new THREE.InstancedBufferAttribute(T4, 4));
    grassF = new THREE.Vector3();
    grassU.uC.value = new THREE.Vector2();
    grassU.uP.value = new THREE.Vector3(0, -99, 0);
    grassU.uMask.value = grassMask();
    grassMat = fieldMaterial(false);
    var mesh = new THREE.Mesh(geo, grassMat);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    grassMesh = mesh;
    scene.add(mesh);
    buildFlowers();
    buildFern();
  }
  /** Büschel für die Ferne: 3 Halme aus je einem Dreieck, mit blume = true noch eine Blüte dazu */
  function fernGeo(blume) {
    var P = [], B = [], C = [], I = [];
    var br = rng(31);
    for (var k = 0; k < 3; k++) {
      var a = k * 2.09 + br(-0.4, 0.4);
      var ox = Math.cos(a + 1) * 0.34;
      var oz = Math.sin(a + 1) * 0.34;
      var dx = Math.cos(a) * 0.085;
      var dz = Math.sin(a) * 0.085;
      var hg = br(0.55, 0.88);
      var tone = br(0.88, 1.12);
      P.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox - Math.sin(a) * 0.2, hg, oz + Math.cos(a) * 0.2);
      B.push(0.12, tone, 0.12, tone, 1, tone);
      I.push(k * 3, k * 3 + 1, k * 3 + 2);
    }
    if (blume) {
      // flache Raute, y-Wert 3 = Blüte (Größe 0, wenn hier keine Blume steht)
      P.push(-0.2, 0.74, 0, 0, 0.8, 0.2, 0.2, 0.74, 0, 0, 0.8, -0.2);
      B.push(0.8, 3, 0.8, 3, 0.8, 3, 0.8, 3);
      I.push(9, 10, 11, 9, 11, 12);
    }
    var N = new Float32Array(P.length);
    for (var u = 1; u < N.length; u += 3) N[u] = 1;
    var geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
    geo.setAttribute("aB", new THREE.Float32BufferAttribute(B, 2));
    geo.setIndex(I);
    return geo;
  }
  // Hügel rundherum: R = Bodenhöhe, G = wie dicht, B = Blumenfleck, A = Sorte (4 m je Bildpunkt)
  function hillMap() {
    var S = IM.Scenery;
    var w = 171;
    var h = 161;
    var H = new Float32Array(w * h);
    var d = new Uint16Array(w * h * 4);
    var hf = THREE.DataUtils.toHalfFloat;
    var i, j;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) H[j * w + i] = S.height(i * 4 - 340, j * 4 - 300);
    for (j = 0; j < h; j++)
      for (i = 0; i < w; i++) {
        var x = i * 4 - 340;
        var z = j * 4 - 300;
        var k = j * w + i;
        var y = H[k];
        var sx = H[j * w + Math.min(w - 1, i + 1)] - H[j * w + Math.max(0, i - 1)];
        var sz = H[Math.min(h - 1, j + 1) * w + i] - H[Math.max(0, j - 1) * w + i];
        var v = 1 - smooth01(0.45, 0.8, Math.hypot(sx, sz) / 8); // kein Gras an Felswänden
        if (z > 262) v *= smooth01(1.6, 4, y); // und nicht am Strand
        v *= 1 - smooth01(300, 336, Math.max(Math.abs(x), -z, z));
        d[k * 4] = hf(y);
        d[k * 4 + 1] = hf(v * (0.5 + 0.6 * S.noise(x * 0.045, z * 0.045)));
        d[k * 4 + 2] = hf(smooth01(0.44, 0.64, S.noise(x * 0.05 + 77, z * 0.05 + 13)));
        d[k * 4 + 3] = hf(S.noise(x * 0.024 + 9, z * 0.024 + 55));
      }
    var t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  function buildFern() {
    fernU.uH.value = hillMap();
    var geo = fernGeo(true);
    var MAX = FERN[3][0];
    var T4 = new Float32Array(MAX * 4);
    var r = rng(717);
    for (var q = 0; q < MAX; q++) {
      T4[q * 4] = (q * 0.7548776662 + r(0, 0.004)) % 1;
      T4[q * 4 + 1] = (q * 0.569840291 + r(0, 0.004)) % 1;
      T4[q * 4 + 2] = r(0, 6.283);
      T4[q * 4 + 3] = r(0.75, 1.3);
    }
    geo.setAttribute("iT", new THREE.InstancedBufferAttribute(T4, 4));
    geo.instanceCount = Math.max(1, FERN[Q][0]);
    fernU.uS.value = FERN[Q][1];
    fernU.uC.value = new THREE.Vector2();
    fernU.uN.value = new THREE.Vector3();
    fernU.uP = grassU.uP;
    fernU.uMask = grassU.uMask;
    fernMesh = new THREE.Mesh(geo, fieldMaterial(false, true));
    fernMesh.frustumCulled = false;
    fernMesh.receiveShadow = true;
    fernMesh.visible = FERN[Q][0] > 0;
    scene.add(fernMesh);
  }

  // Blumen im selben Feld: laufen mit der Kamera mit, stehen in Flecken zusammen
  var FLOWERS = [0, 900, 2600, 4200];
  var flowerMesh = null;
  function buildFlowers() {
    var P = [], B = [], I = [], U = [];
    var br = rng(5);
    for (var k = 0; k < 3; k++) {
      var a = br(0, 6.283);
      var rr = 0.12 + br(0, 0.42);
      var x = Math.cos(a) * rr;
      var z = Math.sin(a) * rr;
      var h = br(0.5, 0.85);
      var R = br(0.1, 0.15);
      var tx = br(-0.35, 0.35);
      var tz = br(-0.35, 0.35);
      var n0 = P.length / 3;
      P.push(x - 0.014, 0, z, x + 0.014, 0, z, x, h, z);
      B.push(0, 0, 0, 0, 0.8, 0);
      I.push(n0, n0 + 1, n0 + 2);
      // fünf Blütenblätter als Stern, leicht gewölbt
      var c = P.length / 3;
      P.push(x, h - 0.01, z);
      B.push(0.8, 1);
      for (var q = 0; q < 10; q++) {
        var b = (q / 10) * 6.283;
        var r2 = q % 2 ? R * 0.52 : R;
        var ux = Math.cos(b) * r2;
        var uz = Math.sin(b) * r2;
        P.push(x + ux, h + 0.03 + ux * tx + uz * tz, z + uz);
        B.push(0.8, 1);
        I.push(c, c + 1 + ((q + 1) % 10), c + 1 + q);
      }
      var m0 = P.length / 3;
      for (q = 0; q < 4; q++) {
        b = (q / 4) * 6.283;
        P.push(x + Math.cos(b) * R * 0.32, h + 0.045, z + Math.sin(b) * R * 0.32);
        B.push(0.8, 2);
      }
      I.push(m0, m0 + 2, m0 + 1, m0, m0 + 3, m0 + 2);
    }
    for (var u = 0; u < P.length; u += 3) U.push(0, 1, 0);
    var geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(U, 3));
    geo.setAttribute("aB", new THREE.Float32BufferAttribute(B, 2));
    geo.setIndex(I);
    var MAX = FLOWERS[3];
    var T4 = new Float32Array(MAX * 4);
    var r = rng(4242);
    for (var i = 0; i < MAX; i++) {
      T4[i * 4] = (i * 0.7548776662 + 0.31 + r(0, 0.02)) % 1;
      T4[i * 4 + 1] = (i * 0.569840291 + 0.17 + r(0, 0.02)) % 1;
      T4[i * 4 + 2] = r(0, 6.283);
      T4[i * 4 + 3] = r(0.85, 1.35);
    }
    geo.setAttribute("iT", new THREE.InstancedBufferAttribute(T4, 4));
    geo.instanceCount = Math.max(1, FLOWERS[Q]);
    flowerMesh = new THREE.Mesh(geo, fieldMaterial(true));
    flowerMesh.frustumCulled = false;
    flowerMesh.receiveShadow = true;
    flowerMesh.visible = FLOWERS[Q] > 0;
    scene.add(flowerMesh);
  }
  function fieldMaterial(flower, fern) {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    m.envMapIntensity = 0.6;
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = timeUniform;
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uSunV = { value: sunOffset };
      var un = fern ? fernU : grassU;
      for (var n in un) sh.uniforms[n] = un[n];
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSnow;\nuniform float uS;\nuniform vec2 uC;\nuniform vec3 uP;\nuniform vec3 uSunV;\nuniform sampler2D uMask;\n" + (fern ? "uniform vec3 uN;\nuniform sampler2D uH;\n" : "") + "attribute vec2 aB;\nattribute vec4 iT;\nvarying vec3 vG;")
        .replace(
          "#include <begin_vertex>",
          "vec2 gp = iT.xy * uS; gp += uS * floor((uC - gp) / uS + 0.5);\n" +
            (fern ? "float gy = 0.0;\n" : "const float gy = 0.0;\n") +
            "vec4 mk = texture2D(uMask, (gp + vec2(200.0, 160.0)) / vec2(400.0, 420.0));\n" +
            "if (gp.x < -198.0 || gp.x > 198.0 || gp.y < -158.0 || gp.y > 258.0) " + (fern ? "{ vec4 hm = texture2D(uH, (gp + vec2(342.0, 302.0)) / vec2(684.0, 644.0)); gy = hm.r - 0.12; mk = vec4(hm.g, 0.3, hm.b, hm.a); }" : "mk.r = 0.0;") + "\n" +
            "float gd = length(gp - uC) / (uS * 0.5);\n" +
            (flower ? "float fk = fract(iT.z * 7.31); mk.r *= step(fk * 0.9 + 0.08, mk.b);\n" : "") +
            "float gs = iT.w * smoothstep(0.12, 0.62, mk.r) * (1.0 - smoothstep(0.72, 1.0, gd)) * (0.62 + 0.6 * mk.r);\n" +
            (fern
              ? // nur dort, wo das feine Feld aufhört; Blüten nur in den Blumenflecken
                "gs *= smoothstep(0.60, 0.84, length(gp - uN.xy) / uN.z);\n" +
                "float fk = fract(iT.z * 7.31); if (aB.y > 2.0) gs *= step(fk * 0.9 + 0.08, mk.b) * step(fk, 0.42);\n"
              : "") +
            "float cs = cos(iT.z); float sn = sin(iT.z);\n" +
            "vec3 transformed = vec3(position.x*cs - position.z*sn, position.y, position.x*sn + position.z*cs);\n" +
            // in der Ferne etwas breiter, sonst flimmert es
            "float cd = length(gp - cameraPosition.xz); transformed.xz *= 1.0 + smoothstep(14.0, 40.0, cd)*0.35" + (fern ? " + smoothstep(35.0, 110.0, cd)*1.1" : "") + ";\n" +
            "transformed *= gs; float hh = aB.x * aB.x;\n" +
            // Böen laufen als Wellen über die Wiese
            "float gu = sin(gp.x*0.10 + gp.y*0.06 - uTime*1.7) * 0.5 + 0.5;\n" +
            "transformed.x += (sin(uTime*2.3 + gp.x*0.7 + gp.y*0.4)*0.05 + gu*0.20) * hh * gs;\n" +
            "transformed.z += (cos(uTime*1.9 + gp.y*0.6)*0.05 + gu*0.08) * hh * gs;\n" +
            // wo die Figur steht, legt es sich zur Seite
            "vec2 pd = gp + transformed.xz - uP.xz; float pl = length(pd); float ps = (1.0 - smoothstep(0.5, 1.9, pl)) * step(abs(uP.y), 1.2);\n" +
            "transformed.xz += pd / max(pl, 0.05) * ps * 0.55 * aB.x; transformed.y *= 1.0 - 0.55*ps;\n" +
            "transformed += vec3(gp.x, gy, gp.y);\n" +
            "vec3 gA = mix(vec3(0.045,0.170,0.022), vec3(0.085,0.200,0.028), mk.g); vec3 gB = mix(vec3(0.190,0.500,0.060), vec3(0.330,0.580,0.085), mk.g);\n" +
            "vG = mix(gA*0.62, gB, aB.x) * aB.y * (0.92 + 0.16*gu);\n" +
            // Blüten: 0 = Stiel, 1 = Blatt, 2 = Mitte. Jeder Fleck hat eine Hauptfarbe mit ein paar Gästen
            (flower
              ? "float fs = fract(floor(mk.a * 9.0) * 0.37 + step(0.72, fract(iT.z * 3.17)) * 0.41 + step(0.88, fract(iT.w * 13.7)) * 0.23);\n" +
                "vec3 fc = fs < 0.26 ? vec3(0.95,0.95,0.92) : fs < 0.48 ? vec3(0.90,0.045,0.05) : fs < 0.68 ? vec3(0.42,0.13,0.85) : fs < 0.84 ? vec3(1.0,0.62,0.03) : vec3(1.0,0.22,0.48);\n" +
                "vec3 fm = fs < 0.26 ? vec3(1.0,0.60,0.02) : fs < 0.48 ? vec3(0.06,0.02,0.02) : vec3(1.0,0.75,0.10);\n" +
                "vG = aB.y < 0.5 ? gA : aB.y < 1.5 ? fc * (0.82 + 0.25*fract(position.x*31.0)) : fm;\n"
              : fern
              ? "if (aB.y > 2.0) { float fs = fract(floor(mk.a * 9.0) * 0.37 + step(0.72, fract(iT.z * 3.17)) * 0.41);\n" +
                "vG = fs < 0.26 ? vec3(0.95,0.95,0.92) : fs < 0.48 ? vec3(0.90,0.045,0.05) : fs < 0.68 ? vec3(0.42,0.13,0.85) : fs < 0.84 ? vec3(1.0,0.62,0.03) : vec3(1.0,0.22,0.48); }\n"
              : "") +
            "float bk = pow(max(0.0, dot(normalize(transformed - cameraPosition), normalize(uSunV))), 3.0); vG *= 1.0 + bk*0.9*aB.x;\n" +
            "vG = mix(vG, vec3(0.40,0.48,0.60), uSnow * 0.8 * aB.x);"
        );
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vG;")
        .replace("#include <color_fragment>", "diffuseColor.rgb = vG;")
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 geometryNormal = normal;");
    };
    m.customProgramCacheKey = function () {
      return fern ? "grasFern2" : flower ? "blumenFeld2" : "grassField3";
    };
    return m;
  }

  // ---- weiche Wolken ----
  function cloudTexture() {
    var c = canvas2d(128, 128);
    var g = c.g;
    if (g) {
      for (var i = 0; i < 6; i++) {
        var x = 30 + Math.random() * 68;
        var y = 44 + Math.random() * 40;
        var rr = 22 + Math.random() * 22;
        var gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, "rgba(255,255,255,0.95)");
        gr.addColorStop(0.6, "rgba(255,255,255,0.55)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, rr, 0, Math.PI * 2);
        g.fill();
      }
    }
    var t = new THREE.CanvasTexture(c.cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function buildClouds() {
    var grp = new THREE.Group();
    var texs = [cloudTexture(), cloudTexture(), cloudTexture()];
    var r = rng(4242);
    for (var k = 0; k < 22; k++) {
      var cx = r(-360, 360);
      var cy = r(95, 150);
      var cz = r(-300, 320);
      for (var j = 0; j < 3; j++) {
        var mat = new THREE.SpriteMaterial({ map: texs[(k + j) % 3], transparent: true, depthWrite: false, fog: false, opacity: r(0.75, 0.95) });
        var sp = new THREE.Sprite(mat);
        var sz = r(40, 75);
        sp.scale.set(sz, sz * 0.55, 1);
        sp.position.set(cx + r(-20, 20), cy + r(-4, 4), cz + r(-12, 12));
        grp.add(sp);
      }
    }
    grp.renderOrder = -5;
    return grp;
  }
  // ---- Partikel (ein InstancedMesh pro Sorte) ----
  var PART = {};
  var partDummy = null;
  function makePool(name, max, mat) {
    var geo = null;
    if (name === "spark") geo = new THREE.PlaneGeometry(1, 1);
    else if (name === "coin") geo = (IM.Assets && IM.Assets.has("fxMuenze") && IM.Assets.geo(THREE, "fxMuenze")) || new THREE.CylinderGeometry(0.5, 0.5, 0.14, 10);
    else {
      geo = IM.Assets && IM.Assets.has("fxStein") && IM.Assets.geo(THREE, "fxStein").clone();
      if (geo) geo.scale(0.62, 0.62, 0.62);
      else geo = new THREE.BoxGeometry(1, 1, 1);
    }
    if (geo.attributes.color && mat.isMeshStandardMaterial) mat.vertexColors = true;
    var mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.castShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    var col = new THREE.Color(1, 1, 1);
    for (var i = 0; i < max; i++) mesh.setColorAt(i, col);
    scene.add(mesh);
    PART[name] = { mesh: mesh, max: max, list: [] };
  }
  function setupParticles() {
    partDummy = new THREE.Object3D();
    makePool("chip", 500, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 }));
    // Funken: weiche Lichtpunkte mit vier Strahlen, immer zur Kamera gedreht
    var spark = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        "varying vec2 vP; varying vec3 vC; void main(){ vP=position.xy*2.0; vC=instanceColor;" +
        "float s=length(instanceMatrix[0].xyz)*2.9; float a=(instanceMatrix[1].z+instanceMatrix[2].x)/max(s,1e-4)*1.2; float c=cos(a), n=sin(a);" +
        "vec4 mv=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.0); mv.xy+=vec2(position.x*c-position.y*n,position.x*n+position.y*c)*s; gl_Position=projectionMatrix*mv; }",
      fragmentShader:
        "varying vec2 vP; varying vec3 vC; void main(){ float r=length(vP); if(r>1.0) discard; float f=1.0-r; vec2 q=abs(vP);" +
        "float star=max(0.0,1.0-q.x*9.0-q.y*0.9)+max(0.0,1.0-q.y*9.0-q.x*0.9); float core=smoothstep(0.42,0.08,r);" +
        "vec3 c=vC*(f*f*0.42+star*f*0.9)+mix(vC,vec3(1.0,0.98,0.92)*1.6,0.62)*core; gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}",
    });
    makePool("spark", 500, spark);
    makePool("coin", 200, new THREE.MeshStandardMaterial({ color: 0xffd040, roughness: 0.25, metalness: 1 }));
  }
  var pColor = null;
  /** Partikel ausstoßen. o: color, speed, up, life, size, gravity, spread */
  function emitParticles(pool, x, y, z, n, o) {
    var P = PART[pool];
    if (!P || Q < 1 && pool !== "coin") return;
    o = o || {};
    for (var i = 0; i < n; i++) {
      if (P.list.length >= P.max) P.list.shift();
      var a = Math.random() * Math.PI * 2;
      var sp = (o.speed || 6) * (0.4 + Math.random() * 0.8);
      P.list.push({
        x: x + (Math.random() - 0.5) * (o.spread || 0.6),
        y: y + (Math.random() - 0.5) * (o.spread || 0.6),
        z: z + (Math.random() - 0.5) * (o.spread || 0.6),
        vx: Math.cos(a) * sp,
        vy: (o.up || 6) * (0.6 + Math.random() * 0.8),
        vz: Math.sin(a) * sp,
        life: (o.life || 1) * (0.7 + Math.random() * 0.6),
        age: 0,
        size: (o.size || 0.3) * (0.6 + Math.random() * 0.8),
        g: o.gravity === undefined ? 18 : o.gravity,
        col: o.color === undefined ? 0xffffff : Array.isArray(o.color) ? o.color[i % o.color.length] : o.color,
        bright: o.bright || 1,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }
  W.emit = emitParticles;
  W.solidAt = function (x, y, z) {
    return !!hitAny(x, y, z);
  };
  W.addSolid = function (x0, y0, z0, x1, y1, z1, o) {
    return solid(solidsStatic, x0, y0, z0, x1, y1, z1, o);
  };
  W.readMove = readMove;
  W.managerFigure = managerFigure;
  W.wantsJump = wantsJump;
  W.groundBelow = function () {
    return findGroundBelow();
  };
  W.pixelHeight = function () {
    return renderer.domElement.height;
  };
  function updateParticles(dt) {
    if (!pColor) pColor = new THREE.Color();
    Object.keys(PART).forEach(function (k) {
      var P = PART[k];
      var L = P.list;
      var n = 0;
      for (var i = 0; i < L.length; i++) {
        var p = L[i];
        p.age += dt;
        if (p.age >= p.life) continue;
        p.vy -= p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.spin * dt;
        p.ry += p.spin * 0.7 * dt;
        var f = 1 - p.age / p.life;
        var s = p.size * (k === "spark" ? f : Math.min(1, f * 3));
        partDummy.position.set(p.x, p.y, p.z);
        partDummy.rotation.set(p.rx, p.ry, 0);
        partDummy.scale.set(s, s, s);
        partDummy.updateMatrix();
        P.mesh.setMatrixAt(n, partDummy.matrix);
        if (k !== "coin") {
          pColor.setHex(p.col);
          if (k === "spark") pColor.multiplyScalar(2.2 * p.bright);
          P.mesh.setColorAt(n, pColor);
        }
        L[n] = p;
        n++;
      }
      L.length = n;
      P.mesh.count = n;
      if (n) {
        P.mesh.instanceMatrix.needsUpdate = true;
        if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
      }
    });
  }

  // Weltposition einer Station (für Effekte und Pfeil)
  function stationWorldPos(key) {
    if (key === "Elevator") return { x: ELEV_X, y: ELEV_TOP - 4, z: ELEV_Z + 4 };
    if (key === "Warehouse") return { x: WH[0] + 8, y: 6, z: WH[2] + 6 };
    var idx = parseInt(String(key).split(":")[1], 10);
    var ref = levelRefs[idx];
    if (!ref) return null;
    return { x: 14, y: ref.y + 3, z: PIT_BACK_Z + 6 };
  }
  W.worldPos = stationWorldPos;
  W.screenPosKey = function (key) {
    var p = stationWorldPos(key);
    if (!p || !camera) return null;
    projV.set(p.x, p.y + 4, p.z).project(camera);
    if (projV.z > 1 || projV.z < -1) return null;
    return { x: ((projV.x + 1) / 2) * labelsLayer.clientWidth, y: ((1 - projV.y) / 2) * labelsLayer.clientHeight };
  };

  // Effekte zu Spiel-Ereignissen
  W.onEffect = function (kind, p) {
    if (!W.ok) return;
    p = p || {};
    var pp = player.p;
    if (kind === "Sale") {
      emitParticles("coin", WH[0] + 6, 5, WH[2] + 4, 10, { speed: 5, up: 14, life: 1.2, size: 1.0, gravity: 26 });
      emitParticles("spark", WH[0] + 6, 5, WH[2] + 4, 8, { color: 0xffd34a, speed: 4, up: 6, life: 0.7, size: 0.35, gravity: 4 });
    } else if (kind === "Lucky") {
      var lp = stationWorldPos(p.Key);
      if (lp) {
        emitParticles("spark", lp.x, lp.y, lp.z, 30, { color: [0x7aff7a, 0xffe14a, 0xffffff], speed: 8, up: 9, life: 1.1, size: 0.45, gravity: 6, spread: 3 });
        emitParticles("coin", lp.x, lp.y, lp.z, 8, { speed: 6, up: 12, life: 1.2, size: 0.9 });
      }
    } else if (kind === "Unlock") {
      var up = stationWorldPos(F.shaftKey(p.Index));
      var ux = up ? up.x : 14, uy = up ? up.y : -10, uz = up ? up.z : -27;
      emitParticles("spark", ux, uy, uz, 60, { color: [0xffd34a, 0xff4fa8, 0x4fd8ff, 0xffffff], speed: 14, up: 12, life: 1.6, size: 0.55, gravity: 6, spread: 8 });
    } else if (kind === "LevelUp") {
      W.petsJoy(2.6);
      W.gesture("gFlex", 2.2);
      for (var i = 0; i < 40; i++) {
        var a = (i / 40) * Math.PI * 2;
        emitParticles("spark", pp.x + Math.cos(a) * 2.5, pp.y + 0.5, pp.z + Math.sin(a) * 2.5, 1, { color: [0xffd34a, 0x7affff][i % 2], speed: 1, up: 14, life: 1.3, size: 0.5, gravity: 2, spread: 0.2 });
      }
    } else if (kind === "reveal" || kind === "QuestClaim") {
      W.petsJoy(1.4);
      if (kind === "QuestClaim") W.gesture("gHop", 1.6);
      emitParticles("spark", pp.x, pp.y + 3, pp.z, 40, { color: [0xffd34a, 0xff4fa8, 0x4fd8ff, 0x7aff7a], speed: 9, up: 10, life: 1.2, size: 0.45, gravity: 8, spread: 2 });
    } else if (kind === "Work") {
      var wp = stationWorldPos(p.Key);
      if (wp) emitParticles("spark", wp.x, wp.y, wp.z, 10, { color: 0xffffff, speed: 5, up: 5, life: 0.5, size: 0.3, gravity: 0, spread: 4 });
    } else if (kind === "ChestOpen") {
      if (chestObj) chestObj.opening = 0.001;
    }
  };

  // ---- Schatztruhe ----
  var CHEST_SPOTS = [[-30, 12], [52, 10], [-52, 42], [50, 40], [-58, -48], [56, -50], [-26, 142], [30, 176]];
  var chestObj = null;
  function chestSpotPos(i) {
    var s = CHEST_SPOTS[((i % CHEST_SPOTS.length) + CHEST_SPOTS.length) % CHEST_SPOTS.length];
    var x = s[0], z = s[1];
    // frei? sonst etwas verschieben
    for (var k = 0; k < 12 && (hitAny(x, 1, z) || hitAny(x + 2, 1, z) || hitAny(x - 2, 1, z)); k++) {
      x += 3;
      z += 2;
    }
    return { x: x, z: z };
  }
  var beamGeo = null;
  function syncChest(dt) {
    var c = G.chest;
    if (chestObj && (!c || c.Uid !== chestObj.uid) && !chestObj.opening) {
      removeChest();
    }
    if (c && !chestObj) {
      var kind = IM.Progress.chestKind(c.Kind);
      var pos = chestSpotPos(c.Spot);
      var g = Mdl.chest(kind ? parseColor(kind.Color) : 0xffd34a, c.Kind);
      g.position.set(pos.x, 0, pos.z);
      g.rotation.y = Math.atan2(SPAWN[0] - pos.x, SPAWN[2] - pos.z);
      dynGroup.add(g);
      if (!beamGeo) {
        beamGeo = new THREE.CylinderGeometry(1.2, 2.2, 120, 16, 1, true);
        beamGeo.userData.shared = true;
      }
      var bm = new THREE.MeshBasicMaterial({ color: kind ? parseColor(kind.Color) : 0xffd34a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      bm.color.multiplyScalar(1.6);
      var beam = new THREE.Mesh(beamGeo, bm);
      beam.userData.disposable = true;
      beam.position.y = 60;
      g.add(beam);
      var L = addLabel("wl-sign wl-chest", "🎁 " + esc(kind ? kind.Name : "Truhe") + ' <span class="wl-ct"></span>', pos.x, 7, pos.z, 400);
      chestObj = { uid: c.Uid, g: g, label: L, timeEl: L.el.querySelector(".wl-ct"), x: pos.x, z: pos.z, opening: 0, spark: 0 };
      target(targetsLevel, pos.x - 2.2, 0, pos.z - 1.8, pos.x + 2.2, 3.4, pos.z + 1.8, "chest", null);
      chestObj.targetRef = targetsLevel[targetsLevel.length - 1];
    }
    if (!chestObj) return;
    var co = chestObj;
    if (co.opening) {
      co.opening += dt;
      co.g.userData.lid.rotation.x = -Math.min(1.9, co.opening * 6);
      if (co.opening < 0.05) {
        emitParticles("coin", co.x, 2, co.z, 30, { speed: 7, up: 22, life: 1.6, size: 1.1, gravity: 30 });
        emitParticles("spark", co.x, 2.5, co.z, 50, { color: [0xffd34a, 0xffffff, 0xff9a3a], speed: 9, up: 14, life: 1.4, size: 0.5, gravity: 8, spread: 2 });
      }
      if (co.opening > 1.2) removeChest();
      return;
    }
    co.g.position.y = Math.abs(Math.sin(clock * 3)) * 0.4;
    co.g.userData.lid.rotation.x = -Math.abs(Math.sin(clock * 6)) * 0.12;
    co.spark += dt;
    if (co.spark > 0.12) {
      co.spark = 0;
      emitParticles("spark", co.x, 2, co.z, 1, { color: 0xffe68a, speed: 2, up: 6, life: 1.2, size: 0.35, gravity: -1, spread: 3 });
    }
    if (c) setText(co.timeEl, F.formatDuration(Math.max(0, c.Until - G.now())));
  }
  function removeChest() {
    if (!chestObj) return;
    dynGroup.remove(chestObj.g);
    disposeTree(chestObj.g);
    removeLabel(chestObj.label);
    var idx = targetsLevel.indexOf(chestObj.targetRef);
    if (idx >= 0) targetsLevel.splice(idx, 1);
    chestObj = null;
  }
  function chestNear() {
    if (!chestObj || chestObj.opening || !G.chest) return false;
    var dx = player.p.x - chestObj.x;
    var dz = player.p.z - chestObj.z;
    return Math.sqrt(dx * dx + dz * dz) < 6.5 && player.p.y < 6;
  }

  // ---- Anleitungs-Pfeil ----
  var guide = null;
  var guideObj = null;
  var guideGround = null;
  var guideM = null;
  var guideY = 0;
  W.setGuide = function (g) {
    guide = g;
  };
  function guideTarget() {
    if (IM.Party && IM.Party.here) return null;
    var zg = IM.Zones && IM.Zones.guide ? IM.Zones.guide() : null;
    if (zg) return zg;
    if (IM.Zones && IM.Zones.cur) return null;
    var go = IM.Play && IM.Play.guide();
    if (go) return go;
    var mt = IM.Meteor && IM.Meteor.guide();
    if (mt) return mt;
    if (!guide) return null;
    if (guide.kind === "station") return stationWorldPos(guide.key);
    if (guide.kind === "unlock") {
      if (levelInfo.lockedSlot) return { x: 18, y: -LH * levelInfo.lockedSlot + 2, z: PIT_BACK_Z + 10 };
      return { x: 18, y: PIT_BOTTOM + 6, z: PIT_FRONT_Z - 6 };
    }
    if (guide.kind === "market") return { x: clamp(player.p.x, -IM.Belt.half + 10, IM.Belt.half - 10), y: 3, z: CONV_Z };
    if (guide.kind === "chest") return chestObj ? { x: chestObj.x, y: 3, z: chestObj.z } : null;
    if (guide.kind === "egg") return { x: EGG_STALL[0], y: 6, z: EGG_STALL[2] - 5 };
    return null;
  }
  function buildGuide() {
    var mg = new Mdl.Merger();
    mg.add("cone", 0, 0, 0, 2.6, 2.6, 2.6, 0xffd23a, Math.PI, 0, 0, "glow");
    mg.add("cyl", 0, 2.2, 0, 1.1, 2.6, 1.1, 0xffd23a, 0, 0, 0, "glow");
    guideObj = mg.build(false);
    guideObj.visible = false;
    guideObj.userData.keep = true;
    scene.add(guideObj);
    // Leuchtspur: kleine Pfeile laufen vor der Figur her zum Ziel
    var sh = new THREE.Shape();
    [[0, 1.05], [1.15, -0.15], [1.15, -0.95], [0, 0.25], [-1.15, -0.95], [-1.15, -0.15]].forEach(function (q, i) {
      if (i) sh.lineTo(q[0], q[1]);
      else sh.moveTo(q[0], q[1]);
    });
    var gg = new THREE.ShapeGeometry(sh);
    gg.rotateX(Math.PI / 2);
    // Rand und Pfeil in einem Netz, alle sieben mit einem Zeichenaufruf
    var gp = gg.attributes.position;
    var gi0 = gg.index.array;
    var vp = [];
    var vc = [];
    var ix = [];
    for (var side = 0; side < 2; side++) {
      for (var gv = 0; gv < gp.count; gv++) {
        var gk = side ? 1 : 1.24;
        vp.push(gp.getX(gv) * gk, side ? 0 : -0.06, gp.getZ(gv) * gk - (side ? 0 : 0.02));
        // hell genug, auch im Schnee und bei Nacht
        if (side) vc.push(2.1, 1.55, 0.12);
        else vc.push(0.102, 0.019, 0);
      }
      for (gv = 0; gv < gi0.length; gv++) ix.push(gi0[gv] + side * gp.count);
    }
    var gm = new THREE.BufferGeometry();
    gm.setAttribute("position", new THREE.Float32BufferAttribute(vp, 3));
    gm.setAttribute("color", new THREE.Float32BufferAttribute(vc, 3));
    gm.setIndex(ix);
    guideM = new THREE.Matrix4();
    guideGround = new THREE.InstancedMesh(gm, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 7);
    guideGround.frustumCulled = false;
    guideGround.visible = false;
    guideGround.userData.keep = true;
    scene.add(guideGround);
  }
  function updateGuide() {
    if (!guideObj) return;
    var t = guideTarget();
    var show = !!t && !W.mineView && !(IM.Play && IM.Play.mode()) && !(IM.Fight && IM.Fight.active && IM.Fight.active()) && !(W.cine && W.cine.block);
    guideObj.visible = show;
    if (!show) {
      guideGround.visible = false;
      return;
    }
    guideObj.position.set(t.x, t.y + 6 + Math.abs(Math.sin(clock * 4)) * 1.5, t.z);
    guideObj.rotation.y = clock * 2;
    var dx = t.x - player.p.x;
    var dz = t.z - player.p.z;
    // von weitem größer, damit man das Ziel sieht
    guideObj.scale.setScalar(clamp(Math.sqrt(dx * dx + dz * dz) / 26, 1, 2.6));
    var far = Math.sqrt(dx * dx + dz * dz) > 14 || Math.abs(t.y - player.p.y) > 10;
    guideGround.visible = far && !player.climbing;
    if (guideGround.visible) {
      if (player.onGround || Math.abs(player.p.y - guideY) > 14) guideY = player.p.y;
      guideGround.position.set(player.p.x, guideY + 0.75, player.p.z);
      guideGround.rotation.y = Math.atan2(dx, dz);
      var len = Math.min(30, Math.sqrt(dx * dx + dz * dz) - 5);
      var ph = (clock * 1.5) % 1;
      var Zn = IM.Zones && IM.Zones.cur;
      var dl = Math.max(0.1, Math.sqrt(dx * dx + dz * dz));
      for (var i = 0; i < 7; i++) {
        var z = 3 + (i + ph) * 4;
        // vorn und hinten sanft ein- und ausblenden (über die Größe)
        var gs = Math.max(0.001, 1.6 * Math.min(1, (z - 3) / 2.4, (len - z) / 5));
        // in den Gebieten geht es bergauf und bergab
        var gy = Zn ? clamp(Zn.floor(player.p.x + (dx * z) / dl, player.p.z + (dz * z) / dl) - guideY, -6, 9) : 0;
        guideM.makeScale(gs, gs, gs).setPosition(0, gy, z);
        guideGround.setMatrixAt(i, guideM);
      }
      guideGround.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- Porträt eines Managers (für die Enthüllung) ----
  var portraitCache = {};
  var portrait = null;
  function portraitKey(m) {
    return "p" + Mdl.hash([m.Rarity, m.Brainrot || "", m.Mutation || "", lookSeed(m)].join("|"));
  }
  // Für Listen: sofort aus dem Speicher, sonst später nachladen (1 pro Bild)
  var portraitQueue = [];
  W.portraitLazy = function (m) {
    if (!W.ok) return { key: "", url: null };
    var key = portraitKey(m);
    if (portraitCache[key]) return { key: key, url: portraitCache[key] };
    var copy = { Id: m.Id, Name: m.Name, Rarity: m.Rarity, Brainrot: m.Brainrot, Mutation: m.Mutation, Look: m.Look, Uid: m.Uid };
    if (portraitQueue.length < 150 && !portraitQueue.some(function (q) { return q.key === key; })) portraitQueue.push({ key: key, m: copy });
    return { key: key, url: null };
  };
  function processPortraitQueue() {
    if (!portraitQueue.length || contextLost) return;
    var job = portraitQueue.shift();
    var url = job.make ? W.portrait(null, job.make, job.view) : W.portrait(job.m);
    if (!url) return;
    if (job.make) {
      thingCache[job.key] = url;
      var bs = doc.querySelectorAll('[data-pk="' + job.key + '"]');
      for (var b = 0; b < bs.length; b++) bs[b].outerHTML = '<img class="bild3" alt="" src="' + url + '">';
      return;
    }
    var els = doc.querySelectorAll('[data-pk="' + job.key + '"]');
    for (var i = 0; i < els.length; i++) {
      els[i].innerHTML = '<img class="card-portrait" alt="" src="' + url + '">';
      els[i].removeAttribute("data-pk");
    }
  }
  /** Modelle nachladen, die am Anfang niemand braucht (hält den Start schnell) */
  var lateFiles = {};
  /** cb(ok) kommt, sobald die Datei da ist (oder nicht geladen werden konnte) */
  W.late = function (file, cb) {
    var L = lateFiles[file];
    if (L && L.ok) {
      if (cb) cb(true);
      return;
    }
    if (L) {
      if (cb) L.cbs.push(cb);
      return;
    }
    L = lateFiles[file] = { ok: false, cbs: cb ? [cb] : [] };
    var s = doc.createElement("script");
    s.async = true;
    s.src = "js/" + file + ".js";
    function done(ok) {
      L.ok = ok;
      if (!ok) delete lateFiles[file];
      L.cbs.forEach(function (f) {
        f(ok);
      });
      L.cbs = [];
    }
    s.onload = function () {
      done(true);
      if (IM.UI.refreshPanel) IM.UI.refreshPanel();
    };
    s.onerror = function () {
      done(false);
    };
    doc.body.appendChild(s);
  };
  W.lateOk = function (file) {
    return !!(lateFiles[file] && lateFiles[file].ok);
  };
  /** Bild eines Eis oder Pets: { key, url }; fehlt es noch, wird es in Ruhe gemalt */
  var thingCache = {};
  W.thing = function (key) {
    if (thingCache[key]) return { key: key, url: thingCache[key] };
    var kind = key.split(":")[0];
    var id = key.split(":")[1];
    var make = null;
    var view = null;
    if (kind === "ei" && IM.Assets && IM.Assets.has("ei" + id)) {
      make = function () {
        return IM.Assets.model(THREE, "ei" + id, 2);
      };
      view = { y: 0.2, d: id === "Galaxy" ? 6.6 : id === "Gold" || id === "Rainbow" ? 6.4 : 5.7, s: 0.4, e: 0.62 };
    } else if (kind === "pet" && IM.Pets3D && IM.Pets3D.has(id)) {
      make = function () {
        return IM.Pets3D.make(id);
      };
      view = { fit: 1, s: 0.5, e: 0.72 };
    }
    else if (kind === "liga" && IM.Fight && IM.Fight.ligaFigur) {
      var lf = IM.Combat.LADDER[+id];
      if (!lf) return null;
      make = function () {
        return IM.Fight.ligaFigur(+id);
      };
      view = lf.Boss ? { fit: 1, s: 0.4 } : { y: 4.35, d: 7.4, s: 0.42 };
    } else if (kind === "rival" && IM.Fight && IM.Fight.rivalFigur && IM.Raid.RIVALS[+id]) {
      make = function () {
        return IM.Fight.rivalFigur(+id);
      };
      view = { y: 4.35, d: 7.4, s: 0.42 };
    } else if (kind === "boss" && IM.Boss && IM.Boss.KINDS[+id] && IM.Assets && IM.Assets.has("golemBody")) {
      make = function () {
        return IM.Boss.model(IM.Boss.KINDS[+id]);
      };
      view = { fit: 0.8, s: 0.45, e: 0.8 };
    } else if (kind === "fi" && IM.Assets) {
      var fm = IM.Extra.fishModel(id);
      if (!IM.Assets.has(fm)) {
        W.late("assets_fische");
        return null;
      }
      make = function () {
        return IM.Assets.model(THREE, fm, 2);
      };
      view = { fit: 0.84, s: id === "kiste" ? 0.4 : 1.05, e: 0.6, p: id === "krebs" || id === "nebel" ? 0.75 : 0 };
    } else if (kind === "mnt" && IM.Play && IM.Play.RIG && IM.Play.RIG[id]) {
      if (IM.Play.RIG[id].pack && !IM.Assets.has(IM.Play.RIG[id].body)) {
        W.late(IM.Play.RIG[id].pack);
        return null;
      }
      make = function () {
        return IM.Play.makeMount(id).g;
      };
      view = { fit: 0.84, s: 0.75, e: 0.72 };
    } else if (kind === "obj" && /^(sh|kr|rg|hs)[A-Z]/.test(id) && IM.Assets && !IM.Assets.has(id)) {
      W.late(id.charAt(0) === "h" ? "assets_haus" : id.charAt(0) === "s" ? "assets_shop" : "assets_kraefte");
      return null;
    } else if (kind === "obj" && IM.Assets && IM.Assets.has(id)) {
      make = function () {
        return IM.Assets.model(THREE, id, 2);
      };
      view = { fit: id === "shStar" ? 0.72 : 0.86, s: 0.35, e: id === "shStar" ? 1.1 : /^rg/.test(id) ? 0.62 : 0.52 };
    }
    else if ((kind === "br" && F.brainrotDef(id)) || kind === "mg") {
      make = function () {
        return managerFigure(kind === "br" ? { Rarity: F.brainrotDef(id).Rarity, Brainrot: id, Look: 1 } : { Rarity: id, Name: "Otto", Look: 4711 + F.rarityIndex(id) * 97 });
      };
      view = kind === "br" ? { fit: 0.9, s: 0.45 } : { y: 4.35, d: 7.4, s: 0.42 };
    }
    if (!make) return null;
    if (!portraitQueue.some(function (q) { return q.key === key; })) portraitQueue[kind === "ei" ? "unshift" : "push"]({ key: key, make: make, view: view });
    return { key: key, url: null };
  };
  /** Bild einer Figur für Knöpfe: view = {y, d, s (Drehung)} */
  W.snap = function (make, view) {
    return W.portrait(null, make, view);
  };
  W.portrait = function (m, make, view) {
    if (!W.ok || contextLost) return null;
    var key = make ? "" : portraitKey(m);
    if (!make && portraitCache[key]) return portraitCache[key];
    try {
      if (!portrait) {
        portrait = { rt: new THREE.WebGLRenderTarget(256, 256, { samples: 4 }), scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 1, 0.5, 100) };
        portrait.rt.texture.encoding = THREE.sRGBEncoding;
        portrait.scene.add(new THREE.HemisphereLight(0xffffff, 0x8070a0, 1.0));
        var dl = new THREE.DirectionalLight(0xffffff, 1.4);
        dl.position.set(4, 8, 10);
        portrait.scene.add(dl);
        portrait.scene.environment = envTex;
      }
      Mdl.cam = null; // Porträt: immer feine Figur
      var fig = make ? make() : managerFigure(m);
      if (fig.userData.spark) fig.userData.spark.visible = false;
      if (fig.userData.ring) fig.userData.ring.visible = false;
      fig.traverse(function (o) {
        if (o.geometry === discGeoCache) o.visible = false;
      });
      var h = fig.userData.kind === "brainrot" ? fig.userData.height || 6 : 6.2;
      fig.rotation.y = 0.45;
      portrait.scene.add(fig);
      if (fig.userData.kind === "brainrot") Mdl.animBrainrot(fig, 0.3, false);
      else Mdl.animHuman(fig, 0.6, "idle", 0);
      var isBr = fig.userData.kind === "brainrot";
      var dist = isBr ? h * 2.0 + 2.5 : h * 1.18 + 1.5;
      var look = isBr ? h * 0.5 : h * 0.72;
      var side = 0;
      if (isBr) {
        // ganze Figur ins Bild: manche fliegen, manche sind sehr breit
        var bb = new THREE.Box3();
        fig.updateMatrixWorld(true);
        fig.traverseVisible(function (o) {
          if (o.isMesh && !(o.material && o.material.transparent && o.material.blending === THREE.AdditiveBlending)) bb.expandByObject(o);
        });
        if (!bb.isEmpty()) {
          look = (bb.min.y + bb.max.y) / 2;
          side = (bb.min.x + bb.max.x) / 2;
          var ext = Math.max(bb.max.y - bb.min.y, bb.max.x - bb.min.x);
          dist = ext * 1.8 + bb.max.z;
          h = ext;
        }
      }
      if (view) {
        fig.rotation.set(view.p || 0, view.s === undefined ? 0.45 : view.s, 0);
        look = view.y;
        dist = view.d;
        h = 0;
        if (view.fit) {
          var vb = new THREE.Box3();
          fig.updateMatrixWorld(true);
          fig.traverseVisible(function (o) {
            if (o.isMesh && !(o.material && o.material.transparent && o.material.blending === THREE.AdditiveBlending)) vb.expandByObject(o);
          });
          look = (vb.min.y + vb.max.y) / 2;
          side = (vb.min.x + vb.max.x) / 2;
          h = Math.max(vb.max.y - vb.min.y, vb.max.x - vb.min.x);
          dist = h * 1.95 * view.fit + Math.min(vb.max.z, h * 0.5);
        }
      }
      portrait.cam.position.set(side, look + h * 0.06, dist);
      portrait.cam.lookAt(side, look, 0);
      var prevTarget = renderer.getRenderTarget();
      var prevTM = renderer.toneMapping;
      var prevEnc = renderer.outputEncoding;
      var prevClear = renderer.getClearAlpha();
      var prevExp = renderer.toneMappingExposure;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      if (view && view.e) renderer.toneMappingExposure = view.e;
      renderer.setRenderTarget(portrait.rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(portrait.scene, portrait.cam);
      Mdl.cam = camera;
      var px = new Uint8Array(256 * 256 * 4);
      renderer.readRenderTargetPixels(portrait.rt, 0, 0, 256, 256, px);
      renderer.setRenderTarget(prevTarget);
      renderer.toneMapping = prevTM;
      renderer.toneMappingExposure = prevExp;
      renderer.outputEncoding = prevEnc;
      renderer.setClearColor(0x000000, prevClear);
      portrait.scene.remove(fig);
      disposeTree(fig);
      var cv = canvas2d(256, 256);
      if (!cv.g) return null;
      var img = cv.g.createImageData(256, 256);
      for (var y = 0; y < 256; y++) {
        var src = (255 - y) * 256 * 4;
        img.data.set(px.subarray(src, src + 256 * 4), y * 256 * 4);
      }
      cv.g.putImageData(img, 0, 0);
      var url = cv.cv.toDataURL("image/png");
      if (make) return url;
      var keys = Object.keys(portraitCache);
      if (keys.length > 140) delete portraitCache[keys[0]];
      portraitCache[key] = url;
      return url;
    } catch (e) {
      return null;
    }
  };

  // ---- Funkeln um Manager mit Mutation & Animation der Manager ----
  var mgrSparkT = 0;
  function animateManagers(dt, now) {
    mgrSparkT += dt;
    var doSpark = mgrSparkT > 0.25;
    if (doSpark) mgrSparkT = 0;
    Object.keys(mgrFigs).forEach(function (key) {
      var g = mgrFigs[key].g;
      var m = F.managerFor(G.data, key);
      var active = !!(m && m.ActiveUntil > now);
      if (g.userData.kind === "brainrot") Mdl.animBrainrot(g, clock + key.length, active);
      else Mdl.animHuman(g, active ? clock * 3 : clock + key.length * 0.7, active ? "cheer" : "idle", 0);
      if (g.userData.face) Mdl.faceTick(g, dt);
      if (g.userData.ring) g.userData.ring.rotation.z = clock * 0.8;
      if (doSpark && g.userData.mutation) {
        emitParticles("spark", g.position.x, g.position.y + 2 + Math.random() * 4, g.position.z, 1, { color: g.userData.mutColor || 0xffffff, speed: 1.5, up: 2, life: 1.0, size: 0.35, gravity: -1, spread: 3.5 });
      }
    });
    Object.keys(marketFigs).forEach(function (uid) {
      var mf = marketFigs[uid];
      if (mf.g.userData.ring) mf.g.userData.ring.rotation.z = clock * 0.8;
      if (doSpark && mf.g.userData.mutation && Math.random() < 0.5) {
        emitParticles("spark", mf.g.position.x, 2 + Math.random() * 4, mf.g.position.z, 1, { color: mf.g.userData.mutColor || 0xffffff, speed: 1.5, up: 2, life: 0.9, size: 0.3, gravity: -1, spread: 3 });
      }
    });
  }

  // Sonne folgt dem Spieler (scharfe Schatten in der Nähe)
  var sunOffset = null;
  var shadowAt = 0;
  function updateSun() {
    if (!sunLight) return;
    var t = W.cine && W.cine.focus ? W.cine.focus : W.mineView ? camTarget : player.p;
    var cx = t.x, cz = t.z;
    var Z = IM.Zones && IM.Zones.cur;
    if (Q < 2 && Z) {
      cx = Math.round(cx / 40) * 40;
      cz = Math.round(cz / 40) * 40;
      if (sunLight.target.position.x !== cx || sunLight.target.position.z !== cz) shadowAt = -99;
    } else if (Q < 2) {
      cx = 0;
      cz = 40;
    } else {
      // auf Texel-Raster einrasten (kein Flimmern)
      var step = (2 * 75) / sunLight.shadow.mapSize.x;
      cx = Math.round(cx / step) * step;
      cz = Math.round(cz / step) * step;
    }
    if (onStage()) {
      // Bühne im Film: Licht von vorn oben, egal wie spät es draußen ist
      var fx = camera.position.x - 0.35 * camera.position.z, fz = camera.position.z + 0.35 * camera.position.x;
      var fl = Math.max(0.01, Math.hypot(fx, fz));
      sunLight.position.set(cx + (fx / fl) * 110, 120, cz + (fz / fl) * 110);
    } else sunLight.position.set(cx + sunOffset.x, sunOffset.y, cz + sunOffset.z);
    sunLight.target.position.set(cx, 0, cz);
    sunLight.target.updateMatrixWorld();
    // mittlere Stufe: Schatten nur alle paar Sekunden neu zeichnen
    if (Q === 2) {
      shadowOdd = !shadowOdd;
      if (shadowOdd) renderer.shadowMap.needsUpdate = true;
    }
    if (Q === 1 && clock - shadowAt > 6) {
      shadowAt = clock;
      renderer.shadowMap.needsUpdate = true;
    }
  }
  function onStage() {
    return !!(IM.Cinema && IM.Cinema.active() && camera.position.y > 640 && camera.position.y < 780 && Math.abs(camera.position.x) < 60 && Math.abs(camera.position.z) < 60);
  }
  // Himmel & Licht abdunkeln (Ultimate-Szenen, Brainrots ...)
  var darkWas = 0;
  function applyDark(dt) {
    var Vx = IM.Vfx;
    var S = IM.Sky;
    if (S) S.tick(dt);
    var d = Vx ? (Vx._dark || darkWas !== 0 ? Vx.darkness(dt) : 0) : 0;
    var o = S ? S.out : { sun: 2.1, hemi: 0.6, exp: 0.95 };
    darkWas = d;
    if (sunLight) sunLight.intensity = o.sun * (1 - 0.86 * d);
    if (hemiLight) hemiLight.intensity = o.hemi * (1 - 0.7 * d);
    if (W.sky && W.sky.material && W.sky.material.uniforms && W.sky.material.uniforms.uDim) W.sky.material.uniforms.uDim.value = 1 - 0.93 * d;
    if (scene.fog) {
      if (o.fog) {
        scene.fog.color.copy(o.fog).multiplyScalar(1 - 0.93 * d);
        if (scene.fog.density !== undefined) scene.fog.density = o.dens;
      }
    }
    
    darkExp = o.exp * (1 - 0.45 * d);
    if (sunLight && onStage()) {
      sunLight.color.setHex(0xfff2e2);
      sunLight.intensity = 2.3;
      hemiLight.color.setHex(0xdfe6ff);
      hemiLight.groundColor.setHex(0x6a5a8a);
      hemiLight.intensity = 0.75;
      darkExp = 0.92;
    }
    renderer.toneMappingExposure = darkExp;
  }
  var darkExp = 0.95;

  // Spieler-Aussehen nach dem Namen
  function syncPlayerLook() {
    var key = IM.Look.key();
    if (key === player.lookSeed) return;
    player.lookSeed = key;
    var old = player.model;
    var nm = Mdl.human(IM.Look.mine(), { hi: true });
    nm.position.copy(old.position);
    nm.rotation.copy(old.rotation);
    dynGroup.remove(old);
    disposeTree(old);
    dynGroup.add(nm);
    player.model = nm;
  }



  // ---- Andere Spieler (Mehrspieler) ----
  var remote = {}; // id -> { g, label, nameEl, bubble, ... }
  var selfBubble = null;
  function remoteLabelHtml(p) {
    var hp = p.hp !== undefined && p.hp < 100 && !(p.flags & 2) ? '<span class="mob-hp"><i style="width:' + p.hp + '%"></i></span>' : "";
    return '<span class="wl-pname">' + (p.flags & 2 ? "💫 " : p.flags & 4 ? "🥷 " : "") + esc(p.name) + '</span><span class="wl-plv">Lv ' + p.level + "</span>" + hp;
  }
  function syncRemote(dt) {
    var N = IM.Net;
    if (!N || !N.peers) return;
    var list = N.peers();
    var t = Date.now() / 1000;
    Object.keys(remote).forEach(function (id) {
      if (!list[id] || !list[id].name) {
        var r = remote[id];
        dynGroup.remove(r.g);
        disposeTree(r.g);
        removeLabel(r.label);
        if (IM.Play) IM.Play.remoteGone(r);
        delete remote[id];
      }
    });
    // nur die nächsten 24 Spieler als Figur zeigen (schnell auf iPad)
    var ids = Object.keys(list).filter(function (id) {
      return list[id].name;
    });
    if (ids.length > 24) {
      ids.sort(function (a, b) {
        var pa = list[a], pb = list[b];
        return Math.hypot(pa.x - player.p.x, pa.z - player.p.z) - Math.hypot(pb.x - player.p.x, pb.z - player.p.z);
      });
    }
    ids.forEach(function (id, i) {
      var p = list[id];
      var r = remote[id];
      if (i >= 24) {
        if (r) r.g.visible = false;
        return;
      }
      var seed = p.name + "|" + (p.look || "");
      if (r && r.seed !== seed) {
        dynGroup.remove(r.g);
        disposeTree(r.g);
        removeLabel(r.label);
        delete remote[id];
        r = null;
      }
      if (!r) {
        var g = Mdl.human(IM.Look.of(p.name, p.look));
        g.position.set(p.x, p.y, p.z);
        dynGroup.add(g);
        var L = addLabel("wl-player", remoteLabelHtml(p), p.x, p.y + 7.2, p.z, 140);
        r = remote[id] = { g: g, label: L, seed: seed, phase: 0, sig: "", bubbleText: "", x: p.x, y: p.y, z: p.z };
      }
      var hidden = !!(W.hideRemote && W.hideRemote[id]);
      r.g.visible = !hidden;
      r.label.hideFight = hidden;
      if (hidden) return;
      var sig = p.name + "|" + p.level + "|" + (p.chatUntil > t ? p.chat : "") + "|" + p.hp + "|" + (p.flags & 6);
      if (sig !== r.sig) {
        r.sig = sig;
        var bub = p.chatUntil > t ? '<div class="wl-bubble">' + esc(p.chat) + "</div>" : "";
        r.label.el.innerHTML = bub + remoteLabelHtml(p);
      }
      var rs = p.size || 1;
      if (r.size !== rs) {
        r.size = rs;
        r.g.scale.setScalar(rs);
      }
      // weich hinterherlaufen
      var k = 1 - Math.exp(-dt * 10);
      var dx = p.x - r.g.position.x;
      var dz = p.z - r.g.position.z;
      var far = Math.abs(dx) > 25 || Math.abs(dz) > 25 || Math.abs(p.y - r.g.position.y) > 25;
      if (far) r.g.position.set(p.x, p.y, p.z);
      else {
        r.g.position.x += dx * k;
        r.g.position.y += (p.y - r.g.position.y) * k;
        r.g.position.z += dz * k;
      }
      var da = p.face - r.g.rotation.y;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      r.g.rotation.y += da * k;
      var moving = Math.sqrt(dx * dx + dz * dz) > 0.08 || p.anim === 1;
      r.phase += dt * (moving ? 12 : 1);
      if (IM.Play && IM.Play.ready() && IM.Play.remote(r, p, dt, clock)) {
        /* Tänze, Gleiter, Reittiere */
      } else if (p.anim === 2) Mdl.animHuman(r.g, r.phase, "climb", 0.8);
      else if (p.anim === 3) Mdl.animHuman(r.g, r.phase, "jump", 1);
      else if (moving) Mdl.animHuman(r.g, r.phase, "walk", 1);
      else Mdl.animHuman(r.g, clock + i, p.chatUntil > t ? "cheer" : "idle", 0);
      Mdl.blendHuman(r.g, dt, 16);
      r.label.pos.set(r.g.position.x, r.g.position.y + 7.2, r.g.position.z);
    });
    // eigene Sprechblase
    var selfTxt = N.selfChatUntil > t ? N.selfChat : "";
    if (selfTxt) {
      if (!selfBubble) selfBubble = addLabel("wl-player wl-self", "", 0, 0, 0, 400);
      if (selfBubble.txt !== selfTxt) {
        selfBubble.txt = selfTxt;
        selfBubble.el.innerHTML = '<div class="wl-bubble">' + esc(selfTxt) + "</div>";
      }
      selfBubble.pos.set(player.p.x, player.p.y + 7.4, player.p.z);
    } else if (selfBubble) {
      removeLabel(selfBubble);
      selfBubble = null;
    }
    var pc = IM.Brawl ? IM.Brawl.code() : -1;
    if (pc < 0) pc = IM.Play && IM.Play.ready() ? IM.Play.code() : -1;
    var anim = pc >= 0 ? pc : player.climbing ? 2 : !player.onGround ? 3 : player.speed > 0.05 ? 1 : 0;
    N.tick(dt, { x: player.p.x, y: player.p.y, z: player.p.z, face: player.face, anim: anim });
  }
  /** gezeigte Stelle eines Mitspielers (für getragene Manager) */
  W.remoteAt = function (id) {
    var r = remote[id];
    return r && r.g.visible ? { x: r.g.position.x, y: r.g.position.y, z: r.g.position.z, ry: r.g.rotation.y } : null;
  };
  W.remoteCount = function () {
    return Object.keys(remote).length;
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
    removeChest();
  };

  // Tag & Nacht, Wetter (sky3d.js)
  function initSky() {
    var am = IM.Assets && IM.Assets.mats ? IM.Assets.mats(THREE, Q) : null;
    var glows = [];
    [Mdl.mats.glow, am && am.glow].forEach(function (m) {
      if (m) glows.push({ m: m, r: m.color.r, g: m.color.g, b: m.color.b });
    });
    IM.Sky.init({
      T: THREE,
      scene: scene,
      camera: camera,
      Q: Q,
      sun: sunLight,
      hemi: hemiLight,
      amb: ambLight,
      sunOffset: sunOffset,
      sky: W.sky,
      clouds: W.clouds,
      time: timeUniform,
      player: player,
      glows: glows,
      lamps: W.scenery.lamps,
      arena: IM.Scenery.ARENA,
      pointScale: function () {
        // Bildpunkte pro Welteinheit in Entfernung 1
        return (renderer.domElement.height || 600) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      },
    });
  }

  // Wer herumsteht, macht kleine Gesten (umschauen, strecken, hüpfen ...)
  var idle = { act: null, t: 0, dur: 2, wait: 7 };
  function idleFigure(M, dt) {
    if (idle.act) {
      idle.t += dt / idle.dur;
      if (idle.t < 1) {
        Mdl.animHuman(M, idle.t, idle.act, 1);
        return;
      }
      idle.act = null;
      idle.wait = 6 + Math.random() * 7;
    }
    idle.wait -= dt;
    if (idle.wait < 0 && Mdl.IDLE_ACTS && !W.cine) W.gesture(Mdl.IDLE_ACTS[Math.floor(Math.random() * Mdl.IDLE_ACTS.length)], 2.4);
    animFigure(M, clock, 0, false);
  }
  /** Eigene Figur macht eine Geste (nur im Stehen) */
  W.gesture = function (name, dur) {
    idle.act = name;
    idle.t = 0;
    idle.dur = dur || 2;
  };

  var occAt = 0;
  var cineHid = false;
  function fightOn() {
    return !!(W.combatHook && W.combatHook.active());
  }
  var behindAt = 0;
  W.frame = function () {
    if (!W.ok || !G.data) return;
    var nowMs = root.performance && root.performance.now ? root.performance.now() : Date.now();
    var dt = lastFrame ? (nowMs - lastFrame) / 1000 : 0.016;
    lastFrame = nowMs;
    // langsame Geräte: bis 0,1 s pro Bild in kleinen Schritten rechnen
    dt = clamp(dt, 0, 0.1);
    if (W.cine) {
      W.cine.real = dt; // der Film selbst läuft in echter Zeit
      dt *= W.cine.ts === undefined ? 1 : W.cine.ts; // Zeitlupe
    }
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
    var fighting = fightOn();
    var M = player.model;
    if (fighting) {
      // Kampf: Bewegung, Figur und Gegner steuert fight3d.js
      try {
        W.combatHook.update(dt);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    } else {
      var steps = Math.max(1, Math.ceil(dt / (1 / 30)));
      for (var si = 0; si < steps; si++) stepPlayer(dt / steps);
      // Spielerfigur
      M.position.copy(player.p);
      M.rotation.y = player.face;
      if (M.userData.tuned !== W.tune.size) {
        if (M.userData.tune0 === undefined) M.userData.tune0 = M.scale.x;
        M.userData.tuned = W.tune.size;
        M.scale.setScalar(M.userData.tune0 * W.tune.size);
      }
      player.phase += dt * (6 + 8 * Math.min(1.6, player.speed));
      var pp = (IM.Brawl && IM.Brawl.pose()) || (IM.Play && IM.Play.ready() ? IM.Play.pose() : null);
      if (pp) animFigure(M, pp.t, pp.amt === undefined ? 1 : pp.amt, false, pp.mode);
      else if (player.climbing) animFigure(M, player.phase, player.speed > 0 ? 0.8 : 0.0, false, "climb");
      else if (!player.onGround) animFigure(M, player.phase, 1, false, "jump");
      else if (player.speed > 0.05) animFigure(M, player.phase, Math.min(1, player.speed), false);
      else if (W.playerAct) animFigure(M, clock * 8.5, 1, false, W.playerAct);
      else idleFigure(M, dt);
      if (player.speed > 0.05 || !player.onGround || pp) {
        idle.act = null;
        idle.wait = 7;
      }
      if (M.userData.limbs) Mdl.blendHuman(M, dt, IM.Brawl && IM.Brawl.me.atk ? 34 : 18);
      if (IM.Play && IM.Play.ready()) IM.Play.frame(M, dt);
    }
    // Schatten auf dem Boden darunter
    var groundY = findGroundBelow();
    player.shadow.visible = Q < 2 && groundY !== null && !player.climbing;
    if (groundY !== null) player.shadow.position.set(player.p.x, groundY + 0.05, player.p.z);
    IM.Belt.tick(dt, player);
    if (IM.Meteor) IM.Meteor.tick(dt, clock);
    if (IM.Play) IM.Play.tick(dt, clock);
    if (IM.Zones) IM.Zones.tick(dt, clock);
    if (IM.Brawl) IM.Brawl.tick(dt);
    syncPlayerLook();
    if (!(IM.Zones && IM.Zones.cur)) {
      syncMarket(now);
      animateMine(now, dt);
      animateManagers(dt, now);
      syncChest(dt);
    }
    updateGuide();
    updateParticles(dt);
    updateCounterEggs(dt);
    processPortraitQueue();
    try {
      syncRemote(dt);
    } catch (err) {
      if (root.console) root.console.error(err);
    }
    timeUniform.value = clock;
    watchFps(dt);
    updatePets(dt);
    updateCamera(dt);
    if (grassMesh && Q > 0) {
      // Feld etwas vor die Kamera schieben, uP = Figur (Höhe in y)
      camera.getWorldDirection(grassF);
      var gl = Math.hypot(grassF.x, grassF.z) || 1;
      grassU.uC.value.set(camera.position.x + (grassF.x / gl) * grassU.uS.value * 0.34, camera.position.z + (grassF.z / gl) * grassU.uS.value * 0.34);
      var gp = player.p || grassF;
      grassU.uP.value.set(gp.x, gp.y, gp.z);
      fernU.uC.value.set(camera.position.x + (grassF.x / gl) * fernU.uS.value * 0.4, camera.position.z + (grassF.z / gl) * fernU.uS.value * 0.4);
      fernU.uN.value.set(grassU.uC.value.x, grassU.uC.value.y, grassU.uS.value * 0.5);
      // im Duell steht man auf Sand: Wiese aus, alle Kraft für den Kampf
      grassMesh.visible = flowerMesh.visible = fernMesh.visible = !(IM.Zones && IM.Zones.cur) && !(IM.Fight && IM.Fight.active && IM.Fight.active());
    }
    if (nowMs - occAt > 120) {
      occAt = nowMs;
      updateOcclusion();
    }
    updateLabels();
    renderPrompt(dt);
    if (W.sky) W.sky.position.copy(camera.position);
    IM.Scenery.update(clock, camera);
    if (W.combatHook && W.combatHook.tick) {
      try {
        W.combatHook.tick(dt);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    if (IM.Vfx) IM.Vfx.tick(dt);
    // im Film spielt ein Double: die echte Figur samt Reittier ausblenden
    var hideMe = !!(W.cine && W.cine.hideMe);
    if (hideMe || cineHid) {
      player.model.visible = !hideMe;
      if (hideMe) player.shadow.visible = false;
      if (IM.Play && IM.Play.hideMount) IM.Play.hideMount(hideMe);
      cineHid = hideMe;
    }
    applyDark(dt);
    if (IM.Zones && IM.Zones.cur) IM.Zones.late();
    updateSun();
    // Hinter einem offenen Fenster reichen wenige Bilder – so bleibt das Menü flüssig
    var behind = !!U.panel && !fighting && !W.cine && !W.shot;
    if (behind && nowMs - behindAt < 160) return;
    behindAt = nowMs;
    if (!contextLost && !W.noDraw) {
      IM.Scenery.reflect(renderer, scene, camera, dt, [grassMesh, flowerMesh, fernMesh, player.model, IM.Scenery.built && IM.Scenery.built.lake]);
      if (usePost) renderPost();
      else renderer.render(scene, camera);
      if (W.shot) {
        // Foto: direkt nach dem Zeichnen, sonst ist das Bild leer
        var shotCb = W.shot;
        W.shot = null;
        shotCb(renderer.domElement);
      }
    }
  };

  function findGroundBelow() {
    var P = player.p;
    var best = null;
    var lists = solidLists();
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

  // Für fight3d.js (Arena-Kämpfe)
  W.internals = function () {
    return {
      THREE: THREE,
      scene: scene,
      camera: camera,
      dynGroup: dynGroup,
      player: player,
      cam: cam,
      input: input,
      Q: Q,
      time: timeUniform,
      labelsLayer: labelsLayer,
      addLabel: addLabel,
      removeLabel: removeLabel,
      animFigure: animFigure,
      disposeTree: disposeTree,
      spot: chestSpotPos,
      renderer: renderer,
      staticGroup: staticGroup,
      fernGeo: fernGeo,
      grass: function () {
        return grassMesh;
      },
      sceneryApi: sceneryApi,
      blocked: function (x, y, z) {
        return !!hitAny(x, y, z);
      },
      clearInput: clearInput,
      clock: function () {
        return clock;
      },
    };
  };

  // Für Tests
  W.debug = {
    player: player,
    cam: cam,
    input: input,
    teleport: function (x, y, z) {
      player.p.set(x, y, z);
      if (IM.Zones && IM.Zones.moved) IM.Zones.moved();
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
