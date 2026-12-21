/*
  models3d.js - Figuren, Brainrots, Truhen (Three.js)
  ====================================================
  Alles wird aus einfachen Formen gebaut und pro Figur zu wenigen
  Meshes zusammengefasst (schnell auf Handy/iPad).
  - human(look): Menschen mit Gesicht, Frisur, Hut, Outfit
  - lookFor(seed, rarity, opts): jeder Manager sieht anders aus
  - brainrot(id): eigenes Modell für jeden Brainrot
  - Mutationen (Gold, Diamant, Lava, Galaxie, Regenbogen) färben das Modell
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var THREE = null;
  var M = { ready: false, quality: 2 };
  var doc = root.document;

  // ------------------------------------------------------------------
  // Hilfen
  // ------------------------------------------------------------------
  function rng(seed) {
    var s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return function (a, b) {
      s = (s * 16807) % 2147483647;
      var f = (s - 1) / 2147483646;
      return a === undefined ? f : a + (b - a) * f;
    };
  }
  M.rng = rng;
  function pick(r, list) {
    return list[Math.floor(r() * list.length) % list.length];
  }
  function hashStr(s) {
    var h = 2166136261;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) || 1;
  }
  M.hash = hashStr;
  function lum(hex) {
    return (0.3 * ((hex >> 16) & 255) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255)) / 255;
  }
  function lerpHex(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    var r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
    var g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
    var bl = (a & 255) + ((b & 255) - (a & 255)) * t;
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
  }
  function hsl(h, s, l) {
    var c = new THREE.Color();
    c.setHSL(((h % 1) + 1) % 1, s, l);
    return c.getHex();
  }
  M.lerpHex = lerpHex;

  // ------------------------------------------------------------------
  // Materialien (PBR je nach Grafikstufe)
  // ------------------------------------------------------------------
  M.mats = {};
  function makeMats() {
    var low = M.quality <= 0;
    function std(rough, metal, extra) {
      var o = { vertexColors: true };
      if (low) return new THREE.MeshLambertMaterial(o);
      o.roughness = rough;
      o.metalness = metal;
      if (extra) for (var k in extra) o[k] = extra[k];
      return new THREE.MeshStandardMaterial(o);
    }
    M.mats.std = std(0.78, 0.0);
    M.mats.gloss = std(0.32, 0.0);
    M.mats.metal = std(0.28, 0.95);
    M.mats.glass = std(0.06, 0.25, { envMapIntensity: 2.2 });
    M.mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    M.mats.glow.color.setRGB(2.2, 2.2, 2.2); // > 1 => leuchtet (Bloom)
    M.mats.glow.toneMapped = true;
    M.matList = [M.mats.std, M.mats.gloss, M.mats.metal, M.mats.glass, M.mats.glow];
  }
  M.setEnv = function (env) {
    (M.matList || []).forEach(function (m) {
      if (m.isMeshStandardMaterial) {
        m.envMap = env;
        m.needsUpdate = true;
      }
    });
    Object.keys(faceMats).forEach(function (k) {
      var fm = faceMats[k];
      if (fm.isMeshStandardMaterial) {
        fm.envMap = env;
        fm.needsUpdate = true;
      }
    });
  };

  // ------------------------------------------------------------------
  // Merger: viele Formen -> wenige Meshes (je Material eins)
  // ------------------------------------------------------------------
  var GEO = {};
  // Abgerundete Kiste (Einheitsgröße), r = Rundung, steps = Unterteilung der Rundung
  function roundedBoxArrays(r, steps) {
    var cs = [];
    var k;
    for (k = 0; k <= steps; k++) cs.push(-0.5 + (r * k) / steps);
    for (k = steps; k >= 0; k--) cs.push(0.5 - (r * k) / steps);
    var P = [];
    var N = [];
    var lim = 0.5 - r;
    function proj(x, y, z) {
      var ix = Math.max(-lim, Math.min(lim, x));
      var iy = Math.max(-lim, Math.min(lim, y));
      var iz = Math.max(-lim, Math.min(lim, z));
      var dx = x - ix;
      var dy = y - iy;
      var dz = z - iz;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= l;
      dy /= l;
      dz /= l;
      return [ix + dx * r, iy + dy * r, iz + dz * r, dx, dy, dz];
    }
    // 6 Seiten: Achse a ist die Normale, u/v laufen über die Fläche
    var faces = [
      [0, 1, 2, 1],
      [0, 2, 1, -1],
      [1, 2, 0, 1],
      [1, 0, 2, -1],
      [2, 0, 1, 1],
      [2, 1, 0, -1],
    ];
    faces.forEach(function (f) {
      var a = f[0];
      var u = f[1];
      var v = f[2];
      var sg = f[3];
      function vert(i, j) {
        var c = [0, 0, 0];
        c[a] = 0.5 * sg;
        c[u] = cs[i];
        c[v] = cs[j];
        return proj(c[0], c[1], c[2]);
      }
      for (var i = 0; i < cs.length - 1; i++) {
        for (var j = 0; j < cs.length - 1; j++) {
          if (cs[i + 1] - cs[i] < 1e-6 || cs[j + 1] - cs[j] < 1e-6) continue;
          var q = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)];
          var tri = [0, 1, 2, 0, 2, 3]; // u x v zeigt immer nach außen
          for (var t = 0; t < 6; t++) {
            var w = q[tri[t]];
            P.push(w[0], w[1], w[2]);
            N.push(w[3], w[4], w[5]);
          }
        }
      }
    });
    return { p: new Float32Array(P), n: new Float32Array(N) };
  }
  function geoArrays(name) {
    if (GEO[name]) return GEO[name];
    var g;
    if (name === "rbox") return (GEO[name] = roundedBoxArrays(0.16, M.quality <= 0 ? 1 : 3));
    if (name === "rboxL") return (GEO[name] = roundedBoxArrays(0.22, M.quality <= 0 ? 2 : 4));
    var lowQ = M.quality <= 0;
    if (name === "box") g = new THREE.BoxGeometry(1, 1, 1);
    else if (name === "ball") g = new THREE.IcosahedronGeometry(0.5, lowQ ? 0 : 1);
    else if (name === "ball2") g = new THREE.IcosahedronGeometry(0.5, lowQ ? 1 : 2);
    else if (name === "cyl") g = new THREE.CylinderGeometry(0.5, 0.5, 1, lowQ ? 8 : 14);
    else if (name === "cone") g = new THREE.CylinderGeometry(0, 0.5, 1, lowQ ? 7 : 12);
    else if (name === "tube") g = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true);
    else if (name === "tor") g = new THREE.TorusGeometry(0.5, 0.08, 6, 28);
    var ni = g.index ? g.toNonIndexed() : g;
    GEO[name] = { p: ni.attributes.position.array, n: ni.attributes.normal.array };
    return GEO[name];
  }

  var tm4, tn3, tq, te, ts, tp, tv, tc;
  function Merger(colorFn) {
    this.b = {};
    this.colorFn = colorFn || null;
  }
  Merger.prototype.add = function (geo, cx, cy, cz, sx, sy, sz, hex, rx, ry, rz, mat, keep) {
    mat = mat || "std";
    if (this.colorFn && !keep) {
      var res = this.colorFn(hex, cy, mat, cx, cz);
      hex = res[0];
      mat = res[1];
    }
    var bucket = this.b[mat] || (this.b[mat] = { p: [], n: [], c: [] });
    var A = geoArrays(geo);
    tp.set(cx, cy, cz);
    te.set(rx || 0, ry || 0, rz || 0);
    tq.setFromEuler(te);
    ts.set(sx, sy, sz);
    tm4.compose(tp, tq, ts);
    tn3.getNormalMatrix(tm4);
    tc.setHex(hex);
    var P = bucket.p, N = bucket.n, Cc = bucket.c;
    for (var i = 0; i < A.p.length; i += 3) {
      tv.set(A.p[i], A.p[i + 1], A.p[i + 2]).applyMatrix4(tm4);
      P.push(tv.x, tv.y, tv.z);
      tv.set(A.n[i], A.n[i + 1], A.n[i + 2]).applyMatrix3(tn3).normalize();
      N.push(tv.x, tv.y, tv.z);
      Cc.push(tc.r, tc.g, tc.b);
    }
    return this;
  };
  // Blender-Teil einfügen. std/gloss werden mit hex eingefärbt, fix/metal/glow behalten ihre Farbe.
  var ASSET_PARTS = [["std", "std", true], ["gloss", "gloss", true], ["fix", "std", false], ["metal", "metal", false], ["glow", "glow", false]];
  var tcA = null;
  Merger.prototype.asset = function (name, cx, cy, cz, hex, ry, sc, keep) {
    var As = IM.Assets;
    var self = this;
    if (!tcA) tcA = new THREE.Color();
    ASSET_PARTS.forEach(function (pp) {
      var g = As.geo(THREE, name, pp[0]);
      if (!g) return;
      var pos = g.attributes.position.array;
      var nor = g.attributes.normal.array;
      var col = g.attributes.color.array;
      var idx = g.index.array;
      tp.set(cx, cy, cz);
      te.set(0, ry || 0, 0);
      tq.setFromEuler(te);
      ts.set(sc || 1, sc || 1, sc || 1);
      tm4.compose(tp, tq, ts);
      tn3.getNormalMatrix(tm4);
      var tint = pp[2];
      var h = hex === undefined ? 0xffffff : hex;
      tc.setHex(h);
      for (var t = 0; t < idx.length; t += 3) {
        var mat = pp[1];
        var mutated = false;
        if (self.colorFn && !keep) {
          var i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
          tv.set((pos[i0] + pos[i1] + pos[i2]) / 3, (pos[i0 + 1] + pos[i1 + 1] + pos[i2 + 1]) / 3, (pos[i0 + 2] + pos[i1 + 2] + pos[i2 + 2]) / 3).applyMatrix4(tm4);
          var res = self.colorFn(tint ? h : 0xffffff, tv.y, mat, tv.x, tv.z);
          mat = res[1];
          tcA.setHex(res[0]);
          mutated = true;
        }
        var bucket = self.b[mat] || (self.b[mat] = { p: [], n: [], c: [] });
        for (var k = 0; k < 3; k++) {
          var j = idx[t + k] * 3;
          tv.set(pos[j], pos[j + 1], pos[j + 2]).applyMatrix4(tm4);
          bucket.p.push(tv.x, tv.y, tv.z);
          tv.set(nor[j], nor[j + 1], nor[j + 2]).applyMatrix3(tn3).normalize();
          bucket.n.push(tv.x, tv.y, tv.z);
          if (mutated) {
            var lm = col[j] * 0.3 + col[j + 1] * 0.59 + col[j + 2] * 0.11;
            if (mat === "glow") lm = 1;
            bucket.c.push(tcA.r * lm, tcA.g * lm, tcA.b * lm);
          } else if (tint) bucket.c.push(col[j] * tc.r, col[j + 1] * tc.g, col[j + 2] * tc.b);
          else bucket.c.push(col[j], col[j + 1], col[j + 2]);
        }
      }
    });
    return this;
  };
  /** Kiste von (x0,y0,z0) bis (x1,y1,z1) */
  Merger.prototype.box = function (x0, y0, z0, x1, y1, z1, hex, mat, keep) {
    return this.add("box", (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), hex, 0, 0, 0, mat, keep);
  };
  /** abgerundete Kiste */
  Merger.prototype.rbox = function (x0, y0, z0, x1, y1, z1, hex, mat, keep) {
    return this.add("rbox", (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), hex, 0, 0, 0, mat, keep);
  };
  Merger.prototype.empty = function () {
    for (var k in this.b) if (this.b[k].p.length) return false;
    return true;
  };
  /** Ein Objekt mit einem Mesh pro Material */
  Merger.prototype.build = function (shadow) {
    var grp = new THREE.Group();
    var self = this;
    Object.keys(this.b).forEach(function (k) {
      var bk = self.b[k];
      if (!bk.p.length) return;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(bk.p, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(bk.n, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(bk.c, 3));
      geo.computeBoundingSphere();
      var mesh = new THREE.Mesh(geo, M.mats[k] || M.mats.std);
      mesh.castShadow = shadow !== false && k !== "glow";
      mesh.receiveShadow = false;
      mesh.userData.mat = k;
      grp.add(mesh);
    });
    return grp;
  };
  M.Merger = Merger;

  // ------------------------------------------------------------------
  // Mutationen: Farben & Material umstellen
  // ------------------------------------------------------------------
  function mutationFn(id, height) {
    if (!id) return null;
    height = height || 6;
    if (id === "Gold") {
      return function (hex) {
        return [lerpHex(0x8a5a00, 0xffe27a, lum(hex) * 1.15), "metal"];
      };
    }
    if (id === "Diamond") {
      return function (hex) {
        return [lerpHex(0x48b8e0, 0xeafcff, lum(hex) * 1.2), "glass"];
      };
    }
    if (id === "Lava") {
      return function (hex, y, mat, x, z) {
        var n = Math.sin(x * 3.1 + y * 2.3) * Math.cos(z * 2.7 - y * 1.9);
        if (n > 0.45) return [lerpHex(0xff4a00, 0xffc040, n - 0.45), "glow"];
        return [lerpHex(0x1e0a06, 0x6a2410, lum(hex)), "std"];
      };
    }
    if (id === "Galaxy") {
      return function (hex, y, mat, x, z) {
        var n = Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1;
        if (n > 0.86) return [n > 0.95 ? 0xffffff : 0xb0a0ff, "glow"];
        return [lerpHex(0x14062e, 0x6a3ad0, lum(hex) * 0.9 + (y / height) * 0.2), "gloss"];
      };
    }
    if (id === "Rainbow") {
      return function (hex, y) {
        return [hsl(y / height + lum(hex) * 0.15, 0.9, 0.45 + lum(hex) * 0.2), "gloss"];
      };
    }
    return null;
  }
  M.mutationFn = mutationFn;

  // ------------------------------------------------------------------
  // Gesichter (Canvas-Textur)
  // ------------------------------------------------------------------
  var faceMats = {};
  function faceMaterial(f) {
    var key = [f.eye, f.eyeColor, f.mouth, f.brow, f.blush ? 1 : 0, f.glasses, f.stache ? f.stache : 0, f.freckles ? 1 : 0].join("|");
    if (faceMats[key]) return faceMats[key];
    var c = doc.createElement("canvas");
    c.width = c.height = 128;
    var x = c.getContext("2d");
    function hx(n) {
      return "#" + ("000000" + n.toString(16)).slice(-6);
    }
    x.lineCap = "round";
    x.lineJoin = "round";
    // Wangen
    if (f.blush) {
      x.fillStyle = "rgba(255,110,130,0.38)";
      x.beginPath();
      x.ellipse(26, 82, 12, 7, 0, 0, Math.PI * 2);
      x.ellipse(102, 82, 12, 7, 0, 0, Math.PI * 2);
      x.fill();
    }
    if (f.freckles) {
      x.fillStyle = "rgba(140,80,40,0.45)";
      [[24, 76], [32, 80], [28, 86], [96, 76], [104, 80], [100, 86]].forEach(function (p) {
        x.beginPath();
        x.arc(p[0], p[1], 2, 0, Math.PI * 2);
        x.fill();
      });
    }
    // Augen
    [40, 88].forEach(function (ex, side) {
      if (f.eye === "happy") {
        x.strokeStyle = "#2a1a14";
        x.lineWidth = 7;
        x.beginPath();
        x.arc(ex, 62, 11, Math.PI * 1.1, Math.PI * 1.9);
        x.stroke();
        return;
      }
      var big = f.eye === "big";
      var rw = big ? 15 : 12, rh = big ? 18 : 15;
      x.fillStyle = "#ffffff";
      x.beginPath();
      x.ellipse(ex, 60, rw, rh, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = hx(f.eyeColor);
      x.beginPath();
      x.arc(ex + (side ? -1 : 1), 62, big ? 11 : 9, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#101018";
      x.beginPath();
      x.arc(ex + (side ? -1 : 1), 62, big ? 6 : 5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#ffffff";
      x.beginPath();
      x.arc(ex + (side ? -1 : 1) - 4, 57, big ? 4.5 : 3.5, 0, Math.PI * 2);
      x.fill();
      x.beginPath();
      x.arc(ex + (side ? -1 : 1) + 3, 66, 1.6, 0, Math.PI * 2);
      x.fill();
    });
    // Augenbrauen
    x.strokeStyle = hx(f.brow);
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(28, 38);
    x.quadraticCurveTo(40, 33, 52, 37);
    x.moveTo(76, 37);
    x.quadraticCurveTo(88, 33, 100, 38);
    x.stroke();
    // Brille
    if (f.glasses === "round") {
      x.strokeStyle = "#1a1a22";
      x.lineWidth = 4;
      x.beginPath();
      x.arc(40, 60, 18, 0, Math.PI * 2);
      x.moveTo(106, 60);
      x.arc(88, 60, 18, 0, Math.PI * 2);
      x.moveTo(58, 58);
      x.lineTo(70, 58);
      x.stroke();
    } else if (f.glasses === "sun") {
      x.fillStyle = "#0e0e14";
      x.beginPath();
      if (x.roundRect) {
        x.roundRect(18, 46, 42, 28, 9);
        x.roundRect(68, 46, 42, 28, 9);
      } else {
        x.rect(18, 46, 42, 28);
        x.rect(68, 46, 42, 28);
      }
      x.fill();
      x.fillRect(58, 52, 12, 5);
      x.fillStyle = "rgba(255,255,255,0.55)";
      x.fillRect(24, 50, 12, 4);
      x.fillRect(74, 50, 12, 4);
    }
    // Schnurrbart
    if (f.stache) {
      x.fillStyle = hx(f.stache);
      x.beginPath();
      x.moveTo(64, 88);
      x.quadraticCurveTo(46, 84, 38, 96);
      x.quadraticCurveTo(52, 92, 64, 95);
      x.quadraticCurveTo(76, 92, 90, 96);
      x.quadraticCurveTo(82, 84, 64, 88);
      x.fill();
    }
    // Mund
    x.strokeStyle = "#3a1a16";
    x.fillStyle = "#5a1a1e";
    x.lineWidth = 5;
    var my = f.stache ? 104 : 98;
    if (f.mouth === "grin") {
      x.beginPath();
      x.moveTo(44, my - 4);
      x.quadraticCurveTo(64, my + 20, 84, my - 4);
      x.closePath();
      x.fill();
      x.fillStyle = "#ffffff";
      x.fillRect(50, my - 4, 28, 5);
    } else if (f.mouth === "open") {
      x.beginPath();
      x.ellipse(64, my + 2, 9, 11, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#ff6b7a";
      x.beginPath();
      x.ellipse(64, my + 7, 6, 4, 0, 0, Math.PI * 2);
      x.fill();
    } else if (f.mouth === "smirk") {
      x.beginPath();
      x.moveTo(48, my);
      x.quadraticCurveTo(66, my + 8, 82, my - 6);
      x.stroke();
    } else {
      x.beginPath();
      x.moveTo(48, my - 2);
      x.quadraticCurveTo(64, my + 12, 80, my - 2);
      x.stroke();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    var mat =
      M.quality <= 0
        ? new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.08 })
        : new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.08, roughness: 0.6, metalness: 0, envMap: M.env || null });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    faceMats[key] = mat;
    return mat;
  }
  var faceGeo = null;

  // ------------------------------------------------------------------
  // Aussehen würfeln
  // ------------------------------------------------------------------
  var SKINS = [0xffdcb5, 0xf6c99a, 0xe8b07a, 0xc88a5a, 0x9a6038, 0x6a4026];
  var HAIRS = [0x2b1d14, 0x5a3a20, 0x8b5a2b, 0xdcb36e, 0xb84a26, 0x151515, 0xd8d2c4];
  var EYES = [0x5a3a1e, 0x2f6fd0, 0x3f8f4a, 0x6a4a2a, 0x40a0b0];
  var FEMALE = { Helga: 1, Frieda: 1, Greta: 1, Ilse: 1, Erna: 1, Lotte: 1, Hanna: 1, Rosi: 1, Trude: 1, Mia: 1 };
  M.FEMALE = FEMALE;

  M.lookFor = function (seed, rarity, opts) {
    opts = opts || {};
    var r = rng(seed * 7919 + 13);
    var fem = opts.name ? !!FEMALE[opts.name] : r() < 0.45;
    var hairCol = pick(r, HAIRS);
    var L = {
      skin: pick(r, SKINS),
      hair: hairCol,
      hairStyle: fem ? pick(r, ["bob", "ponytail", "bun", "long", "bob"]) : pick(r, ["short", "spiky", "short", "curly", "mohawk", "bald", "short"]),
      hat: "none",
      hatColor: 0xffffff,
      outfit: "tee",
      shirt: 0x6a8ac0,
      jacket: 0,
      pants: 0x3a4a6a,
      shoes: 0x3a2a22,
      sleeves: "short",
      tie: 0,
      beard: 0,
      glasses: "none",
      chain: false,
      cape: 0,
      aura: 0,
      pickaxe: !!opts.pickaxe,
      face: {
        eye: pick(r, ["round", "round", "big", "happy"]),
        eyeColor: pick(r, EYES),
        mouth: pick(r, ["smile", "grin", "smile", "open", "smirk"]),
        brow: hairCol === 0xd8d2c4 ? 0x9a9488 : hairCol,
        blush: fem ? r() < 0.8 : r() < 0.25,
        glasses: "none",
        stache: 0,
        freckles: r() < 0.18,
      },
      scale: 1,
    };
    if (!fem && r() < 0.22) L.beard = hairCol;
    if (!fem && !L.beard && r() < 0.18) L.face.stache = hairCol;
    var rid = rarity || "Common";
    if (opts.miner) {
      L.outfit = "overalls";
      L.shirt = pick(r, [0xc8553a, 0x5a7ab8, 0x8a8a8a, 0x5f8a3a]);
      L.pants = pick(r, [0x2f5aa8, 0x6a4a2a]);
      L.hat = "helmet";
      L.hatColor = pick(r, [0xffc21a, 0xff8a1a]);
      L.pickaxe = true;
      L.shoes = 0x4a3020;
    } else if (opts.player) {
      L.outfit = "hoodie";
      L.shirt = opts.color || pick(r, [0xff7a00, 0x2a8cff, 0xe83a6a, 0x2ec27a, 0x8a4aff]);
      L.pants = 0x2c3e8c;
      L.sleeves = "long";
      L.shoes = 0xffffff;
      L.hat = r() < 0.4 ? "cap" : "none";
      L.hatColor = lerpHex(L.shirt, 0x000000, 0.25);
      L.face.mouth = "grin";
    } else if (rid === "Common") {
      L.outfit = r() < 0.5 ? "overalls" : "tee";
      L.shirt = pick(r, [0x9a7a54, 0x6b7f3a, 0x5b6f8a, 0xa84a3a, 0x7a7a7a, 0xc89a4a]);
      L.pants = pick(r, [0x3a4a6a, 0x5a4632, 0x4a5a3a]);
      var hc = r();
      L.hat = hc < 0.35 ? "beanie" : hc < 0.6 ? "cap" : "none";
      L.hatColor = pick(r, [0xc83a3a, 0x3a6ac8, 0x3a9a5a, 0xd8a03a, 0x4a4a4a]);
    } else if (rid === "Rare") {
      L.outfit = "vest";
      L.shirt = pick(r, [0x2d6fd6, 0x1f9fd8, 0x3a50c0]);
      L.jacket = pick(r, [0xff8a00, 0xffd200, 0x7cff3a]);
      L.pants = 0x2a3550;
      L.hat = r() < 0.7 ? "helmet" : "cap";
      L.hatColor = pick(r, [0xffffff, 0xffc21a, 0x2d6fd6]);
      L.shoes = 0x2a2a2a;
    } else if (rid === "Epic") {
      L.outfit = "suit";
      L.sleeves = "long";
      L.shirt = 0xf4f4f8;
      L.jacket = pick(r, [0x7a3ad8, 0x2a9a9a, 0x2a2a3a, 0x9a2a5a]);
      L.tie = pick(r, [0xff3a5a, 0xffc21a, 0x3ac8ff]);
      L.pants = 0x24202e;
      L.shoes = 0x161616;
      if (r() < 0.4) L.face.glasses = "round";
      if (r() < 0.25) {
        L.hat = "cap";
        L.hatColor = L.jacket;
      }
    } else if (rid === "Legendary") {
      L.outfit = "suit";
      L.sleeves = "long";
      L.shirt = 0x1a1a1a;
      L.jacket = 0xf5b800;
      L.tie = 0x1a1a1a;
      L.pants = 0x161616;
      L.shoes = 0xf5f5f5;
      L.chain = true;
      if (r() < 0.65) L.face.glasses = "sun";
      var lh = r();
      L.epaulets = true;
      L.cape = pick(r, [0x1a1a22, 0x8a1a2a, 0x3a1a6a]);
      L.hat = lh < 0.5 ? "tophat" : lh < 0.75 ? "cowboy" : "none";
      L.hatColor = 0x161616;
      L.face.mouth = "smirk";
    } else {
      // Mythisch und höher
      L.outfit = "royal";
      L.sleeves = "long";
      L.shirt = pick(r, [0xd8247a, 0x7a24d8, 0x1a7ad8]);
      L.jacket = 0xffd34a;
      L.pants = 0x2a1440;
      L.shoes = 0xffd34a;
      L.hat = "crown";
      L.hatColor = 0xffd34a;
      L.cape = pick(r, [0xc81a3a, 0x6a1ad8, 0xffffff]);
      L.aura = 0xff4fa8;
      L.face.eye = "big";
      L.face.mouth = "grin";
    }
    if (L.hat !== "none" && (L.hairStyle === "mohawk" || L.hairStyle === "spiky" || L.hairStyle === "curly")) L.hairStyle = "short";
    return L;
  };

  // ------------------------------------------------------------------
  // Mensch bauen
  // ------------------------------------------------------------------
  function pivot(x, y, z) {
    var g = new THREE.Group();
    g.position.set(x, y, z);
    return g;
  }

  function hasH() {
    var A = IM.Assets;
    return !!(A && A.has && A.has("h_torso"));
  }
  function hn(n) {
    return M.quality <= 0 && IM.Assets.has(n + "_l") ? n + "_l" : n;
  }
  function darker(h, k) {
    return lerpHex(h, 0x000000, k);
  }

  function hairA(mg, L) {
    var st = L.hairStyle;
    if (st === "bald") return;
    var hat = L.hat !== "none";
    var h = L.hair;
    mg.asset(hn("h_hairBase"), 0, 0, 0, h);
    if (!hat) {
      if (st === "spiky") mg.asset(hn("h_hairSpiky"), 0, 0, 0, h);
      else if (st === "curly") mg.asset(hn("h_hairCurly"), 0, 0, 0, h);
      else if (st === "mohawk") mg.asset(hn("h_hairMohawk"), 0, 0, 0, h);
      else if (st === "bun") mg.asset(hn("h_hairBun"), 0, 0, 0, h);
      else mg.asset(hn("h_hairShort"), 0, 0, 0, h);
    }
    if (st === "bob") mg.asset(hn("h_tailBob"), 0, 0, 0, h);
    else if (st === "long") mg.asset(hn("h_tailLong"), 0, 0, 0, h);
    else if (st === "ponytail") {
      mg.asset(hn("h_tailPony"), 0, 0, 0, h);
      mg.asset(hn("h_ponyTie"), 0, 0, 0, 0xffffff);
    }
  }

  function hatA(mg, L) {
    var c = L.hatColor;
    var m = { helmet: "h_helmet", cap: "h_cap", beanie: "h_beanie", tophat: "h_tophat", cowboy: "h_cowboy", crown: "h_crown" }[L.hat];
    if (m) mg.asset(hn(m), 0, 0, 0, c);
  }

  function torsoA(mg, L) {
    var s = L.shirt;
    var j = L.jacket || s;
    var o = L.outfit;
    var suit = o === "suit" || o === "royal";
    mg.asset(hn("h_torso"), 0, 0, 0, suit ? j : s);
    if (o === "overalls") {
      mg.asset(hn("h_bib"), 0, 0, 0, L.pants);
      mg.asset(hn("h_bibBtn"), 0, 0, 0, 0xffffff);
    } else if (o === "vest") {
      mg.asset(hn("h_vest"), 0, 0, 0, j);
      mg.asset(hn("h_vstripe"), 0, 0, 0, 0xffffff);
    } else if (o === "suit") {
      mg.asset(hn("h_shirtfront"), 0, 0, 0, s);
      mg.asset(hn("h_lapel"), 0, 0, 0, darker(j, 0.3));
      if (L.tie) mg.asset(hn("h_tie"), 0, 0, 0, L.tie);
      mg.asset(hn("h_suitBtn"), 0, 0, 0, 0xffffff);
    } else if (o === "hoodie") {
      mg.asset(hn("h_hood"), 0, 0, 0, darker(s, 0.18));
      mg.asset(hn("h_cord"), 0, 0, 0, 0xffffff);
    } else if (o === "royal") {
      mg.asset(hn("h_plate"), 0, 0, 0, 0xffffff);
      mg.asset(hn("h_collar"), 0, 0, 0, 0xffffff);
    }
    if (o !== "royal" && o !== "overalls") {
      mg.asset(hn("h_belt"), 0, 0, 0, 0x2a1e18);
      mg.asset(hn("h_buckle"), 0, 0, 0, 0xffffff);
    }
    if (o === "vest") mg.asset(hn("h_toolbelt"), 0, 0, 0, 0xffffff);
    if (L.chain) {
      mg.add("box", -0.3, 3.45, 0.56, 0.08, 0.9, 0.06, 0xffd34a, 0, 0, 0.5, "metal");
      mg.add("box", 0.3, 3.45, 0.56, 0.08, 0.9, 0.06, 0xffd34a, 0, 0, -0.5, "metal");
      mg.add("ball", 0, 2.98, 0.6, 0.3, 0.3, 0.1, 0xffd34a, 0, 0, 0, "metal");
    }
  }

  function buildHair(mg, L) {
    var h = L.hair;
    var st = L.hairStyle;
    var hat = L.hat !== "none";
    if (st === "bald") return;
    // Grundform (Oberkopf + Hinterkopf)
    if (!hat) mg.rbox(-0.8, 1.32, -0.8, 0.8, 1.68, 0.8, h);
    mg.rbox(-0.8, 0.55, -0.82, 0.8, 1.5, -0.7, h);
    mg.rbox(-0.82, 0.95, -0.8, -0.74, 1.5, 0.25, h);
    mg.rbox(0.74, 0.95, -0.8, 0.82, 1.5, 0.25, h);
    if (!hat) mg.rbox(-0.78, 1.22, 0.7, 0.78, 1.42, 0.82, h);
    if (st === "spiky" && !hat) {
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2;
        mg.add("cone", Math.sin(a) * 0.38, 1.88, Math.cos(a) * 0.38 - 0.05, 0.5, 0.6, 0.5, h, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      }
      mg.add("cone", 0, 1.95, 0, 0.55, 0.7, 0.55, h);
    } else if (st === "mohawk" && !hat) {
      mg.rbox(-0.16, 1.6, -0.85, 0.16, 2.25, 0.55, h);
    } else if (st === "curly" && !hat) {
      for (var j = 0; j < 9; j++) {
        var b = (j / 9) * Math.PI * 2;
        mg.add("ball", Math.sin(b) * 0.55, 1.68, Math.cos(b) * 0.55, 0.55, 0.5, 0.55, h);
      }
      mg.add("ball", 0, 1.78, 0, 0.8, 0.55, 0.8, h);
    } else if (st === "bob" || st === "long") {
      mg.rbox(-0.9, st === "long" ? -0.6 : 0.3, -0.88, -0.74, 1.55, 0.55, h);
      mg.rbox(0.74, st === "long" ? -0.6 : 0.3, -0.88, 0.9, 1.55, 0.55, h);
      mg.rbox(-0.85, st === "long" ? -1.1 : 0.25, -0.9, 0.85, 1.5, -0.7, h);
    } else if (st === "ponytail") {
      mg.rbox(-0.22, 0.2, -1.15, 0.22, 1.25, -0.82, h, "std");
      mg.rbox(-0.18, 1.1, -0.92, 0.18, 1.32, -0.8, 0xff4f8b, "gloss");
    } else if (st === "bun" && !hat) {
      mg.add("ball", 0, 1.78, -0.35, 0.75, 0.75, 0.75, h);
    }
  }

  function buildHat(mg, L) {
    var c = L.hatColor;
    switch (L.hat) {
      case "helmet":
        mg.add("ball2", 0, 1.48, 0, 1.75, 1.15, 1.75, c, 0, 0, 0, "gloss");
        mg.box(-0.95, 1.28, -0.95, 0.95, 1.4, 1.1, c, "gloss");
        mg.box(-0.24, 1.52, 0.8, 0.24, 1.8, 0.98, 0x3a3a3a, "metal");
        mg.box(-0.18, 1.56, 0.96, 0.18, 1.76, 1.0, 0xfff2a8, "glow", true);
        break;
      case "cap":
        mg.add("ball2", 0, 1.44, 0, 1.7, 1.0, 1.7, c);
        mg.box(-0.72, 1.36, 0.55, 0.72, 1.46, 1.35, c);
        mg.add("ball", 0, 1.94, 0, 0.2, 0.12, 0.2, 0xffffff);
        break;
      case "beanie":
        mg.add("ball2", 0, 1.5, 0, 1.72, 1.35, 1.72, c);
        mg.box(-0.86, 1.18, -0.86, 0.86, 1.45, 0.86, lerpHex(c, 0xffffff, 0.25));
        mg.add("ball", 0, 2.22, 0, 0.42, 0.42, 0.42, 0xffffff);
        break;
      case "tophat":
        mg.add("cyl", 0, 1.5, 0, 2.0, 0.1, 2.0, c, 0, 0, 0, "gloss");
        mg.add("cyl", 0, 2.12, 0, 1.25, 1.2, 1.25, c, 0, 0, 0, "gloss");
        mg.add("cyl", 0, 1.66, 0, 1.28, 0.22, 1.28, 0xd81a3a);
        break;
      case "cowboy":
        mg.add("cyl", 0, 1.48, 0, 2.6, 0.1, 2.3, 0x8a5a2a);
        mg.add("cyl", 0, 1.88, 0, 1.25, 0.8, 1.2, 0x8a5a2a);
        mg.add("cyl", 0, 1.62, 0, 1.28, 0.16, 1.23, 0x3a2414);
        break;
      case "crown":
        mg.add("tube", 0, 1.62, 0, 1.6, 0.42, 1.6, c, 0, 0, 0, "metal");
        for (var i = 0; i < 8; i++) {
          var a = (i / 8) * Math.PI * 2;
          mg.add("cone", Math.sin(a) * 0.76, 2.0, Math.cos(a) * 0.76, 0.3, 0.42, 0.3, c, 0, 0, 0, "metal");
          mg.add("ball", Math.sin(a) * 0.8, 1.62, Math.cos(a) * 0.8, 0.18, 0.18, 0.18, i % 2 ? 0xff2a5a : 0x3ac8ff, 0, 0, 0, "glow", true);
        }
        break;
    }
  }

  function buildTorso(mg, L) {
    if (hasH()) return torsoA(mg, L);
    var s = L.shirt;
    var j = L.jacket || s;
    // Grundkörper
    mg.rbox(-1, 2, -0.5, 1, 4.02, 0.5, L.outfit === "suit" || L.outfit === "royal" ? j : s);
    if (L.outfit === "overalls") {
      mg.box(-0.72, 2.0, 0.5, 0.72, 3.25, 0.56, L.pants);
      mg.box(-0.72, 3.1, 0.5, -0.5, 4.0, 0.56, L.pants);
      mg.box(0.5, 3.1, 0.5, 0.72, 4.0, 0.56, L.pants);
      mg.box(-0.72, 3.1, -0.56, -0.5, 4.0, -0.5, L.pants);
      mg.box(0.5, 3.1, -0.56, 0.72, 4.0, -0.5, L.pants);
      mg.box(-0.3, 2.55, 0.56, 0.3, 2.95, 0.6, lerpHex(L.pants, 0x000000, 0.25));
      mg.add("ball", -0.6, 3.15, 0.58, 0.14, 0.14, 0.06, 0xffd34a, 0, 0, 0, "metal");
      mg.add("ball", 0.6, 3.15, 0.58, 0.14, 0.14, 0.06, 0xffd34a, 0, 0, 0, "metal");
    } else if (L.outfit === "vest") {
      var v = L.jacket;
      mg.box(-1.04, 2.2, -0.54, -0.2, 3.95, 0.54, v);
      mg.box(0.2, 2.2, -0.54, 1.04, 3.95, 0.54, v);
      mg.box(-1.04, 2.2, -0.54, 1.04, 3.95, -0.5, v);
      mg.box(-1.05, 2.7, -0.56, 1.05, 2.85, 0.56, 0xe8eef8, "gloss");
      mg.box(-1.05, 3.3, -0.56, -0.2, 3.45, 0.56, 0xe8eef8, "gloss");
      mg.box(0.2, 3.3, -0.56, 1.05, 3.45, 0.56, 0xe8eef8, "gloss");
    } else if (L.outfit === "suit") {
      mg.box(-0.32, 2.3, 0.5, 0.32, 4.0, 0.54, s);
      if (L.tie) {
        mg.box(-0.12, 2.5, 0.54, 0.12, 3.75, 0.58, L.tie, "gloss");
        mg.box(-0.15, 3.7, 0.54, 0.15, 3.92, 0.6, L.tie, "gloss");
      }
      mg.add("box", -0.42, 3.4, 0.55, 0.22, 1.1, 0.06, lerpHex(j, 0x000000, 0.25), 0, 0, -0.35);
      mg.add("box", 0.42, 3.4, 0.55, 0.22, 1.1, 0.06, lerpHex(j, 0x000000, 0.25), 0, 0, 0.35);
      mg.add("ball", 0.5, 2.6, 0.53, 0.1, 0.1, 0.05, 0xffd34a, 0, 0, 0, "metal");
      mg.add("ball", 0.5, 2.95, 0.53, 0.1, 0.1, 0.05, 0xffd34a, 0, 0, 0, "metal");
    } else if (L.outfit === "hoodie") {
      mg.box(-0.7, 2.2, 0.5, 0.7, 2.85, 0.56, lerpHex(s, 0x000000, 0.18));
      mg.box(-0.85, 3.5, -0.75, 0.85, 4.15, -0.45, lerpHex(s, 0x000000, 0.12));
      mg.box(-0.3, 3.2, 0.5, -0.24, 3.85, 0.56, 0xffffff);
      mg.box(0.24, 3.2, 0.5, 0.3, 3.85, 0.56, 0xffffff);
    } else if (L.outfit === "royal") {
      mg.box(-0.18, 2.0, 0.5, 0.18, 4.0, 0.55, L.jacket, "metal");
      mg.box(-1.02, 2.0, -0.52, 1.02, 2.25, 0.52, L.jacket, "metal");
      mg.box(-1.1, 3.75, -0.6, 1.1, 4.12, 0.6, 0xffffff);
      for (var k = 0; k < 5; k++) mg.box(-0.8 + k * 0.4, 3.85, 0.6, -0.72 + k * 0.4, 3.95, 0.62, 0x111111);
    } else {
      // T-Shirt mit Logo
      mg.box(-0.35, 3.05, 0.5, 0.35, 3.6, 0.54, lerpHex(s, 0xffffff, 0.55));
      mg.add("box", 0, 3.33, 0.55, 0.42, 0.1, 0.04, lerpHex(s, 0x000000, 0.4), 0, 0, 0.7);
    }
    if (L.outfit !== "royal" && L.outfit !== "overalls") {
      mg.box(-1.02, 2.0, -0.52, 1.02, 2.22, 0.52, 0x2a1e18);
      mg.box(-0.16, 2.02, 0.52, 0.16, 2.2, 0.57, 0xffd34a, "metal");
    }
    if (L.chain) {
      mg.add("box", -0.3, 3.45, 0.56, 0.08, 0.9, 0.06, 0xffd34a, 0, 0, 0.5, "metal");
      mg.add("box", 0.3, 3.45, 0.56, 0.08, 0.9, 0.06, 0xffd34a, 0, 0, -0.5, "metal");
      mg.add("ball", 0, 2.98, 0.6, 0.3, 0.3, 0.1, 0xffd34a, 0, 0, 0, "metal");
    }
    if (L.beard) {
      mg.box(-0.62, 4.02, 0.55, 0.62, 4.6, 0.86, L.beard);
      mg.box(-0.4, 3.82, 0.6, 0.4, 4.05, 0.86, L.beard);
    }
  }

  function buildArm(L, side) {
    var mg = new Merger(L._mut);
    var sleeve = L.outfit === "suit" || L.outfit === "royal" ? L.jacket : L.outfit === "overalls" ? L.shirt : L.shirt;
    if (hasH()) {
      if (L.sleeves === "long") {
        mg.asset(hn("h_sleeveL"), 0, 0, 0, sleeve);
        if (L.outfit === "royal") mg.asset(hn("h_cuff"), 0, 0, 0, 0xffffff);
      } else {
        mg.asset(hn("h_sleeveS"), 0, 0, 0, sleeve);
        mg.asset(hn("h_forearm"), 0, 0, 0, L.skin);
      }
      mg.asset(hn(side < 0 ? "h_handL" : "h_handR"), 0, 0, 0, L.skin);
      if (L.outfit === "royal") mg.asset(hn("h_crystalPad"), 0, 0, 0, 0xffffff);
      else if (L.epaulets) mg.asset(hn("h_epaulet"), 0, 0, 0, 0xffffff);
    } else if (L.sleeves === "long") {
      mg.rbox(-0.47, -1.62, -0.47, 0.47, 0.05, 0.47, sleeve);
      if (L.outfit === "royal") mg.box(-0.5, -1.65, -0.5, 0.5, -1.45, 0.5, 0xffffff);
    } else {
      mg.rbox(-0.48, -0.9, -0.48, 0.48, 0.05, 0.48, sleeve);
      mg.rbox(-0.43, -1.65, -0.43, 0.43, -0.75, 0.43, L.skin);
    }
    mg.rbox(-0.44, -2.05, -0.44, 0.44, -1.5, 0.44, L.skin);
    if (L.pickaxe && side > 0) {
      mg.add("cyl", 0, -1.85, 0.9, 0.2, 2.8, 0.2, 0x8a5a32, Math.PI / 2, 0, 0);
      mg.add("box", 0, -1.85, 2.25, 1.9, 0.26, 0.34, 0x9aa4b0, 0, 0, 0, "metal");
      mg.add("cone", 1.05, -1.85, 2.25, 0.3, 0.4, 0.3, 0x9aa4b0, 0, 0, -Math.PI / 2, "metal");
      mg.add("cone", -1.05, -1.85, 2.25, 0.3, 0.4, 0.3, 0x9aa4b0, 0, 0, Math.PI / 2, "metal");
    }
    return mg.build();
  }

  function buildLeg(L) {
    var mg = new Merger(L._mut);
    if (hasH()) {
      mg.asset(hn("h_leg"), 0, 0, 0, L.pants);
      mg.asset(hn("h_shoe"), 0, 0, 0, L.shoes);
      mg.asset(hn("h_sole"), 0, 0, 0, lerpHex(L.shoes, 0xffffff, 0.6));
      return mg.build();
    }
    mg.rbox(-0.48, -1.62, -0.48, 0.48, 0.1, 0.48, L.pants);
    mg.rbox(-0.5, -2.0, -0.52, 0.5, -1.5, 0.68, L.shoes, "gloss");
    mg.box(-0.52, -2.0, -0.54, 0.52, -1.86, 0.7, lerpHex(L.shoes, 0xffffff, 0.6));
    return mg.build();
  }

  /**
   * Menschliche Figur. look von lookFor(). opts.mutation färbt alles.
   * userData.limbs: hipL, hipR, shL, shR, head, upper
   */
  M.human = function (L, opts) {
    opts = opts || {};
    L._mut = mutationFn(opts.mutation, 6);
    var g = new THREE.Group();
    var upper = new THREE.Group();
    g.add(upper);
    var hipL = pivot(-0.5, 2, 0);
    var hipR = pivot(0.5, 2, 0);
    hipL.add(buildLeg(L));
    hipR.add(buildLeg(L));
    g.add(hipL);
    g.add(hipR);
    var body = new Merger(L._mut);
    buildTorso(body, L);
    upper.add(body.build());
    var shL = pivot(-1.5, 3.95, 0);
    var shR = pivot(1.5, 3.95, 0);
    shL.add(buildArm(L, -1));
    shR.add(buildArm(L, 1));
    upper.add(shL);
    upper.add(shR);
    var head = pivot(0, 4.02, 0);
    var hm = new Merger(L._mut);
    if (hasH()) {
      hm.asset(hn("h_head"), 0, 0, 0, L.skin);
      hairA(hm, L);
      hatA(hm, L);
      if (L.beard) hm.asset(hn("h_beard"), 0, 0, 0, L.beard);
    } else {
      hm.add("rboxL", 0, 0.75, 0, 1.5, 1.5, 1.5, L.skin);
      hm.box(-0.12, 0.55, 0.74, 0.12, 0.85, 0.86, lerpHex(L.skin, 0x000000, 0.08)); // Nase
      hm.box(-0.86, 0.6, -0.12, -0.74, 0.95, 0.12, L.skin); // Ohren
      hm.box(0.74, 0.6, -0.12, 0.86, 0.95, 0.12, L.skin);
      buildHair(hm, L);
      buildHat(hm, L);
    }
    head.add(hm.build());
    if (!faceGeo) {
      faceGeo = new THREE.PlaneGeometry(1.5, 1.5);
      faceGeo.userData.shared = true;
    }
    var face = new THREE.Mesh(faceGeo, faceMaterial(L.face));
    face.position.set(0, 0.75, 0.76);
    head.add(face);
    upper.add(head);
    // Umhang
    if (L.cape) {
      var cm = new Merger(L._mut);
      if (hasH()) {
        cm.asset(hn("h_cape"), 0, 0, 0, L.cape);
        cm.asset(hn("h_clasp"), 0, 0, 0, 0xffffff);
      } else {
        cm.add("box", 0, 2.6, -0.72, 2.3, 3.0, 0.1, L.cape, 0.12, 0, 0);
        cm.box(-1.15, 3.85, -0.8, 1.15, 4.1, -0.55, 0xffd34a, "metal");
      }
      var cape = cm.build();
      upper.add(cape);
    }
    if (L.scale !== 1) g.scale.setScalar(L.scale);
    g.userData.limbs = { hipL: hipL, hipR: hipR, shL: shL, shR: shR, head: head, upper: upper };
    g.userData.kind = "human";
    return g;
  };

  // ---- Kampf-Animationen (t = Fortschritt 0..1 bei Schlägen, sonst Zeit) ----
  function c01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  // schnell ausholen, kurz halten, zurück
  function strikeCurve(p, hit) {
    if (p < hit) return Math.sin((p / hit) * Math.PI * 0.5);
    return 1 - c01((p - hit - 0.12) / (1 - hit - 0.12));
  }
  function stance(L) {
    L.hipL.rotation.set(-0.35, 0, -0.06);
    L.hipR.rotation.set(0.3, 0, 0.06);
  }
  var FIGHT = {
    guard: function (L, t) {
      stance(L);
      var b = Math.sin(t * 5) * 0.05;
      L.shL.rotation.set(-1.25 + b, 0, 0.55);
      L.shR.rotation.set(-1.1 - b, 0, -0.6);
      L.upper.rotation.y = -0.15;
      L.upper.position.y = -0.08 + Math.abs(Math.sin(t * 5)) * 0.05;
    },
    run: function (L, t, amt) {
      var s = Math.sin(t) * 0.95 * (amt || 1);
      L.hipL.rotation.x = s;
      L.hipR.rotation.x = -s;
      L.shL.rotation.set(-1.0 - s * 0.35, 0, 0.35);
      L.shR.rotation.set(-1.0 + s * 0.35, 0, -0.35);
      L.upper.rotation.x = 0.18;
      L.upper.position.y = Math.abs(Math.cos(t)) * 0.18;
    },
    punchR: function (L, p) {
      stance(L);
      var e = strikeCurve(c01(p), 0.3);
      L.shR.rotation.set(-1.2 - 0.45 * e, 0, -0.5 + 0.5 * e);
      L.shL.rotation.set(-1.25, 0, 0.55);
      L.upper.rotation.y = -0.15 + 0.6 * e;
      L.upper.rotation.x = 0.12 * e;
    },
    punchL: function (L, p) {
      stance(L);
      var e = strikeCurve(c01(p), 0.3);
      L.shL.rotation.set(-1.2 - 0.45 * e, 0, 0.5 - 0.5 * e);
      L.shR.rotation.set(-1.1, 0, -0.6);
      L.upper.rotation.y = -0.15 - 0.55 * e;
      L.upper.rotation.x = 0.12 * e;
    },
    upper: function (L, p) {
      stance(L);
      var e = strikeCurve(c01(p), 0.35);
      L.shR.rotation.set(0.5 - 3.3 * e, 0, -0.2);
      L.shL.rotation.set(-1.25, 0, 0.55);
      L.upper.rotation.x = 0.15 - 0.35 * e;
      L.upper.rotation.y = 0.35 * e;
      L.upper.position.y = 0.25 * e;
    },
    slam: function (L, p) {
      p = c01(p);
      var raise = p < 0.35 ? p / 0.35 : 1;
      var down = p < 0.35 ? 0 : c01((p - 0.35) / 0.2);
      var back = p > 0.7 ? (p - 0.7) / 0.3 : 0;
      var ang = -0.2 - 2.7 * raise + 2.2 * down;
      ang = ang * (1 - back) + -1.1 * back;
      L.shL.rotation.set(ang, 0, -0.15);
      L.shR.rotation.set(ang, 0, 0.15);
      L.upper.rotation.x = -0.25 * raise + 0.55 * down * (1 - back);
      L.hipL.rotation.set(-0.5 * down, 0, -0.08);
      L.hipR.rotation.set(0.45 * down, 0, 0.08);
      L.upper.position.y = 0.35 * raise * (1 - down) - 0.25 * down * (1 - back);
    },
    cast: function (L, p) {
      p = c01(p);
      var e = p < 0.25 ? p / 0.25 : 1 - c01((p - 0.75) / 0.25);
      stance(L);
      L.shL.rotation.set(-1.55 * e, 0, 0.25 * (1 - e) - 0.15 * e);
      L.shR.rotation.set(-1.55 * e, 0, -0.25 * (1 - e) + 0.15 * e);
      L.upper.rotation.x = 0.1 * e;
    },
    castUp: function (L, p) {
      p = c01(p);
      var e = p < 0.25 ? p / 0.25 : 1 - c01((p - 0.8) / 0.2);
      stance(L);
      L.shR.rotation.set(-3.0 * e, 0, -0.15);
      L.shL.rotation.set(-1.2 * e, 0, 0.5);
      L.upper.rotation.x = -0.15 * e;
      L.head.rotation.x = -0.25 * e;
    },
    spin: function (L, p) {
      stance(L);
      L.shL.rotation.set(-0.3, 0, 1.35);
      L.shR.rotation.set(-0.3, 0, -1.35);
      L.upper.rotation.y = c01(p) * Math.PI * 4;
    },
    block: function (L, t) {
      stance(L);
      L.shL.rotation.set(-1.6, 0, 0.95);
      L.shR.rotation.set(-1.6, 0, -0.95);
      L.upper.rotation.x = 0.12;
      L.upper.position.y = -0.2;
      L.head.rotation.x = 0.2;
      L.upper.rotation.z = Math.sin(t * 9) * 0.015;
    },
    stun: function (L, t) {
      L.hipL.rotation.set(0.1, 0, -0.1);
      L.hipR.rotation.set(-0.1, 0, 0.1);
      L.shL.rotation.set(0.4, 0, 0.5);
      L.shR.rotation.set(0.3, 0, -0.5);
      L.upper.rotation.x = -0.35;
      L.upper.rotation.z = Math.sin(t * 7) * 0.12;
      L.head.rotation.x = -0.35;
      L.head.rotation.z = Math.sin(t * 9) * 0.15;
    },
    frozen: function (L) {
      L.hipL.rotation.set(-0.2, 0, -0.05);
      L.hipR.rotation.set(0.2, 0, 0.05);
      L.shL.rotation.set(-0.9, 0, 0.6);
      L.shR.rotation.set(-0.7, 0, -0.6);
      L.upper.rotation.x = 0.1;
    },
    dash: function (L) {
      L.hipL.rotation.set(-0.9, 0, 0);
      L.hipR.rotation.set(0.7, 0, 0);
      L.shL.rotation.set(1.1, 0, 0.3);
      L.shR.rotation.set(1.1, 0, -0.3);
      L.upper.rotation.x = 0.55;
    },
    air: function (L, t) {
      L.hipL.rotation.set(-0.7, 0, 0);
      L.hipR.rotation.set(0.2, 0, 0);
      L.shL.rotation.set(-2.2 + Math.sin(t * 6) * 0.2, 0, -0.4);
      L.shR.rotation.set(-2.0 - Math.sin(t * 6) * 0.2, 0, 0.4);
    },
    ko: function (L) {
      L.hipL.rotation.set(0.2, 0, -0.3);
      L.hipR.rotation.set(-0.1, 0, 0.3);
      L.shL.rotation.set(-0.3, 0, 1.4);
      L.shR.rotation.set(-0.2, 0, -1.5);
      L.head.rotation.y = 0.6;
    },
    // Kraft sammeln: tief stehen, Fäuste ballen, dann aufreißen
    charge: function (L, p) {
      p = c01(p);
      var up = p > 0.78 ? (p - 0.78) / 0.22 : 0;
      var j = Math.sin(p * 90) * 0.035 * (1 - up);
      L.hipL.rotation.set(-0.45 + 0.35 * up, 0, -0.28);
      L.hipR.rotation.set(0.35 - 0.3 * up, 0, 0.28);
      L.shL.rotation.set(-0.35 - 0.5 * up + j, 0, 0.55 + 0.9 * up);
      L.shR.rotation.set(-0.35 - 0.5 * up - j, 0, -0.55 - 0.9 * up);
      L.upper.rotation.x = 0.3 - 0.6 * up + j;
      L.upper.position.y = -0.35 + 0.35 * up;
      L.head.rotation.x = 0.15 - 0.65 * up;
    },
    // Tritte
    kick: function (L, p) {
      var e = strikeCurve(c01(p), 0.35);
      L.hipL.rotation.set(0.25 * e, 0, -0.12);
      L.hipR.rotation.set(0.35 - 1.95 * e, 0, 0.12);
      L.shL.rotation.set(-0.9 + 0.5 * e, 0, 0.8);
      L.shR.rotation.set(-0.7 + 1.1 * e, 0, -0.7);
      L.upper.rotation.x = -0.32 * e;
      L.upper.rotation.y = -0.35 * e;
    },
    spinkick: function (L, p) {
      p = c01(p);
      var e = Math.sin(p * Math.PI);
      L.hipL.rotation.set(-0.1, 0, -0.1);
      L.hipR.rotation.set(-0.2, 0, 1.55 * e + 0.1);
      L.shL.rotation.set(-0.4, 0, 1.2);
      L.shR.rotation.set(-0.5, 0, -1.1);
      L.upper.rotation.z = -0.35 * e;
      L.upper.position.y = 0.15 * e;
    },
    // schweben und Kraft halten
    float: function (L, t) {
      L.hipL.rotation.set(0.25 + Math.sin(t * 2) * 0.08, 0, -0.08);
      L.hipR.rotation.set(-0.35 + Math.sin(t * 2 + 1) * 0.08, 0, 0.08);
      L.shL.rotation.set(-0.5, 0, 1.25 + Math.sin(t * 3) * 0.08);
      L.shR.rotation.set(-0.5, 0, -1.25 - Math.sin(t * 3) * 0.08);
      L.upper.rotation.x = -0.18;
      L.head.rotation.x = -0.15;
    },
    // Waffe quer ziehen
    slashR: function (L, p) {
      stance(L);
      var e = strikeCurve(c01(p), 0.35);
      L.shR.rotation.set(-1.45, 0, -1.4 + 2.3 * e);
      L.shL.rotation.set(-0.8, 0, 0.8);
      L.upper.rotation.y = -0.7 + 1.35 * e;
      L.upper.rotation.x = 0.16 * e;
    },
    slashL: function (L, p) {
      stance(L);
      var e = strikeCurve(c01(p), 0.35);
      L.shR.rotation.set(-1.45, 0, 0.95 - 2.3 * e);
      L.shL.rotation.set(-0.6, 0, 0.9);
      L.upper.rotation.y = 0.65 - 1.35 * e;
      L.upper.rotation.x = 0.14 * e;
    },
    victory: function (L, t) {
      L.hipL.rotation.set(0, 0, -0.1);
      L.hipR.rotation.set(0, 0, 0.1);
      L.shR.rotation.set(Math.PI - 0.15 + Math.sin(t * 6) * 0.15, 0, 0.2);
      L.shL.rotation.set(-0.2, 0, -0.9);
      L.upper.rotation.y = Math.sin(t * 3) * 0.2;
    },
  };
  M.FIGHT_MODES = Object.keys(FIGHT);

  // Weiche Übergänge: die Glieder gleiten von der alten in die neue Haltung
  var JOINTS = ["hipL", "hipR", "shL", "shR", "head", "upper"];
  M.blendHuman = function (g, dt, rate) {
    var L = g.userData.limbs;
    if (!L) return;
    var st = g.userData.blend;
    var first = !st;
    if (first) st = g.userData.blend = new Float32Array(JOINTS.length * 3 + 3);
    var k = first ? 1 : 1 - Math.exp(-dt * (rate || 16));
    for (var i = 0; i < JOINTS.length; i++) {
      var r = L[JOINTS[i]].rotation;
      var v = [r.x, r.y, r.z];
      for (var j = 0; j < 3; j++) {
        var n = i * 3 + j;
        var d = v[j] - st[n];
        // kürzester Weg (Drehungen laufen im Kreis)
        if (d > Math.PI || d < -Math.PI) d = Math.atan2(Math.sin(d), Math.cos(d));
        st[n] += d * k;
      }
      r.set(st[i * 3], st[i * 3 + 1], st[i * 3 + 2]);
    }
    var b = JOINTS.length * 3;
    st[b] += (L.upper.position.y - st[b]) * k;
    L.upper.position.y = st[b];
    st[b + 1] += (L.hipL.position.y - st[b + 1]) * k;
    L.hipL.position.y = st[b + 1];
    st[b + 2] += (L.hipR.position.y - st[b + 2]) * k;
    L.hipR.position.y = st[b + 2];
  };

  /** Animation: mode = walk | dig | idle | cheer | climb | jump | Kampf-Modi (FIGHT) */
  M.animHuman = function (g, t, mode, amt) {
    var L = g.userData.limbs;
    if (!L) return;
    amt = amt === undefined ? 1 : amt;
    var s = Math.sin(t) * 0.72 * amt;
    L.upper.position.y = 0;
    L.head.rotation.set(0, 0, 0);
    L.upper.rotation.set(0, 0, 0);
    L.hipL.rotation.set(0, 0, 0);
    L.hipR.rotation.set(0, 0, 0);
    if (mode === "walk") {
      L.hipL.rotation.x = s;
      L.hipR.rotation.x = -s;
      L.shL.rotation.set(-s * 0.9, 0, 0);
      L.shR.rotation.set(s * 0.9, 0, 0);
      L.upper.position.y = Math.abs(Math.cos(t)) * 0.14 * amt;
      L.upper.rotation.y = Math.sin(t) * 0.06 * amt;
    } else if (mode === "dig") {
      L.hipL.rotation.x = 0.15;
      L.hipR.rotation.x = -0.15;
      var sw = Math.sin(t * 1.6);
      L.shR.rotation.set(-1.2 + sw * 1.0, 0, 0);
      L.shL.rotation.set(-0.9 + sw * 0.6, 0, 0.2);
      L.upper.rotation.x = 0.1 + sw * 0.08;
    } else if (mode === "cheer") {
      L.hipL.rotation.x = 0;
      L.hipR.rotation.x = 0;
      L.shL.rotation.set(Math.PI - 0.4 + Math.sin(t * 2) * 0.3, 0, -0.3);
      L.shR.rotation.set(Math.PI - 0.4 - Math.sin(t * 2) * 0.3, 0, 0.3);
      L.upper.position.y = Math.abs(Math.sin(t * 2)) * 0.5;
      L.hipL.position.y = 2 + L.upper.position.y;
      L.hipR.position.y = 2 + L.upper.position.y;
      return;
    } else if (mode === "climb") {
      L.hipL.rotation.x = s * 0.7;
      L.hipR.rotation.x = -s * 0.7;
      L.shL.rotation.set(Math.PI * 0.85 + s * 0.4, 0, 0);
      L.shR.rotation.set(Math.PI * 0.85 - s * 0.4, 0, 0);
    } else if (mode === "jump") {
      L.hipL.rotation.x = 0.5;
      L.hipR.rotation.x = -0.3;
      L.shL.rotation.set(-2.6, 0, -0.2);
      L.shR.rotation.set(-2.6, 0, 0.2);
    } else if (FIGHT[mode]) {
      FIGHT[mode](L, t, amt);
    } else {
      // idle: atmen, umschauen
      L.hipL.rotation.x = 0;
      L.hipR.rotation.x = 0;
      L.shL.rotation.set(Math.sin(t * 0.9) * 0.06, 0, -0.06);
      L.shR.rotation.set(-Math.sin(t * 0.9) * 0.06, 0, 0.06);
      L.upper.position.y = Math.sin(t * 1.4) * 0.03;
      L.head.rotation.y = Math.sin(t * 0.37) * 0.45;
      L.head.rotation.x = Math.sin(t * 0.23) * 0.06;
    }
    L.hipL.position.y = 2;
    L.hipR.position.y = 2;
  };

  // ------------------------------------------------------------------
  // Brainrots (eigene Modelle)
  // ------------------------------------------------------------------
  function brA() {
    var A = IM.Assets;
    return !!(A && A.has && A.has("br_eye"));
  }
  function eyes(mg, x, y, z, r, gap, ry) {
    [-1, 1].forEach(function (sd) {
      var ex = x + sd * gap;
      if (brA()) {
        mg.asset(hn("br_eye"), ex, y, z, 0xffffff, ry || 0, r, true);
        return;
      }
      mg.add("ball2", ex, y, z, r, r, r * 0.7, 0xffffff, 0, ry || 0, 0, "gloss", true);
      mg.add("ball", ex, y - r * 0.05, z + r * 0.3, r * 0.55, r * 0.55, r * 0.3, 0x101018, 0, 0, 0, "gloss", true);
      mg.add("ball", ex - r * 0.15, y + r * 0.15, z + r * 0.42, r * 0.18, r * 0.18, r * 0.1, 0xffffff, 0, 0, 0, "glow", true);
    });
  }
  function sneaker(mg, x, y, z, col) {
    if (brA()) {
      mg.asset(hn("br_shoe"), x, y, z, col, 0, 0.92);
      mg.asset(hn("br_sole"), x, y, z, 0xffffff, 0, 0.92);
      return;
    }
    mg.box(x - 0.45, y, z - 0.55, x + 0.45, y + 0.5, z + 0.75, col, "gloss");
    mg.box(x - 0.48, y - 0.12, z - 0.58, x + 0.48, y + 0.05, z + 0.8, 0xffffff);
    mg.add("box", x, y + 0.36, z + 0.2, 0.92, 0.08, 0.5, 0xffffff, 0.4, 0, 0);
  }
  function teeth(mg, x0, x1, y, z, n) {
    for (var i = 0; i < n; i++) {
      var tx = x0 + ((x1 - x0) * (i + 0.5)) / n;
      mg.add("cone", tx, y, z, 0.18, 0.28, 0.12, 0xffffff, Math.PI, 0, 0, "gloss", true);
    }
  }

  function shark(mg, ox, oz, s, legs) {
    // Körper
    var bx = function (x, y, z) {
      return [ox + x * s, y * s, oz + z * s];
    };
    var bl = s < 0.7 ? "ball" : "ball2";
    var p = bx(0, 3.2, 0);
    mg.add(bl, p[0], p[1], p[2], 2.2 * s, 2.0 * s, 4.6 * s, 0x5a8ab8);
    p = bx(0, 2.85, 0.3);
    mg.add(bl, p[0], p[1], p[2], 1.9 * s, 1.3 * s, 4.0 * s, 0xf2f4f8);
    p = bx(0, 4.4, -0.3);
    mg.add("cone", p[0], p[1], p[2], 0.25 * s, 1.4 * s, 1.0 * s, 0x5a8ab8, -0.3, 0, 0);
    p = bx(0, 3.6, -2.6);
    mg.add("cone", p[0], p[1], p[2], 0.2 * s, 1.3 * s, 0.9 * s, 0x4a7aa8, -0.9, 0, 0);
    p = bx(0, 2.7, -2.5);
    mg.add("cone", p[0], p[1], p[2], 0.2 * s, 1.0 * s, 0.8 * s, 0x4a7aa8, -2.3, 0, 0);
    p = bx(-1.05, 2.9, 0.4);
    mg.add("cone", p[0], p[1], p[2], 0.15 * s, 1.0 * s, 0.6 * s, 0x4a7aa8, 0, 0, 1.9);
    p = bx(1.05, 2.9, 0.4);
    mg.add("cone", p[0], p[1], p[2], 0.15 * s, 1.0 * s, 0.6 * s, 0x4a7aa8, 0, 0, -1.9);
    // Gesicht
    eyes(mg, ox, 3.75 * s, oz + 1.75 * s, 0.42 * s, 0.6 * s);
    p = bx(0, 2.85, 2.0);
    mg.add("box", p[0], p[1], p[2], 1.2 * s, 0.35 * s, 0.3 * s, 0x6a1a26, 0, 0, 0, "std", true);
    teeth(mg, ox - 0.55 * s, ox + 0.55 * s, 2.98 * s, oz + 2.12 * s, 5);
    if (legs) {
      [-0.7, 0, 0.7].forEach(function (lx, i) {
        var q = bx(lx, 1.1, i === 1 ? -0.6 : 0.4);
        mg.add("cyl", q[0], q[1], q[2], 0.42 * s, 1.6 * s, 0.42 * s, 0x6a9ac8);
        sneaker(mg, q[0], 0.02, q[2] + 0.1 * s, 0x2a7aff);
      });
    }
  }

  var BR = {};
  BR.Tralalero = function (mg) {
    shark(mg, 0, 0, 1, true);
    return { h: 5.2 };
  };
  BR.Tralaleritos = function (mg) {
    shark(mg, -2.2, 0.6, 0.55, false);
    shark(mg, 0, -0.6, 0.6, true);
    shark(mg, 2.2, 0.6, 0.55, false);
    return { h: 3.2 };
  };
  BR.Bombardiro = function (mg) {
    var gr = 0x4f9a3a;
    mg.add("ball2", 0, 4.2, 0, 1.8, 1.4, 4.4, gr);
    mg.add("box", 0, 4.0, 2.6, 1.3, 0.7, 2.2, gr);
    mg.add("box", 0, 3.55, 2.6, 1.2, 0.3, 2.0, 0xd8e8a0);
    teeth(mg, -0.5, 0.5, 3.75, 3.7, 5);
    for (var i = 0; i < 5; i++) mg.add("cone", 0, 4.95, -1.4 + i * 0.7, 0.3, 0.4, 0.3, 0x3a7a2a);
    eyes(mg, 0, 4.75, 1.5, 0.38, 0.45);
    mg.box(-4.2, 4.0, -0.6, 4.2, 4.25, 0.8, 0x8a9aa8, "metal");
    mg.box(-1.6, 4.6, -2.6, 1.6, 4.75, -1.8, 0x8a9aa8, "metal");
    mg.box(-0.08, 4.6, -2.6, 0.08, 5.6, -1.9, 0x8a9aa8, "metal");
    mg.add("ball2", -2.6, 3.6, 0.1, 0.6, 0.6, 1.4, 0x2a2a30, 0, 0, 0, "metal");
    mg.add("ball2", 2.6, 3.6, 0.1, 0.6, 0.6, 1.4, 0x2a2a30, 0, 0, 0, "metal");
    mg.add("cyl", 0, 4.0, 3.75, 0.5, 0.3, 0.5, 0x2a2a30, Math.PI / 2, 0, 0, "metal");
    return { h: 5.6, prop: [0, 4.0, 3.95], fly: true };
  };
  BR.TungSahur = function (mg) {
    var w = 0xb07a4a;
    mg.add("cyl", 0, 3.4, 0, 2.2, 5.0, 2.2, w);
    mg.add("tube", 0, 3.4, 0, 2.24, 4.6, 2.24, 0x8a5a32);
    mg.add("cyl", 0, 5.92, 0, 2.0, 0.06, 2.0, 0xe0b080);
    eyes(mg, 0, 4.4, 1.05, 0.55, 0.5);
    mg.box(-0.5, 3.2, 1.08, 0.5, 3.35, 1.12, 0x3a1a10, "std", true);
    mg.box(-1.7, 3.0, -0.2, -1.1, 3.35, 0.2, w);
    mg.box(1.1, 3.0, -0.2, 1.7, 3.35, 0.2, w);
    mg.add("cyl", -0.5, 0.5, 0, 0.35, 1.0, 0.35, w);
    mg.add("cyl", 0.5, 0.5, 0, 0.35, 1.0, 0.35, w);
    mg.box(-0.8, 0, -0.3, -0.2, 0.25, 0.5, 0x3a2a1a);
    mg.box(0.2, 0, -0.3, 0.8, 0.25, 0.5, 0x3a2a1a);
    return { h: 6, bat: true };
  };
  BR.Cappuccino = function (mg) {
    mg.add("cyl", 0, 3.0, 0, 2.6, 3.0, 2.6, 0xf6f2ea, 0, 0, 0, "gloss");
    mg.add("cyl", 0, 4.45, 0, 2.4, 0.12, 2.4, 0x8a5430);
    mg.add("ball", 0, 4.55, 0, 1.0, 0.2, 1.0, 0xf6e6c8);
    mg.add("tor", 1.5, 3.1, 0, 1.4, 1.4, 1.6, 0xf6f2ea, 0, Math.PI / 2, 0, "gloss");
    mg.box(-1.35, 3.3, -1.35, 1.35, 3.85, 1.35, 0x15151c);
    eyes(mg, 0, 3.55, 1.3, 0.38, 0.5);
    mg.add("cyl", -0.5, 0.75, 0, 0.3, 1.5, 0.3, 0x15151c);
    mg.add("cyl", 0.5, 0.75, 0, 0.3, 1.5, 0.3, 0x15151c);
    mg.add("cyl", 0, 2.6, 0, 2.62, 0.25, 2.62, 0x15151c);
    return { h: 5, swords: true };
  };
  BR.Patapim = function (mg) {
    mg.add("cyl", 0, 2.4, 0, 1.6, 3.4, 1.6, 0x8a5a32);
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * Math.PI * 2;
      mg.add("ball2", Math.sin(a) * 1.3, 5.0 + Math.cos(a * 2) * 0.3, Math.cos(a) * 1.3, 1.8, 1.6, 1.8, i % 2 ? 0x3aa84a : 0x2a8a3a);
    }
    mg.add("ball2", 0, 6.0, 0, 2.2, 1.8, 2.2, 0x4ab85a);
    eyes(mg, 0, 3.3, 0.8, 0.42, 0.42);
    mg.add("cone", 0, 2.7, 1.35, 0.4, 1.4, 0.4, 0xc89a6a, Math.PI / 2, 0, 0);
    mg.add("ball2", -0.7, 0.35, 0.4, 1.2, 0.7, 1.9, 0xe8c89a);
    mg.add("ball2", 0.7, 0.35, 0.4, 1.2, 0.7, 1.9, 0xe8c89a);
    return { h: 7, hop: true };
  };
  BR.Bananini = function (mg) {
    var y = 0xffd83a;
    mg.add("ball2", 0, 2.6, 0, 1.9, 4.4, 1.9, y);
    mg.add("cone", 0, 5.1, -0.2, 0.5, 0.8, 0.5, 0x6a4a1a, 0.2, 0, 0);
    for (var i = 0; i < 3; i++) {
      var a = (i / 3) * Math.PI * 2 + 0.5;
      mg.add("box", Math.sin(a) * 0.9, 1.0, Math.cos(a) * 0.9, 0.9, 1.6, 0.2, y, 0.5 * Math.cos(a), a, 0);
    }
    mg.add("ball2", 0, 3.6, 0.55, 1.5, 1.5, 1.2, 0x7a4a2a);
    mg.add("ball2", 0, 3.4, 0.95, 1.1, 0.95, 0.6, 0xe8c09a);
    mg.add("ball", -0.85, 3.8, 0.4, 0.6, 0.6, 0.3, 0xe8c09a);
    mg.add("ball", 0.85, 3.8, 0.4, 0.6, 0.6, 0.3, 0xe8c09a);
    eyes(mg, 0, 3.75, 1.15, 0.28, 0.3);
    mg.box(-0.3, 3.05, 1.22, 0.3, 3.15, 1.26, 0x3a1a10, "std", true);
    mg.add("cyl", -0.5, 0.4, 0, 0.35, 0.8, 0.35, 0x7a4a2a);
    mg.add("cyl", 0.5, 0.4, 0, 0.35, 0.8, 0.35, 0x7a4a2a);
    return { h: 5.2 };
  };
  BR.Ballerina = function (mg) {
    mg.add("cyl", 0, 5.4, 0, 1.8, 1.7, 1.8, 0xf6f2ea, 0, 0, 0, "gloss");
    mg.add("cyl", 0, 6.28, 0, 1.65, 0.1, 1.65, 0x8a5430);
    mg.add("ball", 0, 6.36, 0, 0.8, 0.16, 0.8, 0xf6e6c8);
    eyes(mg, 0, 5.5, 0.9, 0.3, 0.38);
    mg.box(-0.3, 4.95, 0.9, 0.3, 5.05, 0.95, 0xd84a6a, "std", true);
    mg.add("cyl", 0, 3.9, 0, 0.9, 1.4, 0.7, 0xff9ac8);
    mg.add("cyl", 0, 3.25, 0, 3.4, 0.35, 3.4, 0xffb8d8);
    mg.add("cyl", 0, 3.05, 0, 3.0, 0.25, 3.0, 0xff9ac8);
    mg.add("cyl", -0.35, 1.5, 0, 0.32, 3.0, 0.32, 0xf6d4b8);
    mg.add("cyl", 0.35, 1.5, 0, 0.32, 3.0, 0.32, 0xf6d4b8);
    mg.add("cone", -0.35, 0.15, 0.1, 0.4, 0.3, 0.6, 0xff9ac8, Math.PI, 0, 0);
    mg.add("cone", 0.35, 0.15, 0.1, 0.4, 0.3, 0.6, 0xff9ac8, Math.PI, 0, 0);
    mg.add("cyl", -1.1, 4.8, 0, 0.25, 1.9, 0.25, 0xf6d4b8, 0, 0, 0.5);
    mg.add("cyl", 1.1, 4.8, 0, 0.25, 1.9, 0.25, 0xf6d4b8, 0, 0, -0.5);
    return { h: 6.6, spin: true };
  };
  function elephant(mg, body, ear, accent) {
    mg.add("ball2", 0, 3.0, -0.3, 3.0, 2.6, 3.8, body);
    mg.add("ball2", 0, 4.0, 1.7, 2.3, 2.2, 2.0, body);
    mg.add("ball2", -1.6, 4.1, 1.3, 1.6, 2.0, 0.3, ear, 0, 0.4, 0);
    mg.add("ball2", 1.6, 4.1, 1.3, 1.6, 2.0, 0.3, ear, 0, -0.4, 0);
    mg.add("cyl", 0, 3.0, 2.85, 0.55, 1.6, 0.55, body, 0.3, 0, 0);
    mg.add("cyl", 0, 1.9, 3.1, 0.45, 1.0, 0.45, body, -0.2, 0, 0);
    mg.add("cone", -0.55, 3.3, 2.6, 0.22, 0.8, 0.22, 0xfff6e0, 1.9, 0, 0, "gloss");
    mg.add("cone", 0.55, 3.3, 2.6, 0.22, 0.8, 0.22, 0xfff6e0, 1.9, 0, 0, "gloss");
    eyes(mg, 0, 4.5, 2.55, 0.34, 0.55);
    [[-0.9, 1.0], [0.9, 1.0], [-0.9, -1.4], [0.9, -1.4]].forEach(function (l) {
      mg.add("cyl", l[0], 0.85, l[1], 0.9, 1.7, 0.9, body);
      mg.add("cyl", l[0], 0.1, l[1] + 0.1, 0.95, 0.2, 0.95, accent);
    });
  }
  BR.Cocofanto = function (mg) {
    elephant(mg, 0x7a5232, 0x9a6a42, 0xf6ecd8);
    mg.add("ball2", 0, 5.15, 1.6, 1.9, 0.5, 1.7, 0xfff8ea);
    for (var i = 0; i < 18; i++) {
      var a = i * 2.4;
      mg.add("box", Math.sin(a) * 1.3, 3.0 + Math.cos(i) * 0.9, -0.3 + Math.cos(a) * 1.7, 0.08, 0.5, 0.08, 0x5a3a22, 0.3, a, 0.3);
    }
    return { h: 5.6, trunk: true };
  };
  BR.StrawberryElephant = function (mg) {
    elephant(mg, 0xe8243a, 0xff4a5a, 0x3aa83a);
    for (var i = 0; i < 40; i++) {
      var a = i * 2.39996;
      var y = 2.0 + (i % 8) * 0.35;
      mg.add("box", Math.sin(a) * 1.5, y, -0.3 + Math.cos(a) * 1.9, 0.12, 0.2, 0.12, 0xffe46a, 0, a, 0, "std", true);
    }
    for (var k = 0; k < 6; k++) {
      var b = (k / 6) * Math.PI * 2;
      mg.add("box", Math.sin(b) * 0.6, 5.3, 1.7 + Math.cos(b) * 0.6, 0.5, 0.12, 1.2, 0x2a9a3a, 0.5 * Math.cos(b), b, 0);
    }
    mg.add("cyl", 0, 5.6, 1.7, 0.2, 0.6, 0.2, 0x2a7a2a);
    return { h: 6.2, trunk: true };
  };
  BR.VaccaSaturno = function (mg) {
    mg.add("ball2", 0, 3.2, 0, 3.0, 2.4, 4.0, 0xf8f8f8);
    [[-0.8, 3.9, 0.6], [0.9, 2.8, -0.8], [0.3, 3.6, -1.3], [-1.1, 2.7, -0.2]].forEach(function (p) {
      mg.add("ball", p[0] * 1.0, p[1], p[2], 1.1, 0.9, 1.0, 0x1a1a1a);
    });
    mg.add("ball2", 0, 3.9, 2.1, 1.9, 1.7, 1.6, 0xf8f8f8);
    mg.add("ball2", 0, 3.4, 2.85, 1.3, 0.8, 0.6, 0xffa8b8);
    mg.add("cone", -0.7, 4.85, 2.0, 0.2, 0.7, 0.2, 0xf0e0b0, 0, 0, 0.5);
    mg.add("cone", 0.7, 4.85, 2.0, 0.2, 0.7, 0.2, 0xf0e0b0, 0, 0, -0.5);
    eyes(mg, 0, 4.2, 2.75, 0.3, 0.5);
    [[-0.9, 1.0], [0.9, 1.0], [-0.9, -1.2], [0.9, -1.2]].forEach(function (l) {
      mg.add("cyl", l[0], 0.9, l[1], 0.6, 1.8, 0.6, 0xf8f8f8);
      mg.add("cyl", l[0], 0.12, l[1], 0.65, 0.25, 0.65, 0x3a2a1a);
    });
    return { h: 5.2, ring: 0xe8c890, fly: true };
  };
  BR.Graipuss = function (mg) {
    for (var i = 0; i < 14; i++) {
      var a = i * 2.39996;
      var r = 0.4 + (i % 4) * 0.35;
      mg.add("ball", Math.sin(a) * r, 4.6 - (i % 5) * 0.5, Math.cos(a) * r * 0.8, 1.3, 1.3, 1.3, i % 3 ? 0x7a2ab8 : 0x9a4ad8, 0, 0, 0, "gloss");
    }
    mg.add("ball2", 0, 4.6, 0.9, 1.6, 1.6, 1.4, 0x8a3ac8, 0, 0, 0, "gloss");
    eyes(mg, 0, 4.8, 1.55, 0.36, 0.4);
    mg.add("cyl", 0, 6.0, 0, 0.18, 0.9, 0.18, 0x5a3a1a, 0.3, 0, 0);
    mg.add("box", 0.5, 6.1, 0, 0.9, 0.08, 0.6, 0x3aa84a, 0, 0, -0.3);
    return { h: 6.5, tentacles: true };
  };
  BR.Nuclearo = function (mg) {
    var g = 0x4ac83a;
    mg.add("ball2", 0, 3.4, -0.3, 2.6, 3.0, 3.4, g);
    mg.add("ball2", 0, 5.5, 1.3, 2.0, 1.7, 2.6, g);
    mg.add("box", 0, 4.9, 2.4, 1.5, 0.5, 1.4, 0xb8f0a0);
    teeth(mg, -0.6, 0.6, 5.05, 3.05, 5);
    eyes(mg, 0, 6.1, 2.1, 0.34, 0.6);
    mg.add("cone", 0, 2.6, -2.9, 1.2, 3.2, 1.2, g, -1.9, 0, 0);
    for (var i = 0; i < 6; i++) mg.add("cone", 0, 5.2 - i * 0.55, -0.2 - i * 0.55, 0.35, 0.8, 0.35, 0x9aff3a, -0.4, 0, 0, "glow", true);
    mg.add("cyl", -0.9, 1.0, 0, 0.9, 2.0, 0.9, g);
    mg.add("cyl", 0.9, 1.0, 0, 0.9, 2.0, 0.9, g);
    mg.add("cyl", -1.0, 3.9, 1.6, 0.3, 0.9, 0.3, g, 1.2, 0, 0);
    mg.add("cyl", 1.0, 3.9, 1.6, 0.3, 0.9, 0.3, g, 1.2, 0, 0);
    return { h: 7, stomp: true };
  };
  BR.Combinasion = function (mg) {
    mg.box(-1.6, 0.8, -1.0, 1.6, 5.2, 1.0, 0xd8243a, "gloss");
    mg.box(-1.7, 5.2, -1.1, 1.7, 5.7, 1.1, 0xffd34a, "metal");
    mg.box(-1.3, 2.9, 0.95, 1.3, 4.5, 1.05, 0x1a1a22, "gloss", true);
    [-0.85, 0, 0.85].forEach(function (x) {
      mg.box(x - 0.36, 3.05, 1.02, x + 0.36, 4.35, 1.08, 0xffffff, "glow", true);
      mg.box(x - 0.2, 3.4, 1.08, x + 0.2, 4.0, 1.1, 0xff2a3a, "glow", true);
    });
    eyes(mg, 0, 5.0, 1.1, 0.25, 0.5);
    mg.box(-1.3, 1.4, 0.95, 1.3, 2.3, 1.05, 0xffd34a, "metal");
    mg.add("cyl", 1.9, 3.8, 0, 0.18, 2.0, 0.18, 0xc0c8d0, 0, 0, 0, "metal");
    mg.add("ball2", 1.9, 4.9, 0, 0.6, 0.6, 0.6, 0xff2a3a, 0, 0, 0, "gloss");
    mg.box(-1.2, 0, -0.6, -0.4, 0.8, 0.6, 0x1a1a22);
    mg.box(0.4, 0, -0.6, 1.2, 0.8, 0.6, 0x1a1a22);
    return { h: 6, lever: true };
  };
  BR.DragonCannelloni = function (mg) {
    var p = 0xf6d890;
    for (var i = 0; i < 5; i++) {
      mg.add("cyl", 0, 3.4 + Math.sin(i) * 0.3, 1.6 - i * 1.0, 1.5, 1.1, 1.5, p, Math.PI / 2, 0, 0);
      mg.add("ball", 0, 4.15 + Math.sin(i) * 0.3, 1.6 - i * 1.0, 1.2, 0.35, 0.9, 0xd8341a);
    }
    mg.add("ball2", 0, 4.4, 2.9, 1.8, 1.6, 2.0, p);
    mg.add("box", 0, 4.0, 3.9, 1.2, 0.7, 1.2, p);
    mg.add("cone", -0.5, 5.4, 2.6, 0.3, 0.9, 0.3, 0xd8341a, -0.4, 0, 0.2);
    mg.add("cone", 0.5, 5.4, 2.6, 0.3, 0.9, 0.3, 0xd8341a, -0.4, 0, -0.2);
    eyes(mg, 0, 4.85, 3.6, 0.3, 0.5);
    teeth(mg, -0.45, 0.45, 3.75, 4.5, 4);
    mg.add("cone", 0, 3.2, -3.6, 0.8, 2.0, 0.8, p, -1.6, 0, 0);
    [-1, 1].forEach(function (l) {
      mg.add("cyl", l * 0.7, 1.2, 0.9, 0.5, 2.0, 0.5, p);
      mg.add("cyl", l * 0.7, 1.2, -2.0, 0.5, 2.0, 0.5, p);
    });
    return { h: 6, wings: 0xd8341a, fly: true };
  };

  /** Brainrot-Modell. opts.mutation färbt das Modell. */
  M.brainrot = function (id, opts) {
    opts = opts || {};
    var builder = BR[id];
    var mg = new Merger(mutationFn(opts.mutation, 7));
    var info = builder ? builder(mg) : (BR.Tralalero(mg), { h: 5 });
    if (!info) info = { h: 5 };
    var g = new THREE.Group();
    var body = mg.build();
    g.add(body);
    var parts = { body: body };
    // bewegliche Extras
    function extra(fn) {
      var em = new Merger(mutationFn(opts.mutation, 7));
      fn(em);
      var o = em.build();
      g.add(o);
      return o;
    }
    if (info.prop) {
      parts.prop = extra(function (em) {
        em.box(-1.6, -0.12, -0.05, 1.6, 0.12, 0.05, 0x3a3a3a, "metal");
        em.box(-0.12, -1.6, -0.05, 0.12, 1.6, 0.05, 0x3a3a3a, "metal");
      });
      parts.prop.position.set(info.prop[0], info.prop[1], info.prop[2]);
    }
    if (info.bat) {
      parts.bat = extra(function (em) {
        em.add("cyl", 0, 1.2, 0, 0.35, 2.8, 0.35, 0xe0b878, 0, 0, 0, "gloss");
        em.add("cyl", 0, -0.4, 0, 0.18, 0.7, 0.18, 0x5a3a22);
      });
      parts.bat.position.set(1.7, 3.2, 0.4);
    }
    if (info.swords) {
      parts.swords = extra(function (em) {
        em.box(-0.06, 0, -0.06, 0.06, 2.6, 0.06, 0xdfe6ee, "metal");
        em.box(-0.3, -0.05, -0.12, 0.3, 0.08, 0.12, 0x2a2a2a);
        em.box(-0.08, -0.7, -0.08, 0.08, -0.05, 0.08, 0x1a1a1a);
      });
      parts.swords.position.set(1.6, 3.0, 0.5);
      parts.swords2 = parts.swords.clone();
      parts.swords2.position.set(-1.6, 3.0, 0.5);
      g.add(parts.swords2);
    }
    if (info.ring) {
      var rm = new Merger(mutationFn(opts.mutation, 7));
      rm.add("tor", 0, 0, 0, 7.5, 7.5, 7.5, info.ring, Math.PI / 2, 0, 0, "gloss");
      rm.add("tor", 0, 0, 0, 6.6, 6.6, 5, lerpHex(info.ring, 0x8a5a3a, 0.5), Math.PI / 2, 0, 0, "gloss");
      parts.ring = rm.build();
      parts.ring.position.y = 3.3;
      parts.ring.rotation.z = 0.35;
      g.add(parts.ring);
    }
    if (info.wings) {
      [-1, 1].forEach(function (sd) {
        var wg = extra(function (em) {
          em.add("box", sd * 1.6, 0, 0, 3.2, 0.12, 1.8, info.wings, 0, 0, 0);
          em.add("box", sd * 3.0, 0.3, -0.4, 1.2, 0.1, 1.2, info.wings, 0, 0.5 * sd, 0);
        });
        wg.position.set(sd * 0.6, 4.5, 0.4);
        parts[sd < 0 ? "wingL" : "wingR"] = wg;
      });
    }
    if (info.tentacles) {
      parts.tent = [];
      for (var t = 0; t < 6; t++) {
        var a = (t / 6) * Math.PI * 2;
        var tg = extra(function (em) {
          em.add("cyl", 0, -1.0, 0, 0.32, 2.0, 0.32, 0x6a2aa8);
          em.add("ball", 0, -2.05, 0, 0.36, 0.36, 0.36, 0x8a4ad8);
        });
        tg.position.set(Math.sin(a) * 1.0, 3.0, Math.cos(a) * 0.9);
        parts.tent.push(tg);
      }
    }
    if (info.lever) parts.lever = true;
    g.userData.br = { info: info, parts: parts };
    g.userData.kind = "brainrot";
    g.userData.height = info.h;
    return g;
  };

  /** Brainrot-Animation (t = Zeit in s) */
  M.animBrainrot = function (g, t, moving) {
    var br = g.userData.br;
    if (!br) return;
    var info = br.info, P = br.parts;
    var bob = info.fly ? 1.2 + Math.sin(t * 2.2) * 0.5 : moving ? Math.abs(Math.sin(t * 6)) * 0.35 : Math.abs(Math.sin(t * 2.5)) * 0.12;
    if (info.hop) bob = Math.abs(Math.sin(t * 4)) * 1.0;
    if (info.stomp) bob = Math.abs(Math.sin(t * 3)) * 0.25;
    g.children.forEach(function (c) {
      if (c.userData._baseY === undefined) c.userData._baseY = c.position.y;
      c.position.y = c.userData._baseY + bob;
    });
    if (info.spin) P.body.rotation.y = t * 2.5;
    if (P.prop) P.prop.rotation.z = t * 25;
    if (P.bat) P.bat.rotation.x = -0.6 + Math.sin(t * 4) * 0.9;
    if (P.swords) {
      P.swords.rotation.z = Math.sin(t * 5) * 0.8;
      P.swords2.rotation.z = -Math.sin(t * 5) * 0.8;
    }
    if (P.ring) P.ring.rotation.y = t * 0.8;
    if (P.wingL) {
      P.wingL.rotation.z = Math.sin(t * 6) * 0.5;
      P.wingR.rotation.z = -Math.sin(t * 6) * 0.5;
    }
    if (P.tent) {
      P.tent.forEach(function (tg, i) {
        tg.rotation.x = Math.sin(t * 3 + i) * 0.4;
        tg.rotation.z = Math.cos(t * 2.6 + i) * 0.3;
      });
    }
    if (info.trunk) P.body.rotation.z = Math.sin(t * 1.5) * 0.03;
  };

  // ------------------------------------------------------------------
  // Schatztruhe
  // ------------------------------------------------------------------
  M.chest = function (color, kindId) {
    var g = new THREE.Group();
    // Blender-Modell: Korpus + Deckel (Deckel-Ursprung = Scharnier hinten oben)
    var As = IM.Assets;
    var kd = kindId === "Diamond" || kindId === "Gold" ? kindId : "Wood";
    if (As && As.has("chest" + kd) && As.has("lid" + kd)) {
      g.add(As.model(THREE, "chest" + kd, M.quality));
      var lidM = new THREE.Group();
      lidM.position.set(0, 1.8, -1.2);
      lidM.add(As.model(THREE, "lid" + kd, M.quality));
      g.add(lidM);
      g.userData.lid = lidM;
      return g;
    }
    var trim = kindId === "Diamond" ? 0xbaf4ff : 0xffd34a;
    var body = kindId === "Wood" ? 0x8a5428 : kindId === "Gold" ? 0xd89a20 : 0x3a9ad8;
    var mg = new Merger();
    mg.box(-1.8, 0, -1.2, 1.8, 1.8, 1.2, body, kindId === "Wood" ? "std" : "gloss");
    mg.box(-1.85, 0, -1.25, -1.5, 1.85, 1.25, trim, "metal");
    mg.box(1.5, 0, -1.25, 1.85, 1.85, 1.25, trim, "metal");
    mg.box(-1.85, 0.75, 1.2, 1.85, 1.0, 1.28, trim, "metal");
    mg.box(-0.35, 1.0, 1.2, 0.35, 1.7, 1.35, trim, "metal");
    mg.box(-1.6, 1.6, -1.0, 1.6, 1.8, 1.0, 0xfff2a0, "glow", true);
    g.add(mg.build());
    var lid = new THREE.Group();
    lid.position.set(0, 1.8, -1.2);
    var lm = new Merger();
    lm.add("cyl", 0, 0, 1.2, 1.2, 3.6, 2.4, body, 0, 0, Math.PI / 2, kindId === "Wood" ? "std" : "gloss");
    lm.box(-1.85, -0.1, -0.05, -1.5, 1.25, 2.45, trim, "metal");
    lm.box(1.5, -0.1, -0.05, 1.85, 1.25, 2.45, trim, "metal");
    lm.box(-0.3, -0.2, 2.35, 0.3, 0.4, 2.5, trim, "metal");
    lid.add(lm.build());
    g.add(lid);
    g.userData.lid = lid;
    return g;
  };

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
  M.init = function (three, quality) {
    THREE = three;
    tm4 = new THREE.Matrix4();
    tn3 = new THREE.Matrix3();
    tq = new THREE.Quaternion();
    te = new THREE.Euler();
    ts = new THREE.Vector3();
    tp = new THREE.Vector3();
    tv = new THREE.Vector3();
    tc = new THREE.Color();
    M.quality = quality;
    makeMats();
    M.ready = true;
  };

  IM.Models = M;
})(typeof window !== "undefined" ? window : globalThis);
