/* Rule-engine regression tests. Run with: npm test */
'use strict';

const assert = require('node:assert/strict');
const E = require('../js/engine.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (err) { console.error('  ✗ ' + name); throw err; }
}

const at = (row, col) => row * 9 + col;
/** Calm support runes with no matches, then the given [row, col, colour] runes. */
function board(placed) {
  const calm = ['heal', 'ward', 'power'];
  const b = Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + (i % 9)) % 3]);
  placed.forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
}
const row = (r, from, n, color) => Array.from({ length: n }, (_, k) => [r, from + k, color]);
const cluster = (color, n, cells) => ({ color, n, cells: cells || [] });
const fresh = (seed) => E.createRunState(seed || 99);

console.log('Board & matching');

test('adjacency only counts up/down/left/right (no row wrapping)', () => {
  assert.equal(E.areAdjacent(0, 1), true);
  assert.equal(E.areAdjacent(0, 9), true);
  assert.equal(E.areAdjacent(8, 9), false);
  assert.equal(E.areAdjacent(0, 10), false);
  assert.equal(E.areAdjacent(80, 81), false);
});

test('runs match, intersecting runs merge, and loose neighbours stay out', () => {
  let c = E.findClusters(board(row(3, 2, 4, 'fire')));
  assert.equal(c.length, 1); assert.equal(c[0].n, 4);
  c = E.findClusters(board([...row(3, 2, 3, 'fire'), [4, 3, 'fire'], [5, 3, 'fire']]));
  assert.equal(c.length, 1); assert.equal(c[0].n, 5);
  c = E.findClusters(board([...row(3, 2, 3, 'fire'), [4, 3, 'fire']]));
  assert.equal(c[0].n, 3);
  c = E.findClusters(board(row(3, 0, 9, 'fire')));
  assert.equal(c[0].n, 7, 'effects cap at 7');
  assert.equal(c[0].cells.length, 9);
});

test('swapping does not change the original board', () => {
  const b = board([[0, 0, 'fire']]);
  const next = E.swapped(b, 0, 1);
  assert.equal(b[0], 'fire'); assert.equal(next[1], 'fire');
});

test('collapse drops survivors and refills from the top', () => {
  const b = board([[7, 0, 'fire']]);
  const out = E.collapseBoard(b, [at(8, 0)], E.makeRng(4));
  assert.equal(out.board[at(8, 0)], 'fire');
  assert.equal(out.drops[at(8, 0)], 1);
  assert.equal(E.isValidBoard(out.board), true);
});

test('refills rarely make a chain by themselves', () => {
  const rng = E.makeRng(20);
  let chains = 0;
  for (let i = 0; i < 400; i++) {
    const s = fresh(i + 1);
    const m = E.legalMoves(s, 'player')[0];
    for (const ev of E.resolveTurn(s, 'player', m, rng)) if (ev.type === 'wave' && ev.wave === 2) chains++;
  }
  assert.ok(chains / 400 < 0.25, 'chain rate ' + chains / 400);
});

test('the four-colour square must include a swapped rune and all four attacks', () => {
  const sq = [[4, 4, 'fire'], [4, 5, 'water'], [5, 4, 'lightning'], [5, 5, 'bronze']];
  assert.deepEqual(E.findSquare(board(sq), at(4, 4), at(4, 3)), [at(4, 4), at(4, 5), at(5, 4), at(5, 5)]);
  assert.equal(E.findSquare(board(sq), at(0, 0), at(0, 1)), null);
  sq[3][2] = 'fire';
  assert.equal(E.findSquare(board(sq), at(4, 4), at(4, 3)), null);
  const corner = [[7, 7, 'fire'], [7, 8, 'water'], [8, 7, 'lightning'], [8, 8, 'bronze']];
  assert.ok(E.findSquare(board(corner), at(8, 8), at(8, 7)));
});

test('swapping two equal runes does nothing, even beside a four-colour square', () => {
  const s = fresh();
  s.board = board([[4, 4, 'fire'], [4, 5, 'water'], [5, 4, 'lightning'], [5, 5, 'bronze'], [4, 3, 'fire']]);
  const move = E.readSwap(s.board, at(4, 3), at(4, 4));
  assert.equal(move.square, null); assert.equal(move.clusters.length, 0);
});

test('a duelist with no moves gets a playable board', () => {
  const s = fresh();
  const open = E.ensurePlayable(s, 'player', E.makeRng(1));
  assert.equal(open, false, 'a playable board is left alone');
  s.board = s.board.map((_, i) => ['heal', 'ward', 'power'][(Math.floor(i / 9) + i % 9) % 3]);
  assert.equal(E.legalMoves(s, 'player').length, 0);
  assert.equal(E.ensurePlayable(s, 'player', E.makeRng(1)), true);
  assert.ok(E.legalMoves(s, 'player').length > 0);
});

console.log('\nEffects');

test('bigger matches are stronger for every rune', () => {
  for (const color of E.COLORS) {
    let last = 0;
    for (const n of [3, 4, 5]) {
      const s = fresh();
      s.enemy.weak = s.enemy.resist = null; s.enemy.hp = s.enemy.maxHp = 9999; s.player.maxHp = 1000; s.player.hp = 1;
      const r = E.applyCluster(s, cluster(color, n), 'player', false);
      const size = r.damage || r.amount || r.value;
      assert.ok(size > last, color + ' ×' + n); last = size;
    }
  }
});

test('healing stops at max HP and damage stops at zero', () => {
  const s = fresh();
  s.player.hp = s.player.maxHp - 3;
  assert.equal(E.applyCluster(s, cluster('heal', 5), 'player', false).amount, 3);
  s.enemy.hp = 2;
  assert.equal(E.applyCluster(s, cluster('bronze', 5), 'player', false).damage, 2);
  assert.equal(s.enemy.hp, 0);
});

test('only the strongest ward and power are kept, and a full ward blocks everything', () => {
  const s = fresh();
  E.applyCluster(s, cluster('ward', 6), 'player', false);
  const weaker = E.applyCluster(s, cluster('ward', 3), 'player', false);
  assert.equal(weaker.improved, false); assert.equal(s.player.ward, 1);
  const hit = E.applyCluster(s, cluster('fire', 5), 'enemy', false, () => 0);
  assert.equal(hit.damage, 0); assert.ok(hit.blocked > 0);
  assert.equal(s.player.burn, null, 'a fully blocked fire does not burn');
  assert.equal(s.player.ward, 0);
});

test('one swap can soak and shock, or power up and strike', () => {
  const order = E.orderClusters(['ward', 'lightning', 'fire', 'water', 'power'].map((c) => cluster(c, 3, [0])));
  assert.deepEqual(order.map((c) => c.color), ['power', 'water', 'lightning', 'fire', 'ward']);
});

test('burn can finish a duelist at the start of their turn, and a new fire refreshes it', () => {
  const s = fresh();
  s.enemy.burn = { damage: 9, turns: 1 }; s.enemy.hp = 5;
  assert.equal(E.startTurn(s, 'enemy').burn, 5);
  assert.equal(s.enemy.hp, 0); assert.equal(s.enemy.burn, null);
  s.enemy.hp = 200; s.enemy.burn = { damage: 99, turns: 1 };
  E.applyCluster(s, cluster('fire', 3), 'player', false, () => 0);
  assert.deepEqual(s.enemy.burn, { damage: 99, turns: 3 });
});

console.log('\nTerritory');

test('the board edge counts as a wall, diagonal gaps do not leak', () => {
  const land = new Array(81).fill(0);
  land[1] = land[9] = 1;
  assert.deepEqual(E.enclosedCells(land, 1), [0]);
  land[9] = 0;
  assert.deepEqual(E.enclosedCells(land, 1), []);
});

test('an area of 8 can be captured, 9 cannot', () => {
  const land = new Array(81).fill(0);
  for (let c = 0; c < 8; c++) land[at(1, c)] = 1;
  land[at(0, 8)] = 1;
  assert.equal(E.enclosedCells(land, 1).length, 8);
  land[at(0, 8)] = 0; land[at(1, 8)] = 1;
  assert.equal(E.enclosedCells(land, 1).length, 0);
});

test('captures hit through a ward and land is counted per side', () => {
  const s = fresh();
  s.land[1] = 1; s.enemy.ward = 1;
  const hp = s.enemy.hp;
  const out = E.claimLand(s, [9], 'player');
  assert.deepEqual(out.captured, [0]);
  assert.equal(s.enemy.hp, hp - out.damage); assert.ok(out.damage > 0);
  assert.equal(E.landCount(s, 'player'), 3); assert.equal(E.landCount(s, 'enemy'), 0);
});

console.log('\nMonsters & AI');

test('AI takes a winning hit, and heals when badly hurt', () => {
  const s = fresh();
  s.board = board([[4, 0, 'bronze'], [4, 1, 'bronze'], [5, 2, 'bronze']]);
  s.player.hp = 3;
  for (const tier of [1, 2, 3]) assert.equal(E.chooseMove(s, 'enemy', tier).evaluation.lethal, true);
  // A heal worth far more than the last 3 HP must not tempt it away from the win.
  s.board = board([[0, 1, 'heal'], [4, 0, 'bronze'], [4, 1, 'bronze'], [5, 2, 'bronze']]);
  s.enemy.hp = 150;
  for (const tier of [1, 2, 3]) assert.equal(E.chooseMove(s, 'enemy', tier).evaluation.lethal, true);
  s.board = board([[0, 1, 'heal'], [4, 0, 'bronze'], [4, 1, 'bronze'], [5, 2, 'bronze']]);
  s.player.hp = 200; s.enemy.hp = 20; s.enemy.attack = 1;
  for (const tier of [1, 2]) assert.ok(E.chooseMove(s, 'enemy', tier).clusters.some((c) => c.color === 'heal'));
});

test('choosing a move changes nothing in the run', () => {
  const s = fresh();
  const before = JSON.stringify(s);
  E.choosePlayerMove(s); E.chooseEnemyMove(s); E.chooseMove(s, 'enemy', 3);
  assert.equal(JSON.stringify(s), before);
});

test('a monster whose colour was taken reports it was foiled', () => {
  const s = fresh();
  s.board = board([[4, 0, 'bronze'], [4, 1, 'bronze'], [5, 2, 'bronze']]);
  s.intent = 'fire'; assert.equal(E.chooseEnemyMove(s).foiled, true);
  s.intent = 'burst'; assert.equal(E.chooseEnemyMove(s).foiled, true);
  s.intent = 'bronze'; assert.equal(E.chooseEnemyMove(s).foiled, false);
});

test('AI tiers ramp up and bosses are always Mastermind', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => E.aiTierForStage(n, false).tier), [1, 2, 2, 3, 3]);
  assert.equal(E.aiTierForStage(1, true).tier, 3);
});

test('monsters grow each rift and bosses open with a ward and power', () => {
  const s = fresh();
  let last = s.enemy.maxHp;
  for (let i = 0; i < 2; i++) { E.advanceStage(s, E.makeRng(i)); assert.ok(s.enemy.maxHp > last); last = s.enemy.maxHp; }
  assert.equal(s.stage, 3); assert.equal(s.enemy.isBoss, true);
  assert.equal(s.enemy.ward, E.BOSS_START_WARD); assert.equal(s.enemy.power, E.BOSS_START_POWER);
});

test('a monster skill charges by itself, and a full one still waits for the next turn', () => {
  const s = fresh(), rng = E.makeRng(1);
  for (const energy of [2, 4, 6]) { assert.equal(E.enemySkill(s, rng), null); assert.equal(s.enemy.energy, energy); }
  assert.equal(E.enemySkill(s, rng).id, 'ooze'); assert.equal(s.enemy.energy, 0);
});

test('a fresh board from a scroll drops a planted bomb and its lock, but keeps Bramble\'s locks', () => {
  for (const [id, left] of [['meltdown', 0], ['bramble', 6]]) {
    const s = fresh(), rng = E.makeRng(4);
    s.player.skills = [{ id, level: 1, energy: 6 }]; s.player.items = ['scroll'];
    E.useSkill(s, 'player', 0, rng); E.useItem(s, 0, rng); E.passTurn(s, 'player');
    assert.equal(E.lockedFor(s, 'enemy').length, left);
  }
});

test('the move that turns a boss leaves its skill full, even when it clears the skill\'s colour', () => {
  const s = fresh(), calm = ['heal', 'ward', 'power'];
  s.enemy = E.makeEnemy(3, 10000, 5); s.enemy.hp = s.enemy.maxHp / 2 + 1;
  s.board = Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + (i % 9)) % 3]);
  for (const i of [36, 37, 47]) s.board[i] = 'bronze';
  for (const ev of E.resolveTurn(s, 'player', { a: 38, b: 47 }, E.makeRng(1))) void ev;
  assert.equal(s.enemy.roused, true); assert.equal(s.enemy.energy, 6);
  assert.equal(E.enemySkill(s, E.makeRng(1)).id, 'bramble');
});

test('Blizzard and Ignite never take a stunned player\'s last move', () => {
  for (const id of ['blizzard', 'ignite']) {
    for (let seed = 1; seed <= 1000; seed++) {
      const s = E.createRunState(seed);
      s.player.stunned = true; s.player.skills = [{ id, level: 1, energy: 6 }];
      if (!E.legalMoves(s, 'player').length) continue;
      E.useSkill(s, 'player', 0, E.makeRng(seed));
      assert.ok(E.legalMoves(s, 'player').length, id + ' ' + seed);
    }
  }
});

console.log('\nRuns & saves');

test('a fight saved in the old monster order keeps its numbers', () => {
  for (const [stage, kind, isBoss, maxHp, attack] of [[3, 'shroom', false, 372, 5], [4, 'knight', true, 653, 9]]) {
    const s = fresh(); s.stage = s.stageStart.stage = stage;
    for (const e of [s.enemy, s.stageStart.enemy]) Object.assign(e, { kind, isBoss, maxHp, hp: maxHp, attack });
    E.upgradeSave(s);
    assert.deepEqual([s.enemy.maxHp, s.enemy.attack, s.stageStart.enemy.maxHp], [maxHp, attack, maxHp]);
    E.advanceStage(s, E.makeRng(1));
    const next = [s.enemy.maxHp, s.enemy.attack]; E.upgradeSave(s);
    assert.deepEqual([s.enemy.maxHp, s.enemy.attack], next, 'the next monster does not change on reload');
  }
  const s = fresh(), now = (e) => [e.maxHp, e.attack];
  for (let i = 0; i < 12; i++) { E.advanceStage(s, E.makeRng(i)); const before = now(s.enemy); E.upgradeSave(s); assert.deepEqual(now(s.enemy), before, 'rift ' + s.stage); }
});

test('training spends XP, and refuses when there is not enough', () => {
  const s = fresh();
  assert.equal(E.buyUpgrade(s, 'atk').ok, false);
  s.player.xp = 1000;
  const atk = E.attackOf(s, 'player'), hp = s.player.maxHp;
  assert.equal(E.buyUpgrade(s, 'atk').ok, true); assert.ok(E.attackOf(s, 'player') > atk);
  assert.equal(E.buyUpgrade(s, 'hp').ok, true); assert.ok(s.player.maxHp > hp);
  assert.ok(s.player.xp < 1000);
  assert.equal(E.buyUpgrade(s, 'luck').ok, false);
});

test('a new rift and a retry both start clean and keep training', () => {
  const s = fresh();
  s.player.xp = 1000; E.buyUpgrade(s, 'atk');
  E.advanceStage(s, E.makeRng(2));
  const enemyHp = s.enemy.maxHp;
  for (const again of [false, true]) {
    if (again) {
      s.player.hp = 0; s.player.burn = { damage: 3, turns: 1 }; s.land[4] = 2; s.enemy.hp = 7; s.phase = 'defeat';
      E.retryStage(s, E.makeRng(3));
    }
    assert.equal(s.stage, 2); assert.equal(s.phase, 'idle'); assert.equal(s.player.atkRank, 1);
    assert.equal(s.player.hp, s.player.maxHp); assert.equal(s.enemy.hp, enemyHp);
    assert.equal(s.player.burn, null);
    assert.ok(s.land.every((v) => v === 0)); assert.ok(s.intent);
  }
});

test('a real save loads, and old or damaged ones are refused', () => {
  const copy = () => JSON.parse(JSON.stringify(fresh()));
  assert.equal(E.isValidState(copy()), true);
  const breakers = [
    (s) => { s.version = 3; }, (s) => { s.board.pop(); }, (s) => { s.board[0] = 'red'; },
    (s) => { s.land[0] = 7; }, (s) => { s.land = null; }, (s) => { s.guard.cells = ['x']; },
    (s) => { s.enemy.ward = 2; }, (s) => { s.enemy.weak = 'heal'; }, (s) => { s.player.hp = 1e9; },
    (s) => { s.player.perks = { cheat: 1 }; }, (s) => { s.player.perks.vent = 9; }, (s) => { s.perkOffer = ['ember']; },
    (s) => { s.intent = 'nap'; }, (s) => { s.pending = [99]; }, (s) => { s.enemy.roused = 1; }, (s) => { s.phase = 'enemy'; }, (s) => { delete s.stageStart; }, (s) => { delete s.stats.damage; }
  ];
  breakers.forEach((fn, i) => { const s = copy(); fn(s); assert.equal(E.isValidState(s), false, 'breaker ' + i); });
  assert.equal(E.isValidState(null), false);
});

test('a save from before guards and the timer is filled in and keeps its progress', () => {
  const s = JSON.parse(JSON.stringify(fresh()));
  delete s.guard; delete s.passes; delete s.player.timeRank; delete s.stageStart.player.timeRank;
  s.player.xp = 77;
  assert.equal(E.isValidState(s), false);
  assert.equal(E.isValidState(E.upgradeSave(s)), true);
  assert.equal(E.turnSeconds(s), 20); assert.equal(s.player.xp, 77);
  s.guard.cells = [99];
  assert.equal(E.isValidState(E.upgradeSave(s)), false, 'damaged guards are still refused');
  assert.equal(E.upgradeSave(null), null);
});

test('captured tiles are guarded too, and a pass lifts the rival guard', () => {
  const s = fresh();
  s.land[1] = 1;
  E.claimLand(s, [9], 'player');
  assert.deepEqual(s.guard.cells.slice().sort(), [0, 9]);
  E.passTurn(s, 'enemy');
  assert.deepEqual(s.guard, { by: 'enemy', cells: [] });
});

test('a run from before special runes meets monsters on the current numbers', () => {
  const s = JSON.parse(JSON.stringify(fresh()));
  E.advanceStage(s, E.makeRng(1)); E.advanceStage(s, E.makeRng(2));
  const want = { maxHp: s.enemy.maxHp, attack: s.enemy.attack };
  delete s.specials; delete s.recent;
  for (const e of [s.enemy, s.stageStart.enemy]) { e.maxHp = 400; e.hp = 400; e.attack = 15; }
  s.enemy.hp = 100;
  E.upgradeSave(s);
  assert.equal(E.isValidState(s), true);
  for (const e of [s.enemy, s.stageStart.enemy]) assert.deepEqual({ maxHp: e.maxHp, attack: e.attack }, want);
  assert.equal(s.enemy.hp, Math.round(want.maxHp / 4)); assert.equal(s.stageStart.enemy.hp, want.maxHp);
  const again = JSON.stringify(s); E.upgradeSave(s); assert.equal(JSON.stringify(s), again, 'only once');
});

test('blasts leave locked land and locked special runes alone', () => {
  const s = fresh();
  s.board = board([[4, 0, 'fire'], [4, 1, 'fire'], [5, 2, 'fire']]);
  s.specials[at(4, 1)] = 'row'; s.specials[at(4, 7)] = 'bomb'; s.land[at(4, 7)] = 2;
  s.guard = { by: 'enemy', cells: [at(4, 7)] };
  const blast = Array.from(E.resolveTurn(s, 'player', { a: at(4, 2), b: at(5, 2) }, E.makeRng(1))).find((e) => e.type === 'blast');
  assert.ok(blast.cells.includes(at(4, 8)));
  assert.ok(!blast.cells.includes(at(4, 7)) && !blast.cells.includes(at(5, 7)));
});

test('a special rune set off by a chain hits at half strength', () => {
  let seen = 0;
  for (let seed = 1; seed <= 400 && seen < 3; seed++) {
    const s = fresh(seed); s.enemy.hp = s.enemy.maxHp = 9999; s.specials.fill('row');
    for (const e of E.resolveTurn(s, 'player', E.legalMoves(s, 'player')[0], E.makeRng(seed))) {
      if (e.type !== 'blast') continue;
      // The board has not fallen yet, so the swept runes can still be read.
      const sum = e.cells.reduce((n, i) => n + (E.ELEMENT_MULT[s.board[i]] || 0) * (s.board[i] === s.enemy.weak ? 1.5 : s.board[i] === s.enemy.resist ? 0.5 : 1), 0);
      assert.equal(e.damage, Math.round(15 * sum * (2 / 3) * (e.wave > 1 ? 0.5 : 1)));
      if (e.wave > 1) seen++;
    }
  }
  assert.ok(seen >= 1);
});

test('a locked rune sits out of a match instead of blocking it', () => {
  // Moving (3, 4) down makes a row of three, and a diagonal that ends on a locked rune.
  const setup = (placed) => {
    const s = fresh();
    s.board = board(placed);
    s.land[at(6, 6)] = 2; s.guard = { by: 'enemy', cells: [at(6, 6)] };
    return s;
  };
  const diagonal = [[3, 4, 'bronze'], [5, 5, 'bronze'], [6, 6, 'bronze']];
  const s = setup([...diagonal, [4, 3, 'bronze'], [4, 5, 'bronze']]);
  const swap = { a: at(3, 4), b: at(4, 4) }, isLegal = (x) => E.legalMoves(x, 'player').some((m) => m.a === swap.a && m.b === swap.b);
  assert.ok(isLegal(s));
  const match = Array.from(E.resolveTurn(s, 'player', swap, E.makeRng(1))).find((e) => e.type === 'match');
  assert.deepEqual(match.cells, [at(4, 3), at(4, 4), at(4, 5)]);
  // Without the row, the only match needs the locked rune, so the swap is refused as locked.
  const needy = setup(diagonal);
  assert.ok(!isLegal(needy));
  assert.deepEqual(E.guardedCells(needy, 'player', E.readMove(needy, 'player', swap.a, swap.b)), [at(6, 6)]);
});

test('the monster never erupts without announcing it', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = fresh(seed);
    for (let i = 0; i < 30; i++) s.land[80 - i] = 2;
    s.stage = 1 + (seed % 5);
    for (const wanted of ['fire', 'burst']) {
      s.intent = wanted;
      assert.ok(!E.chooseEnemyMove(s).erupt);
    }
    // Stunned with every other rune locked, it has to pass.
    s.enemy.stunned = true;
    s.guard = { by: 'player', cells: s.board.map((_, i) => i) };
    assert.equal(E.canErupt(s, 'enemy'), true);
    assert.equal(E.chooseEnemyMove(s), null);
  }
});

console.log('\nAll ' + passed + ' engine tests passed.');
