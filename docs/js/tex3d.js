/*
  tex3d.js - echte Oberflächen (Gras, Holz, Stein, Dachziegel ...)
  ================================================================
  img/tex.webp kommt aus tools/blender_textures.py: 16 Kacheln, R = Helligkeit
  (halb = neutral), G/B = Normale. Sie liegen als Textur-Stapel auf der Grafikkarte.
  Modelle brauchen keine UVs: jeder Eckpunkt hat ein Merkmal "tx" (welche Kachel und
  welche Achse die Maserung nimmt), der Rest passiert im Shader über die Lage im Modell.
  Die Farbe kommt weiter aus dem Modell, die Kachel macht nur Struktur und Licht.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var X = {};
  IM.Tex = X;
  var N = 512;
  var L = { gras: 0, erde: 1, fels: 2, rinde: 3, bretter: 4, pflaster: 5, laub: 6, putz: 7, dach: 8, metall: 9, sand: 10, waldboden: 11, stoff: 12, moos: 13, kies: 14, eis: 15 };
  X.L = L;
  X.uTx = { value: null };
  X.on = false; // Grafikstufe erlaubt Kacheln

  X.init = function (THREE, Q, renderer) {
    X.on = Q >= 1 && !/[?&]notex/.test(root.location ? root.location.search : "") && renderer.capabilities.isWebGL2;
    if (!X.on || X.uTx.value) return;
    // bis das Bild da ist: neutral
    var d0 = new Uint8Array(4 * 16);
    for (var i = 0; i < d0.length; i++) d0[i] = i % 4 === 3 ? 255 : 128;
    var t0 = new THREE.DataArrayTexture(d0, 1, 1, 16);
    t0.needsUpdate = true;
    X.uTx.value = t0;
    var im = new root.Image();
    im.onload = function () {
      try {
        var S = Q >= 2 ? N : N / 2;
        var cv = root.document.createElement("canvas");
        cv.width = cv.height = S * 4;
        var g = cv.getContext("2d", { willReadFrequently: true });
        g.drawImage(im, 0, 0, S * 4, S * 4);
        var out = new Uint8Array(S * S * 4 * 16);
        for (var k = 0; k < 16; k++) out.set(g.getImageData((k % 4) * S, (k >> 2) * S, S, S).data, k * S * S * 4);
        var t = new THREE.DataArrayTexture(out, S, S, 16);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = Math.min(Q >= 3 ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
        t.needsUpdate = true;
        t.onUpdate = function () {
          t.image.data = null; // liegt jetzt auf der Grafikkarte
        };
        X.uTx.value = t;
        X.ready = true;
        cv.width = cv.height = 1;
      } catch (e) {
        if (root.console) root.console.warn("Kacheln", e);
      }
    };
    im.src = "img/tex.webp";
  };

  // ------------------------------------------------------------------
  // Shader
  // ------------------------------------------------------------------
  // Kantenlänge einer Kachel in der Welt und wie stark sie wirkt
  var SIZE = "float[16](4.5, 7.0, 12.0, 4.0, 6.0, 9.0, 4.2, 6.5, 7.5, 6.0, 9.0, 7.0, 2.6, 5.5, 5.5, 12.0)";
  var POW = "float[16](0.85, 0.9, 0.95, 0.95, 0.95, 0.95, 0.8, 0.7, 0.95, 0.55, 0.9, 0.9, 0.5, 0.9, 0.95, 0.7)";
  X.GLSL =
    "uniform highp sampler2DArray uTx;\n" +
    "const float TXS[16] = " + SIZE + ";\nconst float TXP[16] = " + POW + ";\n" +
    // eine Kachel an Stelle uv lesen (v zeigt im Bild nach unten)
    "vec3 txGet(int l, vec2 uv, vec2 dx, vec2 dy){ float s = 1.0/TXS[l]; vec2 f = vec2(s, -s); return textureGrad(uTx, vec3(uv*f, float(l)), dx*f, dy*f).rgb; }\n" +
    "vec3 txG(int l, vec2 uv){ return txGet(l, uv, dFdx(uv), dFdy(uv)); }\n";
  // Projektion entlang der Hauptrichtung der Fläche; ax = Achse der Maserung
  var BOX =
    "void txBox(int l, int ax, vec3 p, vec3 n, out vec3 tex, out vec3 bump){\n" +
    "vec3 a = abs(n); vec3 T; vec3 B; int ti; int bi;\n" +
    "if (l == 8 && a.y > 0.15 && a.y < 0.97) { if (a.x > a.z) { T = vec3(0,0,1); B = vec3(-sign(n.x)/max(a.y,0.35),0,0); } else { T = vec3(1,0,0); B = vec3(0,0,-sign(n.z)/max(a.y,0.35)); } ti = 9; bi = 9; }\n" +
    "else if (a.y >= a.x && a.y >= a.z) { T = vec3(1,0,0); B = vec3(0,0,1); ti = 0; bi = 2; }\n" +
    "else if (a.x > a.z) { T = vec3(0,0,1); B = vec3(0,1,0); ti = 2; bi = 1; }\n" +
    "else { T = vec3(1,0,0); B = vec3(0,1,0); ti = 0; bi = 1; }\n" +
    "if ((l == 4 && bi == ax) || (l == 3 && ti == ax)) { vec3 q = T; T = B; B = q; }\n" +
    "vec3 dx = dFdx(p); vec3 dy = dFdy(p);\n" +
    "tex = txGet(l, vec2(dot(p,T), dot(p,B)), vec2(dot(dx,T), dot(dx,B)), vec2(dot(dy,T), dot(dy,B)));\n" +
    "vec2 b2 = (tex.gb*2.0 - 1.0) * TXP[l]; bump = T*b2.x + normalize(B)*b2.y;\n}\n";
  /**
   * Shader eines Materials erweitern. o.layer: feste Kachel (sonst Merkmal "tx"),
   * o.scale: Modellmaß, o.world: Lage in der Welt statt im Modell
   */
  X.patch = function (sh, o) {
    if (!X.on) return;
    o = o || {};
    sh.uniforms.uTx = X.uTx;
    var fix = o.layer !== undefined;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\n" + (fix ? "" : "attribute float tx;\nflat varying float vTx;\n") + "varying vec3 vTp;\nvarying vec3 vTn;\n#ifdef USE_INSTANCING\nflat varying mat3 vTm;\n#endif")
      .replace("#include <project_vertex>", "#include <project_vertex>\n" + (fix ? "" : "vTx = tx;\n") + "vTp = position * " + (o.scale || 1).toFixed(3) + ";\nvTn = normal;\n#ifdef USE_INSTANCING\nvTm = normalMatrix * mat3(instanceMatrix) / max(length(instanceMatrix[0].xyz), 0.001);\n#endif");
    var code = fix ? "int txc = " + (o.layer + 1 + 16) + ";\n" : "int txc = int(vTx + 0.5);\n";
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + (fix ? "" : "flat varying float vTx;\n") + "varying vec3 vTp;\nvarying vec3 vTn;\n#ifdef USE_INSTANCING\nflat varying mat3 vTm;\n#define TXM vTm\n#else\nuniform mat3 normalMatrix;\n#define TXM normalMatrix\n#endif\n" + X.GLSL + BOX)
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nvec3 txBump = vec3(0.0); float txD = 0.5;\n" + code +
          "if (txc > 0) { int tl = (txc-1) % 16; vec3 tt; txBox(tl, (txc-1)/16, vTp, normalize(vTn), tt, txBump); txD = tt.r; diffuseColor.rgb *= mix(1.0, tt.r*2.0, TXP[tl]); }\n"
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nvec3 txN = normal + TXM * txBump; if (dot(txN, txN) > 0.0001) normal = normalize(txN);");
  };
  /** Material ohne eigenen Shader-Zusatz */
  X.wrap = function (m, o) {
    if (!X.on || !m || m.userData.txw || !m.isMeshStandardMaterial) return m;
    m.userData.txw = true;
    var old = m.onBeforeCompile;
    var oldKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    var had = Object.prototype.hasOwnProperty.call(m, "onBeforeCompile");
    m.onBeforeCompile = function (sh, r) {
      if (had) old.call(m, sh, r);
      X.patch(sh, o);
    };
    var k = "tx" + (o ? JSON.stringify(o) : "") + (had && oldKey ? oldKey() : "");
    m.customProgramCacheKey = function () {
      return k;
    };
    return m;
  };

  // ------------------------------------------------------------------
  // Welche Kachel passt zu einem Teil? (Farbe linear, Maße in der Welt)
  // ------------------------------------------------------------------
  function code(layer, axis) {
    return layer + 1 + 16 * (axis || 0);
  }
  X.code = code;
  /** slope: Anteil schräger Flächen (Dach) */
  X.classify = function (r, g, b, sx, sy, sz, slope, kind) {
    r = Math.sqrt(Math.max(0, r));
    g = Math.sqrt(Math.max(0, g));
    b = Math.sqrt(Math.max(0, b));
    var mx = Math.max(r, g, b);
    var mn = Math.min(r, g, b);
    var sat = mx > 0 ? (mx - mn) / mx : 0;
    var hue = 0;
    if (mx > mn) {
      var d = mx - mn;
      hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hue = (hue * 60 + 360) % 360;
    }
    var size = Math.max(sx, sy, sz);
    var ax = sy >= sx && sy >= sz ? 1 : sx >= sz ? 0 : 2;
    if (kind === "rock") return hue > 62 && hue < 170 && sat > 0.3 ? code(L.moos) : code(L.fels);
    var green = hue > 58 && hue < 172 && sat > 0.2;
    if (kind === "plant") return green || sat < 0.12 || hue > 280 ? code(L.laub) : hue > 12 && hue < 50 && mx < 0.62 ? code(L.rinde, 1) : code(L.laub);
    if (size < 0.4) return 0;
    var brown = hue > 11 && hue < 50 && sat > 0.2;
    if (kind === "sand" && brown && sat < 0.5) return code(L.fels); // Sandstein, kein Holz
    if (slope > 0.35 && size > 4 && sat > 0.25 && !green && Math.min(sx, sz) > 1.5) return code(L.dach);
    if (mx < 0.14) return code(L.metall, ax);
    if (sat < 0.18) return mx > 0.84 ? code(L.putz) : size > 2.2 ? code(L.fels) : code(L.metall, ax);
    if (green) return size > 1 ? code(L.laub) : 0;
    if (brown) return mx > 0.88 && sat > 0.55 ? code(L.metall, ax) : code(L.bretter, ax);
    return size > 2.2 ? code(L.stoff) : code(L.putz);
  };

  /** Merkmal "tx" an eine Geometrie hängen: zusammenhängende Teile einzeln bestimmen */
  X.tag = function (THREE, geo, kind) {
    if (!X.on || !geo || geo.attributes.tx || !geo.attributes.color) return geo;
    var P = geo.attributes.position.array;
    var No = geo.attributes.normal.array;
    var Co = geo.attributes.color.array;
    var I = geo.index ? geo.index.array : null;
    var nv = P.length / 3;
    var par = new Int32Array(nv);
    var i;
    for (i = 0; i < nv; i++) par[i] = i;
    function find(a) {
      while (par[a] !== a) {
        par[a] = par[par[a]];
        a = par[a];
      }
      return a;
    }
    // gleiche Stellen verbinden
    var seen = new Map();
    for (i = 0; i < nv; i++) {
      var h = (Math.round(P[i * 3] * 200) * 73856093) ^ (Math.round(P[i * 3 + 1] * 200) * 19349663) ^ (Math.round(P[i * 3 + 2] * 200) * 83492791);
      var o = seen.get(h);
      if (o === undefined) seen.set(h, i);
      else par[find(i)] = find(o);
    }
    var nt = I ? I.length : nv;
    for (i = 0; i < nt; i += 3) {
      var a0 = I ? I[i] : i;
      var a1 = I ? I[i + 1] : i + 1;
      var a2 = I ? I[i + 2] : i + 2;
      par[find(a1)] = find(a0);
      par[find(a2)] = find(a0);
    }
    var parts = {};
    for (i = 0; i < nv; i++) {
      var r = find(i);
      var p = parts[r];
      var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (!p) p = parts[r] = { n: 0, r: 0, g: 0, b: 0, s: 0, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z, tx: 0 };
      p.n++;
      p.r += Co[i * 3];
      p.g += Co[i * 3 + 1];
      p.b += Co[i * 3 + 2];
      var ny = No[i * 3 + 1];
      if (ny > 0.3 && ny < 0.94) p.s++;
      if (x < p.x0) p.x0 = x; else if (x > p.x1) p.x1 = x;
      if (y < p.y0) p.y0 = y; else if (y > p.y1) p.y1 = y;
      if (z < p.z0) p.z0 = z; else if (z > p.z1) p.z1 = z;
    }
    Object.keys(parts).forEach(function (k) {
      var q = parts[k];
      q.tx = X.classify(q.r / q.n, q.g / q.n, q.b / q.n, q.x1 - q.x0, q.y1 - q.y0, q.z1 - q.z0, q.s / q.n, kind);
    });
    var T = new Float32Array(nv);
    for (i = 0; i < nv; i++) T[i] = parts[find(i)].tx;
    geo.setAttribute("tx", new THREE.BufferAttribute(T, 1));
    return geo;
  };
})(typeof window !== "undefined" ? window : globalThis);
