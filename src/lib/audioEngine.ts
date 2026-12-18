import type {RealmId} from '../fractal/realms';

const REALM_VOICINGS: Record<RealmId, readonly [number, number, number]> = {
  mandelbulb: [73.42, 110.0, 185.0],
  menger: [65.41, 98.0, 146.83],
  apollonian: [82.41, 123.47, 246.94],
  kleinian: [55.0, 82.41, 123.47],
};

/**
 * Procedural Web Audio spatial soundscape & harmonic tactile feedback.
 * Adapts harmonic voicing per realm and subtly breathes with camera speed and cliff proximity.
 */
class FractalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscRoot: OscillatorNode | null = null;
  private oscFifth: OscillatorNode | null = null;
  private oscShimmer: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private airGain: GainNode | null = null;
  private currentRealm: RealmId = 'mandelbulb';
  private muted = true;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      // Warm master harmonic low-pass filter
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 340;
      this.filter.Q.value = 1.2;

      const [fRoot, fFifth, fShimmer] = REALM_VOICINGS[this.currentRealm];

      this.oscRoot = this.ctx.createOscillator();
      this.oscRoot.type = 'sine';
      this.oscRoot.frequency.value = fRoot;

      this.oscFifth = this.ctx.createOscillator();
      this.oscFifth.type = 'triangle';
      this.oscFifth.frequency.value = fFifth;

      this.oscShimmer = this.ctx.createOscillator();
      this.oscShimmer.type = 'sine';
      this.oscShimmer.frequency.value = fShimmer;

      const fifthGain = this.ctx.createGain();
      fifthGain.gain.value = 0.24;

      const shimmerGain = this.ctx.createGain();
      shimmerGain.gain.value = 0.11;

      // Slow organic breathing LFO so the ambience feels alive and meditative
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 0.055;
      lfo.connect(lfoDepth);
      lfoDepth.connect(shimmerGain.gain);

      // Soft filtered pink-tinted air bed that responds subtly to flight speed
      const bufferLen = this.ctx.sampleRate * 3;
      const noiseBuf = this.ctx.createBuffer(1, bufferLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.65;
      }

      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      this.airFilter = this.ctx.createBiquadFilter();
      this.airFilter.type = 'bandpass';
      this.airFilter.frequency.value = 280;
      this.airFilter.Q.value = 0.9;

      this.airGain = this.ctx.createGain();
      this.airGain.gain.value = 0.06;

      this.oscRoot.connect(this.filter);
      this.oscFifth.connect(fifthGain);
      fifthGain.connect(this.filter);
      this.oscShimmer.connect(shimmerGain);
      shimmerGain.connect(this.filter);

      noiseSrc.connect(this.airFilter);
      this.airFilter.connect(this.airGain);
      this.airGain.connect(this.masterGain);

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.oscRoot.start();
      this.oscFifth.start();
      this.oscShimmer.start();
      lfo.start();
      noiseSrc.start();
    }
    return this.ctx;
  }

  public setRealm(realmId: RealmId) {
    this.currentRealm = realmId;
    if (!this.ctx || !this.oscRoot || !this.oscFifth || !this.oscShimmer) return;
    const [fRoot, fFifth, fShimmer] = REALM_VOICINGS[realmId];
    const now = this.ctx.currentTime;
    this.oscRoot.frequency.setTargetAtTime(fRoot, now, 0.55);
    this.oscFifth.frequency.setTargetAtTime(fFifth, now, 0.55);
    this.oscShimmer.frequency.setTargetAtTime(fShimmer, now, 0.55);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.syncGain();
  }

  public setActive(active: boolean) {
    this.running = active;
    this.syncGain();
  }

  public playChime(pitchMultiplier = 1.0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const base = 392 * pitchMultiplier;

    // Warm fundamental + delicate harmonic fifth bell overtone
    const freqs = [base, base * 1.498];
    const gains = [0.052, 0.022];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.22);
      env.gain.setValueAtTime(0.0005, now);
      env.gain.linearRampToValueAtTime(gains[idx], now + 0.022);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.44 + idx * 0.12);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    });
  }

  public updateFlightTone(speed: number, proximity: number) {
    if (!this.ctx || !this.filter || !this.airFilter || !this.airGain || this.muted || !this.running) {
      return;
    }
    const now = this.ctx.currentTime;
    const closeness = 1 / Math.max(proximity, 0.22);
    const cutoff = Math.min(960, 210 + speed * 250 + closeness * 42);
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.18);

    const airFreq = Math.min(720, 220 + speed * 240 + closeness * 35);
    const airLevel = Math.min(0.22, 0.045 + speed * 0.095 + Math.min(closeness, 2.5) * 0.015);
    this.airFilter.frequency.setTargetAtTime(airFreq, now, 0.2);
    this.airGain.gain.setTargetAtTime(airLevel, now, 0.2);
  }

  private syncGain() {
    if (!this.muted && this.running) {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      this.masterGain.gain.setTargetAtTime(0.05, ctx.currentTime, 0.3);
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.14);
    }
  }
}

export const fractalAudio = new FractalAudioEngine();
