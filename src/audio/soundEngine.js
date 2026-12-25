// Procedural Web Audio API sound engine for Steppe Chess (zero external audio files)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.windNode = null;
    this.windGain = null;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.windNode && this.ctx) {
      this.startAmbientWind();
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(muted ? 0 : 0.032, this.ctx.currentTime, 0.25);
    }
  }

  createNoiseBuffer(seconds = 2) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.1) * 0.5;
    }
    return buffer;
  }

  startAmbientWind() {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(4);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.9;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain).connect(filter.frequency);
      lfo.start();

      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.032;

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      this.windNode = src;
      this.windGain = gain;
    } catch {
      // Audio blocked gracefully
    }
  }

  playSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.08);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** Interface feedback: 'tap' for buttons, 'open' for pages, 'reward' for purchases and gifts, 'error' for refusals. */
  playUi(kind = 'tap') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = { tap: [[660, 0, 0.05]], open: [[440, 0, 0.09], [660, 0.05, 0.12]], reward: [[523, 0, 0.16], [659, 0.08, 0.16], [784, 0.16, 0.3]], error: [[220, 0, 0.12], [180, 0.09, 0.16]] }[kind];
    for (const [frequency, delay, length] of notes || []) {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.045, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + length + 0.02);
    }
  }

  playFootstep(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 88 : 135, t);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 55, t + 0.09);
    gain.gain.setValueAtTime(heavy ? 0.15 : 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  playHoofGallop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const offsets = [0, 0.09, 0.24, 0.33];
    offsets.forEach((dt, idx) => {
      const t = ctx.currentTime + dt;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx % 2 === 0 ? 155 : 195, t);
      osc.frequency.exponentialRampToValueAtTime(62, t + 0.065);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  playWeaponClash(pieceType = 'p') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Metallic ring partials
    const freqs = pieceType === 'r' ? [340, 720, 1180] :
                  pieceType === 'q' ? [520, 1080, 2140] :
                  pieceType === 'n' ? [260, 680, 1460] :
                  [460, 990, 1880];

    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.05), t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.26);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 300;
      gain.gain.setValueAtTime(0.08 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });

    // Impact crunch noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.35);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(pieceType === 'r' ? 420 : 1200, t);
    nf.frequency.exponentialRampToValueAtTime(180, t + 0.22);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(pieceType === 'r' ? 0.3 : 0.22, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    noise.connect(nf).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.26);

    // Sub punch
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(pieceType === 'r' ? 110 : 140, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.22);
    sg.gain.setValueAtTime(0.28, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    sub.connect(sg).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.25);
  }

  playMagicCast() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.36);
    osc2.frequency.setValueAtTime(360, t);
    osc2.frequency.exponentialRampToValueAtTime(1760, t + 0.36);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.44);
    osc2.stop(t + 0.44);
  }

  playMagicImpact() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.35);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.35);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(lp).connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  playFall() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  playCheckHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [196, 293.66].forEach((freq) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(800, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.14;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.4);
    });
  }

  playPromote() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playBattleStartDrum() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep dramatic Taiko drum opening + rising heroic brass sword-raise call (D3 -> A3 -> D4)!
    [0.0, 0.22].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 118 : 96, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.34);
      gain.gain.setValueAtTime(idx === 0 ? 0.24 : 0.20, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.40);
    });
    // Commanding royal war-horn as both Kings raise their swords skyward!
    [146.83, 220.0, 293.66].forEach((freq, i) => {
      const t = now + 0.12 + i * 0.06;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, t);
      lp.frequency.exponentialRampToValueAtTime(1650, t + 0.26);
      lp.frequency.exponentialRampToValueAtTime(520, t + 0.85);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.072, t + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.90);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.94);
    });
  }

  playChargeRoar() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Thunderous double war-drum charge slam + bright brass accent!
    [0.0, 0.14].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 142 : 112, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.36);
      gain.gain.setValueAtTime(idx === 0 ? 0.28 : 0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);
    });
    // Crisp clash noise burst (thousands of shields & swords charging!)
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(0.45);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.4);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.44);
    } catch {
      // Ignore audio errors
    }
  }

  dispose() {
    try {
      this.windNode?.stop?.();
    } catch {
      // Already stopped
    }
    this.windNode = null;
    this.windGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

