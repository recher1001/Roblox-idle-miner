/*
  Idle Miner – Mehrspieler (alle Spieler in EINEM gemeinsamen Raum)

  Ohne eigenen Server: Die Browser verbinden sich direkt miteinander
  (WebRTC, Vermittlung über öffentliche Nostr-Relays mit "Trystero").
  Zusätzlich verbinden sich Tabs im selben Browser über BroadcastChannel.

  Übertragen wird nur: Name, Aussehen, Level, Geld, Position und
  vorgegebene Schnell-Chat-Sätze (kein freier Text -> kindersicher).
  Jeder Spieler hat seine eigene Mine; man sieht sich gegenseitig
  herumlaufen, winkt, chattet und vergleicht sich in der Rangliste.
*/
(function (root) {
  "use strict";
  var IM = (root.IM = root.IM || {});
  var N = {};
  IM.Net = N;

  var APP_ID = "recher1001-idle-miner-browser-v1";
  var ROOM = "welt-1";
  var CHANNEL = "IdleMiner_MP_v1";
  var POS_HZ = 6;
  var STATE_EVERY = 4;
  var TIMEOUT = 20;
  var MAX_PEERS = 60;

  N.PHRASES = [
    "Hallo! 👋",
    "GG! 🎉",
    "Wow! 😮",
    "Danke! 🙏",
    "Komm mit! 🏃",
    "Schau mal! 👀",
    "Ich hab ein Brainrot! 🧠",
    "Neue Ebene! ⛏️",
    "Truhe gefunden! 🎁",
    "Haha 😂",
    "Bin gleich zurück ⏳",
    "Tschüss! 👋",
  ];
  N.EMOTES = ["👋", "😄", "🔥", "💎", "🧠", "🎉"];

  var G, B, F, P;
  var selfId = "";
  var peers = {}; // id -> Spieler
  var bc = null;
  var room = null;
  var act = null;
  var peerToId = {}; // trystero peerId -> unsere id
  var status = "aus";
  var posAcc = 0;
  var stateAcc = 0;
  var lastPosSig = "";
  var started = false;

  function now() {
    return Date.now() / 1000;
  }
  function randId() {
    var s = "";
    var a = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (var i = 0; i < 12; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  // Eine eigene ID pro Tab (sessionStorage), damit zwei Tabs zwei Spieler sind
  function loadSelfId() {
    var id = "";
    try {
      id = root.sessionStorage.getItem("IdleMiner_NetId") || "";
    } catch (e) {
      id = "";
    }
    if (!/^[a-z0-9]{12}$/.test(id)) {
      id = randId();
      try {
        root.sessionStorage.setItem("IdleMiner_NetId", id);
      } catch (e) {
        /* egal */
      }
    }
    return id;
  }

  var ADJ = ["Flinker", "Goldiger", "Mutiger", "Schlauer", "Wilder", "Lustiger", "Starker", "Glitzer", "Turbo", "Mega", "Super", "Diamant"];
  var NOUN = ["Gräber", "Kumpel", "Bergmann", "Maulwurf", "Miner", "Boss", "Sammler", "Bohrer", "Schürfer", "Pickel", "Goldfan", "Brocken"];
  N.randomName = function () {
    var a = ADJ[Math.floor(Math.random() * ADJ.length)];
    var n = NOUN[Math.floor(Math.random() * NOUN.length)];
    return (a + n + Math.floor(Math.random() * 90 + 10)).slice(0, 16);
  };
  N.myName = function () {
    var d = G && G.data;
    if (!d) return "Spieler";
    if (!d.PlayerName) d.PlayerName = P.cleanName(N.randomName()) || "Miner" + Math.floor(Math.random() * 900 + 100);
    return d.PlayerName;
  };

  // ---------------- Prüfen eingehender Daten (nie vertrauen!) ----------------
  function str(v, max) {
    return typeof v === "string" ? v.slice(0, max) : "";
  }
  function fnum(v, lo, hi, def) {
    return typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def;
  }
  function cleanCash(v) {
    if (!v || typeof v !== "object") return B.zero();
    if (typeof v.m !== "number" || typeof v.e !== "number" || !isFinite(v.m) || !isFinite(v.e)) return B.zero();
    return B.clampPositive(B.from({ m: Math.max(0, Math.min(10, v.m)), e: Math.max(0, Math.min(1e6, Math.floor(v.e))) }));
  }

  function getPeer(id, create) {
    if (!/^[a-z0-9]{12}$/.test(id) || id === selfId) return null;
    var p = peers[id];
    if (!p && create) {
      if (Object.keys(peers).length >= MAX_PEERS) return null;
      p = peers[id] = { id: id, name: "", level: 1, cash: B.zero(), rebirths: 0, x: 14, y: 0, z: 24, face: 0, anim: 0, seen: now(), chat: "", chatUntil: 0, rate: 0, rateT: now(), fresh: true };
    }
    return p;
  }

  function onMsg(m, via, peerId) {
    if (!m || typeof m !== "object" || typeof m.id !== "string") return;
    var p = getPeer(m.id, true);
    if (!p) return;
    if (peerId) peerToId[peerId] = m.id;
    // Schutz vor Flut: max. 60 Nachrichten pro Sekunde und Spieler
    var t = now();
    if (t - p.rateT > 1) {
      p.rateT = t;
      p.rate = 0;
    }
    if (++p.rate > 60) return;
    p.seen = t;
    p.via = via;
    if (m.t === "pos") {
      p.x = fnum(m.x, -6000, 6000, p.x);
      p.y = fnum(m.y, -400, 400, p.y);
      p.z = fnum(m.z, -6000, 6000, p.z);
      p.hp = fnum(m.h, 0, 100, 100) | 0;
      p.flags = fnum(m.g, 0, 7, 0) | 0;
      p.face = fnum(m.f, -100, 100, 0);
      p.anim = fnum(m.a, 0, 49, 0) | 0;
    } else if (m.t === "state" || m.t === "hello") {
      var nm = P.cleanName(str(m.name, 24));
      var wasNew = !p.name;
      p.name = nm || "Spieler";
      p.level = fnum(m.lv, 1, 9999, 1) | 0;
      p.rebirths = fnum(m.rb, 0, 1e9, 0) | 0;
      p.cash = cleanCash(m.cash);
      p.raid = IM.Raid ? IM.Raid.cleanInfo(m.rd) : null;
      p.size = fnum(m.sz, 0.35, 3, 1);
      p.look = IM.Look ? IM.Look.clean(m.lk) : "";
      p.haus = IM.Haus ? IM.Haus.clean(m.bd) : ""; // so ist seine Basis eingerichtet
      p.herz = fnum(m.hz, 0, 1e6, 0) | 0;
      p.slot = fnum(m.sl, -1, 15, -1) | 0; // Basis an der Straße
      p.up = fnum(m.up, 0, 1e8, 0); // so lange ist er schon da
      p.upAt = t;
      p.luck = fnum(m.lu, 1, 1e6, 1);
      p.cr = m.cr && IM.Raid ? IM.Raid.cleanMgr(m.cr) : null;
      if (m.t === "hello") sendState(true);
      if (wasNew) {
        N.changed = true;
        if (N.onJoin) N.onJoin(m.id, p);
        if (G && G.emit) G.emit("effect", "PlayerJoin", { Name: p.name });
      }
    } else if (m.t === "chat") {
      var i = fnum(m.i, 0, N.PHRASES.length - 1, -1);
      var e = fnum(m.e, 0, N.EMOTES.length - 1, -1);
      if (typeof m.i === "number" && i === m.i) {
        p.chat = N.PHRASES[i];
        p.chatUntil = t + 6;
      } else if (typeof m.e === "number" && e === m.e) {
        p.chat = N.EMOTES[e];
        p.chatUntil = t + 4;
      }
      if (p.chat && p.name && G && G.emit) G.emit("effect", "PlayerChat", { Name: p.name, Text: p.chat });
    } else if (m.t === "lf") {
      // sucht gerade ein Schnelles Duell
      p.lf = m.on ? t + 5 : 0;
      p.rating = fnum(m.rt, 100, 4000, 1000) | 0;
    } else if (m.t === "duel") {
      if (m.to !== selfId || !p.name) return;
      var dm = cleanDuel(m);
      if (dm && N.onDuel) {
        try {
          N.onDuel(m.id, dm, p);
        } catch (err) {
          if (root.console) root.console.error(err);
        }
      }
    } else if (m.t === "raid") {
      if (m.to !== selfId || !p.name) return;
      var rm = cleanRaid(m);
      if (rm && N.onRaid) {
        try {
          N.onRaid(m.id, rm, p);
        } catch (err2) {
          if (root.console) root.console.error(err2);
        }
      }
    } else if (m.t === "boss") {
      if (p.name && N.onBoss) N.onBoss(m.id, { s: fnum(m.s, 0, 1e12, 0), d: fnum(m.d, 0, 1e6, 0), k: m.k ? 1 : 0, a: fnum(m.a, 0, 9, 0) | 0 }, p);
    } else if (m.t === "mk") {
      // gemeinsames Laufband (Inhalt prüft street.js)
      if (p.name && N.onMarket) N.onMarket(m.id, m, p);
    } else if (m.t === "juke") {
      // jemand hat an der Jukebox ein Lied gewählt
      if (p.name && N.onJuke && t - (p.jukeT || 0) > 8) {
        p.jukeT = t;
        N.onJuke(fnum(m.i, 0, IM.Audio.PARTY.length - 1, 0) | 0, p);
      }
    } else if (m.t === "mt") {
      if (p.name && N.onMeteor) N.onMeteor(m.id, { s: fnum(m.s, 0, 1e12, 0), d: fnum(m.d, 0, 1e5, 0), k: m.k ? 1 : 0 }, p);
    } else if (m.t === "br") {
      // Schlag beim Herumlaufen (Regeln prüft brawl3d.js beim Getroffenen)
      if (m.to === selfId && p.name && IM.Brawl && (m.k === "hit" || m.k === "ko")) IM.Brawl.onMsg(m.id, { k: m.k, s: fnum(m.s, 0, 3, 0) | 0 }, p);
    } else if (m.t === "hz") {
      // ein Herz für meine Basis (jeder höchstens alle 5 Minuten)
      if (m.to === selfId && p.name && N.onHeart && t - (p.hzT || -999) > 300) {
        p.hzT = t;
        N.onHeart(p);
      }
    } else if (m.t === "sw") {
      // Schneeball eines Mitspielers (nur zum Anschauen)
      if (p.name && IM.Winter) IM.Winter.onMsg(m.id, { x: fnum(m.x, -400, 400, 0), y: fnum(m.y, -5, 80, 0), z: fnum(m.z, -400, 400, 0), a: fnum(m.a, -7, 7, 0), v: fnum(m.v, -40, 60, 0), n: fnum(m.n, 0, 1e9, 0) }, p);
    } else if (m.t === "rn") {
      // Himmelsrennen (Inhalt prüft race.js)
      if (p.name && IM.Race) IM.Race.onMsg(m.id, m, p);
    } else if (m.t === "fp") {
      // Farben-Party: Startzeit eines Mitspielers (Inhalt prüft party.js)
      if (p.name && IM.Party) IM.Party.onMsg(m.id, m);
    } else if (m.t === "tr") {
      // Tauschen (Inhalt prüft tausch.js)
      if (m.to === selfId && p.name && IM.Tausch) IM.Tausch.onMsg(m.id, m, p);
    } else if (m.t === "adm") {
      if (m.to === selfId && p.name && IM.Admin) IM.Admin.onMsg(m.id, m, p);
    } else if (m.t === "adk") {
      if (m.to === selfId && p.name && IM.Admin) IM.Admin.onReply(m.id, m, p);
    } else if (m.t === "bye") {
      delete peers[m.id];
      N.changed = true;
    }
  }

  // Duell-Nachrichten prüfen (Arena-Kämpfe zwischen zwei Spielern)
  var DUEL_KEYS = ["Z", "X", "C", "V"];
  var POWER_IDS = ["pick", "fire", "ice", "bolt", "dyn", "crystal", "shadow"];
  function cleanDuel(m) {
    var k = str(m.k, 6);
    var n = str(m.n, 12);
    if (!/^[a-z0-9]{4,12}$/.test(n)) return null;
    var o = { k: k, n: n, r: fnum(m.r, 0, 9, 0) | 0 };
    if (k === "inv" || k === "acc") {
      o.pw = POWER_IDS.indexOf(m.pw) >= 0 ? m.pw : "pick";
      o.hp = fnum(m.hp, 50, 400, 100);
      o.rt = fnum(m.rt, 100, 4000, 1000) | 0;
      o.auto = m.auto ? 1 : 0;
      o.rm = m.rm ? 1 : 0;
      // Einsatz-Duell: was der andere hineinlegt (sk) und was er von mir erwartet (wt)
      if (IM.Items && k === "inv" && m.sk) {
        o.sk = IM.Items.cleanOffer(m.sk);
        if (!o.sk) return null;
        if (m.wt) {
          o.wt = IM.Items.cleanOffer(m.wt);
          if (!o.wt) return null;
        }
      }
    } else if (k === "dec") {
      o.busy = m.busy ? 1 : 0;
    } else if (k === "st") {
      o.ts = fnum(m.ts, 0, 1e9, 0);
      o.x = fnum(m.x, -400, 400, 0);
      o.z = fnum(m.z, -400, 400, 0);
      o.y = fnum(m.y, 0, 40, 0);
      o.f = fnum(m.f, -100, 100, 0);
      o.hp = fnum(m.hp, 0, 400, 0);
      o.a = fnum(m.a, 0, 9, 0) | 0;
      o.b = m.b ? 1 : 0;
      o.sh = fnum(m.sh, 0, 60, 0);
      o.s = m.s ? 1 : 0;
      o.fz = m.fz ? 1 : 0;
      o.g = fnum(m.g, 0, 50, 50);
      o.sl = m.sl ? 1 : 0;
    } else if (k === "atk") {
      o.kind = m.kind === "m1" ? "m1" : m.kind === "dash" ? "dash" : "sk";
      if (o.kind === "m1") o.key = fnum(m.key, 0, 3, 0) | 0;
      else if (o.kind === "sk") {
        if (DUEL_KEYS.indexOf(m.key) < 0) return null;
        o.key = m.key;
      }
      o.x = fnum(m.x, -400, 400, 0);
      o.z = fnum(m.z, -400, 400, 0);
      o.f = fnum(m.f, -100, 100, 0);
      o.tx = typeof m.tx === "number" && isFinite(m.tx) ? fnum(m.tx, -400, 400, 0) : null;
      o.tz = typeof m.tz === "number" && isFinite(m.tz) ? fnum(m.tz, -400, 400, 0) : null;
    } else if (k === "hit") {
      o.dmg = fnum(m.dmg, 0, 60, 0);
      o.stun = fnum(m.stun, 0, 2, 0);
      o.knock = fnum(m.knock, 0, 40, 0);
      o.up = fnum(m.up, 0, 35, 0);
      o.dx = fnum(m.dx, -500, 500, 0);
      o.dz = fnum(m.dz, -500, 500, 0);
      o.slow = fnum(m.slow, 0, 0.8, 0);
      o.slowT = fnum(m.slowT, 0, 3, 0);
      o.freeze = fnum(m.freeze, 0, 2, 0);
      o.pull = fnum(m.pull, 0, 30, 0);
      o.skill = !!m.skill;
      o.ub = !!m.ub;
    } else if (k === "to") {
      o.w = m.w === 1 ? 1 : 0;
    } else if (k === "pi" || k === "po") {
      o.ts = fnum(m.ts, 0, 1e9, 0);
    } else if (k === "par") {
      o.near = m.near ? 1 : 0;
    } else if (k === "em") {
      o.e = fnum(m.e, 0, N.EMOTES.length - 1, 0) | 0;
    } else if (k !== "ko" && k !== "quit") {
      return null;
    }
    return o;
  }
  // Überfall-Nachrichten prüfen
  function cleanRaid(m) {
    var k = str(m.k, 6);
    var n = str(m.n, 12);
    if (!/^[a-z0-9]{4,12}$/.test(n)) return null;
    var o = { k: k, n: n };
    if (k === "rq" || k === "acc") {
      o.pw = POWER_IDS.indexOf(m.pw) >= 0 ? m.pw : "pick";
      o.hp = fnum(m.hp, 50, 400, 100);
      o.rt = fnum(m.rt, 100, 4000, 1000) | 0;
      if (k === "rq") o.mid = str(m.mid, 12);
    } else if (k === "gb") {
      o.mid = str(m.mid, 12);
    } else if (k === "dec") {
      o.w = fnum(m.w, 1, 4, 1) | 0;
    } else if (k === "rk") {
      o.m = IM.Raid ? IM.Raid.cleanMgr(m.m) : null;
      if (!o.m) return null;
      o.m.Ability = str(m.m.ab, 12);
    } else if (["rg", "win", "lost", "ra", "no", "hm", "dp"].indexOf(k) < 0) return null;
    return o;
  }
  N.sendRaid = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "raid";
    msg.to = to;
    send(msg);
  };
  N._cleanRaid = cleanRaid;
  /** Weltboss: mein Schaden insgesamt */
  N.sendBoss = function (msg) {
    if (!started) return;
    msg.t = "boss";
    send(msg);
  };
  /** gemeinsames Laufband */
  N.sendMarket = function (msg) {
    if (!started) return;
    msg.t = "mk";
    send(msg);
  };
  /** Meteorit: meine Treffer insgesamt */
  N.sendMeteor = function (msg) {
    if (!started) return;
    msg.t = "mt";
    send(msg);
  };
  /** Admin: etwas an genau einen Spieler schicken (Inhalt prüft admin.js) */
  N.sendAdmin = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "adm";
    msg.to = to;
    send(msg);
  };
  N.sendAdminReply = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "adk";
    msg.to = to;
    send(msg);
  };
  /** Farben-Party: meine Startzeit */
  N.sendParty = function (msg) {
    if (!started) return;
    msg.t = "fp";
    send(msg);
  };
  /** Himmelsrennen: Start und Stelle auf der Bahn */
  N.sendRace = function (msg) {
    if (!started) return;
    msg.t = "rn";
    send(msg);
  };
  N.sendSnow = function (msg) {
    if (!started) return;
    msg.t = "sw";
    send(msg);
  };
  /** Tauschen mit genau einem Spieler */
  N.sendTrade = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "tr";
    msg.to = to;
    send(msg);
  };
  /** Herz für die Basis eines Spielers */
  N.sendHeart = function (to) {
    if (started && /^[a-z0-9]{12}$/.test(to)) send({ t: "hz", to: to });
  };
  /** Schlag oder K.O. an genau einen Spieler */
  N.sendBrawl = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "br";
    msg.to = to;
    send(msg);
  };
  N.sendNow = function () {
    if (started) sendState();
  };
  /** Duell-Nachricht an genau einen Spieler */
  N.sendDuel = function (to, msg) {
    if (!started || !/^[a-z0-9]{12}$/.test(to) || !msg) return;
    msg.t = "duel";
    msg.to = to;
    send(msg);
  };
  N._cleanDuel = cleanDuel;
  /** „Ich suche ein Schnelles Duell“ an alle melden */
  N.sendLooking = function (on, rating) {
    if (!started) return;
    send({ t: "lf", on: on ? 1 : 0, rt: rating || 1000 });
  };
  /** Spieler, die gerade auch suchen */
  N.looking = function () {
    var t = now();
    return Object.keys(peers).filter(function (id) {
      return peers[id].name && (peers[id].lf || 0) > t;
    });
  };

  // ---------------- Senden ----------------
  function send(msg) {
    msg.id = selfId;
    if (bc) {
      try {
        bc.postMessage(msg);
      } catch (e) {
        /* egal */
      }
    }
    if (act) {
      try {
        var r = act.send(msg);
        if (r && r.catch) r.catch(function () {});
      } catch (e) {
        /* egal */
      }
    }
  }
  function sendState(force) {
    var d = G.data;
    if (!d) return;
    send({ t: force === "hello" ? "hello" : "state", name: N.myName(), lv: d.PlayerLevel || 1, rb: d.Rebirths || 0, cash: B.serialize(d.TotalCash), rd: IM.Raid ? IM.Raid.publicInfo() : null, lk: IM.Look ? IM.Look.code() : "", bd: IM.Haus ? IM.Haus.code() : "", hz: IM.Haus ? IM.Haus.hearts() : 0, sz: IM.World && IM.World.tune ? IM.World.tune.size : 1, sl: IM.Street ? IM.Street.slot : -1, up: Math.round(IM.Street ? IM.Street.age() : 0), lu: G.luck ? G.luck() : 1, cr: IM.Street ? IM.Street.netCarry() : null });
  }
  N.juke = function (i) {
    send({ t: "juke", i: i });
  };
  N.pushState = function () {
    sendState(true);
  };
  N.chat = function (idx) {
    if (typeof idx !== "number" || idx < 0 || idx >= N.PHRASES.length) return false;
    var t = now();
    if (N.lastChat && t - N.lastChat < 1.5) return false;
    N.lastChat = t;
    N.selfChat = N.PHRASES[idx];
    N.selfChatUntil = t + 6;
    send({ t: "chat", i: idx });
    return true;
  };
  N.emote = function (idx) {
    if (typeof idx !== "number" || idx < 0 || idx >= N.EMOTES.length) return false;
    var t = now();
    if (N.lastChat && t - N.lastChat < 1) return false;
    N.lastChat = t;
    N.selfChat = N.EMOTES[idx];
    N.selfChatUntil = t + 4;
    send({ t: "chat", e: idx });
    return true;
  };

  // ---------------- Verbinden ----------------
  function startBroadcast() {
    if (!root.BroadcastChannel) return;
    try {
      bc = new root.BroadcastChannel(CHANNEL);
      bc.onmessage = function (ev) {
        onMsg(ev.data, "bc", null);
      };
    } catch (e) {
      bc = null;
    }
  }

  function startP2P() {
    if (!root.Trystero || !root.Trystero.joinRoom) {
      status = "lokal";
      return;
    }
    try {
      var cfg = { appId: APP_ID };
      if (root.Trystero.scale) cfg.use = [root.Trystero.scale()];
      room = root.Trystero.joinRoom(cfg, ROOM);
      act = room.makeAction("im");
      act.onMessage(function (data, ctx) {
        onMsg(data, "p2p", ctx && ctx.peerId);
      });
      room.onPeerJoin(function () {
        status = "online";
        sendState("hello");
      });
      room.onPeerLeave(function (ctx) {
        var id = ctx && peerToId[ctx.peerId];
        if (id && peers[id] && peers[id].via === "p2p") {
          delete peers[id];
          N.changed = true;
        }
        if (ctx) delete peerToId[ctx.peerId];
      });
      if (room.onError) {
        room.onError(function () {
          /* Verbindungsfehler: einfach weiter versuchen lassen */
        });
      }
      status = "verbinde";
    } catch (e) {
      room = null;
      act = null;
      status = "lokal";
    }
  }

  function loadLib(cb) {
    if (root.Trystero) return cb();
    var doc = root.document;
    if (!doc) return cb();
    var s = doc.createElement("script");
    s.src = "js/vendor/trystero.min.js";
    s.async = true;
    s.onload = function () {
      cb();
    };
    s.onerror = function () {
      cb();
    };
    doc.head.appendChild(s);
  }

  N.start = function () {
    if (started) return;
    started = true;
    G = IM.Game;
    B = IM.BigNum;
    F = IM.Formulas;
    P = IM.Progress;
    selfId = loadSelfId();
    N.selfId = selfId;
    N.myName();
    startBroadcast();
    sendState("hello");
    // Mehrspieler über das Internet (abschaltbar mit ?offline)
    var off = false;
    try {
      off = /[?&]offline\b/.test(root.location.search) || !root.isSecureContext || !root.RTCPeerConnection;
    } catch (e) {
      off = true;
    }
    if (off) status = "lokal";
    else loadLib(startP2P);
    if (root.addEventListener) {
      root.addEventListener("pagehide", function () {
        send({ t: "bye" });
      });
    }
  };

  /** Jedes Bild aufrufen. me = { x, y, z, face, anim } (oder null im 2D-Modus) */
  var lastAnim = 0;
  N.tick = function (dt, me) {
    if (!started) return;
    posAcc += dt;
    stateAcc += dt;
    // Schläge sofort melden, sonst sieht man sie bei den anderen nicht
    if (me && (posAcc >= 1 / POS_HZ || (me.anim !== lastAnim && me.anim >= 40 && posAcc > 0.04))) {
      posAcc = 0;
      lastAnim = me.anim;
      var bn = IM.Brawl ? IM.Brawl.net() : null;
      var sig = me.x.toFixed(1) + "," + me.y.toFixed(1) + "," + me.z.toFixed(1) + "," + me.face.toFixed(2) + "," + me.anim + (bn ? "," + bn.h + "," + bn.g : "");
      if (sig !== lastPosSig || stateAcc > STATE_EVERY - 0.5) {
        lastPosSig = sig;
        send({ t: "pos", x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), f: +me.face.toFixed(3), a: me.anim, h: bn ? bn.h : 100, g: bn ? bn.g : 0 });
      }
    }
    if (stateAcc >= STATE_EVERY) {
      stateAcc = 0;
      sendState();
      // Verschwundene Spieler entfernen
      var t = now();
      Object.keys(peers).forEach(function (id) {
        if (t - peers[id].seen > TIMEOUT) {
          delete peers[id];
          N.changed = true;
        }
      });
    }
  };

  N.peers = function () {
    return peers;
  };
  N.count = function () {
    var n = 0;
    for (var k in peers) if (peers[k].name) n++;
    return n;
  };
  N.status = function () {
    if (N.count() > 0) return "online";
    return status;
  };
  /** Rangliste: alle Spieler (inkl. dir) nach Gesamtgeld */
  N.leaderboard = function () {
    var d = G.data;
    var list = [{ id: selfId, name: N.myName(), level: d.PlayerLevel || 1, rebirths: d.Rebirths || 0, cash: d.TotalCash, me: true }];
    Object.keys(peers).forEach(function (id) {
      var p = peers[id];
      if (p.name) list.push({ id: id, name: p.name, level: p.level, rebirths: p.rebirths, cash: p.cash, me: false });
    });
    list.sort(function (a, b) {
      if (B.gt(a.cash, b.cash)) return -1;
      if (B.lt(a.cash, b.cash)) return 1;
      return b.level - a.level;
    });
    return list;
  };
  N.setName = function (name) {
    var n = P.cleanName(name);
    if (!n) return [false, "Name: 3–16 Buchstaben oder Zahlen"];
    G.data.PlayerName = n;
    sendState();
    return [true, n];
  };
  // Für Tests
  N._onMsg = onMsg;
})(typeof window !== "undefined" ? window : globalThis);
