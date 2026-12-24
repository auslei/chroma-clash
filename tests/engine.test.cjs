/* Rule-engine regression tests. Run with: npm test */
'use strict';

const assert = require('node:assert/strict');
const E = require('../js/engine.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    console.error('  ✗ ' + name);
    throw err;
  }
}

function colorBoard(fill, cells, color) {
  // Fill with two OTHER colours in a checkerboard, so the only runs of the
  // tested colour are the cells we explicitly place.
  const other = E.COLORS.filter((c) => c !== color);
  const b = new Array(E.SIZE);
  for (let i = 0; i < E.SIZE; i++) {
    const row = Math.floor(i / 6), col = i % 6;
    b[i] = (row + col) % 2 === 0 ? other[0] : other[1];
  }
  for (const i of cells) b[i] = color;
  return b;
}

function fresh(enemyHp) {
  const s = E.createRunState(99);
  if (enemyHp != null) {
    s.enemy.maxHp = enemyHp;
    s.enemy.hp = enemyHp;
  }
  return s;
}

console.log('Board & matching');

test('defaults: 6×7 board, 100 HP hero, 100 HP / 10 red-base enemy', () => {
  assert.equal(E.COLS, 6);
  assert.equal(E.ROWS, 7);
  assert.equal(E.SIZE, 42);
  const s = E.createRunState(1);
  assert.equal(s.player.hp, 100);
  assert.equal(s.player.maxHp, 100);
  assert.equal(s.enemy.hp, 100);
  assert.equal(s.enemy.maxHp, 100);
  assert.equal(s.enemy.attack, 10);
  assert.equal(s.version, 3);
  assert.equal(s.board.length, 42);
  assert.equal('enemyBoard' in s, false, 'both duelists use one shared board');
  assert.equal(E.findClusters(s.board).length, 0);
  assert.ok(E.findPossibleMove(s.board));
  assert.equal(s.pendingYellow, 0);
  assert.equal(s.shield, 0);
  assert.equal(s.enemyPending, 0);
  assert.equal(s.enemyWard, 0);
  assert.equal(E.attackForRank(0), 15);
  assert.equal(E.maxHpForRank(0), 100);
});

test('a fresh board is settled, full, and has a valid move', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const b = E.makeBoard(E.makeRng(seed));
    assert.equal(b.length, 42);
    assert.ok(b.every((c) => E.COLORS.includes(c)));
    assert.equal(E.findClusters(b).length, 0);
    assert.ok(E.findPossibleMove(b));
  }
});

test('makeBoard is playable across 75 random seeds', () => {
  for (let seed = 100; seed < 175; seed++) {
    const b = E.makeBoard(E.makeRng(seed));
    assert.ok(b);
    assert.equal(E.findClusters(b).length, 0);
    assert.ok(E.findAllMoves(b).length >= 2);
    assert.ok(E.findAllMoves(b).some((m) => m.clusters.some((c) => c.cells.length >= 4)), 'at least one 4+ opening');
  }
});

test('adjacency only counts up/down/left/right (no row wrapping)', () => {
  assert.equal(E.areAdjacent(0, 1), true);
  assert.equal(E.areAdjacent(0, 6), true);
  assert.equal(E.areAdjacent(5, 6), false); // end of row 0 to start of row 1
  assert.equal(E.areAdjacent(0, 2), false);
  assert.equal(E.areAdjacent(10, 11), true);
  assert.equal(E.areAdjacent(-1, 0), false);
});

test('horizontal 4 is one cluster of size 4', () => {
  const b = colorBoard('checker', [14, 15, 16, 17], 'red');
  const cs = E.findClusters(b);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].color, 'red');
  assert.equal(cs[0].n, 4);
  assert.deepEqual(cs[0].cells, [14, 15, 16, 17]);
});

test('vertical 5 is a 5 cluster and qualifies for SUPER', () => {
  const b = colorBoard('checker', [1, 7, 13, 19, 25], 'yellow');
  const cs = E.findClusters(b);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].color, 'yellow');
  assert.equal(cs[0].n, 5);
  assert.equal(cs[0].rawSize, 5);
});

test('plus/L shapes merge intersecting runs and count unique runes', () => {
  // Vertical 3 at column 2 (indices 8,14,20) crosses horizontal 4 (12..15).
  const plus = colorBoard('checker', [8, 14, 20, 12, 13, 15], 'green');
  const pcs = E.findClusters(plus);
  assert.equal(pcs.length, 1);
  assert.equal(pcs[0].color, 'green');
  assert.equal(pcs[0].rawSize, 6); // unique cells, centre counted once
  assert.deepEqual(pcs[0].cells, [8, 12, 13, 14, 15, 20]);

  const l = colorBoard('checker', [8, 14, 20, 21, 22], 'red');
  const lcs = E.findClusters(l);
  assert.equal(lcs.length, 1);
  assert.equal(lcs[0].rawSize, 5);
  assert.equal(lcs[0].n, 5);
});

test('a same-colour tile that is not part of a run is NOT pulled in', () => {
  // Red run 0,1,2 plus a loose red at index 8 directly below the centre.
  const b = colorBoard('checker', [0, 1, 2, 8], 'red');
  const cs = E.findClusters(b);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].rawSize, 3);
  assert.equal(cs[0].color, 'red');
  assert.deepEqual(cs[0].cells, [0, 1, 2]);
});

test('raw clusters are capped to 7 for the effect scale', () => {
  // Cross: horizontal 7? six-wide board caps horizontal; use vertical 7 plus horizontal 6 => 12 unique.
  const cells = [];
  for (let y = 0; y < 7; y++) cells.push(y * 6 + 2);
  for (let x = 0; x < 6; x++) cells.push(3 * 6 + x);
  const cs = E.findClusters(colorBoard('checker', cells, 'yellow'));
  assert.ok(cs.length === 1);
  assert.ok(cs[0].rawSize > 7);
  assert.equal(cs[0].n, 7);
});

test('findPossibleMove returns a swap that creates a real cluster', () => {
  const b = E.makeBoard(E.makeRng(7));
  const move = E.findPossibleMove(b);
  assert.ok(move);
  assert.equal(E.areAdjacent(move.a, move.b), true);
  const after = E.swapped(b, move.a, move.b);
  assert.ok(E.findClusters(after).length > 0);
});

test('swapping is non-mutating', () => {
  const b = E.makeBoard(E.makeRng(4));
  const copy = b.slice();
  const swap = E.swapped(b, 0, 1);
  assert.deepEqual(b, copy);
  assert.equal(swap[0], copy[1]);
  assert.equal(swap[1], copy[0]);
});

test('collapseBoard drops survivors and refills from the top', () => {
  const b = colorBoard('checker', [26, 27, 28], 'red'); // row 4, cols 2..4
  const cleared = new Set([26, 27, 28]);
  const res = E.collapseBoard(b, cleared, E.makeRng(12));
  assert.equal(res.board.length, 42);
  assert.ok(res.board.every(Boolean));
  assert.equal(res.board[28], b[32]); // tile below (row 5, col 2) falls one row
  assert.equal(res.fresh[28], false);
  assert.ok(res.drops[28] >= 1);
  assert.ok(res.fresh[2] && res.fresh[3] && res.fresh[4]); // refilled top of columns 2, 3, 4
  assert.equal(res.fresh[0], false);
  assert.equal(res.board.slice(24, 27).filter(Boolean).length, 3);
});

test('refills avoid creating combo waves most of the time', () => {
  let extra = 0;
  const total = 600;
  for (let n = 0; n < total; n++) {
    const rng = E.makeRng(n * 7919 + 13);
    const b = E.makeBoard(rng);
    const mv = E.findPossibleMove(b);
    let board = E.swapped(b, mv.a, mv.b);
    let waves = 0;
    while (waves < 24) {
      const clusters = E.findClusters(board);
      if (!clusters.length) break;
      const cleared = new Set();
      clusters.forEach((c) => c.cells.forEach((i) => cleared.add(i)));
      board = E.collapseBoard(board, cleared, rng).board;
      waves++;
    }
    if (waves > 1) extra++;
  }
  assert.ok(extra < total * 0.25, 'combo waves should be uncommon (' + extra + '/' + total + ')');
  assert.ok(extra > 0, 'combos should still happen occasionally');
  assert.ok(E.REFILL_AVOID_CHANCE > 0.7);
});

console.log('Colour effects');

test('RED base damage scales 15 / 23 / 30 / 38 / 45 at base ATK 15', () => {
  const base15 = [3, 4, 5, 6, 7].map((n) => E.previewRed(15, n, 0).normal);
  assert.deepEqual(base15, [15, 23, 30, 38, 45]);
  const base20 = [3, 4, 5, 6, 7].map((n) => E.previewRed(20, n, 0).normal);
  assert.deepEqual(base20, [20, 30, 40, 50, 60]);
  assert.equal(E.previewRed(15, 5, 0).super, true);
  assert.equal(E.previewRed(15, 4, 0).super, false);
});

test('YELLOW charge is applied AFTER the red size bonus', () => {
  const p = E.previewRed(15, 4, 1); // 4-red = 23, +100% = 46
  assert.equal(p.base, 23);
  assert.equal(p.chargeBonus, 23);
  assert.equal(p.normal, 46);
  const q = E.previewRed(20, 4, 0.5); // 30 base + 50% = 45
  assert.equal(q.normal, 45);
  const r = E.previewRed(15, 3, 5); // +500% on 15 = 90
  assert.equal(r.normal, 90);
});

test('YELLOW charges are +50 / +100 / +200 / +250 / +500 and keep the strongest', () => {
  const s = fresh(1000);
  let ev = E.applyCluster(s, { color: 'yellow', n: 3, cells: [] });
  assert.equal(ev.pending, 0.5);
  ev = E.applyCluster(s, { color: 'yellow', n: 5, cells: [] });
  assert.equal(ev.pending, 2);
  ev = E.applyCluster(s, { color: 'yellow', n: 4, cells: [] });
  assert.equal(ev.pending, 2);
  assert.equal(ev.upgraded, false);
  ev = E.applyCluster(s, { color: 'yellow', n: 7, cells: [] });
  assert.equal(ev.pending, 5);
  assert.equal(s.pendingYellow, 5);
});

test('RED consumes YELLOW charge and applies the charged hit exactly', () => {
  const s = fresh(1000);
  E.applyCluster(s, { color: 'yellow', n: 4, cells: [] }); // +100%
  const ev = E.applyCluster(s, { color: 'red', n: 4, cells: [] });
  assert.equal(ev.base, 23);
  assert.equal(ev.chargeBonus, 23);
  assert.equal(ev.normalDamage, 46);
  assert.equal(ev.superDamage, 0);
  assert.equal(s.enemy.hp, 954);
  assert.equal(s.pendingYellow, 0);
  // The next red match is no longer charged.
  const ev2 = E.applyCluster(s, { color: 'red', n: 3, cells: [] });
  assert.equal(ev2.chargeBonus, 0);
  assert.equal(ev2.normalDamage, 15);
  assert.equal(s.enemy.hp, 939);
});

test('RED 5+ performs a SUPER that removes 50% of remaining HP', () => {
  const s = fresh(1000);
  const ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] });
  assert.equal(ev.normalDamage, 30);
  assert.equal(ev.superDamage, 485); // ceil((1000 - 30) * 0.5)
  assert.equal(s.enemy.hp, 485);
  assert.equal(s.stats.supers, 1);
  assert.equal(s.stats.damage, 515);
});

test('RED 5+ with a full +500% YELLOW charge can delete a 1000 HP target', () => {
  const s = fresh(1000);
  E.applyCluster(s, { color: 'yellow', n: 7, cells: [] });
  const ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] });
  assert.equal(ev.base, 30);
  assert.equal(ev.chargeBonus, 150);
  assert.equal(ev.normalDamage, 180);
  assert.equal(ev.superDamage, 410); // ceil(820 / 2)
  assert.equal(s.enemy.hp, 410);
  assert.equal(s.pendingYellow, 0);
});

test('RED damage never overkills and SUPER is skipped if the hit already kills', () => {
  const s = fresh(20);
  const ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] });
  assert.equal(ev.normalDamage, 20);
  assert.equal(ev.superDamage, 0);
  assert.equal(ev.killed, true);
  assert.equal(s.enemy.hp, 0);
});

test('GREEN heals 15 / 23 / FULL for 3 / 4 / 5+ and caps at max HP', () => {
  const s = fresh();
  s.player.maxHp = 150;
  s.player.hp = 40;
  let ev = E.applyCluster(s, { color: 'green', n: 3, cells: [] });
  assert.equal(ev.amount, 15);
  assert.equal(s.player.hp, 55);
  ev = E.applyCluster(s, { color: 'green', n: 4, cells: [] });
  assert.equal(ev.amount, 23);
  assert.equal(s.player.hp, 78);
  ev = E.applyCluster(s, { color: 'green', n: 5, cells: [] });
  assert.equal(ev.amount, 72);
  assert.equal(ev.full, true);
  assert.equal(s.player.hp, 150);
  ev = E.applyCluster(s, { color: 'green', n: 3, cells: [] });
  assert.equal(ev.amount, 0);
  assert.equal(s.player.hp, 150);
});

test('BLUE ward is 30 / 50 / 80 / 100 / 100 and only the best one is kept', () => {
  const s = fresh();
  let ev = E.applyCluster(s, { color: 'blue', n: 3, cells: [] });
  assert.equal(ev.ward, 0.3);
  assert.equal(s.shield, 0.3);
  ev = E.applyCluster(s, { color: 'blue', n: 4, cells: [] });
  assert.equal(ev.ward, 0.5);
  assert.equal(s.shield, 0.5);
  ev = E.applyCluster(s, { color: 'blue', n: 3, cells: [] });
  assert.equal(s.shield, 0.5); // weaker blue never lowers the ward
  ev = E.applyCluster(s, { color: 'blue', n: 5, cells: [] });
  assert.equal(s.shield, 0.8);
  ev = E.applyCluster(s, { color: 'blue', n: 6, cells: [] });
  assert.equal(s.shield, 1);
  ev = E.applyCluster(s, { color: 'blue', n: 7, cells: [] });
  assert.equal(s.shield, 1);
});

test('a player ward reduces the monster\'s next red attack, then is consumed', () => {
  const s = fresh();
  s.enemy.hp = 60;
  E.applyCluster(s, { color: 'blue', n: 4, cells: [] }); // player's 50% ward
  // A non-red monster action must NOT consume the waiting ward.
  const heal = E.applyCluster(s, { color: 'green', n: 3, cells: [] }, 'enemy');
  assert.equal(heal.amount, 15);
  assert.equal(s.enemy.hp, 75);
  assert.equal(s.shield, 0.5);

  const ev = E.applyCluster(s, { color: 'red', n: 3, cells: [] }, 'enemy');
  assert.equal(ev.actor, 'enemy');
  assert.equal(ev.attackStat, 10);
  assert.equal(ev.base, 10);
  assert.equal(ev.normalDamage, 5); // round(10 × 0.5)
  assert.equal(ev.totalDamage, 5);
  assert.equal(ev.prevented, 5);
  assert.equal(s.player.hp, 95);
  assert.equal(s.shield, 0);
  assert.equal(s.stats.damageTaken, 5);

  const next = E.applyCluster(s, { color: 'red', n: 3, cells: [] }, 'enemy');
  assert.equal(next.ward, 0);
  assert.equal(next.totalDamage, 10);
  assert.equal(s.player.hp, 85);
});

test('a player full ward blocks the whole monster 5-red SUPER, then is consumed', () => {
  const s = fresh();
  E.applyCluster(s, { color: 'blue', n: 6, cells: [] }); // 100% ward
  const ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] }, 'enemy');
  assert.equal(ev.normalDamage, 0);
  assert.equal(ev.superRaw, 50); // would have been half of the 100 HP left
  assert.equal(ev.superDamage, 0);
  assert.equal(ev.totalDamage, 0);
  assert.equal(ev.prevented, 70); // ceil(100/2) + 20, all blocked
  assert.equal(s.player.hp, 100);
  assert.equal(s.shield, 0);
  assert.equal(ev.killed, false);
});

test('a 50% player ward reduces both parts of a monster 5-red SUPER', () => {
  const s = fresh();
  s.shield = 0.5;
  const ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] }, 'enemy');
  assert.equal(ev.normalDamage, 10); // 20 × 0.5
  assert.equal(ev.superRaw, 45); // ceil((100 - 10) / 2)
  assert.equal(ev.superDamage, 23); // round(45 × 0.5)
  assert.equal(ev.totalDamage, 33);
  assert.equal(ev.prevented, 32);
  assert.equal(s.player.hp, 67);
  assert.equal(s.shield, 0);
  assert.equal(s.stats.damageTaken, 33);
});

test('monster BLUE builds a ward against the player\'s next red match', () => {
  const s = fresh(1000);
  let ev = E.applyCluster(s, { color: 'blue', n: 4, cells: [] }, 'enemy');
  assert.equal(ev.actor, 'enemy');
  assert.equal(s.enemyWard, 0.5);
  assert.equal(s.shield, 0); // the two wards are separate

  ev = E.applyCluster(s, { color: 'red', n: 5, cells: [] }); // player attacks
  assert.equal(ev.ward, 0.5);
  assert.equal(ev.normalDamage, 15);
  assert.equal(ev.superRaw, 493); // ceil((1000 - 15) / 2)
  assert.equal(ev.superDamage, 247); // round(493 × 0.5)
  assert.equal(ev.totalDamage, 262);
  assert.equal(ev.prevented, 261);
  assert.equal(s.enemy.hp, 738);
  assert.equal(s.enemyWard, 0);
});

test('monster GREEN heals the monster and 5+ restores it to full', () => {
  const s = fresh();
  s.enemy.maxHp = 150;
  s.enemy.hp = 40;
  let ev = E.applyCluster(s, { color: 'green', n: 4, cells: [] }, 'enemy');
  assert.equal(ev.actor, 'enemy');
  assert.equal(ev.amount, 23);
  assert.equal(s.enemy.hp, 63);
  assert.equal(s.player.hp, 100);
  ev = E.applyCluster(s, { color: 'green', n: 5, cells: [] }, 'enemy');
  assert.equal(ev.amount, 87);
  assert.equal(ev.full, true);
  assert.equal(s.enemy.hp, 150);
});

test('monster YELLOW charges only the monster\'s next red match', () => {
  const s = fresh();
  s.pendingYellow = 2; // player's own charge must not be touched
  const y = E.applyCluster(s, { color: 'yellow', n: 4, cells: [] }, 'enemy');
  assert.equal(y.actor, 'enemy');
  assert.equal(y.pending, 1);
  assert.equal(s.enemyPending, 1);
  assert.equal(s.pendingYellow, 2);
  const ev = E.applyCluster(s, { color: 'red', n: 4, cells: [] }, 'enemy');
  assert.equal(ev.base, 15);
  assert.equal(ev.charge, 1);
  assert.equal(ev.chargeBonus, 15);
  assert.equal(ev.totalDamage, 30);
  assert.equal(s.player.hp, 70);
  assert.equal(s.enemyPending, 0);
  assert.equal(s.pendingYellow, 2);
});

test('orderClusters puts YELLOW before RED before GREEN before BLUE', () => {
  const clusters = ['blue', 'green', 'red', 'yellow'].map((color, i) => ({ color, cells: [i], n: 3 }));
  assert.deepEqual(E.orderClusters(clusters).map((c) => c.color), ['yellow', 'red', 'green', 'blue']);
});

test('a YELLOW+RED wave resolves yellow first, regardless of board position', () => {
  const s = fresh(500);
  const wave = E.orderClusters([
    { color: 'red', cells: [5, 6, 7, 8], n: 4 },
    { color: 'yellow', cells: [40, 41, 42], n: 4 }
  ]);
  const events = wave.map((c) => E.applyCluster(s, c));
  assert.equal(events[0].type, 'yellow');
  assert.equal(events[1].type, 'red');
  assert.equal(events[1].normalDamage, 46);
  assert.equal(s.enemy.hp, 454);
});

console.log('Monster puzzle AI');

function boardState(boardSeed) {
  const s = E.createRunState(1);
  s.board = E.makeBoard(E.makeRng(boardSeed));
  return s;
}

test('chooseEnemyMove returns a legal adjacent swap matching the real clusters', () => {
  const s = boardState(50003);
  const before = JSON.stringify(s);
  const mv = E.chooseEnemyMove(s);
  assert.ok(mv);
  assert.equal(E.areAdjacent(mv.a, mv.b), true);
  assert.deepEqual(
    mv.clusters.map((c) => ({ color: c.color, cells: c.cells })),
    E.findClusters(E.swapped(s.board, mv.a, mv.b)).map((c) => ({ color: c.color, cells: c.cells }))
  );
  assert.equal(JSON.stringify(s), before, 'evaluating moves must not mutate the run');
  const empty = boardState(50003);
  empty.board = new Array(42).fill(null).map((_, i) => E.COLORS[i % 4]);
  assert.equal(E.chooseEnemyMove(empty), null);
});

test('AI prefers a lethal red move when one is available', () => {
  const s = boardState(50001);
  s.player.hp = 1;
  const mv = E.chooseEnemyMove(s);
  assert.ok(mv.clusters.some((c) => c.color === 'red'));
  assert.equal(mv.evaluation.lethal, true);
  assert.ok(mv.score > 100000);
});

test('AI heals itself when badly hurt and no lethal attack exists', () => {
  const s = boardState(50004);
  s.enemy.maxHp = 100; s.enemy.hp = 20; s.player.hp = 100;
  const mv = E.chooseEnemyMove(s);
  assert.deepEqual(mv.clusters.map((c) => c.color), ['green']);
  assert.equal(mv.clusters[0].cells.length, 4);
  assert.equal(mv.evaluation.healed, 23);
  assert.ok(mv.evaluation.score > 70);
});

test('AI spots a same-swap YELLOW → RED combo', () => {
  const s = boardState(50003);
  const mv = E.chooseEnemyMove(s);
  assert.ok(mv.clusters.some((c) => c.color === 'yellow'));
  assert.ok(mv.clusters.some((c) => c.color === 'red'));
  assert.equal(mv.evaluation.damage, 15); // yellow3 (+50%) powers a 3-red (10 + 5)
  assert.equal(mv.evaluation.playerHpAfter, 85);
});

test('AI values a defensive ward more when the player is holding a big charge', () => {
  const calm = boardState(50001);
  const threatened = boardState(50001);
  threatened.pendingYellow = 5;
  const blueMove = E.findAllMoves(calm.board).find((m) => m.clusters.length === 1 && m.clusters[0].color === 'blue' && m.clusters[0].cells.length === 4);
  const calmEval = E.evaluateEnemyClusters(calm, blueMove.clusters);
  const threatEval = E.evaluateEnemyClusters(threatened, blueMove.clusters);
  assert.ok(threatEval.score > calmEval.score);
  assert.equal(threatEval.wardGain, 0.5);
});

test('player hint chooser returns a legal swap and does not mutate the run', () => {
  const s = boardState(50003);
  const before = JSON.stringify(s);
  const mv = E.choosePlayerMove(s);
  assert.ok(mv);
  assert.equal(E.areAdjacent(mv.a, mv.b), true);
  assert.deepEqual(
    mv.clusters.map((c) => ({ color: c.color, cells: c.cells })),
    E.findClusters(E.swapped(s.board, mv.a, mv.b)).map((c) => ({ color: c.color, cells: c.cells }))
  );
  assert.equal(JSON.stringify(s), before);
});

test('player hint takes a lethal red and heals when badly hurt', () => {
  const lethal = boardState(50001);
  lethal.enemy.hp = 1;
  const kill = E.choosePlayerMove(lethal);
  assert.ok(kill.clusters.some((c) => c.color === 'red'));
  assert.equal(kill.evaluation.lethal, true);

  const hurt = boardState(50004);
  hurt.player.hp = 20;
  const heal = E.choosePlayerMove(hurt);
  assert.deepEqual(heal.clusters.map((c) => c.color), ['green']);
  assert.equal(heal.clusters[0].cells.length, 4);
  assert.equal(heal.evaluation.healed, 23);
});

test('player hint spots the same YELLOW → RED combo as the monster', () => {
  const s = boardState(50003);
  const mv = E.choosePlayerMove(s);
  assert.ok(mv.clusters.some((c) => c.color === 'yellow'));
  assert.ok(mv.clusters.some((c) => c.color === 'red'));
  assert.equal(mv.evaluation.damage, 23);
});

console.log('Progression, upgrades & enemy growth');

test('upgrade costs rise per rank and rewards rise per rift', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(E.upgradeCost), [45, 60, 75, 100, 130]);
  assert.ok(E.upgradeCost(6) > E.upgradeCost(5) * 1.2, 'cost growth is steep at every rank');
  assert.equal(E.rewardForStage(1), 100);
  assert.equal(E.rewardForStage(2), 140);
  assert.ok(E.rewardForStage(5) > E.rewardForStage(4));
});

test('buyUpgrade spends XP for ATK or HP and rejects unaffordable purchases', () => {
  const s = fresh();
  s.player.xp = 120;
  assert.equal(E.buyUpgrade(s, 'atk').ok, true);
  assert.equal(s.player.atkRank, 1);
  assert.equal(E.attackForRank(s.player.atkRank), 45);
  assert.equal(s.player.xp, 75);
  assert.equal(E.buyUpgrade(s, 'hp').ok, true);
  assert.equal(s.player.hpRank, 1);
  assert.equal(s.player.maxHp, 150);
  assert.equal(s.player.xp, 30);
  const before = JSON.parse(JSON.stringify(s.player));
  const res = E.buyUpgrade(s, 'atk'); // rank 1 -> 2 costs 60
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'xp');
  assert.deepEqual(JSON.parse(JSON.stringify(s.player)), before);
});

test('HP training raises max HP and current HP together', () => {
  const s = fresh();
  s.player.xp = 45;
  s.player.hp = 70;
  const res = E.buyUpgrade(s, 'hp');
  assert.equal(res.ok, true);
  assert.equal(s.player.maxHp, 150);
  assert.equal(s.player.hp, 120);
  assert.equal(s.player.xp, 0);
  assert.equal(E.maxHpForRank(2), 200);
});

test('every new enemy grows HP and ATK by 50% (rounded)', () => {
  const first = E.makeEnemy(1, 100, 10);
  const s2 = E.nextEnemyStats(first);
  assert.deepEqual(s2, { maxHp: 150, attack: 15 });
  const second = E.nextEnemy(first, 2);
  assert.equal(second.name, 'Cinder Bat');
  assert.equal(second.maxHp, 150);
  assert.equal(second.attack, 15);
  assert.equal(second.hp, 150);
  const s3 = E.nextEnemyStats(second);
  assert.deepEqual(s3, { maxHp: 225, attack: 23 });
  const boss = E.makeEnemy(4, 338, 35);
  assert.equal(boss.isBoss, true);
  assert.equal(boss.kind, 'knight');
  assert.equal(boss.maxHp, 456); // +35% boss HP boon
  assert.equal(boss.attack, 44); // +25% boss red boon
  const afterBoss = E.nextEnemy(boss, 5);
  assert.equal(afterBoss.maxHp, 684);
  assert.equal(afterBoss.attack, 66);
  assert.equal(E.makeEnemy(8, 1, 1).name, 'Dread Rift Knight');
  assert.equal(E.makeEnemy(5, 1, 1).name, 'Elder Gloom Slime');
});

test('boss boons stack on the normal growth and the boss opens warded and charged', () => {
  let e = E.makeEnemy(1, 100, 10);
  for (let stage = 2; stage <= 4; stage++) e = E.nextEnemy(e, stage);
  assert.deepEqual({ hp: e.maxHp, attack: e.attack, isBoss: e.isBoss }, { hp: 456, attack: 44, isBoss: true });
  assert.equal(e.hp, 456);
  assert.deepEqual(E.bossOpening(e), { ward: 0.3, charge: 0.5 });

  const s = fresh();
  assert.equal(E.applyBossOpening(s), false);
  assert.equal(s.enemyWard, 0);
  s.enemy = e; s.stage = 4; s.enemyWard = 0; s.enemyPending = 0;
  assert.equal(E.applyBossOpening(s), true);
  assert.equal(s.enemyWard, 0.3);
  assert.equal(s.enemyPending, 0.5);
});

test('AI tiers ramp: Scout → Tactician → Mastermind, bosses always Mastermind', () => {
  assert.deepEqual(E.aiTierForStage(1, false), { tier: 1, name: 'Scout' });
  assert.deepEqual(E.aiTierForStage(2, false), { tier: 2, name: 'Tactician' });
  assert.deepEqual(E.aiTierForStage(3, false), { tier: 2, name: 'Tactician' });
  assert.deepEqual(E.aiTierForStage(4, false), { tier: 3, name: 'Mastermind' });
  assert.deepEqual(E.aiTierForStage(1, true), { tier: 3, name: 'Mastermind' });
});

test('Mastermind AI weighs the shared board after its swap and differs from Scout', () => {
  const s = E.createRunState(1);
  s.stage = 4;
  s.enemy = E.makeEnemy(4, 300, 30);
  s.board = E.makeBoard(E.makeRng(20));
  s.player.atkRank = 2; s.player.hpRank = 2;
  s.player.maxHp = E.maxHpForRank(2); s.player.hp = s.player.maxHp;
  const before = JSON.stringify(s);
  const scout = E.chooseEnemyMove(s, null, 1);
  const mastermind = E.chooseEnemyMove(s, null, 3);
  assert.equal(scout.tier, 1);
  assert.equal(mastermind.tier, 3);
  assert.deepEqual(scout.clusters.map((c) => c.color), ['red']);
  assert.deepEqual(mastermind.clusters.map((c) => c.color), ['blue']);
  assert.notDeepEqual([scout.a, scout.b], [mastermind.a, mastermind.b]);
  assert.ok(mastermind.evaluation.wardGain > 0.5);
  assert.equal(JSON.stringify(s), before);
});

test('tiered AI chooser defaults to the shared board and follows the stage tier', () => {
  const s = boardState(50003);
  assert.equal(E.chooseEnemyMove(s).tier, 1);
  s.stage = 4;
  s.enemy = E.makeEnemy(4, 338, 35);
  assert.equal(E.chooseEnemyMove(s).tier, 3);
  s.stage = 2;
  s.enemy = E.makeEnemy(2, 150, 15);
  assert.equal(E.chooseEnemyMove(s).tier, 2);
  assert.equal('enemyBoard' in s, false);
});

test('stage checkpoints snapshot stats so Retry can restore the start of the rift', () => {
  const s = fresh();
  s.player.xp = 55;
  s.player.hp = 62;
  const cp = E.makeStageCheckpoint(s);
  assert.equal(cp.player.xp, 55);
  assert.equal(cp.player.hp, s.player.maxHp);
  assert.equal(cp.enemy.hp, s.enemy.maxHp);
  assert.equal(cp.stage, s.stage);
  cp.player.xp = 999;
  assert.equal(s.player.xp, 55); // deep-copied, so checkpoints cannot mutate live state
});

test('state validation accepts a real run and rejects broken boards', () => {
  const s = E.createRunState(5);
  assert.equal(E.isValidState(s), true);
  s.board[3] = 'purple';
  assert.equal(E.isValidState(s), false);
  assert.equal(E.isValidState(null), false);
  const s2 = E.createRunState(5);
  s2.phase = 'resolving';
  assert.equal(E.isValidState(s2), false); // mid-animation states must never be saved
  const s3 = E.createRunState(5);
  s3.board[0] = 'purple';
  assert.equal(E.isValidState(s3), false);
  const legacy = E.createRunState(5);
  legacy.version = 2;
  legacy.enemyBoard = E.makeBoard(E.makeRng(3));
  assert.equal(E.isValidState(legacy), true);
  assert.equal(legacy.version, 3);
  assert.equal('enemyBoard' in legacy, false);
  const s4 = E.createRunState(5);
  s4.enemyWard = -1;
  assert.equal(E.isValidState(s4), false);
});

test('v1 and v2 saves migrate in place to the v3 shared-board rules', () => {
  const s = E.createRunState(5);
  s.version = 1;
  delete s.enemyPending;
  delete s.enemyWard;
  delete s.stats.damageTaken;
  delete s.stats.healed;
  assert.equal(E.isValidState(s), true);
  assert.equal(s.version, 3);
  assert.equal('enemyBoard' in s, false);
  assert.equal(s.enemyPending, 0);
  assert.equal(s.enemyWard, 0);
  assert.equal(s.stats.damageTaken, 0);
  assert.equal(s.stats.healed, 0);
  assert.equal(E.isValidState(JSON.parse(JSON.stringify(s))), true);

  const old = E.createRunState(7);
  old.version = 2;
  old.enemyBoard = E.makeBoard(E.makeRng(3));
  const boardBefore = old.board.slice();
  assert.equal(E.isValidState(old), true);
  assert.equal(old.version, 3);
  assert.equal('enemyBoard' in old, false);
  assert.deepEqual(old.board, boardBefore, 'the shared board is preserved on migration');
});

console.log('\nAll ' + passed + ' engine tests passed.');
