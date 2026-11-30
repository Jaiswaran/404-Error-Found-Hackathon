import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampGain,
  computeNextThunderDelayMs,
  shouldRunHauntedStorm,
  shouldRunStationStatic,
  shouldTriggerAttemptSound,
  THUNDER_MAX_DELAY_MS,
  THUNDER_MIN_DELAY_MS,
  THUNDER_MIN_DELTA_MS,
} from './audio-policy';

test('haunted storm ambience only runs on the 404 experience when unlocked, unmuted, and visible', () => {
  assert.equal(
    shouldRunHauntedStorm({
      muted: false,
      unlocked: true,
      ambienceMode: 'haunted404',
      pageHidden: false,
    }),
    true
  );

  // Never on the main Signal Station homepage
  assert.equal(
    shouldRunHauntedStorm({
      muted: false,
      unlocked: true,
      ambienceMode: 'station',
      pageHidden: false,
    }),
    false
  );

  // Never when leaving the 404 experience
  assert.equal(
    shouldRunHauntedStorm({
      muted: false,
      unlocked: true,
      ambienceMode: 'none',
      pageHidden: false,
    }),
    false
  );

  // Never before user interaction unlock (autoplay compliance)
  assert.equal(
    shouldRunHauntedStorm({
      muted: false,
      unlocked: false,
      ambienceMode: 'haunted404',
      pageHidden: false,
    }),
    false
  );

  // Never when muted or tab hidden
  assert.equal(
    shouldRunHauntedStorm({
      muted: true,
      unlocked: true,
      ambienceMode: 'haunted404',
      pageHidden: false,
    }),
    false
  );
  assert.equal(
    shouldRunHauntedStorm({
      muted: false,
      unlocked: true,
      ambienceMode: 'haunted404',
      pageHidden: true,
    }),
    false
  );
});

test('station radio static runs only on the station route when active', () => {
  assert.equal(
    shouldRunStationStatic({
      muted: false,
      unlocked: true,
      ambienceMode: 'station',
      pageHidden: false,
    }),
    true
  );
  assert.equal(
    shouldRunStationStatic({
      muted: false,
      unlocked: true,
      ambienceMode: 'haunted404',
      pageHidden: false,
    }),
    false
  );
});

test('randomized thunder intervals stay within safe bounds and avoid repetitive identical delays', () => {
  let prev: number | null = null;
  for (let i = 0; i < 20; i++) {
    // Even if RNG returns an identical value consecutively, intervals must vary
    const delay = computeNextThunderDelayMs(prev, () => 0.42);
    assert.ok(delay >= THUNDER_MIN_DELAY_MS && delay <= THUNDER_MAX_DELAY_MS);
    if (prev !== null) {
      assert.ok(
        Math.abs(delay - prev) >= THUNDER_MIN_DELTA_MS,
        `Expected ${delay} to differ from ${prev} by at least ${THUNDER_MIN_DELTA_MS}ms`
      );
    }
    prev = delay;
  }
});

test('attempt sound deduplication fires once per attempt and allows subsequent attempts', () => {
  assert.equal(shouldTriggerAttemptSound(null, 0), false);
  assert.equal(shouldTriggerAttemptSound(null, 1), true);
  assert.equal(shouldTriggerAttemptSound(1, 1), false);
  assert.equal(shouldTriggerAttemptSound(1, 2), true);
});

test('clampGain guards against NaN, negative, and excessive gain values', () => {
  assert.equal(clampGain(Number.NaN), 0);
  assert.equal(clampGain(-0.5), 0);
  assert.equal(clampGain(2.5, 0.4), 0.4);
  assert.equal(clampGain(0.25, 0.4), 0.25);
});
