/*
  dig3d.js - Hack-Spiel im richtigen Moment
  =========================================
  IM.Dig.start(o): ein Ring zieht sich zusammen; wer tippt, wenn er genau auf
  dem Kreis liegt, trifft perfekt. Gilt für die Himmelskristalle.
  Steuerung: irgendwo tippen, Leertaste, E oder Enter.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Play) return;
  var Pl = IM.Play;
  var E = IM.Extra;
  var doc = root.document;
  var Dg = {};
  IM.Dig = Dg;
  var X = null;
  var T = null;
  var o = null; // laufendes Spiel
  var pv = null;

  function sfx(n, v) {
    IM.Audio.sfx(n, v === undefined ? 0.6 : v);
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function buzz(ms) {
    if (!root.navigator.vibrate) return;
    try {
      root.navigator.vibrate(ms);
    } catch (e) {
      /* egal */
    }
  }
  /**
   * o: { x,y,z  Mitte des Brockens; px,py,pz,face  Platz der Figur; hits, slow, fast  Zahl und Tempo;
   *      w,h  Trefferfläche; color; cam: [dx,dy,dz]; chip(q,n)  Treffer; reward(stars, score) -> Html; end() }
   */
  Dg.start = function (cfg) {
    if (Pl.mode() || Pl.busy() || !Pl.ready()) return false;
    X = Pl.X;
    T = X.THREE;
    if (!pv) pv = new T.Vector3();
    o = { c: cfg, i: 0, t: -0.7, dur: cfg.slow, sum: 0, perf: 0, combo: 0, res: [], sw: 1, st: "play", kick: 0, off: [0, 0], cp: null, tap: false, learn: Pl.seen("digtut") ? 0 : 2 };
    var P = X.player;
    P.p.set(cfg.px, cfg.py, cfg.pz);
    P.v.set(0, 0, 0);
    P.face = cfg.face;
    P.speed = 0;
    var hand = P.model.userData.limbs && P.model.userData.limbs.wrR;
    if (hand && IM.Models.pickaxe) {
      o.pick = IM.Models.pickaxe();
      hand.add(o.pick);
    }
    var el = doc.createElement("div");
    el.id = "digHud";
    var pips = "";
    for (var i = 0; i < cfg.hits; i++) pips += "<i></i>";
    el.innerHTML = '<div class="dg-ring"><div class="dg-in"></div><div class="dg-out"></div><b></b><span class="tap-hand">👆</span></div><div class="dg-bot"><div class="dg-tip">Tippe, wenn sich die Ringe treffen!</div><div class="dg-pips">' + pips + '</div></div><button class="btn btn-small btn-red dg-x">✖</button><div class="dg-end"></div>';
    doc.getElementById("app").appendChild(el);
    el.querySelector(".dg-x").addEventListener("click", stop);
    o.el = el;
    o.ring = el.querySelector(".dg-ring");
    o.out = el.querySelector(".dg-out");
    o.word = el.querySelector(".dg-ring b");
    if (o.learn) tip("Der weiße Ring wird kleiner. Warte, bis er genau passt …");
    aim();
    Pl.setMode({ id: "dig", code: 9, clean: true, abort: stop, step: step, cam: cam, pose: pose });
    doc.body.classList.add("digging");
    sfx("whoosh", 0.5);
    return true;
  };
  function stop() {
    if (!o) return;
    var c = o.c;
    if (o.pick && o.pick.parent) o.pick.parent.remove(o.pick);
    if (o.el.parentNode) o.el.parentNode.removeChild(o.el);
    o = null;
    doc.body.classList.remove("digging");
    Pl.setMode(null);
    X.player.onGround = true;
    if (c.end) c.end();
  }
  Dg.stop = stop;
  Dg.active = function () {
    return !!o;
  };
  function tip(t, hot) {
    var e = o.el.querySelector(".dg-tip");
    if (e.textContent !== t) e.textContent = t;
    e.classList.toggle("hot", !!hot);
  }
  /** nächste Trefferstelle */
  function aim() {
    var c = o.c;
    o.off = [(Math.random() - 0.5) * c.w, (Math.random() - 0.5) * c.h];
  }
  function pose() {
    // u = 0 ist der Aufprall, -0.35 = Hacke oben
    var u = o.sw < 0.07 ? -0.16 + (o.sw / 0.07) * 0.16 : o.sw < 0.16 ? 0 : o.sw < 0.5 ? ((o.sw - 0.16) / 0.34) * 0.65 : 0.65 + Math.sin(X.clock() * 5) * 0.012;
    if (o.st === "end") return { mode: "victory", t: o.t };
    return { mode: "dig", t: (Math.PI / 2 + u * Math.PI * 2) / 1.6 };
  }
  function press() {
    if (!o) return;
    if (o.st === "end") {
      if (o.t > 1.4) stop();
      return;
    }
    if (o.t > -0.25 && o.sw > 0.2) o.tap = true;
  }
  function hit(q) {
    // q: 2 perfekt, 1 gut, 0 daneben
    var c = o.c;
    var V = IM.Vfx;
    var right = Math.cos(c.face);
    var hx = c.x + o.off[0] * right;
    var hy = c.y + o.off[1];
    var hz = c.z - o.off[0] * Math.sin(c.face);
    o.sw = 0;
    o.res.push(q);
    o.sum += [0, 0.6, 1][q];
    if (q === 2) o.perf++;
    o.combo = q ? o.combo + 1 : 0;
    var w = o.word;
    w.className = "q" + q;
    w.textContent = q === 2 ? (o.combo > 2 ? "PERFEKT x" + o.combo : "PERFEKT!") : q ? "Gut!" : "Daneben!";
    void w.offsetWidth;
    w.className = "q" + q + " go";
    o.ring.classList.remove("ok");
    if (q === 2) o.ring.classList.add("ok");
    var pip = o.el.querySelectorAll(".dg-pips i")[o.i];
    if (pip) pip.className = "q" + q;
    o.last = q;
    if (o.learn) {
      o.learn--;
      o.ring.classList.remove("now");
      tip(o.learn ? "Super! Und noch einmal …" : "Perfekt! Jetzt ohne Hilfe.");
      if (!o.learn) Pl.note("digtut");
    } else if (o.i === 3) tip("Tippe, wenn sich die Ringe treffen!");
    root.setTimeout(function () {
      if (!o) return;
      if (V && q) {
        V.sparks(hx, hy, hz, q === 2 ? 26 : 12, [0xffffff, c.color], { speed: q === 2 ? 13 : 8, up: 6, life: 0.6 });
        if (q === 2) V.flare(hx, hy, hz, 7, { color: c.color, life: 0.28 });
        V.debris(hx, hy, hz, q === 2 ? 8 : 4, { color: c.color, em: c.color, ei: 0.35, size: 0.42, speed: 9, up: 14, floor: c.py + 0.1, life: 1.2 });
      } else Pl.dust(5, hx, hy, hz, 4, 1);
      X.cam.shake = 0;
      o.kick = q === 2 ? 1 : q ? 0.55 : 0.2;
      if (q) {
        sfx("block", 0.75);
        sfx(q === 2 ? "coins" : "tick", 0.4 + Math.min(0.4, o.combo * 0.05));
      } else sfx("heavy", 0.35);
      buzz(q === 2 ? 45 : q ? 20 : 8);
      if (c.chip) c.chip(q, o.res.length);
    }, 65);
    o.i++;
    // mit jeder Serie etwas schneller
    o.dur = Math.max(c.fast, c.slow - (c.slow - c.fast) * (o.i / c.hits) * 0.8 - o.combo * 0.02);
    o.t = -0.42;
    if (o.i >= c.hits) {
      o.st = "wait";
      o.t = 0;
    }
  }
  function step(dt) {
    var P = X.player;
    var c = o.c;
    P.p.set(c.px, c.py, c.pz);
    P.v.set(0, 0, 0);
    P.face = c.face;
    if (o.st === "end") {
      // zum Jubeln zur Kamera drehen
      var j = c.jubel || c.cam;
      var da = Math.atan2(j[0], j[2]) - c.face;
      P.face += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, o.t * 2.6);
    }
    P.speed = 0;
    P.onGround = true;
    o.t += dt;
    o.sw += dt;
    o.kick = Math.max(0, o.kick - dt * 3.4);
    if (o.st === "play") {
      // Ring auf die Trefferstelle legen
      pv.set(c.x + o.off[0] * Math.cos(c.face), c.y + o.off[1], c.z - o.off[0] * Math.sin(c.face)).project(X.camera);
      var W = root.innerWidth;
      var H = root.innerHeight;
      o.ring.style.transform = "translate(" + clamp(((pv.x + 1) / 2) * W, W * 0.2, W * 0.8).toFixed(1) + "px," + clamp(((1 - pv.y) / 2) * H, H * 0.2, H * 0.66).toFixed(1) + "px)";
      if (o.t >= 0 && !o.vis) {
        o.vis = true;
        aim();
        o.ring.classList.add("on");
        o.ring.classList.remove("ok");
      }
      // beim allerersten Mal bleibt der Ring stehen, bis man tippt
      if (o.learn) {
        if (o.tap && o.t < o.dur) {
          o.tap = false;
          tip("Noch nicht! Warte, bis der Ring genau passt …");
        }
        if (o.t >= o.dur) {
          o.t = o.dur;
          o.ring.classList.add("now");
          tip(IM.UI.touch ? "JETZT TIPPEN!" : "JETZT KLICKEN!", true);
        }
      }
      var k = Math.max(0, o.t) / o.dur; // 1 = genau auf dem Kreis
      var s = k < 1 ? 1 + 2.1 * (1 - k) : Math.max(0.35, 1 - (k - 1) * 1.8);
      o.out.style.transform = "scale(" + s.toFixed(3) + ")";
      o.out.style.opacity = o.t < 0 ? 0 : Math.min(1, k * 4);
      var diff = (o.t - o.dur) * 1000;
      if (o.tap) {
        o.tap = false;
        if (o.t > 0.12) {
          var a = Math.abs(diff);
          o.vis = false;
          o.ring.classList.remove("on");
          hit(a < 85 ? 2 : a < 190 ? 1 : 0);
        }
      } else if (diff > 210) {
        o.vis = false;
        o.ring.classList.remove("on");
        hit(0);
      }
      return;
    }
    if (o.st === "wait" && o.t > 0.55) finish();
  }
  function finish() {
    var c = o.c;
    var V = IM.Vfx;
    var score = o.sum / c.hits;
    var stars = score >= 0.88 ? 3 : score >= 0.55 ? 2 : 1;
    o.st = "end";
    o.t = 0;
    o.sw = 9;
    if (V) {
      V.debris(c.x, c.y, c.z, 16, { color: c.color, em: c.color, ei: 0.4, size: 0.8, speed: 14, up: 20, floor: c.py + 0.1, life: 1.8 });
      V.flare(c.x, c.y, c.z, 11, { color: c.color, life: 0.4 });
      V.shock(c.x, c.z, 13, c.color, 0.7, c.py + 0.12);
      V.sparks(c.x, c.y, c.z, 50, [0xffffff, c.color, 0xffe07a], { speed: 17, up: 11, life: 1.1 });
    }
    o.kick = 1.3;
    sfx("boom", 0.7);
    sfx("shatter", 0.7);
    sfx(stars === 3 ? "fanfare" : "coins", 0.8);
    buzz(120);
    if (o.pick && o.pick.parent) o.pick.parent.remove(o.pick);
    var html = c.reward(stars, score);
    var s = "";
    for (var i = 0; i < 3; i++) s += '<i class="' + (i < stars ? "on" : "") + '" style="animation-delay:' + (0.15 + i * 0.16) + 's">★</i>';
    o.el.classList.add("over");
    o.el.querySelector(".dg-end").innerHTML = '<div class="dg-stars">' + s + "</div><b>" + (o.perf === c.hits ? "ALLES PERFEKT!" : ["Geschafft!", "Stark!", "Meisterhaft!"][stars - 1]) + "</b><span>" + html + "</span><small>Tippen zum Weitermachen</small>";
    if (stars === 3) IM.UI.confetti(90);
    var me = o;
    root.setTimeout(function () {
      if (o === me) stop();
    }, 4200);
  }
  function cam(camera, dt, setFov, base) {
    var c = o.c;
    var k = o.st === "end" ? Math.min(1, o.t * 1.4) : 0;
    k = k * k * (3 - 2 * k);
    var W = o.wc || (o.wc = new T.Vector3());
    var L = o.wl || (o.wl = new T.Vector3());
    W.set(c.px + c.cam[0], c.py + c.cam[1], c.pz + c.cam[2]);
    L.set(c.x * 0.6 + c.px * 0.4, c.y * 0.75 + (c.py + 3) * 0.25, c.z * 0.6 + c.pz * 0.4);
    if (k > 0) {
      // zum Jubeln vor die Figur
      var f = c.jubel || [c.cam[0] * 0.9, 4.6, c.cam[2] * 0.75];
      W.x += (c.px + f[0] - W.x) * k;
      W.y += (c.py + f[1] - W.y) * k;
      W.z += (c.pz + f[2] - W.z) * k;
      L.x += (c.px - L.x) * k * 0.7;
      L.y += (c.py + 3.6 - L.y) * k;
      L.z += (c.pz - L.z) * k * 0.7;
    }
    if (!o.cp) {
      o.cp = camera.position.clone();
      o.cl = L.clone();
    }
    o.cp.lerp(W, Math.min(1, dt * 5));
    o.cl.lerp(L, Math.min(1, dt * 7));
    camera.position.copy(o.cp);
    if (o.kick > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.4 * o.kick;
      camera.position.y += (Math.random() - 0.5) * 0.4 * o.kick;
    }
    camera.lookAt(o.cl);
    setFov(base - 12 - o.kick * 5);
    return true;
  }
  root.addEventListener("pointerdown", function (e) {
    if (!o || (e.target && e.target.closest && e.target.closest("button"))) return;
    press();
  }, true);
  root.addEventListener("keydown", function (e) {
    if (!o || e.repeat) return;
    if (/^(Space|KeyE|Enter)$/.test(e.code)) press();
    else if (e.code === "Escape" || e.code === "KeyQ") stop();
  });
  /** für Tests */
  Dg._o = function () {
    return o;
  };
  Dg._press = press;
})(typeof window !== "undefined" ? window : globalThis);
