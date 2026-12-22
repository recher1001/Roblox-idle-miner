/*
  belt3d.js - das Manager-Laufband (roter Teppich)
  ================================================
  Links ein Tunnel, aus dem die Manager herauskommen, rechts einer, in dem sie
  verschwinden. Je mehr Spieler auf dem Server sind, desto länger wird der
  Teppich - so ist immer Platz für alle.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var Be = {};
  IM.Belt = Be;
  var HALF0 = 96; // halbe Länge allein: reicht bis zu den ersten Basen an der Straße
  var PER = 6; // so viel mehr pro Mitspieler (je Seite)
  var MAX = 125;
  var IN = 5; // so tief im Tunnel starten und enden die Manager
  var W = 5.2; // halbe Breite der Öffnung

  Be.half = HALF0; // gezeigte Länge (gleitet)
  Be.goal = HALF0;
  Be.players = 1;
  Be.test = 0; // Admin: so tun, als wären so viele Spieler da

  Be.halfFor = function (n) {
    return Math.min(MAX, HALF0 + PER * Math.max(0, n - 1));
  };
  Be.from = function () {
    return -Be.goal - IN;
  };
  Be.to = function () {
    return Be.goal + IN;
  };
  /** Wo steht ein Manager? p = 0..1. Seltene landen vor dem Tunnel und zeigen sich erst */
  Be.x = function (p, star) {
    var x = Be.from() + (Be.to() - Be.from()) * p;
    return star ? Math.max(x, -Be.goal + 7.5) : x;
  };
  /** 0 = im Tunnel, 1 = ganz draußen */
  Be.out = function (x) {
    return Math.max(0, Math.min(1, (Be.half - Math.abs(x) - 0.5) / 3));
  };

  var api = null;
  var carpet = null;
  var trims = [];
  var tunnels = [];
  var solids = null;
  var tex = null;

  function carpetTexture(T) {
    var c = root.document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    var g = c.getContext("2d");
    if (!g) return null;
    var gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#8f0c22");
    gr.addColorStop(0.18, "#c81a35");
    gr.addColorStop(0.5, "#d9233f");
    gr.addColorStop(0.82, "#c81a35");
    gr.addColorStop(1, "#8f0c22");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    // gewebter Stoff
    for (var y = 0; y < 256; y += 4) {
      g.fillStyle = "rgba(0,0,0," + (y % 8 ? 0.05 : 0.09) + ")";
      g.fillRect(0, y, 256, 2);
    }
    for (var x = 0; x < 256; x += 4) {
      g.fillStyle = "rgba(255,190,170," + (x % 8 ? 0.03 : 0.06) + ")";
      g.fillRect(x, 0, 1, 256);
    }
    // Pfeile in Laufrichtung
    g.lineJoin = "round";
    [
      ["rgba(90,0,18,0.55)", 26],
      ["#f2b32b", 15],
    ].forEach(function (s) {
      g.strokeStyle = s[0];
      g.lineWidth = s[1];
      g.beginPath();
      g.moveTo(92, 74);
      g.lineTo(150, 128);
      g.lineTo(92, 182);
      g.stroke();
    });
    // goldene Borte
    [18, 238].forEach(function (y) {
      g.fillStyle = "#e9a91f";
      g.fillRect(0, y - 5, 256, 10);
      g.fillStyle = "#fff0a0";
      for (var i = 0; i < 256; i += 32) {
        g.beginPath();
        g.moveTo(i + 16, y - 9);
        g.lineTo(i + 24, y);
        g.lineTo(i + 16, y + 9);
        g.lineTo(i + 8, y);
        g.fill();
      }
    });
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.wrapS = T.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  function fallbackTunnel(T) {
    var g = new T.Group();
    var box = function (x0, y0, z0, x1, y1, z1, hex, basic) {
      var m = new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), basic ? new T.MeshBasicMaterial({ color: hex }) : new T.MeshStandardMaterial({ color: hex, roughness: 0.9 }));
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = !basic;
      g.add(m);
    };
    box(-15, 0, W, -0.5, 14, 10, 0x6d6a78);
    box(-15, 0, -10, -0.5, 14, -W, 0x6d6a78);
    box(-15, 11, -W, -0.5, 16, W, 0x7b7888);
    box(-15, 0, -W, -14, 11, W, 0x08060c, true);
    box(-0.9, 0, W - 0.2, 0.7, 12, W + 1.6, 0x7a4a22);
    box(-0.9, 0, -W - 1.6, 0.7, 12, -W + 0.2, 0x7a4a22);
    box(-0.9, 11.4, -W - 2.4, 0.8, 14.8, W + 2.4, 0x8a5628);
    return g;
  }

  function tunnel(dir, text) {
    var T = api.THREE;
    var g = new T.Group();
    var m = api.asset(api.Q <= 0 && IM.Assets && IM.Assets.has("beltTunnel_l") ? "beltTunnel_l" : "beltTunnel") || fallbackTunnel(T);
    g.add(m);
    // Dunkelheit im Tunnel: die Manager treten aus dem Schatten
    [
      [-1.6, 0.4],
      [-3.2, 0.6],
      [-4.6, 0.85],
    ].forEach(function (d) {
      var p = new T.Mesh(new T.PlaneGeometry(W * 2, 11.2), new T.MeshBasicMaterial({ color: 0x07040c, transparent: true, opacity: d[1], depthWrite: false, side: T.DoubleSide }));
      p.rotation.y = Math.PI / 2;
      p.position.set(d[0], 5.6, 0);
      p.renderOrder = 2;
      g.add(p);
    });
    var s = api.sign(text, 11.4, 2.3, null, "#ffe07a");
    s.position.set(1.05, 13.2, 0);
    s.rotation.y = Math.PI / 2;
    g.add(s);
    if (dir < 0) g.rotation.y = Math.PI;
    api.group.add(g);
    return g;
  }

  Be.build = function (a) {
    api = a;
    var T = a.THREE;
    tex = carpetTexture(T);
    var mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
    carpet = new T.Mesh(new T.PlaneGeometry(1, 9), mat);
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.31, a.z);
    carpet.receiveShadow = true;
    a.group.add(carpet);
    var gold = new T.MeshStandardMaterial({ color: 0xffc233, emissive: 0x8a5200, roughness: 0.35, metalness: 0.5 });
    trims = [-1, 1].map(function (side) {
      var m = new T.Mesh(new T.BoxGeometry(1, 0.42, 0.7), gold);
      m.position.set(0, 0.21, a.z + side * 4.75);
      m.castShadow = a.Q > 1;
      a.group.add(m);
      return m;
    });
    tunnels = [tunnel(1, "NEUE MANAGER"), tunnel(-1, "AUF WIEDERSEHEN")];
    var S = function (y0, z0, y1, z1) {
      return a.solid(0, y0, a.z + z0, 1, y1, a.z + z1);
    };
    solids = {
      floor: S(0, -4.7, 0.3, 4.7),
      // je Tunnel: linke Wand, rechte Wand, Dach, unsichtbare Sperre im Dunkeln
      ends: [-1, 1].map(function () {
        return [S(0, -10.5, 15, -W), S(0, W, 15, 10.5), S(11, -W, 16, W), S(0, -W, 11, W)];
      }),
    };
    apply();
  };

  function apply() {
    var h = Be.half;
    var L = h * 2 + 24;
    carpet.scale.x = L;
    if (tex) tex.repeat.x = L / 9;
    trims.forEach(function (m) {
      m.scale.x = h * 2 - 1.5;
    });
    tunnels[0].position.set(-h, 0, api.z);
    tunnels[1].position.set(h, 0, api.z);
    solids.floor.x0 = -h - 12;
    solids.floor.x1 = h + 12;
    solids.ends.forEach(function (list, i) {
      var dir = i ? 1 : -1;
      list.forEach(function (s, k) {
        var near = h + (k === 3 ? 1.8 : 0);
        var far = h + 15;
        s.x0 = dir > 0 ? near : -far;
        s.x1 = dir > 0 ? far : -near;
      });
    });
  }

  /** Jedes Bild. player: wird sanft zur Seite geschoben, wenn der Tunnel kommt */
  Be.tick = function (dt, player) {
    if (!carpet) return;
    var n = Be.test || (IM.Net ? IM.Net.count() + 1 : 1);
    if (n !== Be.players) {
      var more = Be.halfFor(n) > Be.goal;
      Be.players = n;
      Be.goal = Be.halfFor(n);
      if (IM.Game.setBeltScale) IM.Game.setBeltScale((Be.goal + IN) / (HALF0 + IN));
      if (more && IM.UI) IM.UI.news("👥 " + n + " Spieler online – der Manager-Teppich wird länger!", "info");
    }
    if (Math.abs(Be.goal - Be.half) > 0.01) {
      var step = 14 * dt;
      Be.half += Math.max(-step, Math.min(step, Be.goal - Be.half));
      apply();
      var p = player && player.p;
      if (p && Math.abs(p.z - api.z) < 12 && Math.abs(p.x) > Be.half - 1 && Math.abs(p.x) < Be.half + 16.5) p.z = api.z + (p.z >= api.z ? 12.2 : -12.2);
    }
    // Der Teppich läuft
    if (tex) tex.offset.x -= (dt * 2.67) / 9;
    if (tex && tex.offset.x < -100) tex.offset.x += 100;
  };
})(typeof window !== "undefined" ? window : globalThis);
