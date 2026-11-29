// game/src/audio.js

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.masterGain = null;
    this.muted = false;
    this.drone = null;
    this.droneNodes = null;
    this._compressor = null;
    this._noiseBuffer = null;
    this._masterLevel = 0.78;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        this.ctx = null;
        return;
      }

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-10, this.ctx.currentTime);
      comp.knee.setValueAtTime(12, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
      comp.release.setValueAtTime(0.15, this.ctx.currentTime);
      comp.connect(this.ctx.destination);
      this._compressor = comp;

      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : this._masterLevel, this.ctx.currentTime);
      master.connect(comp);
      this.master = master;
      this.masterGain = master;

      this._noiseBuffer = this._createNoiseBuffer(1.5);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.drone) {
      this._startDrone();
    }
  }

  _createNoiseBuffer(durationSeconds) {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * durationSeconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Blend crisp white noise with slight warmth for fuller combat percussion
      last = (last + 0.08 * white) / 1.08;
      data[i] = white * 0.82 + last * 0.45;
    }
    return buffer;
  }

  _startDrone() {
    if (!this.ctx || !this.master || this.drone) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(55, now);
    osc2.frequency.setValueAtTime(55, now);
    osc1.detune.setValueAtTime(-9, now);
    osc2.detune.setValueAtTime(9, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(135, now);
    filter.Q.setValueAtTime(2.0, now);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    lfoGain.gain.setValueAtTime(28, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 1.2);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    const nodes = { osc1, osc2, lfo, lfoGain, filter, gain };
    this.drone = nodes;
    this.droneNodes = nodes;
  }

  stopDrone() {
    if (!this.ctx || !this.drone) return;
    const nodes = this.drone;
    this.drone = null;
    this.droneNodes = null;

    const now = this.ctx.currentTime;
    try {
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setValueAtTime(Math.max(0.0001, nodes.gain.gain.value), now);
      nodes.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      const stopAt = now + 0.09;
      nodes.osc1.stop(stopAt);
      nodes.osc2.stop(stopAt);
      nodes.lfo.stop(stopAt);
      nodes.osc1.onended = () => {
        try {
          nodes.osc1.disconnect();
          nodes.osc2.disconnect();
          nodes.lfo.disconnect();
          nodes.lfoGain.disconnect();
          nodes.filter.disconnect();
          nodes.gain.disconnect();
        } catch (_) {}
      };
    } catch (_) {}
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (!this.ctx || !this.master) return this.muted;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this._masterLevel;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, 0.015);
    return this.muted;
  }

  play(name) {
    if (!this.ctx || !this.master || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    switch (name) {
      case 'hit':
        this._playHit(now);
        break;
      case 'heavy':
        this._playHeavy(now);
        break;
      case 'block':
        this._playBlock(now);
        break;
      case 'whoosh':
        this._playWhoosh(now);
        break;
      case 'jump':
        this._playJump(now);
        break;
      case 'ko':
        this._playKO(now);
        break;
      case 'forge':
        this._playForge(now);
        break;
      case 'ui':
        this._playUI(now);
        break;
      case 'round':
        this._playRound(now);
        break;
      case 'deny':
        this._playDeny(now);
        break;
      default:
        break;
    }
  }

  _spawnNoise(now, duration) {
    if (!this._noiseBuffer) {
      this._noiseBuffer = this._createNoiseBuffer(1.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const maxOffset = Math.max(0, this._noiseBuffer.duration - duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(now, offset, duration + 0.02);
    src.stop(now + duration + 0.02);
    return src;
  }

  _connectTemp(sourceNode, tailNode) {
    tailNode.connect(this.master);
    sourceNode.onended = () => {
      try {
        tailNode.disconnect();
      } catch (_) {}
    };
  }

  _playHit(now) {
    const pitchJitter = 0.96 + Math.random() * 0.08;

    // 180Hz body thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.095);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.5, now + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(oscGain);
    this._connectTemp(osc, oscGain);
    osc.start(now);
    osc.stop(now + 0.105);

    // Short percussive noise burst
    const noise = this._spawnNoise(now, 0.065);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450 * pitchJitter, now);
    filter.Q.setValueAtTime(1.1, now);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.38, now + 0.002);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    noise.connect(filter);
    filter.connect(nGain);
    this._connectTemp(noise, nGain);
  }

  _playHeavy(now) {
    const jitter = 0.97 + Math.random() * 0.06;

    // Deep low-end thump
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135 * jitter, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.22);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.62, now + 0.004);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    sub.connect(subGain);
    this._connectTemp(sub, subGain);
    sub.start(now);
    sub.stop(now + 0.24);

    // Metallic clang: square osc 220 -> 90Hz
    const clang = this.ctx.createOscillator();
    const clangFilter = this.ctx.createBiquadFilter();
    const clangGain = this.ctx.createGain();
    clang.type = 'square';
    clang.frequency.setValueAtTime(220 * jitter, now);
    clang.frequency.exponentialRampToValueAtTime(90 * jitter, now + 0.19);

    clangFilter.type = 'bandpass';
    clangFilter.frequency.setValueAtTime(760 * jitter, now);
    clangFilter.frequency.exponentialRampToValueAtTime(320, now + 0.19);
    clangFilter.Q.setValueAtTime(3.2, now);

    clangGain.gain.setValueAtTime(0.001, now);
    clangGain.gain.linearRampToValueAtTime(0.36, now + 0.003);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    clang.connect(clangFilter);
    clangFilter.connect(clangGain);
    this._connectTemp(clang, clangGain);
    clang.start(now);
    clang.stop(now + 0.21);

    // Metallic ring overtone
    const ring = this.ctx.createOscillator();
    const ringGain = this.ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(640 * jitter, now);
    ring.frequency.exponentialRampToValueAtTime(390 * jitter, now + 0.16);
    ringGain.gain.setValueAtTime(0.18, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    ring.connect(ringGain);
    this._connectTemp(ring, ringGain);
    ring.start(now);
    ring.stop(now + 0.17);

    // Heavy impact noise
    const noise = this._spawnNoise(now, 0.16);
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'highpass';
    nFilter.frequency.setValueAtTime(700, now);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.42, now + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.155);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    this._connectTemp(noise, nGain);
  }

  _playBlock(now) {
    const jitter = 0.98 + Math.random() * 0.04;

    // High metallic ping @ 1200Hz + inharmonic steel overtone
    const freqs = [1200 * jitter, 1868 * jitter, 2740 * jitter];
    const levels = [0.34, 0.2, 0.1];
    const decays = [0.13, 0.095, 0.06];

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.96, now + decays[i]);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(levels[i], now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, now + decays[i]);

      osc.connect(gain);
      this._connectTemp(osc, gain);
      osc.start(now);
      osc.stop(now + decays[i] + 0.01);
    }

    // Crisp transient spark
    const noise = this._spawnNoise(now, 0.03);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    noise.connect(hp);
    hp.connect(nGain);
    this._connectTemp(noise, nGain);
  }

  _playWhoosh(now) {
    const dur = 0.18;
    const jitter = 0.94 + Math.random() * 0.12;
    const noise = this._spawnNoise(now, dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(260 * jitter, now);
    filter.frequency.exponentialRampToValueAtTime(1550 * jitter, now + 0.065);
    filter.frequency.exponentialRampToValueAtTime(310 * jitter, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    this._connectTemp(noise, gain);
  }

  _playJump(now) {
    const dur = 0.125;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + dur);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    this._connectTemp(osc, gain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  _playKO(now) {
    const dur = 0.6;

    // Big boom sine 120 -> 40Hz over 0.6s
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(120, now);
    boom.frequency.exponentialRampToValueAtTime(40, now + dur);

    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.75, now + 0.008);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    boom.connect(boomGain);
    this._connectTemp(boom, boomGain);
    boom.start(now);
    boom.stop(now + dur + 0.02);

    // Warm low-passed harmonic grit
    const grit = this.ctx.createOscillator();
    const gritFilter = this.ctx.createBiquadFilter();
    const gritGain = this.ctx.createGain();
    grit.type = 'sawtooth';
    grit.frequency.setValueAtTime(90, now);
    grit.frequency.exponentialRampToValueAtTime(32, now + dur);
    gritFilter.type = 'lowpass';
    gritFilter.frequency.setValueAtTime(260, now);
    gritFilter.frequency.exponentialRampToValueAtTime(65, now + dur);
    gritGain.gain.setValueAtTime(0.32, now);
    gritGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);

    grit.connect(gritFilter);
    gritFilter.connect(gritGain);
    this._connectTemp(grit, gritGain);
    grit.start(now);
    grit.stop(now + dur);

    // 0.6s explosive noise tail
    const noise = this._spawnNoise(now, dur);
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'lowpass';
    nFilter.frequency.setValueAtTime(2400, now);
    nFilter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.55, now + 0.01);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    this._connectTemp(noise, nGain);
  }

  _playForge(now) {
    // Rising shimmer arpeggio
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    const step = 0.045;
    const noteDur = 0.28;

    for (let i = 0; i < notes.length; i++) {
      const start = now + i * step;
      const freq = notes[i];

      const osc = this.ctx.createOscillator();
      const shimmer = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * 2, start);
      shimmer.detune.setValueAtTime(7, start);

      const shimmerScale = this.ctx.createGain();
      shimmerScale.gain.setValueAtTime(0.35, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + noteDur);

      osc.connect(gain);
      shimmer.connect(shimmerScale);
      shimmerScale.connect(gain);
      gain.connect(this.master);

      osc.start(start);
      shimmer.start(start);
      osc.stop(start + noteDur + 0.01);
      shimmer.stop(start + noteDur + 0.01);

      shimmer.onended = () => {
        try {
          shimmerScale.disconnect();
          gain.disconnect();
        } catch (_) {}
      };
    }
  }

  _playUI(now) {
    const dur = 0.045;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + dur);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    this._connectTemp(osc, gain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  _playRound(now) {
    // Gong: sine 220Hz + metallic harmonics decay
    const partials = [
      { freq: 220, amp: 0.42, dur: 1.15 },
      { freq: 221.8, amp: 0.22, dur: 1.05 },
      { freq: 311.1, amp: 0.18, dur: 0.8 },
      { freq: 440, amp: 0.15, dur: 0.65 },
      { freq: 607.2, amp: 0.11, dur: 0.5 },
      { freq: 752.4, amp: 0.08, dur: 0.38 },
    ];

    for (let i = 0; i < partials.length; i++) {
      const p = partials[i];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.992, now + p.dur);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + p.dur);

      osc.connect(gain);
      this._connectTemp(osc, gain);
      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    }

    // Soft mallet strike wash
    const noise = this._spawnNoise(now, 0.14);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.Q.setValueAtTime(1.5, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(bp);
    bp.connect(nGain);
    this._connectTemp(noise, nGain);
  }

  _playDeny(now) {
    // Low two-pulse buzz
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.085;
      const dur = 0.075;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i === 0 ? 115 : 95, start);
      osc.frequency.linearRampToValueAtTime(i === 0 ? 98 : 80, start + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(filter);
      filter.connect(gain);
      this._connectTemp(osc, gain);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    }
  }
}
