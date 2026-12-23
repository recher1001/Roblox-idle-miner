/*
  street.js - Basen-Straße und gemeinsames Laufband
  ==================================================
  Rechts und links vom eigenen Grundstück stehen acht Basen am Laufband. Jeder
  Mitspieler wohnt für ALLE an derselben Stelle, freie Basen bewohnen Nachbarn
  (Bots). Manager kann man aus fremden Basen tragen und in die eigene bringen.
  Auf dem Laufband sehen alle dieselben Manager: Einer im Raum schickt sie
  hinein (wer am längsten da ist), Käufe sieht jeder.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  if (!IM || !IM.Raid || !IM.Brawl || !IM.Play) return;
  var G = IM.Game;
  var F = IM.Formulas;
  var C = IM.Config;
  var R = IM.Raid;
  var Br = IM.Brawl;
  var Pl = IM.Play;
  var Mdl = IM.Models;
  var St = {};
  IM.Street = St;

  var SLOTS = IM.Scenery ? IM.Scenery.BASES : [];
  var COL = [0xf2513e, 0x3a86ff, 0xffb01f, 0x8a5bff, 0x20b87a, 0xff62ac, 0x18b4cc, 0xf5822a];
  var PED = [[-6.4, -0.6], [6.4, -0.6], [-6.4, 7], [6.4, 7]]; // Podeste in der Basis
  var PAD_Z = 3; // Mitte der Basis: hierher tragen
  var LOCK = 60;
  var LOCK_CD = 210;
  var X = null;
  var peds = [];
  var occ = []; // wer wohnt wo: { k: "me" | "peer" | "bot", id, p, i }
  var labs = [];
  var domes = [];
  var pad = null;
  var acc = 0;
  var lockAt = 0;

  function esc(s) {
    return IM.UI.h.esc(String(s));
  }
  function now() {
    return Date.now() / 1000;
  }
  function peersOn() {
    var ps = IM.Net && IM.Net.peers ? IM.Net.peers() : {};
    return Object.keys(ps)
      .filter(function (id) {
        return ps[id].name;
      })
      .map(function (id) {
        return ps[id];
      });
  }
  function myId() {
    return (IM.Net && IM.Net.selfId) || "zzzzzzzzzzzz";
  }
  function inMain() {
    return !(IM.Zones && IM.Zones.cur);
  }

  // ------------------------------------------------------------------
  // Wer ist schon länger da? (für Basen und Laufband)
  // ------------------------------------------------------------------
  var born = now();
  St.age = function () {
    return now() - born;
  };
  function ageOf(p) {
    return p.up === undefined ? -1 : p.up + (now() - p.upAt);
  }
  /** true, wenn der Mitspieler Vorrang hat */
  function elder(p) {
    var d = ageOf(p) - St.age();
    return Math.abs(d) > 4 ? d > 0 : p.id < myId();
  }

  // ------------------------------------------------------------------
  // Basen verteilen
  // ------------------------------------------------------------------
  St.slot = -1;
  function pickSlot() {
    var taken = {};
    peersOn().forEach(function (p) {
      if (p.slot >= 0) taken[p.slot] = true;
    });
    for (var i = 0; i < SLOTS.length; i++) if (!taken[i]) return i;
    return -1;
  }
  function assign() {
    var clash = St.slot < 0;
    peersOn().forEach(function (p) {
      if (St.slot >= 0 && p.slot === St.slot && elder(p)) clash = true;
    });
    if (clash) {
      var s = pickSlot();
      if (s !== St.slot) {
        var was = St.slot;
        St.slot = s;
        if (IM.Net && IM.Net.sendNow) IM.Net.sendNow();
        if (was >= 0 && s >= 0 && IM.UI) IM.UI.news("🏠 Deine Basis ist umgezogen: Jemand war vor dir da.", "info");
      }
    }
    var out = SLOTS.map(function (_, i) {
      return { k: "bot", i: i };
    });
    peersOn().forEach(function (p) {
      var o = out[p.slot];
      if (!o || (o.k === "peer" && ageOf(o.p) > ageOf(p))) return;
      out[p.slot] = { k: "peer", id: p.id, p: p, i: p.slot };
    });
    // Alles voll? Dann steht die eigene Basis nur für mich ganz außen
    out[St.slot >= 0 ? St.slot : SLOTS.length - 1] = { k: "me", i: St.slot >= 0 ? St.slot : SLOTS.length - 1 };
    occ = out;
  }
  St.occ = function () {
    return occ;
  };
  function mine() {
    for (var i = 0; i < occ.length; i++) if (occ[i].k === "me") return i;
    return 0;
  }
  function bot(i) {
    return R.NEIGH[i];
  }

  // ------------------------------------------------------------------
  // Aufbau
  // ------------------------------------------------------------------
  var sides = [];
  var tuch = []; // je Basis: eingefärbte Teile (Dach, Fahnen, Teppich)
  /** Basis i umfärben; null = Farbe des Platzes */
  St.paint = function (i, c) {
    var t = tuch[i];
    c = c === null || c === undefined ? COL[i] : c;
    if (!t || t.c === c) return;
    t.c = c;
    t.l.forEach(function (e) {
      e[0].setColorAt(e[1], new X.THREE.Color(c));
      e[0].instanceColor.needsUpdate = true;
    });
  };
  St.mine = function () {
    return mine();
  };
  function build() {
    var T = X.THREE;
    var As = IM.Assets;
    var mats = As.mats(T, X.Q);
    var cloth = X.Q > 0 ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide }) : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    [-1, 1].forEach(function (sd) {
      var idx = [];
      SLOTS.forEach(function (b, i) {
        if (b.x * sd > 0) idx.push(i);
      });
      var S = { list: [], c: new T.Vector3((SLOTS[idx[0]].x + SLOTS[idx[idx.length - 1]].x) / 2, 5, SLOTS[0].z), r: 62 };
      function inst(name, at, tint) {
        ["std", "glow", "metal", "gloss", "fix"].forEach(function (part) {
          var g = As.has(name) && As.geo(T, name, part);
          if (!g) return;
          var m = new T.InstancedMesh(g, tint ? cloth : mats[part] || mats.std, at.length);
          var M = new T.Matrix4();
          var c = new T.Color();
          at.forEach(function (a, n) {
            M.makeRotationY(a.ry || 0);
            if (a.s) M.scale(new T.Vector3(a.s, a.s, a.s));
            M.setPosition(a.x, a.y || 0, a.z);
            m.setMatrixAt(n, M);
            c.setHex(tint ? tint(a) : 0xffffff);
            m.setColorAt(n, c);
            if (tint) (tuch[a.i] = tuch[a.i] || { c: COL[a.i], l: [] }).l.push([m, n]);
          });
          m.frustumCulled = false;
          m.castShadow = X.Q >= 1 && part !== "glow";
          m.receiveShadow = X.Q >= 1 && part !== "glow";
          X.scene.add(m);
          S.list.push(m);
        });
      }
      var at = idx.map(function (i) {
        return { x: SLOTS[i].x, z: SLOTS[i].z, i: i };
      });
      inst("basis", at);
      inst("basisTuch", at, function (a) {
        return COL[a.i];
      });
      var pd = [];
      at.forEach(function (a) {
        PED.forEach(function (q) {
          pd.push({ x: a.x + q[0], y: 0.24, z: a.z + q[1], s: 0.86 });
        });
      });
      inst("pedestal", pd);
      sides.push(S);
    });
    SLOTS.forEach(function (b, i) {
      function so(x0, y0, z0, x1, y1, z1, o) {
        IM.World.addSolid(b.x + x0, y0, b.z + z0, b.x + x1, y1, b.z + z1, o || { noRay: true });
      }
      so(-12, -1, -13.7, 12, 0.32, 13.7);
      so(-9.8, 0, -13, 9.8, 9, -6.4);
      so(-11.9, 0, -6.4, -10.6, 3.6, 13.4);
      so(10.6, 0, -6.4, 11.9, 3.6, 13.4);
      so(-11.9, 0, 12.4, -4.4, 3.4, 13.5);
      so(4.4, 0, 12.4, 11.9, 3.4, 13.5);
      PED.forEach(function (q, j) {
        so(q[0] - 1.8, 0, q[1] - 1.8, q[0] + 1.8, 1.7, q[1] + 1.8);
        peds.push({ s: i, j: j, x: b.x + q[0], y: 1.68, z: b.z + q[1], face: q[0] < 0 ? 0.35 : -0.35, sig: "", g: null, m: null });
      });
      labs.push(X.addLabel("wl-base", "", b.x, 13.2, b.z + 13, 150));
    });
    pad = new T.Mesh(new T.RingGeometry(4.0, 4.9, 40), new T.MeshBasicMaterial({ color: 0x5affa0, transparent: true, opacity: 0.6, depthWrite: false }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.46;
    X.scene.add(pad);
    for (var i = 0; i < SLOTS.length; i++) neighbour(i);
    if (IM.Haus) IM.Haus.init(X);
    buildSigns();
  }

  // ------------------------------------------------------------------
  // Nachbarn (Bots) stehen vor ihrer Basis
  // ------------------------------------------------------------------
  var men = [];
  function neighbour(i) {
    var b = SLOTS[i];
    var n = bot(i);
    men[i] = Br.mob({
      id: "nachbar" + i,
      zone: "",
      name: n.Name,
      icon: n.Icon,
      x: b.x + (i % 2 ? -3 : 3),
      z: b.z + 16.5,
      lv: n.Lv,
      speed: 14 + n.Lv * 0.3,
      roam: 5,
      see: 0,
      hostile: false,
      leash: 230,
      respawn: 14,
      sec: 5,
      xp: 3 + n.Lv,
      shout: ["He! Das ist meiner!", "Halt! Dieb!", "Bleib sofort stehen!"][i % 3],
      look: Mdl.lookFor(7100 + i * 37, ["Common", "Rare", "Epic", "Rare"][i % 4], { miner: i % 3 !== 1 }),
      off: function () {
        return !occ[i] || occ[i].k !== "bot";
      },
    });
  }

  // ------------------------------------------------------------------
  // Manager auf den Podesten
  // ------------------------------------------------------------------
  function offerOf(pd) {
    var o = occ[pd.s];
    if (!o) return null;
    if (o.k === "bot") {
      var of = (R.offers()[R.RIVALS.length + pd.s] || [])[pd.j];
      return of && !R.data().Taken[of.key] ? of : null;
    }
    var info = o.k === "me" ? myInfo : o.p.raid;
    return (info && info.m[pd.j]) || null;
  }
  var myInfo = null;
  function safeOf(o) {
    if (o.k === "bot") return 0;
    var i = o.k === "me" ? myInfo : o.p.raid;
    return i ? i.s : 1;
  }
  function clearPed(pd) {
    if (!pd.g) return;
    X.dynGroup.remove(pd.g);
    X.disposeTree(pd.g);
    X.removeLabel(pd.lab);
    pd.g = null;
  }
  function sync() {
    myInfo = R.cleanInfo(R.publicInfo());
    assign();
    var P = X.player.p;
    peds.forEach(function (pd) {
      var near = inMain() && Math.hypot(pd.x - P.x, pd.z - P.z) < (pd.g ? 125 : 110);
      var m = near && !pd.busy ? offerOf(pd) : null;
      var sig = m ? [m.Name, m.Rarity, m.Brainrot, m.Mutation, m.Look, m.Id || m.key].join("|") : "";
      pd.m = m;
      if (sig === pd.sig) return;
      pd.sig = sig;
      clearPed(pd);
      if (!m) return;
      pd.g = IM.World.managerFigure(m);
      pd.g.position.set(pd.x, pd.y, pd.z);
      pd.g.rotation.y = pd.face;
      X.dynGroup.add(pd.g);
      var rd = F.rarityDef(m.Rarity);
      var mu = F.mutationDef(m.Mutation);
      pd.lab = X.addLabel("wl-ped", '<b style="color:' + rd.Color + '">' + (mu ? mu.Icon + " " : "") + esc(m.Name) + "</b><span>" + esc(rd.Name) + "</span>", pd.x, pd.y + 7.3, pd.z, 34);
    });
    SLOTS.forEach(function (b, i) {
      var o = occ[i];
      var s = safeOf(o);
      var html =
        o.k === "me"
          ? "<b>🏠 Deine Basis</b><span>" + herz(IM.Haus ? IM.Haus.hearts() : 0) + (s === 2 ? "🌱 neu – geschützt" : s ? "🛡️ abgeschlossen" : "Hierher tragen!") + "</span>"
          : o.k === "peer"
            ? "<b>👤 " + esc(o.p.name) + "</b><span>" + herz(o.p.herz) + (s === 2 ? "🌱 neu – geschützt" : s ? "🛡️ abgeschlossen" : "Level " + o.p.level + " · Mitspieler") + "</span>"
            : "<b>" + bot(i).Icon + " " + esc(bot(i).Name) + "</b><span>Nachbar" + ((G.data.PlayerLevel || 1) < bot(i).Lv ? " · ab Level " + bot(i).Lv : "") + "</span>";
      var L = labs[i];
      if (L.sig !== html) {
        L.sig = html;
        L.el.innerHTML = html;
        L.el.classList.toggle("mine", o.k === "me");
        L.h = 0;
      }
      dome(i, s === 1);
      signText(i, o.k === "me" ? (IM.Net && IM.Net.myName ? IM.Net.myName() : "") || "Meine Basis" : o.k === "peer" ? o.p.name : bot(i).Name);
      if (IM.Haus && !(IM.Haus.isOpen() && o.k === "me")) {
        var hc = o.k === "me" ? IM.Haus.film || IM.Haus.code() : o.k === "peer" ? o.p.haus : IM.Haus.bot(i);
        St.paint(i, IM.Haus.colorOf(hc, i, null));
        IM.Haus.apply(i, hc, o.k === "me" && IM.Haus.film ? 0 : inMain() ? Math.hypot(P.x - b.x, P.z - b.z) : 999);
      }
    });
    var me = SLOTS[mine()];
    pad.position.x = me.x;
    pad.position.z = me.z + PAD_Z;
    if (Pl.places) placeMe.x = me.x;
  }

  // Holzschild am Tor mit dem Namen des Bewohners (alle acht auf einem Bild)
  var sign = null;
  function buildSigns() {
    var T = X.THREE;
    var cv = root.document.createElement("canvas");
    cv.width = 1024;
    cv.height = 1600;
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = 4;
    var P = [];
    var U = [];
    var I = [];
    SLOTS.forEach(function (b, i) {
      var y1 = 1 - i / 8;
      var y0 = 1 - (i + 1) / 8;
      P.push(b.x - 4, 7.72, b.z + 13.31, b.x + 4, 7.72, b.z + 13.31, b.x + 4, 9.24, b.z + 13.31, b.x - 4, 9.24, b.z + 13.31);
      U.push(0, y0, 1, y0, 1, y1, 0, y1);
      var k = i * 4;
      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.renderOrder = 1;
    X.scene.add(m);
    sign = { cv: cv, tex: tex, m: m, t: [] };
    var fs = root.document.fonts;
    if (fs && fs.load)
      fs.load("100px 'Lilita One'", "Basis").then(function () {
        sign.t = [];
      }, function () {});
  }
  function signText(i, name) {
    if (!sign || sign.t[i] === name) return;
    sign.t[i] = name;
    var c = sign.cv.getContext("2d");
    var y = i * 200;
    c.clearRect(0, y, 1024, 200);
    c.textAlign = "center";
    c.textBaseline = "middle";
    var px = 132;
    do {
      px -= 6;
      c.font = "400 " + px + "px 'Lilita One', 'Fredoka', sans-serif";
    } while (px > 50 && c.measureText(name).width > 930);
    c.lineJoin = "round";
    c.lineWidth = 16;
    c.strokeStyle = "#3a1c08";
    c.strokeText(name, 512, y + 106);
    var gr = c.createLinearGradient(0, y + 50, 0, y + 160);
    gr.addColorStop(0, "#fff0a8");
    gr.addColorStop(1, "#ffb52e");
    c.fillStyle = gr;
    c.fillText(name, 512, y + 102);
    sign.tex.needsUpdate = true;
  }
  function herz(n) {
    return n ? "❤️ " + n + " · " : "";
  }

  // Schutzkuppel über abgeschlossenen Basen
  var domeMat = null;
  function dome(i, on) {
    if (!on) {
      if (domes[i]) domes[i].visible = false;
      return;
    }
    if (!domes[i]) {
      var T = X.THREE;
      if (!domeMat) {
        domeMat = new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          uniforms: { uTime: X.time, uC: { value: new T.Color(0x4ac8ff) } },
          vertexShader: "varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vP=position;vec4 m=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}",
          fragmentShader:
            "uniform float uTime;uniform vec3 uC;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.2);float w=smoothstep(0.9,1.0,sin(vP.y*7.0-uTime*2.2)*0.5+0.5);gl_FragColor=vec4(uC*(0.8+f),0.07+f*0.5+w*0.10);}",
        });
      }
      var m = new T.Mesh(new T.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      m.scale.set(16.5, 15, 17.5);
      m.position.set(SLOTS[i].x, 0.3, SLOTS[i].z);
      m.renderOrder = 4;
      X.scene.add(m);
      domes[i] = m;
    }
    domes[i].visible = true;
  }

  // ------------------------------------------------------------------
  // Klauen
  // ------------------------------------------------------------------
  var run = null; // { pd, m, peer, bot, at }
  St.running = function () {
    return run;
  };
  St.goal = function () {
    if (!run || !X || !inMain()) return null;
    var b = SLOTS[mine()];
    return { x: b.x, y: 9, z: b.z + PAD_Z };
  };
  function needLv(pd) {
    var o = occ[pd.s];
    return o.k === "bot" ? bot(pd.s).Lv : C.Raid.MinLevel;
  }
  function prompt(P) {
    if (!X || !inMain() || !occ.length) return null;
    var best = null;
    if (!Br.carrying())
      peds.forEach(function (pd) {
        if (!pd.g || pd.busy || !pd.m || occ[pd.s].k === "me") return;
        var d = Math.hypot(P.x - pd.x, P.z - pd.z);
        if (d > 4.6 || P.y > 5 || (best && best.d < d)) return;
        var lv = needLv(pd);
        var low = (G.data.PlayerLevel || 1) < lv && !St.free;
        var back = pd.m.Stolen && pd.m.Stolen === IM.Net.myName();
        var shut = safeOf(occ[pd.s]) && !back;
        best = {
          id: "nb" + pd.s + "_" + pd.j,
          action: low ? "Erst ab Level " + lv : shut ? "Abgeschlossen" : back ? "Zurückholen" : "Klauen",
          object: F.managerIcon(pd.m) + " " + pd.m.Name,
          hold: low || shut ? 0 : 0.7,
          x: pd.x,
          y: pd.y + 4,
          z: pd.z,
          d: d,
          poor: low || !!shut,
          run: function () {
            grab(pd);
          },
        };
      });
    if (best) return best;
    if (!Br.carrying() && P.y < 4 && IM.Haus) {
      // am Tor: eigene Basis einrichten, fremden ein Herz geben
      for (var i = 0; i < SLOTS.length; i++) {
        var o = occ[i];
        var dg = Math.hypot(P.x - SLOTS[i].x, P.z - SLOTS[i].z - 12.5);
        if (dg > 4.4 || !o) continue;
        if (o.k === "me") return { id: "haus", action: "Einrichten", object: "🔨 Deine Basis", hold: 0, x: SLOTS[i].x, y: 5.4, z: SLOTS[i].z + 12.5, d: dg, run: function () { IM.Haus.open("hof"); } };
        return liked(i, o, dg);
      }
    }
    var b = SLOTS[mine()];
    var dm = Math.hypot(P.x - b.x, P.z - b.z - PAD_Z);
    if (dm < 4.6 && P.y < 4 && !Br.carrying()) {
      var s = myInfo ? myInfo.s : 0;
      if (s) return null;
      var w = Math.ceil(lockAt + LOCK_CD - now());
      return {
        id: "lock",
        action: w > 0 ? "Schloss lädt noch " + w + " s" : "Abschließen",
        object: "🔒 " + LOCK + " Sekunden Schutz",
        hold: w > 0 ? 0 : 0.4,
        x: b.x,
        y: 5,
        z: b.z + PAD_Z,
        d: dm,
        poor: w > 0,
        run: lock,
      };
    }
    return null;
  }
  function liked(i, o, d) {
    var who = o.k === "peer" ? o.p.name : bot(i).Name;
    var key = o.k === "peer" ? "@" + o.p.name : "bot" + i;
    if (!IM.Haus.canLike(key)) return null;
    return {
      id: "herz" + i,
      action: "Gefällt mir",
      object: "❤️ Basis von " + who,
      hold: 0,
      x: SLOTS[i].x,
      y: 5.4,
      z: SLOTS[i].z + 12.5,
      d: d,
      run: function () {
        IM.Haus.like(i, key, who, o.k === "peer" ? o.id : "");
      },
    };
  }
  function lock() {
    if (now() < lockAt + LOCK_CD) return;
    lockAt = now();
    R.data().Shield = Math.max(R.data().Shield, now() + LOCK);
    acc = 0;
    if (IM.Net && IM.Net.sendNow) IM.Net.sendNow();
    if (IM.Audio) IM.Audio.sfx("shatter", 0.4);
    IM.UI.toast("🔒 Abgeschlossen! " + LOCK + " Sekunden kann niemand rein.", "success");
  }
  function grab(pd) {
    var o = occ[pd.s];
    if (!pd.m || pd.busy || Br.carrying() || !o || o.k === "me") return;
    var lv = needLv(pd);
    if ((G.data.PlayerLevel || 1) < lv && !St.free) return IM.UI.toast("🔒 Das schaffst du ab Level " + lv + ".", "warn");
    if (G.data.Managers.length >= C.Managers.MaxOwned) return IM.UI.toast("🏠 Du hast keinen Platz für noch einen Manager.", "warn");
    if (o.k === "peer") {
      var why = R.grabPeer(o.id, pd.m.Id);
      if (why) return IM.UI.toast(why, "warn");
    }
    var m = pd.m;
    run = { pd: pd, m: m, at: now(), peer: o.k === "peer" ? o.id : "", bot: o.k === "bot" ? pd.s : -1 };
    pd.busy = true;
    acc = 0;
    Br.setCarry({
      g: IM.World.managerFigure(m),
      m: m,
      speed: 0.84,
      grip: 3,
      drop: lose,
    });
    if (run.bot >= 0 && men[run.bot]) {
      var h = men[run.bot];
      if (h.st !== "ko") {
        h.mad = true;
        h.st = "idle";
        h.t = 0.7;
        Br.say(h, h.o.shout, 2.5);
      }
    }
    if (IM.Audio) IM.Audio.sfx("gong", 0.5);
    IM.UI.toast("🥷 Schnell zu deiner Basis! Folge dem Pfeil.", "gold");
  }
  var runners = [];
  function lose(why) {
    var u = run;
    run = null;
    if (!u) return;
    u.pd.busy = false;
    u.pd.sig = "";
    if (u.peer) R.grabEnd(false);
    if (why === "leave") return;
    var g = IM.World.managerFigure(u.m);
    var p = X.player.p;
    g.position.set(p.x + 1.5, p.y, p.z + 1.5);
    X.dynGroup.add(g);
    runners.push({ g: g, tx: u.pd.x, tz: u.pd.z, t: 0, lab: X.addLabel("wl-mob", '<div class="wl-bubble">' + (why === "throw" ? "Aua! Ich geh wieder heim." : "Puh, gerettet!") + "</div>", p.x, p.y + 7, p.z, 70) });
    IM.UI.toast(why === "throw" ? "Losgelassen." : "😵 Fallen gelassen! Versuch es gleich nochmal.", "warn");
  }
  function tickRunners(dt, clock) {
    for (var i = runners.length - 1; i >= 0; i--) {
      var r = runners[i];
      r.t += dt;
      var g = r.g;
      var dx = r.tx - g.position.x;
      var dz = r.tz - g.position.z;
      var d = Math.hypot(dx, dz) || 1;
      if (r.t > 0.7) {
        g.position.x += (dx / d) * 21 * dt;
        g.position.z += (dz / d) * 21 * dt;
        g.rotation.y = Math.atan2(dx, dz);
      }
      g.position.y = IM.World.groundAt ? IM.World.groundAt(g.position.x, g.position.z) : 0;
      if (g.userData.limbs) {
        Mdl.animHuman(g, clock * 13, r.t > 0.7 ? "walk" : "getup", 1);
        Mdl.blendHuman(g, dt, 14);
      } else if (Mdl.animBrainrot) Mdl.animBrainrot(g, clock, true);
      r.lab.pos.set(g.position.x, g.position.y + 7.4, g.position.z);
      if (d < 3 || r.t > 12) {
        X.dynGroup.remove(g);
        X.disposeTree(g);
        X.removeLabel(r.lab);
        runners.splice(i, 1);
      }
    }
  }
  function arrive() {
    var u = run;
    run = null;
    Br.setCarry(null);
    u.pd.busy = false;
    u.pd.sig = "";
    if (u.bot >= 0 && men[u.bot]) men[u.bot].mad = false;
    var p = X.player.p;
    for (var i = 0; i < 26; i++) Pl.puff({ x: p.x, y: p.y + 4, z: p.z, vx: (Math.random() - 0.5) * 16, vy: 10 + Math.random() * 10, vz: (Math.random() - 0.5) * 16, s: 0.7, life: 1.3, c: [1, 0.8, 0.2], a: 1, g: 24 });
    if (u.peer) {
      R.grabEnd(true);
      IM.UI.toast("🏠 Geschafft! Der Manager packt noch seine Sachen …", "success");
      return;
    }
    R.data().Taken[u.m.key] = true;
    R.bring(u.m, bot(u.bot).Name);
    if (St.onSteal) St.onSteal(u.m, u.bot);
  }

  // Was Mitspieler gerade wegtragen, sieht jeder über ihrem Kopf
  var held = {};
  function tickHeld() {
    var seen = {};
    peersOn().forEach(function (p) {
      if (!(p.flags & 4) || !p.cr) return;
      var at = IM.World.remoteAt ? IM.World.remoteAt(p.id) : null;
      if (!at) return;
      seen[p.id] = true;
      var h = held[p.id];
      if (h && h.key !== p.cr.Id + p.cr.Name) {
        drop(p.id);
        h = null;
      }
      if (!h) {
        h = held[p.id] = { key: p.cr.Id + p.cr.Name, g: IM.World.managerFigure(p.cr) };
        h.g.rotation.order = "YXZ";
        h.g.scale.multiplyScalar(0.8);
        X.dynGroup.add(h.g);
      }
      h.g.position.set(at.x - Math.sin(at.ry) * 2, at.y + 7.6, at.z - Math.cos(at.ry) * 2);
      h.g.rotation.set(Math.PI / 2, at.ry, 0);
    });
    Object.keys(held).forEach(function (id) {
      if (!seen[id]) drop(id);
    });
  }
  function drop(id) {
    X.dynGroup.remove(held[id].g);
    X.disposeTree(held[id].g);
    delete held[id];
  }
  /** kurze Beschreibung des getragenen Managers für die anderen */
  St.netCarry = function () {
    var c = Br.carrying();
    var m = c && c.m;
    if (!m) return null;
    return { i: m.Id || "M1", n: String(m.Name).slice(0, 24), r: m.Rarity, b: m.Brainrot || "", u: m.Mutation || "", a: m.Area, k: m.Look || 0, o: "" };
  };

  /** nach Hause (z. B. wenn jemand klaut) */
  St.home = function () {
    if (!X) return [false, "Geht gerade nicht"];
    function go() {
      var b = SLOTS[mine()];
      IM.World.debug.teleport(b.x, 0.5, b.z + 20);
      X.player.face = Math.PI;
    }
    if (inMain()) go();
    else {
      IM.Zones.leave(true);
      root.setTimeout(go, 700);
    }
    return [true, "🏠 Deine Basis"];
  };

  // ------------------------------------------------------------------
  // Jedes Bild
  // ------------------------------------------------------------------
  var fr = null;
  var pm = null;
  var sph = null;
  St.tick = function (dt, clock) {
    if (!X) return;
    acc -= dt;
    if (acc < 0) {
      acc = 0.5;
      sync();
    }
    // ab und zu abgleichen, damit alle dasselbe an derselben Stelle sehen
    if (now() - allT > 15) {
      allT = now();
      if (peersOn().length && G.beltHost()) sendAll();
    }
    tickHeld();
    var on = inMain();
    if (!fr) {
      fr = new X.THREE.Frustum();
      pm = new X.THREE.Matrix4();
      sph = new X.THREE.Sphere();
    }
    fr.setFromProjectionMatrix(pm.multiplyMatrices(X.camera.projectionMatrix, X.camera.matrixWorldInverse));
    sides.forEach(function (s) {
      sph.center.copy(s.c);
      sph.radius = s.r;
      var v = on && fr.intersectsSphere(sph);
      s.list.forEach(function (m) {
        m.visible = v;
      });
    });
    if (IM.Haus) IM.Haus.tick(dt, clock, on);
    pad.visible = sign.m.visible = on;
    if (!on) return;
    var P = X.player.p;
    peds.forEach(function (pd) {
      if (!pd.g) return;
      var d = Math.hypot(pd.x - P.x, pd.z - P.z);
      if (d > 70) return;
      if (pd.g.userData.limbs) {
        Mdl.animHuman(pd.g, clock + pd.x, d < 13 ? "gWave" : "idle", 1);
        Mdl.blendHuman(pd.g, dt, 8);
      } else if (Mdl.animBrainrot) Mdl.animBrainrot(pd.g, clock, false);
    });
    tickRunners(dt, clock);
    var s = 1 + Math.sin(clock * 4) * 0.05 + (run ? 0.12 : 0);
    pad.scale.set(s, s, s);
    pad.material.opacity = run ? 0.95 : 0.35;
    if (!run) return;
    var b = SLOTS[mine()];
    if (Math.hypot(P.x - b.x, P.z - b.z - PAD_Z) < 5.4) {
      // Der Bestohlene hat wenigstens ein paar Sekunden Zeit
      var wait = run.peer ? 5 - (now() - run.at) : 0;
      if (wait <= 0) arrive();
      else if (Math.ceil(wait) !== run.say) {
        run.say = Math.ceil(wait);
        IM.UI.toast("⏳ Festhalten! Noch " + run.say + " …", "gold");
      }
    }
  };

  // ==================================================================
  // Gemeinsames Laufband
  // ==================================================================
  function fresh(p) {
    return now() - p.seen < 7 && p.up !== undefined;
  }
  /** Wer schickt die Manager aufs Band? Rückgabe: "" = ich, sonst die ID */
  St.host = function () {
    var best = null;
    peersOn().forEach(function (p) {
      if (!fresh(p) || p.hid) return;
      if (!best || ageOf(p) > ageOf(best) + 4 || (Math.abs(ageOf(p) - ageOf(best)) <= 4 && p.id < best.id)) best = p;
    });
    return best && elder(best) ? best.id : "";
  };
  G.beltHost = function () {
    return !St.host();
  };
  // Glück gilt für alle: Das beste Glück im Raum zählt auf dem Band
  G.roomLuck = function () {
    var l = 1;
    peersOn().forEach(function (p) {
      if (fresh(p)) l = Math.max(l, Math.min(64, p.luck || 1));
    });
    return l;
  };
  function pack(e) {
    if (!e.Key) e.Key = myId().slice(0, 7) + e.Uid;
    return { u: e.Key, a: e.Area, r: e.Rarity, b: e.Brainrot || "", m: e.Mutation || "", l: e.Look, n: e.Name, p: +Math.max(0, Math.min(1, G.marketProgress(e, G.now()))).toFixed(4) };
  }
  function clean(x) {
    if (!x || typeof x.u !== "string" || !/^[a-z0-9]{2,20}$/.test(x.u) || typeof x.p !== "number" || !(x.p >= 0 && x.p < 1)) return null;
    var m = R.cleanMgr({ i: "M1", n: x.n, r: x.r, b: x.b, u: x.m, a: x.a, k: x.l, o: "" });
    if (!m) return null;
    return { Key: x.u, Area: m.Area, Rarity: m.Rarity, Brainrot: m.Brainrot, Mutation: m.Mutation || "None", Look: Math.max(1, m.Look), Name: m.Name, Progress: x.p, Remote: true };
  }
  function has(key) {
    return G.market.some(function (e) {
      return (e.Key || pack(e).u) === key;
    });
  }
  var gone = {}; // gerade gekauft: nicht aus Versehen zurückholen
  G.onMarketSpawn = function (e) {
    if (peersOn().length) IM.Net.sendMarket({ k: "sp", e: pack(e) });
  };
  G.onMarketBuy = function (e) {
    var k = pack(e).u;
    gone[k] = now();
    if (peersOn().length) IM.Net.sendMarket({ k: "buy", u: k });
  };
  var allT = 0;
  function sendAll() {
    allT = now();
    IM.Net.sendMarket({ k: "all", l: G.market.slice(-40).map(pack) });
  }
  var askT = 0;
  if (IM.Net) {
    IM.Net.onJoin = function () {
      // Neue bekommen das ganze Band vom Gastgeber
      root.clearTimeout(askT);
      askT = root.setTimeout(function () {
        if (G.beltHost()) sendAll();
      }, 900);
      allT = Math.min(allT, now() - 11);
      acc = Math.min(acc, 0.1);
    };
    IM.Net.onMarket = function (id, m, p) {
      if (!G.data) return;
      if (m.k === "sp") {
        var e = clean(m.e);
        if (!e || has(e.Key) || gone[e.Key] || G.market.length > 60) return;
        e.Quiet = e.Progress > 0.2;
        G.spawnMarket(e);
      } else if (m.k === "all" && Array.isArray(m.l) && St.host() === id) {
        var list = m.l.slice(0, 40).map(clean).filter(function (q) {
          return q && !gone[q.Key];
        });
        var keep = {};
        list.forEach(function (q) {
          keep[q.Key] = true;
        });
        G.market = G.market.filter(function (q) {
          return q.Key && keep[q.Key];
        });
        list.forEach(function (q) {
          // schon da: nur an die Stelle rücken, an der ihn der Gastgeber sieht
          var old = G.market.filter(function (e) {
            return e.Key === q.Key;
          })[0];
          if (old) {
            var at = G.now() - q.Progress * G.travelTime();
            if (Math.abs(at - old.SpawnedAt) > 0.7) old.SpawnedAt = at;
            return;
          }
          q.Quiet = true;
          G.spawnMarket(q);
        });
      } else if (m.k === "buy" && typeof m.u === "string") {
        gone[m.u] = now();
        for (var i = G.market.length - 1; i >= 0; i--) {
          var q = G.market[i];
          if (pack(q).u !== m.u) continue;
          G.market.splice(i, 1);
          if (F.rarityIndex(q.Rarity) >= 3 && IM.UI) IM.UI.news("🛒 " + p.name + " hat " + q.Name + " vom Laufband geholt!", "info");
        }
      }
    };
  }

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------
  St.free = false;
  St.admin = {
    /** Zeilen fürs Menü: [Befehl, Text, Farbe, an?] */
    rows: function () {
      return [["home", "🏠 Meine Basis", "green"], ["lock", "🔒 Abschließen (sofort)", "blue"], ["open", "🔓 Aufschließen", "blue"], ["new", "🔁 Nachbarn: neue Manager", "gold"], ["free", "🥷 Klauen ohne Level", "purple", St.free], ["move", "🚚 Basis umziehen", "cyan"], ["win", "🎁 Klau-Lauf gewinnen", "gold"], ["d:auf", "🔨 Einrichten", "green"], ["d:alles", "🔨 Alle Deko freischalten", "gold"], ["d:zufall", "🎲 Zufällig einrichten", "purple"], ["d:herz", "❤️ +10 Herzen", "pink"], ["d:herzneu", "❤️ Wieder Herzen geben", "pink"], ["d:leer", "🧹 Deko zurücksetzen", "red"]].concat(
        occ
          .filter(function (o) {
            return o.k !== "me";
          })
          .map(function (o) {
            return ["go:" + o.i, (o.k === "peer" ? "👤 " + o.p.name : bot(o.i).Icon + " " + bot(o.i).Name), o.k === "peer" ? "purple" : "orange"];
          })
      );
    },
    run: function (a) {
      if (!X) return [false, "Das geht nur in der 3D-Welt"];
      a = String(a);
      if (a === "home") return St.home();
      if (a.indexOf("d:") === 0 && IM.Haus) return IM.Haus.admin(a.slice(2));
      if (a === "lock") {
        lockAt = 0;
        lock();
        return [true, null];
      }
      if (a === "open") {
        R.data().Shield = 0;
        lockAt = 0;
        acc = 0;
        return [true, "🔓 Offen"];
      }
      if (a === "new") return R.admin.refresh();
      if (a === "free") {
        St.free = !St.free;
        return [true, St.free ? "🥷 Klauen geht jetzt ab Level 1" : "🥷 Klauen wieder nach Level"];
      }
      if (a === "move") {
        var taken = occ.map(function (o) {
          return o.k === "peer";
        });
        for (var n = 1; n <= SLOTS.length; n++) {
          var s = (mine() + n) % SLOTS.length;
          if (!taken[s]) {
            St.slot = s;
            break;
          }
        }
        acc = 0;
        if (IM.Net && IM.Net.sendNow) IM.Net.sendNow();
        return [true, "🚚 Umgezogen!"];
      }
      if (a === "win") {
        if (!run) return [false, "Erst einen Manager tragen"];
        run.at = 0;
        arrive();
        return [true, null];
      }
      if (a.indexOf("go:") === 0) {
        var b = SLOTS[+a.slice(3)];
        if (!b || !inMain()) return [false, "Erst zurück zur Mine reisen"];
        IM.World.debug.teleport(b.x, 0.5, b.z + 20);
        return [true, "➡️ Da bist du!"];
      }
      return [false, "Unbekannt"];
    },
  };

  var placeMe = {
    id: "basis",
    icon: "🏠",
    name: "Deine Basis",
    text: "Hier wohnen deine Manager. Links und rechts sind die Basen der anderen!",
    x: SLOTS.length ? SLOTS[0].x : 0,
    z: SLOTS.length ? SLOTS[0].z : 0,
    ly: 15,
    tx: 0,
    tz: 20,
    build: function (x) {
      X = x;
      if (SLOTS.length && IM.Assets) build();
    },
    tick: function (dt, clock) {
      St.tick(dt, clock);
    },
    prompt: prompt,
  };
  if (SLOTS.length) Pl.place(placeMe);
})(typeof window !== "undefined" ? window : globalThis);
