/* Headless runs, used to check balance. Try: node tests/simulate.cjs */
'use strict';
const { Worker, isMainThread, workerData } = require('node:worker_threads');
const os = require('node:os');
const E = require('../js/engine.js');

const REMATCHES = 10;

function casualMove(s, rng, eruptAt) {
  const chilled = s.player.chilled;
  if (rng() < (chilled ? 0.2 : 0.1)) return null;
  const keen = rng() < 0.35;
  if (E.canErupt(s, 'player') && (eruptAt === undefined ? keen : E.landCount(s, 'player') >= eruptAt)) return { erupt: true };
  const moves = E.legalMoves(s, 'player');
  const score = (m) => E.evaluateMove(s, m, 'player').score;
  return Array.from({ length: Math.min(chilled ? 2 : 4, moves.length) }, () => moves[Math.floor(rng() * moves.length)])
    .sort((a, b) => score(b) - score(a))[0] || null;
}

/** Careful and casual players use skills when full and drink when low. Random uses whatever it likes. */
function useBag(s, style, rng, log) {
  const wise = style !== 'random';
  s.player.skills.forEach((_, slot) => {
    if (!wise && rng() < 0.5) return;
    const used = E.useSkill(s, 'player', slot, rng);
    if (used && log) log(used, s);
  });
  if (wise || rng() < 0.5) {
    const used = E.usePower(s, rng);
    if (used && log) log(used, s);
  }
  const slot = Math.floor(rng() * s.player.items.length);
  if (wise ? s.player.hp < s.player.maxHp * 0.4 : rng() < 0.2) E.useItem(s, wise ? s.player.items.indexOf('potion') : slot, rng);
}

/**
 * Play one run with no retries and return how many rifts it cleared.
 * options.eruptAt: erupt as soon as this much land is held, and never before.
 * options.beaten: the furthest rift beaten before, which decides what is unlocked. Without it, everything is.
 * options.from: start at this rift, trained for it. options.rifts: stop after clearing this many.
 * options.path: the hero path to follow. Without it, the seed picks one.
 * options.talents: always take the damage talent on that path. Without it, the seed picks one of the other two.
 * options.rewards: the paths whose reward perk was earned in earlier runs.
 * options.replays: after the first loss, replay the furthest beaten rift this often, train, and return the share of rematches won (0 without a loss).
 * 'careful' plays the same way as the in-game hint; 'random' plays any legal swap.
 * 'casual' stands in for a real person on the clock: it spots four swaps at a
 * time, erupts now and then, and runs out of time on one turn in ten.
 */
function simulateRun(seed, style, log, options) {
  const rng = E.makeRng(seed * 7919);
  const s = E.createRunState(seed, options && options.beaten, 0, options && options.rewards);
  const path = (options && options.path) || Object.keys(E.PATHS)[seed % 4];
  const followPath = () => {
    if (!s.player.hero) E.choosePath(s, path);
    while (E.forkOpen(s) >= 0 && E.chooseFork(s, options && options.talents ? E.TALENT : (seed >> (2 + E.forkOpen(s))) % 2));
  };
  const train = () => { for (;;) { const p = E.purse(s); if (!E.buyUpgrade(s, p.atkRank <= p.hpRank ? 'atk' : 'hp').ok) return; } };
  const drain = (gen) => { for (const ev of gen) if (log) log(ev, s); };
  const play = (actor, choose) => {
    if (E.startTurn(s, actor).tripped && s[actor].hp > 0 && s.enemy.hp > 0) { E.skipTurn(s, actor); if (log) log({ type: 'skip', actor }, s); return; }
    if (s[actor].hp <= 0 || s.enemy.hp <= 0) return;
    let move;
    if (actor === 'enemy') {
      const used = E.enemySkill(s, rng);
      if (used && log) log(used, s);
      if (s.player.hp <= 0) return;
    }
    do {
      if (actor === 'player') { useBag(s, style, rng, log); if (s.enemy.hp <= 0) return; E.freshRunes(s, rng); }
      move = choose();
      act(actor, move);
    } while (s.player.hp > 0 && s.enemy.hp > 0 && E.endSwap(s, actor));
  };
  const act = (actor, move) => {
    if (log) log({ type: move ? 'move' : 'pass' }, s);
    if (move && move.erupt) { const hit = E.erupt(s, actor); if (log) log(hit, s); }
    else if (move) drain(E.resolveTurn(s, actor, move, rng));
    else if (E.passTurn(s, actor)) E.riftStorm(s, rng);
  };
  const nextRift = () => {
    if (log) log({ type: 'cleared', turn: s.turn }, s);
    s.phase = 'training';
    E.collectLoot(s);
    s.player.xp += E.rewardForStage(s.stage);
    while (E.buyItem(s, 'potion'));
    train();
    followPath();
    E.offerPerks(s, rng);
    if (s.perkOffer) E.choosePerk(s, s.perkOffer[0]);
    E.advanceStage(s, rng);
  };
  const choosePlayer = () => {
    if (style === 'casual') return casualMove(s, rng, options && options.eruptAt);
    if (style === 'random') {
      const moves = E.legalMoves(s, 'player');
      if (E.canErupt(s, 'player')) moves.push({ erupt: true });
      return moves[Math.floor(rng() * moves.length)];
    }
    if (!options || options.eruptAt === undefined) return E.choosePlayerMove(s);
    return E.canErupt(s, 'player') && E.landCount(s, 'player') >= options.eruptAt ? { erupt: true } : E.choosePlayerMove(s, true);
  };
  const from = (options && options.from) || 1, goal = from + ((options && options.rifts) || Infinity);
  while (s.stage < from) nextRift();
  /** Play until someone falls. True if the player won. */
  const fight = () => {
    for (let turns = 0; turns < 2000; turns++) {
      play('player', choosePlayer);
      if (s.player.hp > 0 && s.enemy.hp > 0) play('enemy', () => E.chooseEnemyMove(s));
      if (s.player.hp <= 0) return false;
      if (s.enemy.hp <= 0) return true;
      s.turn += 1;
      E.planIntent(s);
    }
    return false;
  };
  followPath();
  while (s.stage < goal && fight()) nextRift();
  if (!options || options.replays === undefined) return s.stage - 1;
  if (s.stage >= goal) return 0;
  s.phase = 'defeat';
  for (let n = 0; n < options.replays && E.startReplay(s, E.topReplay(s), rng); n++) {
    E.finishReplay(s, fight());
    train();
  }
  let won = 0;
  for (let n = 0; n < REMATCHES; n++) { E.retryStage(s, rng); won += fight(); }
  return won / REMATCHES;
}

/** simulateRun for every seed from `from` to `to`, shared over several threads. Results come in seed order, the same as one by one. */
function simulateSeeds(from, to, style, options) {
  const count = to - from + 1, threads = Math.min(count, Number(process.env.SIM_THREADS) || Math.max(1, Math.min(8, os.cpus().length - 1)));
  const results = new Float64Array(new SharedArrayBuffer(8 * count)).fill(NaN);
  const shared = new Int32Array(new SharedArrayBuffer(8)); // the next seed to take, and the threads that are done
  for (let i = 0; i < threads; i++) new Worker(__filename, { workerData: { from, count, style, options, results, shared } }).unref();
  for (let done; (done = Atomics.load(shared, 1)) < threads;) Atomics.wait(shared, 1, done);
  if (results.some(Number.isNaN)) throw new Error('a simulated run failed: try it alone with simulateRun');
  return Array.from(results);
}

module.exports = { simulateRun, simulateSeeds };

if (!isMainThread && workerData && workerData.shared) {
  const { from, count, style, options, results, shared } = workerData;
  try { for (let i; (i = Atomics.add(shared, 0, 1)) < count;) results[i] = simulateRun(from + i, style, null, options); }
  finally { Atomics.add(shared, 1, 1); Atomics.notify(shared, 1); }
} else if (require.main === module) {
  const RUNS = 60;
  for (const style of process.argv[2] ? [process.argv[2]] : ['careful', 'casual', 'random']) {
    const cleared = [], lengths = {}, seen = { wave: 0, capture: 0, pass: 0, erupt: 0, skip: 0 };
    for (let seed = 1; seed <= RUNS; seed++) {
      cleared.push(simulateRun(seed, style, (ev, s) => {
        if (ev.type === 'wave' && ev.wave === 1) seen.wave++;
        if (ev.type === 'skip') seen.skip++;
        if (ev.type === 'erupt' && ev.actor === 'player') seen.erupt++;
        if (ev.type === 'pass') seen.pass++;
        if (ev.type === 'land' && ev.captured.length) seen.capture++;
        if (ev.type === 'cleared') (lengths[s.stage] = lengths[s.stage] || []).push(ev.turn);
      }));
    }
    cleared.sort((a, b) => a - b);
    const mean = (list) => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1);
    console.log(style + ': wins rift 1 ' + (100 * cleared.filter((n) => n > 0).length / RUNS).toFixed(0) + '%, rifts cleared mean ' + mean(cleared) + ', median ' + cleared[RUNS / 2] + ', best ' + cleared[RUNS - 1] +
      ' | turns per win ' + Object.entries(lengths).map(([k, v]) => 'R' + k + ':' + mean(v)).join(' ') +
      ' | lost turns per fight ' + (seen.skip / (RUNS + Object.values(lengths).flat().length)).toFixed(2) + ', your eruptions per run ' + (seen.erupt / RUNS).toFixed(1) + ', captures ' + (100 * seen.capture / seen.wave).toFixed(0) + '%, no move ' + (100 * seen.pass / seen.wave).toFixed(1) + '%');
  }
}
