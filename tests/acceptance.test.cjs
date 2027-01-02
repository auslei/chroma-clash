/* Acceptance tests for docs/completed/elements-and-territory-20270102.md (first half). */
'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const { simulateRun, simulateSeeds } = require('./simulate.cjs');
const Tutorial = require('../js/tutorial.js');

// Simulated fights take a while. `node tests/acceptance.test.cjs 2/4` runs the second of four parts.
const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
let passed = 0, index = 0;
function test(name, fn) {
  if (index++ % parts !== part - 1) return;
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (err) { console.error('  ✗ ' + name); throw err; }
}

const BOTH = [['player', 'enemy', 1], ['enemy', 'player', 2]];
const at = (row, col) => row * 7 + col;

/** A settled board with no matches, then the given [row, col, colour] runes. */
function board(placed) {
  const calm = ['heal', 'ward', 'power'];
  const b = Array.from({ length: 49 }, (_, i) => calm[(Math.floor(i / 7) + (i % 7)) % 3]);
  (placed || []).forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
}
/** Swapping (4,2) with (5,2) lines up three of `color` on row 4. */
const lineUp = (color) => board([[4, 0, color], [4, 1, color], [5, 2, color]]);
const SWAP = [at(4, 2), at(5, 2)];

function run(placedBoard) {
  const s = E.createRunState(5);
  s.board = placedBoard;
  for (const side of [s.player, s.enemy]) { side.maxHp = 10000; side.hp = 5000; }
  s.enemy.weak = null; s.enemy.resist = null; s.enemy.attack = 15; s.intent = null;
  return s;
}
/** Plays the swap and returns only the events from the swap itself, not from lucky chains. */
function play(s, actor, swap) {
  const events = [];
  for (const ev of E.resolveTurn(s, actor, { a: swap[0], b: swap[1] }, E.makeRng(1))) {
    if (ev.type === 'collapse') break;
    events.push(ev);
  }
  return events;
}
const match = (events) => events.find((e) => e.type === 'match').result;
const legal = (s, actor, swap) => E.legalMoves(s, actor).some((m) => m.a === swap[0] && m.b === swap[1]);

// A roll of 0 always succeeds; 0.999 fails anything that is not certain.
const ALWAYS = () => 0, NEVER = () => 0.999;
const hitWith = (color, n, roll, me) => {
  const s = run(board([]));
  const r = E.applyCluster(s, { color, n, cells: [] }, me, false, roll);
  return { s, r };
};
const EFFECTS = { fire: 'burn', water: 'chill', lightning: 'stun', bronze: 'trip' };

console.log('Acceptance: elements and territory');

for (const [me, foe, owner] of BOTH) {
  test(me + ': a burn hurts for three turns', () => {
    const { s } = hitWith('fire', 5, ALWAYS, me);
    for (let i = 0; i < 3; i++) assert.ok(E.startTurn(s, foe).burn > 0);
    assert.equal(E.startTurn(s, foe).burn, 0);
  });

  test(me + ': lightning hits a soaked target twice as hard', () => {
    const dry = run(lineUp('lightning'));
    const base = match(play(dry, me, SWAP)).damage;
    const wet = run(lineUp('water'));
    play(wet, me, SWAP);
    assert.equal(wet[foe].soaked, true);
    wet.board = lineUp('lightning'); wet.land.fill(0);
    assert.equal(match(play(wet, me, SWAP)).damage, base * 2);
    assert.equal(wet[foe].soaked, false);
  });

  test(me + ': a shield reduces fire, but bronze smashes straight through it', () => {
    const open = match(play(run(lineUp('fire')), me, SWAP)).damage;
    const shielded = run(lineUp('fire')); shielded[foe].ward = 0.5;
    assert.ok(match(play(shielded, me, SWAP)).damage < open);
    const bronze = match(play(run(lineUp('bronze')), me, SWAP)).damage;
    const smashed = run(lineUp('bronze')); smashed[foe].ward = 0.5;
    assert.equal(match(play(smashed, me, SWAP)).damage, bronze);
    assert.equal(smashed[foe].ward, 0);
  });

  test(me + ': power strengthens the next attack once; heal heals; ward shields', () => {
    const base = match(play(run(lineUp('bronze')), me, SWAP)).damage;
    const s = run(lineUp('power'));
    play(s, me, SWAP);
    assert.ok(s[me].power > 0);
    s.board = lineUp('bronze'); s.land.fill(0);
    assert.ok(match(play(s, me, SWAP)).damage > base);
    assert.equal(s[me].power, 0);
    const h = run(lineUp('heal')); h.board = board([[4, 0, 'heal'], [4, 1, 'heal'], [4, 2, 'fire'], [4, 3, 'bronze'], [5, 2, 'heal']]);
    const hp = h[me].hp; play(h, me, SWAP); assert.ok(h[me].hp > hp);
    const w = run(lineUp('ward')); play(w, me, SWAP); assert.ok(w[me].ward > 0);
  });

  test(me + ': chains deal half damage and leave stored power alone', () => {
    // Clearing (3..5, 4) drops the bronze at (2,4) to row 5, between two others.
    const s = run(board([[3, 4, 'fire'], [4, 4, 'fire'], [5, 5, 'fire'],
      [2, 4, 'bronze'], [5, 3, 'bronze'], [5, 4, 'bronze']]));
    s[me].power = 0;
    const events = [];
    // (5,4) bronze swaps with (5,5) fire; (5,3) bronze waits.
    const gen = E.resolveTurn(s, me, { a: at(5, 4), b: at(5, 5) }, E.makeRng(3));
    for (const ev of gen) {
      events.push(ev);
      if (ev.type === 'land' && ev.wave === 1) { s[me].power = 1; s.land.fill(0); }
      if (ev.type === 'match' && ev.wave === 2 && ev.result.color === 'bronze') break;
    }
    const chained = events.find((e) => e.type === 'match' && e.wave === 2 && e.result.color === 'bronze');
    assert.ok(chained, 'the dropped bronze lines up');
    const full = match(play(run(lineUp('bronze')), me, SWAP)).damage;
    assert.ok(Math.abs(chained.result.damage - full / 2) <= 1, chained.result.damage + ' vs ' + full);
    assert.equal(s[me].power, 1);
  });

  test(me + ': matches claim land, and land strengthens attacks', () => {
    const s = run(lineUp('bronze'));
    const first = match(play(s, me, SWAP)).damage;
    for (const c of [0, 1, 2]) assert.equal(s.land[at(4, c)], owner);
    s.board = lineUp('bronze');
    assert.ok(match(play(s, me, SWAP)).damage > first);
  });

  test(me + ': enclosing enemy land captures it and deals damage; large areas are safe', () => {
    const s = run(lineUp('heal'));
    s.board = lineUp('fire');
    // Corner pocket (rows 5-6, cols 0-2) held by the rival; my wall is missing row 4.
    for (const [r, c] of [[5, 0], [5, 1], [5, 2], [6, 0]]) s.land[at(r, c)] = 3 - owner;
    for (const [r, c] of [[5, 3], [6, 1], [6, 2]]) s.land[at(r, c)] = owner;
    const before = play(s, me, SWAP).find((e) => e.type === 'land');
    assert.equal(before.captured.length, 4);
    assert.ok(before.damage > 0);
    assert.equal(s.land[at(5, 0)], owner);

    const big = run(lineUp('fire'));
    for (let r = 5; r < 7; r++) for (let c = 0; c < 7; c++) big.land[at(r, c)] = 3 - owner;
    for (let c = 3; c < 7; c++) big.land[at(4, c)] = owner;
    assert.equal(play(big, me, SWAP).find((e) => e.type === 'land').captured.length, 0);
  });
}

for (const [me, foe] of BOTH) {
  test(me + ': newly taken land is off limits to the opponent for exactly one turn', () => {
    const s = run(lineUp('fire'));
    play(s, me, SWAP);
    // Row 4, columns 0-2 is new land. The rival can neither match on it nor move its runes.
    s.land[at(4, 1)] = 0; // a foothold, so that only the lock can refuse the swap
    s.board = lineUp('bronze');
    assert.equal(legal(s, foe, SWAP), false);
    assert.equal(legal(s, me, SWAP), true, 'its owner may still use it');
    s.board = board([[0, 4, 'water'], [0, 5, 'water'], [1, 6, 'water']]);
    const elsewhere = [at(0, 6), at(1, 6)];
    assert.equal(legal(s, foe, elsewhere), true, 'the rest of the board stays open');
    play(s, foe, elsewhere);
    s.board = lineUp('bronze');
    assert.equal(legal(s, foe, SWAP), true, 'open again a turn later');
  });

  test(me + ': land taken by a chain locks too, and runes elsewhere never do', () => {
    let chains = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = E.createRunState(seed);
      s.player.hp = s.player.maxHp = s.enemy.hp = s.enemy.maxHp = 5000;
      const waves = Array.from(E.resolveTurn(s, me, E.legalMoves(s, me)[0], E.makeRng(seed))).filter((e) => e.type === 'wave');
      if (waves.length < 2) continue;
      chains++;
      const taken = s.land.flatMap((v, i) => (v ? [i] : []));
      waves.forEach((w) => w.cells.forEach((i) => assert.ok(taken.includes(i))));
      s[foe].stunned = false; // a lucky stun would block attack runes as well
      // Exactly the land taken this turn is locked, and any rune on it, old or new.
      assert.deepEqual(Array.from(new Set(s.guard.cells)).sort((x, y) => x - y), taken);
      for (const m of E.legalMoves(s, foe)) {
        const used = [m.a, m.b].concat(m.clusters.flatMap((c) => c.cells));
        assert.ok(!used.some((i) => taken.includes(i)));
      }
      // Every swap that still matches with the locked runes left out is open, including the colour just matched.
      const open = s.board.map((color, i) => (taken.includes(i) ? null : color));
      const clear = E.legalMoves(s, me).filter((m) => {
        if (taken.includes(m.a) || taken.includes(m.b)) return false;
        const left = E.readSwap(open, m.a, m.b);
        return left.clusters.length > 0;
      });
      const pairs = (moves) => moves.map((m) => m.a + '-' + m.b);
      assert.deepEqual(pairs(E.legalMoves(s, foe)), pairs(clear));
    }
    assert.ok(chains >= 3, 'only ' + chains + ' chains seen');
  });

  test(me + ': matching a colour does not lock it', () => {
    const s = run(lineUp('fire'));
    play(s, me, SWAP);
    s.board = lineUp('fire');
    assert.equal(legal(s, me, SWAP), true);
  });

  test(me + ': land you already owned is not guarded again', () => {
    const s = run(lineUp('fire'));
    [0, 1, 2].forEach((c) => { s.land[at(4, c)] = me === 'player' ? 1 : 2; });
    play(s, me, SWAP);
    s.land[at(4, 1)] = 0; // a foothold, so that only a lock could refuse the swap
    s.board = lineUp('bronze');
    assert.equal(legal(s, foe, SWAP), true);
  });
}

/** lineUp('fire'), with one of each attack rune where a row block or bomb would sweep it. */
const mixedRow = () => {
  const b = lineUp('fire');
  [[4, 3, 'bronze'], [4, 4, 'fire'], [4, 5, 'water'], [4, 6, 'lightning'], [3, 1, 'bronze']].forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
};

test('every rune a row block clears does its own job at double strength', () => {
  const sweep = (colors, set) => {
    const b = lineUp('fire');
    colors.forEach((color, i) => { b[at(4, 3 + i)] = color; });
    const s = run(b); s.specials[at(4, 1)] = 'row'; if (set) set(s);
    return [s, play(s, 'player', SWAP).find((e) => e.type === 'blast')];
  };
  // A third of a match of 3 for each rune, doubled: 15 attack x (1.25 + 1.1 + 1.35 + 1.7) x 2/3.
  const all = ['water', 'fire', 'lightning', 'bronze'];
  let [s, hit] = sweep(all, (x) => { x.enemy.ward = 1; });
  assert.equal(hit.damage, 54, 'straight through a ward');
  assert.equal(s.enemy.burn, null);
  for (const k of ['chilled', 'stunned', 'tripped']) assert.equal(s.enemy[k], false);
  [s, hit] = sweep(['heal', 'ward', 'heal', 'power']);
  assert.equal(hit.damage, 0); assert.equal(hit.healed, 2000); assert.equal(s.player.hp, 7000);
  assert.ok(Math.abs(s.player.ward - 0.4 * 2 / 3) < 1e-9); assert.ok(Math.abs(s.player.power - 0.5) < 1e-9);
  [, hit] = sweep(all, (x) => { x.enemy.weak = 'bronze'; });
  assert.ok(hit.damage > 54, 'weak spots count');
});

/** Every step of a whole turn, chains included. */
const whole = (s, actor, swap, seed) => Array.from(E.resolveTurn(s, actor, { a: swap[0], b: swap[1] }, E.makeRng(seed || 1)));
const own = (s, actor, cells) => cells.forEach((i) => { s.land[i] = actor === 'player' ? 1 : 2; });
const tiles = (n) => Array.from({ length: n }, (_, i) => 48 - i);

test('matching a special block clears its area, claims it and deals more', () => {
  const plain = match(play(run(lineUp('fire')), 'player', SWAP)).damage;
  for (const kind of ['row', 'bomb']) {
    const s = run(mixedRow()); s.specials[at(4, 1)] = kind;
    const hp = s.enemy.hp, blast = play(s, 'player', SWAP).find((e) => e.type === 'blast');
    assert.ok(blast.damage > 0);
    assert.ok(hp - s.enemy.hp > plain);
    assert.ok(blast.cells.every((i) => s.land[i] === 1));
    if (kind === 'row') for (let c = 0; c < 7; c++) assert.equal(s.land[at(4, c)], 1);
  }
  const s = run(lineUp('fire')); s.specials[at(4, 1)] = 'row'; s.specials[at(4, 5)] = 'bomb';
  assert.ok(play(s, 'player', SWAP).find((e) => e.type === 'blast').cells.includes(at(5, 5)), 'one sets off another');
});

/** A heal block at (4,1) and a fire at (4,0). SWAP brings in the second fire. */
const withBlock = (color, kind) => {
  const s = run(board([[4, 0, 'fire'], [4, 1, color || 'heal'], [5, 2, 'fire']]));
  s.specials[at(4, 1)] = kind || 'row';
  return s;
};

test('a heal block and two fires make a fire attack that also heals, and clear the row', () => {
  for (const kind of ['row', 'col', 'bomb']) {
    const s = withBlock('heal', kind);
    assert.equal(legal(s, 'player', SWAP), true);
    const events = play(s, 'player', SWAP), hits = events.filter((e) => e.type === 'match').map((e) => e.result);
    assert.deepEqual(hits.map((r) => [r.color, r.n, r.added]), [['fire', 3, false], ['heal', 3, true]]);
    assert.ok(hits[0].damage > 0); assert.equal(hits[1].amount, 1500, 'as much as a match of 3');
    assert.ok(events.some((e) => e.type === 'blast')); assert.equal(s.land[at(4, 1)], 1);
  }
  const moved = run(board([[4, 0, 'fire'], [4, 1, 'fire'], [5, 2, 'heal']])); moved.specials[at(5, 2)] = 'col';
  assert.equal(legal(moved, 'player', SWAP), true, 'the block itself can be the rune that moves in');
  const beside = run(board([[4, 0, 'fire'], [4, 1, 'fire'], [4, 2, 'heal']])); beside.specials[at(4, 2)] = 'row';
  assert.equal(legal(beside, 'player', [at(4, 1), at(4, 2)]), true, 'one that already lies in line goes off by sliding it along');
});

test('a block adds its colour in the right order: power first, and a ward for you', () => {
  const plain = match(play(withBlock('heal'), 'player', SWAP)).damage;
  const s = withBlock('power'), hits = play(s, 'player', SWAP).filter((e) => e.type === 'match').map((e) => e.result);
  assert.deepEqual(hits.map((r) => r.color), ['power', 'fire']); assert.ok(hits[1].damage > plain * 1.7);
  const w = withBlock('ward'); play(w, 'player', SWAP); assert.ok(w.player.ward >= 0.4);
});

test('only the player\'s own swap uses a block as another colour, never the monster or falling runes', () => {
  const s = withBlock();
  assert.equal(legal(s, 'enemy', SWAP), false);
  s.board = E.swapped(s.board, ...SWAP);
  assert.equal(E.findClusters(s.board).length, 0);
  assert.ok(E.legalMoves(s, 'player').every((m) => m.clusters.every((c) => c.added || !c.cells.includes(at(4, 1)) || c.cells.includes(m.a) || c.cells.includes(m.b))));
  const locked = withBlock(); locked.guard = { by: 'enemy', cells: [at(4, 1)] };
  assert.equal(legal(locked, 'player', SWAP), false, 'a locked block sits out');
});

test('a match takes every touching rune of its colour, for both sides, but only a line of 4 leaves a block', () => {
  for (const me of ['player', 'enemy']) {
    const s = run(lineUp('fire')); s.board[at(3, 0)] = s.board[at(3, 1)] = 'fire';
    const events = play(s, me, SWAP);
    assert.equal(match(events).n, 5); assert.equal(events.find((e) => e.type === 'land').cells.length, 5);
    assert.ok(s.specials.every((k) => k === null));
  }
  const used = withBlock(); used.board[at(4, 3)] = 'fire';
  const events = whole(used, 'player', SWAP);
  assert.deepEqual(events.find((e) => e.type === 'collapse').made, ['col']);
  const cell = used.specials.indexOf('col');
  assert.equal(used.board[cell], 'fire', 'the new block has the colour it was matched with');
});

test('an early eruption is no longer the whole fight, and saving up still pays', () => {
  const s = E.createRunState(5, 0), hit = match(play(Object.assign(s, { board: lineUp('fire') }), 'player', SWAP)).damage;
  const t = E.createRunState(5, 0); own(t, 'player', tiles(8));
  const small = E.eruptDamage(t, 'player'); own(t, 'player', tiles(20));
  assert.ok(small <= t.enemy.maxHp * 0.3 && small <= hit * 3.5, small + ' against a match of ' + hit);
  assert.ok(E.eruptDamage(t, 'player') >= small * 3);
});

for (const [me, foe, owner] of BOTH) {
  test(me + ': eruption needs 8 tiles, grows with land, and keeps only the newest', () => {
    const s = run(lineUp('fire'));
    own(s, me, tiles(7)); assert.equal(E.canErupt(s, me), false);
    own(s, me, tiles(8)); assert.equal(E.canErupt(s, me), true);
    const small = E.erupt(s, me).damage;
    assert.ok(small > 0); assert.equal(E.landCount(s, me), 0);
    const big = run(lineUp('fire')); own(big, me, tiles(20));
    assert.ok(E.erupt(big, me).damage > small * 2);
    const keep = run(lineUp('fire')); own(keep, me, tiles(12));
    whole(keep, me, SWAP);
    const before = keep.land.flatMap((v, i) => (v === owner && keep.recent[me].includes(i) ? [i] : []));
    assert.ok(before.length >= 3);
    E.erupt(keep, me);
    assert.deepEqual(keep.land.flatMap((v, i) => (v === owner ? [i] : [])), before);
    assert.deepEqual(keep.guard, { by: me, cells: [] }, 'it is a turn: old locks end and none are made');
    const shield = run(lineUp('fire')); own(shield, me, tiles(8)); shield[foe].ward = 0.5;
    assert.ok(E.erupt(shield, me).damage < small, 'wards block it');
  });
}

for (const [me, foe] of BOTH) {
  test(me + ': each attack rune has its own effect, and bigger matches make it likelier', () => {
    for (const [color, effect] of Object.entries(EFFECTS)) {
      assert.equal(hitWith(color, 3, ALWAYS, me).r.effect, effect);
      assert.equal(hitWith(color, 3, NEVER, me).r.effect, undefined);
      assert.ok(E.effectChance(color, 3) < E.effectChance(color, 4) && E.effectChance(color, 4) < E.effectChance(color, 5));
      if (color !== 'bronze') assert.equal(E.effectChance(color, 5), 1);
      const chain = run(board([]));
      assert.equal(E.applyCluster(chain, { color, n: 5, cells: [] }, me, true, ALWAYS).effect, undefined, 'chains never do');
      const blocked = run(board([])); blocked[foe].ward = 1;
      if (color !== 'bronze') assert.equal(E.applyCluster(blocked, { color, n: 5, cells: [] }, me, false, ALWAYS).effect, undefined, 'a fully blocked hit does not');
    }
    assert.ok(E.effectChance('bronze', 5) <= 0.5);
  });

  test(me + ': a stunned duelist cannot use attack runes for one turn, but can do the rest', () => {
    const { s } = hitWith('lightning', 5, ALWAYS, me);
    s.board = lineUp('fire'); assert.equal(legal(s, foe, SWAP), false);
    s.board = lineUp('ward'); assert.ok(E.legalMoves(s, foe).length > 0);
    assert.ok(E.legalMoves(s, foe).every((m) => m.clusters.every((c) => !E.ATTACK_COLORS.includes(c.color))));
    own(s, foe, tiles(10)); assert.equal(E.canErupt(s, foe), true);
    E.passTurn(s, foe);
    s.board = lineUp('fire'); s.guard.cells = []; assert.equal(legal(s, foe, SWAP), true);
  });

  test(me + ': a tripped duelist loses one turn', () => {
    const { s } = hitWith('bronze', 5, ALWAYS, me);
    assert.equal(E.startTurn(s, foe).tripped, true);
    E.skipTurn(s, foe);
    assert.equal(s.passes, 0, 'not a pass, so it cannot cause a rift storm');
    assert.equal(E.startTurn(s, foe).tripped, false);
  });

  test(me + ': nobody is stunned or tripped two turns in a row', () => {
    for (const color of ['lightning', 'bronze']) {
      const { s } = hitWith(color, 5, ALWAYS, me);
      E.skipTurn(s, foe);
      for (const again of ['lightning', 'bronze']) assert.equal(E.applyCluster(s, { color: again, n: 5, cells: [] }, me, false, ALWAYS).effect, undefined);
      E.passTurn(s, foe);
      assert.equal(E.applyCluster(s, { color, n: 5, cells: [] }, me, false, ALWAYS).effect, EFFECTS[color]);
    }
  });
}

test('chill halves the player\'s time for one turn, and makes the monster miss moves', () => {
  const { s } = hitWith('water', 5, ALWAYS, 'enemy');
  assert.equal(E.turnSeconds(s), 10);
  E.passTurn(s, 'player'); assert.equal(E.turnSeconds(s), 20);
  let worse = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const m = E.createRunState(seed); m.intent = null;
    const best = E.chooseEnemyMove(m).evaluation.score;
    m.enemy.chilled = true;
    const pick = E.chooseEnemyMove(m);
    assert.ok(E.legalMoves(m, 'enemy').some((x) => x.a === pick.a && x.b === pick.b));
    if (pick.evaluation.score < best) worse++;
  }
  assert.ok(worse >= 10, 'worse move in only ' + worse + ' of 30');
});

test('the tutorial teaches three steps with real moves, and the last one wins', () => {
  const s = E.createRunState(1, 0);
  Tutorial.begin(s);
  assert.equal(Tutorial.LESSONS.length, 3);
  const taught = Tutorial.LESSONS.map((_, i) => {
    const lesson = Tutorial.setup(s, i), move = lesson.move;
    assert.ok(E.isValidState(s), lesson.title);
    assert.equal(E.findClusters(s.board).length, 0, lesson.title + ' starts settled');
    assert.ok(legal(s, 'player', [move.a, move.b]), lesson.title);
    const events = Array.from(E.resolveTurn(s, 'player', move, E.makeRng(lesson.seed)));
    assert.ok(events.every((e) => !(e.wave > 1)), lesson.title + ' does not chain');
    if (i < 2) assert.ok(s.enemy.hp > 0, lesson.title + ' leaves the slime standing');
    return events.find((e) => e.type === 'match').result;
  });
  assert.ok(taught[0].damage > 0); assert.ok(s.player.power === 0 && taught[1].improved); assert.ok(taught[2].n > 3 && taught[2].power > 0);
  assert.equal(s.enemy.hp, 0);
});

test('the monster announces an eruption, and losing the land stops it', () => {
  const s = E.createRunState(2);
  own(s, 'enemy', tiles(20)); s.player.hp = 30;
  E.planIntent(s); assert.equal(s.intent, 'erupt');
  assert.equal(E.chooseEnemyMove(s).erupt, true);
  s.land.fill(0);
  const pick = E.chooseEnemyMove(s);
  assert.ok(!pick.erupt && pick.foiled);
});

for (const [me, foe, owner] of BOTH) {
  test(me + ': a match needs at least one tile outside enemy land', () => {
    const s = run(lineUp('fire'));
    for (const c of [0, 1, 2]) s.land[at(4, c)] = 3 - owner;
    assert.equal(legal(s, me, SWAP), false);
    assert.equal(legal(s, foe, SWAP), true, 'its owner may');
    for (const free of [0, owner]) {
      s.land[at(4, 1)] = free;
      assert.equal(legal(s, me, SWAP), true);
    }
  });
}

/** A fight against a sturdy monster, with these perks. */
const withPerks = (b, perks) => { const s = run(b); s.player.perks = perks; return s; };

test('a win offers three different perks, and picking one keeps it', () => {
  const s = E.createRunState(3);
  assert.equal(s.perkOffer, null);
  assert.equal(E.choosePerk(s, 'ember'), false, 'nothing on offer yet');
  s.phase = 'training'; E.offerPerks(s, E.makeRng(1));
  assert.equal(new Set(s.perkOffer).size, 3);
  const pick = s.perkOffer[0];
  assert.equal(E.choosePerk(s, Object.keys(E.PERKS).find((id) => !s.perkOffer.includes(id))), false);
  assert.equal(E.choosePerk(s, pick), true);
  assert.equal(s.player.perks[pick], 1); assert.equal(s.perkOffer, null);
  E.advanceStage(s, E.makeRng(2));
  assert.equal(s.player.perks[pick], 1);
  s.perkOffer = [pick]; E.choosePerk(s, pick);
  assert.equal(s.player.perks[pick], 2);
  assert.equal(E.isValidState(JSON.parse(JSON.stringify(s))), true);
  // Perks at their limit stop appearing, and there are always three to pick from.
  for (const id in E.PERKS) s.player.perks[id] = E.PERKS[id].max || 50;
  for (let seed = 1; seed <= 20; seed++) {
    E.offerPerks(s, E.makeRng(seed));
    assert.equal(new Set(s.perkOffer).size, 3); assert.ok(s.perkOffer.every((id) => !E.PERKS[id].max));
  }
});

test('a loss offers a perk once per monster, and the retry keeps it', () => {
  const s = E.createRunState(3);
  s.player.hp = 0; s.phase = 'defeat';
  assert.equal(E.offerMercy(s, E.makeRng(1)), true);
  const pick = s.perkOffer[1];
  E.choosePerk(s, pick); E.retryStage(s, E.makeRng(1));
  assert.equal(s.player.perks[pick], 1); assert.equal(s.player.hp, s.player.maxHp);
  s.player.hp = 0; s.phase = 'defeat';
  assert.equal(E.offerMercy(s, E.makeRng(2)), false); assert.equal(s.perkOffer, null);
  E.retryStage(s, E.makeRng(3)); E.advanceStage(s, E.makeRng(3));
  s.phase = 'defeat';
  assert.equal(E.offerMercy(s, E.makeRng(4)), true, 'a new monster, a new chance');
});

test('every perk does what it says, more when repeated, and never helps the monster', () => {
  const grows = (value) => { const v = [0, 1, 2].map(value); assert.ok(v[0] < v[1] && v[1] < v[2], String(v)); };
  const hitAs = (actor, color, perks, roll) => {
    const s = withPerks(board([]), perks);
    return [s, E.applyCluster(s, { color, n: 3, cells: [] }, actor, false, roll)];
  };
  grows((r) => hitAs('player', 'fire', { ember: r }, ALWAYS)[0].enemy.burn.turns);
  assert.equal(hitAs('enemy', 'fire', { ember: 2 }, ALWAYS)[0].player.burn.turns, 3);
  // A roll of 0.2 misses the plain 15%, and lands with one rank.
  assert.equal(hitAs('player', 'water', {}, () => 0.2)[1].effect, undefined);
  assert.equal(hitAs('player', 'water', { hex: 1 }, () => 0.2)[1].effect, 'chill');
  assert.equal(hitAs('enemy', 'water', { hex: 1 }, () => 0.2)[1].effect, undefined);
  for (const [rank, land] of [[0, 8], [1, 7], [2, 6]]) {
    const s = withPerks(board([]), { vent: rank });
    own(s, 'player', tiles(land)); assert.equal(E.canErupt(s, 'player'), true);
    s.land.fill(0); own(s, 'player', tiles(land - 1)); assert.equal(E.canErupt(s, 'player'), false);
    s.land.fill(0); own(s, 'enemy', tiles(7)); assert.equal(E.canErupt(s, 'enemy'), false);
  }
  const blast = (actor, r) => {
    const s = withPerks(mixedRow(), { blast: r }); s.specials[at(4, 0)] = 'row';
    return play(s, actor, SWAP).find((e) => e.type === 'blast').damage;
  };
  grows((r) => blast('player', r));
  const home = (actor, r) => {
    const s = withPerks(lineUp('fire'), { roots: r }); own(s, actor, [at(4, 0), at(4, 1), at(4, 2)]);
    return match(play(s, actor, SWAP)).damage;
  };
  grows((r) => home('player', r)); assert.equal(home('enemy', 2), home('enemy', 0));
  grows((r) => E.startTurn(withPerks(board([]), { spring: r }), 'player').healed);
  assert.equal(E.startTurn(withPerks(board([]), { spring: 2 }), 'enemy').healed, 0);
  grows((r) => {
    const s = E.createRunState(1); s.player.perks = { guard: r };
    E.advanceStage(s, E.makeRng(1)); assert.equal(s.enemy.ward, 0);
    return s.player.ward;
  });
});

test('a run saved before perks carries on, against the gentler monsters', () => {
  const s = E.createRunState(4);
  E.advanceStage(s, E.makeRng(1)); E.advanceStage(s, E.makeRng(2));
  const want = s.enemy.maxHp;
  for (const p of [s.player, s.stageStart.player]) { delete p.perks; p.xp = 31; }
  delete s.perkOffer; delete s.mercy;
  s.enemy.maxHp = s.enemy.hp = 666;
  E.upgradeSave(s);
  // Later changes to the numbers reach a saved run too, keeping the share of health left.
  s.enemy.maxHp *= 2; E.upgradeSave(s); assert.equal(s.enemy.hp, Math.round(want / 2)); s.enemy.hp = want;
  assert.equal(E.isValidState(s), true); assert.equal(s.player.xp, 31); assert.equal(s.enemy.maxHp, want);
  // Saved in camp: the perk for that win is still on offer.
  delete s.player.perks; delete s.perkOffer; s.phase = 'training';
  E.upgradeSave(s);
  assert.equal(s.perkOffer.length, 3); assert.equal(E.isValidState(s), true);
});

test('a run saved on the live version carries on', () => {
  const s = JSON.parse(JSON.stringify(E.createRunState(4)));
  delete s.specials; delete s.recent; s.player.xp = 31;
  for (const d of [s.player, s.enemy, s.stageStart.player, s.stageStart.enemy]) ['chilled', 'stunned', 'tripped', 'steady'].forEach((k) => delete d[k]);
  E.upgradeSave(s);
  assert.equal(E.isValidState(s), true); assert.equal(s.player.xp, 31);
  assert.ok(s.specials.every((k) => k === null));
});

test('a turn lasts 20 seconds and training makes it longer', () => {
  const s = E.createRunState(1);
  assert.equal(E.turnSeconds(s), 20);
  s.player.xp = 1000;
  assert.equal(E.buyUpgrade(s, 'time').ok, true);
  assert.ok(E.turnSeconds(s) > 20);
});

test('two passes in a row hit both duelists and refresh the board; one does not', () => {
  const s = run(lineUp('fire'));
  assert.equal(E.passTurn(s, 'player'), false);
  assert.equal(E.passTurn(s, 'enemy'), true);
  const before = s.board;
  const hits = E.riftStorm(s, E.makeRng(2));
  assert.equal(hits.length, 2);
  assert.ok(s.player.hp < 5000 && s.enemy.hp < 5000);
  assert.notDeepEqual(s.board, before);
  assert.ok(E.legalMoves(s, 'player').length && E.legalMoves(s, 'enemy').length);

  const t = run(lineUp('fire'));
  E.passTurn(t, 'enemy'); play(t, 'player', SWAP);
  assert.equal(E.passTurn(t, 'enemy'), false, 'a move in between resets the count');
});

test('the monster plays the colour it announced whenever it still can', () => {
  let kept = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const s = E.createRunState(seed);
    s.stage = 1 + (seed % 5);
    E.planIntent(s);
    assert.ok(s.intent);
    const pick = E.chooseEnemyMove(s);
    assert.ok(pick.clusters.some((c) => c.color === s.intent));
    kept++;
  }
  assert.equal(kept, 25);
  const s = E.createRunState(3);
  s.intent = 'fire'; s.board = lineUp('bronze');
  assert.ok(E.chooseEnemyMove(s), 'a denied monster still plays something');
});

test('monsters have a weakness and a resistance that change damage', () => {
  const plain = match(play(run(lineUp('bronze')), 'player', SWAP)).damage;
  const weak = run(lineUp('bronze')); weak.enemy.weak = 'bronze';
  const tough = run(lineUp('bronze')); tough.enemy.resist = 'bronze';
  assert.ok(match(play(weak, 'player', SWAP)).damage > plain);
  assert.ok(match(play(tough, 'player', SWAP)).damage < plain);
  for (let stage = 1; stage <= 8; stage++) {
    const e = E.nextEnemy(stage);
    assert.ok(E.ATTACK_COLORS.includes(e.weak) && E.ATTACK_COLORS.includes(e.resist) && e.weak !== e.resist);
  }
});

const owner = (s, id, side) => {
  if (side === 'player') s.player.skills = [{ id, level: 1, energy: E.skillCost(1) }];
  else { s.enemy.kind = Object.keys(E.SKILLS).includes(id) ? E.SKILLS[id].kind : 'slime'; s.enemy.skill = id; s.enemy.energy = E.skillCost(1); }
  return s;
};

test('skills charge on their own colour only, and clearing the monster\'s colour drains it', () => {
  const s = run(lineUp('fire'));
  s.player.skills = [{ id: 'ignite', level: 1, energy: 0 }, { id: 'drain', level: 1, energy: 0 }];
  s.enemy.kind = 'bat'; s.enemy.energy = 5;
  play(s, 'player', SWAP);
  assert.equal(s.player.skills[0].energy, 3); assert.equal(s.player.skills[1].energy, 0);
  assert.equal(s.enemy.energy, 2);
  const t = run(lineUp('fire')); t.enemy.kind = 'bat'; t.player.skills = [{ id: 'ignite', level: 1, energy: 2 }];
  play(t, 'enemy', SWAP);
  assert.equal(t.enemy.energy, 3); assert.equal(t.player.skills[0].energy, 2, 'the monster cannot drain you');
});

test('a skill works only when full, empties, and is limited to one a turn', () => {
  const s = run(board([]));
  s.player.skills = [{ id: 'ooze', level: 1, energy: 5 }, { id: 'ignite', level: 1, energy: 6 }];
  assert.equal(E.useSkill(s, 'player', 0, E.makeRng(1)), null);
  assert.ok(E.useSkill(s, 'player', 1, E.makeRng(1)));
  assert.equal(s.player.skills[1].energy, 0);
  s.player.skills[0].energy = 6;
  assert.equal(E.useSkill(s, 'player', 0, E.makeRng(1)), null, 'one a turn');
  E.startTurn(s, 'player');
  assert.ok(E.useSkill(s, 'player', 0, E.makeRng(1)));
});

test('Ooze claims 6 tiles, Ignite lights 4 runes without matching them, Drain steals ward and power', () => {
  for (const [me, foe, id] of BOTH) {
    for (let seed = 1; seed <= 20; seed++) {
      const o = owner(run(board([])), 'ooze', me);
      o.land[3] = id; o.guard = { by: foe, cells: [7] };
      assert.equal(E.useSkill(o, me, 0, E.makeRng(seed)).cells.length, 6);
      assert.equal(o.land.filter((v) => v === id).length, 7); assert.equal(o.land[7], 0, 'locked tiles are spared');
      const g = owner(E.createRunState(seed), 'ignite', me), before = g.board.filter((c) => c === 'fire').length;
      E.useSkill(g, me, 0, E.makeRng(seed));
      assert.equal(g.board.filter((c) => c === 'fire').length, before + 4);
      assert.equal(E.findClusters(g.board).length, 0);
    }
    const d = owner(run(board([])), 'drain', me);
    assert.equal(E.useSkill(d, me, 0, E.makeRng(1)), null, 'nothing to steal');
    Object.assign(d[foe], { ward: 0.6, power: 0.75 }); d[me].power = 2;
    E.useSkill(d, me, 0, E.makeRng(1));
    assert.deepEqual([d[me].ward, d[me].power, d[foe].ward, d[foe].power], [0.6, 2, 0, 0]);
  }
});

test('Knight\'s Charge gives exactly one more swap, and land from both swaps stays locked', () => {
  for (const [me, foe] of BOTH) {
    const s = owner(run(lineUp('fire')), 'rush', me);
    E.useSkill(s, me, 0, E.makeRng(1));
    play(s, me, SWAP);
    const first = s.guard.cells.slice();
    assert.ok(first.length); assert.equal(E.endSwap(s, me), true);
    s.board = board([[2, 0, 'water'], [2, 1, 'water'], [1, 2, 'water']]);
    play(s, me, [at(1, 2), at(2, 2)]);
    assert.equal(E.endSwap(s, me), false);
    assert.ok(first.every((i) => E.lockedFor(s, foe).includes(i)));
    assert.ok(E.lockedFor(s, foe).includes(at(2, 0)));
  }
  const s = owner(run(lineUp('fire')), 'rush', 'player');
  E.useSkill(s, 'player', 0, E.makeRng(1)); play(s, 'player', SWAP); E.endSwap(s, 'player');
  const locks = s.guard.cells.length;
  assert.equal(E.passTurn(s, 'player'), false);
  assert.equal(s.passes, 0, 'running out of time on the second swap is not a pass'); assert.equal(s.guard.cells.length, locks);
});

test('Knight\'s Charge bends no rules: locks, stun, chill and the no-two-in-a-row rule hold for the whole turn', () => {
  for (const [me, foe] of BOTH) {
    const fresh = () => { const s = owner(run(lineUp('heal')), 'rush', me); s.board = board([[4, 0, 'heal'], [4, 1, 'heal'], [4, 2, 'fire'], [5, 2, 'heal']]); return s; };
    const s = fresh(), bomb = at(6, 4);
    s.guard = { by: foe, cells: [bomb, at(6, 5)] }; s.specials[bomb] = 'bomb';
    Object.assign(s[me], { stunned: true, chilled: true });
    E.useSkill(s, me, 0, E.makeRng(1)); play(s, me, SWAP);
    assert.equal(E.endSwap(s, me), true);
    assert.ok([bomb, at(6, 5)].every((i) => E.lockedFor(s, me).includes(i)), 'the opponent\'s locks last the whole turn');
    s.board = board([[6, 3, 'water'], [6, 4, 'water'], [5, 5, 'water']]);
    assert.equal(legal(s, me, [at(5, 5), at(6, 5)]), false);
    assert.equal(s[me].stunned, true); assert.equal(s[me].chilled, true);
    s.board = lineUp('fire');
    assert.equal(legal(s, me, SWAP), false, 'still no attack runes');
    s.board = fresh().board; play(s, me, SWAP);
    assert.equal(E.endSwap(s, me), false);
    assert.deepEqual([s[me].stunned, s[me].chilled, s[me].steady], [false, false, true]);
    const t = fresh(); t[me].stunned = true;
    E.useSkill(t, me, 0, E.makeRng(1)); play(t, me, SWAP); E.endSwap(t, me); E.passTurn(t, me);
    assert.deepEqual([t[me].stunned, t[me].steady], [false, true], 'the same when time runs out on the second swap');
  }
  // A locked bomb that falls during the first swap stays locked where it lands.
  const s = owner(run(board([[4, 0, 'heal'], [4, 1, 'heal'], [4, 2, 'fire'], [5, 2, 'heal']])), 'rush', 'enemy');
  s.specials[at(2, 0)] = 'bomb'; s.guard = { by: 'player', cells: [at(2, 0)] };
  E.useSkill(s, 'enemy', 0, E.makeRng(1));
  for (const ev of E.resolveTurn(s, 'enemy', { a: SWAP[0], b: SWAP[1] }, E.makeRng(1))) void ev;
  E.endSwap(s, 'enemy');
  const now = s.specials.indexOf('bomb');
  assert.ok(now > at(2, 0)); assert.deepEqual(E.lockedFor(s, 'enemy'), [now], 'the lock moves with it');
});

test('a Shuffle Scroll always finishes, and is kept when no playable board exists', () => {
  const s = run(board([])); s.land.fill(2); s.player.items = ['scroll']; s.specials[5] = 'bomb';
  const before = JSON.stringify(s);
  assert.equal(E.useItem(s, 0, E.makeRng(1)).failed, true);
  assert.equal(JSON.stringify(s), before, 'nothing is spent or changed');
});

test('a full monster skill waits for the monster\'s own turn, and can be drained first', () => {
  const s = owner(run(lineUp('fire')), 'ignite', 'enemy');
  play(s, 'player', SWAP);
  assert.equal(E.enemySkill(s, E.makeRng(1)), null);
  const t = owner(run(lineUp('water')), 'ignite', 'enemy');
  play(t, 'player', SWAP);
  assert.equal(E.enemySkill(t, E.makeRng(1)).id, 'ignite');
});

test('every kind of monster uses its skill', () => {
  const used = {};
  Object.keys(E.SKILLS).forEach((id) => {
    const from = Array.from({ length: 12 }, (_, i) => i + 1).find((stage) => E.nextEnemy(stage).kind === E.SKILLS[id].kind);
    for (let seed = 1; seed <= 90 && !used[id]; seed++) {
      simulateRun(seed, 'casual', (ev) => { if (ev.type === 'skill' && ev.actor === 'enemy') used[ev.id] = (used[ev.id] || 0) + 1; }, { from, rifts: 1 });
    }
  });
  console.log('    ' + JSON.stringify(used));
  assert.deepEqual(Object.keys(used).sort(), Object.keys(E.SKILLS).sort());
});

test('a win gives coins and the monster\'s skill; a repeat charges faster; a third can be exchanged', () => {
  const s = E.createRunState(4), rng = E.makeRng(4);
  // Each monster brings the older of its two skills.
  s.enemy.skill = null;
  assert.deepEqual(s.player.items, ['potion']); assert.equal(s.player.coins, 0); assert.deepEqual(s.player.skills, []);
  const win = () => { s.phase = 'training'; return E.collectLoot(s); };
  win(); assert.equal(s.player.coins, 30); assert.equal(s.player.skills[0].id, 'ooze');
  E.advanceStage(s, rng); s.enemy.skill = null; win(); assert.deepEqual(s.player.skills.map((k) => k.id), ['ooze', 'drain']);
  E.advanceStage(s, rng); win(); assert.deepEqual(s.player.skills.map((k) => k.id), ['ooze', 'drain']);
  assert.equal(s.skillOffer.id, 'bramble');
  assert.equal(s.player.coins, 30 + 30 + 60, 'bosses pay double');
  assert.equal(E.swapSkill(s, 1), true);
  assert.deepEqual(s.player.skills.map((k) => k.id), ['ooze', 'bramble']); assert.equal(s.skillOffer.id, 'drain', 'changing your mind is allowed');
  E.advanceStage(s, rng); assert.equal(s.skillOffer, null);
  s.enemy = E.nextEnemy(1); win(); assert.equal(s.player.skills[0].level, 2);
  assert.ok(E.skillCost(2) < E.skillCost(1)); assert.ok(E.skillCost(99) >= 3);
});

test('items do what they say, are used up, cost no turn, and are limited to one a turn', () => {
  const s = run(board([])), rng = E.makeRng(2);
  s.player.items = ['potion', 'flask', 'scroll'];
  s.player.maxHp = 200; s.player.hp = 200;
  assert.equal(E.useItem(s, 0, rng), null, 'no potion at full health'); assert.equal(s.player.items.length, 3);
  s.player.hp = 50;
  assert.equal(E.useItem(s, 0, rng).amount, 80); assert.equal(s.player.hp, 130); assert.deepEqual(s.player.items, ['flask', 'scroll']);
  s.enemy.ward = 0.8;
  assert.equal(E.useItem(s, 0, rng), null, 'one a turn');
  E.startTurn(s, 'player');
  const hp = s.enemy.hp; E.useItem(s, 0, rng);
  assert.equal(hp - s.enemy.hp, 4 * E.attackOf(s, 'player')); assert.equal(s.enemy.ward, 0.8);
  E.startTurn(s, 'player');
  const old = s.board.join(); s.land[0] = 1;
  E.useItem(s, 0, rng);
  assert.notEqual(s.board.join(), old); assert.equal(s.land[0], 1); assert.ok(E.legalMoves(s, 'player').length);
  assert.equal(E.findClusters(s.board).length, 0); assert.deepEqual(s.player.items, []); assert.equal(s.passes, 0);
});

test('the shop sells for coins, fills three slots, and works after a loss', () => {
  const s = E.createRunState(6);
  s.phase = 'training'; s.player.coins = 1000;
  for (const id of Object.keys(E.ITEMS)) assert.ok(E.ITEMS[id].cost > 0);
  assert.equal(E.buyItem(s, 'flask'), true); assert.equal(s.player.coins, 1000 - E.ITEMS.flask.cost);
  assert.equal(E.buyItem(s, 'nap'), false);
  E.buyItem(s, 'scroll'); assert.equal(E.buyItem(s, 'scroll'), false, 'the bag is full');
  const t = E.createRunState(6);
  t.stageStart.player.coins = t.player.coins = E.ITEMS.potion.cost;
  t.player.items = []; t.player.hp = 0; t.phase = 'defeat';
  assert.equal(E.buyItem(t, 'potion'), true); assert.equal(E.buyItem(t, 'potion'), false, 'no coins left');
  E.retryStage(t, E.makeRng(1));
  assert.deepEqual(t.player.items, ['potion', 'potion'], 'the used potion comes back with the bought one'); assert.equal(t.player.coins, 0);
  assert.equal(E.buyItem(t, 'scroll'), false, 'not during a fight');
});

test('older saves get a bag and the skills of the monsters already beaten; bad saves are refused', () => {
  const s = E.createRunState(8), rng = E.makeRng(8);
  for (let i = 0; i < 3; i++) E.advanceStage(s, rng);
  const old = JSON.parse(JSON.stringify(s));
  delete old.skillOffer;
  for (const p of [old.player, old.stageStart.player]) { delete p.skills; delete p.items; delete p.coins; delete p.used; delete p.encore; }
  for (const e of [old.enemy, old.stageStart.enemy]) { delete e.energy; delete e.encore; }
  E.upgradeSave(old);
  assert.equal(E.isValidState(old), true);
  assert.deepEqual(old.player.items, ['potion']); assert.deepEqual(old.player.skills.map((k) => k.id), ['ignite', 'drain']);
  E.retryStage(old, rng); assert.equal(old.player.skills.length, 2);
  for (const spoil of [(x) => { x.player.items = ['cake']; }, (x) => { x.player.coins = -1; }, (x) => { x.player.skills = [{ id: 'nap', level: 1, energy: 0 }]; },
    (x) => { x.enemy.energy = 'lots'; }, (x) => { x.player.items = ['potion', 'potion', 'potion', 'potion']; }, (x) => { x.skillOffer = { id: 'nap' }; }]) {
    const bad = JSON.parse(JSON.stringify(s)); spoil(bad); assert.equal(E.isValidState(bad), false);
  }
});

test('a player who saves up and erupts clears more rifts than one who never does', () => {
  const total = (options) => simulateSeeds(1, 120, 'casual', Object.assign({ rifts: 15 }, options)).reduce((a, b) => a + b, 0);
  const erupts = total({ eruptAt: 15 }), never = total({ eruptAt: 99 });
  console.log('    erupting ' + (erupts / 120).toFixed(1) + ' rifts, never ' + (never / 120).toFixed(1));
  assert.ok(erupts > never);
});

console.log('\nAll ' + passed + ' acceptance tests passed' + (parts > 1 ? ' in part ' + part + ' of ' + parts : '') + '.');
