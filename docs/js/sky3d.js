/*
  sky3d.js - Tag & Nacht und Wetter
  =================================
  Alles läuft nach der Uhr: Alle Spieler sehen zur gleichen Zeit denselben
  Himmel. Ein Tag dauert 12 Minuten, das Wetter wechselt alle 5 Minuten.
  Jedes Wetter bringt einen kleinen Geld-Bonus.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Sk = {};
  IM.Sky = Sk;

  var DAY = 720; // Sekunden für Tag + Nacht
  var SLOT = 300; // Sekunden pro Wetter
  var FADE = 9;
  var KINDS = [
    { Id: "clear", Name: "Schön", Icon: "☀️", W: 40, Bonus: 0 },
    { Id: "rain", Name: "Regen", Icon: "🌧️", W: 16, Bonus: 0.15, Say: "Es regnet! Das Wasserrad hilft mit: +15 % Geld" },
    { Id: "storm", Name: "Gewitter", Icon: "⛈️", W: 8, Bonus: 0.3, Say: "Gewitter! Blitze laden die Maschinen auf: +30 % Geld" },
    { Id: "snow", Name: "Schnee", Icon: "❄️", W: 13, Bonus: 0.2, Say: "Es schneit! Alles rutscht schneller: +20 % Geld" },
    { Id: "petals", Name: "Blütenregen", Icon: "🌸", W: 13, Bonus: 0.1, Say: "Blütenregen! Alle haben gute Laune: +10 % Geld" },
    { Id: "fog", Name: "Nebel", Icon: "🌫️", W: 10, Bonus: 0.1, Say: "Nebel zieht auf … +10 % Geld" },
  ];
  var BOW = { Id: "bow", Name: "Regenbogen", Icon: "🌈", Bonus: 0.5, Say: "Ein Regenbogen! Ganz kurz +50 % Geld" };
  var AURORA = { Id: "aurora", Name: "Polarlicht", Icon: "🌌", Bonus: 0.4, Say: "Polarlicht am Himmel! +40 % Geld" };
  Sk.KINDS = KINDS.concat([BOW, AURORA]);
  function kind(id) {
    for (var i = 0; i < Sk.KINDS.length; i++) if (Sk.KINDS[i].Id === id) return Sk.KINDS[i];
    return KINDS[0];
  }

  Sk.time = null; // Admin: feste Tageszeit 0..1 (nur für sich)
  Sk.weather = null; // Admin: festes Wetter

  function now() {
    return Date.now() / 1000;
  }
  function rnd(slot, k) {
    var x = Math.sin((slot % 100003) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function smooth(a, b, v) {
    v = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return v * v * (3 - 2 * v);
  }
  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  // ------------------------------------------------------------------
  // Uhrzeit und Wetter (gleich für alle)
  // ------------------------------------------------------------------
  // Wer ganz neu ist, startet an einem schönen Morgen. Nach zehn Minuten läuft
  // die Uhr im Zeitraffer weiter, bis sie wieder zu der von allen anderen passt.
  var NEW = 600;
  var fresh = null; // { t0, p, at }
  var freshDone = false;
  function freshPhase() {
    if (freshDone) return null;
    var d = IM.Game && IM.Game.data;
    if (!d) return null;
    var lv = d.PlayerLevel || 1;
    if (!fresh) {
      if (d.Rebirths > 0 || lv > 2) {
        freshDone = !!(IM.UI && IM.UI.started); // erst nach der Anmeldung steht fest, wer spielt
        return null;
      }
      fresh = { t0: now(), p: 0.1, at: now() };
    }
    if (d.Rebirths > 0 || lv > 20) {
      freshDone = !!(IM.UI && IM.UI.started);
      return null;
    }
    var t = now();
    var dt = Math.max(0, Math.min(1, t - fresh.at));
    fresh.at = t;
    var real = (t % DAY) / DAY;
    if (t - fresh.t0 < NEW) fresh.p = Math.min(0.55, fresh.p + (dt / DAY) * 0.55);
    else {
      var gap = (real - fresh.p + 1) % 1;
      if (gap < 0.02 || gap > 0.98) {
        freshDone = true;
        return null;
      }
      fresh.p = (fresh.p + (dt / DAY) * 7) % 1;
    }
    return fresh.p;
  }
  function phase() {
    if (Sk.time !== null) return Sk.time;
    var f = freshPhase();
    if (f === null) f = (now() % DAY) / DAY;
    return IM.Silvester ? IM.Silvester.phase(f) : f;
  }
  function nightOf(p) {
    return smooth(0.6, 0.68, p) * (1 - smooth(0.95, 1.0, p));
  }
  function bump(p, c, w) {
    var d = Math.abs(p - c);
    d = Math.min(d, 1 - d);
    return Math.max(0, 1 - smooth(0, w, d));
  }
  function duskOf(p) {
    return Math.max(bump(p, 0.595, 0.09), bump(p, 0.995, 0.055));
  }
  function slotKind(slot) {
    // nach einem besonderen Wetter kommt immer erst schönes Wetter
    var x = rnd(slot, 1) * 100;
    for (var i = 0; i < KINDS.length; i++) {
      x -= KINDS[i].W;
      if (x < 0) return KINDS[i].Id;
    }
    return "clear";
  }
  function natural() {
    var t = now();
    var slot = Math.floor(t / SLOT);
    var id = slotKind(slot);
    var into = t - slot * SLOT;
    var before = slotKind(slot - 1);
    if ((before === "rain" || before === "storm") && id !== "rain" && id !== "storm" && into < 75 && nightOf(phase()) < 0.2) return "bow";
    // im Winterzauber schneit es, statt zu regnen
    if (IM.Winter && IM.Winter.on() && (id === "rain" || id === "petals")) return "snow";
    if (id === "clear" && nightOf(phase()) > 0.6 && rnd(slot, 2) < 0.7) return "aurora";
    return id;
  }
  /** am Strand und beim Vulkan schneit es nie */
  function warm() {
    var z = IM.Zones && IM.Zones.cur;
    return !!z && (z.id === "kueste" || z.id === "vulkan");
  }
  var wasWarm = false;
  /** Id des Wetters, das gerade gilt */
  Sk.current = function () {
    if (Sk.weather) return Sk.weather;
    if (fresh && !freshDone && now() - fresh.t0 < NEW) return "clear";
    var id = natural();
    return id === "snow" && warm() ? "clear" : id;
  };
  Sk.isNight = function () {
    return nightOf(phase()) > 0.5;
  };
  Sk.phase = phase;
  /** Geld-Faktor durch das Wetter */
  Sk.mult = function () {
    // Admin-Wetter ist nur Deko, damit alle gleich viel verdienen
    return 1 + kind(natural()).Bonus;
  };
  Sk.chip = function () {
    var id = Sk.current();
    var k = kind(id);
    if (!k.Bonus) return null;
    return k.Icon + " " + k.Name + " +" + Math.round(k.Bonus * 100) + " %";
  };

  // ------------------------------------------------------------------
  // Umgebungslicht aller Materialien auf einmal regeln
  // ------------------------------------------------------------------
  Sk.env = 1;
  function patchEnv(T) {
    var P = T.MeshStandardMaterial.prototype;
    if (Object.getOwnPropertyDescriptor(P, "envMapIntensity")) return;
    Object.defineProperty(P, "envMapIntensity", {
      configurable: true,
      get: function () {
        return (this._emi === undefined ? 1 : this._emi) * Sk.env;
      },
      set: function (v) {
        this._emi = v;
      },
    });
    var copy = P.copy;
    P.copy = function (s) {
      copy.call(this, s);
      if (s._emi !== undefined) this._emi = s._emi;
      return this;
    };
  }
  Sk.patchEnv = patchEnv;

  // Schnee und Nässe auf dem Boden: diese Werte lesen Gelände, Pflanzen, Welt
  Sk.uSnow = { value: 0 };
  Sk.uWet = { value: 0 };
  Sk.uNight = { value: 0 };

  // ------------------------------------------------------------------
  // Himmel-Schader (ersetzt den einfachen aus scenery3d.js)
  // ------------------------------------------------------------------
  Sk.FRAG =
    "uniform sampler2D uNz; uniform vec3 uCl; uniform vec3 uSh; uniform float uCov; uniform float uCl1; uniform vec3 uSun; uniform vec3 uMoon; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGround; uniform vec3 uGlow; uniform float uDim; uniform float uStar; uniform float uSunOn; uniform float uMoonOn; uniform float uBow; uniform float uAur; uniform float uT; varying vec3 vDir;\n" +
    "float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.23,0.37)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }\n" +
    "float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }\n" +
    // Wolkendichte an einem Punkt der Wolkendecke
    "float cld(vec2 p){ float a=texture2D(uNz,p*0.055+vec2(uT*0.00045,uT*0.0002)).r; float b=texture2D(uNz,p*0.075+vec2(0.31+uT*0.0006,0.7)).g; float c=texture2D(uNz,p*0.13+vec2(uT*0.0011,0.2)).b; float e=texture2D(uNz,p*0.31+vec2(0.6,uT*0.0014)).b; float f=texture2D(uNz,p*0.72+0.4).b; return a*0.46+b*0.26+c*0.15+e*0.085+f*0.045; }\n" +
    "vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.0,0.6667,0.3333))*6.0-3.0)-1.0,0.0,1.0); }\n" +
    "void main(){ vec3 d=normalize(vDir); float h=d.y;\n" +
    "vec3 c=mix(uHor,uMid,smoothstep(0.0,0.22,h)); c=mix(c,uTop,smoothstep(0.18,0.85,h)); c=mix(c,uGround,smoothstep(0.0,-0.12,h));\n" +
    "float s=max(dot(d,uSun),0.0);\n" +
    // Abendrot rund um die Sonne
    "c+=uGlow*(pow(s,3.0)*0.55*(1.0-smoothstep(0.0,0.5,h))+pow(s,6.0)*0.5);\n" +
    "c+=vec3(1.0,0.9,0.72)*pow(s,90.0)*0.9*uSunOn; c+=vec3(9.0,8.2,7.0)*smoothstep(0.99935,0.99965,s)*uSunOn;\n" +
    "if(uStar>0.01&&h>-0.02){\n" +
    "float up=smoothstep(-0.02,0.22,h);\n" +
    // Milchstraße
    "float band=exp(-pow(dot(d,normalize(vec3(0.55,0.32,-0.77)))*3.2,2.0)); float mw=n3(d*7.0)*0.6+n3(d*19.0)*0.4;\n" +
    "c+=vec3(0.20,0.22,0.42)*band*smoothstep(0.35,0.85,mw)*0.55*uStar*up;\n" +
    // Sterne in drei Größen
    "for(int i=0;i<3;i++){ float k=i==0?95.0:(i==1?150.0:230.0); vec3 q=d*k; vec3 id=floor(q); float r=h31(id+float(i)*7.0); float lim=(i==0?0.9935:(i==1?0.988:0.983))-band*0.012;\n" +
    "if(r>lim){ vec3 o=vec3(h31(id+3.1),h31(id+5.7),h31(id+9.2))*0.5+0.25; float l=length(fract(q)-o); float tw=0.65+0.35*sin(uT*(1.5+r*40.0-39.0)+r*900.0); float b=smoothstep(i==0?0.30:0.36,0.0,l); vec3 sc=mix(vec3(0.7,0.82,1.0),vec3(1.0,0.86,0.66),h31(id+1.7)); c+=sc*b*b*tw*uStar*up*(i==0?2.6:(i==1?1.5:0.9)); } }\n" +
    "}\n" +
    // Mond mit Kratern
    "if(uMoonOn>0.01){ float m=dot(d,uMoon); c+=vec3(0.55,0.68,1.0)*(pow(max(m,0.0),420.0)*0.55+pow(max(m,0.0),40.0)*0.10)*uMoonOn;\n" +
    "float disc=smoothstep(0.99795,0.9982,m); if(disc>0.0){ vec3 mx=normalize(cross(vec3(0.0,1.0,0.0),uMoon)); vec3 my=cross(uMoon,mx); vec2 p=vec2(dot(d,mx),dot(d,my))/0.0605; float z=sqrt(max(0.0,1.0-dot(p,p))); vec3 n=vec3(p,z); float cr=n3(vec3(p*2.2,1.0))*0.6+n3(vec3(p*5.5,4.0))*0.3; float sh=0.55+0.45*clamp(dot(n,normalize(vec3(-0.5,0.4,0.8))),0.0,1.0); vec3 mc=mix(vec3(1.0,0.98,0.9),vec3(0.62,0.68,0.8),smoothstep(0.4,0.62,cr))*sh; c=mix(c,mc*2.3,disc*uMoonOn); } }\n" +
    // Wolken: beleuchtet von der Sonne, unten grauer, am Rand hell
    "if(uCl1>0.01&&h>0.012){ vec2 cp=d.xz/(h+0.16)*2.6; float th=0.60-uCov*0.34; float q=cld(cp); float a=smoothstep(th,th+0.13,q); if(a>0.002){ vec2 sd=normalize(uSun.xz+0.0001); float q2=cld(cp+sd*0.55); float q3=cld(cp+sd*1.3); float lit=clamp(0.5+(q-q2)*3.6+(q-q3)*1.6,0.0,1.0); float th2=smoothstep(th+0.02,th+0.24,q); vec3 cc=mix(uSh,uCl,lit*(1.0-th2*0.35)); cc+=uCl*pow(s,8.0)*(1.0-th2)*0.8*uSunOn; a*=smoothstep(0.012,0.11,h)*uCl1; c=mix(c,cc,a*0.94); } }\n" +
    // Regenbogen gegenüber der Sonne
    "if(uBow>0.01){ vec3 anti=normalize(vec3(-uSun.x,-0.16,-uSun.z)); float a=acos(clamp(dot(d,anti),-1.0,1.0)); float t=(a-0.66)/0.085; float m2=smoothstep(0.0,0.18,t)*smoothstep(1.0,0.82,t)*smoothstep(-0.02,0.1,h); c=mix(c,c*0.75+hue(0.78-t*0.78)*0.62,m2*uBow*0.85); float t2=(a-0.86)/0.11; float m3=smoothstep(0.0,0.3,t2)*smoothstep(1.0,0.7,t2)*smoothstep(0.0,0.1,h); c=mix(c,c*0.85+hue(t2*0.78)*0.35,m3*uBow*0.22); }\n" +
    // Polarlicht: Vorhänge, die sich langsam bewegen
    "if(uAur>0.01&&h>0.03){ vec2 u=d.xz/(h+0.32); vec3 au=vec3(0.0); for(int i=0;i<3;i++){ float f=float(i); float w=n3(vec3(u.x*1.1+f*3.7,u.y*0.6,uT*0.05+f*2.0))*2.2; float y=u.y*1.25+w+f*0.85; float l=abs(fract(y*0.42+0.5)-0.5)*2.0; float cur=pow(1.0-l,9.0); float ray=0.55+0.45*n3(vec3(u.x*9.0+w*5.0,f*4.0,uT*0.35)); au+=mix(vec3(0.12,1.0,0.55),vec3(0.62,0.28,1.0),clamp(h*1.5+f*0.18-0.1,0.0,1.0))*cur*ray*(0.95-f*0.2); } c+=au*uAur*smoothstep(0.03,0.16,h)*(1.0-smoothstep(0.75,1.0,h)*0.7)*1.9; }\n" +
    "c=mix(c,uHor*1.04,(1.0-smoothstep(0.0,0.06,abs(h)))*0.35);\n" +
    "gl_FragColor=vec4(c*uDim,1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}";

  // ------------------------------------------------------------------
  // Farben der Tageszeiten
  // ------------------------------------------------------------------
  var PAL = null;
  function palette(T) {
    function c(h) {
      return new T.Color(h);
    }
    PAL = {
      day: { top: c(0x2c68cc), mid: c(0x78b0ee), hor: c(0xdce6ea), gnd: c(0x9aa9a8), glow: c(0x000000), sun: c(0xffeccb), hemi: c(0xcbe0ff), soil: c(0x4c5a34), cloud: c(0xffffff) },
      dusk: { top: c(0x36407f), mid: c(0xc2748e), hor: c(0xffb070), gnd: c(0x8a6a66), glow: c(0xff7a2a), sun: c(0xff9a52), hemi: c(0xffc6a8), soil: c(0x5a4634), cloud: c(0xffc0a0) },
      night: { top: c(0x040819), mid: c(0x0d1a48), hor: c(0x2b4280), gnd: c(0x101a34), glow: c(0x000000), sun: c(0xa4c0ff), hemi: c(0x7a9af0), soil: c(0x1e2a4a), cloud: c(0x33406e) },
      gray: { top: c(0x7b8896), mid: c(0x97a4b0), hor: c(0xb4bfc8), gnd: c(0x8a949c), cloud: c(0x9aa3ae) },
    };
  }

  var X = null; // { T, scene, camera, Q, sun, hemi, sunOffset, sky, clouds }
  var o = { night: 0, dusk: 0, gray: 0, under: 0, flash: 0 };
  var w = { rain: 0, storm: 0, snow: 0, petals: 0, fog: 0, bow: 0, aurora: 0 };
  var out = { sun: 2.1, hemi: 0.6, exp: 0.95, dim: 1, sunVis: 1 };
  Sk.out = out;
  Sk.o = o;
  Sk.w = w;
  var tmp = {};

  Sk.init = function (api) {
    X = api;
    var T = X.T;
    palette(T);
    ["top", "mid", "hor", "gnd", "glow", "sun", "hemi", "soil", "cloud", "fog"].forEach(function (k) {
      tmp[k] = new T.Color();
    });
    var u = X.sky.material.uniforms;
    X.sky.material.fragmentShader = Sk.FRAG;
    u.uMoon = { value: new T.Vector3(0, 1, 0) };
    u.uGlow = { value: new T.Color(0) };
    ["uStar", "uMoonOn", "uBow", "uAur", "uT"].forEach(function (k) {
      u[k] = { value: 0 };
    });
    u.uSunOn = { value: 1 };
    u.uNz = { value: IM.Scenery.noiseTex() };
    u.uCl = { value: new T.Color(1, 1, 1) };
    u.uSh = { value: new T.Color(0.6, 0.65, 0.72) };
    u.uCov = { value: 0.3 };
    u.uCl1 = { value: X.Q >= 1 ? 1 : 0 };
    X.sky.material.needsUpdate = true;
    // zuletzt malen: hinter Bergen muss die Grafikkarte dann keinen Himmel rechnen
    X.sky.renderOrder = 5;
    buildDrops();
    buildLamps();
    buildFlies();
    buildShoot();
    if (X.Q >= 2) {
      X.lantern = new T.PointLight(0xffc68a, 0, 30, 1.5);
      X.lantern.userData.keep = true;
    X.scene.add(X.lantern);
    }
    apply(0, true);
  };

  // ------------------------------------------------------------------
  // Regen, Schnee, Blüten: rechnet komplett die Grafikkarte
  // ------------------------------------------------------------------
  var rain = null;
  var flakes = null;
  var rings = null;
  var WRAP = "vec3 wrapBox(vec3 p, vec3 c, vec3 b){ return c + mod(p - c + b * 0.5, b) - b * 0.5; }\n";
  function buildDrops() {
    var T = X.T;
    var n = [350, 900, 1700, 2600][X.Q];
    var pos = new Float32Array(n * 6);
    var end = new Float32Array(n * 2);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 64;
      var b = Math.random() * 44;
      var c = Math.random() * 64;
      pos.set([a, b, c, a, b, c], i * 6);
      end[i * 2 + 1] = 1;
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("aEnd", new T.BufferAttribute(end, 1));
    var m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: X.time, uC: { value: new T.Vector3() }, uA: { value: 0 }, uL: { value: 1 } },
      vertexShader: "attribute float aEnd; uniform float uT; uniform vec3 uC; varying float vA; varying float vY;\n" + WRAP + "void main(){ vec3 v=vec3(-7.0,-62.0,3.0); vec3 p=wrapBox(position+v*uT,uC,vec3(64.0,44.0,64.0)); p-=normalize(v)*aEnd*1.9; vY=p.y; vec4 mv=viewMatrix*vec4(p,1.0); vA=(1.0-aEnd)*smoothstep(1.0,5.0,-mv.z)*(1.0-smoothstep(22.0,34.0,-mv.z)); gl_Position=projectionMatrix*mv; }",
      fragmentShader: "uniform float uA; uniform float uL; varying float vA; varying float vY; void main(){ if(vY<0.0) discard; gl_FragColor=vec4(vec3(0.72,0.82,0.95)*uL,vA*uA*0.55); }",
    });
    rain = new T.LineSegments(g, m);
    rain.frustumCulled = false;
    rain.visible = false;
    rain.userData.keep = true;
    X.scene.add(rain);
    // Schneeflocken / Blütenblätter
    var n2 = [300, 800, 1500, 2300][X.Q];
    var p2 = new Float32Array(n2 * 3);
    var r2 = new Float32Array(n2);
    for (i = 0; i < n2; i++) {
      p2.set([Math.random() * 70, Math.random() * 40, Math.random() * 70], i * 3);
      r2[i] = Math.random();
    }
    var g2 = new T.BufferGeometry();
    g2.setAttribute("position", new T.BufferAttribute(p2, 3));
    g2.setAttribute("aR", new T.BufferAttribute(r2, 1));
    var m2 = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: X.time, uC: { value: new T.Vector3() }, uA: { value: 0 }, uL: { value: 1 }, uPet: { value: 0 }, uS: { value: 400 } },
      vertexShader:
        "attribute float aR; uniform float uT; uniform vec3 uC; uniform float uPet; uniform float uS; varying float vA; varying float vR; varying float vY;\n" +
        WRAP +
        "void main(){ float sp=mix(3.2,2.4,uPet)*(0.7+aR*0.7); vec3 q=position+vec3(-1.6*uT,-sp*uT,0.8*uT); vec3 p=wrapBox(q,uC,vec3(70.0,40.0,70.0)); p.x+=sin(uT*(0.8+aR)+aR*40.0)*0.9; p.z+=cos(uT*(0.6+aR*0.8)+aR*70.0)*0.9; vR=aR; vY=p.y; vec4 mv=viewMatrix*vec4(p,1.0); vA=smoothstep(1.0,4.0,-mv.z)*(1.0-smoothstep(24.0,37.0,-mv.z)); gl_PointSize=max(1.5,(mix(0.15,0.30,uPet)+aR*0.15)*uS/-mv.z); gl_Position=projectionMatrix*mv; }",
      fragmentShader:
        "uniform float uA; uniform float uL; uniform float uPet; uniform float uT; varying float vA; varying float vR; varying float vY;\n" +
        "void main(){ if(vY<0.0) discard; vec2 p=gl_PointCoord-0.5; float a; vec3 c; if(uPet>0.5){ float t=uT*(1.0+vR*2.0)+vR*50.0; float s=sin(t),k=cos(t); p=mat2(k,-s,s,k)*p; p.y*=1.0+1.6*abs(sin(t*1.3)); a=1.0-smoothstep(0.34,0.42,length(p*vec2(1.0,1.5)+vec2(0.0,p.x*p.x*1.2))); c=mix(vec3(1.0,0.50,0.70),vec3(1.0,0.80,0.90),vR); } else { a=1.0-smoothstep(0.12,0.5,length(p)); c=vec3(0.95,0.98,1.0); } if(a<0.02) discard; gl_FragColor=vec4(c*uL,a*vA*uA); }",
    });
    flakes = new T.Points(g2, m2);
    flakes.frustumCulled = false;
    flakes.visible = false;
    flakes.userData.keep = true;
    X.scene.add(flakes);
    // Regentropfen platzen am Boden: kleine Ringe
    if (X.Q < 1) return;
    var nr = [0, 90, 200, 320][X.Q];
    var q = new T.PlaneGeometry(1, 1);
    q.rotateX(-Math.PI / 2);
    var ig = new T.InstancedBufferGeometry();
    ig.index = q.index;
    ig.attributes.position = q.attributes.position;
    ig.attributes.uv = q.attributes.uv;
    var ofs = new Float32Array(nr * 4);
    for (i = 0; i < nr * 4; i++) ofs[i] = Math.random();
    ig.setAttribute("aO", new T.InstancedBufferAttribute(ofs, 4));
    ig.instanceCount = nr;
    var m3 = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { uT: X.time, uC: { value: new T.Vector3() }, uA: { value: 0 }, uL: { value: 1 } },
      vertexShader:
        "attribute vec4 aO; uniform float uT; uniform vec3 uC; varying vec2 vU; varying float vK; varying vec2 vW;\n" +
        "void main(){ float t=uT*1.7+aO.z*10.0; float k=fract(t); float n=floor(t); vec2 r=fract(vec2(aO.x,aO.y)+vec2(sin(n*12.9+aO.w*50.0),cos(n*7.3+aO.w*90.0))*0.5+0.5); vec2 b=vec2(56.0); vec2 c=uC.xz+mod(r*b-uC.xz+b*0.5,b)-b*0.5; float s=0.25+k*(0.9+aO.w*0.6); vec3 p=vec3(c.x+position.x*s,0.14,c.y+position.z*s); vU=uv-0.5; vK=k; vW=c; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }",
      fragmentShader:
        "uniform float uA; uniform float uL; varying vec2 vU; varying float vK; varying vec2 vW; void main(){ if(vW.x>-10.0&&vW.x<38.0&&vW.y>-40.0&&vW.y<-14.0) discard; float l=length(vU)*2.0; float a=smoothstep(0.62,0.82,l)*(1.0-smoothstep(0.86,1.0,l))*(1.0-vK); if(a<0.02) discard; gl_FragColor=vec4(vec3(0.85,0.92,1.0)*uL,a*uA*0.55); }",
    });
    rings = new T.Mesh(ig, m3);
    rings.frustumCulled = false;
    rings.visible = false;
    rings.userData.keep = true;
    X.scene.add(rings);
  }

  // ------------------------------------------------------------------
  // Laternen: Lichtkegel am Boden und Schein um die Lampe (nur nachts)
  // ------------------------------------------------------------------
  var pools = null;
  var halos = null;
  function buildLamps() {
    var T = X.T;
    var L = (X.lamps || []).slice();
    if (!L.length) return;
    var heads = [];
    L.forEach(function (l) {
      // jede Laterne hat links und rechts eine Lampe
      [-1.45, 1.45].forEach(function (d) {
        heads.push([l.x + Math.cos(l.ry) * d, 5.2, l.z - Math.sin(l.ry) * d]);
      });
    });
    var g = new T.CircleGeometry(1, 28);
    g.rotateX(-Math.PI / 2);
    var m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      uniforms: { uA: { value: 0 } },
      vertexShader: "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec2 vP; uniform float uA; void main(){ float r=length(vP); float k=1.0-r; gl_FragColor=vec4(vec3(1.0,0.62,0.25)*(k*k*0.75+pow(k,5.0)*0.5)*uA,1.0); }",
    });
    pools = new T.InstancedMesh(g, m, L.length);
    var M = new T.Matrix4();
    L.forEach(function (l, i) {
      M.makeScale(11, 1, 11);
      M.setPosition(l.x, 0.13, l.z);
      pools.setMatrixAt(i, M);
    });
    pools.frustumCulled = false;
    pools.visible = false;
    X.scene.add(pools);
    var hp = new Float32Array(heads.length * 3);
    heads.forEach(function (h, i) {
      hp.set(h, i * 3);
    });
    var hg = new T.BufferGeometry();
    hg.setAttribute("position", new T.BufferAttribute(hp, 3));
    halos = new T.Points(
      hg,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uA: { value: 0 }, uS: { value: 400 } },
        vertexShader: "uniform float uS; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); mv.z+=0.8; gl_PointSize=min(200.0,3.6*uS/-mv.z); gl_Position=projectionMatrix*mv; }",
        fragmentShader: "uniform float uA; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float k=max(0.0,1.0-r); gl_FragColor=vec4(vec3(1.0,0.66,0.30)*(k*k*k*0.75+pow(k,14.0)*1.3)*uA,1.0); }",
      })
    );
    halos.frustumCulled = false;
    halos.visible = false;
    X.scene.add(halos);
  }

  // ------------------------------------------------------------------
  // Glühwürmchen und Sternschnuppen
  // ------------------------------------------------------------------
  var flies = null;
  function buildFlies() {
    var T = X.T;
    var n = [50, 110, 200, 280][X.Q];
    var p = new Float32Array(n * 3);
    var r = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      p.set([Math.random() * 90, Math.random(), Math.random() * 90], i * 3);
      r[i] = Math.random();
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(p, 3));
    g.setAttribute("aR", new T.BufferAttribute(r, 1));
    flies = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uT: X.time, uC: { value: new T.Vector3() }, uA: { value: 0 }, uS: { value: 400 } },
        vertexShader:
          "attribute float aR; uniform float uT; uniform vec3 uC; uniform float uS; varying float vB; varying float vR; void main(){ vec2 b=vec2(90.0); vec2 q=uC.xz+mod(position.xz-uC.xz+b*0.5,b)-b*0.5; float t=uT*(0.25+aR*0.3)+aR*60.0; vec3 p=vec3(q.x+sin(t)*2.4+sin(t*2.7)*0.6,0.7+position.y*4.2+sin(t*1.9)*0.8,q.y+cos(t*1.2)*2.4); if(p.x>-11.0&&p.x<39.0&&p.z>-41.0&&p.z<-13.0) p.y=-500.0; vB=pow(0.5+0.5*sin(uT*(1.2+aR*1.6)+aR*90.0),3.0); vR=aR; vec4 mv=viewMatrix*vec4(p,1.0); vB*=1.0-smoothstep(32.0,45.0,-mv.z); gl_PointSize=clamp(0.62*uS/-mv.z,2.0,64.0); gl_Position=projectionMatrix*mv; }",
        fragmentShader: "uniform float uA; varying float vB; varying float vR; void main(){ float k=max(0.0,1.0-length(gl_PointCoord-0.5)*2.0); vec3 c=mix(vec3(0.75,1.0,0.25),vec3(1.0,0.85,0.3),vR); gl_FragColor=vec4((c*k*k*0.8+vec3(1.0)*pow(k,8.0)*1.6)*vB*uA*1.6,1.0); }",
      })
    );
    flies.frustumCulled = false;
    flies.visible = false;
    X.scene.add(flies);
  }
  var shoot = null;
  function buildShoot() {
    var T = X.T;
    var g = new T.PlaneGeometry(1, 1);
    g.translate(-0.5, 0, 0);
    var m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { uA: { value: 0 } },
      vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec2 vU; uniform float uA; void main(){ float y=1.0-abs(vU.y-0.5)*2.0; float k=pow(vU.x,2.5)*pow(y,2.0); float h=pow(max(0.0,1.0-length((vU-vec2(0.985,0.5))*vec2(26.0,2.0))),2.0); gl_FragColor=vec4((vec3(0.7,0.85,1.0)*k+vec3(1.0)*h*2.0)*uA*1.6,1.0); }",
    });
    shoot = { m: new T.Mesh(g, m), t: -1, at: 6, d: new T.Vector3(), v: new T.Vector3() };
    shoot.m.frustumCulled = false;
    shoot.m.visible = false;
    shoot.m.renderOrder = -8;
    shoot.m.userData.keep = true;
    X.scene.add(shoot.m);
  }
  function tickShoot(dt, cam) {
    var T = X.T;
    if (shoot.t < 0) {
      if (o.night < 0.8 || o.gray > 0.4) return;
      shoot.at -= dt;
      if (shoot.at > 0) return;
      shoot.at = w.aurora > 0.5 ? 4 + Math.random() * 7 : 9 + Math.random() * 16;
      shoot.t = 0;
      // immer ungefähr dort, wo die Kamera hinschaut
      cam.getWorldDirection(shoot.d);
      var a = Math.atan2(shoot.d.x, shoot.d.z) + (Math.random() - 0.5) * 1.1;
      shoot.d.set(Math.sin(a), 0.42 + Math.random() * 0.25, Math.cos(a)).normalize();
      var s = Math.random() < 0.5 ? 1 : -1;
      shoot.v.set(Math.cos(a) * s, -0.35 - Math.random() * 0.3, -Math.sin(a) * s).normalize();
      shoot.m.visible = true;
    }
    shoot.t += dt;
    var k = shoot.t / 0.95;
    if (k >= 1) {
      shoot.t = -1;
      shoot.m.visible = false;
      return;
    }
    var p = shoot.m.position;
    p.copy(cam.position).addScaledVector(shoot.d, 620).addScaledVector(shoot.v, (k - 0.4) * 420);
    var xA = shoot.v;
    var zA = new T.Vector3().copy(cam.position).sub(p).normalize();
    var yA = new T.Vector3().crossVectors(zA, xA).normalize();
    zA.crossVectors(xA, yA);
    shoot.m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xA, yA, zA));
    shoot.m.scale.set(170, 7, 1);
    shoot.m.material.uniforms.uA.value = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 1.2;
  }

  // ------------------------------------------------------------------
  // Blitz
  // ------------------------------------------------------------------
  var bolt = { at: 5, m: null, t: 0 };
  function strike() {
    var T = X.T;
    var cam = X.camera;
    var dir = new T.Vector3();
    cam.getWorldDirection(dir);
    var a = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 1.5;
    var R = 110 + Math.random() * 70;
    var x = cam.position.x + Math.sin(a) * R;
    var z = cam.position.z + Math.cos(a) * R;
    var pts = [];
    var y = 190;
    var px = x + (Math.random() - 0.5) * 40;
    var pz = z;
    var verts = [];
    function seg(ax, ay, bx, by, wd) {
      var cx = Math.cos(a) * wd;
      var cz = -Math.sin(a) * wd;
      verts.push(ax - cx, ay, pz - cz, ax + cx, ay, pz + cz, bx + cx * 0.8, by, pz + cz * 0.8, ax - cx, ay, pz - cz, bx + cx * 0.8, by, pz + cz * 0.8, bx - cx * 0.8, by, pz - cz * 0.8);
    }
    while (y > 0) {
      var ny = y - 9 - Math.random() * 13;
      var nx = px + (Math.random() - 0.5) * 20;
      seg(px, y, nx, ny, 1.5);
      pts.push([nx, ny]);
      if (Math.random() < 0.4) {
        // Seitenast
        var bx = nx;
        var by = ny;
        var s = Math.random() < 0.5 ? -1 : 1;
        for (var i = 0; i < 4; i++) {
          var cx = bx + s * (5 + Math.random() * 10);
          var cy = by - 5 - Math.random() * 8;
          seg(bx, by, cx, cy, 0.6);
          bx = cx;
          by = cy;
        }
      }
      px = nx;
      y = ny;
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    if (!bolt.m) {
      var mat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, fog: false, depthWrite: false, blending: T.AdditiveBlending });
      mat.color.setRGB(4, 4.6, 6.5);
      bolt.m = new T.Mesh(g, mat);
      bolt.m.frustumCulled = false;
      bolt.m.userData.keep = true;
    X.scene.add(bolt.m);
    } else {
      bolt.m.geometry.dispose();
      bolt.m.geometry = g;
    }
    bolt.m.visible = true;
    bolt.t = 0.34;
    o.flash = 1;
    if (IM.Audio && !quiet())
      root.setTimeout(function () {
        IM.Audio.sfx("donner", 0.9);
      }, 350 + R * 3);
  }
  Sk.strike = strike;

  function quiet() {
    return (IM.Cinema && IM.Cinema.active()) || root.document.hidden;
  }

  // ------------------------------------------------------------------
  // Alles zusammenrechnen
  // ------------------------------------------------------------------
  function L3(c, a, b, t) {
    c.r = mix(a.r, b.r, t);
    c.g = mix(a.g, b.g, t);
    c.b = mix(a.b, b.b, t);
    return c;
  }
  function apply(dt, snap) {
    var p = phase();
    var hold = Sk.hold && Sk.hold();
    if (hold !== null && hold !== undefined && hold !== false) p = hold;
    var k = snap ? 1 : 1 - Math.exp(-dt / (Sk.time !== null || Sk.weather ? 0.7 : 2.2));
    var id = hold ? "clear" : Sk.current();
    var night = nightOf(p);
    o.night += (night - o.night) * (hold || snap ? 1 : Math.min(1, dt * 2.5));
    o.dusk += (duskOf(p) - o.dusk) * (hold || snap ? 1 : Math.min(1, dt * 2.5));
    var tgt = { rain: id === "rain" ? 1 : id === "storm" ? 1 : 0, storm: id === "storm" ? 1 : 0, snow: id === "snow" ? 1 : 0, petals: id === "petals" ? 1 : 0, fog: id === "fog" ? 1 : 0, bow: id === "bow" ? 1 : 0, aurora: id === "aurora" ? 1 : 0 };
    Object.keys(w).forEach(function (n) {
      w[n] += (tgt[n] - w[n]) * (hold ? 1 : Math.min(1, k * 0.8));
      if (w[n] < 0.004 && !tgt[n]) w[n] = 0;
    });
    // Schnee bleibt liegen und taut langsam, Boden trocknet langsam
    var us = Sk.uSnow;
    var uw = Sk.uWet;
    var fast = snap || Sk.weather ? 0.35 : 1;
    us.value = Math.max(0, Math.min(1, us.value + (tgt.snow ? dt / (45 * fast) : -dt / (70 * fast))));
    var hot = warm() && !Sk.weather;
    var lie = IM.Winter && !hot ? IM.Winter.snow() : 0;
    if (hot !== wasWarm) {
      wasWarm = hot;
      us.value = lie;
      w.snow = 0;
    }
    if (us.value < lie) us.value = snap ? lie : Math.min(lie, us.value + dt / 6);
    uw.value = Math.max(0, Math.min(1, uw.value + (tgt.rain ? dt / (14 * fast) : -dt / (50 * fast))));
    o.gray += (Math.max(tgt.storm * 1, tgt.rain * 0.8, tgt.snow * 0.85, tgt.fog * 0.95) - o.gray) * (hold ? 1 : Math.min(1, k * 0.8));
    // unter der Erde ist es immer gleich hell
    var uTgt = (X.camera.position.y < -1.5 || (IM.World && IM.World.mineView)) && !(IM.World.cine && IM.World.cine.block) ? 1 : 0;
    o.under += (uTgt - o.under) * (snap ? 1 : Math.min(1, dt * 3.5));
    o.flash = Math.max(0, o.flash - dt * 3.4);

    var D = PAL.day;
    var U = PAL.dusk;
    var N = PAL.night;
    var n = o.night;
    var du = o.dusk * (1 - o.gray * 0.8);
    ["top", "mid", "hor", "gnd", "glow", "sun", "hemi", "soil", "cloud"].forEach(function (c) {
      L3(tmp[c], D[c], N[c], n);
      L3(tmp[c], tmp[c], U[c], du * (c === "sun" ? 1 - n : 0.92));
    });
    var gd = 1 - n * 0.88;
    ["top", "mid", "hor", "gnd", "cloud"].forEach(function (c) {
      var g = PAL.gray[c];
      var s = gd * (1 - w.storm * 0.42);
      var t = tmp[c];
      var q = o.gray * 0.94;
      t.r = mix(t.r, g.r * s, q);
      t.g = mix(t.g, g.g * s, q);
      t.b = mix(t.b, g.b * s * 1.04, q);
      if (o.flash > 0) {
        t.r += o.flash * 0.3;
        t.g += o.flash * 0.33;
        t.b += o.flash * 0.42;
      }
    });
    // im Nebel verschwindet der Himmel wie die Berge
    var fg = Math.min(0.9, w.fog * 0.9 + w.snow * 0.55 + w.rain * 0.35);
    L3(tmp.top, tmp.top, tmp.hor, fg);
    L3(tmp.mid, tmp.mid, tmp.hor, fg);
    // Sonne wandert, nachts übernimmt der Mond
    var moon = n > 0.5;
    var th = moon ? mix(0.55, Math.PI - 0.75, (p < 0.5 ? p + 1 : p) / 0.37 - 0.63 / 0.37) : mix(0.32, Math.PI - 0.3, (p > 0.9 ? p - 1 : p) / 0.63);
    var so = X.sunOffset;
    so.set(Math.cos(th) * 1.0, (moon ? 0.16 : 0.2) + Math.sin(th) * (moon ? 0.62 : 0.4), moon ? 0.38 : 0.46).normalize();
    var u = X.sky.material.uniforms;
    if (moon) {
      // Mond steht gut sichtbar hinter der Mine
      u.uMoon.value.set(mix(-0.55, 0.5, (((p < 0.5 ? p + 1 : p) - 0.63) / 0.37)), 0.5, -0.8).normalize();
      so.copy(u.uMoon.value);
    } else u.uSun.value.copy(so);
    so.multiplyScalar(175);
    var sunI = 2.5 * (1 - smooth(0, 0.48, n)) * (1 - du * 0.12);
    var moonI = 0.95 * smooth(0.52, 1, n);
    var under = o.under;
    out.sunVis = (1 - n) * (1 - o.gray);
    out.sun = mix((sunI + moonI) * (1 - o.gray * (0.7 + w.storm * 0.16)), 2.1, under) + o.flash * 1.2;
    out.hemi = mix(mix(0.6, 0.5, n) * (1 + o.gray * 0.45), 0.6, under) + o.flash * 0.8;
    out.exp = mix(mix(0.95, 1.18, n) * (1 + o.gray * 0.05), 0.95, under);
    out.dim = 1;
    // Niedrigste Stufe hat kein Umgebungslicht: nachts von oben aufhellen
    if (X.Q < 1) out.hemi += 0.75 * n * (1 - under);
    Sk.env = mix(mix(1, 0.3, n) * (1 - o.gray * 0.2) * (1 - du * 0.15), 1, under);
    X.sun.color.copy(tmp.sun).lerp(D.sun, under);
    X.hemi.color.copy(tmp.hemi).lerp(D.hemi, under);
    X.hemi.groundColor.copy(tmp.soil).lerp(D.soil, under);
    if (X.amb) X.amb.intensity = mix(0.5 * mix(1, 0.62, n), 0.5, under);
    u.uTop.value.copy(tmp.top);
    u.uMid.value.copy(tmp.mid);
    u.uHor.value.copy(tmp.hor);
    u.uGround.value.copy(tmp.gnd);
    u.uGlow.value.copy(tmp.glow).multiplyScalar(du);
    u.uStar.value = n * (1 - o.gray);
    u.uMoonOn.value = smooth(0.4, 1, n) * (1 - o.gray * 0.8);
    u.uSunOn.value = (1 - n) * (1 - o.gray);
    u.uBow.value = w.bow * (1 - n);
    u.uAur.value = w.aurora * n;
    u.uT.value = X.time.value;
    u.uCov.value = mix(0.34 - n * 0.12, 1, o.gray);
    u.uCl.value.copy(tmp.cloud).multiplyScalar(mix(1.12, 0.8, n));
    u.uSh.value.copy(tmp.cloud).multiplyScalar(0.55).lerp(tmp.mid, 0.6);
    if (IM.Scenery.skyU && IM.Scenery.skyU.mid.value) {
      IM.Scenery.skyU.mid.value.copy(tmp.mid);
      IM.Scenery.skyU.hor.value.copy(tmp.hor);
    }
    Sk.uNight.value = n * (1 - under);
    out.fog = tmp.fog.copy(tmp.hor);
    out.dens = mix(0.00135, 0.0095, Math.min(1, w.fog)) + w.rain * 0.0022 + w.snow * 0.0026 + w.storm * 0.0012;
    out.dens = mix(out.dens, 0.00105, under);
    // Wolken einfärben
    if (X.clouds)
      X.clouds.children.forEach(function (c) {
        c.material.color.copy(tmp.cloud);
      });
    // Laternen, Augen, Neon: nachts viel heller
    var gl = 1 + n * (1 - under) * 0.9;
    X.glows.forEach(function (g) {
      g.m.color.setRGB(g.r * gl, g.g * gl, g.b * gl);
    });
  }

  var said = null;
  var chirp = 3;
  Sk.tick = function (dt) {
    if (!X) return;
    apply(dt, false);
    var cam = X.camera;
    var P = X.player.p;
    var under = o.under > 0.6;
    var L = 1 - o.night * 0.62;
    var ps = X.pointScale();
    function near(m) {
      m.uniforms.uC.value.set(cam.position.x, Math.max(cam.position.y, 6), cam.position.z);
    }
    rain.visible = w.rain > 0.02 && !under;
    if (rain.visible) {
      near(rain.material);
      rain.material.uniforms.uA.value = w.rain * (0.8 + w.storm * 0.35);
      rain.material.uniforms.uL.value = L;
    }
    if (rings) {
      rings.visible = rain.visible;
      if (rings.visible) {
        rings.material.uniforms.uC.value.copy(P);
        rings.material.uniforms.uA.value = w.rain;
        rings.material.uniforms.uL.value = L;
      }
    }
    var fl = Math.max(w.snow, w.petals);
    flakes.visible = fl > 0.02 && !under;
    if (flakes.visible) {
      near(flakes.material);
      var fu = flakes.material.uniforms;
      fu.uA.value = fl * 0.95;
      fu.uPet.value = w.petals > w.snow ? 1 : 0;
      fu.uL.value = mix(1.05, 0.6, o.night);
      fu.uS.value = ps;
    }
    var nn = o.night * (1 - o.under);
    if (pools) {
      pools.visible = halos.visible = nn > 0.03;
      pools.material.uniforms.uA.value = nn * 0.55;
      halos.material.uniforms.uA.value = nn;
      halos.material.uniforms.uS.value = ps;
    }
    flies.visible = nn > 0.2 && w.rain < 0.3 && w.snow < 0.3;
    if (flies.visible) {
      flies.material.uniforms.uC.value.copy(P);
      flies.material.uniforms.uA.value = nn;
      flies.material.uniforms.uS.value = ps;
    }
    if (X.lantern) {
      var fight = IM.Fight && IM.Fight.active();
      X.lantern.intensity = nn * (fight ? 1.5 : 1.15);
      X.lantern.distance = fight ? 60 : 30;
      if (fight) X.lantern.position.set(X.arena.x, 16, X.arena.z);
      else X.lantern.position.set(P.x + Math.sin(X.player.face) * 2, P.y + 6.5, P.z + Math.cos(X.player.face) * 2);
    }
    tickShoot(dt, cam);
    // Blitze (sanft, nie im Stakkato)
    if (w.storm > 0.6 && !quiet() && !under) {
      bolt.at -= dt;
      if (bolt.at <= 0) {
        bolt.at = 7 + Math.random() * 9;
        strike();
      }
    }
    if (bolt.t > 0) {
      bolt.t -= dt;
      bolt.m.material.opacity = Math.max(0, bolt.t / 0.34);
      if (bolt.t <= 0) bolt.m.visible = false;
    }
    // Geräusche der Umgebung
    if (IM.Audio && IM.Audio.ambient) {
      var mute = quiet() || (IM.Fight && IM.Fight.active());
      IM.Audio.ambient("rain", mute ? 0 : w.rain * (under ? 0.12 : 0.55 + w.storm * 0.35));
      IM.Audio.ambient("wind", mute ? 0 : Math.max(w.snow * 0.5, w.fog * 0.3, w.storm * 0.6) * (under ? 0.2 : 1));
      chirp -= dt;
      if (chirp <= 0) {
        chirp = o.night > 0.5 ? 1.1 + Math.random() * 2.2 : 3 + Math.random() * 6;
        if (!mute && !under && o.gray < 0.4) IM.Audio.sfx(o.night > 0.5 ? "cricket" : "bird", o.night > 0.5 ? 0.35 : 0.3);
      }
    }
    // Ansage, wenn das Wetter wechselt
    var id = Sk.current();
    var nightNow = Sk.isNight() ? "N" : "T";
    if (said === null) said = { id: id, n: nightNow };
    if (!busyUi()) {
      if (said.id !== id) {
        said.id = id;
        var ki = kind(id);
        if (ki.Say) IM.UI.news(ki.Icon + " " + ki.Say, id === "bow" || id === "aurora" ? "gold" : "info");
      }
      if (said.n !== nightNow) {
        said.n = nightNow;
        if (Sk.onChange) Sk.onChange(nightNow === "N");
      }
    }
  };
  function busyUi() {
    return !IM.UI || quiet() || (IM.Fight && IM.Fight.active()) || IM.UI.popupIsOpen();
  }

  Sk.admin = {
    time: function (v) {
      Sk.time = v === "" || v === "echt" ? null : Math.max(0, Math.min(0.999, parseFloat(v)));
      return [true, Sk.time === null ? "🕐 Tageszeit wieder wie bei allen" : "🕐 Tageszeit geändert (nur bei dir)"];
    },
    weather: function (id) {
      Sk.weather = id === "echt" ? null : kind(id).Id;
      return [true, Sk.weather === null ? "🌦️ Wetter wieder wie bei allen" : kind(id).Icon + " " + kind(id).Name + " (nur bei dir)"];
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
