// Offline procedural Web Audio API soundscape for Borealis Rink 3D:
// pebbled-ice granite rumble, stone-on-stone clack, broom sweeping whoosh, camera glide, and end chimes.

export class IceAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.slideGain = null;
    this.slideFilter = null;
    this.sweepGain = null;
    this.sweepFilter = null;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.setupContinuousLoops();
      this.initialized = true;
    } catch {
      this.ctx = null;
    }
  }

  createNoiseBuffer(durationSeconds) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSeconds);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Blend crisp ice-pebble texture with low granite rumble.
      last = last * 0.68 + white * 0.32;
      data[i] = last * 0.74 + white * 0.26;
    }
    return buffer;
  }

  setupContinuousLoops() {
    // 1. Stone sliding over pebbled ice rumble.
    const slideSrc = this.ctx.createBufferSource();
    slideSrc.buffer = this.noiseBuffer;
    slideSrc.loop = true;

    this.slideFilter = this.ctx.createBiquadFilter();
    this.slideFilter.type = 'bandpass';
    this.slideFilter.frequency.value = 180;
    this.slideFilter.Q.value = 1.4;

    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0;

    slideSrc.connect(this.slideFilter);
    this.slideFilter.connect(this.slideGain);
    this.slideGain.connect(this.ctx.destination);
    slideSrc.start();

    // 2. High-frequency broom bristle brush whoosh.
    const sweepSrc = this.ctx.createBufferSource();
    sweepSrc.buffer = this.noiseBuffer;
    sweepSrc.loop = true;

    this.sweepFilter = this.ctx.createBiquadFilter();
    this.sweepFilter.type = 'bandpass';
    this.sweepFilter.frequency.value = 1700;
    this.sweepFilter.Q.value = 1.85;

    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;

    sweepSrc.connect(this.sweepFilter);
    this.sweepFilter.connect(this.sweepGain);
    this.sweepGain.connect(this.ctx.destination);
    sweepSrc.start();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted && this.ctx && this.slideGain && this.sweepGain) {
      const now = this.ctx.currentTime;
      this.slideGain.gain.setTargetAtTime(0, now, 0.03);
      this.sweepGain.gain.setTargetAtTime(0, now, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateMotion(maxSpeed, sweepIntensity, brushPhase) {
    if (!this.initialized || !this.ctx || !this.slideGain || !this.sweepGain) return;
    const now = this.ctx.currentTime;

    if (this.muted || maxSpeed < 0.05) {
      this.slideGain.gain.setTargetAtTime(0, now, 0.05);
      this.sweepGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    const normSpeed = Math.min(1, maxSpeed / 4.8);
    this.slideFilter.frequency.setTargetAtTime(110 + normSpeed * 270, now, 0.05);
    this.slideGain.gain.setTargetAtTime(normSpeed * 0.095, now, 0.05);

    if (sweepIntensity > 0.05) {
      const strokePulse = 0.52 + 0.48 * Math.abs(Math.sin(brushPhase));
      this.sweepFilter.frequency.setTargetAtTime(1400 + strokePulse * 1050, now, 0.025);
      this.sweepGain.gain.setTargetAtTime(sweepIntensity * strokePulse * 0.092, now, 0.025);
    } else {
      this.sweepGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  playStoneClack(impactSpeed) {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const strength = Math.max(0.16, Math.min(1, impactSpeed / 3.8));

    // Crisp granite resonance (low thud + two sharp inharmonic ceramic-stone partials).
    const freqs = [240 + strength * 70, 980 + strength * 260, 1940 + strength * 440];
    const gains = [0.22, 0.28, 0.16];
    const types = ['sine', 'triangle', 'sine'];
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = types[i];
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * (i === 0 ? 0.55 : 0.72), now + 0.08);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(strength * gains[i], now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085 + i * 0.02);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }

  playReleaseClick() {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(205, now + 0.065);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playUiClick() {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.032);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playCameraWhoosh() {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playEndChime(scored) {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = scored ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t0 = now + idx * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.105, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.5);
    });
  }
}
