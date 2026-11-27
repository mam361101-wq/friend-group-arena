/* Keyboard + touch input. Produces the shared input bitmask. */
(function () {
  'use strict';
  var I = window.ABA.INPUT;
  var keys = {};
  var touchBits = 0;
  var stickBits = 0;
  var touchMode = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  var MAP = {
    'KeyA': I.LEFT, 'ArrowLeft': I.LEFT,
    'KeyD': I.RIGHT, 'ArrowRight': I.RIGHT,
    'KeyW': I.UP, 'ArrowUp': I.UP,
    'KeyS': I.DOWN, 'ArrowDown': I.DOWN,
    'Space': I.JUMP,
    'ShiftLeft': I.SPRINT, 'ShiftRight': I.SPRINT,
    'KeyK': I.BLOCK,
    'KeyJ': I.M1,
    'KeyL': I.DASH, 'KeyQ': I.DASH,
    'Digit1': I.S1, 'Digit2': I.S2, 'Digit3': I.S3, 'Digit4': I.S4,
    'Numpad1': I.S1, 'Numpad2': I.S2, 'Numpad3': I.S3, 'Numpad4': I.S4,
    'KeyG': I.AWAKEN
  };

  var BUTTON_BITS = {
    jump: I.JUMP, sprint: I.SPRINT, block: I.BLOCK, m1: I.M1,
    dash: I.DASH, awaken: I.AWAKEN,
    s1: I.S1, s2: I.S2, s3: I.S3, s4: I.S4
  };

  window.addEventListener('keydown', function (e) {
    if (MAP[e.code] !== undefined) {
      keys[e.code] = true;
      e.preventDefault();
      window.SFX.resume();
    }
  });
  window.addEventListener('keyup', function (e) {
    if (MAP[e.code] !== undefined) { keys[e.code] = false; e.preventDefault(); }
  });
  window.addEventListener('blur', function () { keys = {}; touchBits = 0; stickBits = 0; });

  document.addEventListener('mousedown', function (e) {
    if (e.button === 0 && document.getElementById('match').classList.contains('active')) {
      keys['MouseM1'] = true;
      window.SFX.resume();
    }
  });
  document.addEventListener('mouseup', function () { keys['MouseM1'] = false; });

  function initTouch() {
    var stick = document.getElementById('stick');
    var knob = document.getElementById('stickKnob');
    if (!stick) return;
    var active = null;
    function update(e) {
      var r = stick.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      var max = r.width * 0.38;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      stickBits = 0;
      if (dx < -max * 0.35) stickBits |= I.LEFT;
      if (dx > max * 0.35) stickBits |= I.RIGHT;
      if (dy < -max * 0.35) stickBits |= I.UP;
      if (dy > max * 0.35) stickBits |= I.DOWN;
    }
    stick.addEventListener('pointerdown', function (e) {
      active = e.pointerId; stick.setPointerCapture(e.pointerId); update(e); window.SFX.resume();
    });
    stick.addEventListener('pointermove', function (e) { if (active === e.pointerId) update(e); });
    function end(e) {
      if (active !== e.pointerId) return;
      active = null; stickBits = 0; knob.style.transform = '';
    }
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);

    document.querySelectorAll('#touch .tbtn').forEach(function (btn) {
      var bit = BUTTON_BITS[btn.dataset.bit];
      if (!bit) return;
      btn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        touchBits |= bit;
        btn.classList.add('pressed');
        window.SFX.resume();
      });
      function up(e) {
        e.preventDefault();
        touchBits &= ~bit;
        btn.classList.remove('pressed');
      }
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    });
  }
  window.addEventListener('DOMContentLoaded', initTouch);

  function getBits() {
    var bits = touchBits | stickBits;
    Object.keys(MAP).forEach(function (code) { if (keys[code]) bits |= MAP[code]; });
    if (keys['MouseM1']) bits |= I.M1;
    return bits;
  }

  window.Input = {
    getBits: getBits,
    isTouch: function () { return touchMode; },
    clear: function () { keys = {}; touchBits = 0; stickBits = 0; }
  };
})();
