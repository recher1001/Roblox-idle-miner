/*
  graben3d.js - das Grabungsfeld in 3D
  ====================================
  Zeichnet nur die Blöcke, die man sehen kann (Instanzen, dadurch flott), lässt
  die Hacke schwingen, kümmert sich um Ziel, Kamera unter der Erde, Licht,
  Aufzug, Verkaufsplatz und die Anzeige für Rucksack und Tiefe.
  Die Regeln stehen in graben.js.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var D = IM.Graben;
  if (!IM || !IM.Play || !D) return;
  var G = IM.Game;
  var F = IM.Formulas;
  var B = IM.BigNum;
  var Pl = IM.Play;
  var doc = root.document;
  var L = D.F;
  var S = L.S;
  var TY = D.T;
  var W = {};
  IM.Graben3D = W;
  var X = null;
  var T = null;
  var V = null;
  var group = null;
  var clock = 0;
  var tmp = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function buzz(ms) {
    if (!root.navigator.vibrate) return;
    try {
      root.navigator.vibrate(ms);
    } catch (e) {
      /* egal */
    }
  }
  function cx(i) {
    return L.X0 + (i + 0.5) * S;
  }
  function cy(j) {
    return -(j + 0.5) * S;
  }
  function cz(k) {
    return L.Z0 + (k + 0.5) * S;
  }
  function ci(x) {
    return Math.floor((x - L.X0) / S);
  }
  function ck(z) {
    return Math.floor((z - L.Z0) / S);
  }
  function cj(y) {
    return Math.floor(-y / S);
  }

  // Plätze an der Oberfläche
  W.SELL = [-36, 0, -8];
  W.LIFT = [-29, 0, -32];
  W.under = 0; // 0 = draußen, 1 = tief unten

  // ------------------------------------------------------------------
  // Material: Tageslicht oben, Grubenlampe unten, Risse, Sicht auf die Figur
  // ------------------------------------------------------------------
  var U = null;
  function uniforms() {
    U = {
      uP: { value: new T.Vector3(0, 50, 0) },
      uCam: { value: new T.Vector3() }, // eigene Kamera-Stelle: im einfachen Material (Stufe 0) fehlt sie
      uCut: { value: 0 },
      uCutR: { value: 11 },
      uDark: { value: new T.Color(0x1a100a) },
      uLamp: { value: 1 },
      uT: { value: 0 },
      uCr: { value: crackTex() },
      uLa: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] },
    };
  }
  /** Risse: je dunkler der Strich, desto früher taucht er auf */
  function crackTex() {
    var c = doc.createElement("canvas");
    c.width = c.height = 256;
    var g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 256, 256);
    var r = 7;
    function rnd() {
      r = (r * 16807) % 2147483647;
      return r / 2147483647;
    }
    g.lineCap = "round";
    function line(x, y, a, n, w, v) {
      for (var i = 0; i < n; i++) {
        var nx = x + Math.cos(a) * 13;
        var ny = y + Math.sin(a) * 13;
        v += 16 + rnd() * 6;
        var s = Math.min(225, Math.round(v));
        g.strokeStyle = "rgb(" + s + "," + s + "," + s + ")";
        g.lineWidth = Math.max(1.6, w);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        if (rnd() < 0.36 && n - i > 2) line(nx, ny, a + (rnd() < 0.5 ? 0.9 : -0.9), n - i - 2, w * 0.7, v);
        x = nx;
        y = ny;
        a += (rnd() - 0.5) * 1.1;
        w *= 0.88;
      }
    }
    for (var q = 0; q < 7; q++) line(128, 128, (q / 7) * 6.283 + rnd() * 0.5, 10, 7, 10);
    var t = new T.CanvasTexture(c);
    t.minFilter = T.LinearFilter;
    return t;
  }

  /** o: { tex, glow, block } */
  function material(o) {
    var m = X.Q <= 0 ? new T.MeshLambertMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ vertexColors: true, roughness: o.rough === undefined ? 0.93 : o.rough, metalness: o.metal || 0 });
    m.onBeforeCompile = function (sh) {
      if (o.tex && IM.Tex && IM.Tex.on && X.Q > 0) {
        IM.Tex.patch(sh, { layer: IM.Tex.L[o.tex] });
        sh.vertexShader = sh.vertexShader.replace("vTp = position * 1.000;", "vTp = position + instanceMatrix[3].xyz;");
      }
      for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aD;\nuniform vec3 uP;\nuniform vec3 uCam;\nuniform float uCut;\nuniform float uCutR;\nflat varying vec2 vD;\nvarying vec3 vW;\nvarying vec3 vLo;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvD = aD; vLo = position; vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n" +
            "{ vec3 q0 = instanceMatrix[3].xyz - normalize(instanceMatrix[1].xyz) * 0.6; vec3 c0 = (floor((q0 - vec3(" + L.X0.toFixed(1) + ",0.0," + L.Z0.toFixed(1) + ")) / 4.0) + 0.5) * 4.0 + vec3(" + L.X0.toFixed(1) + ",0.0," + L.Z0.toFixed(1) + ");\n" +
            "if (uCut > 0.5 && c0.y > uP.y + 0.3) { vec3 a0 = uP + vec3(0.0, 2.6, 0.0) - uCam; float l0 = length(a0); a0 /= l0; vec3 q = c0 - uCam; float t0 = dot(q, a0); if (t0 < l0 - 1.2 && length(q - a0 * t0) < uCutR) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); } }"
        );
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uP;\nuniform vec3 uDark;\nuniform float uLamp;\nuniform float uT;\nuniform sampler2D uCr;\nuniform vec4 uLa[3];\nflat varying vec2 vD;\nvarying vec3 vW;\nvarying vec3 vLo;")
        .replace(
          "#include <output_fragment>",
          (o.block
            ? "if (vD.x > 0.01) { vec3 an = abs(vLo); vec2 cu = an.y > an.x && an.y > an.z ? vLo.xz : an.x > an.z ? vLo.zy : vLo.xy; float cr = texture2D(uCr, cu * 0.25 + 0.5).r; float ck = 1.0 - smoothstep(vD.x * 0.92 - 0.06, vD.x * 0.92 + 0.02, cr); outgoingLight *= 1.0 - 0.82 * ck; diffuseColor.rgb *= 1.0 - 0.82 * ck; }\n"
            : "") +
            "float dk = clamp((-vW.y - 0.6) / 10.0, 0.0, 1.0);\n" +
            "vec3 vp = -vViewPosition;\n" +
            "vec3 lv = (viewMatrix * vec4(uP + vec3(0.0, 5.0, 0.0), 1.0)).xyz - vp; float ld = length(lv); lv /= ld;\n" +
            "float li = (0.3 + 0.7 * max(0.0, dot(normal, lv))) * uLamp * 1.75 / (1.0 + ld * ld * 0.0062);\n" +
            "vec3 lit = vec3(1.0, 0.9, 0.74) * li;\n" +
            "for (int i = 0; i < 3; i++) { if (uLa[i].w > 0.0) { vec3 l2 = (viewMatrix * vec4(uLa[i].xyz, 1.0)).xyz - vp; float d2 = length(l2); lit += vec3(1.0, 0.68, 0.34) * (0.35 + 0.65 * max(0.0, dot(normal, l2 / d2))) * uLa[i].w / (1.0 + d2 * d2 * 0.03); } }\n" +
            "vec3 vv = normalize(vViewPosition);\n" +
            (o.gem ? "float sp = pow(max(0.0, dot(normal, normalize(lv + vv))), 24.0); lit += vec3(1.6) * sp * uLamp; float rim = pow(1.0 - max(0.0, dot(normal, vv)), 2.5); outgoingLight += diffuseColor.rgb * rim * 0.5; lit += vec3(0.5) * rim;\n" : "") +
            "vec3 un = diffuseColor.rgb * lit + uDark * 0.55;\n" +
            "un += diffuseColor.rgb * vD.y * (0.75 + 0.25 * sin(uT * 2.2 + vW.x * 0.7 + vW.y * 0.9 + vW.z * 0.5));\n" +
            (o.gem ? "outgoingLight += diffuseColor.rgb * 0.18;\n" : "") +
            "outgoingLight = mix(outgoingLight, un, dk);\n#include <output_fragment>"
        );
    };
    m.customProgramCacheKey = function () {
      return "grab" + JSON.stringify(o);
    };
    m.userData.shared = true;
    return m;
  }

  // ------------------------------------------------------------------
  // Geometrien
  // ------------------------------------------------------------------
  /** Würfel mit abgerundeten Kanten; top: Farbe der Oberseite (Gras) */
  function blockGeo(h, b, top) {
    var P = [], N = [], Co = [], I = [];
    var axes = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
    var id = {};
    axes.forEach(function (ax) {
      [-1, 1].forEach(function (s) {
        var base = P.length / 3;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
          var v = [0, 0, 0];
          v[ax[0]] = s * h;
          v[ax[1]] = q[0] * (h - b);
          v[ax[2]] = q[1] * (h - b);
          var n = [0, 0, 0];
          n[ax[0]] = s;
          id[ax[0] + "|" + [v[0] > 0, v[1] > 0, v[2] > 0].map(Number).join("")] = P.length / 3;
          P.push(v[0], v[1], v[2]);
          N.push(n[0], n[1], n[2]);
          var c = top && ax[0] === 1 && s > 0 ? top : [1, 1, 1];
          Co.push(c[0], c[1], c[2]);
        });
        if (s > 0) I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else I.push(base, base + 2, base + 1, base, base + 3, base + 2);
      });
    });
    function tri(a, c, d) {
      // Umlaufsinn nach außen
      var ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      var ux = P[c * 3] - ax, uy = P[c * 3 + 1] - ay, uz = P[c * 3 + 2] - az;
      var wx = P[d * 3] - ax, wy = P[d * 3 + 1] - ay, wz = P[d * 3 + 2] - az;
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      if (nx * ax + ny * ay + nz * az < 0) I.push(a, d, c);
      else I.push(a, c, d);
    }
    function vid(axis, sx, sy, sz) {
      return id[axis + "|" + (sx > 0 ? 1 : 0) + (sy > 0 ? 1 : 0) + (sz > 0 ? 1 : 0)];
    }
    [-1, 1].forEach(function (a) {
      [-1, 1].forEach(function (c) {
        // Kanten entlang z, x, y
        var e = [
          [vid(0, a, c, -1), vid(0, a, c, 1), vid(1, a, c, 1), vid(1, a, c, -1)],
          [vid(1, -1, a, c), vid(1, 1, a, c), vid(2, 1, a, c), vid(2, -1, a, c)],
          [vid(0, a, -1, c), vid(0, a, 1, c), vid(2, a, 1, c), vid(2, a, -1, c)],
        ];
        e.forEach(function (q) {
          tri(q[0], q[1], q[2]);
          tri(q[0], q[2], q[3]);
        });
        [-1, 1].forEach(function (d) {
          tri(vid(0, a, c, d), vid(1, a, c, d), vid(2, a, c, d));
        });
      });
    });
    return geo(P, N, Co, I);
  }
  function geo(P, N, Co, I) {
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(N, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(Co, 3));
    if (I) g.setIndex(I);
    return g;
  }
  /** Teile zusammenlegen: [{ g, m, c }] ohne Index, flache Flächen */
  function merge(list, smooth) {
    var P = [], N = [], Co = [];
    list.forEach(function (e) {
      var g = e.g.index ? e.g.toNonIndexed() : e.g.clone();
      g.applyMatrix4(e.m);
      if (!smooth && !e.s) g.computeVertexNormals();
      var p = g.attributes.position.array;
      var n = g.attributes.normal.array;
      var c = e.c || [1, 1, 1];
      for (var i = 0; i < p.length; i += 3) {
        P.push(p[i], p[i + 1], p[i + 2]);
        N.push(n[i], n[i + 1], n[i + 2]);
        Co.push(c[0], c[1], c[2]);
      }
    });
    return geo(P, N, Co);
  }
  function mat4(x, y, z, sx, sy, sz, rx, ry, rz) {
    var o = new T.Object3D();
    o.position.set(x, y, z);
    o.rotation.set(rx || 0, ry || 0, rz || 0);
    o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
    o.updateMatrix();
    return o.matrix;
  }
  // Schmuck auf einer Blockseite: Fläche bei y = 0, nach oben (y) schaut er heraus
  var DECO = {
    ore: function () {
      var g = new T.IcosahedronGeometry(1, 0);
      return merge([[-0.75, -0.65, 0.72], [0.7, -0.85, 0.5], [0.85, 0.55, 0.78], [-0.55, 0.85, 0.58], [0.02, 0.02, 0.44], [-1.3, 0.25, 0.36], [0.2, 1.3, 0.34]].map(function (q, i) {
        return { g: g, m: mat4(q[0], 0.02, q[1], q[2], q[2] * 0.62, q[2] * 0.9, i * 1.3, i * 2.1, i * 0.7), c: i % 3 === 1 ? [0.82, 0.82, 0.82] : i % 3 ? [1.12, 1.12, 1.12] : [1, 1, 1] };
      }));
    },
    gem: function () {
      var body = new T.CylinderGeometry(0.36, 0.42, 1, 6, 1, true);
      body.translate(0, 0.5, 0);
      var tip = new T.ConeGeometry(0.36, 0.5, 6, 1, true);
      tip.translate(0, 1.25, 0);
      var out = [];
      [[0, 0, 1.25, 0, 0], [-0.65, 0.35, 0.9, 0.25, 0.4], [0.62, 0.42, 1, 0.3, -0.4], [0.35, -0.7, 0.78, -0.45, -0.25], [-0.55, -0.6, 0.72, -0.4, 0.4], [1.15, -0.3, 0.52, -0.1, -0.7], [-1.2, -0.15, 0.5, 0, 0.7]].forEach(function (q, i) {
        var m = mat4(q[0], -0.15, q[1], q[2], q[2] * 1.05, q[2], q[3], i, q[4]);
        var c = i % 2 ? [0.85, 0.85, 0.85] : [1.1, 1.1, 1.1];
        out.push({ g: body, m: m, c: c }, { g: tip, m: m, c: [1.35, 1.35, 1.35] });
      });
      return merge(out);
    },
    fossil: function () {
      // versteinerte Schnecke: eine Spirale aus Rippen
      var g = new T.SphereGeometry(1, 6, 5);
      var out = [];
      for (var i = 0; i < 17; i++) {
        var a = i * 0.55;
        var r = 0.12 + i * 0.075;
        var s = 0.17 + i * 0.019;
        out.push({ g: g, m: mat4(Math.cos(a) * r, 0.05, Math.sin(a) * r, s, s * 0.8, s), c: i % 2 ? [0.78, 0.72, 0.6] : [1, 0.96, 0.84] });
      }
      return merge(out, true);
    },
    helmet: function () {
      // hier steckt jemand fest: Helm mit Lampe und winkende Hand
      var y = [1, 0.62, 0.05];
      var g = new T.SphereGeometry(1, 12, 6, 0, 6.283, 0, 1.57);
      return merge(
        [
          { g: g, m: mat4(0, -0.05, 0, 0.95, 1.05, 0.95), c: y },
          { g: new T.CylinderGeometry(1.18, 1.18, 0.16, 14), m: mat4(0, 0.02, 0, 1), c: [0.85, 0.48, 0.02] },
          { g: new T.CylinderGeometry(0.3, 0.3, 0.25, 8), m: mat4(0, 0.6, 0.78, 1, 1, 1, 1.2), c: [1.6, 1.6, 1.2] },
          { g: new T.SphereGeometry(0.36, 8, 6), m: mat4(1.35, 0.35, 0.5, 1, 1.2, 0.8), c: [0.94, 0.66, 0.48] },
          { g: new T.CylinderGeometry(0.2, 0.22, 0.7, 7), m: mat4(1.35, 0, 0.5, 1), c: [0.1, 0.25, 0.7] },
        ],
        true
      );
    },
    luck: function () {
      // Glücksblock: dicker Stern
      var sh = new T.Shape();
      for (var i = 0; i < 10; i++) {
        var a = (i / 10) * 6.283 + Math.PI / 2;
        var r = i % 2 ? 0.68 : 1.42;
        sh[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
      }
      var g = new T.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 });
      return merge([{ g: g, m: mat4(0, 0, 0, 1, 1, 1, -Math.PI / 2), c: [1, 0.74, 0.08] }]);
    },
  };
  function tntGeo() {
    var out = [{ g: new T.CylinderGeometry(1.75, 1.75, 3.7, 14), m: mat4(0, -0.1, 0, 1), c: [0.78, 0.05, 0.04], s: 1 }];
    [-1.4, 0, 1.4].forEach(function (y) {
      out.push({ g: new T.CylinderGeometry(1.84, 1.84, 0.34, 14), m: mat4(0, y - 0.1, 0, 1), c: [0.12, 0.09, 0.08], s: 1 });
    });
    out.push({ g: new T.CylinderGeometry(0.1, 0.1, 0.7, 6), m: mat4(0.3, 1.95, 0, 1, 1, 1, 0, 0, -0.4), c: [0.9, 0.8, 0.6], s: 1 });
    out.push({ g: new T.IcosahedronGeometry(0.24, 0), m: mat4(0.45, 2.28, 0, 1), c: [3, 1.6, 0.3], s: 1 });
    return merge(out);
  }

  // ------------------------------------------------------------------
  // Instanz-Listen
  // ------------------------------------------------------------------
  var M = {}; // Name -> { mesh, n, max, aD }
  function pool(name, g, mat, max) {
    var a = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute("aD", a);
    var m = new T.InstancedMesh(g, mat, max);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    m.instanceColor.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = X.Q >= 1;
    m.count = 0;
    group.add(m);
    M[name] = { mesh: m, n: 0, max: max, aD: a };
  }
  // Drehung: y zeigt aus der Blockseite heraus. Spalten der Matrix je Richtung
  var DIRS = [
    { d: [0, -1, 0], u: [0, 1, 0], r: [1, 0, 0], f: [0, 0, 1] }, // oben (Reihe j-1)
    { d: [0, 1, 0], u: [0, -1, 0], r: [1, 0, 0], f: [0, 0, -1] },
    { d: [1, 0, 0], u: [1, 0, 0], r: [0, -1, 0], f: [0, 0, 1] },
    { d: [-1, 0, 0], u: [-1, 0, 0], r: [0, 1, 0], f: [0, 0, 1] },
    { d: [0, 0, 1], u: [0, 0, 1], r: [1, 0, 0], f: [0, -1, 0] },
    { d: [0, 0, -1], u: [0, 0, -1], r: [1, 0, 0], f: [0, 1, 0] },
  ];
  var where = {}; // Zelle -> [[Pool, Nummer], ...] (zum Wackeln beim Schlag)
  function put(name, cell, x, y, z, dir, s, col, br, glow) {
    var p = M[name];
    if (p.n >= p.max) return;
    var i = p.n++;
    var a = p.mesh.instanceMatrix.array;
    var o = i * 16;
    var u = dir ? dir.u : [0, 1, 0];
    var r = dir ? dir.r : [1, 0, 0];
    var f = dir ? dir.f : [0, 0, 1];
    a[o] = r[0] * s; a[o + 1] = r[1] * s; a[o + 2] = r[2] * s; a[o + 3] = 0;
    a[o + 4] = u[0] * s; a[o + 5] = u[1] * s; a[o + 6] = u[2] * s; a[o + 7] = 0;
    a[o + 8] = f[0] * s; a[o + 9] = f[1] * s; a[o + 10] = f[2] * s; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    var c = p.mesh.instanceColor.array;
    c[i * 3] = col.r * br; c[i * 3 + 1] = col.g * br; c[i * 3 + 2] = col.b * br;
    p.aD.array[i * 2] = 1 - (D.damage[cell] === undefined ? 1 : D.damage[cell]);
    p.aD.array[i * 2 + 1] = glow || 0;
    (where[cell] || (where[cell] = [])).push([p, i]);
  }

  var COL = null; // vorbereitete Farben
  function colors() {
    var white = new T.Color(1, 1, 1);
    COL = {
      white: white,
      warm: new T.Color(0xfff2e0),
      warm2: new T.Color(0x9a8674),
      bed: new T.Color(0x57535e),
      layer: D.LAYERS.map(function (l) {
        return {
          rock: l.rock.map(function (h) {
            return new T.Color(h);
          }),
          ore: l.ores.map(function (o) {
            return new T.Color(o.Color);
          }),
          dark: new T.Color(l.dark),
        };
      }),
    };
  }
  var OPEN = null; // Set: feste Blöcke, die an Luft grenzen
  function air(i, j, k) {
    return j < 0 ? true : i >= 0 && k >= 0 && i < L.NI && k < L.NK && j < L.NJ && D.cells[D.idx(i, j, k)] === 0;
  }
  function look(n) {
    if (D.cells[n] === 0) {
      OPEN.delete(n);
      return;
    }
    var c = D.ijk(n);
    // Rand ganz oben liegt unter der Wiese
    var on = false;
    for (var q = 0; q < 6 && !on; q++) {
      var d = DIRS[q].d;
      if (q === 0 && c[1] === 0 && (c[0] < L.I0 || c[0] > L.I1 || c[2] < L.K0 || c[2] > L.K1)) continue;
      on = air(c[0] + d[0], c[1] + d[1], c[2] + d[2]);
    }
    if (on) OPEN.add(n);
    else OPEN.delete(n);
  }
  function scan() {
    OPEN = new Set();
    for (var n = 0; n < D.cells.length; n++) look(n);
    dirty = true;
  }
  var dirty = true;
  var rowNow = -99;
  D.changed = function (n) {
    if (!OPEN) return;
    var c = D.ijk(n);
    look(n);
    DIRS.forEach(function (q) {
      var i = c[0] + q.d[0], j = c[1] + q.d[1], k = c[2] + q.d[2];
      if (i >= 0 && j >= 0 && k >= 0 && i < L.NI && j < L.NJ && k < L.NK) look(D.idx(i, j, k));
    });
    dirty = true;
  };
  W.rescan = scan;

  var chests = [];
  function rebuild() {
    dirty = false;
    where = {};
    var nm, k;
    for (nm in M) M[nm].n = 0;
    var lo = rowNow - 8;
    var hi = rowNow + 9;
    var useChest = 0;
    OPEN.forEach(function (n) {
      var c = D.ijk(n);
      var j = c[1];
      if (j < lo || j > hi) return;
      var t = D.cells[n];
      var h = D.hash(c[0], j, c[2], 3);
      // am Übergang mischen sich die Schichten
      var l = D.layerOf(j + (h > 0.7 ? 1 : 0) + (h > 0.9 ? 1 : 0));
      var real = D.layerOf(j);
      var LY = D.LAYERS[l];
      var x = cx(c[0]), y = cy(j), z = cz(c[2]);
      if (t === TY.CHEST) {
        var ch = chests[useChest] || (chests[useChest] = makeChest());
        useChest++;
        ch.position.set(x, y - S / 2, z);
        ch.visible = true;
        ch.userData.cell = n;
        return;
      }
      if (t === TY.TNT) {
        put("tnt", n, x, y, z, null, 1, COL.white, 1, 0.25);
        return;
      }
      if (t === TY.BED) put("fels", n, x, y, z, null, 1, COL.bed, 0.8 + h * 0.35, 0);
      else {
        var top = j === 0;
        put(top ? "gras" : LY.tex, n, x, y, z, null, 1, top ? COL.white : COL.layer[l].rock[h > 0.5 ? 1 : 0], (top ? 0.94 : 0.86) + ((h * 7) % 1) * (top ? 0.1 : 0.26), 0);
      }
      if (t < TY.A || t > TY.LUCK) return;
      var o = t <= TY.C ? D.LAYERS[real].ores[t - TY.A] : null;
      var deco = o ? o.Kind : t === TY.FOSSIL ? "fossil" : t === TY.HELPER ? "helmet" : "luck";
      var col = o ? COL.layer[real].ore[t - TY.A] : COL.white;
      var gl = o ? (D.LAYERS[real].glow || 0) * 0.6 + (t === TY.C ? 0.35 : t === TY.B ? 0.1 : 0.03) : 0.25;
      for (var q = 0; q < 6; q++) {
        var d = DIRS[q];
        if (!air(c[0] + d.d[0], j + d.d[1], c[2] + d.d[2])) continue;
        var s = o ? 0.86 + ((h * 13 + q * 0.37) % 1) * 0.3 : 1.05;
        put(deco, n, x + d.u[0] * 1.98, y + d.u[1] * 1.98, z + d.u[2] * 1.98, d, s, col, 1, gl);
      }
    });
    for (k = useChest; k < chests.length; k++) chests[k].visible = false;
    for (nm in M) flush(M[nm]);
    if (shake) wobble(0);
  }
  function flush(p) {
    p.mesh.count = p.n;
    p.mesh.visible = p.n > 0;
    if (!p.n) return;
    p.mesh.instanceMatrix.needsUpdate = true;
    p.mesh.instanceColor.needsUpdate = true;
    p.aD.needsUpdate = true;
  }
  /**
   * Kulisse aus echten Blöcken für den Film (eigene Kopien, das Feld bleibt, wie es ist).
   * cells: [{ x, y, z, l: Schicht, t: 0|1|2 Erz | "gras" | "fossil" | "helmet" | "luck" | "tnt", f: [Seiten 0-5] }]
   */
  W.set = function (cells) {
    var g = new T.Group();
    var by = {};
    var spots = cells.map(function () {
      return [];
    });
    function add(name, n, m, col, br, glow) {
      (by[name] || (by[name] = [])).push({ n: n, m: m, r: col.r * br, g: col.g * br, b: col.b * br, glow: glow });
    }
    cells.forEach(function (c, n) {
      var LY = D.LAYERS[c.l || 0];
      var h = Math.abs(Math.sin(c.x * 12.9 + c.y * 78.2 + c.z * 37.7) * 43758.5) % 1;
      if (c.t === "tnt") return add("tnt", n, mat4(c.x, c.y, c.z, 1), COL.white, 1, 0.2);
      var gr = c.t === "gras";
      add(gr ? "gras" : LY.tex, n, mat4(c.x, c.y, c.z, 1), gr ? COL.white : COL.layer[c.l || 0].rock[h > 0.5 ? 1 : 0], (gr ? 0.94 : 0.9) + h * 0.2, 0);
      if (c.t === undefined || gr) return;
      var o = typeof c.t === "number" ? LY.ores[c.t] : null;
      (c.f || [4]).forEach(function (q) {
        var d = DIRS[q];
        var m = new T.Matrix4();
        var k = o ? 0.95 + h * 0.15 : 1.05;
        m.set(d.r[0] * k, d.u[0] * k, d.f[0] * k, c.x + d.u[0] * 1.98, d.r[1] * k, d.u[1] * k, d.f[1] * k, c.y + d.u[1] * 1.98, d.r[2] * k, d.u[2] * k, d.f[2] * k, c.z + d.u[2] * 1.98, 0, 0, 0, 1);
        add(o ? o.Kind : c.t, n, m, o ? COL.layer[c.l || 0].ore[c.t] : COL.white, 1, 0.3);
      });
    });
    for (var name in by) {
      var list = by[name];
      var geo2 = M[name].mesh.geometry.clone();
      var aD = new T.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
      geo2.setAttribute("aD", aD);
      var im = new T.InstancedMesh(geo2, M[name].mesh.material, list.length);
      im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
      im.frustumCulled = false;
      im.castShadow = im.receiveShadow = X.Q >= 1;
      im.userData.disposable = true;
      list.forEach(function (e, i) {
        im.setMatrixAt(i, e.m);
        im.instanceColor.setXYZ(i, e.r, e.g, e.b);
        aD.setXY(i, 0, e.glow);
        spots[e.n].push({ im: im, i: i, m: e.m, aD: aD });
      });
      g.add(im);
    }
    var sh = [];
    var tmp = new T.Matrix4();
    function setAll(n, fn) {
      spots[n].forEach(function (q) {
        tmp.copy(q.m);
        fn(tmp.elements, q);
        q.im.setMatrixAt(q.i, tmp);
        q.im.instanceMatrix.needsUpdate = true;
      });
    }
    return {
      g: g,
      cells: cells,
      /** Risse (0-1) und kurzes Wackeln */
      hit: function (n, crack) {
        spots[n].forEach(function (q) {
          q.aD.setX(q.i, crack);
          q.aD.needsUpdate = true;
        });
        sh.push({ n: n, t: 0 });
      },
      kill: function (n) {
        cells[n].gone = true;
        setAll(n, function (e) {
          for (var i = 0; i < 12; i++) e[i] = 0;
        });
      },
      tick: function (dt) {
        for (var i = sh.length - 1; i >= 0; i--) {
          var w = sh[i];
          w.t += dt;
          var k = Math.max(0, 1 - w.t / 0.2);
          if (!cells[w.n].gone)
            setAll(w.n, function (e) {
              e[12] += Math.sin(w.t * 80) * 0.14 * k;
              e[14] -= 0.2 * k;
            });
          if (k <= 0) sh.splice(i, 1);
        }
      },
    };
  };
  function makeChest() {
    var g = new T.Group();
    var m = Pl.model("chestWood");
    m.scale.setScalar(0.78);
    g.add(m);
    var lid = Pl.model("lidWood");
    if (lid) {
      lid.scale.setScalar(0.78);
      var lp = IM.Models.chestLid;
      lid.position.set(0, lp ? lp[1] * 0.78 : 1.55, lp ? lp[2] * 0.78 : -1.05);
      g.add(lid);
    }
    group.add(g);
    return g;
  }

  // ------------------------------------------------------------------
  // Wackeln beim Schlag
  // ------------------------------------------------------------------
  var shake = null; // { n, t, dx, dy, dz }
  function wobble(dt) {
    if (!shake) return;
    shake.t += dt;
    var k = Math.max(0, 1 - shake.t / 0.16);
    var list = where[shake.n];
    var c = D.ijk(shake.n);
    if (list) {
      var bx = cx(c[0]), by = cy(c[1]), bz = cz(c[2]);
      var s = 1 - 0.07 * Math.sin(k * 3.1416);
      list.forEach(function (e) {
        var a = e[0].mesh.instanceMatrix.array;
        var o = e[1] * 16;
        if (!e[2]) e[2] = [a[o + 12], a[o + 13], a[o + 14]];
        var w = Math.sin(shake.t * 90) * 0.1 * k;
        a[o + 12] = bx + (e[2][0] - bx) * s + shake.dx * 0.16 * k + w;
        a[o + 13] = by + (e[2][1] - by) * s + shake.dy * 0.16 * k;
        a[o + 14] = bz + (e[2][2] - bz) * s + shake.dz * 0.16 * k - w;
        e[0].mesh.instanceMatrix.needsUpdate = true;
        e[0].aD.array[e[1] * 2] = 1 - (D.damage[shake.n] === undefined ? 1 : D.damage[shake.n]);
        e[0].aD.needsUpdate = true;
      });
    }
    if (k <= 0) shake = null;
  }

  // ------------------------------------------------------------------
  // Zusammenstoßen und Boden (world3d.js fragt hier nach)
  // ------------------------------------------------------------------
  var boxes = [];
  function box(n) {
    return boxes[n] || (boxes[n] = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, mv: false, noRay: false, cell: 0 });
  }
  var NONE = [];
  /** feste Blöcke, die eine Figur an (x, y, z) berührt */
  W.near = function (x, y, z) {
    if (y > 0.5 || x < L.X0 - 2 || x > L.X0 + L.NI * S + 2 || z < L.Z0 - 2 || z > L.Z0 + L.NK * S + 2) return NONE;
    var i0 = ci(x - 1.1), i1 = ci(x + 1.1), k0 = ck(z - 1.1), k1 = ck(z + 1.1);
    var j0 = Math.max(0, cj(y + 5.4)), j1 = cj(y - 0.2);
    var out = [];
    for (var j = j0; j <= j1; j++)
      for (var k = k0; k <= k1; k++)
        for (var i = i0; i <= i1; i++) {
          if (D.cell(i, j, k) === 0) continue;
          // unter der Wiese neben dem Feld ist das Gelände zuständig
          var b = box(out.length);
          b.x0 = L.X0 + i * S;
          b.x1 = b.x0 + S;
          b.z0 = L.Z0 + k * S;
          b.z1 = b.z0 + S;
          b.y1 = -j * S;
          b.y0 = b.y1 - S;
          out.push(b);
        }
    return out;
  };
  /** Oberkante des Bodens unter (x, y, z) oder null */
  W.floor = function (x, y, z) {
    if (!D.inField(x, z, 16) || x < L.X0 || x > L.x1 || z < L.z0 || z > L.z1) return null;
    var i = ci(x), k = ck(z);
    if ((i < L.I0 || i > L.I1) && y > -2) return null;
    for (var j = Math.max(0, cj(y + 0.2)); j < L.NJ; j++) if (D.cell(i, j, k) !== 0) return -j * S;
    return null;
  };
  function cutAway(x, y, z, o) {
    var P = X.player.p;
    if (U.uCut.value < 0.5 || y <= P.y + 0.3) return false;
    var ax = P.x - o.x, ay = P.y + 2.6 - o.y, az = P.z - o.z;
    var l = Math.sqrt(ax * ax + ay * ay + az * az);
    ax /= l; ay /= l; az /= l;
    var qx = x - o.x, qy = y - o.y, qz = z - o.z;
    var t = qx * ax + qy * ay + qz * az;
    if (t >= l - 1.2) return false;
    qx -= ax * t; qy -= ay * t; qz -= az * t;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) < U.uCutR.value;
  }
  /** Strahl durchs Feld: erster sichtbarer Block -> { n, t } */
  W.ray = function (o, d, tmax) {
    var t = 0;
    // bis zur Oberkante vorspulen
    if (o.y > 0) {
      if (d.y >= -1e-4) return null;
      t = -o.y / d.y + 0.001;
    }
    for (var s = 0; s < 400 && t < tmax; s++) {
      var x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      var i = ci(x), j = cj(y), k = ck(z);
      if (j >= 0 && i >= 0 && k >= 0 && i < L.NI && k < L.NK && j < L.NJ) {
        var n = D.idx(i, j, k);
        if (D.cells[n] !== 0 && OPEN.has(n) && !cutAway(cx(i), cy(j), cz(k), o)) return { n: n, t: t };
      }
      var tx = d.x > 0 ? (L.X0 + (i + 1) * S - x) / d.x : d.x < 0 ? (L.X0 + i * S - x) / d.x : 1e9;
      var ty = d.y > 0 ? (-j * S - y) / d.y : d.y < 0 ? (-(j + 1) * S - y) / d.y : 1e9;
      var tz = d.z > 0 ? (L.Z0 + (k + 1) * S - z) / d.z : d.z < 0 ? (L.Z0 + k * S - z) / d.z : 1e9;
      t += Math.max(0.002, Math.min(tx, ty, tz) + 0.002);
    }
    return null;
  };

  // ------------------------------------------------------------------
  // Graben
  // ------------------------------------------------------------------
  var hold = false; // ⛏️-Knopf oder Taste F
  var mouse = null; // { x, y } gedrückte Maustaste
  var tap = null; // angetippter Block
  var sw = { p: 0, on: false, n: -1, done: true };
  var rest = 0;
  W.hold = function (on) {
    hold = !!on;
    if (on) tap = null;
  };
  W.active = function () {
    return sw.on;
  };
  function allowed() {
    return X && G.data && !Pl.busy() && !(Pl.mode() && Pl.mode().id !== "grab") && !(IM.Zones && IM.Zones.cur) && !IM.World.cine && !(IM.Party && IM.Party.here) && !(IM.Brawl && IM.Brawl.locked());
  }
  /** Ist die Figur im oder direkt am Feld? */
  W.here = function () {
    if (!X || (IM.Zones && IM.Zones.cur)) return false;
    var P = X.player.p;
    return P.y < -1 || (P.y < 9 && D.inField(P.x, P.z, 3));
  };
  function reachable(n) {
    var c = D.ijk(n);
    var P = X.player.p;
    var dx = Math.max(0, Math.abs(cx(c[0]) - P.x) - 2);
    var dz = Math.max(0, Math.abs(cz(c[2]) - P.z) - 2);
    var y = cy(c[1]);
    var dy = Math.max(0, y - 2 - (P.y + 5.2), P.y - (y + 2));
    return dx * dx + dy * dy + dz * dz < 5.4 * 5.4;
  }
  function good(n) {
    var t = D.cells[n];
    return n >= 0 && t !== 0 && t !== TY.BED;
  }
  function cellOr(i, j, k) {
    return j >= 0 && i >= 0 && k >= 0 && i < L.NI && k < L.NK && j < L.NJ ? D.idx(i, j, k) : -1;
  }
  /** Welcher Block ist dran, wenn man den Knopf hält? Laufen = nach vorn, Stehen = nach unten */
  function auto() {
    var P = X.player.p;
    var mv = IM.World.readMove();
    var len = Math.hypot(mv.f, mv.s);
    var i = ci(P.x), k = ck(P.z);
    var jf = cj(P.y + 0.5); // Reihe der Füße
    var n, a, b, q, best, bd;
    if (len > 0.3) {
      var yaw = X.cam.yaw;
      var dx = -Math.sin(yaw) * mv.f + Math.cos(yaw) * mv.s;
      var dz = -Math.cos(yaw) * mv.f - Math.sin(yaw) * mv.s;
      var ax = Math.abs(dx) > Math.abs(dz);
      var i2 = ci(P.x + (ax ? Math.sign(dx) * 3.2 : 0));
      var k2 = ck(P.z + (ax ? 0 : Math.sign(dz) * 3.2));
      if (i2 !== i || k2 !== k) {
        n = cellOr(i2, jf - 1, k2);
        if (good(n)) return n;
        n = cellOr(i2, jf, k2);
        if (good(n)) return n;
        if (jf < 0) {
          n = cellOr(i2, 0, k2);
          if (good(n)) return n;
        }
      }
      // mit dem Kopf unter der Decke hängen? Platz zum Hüpfen schaffen
      n = cellOr(i, jf - 2, k);
      if (good(n) && good(cellOr(i2, jf, k2))) return n;
      return -1;
    }
    n = cellOr(i, jf + 1, k);
    if (good(n)) return n;
    if (n >= 0 && D.cells[n] === 0) {
      // steht auf einer Kante: Block suchen, der trägt
      best = -1;
      bd = 9;
      for (a = -1; a <= 1; a++)
        for (b = -1; b <= 1; b++) {
          n = cellOr(i + a, jf + 1, k + b);
          if (!good(n)) continue;
          q = Math.hypot(cx(i + a) - P.x, cz(k + b) - P.z);
          if (q < bd) {
            bd = q;
            best = n;
          }
        }
      if (bd < 3.6) return best;
    }
    // Boden ist zu hart (Aufzug): nächster Block ringsum
    best = -1;
    bd = 1e9;
    for (a = -2; a <= 2; a++)
      for (b = -2; b <= 2; b++)
        for (var e = 0; e < 2; e++) {
          n = cellOr(i + a, jf - e, k + b);
          if (n < 0 || !good(n) || !OPEN.has(n) || !reachable(n)) continue;
          q = Math.hypot(cx(i + a) - P.x, cz(k + b) - P.z) + e * 0.5;
          if (q < bd) {
            bd = q;
            best = n;
          }
        }
    return best;
  }
  function pointed(x, y) {
    var r = IM.World.rayAt(x, y);
    if (!r) return -1;
    var h = W.ray(r.o, r.d, 90);
    return h ? h.n : -1;
  }
  /** Antippen eines Blocks; true = gehört uns */
  W.tapAt = function (x, y) {
    if (!allowed() || !W.here()) return false;
    var n = pointed(x, y);
    if (n < 0 || !good(n) || !reachable(n)) return false;
    tap = n;
    return true;
  };
  W.mouse = function (x, y, on) {
    if (!on) {
      mouse = null;
      return false;
    }
    if (!allowed() || !W.here()) return false;
    var n = pointed(x, y);
    if (n < 0 || !good(n) || !reachable(n)) return false;
    mouse = { x: x, y: y };
    return true;
  };
  W.mouseMove = function (x, y) {
    if (mouse) {
      mouse.x = x;
      mouse.y = y;
    }
  };
  W.mouseOn = function () {
    return !!mouse;
  };

  function target() {
    if (!allowed()) return -1;
    if (mouse) {
      var n = pointed(mouse.x, mouse.y);
      return n >= 0 && good(n) && reachable(n) ? n : -1;
    }
    if (tap !== null) {
      if (good(tap) && reachable(tap)) return tap;
      tap = null;
    }
    return hold && W.here() ? auto() : -1;
  }
  function foe() {
    return IM.Brawl && IM.Brawl.near(7.5);
  }

  var fullSaid = 0;
  function step(dt) {
    var P = X.player;
    if (sw.on) {
      sw.p += dt * D.speed();
      if (!sw.done && sw.p >= 0.38) {
        sw.done = true;
        strike(sw.n);
      }
      if (sw.p >= 1) sw.on = false;
    }
    if (!sw.on) {
      if (hold && foe() && allowed()) {
        IM.Brawl.punch();
        return;
      }
      var n = target();
      W.aim = n;
      if (n >= 0) {
        if (Pl.mounted && Pl.mounted()) Pl.dismount(true);
        sw.on = true;
        sw.done = false;
        sw.p = sw.p >= 1 && rest < 0.1 ? sw.p - 1 : 0;
        sw.n = n;
        rest = 0;
      } else {
        sw.p = 0;
        rest += dt;
      }
    }
    if (sw.on && sw.n >= 0) {
      var c = D.ijk(sw.n);
      var dx = cx(c[0]) - P.p.x, dz = cz(c[2]) - P.p.z;
      if (Math.hypot(dx, dz) > 1.6) {
        var a = Math.atan2(dx, dz) - P.face;
        P.face += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 14);
      } else if (P.onGround && hold && !mouse && tap === null) {
        // beim Graben nach unten in die Mitte rücken, damit man sauber fällt
        P.p.x += clamp(dx, -7 * dt, 7 * dt);
        P.p.z += clamp(dz, -7 * dt, 7 * dt);
      }
    }
  }

  function pop(x, y, z, text, cls) {
    if (IM.Brawl && IM.Brawl.pop) IM.Brawl.pop(x, y, z, text, cls);
  }
  function chips(n, x, y, z, col, sp, up) {
    IM.World.emit("chip", x, y, z, n, { color: col, speed: sp || 6, up: up || 7, life: 0.7, size: 0.5, gravity: 26, spread: 2 });
  }
  function rockHex(row) {
    return D.LAYERS[D.layerOf(row)].rock[0];
  }
  function strike(n) {
    var t = D.cells[n];
    if (t === 0) return;
    var c = D.ijk(n);
    var x = cx(c[0]), y = cy(c[1]), z = cz(c[2]);
    var P = X.player.p;
    var r = D.hit(n);
    if (!r) return;
    if (r.full) {
      tap = null;
      if (clock - fullSaid > 5) {
        fullSaid = clock;
        IM.UI.toast("🎒 Rucksack voll! Tippe auf „Nach oben“ und verkaufe.", "gold");
        sfx("sad", 0.35);
      }
      return;
    }
    // Trefferpunkt: die Blockseite zur Figur hin
    var hx = x - clamp(x - P.x, -2, 2), hy = y - clamp(y - (P.y + 3), -2, 2), hz = z - clamp(z - P.z, -2, 2);
    var isOre = t >= TY.A && t <= TY.C;
    var col = isOre ? D.LAYERS[D.layerOf(c[1])].ores[t - TY.A].Color : rockHex(c[1]);
    if (!r.broke) {
      shake = { n: n, t: 0, dx: Math.sign(x - P.x) * (Math.abs(x - P.x) > 2 ? 1 : 0), dy: y < P.y ? -1 : 0, dz: Math.sign(z - P.z) * (Math.abs(z - P.z) > 2 ? 1 : 0) };
      chips(4, hx, hy, hz, [col, rockHex(c[1])], 5, 5);
      sfx(isOre ? "hackErz" : c[1] < 14 ? "hackErde" : "hack", 0.5);
      buzz(8);
      X.cam.shake = Math.max(X.cam.shake || 0, 0.12);
      return;
    }
    broken(r, x, y, z, true);
    if (tap === n) tap = null;
  }
  var RARE = ["", "good", "epic"];
  function broken(r, x, y, z, own) {
    var l = D.LAYERS[r.layer];
    var o = r.ore !== undefined ? D.ore(r.ore) : null;
    var col = o ? o.Color : r.type === TY.LUCK || r.type === TY.CHEST ? 0xffc83a : rockHex(r.row);
    chips(own ? 13 : 6, x, y, z, [col, rockHex(r.row)], 8, 9);
    if (own) {
      sfx("bricht", 0.6);
      buzz(18);
      X.cam.shake = Math.max(X.cam.shake || 0, 0.2);
    }
    if (o && !r.full) {
      var q = r.ore % 3;
      pop(x, y + 1.6, z, "+" + r.count + " " + o.Icon + (q || r.fresh ? " " + o.Name : ""), "ore" + q + " " + RARE[q]);
      if (own) sfx(q === 2 ? "sparkle" : "pling", q === 2 ? 0.8 : 0.3 + q * 0.12);
      if (q === 2) {
        IM.World.emit("spark", x, y, z, 26, { color: [o.Color, 0xffffff], speed: 9, up: 9, life: 0.9, size: 0.5, gravity: 10, bright: 1.4 });
        if (V && V.flare) V.flare(x, y, z, 6, { color: o.Color, life: 0.3 });
      }
      if (r.fresh) IM.UI.news("🆕 " + o.Icon + " " + o.Name + " entdeckt!", "gold");
    } else if (r.type === TY.FOSSIL) {
      IM.World.emit("spark", x, y, z, 30, { color: [0xfff0c8, 0xffffff], speed: 9, up: 10, life: 1, size: 0.5, gravity: 10 });
      sfx("fanfare", 0.6);
      if (r.fresh) IM.UI.banner(l.fossil[1] + " " + l.fossil[0] + "!", "Ein neues Fossil für deine Sammlung · +" + F.money(r.cash));
      else pop(x, y + 2, z, l.fossil[1] + " +" + F.money(r.cash), "gold");
    } else if (r.cash) {
      pop(x, y + 2, z, (r.type === TY.CHEST ? "🎁" : "⭐") + " +" + F.money(r.cash) + (r.gems ? " +1 💎" : ""), "gold");
      IM.World.emit("coin", x, y, z, 22, { speed: 8, up: 13, life: 1.1, size: 0.55, gravity: 26 });
      sfx("coins", 0.7);
    }
    if (r.set) root.setTimeout(function () {
      IM.UI.popup('<div class="popup" style="--rc:var(--gold)"><h2>📖 Sammlung komplett!</h2><div class="face">' + l.Icon + "</div><p>Du hast alle Funde aus der <b>" + l.Name + "</b>.</p><div class=\"big-number\">+5 % Verkaufspreis</div><div class=\"btns\">" + IM.UI.h.btn("btn-green btn-big", "Super!", "popupClose") + "</div></div>", { sound: "rebirth" });
      IM.UI.confetti(80);
    }, 900);
    if (r.blast) boom(r.n, x, y, z);
  }
  function boom(n, x, y, z, rad) {
    sfx("boom", 0.8);
    X.cam.shake = 1.1;
    buzz(80);
    if (V && V.flare) V.flare(x, y, z, 16, { color: 0xffa040, life: 0.4 });
    IM.World.emit("spark", x, y, z, 60, { color: [0xffa040, 0xffe07a, 0xff5a20], speed: 18, up: 14, life: 0.9, size: 0.8, gravity: 14, bright: 1.5 });
    if (Pl.dust) Pl.dust(10, x, y, z, 6, 3);
    root.setTimeout(function () {
      D.blast(n, rad || 1).forEach(function (r) {
        var c = D.ijk(r.n);
        broken(r, cx(c[0]), cy(c[1]), cz(c[2]), false);
      });
    }, 90);
  }
  W.boom = function (n) {
    var c = D.ijk(n);
    boom(n, cx(c[0]), cy(c[1]), cz(c[2]));
  };
  W.pose = function () {
    if (!sw.on) return rest < 0.12 && sw.n >= 0 && hold ? { mode: "dig", t: (Math.PI / 2 - 0.35 * Math.PI * 2) / 1.6 } : null;
    var p = sw.p;
    // -0.35 = Hacke oben, 0 = Aufprall
    var u = p < 0.38 ? -0.35 + 0.35 * Math.pow(p / 0.38, 1.7) : ((p - 0.38) / 0.62) * 0.65;
    return { mode: "dig", t: (Math.PI / 2 + u * Math.PI * 2) / 1.6 };
  };

  // ------------------------------------------------------------------
  // Hacke in der Hand (Farbe je nach Stufe)
  // ------------------------------------------------------------------
  var pick = null;
  var pickSig = "";
  /** Spitzhacke in der Farbe der Stufe */
  W.pickModel = function (tier) {
    var col = D.PICKS[tier].Color;
    // ab der Jadehacke ein leuchtender Stein, weiter oben dunkles Edelholz
    return IM.Models.pickaxeOf({
      head: col,
      tier: tier,
      mat: tier === 0 ? "std" : tier === 1 ? "std" : "metal",
      wood: tier < 5 ? 0x8a5a32 : tier < 12 ? 0x5a3420 : 0x2c2238,
      gem: tier >= 5 ? new T.Color(col).lerp(COL.white, 0.35).getHex() : 0,
    });
  };
  /** schräg gestellt fürs Bild im Menü */
  W.pickPic = function (tier) {
    var g = new T.Group();
    var p = W.pickModel(tier);
    p.position.set(0, 0, -1.1);
    var q = new T.Group();
    q.add(p);
    q.rotation.x = -0.85;
    g.add(q);
    return g;
  };
  /** Rucksack der Stufe (für die Bilder im Menü) */
  W.bagModel = function (tier) {
    var g = new IM.Models.Merger();
    var col = [0xb08a5a, 0x3f8ae0, 0x4fae4a, 0x8a5230, 0xd06a2a, 0x7a4ac8, 0xffc81e, 0x5a7a4a, 0x7fd8ff, 0x2f62ff, 0xb45cff, 0x2a8a4a, 0xff5a1e, 0x6ff0ff, 0xcfd8ff, 0xfff08a, 0xff8a5a, 0x5affd8, 0xff5ad8, 0xfff0b0][tier];
    var st = [col, tier > 12 ? "metal" : tier > 5 ? "gloss" : "std"];
    var dk = [new T.Color(col).multiplyScalar(0.4).getHex(), "std"];
    var mt = [0xffd86a, "metal"];
    function b(x, y, z, sx, sy, sz, m, rx) {
      g.add("rbox", x, y, z, sx, sy, sz, m[0], rx || 0, 0, 0, m[1]);
    }
    var k = 1 + tier * 0.015;
    b(0, 1.5, 0, 2.6 * k, 3 * k, 1.5, st);
    b(0, 2.7 * k, 0.12, 2.75 * k, 0.9, 1.75, dk, 0.08);
    b(0, 0.95, 0.95, 1.8, 1.2, 0.6, st);
    b(0, 1.5, 1.0, 1.9, 0.35, 0.65, dk);
    b(0, 1.3, 1.32, 0.35, 0.5, 0.12, mt);
    b(0, 2.25 * k, 0.98, 0.4, 0.5, 0.14, mt);
    [-1, 1].forEach(function (s) {
      b(s * 1.45 * k, 1.05, 0, 0.55, 1.5, 1.1, dk);
      b(s * 0.75, 1.7, -0.85, 0.35, 2.6, 0.25, dk);
    });
    if (tier >= 4) b(0, 3.45 * k, 0, 2.9 * k, 0.65, 0.7, mt);
    return g.build();
  };
  /** Erzbrocken (für die Bilder im Menü) */
  W.oreModel = function (n) {
    var o = D.ore(n);
    var g = new T.Group();
    var LY = D.LAYERS[Math.floor(n / 3)];
    var rock = new T.MeshStandardMaterial({ color: LY.rock[0], roughness: 0.95, flatShading: true });
    var gem = o.Kind === "gem";
    var c = new T.Color(o.Color);
    var mat = new T.MeshStandardMaterial({ color: c, roughness: gem ? 0.12 : 0.35, metalness: gem ? 0.05 : 0.4, flatShading: true, emissive: c, emissiveIntensity: gem ? 0.25 : 0.12 });
    var r = new T.Mesh(new T.DodecahedronGeometry(1.5, 0), rock);
    r.scale.set(1.15, 0.72, 1);
    g.add(r);
    for (var i = 0; i < 6; i++) {
      var a = i * 1.05 + n;
      var q = new T.Mesh(gem ? new T.ConeGeometry(0.42, 1.9, 6) : new T.IcosahedronGeometry(0.62, 0), mat);
      var rad = i ? 0.85 : 0;
      q.position.set(Math.cos(a) * rad, 0.85 + (i ? 0 : 0.5), Math.sin(a) * rad);
      if (gem) q.rotation.set(Math.sin(a) * 0.55 * (i ? 1 : 0), 0, -Math.cos(a) * 0.55 * (i ? 1 : 0));
      g.add(q);
    }
    return g;
  };
  function syncPick() {
    var on = W.here() && !Pl.busy() && !Pl.mode() && !(Pl.mounted && Pl.mounted()) && !(IM.Brawl && IM.Brawl.me.atk && foe());
    var mdl = X.player.model;
    var sig = on ? G.data.Dig.Pick + "|" + mdl.uuid : "";
    if (sig === pickSig) return;
    pickSig = sig;
    if (pick && pick.parent) {
      pick.parent.remove(pick);
      X.disposeTree(pick);
    }
    pick = null;
    var hand = on && mdl.userData.limbs && mdl.userData.limbs.wrR;
    if (hand) {
      pick = W.pickModel(G.data.Dig.Pick);
      hand.add(pick);
    }
  }

  // ------------------------------------------------------------------
  // Unter der Erde: Kamera, Licht, alles Unnötige ausblenden
  // ------------------------------------------------------------------
  W.camera = function (camera) {
    var P = X.player.p;
    if (IM.World.cine || !allowed()) return;
    if (P.y > -1.5) return;
    // im Schacht bleiben, solange man von oben hineinschaut
    var p = camera.position;
    if (p.y > -3) {
      p.x = clamp(p.x, L.x0 + 1, L.x1 - 1);
      p.z = clamp(p.z, L.z0 + 1, L.z1 - 1);
      if (P.y < -14) p.y = Math.min(p.y, -3);
    }
  };
  var hidden = [];
  /** vor dem Zeichnen: tief unten braucht niemand Wiese, Bäume und Himmel */
  W.before = function (scene, camera) {
    U.uCam.value.copy(camera.position);
    U.uCut.value = X.player.p.y < -1.5 && !IM.World.cine ? 1 : 0;
    var deep = camera.position.y < -2.5 && D.inField(camera.position.x, camera.position.z, 40);
    W.deep = deep;
    if (!deep) return;
    for (var i = 0; i < scene.children.length; i++) {
      var o = scene.children[i];
      if (!o.visible || o.isLight || o.userData.unten || o === X.player.model || o === X.dynGroup || o === group) continue;
      o.visible = false;
      hidden.push(o);
    }
    W.bg0 = scene.background;
    if (!W.bg) W.bg = new T.Color();
    W.bg.copy(U.uDark.value).multiplyScalar(0.55);
    scene.background = W.bg;
    if (scene.fog) {
      W.fog0 = scene.fog.density;
      scene.fog.density = 0;
    }
  };
  W.after = function (scene) {
    if (!W.deep) return;
    for (var i = 0; i < hidden.length; i++) hidden[i].visible = true;
    hidden.length = 0;
    scene.background = W.bg0;
    if (scene.fog) scene.fog.density = W.fog0;
  };
  /** Sonne aus, Umgebungslicht an - für Figuren unter der Erde (world3d.js: applyDark) */
  W.light = function (sun, hemi) {
    if (!X) return;
    var y = X.player.p.y;
    var k = IM.World.cine || (IM.Zones && IM.Zones.cur) || Pl.busy() ? 0 : clamp((-y - 3) / 14, 0, 1);
    W.under = k;
    if (k > 0) {
      // warmes Lampenlicht statt blauem Himmel
      sun.intensity *= 1 - k;
      hemi.intensity += (1.55 - hemi.intensity) * k;
      hemi.color.lerp(COL.warm, k);
      hemi.groundColor.lerp(COL.warm2, k);
    }
    var noSh = k >= 1;
    if (sun.castShadow === noSh && W.sh0 !== undefined) sun.castShadow = noSh ? false : W.sh0;
    if (W.sh0 === undefined) W.sh0 = sun.castShadow;
  };

  // ------------------------------------------------------------------
  // Hüpfhilfe: gegen eine Stufe laufen = hochhüpfen
  // ------------------------------------------------------------------
  function hop() {
    var pl = X.player;
    var P = pl.p;
    if (!pl.onGround || P.y > -1 || sw.on) return;
    var mv = IM.World.readMove();
    if (Math.hypot(mv.f, mv.s) < 0.4) return;
    var yaw = X.cam.yaw;
    var dx = -Math.sin(yaw) * mv.f + Math.cos(yaw) * mv.s;
    var dz = -Math.cos(yaw) * mv.f - Math.sin(yaw) * mv.s;
    var l = Math.hypot(dx, dz);
    var i = ci(P.x), k = ck(P.z), jf = cj(P.y + 0.5);
    var i2 = ci(P.x + (dx / l) * 1.7), k2 = ck(P.z + (dz / l) * 1.7);
    if (i2 === i && k2 === k) return;
    if (D.cell(i2, jf, k2) === 0 || D.cell(i2, jf - 1, k2) !== 0 || D.cell(i2, jf - 2, k2) !== 0 || D.cell(i, jf - 2, k) !== 0) return;
    // schon wirklich gebremst?
    if (Math.hypot(pl.v.x, pl.v.z) < 1) return;
    pl.v.y = 33;
    pl.onGround = false;
  }

  // ------------------------------------------------------------------
  // Rauf und runter
  // ------------------------------------------------------------------
  /** Nach dem Neustart: raus aus dem Loch, frisches Feld, Aufzug auf Anfang */
  W.restart = function () {
    if (!X) return;
    D.build();
    scan();
    if (X.player.p.y < -1 || W.here()) {
      go(14, 0.1, 24, Math.PI, 0);
    }
    lastLayer = 0;
  };
  function stand(l) {
    return [-26.5, -S * (D.stationRow(l) + 2) + 0.05, -30];
  }
  W.stand = stand;
  function flash(fn) {
    var e = doc.createElement("div");
    e.className = "gr-flash";
    doc.getElementById("app").appendChild(e);
    sfx("bigwhoosh", 0.5);
    root.setTimeout(fn, 170);
    root.setTimeout(function () {
      if (e.parentNode) e.parentNode.removeChild(e);
    }, 620);
  }
  function go(x, y, z, face, yaw) {
    var pl = X.player;
    if (Pl.mounted && Pl.mounted()) Pl.dismount(true);
    pl.p.set(x, y, z);
    pl.v.set(0, 0, 0);
    pl.climbing = false;
    pl.face = face;
    X.cam.yaw = yaw;
    tap = null;
    mouse = null;
    sw.on = false;
  }
  W.up = function () {
    if (!X || Pl.busy() || Pl.mode()) return;
    flash(function () {
      go(W.SELL[0], 0.1, W.SELL[2] + 0.5, Math.PI, 0);
    });
  };
  W.ride = function (l) {
    l = clamp(Math.floor(+l || 0), 0, G.data.Dig.Stop);
    if (!l) return W.up();
    flash(function () {
      var s = stand(l);
      go(s[0], s[1], s[2], Math.PI / 2, -Math.PI / 2);
      IM.UI.banner(D.LAYERS[l].Icon + " " + D.LAYERS[l].Name, D.stationRow(l) * D.METER + " Meter tief");
    });
  };

  // ------------------------------------------------------------------
  // Anzeige
  // ------------------------------------------------------------------
  var hud = {};
  var hudSig = "";
  var hudHere = false;
  function buildHud() {
    var tu = doc.getElementById("touchUi");
    var b = doc.createElement("button");
    b.className = "tbtn tbtn-dig";
    b.id = "digBtn";
    b.setAttribute("aria-label", "Graben");
    b.textContent = "⛏️";
    tu.appendChild(b);
    var pid = null;
    b.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      pid = e.pointerId;
      try {
        b.setPointerCapture(pid);
      } catch (err) {
        /* egal */
      }
      b.classList.add("down");
      W.hold(true);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (k) {
      b.addEventListener(k, function (e) {
        if (pid !== null && e.pointerId !== pid) return;
        pid = null;
        b.classList.remove("down");
        W.hold(false);
      });
    });
    if (IM.Touch) {
      var old = IM.Touch.onAllUp;
      IM.Touch.onAllUp = function () {
        if (old) old();
        b.classList.remove("down");
        W.hold(false);
      };
    }
    doc.addEventListener("keydown", function (e) {
      if (e.repeat || e.code !== "KeyF" || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || IM.UI.panel || IM.UI.popupIsOpen()) return;
      if (W.here()) W.hold(true);
    });
    doc.addEventListener("keyup", function (e) {
      if (e.code === "KeyF") W.hold(false);
    });
    root.addEventListener("blur", function () {
      W.hold(false);
      mouse = null;
    });
    var bar = doc.createElement("div");
    bar.className = "gr-hud";
    bar.innerHTML =
      '<button class="gr-bag" data-action="panel" data-arg="gear" title="Rucksack"><span>🎒</span><i><u></u></i><b></b></button>' +
      '<div class="gr-depth"><span></span><b></b></div>' +
      '<button class="gr-up" data-action="digUp">⬆️ <span>Nach oben</span></button>';
    doc.getElementById("app").appendChild(bar);
    hud = { el: bar, bag: bar.querySelector(".gr-bag"), fill: bar.querySelector("u"), n: bar.querySelector(".gr-bag b"), dep: bar.querySelector(".gr-depth"), dl: bar.querySelector(".gr-depth span"), dn: bar.querySelector(".gr-depth b"), up: bar.querySelector(".gr-up") };
  }
  var lastLayer = 0;
  function tickHud() {
    var P = X.player.p;
    var row = Math.max(0, cj(P.y + 0.5));
    var below = P.y < -1.5 && !(IM.Zones && IM.Zones.cur);
    var n = D.load(), max = D.size();
    var here = W.here();
    var l = D.layerOf(row);
    var sig = [n, max, below ? row : -1, here].join("|");
    if (sig !== hudSig) {
      hudSig = sig;
      hud.fill.style.width = Math.min(100, (n / max) * 100) + "%";
      hud.n.textContent = n + "/" + max;
      hud.bag.classList.toggle("full", n >= max);
      hud.dep.hidden = !below;
      hud.up.hidden = !below;
      hud.up.classList.toggle("hot", n >= max);
      if (below) {
        hud.dl.textContent = D.LAYERS[l].Icon + " " + D.LAYERS[l].Name;
        hud.dn.textContent = (row + 1) * D.METER + " m";
      }
      doc.body.classList.toggle("grab", here);
      doc.body.classList.toggle("unten", below);
      if (here !== hudHere) {
        hudHere = here;
        IM.UI.hudBottom();
      }
    }
    if (below) {
      if (l > lastLayer && row > G.data.Dig.Run && l > G.data.Dig.Stop) {
        IM.UI.banner(D.LAYERS[l].Icon + " " + D.LAYERS[l].Name + "!", "Neue Schicht! Der Aufzug hält jetzt auch hier");
        sfx("fanfare", 0.7);
        IM.UI.confetti(40);
      }
      D.reach(row);
    }
    lastLayer = l;
  }

  // ------------------------------------------------------------------
  // Zielrahmen
  // ------------------------------------------------------------------
  var frame = null;
  function tickFrame() {
    var n = sw.on ? sw.n : tap !== null ? tap : hold ? W.aim : -1;
    if (n === undefined || n < 0 || !good(n)) {
      frame.visible = false;
      return;
    }
    var c = D.ijk(n);
    frame.visible = true;
    frame.position.set(cx(c[0]), cy(c[1]), cz(c[2]));
    frame.material.opacity = 0.55 + Math.sin(clock * 9) * 0.2;
  }

  // ------------------------------------------------------------------
  // Oberfläche: Rahmen, Aufzugturm, Verkaufsplatz
  // ------------------------------------------------------------------
  var ring = null;
  var cabin = null;
  function surface() {
    var g = new T.Group();
    var As = IM.Assets;
    // Balkenrahmen
    var wood = new T.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.85 });
    if (IM.Tex) IM.Tex.wrap(wood, { layer: IM.Tex.L.bretter });
    function beam(x0, z0, x1, z1) {
      var m = new T.Mesh(new T.BoxGeometry(Math.abs(x1 - x0) || 1.1, 0.7, Math.abs(z1 - z0) || 1.1), wood);
      m.position.set((x0 + x1) / 2, 0.12, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = X.Q >= 1;
      g.add(m);
    }
    beam(L.x0 - 1.1, L.z0 - 0.55, L.x1 + 1.1, L.z0 - 0.55);
    beam(L.x0 - 1.1, L.z1 + 0.55, L.x1 + 1.1, L.z1 + 0.55);
    beam(L.x0 - 0.55, L.z0, L.x0 - 0.55, L.z1);
    beam(L.x1 + 0.55, L.z0, L.x1 + 0.55, L.z1);
    // Laternen an den Ecken
    [[L.x0 - 2.4, L.z1 + 2.4], [L.x1 + 2.4, L.z1 + 2.4], [L.x0 - 2.4, L.z0 - 2.4], [L.x1 + 2.4, L.z0 - 2.4]].forEach(function (p) {
      if (!As.has("lamp")) return;
      var m = Pl.model("lamp");
      m.position.set(p[0], 0, p[1]);
      m.scale.setScalar(0.62);
      g.add(m);
      IM.World.addSolid(p[0] - 0.4, 0, p[1] - 0.4, p[0] + 0.4, 7, p[1] + 0.4, { noRay: true });
    });
    // Aufzugturm
    var E = W.LIFT;
    var seg = Pl.model("elevSeg");
    seg.position.set(E[0], 0, E[2]);
    g.add(seg);
    var top = Pl.model("elevTop");
    top.position.set(E[0], 14, E[2]);
    g.add(top);
    W.wheel = Pl.model("elevWheel");
    W.wheel.position.set(E[0], 17.3, E[2]);
    g.add(W.wheel);
    cabin = Pl.model("elevCabin");
    cabin.position.set(E[0], 0.1, E[2]);
    g.add(cabin);
    // Verkaufsplatz: leuchtender Ring mit Schild
    ring = new T.Mesh(new T.RingGeometry(3.4, 4.5, 40), new T.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(W.SELL[0], 0.12, W.SELL[2]);
    g.add(ring);
    var disc = new T.Mesh(new T.CircleGeometry(3.4, 32), new T.MeshBasicMaterial({ color: 0xffd86a, transparent: true, opacity: 0.22, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(W.SELL[0], 0.1, W.SELL[2]);
    g.add(disc);
    X.scene.add(g);
    W.surface = g;
    IM.World.addSolid(E[0] - 3.4, 0, E[2] - 3.6, E[0] + 3.4, 9, E[2] - 2.6, { noRay: true });
    sellLab = X.addLabel("wl-sell", "", W.SELL[0], 7.4, W.SELL[2], 95);
    // Aufzug-Kammern: Korb und Laterne je Schicht
    for (var l = 1; l < D.LAYERS.length; l++) {
      var s = stand(l);
      var c = Pl.model("elevCabin");
      c.position.set(-29, s[1], -36.6);
      c.scale.setScalar(0.72);
      c.userData.row = D.stationRow(l);
      rooms.push(c);
      group.add(c);
    }
  }
  var rooms = [];
  var sellLab = null;
  var sellSig = "";
  var sold = 0;
  function tickSurface(dt) {
    var P = X.player.p;
    var n = D.load();
    var sig = n ? F.money(D.loadValue()) : "";
    if (sig !== sellSig) {
      sellSig = sig;
      sellLab.el.innerHTML = '<div class="gr-sell' + (sig ? " on" : "") + '">💰 Verkaufen' + (sig ? "<b>" + sig + "</b>" : "") + "</div>";
      sellLab.h = 0;
    }
    ring.scale.setScalar(1 + Math.sin(clock * 3) * (n ? 0.06 : 0.015));
    ring.material.opacity = n ? 0.95 : 0.45;
    if (W.wheel) W.wheel.rotation.z += dt * 0.6;
    sold -= dt;
    if (P.y < 3 && P.y > -1 && sold <= 0 && n && allowed() && Math.hypot(P.x - W.SELL[0], P.z - W.SELL[2]) < 4.4) {
      sold = 1;
      var r = D.sell();
      if (r[0]) {
        IM.World.emit("coin", P.x, 5, P.z, 60, { speed: 9, up: 17, life: 1.4, size: 0.7, gravity: 26 });
        sfx("coins", 0.9);
        sfx("fanfare", 0.35);
        X.player.cheer = 1;
      }
    }
  }
  function lamps() {
    // die drei nächsten Laternen in den Aufzug-Kammern
    var P = X.player.p;
    var l = D.layerOf(Math.max(0, cj(P.y)));
    [l, l + 1, 0].forEach(function (q, i) {
      var v = U.uLa.value[i];
      if (i === 2 || q < 1 || q >= D.LAYERS.length) v.w = 0;
      else {
        var s = stand(q);
        v.set(-26, s[1] + 6.4, -32, 0.95 + Math.sin(clock * 7 + i) * 0.05);
      }
    });
    // die dritte gehört der nächsten Höhle
    var h = IM.Hoehlen && IM.Hoehlen.lamp(P);
    if (h) U.uLa.value[2].set(h[0], h[1], h[2], 0.9 + Math.sin(clock * 5) * 0.06);
  }

  // ------------------------------------------------------------------
  // Mitspieler: wo sie stehen, ist auch bei uns gegraben
  // ------------------------------------------------------------------
  var peerT = 0;
  function peers(dt) {
    peerT -= dt;
    if (peerT > 0) return;
    peerT = 0.25;
    var list = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    var spots = [X.player.p];
    for (var id in list) {
      var p = list[id];
      if (!p || !(p.y < -1.5) || !D.inField(p.x, p.z, 0)) continue;
      spots.push(p);
      var i = ci(p.x), k = ck(p.z), jf = cj(p.y + 0.6);
      [jf, jf - 1].forEach(function (j) {
        var n = cellOr(i, j, k);
        if (n < 0 || !good(n)) return;
        D.clear(n);
        if (Math.hypot(p.x - spots[0].x, p.y - spots[0].y, p.z - spots[0].z) < 40) chips(8, cx(i), cy(j), cz(k), rockHex(j), 7, 7);
      });
    }
    D.grow(function (i, j, k) {
      return spots.some(function (q) {
        return Math.abs(cx(i) - q.x) < 13 && Math.abs(cy(j) - q.y - 2) < 13 && Math.abs(cz(k) - q.z) < 13;
      });
    });
  }

  // ------------------------------------------------------------------
  // Start und jedes Bild
  // ------------------------------------------------------------------
  W.init = function () {
    if (X || !Pl.ready()) return;
    X = Pl.X;
    T = X.THREE;
    V = IM.Vfx && IM.Vfx.init && IM.Vfx.init() ? IM.Vfx : null;
    tmp = new T.Vector3();
    void tmp;
    group = new T.Group();
    group.userData.keep = true;
    X.scene.add(group);
    W.group = group;
    uniforms();
    colors();
    var big = [1500, 2200, 2600, 3000][X.Q];
    var bg = blockGeo(2, 0.3);
    ["erde", "fels", "moos", "sand", "eis"].forEach(function (t) {
      pool(t, bg.clone(), material({ tex: t, block: 1 }), big);
    });
    pool("gras", blockGeo(2, 0.3), material({ tex: "gras", block: 1 }), 200);
    var gm = M.gras.mesh.geometry.attributes.color;
    var gn = M.gras.mesh.geometry.attributes.normal;
    var gp = M.gras.mesh.geometry.attributes.position;
    for (var i = 0; i < gm.count; i++) {
      var up = gn.getY(i) > 0.5 || gp.getY(i) > 1.6;
      if (up) gm.setXYZ(i, 0.2, 0.5, 0.055);
      else gm.setXYZ(i, 0.32, 0.125, 0.045);
    }
    pool("ore", DECO.ore(), material({ gem: 1, rough: 0.36, metal: 0.35 }), 1400);
    pool("gem", DECO.gem(), material({ gem: 1, rough: 0.12, metal: 0.05 }), 400);
    pool("fossil", DECO.fossil(), material({ rough: 0.7 }), 40);
    pool("helmet", DECO.helmet(), material({ rough: 0.4 }), 40);
    pool("luck", DECO.luck(), material({ gem: 1, rough: 0.25, metal: 0.4 }), 60);
    pool("tnt", tntGeo(), material({ rough: 0.55, block: 1 }), 40);
    frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(4.12, 4.12, 4.12)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, fog: false }));
    frame.visible = false;
    group.add(frame);
    // dunkle Kiste hinter allem: durch aufgeschnittene Blöcke sieht man sonst den Himmel
    var hw = (L.NI * S) / 2, hd = (L.NK * S) / 2, dy = -L.NJ * S - 2;
    var bgG = new T.BoxGeometry(hw * 2 - 0.2, -dy, hd * 2 - 0.2);
    bgG.setIndex(Array.prototype.slice.call(bgG.index.array, 0, 12).concat(Array.prototype.slice.call(bgG.index.array, 18)));
    W.back = new T.Mesh(bgG, new T.MeshBasicMaterial({ color: 0x120b07, side: T.BackSide, fog: false }));
    W.back.position.set(L.X0 + hw, dy / 2 - 0.4, L.Z0 + hd);
    group.add(W.back);
    scan();
    surface();
    buildHud();
  };

  W.tick = function (dt, c) {
    if (!X || !G.data) return;
    clock = c;
    U.uT.value = c;
    var P = X.player.p;
    var zone = IM.Zones && IM.Zones.cur;
    group.visible = !zone;
    W.surface.visible = !zone;
    if (zone) {
      if (doc.body.classList.contains("grab")) {
        doc.body.classList.remove("grab", "unten");
        hudSig = "";
        hold = false;
      }
      hud.el.hidden = true;
      return;
    }
    hud.el.hidden = false;
    step(dt);
    hop();
    var row = P.y > -1 ? 2 : cj(P.y + 0.5);
    if (IM.World.cine) row = Math.max(2, cj(X.camera.position.y));
    if (row !== rowNow) {
      rowNow = row;
      dirty = true;
    }
    if (dirty) rebuild();
    wobble(dt);
    tickFrame();
    U.uP.value.copy(P);
    var l = D.layerOf(Math.max(0, row));
    U.uDark.value.lerp(COL.layer[l].dark, Math.min(1, dt * 2));
    W.back.material.color.copy(U.uDark.value).multiplyScalar(0.55);
    rooms.forEach(function (r) {
      r.visible = Math.abs(r.userData.row - row) < 10;
    });
    lamps();
    tickSurface(dt);
    tickHud();
    syncPick();
    if (IM.Hoehlen) IM.Hoehlen.tick(dt, clock, row);
    peers(dt);
  };

  // Aufzug: im Turm oben und in jeder Kammer
  Pl.place({
    id: "aufzug",
    icon: "🛗",
    name: "Aufzug",
    text: "Fährt zu jeder Schicht, die du schon kennst",
    x: W.LIFT[0],
    z: W.LIFT[2] + 6,
    prompt: function (P) {
      if (!X || (IM.Zones && IM.Zones.cur)) return null;
      var up = P.y > -2;
      var x = W.LIFT[0], z = up ? W.LIFT[2] : -36.6;
      if (!up && P.x > L.x0 + 1) return null;
      var d = Math.hypot(P.x - x, P.z - z);
      return d < (up ? 7.5 : 8) ? { id: "aufzug", action: up && !G.data.Dig.Stop ? "Ansehen" : "Fahren", object: "🛗 Aufzug", hold: 0, x: x, y: P.y + 6.5, z: z + (up ? 0 : 2), d: d, run: function () { IM.UI.openPanel("lift"); } } : null;
    },
  });

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------
  function goCell(n) {
    var c = D.ijk(n);
    // in den Block daneben stellen, der frei gemacht wird
    var i = c[0] > L.I0 ? c[0] - 1 : c[0] + 1;
    [0, 1].forEach(function (q) {
      var m = cellOr(i, c[1] - q, c[2]);
      if (good(m)) D.clear(m);
    });
    go(cx(i), -(c[1] + 1) * S + 0.05, cz(c[2]), i < c[0] ? Math.PI / 2 : -Math.PI / 2, i < c[0] ? -Math.PI / 2 : Math.PI / 2);
  }
  /** nächster Block einer Art, von der eigenen Tiefe aus gesucht */
  function findCell(type) {
    var row = Math.max(0, cj(X.player.p.y + 0.5));
    for (var a = 0; a < L.NJ; a++)
      for (var s = 1; s >= -1; s -= 2) {
        var j = row + a * s;
        if (j < 1 || j >= D.LAST) continue;
        for (var k = L.K0; k <= L.K1; k++) for (var i = L.I0; i <= L.I1; i++) if (D.cell(i, j, k) === type) return D.idx(i, j, k);
      }
    return -1;
  }
  W.admin = function (arg) {
    if (!X || !G.data) return [false, "Die 3D-Welt ist noch nicht bereit"];
    arg = String(arg || "");
    var P = X.player.p;
    if (/^boost:/.test(arg)) {
      D.boost = clamp(+arg.slice(6) || 1, 1, 1e6);
      return [true, "⛏️ Hacken-Kraft x" + D.boost];
    }
    if (arg === "regrow") {
      D.build();
      scan();
      return [true, "🌱 Das ganze Feld ist nachgewachsen"];
    }
    if (IM.Zones && IM.Zones.cur) return [false, "Geh erst zurück in die normale Welt"];
    if (arg === "boom" || arg === "boombig") {
      if (!W.here()) return [false, "Stell dich erst auf das Grabungsfeld"];
      var n = D.idx(clamp(ci(P.x), L.I0, L.I1), clamp(cj(P.y - 1), 0, D.LAST - 1), clamp(ck(P.z), L.K0, L.K1));
      boom(n, P.x, P.y, P.z, arg === "boombig" ? 3 : 1);
      return [true, "💥 Bumm!"];
    }
    if (arg === "goup") {
      W.up();
      return [true, "⬆️ Nach oben"];
    }
    if (arg === "gocave" || arg === "goboss") {
      var c = IM.Hoehlen && IM.Hoehlen.nearest(arg === "goboss" ? "boss" : "mob", P.y);
      if (!c) return [false, "Keine Höhle gefunden"];
      go(c.x0 + 3, c.y + 0.05, c.z1 - 3, Math.PI * 0.75, -Math.PI / 2);
      return [true, "🕳️ " + c.name];
    }
    var t = { gochest: TY.CHEST, gohelper: TY.HELPER, gofossil: TY.FOSSIL }[arg];
    if (!t) return [false, "Unbekannter Befehl"];
    var m = findCell(t);
    if (m < 0) return [false, "Nichts gefunden"];
    goCell(m);
    return [true, "📍 Direkt daneben"];
  };
  W.test = { M: M, rebuild: rebuild, auto: auto, U: function () { return U; }, open: function () { return OPEN; }, sw: sw, target: target };
})(typeof window !== "undefined" ? window : globalThis);
