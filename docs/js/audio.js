/*
  audio.js - Musik und wuchtige Geräusche (alles live erzeugt, keine Dateien)
  ==========================================================================
  * A.sfx(name)            Geräusche mit Rauschen, Bass und Filterfahrten
  * A.music(track, level)  Musik: "film" (Intro), "battle" (Arena), "win", null = aus
  * A.level(n)             Stärke der Musik (0 ruhig ... 3 volles Orchester)
  * Umgebung               Wind, Tiere, Wasser, Schritte: läuft von selbst (unten)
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
  var opts = { music: true, wmusic: true, cuts: 2, film: 0, lock: true, voice: 1, amb: 2 };
  try {
    var raw = JSON.parse(root.localStorage.getItem(OPT_KEY) || "{}");
    if (raw && typeof raw === "object") {
      if (raw.music === false) opts.music = false;
      if (raw.wmusic === false) opts.wmusic = false;
      if (raw.film) opts.film = Math.min(3, Math.max(1, +raw.film || 1)); // 3 = kennt auch die Abenteuer-Kapitel
      // 0 = aus, 1 = Figuren murmeln, 2 = Gerät liest vor
      if (raw.voice === false || raw.voice === 0) opts.voice = 0;
      else if (raw.voice === 2) opts.voice = 2;
      if (raw.lock === false) opts.lock = false;
      if (raw.amb === 0 || raw.amb === 1) opts.amb = raw.amb; // Umgebung: 0 aus, 1 leise, 2 an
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

  // Ton erst nach dem ersten Tippen oder Tastendruck
  var tapped = !root.document;
  if (root.document)
    ["pointerdown", "keydown", "touchend"].forEach(function (n) {
      root.document.addEventListener(n, function () {
        tapped = true;
      }, { capture: true, passive: true });
    });
  function ready() {
    if (!ctx) {
      if (!tapped) return false;
      ctx = IM.UI && IM.UI.ensureAudio ? IM.UI.ensureAudio() : null;
      if (!ctx) return false;
      try {
        // iPad/iPhone: Stumm-Schalter gilt auch für das Spiel, eigene Musik läuft weiter
        if (root.navigator.audioSession) root.navigator.audioSession.type = "ambient";
      } catch (e) {
        /* egal */
      }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(comp);
      musicBus = ctx.createGain();
      musicBus.gain.value = 1;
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
    // Spitzhacke: Fels, Erde, Erz, Block bricht, Erz im Rucksack
    hack: function (b, t) {
      var k = 0.92 + Math.random() * 0.16;
      noise(b, t, "bandpass", 2600 * k, 900, 0.05, 0.5, 0.001, 1.2);
      tone(b, t, "triangle", 620 * k, 240, 0.07, 0.32, 0.001);
      tone(b, t, "sine", 150 * k, 70, 0.09, 0.5, 0.001);
    },
    hackErde: function (b, t) {
      var k = 0.9 + Math.random() * 0.2;
      noise(b, t, "lowpass", 1500 * k, 260, 0.1, 0.62, 0.002);
      tone(b, t, "sine", 120 * k, 52, 0.11, 0.6, 0.001);
    },
    hackErz: function (b, t) {
      var k = 0.94 + Math.random() * 0.12;
      SFX.hack(b, t);
      tone(b, t, "sine", 2350 * k, 0, 0.22, 0.09, 0.001);
      tone(b, t, "sine", 3710 * k, 0, 0.14, 0.05, 0.001);
    },
    bricht: function (b, t) {
      noise(b, t, "lowpass", 3400, 220, 0.22, 0.75, 0.001);
      tone(b, t, "sine", 170, 44, 0.18, 0.75, 0.001);
      for (var i = 0; i < 4; i++) noise(b, t + 0.05 + i * 0.045 + Math.random() * 0.02, "bandpass", 1100 + Math.random() * 1600, 700, 0.045, 0.24, 0.001, 1.6);
    },
    pling: function (b, t) {
      var k = 1 + Math.floor(Math.random() * 3) * 0.122;
      tone(b, t, "triangle", 988 * k, 0, 0.09, 0.16, 0.002);
      tone(b, t + 0.06, "triangle", 1480 * k, 0, 0.2, 0.15, 0.002);
    },
    // Schlittenglocken, Glockenschlag, Schnee, Plopp
    schellen: function (b, t) {
      for (var i = 0; i < 4; i++)
        [4200, 5300, 6700].forEach(function (f) {
          tone(b, t + i * 0.22, "sine", f + Math.random() * 120, 0, 0.13, i % 2 ? 0.028 : 0.05);
        });
      for (var k = 0; k < 4; k++) noise(b, t + k * 0.22, "highpass", 7000, 6000, 0.07, 0.07);
    },
    glocken: function (b, t) {
      [[0, 1319], [0.16, 1047], [0.32, 1175], [0.5, 784], [0.86, 1047]].forEach(function (q) {
        tone(b, t + q[0], "sine", q[1], 0, 1.1, 0.12);
        tone(b, t + q[0], "sine", q[1] * 2.76, 0, 0.5, 0.035);
      });
    },
    schnee: function (b, t) {
      noise(b, t, "lowpass", 2400, 500, 0.16, 0.5, 0.002);
      noise(b, t + 0.03, "bandpass", 3600, 1800, 0.1, 0.16);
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
  SFX.quak = function (b, t) {
    // zwei kurze, näselnde Töne, die nach unten kippen
    [0, 0.17].forEach(function (d, i) {
      tone(b, t + d, "sawtooth", 560 - i * 60, 330 - i * 40, 0.13, 0.13, 0.012, 1700);
      tone(b, t + d, "square", 840 - i * 90, 500 - i * 60, 0.1, 0.035, 0.012, 2300);
    });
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
  // langer Donner aus der Ferne
  SFX.donner = function (b, t) {
    noise(b, t, "lowpass", 900, 90, 1.1, 1.2, 0.05);
    noise(b, t + 0.5, "lowpass", 420, 60, 1.6, 1.3, 0.35);
    noise(b, t + 1.5, "lowpass", 260, 50, 1.6, 0.9, 0.5);
    tone(b, t, "sine", 62, 30, 1.6, 0.5, 0.08);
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
  TRACKS.battle.chords = [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]];
  TRACKS.battle.lead = [12, 12, 15, 12, 17, 15, 12, 10, 12, 12, 15, 19, 18, 17, 15, 10, 12, 15, 20, 19, 15, 12, 8, 12, 14, 17, 22, 17, 14, 10, 14, 17, 24, null, 22, 19, null, 15, 17, 19, 20, 17, 12, 17, 20, 24, 20, 17, 19, 15, 12, 15, 20, 19, 15, 12, 14, 19, 23, 19, 14, 11, 14, 19];
  // freie Kämpfe in der Welt und Bosse in den Gebieten
  TRACKS.brawl = { world: 1, bpm: 138, root: 110, chords: [[0, 3, 7], [5, 9, 12], [0, 3, 7], [-2, 2, 5]], lead: [12, null, 15, 17, null, 19, 17, 15, 17, null, 21, 17, null, 14, 12, null, 12, null, 15, 19, null, 22, 19, 17, 17, 14, null, 10, 14, null, 10, null] };
  TRACKS.boss = { world: 1, bpm: 126, root: 82.4, chords: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [0, 3, 7], [-4, 0, 3], [-4, 0, 3], [1, 5, 8], [-5, -1, 2]], lead: [12, null, null, 12, 15, null, 13, null, 12, null, 7, null, null, null, 10, 11, 13, null, null, 17, 20, null, 17, null, 15, null, 12, null, null, null, null, null, 20, null, null, 19, 15, null, 12, null, 15, null, 20, null, 19, null, 15, null, 17, null, 13, null, 8, null, 13, null, 14, null, 19, null, 23, null, null, null] };
  // Ruhige Musik zum Erkunden, für jede Gegend eine eigene Melodie.
  // Teil = [8 Akkorde, Melodie: 8 Takte mit 8 Achteln, "." = Pause]. Nach dem Lied
  // ist ein paar Takte Stille, dann hört man nur die Umgebung.
  function calm(bpm, root, voice, parts) {
    return {
      soft: 1,
      bpm: bpm,
      root: root,
      voice: voice,
      parts: parts.map(function (p) {
        return {
          ch: p[0],
          tune: p[1].replace(/\s/g, "").split("").map(function (c) {
            return c === "." ? null : parseInt(c, 36);
          }),
        };
      }),
    };
  }
  var C1 = [0, 4, 7, 11], C5 = [-5, -1, 2, 7], C4 = [-7, -3, 0, 4], C6 = [-3, 0, 4, 7], C2 = [2, 5, 9, 12], C3 = [4, 7, 11, 14];
  var M1 = [0, 3, 7, 10], M6 = [-4, 0, 3, 7], M3 = [3, 7, 10, 14], M7 = [-2, 2, 5, 9], M4 = [-7, -4, 0, 3], MD = [-7, -3, 0, 2], M5 = [-5, -2, 2, 5];
  TRACKS.day = calm(84, 130.8, "harfe", [
    [[C1, C6, C4, C5, C1, C3, C4, C5], "4...7.c. b.9.7... 9...7.5. 7.....2. 4...7.c. e.c.b... c.9.5.7. 7......."],
    [[C4, C1, C2, C1, C4, C1, C2, C5], "0.5.9... 7.5.4... 2.5.9... 7.....4. 5.9.c... b.7.4... 5.4.2... 2...7..."],
    [[C6, C4, C1, C5, C6, C4, C5, C1], "9.c.e.c. 9...5... 7.9.c.9. 7...2... 9.c.g.e. c...9... 7.9.b.e. c......."],
  ]);
  TRACKS.night = calm(62, 123.5, "glocke", [
    [[M1, M6, M3, M7, M1, M6, M3, M7], "7.....a. c...7... e...c... 9.....5. 7.....c. f...c... a...7... 5......."],
    [[M1, M4, M6, M5, M1, M4, M6, M5], "f.e.c... c...8... 7.8.c... a....... f.e.c... h...f... c...8.7. 7......."],
  ]);
  TRACKS.wald = calm(72, 146.8, "floete", [
    [[M1, MD, M1, M7, M3, MD, M1, M1], "0.3.5.7. 9...7... a.7.5.3. 5....... 7.a.c... 9...5... 3.5.2... 0......."],
    [[M1, M7, M3, M1, M3, MD, M7, M1], "c...a.7. 9.7.5... 7.5.3.2. 0...2... 3...7... 9...c... a.9.7.5. 7......."],
  ]);
  TRACKS.kueste = calm(94, 146.8, "marimba", [
    [[C1, C5, C4, C1, C6, C4, C5, C1], "4.77.9.7 b...7... 9.9c.9.5 7....... c.cg.c.9 9...5... 7.b.e.b. c......."],
    [[C1, C5, C4, C1, C6, C4, C5, C1], "0.4.7.4. 2.7.b.7. 5.9.c.9. 7...4... 9.c.g... e.c.9... b.9.7.2. 0......."],
  ]);
  TRACKS.frost = calm(66, 138.6, "glocke", [
    [[M1, M6, M3, M5, M1, M6, M3, M5], "c...f.e. c...7... e...a... a...e... f...j... f...c... e.c.a... 7......."],
    [[M1, M6, M3, M3, M1, M6, M3, M5], "0.7.e.f. 3.7.c.f. 7.a.e.j. e...a... f.e.7... c.7.3... a.7.3... 2......."],
  ]);
  TRACKS.tal = calm(92, 130.8, "harfe", [
    [[M1, M7, M6, M5, M1, M3, M4, [-5, -1, 2, 7]], "0..7..7. 5.3.2... 3..c..a. 7....... 0..7..c. a.7.3... 8.7.5.3. 2...b..."],
    [[M1, M7, M6, M5, M3, M7, M6, [-5, -1, 2, 7]], "7.7.a.c. e...a... c.a.8.7. 7...2... 3.5.7... a...5... 8...c... b...7..."],
  ]);
  TRACKS.tal.trommel = 1;
  TRACKS.vulkan = calm(104, 110, "marimba", [
    [[M1, M1, M7, M7, M6, M6, M5, M5], "c.cf.c.a c..7.... a.af.a.7 a..5.... 8.8c.8.7 c..a.... 7.7a.7.5 7......."],
    [[M1, M3, M4, M5, M1, M3, M4, M5], "0.3.7.a. c...7... 5.8.c.f. e...b... 0.3.7.c. f...c... 8.c.a.8. 7......."],
  ]);
  TRACKS.vulkan.trommel = 1;
  TRACKS.mine = calm(58, 98, "glocke", [[[M1, M1, M6, M6, M4, M4, M1, M1], "c....... ......a. 7....... ........ f....... ....c... 7....... ........"]]);

  function voice(b, t, v, f, dur, vol) {
    if (v === "floete") {
      tone(b, t, "triangle", f, f, dur * 1.1, vol * 0.9, 0.07, 2200);
      tone(b, t + 0.02, "sine", f * 1.004, f, dur, vol * 0.5, 0.12);
    } else if (v === "glocke") {
      tone(b, t, "sine", f, f, dur * 1.8, vol * 0.8, 0.006);
      tone(b, t, "sine", f * 2.76, f * 2.76, 0.5, vol * 0.16, 0.003);
    } else if (v === "marimba") {
      tone(b, t, "sine", f, f, 0.5, vol * 1.15, 0.004);
      tone(b, t, "sine", f * 3.93, f * 3.93, 0.09, vol * 0.3, 0.002);
    } else {
      tone(b, t, "triangle", f, f, dur * 1.2, vol, 0.005, 1900);
      tone(b, t, "sine", f * 2, f * 2, dur * 0.5, vol * 0.25, 0.004);
    }
  }
  // Form: A, A (voller), B, dann 6 Takte Stille; jede Runde beginnt mit einem anderen Teil
  function softStep(m, t) {
    var T = m.T;
    var bar = Math.floor(m.i / 16);
    var round = Math.floor(bar / 30);
    var at = bar % 30;
    if (at >= 24) return;
    var part = T.parts[(round + m.seed + (at >= 16 ? 1 : 0)) % T.parts.length];
    var full = at >= 8;
    var i = m.i % 16;
    var ch = part.ch[at % 8];
    var b = m.out;
    var s16 = 60 / T.bpm / 4;
    if (i === 0) {
      ch.forEach(function (n) {
        tone(b, t, "triangle", hz(T.root, n), 0, s16 * 17, 0.07, s16 * 4, 900);
      });
      tone(b, t, "sine", hz(T.root / 2, ch[0]), 0, s16 * 13, 0.15, 0.05);
    }
    if (i === 8 && full) tone(b, t, "sine", hz(T.root / 2, ch[2] - 12 < -10 ? ch[2] : ch[2] - 12), 0, s16 * 7, 0.08, 0.05);
    if (T.trommel && full && (i === 0 || i === 6 || i === 8)) tone(b, t, "sine", i === 8 ? 118 : 92, 55, 0.2, i === 0 ? 0.26 : 0.15, 0.004);
    if (i % 2) return;
    var n2 = part.tune[(at % 8) * 8 + i / 2];
    if (n2 !== null) {
      voice(b, t, T.voice, hz(T.root * 2, n2), s16 * 5, 0.12);
      voice(b, t + s16 * 3, T.voice, hz(T.root * 2, n2), s16 * 4, 0.03);
    } else if (full && Math.random() < 0.4) {
      // Begleitung füllt die Pausen
      tone(b, t, "sine", hz(T.root * 2, ch[(i / 2) % ch.length]), 0, s16 * 4, 0.04, 0.006);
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
  // Melodie: James Lord Pierpont, 1857 (gemeinfrei)
  TRACKS.party6 = song({ Name: "Jingle Bells", Icon: "🔔", bpm: 104, root: 130.8, chords: [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], kick: "x.......x.......", clap: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "x...o...x...o...", stab: "..x...x...x...x.", wave: "triangle", pluck: 1, lead: "g.g.g...g.g.g... g.j.c..eg....... h.h.h..hh.g.g.gg g.e.e.g.e...j..." });
  A.PARTY = ["party0", "party1", "party2", "party3", "party4", "party5", "party6"].map(function (id) {
    return { Id: id, T: TRACKS[id] };
  });
  function partyStep(m, t) {
    var T = m.T;
    var i = m.i % 16;
    var ch = T.chords[Math.floor(m.i / 16) % T.chords.length];
    var b = m.out;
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
    if (mus.out) mus.out.gain.setTargetAtTime(0.4 * v, ctx.currentTime, 0.12);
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
  /** von der Welt jede Sekunde gerufen: name = "day" / "night" / null; Gebiet, Mine und Kampf gehen vor */
  var lastWorld = null;
  A.worldMusic = function (name) {
    lastWorld = name;
    if (mus && !mus.T.soft && !mus.T.world) return;
    if (!name || !opts.music || !opts.wmusic) {
      if (mus) A.music(null);
      return;
    }
    if (!ready()) return;
    var fight = ctx.currentTime < dan.until;
    if (fight) name = dan.kind;
    else if (S.under > 0.6) name = "mine";
    else if (S.zone && TRACKS[S.zone] && TRACKS[S.zone].soft) name = S.zone;
    if (mus && mus.name === name) return;
    A.music(name, fight ? 2 : 0, fight ? 0.35 : 1.6);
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
    var b = m.out;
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
        if (n2 !== null) tone(b, t, L >= 3 ? "square" : "triangle", hz(T.root * 2, n2), 0, s16 * 1.9, L >= 3 ? 0.045 : 0.085, 0.006, 3400);
      }
    }
    if (L >= 3) tone(b, t, "triangle", hz(T.root * 4, ch[i % 3]), 0, s16 * 0.8, 0.03);
  }
  function pump() {
    if (!mus) return;
    if (!ready() || !soundOn()) return;
    if (!mus.out) {
      // eigener Ausgang: so gehen zwei Stücke weich ineinander über
      mus.out = ctx.createGain();
      mus.out.gain.value = 0;
      mus.out.gain.setTargetAtTime(mus.vol === undefined ? 0.34 : 0.4 * mus.vol, ctx.currentTime, mus.fade);
      mus.out.connect(musicBus);
    }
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
  function stopMus(fade) {
    if (!mus) return;
    clearInterval(mus.timer);
    var o = mus.out;
    mus = null;
    if (!o) return;
    o.gain.cancelScheduledValues(ctx.currentTime);
    o.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(function () {
      o.disconnect();
    }, 1000 + fade * 6000);
  }
  /** fade = Dauer der Überblendung in Sekunden (ungefähr ein Drittel) */
  A.music = function (name, level, fade) {
    if (!name || !opts.music) {
      stopMus(fade || 0.25);
      return;
    }
    if (!TRACKS[name]) return;
    if (mus && mus.name === name) {
      if (level !== undefined) mus.level = level;
      return;
    }
    stopMus(fade ? Math.min(fade, 0.9) : 0.25);
    mus = { name: name, T: TRACKS[name], i: 0, next: 0, level: level === undefined ? 2 : level, timer: null, out: null, fade: fade || 0.2, seed: Math.floor(Math.random() * 3) };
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
    musicBus.gain.setTargetAtTime(amount, t, 0.05);
    musicBus.gain.setTargetAtTime(1, t + (sec || 1), 0.3);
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

  // ==================================================================
  // Umgebung: Wind, Vögel, Wasser, Wetter, Schritte
  // ==================================================================
  // Wenige Dauer-Rauschen ("Betten") laufen nur, solange man sie hört. Dazu
  // kommen kurze Einzeltöne (Vogel, Tropfen, Schritt), die sich selbst abbauen.
  // Alle 0,2 s schaut ambTick, wo man ist und welches Wetter herrscht.
  var ambBus = null;
  var ambTone = null; // unter der Erde klingt alles dumpfer
  var bedBuf = null;
  var hall = null; // { in, on } Nachhall
  var sky = { rain: 0, wind: 0 }; // von sky3d.js gemeldet
  var beds = {};
  var trash = []; // laufende Einzeltöne: { g, t }
  var places = []; // feste Klang-Orte: { k, x, z, v }
  var MAX_SHOTS = 14;
  var AMB = {};

  A.ambient = function (name, level) {
    sky[name] = Math.max(0, Math.min(1, level || 0));
  };
  /** Ort, den man beim Näherkommen hört: "bach", "brunnen", "see", "meer", "feuer", "wind" (Weltkoordinaten) */
  A.place = function (k, x, z, v) {
    places.push({ k: k, x: x, z: z, v: v || 1 });
  };
  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  function rnd(a, b) {
    return a + Math.random() * (b - a);
  }
  function ambReady() {
    if (!opts.amb || !soundOn() || !ctx || !ready()) return false;
    if (!ambBus) {
      ambBus = ctx.createGain();
      ambBus.gain.value = 0;
      ambTone = ctx.createBiquadFilter();
      ambTone.type = "lowpass";
      ambTone.frequency.value = 16000;
      ambBus.connect(ambTone);
      ambTone.connect(master);
      // 4 s weiches Rauschen, Ende und Anfang überblendet (keine hörbare Naht)
      var sr = ctx.sampleRate;
      var n = Math.floor(sr * 4);
      var x = Math.floor(sr * 0.25);
      var tmp = new Float32Array(n + x);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < n + x; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        tmp[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
      }
      bedBuf = ctx.createBuffer(1, n, sr);
      var d = bedBuf.getChannelData(0);
      for (i = 0; i < n; i++) d[i] = i < x ? tmp[i] * Math.sqrt(i / x) + tmp[n + i] * Math.sqrt(1 - i / x) : tmp[i];
    }
    return true;
  }
  function panner() {
    return ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  }
  // Nachhall für Höhle und Wald (ein einziger, abgekoppelt wenn unbenutzt)
  function hallOn(v) {
    if (!hall) {
      if (!(v > 0)) return;
      var n = Math.floor(ctx.sampleRate * 1.3);
      var ir = ctx.createBuffer(2, n, ctx.sampleRate);
      for (var c = 0; c < 2; c++) {
        var d = ir.getChannelData(c);
        var lp = 0;
        for (var i = 0; i < n; i++) {
          var k = i / n;
          lp += ((Math.random() * 2 - 1) * Math.pow(1 - k, 3.2) - lp) * (0.75 - 0.6 * k);
          d[i] = lp;
        }
      }
      hall = { con: ctx.createConvolver(), out: ctx.createGain(), sfx: ctx.createGain(), on: false, v: -1 };
      hall.con.buffer = ir;
      hall.out.gain.value = 0.9;
      hall.sfx.gain.value = 0;
      hall.sfx.connect(hall.con);
      hall.con.connect(hall.out);
    }
    if (v > 0 && !hall.on) {
      hall.on = true;
      hall.out.connect(master);
      sfxBus.connect(hall.sfx);
    }
    var now = ctx.currentTime;
    if (v > 0) {
      hall.end = now + 2;
      hall.out.gain.setTargetAtTime(v > 0.5 ? 0.9 : 0.3, now, 0.3);
    } else if (hall.on && now > hall.end) {
      hall.on = false;
      hall.out.disconnect();
      sfxBus.disconnect(hall.sfx);
    }
    if (hall.v !== v) hall.sfx.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.3);
    hall.v = v;
  }

  // ---- Betten ----
  // [Filter 1, Frequenz, Q, Filter 2, Frequenz, Q, Lautstärke]
  var BEDS = {
    wind: ["lowpass", 420, 0.9, "highpass", 70, 0.5, 0.42],
    pfeif: ["bandpass", 900, 7, null, 0, 0, 0.5],
    laub: ["highpass", 1700, 0.4, "lowpass", 6500, 0.4, 0.3],
    regen: ["bandpass", 2600, 0.3, "highpass", 500, 0.4, 0.34],
    bach: ["bandpass", 1150, 0.6, "lowpass", 4200, 0.5, 0.42],
    brunnen: ["bandpass", 2100, 0.5, "highpass", 600, 0.5, 0.34],
    see: ["lowpass", 520, 0.7, "highpass", 130, 0.5, 0.3],
    meer: ["lowpass", 1100, 0.4, "highpass", 90, 0.4, 0.5],
    gischt: ["highpass", 2600, 0.4, "lowpass", 9000, 0.4, 0.26],
    feuer: ["bandpass", 420, 0.6, null, 0, 0, 0.3],
    tief: ["lowpass", 130, 1.1, null, 0, 0, 0.26],
    menge: ["bandpass", 620, 0.8, "lowpass", 2400, 0.5, 0.42],
  };
  /** Bett auf Lautstärke v (0..1) bringen; pan -1..1, f = Faktor für die Filterfrequenz */
  function bed(k, v, pan, f, tc) {
    var a = beds[k];
    var t = ctx.currentTime;
    var B = BEDS[k];
    if (!a) {
      if (!(v > 0.01)) return;
      a = beds[k] = { s: ctx.createBufferSource(), f: ctx.createBiquadFilter(), g: ctx.createGain(), p: panner(), v: 0, off: 0 };
      a.s.buffer = bedBuf;
      a.s.loop = true;
      a.s.playbackRate.value = rnd(0.94, 1.06);
      a.f.type = B[0];
      a.f.frequency.value = B[1];
      a.f.Q.value = B[2];
      a.g.gain.value = 0;
      a.s.connect(a.f);
      var n = a.f;
      if (B[3]) {
        var h = ctx.createBiquadFilter();
        h.type = B[3];
        h.frequency.value = B[4];
        h.Q.value = B[5];
        n.connect(h);
        n = h;
      }
      n.connect(a.g);
      if (a.p) {
        a.g.connect(a.p);
        a.p.connect(ambBus);
      } else a.g.connect(ambBus);
      a.s.start(t, Math.random() * 3);
    }
    if (!(v > 0.01)) {
      if (a.v) a.g.gain.setTargetAtTime(0, t, 0.5);
      a.v = 0;
      // 3 s still: ganz abbauen
      if (!a.off) a.off = t + 3;
      else if (t > a.off) {
        a.s.stop();
        (a.p || a.g).disconnect();
        delete beds[k];
      }
      return;
    }
    a.off = 0;
    if (Math.abs(v - a.v) > 0.008) {
      a.v = v;
      a.g.gain.setTargetAtTime(v * B[6], t, tc || 0.5);
    }
    if (f) a.f.frequency.setTargetAtTime(B[1] * f, t, 0.5);
    if (a.p) a.p.pan.setTargetAtTime(pan || 0, t, 0.25);
  }

  // ---- Einzeltöne ----
  /** Ton k an der Stelle (dx, dz) neben dem Spieler; wet = Anteil Nachhall */
  function shot(k, vol, dx, dz, wet, arg) {
    if (trash.length >= MAX_SHOTS || !AMB[k] || !(vol > 0.004)) return;
    var t = ctx.currentTime + 0.005;
    var g = ctx.createGain();
    var d = Math.sqrt(dx * dx + dz * dz);
    g.gain.value = vol / (1 + (d * d) / 1600);
    var p = d > 0.5 ? panner() : null;
    if (p) {
      p.pan.value = panOf(dx, dz, d);
      g.connect(p);
    }
    (p || g).connect(ambBus);
    if (wet && hall && hall.on) (p || g).connect(hall.con);
    var dur = AMB[k](g, t, arg) || 1;
    trash.push({ g: p || g, t: t + dur + 0.2 });
  }
  function panOf(dx, dz, d) {
    var y = S.yaw;
    return Math.max(-0.85, Math.min(0.85, ((dx * Math.cos(y) - dz * Math.sin(y)) / Math.max(d, 6)) * 0.85));
  }
  /** irgendwo rundherum */
  function around(k, vol, r0, r1, wet, arg) {
    var a = Math.random() * 6.283;
    var r = rnd(r0, r1);
    shot(k, vol, Math.sin(a) * r, Math.cos(a) * r, wet, arg);
  }
  // Pfeifstimme: ein einziger Oszillator für die ganze Strophe.
  // notes: [Start, f0, f1, Dauer, Lautstärke]
  function whistle(b, t, notes, type, cut) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || "sine";
    g.gain.setValueAtTime(0, t);
    var end = 0;
    notes.forEach(function (n) {
      var s = t + n[0];
      var a = Math.min(0.03, n[3] * 0.25);
      o.frequency.setValueAtTime(n[1], s);
      o.frequency.exponentialRampToValueAtTime(n[2], s + n[3]);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(n[4], s + a);
      g.gain.linearRampToValueAtTime(0, s + n[3]);
      end = n[0] + n[3];
    });
    var last = o;
    if (cut) {
      last = ctx.createBiquadFilter();
      last.type = "lowpass";
      last.frequency.value = cut;
      o.connect(last);
    }
    last.connect(g);
    g.connect(b);
    o.start(t);
    o.stop(t + end + 0.05);
    return end;
  }
  // Rauschstöße aus einer einzigen Quelle: [Start, Dauer, Lautstärke]
  function bursts(b, t, type, f, q, list, f2) {
    var s = ctx.createBufferSource();
    var fl = ctx.createBiquadFilter();
    var g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t);
    var end = 0;
    list.forEach(function (n) {
      var a = Math.min(n[3] || 0.004, n[1] * 0.5);
      g.gain.setValueAtTime(0.0001, t + n[0]);
      g.gain.linearRampToValueAtTime(n[2], t + n[0] + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n[0] + n[1]);
      end = Math.max(end, n[0] + n[1]);
    });
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + end);
    s.connect(fl);
    fl.connect(g);
    g.connect(b);
    s.start(t, Math.random());
    s.stop(t + end + 0.05);
    return end;
  }
  // Vögel
  AMB.amsel = function (b, t) {
    var n = [], s = 0, c = 4 + Math.floor(Math.random() * 3);
    for (var i = 0; i < c; i++) {
      var f = [1750, 1960, 2200, 2620, 2940][Math.floor(Math.random() * 5)];
      var d = rnd(0.1, 0.24);
      n.push([s, f, f * rnd(0.86, 1.16), d, 0.12]);
      s += d + rnd(0.02, 0.09);
    }
    for (i = 0; i < 5; i++) n.push([s + i * 0.05, rnd(4200, 5600), rnd(3600, 5000), 0.035, 0.035]);
    return whistle(b, t, n);
  };
  AMB.meise = function (b, t) {
    var n = [], f = rnd(0.94, 1.06);
    for (var i = 0; i < 4; i++) n.push([i * 0.3, 4700 * f, 4600 * f, 0.1, 0.07], [i * 0.3 + 0.13, 3500 * f, 3450 * f, 0.13, 0.08]);
    return whistle(b, t, n);
  };
  AMB.spatz = function (b, t) {
    var n = [], s = 0;
    for (var i = 0, c = 3 + Math.random() * 5; i < c; i++) {
      var f = rnd(3000, 3700);
      n.push([s, f * 1.25, f * 0.9, 0.06, 0.08]);
      s += rnd(0.12, 0.3);
    }
    return whistle(b, t, n, "triangle");
  };
  AMB.fink = function (b, t) {
    var n = [], s = 0;
    for (var i = 0; i < 11; i++) {
      var f = 4300 - i * 170;
      n.push([s, f, f * 0.8, 0.055, 0.04 + i * 0.005]);
      s += 0.115 - i * 0.004;
    }
    n.push([s, 2300, 3900, 0.09, 0.1], [s + 0.11, 3400, 2300, 0.14, 0.1]);
    return whistle(b, t, n);
  };
  AMB.taube = function (b, t) {
    var n = [], s = 0;
    for (var i = 0; i < 2; i++) {
      n.push([s, 430, 440, 0.2, 0.16], [s + 0.26, 470, 445, 0.5, 0.24], [s + 0.85, 430, 420, 0.3, 0.17], [s + 1.28, 435, 430, 0.16, 0.14], [s + 1.5, 430, 415, 0.2, 0.13]);
      s += 2.1;
    }
    return whistle(b, t, n, "triangle", 900);
  };
  AMB.kuckuck = function (b, t) {
    var n = [];
    for (var i = 0, c = 2 + Math.floor(Math.random() * 3); i < c; i++) n.push([i * 1.15, 668, 660, 0.17, 0.2], [i * 1.15 + 0.32, 530, 522, 0.28, 0.2]);
    return whistle(b, t, n);
  };
  AMB.specht = function (b, t) {
    var l = [], f = rnd(850, 1250);
    for (var i = 0, c = 11 + Math.random() * 7; i < c; i++) l.push([i * 0.052, 0.04, 0.9 * (1 - i / 24), 0.002]);
    bursts(b, t, "bandpass", f * 2.1, 5, l);
    return bursts(b, t, "bandpass", f, 6, l);
  };
  AMB.eule = function (b, t) {
    return whistle(b, t, [[0, 400, 385, 0.55, 0.26], [1.5, 380, 385, 0.13, 0.15], [1.75, 385, 390, 0.13, 0.18], [1.98, 390, 440, 0.16, 0.24], [2.14, 440, 375, 0.7, 0.26]], "triangle", 700);
  };
  AMB.moewe = function (b, t) {
    var n = [], s = 0, f = rnd(0.9, 1.12);
    for (var i = 0, c = 2 + Math.floor(Math.random() * 4); i < c; i++) {
      n.push([s, 1050 * f, 1550 * f, 0.07, 0.1], [s + 0.07, 1550 * f, 900 * f, rnd(0.16, 0.34), 0.1]);
      s += rnd(0.34, 0.5);
    }
    return whistle(b, t, n, "sawtooth", 3000);
  };
  AMB.falke = function (b, t) {
    return whistle(b, t, [[0, 2300, 2900, 0.12, 0.09], [0.12, 2900, 1900, 0.75, 0.09]], "sawtooth", 3600);
  };
  // Grillen, Frösche
  AMB.grille = function (b, t) {
    var n = [], f = rnd(3900, 4800);
    for (var i = 0, c = 3 + Math.random() * 5; i < c; i++) for (var j = 0; j < 3; j++) n.push([i * 0.42 + j * 0.045, f, f * 1.01, 0.034, 0.055]);
    return whistle(b, t, n);
  };
  AMB.frosch = function (b, t) {
    var n = [], f = rnd(170, 260);
    for (var i = 0; i < 2; i++) for (var j = 0; j < 7; j++) n.push([i * 0.45 + j * 0.03, f * 2, f * 2.3, 0.024, 0.16]);
    return whistle(b, t, n, "sawtooth", 1500);
  };
  // Höhle, Eis, Wasser, Feuer
  AMB.tropfen = function (b, t) {
    var f = rnd(700, 1500);
    var n = [[0, f, f * 1.9, 0.05, 0.3]];
    if (Math.random() < 0.4) n.push([0.13, f * 1.3, f * 2.2, 0.035, 0.12]);
    return whistle(b, t, n);
  };
  AMB.stein = function (b, t) {
    var l = [], s = 0;
    for (var i = 0; i < 5; i++) {
      l.push([s, 0.05, rnd(0.1, 0.35)]);
      s += rnd(0.06, 0.2);
    }
    return bursts(b, t, "bandpass", rnd(700, 1400), 3, l);
  };
  AMB.glitzer = function (b, t) {
    var n = [], s = 0, L = [2637, 3136, 3520, 3951, 4699, 5274];
    for (var i = 0; i < 4; i++) {
      var f = L[Math.floor(Math.random() * 6)];
      n.push([s, f, f, 0.32, 0.045]);
      s += rnd(0.33, 0.4);
    }
    return whistle(b, t, n);
  };
  AMB.eis = function (b, t) {
    bursts(b, t, "highpass", 3000, 1, [[0, 0.03, 0.3], [0.05, 0.02, 0.2], [0.11, 0.05, 0.25]]);
    return whistle(b, t, [[0, 1900, 260, 0.3, 0.1]]);
  };
  AMB.blubb = function (b, t) {
    var f = rnd(380, 900);
    return whistle(b, t, [[0, f, f * 1.7, 0.06, 0.12], [rnd(0.09, 0.2), f * 1.2, f * 2, 0.05, 0.08]]);
  };
  AMB.knister = function (b, t) {
    var l = [], s = 0;
    for (var i = 0; i < 6; i++) {
      l.push([s, 0.018, rnd(0.08, 0.4), 0.001]);
      s += rnd(0.02, 0.16);
    }
    return bursts(b, t, "highpass", rnd(1200, 2600), 1, l);
  };
  AMB.jubel = function (b, t) {
    return bursts(b, t, "bandpass", 800, 0.8, [[0, rnd(1.2, 2), 0.35, 0.5]], 1100);
  };
  // Schritte: a = { v Stärke, r rechter Fuß }
  AMB.gras = function (b, t, a) {
    bursts(b, t, "lowpass", 300, 0.8, [[0, 0.07, 0.5 * a.v]]);
    return bursts(b, t, "bandpass", rnd(2300, 3400), 0.7, [[0.005, 0.09, 0.2 * a.v, 0.02], [0.07, 0.07, 0.1 * a.v, 0.02]]);
  };
  AMB.erde = function (b, t, a) {
    bursts(b, t, "lowpass", 260, 1, [[0, 0.08, 0.8 * a.v]]);
    return bursts(b, t, "bandpass", rnd(900, 1500), 0.8, [[0.004, 0.06, 0.22 * a.v], [0.05, 0.05, 0.12 * a.v]]);
  };
  AMB.stein_ = function (b, t, a) {
    bursts(b, t, "bandpass", rnd(1500, 2100), 1.6, [[0, 0.035, 0.6 * a.v, 0.002], [0.055, 0.03, 0.22 * a.v, 0.002]]);
    return whistle(b, t, [[0, rnd(190, 230), 95, 0.06, 0.32 * a.v]]);
  };
  AMB.holz = function (b, t, a) {
    var f = rnd(150, 195);
    bursts(b, t, "bandpass", rnd(650, 850), 2.5, [[0, 0.05, 0.55 * a.v, 0.002]]);
    return whistle(b, t, [[0, f * 1.4, f, 0.1, 0.4 * a.v]], "triangle");
  };
  AMB.schnee = function (b, t, a) {
    var l = [];
    for (var i = 0; i < 7; i++) l.push([i * 0.02 + rnd(0, 0.008), 0.022, rnd(0.18, 0.4) * a.v, 0.003]);
    bursts(b, t, "lowpass", 420, 0.8, [[0, 0.12, 0.35 * a.v, 0.02]]);
    return bursts(b, t, "bandpass", rnd(1500, 2100), 1.2, l);
  };
  AMB.sand = function (b, t, a) {
    return bursts(b, t, "bandpass", rnd(1000, 1500), 0.5, [[0, 0.15, 0.34 * a.v, 0.04]], 700);
  };
  AMB.wasser = function (b, t, a) {
    var f = rnd(420, 700);
    whistle(b, t, [[0.03, f, f * 1.8, 0.06, 0.14 * a.v], [0.11, f * 1.4, f * 2.4, 0.05, 0.09 * a.v]]);
    return bursts(b, t, "bandpass", rnd(900, 1500), 0.6, [[0, 0.2, 0.4 * a.v, 0.02]], 2400);
  };

  // ---- Wo bin ich? ----
  var S = { x: 0, y: 0, z: 0, yaw: 0, zone: "", under: 0, night: 0, gray: 0, on: false, fight: false };
  var X = null;
  var forced = ""; // Admin: Kulisse zum Anhören
  function look() {
    var W = IM.World;
    S.on = false;
    if (!W || !W.ok || !W.internals) return;
    X = X || W.internals();
    if (!X || !X.player) return;
    var P = X.player.p;
    var Z = IM.Zones && IM.Zones.cur;
    var o = (IM.Sky && IM.Sky.o) || {};
    S.on = !(IM.Cinema && IM.Cinema.active());
    S.fight = !!(IM.Fight && IM.Fight.active());
    S.x = P.x;
    S.y = P.y;
    S.z = P.z;
    S.yaw = X.cam.yaw;
    S.Z = Z || null;
    S.zone = forced || (Z ? Z.def.id : "");
    S.night = o.night || 0;
    S.gray = o.gray || 0;
    S.under = forced === "mine" ? 1 : Z || forced ? 0 : clamp01((-5 - P.y) / 10);
    S.menu = !!(IM.UI && (IM.UI.panel || (IM.UI.popupIsOpen && IM.UI.popupIsOpen())));
  }
  // Wasser im Gebiet suchen: Richtung und Nähe
  function zoneWater(Z) {
    var best = 0, sx = 0, sz = 0, p = { x: 0, z: 0 };
    for (var r = 5; r < 70; r *= 1.9) {
      for (var i = 0; i < 10; i++) {
        var a = i * 0.6283;
        p.x = S.x + Math.sin(a) * r;
        p.z = S.z + Math.cos(a) * r;
        if (Z.wet(p) > 0.15) {
          var v = 1 / (1 + (r * r) / 500);
          best = Math.max(best, v);
          sx += Math.sin(a) * v;
          sz += Math.cos(a) * v;
        }
      }
    }
    return [best, sx * 8, sz * 8];
  }
  function smooth(t) {
    var i = Math.floor(t), f = t - i;
    var h = function (n) {
      n = Math.sin(n * 127.1) * 43758.5453;
      return n - Math.floor(n);
    };
    f = f * f * (3 - 2 * f);
    return h(i) * (1 - f) + h(i + 1) * f;
  }
  // zufällige Rufe: [Ton, im Schnitt alle n Sekunden, Lautstärke, nah, fern, Nachhall]
  var CALLS = {
    tag: [["amsel", 13, 0.75, 14, 50], ["meise", 15, 0.6, 14, 45], ["spatz", 9, 0.5, 10, 40], ["fink", 19, 0.6, 16, 50], ["taube", 34, 0.4, 25, 55]],
    nacht: [["grille", 1.6, 0.42, 8, 40], ["eule", 55, 0.4, 35, 60]],
    wald: [["amsel", 10, 0.7, 14, 50, 1], ["fink", 13, 0.6, 14, 50, 1], ["meise", 13, 0.55, 14, 50, 1], ["specht", 19, 0.5, 25, 60, 1], ["kuckuck", 31, 0.45, 40, 65, 1], ["taube", 27, 0.4, 20, 55, 1]],
    waldnacht: [["eule", 17, 0.65, 22, 55, 1], ["grille", 2, 0.4, 8, 40], ["laubtier", 16, 0.4, 8, 25]],
    kueste: [["moewe", 6, 0.55, 16, 65], ["blubb", 9, 0.3, 6, 20]],
    kuestenacht: [["moewe", 45, 0.3, 40, 65], ["grille", 3, 0.3, 12, 40]],
    frost: [["glitzer", 7, 0.6, 6, 30, 1], ["eis", 15, 0.55, 20, 60, 1]],
    talnacht: [["grille", 1.7, 0.4, 8, 40], ["eule", 60, 0.35, 35, 60]],
    vulkan: [["lava", 3.2, 0.5, 6, 26], ["dino", 21, 0.5, 45, 65, 1], ["grille", 6, 0.25, 10, 40], ["taube", 24, 0.35, 20, 55, 1], ["stein", 17, 0.35, 20, 50]],
    vulkannacht: [["lava", 3.2, 0.5, 6, 26], ["dino", 34, 0.4, 50, 65, 1], ["grille", 1.8, 0.4, 8, 40]],
    mine: [["tropfen", 2.1, 0.55, 5, 35, 1], ["stein", 14, 0.5, 14, 45, 1]],
  };
  // Lava blubbert tief, weit weg ruft ein Dino
  AMB.lava = function (b, t) {
    var f = rnd(70, 130);
    return whistle(b, t, [[0, f, f * 1.9, 0.11, 0.4], [rnd(0.16, 0.3), f * 1.3, f * 2.3, 0.09, 0.28]]);
  };
  AMB.dino = function (b, t) {
    var f = rnd(95, 150);
    return whistle(b, t, [[0, f, f * 1.7, 0.35, 0.13], [0.33, f * 1.7, f * 0.8, 0.9, 0.13]], "sawtooth", 620);
  };
  AMB.laubtier = function (b, t) {
    var l = [];
    for (var i = 0; i < 4; i++) l.push([i * rnd(0.12, 0.2), 0.12, rnd(0.1, 0.25), 0.04]);
    return bursts(b, t, "bandpass", 3000, 0.6, l);
  };
  var SCENE = { "": 1, wald: 1, kueste: 1, frost: 1, vulkan: 1, mine: 1 };
  function ambTick(dt) {
    if (!ctx || ctx.state !== "running") return;
    if (!ambReady()) {
      if (ambBus) {
        ambBus.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        for (var q in beds) bed(q, 0);
      }
      return;
    }
    var t = ctx.currentTime;
    for (var i = trash.length - 1; i >= 0; i--)
      if (trash[i].t < t) {
        trash[i].g.disconnect();
        trash.splice(i, 1);
      }
    look();
    ambBus.gain.setTargetAtTime(!S.on ? 0 : (opts.amb === 1 ? 0.6 : 1.4) * (S.menu ? 0.5 : 1), t, 0.4);
    var un = S.under;
    var out = S.on && !S.fight ? 1 - un : 0;
    ambTone.frequency.setTargetAtTime(un > 0.5 ? 5200 : 16000, t, 0.4);
    var z = SCENE[S.zone] ? S.zone : "";
    hallOn(S.on ? (un > 0.4 ? 1 : z === "wald" || z === "frost" ? 0.12 : 0) : 0);
    // Böen: langsames Auf und Ab, manchmal ein kräftiger Stoß
    var gust = clamp01(smooth(t * 0.13) * 0.65 + smooth(t * 0.41 + 50) * 0.45 - 0.1);
    gust *= gust;
    var high = S.Z ? 0 : clamp01((S.y - 14) / 40); // auf den Himmelsinseln weht es stärker
    var base = { "": 0.3, wald: 0.22, kueste: 0.42, frost: 0.6, vulkan: 0.24, mine: 0 }[z];
    var wind = Math.min(1, (base + high * 0.4 + sky.wind * 0.6) * (0.3 + 1.1 * gust));
    bed("wind", wind * out, Math.sin(t * 0.21) * 0.35, 0.7 + gust * 1.3);
    bed("pfeif", (z === "frost" ? 0.16 + 0.5 * gust : (sky.wind + high) * 0.25 * gust) * out, Math.sin(t * 0.17) * 0.5, 0.8 + gust * 0.8);
    bed("laub", ({ "": 0.16, wald: 0.42, kueste: 0.1, frost: 0, vulkan: 0.24, mine: 0 }[z] * (0.35 + 1.3 * gust) + sky.wind * 0.12) * out, -Math.sin(t * 0.21) * 0.3, 1);
    bed("regen", sky.rain * (S.on && !S.fight ? 1 : 0), 0, un > 0.5 ? 0.35 : 1);
    bed("tief", un * (S.on ? 0.5 + 0.25 * smooth(t * 0.3) : 0), 0);
    bed("menge", S.fight ? 0.3 + 0.25 * smooth(t * 0.7) : 0, 0, 0.85 + 0.4 * smooth(t * 0.9));
    if (S.fight && Math.random() < dt / 7) around("jubel", 0.4, 10, 20);
    // Wasser und Feuer nach Abstand
    var L = { bach: [0, 0, 0], brunnen: [0, 0, 0], see: [0, 0, 0], feuer: [0, 0, 0], meer: [0, 0, 0] };
    var hear = function (k, x, zz, v, ref) {
      var dx = x - S.x, dz = zz - S.z, d2 = dx * dx + dz * dz;
      if (k === "wind") k = "bach";
      v = v / (1 + d2 / (ref * ref));
      if (L[k] && v > L[k][0]) L[k] = [v, dx, dz];
    };
    if (out > 0) {
      var Sc = IM.Scenery;
      if (!S.Z) {
        hear("brunnen", 0, 128, 0.9, 13);
        if (Sc && Sc.LAKE) {
          var K = Sc.LAKE;
          var ex = (S.x - K.x) / K.rx, ez = (S.z - K.z) / K.rz, er = Math.max(1, Math.sqrt(ex * ex + ez * ez));
          hear("see", K.x + (ex / er) * K.rx, K.z + (ez / er) * K.rz, 0.9, 30);
        }
        if (Sc && Sc.SPOTS && Sc.SPOTS.pond) hear("see", Sc.SPOTS.pond[0], Sc.SPOTS.pond[1], 0.8, 16);
      } else {
        (S.Z.def.klang || []).forEach(function (k) {
          hear(k[0], k[1], k[2], k[3] || 1, k[0] === "meer" ? 45 : 15);
        });
        if (S.Z.def.water && S.Z.wet) {
          var w = zoneWater(S.Z);
          var kk = z === "kueste" ? "meer" : z === "wald" ? "bach" : "see";
          if (w[0] * 0.85 > L[kk][0]) L[kk] = [w[0] * 0.85, w[1], w[2]];
        }
      }
      places.forEach(function (p) {
        if (Math.abs(p.x - S.x) < 90 && Math.abs(p.z - S.z) < 90) hear(p.k, p.x, p.z, p.v, p.k === "feuer" ? 8 : 15);
      });
      if (z === "kueste" && L.meer[0] < 0.35) L.meer[0] = 0.35;
    }
    var pan = function (l) {
      return panOf(l[1], l[2], Math.sqrt(l[1] * l[1] + l[2] * l[2]));
    };
    ["bach", "brunnen", "see", "feuer"].forEach(function (k) {
      bed(k, L[k][0] * out * (k === "see" ? 0.6 + 0.4 * Math.sin(t * 1.1) : 1), pan(L[k]), 0.88 + 0.24 * smooth(t * 2.3 + k.length));
    });
    if ((L.bach[0] > 0.2 || L.brunnen[0] > 0.2) && Math.random() < dt * 1.6) {
      var wl = L.bach[0] > L.brunnen[0] ? L.bach : L.brunnen;
      shot("blubb", 0.45, wl[1], wl[2]);
    }
    if (L.see[0] > 0.3 && Math.random() < dt * 0.5) shot("blubb", 0.3, L.see[1], L.see[2]);
    if (L.see[0] > 0.12 && S.night > 0.5 && z !== "frost" && Math.random() < dt * 0.35) shot("frosch", 0.4, L.see[1] + rnd(-15, 15), L.see[2] + rnd(-15, 15));
    if (L.feuer[0] > 0.12 && Math.random() < dt * 3) shot("knister", 0.6, L.feuer[1], L.feuer[2]);
    // Wellen: anrollen, brechen, zurückziehen
    var ph = (t / 8.2) % 1;
    var sw = ph < 0.42 ? Math.pow(ph / 0.42, 2) : Math.pow(1 - (ph - 0.42) / 0.58, 1.6);
    bed("meer", L.meer[0] * out * (0.28 + 0.72 * sw), pan(L.meer) * 0.6, 0.6 + 0.8 * sw, 0.35);
    bed("gischt", L.meer[0] * out * (ph > 0.38 ? sw : 0), pan(L.meer) * 0.6, 1, 0.3);
    // Rufe
    if (S.on && !S.fight) {
      var nt = S.night > 0.5;
      var set = un > 0.5 ? CALLS.mine : z === "" ? (nt ? CALLS.nacht : CALLS.tag) : (nt && CALLS[z + "nacht"]) || CALLS[z];
      var hush = un > 0.5 || z === "frost" ? 1 : clamp01(1.15 - S.gray * 0.8 - sky.rain * 1.2);
      set.forEach(function (c) {
        if (Math.random() < (dt / c[1]) * hush) around(c[0], c[2], c[3], c[4], c[5]);
      });
    }
    dangerTick();
  }

  // ---- Schritte und Landen ----
  var ft = { n: null, ground: true, vy: 0 };
  /** Untergrund unter den Füßen */
  A.ground = function () {
    var P = X.player.p;
    var Z = IM.Zones && IM.Zones.cur;
    if (Z) {
      if (Z.def.water && Z.wet(P) > 0.25 && P.y < Z.def.water.y + 0.3) return "wasser";
      var own = Z.def.boden && Z.def.boden(P.x, P.z);
      if (own) return own;
      if (P.y > Z.floor(P.x, P.z) + 0.6) return "holz";
      return { kueste: "sand", frost: "schnee" }[Z.def.id] || "gras";
    }
    if (P.y < -3) return "stein";
    if (P.y > 25) return "gras"; // Himmelsinseln
    var s = IM.Scenery && IM.Scenery.splatAt ? IM.Scenery.splatAt(P.x, P.z) : [0, 0, 0];
    if (s[1] > 0.4 && s[1] >= s[2]) return "stein";
    if (P.y > 0.7) return "holz"; // Stege, Podeste, Kisten
    if (IM.Sky && IM.Sky.uSnow && IM.Sky.uSnow.value > 0.45) return "schnee";
    if (s[2] > 0.4) return "sand";
    return s[0] > 0.4 ? "erde" : "gras";
  };
  function foot(v, r) {
    if (!ambReady()) return;
    var g = A.ground();
    var wet = S.under > 0.4 ? 1 : 0;
    var side = r ? 0.8 : -0.8;
    var dx = Math.cos(S.yaw) * side, dz = -Math.sin(S.yaw) * side;
    shot(g === "stein" ? "stein_" : g, 0.5, dx, dz, wet, { v: v });
    if (g !== "wasser" && S.under < 0.2 && sky.rain > 0.35) shot("wasser", 0.22, dx, dz, 0, { v: v });
  }
  function footTick() {
    if (!X || !S.on || S.fight || !opts.amb) return;
    var p = X.player;
    var pose = IM.Play && IM.Play.ready && IM.Play.ready() ? IM.Play.pose() : null;
    var ride = ((IM.Play && IM.Play.mode && IM.Play.mode()) || (pose && pose.mode !== "land")) ? 1 : 0;
    // Landen
    if (!p.onGround) ft.vy = Math.max(ft.vy, -p.v.y);
    if (p.onGround && !ft.ground && !ride && ft.vy > 9) {
      foot(Math.min(1.9, 0.7 + ft.vy / 45), 0);
      foot(Math.min(1.6, 0.5 + ft.vy / 55), 1);
    }
    if (p.onGround) ft.vy = 0;
    ft.ground = p.onGround;
    // ein Fuß setzt auf, wenn das Bein ganz vorn ist (Phase 90 und 270 Grad)
    var n = Math.floor((p.phase - Math.PI / 2) / Math.PI);
    if (n === ft.n) return;
    var go = ft.n !== null;
    ft.n = n;
    if (!go || ride) return;
    if (p.climbing) {
      if (p.speed > 0) shot("holz", 0.3, 0, 0, S.under > 0.4 ? 1 : 0, { v: 0.6 });
    } else if (p.onGround && p.speed > 0.15) foot(0.45 + 0.4 * Math.min(1.5, p.speed), n & 1);
  }

  // ---- Gefahr: Kampf-Musik in der freien Welt ----
  var dan = { kind: "", until: 0, hot: 0 };
  /** kind = "brawl" oder "boss"; hält ein paar Sekunden nach */
  A.danger = function (kind, hot) {
    if (!ctx) return;
    if (kind === "boss" || dan.kind !== "boss" || ctx.currentTime > dan.until) dan.kind = kind === "boss" ? "boss" : "brawl";
    dan.until = ctx.currentTime + (dan.kind === "boss" ? 10 : 6);
    if (hot !== undefined) dan.hot = hot;
  };
  function dangerTick() {
    var mobs = IM.Brawl && IM.Brawl.mobs ? IM.Brawl.mobs() : [];
    for (var i = 0; i < mobs.length; i++) {
      var m = mobs[i];
      if (m.mad && m.g && m.st !== "ko" && Math.abs(m.x - S.x) + Math.abs(m.z - S.z) < 60) A.danger(m.o.boss ? "boss" : "brawl", m.o.boss && m.hp < m.max * 0.4 ? 1 : 0);
    }
    var d = ctx.currentTime < dan.until;
    if (d !== dan.on) {
      dan.on = d;
      if (S.on && !S.fight && mus) A.worldMusic(lastWorld);
    }
    if (d && mus && mus.T.world) mus.level = dan.kind === "boss" ? 2 + dan.hot : 2;
  }

  /** Admin: Kulisse nur zum Anhören ("" = wieder echt), "brawl"/"boss" = Kampf-Musik */
  A.test = function (id) {
    if (id === "brawl" || id === "boss") {
      if (!ready()) return [false, "Erst einmal tippen, dann geht der Ton an"];
      A.danger(id);
      dan.until += 20;
      return [true, "🎵 Kampf-Musik für 30 Sekunden"];
    }
    forced = SCENE[id] && id ? id : "";
    if (lastWorld) A.worldMusic(lastWorld);
    return [true, forced ? "🔊 Klang: " + id : "🔊 Klang wieder echt"];
  };
  A.debug = {
    tick: ambTick,
    foot: footTick,
    pump: pump,
    beds: beds,
    shots: trash,
    amb: AMB,
    state: S,
    danger: dan,
  };

  var acc = 0;
  var lastF = 0;
  function frame(now) {
    root.requestAnimationFrame(frame);
    var dt = Math.min(0.5, (now - lastF) / 1000);
    lastF = now;
    if (!ctx) {
      if (tapped && soundOn()) ready(); // Ton gibt es erst nach dem ersten Tippen
      return;
    }
    acc += dt;
    try {
      footTick();
      if (acc > 0.2) {
        ambTick(acc);
        acc = 0;
      }
    } catch (e) {
      acc = -5; // Ton darf das Spiel nie stören
      if (root.console) root.console.warn("Klang:", e);
    }
  }
  if (root.document && root.requestAnimationFrame) root.requestAnimationFrame(frame);

  // Im Hintergrund ganz still (und nach kurzer Zeit rechnet auch nichts mehr)
  if (root.document) {
    var sleep = 0;
    root.document.addEventListener("visibilitychange", function () {
      var hid = root.document.hidden;
      if (hid) A.hush();
      clearTimeout(sleep);
      if (!ctx || !master) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(hid ? 0 : 0.8, ctx.currentTime, hid ? 0.05 : 0.2);
      try {
        if (hid)
          sleep = setTimeout(function () {
            if (root.document.hidden) ctx.suspend();
          }, 1200);
        else if (ctx.state !== "running") {
          var r = ctx.resume();
          if (r && r.catch) r.catch(function () {});
        }
      } catch (e) {
        /* egal */
      }
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
