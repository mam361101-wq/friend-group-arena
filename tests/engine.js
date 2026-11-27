const D = require('../shared/data.js');
const E = require('../shared/engine.js');
const I = D.INPUT;
let fails = [];
const noDamageKinds = ['counter', 'shield', 'stance', 'heal', 'teleportDash', 'buff'];

for (const c of D.CHARACTERS) {
  const w = E.createWorld('1v1', [{ id: 'a', name: 'A', charId: c.id }, { id: 'b', name: 'B', charId: 'malek' }]);
  w.introT = 0;
  // base skills
  for (let s = 0; s < 4; s++) {
    const bit = [I.S1, I.S2, I.S3, I.S4][s];
    try {
      w.players[0].x = 700; w.players[1].x = 790;
      w.players[0].facing = 1; w.players[0].hp = w.players[0].maxHp;
      w.players[1].hp = w.players[1].maxHp; w.players[1].alive = true;
      w.players[0].attack = null; w.players[0].counter = null;
      w.hitstop = 0; w.freezeT = 0; w.players[1].pendingDamage = 0;
      const before = w.players[1].hp;
      E.step(w, { a: bit, b: 0 });
      for (let k = 0; k < 120; k++) E.step(w, { a: 0, b: 0 });
      const dealt = before - w.players[1].hp;
      console.log(`  ${c.id} base skill ${s + 1} (${c.skills[s].kind}): dealt ${dealt.toFixed(1)}`);
      if (dealt <= 0 && !noDamageKinds.includes(c.skills[s].kind)) fails.push(`${c.id} base skill ${s + 1} dealt no damage`);
    } catch (e) { fails.push(`${c.id} base skill ${s + 1}: ${e.message}`); }
  }
  // awakening + awakening skills
  w.players[0].awakening = 100;
  try {
    E.step(w, { a: I.AWAKEN, b: 0 });
    for (let k = 0; k < 20; k++) E.step(w, { a: 0, b: 0 });
    for (let s = 0; s < 4; s++) {
      const bit = [I.S1, I.S2, I.S3, I.S4][s];
      w.players[0].x = 700; w.players[1].x = 790;
      w.players[0].facing = 1; w.players[1].hp = w.players[1].maxHp; w.players[1].alive = true;
      w.players[0].attack = null; w.players[0].counter = null;
      w.hitstop = 0; w.freezeT = 0; w.players[1].pendingDamage = 0;
      const before = w.players[1].hp;
      E.step(w, { a: bit, b: 0 });
      for (let k = 0; k < 130; k++) E.step(w, { a: 0, b: 0 });
      const dealt = before - w.players[1].hp;
      console.log(`  ${c.id} AW skill ${s + 1} (${c.awakeningSkills[s].kind}): dealt ${dealt.toFixed(1)}`);
      if (dealt <= 0 && !noDamageKinds.includes(c.awakeningSkills[s].kind)) fails.push(`${c.id} awakening skill ${s + 1} dealt no damage`);
    }
  } catch (e) { fails.push(`${c.id} awakening: ${e.message}`); }
  // movement / combo / dash / block
  try {
    for (let k = 0; k < 120; k++) {
      const bits = (k % 20 === 0 ? I.JUMP : 0) | (k % 25 === 0 ? I.DASH : 0) |
        (k % 12 === 0 ? I.M1 : 0) | (k % 30 === 0 ? I.LEFT : I.RIGHT) |
        (k > 60 ? I.BLOCK : 0);
      E.step(w, { a: bits, b: 0 });
    }
  } catch (e) { fails.push(`${c.id} movement: ${e.message}`); }
  console.log(`${c.name}: hp=${Math.round(w.players[0].hp)} awActive=${w.players[0].awActive} projectiles=${w.projectiles.length} effects=${w.effects.length}`);
}

// 5-player FFA: room cap, unique spawns, and a stable simulation.
if (D.RULES.maxPlayers !== 5) fails.push('maxPlayers is not 5');
const w5 = E.createWorld('ffa', ['muteb', 'yoseph', 'malek', 'faisal', 'samer'].map((charId, i) => ({ id: 'p' + i, name: charId, charId })));
w5.introT = 0;
const spawnXs = w5.players.map(p => p.x);
if (new Set(spawnXs).size !== 5) fails.push('FFA spawns are not unique for 5 players');
try {
  for (let k = 0; k < 400; k++) {
    const inputs = {};
    w5.players.forEach((p, i) => {
      inputs[p.id] = (k % (17 + i * 9) === 0 ? I.M1 : 0) |
        (k % (31 + i * 11) === 0 ? I.S1 : 0) |
        (i % 2 ? I.LEFT : I.RIGHT);
    });
    E.step(w5, inputs);
  }
  console.log(`5-player FFA: spawns=[${spawnXs.join(',')}] players=${w5.players.length} effects=${w5.effects.length}`);
} catch (e) { fails.push('5-player FFA simulation: ' + e.message); }

console.log('\nFAILURES:', fails.length ? '\n' + fails.join('\n') : 'none');
process.exit(fails.length ? 1 : 0);
