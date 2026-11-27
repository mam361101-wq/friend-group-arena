/* Friend Group Arena - static server + authoritative multiplayer host.
   Zero configuration: run `npm start`, share the LAN URL or deploy to a free host. */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const DATA = require('./shared/data.js');
const ENGINE = require('./shared/engine.js');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const SHARED = path.join(ROOT, 'shared');

const rooms = new Map();
const clients = new Map();      // id -> client
const wsToId = new Map();        // websocket -> id
let nextId = 1;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function broadcast(room, obj) {
  room.players.forEach(p => {
    const c = clients.get(p.id);
    if (c) send(c.ws, obj);
  });
}
function code() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
function roomState(r) {
  return {
    t: 'room',
    code: r.code,
    mode: r.mode,
    phase: r.phase,
    host: r.host,
    max: DATA.RULES.maxPlayers,
    players: r.players.map(p => ({
      id: p.id, name: p.name, charId: p.charId, ready: p.ready,
      connected: !!clients.get(p.id)
    }))
  };
}
function pushRoom(r) { if (r) broadcast(r, roomState(r)); }

function findClientRoom(c) { return c && c.roomCode ? rooms.get(c.roomCode) : null; }

function leaveRoom(c) {
  const r = findClientRoom(c);
  c.roomCode = null;
  c.inputBits = 0;
  if (!r) return;
  r.players = r.players.filter(p => p.id !== c.id);
  if (r.players.length === 0) { rooms.delete(r.code); return; }
  if (r.host === c.id) r.host = r.players[0].id;
  if (r.phase === 'match' && r.world) {
    r.world.result = { winner: r.players[0].id, reason: 'disconnect' };
    finishMatch(r);
  }
  pushRoom(r);
}

function finishMatch(r) {
  if (r.matchFinished) return;
  r.matchFinished = true;
  r.phase = 'result';
  sendFinal(r);
}
function sendFinal(r) {
  broadcast(r, {
    t: 'matchEnd',
    result: r.world ? r.world.result : null,
    players: r.world ? r.world.players.map(p => ({
      id: p.id, name: p.name, charId: p.charId,
      kills: p.kills, deaths: p.deaths, hp: Math.round(p.hp)
    })) : []
  });
  pushRoom(r);
}

function startMatch(r) {
  if (r.players.length < 2) {
    r.players.forEach(p => { const c = clients.get(p.id); if (c) send(c.ws, { t: 'error', msg: 'Need at least 2 players to start.' }); });
    return;
  }
  r.world = ENGINE.createWorld(r.mode, r.players.map(p => ({ id: p.id, name: p.name, charId: p.charId })));
  r.phase = 'match';
  r.matchFinished = false;
  r.tick = 0;
  broadcast(r, { t: 'matchStart', mode: r.mode, players: r.world.players.map(p => ({ id: p.id, charId: p.charId, name: p.name })) });
  pushRoom(r);
}

function handle(ws, msg) {
  let c = clients.get(wsToId.get(ws));
  if (!c) return;
  switch (msg.t) {
    case 'hello': {
      c.name = String(msg.name || 'Player').slice(0, 16);
      send(ws, { t: 'welcome', id: c.id, name: c.name, version: '1.0.0' });
      break;
    }
    case 'create': {
      leaveRoom(c);
      const r = {
        code: code(), mode: msg.mode === 'ffa' ? 'ffa' : '1v1',
        phase: 'lobby', host: c.id, players: [], world: null, tick: 0
      };
      rooms.set(r.code, r);
      r.players.push({ id: c.id, name: c.name, charId: msg.charId || 'muteb', ready: false });
      c.roomCode = r.code;
      send(ws, { t: 'joined', code: r.code });
      pushRoom(r);
      break;
    }
    case 'join': {
      const target = rooms.get(String(msg.code || '').toUpperCase().trim());
      if (!target) { send(ws, { t: 'error', msg: 'Room not found. Double-check the code.' }); return; }
      if (target.phase !== 'lobby') { send(ws, { t: 'error', msg: 'That match is already in progress.' }); return; }
      if (target.players.length >= DATA.RULES.maxPlayers) { send(ws, { t: 'error', msg: 'That room is full.' }); return; }
      leaveRoom(c);
      target.players.push({ id: c.id, name: c.name, charId: msg.charId || 'muteb', ready: false });
      c.roomCode = target.code;
      send(ws, { t: 'joined', code: target.code });
      pushRoom(target);
      break;
    }
    case 'char': {
      const r = findClientRoom(c);
      if (!r || r.phase !== 'lobby') return;
      const p = r.players.find(x => x.id === c.id);
      if (p && DATA.characterById(msg.charId).id === msg.charId) p.charId = msg.charId;
      pushRoom(r);
      break;
    }
    case 'ready': {
      const r = findClientRoom(c);
      if (!r || r.phase !== 'lobby') return;
      const p = r.players.find(x => x.id === c.id);
      if (p) p.ready = !!msg.ready;
      pushRoom(r);
      break;
    }
    case 'mode': {
      const r = findClientRoom(c);
      if (!r || r.host !== c.id || r.phase !== 'lobby') return;
      r.mode = msg.mode === 'ffa' ? 'ffa' : '1v1';
      pushRoom(r);
      break;
    }
    case 'start': {
      const r = findClientRoom(c);
      if (!r || r.host !== c.id || r.phase !== 'lobby') return;
      if (r.players.some(p => !p.ready)) {
        send(ws, { t: 'error', msg: 'Everyone must ready up first.' });
        return;
      }
      startMatch(r);
      break;
    }
    case 'input': {
      c.inputBits = msg.bits | 0;
      break;
    }
    case 'rematch': {
      const r = findClientRoom(c);
      if (!r || r.phase !== 'result') return;
      r.players.forEach(p => p.ready = false);
      startMatch(r);
      break;
    }
    case 'swap': {
      const r = findClientRoom(c);
      if (!r) return;
      r.phase = 'lobby';
      r.world = null;
      r.players.forEach(p => p.ready = false);
      pushRoom(r);
      break;
    }
    case 'leave': leaveRoom(c); break;
  }
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, players: clients.size, rooms: rooms.size }));
    return;
  }
  if (urlPath === '/') urlPath = '/index.html';
  let file;
  if (urlPath.startsWith('/shared/')) file = path.join(SHARED, urlPath.slice('/shared/'.length));
  else file = path.join(PUBLIC, urlPath);

  const resolved = path.resolve(file);
  if (!resolved.startsWith(PUBLIC) && !resolved.startsWith(SHARED)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(resolved, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  const c = { id: 'p' + (nextId++), ws, name: 'Player', roomCode: null, inputBits: 0 };
  clients.set(c.id, c);
  wsToId.set(ws, c.id);
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
    try { handle(ws, msg); } catch (e) { console.error('Message error', e); send(ws, { t: 'error', msg: 'Server error: ' + e.message }); }
  });
  ws.on('close', () => {
    leaveRoom(c);
    clients.delete(c.id);
    wsToId.delete(ws);
  });
});

/* One authoritative 60 Hz simulation shared by every room. */
const STEP_MS = 1000 / DATA.RULES.tickRate;
setInterval(() => {
  rooms.forEach(r => {
    if (r.phase !== 'match' || !r.world || r.matchFinished) return;
    const inputs = {};
    r.players.forEach(p => { inputs[p.id] = clients.get(p.id) ? clients.get(p.id).inputBits : 0; });
    ENGINE.step(r.world, inputs);
    r.tick++;
    if (r.tick % DATA.RULES.snapshotEvery === 0) broadcast(r, { t: 'snapshot', s: ENGINE.snapshot(r.world) });
    if (r.world.result) finishMatch(r);
  });
}, STEP_MS);

server.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const lan = Object.values(nets).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
  console.log('\n  FRIEND GROUP ARENA');
  console.log('  ------------------');
  console.log(`  Local:   http://localhost:${PORT}`);
  lan.forEach(ip => console.log(`  Network: http://${ip}:${PORT}  <- share this with friends on the same WiFi`));
  console.log('\n  For online play over the internet, deploy this folder to a free Node host');
  console.log('  (Render, Fly.io, Railway) and share the public URL.\n');
});
