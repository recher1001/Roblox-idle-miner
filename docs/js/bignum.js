/*
  BigNum (Port von src/shared/BigNum.luau)
  =========================================
  Große Zahlen als Mantisse + Exponent:  wert = m * 10^e   (1 <= |m| < 10)
  Damit sind Werte weit über 1e308 möglich. Alle Funktionen sind "pure".
  Ungültige Werte (NaN/Infinity) werden immer zu 0 - das Spiel kann so nie
  "NaN" oder "Infinity" anzeigen.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});

  var PRECISION_DIGITS = 17;

  function make(m, e) {
    return { m: m, e: e };
  }

  function isFinite_(n) {
    return typeof n === "number" && n === n && n !== Infinity && n !== -Infinity;
  }

  function normalize(m, e) {
    if (m === 0 || !isFinite_(m) || !isFinite_(e)) {
      return make(0, 0);
    }
    var eInt = Math.floor(e);
    if (eInt !== e) {
      m *= Math.pow(10, e - eInt);
      e = eInt;
    }
    var absM = Math.abs(m);
    var shift = Math.floor(Math.log10(absM));
    if (shift !== 0) {
      m /= Math.pow(10, shift);
      e += shift;
    }
    absM = Math.abs(m);
    if (absM >= 10) {
      m /= 10;
      e += 1;
    } else if (absM < 1) {
      m *= 10;
      e -= 1;
    }
    if (!isFinite_(m) || !isFinite_(e)) {
      return make(0, 0);
    }
    return make(m, e);
  }

  var B = {};
  B.normalize = normalize;
  B.new = function (n) {
    return normalize(n, 0);
  };
  B.fromParts = function (m, e) {
    return normalize(m, e);
  };
  B.zero = function () {
    return make(0, 0);
  };
  B.one = function () {
    return make(1, 0);
  };
  /** Liest einen beliebigen Wert (z. B. aus dem Speicher) sicher als BigNum */
  B.from = function (value) {
    if (typeof value === "number") {
      return B.new(value);
    }
    if (value && typeof value === "object" && typeof value.m === "number" && typeof value.e === "number") {
      return normalize(value.m, value.e);
    }
    return make(0, 0);
  };
  B.serialize = function (a) {
    return make(a.m, a.e);
  };
  B.isZero = function (a) {
    return a.m === 0;
  };
  B.isNegative = function (a) {
    return a.m < 0;
  };
  B.neg = function (a) {
    return make(-a.m, a.e);
  };
  B.abs = function (a) {
    return make(Math.abs(a.m), a.e);
  };
  B.add = function (a, b) {
    if (a.m === 0) return b;
    if (b.m === 0) return a;
    var diff = a.e - b.e;
    if (diff > PRECISION_DIGITS) return a;
    if (diff < -PRECISION_DIGITS) return b;
    if (diff >= 0) {
      return normalize(a.m + b.m / Math.pow(10, diff), a.e);
    }
    return normalize(a.m / Math.pow(10, -diff) + b.m, b.e);
  };
  B.sub = function (a, b) {
    return B.add(a, make(-b.m, b.e));
  };
  B.mul = function (a, b) {
    if (a.m === 0 || b.m === 0) return make(0, 0);
    return normalize(a.m * b.m, a.e + b.e);
  };
  B.mulNum = function (a, n) {
    return B.mul(a, B.new(n));
  };
  B.div = function (a, b) {
    if (b.m === 0) return make(0, 0);
    return normalize(a.m / b.m, a.e - b.e);
  };
  B.divNum = function (a, n) {
    return B.div(a, B.new(n));
  };
  B.log10 = function (a) {
    if (a.m <= 0) return -Infinity;
    return Math.log10(a.m) + a.e;
  };
  B.fromLog10 = function (l) {
    if (!isFinite_(l)) return make(0, 0);
    var e = Math.floor(l);
    return normalize(Math.pow(10, l - e), e);
  };
  B.pow = function (a, p) {
    if (p === 0) return make(1, 0);
    if (a.m <= 0) return make(0, 0);
    return B.fromLog10(B.log10(a) * p);
  };
  B.powNum = function (base, p) {
    if (p === 0) return make(1, 0);
    if (base <= 0) return make(0, 0);
    return B.fromLog10(Math.log10(base) * p);
  };
  B.compare = function (a, b) {
    if (a.m === 0 && b.m === 0) return 0;
    var signA = a.m > 0 ? 1 : a.m < 0 ? -1 : 0;
    var signB = b.m > 0 ? 1 : b.m < 0 ? -1 : 0;
    if (signA !== signB) return signA > signB ? 1 : -1;
    var result;
    if (a.e !== b.e) {
      result = a.e > b.e ? 1 : -1;
    } else if (a.m !== b.m) {
      result = Math.abs(a.m) > Math.abs(b.m) ? 1 : -1;
    } else {
      return 0;
    }
    return result * signA;
  };
  B.lt = function (a, b) {
    return B.compare(a, b) < 0;
  };
  B.lte = function (a, b) {
    return B.compare(a, b) <= 0;
  };
  B.gt = function (a, b) {
    return B.compare(a, b) > 0;
  };
  B.gte = function (a, b) {
    return B.compare(a, b) >= 0;
  };
  B.eq = function (a, b) {
    return B.compare(a, b) === 0;
  };
  B.max = function (a, b) {
    return B.compare(a, b) >= 0 ? a : b;
  };
  B.min = function (a, b) {
    return B.compare(a, b) <= 0 ? a : b;
  };
  B.clampPositive = function (a) {
    return a.m < 0 ? make(0, 0) : a;
  };
  B.floor = function (a) {
    if (a.e >= 15) return a;
    return B.new(Math.floor(a.m * Math.pow(10, a.e)));
  };
  B.toNumber = function (a) {
    if (a.m === 0) return 0;
    if (a.e > 308) return a.m > 0 ? Infinity : -Infinity;
    return a.m * Math.pow(10, a.e);
  };
  B.lerp = function (a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    return B.add(a, B.mulNum(B.sub(b, a), t));
  };

  // ------------------------------------------------------------------
  // Formatierung
  // ------------------------------------------------------------------
  var SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc", "Ud", "Dd", "Td", "Qad", "Qid", "Sxd", "Spd", "Ocd", "Nod", "Vg"];
  var ALPHABET = "abcdefghijklmnopqrstuvwxyz";

  function suffixFor(group) {
    if (group < SUFFIXES.length) return SUFFIXES[group];
    var idx = group - SUFFIXES.length;
    if (idx >= 26 * 26) return null;
    var first = Math.floor(idx / 26);
    var second = idx % 26;
    return ALPHABET.charAt(first) + ALPHABET.charAt(second);
  }

  function trimZeros(s) {
    if (s.indexOf(".") !== -1) {
      s = s.replace(/0+$/, "");
      s = s.replace(/\.$/, "");
    }
    return s;
  }

  function truncTo(value, decimals) {
    var f = Math.pow(10, decimals);
    return Math.floor(value * f + 1e-6) / f;
  }

  /** Formatiert wie 1.5K, 23.4M, 412B, 1.2aa */
  B.format = function (a) {
    if (!a || a.m === 0) return "0";
    var sign = a.m < 0 ? "-" : "";
    var m = Math.abs(a.m);
    var e = a.e;
    if (e < 3) {
      var value = m * Math.pow(10, e);
      if (value < 10 && Math.floor(value) !== value) {
        return sign + trimZeros(truncTo(value, 2).toFixed(2));
      } else if (value < 100 && Math.floor(value) !== value) {
        return sign + trimZeros(truncTo(value, 1).toFixed(1));
      }
      return sign + String(Math.floor(value + 1e-6));
    }
    var group = Math.floor(e / 3);
    var suffix = suffixFor(group);
    if (suffix === null) {
      return sign + truncTo(m, 2).toFixed(2) + "e" + e;
    }
    var display = m * Math.pow(10, e % 3);
    var decimals = display < 10 ? 2 : display < 100 ? 1 : 0;
    var text = truncTo(display, decimals).toFixed(decimals);
    return sign + trimZeros(text) + suffix;
  };

  B.formatMoney = function (a, symbol) {
    var s = symbol || "$";
    if (a.m < 0) return "-" + s + B.format(B.abs(a));
    return s + B.format(a);
  };

  /** Liest Texte wie "1.5M", "2e30", "750B", "1,5k" (für das Admin-Menü) */
  B.parse = function (text) {
    if (typeof text !== "string") return null;
    var t = text.trim().replace(/\s+/g, "").replace(",", ".");
    if (t === "") return null;
    var match = /^(-?\d+(?:\.\d+)?)(?:e(-?\d+))?([a-zA-Z]*)$/.exec(t);
    if (!match) return null;
    var mant = parseFloat(match[1]);
    var exp = match[2] ? parseInt(match[2], 10) : 0;
    var suf = match[3] || "";
    if (suf !== "") {
      var group = -1;
      var i;
      // 1. exakt wie angezeigt (K, M, Qa, Dc ...)
      for (i = 1; i < SUFFIXES.length; i++) {
        if (SUFFIXES[i] === suf) {
          group = i;
          break;
        }
      }
      // 2. zwei Kleinbuchstaben = aa, ab ... zz
      if (group === -1 && /^[a-z]{2}$/.test(suf)) {
        group = SUFFIXES.length + (suf.charCodeAt(0) - 97) * 26 + (suf.charCodeAt(1) - 97);
      }
      // 3. sonst ohne Groß-/Kleinschreibung (k, m, b, t ...)
      if (group === -1) {
        for (i = 1; i < SUFFIXES.length; i++) {
          if (SUFFIXES[i].toLowerCase() === suf.toLowerCase()) {
            group = i;
            break;
          }
        }
      }
      if (group === -1) return null;
      exp += group * 3;
    }
    if (!isFinite_(mant) || !isFinite_(exp)) return null;
    return normalize(mant, exp);
  };

  IM.BigNum = B;
})(typeof window !== "undefined" ? window : globalThis);
