/*
  account.js - Konto mit Benutzername + Passwort
  ==============================================
  Es gibt keinen eigenen Server. Das Konto lebt auf öffentlichen Nostr-Relays:
  - Aus Name + Passwort wird (PBKDF2) ein Schlüsselpaar und ein AES-Schlüssel gemacht.
  - Der Spielstand wird verschlüsselt als Nostr-Ereignis (Art 30078) gespeichert.
  - Ein zweites Ereignis "belegt" den Namen (damit ihn niemand sonst nimmt).
  Auf jedem Gerät: gleicher Name + gleiches Passwort = gleicher Spielstand.
  Das Passwort wird nie gespeichert. Es kann nicht zurückgesetzt werden.
*/
(function (root) {
  "use strict";
  var IM = root.IM;
  var G = IM.Game;
  var C = IM.Config;
  var P = IM.Progress;
  var doc = root.document;
  var A = {};
  IM.Account = A;

  var KEY = "IdleMiner_Account";
  var GUEST_KEY = "IdleMiner_GuestBackup";
  var KIND = 30078;
  var SAVE_D = "idleminer-save-v1";
  var MAX_EVENT = 300000; // Zeichen im Ereignis
  var ITER = 310000;
  var RELAYS = ["wss://relay.damus.io", "wss://nos.lol", "wss://relay.primal.net", "wss://nostr.mom", "wss://relay.snort.social", "wss://offchain.pub"];
  var NAME_RE = /^[A-Za-z0-9_ÄÖÜäöüß]{3,16}$/;

  A.state = "none";
  A.name = "";
  A.status = "ok";
  var listeners = [];
  var acct = null; // laufendes Konto (mit Schlüsseln)
  var lastUp = 0; // Zeit des letzten erfolgreichen Hochladens
  var upCount = 0; // wie viele Relays haben gespeichert
  var Sch = root.ImSchnorr;

  // ------------------------------------------------------------------
  // kleine Helfer
  // ------------------------------------------------------------------
  var te = new root.TextEncoder();
  var td = new root.TextDecoder();
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hex(u) {
    var s = "";
    for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? "0" : "") + u[i].toString(16);
    return s;
  }
  function unhex(h) {
    var u = new Uint8Array(h.length / 2);
    for (var i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16);
    return u;
  }
  function isHex(s, n) {
    return typeof s === "string" && s.length === n && /^[0-9a-f]+$/.test(s);
  }
  function b64(u) {
    var s = "";
    for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
    return root.btoa(s);
  }
  function unb64(t) {
    var s = root.atob(t);
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function sleep(ms) {
    return new Promise(function (r) {
      root.setTimeout(r, ms);
    });
  }
  function ls() {
    try {
      return root.localStorage;
    } catch (e) {
      return null;
    }
  }
  function lsGet(k) {
    try {
      var s = ls();
      return s ? s.getItem(k) : null;
    } catch (e) {
      return null;
    }
  }
  function lsSet(k, v) {
    try {
      var s = ls();
      if (s) s.setItem(k, v);
    } catch (e) {
      /* egal */
    }
  }
  function lsDel(k) {
    try {
      var s = ls();
      if (s) s.removeItem(k);
    } catch (e) {
      /* egal */
    }
  }
  function toast(text, kind) {
    if (IM.UI && IM.UI.toast) IM.UI.toast(text, kind || "info");
  }
  function lowerName(n) {
    return String(n).toLowerCase();
  }
  function sha256Hex(text) {
    return hex(Sch.sha256(te.encode(text)));
  }
  function nameD(name) {
    return "idleminer-name-v1:" + sha256Hex("idleminer-name|" + lowerName(name));
  }
  function randomHex(n) {
    var u = new Uint8Array(n);
    root.crypto.getRandomValues(u);
    return hex(u);
  }

  /** Läuft das Konto-System in diesem Browser? */
  function supported() {
    return !!(root.crypto && root.crypto.subtle && root.crypto.getRandomValues && Sch && root.WebSocket && root.TextEncoder);
  }
  function skipped() {
    return /[?&](skipintro|noaccount)\b/.test(root.location.search);
  }

  // ------------------------------------------------------------------
  // Schlüssel + Verschlüsselung
  // ------------------------------------------------------------------
  /** Aus Name + Passwort: Schlüsselpaar (secp256k1) und AES-Schlüssel */
  function derive(name, pw) {
    var subtle = root.crypto.subtle;
    return subtle
      .importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"])
      .then(function (k) {
        return subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te.encode("idle-miner-account-v1|" + lowerName(name)), iterations: ITER }, k, 512);
      })
      .then(function (bits) {
        var all = new Uint8Array(bits);
        var sk = all.slice(0, 32);
        var pk = "";
        for (var i = 0; i < 12 && !pk; i++) {
          try {
            pk = Sch.getPublicKey(sk);
          } catch (e) {
            sk = Sch.sha256(sk); // ungültiger Schlüssel: gleichbleibend neu berechnen
          }
        }
        if (!pk) throw new Error("Schlüssel");
        var aesBytes = all.slice(32, 64);
        return importAes(aesBytes).then(function (aes) {
          return { name: name, sk: sk, pk: pk, aes: aes, aesHex: hex(aesBytes), dev: randomHex(8), lastAt: 0, lastPlay: 0, lastCreated: 0, pending: false };
        });
      });
  }
  function importAes(bytes) {
    return root.crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  }

  function gzip(bytes) {
    if (typeof root.CompressionStream !== "function") return Promise.resolve(null);
    try {
      var cs = new root.CompressionStream("gzip");
      return new root.Response(new root.Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer().then(function (b) {
        return new Uint8Array(b);
      });
    } catch (e) {
      return Promise.resolve(null);
    }
  }
  function gunzip(bytes) {
    if (typeof root.DecompressionStream !== "function") return Promise.reject(new Error("gzip"));
    var ds = new root.DecompressionStream("gzip");
    return new root.Response(new root.Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer().then(function (b) {
      return new Uint8Array(b);
    });
  }

  /** Text -> base64( iv + AES-GCM( Flag + [gzip] Text ) ) */
  function encrypt(cx, text) {
    var raw = te.encode(text);
    return gzip(raw).then(function (z) {
      var flag = z && z.length < raw.length ? 1 : 0;
      var body = flag ? z : raw;
      var data = new Uint8Array(body.length + 1);
      data[0] = flag;
      data.set(body, 1);
      var iv = new Uint8Array(12);
      root.crypto.getRandomValues(iv);
      return root.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, cx.aes, data).then(function (ct) {
        var out = new Uint8Array(12 + ct.byteLength);
        out.set(iv, 0);
        out.set(new Uint8Array(ct), 12);
        return b64(out);
      });
    });
  }
  function decrypt(cx, content) {
    var all;
    try {
      all = unb64(content);
    } catch (e) {
      return Promise.reject(new Error("b64"));
    }
    if (all.length < 30) return Promise.reject(new Error("kurz"));
    return root.crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, cx.aes, all.slice(12)).then(function (pt) {
      var d = new Uint8Array(pt);
      var body = d.slice(1);
      if (d[0] === 1) return gunzip(body).then(function (u) { return td.decode(u); });
      if (d[0] === 0) return td.decode(body);
      throw new Error("flag");
    });
  }
  /** Ereignis -> geprüfter Spielstand-Inhalt (oder null) */
  function readPayload(cx, ev) {
    return decrypt(cx, ev.content)
      .then(function (text) {
        var p = JSON.parse(text);
        if (!p || typeof p !== "object" || p.v !== 1) return null;
        if (typeof p.dev !== "string" || p.dev.length > 40) return null;
        if (typeof p.at !== "number" || !isFinite(p.at)) return null;
        if (!p.save || typeof p.save !== "object" || !(p.save.Dig || p.save.Shafts)) return null;
        return p;
      })
      .catch(function () {
        return null;
      });
  }

  // ------------------------------------------------------------------
  // Nostr: Ereignisse bauen und prüfen (NIP-01)
  // ------------------------------------------------------------------
  function eventId(ev) {
    return sha256Hex(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]));
  }
  function nextCreated(cx) {
    var c = Math.max(Math.floor(Date.now() / 1000), (cx.lastCreated || 0) + 1);
    cx.lastCreated = c;
    if (cx === acct) saveAcct();
    return c;
  }
  function makeEvent(cx, tags, content) {
    var ev = { pubkey: cx.pk, created_at: nextCreated(cx), kind: KIND, tags: tags, content: content };
    ev.id = eventId(ev);
    ev.sig = Sch.sign(ev.id, cx.sk);
    return ev;
  }
  /** Prüft Aufbau, Id und Unterschrift. Gibt das Ereignis oder null zurück. */
  function validEvent(ev) {
    try {
      if (!ev || typeof ev !== "object") return null;
      if (!isHex(ev.id, 64) || !isHex(ev.pubkey, 64) || !isHex(ev.sig, 128)) return null;
      if (ev.kind !== KIND || typeof ev.created_at !== "number" || ev.created_at % 1 !== 0 || ev.created_at < 0) return null;
      if (typeof ev.content !== "string" || ev.content.length > MAX_EVENT) return null;
      if (!Array.isArray(ev.tags) || ev.tags.length > 30) return null;
      for (var i = 0; i < ev.tags.length; i++) {
        var t = ev.tags[i];
        if (!Array.isArray(t) || t.length > 8) return null;
        for (var j = 0; j < t.length; j++) if (typeof t[j] !== "string" || t[j].length > 200) return null;
      }
      if (eventId(ev) !== ev.id) return null;
      if (!Sch.verify(ev.sig, ev.id, ev.pubkey)) return null;
      return ev;
    } catch (e) {
      return null;
    }
  }
  function dTag(ev) {
    for (var i = 0; i < ev.tags.length; i++) if (ev.tags[i][0] === "d") return ev.tags[i][1] || "";
    return "";
  }

  // ------------------------------------------------------------------
  // Nostr: Relays (mehrere gleichzeitig, nie Fehler nach außen)
  // ------------------------------------------------------------------
  function relayUrls() {
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") {
      var m = /[?&]relays=([^&]+)/.exec(root.location.search);
      if (m) {
        var list = decodeURIComponent(m[1])
          .split(",")
          .filter(function (u) {
            return /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);
          });
        if (list.length) return list;
      }
    }
    return RELAYS;
  }
  var relays = [];
  function getRelays() {
    var urls = relayUrls();
    if (relays.length !== urls.length || relays.some(function (r, i) { return r.url !== urls[i]; })) {
      relays.forEach(closeRelay);
      relays = urls.map(function (u) {
        return { url: u, ws: null, open: false, connecting: null, handlers: {}, failUntil: 0, lastUse: 0 };
      });
    }
    return relays;
  }
  function closeRelay(r) {
    try {
      if (r.ws) r.ws.close();
    } catch (e) {
      /* egal */
    }
    r.ws = null;
    r.open = false;
    r.connecting = null;
  }
  /** Verbindung herstellen; Ergebnis true/false, wirft nie */
  function connect(r, force) {
    r.lastUse = Date.now();
    if (r.open) return Promise.resolve(true);
    if (r.connecting) return r.connecting;
    if (!force && Date.now() < r.failUntil) return Promise.resolve(false);
    r.connecting = new Promise(function (resolve) {
      var ws;
      var settled = false;
      var timer = 0;
      function fin(ok) {
        if (settled) return;
        settled = true;
        root.clearTimeout(timer);
        r.connecting = null;
        if (!ok) {
          r.failUntil = Date.now() + 10000;
          r.open = false;
          try {
            if (ws) ws.close();
          } catch (e) {
            /* egal */
          }
        }
        resolve(ok);
      }
      try {
        ws = new root.WebSocket(r.url);
      } catch (e) {
        fin(false);
        return;
      }
      r.ws = ws;
      timer = root.setTimeout(function () {
        fin(false);
      }, 3500);
      ws.onopen = function () {
        r.open = true;
        r.failUntil = 0;
        fin(true);
        resubscribe(r);
      };
      ws.onerror = function () {
        fin(false);
      };
      ws.onclose = function () {
        var was = r.open;
        r.open = false;
        if (r.ws === ws) r.ws = null;
        fin(false);
        // offene Anfragen beenden
        Object.keys(r.handlers).forEach(function (k) {
          try {
            r.handlers[k](["CLOSED", k]);
          } catch (e) {
            /* egal */
          }
        });
        if (was && live) scheduleReconnect();
      };
      ws.onmessage = function (e) {
        var d = e.data;
        if (typeof d !== "string" || d.length > MAX_EVENT + 2000) return;
        var m;
        try {
          m = JSON.parse(d);
        } catch (err) {
          return;
        }
        if (!Array.isArray(m) || typeof m[0] !== "string" || typeof m[1] !== "string") return;
        var h = r.handlers[m[1]];
        if (h) {
          try {
            h(m);
          } catch (err2) {
            /* egal */
          }
        }
      };
    });
    return r.connecting;
  }
  function send(r, msg) {
    try {
      if (r.ws && r.open) {
        r.ws.send(JSON.stringify(msg));
        r.lastUse = Date.now();
        return true;
      }
    } catch (e) {
      /* egal */
    }
    return false;
  }

  /** Alle Relays fragen. Ergebnis {events, answered, total}; wirft nie. */
  function query(filter, force) {
    return new Promise(function (resolve) {
      var rs = getRelays();
      var total = rs.length;
      var done = 0;
      var answered = 0;
      var events = [];
      var seen = {};
      var finished = false;
      var t0 = Date.now();
      var sids = [];
      var softT = 0;
      var hardT = 0;
      function finish() {
        if (finished) return;
        finished = true;
        root.clearTimeout(softT);
        root.clearTimeout(hardT);
        sids.forEach(function (s) {
          delete s.r.handlers[s.id];
          send(s.r, ["CLOSE", s.id]);
        });
        resolve({ events: events, answered: answered, total: total });
      }
      function check() {
        if (done >= total) finish();
        else if (answered >= 2 && Date.now() - t0 >= 1200) finish();
      }
      softT = root.setTimeout(check, 1250);
      hardT = root.setTimeout(finish, 4500);
      rs.forEach(function (r) {
        var ended = false;
        function end(ans) {
          if (ended) return;
          ended = true;
          done++;
          if (ans) answered++;
          check();
        }
        connect(r, force).then(function (ok) {
          if (!ok || finished) {
            end(false);
            return;
          }
          var id = "q" + randomHex(5);
          sids.push({ r: r, id: id });
          r.handlers[id] = function (m) {
            if (m[0] === "EVENT" && m[2]) {
              var v = validEvent(m[2]);
              if (v && !seen[v.id]) {
                seen[v.id] = 1;
                events.push(v);
              }
            } else if (m[0] === "EOSE") end(true);
            else if (m[0] === "CLOSED") end(false);
          };
          if (!send(r, ["REQ", id, filter])) end(false);
        });
      });
      if (!total) finish();
    });
  }

  /** Ereignis an alle Relays schicken. Ergebnis {ok, total}; wirft nie. */
  function publish(ev, force) {
    return new Promise(function (resolve) {
      var rs = getRelays();
      var total = rs.length;
      var done = 0;
      var ok = 0;
      var finished = false;
      var t0 = Date.now();
      var softT = 0;
      var hardT = 0;
      function finish() {
        if (finished) return;
        finished = true;
        root.clearTimeout(softT);
        root.clearTimeout(hardT);
        resolve({ ok: ok, total: total });
      }
      function check() {
        if (done >= total) finish();
        else if (ok >= 1 && Date.now() - t0 >= 1200) finish();
      }
      softT = root.setTimeout(check, 1250);
      hardT = root.setTimeout(finish, 5500);
      rs.forEach(function (r) {
        var ended = false;
        function end(good) {
          if (ended) return;
          ended = true;
          delete r.handlers[ev.id];
          done++;
          if (good) ok++;
          check();
        }
        connect(r, force).then(function (opened) {
          if (!opened) {
            end(false);
            return;
          }
          r.handlers[ev.id] = function (m) {
            if (m[0] === "OK") end(m[2] === true);
            else if (m[0] === "CLOSED") end(false);
          };
          if (!send(r, ["EVENT", ev])) end(false);
          else root.setTimeout(function () { end(false); }, 5000);
        });
      });
      if (!total) finish();
    });
  }

  // Dauerhafte Anfrage auf den eigenen Spielstand (für "anderes Gerät")
  var live = null; // {id, filter, onEvent}
  var reconnectT = 0;
  function resubscribe(r) {
    if (!live) return;
    r.handlers[live.id] = function (m) {
      if (m[0] === "EVENT" && m[2]) {
        var v = validEvent(m[2]);
        if (v) live.onEvent(v);
      }
    };
    send(r, ["REQ", live.id, live.filter]);
  }
  function startLive(filter, onEvent) {
    stopLive();
    live = { id: "live" + randomHex(4), filter: filter, onEvent: onEvent };
    getRelays().forEach(function (r) {
      connect(r).then(function (ok) {
        if (ok && live) resubscribe(r);
      });
    });
  }
  function stopLive() {
    if (live) {
      getRelays().forEach(function (r) {
        delete r.handlers[live.id];
        send(r, ["CLOSE", live.id]);
      });
    }
    live = null;
    root.clearTimeout(reconnectT);
    reconnectT = 0;
  }
  function scheduleReconnect() {
    if (reconnectT || !live) return;
    reconnectT = root.setTimeout(function () {
      reconnectT = 0;
      if (!live) return;
      getRelays().forEach(function (r) {
        if (!r.open) connect(r);
      });
    }, 8000);
  }
  // Ruhende Verbindungen schließen (nur ohne dauerhafte Anfrage)
  root.setInterval(function () {
    if (live) return;
    relays.forEach(function (r) {
      if (r.open && Date.now() - r.lastUse > 60000) closeRelay(r);
    });
  }, 15000);

  // ------------------------------------------------------------------
  // Cloud lesen
  // ------------------------------------------------------------------
  function newer(a, b) {
    return a.created_at !== b.created_at ? b.created_at - a.created_at : a.id < b.id ? -1 : 1;
  }
  /** Neuester lesbarer Spielstand dieses Kontos */
  function fetchSave(cx, force) {
    return query({ kinds: [KIND], authors: [cx.pk], "#d": [SAVE_D], limit: 5 }, force).then(function (res) {
      var list = res.events
        .filter(function (e) {
          return e.pubkey === cx.pk && dTag(e) === SAVE_D;
        })
        .sort(newer);
      if (list.length) cx.lastCreated = Math.max(cx.lastCreated || 0, list[0].created_at);
      var out = { answered: res.answered, total: res.total, ev: null, payload: null, broken: false };
      function next(i) {
        if (i >= list.length) {
          out.broken = list.length > 0;
          return Promise.resolve(out);
        }
        return readPayload(cx, list[i]).then(function (p) {
          if (p) {
            out.ev = list[i];
            out.payload = p;
            return out;
          }
          return next(i + 1);
        });
      }
      return next(0);
    });
  }
  /** Wer hat den Namen belegt? */
  function fetchClaims(name, force) {
    var d = nameD(name);
    return query({ kinds: [KIND], "#d": [d], limit: 20 }, force).then(function (res) {
      var list = res.events
        .filter(function (e) {
          return dTag(e) === d;
        })
        .sort(function (a, b) {
          return -newer(a, b);
        });
      return { answered: res.answered, total: res.total, claims: list, owner: list.length ? list[0].pubkey : "" };
    });
  }

  // ------------------------------------------------------------------
  // lokal speichern
  // ------------------------------------------------------------------
  function saveAcct() {
    if (!acct) return;
    lsSet(KEY, JSON.stringify({ name: acct.name, sk: hex(acct.sk), aes: acct.aesHex, pk: acct.pk, dev: acct.dev, lastAt: acct.lastAt, lastPlay: acct.lastPlay, lastCreated: acct.lastCreated, pending: !!acct.pending }));
  }
  function loadAcct() {
    var t = lsGet(KEY);
    if (!t) return Promise.resolve(null);
    var o;
    try {
      o = JSON.parse(t);
    } catch (e) {
      return Promise.resolve(null);
    }
    if (!o || !NAME_RE.test(String(o.name)) || !isHex(o.sk, 64) || !isHex(o.aes, 64) || !isHex(o.pk, 64) || typeof o.dev !== "string") return Promise.resolve(null);
    return importAes(unhex(o.aes)).then(
      function (aes) {
        return {
          name: o.name,
          sk: unhex(o.sk),
          pk: o.pk,
          aes: aes,
          aesHex: o.aes,
          dev: o.dev.slice(0, 40),
          lastAt: +o.lastAt || 0,
          lastPlay: +o.lastPlay || 0,
          lastCreated: +o.lastCreated || 0,
          pending: !!o.pending
        };
      },
      function () {
        return null;
      }
    );
  }

  // ------------------------------------------------------------------
  // Status
  // ------------------------------------------------------------------
  function setStatus(s) {
    if (A.status === s) return;
    A.status = s;
    listeners.forEach(function (fn) {
      try {
        fn(A.status);
      } catch (e) {
        /* egal */
      }
    });
  }
  A.on = function (fn) {
    if (typeof fn === "function") listeners.push(fn);
  };
  A.badge = function () {
    if (A.state !== "in") return "";
    if (blocked) return "⚠️ Anderes Gerät";
    return { sync: "☁️ Speichert…", ok: "☁️ Gespeichert", offline: "📴 Offline", pending: "⏳ Wartet auf Netz" }[A.status] || "☁️";
  };
  function ago(ms) {
    if (!ms) return "noch nicht";
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 10) return "gerade eben";
    if (s < 60) return "vor " + s + " Sek.";
    if (s < 3600) return "vor " + Math.round(s / 60) + " Min.";
    if (s < 86400) return "vor " + Math.round(s / 3600) + " Std.";
    return "vor " + Math.round(s / 86400) + " Tagen";
  }
  A.panelHtml = function () {
    if (A.state !== "in") {
      return (
        '<div class="acc-pcard"><div class="acc-pname">👤 Kein Konto</div><div class="acc-pstat off">Dein Spielstand ist nur auf diesem Gerät.</div>' +
        '<div class="acc-pbtns"><button class="btn btn-gold btn-small" data-action="accForm">Konto erstellen / einloggen</button></div></div>'
      );
    }
    var cls = blocked ? "warn" : A.status === "ok" ? "ok" : A.status === "sync" ? "sync" : "off";
    var line = esc(A.badge());
    if (lastUp && A.status === "ok") line += " · " + esc(ago(lastUp)) + (upCount ? " (" + upCount + " Server)" : "");
    if (A.status === "pending") line += " · wird hochgeladen, sobald Netz da ist";
    return (
      '<div class="acc-pcard"><div class="acc-pname">👤 ' + esc(A.name) + '</div><div class="acc-pstat ' + cls + '">' + line + "</div>" +
      '<div class="acc-pbtns"><button class="btn btn-blue btn-small" data-action="accSync">☁️ Jetzt speichern</button>' +
      '<button class="btn btn-red btn-small" data-action="accLogout">🚪 Abmelden</button></div>' +
      '<p class="acc-psmall">Dein Spielstand liegt verschlüsselt auf öffentlichen Servern. Mit Name und Passwort spielst du überall weiter.</p></div>'
    );
  };

  // ------------------------------------------------------------------
  // Hochladen / Abgleich
  // ------------------------------------------------------------------
  var blocked = false; // anderes Gerät spielt gerade
  var conflict = null; // dessen Ereignis + Inhalt
  var knownAt = 0; // neuester bekannter Stand (ms)
  var startPlay = 0; // wann hier zuletzt gespielt wurde (vor diesem Start)
  var freshAtStart = false;
  var lastSig = "";
  var lastTry = 0;
  var syncing = null;

  function dirtySig() {
    return G.serialize().replace(/"LastOnline":[^,}]*/, "");
  }
  function buildSaveEvent(cx) {
    var at = Date.now();
    var json = '{"v":1,"dev":"' + cx.dev + '","at":' + at + ',"save":' + G.serialize() + "}";
    return encrypt(cx, json).then(function (content) {
      if (content.length > MAX_EVENT) throw new Error("zu groß");
      return { ev: makeEvent(cx, [["d", SAVE_D]], content), at: at };
    });
  }
  /** Spielstand hochladen. Ergebnis true/false. */
  function upload(force) {
    var sig = dirtySig();
    return buildSaveEvent(acct)
      .then(function (b) {
        return publish(b.ev, force).then(function (r) {
          if (r.ok >= 1) {
            acct.lastAt = b.at;
            knownAt = Math.max(knownAt, b.at);
            acct.pending = false;
            saveAcct();
            lastSig = sig;
            lastUp = Date.now();
            upCount = r.ok;
            return true;
          }
          return false;
        });
      })
      .catch(function () {
        return false;
      });
  }
  function claimEvent() {
    return makeEvent(acct, [["d", nameD(acct.name)]], "");
  }

  /** Läuft der Abgleich? Gibt immer ein Promise zurück, das nie fehlschlägt. */
  function sync(force) {
    if (!acct) return Promise.resolve({ ok: false, msg: "Kein Konto" });
    if (syncing) return syncing;
    var p = doSync(!!force)
      .catch(function () {
        return { ok: false };
      })
      .then(function (r) {
        syncing = null;
        return r;
      });
    syncing = p;
    return p;
  }
  A.sync = sync;

  function doSync(force) {
    lastTry = Date.now();
    if (blocked && !force) return Promise.resolve({ ok: false, blocked: true });
    if (acct.pending) {
      setStatus("sync");
      return runCheck(force).then(function () {
        return { ok: A.status === "ok" };
      });
    }
    if (!force && dirtySig() === lastSig) return Promise.resolve({ ok: true, same: true });
    if (blocked) return Promise.resolve({ ok: false, blocked: true });
    setStatus("sync");
    return upload(force).then(function (ok) {
      setStatus(ok ? "ok" : "offline");
      return { ok: ok };
    });
  }

  /** Cloud mit dem Gerät abgleichen (beim Start und wenn "pending") */
  function cloudCheck(force) {
    var cx = acct;
    return Promise.all([fetchSave(cx, force), fetchClaims(cx.name, force)]).then(function (r) {
      if (cx !== acct) return;
      var sv = r[0];
      var cl = r[1];
      if (sv.answered === 0 && cl.answered === 0) {
        setStatus(cx.pending ? "pending" : "offline");
        return;
      }
      if (cl.answered > 0 && cl.owner && cl.owner !== cx.pk) {
        nameLost();
        return;
      }
      var chain = Promise.resolve();
      if (cl.answered > 0 && !cl.owner) {
        chain = publish(claimEvent(), force).then(function () {});
      }
      return chain.then(function () {
        var p = sv.payload;
        if (p) {
          knownAt = Math.max(knownAt, p.at);
          var cloudNewer = freshAtStart || (p.dev !== cx.dev && p.at > startPlay + 1500);
          if (cloudNewer) {
            return applyCloud(p, true).then(function (ok) {
              if (ok) {
                cx.pending = false;
                cx.lastAt = p.at;
                saveAcct();
                lastSig = dirtySig();
                lastUp = Date.now();
                setStatus("ok");
                toast("☁️ Neuerer Spielstand geladen", "info");
              } else setStatus("offline");
            });
          }
          if (sv.ev && p.dev === cx.dev && !cx.pending && dirtySig() === lastSig) {
            setStatus("ok");
            return;
          }
        } else if (sv.answered === 0) {
          setStatus(cx.pending ? "pending" : "offline");
          return;
        }
        // lokal ist neuer (oder Cloud leer): hochladen
        return upload(force).then(function (ok) {
          setStatus(ok ? "ok" : cx.pending ? "pending" : "offline");
        });
      });
    });
  }

  /** Name wurde inzwischen von jemand anderem belegt */
  function nameLost() {
    var n = acct ? acct.name : "";
    dropAccount();
    A.openForm("register", "Der Name „" + n + "“ ist inzwischen vergeben. Such dir einen neuen Namen aus. Dein Spielstand bleibt erhalten.");
  }

  /** Cloud-Spielstand ins Spiel laden */
  function applyCloud(payload, keepName) {
    return new Promise(function (resolve) {
      try {
        var r = G.importSave(JSON.stringify(payload.save));
        if (!r[0]) {
          resolve(false);
          return;
        }
        if (acct && G.data) {
          G.data.PlayerName = acct.name;
          G.save();
        }
        if (IM.UI && IM.UI.resetView) IM.UI.resetView();
        if (keepName) acct.lastPlay = Date.now();
        resolve(true);
      } catch (e) {
        resolve(false);
      }
    });
  }

  // ------------------------------------------------------------------
  // Zwei Geräte gleichzeitig
  // ------------------------------------------------------------------
  var checking = false;
  var deferred = [];
  /** Abgleich beim Start: Meldungen vom Live-Abo warten so lange */
  function runCheck(force) {
    checking = true;
    return cloudCheck(force)
      .catch(function () {
        setStatus("offline");
      })
      .then(function () {
        checking = false;
        var d = deferred;
        deferred = [];
        d.forEach(onLiveEvent);
      });
  }
  function onLiveEvent(ev) {
    if (checking) {
      deferred.push(ev);
      return;
    }
    if (!acct || ev.pubkey !== acct.pk || dTag(ev) !== SAVE_D) return;
    var cx = acct;
    readPayload(cx, ev).then(function (p) {
      if (!p || cx !== acct) return;
      cx.lastCreated = Math.max(cx.lastCreated || 0, ev.created_at);
      if (p.dev === cx.dev) return;
      if (p.at <= Math.max(knownAt, startPlay)) return;
      // ein anderes Gerät hat nach uns gespeichert
      if (conflict && conflict.p.at >= p.at) return;
      conflict = { ev: ev, p: p };
      if (!blocked) {
        blocked = true;
        listeners.forEach(function (fn) {
          try {
            fn(A.status);
          } catch (e) {
            /* egal */
          }
        });
        showConflict();
      }
    });
  }
  function showConflict() {
    var U = IM.UI;
    if (!U || !U.popup) return;
    toast("⚠️ Du spielst gerade auf einem anderen Gerät", "warn");
    U.popup(
      '<div class="popup acc-popup"><h2>📱 Anderes Gerät</h2><p>Du spielst gerade auf einem anderen Gerät.</p>' +
        '<p class="note">Damit nichts verloren geht, speichert dieses Gerät nicht mehr.</p>' +
        '<div class="btns"><button class="btn btn-green btn-big" data-action="accTakeOver">Hier weiterspielen</button></div></div>',
      { front: true, kind: "acc" }
    );
  }
  function takeOver() {
    if (!acct) return Promise.resolve();
    var U = IM.UI;
    var c = conflict;
    var go = c ? Promise.resolve(c.p) : fetchSave(acct, true).then(function (s) { return s.payload; });
    return go.then(function (p) {
      var chain = p ? applyCloud(p, true) : Promise.resolve(true);
      return chain.then(function () {
        if (p) knownAt = Math.max(knownAt, p.at);
        blocked = false;
        conflict = null;
        if (U && U.closePopup) U.closePopup();
        lastSig = "";
        return sync(true);
      });
    });
  }
  A.takeOver = takeOver;

  // ------------------------------------------------------------------
  // Konto aktivieren / beenden
  // ------------------------------------------------------------------
  var timersOn = false;
  function activate() {
    A.state = "in";
    A.name = acct.name;
    if (G.data) {
      G.data.PlayerName = acct.name;
      G.save();
    }
    knownAt = Math.max(knownAt, acct.lastAt || 0);
    startLive({ kinds: [KIND], authors: [acct.pk], "#d": [SAVE_D], limit: 1 }, onLiveEvent);
    if (timersOn) return;
    timersOn = true;
    root.setInterval(tick, 5000);
    doc.addEventListener("visibilitychange", function () {
      if (!acct) return;
      if (doc.hidden) {
        bestEffortUpload();
      } else {
        getRelays().forEach(function (r) {
          if (!r.open) connect(r);
        });
      }
    });
    root.addEventListener("pagehide", bestEffortUpload);
    root.addEventListener("online", function () {
      if (acct && !blocked) {
        getRelays().forEach(function (r) {
          if (!r.open) connect(r, true);
        });
        sync(false);
      }
    });
  }
  function tick() {
    if (!acct || doc.hidden || !G.data) return;
    if (blocked) return; // gesperrt: unser Stand gilt nicht als der neuere
    acct.lastPlay = Date.now();
    saveAcct();
    var gap = A.status === "ok" ? 45000 : 15000;
    if (Date.now() - lastTry >= gap) sync(false);
  }
  function bestEffortUpload() {
    if (!acct || blocked || !G.data) return;
    acct.lastPlay = Date.now();
    saveAcct();
    if (!acct.pending && dirtySig() === lastSig) return;
    sync(false);
  }
  function dropAccount() {
    stopLive();
    relays.forEach(closeRelay);
    lsDel(KEY);
    acct = null;
    blocked = false;
    conflict = null;
    A.state = "none";
    A.name = "";
    setStatus("ok");
  }

  A.logout = function () {
    if (!acct) return Promise.resolve();
    var U = IM.UI;
    toast("☁️ Speichere…", "info");
    var pre = blocked ? Promise.resolve({ ok: false, blocked: true }) : Promise.race([sync(true), sleep(4000).then(function () { return { ok: false, late: true }; })]);
    return pre.then(function (r) {
      function finish() {
        // nichts mehr speichern, sonst käme der Spielstand zurück
        G.save = function () {
          return false;
        };
        G.onUnload = function () {};
        G.onHidden = function () {};
        var s = ls();
        try {
          if (s) {
            s.removeItem(C.Data.StorageKey);
            s.removeItem(KEY);
          }
        } catch (e) {
          /* egal */
        }
        stopLive();
        acct = null; // Seiten-Handler dürfen das Konto nicht wieder speichern
        A.state = "none";
        root.location.reload();
      }
      if (r && (r.ok || r.same)) {
        finish();
        return;
      }
      var txt = r && r.blocked ? "Ein anderes Gerät spielt gerade. Dein Stand von hier wird nicht hochgeladen. Trotzdem abmelden?" : "Der Spielstand konnte nicht hochgeladen werden. Wenn du dich jetzt abmeldest, geht der Stand auf diesem Gerät verloren. Trotzdem abmelden?";
      if (U && U.confirm) U.confirm(txt, finish, "Trotzdem abmelden");
      else finish();
    });
  };

  // ------------------------------------------------------------------
  // Registrieren / Einloggen
  // ------------------------------------------------------------------
  function checkName(name) {
    name = String(name || "").normalize("NFC");
    if (!NAME_RE.test(name)) return "Der Name braucht 3 bis 16 Zeichen: Buchstaben, Zahlen oder _";
    return "";
  }
  function offlineMsg() {
    return "Kein Netz: Dein Konto wird hochgeladen, sobald Verbindung da ist.";
  }

  A.register = function (name, pw) {
    name = String(name || "").normalize("NFC");
    pw = String(pw || "");
    var err = checkName(name);
    if (err) return Promise.resolve({ ok: false, msg: err });
    if (pw.length < 6) return Promise.resolve({ ok: false, msg: "Das Passwort braucht mindestens 6 Zeichen" });
    if (!supported()) return Promise.resolve({ ok: false, msg: "Konten gehen in diesem Browser nicht" });
    var cx;
    return derive(name, pw)
      .then(function (k) {
        cx = k;
        return fetchClaims(name, true);
      })
      .then(function (cl) {
        if (cl.answered > 0 && cl.claims.length) {
          return { ok: false, msg: "Name ist schon vergeben. Hast du dort schon ein Konto? Dann tippe oben auf „Einloggen“." };
        }
        return finishRegister(cx, cl.answered > 0);
      })
      .catch(function () {
        return { ok: false, msg: "Das hat nicht geklappt. Bitte nochmal versuchen." };
      });
  };
  function finishRegister(cx, online) {
    acct = cx;
    acct.lastPlay = Date.now();
    startPlay = acct.lastPlay;
    freshAtStart = false;
    lastSig = "";
    if (G.data) G.data.PlayerName = acct.name;
    var ensure = online ? upCloudFirst() : Promise.resolve(false);
    return ensure.then(function (ok) {
      acct.pending = !ok;
      saveAcct();
      activate();
      setStatus(ok ? "ok" : "pending");
      if (!ok) return { ok: true, offline: true, msg: offlineMsg() };
      // Wettlauf bei gleichzeitigem Anlegen desselben Namens: im Hintergrund prüfen
      root.setTimeout(function () {
        if (!acct) return;
        fetchClaims(acct.name, true).then(function (cl) {
          if (acct && cl.answered > 0 && cl.owner && cl.owner !== acct.pk) nameLost();
        });
      }, 2500);
      return { ok: true, msg: "Konto erstellt!" };
    });
  }
  /** Namen belegen + Spielstand hochladen */
  function upCloudFirst() {
    var sig = dirtySig();
    return Promise.all([publish(makeEvent(acct, [["d", nameD(acct.name)]], ""), true), buildSaveEvent(acct).then(function (b) { return publish(b.ev, true).then(function (r) { return { r: r, at: b.at }; }); })])
      .then(function (res) {
        var ok = res[0].ok >= 1 && res[1].r.ok >= 1;
        if (ok) {
          acct.lastAt = res[1].at;
          knownAt = res[1].at;
          lastSig = sig;
          lastUp = Date.now();
          upCount = res[1].r.ok;
        }
        return ok;
      })
      .catch(function () {
        return false;
      });
  }

  A.login = function (name, pw) {
    name = String(name || "").normalize("NFC");
    pw = String(pw || "");
    var err = checkName(name);
    if (err) return Promise.resolve({ ok: false, msg: err });
    if (!pw) return Promise.resolve({ ok: false, msg: "Bitte gib dein Passwort ein" });
    if (!supported()) return Promise.resolve({ ok: false, msg: "Konten gehen in diesem Browser nicht" });
    var cx;
    return derive(name, pw)
      .then(function (k) {
        cx = k;
        return Promise.all([fetchSave(cx, true), fetchClaims(name, true)]);
      })
      .then(function (r) {
        var sv = r[0];
        var cl = r[1];
        if (sv.answered === 0 && cl.answered === 0) {
          return { ok: false, net: true, retry: true, msg: "Kein Netz. Ich kann dein Konto gerade nicht suchen. Prüf deine Verbindung." };
        }
        if (sv.payload) return loginWith(cx, sv.payload);
        if (sv.broken) return { ok: false, msg: "Dein Spielstand in der Cloud ist beschädigt." };
        if (cl.owner && cl.owner !== cx.pk) return { ok: false, msg: "Falsches Passwort" };
        if (cl.owner === cx.pk) {
          // Name gehört uns, aber noch kein Spielstand: lokalen behalten
          return loginWith(cx, null);
        }
        var few = Math.max(sv.answered, cl.answered) < Math.ceil(sv.total / 2);
        return { ok: false, retry: few, msg: few ? "Konto nicht gefunden. Es haben nur wenige Server geantwortet, versuch es nochmal." : "Konto nicht gefunden" };
      })
      .catch(function () {
        return { ok: false, msg: "Das hat nicht geklappt. Bitte nochmal versuchen." };
      });
  };
  /** Hat der Gast-Spielstand echten Fortschritt? */
  function hasProgress() {
    var d = G.data;
    if (!d) return false;
    return !!(d.Dig.Blocks > 20 || d.FromOld || d.Managers.length > 0 || d.PlayerLevel > 1 || d.Rebirths > 0 || (d.Pets && d.Pets.length > 0) || d.QuestsDone > 0 || d.PlaytimeSeconds > 300 || (!G.isNewPlayer && d.PlaytimeSeconds > 60));
  }
  function loginWith(cx, payload) {
    // Gast-Spielstand mit Fortschritt sichern
    var s = ls();
    if (payload && s) {
      try {
        if (hasProgress()) s.setItem(GUEST_KEY, G.serialize());
      } catch (e) {
        /* egal */
      }
    }
    acct = cx;
    acct.lastPlay = Date.now();
    startPlay = acct.lastPlay;
    freshAtStart = false;
    var chain = payload ? applyCloud(payload, true) : Promise.resolve(true);
    return chain.then(function (ok) {
      if (!ok) {
        acct = null;
        return { ok: false, msg: "Der Spielstand konnte nicht geladen werden." };
      }
      if (payload) {
        acct.lastAt = payload.at;
        knownAt = payload.at;
        lastUp = Date.now();
      }
      acct.pending = !payload;
      saveAcct();
      lastSig = payload ? dirtySig() : "";
      activate();
      setStatus(payload ? "ok" : "pending");
      return { ok: true, msg: "Willkommen zurück, " + cx.name + "!", loaded: !!payload };
    });
  }

  // ------------------------------------------------------------------
  // Anmelde-Bildschirm
  // ------------------------------------------------------------------
  var gate = null;
  var HINT_PW = "Nimm ein eigenes Passwort, das du sonst nirgends benutzt. Merk es dir gut – es kann nicht zurückgesetzt werden!";

  function eyeBtn() {
    return '<button type="button" class="acc-eye" aria-label="Passwort zeigen" aria-pressed="false"><span aria-hidden="true">👁</span></button>';
  }
  function field(label, html) {
    return '<label class="acc-field"><span class="acc-lbl">' + label + "</span>" + html + "</label>";
  }
  function formHtml(mode) {
    var reg = mode === "register";
    var h = '<form class="acc-form" data-m="' + mode + '" method="post" action="#" autocomplete="on" novalidate>';
    h += field("Benutzername", '<input class="acc-in" name="username" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="16" placeholder="Benutzername" aria-label="Benutzername" enterkeyhint="next">');
    h += field("Passwort", '<span class="acc-pw"><input class="acc-in" name="password" type="password" autocomplete="' + (reg ? "new-password" : "current-password") + '" placeholder="Passwort" aria-label="Passwort" enterkeyhint="' + (reg ? "next" : "go") + '">' + eyeBtn() + "</span>");
    if (reg) h += field("Passwort nochmal", '<span class="acc-pw"><input class="acc-in" name="password2" type="password" autocomplete="new-password" placeholder="Nochmal" aria-label="Passwort nochmal" enterkeyhint="go">' + eyeBtn() + "</span>");
    h += '<div class="acc-msg" role="alert" aria-live="polite"></div>';
    h += '<button class="btn btn-gold btn-big acc-go" type="submit"><span class="acc-spin" aria-hidden="true"></span><span class="acc-go-t">' + (reg ? "Konto erstellen" : "Einloggen") + "</span></button>";
    h += "</form>";
    return h;
  }
  function gateHtml() {
    return (
      '<div class="acc-wrap">' +
      '<div class="acc-hero"><div class="acc-logo" aria-hidden="true">⛏️</div><h1 id="accTitle">Mission Erdkern</h1><p class="acc-tag">Mach dir ein Konto und spiel auf jedem Gerät weiter!</p></div>' +
      '<div class="acc-card">' +
      '<div class="acc-tabs" role="tablist"><button type="button" class="acc-tab on" role="tab" data-m="register">Neu hier</button><button type="button" class="acc-tab" role="tab" data-m="login">Einloggen</button></div>' +
      formHtml("register") +
      formHtml("login") +
      '<div class="acc-done" hidden><div class="acc-done-ic" aria-hidden="true">📡</div><p class="acc-done-t"></p><button type="button" class="btn btn-green btn-big acc-cont">Los geht’s!</button></div>' +
      "</div>" +
      '<div class="acc-notes"><p class="acc-warn" data-for="register">🔑 ' + esc(HINT_PW) + "</p>" +
      '<p class="acc-warn" data-for="login">🔑 Falsches Passwort? Es kann leider nicht zurückgesetzt werden.</p>' +
      '<p class="acc-small">🙈 Nimm nicht deinen echten Namen.</p>' +
      '<p class="acc-small">🔒 Dein Spielstand liegt verschlüsselt auf öffentlichen Servern.</p></div>' +
      "</div>"
    );
  }

  /** Anmelde-Bildschirm zeigen. mode: "register" | "login". done: wird nach Erfolg gerufen. */
  A.openForm = function (mode, msg, done) {
    if (!doc.body) return;
    if (gate) {
      if (mode) setMode(mode);
      return;
    }
    gate = doc.createElement("div");
    gate.className = "acc-gate";
    gate.id = "accGate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-labelledby", "accTitle");
    gate.innerHTML = gateHtml();
    doc.body.appendChild(gate);
    var busy = false;
    var lastSubmit = null;

    function msgEl(f) {
      return f.querySelector(".acc-msg");
    }
    function showMsg(f, text, kind, retry) {
      var el = msgEl(f);
      el.className = "acc-msg" + (kind ? " " + kind : "");
      el.textContent = text || "";
      if (retry) {
        var b = doc.createElement("button");
        b.type = "button";
        b.className = "btn btn-blue btn-small acc-retry";
        b.textContent = "Nochmal versuchen";
        b.addEventListener("click", function () {
          if (lastSubmit) lastSubmit();
        });
        el.appendChild(doc.createElement("br"));
        el.appendChild(b);
      }
    }
    function setBusy(f, on) {
      busy = on;
      f.classList.toggle("busy", on);
      f.querySelector(".acc-go").disabled = on;
      var ins = f.querySelectorAll("input");
      for (var i = 0; i < ins.length; i++) ins[i].readOnly = on;
      gate.querySelectorAll(".acc-tab").forEach(function (t) {
        t.disabled = on;
      });
    }
    function close() {
      if (!gate) return;
      var g = gate;
      gate = null;
      g.classList.add("out");
      root.setTimeout(function () {
        if (g.parentNode) g.parentNode.removeChild(g);
      }, 260);
      if (typeof done === "function") {
        try {
          done();
        } catch (e) {
          if (root.console) root.console.error(e);
        }
      }
    }
    function submit(f) {
      if (busy) return;
      var mode2 = f.getAttribute("data-m");
      var name = f.elements.username.value.trim();
      var pw = f.elements.password.value;
      if (mode2 === "register" && pw !== f.elements.password2.value) {
        showMsg(f, "Die Passwörter sind nicht gleich", "err");
        f.elements.password2.focus();
        return;
      }
      lastSubmit = function () {
        submit(f);
      };
      showMsg(f, "", "");
      setBusy(f, true);
      var p = mode2 === "register" ? A.register(name, pw) : A.login(name, pw);
      p.then(function (r) {
        setBusy(f, false);
        if (!r.ok) {
          showMsg(f, r.msg, "err", r.retry);
          return;
        }
        // Passwort aus dem Formular entfernen
        f.elements.password.value = "";
        if (f.elements.password2) f.elements.password2.value = "";
        if (r.offline) {
          gate.querySelectorAll(".acc-form,.acc-tabs").forEach(function (e) {
            e.hidden = true;
          });
          var d = gate.querySelector(".acc-done");
          d.hidden = false;
          d.querySelector(".acc-done-t").textContent = r.msg;
          d.querySelector(".acc-cont").focus();
          return;
        }
        close();
      });
    }
    function setMode(m) {
      gate.setAttribute("data-m", m);
      gate.querySelectorAll(".acc-tab").forEach(function (t) {
        var on = t.getAttribute("data-m") === m;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      gate.querySelectorAll(".acc-form").forEach(function (f) {
        f.hidden = f.getAttribute("data-m") !== m;
      });
      gate.querySelectorAll(".acc-warn").forEach(function (w) {
        w.hidden = w.getAttribute("data-for") !== m;
      });
    }
    gate.querySelectorAll(".acc-tab").forEach(function (t) {
      t.addEventListener("click", function () {
        if (busy) return;
        var from = gate.querySelector(".acc-form:not([hidden])");
        var m = t.getAttribute("data-m");
        var keep = from ? from.elements.username.value : "";
        setMode(m);
        var to = gate.querySelector('.acc-form[data-m="' + m + '"]');
        if (keep && !to.elements.username.value) to.elements.username.value = keep;
        showMsg(to, "", "");
      });
    });
    gate.querySelectorAll(".acc-form").forEach(function (f) {
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        submit(f);
      });
    });
    gate.querySelectorAll(".acc-eye").forEach(function (b) {
      b.addEventListener("click", function () {
        var f = b.closest(".acc-form");
        var show = b.getAttribute("aria-pressed") !== "true";
        f.querySelectorAll(".acc-eye").forEach(function (x) {
          x.setAttribute("aria-pressed", show ? "true" : "false");
          x.classList.toggle("on", show);
        });
        f.querySelectorAll('input[name^="password"]').forEach(function (i) {
          i.type = show ? "text" : "password";
        });
      });
    });
    gate.querySelector(".acc-cont").addEventListener("click", close);
    // Tasten im Formular sollen nicht das Spiel steuern
    gate.addEventListener("keydown", function (e) {
      e.stopPropagation();
    });
    setMode(mode === "login" ? "login" : "register");
    var f0 = gate.querySelector('.acc-form[data-m="' + (mode === "login" ? "login" : "register") + '"]');
    if (msg) showMsg(f0, msg, "err");
    var touch = root.matchMedia && root.matchMedia("(any-pointer: coarse)").matches;
    if (!touch) {
      root.setTimeout(function () {
        try {
          f0.elements.username.focus();
        } catch (e) {
          /* egal */
        }
      }, 60);
    }
  };

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
  var actionsDone = false;
  function registerActions() {
    var U = IM.UI;
    if (actionsDone || !U || !U.ACTIONS) return;
    actionsDone = true;
    U.ACTIONS.accSync = function () {
      sync(true).then(function (r) {
        if (r && r.ok) toast("☁️ Gespeichert", "info");
        else if (r && r.blocked) toast("Ein anderes Gerät spielt gerade", "warn");
        else toast("📴 Kein Netz. Ich versuche es später nochmal.", "warn");
        if (U.afterAction) U.afterAction();
      });
    };
    U.ACTIONS.accLogout = function () {
      A.logout();
    };
    U.ACTIONS.accTakeOver = function () {
      takeOver();
    };
    U.ACTIONS.accForm = function () {
      if (U.closePanel) U.closePanel();
      A.openForm("login");
    };
  }

  /** Nach G.start() aufrufen. cb läuft, sobald das Spiel weitergehen darf. */
  A.start = function (cb) {
    registerActions();
    var called = false;
    function go() {
      if (called) return;
      called = true;
      try {
        if (cb) cb();
      } catch (e) {
        if (root.console) root.console.error(e);
      }
    }
    if (skipped()) {
      go();
      return;
    }
    if (!supported()) {
      toast("Konten gehen in diesem Browser nicht. Dein Spielstand bleibt auf diesem Gerät.", "warn");
      go();
      return;
    }
    freshAtStart = !!G.isNewPlayer;
    loadAcct().then(function (a) {
      if (!a) {
        A.openForm("register", "", go);
        return;
      }
      acct = a;
      startPlay = a.lastPlay || 0;
      lastSig = "";
      activate();
      setStatus(a.pending ? "pending" : "sync");
      go();
      // Cloud im Hintergrund prüfen (höchstens ~5 s)
      A.ready = runCheck(false);
    });
  };
})(window);
