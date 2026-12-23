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
  // Gangart nach Tempo: [Tempo, Ausschlag, Anteil am Boden, Knie im Schwung, Knie beim Abfedern, Flughöhe]
  var GAIT = [
    [0, 0.2, 0.66, 0.45, 0.06, 0],
    [4, 0.42, 0.62, 0.6, 0.14, 0],
    [11, 0.64, 0.47, 1.2, 0.3, 0.1],
    [18, 0.8, 0.39, 1.6, 0.42, 0.22],
    [27, 0.95, 0.33, 1.95, 0.5, 0.34],
  ];
  var gt = [0, 0, 0, 0, 0, 0];
  function gaitAt(sp) {
    var i = 1;
    while (i < GAIT.length - 1 && sp > GAIT[i][0]) i++;
    var a = GAIT[i - 1];
    var b = GAIT[i];
    var k = Math.max(0, Math.min(1, (sp - a[0]) / (b[0] - a[0])));
    for (var n = 0; n < 6; n++) gt[n] = a[n] + (b[n] - a[n]) * k;
    return gt;
  }
  function stanceKnee(u, g) {
    return 0.1 + g[4] * sin(PI * Math.min(1, u * 1.25)) + (u > 0.72 ? (u - 0.72) * (u - 0.72) * 4 * (0.3 + g[4]) : 0);
  }
  // Hüftwinkel, damit der Punkt am Boden (Ferse, Sohle oder Zehen) genau stehen bleibt
  function stanceHip(u, g, k) {
    var D = 2 * sin(g[1]) * (2 * u - 1);
    var x = 0.92 + 1.08 * cos(k);
    var y = 1.08 * sin(k);
    var len = Math.sqrt(x * x + y * y);
    var ph = Math.atan2(y, x);
    var a = 0;
    var c = 0;
    for (var i = 0; i < 3; i++) {
      a = Math.asin(lim((D + c) / len, 0.95)) - ph;
      var b = a + k;
      c = b > 0 ? -0.72 * (1 - cos(b)) : 0.5 * (1 - cos(b));
    }
    return a;
  }
  /** Ein Bein: p = 0 Ferse setzt auf, bis duty am Boden (Fuß wandert gleichmäßig nach hinten), dann Schwung */
  function leg(o, i, p, g) {
    p -= Math.floor(p);
    var du = g[2];
    var u;
    if (p < du) {
      u = p / du;
      // dieselbe Strecke in gleichen Zeiten: kein Rutschen
      o[i + 2] = stanceKnee(u, g);
      o[i] = stanceHip(u, g, o[i + 2]);
    } else {
      u = (p - du) / (1 - du);
      var e = 0.5 - 0.5 * cos(PI * Math.min(1, u * 1.12));
      var k1 = stanceKnee(1, g);
      var a1 = stanceHip(1, g, k1);
      var a0 = stanceHip(0, g, 0.1);
      o[i] = a1 + (a0 - a1) * e - (0.1 * u + 0.45 * Math.max(0, 0.8 - g[1])) * sin(PI * u);
      o[i + 2] = 0.1 + (k1 - 0.1) * Math.max(0, 1 - u * 4) + g[3] * Math.pow(sin(PI * Math.pow(u, 0.72)), 1.3);
    }
    o[i + 1] = 0.03;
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
  function lookAt(n) {
    var v = sin(n * 12.9898) * 43758.5453;
    v -= Math.floor(v);
    return v < 0.35 ? 0 : (v - 0.675) * 1.7;
  }
  var cur = null; // Bewegungsdaten der Figur, die gerade gerechnet wird
  var LIVE = {
    idle: function (o, t) {
      zero(o);
      var b = sin(t * 1.5);
      var b2 = sin(t * 1.5 - 0.5);
      // Gewicht wandert langsam von Bein zu Bein und bleibt dort eine Weile
      var w = sin(t * 0.42);
      w = w * (1.5 - 0.5 * w * w);
      arms(o, 0.02 + b2 * 0.025, 0.12, 0.1 + b2 * 0.022, 0.22 + b2 * 0.03);
      o[AL] += w * 0.04;
      o[AR] -= w * 0.04;
      o[HL] = -0.05 - 0.05 * Math.max(0, w);
      o[HR] = -0.05 - 0.05 * Math.max(0, -w);
      o[HL + 1] = 0.08 + w * 0.045;
      o[HR + 1] = 0.08 - w * 0.045;
      o[HL + 2] = 0.05 + 0.2 * Math.max(0, w);
      o[HR + 2] = 0.05 + 0.2 * Math.max(0, -w);
      o[P] = w * 0.09;
      o[U] = 0.015 + b * 0.022;
      o[U + 1] = w * 0.05;
      o[U + 2] = w * 0.03;
      // Kopf schaut kurz irgendwohin und bleibt dann dort
      var n = t / 2.9;
      var f = Math.floor(n);
      var k = Math.min(1, (n - f) * 6);
      k = k * k * (3 - 2 * k);
      var h0 = lookAt(f - 1);
      var h1 = lookAt(f);
      o[H + 1] = h0 + (h1 - h0) * k;
      o[H] = -0.03 - b * 0.015 + 0.05 * sin(f * 2.3) * k;
      o[H + 2] = -w * 0.03 + o[H + 1] * 0.06;
      o[U + 1] += o[H + 1] * 0.12;
    },
    // Laufen: vom Schlendern bis zum Rennen, die Schrittlänge passt zum Tempo
    walk: function (o, t, a) {
      zero(o);
      var mo = cur;
      var sp = mo && mo.sp > 0.8 ? mo.sp : a > 0.55 ? 8 + (a - 0.55) * 31 : a * 14;
      var g = gaitAt(sp);
      var p = t / (PI * 2);
      leg(o, HL, p, g);
      leg(o, HR, p + 0.5, g);
      var r = Math.max(0, Math.min(1, (sp - 7) / 15));
      var A = g[1];
      // Arme schwingen gegengleich und kommen einen Moment später
      var c = cos(t - 0.45);
      var s = cos(t - 0.15);
      var sw = A * (0.72 + 0.1 * r);
      o[AL] = sw * c - 0.12 * r;
      o[AR] = -sw * c - 0.12 * r;
      // vorn zur Mitte, hinten nach außen
      o[AL + 1] = 0.1 + 0.3 * r * Math.max(0, -c);
      o[AR + 1] = 0.1 + 0.3 * r * Math.max(0, c);
      o[AL + 2] = 0.1 + 0.05 * r + 0.07 * Math.max(0, c);
      o[AR + 2] = 0.1 + 0.05 * r + 0.07 * Math.max(0, -c);
      var d = cos(t - 0.8);
      o[AL + 3] = 0.22 + 1.05 * r + (0.2 + 0.28 * r) * -d;
      o[AR + 3] = 0.22 + 1.05 * r + (0.2 + 0.28 * r) * d;
      // Schultern drehen gegen die Hüfte, der Kopf bleibt ruhig nach vorn
      o[R + 1] = -s * 0.1 * A;
      o[U + 1] = s * (0.12 + 0.2 * A);
      o[H + 1] = -(o[U + 1] + o[R + 1]) * 0.9;
      o[U] = 0.03 + 0.17 * r + 0.035 * r * cos(2 * t - 0.9);
      o[H] = -0.6 * o[U] - 0.03 * r * cos(2 * t - 1.6);
      // Gewicht über das Standbein
      var w = sin(t - 0.35);
      o[P] = w * -0.09 * (1 - 0.6 * r);
      o[U + 2] = w * -0.045;
      o[H + 2] = w * 0.04;
      // kurz fliegen, wenn beide Füße in der Luft sind
      var du = g[2];
      if (du < 0.5) {
        var q = (p * 2 - Math.floor(p * 2)) / 2; // ein halber Schrittzyklus
        if (q > du) o[P + 1] = g[5] * sin((PI * (q - du)) / (0.5 - du));
      }
    },
    run: function (o, t, a) {
      LIVE.walk(o, t, Math.max(0.7, a || 1));
      var s = cos(t - 0.4);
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
    // Sprung: strecken, oben anziehen, zur Landung die Beine ausfahren
    jump: function (o, t) {
      zero(o);
      var v = cur ? cur.vy : 0;
      var up = Math.max(0, Math.min(1, v / 26));
      var dn = Math.max(0, Math.min(1, -v / 34));
      var top = 1 - up - dn;
      var fl = sin(t * 0.9);
      o[HL] = -1.15 * up - 1.05 * top - 0.42 * dn;
      o[HL + 2] = 1.25 * up + 1.5 * top + 0.5 * dn;
      o[HR] = 0.5 * up - 0.15 * top - 0.12 * dn;
      o[HR + 2] = 0.2 * up + 1.15 * top + 0.4 * dn;
      o[HL + 1] = o[HR + 1] = 0.05 + 0.12 * dn;
      o[AL] = -2.2 * up - 1.2 * top - 0.55 * dn;
      o[AR] = -1.1 * up - 0.95 * top - 0.45 * dn;
      o[AL + 2] = 0.18 * up + 0.5 * top + 1.15 * dn + fl * 0.12 * dn;
      o[AR + 2] = 0.3 * up + 0.5 * top + 1.15 * dn - fl * 0.12 * dn;
      o[AL + 3] = 0.45 * up + 0.8 * top + 0.4 * dn;
      o[AR + 3] = 0.9 * up + 0.8 * top + 0.4 * dn;
      o[U] = -0.06 * up + 0.16 * top + 0.2 * dn;
      o[U + 1] = 0.2 * up;
      o[H] = -0.22 * up + 0.02 * top + 0.12 * dn;
      o[H + 1] = -0.2 * up;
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
    var foot = 1.08 * cos(b) + (b > 0 ? 0.72 * sin(b) : -0.5 * sin(b));
    return (0.92 * cos(a) + foot) * cos(o[i + 1]);
  }
  var tmpA = new Float32Array(N);
  // Schulter rückt beim Heben zum Körper, sonst klafft dort eine Lücke
  function shoulder(g, a, tw, out) {
    var b = g.userData.at || (g.userData.at = { x: g.position.x, y: g.position.y });
    var up = Math.max(0, -cos(a) * cos(out));
    g.position.x = b.x - (b.x < 0 ? -1 : 1) * (0.4 * Math.max(0, sin(out) * cos(tw)) + 0.22 * up);
    g.position.y = b.y - 0.5 * up;
  }
  function apply(gr, L, o) {
    var fl = gr.userData.flinch;
    var fs = 0;
    var fd = 0;
    if (fl && fl.t < fl.dur) {
      // Treffer: schnell zurück, dann gedämpft ausfedern
      var k = fl.t / fl.dur;
      fs = (k < 0.14 ? sin((k / 0.14) * PI * 0.5) : Math.exp(-(k - 0.14) * 4.2) * cos((k - 0.14) * 5.4)) * (1 - k * k * k) * fl.s;
      fd = fl.side;
    }
    var mo = gr.userData.mo;
    if (mo && mo.on > 0.01) {
      tmpA.set(o);
      o = tmpA;
      var on = mo.on;
      // Anlaufen und Bremsen: Becken und Oberkörper wandern vor die Füße oder dahinter
      var ln = mo.lean * on;
      o[U] += ln * 0.75;
      o[H] -= ln * 0.45;
      o[P + 2] += ln * 0.9;
      o[HL] += ln * 0.45;
      o[HR] += ln * 0.45;
      o[AL] -= ln * 0.5;
      o[AR] -= ln * 0.5;
      // Kurve: in die Kurve legen
      var bk = mo.bank * on;
      o[P] += bk * 0.9;
      o[HL + 1] += bk * 0.45;
      o[HR + 1] -= bk * 0.45;
      o[U + 2] -= bk * 0.7;
      o[H + 2] += bk * 0.4;
      o[H + 1] += bk * 0.8;
      // Landung: Knie federn ab
      var sq = mo.sq * on;
      if (sq > 0) {
        o[HL] -= 0.8 * sq;
        o[HR] -= 0.7 * sq;
        o[HL + 2] += 1.5 * sq;
        o[HR + 2] += 1.5 * sq;
        o[HL + 1] += 0.12 * sq;
        o[HR + 1] += 0.12 * sq;
        o[U] += 0.38 * sq;
        o[H] -= 0.2 * sq;
      } else {
        o[U] += 0.25 * sq;
      }
      o[AL + 2] += 0.55 * Math.abs(sq);
      o[AR + 2] += 0.55 * Math.abs(sq);
      o[AL] += 0.3 * sq;
      o[AR] += 0.3 * sq;
    }
    L.hipL.rotation.set(o[HL], 0, -o[HL + 1]);
    L.hipR.rotation.set(o[HR], 0, o[HR + 1]);
    L.shL.rotation.set(o[AL] - fs * 0.3, o[AL + 1], -o[AL + 2] - Math.abs(fs) * 0.3);
    L.shR.rotation.set(o[AR] - fs * 0.3, -o[AR + 1], o[AR + 2] + Math.abs(fs) * 0.3);
    L.upper.rotation.set(o[U] - fs * 0.42, o[U + 1] + fd * fs * 0.6, o[U + 2] + fd * fs * 0.16);
    L.head.rotation.set(o[H] - fs * 0.55, o[H + 1] + fd * fs * 0.75, o[H + 2] - fd * fs * 0.22);
    if (!L.elL) return;
    shoulder(L.shL, o[AL], o[AL + 1], o[AL + 2]);
    shoulder(L.shR, o[AR], o[AR + 1], o[AR + 2]);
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
    if (mo && L.tails) sway(L, mo);
  }
  // Umhang, Zopf und Ähnliches hängen an einem Gelenk und wehen nach
  function sway(L, mo) {
    for (var i = 0; i < L.tails.length; i++) {
      var q = L.tails[i];
      q.g.rotation.x = q.x0 + Math.max(q.min, Math.min(q.max, mo.tail * q.k + sin(mo.ck * q.w) * q.b * (0.4 + Math.min(1, mo.sp * 0.05)))) - L.upper.rotation.x * q.u;
      q.g.rotation.z = mo.tailS * q.k * 0.8;
    }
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
    // Oberarme zur Seite, Unterarme senkrecht nach oben
    o[AL] = o[AR] = -1.4;
    o[AL + 2] = o[AR + 2] = 1.35 + p * 0.1;
    o[AL + 3] = o[AR + 3] = 1.85 + p * 0.35;
    o[U] = -0.08;
    o[HL + 1] = o[HR + 1] = 0.2;
    o[H + 1] = t < 0.5 ? 0.6 : -0.6;
  });
  // am Hinterkopf kratzen und nachdenken
  LIVE.gScratch = gesture(function (o, t) {
    var q = sin(t * 34);
    o[AR] = -2.6 + q * 0.05;
    o[AR + 1] = 1.25;
    o[AR + 2] = 0.5;
    o[AR + 3] = 2 + q * 0.13;
    o[H] = 0.12;
    o[H + 1] = -0.22 + 0.12 * sin(t * 5);
    o[H + 2] = 0.16 + q * 0.012;
    o[U + 2] = 0.05;
  });
  var IDLE_ACTS = ["gLook", "gScratch", "gStretch", "gHop", "gWipe", "gWave", "gFlex"];
  M.IDLE_ACTS = IDLE_ACTS;
  // Landung abfedern (t = 0..1)
  LIVE.land = function (o, t) {
    LIVE.idle(o, 0);
    var c = (1 - t) * (1 - t) * 0.5; // den Rest macht die Feder in feel()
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

  // Schläge bekommen mehr Wucht: tiefer ausholen, Treffer kurz stehen lassen, durchziehen
  function heavy(name) {
    var c = CLIPS[name];
    if (!c || c.length < 3) return;
    var a = c[0];
    var hit = null;
    for (var i = 1; i < c.length; i++) if (Math.abs(c[i].t - 0.3) < 0.001) hit = i;
    if (hit !== 1) return;
    var h = c[1];
    var f = c[2];
    var w = new Float32Array(N);
    var st = new Float32Array(N);
    var th = new Float32Array(N);
    for (var n = 0; n < N; n++) {
      var d = a.v[n] - h.v[n];
      var arm = n >= AL && n < U;
      w[n] = n === AIR ? a.v[n] : a.v[n] + d * (arm ? 0.1 : 0.16);
      st[n] = h.v[n] + (f.v[n] - h.v[n]) * 0.08;
      th[n] = n >= U && n < H && n !== U ? f.v[n] + (h.v[n] - a.v[n]) * 0.1 : f.v[n];
    }
    f.v = th;
    c.splice(1, 0, { t: 0.13, v: w, e: "" });
    c.splice(3, 0, { t: 0.4, v: st, e: "" });
    if (f.t < 0.5) f.t = 0.5;
  }
  ["punchL", "punchR", "hook", "kick", "slashR", "slashL", "slashDown", "slam"].forEach(heavy);

  // Bei diesen Bewegungen folgt der Körper dem Tempo (Neigen, Abfedern) ...
  var BODY = { idle: 1, walk: 1, run: 1, carry: 1, jump: 1, sneak: 1, land: 1, talk: 1 };
  // ... und hier darf nichts nachhinken, sonst rutschen die Füße
  var STEP = { walk: 1, run: 1, carry: 1, sneak: 1, climb: 1, strafe: 1 };
  function motion(gr) {
    var u = gr.userData;
    if (!u.mo) {
      u.mo = { x: gr.position.x, y: gr.position.y, z: gr.position.z, f: gr.rotation.y, px: gr.position.x, pz: gr.position.z, sp: 0, vf: 0, vs: 0, vy: 0, fall: 0, yr: 0, lean: 0, leanV: 0, bank: 0, bankV: 0, sq: 0, sqV: 0, tail: 0, tailV: 0, tailS: 0, tailSV: 0, on: 0, ck: Math.random() * 9, ph: 0, lt: 0, mode: "", last: null };
    }
    return u.mo;
  }

  /** Haltung ausrechnen: mode = Name aus CLIPS (t = 0..1) oder LIVE (t = Zeit / Phase) */
  M.animHuman = function (gr, t, mode, amt) {
    var L = gr.userData.limbs;
    if (!L || !L.root) return;
    var o = gr.userData.pose || (gr.userData.pose = new Float32Array(N));
    var mo = motion(gr);
    mo.was = mo.mode;
    mo.mode = mode;
    cur = mo;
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
    } else {
      if (mode === "walk" && amt < 0.2 && mo.sp < 0.8) {
        mode = mo.mode = "idle";
        t = t * 0.5;
      } else if (mode === "walk" || mode === "run" || mode === "carry") {
        // Schrittphase aus dem wirklich gelaufenen Weg: Füße bleiben stehen, wo sie aufsetzen
        var dx = gr.position.x - mo.px;
        var dz = gr.position.z - mo.pz;
        var way = Math.sqrt(dx * dx + dz * dz) / (gr.scale.x || 1);
        var dp = t - mo.lt;
        if (!(dp > 0 && dp < 2)) dp = 0;
        if (way > 0.002 && way < 4 && mo.sp > 0.8) {
          var g = gaitAt(mo.sp);
          dp = (way * PI * g[2]) / (2 * sin(g[1]));
        }
        mo.ph += Math.min(1.9, dp);
        mo.lt = t;
        t = mo.ph;
      }
      (LIVE[mode] || LIVE.idle)(o, t, amt === undefined ? 1 : amt);
    }
    mo.px = gr.position.x;
    mo.pz = gr.position.z;
    cur = null;
    apply(gr, L, o);
  };

  // gedämpfte Feder: gibt den neuen Wert zurück, Tempo steht in mo[v]
  function spring(mo, k, v, to, om, ze, dt) {
    var n = Math.min(10, Math.ceil((om * dt) / 0.5));
    var h = dt / n;
    for (var i = 0; i < n; i++) {
      mo[v] += ((to - mo[k]) * om * om - 2 * ze * om * mo[v]) * h;
      mo[k] += mo[v] * h;
    }
  }
  function lim(v, a) {
    return v > a ? a : v < -a ? -a : v;
  }
  /** Tempo, Neigung, Abfedern und Wehen aus der Bewegung der Figur ablesen */
  function feel(gr, mo, dt) {
    var p = gr.position;
    var sc = gr.scale.x || 1;
    var dx = p.x - mo.x;
    var dy = p.y - mo.y;
    var dz = p.z - mo.z;
    mo.x = p.x;
    mo.y = p.y;
    mo.z = p.z;
    var df = gr.rotation.y - mo.f;
    mo.f = gr.rotation.y;
    if (df > PI || df < -PI) df = Math.atan2(sin(df), cos(df));
    if (!(dt > 0)) return;
    if (dx * dx + dz * dz > 40 || dy > 8 || dy < -14) {
      dx = dy = dz = df = 0; // versetzt, nicht gelaufen
      mo.fall = 0;
    }
    var q = 1 / (dt * sc);
    var c = cos(mo.f);
    var s = sin(mo.f);
    var fw = lim((dx * s + dz * c) * q, 60);
    var sd = lim((dx * c - dz * s) * q, 60);
    var k1 = 1 - Math.exp(-dt * 16);
    var k2 = 1 - Math.exp(-dt * 5);
    mo.sp += (Math.min(45, Math.sqrt(dx * dx + dz * dz) * q) - mo.sp) * k1;
    mo.vf += (fw - mo.vf) * k1;
    mo.vs += (mo.vf - mo.vs) * k2;
    mo.vy += (lim(dy * q, 90) - mo.vy) * (1 - Math.exp(-dt * 30));
    mo.yr += (lim(df / dt, 9) - mo.yr) * k1;
    mo.ck += dt;
    var body = BODY[mo.mode] || (mo.mode.charAt(0) === "g" && mo.mode !== "glide" && mo.mode !== "guard" && mo.mode !== "getup");
    mo.on += ((body ? 1 : 0) - mo.on) * (1 - Math.exp(-dt * 14));
    var air = mo.mode === "jump";
    if (air) mo.fall = Math.min(mo.fall, mo.vy);
    else if (mo.fall < -8) {
      if (body) mo.sqV += Math.min(1, -mo.fall / 50) * (mo.sp > 6 ? 13 : 21);
      mo.fall = 0;
    } else mo.fall = 0;
    spring(mo, "lean", "leanV", air ? 0 : lim((mo.vf - mo.vs) * 0.02, 0.34), 13, 0.62, dt);
    spring(mo, "bank", "bankV", air ? 0 : lim(mo.yr * mo.sp * 0.0022, 0.3), 12, 0.7, dt);
    spring(mo, "sq", "sqV", 0, 15, 0.55, dt);
    if (gr.userData.limbs.tails) {
      spring(mo, "tail", "tailV", lim(mo.vf * 0.034, 1.1) + lim(-mo.vy * 0.03, 1.2), 9, 0.45, dt);
      spring(mo, "tailS", "tailSV", lim(-mo.yr * 0.06 - sd * 0.01, 0.6), 9, 0.4, dt);
    }
  }

  /** Weiche Übergänge: von der gezeigten Haltung zur neuen gleiten */
  M.blendHuman = function (gr, dt, rate) {
    var L = gr.userData.limbs;
    var o = gr.userData.pose;
    if (!L || !o) return;
    var fl = gr.userData.flinch;
    if (fl && fl.t < fl.dur) fl.t += dt;
    var mo = motion(gr);
    feel(gr, mo, dt);
    var s = gr.userData.blend;
    if (!s || !mo.last) {
      // neue Figur (oder eine, die nur die alte Haltung geerbt hat, z. B. bei der Anprobe)
      if (!s) {
        s = gr.userData.blend = new Float32Array(N);
        s.set(o);
      }
      mo.last = new Float32Array(N);
      mo.vel = new Float32Array(N);
      mo.last.set(o);
    }
    rate = rate || 16;
    var step = STEP[mo.mode] && mo.shown === mo.mode;
    mo.shown = mo.mode;
    var k = 1 - Math.exp(-dt * (step ? Math.min(rate, 14) : rate));
    // Arme und Kopf an einer Feder: sie schwingen ein wenig nach
    var om = rate * 1.9;
    var sub = Math.min(8, Math.ceil((om * dt) / 0.55));
    var h = dt / sub;
    var last = mo.last;
    var vel = mo.vel;
    for (var i = 0; i < N; i++) {
      // Schritte laufen ohne Verzögerung mit, nur der Unterschied vom Übergang klingt ab
      if (step) {
        s[i] += (o[i] - last[i]);
        vel[i] = 0;
      }
      last[i] = o[i];
      var d = o[i] - s[i];
      // kürzester Weg (Drehungen laufen im Kreis)
      if ((d > PI || d < -PI) && isAngle(i)) d = Math.atan2(sin(d), cos(d));
      if (!step && ((i >= AL && i < U) || (i >= H && i < R))) {
        var e = -d; // Abstand zum Ziel
        for (var n = 0; n < sub; n++) {
          vel[i] += (-e * om * om - 1.44 * om * vel[i]) * h;
          e += vel[i] * h;
        }
        s[i] += e + d;
      } else {
        vel[i] = 0;
        // Oberkörper zieht leicht nach, das wirkt schwerer
        s[i] += d * (i >= U && i < H ? k * 0.8 : k);
      }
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
