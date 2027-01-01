/* CHROMA CLASH — tiny chip-tune synth. No audio files required. */
(function (root) {
  'use strict';

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // A gentle 32-step A-minor loop. 16th-note steps at ~108 BPM.
  const BASS = [
    45, null, null, null, 45, null, 40, null,
    41, null, null, null, 41, null, 43, null,
    45, null, null, null, 45, null, 48, null,
    41, null, 43, null, 43, null, 47, null
  ];
  const LEAD = [
    76, null, 72, null, 69, 72, 76, null,
    74, null, 72, null, 69, null, 67, null,
    69, null, 72, null, 76, 79, 76, null,
    74, 72, 74, null, 71, null, 67, null
  ];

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
      this.stepDur = 60 / 108 / 4;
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
        this._musicStep(this.musicStep, this.nextNoteTime);
        this.musicStep = (this.musicStep + 1) % 32;
        this.nextNoteTime += this.stepDur;
      }
    }

    _musicStep(step, time) {
      const dur = this.stepDur;
      const b = BASS[step];
      if (b != null) {
        this._osc(midi(b), dur * 1.75, 'triangle', 0.12, null, time, this.musicGain);
      }
      const l = LEAD[step];
      if (l != null) {
        this._osc(midi(l), dur * 1.35, 'triangle', 0.07, null, time, this.musicGain);
        this._osc(midi(l), dur * 1.1, 'square', 0.016, null, time + dur * 1.5, this.musicGain);
      }
      // Very quiet 8-bit tick on the off-beats.
      if (step % 4 === 2) this._noise(0.035, 0.028, time, 5000, 'highpass', this.musicGain);
      if (step === 8 || step === 24) this._noise(0.11, 0.04, time, 900, 'lowpass', this.musicGain);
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
          break;
      }
    }
  }

  root.ChromaSound = { SoundEngine, midi };
})(typeof window !== 'undefined' ? window : globalThis);
