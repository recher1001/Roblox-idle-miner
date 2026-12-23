/*
  zones.js - große Abenteuer-Gebiete neben der Hauptwelt
  =======================================================
  Jedes Gebiet hat eine eigene Landschaft (Höhe als Funktion), eigene
  Hindernisse, Bäume, Gras und Nebel. Solange man dort ist, wird die
  Hauptwelt nicht gezeichnet. Inhalte melden sich mit IM.Zones.def({...}) an.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play || !IM.Scenery) return;
  var G = IM.Game;
  var doc = root.document;
  var Zs = { cur: null, held: null };
  IM.Zones = Zs;
  var X = null;
  var T = null;
  var Q = 1;
  var defs = {};
  var order = [];
  var CELL = 4; // Raster des Geländes
  var CH = 80; // Kantenlänge eines Pflanzen-Blocks
  var RAD = 1.0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  Zs.smooth = smooth;
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function (a, b) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var v = s / 4294967296;
      return a === undefined ? v : a + (b - a) * v;
    };
  }
  Zs.rng = rng;
  function noise(x, z) {
    return IM.Scenery.noise(x, z);
  }
  /** Rauschen 0..1 aus mehreren Größen */
  Zs.fbm = function (x, z, oct) {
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
  };
  /** Abstand zu einem Weg aus Punkten [[x,z],...] */
  Zs.pathDist = function (pts, x, z) {
    var best = 1e9;
    for (var i = 0; i < pts.length - 1; i++) {
      var ax = pts[i][0];
      var az = pts[i][1];
      var dx = pts[i + 1][0] - ax;
      var dz = pts[i + 1][1] - az;
      var t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      var d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) best = d;
    }
    return best;
  };

  /**
   * d: { id, name, icon, text, ox, oz, R (begehbarer Radius), M (Rand mit Bergen),
   *      height(x,z), paint(x,z,h,ny) -> { c:[r,g,b], w:[Erde,Fels,Sand,Schnee], g: Gras 0..1 },
   *      spawn:[x,z,Blick], fog:[Farbe,Dichte], fogMix, water:{y,deep,shallow}, build(Z), tick(Z,dt,clock), lv }
   */
  Zs.def = function (d) {
    defs[d.id] = d;
    order.push(d.id);
  };
  Zs.list = function () {
    return order.map(function (id) {
      return defs[id];
    });
  };
  Zs.get = function (id) {
    return defs[id];
  };

  // ------------------------------------------------------------------
  // Material des Bodens
  // ------------------------------------------------------------------
  var groundMat = null;
  function groundMaterial() {
    if (groundMat) return groundMat;
    var tx = !!(IM.Tex && IM.Tex.on);
    var L = tx ? IM.Tex.L : null;
    var m = Q <= 0 ? new T.MeshLambertMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    m.onBeforeCompile = function (sh) {
      if (tx) sh.uniforms.uTx = IM.Tex.uTx;
      else sh.uniforms.uNz = { value: IM.Scenery.noiseTex() };
      sh.uniforms.uSnow = IM.Sky.uSnow;
      sh.uniforms.uWet = IM.Sky.uWet;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aW;\nvarying vec4 vW;\nvarying vec3 vWP;\nvarying vec3 vWN;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvW = aW;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normal;");
      var layer = function (w, col, l, pow, scale) {
        return tx
          ? "if (" + w + " > 0.01) { tt = txGet(" + l + ", q*" + scale + ", qx*" + scale + ", qy*" + scale + "); float k = smoothstep(0.0, 1.0, " + w + " + (tt.r-0.5)*1.4*" + w + "*(1.0-" + w + ")*2.0); base = mix(base, " + col + " * mix(1.0, tt.r*2.0, " + pow + "), k); bmp = mix(bmp, (tt.gb*2.0-1.0)*1.1, k); }\n"
          : "base = mix(base, " + col + ", " + w + ");\n";
      };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec4 vW;\nvarying vec3 vWP;\nvarying vec3 vWN;\nuniform float uSnow;\nuniform float uWet;\n" + (tx ? IM.Tex.GLSL : "uniform sampler2D uNz;\n"))
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\nvec3 base = diffuseColor.rgb; vec2 bmp = vec2(0.0); vec3 tt;\n" +
            (tx
              ? "vec2 q = vWP.xz; vec2 qx = dFdx(q); vec2 qy = dFdy(q);\n" +
                "tt = txGet(" + L.gras + ", q, qx, qy);\n" +
                (Q >= 2 ? "{ mat2 r = mat2(0.36,0.31,-0.31,0.36); tt = mix(tt, txGet(" + L.waldboden + ", r*q, r*qx, r*qy), 0.35); }\n" : "") +
                "base *= mix(1.0, tt.r*2.0, 0.85); bmp = (tt.gb*2.0-1.0)*0.8;\n"
              : "") +
            layer("vW.x", "vec3(0.25,0.165,0.095)", L && L.erde, "0.95", "1.0") +
            layer("vW.z", "vec3(0.62,0.48,0.29)", L && L.sand, "0.9", "1.0") +
            // Fels an Hängen seitlich projiziert
            (tx
              ? "if (vW.y > 0.01) { vec3 an = abs(normalize(vWN)); vec2 rp = (an.y > 0.75 ? vWP.xz : an.x > an.z ? vWP.zy : vWP.xy)*0.55; tt = txGet(" + L.fels + ", rp, dFdx(rp), dFdy(rp)); float k = smoothstep(0.0,1.0, vW.y + (tt.r-0.5)*2.4*vW.y*(1.0-vW.y)); base = mix(base, vec3(0.31,0.285,0.28)*mix(1.0,tt.r*2.0,0.95), k); bmp = mix(bmp, (tt.gb*2.0-1.0), k); }\n"
              : "base = mix(base, vec3(0.31,0.285,0.28), vW.y);\n") +
            layer("vW.w", "vec3(0.74,0.80,0.90)", L && L.sand, "0.35", "0.7") +
            (tx ? "" : "base *= 0.56 + 0.3*texture2D(uNz, vWP.xz*0.021).g + 0.3*texture2D(uNz, vec2(vWP.x*0.17, vWP.z*0.11)).b + 0.26*texture2D(uNz, vec2(vWP.x*0.62, vWP.z*0.36)).b;\n") +
            "base *= 1.0 - 0.25*uWet; base = mix(base, vec3(0.52,0.58,0.68), uSnow*0.8*(1.0-vW.w)*smoothstep(0.5,0.8,vWN.y));\n" +
            "diffuseColor.rgb = base;\n"
        );
      if (tx && Q > 0) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * vec3(bmp.x, 0.0, bmp.y));");
    };
    m.customProgramCacheKey = function () {
      return "zoneGround1" + (tx ? "t" : "") + Q;
    };
    groundMat = m;
    return m;
  }

  // ------------------------------------------------------------------
  // Gras: folgt dem Spieler, Höhe kommt aus einer Karte
  // ------------------------------------------------------------------
  /** fern = zweites, großes Feld aus einfachen Büscheln: die Wiese lebt auch von weitem */
  function buildGrass(Z, fern) {
    var n = (fern ? [0, 8000, 24000, 56000] : [0, 3200, 9000, 14000])[Q];
    if (!n || !X.renderer.capabilities.isWebGL2) return null;
    var src = X.grass();
    if (!src) return null;
    var g = new T.InstancedBufferGeometry();
    var from = fern ? X.fernGeo(false) : src.geometry;
    g.index = from.index;
    ["position", "color", "normal"].forEach(function (k) {
      g.setAttribute(k, from.attributes[k]);
    });
    var near = Q === 1 ? 56 : 80;
    var span = fern ? [0, 130, 180, 220][Q] : near;
    var a = new Float32Array(n * 4);
    var r = rng(fern ? 516 : 515);
    for (var i = 0; i < n; i++) {
      a[i * 4] = r(0, span);
      a[i * 4 + 1] = r(0, span);
      a[i * 4 + 2] = r(0, 6.283);
      a[i * 4 + 3] = r(0.75, 1.5);
    }
    g.setAttribute("aG", new T.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    var tex = new T.DataTexture(Z.gmap, Z.n, Z.n, T.RGBAFormat, T.FloatType);
    tex.minFilter = tex.magFilter = T.NearestFilter;
    tex.needsUpdate = true;
    var uni = { uMap: { value: tex }, uP: { value: new T.Vector4(0, 0, span, Z.n) }, uO: { value: new T.Vector4(Z.x0, Z.z0, 1 / CELL, 0) }, uTime: X.time, uSnow: IM.Sky.uSnow };
    var m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: T.DoubleSide });
    m.onBeforeCompile = function (sh) {
      Object.keys(uni).forEach(function (k) {
        sh.uniforms[k] = uni[k];
      });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aG;\nuniform highp sampler2D uMap;\nuniform vec4 uP;\nuniform vec4 uO;\nuniform float uTime;\nuniform float uSnow;\nvec4 zm(ivec2 c){ return texelFetch(uMap, clamp(c, ivec2(0), ivec2(int(uP.w)-1)), 0); }")
        .replace(
          "#include <begin_vertex>",
          "vec2 gp = uP.xy + mod(aG.xy - uP.xy + uP.z*0.5, uP.z) - uP.z*0.5;\n" +
            "vec2 gf = (gp - uO.xy)*uO.z; ivec2 gi = ivec2(floor(gf)); gf = fract(gf);\n" +
            "vec4 gm = mix(mix(zm(gi), zm(gi+ivec2(1,0)), gf.x), mix(zm(gi+ivec2(0,1)), zm(gi+ivec2(1,1)), gf.x), gf.y);\n" +
            "float gd = length(gp - uP.xy)/(uP.z*0.5); float den = floor(gm.g); float gs = aG.w * smoothstep(1.0, 0.72, gd) * smoothstep(0.25, 0.6, fract(aG.z*7.31)*0.35 + den/100.0*0.9 - 0.12)" + (fern ? " * smoothstep(0.60, 0.86, length(gp - uP.xy) / " + (near / 2).toFixed(1) + ")" : "") + ";\n" +
            "float cs = cos(aG.z); float sn = sin(aG.z); vec3 pp = position * vec3(gs, gs*1.15, gs);" + (fern ? " pp.xz *= 1.0 + smoothstep(35.0, 110.0, length(gp - cameraPosition.xz))*1.1;" : "") + " vec3 transformed = vec3(pp.x*cs - pp.z*sn, pp.y, pp.x*sn + pp.z*cs);\n" +
            "float hh = position.y*position.y*gs; transformed.x += (sin(uTime*1.9 + gp.x*0.11 + gp.y*0.07)*0.16 + sin(uTime*0.6+gp.x*0.02)*0.12)*hh; transformed.z += cos(uTime*1.5 + gp.y*0.09)*0.12*hh;\n" +
            "transformed += vec3(gp.x, gm.r - 0.05, gp.y); vColor.rgb = vec3(fract(gm.b), fract(gm.a), floor(gm.b)/100.0) * mix(0.5, 1.45, clamp(position.y*1.2, 0.0, 1.0)) * (0.85 + 0.3*fract(aG.z*3.7)); vColor.rgb = mix(vColor.rgb, vec3(0.56,0.63,0.74), uSnow*0.7);"
        );
      // Halme von hinten nicht dunkel machen
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 geometryNormal = normal;");
    };
    m.customProgramCacheKey = function () {
      return fern ? "zoneFern" + near : "zoneGrass2";
    };
    var mesh = new T.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.userData.uni = uni;
    return mesh;
  }

  // ------------------------------------------------------------------
  // Gebiet bauen
  // ------------------------------------------------------------------
  function Zone(d) {
    var Z = this;
    this.def = d;
    this.id = d.id;
    this.ox = d.ox;
    this.oz = d.oz;
    this.R = d.R;
    this.deep = false;
    this.solids = [];
    this.solids2 = [];
    this.all = [];
    this.grid = {};
    this.group = new T.Group(); // Inhalt in Weltkoordinaten
    this.group.visible = false;
    this.spots = [];
    this.prompts = [];
    this.flows = [];
    var half = d.R + (d.M || 150);
    var n = Math.ceil((half * 2) / CELL) + 1;
    this.n = n;
    this.x0 = d.ox - half;
    this.z0 = d.oz - half;
    this.half = half;
    var H = (this.H = new Float32Array(n * n));
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) H[j * n + i] = Math.max(0.3, d.height(i * CELL - half, j * CELL - half));
    this.buildGround();
    X.scene.add(this.group);
    if (d.water) {
      var wm = IM.Scenery.waterMaterial(d.water.deep, d.water.shallow);
      var w = new T.Mesh(new T.CircleGeometry(half * 1.35, 48), wm);
      w.rotation.x = -Math.PI / 2;
      w.position.set(d.ox, d.water.y, d.oz);
      w.receiveShadow = false;
      this.group.add(w);
    }
    this.grass = buildGrass(this);
    if (this.grass) this.group.add(this.grass);
    this.fern = buildGrass(this, true);
    if (this.fern) this.group.add(this.fern);
    this.plants = [];
    this.mg = new IM.Models.Merger();
    d.build(this);
    var solid = this.mg.build(true);
    solid.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = Q >= 1;
        o.receiveShadow = Q >= 1;
      }
    });
    this.group.add(solid);
    this.flushPlants();
    this.group.traverse(function (o) {
      o.updateMatrix();
      if (o !== Z.group && !o.userData.live) o.matrixAutoUpdate = false;
    });
    this.group.updateMatrixWorld(true);
  }
  Zone.prototype.floor = function (x, z) {
    var n = this.n;
    var fx = clamp((x - this.x0) / CELL, 0, n - 1.001);
    var fz = clamp((z - this.z0) / CELL, 0, n - 1.001);
    var i = Math.floor(fx);
    var j = Math.floor(fz);
    fx -= i;
    fz -= j;
    var H = this.H;
    var a = H[j * n + i];
    var b = H[j * n + i + 1];
    var c = H[(j + 1) * n + i];
    var d = H[(j + 1) * n + i + 1];
    // genau wie die Dreiecke im Netz (Diagonale b-c)
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  Zone.prototype.buildGround = function () {
    var n = this.n;
    var H = this.H;
    var d = this.def;
    var half = this.half;
    var N = new Float32Array(n * n * 3);
    var W = new Float32Array(n * n * 4);
    var C = new Float32Array(n * n * 3);
    var gm = (this.gmap = new Float32Array(n * n * 4));
    var i, j, k;
    var x0 = this.x0;
    var z0 = this.z0;
    for (j = 0; j < n; j++) {
      for (i = 0; i < n; i++) {
        k = j * n + i;
        var hl = H[j * n + Math.max(0, i - 1)];
        var hr = H[j * n + Math.min(n - 1, i + 1)];
        var hu = H[Math.max(0, j - 1) * n + i];
        var hd = H[Math.min(n - 1, j + 1) * n + i];
        var nx = (hl - hr) / (2 * CELL);
        var nz = (hu - hd) / (2 * CELL);
        var l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        N[k * 3] = nx * l;
        N[k * 3 + 1] = l;
        N[k * 3 + 2] = nz * l;
        var p = d.paint(i * CELL - half, j * CELL - half, H[k], l);
        W.set(p.w, k * 4);
        C.set(p.c, k * 3);
        gm[k * 4] = H[k];
        gm[k * 4 + 1] = Math.round(clamp(p.g, 0, 1) * 100) + 0.01;
        // Färbung der Halme: r, g < 1 als Nachkomma, b als Ganzzahl
        var t = p.t || [0.85, 0.95, 0.8];
        gm[k * 4 + 2] = Math.round(clamp(t[2], 0, 2) * 100) + clamp(t[0], 0.02, 0.98);
        gm[k * 4 + 3] = clamp(t[1], 0.02, 0.98);
      }
    }
    // in Stücke teilen, damit nur Sichtbares gezeichnet wird
    var step = Q <= 0 ? 2 : 1;
    var S = 32;
    var mat = groundMaterial();
    for (var cj = 0; cj < n - 1; cj += S) {
      for (var ci = 0; ci < n - 1; ci += S) {
        var mi = Math.floor(Math.min(S, n - 1 - ci) / step);
        var mj = Math.floor(Math.min(S, n - 1 - cj) / step);
        if (mi < 1 || mj < 1) continue;
        var vn = (mi + 1) * (mj + 1);
        var pos = new Float32Array(vn * 3);
        var nor = new Float32Array(vn * 3);
        var col = new Float32Array(vn * 3);
        var aw = new Float32Array(vn * 4);
        var idx = [];
        var v = 0;
        for (j = 0; j <= mj; j++) {
          for (i = 0; i <= mi; i++) {
            k = (cj + j * step) * n + ci + i * step;
            pos[v * 3] = x0 + (ci + i * step) * CELL;
            pos[v * 3 + 1] = H[k];
            pos[v * 3 + 2] = z0 + (cj + j * step) * CELL;
            nor.set(N.subarray(k * 3, k * 3 + 3), v * 3);
            col.set(C.subarray(k * 3, k * 3 + 3), v * 3);
            aw.set(W.subarray(k * 4, k * 4 + 4), v * 4);
            if (i < mi && j < mj) {
              var q = v;
              var dn = v + mi + 1;
              idx.push(q, dn, q + 1, q + 1, dn, dn + 1);
            }
            v++;
          }
        }
        var g = new T.BufferGeometry();
        g.setAttribute("position", new T.BufferAttribute(pos, 3));
        g.setAttribute("normal", new T.BufferAttribute(nor, 3));
        g.setAttribute("color", new T.BufferAttribute(col, 3));
        g.setAttribute("aW", new T.BufferAttribute(aw, 4));
        g.setIndex(idx);
        g.computeBoundingSphere();
        var m = new T.Mesh(g, mat);
        m.receiveShadow = Q >= 1;
        this.group.add(m);
      }
    }
  };
  /** Hindernis, Gebietskoordinaten, y relativ zum Boden an der Mitte */
  Zone.prototype.solid = function (x0, y0, z0, x1, y1, z1, o) {
    var s = { x0: x0 + this.ox, y0: y0, z0: z0 + this.oz, x1: x1 + this.ox, y1: y1, z1: z1 + this.oz, noRay: !!(o && o.noRay) };
    this.all.push(s);
    for (var i = Math.floor((s.x0 - 2) / 12); i <= Math.floor((s.x1 + 2) / 12); i++)
      for (var j = Math.floor((s.z0 - 2) / 12); j <= Math.floor((s.z1 + 2) / 12); j++) {
        var k = i + "," + j;
        (this.grid[k] || (this.grid[k] = [])).push(s);
      }
    return s;
  };
  var NONE = [];
  Zone.prototype.at = function (x, z) {
    return this.grid[Math.floor(x / 12) + "," + Math.floor(z / 12)] || NONE;
  };
  Zone.prototype.near = function (P) {
    if (this.lx !== undefined && Math.abs(P.x - this.lx) + Math.abs(P.z - this.lz) < 6) return;
    this.lx = P.x;
    this.lz = P.z;
    var out = [];
    for (var i = 0; i < this.all.length; i++) {
      var s = this.all[i];
      if (s.x1 > P.x - 32 && s.x0 < P.x + 32 && s.z1 > P.z - 32 && s.z0 < P.z + 32) out.push(s);
    }
    this.solids = out;
  };
  Zone.prototype.h = function (x, z) {
    return this.floor(x + this.ox, z + this.oz);
  };

  // ---- Pflanzen in Blöcken: nah genau, fern einfach ----
  /** o: { near:[[geo,mat]..], far:[[geo,mat]..] oder null, list:[{x,z,s,ry,...}], dist, shadow, solid(r,h) } */
  Zone.prototype.scatter = function (o) {
    this.plants.push(o);
  };
  Zone.prototype.flushPlants = function () {
    var Z = this;
    this.blocks = [];
    var m4 = new T.Matrix4();
    var q = new T.Quaternion();
    var e = new T.Euler();
    var p = new T.Vector3();
    var s = new T.Vector3();
    var c = new T.Color();
    this.plants.forEach(function (o) {
      var by = {};
      o.list.forEach(function (it) {
        var k = Math.floor(it.x / CH) + "," + Math.floor(it.z / CH);
        (by[k] || (by[k] = [])).push(it);
        if (o.solid) {
          var r = o.solid[0] * it.s;
          var y = Z.h(it.x, it.z);
          Z.solid(it.x - r, y - 2, it.z - r, it.x + r, y + o.solid[1] * it.s, it.z + r, { noRay: true });
        }
      });
      Object.keys(by).forEach(function (k) {
        var L = by[k];
        var mat = new Float32Array(L.length * 16);
        var col = new Float32Array(L.length * 3);
        var y0 = 1e9;
        var y1 = -1e9;
        L.forEach(function (it, i) {
          e.set(it.rx || 0, it.ry || 0, it.rz || 0);
          q.setFromEuler(e);
          var y = it.y === undefined ? Z.h(it.x, it.z) - (o.sink || 0) * it.s : it.y;
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
          p.set(it.x + Z.ox, y, it.z + Z.oz);
          s.set(it.s, it.sy || it.s, it.s);
          m4.compose(p, q, s);
          m4.toArray(mat, i * 16);
          c.setHex(it.c === undefined ? 0xffffff : it.c);
          if (it.k) c.multiplyScalar(it.k);
          col[i * 3] = c.r;
          col[i * 3 + 1] = c.g;
          col[i * 3 + 2] = c.b;
        });
        var im = new T.InstancedBufferAttribute(mat, 16);
        var ic = new T.InstancedBufferAttribute(col, 3);
        var ij = k.split(",");
        var B = { x: (+ij[0] + 0.5) * CH + Z.ox, z: (+ij[1] + 0.5) * CH + Z.oz, y: (y0 + y1) / 2 + 6, r: CH * 0.75 + (o.tall || 14), dist: o.dist || 120, max: o.max || 900, near: [], far: [] };
        function mk(arr, out, shadow) {
          (arr || []).forEach(function (gm) {
            if (!gm[0]) return;
            var me = new T.InstancedMesh(gm[0], gm[1], 1);
            me.instanceMatrix = im;
            me.instanceColor = ic;
            me.count = L.length;
            me.frustumCulled = false;
            me.visible = false;
            me.castShadow = !!shadow && Q >= 1;
            me.receiveShadow = Q >= 1;
            if (gm[2]) me.customDepthMaterial = gm[2];
            Z.group.add(me);
            out.push(me);
          });
        }
        mk(o.near, B.near, o.shadow !== false);
        if (o.far) mk(o.far, B.far, false);
        else B.max = Math.min(B.max, B.dist);
        Z.blocks.push(B);
      });
    });
    this.plants = [];
  };
  var fr = null;
  var pm = null;
  var sph = null;
  Zone.prototype.cull = function () {
    var cam = X.camera;
    if (!fr) {
      fr = new T.Frustum();
      pm = new T.Matrix4();
      sph = new T.Sphere();
    }
    cam.updateMatrixWorld();
    pm.multiplyMatrices(cam.projectionMatrix, pm.copy(cam.matrixWorld).invert());
    fr.setFromProjectionMatrix(pm);
    var cx = cam.position.x;
    var cz = cam.position.z;
    var qk = [0.45, 0.75, 1, 1.35][Q];
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      var d = Math.hypot(B.x - cx, B.z - cz) - CH * 0.7;
      sph.center.set(B.x, B.y, B.z);
      sph.radius = B.r;
      var vis = d < B.max * qk && (d < 30 || fr.intersectsSphere(sph));
      var near = d < B.dist * qk || !B.far.length;
      var st = !vis ? 0 : near ? 1 : 2;
      if (st === B.st) continue;
      B.st = st;
      var k;
      for (k = 0; k < B.near.length; k++) B.near[k].visible = st === 1;
      for (k = 0; k < B.far.length; k++) B.far[k].visible = st === 2;
    }
  };

  // ---- Bewegung (aus world3d.stepPlayer) ----
  Zone.prototype.toSpawn = function (pl) {
    var s = this.respawn || this.def.spawn;
    pl.p.set(s[0] + this.ox, this.h(s[0], s[1]) + 0.2, s[1] + this.oz);
    pl.v.set(0, 0, 0);
    pl.climbing = false;
    pl.face = s[2] || 0;
    X.cam.yaw = (s[2] || 0) + Math.PI;
    this.lx = undefined;
    this.near(pl.p);
  };
  Zone.prototype.wet = function (P) {
    var w = this.def.water;
    return w ? w.y - this.floor(P.x, P.z) : -9;
  };
  Zone.prototype.drag = function (P) {
    var d = this.wet(P);
    return d > 0.6 && P.y < this.def.water.y + 0.6 ? 0.62 : 1;
  };
  Zone.prototype.walk = function (P, ox, oz) {
    // Rand des Gebiets
    var dx = P.x - this.ox;
    var dz = P.z - this.oz;
    var r = Math.hypot(dx, dz);
    if (r > this.R) {
      P.x = this.ox + (dx / r) * this.R;
      P.z = this.oz + (dz / r) * this.R;
    }
    var f1 = this.floor(P.x, P.z);
    var w = this.def.water;
    var deepW = w && w.y - f1 > 5.5;
    if (f1 > P.y + 0.02 || deepW) {
      var f0 = this.floor(ox, oz);
      var run = Math.hypot(P.x - ox, P.z - oz);
      // zu steil oder zu tiefes Wasser: an der Seite entlang rutschen
      if ((f1 - f0 > run * 1.25 && f1 > P.y + 0.02) || (deepW && f1 < f0)) {
        var bx = P.x;
        P.x = ox;
        var fz = this.floor(P.x, P.z);
        if (deepW ? w.y - fz > 5.5 : fz - f0 > Math.abs(P.z - oz) * 1.25 + 0.001) {
          P.z = oz;
          P.x = bx;
          var fx = this.floor(P.x, P.z);
          if (deepW ? w.y - fx > 5.5 : fx - f0 > Math.abs(P.x - ox) * 1.25 + 0.001) P.x = ox;
        }
        f1 = this.floor(P.x, P.z);
      }
    }
  };
  Zone.prototype.land = function (P, V, pl, wasG) {
    var f = this.floor(P.x, P.z);
    var w = this.def.water;
    // schwimmen: im tiefen Wasser oben bleiben
    if (w && w.y - f > 3.4) f = w.y - 3.4;
    if (P.y <= f + 0.001 || (wasG && V.y <= 0 && P.y - f < 0.9)) {
      P.y = f;
      if (V.y < 0) V.y = 0;
      pl.onGround = true;
    }
  };
  Zone.prototype.camera = function (p) {
    var f = this.floor(p.x, p.z) + 1.3;
    if (this.def.water) f = Math.max(f, this.def.water.y + 1);
    if (p.y < f) p.y = f;
  };
  /** Marke für Tipps, Karte und Pfeile */
  Zone.prototype.spot = function (id, x, z, name, icon) {
    var s = { id: id, x: x + this.ox, z: z + this.oz, y: this.h(x, z), name: name, icon: icon };
    this.spots.push(s);
    return s;
  };
  Zone.prototype.model = function (name, x, z, ry, s, sinkOrY) {
    var g = IM.Play.model(name);
    var y = this.h(x, z);
    g.position.set(x + this.ox, y - (sinkOrY || 0), z + this.oz);
    g.rotation.y = ry || 0;
    if (s) g.scale.setScalar(s);
    g.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = Q >= 1;
        o.receiveShadow = Q >= 1;
      }
    });
    this.group.add(g);
    return g;
  };
  /** Kreis ohne Pflanzen? */
  Zone.prototype.free = function (x, z, m) {
    for (var i = 0; i < this.spots.length; i++) if (Math.hypot(this.spots[i].x - this.ox - x, this.spots[i].z - this.oz - z) < (this.spots[i].r || 12) + (m || 0)) return false;
    return true;
  };

  // ------------------------------------------------------------------
  // Bausteine für alle Gebiete
  // ------------------------------------------------------------------
  function lin(h) {
    return [16, 8, 0].map(function (s) {
      var c = ((h >> s) & 255) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
  }
  Zs.lin = lin;
  /**
   * Bodenfarbe: a/b Grastöne, dry trocken/hoch, way(x,z) Abstand zum Weg, wayW Breite,
   * water Wasserhöhe, snow Höhe ab der Schnee liegt, bare [[x,z,r]] Erdkreise, forest(x,z) 0..1 dunkler Waldboden, sand Höhe
   */
  Zs.painter = function (o) {
    var A = lin(o.a);
    var B = lin(o.b);
    var D = lin(o.dry || o.b);
    var F = lin(o.floor || 0x4a4a20);
    var sd = (o.seed || 1) * 13.7;
    return function (x, z, h, ny) {
      var n = Zs.fbm(x * 0.025 + sd, z * 0.025 - sd, 3);
      var n2 = Zs.fbm(x * 0.11 + sd, z * 0.11, 2);
      var k = smooth(0.3, 0.7, n);
      var d = smooth(o.dryAt || 24, (o.dryAt || 24) + 40, h) * 0.7 + smooth(0.62, 0.8, n2) * 0.25;
      var c = [0, 1, 2].map(function (i) {
        var v = A[i] + (B[i] - A[i]) * k;
        return (v + (D[i] - v) * d) * (0.86 + 0.28 * n2);
      });
      var g = 1;
      var fo = o.forest ? o.forest(x, z) : 0;
      if (fo > 0)
        for (var i = 0; i < 3; i++) c[i] += (F[i] - c[i]) * fo * 0.75;
      var dirt = fo * smooth(0.5, 0.75, n2) * 0.7;
      if (o.way) {
        var w = o.way(x, z) + (n2 - 0.5) * 3.2;
        dirt = Math.max(dirt, 1 - smooth(o.wayW * 0.55, o.wayW * 1.15, w));
      }
      (o.bare || []).forEach(function (b) {
        dirt = Math.max(dirt, (1 - smooth(b[2] * 0.7, b[2] * 1.25, Math.hypot(x - b[0], z - b[1]) + (n2 - 0.5) * 7)) * 0.9);
      });
      var rock = smooth(0.84, 0.7, ny + (n2 - 0.5) * 0.12);
      var sand = 0;
      if (o.water !== undefined) sand = 1 - smooth(o.water + 0.4, o.water + (o.beach || 1.6), h + (n2 - 0.5) * 1.2);
      var snow = 0;
      if (o.snow !== undefined) snow = smooth(o.snow, o.snow + 9, h + (n - 0.5) * 16) * smooth(0.55, 0.78, ny);
      g = (1 - smooth(0.15, 0.5, dirt)) * (1 - smooth(0.1, 0.4, rock)) * (1 - smooth(0.1, 0.35, sand)) * (1 - smooth(0.2, 0.6, snow)) * (o.grass === undefined ? 1 : o.grass) * (1 - fo * 0.55);
      // Farbe der Halme passend zum Boden
      var t = c;
      return { c: c, w: [dirt, rock, sand, snow], g: g, t: t };
    };
  };
  var kit = null;
  /** Pflanzen und Steine als [[Geometrie, Material]] */
  Zs.kit = function () {
    if (kit) return kit;
    var As = IM.Assets;
    var am = As.mats(T, Q);
    var plant = IM.Scenery.plantMaterial(0.009, "zt");
    var still = IM.Scenery.plantMaterial(0, "z0");
    var rock = IM.Scenery.rockMaterial();
    var K = (kit = {});
    function asset(name, mat) {
      return ["std", "metal", "glow", "gloss", "fix"]
        .map(function (p) {
          var g = As.has(name) && As.geo(T, name, p);
          return g ? [g, p === "std" ? mat || am.std : am[p]] : null;
        })
        .filter(Boolean);
    }
    K.asset = asset;
    function low(name) {
      return asset(As.has(name + "_l") ? name + "_l" : name, plant);
    }
    var old = { oak: "oak", oak2: "oak2", blossom: "blossom", herbst: "oak2", herbst2: "oak", pine: "pine", bush: "bush" };
    var far = { oak: "oakFar", oak2: "oakFar", blossom: "blossomFar", herbst: "oakFar", herbst2: "oakFar", pine: "pineFar", bush: "" };
    Object.keys(old).forEach(function (k) {
      var on = IM.Trees && IM.Trees.on;
      K[k] = {
        near: on ? IM.Trees.parts(k, false, plant) : low(old[k]),
        far: on ? IM.Trees.parts(k, true, plant) : far[k] ? asset(far[k], plant) : null,
        dist: k === "bush" ? 60 : 85,
        max: k === "bush" ? 230 : 900,
        shadow: true,
        solid: k === "bush" ? null : [0.55, 9],
        sink: 0.25,
        tall: 16,
      };
    });
    K.palm = { near: asset("palm", plant), far: null, dist: 700, solid: [0.5, 9], sink: 0.2, tall: 12 };
    K.rock = { near: asset("rock", rock), far: asset("rock_l", rock), dist: 90, max: 500, solid: [0.85, 0.75], sink: 0.12, tall: 4 };
    K.rock2 = { near: asset("rock2", rock), far: asset("rock2_l", rock), dist: 90, max: 700, solid: [0.85, 1.0], sink: 0.12, tall: 6 };
    K.stump = { near: asset("stump", still), dist: 130, solid: [0.8, 1.6], sink: 0.1, tall: 3 };
    K.log = { near: asset("log", still), dist: 160, solid: [1.1, 1.4], sink: 0.1, tall: 3 };
    K.fern = { near: asset("fern", IM.Scenery.plantMaterial(0, "z0")), dist: 85, shadow: false, tall: 2 };
    K.flower = { near: asset("flower", still), dist: 75, shadow: false, tall: 2 };
    K.mushroom = { near: asset("mushroom"), dist: 90, shadow: false, tall: 2 };
    K.iceSpike = { near: asset("iceSpike"), dist: 420, solid: [1.1, 4], tall: 8 };
    K.crystal = { near: asset("crystal"), dist: 300, solid: [0.9, 3], tall: 5 };
    K.ruinPillar = { near: asset("ruinPillar"), dist: 400, solid: [1.1, 8], tall: 9 };
    K.pal = asset("palisade");
    /** specs: [Art, Anzahl, Größe von, bis, Abstand, Farben?] */
    K.sow = function (z, r, ok, specs, range) {
      specs.forEach(function (s) {
        var k = K[s[0]];
        if (!k || !k.near.length) return;
        var n = Math.round(s[1] * (Q <= 0 ? 0.45 : Q === 1 ? 0.75 : 1));
        var list = [];
        for (var g = 0; g < n * 14 && list.length < n; g++) {
          var x = r(-range, range);
          var zz = r(-range, range);
          var dens = Zs.fbm(x * 0.02 + s[0].length * 3, zz * 0.02 + 7, 2);
          if (s[4] > 0 && dens < 0.42 + r(-0.12, 0.12)) continue;
          if (!ok(x, zz, s[4])) continue;
          var h = z.h(x, zz);
          var w = z.def.water;
          if (w && h < w.y + 0.9) continue;
          var sl = Math.max(Math.abs(z.h(x + 2, zz) - z.h(x - 2, zz)), Math.abs(z.h(x, zz + 2) - z.h(x, zz - 2))) / 4;
          if (sl > (s[0].indexOf("rock") === 0 ? 2.5 : 0.95)) continue;
          var sc = r(s[2], s[3]);
          list.push({ x: x, z: zz, s: sc, sy: sc * r(0.9, 1.12), ry: r(0, 6.283), rx: r(-0.05, 0.05), rz: r(-0.05, 0.05), k: r(0.85, 1.12), c: s[5] ? s[5][Math.floor(r() * s[5].length)] : undefined });
        }
        var o = {};
        Object.keys(k).forEach(function (q) {
          o[q] = k[q];
        });
        if (s[2] >= 3) o.max = 1000;
        o.list = list;
        z.scatter(o);
      });
    };
    return K;
  };
  /** Lagerfeuer mit Flamme */
  Zs.fire = function (z, x, zz, s, col) {
    s = s || 1;
    z.model("campfire", x, zz, 0, s, 0.05);
    var y = z.h(x, zz);
    z.solid(x - 1.3 * s, y - 1, zz - 1.3 * s, x + 1.3 * s, y + 1, zz + 1.3 * s, { noRay: true });
    return Zs.flame(z.group, x + z.ox, y + 0.3, zz + z.oz, s, col);
  };
  var flameMats = {};
  Zs.flame = function (parent, x, y, z, s, col) {
    if (IM.Audio && IM.Audio.place) IM.Audio.place("feuer", x, z); // knistert
    var key = col || 0xff7a1a;
    if (!flameMats[key]) {
      flameMats[key] = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: X.time, uC: { value: new T.Color(key) } },
        vertexShader: "varying vec2 vUv; varying float vS; void main(){ vUv=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vS=c.x+c.z; float s=length(modelMatrix[0].xyz); vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); vec3 p=c.xyz+r*position.x*s+vec3(0.,position.y*s,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }",
        fragmentShader:
          "varying vec2 vUv; varying float vS; uniform float uTime; uniform vec3 uC; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ vec2 p=vUv; p.x=(p.x-.5)*2.; float t=uTime*2.2+vS; float w=n(vec2(p.x*2.+vS,p.y*3.-t))*.6+n(vec2(p.x*5.,p.y*6.-t*1.9))*.4; p.x+=(w-.5)*.75*p.y; float r=abs(p.x)/(.62*pow(1.-p.y,.7)+.02); float a=(1.-smoothstep(.45,1.,r+(w-.45)*1.1*p.y))*smoothstep(0.,.08,p.y)*(1.-smoothstep(.55,1.,p.y)); vec3 c=mix(uC,vec3(1.,.95,.6),smoothstep(.75,0.,r+p.y*.6)); gl_FragColor=vec4(c*a*2.4,a); }",
      });
    }
    var g = new T.PlaneGeometry(3, 4.4);
    g.translate(0, 2.2, 0);
    var m = new T.Mesh(g, flameMats[key]);
    m.position.set(x, y, z);
    m.scale.setScalar(s || 1);
    m.renderOrder = 3;
    parent.add(m);
    return m;
  };

  // ------------------------------------------------------------------
  // Rein und raus
  // ------------------------------------------------------------------
  var hidden = null; // Gruppe mit der Hauptwelt
  var oldRemove = null;
  function hideMain(on) {
    if (on && !hidden) {
      hidden = new T.Group();
      hidden.visible = false;
      X.scene.children.slice().forEach(function (o) {
        if (o.userData.keep || o.isLight || o === X.dynGroup || o.isCamera || isZoneGroup(o)) return;
        if (o.userData.main) hidden.add(o);
      });
      X.scene.add(hidden);
      oldRemove = X.scene.remove;
      X.scene.remove = function (o) {
        if (arguments.length === 1 && o && o.parent === hidden && hidden) hidden.remove(o);
        else oldRemove.apply(X.scene, arguments);
        return X.scene;
      };
    } else if (!on && hidden) {
      delete X.scene.remove;
      var h = hidden;
      hidden = null;
      X.scene.remove(h);
      h.children.slice().forEach(function (o) {
        X.scene.add(o);
      });
    }
  }
  function isZoneGroup(o) {
    return order.some(function (id) {
      return defs[id].zone && defs[id].zone.group === o;
    });
  }
  function show(Z) {
    order.forEach(function (id) {
      if (defs[id].zone) defs[id].zone.group.visible = defs[id].zone === Z;
    });
    hideMain(!!Z);
    Zs.cur = Z;
    doc.body.classList.toggle("inzone", !!Z);
    if (X.renderer.shadowMap) X.renderer.shadowMap.needsUpdate = true;
  }
  var fade = null;
  var going = 0;
  function curtain(text, fn, id) {
    if (!fade) {
      fade = doc.createElement("div");
      fade.className = "zone-fade";
      doc.getElementById("app").appendChild(fade);
    }
    going = 1;
    fade.innerHTML = text;
    fade.classList.add("on");
    function open() {
      root.setTimeout(function () {
        going = 0;
        fade.classList.remove("on");
      }, 420);
    }
    root.setTimeout(function () {
      // erst jetzt bauen: so sieht man den Titel statt eines Ruckelns
      need(id, function (ok) {
        if (!ok) {
          IM.UI.toast("📡 Das Gebiet konnte nicht geladen werden. Prüfe dein Internet und versuch es nochmal.", "warn");
          return open();
        }
        try {
          fn();
        } catch (e) {
          if (root.console) root.console.error(e);
        }
        open();
      });
    }, 340);
  }
  // Die Modelle der Gebiete kommen erst nach dem Start: so ist das Spiel schneller da
  var PACK = { wald: "assets_wald", kueste: "assets_kueste", frost: "assets_frost", vulkan: "assets_vulkan" };
  function need(id, cb) {
    if (!id || !PACK[id]) return cb(true);
    IM.World.late(PACK[id], cb);
  }
  var ahead = 0;
  function loadAhead(dt) {
    if (ahead < 0) return;
    ahead += dt;
    if (ahead < 12) return;
    ahead = -1;
    // nacheinander, damit nichts ruckelt
    var l = ["assets_shop", "assets_kraefte", PACK.wald, PACK.kueste, PACK.frost, "assets_fische", PACK.vulkan];
    (function next() {
      if (!l.length) return;
      IM.World.late(l.shift(), function (ok) {
        if (ok) root.setTimeout(next, 4000);
        else ahead = 0;
      });
    })();
  }
  Zs.going = function () {
    return !!going;
  };
  /** warum ein Gebiet noch zu ist ("" = offen); Wald, Küste, Frost und Vulkan regelt story.js */
  function lockText(d) {
    if (Zs.free) return "";
    var s = IM.Story ? IM.Story.lock(d.id) : null;
    if (s !== null) return s;
    return d.lv && (G.data.PlayerLevel || 1) < d.lv ? "ab Level " + d.lv : "";
  }
  /** Gebiet betreten; at = Marke im Gebiet (optional) */
  Zs.enter = function (id, at) {
    var d = defs[id];
    if (!X || !d || going || IM.Play.busy() || IM.World.mineView || IM.Play.mode()) return false;
    var shut = lockText(d);
    if (shut) {
      IM.UI.toast("🔒 " + d.icon + " " + d.name + " öffnet sich " + shut + ".", "warn");
      return false;
    }
    if (IM.Brawl) IM.Brawl.dropCarry("leave");
    IM.Play.dismount(true);
    if (IM.Audio) IM.Audio.sfx("bigwhoosh", 0.5);
    curtain("<b>" + d.icon + " " + d.name + "</b><span>" + d.text + "</span>", function () {
      if (!d.zone) d.zone = new Zone(d);
      show(d.zone);
      d.zone.toSpawn(X.player);
      if (at) {
        var s = d.zone.spots.filter(function (q) {
          return q.id === at;
        })[0];
        if (s) {
          X.player.p.set(s.x + (s.dx || 0), 0, s.z + (s.dz || 9));
          X.player.p.y = d.zone.floor(X.player.p.x, X.player.p.z) + 0.2;
          d.zone.lx = undefined;
          d.zone.near(X.player.p);
        }
      }
      if (d.enter) d.enter(d.zone);
      if (Zs.onEnter) Zs.onEnter(id);
    }, id);
    return true;
  };
  Zs.leave = function (fast) {
    var Z = Zs.cur || Zs.held;
    if (!Z) return false;
    function go() {
      show(null);
      Zs.held = null;
      if (IM.Brawl) IM.Brawl.dropCarry("leave");
      if (Math.hypot(X.player.p.x, X.player.p.z) > 900) {
        X.player.p.set(GATE[0] - 9, 0.1, GATE[1]);
        X.player.v.set(0, 0, 0);
        X.player.face = -Math.PI / 2;
        X.cam.yaw = Math.PI / 2;
      }
    }
    if (fast) go();
    else {
      if (going) return false;
      if (IM.Audio) IM.Audio.sfx("bigwhoosh", 0.5);
      curtain("<b>⛏️ Zurück zur Mine</b>", go);
    }
    return true;
  };
  /** nach einem Teleport: Gebiet sofort verlassen, sonst hält einen der Rand fest */
  Zs.moved = function () {
    var Z = Zs.cur;
    if (Z && Math.hypot(X.player.p.x - Z.ox, X.player.p.z - Z.oz) > Z.R + 30) Zs.leave(true);
  };
  Zs.tick = function (dt, clock) {
    if (!X) return;
    loadAhead(dt);
    var P = X.player.p;
    var other = IM.Play.busy() || IM.World.mineView;
    if (Zs.cur && other) {
      // Kampf in der Arena oder Film: kurz die Hauptwelt zeigen
      Zs.held = Zs.cur;
      show(null);
    } else if (!Zs.cur && Zs.held && !other) {
      var h = Zs.held;
      Zs.held = null;
      if (Math.hypot(P.x - h.ox, P.z - h.oz) < h.R + 60) show(h);
    }
    var Z = Zs.cur;
    if (Z && hidden) {
      // neu gebaute Teile der Hauptwelt (z. B. Schacht freigeschaltet) auch ausblenden
      var ch = X.scene.children;
      for (var ci = ch.length - 1; ci >= 0; ci--) if (ch[ci].userData.main) hidden.add(ch[ci]);
    }
    if (!Z) {
      // aus Versehen draußen gelandet
      if (!other && !going && Math.abs(P.x) + Math.abs(P.z) > 1400) {
        // z. B. zu einem Spieler im Rivalental teleportiert
        var to = order.filter(function (id) {
          return Math.hypot(P.x - defs[id].ox, P.z - defs[id].oz) < defs[id].R + 40;
        })[0];
        if (to && PACK[to] && !defs[to].zone && !IM.World.lateOk(PACK[to])) {
          need(to, function () {});
          return;
        }
        if (to) {
          var d = defs[to];
          if (!d.zone) d.zone = new Zone(d);
          show(d.zone);
          P.y = d.zone.floor(P.x, P.z) + 0.3;
          X.player.v.set(0, 0, 0);
          if (d.enter) d.enter(d.zone);
          if (Zs.onEnter) Zs.onEnter(to);
        } else {
          P.set(GATE[0] - 9, 0.1, GATE[1]);
          X.player.v.set(0, 0, 0);
        }
      }
      return;
    }
    if (Math.hypot(P.x - Z.ox, P.z - Z.oz) > Z.R + 60) {
      Zs.leave(true);
      return;
    }
    Z.near(P);
    if (Z.grass) {
      Z.grass.userData.uni.uP.value.x = P.x;
      Z.grass.userData.uni.uP.value.y = P.z;
      Z.fern.userData.uni.uP.value.x = P.x;
      Z.fern.userData.uni.uP.value.y = P.z;
    }
    if (Z.def.tick) Z.def.tick(Z, dt, clock);
  };
  /** nach der Kamera, vor dem Zeichnen */
  Zs.late = function () {
    var Z = Zs.cur;
    if (!Z) return;
    Z.cull();
    var f = Z.def.fog;
    if (f && X.scene.fog) {
      if (!Z.fogC) Z.fogC = new T.Color(f[0]);
      var lum = X.scene.fog.color.r * 0.3 + X.scene.fog.color.g * 0.6 + X.scene.fog.color.b * 0.1;
      var fc = Z.fogC;
      var k = f[2] === undefined ? 0.5 : f[2];
      var s = clamp(lum * 1.35, 0.05, 1.1);
      X.scene.fog.color.setRGB(X.scene.fog.color.r * (1 - k) + fc.r * s * k, X.scene.fog.color.g * (1 - k) + fc.g * s * k, X.scene.fog.color.b * (1 - k) + fc.b * s * k);
      X.scene.fog.density = Math.max(X.scene.fog.density, f[1]);
    }
  };
  Zs.prompt = function (P) {
    var Z = Zs.cur;
    if (!Z || IM.Play.busy() || going) return null;
    var best = null;
    for (var i = 0; i < Z.prompts.length; i++) {
      var q = Z.prompts[i](P);
      if (q && (!best || q.d < best.d)) best = q;
    }
    return best;
  };

  // ------------------------------------------------------------------
  // Tor in der Hauptwelt und Karte
  // ------------------------------------------------------------------
  var GATE = [40, 24];
  Zs.GATE = GATE;
  Zs.mapHtml = function () {
    return (
      '<div class="popup zone-map"><h2>🗺️ Wohin?</h2><div class="zm-list">' +
      (Zs.cur ? '<button class="zm" data-action="zoneHome"><i>⛏️</i><b>Deine Mine</b><span>Zurück nach Hause</span></button>' : "") +
      Zs.list()
        .map(function (d) {
          var lock = lockText(d);
          var here = Zs.cur && Zs.cur.id === d.id;
          var note = Zs.note ? Zs.note(d.id) : "";
          return '<button class="zm z-' + d.id + (lock ? " lock" : "") + '" data-action="zoneGo" data-arg="' + d.id + '"' + ' style="background-image:linear-gradient(180deg,rgba(12,18,44,.1) 25%,rgba(12,18,44,.88)),url(img/zone_' + d.id + '.webp)"'  + (here ? " disabled" : "") + "><i>" + (lock ? "🔒" : d.icon) + "</i><b>" + d.name + "</b><span>" + (lock ? lock : here ? "Hier bist du" : d.text) + "</span>" + (note && !lock ? "<em>" + note + "</em>" : "") + "</button>";
        })
        .join("") +
      '</div><div class="btns">' + IM.UI.h.btn("btn-blue btn-big", "Zu", "popupClose") + "</div></div>"
    );
  };
  Zs.openMap = function () {
    IM.UI.popup(Zs.mapHtml(), { front: true });
  };
  /** Tor nach Hause in einem Gebiet */
  Zone.prototype.homeGate = function (x, z, ry) {
    IM.Isles.gate(this.group, x + this.ox, this.h(x, z) - 0.1, z + this.oz, ry, 0xffd060, 0xff6a2a);
    var s = this.spot("gate", x, z, "Tor nach Hause", "⛏️");
    s.r = 14;
    var y = s.y;
    this.prompts.push(function (P) {
      var d = Math.hypot(P.x - s.x, P.z - s.z);
      return d < 8 ? { id: "zhome", action: "Reisen", object: "🗺️ Reise-Tor", hold: 0, x: s.x, y: y + 7, z: s.z, d: d, run: Zs.openMap } : null;
    });
    return s;
  };
  IM.Play.place({
    id: "gate",
    icon: "🗺️",
    name: "Reise-Tor",
    text: "In andere Gebiete reisen",
    x: GATE[0],
    z: GATE[1],
    ly: 13,
    tx: -10,
    tz: 0,
    build: function (x) {
      IM.Isles.gate(x.scene, GATE[0], 0, GATE[1], -Math.PI / 2, 0xffd060, 0x2ac86a);
      IM.World.addSolid(GATE[0] - 1.2, 0, GATE[1] - 6, GATE[0] + 1.2, 11, GATE[1] - 4, { noRay: true });
      IM.World.addSolid(GATE[0] - 1.2, 0, GATE[1] + 4, GATE[0] + 1.2, 11, GATE[1] + 6, { noRay: true });
    },
    prompt: function (P) {
      if (Zs.cur) return null;
      var d = Math.hypot(P.x - GATE[0], P.z - GATE[1]);
      return d < 7.5 && P.y < 4 ? { id: "zgate", action: "Reisen", object: "🗺️ Reise-Tor", hold: 0, x: GATE[0], y: 7, z: GATE[1], d: d, run: Zs.openMap } : null;
    },
  });

  Zs.guide = function () {
    // Mit einem geklauten Manager zählt nur der Weg nach Hause
    var home = (IM.Street && IM.Street.goal()) || (IM.Bases && IM.Bases.goal && IM.Bases.goal());
    if (home) return home;
    // eigene Ziele setzt story.js
    return Zs.target ? Zs.target() : null;
  };
  Zs.init = function (x) {
    if (X) return;
    X = x;
    T = X.THREE;
    Q = X.Q;
    void RAD;
    // alles, was jetzt schon in der Szene steht und nicht dem Spieler folgt, ist Hauptwelt
    X.scene.children.forEach(function (o) {
      if (!o.userData.keep && !o.isLight && o !== IM.World.sky) o.userData.main = true;
    });
    IM.UI.ACTIONS.zoneGo = function (id) {
      IM.UI.closePopup();
      Zs.enter(id);
    };
    IM.UI.ACTIONS.zoneHome = function () {
      IM.UI.closePopup();
      Zs.leave();
    };
    IM.UI.ACTIONS.zoneMap = Zs.openMap;
  };
})(typeof window !== "undefined" ? window : globalThis);
