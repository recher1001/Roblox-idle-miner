/*
  cinema.js - Szenen wie im Film
  ==============================
  * Startbildschirm beim Beitreten (Kameraflug über die Mine)
  * Intro-Film: zeigt Schritt für Schritt, wie das Spiel geht
    (jederzeit wieder unter Menü -> "Anleitung ansehen")
  * kleine Szenen: Rebirth, Ei öffnen, seltene Manager/Brainrots,
    neue Kraft, Level-Meilensteine
  Alles läuft live in der 3D-Welt - keine Video-Datei.
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var Cn = {};
  IM.Cinema = Cn;
  var doc = root.document;
  var W, U, G, F, Mdl, S, Vx, A;
  var THREE = null;
  var X = null;
  var cur = null; // laufender Film
  var ui = null;
  var queue = []; // wartende kleine Szenen
  var BAR = (60 / 126) * 4; // ein Takt der Film-Musik

  function libs() {
    W = IM.World;
    U = IM.UI;
    G = IM.Game;
    F = IM.Formulas;
    Mdl = IM.Models;
    S = IM.Scenery;
    Vx = IM.Vfx;
    A = IM.Audio;
    if (!W || !W.ok || !W.internals || !Vx || !Vx.init()) return false;
    X = W.internals();
    THREE = X.THREE;
    return true;
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function lerp(a, b, k) {
    return a + (b - a) * k;
  }
  var EASE = {
    lin: function (k) {
      return k;
    },
    out: function (k) {
      return 1 - Math.pow(1 - k, 3);
    },
    in: function (k) {
      return k * k * k;
    },
    io: function (k) {
      return k * k * (3 - 2 * k);
    },
    expo: function (k) {
      return k >= 1 ? 1 : 1 - Math.pow(2, -9 * k);
    },
  };
  function sfx(n, v) {
    if (A) A.sfx(n, v);
  }
  function esc(s) {
    return U.h.esc(s);
  }
  function hexCss(c) {
    return "#" + ("000000" + (c >>> 0).toString(16)).slice(-6);
  }
  function parseCol(c) {
    if (typeof c === "number") return c;
    return new THREE.Color(c).getHex();
  }

  // ------------------------------------------------------------------
  // Bildschirm-Teile (Balken, Untertitel, Blitz, Tempo-Linien)
  // ------------------------------------------------------------------
  function buildUi() {
    if (ui) return ui;
    var el = doc.createElement("div");
    el.className = "cine";
    el.hidden = true;
    el.innerHTML =
      '<div class="cn-lines"></div><div class="cn-tint"></div>' +
      '<div class="cn-bar top"></div><div class="cn-bar bot"></div>' +
      '<div class="cn-slam"></div>' +
      '<div class="cn-cap"></div>' +
      '<div class="cn-prog"><i></i></div>' +
      '<button class="cn-skip" type="button">Überspringen <b>⏭</b></button>' +
      '<div class="cn-flash"></div>';
    doc.body.appendChild(el);
    ui = {
      root: el,
      lines: el.querySelector(".cn-lines"),
      tint: el.querySelector(".cn-tint"),
      slam: el.querySelector(".cn-slam"),
      cap: el.querySelector(".cn-cap"),
      prog: el.querySelector(".cn-prog i"),
      skip: el.querySelector(".cn-skip"),
      flash: el.querySelector(".cn-flash"),
    };
    ui.skip.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      Cn.skip();
    });
    el.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest("button")) return;
      if (cur && cur.film.tapSkip && cur.t > 0.6) Cn.skip();
    });
    root.addEventListener(
      "keydown",
      function (e) {
        if (!cur) return;
        if (e.code === "Escape" || (cur.film.tapSkip && (e.code === "Space" || e.code === "Enter" || e.code === "KeyE"))) {
          e.preventDefault();
          e.stopPropagation();
          Cn.skip();
        }
      },
      true
    );
    return ui;
  }
  Cn.flash = function (color, ms) {
    buildUi();
    var f = ui.flash;
    f.style.transition = "none";
    f.style.background = color || "#fff";
    f.style.opacity = "1";
    void f.offsetWidth;
    f.style.transition = "opacity " + (ms || 350) + "ms ease-out";
    f.style.opacity = "0";
  };
  function capText(c) {
    var t = typeof c.s === "function" ? c.s() : c.s;
    return (
      '<div class="cn-box' + (c.mid ? " mid" : "") + '">' +
      (c.no ? '<span class="cn-no">' + c.no + "</span>" : "") +
      '<div class="cn-txt"><b>' + c.t + "</b>" + (t ? "<span>" + t + "</span>" : "") + "</div></div>"
    );
  }
  Cn.caption = function (c) {
    buildUi();
    ui.cap.innerHTML = c ? capText(c) : "";
  };
  // Großer Text, der ins Bild kracht
  Cn.slam = function (html, cls, ms) {
    buildUi();
    ui.slam.innerHTML = html ? '<div class="sl ' + (cls || "") + '">' + html + "</div>" : "";
    clearTimeout(ui.slamT);
    if (html && ms)
      ui.slamT = setTimeout(function () {
        if (ui.slam.firstChild) ui.slam.firstChild.classList.add("out");
      }, ms);
  };
  Cn.lines = function (on, color) {
    buildUi();
    ui.lines.classList.toggle("on", !!on);
    if (color) ui.lines.style.setProperty("--lc", color);
  };

  // ------------------------------------------------------------------
  // Film-Motor
  // ------------------------------------------------------------------
  /*
    film: { shots, music, level, letter, skip (Text), tapSkip, onEnd, small }
    shot: { dur, a, b, la, lb, ease, fov, roll, cam(k,t,o), cap, slam, enter(c), upd(c,t,k,dt), exit(c), flash, lines, focus }
  */
  function Ctx() {
    this.objs = [];
    this.anims = [];
    this.evs = [];
    this.t = 0;
  }
  Ctx.prototype.add = function (o) {
    X.scene.add(o);
    this.objs.push(o);
    return o;
  };
  Ctx.prototype.at = function (t, fn) {
    this.evs.push({ t: t, fn: fn });
  };
  /** Figur: a.play(mode, dur) für Schläge, a.mode für Schleifen */
  Ctx.prototype.actor = function (g, x, y, z, face) {
    g.position.set(x, y, z);
    g.rotation.order = "YXZ";
    g.rotation.y = face || 0;
    this.add(g);
    g.traverse(function (c) {
      if (c.isMesh) c.castShadow = true;
    });
    var a = { g: g, mode: "idle", t: Math.random() * 3, speed: 1, once: null, brain: g.userData.kind === "brainrot" };
    a.play = function (mode, dur) {
      a.once = { mode: mode, t: 0, dur: dur };
    };
    this.anims.push(a);
    return a;
  };
  Ctx.prototype.human = function (seed, rarity, opts, x, y, z, face) {
    return this.actor(Mdl.human(Mdl.lookFor(seed, rarity, opts || {})), x, y, z, face);
  };
  Ctx.prototype.hero = function (x, y, z, face) {
    var name = (G.data && G.data.PlayerName) || "player";
    return this.human(Mdl.hash(name), null, { player: true }, x, y, z, face);
  };
  Ctx.prototype.tick = function (dt) {
    this.t += dt;
    for (var i = 0; i < this.evs.length; i++) {
      var e = this.evs[i];
      if (!e.done && this.t >= e.t) {
        e.done = true;
        e.fn();
      }
    }
    this.anims.forEach(function (a) {
      a.t += dt * a.speed;
      if (a.brain) {
        Mdl.animBrainrot(a.g, a.t, a.mode === "walk");
        return;
      }
      if (a.once) {
        a.once.t += dt;
        if (a.once.t < a.once.dur) {
          Mdl.animHuman(a.g, a.once.t / a.once.dur, a.once.mode, 1);
          Mdl.blendHuman(a.g, dt, 34);
          return;
        }
        a.once = null;
      }
      Mdl.animHuman(a.g, a.t * (a.mode === "walk" || a.mode === "run" ? 9 : a.mode === "dig" ? 5 : 1), a.mode, a.amt === undefined ? 1 : a.amt);
      Mdl.blendHuman(a.g, dt, 14);
    });
  };
  Ctx.prototype.clear = function () {
    this.objs.forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      X.disposeTree(o);
      Vx.disposeObj(o);
    });
    this.objs = [];
    this.anims = [];
    this.evs = [];
  };
  /** Gegenstand in die rechte Hand */
  Cn.hold = function (g, item, scale) {
    var L = g.userData.limbs;
    if (!L || (!THREE && !libs())) return null;
    var inner = new THREE.Group();
    inner.rotation.y = Math.PI / 2;
    inner.add(item);
    var h = new THREE.Group();
    h.add(inner);
    h.rotation.x = Math.PI / 2;
    h.position.set(0, -0.08, 0.9);
    h.scale.setScalar(scale || 0.6);
    L.wrR.add(h);
    return h;
  };

  var focus = null;
  var pos = null;
  var look = null;
  var shakeV = 0;
  function vec(arr, arr2, k, out) {
    if (!arr2) return out.set(arr[0], arr[1], arr[2]);
    return out.set(lerp(arr[0], arr2[0], k), lerp(arr[1], arr2[1], k), lerp(arr[2], arr2[2], k));
  }
  function startShot(i) {
    var s = cur.film.shots[i];
    cur.i = i;
    cur.st = 0;
    cur.ctx = new Ctx();
    if (s.flash !== false && (i > 0 || s.flash)) Cn.flash(s.flash || "rgba(255,255,255,.85)", s.flashMs || 260);
    Cn.caption(s.cap || null);
    Cn.slam("");
    Cn.lines(!!s.lines, s.lines && s.lines !== true ? s.lines : "#fff");
    if (s.level !== undefined && A) A.level(s.level);
    if (s.enter) {
      try {
        s.enter(cur.ctx, s);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
  }
  function endShot() {
    if (!cur || !cur.ctx) return;
    var s = cur.film.shots[cur.i];
    if (s && s.exit) {
      try {
        s.exit(cur.ctx, s);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    cur.ctx.clear();
    cur.ctx = null;
  }
  function camStep(camera, dt, setFov, baseFov) {
    if (!cur) return false;
    var rot = doc.getElementById("rotate");
    if (rot && !rot.hidden) dt = 0; // Gerät hochkant: Film wartet
    var s = cur.film.shots[cur.i];
    cur.t += dt;
    cur.st += dt;
    var left = cur.st - s.dur;
    if (left >= 0 && !cur.film.loop) {
      endShot();
      if (cur.i + 1 >= cur.film.shots.length) {
        finish(false);
        return false;
      }
      startShot(cur.i + 1);
      s = cur.film.shots[cur.i];
      cur.st = Math.min(left, 0.1);
    }
    var ctx = cur.ctx;
    var k = clamp(cur.st / s.dur, 0, 1);
    ctx.tick(dt);
    if (s.upd) s.upd(ctx, cur.st, k, dt);
    var o = { fov: 0, roll: 0 };
    var e = (EASE[s.ease] || EASE.io)(k);
    if (s.cam) {
      s.cam(k, cur.st, o, pos, look);
    } else {
      vec(s.a, s.b, e, pos);
      vec(s.la, s.lb, e, look);
    }
    // leichtes Wackeln wie eine Handkamera + Erschütterung
    var hs = s.hand === undefined ? 0.06 : s.hand;
    pos.x += Math.sin(cur.t * 1.3) * hs;
    pos.y += Math.sin(cur.t * 1.7 + 1) * hs;
    shakeV = Math.max(shakeV, X.cam.shake || 0);
    X.cam.shake = 0;
    shakeV = Math.max(0, shakeV - dt * 1.8);
    X.cam.ab = shakeV * shakeV * 0.02;
    var sh = shakeV * shakeV * 1.6;
    pos.x += (Math.random() - 0.5) * sh;
    pos.y += (Math.random() - 0.5) * sh;
    camera.position.copy(pos);
    camera.lookAt(look);
    var roll = o.roll + (s.roll ? lerp(s.roll[0], s.roll[1] === undefined ? s.roll[0] : s.roll[1], e) : 0) + (Math.random() - 0.5) * sh * 0.02;
    if (roll) camera.rotateZ(roll);
    var fv = o.fov || (s.fov ? lerp(s.fov[0], s.fov[1] === undefined ? s.fov[0] : s.fov[1], e) : 55);
    // schmale Bilder brauchen mehr Winkel
    setFov(camera.aspect < 1.5 ? fv * lerp(1.25, 1, clamp((camera.aspect - 0.8) / 0.7, 0, 1)) : fv);
    focus.copy(look);
    if (s.focus) focus.set(s.focus[0], 0, s.focus[1]);
    ui.prog.style.width = ((cur.t / cur.total) * 100).toFixed(1) + "%";
    void baseFov;
    return true;
  }
  Cn.play = function (film) {
    if (!libs() || cur) return false;
    buildUi();
    if (!pos) {
      pos = new THREE.Vector3();
      look = new THREE.Vector3();
      focus = new THREE.Vector3();
    }
    if (W.mineView) W.toggleMineView(false);
    if (U.panel) U.closePanel();
    X.clearInput();
    shakeV = 0;
    var total = 0;
    film.shots.forEach(function (s) {
      total += s.dur;
    });
    cur = { film: film, t: 0, st: 0, i: 0, ctx: null, total: total, saved: { shake: 0 } };
    W.cine = { cam: camStep, focus: focus, block: true };
    ui.root.hidden = false;
    ui.root.className = "cine on" + (film.cls ? " " + film.cls : "") + (film.letter === false ? " noletter" : "");
    ui.skip.hidden = film.skip === false;
    ui.skip.innerHTML = film.skip || 'Überspringen <b>⏭</b>';
    doc.body.classList.add("incine");
    if (film.music && A) A.music(film.music, film.level === undefined ? 2 : film.level);
    startShot(0);
    return true;
  };
  function finish(skipped) {
    if (!cur) return;
    var f = cur.film;
    if (cur.ctx) endShot();
    cur = null;
    W.cine = null;
    X.cam.ab = 0;
    X.cam.shake = 0;
    Vx.clear();
    Cn.caption(null);
    Cn.slam("");
    Cn.lines(false);
    if (f.endFlash !== false) Cn.flash(f.endFlash || "rgba(255,255,255,.9)", 450);
    if (f.music && A && !f.keepMusic) A.music(null);
    ui.root.className = "cine";
    setTimeout(function () {
      if (!cur && ui) ui.root.hidden = true;
    }, 480);
    doc.body.classList.remove("incine");
    X.clearInput();
    if (f.onEnd) {
      try {
        f.onEnd(skipped);
      } catch (err) {
        if (root.console) root.console.error(err);
      }
    }
    if (!cur && queue.length) {
      var q = queue.shift();
      q();
    }
  }
  Cn.skip = function () {
    if (!cur || cur.film.skip === false) return;
    finish(true);
  };
  Cn.stop = function () {
    queue = [];
    if (cur) finish(true);
  };
  Cn.active = function () {
    return !!cur;
  };
  // Für Tests: an eine Stelle springen
  Cn.seek = function (shot) {
    if (!cur) return;
    endShot();
    startShot(shot);
    cur.t = 0;
    for (var i = 0; i < shot; i++) cur.t += cur.film.shots[i].dur;
  };
  Cn._cur = function () {
    return cur;
  };
  /** wie viele Szenen will der Spieler? 2 = alle, 1 = nur wichtige, 0 = keine */
  Cn.want = function (important) {
    var c = A ? A.opts.cuts : 2;
    return c >= 2 || (c === 1 && important);
  };

  // ------------------------------------------------------------------
  // Bühne: eigener dunkler Raum hoch über der Welt
  // ------------------------------------------------------------------
  var STAGE_Y = 700;
  var FS_STAGE =
    "varying vec3 vD; uniform float uT; uniform vec3 uC; uniform vec3 uC2;\n" +
    "float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n" +
    "void main(){ vec3 d=normalize(vD); float a=atan(d.x,-d.z); float r=length(vec2(a,d.y*1.25)); float an=atan(d.y*1.25,a);" +
    "float ray=0.5+0.5*sin(an*14.0+uT*0.7); ray*=0.5+0.5*sin(an*9.0-uT*0.5); float g=exp(-r*1.5);" +
    "vec3 c=mix(uC2*0.05,uC*0.5,g)+uC*ray*exp(-r*1.15)*0.32;" +
    "vec2 q=vec2(a*22.0,d.y*26.0); vec2 id=floor(q); float s=h(id); float tw=step(0.965,s)*(0.5+0.5*sin(uT*3.0+s*90.0)); float dd=length(fract(q)-0.5); c+=vec3(1.0)*tw*smoothstep(0.22,0.0,dd)*1.6;" +
    "gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}";
  Ctx.prototype.stage = function (color, color2, floorCol) {
    var g = new THREE.Group();
    g.position.set(0, STAGE_Y, 0);
    var m = new THREE.ShaderMaterial({
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: FS_STAGE,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color) }, uC2: { value: new THREE.Color(color2 === undefined ? color : color2) } },
      side: THREE.BackSide,
      depthWrite: true,
    });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 24), m);
    dome.userData.fxMat = true;
    dome.renderOrder = -8;
    g.add(dome);
    var fl = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 0.8, 48), Vx.solid(floorCol === undefined ? 0x2a2440 : floorCol, { metal: 0.6, rough: 0.28 }));
    fl.userData.fxMat = true;
    fl.position.y = -0.4;
    g.add(fl);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(9.1, 0.16, 8, 72), Vx.glow(color, 1, 2.4));
    rim.userData.fxMat = true;
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    this.add(g);
    this.stageU = m.uniforms;
    var self = this;
    // eigener Zeitgeber für den Hintergrund
    var old = this.tick;
    this.tick = function (dt) {
      old.call(self, dt);
      m.uniforms.uT.value += dt;
    };
    return g;
  };

  // ------------------------------------------------------------------
  // Zutaten
  // ------------------------------------------------------------------
  function emojiSprite(e, size) {
    var c = doc.createElement("canvas");
    c.width = c.height = 160;
    var x = c.getContext("2d");
    x.font = "120px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(e, 80, 88);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(size, size, 1);
    s.userData.fxMat = true;
    return s;
  }
  Cn.emojiSprite = emojiSprite;
  function eggMesh(col, spot) {
    var g = new THREE.Group();
    var geo = new THREE.SphereGeometry(1, 40, 28);
    var p = geo.attributes.position;
    var cs = [];
    var a = new THREE.Color(col);
    var b = new THREE.Color(spot);
    var spots = [];
    for (var i = 0; i < 16; i++) {
      var v = new THREE.Vector3(Math.sin(i * 2.4) * Math.cos(i * 1.3), Math.cos(i * 1.7), Math.cos(i * 2.4)).normalize();
      spots.push({ v: v, r: 0.86 + (i % 4) * 0.03 });
    }
    var n = new THREE.Vector3();
    for (var j = 0; j < p.count; j++) {
      n.set(p.getX(j), p.getY(j), p.getZ(j)).normalize();
      var on = spots.some(function (s) {
        return s.v.dot(n) > s.r + 0.05;
      });
      var c = on ? b : a;
      cs.push(c.r, c.g, c.b);
      var y = p.getY(j);
      var w = y > 0 ? 1 - y * 0.2 : 1;
      p.setXYZ(j, p.getX(j) * w, y * (y > 0 ? 1.38 : 1.05), p.getZ(j) * w);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.05 }));
    m.userData.fxMat = true;
    m.castShadow = true;
    g.add(m);
    g.userData.shell = m;
    return g;
  }
  Cn.eggMesh = eggMesh;
  function coin(s) {
    var m = new THREE.Mesh(Vx.geo().cyl, Vx.solid(0xffc21a, { metal: 1, rough: 0.22, em: 0x6a3a00, ei: 0.5 }));
    m.userData.fxMat = true;
    m.scale.set(s, s * 0.16, s);
    m.rotation.x = Math.PI / 2;
    var g = new THREE.Group();
    g.add(m);
    return g;
  }
  function key(k) {
    return '<kbd class="cn-key">' + k + "</kbd>";
  }

  // ------------------------------------------------------------------
  // Der große Intro-Film
  // ------------------------------------------------------------------
  function introFilm() {
    var touch = !!U.touch;
    var HP = Math.PI;
    var lvY = -14; // Ebene 1
    var ax = S.ARENA.x;
    var az = S.ARENA.z;
    var name = IM.Net && IM.Net.myName ? IM.Net.myName() : "Minenboss";
    var shots = [];

    // --- Titel: Sturzflug aus den Wolken ---
    shots.push({
      dur: BAR * 4,
      level: 1,
      flash: "#000",
      flashMs: 900,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        var a = lerp(1.15, 0.28, e);
        var r = lerp(230, 66, EASE.out(k));
        p.set(14 + Math.sin(a) * r, lerp(120, 30, EASE.out(k)), 10 + Math.cos(a) * r);
        l.set(10, lerp(30, 6, e), -4);
        o.fov = lerp(75, 52, e);
        o.roll = lerp(0.22, 0, e);
      },
      enter: function (c) {
        sfx("bigwhoosh");
        c.at(BAR * 1.0, function () {
          Cn.slam('<span class="lg">IDLE</span><span class="lg b">MINER</span>', "logo", BAR * 2600);
          sfx("mega");
          Vx.shake(0.7);
          A.level(3);
        });
        c.at(BAR * 2.4, function () {
          Cn.caption({ t: "Werde der reichste Minen-Boss der Welt!", mid: true });
        });
      },
    });

    // --- 1 Abbauen ---
    shots.push({
      dur: BAR * 3,
      a: [4, lvY + 2.6, -21.5],
      b: [8.2, lvY + 4.2, -24.5],
      la: [14, lvY + 3, -33],
      lb: [14.4, lvY + 3.4, -34],
      ease: "out",
      fov: [58, 44],
      roll: [0.09, -0.03],
      cap: { no: 1, t: "Bau Erz ab!", s: touch ? "Tippe unten auf eine Ebene – jeder Schlag bringt Erz." : "Klick unten auf eine Ebene – jeder Schlag bringt Erz." },
      enter: function (c) {
        var h = c.hero(14, lvY + 0.1, -32.2, HP);
        Cn.hold(h.g, Vx.pickaxe(1), 0.55);
        h.mode = "guard";
        for (var i = 0; i < 6; i++) {
          (function (i) {
            var t0 = 0.12 + i * BAR * 0.5;
            c.at(t0, function () {
              h.play("slam", BAR * 0.48);
              sfx("whoosh", 0.8);
            });
            c.at(t0 + BAR * 0.22, function () {
              var big = i === 5;
              Vx.explosion(14 + (i % 2) * 0.6, lvY + 2.6, -35.4, big ? 4.6 : 2.1, [0xffa030, 0x4fd8ff, 0xb06bff][i % 3], { air: true, life: 0.5 });
              Vx.debris(14, lvY + 2.6, -34.6, big ? 16 : 7, { color: [0xffc21a, 0x4fd8ff, 0xb06bff][i % 3], em: [0x8a5000, 0x1a6a9a, 0x5a1a9a][i % 3], speed: 10, up: 15, size: 0.42, floor: lvY + 0.3, life: 1.4 });
              Vx.shake(big ? 0.9 : 0.45);
              sfx(big ? "boom" : "heavy", 0.8);
            });
          })(i);
        }
      },
    });

    // --- 2 Aufzug ---
    shots.push({
      dur: BAR * 2,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        var y = lerp(lvY + 4, 16, e);
        p.set(lerp(4, 16, e), y, lerp(-20, -8, e));
        l.set(-7, y - lerp(1, 6, e), -34);
        o.fov = lerp(62, 66, e);
        o.roll = lerp(-0.06, 0.03, e);
      },
      lines: "rgba(255,235,180,.9)",
      cap: { no: 2, t: "Der Aufzug holt das Erz hoch", s: "Je besser der Aufzug, desto mehr Erz auf einmal." },
      enter: function (c) {
        sfx("riser", 0.8);
        // Erz-Brocken fliegen mit nach oben
        var parts = [];
        for (var i = 0; i < 16; i++) {
          var col = [0xffc21a, 0x4fd8ff, 0xb06bff, 0x7aff9a][i % 4];
          var m = new THREE.Mesh(Vx.geo().octa, Vx.solid(col, { em: col, ei: 0.5, rough: 0.15, flat: true }));
          m.userData.fxMat = true;
          m.scale.setScalar(0.45 + (i % 3) * 0.2);
          c.add(m);
          parts.push({ m: m, a: i * 1.7, d: i * 0.12, r: 1.6 + (i % 4) * 0.5 });
        }
        c.parts = parts;
      },
      upd: function (c, t) {
        c.parts.forEach(function (q) {
          var tt = Math.max(0, t - q.d * 0.5) / (BAR * 1.7);
          q.m.position.set(-7 + Math.sin(q.a + t * 2.4) * q.r, lerp(lvY + 1, 24, EASE.io(clamp(tt, 0, 1))), -33 + Math.cos(q.a + t * 2.4) * q.r);
          q.m.rotation.set(t * 3 + q.a, t * 2, 0);
        });
      },
    });

    // --- 3 Händler: Geldregen ---
    shots.push({
      dur: BAR * 3,
      a: [-30, 3.2, -10],
      b: [-26, 7.5, -4],
      la: [-42, 7, -28],
      lb: [-42, 6, -28],
      ease: "out",
      fov: [66, 52],
      cap: { no: 3, t: "Der Händler macht daraus Geld", s: "Erz verkaufen = 💵 Geld für deine Mine!" },
      enter: function (c) {
        var h = c.hero(-33, 0.05, -14, 0.5);
        h.mode = "cheer";
        for (var i = 0; i < 9; i++) {
          c.at(0.15 + i * BAR * 0.33, function () {
            Vx.sparks(-38, 6, -20, 22, 0xffffff, { pool: "coin", speed: 9, up: 24, life: 1.8, size: 1.15, gravity: 30, spread: 6 });
            Vx.sparks(-38, 6, -20, 14, 0xffd34a, { speed: 9, up: 14, life: 0.8 });
            sfx("coins", 0.8);
          });
        }
        c.at(0.15, function () {
          Vx.flare(-38, 7, -20, 40, { color: 0xffc83a, life: 0.6 });
          sfx("sparkle");
        });
        var cs = [];
        for (var j = 0; j < 14; j++) {
          var g = coin(0.42 + (j % 3) * 0.14);
          c.add(g);
          cs.push({ g: g, a: j * 0.45, s: 0.6 + (j % 5) * 0.1 });
        }
        c.cs = cs;
      },
      upd: function (c, t) {
        c.cs.forEach(function (q, i) {
          var a = q.a + t * 1.6;
          q.g.position.set(-33 + Math.cos(a) * 3.6, 1 + i * 0.5 + Math.sin(t * 3 + i) * 0.4, -14 + Math.sin(a) * 3.6);
          q.g.rotation.y = t * 5 + i;
        });
      },
    });

    // --- 4 Upgrades + neue Ebenen ---
    shots.push({
      dur: BAR * 3,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        p.set(lerp(44, 22, e), lerp(26, -4, e), lerp(18, -16.5, e));
        l.set(14, lerp(0, -15, e), lerp(-28, -34, e));
        o.fov = lerp(62, 74, e);
      },
      cap: { no: 4, t: "Upgraden &amp; tiefer graben", s: "⬆️ macht alles schneller. Tiefere Ebenen bringen viel mehr Geld!" },
      enter: function (c) {
        [0, 1, 2].forEach(function (i) {
          c.at(0.1 + i * BAR * 0.5, function () {
            var x = [-7, 14, 30][i];
            Vx.column(x, 0, [-34, -27, -20][i], 3, 34, { color: [0x4fd8ff, 0x7aff7a, 0xffc83a][i], core: 0xffffff, life: 1.1 });
            Vx.sparks(x, 2, -26, 26, [0xffd34a, 0x7aff7a, 0xffffff], { speed: 7, up: 22, life: 1.1, gravity: 5 });
            Cn.slam("⬆️ LEVEL " + [10, 25, 50][i], "up", 500);
            sfx("sparkle");
          });
        });
        c.at(BAR * 1.7, function () {
          Cn.slam("");
          sfx("riser", 0.6);
        });
        c.at(BAR * 2, function () {
          Vx.explosion(14, -13, -26, 7, 0xffa030, { air: true });
          Vx.debris(14, -12, -26, 20, { color: 0x8a6a4a, speed: 14, up: 30, floor: -28, life: 2 });
          Vx.shake(1);
          Cn.slam("NEUE EBENE!", "gold", 1400);
        });
      },
    });

    // --- 5 Manager am Laufband ---
    shots.push({
      dur: BAR * 3,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        p.set(lerp(-16, 9, e), lerp(3.4, 4.6, e), lerp(93, 92, e));
        l.set(lerp(-4, 7, e), 4, 80);
        o.fov = lerp(60, 46, e);
      },
      cap: { no: 5, t: "Kauf Manager am Laufband", s: "Sie arbeiten <b>ganz von allein</b> – sogar wenn du offline bist!" },
      exit: function () {
        W.hideMarket = false;
      },
      enter: function (c) {
        W.hideMarket = true;
        var R = ["Common", "Rare", "Epic", "Legendary", "Mythic"];
        c.row = R.map(function (r, i) {
          var a = c.human(Mdl.hash("film" + i), r, {}, -14 + i * 6.5, 0.35, 80, 0);
          a.mode = "idle";
          return a;
        });
        R.forEach(function (r, i) {
          var d = F.rarityDef(r);
          c.at(0.1 + i * BAR * 0.36, function () {
            var a = c.row[i];
            var cc = d ? parseCol(d.Color) : 0xffffff;
            Vx.column(a.g.position.x, 1.2, 80, 1.9, 15, { color: cc, core: 0xffffff, life: 1.0 });
            Vx.flare(a.g.position.x, 5, 80.5, 13, { color: cc, life: 0.45 });
            Cn.slam(esc(d ? d.Name : r).toUpperCase(), "rar", 420);
            ui.slam.style.setProperty("--sc", d ? d.Color : "#fff");
            a.mode = "cheer";
            Vx.shake(0.25 + i * 0.1);
            sfx(i === 4 ? "ult" : "heavy", 0.7);
          });
        });
        c.at(BAR * 2.2, function () {
          Cn.slam("");
          Vx.aura(function () {
            return { x: 12, y: 1.3, z: 80 };
          }, 0xff3a5a, { life: 3, h: 9 });
        });
      },
    });

    // --- 6 Brainrots ---
    shots.push({
      dur: BAR * 3,
      flash: "#000",
      cam: function (k, t, o, p, l) {
        var i = Math.min(2, Math.floor(t / BAR));
        var kk = t / BAR - i;
        var a = [-0.5, 0.45, 0][i] + kk * 0.35 * (i % 2 ? -1 : 1);
        var r = lerp(17, 12.5, EASE.out(kk));
        p.set(Math.sin(a) * r, STAGE_Y + [2.2, 6, 3.5][i], Math.cos(a) * r);
        l.set(0, STAGE_Y + 4.2, 0);
        o.fov = lerp(58, 46, EASE.out(kk));
        o.roll = [0.06, -0.06, 0][i];
      },
      cap: { no: 6, t: "Finde geheime Brainrots", s: "Mega selten – und sie bringen <b>riesige</b> Boni!" },
      enter: function (c) {
        c.stage(0xb040ff, 0x3a0aff);
        var ids = ["Tralalero", "TungSahur", "StrawberryElephant"].map(function (id) {
          return F.brainrotDef(id) ? id : null;
        });
        IM.Config.Brainrots.List.forEach(function (b) {
          var j = ids.indexOf(null);
          if (j >= 0 && ids.indexOf(b.Id) < 0) ids[j] = b.Id;
        });
        c.bs = ids.map(function (id, i) {
          var a = c.actor(Mdl.brainrot(id, {}), 0, STAGE_Y, 0, 0);
          a.brain = true;
          a.g.visible = false;
          a.g.scale.setScalar(1.15);
          c.at(i * BAR + 0.02, function () {
            c.bs.forEach(function (x) {
              x.g.visible = x === a;
            });
            var d = F.brainrotDef(id);
            c.stageU.uC.value.set([0xb040ff, 0xffb020, 0xff3a7a][i]);
            Vx.flare(0, STAGE_Y + 4, -3, 46, { color: [0xb040ff, 0xffb020, 0xff3a7a][i], life: 0.5 });
            Vx.shock(0, 0, 9, 0xffffff, 0.5, STAGE_Y + 0.1);
            Cn.slam(esc(d ? d.Name : id), "brain", BAR * 800);
            Cn.flash("rgba(255,255,255,.9)", 240);
            Vx.shake(0.6);
            sfx("heavy");
          });
          return a;
        });
      },
      upd: function (c, t) {
        c.bs.forEach(function (a, i) {
          var kk = (t - i * BAR) / 0.3;
          a.g.position.y = STAGE_Y + (kk < 1 && kk > 0 ? (1 - kk) * 7 : Math.abs(Math.sin(t * 6.6)) * 0.35);
          a.g.rotation.y = Math.sin(t * 2) * 0.35;
        });
      },
    });

    // --- 7 Eier & Pets ---
    shots.push({
      dur: BAR * 3,
      a: [5, STAGE_Y + 3, 13],
      b: [-2, STAGE_Y + 5, 11],
      la: [0, STAGE_Y + 3.6, 0],
      lb: [0, STAGE_Y + 4, 0],
      fov: [56, 46],
      cap: { no: 7, t: "Brüte Eier aus", s: "🐾 Pets folgen dir und machen dich noch reicher." },
      enter: function (c) {
        c.stage(0xff5ab0, 0x5a2aff);
        var e = eggMesh(0xffe0f0, 0xff4fa8);
        e.scale.setScalar(2.5);
        e.position.set(0, STAGE_Y + 2.7, 0);
        c.add(e);
        c.egg = e;
        [0.35, 0.8, 1.2].forEach(function (b, i) {
          c.at(b * BAR, function () {
            sfx("block");
            Vx.sparks(0, STAGE_Y + 4, 1.5, 12 + i * 8, [0xffffff, 0xff8ac8], { speed: 7, up: 8 });
            Vx.shake(0.2 + i * 0.12);
          });
        });
        c.at(BAR * 1.5, function () {
          e.visible = false;
          Vx.explosion(0, STAGE_Y + 3.4, 0, 5.5, 0xff5ab0, { air: true, hot: 0xffffff, dark: 0x7a2aff });
          Vx.debris(0, STAGE_Y + 3, 0, 14, { color: 0xffe0f0, speed: 11, up: 16, size: 0.5, floor: STAGE_Y + 0.2 });
          Vx.shock(0, 0, 12, 0xffffff, 0.6, STAGE_Y + 0.1);
          Cn.flash("#fff", 420);
          sfx("shatter");
          sfx("sparkle");
          var list = IM.Config.Pets.List;
          c.pets = [list[list.length - 1], list[Math.floor(list.length / 2)], list[1], list[2], list[3]].filter(Boolean).map(function (d, i) {
            var s = emojiSprite(d.Icon, i ? 2.4 : 4.6);
            c.add(s);
            return s;
          });
        });
      },
      upd: function (c, t) {
        var k = t / (BAR * 1.5);
        if (k < 1) {
          var w = k * k * 0.32;
          c.egg.rotation.z = Math.sin(t * 34) * w;
          c.egg.scale.setScalar(2.5 * (1 + Math.sin(t * 21) * 0.03 * k));
        }
        if (c.pets) {
          var tt = t - BAR * 1.5;
          var g = EASE.out(clamp(tt / 0.5, 0, 1));
          c.pets.forEach(function (s, i) {
            if (!i) s.position.set(0, STAGE_Y + 4 + Math.sin(tt * 4) * 0.4, 0.5);
            else {
              var a = (i / 4) * 6.283 + tt * 1.8;
              s.position.set(Math.cos(a) * 5.5 * g, STAGE_Y + 3.4 + Math.sin(tt * 5 + i) * 0.7, Math.sin(a) * 4 * g);
            }
          });
        }
      },
    });

    // --- 8 Rebirth ---
    shots.push({
      dur: BAR * 3,
      cam: function (k, t, o, p, l) {
        var a = 2.0 + k * 1.7; // am Wegweiser vorbei
        var up = EASE.in(clamp((k - 0.45) / 0.55, 0, 1));
        p.set(14 + Math.sin(a) * lerp(15, 20, k), lerp(3, 12, k) + up * 26, 30 + Math.cos(a) * lerp(15, 20, k));
        l.set(14, 4 + up * 38, 30);
        o.fov = lerp(52, 72, k);
      },
      cap: { no: 8, t: "Mach einen Rebirth ⭐", s: "Du startest neu – aber <b>für immer viel stärker</b>." },
      enter: function (c) {
        var h = c.hero(14, 0.05, 30, 0.4);
        c.h = h;
        h.mode = "victory";
        Vx.dark(0.75, 0.6);
        Vx.crack(14, 30, 8, 0xffd24a, BAR * 2.8);
        Vx.aura(function () {
          return h.g.position;
        }, 0xffc83a, { life: BAR * 2.9, h: 11, r: 3, color2: 0xb06bff });
        sfx("charge");
        c.at(BAR * 1.2, function () {
          Vx.column(14, 0, 30, 4.5, 140, { color: 0xffc83a, core: 0xfff6d0, life: BAR * 1.8 });
          Vx.shock(14, 30, 24, 0xffd24a, 0.9);
          Vx.debris(14, 0.5, 30, 18, { speed: 18, up: 28 });
          Vx.shake(1);
          sfx("ult");
          Cn.slam("x2 GELD", "gold", BAR * 1500);
        });
      },
      upd: function (c, t) {
        var up = EASE.in(clamp((t / (BAR * 3) - 0.45) / 0.55, 0, 1));
        c.h.g.position.y = 0.05 + up * 40 + (t > BAR * 0.6 ? Math.sin(t * 3) * 0.2 + 1 : 0);
        c.h.g.rotation.y += up * 0.2;
      },
      exit: function () {
        Vx.dark(0, 0);
      },
    });

    // --- 9 Arena ---
    function duo(c, d, noWeapon) {
      var p = c.hero(ax - d, 0.05, az, HP / 2);
      var en = c.human(Mdl.hash("liga|Film"), "Legendary", {}, ax + d, 0.05, az, -HP / 2);
      p.mode = "guard";
      en.mode = "guard";
      if (!noWeapon) Cn.hold(p.g, Vx.pickaxe(1), 0.5);
      return { p: p, e: en };
    }
    shots.push({
      dur: BAR * 2,
      cam: function (k, t, o, p, l) {
        var second = t > BAR;
        var kk = second ? t / BAR - 1 : t / BAR;
        if (!second) {
          p.set(ax + lerp(48, 30, EASE.out(kk)), lerp(30, 6, EASE.out(kk)), az + lerp(30, 14, EASE.out(kk)));
          l.set(ax, 4, az);
          o.fov = 62;
        } else {
          p.set(ax - 1, 3.4, az + lerp(17, 15, kk));
          l.set(ax, 4, az);
          o.fov = lerp(58, 52, kk);
        }
      },
      cap: { no: 9, t: "Kämpfe in der Arena!", s: "Gegen Manager, Bosse – und <b>echte Spieler</b>." },
      enter: function (c) {
        c.d = duo(c, 9);
        S.cheer(1);
        sfx("crowd");
        sfx("gong");
        c.at(BAR, function () {
          Cn.flash("#fff", 250);
          Cn.slam('<span class="vsl">' + esc(name) + '</span><b class="vsx">VS</b><span class="vsr">BOSS</span>', "vs", BAR * 900);
          sfx("mega", 0.8);
          Vx.shake(0.8);
          Vx.aura(function () {
            return c.d.p.g.position;
          }, 0xffb020, { life: 2 });
          Vx.aura(function () {
            return c.d.e.g.position;
          }, 0xff2a4a, { life: 2 });
        });
      },
    });
    // Kombo
    shots.push({
      dur: BAR * 2,
      cam: function (k, t, o, p, l) {
        var a = -0.5 + k * 1.5;
        p.set(ax + Math.sin(a) * 12, lerp(2.4, 4, k), az + Math.cos(a) * 12);
        l.set(ax + 1, 3.4 + k * 1.6, az);
        o.fov = lerp(60, 48, k);
        o.roll = Math.sin(k * 5) * 0.08;
      },
      cap: { t: "Schlag-Kombo", s: touch ? "Tippe 👊 immer weiter – 4 Schläge hintereinander!" : "Klick immer weiter – 4 Schläge hintereinander!" },
      lines: "rgba(255,255,255,.8)",
      enter: function (c) {
        var d = duo(c, 1.9);
        c.d = d;
        var modes = ["punchR", "punchL", "punchR", "upper"];
        for (var i = 0; i < 4; i++) {
          (function (i) {
            var t0 = 0.1 + i * BAR * 0.32;
            c.at(t0, function () {
              d.p.play(modes[i], 0.42);
              sfx("whoosh");
              Vx.slash(ax - 1.4, 3.2, az, { yaw: HP / 2, tilt: [0.5, -0.5, 0.1, 1.5][i], r: i === 3 ? 7 : 5, color: 0xffb020, dir: i === 1 ? -1 : 1, dur: 0.3 });
            });
            c.at(t0 + 0.13, function () {
              Vx.flare(ax + 1.2, 3.6, az, i === 3 ? 15 : 8, { color: 0xffc83a, life: 0.2 });
              Vx.shock(ax + 1.4, az, i === 3 ? 9 : 4, 0xffd24a, 0.35);
              Vx.sparks(ax + 1.4, 3.6, az, i === 3 ? 34 : 16, [0xffffff, 0xffc83a], { speed: 16, up: 7 });
              Vx.shake(i === 3 ? 0.9 : 0.4);
              sfx(i === 3 ? "heavy" : "punch");
              d.e.play("stun", 0.5);
              Cn.slam(i + 1 + (i ? " TREFFER" : ""), "hits", 350);
              if (i === 3) c.fly = 0.0001;
            });
          })(i);
        }
      },
      upd: function (c, t, k, dt) {
        if (c.fly) {
          c.fly += dt;
          var f = c.fly;
          c.d.e.g.position.set(ax + 1.9 + f * 9, 0.05 + Math.max(0, f * 17 - f * f * 14), az);
          c.d.e.g.rotation.x = -f * 5;
          c.d.e.mode = "ko";
        } else c.d.e.g.position.x = ax + 1.9 + Math.min(0.8, t * 0.4);
      },
    });
    // Ultimates
    function ult(power, color, title, icon, sub, keyTxt) {
      var P = IM.Combat.power(power);
      return {
        dur: BAR * 2,
        cam: function (k, t, o, p, l) {
          if (t < 0.85) {
            var a = 2.2 - t * 1.5;
            p.set(ax - 9 + Math.sin(a) * 5.4, 2 + t * 1.6, az + Math.cos(a) * 5.4);
            l.set(ax - 9, 4, az);
            o.fov = lerp(62, 40, EASE.out(t / 0.85));
            o.roll = 0.14 - t * 0.12;
          } else {
            var kk = (t - 0.85) / (BAR * 2 - 0.85);
            p.set(ax - 21, lerp(8, 13, kk), az + lerp(17, 24, kk));
            l.set(ax + 5, lerp(8, 6, kk), az);
            o.fov = lerp(68, 62, kk);
          }
        },
        cap: { t: icon + " " + title, s: sub + (touch ? "" : " " + keyTxt) },
        enter: function (c) {
          var d = duo(c, 9, power !== "pick");
          c.d = d;
          d.e.g.position.x = ax + 7;
          Vx.dark(0.85, 0.12);
          Vx.aura(function () {
            return d.p.g.position;
          }, color, { life: 1.4, h: 11, r: 2.8 });
          Vx.crack(ax - 9, az, 6, color, 2);
          d.p.play("charge", 0.95);
          sfx("charge");
          Cn.lines(true, hexCss(color));
          c.at(0.85, function () {
            Cn.flash(hexCss(color), 260);
            Cn.lines(false);
            sfx("ult");
            d.p.play(power === "crystal" ? "cast" : "castUp", 1.6);
            Vx.ultimate(power, {
              x: ax + 7,
              z: az,
              tx: ax + 7,
              tz: az,
              face: HP / 2,
              color: P.Color,
              target: function () {
                return { x: ax + 7, y: 0, z: az };
              },
              get: function () {
                return { x: ax - 9, y: 0, z: az, face: HP / 2 };
              },
            });
          });
          c.at(1.75, function () {
            d.e.mode = "ko";
            d.e.g.rotation.x = -1.4;
          });
        },
        exit: function () {
          Vx.dark(0, 0);
        },
      };
    }
    shots.push(ult("fire", 0xff5a14, "Inferno", "🔥", "Setz deine Ultimate ein!", key("V")));
    shots.push(ult("bolt", 0xffe24a, "Gewitter", "⚡", "7 Kräfte mit je 4 Fähigkeiten", key("Z") + key("X") + key("C") + key("V")));
    shots.push(ult("crystal", 0xd86bff, "Prisma-Strahl", "🌈", "Hol dir Pokale und steig in der Rangliste auf!", ""));

    // --- 10 Steuerung ---
    shots.push({
      dur: BAR * 3.5,
      cam: function (k, t, o, p, l) {
        var a = 0.7 - k * 0.5;
        p.set(14 + Math.sin(a) * 15, 6, 40 + Math.cos(a) * 15);
        l.set(14, 5.4, 40);
        o.fov = 50;
      },
      level: 2,
      enter: function (c) {
        var h = c.hero(14, 0.05, 40, 0.3);
        h.mode = "walk";
        Cn.slam(
          touch
            ? '<div class="ctl"><h4>So steuerst du</h4><div><i>🕹️</i>Joystick links<b>laufen</b></div><div><i>👆</i>rechts wischen<b>umschauen</b></div><div><i>⤒</i>Knopf<b>springen</b></div><div><i>✋</i>Knopf antippen<b>kaufen</b></div></div>'
            : '<div class="ctl"><h4>So steuerst du</h4><div>' + key("W") + key("A") + key("S") + key("D") + "<b>laufen</b></div><div><i>🖱️</i>ziehen<b>umschauen</b></div><div>" + key("Leertaste") + "<b>springen</b></div><div>" + key("E") + "<b>kaufen</b></div></div>",
          "ctlw"
        );
        sfx("whoosh");
      },
    });

    // --- 11 Los geht's ---
    shots.push({
      dur: BAR * 3,
      level: 3,
      cam: function (k, t, o, p, l) {
        // endet genau an der Spieler-Kamera
        var e = EASE.io(k);
        var pl = X.player.p;
        var cp = Math.cos(X.cam.pitch);
        var ex = pl.x + Math.sin(X.cam.yaw) * cp * X.cam.dist;
        var ey = pl.y + 4.6 + Math.sin(X.cam.pitch) * X.cam.dist;
        var ez = pl.z + Math.cos(X.cam.yaw) * cp * X.cam.dist;
        p.set(lerp(-130, ex, e), lerp(95, ey, e), lerp(210, ez, e));
        l.set(pl.x, pl.y + 4.6, pl.z);
        o.fov = lerp(60, 70, e);
        o.roll = lerp(-0.2, 0, e);
      },
      hand: 0,
      enter: function (c) {
        X.player.model.visible = true;
        c.at(0.2, function () {
          Cn.slam("LOS GEHT'S!", "gold big", BAR * 2200);
          sfx("fanfare");
          Vx.shake(0.4);
        });
        c.at(0.5, function () {
          Cn.caption({ t: esc(name) + ", hol dir den Rekord!", s: "Folge dem gelben Pfeil – er zeigt dir den ersten Schritt.", mid: true });
        });
        for (var i = 0; i < 8; i++)
          c.at(0.3 + i * 0.4, function () {
            Vx.firework(14 + (Math.random() - 0.5) * 60, 28 + Math.random() * 16, -10 + (Math.random() - 0.5) * 40);
          });
      },
    });
    return shots;
  }

  Cn.intro = function (onEnd) {
    if (!libs()) return false;
    if (IM.Fight && IM.Fight.active && IM.Fight.active()) {
      U.toast("⚔️ Erst das Duell beenden, dann kannst du das Video ansehen.", "warn");
      return false;
    }
    X.player.model.visible = false;
    return Cn.play({
      shots: introFilm(),
      music: "film",
      day: 0.3,
      level: 1,
      cls: "film",
      endFlash: "rgba(255,255,255,.35)",
      onEnd: function (skipped) {
        S.cheer(0);
        Vx.dark(0, 0);
        W.hideMarket = false;
        X.player.model.visible = true;
        if (A) A.setOpt("film", 1);
        if (onEnd) onEnd(skipped);
      },
    });
  };

  // ------------------------------------------------------------------
  // Startbildschirm
  // ------------------------------------------------------------------
  Cn.title = function (onEnd) {
    if (!libs()) return false;
    var seen = !!(A && A.opts.film);
    var el = doc.createElement("div");
    el.className = "title-scr";
    var name = IM.Net && IM.Net.myName ? IM.Net.myName() : "";
    el.innerHTML =
      '<div class="ts-logo"><span class="ts-pick">⛏️</span><span class="lg">IDLE</span><span class="lg b">MINER</span></div>' +
      '<div class="ts-sub">Grabe · Sammle · Kämpfe</div>' +
      '<button class="ts-play" type="button"><span>' + (seen ? "WEITERSPIELEN" : "SPIELEN") + "</span></button>" +
      (seen ? '<button class="ts-film" type="button">🎬 Video-Anleitung</button>' : '<div class="ts-hint">🎬 Zuerst zeigt dir ein kurzer Film, wie alles geht</div>') +
      (name ? '<div class="ts-name">👤 ' + esc(name) + "</div>" : "");
    var ok = Cn.play({
      loop: true,
      skip: false,
      letter: false,
      cls: "titlec",
      day: 0.3,
      music: "title",
      level: 1,
      endFlash: false,
      keepMusic: true,
      shots: [
        {
          dur: 60,
          flash: "#000",
          flashMs: 1200,
          cam: function (k, t, o, p, l) {
            var a = 0.75 + t * 0.06;
            p.set(8 + Math.sin(a) * 74, 30 + Math.sin(t * 0.13) * 6, 6 + Math.cos(a) * 74);
            l.set(8, 9, 0);
            o.fov = 56;
          },
        },
      ],
    });
    if (!ok) return false;
    doc.body.appendChild(el);
    var gone = false;
    function go(film) {
      if (gone) return;
      gone = true;
      el.classList.add("bye");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 500);
      if (U.ensureAudio) U.ensureAudio();
      if (A) A.music(null);
      sfx("go");
      var f = film || !seen;
      finish(true);
      if (f) Cn.intro(onEnd);
      else {
        Cn.play({ shots: [flyIn()], tapSkip: true, skip: "Tippen zum Überspringen", letter: true, endFlash: false, onEnd: onEnd });
      }
    }
    el.querySelector(".ts-play").addEventListener("click", function () {
      go(false);
    });
    var fb = el.querySelector(".ts-film");
    if (fb)
      fb.addEventListener("click", function () {
        go(true);
      });
    Cn._title = go;
    root.addEventListener("keydown", function kd(e) {
      if (gone) {
        root.removeEventListener("keydown", kd);
        return;
      }
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        go(false);
      }
    });
    return true;
  };
  function flyIn() {
    return {
      dur: 2.6,
      flash: "rgba(255,255,255,.7)",
      hand: 0,
      cam: function (k, t, o, p, l) {
        var e = EASE.io(k);
        var pl = X.player.p;
        var cp = Math.cos(X.cam.pitch);
        var a = X.cam.yaw + (1 - e) * 1.6;
        var r = lerp(120, X.cam.dist, e);
        p.set(pl.x + Math.sin(a) * cp * r, pl.y + 4.6 + Math.sin(X.cam.pitch) * lerp(110, X.cam.dist, e), pl.z + Math.cos(a) * cp * r);
        l.set(pl.x, pl.y + 4.6, pl.z);
        o.fov = lerp(48, 70, e);
        o.roll = (1 - e) * 0.15;
      },
      enter: function (c) {
        sfx("bigwhoosh");
        c.at(1.9, function () {
          Vx.shock(X.player.p.x, X.player.p.z, 9, 0xffd24a, 0.6, X.player.p.y + 0.15);
          sfx("heavy", 0.6);
        });
      },
    };
  }

  // ------------------------------------------------------------------
  // Kleine Szenen im Spiel
  // ------------------------------------------------------------------
  function small(film, important, after) {
    // gibt true zurück, wenn die Szene gezeigt wird (after läuft dann danach)
    if (!libs() || !Cn.want(important)) return false;
    if (IM.Fight && IM.Fight.active && IM.Fight.active()) return false;
    film.tapSkip = true;
    film.skip = film.skip || "Tippen zum Überspringen";
    film.onEnd = after || null;
    if (cur) {
      if (queue.length > 2) return false;
      queue.push(function () {
        if (!Cn.play(film) && after) after();
      });
      return true;
    }
    return Cn.play(film);
  }

  /** Rebirth: Lichtsäule, der Spieler steigt auf, Lande-Knall */
  Cn.rebirth = function (mult, after) {
    if (!libs()) return false;
    var pl = X.player.p;
    var P = { x: pl.x, y: Math.max(0.05, pl.y), z: pl.z };
    if (P.y < -1 || pl.y < -1) P = { x: 14, y: 0.05, z: 24 };
    var h;
    return small(
      {
        cls: "small",
        shots: [
          {
            dur: 1.9,
            cam: function (k, t, o, p, l) {
              var a = 0.6 + k * 1.5;
              p.set(P.x + Math.sin(a) * lerp(13, 8, k), P.y + lerp(2, 4.5, k), P.z + Math.cos(a) * lerp(13, 8, k));
              l.set(P.x, P.y + 4, P.z);
              o.fov = lerp(60, 42, EASE.io(k));
              o.roll = 0.1 - k * 0.1;
            },
            lines: "#ffd24a",
            enter: function (c) {
              X.player.model.visible = false;
              h = c.hero(P.x, P.y, P.z, 0.8);
              h.play("charge", 1.9);
              Vx.dark(0.9, 0.5);
              Vx.crack(P.x, P.z, 8, 0xffd24a, 5, P.y + 0.12);
              Vx.aura(function () {
                return P;
              }, 0xffc83a, { life: 1.9, h: 12, r: 3, color2: 0xb06bff });
              sfx("charge");
              sfx("riser");
            },
          },
          {
            dur: 2.5,
            cam: function (k, t, o, p, l) {
              var u = EASE.io(k);
              p.set(P.x + 20, P.y + 5 + u * 26, P.z + 17);
              l.set(P.x, P.y + 6 + u * 40, P.z);
              o.fov = lerp(74, 62, k);
            },
            enter: function (c) {
              h = c.hero(P.x, P.y, P.z, 0.8);
              h.mode = "victory";
              c.h = h;
              Vx.column(P.x, P.y, P.z, 5, 150, { color: 0xffc83a, core: 0xfff6d0, life: 2.5 });
              Vx.shock(P.x, P.z, 30, 0xffd24a, 1, P.y + 0.15);
              Vx.debris(P.x, P.y + 0.5, P.z, 22, { speed: 20, up: 32, floor: P.y + 0.2 });
              Vx.flare(P.x, P.y + 6, P.z, 70, { color: 0xffd24a, life: 0.7 });
              Vx.shake(1);
              sfx("ult");
              sfx("mega");
              Cn.slam("REBIRTH", "gold big", 2300);
              for (var i = 0; i < 8; i++)
                c.at(0.5 + i * 0.22, function () {
                  Vx.sparks(P.x, P.y + 4, P.z, 16, [0xffd34a, 0xb06bff, 0xffffff], { speed: 8, up: 30, life: 1.4, gravity: 4 });
                });
            },
            upd: function (c, t, k) {
              c.h.g.position.y = P.y + EASE.io(k) * 42;
              c.h.g.rotation.y += 0.12;
            },
          },
          {
            dur: 1.9,
            a: [P.x + 9, P.y + 1.6, P.z + 10],
            b: [P.x + 7, P.y + 3, P.z + 8],
            la: [P.x, P.y + 4, P.z],
            lb: [P.x, P.y + 4, P.z],
            fov: [64, 48],
            ease: "out",
            enter: function (c) {
              h = c.hero(P.x, P.y, P.z, 0.7);
              h.play("slam", 0.7);
              h.mode = "victory";
              Vx.dark(0, 0.4);
              Vx.explosion(P.x, P.y + 1, P.z, 8, 0xffc83a, { floor: P.y, dark: 0x6a3aff });
              Vx.spikes(P.x, P.z, 7, 14, { color: 0xffc21a, rough: 0.25, em: 0x8a5000, ei: 0.8, y: P.y, life: 1.9 });
              Cn.slam(mult ? "x" + esc(mult) + " GELD" : "STÄRKER!", "gold", 1500);
              sfx("fanfare");
              for (var i = 0; i < 4; i++)
                c.at(0.2 + i * 0.3, function () {
                  Vx.firework(P.x + (Math.random() - 0.5) * 24, P.y + 14 + Math.random() * 8, P.z - 10);
                });
            },
            exit: function () {
              X.player.model.visible = true;
              Vx.dark(0, 0);
            },
          },
        ],
        endFlash: "rgba(255,255,255,.4)",
      },
      true,
      function () {
        X.player.model.visible = true;
        Vx.dark(0, 0);
        if (after) after();
      }
    );
  };

  /** Ei ausbrüten: list = [{Icon, Name, Color, RarityName}] (seltenstes zuerst) */
  Cn.hatch = function (eggColor, spot, list, after) {
    if (!list || !list.length) return false;
    var best = list[0];
    var col = parseCol0(best.Color);
    return small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.4)",
        shots: [
          {
            dur: 1.75,
            flash: "#fff",
            a: [7, STAGE_Y + 2.4, 13],
            b: [2.5, STAGE_Y + 3.6, 8.5],
            la: [0, STAGE_Y + 3.2, 0],
            lb: [0, STAGE_Y + 3.4, 0],
            fov: [58, 44],
            roll: [0.12, -0.04],
            ease: "in",
            enter: function (c) {
              c.stage(eggColor, 0x3a1aff);
              var e = eggMesh(eggColor, spot);
              c.add(e);
              c.egg = e;
              sfx("riser");
              [0.35, 0.75, 1.1, 1.35, 1.55].forEach(function (t, i) {
                c.at(t, function () {
                  sfx("block", 0.8);
                  c.kick = 1;
                  Vx.flare(0, STAGE_Y + 3.4, 2, 9 + i * 5, { color: i > 2 ? col : 0xffffff, life: 0.25 });
                  Vx.sparks(0, STAGE_Y + 4, 1.5, 10 + i * 5, [0xffffff, spot], { speed: 8, up: 8 });
                  Vx.shake(0.15 + i * 0.12);
                });
              });
            },
            upd: function (c, t, k, dt) {
              c.kick = Math.max(0, (c.kick || 0) - dt * 4);
              var drop = Math.min(1, t / 0.22);
              c.egg.position.set(0, STAGE_Y + 2.7 + (1 - drop) * 12, 0);
              c.egg.rotation.z = Math.sin(t * (20 + k * 34)) * (0.05 + k * k * 0.3);
              c.egg.scale.setScalar(2.5 * (1 + c.kick * 0.13));
            },
          },
          {
            dur: 1.5 + Math.min(3, list.length) * 0.35,
            flash: best.Color || "#fff",
            flashMs: 520,
            a: [-3, STAGE_Y + 3, 10],
            b: [0, STAGE_Y + 4.2, 12],
            la: [0, STAGE_Y + 4.4, 0],
            ease: "out",
            fov: [70, 52],
            enter: function (c) {
              c.stage(best.Color || 0xffc83a, 0x1a0a4a);
              Vx.explosion(0, STAGE_Y + 3.4, 0, 5.5, col, { air: true, hot: 0xffffff });
              Vx.debris(0, STAGE_Y + 3, 0, 14, { color: eggColor, speed: 11, up: 18, size: 0.5, floor: STAGE_Y + 0.2 });
              Vx.shock(0, 0, 12, col, 0.7, STAGE_Y + 0.1);
              Vx.flare(0, STAGE_Y + 4.4, -2, 30, { color: col, life: 4, hold: true, spin: 0.6 });
              sfx("shatter");
              sfx("ult", 0.8);
              sfx("sparkle");
              c.pets = list.slice(0, 5).map(function (p, i) {
                var s = emojiSprite(p.Icon, i ? 2.6 : 5);
                c.add(s);
                return s;
              });
              Cn.slam('<span style="color:' + esc(best.Color || "#fff") + '">' + esc(best.RarityName || "") + "</span><br>" + esc(best.Name), "pet");
            },
            upd: function (c, t) {
              var g = EASE.expo(clamp(t / 0.6, 0, 1));
              c.pets.forEach(function (s, i) {
                if (!i) {
                  s.position.set(0, STAGE_Y + 4.6 + Math.sin(t * 4) * 0.3, 0.5);
                  s.scale.setScalar(5 * g + 0.01);
                } else {
                  var a = (i / 4) * 6.283 + t * 1.5;
                  s.position.set(Math.cos(a) * 6 * g, STAGE_Y + 3.6, Math.sin(a) * 4 * g);
                }
              });
            },
          },
        ],
      },
      false,
      after
    );
  };
  function parseCol0(c) {
    if (!libs()) return 0xffffff;
    return parseCol(c || 0xffffff);
  }

  /** seltener Manager oder Brainrot */
  Cn.reveal = function (m, after) {
    if (!libs()) return false;
    var br = F.brainrotDef(m.Brainrot);
    var rd = F.rarityDef(m.Rarity);
    var colS = rd ? rd.Color : "#ffd24a";
    var col = parseCol(colS);
    function figure(c) {
      var g = br
        ? Mdl.brainrot(br.Id, { mutation: m.Mutation || null })
        : Mdl.human(Mdl.lookFor(m.Look || Mdl.hash(String(m.Id || "") + "|" + String(m.Name || "") + "|" + String(m.Uid || "")), m.Rarity, { name: m.Name }), { mutation: m.Mutation || null });
      var a = c.actor(g, 0, STAGE_Y, 0, 0);
      a.brain = !!br;
      return a;
    }
    return small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.4)",
        shots: [
          {
            dur: 1.5,
            flash: "#000",
            a: [0, STAGE_Y + 1.2, 15],
            b: [0, STAGE_Y + 3, 8],
            la: [0, STAGE_Y + 4, 0],
            fov: [50, 62],
            ease: "in",
            lines: colS,
            enter: function (c) {
              c.stage(colS, 0x0a0420);
              var a = figure(c);
              // Silhouette
              var dark = Vx.solid(0x000000, { rough: 1 });
              a.g.traverse(function (o) {
                if (o.isMesh) o.material = dark;
              });
              c.dark = dark;
              Vx.flare(0, STAGE_Y + 4, -3, 26, { color: col, life: 1.5, hold: true, spin: 3 });
              Vx.column(0, STAGE_Y, 0, 4, 26, { color: col, core: 0xffffff, life: 1.5, op: 0.5 });
              Cn.slam("???", "brain");
              sfx("riser");
              sfx("dark");
              [0.4, 0.8, 1.1, 1.3].forEach(function (t, i) {
                c.at(t, function () {
                  Vx.shake(0.15 + i * 0.12);
                  sfx("heavy", 0.4 + i * 0.15);
                });
              });
            },
            exit: function (c) {
              if (c.dark) c.dark.dispose();
            },
          },
          {
            dur: 2.5,
            flash: colS,
            flashMs: 480,
            cam: function (k, t, o, p, l) {
              var a = -0.7 + EASE.out(k) * 1.1;
              var r = lerp(10, 14, EASE.out(k));
              p.set(Math.sin(a) * r, STAGE_Y + lerp(2, 5, k), Math.cos(a) * r);
              l.set(0, STAGE_Y + 4.2, 0);
              o.fov = lerp(70, 50, EASE.out(k));
            },
            enter: function (c) {
              c.stage(colS, 0x1a0a4a);
              var a = figure(c);
              c.a = a;
              if (!br) {
                a.play("slam", 0.7);
                a.mode = "victory";
              } else a.g.scale.setScalar(1.15);
              Vx.explosion(0, STAGE_Y + 3, -1, 6, col, { air: true, hot: 0xffffff });
              Vx.shock(0, 0, 13, col, 0.8, STAGE_Y + 0.1);
              Vx.aura(function () {
                return { x: 0, y: STAGE_Y, z: 0 };
              }, col, { life: 2.6, h: 10, r: 3.2 });
              Vx.shake(1);
              sfx("ult");
              sfx("crowd");
              Cn.slam('<span style="color:' + esc(colS) + '">' + esc(rd ? rd.Name : "") + "</span><br>" + esc(br ? br.Name : m.Name || "Manager"), "pet");
              for (var i = 0; i < 5; i++)
                c.at(0.3 + i * 0.35, function () {
                  Vx.sparks((Math.random() - 0.5) * 9, STAGE_Y + 9, (Math.random() - 0.5) * 5, 18, [col, 0xffffff, 0xffd34a], { speed: 5, up: 3, life: 1.4, gravity: 7, size: 0.4 });
                });
            },
            upd: function (c, t) {
              if (br) {
                c.a.g.position.y = STAGE_Y + (t < 0.25 ? (0.25 - t) * 26 : Math.abs(Math.sin(t * 6)) * 0.4);
                c.a.g.rotation.y = Math.sin(t * 2.4) * 0.5;
              }
            },
          },
        ],
      },
      true,
      after
    );
  };

  /** neue Kraft: der Held lädt auf und zeigt seine Ultimate */
  Cn.power = function (powerId, after) {
    if (!libs()) return false;
    var P = IM.Combat.power(powerId);
    var ax = S.ARENA.x;
    var az = S.ARENA.z;
    var V = null;
    P.Skills.forEach(function (s) {
      if (s.Key === "V") V = s;
    });
    var css = hexCss(P.Color);
    return small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.4)",
        shots: [
          {
            dur: 1.7,
            flash: css,
            cam: function (k, t, o, p, l) {
              var a = 2.4 - k * 1.9;
              var r = lerp(11, 5.6, EASE.io(k));
              p.set(ax - 9 + Math.sin(a) * r, lerp(1.4, 4.4, k), az + Math.cos(a) * r);
              l.set(ax - 9, 4.2, az);
              o.fov = lerp(62, 42, k);
              o.roll = 0.12 - k * 0.12;
            },
            lines: css,
            enter: function (c) {
              var h = c.hero(ax - 9, 0.05, az, Math.PI / 2);
              h.play("charge", 1.7);
              Vx.dark(0.9, 0.3);
              Vx.aura(function () {
                return h.g.position;
              }, P.Color, { life: 1.7, h: 12, r: 3 });
              Vx.crack(ax - 9, az, 7, P.Color, 4);
              Vx.spikes(ax - 9, az, 5, 10, { size: 0.8, life: 1.7 });
              sfx("charge");
              sfx("riser");
              Cn.slam("<small>NEUE KRAFT</small><br>" + P.Icon + " " + esc(P.Name), "pet", 1500);
              S.cheer(1);
            },
          },
          {
            dur: 2.7,
            flash: css,
            cam: function (k, t, o, p, l) {
              p.set(ax - 21, lerp(6, 13, k), az + lerp(17, 25, k));
              l.set(ax + 4, 8, az);
              o.fov = 66;
            },
            enter: function (c) {
              var h = c.hero(ax - 9, 0.05, az, Math.PI / 2);
              h.play(powerId === "crystal" ? "cast" : "castUp", 1.8);
              h.mode = "victory";
              sfx("ult");
              if (V) Cn.caption({ t: V.Icon + " " + esc(V.Name), s: "Ultimate – ab Meisterschaft " + IM.Combat.SKILL_UNLOCK.V });
              Vx.ultimate(powerId, {
                x: ax + 7,
                z: az,
                tx: ax + 7,
                tz: az,
                face: Math.PI / 2,
                color: P.Color,
                target: function () {
                  return { x: ax + 7, y: 0, z: az };
                },
                get: function () {
                  return { x: ax - 9, y: 0, z: az, face: Math.PI / 2 };
                },
              });
            },
            exit: function () {
              Vx.dark(0, 0);
              S.cheer(0);
            },
          },
        ],
      },
      true,
      function () {
        Vx.dark(0, 0);
        S.cheer(0);
        if (after) after();
      }
    );
  };

  /** neue Ebene (nur Meilensteine) */
  Cn.level = function (index, after) {
    if (!libs()) return false;
    var wp = W.worldPos("Shaft:" + index);
    var y = wp ? wp.y - 3 : -14;
    return small(
      {
        cls: "small",
        endFlash: "rgba(255,255,255,.35)",
        shots: [
          {
            dur: 2.7,
            flash: "#fff",
            cam: function (k, t, o, p, l) {
              var e = EASE.io(clamp(t / 1.2, 0, 1));
              p.set(lerp(34, 25, e), lerp(18, y + 6, e), lerp(4, -17.5, e));
              l.set(14, lerp(-4, y + 3.5, e), -33);
              o.fov = lerp(74, 58, e);
              o.roll = (1 - e) * 0.12;
            },
            lines: "rgba(255,230,170,.9)",
            enter: function (c) {
              sfx("bigwhoosh");
              c.at(1.15, function () {
                Cn.lines(false);
                Vx.explosion(14, y + 3, -31, 6, 0xffa030, { air: true });
                Vx.debris(14, y + 3, -30, 18, { color: 0x9a7a5a, speed: 13, up: 20, floor: y + 0.3 });
                Vx.sparks(14, y + 4, -30, 50, [0xffd34a, 0x4fd8ff, 0xffffff], { speed: 15, up: 12, life: 1.2 });
                Vx.shake(1);
                Cn.slam("EBENE " + index, "gold big");
                sfx("fanfare");
              });
            },
          },
        ],
      },
      false,
      after
    );
  };

  /** Ultimate einzeln ansehen (Admin) */
  Cn.showUlt = function (powerId) {
    return Cn.power(powerId, null);
  };
})(typeof window !== "undefined" ? window : globalThis);
