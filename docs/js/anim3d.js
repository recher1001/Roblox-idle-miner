/*
  anim3d.js - Bewegungen der Figuren
  ==================================
  Jede Figur hat Hüften, Knie, Schultern, Ellbogen, Handgelenk, Oberkörper, Kopf
  und eine gemeinsame Wurzel (für Drehungen, Sprünge und Stürze).
  Eine Haltung ist eine Zahlenreihe, eine Bewegung ist eine Folge von Haltungen
  (Ausholen -> Treffer -> Nachschwung -> Deckung). Die Füße bleiben am Boden.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var M = IM && IM.Models;
  if (!M) return;
  var PI = Math.PI;
  var sin = Math.sin;
  var cos = Math.cos;

  // Plätze in der Zahlenreihe
  var N = 28;
  var HL = 0; // Bein links: vor/zurück, seitlich (nach außen), Knie
  var HR = 3;
  var AL = 6; // Arm links: heben, drehen (nach innen), nach außen, Ellbogen
  var AR = 10;
  var U = 14; // Oberkörper
  var H = 17; // Kopf
  var R = 20; // ganze Figur drehen
  var P = 23; // ganze Figur verschieben
  var W = 26; // Handgelenk (Waffe)
  var AIR = 27; // 1 = Füße dürfen vom Boden weg
  // Winkel, die im Kreis laufen
  function isAngle(i) {
    return i < P || i === W;
  }

  var SLOTS = { hL: HL, hR: HR, aL: AL, aR: AR, u: U, h: H, r: R, p: P, w: W, air: AIR };
  function make(base, def) {
    var v = new Float32Array(N);
    if (base) v.set(base);
    for (var k in def) {
      var s = SLOTS[k];
      var x = def[k];
      if (typeof x === "number") v[s] = x;
      else for (var i = 0; i < x.length; i++) v[s + i] = x[i];
    }
    return v;
  }

  // Grundhaltung im Kampf: schräg stehen, Knie weich, Fäuste oben
  var G = make(null, {
    hL: [-0.55, 0.14, 0.5],
    hR: [0.12, 0.2, 0.55],
    aL: [-0.95, 0.35, 0.12, 1.65],
    aR: [-0.62, 0.42, 0.1, 1.95],
    u: [0.14, 0.38, 0],
    h: [0.02, -0.32, 0],
    w: 0.1,
  });
  function g(def) {
    return make(G, def);
  }

  /** Bewegung: [Zeitpunkt, Haltung, Übergang] - Übergang: "s" schnell raus, "i" langsam los, "" weich */
  function clip(list) {
    return list.map(function (f) {
      return { t: f[0], v: f[1] instanceof Float32Array ? f[1] : g(f[1]), e: f[2] || "" };
    });
  }
  function ease(k, e) {
    if (e === "s") return 1 - (1 - k) * (1 - k) * (1 - k);
    if (e === "i") return k * k;
    return k * k * (3 - 2 * k);
  }
  function sample(c, p, out) {
    if (!(p > c[0].t)) {
      out.set(c[0].v);
      return;
    }
    var last = c[c.length - 1];
    if (p >= last.t) {
      out.set(last.v);
      return;
    }
    for (var i = 1; i < c.length; i++) {
      var b = c[i];
      if (p > b.t) continue;
      var a = c[i - 1];
      var k = ease((p - a.t) / (b.t - a.t), b.e);
      for (var n = 0; n < N; n++) out[n] = a.v[n] + (b.v[n] - a.v[n]) * k;
      return;
    }
  }

  // ------------------------------------------------------------------
  // Schläge, Tritte, Schwünge. Treffer immer bei 0.3
  // ------------------------------------------------------------------
  var CLIPS = {
    // gerade Führhand
    punchL: clip([
      [0, { aL: [-0.5, 0.4, 0.2, 2.1], u: [0.1, 0.05, 0], hL: [-0.35, 0.14, 0.7] }],
      [0.3, { aL: [-1.58, 0, 0.02, 0.03], aR: [-0.5, 0.5, 0.1, 2.15], u: [0.2, 0.95, 0], h: [0, -0.85, 0], hL: [-0.95, 0.12, 0.45], hR: [0.62, 0.2, 0.25], p: [0, 0, 0.55] }, "s"],
      [0.5, { aL: [-1.56, 0, 0.02, 0.1], aR: [-0.5, 0.5, 0.1, 2.15], u: [0.2, 0.88, 0], h: [0, -0.8, 0], hL: [-0.9, 0.12, 0.45], hR: [0.58, 0.2, 0.25], p: [0, 0, 0.5] }],
      [1, {}],
    ]),
    // gerade Schlaghand mit ganzer Hüfte
    punchR: clip([
      [0, { aR: [-0.2, 0.5, 0.35, 2.2], u: [0.1, 0.75, 0], h: [0, -0.65, 0], hL: [-0.6, 0.14, 0.6] }],
      [0.3, { aR: [-1.58, 0, -0.08, 0.02], aL: [-0.7, 0.45, 0.15, 2.1], u: [0.28, -0.85, 0.06], h: [-0.05, 0.75, 0], hL: [-0.95, 0.1, 0.7], hR: [0.78, 0.12, 0.2], r: [0, -0.18, 0], p: [0, 0, 0.7] }, "s"],
      [0.52, { aR: [-1.55, 0, -0.08, 0.12], aL: [-0.7, 0.45, 0.15, 2.1], u: [0.27, -0.8, 0.06], h: [-0.05, 0.7, 0], hL: [-0.92, 0.1, 0.7], hR: [0.72, 0.12, 0.2], r: [0, -0.16, 0], p: [0, 0, 0.62] }],
      [1, {}],
    ]),
    // Haken: Ellbogen auf Schulterhöhe, Körper dreht mit
    hook: clip([
      [0, { aR: [-0.9, 0, 1.15, 1.35], u: [0.12, 0.95, 0.1], h: [0, -0.8, 0], hL: [-0.55, 0.16, 0.75] }],
      [0.3, { aR: [-1.5, 0.95, 0.35, 1.45], aL: [-0.8, 0.4, 0.15, 2.05], u: [0.18, -1.05, -0.14], h: [0, 0.8, 0.05], hL: [-0.7, 0.16, 0.8], hR: [0.55, 0.05, 0.6], r: [0, -0.3, 0], p: [0.1, 0, 0.45] }, "s"],
      [0.55, { aR: [-1.45, 1.2, 0.05, 1.6], aL: [-0.8, 0.4, 0.15, 2.05], u: [0.18, -1.3, -0.1], h: [0, 0.95, 0.05], hL: [-0.65, 0.16, 0.8], hR: [0.5, 0.05, 0.6], r: [0, -0.35, 0], p: [0.1, 0, 0.4] }],
      [1, {}],
    ]),
    // Kinnhaken aus der Hocke mit Sprung
    upper: clip([
      [0, { aR: [0.55, 0.2, 0.25, 1.5], u: [0.5, 0.6, 0.12], h: [-0.3, -0.45, 0], hL: [-1.15, 0.2, 1.65], hR: [-0.35, 0.25, 1.5] }],
      [0.3, { aR: [-2.55, 0.1, -0.02, 0.45], aL: [-0.3, 0.3, 0.35, 1.7], u: [-0.24, -0.75, -0.08], h: [-0.35, 0.55, 0], hL: [-0.1, 0.08, 0.15], hR: [-0.95, 0.1, 1.5], r: [0, -0.35, 0], p: [0, 1.25, 0.35], air: 1 }, "s"],
      [0.52, { aR: [-2.9, 0, -0.05, 0.2], aL: [-0.1, 0.2, 0.5, 1.4], u: [-0.3, -0.85, -0.08], h: [-0.45, 0.55, 0], hL: [0.25, 0.08, 0.55], hR: [-1.05, 0.12, 1.65], r: [0, -0.5, 0], p: [0, 1.6, 0.3], air: 1 }],
      [0.82, { aR: [-1.2, 0.3, 0.35, 1.6], u: [0.35, 0.1, 0], hL: [-0.95, 0.2, 1.35], hR: [-0.1, 0.24, 1.2] }, "i"],
      [1, {}],
    ]),
    // gerader Tritt (Hüfte schiebt)
    kick: clip([
      [0, { hR: [-1.25, 0.1, 2.0], hL: [-0.12, 0.1, 0.35], aL: [-0.9, 0.3, 0.3, 1.7], aR: [-0.4, 0.2, 0.45, 1.5], u: [0.12, 0.1, 0] }],
      [0.3, { hR: [-1.68, 0.02, 0.04], hL: [0.16, 0.12, 0.22], aL: [-0.5, 0.2, 0.55, 1.2], aR: [0.35, 0, 0.55, 0.8], u: [-0.5, -0.35, 0], h: [0.4, 0.25, 0], p: [0, 0, 0.5] }, "s"],
      [0.5, { hR: [-1.62, 0.02, 0.12], hL: [0.14, 0.12, 0.22], aL: [-0.5, 0.2, 0.55, 1.2], aR: [0.3, 0, 0.55, 0.85], u: [-0.46, -0.32, 0], h: [0.38, 0.25, 0], p: [0, 0, 0.45] }],
      [0.74, { hR: [-1.0, 0.1, 1.7], hL: [-0.1, 0.12, 0.35], u: [0.05, 0, 0] }],
      [1, {}],
    ]),
    // Drehtritt: ganze Figur einmal herum
    spinkick: clip([
      [0, { r: [0, 0.7, 0], hR: [-0.5, 0.15, 1.5], hL: [-0.35, 0.1, 0.8], aL: [-0.8, 0.2, 0.7, 1.2], aR: [-0.8, 0.2, 0.5, 1.4], u: [0.2, 0.5, 0] }],
      [0.3, { r: [0.1, -PI * 1.15, 0], hR: [-0.35, 1.5, 0.05], hL: [0, 0.05, 0.3], aL: [-0.5, 0, 0.95, 0.5], aR: [-0.2, 0, 0.9, 0.7], u: [0, -0.5, -0.45], h: [0, 0.8, 0.3], p: [0, 0.65, 0.4], air: 1 }, "s"],
      [0.55, { r: [0.1, -PI * 1.75, 0], hR: [-0.3, 1.15, 0.35], hL: [-0.1, 0.05, 0.5], aL: [-0.6, 0.1, 0.8, 0.8], aR: [-0.3, 0.1, 0.75, 1], u: [0.05, -0.3, -0.3], h: [0, 0.5, 0.2], p: [0, 0.35, 0.3], air: 1 }, "s"],
      [1, { r: [0, -PI * 2, 0] }],
    ]),
    // Salto-Tritt nach hinten
    flipkick: clip([
      [0, { hL: [-1.1, 0.15, 1.7], hR: [-0.9, 0.15, 1.7], aL: [0.6, 0, 0.3, 0.5], aR: [0.6, 0, 0.3, 0.5], u: [0.55, 0, 0], h: [-0.4, 0, 0] }],
      [0.3, { r: [-PI * 0.55, 0, 0], p: [0, 3.3, -0.4], hR: [-1.55, 0.05, 0], hL: [0.2, 0.1, 0.7], aL: [-0.4, 0, 0.8, 0.4], aR: [-0.4, 0, 0.8, 0.4], u: [-0.3, 0, 0], h: [-0.4, 0, 0], air: 1 }, "s"],
      [0.62, { r: [-PI * 1.5, 0, 0], p: [0, 3.6, -1.6], hR: [-1.5, 0.1, 1.9], hL: [-1.5, 0.1, 1.9], aL: [-0.9, 0.3, 0.2, 1.5], aR: [-0.9, 0.3, 0.2, 1.5], u: [0.5, 0, 0], air: 1 }],
      [0.84, { r: [-PI * 2, 0, 0], p: [0, 0, -1.2], hL: [-1.15, 0.22, 1.7], hR: [-0.45, 0.25, 1.6], aL: [-0.3, 0, 0.8, 0.6], aR: [-0.2, 0, 0.8, 0.6], u: [0.45, 0, 0] }, "i"],
      [1, { r: [-PI * 2, 0, 0] }],
    ]),
    // Waffe: von rechts oben quer durch
    slashR: clip([
      [0, { aR: [-1.7, 0, 1.1, 1.0], w: 0.3, aL: [-0.9, 0.3, 0.3, 1.3], u: [0.02, 1.0, 0.12], h: [0, -0.8, 0], hL: [-0.6, 0.15, 0.55] }],
      [0.3, { aR: [-1.42, 0, 0, 0.05], w: 1.15, aL: [-0.1, 0, 0.55, 1.2], u: [0.3, -0.55, 0], h: [-0.05, 0.4, 0], hL: [-1.05, 0.12, 0.7], hR: [0.72, 0.18, 0.25], p: [0, 0, 0.7] }, "s"],
      [0.52, { aR: [-1.05, 0, -0.75, 0.25], w: 1.35, aL: [0.15, 0, 0.6, 1.1], u: [0.36, -1.15, -0.05], h: [-0.05, 0.85, 0], hL: [-1.02, 0.12, 0.7], hR: [0.68, 0.18, 0.25], p: [0, 0, 0.65] }],
      [1, {}],
    ]),
    // Rückhand: von links unten zurück
    slashL: clip([
      [0, { aR: [-1.05, 0, -0.8, 0.5], w: 1.1, aL: [-0.2, 0, 0.5, 1.2], u: [0.3, -1.1, 0], h: [0, 0.8, 0], hL: [-0.9, 0.12, 0.7], hR: [0.5, 0.18, 0.3] }],
      [0.3, { aR: [-1.55, 0, 0.1, 0.02], w: 1.1, aL: [-0.6, 0.2, 0.45, 1.4], u: [0.12, 0.15, 0.08], h: [0, -0.1, 0], hL: [-0.8, 0.14, 0.5], hR: [0.6, 0.2, 0.3], p: [0, 0, 0.55] }, "s"],
      [0.52, { aR: [-1.75, 0, 1.0, 0.25], w: 0.9, aL: [-0.8, 0.3, 0.35, 1.5], u: [0, 0.95, 0.14], h: [0, -0.75, 0], hL: [-0.72, 0.14, 0.5], hR: [0.5, 0.2, 0.3], p: [0, 0, 0.5] }],
      [1, {}],
    ]),
    // Wirbelhieb: einmal um die eigene Achse
    slashSpin: clip([
      [0, { r: [0, 0.6, 0], aR: [-1.3, 0, 0.8, 0.6], w: 0.8, u: [0.1, 0.6, 0], hL: [-0.7, 0.15, 0.9], hR: [-0.1, 0.2, 0.9] }],
      [0.3, { r: [0.06, -PI * 1.1, 0], aR: [-1.45, 0, 0.75, 0.02], w: 1.4, aL: [-1.2, 0, 0.95, 0.35], u: [0.05, -0.3, 0], hL: [-0.45, 0.25, 0.6], hR: [0.3, 0.25, 0.8], p: [0, 0.55, 0.5], air: 1 }, "s"],
      [0.6, { r: [0.06, -PI * 1.85, 0], aR: [-1.35, 0, 0.5, 0.1], w: 1.4, aL: [-1.0, 0, 0.8, 0.7], u: [0.2, -0.5, 0], hL: [-0.95, 0.2, 1.1], hR: [0.3, 0.25, 0.8], p: [0, 0, 0.5] }, "s"],
      [1, { r: [0, -PI * 2, 0] }],
    ]),
    // Sprung und Hieb von oben (Waffe)
    slashDown: clip([
      [0, { aR: [-2.95, 0, 0.05, 0.9], w: -0.2, aL: [-2.6, 0.2, 0.05, 1.0], u: [-0.32, 0.1, 0], h: [0.25, 0, 0], hL: [-1.0, 0.12, 1.7], hR: [-0.3, 0.15, 1.5], p: [0, 1.9, 0], air: 1 }],
      [0.3, { aR: [-0.95, 0, -0.12, 0.05], w: 1.25, aL: [-0.8, 0.3, -0.05, 0.5], u: [0.68, -0.15, 0], h: [-0.45, 0.1, 0], hL: [-1.35, 0.18, 1.5], hR: [0.35, 0.2, 1.15], p: [0, 0, 0.8] }, "s"],
      [0.66, { aR: [-0.9, 0, -0.12, 0.1], w: 1.25, aL: [-0.75, 0.3, -0.05, 0.6], u: [0.64, -0.12, 0], h: [-0.45, 0.1, 0], hL: [-1.3, 0.18, 1.5], hR: [0.32, 0.2, 1.15], p: [0, 0, 0.75] }],
      [1, {}],
    ]),
    // Boden-Schlag mit beiden Fäusten
    slam: clip([
      [0, { hL: [-1.1, 0.2, 1.8], hR: [-0.7, 0.2, 1.8], aL: [0.5, 0, 0.3, 0.8], aR: [0.5, 0, 0.3, 0.8], u: [0.5, 0, 0], h: [-0.3, 0, 0] }],
      [0.2, { aL: [-3.0, 0.1, 0.12, 0.5], aR: [-3.0, 0.1, 0.12, 0.5], u: [-0.4, 0, 0], h: [0.3, 0, 0], hL: [-0.7, 0.12, 1.7], hR: [-0.3, 0.12, 1.6], p: [0, 2.6, 0], w: -0.1, air: 1 }, "s"],
      [0.34, { aL: [-0.75, 0.1, 0.02, 0.12], aR: [-0.75, 0.1, 0.02, 0.12], u: [0.95, 0, 0], h: [-0.55, 0, 0], hL: [-1.5, 0.3, 1.75], hR: [-0.1, 0.35, 1.9], p: [0, 0, 0.35], w: 1.2 }, "i"],
      [0.7, { aL: [-0.78, 0.1, 0.05, 0.2], aR: [-0.78, 0.1, 0.05, 0.2], u: [0.88, 0, 0], h: [-0.5, 0, 0], hL: [-1.45, 0.3, 1.7], hR: [-0.1, 0.35, 1.85], p: [0, 0, 0.3], w: 1.2 }],
      [1, {}],
    ]),
    // Kraftwelle: Hände an der Hüfte laden, dann nach vorn stoßen
    cast: clip([
      [0, { aL: [-0.35, 0.95, 0, 1.5], aR: [0.25, 0.5, 0.15, 1.7], u: [0.18, -0.7, 0], h: [0, 0.6, 0], hL: [-0.7, 0.2, 0.95], hR: [0.0, 0.3, 1.0] }],
      [0.26, { aL: [-0.4, 1.0, 0, 1.6], aR: [0.4, 0.5, 0.15, 1.8], u: [0.24, -0.95, 0], h: [0, 0.8, 0], hL: [-0.75, 0.2, 1.15], hR: [-0.05, 0.3, 1.2] }],
      [0.36, { aL: [-1.52, 0.1, -0.2, 0.08], aR: [-1.52, 0.1, -0.2, 0.08], u: [0.26, 0, 0], h: [-0.1, 0, 0], hL: [-1.0, 0.16, 0.7], hR: [0.72, 0.22, 0.25], p: [0, 0, 0.55], w: 1.3 }, "s"],
      [0.8, { aL: [-1.5, 0.1, -0.2, 0.14], aR: [-1.5, 0.1, -0.2, 0.14], u: [0.2, 0, 0], h: [-0.1, 0, 0], hL: [-0.95, 0.16, 0.7], hR: [0.66, 0.22, 0.25], p: [0, 0, 0.4], w: 1.3 }],
      [1, {}],
    ]),
    // Kraft von oben holen
    castUp: clip([
      [0, { aR: [0.2, 0.3, 0.3, 1.5], aL: [-0.4, 0.4, 0.3, 1.6], u: [0.4, 0.3, 0], h: [0.15, -0.2, 0], hL: [-0.95, 0.22, 1.4], hR: [-0.3, 0.26, 1.4] }],
      [0.34, { aR: [-3.0, 0, 0.05, 0.08], aL: [-0.55, 0.2, 0.75, 0.9], u: [-0.22, -0.25, -0.1], h: [-0.35, 0.1, 0], hL: [-0.3, 0.18, 0.15], hR: [0.28, 0.2, 0.1], w: 1.1, p: [0, 0.25, 0] }, "s"],
      [0.76, { aR: [-3.0, 0, 0.05, 0.12], aL: [-0.5, 0.2, 0.8, 0.9], u: [-0.2, -0.22, -0.1], h: [-0.35, 0.1, 0], hL: [-0.3, 0.18, 0.15], hR: [0.28, 0.2, 0.1], w: 1.1, p: [0, 0.1, 0] }],
      [1, {}],
    ]),
    // Wirbelsturm: zweimal drehen, Arme weit
    spin: clip([
      [0, { r: [0, 0.8, 0], aL: [-0.9, 0.4, 0.2, 1.4], aR: [-0.7, 0.3, 0.7, 1], u: [0.2, 0.5, 0], hL: [-0.8, 0.2, 1.2], hR: [-0.2, 0.2, 1.2] }],
      [0.2, { r: [0, -PI * 1.2, 0], aL: [-0.5, 0, 1.35, 0.15], aR: [-0.5, 0, 1.35, 0.1], w: 1.45, u: [0.1, -0.2, 0], hL: [-0.35, 0.35, 0.5], hR: [0.25, 0.35, 0.6], p: [0, 0.5, 0], air: 1 }, "i"],
      [0.8, { r: [0, -PI * 5.4, 0], aL: [-0.5, 0, 1.35, 0.15], aR: [-0.5, 0, 1.35, 0.1], w: 1.45, u: [0.1, -0.2, 0], hL: [-0.35, 0.35, 0.5], hR: [0.25, 0.35, 0.6], p: [0, 0.5, 0], air: 1 }],
      [1, { r: [0, -PI * 6, 0] }],
    ]),
    // Kraft sammeln: tief stehen, beben, dann aufreißen
    charge: clip([
      [0, {}],
      [0.2, { hL: [-0.75, 0.42, 1.2], hR: [-0.55, 0.42, 1.2], aL: [0.15, 0.4, 0.42, 1.75], aR: [0.15, 0.4, 0.42, 1.75], u: [0.42, 0, 0], h: [0.3, 0, 0] }],
      [0.76, { hL: [-0.85, 0.45, 1.4], hR: [-0.65, 0.45, 1.4], aL: [0.3, 0.45, 0.45, 1.95], aR: [0.3, 0.45, 0.45, 1.95], u: [0.55, 0, 0], h: [0.4, 0, 0] }],
      [0.86, { hL: [-0.35, 0.42, 0.45], hR: [0.1, 0.42, 0.4], aL: [-0.3, -0.3, 1.0, 0.9], aR: [-0.3, -0.3, 1.0, 0.9], u: [-0.42, 0, 0], h: [-0.5, 0, 0], p: [0, 0.35, 0] }, "s"],
      [1, { hL: [-0.4, 0.42, 0.55], hR: [0.1, 0.42, 0.5], aL: [-0.25, -0.3, 0.95, 1.0], aR: [-0.25, -0.3, 0.95, 1.0], u: [-0.34, 0, 0], h: [-0.4, 0, 0] }],
    ]),
    // K.O.: Kopf fliegt zurück, Knie geben nach, Rückenlandung mit kleinem Hüpfer (Sekunden)
    fall: clip([
      [0, { u: [-0.55, 0.3, 0.1], h: [-0.7, 0.2, 0], aL: [-0.9, 0, 0.7, 0.8], aR: [-0.7, 0, 0.8, 0.8], hL: [-0.3, 0.12, 0.5], hR: [0.2, 0.15, 0.5] }],
      [0.22, { r: [-0.5, 0.15, 0], p: [0, 0.9, -0.4], u: [-0.3, 0.25, 0.1], h: [-0.5, 0.2, 0], aL: [-1.5, 0, 0.7, 0.5], aR: [-1.4, 0, 0.8, 0.4], hL: [-0.9, 0.15, 0.7], hR: [-0.6, 0.18, 0.9], air: 1 }, "s"],
      [0.5, { r: [-PI / 2, 0.2, 0], p: [0, 0.62, -0.8], u: [0.05, 0, 0], h: [0.35, 0.3, 0], aL: [-0.5, 0, 1.3, 0.3], aR: [-0.3, 0, 1.45, 0.4], hL: [-0.75, 0.2, 0.6], hR: [-0.35, 0.25, 0.4], air: 1 }, "i"],
      [0.64, { r: [-PI / 2 + 0.12, 0.2, 0], p: [0, 1.15, -0.9], u: [0.12, 0, 0], h: [0.3, 0.3, 0], aL: [-0.8, 0, 1.25, 0.4], aR: [-0.6, 0, 1.4, 0.5], hL: [-0.7, 0.2, 0.8], hR: [-0.4, 0.25, 0.6], air: 1 }, "s"],
      [0.82, { r: [-PI / 2, 0.2, 0], p: [0, 0.55, -0.95], u: [0, 0, 0], h: [0.05, 0.5, 0], aL: [-0.1, 0, 1.35, 0.35], aR: [0, 0, 1.5, 0.5], hL: [-0.75, 0.22, 1.45], hR: [-0.02, 0.3, 0.1], air: 1 }, "i"],
      [1, { r: [-PI / 2, 0.2, 0], p: [0, 0.52, -0.95], u: [0, 0, 0], h: [0.05, 0.6, 0], aL: [0, 0, 1.4, 0.3], aR: [0.05, 0, 1.5, 0.5], hL: [-0.7, 0.22, 1.4], hR: [0, 0.3, 0.06], air: 1 }],
    ]),
    // Aufstehen: abrollen und hoch
    getup: clip([
      [0, { r: [-PI / 2, 0, 0], p: [0, 0.55, -0.9], hL: [-1.6, 0.2, 1.9], hR: [-1.6, 0.2, 1.9], aL: [-0.4, 0, 0.7, 1], aR: [-0.4, 0, 0.7, 1], u: [0.4, 0, 0], air: 1 }],
      [0.5, { r: [-0.35, 0, 0], p: [0, 0.4, -0.4], hL: [-1.5, 0.2, 2.1], hR: [-1.0, 0.2, 2.0], aL: [0.6, 0, 0.5, 0.4], aR: [0.6, 0, 0.5, 0.4], u: [0.6, 0, 0], air: 1 }],
      [1, {}],
    ]),
    // Pickel: hoch holen, zuschlagen, nachfedern (ein Durchgang)
    digC: clip([
      [0, { hL: [-0.5, 0.16, 0.4], hR: [0.3, 0.16, 0.35], aR: [-0.75, 0.1, 0, 0.35], aL: [-0.7, 0.55, 0, 0.75], u: [0.5, -0.2, 0], h: [0, 0.1, 0], w: 0.9 }],
      [0.12, { hL: [-0.45, 0.16, 0.4], hR: [0.3, 0.16, 0.35], aR: [-0.9, 0.1, 0, 0.45], aL: [-0.8, 0.55, 0, 0.8], u: [0.42, -0.2, 0], h: [0, 0.1, 0], w: 0.7 }],
      [0.62, { hL: [-0.25, 0.16, 0.2], hR: [0.12, 0.16, 0.25], aR: [-2.7, 0.1, 0.05, 1.05], aL: [-2.4, 0.5, 0, 1.2], u: [-0.26, 0.3, 0], h: [0.1, -0.2, 0], w: -0.25 }],
      [0.78, { hL: [-0.25, 0.16, 0.2], hR: [0.12, 0.16, 0.25], aR: [-2.8, 0.1, 0.05, 1.15], aL: [-2.5, 0.5, 0, 1.25], u: [-0.3, 0.32, 0], h: [0.12, -0.2, 0], w: -0.3 }],
      [1, { hL: [-0.6, 0.16, 0.6], hR: [0.3, 0.16, 0.45], aR: [-0.6, 0.1, 0, 0.12], aL: [-0.6, 0.55, 0, 0.5], u: [0.62, -0.25, 0], h: [-0.1, 0.1, 0], w: 1.15 }, "i"],
    ]),
  };

  // ------------------------------------------------------------------
  // Bewegungen, die im Kreis laufen (t = Zeit oder Laufphase)
  // ------------------------------------------------------------------
  function legs(o, t, A, K, base) {
    // Schwungbein: Knie beugt sich, wenn es nach vorn kommt
    o[HL] = -A * sin(t) - 0.06;
    o[HR] = A * sin(t) - 0.06;
    o[HL + 2] = base + K * Math.pow(Math.max(0, cos(t)), 1.4);
    o[HR + 2] = base + K * Math.pow(Math.max(0, -cos(t)), 1.4);
    o[HL + 1] = o[HR + 1] = 0.03;
  }
  function zero(o) {
    for (var i = 0; i < N; i++) o[i] = 0;
  }
  function arms(o, lift, tw, out, el) {
    o[AL] = o[AR] = lift;
    o[AL + 1] = o[AR + 1] = tw;
    o[AL + 2] = o[AR + 2] = out;
    o[AL + 3] = o[AR + 3] = el;
  }
  var LIVE = {
    idle: function (o, t) {
      zero(o);
      var b = sin(t * 1.4);
      var w = sin(t * 0.31);
      arms(o, 0.04 + b * 0.03, 0.1, 0.09 + b * 0.015, 0.24);
      o[AL] += w * 0.05;
      o[AR] -= w * 0.05;
      o[HL] = -0.05 - 0.05 * w;
      o[HR] = 0.03 - 0.05 * w;
      o[HL + 1] = o[HR + 1] = 0.07;
      o[HL + 2] = 0.08 + 0.07 * Math.max(0, w);
      o[HR + 2] = 0.05 + 0.07 * Math.max(0, -w);
      o[U] = 0.02 + b * 0.018;
      o[U + 2] = w * 0.025;
      o[H + 1] = sin(t * 0.37) * 0.45;
      o[H] = sin(t * 0.23) * 0.06;
      o[P + 1] = 0;
    },
    walk: function (o, t, a) {
      zero(o);
      var s = sin(t);
      // je schneller, desto mehr Rennen
      var r = a > 0.55 ? (a - 0.55) / 0.45 : 0;
      legs(o, t, (0.62 + 0.3 * r) * Math.max(0.35, a), (0.95 + 0.75 * r) * a, 0.1 + 0.1 * r);
      o[AL] = (0.75 + 0.3 * r) * a * s;
      o[AR] = -(0.75 + 0.3 * r) * a * s;
      o[AL + 1] = o[AR + 1] = 0.12;
      o[AL + 2] = o[AR + 2] = 0.08;
      o[AL + 3] = 0.3 + 0.75 * r + 0.3 * Math.max(0, -s) * a;
      o[AR + 3] = 0.3 + 0.75 * r + 0.3 * Math.max(0, s) * a;
      o[U] = 0.05 + 0.13 * r;
      o[U + 1] = -s * 0.13 * a;
      o[U + 2] = cos(t) * 0.03 * a;
      o[H] = -0.03 - 0.06 * r;
      o[H + 1] = s * 0.1 * a;
      o[P + 1] = (0.06 + 0.16 * r) * s * s * a;
    },
    run: function (o, t, a) {
      LIVE.walk(o, t, Math.max(0.7, a || 1));
      var s = sin(t);
      // Fäuste bleiben halb oben
      o[AL] = -0.55 + s * 0.6;
      o[AR] = -0.45 - s * 0.6;
      o[AL + 1] = o[AR + 1] = 0.3;
      o[AL + 3] = 1.6;
      o[AR + 3] = 1.75;
      o[U] = 0.26;
      o[H] = -0.16;
      o[W] = 0.2;
    },
    guard: function (o, t) {
      o.set(G);
      var b = sin(t * 5.2);
      var c = cos(t * 2.6);
      o[AL] += b * 0.05;
      o[AR] -= b * 0.05;
      o[AL + 3] += c * 0.06;
      o[HL + 2] += 0.12 + b * 0.1;
      o[HR + 2] += 0.1 + b * 0.1;
      o[HL] -= 0.06 + b * 0.05;
      o[HR] -= 0.05 + b * 0.05;
      o[U + 1] += c * 0.05;
      o[P] = c * 0.07;
    },
    // Kampfschritte: a = [vor, seitlich, Tempo] aus Sicht der Figur
    strafe: function (o, t, a) {
      LIVE.guard(o, t * 0.4);
      var f = a[0];
      var sd = a[1];
      var k = Math.min(1, a[2]);
      var s = sin(t);
      var cs = cos(t) * (f < -0.15 ? -1 : 1);
      var swing = 0.62 * f * k;
      o[HL] = -swing * s - 0.28;
      o[HR] = swing * s - 0.12;
      // seitlich: Beine öffnen und schließen
      o[HL + 1] = 0.16 - sd * 0.42 * k * s;
      o[HR + 1] = 0.16 - sd * 0.42 * k * s;
      o[HL + 2] = 0.42 + 0.95 * k * Math.max(0, cs);
      o[HR + 2] = 0.42 + 0.95 * k * Math.max(0, -cs);
      o[AL] += s * 0.12 * k;
      o[AR] -= s * 0.12 * k;
      o[U] += 0.12 * f * k;
      o[U + 2] = -sd * 0.12 * k;
      o[P + 1] = 0.12 * s * s * k;
    },
    block: function (o, t) {
      o.set(G);
      var j = sin(t * 9) * 0.02;
      o[AL] = -1.35 + j;
      o[AR] = -1.3 - j;
      o[AL + 1] = o[AR + 1] = 0.72;
      o[AL + 2] = o[AR + 2] = 0.12;
      o[AL + 3] = 1.75;
      o[AR + 3] = 1.85;
      o[U] = 0.32;
      o[U + 1] = 0.12;
      o[H] = 0.2;
      o[H + 1] = -0.1;
      o[HL] = -0.85;
      o[HL + 2] = 1.05;
      o[HR] = 0.0;
      o[HR + 2] = 0.95;
      o[W] = -0.5;
    },
    stun: function (o, t) {
      zero(o);
      // taumeln
      o[HL] = -0.35 + sin(t * 5) * 0.12;
      o[HR] = 0.25 + sin(t * 5 + 1) * 0.12;
      o[HL + 1] = o[HR + 1] = 0.16;
      o[HL + 2] = 0.65 + sin(t * 5) * 0.15;
      o[HR + 2] = 0.55 - sin(t * 5) * 0.15;
      arms(o, 0.15, 0, 0.42, 0.55);
      o[AL] += sin(t * 6) * 0.2;
      o[AR] += sin(t * 6 + 2) * 0.2;
      o[U] = -0.22 + sin(t * 3.5) * 0.1;
      o[U + 2] = sin(t * 7) * 0.14;
      o[H] = -0.15;
      o[H + 1] = sin(t * 5) * 0.3;
      o[H + 2] = sin(t * 7 + 1) * 0.25;
    },
    // weggeschleudert, dreht sich nach hinten
    tumble: function (o, t) {
      zero(o);
      o[HL] = -0.9;
      o[HR] = -0.5 + sin(t * 9) * 0.2;
      o[HL + 1] = o[HR + 1] = 0.25;
      o[HL + 2] = 0.8;
      o[HR + 2] = 1.1;
      arms(o, -1.5, 0, 0.75, 0.45);
      o[AL] += sin(t * 14) * 0.25;
      o[AR] += sin(t * 14 + 1) * 0.25;
      o[U] = 0.25;
      o[H] = 0.35;
      o[R] = -0.95 - Math.min(0.45, t * 0.6);
      o[P + 1] = 0.7;
      o[AIR] = 1;
    },
    frozen: function (o) {
      o.set(G);
      o[AL] = -1.2;
      o[AL + 3] = 0.9;
      o[AR + 3] = 1.2;
      o[AR + 2] = 0.4;
      o[H] = -0.15;
      o[H + 1] = 0.25;
    },
    dash: function (o, t, a) {
      o.set(G);
      // tief gestreckter Satz
      o[HL] = -1.25;
      o[HL + 2] = 1.0;
      o[HR] = 0.85;
      o[HR + 2] = 0.35;
      arms(o, 0.85, 0.1, 0.35, 0.55);
      o[U] = 0.62;
      o[U + 1] = 0.1;
      o[H] = -0.5;
      o[H + 1] = 0;
      o[P + 1] = 0.15;
      o[R] = 0.12;
      o[W] = 1.2;
    },
    air: function (o, t) {
      zero(o);
      o[HL] = -1.05;
      o[HL + 2] = 1.45;
      o[HR] = 0.1;
      o[HR + 2] = 0.75;
      o[HL + 1] = o[HR + 1] = 0.1;
      arms(o, -0.9, 0.1, 0.55, 0.75);
      o[AL] += sin(t * 7) * 0.12;
      o[AR] -= sin(t * 7) * 0.12;
      o[U] = 0.16;
      o[H] = 0.05;
      o[W] = 0.4;
      o[AIR] = 1;
    },
    ko: function (o) {
      zero(o);
      o[HL] = -0.7;
      o[HL + 1] = 0.22;
      o[HL + 2] = 1.35;
      o[HR + 1] = 0.3;
      o[AL + 2] = 1.35;
      o[AR + 2] = 1.5;
      o[AL + 3] = 0.3;
      o[AR + 3] = 0.5;
      o[H + 1] = 0.6;
      o[AIR] = 1;
    },
    float: function (o, t) {
      zero(o);
      o[HL] = 0.15 + sin(t * 2) * 0.08;
      o[HL + 2] = 0.35;
      o[HR] = -0.75 + sin(t * 2 + 1) * 0.08;
      o[HR + 2] = 1.35;
      o[HL + 1] = o[HR + 1] = 0.08;
      arms(o, -0.35, -0.2, 0.85 + sin(t * 3) * 0.06, 0.55);
      o[U] = -0.18;
      o[H] = -0.18;
      o[P + 1] = sin(t * 2.4) * 0.12;
      o[W] = 0.6;
      o[AIR] = 1;
    },
    // Sieg: Faust hoch, wippen
    victory: function (o, t) {
      zero(o);
      var b = Math.max(0, sin(t * 6));
      o[HL] = -0.12;
      o[HR] = 0.06;
      o[HL + 1] = o[HR + 1] = 0.16;
      o[HL + 2] = 0.22 - 0.2 * b;
      o[HR + 2] = 0.22 - 0.2 * b;
      o[AR] = -2.9 + 0.12 * b;
      o[AR + 2] = 0.12;
      o[AR + 3] = 0.35 - 0.3 * b;
      o[AL] = 0.15;
      o[AL + 1] = 1.05;
      o[AL + 2] = 0.55;
      o[AL + 3] = 1.75;
      o[U] = -0.12;
      o[U + 1] = sin(t * 1.5) * 0.18;
      o[H] = -0.2;
      o[W] = 1.2;
      o[P + 1] = b * 0.16;
    },
    cheer: function (o, t) {
      zero(o);
      var q = sin(t * 2);
      var up = Math.abs(q);
      o[HL] = -0.25 - 0.45 * up;
      o[HR] = -0.2 - 0.2 * up;
      o[HL + 1] = o[HR + 1] = 0.12;
      o[HL + 2] = 0.35 + 0.9 * up;
      o[HR + 2] = 0.35 + 0.6 * up;
      arms(o, -2.75, 0, 0.32, 0.35);
      o[AL] += q * 0.25;
      o[AR] -= q * 0.25;
      o[AL + 3] += 0.35 * (1 - up);
      o[AR + 3] += 0.35 * (1 - up);
      o[U] = -0.1;
      o[H] = -0.15;
      o[P + 1] = up * 0.95;
      o[AIR] = up > 0.12 ? 1 : 0;
    },
    climb: function (o, t, a) {
      zero(o);
      var s = sin(t) * a;
      o[HL] = -0.75 - s * 0.45;
      o[HR] = -0.75 + s * 0.45;
      o[HL + 2] = 1.15 + s * 0.5;
      o[HR + 2] = 1.15 - s * 0.5;
      o[HL + 1] = o[HR + 1] = 0.1;
      o[AL] = -2.35 + s * 0.45;
      o[AR] = -2.35 - s * 0.45;
      o[AL + 3] = 0.7 + s * 0.45;
      o[AR + 3] = 0.7 - s * 0.45;
      o[H] = -0.25;
      o[U] = 0.02;
      o[AIR] = 1;
    },
    jump: function (o, t) {
      zero(o);
      o[HL] = -0.95;
      o[HL + 2] = 1.3;
      o[HR] = 0.25;
      o[HR + 2] = 0.65;
      arms(o, -1.5, 0, 0.45, 0.6);
      o[AL] += sin(t * 0.8) * 0.12;
      o[U] = 0.1;
      o[H] = -0.08;
      o[AIR] = 1;
    },
  };
  // ---- Spaß-Bewegungen (play3d.js) ----
  LIVE.flip = function (o, t) {
    // Vorwärtssalto: eng zusammenrollen, um die Körpermitte drehen
    zero(o);
    var k = sin(Math.min(1, t) * PI);
    var a = Math.min(1, t) * PI * 2;
    o[HL] = o[HR] = -0.3 - 1.7 * k;
    o[HL + 2] = o[HR + 2] = 0.4 + 1.7 * k;
    o[HL + 1] = o[HR + 1] = 0.08;
    arms(o, -0.4 - 0.7 * k, 0.3 * k, 0.5 - 0.35 * k, 0.4 + 1.2 * k);
    o[U] = 0.55 * k;
    o[H] = 0.4 * k;
    o[R] = a;
    o[P + 1] = 2.7 * (1 - cos(a));
    o[P + 2] = -2.7 * sin(a);
    o[AIR] = 1;
  };
  LIVE.glide = function (o, t) {
    zero(o);
    var w = sin(t * 2.2);
    arms(o, -2.95, 0, 0.12, 0.18);
    o[HL] = 0.35 + w * 0.12;
    o[HR] = 0.2 - w * 0.12;
    o[HL + 2] = 0.55 + w * 0.15;
    o[HR + 2] = 0.75 - w * 0.15;
    o[HL + 1] = o[HR + 1] = 0.07;
    o[U] = 0.12;
    o[H] = -0.12;
    o[R] = 0.22 + w * 0.05;
    o[R + 2] = w * 0.06;
    o[AIR] = 1;
  };
  LIVE.hero = function (o) {
    // Landung: ein Knie und eine Faust am Boden
    zero(o);
    o[HL] = -1.5;
    o[HL + 2] = 1.75;
    o[HL + 1] = 0.2;
    o[HR] = 0.25;
    o[HR + 2] = 1.75;
    o[HR + 1] = 0.2;
    o[AR] = -0.35;
    o[AR + 1] = 0.3;
    o[AR + 3] = 0.1;
    o[AL] = 0.7;
    o[AL + 2] = 0.9;
    o[AL + 3] = 0.3;
    o[U] = 0.85;
    o[H] = -0.55;
  };
  LIVE.dive = function (o, t) {
    // Superheld: gestreckt fliegen
    zero(o);
    arms(o, -3.0, 0, 0.1, 0.05);
    o[AL] = 0.25;
    o[AL + 2] = 0.18;
    o[HL] = 0.12 + sin(t * 9) * 0.05;
    o[HR] = 0.05 - sin(t * 9) * 0.05;
    o[HR + 2] = 0.35;
    o[H] = -0.6;
    o[AIR] = 1;
  };
  LIVE.ride = function (o, t) {
    zero(o);
    var b = sin(t);
    o[HL] = o[HR] = -1.3;
    o[HL + 1] = o[HR + 1] = 0.62;
    o[HL + 2] = o[HR + 2] = 1.25;
    arms(o, -0.95 + b * 0.05, 0.25, 0.05, 0.55);
    o[U] = 0.14 + b * 0.05;
    o[H] = -0.08 - b * 0.04;
    o[AIR] = 1;
  };
  LIVE.coaster = function (o, t) {
    // Arme hoch, wenn es bergab geht (t = 0..1)
    LIVE.ride(o, t * 20);
    o[HL + 1] = o[HR + 1] = 0.12;
    var k = Math.max(0, Math.min(1, t));
    o[AL] = -0.95 - 1.9 * k;
    o[AR] = -0.95 - 1.9 * k;
    o[AL + 2] = o[AR + 2] = 0.05 + 0.35 * k;
    o[AL + 3] = o[AR + 3] = 0.6 - 0.45 * k;
  };
  LIVE.fishing = function (o, t, a) {
    // a: 1 = warten, 2 = Fisch zieht
    zero(o);
    if (a === 1.5) {
      // Fang hochhalten
      arms(o, -1.35 + sin(t * 3) * 0.05, 0.25, 0.1, 0.35);
      o[HL + 1] = o[HR + 1] = 0.12;
      o[U] = -0.12;
      o[H] = 0.12;
      return;
    }
    var p = a > 1 ? 1 : 0;
    var b = sin(t * (p ? 14 : 1.6));
    o[HL] = -0.35 - 0.2 * p;
    o[HL + 2] = 0.4 + 0.3 * p;
    o[HR] = 0.2 + 0.2 * p;
    o[HR + 2] = 0.25 + 0.2 * p;
    o[HL + 1] = o[HR + 1] = 0.14;
    o[AR] = -0.85 - 0.6 * p + b * 0.05;
    o[AR + 1] = 0.3;
    o[AR + 3] = 0.75;
    o[AL] = -0.75 - 0.5 * p + b * (p ? 0.12 : 0.03);
    o[AL + 1] = 0.75;
    o[AL + 3] = 0.95;
    o[U] = 0.06 - 0.35 * p + b * 0.02;
    o[H] = 0.05;
  };
  LIVE.sit = function (o, t) {
    zero(o);
    o[HL] = o[HR] = -1.45;
    o[HL + 1] = o[HR + 1] = 0.75;
    o[HL + 2] = o[HR + 2] = 2.0;
    arms(o, -0.45 + sin(t * 1.4) * 0.03, 0.2, 0.25, 0.5);
    o[U] = 0.03 + sin(t * 1.4) * 0.02;
    o[P + 1] = -1.45;
    o[AIR] = 1;
  };
  LIVE.danceA = function (o, t) {
    // Hopser mit Pump-Armen
    zero(o);
    var q = t * 8.2;
    var s = sin(q);
    var j = Math.abs(sin(q));
    var side2 = sin(q / 4) > 0 ? 1 : -1;
    o[HL] = -0.2 - 0.9 * Math.max(0, s);
    o[HR] = -0.2 - 0.9 * Math.max(0, -s);
    o[HL + 2] = 0.3 + 1.2 * Math.max(0, s);
    o[HR + 2] = 0.3 + 1.2 * Math.max(0, -s);
    o[HL + 1] = o[HR + 1] = 0.14;
    arms(o, -2.3 + 0.5 * s, 0, 0.35, 0.9 + 0.5 * s);
    o[U + 1] = 0.35 * s;
    o[U + 2] = 0.16 * side2 * j;
    o[H + 2] = -0.14 * s;
    o[P + 1] = 0.5 * j;
    o[P] = side2 * 0.25 * s;
    o[AIR] = j > 0.3 ? 1 : 0;
  };
  LIVE.danceB = function (o, t) {
    // Drehen mit Windmühlen-Armen
    zero(o);
    var q = t * 7;
    o[AL] = -q;
    o[AR] = -q - PI;
    o[AL + 2] = o[AR + 2] = 0.35;
    o[AL + 3] = o[AR + 3] = 0.15;
    o[HL] = -0.25 + sin(q) * 0.45;
    o[HR] = -0.25 - sin(q) * 0.45;
    o[HL + 2] = 0.45 + 0.4 * Math.max(0, -sin(q));
    o[HR + 2] = 0.45 + 0.4 * Math.max(0, sin(q));
    o[HL + 1] = o[HR + 1] = 0.18;
    o[R + 1] = t * 3.4;
    o[U] = 0.12;
  };
  LIVE.danceC = function (o, t) {
    // Roboter: ruckartig von Haltung zu Haltung
    zero(o);
    var n = Math.floor(t * 2.6);
    var k = Math.min(1, (t * 2.6 - n) * 5);
    function pose(i, j) {
      var A = [[-1.55, 0.05, 0.1, 1.55, 0.5], [-0.05, -1.55, 1.55, 0.1, -0.5], [-1.55, -1.55, 1.55, 1.55, 0], [-2.9, -0.1, 0.05, 1.2, 0.35], [-0.1, -2.9, 1.2, 0.05, -0.35], [-1.5, -1.5, 0.05, 0.05, 0]][((i % 6) + 6) % 6];
      return A[j];
    }
    function v(j) {
      return pose(n - 1, j) + (pose(n, j) - pose(n - 1, j)) * k;
    }
    o[AL] = v(0);
    o[AR] = v(1);
    o[AL + 3] = v(2);
    o[AR + 3] = v(3);
    o[AL + 2] = o[AR + 2] = 0.12;
    o[U + 1] = v(4);
    o[H + 1] = -v(4) * 1.3;
    o[HL + 1] = o[HR + 1] = 0.1;
    o[HL + 2] = o[HR + 2] = 0.15 + 0.2 * (1 - k);
    o[HL] = o[HR] = -0.08 - 0.1 * (1 - k);
  };
  LIVE.danceD = function (o, t) {
    // Hacke, Spitze, seitlich wippen
    zero(o);
    var q = t * 6.4;
    var s = sin(q);
    var c = cos(q);
    o[HL] = -0.75 * Math.max(0, s);
    o[HR] = -0.75 * Math.max(0, -s);
    o[HL + 1] = 0.12 + 0.35 * Math.max(0, s);
    o[HR + 1] = 0.12 + 0.35 * Math.max(0, -s);
    o[HL + 2] = 0.2 + 0.3 * Math.max(0, -c);
    o[HR + 2] = 0.2 + 0.3 * Math.max(0, c);
    o[AL] = 0.35;
    o[AR] = 0.35;
    o[AL + 1] = o[AR + 1] = 1.0;
    o[AL + 2] = o[AR + 2] = 0.75;
    o[AL + 3] = o[AR + 3] = 1.75;
    o[U + 2] = 0.14 * s;
    o[H + 2] = -0.18 * s;
    o[P + 1] = 0.22 * Math.abs(c);
    o[P] = 0.2 * s;
  };
  LIVE.danceE = function (o, t) {
    // Welle: läuft von einer Hand zur anderen
    zero(o);
    var q = t * 4.2;
    o[AL + 2] = 1.45 + 0.45 * sin(q);
    o[AR + 2] = 1.45 + 0.45 * sin(q - 2.2);
    o[AL + 3] = 0.35 + 0.35 * sin(q + 0.7);
    o[AR + 3] = 0.35 + 0.35 * sin(q - 2.9);
    o[U + 2] = 0.2 * sin(q - 1.1);
    o[U + 1] = 0.15 * cos(q);
    o[H + 2] = -0.2 * sin(q - 1.1);
    o[HL] = o[HR] = -0.3 - 0.15 * sin(q * 2);
    o[HL + 2] = o[HR + 2] = 0.55 + 0.3 * sin(q * 2);
    o[HL + 1] = o[HR + 1] = 0.16;
    o[P] = 0.35 * sin(q - 1.1);
  };
  LIVE.dig = function (o, t) {
    // Aufprall bei sin(t * 1.6) = 1
    var q = (t * 1.6 - PI / 2) / (PI * 2);
    sample(CLIPS.digC, q - Math.floor(q), o);
  };

  M.FIGHT_MODES = Object.keys(CLIPS).concat(Object.keys(LIVE));

  // ------------------------------------------------------------------
  // Haltung auf die Figur legen
  // ------------------------------------------------------------------
  var tmp = new Float32Array(N);
  function reach(o, i) {
    var a = o[i];
    var b = a + o[i + 2];
    // Sohle: Ferse hinten, Spitze vorn
    var foot = 1.08 * cos(b) + (b > 0 ? 0.5 * sin(b) : -0.42 * sin(b));
    return (0.92 * cos(a) + foot) * cos(o[i + 1]);
  }
  function apply(gr, L, o) {
    var fl = gr.userData.flinch;
    var fs = 0;
    var fd = 0;
    if (fl && fl.t < fl.dur) {
      var k = fl.t / fl.dur;
      fs = (k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82) * fl.s;
      fs = fs > 0 ? fs : 0;
      fd = fl.side;
    }
    L.hipL.rotation.set(o[HL], 0, -o[HL + 1]);
    L.hipR.rotation.set(o[HR], 0, o[HR + 1]);
    L.shL.rotation.set(o[AL] - fs * 0.3, o[AL + 1], -o[AL + 2] - fs * 0.3);
    L.shR.rotation.set(o[AR] - fs * 0.3, -o[AR + 1], o[AR + 2] + fs * 0.3);
    L.upper.rotation.set(o[U] - fs * 0.42, o[U + 1] + fd * fs * 0.6, o[U + 2] + fd * fs * 0.16);
    L.head.rotation.set(o[H] - fs * 0.55, o[H + 1] + fd * fs * 0.75, o[H + 2] - fd * fs * 0.22);
    if (!L.elL) return;
    L.knL.rotation.x = Math.max(0, o[HL + 2]);
    L.knR.rotation.x = Math.max(0, o[HR + 2]);
    L.elL.rotation.x = -Math.max(0, o[AL + 3]);
    L.elR.rotation.x = -Math.max(0, o[AR + 3]);
    L.wrR.rotation.x = o[W];
    // Füße auf den Boden: das längere Bein trägt
    var ground = 0;
    var air = o[AIR];
    if (air < 1) ground = (Math.max(reach(o, HL), reach(o, HR)) - 2) * (1 - air);
    L.root.position.set(o[P], o[P + 1] + ground, o[P + 2] - fs * 0.35);
    L.root.rotation.set(o[R], o[R + 1], o[R + 2]);
  }

  // ------------------------------------------------------------------
  // Kleine Einlagen (t = 0..1): der Stand läuft weiter, darüber die Geste
  // ------------------------------------------------------------------
  var tmpI = new Float32Array(N);
  function gesture(fn) {
    return function (o, t) {
      LIVE.idle(o, t * 2.4);
      tmpI.set(o);
      fn(o, t);
      var k = Math.min(1, t / 0.16, (1 - t) / 0.18);
      k = k <= 0 ? 0 : k * k * (3 - 2 * k);
      for (var i = 0; i < N; i++) o[i] = tmpI[i] + (o[i] - tmpI[i]) * k;
    };
  }
  // Hand über die Augen, Umschau halten
  LIVE.gLook = gesture(function (o, t) {
    o[AR] = -2.25;
    o[AR + 1] = 0.75;
    o[AR + 2] = 0.1;
    o[AR + 3] = 1.95;
    o[H + 1] = sin(t * 7) * 0.75;
    o[H] = -0.05;
    o[U + 1] = sin(t * 7 - 0.4) * 0.28;
  });
  // strecken
  LIVE.gStretch = gesture(function (o, t) {
    var s = sin(t * PI);
    o[AL] = o[AR] = -2.95;
    o[AL + 2] = o[AR + 2] = 0.22 + sin(t * 9) * 0.05;
    o[AL + 3] = o[AR + 3] = 0.25;
    o[U] = -0.2 * s;
    o[U + 2] = sin(t * 8) * 0.16;
    o[H] = -0.3 * s;
    o[HL + 2] = o[HR + 2] = 0;
  });
  // winken
  LIVE.gWave = gesture(function (o, t) {
    o[AR] = -2.7;
    o[AR + 2] = 0.42 + sin(t * 26) * 0.3;
    o[AR + 3] = 0.45 + sin(t * 26 + 0.6) * 0.32;
    o[U + 2] = -0.06;
    o[H + 2] = 0.12;
  });
  // auf der Stelle hüpfen
  LIVE.gHop = gesture(function (o, t) {
    var h = Math.abs(sin(t * PI * 3));
    o[P + 1] = h * 0.85;
    o[AIR] = 1;
    o[HL + 2] = o[HR + 2] = 0.55 * (1 - h);
    o[HL] = o[HR] = -0.28 * (1 - h);
    o[AL] = o[AR] = -0.4 - h * 1.7;
    o[AL + 2] = o[AR + 2] = 0.3;
    o[AL + 3] = o[AR + 3] = 0.8;
  });
  // Stirn abwischen
  LIVE.gWipe = gesture(function (o, t) {
    o[AR] = -2.35;
    o[AR + 1] = 0.5 + sin(t * 12) * 0.35;
    o[AR + 3] = 2.05;
    o[H] = 0.16;
    o[H + 1] = sin(t * 12) * 0.16;
    o[U] = 0.1;
  });
  // Muskeln zeigen
  LIVE.gFlex = gesture(function (o, t) {
    var p = 0.5 + 0.5 * sin(t * 19);
    o[AL] = o[AR] = -1.55;
    o[AL + 1] = o[AR + 1] = -1.4;
    o[AL + 2] = o[AR + 2] = 0.25;
    o[AL + 3] = o[AR + 3] = 1.7 + p * 0.45;
    o[U] = -0.08;
    o[HL + 1] = o[HR + 1] = 0.2;
    o[H + 1] = t < 0.5 ? 0.6 : -0.6;
  });
  var IDLE_ACTS = ["gLook", "gStretch", "gHop", "gWipe", "gWave", "gFlex"];
  M.IDLE_ACTS = IDLE_ACTS;
  // Landung abfedern (t = 0..1)
  LIVE.land = function (o, t) {
    LIVE.idle(o, 0);
    var c = (1 - t) * (1 - t);
    o[HL] = o[HR] = -0.85 * c;
    o[HL + 2] = o[HR + 2] = 1.55 * c;
    o[HL + 1] = o[HR + 1] = 0.07 + 0.16 * c;
    o[U] = 0.42 * c;
    o[H] = -0.2 * c;
    o[AL] = o[AR] = 0.55 * c;
    o[AL + 2] = o[AR + 2] = 0.09 + 0.75 * c;
    o[AL + 3] = o[AR + 3] = 0.24 + 0.4 * c;
  };
  // etwas über dem Kopf tragen und dabei laufen (t = Schrittphase)
  LIVE.carry = function (o, t, a) {
    LIVE.walk(o, t, a === undefined ? 1 : a);
    o[AL] = o[AR] = -2.95;
    o[AL + 1] = o[AR + 1] = 0;
    o[AL + 2] = o[AR + 2] = 0.14;
    o[AL + 3] = o[AR + 3] = 0.3;
    o[U] = 0.02;
  };
  // schleichen
  LIVE.sneak = function (o, t) {
    LIVE.walk(o, t, 0.55);
    o[HL + 2] += 0.55;
    o[HR + 2] += 0.55;
    o[HL] -= 0.35;
    o[HR] -= 0.35;
    o[U] = 0.42;
    o[H] = -0.32;
    o[H + 1] = sin(t * 0.33) * 0.85;
    o[AL] = -0.95 + sin(t) * 0.2;
    o[AR] = -0.95 - sin(t) * 0.2;
    o[AL + 3] = o[AR + 3] = 1.75;
  };
  // sprechen: mit den Händen erzählen (t = Zeit)
  LIVE.talk = function (o, t) {
    LIVE.idle(o, t);
    var a = sin(t * 2.3);
    var b = sin(t * 1.7 + 1.3);
    o[AR] = -0.75 - 0.35 * a;
    o[AR + 2] = 0.22 + 0.16 * b;
    o[AR + 3] = 1.15 + 0.35 * b;
    o[AL] = -0.45 + 0.4 * b;
    o[AL + 3] = 0.85 + 0.3 * a;
    o[H] = sin(t * 5.2) * 0.06;
    o[H + 1] = b * 0.14;
    o[U + 1] = a * 0.09;
  };

  /** Haltung ausrechnen: mode = Name aus CLIPS (t = 0..1) oder LIVE (t = Zeit / Phase) */
  M.animHuman = function (gr, t, mode, amt) {
    var L = gr.userData.limbs;
    if (!L) return;
    var o = gr.userData.pose || (gr.userData.pose = new Float32Array(N));
    if (CLIPS[mode]) {
      sample(CLIPS[mode], t, o);
      if (mode === "charge") {
        // vor Kraft beben
        var j = t < 0.8 ? sin(t * 130) * 0.03 : 0;
        o[U + 2] += j;
        o[AL + 2] += j;
        o[AR + 2] += j;
        o[P] += j * 0.8;
      }
    } else (LIVE[mode] || LIVE.idle)(o, t, amt === undefined ? 1 : amt);
    apply(gr, L, o);
  };

  /** Weiche Übergänge: von der gezeigten Haltung zur neuen gleiten */
  M.blendHuman = function (gr, dt, rate) {
    var L = gr.userData.limbs;
    var o = gr.userData.pose;
    if (!L || !o) return;
    var fl = gr.userData.flinch;
    if (fl && fl.t < fl.dur) fl.t += dt;
    var s = gr.userData.blend;
    if (!s) {
      s = gr.userData.blend = new Float32Array(N);
      s.set(o);
    }
    var k = 1 - Math.exp(-dt * (rate || 16));
    for (var i = 0; i < N; i++) {
      var d = o[i] - s[i];
      // kürzester Weg (Drehungen laufen im Kreis)
      if ((d > PI || d < -PI) && isAngle(i)) d = Math.atan2(sin(d), cos(d));
      // Kopf und Oberkörper ziehen leicht nach, das wirkt schwerer
      s[i] += d * (i >= H && i < R ? k * 0.8 : k);
    }
    tmp.set(s);
    apply(gr, L, tmp);
    if (M.faceTick) M.faceTick(gr, dt);
  };

  /** Treffer: Kopf und Oberkörper zucken zurück. side -1..1 */
  M.flinch = function (gr, strength, side, dur) {
    gr.userData.flinch = { t: 0, dur: dur || 0.34, s: strength, side: side || 0 };
  };
})(typeof window !== "undefined" ? window : globalThis);
