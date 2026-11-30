import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPullPosition,
  computeLaunchVelocity,
  createInitialBattery,
  predictTrajectory,
  pullPositionFromAim,
  stepBatteryPhysics,
} from './physics';
import {
  MAX_PULL_DISTANCE,
  SLINGSHOT_ANCHOR,
} from './types';

test('clamps slingshot pull distance to MAX_PULL_DISTANCE', () => {
  const farPull = clampPullPosition({ x: SLINGSHOT_ANCHOR.x - 500, y: SLINGSHOT_ANCHOR.y + 500 });
  const dist = Math.hypot(farPull.x - SLINGSHOT_ANCHOR.x, farPull.y - SLINGSHOT_ANCHOR.y);
  assert.ok(Math.abs(dist - MAX_PULL_DISTANCE) < 0.01);
});

test('rejects accidental micro-pulls below minimum threshold', () => {
  const tiny = computeLaunchVelocity({ x: SLINGSHOT_ANCHOR.x - 5, y: SLINGSHOT_ANCHOR.y + 5 });
  assert.equal(tiny, null);
});

test('trajectory prediction matches live projectile positions closely', () => {
  const pullPos = pullPositionFromAim(48, 76);
  const preview = predictTrajectory(pullPos, 14, 1 / 60, 4);
  assert.ok(preview.length >= 10);

  const vel = computeLaunchVelocity(pullPos);
  assert.ok(vel);

  const battery = createInitialBattery();
  battery.x = pullPos.x;
  battery.y = pullPos.y;
  battery.vx = vel.x;
  battery.vy = vel.y;
  battery.inFlight = true;

  // Step 4 frames of 1/60s and compare against preview[0]
  for (let i = 0; i < 4; i++) {
    stepBatteryPhysics(battery, 1 / 60);
  }

  const errX = Math.abs(battery.x - preview[0].x);
  const errY = Math.abs(battery.y - preview[0].y);
  assert.ok(errX < 1.5, `Expected x diff < 1.5, got ${errX}`);
  assert.ok(errY < 1.5, `Expected y diff < 1.5, got ${errY}`);
});

test('well-aimed launch enters the lighthouse charging socket and captures cleanly', () => {
  // Verify a reasonable mid-high pull arc lands inside the charging socket
  let captured = false;
  let winningAim: { angle: number; power: number } | null = null;

  for (let angle = 44; angle <= 56 && !captured; angle += 2) {
    for (let power = 72; power <= 88 && !captured; power += 2) {
      const pullPos = pullPositionFromAim(angle, power);
      const vel = computeLaunchVelocity(pullPos);
      if (!vel) continue;

      const battery = createInitialBattery();
      battery.x = pullPos.x;
      battery.y = pullPos.y;
      battery.vx = vel.x;
      battery.vy = vel.y;
      battery.inFlight = true;

      for (let f = 0; f < 220; f++) {
        const res = stepBatteryPhysics(battery, 1 / 60);
        if (res.socketCaptured) {
          captured = true;
          winningAim = { angle, power };
          break;
        }
        if (res.missed) break;
      }
    }
  }

  assert.equal(captured, true, 'Expected a natural slingshot arc to enter the charging socket');
  assert.ok(winningAim);
});

test('weak launch falls into the ocean and transitions to missed state for retry', () => {
  const pullPos = pullPositionFromAim(32, 35);
  const vel = computeLaunchVelocity(pullPos);
  assert.ok(vel);

  const battery = createInitialBattery();
  battery.x = pullPos.x;
  battery.y = pullPos.y;
  battery.vx = vel.x;
  battery.vy = vel.y;
  battery.inFlight = true;

  let missed = false;
  let splashed = false;

  for (let f = 0; f < 240; f++) {
    const res = stepBatteryPhysics(battery, 1 / 60);
    if (res.collisions.some((c) => c.material === 'water')) {
      splashed = true;
    }
    if (res.missed) {
      missed = true;
      break;
    }
  }

  assert.equal(splashed, true, 'Weak launch should splash into the ocean');
  assert.equal(missed, true, 'Weak launch should transition to missed state so slingshot reloads');
});

test('low direct shot collides and bounces off the lighthouse stone tower', () => {
  const pullPos = pullPositionFromAim(34, 80);
  const vel = computeLaunchVelocity(pullPos);
  assert.ok(vel);

  const battery = createInitialBattery();
  battery.x = pullPos.x;
  battery.y = pullPos.y;
  battery.vx = vel.x;
  battery.vy = vel.y;
  battery.inFlight = true;

  let hitLighthouse = false;
  for (let f = 0; f < 200; f++) {
    const res = stepBatteryPhysics(battery, 1 / 60);
    if (res.collisions.some((c) => c.material === 'stone' || c.material === 'rock')) {
      hitLighthouse = true;
      break;
    }
    if (res.missed || res.socketCaptured) break;
  }

  assert.equal(hitLighthouse, true, 'Low shot should collide with lighthouse stone/rock');
});
