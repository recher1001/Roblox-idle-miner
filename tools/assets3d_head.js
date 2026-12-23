/* ==========================================================================
   assets3d.js - 3D-Modelle aus Blender (automatisch erzeugt)
   Quelle: tools/blender_assets.py - bitte nicht von Hand ändern.
   Eckpunkte sind platzsparend gepackt; Schattierung steckt in den Eckfarben.
   ========================================================================== */
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var DATA = /*DATA*/null/*END*/;
  var As = {};
  IM.Assets = As;
  var geoCache = {};
  var mats = null;
  function bytes(b64) {
    var s = root.atob(b64);
    var a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a.buffer;
  }
  /** weitere Modelle nachladen (assets_<name>.js, siehe tools/blender_assets.py: PACK) */
  As.merge = function (more) {
    for (var k in more) DATA[k] = more[k];
  };
  As.has = function (name) {
    return !!(DATA && DATA[name]);
  };
  /** Geometrie eines Materials ("std", "metal", "glow"); tint färbt helle Modelle um */
  As.geo = function (THREE, name, part) {
    part = part || "std";
    var key = name + ":" + part;
    if (geoCache[key]) return geoCache[key];
    var d = DATA && DATA[name] && DATA[name][part];
    if (!d) return null;
    var q = new Uint16Array(bytes(d.p));
    var n8 = new Int8Array(bytes(d.n));
    var c8 = new Uint8Array(bytes(d.c));
    var P = new Float32Array(q.length);
    var N = new Float32Array(q.length);
    var C = new Float32Array(q.length);
    for (var i = 0; i < q.length; i++) {
      var a = i % 3;
      P[i] = d.lo[a] + (q[i] / 65535) * d.ex[a];
      N[i] = n8[i] / 127;
      var c = c8[i] / 255;
      C[i] = c * c;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    g.userData.shared = true;
    if (root.IM.Tex && root.IM.Tex.on && (part === "std" || part === "fix") && !/^((h|w|br|b)_|(ei|fx|sh|fi|kr|rg|hs)[A-Z]|d(Rex|Mag|Tri|Bra|Pte|Rap|Ei|Farn|Blum|Opal|Stein|Glut|Bombe|Zelt|Geysir))/.test(name))
      root.IM.Tex.tag(THREE, g, /^(oak|pine|blossom|bush|birch|fern|palm)/.test(name) ? "plant" : /^(rock|cliff|boulder|mineRock|mineShell|mineHeap)/.test(name) ? "rock" : /^arena(Teil|Tor)/.test(name) ? "sand" : "");
    geoCache[key] = g;
    return g;
  };
  As.mats = function (THREE, q) {
    if (mats && mats.q === q > 0) return mats;
    var low = q <= 0;
    mats = {
      q: q > 0,
      std: low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }),
      metal: low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 }),
      gloss: low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    mats.glow.color.setRGB(1.55, 1.45, 1.3);
    if (root.IM.Tex) root.IM.Tex.wrap(mats.std);
    ["std", "metal", "gloss", "glow"].forEach(function (k) {
      mats[k].userData.shared = true;
    });
    return mats;
  };
  /** fertiges Modell als Gruppe; null, wenn es fehlt */
  As.model = function (THREE, name, q) {
    var d = DATA && DATA[name];
    if (!d) return null;
    var m = As.mats(THREE, q);
    var g = new THREE.Group();
    Object.keys(d).forEach(function (part) {
      // "fix" ist matt wie "std", "gloss" glänzt
      var mesh = new THREE.Mesh(As.geo(THREE, name, part), m[part] || (part === "gloss" ? m.gloss : m.std));
      mesh.castShadow = part !== "glow" && q >= 1;
      mesh.receiveShadow = q >= 1 && part !== "glow";
      g.add(mesh);
    });
    g.name = name;
    return g;
  };
})(typeof window !== "undefined" ? window : globalThis);
