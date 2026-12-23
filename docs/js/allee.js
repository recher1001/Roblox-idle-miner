/*
  allee.js - die Allee mitten auf dem Boulevard
  =============================================
  Blumenbeete, Bäume und Bänke in der Mitte der breiten Straße (früher fuhr
  hier das Laufband). Alles liegt in wenigen Instanz-Netzen.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var A = {};
  IM.Allee = A;

  /** a: { THREE, group, Q, z, asset, solid } */
  A.build = function (a) {
    var T = a.THREE;
    var As = IM.Assets;
    if (!As || !As.has("beet")) return;
    var sets = { beet: [], blossom: [], oak: [], bank: [], lamp: [], kiesel: [] };
    function put(n, x, z, s, ry) {
      if (sets[n]) sets[n].push([x, z, s, ry || 0]);
    }
    // Durchgänge: Startplatz (x 14), Marktplatz (x 0) und die Stände (x ±44, 112)
    var X0 = [-186, -164, -142, -120, -98, -76, -26, 34, 66, 88, 134, 156, 178];
    X0.forEach(function (x, i) {
      var tree = i % 2 ? "oak" : "blossom";
      put(tree, x, a.z, i % 2 ? 0.62 : 0.66, i * 1.7);
      put("beet", x - 5.4, a.z, 0.82, 0);
      put("beet", x + 5.4, a.z, 0.82, Math.PI / 2);
      put("bank", x, a.z + 4.6, 1, 0);
      put("bank", x, a.z - 4.6, 1, Math.PI);
      a.solid(x - 0.9, 0, a.z - 0.9, x + 0.9, 9, a.z + 0.9);
      a.solid(x - 8, 0, a.z - 2.5, x - 2.9, 1.1, a.z + 2.5, { noRay: true });
      a.solid(x + 2.9, 0, a.z - 2.5, x + 8, 1.1, a.z + 2.5, { noRay: true });
      a.solid(x - 2, 0, a.z + 3.8, x + 2, 1.5, a.z + 5.4, { noRay: true });
      a.solid(x - 2, 0, a.z - 5.4, x + 2, 1.5, a.z - 3.8, { noRay: true });
    });
    var mats = As.mats(T, a.Q);
    var m4 = new T.Matrix4();
    var q4 = new T.Quaternion();
    var up = new T.Vector3(0, 1, 0);
    Object.keys(sets).forEach(function (n) {
      var list = sets[n];
      if (!list.length || !As.has(n)) return;
      ["std", "gloss", "metal", "glow", "fix"].forEach(function (part) {
        var geo = As.geo(T, n, part);
        if (!geo) return;
        var im = new T.InstancedMesh(geo, mats[part] || mats.std, list.length);
        list.forEach(function (p, i) {
          q4.setFromAxisAngle(up, p[3]);
          m4.compose(new T.Vector3(p[0], 0, p[1]), q4, new T.Vector3(p[2], p[2], p[2]));
          im.setMatrixAt(i, m4);
        });
        im.castShadow = a.Q >= 1 && part !== "glow";
        im.receiveShadow = a.Q >= 1;
        im.frustumCulled = false;
        a.group.add(im);
      });
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
