/*
  audio.js - Musik und wuchtige Geräusche (alles live erzeugt, keine Dateien)
  ==========================================================================
  * A.sfx(name)            Geräusche mit Rauschen, Bass und Filterfahrten
  * A.music(track, level)  Musik: "film" (Intro), "battle" (Arena), "win", null = aus
  * A.level(n)             Stärke der Musik (0 ruhig ... 3 volles Orchester)
  Töne sind erst nach dem ersten Tippen/Klicken erlaubt (Browser-Regel).
*/
(function (root) {
  "use strict";
  var IM = root.IM || (root.IM = {});
  var A = {};
  IM.Audio = A;

  var ctx = null;
  var master = null;
  var musicBus = null;
  var sfxBus = null;
  var noiseBuf = null;

  // Einstellungen, die nur dieses Gerät betreffen
  var OPT_KEY = "IdleMiner_Opts";
  var opts = { music: true, wmusic: true, cuts: 2, film: 0, lock: true, voice: 1 };
  try {
    var raw = JSON.parse(root.localStorage.getItem(OPT_KEY) || "{}");
    if (raw && typeof raw === "object") {
      if (raw.music === false) opts.music = false;
      if (raw.wmusic === false) opts.wmusic = false;
      if (raw.film) opts.film = raw.film === 2 ? 2 : 1; // 2 = kennt auch die neuen Kapitel
      // 0 = aus, 1 = Figuren murmeln, 2 = Gerät liest vor
      if (raw.voice === false || raw.voice === 0) opts.voice = 0;
      else if (raw.voice === 2) opts.voice = 2;
      if (raw.lock === false) opts.lock = false;
      if (raw.cuts === 0 || raw.cuts === 1 || raw.cuts === 2) opts.cuts = raw.cuts;
    }
  } catch (e) {
    /* egal */
  }
  A.opts = opts;
  A.setOpt = function (k, v) {
    opts[k] = v;
    try {
      root.localStorage.setItem(OPT_KEY, JSON.stringify(opts));
    } catch (e) {
      /* egal */
    }
    if (k === "music" && !v) A.music(null);
  };

  function soundOn() {
    var G = IM.Game;
    return !G || !G.data || !G.data.Settings || G.data.Settings.Sound !== false;
  }

  function ready() {
    if (!ctx) {
      ctx = IM.UI && IM.UI.ensureAudio ? IM.UI.ensureAudio() : null;
      if (!ctx) return false;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(comp);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(master);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);
      var len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx.state === "running";
  }
  A.ready = ready;

  // ---- Bausteine ----
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(bus, t, type, f0, f1, dur, vol, att, cut) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, att || 0.004, vol, dur);
    if (cut) {
      var f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = cut;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + (att || 0.004) + 0.05);
  }
  function noise(bus, t, type, f0, f1, dur, vol, att, q) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    var g = ctx.createGain();
    env(g, t, att || 0.003, vol, dur);
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(t, Math.random());
    s.stop(t + dur + (att || 0.003) + 0.05);
  }

  // ---- Geräusche ----
  var SFX = {
    punch: function (b, t) {
      noise(b, t, "lowpass", 2600, 300, 0.08, 0.5);
      tone(b, t, "sine", 190, 60, 0.1, 0.55);
    },
    heavy: function (b, t) {
      noise(b, t, "lowpass", 3800, 160, 0.2, 0.7);
      tone(b, t, "sine", 170, 38, 0.28, 0.9);
      tone(b, t, "square", 90, 40, 0.09, 0.16);
    },
    boom: function (b, t) {
      noise(b, t, "lowpass", 2200, 70, 0.75, 0.9);
      tone(b, t, "sine", 130, 26, 0.7, 1.0);
      noise(b, t + 0.03, "bandpass", 900, 200, 0.35, 0.25);
    },
    mega: function (b, t) {
      noise(b, t, "lowpass", 3200, 50, 1.6, 1.1);
      tone(b, t, "sine", 110, 20, 1.5, 1.2);
      tone(b, t + 0.02, "sawtooth", 70, 24, 0.8, 0.3, 0.01, 300);
      noise(b, t + 0.12, "bandpass", 500, 90, 1.2, 0.4, 0.05);
    },
    whoosh: function (b, t) {
      noise(b, t, "bandpass", 500, 2400, 0.16, 0.3, 0.05, 1.4);
    },
    bigwhoosh: function (b, t) {
      noise(b, t, "bandpass", 220, 2600, 0.5, 0.55, 0.2, 1.1);
    },
    slash: function (b, t) {
      noise(b, t, "bandpass", 5200, 1400, 0.16, 0.45, 0.004, 2);
      tone(b, t, "sawtooth", 1900, 500, 0.1, 0.05);
    },
    riser: function (b, t) {
      noise(b, t, "bandpass", 180, 5200, 1.1, 0.34, 0.8, 2.5);
      tone(b, t, "sawtooth", 70, 420, 1.15, 0.1, 0.8, 1400);
    },
    charge: function (b, t) {
      tone(b, t, "sawtooth", 60, 240, 0.9, 0.16, 0.5, 900);
      tone(b, t, "sine", 220, 1320, 0.9, 0.09, 0.6);
      noise(b, t, "highpass", 1500, 6000, 0.9, 0.07, 0.7);
    },
    ult: function (b, t) {
      tone(b, t, "sawtooth", 98, 98, 0.8, 0.26, 0.01, 1500);
      tone(b, t, "sawtooth", 147, 147, 0.8, 0.22, 0.01, 1500);
      tone(b, t, "sawtooth", 196, 196, 0.8, 0.18, 0.01, 1800);
      tone(b, t, "sine", 120, 30, 0.6, 0.9);
      noise(b, t, "lowpass", 5200, 250, 0.4, 0.5);
    },
    thunder: function (b, t) {
      noise(b, t, "highpass", 2200, 700, 0.09, 0.7);
      noise(b, t + 0.03, "lowpass", 1500, 60, 0.9, 0.9);
      tone(b, t, "sine", 95, 28, 0.7, 0.7);
    },
    ice: function (b, t) {
      [2093, 2637, 3136, 4186].forEach(function (f, i) {
        tone(b, t + i * 0.025, "sine", f, f * 0.98, 0.22, 0.09);
      });
      noise(b, t, "highpass", 5000, 8000, 0.16, 0.2);
    },
    fire: function (b, t) {
      noise(b, t, "bandpass", 380, 1100, 0.5, 0.55, 0.06, 0.7);
      noise(b, t, "lowpass", 900, 160, 0.4, 0.4);
    },
    dark: function (b, t) {
      tone(b, t, "sawtooth", 55, 41, 0.9, 0.3, 0.08, 420);
      tone(b, t, "sawtooth", 58, 43, 0.9, 0.3, 0.08, 420);
      noise(b, t, "bandpass", 1600, 200, 0.6, 0.16, 0.1, 3);
    },
    beam: function (b, t) {
      tone(b, t, "sawtooth", 330, 310, 1.4, 0.14, 0.05, 2600);
      tone(b, t, "sawtooth", 334, 322, 1.4, 0.14, 0.05, 2600);
      noise(b, t, "bandpass", 1800, 2600, 1.4, 0.22, 0.05, 1);
      tone(b, t, "sine", 80, 60, 1.4, 0.4, 0.02);
    },
    block: function (b, t) {
      tone(b, t, "square", 1250, 900, 0.09, 0.09);
      noise(b, t, "highpass", 3000, 3000, 0.06, 0.28);
      tone(b, t, "sine", 320, 180, 0.09, 0.3);
    },
    shatter: function (b, t) {
      noise(b, t, "highpass", 2600, 5200, 0.35, 0.5);
      [1500, 2100, 2900, 3700].forEach(function (f, i) {
        tone(b, t + i * 0.03, "triangle", f, f * 0.7, 0.14, 0.09);
      });
    },
    count: function (b, t) {
      tone(b, t, "sine", 150, 60, 0.18, 0.8);
      tone(b, t, "square", 660, 660, 0.1, 0.07);
    },
    go: function (b, t) {
      tone(b, t, "sawtooth", 392, 392, 0.45, 0.14, 0.01, 3200);
      tone(b, t, "sawtooth", 587, 587, 0.45, 0.14, 0.01, 3200);
      tone(b, t, "sawtooth", 784, 784, 0.5, 0.14, 0.01, 3600);
      SFX.heavy(b, t);
    },
    gong: function (b, t) {
      [98, 147, 233, 311, 415].forEach(function (f, i) {
        tone(b, t, "sine", f, f * 0.99, 2.2 - i * 0.3, 0.28 / (1 + i * 0.5), 0.004);
      });
      noise(b, t, "lowpass", 1800, 200, 0.4, 0.3);
    },
    coins: function (b, t) {
      for (var i = 0; i < 7; i++) tone(b, t + i * 0.055, "triangle", 1500 + Math.random() * 1700, 0, 0.12, 0.07);
    },
    sparkle: function (b, t) {
      [1047, 1319, 1568, 2093, 2637, 3136].forEach(function (f, i) {
        tone(b, t + i * 0.05, "sine", f, f, 0.3, 0.07);
      });
    },
    crowd: function (b, t) {
      noise(b, t, "bandpass", 700, 1100, 1.7, 0.24, 0.35, 0.7);
      noise(b, t, "bandpass", 1500, 1800, 1.4, 0.1, 0.4, 1.2);
    },
    fanfare: function (b, t) {
      [[523, 0], [523, 0.13], [523, 0.26], [698, 0.4], [880, 0.58], [1047, 0.76]].forEach(function (n) {
        tone(b, t + n[1], "sawtooth", n[0], n[0], n[1] > 0.7 ? 0.9 : 0.16, 0.13, 0.012, 3000);
        tone(b, t + n[1], "sawtooth", n[0] / 2, n[0] / 2, n[1] > 0.7 ? 0.9 : 0.16, 0.11, 0.012, 2000);
      });
    },
    sad: function (b, t) {
      [[392, 0], [370, 0.28], [349, 0.56], [311, 0.84]].forEach(function (n) {
        tone(b, t + n[1], "triangle", n[0], n[0] * 0.97, n[1] > 0.8 ? 0.9 : 0.26, 0.16, 0.02, 1600);
      });
    },
    tick: function (b, t) {
      tone(b, t, "square", 1400, 900, 0.03, 0.05);
    },
  };
  SFX.boing = function (b, t) {
    tone(b, t, "sine", 150, 620, 0.16, 0.5, 0.01);
    tone(b, t + 0.13, "sine", 560, 260, 0.22, 0.3, 0.01);
    tone(b, t, "triangle", 300, 1240, 0.16, 0.14, 0.01);
  };
  SFX.oink = function (b, t) {
    tone(b, t, "sawtooth", 210, 330, 0.09, 0.16, 0.01);
    tone(b, t + 0.12, "sawtooth", 300, 170, 0.14, 0.18, 0.01);
  };
  SFX.cluck = function (b, t) {
    [0, 0.12, 0.24].forEach(function (d, i) {
      tone(b, t + d, "square", 520 + i * 90, 380 + i * 160, i === 2 ? 0.2 : 0.07, 0.09, 0.008);
    });
  };
  SFX.roar = function (b, t) {
    tone(b, t, "sawtooth", 170, 60, 0.7, 0.3, 0.05);
    tone(b, t + 0.03, "sawtooth", 121, 48, 0.75, 0.26, 0.05);
  };
  SFX.splash = function (b, t) {
    for (var i = 0; i < 7; i++) tone(b, t + i * 0.025, "sine", 900 - i * 90 + Math.random() * 200, 300 + Math.random() * 200, 0.1, 0.1, 0.005);
  };
  SFX.ghost = function (b, t) {
    tone(b, t, "sine", 420, 700, 0.35, 0.16, 0.08);
    tone(b, t + 0.3, "sine", 700, 330, 0.5, 0.16, 0.05);
  };
  SFX.reel = function (b, t) {
    for (var i = 0; i < 5; i++) tone(b, t + i * 0.03, "square", 1500, 1200, 0.012, 0.06, 0.002);
  };
  SFX.bird = function (b, t) {
    var f = 2300 + Math.random() * 1500;
    var n = 2 + Math.floor(Math.random() * 4);
    for (var i = 0; i < n; i++) tone(b, t + i * 0.13, "sine", f * (1 + Math.random() * 0.12), f * (0.8 + Math.random() * 0.5), 0.09, 0.09, 0.012);
  };
  SFX.cricket = function (b, t) {
    var f = 4100 + Math.random() * 500;
    for (var i = 0; i < 4; i++) tone(b, t + i * 0.055, "sine", f, f * 1.01, 0.03, 0.05, 0.008);
  };

  // ---- Dauergeräusche (Regen, Wind) ----
  var amb = {};
  A.ambient = function (name, level) {
    var a = amb[name];
    if (!a && !(level > 0)) return;
    if (!soundOn()) level = 0;
    if (!a) {
      if (!ctx || ctx.state !== "running" || !noiseBuf) return;
      a = amb[name] = { g: ctx.createGain(), v: 0, s: ctx.createBufferSource() };
      var f = ctx.createBiquadFilter();
      f.type = name === "rain" ? "bandpass" : "lowpass";
      f.frequency.value = name === "rain" ? 2600 : 420;
      f.Q.value = name === "rain" ? 0.35 : 1.2;
      a.g.gain.value = 0;
      a.s.buffer = noiseBuf;
      a.s.loop = true;
      a.s.connect(f);
      f.connect(a.g);
      a.g.connect(sfxBus);
      a.s.start();
      if (name === "wind") {
        // Böen
        var lfo = ctx.createOscillator();
        var lg = ctx.createGain();
        lfo.frequency.value = 0.17;
        lg.gain.value = 190;
        lfo.connect(lg);
        lg.connect(f.frequency);
        lfo.start();
      }
    }
    level = Math.max(0, Math.min(1, level));
    if (Math.abs(level - a.v) < 0.02 && !(level === 0 && a.v !== 0)) return;
    a.v = level;
    a.g.gain.setTargetAtTime(level * (name === "rain" ? 0.16 : 0.22), ctx.currentTime, 0.6);
  };

  var last = {};
  A.sfx = function (name, vol) {
    if (!SFX[name] || !soundOn() || !ready()) return;
    var n = Date.now();
    if (last[name] && n - last[name] < 45) return;
    last[name] = n;
    try {
      var b = sfxBus;
      if (vol !== undefined && vol !== 1) {
        b = ctx.createGain();
        b.gain.value = vol;
        b.connect(sfxBus);
        (function (g) {
          setTimeout(function () {
            g.disconnect();
          }, 3500);
        })(b);
      }
      SFX[name](b, ctx.currentTime + 0.001);
    } catch (e) {
      /* egal */
    }
  };
  A.has = function (name) {
    return !!SFX[name];
  };

  // ---- Musik (kleiner Sequenzer) ----
  // Akkorde als Halbtöne über dem Grundton (A = 220 Hz)
  var TRACKS = {
    film: { bpm: 126, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: [12, 15, 19, 15, 12, 10, 12, 7, 12, 15, 19, 24, 22, 19, 15, 12], root: 110 },
    battle: { bpm: 152, chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], lead: [12, 12, 15, 12, 17, 15, 12, 10, 12, 12, 15, 19, 18, 17, 15, 10], root: 98 },
    title: { bpm: 96, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: [12, 16, 19, 24, 19, 16, 12, 7, 9, 12, 16, 21, 19, 16, 14, 11], root: 130.8 },
  };
  // leise Musik beim Herumlaufen: warm am Tag, verträumt in der Nacht
  TRACKS.day = { soft: 1, bpm: 84, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [7, 11, 14, 17]], lead: [12, 14, 16, 19, 16, 14, 12, 7, 9, 12, 14, 16, 19, 21, 19, 16], root: 130.8 };
  TRACKS.night = { soft: 1, bpm: 62, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], lead: [12, 15, 19, 22, 19, 15, 14, 10, 12, 15, 17, 19, 24, 22, 19, 15], root: 123.5 };
  function softStep(m, t) {
    var T = m.T;
    var i = m.i % 16;
    var ch = T.chords[Math.floor(m.i / 16) % T.chords.length];
    var b = musicBus;
    var s16 = 60 / T.bpm / 4;
    if (i === 0) {
      ch.forEach(function (n) {
        tone(b, t, "triangle", hz(T.root, n), 0, s16 * 17, 0.075, s16 * 4, 900);
      });
      tone(b, t, "sine", hz(T.root / 2, ch[0]), 0, s16 * 13, 0.15, 0.05);
    }
    // gezupfte Töne, jedes Mal ein bisschen anders
    if (i % 2 === 0 && Math.random() < (i % 4 === 0 ? 0.62 : 0.34)) {
      var n = Math.random() < 0.6 ? ch[Math.floor(Math.random() * ch.length)] + 12 : T.lead[(m.i / 2) % 16 | 0];
      tone(b, t, "sine", hz(T.root * 2, n - 12), 0, s16 * 5, 0.11, 0.004);
      tone(b, t + s16 * 3, "sine", hz(T.root * 2, n - 12), 0, s16 * 4, 0.035, 0.004);
    }
  }
  // ---- Lieder der Jukebox ----
  // drum/clap/hat/bass/stab: je 16 Schritte; lead: 64 Schritte (4 Takte), "." = Pause,
  // Ziffern/Buchstaben = Halbtöne über dem Grundton (base36)
  function song(o) {
    o.party = 1;
    o.tune = o.lead.replace(/\s/g, "").split("").map(function (c) {
      return c === "." ? null : parseInt(c, 36);
    });
    return o;
  }
  TRACKS.party0 = song({ Name: "Disco im Stollen", Icon: "🪩", bpm: 120, root: 110, chords: [[0, 3, 7], [5, 8, 12], [-2, 2, 5], [3, 7, 10]], kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x.", bass: "x.o.x.o.x.o.x.o.", stab: "..x..x....x..x..", wave: "square", lead: "c...c.f...h...f. c...c.f.k...h... a...a.e...h...e. f...a.c...c....." });
  TRACKS.party1 = song({ Name: "Kristall-Pop", Icon: "💎", bpm: 128, root: 130.8, chords: [[0, 4, 7], [7, 11, 14], [-3, 0, 4], [5, 9, 12]], kick: "x...x...x...x...", clap: "....x.......x..x", hat: "x.x.x.x.x.x.x.xx", bass: "x..x..x.x..x..x.", stab: "x.....x.........", wave: "triangle", lead: "g...j...o...j... i...j...n....... g...j...l...o... l...j.g.e......." });
  TRACKS.party2 = song({ Name: "Loren-Rave", Icon: "🛤️", bpm: 140, root: 98, chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], kick: "x...x...x...x.x.", clap: "....x.......x...", hat: "..x...x...x...x.", bass: "..xx..xx..xx..xx", stab: "x..x..x...x..x..", wave: "sawtooth", lead: "c.c.f...c.c.h... c.c.f...j.h.f... c.c.f...k.k.j... h...f...e...a..." });
  TRACKS.party3 = song({ Name: "Goldrausch-Hopser", Icon: "🤠", bpm: 116, root: 123.5, chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], kick: "x.......x.......", clap: "....x.......x...", hat: "x.xxx.xxx.xxx.xx", bass: "x.......o.......", stab: "....x.......x...", wave: "triangle", pluck: 1, lead: "c.e.g...j.g.e... h.h.l...j...h... g.g.j...l.j.g... e...g...e.b.c..." });
  TRACKS.party4 = song({ Name: "Neon-Nacht", Icon: "🌃", bpm: 104, root: 110, chords: [[-4, 0, 3, 7], [-2, 2, 5, 9], [0, 3, 7, 10], [0, 3, 7, 10]], kick: "x.......x..x....", clap: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "x.x.x.x.x.x.x.x.", stab: "x...............", wave: "sawtooth", arp: 1, lead: "j.....h...f..... h...f...e....... c.....f...j..... m...j...h......." });
  TRACKS.party5 = song({ Name: "Tropen-Tunnel", Icon: "🌴", bpm: 100, root: 116.5, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], kick: "x...x...x...x...", clap: "...x..x....x..x.", hat: "..x...x...x...x.", bass: "x..x..x.x..x..x.", stab: "...x..x....x..x.", wave: "sine", pluck: 1, lead: "g..g..j...g.e... g..g..l...j.g... h..h..l...o.l... j..i..j...n....." });
  A.PARTY = ["party0", "party1", "party2", "party3", "party4", "party5"].map(function (id) {
    return { Id: id, T: TRACKS[id] };
  });
  function partyStep(m, t) {
    var T = m.T;
    var i = m.i % 16;
    var ch = T.chords[Math.floor(m.i / 16) % T.chords.length];
    var b = musicBus;
    var s16 = 60 / T.bpm / 4;
    // alle 16 Takte: 2 Takte ohne Schlagzeug, dann geht es wieder los
    var bar = Math.floor(m.i / 16) % 16;
    var brk = bar === 15 && m.level < 3;
    if (T.kick[i] === "x" && !brk) {
      tone(b, t, "sine", 155, 44, 0.19, 0.8);
      noise(b, t, "lowpass", 1400, 200, 0.025, 0.2);
    }
    if (T.clap[i] === "x") {
      noise(b, t, "bandpass", 1700, 1200, 0.16, 0.42, 0.002, 0.8);
      noise(b, t + 0.012, "bandpass", 2300, 1500, 0.1, 0.2, 0.002, 0.8);
    }
    if (T.hat[i] === "x") noise(b, t, "highpass", 8500, 8500, i % 4 === 2 ? 0.075 : 0.03, 0.11);
    if (bar % 8 === 0 && i === 0) noise(b, t, "highpass", 4200, 3000, 1.2, 0.18);
    var bs = T.bass[i];
    if (bs !== ".") tone(b, t, T.wave === "sine" ? "triangle" : "sawtooth", hz(T.root / 2, ch[0] + (bs === "o" ? 12 : 0)), 0, s16 * 1.6, 0.32, 0.006, 700);
    if (T.stab[i] === "x") {
      ch.forEach(function (n) {
        tone(b, t, T.pluck ? "triangle" : "sawtooth", hz(T.root * 2, n), 0, s16 * (T.stab.indexOf("x", 1) < 0 ? 15 : 1.5), T.pluck ? 0.12 : 0.065, 0.008, 2200);
      });
    }
    if (T.arp) tone(b, t, "square", hz(T.root * 4, ch[i % ch.length]), 0, s16 * 0.9, 0.022, 0.004, 2600);
    var n2 = T.tune[m.i % 64];
    if (n2 !== null) {
      tone(b, t, T.wave, hz(T.root * 2, n2), 0, s16 * 2.4, T.wave === "triangle" || T.wave === "sine" ? 0.17 : 0.075, 0.006, 3600);
      tone(b, t + s16 * 3, T.wave, hz(T.root * 2, n2), 0, s16 * 1.8, 0.025, 0.006, 2400);
    }
  }
  /** Lautstärke der Jukebox (weiter weg = leiser), 0-1 */
  A.partyVol = function (v) {
    if (!ctx || !musicBus || !mus || !mus.T.party || Math.abs((mus.vol === undefined ? 1 : mus.vol) - v) < 0.02) return;
    mus.vol = v;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0.4 * v, ctx.currentTime, 0.12);
  };
  /** Schläge seit Beginn der laufenden Musik (für Filme) */
  A.beats = function () {
    var p = A.songPos();
    return p === null ? null : (p * mus.T.bpm) / 60;
  };
  /** Stelle im Lied in Sekunden (null = es läuft nichts Hörbares) */
  A.songPos = function () {
    if (!mus || !ctx || ctx.state !== "running" || !soundOn() || !mus.next) return null;
    return mus.i * (60 / mus.T.bpm / 4) - (mus.next - ctx.currentTime);
  };
  /** von der Welt jede Sekunde gerufen: name = "day" / "night" / null */
  A.worldMusic = function (name) {
    if (mus && !mus.T.soft) return;
    if (!name) {
      if (mus) A.music(null);
      return;
    }
    if (!opts.music || !opts.wmusic || (mus && mus.name === name)) {
      if (mus && !opts.wmusic) A.music(null);
      return;
    }
    if (mus) A.music(null);
    A.music(name, 0);
  };
  var mus = null;
  function hz(rootHz, semi) {
    return rootHz * Math.pow(2, semi / 12);
  }
  function step(m, t) {
    var T = m.T;
    if (T.soft) return softStep(m, t);
    if (T.party) return partyStep(m, t);
    var i = m.i % 16;
    var bar = Math.floor(m.i / 16) % T.chords.length;
    var ch = T.chords[bar];
    var L = m.level;
    var b = musicBus;
    var s16 = 60 / T.bpm / 4;
    // Schlagzeug
    if (L >= 1 && (i % 4 === 0 || (L >= 3 && i === 14))) {
      tone(b, t, "sine", 150, 42, 0.18, 0.75);
      noise(b, t, "lowpass", 1200, 200, 0.03, 0.2);
    }
    if (L >= 2 && (i === 4 || i === 12)) {
      noise(b, t, "bandpass", 1900, 1100, 0.15, 0.45, 0.002, 0.7);
      tone(b, t, "triangle", 230, 140, 0.09, 0.24);
    }
    if (L >= 2 && i % 2 === 0) noise(b, t, "highpass", 8000, 8000, i % 4 === 2 ? 0.07 : 0.03, 0.12);
    if (L >= 3 && i % 16 === 0 && bar === 0) noise(b, t, "highpass", 4000, 3000, 1.3, 0.22);
    // Bass
    if (L >= 1 && [0, 3, 6, 8, 11, 14].indexOf(i) >= 0) {
      tone(b, t, "sawtooth", hz(T.root / 2, ch[0]), 0, s16 * 1.7, 0.34, 0.006, 480 + L * 160);
    }
    // Flächen
    if (i === 0) {
      ch.forEach(function (n) {
        tone(b, t, "sawtooth", hz(T.root, n), 0, s16 * 15, 0.07, 0.14, 700 + L * 260);
        tone(b, t, "sawtooth", hz(T.root, n) * 1.006, 0, s16 * 15, 0.07, 0.14, 700 + L * 260);
      });
    }
    // Bläser-Akzente
    if (L >= 3 && (i === 0 || i === 6 || i === 10)) {
      ch.forEach(function (n) {
        tone(b, t, "sawtooth", hz(T.root * 2, n), 0, s16 * 1.8, 0.075, 0.012, 2400);
      });
    }
    // Melodie
    if (L >= 2 || m.name === "title") {
      if (i % 2 === 0) {
        var n2 = T.lead[(m.i / 2) % T.lead.length];
        tone(b, t, L >= 3 ? "square" : "triangle", hz(T.root * 2, n2), 0, s16 * 1.9, L >= 3 ? 0.045 : 0.085, 0.006, 3400);
      }
    }
    if (L >= 3) tone(b, t, "triangle", hz(T.root * 4, ch[i % 3]), 0, s16 * 0.8, 0.03);
  }
  function pump() {
    if (!mus) return;
    if (!ready() || !soundOn()) return;
    if (mus.next < ctx.currentTime) mus.next = ctx.currentTime + 0.05;
    var s16 = 60 / mus.T.bpm / 4;
    var n = 0;
    while (mus.next < ctx.currentTime + 0.22 && n++ < 12) {
      try {
        step(mus, mus.next);
      } catch (e) {
        /* egal */
      }
      mus.next += s16;
      mus.i++;
    }
  }
  A.music = function (name, level) {
    if (!name || !opts.music) {
      if (mus) {
        clearInterval(mus.timer);
        mus = null;
        if (ctx && musicBus) {
          musicBus.gain.cancelScheduledValues(ctx.currentTime);
          musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
        }
      }
      return;
    }
    if (!TRACKS[name]) return;
    if (mus && mus.name === name) {
      if (level !== undefined) mus.level = level;
      return;
    }
    if (mus) clearInterval(mus.timer);
    mus = { name: name, T: TRACKS[name], i: 0, next: 0, level: level === undefined ? 2 : level, timer: null };
    ready();
    if (ctx && musicBus) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(0.34, ctx.currentTime, 0.2);
    }
    mus.timer = setInterval(pump, 60);
    pump();
  };
  A.level = function (n) {
    if (mus) mus.level = n;
  };
  A.playing = function () {
    return mus ? mus.name : null;
  };
  // Musik kurz leiser (z. B. bei der Ultimate-Szene)
  A.duck = function (amount, sec) {
    if (!ctx || !musicBus || !mus) return;
    var t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setTargetAtTime(0.34 * amount, t, 0.05);
    musicBus.gain.setTargetAtTime(0.34, t + (sec || 1), 0.3);
  };
  // ------------------------------------------------------------------
  // Erzähler-Stimme (Sprachausgabe des Geräts, nur Deutsch, sonst still)
  // ------------------------------------------------------------------
  var synth = root.speechSynthesis || null;
  var voiceDe = null;
  function findVoice() {
    if (!synth || !synth.getVoices) return null;
    var best = null;
    var pts = -1;
    (synth.getVoices() || []).forEach(function (v) {
      if (!/^de/i.test(v.lang || "")) return;
      var p = (v.localService ? 2 : 0) + (/anna|petra|markus|katja|conrad|google/i.test(v.name) ? 2 : 0) + (/premium|enhanced|natural/i.test(v.name) ? 3 : 0) + (/^de.DE/i.test(v.lang) ? 1 : 0);
      if (p > pts) {
        pts = p;
        best = v;
      }
    });
    return best;
  }
  try {
    if (synth) {
      voiceDe = findVoice();
      if (synth.addEventListener) synth.addEventListener("voiceschanged", function () {
        voiceDe = findVoice();
      });
    }
  } catch (e) {
    synth = null;
  }
  // Murmel-Stimme: kurze weiche Silben passend zum Text, für jede Figur eine eigene Tonhöhe
  var VOW = { a: [820, 1250], e: [470, 1950], i: [320, 2250], o: [480, 860], u: [340, 720] };
  var mur = null;
  function murmel(text, o) {
    if (!ctx || ctx.state !== "running" || !sfxBus) return false;
    if (mur) mur.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    var clean = String(text).replace(/<[^>]*>/g, "").replace(/&[a-z]+;/g, " ").toLowerCase().replace(/ä/g, "e").replace(/ö/g, "o").replace(/ü/g, "u");
    var out = (mur = ctx.createGain());
    out.gain.value = 0.17;
    var soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 2600;
    out.connect(soft);
    soft.connect(sfxBus);
    var base = 178 * Math.pow(o.pitch || 1, 1.5);
    var step = 0.118 / (o.rate || 1);
    var t = ctx.currentTime + 0.04;
    var end = t + 4.2;
    var osc = ctx.createOscillator();
    osc.type = "sawtooth";
    var env = ctx.createGain();
    env.gain.value = 0;
    var f1 = ctx.createBiquadFilter();
    var f2 = ctx.createBiquadFilter();
    f1.type = f2.type = "bandpass";
    f1.Q.value = 5;
    f2.Q.value = 7;
    var g2 = ctx.createGain();
    g2.gain.value = 0.5;
    osc.connect(env);
    env.connect(f1);
    env.connect(f2);
    f1.connect(out);
    f2.connect(g2);
    g2.connect(out);
    osc.frequency.setValueAtTime(base, t);
    (clean.match(/[^.!?…:,]+[.!?…:,]*/g) || []).forEach(function (part) {
      var syl = part.match(/[^aeiou]*[aeiou]+/g) || [];
      var ask = /\?/.test(part);
      var loud = /!/.test(part);
      syl.forEach(function (sy, i) {
        if (t > end) return;
        var v = VOW[sy.charAt(sy.length - 1)] || VOW.a;
        var k = syl.length > 1 ? i / (syl.length - 1) : 0;
        // Satzmelodie: beginnt höher, fällt ab; Fragen gehen am Ende hoch
        var p = base * (1.12 - 0.2 * k + (ask && k > 0.7 ? 0.42 * (k - 0.5) : 0) + Math.sin(i * 2.4 + sy.length) * 0.07 + (loud ? 0.06 : 0));
        var d = step * (0.85 + Math.min(sy.length, 5) * 0.07 + (i === syl.length - 1 ? 0.5 : 0));
        osc.frequency.linearRampToValueAtTime(p, t + d * 0.3);
        f1.frequency.setTargetAtTime(v[0], t, 0.018);
        f2.frequency.setTargetAtTime(v[1], t, 0.018);
        env.gain.setTargetAtTime(i % 3 === 0 ? 1 : 0.76, t, 0.012);
        env.gain.setTargetAtTime(0.04, t + d * 0.6, 0.02);
        t += d;
      });
      env.gain.setTargetAtTime(0, t, 0.02);
      t += 0.16;
    });
    osc.start();
    osc.stop(t + 0.2);
    osc.onended = function () {
      soft.disconnect();
      if (mur === out) mur = null;
    };
    A.duck(0.7, Math.min(5, t - ctx.currentTime));
    return true;
  }
  /** Figur spricht; o = { pitch, rate }. Gibt true zurück, wenn etwas zu hören ist. */
  A.say = function (text, o) {
    if (!opts.voice || !soundOn()) return false;
    o = o || {};
    try {
      if (opts.voice !== 2) return murmel(text, o);
      if (!synth) return false;
      if (!voiceDe) voiceDe = findVoice();
      if (!voiceDe) return false;
      synth.cancel();
      var u = new root.SpeechSynthesisUtterance(String(text).replace(/<[^>]*>/g, "").replace(/&amp;/g, "und"));
      u.voice = voiceDe;
      u.lang = voiceDe.lang;
      // normale Höhe und Geschwindigkeit: verstellt klingt jede Gerätestimme blechern
      u.rate = 1.02;
      u.pitch = 1;
      u.volume = 1;
      synth.speak(u);
      A.duck(0.45, 1 + text.length / 15);
      return true;
    } catch (e) {
      return false;
    }
  };
  A.hush = function () {
    try {
      if (mur && ctx) mur.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      if (synth && (synth.speaking || synth.pending)) synth.cancel();
    } catch (e) {
      /* egal */
    }
  };
  A.hasVoice = function () {
    return !!(synth && (voiceDe || (voiceDe = findVoice())));
  };

  if (root.document) {
    root.document.addEventListener("visibilitychange", function () {
      if (root.document.hidden) A.hush();
      if (root.document.hidden && ctx && musicBus) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      else if (mus && ctx && musicBus) musicBus.gain.setTargetAtTime(0.34, ctx.currentTime, 0.2);
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
