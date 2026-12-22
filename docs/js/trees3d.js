/*
  trees3d.js - Bäume mit echten Blättern
  =======================================
  Stamm und Äste kommen aus Blender (assets3d.js), das Laub besteht aus
  vielen kleinen Karten mit gerenderten Blattbüscheln (img/leaf.webp).
  IM.Trees.parts(art, stufe) -> [[Geometrie, Material], ...]; stufe 0 nah, 1 fern
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM) return;
  var Tr = { on: false };
  IM.Trees = Tr;
  var T = null;
  var Q = 1;
  var api = null;
  var mats = {};
  var cache = {};
  // Felder im Bild: u0, v0 (v von unten)
  var CELL = { laub: [0, 0.5], nadel: [0.5, 0.5], blute: [0, 0], herbst: [0.5, 0] };
  var OAK = [[0, 9.8, 0, 3.3], [2.5, 8.6, 0.8, 2.5], [-2.4, 8.8, -0.6, 2.6], [0.6, 8.3, -2.4, 2.4], [-0.8, 8.1, 2.4, 2.5], [0.3, 11.9, 0.3, 2.2], [2, 10.6, -1.3, 1.8], [-1.8, 10.7, 1.2, 1.8]];
  var OAK2 = [[0.2, 10.6, 0, 3], [2.3, 9.2, -0.9, 2.3], [-2.2, 9, 0.8, 2.4], [0.9, 8.6, 2.3, 2.1], [-0.9, 8.8, -2.2, 2.2], [-0.4, 13, 0.1, 2]];
  var BUSH = [[0, 1.1, 0, 1.35], [1.2, 0.85, 0.3, 1.0], [-1.1, 0.9, -0.2, 1.05], [0.2, 0.85, 1.1, 0.95], [-0.3, 0.85, -1.1, 0.9]];
  // Art: Form, Bildfeld, Farbe unten/oben, Anzahl nah/fern, Kartengröße nah/fern, Mitte, Stamm
  var KIND = {
    oak: { b: OAK, cell: "laub", lo: [0.62, 0.82, 0.44], hi: [1.72, 1.9, 1.0], n: [150, 46], s: [2.5, 4.4], cy: 9, trunk: "oakT" },
    oak2: { b: OAK2, cell: "laub", lo: [0.78, 0.84, 0.4], hi: [2.2, 1.98, 0.9], n: [140, 44], s: [2.4, 4.3], cy: 10, trunk: "oak2T" },
    blossom: { b: OAK, cell: "blute", lo: [0.68, 0.6, 0.66], hi: [1.2, 1.12, 1.15], n: [165, 50], s: [2.4, 4.3], cy: 9, trunk: "oakT" },
    herbst: { b: OAK2, cell: "herbst", lo: [0.62, 0.52, 0.5], hi: [1.25, 1.15, 1.0], n: [140, 44], s: [2.4, 4.3], cy: 10, trunk: "oak2T" },
    herbst2: { b: OAK, cell: "herbst", lo: [0.66, 0.36, 0.3], hi: [1.3, 0.72, 0.5], n: [150, 46], s: [2.5, 4.4], cy: 9, trunk: "oakT" },
    bush: { b: BUSH, cell: "laub", lo: [0.66, 0.84, 0.44], hi: [1.75, 1.9, 0.95], n: [44, 16], s: [1.35, 2.2], cy: 0.5 },
    pine: { pine: true, cell: "nadel", lo: [0.72, 0.98, 0.76], hi: [1.8, 2.05, 1.42], n: [15, 8], s: [1, 1], trunk: "pineT" },
  };
  Tr.KINDS = Object.keys(KIND);
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function (a, b) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var v = s / 4294967296;
      return a === undefined ? v : a + (b - a) * v;
    };
  }
  function smooth(a, b, v) {
    var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function leafGeo(kind, far) {
    var K = KIND[kind];
    var r = rng(kind.length * 991 + kind.charCodeAt(0) * 7 + 3);
    var P = [];
    var N = [];
    var C = [];
    var U = [];
    var I = [];
    var cell = CELL[K.cell];
    var ex = new T.Vector3();
    var ey = new T.Vector3();
    var n = new T.Vector3();
    function card(c, wx, wy, nr, col, flip, bend) {
      // zwei Hälften, leicht geknickt: wirkt von der Seite nicht wie Papier
      var base = P.length / 3;
      for (var j = 0; j < 2; j++) {
        for (var i = 0; i < 3; i++) {
          var sx = i - 1;
          var sy = j * 2 - 1;
          var k = -Math.abs(sx) * bend;
          P.push(c.x + ex.x * sx * wx + ey.x * sy * wy + n.x * k, c.y + ex.y * sx * wx + ey.y * sy * wy + n.y * k, c.z + ex.z * sx * wx + ey.z * sy * wy + n.z * k);
          N.push(nr.x, nr.y, nr.z);
          C.push(col[0], col[1], col[2]);
          U.push(cell[0] + 0.004 + (flip ? 1 - i / 2 : i / 2) * 0.492, cell[1] + 0.004 + j * 0.492);
        }
      }
      I.push(base, base + 1, base + 4, base, base + 4, base + 3, base + 1, base + 2, base + 5, base + 1, base + 5, base + 4);
    }
    var c = new T.Vector3();
    var nr = new T.Vector3();
    var i;
    if (K.pine) {
      var tiers = K.n[far ? 1 : 0];
      for (var t = 0; t < tiers; t++) {
        var q = t / (tiers - 1);
        var y = 2.1 + q * 11.6;
        var L = (4.7 * Math.pow(1 - q, 0.85) + 0.55) * (far ? 1.08 : 1);
        var m = far ? 5 : Math.round(8 - q * 3);
        for (i = 0; i < m; i++) {
          var a = (i / m) * 6.283 + t * 1.9 + r(-0.2, 0.2);
          var l = L * r(0.85, 1.12);
          var droop = -0.42 + q * 0.75 + r(-0.08, 0.08);
          ey.set(Math.cos(a) * Math.cos(droop), Math.sin(droop), Math.sin(a) * Math.cos(droop));
          ex.set(-Math.sin(a), 0, Math.cos(a));
          var rl = r(-0.3, 0.3);
          n.crossVectors(ex, ey).normalize();
          if (n.y < 0) n.negate();
          ex.multiplyScalar(Math.cos(rl)).addScaledVector(n, Math.sin(rl)).normalize();
          c.set(ey.x * l * 0.5, y + ey.y * l * 0.5, ey.z * l * 0.5);
          nr.set(Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62).normalize();
          var br = 0.6 + 0.4 * q + r(-0.1, 0.1);
          card(c, l * (far ? 0.62 : 0.5), l * 0.52, nr, [K.lo[0] + (K.hi[0] - K.lo[0]) * br, K.lo[1] + (K.hi[1] - K.lo[1]) * br, K.lo[2] + (K.hi[2] - K.lo[2]) * br], r() < 0.5, l * 0.12);
        }
      }
      // Spitze
      for (i = 0; i < 2; i++) {
        ey.set(0, 1, 0);
        ex.set(Math.cos(i * 1.57), 0, Math.sin(i * 1.57));
        n.crossVectors(ex, ey);
        card(c.set(0, 14.1, 0), 0.75, 1.25, nr.set(0, 1, 0), K.hi, false, 0);
      }
    } else {
      var tot = 0;
      K.b.forEach(function (b) {
        tot += b[3] * b[3];
      });
      var y0 = 99;
      var y1 = -99;
      K.b.forEach(function (b) {
        y0 = Math.min(y0, b[1] - b[3]);
        y1 = Math.max(y1, b[1] + b[3]);
      });
      K.b.forEach(function (b) {
        var cnt = Math.round((K.n[far ? 1 : 0] * b[3] * b[3]) / tot);
        for (var k = 0; k < cnt; k++) {
          // gleichmäßig auf der Kugel, unten etwas dünner
          var u = 1 - (2 * (k + 0.5)) / cnt;
          if (u < -0.55) u = r(-0.5, 0.8);
          var ph = k * 2.39996 + b[0];
          var s = Math.sqrt(1 - u * u);
          n.set(Math.cos(ph) * s, u, Math.sin(ph) * s);
          var deep = far ? 0.8 : r() < 0.28 ? 0.45 : r(0.74, 0.98);
          c.set(b[0] + n.x * b[3] * deep, b[1] + n.y * b[3] * deep * 0.88, b[2] + n.z * b[3] * deep);
          // Karte schaut ungefähr nach außen, mit Zufall
          n.x += r(-0.75, 0.75);
          n.y += r(-0.45, 0.8);
          n.z += r(-0.75, 0.75);
          n.normalize();
          ex.set(-n.z, 0, n.x).normalize();
          ey.crossVectors(n, ex).normalize();
          var ro = r(0, 6.283);
          var cx = ex.clone();
          ex.multiplyScalar(Math.cos(ro)).addScaledVector(ey, Math.sin(ro));
          ey.multiplyScalar(Math.cos(ro)).addScaledVector(cx, -Math.sin(ro));
          nr.set(c.x, (c.y - K.cy) * 0.95 + (kind === "bush" ? 0.5 : 1.4), c.z).normalize();
          nr.y += 0.25;
          nr.normalize();
          var h = smooth(y0, y1, c.y);
          var g = (0.15 + 0.85 * h) * (deep < 0.6 ? 0.35 : 1) + r(-0.12, 0.12);
          g = Math.max(0, Math.min(1.1, g));
          var sz = (K.s[far ? 1 : 0] * r(0.8, 1.2)) / 2;
          card(c, sz, sz, nr, [K.lo[0] + (K.hi[0] - K.lo[0]) * g, K.lo[1] + (K.hi[1] - K.lo[1]) * g, K.lo[2] + (K.hi[2] - K.lo[2]) * g], r() < 0.5, sz * 0.32);
        }
      });
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(N, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(C, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
    geo.setIndex(I);
    return geo;
  }

  var SEE = "if (uSee > 0.0) { float vd = vViewPosition.z; float cr = length(vViewPosition.xy)/(0.35*uSee + 1.0); float kk = max((1.0 - smoothstep(0.55, 1.0, cr))*(1.0 - smoothstep(uSee - 2.0, uSee - 0.5, vd)), 1.0 - smoothstep(1.5, 4.0, vd)); if (kk > 0.0) { float dz = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dz < kk*1.06) discard; } }\n";
  // Rinde bekommt dieselben Löcher (eigene Kopie, das Material gehört auch anderen Dingen)
  function seeMat(m) {
    if (m.userData.see) return m.userData.see;
    var c = m.clone();
    c.userData = {};
    var key = m.customProgramCacheKey ? m.customProgramCacheKey() : "";
    c.onBeforeCompile = function (sh, r) {
      if (m.onBeforeCompile) m.onBeforeCompile.call(c, sh, r);
      sh.uniforms.uSee = Tr.uSee;
      sh.fragmentShader = "uniform float uSee;\n" + sh.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n" + SEE);
    };
    c.customProgramCacheKey = function () {
      return "see1" + key;
    };
    m.userData.see = c;
    return c;
  }
  function leafMat(amount) {
    var k = "l" + amount;
    if (mats[k]) return mats[k];
    var m = new T.MeshStandardMaterial({ map: Tr.tex, vertexColors: true, roughness: 0.82, metalness: 0, side: T.DoubleSide, alphaTest: 0.42 });
    m.envMapIntensity = 0.55;
    m.shadowSide = T.DoubleSide;
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = api.time;
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uSunV = Tr.uSun;
      sh.uniforms.uSee = Tr.uSee;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSnow;\nvarying float vSnowK;")
        .replace("#include <color_vertex>", "#include <color_vertex>\nvSnowK = uSnow * smoothstep(0.1, 0.7, normal.y);")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);\n#else\nvec3 ip = vec3(0.0);\n#endif\n" +
            "float hw = max(0.0, position.y - 1.0) * " + amount.toFixed(4) + ";\n" +
            "transformed.x += sin(uTime*1.3 + ip.x*0.05 + position.y*0.2)*hw; transformed.z += cos(uTime*1.1 + ip.z*0.06)*hw*0.7;\n" +
            // einzelne Büschel zittern im Wind
            "float fl = " + (amount * 6).toFixed(4) + "; transformed += vec3(sin(uTime*3.1 + position.y*3.0 + position.x*2.0 + ip.z), sin(uTime*2.6 + position.z*3.0 + ip.x), cos(uTime*2.9 + position.x*3.0))*fl*0.5;"
        );
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vSnowK;\nuniform vec3 uSunV;\nuniform float uSee;")
        // in der Ferne sonst zu dünn: Durchsicht mit der Bildstufe anheben
        .replace("#include <alphatest_fragment>", // Blätter zwischen Kamera und Figur werden löchrig, damit man sich immer sieht
          SEE +
          "{ vec2 tq = vUv*1024.0; vec2 ta = dFdx(tq); vec2 tb = dFdy(tq); float lod = max(0.0, 0.5*log2(max(dot(ta,ta), dot(tb,tb)))); diffuseColor.a *= 1.0 + lod*0.28; }\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6,0.66,0.76), vSnowK*0.8);\n#include <alphatest_fragment>")
        // Karten von hinten nicht dunkler machen
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 geometryNormal = normal;")
        // Sonne scheint durch die Blätter
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.12;\n{ float tr = pow(max(0.0, dot(normalize(-vViewPosition), normalize((viewMatrix*vec4(uSunV,0.0)).xyz))), 3.0); reflectedLight.directDiffuse *= 1.0 + tr*0.9; reflectedLight.directDiffuse += diffuseColor.rgb*vec3(0.42,0.6,0.12)*tr*0.4*uSunV.y; }");
    };
    m.customProgramCacheKey = function () {
      return "leaf4" + amount;
    };
    mats[k] = m;
    return m;
  }
  Tr.leafMat = leafMat;
  Tr.uSee = { value: 0 }; // Abstand Kamera - Figur; 0 = im Film nichts ausblenden

  Tr.init = function (a) {
    if (T) return;
    api = a;
    T = a.THREE;
    Q = a.Q;
    if (Q < 1 || /[?&]notree/.test(root.location ? root.location.search : "") || !IM.Assets || !IM.Assets.has("oakT")) return;
    var t = new T.TextureLoader().load("img/leaf.webp");
    t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(Q >= 2 ? 4 : 1, a.renderer.capabilities.getMaxAnisotropy());
    t.minFilter = T.LinearMipmapLinearFilter;
    Tr.tex = t;
    Tr.uSun = { value: a.sunDir ? a.sunDir.clone().normalize() : new T.Vector3(0.4, 0.8, 0.3) };
    Tr.on = true;
  };
  // ------------------------------------------------------------------
  // Ferner Wald: jeder Baum ist ein einziges Bild, das sich zur Kamera dreht.
  // Die Bilder (Farbe und Normale) werden beim Start aus den nahen Bäumen gemacht.
  // ------------------------------------------------------------------
  var IMP = [["pine", 0.3], ["pine", 2.1], ["oak", 0.4], ["oak2", 1.3]];
  var impT = null;
  var BOXW = 11.6; // Breite und Höhe eines Feldes in Baum-Maßen
  var BOXH = 17.4;
  function bakeImpostors() {
    if (impT) return impT;
    var r = api.renderer;
    var W = Q >= 2 ? 256 : 128;
    var H = W * 1.5;
    function rt() {
      return new T.WebGLRenderTarget(W * 4, H, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: true });
    }
    impT = { col: rt(), nor: rt() };
    var sc = new T.Scene();
    var cam = new T.OrthographicCamera(-BOXW / 2, BOXW / 2, BOXH, 0, 1, 80);
    cam.position.set(0, 0, 40);
    function mat(leaf, nor) {
      return new T.ShaderMaterial({
        uniforms: { map: { value: Tr.tex } },
        vertexColors: true,
        side: T.DoubleSide,
        vertexShader: "varying vec2 vU; varying vec3 vC; varying vec3 vN; void main(){ vU = uv; vC = color; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "uniform sampler2D map; varying vec2 vU; varying vec3 vC; varying vec3 vN;\nvoid main(){ vec3 c = vC;\n" +
          (leaf ? "vec4 t = texture2D(map, vU); if (t.a < 0.42) discard; c *= t.rgb;\n" : "") +
          (nor ? "gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0);" : "gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0);") +
          " }",
      });
    }
    var was = r.getRenderTarget();
    var cc = new T.Color();
    r.getClearColor(cc);
    var ca = r.getClearAlpha();
    var ac = r.autoClear;
    var tm = r.toneMapping;
    var sh = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = T.NoToneMapping;
    r.autoClear = false;
    [false, true].forEach(function (nor) {
      var t = nor ? impT.nor : impT.col;
      var ml = mat(true, nor);
      var mb = mat(false, nor);
      r.setRenderTarget(t);
      r.setClearColor(nor ? 0x8080ff : 0x3c4a22, 0);
      t.scissorTest = false;
      r.clear(true, true, true);
      IMP.forEach(function (k, i) {
        var g = new T.Group();
        var trunk = IM.Assets.geo(T, KIND[k[0]].trunk, "std");
        if (!cache[k[0] + 0]) cache[k[0] + 0] = leafGeo(k[0], 0);
        g.add(new T.Mesh(cache[k[0] + 0], ml));
        g.add(new T.Mesh(trunk, mb));
        g.rotation.y = k[1];
        sc.add(g);
        t.viewport.set(i * W, 0, W, H);
        r.setRenderTarget(t);
        r.render(sc, cam);
        sc.remove(g);
      });
      t.viewport.set(0, 0, W * 4, H);
      ml.dispose();
      mb.dispose();
    });
    r.setRenderTarget(was);
    r.setClearColor(cc, ca);
    r.autoClear = ac;
    r.toneMapping = tm;
    r.shadowMap.autoUpdate = sh;
    return impT;
  }
  /** list: {x,y,z,s,c(0..3),k,f}; ein Netz für den ganzen Wald */
  Tr.forest = function (list) {
    if (!Tr.on || !list.length) return null;
    var geo = new T.InstancedBufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    var A = new Float32Array(list.length * 4);
    var B = new Float32Array(list.length * 4);
    list.forEach(function (t, i) {
      A.set([t.x, t.y, t.z, t.s], i * 4);
      B.set([t.c, t.f ? -1 : 1, t.k, t.w || 0], i * 4);
    });
    geo.setAttribute("iA", new T.InstancedBufferAttribute(A, 4));
    geo.setAttribute("iB", new T.InstancedBufferAttribute(B, 4));
    geo.instanceCount = list.length;
    var ready = { value: 0 };
    var uC = { value: null };
    var uN = { value: null };
    var m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uC = uC;
      sh.uniforms.uN = uN;
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uSunV = Tr.uSun;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 iA;\nattribute vec4 iB;\nvarying vec2 vI;\nvarying vec3 vK;\nvarying vec3 vR;\nvarying vec3 vF;\nvarying float vFl;")
        .replace(
          "#include <begin_vertex>",
          "vec3 toC = cameraPosition - iA.xyz; vec3 fw = normalize(vec3(toC.x, 0.0, toC.z)); vec3 rt = vec3(fw.z, 0.0, -fw.x);\n" +
            "vec3 transformed = iA.xyz + rt*position.x*" + BOXW.toFixed(1) + "*iA.w + vec3(0.0, position.y*" + BOXH.toFixed(1) + "*iA.w - 0.4, 0.0);\n" +
            "vI = vec2((iB.x + 0.5 + (uv.x - 0.5)*iB.y*0.98)*0.25, uv.y); vR = rt; vF = fw; vFl = iB.y; vK = iB.z*vec3(1.0 + iB.w*0.42, 1.0 + max(iB.w, 0.0)*0.10, max(0.25, 1.0 - iB.w*0.3));"
        );
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uC;\nuniform sampler2D uN;\nuniform float uSnow;\nuniform vec3 uSunV;\nvarying vec2 vI;\nvarying vec3 vK;\nvarying vec3 vR;\nvarying vec3 vF;\nvarying float vFl;")
        .replace(
          "#include <map_fragment>",
          "vec4 tc = texture2D(uC, vI); { vec2 tq = vI*vec2(1024.0,384.0); vec2 ta = dFdx(tq); vec2 tb = dFdy(tq); float lod = max(0.0, 0.5*log2(max(dot(ta,ta), dot(tb,tb)))); if (tc.a*(1.0 + lod*0.22) < 0.45) discard; }\n" +
            "vec3 nn = texture2D(uN, vI).rgb*2.0 - 1.0; nn = normalize(vR*nn.x*vFl + vec3(0.0,1.0,0.0)*nn.y + vF*max(nn.z, 0.05));\n" +
            "diffuseColor.rgb = mix(tc.rgb*tc.rgb*vK, vec3(0.56,0.63,0.74), uSnow*0.85*smoothstep(0.25, 0.8, nn.y));"
        )
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(mat3(viewMatrix)*nn);\nvec3 geometryNormal = normal;");
    };
    m.customProgramCacheKey = function () {
      return "impostor2";
    };
    var mesh = new T.Mesh(geo, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    mesh.visible = false;
    mesh.name = "forest";
    // erst backen, wenn das Blattbild geladen ist
    (function wait(n) {
      if (Tr.tex.image && Tr.tex.image.width) {
        var t = bakeImpostors();
        uC.value = t.col.texture;
        uN.value = t.nor.texture;
        mesh.visible = true;
      } else if (n < 400) root.setTimeout(wait, 60, n + 1);
    })(0);
    return mesh;
  };

  /** barkMat: Material für den Stamm */
  Tr.parts = function (kind, far, barkMat) {
    if (!Tr.on || !KIND[kind]) return null;
    var k = kind + (far ? 1 : 0);
    if (!cache[k]) cache[k] = leafGeo(kind, far);
    var out = [[cache[k], leafMat(kind === "bush" ? 0.02 : 0.009)]];
    if (KIND[kind].trunk) out.push([IM.Assets.geo(T, KIND[kind].trunk, "std"), seeMat(barkMat)]);
    return out;
  };
})(typeof window !== "undefined" ? window : globalThis);
