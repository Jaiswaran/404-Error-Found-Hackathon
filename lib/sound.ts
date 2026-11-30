'use client';

import {
  AmbienceMode,
  clampGain,
  computeNextThunderDelayMs,
  shouldRunHauntedStorm,
  shouldRunStationStatic,
  shouldTriggerAttemptSound,
} from '@/lib/audio-policy';

type AudioContextCtor = typeof AudioContext;

export interface AudioStatusSnapshot {
  muted: boolean;
  unlocked: boolean;
  ambienceMode: AmbienceMode;
  stormActive: boolean;
}

const STORAGE_MUTE_KEY = 'last-transmission-audio-muted';

/**
 * Modular Web Audio API engine for The Last Transmission.
 * - Keeps background ambience (`ambienceBus`) and gameplay SFX (`sfxBus`) on independent internal buses.
 * - Routes both through a soft-knee DynamicsCompressorNode so audio never clips or spikes loudly.
 * - Strictly gates AudioContext creation and playback behind real user gestures (browser autoplay safe).
 * - Runs haunted thunderstorm ambience ONLY on the 404 experience (`haunted404`) and tears it down cleanly on exit.
 */
class AtmosphericAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;

  // Separate internal bus levels
  private ambienceLevel = 0.42;
  private sfxLevel = 0.88;

  // Active ambience loop nodes & teardown tracking (prevents overlapping loops & leaks)
  private activeAmbienceKind: 'none' | 'station' | 'haunted404' = 'none';
  private ambienceGeneration = 0;
  private ambienceNodes: AudioNode[] = [];
  private ambienceStoppables: Array<{ stop: (when?: number) => void }> = [];
  private staticGain: GainNode | null = null;
  private pendingStaticLevel = 0;
  private thunderTimer: number | null = null;
  private lastThunderDelayMs: number | null = null;
  private teardownTimer: number | null = null;

  // Shared pre-generated seamless noise buffers (avoid allocating per-effect)
  private brownNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // State machine
  private muted = true;
  private explicitlyMuted = false;
  private unlocked = false;
  private ambienceMode: AmbienceMode = 'none';
  private pageHidden = false;
  private visibilityBound = false;

  // Attempt deduplication guards
  private lastFailureAttemptId: number | null = null;
  private lastSuccessAttemptId: number | null = null;

  private listeners = new Set<(snapshot: AudioStatusSnapshot) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.sessionStorage.getItem(STORAGE_MUTE_KEY);
        if (stored === '1') {
          this.explicitlyMuted = true;
        }
      } catch {
        // Ignore private browsing storage restrictions gracefully
      }
    }
  }

  public getSnapshot(): AudioStatusSnapshot {
    return {
      muted: this.muted,
      unlocked: this.unlocked,
      ambienceMode: this.ambienceMode,
      stormActive: this.activeAmbienceKind === 'haunted404',
    };
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public subscribe(listener: (snapshot: AudioStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private persistExplicitMute(isMuted: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(STORAGE_MUTE_KEY, isMuted ? '1' : '0');
    } catch {
      // Ignore storage errors gracefully
    }
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.pageHidden = document.hidden;
      this.syncAmbience();
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
        if (!Ctor) return null;

        this.ctx = new Ctor();

        // Soft limiter prevents any sudden excessively loud peaks
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.008;
        this.compressor.release.value = 0.2;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0;

        this.ambienceBus = this.ctx.createGain();
        this.ambienceBus.gain.value = this.ambienceLevel;

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = this.sfxLevel;

        this.ambienceBus.connect(this.masterGain);
        this.sfxBus.connect(this.masterGain);
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended' && !this.muted && this.unlocked) {
        void this.ctx.resume().catch(() => {
          // Browser may still reject until a trusted gesture occurs
        });
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Unlocks Web Audio on the user's first genuine interaction without overriding an explicit mute.
   */
  public unlockFromGesture(): void {
    this.bindVisibilityListener();
    if (this.unlocked && !this.muted) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    this.unlocked = true;

    if (this.explicitlyMuted) {
      this.notify();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      this.notify();
      return;
    }

    this.muted = false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.42, now, 0.14);

    this.syncAmbience();
    this.notify();
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted, true);
  }

  public setMuted(nextMuted: boolean, isUserAction = true): boolean {
    this.bindVisibilityListener();
    if (isUserAction) {
      this.explicitlyMuted = nextMuted;
      this.persistExplicitMute(nextMuted);
    }

    if (!nextMuted) {
      this.unlocked = true;
      this.muted = false;
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.42, now, 0.14);
      }
      this.syncAmbience();
    } else {
      this.muted = true;
      this.clearThunderTimer();
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0, now, 0.08);
      }
      this.stopAmbienceSmoothly();
    }

    this.notify();
    return this.muted;
  }

  /**
   * Separate internal volume control for background ambience bus.
   */
  public setAmbienceVolume(level: number): void {
    this.ambienceLevel = clampGain(level, 0.75);
    if (this.ctx && this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(this.ambienceLevel, this.ctx.currentTime, 0.12);
    }
  }

  /**
   * Separate internal volume control for gameplay SFX bus.
   */
  public setSfxVolume(level: number): void {
    this.sfxLevel = clampGain(level, 1);
    if (this.ctx && this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Switches the active page ambience scope (`'station'` on /, `'haunted404'` on 404 page).
   * Guarantees thunderstorm ambience runs strictly on the 404 experience and never overlaps.
   */
  public enterAmbienceMode(mode: AmbienceMode): void {
    this.bindVisibilityListener();
    this.ambienceMode = mode;
    this.syncAmbience();
    this.notify();
  }

  public leaveAmbienceMode(mode: AmbienceMode): void {
    if (this.ambienceMode !== mode) return;
    this.ambienceMode = 'none';
    this.clearThunderTimer();
    this.stopAmbienceSmoothly();
    this.notify();
  }

  private syncAmbience(): void {
    const eligibility = {
      muted: this.muted,
      unlocked: this.unlocked,
      ambienceMode: this.ambienceMode,
      pageHidden: this.pageHidden,
    };

    if (shouldRunHauntedStorm(eligibility)) {
      if (this.activeAmbienceKind !== 'haunted404') {
        this.stopAmbienceImmediate();
        this.startHauntedStormAmbience();
      }
      return;
    }

    if (shouldRunStationStatic(eligibility)) {
      if (this.activeAmbienceKind !== 'station') {
        this.stopAmbienceImmediate();
        this.startStationStaticAmbience();
      }
      return;
    }

    if (this.activeAmbienceKind !== 'none') {
      this.stopAmbienceSmoothly();
    }
  }

  private clearThunderTimer(): void {
    if (this.thunderTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
  }

  private clearTeardownTimer(): void {
    if (this.teardownTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.teardownTimer);
      this.teardownTimer = null;
    }
  }

  private getNoiseBuffers(ctx: AudioContext): { brown: AudioBuffer; pink: AudioBuffer } {
    if (this.brownNoiseBuffer && this.pinkNoiseBuffer) {
      return { brown: this.brownNoiseBuffer, pink: this.pinkNoiseBuffer };
    }

    const seconds = 5;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const fadeSamples = Math.floor(sampleRate * 0.12);

    // 1. Deep brown-tilted noise for storm rumble & thunder
    const brown = ctx.createBuffer(1, length, sampleRate);
    const brownData = brown.getChannelData(0);
    let lastBrown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastBrown = (lastBrown + 0.028 * white) / 1.028;
      brownData[i] = Math.max(-1, Math.min(1, lastBrown * 3.1));
    }

    // 2. Smooth pink-tilted noise (Paul Kellet filter) for natural distant rain & coastal wind
    const pink = ctx.createBuffer(1, length, sampleRate);
    const pinkData = pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      pinkData[i] = Math.max(-1, Math.min(1, sample));
    }

    // Crossfade loop boundaries so repeating buffers never click
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      brownData[tailIdx] = brownData[tailIdx] * (1 - t) + brownData[i] * t;
      pinkData[tailIdx] = pinkData[tailIdx] * (1 - t) + pinkData[i] * t;
    }

    this.brownNoiseBuffer = brown;
    this.pinkNoiseBuffer = pink;
    return { brown, pink };
  }

  private startStationStaticAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceBus) return;

    this.clearTeardownTimer();
    this.ambienceGeneration += 1;
    this.activeAmbienceKind = 'station';

    const { pink } = this.getNoiseBuffers(ctx);
    const now = ctx.currentTime;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.setTargetAtTime(1, now, 0.2);
    bedGain.connect(this.ambienceBus);

    const staticSource = ctx.createBufferSource();
    staticSource.buffer = pink;
    staticSource.loop = true;

    const staticFilter = ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 1750;
    staticFilter.Q.value = 1.8;

    this.staticGain = ctx.createGain();
    this.staticGain.gain.setValueAtTime(this.pendingStaticLevel * 0.14, now);

    staticSource.connect(staticFilter);
    staticFilter.connect(this.staticGain);
    this.staticGain.connect(bedGain);
    staticSource.start(now);

    this.ambienceStoppables.push(staticSource);
    this.ambienceNodes.push(staticSource, staticFilter, this.staticGain, bedGain);
  }

  /**
   * Starts the 404-only haunted thunderstorm soundscape:
   * 1. Heavy distant coastal rain
   * 2. LFO-modulated howling coastal wind gusts
   * 3. Distant low storm bed + randomized distant thunder rumbles
   */
  private startHauntedStormAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceBus) return;

    this.clearTeardownTimer();
    this.ambienceGeneration += 1;
    this.activeAmbienceKind = 'haunted404';

    const { brown, pink } = this.getNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Dedicated fade envelope for smooth non-abrupt storm entry/exit
    const stormBedGain = ctx.createGain();
    stormBedGain.gain.setValueAtTime(0.0001, now);
    stormBedGain.gain.linearRampToValueAtTime(1, now + 0.85);
    stormBedGain.connect(this.ambienceBus);

    // 1. Deep distant coastal storm rumble
    const rumbleSource = ctx.createBufferSource();
    rumbleSource.buffer = brown;
    rumbleSource.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 155;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.24;

    rumbleSource.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(stormBedGain);
    rumbleSource.start(now);

    // 2. Heavy but distant rain (dual shaped pink noise — warm rain patter, never harsh hiss)
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = pink;
    rainSource.loop = true;

    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 1180;
    rainBand.Q.value = 0.55;

    const rainSoftener = ctx.createBiquadFilter();
    rainSoftener.type = 'lowpass';
    rainSoftener.frequency.value = 3200;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.16;

    rainSource.connect(rainBand);
    rainBand.connect(rainSoftener);
    rainSoftener.connect(rainGain);
    rainGain.connect(stormBedGain);
    rainSource.start(now + 0.15);

    // 3. Eerie howling coastal wind (resonant bandpass swept smoothly by slow LFOs)
    const windSource = ctx.createBufferSource();
    windSource.buffer = pink;
    windSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 4.2;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.085;

    // LFO 1: slowly sweeps wind howl pitch up and down
    const windPitchLfo = ctx.createOscillator();
    windPitchLfo.type = 'sine';
    windPitchLfo.frequency.value = 0.13;
    const windPitchDepth = ctx.createGain();
    windPitchDepth.gain.value = 165;
    windPitchLfo.connect(windPitchDepth);
    windPitchDepth.connect(windFilter.frequency);

    // LFO 2: breathes wind gust amplitude slowly
    const windAmpLfo = ctx.createOscillator();
    windAmpLfo.type = 'sine';
    windAmpLfo.frequency.value = 0.085;
    const windAmpDepth = ctx.createGain();
    windAmpDepth.gain.value = 0.042;
    windAmpLfo.connect(windAmpDepth);
    windAmpDepth.connect(windGain.gain);

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(stormBedGain);

    windSource.start(now + 0.3);
    windPitchLfo.start(now);
    windAmpLfo.start(now);

    this.ambienceStoppables.push(rumbleSource, rainSource, windSource, windPitchLfo, windAmpLfo);
    this.ambienceNodes.push(
      rumbleSource,
      rumbleFilter,
      rumbleGain,
      rainSource,
      rainBand,
      rainSoftener,
      rainGain,
      windSource,
      windFilter,
      windGain,
      windPitchLfo,
      windPitchDepth,
      windAmpLfo,
      windAmpDepth,
      stormBedGain
    );

    // Schedule occasional randomized distant thunder rumbles (gentle first roll after 4–7s)
    this.scheduleNextThunder(true);
  }

  private scheduleNextThunder(isInitial = false): void {
    this.clearThunderTimer();
    if (typeof window === 'undefined') return;
    if (this.activeAmbienceKind !== 'haunted404' || this.muted || this.pageHidden) return;

    const generation = this.ambienceGeneration;
    const delayMs = isInitial
      ? Math.round(4200 + Math.random() * 3200)
      : computeNextThunderDelayMs(this.lastThunderDelayMs);

    if (!isInitial) {
      this.lastThunderDelayMs = delayMs;
    }

    this.thunderTimer = window.setTimeout(() => {
      this.thunderTimer = null;
      if (
        generation !== this.ambienceGeneration ||
        this.activeAmbienceKind !== 'haunted404' ||
        this.muted ||
        this.pageHidden
      ) {
        return;
      }
      this.playDistantThunder();
      this.scheduleNextThunder(false);
    }, delayMs);
  }

  private playDistantThunder(): void {
    if (this.muted || this.activeAmbienceKind !== 'haunted404') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceBus) return;

    try {
      const now = ctx.currentTime;
      const { brown } = this.getNoiseBuffers(ctx);
      const distanceScale = 0.72 + Math.random() * 0.28; // Gentle randomized distant intensity

      // Primary rolling thundercloud rumble
      const rumble = ctx.createBufferSource();
      rumble.buffer = brown;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340 * distanceScale, now);
      filter.frequency.exponentialRampToValueAtTime(88, now + 3.4);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.26 * distanceScale, now + 0.42);
      env.gain.linearRampToValueAtTime(0.16 * distanceScale, now + 0.95);
      // Secondary distant echo swell
      env.gain.linearRampToValueAtTime(0.22 * distanceScale, now + 1.38);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 3.85);

      rumble.connect(filter);
      filter.connect(env);
      env.connect(this.ambienceBus);
      rumble.start(now, Math.random() * 1.2, 3.95);

      // Deep sub-bass atmospheric pressure tail
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(54, now + 0.08);
      sub.frequency.exponentialRampToValueAtTime(28, now + 3.1);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.11 * distanceScale, now + 0.5);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.3);

      sub.connect(subGain);
      subGain.connect(this.ambienceBus);
      sub.start(now);
      sub.stop(now + 3.4);
    } catch {
      // Fail gracefully without interrupting gameplay
    }
  }

  private stopAmbienceSmoothly(): void {
    this.clearThunderTimer();
    this.clearTeardownTimer();

    if (this.activeAmbienceKind === 'none' && this.ambienceNodes.length === 0) {
      return;
    }

    const nodesToRelease = this.ambienceNodes;
    const stoppablesToRelease = this.ambienceStoppables;
    this.ambienceNodes = [];
    this.ambienceStoppables = [];
    this.staticGain = null;
    this.activeAmbienceKind = 'none';
    this.ambienceGeneration += 1;

    // Fade out the final stormBedGain / bedGain node smoothly over 220ms before disconnecting
    const bedGain = nodesToRelease[nodesToRelease.length - 1];
    if (this.ctx && bedGain instanceof GainNode) {
      const now = this.ctx.currentTime;
      bedGain.gain.cancelScheduledValues(now);
      bedGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }

    const finalize = () => {
      for (const s of stoppablesToRelease) {
        try {
          s.stop();
        } catch {
          // Already stopped
        }
      }
      for (const node of nodesToRelease) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };

    if (typeof window !== 'undefined') {
      this.teardownTimer = window.setTimeout(() => {
        this.teardownTimer = null;
        finalize();
      }, 240);
    } else {
      finalize();
    }
  }

  private stopAmbienceImmediate(): void {
    this.clearThunderTimer();
    this.clearTeardownTimer();

    for (const s of this.ambienceStoppables) {
      try {
        s.stop();
      } catch {
        // Already stopped
      }
    }
    for (const node of this.ambienceNodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.ambienceStoppables = [];
    this.ambienceNodes = [];
    this.staticGain = null;
    this.activeAmbienceKind = 'none';
    this.ambienceGeneration += 1;
  }

  public setRadioStaticLevel(level: number): void {
    this.pendingStaticLevel = clampGain(level, 1);
    if (this.muted || !this.ctx || !this.staticGain) return;
    this.staticGain.gain.setTargetAtTime(
      this.pendingStaticLevel * 0.14,
      this.ctx.currentTime,
      0.08
    );
  }

  public playFrequencyLock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    try {
      const now = ctx.currentTime;
      const notes = [440, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.08 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.55);
        osc.connect(gain);
        gain.connect(this.sfxBus!);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.6);
      });
    } catch {
      // Ignore gracefully
    }
  }

  public playSlingshotRelease(powerRatio: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 135 + clampGain(powerRatio, 1) * 95;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.9, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore gracefully
    }
  }

  /**
   * 1. FAILED TRAJECTORY HORROR SOUND
   * Short, chilling, immediate cue synchronized with failure:
   * - Deep sub-bass horror impact
   * - Eerie wind gust & dissonant ghostly whisper texture
   * - Subtle inharmonic metallic failure clang
   * Strictly deduplicated per attemptId so it never plays repeatedly during the same failure.
   */
  public playTrajectoryFailure(attemptId?: number): void {
    if (typeof attemptId === 'number') {
      if (!shouldTriggerAttemptSound(this.lastFailureAttemptId, attemptId)) {
        return;
      }
      this.lastFailureAttemptId = attemptId;
    }

    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    try {
      const now = ctx.currentTime;
      const { pink } = this.getNoiseBuffers(ctx);

      // Layer A: Deep bass horror impact (sub drop + filtered dark sawtooth weight)
      const subImpact = ctx.createOscillator();
      const subGain = ctx.createGain();
      subImpact.type = 'sine';
      subImpact.frequency.setValueAtTime(92, now);
      subImpact.frequency.exponentialRampToValueAtTime(28, now + 0.58);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(0.36, now + 0.018);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      subImpact.connect(subGain);
      subGain.connect(this.sfxBus);
      subImpact.start(now);
      subImpact.stop(now + 0.82);

      const darkBody = ctx.createOscillator();
      const darkFilter = ctx.createBiquadFilter();
      const darkGain = ctx.createGain();
      darkBody.type = 'sawtooth';
      darkBody.frequency.setValueAtTime(76, now);
      darkBody.frequency.exponentialRampToValueAtTime(34, now + 0.52);
      darkFilter.type = 'lowpass';
      darkFilter.frequency.setValueAtTime(260, now);
      darkFilter.frequency.exponentialRampToValueAtTime(85, now + 0.55);
      darkGain.gain.setValueAtTime(0.0001, now);
      darkGain.gain.exponentialRampToValueAtTime(0.18, now + 0.025);
      darkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      darkBody.connect(darkFilter);
      darkFilter.connect(darkGain);
      darkGain.connect(this.sfxBus);
      darkBody.start(now);
      darkBody.stop(now + 0.68);

      // Layer B: Eerie ghostly dissonant shimmer (beating minor-second / tritone descent)
      const ghostFreqs = [
        { start: 332, end: 186, amp: 0.055 },
        { start: 351, end: 175, amp: 0.048 }, // eerie minor-second dissonance
      ];
      for (const g of ghostFreqs) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(g.start, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(g.end, now + 0.96);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(g.amp, now + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(now + 0.02);
        osc.stop(now + 1.08);
      }

      // Layer C: Eerie descending howling wind gust texture
      const wind = ctx.createBufferSource();
      wind.buffer = pink;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.Q.value = 4.6;
      windFilter.frequency.setValueAtTime(860, now);
      windFilter.frequency.exponentialRampToValueAtTime(210, now + 0.92);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.0001, now);
      windGain.gain.linearRampToValueAtTime(0.14, now + 0.09);
      windGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.02);
      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.sfxBus);
      wind.start(now, 0, 1.06);

      // Layer D: Subtle metallic failure resonance (inharmonic rusted iron relay clang)
      const metalPartials = [
        { freq: 618, amp: 0.065, dur: 0.42 },
        { freq: 977, amp: 0.042, dur: 0.34 },
        { freq: 1514, amp: 0.026, dur: 0.24 },
      ];
      for (const m of metalPartials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(m.freq, now + 0.01);
        osc.frequency.exponentialRampToValueAtTime(m.freq * 0.91, now + m.dur);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(m.amp, now + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + m.dur);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(now + 0.01);
        osc.stop(now + m.dur + 0.03);
      }
    } catch {
      // Fail gracefully without interrupting gameplay
    }
  }

  public playImpact(material: 'rock' | 'stone' | 'metal' | 'wood' | 'water', speed: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    try {
      const now = ctx.currentTime;
      const intensity = Math.max(0.06, Math.min(0.28, speed / 950));

      if (material === 'water') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.24);
        gain.gain.setValueAtTime(intensity * 0.72, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.sfxBus);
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
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore gracefully
    }
  }

  /**
   * 2. SUCCESSFUL TRAJECTORY SOUND
   * Bright, unmistakable contrast to failure:
   * - Rising electrical energy tone as the battery snaps into the socket
   * - Sparkling magical chime arpeggio
   * - Gentle warm harmonic confirmation swell as the lighthouse illuminates
   */
  public playChargingAndLighthouseRestore(attemptId?: number): void {
    if (typeof attemptId === 'number') {
      if (!shouldTriggerAttemptSound(this.lastSuccessAttemptId, attemptId)) {
        return;
      }
      this.lastSuccessAttemptId = attemptId;
    }

    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    try {
      const now = ctx.currentTime;

      // Layer A: Rising electrical energy surge (clean upward harmonic sweep)
      const energyCore = ctx.createOscillator();
      const energyFilter = ctx.createBiquadFilter();
      const energyGain = ctx.createGain();
      energyCore.type = 'triangle';
      energyCore.frequency.setValueAtTime(210, now);
      energyCore.frequency.exponentialRampToValueAtTime(660, now + 0.56);
      energyFilter.type = 'lowpass';
      energyFilter.frequency.setValueAtTime(620, now);
      energyFilter.frequency.exponentialRampToValueAtTime(2800, now + 0.56);
      energyGain.gain.setValueAtTime(0.0001, now);
      energyGain.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
      energyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      energyCore.connect(energyFilter);
      energyFilter.connect(energyGain);
      energyGain.connect(this.sfxBus);
      energyCore.start(now);
      energyCore.stop(now + 0.76);

      // Subtle high crystalline electrical shimmer
      const energyShimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      energyShimmer.type = 'sine';
      energyShimmer.frequency.setValueAtTime(420, now);
      energyShimmer.frequency.exponentialRampToValueAtTime(1320, now + 0.56);
      shimmerGain.gain.setValueAtTime(0.0001, now);
      shimmerGain.gain.exponentialRampToValueAtTime(0.075, now + 0.14);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
      energyShimmer.connect(shimmerGain);
      shimmerGain.connect(this.sfxBus);
      energyShimmer.start(now);
      energyShimmer.stop(now + 0.72);

      // Layer B: Magical sparkling bell chime arpeggio (E5 -> G#5 -> B5 -> D#6 -> E6)
      const chimeNotes = [659.25, 830.61, 987.77, 1244.51, 1318.51];
      chimeNotes.forEach((freq, idx) => {
        const start = now + 0.14 + idx * 0.11;
        const fundamental = ctx.createOscillator();
        const bellHarmonic = ctx.createOscillator();
        const gain = ctx.createGain();
        const overtoneGain = ctx.createGain();

        fundamental.type = 'sine';
        fundamental.frequency.setValueAtTime(freq, start);

        bellHarmonic.type = 'sine';
        bellHarmonic.frequency.setValueAtTime(freq * 2.0, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.125, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.05);

        overtoneGain.gain.setValueAtTime(0.0001, start);
        overtoneGain.gain.exponentialRampToValueAtTime(0.042, start + 0.012);
        overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

        fundamental.connect(gain);
        bellHarmonic.connect(overtoneGain);
        gain.connect(this.sfxBus!);
        overtoneGain.connect(this.sfxBus!);

        fundamental.start(start);
        fundamental.stop(start + 1.1);
        bellHarmonic.start(start);
        bellHarmonic.stop(start + 0.5);
      });

      // Layer C: Gentle warm lighthouse confirmation chord swell (E major luminous pad)
      const confirmFreqs = [164.81, 246.94, 329.63, 415.3];
      confirmFreqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        const start = now + 0.52 + i * 0.14;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.075, start + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.95);
        osc.connect(gain);
        gain.connect(this.sfxBus!);
        osc.start(start);
        osc.stop(start + 3.05);
      });
    } catch {
      // Fail gracefully without interrupting gameplay
    }
  }
}

export const soundEngine = new AtmosphericAudioEngine();
