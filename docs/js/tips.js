/*
  tips.js - kleine Sprechblasen, die auf einen Knopf zeigen
  =========================================================
  Immer nur eine, nur wenn gerade Ruhe ist, und nie wieder, sobald man den
  Knopf einmal benutzt hat (oder die Blase dreimal gesehen hat).
  IM.Tips.add({ id, target: () => Element, when: () => bool, text, icon })
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var doc = root.document;
  var KEY = "IdleMiner_Tips";
  var MAX = 3; // so oft höchstens zeigen
  var GAP = 75; // Sekunden Pause zwischen zwei Blasen
  var T = {};
  IM.Tips = T;
  var list = [];
  var seen = {}; // id -> Anzahl (99 = erledigt)
  var cur = null; // { tip, el, t, target }
  var wait = 14;
  try {
    seen = JSON.parse(root.localStorage.getItem(KEY) || "{}") || {};
  } catch (e) {
    seen = {};
  }
  function save() {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(seen));
    } catch (e) {
      /* egal */
    }
  }
  T.add = function (tip) {
    list.push(tip);
  };
  T.done = function (id) {
    if (seen[id] !== 99) {
      seen[id] = 99;
      save();
    }
    if (cur && cur.tip.id === id) close();
  };
  T.reset = function () {
    seen = {};
    wait = 2;
    save();
  };
  T.show = function (id) {
    var t = list.filter(function (x) {
      return x.id === id;
    })[0];
    if (!t) return false;
    close();
    return open(t);
  };
  T.current = function () {
    return cur ? cur.tip.id : null;
  };
  function busy() {
    var U = IM.UI;
    if (!U || !IM.Game || !IM.Game.data) return true;
    if (U.panel || U.popupIsOpen()) return true;
    if (IM.Cinema && IM.Cinema.active()) return true;
    if (IM.Fight && IM.Fight.active && IM.Fight.active()) return true;
    if (IM.World && IM.World.mineView) return true;
    if (IM.Party && IM.Party.here) return true;
    if (doc.getElementById("accGate")) return true;
    if (IM.Play && IM.Play.mode && IM.Play.mode()) return true;
    return !(IM.World && IM.World.ok);
  }
  function rectOf(el) {
    if (!el || el.hidden) return null;
    var r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 ? r : null;
  }
  function close() {
    if (!cur) return;
    var el = cur.el;
    if (cur.target) cur.target.classList.remove("tip-glow");
    el.classList.add("out");
    root.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 220);
    cur = null;
    wait = GAP;
  }
  T.close = close;
  function place() {
    if (!doc.body.contains(cur.target)) {
      // Knopf wurde neu gezeichnet
      cur.target = cur.tip.target();
      if (cur.target) cur.target.classList.add("tip-glow");
    }
    var r = rectOf(cur.target);
    if (!r) return close();
    var el = cur.el;
    var w = el.offsetWidth;
    var h = el.offsetHeight;
    var W = root.innerWidth;
    var H = root.innerHeight;
    var side = r.left > W * 0.6 ? "l" : r.right < W * 0.4 ? "r" : r.top > H / 2 ? "t" : "b";
    var x;
    var y;
    if (side === "l" || side === "r") {
      x = side === "l" ? r.left - w - 16 : r.right + 16;
      y = Math.max(8, Math.min(H - h - 8, r.top + r.height / 2 - h / 2));
      el.style.setProperty("--ax", Math.round(r.top + r.height / 2 - y) + "px");
    } else {
      x = Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2));
      y = side === "t" ? r.top - h - 16 : r.bottom + 16;
      el.style.setProperty("--ax", Math.round(r.left + r.width / 2 - x) + "px");
    }
    el.setAttribute("data-side", side);
    el.style.left = Math.round(x) + "px";
    el.style.top = Math.round(y) + "px";
  }
  function open(tip) {
    var target = tip.target();
    if (!rectOf(target)) return false;
    var el = doc.createElement("button");
    el.className = "tip-bub";
    el.innerHTML = '<span class="tip-ic">' + tip.icon + '</span><span class="tip-tx"><b>' + tip.title + "</b><span>" + tip.text + '</span></span><span class="tip-hand">👉</span>';
    el.addEventListener("click", function () {
      var t = cur && cur.target;
      T.done(tip.id);
      if (t && tip.press !== false) t.click();
    });
    doc.body.appendChild(el);
    target.classList.add("tip-glow");
    cur = { tip: tip, el: el, t: 0, target: target };
    seen[tip.id] = (seen[tip.id] || 0) + 1;
    save();
    place();
    if (IM.Audio) IM.Audio.sfx("tick", 0.6);
    return true;
  }
  // Knopf benutzt -> Tipp erledigt
  doc.addEventListener(
    "click",
    function (e) {
      list.forEach(function (t) {
        var el = t.target();
        if (el && el.contains(e.target)) T.done(t.id);
      });
    },
    true
  );
  root.setInterval(function () {
    if (cur) {
      cur.t += 0.5;
      if (busy() || cur.t > 13) close();
      else place();
      return;
    }
    if (busy()) {
      wait = Math.max(wait, 4);
      return;
    }
    wait -= 0.5;
    if (wait > 0) return;
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if ((seen[t.id] || 0) >= MAX) continue;
      if (t.when && !t.when()) continue;
      if (open(t)) return;
    }
    wait = 8;
  }, 500);

  T.add({
    id: "tour",
    icon: "🧭",
    title: "Entdecker-Tour",
    text: "Tippe auf die Aufgabe! Der gelbe Pfeil führt dich zu den neuen Orten.",
    when: function () {
      var q = IM.Progress && IM.Progress.tourQuest();
      return !!q && !q.Done;
    },
    target: function () {
      return doc.querySelector("#quests .q.tour:not(.hide)");
    },
  });
  T.add({
    id: "view2d",
    icon: "🗺️",
    title: "2D-Ansicht",
    text: "Tippe hier: Du siehst deine ganze Mine von der Seite und kannst alles antippen!",
    when: function () {
      return !(IM.Zones && IM.Zones.cur); // in den Abenteuer-Gebieten gibt es keine Mine
    },
    target: function () {
      return doc.getElementById("mineViewBtn");
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
