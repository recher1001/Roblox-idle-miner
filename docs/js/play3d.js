/*
  play3d.js - Bewegung und Spielplätze in der Welt
  =================================================
  Doppelsprung mit Salto, Gleiter, Staub und Fußspuren, Trampoline, Kanone,
  Reittiere, Tänze. Andere Dateien (ride3d.js, fun3d.js) melden hier ihre
  Orte an: IM.Play.place({ id, icon, name, text, x, z, build, tick, prompt })
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var doc = root.document;
  var Pl = {};
  IM.Play = Pl;
  var X = null;
  var T = null;
  var V = null;
  var places = [];
  var mode = null; // { step(dt) , pose, cam } übernimmt die Steuerung
  var S = { dj: false, flip: -1, glide: 0, gl: false, top: 0, hero: 0, step: 0, run: 0, slide: 0 };
  Pl._s = S;
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function busy() {
    return (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active());
  }
  Pl.busy = busy;

  // ------------------------------------------------------------------
  // Weiche Teilchen (Staub, Funken, Schnee, Blasen)
  // ------------------------------------------------------------------
  var pools = {};
  function makePool(add) {
    var n = [90, 160, 260, 360][X.Q];
    var g = new T.BufferGeometry();
    ["aPos", "aCol"].forEach(function (k) {
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    });
    g.setAttribute("aInf", new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute("position", g.attributes.aPos);
    var m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
      uniforms: { uS: { value: 400 } },
      vertexShader: "attribute vec3 aCol; attribute vec3 aInf; uniform float uS; varying vec3 vC; varying vec2 vI; void main(){ vC=aCol; vI=aInf.yz; vec4 mv=viewMatrix*vec4(position,1.0); gl_PointSize=min(300.0,aInf.x*uS/max(0.4,-mv.z)); gl_Position=projectionMatrix*mv; }",
      fragmentShader:
        "varying vec3 vC; varying vec2 vI; void main(){ vec2 p=gl_PointCoord-0.5; float r=length(p)*2.0; float a; if(vI.y>1.5){ a=smoothstep(0.72,0.86,r)*(1.0-smoothstep(0.9,1.0,r))+0.12*(1.0-smoothstep(0.8,1.0,r))+pow(max(0.0,1.0-length(p-vec2(-0.16,-0.18))*7.0),2.0); } else if(vI.y>0.5){ float an=abs(p.x*p.y)*60.0; a=pow(max(0.0,1.0-r),2.0)/(1.0+an*an); a+=pow(max(0.0,1.0-r*1.6),3.0); } else a=pow(max(0.0,1.0-r),1.3); a*=vI.x; if(a<0.01) discard; gl_FragColor=vec4(vC" +
        (add ? "*a,1.0" : ",a") +
        "); }",
    });
    var pts = new T.Points(g, m);
    pts.frustumCulled = false;
    pts.userData.keep = true;
    X.scene.add(pts);
    return { n: n, list: [], pts: pts };
  }
  /** Teilchen: o = { x,y,z, vx,vy,vz, s, s2, life, c:[r,g,b], a, g, drag, kind(0 weich,1 Stern,2 Blase), add } */
  function puff(o) {
    var P = pools[o.add ? "add" : "std"];
    if (!P) return;
    if (P.list.length >= P.n) P.list.shift();
    o.age = 0;
    P.list.push(o);
  }
  Pl.puff = puff;
  function tickPools(dt) {
    var ps = pointScale();
    Object.keys(pools).forEach(function (k) {
      var P = pools[k];
      var L = P.list;
      var pa = P.pts.geometry.attributes;
      var j = 0;
      for (var i = 0; i < L.length; i++) {
        var p = L[i];
        p.age += dt;
        if (p.age >= p.life) continue;
        var dr = Math.exp(-(p.drag || 0) * dt);
        p.vx = (p.vx || 0) * dr;
        p.vy = (p.vy || 0) * dr - (p.g || 0) * dt;
        p.vz = (p.vz || 0) * dr;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        var q = p.age / p.life;
        L[j] = p;
        pa.aPos.setXYZ(j, p.x, p.y, p.z);
        pa.aCol.setXYZ(j, p.c[0], p.c[1], p.c[2]);
        pa.aInf.setXYZ(j, p.s + ((p.s2 === undefined ? p.s : p.s2) - p.s) * q, (p.a === undefined ? 1 : p.a) * Math.min(1, q * 8) * (1 - q * q), p.kind || 0);
        j++;
      }
      L.length = j;
      P.pts.visible = j > 0;
      P.pts.geometry.setDrawRange(0, j);
      if (j) pa.aPos.needsUpdate = pa.aCol.needsUpdate = pa.aInf.needsUpdate = true;
      P.pts.material.uniforms.uS.value = ps;
    });
  }
  function pointScale() {
    var c = X.camera;
    return (IM.World.pixelHeight() || 600) / (2 * Math.tan((c.fov * Math.PI) / 360));
  }
  // Farbe des Bodens unter den Füßen
  function dustColor() {
    var P = X.player.p;
    var l = 1 - (IM.Sky ? IM.Sky.o.night * 0.65 * (1 - IM.Sky.o.under) : 0);
    if (IM.Sky && IM.Sky.uSnow.value > 0.45 && P.y > -1) return [0.9 * l, 0.94 * l, 1 * l];
    var sp = IM.Scenery.splatAt(P.x, P.z);
    if (P.y < -1 || sp[1] > 0.4) return [0.62 * l, 0.6 * l, 0.58 * l];
    if (sp[0] + sp[2] > 0.4) return [0.62 * l, 0.44 * l, 0.28 * l];
    return [0.5 * l, 0.62 * l, 0.3 * l];
  }
  function dust(n, x, y, z, sp, size, up) {
    var c = dustColor();
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random();
      var v = sp * (0.6 + Math.random() * 0.6);
      puff({ x: x + Math.sin(a) * 0.4, y: y + 0.25, z: z + Math.cos(a) * 0.4, vx: Math.sin(a) * v, vy: (up || 1.4) * (0.5 + Math.random()), vz: Math.cos(a) * v, s: size * 0.6, s2: size * 1.6, life: 0.45 + Math.random() * 0.35, c: c, a: 0.5, drag: 4 });
    }
  }
  Pl.dust = dust;
  function sparkle(n, x, y, z, c, sp, size, kind) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283;
      var b = Math.random() * 2 - 0.6;
      puff({ x: x, y: y, z: z, vx: Math.sin(a) * sp, vy: b * sp, vz: Math.cos(a) * sp, s: size, s2: size * 0.3, life: 0.5 + Math.random() * 0.5, c: c, drag: 2.5, g: 6, kind: kind === undefined ? 1 : kind, add: true });
    }
  }
  Pl.sparkle = sparkle;

  // ------------------------------------------------------------------
  // Fußspuren im Schnee
  // ------------------------------------------------------------------
  var prints = null;
  function buildPrints() {
    if (X.Q < 1) return;
    var g = new T.CircleGeometry(0.5, 10);
    g.rotateX(-Math.PI / 2);
    var m = new T.MeshBasicMaterial({ color: 0x5a6f9a, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    prints = { m: new T.InstancedMesh(g, m, 70), i: 0, M: new T.Matrix4(), q: new T.Quaternion(), up: new T.Vector3(0, 1, 0) };
    var z = new T.Matrix4().makeScale(0, 0, 0);
    for (var i = 0; i < 70; i++) prints.m.setMatrixAt(i, z);
    prints.m.frustumCulled = false;
    prints.m.visible = false;
    prints.m.userData.keep = true;
    X.scene.add(prints.m);
  }
  function footprint(side) {
    var P = X.player.p;
    var f = X.player.face;
    if (!prints || P.y < -0.5 || P.y > 0.3) return;
    prints.q.setFromAxisAngle(prints.up, f);
    prints.M.compose(new T.Vector3(P.x + Math.cos(f) * 0.5 * side, 0.14, P.z - Math.sin(f) * 0.5 * side), prints.q, new T.Vector3(0.62, 1, 1.15));
    prints.m.setMatrixAt(prints.i, prints.M);
    prints.i = (prints.i + 1) % 70;
    prints.m.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------
  // Springen, Salto, Gleiten (aus world3d.js bei jedem Teilschritt)
  // ------------------------------------------------------------------
  var GLIDE_FALL = 7.5;
  Pl.speed = function () {
    var k = 1;
    if (S.gl) k *= 1.3;
    if (mount) k *= mount.def.Speed;
    if (S.boost > 0) k *= 1.5;
    return k;
  };
  /** in der Luft; press = Sprungtaste neu gedrückt, hold = gehalten */
  Pl.air = function (dt, press, hold) {
    var pl = X.player;
    if (pl.onGround) {
      S.gl = false;
      return;
    }
    if (IM.Party && IM.Party.noAir()) {
      S.gl = false;
      return;
    }
    if (press && !S.dj) {
      S.dj = true;
      S.flip = 0;
      pl.v.y = Math.max(pl.v.y, 0) * 0.3 + 34;
      if (G.data) IM.Extra.count("flip");
      sfx("whoosh", 0.45);
      var P = pl.p;
      for (var i = 0; i < 10; i++) {
        var a = (i / 10) * 6.283;
        puff({ x: P.x + Math.sin(a) * 0.8, y: P.y + 0.3, z: P.z + Math.cos(a) * 0.8, vx: Math.sin(a) * 7, vy: -2, vz: Math.cos(a) * 7, s: 0.7, s2: 1.5, life: 0.35, c: [0.9, 0.95, 1], a: 0.55, drag: 5 });
      }
    }
    var was = S.gl;
    S.gl = hold && pl.v.y < -2 && S.flip < 0 && (S.dj || S.airT > 0.8) && !pl.climbing && (S.gl || S.ground === null || pl.p.y - S.ground > 2.4);
    if (S.gl) {
      pl.v.y = Math.max(pl.v.y, -GLIDE_FALL);
      if (!was) sfx("whoosh", 0.35);
      S.gT = (S.gT || 0) + dt;
      if (S.gT >= 1) {
        S.gT -= 1;
        IM.Extra.count("glide");
      }
    }
  };
  /** im Film: Reittier verstecken */
  Pl.hideMount = function (on) {
    if (mount) mount.g.visible = !on;
  };
  /** gelandet mit Tempo v (positiv) */
  Pl.land = function (v) {
    var P = X.player.p;
    S.dj = false;
    S.gl = false;
    S.flip = -1;
    if (busy()) return;
    if (v > 14 && !mount) S.land = v > 30 ? 0.3 : 0.2;
    if (v > 30) {
      dust(v > 60 ? 16 : 9, P.x, P.y, P.z, v > 60 ? 13 : 7, v > 60 ? 1.9 : 1.1);
      sfx("tick", 0.2);
    }
    if (v > 62) {
      S.hero = 0.42;
      X.cam.shake = Math.max(X.cam.shake || 0, 0.55);
      sfx("punch", 0.5);
      if (V && P.y > -1) V.shock(P.x, P.z, 7, 0xfff0c8, 0.4, P.y + 0.15);
    }
  };

  // ------------------------------------------------------------------
  // Gleiter (Modell) und Reittiere
  // ------------------------------------------------------------------
  var glider = null;
  function buildGlider() {
    var g = new T.Group();
    var cols = [0xff4a4a, 0xffc82a, 0x3ac86a, 0x3a9aff];
    var pos = [];
    var col = [];
    var c = new T.Color();
    function P(i) {
      // gewölbtes Dach: 8 Rippen
      var a = -1.05 + (i / 8) * 2.1;
      return [Math.sin(a) * 3.6, 2.4 * Math.cos(a) - 1.3];
    }
    for (var i = 0; i < 8; i++) {
      var a = P(i);
      var b = P(i + 1);
      var A = [a[0], a[1], 1.5];
      var Bq = [b[0], b[1], 1.5];
      var C = [b[0] * 0.92, b[1] - 0.22, -1.5];
      var D = [a[0] * 0.92, a[1] - 0.22, -1.5];
      pos.push.apply(pos, A.concat(Bq, C, A, C, D));
      c.setHex(cols[i % 4]);
      for (var k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    var mat = X.Q > 0 ? new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.7 }) : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    var m = new T.Mesh(geo, mat);
    m.castShadow = X.Q >= 1;
    g.add(m);
    var lines = [];
    [[-3.1, 0.0], [3.1, 0.0], [-1.7, 0.75], [1.7, 0.75]].forEach(function (q) {
      [1.3, -1.3].forEach(function (z) {
        lines.push(q[0], q[1], z, q[0] > 0 ? 0.75 : -0.75, -2.6, 0.1);
      });
    });
    var lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
    g.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x3a2a1a })));
    var bar = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 1.9, 6), new T.MeshBasicMaterial({ color: 0x5a3418 }));
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, -2.6, 0.1);
    g.add(bar);
    return g;
  }
  Pl.makeGlider = buildGlider;

  // Sitzhöhe, Beinplätze je Tier
  var RIG = {
    pig: { body: "pigBody", leg: "pigLeg", legs: [[-0.65, 1.5, 1], [0.65, 1.5, 1], [-0.65, 1.5, -1.1], [0.65, 1.5, -1.1]], seat: [0, 3.45, -0.25], gait: 1.1, snd: "oink" },
    chick: { body: "chickBody", leg: "chickLeg", legs: [[-0.5, 1.6, 0.1], [0.5, 1.6, 0.1]], seat: [0, 4.2, -0.65], gait: 1.2, snd: "cluck" },
    shark: { body: "sharkBody", tail: "sharkTail", tailAt: [0, 2.2, -2.5], seat: [0, 3.3, 0.35], gait: 0, snd: "splash" },
    cloud: { body: "cloudBody", seat: [0, 2.35, -0.1], gait: 0, hover: 1, snd: "whoosh" },
    dragon: { body: "dragonBody", leg: "dragonLeg", legs: [[-0.85, 1.8, 0.9], [0.85, 1.8, 0.9], [-0.8, 1.8, -1.3], [0.8, 1.8, -1.3]], wing: "dragonWing", seat: [0, 3.75, 0], gait: 1, snd: "roar" },
    cart: { body: "coasterCar", seat: [0, 2.35, -0.75], gait: 0, snd: "whoosh" },
    duck: { pack: "assets_haus", s: 0.92, body: "hsReitente", leg: "hsReitenteBein", legs: [[-0.55, 1.25, 0.1], [0.55, 1.25, 0.1]], seat: [0, 3.05, -0.25], gait: 1.3, snd: "quak" },
    ren: { pack: "assets_winter", s: 0.9, body: "wzRen", leg: "wzRenBein", legs: [[-0.62, 2.1, 1.15], [0.62, 2.1, 1.15], [-0.62, 2.1, -1.25], [0.62, 2.1, -1.25]], seat: [0, 3.6, -0.05], gait: 1.1, snd: "schellen" },
    // Dinos: Teile aus assets_vulkan.js (kommt nach dem Start), s = Größe
    tri: { pack: "assets_vulkan", s: 0.82, body: "dTriBody", add: [["dTriHead", 0, 3.7, 2.3], ["dTriSat", 0, 0, 0]], leg: "dTriLeg", legs: [[1.05, 2.3, 1.4], [-1.05, 2.3, 1.4], [1.05, 2.3, -1.6], [-1.05, 2.3, -1.6]], flip: 1, seat: [0, 4.35, 0.1], gait: 0.8, snd: "oink" },
    rex: { pack: "assets_vulkan", s: 0.68, body: "dRexSat", add: [["dRexHead", 0, 7.9, 2.9], ["dRexJaw", 0, 7.95, 3]], leg: "dRexLeg", legs: [[1.35, 4.5, -0.4], [-1.35, 4.5, -0.4]], flip: 1, tail: "dRexTail", tailAt: [0, 4.6, -3.2], seat: [0, 4.95, -0.15], gait: 0.9, snd: "roar" },
  };
  Pl.RIG = RIG;
  function model(name) {
    return IM.Assets.model(T, name, X.Q) || new T.Group();
  }
  Pl.model = model;
  function makeMount(id) {
    var r = RIG[id];
    var g = new T.Group();
    var o = { g: g, r: r, id: id, legs: [], wings: [], ph: 0, tail: null, def: null };
    o.body = new T.Group();
    if (r.pack && !IM.Assets.has(r.body)) {
      // Teile noch nicht geladen: Figur einsetzen, sobald sie da sind
      g.add(o.body);
      IM.World.late(r.pack, function (ok) {
        if (!ok || !IM.Assets.has(r.body)) return;
        g.remove(o.body);
        var n = makeMount(id);
        while (n.g.children.length) g.add(n.g.children[0]);
        g.scale.copy(n.g.scale);
        o.body = n.body;
        o.legs = n.legs;
        o.tail = n.tail;
      });
      return o;
    }
    o.body.add(model(r.body));
    (r.add || []).forEach(function (l) {
      var m = model(l[0]);
      m.position.set(l[1], l[2], l[3]);
      if (l[0] === "dRexJaw") m.rotation.x = 0.16;
      o.body.add(m);
    });
    if (r.s) g.scale.setScalar(r.s);
    g.add(o.body);
    (r.legs || []).forEach(function (l) {
      var m = model(r.leg);
      m.position.set(l[0], l[1], l[2]);
      if (r.flip && l[0] < 0) m.scale.x = -1;
      g.add(m);
      o.legs.push(m);
    });
    if (r.wing)
      [1, -1].forEach(function (s) {
        var m = model(r.wing);
        m.position.set(0.8 * s, 3.2, 0.3);
        m.scale.x = s;
        o.body.add(m);
        o.wings.push(m);
      });
    if (r.tail) {
      o.tail = model(r.tail);
      o.tail.position.set(r.tailAt[0], r.tailAt[1], r.tailAt[2]);
      o.body.add(o.tail);
    }
    return o;
  }
  Pl.makeMount = makeMount;
  /** Tier bewegen: sp = Tempo 0..3, air = in der Luft */
  function animMount(o, dt, sp, air, time) {
    o.ph += dt * (4 + sp * 7);
    var s = Math.sin(o.ph);
    var run = Math.min(1, sp / 1.6);
    if (o.legs.length === 4) {
      var A = 0.9 * run;
      o.legs[0].rotation.x = air ? -0.7 : s * A;
      o.legs[1].rotation.x = air ? -0.7 : Math.sin(o.ph + 0.5) * A;
      o.legs[2].rotation.x = air ? 0.8 : -s * A;
      o.legs[3].rotation.x = air ? 0.8 : -Math.sin(o.ph + 0.5) * A;
    } else if (o.legs.length === 2) {
      o.legs[0].rotation.x = air ? 0.4 : s * run * 0.95;
      o.legs[1].rotation.x = air ? -0.3 : -s * run * 0.95;
    }
    var b = o.r.gait ? Math.abs(Math.cos(o.ph)) * 0.35 * run * o.r.gait : 0;
    var hov = o.r.hover ? 0.5 + Math.sin(time * 2.2) * 0.18 : 0;
    o.body.position.y = b + hov;
    o.body.rotation.x = (o.r.gait ? Math.sin(o.ph) * 0.07 * run : 0) - (air ? 0.18 : 0) + (o.r.hover ? run * 0.12 : 0);
    o.body.rotation.z = o.r.gait ? 0 : Math.sin(time * 3) * 0.03 * (0.4 + run);
    if (o.wings.length) {
      var w = air ? Math.sin(time * 13) * 0.75 : 0.5 + Math.sin(time * 2.4) * 0.12 + run * 0.18 * Math.sin(time * 9);
      o.wings[0].rotation.z = w;
      o.wings[1].rotation.z = -w;
    }
    if (o.tail) o.tail.rotation.y = Math.sin(time * (3 + sp * 5)) * (0.25 + run * 0.35);
    return o.body.position.y;
  }
  Pl.animMount = animMount;
  var mount = null;
  Pl.mounted = function () {
    return mount ? mount.id : "";
  };
  function defOf(id) {
    return IM.Extra.MOUNTS.filter(function (m) {
      return m.Id === id;
    })[0];
  }
  function mountUp(id) {
    dismount(true);
    if (!RIG[id]) return;
    mount = makeMount(id);
    mount.def = defOf(id);
    X.dynGroup.add(mount.g);
    var P = X.player.p;
    dust(12, P.x, P.y, P.z, 8, 1.4);
    sparkle(14, P.x, P.y + 3, P.z, [1, 0.8, 0.3], 9, 0.9);
    sfx(mount.r.snd, 0.6);
    btnState();
  }
  function dismount(quiet) {
    if (!mount) return;
    X.dynGroup.remove(mount.g);
    mount = null;
    if (!quiet) {
      var P = X.player.p;
      dust(10, P.x, P.y, P.z, 7, 1.2);
      sfx("whoosh", 0.4);
      X.player.v.y = Math.max(X.player.v.y, 20);
      X.player.onGround = false;
    }
    btnState();
  }
  Pl.dismount = dismount;
  Pl.toggleMount = function () {
    if (!X || !G.data || busy() || mode) return;
    if (mount) {
      dismount();
      return;
    }
    var id = IM.Extra.data().Mount;
    var d = id && defOf(id);
    if (!d || !d.has(IM.Extra.data())) {
      IM.UI.toast("🐷 Erst ein Reittier holen: 🎒 Extras → Reittiere", "info");
      return;
    }
    if (X.player.climbing || IM.World.mineView || X.player.p.y < -1) {
      IM.UI.toast("Hier unten ist es zu eng zum Reiten.", "warn");
      return;
    }
    mountUp(id);
  };
  /** nach einer Auswahl im Menü */
  Pl.syncMount = function () {
    if (!X) return;
    var id = IM.Extra.data().Mount;
    if (mount && mount.id !== id) {
      if (id) mountUp(id);
      else dismount(true);
    }
    btnState();
  };
  var btn = null;
  function btnState() {
    if (!btn) btn = doc.getElementById("mountBtn");
    if (!btn || !G.data) return;
    var id = IM.Extra.data().Mount;
    var d = id && defOf(id);
    var show = !!d && d.has(IM.Extra.data()) && X.player.p.y > -1.5 && !mode;
    if (btn.hidden === show) btn.hidden = !show;
    if (show) {
      var t = d.Icon;
      if (btn.textContent !== t) btn.textContent = t;
      btn.classList.toggle("on", !!mount);
    }
  }

  // ------------------------------------------------------------------
  // Trampoline
  // ------------------------------------------------------------------
  var tramps = [];
  function buildTramps() {
    IM.Scenery.SPOTS.tramps.forEach(function (p, i) {
      var g = new T.Group();
      var ring = model("trampoline");
      g.add(ring);
      var mat = new T.Mesh(new T.CircleGeometry(2.85, 28, 0, Math.PI * 2), new T.MeshBasicMaterial({ color: 0x1c1c30 }));
      if (X.Q > 0) mat.material = new T.MeshStandardMaterial({ color: 0x24243c, roughness: 0.6 });
      mat.rotation.x = -Math.PI / 2;
      mat.position.y = 1.0;
      g.add(mat);
      var star = new T.Mesh(new T.CircleGeometry(1.5, 5), new T.MeshBasicMaterial({ color: [0xffc82a, 0x3ac8ff, 0xff6ab0][i % 3] }));
      star.rotation.x = -Math.PI / 2;
      star.position.y = 1.03;
      g.add(star);
      var s = p[2] || 1;
      g.scale.setScalar(s);
      g.position.set(p[0], 0, p[1]);
      X.scene.add(g);
      IM.World.addSolid(p[0] - 2.9 * s, 0, p[1] - 2.9 * s, p[0] + 2.9 * s, 0.95 * s, p[1] + 2.9 * s, { noRay: true });
      tramps.push({ x: p[0], z: p[1], r: 3.1 * s, y: 0.95 * s, mat: mat, star: star, t: 9, pow: p[3] || 74 });
    });
  }
  function tickTramps(dt) {
    var pl = X.player;
    tramps.forEach(function (o) {
      o.t += dt;
      var d = o.t < 1.4 ? Math.sin(o.t * 22) * Math.exp(-o.t * 4) * 0.7 : 0;
      o.mat.position.y = 1.0 - d;
      o.star.position.y = 1.03 - d;
      if (busy() || !pl.onGround || pl.p.y < o.y - 0.2 || pl.p.y > o.y + 0.5 || Math.hypot(pl.p.x - o.x, pl.p.z - o.z) > o.r) return;
      pl.onGround = false;
      pl.v.y = o.pow;
      pl.p.y += 0.05;
      o.t = 0;
      S.dj = false;
      S.airT = 0.3;
      S.flip = -1;
      S.hero = 0;
      IM.Extra.count("boing");
      sfx("boing", 0.7);
      sparkle(12, pl.p.x, pl.p.y + 0.4, pl.p.z, [0.4, 0.9, 1], 10, 0.8);
      if (!seen("glide")) {
        note("glide");
        IM.UI.toast(IM.UI.touch ? "🪂 In der Luft: noch mal ⤒ = Salto, ⤒ gedrückt halten = gleiten!" : "🪂 In der Luft: noch mal Leertaste = Salto, gedrückt halten = gleiten!", "gold");
      }
    });
  }
  function seen(k) {
    return !!IM.Extra.data().Seen[k];
  }
  function note(k) {
    IM.Extra.data().Seen[k] = 1;
  }
  Pl.seen = seen;
  Pl.note = note;

  // ------------------------------------------------------------------
  // Kanone
  // ------------------------------------------------------------------
  var can = null;
  var CG = 40; // Schwerkraft im Flug
  function buildCannon() {
    var c = IM.Scenery.SPOTS.cannon;
    var g = new T.Group();
    var base = model("cannonBase");
    base.rotation.y = Math.PI;
    g.add(base);
    var piv = new T.Group();
    piv.position.y = 3.2;
    piv.rotation.order = "YXZ";
    piv.rotation.y = Math.PI;
    piv.add(model("cannonBarrel"));
    g.add(piv);
    g.position.set(c[0], 0, c[1]);
    X.scene.add(g);
    IM.World.addSolid(c[0] - 2.2, 0, c[1] - 2.4, c[0] + 2.2, 3.4, c[1] + 2.4, { noRay: true });
    can = { x: c[0], z: c[1], g: g, piv: piv, kick: 0, rings: [], el: 0.35 };
    piv.rotation.x = -can.el;
    // Flugringe
    var rg = new T.TorusGeometry(4.6, 0.42, 10, 34);
    for (var i = 0; i < 6; i++) {
      var m = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xffc82a, transparent: true, opacity: 0.95 }));
      m.visible = false;
      X.scene.add(m);
      can.rings.push({ m: m, hit: false });
    }
  }
  function cannonGo() {
    if (mode || busy() || !can) return;
    dismount(true);
    X.clearInput();
    var pl = X.player;
    var ang = 0.9;
    var tz = 52; // Landepunkt vor der Mine
    var dist = can.z - tz;
    var v = Math.sqrt((dist * CG) / Math.sin(2 * ang));
    var st = { t: 0, ph: 0, v: v, vy: v * Math.sin(ang), vz: -v * Math.cos(ang), ox: 0, vx: 0, got: 0, mult: Pl.fair("cannon", 60) };
    var y0 = 3.2;
    can.rings.forEach(function (r, i) {
      var t = 0.62 + i * 0.5;
      r.x = can.x + Math.sin(i * 2.3 + 1) * 7;
      r.y = y0 + st.vy * t - 0.5 * CG * t * t;
      r.z = can.z + st.vz * t;
      r.t = t;
      r.hit = false;
      r.m.position.set(r.x, r.y, r.z);
      r.m.rotation.x = Math.atan2(st.vy - CG * t, -st.vz);
      r.m.material.color.setHex(0xffc82a);
    });
    IM.Extra.count("cannon");
    var cam0 = X.cam;
    mode = {
      id: "cannon",
      pose: function () {
        return st.ph === 0 ? null : { mode: "dive", t: st.t };
      },
      hide: function () {
        return st.ph === 0;
      },
      rot: function (M) {
        if (st.ph !== 1) return;
        M.rotation.order = "YXZ";
        M.rotation.y = Math.PI + clamp(-st.vx * 0.02, -0.4, 0.4);
        M.rotation.x = 1.35 - Math.atan2(pl.v.y, -st.vz);
        M.rotation.z = clamp(st.vx * 0.035, -0.8, 0.8);
      },
      step: function (dt) {
        st.t += dt;
        if (st.ph === 0) {
          // Lunte
          pl.p.set(can.x, 1.2, can.z);
          pl.v.set(0, 0, 0);
          can.el += (ang - can.el) * Math.min(1, dt * 4);
          can.piv.rotation.x = -can.el;
          if (st.t > 0.5) can.piv.position.y = 3.2 + (Math.random() - 0.5) * 0.12 * st.t;
          can.rings.forEach(function (r, i) {
            r.m.visible = st.t > 0.3 + i * 0.12;
            r.m.scale.setScalar(clamp((st.t - 0.3 - i * 0.12) * 4, 0.01, 1));
          });
          if (Math.random() < 0.8) sparkle(1, can.x, 4.9, can.z + 2.2, [1, 0.6, 0.2], 4, 0.7);
          var n = Math.ceil(1.8 - st.t);
          if (n !== st.n && n > 0) {
            st.n = n;
            sfx("count", 0.5);
          }
          if (st.t >= 1.8) {
            st.ph = 1;
            st.t = 0;
            can.piv.position.y = 3.2;
            can.kick = 1;
            sfx("boom", 0.9);
            sfx("bigwhoosh", 0.6);
            X.cam.shake = 1.1;
            var mx = can.x;
            var my = 3.2 + Math.sin(ang) * 4;
            var mz = can.z - Math.cos(ang) * 4;
            if (V) {
              V.explosion(mx, my, mz, 6, 0xffa03a, {});
              V.shock(can.x, can.z, 16, 0xffe0a0, 0.6);
            }
            for (var i = 0; i < 26; i++) puff({ x: mx, y: my, z: mz, vx: (Math.random() - 0.5) * 14, vy: Math.random() * 14, vz: -Math.random() * 26, s: 1.5, s2: 5, life: 0.9 + Math.random() * 0.6, c: [0.85, 0.82, 0.8], a: 0.5, drag: 2.5 });
            if (root.navigator.vibrate) {
              try {
                root.navigator.vibrate(120);
              } catch (e) {
                /* egal */
              }
            }
          }
          return;
        }
        var mv = IM.World.readMove();
        st.vx += (mv.s * 26 - st.vx) * Math.min(1, dt * 5);
        st.ox = clamp(st.ox + st.vx * dt, -16, 16);
        pl.p.x = can.x + st.ox;
        pl.p.z = can.z + st.vz * st.t;
        var y = y0 + st.vy * st.t - 0.5 * CG * st.t * st.t;
        pl.v.set(st.vx, st.vy - CG * st.t, st.vz);
        pl.p.y = Math.max(0.05, y);
        pl.face = Math.PI;
        pl.onGround = false;
        if (Math.random() < 0.9) puff({ x: pl.p.x, y: pl.p.y + 2, z: pl.p.z, s: 1.4, s2: 3, life: 0.7, c: [1, 0.96, 0.9], a: 0.35, drag: 1 });
        can.rings.forEach(function (r) {
          r.m.rotation.z += dt * 2;
          if (r.hit || st.t < r.t - 0.04) return;
          r.hit = true;
          var ok = Math.hypot(pl.p.x - r.x, pl.p.y + 2 - r.y) < 6.2;
          if (ok) {
            st.got++;
            r.m.material.color.setHex(0x5aff8a);
            sfx("coins", 0.45 + st.got * 0.06);
            sparkle(18, r.x, r.y, r.z, [1, 0.85, 0.3], 16, 1.3);
          } else r.m.material.color.setHex(0x8a8a9a);
          r.out = 0.35;
        });
        can.rings.forEach(function (r) {
          if (!(r.out > 0)) return;
          r.out -= dt;
          r.m.scale.setScalar(1 + (0.35 - r.out) * 2.4);
          r.m.material.opacity = Math.max(0, r.out / 0.35);
          if (r.out <= 0) {
            r.m.visible = false;
            r.m.material.opacity = 0.95;
          }
        });
        if (st.t > 0.5 && (pl.p.y <= 0.06 || pl.p.z < tz + 0.5)) {
          mode = null;
          pl.v.set(0, 0, -8);
          can.rings.forEach(function (r) {
            r.m.visible = false;
          });
          Pl.land(90);
          pl.onGround = true;
          if (V) V.crack(pl.p.x, pl.p.z, 8, 0x3a2a1a, 2.5, 0.14);
          cam0.pitch = 0.35;
          var c = IM.Extra.pay((15 + st.got * 10) * st.mult);
          IM.Extra.xp(st.mult < 1 ? 1 : 3 + st.got * 2);
          IM.UI.toast("💣 " + (st.got === 6 ? "PERFEKT! Alle Ringe! " : st.got + " von 6 Ringen ") + "+" + c, "gold");
          if (st.got === 6) IM.UI.confetti(80);
          if (!seen("cannon")) note("cannon");
        }
      },
      cam: function (camera, dt, setFov, base) {
        var P = pl.p;
        if (st.ph === 0) {
          var k = Math.min(1, st.t / 1.8);
          camera.position.set(can.x + 9 - k * 3, 4 + k * 1.5, can.z + 11 - k * 2);
          camera.lookAt(can.x, 4.5, can.z - 2);
          setFov(base - 6 - k * 8);
          return true;
        }
        var a = Math.min(1, st.t * 3);
        camera.position.set(P.x * 0.7 + can.x * 0.3, P.y + 5 - a * 1, P.z + 13);
        if (X.cam.shake > 0) {
          X.cam.shake = Math.max(0, X.cam.shake - dt * 1.6);
          camera.position.x += (Math.random() - 0.5) * X.cam.shake;
          camera.position.y += (Math.random() - 0.5) * X.cam.shake;
        }
        if (camera.position.y < 1.2) camera.position.y = 1.2;
        camera.lookAt(P.x, P.y + 1.5 + pl.v.y * 0.05, P.z - 14);
        camera.rotateZ(clamp(-st.vx * 0.006, -0.16, 0.16));
        setFov(base + 14);
        return true;
      },
    };
    btnState();
  }
  Pl._cannon = cannonGo;

  // ------------------------------------------------------------------
  // Tänze
  // ------------------------------------------------------------------
  Pl.DANCES = [
    { Id: "danceA", Name: "Kumpel-Hopser", Icon: "🕺" },
    { Id: "danceB", Name: "Windmühle", Icon: "🌀" },
    { Id: "danceC", Name: "Roboter", Icon: "🤖" },
    { Id: "danceD", Name: "Hacke-Spitze", Icon: "🥾" },
    { Id: "danceE", Name: "Welle", Icon: "🌊" },
    { Id: "sit", Name: "Hinsetzen", Icon: "🧘" },
  ];
  var dance = null;
  Pl.dance = function (i, auto) {
    var d = Pl.DANCES[i];
    if (!d || !X || busy() || mode) return;
    dismount(true);
    dance = { i: i, t: 0 };
    if (d.Id !== "sit" && !auto) IM.Extra.count("dance");
  };

  // ------------------------------------------------------------------
  // Anbindung an world3d.js
  // ------------------------------------------------------------------
  Pl.place = function (p) {
    places.push(p);
  };
  Pl.places = function () {
    return places;
  };
  Pl.mode = function () {
    return mode;
  };
  Pl.setMode = function (m) {
    mode = m;
    if (m) {
      dismount(true);
      dance = null;
      X.clearInput();
    }
    doc.body.classList.toggle("riding", !!(m && m.clean));
    btnState();
  };
  /** true = diese Bewegung übernimmt jemand anderes (Kanone, Achterbahn, Angeln) */
  Pl.takeover = function (dt) {
    if (!mode) return false;
    mode.step(dt);
    return true;
  };
  Pl.camera = function (camera, dt, setFov, base) {
    if (!mode || !mode.cam) return false;
    return mode.cam(camera, dt, setFov, base);
  };
  /** Haltung der eigenen Figur: null = normal laufen */
  Pl.pose = function () {
    var pl = X.player;
    if (mode) return mode.pose ? mode.pose() : null;
    if (mount) return { mode: "ride", t: mount.ph };
    if (pl.climbing) return null;
    if (S.flip >= 0) return { mode: "flip", t: Math.min(1, S.flip / 0.52) };
    if (S.gl) return { mode: "glide", t: X.clock() };
    if (S.hero > 0) return { mode: "hero", t: 0 };
    if (S.land > 0 && pl.onGround && pl.speed < 0.3) return { mode: "land", t: 1 - S.land / 0.3 };
    if (dance) return { mode: Pl.DANCES[dance.i].Id, t: dance.t };
    return null;
  };
  Pl.dancing = function () {
    return dance;
  };
  /** Code für andere Spieler (0-3 sind vergeben) */
  Pl.code = function () {
    if (mode && mode.code !== undefined) return mode.code;
    if (mode && mode.id === "cannon") return 6;
    if (mount) return 20 + IM.Extra.MOUNTS.indexOf(mount.def) + (X.player.speed > 0.1 ? 10 : 0);
    if (S.flip >= 0) return 4;
    if (S.gl) return 5;
    if (dance) return 10 + dance.i;
    return -1;
  };
  Pl.frame = function (M, dt) {
    var pl = X.player;
    if (M.rotation.order !== "YXZ") M.rotation.order = "YXZ";
    M.rotation.x = 0;
    M.rotation.z = 0;
    M.visible = !(mode && mode.hide && mode.hide());
    if (mode && mode.rot) mode.rot(M);
    if (mount) {
      var g = mount.g;
      g.position.copy(pl.p);
      g.rotation.y = pl.face;
      var b = animMount(mount, dt, pl.speed, !pl.onGround, X.clock());
      var s = mount.r.seat;
      M.position.set(pl.p.x + Math.sin(pl.face) * s[2], pl.p.y + s[1] + b - 1.75, pl.p.z + Math.cos(pl.face) * s[2]);
      if (pl.onGround && pl.speed > 1.4 && X.Q > 0 && Math.random() < dt * 14) dust(1, pl.p.x - Math.sin(pl.face) * 2, pl.p.y, pl.p.z - Math.cos(pl.face) * 2, 2, 1.3);
      if (pl.p.y < -1.5 || busy() || IM.World.mineView) dismount(true);
    }
  };
  var side = 1;
  /** Volle Belohnung nur alle "sec" Sekunden, dazwischen 15 % */
  var lastPaid = {};
  Pl.fair = function (id, sec) {
    var t = Date.now() / 1000;
    if (lastPaid[id] && t - lastPaid[id] < sec) return 0.15;
    lastPaid[id] = t;
    return 1;
  };
  Pl.tick = function (dt, clock) {
    if (!X || !G.data) return;
    if (mode && mode.abort && (busy() || IM.World.mineView)) mode.abort();
    var pl = X.player;
    var P = pl.p;
    IM.Extra.tick(dt);
    if (IM.Show) IM.Show.tick(dt);
    if (IM.Silvester) IM.Silvester.tick(dt);
    S.airT = pl.onGround ? 0 : (S.airT || 0) + dt;
    S.ground = pl.onGround ? P.y : IM.World.groundBelow();
    if (S.flip >= 0) {
      S.flip += dt;
      if (S.flip > 0.52) S.flip = -1;
    }
    if (S.hero > 0) S.hero = pl.speed > 0.25 ? 0 : S.hero - dt;
    if (S.land > 0) S.land -= dt;
    if (S.boost > 0) S.boost -= dt;
    if (pl.climbing) S.dj = false;
    if (dance) {
      dance.t += dt;
      if (pl.speed > 0.15 || !pl.onGround || busy()) dance = null;
    }
    // Gleiter
    if (S.gl && !busy()) {
      if (!glider) {
        glider = buildGlider();
        X.dynGroup.add(glider);
      }
      S.glide = Math.min(1, S.glide + dt * 6);
    } else S.glide = Math.max(0, S.glide - dt * 8);
    if (glider) {
      glider.visible = S.glide > 0.02;
      glider.position.set(P.x, P.y + 7.3 + (mount ? mount.r.seat[1] - 1.5 : 0), P.z);
      glider.rotation.set(0.12, pl.face, Math.sin(clock * 2.2) * 0.07, "YXZ");
      glider.scale.set(S.glide, 0.6 + S.glide * 0.4, S.glide);
    }
    // Staub beim Rennen, Fußspuren, Laufspur
    var run = pl.onGround && !pl.climbing && !mode && !busy() ? pl.speed : 0;
    if (run > 0.3) {
      S.step += dt * run * (mount ? 0 : 3.3);
      if (S.step >= 1) {
        S.step = 0;
        side = -side;
        if (IM.Sky && IM.Sky.uSnow.value > 0.5) footprint(side);
        else if (IM.Sky && IM.Sky.uWet.value > 0.5 && P.y > -1 && P.y < 0.5) {
          for (var i = 0; i < 4; i++) puff({ x: P.x, y: P.y + 0.2, z: P.z, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 3, vz: (Math.random() - 0.5) * 6, s: 0.28, s2: 0.15, life: 0.4, c: [0.8, 0.9, 1], a: 0.7, g: 20 });
        }
        if (run > 1.3 && X.Q > 0) dust(2, P.x - Math.sin(pl.face) * 0.6, P.y, P.z - Math.cos(pl.face) * 0.6, 1.6, 0.8);
      }
    }
    trail(dt, clock);
    // schneller = weiteres Bild
    var f = mode || busy() ? 0 : clamp((pl.speed - 1.2) * 7, 0, 9) + (S.gl ? 5 : 0);
    S.run += (f - S.run) * Math.min(1, dt * 4);
    X.cam.run = S.run;
    tickTramps(dt);
    if (can) {
      can.kick = Math.max(0, can.kick - dt * 1.6);
      if (!mode || mode.id !== "cannon") can.el += (0.35 - can.el) * Math.min(1, dt * 1.2);
      can.piv.rotation.x = -can.el;
      can.g.position.z = can.z + Math.sin(can.kick * Math.PI) * 1.3;
    }
    places.forEach(function (p) {
      if (!p.tick) return;
      try {
        p.tick(dt, clock);
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    });
    tickPools(dt);
    btT -= dt;
    if (btT < 0) {
      btT = 0.3;
      btnState();
      reachGuide();
    }
  };
  var btT = 0;
  var trT = 0;
  function trail(dt, clock) {
    var id = IM.Extra.data().Trail;
    var pl = X.player;
    if (!id || busy() || mode || pl.speed < 0.3) return;
    trT -= dt;
    if (trT > 0) return;
    trT = 0.045;
    var x = pl.p.x - Math.sin(pl.face) * (mount ? 2.2 : 0.6);
    var z = pl.p.z - Math.cos(pl.face) * (mount ? 2.2 : 0.6);
    trailAt(id, x, pl.p.y, z, clock);
  }
  function trailAt(id, x, y, z, clock) {
    var r = Math.random;
    if (id === "star") puff({ x: x + r() - 0.5, y: y + 0.4 + r() * 2.5, z: z + r() - 0.5, vy: 0.8, s: 0.9, s2: 0.2, life: 0.9, c: [1, 0.85, 0.45], kind: 1, add: true });
    else if (id === "fire") puff({ x: x + (r() - 0.5) * 0.7, y: y + 0.4, z: z + (r() - 0.5) * 0.7, vy: 3 + r() * 2, s: 1.3, s2: 0.2, life: 0.55, c: [1, 0.35 + r() * 0.3, 0.08], add: true });
    else if (id === "bubble") puff({ x: x + r() - 0.5, y: y + 0.6 + r() * 2, z: z + r() - 0.5, vx: r() - 0.5, vy: 1.2 + r(), vz: r() - 0.5, s: 0.4 + r() * 0.6, life: 1.5, c: [0.7, 0.92, 1], a: 0.9, kind: 2 });
    else if (id === "coin") puff({ x: x + r() - 0.5, y: y + 1.5, z: z + r() - 0.5, vx: (r() - 0.5) * 4, vy: 6, vz: (r() - 0.5) * 4, s: 0.55, life: 0.8, c: [1, 0.78, 0.15], a: 1, g: 22 });
    else if (id === "rainbow")
      for (var i = 0; i < 5; i++) {
        var h = [[1, 0.25, 0.25], [1, 0.65, 0.15], [1, 0.95, 0.3], [0.3, 0.9, 0.4], [0.3, 0.6, 1]][i];
        puff({ x: x, y: y + 2.6 - i * 0.42 + Math.sin(clock * 8) * 0.12, z: z, s: 0.62, s2: 0.5, life: 0.75, c: h, a: 0.85 });
      }
  }
  // Pfeil zum gewünschten Ort
  var goal = null;
  Pl.guideTo = function (id) {
    goal =
      places.filter(function (p) {
        return p.id === id;
      })[0] || null;
    // wandernde Orte (Goldader) sind nicht immer da
    if (goal && goal.where && !goal.where()) {
      IM.UI.toast(goal.icon + " " + goal.gone, "info");
      goal = null;
    }
    if (goal) IM.UI.toast(goal.icon + " Folge dem gelben Pfeil zu: " + goal.name, "gold");
  };
  function reachGuide() {
    if (goal && goal.where && !goal.where()) goal = null;
    if (goal && Math.hypot(X.player.p.x - goal.x, X.player.p.z - goal.z) < 16 && Math.abs((goal.y || 0) - X.player.p.y) < 12) goal = null;
  }
  Pl.guide = function () {
    var fg = IM.Fun && IM.Fun.guide && !mode ? IM.Fun.guide() : null;
    if (fg) return fg;
    return goal && !mode ? { x: goal.x, y: (goal.y || 0) + 9, z: goal.z } : null;
  };
  Pl.prompt = function (P) {
    if (mode) return mode.prompt ? mode.prompt() : { none: true };
    var best = null;
    if (busy()) return null;
    places.forEach(function (p) {
      if (!p.prompt) return;
      var q = p.prompt(P);
      if (q && (!best || q.d < best.d)) best = q;
    });
    return best;
  };
  // Andere Spieler
  Pl.remote = function (r, p, dt, clock) {
    var M = r.g;
    var a = p.anim;
    var ride = a >= 20 && a < 40 ? IM.Extra.MOUNTS[(a - 20) % 10] : null;
    var id = ride ? ride.Id : a === 7 ? "cart" : "";
    if ((r.mnt ? r.mnt.id : "") !== id) {
      if (r.mnt) X.dynGroup.remove(r.mnt.g);
      r.mnt = id ? makeMount(id) : null;
      if (r.mnt) X.dynGroup.add(r.mnt.g);
    }
    if (a === 5) {
      if (!r.gli) {
        r.gli = buildGlider();
        X.dynGroup.add(r.gli);
      }
      r.gli.position.set(M.position.x, M.position.y + 7.3, M.position.z);
      r.gli.rotation.set(0.12, M.rotation.y, 0, "YXZ");
    } else if (r.gli) {
      X.dynGroup.remove(r.gli);
      r.gli = null;
    }
    if (a < 4) return false;
    if (a >= 40) {
      r.t = r.ta === a ? (r.t || 0) + dt : 0;
      r.ta = a;
      return !!IM.Brawl && IM.Brawl.remote(r, p, dt, a);
    }
    r.t = r.ta === a ? (r.t || 0) + dt : 0;
    r.ta = a;
    if (r.mnt) {
      var g = r.mnt.g;
      g.visible = M.visible;
      if (IM.Race && IM.Race.remote(p.id, r, dt, clock)) return true;
      g.position.set(M.position.x, p.y === undefined ? M.position.y : r.gy || p.y, M.position.z);
      r.gy = (r.gy === undefined ? p.y : r.gy) + (p.y - (r.gy === undefined ? p.y : r.gy)) * Math.min(1, dt * 10);
      g.rotation.y = M.rotation.y;
      var b = animMount(r.mnt, dt, a >= 30 ? 2 : 0, false, clock);
      IM.Models.animHuman(M, a === 7 ? 0.5 : r.mnt.ph, a === 7 ? "coaster" : "ride", 1);
      M.position.y = r.gy + r.mnt.r.seat[1] + b - 1.75;
      return true;
    }
    if (a === 4) IM.Models.animHuman(M, Math.min(1, r.t / 0.52), "flip", 1);
    else if (a === 5) IM.Models.animHuman(M, clock, "glide", 1);
    else if (a === 6) IM.Models.animHuman(M, clock, "dive", 1);
    else if (a === 7) IM.Models.animHuman(M, clock, "ride", 1);
    else if (a === 8) IM.Models.animHuman(M, clock, "fishing", 1);
    else if (a === 9) IM.Models.animHuman(M, clock * 4, "dig", 1);
    else if (a >= 10 && a < 10 + Pl.DANCES.length) IM.Models.animHuman(M, r.t, Pl.DANCES[a - 10].Id, 1);
    else return false;
    return true;
  };
  Pl.remoteGone = function (r) {
    if (r.mnt) X.dynGroup.remove(r.mnt.g);
    if (r.gli) X.dynGroup.remove(r.gli);
  };

  Pl.ready = function () {
    return !!X;
  };
  Pl.onWorldReady = function () {
    if (X || !IM.World.ok) return;
    X = IM.World.internals();
    T = X.THREE;
    V = IM.Vfx && IM.Vfx.init && IM.Vfx.init() ? IM.Vfx : null;
    Pl.X = X;
    pools.std = makePool(false);
    pools.add = makePool(true);
    buildPrints();
    buildTramps();
    buildCannon();
    places.unshift(
      { id: "cannon", icon: "💣", name: "Kanone", text: "Fliege durch 6 Ringe quer über die Karte", x: can.x, z: can.z, prompt: function (P) {
        var d = Math.hypot(P.x - can.x, P.z - can.z);
        return d < 9 && P.y < 5 ? { id: "cannon", action: "Reinklettern", object: "💣 Kanone", hold: 0, x: can.x, y: 7, z: can.z, d: d - 3, run: cannonGo } : null;
      } },
      { id: "tramp", icon: "🎪", name: "Trampoline", text: "Hoch hinaus, dann Salto und gleiten", x: tramps[0].x, z: tramps[0].z }
    );
    places.forEach(function (p) {
      if (p.build) {
        try {
          p.build(X);
        } catch (e) {
          if (root.console) root.console.error(e);
        }
      }
      if (!p.where && !(p.hide && p.hide())) X.addLabel("wl-npc wl-place", '<div class="wl-t">' + p.icon + " " + p.name + "</div>", p.x, p.ly || 9.5, p.z, 120);
    });
    var b = doc.getElementById("mountBtn");
    if (b)
      b.addEventListener("click", function () {
        Pl.toggleMount();
      });
    doc.addEventListener("keydown", function (e) {
      if (e.code !== "KeyY" && e.code !== "KeyZ") return;
      if (e.key !== "y" && e.key !== "Y") return;
      if (e.repeat || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || IM.UI.panel || IM.UI.popupIsOpen()) return;
      Pl.toggleMount();
    });
    IM.UI.ACTIONS.dance = function (i) {
      Pl.dance(parseInt(i, 10));
      IM.UI.hideChatPop();
    };
  };
  Pl.admin = {
    go: function (id) {
      var p = places.filter(function (q) {
        return q.id === id;
      })[0];
      if (!p || !X) return [false, "Ort nicht gefunden"];
      if (mode) return [false, "Erst fertig machen"];
      IM.World.debug.teleport(p.x + (p.tx || 0), 0.1, p.z + (p.tz === undefined ? 8 : p.tz));
      return [true, p.icon + " " + p.name];
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
