/* Acceptance tests for hero paths, the newer monster skills, the Aegis and replays. Run a part with e.g. `node tests/hero.test.cjs 2/4`. */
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
function board(placed) {
  const b = Array.from({ length: 49 }, (_, i) => calm[(Math.floor(i / 7) + (i % 7)) % 3]);
  placed.forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
}
const lineUp = (color) => board([[4, 0, color], [4, 1, color], [5, 2, color]]);
const SWAP = { a: at(4, 2), b: at(5, 2) };
const rng = (n) => E.makeRng(n || 1);
/** A sturdy fight. Attack is 15 for both. */
function fight(placed) {
  const s = E.createRunState(5);
  s.board = placed || board([]);
  for (const d of [s.player, s.enemy]) { d.maxHp = 10000; d.hp = 5000; }
  s.enemy.weak = s.enemy.resist = null; s.enemy.attack = 15; s.intent = null;
  return s;
}
/** The same with a hero on a path, fully charged. picks: one 0 or 1 for each boss beaten. */
function hero(path, picks, placed) {
  const s = fight(placed);
  s.player.forks = (picks || []).length || 1;
  s.player.hero = { path, picks: picks || [], energy: E.POWER_COST, kept: false };
  return s;
}
/** One swap up to the first fall. */
function play(s, actor) {
  const out = [];
  for (const ev of E.resolveTurn(s, actor, SWAP, rng())) { if (ev.type === 'collapse') break; out.push(ev); }
  return out;
}
const hitBy = (s, actor) => play(s, actor).find((e) => e.type === 'match').result;
const lost = (s, side, act) => { const before = s[side].hp; act(); return before - s[side].hp; };
const cast = (s) => { const ev = E.usePower(s, rng(3)); assert.ok(ev, 'the power goes off'); return ev; };
const copy = (x) => JSON.parse(JSON.stringify(x));
const FOES = [['player', 'enemy'], ['enemy', 'player']];
const use = (s, id, actor) => {
  if (actor === 'player') s.player.skills = [{ id, level: 1, energy: 6 }];
  else { s.enemy.kind = E.SKILLS[id].kind; s.enemy.skill = id; s.enemy.energy = 6; }
  const ev = E.useSkill(s, actor, 0, rng(2));
  assert.ok(ev, id + ' goes off for the ' + actor);
  return ev;
};

console.log('Acceptance: hero paths, skills, Aegis, replays');

test('four paths of three forks; picking one is exclusive, free to change, and follows the bosses beaten', () => {
  assert.deepEqual(Object.keys(E.PATHS), ['flame', 'frost', 'storm', 'steel']);
  for (const p of Object.values(E.PATHS)) { assert.equal(p.forks.length, 3); p.forks.forEach((f) => assert.equal(f.length, 3)); }
  const s = E.createRunState(1);
  assert.equal(E.choosePath(s, 'flame'), true, 'a new run may choose before its first move');
  assert.equal(E.chooseFork(s, 0), false, 'no boss beaten yet');
  assert.equal(E.powerLevel(s), 1);
  s.turn = 2; assert.equal(E.choosePath(s, 'frost'), false, 'not in the middle of a fight');
  const g = rng();
  for (let stage = 1; stage <= 15; stage++) {
    s.phase = 'training'; E.collectLoot(s);
    const bosses = Math.floor(stage / 3);
    assert.equal(s.player.forks, bosses); assert.equal(E.powerLevel(s), Math.max(1, bosses));
    if (stage % 3 === 0 && stage <= 9) {
      assert.equal(E.forkOpen(s), bosses - 1); assert.equal(E.chooseFork(s, 1), true); assert.equal(E.chooseFork(s, 0), false);
    }
    assert.equal(E.forkOpen(s), -1);
    assert.ok(E.isValidState(copy(s))); assert.deepEqual(E.upgradeSave(copy(s)).player.hero, s.player.hero);
    E.advanceStage(s, g);
  }
  s.phase = 'training';
  assert.equal(E.choosePath(s, 'storm'), true); assert.deepEqual(s.player.hero.picks, []);
  for (let k = 0; k < 3; k++) { assert.equal(E.forkOpen(s), k); E.chooseFork(s, 0); }
  assert.equal(E.forkOpen(s), -1);
  for (const spoil of [(x) => { x.player.hero.path = 'holy'; }, (x) => { x.player.hero.picks = [3]; }, (x) => { x.player.hero.picks = [0, 0, 0, 0]; }, (x) => { x.player.hero.energy = -1; }, (x) => { x.player.forks = 'many'; }]) {
    const bad = copy(s); spoil(bad); assert.equal(E.isValidState(bad), false);
  }
});

test('the path screen marks every choice taken, passed over, next or ahead, also after a reload', () => {
  const s = E.createRunState(1); const all = () => Object.keys(E.PATHS).map((id) => E.pathTree(s.player, id));
  const fresh = [['next', 'next', 'next'], ['ahead', 'ahead', 'ahead'], ['ahead', 'ahead', 'ahead']];
  assert.deepEqual(all(), [fresh, fresh, fresh, fresh]);
  s.phase = 'training'; s.player.forks = 2; E.choosePath(s, 'frost'); assert.deepEqual(all(), [fresh, fresh, fresh, fresh]);
  E.chooseFork(s, 1);
  const mine = [['passed', 'taken', 'passed'], ['next', 'next', 'next'], ['ahead', 'ahead', 'ahead']];
  assert.deepEqual(all(), [fresh, mine, fresh, fresh]);
  assert.deepEqual(E.pathTree(E.upgradeSave(copy(s)).player, 'frost'), mine);
  E.chooseFork(s, 0); s.player.forks = 3; E.chooseFork(s, 0);
  assert.deepEqual(E.pathTree(s.player, 'frost'), [['passed', 'taken', 'passed'], ['taken', 'passed', 'passed'], ['taken', 'passed', 'passed']]);
});

test('damage talents strengthen matches of the path, add up, and leave the power, eruptions and the monster alone', () => {
  const COLOR = { flame: 'fire', frost: 'water', storm: 'lightning', steel: 'bronze' };
  // Trained, so that rounding does not blur the shares.
  const trained = (path, picks) => { const s = hero(path, picks); s.player.atkRank = 50; return s; };
  const hit = (path, picks, color, side) => E.applyCluster(trained(path, picks), { color, n: 3, cells: [] }, side || 'player', false).damage;
  for (const [path, own] of Object.entries(COLOR)) {
    const other = own === 'fire' ? 'bronze' : 'fire';
    const more = (picks, color) => hit(path, picks, color) / hit(path, [0, 0, 0], color);
    const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, path + ' ' + a + ' against ' + b);
    near(more([2, 0, 0], own), 1.4); near(more([2, 0, 0], other), 1);
    near(more([0, 2, 0], own), 1.2); near(more([0, 2, 0], other), 1.2);
    near(more([0, 0, 2], own), 2); near(more([2, 2, 2], own), 2.6); near(more([2, 2, 2], other), 1.2);
    assert.equal(hit(path, [2, 2, 2], own, 'enemy'), hit(path, [0, 0, 0], own, 'enemy'));
    const s = hero(path, [2, 2, 2]), t = hero(path, [0, 0, 0]);
    s.land.fill(1, 0, 10); t.land.fill(1, 0, 10); assert.equal(E.eruptDamage(s, 'player'), E.eruptDamage(t, 'player'));
  }
  const s = E.createRunState(1); s.phase = 'training'; s.player.forks = 1; E.choosePath(s, 'flame');
  assert.equal(E.chooseFork(s, 3), false); assert.equal(E.chooseFork(s, 2), true); assert.ok(E.isValidState(copy(s)));
});

test('every power, final form and newer skill, and the Aegis, has a sound of its own', () => {
  require('../js/audio.js');
  const { SFX } = globalThis.ChromaSound;
  const forms = Object.values(E.PATHS).flatMap((p) => p.forks[2].slice(0, 2).map((c) => c.name.toLowerCase().replace(' ', ''))).map((n) => (n === 'deepfreeze' ? 'freeze' : n));
  const need = Object.keys(E.PATHS).concat(forms, ['regrow', 'hex', 'shackles', 'spikes', 'screech', 'boulder', 'doom', 'veil', 'aegis']);
  need.forEach((n) => assert.ok(SFX[n] && SFX[n].length, n));
  assert.equal(new Set(need.map((n) => JSON.stringify(SFX[n]))).size, 21);
});

test('a power charges on its own colour only, works once full, and then starts again', () => {
  const s = hero('steel', [], lineUp('bronze')); s.player.hero.energy = 0;
  assert.equal(E.usePower(s, rng()), null);
  play(s, 'player'); for (const ev of []) void ev;
  const t = hero('steel', [], lineUp('bronze')); t.player.hero.energy = 0;
  Array.from(E.resolveTurn(t, 'player', SWAP, rng(1)));
  assert.ok(t.player.hero.energy >= 3);
  const u = hero('flame', [], lineUp('bronze')); u.player.hero.energy = 0;
  const gen = E.resolveTurn(u, 'player', SWAP, rng(1)); for (const ev of gen) if (ev.type === 'collapse') break;
  assert.equal(u.player.hero.energy, 0);
  const v = hero('steel'); cast(v); assert.equal(v.player.hero.energy, 0);
  v.player.hero.energy = E.POWER_COST; assert.equal(E.usePower(v, rng()), null, 'once a turn');
  E.startTurn(v, 'player'); cast(v);
  const w = fight(); assert.equal(E.usePower(w, rng()), null, 'no path, no power');
});

test('powers grow with attack and with every boss beaten', () => {
  const dealt = (path, set) => { const s = hero(path, [], board([[0, 0, 'lightning'], [2, 3, 'lightning']])); set(s); return lost(s, 'enemy', () => { cast(s); if (path === 'flame') { s.board = lineUp('fire'); play(s, 'enemy'); } }); };
  for (const path of Object.keys(E.PATHS)) {
    const base = dealt(path, () => {});
    assert.ok(base > 0, path);
    assert.ok(dealt(path, (s) => { s.player.atkRank = 5; }) > base * 2, path + ' attack');
    assert.ok(dealt(path, (s) => { s.player.forks = 6; }) > base * 1.4, path + ' level');
  }
});

test('Fire Wall: burns the monster each time it attacks for 3 turns, and every choice does what it says', () => {
  const round = (s) => { s.board = lineUp('fire'); s.land.fill(0); s.guard.cells = []; const d = lost(s, 'enemy', () => play(s, 'enemy')); const r = E.startTurn(s, 'player'); return [d, r]; };
  const run = (picks) => { const s = hero('flame', picks); s.player.hp = 5000; s.enemy.ward = 0.5; s.enemy.power = 0; cast(s); return s; };
  let s = run([]); const hits = [0, 0, 0, 0].map(() => round(s)[0]);
  assert.ok(hits[0] > 0 && hits[1] === hits[0] && hits[2] === hits[0]); assert.equal(hits[3], 0);
  s = run([]); s.board = lineUp('heal'); assert.equal(lost(s, 'enemy', () => play(s, 'enemy')) <= 0, true, 'only attacks set it off');
  s = run([0]); let n = 0; for (let k = 0; k < 8; k++) if (round(s)[0] > 0) n++; assert.equal(n, 5);
  s = run([1]); assert.ok(round(s)[0] >= hits[0] * 1.4);
  s = run([0]); assert.equal(s.enemy.ward, 0.5); s = run([0, 0]); assert.equal(s.enemy.ward, 0);
  const keepHp = (picks) => { const x = run(picks); x.board = lineUp('fire'); return lost(x, 'player', () => play(x, 'enemy')); };
  assert.ok(keepHp([0, 1]) < keepHp([0, 0]), 'heals when it burns');
  assert.ok(keepHp([0, 0, 0]) <= keepHp([0, 0]) / 2 + 1, 'its hits are halved');
  s = run([1, 0, 1]); let blast = 0; for (let k = 0; k < 3; k++) blast += round(s)[1].blast || 0; assert.ok(blast > 0, 'ends in a blast');
});

test('Cone of Cold: hits, chills and freezes runes, and every choice does what it says', () => {
  const s = hero('frost'); const ice = (x) => x.board.filter((c) => c === 'water').length;
  const base = lost(s, 'enemy', () => cast(s));
  assert.ok(base > 0); assert.equal(s.enemy.chilled, true); assert.ok(ice(s) >= 3); assert.equal(E.findClusters(s.board).length, 0);
  const wide = hero('frost', [0]); cast(wide); assert.ok(ice(wide) > ice(s));
  const hard = hero('frost', [1]); assert.ok(lost(hard, 'enemy', () => cast(hard)) > base * 1.2);
  const drain = hero('frost', [0, 0]); drain.enemy.energy = 5; cast(drain); assert.equal(drain.enemy.energy, 0);
  const ward = hero('frost', [0, 1]); cast(ward); assert.equal(ward.player.ward, 0.5);
  const freeze = hero('frost', [0, 0, 0]); cast(freeze); assert.equal(E.startTurn(freeze, 'enemy').tripped, true);
  E.skipTurn(freeze, 'enemy'); freeze.player.hero.energy = E.POWER_COST; E.startTurn(freeze, 'player'); cast(freeze);
  assert.equal(freeze.enemy.tripped, false, 'never two turns in a row');
  const crack = (soaked) => { const x = hero('frost', [0, 0, 1]); x.enemy.soaked = soaked; return lost(x, 'enemy', () => cast(x)); };
  assert.ok(Math.abs(crack(true) - crack(false) * 3) <= 2);
});

test('Chain Lightning: jumps once for each lightning rune, and every choice does what it says', () => {
  const bolts = (n) => board(Array.from({ length: n }, (_, k) => [[0, 0], [0, 2], [0, 4], [0, 6], [2, 1], [2, 3], [2, 5], [4, 0], [4, 2]][k].concat('lightning')));
  const dealt = (picks, n) => { const s = hero('storm', picks, bolts(n)); return [lost(s, 'enemy', () => cast(s)), s]; };
  const d = [0, 2, 5, 9].map((n) => dealt([], n)[0]);
  assert.ok(d[0] > 0 && d[1] > d[0] && d[2] > d[1]); assert.equal(d[3], d[2], 'up to 5');
  assert.ok(dealt([0], 9)[0] > d[3]); assert.ok(dealt([1], 0)[0] > d[0] * 2);
  assert.equal(E.endSwap(dealt([0, 0], 2)[1], 'player'), true, 'one more swap');
  assert.equal(dealt([0, 1], 2)[1].enemy.stunned, true);
  const s = dealt([0, 0, 0], 3)[1]; assert.equal(s.board.filter((c) => c === 'lightning').length, 0, 'the runes it jumped to are gone'); assert.equal(s.player.hero.energy, 3); assert.equal(E.findClusters(s.board).length, 0);
  const [first, echo] = dealt([0, 1, 1], 3); const again = E.startTurn(echo, 'player').echo;
  assert.ok(Math.abs(again - first / 2) <= 1); assert.equal(E.startTurn(echo, 'player').echo, 0, 'once');
});

test('Deadly Strike: doubled on a weakened monster, and every choice does what it says', () => {
  const dealt = (picks, set) => { const s = hero('steel', picks); if (set) set(s); return [lost(s, 'enemy', () => cast(s)), s]; };
  const share = (x) => (s) => { s.enemy.hp = Math.round(s.enemy.maxHp * x); };
  const base = dealt([])[0];
  assert.equal(dealt([], share(0.4))[0], base); assert.equal(dealt([], share(0.29))[0], base * 2);
  assert.ok(dealt([0], share(0.44))[0] >= base * 1.9); assert.ok(dealt([1])[0] > base * 1.2);
  const ward = (s) => { s.enemy.ward = 0.5; };
  assert.ok(dealt([0], ward)[0] < base); assert.equal(dealt([0, 0], ward)[0], dealt([0, 0])[0]);
  assert.equal(E.startTurn(dealt([0, 1])[1], 'enemy').tripped, true);
  const [, s] = dealt([0, 0, 0], (x) => { x.enemy.hp = 1; });
  s.phase = 'training'; E.advanceStage(s, rng()); assert.equal(s.player.hero.energy, E.POWER_COST, 'kept for the next fight');
  E.retryStage(s, rng()); assert.equal(s.player.hero.energy, E.POWER_COST); cast(s); E.advanceStage(s, rng()); assert.equal(s.player.hero.energy, 0);
  const plain = dealt([0, 0, 1])[0], boosted = dealt([0, 0, 1], (x) => { x.player.power = 0.75; });
  assert.equal(boosted[0], plain * 3); assert.equal(boosted[1].player.power, 0);
});

for (const [me, foe] of FOES) {
  test(me + ': Regrow, Hex, Shackles and Spikes', () => {
    let s = fight(); assert.equal(use(s, 'regrow', me).amount, 1200); assert.equal(s[me].hp, 6200);
    const plain = hitBy(fight(lineUp('fire')), foe).damage;
    s = fight(lineUp('fire')); use(s, 'hex', me);
    assert.ok(Math.abs(hitBy(s, foe).damage - plain / 2) <= 1); s.board = lineUp('fire'); s.land.fill(0); s.guard.cells = []; assert.equal(hitBy(s, foe).damage, plain, 'one attack only');
    s = fight(); const row = use(s, 'shackles', me).cells;
    assert.equal(row.length, 7); assert.equal(new Set(row.map((i) => Math.floor(i / 7))).size, 1);
    E.passTurn(s, me); assert.ok(row.every((i) => E.lockedFor(s, foe).includes(i)));
    s = fight(lineUp('fire')); use(s, 'spikes', me);
    const back = lost(s, foe, () => hitBy(s, foe)); assert.ok(Math.abs(back - plain / 2) <= 1);
    s.board = lineUp('fire'); s.land.fill(0); s.guard.cells = []; assert.equal(lost(s, foe, () => hitBy(s, foe)), 0, 'one hit only');
  });

  test(me + ': Screech, Boulder, Doom and Veil', () => {
    let s = fight(); s.enemy.energy = 5; s.player.hero = { path: 'flame', picks: [], energy: 7, kept: false };
    if (me === 'enemy') s.player.skills = [{ id: 'harden', level: 1, energy: 5 }];
    use(s, 'screech', me);
    if (me === 'player') assert.equal(s.enemy.energy, 2); else { assert.equal(s.player.skills[0].energy, 2); assert.equal(s.player.hero.energy, 3); }
    s = fight(); const old = s.board; const hp = s[foe].hp, ev = use(s, 'boulder', me);
    assert.ok(hp > s[foe].hp); assert.equal(new Set(ev.cells.map((i) => i % 7)).size, 1); assert.notDeepEqual(s.board, old); assert.equal(E.findClusters(s.board).length, 0);
    s = fight(); use(s, 'doom', me); assert.equal(s[foe].doom.turns, 2);
    assert.equal(E.startTurn(s, foe).doom, 0); const boom = E.startTurn(s, foe).doom; assert.ok(boom >= 30); assert.equal(s[foe].doom, null);
    s = fight(); use(s, 'doom', me); s.phase = 'training'; E.advanceStage(s, rng()); assert.equal(s.player.doom, null); assert.equal(s.enemy.doom, null);
    s = fight(lineUp('fire')); use(s, 'veil', me);
    assert.equal(lost(s, me, () => hitBy(s, foe)), 0); s.board = lineUp('fire'); s.land.fill(0); s.guard.cells = []; assert.ok(lost(s, me, () => hitBy(s, foe)) > 0, 'one hit only');
  });
}

test('each ordinary monster draws one of two skills, the same one the camp promised, and all 20 appear in fights', () => {
  assert.equal(Object.keys(E.SKILLS).length, 20);
  const seen = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const s = E.createRunState(seed), g = rng(seed);
    for (let n = 1; n <= 12; n++) {
      seen.add(E.skillOf(s.enemy));
      const promised = E.skillOf(E.nextEnemy(s.stage + 1, s.seed)); E.advanceStage(s, g); assert.equal(E.skillOf(s.enemy), promised);
    }
  }
  assert.equal(seen.size, 20);
  const used = new Set();
  for (let seed = 1; seed <= 80 && used.size < 20; seed++) simulateRun(seed, 'casual', (ev) => { if (ev.type === 'skill' && ev.actor === 'enemy') used.add(ev.id); }, { rifts: 15 });
  assert.deepEqual(Object.keys(E.SKILLS).filter((id) => !used.has(id)), []);
});

test('the Aegis stops every kind of damage for exactly 2 monster turns, once a fight', () => {
  const s = fight(lineUp('fire')); s.player.items = ['aegis', 'aegis'];
  assert.ok(E.useItem(s, 0, rng()));
  s.player.burn = { damage: 50, turns: 9 }; s.player.doom = { damage: 500, turns: 1 };
  const assault = () => lost(s, 'player', () => {
    s.board = lineUp('fire'); s.land.fill(0); s.guard.cells = []; play(s, 'enemy');
    s.land.fill(2); E.erupt(s, 'enemy'); use(s, 'siphon', 'enemy'); E.riftStorm(s, rng());
  });
  for (let k = 0; k < 2; k++) { assert.equal(assault(), 0); assert.equal(lost(s, 'player', () => E.startTurn(s, 'player')), 0); }
  assert.equal(E.canUseItem(s, 0), false, 'one a fight');
  assert.ok(assault() > 0); assert.ok(lost(s, 'player', () => E.startTurn(s, 'player')) >= 50);
  E.advanceStage(s, rng()); assert.equal(E.canUseItem(s, 0), true);
  assert.equal(E.ITEMS.aegis.cost, 80);
});

test('a replay pays half XP and changes nothing else, won or lost, from camp or after a loss, and survives a reload', () => {
  for (const phase of ['training', 'defeat']) for (const won of [true, false]) {
    let s = E.createRunState(3); const g = rng(3);
    for (let n = 1; n < 5; n++) { s.phase = 'training'; E.collectLoot(s); E.advanceStage(s, g); }
    s.phase = phase; if (phase === 'training') { E.collectLoot(s); E.offerPerks(s, g); } else s.player.hp = 0;
    const top = phase === 'training' ? 5 : 4;
    assert.equal(E.topReplay(s), top); assert.equal(E.startReplay(s, top + 1, g), false); assert.equal(E.startReplay(s, 0, g), false);
    const before = copy(s);
    assert.equal(E.startReplay(s, 3, g), true);
    assert.equal(s.stage, 3); assert.equal(s.phase, 'idle'); assert.equal(s.player.hp, s.player.maxHp); assert.ok(E.isValidState(copy(s)));
    s = E.upgradeSave(copy(s)); assert.ok(E.isValidState(s));
    s.player.items = []; s.player.coins = 999; s.enemy.hp = won ? 0 : 5; s.player.hp = won ? 9 : 0;
    const xp = E.finishReplay(s, won);
    assert.equal(xp, won ? Math.round(E.rewardForStage(3) / 2) : 0);
    before.player.xp += xp; if (phase === 'defeat') before.stageStart.player.xp += xp;
    assert.deepEqual(copy(s), before);
  }
  const s = E.createRunState(3); assert.equal(E.startReplay(s, 1, rng()), false, 'not during a fight'); s.phase = 'defeat'; assert.equal(E.topReplay(s), 0);
  s.stageStart.player.xp = 500; assert.equal(E.buyUpgrade(s, 'atk').ok, true); E.retryStage(s, rng()); assert.equal(s.player.atkRank, 1, 'training after a loss counts in the rematch');
});

test('nobody loses an unlock to the new order', () => {
  assert.deepEqual(E.UNLOCKS.map((u) => u.id), ['lines', 'bomb', 'path', 'skills', 'shop', 'perks', 'effects']);
  const old = { skills: 3, shop: 4, perks: 6, effects: 7 };
  for (let beaten = 0; beaten <= 8; beaten++) {
    const s = copy(E.createRunState(2, beaten)); delete s.legacy; delete s.seed; delete s.replay;
    for (const p of [s.player, s.stageStart.player]) { delete p.hero; delete p.forks; delete p.used.power; }
    for (const d of [s.player, s.enemy, s.stageStart.player, s.stageStart.enemy]) ['wall', 'aegis', 'charmed', 'hexed', 'spikes', 'veil', 'doom', 'echo', 'skill'].forEach((k) => delete d[k]);
    E.upgradeSave(s); assert.ok(E.isValidState(s), 'a live save with ' + beaten + ' beaten');
    for (const [id, rift] of Object.entries(old)) {
      if (beaten >= rift) { assert.ok(E.has(s, id)); assert.ok(E.has(E.createRunState(1, beaten, s.legacy), id)); }
    }
    assert.equal(E.has(E.createRunState(1, beaten), 'skills'), beaten >= 4, 'new players follow the new order');
  }
});

test('locks set between two swaps hold the other side, whether the second swap is played or time runs out', () => {
  for (const second of [(s) => { s.board = lineUp('water'); s.land.fill(0); play(s, 'player'); E.endSwap(s, 'player'); }, (s) => E.passTurn(s, 'player')]) {
    const s = hero('storm', [0, 0], lineUp('fire')); cast(s);
    s.board = lineUp('fire'); play(s, 'player'); assert.equal(E.endSwap(s, 'player'), true);
    const row = use(s, 'shackles', 'player').cells; second(s);
    assert.ok(row.every((i) => E.lockedFor(s, 'enemy').includes(i))); assert.deepEqual(s.pending, []);
  }
});

test('the monster and the hints plan with a kept unlock too', () => {
  const s = fight(lineUp('fire')); s.player.skills = [{ id: 'ignite', level: 1, energy: 0 }]; s.beaten = 3; s.legacy = 0; const without = E.evaluateMove(s, E.legalMoves(s, 'player')[0], 'player').score;
  s.legacy = 3; assert.ok(E.has(s, 'skills'));
  assert.notEqual(E.evaluateMove(s, E.legalMoves(s, 'player')[0], 'player').score, without);
});

test('raising a new Fire Wall sets off the Backdraft of the old one', () => {
  const s = hero('flame', [0, 0, 1]); cast(s); const blast = s.enemy.wall.blast;
  s.player.hero.energy = E.POWER_COST; s.player.used.power = false;
  let ev; assert.equal(lost(s, 'enemy', () => { ev = cast(s); }), blast); assert.equal(ev.blast, blast); assert.ok(s.enemy.wall);
});

test('Quicken is not wasted on a turn that already has a second swap', () => {
  for (const encore of [1, 2]) {
    const s = hero('storm', [0, 0]); s.player.encore = encore;
    assert.equal(E.canUsePower(s), false); assert.equal(E.usePower(s, rng()), null); assert.equal(s.player.hero.energy, E.POWER_COST);
  }
  const s = hero('storm', [0, 1]); s.player.encore = 1; assert.equal(E.canUsePower(s), true);
});

test('Numb does not take the charge a boss gets when it turns', () => {
  const s = hero('frost', [0, 0]); s.enemy.isBoss = true; s.enemy.hp = 5010; s.enemy.energy = 3; cast(s);
  assert.equal(s.enemy.roused, true); assert.equal(s.enemy.energy, 6);
});

test('every kind of hit reports a miss and what Spikes gave back', () => {
  const blastRow = () => { const s = hero('steel', [], lineUp('fire')); for (let c = 3; c < 7; c++) s.board[at(4, c)] = ['water', 'lightning'][c % 2]; s.specials[at(4, 1)] = 'row'; return s; };
  const hits = {
    power: [() => hero('steel', []), cast],
    skill: [() => fight(), (s) => use(s, 'boulder', 'player')],
    item: [() => { const s = fight(); s.player.items = ['flask']; return s; }, (s) => E.useItem(s, 0, rng())],
    erupt: [() => { const s = fight(); for (let i = 0; i < 10; i++) s.land[i] = 1; return s; }, (s) => E.erupt(s, 'player')]
  };
  for (const [name, [make, hit]] of Object.entries(hits)) {
    const veiled = make(); veiled.enemy.veil = true; assert.equal(lost(veiled, 'enemy', () => assert.equal(hit(veiled).missed, true, name)), 0);
    const spiked = make(); spiked.enemy.spikes = true; let ev;
    const back = lost(spiked, 'player', () => { ev = hit(spiked); }); assert.ok(back > 0, name); assert.equal(ev.returned, back, name); assert.ok(!ev.missed);
  }
  // The match that sets off a blast meets the veil or spikes first, so they are put up between the two.
  for (const key of ['veil', 'spikes']) {
    const s = blastRow(); let before, ev;
    for (const e of E.resolveTurn(s, 'player', SWAP, rng())) { if (e.type === 'match' && !ev) { s.enemy[key] = true; before = s.player.hp; } if (e.type === 'blast' && !ev) { ev = e; if (key === 'spikes') assert.equal(ev.returned, before - s.player.hp); } }
    assert.ok(ev, 'the blast went off'); if (key === 'veil') { assert.equal(ev.missed, true); assert.equal(ev.damage, 0); } else assert.ok(ev.returned > 0);
  }
});

/** How far runs on each path get. */
for (const path of ['flame', 'frost', 'storm', 'steel']) {
  test('a casual player on the ' + path + ' path keeps the gentle climb', () => {
    const wins = simulateSeeds(1, 60, 'casual', { rifts: 12, path });
    const rates = Array.from({ length: 12 }, (_, i) => wins.filter((w) => w > i).length / Math.max(1, wins.filter((w) => w >= i).length));
    const beat = wins.filter((w) => w >= 12).length / 60;
    console.log('    ' + path + ' ' + rates.map((r, i) => i + 1 + ':' + Math.round(r * 100)).join(' ') + ', beat rift 12: ' + Math.round(beat * 100) + '%');
    rates.slice(0, 11).forEach((r, i) => assert.ok(r >= 0.8, 'rift ' + (i + 1)));
    assert.ok(beat >= 0.3 && beat <= 0.6);
  });
}

test('no path clears more than 20% more rifts than another', () => {
  const mean = {};
  for (const path of Object.keys(E.PATHS)) mean[path] = simulateSeeds(1, 60, 'casual', { rifts: 20, path }).reduce((a, b) => a + b, 0) / 60;
  console.log('    mean rifts ' + JSON.stringify(mean));
  assert.ok(Math.max(...Object.values(mean)) <= 1.2 * Math.min(...Object.values(mean)));
});

test('three replays before a rematch help', () => {
  const won = (replays) => simulateSeeds(1, 60, 'casual', { rifts: 14, replays }).reduce((a, b) => a + b, 0);
  const none = won(0), three = won(3);
  console.log('    rematches won per loss-prone run: ' + (none / 60).toFixed(2) + ' without, ' + (three / 60).toFixed(2) + ' with');
  assert.ok(three > none);
});

console.log('\nAll ' + passed + ' hero tests passed.');
