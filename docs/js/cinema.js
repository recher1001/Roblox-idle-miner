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
      '<div class="cn-over"></div>' +
      '<div class="cn-slam"></div>' +
      '<div class="cn-cap"></div>' +
      '<div class="cn-tr"><i></i><i></i><i></i></div>' +
      '<div class="cn-prog"><i></i></div>' +
      '<div class="cn-top"><div class="cn-nav" hidden><button type="button" data-cn="voice" aria-label="Stimme an oder aus">🔊</button><button type="button" data-cn="prev" aria-label="Kapitel zurück">⏮</button><button type="button" data-cn="next" aria-label="Kapitel vor">⏭</button></div>' +
      '<button class="cn-skip" type="button">Überspringen <b>⏭</b></button></div>' +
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
      over: el.querySelector(".cn-over"),
      tr: el.querySelector(".cn-tr"),
      nav: el.querySelector(".cn-nav"),
      bar: el.querySelector(".cn-prog"),
    };
    ui.trs = ui.tr.children;
    ui.nav.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var w = b.getAttribute("data-cn");
      if (w === "voice") {
        A.setOpt("voice", A.opts.voice ? 0 : 1);
        if (!A.opts.voice) A.hush();
        voiceBtn();
      } else Cn.chapter(w === "next" ? 1 : -1);
    });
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
  function voiceBtn() {
    var b = ui.nav.querySelector("[data-cn=voice]");
    b.textContent = A.opts.voice ? "🔊" : "🔇";
    b.hidden = false;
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
  // Titel: Wörter springen einzeln ins Bild
  function words(t) {
    if (t.indexOf("<") >= 0) return t;
    return t
      .split(" ")
      .map(function (w, i) {
        return '<i class="w" style="--i:' + i + '">' + w + "</i>";
      })
      .join(" ");
  }
  function capText(c) {
    var t = typeof c.s === "function" ? c.s() : c.s;
    return (
      '<div class="cn-box' + (c.mid ? " mid" : "") + '">' +
      (c.no ? '<span class="cn-no">' + c.no + "</span>" : "") +
      '<div class="cn-txt"><b>' + words(c.t) + "</b>" + (t ? "<span>" + t + "</span>" : "") + "</div></div>"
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
    // außerhalb eines Films (Rennen, Silvester): nur den Text zeigen
    if (html && !cur && (ui.root.hidden || ui.root.classList.contains("solo"))) {
      ui.root.hidden = false;
      ui.root.className = "cine solo";
      clearTimeout(ui.soloT);
      ui.soloT = setTimeout(function () {
        if (cur || !ui.root.classList.contains("solo")) return;
        ui.root.hidden = true;
        ui.root.className = "cine";
        ui.slam.innerHTML = "";
      }, (ms || 1500) + 320);
    }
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
          { me: false = eigene Figur ausblenden, chapters: true = Kapitel-Knöpfe }
    shot: { dur, a, b, la, lb, ease, fov, roll, cam(k,t,o), cap, slam, enter(c), upd(c,t,k,dt), exit(c), flash, lines, focus,
            tr: "iris" | "wipe" | "fade" | "cut" (Übergang), ch: Kapitelname, say: Text für die Stimme, me, letter }
  */
  function Ctx() {
    this.objs = [];
    this.anims = [];
    this.evs = [];
    this.t = 0;
    this.dom = [];
    this.huds = [];
    this.says = [];
    this.fg = null;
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
    return this.actor(Mdl.human(IM.Look.mine(), { hi: true }), x, y, z, face);
  };
  // ---- Bedienung zeigen: echte Knöpfe, Finger, Tasten, Sprechblasen ----
  var pv = null;
  function toScreen(x, y, z) {
    if (!pv) pv = new THREE.Vector3();
    pv.set(x, y, z).project(X.camera);
    return { x: ((pv.x + 1) / 2) * root.innerWidth, y: ((1 - pv.y) / 2) * root.innerHeight, ok: pv.z < 1 };
  }
  Ctx.prototype.el = function (cls, html) {
    var d = doc.createElement("div");
    d.className = cls;
    d.innerHTML = html || "";
    ui.over.appendChild(d);
    this.dom.push(d);
    return d;
  };
  /** echten Knopf des Spiels im Film sichtbar machen */
  Ctx.prototype.hud = function (sel, glow) {
    var e = doc.querySelector(sel);
    if (!e) return null;
    if (!e.getBoundingClientRect().width) {
      // am Anfang noch versteckt: nachgebauten Knopf zeigen
      var ic = e.querySelector(".mb-icon");
      if (!ic) return null;
      return this.el("cn-btn", "<b>" + ic.textContent + "</b><span>" + e.querySelector(".mb-text").textContent + "</span>");
    }
    e.classList.add("cn-ui");
    if (glow !== false) e.classList.add("cn-glow");
    this.huds.push(e);
    return e;
  };
  Ctx.prototype.where = function (tg) {
    if (typeof tg === "function") tg = tg();
    if (!tg) return null;
    if (tg.nodeType) {
      var r = tg.getBoundingClientRect();
      return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    }
    if (tg.z !== undefined) return toScreen(tg.x, tg.y, tg.z);
    return tg;
  };
  /** Finger (iPad) oder Mauszeiger fährt hin und tippt bei t */
  Ctx.prototype.finger = function () {
    if (this.fg) return this.fg;
    var d = this.el("cn-finger" + (U.touch ? "" : " mouse"), '<b class="fg-ring"></b>' + (U.touch ? HAND : ARROW));
    this.fg = { d: d, x: root.innerWidth * 0.62, y: root.innerHeight * 1.1, tg: null, dn: 0 };
    return this.fg;
  };
  Ctx.prototype.tap = function (tg, t, fn) {
    var c = this;
    if (typeof tg === "string") tg = doc.querySelector(tg);
    c.at(Math.max(0, t - 0.6), function () {
      c.finger().tg = tg;
    });
    c.at(t, function () {
      var f = c.finger();
      f.dn = 0.2;
      f.d.classList.remove("dn");
      void f.d.offsetWidth;
      f.d.classList.add("dn");
      if (tg && tg.classList) {
        tg.classList.add("cn-press");
        setTimeout(function () {
          tg.classList.remove("cn-press");
        }, 170);
      }
      sfx("tick", 0.8);
      if (fn) fn();
    });
  };
  Ctx.prototype.noFinger = function (t) {
    var c = this;
    c.at(t, function () {
      if (c.fg) c.fg.tg = { x: root.innerWidth * 0.7, y: root.innerHeight * 1.25 };
    });
  };
  /** Sprechblase über einer Figur, der Mund bewegt sich mit */
  Ctx.prototype.say = function (a, text, t, dur, voice) {
    var c = this;
    c.at(t, function () {
      c.says.forEach(function (s) {
        if (s.a === a) s.end = 0;
      });
      var d = c.el("cn-say", words(text));
      c.says.push({ a: a, d: d, end: c.t + dur });
      if (Mdl.talk) Mdl.talk(a.g, Math.min(dur - 0.3, 0.4 + text.length * 0.055));
      if (voice !== false) A.say(text, voice || {});
    });
  };
  /** Tastatur-Bild: rows = [["", "W", ""], ["A", "S", "D"]] */
  Ctx.prototype.keys = function (rows) {
    var d = this.el(
      "cn-keys",
      rows
        .map(function (r) {
          return (
            "<div>" +
            r
              .map(function (k) {
                return k ? '<kbd data-k="' + k + '">' + k + "</kbd>" : "<s></s>";
              })
              .join("") +
            "</div>"
          );
        })
        .join("")
    );
    return function (k, on) {
      var e = d.querySelector('[data-k="' + k + '"]');
      if (e) e.classList.toggle("on", on);
    };
  };
  /** Geld-Anzeige zählt hoch */
  Ctx.prototype.money = function (list) {
    var d = this.el("cn-cash", "💰 <b>$0</b>");
    var b = d.querySelector("b");
    this.cash = { list: list, b: b, d: d, v: "" };
    return d;
  };
  Ctx.prototype.overlay = function (dt) {
    var c = this;
    c.says = c.says.filter(function (s) {
      if (c.t < s.end) {
        var p = s.a.g.position;
        var q = toScreen(p.x, p.y + 7 * (s.a.g.scale.y || 1), p.z);
        var w = s.d.offsetWidth;
        var h = s.d.offsetHeight;
        var x = clamp(q.x, w / 2 + 12, root.innerWidth - w / 2 - 12);
        var y = clamp(q.y, h + root.innerHeight * 0.1, root.innerHeight * 0.82);
        s.d.style.transform = "translate(" + (x - w / 2).toFixed(1) + "px," + (y - h).toFixed(1) + "px)";
        s.d.style.setProperty("--tx", clamp(q.x - x + w / 2, 26, w - 26).toFixed(0) + "px");
        s.d.style.opacity = q.ok ? 1 : 0;
        return true;
      }
      s.d.remove();
      return false;
    });
    var f = c.fg;
    if (f) {
      var to = f.tg ? c.where(f.tg) : null;
      if (to) {
        var off = f.off ? f.off(c.t) : null;
        var k = f.off ? 1 : 1 - Math.exp(-dt * 11);
        f.x += (to.x + (off ? off.x : 0) - f.x) * k;
        f.y += (to.y + (off ? off.y : 0) - f.y) * k;
      }
      f.d.style.transform = "translate(" + f.x.toFixed(1) + "px," + f.y.toFixed(1) + "px)";
    }
    var m = c.cash;
    if (m) {
      var v = m.list[0][1];
      for (var i = 1; i < m.list.length; i++) {
        var p0 = m.list[i - 1];
        var p1 = m.list[i];
        if (c.t >= p0[0]) v = lerp(p0[1], p1[1], EASE.io(clamp((c.t - p0[0]) / (p1[0] - p0[0]), 0, 1)));
      }
      var txt = U.h.money(IM.BigNum.new(Math.max(0, Math.round(v))));
      if (txt !== m.v) {
        m.v = txt;
        m.b.textContent = txt;
        m.d.classList.toggle("bump");
      }
    }
  };
  // rt = echte Zeit (Ereignisse), dt = Spielzeit (in Zeitlupe kleiner)
  Ctx.prototype.tick = function (rt, dt) {
    if (dt === undefined) dt = rt;
    this.t += rt;
    for (var i = 0; i < this.evs.length; i++) {
      var e = this.evs[i];
      if (!e.done && this.t >= e.t) {
        e.done = true;
        e.fn();
      }
    }
    this.overlay(rt);
    this.anims.forEach(function (a) {
      a.t += dt * a.speed;
      if (a.pet) {
        IM.Pets3D.anim(a.g, a.t, a.sp || 0, dt, a.joy);
        return;
      }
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
      Mdl.animHuman(a.g, a.t * (a.mode === "walk" || a.mode === "run" || a.mode === "carry" || a.mode === "sneak" ? 9 : a.mode === "dig" ? 5 : 1), a.mode, a.amt === undefined ? 1 : a.amt);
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
    this.dom.forEach(function (d) {
      if (d.parentNode) d.parentNode.removeChild(d);
    });
    this.huds.forEach(function (e) {
      e.classList.remove("cn-ui", "cn-glow", "cn-press");
    });
    this.dom = [];
    this.huds = [];
    this.says = [];
    this.fg = this.cash = null;
  };
  /** Pet als 3D-Figur: a.sp = Tempo, a.joy = freut sich */
  Ctx.prototype.pet = function (id, x, y, z, face, scale) {
    var g = IM.Pets3D.make(id);
    g.scale.setScalar(scale || 1);
    var a = this.actor(g, x, y, z, face);
    a.pet = true;
    a.t = Math.random() * 3;
    return a;
  };
  /** Zeitlupe: f = Tempo (0.2), sec = wie lange (echte Zeit) */
  Cn.slow = function (f, sec) {
    if (!cur || !W.cine) return;
    W.cine.ts = f;
    cur.slow = sec;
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
  /** Szenen mit when() fallen aus, wenn ihre Figuren noch nicht geladen sind */
  function usable(i) {
    var L = cur.film.shots;
    while (i < L.length - 1 && L[i].when && !L[i].when()) i++;
    return i;
  }
  function startShot(i) {
    var s = cur.film.shots[i];
    cur.i = i;
    cur.st = 0;
    cur.ctx = new Ctx();
    W.cine.ts = 1;
    cur.slow = 0;
    W.cine.hideMe = s.me === undefined ? cur.film.me === false : !s.me;
    ui.root.classList.toggle("noletter", cur.film.letter === false || s.letter === false);
    A.hush();
    if (!s.tr && s.flash !== false && (i > 0 || s.flash)) Cn.flash(s.flash || "rgba(255,255,255,.85)", s.flashMs || 260);
    Cn.caption(s.cap || null);
    Cn.slam("");
    Cn.lines(!!s.lines, s.lines && s.lines !== true ? s.lines : "#fff");
    if (s.level !== undefined && A) A.level(s.level);
    if (s.say) {
      var sayIt = function () {
        A.say(s.say, s.sayO);
      };
      if (s.sayAt === 0) sayIt();
      else cur.ctx.at(s.sayAt || 0.25, sayIt);
    }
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
  // Übergänge: k = 1 ganz zu, opening = gerade am Öffnen
  var trOn = false;
  function drawTr(kind, k, opening, at) {
    var e = ui.tr;
    if (!kind || k <= 0) {
      if (trOn) {
        e.style.cssText = "display:none";
        trOn = false;
      }
      return;
    }
    trOn = true;
    var p = ui.trs;
    if (kind === "wipe") {
      e.style.cssText = "display:block";
      for (var j = 0; j < 3; j++) {
        var q = opening ? clamp((1 - k) * 1.5 - (2 - j) * 0.25, 0, 1) * 150 : -150 + 150 * clamp(k * 1.5 - j * 0.25, 0, 1);
        p[j].style.cssText = "display:block;transform:translateX(" + q.toFixed(1) + "%) skewX(-16deg)";
      }
      return;
    }
    for (var i = 0; i < 3; i++) p[i].style.display = "none";
    if (kind === "iris") {
      var R = Math.hypot(root.innerWidth, root.innerHeight) * 0.6;
      var rr = Math.max(0, R * Math.pow(1 - k, 1.5));
      e.style.cssText = "display:block;background:radial-gradient(circle at " + (at ? at[0] : 50) + "% " + (at ? at[1] : 46) + "%,transparent " + rr.toFixed(0) + "px,#ffd23a " + (rr + 1).toFixed(0) + "px,#ff8a1a " + (rr + 13).toFixed(0) + "px,#150a2c " + (rr + 15).toFixed(0) + "px)";
    } else e.style.cssText = "display:block;background:#0a0618;opacity:" + k.toFixed(3);
  }
  var COVER = { iris: 1, wipe: 1, fade: 1 };
  function transStep() {
    var L = cur.film.shots;
    var s = L[cur.i];
    var n = L[cur.i + 1];
    if (COVER[s.tr] && cur.st < 0.38) drawTr(s.tr, 1 - cur.st / 0.38, true, s.trAt);
    else if (n && COVER[n.tr] && s.dur - cur.st < 0.3) drawTr(n.tr, 1 - (s.dur - cur.st) / 0.3, false, n.trAt);
    else drawTr(null);
  }
  // Kapitel für die Leiste unten
  function chapters(film) {
    var out = [];
    var t = 0;
    film.shots.forEach(function (s, i) {
      if (s.ch || !i) out.push({ i: i, name: s.ch || "", t0: t, t1: 0 });
      t += s.dur;
      out[out.length - 1].t1 = t;
    });
    return out;
  }
  Cn.chapter = function (dir) {
    if (!cur || !cur.chaps) return;
    var c = cur.chaps;
    var k = 0;
    c.forEach(function (q, i) {
      if (cur.t >= q.t0 - 0.01) k = i;
    });
    if (dir > 0) k++;
    else if (cur.t - c[k].t0 < 1.6) k--;
    if (k >= c.length) return finish(true);
    Cn.seek(c[Math.max(0, k)].i);
  };
  function camStep(camera, sdt, setFov, baseFov) {
    if (!cur) return false;
    var dt = W.cine.real === undefined ? sdt : W.cine.real;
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
      var ni = usable(cur.i + 1);
      for (var sk = cur.i + 1; sk < ni; sk++) cur.t += cur.film.shots[sk].dur;
      startShot(ni);
      s = cur.film.shots[cur.i];
      cur.st = Math.min(left, 0.1);
    }
    var ctx = cur.ctx;
    var k = clamp(cur.st / s.dur, 0, 1);
    if (cur.slow > 0) {
      cur.slow -= dt;
      if (cur.slow <= 0) W.cine.ts = 1;
    }
    if (!dt) sdt = 0;
    ctx.tick(dt, sdt);
    if (!cur) return false;
    if (s.upd) s.upd(ctx, cur.st, k, sdt, dt);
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
    if (cur.chaps)
      cur.chaps.forEach(function (q) {
        var w = clamp((cur.t - q.t0) / (q.t1 - q.t0), 0, 1);
        if (w !== q.w) q.e.style.transform = "scaleX(" + (q.w = w).toFixed(3) + ")";
        var on = w > 0 && w < 1;
        if (on !== q.on) q.d.classList.toggle("on", (q.on = on));
      });
    else ui.prog.style.width = ((cur.t / cur.total) * 100).toFixed(1) + "%";
    transStep();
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
    ui.nav.hidden = !film.chapters;
    ui.bar.innerHTML = film.chapters ? "" : "<i></i>";
    ui.prog = ui.bar.firstChild;
    if (film.chapters) {
      cur.chaps = chapters(film);
      cur.chaps.forEach(function (q) {
        var d = doc.createElement("span");
        d.style.flexGrow = (q.t1 - q.t0).toFixed(2);
        d.innerHTML = "<i></i><em>" + q.name + "</em>";
        ui.bar.appendChild(d);
        q.e = d.firstChild;
        q.d = d;
      });
      // zu lange Namen verstecken sich, bis ihr Kapitel läuft
      cur.chaps.forEach(function (q) {
        if (q.d.lastChild.offsetWidth + 4 > q.d.clientWidth) q.d.classList.add("tight");
      });
      voiceBtn();
    }
    if (film.music && A) A.music(film.music, film.level === undefined ? 2 : film.level);
    startShot(0);
    return true;
  };
  function finish(skipped) {
    if (!cur) return;
    var f = cur.film;
    if (cur.ctx) endShot();
    A.hush();
    drawTr(null);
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
    shot = usable(shot);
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
  // Zeigefinger (iPad) und Mauszeiger (Computer)
  var HAND = '<svg viewBox="0 0 64 76"><path d="M23 6c4 0 7 3 7 7v18l3-1c4-1 7 1 8 4 4-1 7 1 8 4 5-1 9 2 9 7v11c0 11-8 19-19 19h-5c-6 0-10-2-14-7L6 53c-2-3-2-7 1-9s7-1 9 1V13c0-4 3-7 7-7z" fill="#ffe0bd" stroke="#150a2c" stroke-width="4.5" stroke-linejoin="round"/><path d="M33 33v10M42 36v8M50 40v6" stroke="#c98f62" stroke-width="3.5" stroke-linecap="round" fill="none"/></svg>';
  var ARROW = '<svg viewBox="0 0 64 76"><path d="M10 5l40 36H33l10 22-10 5-10-23-13 12z" fill="#fff" stroke="#150a2c" stroke-width="5" stroke-linejoin="round"/></svg>';
  function eggMesh(col, spot, id) {
    var g = new THREE.Group();
    var real = id && IM.Assets && IM.Assets.model(THREE, "ei" + id, X.Q === undefined ? 2 : X.Q);
    if (real) {
      g.add(real);
      g.userData.shell = real;
      return g;
    }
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

  /** Bausteine für film3d.js und scenes3d.js */
  Cn.kit = function () {
    if (!THREE && !libs()) return null;
    return { X: X, T: THREE, W: W, U: U, G: G, F: F, Mdl: Mdl, S: S, Vx: Vx, A: A, BAR: BAR, EASE: EASE, STAGE_Y: STAGE_Y, lerp: lerp, clamp: clamp, sfx: sfx, esc: esc, hexCss: hexCss, parseCol: parseCol, coin: coin, key: key, slamVar: function (k, v) {
      ui.slam.style.setProperty(k, v);
    }, small: small };
  };

  /** from: bei diesem Kapitel anfangen */
  Cn.intro = function (onEnd, from) {
    if (!libs() || !Cn.introShots) return false;
    if (IM.Fight && IM.Fight.active && IM.Fight.active()) {
      U.toast("⚔️ Erst das Duell beenden, dann kannst du das Video ansehen.", "warn");
      return false;
    }
    var list = Cn.introShots();
    var ok = Cn.play({
      shots: list,
      me: false,
      chapters: true,
      music: "film",
      day: 0.3,
      level: 1,
      cls: "film",
      endFlash: "rgba(255,255,255,.35)",
      onEnd: function (skipped) {
        S.cheer(0);
        Vx.dark(0, 0);
        W.hideMarket = false;
        if (A) A.setOpt("film", 3);
        if (onEnd) onEnd(skipped);
      },
    });
    if (ok && from)
      for (var i = 0; i < list.length; i++)
        if (list[i].ch === from || (list[i].cap && list[i].cap.t && list[i].cap.t.indexOf(from) >= 0)) {
          Cn.seek(i);
          break;
        }
    return ok;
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
      (seen ? '<button class="ts-film" type="button">🎬 Video-Anleitung' + (A.opts.film < 3 ? ' <i class="ts-new">NEU</i>' : "") + "</button>" : '<div class="ts-hint">🎬 Zuerst zeigt dir ein kurzer Film, wie alles geht</div>') +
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
              Vx.dark(0, 0);
            },
          },
        ],
        me: false,
        endFlash: "rgba(255,255,255,.4)",
      },
      true,
      function () {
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
              var e = eggMesh(eggColor, spot, list.egg);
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
            la: [0, STAGE_Y + 5, 0],
            ease: "out",
            fov: [70, 54],
            enter: function (c) {
              c.stage(best.Color || 0xffc83a, 0x1a0a4a);
              c.at(0.1, function () {
                Cn.slow(0.35, 0.4);
              });
              Vx.fireball(0, STAGE_Y + 3.4, -0.6, 4.6, { color: col, dark: 0x1a0a2a, life: 0.55, rise: 1.4 });
              Vx.flare(0, STAGE_Y + 3.4, 1, 24, { color: 0xffffff, life: 0.3 });
              Vx.sparks(0, STAGE_Y + 3.4, 0, 60, [col, 0xffffff, 0xffd24a], { speed: 17, up: 12, life: 0.9, size: 0.42 });
              Vx.shake(0.55);
              sfx("boom");
              Vx.debris(0, STAGE_Y + 3, 0, 14, { color: eggColor, speed: 11, up: 18, size: 0.5, floor: STAGE_Y + 0.2 });
              Vx.shock(0, 0, 12, col, 0.7, STAGE_Y + 0.1);
              Vx.flare(0, STAGE_Y + 4.4, -2, 30, { color: col, life: 4, hold: true, spin: 0.6 });
              sfx("shatter");
              sfx("ult", 0.8);
              sfx("sparkle");
              c.pets = list.slice(0, 5).map(function (p, i) {
                if (!p.Id || !IM.Pets3D.has(p.Id)) {
                  var s = emojiSprite(p.Icon, i ? 2.6 : 5);
                  c.add(s);
                  return { g: s, k: i ? 2.6 : 5, y: i ? 3.6 : 4.6 };
                }
                var a = c.pet(p.Id, 0, STAGE_Y + 0.05, 0, 0, 0.01);
                a.joy = true;
                return { g: a.g, a: a, k: i ? 0.8 : 1.75, y: 0.05 };
              });
              Cn.slam('<span style="color:' + esc(best.Color || "#fff") + '">' + esc(best.RarityName || "") + "</span><br>" + esc(best.Name), "loot wht");
            },
            upd: function (c, t) {
              var g = EASE.expo(clamp(t / 0.6, 0, 1));
              c.pets.forEach(function (s, i) {
                s.g.scale.setScalar(s.k * g + 0.01);
                if (!i) {
                  s.g.position.set(0, STAGE_Y + s.y, 0.5);
                  if (s.a) {
                    s.a.joy = t < 1.5;
                    s.g.rotation.y = (1 - EASE.out(clamp(t / 1.1, 0, 1))) * 9 + Math.sin(t * 2) * 0.25;
                  }
                } else {
                  var a = (i / 4) * 6.283 + t * 1.2;
                  s.g.position.set(Math.cos(a) * 6 * g, STAGE_Y + s.y, Math.sin(a) * 4 * g);
                  s.g.rotation.y = -a;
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
              l.set(0, STAGE_Y + 5.6, 0);
              o.fov = lerp(70, 54, EASE.out(k));
            },
            enter: function (c) {
              c.stage(colS, 0x1a0a4a);
              var a = figure(c);
              c.a = a;
              if (!br) {
                a.play("slam", 0.7);
                a.mode = "victory";
              } else a.g.scale.setScalar(1.15);
              c.at(0.12, function () {
                Cn.slow(0.3, 0.45);
              });
              Vx.explosion(0, STAGE_Y + 3, -1, 6, col, { air: true, hot: 0xffffff });
              Vx.shock(0, 0, 13, col, 0.8, STAGE_Y + 0.1);
              Vx.aura(function () {
                return { x: 0, y: STAGE_Y, z: 0 };
              }, col, { life: 2.6, h: 10, r: 3.2 });
              Vx.shake(1);
              sfx("ult");
              sfx("crowd");
              Cn.slam('<span style="color:' + esc(colS) + '">' + esc(rd ? rd.Name : "") + "</span><br>" + esc(br ? br.Name : m.Name || "Manager"), "loot wht");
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
              Cn.slam("<small>NEUE KRAFT</small>" + P.Icon + " " + esc(P.Name), "loot wht", 1500);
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
