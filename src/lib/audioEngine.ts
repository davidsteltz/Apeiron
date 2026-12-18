/**
 * Procedural Web Audio tactile feedback & subtle harmonic ambience for local WebGL exploration.
 * Automatically silences during pause or live Genie 4 stereo audio streams.
 */
class FractalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private muted = true;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 340;
      this.filter.Q.value = 1.4;

      this.oscA = this.ctx.createOscillator();
      this.oscA.type = 'sine';
      this.oscA.frequency.value = 110;

      this.oscB = this.ctx.createOscillator();
      this.oscB.type = 'triangle';
      this.oscB.frequency.value = 164.81;

      const gainB = this.ctx.createGain();
      gainB.gain.value = 0.28;

      this.oscA.connect(this.filter);
      this.oscB.connect(gainB);
      gainB.connect(this.filter);
      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.oscA.start();
      this.oscB.start();
    }
    return this.ctx;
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
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    const base = 392 * pitchMultiplier;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.16);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.06, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public updateFlightTone(speed: number, proximity: number) {
    if (!this.ctx || !this.filter || !this.oscB || this.muted || !this.running) return;
    const now = this.ctx.currentTime;
    const cutoff = Math.min(900, 220 + speed * 260 + (1 / Math.max(proximity, 0.25)) * 45);
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.15);
  }

  private syncGain() {
    if (!this.muted && this.running) {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      this.masterGain.gain.setTargetAtTime(0.045, ctx.currentTime, 0.25);
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
    }
  }
}

export const fractalAudio = new FractalAudioEngine();
