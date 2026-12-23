/*
  owner.js - der Schlüssel des Chefs
  ==================================
  Bei ANDEREN Spielern etwas ändern darf nur, wer den geheimen Schlüssel hat.
  Im Spiel steht nur der öffentliche Teil (Config.Admin.OwnerKey): damit kann jedes
  Gerät eine Unterschrift prüfen, aber niemand eine machen. Der Schlüssel selbst
  steht nirgends im Quelltext. Er wird einmal pro Gerät eingegeben.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var C = IM.Config;
  var Sch = root.ImSchnorr;
  var O = {};
  IM.Owner = O;
  var KEY = "IdleMiner_OwnerKey";
  var ITER = 310000;
  var sk = null;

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
  try {
    var saved = root.localStorage.getItem(KEY) || "";
    if (/^[0-9a-f]{64}$/.test(saved)) {
      var u = new Uint8Array(32);
      for (var i = 0; i < 32; i++) u[i] = parseInt(saved.substr(i * 2, 2), 16);
      if (fits(u)) sk = u;
    }
  } catch (e) {
    /* egal */
  }

  /** Bin ich der Chef? */
  O.ok = function () {
    return !!sk;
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
    return sub
      .importKey("raw", te(O.clean(text)), "PBKDF2", false, ["deriveBits"])
      .then(function (k) {
        return sub.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te("idle-miner-owner-v1"), iterations: ITER }, k, 256);
      })
      .then(function (bits) {
        var k = new Uint8Array(bits);
        if (!fits(k)) return false;
        sk = k;
        try {
          root.localStorage.setItem(KEY, hex(k));
        } catch (e) {
          /* dann eben nur bis zum Neuladen */
        }
        return true;
      })
      .catch(function () {
        return false;
      });
  };
  O.forget = function () {
    sk = null;
    try {
      root.localStorage.removeItem(KEY);
    } catch (e) {
      /* egal */
    }
  };

  function digest(from, to, body) {
    return hex(Sch.sha256(te("idle-miner-admin-v2|" + from + "|" + to + "|" + body)));
  }
  O.sign = function (from, to, body) {
    return sk ? Sch.sign(digest(from, to, body), sk) : null;
  };
  O.verify = function (from, to, body, sig) {
    try {
      return !!Sch && /^[0-9a-f]{128}$/.test(sig) && Sch.verify(sig, digest(from, to, body), C.Admin.OwnerKey) === true;
    } catch (e) {
      return false;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
