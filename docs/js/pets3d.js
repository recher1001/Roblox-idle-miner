/*
  pets3d.js - alle Pets als echte 3D-Figuren
  ============================================
  IM.Pets3D.make(id)            -> Gruppe (schaut nach +z, Füße bei y = 0)
  IM.Pets3D.anim(g, t, sp, dt)  -> sp = Tempo (0 = steht, 1 = rennt)
  Jedes Pet wird einmal gebaut, Kopien teilen sich die Eckpunkte.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var P3 = (IM.Pets3D = {});
  var T = null;
  var Mdl = null;
  var cache = {};
  var BLACK = 0x14101c;
  var WHITE = 0xffffff;
  var PINK = 0xff8fa8;

  // ------------------------------------------------------------------
  // Bausteine. H = Kopfmitte { x, y, z, s }
  // ------------------------------------------------------------------
  function b(m, x, y, z, sx, sy, sz, c, mat, rx, ry, rz) {
    m.add("ball2", x, y, z, sx, sy, sz, c, rx || 0, ry || 0, rz || 0, mat);
  }
  function eyes(m, H, o) {
    o = o || {};
    var cf = m.colorFn;
    m.colorFn = null; // Augen bleiben auch bei Gold und Regenbogen echt
    var s = H.s;
    var dx = (o.dx || 0.33) * s;
    var y = H.y + (o.y === undefined ? 0.04 : o.y) * s;
    var z = H.z + (o.z || 0.55) * s;
    var r = (o.r || 0.3) * s;
    [-1, 1].forEach(function (d) {
      if (o.white) b(m, d * dx, y, z - 0.02 * s, r * 1.35, r * 1.5, r * 0.6, WHITE, "gloss", 0, d * 0.4);
      b(m, d * dx, y, z + (o.white ? 0.05 * s : 0), r, r * 1.2, r * 0.55, o.c || BLACK, "gloss", 0, d * 0.4);
      b(m, d * dx - 0.05 * s, y + r * 0.32, z + r * 0.26 + (o.white ? 0.05 * s : 0), r * 0.36, r * 0.4, r * 0.24, WHITE, "glow");
      if (!o.noCheek) b(m, d * (dx + 0.17 * s), y - 0.25 * s, z - 0.11 * s, 0.22 * s, 0.14 * s, 0.1 * s, o.cheek || PINK, null, 0, d * 0.7);
    });
    m.colorFn = cf;
  }
  function ears(m, H, kind, c, c2) {
    var s = H.s;
    [-1, 1].forEach(function (d) {
      if (kind === "round") {
        b(m, H.x + d * 0.52 * s, H.y + 0.5 * s, H.z - 0.05 * s, 0.46 * s, 0.46 * s, 0.24 * s, c);
        b(m, H.x + d * 0.52 * s, H.y + 0.5 * s, H.z + 0.05 * s, 0.28 * s, 0.28 * s, 0.14 * s, c2 || PINK);
      } else if (kind === "big") {
        b(m, H.x + d * 0.76 * s, H.y + 0.32 * s, H.z - 0.1 * s, 0.68 * s, 0.66 * s, 0.34 * s, c);
        b(m, H.x + d * 0.78 * s, H.y + 0.3 * s, H.z + 0.05 * s, 0.42 * s, 0.42 * s, 0.16 * s, c2 || PINK);
      } else if (kind === "long") {
        b(m, H.x + d * 0.3 * s, H.y + 1.05 * s, H.z - 0.1 * s, 0.34 * s, 1.15 * s, 0.24 * s, c, null, -0.12, 0, -d * 0.16);
        b(m, H.x + d * 0.3 * s, H.y + 1.05 * s, H.z - 0.01 * s, 0.18 * s, 0.85 * s, 0.14 * s, c2 || PINK, null, -0.12, 0, -d * 0.16);
      } else if (kind === "point") {
        m.add("cone", H.x + d * 0.44 * s, H.y + 0.66 * s, H.z - 0.04 * s, 0.52 * s, 0.68 * s, 0.32 * s, c, 0, 0, -d * 0.24);
        m.add("cone", H.x + d * 0.43 * s, H.y + 0.62 * s, H.z + 0.06 * s, 0.3 * s, 0.46 * s, 0.2 * s, c2 || PINK, 0, 0, -d * 0.24);
      }
    });
  }
  function snout(m, H, c, nose, w) {
    var s = H.s;
    b(m, 0, H.y - 0.22 * s, H.z + 0.52 * s, (w || 0.62) * s, 0.42 * s, 0.5 * s, c);
    b(m, 0, H.y - 0.1 * s, H.z + 0.76 * s, 0.2 * s, 0.15 * s, 0.14 * s, nose === undefined ? BLACK : nose, "gloss");
    m.add("rbox", 0, H.y - 0.33 * s, H.z + 0.76 * s, 0.2 * s, 0.045 * s, 0.05 * s, 0x5a1a2a);
  }
  function beak(m, H, c, len, dy) {
    var s = H.s;
    m.add("cone", 0, H.y - 0.14 * s + (dy || 0), H.z + 0.7 * s, 0.4 * s, (len || 0.5) * s, 0.3 * s, c, Math.PI / 2, 0, 0, "gloss");
  }
  function crown(m, x, y, z, s) {
    m.add("cyl", x, y, z, 0.7 * s, 0.22 * s, 0.7 * s, 0xffc82a, 0, 0, 0, "metal");
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * 6.283;
      m.add("cone", x + Math.sin(a) * 0.29 * s, y + 0.24 * s, z + Math.cos(a) * 0.29 * s, 0.18 * s, 0.34 * s, 0.18 * s, 0xffc82a, 0, 0, 0, "metal");
    }
  }
  // Körperformen
  function quad(m, c, c2, o) {
    o = o || {};
    b(m, 0, 0.92, -0.25, 1.15 * (o.w || 1), 1.0, 1.5 * (o.l || 1), c);
    b(m, 0, 0.8, -0.12, 0.92 * (o.w || 1), 0.86, 1.32 * (o.l || 1), c2);
    var H = { x: 0, y: 1.72, z: 0.45, s: 1 };
    b(m, 0, H.y, H.z, 1.42, 1.28, 1.24, c);
    return H;
  }
  function biped(m, c, c2, o) {
    o = o || {};
    b(m, 0, 0.98, 0, 1.22 * (o.w || 1), 1.42, 1.08, c);
    b(m, 0, 0.9, 0.17, 0.94 * (o.w || 1), 1.14, 0.86, c2);
    var H = { x: 0, y: 2.0, z: 0.08, s: 0.98 };
    b(m, 0, H.y, H.z, 1.36, 1.2, 1.18, c);
    return H;
  }
  // bewegliche Teile
  function paw(c, c2, h) {
    return function (m) {
      b(m, 0, -0.22, 0, 0.42, h || 0.62, 0.44, c);
      b(m, 0, -0.42, 0.1, 0.44, 0.26, 0.54, c2 || c);
    };
  }
  function birdLeg(c, h) {
    return function (m) {
      m.add("cyl", 0, -(h || 0.3) / 2, 0, 0.11, h || 0.3, 0.11, c);
      [-0.4, 0, 0.4].forEach(function (a) {
        m.add("rbox", Math.sin(a) * 0.17, -(h || 0.3), 0.13 * Math.cos(a), 0.1, 0.08, 0.34, c, 0, a, 0);
      });
    };
  }
  function wing(c, c2, w, l) {
    // zeigt nach +x
    return function (m) {
      b(m, 0.45 * (w || 1), 0, 0, 1.0 * (w || 1), 0.16, 0.72 * (l || 1), c);
      b(m, 0.75 * (w || 1), -0.02, -0.22 * (l || 1), 0.8 * (w || 1), 0.12, 0.5 * (l || 1), c2);
    };
  }
  function batWing(c, c2, k) {
    return function (m) {
      k = k || 1;
      m.add("cyl", 0.55 * k, 0.12, 0.1, 0.12, 1.2 * k, 0.12, c, 0, 0, -1.35);
      for (var i = 0; i < 3; i++) m.add("cone", (0.38 + i * 0.36) * k, 0.02, -0.28, 0.5 * k, 0.95 * k, 0.07, c2, -1.57, 0, 0.12 * i, i === 9 ? "glow" : null);
      m.add("cone", 1.18 * k, 0.24, 0.1, 0.16, 0.34, 0.16, 0xf4ead0, 0, 0, -0.9);
    };
  }
  var L4 = [[-0.36, 0.5, 0.25], [0.36, 0.5, 0.25], [-0.36, 0.5, -0.72], [0.36, 0.5, -0.72]];
  var L2 = [[-0.32, 0.4, 0.06], [0.32, 0.4, 0.06]];

  function dragon(c, c2, horn, glow) {
    return {
      make: function (m) {
        var H = quad(m, c, c2);
        snout(m, H, c, c2, 0.72);
        eyes(m, H, { white: 1, c: glow ? 0x7a1200 : 0x1a3a6a, noCheek: 1, r: 0.27 });
        [-1, 1].forEach(function (d) {
          m.add("cone", d * 0.4, 2.42, 0.25, 0.26, 0.74, 0.26, horn, -0.5, 0, -d * 0.3, glow ? "glow" : "gloss");
        });
        for (var i = 0; i < 4; i++) m.add("cone", 0, 1.62 - i * 0.14 + (i ? 0 : 0.62), -0.12 - i * 0.3, 0.2, 0.42, 0.28, horn, -0.4, 0, 0, glow ? "glow" : "gloss");
      },
      legs: L4,
      leg: paw(c, c2),
      wing: batWing(c, glow ? 0xff7a1a : c2, 1.05),
      wingAt: [0.42, 1.35, -0.3],
      tail: function (m) {
        b(m, 0, 0, -0.35, 0.5, 0.46, 0.9, c);
        b(m, 0, 0.12, -0.85, 0.3, 0.3, 0.7, c);
        m.add("cone", 0, 0.28, -1.25, 0.42, 0.5, 0.2, horn, -1.2, 0, 0, glow ? "glow" : "gloss");
      },
      tailAt: [0, 0.85, -0.85],
      air: 0.6,
    };
  }
  function squid(c, c2, eye, gl) {
    return {
      make: function (m) {
        var H = { x: 0, y: 1.75, z: 0, s: 1.12 };
        b(m, 0, 1.75, 0, 1.6, 1.55, 1.5, c, gl ? "gloss" : null);
        b(m, 0, 1.25, 0, 1.3, 0.7, 1.2, c);
        [[0.5, 2.25, 0.35], [-0.35, 2.4, 0.25], [0.1, 2.5, -0.3], [-0.62, 1.95, -0.1]].forEach(function (p, i) {
          b(m, p[0], p[1], p[2], 0.26 - i * 0.03, 0.26 - i * 0.03, 0.18, c2, "glow");
        });
        eyes(m, H, { white: 1, c: eye, r: 0.29, z: 0.6 });
      },
      tent: 6,
      tentC: [c, c2],
      hover: 0.45,
    };
  }
  function cat(c, c2, stripe, extra) {
    return {
      make: function (m) {
        var H = quad(m, c, c2);
        ears(m, H, "point", c, PINK);
        snout(m, H, 0xffffff, 0xff6a8a, 0.56);
        eyes(m, H, {});
        if (stripe)
          [0, 1, 2].forEach(function (i) {
            m.add("rbox", 0, 1.42 - Math.abs(i - 1) * 0.05, -0.05 - i * 0.36, 0.86 - i * 0.06, 0.09, 0.13, stripe, 0, 0, 0);
            if (i < 2)
              [-1, 1].forEach(function (d) {
                m.add("rbox", d * 0.66, 1.78 - i * 0.24, 0.45, 0.1, 0.09, 0.36, stripe);
              });
          });
        if (stripe) m.add("rbox", 0, 2.32, 0.55, 0.12, 0.09, 0.4, stripe, 0.5, 0, 0);
        if (extra) extra(m, H);
      },
      legs: L4,
      leg: paw(c, c2),
      tail: function (m) {
        b(m, 0, 0.1, -0.25, 0.24, 0.24, 0.7, c);
        b(m, 0, 0.45, -0.52, 0.24, 0.8, 0.24, c);
        b(m, 0, 0.82, -0.5, 0.27, 0.32, 0.27, stripe || c2);
      },
      tailAt: [0, 1.0, -0.85],
    };
  }

  // ------------------------------------------------------------------
  // Alle Pets
  // ------------------------------------------------------------------
  var D = {
    Hamster: {
      make: function (m) {
        var H = biped(m, 0xf0a850, 0xfff2dc, { w: 1.12 });
        ears(m, H, "round", 0xf0a850);
        [-1, 1].forEach(function (d) {
          b(m, d * 0.42, H.y - 0.26, H.z + 0.3, 0.62, 0.52, 0.52, 0xfff2dc);
        });
        snout(m, H, 0xfff2dc, 0xff7a92, 0.4);
        eyes(m, H, { y: 0.12 });
        b(m, 0, 0.98, 0.62, 0.3, 0.36, 0.22, 0x8a5a2a);
      },
      legs: L2, leg: paw(0xffb8a0, 0xffb8a0, 0.4),
      wing: function (m) { b(m, 0.04, -0.2, 0.12, 0.24, 0.5, 0.26, 0xf0a850); }, wingAt: [0.5, 1.28, 0.24], arms: 1,
    },
    Bunny: {
      make: function (m) {
        var H = quad(m, 0xfdfbff, 0xffffff);
        ears(m, H, "long", 0xfdfbff);
        snout(m, H, 0xffffff, 0xff7a9a, 0.5);
        eyes(m, H, { c: 0x5a1a4a });
        m.add("rbox", 0, H.y - 0.42, H.z + 0.68, 0.18, 0.16, 0.06, 0xffffff, 0, 0, 0, "gloss");
      },
      legs: L4, leg: paw(0xfdfbff, 0xffe0ea), hop: 1,
      tail: function (m) { b(m, 0, 0, -0.1, 0.46, 0.46, 0.46, 0xffffff); }, tailAt: [0, 1.05, -0.95],
    },
    Fox: {
      make: function (m) {
        var H = quad(m, 0xff7a22, 0xfff4e6);
        ears(m, H, "point", 0xff7a22, 0x2a1a1a);
        [-1, 1].forEach(function (d) { b(m, d * 0.4, H.y - 0.2, H.z + 0.28, 0.6, 0.56, 0.56, 0xfff4e6); });
        m.add("cone", 0, H.y - 0.16, H.z + 0.72, 0.5, 0.56, 0.4, 0xff7a22, Math.PI / 2, 0, 0);
        b(m, 0, H.y - 0.13, H.z + 0.98, 0.18, 0.16, 0.16, BLACK, "gloss");
        eyes(m, H, { noCheek: 1, y: 0.08 });
      },
      legs: L4, leg: paw(0xff7a22, 0x2a1a1a),
      tail: function (m) { b(m, 0, 0.12, -0.45, 0.54, 0.54, 1.1, 0xff7a22, null, -0.35); b(m, 0, 0.36, -0.95, 0.4, 0.4, 0.55, 0xffffff, null, -0.35); }, tailAt: [0, 0.95, -0.8],
    },
    Owl: {
      make: function (m) {
        var H = biped(m, 0x9a6234, 0xf2dcb4, { w: 1.1 });
        [-1, 1].forEach(function (d) {
          b(m, d * 0.33, H.y + 0.02, H.z + 0.42, 0.74, 0.76, 0.4, 0xf2dcb4);
          m.add("cone", d * 0.45, H.y + 0.6, H.z, 0.3, 0.55, 0.26, 0x7a4a22, 0, 0, -d * 0.35);
        });
        eyes(m, H, { c: 0x2a1a00, r: 0.34, white: 0, noCheek: 1, z: 0.6 });
        beak(m, H, 0xffa81a, 0.34);
        for (var i = 0; i < 3; i++) for (var j = -1; j <= 1; j++) m.add("cone", j * 0.24 + (i % 2 ? 0.12 : 0), 1.25 - i * 0.26, 0.58 - i * 0.02, 0.2, 0.18, 0.06, 0xc8945a, Math.PI, 0, 0);
      },
      legs: L2, leg: birdLeg(0xffa81a, 0.36), wing: wing(0x7a4a22, 0x9a6234, 1.15), wingAt: [0.5, 1.35, 0], fly: 1.4,
    },
    GoldHedgehog: {
      make: function (m) {
        var H = quad(m, 0xffe0a0, 0xfff2d4);
        for (var i = 0; i < 42; i++) {
          var a = (i * 2.4) % 6.283;
          var r = Math.sqrt((i + 0.5) / 42);
          var nx = Math.sin(a) * r;
          var nz = Math.cos(a) * r;
          var ny = Math.sqrt(Math.max(0, 1 - r * r * 0.9));
          m.add("cone", nx * 0.78, 1.02 + ny * 0.62, -0.42 + nz * 0.82, 0.24, 0.62, 0.24, i % 3 ? 0xffb81a : 0xffdc5a, nz * 1.2 - 0.25, 0, -nx * 1.2, "metal");
        }
        m.add("cone", 0, H.y - 0.18, H.z + 0.72, 0.42, 0.52, 0.36, 0xffe0a0, Math.PI / 2, 0, 0);
        b(m, 0, H.y - 0.15, H.z + 0.99, 0.2, 0.18, 0.18, BLACK, "gloss");
        eyes(m, H, {});
        ears(m, H, "round", 0xffc84a);
      },
      legs: L4, leg: paw(0xffe0a0, 0xffc84a),
    },
    Penguin: {
      make: function (m) {
        var H = biped(m, 0x22304e, 0xffffff, { w: 1.08 });
        [-1, 1].forEach(function (d) { b(m, d * 0.28, H.y - 0.03, H.z + 0.32, 0.66, 0.78, 0.56, 0xffffff); });
        eyes(m, H, { z: 0.57 });
        beak(m, H, 0xffa01a, 0.32);
        m.add("tor", 0, 1.5, 0.05, 1.05, 1.0, 2.4, 0xff3a4a, Math.PI / 2, 0, 0);
        m.add("rbox", 0.3, 1.2, 0.58, 0.22, 0.55, 0.12, 0xff3a4a, 0, 0, 0.12);
      },
      legs: L2, leg: function (m) { b(m, 0, -0.3, 0.14, 0.42, 0.2, 0.62, 0xffa01a); }, waddle: 1,
      wing: function (m) { b(m, 0.12, -0.32, 0, 0.18, 0.9, 0.46, 0x22304e, null, 0, 0, 0.25); }, wingAt: [0.56, 1.42, 0], arms: 1,
    },
    Frog: {
      make: function (m) {
        b(m, 0, 0.8, -0.1, 1.5, 1.05, 1.4, 0x4ac83a);
        b(m, 0, 0.68, 0.12, 1.24, 0.82, 1.14, 0xd8f7a0);
        var H = { x: 0, y: 1.35, z: 0.2, s: 1 };
        b(m, 0, 1.35, 0.2, 1.62, 0.98, 1.26, 0x4ac83a);
        [-1, 1].forEach(function (d) {
          b(m, d * 0.45, 1.86, 0.36, 0.58, 0.58, 0.54, 0x4ac83a);
          b(m, d * 0.46, 1.9, 0.56, 0.42, 0.44, 0.24, WHITE, "gloss");
          b(m, d * 0.46, 1.9, 0.67, 0.22, 0.28, 0.12, BLACK, "gloss");
          b(m, d * 0.6, 1.2, 0.7, 0.24, 0.14, 0.12, PINK, null, 0, d * 0.6);
        });
        m.add("rbox", 0, 1.22, 0.82, 0.74, 0.05, 0.08, 0x1a5a1a);
        void H;
      },
      legs: [[-0.62, 0.42, 0.35], [0.62, 0.42, 0.35], [-0.68, 0.45, -0.4], [0.68, 0.45, -0.4]], leg: paw(0x3aa82a, 0xffd23a, 0.5), hop: 1,
    },
    Koala: {
      make: function (m) {
        var H = biped(m, 0x9aa6b8, 0xeef2f8, { w: 1.05 });
        ears(m, H, "big", 0x9aa6b8, 0xffd0dc);
        b(m, 0, H.y - 0.08, H.z + 0.66, 0.34, 0.5, 0.26, 0x2a2a38, "gloss");
        eyes(m, H, { dx: 0.37, r: 0.24 });
        m.add("cone", 0.18, H.y - 0.42, H.z + 0.72, 0.18, 0.7, 0.1, 0x4ac84a, 0, 0, 1.2);
      },
      legs: L2, leg: paw(0x8a96a8, 0x6a7688, 0.5),
      wing: function (m) { b(m, 0.06, -0.28, 0.08, 0.32, 0.72, 0.34, 0x8a96a8); }, wingAt: [0.56, 1.42, 0.1], arms: 1,
    },
    Unicorn: {
      make: function (m) {
        var H = quad(m, 0xffffff, 0xffffff);
        b(m, 0, H.y - 0.24, H.z + 0.5, 0.78, 0.6, 0.66, 0xffe4f2);
        [-1, 1].forEach(function (d) { b(m, d * 0.14, H.y - 0.2, H.z + 0.81, 0.08, 0.1, 0.06, 0xd87aa8); });
        eyes(m, H, { c: 0x5a2a9a, z: 0.52, y: 0.12 });
        ears(m, H, "point", 0xffffff);
        for (var k = 0; k < 4; k++) m.add("cone", 0, H.y + 0.72 + k * 0.17, H.z + 0.32 + k * 0.05, 0.27 - k * 0.055, 0.34, 0.27 - k * 0.055, k % 2 ? 0xffe89a : 0xffc22a, 0.28, 0, 0, "metal");
        [0xff5a8a, 0xffb02a, 0x5ad86a, 0x3ac8ff, 0xb06bff].forEach(function (c, i) { b(m, 0, H.y + 0.58 - i * 0.24, H.z - 0.3 - i * 0.16, 0.36, 0.42, 0.5, c); });
      },
      legs: L4, leg: paw(0xffffff, 0xffb8dc),
      tail: function (m) { [0xff5a8a, 0xffb02a, 0x3ac8ff, 0xb06bff].forEach(function (c, i) { b(m, (i - 1.5) * 0.12, -0.12 - (i % 2) * 0.1, -0.35, 0.22, 0.85, 0.34, c, null, 0.6); }); }, tailAt: [0, 1.2, -0.95],
    },
    CrystalDragon: dragon(0x5ad2ff, 0xe4faff, 0xc89aff, false),
    Salamander: {
      make: function (m) {
        var H = quad(m, 0xff6a2a, 0xffd27a, { w: 0.9, l: 1.15 });
        eyes(m, H, { dx: 0.42, y: 0.14 });
        m.add("rbox", 0, H.y - 0.28, H.z + 0.6, 0.6, 0.05, 0.08, 0x6a1a0a);
        [[0.3, 1.36, -0.3], [-0.3, 1.36, -0.6], [0.2, 1.3, -0.9], [-0.3, 2.28, 0.3], [0.34, 2.24, 0.2]].forEach(function (p) { b(m, p[0], p[1], p[2], 0.28, 0.14, 0.28, 0x3a1a1a); });
      },
      legs: L4, leg: paw(0xff6a2a, 0xffd27a, 0.5),
      tail: function (m) { b(m, 0, 0, -0.45, 0.42, 0.38, 1.2, 0xff6a2a); b(m, 0, 0.1, -1.1, 0.24, 0.24, 0.8, 0xffa02a); m.add("cone", 0, 0.38, -1.42, 0.34, 0.7, 0.34, 0xffd23a, 0, 0, 0, "glow"); }, tailAt: [0, 0.82, -0.9],
    },
    Scorpion: {
      make: function (m) {
        b(m, 0, 0.72, -0.2, 1.25, 0.72, 1.6, 0x6a2a8a, "gloss");
        for (var i = 0; i < 3; i++) m.add("rbox", 0, 1.03 - i * 0.03, -0.1 - i * 0.36, 0.95, 0.12, 0.2, 0x8a3ab0);
        b(m, 0, 0.86, 0.48, 1.1, 0.86, 0.9, 0x7a329c, "gloss");
        eyes(m, { x: 0, y: 1.0, z: 0.4, s: 0.88 }, { r: 0.32 });
        [-1, 1].forEach(function (d) {
          m.add("cyl", d * 0.85, 0.72, 0.75, 0.2, 0.8, 0.2, 0x6a2a8a, 1.1, 0, d * 0.7);
          b(m, d * 1.05, 0.85, 1.22, 0.52, 0.42, 0.62, 0x9a4ac0, "gloss");
          m.add("cone", d * 0.93, 0.9, 1.68, 0.18, 0.5, 0.2, 0x9a4ac0, 1.57, 0, 0, "gloss");
          m.add("cone", d * 1.2, 0.86, 1.66, 0.18, 0.46, 0.2, 0x9a4ac0, 1.57, 0, 0, "gloss");
        });
      },
      legs: [[-0.62, 0.5, 0.2], [0.62, 0.5, 0.2], [-0.66, 0.5, -0.5], [0.66, 0.5, -0.5]], leg: function (m) { m.add("cyl", 0, -0.24, 0, 0.14, 0.6, 0.14, 0x4a1a62); },
      tail: function (m) { for (var i = 0; i < 6; i++) { var a = i * 0.44; b(m, 0, Math.sin(a) * 0.95 + 0.1, -Math.cos(a) * 0.85 + 0.45, 0.42 - i * 0.035, 0.42 - i * 0.035, 0.42 - i * 0.035, i % 2 ? 0x8a3ab0 : 0x6a2a8a, "gloss"); } m.add("cone", 0, 1.0, 1.12, 0.24, 0.56, 0.24, 0x8dff4a, 2.0, 0, 0, "glow"); }, tailAt: [0, 0.78, -1.05],
    },
    LavaCrab: {
      make: function (m) {
        b(m, 0, 0.85, 0, 1.85, 1.0, 1.35, 0xd83018, "gloss");
        b(m, 0, 0.66, 0.1, 1.6, 0.66, 1.24, 0xffa060);
        [[0, 1.3, 0.1], [0.5, 1.2, -0.1], [-0.5, 1.2, -0.1]].forEach(function (p, i) { m.add("cone", p[0], p[1] + 0.12, p[2] - 0.1, 0.36, 0.5 - i * 0.05, 0.36, 0xffa01a, 0, 0, -p[0] * 0.5, "glow"); });
        [-1, 1].forEach(function (d) {
          m.add("cyl", d * 0.34, 1.45, 0.45, 0.12, 0.5, 0.12, 0xd83018);
          b(m, d * 0.34, 1.78, 0.48, 0.42, 0.44, 0.4, WHITE, "gloss");
          b(m, d * 0.34, 1.78, 0.66, 0.22, 0.28, 0.12, BLACK, "gloss");
        });
        m.add("rbox", 0, 0.88, 0.7, 0.4, 0.07, 0.08, 0x5a0a0a);
      },
      legs: [[-0.75, 0.55, 0.3], [0.75, 0.55, 0.3], [-0.78, 0.55, -0.3], [0.78, 0.55, -0.3]], leg: function (m) { m.add("cyl", 0, -0.28, 0, 0.17, 0.62, 0.17, 0xa82010); },
      wing: function (m) { m.add("cyl", 0.12, 0, 0.1, 0.2, 0.6, 0.2, 0xd83018, 0, 0, -1.0); b(m, 0.48, 0.32, 0.2, 0.68, 0.78, 0.46, 0xff4a28, "gloss"); m.add("cone", 0.32, 0.82, 0.2, 0.26, 0.5, 0.26, 0xff4a28, 0, 0, 0.25, "gloss"); m.add("cone", 0.66, 0.8, 0.2, 0.26, 0.5, 0.26, 0xff4a28, 0, 0, -0.25, "gloss"); }, wingAt: [0.88, 0.95, 0.35], arms: 1,
    },
    TRex: {
      make: function (m) {
        b(m, 0, 1.1, -0.12, 1.12, 1.3, 1.25, 0x3aa858);
        b(m, 0, 1.02, 0.1, 0.86, 1.08, 1.02, 0xd8f0a8);
        var H = { x: 0, y: 2.12, z: 0.4, s: 1.02 };
        b(m, 0, 2.18, 0.3, 1.24, 1.06, 1.18, 0x3aa858);
        m.add("rboxL", 0, 1.98, 0.92, 0.98, 0.62, 0.9, 0x3aa858);
        m.add("rbox", 0, 1.66, 0.86, 0.86, 0.16, 0.8, 0x2f8a48);
        for (var i = 0; i < 5; i++) m.add("cone", -0.34 + i * 0.17, 1.76, 1.3, 0.13, 0.2, 0.13, WHITE, Math.PI, 0, 0, "gloss");
        eyes(m, H, { y: 0.28, z: 0.42, dx: 0.4, r: 0.24, white: 1, noCheek: 1, c: 0x5a2a00 });
        for (var j = 0; j < 5; j++) m.add("cone", 0, 2.7 - j * 0.32, 0.1 - j * 0.2 - (j > 1 ? 0.2 : 0), 0.2, 0.36, 0.3, 0xff9a2a, -0.5 - j * 0.15, 0, 0);
      },
      legs: [[-0.38, 0.72, -0.1], [0.38, 0.72, -0.1]], leg: paw(0x3aa858, 0x2f8a48, 0.92), legDrop: 1,
      wing: function (m) { b(m, 0, -0.1, 0.16, 0.18, 0.24, 0.42, 0x2f8a48); }, wingAt: [0.52, 1.42, 0.42], arms: 1,
      tail: function (m) { b(m, 0, 0, -0.45, 0.62, 0.6, 1.2, 0x3aa858); b(m, 0, 0.08, -1.05, 0.34, 0.34, 0.9, 0x3aa858); }, tailAt: [0, 0.92, -0.5],
    },
    LavaDragon: dragon(0xc82a14, 0xffb03a, 0xffd23a, true),
    MagmaGolem: {
      make: function (m) {
        m.add("rboxL", 0, 1.25, 0, 1.5, 1.25, 1.1, 0x3c3440, 0, 0, 0);
        m.add("rboxL", 0, 2.2, 0.12, 1.05, 0.85, 0.95, 0x4a4050);
        [-1, 1].forEach(function (d) { m.add("rbox", d * 0.25, 2.26, 0.6, 0.26, 0.16, 0.08, 0xffc22a, 0, 0, -d * 0.25, "glow"); });
        m.add("rbox", 0, 1.98, 0.6, 0.46, 0.08, 0.06, 0xff6a1a, 0, 0, 0, "glow");
        [[0.1, 1.45, 0.56, 0.1, 0.62, 0.4], [-0.3, 1.1, 0.56, 0.1, 0.5, -0.6], [0.42, 1.05, 0.56, 0.1, 0.4, 0.9], [-0.05, 0.85, 0.56, 0.1, 0.36, 0.1]].forEach(function (p) { m.add("rbox", p[0], p[1], p[2], p[3], p[4], 0.06, 0xff7a1a, 0, 0, p[5], "glow"); });
        m.add("ball", 0.62, 1.95, -0.1, 0.62, 0.56, 0.62, 0x554a5c);
        m.add("ball", -0.62, 1.95, -0.1, 0.7, 0.6, 0.66, 0x4a4050);
      },
      legs: [[-0.42, 0.62, 0], [0.42, 0.62, 0]], leg: function (m) { m.add("rboxL", 0, -0.28, 0.03, 0.58, 0.72, 0.66, 0x3c3440); },
      wing: function (m) { m.add("rboxL", 0.2, -0.42, 0.1, 0.5, 0.75, 0.52, 0x4a4050); m.add("rboxL", 0.24, -0.98, 0.16, 0.66, 0.6, 0.66, 0x3c3440); m.add("rbox", 0.24, -0.72, 0.18, 0.56, 0.06, 0.56, 0xff7a1a, 0, 0, 0, "glow"); }, wingAt: [0.78, 1.75, 0], arms: 1,
    },
    Goldfish: {
      make: function (m) {
        var H = { x: 0, y: 1.5, z: 0.25, s: 1.05 };
        b(m, 0, 1.5, 0, 1.15, 1.3, 1.7, 0xff9a1a, "gloss");
        b(m, 0, 1.3, 0.15, 0.96, 0.92, 1.4, 0xffd87a);
        [0.32, -0.12, -0.5].forEach(function (z) { m.add("tor", 0, 1.5, z, 1.1 - Math.abs(z) * 0.5, 1.24 - Math.abs(z) * 0.6, 1.2, 0xffffff); });
        eyes(m, H, { dx: 0.42, z: 0.52, r: 0.3, white: 1, c: BLACK });
        b(m, 0, 1.28, 0.86, 0.28, 0.2, 0.16, 0xff6a5a);
        m.add("cone", 0, 2.25, -0.15, 0.2, 0.75, 0.9, 0xffb83a, -0.4, 0, 0);
      },
      wing: function (m) { b(m, 0.25, -0.05, -0.08, 0.6, 0.12, 0.42, 0xffc85a); }, wingAt: [0.48, 1.3, 0.1], fast: 1,
      tail: function (m) { b(m, 0, 0.28, -0.4, 0.14, 0.72, 0.8, 0xffb83a, null, 0.7); b(m, 0, -0.28, -0.4, 0.14, 0.72, 0.8, 0xffb83a, null, -0.7); }, tailAt: [0, 1.5, -0.75], hover: 0.3,
    },
    Lion: {
      make: function (m) {
        for (var i = 0; i < 14; i++) { var a = (i / 14) * 6.283; b(m, Math.sin(a) * 0.72, 1.74 + Math.cos(a) * 0.68, 0.26, 0.56, 0.56, 0.6, i % 2 ? 0xb8541a : 0xd86a22); }
        var H = quad(m, 0xffbe4a, 0xffe6b0);
        ears(m, H, "round", 0xffbe4a, 0xd86a22);
        snout(m, H, 0xfff0d0, 0x5a2a1a);
        eyes(m, H, {});
      },
      legs: L4, leg: paw(0xffbe4a, 0xffe6b0),
      tail: function (m) { b(m, 0, 0.2, -0.4, 0.16, 0.16, 0.95, 0xffbe4a, null, -0.4); b(m, 0, 0.45, -0.85, 0.36, 0.36, 0.42, 0xb8541a); }, tailAt: [0, 1.0, -0.85],
    },
    Tiger: cat(0xff9a2a, 0xffffff, 0x2a1a1a),
    Peacock: {
      make: function (m) {
        for (var r = 0; r < 2; r++)
          for (var i = 0; i < 9; i++) {
            var a = -1.25 + (i / 8) * 2.5;
            var l = 1.75 - r * 0.42;
            var x = Math.sin(a) * l;
            var y = 1.0 + Math.cos(a) * l;
            b(m, x * 0.62, 1.0 + (y - 1.0) * 0.62, -0.62 + r * 0.1, 0.3, 1.25 - r * 0.2, 0.08, r ? 0x1a9a7a : 0x2ab86a, null, 0, 0, -a);
            b(m, x, y, -0.56 + r * 0.1, 0.42, 0.46, 0.1, 0xffc83a, null, 0, 0, -a);
            b(m, x, y, -0.5 + r * 0.1, 0.25, 0.28, 0.08, 0x2a5aff, "glow", 0, 0, -a);
          }
        b(m, 0, 0.98, -0.05, 0.98, 1.15, 1.12, 0x1a62d8);
        b(m, 0, 1.6, 0.15, 0.62, 1.0, 0.6, 0x1a62d8);
        var H = { x: 0, y: 2.12, z: 0.25, s: 0.8 };
        b(m, 0, 2.12, 0.25, 1.0, 0.94, 0.94, 0x2a7aff);
        eyes(m, H, { white: 1 });
        beak(m, H, 0xffd23a, 0.44);
        [-0.18, 0, 0.18].forEach(function (d) { m.add("cyl", d, 2.72, 0.2, 0.04, 0.36, 0.04, 0x1a62d8, 0, 0, -d * 1.5); b(m, d * 1.4, 2.93, 0.2, 0.14, 0.14, 0.1, 0x4affc0, "glow"); });
      },
      legs: L2, leg: birdLeg(0xd8a04a, 0.36),
    },
    GoldMonkey: {
      make: function (m) {
        var H = biped(m, 0xe0a020, 0xffe8b0);
        ears(m, H, "big", 0xe0a020, 0xffe8b0);
        b(m, 0, H.y - 0.05, H.z + 0.34, 0.98, 0.86, 0.56, 0xffe8b0);
        b(m, 0, H.y - 0.28, H.z + 0.5, 0.66, 0.4, 0.42, 0xfff2d0);
        m.add("rbox", 0, H.y - 0.32, H.z + 0.7, 0.34, 0.06, 0.05, 0x5a2a0a);
        eyes(m, H, { dx: 0.24, z: 0.6, r: 0.24, y: 0.08 });
        crown(m, 0, H.y + 0.66, H.z, 0.95);
      },
      legs: L2, leg: paw(0xe0a020, 0xffe8b0, 0.5),
      wing: function (m) { b(m, 0.1, -0.32, 0.05, 0.28, 0.85, 0.3, 0xe0a020); b(m, 0.12, -0.72, 0.08, 0.32, 0.3, 0.32, 0xffe8b0); }, wingAt: [0.56, 1.45, 0.05], arms: 1,
      tail: function (m) { for (var i = 0; i < 6; i++) { var a = i * 0.75; b(m, 0, 0.1 + i * 0.16, -0.3 - Math.sin(a) * 0.28, 0.2, 0.28, 0.28, 0xe0a020); } }, tailAt: [0, 0.7, -0.4],
    },
    GoldGriffin: {
      make: function (m) {
        var H = quad(m, 0xe8b030, 0xfff0c0);
        b(m, 0, H.y + 0.02, H.z + 0.05, 1.38, 1.26, 1.18, 0xffffff);
        for (var i = 0; i < 7; i++) { var a = -1.2 + i * 0.4; m.add("cone", Math.sin(a) * 0.62, 1.2, 0.35 + Math.cos(a) * 0.42, 0.34, 0.5, 0.2, 0xffffff, Math.PI - 0.3, a, 0); }
        m.add("cone", 0, H.y - 0.1, H.z + 0.78, 0.46, 0.62, 0.42, 0xffb01a, Math.PI / 2 + 0.25, 0, 0, "gloss");
        eyes(m, H, { noCheek: 1, y: 0.1, c: 0x6a3a00, white: 1, r: 0.25 });
        ears(m, H, "point", 0xffffff, 0xffd87a);
      },
      legs: L4, leg: paw(0xe8b030, 0xffb01a), wing: wing(0xffd24a, 0xffffff, 1.7, 1.25), wingAt: [0.42, 1.4, -0.25], air: 0.8,
      tail: function (m) { b(m, 0, 0.15, -0.45, 0.16, 0.16, 1.0, 0xe8b030, null, -0.3); b(m, 0, 0.36, -0.95, 0.36, 0.36, 0.46, 0xffffff); }, tailAt: [0, 1.0, -0.85],
    },
    Alien: {
      make: function (m) {
        b(m, 0, 0.95, 0, 0.92, 1.2, 0.8, 0xc8d4e8, "gloss");
        m.add("rbox", 0, 1.05, 0.38, 0.4, 0.3, 0.1, 0x4a5a8a); b(m, 0.08, 1.08, 0.45, 0.12, 0.12, 0.08, 0xff4a5a, "glow"); b(m, -0.1, 1.08, 0.45, 0.1, 0.1, 0.08, 0x4affc0, "glow");
        b(m, 0, 2.08, 0.05, 1.62, 1.42, 1.25, 0x7ae85a);
        b(m, 0, 1.68, 0.12, 0.98, 0.76, 0.92, 0x7ae85a);
        [-1, 1].forEach(function (d) {
          b(m, d * 0.4, 2.02, 0.58, 0.5, 0.72, 0.3, BLACK, "gloss", 0, d * 0.35, d * 0.4);
          b(m, d * 0.34, 2.18, 0.73, 0.14, 0.18, 0.08, WHITE, "glow");
          m.add("cyl", d * 0.4, 2.92, 0, 0.06, 0.6, 0.06, 0x5ac83a, 0, 0, -d * 0.35); b(m, d * 0.52, 3.24, 0, 0.24, 0.24, 0.24, 0xffe24a, "glow");
        });
        m.add("rbox", 0, 1.55, 0.6, 0.24, 0.05, 0.05, 0x1a4a1a);
      },
      legs: L2, leg: paw(0xc8d4e8, 0x4a5a8a, 0.5),
      wing: function (m) { b(m, 0.12, -0.25, 0.04, 0.24, 0.72, 0.26, 0xc8d4e8); b(m, 0.16, -0.62, 0.06, 0.26, 0.26, 0.26, 0x7ae85a); }, wingAt: [0.42, 1.35, 0], arms: 1,
    },
    SpaceOctopus: squid(0x8a4aff, 0x5affe0, 0x2a0a5a),
    StarWhale: {
      make: function (m) {
        b(m, 0, 1.5, 0, 1.7, 1.35, 2.2, 0x2a5ac8, "gloss");
        b(m, 0, 1.2, 0.14, 1.5, 0.9, 1.96, 0xe4f2ff);
        eyes(m, { x: 0, y: 1.5, z: 0.42, s: 1.12 }, { dx: 0.58, z: 0.4, r: 0.24 });
        m.add("rbox", 0, 1.28, 1.1, 0.6, 0.05, 0.08, 0x1a2a5a);
        for (var i = 0; i < 9; i++) { var a = i * 2.4; b(m, Math.sin(a) * 0.62, 1.98 - (i % 3) * 0.12, Math.cos(a) * 0.72 - 0.1, 0.13, 0.1, 0.13, i % 2 ? 0xfff2a0 : 0xa0f0ff, "glow"); }
        m.add("cyl", 0, 2.35, 0.2, 0.12, 0.5, 0.12, 0xa8ecff, 0, 0, 0, "glow"); [-1, 1].forEach(function (d) { b(m, d * 0.24, 2.66, 0.2, 0.42, 0.2, 0.2, 0xa8ecff, "glow", 0, 0, d * 0.5); });
      },
      wing: wing(0x2a5ac8, 0x1f489f, 0.95), wingAt: [0.7, 1.2, 0.2], hover: 0.5,
      tail: function (m) { b(m, 0, 0.1, -0.35, 0.6, 0.5, 1.0, 0x2a5ac8, "gloss"); [-1, 1].forEach(function (d) { b(m, d * 0.44, 0.32, -0.95, 0.9, 0.16, 0.5, 0x2a5ac8, "gloss", 0, d * 0.5); }); }, tailAt: [0, 1.5, -0.95],
    },
    Robot: {
      make: function (m) {
        m.add("rboxL", 0, 1.05, 0, 1.2, 1.15, 0.95, 0xd8e0ee, 0, 0, 0, "metal");
        m.add("rbox", 0, 1.1, 0.48, 0.7, 0.5, 0.08, 0x2a3a5a); [-0.18, 0, 0.18].forEach(function (x, i) { b(m, x, 1.12, 0.54, 0.13, 0.13, 0.08, [0xff4a5a, 0xffd23a, 0x4aff8a][i], "glow"); });
        m.add("rboxL", 0, 2.1, 0.05, 1.45, 1.05, 1.1, 0xeef4ff, 0, 0, 0, "metal");
        m.add("rboxL", 0, 2.1, 0.55, 1.15, 0.72, 0.2, 0x101a30, 0, 0, 0, "gloss");
        [-1, 1].forEach(function (d) { b(m, d * 0.27, 2.14, 0.66, 0.24, 0.3, 0.08, 0x4ae8ff, "glow"); m.add("cyl", d * 0.8, 2.1, 0.05, 0.36, 0.2, 0.36, 0xff8a2a, 0, 0, 1.57); });
        m.add("rbox", 0, 1.9, 0.66, 0.26, 0.05, 0.05, 0x4ae8ff, 0, 0, 0, "glow");
        m.add("cyl", 0, 2.78, 0, 0.08, 0.36, 0.08, 0x8a96a8); b(m, 0, 3.02, 0, 0.26, 0.26, 0.26, 0xff4a5a, "glow");
      },
      legs: L2, leg: function (m) { m.add("cyl", 0, -0.08, 0, 0.22, 0.36, 0.22, 0x6a7688); m.add("rboxL", 0, -0.29, 0.08, 0.46, 0.24, 0.62, 0xff8a2a); },
      wing: function (m) { m.add("cyl", 0.14, -0.25, 0, 0.18, 0.55, 0.18, 0x6a7688); m.add("rboxL", 0.14, -0.62, 0.04, 0.36, 0.36, 0.36, 0xff8a2a); }, wingAt: [0.6, 1.42, 0], arms: 1,
    },
    StarShark: {
      make: function (m) {
        b(m, 0, 1.45, 0, 1.25, 1.15, 2.3, 0x4a5aa8, "gloss");
        b(m, 0, 1.22, 0.16, 1.06, 0.78, 2.0, 0xf2f6ff);
        eyes(m, { x: 0, y: 1.5, z: 0.4, s: 1.1 }, { dx: 0.46, z: 0.36, r: 0.23, noCheek: 1 });
        m.add("rbox", 0, 1.14, 1.0, 0.68, 0.18, 0.2, 0x5a1a2a);
        for (var i = 0; i < 5; i++) m.add("cone", -0.26 + i * 0.13, 1.2, 1.1, 0.12, 0.17, 0.1, WHITE, Math.PI, 0, 0, "gloss");
        m.add("cone", 0, 2.2, -0.1, 0.22, 0.9, 0.85, 0x4a5aa8, -0.4, 0, 0);
        for (var j = 0; j < 8; j++) { var a = j * 2.4; b(m, Math.sin(a) * 0.5, 1.86 - (j % 3) * 0.12, Math.cos(a) * 0.75 - 0.1, 0.12, 0.09, 0.12, 0xffe88a, "glow"); }
      },
      wing: wing(0x4a5aa8, 0x3a488a, 0.95), wingAt: [0.5, 1.2, 0.15], hover: 0.4, fast: 1,
      tail: function (m) { b(m, 0, 0, -0.3, 0.42, 0.42, 0.9, 0x4a5aa8, "gloss"); m.add("cone", 0, 0.42, -0.78, 0.16, 0.95, 0.42, 0x4a5aa8, -0.6, 0, 0); m.add("cone", 0, -0.24, -0.72, 0.16, 0.6, 0.34, 0x4a5aa8, -2.4, 0, 0); }, tailAt: [0, 1.45, -1.0],
    },
    BlackHole: {
      make: function (m) {
        b(m, 0, 1.6, 0, 1.45, 1.45, 1.45, 0x07040f, "gloss");
        eyes(m, { x: 0, y: 1.65, z: 0.12, s: 1.08 }, { c: 0xffffff, r: 0.27, noCheek: 1 });
        m.add("rbox", 0, 1.32, 0.72, 0.28, 0.06, 0.06, 0xffffff, 0, 0, 0, "glow");
      },
      ring: [0xff8a2a, 0xb06bff, 0xffd87a], hover: 0.6,
    },
    PrimeCrystal: {
      make: function (m) {
        m.add("cone", 0, 2.2, 0, 1.3, 1.3, 1.3, 0x5af0ff, 0, 0, 0, "gloss"); m.add("cone", 0, 1.05, 0, 1.3, 1.0, 1.3, 0x2ac8f0, Math.PI, 0, 0, "gloss");
        m.add("cone", 0, 2.15, 0, 0.8, 1.6, 0.8, 0xd8ffff, 0, 0.4, 0, "glow");
        [-1, 1].forEach(function (d) { m.add("cone", d * 0.82, 1.5, 0, 0.36, 0.95, 0.36, 0x9affff, 0, 0, -d * 0.25, "glow"); });
        eyes(m, { x: 0, y: 1.65, z: 0.05, s: 0.95 }, { r: 0.3 });
      },
      ring: [0x9affff, 0xffffff, 0x5af0ff], hover: 0.6,
    },
    RainbowCat: cat(0xffffff, 0xffe0f0, null, function (m) {
      [0xff5a7a, 0xffa02a, 0xffe24a, 0x5ad86a, 0x3ab8ff, 0xb06bff].forEach(function (c, i) { m.add("tor", 0, 0.96, 0.28 - i * 0.24, 1.16 - Math.abs(i - 2) * 0.06, 1.04 - Math.abs(i - 2) * 0.05, 2.6, c); });
    }),
    Butterfly: {
      make: function (m) {
        b(m, 0, 1.3, -0.15, 0.5, 0.56, 1.2, 0x3a2a5a);
        var H = { x: 0, y: 1.6, z: 0.45, s: 0.72 };
        b(m, 0, 1.6, 0.45, 0.96, 0.9, 0.86, 0x4a3a72);
        eyes(m, H, { white: 1 });
        [-1, 1].forEach(function (d) { m.add("cyl", d * 0.22, 2.2, 0.5, 0.05, 0.55, 0.05, 0x3a2a5a, 0, 0, -d * 0.4); b(m, d * 0.34, 2.48, 0.5, 0.18, 0.18, 0.18, 0xffe24a, "glow"); });
      },
      wing: function (m) { b(m, 0.7, 0.05, 0.3, 1.35, 0.08, 1.05, 0x3a9aff); b(m, 0.75, 0.08, 0.32, 0.85, 0.08, 0.62, 0x9ae8ff); b(m, 0.5, 0.03, -0.5, 0.95, 0.08, 0.85, 0xff6ac8); b(m, 0.55, 0.07, -0.5, 0.5, 0.08, 0.42, 0xffe24a, "glow"); }, wingAt: [0.12, 1.42, -0.1], fly: 1.3, flap: 1.6,
    },
    Flamingo: {
      make: function (m) {
        b(m, 0, 1.45, -0.15, 0.98, 0.9, 1.3, 0xff6a9a); m.add("cone", 0, 1.62, -0.9, 0.5, 0.6, 0.3, 0xff4a82, -1.2, 0, 0);
        for (var i = 0; i < 6; i++) b(m, 0, 1.6 + i * 0.2, 0.46 + Math.sin(i * 0.75) * 0.24, 0.3, 0.34, 0.3, 0xff7aa8);
        var H = { x: 0, y: 2.82, z: 0.5, s: 0.66 };
        b(m, 0, 2.82, 0.5, 0.86, 0.8, 0.82, 0xff7aa8); eyes(m, H, {});
        m.add("cone", 0, 2.7, 1.05, 0.3, 0.5, 0.26, 0xffe8d0, 1.9, 0, 0); b(m, 0, 2.58, 1.25, 0.18, 0.2, 0.18, BLACK);
      },
      legs: [[-0.2, 1.1, 0], [0.2, 1.1, 0]], leg: birdLeg(0xff8ab0, 1.05), wing: wing(0xff4a82, 0xff9ac0, 0.8), wingAt: [0.42, 1.55, -0.1],
    },
    NeonParrot: {
      make: function (m) {
        var H = biped(m, 0x2ae86a, 0xffe83a, { w: 0.95 });
        b(m, 0, H.y + 0.3, H.z - 0.05, 1.1, 0.7, 1.02, 0xff3a8a);
        [-1, 1].forEach(function (d) { b(m, d * 0.34, H.y + 0.04, H.z + 0.42, 0.5, 0.52, 0.34, WHITE); });
        eyes(m, H, { noCheek: 1, z: 0.6, r: 0.26 });
        m.add("cone", 0, H.y - 0.16, H.z + 0.7, 0.44, 0.56, 0.4, 0xffa01a, 2.0, 0, 0, "gloss");
        [-0.15, 0.02, 0.18].forEach(function (d, i) { m.add("cone", d, H.y + 0.78, H.z - 0.12, 0.2, 0.62, 0.14, [0xff3a8a, 0xffe83a, 0x3ae8ff][i], -0.4, 0, -d * 2, "glow"); });
      },
      legs: L2, leg: birdLeg(0x5a5a6a, 0.34), wing: wing(0x3a8aff, 0x3affe0, 1.25), wingAt: [0.44, 1.35, 0], fly: 1.4,
      tail: function (m) { [0xff3a8a, 0x3a8aff, 0xffe83a].forEach(function (c, i) { b(m, (i - 1) * 0.16, -0.2, -0.5, 0.18, 0.1, 1.2, c, null, 0.5, (i - 1) * 0.2); }); }, tailAt: [0, 0.75, -0.35],
    },
    MagicBat: {
      make: function (m) {
        var H = { x: 0, y: 1.5, z: 0.05, s: 1.02 };
        b(m, 0, 1.5, 0, 1.32, 1.28, 1.16, 0x5a2a9a); b(m, 0, 1.3, 0.2, 0.98, 0.8, 0.84, 0x8a5ad0);
        ears(m, H, "point", 0x5a2a9a, 0xff7ad8); eyes(m, H, { c: 0xffe24a, white: 0, r: 0.3, y: 0.08 });
        [-1, 1].forEach(function (d) { m.add("cone", d * 0.13, 1.2, 0.62, 0.1, 0.2, 0.08, WHITE, Math.PI, 0, 0, "gloss"); });
        m.add("cyl", 0, 2.14, 0, 1.3, 0.08, 1.3, 0x2a1a5a); m.add("cone", 0.05, 2.62, 0, 0.8, 1.05, 0.8, 0x2a1a5a, 0, 0, -0.15); m.add("cyl", 0, 2.25, 0, 0.8, 0.16, 0.8, 0xffc83a, 0, 0, 0, "metal"); b(m, 0.2, 2.65, 0.28, 0.18, 0.18, 0.1, 0xffe24a, "glow");
      },
      wing: batWing(0x5a2a9a, 0xb06bff, 1.25), wingAt: [0.5, 1.55, 0], fly: 1.3, flap: 1.3,
    },
    RainbowGhost: {
      make: function (m) {
        b(m, 0, 1.85, 0, 1.5, 1.5, 1.35, 0xffffff, "gloss");
        [0xff9ac0, 0xffd08a, 0xfff2a0, 0xa8f0b0, 0xa0d8ff, 0xd0b0ff].forEach(function (c, i) { m.add("cyl", 0, 1.72 - i * 0.18, 0, 1.46 + i * 0.03, 0.2, 1.3 + i * 0.03, c, 0, 0, 0, "gloss"); });
        for (var i = 0; i < 8; i++) { var a = (i / 8) * 6.283; b(m, Math.sin(a) * 0.62, 0.72, Math.cos(a) * 0.55, 0.5, 0.5, 0.5, 0xd0b0ff); }
        eyes(m, { x: 0, y: 1.95, z: 0.1, s: 1.08 }, { r: 0.32 }); b(m, 0, 1.62, 0.73, 0.26, 0.32, 0.12, 0x5a1a4a);
      },
      wing: function (m) { b(m, 0.2, -0.08, 0.14, 0.52, 0.3, 0.32, 0xffffff); }, wingAt: [0.66, 1.5, 0.15], arms: 1, hover: 0.6,
    },
    CosmoKraken: squid(0x1a2a7a, 0xff5ae0, 0x0a0a3a, 1),
    DivineChicken: {
      make: function (m) {
        var H = biped(m, 0xfffdf0, 0xffffff, { w: 1.14 });
        [-0.2, 0, 0.2].forEach(function (z, i) { b(m, 0, H.y + 0.64 + (i === 1 ? 0.1 : 0), H.z + z, 0.2, 0.42, 0.34, 0xff2a3a, "gloss"); });
        eyes(m, H, {}); beak(m, H, 0xffa81a, 0.42); b(m, 0, H.y - 0.42, H.z + 0.58, 0.24, 0.36, 0.18, 0xff2a3a, "gloss");
        m.add("tor", 0, H.y + 1.08, H.z - 0.05, 1.2, 1.2, 1.6, 0xffe24a, 1.4, 0, 0, "glow");
      },
      legs: L2, leg: birdLeg(0xffa81a, 0.36), wing: wing(0xffffff, 0xffe89a, 1.7, 1.3), wingAt: [0.5, 1.45, -0.05], ring: [0xffe24a, 0xffffff, 0xffc83a], fly: 1.0,
      tail: function (m) { [-0.4, 0, 0.4].forEach(function (a) { b(m, a * 0.6, 0.35, -0.25, 0.24, 0.9, 0.4, 0xffffff, null, -0.6, 0, -a); }); }, tailAt: [0, 1.0, -0.5],
    },
  };
  P3.DEFS = D;

  // ------------------------------------------------------------------
  // Bauen und bewegen
  // ------------------------------------------------------------------
  /** Umfärber für verschmolzene Pets (die Augen lässt eyes() echt) */
  function tierFn(id) {
    var k = /_([GR])$/.exec(id);
    if (!k) return null;
    return function (hex, y, mat) {
      if (hex === BLACK) return [hex, mat];
      var l = (((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11) / 255;
      if (k[1] === "G") {
        l = Math.min(1, l * 1.05);
        return [(Math.round(196 + 59 * l) << 16) | (Math.round(100 + 92 * l) << 8) | Math.round(4 + 26 * l * l), mat === "glow" ? "glow" : "gloss"];
      }
      var g = Math.round(60 + 195 * l); // grau = Helligkeit, die Farbe kommt je Ecke
      return [(g << 16) | (g << 8) | g, "gloss"];
    };
  }
  function rainbow(g) {
    var c = new T.Color();
    g.traverse(function (o) {
      if (!o.geometry || o.userData.mat !== "gloss") return;
      var p = o.geometry.attributes.position;
      var q = o.geometry.attributes.color;
      for (var i = 0; i < p.count; i++) {
        var l = q.getX(i);
        if (Math.abs(l - q.getY(i)) > 0.002 || Math.abs(l - q.getZ(i)) > 0.002) continue;
        var h = p.getY(i) * 0.36 + p.getX(i) * 0.1 + p.getZ(i) * 0.12 + 0.9;
        c.setHSL(h - Math.floor(h), 0.95, 0.56).convertSRGBToLinear();
        l = 0.35 + 0.75 * l;
        q.setXYZ(i, c.r * l, c.g * l, c.b * l);
      }
    });
  }
  var tint = null;
  var isRainbow = false;
  function part(fn) {
    var m = new Mdl.Merger(tint);
    fn(m);
    var g = m.build();
    if (isRainbow) rainbow(g);
    g.traverse(function (o) {
      if (o.geometry) o.geometry.userData.shared = true;
    });
    return g;
  }
  function template(id) {
    if (cache[id]) return cache[id];
    var d = D[id.replace(/_[GR]$/, "")] || D.Hamster;
    tint = tierFn(id);
    isRainbow = /_R$/.test(id);
    var t = { d: d, body: part(d.make) };
    if (d.leg) t.leg = part(d.leg);
    if (d.wing) t.wing = part(d.wing);
    if (d.tail) t.tail = part(d.tail);
    if (d.tent)
      t.tent = part(function (m) {
        for (var i = 0; i < 4; i++) b(m, 0, -0.16 - i * 0.26, i * i * 0.05, 0.36 - i * 0.06, 0.4, 0.36 - i * 0.06, i % 2 ? d.tentC[1] : d.tentC[0], i % 2 ? "gloss" : null);
      });
    if (d.ring)
      t.ring = part(function (m) {
        m.add("tor", 0, 0, 0, 2.5, 2.5, 1.2, d.ring[0], 0, 0, 0, "glow");
        m.add("tor", 0, 0, 0, 2.9, 2.9, 0.7, d.ring[1], 0, 0, 0, "glow");
        for (var i = 0; i < 6; i++) b(m, Math.sin(i * 1.05) * 1.4, Math.cos(i * 1.05) * 1.4, 0, 0.18, 0.18, 0.18, d.ring[2], "glow");
      });
    return (cache[id] = t);
  }
  P3.has = function (id) {
    return !!D[String(id).replace(/_[GR]$/, "")];
  };
  P3.make = function (id) {
    if (!T) {
      T = root.THREE;
      Mdl = IM.Models;
    }
    var t = template(id);
    var d = t.d;
    var g = new T.Group();
    var rt = new T.Group();
    g.add(rt);
    var body = new T.Group();
    rt.add(body);
    body.add(t.body.clone());
    var o = { d: d, rt: rt, body: body, legs: [], wings: [], tent: [], tail: null, ring: null, ph: Math.random() * 6, look: 0 };
    (d.legs || []).forEach(function (l) {
      var m = t.leg.clone();
      m.position.set(l[0], l[1], l[2]);
      rt.add(m);
      o.legs.push(m);
    });
    if (d.wing)
      [1, -1].forEach(function (s) {
        var m = t.wing.clone();
        var w = new T.Group();
        // gespiegelt über eine Drehung, damit die Flächen außen bleiben
        m.scale.x = s;
        w.add(m);
        w.position.set(d.wingAt[0] * s, d.wingAt[1], d.wingAt[2]);
        body.add(w);
        o.wings.push(w);
      });
    if (d.tail) {
      o.tail = t.tail.clone();
      o.tail.position.set(d.tailAt[0], d.tailAt[1], d.tailAt[2]);
      body.add(o.tail);
    }
    for (var i = 0; i < (d.tent || 0); i++) {
      var a = (i / d.tent) * 6.283 + 0.3;
      var hold = new T.Group();
      hold.position.set(Math.sin(a) * 0.45, 1.2, Math.cos(a) * 0.42);
      hold.rotation.y = a;
      var tm = t.tent.clone();
      hold.add(tm);
      body.add(hold);
      o.tent.push(tm);
    }
    if (d.ring) {
      o.ring = t.ring.clone();
      o.ring.position.y = 1.6;
      body.add(o.ring);
    }
    g.userData.pet = o;
    g.userData.petId = id;
    return g;
  };
  /** t = Zeit, sp = Tempo 0..1.5, joy = freut sich (springt) */
  P3.anim = function (g, t, sp, dt, joy) {
    var o = g.userData.pet;
    if (!o) return;
    var d = o.d;
    sp = Math.min(1.5, sp || 0);
    var run = Math.min(1, sp);
    var fly = d.fly ? d.fly : d.hover ? d.hover : 0;
    var T0 = t + o.ph;
    o.step = (o.step || 0) + (dt || 0.016) * (5 + sp * 8);
    var s = Math.sin(o.step);
    var y = 0;
    var sq = 1;
    var rx = 0;
    var rz = 0;
    if (fly) {
      y = fly + Math.sin(T0 * 2.6) * 0.22;
      rx = run * 0.22;
      rz = Math.sin(T0 * 1.7) * 0.05;
    } else if (joy || (d.hop && run > 0.05)) {
      var h = Math.abs(Math.sin(joy ? T0 * 6 : o.step * 0.62));
      y = h * (joy ? 0.95 : 0.75 * run);
      sq = 0.84 + Math.min(1, h * 2.4) * 0.2;
      rx = -Math.cos(joy ? T0 * 6 : o.step * 0.62) * 0.12 * run;
    } else if (run > 0.05) {
      y = Math.abs(Math.cos(o.step)) * 0.2 * run;
      sq = 1 + Math.sin(o.step * 2) * 0.035;
      rx = 0.07 * run;
      rz = (d.waddle ? 0.2 : 0.05) * s * run;
    } else sq = 1 + Math.sin(T0 * 2.6) * 0.022;
    o.rt.position.y = y;
    o.rt.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    o.rt.rotation.set(rx, 0, rz);
    // im Stehen neugierig umschauen
    o.body.rotation.y = (1 - run) * Math.sin(T0 * 0.7) * Math.max(0, Math.sin(T0 * 0.31)) * 0.5;
    var L = o.legs;
    for (var i = 0; i < L.length; i++) {
      var dg = L.length === 4 ? (i === 0 || i === 3 ? s : -s) : i ? -s : s;
      L[i].rotation.x = fly ? 0.7 + Math.sin(T0 * 3 + i) * 0.12 : y > 0.3 ? 0.55 : dg * 0.85 * run;
    }
    for (var w = 0; w < o.wings.length; w++) {
      var sd = w ? -1 : 1;
      if (d.arms) {
        o.wings[w].rotation.x = joy ? -2.4 + Math.sin(T0 * 12) * 0.3 : (w ? s : -s) * 0.7 * run;
        o.wings[w].rotation.z = sd * (0.12 + Math.abs(Math.sin(T0 * 2.6)) * 0.06 + (joy ? 0.35 : 0));
      } else {
        var fl = fly ? Math.sin(T0 * (d.flap ? 11 : d.hover ? 3.4 : 9)) * (d.hover ? 0.4 : 0.8) : joy ? Math.sin(T0 * 16) * 0.7 : -0.75 + Math.sin(T0 * 2.2) * 0.07 + run * Math.abs(s) * 0.6;
        o.wings[w].rotation.z = sd * (d.air && !fly && !joy ? 0.35 + Math.sin(T0 * (2.4 + run * 8)) * (0.12 + run * 0.4) : fl);
      }
    }
    if (o.tail) {
      o.tail.rotation.y = Math.sin(T0 * (d.hover ? 5 : 4 + run * 6 + (joy ? 8 : 0))) * (d.hover ? 0.45 : 0.3);
      o.tail.rotation.x = Math.sin(T0 * 1.9) * 0.08;
    }
    for (var q = 0; q < o.tent.length; q++) o.tent[q].rotation.x = -0.25 + Math.sin(T0 * 3 + q * 1.1) * 0.32 + run * 0.5;
    if (o.ring) o.ring.rotation.set(1.25 + Math.sin(T0 * 0.8) * 0.2, 0, T0 * 1.3);
  };
  P3.height = function (id) {
    var d = D[String(id).replace(/_[GR]$/, "")];
    return d && (d.fly || d.hover) ? 3.6 : 2.9;
  };
})(typeof window !== "undefined" ? window : globalThis);
