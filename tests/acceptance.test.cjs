/* Acceptance tests for docs/plans/elements-and-territory-20270101.md (first half). */
'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const { simulateRun } = require('./simulate.cjs');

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
  test(me + ': fire burns for two turns', () => {
    const s = run(lineUp('fire'));
    play(s, me, SWAP);
    for (let i = 0; i < 2; i++) {
      const hp = s[foe].hp;
      assert.ok(E.startTurn(s, foe).burn > 0);
      assert.ok(s[foe].hp < hp);
    }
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
      // Exactly the land taken this turn is locked, and any rune on it, old or new.
      assert.deepEqual(Array.from(new Set(s.guard.cells)).sort((x, y) => x - y), taken);
      for (const m of E.legalMoves(s, foe)) {
        const used = [m.a, m.b].concat(m.clusters.flatMap((c) => c.cells), m.square || []);
        assert.ok(!used.some((i) => taken.includes(i)));
      }
      // Every other matching swap is open to both, including the colour just matched.
      const all = E.legalMoves(s, me);
      const clear = all.filter((m) => ![m.a, m.b].concat(m.clusters.flatMap((c) => c.cells), m.square || []).some((i) => taken.includes(i)));
      assert.equal(E.legalMoves(s, foe).length, clear.length);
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
    s.board = lineUp('bronze');
    assert.equal(legal(s, foe, SWAP), true);
  });
}

test('a turn lasts 5 seconds and training makes it longer', () => {
  const s = E.createRunState(1);
  assert.equal(E.turnSeconds(s), 5);
  s.player.xp = 1000;
  assert.equal(E.buyUpgrade(s, 'time').ok, true);
  assert.ok(E.turnSeconds(s) > 5);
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
