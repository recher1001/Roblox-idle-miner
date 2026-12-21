/*
  fullscreen.js - das Spiel läuft immer im Vollbild
  =================================================
  Browser erlauben Vollbild nur nach einem Tipp oder Tastendruck. Deshalb geht
  das Spiel beim ersten Tippen ins Vollbild und kommt von selbst dorthin
  zurück. Beim Schreiben (Chat, Name, Passwort) bleibt alles wie es ist.
  Das iPhone kann kein Vollbild für Webseiten: dort hilft das Symbol auf dem
  Startbildschirm, dann startet das Spiel ohne Browser-Leisten.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var nav = root.navigator || {};
  var KEY = "IdleMiner_Full";
  var FS = { on: true };
  IM.Full = FS;
  var busy = false;
  var fails = 0;
  var el = doc.documentElement;
  var req = el.requestFullscreen || el.webkitRequestFullscreen;

  try {
    FS.on = root.localStorage.getItem(KEY) !== "0";
  } catch (e) {
    FS.on = true;
  }
  FS.supported = !!req && doc.fullscreenEnabled !== false;
  FS.iphone = /iPhone|iPod/.test(nav.userAgent || "");
  /** Vom Startbildschirm geöffnet: schon ohne Browser-Leisten */
  FS.standalone = function () {
    return !!nav.standalone || !!(root.matchMedia && (root.matchMedia("(display-mode: standalone)").matches || root.matchMedia("(display-mode: fullscreen)").matches));
  };
  FS.active = function () {
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  };

  function entered() {
    fails = 0;
    try {
      var o = root.screen && root.screen.orientation;
      if (o && o.lock) o.lock("landscape").catch(function () {});
    } catch (e) {
      /* nicht unterstützt */
    }
    try {
      // Esc schließt Fenster im Spiel; Esc gedrückt halten beendet das Vollbild
      if (nav.keyboard && nav.keyboard.lock) nav.keyboard.lock(["Escape"]).catch(function () {});
    } catch (e) {
      /* nicht unterstützt */
    }
  }
  FS.enter = function (cb) {
    var done = function () {
      busy = false;
      if (FS.active()) entered();
      if (cb) cb(FS.active());
    };
    if (!FS.supported || FS.active() || busy) {
      if (cb) cb(FS.active());
      return;
    }
    busy = true;
    try {
      var p;
      try {
        p = req.call(el, { navigationUI: "hide" });
      } catch (e) {
        p = req.call(el);
      }
      if (p && p.then)
        p.then(done, function () {
          fails++;
          done();
        });
      else root.setTimeout(done, 400);
    } catch (e) {
      fails++;
      done();
    }
  };
  FS.exit = function () {
    var f = doc.exitFullscreen || doc.webkitExitFullscreen;
    try {
      if (f && FS.active()) {
        var p = f.call(doc);
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {
      /* egal */
    }
  };
  FS.set = function (on) {
    FS.on = !!on;
    fails = 0;
    try {
      root.localStorage.setItem(KEY, on ? "1" : "0");
    } catch (e) {
      /* privater Modus */
    }
    if (on) FS.enter();
    else FS.exit();
  };

  function typing(t) {
    var a = doc.activeElement;
    var is = function (n) {
      return !!(n && n.tagName && (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || n.isContentEditable));
    };
    return is(t) || is(a);
  }
  function gesture(e) {
    if (!FS.on || !FS.supported || busy || fails > 6 || FS.active() || FS.standalone()) return;
    // automatische Tests laufen ohne Vollbild
    if (nav.webdriver && !/[?&]full\b/.test(root.location.search)) return;
    if (typing(e.target) || doc.getElementById("accGate")) return;
    if (e.type === "keydown" && (e.key === "Escape" || e.key === "F11" || e.ctrlKey || e.metaKey || e.altKey || e.repeat)) return;
    // der Schalter in den Einstellungen entscheidet selbst
    if (e.target && e.target.closest && e.target.closest('[data-action="fullOpt"], a[href]')) return;
    FS.enter();
  }
  ["click", "touchend", "keydown"].forEach(function (n) {
    root.addEventListener(n, gesture, { capture: true, passive: true });
  });

  /** iPhone: einmal erklären, wie es ohne Leisten geht */
  FS.hint = function () {
    if (!FS.iphone || FS.supported || FS.standalone()) return;
    try {
      if (root.localStorage.getItem(KEY + "Hint")) return;
      root.localStorage.setItem(KEY + "Hint", "1");
    } catch (e) {
      return;
    }
    if (IM.UI && IM.UI.toast) IM.UI.toast("📱 Vollbild auf dem iPhone: Teilen ⬆️ antippen, dann „Zum Home-Bildschirm“ – und von dort starten.", "info");
  };
})(typeof window !== "undefined" ? window : globalThis);
