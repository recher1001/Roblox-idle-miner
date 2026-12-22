/*
  ride3d.js - die Loren-Achterbahn
  =================================================
  Eine Fahrt quer über die ganze Karte: Kettenlift, große Abfahrt, Looping.
  Mit dem Joystick (oder A/D) lehnt man sich nach links und rechts und
  sammelt dabei Münzen. Die Strecke steht in scenery3d.js (S.TRACK).
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Pl = IM.Play;
  var doc = root.document;
  var R = {};
  IM.Ride = R;
  var X = null;
  var T = null;
  var N = 0; // Stützstellen
  var L = 0; // Länge
  var ds = 0;
  var P = null; // Ort, Richtung, Oben, Tempo je Stützstelle
  var D = null;
  var U = null;
  var Vv = null;
  var sTop = 0;
  var sLoop = [0, 0];
  var sStart = 0;
  var cars = [];
  var riders = [];
  var coins = [];
  var coinMesh = null;
  var bulbs = null;
  var train = { s: 0, v: 0, run: false, wait: 25, lap: 0 };
  var place = null;
  var RED = 0xe2382e;
  var GAP = 5.4;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function wrap(s) {
    s %= L;
    return s < 0 ? s + L : s;
  }
  function V3(x, y, z) {
    return new T.Vector3(x, y, z);
  }

  // ------------------------------------------------------------------
  // Strecke berechnen
  // ------------------------------------------------------------------
  function compute() {
    var S = IM.Scenery;
    var pts = [];
    var lo = 0;
    var hi = 0;
    var peak = 0;
    S.TRACK.forEach(function (p) {
      if (p === "loop") {
        var o = S.LOOP;
        lo = pts.length;
        for (var i = 0; i <= 14; i++) {
          var a = (i / 14) * Math.PI * 2;
          pts.push(V3(o.x + Math.sin(a) * o.r + (i / 14 - 0.5) * 7, o.y + o.r * (1 - Math.cos(a)), o.z - 3.4 + (i / 14) * 6.8));
        }
        hi = pts.length - 1;
        return;
      }
      if (!pts.length || p[1] > pts[peak].y) peak = pts.length;
      pts.push(V3(p[0], p[1], p[2]));
    });
    var c = new T.CatmullRomCurve3(pts, true, "centripetal");
    c.arcLengthDivisions = 3000;
    N = [360, 620, 860, 1000][X.Q];
    L = c.getLength();
    ds = L / N;
    P = [];
    D = [];
    U = [];
    Vv = new Float32Array(N);
    var i;
    for (i = 0; i < N; i++) {
      var t = c.getUtoTmapping(i / N);
      P.push(c.getPoint(t));
      D.push(c.getTangent(t));
    }
    function sOf(k) {
      // Bogenlänge zum Stützpunkt k der Vorlage
      var q = pts[k];
      var b = 1e9;
      var bi = 0;
      for (var j = 0; j < N; j++) {
        var d = P[j].distanceToSquared(q);
        // Loop-Ein- und Ausgang liegen dicht beieinander: Höhe und Reihenfolge reichen
        if (d < b) {
          b = d;
          bi = j;
        }
      }
      return bi * ds;
    }
    sTop = sOf(peak);
    sLoop = [sOf(lo), sOf(hi)];
    if (sLoop[1] < sLoop[0]) sLoop.reverse();
    // Tempo: Lift, dann frei fallen mit etwas Reibung, am Ende bremsen
    var v2 = 14 * 14;
    for (i = 0; i < N; i++) {
      var s = i * ds;
      if (s < sTop) {
        Vv[i] = s < 26 ? 9 + s * 0.42 : 20;
        v2 = Vv[i] * Vv[i];
      } else {
        v2 += 2 * 27 * (P[i - 1].y - P[i].y) - 0.00125 * v2 * ds;
        if (v2 < 24 * 24) v2 = 24 * 24;
        Vv[i] = Math.min(62, Math.sqrt(v2));
        Vv[i] = Math.min(Vv[i], 7 + Math.sqrt(2 * 20 * Math.max(0, L - s)));
      }
    }
    // Oben: in Kurven legt sich die Bahn hinein, im Looping zeigt es zur Mitte
    var raw = [];
    var sm = Math.max(2, Math.round(6 / ds));
    for (i = 0; i < N; i++) {
      var a0 = D[(i - sm + N) % N];
      var a1 = D[(i + sm) % N];
      var k = a1.clone().sub(a0).multiplyScalar(1 / (2 * sm * ds));
      var inLoop = i * ds > sLoop[0] - 8 && i * ds < sLoop[1] + 8;
      var v = Math.max(20, Vv[i]);
      k.multiplyScalar(v * v * (inLoop ? 1.6 : 0.62));
      if (!inLoop) k.y = clamp(k.y, -14, 40);
      k.y += 30;
      k.addScaledVector(D[i], -k.dot(D[i])).normalize();
      raw.push(k);
    }
    for (var pass = 0; pass < 3; pass++) {
      var out = [];
      for (i = 0; i < N; i++) {
        var m = V3(0, 0, 0);
        for (var j = -sm; j <= sm; j++) m.add(raw[(i + j + N) % N]);
        m.addScaledVector(D[i], -m.dot(D[i])).normalize();
        out.push(m);
      }
      raw = out;
    }
    U = raw;
    // Bahnhof: dort steht der Zug
    var best = 1e9;
    for (i = 0; i < N; i++) {
      var q = Math.abs(P[i].x - S.SPOTS.station[0]) + Math.abs(P[i].z - (S.SPOTS.station[1] + 5)) + P[i].y;
      if (q < best) {
        best = q;
        sStart = i * ds;
      }
    }
  }
  var fr = null;
  function frame(s, o) {
    o = o || fr;
    var f = wrap(s) / ds;
    var i = Math.floor(f) % N;
    var j = (i + 1) % N;
    var k = f - Math.floor(f);
    o.p.lerpVectors(P[i], P[j], k);
    o.t.lerpVectors(D[i], D[j], k).normalize();
    o.u.lerpVectors(U[i], U[j], k);
    o.r.crossVectors(o.u, o.t).normalize();
    o.u.crossVectors(o.t, o.r).normalize();
    o.v = Vv[i] + (Vv[j] - Vv[i]) * k;
    return o;
  }
  function newFrame() {
    return { p: V3(0, 0, 0), t: V3(0, 0, 1), u: V3(0, 1, 0), r: V3(1, 0, 0), v: 0 };
  }
  R._frame = function (s) {
    return frame(s, newFrame());
  };

  // ------------------------------------------------------------------
  // Schienen, Schwellen, Stützen
  // ------------------------------------------------------------------
  function buildTrack() {
    var pos = [];
    var col = [];
    var nor = [];
    var idx = [];
    var c = new T.Color();
    function tube(ox, oy, r, hex, rad, every) {
      c.setHex(hex);
      var base = pos.length / 3;
      var n = 0;
      for (var i = 0; i <= N; i += every) {
        var q = i % N;
        var Rr = V3(0, 0, 0).crossVectors(U[q], D[q]).normalize();
        for (var a = 0; a < rad; a++) {
          var w = (a / rad) * Math.PI * 2;
          var x = Math.cos(w);
          var y = Math.sin(w);
          pos.push(P[q].x + Rr.x * (ox + x * r) + U[q].x * (oy + y * r), P[q].y + Rr.y * (ox + x * r) + U[q].y * (oy + y * r), P[q].z + Rr.z * (ox + x * r) + U[q].z * (oy + y * r));
          nor.push(Rr.x * x + U[q].x * y, Rr.y * x + U[q].y * y, Rr.z * x + U[q].z * y);
          col.push(c.r, c.g, c.b);
        }
        n++;
      }
      for (var k = 0; k < n - 1; k++)
        for (var b = 0; b < rad; b++) {
          var A = base + k * rad + b;
          var B = base + k * rad + ((b + 1) % rad);
          idx.push(A, B, A + rad, B, B + rad, A + rad);
        }
    }
    var rad = X.Q >= 2 ? 6 : 4;
    tube(-1.15, 0, 0.2, RED, rad, 1);
    tube(1.15, 0, 0.2, RED, rad, 1);
    tube(0, -0.95, 0.36, 0xffc42e, rad, 1);
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    var mat = X.Q > 0 ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.25, side: T.DoubleSide }) : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    var m = new T.Mesh(g, mat);
    m.castShadow = X.Q >= 2;
    m.frustumCulled = false;
    X.scene.add(m);
    // Schwellen
    var step = 2.6;
    var n = Math.floor(L / step);
    var tm = new T.InstancedMesh(new T.BoxGeometry(3.1, 0.22, 0.5), X.Q > 0 ? new T.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.85 }) : new T.MeshLambertMaterial({ color: 0x7a4a26 }), n);
    var vm = new T.InstancedMesh(new T.BoxGeometry(0.26, 0.9, 0.26), tm.material, n);
    var M4 = new T.Matrix4();
    var f = newFrame();
    var ps = V3(0, 0, 0);
    for (var i = 0; i < n; i++) {
      frame(i * step, f);
      M4.makeBasis(f.r, f.u, f.t);
      ps.copy(f.p).addScaledVector(f.u, -0.26);
      M4.setPosition(ps);
      tm.setMatrixAt(i, M4);
      ps.copy(f.p).addScaledVector(f.u, -0.6);
      M4.setPosition(ps);
      vm.setMatrixAt(i, M4);
    }
    tm.castShadow = X.Q >= 2;
    tm.frustumCulled = vm.frustumCulled = false;
    X.scene.add(tm);
    if (X.Q > 0) X.scene.add(vm);
    supports();
    // Lichterkette
    var bn = Math.floor(L / 9);
    bulbs = new T.InstancedMesh(new T.IcosahedronGeometry(0.24, X.Q >= 2 ? 1 : 0), new T.MeshBasicMaterial({ color: 0xffffff }), bn * 2);
    var cols = [0xffd24a, 0xff6a5a, 0x5ad8ff, 0x8aff7a];
    for (i = 0; i < bn; i++) {
      frame(i * 9, f);
      for (var sd = 0; sd < 2; sd++) {
        ps.copy(f.p).addScaledVector(f.r, sd ? 1.62 : -1.62).addScaledVector(f.u, -0.2);
        M4.makeTranslation(ps.x, ps.y, ps.z);
        bulbs.setMatrixAt(i * 2 + sd, M4);
        bulbs.setColorAt(i * 2 + sd, c.setHex(cols[i % 4]));
      }
    }
    bulbs.frustumCulled = false;
    X.scene.add(bulbs);
  }
  function supports() {
    var mg = new IM.Models.Merger();
    var f = newFrame();
    var S = IM.Scenery;
    var up = V3(0, 1, 0);
    var qq = new T.Quaternion();
    var eu = new T.Euler();
    function beam(a, b, r, hex) {
      var d = b.clone().sub(a);
      var len = d.length();
      qq.setFromUnitVectors(up, d.normalize());
      eu.setFromQuaternion(qq);
      mg.add("cyl", (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r * 2, len, r * 2, hex, eu.x, eu.y, eu.z);
    }
    function freeAt(x, z) {
      if (X.blocked(x, 1, z) || X.blocked(x + 1.5, 1, z) || X.blocked(x - 1.5, 1, z) || X.blocked(x, 1, z + 1.5) || X.blocked(x, 1, z - 1.5)) return false;
      var sp = S.splatAt(x, z);
      if (sp[0] + sp[1] + sp[2] > 0.25) return false;
      return Math.abs(z - 80) > 26 && !(Math.hypot(x - S.ARENA[0], z - S.ARENA[1]) < 46);
    }
    var last = -99;
    for (var s = 24; s < L - 14; s += 2) {
      frame(s, f);
      if (s - last < 20 || f.u.y < 0.45) continue;
      var gy = Math.max(-1, S.height(f.p.x, f.p.z));
      var h = f.p.y - 1.1 - gy;
      if (h < 1.6) continue;
      var top = f.p.clone().addScaledVector(f.u, -1.1);
      var legs = h > 17 ? [1, -1] : [0];
      var rx = f.r.x;
      var rz = f.r.z;
      var rl = Math.hypot(rx, rz) || 1;
      var foot = legs.map(function (k) {
        var w = k * (1.5 + h * 0.13);
        return V3(top.x + (rx / rl) * w, 0, top.z + (rz / rl) * w);
      });
      if (
        !foot.every(function (q) {
          return freeAt(q.x, q.z);
        })
      )
        continue;
      last = s;
      foot.forEach(function (q) {
        q.y = S.height(q.x, q.z) - 0.5;
        beam(q, top, 0.42, 0xa87848);
        mg.add("cyl", q.x, Math.max(0, q.y + 0.5) + 0.35, q.z, 2.1, 0.8, 2.1, 0x8a8478);
        if (Math.abs(q.x) < 200 && q.z > -160 && q.z < 260) IM.World.addSolid(q.x - 0.7, -1, q.z - 0.7, q.x + 0.7, 9, q.z + 0.7, { noRay: true });
      });
      if (foot.length === 2)
        [0.35, 0.68].forEach(function (k) {
          beam(foot[0].clone().lerp(top, k), foot[1].clone().lerp(top, k), 0.26, 0xe2382e);
        });
    }
    // Looping-Gestell
    var o = S.LOOP;
    [-1, 1].forEach(function (k) {
      var a = V3(o.x + k * 17.5, -0.5, o.z + k * 7);
      var b = V3(o.x + k * (o.r - 0.5), o.y + o.r, o.z + k * 1.9);
      beam(a, b, 0.5, 0xa87848);
      beam(V3(o.x + k * 9, -0.5, o.z + k * 9), V3(o.x + k * 2.5, o.y + o.r * 2 + 0.9, o.z + k * 0.6), 0.5, 0xa87848);
      IM.World.addSolid(a.x - 0.8, -1, a.z - 0.8, a.x + 0.8, 9, a.z + 0.8, { noRay: true });
      IM.World.addSolid(o.x + k * 9 - 0.8, -1, o.z + k * 9 - 0.8, o.x + k * 9 + 0.8, 9, o.z + k * 9 + 0.8, { noRay: true });
    });
    var g = mg.build(X.Q >= 1);
    X.scene.add(g);
  }
  function buildStation() {
    var c = IM.Scenery.SPOTS.station;
    var m = Pl.model("coasterStation");
    m.rotation.y = Math.PI; // Bahnsteig nach Westen, zum Weg hin
    m.position.set(c[0], 0, c[1]);
    X.scene.add(m);
    IM.World.addSolid(c[0] - 9.2, 0, c[1] - 9, c[0] - 2, 1.95, c[1] + 9, { noRay: true });
    IM.World.addSolid(c[0] - 10.6, 0, c[1] - 9, c[0] - 9.2, 0.95, c[1] + 9, { noRay: true });
    IM.World.addSolid(c[0] - 1.6, 0, c[1] - 9, c[0] + 1.6, 1.4, c[1] + 9, { noRay: true });
  }

  // ------------------------------------------------------------------
  // Zug
  // ------------------------------------------------------------------
  function buildTrain() {
    var Mdl = IM.Models;
    for (var i = 0; i < 3; i++) {
      var g = new T.Group();
      g.add(Pl.model("coasterCar"));
      X.dynGroup.add(g);
      cars.push(g);
      var h = Mdl.human(Mdl.lookFor(Mdl.hash("fahrgast" + i), ["Common", "Rare", "Epic"][i]), {});
      X.dynGroup.add(h);
      riders.push(h);
    }
  }
  var B4 = null;
  function placeCars(s, lean, mine, dt, clock) {
    for (var i = 0; i < 3; i++) {
      var f = frame(s + (2 - i) * GAP);
      var ln = i ? lean * 0.6 : lean;
      var ang = -ln * 0.42;
      var r = f.r;
      // um die Fahrtrichtung kippen
      fq.setFromAxisAngle(f.t, ang);
      B4.makeBasis(f.r, f.u, f.t);
      var c = cars[i];
      c.quaternion.setFromRotationMatrix(B4).premultiply(fq);
      c.position.copy(f.p).addScaledVector(f.u, 0.15).addScaledVector(r, ln * 0.35);
      var h = i === 2 && mine ? null : riders[i];
      riders[i].visible = !!h;
      if (h) {
        seat(h, c);
        var down = clamp(-f.t.y * 1.7 + 0.1, 0, 1);
        Mdl().animHuman(h, train.run || mine ? down : 0, "coaster", 1);
        if (h.userData.limbs) Mdl().blendHuman(h, dt, 9);
      }
    }
  }
  function Mdl() {
    return IM.Models;
  }
  var fq = null;
  var sv = null;
  function seat(g, car) {
    sv.set(0, 0.62, -0.75).applyQuaternion(car.quaternion);
    g.position.copy(car.position).add(sv);
    g.quaternion.copy(car.quaternion);
  }

  // ------------------------------------------------------------------
  // Münzen
  // ------------------------------------------------------------------
  function buildCoins() {
    var s = sTop + 26;
    var k = 0;
    while (s < L - 90) {
      var side = Math.sin(k * 12.9898 + 4) > 0 ? 1 : -1;
      if (s > sLoop[0] - 30 && s < sLoop[1] + 6) {
        s += 8;
        continue;
      }
      for (var i = 0; i < 5; i++) coins.push({ s: s + i * 6.5, side: side, got: false });
      s += 5 * 6.5 + 26;
      k++;
    }
    var g = new T.CylinderGeometry(0.85, 0.85, 0.24, 20);
    g.rotateX(Math.PI / 2);
    coinMesh = new T.InstancedMesh(g, X.Q > 0 ? new T.MeshStandardMaterial({ color: 0xffc21e, roughness: 0.25, metalness: 0.6, emissive: 0x8a5200, emissiveIntensity: 0.6 }) : new T.MeshLambertMaterial({ color: 0xffc21e, emissive: 0x7a4a00 }), coins.length);
    coinMesh.frustumCulled = false;
    coinMesh.visible = false;
    X.scene.add(coinMesh);
    var f = newFrame();
    coins.forEach(function (c) {
      frame(c.s, f);
      c.p = f.p.clone().addScaledVector(f.r, c.side * 2.9).addScaledVector(f.u, 3.3);
    });
  }
  function drawCoins(clock) {
    var m = B4;
    coins.forEach(function (c, i) {
      m.makeRotationY(clock * 4 + i * 0.5);
      if (c.got) m.makeScale(0, 0, 0);
      m.setPosition(c.p.x, c.p.y, c.p.z);
      coinMesh.setMatrixAt(i, m);
    });
    coinMesh.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------
  // Mitfahren
  // ------------------------------------------------------------------
  var hud = null;
  function setHud(html) {
    if (!hud) {
      hud = doc.createElement("div");
      hud.className = "fun-hud ride-hud";
      doc.getElementById("app").appendChild(hud);
    }
    hud.hidden = !html;
    if (html && hud._h !== html) {
      hud._h = html;
      hud.innerHTML = html;
    }
  }
  var ride = null;
  R.riding = function () {
    return !!ride;
  };
  R.start = function () {
    if (!X || ride || Pl.mode() || Pl.busy()) return;
    var pl = X.player;
    ride = { t: 0, lean: 0, got: 0, combo: 0, v: 0, d: 0, tick: 0, wh: 0, cu: V3(0, 1, 0), cp: null, shot: "", mult: Pl.fair("ride", 150) };
    train.run = false;
    train.s = sStart;
    coins.forEach(function (c) {
      c.got = false;
    });
    coinMesh.visible = true;
    var s0 = sStart;
    Pl.setMode({
      id: "ride",
      code: 7,
      clean: true,
      pose: function () {
        return { mode: "coaster", t: ride ? clamp(-frame(train.s).t.y * 1.7 + 0.1, 0, 1) : 0 };
      },
      rot: function (M) {
        seat(M, cars[2]);
      },
      prompt: function () {
        return { none: true };
      },
      abort: function () {
        end(false);
      },
      step: function (dt) {
        var o = ride;
        o.t += dt;
        var mv = IM.World.readMove();
        o.lean += (clamp(-mv.s, -1, 1) - o.lean) * Math.min(1, dt * 7);
        if (o.t > 1.6) {
          var want = frame(s0 + o.d).v;
          if (s0 + o.d >= L) want = Math.min(want, 9);
          o.v += (want - o.v) * Math.min(1, dt * (o.d < 20 ? 1.4 : 5));
          o.d += o.v * dt;
        }
        var s = wrap(s0 + o.d);
        train.s = s;
        var f = frame(s);
        pl.p.copy(f.p);
        pl.v.set(0, 0, 0);
        pl.face = Math.atan2(f.t.x, f.t.z);
        pl.speed = 0;
        pl.onGround = false;
        pl.climbing = false;
        // Geräusche
        o.tick -= dt;
        if (o.d > 6 && s < sTop && s > 20 && o.tick < 0) {
          o.tick = 0.16;
          IM.Audio.sfx("tick", 0.35);
        }
        if (s > sTop && o.tick < 0) {
          o.tick = 1.5 - o.v * 0.014;
          IM.Audio.sfx("whoosh", clamp(o.v / 110, 0.1, 0.5));
        }
        if (!o.drop && s > sTop + 12 && s < sTop + 60) {
          o.drop = true;
          IM.Audio.sfx("bigwhoosh", 0.8);
          IM.Audio.sfx("crowd", 0.5);
        }
        // Münzen
        coins.forEach(function (c, i) {
          if (c.got || c.miss || Math.abs(c.s - s) > 2.4 + o.v * dt) return;
          if (c.s > s) return;
          if (o.lean * c.side > 0.35) {
            c.got = true;
            o.got++;
            o.combo++;
            IM.Audio.sfx("coins", 0.35 + Math.min(0.3, o.combo * 0.02));
            Pl.sparkle(6, c.p.x, c.p.y, c.p.z, [1, 0.85, 0.3], 7, 0.9);
          } else o.combo = 0;
        });
        if (o.d >= L) end(true);
      },
      cam: function (camera, dt, setFov, base) {
        var o = ride;
        var s = train.s;
        var f = frame(s, camF);
        var shot = o.t < 1.6 || (s < sTop && o.d < 62 && o.d < L * 0.5) ? "front" : s > sLoop[0] - 22 && s < sLoop[1] + 8 ? "loop" : "chase";
        var cut = shot !== o.shot;
        o.shot = shot;
        if (shot === "front") {
          var a = -0.42 - o.t * 0.07;
          camera.position.copy(f.p).addScaledVector(f.t, 6 + 13 * Math.cos(a)).addScaledVector(f.r, 13 * Math.sin(a)).addScaledVector(f.u, 6);
          camera.up.set(0, 1, 0);
          lookV.copy(f.p).addScaledVector(f.t, 5);
          camera.lookAt(lookV.x, lookV.y + 2.8, lookV.z);
          setFov(base - 6);
          o.cp = null;
          return true;
        }
        if (shot === "loop") {
          var q = IM.Scenery.LOOP;
          camera.up.set(0, 1, 0);
          camera.position.set(q.x - 12, 8, q.z - 37);
          lookV.set(q.x, q.y + q.r, q.z).lerp(f.p, 0.55);
          camera.lookAt(lookV);
          setFov(base + 2);
          o.cp = null;
          return true;
        }
        var want = wantV.copy(f.p).addScaledVector(f.t, -9.5).addScaledVector(f.u, 6.2);
        if (cut || !o.cp) {
          o.cp = want.clone();
          o.cu.copy(f.u);
        }
        o.cp.lerp(want, Math.min(1, dt * (9 + o.v * 0.25)));
        o.cu.lerp(f.u, Math.min(1, dt * 4)).normalize();
        camera.position.copy(o.cp);
        var sh = clamp((o.v - 34) / 200, 0, 0.12);
        camera.position.x += (Math.random() - 0.5) * sh;
        camera.position.y += (Math.random() - 0.5) * sh;
        if (camera.position.y < 1.4) camera.position.y = 1.4;
        camera.up.copy(o.cu);
        lookV.copy(f.p).addScaledVector(f.t, 9).addScaledVector(f.u, 2.4);
        camera.lookAt(lookV);
        camera.up.set(0, 1, 0);
        camera.rotateZ(o.lean * 0.07);
        setFov(base + clamp((o.v - 18) * 0.5, 0, 20));
        return true;
      },
    });
    IM.UI.toast(IM.UI.touch ? "🎢 Lehne dich mit dem Joystick nach links und rechts – sammle die Münzen!" : "🎢 Lehne dich mit A und D zur Seite – sammle die Münzen!", "gold");
    IM.Audio.sfx("go", 0.5);
  };
  function end(done) {
    var o = ride;
    if (!o) return;
    ride = null;
    Pl.setMode(null);
    setHud("");
    coinMesh.visible = false;
    var c = IM.Scenery.SPOTS.station;
    train.s = sStart;
    train.wait = 25;
    X.player.p.set(c[0] - 6, 2.0, c[1]);
    X.player.v.set(0, 0, 0);
    X.player.face = -Math.PI / 2;
    X.player.onGround = true;
    X.cam.yaw = Math.PI / 2;
    X.camera.up.set(0, 1, 0);
    if (!done) return;
    var d = IM.Extra.data();
    IM.Extra.count("ride");
    IM.Extra.count("coin", o.got);
    IM.Extra.xp(Math.round((10 + o.got * 0.5) * (o.mult < 1 ? 0.4 : 1)));
    var cash = IM.Extra.pay((60 + o.got * 4) * o.mult);
    var rec = o.got > d.RideBest;
    if (rec) d.RideBest = o.got;
    IM.UI.toast("🎢 " + o.got + " von " + coins.length + " Münzen! +" + cash + (rec && d.S.ride > 1 ? " · Neuer Rekord!" : ""), "gold");
    if (rec || o.got === coins.length) IM.UI.confetti(o.got === coins.length ? 140 : 60);
    IM.Audio.sfx("fanfare", 0.6);
  }
  R._end = end;
  R._state = function () {
    return { train: train, ride: ride, L: L, sTop: sTop, sLoop: sLoop, sStart: sStart, coins: coins, P: P, U: U, V: Vv };
  };
  var camF = null;
  var lookV = null;
  var wantV = null;
  function tick(dt, clock) {
    if (!X) return;
    var pl = X.player.p;
    if (!ride) {
      // Zug fährt mit Gästen, solange niemand am Bahnhof steht
      var c = IM.Scenery.SPOTS.station;
      var near = Math.hypot(pl.x - c[0], pl.z - c[1]) < 80;
      if (train.run) {
        train.lap += frame(train.s).v * dt;
        train.s = wrap(sStart + train.lap);
        if (train.lap >= L) {
          train.run = false;
          train.s = sStart;
          train.wait = 25;
        }
      } else {
        train.wait -= near ? 0 : dt;
        if (train.wait < 0) {
          train.run = true;
          train.lap = 0;
        }
      }
    }
    placeCars(train.s, ride ? ride.lean : 0, !!ride, dt, clock);
    if (ride) {
      drawCoins(clock);
      setHud('<div class="fun-num">🪙 ' + ride.got + (ride.combo >= 5 ? " <em>x" + ride.combo + "!</em>" : "") + '</div> <button class="btn btn-small btn-red fun-x" data-action="rideOut">✖ Aussteigen</button>');
    }
    if (bulbs) {
      var n = IM.Sky ? IM.Sky.o.night : 0;
      var l = 0.75 + n * 1.6;
      bulbs.material.color.setRGB(l, l, l);
    }
  }
  var sc = IM.Scenery.SPOTS.station;
  place = {
    id: "ride",
    icon: "🎢",
    name: "Achterbahn",
    text: "Mit Looping über die ganze Karte, sammle Münzen",
    x: sc[0] - 6,
    z: sc[1],
    ly: 15,
    tx: -12,
    tz: 0,
    build: function (x) {
      X = x;
      T = X.THREE;
      fr = newFrame();
      camF = newFrame();
      lookV = V3(0, 0, 0);
      wantV = V3(0, 0, 0);
      sv = V3(0, 0, 0);
      fq = new T.Quaternion();
      B4 = new T.Matrix4();
      compute();
      buildStation();
      buildTrack();
      buildTrain();
      buildCoins();
      train.s = sStart;
      IM.UI.ACTIONS.rideOut = function () {
        end(false);
      };
    },
    tick: tick,
    prompt: function (p) {
      var dx = Math.max(0, Math.abs(p.x - (sc[0] - 5)) - 4.5);
      var dz = Math.max(0, Math.abs(p.z - sc[1]) - 9);
      var d = Math.hypot(dx, dz);
      return X && d < 5 && p.y < 6 ? { id: "ride", action: "Einsteigen", object: "🎢 Achterbahn", hold: 0, x: sc[0] - 2, y: 6.5, z: sc[1] - 2, d: d, run: R.start } : null;
    },
  };
  Pl.place(place);
  root.addEventListener("keydown", function (e) {
    if (ride && ride.t > 1.5 && (e.code === "KeyE" || e.code === "KeyQ") && !e.repeat) end(false);
  });
})(typeof window !== "undefined" ? window : globalThis);
