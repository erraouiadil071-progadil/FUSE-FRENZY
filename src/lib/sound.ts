// src/lib/sound.ts
// Fuse Frenzy — self-contained Web Audio sound engine.
// All sounds synthesized from oscillators, noise buffers, filters and gain
// envelopes. No external audio files. Tense, cyberpunk, electronic aesthetic.

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  // Music state
  private musicPlaying = false;
  private intensity = 0;
  private schedulerTimer: ReturnType<typeof setTimeout> | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private readonly stepsPerBar = 16;
  /** Tap for clip recording (created lazily). */
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  constructor() {
    // No top-level window/AudioContext access — nothing to do here.
  }

  // ---------- Lifecycle ----------

  /** Lazily create AudioContext. Call from a user gesture (e.g. PLAY click). */
  init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.8;
      this.sfxGain.connect(this.master);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    this.enabled = true;
    if (this.master) this.master.gain.value = 0.9;
    void this.ctx.resume();
  }

  /** Return a MediaStream tap of the master out for clip recording. */
  getAudioStream(): MediaStream | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx || !this.master) return null;
    if (!this.streamDest) {
      try {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.master.connect(this.streamDest);
      } catch {
        return null;
      }
    }
    return this.streamDest.stream;
  }

  resume(): void {
    if (this.ctx) void this.ctx.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.9 : 0;
    if (!on) this.stopMusic();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  // ---------- Music ----------

  startMusic(): void {
    if (!this.ctx || !this.enabled || this.musicPlaying) return;
    this.musicPlaying = true;
    this.currentStep = 0;
    this.nextNoteTime = this.now() + 0.1;
    this.scheduler();
  }

  stopMusic(): void {
    this.musicPlaying = false;
    if (this.schedulerTimer) {
      clearTimeout(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    // Rely on short envelopes + timer clearing for a clean tail-off.
  }

  /** 0 = calm-ish start, 1 = frantic final seconds. */
  setIntensity(level: number): void {
    this.intensity = Math.max(0, Math.min(1, level));
    if (!this.ctx || !this.musicGain || !this.musicPlaying) return;
    this.musicGain.gain.setTargetAtTime(0.35 + this.intensity * 0.15, this.now(), 0.1);
  }

  // ---------- SFX ----------

  playClick(): void {
    if (!this.ready()) return;
    const t = this.now();
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playCountdownBeep(isFinal: boolean): void {
    if (!this.ready()) return;
    const t = this.now();
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = isFinal ? 1320 : 660;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playTick(): void {
    if (!this.ready()) return;
    const t = this.now();
    // High filtered-noise click
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx!.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4000;
    const g1 = this.ctx!.createGain();
    g1.gain.setValueAtTime(0.4, t);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(hp).connect(g1).connect(this.sfxGain!);
    src.start(t);
    src.stop(t + 0.04);
    // Soft 1000Hz sine body
    const osc = this.ctx!.createOscillator();
    const g2 = this.ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1000;
    g2.gain.setValueAtTime(0.2, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    osc.connect(g2).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playWhoosh(): void {
    this.playNoiseSweep(400, 3000, 0.22, 0.4);
  }

  playDash(): void {
    this.playNoiseSweep(800, 5000, 0.12, 0.35);
  }

  playExplosion(): void {
    if (!this.ready()) return;
    const t = this.now();
    const out = this.sfxGain!;
    // Sub sine sweep 120→30Hz with long 1.2s decay tail
    const sub = this.ctx!.createOscillator();
    const subG = this.ctx!.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 0.6);
    subG.gain.setValueAtTime(0.9, t);
    subG.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    sub.connect(subG);
    // Noise burst through lowpass sweeping down
    const noise = this.ctx!.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx!.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3500, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.8);
    const nG = this.ctx!.createGain();
    nG.gain.setValueAtTime(0.5, t);
    nG.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    noise.connect(lp).connect(nG);
    // Metallic crash — a few detuned square partials
    const crashG = this.ctx!.createGain();
    crashG.gain.setValueAtTime(0.18, t);
    crashG.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    for (const f of [320, 487, 731, 1109, 1487]) {
      const o = this.ctx!.createOscillator();
      o.type = 'square';
      o.frequency.value = f * (0.99 + Math.random() * 0.02);
      o.connect(crashG);
      o.start(t);
      o.stop(t + 0.4);
    }
    // Reverb-ish delay for weight
    const delay = this.ctx!.createDelay();
    delay.delayTime.value = 0.18;
    const fb = this.ctx!.createGain();
    fb.gain.value = 0.35;
    const wet = this.ctx!.createGain();
    wet.gain.value = 0.5;
    subG.connect(out);
    nG.connect(out);
    crashG.connect(out);
    subG.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(out);
    sub.start(t);
    sub.stop(t + 1.2);
    noise.start(t);
    noise.stop(t + 1.0);
  }

  // ---------- Internals ----------

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private ready(): boolean {
    return !!this.ctx && this.enabled;
  }

  private createNoiseBuffer(): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * 1); // 1 second of white noise
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private playNoiseSweep(fromHz: number, toHz: number, dur: number, peak: number): void {
    if (!this.ready()) return;
    const t = this.now();
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx!.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(fromHz, t);
    bp.frequency.exponentialRampToValueAtTime(toHz, t + dur);
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.sfxGain!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ---------- Music scheduler ----------

  private scheduler(): void {
    if (!this.ctx || !this.musicPlaying) return;
    const lookahead = 0.1; // schedule 100ms ahead
    while (this.nextNoteTime < this.now() + lookahead) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      this.advance();
    }
    this.schedulerTimer = setTimeout(() => this.scheduler(), 25);
  }

  private advance(): void {
    const bpm = 120 + this.intensity * 55; // 120 → 175 BPM
    this.nextNoteTime += 60 / bpm / 4; // 16th note duration
    this.currentStep = (this.currentStep + 1) % this.stepsPerBar;
  }

  private scheduleStep(step: number, time: number): void {
    // Kick on every beat (steps 0, 4, 8, 12)
    if (step % 4 === 0) this.scheduleKick(time);
    // Hat on offbeats; faster hats at high intensity
    const offbeat = step % 4 === 2;
    const fastHat = this.intensity > 0.4 && step % 2 === 1;
    if (offbeat) this.scheduleHat(time, 0.28);
    else if (fastHat) this.scheduleHat(time, 0.16);
    // Dark bass arpeggio on every 8th — A1, C2, E2, G2
    if (step % 2 === 0) {
      const freqs = [55, 65.4, 82.4, 98];
      this.scheduleBass(freqs[(step / 2) % 4], time);
    }
    // Subtle high lead stab occasionally
    if (step === 8 && Math.random() < 0.35 + this.intensity * 0.3) {
      this.scheduleLead(time);
    }
  }

  private scheduleKick(time: number): void {
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(50, time + 0.18);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.9, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(g).connect(this.musicGain!);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private scheduleHat(time: number, gain: number): void {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx!.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    src.connect(hp).connect(g).connect(this.musicGain!);
    src.start(time);
    src.stop(time + 0.06);
  }

  private scheduleBass(freq: number, time: number): void {
    const osc = this.ctx!.createOscillator();
    const lp = this.ctx!.createBiquadFilter();
    const g = this.ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    lp.type = 'lowpass';
    lp.frequency.value = 200 + this.intensity * 600;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.35, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(lp).connect(g).connect(this.musicGain!);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private scheduleLead(time: number): void {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.1, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    g.connect(this.musicGain!);
    // Two detuned square partials for a stab
    for (const f of [880, 1320]) {
      const o = this.ctx!.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(g);
      o.start(time);
      o.stop(time + 0.14);
    }
  }
}

export const sound: SoundEngine = new SoundEngine();
