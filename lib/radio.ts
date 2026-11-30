export const MIN_FREQUENCY = 20.0;
export const MAX_FREQUENCY = 45.0;
export const TARGET_FREQUENCY = 33.2;
export const INITIAL_FREQUENCY = 24.6;
export const FREQUENCY_STEP = 0.1;
export const LOCK_TOLERANCE = 0.05;

export function clampFrequency(value: number): number {
  const clamped = Math.min(MAX_FREQUENCY, Math.max(MIN_FREQUENCY, value));
  return Math.round(clamped * 10) / 10;
}

export function isFrequencyLocked(frequency: number): boolean {
  return Math.abs(frequency - TARGET_FREQUENCY) < LOCK_TOLERANCE;
}

/**
 * Returns normalized signal strength between 0 and 1.
 * Reaches 1.0 exactly at TARGET_FREQUENCY (33.2 FM) and decays smoothly away from it.
 */
export function getSignalStrength(frequency: number): number {
  const distance = Math.abs(frequency - TARGET_FREQUENCY);
  if (distance < LOCK_TOLERANCE) {
    return 1;
  }
  // Smooth Gaussian-like reception curve with audible/visible lift within ±6 FM
  const normalized = Math.exp(-(distance * distance) / 14);
  // Keep a small baseline floor of static noise so the meter feels alive
  return Math.max(0.06, Math.min(0.94, normalized));
}

export function getFrequencyPercent(frequency: number): number {
  return ((clampFrequency(frequency) - MIN_FREQUENCY) / (MAX_FREQUENCY - MIN_FREQUENCY)) * 100;
}

export function formatFrequency(frequency: number): string {
  return `${clampFrequency(frequency).toFixed(1)} FM`;
}

export interface SignalStatusInfo {
  locked: boolean;
  strength: number;
  bars: number;
  label: string;
}

export function getSignalStatus(frequency: number): SignalStatusInfo {
  const locked = isFrequencyLocked(frequency);
  const strength = getSignalStrength(frequency);
  const bars = locked ? 5 : Math.max(1, Math.min(4, Math.ceil(strength * 4.2)));

  let label = 'NO CARRIER · STATIC';
  if (locked) {
    label = 'CARRIER LOCKED · 33.2 FM';
  } else if (strength > 0.72) {
    label = 'SIGNAL NEAR · FINE TUNE';
  } else if (strength > 0.35) {
    label = 'WEAK CARRIER DETECTED';
  }

  return { locked, strength, bars, label };
}
