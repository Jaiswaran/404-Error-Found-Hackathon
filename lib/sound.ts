'use client';

type AudioContextCtor = typeof AudioContext;

class AtmosphericAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stormGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private ambientRunning = false;
  private muted = true;
  private listeners = new Set<(muted: boolean) => void>();

  public isMuted(): boolean {
    return this.muted;
  }

  public subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.muted);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.muted);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
      );
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.32;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  public setMuted(nextMuted: boolean): boolean {
    this.muted = nextMuted;
    if (!this.muted) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.32, now, 0.12);
        this.startAmbientLoop();
      }
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.08);
    }
    this.notify();
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle brown/pink tilt for dark storm rumble
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  private startAmbientLoop(): void {
    if (this.ambientRunning) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.ambientRunning = true;

    // Distant storm rumble
    const noiseBuffer = this.createNoiseBuffer(ctx, 4);
    const stormSource = ctx.createBufferSource();
    stormSource.buffer = noiseBuffer;
    stormSource.loop = true;

    const stormFilter = ctx.createBiquadFilter();
    stormFilter.type = 'lowpass';
    stormFilter.frequency.value = 180;

    this.stormGain = ctx.createGain();
    this.stormGain.gain.value = 0.22;

    stormSource.connect(stormFilter);
    stormFilter.connect(this.stormGain);
    this.stormGain.connect(this.masterGain);
    stormSource.start();

    // Subtle radio static bed (modulated by tuner proximity)
    const staticSource = ctx.createBufferSource();
    staticSource.buffer = noiseBuffer;
    staticSource.loop = true;

    const staticFilter = ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 1850;
    staticFilter.Q.value = 1.6;

    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;

    staticSource.connect(staticFilter);
    staticFilter.connect(this.staticGain);
    this.staticGain.connect(this.masterGain);
    staticSource.start();
  }

  public setRadioStaticLevel(level: number): void {
    if (this.muted || !this.ctx || !this.staticGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    this.staticGain.gain.setTargetAtTime(clamped * 0.08, this.ctx.currentTime, 0.08);
  }

  public playFrequencyLock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [440, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.6);
    });
  }

  public playSlingshotRelease(powerRatio: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 135 + powerRatio * 95;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.9, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playImpact(material: 'rock' | 'stone' | 'metal' | 'wood' | 'water', speed: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const intensity = Math.max(0.06, Math.min(0.32, speed / 950));

    if (material === 'water') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.24);
      gain.gain.setValueAtTime(intensity * 0.8, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = material === 'metal' ? 'triangle' : 'sine';
    const pitch = material === 'metal' ? 280 : material === 'stone' ? 140 : 110;
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(pitch * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);

    gain.gain.setValueAtTime(intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playChargingAndLighthouseRestore(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // 1. Electrical lock-in pulse
    const pulse = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    pulse.type = 'sine';
    pulse.frequency.setValueAtTime(220, now);
    pulse.frequency.exponentialRampToValueAtTime(528, now + 0.55);
    pulseGain.gain.setValueAtTime(0.001, now);
    pulseGain.gain.exponentialRampToValueAtTime(0.18, now + 0.1);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    pulse.connect(pulseGain);
    pulseGain.connect(this.masterGain);
    pulse.start(now);
    pulse.stop(now + 0.8);

    // 2. Warm resonant lighthouse beacon chord (swells as windows & lantern ignite)
    const chordFreqs = [130.81, 196.0, 261.63, 329.63];
    chordFreqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const start = now + 0.55 + i * 0.18;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 3.2);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 3.3);
    });
  }
}

export const soundEngine = new AtmosphericAudioEngine();
