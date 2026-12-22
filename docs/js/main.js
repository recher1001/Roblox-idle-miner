/*
  main.js - startet das Spiel
  ===========================
  Spiellogik läuft 10x pro Sekunde, die Anzeige mit requestAnimationFrame.
  Gespeichert wird automatisch, beim Wegklicken des Tabs und beim Schließen.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var U = IM.UI;
  var C = IM.Config;
  var doc = root.document;

  var errorShown = false;
  function reportError(err) {
    if (root.console) root.console.error(err);
    if (!errorShown && U && U.toast) {
      errorShown = true;
      U.toast("Hoppla, ein Fehler ist aufgetreten. Dein Spielstand ist sicher.", "warn");
    }
  }

  // Ladebalken (index.html): p = 0..100, 100 blendet aus
  function bar(p) {
    if (root.imLoad) root.imLoad(p);
  }
  function boot() {
    G.on(U.onGame);
    U.init();
    // 3D-Welt in kleinen Schritten starten (der Balken bewegt sich); ohne WebGL bleibt die 2D-Ansicht
    var W = IM.World;
    function broken(err) {
      if (root.console) root.console.error(err);
      if (W) W.ok = false;
      go(false);
    }
    try {
      if (!W || !W.begin()) return go(false);
    } catch (err) {
      return broken(err);
    }
    var i = 0;
    var wait = 0;
    (function next() {
      var n = W.initSteps.length;
      if (i >= n) return go(true);
      bar(60 + (i / n) * 34 + 3 * (1 - Math.exp(-wait / 25)));
      // erst malen lassen, dann weiterbauen
      root.setTimeout(function () {
        try {
          // true = noch nicht fertig (Shader): gleich noch einmal fragen
          if (W.initSteps[i]()) wait++;
          else i++;
        } catch (err) {
          return broken(err);
        }
        next();
      }, wait ? 50 : 0);
    })();
  }
  function go(is3d) {
    bar(95);
    doc.body.classList.toggle("mode3d", is3d);
    var touchCapable = (root.matchMedia && root.matchMedia("(any-pointer: coarse)").matches) || (root.navigator && root.navigator.maxTouchPoints > 0);
    if (touchCapable) U.setTouch(true);
    G.start();
    if (G.saveFailed) {
      U.toast("⚠️ Speichern ist in diesem Browser nicht möglich (privater Modus?)", "warn");
    }
    // Konto: erst anmelden/registrieren, dann Mehrspieler + Startbildschirm
    var afterAccount = function () {
      // Mehrspieler: alle im selben Raum (Name kommt vom Konto)
      try {
        if (IM.Net) IM.Net.start();
      } catch (err) {
        if (root.console) root.console.warn("Mehrspieler nicht verfügbar", err);
      }
      // Startbildschirm + Intro-Film (?skipintro überspringt beides)
      var intro = false;
      if (is3d && IM.Cinema && !/[?&]skipintro\b/.test(root.location.search)) {
        try {
          intro = IM.Cinema.title();
        } catch (err) {
          if (root.console) root.console.error(err);
          if (IM.Cinema.stop) IM.Cinema.stop();
        }
      }
      if (!intro && G.isNewPlayer) U.welcome();
      if (IM.Full) root.setTimeout(IM.Full.hint, 9000);
      U.started = true;
    };
    if (IM.Account && IM.Account.start) {
      try {
        IM.Account.start(afterAccount);
      } catch (err) {
        if (root.console) root.console.error(err);
        afterAccount();
      }
    } else {
      afterAccount();
    }

    if (IM.Extra) IM.Extra.init();

    // Spiellogik
    root.setInterval(function () {
      try {
        G.tick();
      } catch (err) {
        reportError(err);
      }
    }, C.World.TickInterval * 1000);

    // Anzeige
    var lastNet = 0;
    var shown = 0;
    var loop = function (ts) {
      if (shown < 3 && ++shown === 3) bar(100); // erst zeigen, wenn die Welt gemalt ist
      try {
        U.frame();
      } catch (err) {
        reportError(err);
      }
      // im 2D-Modus: nur Rangliste/Chat (keine Figuren)
      if (!is3d && IM.Net) {
        var t = ts || Date.now();
        var dt = lastNet ? Math.min(0.5, (t - lastNet) / 1000) : 0.016;
        lastNet = t;
        try {
          IM.Net.tick(dt, null);
        } catch (err) {
          reportError(err);
        }
      }
      root.requestAnimationFrame(loop);
    };
    root.requestAnimationFrame(loop);

    // Automatisch speichern
    root.setInterval(function () {
      if (!doc.hidden) G.save();
    }, C.Data.AutosaveInterval * 1000);

    // Tab versteckt / wieder da (Handy: App gewechselt, Bildschirm aus)
    doc.addEventListener("visibilitychange", function () {
      try {
        if (doc.hidden) G.onHidden();
        else G.onVisible();
      } catch (err) {
        reportError(err);
      }
    });
    root.addEventListener("pagehide", function () {
      G.onUnload();
    });
    root.addEventListener("beforeunload", function () {
      G.onUnload();
    });
    // Speicher eines anderen Tabs nicht überschreiben: Hinweis
    var tabWarned = 0;
    root.addEventListener("storage", function (e) {
      if (e.key === C.Data.StorageKey && e.newValue && !doc.hidden && Date.now() - tabWarned > 60000) {
        tabWarned = Date.now();
        U.toast("Das Spiel ist in einem anderen Tab offen – bitte nur in einem Tab spielen.", "warn");
      }
    });
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
