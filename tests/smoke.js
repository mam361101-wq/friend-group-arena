const WebSocket = require('ws');
const I = require('../shared/data.js').INPUT;

const clients = [];
const logs = [];
function mk(name) {
  const ws = new WebSocket('ws://localhost:3000');
  const c = { ws, id: null, room: null, snaps: 0, events: [] };
  ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', name })); });
  ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') c.id = m.id;
    if (m.t === 'joined') c.room = m.code;
    if (m.t === 'snapshot') { c.snaps++; c.last = m.s; m.s.events.forEach(e => c.events.push(e.type)); }
    if (m.t === 'error') logs.push('ERR ' + name + ': ' + m.msg);
    if (m.t === 'matchEnd') logs.push('END ' + JSON.stringify(m.result));
  });
  clients.push(c);
  return c;
}

(async () => {
  const a = mk('TesterA'), b = mk('TesterB');
  await new Promise(r => setTimeout(r, 300));
  a.ws.send(JSON.stringify({ t: 'create', mode: '1v1', charId: 'muteb' }));
  await new Promise(r => setTimeout(r, 200));
  b.ws.send(JSON.stringify({ t: 'join', code: a.room, charId: 'malek' }));
  await new Promise(r => setTimeout(r, 200));
  a.ws.send(JSON.stringify({ t: 'char', charId: 'muteb' }));
  b.ws.send(JSON.stringify({ t: 'char', charId: 'malek' }));
  a.ws.send(JSON.stringify({ t: 'ready', ready: true }));
  b.ws.send(JSON.stringify({ t: 'ready', ready: true }));
  await new Promise(r => setTimeout(r, 150));
  a.ws.send(JSON.stringify({ t: 'start' }));
  await new Promise(r => setTimeout(r, 100));

  // Move A toward B and mash M1 / skills / awakening attempts.
  let tick = 0;
  const iv = setInterval(() => {
    tick++;
    const bits = I.RIGHT | I.SPRINT | (tick % 12 === 0 ? I.M1 : 0) |
      (tick % 30 === 0 ? I.S1 : 0) | (tick % 43 === 0 ? I.DASH : 0) |
      (tick % 61 === 0 ? I.S2 : 0) | (tick % 77 === 0 ? I.JUMP : 0);
    a.ws.send(JSON.stringify({ t: 'input', bits }));
    b.ws.send(JSON.stringify({ t: 'input', bits: I.BLOCK | (tick % 50 === 0 ? I.M1 : 0) }));
  }, 25);

  await new Promise(r => setTimeout(r, 5000));
  clearInterval(iv);
  const snap = a.last;
  console.log('snapshots A:', a.snaps, 'B:', b.snaps);
  console.log('players:', snap ? snap.players.map(p => `${p.name}:${p.charId} hp=${Math.round(p.hp)} clamp=${Math.round(p.awakening)} fx=${p.x.toFixed(0)}`) : 'none');
  console.log('event types:', [...new Set(a.events)].join(','));
  console.log('errors:', logs.length ? logs.join(' | ') : 'none');
  clients.forEach(c => c.ws.close());
  process.exit(0);
})();
