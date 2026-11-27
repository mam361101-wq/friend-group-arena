/* Canvas renderer: arena, fighters, VFX and character portraits. */
(function () {
  'use strict';
  var D = window.ABA, A = D.ARENA;
  var W = 1280, H = 720;
  var canvas, ctx;
  var prev = null, curr = null, recvAt = 0;
  var SNAP_MS = 1000 / 20;
  var frameTime = 0;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function glow(c, color, blur) { c.shadowColor = color; c.shadowBlur = blur; }

  function init(el) { canvas = el; ctx = canvas.getContext('2d'); }

  function setSnapshot(s) {
    if (curr && s && s.tick > curr.tick) prev = curr;
    else prev = prev || s;
    curr = s;
    recvAt = performance.now();
  }
  function clear() { prev = null; curr = null; }

  function interpPlayer(s) {
    var alpha = clamp((performance.now() - recvAt) / SNAP_MS, 0, 1);
    var out = [];
    if (!s) return out;
    s.players.forEach(function (p, i) {
      var old = prev && prev.players.find(function (q) { return q.id === p.id; });
      out.push({
        p: p,
        x: old ? lerp(old.x, p.x, alpha) : p.x,
        y: old ? lerp(old.y, p.y, alpha) : p.y,
        vx: p.vx
      });
    });
    return out;
  }

  function drawBackground(cam, s) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#111a35'); g.addColorStop(0.48, '#1b2344'); g.addColorStop(0.75, '#302043'); g.addColorStop(1, '#0b0d18');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // stars
    ctx.save();
    for (var i = 0; i < 70; i++) {
      var sx = ((i * 137.5 - cam.x * 0.08) % (W + 60) + W + 60) % (W + 60) - 30;
      var sy = 30 + (i * 53) % 260;
      ctx.globalAlpha = 0.25 + (i % 5) * 0.12;
      ctx.fillStyle = '#dbe8ff';
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();

    // distant skyline
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (var b = 0; b < 34; b++) {
      var bx = ((b * 96 - cam.x * 0.22) % (W + 200) + W + 200) % (W + 200) - 100;
      var bh = 90 + ((b * 71) % 170);
      ctx.fillStyle = b % 3 === 0 ? '#171d38' : '#1d2445';
      ctx.fillRect(bx, 420 - bh, 74, bh + 200);
      ctx.fillStyle = 'rgba(124,200,255,.14)';
      for (var wy = 0; wy < bh - 20; wy += 22) {
        for (var wx = 0; wx < 60; wx += 20) {
          if ((b + wy + wx) % 4 === 0) ctx.fillRect(bx + 8 + wx, 420 - bh + 10 + wy, 7, 9);
        }
      }
    }
    ctx.restore();

    // neon horizon
    var hg = ctx.createLinearGradient(0, 360, 0, 470);
    hg.addColorStop(0, 'rgba(124,247,196,0)');
    hg.addColorStop(1, 'rgba(124,247,196,.13)');
    ctx.fillStyle = hg; ctx.fillRect(0, 360, W, 130);

    // arena platform
    var floorY = A.groundY - cam.y;
    ctx.save();
    ctx.fillStyle = '#0d1222';
    ctx.beginPath();
    ctx.moveTo(-cam.x - 200, floorY);
    ctx.lineTo(A.width + 200 - cam.x, floorY);
    ctx.lineTo(W + 200, H + 100);
    ctx.lineTo(-200, H + 100);
    ctx.closePath(); ctx.fill();

    var fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, '#202d45'); fg.addColorStop(0.25, '#131a2b'); fg.addColorStop(1, '#080b14');
    ctx.fillStyle = fg; ctx.fillRect(0, floorY, W, H - floorY);

    ctx.strokeStyle = 'rgba(124,247,196,.22)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, floorY + 1); ctx.lineTo(W, floorY + 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,170,230,.07)'; ctx.lineWidth = 1;
    for (var l = 0; l < 14; l++) {
      var ly = floorY + Math.pow(l / 14, 1.7) * (H - floorY) + 6;
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke();
    }
    for (var v = -6; v < 20; v++) {
      var vx = v * 110 - (cam.x * 0.5) % 110;
      ctx.beginPath(); ctx.moveTo(W / 2 + (vx - W / 2) * 0.25, floorY); ctx.lineTo(vx, H); ctx.stroke();
    }
    ctx.restore();

    // side walls
    var wl = A.leftWall - cam.x, wr = A.rightWall - cam.x;
    [wl, wr].forEach(function (x) {
      if (x < -60 || x > W + 60) return;
      var wg = ctx.createLinearGradient(x - 30, 0, x + 30, 0);
      wg.addColorStop(0, 'rgba(124,247,196,0)');
      wg.addColorStop(0.5, 'rgba(124,247,196,.20)');
      wg.addColorStop(1, 'rgba(124,247,196,0)');
      ctx.fillStyle = wg; ctx.fillRect(x - 30, floorY - 380, 60, 380);
      ctx.fillStyle = 'rgba(124,247,196,.5)'; ctx.fillRect(x - 2, floorY - 380, 4, 380);
    });

    if (s && s.freezeT > 0) {
      ctx.fillStyle = 'rgba(120,190,255,.14)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(190,225,255,.22)'; ctx.lineWidth = 2;
      for (var k = 0; k < 18; k++) {
        var ky = (k * 61 + frameTime * 40) % H;
        ctx.beginPath(); ctx.moveTo(0, ky); ctx.lineTo(W, ky); ctx.stroke();
      }
    }
  }

  function drawShadow(x, y, p) {
    var height = clamp(A.groundY - p.y, 0, 500);
    var scale = 1 - height / 900;
    ctx.save();
    ctx.globalAlpha = 0.42 * scale;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, A.groundY - camY + 4, 48 * scale, 12 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  var camY = 0;

  function hairShape(c, style, x, y, r, color, facing) {
    c.fillStyle = color;
    if (style === 'fluffy') {
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * Math.PI * 2;
        c.beginPath(); c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.42 - 4, r * 0.42, 0, Math.PI * 2); c.fill();
      }
      c.beginPath(); c.arc(x, y - 3, r * 0.86, Math.PI, Math.PI * 2); c.fill();
      // long fringe down to brows
      c.beginPath(); c.moveTo(x - r * 0.8, y - r * 0.15);
      c.quadraticCurveTo(x - r * 0.3, y + r * 0.75, x + r * 0.1, y + r * 0.55);
      c.quadraticCurveTo(x + r * 0.6, y + r * 0.7, x + r * 0.85, y - r * 0.1);
      c.closePath(); c.fill();
    } else if (style === 'afro') {
      c.beginPath(); c.arc(x, y - 10, r * 1.42, 0, Math.PI * 2); c.fill();
      for (var j = 0; j < 14; j++) {
        var ang = j / 14 * Math.PI * 2;
        c.beginPath(); c.arc(x + Math.cos(ang) * r * 1.2, y - 10 + Math.sin(ang) * r * 1.2, r * 0.34, 0, Math.PI * 2); c.fill();
      }
    } else if (style === 'medium') {
      c.beginPath(); c.arc(x, y - 5, r, Math.PI, Math.PI * 2); c.fill();
      c.fillRect(x - r * 0.95, y - 8, r * 1.9, r * 0.55);
      c.beginPath(); c.moveTo(x - r, y - 8); c.lineTo(x - r * 0.6, y + r * 0.8); c.lineTo(x - r * 0.2, y + r * 0.3); c.closePath(); c.fill();
    } else if (style === 'styled') {
      c.beginPath(); c.arc(x, y - 4, r * 0.92, Math.PI, Math.PI * 2); c.fill();
      for (var s = 0; s < 5; s++) {
        var sx = x - r * 0.8 + s * r * 0.4;
        c.beginPath(); c.moveTo(sx, y - r * 0.55); c.lineTo(sx + r * 0.28, y - r * 1.5); c.lineTo(sx + r * 0.45, y - r * 0.5); c.closePath(); c.fill();
      }
    } else {
      c.beginPath(); c.arc(x, y - 6, r * 0.92, Math.PI, Math.PI * 2); c.fill();
      c.fillRect(x - r * 0.9, y - 10, r * 1.8, r * 0.42);
    }
  }

  function drawFighter(c, p, ap, d, opts) {
    var ch = D.characterById(p.charId);
    var ap2 = ch.appearance;
    var x = ap.x, y = ap.y - camY;
    if (opts && opts.portrait) { x = opts.px; y = opts.py; }
    var facing = p.facing || 1;
    var build = { lean: 0.86, heavy: 1.16, huge: 1.38, skinnyfat: 1.02 }[ap2.build] || 1;
    var bw = 44 * build;
    var scale = opts && opts.scale ? opts.scale : 1;

    c.save();
    c.translate(x, y);
    c.scale(facing * scale, scale);

    if (p.awActive) {
      var a = ch.awakening;
      c.save();
      glow(c, a.colors.aura, 38);
      c.globalAlpha = 0.35 + Math.sin(frameTime * 7) * 0.1;
      c.fillStyle = a.colors.aura;
      c.beginPath(); c.ellipse(0, -78, 74 * build, 105, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      c.save();
      c.strokeStyle = a.colors.accent; c.globalAlpha = 0.7; c.lineWidth = 3;
      for (var ray = 0; ray < 8; ray++) {
        var ra = frameTime * 1.5 + ray * Math.PI / 4;
        c.beginPath();
        c.moveTo(Math.cos(ra) * 55, -78 + Math.sin(ra) * 80);
        c.lineTo(Math.cos(ra) * 92, -78 + Math.sin(ra) * 120);
        c.stroke();
      }
      c.restore();
    }

    var walk = p.vx ? Math.sin((opts && opts.walkPhase ? opts.walkPhase : frameTime * 10) * 1.6) * 10 : 0;
    var airborne = !p.onGround;
    var legSwing = airborne ? -14 : walk;

    // legs
    c.fillStyle = ap2.pants;
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2;
    rr(c, -bw * 0.42 + legSwing * 0.4, -62, bw * 0.36, 64, 8); c.fill(); c.stroke();
    rr(c, bw * 0.06 - legSwing * 0.4, -62, bw * 0.36, 64, 8); c.fill(); c.stroke();
    // shoes
    c.fillStyle = ap2.shoes;
    rr(c, -bw * 0.46 + legSwing * 0.4, -6, bw * 0.44, 10, 4); c.fill();
    rr(c, bw * 0.04 - legSwing * 0.4, -6, bw * 0.44, 10, 4); c.fill();

    // torso
    var shirt = p.awActive ? ch.awakening.colors.body : ap2.shirt;
    c.fillStyle = shirt;
    c.strokeStyle = 'rgba(0,0,0,.4)';
    rr(c, -bw / 2, -138, bw, 82, 14); c.fill(); c.stroke();
    if (ap2.jacket) {
      c.fillStyle = ap2.jacket;
      rr(c, -bw / 2 - 6, -136, 14, 74, 6); c.fill();
      rr(c, bw / 2 - 8, -136, 14, 74, 6); c.fill();
    }
    if (ap2.hoodie) {
      c.fillStyle = ap2.shirt;
      c.beginPath(); c.ellipse(0, -132, bw * 0.62, 26, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(0,0,0,.3)';
      c.beginPath(); c.ellipse(0, -128, bw * 0.36, 16, 0, 0, Math.PI * 2); c.fill();
    }
    if (ap2.graphic) {
      c.fillStyle = '#e9e9e9'; c.globalAlpha = 0.75;
      c.beginPath(); c.arc(0, -102, 13, 0, Math.PI * 2); c.fill();
      c.fillRect(-16, -96, 32, 5); c.globalAlpha = 1;
    }
    if (ap2.tracksuit) {
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-bw / 2, -100, bw, 4);
    }

    // arms / attack pose
    var atk = p.attack;
    var punch = atk && (atk.t > 0.03) ? 1 : 0;
    c.fillStyle = p.awActive ? ch.awakening.colors.body : ap2.skin;
    c.lineCap = 'round'; c.lineWidth = 11;
    c.beginPath();
    c.moveTo(-bw * 0.42, -128);
    c.lineTo(-bw * 0.55 - (punch ? 24 : 0), -128 + (punch ? 10 : 34) - legSwing * 0.2);
    c.stroke();
    c.beginPath();
    c.moveTo(bw * 0.42, -128);
    c.lineTo(bw * 0.55 + (punch ? 46 : 4), -128 + (punch ? 6 : 34) + legSwing * 0.2);
    c.stroke();

    // head
    c.fillStyle = ap2.skin;
    c.beginPath(); c.ellipse(0, -166, 30 * (build > 1.1 ? 1.08 : 1), 34, 0, 0, Math.PI * 2); c.fill();
    hairShape(c, ap2.hairStyle, 0, -182, 31, ap2.hair, facing);

    // eyes / glasses
    c.fillStyle = ap2.eyes;
    c.beginPath(); c.ellipse(9, -166, 3.2, 4.5, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(21, -166, 2.4, 4, 0, 0, Math.PI * 2); c.fill();
    if (ap2.glasses) {
      c.strokeStyle = '#20243a'; c.lineWidth = 2.5;
      rr(c, 4, -174, 14, 12, 4); c.stroke();
      rr(c, 21, -174, 14, 12, 4); c.stroke();
      c.beginPath(); c.moveTo(18, -169); c.lineTo(21, -169); c.stroke();
    }
    if (ap2.buckTeeth) {
      c.fillStyle = '#fffdf2'; c.strokeStyle = '#c9bb95'; c.lineWidth = 1.5;
      rr(c, 3, -150, 15, 30, 4); c.fill(); c.stroke();
      rr(c, 20, -150, 15, 30, 4); c.fill(); c.stroke();
    } else {
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2;
      c.beginPath(); c.arc(13, -151, 7, 0.15, Math.PI - 0.15); c.stroke();
    }

    // block / shield / counter states
    if (p.blockHeld || (p.counter && p.counter.kind === 'shield')) {
      c.strokeStyle = p.counter ? '#fff3a8' : '#7fd4ff';
      c.lineWidth = 5; glow(c, c.strokeStyle, 18);
      c.beginPath(); c.arc(14, -96, 66, -1.1, 1.1); c.stroke();
      c.shadowBlur = 0;
    } else if (p.counter) {
      c.strokeStyle = '#fff3a8'; c.lineWidth = 3; glow(c, '#fff3a8', 20);
      c.beginPath(); c.arc(0, -100, 76, 0, Math.PI * 2); c.stroke(); c.shadowBlur = 0;
    }

    if (p.stun > 0.05) {
      c.fillStyle = '#ffe066'; c.font = 'bold 18px sans-serif';
      for (var st = 0; st < 3; st++) {
        var sa = frameTime * 5 + st * Math.PI * 2 / 3;
        c.fillText('★', Math.cos(sa) * 34 - 6, -212 + Math.sin(sa) * 8);
      }
    }
    if (p.iFrames > 0 && Math.floor(frameTime * 20) % 2 === 0) c.globalAlpha = 0.5;
    c.restore();
  }

  function drawHazard(h, cam) {
    var x = h.x - cam.x, y = h.y - cam.y;
    var pulse = 0.7 + Math.sin(frameTime * 6 + h.t * 4) * 0.25;
    ctx.save();
    if (h.vfx === 'oil') {
      var g = ctx.createRadialGradient(x, y, 4, x, y, h.r);
      g.addColorStop(0, 'rgba(60,35,10,.9)'); g.addColorStop(0.7, 'rgba(25,18,8,.8)'); g.addColorStop(1, 'rgba(20,15,8,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, h.r, h.r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,60,' + pulse + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, h.r * 0.7, h.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (h.vfx === 'gas') {
      for (var i = 0; i < 6; i++) {
        var a = i * 1.05 + frameTime * 0.4;
        ctx.globalAlpha = 0.16 + pulse * 0.08;
        ctx.fillStyle = '#7dffb0';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * h.r * 0.55, y - 30 + Math.sin(a) * h.r * 0.3, h.r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h.vfx === 'wire') {
      ctx.strokeStyle = '#d8e2f0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, h.r * 0.7, 0, Math.PI * 2); ctx.stroke();
      for (var k = 0; k < 10; k++) {
        var ka = k / 10 * Math.PI * 2 + frameTime;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(ka) * h.r * 0.6, y + Math.sin(ka) * h.r * 0.22);
        ctx.lineTo(x + Math.cos(ka + 0.2) * h.r * 0.8, y + Math.sin(ka + 0.2) * h.r * 0.3); ctx.stroke();
      }
    } else {
      // delayed meteor / generic danger zone
      ctx.globalAlpha = h.detonated ? 0 : 0.3 + pulse * 0.3;
      ctx.fillStyle = h.color || '#ffb648';
      ctx.beginPath(); ctx.ellipse(x, y, h.r, h.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = h.color || '#ffb648'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y, h.r, h.r * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawProjectile(pr, cam) {
    var x = pr.x - cam.x, y = pr.y - cam.y;
    c2save();
    glow(ctx, pr.color, 24);
    ctx.fillStyle = pr.color;
    var v = pr.vfx;
    if (v === 'bullet') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(pr.vy, pr.vx));
      rr(ctx, -12, -4, 24, 8, 4); ctx.fill();
      ctx.globalAlpha = 0.5; rr(ctx, -34, -2, 24, 4, 2); ctx.fill();
      ctx.restore();
    } else if (v === 'air') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.beginPath(); ctx.moveTo(-20, -10); ctx.lineTo(18, 0); ctx.lineTo(-20, 10); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (v === 'ice') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(frameTime * 5);
      for (var i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    } else if (v === 'star') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(frameTime * 8);
      star(ctx, 0, 0, pr.r + 4, pr.r * 0.4, 5); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(x, y, pr.r, 0, Math.PI * 2); ctx.fill();
    }
    c2restore();
  }
  function c2save() { ctx.save(); }
  function c2restore() { ctx.restore(); }
  function star(c, cx, cy, outer, inner, points) {
    c.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var r = i % 2 ? inner : outer;
      var a = i * Math.PI / points - Math.PI / 2;
      c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.closePath();
  }

  function drawEffect(e, cam) {
    var x = e.x - cam.x, y = e.y - cam.y;
    var k = clamp(e.t / e.dur, 0, 1);
    ctx.save();
    switch (e.type) {
      case 'hit':
        ctx.globalAlpha = 1 - k;
        ctx.font = '900 ' + (24 + (1 - k) * 12) + 'px Barlow Condensed, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = '#000';
        ctx.strokeText(e.text, x, y - k * 60);
        ctx.fillStyle = e.color; glow(ctx, e.color, 14);
        ctx.fillText(e.text, x, y - k * 60);
        break;
      case 'spark':
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = e.color; ctx.lineWidth = 5 * (1 - k) + 1;
        glow(ctx, e.color, 20);
        ctx.beginPath(); ctx.arc(x, y, e.r * (0.3 + k), 0, Math.PI * 2); ctx.stroke();
        for (var i = 0; i < 8; i++) {
          var a = i * Math.PI / 4 + k;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * e.r * 0.5, y + Math.sin(a) * e.r * 0.5);
          ctx.lineTo(x + Math.cos(a) * e.r * (0.8 + k), y + Math.sin(a) * e.r * (0.8 + k)); ctx.stroke();
        }
        break;
      case 'ring': case 'slam': case 'explosion':
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.strokeStyle = e.color; ctx.lineWidth = 9 * (1 - k) + 2; glow(ctx, e.color, 25);
        ctx.beginPath(); ctx.ellipse(x, y, e.r * (0.2 + k), e.r * (0.08 + k * 0.35), 0, 0, Math.PI * 2); ctx.stroke();
        if (e.type === 'explosion') {
          var g = ctx.createRadialGradient(x, y, 0, x, y, e.r * (0.3 + k));
          g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(0.4, e.color); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = (1 - k) * 0.7; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, e.r * (0.3 + k), 0, Math.PI * 2); ctx.fill();
        }
        break;
      case 'slash':
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = e.color; ctx.lineWidth = 10 * (1 - k) + 2; glow(ctx, e.color, 20);
        ctx.beginPath(); ctx.arc(x - e.facing * 30, y, 60, -1.2 + k, 1.2 + k); ctx.stroke();
        break;
      case 'gas': case 'smoke': case 'steam': case 'blizzard': case 'aura': case 'gasBurst':
        ctx.globalAlpha = 0.28 * (1 - k * 0.5); ctx.fillStyle = e.color; glow(ctx, e.color, 24);
        for (var j = 0; j < 7; j++) {
          var ja = j * 0.9 + frameTime * 0.6;
          ctx.beginPath();
          ctx.arc(x + Math.cos(ja) * e.r * 0.55 * (0.4 + k), y - 40 + Math.sin(ja) * e.r * 0.35, e.r * (0.28 + k * 0.2), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'stance':
        ctx.globalAlpha = (1 - k) * 0.7; ctx.strokeStyle = e.color; ctx.lineWidth = 3; glow(ctx, e.color, 20);
        ctx.beginPath(); ctx.arc(x, y, e.r * (0.7 + k * 0.3), 0, Math.PI * 2); ctx.stroke();
        break;
      case 'awakening':
        ctx.globalAlpha = 1 - k;
        var ag = ctx.createRadialGradient(x, y, 0, x, y, e.r * (0.4 + k));
        ag.addColorStop(0, '#ffffff'); ag.addColorStop(0.3, e.color); ag.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(x, y, e.r * (0.4 + k), 0, Math.PI * 2); ctx.fill();
        break;
      case 'timeStop':
        break;
      case 'meteorWarn':
        ctx.globalAlpha = 0.25 + Math.sin(frameTime * 10) * 0.15;
        ctx.fillStyle = e.color;
        ctx.beginPath(); ctx.ellipse(x, y, e.r, e.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'finish': case 'counter': case 'reflect': case 'ko': case 'respawn': case 'place': case 'muzzle':
        ctx.globalAlpha = 1 - k; ctx.fillStyle = e.color; glow(ctx, e.color, 20);
        star(ctx, x, y, e.r * (0.4 + k), e.r * 0.15, 6); ctx.fill();
        break;
      case 'heal':
        ctx.globalAlpha = 1 - k; ctx.font = '900 22px Barlow Condensed, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = e.color; ctx.fillText(e.text || '+15', x, y - k * 40);
        break;
      default:
        ctx.globalAlpha = (1 - k) * 0.6; ctx.fillStyle = e.color;
        ctx.beginPath(); ctx.arc(x, y, Math.max(2, e.r * (1 - k) * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    if (!ctx) return;
    frameTime = performance.now() / 1000;
    ctx.clearRect(0, 0, W, H);

    var s = curr;
    var players = interpPlayer(s);
    var local = players.find(function (q) { return window.Game && q.p.id === window.Game.localId; }) || players[0];
    var cam = { x: 0, y: 0 };
    if (local) {
      cam.x = clamp(local.x - W / 2, 0, A.width - W);
      cam.y = clamp(local.y - H * 0.62, -170, 120);
    }
    camY = cam.y;
    if (s && s.shake > 0) {
      cam.x += (Math.random() - 0.5) * s.shake;
      cam.y += (Math.random() - 0.5) * s.shake;
    }

    drawBackground(cam, s);
    if (!s) return;

    // under-effects (hazards under fighters)
    s.hazards.forEach(function (h) { drawHazard(h, cam); });

    var sorted = players.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (q) {
      if (!q.p.alive) return;
      drawShadow(q.x, q.y, q.p);
      drawFighter(ctx, q.p, q, D.characterById(q.p.charId), { walkPhase: frameTime * (Math.abs(q.p.vx) / 100) });
    });

    s.projectiles.forEach(function (p) { drawProjectile(p, cam); });
    s.effects.forEach(function (e) { drawEffect(e, cam); });

    // ground names
    sorted.forEach(function (q) {
      if (!q.p.alive) return;
      var x = q.x - cam.x, y = q.y - camY + 18;
      ctx.save();
      ctx.font = '800 12px Barlow Condensed, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(q.p.name, x, y);
      ctx.fillStyle = q.p.awActive ? '#ffb648' : '#dbe4ff'; ctx.fillText(q.p.name, x, y);
      ctx.restore();
    });
  }

  /* Portrait used in character select. */
  function drawPortrait(canvasEl, charId, aw) {
    var c = D.characterById(charId);
    var g = canvasEl.getContext('2d');
    var w = canvasEl.width, h = canvasEl.height;
    g.clearRect(0, 0, w, h);
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, aw ? c.awakening.colors.aura : c.color);
    bg.addColorStop(1, '#0b0f1c');
    g.globalAlpha = 0.55; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
    for (var i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); }

    var fake = {
      charId: charId, facing: 1, vx: 0, onGround: true, attack: null,
      blockHeld: false, counter: null, stun: 0, iFrames: 0,
      awActive: !!aw
    };
    var oldCam = camY;
    camY = -h + 10;
    var oldFrame = frameTime;
    frameTime = 0.6;
    drawFighter(g, fake, { x: w / 2, y: h - 10, vx: 0, onGround: true, facing: 1 }, c, { portrait: true, px: w / 2, py: h - 10, scale: 1.55 });
    camY = oldCam; frameTime = oldFrame;

    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h - 32, w, 32);
    g.fillStyle = aw ? c.awakening.colors.accent : c.accent;
    g.font = '800 10px Barlow Condensed, sans-serif';
    g.fillText(aw ? c.awakening.name : c.title.toUpperCase(), 8, h - 12);
  }

  window.Render = {
    init: init, setSnapshot: setSnapshot, clear: clear, draw: draw,
    drawPortrait: drawPortrait
  };
})();
