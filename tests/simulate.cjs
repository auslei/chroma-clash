/* Headless runs, used to check balance. Try: node tests/simulate.cjs */
'use strict';
const E = require('../js/engine.js');

/**
 * Play one run with no retries and return how many rifts it cleared.
 * 'careful' plays the same way as the in-game hint; 'random' plays any legal swap.
 */
function simulateRun(seed, style, log) {
  const rng = E.makeRng(seed * 7919);
  const s = E.createRunState(seed);
  const drain = (gen) => { for (const ev of gen) if (log) log(ev, s); };
  const play = (actor, move) => {
    if (log) log({ type: move ? 'move' : 'pass' }, s);
    if (move) drain(E.resolveTurn(s, actor, move, rng));
    else if (E.passTurn(s, actor)) E.riftStorm(s, rng);
  };
  const nextRift = () => {
    if (log) log({ type: 'cleared', turn: s.turn }, s);
    s.player.xp += E.rewardForStage(s.stage);
    while (E.buyUpgrade(s, s.player.atkRank <= s.player.hpRank ? 'atk' : 'hp').ok);
    E.advanceStage(s, rng);
  };
  for (let turns = 0; turns < 2000 && s.player.hp > 0; turns++) {
    const moves = style === 'random' ? E.legalMoves(s, 'player') : null;
    play('player', moves ? moves[Math.floor(rng() * moves.length)] : E.choosePlayerMove(s));
    if (s.player.hp <= 0) break;
    if (s.enemy.hp > 0) E.startTurn(s, 'enemy');
    if (s.enemy.hp > 0) play('enemy', E.chooseEnemyMove(s));
    if (s.enemy.hp <= 0) { nextRift(); continue; }
    if (s.player.hp > 0) E.startTurn(s, 'player');
    s.turn += 1;
    E.planIntent(s);
  }
  return s.stage - 1;
}

module.exports = { simulateRun };

if (require.main === module) {
  const RUNS = 60;
  for (const style of ['careful', 'random']) {
    const cleared = [], lengths = {}, seen = { wave: 0, burst: 0, capture: 0, pass: 0 };
    for (let seed = 1; seed <= RUNS; seed++) {
      cleared.push(simulateRun(seed, style, (ev, s) => {
        if (ev.type === 'wave' && ev.wave === 1) seen.wave++;
        if (ev.type === 'burst' || ev.type === 'pass') seen[ev.type]++;
        if (ev.type === 'land' && ev.captured.length) seen.capture++;
        if (ev.type === 'cleared') (lengths[s.stage] = lengths[s.stage] || []).push(ev.turn);
      }));
    }
    cleared.sort((a, b) => a - b);
    const mean = (list) => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1);
    console.log(style + ': rifts cleared mean ' + mean(cleared) + ', median ' + cleared[RUNS / 2] + ', best ' + cleared[RUNS - 1] +
      ' | turns per win ' + Object.entries(lengths).map(([k, v]) => 'R' + k + ':' + mean(v)).join(' ') +
      ' | bursts ' + (100 * seen.burst / seen.wave).toFixed(0) + '% of turns, captures ' + (100 * seen.capture / seen.wave).toFixed(0) + '%, no move ' + (100 * seen.pass / seen.wave).toFixed(1) + '%');
  }
}
