/* Requires a running server: node server.js, then node tests/ffa5-smoke.js */
const WebSocket = require('ws');
const I = require('../shared/data.js').INPUT;
const chars = ['muteb', 'yoseph', 'malek', 'faisal', 'samer'];
const clients = [];
const problems = [];

function mk(i) {
  const ws = new WebSocket('ws://' + (process.env.HOST || 'localhost') + ':' + (process.env.PORT || 3000));
  const c = { ws, id: null, room: null, last: null };
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', name: 'F' + i })));
  ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') c.id = m.id;
    if (m.t === 'joined') c.room = m.code;
    if (m.t === 'snapshot') c.last = m.s;
    if (m.t === 'error') problems.push(m.msg);
    if (m.t === 'matchStart') c.started = true;
  });
  clients.push(c);
  return c;
}
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  chars.forEach((_, i) => mk(i));
  await wait(300);
  clients[0].ws.send(JSON.stringify({ t: 'create', mode: 'ffa', charId: chars[0] }));
  await wait(150);
  for (let i = 1; i < 5; i++) {
    clients[i].ws.send(JSON.stringify({ t: 'join', code: clients[0].room, charId: chars[i] }));
    await wait(120);
  }
  clients.forEach(c => c.ws.send(JSON.stringify({ t: 'ready', ready: true })));
  await wait(150);
  clients[0].ws.send(JSON.stringify({ t: 'start' }));
  await wait(2500);

  const snap = clients[0].last;
  const allStarted = clients.every(c => c.started);
  const count = snap ? snap.players.length : 0;
  console.log('started:', allStarted, 'players in snapshot:', count);
  console.log('characters:', snap ? snap.players.map(p => p.charId).join(',') : 'none');
  console.log('errors:', problems.length ? problems.join(' | ') : 'none');
  clients.forEach(c => c.ws.close());
  process.exit(allStarted && count === 5 && !problems.length ? 0 : 1);
})();
