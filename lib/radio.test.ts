import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFrequency,
  formatFrequency,
  getFrequencyPercent,
  getSignalStatus,
  getSignalStrength,
  INITIAL_FREQUENCY,
  isFrequencyLocked,
  MAX_FREQUENCY,
  MIN_FREQUENCY,
  TARGET_FREQUENCY,
} from './radio';

test('locks strictly at 33.2 FM and rejects neighboring frequencies', () => {
  assert.equal(TARGET_FREQUENCY, 33.2);
  assert.equal(isFrequencyLocked(33.2), true);
  assert.equal(isFrequencyLocked(33.1), false);
  assert.equal(isFrequencyLocked(33.3), false);
  assert.equal(isFrequencyLocked(INITIAL_FREQUENCY), false);
});

test('signal strength peaks at 1.0 at target and decreases monotonically away from target', () => {
  const exact = getSignalStrength(33.2);
  const close = getSignalStrength(32.8);
  const medium = getSignalStrength(30.0);
  const far = getSignalStrength(20.0);

  assert.equal(exact, 1);
  assert.ok(exact > close);
  assert.ok(close > medium);
  assert.ok(medium > far);
  assert.ok(far >= 0.05);
});

test('clamping, percentage mapping, and formatting work cleanly', () => {
  assert.equal(clampFrequency(10), MIN_FREQUENCY);
  assert.equal(clampFrequency(99), MAX_FREQUENCY);
  assert.equal(clampFrequency(33.24), 33.2);
  assert.equal(getFrequencyPercent(MIN_FREQUENCY), 0);
  assert.equal(getFrequencyPercent(MAX_FREQUENCY), 100);
  assert.equal(formatFrequency(33.2), '33.2 FM');

  const lockedStatus = getSignalStatus(33.2);
  assert.equal(lockedStatus.locked, true);
  assert.equal(lockedStatus.bars, 5);

  const unlockedStatus = getSignalStatus(24.6);
  assert.equal(unlockedStatus.locked, false);
  assert.ok(unlockedStatus.bars < 5);
});
