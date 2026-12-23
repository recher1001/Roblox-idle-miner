/*
  scenery3d.js - Landschaft rund um die Mine
  ==========================================
  * Gelände mit Hügeln, Bergen, Schnee und einem See (ein großes Mesh)
  * Himmel mit Sonne, Dunst und weichem Horizont
  * Wege, Platten und Sand werden in eine kleine Karte gemalt und im
    Shader auf den Boden gelegt (keine Bilddateien nötig)
  * Bäume, Tannen, Büsche, Steine, Blumen und Kristalle als Instanzen
    (wenige Draw-Calls, läuft auch auf iPad und Handy)
  * Kampf-Arena (Kolosseum) im Norden
  Der begehbare Bereich bleibt flach (y = 0), damit Spiel-Logik und
  Kollision unverändert bleiben. Berge liegen hinter der Weltgrenze.
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var S = {};
  IM.Scenery = S;

  var WALK = { x0: -200, x1: 200, z0: -160, z1: 260 };
  var ARENA = { x: -112, z: 196, r: 34, wall: 41 };
  S.WALK = WALK;
  var WEGE = []; // gemalte Erdwege: Punkte und halbe Breite (für Steine am Rand)
  // Schönes auf dem eigenen Grundstück: Modell, x, z, Drehung
  S.LIFE = [
    ["wunschbrunnen", -38, 24, 0.5],
    ["bank", -30, 31, -2.5],
    ["bank", -45, 17, 1.2],
    ["beet", -24, 48, 0],
    ["karre", -58, 14, 0.6],
    ["picknick", -40, 52, 0.3],
    ["beet", 52, 47, 0],
    ["karre", 54, 8, -0.7],
    ["heu", -57, -8, 0.4],
    ["holzstapel", -60, -58, 0.1],
  ];
  S.ARENA = ARENA;
  // Spielplätze (play3d.js, ride3d.js, fun3d.js): hier wachsen keine Bäume
  S.SPOTS = {
    cannon: [6, 246],
    tramps: [[58, 150], [70, 160, 1, 80], [82, 170, 1.15, 90], [-52, 40, 0.9]],
    station: [136, -112],
    obby: [-160, -96],
    pond: [172, 226],
    wardrobe: [31, 45],
    portal: [68, 30],
    dance: [100, 112],
  };
  // Basen am Laufband (street.js), nächste zuerst; Eingang nach +z
  S.BASES = [-84, 84, -111, 111, -138, 138, -165, 165].map(function (x) {
    return { x: x, z: 43 };
  });
  // Achterbahn: x, Höhe der Schiene, z (geschlossener Kreis, fährt nach -z los)
  S.TRACK = [
    [136, 1.6, -100], [136, 1.6, -118], [135, 3, -134], [126, 9, -152], [102, 22, -168], [66, 38, -176], [28, 53, -178], [-8, 63, -172],
    [-36, 60, -154], [-56, 40, -128], [-72, 17, -100], [-84, 9, -70], [-92, 15, -40], [-99, 31, -4], [-102, 34, 30], [-99, 25, 66],
    [-98, 21, 100], [-110, 30, 136], [-128, 40, 172], [-128, 38, 208], [-108, 26, 236], [-78, 14, 246], [-46, 9, 238], [-22, 12, 222],
    [4, 15, 206], [30, 9, 196], [52, 5, 194],
    "loop",
    [92, 7, 194], [118, 13, 186], [142, 24, 166], [158, 34, 136], [166, 33, 104], [168, 25, 74], [160, 16, 46], [148, 22, 18],
    [152, 26, -12], [170, 18, -34], [176, 11, -60], [160, 8, -78], [142, 4, -84],
  ];
  S.LOOP = { x: 72, y: 5, z: 194, r: 13 };

  var THREE = null;
  var api = null;
  var Q = 2;

  // ------------------------------------------------------------------
  // Rauschen (deterministisch)
  // ------------------------------------------------------------------
  function hash2(i, j) {
    var h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise(x, z) {
    var ix = Math.floor(x);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx);
    var uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz);
    var b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1);
    var d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z, oct) {
    var s = 0;
    var a = 0.5;
    var n = 0;
    for (var i = 0; i < oct; i++) {
      s += noise(x, z) * a;
      n += a;
      x = x * 2.03 + 17.1;
      z = z * 2.03 - 9.7;
      a *= 0.5;
    }
    return s / n;
  }
  function ridged(x, z, oct, near) {
    var s = 0;
    var a = 0.5;
    var n = 0;
    var w = 1;
    for (var i = 0; i < oct; i++) {
      var v = 1 - Math.abs(noise(x, z) * 2 - 1);
      v *= v;
      v *= w;
      w = Math.min(1, v * 1.6);
      // feine Zacken nur in der Nähe (das Gitter wird außen gröber)
      s += v * a * (i > 2 ? near : 1);
      n += a;
      x = x * 2.07 + 31.7;
      z = z * 2.07 + 11.3;
      a *= 0.52;
    }
    return s / n;
  }
  function smooth(a, b, v) {
    var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function (a, b) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var v = s / 4294967296;
      if (a === undefined) return v;
      return a + (b - a) * v;
    };
  }
  S.noise = noise;

  // ------------------------------------------------------------------
  // Höhe des Geländes
  // ------------------------------------------------------------------
  var LAKE = { x: 10, z: 400, rx: 200, rz: 105, y: -2.2 };
  S.LAKE = LAKE;
  function outside(x, z) {
    var dx = Math.max(WALK.x0 - x, 0, x - WALK.x1);
    var dz = Math.max(WALK.z0 - z, 0, z - WALK.z1);
    return Math.sqrt(dx * dx + dz * dz);
  }
  // verwitterte Berge aus tools/terrain.py (terrain.data.js)
  var TD = null;
  function terra() {
    var d = IM.TerrainData;
    if (!d || !d.b) return (TD = false);
    var s = root.atob ? root.atob(d.b) : root.Buffer.from(d.b, "base64").toString("latin1");
    var n = d.n;
    var h = new Float32Array(n * n);
    var first = 0;
    for (var j = 0; j < n; j++) {
      var v = 0;
      for (var i = 0; i < n; i++) {
        var k = j * n + i;
        var q = (s.charCodeAt(k) << 8) | s.charCodeAt(n * n + k);
        if (i === 0) v = first = (first + q) & 65535;
        else v = (v + q) & 65535;
        h[k] = v * d.k;
      }
    }
    d.b = null;
    TD = { h: h, n: n, x0: d.x0, z0: d.z0, fx: (n - 1) / (d.x1 - d.x0), fz: (n - 1) / (d.z1 - d.z0) };
    return TD;
  }
  function cub(a, b, c, d, t) {
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  function mapH(x, z) {
    var n = TD.n;
    var u = Math.max(1, Math.min(n - 2.001, (x - TD.x0) * TD.fx));
    var v = Math.max(1, Math.min(n - 2.001, (z - TD.z0) * TD.fz));
    var i = u | 0;
    var j = v | 0;
    u -= i;
    v -= j;
    var h = TD.h;
    var k = (j - 1) * n + i;
    var a = cub(h[k - 1], h[k], h[k + 1], h[k + 2], u);
    k += n;
    var b = cub(h[k - 1], h[k], h[k + 1], h[k + 2], u);
    k += n;
    var c = cub(h[k - 1], h[k], h[k + 1], h[k + 2], u);
    k += n;
    return cub(a, b, c, cub(h[k - 1], h[k], h[k + 1], h[k + 2], u), v);
  }
  function height(x, z) {
    var d = outside(x, z);
    if (d <= 0) return 0;
    var h;
    if (TD === null) terra();
    if (TD) h = mapH(x, z) * smooth(0, 14, d);
    else {
    var t = smooth(0, 70, d);
    var front = z > WALK.z1 ? smooth(0, 60, z - WALK.z1) * (1 - smooth(60, 160, Math.abs(x))) : 0;
    h = d * 0.16 + fbm(x * 0.011, z * 0.011, 4) * 46 * t;
    var mm = smooth(35, 320, d) * (1 - front * 0.75);
    if (z > WALK.z1) mm *= smooth(160, 420, z - WALK.z1) * 0.85 + 0.15;
    if (z < WALK.z0) mm = Math.min(1, mm * 1.25);
    var r = ridged(x * 0.0029 + 3.1, z * 0.0029 - 1.7, 5, 1 - smooth(120, 300, d));
    h += Math.pow(r, 1.8) * 390 * mm + r * 50 * mm;
    }
    // See vor dem großen Schild
    var lx = (x - LAKE.x) / LAKE.rx;
    var lz = (z - LAKE.z) / LAKE.rz;
    var L = lx * lx + lz * lz;
    if (L < 1.6) {
      var bed = -11 + L * 6;
      h = bed + (h - bed) * smooth(0.55, 1.6, L);
    }
    return h;
  }
  S.height = height;

  // ------------------------------------------------------------------
  // Wegekarte (Kanäle: r = Erde, g = Pflaster, b = Sand)
  // ------------------------------------------------------------------
  var SPLAT_N = 1024;
  var SP = { x0: WALK.x0 - 12, z0: WALK.z0 - 12, w: WALK.x1 - WALK.x0 + 24, h: WALK.z1 - WALK.z0 + 24 };
  var splatData = null;
  var splatCanvas = null;

  function paintSplat(L) {
    var cv = root.document.createElement("canvas");
    cv.width = SPLAT_N;
    cv.height = SPLAT_N;
    var g = cv.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#000";
    g.fillRect(0, 0, SPLAT_N, SPLAT_N);
    g.globalCompositeOperation = "lighter";
    var kx = SPLAT_N / SP.w;
    var kz = SPLAT_N / SP.h;
    function px(x) {
      return (x - SP.x0) * kx;
    }
    function pz(z) {
      return (z - SP.z0) * kz;
    }
    function col(ch, a) {
      return ch === 0 ? "rgba(255,0,0," + a + ")" : ch === 1 ? "rgba(0,255,0," + a + ")" : "rgba(0,0,255," + a + ")";
    }
    // weicher Rand: mehrere Durchgänge mit wachsender Breite
    function stroke(pts, w, ch, wobble) {
      var r = rng(Math.floor(pts[0][0] * 13 + pts[0][1] * 7 + 99));
      var seg = [];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i];
        var b = pts[i + 1];
        var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        var n = Math.max(1, Math.ceil(len / 6));
        for (var k = 0; k < n; k++) {
          var t = k / n;
          var x = a[0] + (b[0] - a[0]) * t;
          var z = a[1] + (b[1] - a[1]) * t;
          if (wobble && k > 0) {
            x += (noise(x * 0.05, z * 0.05) - 0.5) * wobble;
            z += (noise(z * 0.05 + 9, x * 0.05) - 0.5) * wobble;
          }
          seg.push([x, z, w * (0.85 + r() * 0.3)]);
        }
      }
      seg.push([pts[pts.length - 1][0], pts[pts.length - 1][1], w]);
      if (ch === 0 && wobble) WEGE.push([seg, w * 0.62]);
      g.lineCap = "round";
      g.lineJoin = "round";
      [[1.6, 0.18], [1.3, 0.25], [1.0, 0.45], [0.75, 0.6]].forEach(function (p) {
        g.strokeStyle = col(ch, p[1]);
        for (var j = 0; j < seg.length - 1; j++) {
          g.lineWidth = seg[j][2] * p[0] * kx;
          g.beginPath();
          g.moveTo(px(seg[j][0]), pz(seg[j][1]));
          g.lineTo(px(seg[j + 1][0]), pz(seg[j + 1][1]));
          g.stroke();
        }
      });
    }
    function disc(x, z, rad, ch, soft) {
      var gr = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rad * kx);
      var c0 = col(ch, 1);
      gr.addColorStop(0, c0);
      gr.addColorStop(Math.max(0, 1 - (soft || 0.12)), c0);
      gr.addColorStop(1, col(ch, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px(x), pz(z), rad * kx, 0, Math.PI * 2);
      g.fill();
    }
    function rect(x0, z0, x1, z1, ch, a) {
      g.fillStyle = col(ch, a === undefined ? 1 : a);
      g.fillRect(px(x0), pz(z0), (x1 - x0) * kx, (z1 - z0) * kz);
    }
    // Boulevard mit Laufband
    rect(WALK.x0 - 12, L.convZ - 20, WALK.x1 + 12, L.convZ + 20, 1);
    rect(WALK.x0 - 12, L.convZ - 21.5, WALK.x1 + 12, L.convZ + 21.5, 1, 0.35);
    // Platz, Stände
    disc(L.plaza[0], L.plaza[2], 31, 1, 0.08);
    stroke([[0, L.convZ + 18], [L.plaza[0], L.plaza[2]]], 12, 1);
    L.stalls.forEach(function (s) {
      disc(s[0], s[2] - 2, 15, 1, 0.15);
      stroke([[s[0], s[2] - 8], [s[0] * 0.55, L.plaza[2] - 6], [L.plaza[0], L.plaza[2]]], 7, 1);
    });
    // Arena (Sand) und Weg dorthin
    disc(ARENA.x, ARENA.z, ARENA.wall + 3, 2, 0.06);
    stroke([[L.plaza[0] - 20, L.plaza[2] + 14], [-40, 168], [-62, 190], [ARENA.x + ARENA.wall + 2, ARENA.z]], 8, 0, 6);
    // Grundstück: Wege vom Spawn
    stroke([[L.spawn[0], L.spawn[2]], [L.spawn[0], L.convZ - 18]], 7, 0, 3);
    stroke([[L.spawn[0], L.spawn[2]], [L.ladder[0], L.pit.z1 + 6]], 6, 0, 3);
    stroke([[L.spawn[0], L.spawn[2]], [-22, 8], [L.wh[0] + 4, L.wh[2] + 14]], 6, 0, 3);
    stroke([[-22, 8], [L.depot[0], L.depot[2] + 6]], 5, 0, 2);
    // Erde rund um die Grube
    rect(L.pit.x0 - 6, L.pit.z0 - 6, L.pit.x1 + 6, L.pit.z1 + 5, 0, 0.55);
    rect(L.pit.x0 - 3, L.pit.z0 - 3, L.pit.x1 + 3, L.pit.z1 + 3, 0, 0.5);
    // Trampelpfade in die Wiesen
    stroke([[-68, L.convZ - 18], [-69, 22], [-104, 6], [-146, -24], [-160, -90]], 5, 0, 4);
    stroke([[68, L.convZ - 18], [69, 22], [104, 4], [118, -50], [150, -120]], 5, 0, 4);
    S.BASES.forEach(function (b) {
      rect(b.x - 13.5, b.z - 15, b.x + 13.5, L.convZ - 18, 0, 0.8);
    });
    stroke([[60, L.convZ + 18], [96, 150], [150, 210], [176, 246]], 5, 0, 10);
    stroke([[L.plaza[0] + 10, L.plaza[2] + 30], [20, 205], [6, 250]], 5, 0, 8);
    splatData = g.getImageData(0, 0, SPLAT_N, SPLAT_N).data;
    splatCanvas = cv;
    return cv;
  }
  // 0..1 je Kanal (r Erde, g Pflaster, b Sand)
  function splatAt(x, z) {
    if (!splatData) return [0, 0, 0];
    var u = Math.floor(((x - SP.x0) / SP.w) * SPLAT_N);
    var v = Math.floor(((z - SP.z0) / SP.h) * SPLAT_N);
    if (u < 0 || v < 0 || u >= SPLAT_N || v >= SPLAT_N) return [0, 0, 0];
    var i = (v * SPLAT_N + u) * 4;
    return [splatData[i] / 255, splatData[i + 1] / 255, splatData[i + 2] / 255];
  }
  S.splatAt = splatAt;
  // frei für Gras / Pflanzen?
  S.splat = splatAt;
  S.plantOk = function (x, z) {
    var s = splatAt(x, z);
    return s[0] + s[1] + s[2] < 0.12;
  };

  // ------------------------------------------------------------------
  // Shader-Bausteine
  // ------------------------------------------------------------------
  var NOISE_GLSL =
    "float sh31(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n" +
    "float svn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);" +
    "return mix(mix(mix(sh31(i),sh31(i+vec3(1,0,0)),f.x),mix(sh31(i+vec3(0,1,0)),sh31(i+vec3(1,1,0)),f.x),f.y)," +
    "mix(mix(sh31(i+vec3(0,0,1)),sh31(i+vec3(1,0,1)),f.x),mix(sh31(i+vec3(0,1,1)),sh31(i+vec3(1,1,1)),f.x),f.y),f.z);}\n" +
    "float sh21(vec2 p){return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);}\n";

  function patchWorldPos(sh) {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  }

  // Kachelbares Rauschen als Textur (viel schneller als Rauschen im Shader)
  var noiseTexCache = null;
  function noiseTex() {
    if (noiseTexCache) return noiseTexCache;
    var N = 256;
    var data = new Uint8Array(N * N * 4);
    var r = rng(4242);
    var cells = [8, 16, 32];
    var lat = cells.map(function (c) {
      var a = new Float32Array(c * c);
      for (var i = 0; i < a.length; i++) a[i] = r();
      return a;
    });
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        for (var ch = 0; ch < 3; ch++) {
          var c = cells[ch];
          var L = lat[ch];
          var fx = (x / N) * c;
          var fy = (y / N) * c;
          var ix = Math.floor(fx);
          var iy = Math.floor(fy);
          var tx = fx - ix;
          var ty = fy - iy;
          tx = tx * tx * (3 - 2 * tx);
          ty = ty * ty * (3 - 2 * ty);
          var x1 = (ix + 1) % c;
          var y1 = (iy + 1) % c;
          var a0 = L[iy * c + ix] + (L[iy * c + x1] - L[iy * c + ix]) * tx;
          var a1 = L[y1 * c + ix] + (L[y1 * c + x1] - L[y1 * c + ix]) * tx;
          data[(y * N + x) * 4 + ch] = Math.round((a0 + (a1 - a0) * ty) * 255);
        }
        data[(y * N + x) * 4 + 3] = 255;
      }
    }
    var t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    noiseTexCache = t;
    return t;
  }
  S.noiseTex = noiseTex;
  // nz(Kanal, Frequenz, Versatz): Rauschen 0..1 an der Weltposition
  var NOISE_TEX_GLSL =
    "uniform sampler2D uNz;\n" +
    "float nzR(float f, float o){return texture2D(uNz, vWP.xz*(f/8.0)+o).r;}\n" +
    "float nzG(float f, float o){return texture2D(uNz, vWP.xz*(f/16.0)+o).g;}\n" +
    "float nzB(float f, float o){return texture2D(uNz, vWP.xz*(f/32.0)+o).b;}\n";

  // Normale + Schatten der Berge; bis das Bild da ist: flach
  var terT = null;
  function terTex() {
    if (terT) return terT;
    var d = new THREE.DataTexture(new Uint8Array([128, 128, 235, 255]), 1, 1);
    d.needsUpdate = true;
    terT = { value: d };
    new THREE.TextureLoader().load("img/terrain.webp", function (t) {
      t.flipY = false;
      t.anisotropy = Math.min(8, api.renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      terT.value = t;
    });
    return terT;
  }
  function terrainMaterial(splatTex) {
    var m = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    // Niedrigste Stufe: Vertexfarben und nur ein einziger Texturzugriff für die Wege
    if (Q <= 0) {
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uSplat = { value: splatTex };
        sh.uniforms.uNz = { value: noiseTex() };
        sh.uniforms.uSP = { value: new THREE.Vector4(SP.x0, SP.z0, 1 / SP.w, 1 / SP.h) };
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vSU;\nvarying vec2 vGP;\nuniform vec4 uSP;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvGP = (modelMatrix * vec4(transformed, 1.0)).xz;\nvSU = (vGP - uSP.xy) * uSP.zw;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vSU;\nvarying vec2 vGP;\nuniform sampler2D uSplat;\nuniform sampler2D uNz;")
          .replace("#include <color_fragment>", "#include <color_fragment>\nvec3 sp = texture2D(uSplat, vSU).rgb * step(0.0, min(min(vSU.x, vSU.y), min(1.0 - vSU.x, 1.0 - vSU.y)));\nfloat g1 = texture2D(uNz, vGP*0.021).g; vec3 g2 = texture2D(uNz, vec2(vGP.x*0.17, vGP.y*0.11)).rgb;\nfloat g3 = texture2D(uNz, vec2(vGP.x*0.62, vGP.y*0.36)).b; vec3 gr = diffuseColor.rgb * (0.56 + 0.32*g1 + 0.30*g2.b + 0.26*g3);\nvec2 cp = vGP / vec2(2.6, 2.0); cp.x += step(1.0, mod(floor(cp.y), 2.0))*0.5; vec2 cf = abs(fract(cp) - 0.5); vec2 ci = floor(cp);\nvec2 fw = fwidth(vGP)*0.45; float ff = clamp(1.0 - max(fw.x, fw.y)*2.5, 0.0, 1.0);\nfloat fu = mix(0.9, 1.0 - 0.45*smoothstep(0.43, 0.48, max(cf.x, cf.y)), ff) * (1.0 + 0.22*(fract(sin(dot(ci, vec2(12.99,78.23)))*437.58) - 0.5)*ff);\ndiffuseColor.rgb = mix(mix(mix(gr, vec3(0.25,0.16,0.09)*(0.75 + 0.5*g2.b), sp.r), vec3(0.34,0.32,0.29)*fu, sp.g), vec3(0.45,0.33,0.19)*(0.8 + 0.4*g2.b), sp.b);");
      };
      m.extensions = { derivatives: true };
      m.customProgramCacheKey = function () {
        return "terrain0b";
      };
      return m;
    }
    var nt = noiseTex();
    var tx = !!(IM.Tex && IM.Tex.on);
    var L = IM.Tex ? IM.Tex.L : {};
    m.onBeforeCompile = function (sh) {
      if (tx) sh.uniforms.uTx = IM.Tex.uTx;
      sh.uniforms.uSplat = { value: splatTex };
      sh.uniforms.uNz = { value: nt };
      sh.uniforms.uT = api.time || { value: 0 };
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uWet = IM.Sky.uWet;
      sh.uniforms.uSP = { value: new THREE.Vector4(SP.x0, SP.z0, 1 / SP.w, 1 / SP.h) };
      sh.uniforms.uTer = terTex();
      sh.uniforms.uSunV = api.uSunW || { value: api.sunDir };
      patchWorldPos(sh);
      sh.vertexShader = sh.vertexShader.replace("varying vec3 vWP;", "varying vec3 vWP;\nvarying vec3 vWN;").replace("vWP = (", "vWN = normal;\nvWP = (");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nuniform sampler2D uTer;\nuniform vec3 uSunV;\nuniform float uT;\nuniform float uSnow;\nuniform float uWet;\nuniform sampler2D uSplat;\nuniform vec4 uSP;\n" + NOISE_GLSL + NOISE_TEX_GLSL + (tx ? IM.Tex.GLSL : ""))
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" +
            // Normale und Rinnen aus der Verwitterung
            "vec3 ter = texture2D(uTer, vec2((vWP.x + 1150.0) / 2300.0, (vWP.z + 1050.0) / 2400.0)).rgb;\n" +
            "float od = length(max(max(vec2(-200.0,-160.0) - vWP.xz, vWP.xz - vec2(200.0,260.0)), 0.0)); float ow = smoothstep(18.0, 60.0, od);\n" +
            "vec3 wN = normalize(vWN); { vec2 q = ter.rg*2.0 - 1.0; vec3 tn = vec3(q.x, sqrt(max(0.02, 1.0 - dot(q,q))), q.y); wN = normalize(mix(wN, tn, ow)); }\n" +
            "float tAO = mix(1.0, ter.b, ow);\n" +
            "float nA = nzR(0.045, 0.0);\nfloat nB = nzG(0.31, 0.13);\nfloat nC = nzG(1.7, 0.57);\nfloat nD = nzB(7.0, 0.29);\n" +
            "vec3 base = diffuseColor.rgb * (0.78 + 0.3*nA + 0.14*nB + 0.07*nC + 0.04*nD);\n" +
            // Gras: kleine helle/dunkle Flecken (Klee, Blumen)
            "base *= 1.0 + 0.08*smoothstep(0.62,0.7,nzR(0.9, 0.37)) - 0.06*smoothstep(0.6,0.75,nB);\n" +
            (tx
              ? "vec2 tdx = dFdx(vWP.xz); vec2 tdy = dFdy(vWP.xz); vec2 txb = vec2(0.0); vec3 tt;\n" +
                "tt = txGet(" + L.gras + ", vWP.xz, tdx, tdy);\n" +
                (Q >= 2 ? "mat2 trm = mat2(0.36,0.31,-0.31,0.36); vec3 t2 = txGet(" + L.gras + ", trm*vWP.xz, trm*tdx, trm*tdy); tt = mix(tt, t2, 0.25 + 0.4*nB);\n" : "") +
                "base *= mix(1.0, tt.r*2.0, 0.8); txb = (tt.gb*2.0-1.0)*0.8;\n"
              : "") +
            "vec2 suv = (vWP.xz - uSP.xy) * uSP.zw;\n" +
            "vec3 sp = vec3(0.0);\n" +
            "if (suv.x > 0.0 && suv.y > 0.0 && suv.x < 1.0 && suv.y < 1.0) sp = texture2D(uSplat, suv).rgb;\n" +
            // Erde
            "float er = smoothstep(0.08, 0.85, sp.r + (nC-0.5)*0.35);\n" +
            "vec3 dirt = vec3(0.24,0.15,0.08) * (0.7 + 0.45*nC + 0.25*nD);\n" +
            "dirt = mix(dirt, vec3(0.30,0.27,0.22), smoothstep(0.7,0.8,nzB(2.3, 0.71))*0.6);\n" +
            (tx ? "if (er > 0.01) { tt = txGet(" + L.erde + ", vWP.xz, tdx, tdy); er = smoothstep(0.0, 1.0, er + (tt.r-0.5)*0.9*er*(1.0-er)*4.0); dirt = vec3(0.27,0.17,0.095) * (0.75 + 0.35*nC) * mix(1.0, tt.r*2.0, 0.95); txb = mix(txb, (tt.gb*2.0-1.0)*1.1, er); }\n" : "") +
            // Pflaster: versetzte Steine mit Fugen
            (tx
              ? "float st = smoothstep(0.25, 0.75, sp.g + (nB-0.5)*0.2); vec3 stone = vec3(0.0);\n" +
                "if (st > 0.01) { tt = txGet(" + L.pflaster + ", vWP.xz, tdx, tdy); stone = mix(vec3(0.33,0.305,0.28), vec3(0.42,0.385,0.33), nB) * (0.85 + 0.25*nA) * mix(1.0, tt.r*2.0, 0.95); txb = mix(txb, (tt.gb*2.0-1.0)*1.1, st); }\n"
              : "vec2 cp = vWP.xz / vec2(2.2, 1.6);\n" +
            "cp.x += step(1.0, mod(floor(cp.y), 2.0)) * 0.5;\n" +
            "vec2 ci = floor(cp); vec2 cf = fract(cp);\n" +
            "float grout = smoothstep(0.0, 0.07, min(min(cf.x, 1.0-cf.x), min(cf.y, 1.0-cf.y)) * vec2(2.2,1.6).x);\n" +
            "float tone = sh21(ci);\n" +
            "vec3 stone = mix(vec3(0.27,0.25,0.23), vec3(0.42,0.39,0.34), tone) * (0.85 + 0.2*nD);\n" +
            "stone = mix(vec3(0.16,0.15,0.14), stone, 0.35 + 0.65*grout);\n" +
            "float st = smoothstep(0.25, 0.75, sp.g + (nB-0.5)*0.2);\n") +
            // Sand
            "vec3 sand = vec3(0.45,0.33,0.19) * (0.8 + 0.25*nC + 0.12*nD);\n" +
            "sand = mix(sand, vec3(0.36,0.25,0.14), smoothstep(0.55,0.75,nzR(0.5, 0.71))*0.5);\n" +
            "float sa = smoothstep(0.2, 0.7, sp.b + (nC-0.5)*0.25);\n" +
            (tx ? "if (sa > 0.01) { tt = txGet(" + L.sand + ", vWP.xz, tdx, tdy); sand *= mix(1.0, tt.r*2.0, 0.9); txb = mix(txb, (tt.gb*2.0-1.0)*0.9, sa); }\n" : "") +
            "base = mix(base, dirt, er);\n" +
            "base = mix(base, stone, st);\n" +
            "base = mix(base, sand, sa);\n" +
            // Berge: geschichteter Fels und Schnee (pro Pixel)
            "if (ow > 0.0) {\n" +
            "float wn = wN.y;\n" +
            "float ly = texture2D(uNz, vec2((vWP.x+vWP.z)*0.002, vWP.y*0.03 + nA*0.25)).g;\n" +
            "float ly2 = texture2D(uNz, vec2((vWP.x-vWP.z)*0.009, vWP.y*0.011)).b;\n" +
            // Wald und Matten weiter oben: dunkler und kühler
            "float tree = smoothstep(0.40, 0.58, nzR(0.09, 0.61)*0.6 + nB*0.4) * smoothstep(0.62, 0.80, wn) * (1.0 - smoothstep(105.0, 165.0, vWP.y + nA*40.0));\n" +
            "base = mix(base, vec3(0.115,0.135,0.055) * (0.7 + 0.6*nB), smoothstep(10.0, 90.0, vWP.y)*0.75*ow);\n" +
            "base = mix(base, vec3(0.040,0.066,0.030) * (0.55 + 0.9*nC), tree*0.8*smoothstep(60.0, 160.0, od));\n" +
            // Schutt unter den Wänden, dann Fels mit Schichten
            "float scr = smoothstep(0.86, 0.74, wn + (nB-0.5)*0.16) * ow; base = mix(base, vec3(0.235,0.205,0.165) * (0.75 + 0.5*nC), scr*smoothstep(12.0, 60.0, vWP.y));\n" +
            "vec3 rock = mix(vec3(0.150,0.135,0.130), vec3(0.345,0.300,0.255), ly*0.75 + ly2*0.35) * (0.78 + 0.45*nB);\n" +
            "rock = mix(rock, rock*vec3(1.12,0.97,0.82), smoothstep(0.45,0.7,ly2));\n" +
            "float ra = max(smoothstep(0.76, 0.60, wn + (nB-0.5)*0.18), smoothstep(150.0, 215.0, vWP.y + nA*50.0)) * smoothstep(6.0, 24.0, vWP.y) * ow;\n" +
            (tx ? "if (ra > 0.01) { vec3 an = abs(wN); vec2 rp = (an.x > an.z ? vWP.zy : vWP.xy)*0.42; vec2 rdx = dFdx(rp); vec2 rdy = dFdy(rp); tt = txGet(" + L.fels + ", rp, rdx, rdy); rock *= mix(1.0, tt.r*2.0, 0.9); txb = mix(txb, (tt.gb*2.0-1.0)*0.55, ra); }\n" : "") +
            "base = mix(base, rock, ra);\n" +
            // Schnee liegt oben und in den Rinnen, nicht an den Wänden
            "float sn = smoothstep(165.0, 235.0, vWP.y + nA*50.0 + nB*24.0 + (1.0-tAO)*40.0) * smoothstep(0.50, 0.68, wn + (nC-0.5)*0.14);\n" +
            "base = mix(base, vec3(0.80,0.85,0.93), sn);\n" +
            "base *= mix(1.0, tAO, 0.85 - 0.4*sn);\n" +
            "}\n" +
            // Wolkenschatten ziehen über das Land
            "float cs = smoothstep(0.46, 0.74, texture2D(uNz, vWP.xz*0.0012 + vec2(uT*0.0035, uT*0.0014)).r);\n" +
            "base *= 1.0 - 0.34*cs;\n" +
            // Nässe: dunkler, in Mulden Pfützen; Schnee legt sich nach und nach drüber
            "float pud = uWet * smoothstep(0.60, 0.70, nzR(0.55, 0.19) + 0.25*(sp.g+sp.r)) * step(vWP.y, 3.0);\n" +
            "base *= 1.0 - 0.3*uWet - 0.25*pud;\n" +
            "if (uSnow > 0.0) { float sc = smoothstep(1.02-uSnow*1.1, 1.22-uSnow*1.1, nA*0.45 + nB*0.35 + nC*0.2 + 0.12 - 0.22*st) * smoothstep(0.35, 0.65, normalize(vWN).y); base = mix(base, vec3(0.36,0.43,0.55) * (0.86 + 0.2*nD + 0.1*nC), sc*0.94); pud *= 1.0 - sc;" + (tx ? " txb *= 1.0 - 0.7*sc;" : "") + " }\n" +
            (tx ? "txb *= 1.0 - 0.9*pud;\n" : "") +
            "diffuseColor.rgb = base;\n"
        );
      if (Q > 0) {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.95, 0.7, st) - 0.1*nD - 0.25*uWet, 0.06, pud);"
        );
        sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * " + (tx ? "(wN + vec3(txb.x, 0.0, txb.y))" : "wN") + ");");
        // Dunst leuchtet in Richtung Sonne
        sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", "float fgs = pow(max(0.0, dot(normalize(vWP - cameraPosition), normalize(uSunV))), 6.0);\n#ifdef USE_FOG\nfloat fogFactor = 1.0 - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*(1.0 + vec3(0.42,0.26,0.08)*fgs), fogFactor);\n#endif");
      }
    };
    m.customProgramCacheKey = function () {
      return tx ? "terrain7t" : "terrain7";
    };
    return m;
  }

  // ------------------------------------------------------------------
  // Gelände-Mesh (Raster wird außen gröber)
  // ------------------------------------------------------------------
  function axisLines(lo, hi, fineLo, fineHi, fine, extra) {
    var v = [];
    var x;
    for (x = fineLo; x <= fineHi + 0.01; x += fine) v.push(x);
    x = fineLo;
    var s = fine;
    while (x > lo) {
      s = Math.min(Q <= 0 ? 44 : Q === 1 ? 24 : 15, s * 1.075);
      x -= s;
      v.push(Math.max(lo, x));
    }
    x = fineHi;
    s = fine;
    while (x < hi) {
      s = Math.min(Q <= 0 ? 44 : Q === 1 ? 24 : 15, s * 1.075);
      x += s;
      v.push(Math.min(hi, x));
    }
    extra.forEach(function (e) {
      v.push(e);
    });
    v.sort(function (a, b) {
      return a - b;
    });
    var out = [];
    for (var i = 0; i < v.length; i++) if (!out.length || v[i] - out[out.length - 1] > 0.4) out.push(v[i]);
    // Sonderlinien müssen exakt erhalten bleiben
    extra.forEach(function (e) {
      if (out.indexOf(e) < 0) {
        for (var k = 0; k < out.length; k++) {
          if (Math.abs(out[k] - e) <= 0.4) {
            out[k] = e;
            break;
          }
        }
      }
    });
    return out;
  }

  function terrainColor(x, z, h, ny, out) {
    var C = THREE.Color;
    var grass = tmpC1.setHex(0x4a9a2c);
    var g2 = tmpC2.setHex(0x78b83a);
    var n = fbm(x * 0.03, z * 0.03, 3);
    out.copy(grass).lerp(g2, smooth(0.35, 0.75, n));
    // höher = trockener, olivgrün
    out.lerp(tmpC2.setHex(0x78964a), smooth(20, 110, h) * 0.6);
    // Fels an steilen Hängen und weiter oben
    var rockAmt = Math.max(smooth(0.86, 0.66, ny), smooth(95, 150, h + n * 30));
    tmpC1.setHex(0x7a7068).lerp(tmpC2.setHex(0x5a534d), fbm(x * 0.08, z * 0.08, 2));
    if (Q > 0) return shoreColor(x, z, h, out);
    out.lerp(tmpC1, rockAmt);
    // Schnee
    var snow = smooth(175, 215, h + n * 40) * smooth(0.55, 0.75, ny + 0.15);
    out.lerp(tmpC2.setHex(0xf2f5fa), snow);
    return shoreColor(x, z, h, out);
  }
  // Ufer und Seegrund
  function shoreColor(x, z, h, out) {
    var lx = (x - LAKE.x) / LAKE.rx;
    var lz = (z - LAKE.z) / LAKE.rz;
    var L = lx * lx + lz * lz;
    if (L < 1.3) {
      var shore = smooth(3.5, -0.5, h);
      out.lerp(tmpC1.setHex(0xcdb98a), shore * 0.9);
      out.lerp(tmpC1.setHex(0x5a5140), smooth(-1.5, -6, h));
    }
    return out;
  }
  var tmpC1 = null;
  var tmpC2 = null;

  function buildTerrain(L) {
    var fine = Q <= 0 ? 10 : Q === 1 ? 6 : 5;
    var pit = L.pit;
    var xs = axisLines(-1150, 1150, WALK.x0 - 30, WALK.x1 + 30, fine, [pit.x0, pit.x1]);
    var zs = axisLines(-1050, 1350, WALK.z0 - 30, WALK.z1 + 30, fine, [pit.z0, pit.z1]);
    var nx = xs.length;
    var nz = zs.length;
    var H = new Float32Array(nx * nz);
    var i, j;
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) H[j * nx + i] = height(xs[i], zs[j]);
    var pos = new Float32Array(nx * nz * 3);
    var col = new Float32Array(nx * nz * 3);
    var c = new THREE.Color();
    for (j = 0; j < nz; j++) {
      for (i = 0; i < nx; i++) {
        var k = j * nx + i;
        var x = xs[i];
        var z = zs[j];
        var h = H[k];
        pos[k * 3] = x;
        pos[k * 3 + 1] = h;
        pos[k * 3 + 2] = z;
        // Steigung aus Nachbarn
        var e = 2.5;
        var dhx = (height(x + e, z) - height(x - e, z)) / (2 * e);
        var dhz = (height(x, z + e) - height(x, z - e)) / (2 * e);
        var ny = 1 / Math.sqrt(1 + dhx * dhx + dhz * dhz);
        terrainColor(x, z, h, ny, c);
        col[k * 3] = c.r;
        col[k * 3 + 1] = c.g;
        col[k * 3 + 2] = c.b;
      }
    }
    var idx = [];
    for (j = 0; j < nz - 1; j++) {
      for (i = 0; i < nx - 1; i++) {
        var cx = (xs[i] + xs[i + 1]) / 2;
        var cz = (zs[j] + zs[j + 1]) / 2;
        if (cx > pit.x0 && cx < pit.x1 && cz > pit.z0 && cz < pit.z1) continue; // Loch für die Grube
        var a = j * nx + i;
        var b = a + 1;
        var d = a + nx;
        var f = d + 1;
        idx.push(a, d, b, b, d, f);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(nx * nz > 65000 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    var tex = new THREE.CanvasTexture(splatCanvas);
    tex.flipY = false;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, api.renderer.capabilities.getMaxAnisotropy());
    var mesh = new THREE.Mesh(geo, terrainMaterial(tex));
    mesh.receiveShadow = Q >= 1;
    mesh.name = "terrain";
    return mesh;
  }

  // ------------------------------------------------------------------
  // Himmel
  // ------------------------------------------------------------------
  var SKY = { top: 0x2b63c9, mid: 0x6fa3e8, horizon: 0xcfe0ef, ground: 0x9aa9b4 };
  function buildSky(sunDir) {
    var geo = new THREE.SphereGeometry(900, 32, 16);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: sunDir.clone().normalize() },
        uTop: { value: new THREE.Color(SKY.top) },
        uMid: { value: new THREE.Color(SKY.mid) },
        uHor: { value: new THREE.Color(SKY.horizon) },
        uGround: { value: new THREE.Color(SKY.ground) },
        uDim: { value: 1 },
      },
      // der volle Himmel (Nacht, Sterne, Polarlicht) kommt aus sky3d.js
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform vec3 uSun; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGround; uniform float uDim; varying vec3 vDir;\n" +
        "void main(){ vec3 d = normalize(vDir); float h = d.y;\n" +
        "vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.22, h));\n" +
        "c = mix(c, uTop, smoothstep(0.18, 0.85, h));\n" +
        "c = mix(c, uGround, smoothstep(0.0, -0.12, h));\n" +
        "float s = max(dot(d, uSun), 0.0);\n" +
        "c += vec3(1.0, 0.82, 0.55) * pow(s, 6.0) * 0.22;\n" +
        "c += vec3(1.0, 0.92, 0.75) * pow(s, 90.0) * 0.9;\n" +
        "c += vec3(9.0, 8.2, 7.0) * smoothstep(0.99935, 0.99965, s);\n" +
        "c = mix(c, uHor * 1.04, (1.0 - smoothstep(0.0, 0.06, abs(h))) * 0.35);\n" +
        "gl_FragColor = vec4(c * uDim, 1.0);\n" +
        "#include <tonemapping_fragment>\n#include <encodings_fragment>\n}",
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    var sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    return sky;
  }

  // ------------------------------------------------------------------
  // Geometrie-Baukasten mit Vertex-Farben
  // ------------------------------------------------------------------
  function GB() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  // geo: BufferGeometry; colorFn(x,y,z, nx,ny,nz) -> THREE.Color (lokal nach Transformation)
  GB.prototype.add = function (geo, m4, colorFn, normalFn) {
    var g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (normalFn) {
      var pp = g.attributes.position;
      var nn = g.attributes.normal;
      for (var q = 0; q < pp.count; q++) {
        var nv = normalFn(pp.getX(q), pp.getY(q), pp.getZ(q));
        nn.setXYZ(q, nv[0], nv[1], nv[2]);
      }
    }
    if (m4) g.applyMatrix4(m4);
    var P = g.attributes.position;
    var N = g.attributes.normal;
    for (var i = 0; i < P.count; i++) {
      var x = P.getX(i);
      var y = P.getY(i);
      var z = P.getZ(i);
      this.p.push(x, y, z);
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      var c = colorFn(x, y, z, N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(c.r, c.g, c.b);
    }
    g.dispose();
  };
  GB.prototype.geometry = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  };

  function mat4(x, y, z, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy === undefined ? sx || 1 : sy, sz === undefined ? sx || 1 : sz));
    return m;
  }

  // Blob (verbeulte Kugel) mit weichen Normalen
  function blobGeo(r, detail, seed, amt) {
    var g = new THREE.IcosahedronGeometry(r, detail);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i);
      var y = p.getY(i);
      var z = p.getZ(i);
      var k = 1 + (noise(x * 1.3 + seed, z * 1.3 + y * 0.7) - 0.5) * amt;
      p.setXYZ(i, x * k, y * k * 0.9, z * k);
    }
    return g;
  }
  function sphereNormal(cx, cy, cz, up) {
    return function (x, y, z) {
      var dx = x - cx;
      var dy = y - cy;
      var dz = z - cz;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= l;
      dy = dy / l + (up || 0);
      dz /= l;
      l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      return [dx / l, dy / l, dz / l];
    };
  }

  // Laubbaum
  function oakGeo(seed, leaf, leafHi, lowPoly) {
    var r = rng(seed);
    var gb = new GB();
    var c = new THREE.Color();
    var bark = new THREE.Color(0x5e4029);
    var barkHi = new THREE.Color(0x7c5a3a);
    var trunk = new THREE.CylinderGeometry(0.42, 0.75, 7, lowPoly ? 5 : 7, lowPoly ? 1 : 3);
    gb.add(trunk, mat4(0, 3.5, 0), function (x, y, z) {
      return c.copy(bark).lerp(barkHi, noise(x * 3 + y, z * 3) * 0.8);
    });
    // Äste
    (lowPoly ? [] : [[1, 0.6], [-1, -0.5], [0.3, 2.2]]).forEach(function (b, i) {
      var br = new THREE.CylinderGeometry(0.16, 0.3, 3.2, 5);
      gb.add(br, mat4(b[0] * 0.8, 6.2 + i * 0.4, Math.sin(b[1]) * 0.6, Math.sin(b[1]) * 0.7, 0, -b[0] * 0.75), function () {
        return c.copy(bark);
      });
    });
    var lo = new THREE.Color(leaf);
    var hi = new THREE.Color(leafHi);
    var dark = new THREE.Color(leaf).multiplyScalar(0.45);
    var blobs = [[0, 9.6, 0, 3.6], [2.4, 8.4, 0.8, 2.7], [-2.3, 8.6, -0.6, 2.8], [0.6, 8.2, -2.3, 2.5], [-0.8, 8.0, 2.3, 2.6], [0.2, 11.4, 0.3, 2.3]];
    if (lowPoly) blobs = [[0, 9.4, 0, 4.4], [1.9, 8.2, 0.6, 3.2], [-1.8, 8.3, -0.5, 3.3]];
    blobs.forEach(function (b, i) {
      var s = b[3] * r(0.88, 1.12);
      var g = blobGeo(1, lowPoly ? 0 : 1, seed * 0.37 + i * 5.1, lowPoly ? 0.25 : 0.45);
      var cx = b[0] * r(0.85, 1.15);
      var cy = b[1] * r(0.95, 1.05);
      var cz = b[2] * r(0.85, 1.15);
      gb.add(
        g,
        mat4(cx, cy, cz, r(0, 3), r(0, 3), 0, s, s * 0.85, s),
        function (x, y, z, nx, ny) {
          var t = Math.max(0, Math.min(1, (y - 6.3) / 6.5));
          c.copy(dark).lerp(lo, Math.min(1, t * 1.6)).lerp(hi, Math.max(0, ny) * 0.55 * t);
          return c.multiplyScalar(0.92 + noise(x * 2.1, z * 2.1 + y) * 0.2);
        },
        sphereNormal(0, 0, 0, 0.25)
      );
    });
    return gb.geometry();
  }

  // Tanne
  function pineGeo(seed, lowPoly) {
    var r = rng(seed);
    var gb = new GB();
    var c = new THREE.Color();
    var bark = new THREE.Color(0x4e3524);
    gb.add(new THREE.CylinderGeometry(0.3, 0.55, 5, 6), mat4(0, 2.5, 0), function () {
      return c.copy(bark);
    });
    var lo = new THREE.Color(0x1e3d26);
    var hi = new THREE.Color(0x4c8a4c);
    var tiers = [[4.6, 4.6, 3.4], [3.8, 4.2, 6.0], [2.9, 3.8, 8.4], [1.9, 3.4, 10.6], [0.9, 2.4, 12.4]];
    tiers.forEach(function (t, i) {
      if (lowPoly && i % 2 === 1) return;
      var cone = new THREE.ConeGeometry(t[0] * r(0.92, 1.08) * (lowPoly ? 1.1 : 1), t[1] * (lowPoly ? 1.3 : 1), lowPoly ? 6 : 9, 1, true);
      var p = cone.attributes.position;
      for (var k = 0; k < p.count; k++) {
        var x = p.getX(k);
        var y = p.getY(k);
        var z = p.getZ(k);
        // Rand nach unten zipfeln
        if (y < -t[1] / 2 + 0.01) {
          var a = Math.atan2(z, x);
          y -= (Math.sin(a * 9 + i) * 0.5 + 0.5) * 0.45;
          var w = 1 + Math.sin(a * 9 + i) * 0.06;
          x *= w;
          z *= w;
        }
        p.setXYZ(k, x, y, z);
      }
      cone.computeVertexNormals();
      gb.add(cone, mat4(0, t[2], 0, 0, r(0, 6), 0), function (x, y, z, nx, ny) {
        var tt = Math.max(0, Math.min(1, (y - 1.5) / 11));
        c.copy(lo).lerp(hi, 0.25 + tt * 0.55 + Math.max(0, ny) * 0.2);
        return c.multiplyScalar(0.9 + noise(x * 2, z * 2 + y) * 0.2);
      });
    });
    return gb.geometry();
  }

  function bushGeo(seed) {
    var r = rng(seed);
    var gb = new GB();
    var c = new THREE.Color();
    var lo = new THREE.Color(0x2f5a22);
    var hi = new THREE.Color(0x7aac45);
    [[0, 1.1, 0, 1.5], [1.2, 0.8, 0.3, 1.1], [-1.1, 0.85, -0.2, 1.15], [0.2, 0.8, 1.1, 1.0]].forEach(function (b, i) {
      var g = blobGeo(1, 1, seed + i * 3.3, 0.5);
      gb.add(
        g,
        mat4(b[0], b[1], b[2], r(0, 3), r(0, 3), 0, b[3], b[3] * 0.8, b[3]),
        function (x, y, z, nx, ny) {
          c.copy(lo).lerp(hi, Math.min(1, y / 2.2) * 0.7 + Math.max(0, ny) * 0.25);
          return c;
        },
        sphereNormal(0, 0, 0, 0.3)
      );
    });
    return gb.geometry();
  }

  function rockGeo(seed) {
    var g = new THREE.IcosahedronGeometry(1, 1);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i);
      var y = p.getY(i);
      var z = p.getZ(i);
      var k = 1 + (noise(x * 1.7 + seed, z * 1.7 - y + seed) - 0.5) * 0.7;
      p.setXYZ(i, x * k * 1.15, Math.max(-0.35, y * k * 0.75), z * k);
    }
    g.computeVertexNormals(); // kantig (nicht indiziert)
    var gb = new GB();
    var c = new THREE.Color();
    var a = new THREE.Color(0x8a8379);
    var b = new THREE.Color(0x5d5852);
    var moss = new THREE.Color(0x587a35);
    gb.add(g, null, function (x, y, z, nx, ny) {
      c.copy(a).lerp(b, noise(x * 4 + seed, z * 4 + y * 2));
      if (ny > 0.75) c.lerp(moss, (ny - 0.75) * 2.4);
      return c;
    });
    return gb.geometry();
  }

  function flowerGeo() {
    var gb = new GB();
    var c = new THREE.Color();
    var w = new THREE.Color(0xffffff);
    var y = new THREE.Color(0xffe04a);
    [[0, 0], [0.45, 0.3], [-0.4, 0.35], [0.1, -0.45]].forEach(function (o, i) {
      var g = new THREE.IcosahedronGeometry(0.28, 0);
      gb.add(g, mat4(o[0], 0.55 + i * 0.05, o[1], 0, 0, 0, 1, 0.55, 1), function (x, yy, z, nx, ny) {
        return c.copy(ny > 0.6 ? y : w);
      });
    });
    return gb.geometry();
  }

  function crystalGeo(seed) {
    var r = rng(seed);
    var gb = new GB();
    var c = new THREE.Color();
    var base = new THREE.Color(0.55, 0.55, 0.6);
    var tip = new THREE.Color(1, 1, 1);
    for (var i = 0; i < 6; i++) {
      var h = r(1.6, 4.2) * (i === 0 ? 1.4 : 1);
      var rad = r(0.35, 0.7);
      var g = new THREE.CylinderGeometry(0, rad, h * 0.3, 6, 1);
      var body = new THREE.CylinderGeometry(rad, rad * 0.8, h * 0.7, 6, 1);
      var a = r(0, Math.PI * 2);
      var off = i === 0 ? 0 : r(0.4, 1.4);
      var tiltX = i === 0 ? 0 : Math.cos(a) * r(0.25, 0.6);
      var tiltZ = i === 0 ? 0 : -Math.sin(a) * r(0.25, 0.6);
      var M = mat4(Math.sin(a) * off, 0, Math.cos(a) * off, tiltZ, r(0, 3), tiltX);
      var mb = new THREE.Matrix4().multiplyMatrices(M, mat4(0, h * 0.35 - 0.2, 0));
      var mt = new THREE.Matrix4().multiplyMatrices(M, mat4(0, h * 0.7 + h * 0.15 - 0.2, 0));
      var cf = function (x, y) {
        return c.copy(base).lerp(tip, Math.max(0, Math.min(1, y / 4.5)));
      };
      gb.add(body, mb, cf);
      gb.add(g, mt, cf);
    }
    return gb.geometry();
  }

  // ------------------------------------------------------------------
  // Material mit Wind (Bäume, Büsche)
  // ------------------------------------------------------------------
  function plantMaterial(amount, key) {
    var m = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = api.time;
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSnow;")
        .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vec3(0.42,0.49,0.61), uSnow * 0.92 * smoothstep(0.25, 0.75, normal.y) * smoothstep(0.2, 1.4, position.y));")
        .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);\n#else\nvec3 ip = vec3(0.0);\n#endif\n" +
          "float hw = max(0.0, position.y - 3.0) * " +
          amount.toFixed(4) +
          ";\n" +
          "transformed.x += sin(uTime * 1.3 + ip.x * 0.05 + position.y * 0.2) * hw;\n" +
          "transformed.z += cos(uTime * 1.1 + ip.z * 0.06) * hw * 0.7;"
      );
    };
    m.customProgramCacheKey = function () {
      return "plantB" + key;
    };
    return IM.Tex ? IM.Tex.wrap(m) : m;
  }

  // Blender-Modelle (assets3d.js), mit Rückfall auf die alte Geometrie
  function hasAsset(name) {
    return !!(IM.Assets && IM.Assets.has && IM.Assets.has(name));
  }
  function assetGeo(name, part) {
    return hasAsset(name) ? IM.Assets.geo(THREE, name, part || "std") : null;
  }

  function instanced(geo, mat, list, shadow) {
    if (!list.length) return null;
    var mesh = new THREE.InstancedMesh(geo, mat, list.length);
    var m4 = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var e = new THREE.Euler();
    var p = new THREE.Vector3();
    var s = new THREE.Vector3();
    var c = new THREE.Color();
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      e.set(it.rx || 0, it.ry || 0, it.rz || 0);
      q.setFromEuler(e);
      p.set(it.x, it.y, it.z);
      s.set(it.s, it.sy || it.s, it.s);
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
      c.setHex(it.c === undefined ? 0xffffff : it.c);
      if (it.k) c.multiplyScalar(it.k);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = !!shadow && Q >= 2;
    mesh.receiveShadow = Q >= 1;
    mesh.computeBoundingSphere && mesh.computeBoundingSphere();
    mesh.frustumCulled = false;
    return mesh;
  }

  // ------------------------------------------------------------------
  // Pflanzen & Steine verteilen
  // ------------------------------------------------------------------
  function reservedAt(L, x, z, pad) {
    pad = pad || 0;
    // eigenes Grundstück und Grube
    if (x > -72 - pad && x < 72 + pad && z > -66 - pad && z < 64 + pad) return true;
    // Boulevard
    if (z > L.convZ - 24 - pad && z < L.convZ + 24 + pad) return true;
    function near(px, pz, r) {
      var dx = px - x;
      var dz = pz - z;
      return dx * dx + dz * dz < (r + pad) * (r + pad);
    }
    if (near(L.plaza[0], L.plaza[2], 36)) return true;
    for (var i = 0; i < L.stalls.length; i++) if (near(L.stalls[i][0], L.stalls[i][2], 22)) return true;
    if (near(ARENA.x, ARENA.z, ARENA.wall + 16)) return true;
    // großes Schild
    if (Math.abs(x) < 28 && z > 150 && z < 172) return true;
    var Sp = S.SPOTS;
    if (near(Sp.cannon[0], Sp.cannon[1], 19) || near(Sp.station[0] + 6, Sp.station[1], 22) || near(Sp.obby[0], Sp.obby[1], 40) || near(Sp.pond[0], Sp.pond[1], 28) || near(Sp.wardrobe[0], Sp.wardrobe[1], 9) || near(Sp.portal[0], Sp.portal[1], 14) || near(Sp.dance[0], Sp.dance[1], 20)) return true;
    for (i = 0; i < Sp.tramps.length; i++) if (near(Sp.tramps[i][0], Sp.tramps[i][1], 8)) return true;
    for (i = 0; i < S.TRACK.length; i++) {
      // unter der Achterbahn ist Platz
      var ta = S.TRACK[i];
      var tb = S.TRACK[(i + 1) % S.TRACK.length];
      if (ta === "loop") ta = [S.LOOP.x, 5, S.LOOP.z];
      if (tb === "loop") tb = [S.LOOP.x, 5, S.LOOP.z];
      if (Math.min(ta[1], tb[1]) > 24) continue;
      var ux = tb[0] - ta[0];
      var uz = tb[2] - ta[2];
      var uk = Math.max(0, Math.min(1, ((x - ta[0]) * ux + (z - ta[2]) * uz) / (ux * ux + uz * uz)));
      if (near(ta[0] + ux * uk, ta[2] + uz * uk, 7)) return true;
    }
    var sp = splatAt(x, z);
    if (sp[0] + sp[1] + sp[2] > 0.05) return true;
    return false;
  }

  // Laternen entlang der Wege, Statuen am Arena-Eingang (nur mit Blender-Modellen)
  function deco(L, out, r2) {
    var A = ARENA;
    function solidOf(x, z, hw, h) {
      api.solid(x - hw, 0, z - hw, x + hw, h, z + hw, { noRay: true });
    }
    // Requisiten: Holzbogen und Wegweiser am Startweg, Förderturm mit Erzhaufen hinter der Grube, Windmühle in der Ferne
    function prop(name, x, z, s, ry, hx, hz, h, y) {
      if (!hasAsset(name) || api.blocked(x, z)) return;
      out[name].push({ x: x, y: y || 0, z: z, s: s, ry: ry, c: 0xffffff });
      if (hx) api.solid(x - hx, 0, z - hz, x + hx, h, z + hz, { noRay: true });
    }
    if (hasAsset("archway")) {
      var ax = L.spawn[0];
      var az = 46;
      if (!api.blocked(ax - 5.2, az) && !api.blocked(ax + 5.2, az)) {
        out.archway.push({ x: ax, y: 0, z: az, s: 1, ry: Math.PI / 2, c: 0xffffff });
        api.solid(ax - 6.2, 0, az - 0.8, ax - 4.2, 10, az + 0.8, { noRay: true });
        api.solid(ax + 4.2, 0, az - 0.8, ax + 6.2, 10, az + 0.8, { noRay: true });
      }
    }
    prop("signpost", L.spawn[0] + 9, 34, 1, 0, 0.6, 0.6, 9);
    prop("headframe", 60, -52, 1, 0, 5.8, 6.6, 6);
    prop("orePile", 40, -56, 1, 0.3, 3.2, 3.0, 3);
    if (hasAsset("windmill")) {
      var wx = WALK.x0 - 38;
      var wz = 96;
      out.windmill.push({ x: wx, y: height(wx, wz) - 0.8, z: wz, s: 1.5, ry: 1.0, c: 0xffffff });
    }
    if (!hasAsset("lamp") && !hasAsset("statue")) return;
    var lampN = 0;
    function lampAt(x, z, ry) {
      if (reservedStall(L, x, z) || api.blocked(x, z)) return;
      if (Q <= 0 && lampN++ % 5 > 2) return; // niedrigste Stufe: weniger Laternen
      out.lamp.push({ x: x, y: 0, z: z, s: 1, ry: ry, c: 0xffffff });
      solidOf(x, z, 0.6, 7);
    }
    if (hasAsset("lamp")) {
      // Boulevard: zwei Reihen, Querstange zeigt zum Laufband
      for (var lx = -204; lx <= 204; lx += 24) {
        if (Math.abs(lx) < 9) continue;
        lampAt(lx + 12, L.convZ - 13, 0);
        lampAt(lx + 12, L.convZ + 13, Math.PI);
      }
      // Wege: Spawn -> Boulevard und Plaza -> Arena (links und rechts davon)
      var paths = [
        [[L.spawn[0], L.spawn[2] + 14], [L.spawn[0], L.convZ - 22]],
        [[L.plaza[0] - 20, L.plaza[2] + 14], [-40, 168], [-62, 190], [A.x + A.wall + 6, A.z]],
      ];
      paths.forEach(function (pl) {
        var next = 10; // Abstand ab Wegbeginn bis zur nächsten Laterne
        var done = 0;
        var k = 0;
        for (var i = 0; i < pl.length - 1; i++) {
          var a = pl[i];
          var b = pl[i + 1];
          var dx = b[0] - a[0];
          var dz = b[1] - a[1];
          var len = Math.hypot(dx, dz);
          while (next - done < len) {
            var t = (next - done) / len;
            var side = k++ % 2 ? 1 : -1;
            lampAt(a[0] + dx * t - (dz / len) * 6.4 * side, a[1] + dz * t + (dx / len) * 6.4 * side, Math.atan2(-dz, dx));
            next += 26;
          }
          done += len;
        }
      });
    }
    if (hasAsset("statue")) {
      // vier Helden vor der Arena-Mauer, Blick nach außen (zu den ankommenden Spielern)
      [[-0.5, 62], [0.5, 62], [-0.98, 63], [0.98, 63]].forEach(function (p) {
        var x = A.x + Math.cos(p[0]) * p[1];
        var z = A.z + Math.sin(p[0]) * p[1];
        if (api.blocked(x, z)) return;
        out.statue.push({ x: x, y: 0, z: z, s: 1, ry: Math.PI / 2 - p[0], c: 0xffffff });
        solidOf(x, z, 2.7, 16);
      });
    }
  }
  function reservedStall(L, x, z) {
    for (var i = 0; i < L.stalls.length; i++) {
      var dx = L.stalls[i][0] - x;
      var dz = L.stalls[i][2] - z;
      if (dx * dx + dz * dz < 14 * 14) return true;
    }
    var pdx = L.plaza[0] - x;
    var pdz = L.plaza[2] - z;
    return pdx * pdx + pdz * pdz < 20 * 20;
  }

  /** Brunnen, Bänke, Heu, Mauern, Blumen: feste Plätze am Grundstück, sonst gewürfelt; dazu Steine am Wegrand */
  function life(L, freeSpot) {
    var o = {};
    if (!hasAsset("kiesel")) return o;
    var r = rng(2718);
    var mine = [];
    function put(n, x, z, ry, hx, hz, h, s) {
      (o[n] || (o[n] = [])).push({ x: x, y: 0, z: z, s: s || 1, ry: ry, c: 0xffffff });
      mine.push([x, z]);
      if (!hx) return;
      var c = Math.abs(Math.cos(ry));
      var q = Math.abs(Math.sin(ry));
      var wx = (hx * c + hz * q) * (s || 1);
      var wz = (hx * q + hz * c) * (s || 1);
      api.solid(x - wx, 0, z - wz, x + wx, h, z + wz, { noRay: true });
    }
    var KIND = {
      wunschbrunnen: [2.3, 2.3, 7],
      bank: [2.1, 0.9, 1.5],
      heu: [2.6, 1.5, 2.4],
      mauer: [3.4, 0.55, 2],
      karre: [1.6, 1.9, 2.6],
      beet: [2.7, 2.7, 0.7],
      holzstapel: [3, 1.7, 3],
      picknick: [0, 0, 0],
      zaun: [3.2, 0.3, 2.4],
    };
    function one(n, x, z, ry, s) {
      var k = KIND[n];
      if (hasAsset(n) && !api.blocked(x, z)) put(n, x, z, ry, k[0], k[1], k[2], s);
    }
    // eigenes Grundstück
    S.LIFE.forEach(function (a) {
      one(a[0], a[1], a[2], a[3]);
    });
    // Wiesen
    function ok(x, z, d) {
      if (reservedAt(L, x, z, d * 0.4) || api.blocked(x, z) || !freeSpot(x, z, d)) return false;
      for (var i = 0; i < mine.length; i++) if (Math.hypot(mine[i][0] - x, mine[i][1] - z) < d + 9) return false;
      return Math.abs(height(x, z)) < 0.06;
    }
    var few = Q <= 0 ? 0.5 : 1;
    [["heu", 7, 5], ["mauer", 12, 5], ["karre", 5, 4.5], ["beet", 8, 4.5], ["holzstapel", 5, 6], ["picknick", 5, 5.5], ["zaun", 12, 5], ["wunschbrunnen", 2, 5]].forEach(function (q) {
      var n = Math.ceil(q[1] * few);
      for (var t = 0; t < 400 && n > 0; t++) {
        var x = r(WALK.x0 + 12, WALK.x1 - 12);
        var z = r(WALK.z0 + 40, WALK.z1 - 20);
        if (!ok(x, z, q[2])) continue;
        n--;
        var ry = r(0, 6.28);
        one(q[0], x, z, ry, r(0.95, 1.12));
        // Mauern und Zäune als kurze Reihe
        if (q[0] !== "mauer" && q[0] !== "zaun") continue;
        var x2 = x + Math.cos(ry) * 6.6;
        var z2 = z - Math.sin(ry) * 6.6;
        mine.pop();
        if (ok(x2, z2, 4)) one(q[0], x2, z2, ry + r(-0.12, 0.12), 1);
        mine.push([x, z]);
      }
    });
    // Steine und Blümchen an beiden Rändern der Wege
    WEGE.forEach(function (w) {
      var pts = w[0];
      var next = 3;
      for (var i = 0; i < pts.length - 1; i++) {
        var dx = pts[i + 1][0] - pts[i][0];
        var dz = pts[i + 1][1] - pts[i][1];
        var len = Math.hypot(dx, dz);
        for (; next < len; next += r(3.2, 6) / few) {
          for (var sd = -1; sd < 2; sd += 2) {
            if (r() < 0.3) continue;
            var off = (w[1] + r(-0.1, 0.9)) * sd;
            var px = pts[i][0] + (dx * next - dz * off) / len;
            var pz = pts[i][1] + (dz * next + dx * off) / len;
            var sp = splatAt(px, pz);
            if (sp[0] + sp[1] + sp[2] > 0.6 || api.blocked(px, pz) || Math.abs(height(px, pz)) > 0.1) continue;
            (o.kiesel || (o.kiesel = [])).push({ x: px, y: 0, z: pz, s: r(0.75, 1.35), ry: r(0, 6.28), c: 0xffffff });
          }
        }
        next -= len;
      }
    });
    return o;
  }
  function scatter(L) {
    var r = rng(4711);
    var out = { wood: [], oak: [], blossom: [], pine: [], oakFar: [], pineFar: [], bush: [], rock: [], flower: [], crystal: [], mushroom: [], log: [], lamp: [], statue: [], headframe: [], archway: [], signpost: [], orePile: [], windmill: [], solids: [] };
    var r2 = rng(9157); // eigener Zufall, damit die alte Verteilung gleich bleibt
    deco(L, out, r2);
    var blocked = api.blocked || function () {
      return false;
    };
    var nTreesIn = [90, 170, 240, 300][Q];
    var nTreesOut = [260, 650, 1200, 1900][Q];
    var spots = [];
    function freeSpot(x, z, d) {
      for (var i = 0; i < spots.length; i++) {
        var dx = spots[i][0] - x;
        var dz = spots[i][1] - z;
        if (dx * dx + dz * dz < d * d) return false;
      }
      return true;
    }
    function tree(x, y, z, big, inside) {
      var kind = r();
      var s = r(0.8, 1.25) * (big ? 1.15 : 1);
      var it = { x: x, y: y - 0.2, z: z, s: s, ry: r(0, 6.3), c: 0xffffff, k: r(0.85, 1.1) };
      if (!inside) {
        if (kind < 0.5) out.pineFar.push(it);
        else out.oakFar.push(it);
        return;
      }
      if (kind < 0.42) out.pine.push(it);
      else if (kind < 0.52) out.blossom.push(it);
      else out.oak.push(it);
      if (inside) out.solids.push([x - 0.75 * s, z - 0.75 * s, x + 0.75 * s, z + 0.75 * s, 9 * s]);
    }
    // innen: Waldgürtel am Rand + lockere Gruppen
    var tries = 0;
    var placed = 0;
    while (placed < nTreesIn && tries++ < nTreesIn * 40) {
      var x = r(WALK.x0 + 4, WALK.x1 - 4);
      var z = r(WALK.z0 + 4, WALK.z1 - 4);
      var edge = Math.min(x - WALK.x0, WALK.x1 - x, z - WALK.z0, WALK.z1 - z);
      var dens = edge < 40 ? 1 : 0.22 + 0.5 * smooth(0.45, 0.7, fbm(x * 0.012, z * 0.012, 3));
      if (r() > dens) continue;
      if (reservedAt(L, x, z, 6) || blocked(x, z)) continue;
      if (!freeSpot(x, z, edge < 40 ? 7 : 9)) continue;
      spots.push([x, z]);
      tree(x, 0, z, edge < 30, true);
      placed++;
      // Büsche um Bäume
      if (r() < 0.6) {
        var a = r(0, 6.3);
        var bx = x + Math.cos(a) * r(3, 5);
        var bz = z + Math.sin(a) * r(3, 5);
        if (!reservedAt(L, bx, bz, 2) && !blocked(bx, bz)) out.bush.push({ x: bx, y: 0, z: bz, s: r(0.7, 1.3), ry: r(0, 6.3), c: 0xffffff, k: r(0.85, 1.1) });
      }
    }
    // Büsche an Wegrändern und am Grundstück
    for (var b = 0; b < [40, 90, 140, 180][Q]; b++) {
      var bx2 = r(WALK.x0 + 3, WALK.x1 - 3);
      var bz2 = r(WALK.z0 + 3, WALK.z1 - 3);
      if (reservedAt(L, bx2, bz2, 2) || blocked(bx2, bz2)) continue;
      if (!reservedAt(L, bx2, bz2, 9) && r() < 0.7) continue; // nahe an Wegen / Plätzen bevorzugen
      out.bush.push({ x: bx2, y: 0, z: bz2, s: r(0.6, 1.2), ry: r(0, 6.3), c: 0xffffff, k: r(0.85, 1.1) });
    }
    // außen auf den Hügeln: dichter Wald (ferne Bäume sind nur ein Bild, trees3d.js)
    var wood = !!(IM.Trees && IM.Trees.on);
    if (wood) nTreesOut = [0, 3200, 6200, 9000][Q];
    tries = 0;
    placed = 0;
    while (placed < nTreesOut && tries++ < nTreesOut * 30) {
      var ox = r(WALK.x0 - 520, WALK.x1 + 520);
      var oz = r(WALK.z0 - 480, WALK.z1 + 620);
      var d = outside(ox, oz);
      if (d < 3 || d > (wood ? 640 : 420)) continue;
      // nah dichter, weit weg reichen weniger
      if (wood && r() > 1.15 - d / 520) continue;
      var h = height(ox, oz);
      if (h < 0.5 || h > 150) continue;
      var slope = Math.abs(height(ox + 3, oz) - height(ox - 3, oz)) / 6 + Math.abs(height(ox, oz + 3) - height(ox, oz - 3)) / 6;
      if (slope > 1.05) continue;
      var f = fbm(ox * 0.011 + 5, oz * 0.011, 3);
      if (r() > smooth(wood ? 0.27 : 0.36, wood ? 0.43 : 0.52, f) * (1 - smooth(80, 150, h)) + 0.05) continue;
      if (!wood) tree(ox, h, oz, false, false);
      else {
        // oben mehr Tannen, unten gemischt
        var pi = r() < 0.45 + smooth(10, 70, h) * 0.45 + (fbm(ox * 0.02, oz * 0.02 + 9, 2) - 0.5) * 0.9;
        var ts = r(0.75, 1.3) * (1 - smooth(70, 150, h) * 0.4);
        if (d < 26) out[pi ? "pineFar" : "oakFar"].push({ x: ox, y: h - 0.3, z: oz, s: ts, ry: r(0, 6.3), c: 0xffffff, k: r(0.8, 1.05) });
        else {
          // Laubbäume leuchten in Hellgrün bis Goldgelb, in Gruppen wie im Spätsommer
          var gold = smooth(0.4, 0.6, fbm(ox * 0.017 + 40, oz * 0.017, 2)) * r(0.5, 1.3) + r(-0.25, 0.35);
          out.wood.push({ x: ox, y: h, z: oz, s: ts, c: (pi ? 0 : 2) + (r() < 0.5 ? 0 : 1), f: r() < 0.5, k: pi ? r(1.1, 1.75) : r(1.5, 2.2), w: pi ? r(-0.2, 0.6) : gold * 1.9 });
        }
      }
      placed++;
    }
    // Steine
    var nRockIn = [20, 40, 55, 70][Q];
    for (var k = 0, n = 0; k < nRockIn * 20 && n < nRockIn; k++) {
      var rx = r(WALK.x0 + 3, WALK.x1 - 3);
      var rz = r(WALK.z0 + 3, WALK.z1 - 3);
      if (reservedAt(L, rx, rz, 3) || blocked(rx, rz)) continue;
      var rs = r() < 0.15 ? r(2.2, 3.6) : r(0.5, 1.4);
      out.rock.push({ x: rx, y: -0.15 * rs, z: rz, s: rs, ry: r(0, 6.3), c: 0xffffff, k: r(0.85, 1.15) });
      if (rs > 1.6) out.solids.push([rx - rs * 0.8, rz - rs * 0.75, rx + rs * 0.8, rz + rs * 0.75, rs * 0.9]);
      n++;
    }
    // große Felsen entlang der Weltgrenze (natürlicher Rand)
    var per = [40, 70, 100, 130][Q];
    for (var e = 0; e < per; e++) {
      var side = e % 4;
      var t = r();
      var px, pz;
      if (side === 0) {
        px = WALK.x0 - r(2, 22);
        pz = WALK.z0 + t * (WALK.z1 - WALK.z0);
      } else if (side === 1) {
        px = WALK.x1 + r(2, 22);
        pz = WALK.z0 + t * (WALK.z1 - WALK.z0);
      } else if (side === 2) {
        px = WALK.x0 + t * (WALK.x1 - WALK.x0);
        pz = WALK.z0 - r(2, 22);
      } else {
        px = WALK.x0 + t * (WALK.x1 - WALK.x0);
        pz = WALK.z1 + r(2, 22);
        if (Math.abs(px - LAKE.x) < 150) continue; // Blick auf den See frei
      }
      var bs = r(4, 11);
      out.rock.push({ x: px, y: height(px, pz) - bs * 0.25, z: pz, s: bs, sy: bs * r(0.8, 1.4), ry: r(0, 6.3), c: 0xffffff, k: r(0.8, 1.1) });
    }
    var nRockOut = [120, 300, 600, 900][Q];
    for (var o = 0, m = 0; o < nRockOut * 10 && m < nRockOut; o++) {
      var qx = r(WALK.x0 - 500, WALK.x1 + 500);
      var qz = r(WALK.z0 - 450, WALK.z1 + 500);
      var dq = outside(qx, qz);
      if (dq < 25) continue;
      var hq = height(qx, qz);
      if (hq < -1 || hq > 130) continue;
      if (Math.abs(height(qx + 3, qz) - height(qx - 3, qz)) + Math.abs(height(qx, qz + 3) - height(qx, qz - 3)) > 5) continue;
      var qs = r(1.5, 7) * (1 + smooth(60, 200, hq));
      out.rock.push({ x: qx, y: hq - qs * 0.3, z: qz, s: qs, ry: r(0, 6.3), c: 0xffffff, k: r(0.8, 1.1) });
      m++;
    }
    // Blumen
    var nF = Q === 1 ? 160 : 0; // sonst wachsen sie im Wiesenfeld (world3d.js)
    for (var fi = 0, fn = 0; fi < nF * 6 && fn < nF; fi++) {
      var cx = r(WALK.x0 + 2, WALK.x1 - 2);
      var cz = r(WALK.z0 + 2, WALK.z1 - 2);
      if (fbm(cx * 0.03, cz * 0.03, 2) < 0.52) continue;
      var sp0 = splatAt(cx, cz);
      if (sp0[0] + sp0[1] + sp0[2] > 0.05 || blocked(cx, cz)) continue;
      var inPlot = Math.abs(cx) < 64 && cz > -58 && cz < 56;
      if (inPlot ? cx > L.pit.x0 - 8 && cx < L.pit.x1 + 8 && cz > L.pit.z0 - 8 && cz < L.pit.z1 + 8 : reservedAt(L, cx, cz, 0.5)) continue;
      var fc = [0xff5a7a, 0xffd23a, 0xffffff, 0xb784ff, 0xff8a3a, 0x6ab8ff][Math.floor(r() * 6)];
      out.flower.push({ x: cx, y: 0, z: cz, s: r(0.7, 1.2), ry: r(0, 6.3), c: fc });
      fn++;
    }
    // Kristalle (Minen-Thema): hinter der Grube und an den Bergen
    for (var ci = 0; ci < 14; ci++) {
      var kx = L.pit.x0 - 40 + ci * 10 + r(-3, 3);
      var kz = -74 - r(0, 18);
      if (blocked(kx, kz)) continue;
      out.crystal.push({ x: kx, y: 0, z: kz, s: r(0.9, 1.6), ry: r(0, 6.3), c: [0xff5ad2, 0x5ae6ff, 0xb46bff, 0x7dff9b][ci % 4] });
    }
    for (var cj = 0; cj < 24; cj++) {
      var a2 = r(0, 6.3);
      var dist = r(10, 60);
      var jx = r() < 0.5 ? WALK.x0 - dist : WALK.x1 + dist;
      var jz = r(WALK.z0 - 40, WALK.z1);
      if (cj % 3 === 0) {
        jx = r(WALK.x0, WALK.x1);
        jz = WALK.z0 - dist;
      }
      out.crystal.push({ x: jx, y: height(jx, jz) - 0.5, z: jz, s: r(1.5, 3.2), ry: a2, c: [0xff5ad2, 0x5ae6ff, 0xb46bff, 0x7dff9b][cj % 4] });
    }
    // Pilze und Baumstämme: am Fuß der Waldbäume und an den Wegrändern
    var nMush = [5, 24, 40, 60][Q];
    var nLog = [3, 10, 16, 22][Q];
    function okSpot(x, z) {
      return !reservedAt(L, x, z, 1) && !blocked(x, z);
    }
    if (hasAsset("mushroom")) {
      for (var mi = 0, mn = 0; mi < spots.length * 4 && mn < nMush; mi++) {
        var sp1 = spots[Math.floor(r2() * spots.length)];
        var ma = r2(0, 6.3);
        var mx = sp1[0] + Math.cos(ma) * r2(3, 5.5);
        var mz = sp1[1] + Math.sin(ma) * r2(3, 5.5);
        if (!okSpot(mx, mz)) continue;
        out.mushroom.push({ x: mx, y: 0, z: mz, s: r2(0.9, 1.5), ry: r2(0, 6.3), c: 0xffffff, k: r2(0.9, 1.1) });
        mn++;
      }
      // Wegrand: schmales Band knapp außerhalb des Pflasters
      for (var mj = 0, mm = 0; mj < 4000 && mm < nMush / 2; mj++) {
        var ex = r2(WALK.x0 + 6, WALK.x1 - 6);
        var ez = r2(WALK.z0 + 6, WALK.z1 - 6);
        var se = splatAt(ex, ez);
        var sum = se[0] + se[1] + se[2];
        if (sum < 0.015 || sum > 0.05 || !okSpot(ex, ez)) continue;
        out.mushroom.push({ x: ex, y: 0, z: ez, s: r2(0.9, 1.4), ry: r2(0, 6.3), c: 0xffffff, k: 1 });
        mm++;
      }
    }
    if (hasAsset("log")) {
      for (var li = 0, ln = 0; li < spots.length * 4 && ln < nLog; li++) {
        var sp2 = spots[Math.floor(r2() * spots.length)];
        var la = r2(0, 6.3);
        var lx2 = sp2[0] + Math.cos(la) * r2(4, 7);
        var lz2 = sp2[1] + Math.sin(la) * r2(4, 7);
        if (!okSpot(lx2, lz2)) continue;
        var ls = r2(0.85, 1.3);
        out.log.push({ x: lx2, y: 0, z: lz2, s: ls, ry: r2(0, 6.3), c: 0xffffff, k: r2(0.9, 1.1) });
        out.solids.push([lx2 - 2.2 * ls, lz2 - 2.2 * ls, lx2 + 2.2 * ls, lz2 + 2.2 * ls, 1.2 * ls]);
        ln++;
      }
    }
    out.life = S.life = life(L, freeSpot);
    return out;
  }

  // ------------------------------------------------------------------
  // Wasser (See + Brunnen)
  // ------------------------------------------------------------------
  var waterMats = [];
  // Himmelsfarben für die Spiegelung (sky3d.js füllt sie)
  var skyU = { mid: { value: null }, hor: { value: null } };
  S.skyU = skyU;
  // Berge, Wald und Wolken im Wasser: ein kleiner Rundum-Würfel, der ab und zu Seite für Seite neu gemalt wird
  var refl = { on: { value: 0 }, tex: { value: null }, rt: null, cam: null, face: 0, t: 0, done: 0 };
  S.reflect = function (ren, scene, cam, dt, hide) {
    var zone = !!(IM.Zones && IM.Zones.cur);
    refl.on.value = !zone && refl.done >= 5 ? 1 : 0;
    if (Q < 2 || zone || !S.POND) return;
    var P = S.POND;
    var near = Math.hypot(cam.position.x - P[0], cam.position.z - P[1]) < 90 || cam.position.z > 170;
    refl.t -= dt;
    if (refl.t > 0 || (!near && refl.done >= 5)) return;
    if (!refl.rt) {
      refl.rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
      refl.cam = new THREE.CubeCamera(2, 2600, refl.rt);
      refl.cam.position.set(P[0], 2.2, P[1]);
      refl.cam.updateMatrixWorld(true);
    }
    refl.t = refl.done < 5 ? 0.12 : refl.face === 5 ? 14 : 0.3;
    var old = ren.getRenderTarget();
    var au = ren.shadowMap.autoUpdate;
    var vis = hide.map(function (o) {
      var v = o && o.visible;
      if (o) o.visible = false;
      return v;
    });
    ren.shadowMap.autoUpdate = false;
    // andere Teiche dürfen den Würfel nicht lesen, während er gemalt wird
    refl.tex.value = null;
    ren.setRenderTarget(refl.rt, refl.face);
    ren.render(scene, refl.cam.children[refl.face]);
    ren.setRenderTarget(old);
    refl.tex.value = refl.rt.texture;
    ren.shadowMap.autoUpdate = au;
    hide.forEach(function (o, i) {
      if (o) o.visible = vis[i];
    });
    refl.face = (refl.face + 1) % 6;
    if (refl.face === 3) refl.face = 4; // nach unten spiegelt nichts
    refl.done++;
  };
  function waterMaterial(deep, shallow) {
    if (!skyU.mid.value) {
      skyU.mid.value = new THREE.Color(0x93b2cf);
      skyU.hor.value = new THREE.Color(0xe2d6c2);
    }
    var m = Q <= 0 ? new THREE.MeshLambertMaterial({ color: deep, transparent: true, opacity: 0.85 }) : new THREE.MeshStandardMaterial({ color: deep, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.9 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = api.time;
      sh.uniforms.uShallow = { value: new THREE.Color(shallow) };
      patchWorldPos(sh);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nuniform float uTime;\nuniform vec3 uShallow;\nuniform sampler2D uNz;\nfloat wvh(vec2 p){ vec4 t = texture2D(uNz, p); return t.r*0.55 + t.g*0.3 + t.b*0.15; }\n");
      sh.uniforms.uNz = { value: noiseTex() };
      if (Q > 0) {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\n" +
            "vec2 wp = vWP.xz; float wd = length(cameraPosition - vWP); float wf = 1.0/(1.0 + wd*0.012);\n" +
            "vec2 wA = wp*0.030 + vec2(uTime*0.012, uTime*0.007); vec2 wB = wp*0.011 - vec2(uTime*0.006, -uTime*0.009); vec2 wC = wp*0.09 + vec2(-uTime*0.03, uTime*0.02);\n" +
            "float e = 0.012; float w0 = wvh(wA) + 1.4*wvh(wB) + 0.35*wvh(wC);\n" +
            "float wx = wvh(wA+vec2(e,0.0)) + 1.4*wvh(wB+vec2(e,0.0)) + 0.35*wvh(wC+vec2(e,0.0)); float wz = wvh(wA+vec2(0.0,e)) + 1.4*wvh(wB+vec2(0.0,e)) + 0.35*wvh(wC+vec2(0.0,e));\n" +
            "vec3 wn = normalize(vec3((w0-wx)*0.75*wf, 1.0, (w0-wz)*0.75*wf));\n" +
            "normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);\n"
        );
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\nvec3 vdir = normalize(cameraPosition - vWP);\nfloat fres = 0.03 + 0.97*pow(1.0 - max(vdir.y, 0.0), 5.0);\nfloat fr2 = pow(1.0 - max(vdir.y, 0.0), 2.0);\ndiffuseColor.rgb = mix(uShallow*0.55, diffuseColor.rgb*0.55, 0.25 + 0.75*fr2);\ndiffuseColor.a = mix(0.74, 0.98, fr2);\n"
        );
        // Himmel spiegeln
        sh.uniforms.uSkyM = skyU.mid;
        sh.uniforms.uSkyH = skyU.hor;
        sh.uniforms.uRef = refl.tex;
        sh.uniforms.uRefOn = refl.on;
        sh.fragmentShader = sh.fragmentShader.replace("#include <envmap_physical_pars_fragment>", "#include <envmap_physical_pars_fragment>\nuniform vec3 uSkyM;\nuniform vec3 uSkyH;\nuniform samplerCube uRef;\nuniform float uRefOn;").replace(
          "#include <output_fragment>",
          "{ vec3 rf = reflect(-vdir, wn); vec3 sk = mix(uSkyH, uSkyM, smoothstep(0.02, 0.45, abs(rf.y))); if (uRefOn > 0.5) sk = min(textureCube(uRef, vec3(rf.x, abs(rf.y) + 0.01, rf.z)).rgb, vec3(3.0)); float fz = 0.02 + 0.98*pow(1.0 - max(dot(vdir, wn), 0.0), 5.0); outgoingLight = mix(outgoingLight, sk*0.92, clamp(fz, 0.0, 0.9)); }\n#include <output_fragment>"
        );
      }
    };
    m.customProgramCacheKey = function () {
      return "water3";
    };
    waterMats.push(m);
    return m;
  }
  S.waterMaterial = function (deep, shallow) {
    return waterMaterial(deep || 0x1c5e8c, shallow || 0x3fa7b8);
  };

  // ------------------------------------------------------------------
  // Arena (Kolosseum)
  // ------------------------------------------------------------------
  // Bodenwappen der Arena: Strahlenkranz, Zierringe und gekreuzte Spitzhacken
  function emblemTexture() {
    var N = Q <= 0 ? 512 : 1024;
    var c = document.createElement("canvas");
    c.width = c.height = N;
    var g = c.getContext("2d");
    if (g) {
      g.scale(N / 1024, N / 1024);
      g.translate(512, 512);
      var i;
      var ring = function (r, w, col) {
        g.lineWidth = w;
        g.strokeStyle = col;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
      };
      // dunkler Rand, damit die Mitte leuchtet
      var gr = g.createRadialGradient(0, 0, 240, 0, 0, 512);
      gr.addColorStop(0, "rgba(70,36,18,0)");
      gr.addColorStop(1, "rgba(70,36,18,.5)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, 512, 0, Math.PI * 2);
      g.fill();
      // Zackenkranz
      for (i = 0; i < 48; i++) {
        g.save();
        g.rotate((i / 48) * Math.PI * 2);
        g.fillStyle = i % 2 ? "rgba(168,44,34,.75)" : "rgba(226,172,70,.75)";
        g.beginPath();
        g.moveTo(-28, -478);
        g.lineTo(28, -478);
        g.lineTo(0, -430);
        g.fill();
        g.restore();
      }
      ring(484, 10, "rgba(84,42,22,.85)");
      ring(424, 6, "rgba(84,42,22,.6)");
      // Sonne in der Mitte
      for (i = 0; i < 16; i++) {
        g.save();
        g.rotate((i / 16) * Math.PI * 2);
        g.fillStyle = i % 2 ? "rgba(150,52,34,.42)" : "rgba(222,164,66,.5)";
        g.beginPath();
        g.moveTo(-26, -140);
        g.lineTo(26, -140);
        g.lineTo(0, i % 2 ? -300 : -372);
        g.fill();
        g.restore();
      }
      g.fillStyle = "rgba(150,42,32,.8)";
      g.beginPath();
      g.arc(0, 0, 140, 0, Math.PI * 2);
      g.fill();
      ring(140, 12, "rgba(236,184,80,.95)");
      ring(118, 4, "rgba(236,184,80,.7)");
      // Spitzhacken
      [-1, 1].forEach(function (s) {
        g.save();
        g.scale(s, 1);
        g.rotate(0.75);
        g.fillStyle = "rgba(98,56,28,1)";
        g.fillRect(-8, -78, 16, 172);
        g.fillStyle = "rgba(244,226,190,1)";
        g.beginPath();
        g.moveTo(-86, -44);
        g.quadraticCurveTo(0, -118, 86, -44);
        g.quadraticCurveTo(0, -82, -86, -44);
        g.fill();
        g.restore();
      });
      // Gebrauchsspuren
      g.globalCompositeOperation = "destination-out";
      var rr = rng(99);
      for (i = 0; i < 900; i++) {
        g.fillStyle = "rgba(0,0,0," + rr(0.1, 0.5) + ")";
        g.beginPath();
        g.arc(rr(-512, 512), rr(-512, 512), rr(1, 9), 0, 7);
        g.fill();
      }
    }
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, api.renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  function buildArena(group, worldMerger) {
    var A = ARENA;
    var mg = worldMerger;
    var segs = 36;
    var gateHalf = 0.2; // Tor nach Osten (+x, Richtung Platz)
    var stone = 0xa8977c;
    var stoneDark = 0x847259;
    var red = 0xb02a2a;
    var neu = hasAsset("arenaTeil"); // Blender-Bauteile (tools/blender_welt.py)
    for (var i = 0; i < segs; i++) {
      var a0 = (i / segs) * Math.PI * 2;
      var a1 = ((i + 1) / segs) * Math.PI * 2;
      var am = (a0 + a1) / 2;
      var gate = Math.abs(Math.atan2(Math.sin(am), Math.cos(am))) < gateHalf;
      var cx = A.x + Math.cos(am) * A.wall;
      var cz = A.z + Math.sin(am) * A.wall;
      var len = 2 * Math.PI * A.wall / segs + 0.3;
      if (!gate && neu) {
        arenaAt.teil.push({ x: A.x, y: 0, z: A.z, s: 1, ry: -am, c: 0xffffff });
        if (i % 2) arenaAt.tuch.push({ x: A.x, y: 0, z: A.z, s: 1, ry: -am, c: [0xd8302c, 0x2f62d8, 0xf2b01e][(i >> 1) % 3] });
      }
      if (!gate) {
        // Mauer
        if (!neu) mg.add("box", cx, 2.2, cz, 1.6, 4.4, len, i % 2 ? stone : stoneDark, 0, -am, 0, "world");
        if (!neu) mg.add("box", cx, 4.6, cz, 2.0, 0.5, len, 0xd8ccb8, 0, -am, 0, "world");
        // Tribünen (3 Stufen)
        for (var t = 0; t < 4; t++) {
          var rr = A.wall + 2.2 + t * 2.4;
          // Zuschauer
          for (var sp = 0; sp < 3; sp++) {
            if (crowdRng() < 0.18) continue;
            var sa = a0 + ((sp + 0.5 + (crowdRng() - 0.5) * 0.5) / 3) * (a1 - a0);
            crowd.push([A.x + Math.cos(sa) * (rr + 0.2), 5.2 + t * 4.2, A.z + Math.sin(sa) * (rr + 0.2), sa, crowdRng()]);
          }
          var tl = 2 * Math.PI * rr / segs + 0.4;
          if (!neu) mg.add("box", A.x + Math.cos(am) * rr, 2.6 + t * 2.1, A.z + Math.sin(am) * rr, 2.5, 5.2 + t * 4.2, tl, t % 2 ? stone : 0xbcab8e, 0, -am, 0, "world");
        }
        // Außenfassade mit Bögen (wie ein Kolosseum)
        var fr = A.wall + 2.2 + 3 * 2.4 + 1.3;
        var fl = 2 * Math.PI * fr / segs;
        var fx = A.x + Math.cos(am) * fr;
        var fz = A.z + Math.sin(am) * fr;
        if (!neu) {
        mg.add("box", fx, 4.2, fz, 0.3, 4.6, fl * 0.55, 0x3a3026, 0, -am, 0, "world");
        mg.add("box", fx, 10.6, fz, 0.3, 3.6, fl * 0.5, 0x3a3026, 0, -am, 0, "world");
        mg.add("box", fx, 7.6, fz, 0.6, 0.6, fl + 0.3, 0xd2c2a4, 0, -am, 0, "world");
        mg.add("box", fx, 14.3, fz, 0.6, 0.7, fl + 0.3, 0xd2c2a4, 0, -am, 0, "world");
        }
        // Kollision (grob)
        var hx = Math.abs(Math.cos(am)) * 0.8 + Math.abs(Math.sin(am)) * len * 0.5;
        var hz = Math.abs(Math.sin(am)) * 0.8 + Math.abs(Math.cos(am)) * len * 0.5;
        api.solid(cx - hx, 0, cz - hz, cx + hx, 5, cz + hz);
        var ro = A.wall + 9;
        var ox = A.x + Math.cos(am) * ro;
        var oz = A.z + Math.sin(am) * ro;
        var hx2 = Math.abs(Math.cos(am)) * 8 + Math.abs(Math.sin(am)) * len;
        var hz2 = Math.abs(Math.sin(am)) * 8 + Math.abs(Math.cos(am)) * len;
        api.solid(ox - hx2 * 0.5, 0, oz - hz2 * 0.5, ox + hx2 * 0.5, 16, oz + hz2 * 0.5, { noRay: true });
      }
      // Säulen mit Fackeln alle 3 Segmente
      if (i % 3 === 0 && !gate) {
        var px = A.x + Math.cos(a0) * (A.wall - 0.4);
        var pz = A.z + Math.sin(a0) * (A.wall - 0.4);
        mg.add("cyl", px, 3.4, pz, 1.3, 6.8, 1.3, 0xe2d6c0, 0, 0, 0, "world");
        mg.add("box", px, 6.9, pz, 1.8, 0.5, 1.8, 0xd0c4ae, 0, -a0, 0, "world");
        mg.add("cyl", px, 7.4, pz, 1.1, 0.7, 1.1, 0x3a3a3a, 0, 0, 0, "metal");
        torches.push([px, 8.1, pz]);
        // Banner
        mg.add("box", A.x + Math.cos(a0) * (A.wall + 0.9), 9.5, A.z + Math.sin(a0) * (A.wall + 0.9), 0.15, 5, 2.2, i % 2 ? red : 0x2a4ab0, 0, -a0, 0, "std");
      }
    }
    // Tor-Türme
    [-1, 1].forEach(function (s) {
      var a = s * (gateHalf + 0.02);
      var tx = A.x + Math.cos(a) * (A.wall + 1);
      var tz = A.z + Math.sin(a) * (A.wall + 1);
      if (!neu) {
      mg.add("box", tx, 6, tz, 4.4, 12, 4.4, stoneDark, 0, 0, 0, "world");
      mg.add("box", tx, 12.4, tz, 5.2, 0.8, 5.2, 0xd8ccb8, 0, 0, 0, "world");
      for (var k = 0; k < 4; k++) mg.add("box", tx + (k % 2 ? 1.8 : -1.8), 13.3, tz + (k < 2 ? 1.8 : -1.8), 1.2, 1.2, 1.2, stone, 0, 0, 0, "world");
      } else api.solid(A.x + 47.6, 0, A.z + s * 11.6 - 3.6, A.x + 54.6, 21, A.z + s * 11.6 + 3.6);
      api.solid(tx - 2.2, 0, tz - 2.2, tx + 2.2, 12, tz + 2.2);
      torches.push(neu ? [tx, 13.6, tz] : [tx - 2.6, 9, tz]);
    });
    // Torbogen
    var gx = A.x + A.wall + 1;
    if (neu) arenaAt.tor.push({ x: A.x, y: 0, z: A.z, s: 1, ry: 0, c: 0xffffff });
    else mg.add("box", gx, 11.2, A.z, 3.6, 2.2, 18, stone, 0, 0, 0, "world");
    // Mittelkreis / Markierungen
    var ring = new THREE.Mesh(new THREE.RingGeometry(A.r - 0.6, A.r, 72), new THREE.MeshStandardMaterial({ color: 0xa8967a, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(A.x, 0.03, A.z);
    ring.receiveShadow = true;
    group.add(ring);
    var inner = new THREE.Mesh(new THREE.RingGeometry(7.4, 8.2, 48), ring.material);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(A.x, 0.03, A.z);
    group.add(inner);
    // Großes Wappen im Sand
    var emblem = new THREE.Mesh(new THREE.CircleGeometry(A.r - 0.6, 72), new THREE.MeshStandardMaterial({ map: emblemTexture(), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.set(A.x, 0.025, A.z);
    emblem.receiveShadow = true;
    group.add(emblem);
    // Startpunkte
    [-1, 1].forEach(function (s) {
      var m = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), new THREE.MeshBasicMaterial({ color: s < 0 ? 0x2a8cff : 0xff3a4a, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(A.x + s * 16, 0.04, A.z);
      group.add(m);
    });
  }
  var torches = [];
  var arenaAt = { teil: [], tuch: [], tor: [] };
  var crowd = [];
  var crowdRng = rng(31337);
  S.torches = torches;

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  /**
   * api: { THREE, scene, group, Q, renderer, time, solid(x0,y0,z0,x1,y1,z1,opts), sunDir, layout }
   * layout: { pit:{x0,x1,z0,z1}, spawn, plaza, stalls:[...], convZ, ladder, wh, depot }
   */
  S.setup = function (a) {
    api = a;
    THREE = a.THREE;
    Q = a.Q;
    tmpC1 = new THREE.Color();
    tmpC2 = new THREE.Color();
  };
  // Holzschild mit goldener Schrift (Lilita One); die Schrift wird nachgeladen und das Schild dann neu gezeichnet
  var signCache = {};
  function drawSign(c, text, wood, pad) {
    var g = c.getContext("2d");
    var w = c.width;
    var h = c.height;
    g.clearRect(0, 0, w, h);
    if (wood) {
      var gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#8a5a2e");
      gr.addColorStop(1, "#5e3a1c");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(40,20,8,0.28)";
      g.lineWidth = 2;
      for (var i = 1; i < 6; i++) {
        g.beginPath();
        g.moveTo(0, (h * i) / 6 + Math.sin(i * 3) * 3);
        g.lineTo(w, (h * i) / 6 + Math.cos(i * 2) * 3);
        g.stroke();
      }
      g.strokeStyle = "#ffc440";
      g.lineWidth = Math.max(4, h * 0.05);
      g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    }
    var size = Math.round(h * 0.6);
    var fam = '"Lilita One", "Fredoka", "Trebuchet MS", system-ui, sans-serif';
    g.font = size + "px " + fam;
    while (g.measureText(text).width > w - pad * 2 && size > 10) {
      size -= 2;
      g.font = size + "px " + fam;
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = size * 0.16;
    g.strokeStyle = "#2a1406";
    g.strokeText(text, w / 2, h / 2 + size * 0.04);
    var gg = g.createLinearGradient(0, h / 2 - size / 2, 0, h / 2 + size / 2);
    gg.addColorStop(0, "#fff0a0");
    gg.addColorStop(1, "#ffb81c");
    g.fillStyle = gg;
    g.fillText(text, w / 2, h / 2 + size * 0.04);
  }
  function signMesh(text, w, h, wood) {
    var px = 512;
    var key = text + "|" + w + "|" + h + "|" + (wood ? 1 : 0);
    var cv = document.createElement("canvas");
    cv.width = px;
    cv.height = Math.max(32, Math.round((px * h) / w));
    drawSign(cv, text, wood, cv.height * 0.2);
    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    try {
      if (document.fonts && document.fonts.load) {
        document.fonts.load("40px 'Lilita One'", text).then(function () {
          drawSign(cv, text, wood, cv.height * 0.2);
          tex.needsUpdate = true;
        });
      }
    } catch (e) {}
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: !wood, alphaTest: wood ? 0 : 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.userData.disposable = true;
    return m;
  }
  // beidseitiges Schild als Gruppe (Vorder- und Rückseite)
  function signBoth(text, w, h, wood, off) {
    var g = new THREE.Group();
    var f = signMesh(text, w, h, wood);
    f.position.z = off;
    var b = signMesh(text, w, h, wood);
    b.position.z = -off;
    b.rotation.y = Math.PI;
    g.add(f);
    g.add(b);
    return g;
  }

  S.build = function (a) {
    if (a !== api) S.setup(a);
    var L = a.layout;
    paintSplat(L);
    var out = {};
    // Himmel + Nebel
    out.sky = buildSky(a.sunDir);
    a.scene.add(out.sky);
    a.scene.background = new THREE.Color(SKY.horizon);
    a.scene.fog = new THREE.FogExp2(SKY.horizon, 0.00105);
    // Gelände
    out.terrain = buildTerrain(L);
    a.group.add(out.terrain);
    // See
    var lake = new THREE.Mesh(new THREE.CircleGeometry(1, 64), waterMaterial(0x15527a, 0x3a9aa8));
    lake.rotation.x = -Math.PI / 2;
    lake.scale.set(LAKE.rx * 0.95, LAKE.rz * 0.95, 1);
    lake.position.set(LAKE.x, LAKE.y, LAKE.z);
    lake.receiveShadow = false;
    a.group.add(lake);
    out.lake = lake;
    // Arena-Bauteile
    var mg = new IM.Models.Merger();
    buildArena(a.group, mg);
    var ag = mg.build(true);
    ag.traverse(function (o) {
      if (o.isMesh) {
        o.receiveShadow = Q >= 1;
        o.castShadow = Q >= 2;
      }
    });
    a.group.add(ag);
    // Fackel-Flammen
    if (torches.length) {
      var fg = new THREE.ConeGeometry(0.45, 1.5, 7);
      var fm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
      fm.color.setRGB(3.2, 1.6, 0.4);
      var flames = new THREE.InstancedMesh(fg, fm, torches.length);
      out.flames = flames;
      out.flameBase = torches.slice();
      a.group.add(flames);
    }
    // Zuschauer auf den Tribünen
    if (crowd.length) {
      // kleine Figuren im gleichen Stil wie die Spieler: runde Klötze, Haare, Gesicht.
      // Hüpfen und Arme hoch rechnet die Grafikkarte (uJ = wie laut der Jubel ist).
      var soft = function (w, h, d, x, y, z, seg) {
        var g = new THREE.SphereGeometry(1, seg || 10, Math.max(4, Math.round((seg || 10) * 0.7)));
        var P = g.attributes.position;
        for (var i = 0; i < P.count; i++) {
          var f = function (v) {
            return Math.sign(v) * Math.pow(Math.abs(v), 0.42);
          };
          var vx = f(P.getX(i));
          var vy = f(P.getY(i));
          var vz = f(P.getZ(i));
          var n = Math.pow(vx * vx * vx * vx + vy * vy * vy * vy + vz * vz * vz * vz, 0.25) || 1;
          P.setXYZ(i, x + ((vx / n) * w) / 2, y + ((vy / n) * h) / 2, z + ((vz / n) * d) / 2);
        }
        return g;
      };
      // Teile zusammenfügen; col = Farbe (weiß = färbt die Person selbst), up = zweite Stellung
      var glue = function (parts) {
        var O = [], N = [], C = [], V = [], I = [];
        var tc = new THREE.Color();
        parts.forEach(function (q) {
          var g = q.g;
          var u = q.up || q.g;
          var n0 = O.length / 3;
          tc.set(q.c);
          for (var i = 0; i < g.attributes.position.count; i++) {
            O.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
            N.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
            V.push(u.attributes.position.getX(i), u.attributes.position.getY(i), u.attributes.position.getZ(i));
            C.push(tc.r, tc.g, tc.b);
          }
          for (i = 0; i < g.index.count; i++) I.push(n0 + g.index.getX(i));
        });
        var G = new THREE.BufferGeometry();
        G.setAttribute("position", new THREE.Float32BufferAttribute(O, 3));
        G.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
        G.setAttribute("aUp", new THREE.Float32BufferAttribute(V, 3));
        G.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
        G.setIndex(I);
        return G;
      };
      var arm = function (sx, hand) {
        var h = hand ? 0.24 : 0.72;
        var g = soft(hand ? 0.27 : 0.3, h, hand ? 0.27 : 0.32, sx * 0.62, hand ? 0.42 : 0.86, hand ? 0.12 : 0.04, 7);
        var u = g.clone().translate(-sx * 0.55, -1.15, 0);
        u.rotateZ(sx * 2.65).translate(sx * 0.55, 1.15, 0);
        return { g: g, up: u, c: 0xffffff };
      };
      var bodyG = glue([{ g: soft(0.9, 0.86, 0.56, 0, 0.84, 0), c: 0xffffff }, arm(-1), arm(1), { g: soft(0.86, 0.5, 0.6, 0, 0.26, 0.06, 8), c: 0x2a3350 }]);
      var headG = glue([
        { g: soft(0.86, 0.8, 0.8, 0, 1.7, 0, 12), c: 0xffffff },
        arm(-1, true),
        arm(1, true),
        { g: soft(0.13, 0.17, 0.08, -0.18, 1.74, 0.39, 6), c: 0x101018 },
        { g: soft(0.13, 0.17, 0.08, 0.18, 1.74, 0.39, 6), c: 0x101018 },
        { g: soft(0.3, 0.1, 0.08, 0, 1.52, 0.38, 6), c: 0x5a1418 },
      ]);
      var hairG = glue([
        { g: soft(0.96, 0.36, 0.92, 0, 2.0, -0.03), c: 0xffffff },
        { g: soft(0.94, 0.6, 0.3, 0, 1.78, -0.34, 8), c: 0xffffff },
      ]);
      out.crowdU = { uT: { value: 0 }, uJ: { value: 0 } };
      var fan = function () {
        var m = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true });
        m.onBeforeCompile = function (sh) {
          sh.uniforms.uT = out.crowdU.uT;
          sh.uniforms.uJ = out.crowdU.uJ;
          sh.vertexShader = sh.vertexShader
            .replace("#include <common>", "#include <common>\nattribute vec3 aUp;\nuniform float uT;\nuniform float uJ;")
            .replace(
              "#include <begin_vertex>",
              "float fk = fract(instanceMatrix[3][0]*0.731 + instanceMatrix[3][2]*0.417);\n" +
                "float fa = clamp(uJ*1.6 - fk*0.5, 0.0, 1.0)*(0.8 + 0.2*sin(uT*9.0 + fk*30.0));\n" +
                "vec3 transformed = mix(position, aUp, fa);\n" +
                "transformed.y += uJ*max(0.0, sin(uT*(7.0 + fk*5.0) + fk*40.0))*(0.5 + fk*0.6);\n" +
                "transformed.x += sin(uT*(0.8 + fk) + fk*20.0)*0.05*transformed.y;"
            );
        };
        m.customProgramCacheKey = function () {
          return "fans1";
        };
        return m;
      };
      var fm = fan();
      var lists = [[], [], []];
      var shirt = [0xe84a4a, 0x2a8cff, 0xffc21a, 0x2ec27a, 0x8a4aff, 0xff7ab8, 0xf2f2f6, 0xff8a1a];
      var skin = [0xf2c9a8, 0xd9a47c, 0xa8724a, 0x6e4a2e, 0xf6d7bd];
      var hair = [0x2a1a12, 0x5a3a1e, 0xd8a840, 0x8a3a1a, 0x18181e, 0xe84a4a, 0x2a8cff, 0xf0f0f0];
      // gemischt, damit aus der Ferne gleichmäßig weniger gezeichnet werden (S.update)
      for (var mi = crowd.length - 1; mi > 0; mi--) {
        var mj = Math.floor(crowdRng() * (mi + 1));
        var mt = crowd[mi];
        crowd[mi] = crowd[mj];
        crowd[mj] = mt;
      }
      crowd.forEach(function (c) {
        var ry = -c[3] - Math.PI / 2;
        [shirt[Math.floor(c[4] * 97) % shirt.length], skin[Math.floor(c[4] * 53) % skin.length], hair[Math.floor(c[4] * 71) % hair.length]].forEach(function (col, i) {
          lists[i].push({ x: c[0], y: c[1], z: c[2], s: 1.35, ry: ry, c: col });
        });
      });
      out.crowd = [bodyG, headG, hairG].map(function (g, i) {
        var m = instanced(g, fm, lists[i], false);
        // nur zeichnen, wenn die Arena im Bild ist
        m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(ARENA.x, 12, ARENA.z), 60);
        m.frustumCulled = true;
        m.userData.full = m.count;
        a.group.add(m);
        return m;
      });
    }
    // Pflanzen, Steine
    if (IM.Trees) IM.Trees.init(a);
    var sc = scatter(L);
    sc.solids.forEach(function (s) {
      a.solid(s[0], 0, s[1], s[2], s[4], s[3], { noRay: true });
    });
    var parts = [];
    var plant = plantMaterial(0.012, "tree");
    var blossomMat = plantMaterial(0.012, "tree");
    var bushMat = plantMaterial(0.03, "bush");
    var rockMat = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: false });
    if (IM.Tex) IM.Tex.wrap(rockMat);
    // Blender-Geometrie, wenn vorhanden; sonst die alte, im Code gebaute
    // Sparvarianten (_l): weniger Dreiecke bei niedrigen Stufen und für die Ferne
    function lg(name, useLow) {
      return (useLow && assetGeo(name + "_l")) || assetGeo(name);
    }
    var gOak = lg("oak", Q <= 1);
    var gOak2 = lg("oak2", Q <= 1);
    var gBlossom = lg("blossom", Q <= 1);
    var gPine = lg("pine", Q <= 2);
    var gOakFar = assetGeo("oakFar");
    var gPineFar = assetGeo("pineFar");
    var gBush = lg("bush", Q <= 2);
    var gRock = assetGeo("rock");
    var gRock2 = assetGeo("rock2");
    var gRockL = assetGeo("rock_l");
    var gRock2L = assetGeo("rock2_l");
    var gFlower = lg("flower", Q <= 2);
    var gCrystal = assetGeo("crystal");
    function half(list, odd) {
      return list.filter(function (_, i) {
        return (i % 2 === 1) === odd;
      });
    }
    // niedrigste Stufe: auch die nahen Bäume als einfache Fern-Modelle (hält die Dreiecke niedrig)
    if (Q <= 0 && gOakFar && gPineFar) {
      gOak = gOakFar;
      gOak2 = null;
      gBlossom = assetGeo("blossomFar") || gOakFar;
      gPine = gPineFar;
    }
    var oakGeoA = gOak || oakGeo(11, 0x3f7a2c, 0x9ccc58);
    var oakGeoB = gOak2 || oakGeoA;
    var TR = IM.Trees;
    if (TR) TR.init(a);
    // echte Blätter (trees3d.js), sonst die einfachen Kronen
    var leafy = function (kind, list, shadow, far) {
      TR.parts(kind, far, plant).forEach(function (gm) {
        parts.push(instanced(gm[0], gm[1], list, shadow));
      });
    };
    if (TR && TR.on) {
      leafy("oak", half(sc.oak, false), true);
      leafy("oak2", half(sc.oak, true), true);
      leafy("blossom", sc.blossom, true);
      leafy("pine", sc.pine, true);
    } else {
    parts.push(instanced(oakGeoA, plant, gOak2 ? half(sc.oak, false) : sc.oak, true));
    if (gOak2) parts.push(instanced(oakGeoB, plant, half(sc.oak, true), true));
    parts.push(instanced(gBlossom || oakGeo(23, 0xd0609a, 0xffc0dc), blossomMat, sc.blossom, true));
    parts.push(instanced(gPine || pineGeo(5), plant, sc.pine, true));
    }
    if (TR && TR.on) {
      leafy("oak", sc.oakFar, false, true);
      leafy("pine", sc.pineFar, false, true);
      parts.push(TR.forest(sc.wood));
    } else {
      parts.push(instanced(gOakFar || oakGeo(11, 0x3f7a2c, 0x9ccc58, true), plant, sc.oakFar, false));
      parts.push(instanced(gPineFar || pineGeo(5, true), plant, sc.pineFar, false));
    }
    if (TR && TR.on) leafy("bush", sc.bush, Q >= 2);
    else parts.push(instanced(gBush || bushGeo(7), bushMat, sc.bush, false));
    // Steine: ferne bzw. niedrigste Stufe mit Spar-Modell, Schatten nur für nahe
    function farRock(it) {
      return Q <= 0 || it.x < WALK.x0 - 30 || it.x > WALK.x1 + 30 || it.z < WALK.z0 - 30 || it.z > WALK.z1 + 30;
    }
    if (gRock2) {
      var rockNear = sc.rock.filter(function (it) {
        return !(gRockL && farRock(it));
      });
      var rockFar = gRockL
        ? sc.rock.filter(function (it) {
            return farRock(it);
          })
        : [];
      parts.push(instanced(gRock, rockMat, half(rockNear, false), true));
      parts.push(instanced(gRock2, rockMat, half(rockNear, true), true));
      if (rockFar.length) {
        parts.push(instanced(gRockL, rockMat, half(rockFar, false), false));
        parts.push(instanced(gRock2L || gRockL, rockMat, half(rockFar, true), false));
      }
    } else {
      parts.push(instanced(gRock || rockGeo(3), rockMat, sc.rock, true));
    }
    if (sc.flower.length) {
      var fmat = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
      // Färbung nur auf den hellen Blütenblättern, nicht auf Stiel und Mitte
      fmat.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace(
          "#include <color_vertex>",
          "vColor = vec3(1.0);\n#ifdef USE_COLOR\nvColor *= color;\n#endif\n#ifdef USE_INSTANCING_COLOR\nvColor *= mix(vec3(1.0), instanceColor.rgb, smoothstep(0.3, 0.55, min(color.r, min(color.g, color.b))));\n#endif"
        );
      };
      fmat.customProgramCacheKey = function () {
        return "flowerTint";
      };
      parts.push(instanced(gFlower || flowerGeo(), fmat, sc.flower, false));
    }
    // Pilze, Baumstämme, Laternen, Statuen (Blender)
    var am = IM.Assets && IM.Assets.mats ? IM.Assets.mats(THREE, Q) : null;
    function asset(name, list, shadow) {
      if (!am || !list.length) return;
      ["std", "metal", "glow"].forEach(function (pt) {
        var g = assetGeo(name, pt);
        if (g) parts.push(instanced(g, am[pt], list, shadow && pt !== "glow"));
      });
    }
    asset("mushroom", sc.mushroom, false);
    asset("log", sc.log, true);
    asset("lamp", sc.lamp, false);
    asset("statue", sc.statue, true);
    ["archway", "signpost", "headframe", "orePile", "windmill"].forEach(function (n) {
      asset(n, sc[n], true);
    });
    // Arena, großes Schild, Leben auf den Wiesen (blender_welt.py)
    asset(Q >= 2 ? "arenaTeil" : "arenaTeil_l", arenaAt.teil, true);
    var tuchG = arenaAt.tuch.length && assetGeo("arenaTuch");
    // eigenes Material: gefärbte und ungefärbte Netze dürfen sich keins teilen (three r149)
    if (tuchG) parts.push(instanced(tuchG, Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), arenaAt.tuch, false));
    if (Q >= 1) asset("arenaGold", arenaAt.tuch, false);
    asset("arenaTor", arenaAt.tor, true);
    // Arena nur zeichnen, wenn sie im Bild ist (Modelle werden sonst nirgends benutzt)
    var ball = new THREE.Sphere(new THREE.Vector3(ARENA.x, 12, ARENA.z), 62);
    parts.forEach(function (m) {
      if (!m || !m.isInstancedMesh || m.count < 1) return;
      var g = m.geometry;
      if (g !== tuchG && ["arenaTeil", "arenaTeil_l", "arenaGold", "arenaTor"].every(function (n) {
        return g !== assetGeo(n) && g !== assetGeo(n, "metal") && g !== assetGeo(n, "glow");
      })) return;
      g.boundingSphere = ball;
      m.frustumCulled = true;
    });
    // Deko: nur zeichnen, was in der Nähe der Kamera steht (siehe nah())
    Object.keys(sc.life).forEach(function (n) {
      var from = parts.length;
      asset(n, sc.life[n], n !== "kiesel");
      parts.slice(from).forEach(function (m) {
        nahL.push({ m: m, all: m.instanceMatrix.array.slice(), at: sc.life[n], r: n === "kiesel" ? [40, 60, 85, 120][Q] : [90, 130, 190, 260][Q] });
        m.count = 0;
      });
    });
    // Beschriftung der Schilder (Bogen, Wegweiser, Händlerhaus)
    sc.archway.forEach(function (p) {
      var sg = signBoth("WILLKOMMEN", 8.4, 2.3, false, 0.46);
      sg.position.set(p.x, 12, p.z);
      a.group.add(sg);
    });
    sc.signpost.forEach(function (p) {
      [["MINE", 7.2, Math.PI / 2], ["MANAGER", 5.6, -Math.PI / 2], ["ARENA", 4.0, -2.27]].forEach(function (b) {
        var sg = signBoth(b[0], 3.6, 0.9, false, 0.25);
        sg.position.set(0, 0, 0);
        var holder = new THREE.Group();
        sg.position.x = 2.5;
        holder.add(sg);
        holder.position.set(p.x, b[1], p.z);
        holder.rotation.y = b[2];
        a.group.add(holder);
      });
    });
    if (hasAsset("house") && L.wh) {
      var hs = signMesh("HÄNDLER", 8.6, 2.6, true);
      hs.position.set(L.wh[0], 10, L.wh[2] + 9.6);
      a.group.add(hs);
    }
    var cmat = new THREE.MeshBasicMaterial({ vertexColors: true });
    cmat.color.setRGB(1.5, 1.5, 1.5);
    var cr = instanced(gCrystal || crystalGeo(9), cmat, sc.crystal, false);
    if (cr) {
      cr.receiveShadow = false;
      parts.push(cr);
    }
    parts.forEach(function (p) {
      if (p) a.group.add(p);
    });
    out.lamps = sc.lamp;
    out.counts = { wood: sc.wood.length, far: sc.oakFar.length + sc.pineFar.length, oak: sc.oak.length, blossom: sc.blossom.length, pine: sc.pine.length, bush: sc.bush.length, rock: sc.rock.length, flower: sc.flower.length, crystal: sc.crystal.length, mushroom: sc.mushroom.length, log: sc.log.length, lamp: sc.lamp.length, statue: sc.statue.length };
    S.built = out;
    return out;
  };

  S.plantMaterial = plantMaterial;
  S.rockMaterial = function () {
    var m = Q <= 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    return IM.Tex ? IM.Tex.wrap(m) : m;
  };

  var flameM = null;
  var cheer = 0;
  // Zuschauer jubeln (0 = ruhig, 1 = laut)
  S.cheer = function (v) {
    cheer = Math.max(0, Math.min(1, v));
  };
  var nahL = [];
  var nahX = 1e9;
  var nahZ = 1e9;
  /** Deko-Instanzen nach Entfernung zur Kamera einsortieren */
  function nah(x, z) {
    if (Math.abs(x - nahX) + Math.abs(z - nahZ) < 9) return;
    nahX = x;
    nahZ = z;
    nahL.forEach(function (o) {
      var a = o.m.instanceMatrix.array;
      var n = 0;
      for (var i = 0; i < o.at.length; i++) {
        var dx = o.at[i].x - x;
        var dz = o.at[i].z - z;
        if (dx * dx + dz * dz > o.r * o.r) continue;
        for (var k = 0; k < 16; k++) a[n * 16 + k] = o.all[i * 16 + k];
        n++;
      }
      o.m.count = n;
      o.m.visible = n > 0;
      o.m.instanceMatrix.needsUpdate = true;
    });
  }
  S.update = function (t, cam) {
    if (cam) nah(cam.position.x, cam.position.z);
    if (cam && S.built && S.built.crowd) {
      var cd = Math.hypot(cam.position.x - ARENA.x, cam.position.z - ARENA.z);
      var part = cd < 75 ? 1 : cd < 120 ? 0.6 : cd < 190 ? 0.35 : 0.2;
      if (Q <= 1) part = cd < 60 ? 1 : part * 0.6;
      S.built.crowd.forEach(function (m) {
        if (m) m.count = Math.ceil(m.userData.full * part);
      });
    }
    var o = S.built;
    if (!o || !o.flames) return;
    if (!flameM) flameM = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var p = new THREE.Vector3();
    var s = new THREE.Vector3();
    if (o.crowdU) {
      o.crowdU.uT.value = t % 600;
      o.crowdU.uJ.value += (cheer - o.crowdU.uJ.value) * 0.12;
    }
    for (var i = 0; i < o.flameBase.length; i++) {
      var b = o.flameBase[i];
      var f = 0.85 + Math.sin(t * 13 + i * 2.1) * 0.12 + Math.sin(t * 7.3 + i) * 0.08;
      p.set(b[0], b[1] + 0.5 * f, b[2]);
      s.set(1, f * 1.2, 1);
      flameM.compose(p, q, s);
      o.flames.setMatrixAt(i, flameM);
    }
    o.flames.instanceMatrix.needsUpdate = true;
  };
})(typeof window !== "undefined" ? window : globalThis);
