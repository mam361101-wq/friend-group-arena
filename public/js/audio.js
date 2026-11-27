/* Tiny synthesized sound effects - no audio files needed. */
(function () {
  'use strict';
  var ctx = null, master = null, enabled = true;

  function init() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() { var c = init(); if (c && c.state === 'suspended') c.resume(); }

  function tone(freq, dur, type, gain, slide) {
    var c = init(); if (!c || !enabled) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), c.currentTime + dur);
    g.gain.setValueAtTime((gain || 0.3), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    var c = init(); if (!c || !enabled) return;
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 1800;
    var g = c.createGain(); g.gain.value = gain || 0.25;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  var last = {};
  function play(type, strength) {
    if (!enabled) return;
    var s = strength || 1;
    var now = performance.now();
    if (last[type] && now - last[type] < 35) return;
    last[type] = now;
    switch (type) {
      case 'hit': tone(180, 0.09, 'square', 0.22 * s, 70); noise(0.09, 0.18 * s, 2600); break;
      case 'heavy': tone(90, 0.18, 'sawtooth', 0.35 * s, 40); noise(0.2, 0.3 * s, 1400); break;
      case 'block': tone(520, 0.08, 'triangle', 0.16 * s, 240); break;
      case 'guardBreak': tone(300, 0.3, 'sawtooth', 0.3 * s, 60); noise(0.3, 0.3 * s, 2200); break;
      case 'skill': tone(420, 0.14, 'triangle', 0.18 * s, 720); break;
      case 'shot': tone(760, 0.07, 'square', 0.14 * s, 260); noise(0.05, 0.1 * s, 4000); break;
      case 'dash': noise(0.14, 0.14 * s, 3000); break;
      case 'jump': tone(300, 0.12, 'sine', 0.14 * s, 560); break;
      case 'awakening':
        tone(180, 0.9, 'sawtooth', 0.22, 720);
        setTimeout(function () { tone(360, 0.8, 'triangle', 0.2, 900); }, 120);
        setTimeout(function () { tone(540, 0.9, 'sine', 0.18, 1080); }, 260);
        break;
      case 'ko': tone(140, 0.5, 'sawtooth', 0.3, 45); noise(0.5, 0.25, 1000); break;
      case 'ui': tone(620, 0.06, 'sine', 0.12, 820); break;
      case 'explosion': tone(70, 0.4, 'sawtooth', 0.35, 35); noise(0.45, 0.35, 900); break;
      case 'counter': tone(900, 0.16, 'triangle', 0.22, 1500); break;
      case 'timeStop': tone(1000, 1.2, 'sine', 0.16, 90); break;
    }
  }

  window.SFX = { play: play, resume: resume, setEnabled: function (v) { enabled = !!v; } };
})();
