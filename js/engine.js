/* CHROMA CLASH — pure rules engine (no DOM, so it can be tested in Node). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChromaEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COLS = 6;
  const ROWS = 7;
  const SIZE = COLS * ROWS;

  const COLORS = ['red', 'blue', 'green', 'yellow'];
  const ORDER = ['yellow', 'red', 'green', 'blue'];
  const SCALES = [3, 4, 5, 6, 7];

  const COLOR_META = {
    red: {
      name: 'Ember Fang', action: 'Attack', verb: 'STRIKE',
      desc: 'Burn the other duelist. 5+ also takes a super share of their remaining HP.'
    },
    blue: {
      name: 'Tide Ward', action: 'Block', verb: 'WARD',
      desc: 'Ward off the next incoming red match. Only the strongest ward is kept.'
    },
    green: {
      name: 'Verdant Sigil', action: 'Heal', verb: 'MEND',
      desc: 'Heal your wounds. 5+ restores you to full health.'
    },
    yellow: {
      name: 'Sun Charge', action: 'Charge', verb: 'CHARGE',
      desc: 'Charge your next red match. The strongest charge is kept until spent.'
    }
  };

  const RED_MULT = { 3: 1, 4: 1.5, 5: 2, 6: 2.5, 7: 3 };
  const BLUE_WARD = { 3: 0.3, 4: 0.5, 5: 0.8, 6: 1, 7: 1 };
  const GREEN_MULT = { 3: 1, 4: 1.5, 5: 2, 6: 2.5, 7: 3 };
  const YELLOW_CHARGE = { 3: 0.5, 4: 1, 5: 2, 6: 2.5, 7: 5 };

  const BASE_ATTACK = 15;
  const ATTACK_STEP = 30;
  const BASE_HP = 100;
  const HP_STEP = 50;
  const BASE_HEAL = 15;
  const XP_BASE = 100;
  const XP_GROWTH = 1.4;
  const COST_BASE = 45;
  const COST_GROWTH = 1.3;
  const ENEMY_GROWTH = 1.5;
  // Boss boons sit on top of the normal 50% rift growth. They are deliberately
  // chunky: a Rift Knight is a checkpoint, not just another recoloured enemy.
  const BOSS_HP_MULT = 1.35;
  const BOSS_ATK_MULT = 1.25;
  const BOSS_START_WARD = 0.3;
  const BOSS_START_CHARGE = 0.5;
  const AI_TIER_NAMES = { 1: 'Scout', 2: 'Tactician', 3: 'Mastermind' };
  // Fresh refill tiles usually steer away from completing a line; a small
  // random share is left alone so chains can still happen, just less often.
  const REFILL_AVOID_CHANCE = 0.82;

  const ENEMY_TEMPLATES = [
    {
      kind: 'slime', name: 'Gloom Slime', isBoss: false,
      flavor: 'It jiggles with ill intent.',
      prefixes: ['', 'Elder ', 'Abyssal ', 'Eternal ']
    },
    {
      kind: 'bat', name: 'Cinder Bat', isBoss: false,
      flavor: 'It hears every rune you touch.',
      prefixes: ['', 'Elder ', 'Abyssal ', 'Eternal ']
    },
    {
      kind: 'shroom', name: 'Hexcap', isBoss: false,
      flavor: 'Its spores spell certain doom.',
      prefixes: ['', 'Elder ', 'Abyssal ', 'Eternal ']
    },
    {
      kind: 'knight', name: 'Rift Knight', isBoss: true,
      flavor: 'Guardian of the broken gate.',
      prefixes: ['', 'Dread ', 'Eclipse ', 'Oblivion ']
    }
  ];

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

  function redBaseDamage(attack, n) {
    return Math.round(attack * RED_MULT[clampSize(n)]);
  }

  function redChargeBonus(baseDamage, charge) {
    return Math.round(baseDamage * Math.max(0, Number(charge) || 0));
  }

  function previewRed(attack, n, charge) {
    const size = clampSize(n);
    const base = redBaseDamage(attack, size);
    const bonus = redChargeBonus(base, charge);
    return {
      n: size, base, charge: Math.max(0, Number(charge) || 0), chargeBonus: bonus,
      normal: base + bonus, super: size >= 5
    };
  }

  function previewHeal(n, missingHp) {
    const size = clampSize(n);
    const missing = Math.max(0, Number(missingHp) || 0);
    if (size >= 5) return missing;
    return Math.min(missing, Math.round(BASE_HEAL * GREEN_MULT[size]));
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

  /**
   * A match is a maximal horizontal or vertical run of 3+ same-coloured tiles.
   * Runs sharing a tile merge into one cluster (an L, T or plus shape counts as
   * all of its unique tiles). A same-coloured tile that is not part of any run
   * is never pulled into a cluster just because it happens to sit next to one.
   */
  function findClusters(board, cols, rows) {
    const c = cols || COLS;
    const r = rows || ROWS;
    const runs = [];

    // Horizontal runs.
    for (let y = 0; y < r; y++) {
      let x = 0;
      while (x < c) {
        const color = board[y * c + x];
        let end = x + 1;
        while (end < c && board[y * c + end] === color) end++;
        if (color && end - x >= 3) {
          const cells = [];
          for (let k = x; k < end; k++) cells.push(y * c + k);
          runs.push({ color, direction: 'h', cells });
        }
        x = end;
      }
    }

    // Vertical runs.
    for (let x = 0; x < c; x++) {
      let y = 0;
      while (y < r) {
        const color = board[y * c + x];
        let end = y + 1;
        while (end < r && board[end * c + x] === color) end++;
        if (color && end - y >= 3) {
          const cells = [];
          for (let k = y; k < end; k++) cells.push(k * c + x);
          runs.push({ color, direction: 'v', cells });
        }
        y = end;
      }
    }

    if (!runs.length) return [];

    const parent = runs.map((_, i) => i);
    function find(a) {
      while (parent[a] !== a) {
        parent[a] = parent[parent[a]];
        a = parent[a];
      }
      return a;
    }
    function union(a, b) {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    }

    const firstRunAtCell = new Map();
    runs.forEach((run, ri) => {
      run.cells.forEach((cell) => {
        if (firstRunAtCell.has(cell)) union(ri, firstRunAtCell.get(cell));
        else firstRunAtCell.set(cell, ri);
      });
    });

    const groups = new Map();
    runs.forEach((run, ri) => {
      const key = find(ri);
      if (!groups.has(key)) groups.set(key, { color: run.color, cells: new Set(), runs: 0 });
      const g = groups.get(key);
      g.runs += 1;
      run.cells.forEach((cell) => g.cells.add(cell));
    });

    return Array.from(groups.values())
      .map((g) => {
        const cells = Array.from(g.cells).sort((a, b) => a - b);
        const rawSize = cells.length;
        const first = cells[0];
        return {
          color: g.color,
          cells,
          rawSize,
          n: clampSize(rawSize),
          runs: g.runs,
          row: rowOf(first, c),
          col: colOf(first, c)
        };
      })
      .sort((a, b) => a.cells[0] - b.cells[0]);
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

  function findAllMoves(board, cols, rows) {
    const c = cols || COLS, r = rows || ROWS;
    const out = [];
    for (const [a, b] of allSwaps(c, r)) {
      const next = swapped(board, a, b);
      const clusters = findClusters(next, c, r);
      if (clusters.length) out.push({ a, b, clusters });
    }
    return out;
  }

  function findPossibleMove(board, cols, rows) {
    const c = cols || COLS, r = rows || ROWS;
    for (const [a, b] of allSwaps(c, r)) {
      const next = swapped(board, a, b);
      if (findClusters(next, c, r).length) return { a, b };
    }
    return null;
  }

  function randomColor(rng) {
    return COLORS[Math.min(3, Math.floor(rng() * COLORS.length))];
  }

  /**
   * Build a settled board (no immediate matches) that has at least two valid
   * moves. Retries with fresh randomness if a dead board appears.
   */
  function makeBoard(rng, cols, rows) {
    const c = cols || COLS, r = rows || ROWS;
    const random = typeof rng === 'function' ? rng : makeRng(rng);
    const wantedMoves = Math.max(1, Math.floor((c * r) / 20));

    for (let attempt = 0; attempt < 600; attempt++) {
      const board = new Array(c * r);
      for (let y = 0; y < r; y++) {
        for (let x = 0; x < c; x++) {
          const i = y * c + x;
          let choices = COLORS.filter((color) => {
            if (x >= 2 && board[i - 1] === color && board[i - 2] === color) return false;
            if (y >= 2 && board[i - c] === color && board[i - 2 * c] === color) return false;
            return true;
          });
          if (!choices.length) choices = COLORS.slice();
          board[i] = choices[Math.floor(random() * choices.length)];
        }
      }
      if (findClusters(board, c, r).length) continue;

      let moves = 0;
      let hasLongMove = false;
      const demandLongMove = c === COLS && r === ROWS;
      for (const [a, b] of allSwaps(c, r)) {
        const clusters = findClusters(swapped(board, a, b), c, r);
        if (clusters.length) {
          moves++;
          if (clusters.some((cluster) => cluster.cells.length >= 4)) hasLongMove = true;
        }
      }
      // On the real 6×7 board, always offer at least one 4+ run so every turn
      // has a flashy, meaningful option — not just a wall of plain 3-matches.
      if (moves >= wantedMoves && (!demandLongMove || hasLongMove)) return board;
    }

    // Extremely unlikely fallback: return the last board if it is playable.
    // Callers can call makeBoard again if null ever appears.
    return null;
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

  function orderClusters(clusters) {
    return clusters.slice().sort((a, b) => {
      const ca = ORDER.indexOf(a.color), cb = ORDER.indexOf(b.color);
      if (ca !== cb) return ca - cb;
      return a.cells[0] - b.cells[0];
    });
  }

  function makeEnemy(stage, maxHp, attack) {
    const s = Math.max(1, Math.floor(Number(stage) || 1));
    const kind = (s - 1) % 4;
    const cycle = Math.floor((s - 1) / 4);
    const tpl = ENEMY_TEMPLATES[kind];
    const prefix = tpl.prefixes[Math.min(cycle, tpl.prefixes.length - 1)];
    const baseHp = Math.max(1, Math.round(Number(maxHp) || 100));
    const baseAtk = Math.max(1, Math.round(Number(attack) || 15));
    const hp = tpl.isBoss ? Math.max(1, Math.round(baseHp * BOSS_HP_MULT)) : baseHp;
    const atk = tpl.isBoss ? Math.max(1, Math.round(baseAtk * BOSS_ATK_MULT)) : baseAtk;
    return {
      kind: tpl.kind,
      name: prefix + tpl.name,
      title: tpl.name,
      flavor: tpl.flavor,
      isBoss: tpl.isBoss,
      maxHp: hp,
      hp,
      attack: atk
    };
  }

  /** A Rift Knight opens each boss fight with a pre-cast ward and charge. */
  function bossOpening(enemy) {
    return {
      ward: enemy && enemy.isBoss ? BOSS_START_WARD : 0,
      charge: enemy && enemy.isBoss ? BOSS_START_CHARGE : 0
    };
  }

  function applyBossOpening(state) {
    if (!state || !state.enemy || !state.enemy.isBoss) return false;
    const opening = bossOpening(state.enemy);
    state.enemyWard = Math.max(state.enemyWard || 0, opening.ward);
    state.enemyPending = Math.max(state.enemyPending || 0, opening.charge);
    return true;
  }

  function aiTierForStage(stage, isBoss) {
    const s = Math.max(1, Math.floor(Number(stage) || 1));
    let tier;
    if (isBoss) tier = 3;
    else if (s >= 4) tier = 3;
    else if (s >= 2) tier = 2;
    else tier = 1;
    return { tier, name: AI_TIER_NAMES[tier] };
  }

  function nextEnemyStats(enemy) {
    return {
      maxHp: Math.max(1, Math.round(enemy.maxHp * ENEMY_GROWTH)),
      attack: Math.max(1, Math.round(enemy.attack * ENEMY_GROWTH))
    };
  }

  function nextEnemy(enemy, stage) {
    const stats = nextEnemyStats(enemy);
    return makeEnemy(stage, stats.maxHp, stats.attack);
  }

  function createRunState(seed) {
    const rng = makeRng(seed);
    const board = makeBoard(rng);
    const player = { hp: BASE_HP, maxHp: BASE_HP, atkRank: 0, hpRank: 0, xp: 0 };
    return {
      version: 3,
      phase: 'idle',
      stage: 1,
      turn: 1,
      player,
      enemy: makeEnemy(1, 100, 10),
      board,
      pendingYellow: 0,
      shield: 0,
      enemyPending: 0,
      enemyWard: 0,
      lastReward: 0,
      logs: [],
      stats: { matches: 0, supers: 0, damage: 0, damageTaken: 0, healed: 0, blocked: 0, defeats: 0 },
      stageStart: makeStageCheckpoint({ stage: 1, player, enemy: makeEnemy(1, 100, 10) })
    };
  }

  function makeStageCheckpoint(state) {
    const player = Object.assign({}, state.player, { hp: state.player.maxHp });
    const enemy = Object.assign({}, state.enemy, { hp: state.enemy.maxHp });
    return JSON.parse(JSON.stringify({
      stage: state.stage, player, enemy, turn: 1
    }));
  }

  function ensureStats(state) {
    if (!state.stats || typeof state.stats !== 'object') state.stats = {};
    for (const key of ['matches', 'supers', 'damage', 'damageTaken', 'healed', 'blocked', 'defeats']) {
      if (!Number.isFinite(state.stats[key]) || state.stats[key] < 0) state.stats[key] = 0;
    }
    return state.stats;
  }

  /**
   * Resolve one match cluster against the mutable run state.
   *
   * actor = 'player' (default) or 'enemy'. Both duelists use exactly the same
   * colour rules and numbers; only their ATK / HP / charge / ward values differ.
   *
   * RED is the only direct attack. A defender's ward reduces BOTH parts of the
   * incoming red match (normal hit and any 5+ SUPER) and is then spent. A ward
   * waits until a red match actually hits, so it can carry across puzzle turns.
   */
  function applyCluster(state, cluster, actor) {
    const attacker = actor === 'enemy' ? 'enemy' : 'player';
    const fromEnemy = attacker === 'enemy';
    const color = cluster.color;
    const n = clampSize(cluster.n != null ? cluster.n : (cluster.cells ? cluster.cells.length : 3));
    const stats = ensureStats(state);
    stats.matches += 1;

    if (color === 'yellow') {
      const field = fromEnemy ? 'enemyPending' : 'pendingYellow';
      const charge = YELLOW_CHARGE[n];
      const previous = state[field] || 0;
      state[field] = Math.max(previous, charge);
      return {
        type: 'yellow', color, actor: attacker, n, cells: cluster.cells, charge,
        previous, pending: state[field], upgraded: state[field] > previous
      };
    }

    if (color === 'red') {
      const source = fromEnemy ? state.enemy : state.player;
      const target = fromEnemy ? state.player : state.enemy;
      const attackStat = fromEnemy ? state.enemy.attack : attackForRank(state.player.atkRank || 0);
      const chargeField = fromEnemy ? 'enemyPending' : 'pendingYellow';
      const wardField = fromEnemy ? 'shield' : 'enemyWard';
      const base = redBaseDamage(attackStat, n);
      const charge = state[chargeField] || 0;
      const chargeBonus = redChargeBonus(base, charge);
      const rawNormal = base + chargeBonus;
      const ward = Math.max(0, Math.min(1, state[wardField] || 0));
      const before = target.hp;

      // First the boosted hit lands (reduced by the defender's ward)...
      const normalDamage = Math.min(before, Math.round(rawNormal * (1 - ward)));
      const afterNormal = before - normalDamage;
      let superRaw = 0;
      let superDamage = 0;
      // ...then a 5+ run takes half of whatever HP remains, also warded.
      if (n >= 5 && afterNormal > 0) {
        superRaw = Math.min(afterNormal, Math.ceil(afterNormal * 0.5));
        superDamage = Math.min(afterNormal, Math.round(superRaw * (1 - ward)));
      }
      const totalDamage = normalDamage + superDamage;
      target.hp = afterNormal - superDamage;
      state[chargeField] = 0;
      const wardUsed = ward > 0;
      if (wardUsed) state[wardField] = 0;

      const prevented = Math.max(0, Math.min(before, rawNormal) - normalDamage) + Math.max(0, superRaw - superDamage);
      if (fromEnemy) stats.damageTaken += totalDamage;
      else stats.damage += totalDamage;
      stats.blocked += prevented;
      if (n >= 5) stats.supers += 1;

      return {
        type: 'red', color, actor: attacker, n, cells: cluster.cells,
        attackStat, base, charge, chargeBonus, rawNormal, normalRaw: rawNormal,
        normalDamage, ward, wardUsed, prevented, superRaw, superDamage, totalDamage,
        hpBefore: before, hpAfter: target.hp, killed: target.hp <= 0,
        sourceId: source === state.enemy ? 'enemy' : 'player'
      };
    }

    if (color === 'green') {
      const target = fromEnemy ? state.enemy : state.player;
      const before = target.hp;
      let amount;
      if (n >= 5) amount = target.maxHp - target.hp;
      else amount = Math.min(target.maxHp - target.hp, Math.round(BASE_HEAL * GREEN_MULT[n]));
      amount = Math.max(0, amount);
      target.hp = Math.min(target.maxHp, target.hp + amount);
      stats.healed += amount;
      return {
        type: 'green', color, actor: attacker, n, cells: cluster.cells,
        amount, hpBefore: before, hpAfter: target.hp, full: n >= 5
      };
    }

    if (color === 'blue') {
      const field = fromEnemy ? 'enemyWard' : 'shield';
      const ward = BLUE_WARD[n];
      const previous = state[field] || 0;
      state[field] = Math.max(previous, ward);
      return {
        type: 'blue', color, actor: attacker, n, cells: cluster.cells, ward,
        previous, shield: state[field], improved: state[field] > previous
      };
    }

    return { type: 'none', color, actor: attacker, n };
  }

  /**
   * Pick the monster's puzzle swap. It sees exactly what the player sees:
   * the shared board, its own charge/ward, the player's HP/ward/charge and both
   * base attacks. It scores each legal swap by resolving that wave on a clone,
   * then takes the best one. Cascades are random, so only the immediate wave
   * is promised by this heuristic.
   */
  function cloneCombat(state) {
    return {
      player: Object.assign({}, state.player),
      enemy: Object.assign({}, state.enemy),
      pendingYellow: state.pendingYellow || 0,
      shield: state.shield || 0,
      enemyPending: state.enemyPending || 0,
      enemyWard: state.enemyWard || 0,
      stats: { matches: 0, supers: 0, damage: 0, damageTaken: 0, healed: 0, blocked: 0, defeats: 0 }
    };
  }

  function evaluateEnemyClusters(state, clusters, options) {
    options = options || {};
    const sim = cloneCombat(state);
    const startPlayer = sim.player.hp;
    const startEnemy = sim.enemy.hp;
    const startCharge = sim.enemyPending;
    const startWard = sim.enemyWard;
    let lethal = false;
    for (const cluster of orderClusters(clusters)) {
      applyCluster(sim, cluster, 'enemy');
      if (sim.player.hp <= 0) { lethal = true; break; }
    }
    const damage = startPlayer - sim.player.hp;
    const healed = sim.enemy.hp - startEnemy;
    const chargeGain = sim.enemyPending - startCharge;
    const wardGain = sim.enemyWard - startWard;
    const playerAtk = attackForRank(sim.player.atkRank || 0);
    const threat = Number.isFinite(options.threat)
      ? Math.max(0, options.threat)
      : playerAtk * (sim.pendingYellow > 0 ? 2.0 : 1.25);
    const hurt = sim.enemy.hp < sim.enemy.maxHp * 0.5;
    const low = sim.enemy.hp < sim.enemy.maxHp * 0.3;

    let score = damage * 3.2;
    score += healed * (hurt ? 3.7 : 2.4);
    score += chargeGain * Math.max(15, sim.enemy.attack) * 2.2;
    score += wardGain * threat * (low ? 3.4 : 2.1);
    if (lethal) score += 100000;
    if (!lethal && sim.player.hp <= Math.max(1, sim.enemy.attack * 1.5)) score += 55;
    return { score, lethal, damage, healed, chargeGain, wardGain, playerHpAfter: sim.player.hp, enemyHpAfter: sim.enemy.hp };
  }

  /**
   * The strongest immediate red threat the player's current board can produce
   * against this exact state (already accounting for the monster's ward).
   * Mastermind AI uses this to judge whether a ward, heal, or kill actually
   * prevents the player's best reply.
   */
  function playerBestAttack(state) {
    if (!isValidBoard(state.board)) return { damage: 0, lethal: false, score: -Infinity };
    let damage = 0, score = -Infinity, lethal = false;
    for (const move of findAllMoves(state.board)) {
      const ev = evaluatePlayerClusters(state, move.clusters);
      if (ev.damage > damage) damage = ev.damage;
      if (ev.score > score) score = ev.score;
      if (ev.lethal) lethal = true;
    }
    return { damage, lethal, score };
  }

  /** The same one-wave evaluation, from the player's side. Used by the hint. */
  function evaluatePlayerClusters(state, clusters) {
    const sim = cloneCombat(state);
    const startPlayer = sim.player.hp;
    const startEnemy = sim.enemy.hp;
    const startCharge = sim.pendingYellow;
    const startWard = sim.shield;
    let lethal = false;
    for (const cluster of orderClusters(clusters)) {
      applyCluster(sim, cluster, 'player');
      if (sim.enemy.hp <= 0) { lethal = true; break; }
    }
    const damage = startEnemy - sim.enemy.hp;
    const healed = sim.player.hp - startPlayer;
    const chargeGain = sim.pendingYellow - startCharge;
    const wardGain = sim.shield - startWard;
    const playerAtk = attackForRank(sim.player.atkRank || 0);
    const threat = sim.enemy.attack * (sim.enemyPending > 0 ? 2.0 : 1.25);
    const hurt = sim.player.hp < sim.player.maxHp * 0.5;
    const low = sim.player.hp < sim.player.maxHp * 0.3;
    let score = damage * 3.2;
    score += healed * (hurt ? 3.7 : 2.4);
    score += chargeGain * Math.max(15, playerAtk) * 2.2;
    score += wardGain * threat * (low ? 3.4 : 2.1);
    if (lethal) score += 100000;
    if (!lethal && sim.enemy.hp <= Math.max(1, playerAtk * 1.5)) score += 55;
    return { score, lethal, damage, healed, chargeGain, wardGain, playerHpAfter: sim.player.hp, enemyHpAfter: sim.enemy.hp };
  }

  /**
   * A readable priority list for the player's tactical hint (and parity with
   * the monster's brain): finish a kill, heal when badly hurt, attack when a
   * red line exists, otherwise take the best charging/warding/healing line.
   */
  function choosePlayerMove(state) {
    if (!isValidBoard(state.board)) return null;
    const moves = findAllMoves(state.board);
    if (!moves.length) return null;
    const candidates = moves.map((move) => {
      const evaluation = evaluatePlayerClusters(state, move.clusters);
      return {
        a: move.a, b: move.b, clusters: move.clusters, score: evaluation.score, evaluation,
        tie: move.clusters.reduce((sum, c) => sum + c.cells.length * (c.color === 'red' ? 10 : 1), 0)
      };
    });
    function pick(list, key) {
      let best = null, bestValue = -Infinity;
      for (const move of list) {
        const value = key(move);
        if (value > bestValue + 1e-9 || (Math.abs(value - bestValue) <= 1e-9 && best && move.tie > best.tie)) {
          best = move;
          bestValue = value;
        }
      }
      return best;
    }
    const hasColor = (move, color) => move.clusters.some((c) => c.color === color);
    const lethal = candidates.filter((m) => m.evaluation.lethal);
    if (lethal.length) return pick(lethal, (m) => m.evaluation.damage);
    const badlyHurt = state.player.hp < state.player.maxHp * 0.45;
    const heals = candidates.filter((m) => hasColor(m, 'green') && m.evaluation.healed >= 10);
    if (badlyHurt && heals.length) return pick(heals, (m) => m.evaluation.healed);
    const attacks = candidates.filter((m) => hasColor(m, 'red') && m.evaluation.damage > 0);
    if (attacks.length) return pick(attacks, (m) => m.evaluation.damage);
    if (state.player.hp < state.player.maxHp * 0.75 && heals.length) return pick(heals, (m) => m.evaluation.healed);
    const fallback = candidates.filter((m) => !hasColor(m, 'red') || m.evaluation.damage <= 0);
    return pick(fallback.length ? fallback : candidates, (m) => m.score);
  }

  function chooseEnemyMove(state, board, tierOverride) {
    const b = board || state.board;
    if (!isValidBoard(b)) return null;
    const moves = findAllMoves(b);
    if (!moves.length) return null;

    const info = aiTierForStage(state.stage, state.enemy && state.enemy.isBoss);
    const tier = tierOverride == null ? info.tier : Math.max(1, Math.min(3, Math.floor(Number(tierOverride)) || 1));
    const candidates = moves.map((move) => {
      const evaluation = evaluateEnemyClusters(state, move.clusters);
      return {
        a: move.a, b: move.b, clusters: move.clusters,
        score: evaluation.score, evaluation,
        tie: move.clusters.reduce((sum, c) => sum + c.cells.length * (c.color === 'red' ? 10 : 1), 0)
      };
    });
    function pick(list, key) {
      let best = null, bestValue = -Infinity;
      for (const move of list) {
        const value = key(move);
        if (value > bestValue + 1e-9 ||
            (Math.abs(value - bestValue) <= 1e-9 && best && move.tie > best.tie)) {
          best = move;
          bestValue = value;
        }
      }
      return best;
    }
    const hasColor = (move, color) => move.clusters.some((c) => c.color === color);

    if (tier === 1) {
      // RIFT 1 SCOUT — the readable priority brain from the first release.
      // Lethal red, heal when badly hurt, red attack, otherwise the best
      // charging / warding / healing fallback.
      const lethal = candidates.filter((m) => m.evaluation.lethal);
      if (lethal.length) return Object.assign(pick(lethal, (m) => m.evaluation.damage), { tier });
      const badlyHurt = state.enemy.hp < state.enemy.maxHp * 0.45;
      const heals = candidates.filter((m) => hasColor(m, 'green') && m.evaluation.healed >= 10);
      if (badlyHurt && heals.length) return Object.assign(pick(heals, (m) => m.evaluation.healed), { tier });
      const attacks = candidates.filter((m) => hasColor(m, 'red') && m.evaluation.damage > 0);
      if (attacks.length) return Object.assign(pick(attacks, (m) => m.evaluation.damage), { tier });
      if (state.enemy.hp < state.enemy.maxHp * 0.75 && heals.length) {
        return Object.assign(pick(heals, (m) => m.evaluation.healed), { tier });
      }
      const fallback = candidates.filter((m) => !hasColor(m, 'red') || m.evaluation.damage <= 0);
      return Object.assign(pick(fallback.length ? fallback : candidates, (m) => m.score), { tier });
    }

    if (tier === 2) {
      // TACTICIAN — full evaluation instead of a fixed priority list. Ward and
      // heal values are priced against the player's actual strongest available
      // red line, not a rough guess.
      const threat = playerBestAttack(state);
      const scored = candidates.map((c) => {
        const evaluation = evaluateEnemyClusters(state, c.clusters, { threat: threat.damage });
        return { a: c.a, b: c.b, clusters: c.clusters, tie: c.tie, score: evaluation.score, evaluation };
      });
      return Object.assign(pick(scored, (c) => c.evaluation.score), { tier });
    }

    // MASTERMIND — two-ply lookahead on the shared board. After each candidate
    // enemy swap, it previews the clear/drop (using a deterministic copy of
    // the refill rules), then asks: "what is the player's best immediate reply
    // from the board they will actually inherit?" It discounts its own gain by
    // that reply and heavily avoids handing over an immediate kill.
    let best = null, bestValue = -Infinity;
    for (const c of candidates) {
      const after = cloneCombat(state);
      let killedPlayer = false;
      for (const cluster of orderClusters(c.clusters)) {
        applyCluster(after, cluster, 'enemy');
        if (after.player.hp <= 0) { killedPlayer = true; break; }
      }
      let value = c.evaluation.score;
      if (!killedPlayer) {
        const previewSeed = ((((state.turn || 1) * 2654435761) ^
          ((state.stage || 1) * 40503) ^
          ((c.a + 1) * 73856093) ^
          ((c.b + 1) * 19349663)) >>> 0);
        const previewRng = makeRng(previewSeed);
        const swappedBoard = swapped(state.board, c.a, c.b);
        const cleared = new Set();
        c.clusters.forEach((cluster) => cluster.cells.forEach((i) => cleared.add(i)));
        let previewBoard = swappedBoard;
        let previewClear = cleared;
        for (let pass = 0; pass < 8; pass++) {
          const collapsed = collapseBoard(previewBoard, previewClear, previewRng);
          previewBoard = collapsed.board;
          const nextClusters = findClusters(previewBoard);
          if (!nextClusters.length) break;
          previewClear = new Set();
          nextClusters.forEach((cluster) => cluster.cells.forEach((i) => previewClear.add(i)));
        }
        after.board = previewBoard;
        const replyMoves = findAllMoves(after.board);
        if (replyMoves.length) {
        let replyBest = -Infinity, replyLethal = false;
        for (const reply of replyMoves) {
          const pe = evaluatePlayerClusters(after, reply.clusters);
          if (pe.score > replyBest) replyBest = pe.score;
          if (pe.lethal) replyLethal = true;
        }
        if (Number.isFinite(replyBest)) value -= replyBest * 0.62;
        if (replyLethal) value -= 250000;
        }
      }
      if (value > bestValue + 1e-9 ||
          (Math.abs(value - bestValue) <= 1e-9 && best && c.tie > best.tie)) {
        best = c;
        bestValue = value;
      }
    }
    if (!best) return null;
    return {
      a: best.a, b: best.b, clusters: best.clusters, evaluation: best.evaluation,
      score: bestValue, tie: best.tie, tier
    };
  }

  /** Buy one training rank if the player can afford it. Mutates state.player. */
  function buyUpgrade(state, type) {
    const p = state.player;
    if (type !== 'atk' && type !== 'hp') return { ok: false, reason: 'unknown' };
    const rank = type === 'atk' ? (p.atkRank || 0) : (p.hpRank || 0);
    const cost = upgradeCost(rank);
    if (p.xp < cost) return { ok: false, reason: 'xp', cost };
    p.xp -= cost;
    if (type === 'atk') {
      p.atkRank = rank + 1;
    } else {
      p.hpRank = rank + 1;
      const newMax = maxHpForRank(p.hpRank);
      const gained = newMax - p.maxHp;
      p.maxHp = newMax;
      p.hp = Math.min(newMax, p.hp + gained);
    }
    return { ok: true, type, cost, rank: rank + 1, attack: attackForRank(p.atkRank), maxHp: p.maxHp };
  }

  function isValidBoard(board) {
    return Array.isArray(board) && board.length === SIZE &&
      board.every((c) => COLORS.indexOf(c) !== -1);
  }

  function isValidState(s) {
    if (!s || typeof s !== 'object' || (s.version !== 1 && s.version !== 2 && s.version !== 3)) return false;
    if (!Number.isFinite(s.stage) || s.stage < 1) return false;
    if (!isValidBoard(s.board)) return false;
    if (!s.player || !s.enemy) return false;
    for (const key of ['hp', 'maxHp', 'atkRank', 'hpRank', 'xp']) {
      if (!Number.isFinite(s.player[key]) || s.player[key] < 0) return false;
    }
    for (const key of ['hp', 'maxHp', 'attack']) {
      if (!Number.isFinite(s.enemy[key]) || s.enemy[key] < 0) return false;
    }
    if (typeof s.enemy.name !== 'string' || !s.enemy.name ||
        !ENEMY_TEMPLATES.some((tpl) => tpl.kind === s.enemy.kind)) return false;
    if (s.player.maxHp < 1 || s.player.hp > s.player.maxHp || s.enemy.maxHp < 1 || s.enemy.hp > s.enemy.maxHp) return false;
    if (['idle', 'training', 'defeat'].indexOf(s.phase) === -1) return false;
    if (!Number.isFinite(s.pendingYellow) || s.pendingYellow < 0) return false;
    if (!Number.isFinite(s.shield) || s.shield < 0) return false;
    if (!Number.isFinite(s.turn) || s.turn < 1) s.turn = 1;
    if (!Number.isFinite(s.lastReward) || s.lastReward < 0) s.lastReward = 0;
    ensureStats(s);
    if (!Array.isArray(s.logs)) s.logs = [];

    // v1 predates the monster's charge/ward reserves; give it empty ones.
    // v1 and v2 predate the one-grid rules; drop the old second board and
    // continue on the shared board. No board contents are rewritten.
    if (s.version === 1) {
      if (!Number.isFinite(s.enemyPending) || s.enemyPending < 0) s.enemyPending = 0;
      if (!Number.isFinite(s.enemyWard) || s.enemyWard < 0) s.enemyWard = 0;
    }
    s.version = 3;
    if ('enemyBoard' in s) delete s.enemyBoard;
    if (!Number.isFinite(s.enemyPending) || s.enemyPending < 0) return false;
    if (!Number.isFinite(s.enemyWard) || s.enemyWard < 0) return false;

    const cp = s.stageStart;
    const cpOk = cp && typeof cp === 'object' && cp.player && cp.enemy &&
      Number.isFinite(cp.stage) && cp.stage >= 1 &&
      Number.isFinite(cp.player.maxHp) && cp.player.maxHp >= 1 &&
      Number.isFinite(cp.enemy.maxHp) && cp.enemy.maxHp >= 1 &&
      Number.isFinite(cp.enemy.attack) && cp.enemy.attack >= 0 &&
      typeof cp.enemy.name === 'string' && ENEMY_TEMPLATES.some((tpl) => tpl.kind === cp.enemy.kind);
    if (!cpOk) s.stageStart = makeStageCheckpoint(s);
    return true;
  }

  return {
    COLS, ROWS, SIZE, COLORS, ORDER, SCALES, COLOR_META,
    RED_MULT, BLUE_WARD, GREEN_MULT, YELLOW_CHARGE,
    BASE_ATTACK, ATTACK_STEP, BASE_HP, HP_STEP, BASE_HEAL,
    XP_BASE, XP_GROWTH, COST_BASE, COST_GROWTH, ENEMY_GROWTH,
    BOSS_HP_MULT, BOSS_ATK_MULT, BOSS_START_WARD, BOSS_START_CHARGE, AI_TIER_NAMES,
    REFILL_AVOID_CHANCE,
    ENEMY_TEMPLATES,
    clampSize, attackForRank, maxHpForRank, upgradeCost, rewardForStage,
    redBaseDamage, redChargeBonus, previewRed, previewHeal,
    makeRng, rowOf, colOf, areAdjacent, findClusters, cloneBoard, swapped,
    allSwaps, findAllMoves, findPossibleMove, makeBoard, collapseBoard,
    orderClusters, makeEnemy, nextEnemyStats, nextEnemy,
    bossOpening, applyBossOpening, aiTierForStage, playerBestAttack,
    createRunState, makeStageCheckpoint, applyCluster, buyUpgrade,
    chooseEnemyMove, choosePlayerMove, evaluateEnemyClusters, evaluatePlayerClusters,
    isValidBoard, isValidState
  };
});
