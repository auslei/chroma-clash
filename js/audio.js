/* CHROMA CLASH — tiny chip-tune synth. No audio files required. */
(function (root) {
  'use strict';

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // Hero powers, their final forms, the newer skills and the Aegis. One line per voice:
  // [wave, start Hz, seconds, volume, end Hz, delay], or ['noise', filter Hz, seconds, volume, filter kind, delay].
  const SFX = {
    ready: [['triangle', 784, 0.12, 0.05, null, 0], ['triangle', 1175, 0.28, 0.05, 1568, 0.08]],
    flame: [['noise', 900, 0.7, 0.15, 'bandpass', 0], ['sawtooth', 90, 0.6, 0.08, 220, 0], ['noise', 2600, 0.35, 0.06, 'bandpass', 0.25]],
    frost: [['triangle', 1760, 0.3, 0.06, 880, 0], ['triangle', 2093, 0.3, 0.05, 1046, 0.07], ['triangle', 2637, 0.35, 0.05, 1318, 0.14], ['noise', 5200, 0.5, 0.07, 'highpass', 0.05]],
    storm: [['noise', 3800, 0.1, 0.16, 'highpass', 0], ['sawtooth', 1400, 0.12, 0.07, 180, 0], ['square', 2200, 0.08, 0.05, 300, 0.12], ['square', 1900, 0.08, 0.05, 260, 0.22], ['noise', 400, 0.5, 0.11, 'lowpass', 0.1]],
    steel: [['noise', 6000, 0.12, 0.08, 'highpass', 0], ['triangle', 2400, 0.5, 0.06, 2300, 0.12], ['square', 120, 0.3, 0.12, 40, 0.14], ['noise', 700, 0.25, 0.16, 'lowpass', 0.14]],
    shelter: [['triangle', 196, 0.5, 0.08, 294, 0], ['triangle', 294, 0.5, 0.06, 392, 0.1], ['noise', 700, 0.5, 0.05, 'bandpass', 0]],
    backdraft: [['noise', 300, 0.25, 0.08, 'bandpass', 0], ['noise', 1100, 0.7, 0.22, 'lowpass', 0.18], ['sawtooth', 160, 0.6, 0.12, 32, 0.18]],
    freeze: [['triangle', 1320, 0.1, 0.07, 1310, 0], ['triangle', 990, 0.1, 0.07, 980, 0.08], ['triangle', 660, 0.4, 0.07, 640, 0.16], ['noise', 4200, 0.2, 0.09, 'highpass', 0.16]],
    shatter: [['noise', 4800, 0.4, 0.17, 'highpass', 0], ['triangle', 2900, 0.15, 0.05, 1500, 0.04], ['triangle', 2300, 0.18, 0.05, 1100, 0.1], ['triangle', 3300, 0.2, 0.04, 1700, 0.16]],
    conduit: [['sine', 220, 0.5, 0.1, 1100, 0], ['square', 440, 0.4, 0.03, 1760, 0.1]],
    aftershock: [['noise', 260, 0.6, 0.18, 'lowpass', 0], ['sawtooth', 900, 0.15, 0.06, 90, 0], ['sine', 70, 0.5, 0.2, 36, 0.06]],
    executioner: [['triangle', 2200, 0.5, 0.06, 2210, 0], ['square', 392, 0.2, 0.05, null, 0.12], ['square', 587, 0.2, 0.05, null, 0.22], ['square', 784, 0.4, 0.05, null, 0.32]],
    starblade: [['sawtooth', 330, 0.3, 0.05, 1320, 0], ['triangle', 1568, 0.3, 0.06, 3136, 0.16], ['square', 90, 0.35, 0.11, 36, 0.24]],
    regrow: [['sine', 160, 0.25, 0.1, 320, 0], ['sine', 200, 0.25, 0.09, 420, 0.14], ['sine', 260, 0.3, 0.08, 560, 0.28]],
    hex: [['sawtooth', 311, 0.4, 0.05, 220, 0], ['sawtooth', 440, 0.4, 0.05, 311, 0.05], ['sine', 104, 0.5, 0.11, 98, 0]],
    shackles: [['square', 1245, 0.06, 0.05, 1100, 0], ['square', 988, 0.06, 0.05, 880, 0.09], ['square', 1245, 0.06, 0.05, 1100, 0.18], ['noise', 3000, 0.18, 0.09, 'bandpass', 0.27]],
    spikes: [['square', 523, 0.05, 0.05, 1046, 0], ['square', 659, 0.05, 0.05, 1318, 0.06], ['square', 784, 0.05, 0.05, 1568, 0.12], ['noise', 5000, 0.12, 0.06, 'highpass', 0.16]],
    screech: [['sawtooth', 2600, 0.45, 0.05, 1700, 0], ['square', 2750, 0.45, 0.035, 1500, 0.02]],
    boulder: [['sine', 300, 0.35, 0.08, 60, 0], ['noise', 300, 0.5, 0.24, 'lowpass', 0.32], ['square', 60, 0.3, 0.13, 30, 0.32]],
    doom: [['sine', 110, 0.9, 0.16, 104, 0], ['triangle', 155, 0.9, 0.08, 147, 0], ['sine', 110, 0.7, 0.14, 98, 0.5]],
    veil: [['noise', 1400, 0.5, 0.06, 'bandpass', 0], ['sine', 880, 0.5, 0.05, 220, 0]],
    aegis: [['triangle', 523, 0.7, 0.07, null, 0], ['triangle', 659, 0.7, 0.06, null, 0.08], ['triangle', 784, 0.7, 0.06, null, 0.16], ['triangle', 1046, 0.9, 0.06, null, 0.24], ['noise', 6000, 0.5, 0.03, 'highpass', 0.1]]
  };

  // Themes: one chord and one line of eighth notes per bar ('-' is a rest).
  // Chords are [bass note, chord tones]. Numbers are MIDI notes.
  const Am = [45, [57, 60, 64]], F = [41, [57, 60, 65]], C = [48, [55, 60, 64]], G = [43, [55, 59, 62]];
  const Dm = [38, [57, 62, 65]], E = [40, [56, 59, 64]], Em = [40, [55, 59, 64]], Gm = [43, [58, 62, 67]];
  const Bb = [46, [58, 62, 65]], A = [45, [57, 61, 64]];
  const lines = (text) => text.trim().split('|').map((bar) => bar.trim().split(/\s+/).map((n) => (n === '-' ? null : Number(n))));
  const VERSE = '69 - 72 76 - 74 72 - | 77 - 76 72 - 69 72 - | 76 - 74 72 - 67 72 - | 74 - 71 67 - 71 74 - |' +
    '69 - 72 76 - 81 79 - | 77 - 81 77 - 76 72 - | 74 - 77 74 - 72 69 - | 71 - 68 71 - 76 - -';
  const LIFT = '81 - - 79 77 - 76 - | 79 - - 77 74 - 71 - | 76 - 79 83 - 79 76 - | 81 - - 76 72 - 69 - |' +
    '77 - 76 77 - 81 - - | 79 - 77 79 - 83 - - | 80 - 76 71 - 76 80 - | 83 - 80 76 - - - -';
  const VERSE_CHORDS = [Am, F, C, G, Am, F, Dm, E], LIFT_CHORDS = [F, G, Em, Am, F, G, E, E];
  const D = [38, [57, 62, 66]], Bm = [35, [54, 59, 62]], B = [35, [54, 59, 63]];
  const Cm = [36, [55, 60, 63]], Ab = [44, [56, 60, 63]], Fm = [41, [56, 60, 65]], Db = [37, [56, 61, 65]];
  // One fight tune per realm. bell: the chords ring high and thin; sparse: only every other note of them.
  const THEMES = {
    title: { bpm: 84, drums: 0, lead: 'triangle', chords: VERSE_CHORDS, melody: lines(VERSE) },
    gloom: {
      bpm: 112, drums: 1, lead: 'square',
      chords: VERSE_CHORDS.concat(VERSE_CHORDS, LIFT_CHORDS), melody: lines(VERSE + '|' + VERSE + '|' + LIFT)
    },
    frost: {
      bpm: 98, drums: 1, lead: 'triangle', bell: true,
      chords: [Em, C, G, D, Em, C, Am, B, C, D, Bm, Em, C, D, B, B],
      melody: lines('83 - 79 76 - 79 83 - | 84 - 79 76 - 72 76 - | 83 - 79 74 - 79 83 - | 81 - 78 74 - - 78 - |' +
        '83 - 79 76 - 79 88 - | 86 84 79 76 - 79 84 - | 84 - 81 76 - 81 84 - | 83 - 78 75 - 78 83 - |' +
        '76 - 79 84 - 83 79 - | 78 - 81 86 - 84 81 - | 78 - 83 86 - 83 78 - | 79 - 76 71 - - - - |' +
        '76 - 79 84 - 88 84 - | 86 - 81 78 - 81 86 - | 87 - 83 78 - 75 78 - | 83 - - - - - - -')
    },
    ember: {
      bpm: 128, drums: 1, lead: 'sawtooth',
      chords: [E, E, F, E, Am, Dm, E, E, F, G, Am, Am, Dm, F, E, E],
      melody: lines('76 - 76 77 76 - 71 - | 76 - 77 80 - 77 76 - | 77 - 77 81 77 - 72 - | 76 74 72 71 - - 68 71 |' +
        '72 - 72 76 - 72 69 - | 74 - 77 81 - 77 74 - | 80 - 77 76 - 74 72 - | 71 - 68 71 76 - - - |' +
        '81 - 77 72 - 77 81 - | 83 - 79 74 - 79 83 - | 84 - 81 76 - 81 84 - | 84 83 81 79 - 76 - - |' +
        '81 - 77 74 - 77 81 - | 81 - 77 72 77 81 84 - | 83 - 80 76 - 80 83 - | 88 - 83 80 76 - - -')
    },
    void: {
      bpm: 106, drums: 1, lead: 'square', sparse: true,
      chords: [Cm, Cm, Db, G, Cm, Ab, Fm, G, Ab, Db, Cm, G, Fm, Db, G, G],
      melody: lines('72 - - 75 - - 74 - | 72 - - 67 - - 71 - | 73 - - 77 - - 75 - | 74 - - 71 - - 67 - |' +
        '79 - - 75 - - 72 - | 80 - - 75 - - 72 - | 77 - - 80 - - 77 - | 79 - - 74 - 71 - - |' +
        '84 - 80 - 75 - 80 - | 85 - 80 - 77 - 80 - | 84 - 79 - 75 - 79 - | 83 - 79 - 74 - 71 - |' +
        '80 - 77 - 72 - 77 - | 77 - 73 - 68 - 73 - | 71 - 74 - 77 - 80 - | 83 - - - 79 - - -')
    },
    // The Rift Knight has a tune of its own.
    'void-boss': {
      bpm: 136, drums: 2, lead: 'square',
      chords: [Dm, Dm, Bb, A, Dm, Gm, A, A, Bb, C, Dm, Dm, Gm, Dm, A, A],
      melody: lines('74 - 74 77 - 76 74 - | 81 - 77 74 - 77 76 - | 82 - 81 77 - 74 77 - | 76 - 73 69 - 73 76 - |' +
        '74 - 77 81 - 86 84 - | 82 - 79 74 - 79 82 - | 81 - 79 76 - 73 76 - | 73 - 76 79 - 81 - - |' +
        '82 - - 81 77 - 74 - | 84 - - 82 79 - 76 - | 81 - 77 74 77 81 86 - | 84 - 81 77 - 74 - - |' +
        '82 - 79 74 79 82 86 - | 81 - 77 74 - 69 74 - | 73 76 79 82 - 79 76 - | 73 - 76 - 81 - - -')
    }
  };
  for (const realm of ['gloom', 'frost', 'ember']) {
    THEMES[realm + '-boss'] = Object.assign({}, THEMES[realm], { bpm: Math.round(THEMES[realm].bpm * 1.2), drums: 2 });
  }
  const DANGER_TEMPO = 1.16;
  const ROUSED_TEMPO = 1.1;

  class SoundEngine {
    constructor(enabled) {
      this.enabled = enabled !== false;
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.noiseBuffer = null;
      this.musicTimer = null;
      this.musicWanted = false;
      this.musicStep = 0;
      this.nextNoteTime = 0;
      this.theme = THEMES.title;
      this.danger = false;
      this.roused = false;
      this._visibilityHandler = null;
    }

    supported() {
      return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
    }

    ensure() {
      if (this.ctx || !this.supported()) return !!this.ctx;
      try {
        // Safari 17+: treat the game as foreground playback so the hardware
        // silent switch doesn't mute the synth on iPhone.
        try {
          if (typeof navigator !== 'undefined' && navigator.audioSession) {
            navigator.audioSession.type = 'playback';
          }
        } catch (err) { /* optional browser API */ }
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.5 : 0;
        this.master.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.26;
        this.musicGain.connect(this.master);

        // A soft echo makes the lead sound fuller.
        this.echo = this.ctx.createDelay(1);
        this.echo.delayTime.value = 0.27;
        const feedback = this.ctx.createGain(), wet = this.ctx.createGain();
        feedback.gain.value = 0.32;
        wet.gain.value = 0.4;
        this.echo.connect(feedback);
        feedback.connect(this.echo);
        this.echo.connect(wet);
        wet.connect(this.musicGain);

        // Pre-build a second of white noise for hits, whooshes and hats.
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        this.ctx.onstatechange = () => {
          if (this.ctx && this.ctx.state === 'running' && this.enabled && this.musicWanted) {
            this._startScheduler();
          }
        };
        this._visibilityHandler = () => {
          if (!this.ctx) return;
          if (document.hidden) {
            if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
          } else if (this.enabled) {
            this.resume();
          }
        };
        document.addEventListener('visibilitychange', this._visibilityHandler);
        return true;
      } catch (err) {
        this.ctx = null;
        return false;
      }
    }

    resume() {
      if (!this.ensure()) return;
      // Safari can report "interrupted" as well as "suspended" after a call,
      // background pause, or a blocked autoplay attempt; try to resume both.
      if (this.ctx.state !== 'running') {
        try {
          const pending = this.ctx.resume();
          if (pending && pending.then) {
            pending.then(() => {
              if (this.ctx && this.ctx.state === 'running' && this.enabled && this.musicWanted) {
                this._startScheduler();
              }
            }).catch(() => {});
          }
        } catch (err) { /* resume will be retried on the next gesture */ }
      } else if (this.enabled && this.musicWanted) {
        this._startScheduler();
      }
    }

    setEnabled(on) {
      this.enabled = !!on;
      if (this.enabled) {
        this.resume();
        if (this.master) this.master.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.025);
        if (this.musicWanted) this._startScheduler();
      } else {
        if (this.master) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        this._stopScheduler();
      }
    }

    /** Pick the music for the moment: 'title', a realm id or that plus '-boss'; whether the player is in danger, and whether a boss has turned. */
    setScene(name, danger, roused) {
      const theme = THEMES[name] || THEMES.gloom;
      if (theme !== this.theme) this.musicStep = 0;
      this.theme = theme;
      this.roused = !!roused;
      this.danger = !!danger;
    }

    startMusic() {
      this.musicWanted = true;
      this.ensure();
      if (!this.enabled || !this.ctx) return;
      this._startScheduler();
    }

    stopMusic() {
      this.musicWanted = false;
      this._stopScheduler();
    }

    _startScheduler() {
      if (this.musicTimer || !this.ctx || !this.enabled) return;
      this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.08);
      this.musicTimer = setInterval(() => this._scheduleMusic(), 70);
      this._scheduleMusic();
    }

    _stopScheduler() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    _scheduleMusic() {
      if (!this.ctx || !this.enabled) return;
      if (this.nextNoteTime < this.ctx.currentTime - 0.3) this.nextNoteTime = this.ctx.currentTime + 0.08;
      while (this.nextNoteTime < this.ctx.currentTime + 0.24) {
        const dur = 60 / (this.theme.bpm * (this.danger ? DANGER_TEMPO : 1) * (this.roused ? ROUSED_TEMPO : 1)) / 4;
        this._musicStep(this.musicStep, this.nextNoteTime, dur);
        this.musicStep = (this.musicStep + 1) % (this.theme.chords.length * 16);
        this.nextNoteTime += dur;
      }
    }

    /** One sixteenth note of every part: bass, arpeggio, lead, drums, and a heartbeat in danger. */
    _musicStep(step, time, dur) {
      const { chords, melody, drums, lead, bell, sparse } = this.theme, out = this.musicGain;
      const bar = Math.floor(step / 16), beat = step % 16;
      const [root, tones] = chords[bar];

      const bassOn = drums === 2 || this.danger ? beat % 2 === 0 : [0, 6, 8, 14].includes(beat);
      if (bassOn) {
        const note = beat % 8 === 6 || (drums === 2 && beat % 4 === 2) ? root + 12 : root;
        this._osc(midi(note), dur * 1.8, 'triangle', 0.15, null, time, out);
      }

      const slow = drums === 0 || sparse;
      if (!slow || beat % 2 === 0) {
        const note = tones[[0, 1, 2, 1][(slow ? beat / 2 : beat) % 4]] + (beat >= 8 ? 12 : 0) + (bell ? 12 : 0);
        this._osc(midi(note), dur * (bell ? 2.4 : 1.1), bell ? 'sine' : 'triangle', bell ? 0.026 : 0.032, null, time, out);
      }

      const note = beat % 2 === 0 ? melody[bar][beat / 2] : null;
      if (note != null) {
        const loud = lead === 'square' ? 0.034 : lead === 'sawtooth' ? 0.03 : 0.07;
        this._osc(midi(note), dur * 2.6, lead, loud, null, time, out);
        this._osc(midi(note), dur * 2.2, 'triangle', loud, null, time, this.echo);
        if (this.roused) this._osc(midi(note + 7), dur * 1.6, 'square', 0.012, null, time, out);
        if (drums === 2) this._osc(midi(note - 12), dur * 2.2, 'sawtooth', 0.016, null, time, out);
      }

      if (drums) {
        if (beat === 0 || beat === 8 || (drums === 2 && (beat === 6 || beat === 14))) this._osc(120, 0.13, 'sine', 0.3, 42, time, out);
        if (beat === 4 || beat === 12) this._noise(0.12, 0.12, time, 1900, 'bandpass', out);
        if (beat % (drums === 2 ? 1 : 2) === 0) this._noise(0.03, beat % 4 === 2 ? 0.045 : 0.022, time, 7000, 'highpass', out);
        // A short roll leads into every fourth bar.
        if (bar % 4 === 3 && beat > 12) this._noise(0.07, 0.07, time, 1500, 'bandpass', out);
      }

      if (this.danger) {
        // Lub-dub, and a nervous half-step above the chord.
        if (beat % 8 === 0) this._osc(66, 0.17, 'sine', 0.55, 40, time, out);
        if (beat % 8 === 2) this._osc(56, 0.2, 'sine', 0.42, 36, time, out);
        if (beat % 4 === 2) this._osc(midi(tones[2] + (beat > 8 ? 13 : 12)), dur * 1.2, 'square', 0.014, null, time, out);
      }
    }

    _osc(freq, dur, type, vol, slideTo, when, dest, sweepSeconds) {
      if (!this.ctx) return;
      const t = (when == null ? this.ctx.currentTime : when);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (slideTo) {
        const end = t + (sweepSeconds || dur);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), end);
      }
      const v = Math.max(0.0001, vol || 0.05);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(v, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, dur));
      osc.connect(gain);
      gain.connect(dest || this.master);
      osc.start(t);
      osc.stop(t + Math.max(0.05, dur) + 0.04);
    }

    _noise(dur, vol, when, filterHz, filterType, dest) {
      if (!this.ctx || !this.noiseBuffer) return;
      const t = when == null ? this.ctx.currentTime : when;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType || 'lowpass';
      filter.frequency.setValueAtTime(filterHz || 1800, t);
      const gain = this.ctx.createGain();
      const v = Math.max(0.0001, vol || 0.05);
      gain.gain.setValueAtTime(v, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, dur));
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest || this.master);
      src.start(t);
      src.stop(t + Math.max(0.04, dur) + 0.04);
    }

    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.enabled) return;
      if (!this.ensure()) return;
      this.resume();
      const when = this.ctx.currentTime + (delay || 0);
      this._osc(freq, dur, type || 'square', vol == null ? 0.06 : vol, slideTo || null, when, null, dur);
    }

    noise(dur, vol, delay, filterHz, filterType) {
      if (!this.enabled) return;
      if (!this.ensure()) return;
      this.resume();
      this._noise(dur, vol == null ? 0.06 : vol, this.ctx.currentTime + (delay || 0), filterHz || 1800, filterType || 'lowpass', null);
    }

    arpeggio(notes, step, dur, type, vol) {
      if (!this.enabled) return;
      if (!this.ensure()) return;
      this.resume();
      notes.forEach((n, i) => {
        this._osc(typeof n === 'number' ? n : midi(n), dur || 0.12, type || 'square', vol == null ? 0.055 : vol,
          null, this.ctx.currentTime + i * step, null);
      });
    }

    play(name) {
      if (!this.enabled) return;
      if (!this.ensure()) return;
      this.resume();
      switch (name) {
        case 'click':
          this._osc(700, 0.05, 'square', 0.04); break;
        case 'select':
          this._osc(520, 0.055, 'triangle', 0.055, 700); break;
        case 'swap':
          this._osc(300, 0.1, 'triangle', 0.06, 600); break;
        case 'invalid':
          this._osc(170, 0.1, 'square', 0.055, 105);
          this._osc(140, 0.14, 'square', 0.055, 90, this.ctx.currentTime + 0.1); break;
        case 'fall':
          this._noise(0.12, 0.03, null, 650, 'lowpass'); break;
        case 'red':
          this._osc(196, 0.09, 'square', 0.065, 160);
          this._osc(294, 0.1, 'square', 0.055, 250, this.ctx.currentTime + 0.05);
          this._osc(392, 0.13, 'triangle', 0.06, 330, this.ctx.currentTime + 0.1); break;
        case 'blue':
          this._osc(392, 0.23, 'triangle', 0.075, 523);
          this._osc(523, 0.2, 'triangle', 0.055, 659, this.ctx.currentTime + 0.06); break;
        case 'green':
          this._osc(392, 0.16, 'triangle', 0.06);
          this._osc(523, 0.19, 'triangle', 0.06, null, this.ctx.currentTime + 0.07);
          this._osc(784, 0.26, 'triangle', 0.055, null, this.ctx.currentTime + 0.14); break;
        case 'yellow':
          this._osc(523, 0.11, 'square', 0.052);
          this._osc(659, 0.13, 'square', 0.052, null, this.ctx.currentTime + 0.06);
          this._osc(880, 0.19, 'square', 0.05, 1100, this.ctx.currentTime + 0.12); break;
        case 'charge':
          this._osc(330, 0.2, 'sawtooth', 0.04, 990); break;
        case 'hit':
          this._noise(0.15, 0.11, null, 700, 'lowpass');
          this._osc(130, 0.2, 'square', 0.085, 55); break;
        case 'super':
          this._noise(0.34, 0.16, null, 1600, 'lowpass');
          this._osc(180, 0.42, 'sawtooth', 0.095, 48);
          this._osc(880, 0.3, 'square', 0.05, 1320, this.ctx.currentTime + 0.06);
          this._osc(660, 0.35, 'square', 0.05, 990, this.ctx.currentTime + 0.13); break;
        case 'burn':
          this._noise(0.4, 0.07, null, 1200, 'bandpass'); break;
        case 'chill':
          [91, 86, 83].forEach((n, i) => this._osc(midi(n), 0.22, 'triangle', 0.05, null, this.ctx.currentTime + i * 0.07)); break;
        case 'stun':
          [0, 0.06, 0.12, 0.18].forEach((d, i) => this._osc(i % 2 ? 1400 : 700, 0.05, 'square', 0.045, null, this.ctx.currentTime + d)); break;
        case 'trip':
          this._osc(420, 0.32, 'triangle', 0.08, 90);
          this._noise(0.14, 0.12, this.ctx.currentTime + 0.3, 380, 'lowpass'); break;
        case 'heal':
          this._osc(523, 0.15, 'triangle', 0.06);
          this._osc(659, 0.18, 'triangle', 0.06, null, this.ctx.currentTime + 0.08);
          this._osc(988, 0.26, 'triangle', 0.055, null, this.ctx.currentTime + 0.16); break;
        case 'ward':
          this._osc(392, 0.12, 'triangle', 0.075);
          this._osc(784, 0.32, 'triangle', 0.065, 1047, this.ctx.currentTime + 0.07);
          this._noise(0.12, 0.03, null, 2600, 'highpass'); break;
        case 'block':
          this._osc(1175, 0.28, 'triangle', 0.085, 784);
          this._noise(0.1, 0.07, null, 3000, 'highpass'); break;
        case 'enemyAttack':
          this._osc(160, 0.24, 'sawtooth', 0.085, 62);
          this._noise(0.25, 0.11, null, 520, 'lowpass'); break;
        case 'enemyWarn':
          this._osc(110, 0.12, 'sawtooth', 0.04, 85); break;
        case 'victory':
          [72, 76, 79, 84, 88].forEach((n, i) => this._osc(midi(n), 0.23, 'square', 0.06, null, this.ctx.currentTime + i * 0.09));
          this._osc(48, 0.5, 'triangle', 0.08, null, this.ctx.currentTime); break;
        case 'defeat':
          [64, 60, 57, 52, 48].forEach((n, i) => this._osc(midi(n), 0.32, 'triangle', 0.075, null, this.ctx.currentTime + i * 0.14));
          this._noise(0.5, 0.06, null, 500, 'lowpass'); break;
        case 'upgrade':
          [72, 76, 79, 84, 88, 91].forEach((n, i) => this._osc(midi(n), 0.16, 'square', 0.05, null, this.ctx.currentTime + i * 0.055));
          break;
        case 'clear':
          [67, 72, 76, 79].forEach((n, i) => this._osc(midi(n), 0.2, 'square', 0.052, null, this.ctx.currentTime + i * 0.075)); break;
        case 'shuffle':
          this._noise(0.16, 0.05, null, 1600, 'bandpass');
          this._osc(330, 0.22, 'triangle', 0.045, 660); break;
        default:
          for (const [wave, hz, dur, vol, end, delay] of SFX[name] || []) {
            const when = this.ctx.currentTime + delay;
            if (wave === 'noise') this._noise(dur, vol, when, hz, end);
            else this._osc(hz, dur, wave, vol, end, when);
          }
      }
    }
  }

  root.ChromaSound = { SoundEngine, THEMES, SFX, midi };
})(typeof window !== 'undefined' ? window : globalThis);
