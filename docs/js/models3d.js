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
  var figMat, figGlow, figDepth;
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
    M.mats.gloss = std(0.42, 0.0);
    if (!low) {
      // reines Weiß und grelle Farben gibt es draußen nicht: etwas gedämpft wirkt es echter
      M.mats.std.color.setRGB(0.94, 0.94, 0.93);
      M.mats.gloss.color.setRGB(0.95, 0.95, 0.94);
      M.mats.std.envMapIntensity = 0.7;
      M.mats.gloss.envMapIntensity = 0.75;
    }
    M.mats.metal = std(0.28, 0.95);
    M.mats.glass = std(0.06, 0.25, { envMapIntensity: 2.2 });
    M.mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    M.mats.glow.color.setRGB(2.2, 2.2, 2.2); // > 1 => leuchtet (Bloom)
    M.mats.glow.toneMapped = true;
    M.matList = [M.mats.std, M.mats.gloss, M.mats.metal, M.mats.glass, M.mats.glow];
    // Figuren: ein Material für alles (Glanz, Metall und Spiegelung stehen je Punkt im Attribut "rm")
    figGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
    figGlow.color = M.mats.glow.color; // dieselbe Farbe: Tag/Nacht wirkt mit
    figMat = std(1, 1);
    if (!low) {
      figMat.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 rm;\nvarying vec3 vRM;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRM = rm;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vRM;")
          .replace("#include <envmap_physical_pars_fragment>", "#define envMapIntensity vRM.z\n#include <envmap_physical_pars_fragment>")
          .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vRM.x;")
          .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vRM.y;");
      };
      figMat.customProgramCacheKey = function () {
        return "fig1";
      };
      M.matList.push(figMat);
    }
    figDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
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
    return weld(P, N);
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
    return (GEO[name] = weld(ni.attributes.position.array, ni.attributes.normal.array));
  }
  // gleiche Ecken nur einmal speichern
  function weld(p, n) {
    var P = [], N = [], ix = [], seen = {};
    for (var i = 0; i < p.length; i += 3) {
      var k = "";
      for (var j = 0; j < 3; j++) k += Math.round(p[i + j] * 1e4) + "," + Math.round(n[i + j] * 1e3) + ",";
      if (seen[k] === undefined) {
        seen[k] = P.length / 3;
        P.push(p[i], p[i + 1], p[i + 2]);
        N.push(n[i], n[i + 1], n[i + 2]);
      }
      ix.push(seen[k]);
    }
    return { p: new Float32Array(P), n: new Float32Array(N), ix: ix };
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
    var bucket = this.b[mat] || (this.b[mat] = { p: [], n: [], c: [], ix: [], t: mat === "world" && IM.Tex && IM.Tex.on ? [] : null });
    var A = geoArrays(geo);
    tp.set(cx, cy, cz);
    te.set(rx || 0, ry || 0, rz || 0);
    tq.setFromEuler(te);
    ts.set(sx, sy, sz);
    tm4.compose(tp, tq, ts);
    tn3.getNormalMatrix(tm4);
    tc.setHex(hex);
    var P = bucket.p, N = bucket.n, Cc = bucket.c;
    var T = bucket.t;
    var tx = 0;
    if (T) {
      var tilt = Math.max(Math.abs(Math.sin(rx || 0)), Math.abs(Math.sin(rz || 0)));
      tx = IM.Tex.classify(tc.r, tc.g, tc.b, Math.abs(sx), Math.abs(sy), Math.abs(sz), geo === "box" && tilt > 0.2 && tilt < 0.95 ? 0.6 : 0);
    }
    var base = P.length / 3;
    for (var q = 0; q < A.ix.length; q++) bucket.ix.push(base + A.ix[q]);
    for (var i = 0; i < A.p.length; i += 3) {
      tv.set(A.p[i], A.p[i + 1], A.p[i + 2]).applyMatrix4(tm4);
      P.push(tv.x, tv.y, tv.z);
      tv.set(A.n[i], A.n[i + 1], A.n[i + 2]).applyMatrix3(tn3).normalize();
      N.push(tv.x, tv.y, tv.z);
      Cc.push(tc.r, tc.g, tc.b);
      if (T) T.push(tx);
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
      if (!self.colorFn || keep) {
        // ohne Mutation: Ecken einfach übernehmen
        var bk = self.b[pp[1]] || (self.b[pp[1]] = { p: [], n: [], c: [], ix: [] });
        var b0 = bk.p.length / 3;
        var r = tint ? tc.r : 1, gr = tint ? tc.g : 1, bl = tint ? tc.b : 1;
        for (var v = 0; v < pos.length; v += 3) {
          tv.set(pos[v], pos[v + 1], pos[v + 2]).applyMatrix4(tm4);
          bk.p.push(tv.x, tv.y, tv.z);
          tv.set(nor[v], nor[v + 1], nor[v + 2]).applyMatrix3(tn3).normalize();
          bk.n.push(tv.x, tv.y, tv.z);
          bk.c.push(col[v] * r, col[v + 1] * gr, col[v + 2] * bl);
        }
        for (v = 0; v < idx.length; v++) bk.ix.push(b0 + idx[v]);
        return;
      }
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
        var bucket = self.b[mat] || (self.b[mat] = { p: [], n: [], c: [], ix: [] });
        for (var k = 0; k < 3; k++) {
          var j = idx[t + k] * 3;
          tv.set(pos[j], pos[j + 1], pos[j + 2]).applyMatrix4(tm4);
          bucket.ix.push(bucket.p.length / 3);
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
      if (bk.t && bk.t.length * 3 === bk.p.length) geo.setAttribute("tx", new THREE.Float32BufferAttribute(bk.t, 1));
      geo.setIndex(bk.ix);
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
  function starPath(x, cx, cy, r) {
    x.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / 5;
      var q = i % 2 ? r * 0.5 : r;
      x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    x.closePath();
  }
  function faceMaterial(f) {
    var key = [f.eye, f.eyeColor, f.mouth, f.brow, f.blush ? 1 : 0, f.glasses, f.stache ? f.stache : 0, f.freckles ? 1 : 0, f.bm || ""].join("|");
    if (faceMats[key]) return faceMats[key];
    var c = doc.createElement("canvas");
    var big2 = M.quality > 0 ? 4 : 2;
    c.width = c.height = 128 * big2;
    var x = c.getContext("2d");
    x.scale(big2, big2);
    function hx(n) {
      return "#" + ("000000" + n.toString(16)).slice(-6);
    }
    function oval(cx, cy, rx, ry, col, rot) {
      x.fillStyle = col;
      x.beginPath();
      x.ellipse(cx, cy, rx, ry, rot || 0, 0, Math.PI * 2);
      x.fill();
    }
    x.lineCap = "round";
    x.lineJoin = "round";
    // Wangen: weicher Schimmer
    if (f.blush) {
      [24, 104].forEach(function (cx) {
        var g = x.createRadialGradient(cx, 82, 1, cx, 82, 13);
        g.addColorStop(0, "rgba(255,96,110,0.5)");
        g.addColorStop(1, "rgba(255,96,110,0)");
        oval(cx, 82, 13, 10, g);
      });
    }
    if (f.freckles) {
      [[23, 77], [30, 80], [27, 85], [98, 80], [105, 77], [101, 85]].forEach(function (p) {
        oval(p[0], p[1], 1.5, 1.3, "rgba(120,60,24,0.5)");
      });
    }
    // Augen
    var LINE = "#2b1a16";
    function curve(w, x0, y0, cx, cy, x1, y1) {
      x.strokeStyle = LINE;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(x0, y0);
      x.quadraticCurveTo(cx, cy, x1, y1);
      x.stroke();
    }
    [40, 88].forEach(function (ex, side) {
      var s = side ? 1 : -1; // außen
      if (f.eye === "blink") return curve(4.5, ex - 11, 63, ex, 69, ex + 11, 63);
      if (f.eye === "happy") return curve(5, ex - 11, 66, ex, 49, ex + 11, 66);
      if (f.eye === "wink" && side) return curve(5, ex - 11, 65, ex, 52, ex + 11, 65);
      var big = f.eye === "big";
      var rw = big ? 13.5 : 11.5, rh = big ? 17 : 14.5, ey = 61;
      x.save();
      x.beginPath();
      x.ellipse(ex, ey, rw, rh, 0, 0, Math.PI * 2);
      x.clip();
      var wg = x.createLinearGradient(0, ey - rh, 0, ey + rh);
      wg.addColorStop(0, "#c9cfde");
      wg.addColorStop(0.35, "#ffffff");
      x.fillStyle = wg;
      x.fillRect(ex - 20, ey - 20, 40, 40);
      var ix = ex - s * 1.2, iy = ey + 1.5, ir = big ? 10.6 : 9.2;
      if (f.eye === "star") {
        x.fillStyle = hx(f.eyeColor);
        starPath(x, ix, iy, 12);
        x.fill();
      } else {
        // Iris: unten heller, dunkler Rand
        oval(ix, iy, ir, ir * 1.12, hx(lerpHex(f.eyeColor, 0x000000, 0.55)));
        var ig = x.createLinearGradient(0, iy - ir, 0, iy + ir);
        ig.addColorStop(0, hx(lerpHex(f.eyeColor, 0x000000, 0.35)));
        ig.addColorStop(1, hx(lerpHex(f.eyeColor, 0xffffff, 0.35)));
        oval(ix, iy, ir - 1.3, ir * 1.12 - 1.3, ig);
        oval(ix, iy - 0.3, ir * 0.52, ir * 0.6, "#0d0b12");
      }
      oval(ix - 3.4, iy - 4.6, big ? 3.6 : 3.1, big ? 3.9 : 3.4, "#ffffff");
      oval(ix + 3.4, iy + 4.4, 1.5, 1.5, "rgba(255,255,255,0.85)");
      if (f.eye === "cool") {
        x.fillStyle = LINE;
        x.fillRect(ex - 20, ey - 20, 40, 15);
      }
      x.restore();
      // Lidstrich, außen etwas kräftiger
      x.fillStyle = LINE;
      x.beginPath();
      if (f.eye === "cool") {
        x.moveTo(ex - rw - 2, ey - 5);
        x.lineTo(ex + rw + 2, ey - 5);
        x.lineTo(ex + rw + 1, ey - 8.5);
        x.lineTo(ex - rw - 1, ey - 8.5);
      } else {
        x.moveTo(ex - s * (rw + 0.2), ey - 3);
        x.quadraticCurveTo(ex - s * rw * 0.7, ey - rh - 2.6, ex, ey - rh - 2.6);
        x.quadraticCurveTo(ex + s * (rw + 1), ey - rh - 2.2, ex + s * (rw + 2.4), ey - 3.5);
        x.quadraticCurveTo(ex + s * rw * 0.75, ey - rh + 1.4, ex, ey - rh + 0.6);
        x.quadraticCurveTo(ex - s * rw * 0.7, ey - rh + 1, ex - s * (rw + 0.2), ey - 3);
      }
      x.fill();
    });
    // Augenbrauen: innen dicker, außen spitz. Laune: innen tief = wütend
    var ba = f.bm === "angry" ? 8 : f.bm === "sad" ? -7 : 0;
    x.fillStyle = hx(f.brow);
    [-1, 1].forEach(function (s) {
      var X = function (d) {
        return 64 + s * d;
      };
      x.beginPath();
      x.moveTo(X(13), 36 + ba);
      x.quadraticCurveTo(X(25), 29.5 + ba * 0.3, X(38), 37 - ba * 0.4);
      x.quadraticCurveTo(X(25), 35.5 + ba * 0.3, X(13.5), 41 + ba);
      x.quadraticCurveTo(X(11.5), 38.5 + ba, X(13), 36 + ba);
      x.fill();
    });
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
    } else if (f.glasses === "star" || f.glasses === "heart") {
      [40, 88].forEach(function (ex) {
        if (f.glasses === "star") starPath(x, ex, 61, 26);
        else {
          x.beginPath();
          x.moveTo(ex, 82);
          x.bezierCurveTo(ex - 34, 60, ex - 18, 34, ex, 50);
          x.bezierCurveTo(ex + 18, 34, ex + 34, 60, ex, 82);
          x.closePath();
        }
        x.fillStyle = f.glasses === "star" ? "#ffd21a" : "#ff3a7a";
        x.fill();
        x.lineWidth = 4;
        x.strokeStyle = f.glasses === "star" ? "#b06a00" : "#8a0a3a";
        x.stroke();
        x.fillStyle = "rgba(255,255,255,0.65)";
        x.beginPath();
        x.ellipse(ex - 7, 55, 5, 3, -0.6, 0, Math.PI * 2);
        x.fill();
      });
      x.lineWidth = 5;
      x.beginPath();
      x.moveTo(60, 58);
      x.lineTo(68, 58);
      x.stroke();
    } else if (f.glasses === "mono") {
      x.strokeStyle = "#e0a820";
      x.lineWidth = 5;
      x.beginPath();
      x.arc(88, 60, 19, 0, Math.PI * 2);
      x.stroke();
      x.lineWidth = 2.5;
      x.beginPath();
      x.moveTo(105, 68);
      x.quadraticCurveTo(118, 90, 110, 126);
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
    var my = f.stache ? 103 : 97;
    if (f.mouth === "grin") {
      x.save();
      x.beginPath();
      x.moveTo(46, my - 4);
      x.quadraticCurveTo(64, my - 0.5, 82, my - 4);
      x.quadraticCurveTo(79, my + 13, 64, my + 13);
      x.quadraticCurveTo(49, my + 13, 46, my - 4);
      x.closePath();
      x.fillStyle = "#6a1a24";
      x.fill();
      x.clip();
      oval(64, my + 13, 11, 6, "#f0707c");
      x.fillStyle = "#ffffff";
      x.beginPath();
      x.moveTo(44, my - 6);
      x.lineTo(84, my - 6);
      x.lineTo(80, my + 1.4);
      x.quadraticCurveTo(64, my + 5, 48, my + 1.4);
      x.fill();
      x.restore();
      curve(3, 45, my - 4.5, 64, my - 0.5, 83, my - 4.5);
    } else if (f.mouth === "open") {
      x.save();
      x.beginPath();
      x.ellipse(64, my + 2, 8.5, 9.5, 0, 0, Math.PI * 2);
      x.fillStyle = "#6a1a24";
      x.fill();
      x.clip();
      oval(64, my + 10, 7.5, 5.5, "#f0707c");
      x.restore();
    } else if (f.mouth === "sad") curve(4, 52, my + 6, 64, my - 4, 76, my + 6);
    else if (f.mouth === "smirk") {
      curve(4, 50, my + 1, 66, my + 7, 79, my - 4);
      curve(3, 77, my - 6, 80, my - 5, 81.5, my - 1.5);
    } else {
      curve(4, 49, my - 2, 64, my + 10, 79, my - 2);
      curve(2.6, 46.5, my - 1, 48, my - 3.5, 50.5, my - 4);
      curve(2.6, 77.5, my - 4, 80, my - 3.5, 81.5, my - 1);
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
  var FEMALE = { Helga: 1, Frieda: 1, Greta: 1, Ilse: 1, Erna: 1, Lotte: 1, Hanna: 1, Rosi: 1, Trude: 1, Mia: 1, Susi: 1, Lena: 1, Dora: 1, Dana: 1 };
  M.FEMALE = FEMALE;

  M.lookFor = function (seed, rarity, opts) {
    opts = opts || {};
    var r = rng(seed * 7919 + 13);
    var fem = opts.name ? !!FEMALE[opts.name] : r() < 0.45;
    var hairCol = pick(r, HAIRS);
    var L = {
      skin: pick(r, SKINS),
      hair: hairCol,
      fem: fem,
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
      L.shoes = 0xdfe4ec;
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
  // Handys: nur die eigene Figur und Nahaufnahmen in voller Feinheit
  var figLow = false;
  function hn(n) {
    return figLow && IM.Assets.has(n + "_l") ? n + "_l" : n;
  }
  function darker(h, k) {
    return lerpHex(h, 0x000000, k);
  }

  var HAIR_TOP = { spiky: "h_hairSpiky", curly: "h_hairCurly", mohawk: "h_hairMohawk", bun: "h_hairBun", bob: "h_hairBob", long: "h_hairBob", ponytail: "h_hairPony" };
  function hairA(mg, L) {
    var st = L.hairStyle;
    if (st === "bald") return;
    var hat = L.hat !== "none" && !OPEN_HATS[L.hat];
    var h = L.hair;
    if (L.hat === "frog" || L.hat === "dino") return;
    mg.asset(hn(hat ? "h_hairBase" : HAIR_TOP[st] || "h_hairShort"), 0, 0, 0, h);
    if (st === "bob") mg.asset(hn("h_tailBob"), 0, 0, 0, h);
    else if (st === "long") mg.asset(hn("h_tailLong"), 0, 0, 0, h);
    else if (st === "ponytail") {
      mg.asset(hn("h_ponyTie"), 0, 0, 0, 0xffffff);
    }
  }

  // Hüte, unter denen man die Frisur noch sieht
  var OPEN_HATS = { phones: 1, halo: 1, cat: 1 };
  // Weihnachtsmütze: Plüschrand, Zipfel hängt zur Seite, Bommel
  function santaHat(mg, c) {
    var i;
    for (i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2;
      mg.add("ball", Math.sin(a) * 0.76, 1.34, Math.cos(a) * 0.76, 0.46, 0.42, 0.46, i % 2 ? 0xffffff : 0xf0f4fb);
    }
    var z = [[0, 1.5, 1.52, 0.8], [0.03, 1.78, 1.36, 0.72], [0.12, 2.04, 1.14, 0.64], [0.28, 2.25, 0.92, 0.56], [0.5, 2.38, 0.72, 0.48], [0.73, 2.38, 0.56, 0.42], [0.93, 2.27, 0.44, 0.38], [1.07, 2.1, 0.34, 0.34]];
    for (i = 0; i < z.length * 2 - 1; i++) {
      var p = z[i >> 1];
      var q = z[Math.min(z.length - 1, (i + 1) >> 1)];
      mg.add("ball2", (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, -i * 0.01, (p[2] + q[2]) / 2, (p[3] + q[3]) / 2, (p[2] + q[2]) / 2, c);
    }
    mg.add("ball", 1.13, 1.86, -0.14, 0.42, 0.42, 0.42, 0xffffff);
  }
  function hatA(mg, L) {
    var c = L.hatColor;
    var m = { helmet: "h_helmet", cap: "h_cap", beanie: "h_beanie", tophat: "h_tophat", cowboy: "h_cowboy", crown: "h_crown" }[L.hat];
    if (m) mg.asset(hn(m), 0, 0, 0, c);
    else if (L.hat === "santa") santaHat(mg, c);
    else if (L.hat !== "none" && L.hat !== "halo" && IM.Assets.has("w_" + L.hat)) mg.asset("w_" + L.hat, 0, 0, 0, c);
  }
  // Rückenteile und bewegliche Hüte (Kleiderschrank, look3d.js)
  function wearParts(g, L, upper, head, part) {
    if (!hasH()) return;
    var w = null;
    function piece(name, parent, hex, x, y, z) {
      if (!IM.Assets.has(name)) return null;
      var o = pivot(x || 0, y || 0, z || 0);
      part(o, function (mg) {
        mg.asset(name, 0, 0, 0, hex === undefined ? 0xffffff : hex);
      });
      parent.add(o);
      return o;
    }
    if (L.hat === "prop") {
      w = w || {};
      w.prop = piece("w_propB", head, 0xffffff, 0, 2.24, 0);
    } else if (L.hat === "halo") {
      w = w || {};
      w.halo = piece("w_halo", head);
    }
    if (L.back === "pack" || L.back === "jet") {
      piece("b_" + L.back, upper, L.backColor);
      if (L.back === "jet") {
        w = w || {};
        w.jet = [];
        [-0.48, 0.48].forEach(function (x) {
          var f = pivot(x, 1.7, -0.98);
          part(f, function (m) {
          m.add("cone", 0, -0.42, 0, 0.42, 0.95, 0.42, 0xffa02a, Math.PI, 0, 0, "glow", true);
          m.add("cone", 0, -0.28, 0, 0.24, 0.6, 0.24, 0xfff6c0, Math.PI, 0, 0, "glow", true);
          }, { raw: true });
          upper.add(f);
          w.jet.push(f);
        });
      }
    } else if (L.back === "angel" || L.back === "bat" || L.back === "ice") {
      w = w || {};
      w.wings = [1, -1].map(function (s) {
        var pv = pivot(0.32 * s, 3.25, -0.6);
        part(pv, function (mg) {
          mg.asset("b_" + L.back, 0, 0, 0, 0xffffff);
        }, { flip: s < 0 });
        upper.add(pv);
        return pv;
      });
    }
    if (w) {
      w.t = Math.random() * 6;
      g.userData.wear = w;
    }
  }
  function wearTick(g, dt) {
    var w = g.userData.wear;
    if (!w) return;
    w.t += dt;
    var o = g.userData.pose;
    // Flügel schlagen schneller, wenn die Arme oben sind (Sprung, Gleiten)
    var up = o && Math.abs(o[ARM_UP]) > 1.3 ? 1 : 0;
    w.f = (w.f || 0) + (up - (w.f || 0)) * Math.min(1, dt * 6);
    w.ph = (w.ph || 0) + dt * (2.2 + w.f * 11);
    if (w.wings) {
      var a = -0.42 + Math.sin(w.ph) * (0.14 + w.f * 0.4);
      w.wings[0].rotation.set(0, -a, 0);
      w.wings[1].rotation.set(0, a, 0);
    }
    if (w.prop) w.prop.rotation.y = w.ph * 1.6;
    if (w.halo) {
      w.halo.position.y = Math.sin(w.t * 2) * 0.07;
      w.halo.rotation.z = Math.sin(w.t * 1.3) * 0.05;
    }
    if (w.jet) w.jet.forEach(function (f, i) {
      var s = 0.55 + w.f * 0.9 + Math.sin(w.t * 31 + i * 2) * 0.14;
      f.scale.set(0.8 + s * 0.2, s, 0.8 + s * 0.2);
    });
  }
  var ARM_UP = 6; // Schulter links (anim3d.js)

  function torsoA(mg, L) {
    var s = L.shirt;
    var j = L.jacket || s;
    var o = L.outfit;
    var suit = o === "suit" || o === "royal";
    mg.asset(hn("h_torso"), 0, 0, 0, suit ? j : s);
    mg.asset(hn("h_hips"), 0, 0, 0, L.pants);
    if (o === "tee" || o === "overalls" || o === "vest") mg.asset(hn("h_tee"), 0, 0, 0, lerpHex(s, 0x000000, 0.14));
    if (o === "tee") mg.asset(hn("h_print"), 0, 0, 0, 0xffffff);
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
    if (o === "suit") {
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
      case "santa":
        santaHat(mg, c);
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

  // Gelenke: Ellbogen und Knie sitzen auf dieser Höhe unter Schulter und Hüfte
  var ELBOW = 0.86;
  var KNEE = 0.92;
  function buildUpperArm(mg, L) {
    var sleeve = L.outfit === "suit" || L.outfit === "royal" ? L.jacket : L.shirt;
    if (hasH()) {
      mg.asset(hn(L.sleeves === "long" ? "h_armUpL" : "h_sleeveS"), 0, 0, 0, sleeve);
      if (L.sleeves !== "long") mg.asset(hn("h_armUpS"), 0, 0, 0, L.skin);
      if (L.outfit === "royal") mg.asset(hn("h_crystalPad"), 0, 0, 0, 0xffffff);
      else if (L.epaulets) mg.asset(hn("h_epaulet"), 0, 0, 0, 0xffffff);
    } else mg.rbox(-0.48, -0.95, -0.48, 0.48, 0.05, 0.48, sleeve);
  }
  function buildLowerArm(mg, L, side) {
    var sleeve = L.outfit === "suit" || L.outfit === "royal" ? L.jacket : L.shirt;
    var y = ELBOW;
    if (hasH()) {
      if (L.sleeves === "long") {
        mg.asset(hn("h_armLowL"), 0, y, 0, sleeve);
        if (L.outfit === "royal") mg.asset(hn("h_cuff"), 0, y, 0, 0xffffff);
      } else mg.asset(hn("h_armLowS"), 0, y, 0, L.skin);
      mg.asset(hn(side < 0 ? "h_fistL" : "h_fistR"), 0, y, 0, L.skin);
    } else {
      mg.rbox(-0.43, y - 1.65, -0.43, 0.43, y - 0.72, 0.43, L.sleeves === "long" ? sleeve : L.skin);
      mg.rbox(-0.44, y - 2.05, -0.44, 0.44, y - 1.5, 0.44, L.skin);
    }
  }
  function buildPickaxe(mg) {
    mg.add("cyl", 0, 0, 0.9, 0.2, 2.8, 0.2, 0x8a5a32, Math.PI / 2, 0, 0);
    mg.add("box", 0, 0, 2.25, 0.34, 1.9, 0.26, 0x9aa4b0, 0, 0, 0, "metal");
    mg.add("cone", 0, 1.05, 2.25, 0.3, 0.4, 0.3, 0x9aa4b0, 0, 0, 0, "metal");
    mg.add("cone", 0, -1.05, 2.25, 0.3, 0.4, 0.3, 0x9aa4b0, Math.PI, 0, 0, "metal");
  }
  function buildUpperLeg(mg, L) {
    if (hasH()) mg.asset(hn("h_thigh"), 0, 0, 0, L.pants);
    else mg.rbox(-0.48, -1.0, -0.48, 0.48, 0.1, 0.48, L.pants);
  }
  function buildLowerLeg(mg, L) {
    var y = KNEE;
    if (hasH()) {
      mg.asset(hn("h_shin"), 0, y, 0, L.pants);
      mg.asset(hn("h_shoe"), 0, y, 0, L.shoes);
      mg.asset(hn("h_lace"), 0, y, 0, 0xffffff);
      mg.asset(hn("h_sole"), 0, y, 0, lerpHex(L.shoes, 0xffffff, 0.6));
      return;
    }
    mg.rbox(-0.46, y - 1.62, -0.46, 0.46, y - 0.8, 0.46, L.pants);
    mg.rbox(-0.5, y - 2.0, -0.52, 0.5, y - 1.5, 0.68, L.shoes, "gloss");
    mg.box(-0.52, y - 2.0, -0.54, 0.52, y - 1.86, 0.7, lerpHex(L.shoes, 0xffffff, 0.6));
  }

  // ------------------------------------------------------------------
  // Figuren backen: alle Teile einer Figur in EIN Netz (Gelenke = Knochen).
  // Gleicher Look -> gleiche Geometrie (Zwischenspeicher), fern -> einfache Stufe.
  // ------------------------------------------------------------------
  var RM = { std: [0.78, 0, 0.7, 0.94, 0.94, 0.93], gloss: [0.42, 0, 0.75, 0.95, 0.95, 0.94], metal: [0.28, 0.95, 1, 1, 1, 1], glass: [0.06, 0.25, 2.2, 1, 1, 1] };
  var geoCache = {};
  var geoKeys = [];
  var GEO_MAX = 70;
  function cached(key, make) {
    var e = geoCache[key];
    var i = geoKeys.indexOf(key);
    if (i >= 0) geoKeys.splice(i, 1);
    geoKeys.push(key);
    if (!e) {
      e = geoCache[key] = make();
      if (geoKeys.length > GEO_MAX) {
        // älteste wegräumen; wird sie noch gezeigt, lädt three.js sie einfach neu hoch
        var old = geoKeys.shift();
        geoCache[old].forEach(function (g) {
          if (g) g.dispose();
        });
        delete geoCache[old];
      }
    }
    return e;
  }
  function shareTree(g) {
    var l = [];
    g.traverse(function (o) {
      if (o.geometry) {
        o.geometry.userData.shared = true;
        l.push(o.geometry);
      }
    });
    return l;
  }
  function bake(parts, low) {
    figLow = low;
    var out = [null, null];
    var B = [0, 1].map(function () {
      return { p: [], n: [], c: [], r: [], ix: [], s: [] };
    });
    parts.forEach(function (pt, bone) {
      var mg = new Merger(pt.raw ? null : pt.mut);
      pt.fn(mg);
      for (var k in mg.b) {
        var a = mg.b[k];
        var o = B[k === "glow" ? 1 : 0];
        var m = M.quality > 0 && RM[k] ? RM[k] : [0, 0, 0, 1, 1, 1];
        var b0 = o.p.length / 3;
        var f = pt.flip ? -1 : 1;
        for (var i = 0; i < a.p.length; i += 3) {
          o.p.push(a.p[i] * f, a.p[i + 1], a.p[i + 2]);
          o.n.push(a.n[i] * f, a.n[i + 1], a.n[i + 2]);
          o.c.push(a.c[i] * m[3], a.c[i + 1] * m[4], a.c[i + 2] * m[5]);
          o.r.push(m[0], m[1], m[2]);
          o.s.push(bone, 0, 0, 0);
        }
        for (i = 0; i < a.ix.length; i += 3) o.ix.push(b0 + a.ix[i], b0 + a.ix[i + (pt.flip ? 2 : 1)], b0 + a.ix[i + (pt.flip ? 1 : 2)]);
      }
    });
    B.forEach(function (o, i) {
      if (!o.p.length) return;
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(o.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(o.n, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(o.c, 3));
      if (!i && M.quality > 0) g.setAttribute("rm", new THREE.Float32BufferAttribute(o.r, 3));
      var w = new Uint8Array(o.s.length);
      for (var j = 0; j < w.length; j += 4) w[j] = 255;
      g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(o.s, 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4, true));
      g.setIndex(o.ix);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 8);
      g.userData.shared = true;
      out[i] = g;
    });
    return out;
  }
  function noop() {}
  var pickTpl = {};
  var NOKEY = { _mut: 1, face: 1, scale: 1, pickaxe: 1, name: 1, seed: 1 };
  function lookKey(L) {
    return Object.keys(L).sort().map(function (k) {
      var v = L[k];
      return NOKEY[k] || v === undefined || v === null || v === false ? "" : k + (typeof v === "object" ? JSON.stringify(v) : v);
    }).join(",");
  }
  function boneUpdate(sk) {
    var bm = sk.boneMatrices;
    for (var i = 0; i < sk.bones.length; i++) bm.set(sk.bones[i].matrixWorld.elements, i * 16);
    if (sk.boneTexture) sk.boneTexture.needsUpdate = true;
  }
  M.cam = null; // Kamera der Welt (setzt world3d.js); null = immer fein (Porträts)
  var FAR = [16, 30, 42, 60];
  function farStep(g, near) {
    // 0 = nah, 1 = fern (einfache Form), 2 = sehr fern; Grenzen mit etwas Spielraum gegen Flackern
    var c = M.cam;
    if (!c) return 0;
    var a = g.matrixWorld.elements, b = c.matrixWorld.elements;
    var dx = a[12] - b[12], dy = a[13] - b[13], dz = a[14] - b[14];
    var d = (Math.sqrt(dx * dx + dy * dy + dz * dz) * Math.tan(c.fov * 0.00873)) / 0.7;
    var f = FAR[M.quality] * (near ? 1.08 : 1);
    return d < f ? 0 : d < f * 2 ? 1 : 2;
  }
  function assemble(g, parts, key, hi) {
    var bones = parts.map(function (p) {
      return p.b;
    });
    var inv = bones.map(function () {
      return new THREE.Matrix4();
    });
    var sk = new THREE.Skeleton(bones, inv);
    sk.update = noop; // rechnen wir selbst, sobald alle Gelenke stehen
    var onlyLow = M.quality <= 0 || (M.quality === 1 && !hi);
    function geos(low) {
      return cached(key + (low ? "|l" : "|h"), function () {
        return bake(parts, low);
      });
    }
    var isLow = onlyLow || (!hi && !!M.cam);
    var gs = geos(isLow);
    var ms = [];
    [figMat, figGlow].forEach(function (mat, i) {
      if (!gs[i]) return;
      var m = new THREE.SkinnedMesh(gs[i], mat);
      m.bindMode = "attached";
      m.skeleton = sk;
      m.userData.mat = i ? "glow" : "std";
      m.castShadow = !i;
      m.customDepthMaterial = figDepth;
      ms[i] = m;
      g.add(m);
    });
    var first = ms[0];
    var up = first.updateMatrixWorld;
    first.updateMatrixWorld = function (force) {
      up.call(this, force);
      boneUpdate(sk);
      if (hi) return;
      var st = farStep(g, !isLow);
      g.userData.far = st;
      if (onlyLow || !g.visible) return;
      if (st > 0 !== isLow) {
        isLow = st > 0;
        var q = geos(isLow);
        if (ms[0] && q[0]) ms[0].geometry = q[0];
        if (ms[1] && q[1]) ms[1].geometry = q[1];
      }
    };
  }
  /** Standbild einer Figur (Nachbilder): eigenes, eingefrorenes Skelett */
  M.frozen = function (src, mat) {
    var m = new THREE.SkinnedMesh(src.geometry, mat);
    var sk = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
    sk.update = noop;
    sk.boneMatrices.set(src.skeleton.boneMatrices.subarray(0, sk.boneMatrices.length));
    m.skeleton = sk;
    return m;
  };

  /**
   * Menschliche Figur. look von lookFor(). opts.mutation färbt alles.
   * userData.limbs: root, hipL, hipR, knL, knR, shL, shR, elL, elR, wrR (Hand), head, upper
   * Am Unterarm (loL, loR) gelten dieselben Maße wie an der Schulter: Hand bei y = -1.8
   */
  function capeFor(cm, L) {
    if (!L.cape) return;
    if (hasH()) {
      cm.asset(hn("h_cape"), 0, 0, 0, L.cape);
      cm.asset(hn("h_clasp"), 0, 0, 0, 0xffffff);
    } else {
      cm.add("box", 0, 2.6, -0.72, 2.3, 3.0, 0.1, L.cape, 0.12, 0, 0);
      cm.box(-1.15, 3.85, -0.8, 1.15, 4.1, -0.55, 0xffd34a, "metal");
    }
  }
  // Teil an ein eigenes Gelenk hängen, damit es wehen kann (anim3d.js, sway).
  // Der Knochen sitzt zurückversetzt im Gelenk: die Maße im Teil bleiben dieselben.
  function hang(part, parent, x, y, z, fn) {
    var o = pivot(-x, -y, -z);
    part(o, fn);
    var pv = pivot(x, y, z);
    pv.add(o);
    parent.add(pv);
    return pv;
  }
  M.human = function (L, opts) {
    opts = opts || {};
    // eigene Kopie: die einfache/feine Stufe wird vielleicht erst später gebaut
    var L0 = L;
    L = {};
    for (var lk in L0) L[lk] = L0[lk];
    L._mut = mutationFn(opts.mutation, 6);
    var g = new THREE.Group();
    var mut = L._mut;
    var parts = [];
    function part(bone, fn, o) {
      parts.push({ b: bone, fn: fn, mut: mut, flip: o && o.flip, raw: o && o.raw });
    }
    var rt = new THREE.Group();
    g.add(rt);
    var upper = new THREE.Group();
    rt.add(upper);
    var hipL = pivot(-0.5, 2, 0);
    var hipR = pivot(0.5, 2, 0);
    var knL = pivot(0, -KNEE, 0);
    var knR = pivot(0, -KNEE, 0);
    var leg = function (mg) {
      buildUpperLeg(mg, L);
    };
    var shin = function (mg) {
      buildLowerLeg(mg, L);
    };
    part(hipL, leg);
    part(hipR, leg);
    part(knL, shin);
    part(knR, shin);
    hipL.add(knL);
    hipR.add(knR);
    rt.add(hipL);
    rt.add(hipR);
    part(upper, function (mg) {
      buildTorso(mg, L);
    });
    var shL = pivot(-1.5, 3.95, 0);
    var shR = pivot(1.5, 3.95, 0);
    var elL = pivot(0, -ELBOW, 0);
    var elR = pivot(0, -ELBOW, 0);
    var arm = function (mg) {
      buildUpperArm(mg, L);
    };
    part(shL, arm);
    part(shR, arm);
    part(elL, function (mg) {
      buildLowerArm(mg, L, -1);
    });
    part(elR, function (mg) {
      buildLowerArm(mg, L, 1);
    });
    shL.add(elL);
    shR.add(elR);
    var loL = pivot(0, ELBOW, 0);
    var loR = pivot(0, ELBOW, 0);
    elL.add(loL);
    elR.add(loR);
    var wrR = pivot(0, -1.8, 0);
    loR.add(wrR);
    if (L.pickaxe) wrR.add(M.pickaxe(opts.mutation));
    upper.add(shL);
    upper.add(shR);
    var head = pivot(0, 4.02, 0);
    part(head, function (hm) {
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
    });
    if (!faceGeo) {
      faceGeo = new THREE.PlaneGeometry(1.5, 1.5, 14, 14);
      // liegt wie ein Aufkleber auf der runden Kopfform (gleiche Formel wie in tools/blender_human.py)
      if (hasH()) {
        var fp = faceGeo.attributes.position, fnn = faceGeo.attributes.normal, hN = 3.4;
        for (var fi = 0; fi < fp.count; fi++) {
          var fx = Math.max(-0.765, Math.min(0.765, fp.getX(fi))), fy = Math.max(-0.755, Math.min(0.755, fp.getY(fi) - 0.01));
          var qx = Math.abs(fx / 0.78), qy = Math.abs(fy / 0.77);
          var qz = Math.pow(Math.max(0, 1 - Math.pow(qx, hN) - Math.pow(qy, hN)), 1 / hN);
          fp.setZ(fi, qz * 0.77 - 0.76 + 0.006);
          tv.set((Math.sign(fx) * Math.pow(qx, hN - 1)) / 0.78, (Math.sign(fy) * Math.pow(qy, hN - 1)) / 0.77, Math.pow(qz, hN - 1) / 0.77).normalize();
          fnn.setXYZ(fi, tv.x, tv.y, tv.z);
        }
      }
      faceGeo.userData.shared = true;
    }
    var face = new THREE.Mesh(faceGeo, faceMaterial(L.face));
    face.position.set(0, 0.75, 0.76);
    g.userData.face = { m: face, f: L.face, t: 1 + Math.random() * 4, talk: 0, mood: null, now: "" };
    head.add(face);
    upper.add(head);
    var tails = [];
    if (L.cape) {
      var cape = hang(part, upper, 0, 3.95, -0.5, function (mg) {
        capeFor(mg, L);
      });
      tails.push({ g: cape, x0: 0, min: -0.02, max: 1.35, k: 1, w: 3.1, b: 0.035, u: 0 });
    }
    if (hasH() && L.hairStyle === "ponytail" && L.hat !== "frog" && L.hat !== "dino") {
      var tail = hang(part, head, 0, 1.12, -0.86, function (mg) {
        mg.asset(hn("h_tailPony"), 0, 0, 0, L.hair);
      });
      tails.push({ g: tail, x0: 0, min: -0.12, max: 0.9, k: 0.75, w: 2.3, b: 0.03, u: 0.4 });
    }
    wearParts(g, L, upper, head, part);
    assemble(g, parts, "h|" + (opts.mutation || "") + "|" + lookKey(L), !!opts.hi);
    if (L.scale !== 1) g.scale.setScalar(L.scale);
    g.userData.limbs = { root: rt, hipL: hipL, hipR: hipR, knL: knL, knR: knR, shL: shL, shR: shR, elL: elL, elR: elR, loL: loL, loR: loR, wrR: wrR, head: head, upper: upper, tails: tails.length ? tails : null };
    g.userData.kind = "human";
    return g;
  };

  /** Gesicht lebt: blinzeln, sprechen (talk = Sekunden), Laune (mood = {eye, mouth} oder null) */
  M.faceTick = function (g, dt) {
    wearTick(g, dt);
    var o = g.userData.face;
    if (!o) return;
    o.t -= dt;
    if (o.t < -0.13) o.t = 1.6 + Math.random() * 3.6;
    var eye = (o.mood && o.mood.eye) || o.f.eye;
    var mouth = (o.mood && o.mood.mouth) || o.f.mouth;
    if (o.t < 0 && eye !== "happy" && eye !== "wink") eye = "blink";
    if (o.talk > 0) {
      o.talk -= dt;
      o.tp = (o.tp || 0) + dt * 9;
      mouth = ["open", "smile", "grin", "open", "smile"][Math.floor(o.tp) % 5];
    }
    var bm = (o.mood && o.mood.brow) || "";
    var key = eye + mouth + bm;
    if (key === o.now) return;
    o.now = key;
    var f = {};
    for (var k in o.f) f[k] = o.f[k];
    f.eye = eye;
    f.mouth = mouth;
    f.bm = bm;
    o.m.material = faceMaterial(f);
  };
  M.mood = function (g, eye, mouth, brow) {
    if (g.userData.face) g.userData.face.mood = eye || mouth || brow ? { eye: eye, mouth: mouth, brow: brow } : null;
  };
  M.talk = function (g, sec) {
    if (g.userData.face) g.userData.face.talk = sec;
  };

  /** Spitzhacke für die Hand (limbs.wrR) */
  M.pickaxe = function (mut) {
    var tpl = pickTpl[mut || ""];
    if (!tpl) {
      var mg = new Merger(mutationFn(mut, 6));
      buildPickaxe(mg);
      tpl = pickTpl[mut || ""] = mg.build();
      shareTree(tpl);
    }
    return tpl.clone();
  };

  // Bewegungen der Menschen: siehe anim3d.js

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
  var brInfo = {};
  M.brainrot = function (id, opts) {
    opts = opts || {};
    var builder = BR[id];
    var bkey = "b|" + id + "|" + (opts.mutation || "") + "|";
    var info = brInfo[id];
    var exN = 0;
    function shared(key, fn) {
      var tpl = null;
      var gl = cached(bkey + key, function () {
        var mg = new Merger(mutationFn(opts.mutation, 7));
        figLow = M.quality <= 1;
        fn(mg);
        tpl = mg.build();
        var l = shareTree(tpl);
        l.tpl = tpl;
        return l;
      });
      return gl.tpl.clone();
    }
    var body = shared("", function (mg) {
      info = brInfo[id] = (builder ? builder(mg) : (BR.Tralalero(mg), { h: 5 })) || { h: 5 };
    });
    var g = new THREE.Group();
    g.add(body);
    var parts = { body: body };
    // bewegliche Extras
    function extra(fn) {
      var o = shared("x" + exN++, fn);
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
    // ferne Figuren seltener bewegen (die Haltung bleibt einfach stehen)
    if (M.animHuman && !M.animHuman.lazy) {
      var full = M.animHuman;
      M.animHuman = function (gr, t, mode, amt) {
        var u = gr.userData;
        if (u.far && u.pose && u.lastMode === mode) {
          u.sk = ((u.sk || 0) + 1) % (u.far > 1 ? 4 : 2);
          if (u.sk) return;
        }
        u.lastMode = mode;
        full(gr, t, mode, amt);
      };
      M.animHuman.lazy = true;
    }
    M.ready = true;
  };

  IM.Models = M;
})(typeof window !== "undefined" ? window : globalThis);
