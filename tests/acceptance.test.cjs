/* Acceptance tests for docs/plans/elements-and-territory-20270101.md (first half). */
'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const { simulateRun } = require('./simulate.cjs');
const Tutorial = require('../js/tutorial.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (err) { console.error('  ✗ ' + name); throw err; }
}

const BOTH = [['player', 'enemy', 1], ['enemy', 'player', 2]];
const at = (row, col) => row * 9 + col;

/** A settled board with no matches, then the given [row, col, colour] runes. */
function board(placed) {
  const calm = ['heal', 'ward', 'power'];
  const b = Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + (i % 9)) % 3]);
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

test('9×9 board, seven runes, every fresh board has a legal swap', () => {
  assert.equal(E.COLS, 9); assert.equal(E.ROWS, 9); assert.equal(E.COLORS.length, 7);
  for (let seed = 1; seed <= 40; seed++) {
    const s = E.createRunState(seed);
    assert.equal(s.board.length, 81);
    assert.equal(E.findClusters(s.board).length, 0);
    assert.ok(E.legalMoves(s, 'player').length > 0);
  }
});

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

  test(me + ': the four-colour square hits far harder than a match', () => {
    const square = board([[0, 0, 'fire'], [0, 1, 'water'], [1, 0, 'lightning'], [1, 2, 'bronze']]);
    const swap = [at(1, 1), at(1, 2)];
    const s = run(square);
    assert.equal(legal(s, me, swap), true);
    const burst = play(s, me, swap).find((e) => e.type === 'burst').result;
    const single = match(play(run(lineUp('bronze')), me, SWAP)).damage;
    assert.ok(burst.damage >= single * 2, burst.damage + ' vs ' + single);
  });

  test(me + ': chains deal half damage and leave stored power alone', () => {
    // Clearing (5..7, 4) drops the bronze at (4,4) to row 7, between two others.
    const s = run(board([[5, 4, 'fire'], [6, 4, 'fire'], [7, 5, 'fire'],
      [4, 4, 'bronze'], [7, 3, 'bronze'], [7, 4, 'bronze'], [8, 5, 'bronze']]));
    s[me].power = 0;
    const events = [];
    // Falling runes: (7,4) bronze swaps with (7,5) fire; (7,3) bronze waits.
    const gen = E.resolveTurn(s, me, { a: at(7, 4), b: at(7, 5) }, E.makeRng(3));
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
    for (const [r, c] of [[5, 3], [6, 1], [6, 2], [7, 0]]) s.land[at(r, c)] = owner;
    const before = play(s, me, SWAP).find((e) => e.type === 'land');
    assert.equal(before.captured.length, 4);
    assert.ok(before.damage > 0);
    assert.equal(s.land[at(5, 0)], owner);

    const big = run(lineUp('fire'));
    for (let r = 5; r < 9; r++) for (let c = 0; c < 9; c++) big.land[at(r, c)] = 3 - owner;
    for (let c = 3; c < 9; c++) big.land[at(4, c)] = owner;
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
    s.board = board([[0, 5, 'water'], [0, 6, 'water'], [1, 7, 'water']]);
    const elsewhere = [at(0, 7), at(1, 7)];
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
        const used = [m.a, m.b].concat(m.clusters.flatMap((c) => c.cells), m.square || []);
        assert.ok(!used.some((i) => taken.includes(i)));
      }
      // Every swap that still matches with the locked runes left out is open, including the colour just matched.
      const open = s.board.map((color, i) => (taken.includes(i) ? null : color));
      const clear = E.legalMoves(s, me).filter((m) => {
        if (taken.includes(m.a) || taken.includes(m.b)) return false;
        const left = E.readSwap(open, m.a, m.b);
        return left.clusters.length > 0 || !!left.square;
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

/** lineUp('fire'), with one of each attack rune where a row rune or bomb would sweep it. */
const mixedRow = () => {
  const b = lineUp('fire');
  [[4, 4, 'fire'], [4, 5, 'water'], [4, 6, 'lightning'], [4, 7, 'bronze'], [3, 1, 'bronze']].forEach(([r, c, color]) => { b[at(r, c)] = color; });
  return b;
};

for (const [me, foe] of BOTH) {
  test(me + ': every rune a row rune clears does its own job at double strength', () => {
    const sweep = (colors, set) => {
      const b = lineUp('fire');
      colors.forEach((color, i) => { b[at(4, 3 + i)] = color; });
      const s = run(b); s.specials[at(4, 1)] = 'row'; if (set) set(s);
      return [s, play(s, me, SWAP).find((e) => e.type === 'blast')];
    };
    // A third of a match of 3 for each rune, doubled: 15 attack x (0.9 + 0.8 + 1 + 1.25) x 2/3.
    const calm = ['heal', 'heal'], all = ['water', 'fire', 'lightning', 'bronze'].concat(calm);
    let [s, hit] = sweep(all, (x) => { x[foe].ward = 1; });
    assert.equal(hit.damage, 40, 'straight through a ward');
    assert.equal(hit.healed, 2000); assert.equal(s[me].hp, 7000);
    for (const k of ['burn']) assert.equal(s[foe][k], null);
    for (const k of ['chilled', 'stunned', 'tripped']) assert.equal(s[foe][k], false);
    [s, hit] = sweep(['ward', 'power', 'ward', 'power', 'heal', 'heal']);
    assert.equal(hit.damage, 0); assert.equal(s[foe].hp < 5000, true, 'the match itself still hits');
    assert.ok(Math.abs(s[me].ward - 0.4 * 4 / 3) < 1e-9); assert.ok(Math.abs(s[me].power - 1) < 1e-9);
    [, hit] = sweep(all, (x) => { x[foe].weak = 'bronze'; });
    assert.ok(hit.damage > 40, 'weak spots count');
  });
}

/** Every step of a whole turn, chains included. */
const whole = (s, actor, swap, seed) => Array.from(E.resolveTurn(s, actor, { a: swap[0], b: swap[1] }, E.makeRng(seed || 1)));
const own = (s, actor, cells) => cells.forEach((i) => { s.land[i] = actor === 'player' ? 1 : 2; });
const tiles = (n) => Array.from({ length: n }, (_, i) => 80 - i);

for (const [me, foe, owner] of BOTH) {
  test(me + ': a swap matches diagonals of 3 and one-colour squares', () => {
    // Moving (4,3) left to (4,2) completes each shape.
    for (const [placed, n] of [[[[2, 0], [3, 1]], 3], [[[3, 1], [5, 3]], 3], [[[3, 3], [5, 1]], 3], [[[4, 1], [5, 1], [5, 2]], 4]]) {
      const s = run(board([[4, 3, 'fire'], ...placed.map(([r, c]) => [r, c, 'fire'])]));
      assert.equal(legal(s, me, [at(4, 2), at(4, 3)]), true);
      assert.equal(match(play(s, me, [at(4, 2), at(4, 3)])).n, n);
    }
  });

  test(me + ': diagonals and squares already on the board stay put', () => {
    const shapes = [[0, 6, 'bronze'], [1, 7, 'bronze'], [2, 8, 'bronze'], [0, 0, 'water'], [0, 1, 'water'], [1, 0, 'water'], [1, 1, 'water']];
    const s = run(lineUp('fire')); shapes.forEach(([r, c, color]) => { s.board[at(r, c)] = color; });
    assert.equal(E.findClusters(s.board).length, 0);
    const hits = play(s, me, SWAP).filter((e) => e.type === 'match');
    assert.deepEqual(hits.map((e) => e.result.color), ['fire']);
  });

  test(me + ': matching 4 leaves a row rune and 5 a bomb, locked to the opponent for a turn', () => {
    for (const [extra, kind] of [[[[4, 3, 'fire']], 'row'], [[[4, 3, 'fire'], [4, 4, 'fire']], 'bomb'], [[], null]]) {
      const b = lineUp('fire'); extra.forEach(([r, c, color]) => { b[at(r, c)] = color; });
      const s = run(b);
      whole(s, me, SWAP, 3);
      const made = s.specials.flatMap((k, i) => (k ? [i] : []));
      assert.deepEqual(made.map((i) => s.specials[i]), kind ? [kind] : []);
      if (!kind) continue;
      assert.equal(s.board[made[0]], 'fire');
      assert.ok(s.guard.cells.includes(made[0]));
      assert.ok(E.legalMoves(s, foe).every((m) => !E.guardedCells(s, foe, m).length));
    }
  });

  test(me + ': matching a special rune clears its area, claims it and deals more', () => {
    const plain = match(play(run(lineUp('fire')), me, SWAP)).damage;
    for (const kind of ['row', 'bomb']) {
      const s = run(mixedRow()); s.specials[at(4, 1)] = kind;
      const hp = s[foe].hp;
      const events = play(s, me, SWAP);
      const blast = events.find((e) => e.type === 'blast');
      assert.ok(blast.damage > 0);
      assert.ok(hp - s[foe].hp > plain);
      assert.ok(blast.cells.every((i) => s.land[i] === owner));
      if (kind === 'row') for (let c = 0; c < 9; c++) assert.equal(s.land[at(4, c)], owner);
    }
    const s = run(lineUp('fire')); s.specials[at(4, 1)] = 'row'; s.specials[at(4, 7)] = 'bomb';
    assert.ok(play(s, me, SWAP).find((e) => e.type === 'blast').cells.includes(at(5, 7)), 'one sets off another');
  });

  test(me + ': eruption needs 10 tiles, grows with land, and keeps only the newest', () => {
    const s = run(lineUp('fire'));
    own(s, me, tiles(9)); assert.equal(E.canErupt(s, me), false);
    own(s, me, tiles(10)); assert.equal(E.canErupt(s, me), true);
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
    const shield = run(lineUp('fire')); own(shield, me, tiles(10)); shield[foe].ward = 0.5;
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
    assert.ok(E.legalMoves(s, foe).every((m) => !m.square && m.clusters.every((c) => !E.ATTACK_COLORS.includes(c.color))));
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

test('the tutorial teaches six steps with real moves, and the last one wins', () => {
  const s = E.createRunState(1);
  Tutorial.begin(s);
  assert.equal(Tutorial.LESSONS.length, 6);
  const taught = Tutorial.LESSONS.map((_, i) => {
    const lesson = Tutorial.setup(s, i), hp = s.enemy.hp, move = lesson.move;
    assert.ok(E.isValidState(s), lesson.title);
    assert.equal(E.findClusters(s.board).length, 0, lesson.title + ' starts settled');
    assert.equal(E.canErupt(s, 'player'), !!move.erupt);
    let events;
    if (move.erupt) events = [E.erupt(s, 'player')];
    else {
      assert.ok(legal(s, 'player', [move.a, move.b]), lesson.title);
      events = Array.from(E.resolveTurn(s, 'player', move, E.makeRng(lesson.seed)));
      assert.ok(events.every((e) => !(e.wave > 1)), lesson.title + ' does not chain');
    }
    assert.ok(s.enemy.hp < hp, lesson.title + ' does damage');
    if (i < 5) assert.ok(s.enemy.hp > 0, lesson.title + ' leaves the slime standing');
    return events.map((e) => e.type);
  });
  assert.equal(s.enemy.hp, 0);
  assert.equal(s.player.hp, s.player.maxHp);
  assert.ok(taught[3].includes('blast')); assert.ok(taught[4].includes('burst')); assert.ok(taught[5].includes('erupt'));
});

test('the monster announces an eruption, and losing the land stops it', () => {
  const s = E.createRunState(2);
  own(s, 'enemy', tiles(30)); s.player.hp = 5;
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
  for (const [rank, land] of [[0, 10], [1, 8], [2, 6]]) {
    const s = withPerks(board([]), { vent: rank });
    own(s, 'player', tiles(land)); assert.equal(E.canErupt(s, 'player'), true);
    s.land.fill(0); own(s, 'player', tiles(land - 1)); assert.equal(E.canErupt(s, 'player'), false);
    s.land.fill(0); own(s, 'enemy', tiles(9)); assert.equal(E.canErupt(s, 'enemy'), false);
  }
  const blast = (actor, r) => {
    const s = withPerks(mixedRow(), { blast: r }); s.specials[at(4, 0)] = 'row';
    return play(s, actor, SWAP).find((e) => e.type === 'blast').damage;
  };
  grows((r) => blast('player', r)); assert.equal(blast('enemy', 2), blast('enemy', 0));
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
    const played = pick.square ? 'burst' : null;
    assert.ok(s.intent === played || pick.clusters.some((c) => c.color === s.intent));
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
    const e = E.makeEnemy(stage, 100, 10);
    assert.ok(E.ATTACK_COLORS.includes(e.weak) && E.ATTACK_COLORS.includes(e.resist) && e.weak !== e.resist);
  }
});

test('a player who saves up and erupts clears more rifts than one who never does', () => {
  const total = (options) => {
    let sum = 0;
    for (let seed = 1; seed <= 40; seed++) sum += simulateRun(seed, 'casual', null, options);
    return sum;
  };
  const erupts = total({ eruptAt: 15 }), never = total({ eruptAt: 99 });
  console.log('    erupting ' + (erupts / 40).toFixed(1) + ' rifts, never ' + (never / 40).toFixed(1));
  assert.ok(erupts > never);
});

test('a careful player clears at least 3× as many rifts as a random one', () => {
  const total = (style) => {
    let sum = 0;
    for (let seed = 1; seed <= 24; seed++) sum += simulateRun(seed, style);
    return sum;
  };
  const careful = total('careful'), random = total('random');
  console.log('    careful ' + (careful / 24).toFixed(1) + ' rifts, random ' + (random / 24).toFixed(1));
  assert.ok(careful >= 24, 'careful play clears at least one rift on average');
  assert.ok(careful >= 3 * random);
});

console.log('\nAll ' + passed + ' acceptance tests passed.');
