/* Acceptance tests for docs/plans/realms-and-growth-20270101.md. Run a part with e.g. `node tests/realms.test.cjs 2/4`. */
'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const P = require('../js/sprites.js');
const { simulateRun } = require('./simulate.cjs');
require('../js/audio.js');
const Sound = globalThis.ChromaSound;

const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
let passed = 0, index = 0;
function test(name, fn) {
  if (index++ % parts !== part - 1) return;
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (err) { console.error('  ✗ ' + name); throw err; }
}

const ORDER = ['slime', 'shroom', 'thorn', 'wisp', 'crab', 'wyrm', 'bat', 'golem', 'titan', 'eye', 'shade', 'knight'];
const SKILL_ORDER = ['ooze', 'drain', 'bramble', 'snap', 'harden', 'blizzard', 'ignite', 'quake', 'meltdown', 'siphon', 'step', 'rush'];
const BOTH = [['player', 'enemy', 1, 2], ['enemy', 'player', 2, 1]];
const at = (row, col) => row * 9 + col;
const SWAP = { a: at(4, 2), b: at(5, 2) };

/** No matches on the board; swapping SWAP lines up three hearts on row 4. */
function fight(id, side) {
  const calm = ['heal', 'ward', 'power'], s = E.createRunState(5);
  s.board = Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + (i % 9)) % 3]);
  for (const [r, c] of [[4, 0], [4, 1], [5, 2]]) s.board[at(r, c)] = 'bronze';
  for (const d of [s.player, s.enemy]) { d.maxHp = 10000; d.hp = 5000; }
  s.enemy.weak = s.enemy.resist = null; s.enemy.attack = 20; s.intent = null;
  if (side === 'player') s.player.skills = [{ id, level: 1, energy: E.skillCost(1) }];
  else { s.enemy.kind = E.SKILLS[id].kind; s.enemy.energy = E.skillCost(1); }
  return s;
}
const use = (s, side, seed) => E.useSkill(s, side, 0, E.makeRng(seed || 1));
const playOut = (s, actor, move) => { for (const ev of E.resolveTurn(s, actor, move, E.makeRng(3))) void ev; };

console.log('Acceptance: realms and growth');

test('12 rifts, 12 monsters, four realms, a boss every third rift, then round again but tougher', () => {
  let e = E.makeEnemy(1);
  const first = e, kinds = [];
  for (let stage = 1; stage <= 13; stage++) {
    if (stage > 1) e = E.nextEnemy(e, stage);
    kinds.push(e.kind);
    assert.equal(e.isBoss, stage % 3 === 0, 'rift ' + stage);
    assert.equal(E.realmOf(stage).index, Math.floor((stage - 1) / 3) % 4);
  }
  assert.deepEqual(kinds, ORDER.concat('slime'));
  assert.notEqual(e.name, first.name); assert.ok(e.maxHp > first.maxHp && e.attack > first.attack);
  assert.deepEqual(E.REALMS.map((r) => r.name), ['Gloomwood', 'Frostdeep', 'Emberforge', 'Void Gate']);
});

test('beating each monster wins its own skill', () => {
  ORDER.forEach((kind, i) => {
    const s = E.createRunState(1);
    s.enemy = E.makeEnemy(i + 1); s.phase = 'training';
    assert.equal(s.enemy.kind, kind);
    E.collectLoot(s);
    assert.equal(s.player.skills[0].id, SKILL_ORDER[i]);
  });
});

for (const [me, foe, mine, theirs] of BOTH) {
  test(me + ': Bramble locks 6 tiles to the other side for one turn', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = fight('bramble', me);
      const cells = use(s, me, seed).cells;
      assert.equal(new Set(cells).size, 6);
      playOut(s, me, SWAP);
      assert.ok(cells.every((i) => E.lockedFor(s, foe).includes(i)));
      assert.equal(E.lockedFor(s, me).length, 0, 'its owner is free');
      E.passTurn(s, foe);
      assert.equal(E.lockedFor(s, foe).length, 0);
      E.passTurn(s, me);
      assert.equal(E.lockedFor(s, foe).length, 0, 'one turn only');
    }
    const t = fight('bramble', me), cells = use(t, me).cells;
    E.passTurn(t, me);
    assert.ok(cells.every((i) => E.lockedFor(t, foe).includes(i)), 'also when the turn is passed');
  });

  test(me + ': Cold Snap chills, Harden wards, Siphon hits and heals', () => {
    const s = fight('snap', me); use(s, me);
    assert.equal(s[foe].chilled, true);
    const h = fight('harden', me); use(h, me);
    assert.equal(h[me].ward, 0.4);
    const strong = fight('harden', me); strong[me].ward = 0.8;
    assert.equal(use(strong, me), null, 'nothing to gain');
    const d = fight('siphon', me), hit = Math.round(1.5 * E.attackOf(d, me));
    use(d, me);
    assert.equal(d[foe].hp, 5000 - hit); assert.equal(d[me].hp, 5000 + hit);
    const last = fight('siphon', me); last[foe].hp = 1; use(last, me);
    assert.equal(last[foe].hp, 0); assert.equal(last[me].hp, 5001);
  });

  test(me + ': Blizzard turns 6 runes to ice without matching them, and frosts', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = fight('blizzard', me), ice = s.board.filter((c) => c === 'water').length;
      assert.equal(use(s, me, seed).cells.length, 6);
      assert.equal(s.board.filter((c) => c === 'water').length, ice + 6);
      assert.equal(E.findClusters(s.board).length, 0);
      assert.equal(s[foe].soaked, true);
    }
  });

  test(me + ': Quake breaks 6 tiles of rival land, Shadowstep takes 4; locked land is spared', () => {
    for (const [id, lost, won] of [['quake', 6, 0], ['step', 4, 4]]) {
      const s = fight(id, me);
      assert.equal(use(s, me), null, 'no land to act on');
      for (let i = 0; i < 9; i++) s.land[i] = theirs;
      s.guard = { by: foe, cells: [0, 1] };
      assert.equal(use(s, me).cells.length, lost);
      assert.equal(E.landCount(s, foe), 9 - lost); assert.equal(E.landCount(s, me), won);
      assert.equal(s.land[0], theirs); assert.equal(s.land[1], theirs);
    }
  });

  test(me + ': Meltdown plants a bomb that stays locked to the other side wherever it falls', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = fight('meltdown', me);
      const { cells } = use(s, me, seed);
      assert.equal(cells.length, 1); assert.equal(s.specials[cells[0]], 'bomb');
      playOut(s, me, SWAP);
      const now = s.specials.flatMap((k, i) => (k === 'bomb' ? [i] : []));
      assert.ok(now.every((i) => E.lockedFor(s, foe).includes(i)));
      E.passTurn(s, foe); E.passTurn(s, me);
      assert.equal(E.lockedFor(s, foe).length, 0);
    }
  });
}

test('a boss fills its skill once, when it first drops to half health; others never do', () => {
  for (const stage of [1, 3, 6, 9, 12]) {
    const s = fight('ooze', 'player');
    s.enemy = E.makeEnemy(stage, 10000, 10); s.enemy.weak = s.enemy.resist = null;
    const half = s.enemy.maxHp / 2, boss = stage > 1;
    const hit = () => E.applyCluster(s, { color: 'bronze', n: 3, cells: [] }, 'player', false);
    s.enemy.hp = Math.floor(half) + 100; s.enemy.energy = 0;
    hit(); assert.equal(s.enemy.energy, 0, 'still above half');
    s.enemy.hp = Math.floor(half) + 1;
    hit(); assert.equal(s.enemy.energy, boss ? E.skillCost(1) : 0);
    s.enemy.energy = 0; hit(); assert.equal(s.enemy.energy, 0, 'only once');
    s.enemy.hp = s.enemy.maxHp; s.enemy.hp = Math.floor(half) + 1; hit();
    assert.equal(s.enemy.energy, 0, 'even after healing');
  }
});

test('a run saved by the version before this one carries on with everything it had', () => {
  const s = E.createRunState(8), rng = E.makeRng(8);
  for (let i = 0; i < 3; i++) E.advanceStage(s, rng);
  s.player.skills = [{ id: 'ignite', level: 2, energy: 3 }, { id: 'drain', level: 1, energy: 0 }];
  s.player.perks = { ember: 1 }; s.player.items = ['flask']; s.player.coins = 70;
  const old = JSON.parse(JSON.stringify(s));
  // Back then, rift 4 was the Rift Knight, and none of the new fields existed.
  const fresh = Object.keys(E.createRunState(1)), then = ['version', 'stage', 'player', 'perkOffer', 'skillOffer', 'mercy', 'enemy', 'logs', 'stats', 'turn', 'phase', 'lastReward', 'land', 'guard', 'recent', 'passes', 'intent', 'board', 'specials', 'stageStart'];
  fresh.filter((k) => !then.includes(k)).forEach((k) => delete old[k]);
  for (const d of [old.player, old.enemy, old.stageStart.player, old.stageStart.enemy]) delete d.roused;
  for (const e of [old.enemy, old.stageStart.enemy]) Object.assign(e, { kind: 'knight', name: 'Rift Knight', isBoss: true, weak: 'lightning', resist: 'fire' });
  E.upgradeSave(old);
  assert.ok(E.isValidState(old));
  assert.equal(old.enemy.kind, 'knight');
  assert.deepEqual([old.player.skills, old.player.perks, old.player.items, old.player.coins], [s.player.skills, { ember: 1 }, ['flask'], 70]);
  const move = E.choosePlayerMove(old);
  if (move.erupt) E.erupt(old, 'player'); else playOut(old, 'player', move);
  E.retryStage(old, rng); assert.equal(old.enemy.kind, 'knight');
  E.advanceStage(old, rng); assert.equal(old.enemy.kind, 'crab'); assert.ok(E.isValidState(old));
});

test('every monster has its own normal and hurt art, and the hero has four looks', () => {
  const art = ORDER.flatMap((kind) => [P.enemy(kind), P.enemy(kind, true)]);
  assert.equal(new Set(art).size, 24);
  const looks = [0, 1, 2, 3].flatMap((look) => [P.hero(false, look), P.hero(true, look)]);
  assert.equal(new Set(looks).size, 8);
  assert.deepEqual([1, 3, 4, 7, 10, 13, 40].map(E.heroLook), [0, 0, 1, 2, 3, 3, 3]);
});

test('every realm has its own fight tune and a boss version, and every tune is complete', () => {
  const themes = Sound.THEMES, names = E.REALMS.flatMap((r) => [r.id, r.id + '-boss']);
  const tune = (name) => JSON.stringify([themes[name].melody, themes[name].chords]);
  assert.equal(new Set(E.REALMS.map((r) => tune(r.id))).size, 4);
  for (const r of E.REALMS) assert.ok(themes[r.id + '-boss'].bpm > themes[r.id].bpm, r.id);
  for (const name of names.concat('title')) {
    const t = themes[name];
    assert.ok(t, name); assert.equal(t.melody.length, t.chords.length, name);
    for (const bar of t.melody) { assert.equal(bar.length, 8, name); assert.ok(bar.every((n) => n === null || (n >= 50 && n <= 96)), name); }
  }
});

test('every monster uses its skill in real fights', () => {
  const used = new Set();
  for (let from = 1; from <= 12; from++) {
    for (let seed = 1; seed <= 12 && !used.has(SKILL_ORDER[from - 1]); seed++) {
      simulateRun(seed, 'careful', (ev) => { if (ev.type === 'skill' && ev.actor === 'enemy') used.add(ev.id); }, { from, rifts: 1 });
    }
  }
  assert.deepEqual([...used].sort(), SKILL_ORDER.slice().sort());
});

test('a casual player clears 4.5 to 6.5 rifts on average', () => {
  let sum = 0;
  for (let seed = 1; seed <= 60; seed++) sum += simulateRun(seed, 'casual');
  console.log('    casual ' + (sum / 60).toFixed(1) + ' rifts');
  assert.ok(sum / 60 >= 4.5 && sum / 60 <= 6.5);
});

console.log('\nAll ' + passed + ' realm tests passed.');
