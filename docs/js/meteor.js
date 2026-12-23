/*
  meteor.js - Meteoriten: fallen für alle Spieler gleichzeitig vom Himmel
  =======================================================================
  Alle 15 Minuten (nach der Uhr) schlägt irgendwo auf der Karte ein Meteorit
  ein. Alle bauen ihn zusammen ab: Jeder Treffer aller Spieler zählt. Ab und zu
  leuchtet eine Schwachstelle auf - wer genau dann schlägt, landet einen
  Volltreffer. Selten sind goldene und Kristall-Meteoriten.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var F = IM.Formulas;
  var B = IM.BigNum;
  var Me = {};
  IM.Meteor = Me;

  var PERIOD = 900;
  var OFFSET = 320; // nach dem Weltboss (C.Boss), vor dem Goldhuhn
  var OPEN = 110; // so lange kann man abbauen
  var WARN = 20;
  var FALL = 3.2;
  var NEAR = 11;
  var SC = 1.55; // Größe des Steins
  var KEY = "IdleMiner_Meteor";
  var KINDS = [
    { Id: "stone", Name: "Meteorit", Icon: "☄️", W: 68, Rock: [0.3, 0.25, 0.28], Glow: 0xff7a22, Hp: 60, Sec: 100, Gems: 0, Items: 1 },
    { Id: "gold", Name: "Gold-Meteorit", Icon: "🌟", W: 24, Rock: [0.72, 0.5, 0.12], Glow: 0xffd23a, Hp: 80, Sec: 260, Gems: 1, Items: 1 },
    { Id: "crystal", Name: "Kristall-Meteorit", Icon: "💠", W: 8, Rock: [0.36, 0.2, 0.62], Glow: 0x4ae8ff, Hp: 100, Sec: 420, Gems: 3, Items: 2 },
  ];
  Me.KINDS = KINDS;

  var forced = null;
  var obj = null; // der Stein in der Welt
  var hits = {}; // id -> { s, d, t, name }
  var mine = { s: 0, d: 0, crit: 0 };
  var most = 1;
  var broken = 0;
  var dig = null; // { t } solange man abbaut
  var spot = { at: 3, on: 0 }; // Schwachstelle
  var said = {};
  var sentAt = 0;
  var sentD = -1;

  function now() {
    return Date.now() / 1000;
  }
  function rnd(slot, k) {
    var x = Math.sin((slot % 100003) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function kindFor(slot) {
    var x = rnd(slot, 1) * 100;
    for (var i = 0; i < KINDS.length; i++) {
      x -= KINDS[i].W;
      if (x < 0) return KINDS[i];
    }
    return KINDS[0];
  }
  function claimed(id) {
    if (broken === id) return true;
    try {
      return parseInt(root.localStorage.getItem(KEY), 10) === id;
    } catch (e) {
      return false;
    }
  }
  /** { id, t (Sekunden seit Einschlag, negativ = davor), kind, spot } */
  Me.now = function () {
    var n = now();
    if (forced) {
      if (n < forced.at + OPEN) return { id: forced.id, t: n - forced.at, kind: forced.kind, spot: forced.spot, solo: true };
      forced = null;
    }
    var slot = Math.floor((n - OFFSET + WARN) / PERIOD);
    return { id: slot, t: n - OFFSET - slot * PERIOD, kind: kindFor(slot), spot: Math.floor(rnd(slot, 2) * 1000), solo: false };
  };
  function live(m) {
    return m.t < OPEN && !claimed(m.id);
  }
  function others(id) {
    var o = { sum: 0, n: 0 };
    Object.keys(hits).forEach(function (k) {
      if (hits[k].s === id && hits[k].d > 0) {
        o.sum += hits[k].d;
        o.n++;
      }
    });
    return o;
  }
  function maxHp(m) {
    most = Math.max(most, 1 + (m.solo ? 0 : others(m.id).n));
    return m.kind.Hp + Math.round(m.kind.Hp * 0.6) * (most - 1);
  }
  function mySum(m) {
    return mine.s === m.id ? mine.d : 0;
  }
  function busy() {
    return (IM.Fight && IM.Fight.active()) || (IM.Cinema && IM.Cinema.active());
  }
  function ready() {
    return !!(IM.World && IM.World.ok && G.data && (G.data.PlayerLevel || 1) >= 2);
  }

  // ------------------------------------------------------------------
  // Der Stein
  // ------------------------------------------------------------------
  var NOISE =
    "float h31(vec3 p){ p=fract(p*0.3183+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }" +
    "float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }";
  function rock(T, k, seed) {
    var g = new T.Group();
    var geo = new T.IcosahedronGeometry(3.7, 4);
    var p = geo.attributes.position;
    var col = new Float32Array(p.count * 3);
    var v = new T.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var a = Math.sin(v.x * 1.1 + seed) * Math.cos(v.y * 1.3 - seed) + Math.sin(v.z * 1.2 + v.x * 0.7 + seed * 2);
      var b = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7) * Math.sin(v.z * 3.3 - seed);
      // Krater: runde Dellen
      var c = 0;
      for (var j = 0; j < 6; j++) {
        var dx = v.x / 3.7 - Math.sin(j * 2.4 + seed) * 0.9;
        var dy = v.y / 3.7 - Math.cos(j * 1.7 + seed) * 0.8;
        var dz = v.z / 3.7 - Math.cos(j * 3.1 - seed) * 0.9;
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 0.42) c -= (0.42 - d) * 1.5;
        else if (d < 0.5) c += (0.5 - d) * 1.4;
      }
      v.multiplyScalar(1 + a * 0.06 + b * 0.05 + c * 0.24);
      p.setXYZ(i, v.x, v.y * 0.9, v.z);
      var sh = 0.72 + a * 0.16 + b * 0.2 + c * 0.7;
      col[i * 3] = k.Rock[0] * sh;
      col[i * 3 + 1] = k.Rock[1] * sh;
      col[i * 3 + 2] = k.Rock[2] * sh;
    }
    geo.setAttribute("color", new T.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: k.Id === "stone" ? 0.95 : 0.35, metalness: k.Id === "gold" ? 0.7 : 0.05, flatShading: true }));
    m.castShadow = true;
    m.userData.disposable = true;
    g.add(m);
    // glühende Adern
    var vein = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: { uC: { value: new T.Color(k.Glow) }, uT: { value: 0 }, uH: { value: 1 }, uS: { value: seed } },
        vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader:
          "varying vec3 vP; uniform vec3 uC; uniform float uT; uniform float uH; uniform float uS;" +
          NOISE +
          "void main(){ vec3 q=vP*0.75+uS; q+=vec3(n3(vP*1.7),n3(vP*1.7+5.0),n3(vP*1.7+9.0))*0.7; float w=0.012+uH*0.022; float a=abs(n3(q)-0.5); float b=abs(n3(q*1.9+7.0)-0.5);" +
          "float l=1.0-smoothstep(0.0,w,a); l=max(l,(1.0-smoothstep(0.0,w*0.8,b))*0.7); float g=(1.0-smoothstep(0.0,w*4.0,a))*0.28;" +
          "float p=0.75+0.25*sin(uT*3.0+vP.y*1.5); vec3 c=mix(uC,vec3(1.0,0.95,0.8),l*l*0.25); gl_FragColor=vec4(c*(l*0.85+g)*p*(0.45+uH*0.55),1.0); }",
      })
    );
    vein.userData.disposable = true;
    g.add(vein);
    g.userData.vein = vein.material.uniforms;
    if (k.Id === "crystal") {
      var cm = new T.MeshStandardMaterial({ color: 0x8af4ff, emissive: 0x1a8ab0, roughness: 0.12, metalness: 0.1, flatShading: true });
      for (var n = 0; n < 9; n++) {
        var cr = new T.Mesh(new T.ConeGeometry(0.42, 2 + rnd(seed, n) * 1.8, 5), cm);
        var dir = new T.Vector3(Math.sin(n * 2.4), 0.25 + rnd(seed, n + 20), Math.cos(n * 2.4)).normalize();
        cr.position.copy(dir).multiplyScalar(3.7);
        cr.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
        cr.castShadow = true;
        g.add(cr);
      }
    }
    return g;
  }
  function spotGlow(T, k) {
    var s = new T.Mesh(new T.SphereGeometry(0.75, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    s.userData.disposable = true;
    var h = new T.Mesh(new T.SphereGeometry(1.25, 14, 10), new T.MeshBasicMaterial({ color: k.Glow, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
    h.userData.disposable = true;
    s.add(h);
    s.visible = false;
    return s;
  }
  function make(m) {
    var X = IM.World.internals();
    var T = X.THREE;
    var pos = X.spot(m.spot);
    var g = new T.Group();
    var r = rock(T, m.kind, rnd(m.id, 3) * 10);
    var tilt = new T.Group();
    tilt.add(r);
    g.add(tilt);
    var glow = spotGlow(T, m.kind);
    g.add(glow);
    // Schweif
    var tail = new T.Group();
    [
      [6.4, 62, m.kind.Glow, 0.4],
      [4.2, 40, 0xfff0c0, 0.55],
    ].forEach(function (d) {
      var c = new T.Mesh(new T.ConeGeometry(d[0], d[1], 18, 1, true), new T.MeshBasicMaterial({ color: d[2], transparent: true, opacity: d[3], blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
      c.position.y = d[1] / 2 - 1;
      c.userData.disposable = true;
      tail.add(c);
    });
    g.add(tail);
    // verbrannter Boden
    var scorch = new T.Mesh(new T.CircleGeometry(11, 36), new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      uniforms: { uC: { value: new T.Color(m.kind.Glow) }, uT: { value: 0 } },
      vertexShader: "varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec2 vP; uniform vec3 uC; uniform float uT; void main(){ float r=length(vP)/11.0; float a=atan(vP.y,vP.x); float e=r+0.08*sin(a*7.0)+0.06*sin(a*13.0+2.0); float k=1.0-smoothstep(0.55,1.0,e); float h=(1.0-smoothstep(0.35,0.62,e))*(0.6+0.25*sin(uT*2.5)); gl_FragColor=vec4(mix(vec3(0.05,0.03,0.03),uC,h*0.75),k*0.85); }",
    }));
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.12;
    scorch.userData.disposable = true;
    scorch.visible = false;
    g.add(scorch);
    g.position.set(pos.x, 0, pos.z);
    X.dynGroup.add(g);
    obj = { id: m.id, g: g, rock: r, tilt: tilt, tail: tail, scorch: scorch, glow: glow, x: pos.x, z: pos.z, kind: m.kind, landed: m.t > 1, shakeT: 0, label: null, frac: 1, hitsSeen: 0, spin: 3 + rnd(m.id, 4) * 3 };
    dig = null;
    most = 1;
    if (mine.s !== m.id) mine = { s: m.id, d: 0, crit: 0 };
    spot = { at: 3, on: 0 };
    if (obj.landed) land(X, m, true);
  }
  function remove() {
    if (!obj) return;
    var X = IM.World.internals();
    X.dynGroup.remove(obj.g);
    X.disposeTree(obj.g);
    if (obj.label) X.removeLabel(obj.label);
    obj = null;
    dig = null;
  }
  function land(X, m, quiet) {
    obj.landed = true;
    obj.tail.visible = false;
    obj.scorch.visible = true;
    var k = m.kind;
    obj.label = X.addLabel("wl-boss wl-meteor", "<b>" + k.Icon + " " + k.Name + '</b><i class="mt-bar"><u></u></i><span></span>', obj.x, 11.6, obj.z, 420);
    obj.bar = obj.label.el.querySelector("u");
    obj.info = obj.label.el.querySelector("span");
    if (quiet) return;
    var V = IM.Vfx;
    var P = X.player.p;
    var d = Math.hypot(P.x - obj.x, P.z - obj.z);
    if (busy()) return;
    V.explosion(obj.x, 2, obj.z, 9, k.Glow, {});
    V.shock(obj.x, obj.z, 34, 0xffffff, 1.1);
    V.shock(obj.x, obj.z, 22, k.Glow, 0.9);
    V.column(obj.x, 0, obj.z, 3, 90, { color: k.Glow, life: 1.8, op: 0.7 });
    X.cam.shake = Math.max(X.cam.shake || 0, 1.2 * Math.max(0.25, 1 - d / 160));
    IM.UI.banner(k.Icon + " Einschlag!", "Baut den " + k.Name + "en zusammen ab!");
    if (navigator.vibrate) {
      try {
        navigator.vibrate(d < 60 ? 200 : 80);
      } catch (e) {
        /* egal */
      }
    }
    // Wer daneben steht, fliegt ein Stück weg (nur Spaß, kein Schaden)
    if (d < 14 && P.y > -1) {
      var a = d > 0.1 ? Math.atan2(P.x - obj.x, P.z - obj.z) : 0;
      X.player.v.y = 34;
      P.y += 0.3;
      X.player.onGround = false;
      push = { t: 0.55, x: Math.sin(a) * 26, z: Math.cos(a) * 26 };
    }
  }
  var push = null;

  // ------------------------------------------------------------------
  // Abbauen
  // ------------------------------------------------------------------
  function hit(m, dmg, crit) {
    var V = IM.Vfx;
    var X = IM.World.internals();
    if (mine.s !== m.id) mine = { s: m.id, d: 0, crit: 0 };
    mine.d += dmg;
    if (crit) mine.crit++;
    obj.shakeT = crit ? 0.4 : 0.18;
    var P = X.player.p;
    var a = Math.atan2(P.x - obj.x, P.z - obj.z);
    var hx = obj.x + Math.sin(a) * 5;
    var hz = obj.z + Math.cos(a) * 5;
    V.debris(hx, 2.6, hz, crit ? 9 : 3, { speed: crit ? 12 : 6, up: crit ? 20 : 11, size: crit ? 0.5 : 0.3, life: 0.9 });
    V.flare(hx, 3, hz, crit ? 11 : 4, { color: m.kind.Glow, life: crit ? 0.4 : 0.2 });
    if (crit) {
      V.shock(obj.x, obj.z, 11, m.kind.Glow, 0.5);
      X.cam.shake = Math.max(X.cam.shake || 0, 0.35);
    }
    if (IM.Audio) IM.Audio.sfx(crit ? "shatter" : "punch", crit ? 0.8 : 0.45);
    var tx = X.addLabel("wl-hit" + (crit ? " crit" : ""), crit ? "VOLLTREFFER!" : "−" + dmg, hx + (Math.random() - 0.5) * 2, 5 + Math.random(), hz, 200);
    root.setTimeout(function () {
      X.removeLabel(tx);
    }, 750);
    // jeder Treffer bringt ein bisschen Geld
    var cash = B.max(B.mulNum(G.income(), crit ? 4 : 0.7), B.new(crit ? 8 : 1));
    G.addCash(cash);
  }
  function tap(m) {
    if (spot.on > 0) {
      spot.on = 0;
      spot.at = 1.6 + Math.random() * 1.6;
      dig = { t: 0.5, idle: 0 };
      hit(m, 8, true);
      return;
    }
    if (!dig) dig = { t: 0.12, idle: 0 };
    else if (dig.t > 0.16) dig.t = Math.max(0.05, dig.t - 0.12); // Tippen hilft ein wenig
  }
  function reward(m) {
    var share = mySum(m);
    var o = others(m.id);
    broken = m.id;
    if (!m.solo) {
      try {
        root.localStorage.setItem(KEY, String(m.id));
      } catch (e) {
        /* egal */
      }
    } else forced = null;
    var k = m.kind;
    var x = obj.x;
    var z = obj.z;
    var V = IM.Vfx;
    var show = !busy();
    if (show) {
      V.explosion(x, 3, z, 8, k.Glow, {});
      V.debris(x, 3, z, 22, { speed: 16, up: 26, size: 0.8, life: 1.6 });
      for (var i = 0; i < 5; i++)
        (function (i) {
          V.later(0.2 + i * 0.2, function () {
            V.firework(x + (Math.random() - 0.5) * 18, 14 + Math.random() * 8, z + (Math.random() - 0.5) * 18, i % 2 ? k.Glow : undefined);
          });
        })(i);
    }
    remove();
    if (share < 5) {
      IM.UI.toast(k.Icon + " Der " + k.Name + " ist zerbrochen! Beim nächsten Mal kräftig mitklopfen.", "info");
      return;
    }
    var first = true;
    Object.keys(hits).forEach(function (id) {
      if (hits[id].s === m.id && hits[id].d > share) first = false;
    });
    var team = o.n > 0;
    var mult = (team ? 1 + Math.min(1, o.n * 0.25) : 1) * (team && first ? 1.5 : 1);
    var cash = B.max(B.mulNum(G.income(), k.Sec * mult), B.new(k.Sec * 2 * Math.max(1, G.data.PlayerLevel)));
    G.addCash(cash);
    if (k.Gems) G.addGems(k.Gems);
    var items = "";
    if (IM.Items) {
      for (var q = 0; q < k.Items; q++) {
        var id = IM.Items.roll(k.Id !== "stone");
        IM.Items.add(id, 1);
        var def = IM.Items.def(id);
        items += " " + def.Icon + " " + def.Name;
      }
    }
    IM.Progress.addXp(12 + (G.data.PlayerLevel || 1) * 4);
    G.save();
    IM.UI.banner(k.Icon + " Zerbrochen!" + (team && first ? " 🥇 Bester Bergmann!" : ""), "+" + F.money(cash) + (k.Gems ? "  +" + k.Gems + " 💎" : "") + (items ? "  +" + items.trim() : ""));
    IM.UI.confetti(k.Id === "stone" ? 60 : 120);
    if (IM.Audio) IM.Audio.sfx("fanfare", 0.9);
    if (team) IM.UI.toast("🤝 Zusammen geschafft: " + (o.n + 1) + " Spieler!", "gold");
  }

  // ------------------------------------------------------------------
  // Jedes Bild (aus world3d.js)
  // ------------------------------------------------------------------
  Me.tick = function (dt, clock) {
    if (!ready()) return;
    var m = Me.now();
    if (!live(m) || m.t < -FALL) {
      if (obj) {
        if (!claimed(m.id) && obj.landed && mySum({ id: obj.id }) >= 5 && !busy()) IM.UI.toast("☄️ Der Meteorit ist verglüht. Beim nächsten Mal schneller!", "info");
        remove();
      }
      return;
    }
    if (obj && obj.id !== m.id) remove();
    if (!obj) make(m);
    var X = IM.World.internals();
    var P = X.player.p;
    var o = obj;
    o.rock.userData.vein.uT.value = clock;
    o.scorch.material.uniforms.uT.value = clock;
    if (push) {
      push.t -= dt;
      var np = { x: P.x + push.x * dt, z: P.z + push.z * dt };
      if (!X.blocked(np.x, P.y + 0.1, np.z)) {
        P.x = np.x;
        P.z = np.z;
      }
      if (push.t <= 0) push = null;
    }
    if (m.t < 0) {
      // im Anflug
      var k = 1 + m.t / FALL; // 0..1
      var e = k * k * 0.35 + k * 0.65;
      o.g.position.set(o.x + (1 - e) * 150, 3.4 + (1 - e) * 190, o.z - (1 - e) * 120);
      o.tilt.scale.setScalar(SC);
      o.tilt.rotation.set(clock * o.spin, clock * 2.1, 0);
      o.tail.position.set(0, 0, 0);
      var dir = new X.THREE.Vector3(150, 190, -120).normalize();
      o.tail.quaternion.setFromUnitVectors(new X.THREE.Vector3(0, 1, 0), dir);
      o.tail.children[0].scale.set(1 + Math.random() * 0.12, 1, 1 + Math.random() * 0.12);
      if (!said["f" + m.id]) {
        said["f" + m.id] = true;
        if (IM.Audio && !busy()) IM.Audio.sfx("riser", 0.8);
      }
      return;
    }
    if (!o.landed) {
      o.tilt.rotation.set(rnd(m.id, 5) * 6, rnd(m.id, 6) * 6, 0);
      land(X, m, false);
    }
    var hp = maxHp(m);
    var sum = mySum(m) + (m.solo ? 0 : others(m.id).sum);
    var frac = Math.max(0, 1 - sum / hp);
    o.frac += (frac - o.frac) * Math.min(1, dt * 8);
    var s = SC * (0.6 + 0.4 * o.frac);
    o.shakeT = Math.max(0, o.shakeT - dt);
    var sh = o.shakeT * 0.9;
    o.g.position.set(o.x + (Math.random() - 0.5) * sh, 2.2 * s, o.z + (Math.random() - 0.5) * sh);
    o.scorch.position.y = 0.12 - 2.2 * s;
    o.tilt.scale.setScalar(s);
    o.rock.userData.vein.uH.value = 1 + (1 - o.frac) * 1.4 + o.shakeT * 3;
    o.bar.style.width = Math.round(o.frac * 100) + "%";
    var left = Math.max(0, Math.ceil(OPEN - m.t));
    var on = m.solo ? 0 : others(m.id).n;
    var txt = "⏱ " + left + " s" + (on ? " · 👥 " + (on + (mySum(m) > 0 ? 1 : 0)) : "");
    if (o.info.textContent !== txt) o.info.textContent = txt;
    if (sum >= hp) {
      if (!m.solo) send(m, true);
      return reward(m);
    }
    var dx = P.x - o.x;
    var dz = P.z - o.z;
    var d = Math.hypot(dx, dz);
    // nicht in den Stein laufen
    var rad = 3.9 * s + 0.9;
    if (d < rad && P.y < 6 && P.y > -1 && !busy()) {
      var a = d > 0.05 ? 1 / d : 0;
      P.x = o.x + (a ? dx * a : 1) * rad;
      P.z = o.z + (a ? dz * a : 0) * rad;
      d = rad;
    }
    // Schwachstelle
    var near = d < NEAR && P.y < 5 && P.y > -1 && !busy() && !IM.World.mineView;
    if (dig && near) {
      if (spot.on > 0) spot.on -= dt;
      else {
        spot.at -= dt;
        if (spot.at <= 0) {
          spot.on = 1.25;
          spot.at = 2.2 + Math.random() * 2.2;
          if (IM.Audio) IM.Audio.sfx("sparkle", 0.5);
        }
      }
    } else spot.on = 0;
    o.glow.visible = spot.on > 0;
    if (o.glow.visible) {
      var aa = Math.atan2(X.camera.position.x - o.x, X.camera.position.z - o.z);
      o.glow.position.set(Math.sin(aa) * 3.5 * s, 1.3, Math.cos(aa) * 3.5 * s);
      o.glow.scale.setScalar(0.8 + Math.sin(clock * 16) * 0.25);
    }
    if (dig) {
      if (!near || X.player.speed > 0.25) {
        dig = null;
        IM.World.playerAct = null;
      } else {
        X.player.face = Math.atan2(-dx, -dz);
        IM.World.playerAct = "dig";
        dig.t -= dt;
        if (dig.t <= 0) {
          dig.t = 0.46;
          hit(m, 1, false);
        }
      }
    } else if (IM.World.playerAct === "dig") IM.World.playerAct = null;
    if (!m.solo && mySum(m) !== sentD && now() - sentAt > 0.7) send(m, false);
  };
  function send(m, dead) {
    sentAt = now();
    sentD = mySum(m);
    if (IM.Net && IM.Net.sendMeteor) IM.Net.sendMeteor({ s: m.id, d: mySum(m), k: dead ? 1 : 0 });
  }
  Me.onMsg = function (id, msg, p) {
    var h = hits[id];
    var t = now();
    var cur = Me.now();
    if (msg.s !== cur.id || cur.solo) return;
    if (h && h.s === msg.s) {
      h.d = Math.max(h.d, Math.min(msg.d, h.d + 12 + (t - h.t) * 14));
      h.t = t;
    } else hits[id] = { s: msg.s, d: Math.min(msg.d, 20 + Math.max(0, cur.t) * 9), t: t, name: p.name };
    var ids = Object.keys(hits);
    if (ids.length > 80) delete hits[ids[0]];
    // ein anderer hat ihn zerbrochen und wir waren fast so weit
    if (msg.k && obj && obj.id === msg.s && obj.frac < 0.35) hits[id].d += maxHp(cur);
  };

  // ------------------------------------------------------------------
  // Anzeige
  // ------------------------------------------------------------------
  /** Knopf an der Figur: E / Tippen */
  Me.prompt = function (P) {
    if (!obj || !obj.landed || !ready()) return null;
    var d = Math.hypot(P.x - obj.x, P.z - obj.z);
    if (d > NEAR || P.y > 5 || P.y < -1) return null;
    var m = Me.now();
    if (m.id !== obj.id) return null;
    var hot = spot.on > 0;
    return {
      id: "meteor",
      action: hot ? "JETZT! 💥" : dig ? "Warte auf den Lichtpunkt …" : "Abbauen",
      object: m.kind.Icon + " " + m.kind.Name,
      hold: 0,
      x: P.x,
      y: -0.6,
      z: P.z,
      d: d - 6,
      hot: hot,
      run: function () {
        tap(m);
      },
    };
  };
  /** Ziel für den gelben Pfeil */
  Me.guide = function () {
    if (!obj || !obj.landed || !ready() || dig || IM.Progress.inTutorial()) return null;
    return { x: obj.x, y: 9, z: obj.z };
  };
  Me.chip = function () {
    if (!ready()) return "";
    var m = Me.now();
    if (!live(m) || m.t < -WARN) return "";
    if (m.t < 0) return '<span class="chip chip-boss soon">☄️ Am Himmel leuchtet etwas … ' + Math.ceil(-m.t) + "</span>";
    if (dig) return "";
    return '<button class="chip chip-boss chip-meteor" data-action="meteorHint">' + m.kind.Icon + " " + m.kind.Name + "! Folge dem Pfeil · " + F.formatDuration(Math.ceil(OPEN - m.t)) + "</button>";
  };
  Me.digging = function () {
    return !!dig;
  };
  Me.admin = {
    call: function (kind) {
      var k = KINDS[Math.max(0, Math.min(2, parseInt(kind, 10) || 0))];
      remove();
      forced = { id: 2e11 + Math.floor(now()), at: now() + 5, kind: k, spot: Math.floor(Math.random() * 1000) };
      return [true, k.Icon + " " + k.Name + " stürzt gleich ab (nur für dich)"];
    },
  };
  Me._state = function () {
    return { obj: obj, mine: mine, hits: hits, dig: dig, spot: spot, hp: obj ? maxHp(Me.now()) : 0 };
  };
  Me.init = function () {
    if (IM.Net) IM.Net.onMeteor = Me.onMsg;
    IM.UI.ACTIONS.meteorHint = function () {
      IM.UI.toast("☄️ Lauf zum gelben Pfeil und klopf mit! Leuchtet ein Punkt auf, schnell " + (IM.UI.touch ? "tippen" : "E drücken") + " – das ist ein Volltreffer.", "gold");
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
