/*
  vfx3d.js - große Effekte mit eigenen Shadern
  ============================================
  Feuerbälle, Hiebe, Strahlen, Bodenrisse, Auren, Nachbilder und die sieben
  Ultimate-Spektakel. Wird von den Kämpfen, vom Intro-Film und von den
  Szenen (Neustart, Ei, Kräfte) benutzt. Alles eigene Effekte, keine Bilder.
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var Vx = {};
  IM.Vfx = Vx;

  var THREE = null;
  var X = null;
  var list = [];
  var timers = [];
  var G = null;
  Vx.speed = 1; // Zeitlupe
  Vx.ready = false;

  function init() {
    if (Vx.ready) return true;
    var W = IM.World;
    if (!W || !W.ok || !W.internals) return false;
    X = W.internals();
    THREE = X.THREE;
    G = {
      plane: share(new THREE.PlaneGeometry(1, 1)),
      ball: share(new THREE.IcosahedronGeometry(1, 11)),
      ballLow: share(new THREE.IcosahedronGeometry(1, 7)),
      tube: share(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true)),
      flare: share(new THREE.CylinderGeometry(0.55, 1, 1, 32, 6, true)),
      octa: share(new THREE.OctahedronGeometry(1, 0)),
      rock: share(new THREE.DodecahedronGeometry(1, 0)),
      box: share(new THREE.BoxGeometry(1, 1, 1)),
      cyl: share(new THREE.CylinderGeometry(1, 1, 1, 20)),
      sphere: share(new THREE.SphereGeometry(1, 24, 16)),
      cone: share(new THREE.ConeGeometry(1, 1, 5)),
    };
    G.plane2 = G.plane;
    // Modelle aus Blender (assets_welt.js); ohne sie bleiben die einfachen Körper
    [["stein", "fxStein", "rock"], ["gold", "fxGold", "rock"], ["gem", "fxGem", "octa"], ["coin", "fxMuenze", "cyl"]].forEach(function (a) {
      G[a[0]] = (IM.Assets && IM.Assets.has(a[1]) && IM.Assets.geo(THREE, a[1])) || G[a[2]];
    });
    Vx.ready = true;
    return true;
  }
  Vx.init = init;
  function share(g) {
    g.userData.shared = true;
    return g;
  }
  function q() {
    return IM.World.getQuality ? IM.World.getQuality().level : 2;
  }
  Vx.geo = function () {
    init();
    return G;
  };

  // ------------------------------------------------------------------
  // Verwaltung
  // ------------------------------------------------------------------
  function dispose(o) {
    o.traverse(function (c) {
      if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
      if (c.material && c.userData.fxMat) {
        (Array.isArray(c.material) ? c.material : [c.material]).forEach(function (m) {
          m.dispose();
        });
      }
    });
  }
  Vx.disposeObj = dispose;
  /** Effekt anhängen. upd(e, k, dt): k läuft 0..1 */
  function add(obj, life, upd, parent) {
    if (!init()) return null;
    var host = parent || X.scene;
    if (obj) host.add(obj);
    var e = { o: obj, host: host, t: 0, life: life, upd: upd, dead: false };
    list.push(e);
    if (upd) upd(e, 0, 0);
    return e;
  }
  Vx.add = add;
  Vx.kill = function (e) {
    if (e) e.dead = true;
  };
  Vx.later = function (t, fn) {
    timers.push({ t: t, fn: fn });
  };
  Vx.tick = function (dt) {
    dt *= Vx.speed;
    if (timers.length) {
      var due = [];
      timers = timers.filter(function (x) {
        x.t -= dt;
        if (x.t <= 0) {
          due.push(x);
          return false;
        }
        return true;
      });
      due.forEach(function (x) {
        try {
          x.fn();
        } catch (err) {
          if (root.console) root.console.error(err);
        }
      });
    }
    if (!list.length) return;
    var cur = list;
    list = [];
    for (var i = 0; i < cur.length; i++) {
      var e = cur[i];
      e.t += dt;
      var k = e.life > 0 ? e.t / e.life : 0;
      if (e.dead || (e.life > 0 && k >= 1)) {
        drop(e);
        continue;
      }
      if (e.upd) {
        try {
          e.upd(e, k, dt);
        } catch (err2) {
          if (root.console) root.console.error(err2);
          drop(e);
          continue;
        }
      }
      list.push(e);
    }
  };
  function drop(e) {
    if (e.o) {
      if (e.o.parent) e.o.parent.remove(e.o);
      dispose(e.o);
    }
    if (e.end) e.end();
  }
  Vx.clear = function () {
    var cur = list;
    list = [];
    timers = [];
    cur.forEach(drop);
    Vx.speed = 1;
    if (Vx._dark) Vx.dark(0, 0);
  };
  Vx.count = function () {
    return list.length;
  };

  // ------------------------------------------------------------------
  // Shader-Bausteine
  // ------------------------------------------------------------------
  var NOISE =
    "float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n" +
    "float vn2(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n" +
    "float fbm(vec2 p){return vn2(p)*0.55+vn2(p*2.1+7.3)*0.28+vn2(p*4.3+3.1)*0.17;}\n" +
    "float h31(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n" +
    "float vn3(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}\n";
  var OUT = "\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}";
  var VS_UV = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  // Sprite-Quad: dreht sich immer zur Kamera
  var VS_BILL =
    "varying vec2 vUv; uniform float uRot; void main(){ vUv=uv; vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));" +
    "float c=cos(uRot);float n=sin(uRot);vec2 p=vec2(position.x*c-position.y*n,position.x*n+position.y*c)*s;" +
    "vec4 mv=viewMatrix*vec4(modelMatrix[3].xyz,1.0); mv.xy+=p; gl_Position=projectionMatrix*mv; }";
  function col(c) {
    return new THREE.Color(c === undefined ? 0xffffff : c);
  }
  function smat(vs, fs, u, additive, side) {
    var m = new THREE.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: NOISE + fs,
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: side === undefined ? THREE.DoubleSide : side,
      blending: additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    return m;
  }
  function mk(geo, mat) {
    var m = new THREE.Mesh(geo, mat);
    m.userData.fxMat = true;
    m.frustumCulled = false;
    m.renderOrder = 6;
    return m;
  }
  Vx.mesh = mk;
  function glow(color, op, boost) {
    var m = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op === undefined ? 1 : op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    m.color.multiplyScalar(boost || 1);
    return m;
  }
  Vx.glow = glow;
  function solid(color, o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: o.rough === undefined ? 0.35 : o.rough, metalness: o.metal || 0, emissive: o.em === undefined ? 0 : o.em, emissiveIntensity: o.ei === undefined ? 1 : o.ei, transparent: o.op !== undefined, opacity: o.op === undefined ? 1 : o.op, flatShading: !!o.flat });
    return m;
  }
  Vx.solid = solid;
  /** Brocken passend zur Farbe: gelb = Goldnugget, leuchtend bunt = Edelstein, sonst Stein */
  function lump(color, o) {
    o = o || {};
    if (!pCol) {
      pCol = new THREE.Color();
      pHsl = {};
    }
    pCol.set(color).getHSL(pHsl, "srgb");
    var kind = o.kind || (pHsl.s > 0.75 && pHsl.l > 0.38 ? (pHsl.h > 0.095 && pHsl.h < 0.17 ? "gold" : pHsl.h > 0.2 ? "gem" : "stein") : "stein");
    var m = solid(kind === "gold" ? 0xf7ab20 : color, kind === "gold" ? { rough: 0.3, metal: 0.95, em: 0x7a4600, ei: 0.6 } : kind === "gem" ? { rough: 0.08, metal: 0.1, em: color, ei: 0.16 } : { rough: 0.92, em: o.em || 0, ei: o.ei || 1, flat: !G[kind].attributes.color });
    m.vertexColors = !!G[kind].attributes.color;
    return { geo: G[kind], mat: m, kind: kind };
  }
  var pCol = null;
  var pHsl = null;
  Vx.lump = function (color, o) {
    if (!init()) return null;
    var l = lump(color, o);
    var m = new THREE.Mesh(l.geo, l.mat);
    m.userData.fxMat = true;
    m.castShadow = true;
    return m;
  };

  function sparks(x, y, z, n, color, o) {
    o = o || {};
    if (IM.World.emit) IM.World.emit(o.pool || "spark", x, y, z, n, { color: color, speed: o.speed || 12, up: o.up === undefined ? 6 : o.up, life: o.life || 0.5, size: o.size || 0.35, gravity: o.gravity === undefined ? 12 : o.gravity, spread: o.spread || 0.8 });
  }
  Vx.sparks = sparks;
  function shake(v) {
    if (Vx.onShake) Vx.onShake(v);
    if (X) X.cam.shake = Math.max(X.cam.shake || 0, Math.min(1, v));
  }
  Vx.shake = shake;
  function sfx(n, v) {
    if (IM.Audio) IM.Audio.sfx(n, v);
  }

  // ------------------------------------------------------------------
  // Einzelne Effekte
  // ------------------------------------------------------------------
  /** Sichel-Hieb. o: yaw, tilt, pitch, r, color, core, dur, dir, follow(), width */
  var FS_SLASH =
    "varying vec2 vUv; uniform vec3 uA; uniform vec3 uB; uniform float uK; uniform float uDir; uniform float uW; uniform float uSeed;\n" +
    "void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); float a=atan(p.x,p.y)/3.14159; a*=uDir;" +
    "float head=mix(-0.62,0.75,1.0-pow(1.0-min(uK*1.7,1.0),2.2)); float tail=mix(-0.62,0.72,pow(uK,1.6));" +
    "float m=smoothstep(tail-0.02,tail+0.45,a)*(1.0-smoothstep(head-0.03,head+0.01,a));" +
    "float along=clamp((a-tail)/max(0.02,head-tail),0.0,1.0);" +
    "float w=uW*(0.25+0.75*sin(3.14159*pow(along,0.7)));" +
    "float d=0.93-r; float body=smoothstep(0.0,0.035,d)*(1.0-smoothstep(w*0.5,w,d));" +
    "float st=fbm(vec2(a*5.0+uSeed,r*26.0)); body*=mix(1.0,st*1.7,smoothstep(0.03,w,d));" +
    "float edge=smoothstep(0.0,0.02,d)*(1.0-smoothstep(0.02,0.085,d));" +
    "float al=m*(body*0.85+edge*1.4)*(1.0-smoothstep(0.65,1.0,uK));" +
    "vec3 c=mix(uA,uB,clamp(edge*1.2+pow(along,4.0)*0.5,0.0,1.0)); gl_FragColor=vec4(c*1.9,clamp(al,0.0,1.0));" +
    OUT;
  Vx.slash = function (x, y, z, o) {
    if (!init()) return null;
    o = o || {};
    var g = new THREE.Group();
    var m = mk(G.plane, smat(VS_UV, FS_SLASH, { uA: { value: col(o.color) }, uB: { value: col(o.core === undefined ? 0xffffff : o.core) }, uK: { value: 0 }, uDir: { value: o.dir || 1 }, uW: { value: o.width || 0.36 }, uSeed: { value: Math.random() * 50 } }));
    m.scale.setScalar((o.r || 5) * 2);
    m.rotation.x = -Math.PI / 2;
    // Mitte der Sichel zeigt nach vorne (+z)
    m.rotation.z = Math.PI;
    var tilt = new THREE.Group();
    tilt.add(m);
    tilt.rotation.set(o.pitch || 0, 0, o.tilt || 0);
    g.add(tilt);
    g.position.set(x, y, z);
    g.rotation.y = o.yaw || 0;
    return add(g, o.dur || 0.26, function (e, k) {
      m.material.uniforms.uK.value = k;
      if (o.follow) o.follow(g);
      if (o.fly) {
        g.position.x += Math.sin(g.rotation.y) * o.fly * 0.016;
        g.position.z += Math.cos(g.rotation.y) * o.fly * 0.016;
      }
      if (o.grow) m.scale.setScalar((o.r || 5) * 2 * (1 + o.grow * k));
    });
  };

  /** Feuerball / Explosion mit Rauschen, das sich auflöst */
  var VS_BALL =
    "varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uT; uniform float uAmp;\n" +
    NOISE +
    "void main(){ vP=position; float n=vn3(position*1.7+vec3(0.0,-uT*1.3,uT*0.6)); float n2=vn3(position*4.1+uT); vec3 p=position*(1.0+uAmp*(n*0.75+n2*0.25-0.42));" +
    "vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(p,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }";
  var FS_BALL =
    "varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uT; uniform float uK; uniform vec3 uHot; uniform vec3 uCol; uniform vec3 uDark;\n" +
    "void main(){ float n=vn3(vP*2.6+vec3(0.0,-uT*2.0,uT))*0.6+vn3(vP*6.0+vec3(uT,-uT*3.0,0.0))*0.4;" +
    "float cut=uK*1.15-0.12; float a=smoothstep(cut,cut+0.09,n); float heat=clamp(n*1.35-uK*1.25+0.35,0.0,1.0);" +
    "float d=abs(dot(normalize(vN),normalize(vV)));" +
    "vec3 c=mix(uDark,uCol*1.35,smoothstep(0.06,0.5,heat)); c=mix(c,mix(uCol,uHot,0.65)*1.75,smoothstep(0.52,0.86,heat)); c=mix(c,uHot*2.3,smoothstep(0.82,1.0,heat)*smoothstep(0.45,0.95,d));" +
    "c*=0.72+0.5*smoothstep(0.3,0.75,vn3(vP*4.3+vec3(uT*0.6,-uT*1.4,2.0))); c+=uCol*smoothstep(cut+0.12,cut+0.02,n)*1.3*a;" +
    "a*=smoothstep(0.04,0.5,d+(n-0.5)*0.55); gl_FragColor=vec4(c,a*(1.0-smoothstep(0.82,1.0,uK)));" +
    OUT;
  Vx.fireball = function (x, y, z, r, o) {
    if (!init()) return null;
    o = o || {};
    var m = mk(q() >= 2 ? G.ball : G.ballLow, smat(VS_BALL, FS_BALL, { uT: { value: Math.random() * 20 }, uK: { value: 0 }, uAmp: { value: o.amp === undefined ? 0.75 : o.amp }, uHot: { value: col(o.hot === undefined ? 0xfff0b0 : o.hot) }, uCol: { value: col(o.color === undefined ? 0xff6a1a : o.color) }, uDark: { value: col(o.dark === undefined ? 0x1c100a : o.dark) } }, false, THREE.FrontSide));
    m.position.set(x, y, z);
    m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    return add(m, o.life || 0.8, function (e, k, dt) {
      m.material.uniforms.uT.value += dt * (o.churn || 1.6);
      m.material.uniforms.uK.value = k;
      var s = 1 - Math.pow(1 - k, 4);
      m.scale.setScalar(Math.max(0.01, r * (0.28 + 0.78 * s)));
      m.position.y = y + (o.rise || 0) * k;
    });
  };

  /** Säule / Strahl / Aura aus fließendem Licht */
  var FS_COL =
    "varying vec2 vUv; uniform float uT; uniform float uA; uniform vec3 uC; uniform vec3 uCore; uniform float uRep; uniform float uSoft; uniform float uStr;\n" +
    "void main(){ float n=fbm(vec2(vUv.x*uRep,vUv.y*uStr-uT)); float n2=fbm(vec2(vUv.x*uRep*2.0+3.0,vUv.y*uStr*2.0-uT*1.7));" +
    "float s=n*0.65+n2*0.35; float e=smoothstep(0.0,uSoft,vUv.y)*(1.0-smoothstep(1.0-uSoft,1.0,vUv.y));" +
    "float a=smoothstep(0.34,0.72,s)*e; vec3 c=mix(uC,uCore,smoothstep(0.55,0.8,s)); gl_FragColor=vec4(c*1.9,a*uA+e*uA*0.16);" +
    OUT;
  function colMat(color, core, rep, soft, str) {
    var m = smat(VS_UV, FS_COL, { uT: { value: Math.random() * 9 }, uA: { value: 1 }, uC: { value: col(color) }, uCore: { value: col(core === undefined ? 0xffffff : core) }, uRep: { value: rep || 6 }, uSoft: { value: soft === undefined ? 0.12 : soft }, uStr: { value: str || 1.5 } });
    // Naht am Zylinder unsichtbar: Wiederholung ganzzahlig spiegeln
    m.fragmentShader = m.fragmentShader.replace("void main(){ float n=", "void main(){ vec2 u2=vec2(abs(vUv.x*2.0-1.0),vUv.y); float n=").replace(/vUv\.x\*uRep/g, "u2.x*uRep");
    return m;
  }
  Vx.column = function (x, y, z, r, h, o) {
    if (!init()) return null;
    o = o || {};
    var g = new THREE.Group();
    var a = mk(o.flare ? G.flare : G.tube, colMat(o.color, o.core, 7, o.soft, h / 9));
    var b = mk(G.tube, colMat(o.core === undefined ? 0xffffff : o.core, 0xffffff, 5, o.soft, h / 6));
    b.scale.set(0.5, 1, 0.5);
    g.add(a);
    g.add(b);
    g.position.set(x, y + h / 2, z);
    g.scale.set(r, h, r);
    var sp = o.speed || 2.6;
    return add(g, o.life || 1, function (e, k, dt) {
      var t = e.t;
      var grow = Math.min(1, t / (o.in || 0.12));
      var out = o.life > 0 ? Math.max(0, 1 - Math.max(0, k - 0.7) / 0.3) : 1;
      a.material.uniforms.uT.value += dt * sp;
      b.material.uniforms.uT.value += dt * sp * 1.4;
      a.material.uniforms.uA.value = (o.op || 1) * out;
      b.material.uniforms.uA.value = (o.op || 1) * 0.9 * out;
      var w = r * (0.35 + 0.65 * grow) * (0.55 + 0.45 * out);
      g.scale.set(w, h * (o.up === false ? 1 : grow), w);
      g.position.y = y + (h * (o.up === false ? 1 : grow)) / 2;
      if (o.follow) o.follow(g, e);
    });
  };
  /** Strahl von A nach B (waagrecht). get() liefert {x,y,z,yaw} jedes Bild */
  Vx.beam = function (get, len, r, o) {
    if (!init()) return null;
    o = o || {};
    var g = new THREE.Group();
    var inner = new THREE.Group();
    inner.rotation.x = Math.PI / 2;
    inner.position.z = len / 2;
    g.add(inner);
    var a = mk(G.tube, colMat(o.color, 0xffffff, 6, 0.05, len / 7));
    a.scale.set(r * 1.25, len, r * 1.25);
    inner.add(a);
    var core = mk(G.tube, glow(0xffffff, 0.95, 1.8));
    core.scale.set(r * 0.42, len, r * 0.42);
    inner.add(core);
    var spiral = mk(G.tube, colMat(o.color2 === undefined ? o.color : o.color2, 0xffffff, 3, 0.05, len / 3));
    spiral.scale.set(r * 1.9, len, r * 1.9);
    inner.add(spiral);
    var head = mk(G.plane, rayMat(o.color, 0xffffff));
    head.scale.set(r * 7, r * 7, 1);
    g.add(head);
    var tip = mk(G.plane, rayMat(o.color, 0xffffff));
    tip.scale.set(r * 9, r * 9, 1);
    tip.position.z = len;
    g.add(tip);
    return add(g, o.life || 1.4, function (e, k, dt) {
      var p = get();
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = p.yaw;
      var inn = Math.min(1, e.t / 0.1);
      var out = Math.max(0, 1 - Math.max(0, k - 0.86) / 0.14);
      var w = inn * out * (1 + Math.sin(e.t * 46) * 0.09);
      inner.scale.set(w, 1, w);
      [a, spiral].forEach(function (m, i) {
        m.material.uniforms.uT.value += dt * (i ? 9 : 6);
        m.material.uniforms.uA.value = out * (i ? 0.55 : 1);
      });
      if (o.rainbow) {
        a.material.uniforms.uC.value.setHSL((e.t * 0.9) % 1, 1, 0.55);
        spiral.material.uniforms.uC.value.setHSL((e.t * 0.9 + 0.4) % 1, 1, 0.55);
      }
      core.material.opacity = 0.95 * out;
      [head, tip].forEach(function (m, i) {
        m.material.uniforms.uRot.value += dt * (i ? -3 : 2);
        m.material.uniforms.uA.value = out;
      });
    });
  };

  /** Lichtstrahlen-Stern (immer zur Kamera) */
  var FS_RAY =
    "varying vec2 vUv; uniform vec3 uC; uniform vec3 uCore; uniform float uA; uniform float uN;\n" +
    "void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); float a=atan(p.y,p.x);" +
    "float ray=pow(0.5+0.5*sin(a*uN+sin(a*3.0)*2.0),6.0)*0.8+pow(0.5+0.5*sin(a*(uN*0.5+1.0)+1.7),10.0);" +
    "float g=exp(-r*5.2)*1.7+ray*exp(-r*3.2)*0.8; g*=1.0-smoothstep(0.72,1.0,r);" +
    "gl_FragColor=vec4(mix(uC,uCore,clamp(exp(-r*7.0)*1.6,0.0,1.0))*1.8,clamp(g*uA,0.0,1.0));" +
    OUT;
  function rayMat(c, core, n) {
    var m = smat(VS_BILL, FS_RAY, { uC: { value: col(c) }, uCore: { value: col(core === undefined ? 0xffffff : core) }, uA: { value: 1 }, uN: { value: n || 12 }, uRot: { value: Math.random() * 6 } });
    return m;
  }
  Vx.rayMat = rayMat;
  Vx.flare = function (x, y, z, size, o) {
    if (!init()) return null;
    o = o || {};
    var m = mk(G.plane, rayMat(o.color, o.core, o.n));
    if (o.front) m.material.depthTest = false;
    m.position.set(x, y, z);
    return add(m, o.life || 0.3, function (e, k, dt) {
      var s = o.hold ? Math.min(1, e.t * 6) : 0.55 + 0.6 * (1 - Math.pow(1 - k, 3));
      m.scale.set(size * s, size * s, 1);
      m.material.uniforms.uA.value = (o.op || 1) * (o.hold ? Math.min(1, (1 - k) * 5) : 1 - k * k);
      m.material.uniforms.uRot.value += dt * (o.spin === undefined ? 1.4 : o.spin);
      if (o.follow) o.follow(m, e);
    });
  };

  /** Schockwelle am Boden + Risse */
  var FS_SHOCK =
    "varying vec2 vUv; uniform vec3 uC; uniform float uK; uniform float uS;\n" +
    "void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); float a=atan(p.y,p.x); float n=vn2(vec2(a*6.0+uS,uK*5.0));" +
    "float w=0.16*(1.0-uK)+0.015; float d=0.9-r-n*0.05; float ring=smoothstep(0.0,0.02,d)*(1.0-smoothstep(w*0.3,w*2.4,d));" +
    "float in2=(1.0-smoothstep(0.0,0.9,r))*0.22*(1.0-uK);" +
    "gl_FragColor=vec4(mix(uC,vec3(1.0),smoothstep(0.03,0.0,abs(d-0.02))*0.7)*1.9,(ring+in2)*(1.0-uK*uK));" +
    OUT;
  Vx.shock = function (x, z, r, color, life, y) {
    if (!init()) return null;
    var m = mk(G.plane, smat(VS_UV, FS_SHOCK, { uC: { value: col(color) }, uK: { value: 0 }, uS: { value: Math.random() * 9 } }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y === undefined ? 0.16 : y, z);
    return add(m, life || 0.6, function (e, k) {
      var s = (0.12 + 0.88 * (1 - Math.pow(1 - k, 3))) * r * 2.2;
      m.scale.set(s, s, 1);
      m.material.uniforms.uK.value = k;
    });
  };
  var FS_CRACK =
    "varying vec2 vUv; uniform vec3 uC; uniform float uK; uniform float uS; uniform float uG;\n" +
    "void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); p+=vec2(vn2(p*5.0+uS)-0.5,vn2(p*5.0+uS+9.0)-0.5)*0.22; float a=atan(p.y,p.x);" +
    "float best=1.0; for(int i=0;i<9;i++){ float fi=float(i); float aa=fi*0.698+h21(vec2(fi,uS))*0.6-3.14159; float L=0.55+0.45*h21(vec2(uS,fi)); float d=abs(sin((a-aa)*0.5))*2.0*r; float w=0.055*(1.0-r/L); if(r<L&&cos(a-aa)>0.0) best=min(best,d/max(0.004,w)); }" +
    "float rim=abs(r-0.34-vn2(p*7.0+uS)*0.06)/0.018; best=min(best,rim+0.25);" +
    "float show=smoothstep(uG+0.02,uG-0.12,r); float cr=(1.0-smoothstep(0.55,1.1,best))*show; float gl=(1.0-smoothstep(0.0,3.4,best))*show;" +
    "float fade=1.0-smoothstep(0.55,1.0,uK); float hot=1.0-smoothstep(0.05,0.6,uK);" +
    "vec3 c=mix(vec3(0.02,0.015,0.01),uC*2.4,hot); float a2=cr*fade; c=mix(uC*1.6*hot,c,step(0.4,cr)); a2=max(a2,gl*hot*0.55*fade);" +
    "gl_FragColor=vec4(c,a2);" +
    OUT;
  Vx.crack = function (x, z, r, color, life, y) {
    if (!init()) return null;
    var m = mk(G.plane, smat(VS_UV, FS_CRACK, { uC: { value: col(color) }, uK: { value: 0 }, uS: { value: Math.random() * 40 }, uG: { value: 0 } }, false));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y === undefined ? 0.14 : y, z);
    m.scale.set(r * 2, r * 2, 1);
    m.renderOrder = 4;
    return add(m, life || 2.4, function (e, k) {
      m.material.uniforms.uK.value = k;
      m.material.uniforms.uG.value = Math.min(1.2, e.t * 6);
    });
  };

  /** Flammen-Aura um eine Figur; get() -> {x,y,z} */
  Vx.aura = function (get, color, o) {
    if (!init()) return null;
    o = o || {};
    var g = new THREE.Group();
    var h = o.h || 8.5;
    var r = o.r || 2.4;
    var a = mk(G.flare, colMat(color, o.color2 === undefined ? color : o.color2, 5, 0.42, 1.5));
    a.scale.set(r, h, r);
    a.position.y = h / 2 - 0.4;
    var b = mk(G.flare, colMat(o.color2 === undefined ? color : o.color2, color, 7, 0.45, 2));
    b.scale.set(r * 1.5, h * 0.7, r * 1.5);
    b.position.y = h * 0.35 - 0.4;
    g.add(a);
    g.add(b);
    var acc = 0;
    return add(g, o.life === undefined ? 1.2 : o.life, function (e, k, dt) {
      var p = get();
      if (!p) {
        e.dead = true;
        return;
      }
      g.position.set(p.x, p.y, p.z);
      var out = e.life > 0 ? Math.min(1, (1 - k) * 4) : e.fadeK === undefined ? 1 : e.fadeK;
      var inn = Math.min(1, e.t * 6);
      a.material.uniforms.uT.value += dt * 3.4;
      b.material.uniforms.uT.value += dt * 2.6;
      a.material.uniforms.uA.value = 0.42 * inn * out * (o.op || 1);
      b.material.uniforms.uA.value = 0.3 * inn * out * (o.op || 1);
      g.rotation.y += dt * 2;
      acc += dt;
      if (acc > 0.05) {
        acc = 0;
        var an = Math.random() * 6.28;
        sparks(p.x + Math.cos(an) * r, p.y + 0.4, p.z + Math.sin(an) * r, 1, [color, 0xffffff], { speed: 0.6, up: 9, life: 0.7, size: 0.34, gravity: -5, spread: 0.3 });
      }
    });
  };

  /** Nachbild einer Figur */
  Vx.ghost = function (model, color, life, op) {
    if (!init() || !model || q() < 1) return null;
    var g = new THREE.Group();
    var mat = glow(color, op || 0.5, 1.3);
    mat.side = THREE.FrontSide;
    model.updateMatrixWorld(true);
    var n = 0;
    model.traverse(function (c) {
      if (!c.isMesh || !c.visible || n > 14 || c.isInstancedMesh || c.userData.noGhost) return;
      n++;
      var m = c.isSkinnedMesh ? IM.Models.frozen(c, mat) : new THREE.Mesh(c.geometry, mat);
      m.userData.ghost = true;
      m.matrixAutoUpdate = false;
      m.matrix.copy(c.matrixWorld);
      g.add(m);
    });
    if (!n) {
      mat.dispose();
      return null;
    }
    // Geometrie gehört der Figur: nur das Material wegräumen
    g.userData.unten = true;
    X.scene.add(g);
    var e = add(null, life || 0.35, function (ee, k) {
      mat.opacity = (op || 0.5) * (1 - k);
    });
    e.end = function () {
      X.scene.remove(g);
      g.children.forEach(function (o) {
        if (o.skeleton) o.skeleton.dispose();
      });
      mat.dispose();
    };
    return e;
  };

  /** dunkle Kuppel */
  var VS_DOME = "varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }";
  var FS_DOME =
    "varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uT; uniform float uA; uniform vec3 uC; uniform vec3 uD;\n" +
    "void main(){ float f=pow(1.0-abs(dot(vN,vV)),2.0); float an=atan(vP.z,vP.x); float s=vn3(vec3(vP.x*2.0+sin(uT),vP.y*3.0-uT*0.8,vP.z*2.0))*0.6+vn3(vP*6.0+uT*0.7)*0.4;" +
    "vec3 c=mix(uD,uC*1.8,smoothstep(0.52,0.8,s)*0.7+f*0.9); float a=(0.62+0.3*s+f*0.3)*uA; gl_FragColor=vec4(c,clamp(a,0.0,1.0));" +
    OUT;
  Vx.dome = function (x, z, r, o) {
    if (!init()) return null;
    o = o || {};
    var m = mk(G.sphere, smat(VS_DOME, FS_DOME, { uT: { value: 0 }, uA: { value: 0 }, uC: { value: col(o.color) }, uD: { value: col(o.dark === undefined ? 0x05010c : o.dark) } }, false));
    m.position.set(x, 0, z);
    m.renderOrder = 5;
    return add(m, o.life || 1.4, function (e, k, dt) {
      m.material.uniforms.uT.value += dt * 1.6;
      var s = Math.min(1, e.t / 0.22);
      m.scale.setScalar(Math.max(0.01, r * (1 - Math.pow(1 - s, 3))) * (k > 0.88 ? 1 + (k - 0.88) * 3 : 1));
      m.material.uniforms.uA.value = (o.op || 1) * Math.min(1, (1 - k) * 8);
    });
  };

  /** Blitz mit Verästelung; von (x,y0) nach (x,0,z) */
  Vx.bolt = function (x0, y0, z0, x1, y1, z1, o) {
    if (!init()) return null;
    o = o || {};
    var g = new THREE.Group();
    var mo = glow(o.color === undefined ? 0xffe24a : o.color, 0.95, 2.4);
    var mc = glow(0xffffff, 1, 2);
    var a = new THREE.Vector3();
    var b = new THREE.Vector3();
    function seg(ax, ay, az, bx, by, bz, w) {
      a.set(ax, ay, az);
      b.set(bx, by, bz);
      var L = a.distanceTo(b);
      var m1 = new THREE.Mesh(G.box, mo);
      m1.position.copy(a).add(b).multiplyScalar(0.5);
      m1.scale.set(w, w, L * 1.04);
      m1.lookAt(b);
      g.add(m1);
      var m2 = new THREE.Mesh(G.box, mc);
      m2.position.copy(m1.position);
      m2.quaternion.copy(m1.quaternion);
      m2.scale.set(w * 0.4, w * 0.4, L * 1.04);
      g.add(m2);
    }
    function path(ax, ay, az, bx, by, bz, n, jit, w, depth) {
      var px = ax, py = ay, pz = az;
      for (var i = 1; i <= n; i++) {
        var k = i / n;
        var j = i === n ? 0 : jit;
        var nx = ax + (bx - ax) * k + (Math.random() - 0.5) * j;
        var ny = ay + (by - ay) * k + (Math.random() - 0.5) * j * 0.4;
        var nz = az + (bz - az) * k + (Math.random() - 0.5) * j;
        seg(px, py, pz, nx, ny, nz, w * (1 - k * 0.3));
        if (depth > 0 && Math.random() < 0.3) {
          var L = Math.abs(ay - by) * 0.22 + 2;
          path(nx, ny, nz, nx + (Math.random() - 0.5) * L * 1.8, ny - L * 0.8, nz + (Math.random() - 0.5) * L * 1.8, 3, jit * 0.5, w * 0.45, depth - 1);
        }
        px = nx;
        py = ny;
        pz = nz;
      }
    }
    var len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    path(x0, y0, z0, x1, y1, z1, Math.max(4, Math.min(13, Math.round(len / 4))), o.jit || len * 0.11, o.w || 0.6, q() >= 1 ? 1 : 0);
    g.userData.unten = true;
    X.scene.add(g);
    var e = add(null, o.life || 0.34, function (ee, k) {
      g.visible = k < 0.22 || (k > 0.32 && k < 0.5) || (k > 0.6 && k < 0.78);
      mo.opacity = 0.95 * (1 - k * 0.6);
    });
    e.end = function () {
      X.scene.remove(g);
      mo.dispose();
      mc.dispose();
    };
    return e;
  };

  /** Gesteins-/Kristall-Brocken, die aus dem Boden stoßen */
  Vx.spikes = function (x, z, r, n, o) {
    if (!init()) return;
    o = o || {};
    var mat = solid(o.color === undefined ? 0x8a7a64 : o.color, { rough: o.rough === undefined ? 0.9 : o.rough, em: o.em || 0, ei: o.ei || 0, flat: true, op: o.op });
    var stone = !o.ice && !!G.stein.attributes.color;
    if (stone) {
      mat.vertexColors = true;
      mat.flatShading = false;
    }
    var g = new THREE.Group();
    var parts = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      var rr = r * (o.fill ? Math.sqrt(Math.random()) : 0.75 + Math.random() * 0.3);
      var m = new THREE.Mesh(o.ice ? G.cone : G.stein, mat);
      m.castShadow = true;
      var sc = (o.size || 1) * (0.6 + Math.random() * 0.8);
      m.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      m.rotation.set(Math.sin(a) * (o.lean === undefined ? 0.5 : o.lean), Math.random() * 6, -Math.cos(a) * (o.lean === undefined ? 0.5 : o.lean));
      g.add(m);
      parts.push({ m: m, s: sc, d: Math.random() * 0.12 + (rr / r) * 0.1 });
    }
    parts[0].m.userData.fxMat = true;
    g.position.set(x, o.y || 0, z);
    return add(g, o.life || 1.3, function (e, k) {
      parts.forEach(function (p) {
        var u = Math.max(0, Math.min(1, (e.t - p.d) / 0.09));
        var dn = Math.max(0, 1 - Math.max(0, k - 0.75) / 0.25);
        var h = o.ice ? 4.2 : 1.9;
        p.m.scale.set(p.s * (0.4 + 0.6 * u), Math.max(0.01, p.s * h * u * dn), p.s * (0.4 + 0.6 * u));
        p.m.position.y = o.ice ? (p.s * h * u * dn) / 2 - 0.2 : -0.3 + 0.5 * u * dn;
      });
    });
  };

  /** Brocken fliegen hoch und fallen */
  Vx.debris = function (x, y, z, n, o) {
    if (!init()) return;
    o = o || {};
    if (q() < 2) n = Math.ceil(n * 0.5);
    var L = lump(o.color === undefined ? 0x8f7d66 : o.color, o);
    var g = new THREE.Group();
    var ps = [];
    for (var i = 0; i < n; i++) {
      var m = new THREE.Mesh(L.geo, L.mat);
      m.castShadow = true;
      var a = Math.random() * 6.28;
      var sp = (o.speed || 14) * (0.4 + Math.random() * 0.8);
      m.scale.setScalar((o.size || 0.6) * (0.5 + Math.random()));
      m.position.set(x, y, z);
      g.add(m);
      ps.push({ m: m, vx: Math.cos(a) * sp, vy: (o.up || 22) * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * sp, r: Math.random() * 10 - 5 });
    }
    if (ps[0]) ps[0].m.userData.fxMat = true;
    var floor = o.floor === undefined ? 0.2 : o.floor;
    return add(g, o.life || 1.6, function (e, k, dt) {
      ps.forEach(function (p) {
        p.vy -= 46 * dt;
        p.m.position.x += p.vx * dt;
        p.m.position.y += p.vy * dt;
        p.m.position.z += p.vz * dt;
        if (p.m.position.y < floor && p.vy < 0) {
          p.m.position.y = floor;
          p.vy *= -0.35;
          p.vx *= 0.55;
          p.vz *= 0.55;
        }
        p.m.rotation.x += p.r * dt;
        p.m.rotation.y += p.r * dt;
        if (k > 0.75) p.m.scale.multiplyScalar(Math.max(0.01, 1 - dt * 6));
      });
    });
  };

  /** große Explosion (alles zusammen) */
  Vx.explosion = function (x, y, z, r, color, o) {
    if (!init()) return;
    o = o || {};
    Vx.fireball(x, y, z, r, { color: color, hot: o.hot, dark: o.dark, life: o.life || 0.75, rise: r * 0.25 });
    if (q() >= 1) Vx.fireball(x + r * 0.35, y + r * 0.2, z - r * 0.2, r * 0.6, { color: color, hot: o.hot, dark: o.dark, life: (o.life || 0.75) * 1.25, rise: r * 0.5 });
    Vx.flare(x, y, z, r * 5, { color: color, life: 0.28 });
    if (!o.air) {
      Vx.shock(x, z, r * 1.7, color, 0.55, o.floor === undefined ? undefined : o.floor + 0.16);
      Vx.crack(x, z, r * 1.1, color, 2.6, o.floor === undefined ? undefined : o.floor + 0.14);
      Vx.debris(x, y, z, r > 5 ? 16 : 8, { speed: r * 2.4, up: 16 + r * 1.4, floor: o.floor === undefined ? 0.2 : o.floor + 0.2 });
    }
    sparks(x, y, z, r > 5 ? 50 : 26, [color, 0xffffff, 0xffd24a], { speed: r * 3.4, up: 12, life: 0.7 });
    shake(Math.min(1, 0.25 + r * 0.07));
    sfx(r > 7 ? "mega" : "boom");
  };

  /** Himmel verdunkeln (0..1). dur = Übergang in Sekunden */
  var darkNow = 0;
  var darkWant = 0;
  var darkSpeed = 6;
  Vx._dark = false;
  Vx.dark = function (v, dur) {
    darkWant = v;
    darkSpeed = dur ? 1 / dur : 1e6;
    Vx._dark = true;
  };
  Vx.darkness = function (dt) {
    if (darkNow !== darkWant) {
      var s = darkSpeed * dt;
      darkNow = darkNow < darkWant ? Math.min(darkWant, darkNow + s) : Math.max(darkWant, darkNow - s);
    }
    if (darkNow === 0 && darkWant === 0) Vx._dark = false;
    return darkNow;
  };

  // ------------------------------------------------------------------
  // Ultimate-Spektakel. p: { x, z, face, tx, tz, color, get(), y }
  // Zeitpunkte passen zu den Treffern in combat.js.
  // ------------------------------------------------------------------
  function pickaxe(scale) {
    var g = new THREE.Group();
    var gold = solid(0xffc21a, { metal: 0.9, rough: 0.22, em: 0xff9a00, ei: 0.55 });
    var wood = solid(0x6a3a18, { rough: 0.7 });
    var shaft = new THREE.Mesh(G.cyl, wood);
    shaft.userData.fxMat = true;
    shaft.scale.set(0.16, 5, 0.16);
    g.add(shaft);
    var first = true;
    for (var s = -1; s <= 1; s += 2) {
      for (var i = 0; i < 4; i++) {
        var b = new THREE.Mesh(G.box, gold);
        if (first) b.userData.fxMat = true;
        first = false;
        b.position.set(s * (0.35 + i * 0.52), 2.35 - i * i * 0.09, 0);
        b.rotation.z = -s * (0.08 + i * 0.17);
        b.scale.set(0.62, 0.5 - i * 0.1, 0.42 - i * 0.07);
        g.add(b);
      }
    }
    g.scale.setScalar(scale || 1);
    return g;
  }
  Vx.pickaxe = pickaxe;

  Vx.ULT = {
    // riesige goldene Spitzhacke kracht vom Himmel
    pick: function (p) {
      var g = pickaxe(3.6);
      var dirY = p.face;
      sfx("bigwhoosh");
      Vx.later(0.62, function () {
        var t = p.target ? p.target() : p;
        var gx = t.x;
        var gz = t.z;
        g.rotation.order = "YXZ";
        g.rotation.y = dirY + Math.PI / 2;
        add(g, 0.95, function (e, k) {
          var sw = Math.min(1, e.t / 0.26);
          var a = -1.9 + 2.75 * sw * sw;
          g.rotation.z = -a;
          var L = 7;
          g.position.set(gx - Math.sin(dirY) * (L - Math.sin(a) * 2), 6.5 + Math.cos(a) * 3.5, gz - Math.cos(dirY) * (L - Math.sin(a) * 2));
          if (k > 0.72) g.scale.setScalar(3.6 * Math.max(0.01, 1 - (k - 0.72) / 0.28));
        });
        Vx.slash(gx - Math.sin(dirY) * 5, 8, gz - Math.cos(dirY) * 5, { yaw: dirY, tilt: 1.57, r: 13, color: 0xffb400, dur: 0.42, width: 0.4 });
        Vx.later(0.25, function () {
          Vx.explosion(gx, 1.5, gz, 8.5, 0xffb020, { dark: 0x4a2a00 });
          Vx.column(gx, 0, gz, 4, 46, { color: 0xffc83a, core: 0xfff4c0, life: 0.8 });
          Vx.spikes(gx, gz, 8, 16, { color: 0xffc21a, rough: 0.25, em: 0x8a5000, ei: 0.7, size: 1.3, life: 1.8 });
          for (var i = 0; i < 6; i++) sparks(gx, 3, gz, 14, 0xffffff, { pool: "coin", speed: 13, up: 26, life: 1.8, size: 1.0, gravity: 34, spread: 5 });
          shake(1);
          sfx("coins");
        });
      });
    },
    // Meteor + Feuer-Nova
    fire: function (p) {
      var y0 = 74;
      var m = mk(G.ballLow, smat(VS_BALL, FS_BALL, { uT: { value: 0 }, uK: { value: 0.12 }, uAmp: { value: 0.45 }, uHot: { value: col(0xffe08a) }, uCol: { value: col(0xff5a14) }, uDark: { value: col(0x2a0c04) } }, false, THREE.FrontSide));
      sfx("bigwhoosh");
      add(m, 0.58, function (e, k, dt) {
        var kk = k * k;
        m.material.uniforms.uT.value += dt * 5;
        m.position.set(p.x + 34 * (1 - kk), 2 + y0 * (1 - kk), p.z - 24 * (1 - kk));
        m.scale.setScalar(5.6);
        sparks(m.position.x, m.position.y, m.position.z, 4, [0xff6a1a, 0xffd24a], { speed: 8, up: 4, life: 0.8, size: 1.2, gravity: -2, spread: 6 });
      });
      Vx.later(0.56, function () {
        Vx.explosion(p.x, 2, p.z, 12, 0xff5a14);
        Vx.column(p.x, 0, p.z, 5.5, 60, { color: 0xff5a14, core: 0xffe08a, life: 1.1 });
        for (var i = 0; i < 8; i++) {
          (function (a, d) {
            Vx.later(d, function () {
              Vx.column(p.x + Math.cos(a) * 9, 0, p.z + Math.sin(a) * 9, 1.5, 17, { color: 0xff7a1a, core: 0xffe08a, life: 0.6, flare: true });
            });
          })((i / 8) * 6.283, 0.06 + i * 0.025);
        }
        shake(1);
        sfx("fire");
      });
    },
    // Eiskristalle wachsen, Schneesturm-Trichter
    ice: function (p) {
      var c = p.target ? p.target() : p;
      sfx("ice");
      Vx.later(0.3, function () {
        Vx.shock(c.x, c.z, 14, 0xbff4ff, 0.8);
        Vx.spikes(c.x, c.z, 11, 18, { ice: true, color: 0xc8f4ff, rough: 0.06, em: 0x3a9ac8, ei: 0.55, size: 1.5, life: 3.2, lean: 0.35, op: 0.88 });
        Vx.spikes(c.x, c.z, 6, 8, { ice: true, color: 0xe4fbff, rough: 0.05, em: 0x4ab0e0, ei: 0.5, size: 0.8, life: 3.0, lean: 0.5, op: 0.85 });
        Vx.column(c.x, 0, c.z, 11, 24, { color: 0x9fe8ff, core: 0xffffff, life: 3.2, op: 0.42, speed: 1.4, soft: 0.3 });
        Vx.column(c.x, 0, c.z, 5, 34, { color: 0xffffff, core: 0xffffff, life: 3.0, op: 0.3, speed: 2, soft: 0.35 });
        Vx.flare(c.x, 6, c.z, 34, { color: 0x9fe8ff, life: 0.5 });
        shake(0.7);
        sfx("shatter");
        var acc = 0;
        add(null, 3.1, function (e, k, dt) {
          acc += dt;
          while (acc > 0.03) {
            acc -= 0.03;
            var a = Math.random() * 6.28;
            var r = 3 + Math.random() * 9;
            sparks(c.x + Math.cos(a) * r, 1 + Math.random() * 16, c.z + Math.sin(a) * r, 1, 0xffffff, { speed: 13, up: 1, life: 0.7, size: 0.42, gravity: 3 });
          }
        });
      });
    },
    // Riesenblitze + Donnerdrache aus Blitzen
    bolt: function (p) {
      var c = p.target ? p.target() : p;
      for (var i = 0; i < 7; i++) {
        (function (i) {
          Vx.later(0.1 + i * 0.27, function () {
            var a = i * 2.4;
            var r = i === 6 ? 0 : 5 + (i % 3) * 3;
            var x = c.x + Math.cos(a) * r;
            var z = c.z + Math.sin(a) * r;
            Vx.bolt(x + 9, 74, z - 6, x, 0, z, { color: 0xffe24a, w: i === 6 ? 2.2 : 1.0, life: i === 6 ? 0.55 : 0.36 });
            Vx.flare(x, 2, z, i === 6 ? 46 : 20, { color: 0xffe24a, life: 0.26 });
            Vx.shock(x, z, i === 6 ? 14 : 6, 0xffe24a, 0.5);
            Vx.crack(x, z, i === 6 ? 9 : 4, 0xffd23a, 2.4);
            sparks(x, 1, z, 26, [0xffe24a, 0xffffff], { speed: 18, up: 13, life: 0.5 });
            shake(i === 6 ? 1 : 0.5);
            sfx("thunder", i === 6 ? 1.2 : 0.8);
          });
        })(i);
      }
    },
    // Riesenbombe fällt, Atompilz (aus Comic-Rauch)
    dyn: function (p) {
      var c = { x: p.tx === undefined || p.tx === null ? p.x : p.tx, z: p.tz === undefined || p.tz === null ? p.z : p.tz };
      var g = new THREE.Group();
      var red = solid(0xd42222, { rough: 0.45 });
      for (var i = 0; i < 7; i++) {
        var a = (i / 6) * 6.283;
        var st = new THREE.Mesh(G.cyl, red);
        if (!i) st.userData.fxMat = true;
        st.scale.set(0.95, 6, 0.95);
        st.position.set(i === 6 ? 0 : Math.cos(a) * 1.9, 0, i === 6 ? 0 : Math.sin(a) * 1.9);
        st.castShadow = true;
        g.add(st);
      }
      var band = new THREE.Mesh(G.cyl, solid(0x202020, { rough: 0.5 }));
      band.userData.fxMat = true;
      band.scale.set(3.1, 1.1, 3.1);
      g.add(band);
      var fuse = mk(G.plane, rayMat(0xffb030, 0xffffff));
      fuse.scale.set(7, 7, 1);
      fuse.position.y = 4.4;
      g.add(fuse);
      sfx("bigwhoosh");
      add(g, 1.25, function (e, k, dt) {
        var f = Math.min(1, e.t / 0.75);
        g.position.set(c.x, 4 + 56 * (1 - f * f), c.z);
        g.rotation.set(0.25 * (1 - f) + Math.sin(e.t * 50) * 0.02 * f, e.t * 3 * (1 - f), 0);
        var pulse = f >= 1 ? 1 + Math.sin(e.t * 60) * 0.05 : 1;
        g.scale.setScalar(pulse);
        fuse.material.uniforms.uRot.value += dt * 9;
        if (f >= 1 && !e.hit) {
          e.hit = true;
          shake(0.5);
          Vx.shock(c.x, c.z, 8, 0xd8c8a8, 0.4);
          sfx("heavy");
        }
      });
      Vx.later(1.24, function () {
        Vx.explosion(c.x, 3, c.z, 12, 0xff7a1a);
        Vx.column(c.x, 0, c.z, 5, 30, { color: 0xff8a2a, core: 0xffe0a0, life: 1.6 });
        for (var j = 0; j < 7; j++) {
          (function (j) {
            Vx.later(0.12 + j * 0.05, function () {
              var a = j * 0.9;
              Vx.fireball(c.x + Math.cos(a) * 6, 20 + Math.random() * 4, c.z + Math.sin(a) * 6, 7, { color: 0xff6a1a, dark: 0x2a1c14, life: 1.7, rise: 9 });
            });
          })(j);
        }
        Vx.fireball(c.x, 13, c.z, 6, { color: 0xffa030, life: 1.4, rise: 14 });
        shake(1);
      });
    },
    // Riesenkristall lädt, dann Regenbogen-Strahl
    crystal: function (p) {
      var g = new THREE.Group();
      var mat = solid(0xd86bff, { rough: 0.05, metal: 0.1, em: 0xa030ff, ei: 0.9, op: 0.9, flat: true });
      for (var i = 0; i < 6; i++) {
        var m = new THREE.Mesh(G.octa, mat);
        if (!i) m.userData.fxMat = true;
        g.add(m);
      }
      sfx("charge");
      add(g, 2.2, function (e, k) {
        var s = p.get ? p.get() : p;
        var f = s.face === undefined ? p.face : s.face;
        g.position.set(s.x - Math.sin(f) * 1.5, 7.5, s.z - Math.cos(f) * 1.5);
        g.rotation.y = f;
        var gr = Math.min(1, e.t / 0.3) * Math.min(1, (1 - k) * 6);
        g.children.forEach(function (m, i) {
          var a = (i / 6) * 6.283 + e.t * 2.4;
          m.position.set(Math.cos(a) * 5.2 * gr, Math.sin(a) * 5.2 * gr, 0);
          m.scale.set(0.7 * gr + 0.01, 2.1 * gr + 0.01, 0.7 * gr + 0.01);
          m.rotation.z = a - Math.PI / 2;
        });
      });
      Vx.later(0.34, function () {
        Vx.beam(
          function () {
            var s = p.get ? p.get() : p;
            var f = s.face === undefined ? p.face : s.face;
            return { x: s.x + Math.sin(f) * 1.6, y: (s.y || 0) + 3.4, z: s.z + Math.cos(f) * 1.6, yaw: f };
          },
          p.len || 30,
          2.1,
          { color: 0xd86bff, rainbow: true, life: 1.42 }
        );
        shake(0.8);
        sfx("beam");
      });
    },
    // Schattenkuppel mit Augen und Klingen
    shadow: function (p) {
      var c = p.target ? p.target() : p;
      sfx("dark");
      Vx.dark(1, 0.15);
      Vx.dome(c.x, c.z, 15, { color: 0x9a3aff, life: 1.25, op: 0.8 });
      for (var i = 0; i < 7; i++) {
        (function (i) {
          Vx.later(0.08 + i * 0.05, function () {
            var a = (i / 7) * 6.283;
            eye(c.x + Math.cos(a) * 12, 5 + (i % 3) * 3, c.z + Math.sin(a) * 12, c, 1.6 + (i % 2));
          });
        })(i);
      }
      for (var j = 0; j < 9; j++) {
        (function (j) {
          Vx.later(0.18 + j * 0.09, function () {
            var t = p.target ? p.target() : c;
            Vx.slash(t.x, (t.y || 0) + 3, t.z, { yaw: Math.random() * 6.28, tilt: Math.random() * 3.14, r: 7 + Math.random() * 3, color: j % 2 ? 0xb45aff : 0xff3a6a, dur: 0.24, dir: j % 2 ? -1 : 1, width: 0.24 });
            sfx("slash", 0.7);
          });
        })(j);
      }
      Vx.later(1.1, function () {
        var t = p.target ? p.target() : c;
        Vx.explosion(t.x, 3, t.z, 9, 0x9a3aff, { hot: 0xf0c0ff, dark: 0x0a0014 });
        Vx.column(t.x, 0, t.z, 4, 44, { color: 0x9a3aff, core: 0xff9af0, life: 0.8 });
        Vx.dark(0, 0.5);
      });
    },
  };
  function eye(x, y, z, c, s) {
    var g = new THREE.Group();
    var w = mk(G.sphere, glow(0xff2a4a, 0.95, 2));
    w.scale.set(1.2, 0.62, 0.3);
    var pu = mk(G.sphere, solid(0x050008, { rough: 1 }));
    pu.scale.set(0.2, 0.56, 0.2);
    pu.position.z = 0.2;
    g.add(w);
    g.add(pu);
    g.position.set(x, y, z);
    g.lookAt(c.x, y - 2, c.z);
    add(g, 1.05, function (e, k) {
      var o = Math.min(1, e.t * 9) * Math.min(1, (1 - k) * 9);
      g.scale.set(s, Math.max(0.02, s * o), s);
    });
  }

  /** Ultimate starten */
  Vx.ultimate = function (powerId, p) {
    if (!init()) return;
    var f = Vx.ULT[powerId] || Vx.ULT.pick;
    f(p);
  };

  /** Feuerwerk */
  Vx.firework = function (x, y, z, color) {
    if (!init()) return;
    var cols = [0xffd24a, 0xff4fa8, 0x4fd8ff, 0x7aff7a, 0xb06bff, 0xff7a3a];
    var c = color || cols[Math.floor(Math.random() * cols.length)];
    Vx.flare(x, y, z, 16, { color: c, life: 0.5 });
    for (var i = 0; i < 3; i++) sparks(x, y, z, 16, [c, 0xffffff], { speed: 9 + i * 7, up: 5 + i * 5, life: 1.3, size: 0.7, gravity: 9 });
    sfx("boom", 0.25);
  };
})(typeof window !== "undefined" ? window : globalThis);
