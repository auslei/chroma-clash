/* The practice fight: fixed boards played with the real rules. No DOM, so Node tests can run it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChromaTutorial = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const at = (row, col) => row * 9 + col;
  const swap = (a, b) => ({ a: at(a[0], a[1]), b: at(b[0], b[1]) });
  const SLIME_HP = 300;

  /* Each seed is picked so that falling runes do not chain and blur the lesson. */
  const LESSONS = [
    {
      title: 'SWAP', text: 'Swap the two glowing runes to line up three. Fire, ice, lightning and bronze are attacks.',
      runes: [[4, 2, 'fire'], [4, 3, 'fire'], [5, 4, 'fire']], move: swap([4, 4], [5, 4])
    },
    {
      title: 'DIAGONALS', text: 'Three on a diagonal count too, and so does a square of four. Only your own swap can make them.',
      runes: [[3, 3, 'water'], [4, 4, 'water'], [5, 6, 'water']], move: swap([5, 5], [5, 6])
    },
    {
      title: 'LAND', text: 'Runes you match become your land, locked to the monster for a turn. Match on your own land to hit harder.',
      runes: [[4, 3, 'fire'], [4, 4, 'fire'], [5, 5, 'fire']], move: swap([4, 5], [5, 5]),
      land: [at(4, 3), at(4, 4), at(4, 5)]
    },
    {
      title: 'SPECIAL RUNES', text: 'Match 4 to leave a row rune, or 5 to leave a bomb. Match this row rune: every rune in its row goes off at double strength.',
      runes: [[4, 3, 'lightning'], [4, 4, 'lightning'], [5, 5, 'lightning'], [4, 0, 'bronze'], [4, 1, 'fire'], [4, 7, 'water'], [4, 8, 'bronze']], move: swap([4, 5], [5, 5]),
      specials: { [at(4, 3)]: 'row' }
    },
    {
      title: 'ELEMENTAL BURST', text: 'Put all four attack runes in one square. It is one of the biggest hits in the game.',
      runes: [[3, 4, 'fire'], [3, 5, 'water'], [4, 4, 'lightning'], [4, 6, 'bronze']], move: swap([4, 5], [4, 6])
    },
    {
      title: 'ERUPTION', text: 'You hold 20 land. With 10 or more you can blow it all up. Press ERUPT to finish the slime!',
      runes: [], move: { erupt: true },
      land: Array.from({ length: 20 }, (_, i) => at(3 + Math.floor(i / 5), 2 + (i % 5)))
    }
  ].map((lesson) => Object.assign({ seed: 1, land: [], specials: {} }, lesson));

  /** Turn a fresh run into the practice fight. */
  function begin(state) {
    state.enemy.name = 'Training Slime';
    state.enemy.flavor = 'It will not fight back.';
    state.enemy.hp = state.enemy.maxHp = SLIME_HP;
  }

  /** Lay out one lesson. The slime keeps the damage it has taken. */
  function setup(state, step) {
    const lesson = LESSONS[step], calm = ['heal', 'ward', 'power'];
    state.board = Array.from({ length: 81 }, (_, i) => calm[(Math.floor(i / 9) + (i % 9)) % 3]);
    lesson.runes.forEach(([row, col, color]) => { state.board[at(row, col)] = color; });
    state.land = state.board.map((_, i) => (lesson.land.includes(i) ? 1 : 0));
    state.specials = state.board.map((_, i) => lesson.specials[i] || null);
    state.guard = { by: 'enemy', cells: [] };
    state.recent = { player: [], enemy: [] };
    state.player.ward = state.player.power = 0;
    return lesson;
  }

  return { LESSONS, begin, setup };
});
