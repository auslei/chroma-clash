/* CHROMA CLASH — presentation, input and run management. */
(function () {
  'use strict';

  const E = window.ChromaEngine;
  const P = window.ChromaSprites;
  const CS = window.ChromaSound;

  const COLS = E.COLS, ROWS = E.ROWS, N = E.SIZE;
  const SAVE_KEY = 'chroma-clash-save-v1';
  const BEST_KEY = 'chroma-clash-best-v1';
  const SOUND_KEY = 'chroma-clash-sound-v1';
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const T = (ms) => (REDUCED ? Math.max(25, Math.round(ms * 0.3)) : ms);
  const pad = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, '0');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const COLOR_LABEL = { red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow' };
  const COLOR_PARTICLE = {
    red: ['#ff4165', '#ff8b94', '#ffd5bc', '#ffffff'],
    blue: ['#2ca9ff', '#8ce5ff', '#e6fbff', '#ffffff'],
    green: ['#45e187', '#9df8b5', '#eaffd8', '#ffffff'],
    yellow: ['#ffd348', '#fff18a', '#fffbe3', '#ffae2e']
  };
  const MODAL_KEYS = ['trainingModal', 'defeatModal', 'rulesModal', 'confirmModal'];
  const DEFEAT_TIPS = [
    'Yellow fires before red in the same cascade. A charged 5-red can flip a whole fight.',
    'Bosses open with a pre-cast ward and charge. Do not lead with your weakest red line.',
    'Upgrade costs rise fast. Save XP for the stat that fixes your next fight, or hoard it for a bigger jump.',
    'AI tiers rise at Rift 2 and Rift 4. Mastermind reads your best reply before it commits.',
    'Green lines of 5+ restore that duelist to full HP no matter how much is missing.',
    'Retry Rift keeps your camp upgrades and gives both boards a fresh start. A bad cascade is recoverable.'
  ];

  let state = null;
  let bestStage = 0;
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
      'title-sound',
      'app', 'brand-mark', 'top-stage', 'top-best', 'btn-rules', 'btn-sound', 'btn-new',
      'sound-label', 'sound-label-short', 'enemy-panel', 'enemy-eyebrow', 'enemy-name', 'boss-chip',
      'ai-chip', 'boss-boons', 'enemy-board-eyebrow',
      'enemy-flavor', 'enemy-portrait', 'enemy-sprite', 'enemy-hp-text', 'enemy-hp-track',
      'enemy-hp-fill', 'enemy-stat-attack', 'enemy-stat-charge', 'enemy-stat-ward',
      'enemy-puzzle-panel', 'enemy-board', 'enemy-board-title', 'enemy-board-live',
      'enemy-board-live-label', 'enemy-puzzle-note', 'combat-log',
      'turn-bar', 'turn-title', 'turn-sub', 'chain-meter', 'board-frame', 'board', 'player-panel',
      'player-sprite', 'level-chip', 'player-hp-text', 'player-hp-track', 'player-hp-fill',
      'stat-attack', 'stat-xp', 'stat-charge', 'stat-ward', 'codex-rows', 'fx-layer', 'callout', 'flash-layer',
      'modal-layer', 'training-modal', 'training-eyebrow', 'training-sub', 'training-xp',
      'training-atk', 'training-hp', 'training-fallen', 'upgrade-atk', 'upgrade-hp',
      'upgrade-atk-icon', 'upgrade-hp-icon', 'upgrade-atk-desc', 'upgrade-hp-desc',
      'upgrade-atk-rank', 'upgrade-hp-rank', 'upgrade-atk-cost', 'upgrade-hp-cost',
      'next-rift', 'next-enemy-name', 'next-enemy-hp', 'next-enemy-atk', 'next-enemy-sprite',
      'next-growth-chip', 'next-ai-chip', 'next-boss-note',
      'next-rift-btn', 'defeat-modal', 'defeat-eyebrow', 'defeat-art', 'defeat-stage',
      'defeat-best', 'defeat-fallen', 'defeat-tip-text', 'retry-btn', 'defeat-new-btn',
      'rules-modal', 'rules-close', 'rules-eyebrow', 'rules-title', 'rules-body', 'rules-cta',
      'confirm-modal', 'confirm-title', 'confirm-body', 'confirm-cancel', 'confirm-ok', 'toast'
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

  function loadSavedState() {
    const raw = lsGet(SAVE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!E.isValidState(parsed)) return null;
      parsed.logs = (Array.isArray(parsed.logs) ? parsed.logs : [])
        .filter((entry) => entry && typeof entry.text === 'string' && entry.text.length < 260)
        .slice(-14)
        .map((entry) => ({ type: String(entry.type || 'system'), text: entry.text }));
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function saveState() {
    if (!state) return;
    if (['idle', 'training', 'defeat'].indexOf(state.phase) === -1) return;
    lsSet(SAVE_KEY, JSON.stringify(state));
    lsSet(BEST_KEY, String(bestStage));
  }

  function loadBest() {
    const n = parseInt(lsGet(BEST_KEY), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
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
    const body = document.body;
    const hadEnemyTurn = body.classList.contains('is-enemy-turn');
    const base = Math.min(52, Math.floor((window.innerWidth - 60) / 6));

    function fitCurrentLayout() {
      let cell = base;
      root.style.setProperty('--cell-fit', cell + 'px');
      let guard = 0;
      while (cell > 24 && root.scrollHeight > window.innerHeight + 1 && guard++ < 12) {
        const overflow = root.scrollHeight - window.innerHeight;
        cell = Math.max(24, cell - Math.max(1, Math.ceil(overflow / 7)));
        root.style.setProperty('--cell-fit', cell + 'px');
      }
      return cell;
    }

    // Measure BOTH stage contents (player board + hint, and the monster's
    // headered puzzle panel) and use the smaller cell for both turns. The
    // class toggle is synchronous and restored before the browser paints, so
    // switching turns no longer resizes or nudges the grid.
    body.classList.add('is-enemy-turn');
    const enemyCell = fitCurrentLayout();
    body.classList.remove('is-enemy-turn');
    const playerCell = fitCurrentLayout();
    body.classList.toggle('is-enemy-turn', hadEnemyTurn);
    root.style.setProperty('--cell-fit', Math.min(enemyCell, playerCell) + 'px');
  }

  function safeBoard(rng) {
    for (let k = 0; k < 12; k++) {
      const b = E.makeBoard(rng || E.makeRng());
      if (b) return b;
    }
    // Practically unreachable: keep the game playable even if generation fails.
    return E.createRunState().board;
  }

  // ---------------------------------------------------------------------------
  // FX: a starfield canvas, a particle canvas, and crisp DOM effects
  // ---------------------------------------------------------------------------
  class FxSystem {
    constructor(fxCanvas, starCanvas) {
      this.fxCanvas = fxCanvas;
      this.starCanvas = starCanvas;
      this.fxCtx = fxCanvas.getContext('2d');
      this.starCtx = starCanvas.getContext('2d');
      this.particles = [];
      this.stars = [];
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
        const y = Math.round(st.y * this.h);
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
      ctx.globalAlpha = 1;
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
        p.vy += p.gravity * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        const s = Math.max(1, Math.round(p.size * (0.45 + alpha * 0.55)));
        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - s / 2 - 2), Math.round(p.y - s / 2 - 2), s + 4, s + 4);
        ctx.globalAlpha = Math.min(1, alpha * 1.2);
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        alive.push(p);
      }
      ctx.globalAlpha = 1;
      this.particles = alive;
    }
  }

  function rectCenter(el) {
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function actorBoard(actor) {
    return actor === 'enemy' ? dom.enemyBoard : dom.board;
  }

  function getBoardArray(actor) {
    return actor === 'enemy' ? state.enemyBoard : state.board;
  }

  function setBoardArray(actor, board) {
    if (actor === 'enemy') state.enemyBoard = board;
    else state.board = board;
  }

  function targetActor(actor) {
    return actor === 'enemy' ? 'player' : 'enemy';
  }

  function tileCenter(i, actor) {
    return rectCenter(tileAt(i, actor));
  }

  function clusterCenter(cells, actor) {
    const fallback = rectCenter(actorBoard(actor));
    if (!cells || !cells.length) return fallback;
    let x = 0, y = 0, n = 0;
    for (const i of cells) {
      const el = tileAt(i, actor);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      x += r.left + r.width / 2; y += r.top + r.height / 2; n++;
    }
    return n ? { x: x / n, y: y / n } : fallback;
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
    dom.brandMark.innerHTML = P.tile('yellow');
    dom.titleRunes.innerHTML = P.runeRow();
    dom.titleHero.innerHTML = P.hero();
    dom.titleEnemy.innerHTML = P.enemy('knight');
    dom.playerSprite.innerHTML = P.hero();
    dom.upgradeAtkIcon.innerHTML = P.tile('red');
    dom.upgradeHpIcon.innerHTML = P.tile('green');
    dom.defeatArt.innerHTML = P.hero();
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
    document.body.classList.remove('modal-open');
    dom.titleScreen.hidden = false;
    dom.app.inert = true;
    dom.app.setAttribute('aria-hidden', 'true');
    hideAllModals();
    updateBestDisplays();
    dom.titleEnemy.innerHTML = P.enemy(state && state.enemy ? state.enemy.kind : 'knight');
    dom.titlePrimaryLabel.textContent = state ? 'CONTINUE RIFT ' + pad(state.stage) : 'ENTER THE RIFT';
    dom.titleNew.hidden = !state;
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
    else startNewRunFlow();
  }

  function startNewRunFlow() {
    stopHintTimer();
    hideAllModals();
    hideTitle();
    state = E.createRunState();
    state.logs = [{ type: 'system', text: 'A wild rift splits the dark. Four colours hum in the quiet.' }];
    selected = null;
    locked = true;
    ui.focusIndex = 0;
    setBest(1);
    saveState();
    renderAll();
    openRules(true);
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
    saveState();
    scheduleHint();
    playSfx('click');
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
      saveState();
      scheduleHint();
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function updateHeader() {
    if (!state) return;
    dom.topStage.textContent = 'RIFT ' + pad(state.stage) + ' · ' + (state.enemy.isBoss ? 'BOSS' : 'WILD');
    dom.topBest.textContent = pad(bestStage);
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
    dom.enemyHpTrack.classList.toggle('is-low', pct <= 30 && hp > 0);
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
    dom.playerHpTrack.classList.toggle('is-low', pct <= 30 && hp > 0);
    dom.statAttack.textContent = String(E.attackForRank(p.atkRank));
    dom.statXp.textContent = String(p.xp);
    dom.statAttack.classList.toggle('is-long', dom.statAttack.textContent.length > 5);
    dom.statXp.classList.toggle('is-long', dom.statXp.textContent.length > 5);
    const charge = state.pendingYellow || 0;
    dom.statCharge.textContent = charge > 0 ? '+' + Math.round(charge * 100) + '%' : '—';
    dom.statCharge.parentElement.classList.toggle('is-charged', charge > 0);
    const ward = clamp(state.shield || 0, 0, 1);
    dom.statWard.textContent = ward > 0 ? Math.round(ward * 100) + '%' : '—';
    dom.statWard.parentElement.classList.toggle('is-warded', ward > 0);
    dom.levelChip.textContent = 'RIFT ' + pad(state.stage);
  }

  function updateEnemyStats() {
    if (!state) return;
    const e = state.enemy;
    dom.enemyStatAttack.textContent = String(e.attack);
    dom.enemyStatAttack.classList.toggle('is-long', dom.enemyStatAttack.textContent.length > 5);
    const charge = state.enemyPending || 0;
    dom.enemyStatCharge.textContent = charge > 0 ? '+' + Math.round(charge * 100) + '%' : '—';
    dom.enemyStatCharge.parentElement.classList.toggle('is-charged', charge > 0);
    const ward = clamp(state.enemyWard || 0, 0, 1);
    dom.enemyStatWard.textContent = ward > 0 ? Math.round(ward * 100) + '%' : '—';
    dom.enemyStatWard.parentElement.classList.toggle('is-warded', ward > 0);
  }

  function updateBattleStats() {
    updatePlayerHud();
    updateEnemyStats();
  }

  const AI_ROMAN = ['', 'I', 'II', 'III'];

  function aiTierLabel(info) {
    return 'AI ' + AI_ROMAN[info.tier] + ' · ' + info.name.toUpperCase();
  }

  function aiThinkingNote() {
    const info = E.aiTierForStage(state.stage, state.enemy.isBoss);
    if (info.tier === 1) return 'Scout AI: it takes the strongest obvious line on its own board.';
    if (info.tier === 2) return 'Tactician AI: it prices wards and heals against your best available red line.';
    return 'Mastermind AI: it simulates its swap, then your best reply, before committing.';
  }

  function bossBoonText(enemy) {
    if (!enemy || !enemy.isBoss) return '';
    return '+' + Math.round((E.BOSS_HP_MULT - 1) * 100) + '% HP · +' +
      Math.round((E.BOSS_ATK_MULT - 1) * 100) + '% RED · opens with ' +
      Math.round(E.BOSS_START_WARD * 100) + '% ward and a +' +
      Math.round(E.BOSS_START_CHARGE * 100) + '% charge';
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
    dom.enemyBoardEyebrow.textContent = 'MONSTER\'S PUZZLE · ' + aiInfo.name.toUpperCase();
    dom.enemyPanel.classList.toggle('is-boss', !!e.isBoss);
    dom.enemySprite.innerHTML = P.enemy(e.kind);
    dom.enemyPortrait.classList.toggle('is-defeated', e.hp <= 0 && state.phase === 'training');
    updateEnemyHud();
    updateEnemyStats();
  }

  function renderPlayer() {
    dom.playerSprite.innerHTML = P.hero();
    updatePlayerHud();
  }

  function codexRowHTML(color, baseAttack, pending) {
    const meta = E.COLOR_META[color];
    const pendingPct = Math.round((pending || 0) * 100);
    const badge = color === 'red'
      ? (pending > 0 ? 'CHARGED +' + pendingPct + '%' : 'SUPER 5+')
      : (color === 'blue' ? 'WARD' : (color === 'green' ? 'FULL 5+' : 'NEXT RED'));
    const notes = {
      red: '5+ adds SUPER. The defender\'s ward reduces both parts of the hit.',
      blue: 'Best ward blocks part of the next incoming red match, then is spent.',
      green: '5+ restores all HP.',
      yellow: 'Best charge powers that duelist\'s next red match.'
    };
    const values = E.SCALES.map((n) => {
      let value = '', tag = '', isSuper = false;
      if (color === 'red') {
        value = String(E.previewRed(baseAttack, n, 0).normal);
        if (n >= 5) { tag = 'SUPER'; isSuper = true; }
      } else if (color === 'blue') {
        value = Math.round(E.BLUE_WARD[n] * 100) + '%';
      } else if (color === 'green') {
        if (n >= 5) { value = 'FULL'; tag = '5+'; isSuper = true; }
        else value = String(Math.round(E.BASE_HEAL * E.GREEN_MULT[n]));
      } else {
        value = '+' + Math.round(E.YELLOW_CHARGE[n] * 100) + '%';
      }
      return '<span class="codex-val' + (isSuper ? ' is-super' : '') + '"><b>' + value + '</b>' +
        (tag ? '<i>' + tag + '</i>' : '') + '</span>';
    }).join('');
    const charged = color === 'red' && pending > 0;
    return '<div class="codex-row codex-row--' + color + (charged ? ' is-charged' : '') + '" data-codex-color="' + color + '">' +
      '<div class="codex-row-head">' +
        '<span class="codex-rune" aria-hidden="true">' + P.tile(color) + '</span>' +
        '<span class="codex-name"><b>' + esc(meta.name.toUpperCase()) + '</b><small>' + esc(meta.action) + '</small></span>' +
        '<span class="codex-badge">' + badge + '</span>' +
      '</div>' +
      '<div class="codex-values" aria-label="' + esc(meta.name) + ' effect by match length">' + values + '</div>' +
      '<p class="codex-note">' + esc(notes[color]) + '</p>' +
    '</div>';
  }

  function renderCodex() {
    const base = E.attackForRank(state ? state.player.atkRank : 0);
    const pending = state ? (state.pendingYellow || 0) : 0;
    dom.codexRows.innerHTML = ['red', 'blue', 'green', 'yellow']
      .map((c) => codexRowHTML(c, base, pending)).join('');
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

  function tileAt(i, actor) {
    const boardEl = actorBoard(actor);
    if (!boardEl) return null;
    const el = boardEl.children[i];
    return el && el.classList && el.classList.contains('tile') ? el : null;
  }

  function getCellStep(actor) {
    const boardEl = actorBoard(actor);
    const first = boardEl && boardEl.querySelector('.tile');
    if (!first) return 1;
    const gapRaw = window.getComputedStyle(boardEl).columnGap;
    const gap = parseFloat(gapRaw);
    return first.getBoundingClientRect().width + (Number.isFinite(gap) ? gap : 0);
  }

  function applyDropOffsets(actor) {
    const boardEl = actorBoard(actor);
    const step = getCellStep(actor);
    $$('.tile.is-dropping', boardEl).forEach((el) => {
      const rows = Number(el.getAttribute('data-drop-rows')) || 1;
      const index = Number(el.getAttribute('data-index')) || 0;
      const row = Math.floor(index / COLS);
      const delay = REDUCED ? 0 : (ROWS - 1 - row) * 16;
      el.style.setProperty('--drop-y', (-rows * step).toFixed(1) + 'px');
      el.style.setProperty('--drop-delay', delay + 'ms');
    });
  }

  function applySwapOffsets(actor, a, b) {
    const step = getCellStep(actor);
    const elA = tileAt(a, actor), elB = tileAt(b, actor);
    if (!elA || !elB) return;
    const ra = Math.floor(a / COLS), ca = a % COLS;
    const rb = Math.floor(b / COLS), cb = b % COLS;
    const ax = (cb - ca) * step, ay = (rb - ra) * step;
    // After the swap, the tile sitting at A came from B and vice-versa.
    elA.style.setProperty('--swap-x', ax.toFixed(1) + 'px');
    elA.style.setProperty('--swap-y', ay.toFixed(1) + 'px');
    elB.style.setProperty('--swap-x', (-ax).toFixed(1) + 'px');
    elB.style.setProperty('--swap-y', (-ay).toFixed(1) + 'px');
    elA.classList.add('is-swapping');
    elB.classList.add('is-swapping');
  }

  function renderBoard(actor, opts) {
    actor = actor === 'enemy' ? 'enemy' : 'player';
    opts = opts || {};
    if (!state) return;
    const boardEl = actorBoard(actor);
    const isPlayer = actor === 'player';
    const hadFocus = isPlayer && boardEl.contains(document.activeElement);
    const drops = opts.drops || null;
    const incoming = opts.incoming || null;
    const boardData = getBoardArray(actor);
    let html = '';
    for (let i = 0; i < N; i++) {
      const color = boardData[i];
      const y = Math.floor(i / COLS), x = i % COLS;
      let cls = 'tile tile--' + color;
      let dropRows = 0;
      if (drops && drops[i] > 0) { cls += ' is-dropping'; dropRows = drops[i]; }
      if (isPlayer) {
        const label = COLOR_LABEL[color] + ' ' + E.COLOR_META[color].name + ' rune, row ' + (y + 1) + ', column ' + (x + 1);
        html += '<button type="button" class="' + cls + '" data-index="' + i + '" data-drop-rows="' + dropRows +
          '" tabindex="' + (i === ui.focusIndex ? '0' : '-1') + '" aria-label="' + esc(label) + '" aria-pressed="false">' +
          P.tile(color) + '</button>';
      } else {
        html += '<div class="' + cls + '" data-index="' + i + '" data-drop-rows="' + dropRows + '" aria-hidden="true">' +
          P.tile(color) + '</div>';
      }
    }
    boardEl.innerHTML = html;
    if (drops && drops.some((v) => v > 0)) applyDropOffsets(actor);
    if (incoming) applySwapOffsets(actor, incoming.a, incoming.b);
    if (hadFocus) {
      const el = tileAt(clamp(ui.focusIndex, 0, N - 1), 'player');
      if (el) { try { el.focus({ preventScroll: true }); } catch (err) { /* ignored */ } }
    }
    if (isPlayer) syncSelection();
  }

  function syncSelection() {
    $$('.tile', dom.board).forEach((el) => {
      const i = Number(el.getAttribute('data-index'));
      const isSel = selected === i;
      el.classList.toggle('is-selected', isSel);
      el.setAttribute('aria-pressed', isSel ? 'true' : 'false');
    });
  }

  function setTurnPhase(phase, title, sub) {
    dom.turnBar.dataset.phase = phase;
    dom.turnTitle.textContent = title;
    dom.turnSub.textContent = sub;
  }

  function setChain(wave) {
    if (wave >= 2) {
      dom.chainMeter.hidden = false;
      dom.chainMeter.innerHTML = 'CHAIN <b>×' + wave + '</b>';
    } else {
      dom.chainMeter.hidden = true;
    }
  }

  const PUZZLE_COPY = {
    waiting: {
      title: 'WAITING FOR ITS TURN', live: 'QUEUED',
      note: 'When your runes settle, it swaps on this board and triggers the same four effects.'
    },
    thinking: {
      title: 'READING ITS BOARD...', live: 'SOLVING',
      note: 'It scores every legal swap using exactly the rune rules you use.'
    }
  };

  function setEnemyPuzzleStatus(mode, title, note, liveLabel) {
    const copy = PUZZLE_COPY[mode] || {};
    const active = mode !== 'waiting';
    dom.enemyPuzzlePanel.classList.toggle('is-active', active);
    const nextTitle = title != null ? title : copy.title || PUZZLE_COPY.waiting.title;
    dom.enemyBoardTitle.textContent = nextTitle;
    dom.enemyBoardTitle.title = nextTitle;
    dom.enemyBoardLiveLabel.textContent = liveLabel || copy.live || 'SWAP';
    dom.enemyPuzzleNote.textContent = note != null ? note : copy.note || PUZZLE_COPY.waiting.note;
    fitMobileBoard();
  }

  function renderAll() {
    if (!state) return;
    document.body.classList.remove('is-enemy-turn');
    setEnemyPuzzleStatus('waiting');
    updateHeader();
    renderEnemy();
    renderPlayer();
    renderCodex();
    renderBoard('player');
    renderBoard('enemy');
    renderCombatLog();
    if (state.phase === 'training') setTurnPhase('cleared', 'RIFT CLEARED', 'CLAIM YOUR SPOILS');
    else if (state.phase === 'defeat') setTurnPhase('defeat', 'RIFT LOST', 'THE LIGHT ENDURES');
    else if (state.phase === 'enemy') setTurnPhase('enemy', 'MONSTER TURN', 'SOLVING ITS PUZZLE');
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

  function logClusterEvent(ev) {
    const n = ev.n;
    const enemyActor = ev.actor === 'enemy';
    const who = state.enemy.name;
    if (ev.type === 'yellow') {
      const pct = Math.round(ev.pending * 100);
      if (enemyActor) {
        pushLog('yellow', ev.upgraded
          ? who + '\'s Sun Charge ×' + n + ': its next red gains +' + pct + '%.'
          : who + '\'s Sun Charge ×' + n + ': keeps the stronger +' + pct + '% charge.');
      } else {
        pushLog('yellow', ev.upgraded
          ? 'Sun Charge ×' + n + ': next red match gains +' + pct + '%.'
          : 'Sun Charge ×' + n + ': kept the stronger +' + pct + '% charge.');
      }
      return;
    }
    if (ev.type === 'red') {
      let text;
      if (ev.ward >= 1 && ev.totalDamage === 0) {
        text = enemyActor
          ? who + '\'s Ember Fang ×' + n + ' is completely blocked by your ward!'
          : 'Your Ember Fang ×' + n + ' is completely blocked by ' + who + '\'s ward!';
      } else {
        text = enemyActor
          ? who + '\'s Ember Fang ×' + n + ' hits you for ' + ev.normalDamage
          : 'Ember Fang ×' + n + ' hits for ' + ev.normalDamage;
        if (ev.charge > 0) text += ' (includes +' + ev.chargeBonus + ' Sun Charge)';
        if (ev.ward > 0) text += ' — ' + Math.round(ev.ward * 100) + '% ward blocks ' + ev.prevented + ' more';
        if (ev.superRaw > 0) {
          if (ev.superDamage > 0) text += ' — SUPER rips away ' + ev.superDamage + ' HP!';
          else text += ev.ward >= 1 ? ' — its SUPER is fully blocked!' : ' — SUPER is blocked!';
        }
        if (ev.killed) text += enemyActor ? ' You fall.' : ' Enemy defeated.';
        else text += '.';
      }
      pushLog('red', text);
      return;
    }
    if (ev.type === 'green') {
      const prefix = enemyActor ? who + '\'s Verdant Sigil ×' + n : 'Verdant Sigil ×' + n;
      if (ev.amount <= 0) pushLog('green', prefix + ': already at full HP.');
      else if (ev.full) pushLog('green', prefix + ': FULL BLOOM — restored ' + ev.amount + ' HP.');
      else pushLog('green', prefix + ': restored ' + ev.amount + ' HP.');
      return;
    }
    if (ev.type === 'blue') {
      const pct = Math.round(ev.shield * 100);
      if (enemyActor) {
        pushLog('blue', ev.improved
          ? who + '\'s Tide Ward ×' + n + ': its ward rises to ' + pct + '% against your next red match.'
          : who + '\'s Tide Ward ×' + n + ': its ward stays at ' + pct + '%.');
      } else {
        pushLog('blue', ev.improved
          ? 'Tide Ward ×' + n + ': your ward rises to ' + pct + '% against the monster\'s next red match.'
          : 'Tide Ward ×' + n + ': your ward stays at ' + pct + '%.');
      }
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
  }
  function scheduleHint() {
    stopHintTimer();
    clearHintClasses();
    if (REDUCED) return;
    hintTimer = setTimeout(() => {
      hintTimer = null;
      if (locked || !state || state.phase !== 'idle' || selected !== null) return;
      const move = E.choosePlayerMove(state) || E.findPossibleMove(state.board);
      if (!move) return;
      hintCells = [move.a, move.b];
      hintCells.forEach((i) => { const el = tileAt(i); if (el) el.classList.add('is-hint'); });
    }, 6200);
  }

  function handleTap(idx) {
    if (locked || !state || state.phase !== 'idle') return;
    if (idx < 0 || idx >= N) return;
    if (selected === null) {
      selected = idx;
      playSfx('select');
      syncSelection();
      return;
    }
    if (selected === idx) {
      selected = null;
      playSfx('click');
      syncSelection();
      return;
    }
    if (E.areAdjacent(selected, idx)) {
      const a = selected;
      selected = null;
      dragState = null;
      syncSelection();
      attemptSwap(a, idx);
      return;
    }
    selected = idx;
    playSfx('select');
    syncSelection();
  }

  function onBoardPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest('.tile') : null;
    if (!target || !dom.board.contains(target)) return;
    if (locked || !state || state.phase !== 'idle') return;
    const idx = Number(target.getAttribute('data-index'));
    if (!Number.isFinite(idx)) return;
    ui.focusIndex = idx;
    clearHintTimer();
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
    syncSelection();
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
    clearHintTimer();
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
      selected = null; syncSelection(); e.preventDefault(); return;
    }
    if (next >= 0 && next !== idx) {
      e.preventDefault();
      clearHintTimer();
      ui.focusIndex = next;
      const el = tileAt(next);
      if (el) el.focus({ preventScroll: true });
      syncSelection();
    }
  }

  // ---------------------------------------------------------------------------
  // Animations for individual effects
  // ---------------------------------------------------------------------------
  async function presentCluster(cluster, ev, actor) {
    actor = actor === 'enemy' ? 'enemy' : 'player';
    const fromEnemy = actor === 'enemy';
    const srcName = state.enemy.name.toUpperCase();
    const color = ev.color;
    const n = ev.n;
    const center = clusterCenter(cluster.cells, actor);

    if (color === 'yellow') {
      const pct = Math.round(ev.pending * 100);
      playSfx('yellow');
      ringPulse(center.x, center.y, '#ffd348');
      burstAt(center.x, center.y, COLOR_PARTICLE.yellow, 18, 0.85);
      if (fromEnemy) {
        const ec = enemyCenter();
        floatText(ec.x, ec.y - 12, 'NEXT RED +' + pct + '%', 'yellow', 'sm');
      } else {
        floatText(center.x, center.y - 18, 'NEXT RED +' + pct + '%', 'yellow', 'sm');
      }
      showCallout(
        ev.upgraded ? 'SUN CHARGE' : 'CHARGE KEPT', 'yellow',
        (fromEnemy ? srcName + '\'S NEXT RED ' : 'NEXT RED MATCH ') + '+' + pct + '%'
      );
      updatePlayerHud();
      updateEnemyStats();
      renderCodex();
      await wait(T(330));
      return;
    }

    if (color === 'red') {
      const targetIsPlayer = fromEnemy;
      const targetPos = targetIsPlayer ? playerCenter() : enemyCenter();
      const beamColor = fromEnemy ? '#ff7b3f' : '#ff4165';
      const tone = fromEnemy ? 'enemyred' : 'red';
      const hasSuper = ev.superRaw > 0;
      const wardPct = Math.round(ev.ward * 100);
      playSfx('red');
      beamFx(center, targetPos, beamColor);
      await wait(T(105));
      if (targetIsPlayer) hitPlayer(); else hitEnemy();
      playSfx('hit');
      shake(hasSuper ? 'lg' : 'sm');
      flashScreen(beamColor);
      const hpAfterNormal = Math.max(0, ev.hpBefore - ev.normalDamage);
      if (targetIsPlayer) {
        updatePlayerHud(hpAfterNormal); updateEnemyHud(); updateEnemyStats(); renderCodex();
      } else {
        updateEnemyHud(hpAfterNormal); updatePlayerHud(); updateEnemyStats(); renderCodex();
      }
      floatText(targetPos.x, targetPos.y - 22, '-' + ev.normalDamage, 'red', hasSuper ? 'big' : '');
      if (ev.chargeBonus > 0) floatText(targetPos.x, targetPos.y - 58, 'SUN CHARGE +' + ev.chargeBonus, 'yellow', 'sm');
      if (ev.ward > 0) floatText(targetPos.x + (targetIsPlayer ? -46 : 46), targetPos.y - 6, 'WARD ' + wardPct + '% · -' + ev.prevented, 'blue', 'sm');
      burstAt(
        targetPos.x, targetPos.y,
        targetIsPlayer ? ['#ffb347', '#ff6b3f', '#ffe1b8', '#ffffff'] : COLOR_PARTICLE.red,
        hasSuper ? 30 : 18, hasSuper ? 1.3 : 1
      );
      let sub;
      if (hasSuper) {
        sub = targetIsPlayer
          ? (ev.ward > 0 ? 'MONSTER SUPER · ' + wardPct + '% WARDED' : 'MONSTER SUPER INCOMING')
          : (ev.ward > 0 ? 'SUPER INCOMING · ' + wardPct + '% WARDED' : 'SUPER INCOMING');
      } else {
        sub = (targetIsPlayer ? srcName + ' STRIKES · ' : '') + ev.normalDamage + ' DAMAGE' +
          (ev.ward > 0 ? ' · ' + wardPct + '% WARDED' : '');
      }
      showCallout('EMBER FANG ×' + n, tone, sub);
      await wait(T(hasSuper ? 270 : 250));

      if (hasSuper) {
        flashScreen('#ffe9a6');
        shake('lg');
        playSfx('super');
        beamFx(center, targetPos, '#ffe16b');
        await wait(T(70));
        if (targetIsPlayer) hitPlayer(); else hitEnemy();
        floatText(targetPos.x, targetPos.y - 82, ev.superDamage > 0 ? 'SUPER -' + ev.superDamage : 'SUPER BLOCKED', ev.superDamage > 0 ? 'yellow' : 'blue', 'big');
        burstAt(
          targetPos.x, targetPos.y,
          ev.superDamage > 0 ? ['#ffe04b', '#ff4165', '#ffffff', '#ff9b63'] : COLOR_PARTICLE.blue,
          ev.superDamage > 0 ? 42 : 24, ev.superDamage > 0 ? 1.75 : 1
        );
        if (ev.superDamage > 0) {
          const superSub = targetIsPlayer
            ? 'MONSTER 5+ HIT · 50% REMAINING HP · -' + ev.superDamage
            : '50% OF REMAINING HP RIP · -' + ev.superDamage;
          showCallout('SUPER SLASH!', 'super', superSub);
        } else {
          showCallout('SUPER BLOCKED!', 'blue', ev.ward >= 1 ? 'THE WARD HOLDS · NO DAMAGE' : 'THE WARD SOAKS THE SUPER');
        }
        updatePlayerHud(); updateEnemyHud(); updateEnemyStats(); renderCodex();
        await wait(T(440));
      } else {
        updatePlayerHud(); updateEnemyHud(); updateEnemyStats(); renderCodex();
        await wait(T(150));
      }
      return;
    }

    if (color === 'green') {
      const actorPos = fromEnemy ? enemyCenter() : playerCenter();
      playSfx(ev.full && ev.amount > 0 ? 'heal' : 'green');
      ringPulse(center.x, center.y, '#45e187');
      burstAt(center.x, center.y, COLOR_PARTICLE.green, ev.full ? 26 : 18, ev.full ? 1.15 : 0.85);
      if (ev.amount > 0) floatText(actorPos.x, actorPos.y - 8, '+' + ev.amount + ' HP', 'green', ev.full ? 'big' : '');
      else floatText(actorPos.x, actorPos.y - 8, 'HP FULL', 'green', 'sm');
      let sub;
      if (ev.amount > 0) {
        if (ev.full) sub = (fromEnemy ? srcName + ' · ' : '') + 'RESTORED TO FULL HEALTH';
        else sub = (fromEnemy ? srcName + ' · ' : '') + '+' + ev.amount + ' HP RESTORED';
      } else sub = 'HP ALREADY FULL';
      showCallout(ev.full ? 'FULL BLOOM' : 'VERDANT SIGIL ×' + n, 'green', sub);
      updatePlayerHud(); updateEnemyHud(); updateEnemyStats();
      await wait(T(ev.full ? 420 : 340));
      return;
    }

    if (color === 'blue') {
      const pct = Math.round(ev.shield * 100);
      const actorPos = fromEnemy ? enemyCenter() : playerCenter();
      playSfx('blue');
      ringPulse(center.x, center.y, '#2ca9ff');
      burstAt(center.x, center.y, COLOR_PARTICLE.blue, 18, 0.85);
      if (fromEnemy) enemyWardFlash(); else wardFlash();
      floatText(actorPos.x, actorPos.y - 8, 'WARD ' + pct + '%', 'blue', 'sm');
      const sub = fromEnemy
        ? srcName + '\'S WARD · BLOCKS ' + pct + '% OF YOUR NEXT RED'
        : pct + '% OF THE MONSTER\'S NEXT RED BLOCKED';
      showCallout('TIDE WARD ×' + n, 'blue', sub);
      updatePlayerHud(); updateEnemyHud(); updateEnemyStats();
      await wait(T(350));
    }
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

  function describeEnemyPlan(choice) {
    const labels = E.orderClusters(choice.clusters).map((c) => {
      const n = Math.min(7, c.cells.length);
      if (c.color === 'red') return (n >= 5 ? 'SUPER ' : '') + n + '-RED';
      return n + '-' + c.color.toUpperCase();
    });
    const title = labels.join(' + ') || 'SWAP';
    const ev = choice.evaluation;
    let note;
    if (ev.lethal) note = 'Lethal line spotted: ' + ev.damage + ' damage is enough to finish you.';
    else if (ev.healed > 0 && ev.damage <= 0) note = 'It is hurt and takes the heal: +' + ev.healed + ' HP.';
    else if (ev.chargeGain > 0 && ev.damage > 0) note = 'Charged combo: +' + ev.damage + ' damage from one YELLOW → RED line.';
    else if (ev.chargeGain > 0) note = 'It stores a stronger Sun Charge for its next red match.';
    else if (ev.wardGain > 0 && ev.damage <= 0) note = 'It raises a ' + Math.round(ev.wardGain * 100) + '% ward against your next red match.';
    else if (ev.damage > 0) note = 'It lines up ' + ev.damage + ' damage with its rune swap.';
    else note = 'It plays the runes in front of it.';
    return { title, note };
  }

  function finishEnemyPuzzleTurn() {
    document.body.classList.remove('is-enemy-turn');
    setEnemyPuzzleStatus('waiting');
    if (!state || state.player.hp <= 0) return;
    state.turn = (state.turn || 1) + 1;
    state.phase = 'idle';
    locked = false;
    selected = null;
    dragState = null;
    setTurnPhase('idle', 'YOUR TURN', 'MAKE A MATCH');
    setChain(0);
    updatePlayerHud();
    updateEnemyHud();
    updateEnemyStats();
    renderCodex();
    updateHeader();
    saveState();
    scheduleHint();
  }

  /**
   * The monster's puzzle turn: show its board, let the AI read a swap, animate
   * the swap, then resolve its clusters with exactly the same engine maths as
   * the player's turns (actor = 'enemy').
   */
  async function enemyPuzzleTurn() {
    if (!state) return;
    state.phase = 'enemy';
    locked = true;
    selected = null;
    dragState = null;
    syncSelection();
    clearHintTimer();
    document.body.classList.add('is-enemy-turn');
    setEnemyPuzzleStatus('thinking');
    dom.enemyPuzzleNote.textContent = aiThinkingNote();
    fitMobileBoard();
    setTurnPhase('enemy', 'MONSTER TURN', 'SOLVING ITS PUZZLE');
    setChain(0);
    playSfx('enemyWarn');
    updatePlayerHud();
    updateEnemyHud();
    updateEnemyStats();
    await wait(T(520));

    const rng = E.makeRng(((Date.now() & 0x7fffffff) ^ ((Math.random() * 1e9) | 0)) >>> 0);

    // Dead monster board: recast it before the AI reads a move.
    if (!E.findPossibleMove(state.enemyBoard)) {
      setEnemyPuzzleStatus('plan', 'NO MOVES · RECASTING...', 'The monster recasts its dead rune board.', 'SHUFFLE');
      pushLog('system', state.enemy.name + ' recasts its dead rune board.');
      await wait(T(360));
      state.enemyBoard = safeBoard(rng);
      renderBoard('enemy', { drops: new Array(N).fill(7) });
      playSfx('shuffle');
      await wait(T(460));
    }

    const choice = E.chooseEnemyMove(state);
    if (!choice) { finishEnemyPuzzleTurn(); return; }
    const plan = describeEnemyPlan(choice);
    setEnemyPuzzleStatus('plan', plan.title, plan.note, 'SWAP');
    await wait(T(480));

    // Show the AI's chosen swap on its own board.
    state.enemyBoard = E.swapped(state.enemyBoard, choice.a, choice.b);
    renderBoard('enemy', { incoming: { a: choice.a, b: choice.b } });
    playSfx('swap');
    setTurnPhase('enemy', 'MONSTER SWAP', plan.title);
    await wait(T(140));

    const clusters = E.findClusters(state.enemyBoard);
    if (clusters.length) await resolveWaves('enemy', clusters, rng);

    if (state.player.hp <= 0) {
      await handleDefeat();
      return;
    }
    finishEnemyPuzzleTurn();
  }

  /** Resolve one or more chain waves for the given actor on its own board. */
  async function resolveWaves(actor, initialClusters, rng) {
    const fromEnemy = actor === 'enemy';
    let wave = 1;
    let matches = initialClusters;

    while (matches.length && wave <= 24) {
      setChain(wave);
      if (wave >= 2) {
        showCallout(
          'CHAIN ×' + wave, fromEnemy ? 'enemyred' : 'combo',
          fromEnemy ? state.enemy.name.toUpperCase() + ' KEEPS GOING' : 'THE FALLING RUNES ALIGN'
        );
        await wait(T(240));
      }

      const ordered = E.orderClusters(matches);
      const matchedSet = new Set();
      matches.forEach((cluster) => cluster.cells.forEach((i) => matchedSet.add(i)));
      matchedSet.forEach((i) => { const el = tileAt(i, actor); if (el) el.classList.add('is-matched'); });

      for (const cluster of ordered) {
        cluster.cells.forEach((i) => { const el = tileAt(i, actor); if (el) el.classList.add('is-firing'); });
        const ev = E.applyCluster(state, cluster, actor);
        logClusterEvent(ev);
        await presentCluster(cluster, ev, actor);
        cluster.cells.forEach((i) => { const el = tileAt(i, actor); if (el) el.classList.remove('is-firing'); });
        if (targetActor(actor) === 'enemy' ? state.enemy.hp <= 0 : state.player.hp <= 0) break;
        await wait(T(35));
      }

      // Pop every matched tile, then let that actor's board fall and refill.
      const boardNow = getBoardArray(actor);
      matchedSet.forEach((i) => {
        const el = tileAt(i, actor);
        if (!el) return;
        el.classList.remove('is-firing');
        el.classList.add('is-clearing');
        if (!REDUCED) {
          const c = tileCenter(i, actor);
          const color = boardNow[i];
          burstAt(c.x, c.y, COLOR_PARTICLE[color] || ['#ffffff'], 5, 0.6);
        }
      });
      await wait(T(165));

      const collapsed = E.collapseBoard(boardNow, matchedSet, rng);
      setBoardArray(actor, collapsed.board);
      renderBoard(actor, { drops: collapsed.drops });
      playSfx('fall');
      updatePlayerHud();
      updateEnemyHud();
      updateEnemyStats();
      await wait(T(440));

      if (targetActor(actor) === 'enemy' ? state.enemy.hp <= 0 : state.player.hp <= 0) break;
      matches = E.findClusters(getBoardArray(actor));
      wave++;
    }
    setChain(0);
  }

  async function handleDefeat() {
    locked = true;
    state.phase = 'defeat';
    state.shield = 0;
    selected = null;
    dragState = null;
    document.body.classList.remove('is-enemy-turn');
    setEnemyPuzzleStatus('waiting');
    updatePlayerHud();
    updateEnemyHud();
    updateEnemyStats();
    renderCodex();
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
    locked = true;
    state.enemy.hp = 0;
    state.phase = 'training';
    const stage = state.stage;
    const reward = E.rewardForStage(stage);
    state.lastReward = reward;
    state.player.xp = (state.player.xp || 0) + reward;
    state.stats.defeats = (state.stats.defeats || 0) + 1;
    setBest(stage);
    setTurnPhase('cleared', 'RIFT CLEARED', 'CLAIM YOUR SPOILS');
    setChain(0);
    document.body.classList.remove('is-enemy-turn');
    setEnemyPuzzleStatus('waiting');
    updateEnemyHud();
    updatePlayerHud();
    updateEnemyStats();
    renderCodex();
    pushLog('good', state.enemy.name + ' falls! +' + reward + ' XP earned.');
    await enemyDefeatFx();
    showCallout('RIFT CLEARED!', 'gold', '+' + reward + ' XP · SPEND IT IN CAMP');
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
    syncSelection();
    locked = true;

    state.board = E.swapped(state.board, a, b);
    renderBoard('player', { incoming: { a, b } });
    playSfx('swap');
    setTurnPhase('resolving', 'RESOLVING YOUR RUNES', 'CHECKING THE PATTERN');
    const clusters = E.findClusters(state.board);

    if (!clusters.length) {
      await wait(T(170));
      playSfx('invalid');
      [a, b].forEach((i) => { const el = tileAt(i, 'player'); if (el) el.classList.add('is-invalid'); });
      await wait(T(245));
      state.board = E.swapped(state.board, a, b);
      renderBoard('player');
      locked = false;
      state.phase = 'idle';
      setTurnPhase('idle', 'YOUR TURN', 'NO MATCH · TRY AGAIN');
      setTimeout(() => {
        if (state && state.phase === 'idle' && !locked) setTurnPhase('idle', 'YOUR TURN', 'MAKE A MATCH');
      }, T(1400));
      scheduleHint();
      return;
    }

    state.phase = 'resolving';
    await wait(T(105));
    const rng = E.makeRng(((Date.now() & 0x7fffffff) ^ ((Math.random() * 1e9) | 0)) >>> 0);
    await resolveWaves('player', clusters, rng);

    if (state.enemy.hp <= 0) {
      await handleVictory();
      return;
    }

    if (!E.findPossibleMove(state.board)) {
      showCallout('RIFT SHUFFLE', 'combo', 'NO MOVES LEFT · YOUR RUNES RECAST');
      pushLog('system', 'No moves left. Your rune board reshuffles itself.');
      await wait(T(430));
      state.board = safeBoard(rng);
      renderBoard('player', { drops: new Array(N).fill(7) });
      playSfx('shuffle');
      await wait(T(480));
    }

    // The monster now takes its own puzzle turn.
    await enemyPuzzleTurn();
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
    MODAL_KEYS.forEach((key) => { if (dom[key]) dom[key].hidden = (key !== id); });
    dom.modalLayer.hidden = false;
    activeModal = id;
    document.body.classList.add('modal-open');
    dom.app.inert = true;
    const card = dom[id];
    if (card) {
      setTimeout(() => {
        if (activeModal !== id) return;
        const target = card.querySelector('[data-autofocus]') || card.querySelector('button:not([disabled]):not([hidden])');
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
    dom.confirmTitle.textContent = opts.title || 'START A NEW RUN?';
    dom.confirmBody.textContent = opts.body || 'This erases your current run, XP and training. Your best rift record stays safe.';
    dom.confirmOk.textContent = opts.okLabel || 'START OVER';
    dom.confirmCancel.textContent = opts.cancelLabel || 'KEEP RUNNING';
    confirmCallback = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    confirmCancel = typeof opts.onCancel === 'function' ? opts.onCancel : null;
    openModal('confirmModal');
  }

  function requestNewRun() {
    openConfirm({
      title: 'START A NEW RUN?',
      body: 'This erases your current run, XP and training. Your best rift record stays safe.',
      okLabel: 'START OVER',
      cancelLabel: 'KEEP RUNNING',
      onConfirm: function () { confirmCallback = null; startNewRunFlow(); }
    });
  }

  function openRules(onboarding) {
    rulesOnboarding = !!onboarding;
    dom.rulesTitle.textContent = onboarding ? 'WELCOME, WAYFARER' : 'HOW TO PLAY';
    dom.rulesEyebrow.textContent = onboarding ? 'RIFT 01 · FIELD GUIDE' : 'FIELD GUIDE';
    dom.rulesCta.textContent = onboarding ? 'BEGIN THE BATTLE' : (titleMode && !state ? 'CLOSE GUIDE' : 'BACK TO BATTLE');
    dom.rulesClose.hidden = !!onboarding;
    dom.rulesBody.innerHTML = buildRulesHTML();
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
    const base = E.attackForRank(state ? state.player.atkRank : 0);
    function effectRow(color) {
      const meta = E.COLOR_META[color];
      let vals = '';
      for (const n of E.SCALES) {
        let text = '';
        if (color === 'red') {
          text = String(E.previewRed(base, n, 0).normal);
          if (n >= 5) text += ' + SUPER';
        } else if (color === 'blue') {
          text = Math.round(E.BLUE_WARD[n] * 100) + '%';
        } else if (color === 'green') {
          text = n >= 5 ? 'FULL HP' : String(Math.round(E.BASE_HEAL * E.GREEN_MULT[n]));
        } else {
          text = '+' + Math.round(E.YELLOW_CHARGE[n] * 100) + '%';
        }
        vals += '<span><small>×' + n + '</small>' + text + '</span>';
      }
      const rowNotes = {
        red: '5+ SUPER: after the boosted hit, take 50% of remaining HP. The defender\'s ward cuts both parts.',
        blue: 'Best ward blocks that share of the next incoming red match, then is spent — even if it takes turns to arrive.',
        green: '5+ restores that duelist to full HP regardless of the amount missing.',
        yellow: 'Best charge powers that duelist\'s next red match after its size bonus, then is spent.'
      };
      return '<div class="rules-effect-row rules-effect-row--' + color + '">' +
        '<span class="rule-rune" aria-hidden="true">' + P.tile(color) + '</span>' +
        '<span class="rule-effect-name"><b>' + esc(meta.name.toUpperCase()) + '</b><small>' + esc(meta.action) + '</small></span>' +
        '<div class="rule-values">' + vals + '</div>' +
        '<p class="rule-row-note">' + esc(rowNotes[color]) + '</p>' +
      '</div>';
    }
    return '' +
      '<div class="rules-steps">' +
        '<div class="rule-step"><span>01</span><h3>SWAP</h3><p>Tap two neighboring runes or swipe one into another. No line? The swap is free and you keep your turn.</p></div>' +
        '<div class="rule-step"><span>02</span><h3>DUEL</h3><p>Both duelists solve a 6×7 board. Your runes settle first, then the monster takes one AI swap on its own board.</p></div>' +
        '<div class="rule-step"><span>03</span><h3>OUTLAST</h3><p>Every colour does the same job for both of you. Drop the monster to 0 HP to clear the rift and earn XP.</p></div>' +
      '</div>' +
      '<div class="rules-effect" aria-label="Rune effects by match length">' +
        ['red', 'blue', 'green', 'yellow'].map(effectRow).join('') +
      '</div>' +
      '<div class="rules-notes">' +
        '<p><b>ORDER OF OPERATIONS</b>Yellow fires before red in the same cascade, for both sides. A YELLOW → RED combo made by one swap charges that red hit.</p>' +
        '<p><b>KEEP THE STRONGEST</b>Each duelist keeps only their own strongest charge and ward. A ward lasts until the next incoming red match; a charge lasts until the next red match.</p>' +
        '<p><b>THE 5+ SUPER</b>A 5+ red first lands its boosted hit, then takes 50% of remaining HP. The defender\'s ward reduces both parts. Six or seven blue blocks everything.</p>' +
        '<p><b>BOTH PUZZLE</b>Both use the same runes, but the AI sharpens by rift: Scout → Tactician → Mastermind. Higher tiers price wards against your real threat and predict your best reply.</p>' +
        '<p><b>BOSSES &amp; GROWTH</b>Every 4th rift is a Rift Knight: +35% HP, +25% red, opening with 30% ward and +50% charge. Every next enemy still grows 50% in HP and red ATK.</p>' +
        '<p><b>CAMP &amp; COSTS</b>Camp: +30 ATK or +50 max HP. Upgrade costs start at 45 XP and rise 30% per rank. Camp heals you to full; unspent XP carries over.</p>' +
      '</div>';
  }

  // ---------------------------------------------------------------------------
  // Training camp
  // ---------------------------------------------------------------------------
  function renderTraining() {
    if (!state) return;
    const p = state.player;
    const nextStage = state.stage + 1;
    const next = E.nextEnemy(state.enemy, nextStage);
    dom.trainingEyebrow.textContent = 'RIFT ' + pad(state.stage) + ' CLEARED';
    dom.trainingSub.innerHTML = 'The rift falls silent. Your spoils: <strong>+' + Number(state.lastReward || 0) + ' XP</strong>.';
    dom.trainingXp.textContent = String(p.xp);
    dom.trainingAtk.textContent = String(E.attackForRank(p.atkRank));
    dom.trainingHp.textContent = String(p.maxHp);
    dom.trainingFallen.textContent = String(p.hp > 0 ? ((state.stats && state.stats.defeats) || 0) : 0);

    const atkCost = E.upgradeCost(p.atkRank);
    const hpCost = E.upgradeCost(p.hpRank);
    setupUpgradeCard(dom.upgradeAtk, 'atk', p.atkRank, atkCost, dom.upgradeAtkDesc, dom.upgradeAtkRank, dom.upgradeAtkCost);
    setupUpgradeCard(dom.upgradeHp, 'hp', p.hpRank, hpCost, dom.upgradeHpDesc, dom.upgradeHpRank, dom.upgradeHpCost);

    dom.nextEnemyName.textContent = next.name.toUpperCase();
    dom.nextEnemyHp.textContent = String(next.maxHp);
    dom.nextEnemyAtk.textContent = String(next.attack);
    dom.nextRift.classList.toggle('is-boss', !!next.isBoss);
    const nextAi = E.aiTierForStage(nextStage, next.isBoss);
    dom.nextAiChip.textContent = aiTierLabel(nextAi);
    dom.nextAiChip.dataset.tier = String(nextAi.tier);
    dom.nextGrowthChip.textContent = next.isBoss ? 'BOSS BOON' : '+50% BOTH';
    dom.nextGrowthChip.classList.toggle('is-boss-boon', !!next.isBoss);
    dom.nextBossNote.hidden = !next.isBoss;
    dom.nextBossNote.textContent = bossBoonText(next);
    dom.nextEnemySprite.innerHTML = P.enemy(next.kind);
    dom.nextRiftBtn.innerHTML = 'FACE RIFT ' + pad(nextStage) + ' <span aria-hidden="true">▶</span>';
  }

  function setupUpgradeCard(button, type, rank, cost, descEl, rankEl, costEl) {
    const p = state.player;
    const can = p.xp >= cost;
    const nextAtk = E.attackForRank(p.atkRank + (type === 'atk' ? 1 : 0));
    const nextHp = E.maxHpForRank(p.hpRank + (type === 'hp' ? 1 : 0));
    button.disabled = !can;
    button.classList.toggle('is-affordable', can);
    button.classList.toggle('is-poor', !can);
    rankEl.textContent = 'RANK ' + rank + ' → ' + (rank + 1);
    costEl.innerHTML = '<b>' + cost + '</b> XP';
    if (type === 'atk') {
      descEl.textContent = 'Red 3-match: ' + E.attackForRank(p.atkRank) + ' → ' + nextAtk;
      button.setAttribute('aria-label', 'Train attack for ' + cost + ' XP. Red 3-match damage ' + E.attackForRank(p.atkRank) + ' to ' + nextAtk + '. ' + (can ? 'Available.' : 'Not enough XP.'));
    } else {
      descEl.textContent = 'Max HP: ' + p.maxHp + ' → ' + nextHp;
      button.setAttribute('aria-label', 'Train vitality for ' + cost + ' XP. Max HP ' + p.maxHp + ' to ' + nextHp + '. ' + (can ? 'Available.' : 'Not enough XP.'));
    }
  }

  function openTrainingModal() {
    if (!state || state.phase !== 'training') return;
    renderTraining();
    openModal('trainingModal');
  }

  function onUpgradeClick(e) {
    const button = e.currentTarget;
    const type = button.getAttribute('data-upgrade');
    if (!state || state.phase !== 'training') return;
    const res = E.buyUpgrade(state, type);
    if (!res.ok) {
      playSfx('invalid');
      return;
    }
    playSfx('upgrade');
    renderPlayer();
    renderCodex();
    updateHeader();
    renderTraining();
    retrigger(button, 'is-bought', 420);
    saveState();
    showToast(type === 'atk'
      ? 'Attack forged · base ATK is now ' + E.attackForRank(state.player.atkRank) + '.'
      : 'Vitality raised · max HP is now ' + state.player.maxHp + '.');
    if (document.activeElement === button && button.disabled) {
      const other = type === 'atk' ? dom.upgradeHp : dom.upgradeAtk;
      if (!other.disabled) other.focus({ preventScroll: true });
      else dom.nextRiftBtn.focus({ preventScroll: true });
    }
  }

  function hideToast() {
    if (!dom.toast) return;
    clearTimeout(toastTimer);
    dom.toast.hidden = true;
  }

  function advanceStage() {
    if (!state) return;
    hideToast();
    const nextStage = state.stage + 1;
    const next = E.nextEnemy(state.enemy, nextStage);
    state.stage = nextStage;
    state.enemy = next;
    state.player.hp = state.player.maxHp;
    state.pendingYellow = 0;
    state.shield = 0;
    state.enemyPending = 0;
    state.enemyWard = 0;
    if (next.isBoss) E.applyBossOpening(state);
    state.lastReward = 0;
    state.turn = 1;
    state.phase = 'idle';
    const rng = E.makeRng();
    state.board = safeBoard(rng);
    state.enemyBoard = safeBoard(rng);
    const nextAiInfo = E.aiTierForStage(nextStage, next.isBoss);
    state.logs = [{
      type: 'system',
      text: 'Rift ' + pad(nextStage) + ' opens. ' + next.name + ' (' + nextAiInfo.name + ' AI)' +
        (next.isBoss ? ' — ' + bossBoonText(next) + ' —' : '') + ' steps through with its own rune board.'
    }];
    state.stats = {
      matches: 0, supers: 0, damage: 0, damageTaken: 0, healed: 0, blocked: 0,
      defeats: (state.stats && state.stats.defeats) || 0
    };
    state.stageStart = E.makeStageCheckpoint(state);
    setBest(nextStage);
    selected = null;
    dragState = null;
    ui.focusIndex = 0;
    locked = false;
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    saveState();
    scheduleHint();
    playSfx('clear');
  }

  function onNextRift() {
    if (!state || state.phase !== 'training') return;
    closeModal(false);
    advanceStage();
    try { const first = tileAt(ui.focusIndex); if (first) first.focus({ preventScroll: true }); } catch (err) { /* ignored */ }
  }

  // ---------------------------------------------------------------------------
  // Defeat / retry
  // ---------------------------------------------------------------------------
  function openDefeatModal() {
    if (!state) return;
    dom.defeatEyebrow.textContent = 'RIFT ' + pad(state.stage) + ' · ' + (state.enemy.isBoss ? 'BOSS' : 'WILD');
    dom.defeatStage.textContent = 'RIFT ' + pad(state.stage);
    dom.defeatBest.textContent = 'RIFT ' + pad(Math.max(bestStage, state.stage));
    dom.defeatFallen.textContent = String((state.stats && state.stats.defeats) || 0);
    dom.defeatTipText.textContent = DEFEAT_TIPS[(Math.max(1, state.stage) - 1) % DEFEAT_TIPS.length];
    dom.retryBtn.textContent = 'RETRY RIFT ' + pad(state.stage);
    openModal('defeatModal');
  }

  function retryStage() {
    if (!state || !state.stageStart) return;
    hideToast();
    const cp = JSON.parse(JSON.stringify(state.stageStart));
    state.player = cp.player;
    state.enemy = cp.enemy;
    state.stage = cp.stage;
    state.player.hp = state.player.maxHp;
    state.enemy.hp = state.enemy.maxHp;
    state.turn = 1;
    state.pendingYellow = 0;
    state.shield = 0;
    state.enemyPending = 0;
    state.enemyWard = 0;
    if (state.enemy.isBoss) E.applyBossOpening(state);
    state.lastReward = 0;
    state.phase = 'idle';
    const rng = E.makeRng();
    state.board = safeBoard(rng);
    state.enemyBoard = safeBoard(rng);
    const retryAiInfo = E.aiTierForStage(state.stage, state.enemy.isBoss);
    state.logs = [{
      type: 'system',
      text: 'You step back into Rift ' + pad(state.stage) + '. ' + state.enemy.name + ' (' + retryAiInfo.name + ' AI)' +
        (state.enemy.isBoss ? ' — ' + bossBoonText(state.enemy) + ' —' : '') + ' is waiting.'
    }];
    state.stats = {
      matches: 0, supers: 0, damage: 0, damageTaken: 0, healed: 0, blocked: 0,
      defeats: (state.stats && state.stats.defeats) || 0
    };
    state.stageStart = E.makeStageCheckpoint(state);
    selected = null;
    dragState = null;
    ui.focusIndex = 0;
    locked = false;
    closeModal(false);
    dom.enemyPortrait.classList.remove('is-defeated', 'is-hit', 'is-attacking');
    renderAll();
    saveState();
    scheduleHint();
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

  function showToast(message, ms) {
    if (!dom.toast) return;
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
  }

  function bindEvents() {
    dom.titlePrimary.addEventListener('click', handleTitlePrimary);
    dom.titleRules.addEventListener('click', function () { startAudio(); playSfx('click'); openRules(false); });
    dom.titleSound.addEventListener('click', toggleSound);
    dom.titleNew.addEventListener('click', function () { startAudio(); playSfx('click'); requestNewRun(); });

    dom.btnRules.addEventListener('click', function () { playSfx('click'); openRules(false); });
    dom.btnSound.addEventListener('click', toggleSound);
    dom.btnNew.addEventListener('click', function () { playSfx('click'); requestNewRun(); });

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
    [dom.board, dom.enemyBoard].forEach(function (boardEl) {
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
    dom.nextRiftBtn.addEventListener('click', onNextRift);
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
    bestStage = loadBest();
    const saved = loadSavedState();
    if (saved) {
      state = saved;
      if (state.stage > bestStage) bestStage = state.stage;
      bestStage = Math.max(bestStage, 1);
    }
    fx = new FxSystem(dom.fxCanvas, dom.starCanvas);
    bindEvents();
    showTitle();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
