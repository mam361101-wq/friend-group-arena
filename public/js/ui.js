/* DOM screens, lobby, character select, HUD and callouts. */
(function () {
  'use strict';
  var D = window.ABA;
  var $ = function (id) { return document.getElementById(id); };
  var selectedForDetail = 'muteb';
  var onCharPick = null;
  var lastHp = 0;
  var hudTimer = 0;
  var toastTimer = null;

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    $(id).classList.add('active');
  }
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }
  function announce(text, cls) {
    var el = $(cls || 'announce');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  function buildCharGrid(callback) {
    onCharPick = callback;
    var grid = $('charGrid');
    grid.innerHTML = '';
    D.CHARACTERS.forEach(function (c) {
      var card = document.createElement('div');
      card.className = 'char-card';
      card.dataset.char = c.id;
      var cv = document.createElement('canvas');
      cv.width = 180; cv.height = 240;
      var body = document.createElement('div');
      body.className = 'cc-body';
      body.innerHTML = '<div class="cc-name">' + c.name + '</div><div class="cc-role">' + c.archetype + '</div>';
      card.appendChild(cv); card.appendChild(body);
      var pick = document.createElement('div');
      pick.className = 'cc-pick hidden'; pick.textContent = 'PICKED';
      card.appendChild(pick);
      card.addEventListener('click', function () {
        window.SFX.play('ui');
        if (onCharPick) onCharPick(c.id);
        showCharDetail(c.id);
      });
      card.addEventListener('mouseenter', function () { showCharDetail(c.id); });
      grid.appendChild(card);
      window.Render.drawPortrait(cv, c.id, false);
    });
    showCharDetail(selectedForDetail);
  }

  function showCharDetail(id) {
    selectedForDetail = id;
    var c = D.characterById(id);
    var skills = c.skills.map(function (s, i) {
      return '<div class="cd-skill"><b>' + (i + 1) + '. ' + s.name + '</b> — ' + s.desc + '</div>';
    }).join('');
    var awSkills = c.awakeningSkills.map(function (s, i) {
      return '<div class="cd-skill"><b>' + (i + 1) + '. ' + s.name + '</b> — ' + s.desc + '</div>';
    }).join('');
    $('charDetail').innerHTML =
      '<div><h3>' + c.name + '</h3><span class="tag">' + c.title + '</span><div>' + c.bio + '</div>' +
      '<div style="margin-top:8px"><span class="tag">HP ' + c.hp + '</span> <span class="tag">' + c.archetype + '</span></div>' +
      '<div style="margin-top:8px"><span class="cd-title">PASSIVE — ' + c.passive.name + '</span>' + c.passive.desc + '</div></div>' +
      '<div><div class="cd-title">BASE SKILLS</div>' + skills + '</div>' +
      '<div><div class="cd-title">AWAKENING — ' + c.awakening.name + '</div><div style="font-style:italic;color:var(--accent)">"' + c.awakening.quote + '"</div>' +
      '<canvas id="awPreview" width="120" height="160" style="float:right;margin:4px 0 4px 10px;border-radius:8px;border:1px solid var(--line)"></canvas>' + awSkills + '</div>';
    var pv = $('awPreview');
    if (pv) window.Render.drawPortrait(pv, id, true);
  }

  function renderLobby(state, localId, mode) {
    if (!state) return;
    $('roomCode').textContent = state.code;
    $('lobbyMode').textContent = state.mode === 'ffa' ? 'FREE FOR ALL' : '1v1 DUEL';
    $('lobbyModeLabel').textContent = state.mode === 'ffa' ? 'FFA' : '1v1';
    var list = $('lobbyPlayers');
    list.innerHTML = '';
    state.players.forEach(function (p) {
      var c = D.characterById(p.charId);
      var row = document.createElement('div');
      row.className = 'lp-row';
      var av = document.createElement('canvas');
      av.width = 38; av.height = 38; av.className = 'lp-avatar';
      window.Render.drawPortrait(av, p.charId, false);
      row.appendChild(av);
      var nm = document.createElement('div');
      nm.className = 'lp-name';
      nm.textContent = p.name + (p.id === state.host ? ' 👑' : '') + (p.id === localId ? ' (you)' : '');
      row.appendChild(nm);
      var ch = document.createElement('div');
      ch.className = 'lp-char'; ch.textContent = c.name;
      row.appendChild(ch);
      var rd = document.createElement('div');
      rd.className = 'lp-ready' + (p.ready ? ' on' : '');
      rd.textContent = p.ready ? 'READY' : 'WAITING';
      row.appendChild(rd);
      list.appendChild(row);
    });
    document.querySelectorAll('.char-card').forEach(function (card) {
      var picked = state.players.some(function (p) { return p.charId === card.dataset.char; });
      card.querySelector('.cc-pick').classList.toggle('hidden', !picked);
      card.classList.toggle('selected', state.players.some(function (p) { return p.id === localId && p.charId === card.dataset.char; }));
    });
    var me = state.players.find(function (p) { return p.id === localId; });
    var readyBtn = $('readyBtn');
    readyBtn.classList.toggle('on', !!(me && me.ready));
    readyBtn.textContent = me && me.ready ? 'UNREADY' : 'READY UP';
    var isHost = state.host === localId;
    $('startBtn').classList.toggle('hidden', !isHost);
    $('lobbyModeBtn').disabled = !isHost;
    $('lobbyHint').textContent = state.players.length < 2
      ? 'Share code ' + state.code + ' with a friend to join.'
      : (isHost ? 'Start when everyone is ready.' : 'Waiting for the host to start...');
  }

  function buildSkillSlots(local) {
    var c = D.characterById(local.charId);
    var skills = local.awActive ? c.awakeningSkills : c.skills;
    var box = document.querySelector('.ph-skills');
    box.innerHTML = '';
    skills.forEach(function (s, i) {
      var el = document.createElement('div');
      el.className = 'skill-slot' + (local.awActive ? ' awa' : '');
      el.innerHTML = '<div class="key">' + (i + 1) + '</div><div class="sname">' + s.name + '</div><div class="cd hidden">0</div>';
      box.appendChild(el);
    });
    return skills;
  }

  function updateHUD(s, localId, force) {
    if (!s) return;
    hudTimer += 1;
    if (!force && hudTimer % 3 !== 0) return;
    var local = s.players.find(function (p) { return p.id === localId; }) || s.players[0];
    if (!local) return;

    var mins = Math.floor(s.timeLeft / 60), secs = Math.floor(s.timeLeft % 60);
    $('hudTimer').textContent = mins + ':' + (secs < 10 ? '0' : '') + secs;
    $('hudNames').innerHTML = s.players.map(function (p) {
      var c = D.characterById(p.charId);
      return '<div class="hud-name"><b style="color:' + c.color + '">' + p.name + '</b> · ' + Math.ceil(p.hp) + ' HP</div>';
    }).join('');

    var nameEl = document.querySelector('.ph-name');
    nameEl.textContent = local.name + ' — ' + D.characterById(local.charId).name.toUpperCase() + (local.awActive ? ' [AWAKENED]' : '');
    nameEl.style.color = local.awActive ? '#ffb648' : '#eef2ff';

    setBar('.bar.hp', local.hp / local.maxHp, Math.ceil(local.hp) + ' / ' + local.maxHp);
    setBar('.bar.guard', local.guard / 100, 'GUARD');
    var aw = document.querySelector('.bar.awakening');
    aw.classList.toggle('ready', local.awakening >= 100 && !local.awActive);
    var awFill = local.awActive ? local.awT / 28 : local.awakening / 100;
    setBar('.bar.awakening', awFill, local.awActive ? 'AWAKENING ACTIVE' : (local.awakening >= 100 ? 'READY' : Math.floor(local.awakening) + '%'));

    var dash = $('dashCd');
    if (dash) {
      dash.textContent = local.dashCd > 0.05 ? local.dashCd.toFixed(1) + 's' : 'READY';
      dash.classList.toggle('cooling', local.dashCd > 0.05);
    }
    var skills = buildSkillSlotsIfNeeded(local);
    var slots = document.querySelectorAll('.skill-slot');
    slots.forEach(function (el, i) {
      var cd = local.cooldowns[i] || 0;
      var cdEl = el.querySelector('.cd');
      cdEl.classList.toggle('hidden', cd <= 0.05);
      if (cd > 0.05) cdEl.textContent = cd.toFixed(1);
      var maxCd = skills[i] && skills[i].cd ? skills[i].cd : 1;
      el.style.background = cd > 0.05
        ? 'linear-gradient(to top, rgba(0,0,0,.7) ' + (cd / maxCd * 100) + '%, rgba(8,12,22,.82) ' + (cd / maxCd * 100) + '%)'
        : '';
      el.classList.toggle('active', cd <= 0.05);
    });

    var combo = $('comboCounter');
    if (local.combo > 1 && local.comboT > 0) {
      combo.classList.remove('hidden');
      combo.querySelector('b').textContent = local.combo;
    } else combo.classList.add('hidden');

    if (lastHp && local.hp < lastHp) {
      var v = $('damageVignette');
      v.style.boxShadow = 'inset 0 0 120px 30px rgba(255,40,40,.45)';
      setTimeout(function () { v.style.boxShadow = 'inset 0 0 120px 30px rgba(255,40,40,0)'; }, 120);
    }
    lastHp = local.hp;
  }

  var builtFor = '';
  function buildSkillSlotsIfNeeded(local) {
    var key = local.charId + ':' + local.awActive;
    if (builtFor !== key) { builtFor = key; return buildSkillSlots(local); }
    var c = D.characterById(local.charId);
    return local.awActive ? c.awakeningSkills : c.skills;
  }
  function setBar(sel, ratio, text) {
    var bar = document.querySelector(sel);
    bar.querySelector('.fill').style.width = (Math.max(0, Math.min(1, ratio)) * 100) + '%';
    var t = bar.querySelector('.bar-text');
    if (t && text) t.textContent = text;
  }

  function handleEvent(e, localId) {
    switch (e.type) {
      case 'hit':
        window.SFX.play(e.heavy ? 'heavy' : 'hit');
        if (e.target === localId && e.blocked) window.SFX.play('block');
        break;
      case 'guardBreak': window.SFX.play('guardBreak'); announce('GUARD BREAK'); break;
      case 'skill': window.SFX.play(e.slot === 1 ? 'shot' : 'skill'); break;
      case 'projectile': window.SFX.play('shot'); break;
      case 'dash': window.SFX.play('dash'); break;
      case 'jump': window.SFX.play('jump'); break;
      case 'counter': window.SFX.play('counter'); announce('COUNTER!'); break;
      case 'explosion': window.SFX.play('explosion'); break;
      case 'ko': window.SFX.play('ko'); announce('K.O.!', 'centerCall'); break;
      case 'awakening':
        window.SFX.play('awakening');
        var b = $('awakenBanner');
        b.querySelector('.awaken-name').textContent = e.name;
        b.querySelector('.awaken-quote').textContent = '"' + e.quote + '"';
        b.classList.remove('hidden');
        b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
        setTimeout(function () { b.classList.add('hidden'); }, 2600);
        break;
      case 'timeStop': window.SFX.play('timeStop'); announce('TIME STOP'); break;
      case 'blizzard': announce('SNOWSTORM AURA'); break;
      case 'jetstream': announce('JETSTREAM'); break;
      case 'reflect': announce('REFLECT'); break;
    }
  }

  function showResult(res, players, localId) {
    showScreen('result');
    var winner = players.find(function (p) { return p.id === (res && res.winner); });
    $('resultWinner').textContent = winner ? winner.name + ' WINS!' : 'DRAW';
    var sorted = players.slice().sort(function (a, b) { return b.kills - a.kills || b.hp - a.hp; });
    $('resultStats').innerHTML = sorted.map(function (p) {
      var c = D.characterById(p.charId);
      return '<div class="rstat"><span><b style="color:' + c.color + '">' + p.name + '</b> · ' + c.name + (p.id === localId ? ' (you)' : '') + '</span><span>' + p.kills + ' KO · ' + p.deaths + ' deaths · ' + Math.round(p.hp) + ' HP</span></div>';
    }).join('');
  }

  window.UI = {
    showScreen: showScreen, toast: toast, announce: announce,
    buildCharGrid: buildCharGrid, showCharDetail: showCharDetail,
    renderLobby: renderLobby, updateHUD: updateHUD, handleEvent: handleEvent,
    showResult: showResult, resetHUD: function () { lastHp = 0; builtFor = ''; }
  };
})();
