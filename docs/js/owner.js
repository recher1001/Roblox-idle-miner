/*
  owner.js - die Schlüssel des Chefs
  ==================================
  Das Admin-Menü öffnet nur, wer einen Schlüssel hat:
  - Haupt-Schlüssel: gilt immer. Einmal pro Gerät eingeben, danach zeigt das Gerät
    jeden Tag den neuen Tages-Schlüssel an.
  - Tages-Schlüssel: jeden Tag ein anderer, gilt nur an diesem Tag.
  Im Spiel stehen nur öffentliche Teile (Config.Admin.OwnerKey, schluessel.data.js):
  damit kann jedes Gerät eine Unterschrift prüfen, aber niemand eine machen oder
  einen Schlüssel ausrechnen.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var Sch = root.ImSchnorr;
  var O = {};
  IM.Owner = O;
  var KEY = "IdleMiner_OwnerKey";
  var KEY_DAY = "IdleMiner_OwnerDay";
  var ITER = 310000;
  var ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  var sk = null; // Haupt-Schlüssel
  var day = null; // { d: Tag, sk } Tages-Schlüssel

  function te(t) {
    return new root.TextEncoder().encode(t);
  }
  function hex(u) {
    var s = "";
    for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? "0" : "") + u[i].toString(16);
    return s;
  }
  function fits(k) {
    try {
      return !!Sch && k.length === 32 && Sch.getPublicKey(k) === C.Admin.OwnerKey;
    } catch (e) {
      return false;
    }
  }
  function unhex(s) {
    var u = new Uint8Array(s.length / 2);
    for (var i = 0; i < u.length; i++) u[i] = parseInt(s.substr(i * 2, 2), 16);
    return u;
  }
  /** Nummer des Tages, er wechselt nachts um 0 Uhr (Sommerzeit: 1 Uhr) */
  function dayOf(ms) {
    return Math.floor((ms + 3600000) / 86400000);
  }
  function print(pk) {
    return hex(Sch.sha256(te(pk))).slice(0, 32);
  }
  /** Fingerabdruck des Schlüssels, der an diesem Tag gilt */
  function dayPrint(d) {
    var T = IM.OwnerDays;
    if (!T) return "";
    if (!T.raw) T.raw = root.atob(T.data);
    var i = (d - T.from) * 16;
    if (i < 0 || i + 16 > T.raw.length) return "";
    var s = "";
    for (var k = 0; k < 16; k++) s += ("0" + T.raw.charCodeAt(i + k).toString(16)).slice(-2);
    return s;
  }
  function fitsDay(k, d) {
    try {
      return !!Sch && k.length === 32 && print(Sch.getPublicKey(k)) === dayPrint(d);
    } catch (e) {
      return false;
    }
  }
  try {
    var sd = JSON.parse(root.localStorage.getItem(KEY_DAY) || "null");
    if (sd && sd.d === dayOf(Date.now()) && /^[0-9a-f]{64}$/.test(sd.k) && fitsDay(unhex(sd.k), sd.d)) day = { d: sd.d, sk: unhex(sd.k) };
    var saved = root.localStorage.getItem(KEY) || "";
    if (/^[0-9a-f]{64}$/.test(saved)) {
      var u = unhex(saved);
      if (fits(u)) sk = u;
    }
  } catch (e) {
    /* egal */
  }

  /** Bin ich der Chef? */
  O.ok = function () {
    return !!sk || (!!day && day.d === dayOf(Date.now()));
  };
  /** Hat dieses Gerät den Haupt-Schlüssel? */
  O.main = function () {
    return !!sk;
  };
  /** Der Schlüssel von heute (nur mit Haupt-Schlüssel) */
  O.today = function () {
    if (!sk) return "";
    var a = te("idle-miner-day-v1|" + dayOf(Date.now()) + "|");
    var b = new Uint8Array(a.length + 32);
    b.set(a, 0);
    b.set(sk, a.length);
    var h = Sch.sha256(b);
    var s = "";
    for (var i = 0; i < 16; i++) s += (i && i % 4 === 0 ? "-" : "") + ABC.charAt(h[i] & 31);
    return s;
  };
  /** Sekunden, bis der nächste Schlüssel gilt */
  O.left = function () {
    var t = Date.now();
    return Math.ceil(((dayOf(t) + 1) * 86400000 - 3600000 - t) / 1000);
  };
  O.clean = function (text) {
    return String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  };
  /** Sieht das wie ein Schlüssel aus (und nicht wie der kurze Code)? */
  O.looksLike = function (text) {
    return O.clean(text).length === 16;
  };
  /** Schlüssel eingeben -> Promise<true|false> */
  O.unlock = function (text) {
    var sub = root.crypto && root.crypto.subtle;
    if (!sub || !O.looksLike(text)) return Promise.resolve(false);
    var d = dayOf(Date.now());
    function derive(salt, iter) {
      return sub
        .importKey("raw", te(O.clean(text)), "PBKDF2", false, ["deriveBits"])
        .then(function (k) {
          return sub.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te(salt), iterations: iter }, k, 256);
        })
        .then(function (bits) {
          return new Uint8Array(bits);
        });
    }
    function keep(key, v) {
      try {
        root.localStorage.setItem(key, v);
      } catch (e) {
        /* dann eben nur bis zum Neuladen */
      }
    }
    return derive("idle-miner-day-v1|" + d, 20000)
      .then(function (k) {
        if (fitsDay(k, d)) {
          day = { d: d, sk: k };
          keep(KEY_DAY, JSON.stringify({ d: d, k: hex(k) }));
          return true;
        }
        return derive("idle-miner-owner-v1", ITER).then(function (m) {
          if (!fits(m)) return false;
          sk = m;
          keep(KEY, hex(m));
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  };
  O.forget = function () {
    sk = day = null;
    try {
      root.localStorage.removeItem(KEY);
      root.localStorage.removeItem(KEY_DAY);
    } catch (e) {
      /* egal */
    }
  };

  function digest(from, to, body) {
    return hex(Sch.sha256(te("idle-miner-admin-v2|" + from + "|" + to + "|" + body)));
  }
  /** Unterschreiben -> { s: Unterschrift, k: öffentlicher Schlüssel } */
  O.sign = function (from, to, body) {
    if (!O.ok()) return null;
    var k = sk || day.sk;
    return { s: Sch.sign(digest(from, to, body), k), k: Sch.getPublicKey(k) };
  };
  /** Stimmt die Unterschrift, und galt der Schlüssel zu der Zeit, die in der Nachricht steht? */
  O.verify = function (from, to, body, sig, pk) {
    try {
      if (!Sch || !/^[0-9a-f]{128}$/.test(sig) || !/^[0-9a-f]{64}$/.test(pk)) return false;
      if (pk !== C.Admin.OwnerKey) {
        var t = JSON.parse(body).t;
        if (typeof t !== "number" || print(pk) !== dayPrint(dayOf(t))) return false;
      }
      return Sch.verify(sig, digest(from, to, body), pk) === true;
    } catch (e) {
      return false;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
