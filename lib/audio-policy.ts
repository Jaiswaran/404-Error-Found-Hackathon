export type AmbienceMode = 'none' | 'station' | 'haunted404';

export interface StormEligibilityInput {
  muted: boolean;
  unlocked: boolean;
  ambienceMode: AmbienceMode;
  pageHidden: boolean;
}

export const THUNDER_MIN_DELAY_MS = 7500;
export const THUNDER_MAX_DELAY_MS = 19500;
export const THUNDER_MIN_DELTA_MS = 2400;

/**
 * Returns true strictly when haunted thunderstorm ambience should actively run:
 * only on the 404 experience, after user interaction unlock, while unmuted and visible.
 */
export function shouldRunHauntedStorm(input: StormEligibilityInput): boolean {
  return (
    !input.muted &&
    input.unlocked &&
    input.ambienceMode === 'haunted404' &&
    !input.pageHidden
  );
}

/**
 * Returns true when radio station static bed should actively run on the Signal Station page.
 */
export function shouldRunStationStatic(input: StormEligibilityInput): boolean {
  return (
    !input.muted &&
    input.unlocked &&
    input.ambienceMode === 'station' &&
    !input.pageHidden
  );
}

/**
 * Generates a randomized thunder delay within [THUNDER_MIN_DELAY_MS, THUNDER_MAX_DELAY_MS]
 * while avoiding repetitive near-identical intervals back-to-back.
 */
export function computeNextThunderDelayMs(
  previousDelayMs: number | null,
  randomFn: () => number = Math.random
): number {
  const span = THUNDER_MAX_DELAY_MS - THUNDER_MIN_DELAY_MS;
  const pick = () => Math.round(THUNDER_MIN_DELAY_MS + Math.max(0, Math.min(0.9999, randomFn())) * span);

  let next = pick();
  if (previousDelayMs !== null && Math.abs(next - previousDelayMs) < THUNDER_MIN_DELTA_MS) {
    // Shift away from previous interval smoothly within bounds
    const shiftedUp = previousDelayMs + THUNDER_MIN_DELTA_MS + Math.round(span * 0.25);
    const shiftedDown = previousDelayMs - THUNDER_MIN_DELTA_MS - Math.round(span * 0.25);
    if (shiftedUp <= THUNDER_MAX_DELAY_MS) {
      next = shiftedUp;
    } else if (shiftedDown >= THUNDER_MIN_DELAY_MS) {
      next = shiftedDown;
    } else {
      next = previousDelayMs < (THUNDER_MIN_DELAY_MS + THUNDER_MAX_DELAY_MS) / 2
        ? THUNDER_MAX_DELAY_MS
        : THUNDER_MIN_DELAY_MS;
    }
  }

  return Math.max(THUNDER_MIN_DELAY_MS, Math.min(THUNDER_MAX_DELAY_MS, next));
}

/**
 * Ensures a per-attempt trajectory sound (failure or success) plays strictly once per attempt.
 */
export function shouldTriggerAttemptSound(
  lastPlayedAttemptId: number | null,
  currentAttemptId: number
): boolean {
  if (currentAttemptId <= 0) return false;
  return lastPlayedAttemptId !== currentAttemptId;
}

/**
 * Safely clamps an audio gain value within [0, maxGain].
 */
export function clampGain(value: number, maxGain = 1): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(maxGain, value));
}
