/* CHROMA CLASH — presentation, input and run management. */
(function () {
  'use strict';

  const E = window.ChromaEngine;
  const P = window.ChromaSprites;
  const CS = window.ChromaSound;
  const TUT = window.ChromaTutorial;

  const COLS = E.COLS, ROWS = E.ROWS, N = E.SIZE;
  const SAVE_KEY = 'chroma-clash-save-v1';
  const BEST_KEY = 'chroma-clash-best-v1';
  const SOUND_KEY = 'chroma-clash-sound-v1';
  const TIMER_KEY = 'chroma-clash-timer-v1';
  const TUTORIAL_KEY = 'chroma-clash-tutorial-v1';
  const TIPS_KEY = 'chroma-clash-tips-v1';
  const LEGACY_KEY = 'chroma-clash-legacy-v1';
  const REWARDS_KEY = 'chroma-clash-rewards-v1';
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // Every pause between steps of a turn goes through here, so this sets the pace.
  const PACE = 0.75;
  const T = (ms) => (REDUCED ? Math.max(25, Math.round(ms * 0.3)) : Math.round(ms * PACE));
  const pad = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, '0');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const COLOR_PARTICLE = {
    fire: ['#ff4165', '#ff8b94', '#ffd5bc', '#ffffff'],
    water: ['#2ca9ff', '#8ce5ff', '#e6fbff', '#ffffff'],
    lightning: ['#ffd348', '#fff18a', '#fffbe3', '#ffae2e'],
    bronze: ['#d98746', '#f0b57e', '#ffe3c2', '#8a4c20'],
    ward: ['#c9d4e6', '#eef3fb', '#ffffff', '#8f9cb5'],
    power: ['#a06bff', '#cfaeff', '#f6edff', '#ffffff'],
    heal: ['#45e187', '#9df8b5', '#eaffd8', '#ffffff']
  };
  const COLOR_SOUND = {
    fire: 'red', water: 'blue', lightning: 'yellow', bronze: 'enemyAttack',
    ward: 'ward', power: 'charge', heal: 'green'
  };
  const MAX_FIT_CELL = 60;
  const MIN_FIT_CELL = 27; // below this a rune is too small to tap; let the page scroll instead
  const MODAL_KEYS = ['trainingModal', 'defeatModal', 'rulesModal', 'confirmModal', 'collectionModal', 'gateModal', 'pathModal'];
  /** Each tip waits for the thing it is about to be unlocked. */
  const DEFEAT_TIPS = [
    ['', 'Look for runes of the same colour touching your line. They go too, and make the hit stronger.'],
    ['', 'Save a power boost for a big match. It is spent on your very next attack.'],
    ['', 'A ward blocks part of the next hit. Raise one before the monster strikes.'],
    ['', 'Train attack first if fights drag on, and vitality if you fall too soon.'],
    ['', 'Bronze destroys a ward and ignores it. Keep one ready for shielded monsters.'],
    ['lines', 'Match 4 in a line to leave a block. It matches with any colour and adds its own: a heal block makes two fires heal you.'],
    ['bomb', 'Match 5 in a line, an L or a T to leave a bomb, then match it next to a lot of attack runes.'],
    ['insight', 'The monster shows the colour it wants next. Take those runes first and its plan falls apart.'],
    ['insight', 'Before a big hit, check what the monster is weak to.'],
    ['path', 'Your hero power costs no turn. Clear runes of its colour to have it ready sooner.'],
    ['', 'Stuck? Fight an old rift again for XP. Losing there costs nothing.'],
    ['skills', 'Clear runes of the colour the monster\'s skill charges on. Each one takes charge off it.'],
    ['shop', 'A potion costs no turn. Drink it before you are in danger, not after.'],
    ['', 'Land you have just taken is locked to the monster for a turn. Take the tiles it needs.'],
    ['', 'Your land is ammunition. Erupt with ' + E.ERUPT_MIN + ' tiles, or wait for a bigger blast.'],
    ['insight', 'If the monster is about to erupt, match on its land to bring it below ' + E.ERUPT_MIN + ' tiles.'],
    ['effects', 'Frost the monster with ice, then strike with lightning for double damage.'],
    ['effects', 'Matching 5 attack runes always lands the burn, chill or stun.']
  ];

  let state = null;
  let bestStage = 0;
  /** The furthest rift beaten before the unlocks moved. Nothing unlocked by then is taken away. */
  let legacy = 0;
  let rewards = []; // the paths that have earned their perk
  let sound = null;
  let locked = true;
  let selected = null;
  let hintTimer = null;
  let hintCells = [];
  let dragState = null;
  let titleMode = true;
  let activeModal = null;
  let modalReturnFocus = null;
  let rulesOnboarding = false;
  let confirmCallback = null;
  let confirmCancel = null;
  let calloutTimer = null;
  let toastTimer = null;
  let fx = null;
  let fitTimer = null;
  let timerOn = true;
  let clock = null;
  /** During the practice fight: { step, run: the real run, thenRun, quit }. */
  let tutorial = null;

  const ui = { focusIndex: 0 };
  const dom = {};

  // ---------------------------------------------------------------------------
  // Boot + small utilities
  // ---------------------------------------------------------------------------
  function camel(id) {
    return id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  }

  function cacheDom() {
    const ids = [
      'star-canvas', 'fx-canvas', 'title-screen', 'title-stars', 'title-hero', 'title-enemy',
      'title-runes', 'title-primary', 'title-primary-label', 'title-rules', 'title-new', 'title-best',
      'title-sound', 'title-tutorial', 'coach', 'coach-step', 'coach-text', 'coach-skip', 'confirm-eyebrow',
      'app', 'brand-mark', 'top-stage', 'top-best', 'btn-rules', 'btn-sound', 'btn-new',
      'sound-label', 'sound-label-short', 'enemy-panel', 'enemy-eyebrow', 'enemy-name', 'boss-chip',
      'ai-chip', 'boss-boons', 'enemy-turn-flag', 'enemy-turn-flag-text',
      'enemy-flavor', 'enemy-portrait', 'enemy-sprite', 'enemy-hp-text', 'enemy-hp-track',
      'enemy-hp-fill', 'enemy-stat-attack', 'enemy-stat-charge', 'enemy-stat-ward',
      'combat-log',
      'turn-bar', 'turn-title', 'turn-sub', 'chain-meter', 'board-frame', 'board', 'player-panel',
      'player-sprite', 'level-chip', 'player-hp-text', 'player-hp-track', 'player-hp-fill',
      'stat-attack', 'stat-xp', 'stat-charge', 'stat-ward', 'codex-rows', 'fx-layer', 'callout', 'flash-layer',
      'modal-layer', 'title-note', 'enemy-intent', 'enemy-affinity', 'enemy-conditions', 'player-conditions',
      'land-bar', 'land-you', 'land-foe', 'land-fill-you', 'land-fill-foe', 'erupt-btn', 'erupt-fill', 'erupt-label',
      'turn-clock', 'turn-clock-bar', 'timer-toggle', 'upgrade-time', 'upgrade-time-icon', 'upgrade-time-desc', 'upgrade-time-rank', 'upgrade-time-cost',
      'pouch', 'enemy-skill', 'title-journey', 'training-journey', 'training-reward', 'defeat-journey', 'defeat-foe', 'gate-reward', 'training-skills', 'training-shop', 'defeat-shop', 'next-skill-chip',
      'player-perks', 'training-perks', 'defeat-perks',
      'training-modal', 'training-eyebrow', 'training-sub', 'training-xp',
      'training-atk', 'training-hp', 'training-fallen', 'upgrade-atk', 'upgrade-hp',
      'upgrade-atk-icon', 'upgrade-hp-icon', 'upgrade-atk-desc', 'upgrade-hp-desc',
      'upgrade-atk-rank', 'upgrade-hp-rank', 'upgrade-atk-cost', 'upgrade-hp-cost',
      'next-rift', 'next-enemy-name', 'next-enemy-hp', 'next-enemy-atk', 'next-enemy-sprite',
      'next-growth-chip', 'next-ai-chip', 'next-boss-note',
      'next-rift-btn', 'defeat-modal', 'defeat-eyebrow', 'defeat-art', 'defeat-stage',
      'defeat-best', 'defeat-fallen', 'defeat-tip-text', 'retry-btn', 'defeat-new-btn',
      'training-unlock', 'collection-btn', 'title-collection', 'collection-modal', 'collection-body', 'collection-close', 'collection-cta', 'path-modal', 'path-body', 'path-close', 'path-cta', 'training-path', 'defeat-path', 'training-train', 'defeat-train', 'train-block', 'train-heading', 'training-replay', 'defeat-replay', 'gate-modal', 'gate-hero', 'gate-btn',
      'rules-modal', 'rules-close', 'rules-eyebrow', 'rules-title', 'rules-body', 'rules-cta',
      'confirm-modal', 'confirm-title', 'confirm-body', 'confirm-cancel', 'confirm-ok', 'toast', 'tile-card'
    ];
    ids.forEach((id) => { dom[camel(id)] = document.getElementById(id); });
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function lsGet(key) {
    try { return window.localStorage.getItem(key); } catch (err) { return null; }
  }
  function lsSet(key, value) {
    try { window.localStorage.setItem(key, String(value)); return true; } catch (err) { return false; }
  }

  /** The furthest rift ever beaten. Best rift counts the one you are standing at. */
  const everBeaten = () => Math.max(bestStage - 1, 0);
  /** Has this player unlocked it, in this run or an earlier one? */
  const known = (id) => !id || E.has(state || { beaten: everBeaten(), legacy }, id);

  /** Mark what is still to come. The page hides everything with a matching data-needs. */
  function applyUnlocks() {
    for (const id of E.UNLOCKS.map((u) => u.id).concat('insight')) document.body.classList.toggle('no-' + id, !known(id));
  }

  /** True when the last save came from an earlier version and cannot continue. */
  let oldRunEnded = false;

  function loadSavedState() {
    const raw = lsGet(SAVE_KEY);
    if (!raw) return null;
    try {
      const parsed = E.upgradeSave(JSON.parse(raw));
      if (!E.isValidState(parsed)) {
        if (parsed && parsed.version < 4) {
          oldRunEnded = true;
          if (Number.isInteger(parsed.stage)) bestStage = Math.max(bestStage, parsed.stage);
        }
        return null;
      }
      parsed.logs = parsed.logs
        .filter((entry) => entry && typeof entry.text === 'string' && entry.text.length < 260)
        .slice(-14)
        .map((entry) => ({ type: String(entry.type || 'system'), text: entry.text }));
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function saveState() {
    if (!state || tutorial) return;
    if (['idle', 'training', 'defeat'].indexOf(state.phase) === -1) return;
    lsSet(SAVE_KEY, JSON.stringify(state));
    lsSet(BEST_KEY, String(bestStage));
  }

  function loadBest() {
    const n = parseInt(lsGet(BEST_KEY), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function loadRewards() {
    try {
      const list = JSON.parse(lsGet(REWARDS_KEY));
      return Array.isArray(list) ? Object.keys(E.PATHS).filter((id) => list.includes(id)) : [];
    } catch (err) { return []; }
  }

  /** What a run has earned outlives it. Another tab may have stored more since this one opened. */
  function keepRewards() {
    const stored = loadRewards();
    rewards = Object.keys(E.PATHS).filter((id) => stored.includes(id) || rewards.includes(id) || (state && state.rewards.includes(id)));
    for (const run of [state, state && state.replay && state.replay.back]) if (run) run.rewards = rewards.slice();
    lsSet(REWARDS_KEY, JSON.stringify(rewards));
  }

  function setBest(stage) {
    const n = Math.max(1, Number(stage) || 1);
    if (n > bestStage) {
      bestStage = n;
      lsSet(BEST_KEY, String(bestStage));
    }
    updateBestDisplays();
  }

  function updateBestDisplays() {
    if (dom.topBest) dom.topBest.textContent = pad(bestStage);
    if (dom.titleBest) dom.titleBest.innerHTML = 'BEST RIFT <span>' + pad(bestStage) + '</span>';
  }

  function playSfx(name) {
    if (!sound) return;
    try { sound.play(name); } catch (err) { /* audio must never break play */ }
  }

  function startAudio() {
    if (!sound) return;
    try {
      sound.resume();
      if (sound.enabled) sound.startMusic();
    } catch (err) { /* ignored */ }
  }

  /**
   * Phones have no room for the long reference Codex, and the HUD grows on
   * boss fights. Fit the rune cells to the viewport height so the whole duel
   * (both stat cards, turn bar, board and hint) lands in one phone screen.
   */
  function fitMobileBoard() {
    const root = document.documentElement;
    if (window.innerWidth > 940) {
      root.style.removeProperty('--cell-fit');
      return;
    }
    // Measured against the page's own size: on iOS, window.innerHeight shrinks as soon as the page is zoomed a little.
    const width = root.clientWidth, height = root.clientHeight;
    const grid = $('.game-grid'), below = parseFloat(window.getComputedStyle(grid).paddingBottom);
    const now = tileAt(0) ? tileAt(0).offsetWidth : 0;
    // Everything but the runes: bars, panels, buttons and gaps.
    const rest = $('.action-row').getBoundingClientRect().bottom - dom.app.getBoundingClientRect().top + below - now * ROWS;
    if (!now) return;
    const cell = Math.min(MAX_FIT_CELL, Math.floor((width - 56) / COLS), Math.floor((height - rest) / ROWS));
    root.style.setProperty('--cell-fit', Math.max(MIN_FIT_CELL, cell) + 'px');
  }

  // ---------------------------------------------------------------------------
  // FX: a starfield canvas, a particle canvas, and crisp DOM effects
  // ---------------------------------------------------------------------------
  // rise and drift are in screens per second.
  const WEATHER = {
    gloom: { colors: ['#94f58e', '#d8ff9a', '#ff8adb'], rise: 0.022, drift: 0.006, sway: 0.03, size: 2 },
    frost: { colors: ['#ffffff', '#c9f6ff', '#8fe3ff'], rise: -0.07, drift: 0.02, sway: 0.02, size: 2 },
    ember: { colors: ['#ff7a2f', '#ffd05a', '#ff4165'], rise: 0.11, drift: 0.012, sway: 0.012, size: 1 },
    void: { colors: ['#e05fd0', '#37e8d8', '#a57bff'], rise: 0.008, drift: -0.03, sway: 0.01, size: 3 }
  };

  // How the pieces of a broken rune are drawn, around their own centre.
  const SHAPES = {
    shard: (ctx, size, turn) => { ctx.rotate(turn); ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * 0.55, size * 0.7); ctx.lineTo(-size * 0.45, size * 0.5); ctx.fill(); },
    chunk: (ctx, size, turn) => { ctx.rotate(turn); ctx.fillRect(-size / 2, -size / 2, size, size); },
    plate: (ctx, size, turn) => { ctx.rotate(turn); ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6); },
    plus: (ctx, size) => { ctx.fillRect(-size / 2, -size / 6, size, size / 3); ctx.fillRect(-size / 6, -size / 2, size / 3, size); },
    orb: (ctx, size) => { ctx.fillRect(-size / 2, -size / 2, size, size); }
  };

  class FxSystem {
    constructor(fxCanvas, starCanvas) {
      this.fxCanvas = fxCanvas;
      this.starCanvas = starCanvas;
      this.fxCtx = fxCanvas.getContext('2d');
      this.starCtx = starCanvas.getContext('2d');
      this.particles = [];
      this.stars = [];
      this.realm = null;
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.last = 0;
      this.resize = this.resize.bind(this);
      this.tick = this.tick.bind(this);
      this.resize();
      this.makeStars();
      window.addEventListener('resize', this.resize);
      window.requestAnimationFrame(this.tick);
    }

    resize() {
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      [this.fxCanvas, this.starCanvas].forEach((canvas) => {
        canvas.width = Math.max(1, Math.floor(this.w * dpr));
        canvas.height = Math.max(1, Math.floor(this.h * dpr));
      });
      const t = 'setTransform';
      [this.fxCtx, this.starCtx].forEach((ctx) => {
        if (ctx && ctx[t]) ctx[t](dpr, 0, 0, dpr, 0, 0);
      });
    }

    makeStars() {
      const rng = E.makeRng(20261220);
      const colors = ['#d8ceff', '#b9b0e8', '#fff0c2', '#9ddcff', '#ff9cb7', '#8175b4'];
      this.stars = Array.from({ length: 84 }, () => ({
        x: rng(), y: rng(), s: rng() < 0.12 ? 3 : (rng() < 0.45 ? 2 : 1),
        color: colors[Math.floor(rng() * colors.length)],
        tw: 0.5 + rng() * 1.8, phase: rng() * 6.28
      }));
    }

    burst(x, y, palette, count, power) {
      const ctx = this.fxCtx;
      if (!ctx) return;
      const n = REDUCED ? Math.max(3, Math.ceil(count * 0.3)) : count;
      const colors = palette && palette.length ? palette : ['#fff', '#ffd348', '#ff4165'];
      const strength = (REDUCED ? 80 : 235) * (power || 1);
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = strength * (0.28 + Math.random() * 0.8);
        const life = 0.36 + Math.random() * 0.42;
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 38 * (power || 1),
          life, maxLife: life,
          size: Math.random() < 0.38 ? 5 : (Math.random() < 0.68 ? 4 : 3),
          color: colors[Math.floor(Math.random() * colors.length)],
          gravity: 150 + Math.random() * 180
        });
      }
      if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
    }

    tick(now) {
      window.requestAnimationFrame(this.tick);
      const time = now || 0;
      const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 0.016;
      this.last = time;
      this.drawStars(time);
      this.drawParticles(dt);
    }

    drawStars(now) {
      const ctx = this.starCtx;
      if (!ctx) return;
      ctx.clearRect(0, 0, this.w, this.h);
      for (const st of this.stars) {
        const x = Math.round(st.x * this.w);
        const y = Math.round(st.y * this.h * 0.7);
        const a = REDUCED ? 0.42 : 0.32 + 0.42 * (0.5 + 0.5 * Math.sin(now / 1000 * st.tw + st.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = st.color;
        ctx.fillRect(x, y, st.s, st.s);
        if (st.s === 3) {
          ctx.globalAlpha = a * 0.42;
          ctx.fillRect(x - 2, y + 1, 7, 1);
          ctx.fillRect(x + 1, y - 2, 1, 7);
        }
      }
      if (this.realm && !REDUCED) this.drawWeather(ctx, now / 1000);
      ctx.globalAlpha = 1;
    }

    /** What drifts through each realm. The stars' own numbers place the specks, so nothing is stored per frame. */
    drawWeather(ctx, time) {
      const { colors, rise, drift, sway, size } = WEATHER[this.realm];
      const wrap = (v) => ((v % 1) + 1) % 1;
      this.stars.forEach((st, i) => {
        if (i * 14 > this.w) return;
        const pace = 0.5 + st.tw / 2, y = wrap(st.y * 7 - time * rise * pace);
        const x = wrap(st.x * 5 + time * drift * pace + Math.sin(time * pace + st.phase) * sway);
        const s = size + 1 + st.s;
        ctx.globalAlpha = 0.75 * Math.sin(y * Math.PI) * (0.65 + 0.35 * Math.sin(time * st.tw * 2 + st.phase));
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(Math.round(x * this.w), Math.round(y * this.h), s, s);
      });
    }

    /** Pieces with a shape of their own: see SHAPES. */
    scatter(pieces) {
      if (REDUCED) return;
      for (const p of pieces) this.particles.push(Object.assign({ vx: 0, vy: 0, gravity: 0, turn: 0, spin: 0, maxLife: p.life }, p));
      if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
    }

    drawParticles(dt) {
      const ctx = this.fxCtx;
      if (!ctx) return;
      ctx.clearRect(0, 0, this.w, this.h);
      if (!this.particles.length) return;
      const alive = [];
      for (const p of this.particles) {
        p.life -= dt;
        if (p.life <= 0) continue;
        if (p.orbit) {
          // Spirals in on its centre.
          const left = p.life / p.maxLife;
          p.turn += p.spin * dt;
          p.x = p.orbit.x + Math.cos(p.turn) * p.orbit.r * left;
          p.y = p.orbit.y + Math.sin(p.turn) * p.orbit.r * left;
        } else {
          p.vy += p.gravity * dt;
          p.vx *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.turn += p.spin * dt;
        }
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        if (p.shape) {
          ctx.globalAlpha = Math.min(1, alpha * 1.6);
          ctx.save();
          ctx.translate(Math.round(p.x), Math.round(p.y));
          SHAPES[p.shape](ctx, p.size, p.turn);
          ctx.restore();
        } else {
          const s = Math.max(1, Math.round(p.size * (0.45 + alpha * 0.55)));
          ctx.globalAlpha = alpha * 0.34;
          ctx.fillRect(Math.round(p.x - s / 2 - 2), Math.round(p.y - s / 2 - 2), s + 4, s + 4);
          ctx.globalAlpha = Math.min(1, alpha * 1.2);
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        }
        alive.push(p);
      }
      this.particles = alive;
      ctx.globalAlpha = 1;
    }

  }

  function rectCenter(el) {
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /** Where a tile belongs, even while it is still sliding there. */
  function tileCenter(i) {
    const el = tileAt(i), home = el.offsetParent, box = home.getBoundingClientRect();
    return { x: box.left + home.clientLeft + el.offsetLeft + el.offsetWidth / 2, y: box.top + home.clientTop + el.offsetTop + el.offsetHeight / 2 };
  }

  function clusterCenter(cells) {
    const points = cells.map(tileCenter);
    return {
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      y: points.reduce((sum, p) => sum + p.y, 0) / points.length
    };
  }

  function enemyCenter() { return rectCenter(dom.enemySprite); }
  function playerCenter() { return rectCenter(dom.playerPanel); }

  function burstAt(x, y, palette, count, power) {
    if (fx) fx.burst(x, y, palette, count == null ? 18 : count, power == null ? 1 : power);
  }

  function floatText(x, y, text, tone, size) {
    if (!dom.fxLayer) return;
    const el = document.createElement('div');
    el.className = 'floater floater--' + (tone || 'white') + (size ? ' floater--' + size : '');
    el.textContent = text;
    el.style.left = clamp(x, 36, window.innerWidth - 36) + 'px';
    el.style.top = clamp(y, 36, window.innerHeight - 32) + 'px';
    dom.fxLayer.appendChild(el);
    const kill = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 1500);
  }

  function ringPulse(x, y, color) {
    const el = document.createElement('div');
    el.className = 'ring-fx';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--ring-color', color);
    dom.fxLayer.appendChild(el);
    const kill = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 900);
  }

  function beamFx(from, to, color) {
    const el = document.createElement('div');
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    el.className = 'beam';
    el.style.left = from.x + 'px';
    el.style.top = from.y + 'px';
    el.style.width = len + 'px';
    el.style.setProperty('--beam-rot', Math.atan2(dy, dx) + 'rad');
    el.style.setProperty('--beam-color', color);
    dom.fxLayer.appendChild(el);
    const kill = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 700);
  }

  /** Fly one element along [x, y, scale, turn] stops, then remove it. */
  function fly(el, stops, ms, delay, easing) {
    dom.fxLayer.appendChild(el);
    const frames = stops.map(([x, y, scale, turn]) => ({ transform: 'translate(' + x + 'px, ' + y + 'px) rotate(' + (turn || 0) + 'rad) scale(' + scale + ')' }));
    const run = el.animate(frames, { duration: ms, delay: delay || 0, easing: easing || 'ease-in', fill: 'both' });
    run.onfinish = run.oncancel = () => el.remove();
  }

  function shot(kind) {
    const el = document.createElement('div');
    el.className = 'shot shot--' + kind;
    return el;
  }

  /** Jagged bolts, each [from, to, thickness, jitter]. They flicker for ms. */
  function boltFx(lines, ms) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('class', 'bolt');
    for (const [from, to, scale, jitter] of lines) {
      const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, bends = len > 160 ? 9 : 4;
      const points = Array.from({ length: bends + 1 }, (_, k) => {
        const off = k === 0 || k === bends ? 0 : (k % 2 ? 1 : -1) * (jitter * 0.6 + Math.random() * jitter);
        return Math.round(from.x + dx * k / bends - dy / len * off) + ',' + Math.round(from.y + dy * k / bends + dx / len * off);
      }).join(' ');
      for (const [stroke, width] of [['#ffae2e', 9], ['#ffffff', 3]]) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        line.setAttribute('points', points);
        line.setAttribute('stroke', stroke);
        line.setAttribute('stroke-width', String(width * scale));
        el.appendChild(line);
      }
    }
    dom.fxLayer.appendChild(el);
    const run = el.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'both' });
    run.onfinish = run.oncancel = () => el.remove();
  }

  const some = (count, make) => Array.from({ length: count }, (_, k) => make(k, Math.random));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /** Each rune goes to pieces in its own way. cell is the width of its tile. */
  const BREAKS = {
    fire: (x, y, cell) => some(9, (k, rnd) => ({ x: x + (rnd() - 0.5) * cell * 0.7, y: y + cell * 0.25, vx: (rnd() - 0.5) * 40, vy: -50 - rnd() * 120, gravity: -60, life: 0.45 + rnd() * 0.4, size: 3 + rnd() * 3, shape: 'chunk', spin: 2, color: pick(['#ff7a2f', '#ffd05a', '#8a6a6a', '#5d4a50']) })),
    water: (x, y, cell) => some(8, (k, rnd) => ({ x, y, vx: Math.cos(k * 0.79) * cell * (2 + rnd() * 2), vy: Math.sin(k * 0.79) * cell * 2 - 90, gravity: 620, life: 0.5 + rnd() * 0.2, size: cell * (0.1 + rnd() * 0.1), shape: 'shard', turn: rnd() * 6, spin: (rnd() - 0.5) * 16, color: pick(COLOR_PARTICLE.water) })),
    lightning: (x, y, cell) => some(8, (k, rnd) => ({ x, y, vx: Math.cos(k * 0.79) * cell * 7, vy: Math.sin(k * 0.79) * cell * 7, life: 0.14 + rnd() * 0.16, size: 4, color: pick(COLOR_PARTICLE.lightning) })),
    bronze: (x, y, cell) => some(6, (k, rnd) => ({ x: x + (k % 3 - 1) * cell * 0.25, y: y + (k < 3 ? -1 : 1) * cell * 0.15, vx: (k % 3 - 1) * 70 + (rnd() - 0.5) * 50, vy: -110 - rnd() * 60, gravity: 900, life: 0.55 + rnd() * 0.15, size: cell * (0.13 + rnd() * 0.1), shape: 'chunk', turn: rnd() * 3, spin: (rnd() - 0.5) * 9, color: pick(COLOR_PARTICLE.bronze) })),
    ward: (x, y, cell) => some(4, (k) => ({ x, y, vx: (k % 2 ? 1 : -1) * cell * 2.4, vy: (k < 2 ? -1 : 1) * cell * 2, life: 0.5, size: cell * 0.34, shape: 'plate', turn: (k % 2 ? 1 : -1) * (k < 2 ? -0.5 : 0.5), spin: (k % 2 ? 1 : -1) * 3, color: COLOR_PARTICLE.ward[k] })),
    power: (x, y, cell) => some(8, (k) => ({ orbit: { x, y, r: cell * 0.85 }, x, y, life: 0.55, size: 5, shape: 'orb', turn: k * 0.785, spin: 9, color: COLOR_PARTICLE.power[k % 4] })),
    heal: (x, y, cell) => some(6, (k, rnd) => ({ x: x + (rnd() - 0.5) * cell * 0.7, y: y + (rnd() - 0.5) * cell * 0.4, vx: (rnd() - 0.5) * 24, vy: -40 - rnd() * 50, life: 0.6 + rnd() * 0.35, size: cell * (0.12 + rnd() * 0.1), shape: 'plus', color: pick(COLOR_PARTICLE.heal) }))
  };

  const toneOf = (el) => E.COLORS.find((color) => el.classList.contains('tone--' + color));

  /** Lightning jumps along the runes of its match. */
  function arcFx(cells) {
    if (REDUCED || cells.length < 2) return;
    const at = cells.slice().sort((a, b) => a - b).map(tileCenter);
    boltFx(at.slice(1).map((to, k) => [at[k], to, 0.6, 7]), 380);
  }

  function pieceFx(cls, stops, ms, delay) {
    const el = document.createElement('div');
    el.className = 'piece ' + cls;
    fly(el, stops, ms, delay, 'ease-out');
  }

  /** What a match does where it lands. None of it holds up the turn. size runs from 0 to 3. */
  const LANDINGS = {
    fire(to, size) {
      some(4 + size * 2, (k, rnd) => {
        const x = to.x + (rnd() - 0.5) * (80 + size * 14), y = to.y + 34 - rnd() * 26, tall = 0.8 + rnd() * 0.5 + size * 0.15;
        pieceFx('piece--flame', [[x, y, 0.1], [x, y - 10, tall], [x + 3, y - 16, tall * 0.75], [x - 2, y - 24, tall], [x, y - 40, 0]], 620, k * 30);
      });
    },
    water(to, size) {
      const count = 6 + size * 2;
      some(count, (k) => {
        const a = k / count * Math.PI * 2, far = 44 + size * 7 + k % 2 * 10, x = to.x + Math.cos(a) * far, y = to.y + Math.sin(a) * far, scale = 0.9 + size * 0.15;
        fly(shot('ice'), [[to.x, to.y, 0, a], [x, y, scale, a], [x, y, scale, a], [x, y, scale, a], [x, y + 14, 0, a]], 680, k * 12, 'ease-out');
      });
      pieceFx('piece--frost', [[to.x, to.y, 0.2], [to.x, to.y, 1 + size * 0.15], [to.x, to.y, 1 + size * 0.15], [to.x, to.y, 0]], 680, 0);
    },
    lightning(to, size) {
      for (let burst = 0; burst < 3; burst++) {
        setTimeout(() => boltFx(some(2 + size, (k, rnd) => {
          const a = rnd() * 6.28, b = a + 0.9 + rnd(), far = 38 + rnd() * 24;
          return [{ x: to.x + Math.cos(a) * far, y: to.y + Math.sin(a) * far }, { x: to.x + Math.cos(b) * far, y: to.y + Math.sin(b) * far }, 0.5, 8];
        }), 170), burst * 120);
      }
    },
    bronze(to, size) {
      pieceFx('piece--wave', [[to.x, to.y + 34, 0.2], [to.x, to.y + 34, 1.2 + size * 0.35], [to.x, to.y + 34, 1.5 + size * 0.4]], 420, 0);
      if (fx) fx.scatter(some(12 + size * 4, (k, rnd) => ({ x: to.x, y: to.y + 32, vx: (k % 2 ? 1 : -1) * (60 + rnd() * 200), vy: -20 - rnd() * 90, gravity: 190, life: 0.4 + rnd() * 0.35, size: 4 + rnd() * 7, shape: 'chunk', spin: 3, color: pick(['#8a4c20', '#a58a74', '#6f5a4c', '#d98746']) })));
    },
    ward(to, size) {
      const gap = 17 + size * 2, scale = 1 + size * 0.14;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const near = [to.x + sx * gap, to.y + sy * gap, scale];
        pieceFx('piece--plate', [[to.x + sx * 90, to.y + sy * 80, 0.4, sx * 0.8], near, near, near, [to.x + sx * gap, to.y + sy * gap, 0]], 640, 0);
      }
    },
    power(to, size) {
      const count = 4 + size * 2;
      some(count, (k) => pieceFx('piece--orb', some(13, (n) => {
        const a = (k / count + n / 12) * Math.PI * 2, far = 58 - n * 2.5;
        return [to.x + Math.cos(a) * far, to.y + Math.sin(a) * far * 0.6, n === 12 ? 0 : 1];
      }), 720, 0));
    },
    heal(to, size) {
      if (fx) fx.scatter(some(10 + size * 5, (k, rnd) => ({ x: to.x + (rnd() - 0.5) * 120, y: to.y + 20 + rnd() * 34, vx: (rnd() - 0.5) * 14, vy: -55 - rnd() * 65, life: 0.6 + rnd() * 0.5, size: 9 + rnd() * 9, shape: 'plus', color: pick(COLOR_PARTICLE.heal) })));
    }
  };
  /** The same, small, on every rune of a match while it is still on the board. cell is the width of its tile. */
  const SPARKS = {
    fire(at, cell, delay) {
      for (const side of [-1, 0, 1]) {
        const x = at.x + side * cell * 0.27, y = at.y + cell * 0.45, tall = cell / (side ? 50 : 36);
        pieceFx('piece--flame', [[x, y, 0.1], [x, y - 3, tall], [x + 2, y - 6, tall * 0.7], [x - 1, y - cell * 0.3, tall], [x, y - cell * 0.8, 0]], 540, delay + (side + 1) * 40);
      }
    },
    water(at, cell, delay) {
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.5, x = at.x + Math.cos(a) * cell * 0.55, y = at.y + Math.sin(a) * cell * 0.55, scale = cell / 62;
        fly(shot('ice'), [[at.x, at.y, 0, a], [x, y, scale, a], [x, y, scale, a], [x, y, 0, a]], 540, delay, 'ease-out');
      }
    },
    lightning(at, cell, delay) {
      setTimeout(() => boltFx(some(3, (k, rnd) => {
        const a = k * 2.1 + rnd(), far = cell * 0.75;
        return [at, { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far }, 0.45, cell * 0.12];
      }), 300), delay);
    },
    bronze(at, cell, delay) {
      pieceFx('piece--wave', [[at.x, at.y + cell * 0.3, 0.05], [at.x, at.y + cell * 0.3, cell / 105], [at.x, at.y + cell * 0.3, cell / 85]], 420, delay);
      if (fx) fx.scatter(some(5, (k, rnd) => ({ x: at.x, y: at.y + cell * 0.3, vx: (k - 2) * cell * 1.3, vy: -cell * (2 + rnd() * 1.5), gravity: cell * 11, life: 0.5, size: cell * 0.13, shape: 'chunk', spin: 5, color: pick(COLOR_PARTICLE.bronze) })));
    },
    ward(at, cell, delay) {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const near = [at.x + sx * cell * 0.27, at.y + sy * cell * 0.27, cell / 72];
        pieceFx('piece--plate is-thin', [[at.x + sx * cell, at.y + sy * cell, 0.1, sx], near, near, [near[0], near[1], 0]], 480, delay);
      }
    },
    power(at, cell, delay) {
      for (let k = 0; k < 4; k++) {
        pieceFx('piece--orb', some(9, (n) => {
          const a = (k / 4 + n / 8) * Math.PI * 2, far = cell * (0.75 - n * 0.07);
          return [at.x + Math.cos(a) * far, at.y + Math.sin(a) * far, n === 8 ? 0 : cell / 70];
        }), 540, delay);
      }
    },
    heal(at, cell) {
      if (fx) fx.scatter(some(6, (k, rnd) => ({ x: at.x + (rnd() - 0.5) * cell, y: at.y + rnd() * cell * 0.4, vy: -cell * (0.9 + rnd() * 1.3), life: 0.5 + rnd() * 0.4, size: cell * (0.18 + rnd() * 0.16), shape: 'plus', color: pick(COLOR_PARTICLE.heal) })));
    }
  };
  /** Set off every rune of a match. It runs while the attack flies, so it costs no time. */
  function sparkFx(color, cells) {
    if (REDUCED) return;
    cells.forEach((i, k) => SPARKS[color](tileCenter(i), tileAt(i).offsetWidth, k * 30));
  }

  const landFx = (color, to, size) => { if (!REDUCED) LANDINGS[color](to, size); };

  /**
   * One attack in the shape of its element. size runs from 0 to 3: more and bigger shots.
   * Returns how long it takes to land, in ms.
   */
  function launchAttack(color, from, to, size) {
    if (REDUCED) { beamFx(from, to, COLOR_PARTICLE[color][0]); return T(105); }
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, scale = 0.8 + size * 0.25;
    const side = (off) => ({ x: -dy / len * off, y: dx / len * off });
    if (color === 'fire') {
      // Fireballs on a curve, one more for each size.
      for (let i = 0; i <= size; i++) {
        const bend = side((i % 2 ? -1 : 1) * (50 + 30 * i));
        fly(shot('fire'), [[from.x, from.y, 0.3], [from.x + dx / 2 + bend.x, from.y + dy / 2 + bend.y, scale], [to.x, to.y, scale * 1.15]], 280, i * 45);
      }
      return 280;
    }
    if (color === 'water') {
      // A fan of shards that closes on the target.
      const count = 3 + size * 2, turn = Math.atan2(dy, dx);
      for (let i = 0; i < count; i++) {
        const k = i - (count - 1) / 2, start = side(k * 26), end = side(k * 7);
        fly(shot('ice'), [[from.x + start.x / 3, from.y + start.y / 3, 0.2, turn], [from.x + start.x, from.y + start.y, scale, turn], [to.x + end.x, to.y + end.y, scale, turn]], 300, Math.abs(k) * 22);
      }
      return 290;
    }
    if (color === 'lightning') {
      boltFx(Array.from({ length: size + 1 }, (_, i) => [from, to, (i ? 0.5 : 1) * scale, 10 + i * 8]), 420);
      return 110;
    }
    // Bronze: a hammer swings up over the target and comes down on it.
    const hammer = shot('hammer');
    hammer.innerHTML = P.tile('bronze');
    fly(hammer, [[from.x, from.y, 0.4, 0], [to.x + 30, to.y - 120, scale * 1.2, 0.7], [to.x + 24, to.y - 110, scale * 1.2, 0.9], [to.x, to.y, scale * 1.35, -0.5]], 340);
    setTimeout(() => { for (let i = 0; i <= size; i++) setTimeout(ringPulse, i * 70, to.x, to.y, COLOR_PARTICLE.bronze[i % 2]); }, 340);
    return 330;
  }

  /** Attacks grow with training for you, and with the realms for a monster. A match of 5 adds one more step. */
  function attackSize(actor, n) {
    const grown = actor === 'enemy' ? E.heroLook(state.stage) : Math.floor(state.player.atkRank / 3);
    return Math.min(2, grown) + (n >= 5 ? 1 : 0);
  }

  function showCallout(title, tone, sub) {
    if (!dom.callout) return;
    dom.callout.innerHTML = '<strong>' + esc(title) + '</strong>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    dom.callout.dataset.tone = tone || 'white';
    dom.callout.classList.remove('is-showing');
    void dom.callout.offsetWidth;
    dom.callout.classList.add('is-showing');
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => dom.callout.classList.remove('is-showing'), 860);
  }

  function retrigger(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms == null ? 500 : ms);
  }

  function shake(kind) {
    const cls = kind === 'lg' ? 'shake-lg' : 'shake-sm';
    document.body.classList.remove('shake-sm', 'shake-lg');
    void document.body.offsetWidth;
    document.body.classList.add(cls);
    setTimeout(() => document.body.classList.remove(cls), kind === 'lg' ? 520 : 320);
  }

  function flashScreen(color) {
    if (!dom.flashLayer) return;
    dom.flashLayer.style.setProperty('--flash-color', color || '#ff4165');
    retrigger(dom.flashLayer, 'is-flashing', 400);
  }

  function hitEnemy() {
    retrigger(dom.enemyPortrait, 'is-hit', 350);
  }

  function hitPlayer() {
    retrigger(dom.playerPanel, 'is-hit', 360);
  }

  function wardFlash() {
    retrigger(dom.playerPanel, 'is-warding', 620);
  }

  function enemyWardFlash() {
    retrigger(dom.enemyPanel, 'is-warding', 620);
  }

  // ---------------------------------------------------------------------------
  // Static art + title
  // ---------------------------------------------------------------------------
  function hydrateStaticArt() {
    dom.brandMark.innerHTML = P.tile('lightning');
    dom.titleRunes.innerHTML = P.runeRow();
    dom.titleHero.innerHTML = P.hero();
    dom.titleEnemy.innerHTML = P.enemy('knight');
    dom.upgradeAtkIcon.innerHTML = P.tile('bronze');
    dom.upgradeHpIcon.innerHTML = P.tile('heal');
    dom.upgradeTimeIcon.innerHTML = P.tile('lightning');
  }

  function buildTitleStars() {
    if (!dom.titleStars) return;
    const frag = document.createDocumentFragment();
    const rng = E.makeRng(7717);
    for (let i = 0; i < 54; i++) {
      const s = document.createElement('span');
      s.className = 'title-star';
      const size = rng() < 0.14 ? 3 : (rng() < 0.5 ? 2 : 1);
      s.style.setProperty('--x', (rng() * 100).toFixed(2) + '%');
      s.style.setProperty('--y', (rng() * 78).toFixed(2) + '%');
      s.style.setProperty('--s', size + 'px');
      s.style.setProperty('--dur', (1.8 + rng() * 3.6).toFixed(2) + 's');
      s.style.setProperty('--delay', (rng() * 3).toFixed(2) + 's');
      frag.appendChild(s);
    }
    dom.titleStars.appendChild(frag);
  }

  function showTitle() {
    titleMode = true;
    locked = true;
    selected = null;
    clearHintTimer();
    clearHintClasses();
    document.body.classList.add('is-title');
    document.body.classList.remove('modal-open', 'is-danger', 'is-roused');
    delete document.body.dataset.realm;
    if (fx) fx.realm = null;
    if (sound) sound.setScene('title', false);
    dom.titleScreen.hidden = false;
    dom.app.inert = true;
    dom.app.setAttribute('aria-hidden', 'true');
    hideAllModals();
    updateBestDisplays();
    applyUnlocks();
    dom.titleEnemy.innerHTML = P.enemy(state && state.enemy ? state.enemy.kind : 'knight');
    dom.titleHero.innerHTML = P.hero(false, state ? myLook() : 0);
    dom.titlePrimaryLabel.textContent = state ? 'CONTINUE RIFT ' + pad(state.stage) : 'ENTER THE RIFT';
    dom.titleNew.hidden = !state;
    renderJourney(dom.titleJourney);
    dom.titleNote.hidden = !oldRunEnded;
    setTimeout(() => {
      if (titleMode) {
        try { dom.titlePrimary.focus({ preventScroll: true }); } catch (err) { /* fine */ }
      }
    }, 60);
  }

  function hideTitle() {
    titleMode = false;
    dom.titleScreen.hidden = true;
    document.body.classList.remove('is-title');
    dom.app.inert = false;
    dom.app.removeAttribute('aria-hidden');
  }

  function handleTitlePrimary() {
    startAudio();
    playSfx('click');
    if (state) continueRun();
    else if (bestStage === 0 && !lsGet(TUTORIAL_KEY)) offerTutorial();
    else startNewRunFlow();
  }

  function startNewRunFlow(skipRules) {
    stopClock();
    stopHintTimer();
    hideAllModals();
    hideTitle();
    oldRunEnded = false;
    state = E.createRunState(undefined, everBeaten(), legacy, rewards);
    state.logs = [{ type: 'system', text: 'A wild rift splits the dark. Seven runes hum in the quiet.' }];
    selected = null;
    locked = true;
    ui.focusIndex = 0;
    setBest(1);
    saveState();
    renderAll();
    if (skipRules) finishOnboarding();
    else openRules(true);
    startAudio();
  }

  function finishOnboarding() {
    rulesOnboarding = false;
    closeModal(false);
    locked = false;
    if (!state) return;
    state.phase = 'idle';
    pushLog('system', state.enemy.name + ' bars your way. Match three or more runes to begin.');
    renderAll();
    announceRealm();
    openTurn();
    playSfx('click');
    // A new run can set out on a path at once.
    if (pathPending()) openPath(closeModal);
  }

  function continueRun() {
    if (!state) { startNewRunFlow(); return; }
    hideAllModals();
    hideTitle();
    selected = null;
    clearHintTimer();
    clearHintClasses();
    locked = true;
    if (state.player.hp > state.player.maxHp) state.player.hp = state.player.maxHp;
    renderAll();
    if (state.phase === 'training') {
      locked = true;
      openTrainingModal();
    } else if (state.phase === 'defeat') {
      locked = true;
      openDefeatModal();
    } else {
      state.phase = 'idle';
      locked = false;
      renderAll();
      showYourTurn();
      openTurn();
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function updateHeader() {
    if (!state) return;
    $('.label-long', dom.btnNew).textContent = state.replay ? 'LEAVE' : 'NEW RUN';
    $('.label-short', dom.btnNew).textContent = state.replay ? 'LEAVE' : 'NEW';
    dom.btnNew.title = state.replay ? 'Leave the replay' : 'Start a new run';
    dom.btnNew.setAttribute('aria-label', dom.btnNew.title);
    dom.topStage.textContent = (state.replay ? 'REPLAY · ' : '') + 'RIFT ' + pad(state.stage) + ' · ' + (state.enemy.isBoss ? 'BOSS' : 'WILD');
    dom.topBest.textContent = pad(bestStage);
  }

  const LOW_HP = 30;
  /** How each kind of monster moves when it attacks. The rest lunge. */
  const MOVES = { shroom: 'cast', wisp: 'cast', eye: 'cast', bat: 'swoop', wyrm: 'swoop', shade: 'swoop', thorn: 'slam', golem: 'slam', titan: 'slam' };

  /** Beating a boss upgrades the hero at once, so camp already shows it. */
  const myLook = () => E.heroLook(state.stage + (state.phase === 'training' ? 1 : 0));

  /** Dress the whole page for this rift's realm. Camp still belongs to the rift just cleared. */
  function renderScene() {
    applyUnlocks();
    const realm = E.realmOf(state.stage);
    document.body.dataset.realm = realm.id;
    document.body.classList.toggle('is-roused', state.enemy.roused && state.enemy.hp > 0);
    dom.enemyPortrait.dataset.move = MOVES[state.enemy.kind] || 'lunge';
    if (fx) fx.realm = realm.id;
  }

  /** A banner at the first rift of each realm. */
  function announceRealm() {
    if (E.realmOf(state.stage).index === E.realmOf(state.stage - 1).index && state.stage > 1) return;
    const realm = E.realmOf(state.stage);
    showCallout(realm.name.toUpperCase(), 'gold', 'Realm ' + (realm.index + 1) + ' of ' + E.REALMS.length);
  }

  /** Swap a portrait only when it changes, so its animation does not restart. */
  function setArt(el, key, draw) {
    if (el.dataset.art === key) return;
    el.dataset.art = key;
    el.innerHTML = draw();
  }

  function updateEnemyHud(hpOverride, maxOverride) {
    if (!state) return;
    const e = state.enemy;
    const hp = hpOverride == null ? e.hp : hpOverride;
    const max = maxOverride == null ? e.maxHp : maxOverride;
    const pct = clamp(max > 0 ? (hp / max) * 100 : 0, 0, 100);
    const hpText = Math.max(0, Math.round(hp)) + ' / ' + Math.round(max);
    dom.enemyHpFill.style.width = pct.toFixed(2) + '%';
    dom.enemyHpText.textContent = hpText;
    dom.enemyHpText.classList.toggle('is-long', hpText.length > 11);
    dom.enemyHpTrack.setAttribute('aria-valuenow', String(Math.max(0, Math.round(hp))));
    dom.enemyHpTrack.setAttribute('aria-valuemax', String(Math.round(max)));
    const hurt = pct <= LOW_HP, low = hurt && hp > 0;
    dom.enemyHpTrack.classList.toggle('is-low', low);
    dom.enemyPortrait.classList.toggle('is-battered', hurt);
    setArt(dom.enemySprite, e.kind + hurt, () => P.enemy(e.kind, hurt));
  }

  function updatePlayerHud(hpOverride) {
    if (!state) return;
    const p = state.player;
    const hp = hpOverride == null ? p.hp : hpOverride;
    const pct = clamp(p.maxHp > 0 ? (hp / p.maxHp) * 100 : 0, 0, 100);
    const hpText = Math.round(hp) + ' / ' + Math.round(p.maxHp);
    dom.playerHpFill.style.width = pct.toFixed(2) + '%';
    dom.playerHpText.textContent = hpText;
    dom.playerHpText.classList.toggle('is-long', hpText.length > 11);
    dom.playerHpTrack.setAttribute('aria-valuenow', String(Math.round(hp)));
    dom.playerHpTrack.setAttribute('aria-valuemax', String(Math.round(p.maxHp)));
    const hurt = pct <= LOW_HP, low = hurt && hp > 0;
    dom.playerHpTrack.classList.toggle('is-low', low);
    const look = myLook();
    setArt(dom.playerSprite, 'hero' + hurt + look, () => P.hero(hurt, look));
    setArt(dom.defeatArt, 'hero' + look, () => P.hero(true, look));
    // Camp is a safe place, so the alarm is for fights only.
    const danger = low && state.phase !== 'training' && !titleMode;
    document.body.classList.toggle('is-danger', danger);
    if (sound && !titleMode) sound.setScene(E.realmOf(state.stage).id + (state.enemy.isBoss ? '-boss' : ''), danger, document.body.classList.contains('is-roused') && state.enemy.hp > 0);
    dom.statAttack.textContent = String(E.attackForRank(state.player.atkRank));
    dom.statXp.textContent = String(p.xp);
    dom.statAttack.classList.toggle('is-long', dom.statAttack.textContent.length > 5);
    dom.statXp.classList.toggle('is-long', dom.statXp.textContent.length > 5);
    updatePowerAndWard(p, dom.statCharge, dom.statWard);
    dom.playerConditions.innerHTML = conditionsHTML(p);
    renderPerkList();
    dom.levelChip.textContent = 'RIFT ' + pad(state.stage);
  }

  /** Perks as small rune badges; the full text is in the tooltip and the field guide. */
  function renderPerkList() {
    const owned = Object.entries(state.player.perks);
    dom.playerPerks.hidden = !owned.length;
    dom.playerPerks.innerHTML = owned.map(([id, rank]) => {
      const perk = E.PERKS[id], text = perk.name + ' ' + rank + ': ' + perk.desc(rank);
      return '<li title="' + esc(text) + '" aria-label="' + esc(text) + '">' + P.tile(perk.rune) + '<b aria-hidden="true">' + rank + '</b></li>';
    }).join('');
  }

  function updateEnemyStats() {
    if (!state) return;
    const e = state.enemy;
    dom.enemyStatAttack.textContent = String(Math.round(E.attackOf(state, 'enemy')));
    dom.enemyStatAttack.classList.toggle('is-long', dom.enemyStatAttack.textContent.length > 5);
    updatePowerAndWard(e, dom.enemyStatCharge, dom.enemyStatWard);
    dom.enemyConditions.innerHTML = conditionsHTML(e);
    renderEnemySkill();
  }

  function updatePowerAndWard(duelist, powerEl, wardEl) {
    powerEl.textContent = duelist.power > 0 ? '+' + Math.round(duelist.power * 100) + '%' : '—';
    powerEl.parentElement.classList.toggle('is-charged', duelist.power > 0);
    wardEl.textContent = duelist.ward > 0 ? Math.round(duelist.ward * 100) + '%' : '—';
    wardEl.parentElement.classList.toggle('is-warded', duelist.ward > 0);
  }

  const runeNames = (colors) => colors.map((c) => E.COLOR_META[c].label).join(', ');

  /** Active effects. The row keeps its height when empty. */
  const pips = (energy, cost) => '<i class="pips" aria-hidden="true">' + Array.from({ length: cost }, (_, i) => '<i' + (i < energy ? ' class="is-on"' : '') + '></i>').join('') + '</i>';

  /** The monster's skill and how close it is. */
  function renderEnemySkill() {
    dom.enemySkill.hidden = !known('skills');
    const { id, energy, cost } = E.readSkill(state, 'enemy'), skill = E.SKILLS[id], ready = energy >= cost;
    const text = skill.name + ', ' + energy + ' of ' + cost + ' charged. ' + skill.desc + ' It charges on ' + runeNames([skill.rune]) + ' runes, and by ' + E.ENEMY_CHARGE + ' on each of its turns. Clear them yourself to take charge off it.';
    dom.enemySkill.className = 'enemy-skill tone--' + skill.rune + (ready ? ' is-ready' : '');
    dom.enemySkill.title = text;
    dom.enemySkill.setAttribute('aria-label', text);
    dom.enemySkill.innerHTML = P.tile(skill.rune) + '<b>' + esc(skill.name.toUpperCase()) + (ready ? ' READY' : '') + '</b>' + pips(energy, cost);
  }

  /** Why a full skill cannot be used right now. */
  const SKILL_BLOCKED = {
    drain: 'The monster has no ward or power to steal.',
    snap: 'The monster is already chilled.',
    harden: 'Your ward is already this strong.',
    quake: 'The monster has no open land to break.',
    step: 'The monster has no open land to take.',
    rush: 'You already have a second swap.',
    regrow: 'You are at full health.',
    hex: 'The monster\'s next hit is already halved.',
    spikes: 'Your spikes are already out.',
    veil: 'You are already veiled.',
    doom: 'Doom already hangs over the monster.',
    screech: 'The monster has no charge to lose.'
  };

  /** What one of your skill or item buttons shows and says. */
  function pouchEntry(kind, slot) {
    if (kind === 'item') {
      const item = E.ITEMS[state.player.items[slot]], usable = E.canUseItem(state, slot);
      return { name: item.name, desc: item.desc, usable, art: P.item(state.player.items[slot]),
        why: usable ? '' : state.player.used.item ? 'One item a turn.' : state.player.items[slot] === 'aegis' ? 'One Aegis a fight.' : 'You are at full health.' };
    }
    if (kind === 'power') {
      const { path: id, picks, energy } = state.player.hero, path = E.PATHS[id], usable = E.canUsePower(state);
      return { name: path.power, desc: [path.desc].concat(picks.flatMap((side, k) => (side === E.TALENT ? [] : path.forks[k][side].desc))).join(' '), usable, art: P.path(id), tone: path.rune,
        meter: pips(energy, E.POWER_COST), why: usable ? '' : energy < E.POWER_COST ? energy + ' of ' + E.POWER_COST + ' charged. It gains ' + E.POWER_CHARGE + ' a turn, and ' + E.POWER_CHARGE + ' for each ' + E.COLOR_META[path.rune].label.toLowerCase() + ' rune you clear.' : state.player.used.power ? 'Once a turn.' : 'You already have a second swap.' };
    }
    const { id, energy, cost } = E.readSkill(state, 'player', slot), skill = E.SKILLS[id], usable = E.canUseSkill(state, 'player', slot);
    return { name: skill.name, desc: skill.desc, usable, art: P.enemy(skill.kind), tone: skill.rune, meter: pips(energy, cost),
      why: usable ? '' : energy < cost ? energy + ' of ' + cost + ' charged. Clear ' + E.COLOR_META[skill.rune].label.toLowerCase() + ' runes to fill it.'
        : state.player.used.skill ? 'One skill a turn.' : SKILL_BLOCKED[id] };
  }

  /** On a phone the items share one button, which opens and shuts. */
  let bagOpen = false;

  /** Your power, skills and items, beside the eruption button. */
  function renderPouch() {
    const mine = state.phase === 'idle' && !tutorial;
    const button = (kind) => (_, slot) => {
      const entry = pouchEntry(kind, slot), ready = mine && entry.usable;
      return '<button type="button" class="act act--' + kind + (entry.tone ? ' tone--' + entry.tone : '') + (ready ? ' is-ready' : '') + '" data-kind="' + kind + '" data-slot="' + slot +
        '" aria-disabled="' + !ready + '" aria-label="' + esc(entry.name + '. ' + entry.desc + ' ' + entry.why) + '">' + entry.art + (entry.meter || '') + '</button>';
    };
    const items = state.player.items.map(button('item')), anyItem = mine && state.player.items.some((_, slot) => E.canUseItem(state, slot));
    const bag = items.length ? '<span class="bag' + (bagOpen ? ' is-open' : '') + '"><button type="button" class="act act--bag' + (anyItem ? ' is-ready' : '') + '" data-kind="bag" data-slot="0" aria-expanded="' + bagOpen +
      '" aria-label="Your items, ' + items.length + '">' + P.item('bag') + '<b aria-hidden="true">' + items.length + '</b></button><span class="bag-items">' + items.join('') + '</span></span>' : '';
    const html = tutorial ? '' : (known('path') && state.player.hero ? [button('power')(0, 0)] : []).concat(known('skills') ? state.player.skills.map(button('skill')) : [], bag).join('');
    if (renderPouch.last === html) return;
    renderPouch.last = html;
    const focused = dom.pouch.contains(document.activeElement);
    dom.pouch.innerHTML = html;
    if (focused) (dom.pouch.querySelector('.act') || tileAt(ui.focusIndex)).focus({ preventScroll: true });
  }

  function conditionsHTML(duelist) {
    let html = '';
    const turns = (n) => n + (n === 1 ? ' turn' : ' turns'), cond = (tone, title, text) => { html += '<span class="cond cond--' + tone + '" title="' + title + '">' + text + '</span>'; };
    if (duelist.doom) cond('doom', 'Doom: ' + duelist.doom.damage + ' damage in ' + turns(duelist.doom.turns) + '. A ward softens it', 'DOOM ' + duelist.doom.turns);
    if (duelist.aegis) cond('aegis', 'Aegis: nothing can hurt you for ' + turns(duelist.aegis), 'AEGIS ' + duelist.aegis);
    if (duelist.wall) cond('burn', 'Fire Wall: ' + duelist.wall.damage + ' damage when it attacks, for ' + turns(duelist.wall.turns), 'WALL ' + duelist.wall.damage + '×' + duelist.wall.turns);
    if (duelist.veil) cond('chill', 'Veil: the next hit misses', 'VEIL');
    if (duelist.spikes) cond('soak', 'Spikes: returns half of the next hit', 'SPIKES');
    if (duelist.hexed) cond('doom', 'Hex: the next hit is halved', 'HEX');
    if (duelist.echo) cond('stun', 'Aftershock: strikes again next turn for ' + duelist.echo, 'ECHO');
    if (duelist.burn) html += '<span class="cond cond--burn" title="Burning: ' + duelist.burn.damage +
      ' damage on each of the next ' + duelist.burn.turns + ' turns">BURN ' + duelist.burn.damage + '×' + duelist.burn.turns + '</span>';
    if (duelist.soaked) html += '<span class="cond cond--soak" title="Frosted: the next lightning does double damage">FROST</span>';
    const you = duelist === state.player;
    if (duelist.chilled) html += '<span class="cond cond--chill" title="' + (you ? 'Chilled: half the time this turn' : 'Chilled: notices only a few moves') + '">CHILL</span>';
    if (duelist.stunned) html += '<span class="cond cond--stun" title="Stunned: no attack runes this turn">STUN</span>';
    if (duelist.tripped) html += '<span class="cond cond--trip" title="Tripped: loses the next turn">TRIP</span>';
    return html;
  }

  const EFFECT_TEXT = {
    burn: { label: 'BURN!', color: 'fire', log: 'burning' },
    chill: { label: 'CHILLED!', color: 'water', log: 'chilled' },
    stun: { label: 'STUNNED!', color: 'lightning', log: 'stunned, no attack runes next turn' },
    trip: { label: 'TRIPPED!', color: 'bronze', log: 'tripped, loses a turn' }
  };
  const intentLabel = (intent) => (intent === 'erupt' ? 'Eruption' : E.COLOR_META[intent].label);

  function updateIntent() {
    const intent = state.intent;
    dom.enemyIntent.innerHTML = intent
      ? 'WANTS ' + (intent === 'erupt' ? '' : P.tile(intent)) + '<b>' + esc(intentLabel(intent).toUpperCase()) + '</b>'
      : '';
    const e = state.enemy;
    dom.enemyAffinity.innerHTML = '<span title="Takes 50% more damage from ' + runeNames([e.weak]) + '">WEAK ' + P.tile(e.weak) + '</span>' +
      '<span title="Takes half damage from ' + runeNames([e.resist]) + '">TOUGH ' + P.tile(e.resist) + '</span>';
    dom.enemyAffinity.setAttribute('aria-label', 'Weak to ' + runeNames([e.weak]) + ', resists ' + runeNames([e.resist]));
  }

  function updateLand() {
    const you = E.landCount(state, 'player'), foe = E.landCount(state, 'enemy');
    dom.landYou.textContent = 'YOU ' + you;
    dom.landFoe.textContent = foe + ' FOE';
    dom.landFillYou.style.width = (you / N * 100) + '%';
    dom.landFillFoe.style.width = (foe / N * 100) + '%';
    dom.landBar.setAttribute('aria-label', 'Territory: you ' + you + ', monster ' + foe);
    dom.landBar.classList.toggle('is-foe-primed', E.canErupt(state, 'enemy'));
    updateErupt();
  }

  function updateErupt() {
    const land = E.landCount(state, 'player'), need = E.eruptMin(state, 'player'), ready = land >= need;
    dom.eruptBtn.disabled = !ready || state.phase !== 'idle';
    dom.eruptBtn.classList.toggle('is-ready', ready);
    dom.eruptFill.style.transform = 'scaleX(' + Math.min(1, land / need) + ')';
    dom.eruptLabel.textContent = ready ? 'ERUPT · ' + E.eruptDamage(state, 'player') + ' DAMAGE' : 'ERUPT · ' + land + ' / ' + need + ' LAND';
  }

  /** Refresh every number on screen from the current state. */
  function updateHud() {
    updatePlayerHud();
    updateEnemyHud();
    updateEnemyStats();
    updateLand();
    renderPouch();
    renderAuras();
  }

  /** Lasting conditions that show on the fighters themselves. */
  function renderAuras() {
    const { player, enemy } = state;
    for (const [el, d] of [[dom.enemyPortrait, enemy], [dom.playerPanel, player]]) {
      for (const key of ['veil', 'spikes', 'hexed', 'doom']) el.classList.toggle('has-' + key, !!d[key]);
    }
    dom.enemyPortrait.classList.toggle('has-wall', !!enemy.wall);
    dom.enemyPortrait.dataset.power = String(Math.min(3, E.powerLevel(state)));
    dom.playerPanel.classList.toggle('has-wall', !!enemy.wall && enemy.wall.shelter);
    dom.playerPanel.classList.toggle('has-aegis', player.aegis > 0);
    dom.enemyPortrait.classList.toggle('is-frozen', enemy.tripped && !!player.hero && player.hero.path === 'frost');
  }

  const AI_ROMAN = ['', 'I', 'II', 'III'];

  function aiTierLabel(info) {
    return 'AI ' + AI_ROMAN[info.tier] + ' · ' + info.name.toUpperCase();
  }

  /** The portrait is the only turn cue: it lights up and carries a live label. */
  function setEnemyTurnIndicator(text) {
    const on = !!text;
    dom.enemyTurnFlag.hidden = !on;
    dom.enemyTurnFlagText.textContent = on ? text : '';
    dom.enemyTurnFlag.title = on ? text : '';
    dom.enemyPortrait.classList.toggle('is-thinking', on);
    dom.enemyPanel.classList.toggle('is-thinking', on);
  }

  function lockBoard(locked) {
    if (locked) hideTileCard();
    dom.board.classList.toggle('is-locked', !!locked);
    dom.board.inert = !!locked;
    if (locked) dom.board.setAttribute('aria-busy', 'true');
    else dom.board.removeAttribute('aria-busy');
  }

  function bossBoonText(enemy) {
    if (!enemy || !enemy.isBoss) return '';
    return '+' + Math.round((E.BOSS_HP_MULT - 1) * 100) + '% HP · +' +
      Math.round((E.BOSS_ATK_MULT - 1) * 100) + '% ATK · opens with a ' +
      Math.round(E.BOSS_START_WARD * 100) + '% ward and +' +
      Math.round(E.BOSS_START_POWER * 100) + '% power';
  }

  function renderEnemy() {
    const e = state.enemy;
    const aiInfo = E.aiTierForStage(state.stage, e.isBoss);
    dom.enemyEyebrow.textContent = 'RIFT ' + pad(state.stage) + ' · ' + (e.isBoss ? 'BOSS' : 'WILD');
    dom.enemyName.textContent = e.name.toUpperCase();
    dom.enemyFlavor.textContent = e.flavor;
    dom.bossChip.hidden = !e.isBoss;
    dom.aiChip.textContent = aiTierLabel(aiInfo);
    dom.aiChip.dataset.tier = String(aiInfo.tier);
    dom.bossBoons.hidden = !e.isBoss;
    dom.bossBoons.textContent = bossBoonText(e);
    dom.enemyPanel.classList.toggle('is-boss', !!e.isBoss);
    dom.enemyPortrait.classList.toggle('is-defeated', e.hp <= 0 && state.phase === 'training');
    updateEnemyHud();
    updateEnemyStats();
    updateIntent();
  }

  function renderPlayer() {
    updatePlayerHud();
  }

  /** Fury counts only while a fight is on. */
  const myAttack = () => (!state ? E.attackForRank(0) : ['training', 'defeat'].includes(state.phase) ? E.attackForRank(state.player.atkRank) : E.attackOf(state, 'player'));

  /** What a match of this size does, for the codex and the field guide. */
  function effectValue(color, n) {
    if (E.ATTACK_COLORS.includes(color)) {
      return String(Math.round(myAttack() * E.ELEMENT_MULT[color] * E.SIZE_MULT[n] * (state ? E.talentMult(state.player, color) : 1)));
    }
    if (color === 'heal') return '+' + Math.round((state ? state.player.maxHp : E.maxHpForRank(0)) * E.HEAL_SHARE * E.SIZE_MULT[n]);
    if (color === 'ward') return Math.round(E.WARD_BLOCK[n] * 100) + '%';
    return '+' + Math.round(E.POWER_BONUS[n] * 100) + '%';
  }

  /** What a rune does, without the effects that are still to come. */
  const runeText = (color) => (known('effects') ? E.COLOR_META[color].desc : E.COLOR_META[color].plain || E.COLOR_META[color].desc);
  const runeAction = (color) => (known('effects') || !E.COLOR_META[color].plain ? E.COLOR_META[color].action : 'Attacks');

  function renderCodex() {
    dom.codexRows.innerHTML = E.COLORS.map((color) => {
      const meta = E.COLOR_META[color];
      return '<div class="codex-row tone--' + color + '" title="' + esc(runeText(color)) + '">' +
        '<span class="codex-rune" aria-hidden="true">' + P.tile(color) + '</span>' +
        '<span class="codex-name"><b>' + esc(meta.label.toUpperCase()) + '</b><small>' + esc(runeAction(color)) + '</small></span>' +
        [3, 4, 5].map((n) => '<span class="codex-val">' + effectValue(color, n) + '</span>').join('') +
      '</div>';
    }).join('');
  }

  function renderCombatLog() {
    const logs = state && Array.isArray(state.logs) ? state.logs.slice(-4).reverse() : [];
    if (!logs.length) {
      dom.combatLog.innerHTML = '<li class="log-system">The rune board hums, waiting for a match.</li>';
      return;
    }
    dom.combatLog.innerHTML = logs.map((entry) => {
      const type = String(entry.type || 'system').replace(/[^a-z]/g, '') || 'system';
      return '<li class="log-' + type + '">' + esc(entry.text) + '</li>';
    }).join('');
  }

  function tileAt(i) { return dom.board.children[i] || null; }

  function getCellStep() {
    const first = tileAt(0);
    if (!first) return 1;
    const gap = parseFloat(window.getComputedStyle(dom.board).columnGap);
    return first.getBoundingClientRect().width + (Number.isFinite(gap) ? gap : 0);
  }

  function applyDropOffsets() {
    const step = getCellStep();
    $$('.tile.is-dropping', dom.board).forEach((el) => {
      const rows = Number(el.getAttribute('data-drop-rows')) || 1;
      const row = Math.floor(Number(el.getAttribute('data-index')) / COLS);
      const delay = REDUCED ? 0 : (ROWS - 1 - row) * 12;
      el.style.setProperty('--drop-y', (-rows * step).toFixed(1) + 'px');
      el.style.setProperty('--drop-delay', delay + 'ms');
    });
  }

  function applySwapOffsets(a, b) {
    const step = getCellStep();
    const ax = (b % COLS - a % COLS) * step, ay = (Math.floor(b / COLS) - Math.floor(a / COLS)) * step;
    // After the swap, the tile sitting at A came from B and vice-versa.
    [[a, ax, ay], [b, -ax, -ay]].forEach(([i, x, y]) => {
      const el = tileAt(i);
      el.style.setProperty('--swap-x', x.toFixed(1) + 'px');
      el.style.setProperty('--swap-y', y.toFixed(1) + 'px');
      el.classList.add('is-swapping');
    });
  }

  function renderBoard(opts) {
    if (!state) return;
    opts = opts || {};
    hideTileCard();
    const hadFocus = dom.board.contains(document.activeElement);
    dom.board.innerHTML = state.board.map((color, i) => {
      const drop = opts.drops ? opts.drops[i] : 0;
      return '<button type="button" class="tile tone--' + color + (drop > 0 ? ' is-dropping' : '') + '" data-index="' + i +
        '" data-drop-rows="' + drop + '" tabindex="' + (i === ui.focusIndex ? '0' : '-1') + '">' + P.tile(color) + (state.specials[i] ? '<i class="special special--' + state.specials[i] + '" aria-hidden="true"></i>' : '') + '</button>';
    }).join('');
    if (opts.drops) applyDropOffsets();
    if (opts.incoming) applySwapOffsets(opts.incoming.a, opts.incoming.b);
    syncTiles();
    if (hadFocus) {
      const el = tileAt(clamp(ui.focusIndex, 0, N - 1));
      if (el) { try { el.focus({ preventScroll: true }); } catch (err) { /* ignored */ } }
    }
  }

  const BLOCKS = {
    row: { name: 'ROW BLOCK', clears: 'its whole row' },
    col: { name: 'COLUMN BLOCK', clears: 'its whole column' },
    bomb: { name: 'BOMB', clears: 'the tiles around it' }
  };

  /** What was ready at the last look, so each thing flashes once when it fills and not again every turn. */
  let shownReady = new Set();

  /** A power, a skill or the eruption that has just become ready flashes on its button. */
  function flashReady() {
    const { hero, skills } = state.player, acts = [];
    if (E.canErupt(state, 'player')) acts.push({ key: 'erupt', usable: true, el: dom.eruptBtn, tone: 'fire' });
    if (!tutorial && known('path') && hero && hero.energy >= E.POWER_COST) {
      acts.push({ key: 'power', usable: E.canUsePower(state), el: $('.act--power', dom.pouch), tone: E.PATHS[hero.path].rune });
    }
    if (!tutorial && known('skills')) {
      skills.forEach((own, slot) => {
        const { energy, cost } = E.readSkill(state, 'player', slot);
        if (energy >= cost) acts.push({ key: own.id, usable: E.canUseSkill(state, 'player', slot), el: $$('.act--skill', dom.pouch)[slot], tone: E.SKILLS[own.id].rune });
      });
    }
    // A full one that cannot be used yet still gets its flash later.
    const fresh = acts.filter((act) => act.usable && !shownReady.has(act.key));
    shownReady = new Set(acts.filter((act) => act.usable || shownReady.has(act.key)).map((act) => act.key));
    fresh.forEach((act, i) => {
      const at = rectCenter(act.el), palette = COLOR_PARTICLE[act.tone];
      ringPulse(at.x, at.y, palette[0]);
      burstAt(at.x, at.y, palette, 22, 0.9);
      // Neighbouring buttons: each label sits above the last.
      floatText(at.x, at.y - 30 - i * 18, 'READY!', act.tone, 'sm');
    });
    if (fresh.length) playSfx('ready');
  }

  /** Selection, land and lock marks. */
  function syncTiles() {
    updateErupt();
    renderPouch();
    dom.board.classList.toggle('is-stunned', state.phase === 'idle' && state.player.stunned);
    // Land just taken is shown locked to whoever it blocks: you now, or the monster on its turn.
    const guards = state.phase === 'idle' ? E.lockedFor(state, 'player') : state.phase === 'enemy' ? E.lockedFor(state, 'enemy') : [];
    $$('.tile', dom.board).forEach((el, i) => {
      const color = state.board[i], owner = state.land[i], isLocked = guards.includes(i), isSel = selected === i;
      el.classList.toggle('is-selected', isSel);
      el.classList.toggle('is-yours', owner === 1);
      el.classList.toggle('is-foes', owner === 2);
      el.classList.toggle('is-guarded', isLocked);
      el.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      el.setAttribute('aria-label', E.COLOR_META[color].label + (state.specials[i] ? ' ' + BLOCKS[state.specials[i]].name.toLowerCase() : ' rune') + ', row ' + (Math.floor(i / COLS) + 1) + ', column ' + (i % COLS + 1) +
        (owner === 1 ? ', your land' : owner === 2 ? ', monster land' : '') + (isLocked ? ', locked this turn' : ''));
    });
  }

  function setTurnPhase(phase, title, sub) {
    dom.turnBar.dataset.phase = phase;
    dom.turnTitle.textContent = title;
    dom.turnSub.textContent = sub;
  }

  function showYourTurn() {
    const p = state.player;
    if (tutorial) { setTurnPhase('idle', 'PRACTICE', lessonNow().title); return; }
    setTurnPhase('idle', p.encore === 2 ? 'SECOND SWAP' : p.stunned ? 'STUNNED' : p.chilled && clockOn() ? 'CHILLED' : 'YOUR TURN',
      p.encore === 1 ? 'TWO SWAPS THIS TURN' : p.stunned ? 'NO ATTACK RUNES THIS TURN' : p.chilled && clockOn() ? 'HALF THE TIME. HURRY!' : E.fury(state) > 1 ? 'FURY +' + Math.round((E.fury(state) - 1) * 100) + '%: BOTH HIT HARDER' : 'MAKE A MATCH');
  }

  function setChain(wave) {
    if (wave >= 2) {
      dom.chainMeter.hidden = false;
      dom.chainMeter.innerHTML = 'CHAIN <b>×' + wave + '</b>';
    } else {
      dom.chainMeter.hidden = true;
    }
  }

  function renderAll() {
    if (!state) return;
    document.body.classList.remove('is-enemy-turn');
    if (!titleMode) renderScene();
    setEnemyTurnIndicator(null);
    lockBoard(false);
    updateHeader();
    renderEnemy();
    renderPlayer();
    renderCodex();
    renderBoard();
    updateLand();
    renderAuras();
    dom.playerSprite.disabled = !known('path') || !!tutorial;
    renderCombatLog();
    if (state.phase === 'training') setTurnPhase('cleared', 'RIFT CLEARED', 'CLAIM YOUR SPOILS');
    else if (state.phase === 'defeat') setTurnPhase('defeat', 'RIFT LOST', 'THE LIGHT ENDURES');
    else if (state.phase === 'enemy') setTurnPhase('enemy', 'MONSTER TURN', 'READING THE SHARED GRID');
    else if (state.phase === 'resolving') setTurnPhase('resolving', 'RESOLVING YOUR RUNES', 'CHAIN THE LIGHT');
    else setTurnPhase('idle', 'YOUR TURN', 'MAKE A MATCH');
    setChain(0);
    fitMobileBoard();
  }

  // ---------------------------------------------------------------------------
  // Logging
  // ---------------------------------------------------------------------------
  function pushLog(type, text) {
    if (!state) return;
    if (!Array.isArray(state.logs)) state.logs = [];
    state.logs.push({ type: type || 'system', text: String(text) });
    if (state.logs.length > 14) state.logs = state.logs.slice(-14);
    renderCombatLog();
  }

  /** One plain sentence per effect. */
  function logEffect(ev) {
    const foe = ev.actor === 'enemy', who = foe ? state.enemy.name : 'You';
    const s = foe ? 's' : '', target = foe ? 'you' : state.enemy.name;
    if (ev.type === 'erupt') {
      pushLog(foe ? 'enemy' : 'good', who + ' erupt' + s + ' with ' + ev.tiles + ' land and hit' + s + ' ' + target + ' for ' + ev.damage +
        (ev.missed ? ' (missed)' : ev.blocked > 0 ? ' (' + ev.blocked + ' blocked)' : '') + spikesNote(ev) + '.');
    } else if (E.ATTACK_COLORS.includes(ev.color)) {
      const notes = [];
      if (ev.chain) notes.push('chain, half strength');
      if (ev.shocked) notes.push('frosted, double damage');
      if (ev.effect) notes.push(EFFECT_TEXT[ev.effect].log + (ev.effect === 'burn' ? ' for ' + state[ev.actor === 'player' ? 'enemy' : 'player'].burn.turns + ' turns' : ''));
      if (ev.affinity) notes.push(ev.affinity === 'weak' ? 'weak spot' : 'resisted');
      if (ev.power > 0) notes.push('+' + Math.round(ev.power * 100) + '% power');
      if (ev.landTiles > 0) notes.push('+' + Math.round(ev.landTiles * E.landBonus(ev.actor === 'player' ? state.player.perks.roots || 0 : 0) * 100) + '% land');
      if (ev.missed) notes.push('missed');
      if (ev.returned) notes.push('spikes return ' + ev.returned);
      if (ev.smashed) notes.push('ward smashed');
      if (ev.blocked > 0) notes.push(ev.blocked + ' blocked');
      pushLog(ev.color, who + ' hit' + s + ' ' + target + ' with ' + E.COLOR_META[ev.color].label + (ev.added ? ' from a block' : ' ×' + ev.n) +
        ' for ' + ev.damage + (notes.length ? ' (' + notes.join(', ') + ')' : '') + '.');
    } else if (ev.color === 'heal') {
      pushLog('heal', who + ' heal' + s + ' ' + ev.amount + ' HP' + (ev.added ? ' from a block' : '') + '.');
    } else {
      pushLog(ev.color, who + (ev.improved ? ' raise' : ' keep') + s + ' ' + (ev.color === 'ward' ? 'a ' + Math.round(ev.value * 100) + '% ward.' : '+' + Math.round(ev.value * 100) + '% power.'));
    }
  }

  // ---------------------------------------------------------------------------
  // Input + hints
  // ---------------------------------------------------------------------------
  function stopHintTimer() {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
  }
  function clearHintTimer() {
    stopHintTimer();
    clearHintClasses();
  }
  function clearHintClasses() {
    hintCells.forEach((i) => { const el = tileAt(i); if (el) el.classList.remove('is-hint'); });
    hintCells = [];
    dom.eruptBtn.classList.remove('is-hint');
  }
  function showHint(move) {
    if (!move || selected !== null) return;
    if (move.erupt) { dom.eruptBtn.classList.add('is-hint'); return; }
    hintCells = [move.a, move.b];
    hintCells.forEach((i) => tileAt(i).classList.add('is-hint'));
  }

  /** While the player thinks, a rune here and there makes a small move of its own. */
  function stirRune() {
    if (REDUCED || titleMode || activeModal || document.hidden || locked || !state || state.phase !== 'idle' || selected !== null ||
      hintCells.length || dom.eruptBtn.classList.contains('is-hint')) return;
    retrigger(tileAt(Math.floor(Math.random() * N)), 'is-idle', 800);
  }

  /** Without the clock, suggest a good swap after a pause. With it, see runClock. */
  function scheduleHint() {
    clearHintTimer();
    if (tutorial) { showHint(lessonNow().move); return; }
    if (clockOn()) return;
    hintTimer = setTimeout(() => {
      hintTimer = null;
      if (!locked && state && state.phase === 'idle') showHint(E.choosePlayerMove(state));
    }, 6200);
  }

  // ---------------------------------------------------------------------------
  // Tile card: what a rune does, for a resting mouse
  // ---------------------------------------------------------------------------
  let cardTimer = null;
  /** The skill or item whose card is open: the next tap uses it. */
  let armed = null;

  function hideTileCard() {
    clearTimeout(cardTimer);
    armed = null;
    dom.tileCard.hidden = true;
    $$('.tile.is-aimed', dom.board).forEach((el) => el.classList.remove('is-aimed'));
  }

  function tileCardHTML(i) {
    const color = state.board[i], meta = E.COLOR_META[color], sizes = [3, 4, 5];
    const row = (label, cells) => '<tr><th>' + label + '</th>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>';
    const effect = known('effects') && E.EFFECT_OF[color], hex = state.player.perks.hex || 0;
    const kind = state.specials[i], owner = state.land[i];
    const notes = [];
    if (kind) {
      notes.push(['gold', BLOCKS[kind].name, 'Swap it into a match of any colour. It adds ' + meta.label.toLowerCase() + ' as a match of 3 and clears ' + BLOCKS[kind].clears + ', each rune at double strength. The monster cannot set it off.']);
    }
    if (E.lockedFor(state, 'player').includes(i)) notes.push(['foe', 'LOCKED', 'Free again next turn.']);
    else if (owner === 2) notes.push(['foe', 'ENEMY LAND', 'Your match needs one tile outside it.']);
    if (owner === 1) notes.push(['you', 'YOUR LAND', E.ATTACK_COLORS.includes(color) ? 'Adds ' + Math.round(E.landBonus(state.player.perks.roots || 0) * 100) + '% to an attack matched here.' : 'Counts towards an eruption.']);
    return '<div class="tile-card-head">' + P.tile(color) + '<b>' + esc(meta.label.toUpperCase()) + '</b></div>' +
      '<table>' + row('MATCH', sizes) + row(E.ATTACK_COLORS.includes(color) ? 'HITS' : runeAction(color).toUpperCase(), sizes.map((n) => effectValue(color, n))) +
      (effect ? row(effect.toUpperCase(), sizes.map((n) => Math.round(E.effectChance(color, n, hex) * 100) + '%')) : '') + '</table>' +
      '<p>' + esc(runeText(color)) + '</p>' +
      notes.map(([tone, title, text]) => '<p class="tile-card-note tile-card-note--' + tone + '"><b>' + title + '</b> ' + text + '</p>').join('');
  }

  /** Beside the board, else above or below it. In a tiny window, at the end away from the rune. */
  function showTileCard(i) {
    // While runes are moving, the state is ahead of what the screen shows.
    if (!state || state.phase !== 'idle' || locked || activeModal || titleMode || dragState) return;
    const card = dom.tileCard, frame = dom.boardFrame.getBoundingClientRect(), at = tileCenter(i);
    card.innerHTML = tileCardHTML(i);
    card.hidden = false;
    const w = card.offsetWidth, h = card.offsetHeight, gap = 8;
    const right = frame.right + gap, left = frame.left - gap - w;
    const fitsRight = right + w <= window.innerWidth, fitsLeft = left >= 0;
    const beside = fitsRight || fitsLeft;
    const onRight = fitsRight && (at.x >= frame.left + frame.width / 2 || !fitsLeft);
    const above = frame.top - gap - h, below = frame.bottom + gap, lowest = window.innerHeight - h - gap;
    const top = above >= 0 ? above : below <= lowest ? below : at.y > frame.top + frame.height / 2 ? gap : lowest;
    card.style.left = (beside ? (onRight ? right : left) : clamp(at.x - w / 2, gap, Math.max(gap, window.innerWidth - w - gap))) + 'px';
    card.style.top = (beside ? clamp(at.y - h / 2, gap, Math.max(gap, window.innerHeight - h - gap)) : top) + 'px';
    if (state.specials[i]) E.blastCells(state.specials, [i], E.lockedFor(state, 'player')).concat(i).forEach((k) => tileAt(k).classList.add('is-aimed'));
  }

  /** Above its button. The first tap opens it, or a resting mouse does. */
  function showPouchCard(button) {
    hideTileCard();
    if (!state || activeModal || titleMode) return;
    const { kind, slot } = button.dataset, entry = pouchEntry(kind, Number(slot)), card = dom.tileCard;
    const ready = state.phase === 'idle' && !locked && entry.usable;
    card.innerHTML = '<div class="tile-card-head">' + entry.art + '<b>' + esc(entry.name.toUpperCase()) + '</b></div><p>' + esc(entry.desc) + '</p>' +
      '<p class="tile-card-note tile-card-note--' + (ready ? 'you' : 'foe') + '">' + (ready ? '<b>PRESS TO USE</b> It does not cost your turn.' : esc(entry.why || 'Wait for your turn.')) + '</p>';
    card.hidden = false;
    const at = button.getBoundingClientRect(), w = card.offsetWidth;
    card.style.left = clamp(at.right - w, 8, Math.max(8, window.innerWidth - w - 8)) + 'px';
    card.style.top = Math.max(8, at.top - 8 - card.offsetHeight) + 'px';
    armed = kind + slot;
  }

  function onPouchHover(e) {
    const button = e.target.closest('.act');
    if (e.pointerType === 'mouse' && button && button.dataset.kind !== 'bag' && armed !== button.dataset.kind + button.dataset.slot) showPouchCard(button);
  }

  function onPouchClick(e) {
    const button = e.target.closest('.act');
    if (!button) return;
    const { kind, slot } = button.dataset;
    if (kind === 'bag') { playSfx('click'); hideTileCard(); bagOpen = !bagOpen; renderPouch(); return; }
    if (armed !== kind + slot) { playSfx('select'); showPouchCard(button); return; }
    usePouch(kind, Number(slot));
  }

  function onBoardHover(e) {
    if (e.pointerType !== 'mouse') return;
    const tile = e.target.closest('.tile');
    hideTileCard();
    if (tile) cardTimer = setTimeout(showTileCard, 350, Number(tile.dataset.index));
  }

  // ---------------------------------------------------------------------------
  // Turn clock
  // ---------------------------------------------------------------------------
  const CLOCK_WARNING = 5000;
  /** The clock starts with the second realm, and can be switched off. */
  const clockOn = () => timerOn && known('insight');

  function stopClock() {
    if (clock) cancelAnimationFrame(clock.frame);
    clock = null;
    dom.turnClock.hidden = dom.turnClockBar.hidden = true;
    dom.turnBar.classList.remove('is-urgent');
  }

  function startClock() {
    stopClock();
    if (!clockOn() || tutorial) return;
    const total = E.turnSeconds(state) * 1000;
    clock = { total, left: total, last: performance.now(), frame: 0 };
    dom.turnClock.hidden = dom.turnClockBar.hidden = false;
    runClock(clock.last);
  }

  /** Counts down between frames, so it stands still in a hidden tab or behind a menu. */
  function runClock(now) {
    const before = clock.left;
    if (!activeModal && !titleMode) clock.left = Math.max(0, before - clamp(now - clock.last, 0, 100));
    clock.last = now;
    dom.turnClock.textContent = (clock.left / 1000).toFixed(2);
    dom.turnClockBar.style.transform = 'scaleX(' + (clock.left / clock.total) + ')';
    const passed = (ms) => before > ms && clock.left <= ms;
    if (passed(CLOCK_WARNING)) {
      dom.turnBar.classList.add('is-urgent');
      // Any possible swap, not the best one: a lifeline rather than an answer.
      const moves = E.legalMoves(state, 'player');
      clock.hint = moves.length ? moves[Math.floor(Math.random() * moves.length)] : { erupt: true };
    }
    // Taps and refused swaps clear the hint, so bring it back once the board is free.
    if (clock.hint && !locked && !hintCells.length && !dom.eruptBtn.classList.contains('is-hint')) showHint(clock.hint);
    if (passed(CLOCK_WARNING) || passed(CLOCK_WARNING / 2)) playSfx('select');
    // A refused swap may still be bouncing back; let it finish first.
    if (clock.left <= 0 && !locked) { passPlayerTurn('TIME\'S UP!'); return; }
    clock.frame = requestAnimationFrame(runClock);
  }

  function setTimerOn(on) {
    timerOn = on;
    lsSet(TIMER_KEY, on ? '1' : '0');
    updateTimerToggle();
    if (state && state.phase === 'idle' && !titleMode && !rulesOnboarding) { startClock(); scheduleHint(); }
  }

  function updateTimerToggle() {
    dom.timerToggle.textContent = 'TURN TIMER: ' + (timerOn ? 'ON' : 'OFF');
    dom.timerToggle.setAttribute('aria-pressed', timerOn ? 'true' : 'false');
  }

  const stuck = () => !E.legalMoves(state, 'player').length && !E.canErupt(state, 'player');

  /** No swap left: new runes fall in, and the turn goes on. Returns false if another run was started meanwhile. */
  async function dealIfStuck() {
    const run = state;
    if (!E.freshRunes(state, newRng())) return true;
    locked = true;
    showCallout('NEW RUNES!', 'gold', 'No swap was left');
    pushLog('system', 'No swap was left, so new runes fell in.' + ' Land stays.');
    playSfx('shuffle');
    renderBoard({ drops: new Array(N).fill(ROWS) });
    updateIntent();
    await wait(T(700));
    return state === run;
  }

  /** The player may act now. With nothing to play, the turn passes at once. */
  async function openTurn() {
    if (!(await dealIfStuck())) return;
    saveState();
    if (stuck()) { passPlayerTurn('NO MOVES'); return; }
    locked = false;
    flashReady();
    retrigger(dom.turnBar, 'is-fresh', 700);
    startClock();
    scheduleHint();
  }

  function handleTap(idx) {
    if (locked || !state || state.phase !== 'idle') return;
    if (idx < 0 || idx >= N) return;
    if (selected === null) {
      selected = idx;
      playSfx('select');
      syncTiles();
      return;
    }
    if (selected === idx) {
      selected = null;
      playSfx('click');
      syncTiles();
      return;
    }
    if (E.areAdjacent(selected, idx)) {
      const a = selected;
      selected = null;
      dragState = null;
      syncTiles();
      attemptSwap(a, idx);
      return;
    }
    selected = idx;
    playSfx('select');
    syncTiles();
  }

  function onBoardPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest('.tile') : null;
    if (!target || !dom.board.contains(target)) return;
    if (locked || !state || state.phase !== 'idle') return;
    const idx = Number(target.getAttribute('data-index'));
    if (!Number.isFinite(idx)) return;
    ui.focusIndex = idx;
    if (!tutorial) clearHintTimer(); // a lesson keeps its runes glowing
    dragState = { idx, x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false };
    try { dom.board.setPointerCapture(e.pointerId); } catch (err) { /* pointer capture is optional */ }
    handleTap(idx);
  }

  function onBoardPointerMove(e) {
    if (!dragState || dragState.moved || e.pointerId !== dragState.pointerId) return;
    if (locked || selected !== dragState.idx) return;
    const dx = e.clientX - dragState.x, dy = e.clientY - dragState.y;
    if (Math.sqrt(dx * dx + dy * dy) < 18) return;
    dragState.moved = true;
    const idx = dragState.idx;
    const col = idx % COLS, row = Math.floor(idx / COLS);
    let target = -1;
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx > 0 && col + 1 < COLS) target = idx + 1;
      else if (dx < 0 && col > 0) target = idx - 1;
    } else {
      if (dy > 0 && row + 1 < ROWS) target = idx + COLS;
      else if (dy < 0 && row > 0) target = idx - COLS;
    }
    if (target < 0 || !E.areAdjacent(idx, target)) return;
    dragState = null;
    selected = null;
    syncTiles();
    attemptSwap(idx, target);
  }

  function onBoardPointerEnd(e) {
    if (dragState && e && e.pointerId === dragState.pointerId) dragState = null;
  }

  function onBoardClick(e) {
    // Pointer input is handled on pointerdown. detail === 0 means keyboard or AT activation.
    if (e.detail !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest('.tile') : null;
    if (!target) return;
    const idx = Number(target.getAttribute('data-index'));
    if (!Number.isFinite(idx)) return;
    ui.focusIndex = idx;
    if (!tutorial) clearHintTimer(); // a lesson keeps its runes glowing
    handleTap(idx);
  }

  function onBoardKeyDown(e) {
    if (!e.target || !e.target.closest) return;
    const target = e.target.closest('.tile');
    if (!target) return;
    const idx = Number(target.getAttribute('data-index'));
    let next = -1;
    if (e.key === 'ArrowLeft') next = idx % COLS > 0 ? idx - 1 : idx;
    else if (e.key === 'ArrowRight') next = idx % COLS < COLS - 1 ? idx + 1 : idx;
    else if (e.key === 'ArrowUp') next = idx - COLS >= 0 ? idx - COLS : idx;
    else if (e.key === 'ArrowDown') next = idx + COLS < N ? idx + COLS : idx;
    else if (e.key === 'Escape' && selected !== null) {
      selected = null; syncTiles(); e.preventDefault(); return;
    }
    if (next >= 0 && next !== idx) {
      e.preventDefault();
      if (!tutorial) clearHintTimer();
      ui.focusIndex = next;
      const el = tileAt(next);
      if (el) el.focus({ preventScroll: true });
      syncTiles();
    }
  }

  // ---------------------------------------------------------------------------
  // Animations for individual effects
  // ---------------------------------------------------------------------------
  const matchName = (ev) => (ev.added ? 'ADDS ' + E.COLOR_META[ev.color].label.toUpperCase() : E.COLOR_META[ev.color].name + ' ×' + ev.n);

  async function presentAttack(cells, ev) {
    const foe = ev.actor === 'enemy';
    const from = clusterCenter(cells), to = foe ? playerCenter() : enemyCenter();
    const palette = COLOR_PARTICLE[ev.color];
    const big = ev.shocked || ev.n >= 5;
    playSfx(COLOR_SOUND[ev.color]);
    sparkFx(ev.color, cells);
    if (ev.color === 'lightning') arcFx(cells);
    if (foe) retrigger(dom.enemyPortrait, 'is-attacking', 500);
    await wait(launchAttack(ev.color, from, to, attackSize(ev.actor, ev.n)));
    if (foe) hitPlayer(); else hitEnemy();
    playSfx('hit');
    shake(big ? 'lg' : 'sm');
    flashScreen(palette[0]);
    updateHud();
    burstAt(to.x, to.y, palette, (big ? 38 : 18) / (REDUCED ? 1 : 2), big ? 1.6 : 1);
    if (!ev.missed) landFx(ev.color, to, attackSize(ev.actor, ev.n));
    hitText(ev.actor, ev, ev.damage, ev.color, big ? 'big' : '');
    if (ev.blocked > 0) floatText(to.x + (foe ? -46 : 46), to.y + 4, 'BLOCKED ' + ev.blocked, 'ward', 'sm');
    if (ev.effect) {
      floatText(to.x, to.y + 26, EFFECT_TEXT[ev.effect].label, EFFECT_TEXT[ev.effect].color, 'sm');
      playSfx(ev.effect);
    }
    const tag = ev.missed ? 'MISSED' : ev.effect ? EFFECT_TEXT[ev.effect].label : ev.smashed ? 'WARD SMASHED' : ev.shocked ? 'FROSTED: DOUBLE DAMAGE' : ev.affinity === 'weak' ? 'WEAK SPOT' :
      ev.affinity === 'resist' ? 'RESISTED' : ev.power > 0 ? 'POWERED UP' : ev.landTiles ? 'HOME GROUND' : '';
    showCallout(matchName(ev), ev.color,
      (foe ? state.enemy.name + ' · ' : '') + ev.damage + ' damage' + (tag ? ' · ' + tag : ''));
    await wait(T(380));
  }

  async function presentSupport(cells, ev) {
    const foe = ev.actor === 'enemy';
    const from = clusterCenter(cells), to = foe ? enemyCenter() : playerCenter();
    const palette = COLOR_PARTICLE[ev.color];
    const text = ev.color === 'heal' ? (ev.amount > 0 ? '+' + ev.amount + ' HP' : 'HP FULL')
      : ev.color === 'ward' ? 'WARD ' + Math.round(ev.value * 100) + '%' : 'POWER +' + Math.round(ev.value * 100) + '%';
    playSfx(COLOR_SOUND[ev.color]);
    sparkFx(ev.color, cells);
    if (REDUCED) ringPulse(from.x, from.y, palette[0]);
    burstAt(from.x, from.y, palette, REDUCED ? 18 : 8, 0.85);
    landFx(ev.color, to, Math.min(3, ev.n - 3));
    if (ev.color === 'ward') { if (foe) enemyWardFlash(); else wardFlash(); }
    floatText(to.x, to.y - 8, text, ev.color, ev.color === 'heal' ? '' : 'sm');
    showCallout(matchName(ev), ev.color, (foe ? state.enemy.name + ' · ' : '') + text);
    updateHud();
    await wait(T(340));
  }

  async function presentLand(step) {
    updateLand();
    syncTiles();
    if (!step.captured.length) return;
    const foe = step.actor === 'enemy', to = foe ? playerCenter() : enemyCenter();
    step.captured.forEach((i) => tileAt(i).classList.add('is-captured'));
    playSfx('clear');
    await wait(T(260));
    if (foe) hitPlayer(); else hitEnemy();
    updateHud();
    floatText(to.x, to.y - 22, '-' + step.damage, 'white', '');
    showCallout('LAND CAPTURED', foe ? 'fire' : 'gold', (foe ? state.enemy.name + ' · ' : '') + step.captured.length +
      (step.captured.length === 1 ? ' tile · ' : ' tiles · ') + step.damage + ' damage');
    pushLog(foe ? 'enemy' : 'good', (foe ? state.enemy.name + ' captures ' : 'You capture ') + step.captured.length + ' enclosed ' +
      (step.captured.length === 1 ? 'tile' : 'tiles') + ' for ' + step.damage + ' damage.');
    await wait(T(480));
  }

  /** One of the player's special blocks goes off: each swept rune fires in turn, then the total lands at once. */
  async function presentBlast(step) {
    const target = enemyCenter(), self = playerCenter();
    step.cells.forEach((i) => tileAt(i).classList.add('is-matched'));
    playSfx('super');
    shake('sm');
    await wait(T(160));
    for (const i of step.cells) {
      const color = state.board[i], at = tileCenter(i), palette = COLOR_PARTICLE[color];
      tileAt(i).classList.add('is-firing');
      burstAt(at.x, at.y, palette, 6, 0.7);
      sparkFx(color, [i]);
      beamFx(at, E.ATTACK_COLORS.includes(color) ? target : self, palette[0]);
      playSfx('select');
      await wait(T(55));
    }
    const won = [];
    if (step.damage || step.missed) won.push([step.missed ? 'MISSED' : step.damage + ' DAMAGE', 'white']);
    if (step.healed) won.push(['+' + step.healed + ' HP', 'heal']);
    if (step.ward) won.push(['WARD ' + Math.round(step.ward * 100) + '%', 'ward']);
    if (step.power) won.push(['POWER +' + Math.round(step.power * 100) + '%', 'power']);
    if (step.damage || step.missed) {
      hitEnemy();
      shake('lg');
      burstAt(target.x, target.y, ['#ffffff', '#ffd348', '#ff8a3d'], 30, 1.4);
      hitText('player', step, step.damage, 'white', 'big');
    }
    won.filter(([, tone]) => tone !== 'white').forEach(([text, tone], k) => floatText(self.x, self.y - 14 + k * 20, text, tone, 'sm'));
    if (step.ward) wardFlash();
    updateHud();
    const total = won.map(([text]) => text).join(' · ') || 'Nothing more to gain';
    showCallout('BLAST ×' + step.cells.length + '!', 'gold', total);
    pushLog('good', 'You set off ' + step.cells.length + ' more runes: ' + total.toLowerCase() + spikesNote(step) + '.');
    await wait(T(620));
    step.cells.forEach((i) => tileAt(i).classList.remove('is-firing'));
  }

  /** The monster attacks through the Fire Wall. */
  async function presentScorch(ev) {
    const foe = enemyCenter(), you = playerCenter();
    retrigger(dom.enemyPortrait, 'is-scorched', 500);
    hitEnemy();
    playSfx('burn');
    burstAt(foe.x, foe.y + 20, COLOR_PARTICLE.fire, 26, 1.2);
    floatText(foe.x, foe.y - 22, 'WALL -' + ev.damage, 'fire', '');
    if (ev.healed) floatText(you.x, you.y - 8, '+' + ev.healed, 'heal', '');
    pushLog('fire', 'Your Fire Wall burns ' + state.enemy.name + ' for ' + ev.damage + (ev.healed ? ' and heals you for ' + ev.healed : '') + '.');
    updateHud();
    await wait(T(420));
  }

  /** What a hit says over its target: the damage, or why there was none. */
  function hitText(actor, ev, amount, tone, size) {
    const foe = actor === 'enemy', to = foe ? playerCenter() : enemyCenter(), shielded = foe && !amount && !ev.missed && state.player.aegis > 0;
    floatText(to.x, to.y - 22, ev.missed ? 'MISS!' : shielded ? 'AEGIS!' : '-' + amount, shielded ? 'gold' : ev.missed ? 'white' : tone, size);
    if (shielded) playSfx('block');
    if (ev.returned) spikesBack(actor, ev.returned);
  }

  /** Spikes give part of a hit back to whoever struck. */
  function spikesBack(actor, damage) {
    const foe = actor === 'enemy', back = foe ? enemyCenter() : playerCenter();
    if (foe) hitEnemy(); else hitPlayer();
    playSfx('spikes');
    burstAt(back.x, back.y, COLOR_PARTICLE.ward, 16, 1);
    floatText(back.x, back.y - 18, 'SPIKES -' + damage, 'ward', '');
  }
  const spikesNote = (ev) => (ev.returned ? ', and spikes return ' + ev.returned : '');

  /** All of a duelist's land goes up in one hit. */
  async function playEruption(actor) {
    const foe = actor === 'enemy', to = foe ? playerCenter() : enemyCenter();
    const palette = ['#ff8a3d', '#ff4165', '#ffd348', '#ffffff'];
    const hit = E.erupt(state, actor);
    if (hit.scorched) await presentScorch(hit.scorched);
    if (state[actor].hp <= 0) return;
    showCallout('ERUPTION!', 'super', (foe ? state.enemy.name + ' · ' : '') + hit.tiles + ' land');
    playSfx('enemyWarn');
    hit.cells.forEach((i) => tileAt(i).classList.add('is-firing'));
    hit.cells.forEach((i) => sparkFx('fire', [i]));
    await wait(T(420));
    hit.cells.filter((_, k) => k % 3 === 0).forEach((i) => beamFx(tileCenter(i), to, palette[i % 3]));
    playSfx('super');
    await wait(T(120));
    if (foe) hitPlayer(); else hitEnemy();
    shake('lg');
    flashScreen(palette[0]);
    hit.cells.forEach((i) => tileAt(i).classList.remove('is-firing'));
    syncTiles();
    updateHud();
    burstAt(to.x, to.y, palette, 48, 1.8);
    hitText(actor, hit, hit.damage, 'fire', 'big');
    if (hit.blocked > 0) floatText(to.x + (foe ? -46 : 46), to.y + 4, 'BLOCKED ' + hit.blocked, 'ward', 'sm');
    showCallout('ERUPTION!', 'super', (foe ? state.enemy.name + ' · ' : '') + (hit.missed ? 'It missed' : hit.damage + ' damage' + (hit.burning ? ' · BURNING' : '')));
    logEffect(hit);
    await wait(T(700));
  }

  /** Burn damage as a turn begins. Returns true if the duelist is tripped and loses the turn. */
  async function presentTurnStart(actor) {
    const wasDoomed = state[actor].doom, start = E.startTurn(state, actor), { burn, healed, tripped } = start;
    if (healed) {
      const at = playerCenter();
      floatText(at.x, at.y + 18, '+' + healed, 'heal', '');
      pushLog('heal', 'Wellspring heals you for ' + healed + '.');
      playSfx('heal');
      updateHud();
    }
    const foe = actor === 'enemy', to = foe ? enemyCenter() : playerCenter();
    if (wasDoomed && !state[actor].doom) await presentDoom(foe, start.doom);
    if (start.echo) await presentAftershock(start.echo);
    if (start.blast) await presentBackdraft(start.blast);
    if (!burn) { updateHud(); return tripped; }
    if (foe) hitEnemy(); else hitPlayer();
    playSfx('hit');
    burstAt(to.x, to.y, COLOR_PARTICLE.fire, 14, 0.8);
    floatText(to.x, to.y - 22, 'BURN -' + burn, 'fire', '');
    pushLog('fire', (foe ? state.enemy.name + ' burns' : 'You burn') + ' for ' + burn + '.');
    updateHud();
    await wait(T(420));
    return tripped;
  }

  async function enemyDefeatFx() {
    const target = enemyCenter();
    dom.enemyPortrait.classList.add('is-defeated');
    playSfx('victory');
    flashScreen('#ffe9a6');
    shake('lg');
    burstAt(target.x, target.y, ['#ffe04b', '#ff4165', '#2ca9ff', '#45e187', '#ffffff'], 48, 1.6);
    burstAt(target.x, target.y, ['#fff5d8', '#ffd348'], 22, 2.1);
    await wait(T(360));
  }

  /** A skill goes off, for either duelist. The state has already changed. */
  async function presentSkill(ev) {
    const foe = ev.actor === 'enemy', skill = E.SKILLS[ev.id], who = foe ? state.enemy.name : 'You';
    const self = foe ? enemyCenter() : playerCenter(), palette = COLOR_PARTICLE[skill.rune];
    const n = ev.cells.length, tiles = n + (n === 1 ? ' tile' : ' tiles');
    const text = {
      ooze: tiles + ' taken', ignite: n + ' runes turn to fire', drain: 'Ward and power stolen', rush: 'Two swaps this turn',
      bramble: tiles + ' locked to ' + (foe ? 'you' : 'the monster'), snap: foe ? 'You are chilled: half the time' : 'The monster is chilled',
      harden: 'Ward ' + Math.round(state[ev.actor].ward * 100) + '%', blizzard: n + ' runes turn to ice', quake: tiles + ' of land broken',
      regrow: '+' + ev.amount + ' HP', hex: (foe ? 'Your' : 'The monster\'s') + ' next hit is halved', shackles: 'A row is locked to ' + (foe ? 'you' : 'the monster'),
      spikes: 'Returns half of the next hit', screech: (foe ? 'Your' : 'The monster\'s') + ' charge is halved', boulder: (ev.missed ? 'It missed' : ev.amount + ' damage') + ', a column smashed',
      doom: 'Strikes in two turns', veil: 'The next hit misses',
      meltdown: (foe ? 'You are' : 'The monster is') + ' burning', siphon: ev.missed ? 'It missed' : ev.amount + ' health drained', step: tiles + ' of land stolen'
    }[ev.id];
    showCallout(skill.name.toUpperCase() + '!', foe ? 'fire' : 'gold', who + ' · ' + text);
    pushLog(foe ? 'enemy' : 'good', who + (foe ? ' uses ' : ' use ') + skill.name + ': ' + text.toLowerCase() + spikesNote(ev) + '.');
    playSfx(CS.SFX[ev.id] ? ev.id : foe ? 'enemyWarn' : 'super');
    shake('sm');
    burstAt(self.x, self.y, palette, 24, 1.2);
    if (foe) retrigger(dom.enemyPortrait, 'is-attacking', 500);
    const rival = foe ? playerCenter() : enemyCenter();
    if (['drain', 'siphon'].includes(ev.id)) beamFx(rival, self, palette[0]);
    if (ev.id === 'snap' || ev.id === 'blizzard') launchAttack('water', self, rival, 1);
    if (ev.id === 'harden') { if (foe) enemyWardFlash(); else wardFlash(); }
    if (ev.id === 'siphon') {
      if (foe) hitPlayer(); else hitEnemy();
      hitText(ev.actor, ev, ev.amount, 'heal', 'big');
    }
    if (ev.id === 'regrow') {
      popFx('sprout', self.x, self.y);
      floatText(self.x, self.y - 14, '+' + ev.amount, 'heal', 'big');
    }
    if (ev.id === 'hex') popFx('hex', rival.x, rival.y);
    if (ev.id === 'screech') [0, 90, 180].forEach((ms) => setTimeout(ringPulse, T(ms), self.x, self.y, palette[1]));
    if (ev.id === 'doom') popFx('doom', rival.x, rival.y - 30);
    if (ev.id === 'veil') popFx('mist', self.x, self.y);
    if (ev.id === 'spikes') popFx('spikes', self.x, self.y);
    if (ev.id === 'boulder') {
      const over = tileCenter(ev.cells.length ? ev.cells[0] : 3);
      fly(shot('boulder'), [[self.x, self.y, 0.5, 0], [over.x, over.y - 90, 1.2, 3], [rival.x, rival.y, 1.4, 7]], T(420));
      await wait(T(400));
      if (foe) hitPlayer(); else hitEnemy();
      shake('lg');
      hitText(ev.actor, ev, ev.amount, 'bronze', 'big');
    }
    ev.cells.forEach((i) => beamFx(self, tileCenter(i), palette[0]));
    await wait(T(260));
    renderBoard();
    updateHud();
    ev.cells.forEach((i) => tileAt(i).classList.add('is-firing'));
    await wait(T(620));
    ev.cells.forEach((i) => tileAt(i).classList.remove('is-firing'));
  }

  // ---------------------------------------------------------------------------
  // Hero powers
  // ---------------------------------------------------------------------------
  /** One of the drawn effects in the stylesheet, centred on a point. size 1 to 3. */
  function popFx(kind, x, y, size) {
    const el = document.createElement('div');
    el.className = 'pop pop--' + kind;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--size', String(0.8 + 0.2 * (size || 1)));
    dom.fxLayer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  /** Damage from a power lands on the monster. */
  function landPower(ev, tone, tag) {
    const foe = enemyCenter();
    hitEnemy();
    playSfx('hit');
    shake('lg');
    flashScreen(COLOR_PARTICLE[tone][0]);
    burstAt(foe.x, foe.y, COLOR_PARTICLE[tone], 24 + 12 * Math.min(3, ev.level), 1 + 0.25 * Math.min(3, ev.level));
    hitText('player', ev, ev.damage, tone, 'big');
    if (tag) floatText(foe.x, foe.y + 26, tag, tone, 'sm');
  }

  /** The hero's power. It grows with its level, and the last choice adds a flourish of its own. */
  async function presentPower(ev) {
    const path = E.PATHS[ev.path], tone = path.rune, palette = COLOR_PARTICLE[tone], tier = Math.min(3, ev.level);
    const you = playerCenter(), foe = enemyCenter(), finale = state.player.hero.picks[2];
    const last = finale === undefined || finale === E.TALENT ? '' : path.forks[2][finale].name;
    showCallout(path.power.toUpperCase() + '!', tone, last || 'Level ' + ev.level);
    playSfx(ev.path);
    for (let i = 0; i < tier; i++) setTimeout(ringPulse, T(i * 90), you.x, you.y, palette[i]);
    burstAt(you.x, you.y, palette, 14 * tier, 1);
    await wait(T(260));
    let text = ev.damage + ' damage';
    if (ev.path === 'flame') {
      if (ev.blast) await presentBackdraft(ev.blast);
      await wait(launchAttack('fire', you, { x: foe.x, y: foe.y + 30 }, tier));
      updateHud();
      shake('sm');
      burstAt(foe.x, foe.y + 30, palette, 20 * tier, 1.2);
      text = state.enemy.wall.damage + ' damage each time it attacks';
      if (finale === 0) { playSfx('shelter'); popFx('dome', you.x, you.y, tier); }
      await wait(T(360));
    } else if (ev.path === 'frost') {
      ev.cells.forEach((i, k) => { if (!REDUCED) fly(shot('ice'), [[you.x, you.y, 0.3, 0], [tileCenter(i).x, tileCenter(i).y, 0.9, k]], 300, k * 18); });
      await wait(launchAttack('water', you, foe, tier));
      renderBoard();
      ev.cells.forEach((i) => tileAt(i).classList.add('is-freezing'));
      landPower(ev, tone, ev.shattered ? 'SHATTERED ×3' : 'CHILLED!');
      if (ev.shattered) { playSfx('shatter'); popFx('shards', foe.x, foe.y, tier); }
      if (finale === 0 && ev.dazed) { playSfx('freeze'); popFx('iceblock', foe.x, foe.y, tier); }
      updateHud();
      await wait(T(560));
      ev.cells.forEach((i) => tileAt(i).classList.remove('is-freezing'));
    } else if (ev.path === 'storm') {
      await wait(launchAttack('lightning', you, foe, tier));
      for (const i of ev.cells) {
        tileAt(i).classList.add('is-firing');
        launchAttack('lightning', tileCenter(i), foe, 0);
        hitEnemy();
        playSfx('stun');
        await wait(T(110));
      }
      landPower(ev, tone, ev.dazed ? 'STUNNED!' : ev.cells.length + (ev.cells.length === 1 ? ' JUMP' : ' JUMPS'));
      if (finale === 0 && ev.cells.length) {
        const button = $('.act--power', dom.pouch);
        playSfx('conduit');
        ev.cells.forEach((i) => { if (button) beamFx(tileCenter(i), rectCenter(button), palette[1]); });
        await wait(T(240));
      }
      if (finale === 1 && state.player.echo) popFx('cloud', foe.x, foe.y - 40, tier);
      renderBoard();
      updateHud();
      await wait(T(480));
    } else {
      popFx('slash', foe.x, foe.y, tier + (ev.doubled ? 1 : 0));
      if (last === 'Star Blade') { playSfx('starblade'); popFx('star', foe.x, foe.y, tier); }
      await wait(T(200));
      landPower(ev, tone, ev.doubled ? 'DOUBLED!' : ev.dazed ? 'TRIPPED!' : '');
      updateHud();
      if (state.player.hero.kept) {
        playSfx('executioner');
        popFx('blade', you.x, you.y, tier);
        floatText(you.x, you.y - 10, 'CHARGE KEPT', 'gold', '');
      }
      await wait(T(560));
    }
    showCallout(path.power.toUpperCase() + '!', tone, ev.missed ? 'It missed' : text);
    pushLog('good', 'You use ' + path.power + ': ' + (ev.missed ? 'it misses' : text) + spikesNote(ev) + '.');
    updateIntent();
  }

  async function presentAftershock(damage) {
    const foe = enemyCenter();
    playSfx('aftershock');
    launchAttack('lightning', { x: foe.x, y: -20 }, foe, 2);
    await wait(T(120));
    hitEnemy();
    shake('lg');
    flashScreen(COLOR_PARTICLE.lightning[0]);
    burstAt(foe.x, foe.y, COLOR_PARTICLE.lightning, 36, 1.4);
    floatText(foe.x, foe.y - 22, 'AFTERSHOCK -' + damage, 'lightning', '');
    pushLog('good', 'The aftershock strikes ' + state.enemy.name + ' for ' + damage + '.');
    updateHud();
    await wait(T(480));
  }

  async function presentBackdraft(damage) {
    const foe = enemyCenter();
    playSfx('backdraft');
    popFx('blaze', foe.x, foe.y, 3);
    await wait(T(200));
    hitEnemy();
    shake('lg');
    flashScreen(COLOR_PARTICLE.fire[0]);
    burstAt(foe.x, foe.y, COLOR_PARTICLE.fire, 56, 1.9);
    floatText(foe.x, foe.y - 22, 'BACKDRAFT -' + damage, 'fire', '');
    pushLog('good', 'Your Fire Wall bursts and hits ' + state.enemy.name + ' for ' + damage + '.');
    updateHud();
    await wait(T(520));
  }

  async function presentDoom(foe, damage) {
    const to = foe ? enemyCenter() : playerCenter(), saved = !foe && !damage;
    playSfx('doom');
    popFx('doom', to.x, to.y, 3);
    await wait(T(300));
    if (foe) hitEnemy(); else hitPlayer();
    if (saved) playSfx('block');
    shake('lg');
    burstAt(to.x, to.y, COLOR_PARTICLE.power, 44, 1.6);
    floatText(to.x, to.y - 22, saved ? 'BLOCKED!' : 'DOOM -' + damage, 'power', 'big');
    showCallout('DOOM!', foe ? 'gold' : 'fire', damage + ' damage');
    pushLog(foe ? 'good' : 'enemy', 'Doom strikes ' + (foe ? state.enemy.name : 'you') + ' for ' + damage + '.');
    updateHud();
    await wait(T(560));
  }

  async function presentItem(ev) {
    if (ev.failed) { playSfx('invalid'); showToast('No playable board is left to deal. You keep the scroll.'); return; }
    const item = E.ITEMS[ev.id], you = playerCenter(), foe = enemyCenter();
    const text = { potion: '+' + ev.amount + ' HP', flask: ev.missed ? 'It missed' : ev.amount + ' damage', scroll: 'Fresh board', aegis: 'Nothing can hurt you for 2 turns' }[ev.id];
    showCallout(item.name.toUpperCase() + '!', ev.id === 'potion' ? 'green' : 'gold', text);
    pushLog('good', 'You use a' + (ev.id === 'aegis' ? 'n ' : ' ') + item.name + ': ' + text + spikesNote(ev) + '.');
    if (ev.id === 'potion') {
      playSfx('heal');
      burstAt(you.x, you.y, COLOR_PARTICLE.heal, 26, 1);
      floatText(you.x, you.y - 14, text, 'heal', 'big');
    } else if (ev.id === 'flask') {
      beamFx(you, foe, COLOR_PARTICLE.fire[0]);
      await wait(T(140));
      playSfx('hit');
      hitEnemy();
      shake('lg');
      burstAt(foe.x, foe.y, COLOR_PARTICLE.fire, 36, 1.5);
      hitText('player', ev, ev.amount, 'fire', 'big');
    } else if (ev.id === 'aegis') {
      playSfx('aegis');
      popFx('dome', you.x, you.y, 3);
      flashScreen('#ffd35a');
      burstAt(you.x, you.y, ['#ffd35a', '#fff18a', '#ffffff'], 40, 1.4);
    } else {
      playSfx('shuffle');
      renderBoard({ drops: new Array(N).fill(ROWS) });
      updateIntent();
    }
    updateHud();
    await wait(T(520));
  }

  /** Use a skill or an item. The turn and its clock go on. */
  async function usePouch(kind, slot) {
    if (locked || !state || state.phase !== 'idle' || tutorial) return;
    if (!pouchEntry(kind, slot).usable) { playSfx('invalid'); return; }
    clearHintTimer();
    selected = null;
    dragState = null;
    locked = true;
    hideTileCard();
    bagOpen = false;
    const rng = newRng();
    if (kind === 'power') await presentPower(E.usePower(state, rng));
    else if (kind === 'skill') await presentSkill(E.useSkill(state, 'player', slot, rng));
    else await presentItem(E.useItem(state, slot, rng));
    if (await fightOver()) return;
    if (!(await dealIfStuck())) return;
    saveState();
    if (stuck()) { passPlayerTurn('NO MOVES'); return; }
    // The swap the clock pointed out may be gone.
    if (clock) clock.hint = null;
    locked = false;
    showYourTurn();
    syncTiles();
    flashReady();
    scheduleHint();
  }

  /** A tripped duelist loses the turn. */
  async function presentTrip(actor) {
    const foe = actor === 'enemy';
    E.skipTurn(state, actor);
    setTurnPhase(foe ? 'enemy' : 'resolving', foe ? 'MONSTER TRIPPED' : 'TRIPPED', 'THE TURN IS LOST');
    showCallout('TRIPPED!', foe ? 'gold' : 'fire', (foe ? state.enemy.name + ' loses its' : 'You lose your') + ' turn');
    pushLog(foe ? 'good' : 'enemy', (foe ? state.enemy.name + ' tripped and loses its' : 'You tripped and lose your') + ' turn.');
    playSfx('trip');
    syncTiles();
    updateHud();
    await wait(T(900));
  }

  const newRng = () => E.makeRng((Math.random() * 4294967296) >>> 0);

  /** The player ran out of time or moves. */
  async function passPlayerTurn(reason) {
    locked = true;
    stopClock();
    clearHintTimer();
    selected = null;
    dragState = null;
    state.phase = 'resolving';
    syncTiles();
    setTurnPhase('resolving', reason, 'YOUR TURN PASSES');
    playSfx('invalid');
    showCallout(reason, 'fire', 'Your turn passes');
    pushLog('system', (reason === 'NO MOVES' ? 'You have no moves.' : 'You ran out of time.') + ' Your turn passes.');
    await wait(T(700));
    const rng = newRng();
    if (E.passTurn(state, 'player')) await playStorm(rng);
    if (await fightOver()) return;
    await enemyPuzzleTurn(rng);
  }

  /** Both duelists passed: a random attack each, then a fresh board. */
  async function playStorm(rng) {
    showCallout('RIFT STORM', 'super', 'Nobody moved · the rift strikes you both');
    pushLog('system', 'Nobody moved. The rift strikes you both and the board is recast. Land stays.');
    playSfx('enemyWarn');
    await wait(T(700));
    const cells = [Math.floor(N / 2)];
    for (const hit of E.riftStorm(state, rng)) {
      logEffect(hit);
      await presentAttack(cells, hit);
    }
    renderBoard({ drops: new Array(N).fill(ROWS) });
    playSfx('shuffle');
    await wait(T(700));
  }

  /** Show the result if someone has fallen. */
  async function fightOver() {
    if (state.enemy.hp <= 0) { await handleVictory(); return true; }
    if (state.player.hp <= 0) { await handleDefeat(); return true; }
    if (state.enemy.roused && !document.body.classList.contains('is-roused')) {
      document.body.classList.add('is-roused');
      updateHud();
      const skill = E.SKILLS[E.skillOf(state.enemy)].name;
      showCallout(state.enemy.name.toUpperCase() + ' TURNS!', 'super', skill + ' is charged');
      pushLog('enemy', state.enemy.name + ' is down to half health and turns furious. ' + skill + ' is charged.');
      playSfx('enemyWarn');
      shake('lg');
      await wait(T(900));
    }
    return false;
  }

  /** Hand the turn back to the player: burn, then the monster's next plan. */
  async function beginPlayerTurn() {
    document.body.classList.remove('is-enemy-turn');
    setEnemyTurnIndicator(null);
    const tripped = await presentTurnStart('player');
    if (await fightOver()) return;
    state.turn += 1;
    E.planIntent(state);
    const furious = state.turn === E.FURY_AFTER + 1;
    if (furious) {
      playSfx('enemyWarn');
      showCallout('FURY!', 'super', 'Both sides hit harder every turn');
      pushLog('system', 'Fury! Both sides hit harder every turn from now on.');
    }
    if (tripped) {
      if (furious) await wait(T(900));
      state.phase = 'resolving';
      updateIntent();
      await presentTrip('player');
      await enemyPuzzleTurn(newRng());
      return;
    }
    state.phase = 'idle';
    selected = null;
    dragState = null;
    lockBoard(false);
    showYourTurn();
    setChain(0);
    updateHud();
    updateIntent();
    syncTiles();
    renderCodex();
    teach();
    openTurn();
  }

  /** Two tips, each shown once: the first land taken, and the first time there is enough to erupt. */
  function teach() {
    const seen = lsGet(TIPS_KEY) || '', tip = E.canErupt(state, 'player') ? 'erupt' : E.landCount(state, 'player') ? 'land' : '';
    if (!tip || seen.includes(tip)) return;
    lsSet(TIPS_KEY, seen + tip + ' ');
    showToast(tip === 'land' ? 'The tiles you match become your land. Hold ' + E.eruptMin(state, 'player') + ' and you can erupt. The more you hold, the harder it hits.'
      : 'You have enough land to ERUPT. It is a small blast now, and a huge one if you save up more land.', 5000, true);
  }

  /** After the player's swap or eruption: the fight ends, Knight's Charge gives one more, or the monster goes. */
  async function afterPlayerMove(rng) {
    if (await fightOver()) return;
    if (!E.endSwap(state, 'player')) { await enemyPuzzleTurn(rng); return; }
    state.phase = 'idle';
    showYourTurn();
    updateHud();
    syncTiles();
    openTurn();
  }

  /**
   * The monster's turn on the one shared board. It plays the colour it
   * announced if that is still possible, otherwise the best it can find.
   */
  async function enemyPuzzleTurn(rng) {
    state.phase = 'enemy';
    syncTiles();
    document.body.classList.add('is-enemy-turn');
    lockBoard(true);
    setEnemyTurnIndicator('READING THE GRID');
    setTurnPhase('enemy', 'MONSTER TURN', 'READING THE SHARED GRID');
    setChain(0);
    playSfx('enemyWarn');
    await wait(T(420));
    const tripped = await presentTurnStart('enemy');
    if (await fightOver()) return;
    if (tripped) {
      setEnemyTurnIndicator('TRIPPED');
      await presentTrip('enemy');
      await beginPlayerTurn();
      return;
    }

    const skill = E.enemySkill(state, rng);
    if (skill) {
      setEnemyTurnIndicator(E.SKILLS[skill.id].name.toUpperCase());
      await presentSkill(skill);
      if (await fightOver()) return;
    }
    do {
      if (!(await enemyMove(rng))) return;
    } while (E.endSwap(state, 'enemy'));
    await beginPlayerTurn();
  }

  /** One swap or eruption by the monster, or a pass. Returns false if the fight is over. */
  async function enemyMove(rng) {
    const move = E.chooseEnemyMove(state);
    if (!move) {
      showCallout('NO MOVES', 'gold', state.enemy.name + ' passes');
      pushLog('system', state.enemy.name + ' has no moves and passes.');
      await wait(T(700));
      if (E.passTurn(state, 'enemy')) await playStorm(rng);
      return !(await fightOver());
    }
    if (move.foiled && known('insight')) {
      showCallout('PLAN DENIED!', 'gold', (state.enemy.stunned ? 'Stunned: no attacks for ' : state.enemy.chilled ? 'Chilled: missed its chance, ' : state.intent === 'erupt' ? 'Too little land for ' : 'No ' + intentLabel(state.intent) + ' left for ') + state.enemy.name);
      pushLog('good', 'You denied ' + state.enemy.name + ' its ' + intentLabel(state.intent) + '.');
      await wait(T(520));
    }
    if (move.erupt) {
      setEnemyTurnIndicator('ERUPTION');
      setTurnPhase('enemy', 'MONSTER ERUPTS', E.landCount(state, 'enemy') + ' LAND');
      await wait(T(380));
      await playEruption('enemy');
      return !(await fightOver());
    }
    const plan = E.orderClusters(move.clusters).map((c) => c.n + '-' + E.COLOR_META[c.color].label.toUpperCase()).join(' + ');
    setEnemyTurnIndicator(plan);
    setTurnPhase('enemy', 'MONSTER SWAP', plan);
    await wait(T(380));
    await playSwap('enemy', move, rng);
    return !(await fightOver());
  }

  /** Animate one swap and everything it sets off, for either duelist. */
  async function playSwap(actor, move, rng) {
    const turn = E.resolveTurn(state, actor, move, rng);
    let step = turn.next();
    renderBoard({ incoming: move });
    playSfx('swap');
    await wait(T(150));
    for (; !step.done; step = turn.next()) {
      const ev = step.value;
      const mark = (cls, on) => ev.cells.forEach((i) => tileAt(i).classList.toggle(cls, on));
      if (ev.type === 'wave') {
        setChain(ev.wave);
        mark('is-matched', true);
        if (ev.wave >= 2) { showCallout('CHAIN ×' + ev.wave, 'combo', 'Falling runes · half strength'); await wait(T(260)); }
      } else if (ev.type === 'match') {
        mark('is-firing', true);
        logEffect(ev.result);
        const attack = E.ATTACK_COLORS.includes(ev.result.color);
        await (attack ? presentAttack : presentSupport)(ev.cells, ev.result);
        mark('is-firing', false);
      } else if (ev.type === 'blast') {
        await presentBlast(ev);
      } else if (ev.type === 'scorch') {
        await presentScorch(ev);
      } else if (ev.type === 'land') {
        await presentLand(ev);
      } else {
        // The board has already fallen in state; pop the old tiles, then show it.
        ev.cells.forEach((i) => {
          const el = tileAt(i), at = tileCenter(i);
          el.classList.add('is-clearing');
          if (fx) fx.scatter(BREAKS[toneOf(el)](at.x, at.y, el.offsetWidth));
        });
        await wait(T(165));
        renderBoard({ drops: ev.drops });
        ev.made.forEach((kind) => {
          const name = BLOCKS[kind].name;
          showCallout(name + '!', 'gold', 'Match it with any colour');
          pushLog('good', 'You leave a ' + name.toLowerCase() + ' on the board. Only you can set it off.');
        });
        playSfx('fall');
        await wait(T(440));
      }
    }
    setChain(0);
  }

  /** A replay is over: back to camp or the lost fight, with half the XP for a win. */
  async function endReplay(won, quit) {
    locked = true;
    stopClock();
    clearHintTimer();
    selected = null;
    dragState = null;
    const stage = state.stage, after = JSON.parse(JSON.stringify(state)), xp = E.finishReplay(after, won);
    lsSet(SAVE_KEY, JSON.stringify(after)); // before the animation, so closing the page cannot lose the XP
    setTurnPhase(won ? 'cleared' : 'defeat', won ? 'RIFT CLEARED' : 'RIFT LOST', 'BACK TO WHERE YOU WERE');
    if (won) await enemyDefeatFx();
    else if (!quit) { playSfx('defeat'); shake('lg'); }
    if (!quit) await wait(T(620));
    state = after;
    document.body.classList.remove('is-enemy-turn');
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    if (state.phase === 'training') openTrainingModal(); else openDefeatModal();
    showToast(won ? 'Rift ' + pad(stage) + ' again · +' + xp + ' XP.' : 'Nothing lost. You are back where you were.', 2600);
  }

  async function handleDefeat() {
    if (state.replay) { await endReplay(false); return; }
    locked = true;
    state.phase = 'defeat';
    E.offerMercy(state, newRng());
    selected = null;
    dragState = null;
    document.body.classList.remove('is-enemy-turn');
    setEnemyTurnIndicator(null);
    lockBoard(false);
    updateHud();
    setTurnPhase('defeat', 'RIFT LOST', 'THE LIGHT ENDURES');
    pushLog('system', 'Your light gutters out. The rift waits for your return.');
    playSfx('defeat');
    flashScreen('#ff4165');
    shake('lg');
    await wait(T(700));
    saveState();
    renderAll();
    openDefeatModal();
  }

  async function handleVictory() {
    if (state.replay) { await endReplay(true); return; }
    locked = true;
    state.enemy.hp = 0;
    state.phase = 'training';
    const stage = state.stage;
    const reward = E.rewardForStage(stage);
    state.lastReward = reward;
    state.player.xp = (state.player.xp || 0) + reward;
    state.stats.defeats = (state.stats.defeats || 0) + 1;
    const loot = E.collectLoot(state), unlocked = E.UNLOCKS.find((u) => u.id === state.newUnlock);
    justWon = true;
    keepRewards();
    E.offerPerks(state, newRng());
    setBest(stage + 1);
    saveState(); // before the animation, so closing the page cannot lose the win or its unlock
    setTurnPhase('cleared', 'RIFT CLEARED', 'CLAIM YOUR SPOILS');
    setChain(0);
    document.body.classList.remove('is-enemy-turn');
    setEnemyTurnIndicator(null);
    lockBoard(false);
    updateHud();
    pushLog('good', state.enemy.name + ' falls! +' + reward + ' XP' + (known('shop') ? ' and ' + loot.coins + ' coins' : '') + ' earned.');
    await enemyDefeatFx();
    showCallout('RIFT CLEARED!', 'gold', unlocked ? 'UNLOCKED: ' + unlocked.name.toUpperCase() : loot.skill ? (loot.skill.how === 'better' ? 'FASTER SKILL: ' : 'SKILL WON: ') + E.SKILLS[loot.skill.id].name.toUpperCase() : '+' + reward + ' XP');
    saveState();
    renderAll();
    await wait(T(620));
    if (activeModal) return;
    openTrainingModal();
  }

  async function attemptSwap(a, b) {
    if (locked || !state || state.phase !== 'idle') return;
    clearHintTimer();
    dragState = null;
    selected = null;
    syncTiles();
    locked = true;

    const move = E.readMove(state, 'player', a, b);
    const guarded = E.guardedCells(state, 'player', move);
    const matches = move.clusters.length;
    const stunned = E.stunBlocks(state, 'player', move);
    const taught = tutorial && lessonNow().move;
    const noFoothold = matches && !E.hasFoothold(state, 'player', move);
    const offScript = !!taught && (taught.a !== Math.min(a, b) || taught.b !== Math.max(a, b));
    if (!matches || guarded.length || stunned || noFoothold || offScript) {
      playSfx('invalid');
      [a, b].forEach((i) => tileAt(i).classList.add('is-invalid'));
      if (offScript) setTurnPhase('idle', 'PRACTICE', 'TRY THE GLOWING RUNES');
      const title = !matches ? 'YOUR TURN' : stunned ? 'STUNNED' : guarded.length ? 'LAND LOCKED' : 'ENEMY LAND';
      if (!offScript) setTurnPhase('idle', title, !matches ? 'NO MATCH · TRY AGAIN' : stunned ? 'NO ATTACK RUNES THIS TURN' : guarded.length ? 'FREE AGAIN NEXT TURN' : 'MATCH ONE TILE OUTSIDE IT');
      await wait(T(440));
      [a, b].forEach((i) => tileAt(i).classList.remove('is-invalid'));
      if (tutorial && tutorial.quit) { leaveTutorial(); return; }
      locked = false;
      setTimeout(() => {
        if (state && state.phase === 'idle' && !locked) showYourTurn();
      }, T(1400));
      scheduleHint();
      return;
    }

    stopClock();
    state.phase = 'resolving';
    setTurnPhase('resolving', 'RESOLVING YOUR RUNES', 'CHAIN THE LIGHT');
    const rng = tutorial ? E.makeRng(lessonNow().seed) : newRng();
    await playSwap('player', move, rng);
    if (tutorial) { await nextLesson(); return; }
    await afterPlayerMove(rng);
  }

  /** Spend the turn and your land on one big hit. */
  async function attemptErupt() {
    if (locked || !state || state.phase !== 'idle' || !E.canErupt(state, 'player')) return;
    clearHintTimer();
    stopClock();
    dragState = null;
    selected = null;
    locked = true;
    state.phase = 'resolving';
    setTurnPhase('resolving', 'ERUPTION', 'YOUR LAND BURNS');
    syncTiles();
    await playEruption('player');
    await afterPlayerMove(newRng());
  }

  function hideAllModals() {
    MODAL_KEYS.forEach((key) => { if (dom[key]) dom[key].hidden = true; });
    if (dom.modalLayer) dom.modalLayer.hidden = true;
    activeModal = null;
    confirmCallback = null;
    confirmCancel = null;
    document.body.classList.remove('modal-open');
  }

  function openModal(id) {
    modalReturnFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    hideTileCard();
    MODAL_KEYS.forEach((key) => { if (dom[key]) dom[key].hidden = (key !== id); });
    dom.modalLayer.hidden = false;
    activeModal = id;
    document.body.classList.add('modal-open');
    dom.app.inert = true;
    const card = dom[id];
    if (card) {
      setTimeout(() => {
        if (activeModal !== id) return;
        const target = card.querySelector('[data-autofocus]:not([disabled])') || card.querySelector('button:not([disabled]):not([hidden])');
        if (target) { try { target.focus({ preventScroll: true }); } catch (err) { /* ignored */ } }
      }, 50);
    }
  }

  function closeModal(restoreFocus) {
    const wasTitle = titleMode;
    hideAllModals();
    dom.app.inert = !!wasTitle;
    if (restoreFocus !== false && modalReturnFocus && document.contains(modalReturnFocus)) {
      try { modalReturnFocus.focus({ preventScroll: true }); } catch (err) { /* ignored */ }
    }
    modalReturnFocus = null;
  }

  function cancelConfirm() {
    const cb = confirmCancel;
    confirmCancel = null;
    confirmCallback = null;
    closeModal();
    if (typeof cb === 'function') cb();
  }

  function openConfirm(opts) {
    dom.confirmEyebrow.textContent = opts.eyebrow || 'ABANDON RUN?';
    dom.confirmTitle.textContent = opts.title || 'START A NEW RUN?';
    dom.confirmBody.textContent = opts.body || 'This erases your current run, XP and training. Your best rift record stays safe.';
    dom.confirmOk.textContent = opts.okLabel || 'START OVER';
    dom.confirmCancel.textContent = opts.cancelLabel || 'KEEP RUNNING';
    confirmCallback = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    confirmCancel = typeof opts.onCancel === 'function' ? opts.onCancel : null;
    openModal('confirmModal');
  }

  function requestNewRun() {
    if (state && state.replay && !titleMode) {
      if (locked || state.phase !== 'idle') { playSfx('invalid'); return; }
      openConfirm({
        eyebrow: 'REPLAY', title: 'LEAVE THIS RIFT?', body: 'You go back to where you were. Nothing is lost, and nothing is won.',
        okLabel: 'LEAVE', cancelLabel: 'FIGHT ON', onConfirm: function () { endReplay(false, true); }
      });
      return;
    }
    openConfirm({
      title: 'START A NEW RUN?',
      body: 'This erases your current run, XP and training. Your best rift record stays safe.',
      okLabel: 'START OVER',
      cancelLabel: 'KEEP RUNNING',
      onConfirm: function () { confirmCallback = null; startNewRunFlow(); }
    });
  }

  // ---------------------------------------------------------------------------
  // Tutorial: a practice fight on fixed boards, kept apart from the real run
  // ---------------------------------------------------------------------------
  const lessonNow = () => TUT.LESSONS[tutorial.step];

  function offerTutorial() {
    openConfirm({
      eyebrow: 'FIRST TIME HERE?',
      title: 'TRY A PRACTICE FIGHT?',
      body: 'Three quick steps, and you cannot lose. You can play it again from the title screen.',
      okLabel: 'SHOW ME HOW',
      cancelLabel: 'SKIP IT',
      onConfirm: function () { startTutorial(true); },
      onCancel: function () { lsSet(TUTORIAL_KEY, '1'); startNewRunFlow(); }
    });
  }

  function startTutorial(thenRun) {
    lsSet(TUTORIAL_KEY, '1');
    stopClock();
    hideAllModals();
    hideTitle();
    tutorial = { step: 0, run: state, thenRun: !!thenRun, quit: false };
    state = E.createRunState(1, 0);
    TUT.begin(state);
    state.logs = [{ type: 'system', text: 'A friendly slime wobbles up for practice.' }];
    document.body.classList.add('is-tutorial');
    dom.coach.hidden = false;
    showLesson();
  }

  function showLesson() {
    const lesson = TUT.setup(state, tutorial.step);
    state.phase = 'idle';
    selected = null;
    dragState = null;
    dom.coachStep.textContent = (tutorial.step + 1) + ' OF ' + TUT.LESSONS.length + ' · ' + lesson.title;
    dom.coachText.textContent = lesson.text;
    renderAll();
    showYourTurn();
    openTurn();
  }

  async function nextLesson() {
    await wait(T(500));
    if (tutorial.quit) { leaveTutorial(); return; }
    if (tutorial.step < TUT.LESSONS.length - 1) { tutorial.step++; showLesson(); return; }
    await enemyDefeatFx();
    if (tutorial.quit) { leaveTutorial(); return; }
    openConfirm({
      eyebrow: 'PRACTICE COMPLETE',
      title: 'YOU ARE READY',
      body: 'Real monsters fight back on the same board. Each new rift you beat unlocks something for good.',
      okLabel: tutorial.run ? 'CONTINUE RUN' : 'START A RUN',
      cancelLabel: 'TITLE SCREEN',
      onConfirm: function () { endTutorial(); if (state) continueRun(); else startNewRunFlow(true); },
      onCancel: function () { endTutorial(); showTitle(); }
    });
  }

  function endTutorial() {
    state = tutorial.run;
    tutorial = null;
    document.body.classList.remove('is-tutorial');
    dom.coach.hidden = true;
    clearHintTimer();
  }

  function leaveTutorial() {
    const { thenRun } = tutorial;
    endTutorial();
    if (thenRun) startNewRunFlow();
    else showTitle();
  }

  /** Mid-move, wait for the animation: it is still changing the practice board. */
  function skipTutorial() {
    if (!tutorial || activeModal) return;
    playSfx('click');
    if (locked) tutorial.quit = true;
    else leaveTutorial();
  }

  function openRules(onboarding) {
    rulesOnboarding = !!onboarding;
    dom.rulesTitle.textContent = onboarding ? 'WELCOME, WAYFARER' : 'HOW TO PLAY';
    dom.rulesEyebrow.textContent = onboarding ? 'RIFT 01 · FIELD GUIDE' : 'FIELD GUIDE';
    dom.rulesCta.textContent = onboarding ? 'BEGIN THE BATTLE' : (titleMode && !state ? 'CLOSE GUIDE' : 'BACK TO BATTLE');
    dom.rulesClose.hidden = !!onboarding;
    dom.rulesBody.innerHTML = buildRulesHTML();
    updateTimerToggle();
    openModal('rulesModal');
  }

  function onRulesCta() {
    if (rulesOnboarding) {
      rulesOnboarding = false;
      finishOnboarding();
    } else {
      closeModal();
      playSfx('click');
    }
  }

  function onRulesClose() {
    if (rulesOnboarding) return;
    closeModal();
    playSfx('click');
  }

  function buildRulesHTML() {
    const effects = E.COLORS.map((color) => {
      const meta = E.COLOR_META[color];
      return '<div class="rules-effect-row tone--' + color + '">' +
        '<span class="rule-rune" aria-hidden="true">' + P.tile(color) + '</span>' +
        '<span class="rule-effect-name"><b>' + esc(meta.label.toUpperCase()) + '</b><small>' + esc(runeAction(color)) + '</small></span>' +
        '<div class="rule-values">' + E.SCALES.map((n) => '<span><small>×' + n + '</small>' + effectValue(color, n) + '</span>').join('') + '</div>' +
        '<p class="rule-row-note">' + esc(runeText(color)) + '</p>' +
      '</div>';
    }).join('');
    const owned = state ? Object.entries(state.player.perks) : [];
    const note = (id, title, text) => (known(id) ? '<p><b>' + title + '</b>' + text + '</p>' : '');
    const step = (n, title, text) => '<div class="rule-step"><span>0' + n + '</span><h3>' + title + '</h3><p>' + text + '</p></div>';
    const next = E.UNLOCKS.find((u) => !known(u.id));
    return '<div class="rules-steps">' +
        step(1, 'SWAP', 'Swap two neighbouring runes to line up three or more of a colour, across or down. Every rune of that colour touching the line goes too, and makes it stronger. A swap that does nothing is free.') +
        step(2, 'FIGHT', 'Red, blue, yellow and bronze attack. Purple powers up your next attack, silver blocks, green heals.') +
        step(3, 'WIN', 'You and the monster take turns on the same board. Bring its health to zero first.') +
      '</div>' +
      '<div class="rules-effect" aria-label="Rune effects by match length">' + effects + '</div>' +
      '<div class="rules-notes">' +
        note('lines', 'ROW AND COLUMN BLOCKS', 'Match 4 in a line to leave a gold-edged block. A sideways swap leaves a row block, an up or down swap a column block. Then swap it into a line with any colour: a heal block and two fires make a fire attack that also heals. What it adds counts as a match of 3. It also clears its whole line, and every rune it clears does its own job at double strength. Only you can make one or set one off. To the monster it is a plain rune.') +
        note('bomb', 'BOMB BLOCK', 'Match 5 in a line, an L or a T to leave a bomb. It matches with any colour too, and clears the tiles around it.') +
        note('path', 'HERO PATHS', 'Follow one of four paths: ' + Object.values(E.PATHS).map((p) => p.name + ' (' + p.power + ')').join(', ') + '. Its power gains ' + E.POWER_CHARGE + ' charge a turn and ' + E.POWER_CHARGE + ' for each rune of its colour you clear. Full, it costs no turn. Your first three bosses each open a choice of three: two shape the power, the third makes your matches hit harder. And every boss makes it stronger. Change path for free in camp. Tap your hero in a fight to see the whole path.') +
        note('skills', 'SKILLS', 'Beat a monster to win its skill. Clear runes of the skill\'s colour to fill it, then use it without losing your turn, one a turn. You carry two. Most monsters know two skills and bring one of them. Beating one with the same skill again makes its skill fill faster. ' + Object.values(E.SKILLS).map((k) => k.name + ' (' + E.COLOR_META[k.rune].label.toLowerCase() + '): ' + k.desc).join(' ')) +
        note('skills', 'MONSTER SKILLS', 'The monster fills its skill the same way, plus ' + E.ENEMY_CHARGE + ' on each of its turns, and uses it at the start of its next turn. Every rune of that colour you clear takes one charge off it, even when it is full.') +
        note('insight', 'WEAK AND TOUGH', 'Each monster takes 50% more damage from one element and half from another. It also shows the colour it wants next: take those runes first.') +
        note('insight', 'TIME', 'You have ' + (state ? E.turnSeconds(state) : 20) + ' seconds to swap, and camp can add more. Out of time passes your turn. If you both pass in a row, each of you takes a random attack and the board is recast.') +
        note('shop', 'SHOP AND ITEMS', 'Each win pays ' + E.coinsFor({}) + ' coins, a boss double. Spend them in camp or after a loss. Your bag holds ' + E.BAG_SIZE + ', and you can use one item a turn without losing it. A retry gives back what you used.') +
        note('lines', 'OLD RIFTS', 'In camp or after a loss you can fight a beaten rift again for half its XP. It gives nothing else, and losing there costs nothing.') +
        note('', 'LAND', 'Tiles you match become your land, and are locked to your opponent for their next turn. Each rune matched on your own land adds ' + Math.round(E.landBonus(state ? state.player.perks.roots || 0 : 0) * 100) + '% to an attack. A match needs at least one tile outside your opponent\'s land. Fully enclose up to ' + (state && state.player.perks.border ? E.WIDE_CAPTURE : E.CAPTURE_LIMIT) + ' tiles (the board edge counts as a wall) to capture them for damage.') +
        note('', 'ERUPTION', 'With ' + (state ? E.eruptMin(state, 'player') : E.ERUPT_MIN) + ' or more land you can spend your turn to blow it all up. At first it is a small blast. Every tile more makes it stronger, up to ' + E.ERUPT_FULL + '. You keep the land you took on your last turn. Wards block it.' + (known('insight') ? ' The monster can erupt too, and warns you first: cut its land below ' + E.ERUPT_MIN + ' to stop it.' : '')) +
        note('', 'FURY', 'From turn ' + (E.FURY_AFTER + 1) + ' both sides hit harder, and harder again every turn, so no fight goes on forever.') +
        note('perks', 'PERKS', 'Pick one of three after every win, and one after a loss, once per monster. The same perk again makes it stronger.' + (owned.length ? ' Yours: ' + owned.map(([id, rank]) => esc(E.PERKS[id].name + ' ' + rank + '. ' + E.PERKS[id].desc(rank))).join(' ') : '')) +
        note('effects', 'ATTACK EFFECTS', 'Fire can burn for 3 turns. Ice can chill: half the time for you, missed moves for the monster. Lightning can stun: no attack runes next turn. Bronze can trip: the next turn is lost. The odds are 15% for a match of 3, 35% for 4 and certain for 5, and half that for a trip. Nobody is stunned or tripped two turns in a row.') +
        note('', 'CHAINS', 'Falling runes that line up work at half strength and never spend your power. If no swap is left, new runes fall in.') +
        note('', 'BOSSES', 'Every third rift is a boss with more health and attack.' + (known('skills') ? ' At half health it turns: its skill fills at once.' : '')) +
        note('', 'REALMS', E.REALMS.map((r) => r.name).join(', ') + '. Each has two monsters and a boss. Beat a realm\'s boss to earn a new look. After rift ' + E.MILESTONE + ' the realms start again, tougher, and there is no last rift.') +
        (next ? '<p><b>STILL TO COME</b>Beat rift ' + next.rift + ' to unlock something new. It stays unlocked for good.</p>' : '') +
      '</div>';
  }

  // ---------------------------------------------------------------------------
  // Milestones: what a win unlocks, the collection, and the last realm's end
  // ---------------------------------------------------------------------------
  const blockArt = (kind) => '<span class="block-art">' + P.tile('fire') + '<i class="special special--' + kind + '"></i></span>';
  const UNLOCK_ART = {
    lines: () => blockArt('row') + blockArt('col'), bomb: () => blockArt('bomb'), path: () => P.path('flame'), skills: () => P.enemy('slime'), shop: () => P.item('potion'),
    perks: () => P.tile('power'), effects: () => P.tile('water')
  };

  function renderUnlock() {
    const unlock = E.UNLOCKS.find((u) => u.id === state.newUnlock);
    dom.trainingUnlock.hidden = !unlock;
    dom.trainingUnlock.innerHTML = unlock ? '<span class="unlock-art" aria-hidden="true">' + UNLOCK_ART[unlock.id]() + '</span>' +
      '<div><h3>UNLOCKED: ' + esc(unlock.name.toUpperCase()) + '</h3><p>' + esc(unlock.text) + ' Yours for good.' + (E.has(state, 'insight') && state.stage === 3 ? ' From the next rift you also have a turn timer, and you can see what the monster wants and what it is weak to.' : '') + '</p></div>' : '';
  }

  /** Everything there is to find: unlocks and hero looks. */
  function openCollection() {
    const beaten = Math.max(everBeaten(), state ? state.beaten : 0);
    const card = (found, rift, art, name, text) => '<li class="find' + (found ? '' : ' is-far') + '"><span class="unlock-art" aria-hidden="true">' + (found ? art() : '?') + '</span>' +
      '<div><b>' + (found ? esc(name.toUpperCase()) : 'TO COME') + '</b><p>' + (found ? esc(text) : 'Beat rift ' + rift + '.') + '</p></div></li>';
    const looks = E.REALMS.map((realm, k) => ({ rift: (k + 1) * 3, name: k === 3 ? 'Gold Wayfarer' : 'Wayfarer ' + ['', 'II', 'III', 'IV'][k + 1], text: 'Earned by freeing ' + realm.name + '.' }));
    const gifts = Object.keys(E.PATHS).map((path) => ({ path, got: rewards.includes(path), perk: E.PERKS[E.rewardOf(path)] }));
    const found = E.UNLOCKS.filter((u) => E.has({ beaten, legacy }, u.id)).length + looks.filter((l) => beaten >= l.rift).length + rewards.length;
    dom.collectionBody.innerHTML = '<p class="training-sub">Found <strong>' + found + ' of ' + (E.UNLOCKS.length + looks.length + gifts.length) + '</strong>.</p>' +
      '<button type="button" class="btn btn-ghost btn-wide" data-open-path>SEE THE FOUR HERO PATHS</button>' +
      '<h3 class="camp-heading">TOOLS</h3><ul class="finds">' + E.UNLOCKS.map((u) => card(E.has({ beaten, legacy }, u.id), u.rift, UNLOCK_ART[u.id], u.name, u.text)).join('') + '</ul>' +
      '<h3 class="camp-heading">PATH REWARDS</h3><p class="camp-note">Beat rift 12 on a path, and its perk joins the ones you can be offered, in every run.</p><ul class="finds">' + gifts.map(({ path, got, perk }) =>
        '<li class="find' + (got ? '' : ' is-far') + '"><span class="unlock-art" aria-hidden="true">' + P.path(path) + '</span><div><b>' + (got ? '' : E.PATHS[path].name.toUpperCase() + ': ') + esc(perk.name.toUpperCase()) + '</b><p>' + esc(perk.desc(1)) + (got ? '' : ' Not earned yet.') + '</p></div></li>').join('') + '</ul>' +
      '<h3 class="camp-heading">HERO LOOKS</h3><ul class="finds">' + looks.map((l, k) => card(beaten >= l.rift, l.rift, () => P.hero(false, k + 1), l.name, l.text)).join('') + '</ul>';
    openModal('collectionModal');
  }

  function closeCollection() {
    playSfx('click');
    if (!titleMode && state && state.phase === 'training') openTrainingModal();
    else closeModal();
  }

  // ---------------------------------------------------------------------------
  // Hero paths: one tree at a time, growing upwards
  // ---------------------------------------------------------------------------
  let pathShown = 'flame';
  let pathBack = null;
  const canSetPath = () => !!state && !titleMode && E.canChangePath(state);
  /** A path, or a choice a boss has opened, is waiting. */
  const pathPending = () => canSetPath() && (!E.purse(state).hero || E.forkOpen(state) >= 0);

  /** back: what to do when the screen is closed. */
  function openPath(back) {
    pathBack = back;
    const hero = state && E.purse(state).hero;
    pathShown = hero ? hero.path : 'flame';
    renderPath();
    openModal('pathModal');
  }

  function closePath() {
    playSfx('click');
    pathBack();
  }

  const FORK_TAGS = { taken: 'TAKEN', passed: 'PASSED OVER', next: 'NEXT', ahead: 'STILL AHEAD' };

  function renderPath() {
    const player = state ? E.purse(state) : { hero: null, forks: 0 }, mine = player.hero && player.hero.path === pathShown;
    const path = E.PATHS[pathShown], tree = E.pathTree(player, pathShown), open = mine && canSetPath() ? E.forkOpen(state) : -1;
    const fork = (k) => {
      const choosing = k === open, status = tree[k][0] === 'passed' ? 'taken' : tree[k][0];
      return '<li class="fork is-' + (choosing ? 'open' : status) + '"><span class="fork-when">BOSS ' + (k + 1) + ' · RIFT ' + 3 * (k + 1) + (k === 2 ? ' · FINAL FORM' : '') + '<b>' + (choosing ? 'CHOOSE ONE' : FORK_TAGS[status]) + '</b></span><div class="fork-cards">' +
        path.forks[k].map((choice, side) => {
          const tag = choosing ? 'button type="button" data-fork="' + side + '"' : 'div';
          return '<' + tag + ' class="fork-card is-' + (choosing ? 'open' : tree[k][side]) + (side === E.TALENT ? ' fork-card--talent' : '') + '"><strong>' + esc(choice.name.toUpperCase()) + (side === E.TALENT ? ' · DAMAGE' : '') + '</strong><span>' + esc(choice.desc) + '</span>' +
            (tree[k][side] === 'taken' || tree[k][side] === 'passed' ? '<b>' + FORK_TAGS[tree[k][side]] + '</b>' : '') + '</' + (choosing ? 'button' : 'div') + '>';
        }).join('') + '</div></li>';
    };
    const note = !known('path') ? 'Beat rift 3 to choose a path.' : mine ? 'This is your path. Every boss makes its power stronger.'
      : canSetPath() ? (player.hero ? 'Changing is free. You can make the choices you have earned again.' : 'You can change your mind in camp, for free.') : 'You can change path in camp, or after a loss.';
    dom.pathBody.className = 'tone--' + path.rune;
    dom.pathBody.innerHTML = '<div class="path-tabs" role="group" aria-label="Paths">' + Object.entries(E.PATHS).map(([id, p]) =>
      '<button type="button" class="path-tab tone--' + p.rune + '" data-path="' + id + '" aria-pressed="' + (id === pathShown) + '">' + P.path(id) + esc(p.name.toUpperCase()) + (player.hero && player.hero.path === id ? '<b>YOURS</b>' : '') + '</button>').join('') + '</div>' +
      '<ol class="path-tree" aria-label="' + path.name + ' path, last choice first">' + [2, 1, 0].map(fork).join('') +
      '<li class="path-root"><span class="unlock-art" aria-hidden="true">' + P.path(pathShown) + '</span><div><strong>' + esc(path.power.toUpperCase()) + (mine ? ' · LEVEL ' + Math.max(1, player.forks) : '') + '</strong><p>' + esc(path.desc) + ' Charges on ' +
      E.COLOR_META[path.rune].label.toLowerCase() + ' runes.</p></div></li></ol>' +
      '<p class="camp-note path-note">' + note + '</p>' +
      (canSetPath() && !mine ? '<button type="button" class="btn btn-primary btn-wide" data-follow>FOLLOW ' + esc(path.name.toUpperCase()) + '</button>' : '');
    const undecided = pathPending();
    dom.pathCta.classList.toggle('btn-primary', !undecided);
    dom.pathCta.classList.toggle('btn-ghost', undecided);
    dom.pathCta.textContent = !undecided ? 'DONE' : state.phase === 'training' ? 'BACK TO CAMP' : 'DECIDE LATER';
  }

  function onPathClick(e) {
    const tab = e.target.closest('[data-path]'), card = e.target.closest('[data-fork]');
    if (tab) { pathShown = tab.dataset.path; playSfx('select'); }
    else if (e.target.closest('[data-follow]') && E.choosePath(state, pathShown)) playSfx(pathShown);
    else if (card && E.chooseFork(state, Number(card.dataset.fork))) playSfx('upgrade');
    else return;
    if (!tab) { saveState(); renderPouch(); }
    renderPath();
    (tab ? $('[data-path="' + pathShown + '"]', dom.pathBody) : $('[data-fork]', dom.pathBody) || dom.pathCta).focus({ preventScroll: !!tab });
  }

  /** The hero path in camp and after a loss: one line, and the way to the tree. */
  function renderPathCard(box) {
    const { hero, forks } = E.purse(state), path = hero && E.PATHS[hero.path], pending = pathPending();
    box.innerHTML = '<h3 class="camp-heading">HERO PATH</h3><button type="button" class="upgrade-card perk-card path-link is-affordable' + (pending ? ' is-pending' : '') + (path ? ' tone--' + path.rune : '') + '" data-open-path>' +
      '<span class="upgrade-icon" aria-hidden="true">' + P.path(hero ? hero.path : 'flame') + '</span><span class="upgrade-info"><strong>' +
      (path ? esc(path.power.toUpperCase()) + ' · LEVEL ' + Math.max(1, forks) : 'CHOOSE YOUR PATH') + '</strong><span class="upgrade-desc">' +
      (path ? esc(path.desc) : 'Flame, Frost, Storm or Steel. Each has a power of its own.') + '</span><span class="upgrade-rank">' +
      (!path ? 'PICK ONE OF FOUR' : pending ? 'A BOSS FELL: CHOOSE HOW IT GROWS' : 'SEE THE WHOLE PATH') + '</span></span></button>';
  }

  // ---------------------------------------------------------------------------
  // Replays
  // ---------------------------------------------------------------------------
  function renderReplay(box) {
    const top = E.topReplay(state);
    box.hidden = !top;
    if (!top) return;
    // Keep the rift picked in this camp while other things are bought.
    const old = $('select', box), picked = old && old.length === top ? old.value : top;
    box.innerHTML = '<h3 class="camp-heading">FIGHT AN OLD RIFT AGAIN</h3><p class="camp-note">Half its XP, and nothing else. Losing there costs nothing.</p><div class="replay-row"><select aria-label="Rift to fight again">' +
      Array.from({ length: top }, (_, k) => top - k).map((n) => '<option value="' + n + '">RIFT ' + pad(n) + ' · ' + esc(E.nextEnemy(n, state.seed).name) + ' · +' + Math.round(E.rewardForStage(n) / 2) + ' XP</option>').join('') +
      '</select><button type="button" class="btn btn-ghost" data-replay>FIGHT AGAIN</button></div>';
    $('select', box).value = picked;
  }

  function onReplayClick(e) {
    if (!e.target.closest('[data-replay]') || !E.startReplay(state, Number($('select', e.currentTarget).value), newRng())) return;
    hideToast();
    logArrival();
    selected = null;
    dragState = null;
    ui.focusIndex = 0;
    closeModal(false);
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    showCallout('REPLAY', 'gold', 'Rift ' + pad(state.stage) + ' · half XP');
    openTurn();
    playSfx('clear');
  }

  function onGateClosed() {
    state.gateSeen = true;
    saveState();
    playSfx('click');
    openTrainingModal();
  }

  // ---------------------------------------------------------------------------
  // Training camp
  // ---------------------------------------------------------------------------
  function renderTraining() {
    if (!state) return;
    const p = state.player;
    const nextStage = state.stage + 1;
    const next = E.nextEnemy(nextStage, state.seed);
    dom.trainingEyebrow.textContent = 'RIFT ' + pad(state.stage) + ' CLEARED';
    dom.trainingSub.innerHTML = 'The rift falls silent. Your spoils: <strong>+' + Number(state.lastReward || 0) + ' XP</strong>' + (known('shop') ? ' and <strong>+' + E.coinsFor(state.enemy) + ' coins</strong>' : '') + '.';
    const freed = state.enemy.isBoss ? E.realmOf(state.stage).name : '';
    if (freed) dom.trainingSub.innerHTML = '<b>' + freed + ' is free.</b> ' + dom.trainingSub.innerHTML;
    applyUnlocks();
    renderUnlock();
    renderReward(dom.trainingReward);
    renderJourney(dom.trainingJourney);
    dom.trainingXp.textContent = String(p.xp);
    dom.trainingAtk.textContent = String(E.attackForRank(p.atkRank));
    dom.trainingHp.textContent = String(p.maxHp);
    dom.trainingFallen.textContent = String(p.hp > 0 ? ((state.stats && state.stats.defeats) || 0) : 0);

    renderTrain(dom.trainingTrain);
    renderPathCard(dom.trainingPath);
    renderReplay(dom.trainingReplay);

    dom.nextEnemyName.textContent = next.name.toUpperCase();
    dom.nextEnemyHp.textContent = String(next.maxHp);
    dom.nextEnemyAtk.textContent = String(next.attack);
    dom.nextRift.classList.toggle('is-boss', !!next.isBoss);
    const nextAi = E.aiTierForStage(nextStage, next.isBoss);
    dom.nextAiChip.textContent = aiTierLabel(nextAi);
    dom.nextAiChip.dataset.tier = String(nextAi.tier);
    dom.nextGrowthChip.textContent = next.isBoss ? 'BOSS BOON' : 'WEAK TO ' + E.COLOR_META[next.weak].label.toUpperCase();
    dom.nextGrowthChip.hidden = !next.isBoss && !known('insight');
    dom.nextGrowthChip.classList.toggle('is-boss-boon', !!next.isBoss);
    dom.nextBossNote.hidden = !next.isBoss;
    dom.nextBossNote.textContent = bossBoonText(next);
    dom.nextEnemySprite.innerHTML = P.enemy(next.kind);
    dom.nextSkillChip.hidden = !known('skills');
    dom.nextSkillChip.textContent = 'SKILL: ' + E.SKILLS[E.skillOf(next)].name.toUpperCase();
    dom.nextSkillChip.title = E.SKILLS[E.skillOf(next)].desc;
    renderPerkChoice(dom.trainingPerks, 'PICK A PERK · FREE', dom.nextRiftBtn);
    renderSkills();
    renderShop(dom.trainingShop);
    dom.nextRiftBtn.innerHTML = state.perkOffer ? 'PICK A PERK FIRST' : pathPending() ? 'CHOOSE YOUR PATH <span aria-hidden="true">▶</span>' : 'FACE RIFT ' + pad(nextStage) + ' <span aria-hidden="true">▶</span>';
  }

  // ---------------------------------------------------------------------------
  // The journey: twelve stops through four realms, and the next thing to earn
  // ---------------------------------------------------------------------------
  const REALM_COLORS = { gloom: '#5fc46b', frost: '#8fe3ff', ember: '#ff8a3d', void: '#e05fd0' };
  /** The run as it waits outside a replay. */
  const ownRun = () => (state && state.replay ? state.replay.back : state);
  /** The rift to beat next. */
  const riftAhead = () => { const run = ownRun(); return run ? run.stage + (run.phase === 'training' ? 1 : 0) : 1; };

  /** What the next goal is, and how to say it. */
  function goalCard() {
    const run = ownRun() || { beaten: everBeaten(), legacy, rewards }, ahead = riftAhead(), goal = E.nextGoal(run, ahead);
    const beat = 'Beat rift ' + goal.rift;
    let art, text;
    if (goal.kind === 'unlock') {
      const name = E.UNLOCKS.find((u) => u.id === goal.id).name;
      art = UNLOCK_ART[goal.id]();
      text = beat + ' to unlock ' + name.replace(/^The /, 'the ') + '.';
    } else if (goal.kind === 'path') {
      art = P.path(goal.path);
      text = beat + ' on the ' + E.PATHS[goal.path].name + ' path to earn the perk ' + E.PERKS[goal.perk].name + ', for good.';
    } else {
      art = P.enemy(E.nextEnemy(goal.rift).kind);
      text = beat + '\'s boss to ' + (!known('path') || goal.rift > 9 ? 'make your power stronger.' : 'shape your hero\'s path.');
    }
    // Past the last realm, or in its boss fight on a path already rewarded, the next one takes a new run.
    const open = Object.keys(E.PATHS).find((id) => !run.rewards.includes(id));
    const more = open && (ahead > E.MILESTONE || (goal.kind === 'boss' && goal.rift === E.MILESTONE)) ? ' A new run on the ' + E.PATHS[open].name + ' path can earn ' + E.PERKS[E.rewardOf(open)].name + '.' : '';
    return '<div class="goal"><span class="unlock-art" aria-hidden="true">' + art + '</span><p><b>NEXT GOAL</b>' + esc(text + more) + '</p></div>';
  }

  // Where the three stops of a realm sit, in hundredths of its box. The trail runs through them.
  const STOPS = [[17, 68], [50, 34], [83, 62]];

  let justWon = false; // the hero still has to walk on from the rift just cleared

  function renderJourney(box) {
    const ahead = riftAhead(), size = E.MILESTONE, first = ahead - ((ahead - 1) % size), here = E.realmOf(ahead).index, lap = (first - 1) / size + 1;
    const hero = '<span class="journey-hero" aria-hidden="true">' + P.hero(false, E.heroLook(ahead)) + '</span>';
    const stop = (n, k) => {
      const boss = k === 2, unlock = E.UNLOCKS.find((u) => u.rift === n && !E.has(ownRun() || { beaten: everBeaten(), legacy }, u.id));
      const art = boss ? P.enemy(E.nextEnemy(n).kind) : unlock ? UNLOCK_ART[unlock.id]() : '';
      return '<span class="stop' + (boss ? ' is-boss' : '') + (unlock && !boss ? ' is-gift' : '') + (n < ahead ? ' is-done' : n === ahead ? ' is-next' : '') + '" style="left:' + STOPS[k][0] + '%;top:' + STOPS[k][1] + '%">' +
        '<i>' + (n < ahead && !boss ? '' : art || n) + '</i>' + (n === ahead ? hero : '') + '</span>';
    };
    box.innerHTML = '<ol aria-label="Your journey' + (lap > 1 ? ', lap ' + lap : '') + '">' + E.REALMS.map((realm, r) => {
      const rifts = [0, 1, 2].map((k) => first + r * 3 + k), done = rifts.filter((n) => n < ahead).length;
      return '<li class="' + (r === here ? 'is-here' : r > here ? 'is-far' : 'is-past') + '" data-land="' + realm.id + '" style="--realm:' + REALM_COLORS[realm.id] + '" aria-label="' + realm.name + ': ' + done + ' of 3 rifts cleared">' +
        '<svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
        '<polyline points="0,64 17,68 50,34 83,62 100,64"/><polyline class="walked" style="--walked:' + [0, 17, 50, 100][done] + '%" points="0,64 17,68 50,34 83,62 100,64"/></svg>' +
        rifts.map(stop).join('') + '<b>' + realm.name.toUpperCase() + '</b></li>';
    }).join('') + '</ol>' + (lap > 1 ? '<span class="journey-lap">LAP ' + lap + '</span>' : '') + goalCard();
  }

  /** The hero hops over from the stop before. */
  function walkHero(box) {
    if (REDUCED || (riftAhead() - 1) % E.MILESTONE === 0) return;
    const hero = $('.journey-hero', box), stops = $$('.stop', box), at = stops.findIndex((el) => el.classList.contains('is-next'));
    const a = rectCenter(stops[at - 1]), b = rectCenter(stops[at]), dx = a.x - b.x, dy = a.y - b.y, hops = 4;
    const frames = Array.from({ length: hops * 2 + 1 }, (_, k) => {
      const left = 1 - k / (hops * 2);
      return { transform: 'translate(' + dx * left + 'px, ' + (dy * left - (k % 2 ? 9 : 0)) + 'px)' };
    });
    hero.animate(frames, { duration: 1100, delay: 350, easing: 'linear', fill: 'backwards' });
  }

  /** A path's perk, earned with the win just made. */
  function renderReward(box) {
    const perk = E.PERKS[state.newReward];
    box.hidden = !perk;
    box.innerHTML = perk ? '<span class="unlock-art" aria-hidden="true">' + P.path(perk.path) + '</span><div><h3>' + E.PATHS[perk.path].name.toUpperCase() + ' REWARD: ' + esc(perk.name.toUpperCase()) +
      '</h3><p>' + esc(perk.desc(1)) + ' From now on you can be offered this perk, in every run.</p></div>' : '';
  }

  /** Three perk cards, or nothing once one is picked. The way on stays shut until then. */
  function renderPerkChoice(box, title, goBtn) {
    const offer = state.perkOffer;
    box.hidden = !offer;
    goBtn.disabled = !!offer;
    if (!offer) return;
    box.innerHTML = '<h3 class="camp-heading">' + title + '</h3><div class="upgrade-grid">' + offer.map((id) => {
      const perk = E.PERKS[id], rank = state.player.perks[id] || 0;
      return '<button type="button" class="upgrade-card perk-card is-affordable tone--' + perk.rune + '" data-perk="' + id + '">' +
        '<span class="upgrade-icon" aria-hidden="true">' + P.tile(perk.rune) + '</span>' +
        '<span class="upgrade-info"><strong>' + esc(perk.name.toUpperCase()) + '</strong>' +
        '<span class="upgrade-desc">' + esc(perk.desc(rank + 1)) + '</span>' +
        '<span class="upgrade-rank">' + (rank ? 'RANK ' + rank + ' → ' + (rank + 1) : 'NEW') + '</span></span></button>';
    }).join('') + '</div>';
  }

  /** The skills you carry. With a third one won, each can be traded for it. */
  function renderSkills() {
    dom.trainingSkills.hidden = !state.player.skills.length;
    if (!known('skills')) return;
    const offer = state.skillOffer, won = E.skillOf(state.enemy);
    const line = (own) => esc(E.SKILLS[own.id].desc) + ' Fills with ' + E.skillCost(own.level) + ' ' + E.COLOR_META[E.SKILLS[own.id].rune].label.toLowerCase() + ' runes.';
    dom.trainingSkills.innerHTML = '<h3 class="camp-heading">YOUR SKILLS</h3>' +
      (offer ? '<p class="camp-note"><b>' + esc(E.SKILLS[offer.id].name.toUpperCase()) + '</b> ' + line(offer) + ' You can carry two: tap one to trade it, or move on without it.</p>' : '') +
      '<div class="upgrade-grid upgrade-grid--pair">' + state.player.skills.map((own, slot) => {
        const skill = E.SKILLS[own.id], tag = offer ? 'button type="button" data-trade="' + slot + '"' : 'div';
        return '<' + tag + ' class="upgrade-card perk-card tone--' + skill.rune + (offer ? ' is-affordable' : ' is-fixed') + '">' +
          '<span class="upgrade-icon" aria-hidden="true">' + P.enemy(skill.kind) + '</span>' +
          '<span class="upgrade-info"><strong>' + esc(skill.name.toUpperCase()) + '</strong><span class="upgrade-desc">' + line(own) + '</span>' +
          '<span class="upgrade-rank">' + (offer ? 'TRADE FOR ' + esc(E.SKILLS[offer.id].name.toUpperCase()) : own.id !== won ? 'LEVEL ' + own.level : own.level > 1 ? 'NOW LEVEL ' + own.level : 'NEW') + '</span></span></' + (offer ? 'button' : 'div') + '>';
      }).join('') + '</div>';
  }

  function onTradeClick(e) {
    const card = e.target.closest('[data-trade]');
    if (!card || !E.swapSkill(state, Number(card.dataset.trade))) return;
    playSfx('upgrade');
    saveState();
    renderPouch();
    renderSkills();
    dom.trainingSkills.querySelector('[data-trade="' + card.dataset.trade + '"]').focus({ preventScroll: true });
  }

  function renderShop(box) {
    if (!known('shop')) return;
    const p = E.purse(state), full = p.items.length >= E.BAG_SIZE;
    box.innerHTML = '<h3 class="camp-heading">SHOP · YOU HAVE ' + p.coins + ' COINS</h3><div class="shop-grid">' + Object.entries(E.ITEMS).map(([id, item]) => {
      const can = E.canBuyItem(state, id);
      return '<button type="button" class="shop-card' + (can ? ' is-affordable' : '') + '" data-buy="' + id + '"' + (can ? '' : ' disabled') + '>' + P.item(id) +
        '<strong>' + esc(item.name.toUpperCase()) + '</strong><span>' + esc(item.desc) + '</span><b>' + item.cost + ' COINS</b></button>';
    }).join('') + '</div><p class="camp-note">BAG ' + p.items.length + ' / ' + E.BAG_SIZE + (p.items.length ? ': ' + p.items.map((id) => esc(E.ITEMS[id].name)).join(', ') : '') + (full ? '. Full.' : '.') + '</p>';
  }

  function onShopClick(e) {
    const card = e.target.closest('[data-buy]');
    if (!card || !state || !E.buyItem(state, card.dataset.buy)) return;
    const box = e.currentTarget;
    playSfx('upgrade');
    saveState();
    renderPouch();
    renderShop(box);
    const next = box.querySelector('[data-buy="' + card.dataset.buy + '"]');
    (next.disabled ? box.querySelector('[data-buy]:not(:disabled)') || (state.phase === 'defeat' ? dom.retryBtn : dom.nextRiftBtn) : next).focus({ preventScroll: true });
    showToast(E.ITEMS[card.dataset.buy].name + ' · in your bag.');
  }

  function onPerkClick(e) {
    const card = e.target.closest('[data-perk]');
    if (!card || !state || !E.choosePerk(state, card.dataset.perk)) return;
    const perk = E.PERKS[card.dataset.perk];
    playSfx('upgrade');
    updateHud();
    saveState();
    const lost = state.phase === 'defeat';
    if (lost) renderDefeat(); else renderTraining();
    (lost ? dom.retryBtn : dom.nextRiftBtn).focus({ preventScroll: true });
    showToast(perk.name + ' · ' + perk.desc(state.player.perks[card.dataset.perk]));
  }

  /** The training cards, shared by camp and the loss screen. */
  function renderTrain(box) {
    const p = E.purse(state);
    // Moving it again would drop the keyboard focus.
    if (dom.trainBlock.parentElement !== box) box.append(dom.trainBlock);
    dom.trainHeading.textContent = 'TRAIN WITH XP' + (state.phase === 'defeat' ? ' · YOU HAVE ' + p.xp : '');
    setupUpgradeCard(dom.upgradeAtk, 'atk', p.atkRank, E.upgradeCost(p.atkRank), dom.upgradeAtkDesc, dom.upgradeAtkRank, dom.upgradeAtkCost);
    setupUpgradeCard(dom.upgradeHp, 'hp', p.hpRank, E.upgradeCost(p.hpRank), dom.upgradeHpDesc, dom.upgradeHpRank, dom.upgradeHpCost);
    setupUpgradeCard(dom.upgradeTime, 'time', p.timeRank, E.upgradeCost(p.timeRank), dom.upgradeTimeDesc, dom.upgradeTimeRank, dom.upgradeTimeCost);
  }

  function setupUpgradeCard(button, type, rank, cost, descEl, rankEl, costEl) {
    const p = E.purse(state);
    const can = p.xp >= cost;
    const nextAtk = E.attackForRank(p.atkRank + (type === 'atk' ? 1 : 0));
    const nextHp = E.maxHpForRank(p.hpRank + (type === 'hp' ? 1 : 0));
    button.disabled = !can;
    button.classList.toggle('is-affordable', can);
    button.classList.toggle('is-poor', !can);
    rankEl.textContent = 'RANK ' + rank + ' → ' + (rank + 1);
    costEl.innerHTML = '<b>' + cost + '</b> XP';
    if (type === 'atk') {
      descEl.textContent = 'Base attack: ' + E.attackForRank(p.atkRank) + ' → ' + nextAtk;
      button.setAttribute('aria-label', 'Train attack for ' + cost + ' XP. Base attack ' + E.attackForRank(p.atkRank) + ' to ' + nextAtk + '. ' + (can ? 'Available.' : 'Not enough XP.'));
    } else if (type === 'time') {
      const seconds = E.turnSeconds({ player: p });
      descEl.textContent = 'Turn time: ' + seconds + 's → ' + (seconds + E.SECONDS_STEP) + 's';
      button.setAttribute('aria-label', 'Train focus for ' + cost + ' XP. Turn time ' + seconds + ' to ' + (seconds + E.SECONDS_STEP) + ' seconds. ' + (can ? 'Available.' : 'Not enough XP.'));
    } else {
      descEl.textContent = 'Max HP: ' + p.maxHp + ' → ' + nextHp;
      button.setAttribute('aria-label', 'Train vitality for ' + cost + ' XP. Max HP ' + p.maxHp + ' to ' + nextHp + '. ' + (can ? 'Available.' : 'Not enough XP.'));
    }
  }

  function openTrainingModal() {
    if (!state || state.phase !== 'training') return;
    if (E.gateClosed(state)) { dom.gateHero.innerHTML = P.hero(false, E.heroLook(state.stage + 1)); renderReward(dom.gateReward); playSfx('victory'); openModal('gateModal'); return; }
    renderTraining();
    openModal('trainingModal');
    if (justWon) walkHero(dom.trainingJourney);
    justWon = false;
  }

  function onUpgradeClick(e) {
    const button = e.currentTarget;
    const type = button.getAttribute('data-upgrade');
    if (!state || (state.phase !== 'training' && state.phase !== 'defeat')) return;
    const lost = state.phase === 'defeat', p = E.purse(state);
    const res = E.buyUpgrade(state, type);
    if (!res.ok) {
      playSfx('invalid');
      return;
    }
    playSfx('upgrade');
    renderPlayer();
    renderCodex();
    updateHeader();
    if (lost) renderDefeat(); else renderTraining();
    retrigger(button, 'is-bought', 420);
    saveState();
    showToast(type === 'atk'
      ? 'Attack forged · base ATK is now ' + E.attackForRank(p.atkRank) + '.'
      : type === 'time' ? 'Focus deepened · you now have ' + E.turnSeconds({ player: p }) + ' seconds a turn.'
      : 'Vitality raised · max HP is now ' + p.maxHp + '.');
    if (document.activeElement === button && button.disabled) {
      const next = [dom.upgradeAtk, dom.upgradeHp, dom.upgradeTime].find((el) => !el.disabled && el.offsetParent) ||
        (state.perkOffer ? (lost ? dom.defeatPerks : dom.trainingPerks).querySelector('[data-perk]') : lost ? dom.retryBtn : dom.nextRiftBtn);
      next.focus({ preventScroll: true });
    }
  }

  function hideToast() {
    if (!dom.toast) return;
    clearTimeout(toastTimer);
    dom.toast.hidden = true;
  }

  function logArrival() {
    const e = state.enemy, ai = E.aiTierForStage(state.stage, e.isBoss);
    state.logs = [{
      type: 'system',
      text: 'Rift ' + pad(state.stage) + ': ' + e.name + (known('insight') ? ' (' + ai.name + '). Weak to ' + runeNames([e.weak]) + ', tough against ' + runeNames([e.resist]) : '') + '.'
    }];
  }

  function advanceStage() {
    if (!state) return;
    hideToast();
    E.advanceStage(state, newRng());
    logArrival();
    setBest(state.stage);
    selected = null;
    dragState = null;
    ui.focusIndex = 0;
    locked = false;
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    announceRealm();
    openTurn();
    playSfx('clear');
  }

  function onNextRift() {
    if (!state || state.phase !== 'training' || state.perkOffer) return;
    if (pathPending()) { playSfx('click'); openPath(openTrainingModal); return; }
    closeModal(false);
    advanceStage();
    try { const first = tileAt(ui.focusIndex); if (first) first.focus({ preventScroll: true }); } catch (err) { /* ignored */ }
  }

  // ---------------------------------------------------------------------------
  // Defeat / retry
  // ---------------------------------------------------------------------------
  function renderDefeat() {
    const tips = DEFEAT_TIPS.filter(([id]) => known(id));
    dom.defeatEyebrow.textContent = 'RIFT ' + pad(state.stage) + ' · ' + (state.enemy.isBoss ? 'BOSS' : 'WILD');
    dom.defeatStage.textContent = 'RIFT ' + pad(state.stage);
    dom.defeatBest.textContent = 'RIFT ' + pad(Math.max(bestStage, state.stage));
    dom.defeatFallen.textContent = String((state.stats && state.stats.defeats) || 0);
    dom.defeatTipText.textContent = tips[(state.stage + state.turn) % tips.length][1];
    const foe = state.enemy, left = Math.max(1, Math.ceil(100 * foe.hp / foe.maxHp));
    dom.defeatFoe.innerHTML = '<span aria-hidden="true">' + P.enemy(foe.kind) + '</span><p>' + esc(foe.name) + ' had <b>' + foe.hp + ' of ' + foe.maxHp + '</b> health left.' + (left <= 25 ? ' So close!' : '') +
      '<i aria-hidden="true"><u style="width:' + left + '%"></u></i></p>';
    renderJourney(dom.defeatJourney);
    renderPerkChoice(dom.defeatPerks, 'TAKE A PERK FOR THE REMATCH', dom.retryBtn);
    renderShop(dom.defeatShop);
    if (known('path')) renderPathCard(dom.defeatPath);
    renderTrain(dom.defeatTrain);
    const p = E.purse(state);
    dom.defeatTrain.hidden = !E.topReplay(state) && p.xp < E.upgradeCost(Math.min(p.atkRank, p.hpRank));
    renderReplay(dom.defeatReplay);
    dom.retryBtn.textContent = state.perkOffer ? 'PICK A PERK FIRST' : 'RETRY RIFT ' + pad(state.stage);
  }

  function openDefeatModal() {
    if (!state) return;
    renderDefeat();
    openModal('defeatModal');
  }

  function retryStage() {
    if (!state || !state.stageStart || state.perkOffer) return;
    hideToast();
    E.retryStage(state, newRng());
    logArrival();
    selected = null;
    dragState = null;
    ui.focusIndex = 0;
    locked = false;
    closeModal(false);
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    openTurn();
    playSfx('click');
    startAudio();
  }

  function onDefeatNewRun() {
    openConfirm({
      title: 'START A FRESH RUN?',
      body: 'You will return to Rift 01 with a clean slate: no XP, no training, base stats. Your best rift record stays safe.',
      okLabel: 'START FRESH',
      cancelLabel: 'BACK TO DEFEAT',
      onCancel: function () { if (state && state.phase === 'defeat') openDefeatModal(); },
      onConfirm: function () { startNewRunFlow(); }
    });
  }

  // ---------------------------------------------------------------------------
  // Sound + toast
  // ---------------------------------------------------------------------------
  function updateSoundLabels() {
    const on = !!(sound && sound.enabled);
    dom.soundLabel.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    dom.soundLabelShort.textContent = on ? 'SOUND' : 'MUTED';
    dom.titleSound.textContent = on ? 'SOUND ON' : 'SOUND OFF';
    dom.titleSound.setAttribute('aria-pressed', on ? 'true' : 'false');
    dom.titleSound.setAttribute('aria-label', on ? 'Sound is on. Toggle sound.' : 'Sound is off. Toggle sound.');
    dom.btnSound.setAttribute('aria-label', on ? 'Sound is on. Toggle sound.' : 'Sound is off. Toggle sound.');
    dom.btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function toggleSound() {
    if (!sound) return;
    const next = !sound.enabled;
    sound.setEnabled(next);
    lsSet(SOUND_KEY, next ? '1' : '0');
    updateSoundLabels();
    if (next) startAudio();
    playSfx('click');
    showToast(next ? 'Sound on.' : 'Sound muted.');
  }

  /** tip: up out of the way of the buttons. */
  function showToast(message, ms, tip) {
    if (!dom.toast) return;
    dom.toast.classList.toggle('toast--tip', !!tip);
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    dom.toast.style.animation = 'none';
    void dom.toast.offsetWidth;
    dom.toast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { dom.toast.hidden = true; }, ms == null ? 1900 : ms);
  }

  // ---------------------------------------------------------------------------
  // Global events
  // ---------------------------------------------------------------------------
  function onGlobalKeyDown(e) {
    if (!activeModal) return;
    if (e.key === 'Escape') {
      if (activeModal === 'rulesModal' && !rulesOnboarding) { onRulesClose(); }
      else if (activeModal === 'confirmModal') { cancelConfirm(); }
      else if (activeModal === 'collectionModal') { closeCollection(); }
      else if (activeModal === 'pathModal') { closePath(); }
      return;
    }
    if (e.key !== 'Tab') return;
    const card = dom[activeModal];
    if (!card) return;
    const focusables = $$('button:not([disabled]):not([hidden]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])', card)
      .filter((el) => el.offsetParent !== null && el.getAttribute('aria-hidden') !== 'true');
    if (!focusables.length) { e.preventDefault(); return; }
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || !card.contains(document.activeElement))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !card.contains(document.activeElement))) {
      e.preventDefault(); first.focus();
    }
  }

  function onModalLayerClick(e) {
    if (e.target !== dom.modalLayer) return;
    if (activeModal === 'rulesModal' && !rulesOnboarding) onRulesClose();
    else if (activeModal === 'confirmModal') cancelConfirm();
    else if (activeModal === 'collectionModal') closeCollection();
    else if (activeModal === 'pathModal') closePath();
  }

  function bindEvents() {
    dom.titlePrimary.addEventListener('click', handleTitlePrimary);
    dom.titleRules.addEventListener('click', function () { startAudio(); playSfx('click'); openRules(false); });
    dom.titleTutorial.addEventListener('click', function () { startAudio(); playSfx('click'); startTutorial(false); });
    dom.coachSkip.addEventListener('click', skipTutorial);
    dom.titleSound.addEventListener('click', toggleSound);
    dom.titleNew.addEventListener('click', function () { startAudio(); playSfx('click'); requestNewRun(); });

    dom.btnRules.addEventListener('click', function () { playSfx('click'); openRules(false); });
    dom.btnSound.addEventListener('click', toggleSound);
    dom.btnNew.addEventListener('click', function () { playSfx('click'); requestNewRun(); });

    dom.board.addEventListener('pointerdown', hideTileCard);
    dom.board.addEventListener('pointerover', onBoardHover);
    dom.board.addEventListener('pointerleave', hideTileCard);
    dom.board.addEventListener('pointerdown', onBoardPointerDown);
    dom.board.addEventListener('pointermove', onBoardPointerMove);
    dom.board.addEventListener('pointerup', onBoardPointerEnd);
    dom.board.addEventListener('pointercancel', onBoardPointerEnd);
    dom.board.addEventListener('lostpointercapture', onBoardPointerEnd);
    dom.board.addEventListener('click', onBoardClick);
    dom.board.addEventListener('keydown', onBoardKeyDown);
    dom.board.addEventListener('focusin', function (e) {
      const tile = e.target && e.target.closest ? e.target.closest('.tile') : null;
      if (!tile) return;
      ui.focusIndex = Number(tile.getAttribute('data-index')) || 0;
    });
    [dom.board].forEach(function (boardEl) {
      boardEl.addEventListener('animationend', function (e) {
        const el = e.target;
        if (!el || !el.classList) return;
        if (el.classList.contains('is-dropping') || el.classList.contains('is-swapping')) {
          if (e.animationName === 'tileDrop') el.classList.remove('is-dropping');
          if (e.animationName === 'tileSwapIn') el.classList.remove('is-swapping');
        }
      });
    });

    dom.upgradeAtk.addEventListener('click', onUpgradeClick);
    dom.upgradeHp.addEventListener('click', onUpgradeClick);
    dom.upgradeTime.addEventListener('click', onUpgradeClick);
    dom.eruptBtn.addEventListener('click', attemptErupt);
    dom.timerToggle.addEventListener('click', function () { playSfx('click'); setTimerOn(!timerOn); });
    dom.trainingPerks.addEventListener('click', onPerkClick);
    dom.defeatPerks.addEventListener('click', onPerkClick);
    dom.trainingSkills.addEventListener('click', onTradeClick);
    dom.trainingShop.addEventListener('click', onShopClick);
    dom.defeatShop.addEventListener('click', onShopClick);
    dom.pouch.addEventListener('click', onPouchClick);
    dom.pouch.addEventListener('pointerover', onPouchHover);
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.act')) return;
      hideTileCard();
      if (bagOpen) { bagOpen = false; if (state) renderPouch(); }
    });
    // A lifted finger also leaves the button, and must not undo its first tap.
    dom.pouch.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTileCard(); });
    dom.nextRiftBtn.addEventListener('click', onNextRift);
    [dom.titleCollection, dom.collectionBtn].forEach((el) => el.addEventListener('click', function () { playSfx('click'); openCollection(); }));
    [dom.collectionClose, dom.collectionCta].forEach((el) => el.addEventListener('click', closeCollection));
    [dom.pathClose, dom.pathCta].forEach((el) => el.addEventListener('click', closePath));
    dom.pathBody.addEventListener('click', onPathClick);
    [[dom.trainingPath, openTrainingModal], [dom.defeatPath, openDefeatModal], [dom.collectionBody, openCollection]].forEach(([box, back]) => box.addEventListener('click', function (e) {
      if (e.target.closest('[data-open-path]')) { playSfx('click'); openPath(back); }
    }));
    dom.playerSprite.addEventListener('click', function () {
      if (!state || state.phase !== 'idle' || locked || tutorial) return;
      playSfx('click');
      openPath(closeModal);
    });
    [dom.trainingReplay, dom.defeatReplay].forEach((box) => box.addEventListener('click', onReplayClick));
    dom.gateBtn.addEventListener('click', onGateClosed);
    dom.retryBtn.addEventListener('click', retryStage);
    dom.defeatNewBtn.addEventListener('click', onDefeatNewRun);
    dom.rulesCta.addEventListener('click', onRulesCta);
    dom.rulesClose.addEventListener('click', onRulesClose);
    dom.confirmCancel.addEventListener('click', cancelConfirm);
    dom.confirmOk.addEventListener('click', function () {
      const cb = confirmCallback;
      confirmCallback = null;
      confirmCancel = null;
      closeModal();
      if (typeof cb === 'function') cb();
    });
    dom.modalLayer.addEventListener('click', onModalLayerClick);
    document.addEventListener('keydown', onGlobalKeyDown);
    dom.toast.addEventListener('click', function () { dom.toast.hidden = true; });
    window.addEventListener('storage', function (e) {
      if (e.key === REWARDS_KEY && e.newValue) { keepRewards(); if (titleMode) renderJourney(dom.titleJourney); }
    });
    window.addEventListener('resize', function () {
      clearTimeout(fitTimer);
      fitTimer = setTimeout(fitMobileBoard, 60);
    });

    // Mobile browsers only let a Web Audio context leave "suspended" inside a
    // user gesture. Unlock and retry on the earliest tap/key of every visit,
    // so audio also recovers after switching apps on iOS.
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (type) {
      document.addEventListener(type, function () {
        if (!sound || !sound.enabled) return;
        startAudio();
      }, { capture: true, passive: true });
    });
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  function boot() {
    cacheDom();
    hydrateStaticArt();
    buildTitleStars();
    sound = new CS.SoundEngine(lsGet(SOUND_KEY) !== '0');
    updateSoundLabels();
    timerOn = lsGet(TIMER_KEY) !== '0';
    bestStage = loadBest();
    rewards = loadRewards();
    const saved = loadSavedState(), before = parseInt(lsGet(LEGACY_KEY), 10);
    if (saved) {
      state = saved;
      // Earlier versions stored the rift being fought. What was ever beaten stays unlocked.
      bestStage = Math.max(bestStage, state.stage, state.beaten + 1);
      state.beaten = everBeaten();
      keepRewards();
    }
    legacy = before >= 0 ? before : everBeaten();
    lsSet(LEGACY_KEY, legacy);
    if (state) state.legacy = legacy;
    fx = new FxSystem(dom.fxCanvas, dom.starCanvas);
    bindEvents();
    if (!REDUCED) setInterval(stirRune, 650);
    showTitle();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
