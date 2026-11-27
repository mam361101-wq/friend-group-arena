/* Glue: menus, networking, game loop. */
(function () {
  'use strict';
  var D = window.ABA;
  var localId = null, room = null, mode = '1v1', selectedChar = 'muteb';
  var snapshot = null, lastBits = -1, lastSend = 0, matchActive = false;
  var $ = function (id) { return document.getElementById(id); };
  window.Game = { localId: null };

  function name() {
    return ($('nameInput').value || localStorage.getItem('fga_name') || 'Player').trim().slice(0, 16);
  }
  function saveName() { localStorage.setItem('fga_name', name()); }

  function setupMenu() {
    var saved = localStorage.getItem('fga_name');
    if (saved) $('nameInput').value = saved;

    document.querySelectorAll('.mode-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('.mode-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        mode = b.dataset.mode;
        window.SFX.play('ui');
      });
    });
    $('howBtn').addEventListener('click', function () {
      $('how').classList.toggle('hidden');
      window.SFX.play('ui');
    });
    $('createBtn').addEventListener('click', function () {
      if (!name()) { $('menuError').textContent = 'Enter a name first.'; return; }
      saveName();
      window.SFX.resume();
      Net.send({ t: 'hello', name: name() });
      Net.send({ t: 'create', mode: mode, charId: selectedChar });
      $('menuError').textContent = '';
    });
    $('joinBtn').addEventListener('click', function () {
      var code = $('codeInput').value.trim().toUpperCase();
      if (code.length !== 5) { $('menuError').textContent = 'Room codes are 5 characters.'; return; }
      if (!name()) { $('menuError').textContent = 'Enter a name first.'; return; }
      saveName();
      window.SFX.resume();
      Net.send({ t: 'hello', name: name() });
      Net.send({ t: 'join', code: code, charId: selectedChar });
      $('menuError').textContent = '';
    });
  }

  function setupLobby() {
    UI.buildCharGrid(function (id) {
      selectedChar = id;
      Net.send({ t: 'char', charId: id });
    });
    $('readyBtn').addEventListener('click', function () {
      var me = room && room.players.find(function (p) { return p.id === localId; });
      Net.send({ t: 'ready', ready: !(me && me.ready) });
      window.SFX.play('ui');
    });
    $('startBtn').addEventListener('click', function () {
      Net.send({ t: 'start' });
      window.SFX.play('ui');
    });
    $('lobbyModeBtn').addEventListener('click', function () {
      if (room && room.host !== localId) return;
      mode = mode === '1v1' ? 'ffa' : '1v1';
      Net.send({ t: 'mode', mode: mode });
      window.SFX.play('ui');
    });
    $('backBtn').addEventListener('click', leaveToMenu);
    $('copyBtn').addEventListener('click', function () {
      if (!room) return;
      var text = location.origin + '  CODE: ' + room.code;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { UI.toast('Room code copied!'); });
      else UI.toast('Room code: ' + room.code);
    });
  }

  function leaveToMenu() {
    Net.send({ t: 'leave' });
    room = null; snapshot = null; matchActive = false;
    Render.clear();
    UI.showScreen('menu');
  }

  function setupMatch() {
    $('quitBtn').addEventListener('click', function () {
      if (!confirm('Leave this match?')) return;
      leaveToMenu();
    });
    $('rematchBtn').addEventListener('click', function () {
      Net.send({ t: 'rematch' });
      window.SFX.play('ui');
    });
    $('swapBtn').addEventListener('click', function () {
      Net.send({ t: 'swap' });
      UI.showScreen('lobby');
      window.SFX.play('ui');
    });
    $('touch').classList.toggle('hidden', !Input.isTouch());
  }

  function setupNet() {
    Net.on('open', function () { Net.send({ t: 'hello', name: name() }); });
    Net.on('welcome', function (m) {
      localId = m.id;
      window.Game.localId = localId;
    });
    Net.on('joined', function (m) { UI.toast('Joined room ' + m.code); });
    Net.on('error', function (m) { UI.toast(m.msg); $('menuError').textContent = m.msg; });
    Net.on('room', function (m) {
      room = m;
      if (m.phase === 'match') return;
      if (m.phase === 'result') return;
      UI.renderLobby(m, localId, mode);
      if (!$('lobby').classList.contains('active') && !matchActive) UI.showScreen('lobby');
    });
    Net.on('matchStart', function (m) {
      snapshot = null;
      matchActive = true;
      Render.clear();
      UI.resetHUD();
      UI.showScreen('match');
      setTimeout(function () { UI.announce('FIGHT!', 'centerCall'); }, 900);
    });
    Net.on('snapshot', function (m) {
      snapshot = m.s;
      window.Game.snapshot = m.s;
      Render.setSnapshot(m.s);
      UI.updateHUD(m.s, localId);
      (m.s.events || []).forEach(function (e) { UI.handleEvent(e, localId); });
    });
    Net.on('matchEnd', function (m) {
      matchActive = false;
      if (room) room.phase = 'result';
      UI.showResult(m.result, m.players, localId);
    });
  }

  function loop() {
    Render.draw();
    requestAnimationFrame(loop);
  }

  function inputLoop() {
    var bits = matchActive ? Input.getBits() : 0;
    var now = performance.now();
    if (bits !== lastBits || now - lastSend > 120) {
      Net.send({ t: 'input', bits: bits });
      lastBits = bits; lastSend = now;
    }
  }

  window.addEventListener('DOMContentLoaded', function () {
    Render.init($('game'));
    setupMenu();
    setupLobby();
    setupMatch();
    setupNet();
    Net.connect();
    requestAnimationFrame(loop);
    setInterval(inputLoop, 1000 / 40);
  });
})();
