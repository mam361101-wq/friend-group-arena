/* Authoritative combat simulation. Runs on the server and can also run locally. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.ABA = Object.assign(root.ABA || {}, factory(root.ABA));
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  var A = D.ARENA, R = D.RULES, I = D.INPUT;
  var DT = 1 / R.tickRate;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function abs(v) { return v < 0 ? -v : v; }
  function dist(ax, ay, bx, by) { return Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)); }
  function approach(cur, target, step) {
    if (cur < target) return Math.min(target, cur + step);
    if (cur > target) return Math.max(target, cur - step);
    return cur;
  }

  function makePlayer(def, index, mode) {
    var c = D.characterById(def.charId);
    var spawns = mode === 'ffa'
      ? [{ x: 320, y: A.groundY }, { x: 640, y: A.groundY }, { x: 960, y: A.groundY }, { x: 1280, y: A.groundY }, { x: 1600, y: A.groundY }]
      : [{ x: 430, y: A.groundY }, { x: 1490, y: A.groundY }];
    var sp = spawns[index % spawns.length];
    return {
      id: def.id,
      name: def.name || c.name,
      charId: c.id,
      x: sp.x, y: sp.y, spawnX: sp.x, vx: 0, vy: 0,
      facing: index === 0 ? 1 : -1,
      hp: c.hp, maxHp: c.hp,
      guard: R.guardMax,
      awakening: 0,
      onGround: true, jumps: 0,
      dashT: 0, dashCd: 0, dashDir: { x: 1, y: 0 },
      iFrames: 0, hitLock: 0, stun: 0, walkPhase: 0,
      attack: null,
      cooldowns: [0, 0, 0, 0],
      blockHeld: false, prevInput: 0,
      combo: 0, comboT: 0,
      awActive: false, awT: 0,
      awBoost: { speed: 1, damage: 1 },
      fullness: 0, snowHits: 0, shotCount: 0,
      eff: { burn: 0, slow: 0, snare: 0, blind: 0, ice: 0 },
      buff: { armor: 0, damage: 0, speed: 0 },
      counter: null,
      pendingDamage: 0,
      alive: true, respawnT: 0,
      kills: 0, deaths: 0,
      lastHitBy: null
    };
  }

  function createWorld(mode, defs) {
    return {
      tick: 0,
      mode: mode || '1v1',
      phase: 'fight',
      introT: 2.2,
      timeLeft: R.roundTime,
      players: defs.map(function (d, i) { return makePlayer(d, i, mode); }),
      projectiles: [],
      hazards: [],
      effects: [],
      events: [],
      hitstop: 0,
      shake: 0,
      freezeT: 0,
      freezeOwner: null,
      result: null
    };
  }

  function emit(w, type, data) {
    var e = data || {};
    e.type = type;
    e.tick = w.tick;
    w.events.push(e);
    if (w.events.length > 120) w.events.shift();
  }

  function effect(w, type, x, y, o) {
    var e = o || {};
    w.effects.push({
      type: type, x: x, y: y,
      vx: e.vx || 0, vy: e.vy || 0,
      r: e.r || 30, color: e.color || '#fff',
      text: e.text || '', t: 0, dur: e.dur || 0.5,
      life: e.life || e.dur || 0.5,
      facing: e.facing || 1
    });
    if (w.effects.length > 220) w.effects.splice(0, w.effects.length - 220);
  }

  function char(p) { return D.characterById(p.charId); }
  function skill(p, slot) {
    var c = char(p);
    return (p.awActive ? c.awakeningSkills : c.skills)[slot];
  }
  function damageMul(p) {
    var m = p.awBoost.damage * (1 + p.buff.damage);
    if (p.charId === 'malek') m *= 1 + clamp(p.fullness / 400, 0, 0.25);
    return m;
  }
  function speedMul(p) {
    var m = p.awBoost.speed * (1 + p.buff.speed);
    if (p.eff.slow > 0 || p.eff.ice > 0 || p.eff.snare > 0) m *= 0.55;
    return m;
  }
  function isFacing(target, attacker) {
    return (attacker.x - target.x) * target.facing >= -10;
  }
  function inArc(p, tx, ty, range, arc) {
    var dx = tx - p.x, dy = ty - p.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > range) return false;
    if (arc >= Math.PI * 2) return true;
    var ang = Math.atan2(dy, dx);
    var f = p.facing === 1 ? 0 : Math.PI;
    var delta = Math.atan2(Math.sin(ang - f), Math.cos(ang - f));
    return abs(delta) <= arc;
  }

  function applyStatus(p, key, dur) {
    p.eff[key] = Math.max(p.eff[key] || 0, dur);
  }

  function addAwakening(p, amount) {
    if (p.awActive) return;
    p.awakening = clamp(p.awakening + amount, 0, 100);
  }

  function heal(w, p, amount) {
    p.hp = Math.min(p.maxHp, p.hp + amount);
    effect(w, 'heal', p.x, p.y - 40, { color: '#7dffa8', text: '+' + Math.round(amount), dur: 0.8 });
  }

  function startAttack(p, spec) {
    p.attack = {
      kind: spec.kind,
      t: 0,
      dur: spec.dur || 0.3,
      active: spec.active || [0.05, 0.2],
      data: spec.data || {},
      hitSet: {},
      pulse: -1,
      pulseT: 0
    };
  }

  function dealDamage(w, attacker, target, amount, o) {
    if (!target || !target.alive || target.hitLock > 0 || target.iFrames > 0) return false;
    if (w.freezeT > 0 && w.freezeOwner !== attacker.id) {
      target.pendingDamage += amount;
      effect(w, 'frozenHit', target.x, target.y - 50, { color: '#9fd4ff', text: Math.round(amount), dur: 0.5 });
      return true;
    }

    var opts = o || {};
    var blocked = false;
    var dmg = amount * damageMul(attacker);

    if (opts.blockable !== false && !opts.unblockable && target.blockHeld && isFacing(target, attacker)) {
      if (opts.guardBreak) {
        target.guard = 0;
        target.stun = Math.max(target.stun, 0.75);
        target.blockHeld = false;
        emit(w, 'guardBreak', { target: target.id, by: attacker.id, x: target.x, y: target.y });
        effect(w, 'guardBreak', target.x, target.y - 40, { color: '#ffd166', text: 'GUARD BREAK', dur: 0.9 });
      } else {
        blocked = true;
        dmg *= 0.22;
        target.guard -= R.blockDrainPerHit;
        target.vx += (attacker.facing * 120);
        if (target.guard <= 0) {
          target.guard = 0;
          target.stun = Math.max(target.stun, 0.7);
          emit(w, 'guardBreak', { target: target.id, by: attacker.id, x: target.x, y: target.y });
        }
      }
    }

    // Counter / parry / shield states negate the hit and punish the attacker.
    if (!blocked && target.counter && target.counter.t > 0 && opts.blockable !== false) {
      var cd = target.counter.data || {};
      var punish = cd.damage || 16;
      target.counter.t = 0;
      emit(w, 'counter', { target: target.id, by: attacker.id, x: target.x, y: target.y });
      effect(w, 'counter', target.x, target.y - 50, { color: '#fff3a8', text: 'COUNTER', dur: 0.7 });
      w.hitstop = Math.max(w.hitstop, R.hitstopHeavy);
      w.shake = Math.max(w.shake, 14);
      dealDamage(w, target, attacker, punish, { blockable: false, stun: 0.5, kbX: -target.facing * 260, kbY: -160 });
      return false;
    }

    var armored = target.buff.armor > 0 && !opts.guardBreak && !opts.unblockable;
    if (armored) {
      dmg *= 0.45;
      emit(w, 'armor', { target: target.id, x: target.x, y: target.y });
    }

    target.hp = Math.max(0, target.hp - dmg);
    target.hitLock = 0.07;
    target.lastHitBy = attacker.id;
    if (!armored && !blocked) target.stun = Math.max(target.stun, opts.stun || 0.16);

    if (opts.kbX !== undefined) target.vx += opts.kbX;
    if (opts.kbY !== undefined) target.vy += opts.kbY;

    if (opts.effect && opts.effect !== 'blind') applyStatus(target, opts.effect === 'burn' ? 'burn' : opts.effect === 'slow' ? 'slow' : opts.effect === 'snare' ? 'snare' : 'ice', opts.effectDur || 1.6);
    if (opts.blind) applyStatus(target, 'blind', opts.blind);

    addAwakening(attacker, dmg * R.awakenGainDealt);
    addAwakening(target, dmg * R.awakenGainTaken);

    if (attacker.charId === 'malek') attacker.fullness = Math.min(400, attacker.fullness + dmg * 1.5);
    if (target.charId === 'malek') target.fullness = Math.min(400, target.fullness + dmg * 2.2);

    if (opts.melee && attacker.charId === 'faisal') {
      attacker.snowHits++;
      if (attacker.snowHits >= 5) {
        attacker.snowHits = 0;
        effect(w, 'blizzard', attacker.x, attacker.y, { r: 240, color: '#dbe8ff', dur: 2.4 });
        w.players.forEach(function (t) {
          if (t.id !== attacker.id && t.alive && dist(t.x, t.y, attacker.x, attacker.y) < 240) applyStatus(t, 'slow', 2.4);
        });
        emit(w, 'blizzard', { by: attacker.id, x: attacker.x, y: attacker.y });
      }
    }

    var heavy = opts.heavy || opts.guardBreak || dmg > 18;
    w.hitstop = Math.max(w.hitstop, heavy ? R.hitstopHeavy : R.hitstopLight);
    w.shake = Math.max(w.shake, heavy ? 16 : 7);
    effect(w, 'hit', target.x, target.y - 55, {
      color: opts.guardBreak ? '#ffd166' : blocked ? '#9fb4c8' : '#fff4d6',
      text: Math.round(dmg), dur: 0.7, vx: rand(-30, 30), vy: -90
    });
    effect(w, 'spark', target.x, target.y - 45, { color: blocked ? '#9fb4c8' : '#fff', r: heavy ? 44 : 26, dur: 0.28 });
    emit(w, 'hit', {
      by: attacker.id, target: target.id, damage: Math.round(dmg), blocked: blocked,
      heavy: heavy, x: target.x, y: target.y
    });

    if (target.hp <= 0) ko(w, attacker, target);
    return true;
  }

  function ko(w, attacker, target) {
    target.alive = false;
    target.deaths++;
    target.attack = null;
    target.counter = null;
    if (attacker) attacker.kills++;
    emit(w, 'ko', { by: attacker ? attacker.id : null, target: target.id, x: target.x, y: target.y });
    effect(w, 'ko', target.x, target.y, { color: '#ff6b6b', text: 'K.O.', dur: 1.2 });
    w.shake = 26;
    w.hitstop = 0.18;

    if (w.mode === '1v1') {
      w.result = { winner: attacker ? attacker.id : null, reason: 'ko' };
    } else {
      target.respawnT = R.respawnTime;
      var alive = w.players.filter(function (p) { return p.alive; });
      if (alive.length <= 1) w.result = { winner: alive[0] ? alive[0].id : null, reason: 'lastStanding' };
    }
  }

  function spawnProjectile(w, p, o) {
    var dir = o.dir !== undefined ? o.dir : p.facing;
    var y = o.y !== undefined ? o.y : p.y - 70 + (o.rise ? -110 : 0);
    var x = p.x + dir * 55;
    var speed = o.speed || 1000;
    w.projectiles.push({
      owner: p.id, charId: p.charId,
      x: x, y: y,
      vx: dir * speed * Math.cos(o.angle || 0) + (o.vx || 0),
      vy: speed * Math.sin(o.angle || 0) + (o.vy || 0),
      r: o.size || 12,
      damage: (o.damage || 10) * damageMul(p),
      life: o.life || 1.5, t: 0,
      blockable: o.blockable !== false,
      guardBreak: !!o.guardBreak,
      effect: o.effect || null,
      effectDur: o.effectDur || 1.5,
      bullet: !!o.bullet,
      reflectable: o.reflectable !== false,
      vfx: o.vfx || 'energy',
      color: o.color || char(p).accent,
      hit: {}
    });
    effect(w, 'muzzle', x, y, { color: char(p).accent, r: 26, dur: 0.2, facing: dir });
    if (o.bullet) {
      p.shotCount++;
      if (p.charId === 'yoseph' && p.shotCount % 4 === 0) o.spicy = true;
    }
    if (o.spicy) w.projectiles[w.projectiles.length - 1].effect = 'burn';
    emit(w, 'projectile', { by: p.id, vfx: o.vfx || 'energy', x: x, y: y });
  }

  function spawnHazard(w, p, o) {
    var h = {
      owner: p.id, x: o.x !== undefined ? o.x : p.x + p.facing * 120,
      y: o.y !== undefined ? o.y : A.groundY,
      r: o.radius || 100,
      damage: (o.damage || 8) * damageMul(p),
      life: o.life || o.duration || 5,
      t: 0, tick: 0, interval: o.interval || 0.5,
      effect: o.effect || null,
      slow: o.slow || 0,
      blockable: o.blockable !== false,
      guardBreak: !!o.guardBreak,
      vfx: o.vfx || 'gas',
      color: o.color || char(p).color,
      delayed: o.delayed || false,
      delay: o.delay || 0,
      detonated: false,
      hit: {}
    };
    w.hazards.push(h);
    effect(w, 'place', h.x, h.y, { r: h.r, color: h.color, dur: 0.4 });
    return h;
  }

  function areaDamage(w, attacker, o) {
    var radius = o.radius || 150;
    w.players.forEach(function (t) {
      if (t.id === attacker.id || !t.alive) return;
      var d = dist(t.x, t.y, o.x, o.y);
      if (d > radius) return;
      if (o.cone && !inArc(attacker, t.x, t.y, radius, o.cone)) return;
      var kb = (o.launch || 260);
      dealDamage(w, attacker, t, o.damage, {
        blockable: o.blockable !== false,
        guardBreak: !!o.guardBreak,
        unblockable: !!o.unblockable,
        effect: o.effect,
        effectDur: o.effectDur || 1.5,
        blind: o.blind || 0,
        kbX: (t.x - attacker.x >= 0 ? 1 : -1) * kb,
        kbY: o.up ? -kb * (o.launchMul || 1) : (o.up ? -kb : -80),
        heavy: !!o.guardBreak || o.damage > 18,
        melee: !!o.melee
      });
    });
  }

  function executeAbility(w, p, slot) {
    var s = skill(p, slot);
    if (!s) return;
    var c = char(p);
    var dir = p.facing;
    emit(w, 'skill', { by: p.id, slot: slot + 1, name: s.name, vfx: s.vfx, x: p.x, y: p.y });

    switch (s.kind) {
      case 'melee':
        startAttack(p, {
          kind: 'ability', dur: s.hits > 1 ? 0.16 * s.hits + 0.12 : 0.36,
          active: [0.06, s.hits > 1 ? 0.16 * s.hits : 0.24],
          data: {
            ability: s, pulses: s.hits || 1,
            range: s.range || 110, arc: s.arc || 0.9,
            damage: s.damage || 10, stun: s.stun || 0.25,
            guardBreak: !!s.guardBreak, blockable: s.blockable !== false,
            unblockable: !!s.unblockable,
            knockback: s.knockback || 1, pull: !!s.pull,
            vfx: s.vfx, heavy: !!s.guardBreak || s.damage > 18
          }
        });
        break;

      case 'projectile':
        (function () {
          var count = s.count || 1;
          for (var i = 0; i < count; i++) {
            var spread = (s.spread || 0) * (i - (count - 1) / 2);
            spawnProjectile(w, p, {
              angle: spread, speed: s.speed || 1000, size: s.size || 12,
              damage: s.damage || 10, life: s.life || 1.5,
              blockable: s.blockable !== false, effect: s.effect,
              effectDur: s.effectDur || 1.6,
              bullet: !!s.bullet, spicy: false,
              vfx: s.vfx || 'energy', color: c.accent,
              rise: !!s.rise, y: s.rise ? A.groundY - 240 : undefined
            });
          }
        })();
        break;

      case 'dashStrike':
        startAttack(p, {
          kind: 'dashStrike', dur: s.duration || 0.3, active: [0, s.duration || 0.3],
          data: {
            ability: s, speed: (s.speed || 1.5) * c.dashSpeed * 0.75,
            damage: s.damage || 15, radius: 82,
            guardBreak: !!s.guardBreak, blockable: s.blockable !== false,
            trail: s.trail, reverse: !!s.reverse, zip: !!s.zip,
            launch: !!s.launch, vfx: s.vfx
          }
        });
        p.iFrames = Math.max(p.iFrames, 0.1);
        break;

      case 'counter':
        p.counter = {
          t: s.duration || 1,
          kind: 'counter',
          data: { damage: s.damage || 16, guardBreak: !!s.guardBreak, vanish: !!s.vanish, vfx: s.vfx }
        };
        effect(w, 'stance', p.x, p.y - 50, { color: c.accent, r: 70, dur: s.duration || 1 });
        break;

      case 'hazard':
        spawnHazard(w, p, {
          x: p.x + dir * (s.castRange || 150), y: A.groundY,
          radius: s.radius || 100, damage: s.damage || 8,
          life: s.duration || 5, interval: s.interval || 0.5,
          effect: s.effect, slow: s.slow || 0,
          guardBreak: !!s.guardBreak, blockable: s.blockable !== false,
          vfx: s.vfx, color: c.color
        });
        break;

      case 'heal':
        heal(w, p, s.amount || 15);
        if (s.armor) p.buff.armor = Math.max(p.buff.armor, s.armor);
        effect(w, 'aura', p.x, p.y - 40, { color: '#ffcf7a', r: 90, dur: 0.7 });
        break;

      case 'buff':
        if (s.speed) p.buff.speed = Math.max(p.buff.speed, s.speed * 3);
        if (s.damage) p.buff.damage = Math.max(p.buff.damage, s.damage);
        if (s.armor) p.buff.armor = Math.max(p.buff.armor, s.armor);
        break;

      case 'grab':
        startAttack(p, {
          kind: 'grab', dur: s.duration || 0.8, active: [0.08, s.duration || 0.8],
          data: {
            ability: s, damage: s.damage || 25,
            charge: !!s.charge, slam: !!s.slam,
            radius: 90, vfx: s.vfx, thrown: false
          }
        });
        p.iFrames = Math.max(p.iFrames, 0.18);
        break;

      case 'shockwave':
        effect(w, 'ring', p.x, A.groundY, { color: c.accent, r: s.radius || 180, dur: 0.5 });
        w.shake = Math.max(w.shake, 14);
        areaDamage(w, p, {
          x: p.x, y: p.y, radius: s.radius || 180,
          damage: s.damage || 20, guardBreak: !!s.guardBreak,
          up: !!s.launch, launch: 520 * (s.launch || 1),
          vfx: s.vfx, melee: false
        });
        break;

      case 'stance':
        p.counter = {
          t: s.duration || 1.2, kind: 'stance',
          data: { reflect: !!s.reflect, reflectMul: s.reflectMul || 2, armor: !!s.armor, vfx: s.vfx }
        };
        if (s.armor) p.buff.armor = Math.max(p.buff.armor, s.duration || 1.2);
        effect(w, 'stance', p.x, p.y - 50, { color: c.accent, r: 92, dur: s.duration || 1.2 });
        break;

      case 'aura':
        effect(w, 'aura', p.x, p.y - 20, { color: c.accent, r: s.radius || 200, dur: s.duration || 1 });
        areaDamage(w, p, {
          x: p.x, y: p.y, radius: s.radius || 200, cone: s.cone || Math.PI * 2,
          damage: s.damage || 8, blockable: s.blockable !== false,
          effect: s.effect, effectDur: s.duration || 1.5,
          blind: s.effect === 'blind' ? 1.8 : 0,
          kbX: 0, kbY: -60, melee: false
        });
        break;

      case 'freeze':
        w.freezeT = s.duration || 4;
        w.freezeOwner = p.id;
        effect(w, 'timeStop', 0, 0, { color: '#9fd4ff', r: A.width, dur: s.duration || 4 });
        emit(w, 'timeStop', { by: p.id, duration: s.duration || 4 });
        break;

      case 'meteor':
        spawnHazard(w, p, {
          x: p.x + dir * (s.castRange || 220), y: A.groundY,
          radius: s.radius || 200, damage: s.damage || 50,
          life: (s.delay || 1) + 0.6, interval: 99,
          guardBreak: !!s.guardBreak, vfx: s.vfx, color: c.accent,
          delayed: true, delay: s.delay || 1
        });
        effect(w, 'meteorWarn', p.x + dir * (s.castRange || 220), A.groundY, { r: s.radius || 200, color: c.accent, dur: s.delay || 1 });
        break;

      case 'barrage':
        startAttack(p, {
          kind: 'barrage', dur: (s.interval || 0.07) * (s.hits || 8) + 0.15,
          active: [0.02, (s.interval || 0.07) * (s.hits || 8)],
          data: {
            ability: s, pulses: s.hits || 8, interval: s.interval || 0.07,
            damage: s.damage || 7, range: s.range || 280, arc: 0.35,
            stun: 0.1, vfx: s.vfx, blockable: true
          }
        });
        break;

      case 'vault':
        p.vy = -R.jumpVelocity * 1.25;
        p.onGround = false;
        p.jumps = 2;
        effect(w, 'ring', p.x, A.groundY, { color: c.accent, r: s.radius || 150, dur: 0.4 });
        areaDamage(w, p, {
          x: p.x, y: p.y, radius: s.radius || 150,
          damage: s.damage || 14, up: true, launch: 480 * (s.launch || 1),
          blockable: s.blockable !== false, vfx: s.vfx
        });
        if (s.shockwave) p.pendingLandingSlam = { radius: 260, damage: 20 };
        break;

      case 'shield':
        p.counter = {
          t: s.duration || 2, kind: 'shield',
          data: { reflect: !!s.reflect, vfx: s.vfx }
        };
        effect(w, 'stance', p.x, p.y - 50, { color: c.accent, r: 80, dur: s.duration || 2 });
        break;

      case 'teleportDash':
        (function () {
          var d = s.distance || 280;
          var dx = dir, dy = 0;
          if (p.eff.slow > 0) { dx *= 0.8; }
          effect(w, 'smoke', p.x, p.y - 40, { color: '#b8f5d0', r: 70, dur: 0.45 });
          p.x = clamp(p.x + dx * d, A.leftWall + 30, A.rightWall - 30);
          p.iFrames = Math.max(p.iFrames, s.iFrames || 0.4);
          effect(w, 'smoke', p.x, p.y - 40, { color: '#b8f5d0', r: 90, dur: 0.6 });
        })();
        break;
    }
  }

  function activateAwakening(w, p) {
    var c = char(p);
    var a = c.awakening;
    p.awakening = 0;
    p.awActive = true;
    p.awT = a.duration || R.awakenDuration;
    p.awBoost.speed = a.speedMul || 1.2;
    p.awBoost.damage = a.damageMul || 1.25;
    p.cooldowns = [0, 0, 0, 0];
    heal(w, p, p.maxHp * R.awakenHeal);
    effect(w, 'awakening', p.x, p.y - 60, { color: a.colors.aura, r: 260, dur: 1.4, text: a.name });
    effect(w, 'aura', p.x, p.y - 40, { color: a.colors.aura, r: 220, dur: a.duration || 28 });
    w.shake = 24;
    emit(w, 'awakening', { by: p.id, name: a.name, quote: a.quote, duration: a.duration || 28 });
    if (a.freeze) {
      w.freezeT = a.freeze;
      w.freezeOwner = p.id;
      effect(w, 'timeStop', 0, 0, { color: '#9fd4ff', r: A.width, dur: a.freeze });
      emit(w, 'timeStop', { by: p.id, duration: a.freeze });
    }
  }

  function updateAttack(w, p) {
    var at = p.attack;
    if (!at) return;
    at.t += DT;
    var d = at.data;

    if (at.kind === 'dashStrike') {
      var mult = d.reverse ? -0.55 : 1;
      p.vx = d.speed * p.facing * mult;
      if (d.zip && !d.zipTarget) {
        var zipTarget = null, best = 9999;
        w.players.forEach(function (t) {
          if (t.id === p.id || !t.alive) return;
          var dd = dist(t.x, t.y, p.x, p.y);
          if (dd < 360 && dd < best) { best = dd; zipTarget = t; }
        });
        if (zipTarget) {
          d.zipTarget = zipTarget.id;
          p.x = zipTarget.x - p.facing * 70;
          effect(w, 'spark', p.x, p.y - 50, { color: '#fff', r: 50, dur: 0.3 });
        }
      }
      if (d.trail && Math.random() < 0.5) {
        spawnHazard(w, p, {
          x: p.x - p.facing * 20, y: p.y - 20, radius: 66, damage: 5,
          life: 2.6, interval: 0.5, effect: d.trail === 'gas' ? 'slow' : null,
          vfx: d.trail, color: d.trail === 'gas' ? '#8ef0b4' : '#ffb648'
        });
      }
      w.players.forEach(function (t) {
        if (t.id === p.id || !t.alive || at.hitSet[t.id]) return;
        if (dist(t.x, t.y - 40, p.x + p.facing * 60, p.y - 50) < d.radius) {
          at.hitSet[t.id] = true;
          dealDamage(w, p, t, d.damage, {
            blockable: d.blockable, guardBreak: d.guardBreak,
            kbX: p.facing * (d.launch ? 520 : 420), kbY: d.launch ? -560 : -140,
            stun: d.guardBreak ? 0.55 : 0.28, heavy: true,
            effect: d.trail === 'gas' ? 'slow' : null, effectDur: 1.8
          });
        }
      });
    } else if (at.kind === 'grab') {
      if (d.charge) p.vx = p.facing * 700;
      w.players.forEach(function (t) {
        if (t.id === p.id || !t.alive || at.hitSet[t.id] || d.thrown) return;
        if (dist(t.x, t.y - 40, p.x + p.facing * 60, p.y - 50) < d.radius) {
          at.hitSet[t.id] = true;
          d.thrown = true;
          d.target = t.id;
          effect(w, 'grab', t.x, t.y - 50, { color: '#fff3a8', r: 70, dur: 0.7 });
          dealDamage(w, p, t, d.damage, {
            blockable: false, unblockable: true,
            kbX: p.facing * 800, kbY: d.slam ? -180 : -420,
            stun: 0.9, heavy: true
          });
        }
      });
    } else if (at.kind === 'barrage') {
      var idx = Math.floor((at.t - at.active[0]) / d.interval);
      if (idx > at.pulse && idx < d.pulses && at.t >= at.active[0]) {
        at.pulse = idx;
        effect(w, 'starTrail', p.x + p.facing * 120, p.y - 60, { color: '#dbe2ff', r: 30, dur: 0.25, facing: p.facing });
        w.players.forEach(function (t) {
          if (t.id === p.id || !t.alive) return;
          if (inArc(p, t.x, t.y, d.range, d.arc)) {
            dealDamage(w, p, t, d.damage, {
              blockable: d.blockable, stun: 0.08,
              kbX: p.facing * 60, kbY: -20, heavy: false
            });
          }
        });
      }
    } else {
      // melee / ability / M1
      var isM1 = at.kind === 'm1';
      var pulses = isM1 ? 1 : (d.pulses || 1);
      if (at.t >= at.active[0] && at.t <= at.active[1]) {
        var pulseIndex = pulses > 1
          ? Math.min(pulses - 1, Math.floor((at.t - at.active[0]) / ((at.active[1] - at.active[0]) / pulses)))
          : 0;
        if (pulseIndex !== at.pulse) {
          at.pulse = pulseIndex;
          at.hitSet = {};
        }
        w.players.forEach(function (t) {
          if (t.id === p.id || !t.alive || at.hitSet[t.id]) return;
          var range = isM1 ? char(p).reach + (p.charId === 'samer' ? 46 : 0) : d.range;
          var arc = isM1 ? 0.85 : d.arc;
          if (!inArc(p, t.x, t.y, range, arc)) return;
          at.hitSet[t.id] = true;

          if (isM1) {
            var index = d.index;
            var dmg = 4 + index * 2;
            var finisher = index === 5;
            var launch = finisher && d.uptilt;
            dealDamage(w, p, t, dmg, {
              blockable: true, stun: finisher ? 0.4 : 0.14,
              kbX: finisher && !launch ? p.facing * 560 : p.facing * 110,
              kbY: launch ? -720 : (finisher ? -120 : -30),
              heavy: finisher, melee: true
            });
            if (finisher) {
              effect(w, 'finish', p.x + p.facing * 70, p.y - 60, { color: '#fff', r: 60, dur: 0.4 });
              w.shake = Math.max(w.shake, 18);
            }
          } else {
            dealDamage(w, p, t, d.damage, {
              blockable: d.blockable, guardBreak: d.guardBreak,
              unblockable: d.unblockable, stun: d.stun || 0.25,
              kbX: p.facing * 200 * (d.knockback || 1),
              kbY: d.guardBreak ? -240 : -80,
              effect: d.effect, blind: d.blind,
              heavy: d.heavy, melee: true
            });
            if (d.pull && t.alive) t.vx += -p.facing * 320;
            effect(w, 'slash', p.x + p.facing * (d.range * 0.6), p.y - 60, {
              color: d.vfx === 'flame' ? '#ff9c4a' : '#ffffff', r: 70, dur: 0.24, facing: p.facing
            });
          }
        });
      }
    }

    if (at.t >= at.dur) {
      p.attack = null;
      if (isM1) p.comboT = R.comboWindow;
    }
  }

  function updateInput(w, p, bits) {
    bits = bits || 0;
    var pressed = bits & ~p.prevInput;
    p.prevInput = bits;
    if (!p.alive || p.stun > 0) { p.blockHeld = false; return; }

    var frozen = w.freezeT > 0 && w.freezeOwner !== p.id;
    if (frozen) { p.vx = 0; p.vy = 0; p.blockHeld = false; return; }

    p.blockHeld = !!(bits & I.BLOCK) && !p.attack;
    var left = !!(bits & I.LEFT), right = !!(bits & I.RIGHT);
    var up = !!(bits & I.UP), down = !!(bits & I.DOWN);
    var dir = (right ? 1 : 0) - (left ? 1 : 0);
    var sprint = !!(bits & I.SPRINT);

    if (w.introT > 0) {
      if (dir !== 0) p.vx = approach(p.vx, dir * char(p).walk * speedMul(p), 1800 * DT);
      return;
    }

    if ((pressed & I.DASH) && p.dashCd <= 0 && p.dashT <= 0) {
      var dx = dir, dy = 0;
      if (up && !down) { dx = 0; dy = -1; }
      else if (down && !up) { dx = 0; dy = 1; }
      else if (dir === 0) dx = p.facing;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      p.dashDir = { x: dx / len, y: dy / len };
      p.dashT = R.dashDuration;
      p.dashCd = R.dashCooldown;
      p.iFrames = Math.max(p.iFrames, R.dashIFrames);
      effect(w, 'dash', p.x, p.y - 40, { color: char(p).accent, r: 44, dur: 0.3, facing: p.facing });
      emit(w, 'dash', { by: p.id, x: p.x, y: p.y, dirX: p.dashDir.x, dirY: p.dashDir.y });
    }

    if ((pressed & I.JUMP) && p.dashT <= 0) {
      if (p.onGround) {
        p.vy = -R.jumpVelocity;
        p.onGround = false;
        p.jumps = 1;
      } else if (p.jumps < 2) {
        p.vy = -R.doubleJumpVelocity;
        p.jumps = 2;
        if (p.charId === 'muteb') {
          effect(w, 'gasBurst', p.x, p.y + 20, { color: '#8ef0b4', r: 110, dur: 0.6 });
          w.players.forEach(function (t) {
            if (t.id !== p.id && t.alive && dist(t.x, t.y, p.x, p.y + 30) < 150) {
              dealDamage(w, p, t, 6, {
                blockable: false, stun: 0.2,
                kbX: (t.x - p.x >= 0 ? 1 : -1) * 160, kbY: -300,
                effect: 'slow', effectDur: 1.2
              });
            }
          });
          emit(w, 'jetstream', { by: p.id, x: p.x, y: p.y });
        }
      }
    }

    var canAct = !p.attack && !p.blockHeld;
    if ((pressed & I.M1) && canAct) {
      var index = (p.comboT > 0 && p.combo < 5) ? p.combo + 1 : 1;
      p.combo = index;
      p.comboT = 0;
      startAttack(p, {
        kind: 'm1', dur: 0.3 + index * 0.02, active: [0.05, 0.17 + index * 0.01],
        data: { index: index, uptilt: !!(bits & I.JUMP) && index === 5 }
      });
      emit(w, 'm1', { by: p.id, index: index, x: p.x, y: p.y });
    }

    var slots = [I.S1, I.S2, I.S3, I.S4];
    for (var i = 0; i < 4; i++) {
      if ((pressed & slots[i]) && p.cooldowns[i] <= 0 && canAct) {
        var sk = skill(p, i);
        if (!sk) continue;
        p.cooldowns[i] = sk.cd || 5;
        executeAbility(w, p, i);
      }
    }

    if ((pressed & I.AWAKEN) && p.awakening >= 100 && !p.awActive) activateAwakening(w, p);

    if (dir !== 0 && !p.attack && p.dashT <= 0) p.facing = dir;

    var targetSpeed = char(p).walk * speedMul(p) * (sprint ? R.baseSprintMul : 1);
    if (p.attack) targetSpeed *= 0.35;
    if (p.blockHeld) targetSpeed *= 0.42;
    if (p.eff.snare > 0) targetSpeed = 0;
    p.vx = approach(p.vx, dir * targetSpeed, 2600 * DT);
  }

  function updateTimers(w, p) {
    var i;
    for (i = 0; i < 4; i++) p.cooldowns[i] = Math.max(0, p.cooldowns[i] - DT);
    p.iFrames = Math.max(0, p.iFrames - DT);
    p.hitLock = Math.max(0, p.hitLock - DT);
    p.stun = Math.max(0, p.stun - DT);
    p.dashCd = Math.max(0, p.dashCd - DT);
    p.comboT = Math.max(0, p.comboT - DT);
    if (p.comboT <= 0) p.combo = 0;
    if (p.counter) { p.counter.t -= DT; if (p.counter.t <= 0) p.counter = null; }
    Object.keys(p.eff).forEach(function (k) { p.eff[k] = Math.max(0, p.eff[k] - DT); });
    Object.keys(p.buff).forEach(function (k) { p.buff[k] = Math.max(0, p.buff[k] - DT); });

    if (p.eff.burn > 0 && Math.random() < 0.12) {
      p.hp = Math.max(0, p.hp - 1.2);
      effect(w, 'burnTick', p.x, p.y - 40, { color: '#ff9c4a', text: '1', dur: 0.4 });
      if (p.hp <= 0) ko(w, p.lastHitBy ? w.players.find(function (x) { return x.id === p.lastHitBy; }) : null, p);
    }

    if (p.blockHeld) p.guard = Math.max(0, p.guard - 7 * DT);
    else p.guard = Math.min(R.guardMax, p.guard + R.blockRegenPerSec * DT);

    if (p.awActive) {
      p.awT -= DT;
      if (p.awT <= 0) {
        p.awActive = false;
        p.awBoost.speed = 1;
        p.awBoost.damage = 1;
        p.cooldowns = [0, 0, 0, 0];
        effect(w, 'revert', p.x, p.y - 40, { color: '#fff', r: 100, dur: 0.5 });
        emit(w, 'awakeningEnd', { by: p.id });
      }
    }

    if (!p.alive && p.respawnT > 0) {
      p.respawnT -= DT;
      if (p.respawnT <= 0) {
        p.alive = true;
        p.hp = p.maxHp;
        p.guard = R.guardMax;
        p.stun = 0;
        p.eff = { burn: 0, slow: 0, snare: 0, blind: 0, ice: 0 };
        p.x = p.spawnX;
        p.y = A.groundY;
        p.vx = 0; p.vy = 0;
        p.iFrames = 1.2;
        p.pendingDamage = 0;
        effect(w, 'respawn', p.x, p.y - 40, { color: '#fff', r: 100, dur: 0.7 });
      }
    }
  }

  function updatePhysics(w, p) {
    if (!p.alive || p.stun > 0 && p.hitLock > 0) { /* still allow knockback drift */ }

    var frozen = w.freezeT > 0 && w.freezeOwner !== p.id;
    if (frozen) { p.vx = 0; p.vy = 0; return; }

    if (p.dashT > 0) {
      p.dashT -= DT;
      p.vx = p.dashDir.x * (p.dashDir.x !== 0 ? char(p).dashSpeed * speedMul(p) : 0);
      p.vy = p.dashDir.y * (p.dashDir.y !== 0 ? char(p).dashSpeed * 0.8 : 0);
    } else {
      p.vy += R.gravity * DT;
    }
    p.vy = clamp(p.vy, -1600, 1800);

    var nx = p.x + p.vx * DT;
    var ny = p.y + p.vy * DT;

    if (nx < A.leftWall) { nx = A.leftWall; if (p.vx < -350) slam(w, p, 'wall'); p.vx *= -0.25; }
    if (nx > A.rightWall) { nx = A.rightWall; if (p.vx > 350) slam(w, p, 'wall'); p.vx *= -0.25; }
    p.x = nx;
    p.y = ny;

    if (p.y >= A.groundY) {
      var impact = p.vy;
      p.y = A.groundY;
      p.vy = 0;
      if (!p.onGround) {
        p.onGround = true;
        p.jumps = 0;
        if (impact > 780) slam(w, p, 'ground');
        if (p.pendingLandingSlam) {
          var s = p.pendingLandingSlam;
          p.pendingLandingSlam = null;
          effect(w, 'ring', p.x, A.groundY, { color: '#ffe07a', r: s.radius, dur: 0.5 });
          areaDamage(w, p, { x: p.x, y: p.y, radius: s.radius, damage: s.damage, up: true, launch: 380 });
          w.shake = Math.max(w.shake, 18);
        }
      }
    } else {
      p.onGround = false;
    }
    if (p.y < A.ceilY) { p.y = A.ceilY; p.vy = Math.max(0, p.vy); }

    if (Math.abs(p.vx) > 20 && p.onGround) p.walkPhase += Math.abs(p.vx) * DT * 0.035;
  }

  function slam(w, p, kind) {
    effect(w, 'slam', p.x, p.y, { color: '#ffd166', r: 60, dur: 0.35 });
    w.shake = Math.max(w.shake, 12);
    emit(w, 'slam', { by: p.id, kind: kind, x: p.x, y: p.y });
  }

  function updateProjectiles(w) {
    for (var i = w.projectiles.length - 1; i >= 0; i--) {
      var pr = w.projectiles[i];
      pr.t += DT;
      pr.x += pr.vx * DT;
      pr.y += pr.vy * DT;
      pr.vy += 260 * DT;
      var remove = pr.t >= pr.life || pr.x < A.leftWall || pr.x > A.rightWall || pr.y > A.groundY + 20;

      if (!remove) {
        w.players.forEach(function (t) {
          if (pr.hit[t.id] || t.id === pr.owner || !t.alive) return;
          if (dist(pr.x, pr.y, t.x, t.y - 45) < pr.r + 34) {
            pr.hit[t.id] = true;
            var owner = w.players.find(function (o) { return o.id === pr.owner; });
            if (!owner) return;
            if (t.counter && t.counter.t > 0 && t.counter.data && t.counter.data.reflect && pr.reflectable) {
              pr.owner = t.id;
              pr.vx = -pr.vx * (t.counter.data.reflectMul || 2);
              pr.vy = -pr.vy * (t.counter.data.reflectMul || 2);
              pr.hit = {};
              t.counter.t = 0;
              effect(w, 'reflect', t.x, t.y - 50, { color: '#fff3a8', r: 70, dur: 0.4 });
              emit(w, 'reflect', { by: t.id, x: t.x, y: t.y });
              return;
            }
            dealDamage(w, owner, t, pr.damage, {
              blockable: pr.blockable, guardBreak: pr.guardBreak,
              effect: pr.effect, effectDur: pr.effectDur,
              kbX: Math.sign(pr.vx) * 260, kbY: -70,
              heavy: pr.damage > 18 || pr.guardBreak,
              stun: 0.2
            });
            if (!pr.pierce) remove = true;
          }
        });
      }
      if (remove) w.projectiles.splice(i, 1);
    }
  }

  function updateHazards(w) {
    for (var i = w.hazards.length - 1; i >= 0; i--) {
      var h = w.hazards[i];
      h.t += DT;
      if (h.delayed && !h.detonated && h.t >= h.delay) {
        h.detonated = true;
        effect(w, 'explosion', h.x, h.y, { color: h.color, r: h.r, dur: 0.6 });
        effect(w, 'ring', h.x, h.y, { color: h.color, r: h.r, dur: 0.5 });
        w.shake = Math.max(w.shake, 22);
        w.hitstop = Math.max(w.hitstop, 0.1);
        emit(w, 'explosion', { by: h.owner, x: h.x, y: h.y, vfx: h.vfx });
        var owner = w.players.find(function (o) { return o.id === h.owner; });
        if (owner) areaDamage(w, owner, {
          x: h.x, y: h.y, radius: h.r, damage: h.damage,
          guardBreak: h.guardBreak, up: true, launch: 520
        });
      }
      if (!h.detonated) {
        h.tick += DT;
        if (h.tick >= h.interval) {
          h.tick = 0;
          var owner2 = w.players.find(function (o) { return o.id === h.owner; });
          w.players.forEach(function (t) {
            if (t.id === h.owner || !t.alive || h.hit[t.id]) return;
            if (dist(t.x, t.y, h.x, h.y) > h.r) return;
            if (owner2) dealDamage(w, owner2, t, h.damage, {
              blockable: h.blockable, guardBreak: h.guardBreak,
              effect: h.effect, effectDur: 1.4,
              kbX: (t.x >= h.x ? 1 : -1) * 120, kbY: -70,
              stun: h.effect === 'snare' ? 0.7 : 0.12,
              heavy: h.guardBreak || h.damage > 14
            });
            if (h.effect !== 'snare' || Math.random() < 0.25) h.hit[t.id] = true;
            if (h.slow) applyStatus(t, 'slow', 1.2);
          });
        }
      }
      if (h.t >= h.life) w.hazards.splice(i, 1);
    }
  }

  function updateEffects(w) {
    for (var i = w.effects.length - 1; i >= 0; i--) {
      var e = w.effects[i];
      e.t += DT;
      e.x += e.vx * DT;
      e.y += e.vy * DT;
      e.vy += 160 * DT;
      if (e.t >= e.dur) w.effects.splice(i, 1);
    }
  }

  function step(w, inputs) {
    if (w.result) return w;
    w.tick++;
    var dt = DT;

    if (w.hitstop > 0) {
      w.hitstop -= dt;
      updateEffects(w);
      return w;
    }

    if (w.introT > 0) w.introT -= dt;
    w.timeLeft = Math.max(0, w.timeLeft - dt);
    if (w.freezeT > 0) {
      w.freezeT -= dt;
      if (w.freezeT <= 0) {
        w.players.forEach(function (p) {
          if (p.pendingDamage > 0) {
            p.hp = Math.max(0, p.hp - p.pendingDamage);
            effect(w, 'hit', p.x, p.y - 50, { color: '#9fd4ff', text: Math.round(p.pendingDamage), dur: 0.8 });
            p.pendingDamage = 0;
            if (p.hp <= 0) ko(w, w.players.find(function (o) { return o.id === w.freezeOwner; }) || null, p);
          }
        });
        w.freezeOwner = null;
        emit(w, 'timeResume', {});
      }
    }
    w.shake = Math.max(0, w.shake - dt * 55);

    w.players.forEach(function (p) { updateTimers(w, p); });
    w.players.forEach(function (p) { updateInput(w, p, inputs && inputs[p.id]); });
    w.players.forEach(function (p) { updateAttack(w, p); });
    w.players.forEach(function (p) { updatePhysics(w, p); });
    updateProjectiles(w);
    updateHazards(w);
    updateEffects(w);

    if (w.timeLeft <= 0 && !w.result) {
      var alive = w.players.filter(function (p) { return p.alive; });
      alive.sort(function (a, b) { return b.hp - a.hp || b.kills - a.kills; });
      w.result = { winner: alive[0] ? alive[0].id : null, reason: 'time' };
    }
    return w;
  }

  function snapshot(w) {
    var events = w.events.slice();
    w.events.length = 0;
    return {
      tick: w.tick,
      mode: w.mode,
      phase: w.phase,
      introT: w.introT,
      timeLeft: w.timeLeft,
      freezeT: w.freezeT,
      freezeOwner: w.freezeOwner,
      shake: w.shake,
      hitstop: w.hitstop,
      result: w.result,
      players: w.players.map(function (p) {
        return {
          id: p.id, name: p.name, charId: p.charId,
          x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing,
          hp: p.hp, maxHp: p.maxHp, guard: p.guard, awakening: p.awakening,
          onGround: p.onGround, jumps: p.jumps, dashT: p.dashT, dashCd: p.dashCd,
          stun: p.stun, iFrames: p.iFrames, blockHeld: p.blockHeld,
          combo: p.combo, comboT: p.comboT,
          awActive: p.awActive, awT: p.awT,
          fullness: p.fullness,
          alive: p.alive, kills: p.kills, deaths: p.deaths,
          attack: p.attack ? { kind: p.attack.kind, index: p.attack.data.index || 0, t: p.attack.t, dur: p.attack.dur } : null,
          cooldowns: p.cooldowns.slice(),
          eff: { burn: p.eff.burn, slow: p.eff.slow, snare: p.eff.snare, blind: p.eff.blind, ice: p.eff.ice },
          counter: p.counter ? { t: p.counter.t, kind: p.counter.kind } : null
        };
      }),
      projectiles: w.projectiles.map(function (p) {
        return { x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, vfx: p.vfx, color: p.color, owner: p.owner };
      }),
      hazards: w.hazards.map(function (h) {
        return { x: h.x, y: h.y, r: h.r, vfx: h.vfx, color: h.color, t: h.t, life: h.life, delayed: h.delayed, delay: h.delay, detonated: h.detonated };
      }),
      effects: w.effects.map(function (e) {
        return { type: e.type, x: e.x, y: e.y, r: e.r, color: e.color, text: e.text, t: e.t, dur: e.dur, facing: e.facing };
      }),
      events: events
    };
  }

  return {
    createWorld: createWorld,
    step: step,
    snapshot: snapshot,
    makePlayer: makePlayer,
    dealDamage: dealDamage,
    constants: { arena: A, rules: R, input: I }
  };
});
