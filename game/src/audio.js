// Audio: everything synthesized with the Web Audio API, no files.
// One AudioContext, one master gain (M mutes it), a look-ahead step
// sequencer for the bass-pulse music and one-shot SFX per event.
// The context is created on the first user gesture (autoplay policy).
const NOTE = { A2: 110.0, C3: 130.81, D3: 146.83, E3: 164.81, G2: 98.0, G3: 196.0 };

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.nextNoteTime = 0;
    // A slow bass pulse in A minor: root notes per step, one bar of 8.
    this.bassLine = [NOTE.A2, 0, NOTE.A2, 0, NOTE.C3, 0, NOTE.G2, 0,
      NOTE.A2, 0, NOTE.A2, 0, NOTE.E3, 0, NOTE.D3, NOTE.G2];
    this.bpm = 112;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  // --- one-shot building blocks -------------------------------------------
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  // --- the game's SFX, one per event -------------------------------------
  deflect(graze) {
    // A bright blip that rises; a graze adds a second, higher chirp.
    this.tone(660, 0.09, 'square', 0.16, 880);
    if (graze) this.tone(1320, 0.12, 'sine', 0.14, 1760);
  }

  score() {
    this.tone(523, 0.07, 'triangle', 0.12, 784);
  }

  pulse() {
    this.noise(0.16, 0.2, 2400);
    this.tone(220, 0.14, 'sine', 0.1, 90);
  }

  breach() {
    // The core being hit: a low thud plus a burst of noise.
    this.tone(90, 0.35, 'sine', 0.32, 40);
    this.noise(0.25, 0.24, 900);
  }

  split() {
    this.tone(440, 0.1, 'sawtooth', 0.1, 660);
  }

  waveStart() {
    // A short rising fanfare: three notes, no waiting.
    const now = this.ctx ? this.ctx.currentTime : 0;
    [NOTE.A2 * 2, NOTE.C3 * 2, NOTE.E3 * 2].forEach((f, i) => {
      if (!this.ctx || this.muted) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t0 = now + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.25);
    });
  }

  gameOver() {
    // A short descending phrase in A minor.
    [NOTE.E3 * 2, NOTE.C3 * 2, NOTE.A2 * 2, NOTE.A2].forEach((f, i) => {
      if (!this.ctx || this.muted) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t0 = this.ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.15, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  click() {
    this.tone(880, 0.05, 'square', 0.08, 990);
  }

  // --- background music: a look-ahead step sequencer ----------------------
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 25);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  scheduleMusic() {
    if (!this.ctx) return;
    const stepDur = 60 / this.bpm / 2; // eighth notes
    while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
      const freq = this.bassLine[this.musicStep % this.bassLine.length];
      if (freq && !this.muted) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, this.nextNoteTime);
        gain.gain.exponentialRampToValueAtTime(0.16, this.nextNoteTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, this.nextNoteTime + stepDur * 0.9);
        osc.connect(gain).connect(this.master);
        osc.start(this.nextNoteTime);
        osc.stop(this.nextNoteTime + stepDur);
      }
      this.nextNoteTime += stepDur;
      this.musicStep++;
    }
  }
}
