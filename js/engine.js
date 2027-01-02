/* CHROMA CLASH — pure rules engine (no DOM, so it can be tested in Node). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChromaEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COLS = 7;
  const ROWS = 7;
  const SIZE = COLS * ROWS;

  const ATTACK_COLORS = ['fire', 'water', 'lightning', 'bronze'];
  const COLORS = ATTACK_COLORS.concat(['ward', 'power', 'heal']);
  // Within one wave: power feeds the attacks, and water soaks before lightning.
  const ORDER = ['power', 'water', 'lightning', 'bronze', 'fire', 'heal', 'ward'];
  const SCALES = [3, 4, 5, 6, 7];

  const COLOR_META = {
    fire: { label: 'Fire', name: 'Ember Fang', action: 'Burns', plain: 'Hits your rival.', desc: 'May burn: damage at the start of the target\'s next three turns.' },
    // The key stays 'water' so saved boards keep loading.
    water: { label: 'Ice', name: 'Frost Lash', action: 'Chills', plain: 'Hits your rival.', desc: 'Frosts the target, so the next lightning does double damage. May chill: half the time for you, missed moves for the monster.' },
    lightning: { label: 'Lightning', name: 'Storm Bolt', action: 'Stuns', plain: 'A harder hit.', desc: 'Double damage if the target is frosted. May stun: no attack runes next turn.' },
    bronze: { label: 'Bronze', name: 'Iron Fist', action: 'Trips', plain: 'The heaviest hit. Destroys a ward and ignores it.', desc: 'The heaviest hit. Destroys a ward and ignores it. May trip: the target loses its next turn.' },
    ward: { label: 'Ward', name: 'Silver Ward', action: 'Blocks', desc: 'Blocks part of the next attack, then is spent. Only the strongest is kept.' },
    power: { label: 'Power', name: 'Star Power', action: 'Boosts', desc: 'Boosts your next attack. Only the strongest is kept.' },
    heal: { label: 'Heal', name: 'Verdant Sigil', action: 'Heals', desc: 'Restores part of your max HP.' }
  };

  const SIZE_MULT = { 3: 1, 4: 1.5, 5: 2.2, 6: 3, 7: 4 };
  const ELEMENT_MULT = { fire: 1.25, water: 1.1, lightning: 1.35, bronze: 1.7 };
  const WARD_BLOCK = { 3: 0.4, 4: 0.6, 5: 0.8, 6: 1, 7: 1 };
  const POWER_BONUS = { 3: 0.75, 4: 1.25, 5: 2, 6: 2.5, 7: 3 };
  const HEAL_SHARE = 0.15;
  const BURN_SHARE = 0.4;
  const BURN_TURNS = 3;
  const EFFECT_OF = { fire: 'burn', water: 'chill', lightning: 'stun', bronze: 'trip' };
  const EFFECT_CHANCE = { 3: 0.15, 4: 0.35, 5: 1, 6: 1, 7: 1 };
  const TRIP_ODDS = 0.5; // losing a whole turn is the strongest effect, so it is rarer
  const CHILLED_MOVES = 4; // how many moves a chilled monster notices
  const SOAK_MULT = 2;
  const CHAIN_MULT = 0.5;
  const WEAK_MULT = 1.5;
  const RESIST_MULT = 0.5;
  const LAND_BONUS = 0.15;
  const CAPTURE_LIMIT = 8;
  const WIDE_CAPTURE = 12; // with Iron Border
  const CAPTURE_DAMAGE = 0.2;
  // Special blocks. 4 in a line leaves a row or column block, 5 or more a bomb. Damage is per extra tile they clear.
  const SPECIAL_KINDS = ['row', 'col', 'bomb'];
  const MIN_SWAPS = 8; // legal swaps on a fresh board
  const SWEPT = 2;
  const ERUPT_MIN = 8;
  const ERUPT_FULL = 20; // land beyond this adds nothing
  const ERUPT_BASE = 3.5;
  const ERUPT_PER_TILE = 0.9;
  const LAND_ID = { player: 1, enemy: 2 };

  const BASE_ATTACK = 15;
  const ATTACK_STEP = 10;
  const BASE_HP = 200;
  const HP_STEP = 70;
  const BASE_SECONDS = 20;
  const SECONDS_STEP = 3;
  const ENEMY_HP = 200;
  const ENEMY_ATTACK = 4.4;
  const XP_BASE = 100;
  const XP_GROWTH = 1.4;
  const COST_BASE = 45;
  const COST_GROWTH = 1.3;
  // A monster's health and attack at rift n are the first one's times 1 + a(n - 1) + b(n - 1)². Training
  // grows in a line too, so the steps shrink and the game tightens slowly instead of hitting a wall.
  const HP_CURVE = [0.26, 0.034];
  const ATTACK_CURVE = [0.45, 0.073];
  // A boss's extra counts for that fight only.
  const BOSS_HP_MULT = 1.15;
  const BOSS_ATK_MULT = 1.1;
  const BOSS_START_WARD = 0.3;
  const BOSS_START_POWER = 0.5;
  // What beating each rift for the first time unlocks. A later run keeps it.
  const UNLOCKS = [
    { rift: 1, id: 'lines', name: 'Row and Column Blocks', text: 'Match 4 in a line to leave a block. It then matches with any colour, adds its own, and clears its whole row or column.' },
    { rift: 2, id: 'bomb', name: 'Bomb Block', text: 'Match 5 in a line, an L or a T to leave a bomb. It matches with any colour too, and clears the tiles around it.' },
    { rift: 3, id: 'path', name: 'Hero Paths', text: 'Pick one of four paths. Its power charges on its own colour, and each boss lets you shape it.' },
    { rift: 4, id: 'skills', name: 'Skills', text: 'Beat a monster to win its skill. Clear runes of its colour to fill it, then tap it to use it.' },
    { rift: 5, id: 'shop', name: 'The Shop', text: 'Spend coins on potions and other items in camp. Tap one in a fight to use it.' },
    { rift: 6, id: 'perks', name: 'Perks', text: 'Pick one of three lasting boosts after every win.' },
    { rift: 7, id: 'effects', name: 'Attack Effects', text: 'Fire can burn, ice chill, lightning stun and bronze trip. Bigger matches make it likelier.' }
  ];
  const ALL_UNLOCKED = UNLOCKS.length;
  // The turn clock, the monster's plan and its weak and tough spots come with the second realm.
  const NEEDED = UNLOCKS.reduce((out, u) => Object.assign(out, { [u.id]: u.rift }), { insight: 3 });
  // These used to come a rift earlier. Players who had them by then keep them.
  const NEEDED_BEFORE = { skills: 3, shop: 4 };
  /** True once the rift that unlocks this has been beaten, in this run or an earlier one. */
  const has = (state, id) => state.beaten >= NEEDED[id] || state.legacy >= NEEDED_BEFORE[id];
  const MILESTONE = 12;
  // Each skill belongs to one kind of monster and charges on one colour. Beat the monster to win it.
  // An ordinary monster has two and brings one of them to a fight.
  const SKILLS = {
    ooze: { name: 'Ooze', kind: 'slime', rune: 'heal', desc: 'Claims 6 random tiles as land.' },
    ignite: { name: 'Ignite', kind: 'bat', rune: 'fire', desc: 'Turns 4 random runes into fire.' },
    drain: { name: 'Drain', kind: 'shroom', rune: 'power', desc: 'Steals the other side\'s ward and power.' },
    bramble: { name: 'Bramble', kind: 'thorn', rune: 'bronze', desc: 'Locks 6 random tiles to the other side for a turn.' },
    snap: { name: 'Cold Snap', kind: 'wisp', rune: 'water', desc: 'Chills the other side for a turn: half the time for you, missed moves for a monster.' },
    harden: { name: 'Harden', kind: 'crab', rune: 'ward', desc: 'Raises a 40% ward.' },
    blizzard: { name: 'Blizzard', kind: 'wyrm', rune: 'water', desc: 'Turns 6 random runes into ice and frosts the other side.' },
    quake: { name: 'Quake', kind: 'golem', rune: 'bronze', desc: 'Breaks up to 6 tiles of the other side\'s land.' },
    meltdown: { name: 'Meltdown', kind: 'titan', rune: 'fire', desc: 'Sets the other side burning for 3 turns.' },
    siphon: { name: 'Siphon', kind: 'eye', rune: 'heal', desc: 'Hits for 1.5 times attack, straight through a ward, and heals as much.' },
    step: { name: 'Shadowstep', kind: 'shade', rune: 'lightning', desc: 'Takes up to 4 tiles of the other side\'s land.' },
    rush: { name: 'Knight\'s Charge', kind: 'knight', rune: 'ward', desc: 'Gives a second swap this turn.' },
    regrow: { name: 'Regrow', kind: 'slime', rune: 'heal', desc: 'Heals 12% of max health.' },
    hex: { name: 'Hex', kind: 'shroom', rune: 'power', desc: 'Halves the other side\'s next hit.' },
    shackles: { name: 'Ice Shackles', kind: 'wisp', rune: 'water', desc: 'Locks a whole row to the other side for a turn.' },
    spikes: { name: 'Spikes', kind: 'crab', rune: 'ward', desc: 'Returns half of the next hit.' },
    screech: { name: 'Screech', kind: 'bat', rune: 'fire', desc: 'Halves the other side\'s skill charge, a hero power included.' },
    boulder: { name: 'Boulder', kind: 'golem', rune: 'bronze', desc: 'Hits for 1.5 times attack and smashes a random column into new runes.' },
    doom: { name: 'Doom', kind: 'eye', rune: 'power', desc: 'A hit of 2.5 times attack that lands two turns later. A ward softens it.' },
    veil: { name: 'Veil', kind: 'shade', rune: 'lightning', desc: 'The next hit misses.' }
  };
  const SKILL_SLOTS = 2;
  const SKILL_COST = 6;
  // What a monster's skill gains by itself on each of its turns, so that every fight shows it.
  const ENEMY_CHARGE = 2;
  const OOZE_TILES = 6;
  const IGNITE_RUNES = 4;
  const BRAMBLE_TILES = 6;
  const HARDEN_WARD = 0.4;
  const BLIZZARD_RUNES = 6;
  const QUAKE_TILES = 6;
  const MELTDOWN_BURN = 0.6;
  const SCORCH_BURN = 1; // Scorched Earth, as a share of attack each turn
  const SIPHON_MULT = 1.5;
  const STEP_TILES = 4;
  const REGROW_SHARE = 0.12;
  const BOULDER_MULT = 1.5;
  const DOOM_MULT = 2.5;
  const DOOM_TURNS = 2;
  // Hero paths. The player follows one. Each of the first three bosses opens one fork, and every boss makes the power stronger.
  const POWER_COST = 8;
  const POWER_CHARGE = 1;
  const POWER_STEP = 0.1;
  // Damage, as a share of the hero's attack.
  const WALL_MULT = 2.5, WALL_TURNS = 3, WALL_HEAL = 0.06, WALL_BLAST = 4;
  const CONE_MULT = 3.4, CONE_WARD = 0.5;
  const BOLT_MULT = 1.8, JUMP_MULT = 0.65, JUMPS = 5, MORE_JUMPS = 8;
  const BLOW_MULT = 4.5, BLOW_BELOW = 0.3, BLOW_EARLY = 0.45;
  const PATHS = {
    flame: { name: 'Flame', rune: 'fire', power: 'Fire Wall', desc: 'For 3 turns the monster burns each time it attacks.', forks: [
      [{ name: 'Long Burn', desc: 'The wall stands for 5 turns instead of 3.' }, { name: 'White Heat', desc: 'The wall burns 50% hotter.' }],
      [{ name: 'Cleanse', desc: 'Raising the wall burns away the monster\'s ward.' }, { name: 'Kindle', desc: 'Each burn heals you for 6% of your max HP.' }],
      [{ name: 'Shelter', desc: 'While the wall stands, the monster\'s hits are halved.' }, { name: 'Backdraft', desc: 'The wall ends in a big blast.' }]] },
    frost: { name: 'Frost', rune: 'water', power: 'Cone of Cold', desc: 'Hits, chills, and turns a cone of runes to ice.', forks: [
      [{ name: 'Wide Cone', desc: 'The cone covers many more runes.' }, { name: 'Bitter Cold', desc: 'The hit is 35% harder.' }],
      [{ name: 'Numb', desc: 'Empties the monster\'s skill charge.' }, { name: 'Ice Armor', desc: 'Raises a 50% ward for you.' }],
      [{ name: 'Deep Freeze', desc: 'The monster misses its next turn, but never two in a row.' }, { name: 'Shatter', desc: 'A frosted monster takes triple damage.' }]] },
    storm: { name: 'Storm', rune: 'lightning', power: 'Chain Lightning', desc: 'Hits once, then again for each lightning rune on the board, up to 5.', forks: [
      [{ name: 'Long Chain', desc: 'Jumps up to 8 times instead of 5.' }, { name: 'First Strike', desc: 'The first hit is 2.5 times as strong.' }],
      [{ name: 'Quicken', desc: 'Gives one more swap this turn.' }, { name: 'Overload', desc: 'Stuns the monster, but never two turns in a row.' }],
      [{ name: 'Conduit', desc: 'Jumps clear their runes, which count towards the next charge.' }, { name: 'Aftershock', desc: 'Strikes again next turn at half strength.' }]] },
    steel: { name: 'Steel', rune: 'bronze', power: 'Deadly Strike', desc: 'One huge hit, doubled on a monster below 30% health.', forks: [
      [{ name: 'Early Finish', desc: 'Doubles below 45% health instead of 30%.' }, { name: 'Heavy Blade', desc: 'The hit is 30% harder.' }],
      [{ name: 'Pierce', desc: 'Ignores wards.' }, { name: 'Sweep', desc: 'Trips the monster, but never two turns in a row.' }],
      [{ name: 'Executioner', desc: 'A kill keeps the power charged for the next fight.' }, { name: 'Star Blade', desc: 'Uses up stored power to hit for triple or more.' }]] }
  };
  // The third pick of every fork strengthens matches instead of the power. They add up.
  const TALENT = 2;
  const TALENT_OWN = 0.4, TALENT_ALL = 0.2, TALENT_FINAL = 1;
  const TALENT_NAMES = { flame: ['Hot Blood', 'War Cry', 'Inferno'], frost: ['Cold Steel', 'Winter\'s Edge', 'Absolute Zero'], storm: ['Live Current', 'Tailwind', 'Thunderlord'], steel: ['Iron Grip', 'Battle Drill', 'Juggernaut'] };
  for (const [id, path] of Object.entries(PATHS)) {
    const own = COLOR_META[path.rune].label;
    [own + ' matches hit ' + TALENT_OWN * 100 + '% harder.', 'All your attack matches hit ' + TALENT_ALL * 100 + '% harder.', own + ' matches hit ' + TALENT_FINAL * 100 + '% harder.']
      .forEach((desc, k) => path.forks[k].push({ name: TALENT_NAMES[id][k], desc }));
  }
  /** How much harder a player's runes of this colour hit, from the damage talents on their path. Eruptions, skills and powers are not matches. */
  function talentMult(player, color) {
    const hero = player.hero, took = (k) => hero.picks[k] === TALENT;
    if (!hero || !ATTACK_COLORS.includes(color)) return 1;
    const own = PATHS[hero.path].rune === color;
    return 1 + (own && took(0) ? TALENT_OWN : 0) + (took(1) ? TALENT_ALL : 0) + (own && took(2) ? TALENT_FINAL : 0);
  }
  const ITEMS = {
    potion: { name: 'Healing Potion', cost: 25, desc: 'Restores 40% of your max HP.' },
    flask: { name: 'Fire Flask', cost: 30, desc: 'Hits for 4 times your attack, straight through a ward.' },
    scroll: { name: 'Shuffle Scroll', cost: 15, desc: 'Deals a fresh board. Land stays.' },
    aegis: { name: 'Aegis Charm', cost: 80, desc: 'Nothing can hurt you for 2 monster turns. Once a fight.' }
  };
  const BAG_SIZE = 3;
  const POTION_SHARE = 0.4;
  const FLASK_MULT = 4;
  const AEGIS_TURNS = 2;
  const COINS = 30;
  // Won after a fight. Each rank adds the same again; the ones without a max never run out.
  // The rune is the perk's icon.
  const PERKS = {
    ember: { name: 'Long Embers', rune: 'fire', desc: (r) => 'Your burns last ' + (BURN_TURNS + r) + ' turns.' },
    hex: { name: 'Cruel Runes', rune: 'water', max: 5, desc: (r) => 'Chill and stun are ' + r * 10 + '% likelier, trip ' + r * 5 + '%.' },
    vent: { name: 'Thin Crust', rune: 'bronze', max: 2, desc: (r) => 'Erupt from ' + (ERUPT_MIN - r) + ' land.' },
    blast: { name: 'Blast Core', rune: 'lightning', desc: (r) => 'Runes cleared by your special blocks work ' + r * 50 + '% better.' },
    roots: { name: 'Home Ground', rune: 'power', desc: (r) => 'Each rune matched on your land adds ' + Math.round(landBonus(r) * 100) + '% to an attack.' },
    spring: { name: 'Wellspring', rune: 'heal', max: 5, desc: (r) => 'Heal ' + r * 3 + '% of your max HP each turn.' },
    guard: { name: 'First Guard', rune: 'ward', max: 3, desc: (r) => 'Start each fight with a ' + Math.round(startWard(r) * 100) + '% ward.' },
    // Earned for good by beating the last realm on a path.
    scorch: { name: 'Scorched Earth', rune: 'fire', max: 1, path: 'flame', desc: () => 'Your eruptions set the monster burning for 3 turns.' },
    rime: { name: 'Deep Frost', rune: 'water', max: 1, path: 'frost', desc: () => 'Lightning no longer uses up the frost on the monster.' },
    wire: { name: 'Live Wire', rune: 'lightning', max: 1, path: 'storm', desc: () => 'Each chain adds ' + WIRE_CHARGE + ' charge to your path\'s power.' },
    border: { name: 'Iron Border', rune: 'bronze', max: 1, path: 'steel', desc: () => 'You can capture areas of up to ' + WIDE_CAPTURE + ' tiles, not ' + CAPTURE_LIMIT + '.' }
  };
  const WIRE_CHARGE = 2;
  const rewardOf = (path) => Object.keys(PERKS).find((id) => PERKS[id].path === path);
  const landBonus = (rank) => LAND_BONUS + 0.06 * rank;
  const startWard = (rank) => (rank ? 0.1 + 0.2 * rank : 0);
  /** Only the player has perks. */
  const perk = (state, actor, id) => (actor === 'player' ? state.player.perks[id] || 0 : 0);
  const AI_TIER_NAMES = { 1: 'Scout', 2: 'Tactician', 3: 'Mastermind' };
  // Fresh refill tiles usually steer away from completing a line; a small
  // random share is left alone so chains can still happen, just less often.
  const REFILL_AVOID_CHANCE = 0.82;

  const PREFIXES = ['', 'Elder ', 'Abyssal ', 'Eternal '];
  // Two monsters and a boss per realm.
  const REALMS = [
    { id: 'gloom', name: 'Gloomwood' }, { id: 'frost', name: 'Frostdeep' }, { id: 'ember', name: 'Emberforge' }, { id: 'void', name: 'Void Gate' }
  ];
  const REALM_RIFTS = 3;
  const BOSS_PREFIXES = ['', 'Dread ', 'Eclipse ', 'Oblivion '];
  const ENEMY_TEMPLATES = [
    { kind: 'slime', name: 'Gloom Slime', weak: 'fire', resist: 'bronze', flavor: 'It jiggles with ill intent.' },
    { kind: 'shroom', name: 'Hexcap', weak: 'bronze', resist: 'water', flavor: 'Its spores spell certain doom.' },
    { kind: 'thorn', name: 'Thornlord', isBoss: true, weak: 'fire', resist: 'lightning', flavor: 'The forest bends to its will.' },
    { kind: 'wisp', name: 'Frost Wisp', weak: 'bronze', resist: 'water', flavor: 'Its whisper stills your hands.' },
    { kind: 'crab', name: 'Crystal Crab', weak: 'lightning', resist: 'bronze', flavor: 'Every facet is a shield.' },
    { kind: 'wyrm', name: 'Rime Wyrm', isBoss: true, weak: 'fire', resist: 'water', flavor: 'Winter is the breath it holds.' },
    { kind: 'bat', name: 'Cinder Bat', weak: 'water', resist: 'fire', flavor: 'It hears every rune you touch.' },
    { kind: 'golem', name: 'Slag Golem', weak: 'water', resist: 'lightning', flavor: 'The ground cracks where it stands.' },
    { kind: 'titan', name: 'Forge Titan', isBoss: true, weak: 'lightning', resist: 'fire', flavor: 'It hammered the rifts into shape.' },
    { kind: 'eye', name: 'Void Eye', weak: 'bronze', resist: 'lightning', flavor: 'It has already seen you lose.' },
    { kind: 'shade', name: 'Echo Shade', weak: 'fire', resist: 'bronze', flavor: 'It walks one step behind you.' },
    { kind: 'knight', name: 'Rift Knight', isBoss: true, weak: 'lightning', resist: 'fire', flavor: 'Guardian of the broken gate.' }
  ];
  const wholeStage = (stage) => Math.max(1, Math.floor(Number(stage) || 1));
  /** The realm a rift lies in, with its place in REALMS. */
  function realmOf(stage) {
    const index = Math.floor((wholeStage(stage) - 1) / REALM_RIFTS) % REALMS.length;
    return Object.assign({ index }, REALMS[index]);
  }
  /** The hero's look at a rift: one more for each realm boss beaten in the first round, the last one gold. */
  const heroLook = (stage) => Math.min(REALMS.length, Math.floor((wholeStage(stage) - 1) / REALM_RIFTS));

  const opponent = (actor) => (actor === 'enemy' ? 'player' : 'enemy');

  function clampSize(n) {
    const v = Math.floor(Number(n) || 0);
    return Math.max(3, Math.min(7, v));
  }

  function attackForRank(rank) {
    return BASE_ATTACK + ATTACK_STEP * Math.max(0, Math.floor(Number(rank) || 0));
  }

  function maxHpForRank(rank) {
    return BASE_HP + HP_STEP * Math.max(0, Math.floor(Number(rank) || 0));
  }

  function upgradeCost(rank) {
    const r = Math.max(0, Math.floor(Number(rank) || 0));
    return Math.max(20, Math.round((COST_BASE * Math.pow(COST_GROWTH, r)) / 5) * 5);
  }

  function rewardForStage(stage) {
    return Math.round(XP_BASE * Math.pow(XP_GROWTH, Math.max(0, Number(stage) - 1)));
  }

  /** How long the player has to make a swap. */
  function turnSeconds(state) {
    return (BASE_SECONDS + SECONDS_STEP * state.player.timeRank) * (state.player.chilled ? 0.5 : 1);
  }

  // A fight must not drag on: after this many turns both sides hit harder, and more so every turn.
  const FURY_AFTER = 7;
  const FURY_STEP = 0.25;
  const fury = (state) => 1 + FURY_STEP * Math.max(0, state.turn - FURY_AFTER);

  /** Attack right now, fury included. */
  function attackOf(state, actor) {
    return (actor === 'enemy' ? state.enemy.attack : attackForRank(state.player.atkRank)) * fury(state);
  }

  function makeRng(seed) {
    let a = (Number(seed) || (Date.now() >>> 0)) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rowOf(i, cols) { return Math.floor(i / (cols || COLS)); }
  function colOf(i, cols) { return i % (cols || COLS); }

  function areAdjacent(a, b, cols, rows) {
    const c = cols || COLS;
    const r = rows || ROWS;
    if (a < 0 || b < 0 || a >= c * r || b >= c * r) return false;
    const ra = rowOf(a, c), ca = colOf(a, c);
    const rb = rowOf(b, c), cb = colOf(b, c);
    return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
  }

  /** Horizontal and vertical lines of 3+ same-coloured tiles. */
  function findRuns(board, c, r) {
    const runs = [];
    const scan = (lines, length, across, along) => {
      for (let line = 0; line < lines; line++) {
        for (let from = 0; from < length;) {
          const start = line * across + from * along, color = board[start];
          let n = 1;
          while (from + n < length && board[start + n * along] === color) n++;
          if (color && n >= 3) runs.push({ color, cells: Array.from({ length: n }, (_, k) => start + k * along) });
          from += n;
        }
      }
    };
    scan(r, c, c, 1);
    scan(c, r, 1, c);
    return runs;
  }

  /** Lines of one colour that touch become one cluster, with every rune of that colour connected to them side by side. */
  function growClusters(board, runs, c, r) {
    const out = [];
    for (const color of new Set(runs.map((run) => run.color))) {
      const mine = runs.filter((run) => run.color === color), inLine = new Set(mine.flatMap((run) => run.cells)), seen = new Set();
      for (const start of mine) {
        if (seen.has(start.cells[0])) continue;
        const group = new Set(start.cells), cells = start.cells.slice();
        const add = (j) => { if ((board[j] === color || inLine.has(j)) && !group.has(j)) { group.add(j); cells.push(j); } };
        for (let k = 0; k < cells.length; k++) {
          const i = cells[k], x = colOf(i, c);
          if (x > 0) add(i - 1);
          if (x < c - 1) add(i + 1);
          if (i >= c) add(i - c);
          if (i + c < c * r) add(i + c);
        }
        cells.forEach((i) => seen.add(i));
        cells.sort((m, n) => m - n);
        out.push({ color, cells, rawSize: cells.length, n: clampSize(cells.length), line: cells.filter((i) => inLine.has(i)).length,
          runs: mine.filter((run) => group.has(run.cells[0])).length, row: rowOf(cells[0], c), col: colOf(cells[0], c) });
      }
    }
    return out.sort((a, b) => a.cells[0] - b.cells[0]);
  }

  /** A match needs a line of 3+ of one colour, and then takes every rune of that colour touching it. */
  function findClusters(board, cols, rows) {
    const c = cols || COLS, r = rows || ROWS;
    return growClusters(board, findRuns(board, c, r), c, r);
  }

  /**
   * The same for the player's own swap, where a special block stands in for any colour. Such a line has to
   * use a swapped tile, so a block never goes off by itself. It also adds its own colour's job, as a match of 3.
   */
  function fuseClusters(board, specials, a, b) {
    const runs = findRuns(board, COLS, ROWS);
    for (const tile of [a, b]) {
      if (!board[tile]) continue;
      for (const [step, place, length] of [[1, colOf(tile), COLS], [COLS, rowOf(tile), ROWS]]) {
        const first = tile - place * step;
        for (const color of COLORS) {
          const fits = (k) => k >= 0 && k < length && (board[first + k * step] === color || (!!board[first + k * step] && !!specials[first + k * step]));
          if (!fits(place)) continue;
          let from = place, to = place;
          while (fits(from - 1)) from--;
          while (fits(to + 1)) to++;
          if (to - from < 2) continue;
          const cells = Array.from({ length: to - from + 1 }, (_, k) => first + (from + k) * step);
          // It takes a plain rune of the colour, and a block of another one.
          if (cells.some((i) => board[i] === color && !specials[i]) && cells.some((i) => board[i] !== color)) runs.push({ color, cells });
        }
      }
    }
    const clusters = growClusters(board, runs, COLS, ROWS);
    const added = new Set(clusters.flatMap((cl) => cl.cells.filter((i) => board[i] !== cl.color)));
    return clusters.concat(Array.from(added, (i) => ({ color: board[i], cells: [i], rawSize: 1, n: 3, line: 1, runs: 0, row: rowOf(i), col: colOf(i), added: true })));
  }

  function cloneBoard(board) { return Array.isArray(board) ? board.slice() : []; }

  function swapped(board, a, b) {
    const next = board.slice();
    const t = next[a]; next[a] = next[b]; next[b] = t;
    return next;
  }

  function allSwaps(cols, rows) {
    const pairs = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (x + 1 < cols) pairs.push([i, i + 1]);
        if (y + 1 < rows) pairs.push([i, i + cols]);
      }
    }
    return pairs;
  }

  /** What a swap would set off, before any chains. Swapping two equal runes does nothing. With specials, blocks match any colour. */
  function readSwap(board, a, b, specials) {
    if (specials && specials.some(Boolean)) {
      const same = board[a] === board[b] && !specials[a] === !specials[b];
      return { a, b, clusters: same ? [] : fuseClusters(swapped(board, a, b), swapped(specials, a, b), a, b) };
    }
    return { a, b, clusters: board[a] === board[b] ? [] : findClusters(swapped(board, a, b)) };
  }

  /** The board with every rune locked to this duelist blanked out. */
  function openBoard(state, actor) {
    const locked = lockedFor(state, actor);
    return locked.length ? state.board.map((color, i) => (locked.includes(i) ? null : color)) : state.board;
  }

  /**
   * What a swap makes for this duelist. Locked runes sit out, so the free ones still match.
   * A swap that only works with locked runes is returned as it is, and guardedCells refuses it.
   */
  function readMove(state, actor, a, b, open = openBoard(state, actor)) {
    // To the monster a special block is a plain rune.
    const specials = actor === 'player' ? state.specials : null;
    if (open !== state.board && open[a] && open[b]) {
      const move = readSwap(open, a, b, specials);
      if (move.clusters.length) return move;
    }
    return readSwap(state.board, a, b, specials);
  }

  /** The move's cells that the opponent took last turn, chains included, and still guards. */
  function guardedCells(state, actor, move) {
    const locked = lockedFor(state, actor);
    if (!locked.length) return [];
    const used = [move.a, move.b].concat(move.clusters.flatMap((c) => c.cells));
    return locked.filter((i) => used.includes(i));
  }

  const usesAttack = (move) => move.clusters.some((c) => ATTACK_COLORS.includes(c.color));
  /** A stunned duelist cannot use attack runes. */
  const stunBlocks = (state, actor, move) => state[actor].stunned && usesAttack(move);

  /** A match needs at least one tile outside the opponent's land. */
  const hasFoothold = (state, actor, move) =>
    move.clusters.flatMap((c) => c.cells).some((i) => state.land[i] !== LAND_ID[opponent(actor)]);

  /** Swaps this duelist may play now. */
  function legalMoves(state, actor) {
    const out = [], open = openBoard(state, actor);
    for (const [a, b] of allSwaps(COLS, ROWS)) {
      const move = readMove(state, actor, a, b, open);
      if (move.clusters.length && hasFoothold(state, actor, move) &&
        !stunBlocks(state, actor, move) && !guardedCells(state, actor, move).length) out.push(move);
    }
    return out;
  }

  function randomColor(rng) {
    return COLORS[Math.min(COLORS.length - 1, Math.floor(rng() * COLORS.length))];
  }

  /** A settled board: no matches yet, and plenty of swaps that make one. */
  function makeBoard(rng) {
    const random = typeof rng === 'function' ? rng : makeRng(rng);
    for (;;) {
      const board = new Array(SIZE);
      for (let i = 0; i < SIZE; i++) {
        const x = colOf(i), y = rowOf(i);
        const choices = COLORS.filter((color) =>
          !(x >= 2 && board[i - 1] === color && board[i - 2] === color) &&
          !(y >= 2 && board[i - COLS] === color && board[i - 2 * COLS] === color));
        board[i] = choices[Math.floor(random() * choices.length)];
      }
      const moves = allSwaps(COLS, ROWS).filter(([a, b]) => findClusters(swapped(board, a, b)).length);
      if (moves.length >= MIN_SWAPS) return board;
    }
  }

  /** A new board, without special blocks. Land stays. */
  function recastBoard(state, rng) {
    state.board = makeBoard(rng);
    state.specials = new Array(SIZE).fill(null);
  }

  /** Recast the board if this duelist has no legal swap. Returns true if it did. */
  function ensurePlayable(state, actor, rng) {
    let recast = 0;
    // Late in a fight, land and locks can block every board there is.
    while (recast < 200 && !legalMoves(state, actor).length) {
      recastBoard(state, rng);
      recast++;
    }
    return recast > 0;
  }

  /** Deal new runes when the player has no legal swap. Land and special blocks stay. Returns true if it did. */
  function freshRunes(state, rng) {
    if (legalMoves(state, 'player').length) return false;
    // A stun that blocks the only swaps costs the turn, not the board.
    if (state.player.stunned && legalMoves(Object.assign({}, state, { player: Object.assign({}, state.player, { stunned: false }) }), 'player').length) return false;
    const { board, specials } = state;
    ensurePlayable(state, 'player', rng);
    state.specials = specials;
    // Locks and land can leave no playable board at all. Then the turn passes.
    if (!legalMoves(state, 'player').length) { state.board = board; return false; }
    planIntent(state);
    return true;
  }

  /**
   * Remove cleared cells, let survivors fall, and refill from the top.
   * drops[i] = how many rows the tile arriving at i should visibly fall.
   */
  function collapseBoard(board, cleared, rng, cols, rows) {
    const c = cols || COLS, r = rows || ROWS;
    const random = typeof rng === 'function' ? rng : makeRng(rng);
    const remove = cleared instanceof Set ? cleared : new Set(cleared || []);
    const next = board.slice();
    const drops = new Array(c * r).fill(0);
    const fresh = new Array(c * r).fill(false);

    for (let x = 0; x < c; x++) {
      let write = r - 1;
      for (let y = r - 1; y >= 0; y--) {
        const i = y * c + x;
        if (remove.has(i)) continue;
        const di = write * c + x;
        next[di] = board[i];
        if (di !== i) {
          drops[di] = write - y;
          fresh[di] = false;
        }
        write--;
      }
      while (write >= 0) {
        const di = write * c + x;
        next[di] = null;
        drops[di] = write + 2; // enters from above the board
        fresh[di] = true;
        write--;
      }
    }

    // Fill in row-major order so left/above neighbours (and any surviving
    // right/below neighbours) are already known. Most of the time a fresh
    // rune avoids a colour that would complete a horizontal or vertical run.
    // The random remainder keeps cascades possible, but makes them uncommon
    // instead of the default outcome of every drop.
    function wouldCreateRun(i, color) {
      const x = i % c, y = Math.floor(i / c);
      let run = 1;
      for (let k = x - 1; k >= 0 && next[y * c + k] === color; k--) run++;
      for (let k = x + 1; k < c && next[y * c + k] === color; k++) run++;
      if (run >= 3) return true;
      run = 1;
      for (let k = y - 1; k >= 0 && next[k * c + x] === color; k--) run++;
      for (let k = y + 1; k < r && next[k * c + x] === color; k++) run++;
      return run >= 3;
    }

    for (let i = 0; i < next.length; i++) {
      if (!fresh[i]) continue;
      let color = randomColor(random);
      if (random() < REFILL_AVOID_CHANCE) {
        const safe = COLORS.filter((candidate) => !wouldCreateRun(i, candidate));
        if (safe.length) color = safe[Math.floor(random() * safe.length)];
      }
      next[i] = color;
    }
    return { board: next, drops, fresh };
  }

  /** Clear cells and let the board fall, special blocks included. Returns where the tracked cells ended up. */
  function settle(state, cleared, rng) {
    const fallen = collapseBoard(state.board, cleared, rng);
    const from = (i) => (fallen.fresh[i] ? -1 : i - fallen.drops[i] * COLS);
    const before = state.specials;
    state.board = fallen.board;
    state.specials = before.map((_, i) => (from(i) < 0 ? null : before[from(i)]));
    return { drops: fallen.drops, follow: (cells) => before.flatMap((_, i) => (cells.includes(from(i)) ? [i] : [])) };
  }

  /** Every tile the special blocks among these cells would clear, setting each other off. Excludes the cells themselves and locked land. */
  function blastCells(specials, cells, locked) {
    const hit = new Set(cells.concat(locked)), queue = cells.slice();
    for (let k = 0; k < queue.length; k++) {
      const kind = specials[queue[k]];
      if (!kind) continue;
      const row = rowOf(queue[k]), col = colOf(queue[k]);
      for (let i = 0; i < SIZE; i++) {
        const dy = Math.abs(rowOf(i) - row), dx = Math.abs(colOf(i) - col);
        if (!hit.has(i) && (kind === 'row' ? dy === 0 : kind === 'col' ? dx === 0 : dy + dx <= 2)) { hit.add(i); queue.push(i); }
      }
    }
    return queue.slice(cells.length);
  }

  /** Four or more in line, made by the player's swap, leave a special block on a swapped tile: a row or column follows the swap. Runes that only touch the line do not count. Returns those tiles. */
  function leaveSpecials(state, move, actor) {
    const made = [];
    if (actor === 'enemy' || !has(state, 'lines')) return made;
    for (const cluster of move.clusters) {
      const cell = [move.a, move.b].find((i) => cluster.cells.includes(i) && !made.includes(i));
      if (cluster.line < 4 || cell === undefined) continue;
      // A block used up as another colour leaves one of the colour it was matched with.
      if (state.board[cell] !== cluster.color) state.board = state.board.map((color, i) => (i === cell ? cluster.color : color));
      state.specials[cell] = cluster.line > 4 && has(state, 'bomb') ? 'bomb' : rowOf(move.a) === rowOf(move.b) ? 'row' : 'col';
      made.push(cell);
    }
    return made;
  }

  function orderClusters(clusters) {
    return clusters.slice().sort((a, b) =>
      ORDER.indexOf(a.color) - ORDER.indexOf(b.color) || a.cells[0] - b.cells[0]);
  }

  // ---------------------------------------------------------------------------
  // Territory
  // ---------------------------------------------------------------------------
  function neighbours(i) {
    const x = colOf(i), out = [];
    if (x > 0) out.push(i - 1);
    if (x < COLS - 1) out.push(i + 1);
    if (i >= COLS) out.push(i - COLS);
    if (i + COLS < SIZE) out.push(i + COLS);
    return out;
  }

  /**
   * Areas the owner has fully enclosed: connected tiles that are not theirs,
   * walled in by their land and the board edge. Areas above the limit are
   * too big to take, so one capture can never swallow the whole board.
   */
  function enclosedCells(land, owner, limit = CAPTURE_LIMIT) {
    const seen = new Set(), out = [];
    for (let i = 0; i < SIZE; i++) {
      if (land[i] === owner || seen.has(i)) continue;
      const area = [i];
      seen.add(i);
      for (let k = 0; k < area.length; k++) {
        for (const j of neighbours(area[k])) {
          if (land[j] !== owner && !seen.has(j)) { seen.add(j); area.push(j); }
        }
      }
      if (area.length <= limit) out.push(...area);
    }
    return out;
  }

  /**
   * Claim matched tiles, then capture anything now enclosed. Ignores wards.
   * Tiles that change hands are guarded through the opponent's next turn.
   */
  function claimLand(state, cells, actor) {
    const owner = LAND_ID[actor];
    const taken = cells.filter((i) => state.land[i] !== owner);
    cells.forEach((i) => { state.land[i] = owner; });
    const captured = enclosedCells(state.land, owner, perk(state, actor, 'border') ? WIDE_CAPTURE : CAPTURE_LIMIT);
    captured.forEach((i) => { state.land[i] = owner; });
    state.guard.cells.push(...taken, ...captured);
    state.recent[actor].push(...taken, ...captured);
    const raw = captured.length ? Math.max(1, Math.round(attackOf(state, actor) * CAPTURE_DAMAGE * captured.length)) : 0;
    return { actor, captured, damage: hurt(state, opponent(actor), raw) };
  }

  function landCount(state, actor) {
    return state.land.filter((v) => v === LAND_ID[actor]).length;
  }

  /** Tiles this duelist may not touch. Between the two swaps of a Knight's Charge, the opponent's are in guard.held. */
  const lockedFor = (state, actor) => (state.guard.by !== actor ? state.guard.cells : state[actor].encore === 2 ? state.guard.held || [] : []);

  /** The locks a new turn opens with: the ones a skill has just set. Using them up is part of it. */
  function openGuard(state, actor) {
    state.guard = { by: actor, cells: state.pending };
    state.pending = [];
  }

  /** Between two swaps, the locks a skill has just set join those of the first swap. */
  function addLocks(state) {
    state.guard = Object.assign({}, state.guard, { cells: [...new Set(state.guard.cells.concat(state.pending))] });
    state.pending = [];
  }

  /** A swap or eruption begins: what it takes will be locked. Effects that last a turn end with the turn's last one. */
  function beginMove(state, actor) {
    const me = state[actor];
    if (me.encore !== 1) endEffects(me);
    // A second swap adds to what the first one locked.
    if (me.encore === 2) { addLocks(state); return; }
    const held = lockedFor(state, actor).slice();
    openGuard(state, actor);
    if (me.encore === 1) state.guard.held = held;
  }

  const eruptMin = (state, actor) => ERUPT_MIN - perk(state, actor, 'vent');
  /** Monsters only erupt once the player can see their plan, so it never comes without a warning. */
  const canErupt = (state, actor) => (actor === 'player' || has(state, 'insight')) && landCount(state, actor) >= eruptMin(state, actor);

  /** Eruption damage before wards, for the land held now. */
  function eruptDamage(state, actor) {
    const land = Math.min(ERUPT_FULL, landCount(state, actor));
    return Math.round(attackOf(state, actor) * (ERUPT_BASE + ERUPT_PER_TILE * Math.max(0, land - ERUPT_MIN)));
  }

  /** Spend a turn and all land, except what was taken on the last turn, on one big hit. Stored power is kept. */
  function erupt(state, actor) {
    const owner = LAND_ID[actor], me = state[actor], power = me.power;
    const keep = state.recent[actor];
    const cells = state.land.flatMap((v, i) => (v === owner && !keep.includes(i) ? [i] : []));
    const tiles = landCount(state, actor);
    me.power = 0;
    const scorched = scorch(state, actor);
    const hit = me.hp > 0 ? strike(state, actor, null, eruptDamage(state, actor), [], false) : { damage: 0, blocked: 0 };
    me.power = power;
    const burning = hit.damage > 0 && perk(state, actor, 'scorch') > 0;
    if (burning) setBurning(state, actor, attackOf(state, actor) * SCORCH_BURN);
    beginMove(state, actor);
    cells.forEach((i) => { state.land[i] = 0; });
    state.recent[actor] = [];
    state.passes = 0;
    return Object.assign({ type: 'erupt', actor, tiles, cells, scorched, burning }, hit);
  }

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------
  /** A duelist's fight-only conditions. They reset at the start of every rift. */
  function freshConditions() {
    return { ward: 0, power: 0, soaked: false, burn: null, chilled: false, stunned: false, tripped: false, steady: false, encore: 0, roused: false,
      aegis: 0, charmed: false, hexed: false, spikes: false, veil: false, doom: null, wall: null, echo: 0 };
  }

  /** Clear the field for a new fight: conditions, land, and the boss opening. */
  function resetCombat(state) {
    Object.assign(state.player, freshConditions());
    Object.assign(state.enemy, freshConditions());
    state.player.ward = startWard(perk(state, 'player', 'guard'));
    state.player.skills.forEach((skill) => { skill.energy = 0; });
    state.player.used = { skill: false, item: false, power: false };
    // A charge kept by Executioner stays until it is used.
    if (state.player.hero) state.player.hero.energy = state.player.hero.kept ? POWER_COST : 0;
    state.enemy.energy = 0;
    state.land = new Array(SIZE).fill(0);
    state.guard = { by: 'player', cells: [] };
    state.pending = [];
    state.recent = { player: [], enemy: [] };
    state.passes = 0;
    state.intent = null;
    if (state.enemy.isBoss) {
      state.enemy.ward = BOSS_START_WARD;
      state.enemy.power = BOSS_START_POWER;
    }
  }

  function hurt(state, side, amount) {
    const target = state[side];
    if (target.aegis) return 0;
    const dealt = Math.min(target.hp, Math.max(0, amount));
    target.hp -= dealt;
    state.stats[side === 'enemy' ? 'damage' : 'damageTaken'] += dealt;
    // A boss turns, once a fight.
    if (has(state, 'skills') && target.isBoss && !target.roused && target.hp > 0 && target.hp <= target.maxHp / 2) {
      target.roused = true;
      target.energy = SKILL_COST;
    }
    return dealt;
  }

  /** Veil makes the first hit miss, and is then gone. */
  function misses(target) {
    const veiled = target.veil;
    target.veil = false;
    return veiled;
  }

  /** A hit lands, wards already counted: Hex and Shelter weaken it, and Spikes answer it. */
  function land(state, actor, amount) {
    const me = state[actor], foe = state[opponent(actor)];
    const force = (me.hexed ? 0.5 : 1) * (me.wall && me.wall.shelter ? 0.5 : 1);
    me.hexed = false;
    const dealt = hurt(state, opponent(actor), Math.round(amount * force));
    if (foe.spikes && dealt > 0 && foe.hp > 0) {
      foe.spikes = false;
      hurt(state, actor, Math.round(dealt / 2));
    }
    return dealt;
  }

  /** A hit that is not a match: skills, items and hero powers. It spends a ward unless it goes through. `returned` is what Spikes gave back. */
  function smite(state, actor, amount, through) {
    const me = state[actor], foe = state[opponent(actor)], health = me.hp;
    if (misses(foe)) return { damage: 0, returned: 0, missed: true };
    const ward = through ? 0 : foe.ward;
    if (!through) foe.ward = 0;
    const damage = land(state, actor, Math.round(amount * (1 - ward)));
    return { damage, returned: health - me.hp, missed: false };
  }

  /** The monster attacks through a Fire Wall. */
  function scorch(state, actor) {
    const wall = state[actor].wall, other = state[opponent(actor)];
    if (!wall) return null;
    const damage = hurt(state, actor, wall.damage);
    const healed = wall.heal ? Math.min(other.maxHp - other.hp, Math.round(other.maxHp * WALL_HEAL)) : 0;
    other.hp += healed;
    state.stats.healed += healed;
    return { damage, healed };
  }

  /** Stun or trip, but nobody suffers either two turns in a row. */
  function daze(target, key) {
    if (target.steady || target.stunned || target.tripped) return false;
    return (target[key] = true);
  }

  /** Shared by every attack: land, power, weakness, soak and ward, in that order. */
  function strike(state, actor, color, raw, cells, chain) {
    const source = state[actor], side = opponent(actor), target = state[side];
    const landTiles = cells.filter((i) => state.land[i] === LAND_ID[actor]).length;
    const power = chain ? 0 : source.power;
    if (!chain) source.power = 0;
    if (misses(target)) return { damage: 0, blocked: 0, ward: 0, smashed: false, power, landTiles, affinity: null, shocked: false, missed: true };
    const affinity = !has(state, 'insight') ? null : color && target.weak === color ? 'weak' : (color && target.resist === color ? 'resist' : null);
    const shocked = color === 'lightning' && target.soaked;
    if (shocked && !perk(state, actor, 'rime')) target.soaked = false;
    const full = Math.round(raw * (chain ? CHAIN_MULT : 1) * (1 + landBonus(perk(state, actor, 'roots')) * landTiles) * (1 + power) *
      (affinity === 'weak' ? WEAK_MULT : affinity === 'resist' ? RESIST_MULT : 1)) * (shocked ? SOAK_MULT : 1);
    const ward = target.ward;
    const smashed = color === 'bronze' && ward > 0;
    target.ward = 0;
    const reduced = smashed ? full : Math.round(full * (1 - ward));
    const health = source.hp, damage = land(state, actor, reduced);
    state.stats.blocked += full - reduced;
    return { damage, returned: health - source.hp, blocked: full - reduced, ward: smashed ? 0 : ward, smashed, power, landTiles, affinity, shocked };
  }

  /** hex is the attacker's rank in Cruel Runes. */
  const effectChance = (color, n, hex = 0) => (EFFECT_OF[color]
    ? Math.min(1, EFFECT_CHANCE[n] + (color === 'fire' ? 0 : 0.1 * hex)) * (color === 'bronze' ? TRIP_ODDS : 1) : 0);

  /** Set the other side burning. The stronger of two burns stays. */
  function setBurning(state, actor, damage) {
    const foe = state[opponent(actor)];
    foe.burn = { damage: Math.max(1, Math.round(damage), foe.burn ? foe.burn.damage : 0), turns: BURN_TURNS + perk(state, actor, 'ember') };
  }

  /** Leave an attack's own effect on the target. Returns its name, or undefined if it cannot land. */
  function inflict(target, color, damage, burnTurns) {
    const effect = EFFECT_OF[color];
    if (effect === 'burn') {
      const burn = Math.max(1, Math.round(damage * BURN_SHARE));
      target.burn = { damage: Math.max(burn, target.burn ? target.burn.damage : 0), turns: burnTurns };
    } else if (effect === 'chill') {
      target.chilled = true;
    } else {
      if (!daze(target, effect === 'stun' ? 'stunned' : 'tripped')) return undefined;
    }
    return effect;
  }

  /** A duelist's turn is over: effects that last one turn end with it. */
  function endEffects(me) {
    me.steady = me.stunned || me.tripped;
    me.chilled = me.stunned = me.tripped = false;
  }

  /**
   * Resolve one matched group. chain = true for groups made by falling runes.
   * Without a roll (the AI's planning) no effect lands.
   */
  function applyCluster(state, cluster, actor, chain, roll) {
    const color = cluster.color, n = cluster.n, me = state[actor];
    const strength = chain ? CHAIN_MULT : 1;
    const result = { type: color, color, actor, n, chain: !!chain, added: !!cluster.added };
    state.stats.matches += 1;

    if (ATTACK_COLORS.includes(color)) {
      const raw = attackOf(state, actor) * ELEMENT_MULT[color] * SIZE_MULT[n] * (actor === 'player' ? talentMult(me, color) : 1);
      Object.assign(result, strike(state, actor, color, raw, cluster.cells, chain));
      const target = state[opponent(actor)];
      const effects = has(state, 'effects');
      if (effects && color === 'water' && !result.missed) target.soaked = true;
      if (effects && roll && !chain && result.damage > 0 && target.hp > 0 && roll() < effectChance(color, n, perk(state, actor, 'hex'))) {
        const effect = inflict(target, color, result.damage, BURN_TURNS + perk(state, actor, 'ember'));
        if (effect) result.effect = effect;
      }
    } else if (color === 'heal') {
      const before = me.hp;
      me.hp = Math.min(me.maxHp, before + Math.round(me.maxHp * HEAL_SHARE * SIZE_MULT[n] * strength));
      result.amount = me.hp - before;
      state.stats.healed += result.amount;
    } else {
      const gain = (color === 'ward' ? WARD_BLOCK : POWER_BONUS)[n] * strength;
      result.improved = gain > me[color];
      me[color] = Math.max(me[color], gain);
      result.value = me[color];
    }
    return result;
  }

  /** Burn and Doom strike as a turn begins, then Wellspring heals, and the hero's Aftershock and Fire Wall take effect. A tripped duelist then has to skipTurn. */
  function startTurn(state, actor) {
    const me = state[actor], tripped = me.tripped;
    let burn = 0;
    if (me.burn) {
      burn = hurt(state, actor, me.burn.damage);
      me.burn.turns -= 1;
      if (me.burn.turns <= 0) me.burn = null;
    }
    let doom = 0, blast = 0, echo = 0;
    if (me.doom) {
      const { damage, turns } = me.doom;
      me.doom = turns > 1 ? { damage, turns: turns - 1 } : null;
      if (!me.doom) {
        doom = hurt(state, actor, Math.round(damage * (1 - me.ward)));
        me.ward = 0;
      }
    }
    if (actor === 'player' && me.hp > 0) {
      const foe = state.enemy, wall = foe.wall;
      echo = hurt(state, 'enemy', me.echo);
      me.echo = 0;
      if (wall) {
        foe.wall = wall.turns > 1 ? Object.assign({}, wall, { turns: wall.turns - 1 }) : null;
        if (!foe.wall) blast = hurt(state, 'enemy', wall.blast);
      }
    }
    me.aegis = Math.max(0, me.aegis - 1);
    const healed = me.hp > 0 ? Math.min(me.maxHp - me.hp, Math.round(me.maxHp * 0.03 * perk(state, actor, 'spring'))) : 0;
    me.hp += healed;
    state.stats.healed += healed;
    if (actor === 'player') {
      me.used = { skill: false, item: false, power: false };
      // Like a monster's skill, a power fills a little by itself, so that every fight shows it.
      if (me.hero) me.hero.energy = Math.min(POWER_COST, me.hero.energy + POWER_CHARGE);
    }
    return { burn, healed, tripped, doom, blast, echo };
  }

  /** Lose a turn to a trip. Unlike a pass, it does not count towards a rift storm. */
  function skipTurn(state, actor) {
    endEffects(state[actor]);
    state[actor].encore = 0;
    state.recent[actor] = [];
    openGuard(state, actor);
  }

  /**
   * Play one swap to the end, chains included. The state changes just before
   * each yielded step, so the screen can animate step by step while the tests
   * and simulations simply run it through. The caller checks legality first.
   */
  function* resolveTurn(state, actor, move, rng) {
    const foe = state[opponent(actor)], me = state[actor], calm = !foe.roused;
    // Spikes and a Fire Wall can end the attacker's own fight.
    const over = () => foe.hp <= 0 || me.hp <= 0;
    let wall = me.wall;
    const first = readMove(state, actor, move.a, move.b);
    let clusters = first.clusters;
    state.board = swapped(state.board, move.a, move.b);
    const locked = lockedFor(state, actor);
    state.specials = swapped(state.specials, move.a, move.b);
    beginMove(state, actor);
    if (state[actor].encore !== 2) state.recent[actor] = [];
    state.passes = 0;
    let made = [];

    for (let wave = 1; clusters.length && wave <= 24; wave++) {
      const ordered = orderClusters(clusters);
      const matched = Array.from(new Set(ordered.flatMap((c) => c.cells)));
      // Special blocks are the player's: to the monster they are plain runes.
      const blast = actor === 'player' ? blastCells(state.specials, matched, locked) : [], cells = matched.concat(blast);
      yield { type: 'wave', wave, cells: matched };
      if (wall && usesAttack({ clusters })) {
        wall = null;
        yield Object.assign({ type: 'scorch', actor }, scorch(state, actor));
      }
      for (const cluster of ordered) {
        if (over()) break;
        yield { type: 'match', wave, cells: cluster.cells, result: applyCluster(state, cluster, actor, wave > 1, rng) };
      }
      if (blast.length && !over()) {
        yield Object.assign({ type: 'blast', wave, actor, cells: blast }, blastHit(state, actor, blast.map((i) => state.board[i]), wave > 1));
      }
      if (!over()) yield Object.assign({ type: 'land', wave, cells }, claimLand(state, cells, actor));
      gainEnergy(state, actor, cells.map((i) => state.board[i]));
      if (wave > 1 && me.hero && perk(state, actor, 'wire')) me.hero.energy = Math.min(POWER_COST, me.hero.energy + WIRE_CHARGE);
      // The move that turns a boss does not also take charge off it.
      if (calm && foe.roused) foe.energy = SKILL_COST;
      // Specials in the cleared tiles are used up before new ones are left behind.
      cells.forEach((i) => { state.specials[i] = null; });
      if (wave === 1) made = leaveSpecials(state, first, actor);
      const kinds = wave === 1 ? made.map((i) => state.specials[i]) : [];
      const cleared = wave === 1 ? cells.filter((i) => !made.includes(i)) : cells;
      const held = state.guard.held, heldSpecials = held ? held.filter((i) => state.specials[i]) : [];
      const fallen = settle(state, cleared, rng);
      made = fallen.follow(made);
      // A lock on a special block falls with it. Its old tile stays locked only as land just taken.
      if (held) {
        const taken = state.recent[opponent(actor)];
        state.guard.held = held.filter((i) => !heldSpecials.includes(i) || taken.includes(i)).concat(fallen.follow(heldSpecials));
      }
      yield { type: 'collapse', wave, cells: cleared, drops: fallen.drops, made: kinds };
      if (over()) return;
      clusters = findClusters(state.board);
    }
    // A new special block is off limits to the monster for a turn, wherever it came to rest.
    state.guard.cells.push(...made);
  }

  /**
   * Every rune a blast sweeps up does its own job, worth SWEPT times its share of a match of 3.
   * Attacks go straight through wards and never burn, chill, stun or trip.
   */
  function blastHit(state, actor, colors, chain) {
    const me = state[actor], foe = state[opponent(actor)];
    const each = SWEPT / 3 * (1 + 0.5 * perk(state, actor, 'blast')) * (chain ? CHAIN_MULT : 1);
    const count = (color) => colors.filter((c) => c === color).length;
    const force = ATTACK_COLORS.reduce((sum, c) => sum + count(c) * ELEMENT_MULT[c] * talentMult(state.player, c) * (!has(state, 'insight') ? 1 : foe.weak === c ? WEAK_MULT : foe.resist === c ? RESIST_MULT : 1), 0);
    const health = me.hp, missed = force > 0 && misses(foe);
    const result = { damage: force && !missed ? land(state, actor, Math.max(1, Math.round(attackOf(state, actor) * force * each))) : 0, missed };
    result.returned = health - me.hp;
    result.healed = Math.min(me.maxHp - me.hp, Math.round(me.maxHp * HEAL_SHARE * count('heal') * each));
    me.hp += result.healed;
    state.stats.healed += result.healed;
    // Ward and power stop where a match of 5 does, and only the strongest is kept.
    for (const [key, table] of [['ward', WARD_BLOCK], ['power', POWER_BONUS]]) {
      const gain = Math.min(table[5], table[3] * count(key) * each);
      result[key] = gain > me[key] ? gain : 0;
      me[key] = Math.max(me[key], gain);
    }
    return result;
  }

  // ---------------------------------------------------------------------------
  // Skills and items
  // ---------------------------------------------------------------------------
  const coinsFor = (enemy) => COINS * (enemy.isBoss ? 2 : 1);
  const skillCost = (level) => Math.max(3, SKILL_COST + 1 - level);
  /** The skill this monster brought, or its kind's first one. */
  const skillOf = (enemy) => (Object.hasOwn(SKILLS, enemy.skill || '') && SKILLS[enemy.skill].kind === enemy.kind ? enemy.skill
    : Object.keys(SKILLS).find((id) => SKILLS[id].kind === enemy.kind));

  /** The skill in a slot, as { id, energy, cost }. A monster has one, and its slot is ignored. */
  function readSkill(state, actor, slot) {
    if (actor === 'enemy') return { id: skillOf(state.enemy), energy: state.enemy.energy, cost: SKILL_COST };
    const own = state.player.skills[slot];
    return own ? { id: own.id, energy: own.energy, cost: skillCost(own.level) } : null;
  }

  /** Cleared runes charge their owner's skills. The player's also take charge off the monster's. */
  /** How much charge these runes give a skill. */
  const chargeFrom = (state, id, colors) => (has(state, 'skills') ? colors.filter((c) => c === SKILLS[id].rune).length : 0);

  function gainEnergy(state, actor, colors) {
    const count = (id) => chargeFrom(state, id, colors), foe = state.enemy;
    if (actor === 'enemy') { foe.energy = Math.min(SKILL_COST, foe.energy + count(skillOf(foe))); return; }
    state.player.skills.forEach((skill) => { skill.energy = Math.min(skillCost(skill.level), skill.energy + count(skill.id)); });
    chargeHero(state, colors);
    foe.energy = Math.max(0, foe.energy - count(skillOf(foe)));
  }

  /** The rival's land, except what is locked. */
  const openLand = (state, actor) => state.land.flatMap((v, i) => (v === LAND_ID[opponent(actor)] && !lockedFor(state, actor).includes(i) ? [i] : []));

  /** Full, and there is something for it to do. */
  function canUseSkill(state, actor, slot) {
    const skill = readSkill(state, actor, slot), foe = state[opponent(actor)];
    if (!skill || skill.energy < skill.cost || (actor === 'player' && state.player.used.skill)) return false;
    if (!has(state, 'skills')) return false;
    if (skill.id === 'drain') return foe.ward > 0 || foe.power > 0;
    if (skill.id === 'snap') return !foe.chilled;
    if (skill.id === 'harden') return state[actor].ward < HARDEN_WARD;
    if (skill.id === 'quake' || skill.id === 'step') return openLand(state, actor).length > 0;
    if (skill.id === 'regrow') return state[actor].hp < state[actor].maxHp;
    if (skill.id === 'hex') return !foe.hexed;
    if (skill.id === 'spikes' || skill.id === 'veil') return !state[actor][skill.id];
    if (skill.id === 'doom') return !foe.doom;
    if (skill.id === 'screech') return actor === 'player' ? foe.energy > 0 : foe.skills.concat(foe.hero || []).some((k) => k.energy > 0);
    return skill.id !== 'rush' || state[actor].encore === 0;
  }

  const pluck = (pool, rng) => pool.splice(Math.floor(rng() * pool.length), 1)[0];

  /** Recolour up to n of these runes. It sets up matches but never makes one by itself, and never takes the player's last move. */
  function recolour(state, actor, color, among, n, rng) {
    const free = actor === 'enemy' || !legalMoves(state, actor).length;
    const pool = among.filter((i) => state.board[i] !== color), cells = [];
    while (pool.length && cells.length < n) {
      const i = pluck(pool, rng), before = state.board, next = before.slice();
      next[i] = color;
      if (findClusters(next).length) continue;
      state.board = next;
      if (free || legalMoves(state, actor).length) cells.push(i);
      else state.board = before;
    }
    return cells;
  }

  /** Put new runes in these tiles, each of another colour than before, without making a match. */
  function renew(state, cells, rng) {
    for (const i of cells) {
      const options = COLORS.filter((color) => color !== state.board[i]);
      while (options.length) {
        const next = state.board.slice();
        next[i] = pluck(options, rng);
        if (!findClusters(next).length) { state.board = next; break; }
      }
    }
  }

  /** Use a full skill. It costs no turn. Returns what happened, or null if it cannot be used. */
  function useSkill(state, actor, slot, rng) {
    if (!canUseSkill(state, actor, slot)) return null;
    const { id } = readSkill(state, actor, slot), me = state[actor], foe = state[opponent(actor)];
    const locked = lockedFor(state, actor), cells = [];
    const pick = (pool) => pluck(pool, rng);
    if (actor === 'enemy') me.energy = 0;
    else { me.skills[slot].energy = 0; me.used.skill = true; }
    const draw = (pool, n) => { while (pool.length && cells.length < n) cells.push(pick(pool)); };
    const unlocked = () => state.board.flatMap((_, i) => (locked.includes(i) ? [] : [i]));
    const paint = (color, n) => cells.push(...recolour(state, actor, color, unlocked(), n, rng));
    let amount = 0, hit = null;
    if (id === 'ooze') {
      draw(unlocked().filter((i) => state.land[i] !== LAND_ID[actor]), OOZE_TILES);
      cells.forEach((i) => { state.land[i] = LAND_ID[actor]; });
    } else if (id === 'ignite') paint('fire', IGNITE_RUNES);
    else if (id === 'drain') {
      for (const key of ['ward', 'power']) { me[key] = Math.max(me[key], foe[key]); foe[key] = 0; }
    } else if (id === 'bramble') {
      draw(unlocked(), BRAMBLE_TILES);
      state.pending = cells.slice();
    } else if (id === 'snap') foe.chilled = true;
    else if (id === 'harden') me.ward = HARDEN_WARD;
    else if (id === 'blizzard') {
      paint('water', BLIZZARD_RUNES);
      if (has(state, 'effects')) foe.soaked = true;
    } else if (id === 'quake' || id === 'step') {
      draw(openLand(state, actor), id === 'quake' ? QUAKE_TILES : STEP_TILES);
      cells.forEach((i) => { state.land[i] = id === 'quake' ? 0 : LAND_ID[actor]; });
    } else if (id === 'meltdown') {
      setBurning(state, actor, attackOf(state, actor) * MELTDOWN_BURN);
    } else if (id === 'siphon') {
      hit = smite(state, actor, attackOf(state, actor) * SIPHON_MULT, true);
      amount = hit.damage;
      const healed = Math.min(me.maxHp - me.hp, amount);
      me.hp += healed;
      state.stats.healed += healed;
    } else if (id === 'regrow') {
      amount = Math.min(me.maxHp - me.hp, Math.round(me.maxHp * REGROW_SHARE));
      me.hp += amount;
      state.stats.healed += amount;
    } else if (id === 'hex') foe.hexed = true;
    else if (id === 'spikes' || id === 'veil') me[id] = true;
    else if (id === 'shackles') {
      const row = Math.floor(rng() * ROWS);
      cells.push(...Array.from({ length: COLS }, (_, x) => row * COLS + x));
      state.pending = cells.slice();
    } else if (id === 'screech') {
      for (const k of actor === 'player' ? [foe] : foe.skills.concat(foe.hero || [])) k.energy = Math.floor(k.energy / 2);
    } else if (id === 'boulder') {
      hit = smite(state, actor, attackOf(state, actor) * BOULDER_MULT);
      amount = hit.damage;
      const col = Math.floor(rng() * COLS);
      cells.push(...Array.from({ length: ROWS }, (_, y) => y * COLS + col).filter((i) => !locked.includes(i)));
      if (actor === 'enemy') cells.forEach((i) => { state.specials[i] = null; });
      renew(state, cells, rng);
    } else if (id === 'doom') foe.doom = { damage: Math.round(attackOf(state, actor) * DOOM_MULT), turns: DOOM_TURNS };
    else me.encore = 1;
    return Object.assign({ type: 'skill', actor, id, cells, amount }, hit);
  }

  // ---------------------------------------------------------------------------
  // Hero paths
  // ---------------------------------------------------------------------------
  const powerLevel = (state) => Math.max(1, state.player.forks);
  function chargeHero(state, colors) {
    const hero = state.player.hero;
    if (hero) hero.energy = Math.min(POWER_COST, hero.energy + colors.filter((c) => c === PATHS[hero.path].rune).length);
  }

  /** Paths are for camp, a lost fight, and the first move of a run that has none yet. */
  const canChangePath = (state) => has(state, 'path') && !state.replay &&
    (state.phase === 'training' || state.phase === 'defeat' || (state.phase === 'idle' && state.turn === 1 && !state.player.hero));

  /** Follow a path. The choices already earned can then be made again. */
  function choosePath(state, path) {
    if (!canChangePath(state) || !Object.hasOwn(PATHS, path)) return false;
    const begin = () => ({ path, picks: [], energy: 0, kept: false });
    purse(state).hero = begin();
    if (state.phase === 'idle') state.stageStart.player.hero = begin();
    return true;
  }

  /** The fork waiting for a choice, or -1. */
  function forkOpen(state) {
    const { hero, forks } = purse(state);
    return hero && hero.picks.length < Math.min(forks, PATHS[hero.path].forks.length) ? hero.picks.length : -1;
  }

  /**
   * Where each choice of a path stands for this player: [fork][side] is 'taken', 'passed', 'next' or 'ahead'.
   * On another path, it shows what a fresh start there would look like.
   */
  function pathTree(player, path) {
    const picks = player.hero && player.hero.path === path ? player.hero.picks : [];
    return PATHS[path].forks.map((fork, k) => fork.map((_, side) => (k > picks.length ? 'ahead' : k === picks.length ? 'next' : picks[k] === side ? 'taken' : 'passed')));
  }

  function chooseFork(state, side) {
    if (!canChangePath(state) || forkOpen(state) < 0 || ![0, 1, TALENT].includes(side)) return false;
    purse(state).hero.picks.push(side);
    return true;
  }

  /** Chain Lightning with Quicken gives a second swap, so it waits while there already is one. */
  const hasSwapAlready = (state) => state.player.hero.path === 'storm' && state.player.hero.picks[1] === 0 && state.player.encore !== 0;

  const canUsePower = (state) => {
    const p = state.player;
    return !!p.hero && !hasSwapAlready(state) && has(state, 'path') && p.hero.energy >= POWER_COST && !p.used.power && p.hp > 0 && state.enemy.hp > 0;
  };

  /** Let the charged power go. It costs no turn. Returns what happened, or null if it cannot be used. */
  function usePower(state, rng) {
    if (!canUsePower(state)) return null;
    const me = state.player, foe = state.enemy, hero = me.hero;
    const took = (fork, side) => hero.picks[fork] === side;
    const force = attackOf(state, 'player') * (1 + POWER_STEP * (powerLevel(state) - 1));
    const out = { type: 'power', actor: 'player', path: hero.path, level: powerLevel(state), cells: [], damage: 0 };
    const hit = (amount, through) => Object.assign(out, smite(state, 'player', amount, through));
    hero.energy = 0;
    hero.kept = false;
    me.used.power = true;
    if (hero.path === 'flame') {
      if (took(1, 0)) foe.ward = 0;
      // An older wall still goes out with its blast.
      if (foe.wall) out.blast = hurt(state, 'enemy', foe.wall.blast);
      foe.wall = {
        damage: Math.round(force * WALL_MULT * (took(0, 1) ? 1.5 : 1)), turns: took(0, 0) ? 5 : WALL_TURNS,
        heal: took(1, 1), shelter: took(2, 0), blast: took(2, 1) ? Math.round(force * WALL_BLAST) : 0
      };
    } else if (hero.path === 'frost') {
      out.shattered = took(2, 1) && foe.soaked;
      // Before the hit: a boss that turns keeps the charge it gets for it.
      if (took(1, 0)) foe.energy = 0;
      hit(force * CONE_MULT * (took(0, 1) ? 1.35 : 1) * (out.shattered ? 3 : 1));
      if (out.shattered && !perk(state, 'player', 'rime')) foe.soaked = false;
      const depth = took(0, 0) ? 4 : 3, top = Math.floor(rng() * (ROWS - depth + 1)), mid = depth - 1 + Math.floor(rng() * (COLS - 2 * depth + 2));
      const locked = lockedFor(state, 'player');
      const cone = state.board.flatMap((_, i) => (rowOf(i) >= top && rowOf(i) < top + depth && Math.abs(colOf(i) - mid) <= rowOf(i) - top && !locked.includes(i) ? [i] : []));
      out.cells = recolour(state, 'player', 'water', cone, cone.length, rng);
      foe.chilled = true;
      if (took(1, 1)) me.ward = Math.max(me.ward, CONE_WARD);
      if (took(2, 0)) out.dazed = daze(foe, 'tripped');
    } else if (hero.path === 'storm') {
      const pool = state.board.flatMap((color, i) => (color === 'lightning' ? [i] : [])), most = took(0, 0) ? MORE_JUMPS : JUMPS;
      while (pool.length && out.cells.length < most) out.cells.push(pluck(pool, rng));
      hit(force * (BOLT_MULT * (took(0, 1) ? 2.5 : 1) + JUMP_MULT * out.cells.length));
      if (took(1, 0)) me.encore = 1;
      if (took(1, 1)) out.dazed = daze(foe, 'stunned');
      if (took(2, 0)) {
        chargeHero(state, out.cells.map(() => 'lightning'));
        renew(state, out.cells, rng);
      }
      if (took(2, 1)) me.echo = Math.round(out.damage / 2);
    } else {
      out.doubled = foe.hp < foe.maxHp * (took(0, 0) ? BLOW_EARLY : BLOW_BELOW);
      const boost = took(2, 1) && me.power > 0 ? Math.max(3, 1 + me.power) : 1;
      if (boost > 1) me.power = 0;
      hit(Math.round(force * BLOW_MULT * (took(0, 1) ? 1.3 : 1)) * (out.doubled ? 2 : 1) * boost, took(1, 0));
      if (took(1, 1)) out.dazed = daze(foe, 'tripped');
      if (took(2, 0) && foe.hp <= 0) hero.kept = true;
    }
    return out;
  }

  /** Call once as the monster's turn begins. A full skill goes off; otherwise it charges, so there is always one turn to drain it. */
  function enemySkill(state, rng) {
    if (!has(state, 'skills')) return null;
    const used = useSkill(state, 'enemy', 0, rng);
    if (!used) state.enemy.energy = Math.min(SKILL_COST, state.enemy.energy + ENEMY_CHARGE);
    return used;
  }

  /** Call after a swap or eruption. True if Knight's Charge grants one more. */
  function endSwap(state, actor) {
    const me = state[actor];
    me.encore = me.encore === 1 ? 2 : 0;
    if (me.encore && actor === 'enemy') state.intent = null;
    return me.encore === 2;
  }

  function canUseItem(state, slot) {
    const id = state.player.items[slot];
    return !!id && !state.player.used.item && (id !== 'potion' || state.player.hp < state.player.maxHp) && (id !== 'aegis' || !state.player.charmed);
  }

  /** Use up an item from the bag. It costs no turn. Returns what happened, or null if it cannot be used. */
  function useItem(state, slot, rng) {
    if (!canUseItem(state, slot)) return null;
    const p = state.player, id = p.items[slot];
    let amount = 0, hit = null;
    if (id === 'scroll') {
      const { board, specials } = state;
      recastBoard(state, rng);
      ensurePlayable(state, 'player', rng);
      if (!legalMoves(state, 'player').length) {
        Object.assign(state, { board, specials });
        return { type: 'item', id, amount, failed: true };
      }
      planIntent(state);
    }
    p.items.splice(slot, 1);
    p.used.item = true;
    if (id === 'potion') {
      amount = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * POTION_SHARE));
      p.hp += amount;
      state.stats.healed += amount;
    } else if (id === 'flask') {
      hit = smite(state, 'player', attackOf(state, 'player') * FLASK_MULT, true);
      amount = hit.damage;
    } else if (id === 'aegis') {
      p.aegis = AEGIS_TURNS;
      p.charmed = true;
    }
    return Object.assign({ type: 'item', id, amount }, hit);
  }

  /** After a loss, the shop, training and paths are for the rematch, which starts from the checkpoint. */
  const purse = (state) => (state.phase === 'defeat' ? state.stageStart.player : state.player);

  function canBuyItem(state, id) {
    const p = purse(state);
    return has(state, 'shop') && (state.phase === 'training' || state.phase === 'defeat') && Object.hasOwn(ITEMS, id) &&
      p.items.length < BAG_SIZE && p.coins >= ITEMS[id].cost;
  }

  function buyItem(state, id) {
    if (!canBuyItem(state, id)) return false;
    const p = purse(state);
    p.coins -= ITEMS[id].cost;
    p.items.push(id);
    return true;
  }

  /** Record the win, then hand over the coins and, once unlocked, the skill. skill.how: 'new', 'better', or 'offer' when both slots are taken. */
  function collectLoot(state) {
    const p = state.player, id = skillOf(state.enemy), coins = coinsFor(state.enemy);
    const own = p.skills.find((skill) => skill.id === id);
    p.coins += coins;
    state.skillOffer = null;
    const found = UNLOCKS.find((u) => u.rift === state.stage && !has(state, u.id));
    state.newUnlock = found ? found.id : null;
    if (state.enemy.isBoss) p.forks += 1;
    state.beaten = Math.max(state.beaten, state.stage);
    const path = state.stage === MILESTONE && p.hero ? p.hero.path : null, reward = path && !state.rewards.includes(path) ? rewardOf(path) : null;
    if (reward) state.rewards = state.rewards.concat(path);
    state.newReward = reward;
    if (!has(state, 'skills')) return { coins, reward, skill: null };
    if (own) own.level += 1;
    else if (p.skills.length < SKILL_SLOTS) p.skills.push({ id, level: 1, energy: 0 });
    else state.skillOffer = { id, level: 1, energy: 0 };
    return { coins, reward, skill: { id, how: own ? 'better' : state.skillOffer ? 'offer' : 'new' } };
  }

  /** Exchange the offered skill for one of yours. Doing it again puts it back. */
  function swapSkill(state, slot) {
    const own = state.player.skills[slot];
    if (!state.skillOffer || !own) return false;
    state.player.skills[slot] = state.skillOffer;
    state.skillOffer = own;
    return true;
  }

  /**
   * Skip a turn, because time ran out or nothing could be played. It still uses
   * up the opponent's guard. Returns true when both
   * duelists have now passed in a row, which calls for a rift storm.
   */
  function passTurn(state, actor) {
    // The first swap of a double turn was played, so this only ends the turn.
    if (state[actor].encore === 2) {
      state[actor].encore = 0;
      addLocks(state);
      endEffects(state[actor]);
      return false;
    }
    skipTurn(state, actor);
    state.passes += 1;
    return state.passes >= 2;
  }

  /** Both duelists are stuck: each takes a random attack, then the board is recast. */
  function riftStorm(state, rng) {
    const hits = [];
    for (const actor of ['player', 'enemy']) {
      if (state[actor].hp <= 0) break;
      const color = ATTACK_COLORS[Math.floor(rng() * ATTACK_COLORS.length)];
      hits.push(applyCluster(state, { color, n: 3, cells: [] }, actor, false));
    }
    recastBoard(state, rng);
    state.passes = 0;
    return hits;
  }

  // ---------------------------------------------------------------------------
  // Monsters
  // ---------------------------------------------------------------------------
  const curve = (stage, [a, b]) => 1 + a * (stage - 1) + b * (stage - 1) * (stage - 1);
  /** Health and attack for a rift, by what stands there. */
  const riftNumbers = (stage, isBoss) => ({
    maxHp: Math.round(ENEMY_HP * curve(stage, HP_CURVE) * (isBoss ? BOSS_HP_MULT : 1)),
    attack: Math.round(ENEMY_ATTACK * curve(stage, ATTACK_CURVE) * (isBoss ? BOSS_ATK_MULT : 1))
  });

  /** The monster waiting at a rift. The run's seed decides which of its skills it brings. */
  function nextEnemy(stage, seed) {
    const s = wholeStage(stage), round = Math.floor((s - 1) / ENEMY_TEMPLATES.length);
    const tpl = ENEMY_TEMPLATES[(s - 1) % ENEMY_TEMPLATES.length], prefixes = tpl.isBoss ? BOSS_PREFIXES : PREFIXES;
    const { maxHp, attack } = riftNumbers(s, !!tpl.isBoss);
    const skills = Object.keys(SKILLS).filter((id) => SKILLS[id].kind === tpl.kind);
    return Object.assign({
      kind: tpl.kind, skill: skills[seed === undefined ? 0 : Math.floor(makeRng(seed * 31 + s)() * skills.length)],
      name: prefixes[Math.min(round, prefixes.length - 1)] + tpl.name,
      flavor: tpl.flavor, isBoss: !!tpl.isBoss, weak: tpl.weak, resist: tpl.resist,
      maxHp, hp: maxHp, attack, energy: 0
    }, freshConditions());
  }

  function aiTierForStage(stage, isBoss) {
    const s = wholeStage(stage);
    const tier = isBoss || s >= 4 ? 3 : (s >= 2 ? 2 : 1);
    return { tier, name: AI_TIER_NAMES[tier] };
  }

  function cloneCombat(state) {
    return {
      stage: state.stage, turn: state.turn, beaten: state.beaten, legacy: state.legacy,
      player: Object.assign({}, state.player),
      enemy: Object.assign({}, state.enemy),
      board: state.board, specials: state.specials.slice(), land: state.land.slice(), guard: state.guard, pending: [],
      recent: Object.assign({}, state.recent),
      stats: freshStats()
    };
  }

  /** What one tile of land is worth to a monster, as a share of its attack. */
  const LAND_WORTH = 0.08;
  /** What one rune of charge is worth, the same way. */
  const CHARGE_WORTH = 0.12;

  /** What a move's runes do for the skills in play, as a share of an attack. */
  function chargeWorth(state, actor, colors) {
    const count = (id) => chargeFrom(state, id, colors), foe = state.enemy, theirs = skillOf(foe);
    if (actor === 'enemy') return CHARGE_WORTH * Math.min(SKILL_COST - foe.energy, count(theirs));
    const hero = state.player.hero;
    const power = hero ? Math.min(POWER_COST - hero.energy, colors.filter((c) => c === PATHS[hero.path].rune).length) : 0;
    return CHARGE_WORTH * state.player.skills.reduce((sum, skill) => sum + Math.min(skillCost(skill.level) - skill.energy, count(skill.id)), power) +
      CHARGE_WORTH / 2 * Math.min(foe.energy, count(theirs));
  }

  /** Worth of a move's own matches, roughly in points of damage. Chains are luck, so they are left out. */
  function evaluateMove(state, move, actor) {
    const sim = cloneCombat(state);
    const me = sim[actor], foe = sim[opponent(actor)];
    const atk = attackOf(sim, actor), threat = attackOf(sim, opponent(actor)) * 1.3 * (1 + foe.power);
    const before = { me: Object.assign({}, me), foe: Object.assign({}, foe), land: landCount(sim, actor) - landCount(sim, opponent(actor)) };
    let cleared = [], made = [], charge = 0;
    if (move.erupt) erupt(sim, actor);
    else {
      const locked = lockedFor(sim, actor);
      endEffects(me);
      sim.specials = swapped(sim.specials, move.a, move.b);
      sim.guard = { by: actor, cells: [] };
      sim.recent[actor] = [];
      for (const cluster of orderClusters(move.clusters)) applyCluster(sim, cluster, actor, false);
      const matched = Array.from(new Set(move.clusters.flatMap((c) => c.cells)));
      const blast = actor === 'player' ? blastCells(sim.specials, matched, locked) : [], cells = matched.concat(blast);
      const board = swapped(state.board, move.a, move.b);
      if (blast.length) blastHit(sim, actor, blast.map((i) => board[i]), false);
      claimLand(sim, cells, actor);
      charge = chargeWorth(state, actor, cells.map((i) => board[i])) * atk;
      cells.forEach((i) => { sim.specials[i] = null; });
      made = leaveSpecials(sim, move, actor);
      cleared = cells.filter((i) => !made.includes(i));
    }

    const damage = before.foe.hp - foe.hp;
    const healed = me.hp - before.me.hp;
    const lethal = foe.hp <= 0;
    const landGain = landCount(sim, actor) - landCount(sim, opponent(actor)) - before.land;
    // What the effects are worth, times the odds of landing them.
    const worth = { burn: 0, chill: 0.3 * threat, stun: 0.6 * threat, trip: 1.1 * threat };
    const steady = before.foe.steady || before.foe.stunned || before.foe.tripped;
    const effects = damage <= 0 || lethal || !has(state, 'effects') ? 0 : move.clusters.reduce((sum, c) => {
      const effect = EFFECT_OF[c.color];
      if (!effect || (steady && (effect === 'stun' || effect === 'trip'))) return sum;
      const burn = before.foe.burn ? 0 : atk * ELEMENT_MULT.fire * SIZE_MULT[c.n] * BURN_SHARE * (BURN_TURNS + perk(state, actor, 'ember')) * 0.8;
      return sum + effectChance(c.color, c.n, perk(state, actor, 'hex')) * (effect === 'burn' ? burn : worth[effect]);
    }, 0);
    const score = damage + effects + charge +
      healed * (before.me.hp < me.maxHp * 0.5 ? 1.3 : 0.5) +
      (foe.soaked - before.foe.soaked) * atk * 0.5 +
      (me.power - before.me.power) * atk * 0.9 +
      (me.ward - before.me.ward) * threat * 0.9 +
      landGain * atk * LAND_WORTH +
      made.reduce((sum, i) => sum + (sim.specials[i] === 'bomb' ? 0.9 : 0.5), 0) * atk +
      (lethal ? 100000 : 0);
    return { score, lethal, damage, healed, charge, after: sim, cleared, made };
  }

  /** Subtract what the other duelist could do with the board this move leaves. */
  function discountReply(state, move, actor, evaluation) {
    if (evaluation.lethal) return evaluation.score;
    const after = evaluation.after;
    if (!move.erupt) {
      // A fixed refill guess: the AI must not peek at the real random runes.
      after.board = swapped(state.board, move.a, move.b);
      after.guard.cells.push(...settle(after, evaluation.cleared, makeRng(state.turn * 97 + move.a * 89 + move.b)).follow(evaluation.made));
    }
    const replies = actionsFor(after, opponent(actor)).map((m) => evaluateMove(after, m, opponent(actor)).score);
    return evaluation.score - Math.max(0, ...replies) * 0.6;
  }

  const ERUPTION = { erupt: true, clusters: [] };
  /** Everything a duelist could do with this turn. */
  const actionsFor = (state, actor) => (canErupt(state, actor) ? [ERUPTION] : []).concat(legalMoves(state, actor));

  const intentOf = (move) => (move.erupt ? 'erupt' : move.clusters.slice().sort((a, b) => b.cells.length - a.cells.length)[0].color);

  /** The few moves a chilled monster notices: a fixed sample, so it cannot change its mind. */
  function glimpse(moves, state) {
    const rng = makeRng(state.turn * 7919 + state.enemy.hp + 1), left = moves.slice(), seen = [];
    while (left.length && seen.length < CHILLED_MOVES) seen.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
    return seen;
  }

  /**
   * Best swap or eruption at a skill tier. Scout only counts damage and healing,
   * Tactician weighs everything, Mastermind also weighs the best reply.
   */
  function chooseMove(state, actor, tier, wanted, swapsOnly) {
    let moves = swapsOnly ? legalMoves(state, actor) : actionsFor(state, actor);
    if (actor === 'enemy' && state.enemy.chilled) moves = glimpse(moves, state);
    if (wanted) {
      const kept = moves.filter((m) => (wanted === 'erupt' ? m.erupt : m.clusters.some((c) => c.color === wanted)));
      if (kept.length) moves = kept;
    }
    let best = null, bestValue = -Infinity;
    for (const move of moves) {
      const evaluation = evaluateMove(state, move, actor);
      let value = evaluation.score;
      if (tier === 1) value = evaluation.damage + evaluation.charge + evaluation.healed * (state[actor].hp < state[actor].maxHp * 0.45 ? 1.5 : 0.3) + (evaluation.lethal ? 100000 : 0);
      if (tier === 3) value = discountReply(state, move, actor, evaluation);
      if (value > bestValue) { best = Object.assign({ evaluation, tier }, move); bestValue = value; }
    }
    return best;
  }

  const enemyTier = (state) => aiTierForStage(state.stage, state.enemy.isBoss).tier;

  /** The monster commits to a colour or an eruption before the player moves. */
  function planIntent(state) {
    const move = chooseMove(state, 'enemy', enemyTier(state));
    // A full Ignite or Blizzard is about to lay out runes to play with.
    const paints = canUseSkill(state, 'enemy', 0) && { ignite: 'fire', blizzard: 'water' }[skillOf(state.enemy)];
    state.intent = paints || (move ? intentOf(move) : null);
    return state.intent;
  }

  /** The monster's swap: its announced colour if it can, otherwise its best option. */
  function chooseEnemyMove(state) {
    // An eruption is always announced first, so it is never a surprise fallback: with no swap left, the monster passes.
    const move = chooseMove(state, 'enemy', enemyTier(state), state.intent, state.intent !== 'erupt');
    if (move) move.foiled = !!state.intent && !(state.intent === 'erupt' ? move.erupt : move.clusters.some((c) => c.color === state.intent));
    return move;
  }

  const choosePlayerMove = (state, swapsOnly) => chooseMove(state, 'player', 2, null, swapsOnly);

  // ---------------------------------------------------------------------------
  // Runs and saves
  // ---------------------------------------------------------------------------
  const STAT_KEYS = ['matches', 'damage', 'damageTaken', 'healed', 'blocked', 'defeats'];
  function freshStats() {
    return STAT_KEYS.reduce((out, key) => { out[key] = 0; return out; }, {});
  }

  function makeStageCheckpoint(state) {
    return JSON.parse(JSON.stringify({
      stage: state.stage,
      player: Object.assign({}, state.player, { hp: state.player.maxHp }),
      enemy: Object.assign({}, state.enemy, { hp: state.enemy.maxHp })
    }));
  }

  /** Set up the fight for the current stage, and remember it for Retry. */
  function beginStage(state, rng) {
    state.player.hp = state.player.maxHp;
    state.enemy.hp = state.enemy.maxHp;
    state.turn = 1;
    state.phase = 'idle';
    state.lastReward = 0;
    state.stats = Object.assign(freshStats(), { defeats: state.stats.defeats });
    resetCombat(state);
    recastBoard(state, rng);
    ensurePlayable(state, 'player', rng);
    planIntent(state);
    state.stageStart = makeStageCheckpoint(state);
  }

  /** beaten: the furthest rift this player has ever beaten, which decides what is unlocked. legacy: the same, as it was before hero paths. */
  function createRunState(seed, beaten = ALL_UNLOCKED, legacy = 0, rewards = []) {
    const start = ((Number(seed) || Date.now()) >>> 0) || 1;
    const state = {
      version: 4,
      stage: 1,
      seed: start,
      beaten,
      legacy,
      rewards: rewards.slice(), // the paths that have earned their perk, in this run or an earlier one
      newReward: null, // the perk this win has just earned
      replay: null,
      newUnlock: null,
      fury: true,
      gateSeen: false,
      player: { hp: BASE_HP, maxHp: BASE_HP, atkRank: 0, hpRank: 0, timeRank: 0, xp: 0, perks: {}, skills: [], items: [], coins: 0, hero: null, forks: 0 },
      perkOffer: null,
      skillOffer: null,
      mercy: 0,
      enemy: nextEnemy(1, start),
      logs: [],
      stats: freshStats()
    };
    if (has(state, 'shop')) state.player.items.push('potion');
    beginStage(state, makeRng(start));
    return state;
  }

  /** In camp after the last realm's boss, until the player has seen the ending. */
  const gateClosed = (state) => state.phase === 'training' && state.stage === MILESTONE && !state.gateSeen;

  /**
   * The nearest thing to earn from a rift on: an unlock, a boss, or a path's reward.
   * view: a run, or { beaten, legacy, rewards } when there is none.
   */
  function nextGoal(view, stage) {
    const hero = view.player && purse(view).hero, path = hero ? hero.path : view.path;
    const unlock = UNLOCKS.find((u) => u.rift >= stage && !has(view, u.id));
    const boss = Math.ceil(stage / REALM_RIFTS) * REALM_RIFTS;
    const open = Object.keys(PATHS).filter((id) => !view.rewards.includes(id));
    if (unlock && unlock.rift <= boss) return { kind: 'unlock', rift: unlock.rift, id: unlock.id };
    // In the fight itself it is too late to change to a path that still has one.
    const settled = !!view.player && stage === MILESTONE && !canChangePath(view) && !open.includes(path);
    if (boss === MILESTONE && open.length && !settled) {
      const aim = open.includes(path) ? path : open[0];
      return { kind: 'path', rift: MILESTONE, path: aim, perk: rewardOf(aim) };
    }
    return { kind: 'boss', rift: boss };
  }

  function advanceStage(state, rng) {
    state.stage += 1;
    state.newUnlock = state.newReward = null;
    state.skillOffer = null;
    state.enemy = nextEnemy(state.stage, state.seed);
    beginStage(state, rng);
  }

  function retryStage(state, rng) {
    const start = JSON.parse(JSON.stringify(state.stageStart));
    state.stage = start.stage;
    state.player = start.player;
    state.enemy = start.enemy;
    beginStage(state, rng);
  }

  /** The furthest rift open to a replay: one beaten in this run. 0 if there is none. */
  const topReplay = (state) => (state.replay ? 0 : state.phase === 'training' ? state.stage : state.phase === 'defeat' ? state.stage - 1 : 0);

  /** Fight a beaten rift again for half its XP. Everything else waits as it is. */
  function startReplay(state, stage, rng) {
    if (!Number.isInteger(stage) || stage < 1 || stage > topReplay(state)) return false;
    const back = JSON.parse(JSON.stringify(state));
    state.player = JSON.parse(JSON.stringify(purse(state)));
    Object.assign(state, { replay: { back }, stage, enemy: nextEnemy(stage, state.seed), perkOffer: null, skillOffer: null, newUnlock: null, newReward: null, logs: [] });
    beginStage(state, rng);
    return true;
  }

  /** Back to camp or the lost fight, richer by the XP alone. Returns that XP. */
  function finishReplay(state, won) {
    const xp = won ? Math.round(rewardForStage(state.stage) / 2) : 0, back = state.replay.back;
    back.player.xp += xp;
    if (back.phase === 'defeat') back.stageStart.player.xp += xp;
    Object.assign(state, back);
    return xp;
  }

  /** Put three different perks on offer, skipping any at their limit, and the ones about effects until those exist. */
  function offerPerks(state, rng) {
    state.perkOffer = null;
    if (!has(state, 'perks')) return;
    const open = Object.keys(PERKS).filter((id) => (!PERKS[id].path || state.rewards.includes(PERKS[id].path)) && (state.player.perks[id] || 0) < (PERKS[id].max || Infinity));
    const useful = open.filter((id) => has(state, 'effects') || !['ember', 'hex'].includes(id));
    const pool = useful.length >= 3 ? useful : open;
    state.perkOffer = [];
    while (state.perkOffer.length < 3) state.perkOffer.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }

  /** After a loss, a perk once per monster. Returns false if this one has given its perk. */
  function offerMercy(state, rng) {
    if (state.mercy === state.stage || !has(state, 'perks')) return false;
    offerPerks(state, rng);
    return true;
  }

  function choosePerk(state, id) {
    if (!state.perkOffer || !state.perkOffer.includes(id)) return false;
    state.perkOffer = null;
    state.player.perks[id] = (state.player.perks[id] || 0) + 1;
    if (state.phase === 'defeat') {
      // A retry goes back to the start of the fight, so the perk has to be there as well.
      state.stageStart.player.perks = Object.assign({}, state.player.perks);
      state.mercy = state.stage;
    }
    return true;
  }

  /** Buy one training rank if the player can afford it. */
  function buyUpgrade(state, type) {
    const p = purse(state);
    if (!['atk', 'hp', 'time'].includes(type)) return { ok: false, reason: 'unknown' };
    const key = type + 'Rank';
    const cost = upgradeCost(p[key]);
    if (p.xp < cost) return { ok: false, reason: 'xp', cost };
    p.xp -= cost;
    p[key] += 1;
    if (type === 'hp') {
      const newMax = maxHpForRank(p.hpRank);
      p.hp = Math.min(newMax, p.hp + newMax - p.maxHp);
      p.maxHp = newMax;
    }
    return { ok: true, type, cost, rank: p[key], attack: attackForRank(p.atkRank), maxHp: p.maxHp };
  }

  const isCellList = (v) => Array.isArray(v) && v.every((i) => Number.isInteger(i) && i >= 0 && i < SIZE);
  const isCount = (v) => Number.isFinite(v) && v >= 0;
  const isColorList = (v) => Array.isArray(v) && v.every((c) => COLORS.includes(c));

  function isValidBoard(board) {
    return Array.isArray(board) && board.length === SIZE && isColorList(board);
  }

  function isValidDuelist(d) {
    return !!d && isCount(d.hp) && Number.isFinite(d.maxHp) && d.maxHp >= 1 && d.hp <= d.maxHp &&
      isCount(d.ward) && d.ward <= 1 && isCount(d.power) && typeof d.soaked === 'boolean' && TURN_EFFECTS.every((k) => typeof d[k] === 'boolean') && [0, 1, 2].includes(d.encore) && typeof d.roused === 'boolean' &&
      isCount(d.aegis) && isCount(d.echo) && ['charmed', 'hexed', 'spikes', 'veil'].every((k) => typeof d[k] === 'boolean') &&
      ['burn', 'doom', 'wall'].every((k) => d[k] === null || (!!d[k] && isCount(d[k].damage) && isCount(d[k].turns))) && (!d.wall || isCount(d.wall.blast));
  }

  const isSkill = (k) => !!k && Object.hasOwn(SKILLS, k.id) && Number.isInteger(k.level) && k.level >= 1 && isCount(k.energy);
  const isBag = (p) => Array.isArray(p.skills) && p.skills.length <= SKILL_SLOTS && p.skills.every(isSkill) &&
    Array.isArray(p.items) && p.items.length <= BAG_SIZE && p.items.every((id) => Object.hasOwn(ITEMS, id)) && isCount(p.coins) &&
    !!p.used && typeof p.used.skill === 'boolean' && typeof p.used.item === 'boolean' && typeof p.used.power === 'boolean';
  const isHero = (p) => Number.isInteger(p.forks) && p.forks >= 0 && (p.hero === null || (!!p.hero && Object.hasOwn(PATHS, p.hero.path) &&
    Array.isArray(p.hero.picks) && p.hero.picks.length <= Math.min(3, p.forks) && p.hero.picks.every((side) => [0, 1, TALENT].includes(side)) &&
    isCount(p.hero.energy) && typeof p.hero.kept === 'boolean'));
  const isValidPlayer = (p) => isValidDuelist(p) && arePerks(p.perks) && isBag(p) && isHero(p) && ['atkRank', 'hpRank', 'timeRank', 'xp'].every((k) => isCount(p[k]));
  const isValidEnemy = (e) => isValidDuelist(e) && isCount(e.attack) && isCount(e.energy) && typeof e.name === 'string' && !!e.name &&
    typeof e.flavor === 'string' && ATTACK_COLORS.includes(e.weak) && ATTACK_COLORS.includes(e.resist) &&
    ENEMY_TEMPLATES.some((tpl) => tpl.kind === e.kind);

  /** Put a saved monster on the current numbers for its rift, keeping its share of health. */
  function rebalanceEnemy(enemy, stage) {
    const now = riftNumbers(stage, !!enemy.isBoss);
    const share = enemy.hp / enemy.maxHp;
    if (enemy.maxHp === now.maxHp && enemy.attack === now.attack) return;
    enemy.maxHp = now.maxHp;
    enemy.attack = now.attack;
    enemy.hp = enemy.hp > 0 ? Math.min(now.maxHp, Math.max(1, Math.round(now.maxHp * share))) : 0;
  }

  const arePerks = (perks) => !!perks && typeof perks === 'object' && !Array.isArray(perks) &&
    Object.entries(perks).every(([id, rank]) => Object.hasOwn(PERKS, id) && Number.isInteger(rank) && rank >= 1 && rank <= (PERKS[id].max || 1000));

  const TURN_EFFECTS = ['chilled', 'stunned', 'tripped', 'steady'];

  /** The board used to be 9 by 9. Deal a new one and start the land again; everything else is kept. */
  function moveToSmallBoard(s) {
    s.land = new Array(SIZE).fill(0);
    s.guard = { by: 'player', cells: [] };
    s.pending = [];
    s.recent = { player: [], enemy: [] };
    s.intent = null;
    const rng = makeRng(s.stage * 97 + s.turn);
    recastBoard(s, rng);
    ensurePlayable(s, 'player', rng);
    planIntent(s);
  }

  /** Fill in what runs saved by earlier versions are missing. */
  function upgradeSave(s) {
    if (!s || s.version !== 4 || !s.player || !s.stageStart || !s.stageStart.player) return s;
    if (s.beaten === undefined) s.beaten = s.phase === 'training' ? s.stage : s.stage - 1;
    if (s.legacy === undefined) s.legacy = s.beaten;
    if (s.seed === undefined) s.seed = 1;
    if (s.replay === undefined) s.replay = null;
    if (s.replay) upgradeSave(s.replay.back);
    if (s.rewards === undefined) {
      // A run already past the last realm has earned the reward of its path.
      const won = s.phase === 'training' ? s.stage : s.stage - 1, hero = s.player.hero;
      s.rewards = s.replay ? s.replay.back.rewards : won >= MILESTONE && hero && Object.hasOwn(PATHS, hero.path) ? [hero.path] : [];
    }
    if (s.newReward === undefined) s.newReward = null;
    if (s.newUnlock === undefined || s.newUnlock === 'land') s.newUnlock = null;
    if (s.gateSeen === undefined) s.gateSeen = false;
    if (s.guard === undefined) s.guard = { by: 'player', cells: [] };
    if (s.pending === undefined) s.pending = [];
    if (s.passes === undefined) s.passes = 0;
    // Saved monsters move to the current numbers.
    for (const { enemy: e, stage } of [s, s.stageStart]) {
      if (e && e.maxHp >= 1 && Number.isInteger(stage) && stage >= 1 && stage < 1000) rebalanceEnemy(e, stage);
    }
    if (s.specials === undefined) s.specials = new Array(SIZE).fill(null);
    if (s.recent === undefined) s.recent = { player: [], enemy: [] };
    for (const p of [s.player, s.stageStart.player]) if (p.timeRank === undefined) p.timeRank = 0;
    for (const p of [s.player, s.stageStart.player]) if (p.perks === undefined) p.perks = {};
    if (s.mercy === undefined) s.mercy = 0;
    if (s.perkOffer === undefined) {
      s.perkOffer = null;
      if ((s.phase === 'training' || s.phase === 'defeat') && arePerks(s.player.perks)) offerPerks(s, makeRng(s.turn));
    }
    if (s.skillOffer === undefined) s.skillOffer = null;
    for (const p of [s.player, s.stageStart.player]) {
      if (p.items === undefined) p.items = ['potion'];
      if (p.coins === undefined) p.coins = 0;
      if (p.used === undefined) p.used = { skill: false, item: false };
      if (p.used && p.used.power === undefined) p.used.power = false;
      if (p.hero === undefined) p.hero = null;
      if (p.forks === undefined) p.forks = Math.max(0, Math.floor((s.phase === 'training' && p === s.player ? s.stage : s.stage - 1) / REALM_RIFTS));
      if (p.skills === undefined) {
        // The skills of the last monsters already beaten, in the order they came in then. In camp, that includes this one.
        const last = s.phase === 'training' && p === s.player ? s.stage : s.stage - 1;
        p.skills = [last - 1, last].filter((n) => n >= 1).map((n) => ({ id: ['ooze', 'ignite', 'drain', 'rush'][(n - 1) % 4], level: 1, energy: 0 }));
      }
    }
    for (const e of [s.enemy, s.stageStart.enemy]) if (e && e.energy === undefined) e.energy = 0;
    for (const d of [s.player, s.enemy, s.stageStart.player, s.stageStart.enemy]) {
      if (d) for (const [k, v] of Object.entries(freshConditions())) if (d[k] === undefined) d[k] = v;
    }
    if (Array.isArray(s.board) && s.board.length === 81) moveToSmallBoard(s);
    if (s.fury === undefined) {
      // From before fury: a long fight gets the same warning as a new one.
      s.fury = true;
      s.turn = Math.min(s.turn, FURY_AFTER);
      // Perks and attack effects came a rift later then. A camp they now belong to says so.
      const now = UNLOCKS.find((u) => u.rift === s.stage && ['perks', 'effects'].includes(u.id));
      if (now && s.phase === 'training' && s.beaten === s.stage && s.legacy < s.stage) {
        s.newUnlock = now.id;
        if (now.id === 'perks' && !s.perkOffer && arePerks(s.player.perks)) offerPerks(s, makeRng(s.seed));
      }
    }
    return s;
  }

  /** Saves come from browser storage, so check everything the game relies on. */
  function isValidState(s) {
    return !!s && typeof s === 'object' && s.version === 4 &&
      Number.isInteger(s.stage) && s.stage >= 1 && Number.isInteger(s.turn) && s.turn >= 1 &&
      ['idle', 'training', 'defeat'].includes(s.phase) &&
      isValidBoard(s.board) && isCount(s.beaten) && isCount(s.legacy) && isCount(s.seed) &&
      Array.isArray(s.rewards) && new Set(s.rewards).size === s.rewards.length && s.rewards.every((id) => typeof id === 'string' && Object.hasOwn(PATHS, id)) &&
      (s.replay === null || (!!s.replay && !!s.replay.back && s.replay.back.replay === null && s.replay.back.phase !== 'idle' && isValidState(s.replay.back))) && typeof s.gateSeen === 'boolean' &&
      (s.newReward === null || s.rewards.some((id) => rewardOf(id) === s.newReward)) &&
      (s.newUnlock === null || UNLOCKS.some((u) => u.id === s.newUnlock)) &&
      Array.isArray(s.land) && s.land.length === SIZE && s.land.every((v) => v === 0 || v === 1 || v === 2) &&
      !!s.guard && ['player', 'enemy'].includes(s.guard.by) && isCellList(s.guard.cells) && isCellList(s.guard.held || []) && isCellList(s.pending) &&
      !!s.recent && isCellList(s.recent.player) && isCellList(s.recent.enemy) &&
      Array.isArray(s.specials) && s.specials.length === SIZE && s.specials.every((k) => k === null || SPECIAL_KINDS.includes(k)) && isCount(s.passes) && isCount(s.mercy) &&
      (s.perkOffer === null || (Array.isArray(s.perkOffer) && s.perkOffer.length === 3 && new Set(s.perkOffer).size === 3 && s.perkOffer.every((id) => Object.hasOwn(PERKS, id)))) &&
      (s.skillOffer === null || isSkill(s.skillOffer)) &&
      (s.intent === null || s.intent === 'erupt' || COLORS.includes(s.intent)) &&
      isValidPlayer(s.player) && isValidEnemy(s.enemy) &&
      !!s.stats && STAT_KEYS.every((k) => isCount(s.stats[k])) && isCount(s.lastReward) && Array.isArray(s.logs) &&
      !!s.stageStart && Number.isInteger(s.stageStart.stage) && s.stageStart.stage >= 1 &&
      isValidPlayer(s.stageStart.player) && isValidEnemy(s.stageStart.enemy);
  }

  return {
    COLS, ROWS, SIZE, COLORS, ATTACK_COLORS, ORDER, SCALES, COLOR_META,
    SIZE_MULT, ELEMENT_MULT, WARD_BLOCK, POWER_BONUS, HEAL_SHARE, LAND_BONUS, CAPTURE_LIMIT, WIDE_CAPTURE,
    BOSS_HP_MULT, BOSS_ATK_MULT, BOSS_START_WARD, BOSS_START_POWER, UNLOCKS, has, gateClosed, MILESTONE,
    attackForRank, maxHpForRank, upgradeCost, rewardForStage, attackOf, turnSeconds, SECONDS_STEP,
    makeRng, areAdjacent, findClusters, swapped, readSwap, readMove, hasFoothold, PERKS, offerPerks, offerMercy, choosePerk, landBonus, guardedCells, legalMoves,
    makeBoard, ensurePlayable, collapseBoard, orderClusters,
    enclosedCells, claimLand, landCount, canErupt, eruptDamage, erupt, eruptMin, ERUPT_MIN, ERUPT_FULL, blastCells, lockedFor,
    applyCluster, fury, FURY_AFTER, freshRunes, startTurn, skipTurn, stunBlocks,
    PATHS, TALENT, talentMult, POWER_COST, POWER_CHARGE, powerLevel, canChangePath, pathTree, choosePath, forkOpen, chooseFork, canUsePower, usePower, topReplay, startReplay, finishReplay,
    SKILLS, SKILL_SLOTS, ENEMY_CHARGE, skillOf, coinsFor, skillCost, readSkill, canUseSkill, useSkill, enemySkill, endSwap,
    ITEMS, BAG_SIZE, FLASK_MULT, POTION_SHARE, canUseItem, useItem, purse, canBuyItem, buyItem, collectLoot, swapSkill, effectChance, EFFECT_OF, resolveTurn, passTurn, riftStorm,
    REALMS, realmOf, nextGoal, rewardOf, heroLook, nextEnemy, aiTierForStage, evaluateMove, chooseMove, planIntent, chooseEnemyMove, choosePlayerMove,
    createRunState, advanceStage, retryStage, buyUpgrade, upgradeSave, isValidBoard, isValidState
  };
});
