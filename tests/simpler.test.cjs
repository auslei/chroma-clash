/* Acceptance tests for the simpler, fairer and endless game. Run a part with e.g. `node tests/simpler.test.cjs 2/4`. */
'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const { simulateRun, simulateSeeds } = require('./simulate.cjs');

const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
let passed = 0, index = 0;
function test(name, fn) {
  if (index++ % parts !== part - 1) return;
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (err) { console.error('  ✗ ' + name); throw err; }
}

const at = (row, col) => row * 7 + col;
const calm = ['heal', 'ward', 'power'];
/** No matches, then the given [row, col, colour] runes. */
function board(placed) {
  const b = Array.from({ length: 49 }, (_, i) => calm[(Math.floor(i / 7) + (i % 7)) % 3]);
  placed.forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
}
function fight(placed, beaten) {
  const s = E.createRunState(5, beaten);
  s.board = board(placed);
  for (const d of [s.player, s.enemy]) { d.maxHp = 10000; d.hp = 5000; }
  s.enemy.weak = s.enemy.resist = null; s.enemy.attack = 15; s.intent = null;
  return s;
}
const legal = (s, actor, a, b) => E.legalMoves(s, actor).some((m) => m.a === Math.min(a, b) && m.b === Math.max(a, b));
/** The steps of a swap up to the first fall, or all of them. */
function play(s, actor, a, b, whole, seed) {
  const out = [];
  for (const ev of E.resolveTurn(s, actor, { a: Math.min(a, b), b: Math.max(a, b) }, E.makeRng(seed || 1))) {
    out.push(ev);
    if (ev.type === 'collapse' && !whole) break;
  }
  return out;
}
const FIRE = (cells) => cells.map(([r, c]) => [r, c, 'fire']);

console.log('Acceptance: simpler, fairer, endless');

test('the board is 7 by 7 and every fight starts with at least 8 legal swaps', () => {
  assert.deepEqual([E.COLS, E.ROWS, E.SIZE], [7, 7, 49]);
  for (let seed = 1; seed <= 150; seed++) {
    const s = E.createRunState(seed), rng = E.makeRng(seed);
    for (let i = 0; i < 4; i++) {
      assert.ok(E.legalMoves(s, 'player').length >= 8);
      assert.equal(E.findClusters(s.board).length, 0);
      E.advanceStage(s, rng);
    }
  }
});

test('squares, diagonals and mixed squares never match', () => {
  for (const placed of [
    FIRE([[2, 0], [3, 1], [4, 3]]), FIRE([[4, 1], [5, 1], [5, 2], [4, 3]]),
    [[3, 1, 'fire'], [3, 2, 'water'], [4, 1, 'lightning'], [4, 3, 'bronze']]
  ]) {
    const s = fight(placed);
    for (const side of ['player', 'enemy']) assert.equal(legal(s, side, at(4, 2), at(4, 3)), false);
  }
  const s = fight(FIRE([[4, 0], [4, 1], [5, 2]]));
  assert.equal(legal(s, 'player', at(4, 2), at(5, 2)), true);
});

test('damage does not rise with the turn number before fury, and then rises the same for both sides', () => {
  const s = E.createRunState(2), at = (turn) => { s.turn = turn; return [E.attackOf(s, 'player'), E.attackOf(s, 'enemy')]; }, start = at(1);
  for (let turn = 2; turn <= E.FURY_AFTER; turn++) assert.deepEqual(at(turn), start);
  assert.deepEqual(at(E.FURY_AFTER + 1), start.map((v) => v * 1.25)); assert.deepEqual(at(E.FURY_AFTER + 4), start.map((v) => v * 2));
});

test('4 in a line leaves a row or column block by swap direction, 5 a bomb, and only for the player', () => {
  const sideways = [[4, 2], [4, 3], [4, 4], [4, 6]], upright = [[4, 0], [4, 1], [5, 2], [4, 3]];
  const cases = [[sideways, at(4, 5), at(4, 6), null], [upright, at(4, 2), at(5, 2), 'col'], [[...upright, [4, 4]], at(4, 2), at(5, 2), 'bomb'],
    [[[1, 3], [2, 3], [4, 3], [3, 4]], at(3, 3), at(3, 4), 'row']];
  // Moving a rune along its own line makes four, also sideways.
  cases[0][3] = 'row';
  for (const [cells, a, b, kind] of cases) {
    for (const side of ['player', 'enemy']) {
      const s = fight(FIRE(cells));
      play(s, side, a, b);
      const made = s.specials.filter(Boolean);
      assert.deepEqual(made, side === 'player' ? [kind] : []);
    }
  }
});

test('a new block stays locked to the monster for a turn, and a monster\'s match sets off no blast', () => {
  const s = fight(FIRE([[4, 0], [4, 1], [5, 2], [4, 3]]));
  play(s, 'player', at(4, 2), at(5, 2), true);
  const cell = s.specials.findIndex(Boolean);
  assert.ok(E.lockedFor(s, 'enemy').includes(cell));
  for (const kind of ['row', 'col', 'bomb']) {
    for (const side of ['player', 'enemy']) {
      const t = fight(FIRE([[4, 0], [4, 1], [5, 2]]));
      t.specials[at(4, 1)] = kind;
      const blast = play(t, side, at(4, 2), at(5, 2)).find((e) => e.type === 'blast');
      assert.equal(!!blast, side === 'player', kind + ' ' + side);
      assert.equal(t.specials.filter(Boolean).length, 0, 'it is used up either way');
      if (!blast) continue;
      if (kind === 'row') assert.ok(blast.cells.every((i) => Math.floor(i / 7) === 4) && blast.cells.length === 4);
      if (kind === 'col') assert.ok(blast.cells.every((i) => i % 7 === 1) && blast.cells.length === 6);
    }
  }
});

test('Meltdown sets the other side burning and plants nothing', () => {
  for (const [me, foe] of [['player', 'enemy'], ['enemy', 'player']]) {
    const s = fight([]);
    if (me === 'player') s.player.skills = [{ id: 'meltdown', level: 1, energy: 6 }];
    else { s.enemy.kind = 'titan'; s.enemy.energy = 6; }
    assert.ok(E.useSkill(s, me, 0, E.makeRng(1)));
    assert.ok(s[foe].burn.damage > 0); assert.equal(s[foe].burn.turns, 3);
    assert.ok(s.specials.every((k) => k === null));
  }
});

test('each unlock is missing before its rift is beaten and there after it, in a new run and after a reload', () => {
  assert.deepEqual(E.UNLOCKS.map((u) => [u.rift, u.id]), [[1, 'lines'], [2, 'bomb'], [3, 'path'], [4, 'skills'], [5, 'shop'], [6, 'perks'], [7, 'effects']]);
  const s = E.createRunState(3, 0), rng = E.makeRng(3);
  for (let rift = 1; rift <= 9; rift++) {
    assert.equal(s.stage, rift);
    for (const u of E.UNLOCKS) assert.equal(E.has(s, u.id), u.rift < rift, u.id + ' at rift ' + rift);
    assert.equal(E.has(s, 'insight'), rift > 3, 'timer and weak spots start at rift 4');
    s.phase = 'training'; E.collectLoot(s);
    const now = E.UNLOCKS.find((u) => u.rift === rift);
    assert.equal(s.newUnlock, now ? now.id : null);
    const again = E.upgradeSave(JSON.parse(JSON.stringify(s)));
    assert.ok(E.isValidState(again));
    for (const u of E.UNLOCKS) assert.equal(E.has(again, u.id), u.rift <= rift);
    const run = E.createRunState(9, s.beaten);
    for (const u of E.UNLOCKS) assert.equal(E.has(run, u.id), u.rift <= rift);
    run.phase = 'training'; E.collectLoot(run); if (rift > 1) assert.equal(run.newUnlock, null, 'not announced twice');
    E.advanceStage(s, rng);
  }
});

test('what is locked does nothing, for either side', () => {
  const swap = [at(4, 2), at(5, 2)], four = FIRE([[4, 0], [4, 1], [5, 2], [4, 3]]);
  let s = fight(four, 0);
  play(s, 'player', ...swap); assert.ok(s.specials.every((k) => k === null));
  s = fight([...four, [4, 4, 'fire']], 1); play(s, 'player', ...swap);
  assert.deepEqual(s.specials.filter(Boolean), ['col'], '5 in a line still gives a line block before bombs');
  for (const side of ['player', 'enemy']) {
    const hit = (color, beaten) => { const t = fight([], beaten); E.applyCluster(t, { color, n: 5, cells: [] }, side, false, () => 0); return t[side === 'player' ? 'enemy' : 'player']; };
    for (const [color, key] of [['fire', 'burn'], ['water', 'chilled'], ['water', 'soaked'], ['lightning', 'stunned'], ['bronze', 'tripped']]) {
      assert.ok(!hit(color, 6)[key]); assert.ok(hit(color, 7)[key]);
    }
  }
  s = fight([], 3); s.enemy.energy = 6; assert.equal(E.enemySkill(s, E.makeRng(1)), null);
  s = fight([], 2); s.enemy.weak = 'fire';
  const plain = E.applyCluster(s, { color: 'fire', n: 3, cells: [] }, 'player', false).damage;
  s = fight([], 3); s.enemy.weak = 'fire';
  assert.ok(E.applyCluster(s, { color: 'fire', n: 3, cells: [] }, 'player', false).damage > plain);
  s = E.createRunState(1, 0); s.phase = 'training'; s.player.coins = 500; assert.equal(E.buyItem(s, 'potion'), false);
  E.offerPerks(s, E.makeRng(1)); assert.equal(s.perkOffer, null);
});

test('monsters grow by smaller and smaller steps, a boss\'s extra lasts one fight, and there is no last rift', () => {
  const e = (n) => E.nextEnemy(n), plain = (n) => { const m = e(n); return m.isBoss ? null : [m.maxHp, m.attack]; };
  let last = null, lastStep = Infinity;
  for (let n = 1; n <= 60; n++) {
    const now = plain(n); if (!now) continue;
    if (last) {
      assert.ok(now[0] > last.v[0] && now[1] >= last.v[1], 'rift ' + n);
      const step = Math.pow(now[0] / last.v[0], 1 / (n - last.n));
      assert.ok(step <= lastStep + 0.01, 'rift ' + n + ' step ' + step); assert.ok(step < 1.3);
      lastStep = step;
    }
    last = { v: now, n };
  }
  for (const n of [3, 6, 9, 12, 15]) {
    const middle = Math.sqrt(e(n - 1).maxHp * e(n + 1).maxHp);
    assert.ok(e(n).maxHp > middle * 1.05 && e(n).maxHp < middle * 1.35);
    assert.ok(e(n + 1).maxHp <= e(n).maxHp * 1.1, 'a breather after the boss');
  }
  const far = E.createRunState(1); far.stage = 499; E.advanceStage(far, E.makeRng(1));
  assert.equal(far.stage, 500); assert.ok(E.isValidState(JSON.parse(JSON.stringify(far))));
});

test('beating rift 12 is a milestone once per run, and rift 13 follows', () => {
  const s = E.createRunState(4), rng = E.makeRng(4);
  for (let n = 1; n <= 25; n++) {
    assert.equal(E.gateClosed(s), false);
    s.phase = 'training'; E.collectLoot(s);
    assert.equal(E.gateClosed(s), n === 12, 'rift ' + n);
    if (n === 12) { s.gateSeen = true; assert.equal(E.gateClosed(s), false); assert.ok(E.isValidState(s)); }
    E.advanceStage(s, rng);
  }
  assert.equal(s.stage, 26);
  assert.equal(E.heroLook(12), 3); assert.equal(E.heroLook(13), 4);
});

test('a run saved on the 9 by 9 board keeps its progress and gets a fresh board', () => {
  for (const [phase, intent] of [['idle', 'burst'], ['training', 'fire'], ['defeat', null]]) {
    const s = E.createRunState(8), rng = E.makeRng(8);
    for (let i = 0; i < 4; i++) E.advanceStage(s, rng);
    Object.assign(s.player, { skills: [{ id: 'meltdown', level: 2, energy: 3 }], perks: { ember: 1, vent: 2 }, items: ['flask'], coins: 70, atkRank: 3, xp: 12 });
    const old = JSON.parse(JSON.stringify(s));
    Object.assign(old, { phase, intent, board: Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + i % 9) % 3]), land: new Array(81).fill(1), specials: new Array(81).fill('row'), pending: [80], recent: { player: [77], enemy: [] } });
    old.guard = { by: 'enemy', cells: [66, 80], held: [71] };
    old.stats.supers = 2; delete old.beaten; delete old.newUnlock; delete old.gateSeen;
    E.upgradeSave(old);
    assert.ok(E.isValidState(old), phase);
    assert.equal(old.board.length, 49); assert.ok(old.land.every((v) => v === 0));
    assert.deepEqual([old.stage, old.player.skills, old.player.perks, old.player.items, old.player.coins, old.player.atkRank, old.player.xp], [5, s.player.skills, s.player.perks, ['flask'], 70, 3, 12]);
    assert.equal(old.beaten, phase === 'training' ? 5 : 4);
    if (phase === 'idle') { assert.ok(E.legalMoves(old, 'player').length); play(old, 'player', E.legalMoves(old, 'player')[0].a, E.legalMoves(old, 'player')[0].b, true); }
  }
});

/** How often a casual player wins each rift they reach. */
function winRates(from, to, options) {
  return simulateSeeds(from, to, 'casual', options);
}
const share = (wins, n) => wins.filter((w) => w >= n).length / Math.max(1, wins.filter((w) => w >= n - 1).length);

test('a casual player wins at least 80% of fights at rifts 1 to 11, and 25% of runs beat rift 12', () => {
  const wins = winRates(1, 100, { rifts: 12 });
  const rates = Array.from({ length: 12 }, (_, i) => share(wins, i + 1));
  console.log('    won when reached: ' + rates.map((r, i) => i + 1 + ':' + Math.round(r * 100) + '%').join(' ') + ', beat rift 12: ' + wins.filter((w) => w >= 12).length + '%');
  rates.slice(0, 11).forEach((r, i) => assert.ok(r >= 0.8, 'rift ' + (i + 1)));
  assert.ok(wins.filter((w) => w >= 12).length >= 25);
});

test('a new player with nothing unlocked wins each of rifts 1 to 3 at least 90% of the time', () => {
  const wins = winRates(1, 100, { rifts: 3, beaten: 0 });
  const rates = [1, 2, 3].map((n) => share(wins, n));
  console.log('    ' + rates.map((r) => Math.round(r * 100) + '%').join(' '));
  assert.ok(rates.every((r) => r >= 0.9));
});

test('no win takes more than 20 turns, and under 1% of turns have no legal swap', () => {
  const turns = [], deal = E.freshRunes; let none = 0, all = 0, dealt = 0;
  E.freshRunes = (s, rng) => {
    const out = deal(s, rng);
    all++; if (out) dealt++; if (!E.legalMoves(s, 'player').length) none++;
    return out;
  };
  try { for (let seed = 1; seed <= 40; seed++) simulateRun(seed, 'casual', (ev) => { if (ev.type === 'cleared') turns.push(ev.turn); }, { rifts: 12 }); }
  finally { E.freshRunes = deal; }
  turns.sort((a, b) => a - b);
  console.log('    typical win ' + turns[turns.length >> 1] + ' turns, longest ' + turns[turns.length - 1] + ', no swap on ' + (100 * none / all).toFixed(2) + '% of turns, new runes on ' + (100 * dealt / all).toFixed(1) + '%');
  assert.ok(turns[turns.length - 1] <= 20); assert.ok(none / all < 0.01);
});

test('fresh runes keep the land and the special blocks, and only come when there is no swap', () => {
  const s = fight([]), rng = E.makeRng(3);
  s.land[3] = 1; s.specials[10] = 'bomb';
  s.guard = { by: 'enemy', cells: [10] }; // out of reach, or it would match with any colour
  assert.equal(E.legalMoves(s, 'player').length, 0);
  assert.equal(E.freshRunes(s, rng), true);
  assert.ok(E.legalMoves(s, 'player').length); assert.equal(E.findClusters(s.board).length, 0);
  assert.equal(s.land[3], 1); assert.equal(s.specials[10], 'bomb');
  const before = JSON.stringify(s);
  assert.equal(E.freshRunes(s, rng), false); assert.equal(JSON.stringify(s), before);
  s.land.fill(2);
  const shut = s.board.join();
  assert.equal(E.freshRunes(s, rng), false); assert.equal(s.board.join(), shut);
});
// It was twice as many before a match took every touching rune: lucky groups now help random play a little.
test('careful play clears at least 1.75 times as many rifts as random play', () => {
  const total = (style) => simulateSeeds(1, 16, style, { rifts: 40 }).reduce((a, b) => a + b, 0);
  const careful = total('careful'), random = total('random');
  console.log('    careful ' + (careful / 16).toFixed(1) + ' rifts, random ' + (random / 16).toFixed(1));
  assert.ok(careful >= 1.75 * random);
});

test('skills about land work as soon as skills do, and no skill does before that', () => {
  const s = fight([[4, 0, 'heal'], [4, 1, 'heal'], [4, 2, 'fire'], [5, 2, 'heal']], 4);
  s.player.skills = [{ id: 'ooze', level: 1, energy: 0 }];
  play(s, 'player', at(4, 2), at(5, 2)); assert.equal(s.player.skills[0].energy, 5, 'the two heals touching the line count too');
  const foes = fight([[4, 0, 'heal'], [4, 1, 'heal'], [4, 2, 'fire'], [5, 2, 'heal']], 4);
  foes.enemy.skill = 'ooze';
  play(foes, 'enemy', at(4, 2), at(5, 2)); assert.equal(foes.enemy.energy, 5);
  s.enemy.skill = 'ooze'; s.phase = 'training'; s.player.skills = [];
  E.collectLoot(s); assert.equal(s.player.skills[0].id, 'ooze');
  const early = fight([], 1); early.player.skills = [{ id: 'ignite', level: 1, energy: 6 }];
  assert.equal(E.canUseSkill(early, 'player', 0), false, 'a skill saved by the live version waits for its unlock');
  assert.equal(early.player.skills.length, 1);
});

test('land and eruptions work in a brand new player\'s first fight, and monsters erupt once their plan shows', () => {
  const s = fight(FIRE([[4, 0], [4, 1], [5, 2]]), 0);
  play(s, 'player', at(4, 2), at(5, 2), true); assert.ok(E.landCount(s, 'player') >= 3);
  for (const [beaten, monster] of [[0, false], [2, false], [3, true]]) {
    const t = fight([], beaten);
    t.land.fill(1); assert.equal(E.canErupt(t, 'player'), true); t.land.fill(2); assert.equal(E.canErupt(t, 'enemy'), monster);
  }
  const camp = E.createRunState(2, 6); camp.newUnlock = 'land'; E.upgradeSave(camp); assert.equal(camp.newUnlock, null); assert.ok(E.isValidState(camp), 'a save that was announcing land still loads');
});

test('fury: both sides hit harder each turn after the seventh', () => {
  const hit = (turn, side) => { const s = fight([]); s.turn = turn; return E.applyCluster(s, { color: 'fire', n: 3, cells: [] }, side, false, () => 1).damage; };
  for (const side of ['player', 'enemy']) {
    assert.equal(hit(7, side), hit(1, side)); assert.ok(hit(8, side) > hit(7, side)); assert.ok(hit(15, side) >= 2.9 * hit(7, side));
  }
});

test('a save from before fury resumes calmly, and a camp says what the new order unlocked there', () => {
  const old = (stage, beaten, legacy, phase, extra) => {
    const s = E.createRunState(4, beaten, legacy); s.stage = stage; s.phase = phase; Object.assign(s, extra); delete s.fury;
    return E.upgradeSave(JSON.parse(JSON.stringify(s)));
  };
  let s = old(1, 0, 0, 'idle', { turn: 30 }); assert.ok(E.isValidState(s)); assert.equal(E.fury(s), 1);
  s.turn = 12; assert.equal(E.upgradeSave(JSON.parse(JSON.stringify(s))).turn, 12, 'only once: reloading does not calm a fight');
  s = old(6, 6, 0, 'training', { newUnlock: 'land', perkOffer: null }); assert.ok(E.isValidState(s));
  assert.equal(s.newUnlock, 'perks'); assert.equal(s.perkOffer.length, 3);
  const offer = ['vent', 'blast', 'roots'];
  s = old(7, 7, 0, 'training', { newUnlock: 'perks', perkOffer: offer }); assert.equal(s.newUnlock, 'effects'); assert.deepEqual(s.perkOffer, offer);
  s = old(7, 7, 0, 'training', { newUnlock: 'perks', perkOffer: null }); assert.equal(s.newUnlock, 'effects'); assert.equal(s.perkOffer, null, 'this camp gave its perk already');
  s = old(6, 6, 6, 'training', { newUnlock: null, perkOffer: null }); assert.equal(s.newUnlock, null); assert.equal(s.perkOffer, null, 'they had perks already, and have picked');
  s = old(6, 12, 0, 'training', { newUnlock: null, perkOffer: null }); assert.equal(s.newUnlock, null, 'not news in a later run');
});

// Whatever is unlocked and however someone plays, a fight must not drag on.
for (const [who, style, options, typical] of [['a new player', 'casual', { beaten: 0 }, 10], ['a new player who never erupts', 'casual', { beaten: 0, eruptAt: 99 }, 15],
  ['a new player who swaps at random', 'random', { beaten: 0 }, 12], ['a player with everything', 'casual', {}, 8]]) {
  test('no fight drags on for ' + who, () => {
    const turns = {}; let longest = 0;
    for (let seed = 1; seed <= 60; seed++) simulateRun(seed, style, (ev, s) => { longest = Math.max(longest, s.turn); if (ev.type === 'cleared') (turns[s.stage] = turns[s.stage] || []).push(ev.turn); }, Object.assign({ rifts: 8 }, options));
    const middle = Object.values(turns).map((t) => t.sort((a, b) => a - b)[t.length >> 1]);
    console.log('    ' + who + ': typical win by rift ' + middle.join(' ') + ', longest fight ' + longest);
    assert.ok(Math.max(...middle) <= typical); assert.ok(longest <= 20);
  });
}

test('a stun that blocks the only swaps does not replace the board', () => {
  const s = fight(FIRE([[4, 0], [4, 1], [5, 2]])), before = s.board.join();
  s.player.stunned = true;
  assert.equal(E.legalMoves(s, 'player').length, 0);
  assert.equal(E.freshRunes(s, E.makeRng(1)), false); assert.equal(s.board.join(), before); assert.equal(s.player.stunned, true);
});

console.log('\nAll ' + passed + ' simpler-game tests passed.');
