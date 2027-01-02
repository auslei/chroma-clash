/* The practice fight: fixed boards played with the real rules. No DOM, so Node tests can run it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChromaTutorial = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const at = (row, col) => row * 7 + col;
  const swap = (a, b) => ({ a: at(a[0], a[1]), b: at(b[0], b[1]) });
  const SLIME_HP = 50;

  /* Each seed is picked so that falling runes do not chain and blur the lesson. */
  const LESSONS = [
    {
      title: 'MATCH 3', text: 'Swap the two glowing runes to line up three. Red, blue, yellow and bronze runes attack.',
      runes: [[3, 1, 'fire'], [3, 2, 'fire'], [4, 3, 'fire']], move: swap([3, 3], [4, 3])
    },
    {
      title: 'HELP YOURSELF', text: 'Purple powers up your next attack. Silver blocks the next hit, and green heals. Line up three purple.',
      runes: [[3, 1, 'power'], [3, 2, 'power'], [3, 3, 'bronze'], [4, 3, 'power'], [2, 3, 'fire'], [4, 1, 'fire']], move: swap([3, 3], [4, 3])
    },
    {
      title: 'GO BIGGER', text: 'Four in a line hits much harder than three, and your purple boost is ready. Finish the slime!',
      runes: [[3, 1, 'bronze'], [3, 2, 'bronze'], [4, 3, 'bronze'], [3, 4, 'bronze']], move: swap([3, 3], [4, 3])
    }
  ].map((lesson) => Object.assign({ seed: 1 }, lesson));

  /** Turn a fresh run into the practice fight. */
  function begin(state) {
    state.enemy.name = 'Training Slime';
    state.enemy.flavor = 'It will not fight back.';
    state.enemy.hp = state.enemy.maxHp = SLIME_HP;
  }

  /** Lay out one lesson. The slime keeps the damage it has taken. */
  function setup(state, step) {
    const lesson = LESSONS[step], calm = ['heal', 'ward', 'power'];
    state.board = Array.from({ length: 49 }, (_, i) => calm[(Math.floor(i / 7) + (i % 7)) % 3]);
    lesson.runes.forEach(([row, col, color]) => { state.board[at(row, col)] = color; });
    state.land = state.board.map(() => 0);
    state.specials = state.board.map(() => null);
    state.guard = { by: 'enemy', cells: [] };
    state.recent = { player: [], enemy: [] };
    return lesson;
  }

  return { LESSONS, begin, setup };
});
