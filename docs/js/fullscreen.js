/*
  fullscreen.js - das Spiel läuft immer im Vollbild
  =================================================
  Browser erlauben Vollbild nur nach einem Tipp oder Tastendruck. Deshalb geht
  das Spiel beim ersten Tippen ins Vollbild und kommt von selbst dorthin
  zurück. Beim Schreiben (Chat, Name, Passwort) bleibt alles wie es ist.
  Das iPhone kann kein Vollbild für Webseiten: dort hilft das Symbol auf dem
  Startbildschirm, dann startet das Spiel ohne Browser-Leisten.
  iPad: Safari und Chrome beenden das Vollbild bei jedem schnellen Wischen nach
  unten (feste Geste im Browser, eine Seite kann sie nicht abschalten). Genau so
  wischt man aber beim Laufen und Umschauen. Darum geht das Spiel dort nicht von
  selbst ins Vollbild, sondern erklärt einmal den Weg über den Startbildschirm.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var nav = root.navigator || {};
  // iPadOS meldet sich oft als Mac, hat aber einen Touchscreen
  var ipad = /iPad/.test(nav.userAgent || "") || (/Mac/.test(nav.platform || "") && nav.maxTouchPoints > 1);
  var KEY = ipad ? "IdleMiner_FullPad" : "IdleMiner_Full";
  var FS = { on: true };
  IM.Full = FS;
  var busy = false;
  var fails = 0;
  var el = doc.documentElement;
  var req = el.requestFullscreen || el.webkitRequestFullscreen;

  try {
    var saved = root.localStorage.getItem(KEY);
    FS.on = ipad ? saved === "1" : saved !== "0";
  } catch (e) {
    FS.on = !ipad;
  }
  FS.ipad = ipad;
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

  // Ohne Vollbild darf Wischen nach unten die Seite nicht ziehen oder neu laden
  var from = null;
  function scroller(n) {
    for (; n && n !== doc.body && n.nodeType === 1; n = n.parentNode) {
      if (n.tagName === "INPUT" || n.tagName === "TEXTAREA") return true;
      if ((n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1) && /auto|scroll/.test(root.getComputedStyle(n).overflow)) return true;
    }
    return false;
  }
  doc.addEventListener(
    "touchstart",
    function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t && e.touches.length === 1) from = { x: t.clientX, y: t.clientY, free: scroller(e.target) };
    },
    { capture: true, passive: true }
  );
  doc.addEventListener(
    "touchmove",
    function (e) {
      if (!from || from.free || !e.cancelable || !doc.body.classList.contains("mode3d")) return;
      var t = e.touches[0];
      // kleine Wackler beim Tippen bleiben ein Tippen
      if (t && Math.abs(t.clientX - from.x) + Math.abs(t.clientY - from.y) > 6) e.preventDefault();
    },
    { capture: true, passive: false }
  );

  /** iPad: Anleitung für das Vollbild, das beim Wischen nicht ausgeht */
  FS.guide = function () {
    IM.UI.popup(
      '<div class="popup full-pop"><h2>⛶ Echtes Vollbild</h2>' +
        "<p>So bleibt das Spiel immer groß – auch wenn du wischst:</p>" +
        '<ol class="full-steps"><li><b>Teilen</b><span>Tippe oben im Browser auf das Teilen-Zeichen (Kästchen mit Pfeil nach oben).</span></li>' +
        "<li><b>Zum Home-Bildschirm</b><span>Tippe darauf und dann auf „Hinzufügen“.</span></li>" +
        "<li><b>Starten</b><span>Öffne das Spiel über das neue Symbol und logge dich mit deinem Konto ein.</span></li></ol>" +
        '<div class="btns">' +
        IM.UI.h.btn("btn-green btn-big", "Alles klar!", "popupClose") +
        "</div></div>"
    );
  };
  /** erst zeigen, wenn gerade nichts anderes läuft */
  var still = 0;
  function guideOnce(tries) {
    if (FS.standalone() || FS.on || tries > 200) return;
    var quiet = IM.UI && !IM.UI.panel && !IM.UI.popupIsOpen() && !doc.getElementById("accGate") && !(IM.Cinema && IM.Cinema.active()) && !(IM.Fight && IM.Fight.active()) && !typing(null) && !doc.hidden;
    // erst, wenn man kurz ruhig steht (nie mitten beim Laufen)
    var pl = IM.World && IM.World.ok && IM.World.debug ? IM.World.debug.player : null;
    if (pl && ((pl.speed || 0) > 0.05 || !pl.onGround)) quiet = false;
    if (IM.Touch && IM.Touch.count) quiet = false;
    still = quiet ? still + 1 : 0;
    if (still < 4) {
      root.setTimeout(function () {
        guideOnce(tries + 1);
      }, 3000);
      return;
    }
    try {
      if (root.localStorage.getItem(KEY + "Hint")) return;
      root.localStorage.setItem(KEY + "Hint", "1");
    } catch (e) {
      return;
    }
    FS.guide();
  }

  /** einmal erklären, wie es ohne Leisten geht */
  FS.hint = function () {
    if (ipad) return guideOnce(0);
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
