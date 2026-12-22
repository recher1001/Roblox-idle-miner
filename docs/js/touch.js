/*
  touch.js - viele Finger gleichzeitig
  ====================================
  Laufen + Springen + Knöpfe drücken muss zusammen gehen. Auf dem iPad gibt es dabei zwei Fallen:
  1. Solange ein Finger liegt, macht der Browser aus dem zweiten Finger keinen "click".
     -> Tippt man mit mehreren Fingern, lösen wir den Klick selbst aus.
  2. Der Browser hält zwei Finger für Zoomen und bricht alle Berührungen ab.
     -> Auf Spielknöpfen, und sobald mehrere Finger liegen, wird das verhindert.
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var doc = root.document;
  if (!doc || !doc.addEventListener) return;
  var T = {};
  IM.Touch = T;
  // Knöpfe, die schon beim Drücken reagieren (brauchen keinen click)
  var PRESS = "#joy, #jumpBtn, #slowBtn, #mountBtn, #prompt, .ft-tb, .ft-sk, .ft-emb";
  var fingers = {}; // id -> { el, x, y, moved, multi }
  T.count = 0;

  // Einstellungen: Größe (0-2), Höhe (0-2), Joystick unter dem Daumen (0/1)
  var KEY = "IdleMiner_Thumb";
  T.opts = { size: 1, high: 1, float: 1 };
  try {
    var sv = JSON.parse(root.localStorage.getItem(KEY) || "{}");
    ["size", "high", "float"].forEach(function (k) {
      if (typeof sv[k] === "number" && sv[k] >= 0 && sv[k] <= 2) T.opts[k] = Math.floor(sv[k]);
    });
  } catch (e) {
    /* egal */
  }
  T.apply = function () {
    if (!doc.body) return;
    doc.body.setAttribute("data-ts", T.opts.size);
    doc.body.setAttribute("data-th", T.opts.high);
  };
  T.set = function (k, v) {
    if (!(k in T.opts)) return;
    T.opts[k] = v;
    T.apply();
    try {
      root.localStorage.setItem(KEY, JSON.stringify(T.opts));
    } catch (e) {
      /* egal */
    }
  };
  T.apply();

  function in3d() {
    return doc.body && doc.body.classList.contains("mode3d");
  }
  function field(n) {
    return n && n.closest && n.closest("input, textarea, select");
  }
  function button(n) {
    return n && n.closest ? n.closest("[data-action], button, summary, a") : null;
  }
  var opt = { capture: true, passive: false };

  doc.addEventListener(
    "touchstart",
    function (e) {
      T.count = e.touches.length;
      var many = e.touches.length > 1;
      var i;
      if (many) for (i in fingers) fingers[i].multi = true;
      for (i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        fingers[t.identifier] = { el: button(t.target), x: t.clientX, y: t.clientY, moved: false, multi: many };
      }
      if (!in3d() || !e.cancelable || field(e.target)) return;
      // kein Zoomen, kein Abbrechen durch den Browser
      if (e.target.closest && e.target.closest(PRESS)) e.preventDefault();
    },
    opt
  );
  doc.addEventListener(
    "touchmove",
    function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        var f = fingers[t.identifier];
        if (f && Math.abs(t.clientX - f.x) + Math.abs(t.clientY - f.y) > 16) f.moved = true;
      }
      if (e.touches.length > 1 && e.cancelable && in3d()) e.preventDefault();
    },
    opt
  );
  function up(e) {
    T.count = e.touches.length;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      var f = fingers[t.identifier];
      delete fingers[t.identifier];
      if (!f || e.type !== "touchend" || !f.multi || f.moved || !f.el || !in3d()) continue;
      if (f.el.matches(PRESS) || f.el.disabled || !doc.contains(f.el)) continue;
      // Der Browser würde hier gar keinen (oder einen doppelten) Klick machen
      if (e.cancelable) e.preventDefault();
      f.el.click();
    }
    // Sicherheitsnetz: kein Finger mehr da -> nichts darf hängen bleiben
    if (!e.touches.length) {
      fingers = {};
      if (T.onAllUp) T.onAllUp();
    }
  }
  doc.addEventListener("touchend", up, opt);
  doc.addEventListener("touchcancel", up, opt);
  // Safari: Zoomen mit zwei Fingern
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (n) {
    doc.addEventListener(
      n,
      function (e) {
        if (in3d()) e.preventDefault();
      },
      opt
    );
  });
})(typeof window !== "undefined" ? window : globalThis);
