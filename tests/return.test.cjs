/* Acceptance tests for path rewards and the next goal. Run a part with e.g. `node tests/return.test.cjs 2/4`. */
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

const PATHS = ['flame', 'frost', 'storm', 'steel'];
const PERK_OF = { flame: 'scorch', frost: 'rime', storm: 'wire', steel: 'border' };
const at = (row, col) => row * 7 + col;
const calm = ['heal', 'ward', 'power'];
const SWAP = { a: at(4, 2), b: at(5, 2) };
const rng = (n) => E.makeRng(n || 1);
const copy = (x) => JSON.parse(JSON.stringify(x));
/** A sturdy fight; swapping SWAP lines up three of a colour on row 4. */
function fight(color, perks) {
  const s = E.createRunState(5);
  s.board = Array.from({ length: 49 }, (_, i) => calm[(Math.floor(i / 7) + (i % 7)) % 3]);
  for (const [r, c] of [[4, 0], [4, 1], [5, 2]]) s.board[at(r, c)] = color || 'bronze';
  for (const d of [s.player, s.enemy]) { d.maxHp = 100000; d.hp = 50000; }
  s.enemy.weak = s.enemy.resist = null; s.enemy.attack = 100; s.intent = null;
  s.player.atkRank = 9;
  for (const id of perks || []) s.player.perks[id] = 1;
  return s;
}
const firstHit = (s, actor) => { for (const ev of E.resolveTurn(s, actor, SWAP, rng())) if (ev.type === 'match') return ev.result; };
/** In camp, just after beating this rift on this path. */
function camp(stage, path, rewards) {
  const s = E.createRunState(7, undefined, 0, rewards);
  if (path) E.choosePath(s, path);
  while (s.stage < stage) { s.phase = 'training'; E.collectLoot(s); E.advanceStage(s, rng(s.stage)); }
  s.phase = 'training';
  return s;
}

console.log('Acceptance: path rewards and the next goal');

test('beating rift 12 earns the reward of the path held, once', () => {
  for (const path of PATHS) {
    assert.equal(E.PERKS[PERK_OF[path]].path, path);
    assert.deepEqual(camp(11, path).rewards, []);
    const s = camp(12, path);
    assert.equal(E.collectLoot(s).reward, PERK_OF[path]);
    assert.deepEqual(s.rewards, [path]);
    const again = camp(12, path, [path]);
    assert.equal(E.collectLoot(again).reward, null, 'not announced twice');
    assert.deepEqual(again.rewards, [path]);
  }
  const late = camp(24, 'flame', ['flame']);
  E.choosePath(late, 'frost');
  assert.equal(E.collectLoot(late).reward, null, 'one per run, at rift 12 only');
  const none = camp(12, null);
  assert.equal(E.collectLoot(none).reward, null);
});

test('replaying a rift earns no reward', () => {
  const s = camp(12, 'flame'); E.collectLoot(s);
  E.choosePath(s, 'frost');
  assert.equal(E.startReplay(s, 12, rng()), true);
  E.finishReplay(s, true);
  assert.deepEqual(s.rewards, ['flame']);
});

test('a reward perk is offered only once it is earned, and only until it is taken', () => {
  const offered = (s) => { const out = new Set(); for (let k = 1; k < 300; k++) { E.offerPerks(s, rng(k)); s.perkOffer.forEach((id) => out.add(id)); } return out; };
  const fresh = offered(camp(3, 'flame'));
  for (const id of Object.values(PERK_OF)) assert.ok(!fresh.has(id), id);
  const s = camp(3, 'flame', ['storm', 'steel']), some = offered(s);
  assert.ok(some.has('wire') && some.has('border') && !some.has('scorch') && !some.has('rime'));
  s.player.perks.wire = 1;
  assert.ok(!offered(s).has('wire'), 'one rank');
});

test('Scorched Earth: your eruption burns the monster, and nobody else\'s does', () => {
  const blow = (actor, perks) => {
    const s = fight('bronze', perks); s.land.fill(actor === 'player' ? 1 : 2, 0, 12);
    E.erupt(s, actor); return s;
  };
  const s = blow('player', ['scorch']);
  assert.equal(s.enemy.burn.turns, 3); assert.ok(s.enemy.burn.damage > 0);
  const hp = s.enemy.hp; E.startTurn(s, 'enemy'); assert.ok(s.enemy.hp < hp);
  assert.equal(blow('player', []).enemy.burn, null);
  assert.equal(blow('enemy', ['scorch']).player.burn, null);
});

test('Deep Frost: lightning keeps the frost on the monster, and not on you', () => {
  const s = fight('lightning', ['rime']); s.enemy.soaked = true;
  assert.equal(firstHit(s, 'player').shocked, true); assert.equal(s.enemy.soaked, true);
  const plain = fight('lightning'); plain.enemy.soaked = true;
  firstHit(plain, 'player'); assert.equal(plain.enemy.soaked, false);
  const foe = fight('lightning', ['rime']); foe.player.soaked = true;
  firstHit(foe, 'enemy'); assert.equal(foe.player.soaked, false);
});

test('Live Wire: each chain adds 2 charge, for the player only', () => {
  const charge = (actor, perks, seed) => {
    const s = fight('bronze', perks); let chains = 0, own = 0;
    s.player.hero = { path: 'flame', picks: [], energy: 0, kept: false };
    for (const ev of E.resolveTurn(s, actor, SWAP, rng(seed))) {
      if (ev.type === 'wave' && ev.wave > 1) chains++;
      if (ev.type === 'collapse') continue;
      if (ev.type === 'land') own += ev.cells.filter((i) => s.board[i] === 'fire').length;
    }
    return { chains, energy: s.player.hero.energy, own };
  };
  let seen = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const on = charge('player', ['wire'], seed), off = charge('player', [], seed);
    assert.equal(on.energy, Math.min(E.POWER_COST, on.own + 2 * on.chains));
    assert.equal(off.energy, Math.min(E.POWER_COST, off.own));
    assert.equal(charge('enemy', ['wire'], seed).energy, 0);
    seen += on.chains > 0;
  }
  assert.ok(seen > 5, 'chains happened');
});

test('Iron Border: areas of up to 12 tiles can be captured, by the player only', () => {
  // Rows 0 and 1 are closed in by row 2; then the same with two tiles already held.
  const grab = (actor, perks, held) => {
    const s = fight('bronze', perks), id = actor === 'player' ? 1 : 2;
    for (let c = 0; c < 6; c++) s.land[at(2, c)] = id;
    for (let c = 0; c < held; c++) s.land[c] = id;
    return E.claimLand(s, [at(2, 6)], actor).captured.length;
  };
  assert.equal(grab('player', ['border'], 2), 12);
  assert.equal(grab('player', ['border'], 1), 0, '13 is too many');
  assert.equal(grab('player', [], 2), 0);
  assert.equal(grab('enemy', ['border'], 2), 0);
  assert.equal(grab('player', [], 6), 8);
});

test('the next goal is the nearest thing to earn', () => {
  const goal = (beaten, stage, rewards, path, legacy) => E.nextGoal({ beaten, legacy: legacy || 0, rewards: rewards || [], path }, stage);
  // A first run: one unlock after another, then the bosses, then the path's reward.
  for (let n = 1; n <= 7; n++) {
    const g = goal(n - 1, n);
    assert.equal(g.kind, 'unlock'); assert.equal(g.rift, n); assert.equal(g.id, E.UNLOCKS[n - 1].id);
  }
  assert.deepEqual([goal(7, 8).kind, goal(7, 8).rift], ['boss', 9]);
  const last = goal(9, 10, [], 'storm');
  assert.deepEqual([last.kind, last.rift, last.path, last.perk], ['path', 12, 'storm', 'wire']);
  // A second run has its bosses to beat on the way.
  assert.deepEqual([goal(12, 1, ['storm'], 'storm').kind, goal(12, 1, ['storm'], 'storm').rift], ['boss', 3]);
  assert.equal(goal(12, 11, ['storm'], 'storm').path, 'flame', 'a path not yet rewarded');
  assert.equal(goal(12, 11, ['storm'], 'steel').path, 'steel', 'the one being followed comes first');
  // Everything earned, and past rift 12: the next boss.
  assert.deepEqual([goal(12, 11, PATHS).kind, goal(12, 11, PATHS).rift], ['boss', 12]);
  assert.deepEqual([goal(13, 14, ['storm']).kind, goal(13, 14, ['storm']).rift], ['boss', 15]);
  // In the rift 12 fight the path is settled: no promise it cannot keep.
  const fighting = camp(11, 'storm', ['storm']); E.collectLoot(fighting); E.advanceStage(fighting, rng());
  assert.equal(E.nextGoal(fighting, 12).kind, 'boss');
  fighting.phase = 'defeat'; assert.equal(E.nextGoal(fighting, 12).path, 'flame', 'after a loss it can still change');
  const unearned = camp(11, 'steel', ['storm']); E.collectLoot(unearned); E.advanceStage(unearned, rng());
  assert.equal(E.nextGoal(unearned, 12).path, 'steel');
  // Skills came earlier for some players; they are not promised twice.
  assert.equal(goal(3, 4, [], null, 3).id, 'shop');
});

test('rewards are saved; older runs past rift 12 get theirs; bad saves are refused', () => {
  const s = camp(12, 'steel'); E.collectLoot(s);
  assert.ok(E.isValidState(copy(s))); assert.deepEqual(E.upgradeSave(copy(s)).rewards, ['steel']);
  const old = (x) => { const o = copy(x); delete o.rewards; if (o.replay) delete o.replay.back.rewards; return E.upgradeSave(o); };
  assert.deepEqual(old(s).rewards, ['steel']);
  E.advanceStage(s, rng()); assert.deepEqual(old(s).rewards, ['steel']);
  assert.ok(E.isValidState(old(s)));
  assert.deepEqual(old(camp(11, 'steel')).rewards, []);
  const fighting = camp(12, 'steel'); fighting.phase = 'idle';
  assert.deepEqual(old(fighting).rewards, [], 'rift 12 not beaten yet');
  const r = camp(12, 'frost'); E.collectLoot(r); E.startReplay(r, 2, rng());
  const back = old(r); assert.ok(E.isValidState(back)); E.finishReplay(back, false); assert.deepEqual(back.rewards, ['frost']);
  for (const bad of [null, ['flame', 'flame'], ['nope'], 'flame', [3]]) { const x = copy(s); x.rewards = bad; assert.equal(E.isValidState(x), false, JSON.stringify(bad)); }
});

test('balance: with all four rewards fights stay short, careful play stays ahead, and runs do not run away', () => {
  let longest = 0;
  for (let seed = 1; seed <= 12; seed++) for (const style of ['casual', 'random']) {
    simulateRun(seed, style, (ev, s) => { longest = Math.max(longest, s.turn); }, { rewards: PATHS });
  }
  assert.ok(longest <= 20, 'longest fight: ' + longest);
  const mean = (style, options) => { const list = simulateSeeds(1, 24, style, options); return list.reduce((a, b) => a + b, 0) / list.length; };
  const casual = mean('casual', { rewards: PATHS }), before = mean('casual'), random = mean('random', { rewards: PATHS });
  assert.ok(casual > random, casual + ' against ' + random);
  assert.ok(casual >= before * 0.85 && casual <= before * 1.5, 'casual clears ' + casual + ', was ' + before);
});

console.log('\n' + passed + ' acceptance tests passed.');
