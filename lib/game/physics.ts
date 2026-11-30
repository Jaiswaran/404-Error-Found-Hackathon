import {
  detectChargingSocketCapture,
  detectWaterSplash,
  resolveCircleRectCollision,
} from './collision';
import {
  AIR_DRAG,
  BATTERY_RADIUS,
  BatteryState,
  CollisionEvent,
  GRAVITY,
  LAUNCH_VELOCITY_SCALE,
  LEFT_CLIFF_Y,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
  SLINGSHOT_ANCHOR,
  TrajectoryPoint,
  Vec2,
  WORLD_COLLIDERS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

export function createInitialBattery(): BatteryState {
  return {
    x: SLINGSHOT_ANCHOR.x,
    y: SLINGSHOT_ANCHOR.y,
    vx: 0,
    vy: 0,
    radius: BATTERY_RADIUS,
    angle: 0,
    angularVelocity: 0,
    inFlight: false,
    restingTime: 0,
    bounces: 0,
    splashed: false,
  };
}

/**
 * Clamps a pointer pull position to MAX_PULL_DISTANCE around SLINGSHOT_ANCHOR
 * and keeps the battery strictly above the cliff surface.
 */
export function clampPullPosition(target: Vec2): Vec2 {
  const maxY = LEFT_CLIFF_Y - BATTERY_RADIUS - 3;
  const dx = target.x - SLINGSHOT_ANCHOR.x;
  const dy = target.y - SLINGSHOT_ANCHOR.y;
  const dist = Math.hypot(dx, dy);

  let x = target.x;
  let y = target.y;

  if (dist > MAX_PULL_DISTANCE) {
    const scale = MAX_PULL_DISTANCE / dist;
    x = SLINGSHOT_ANCHOR.x + dx * scale;
    y = SLINGSHOT_ANCHOR.y + dy * scale;
  }

  return {
    x: Math.max(BATTERY_RADIUS + 8, x),
    y: Math.min(maxY, Math.max(BATTERY_RADIUS + 8, y)),
  };
}

/**
 * Converts a polar aim angle (degrees above horizontal, 10..80) and power percentage (20..100)
 * into the equivalent slingshot pull position for keyboard / tap-to-launch controls.
 */
export function pullPositionFromAim(angleDeg: number, powerPercent: number): Vec2 {
  const clampedAngle = Math.max(12, Math.min(78, angleDeg));
  const clampedPower = Math.max(20, Math.min(100, powerPercent));
  const rad = (clampedAngle * Math.PI) / 180;
  const pullDist = (clampedPower / 100) * MAX_PULL_DISTANCE;
  return {
    x: SLINGSHOT_ANCHOR.x - Math.cos(rad) * pullDist,
    y: SLINGSHOT_ANCHOR.y + Math.sin(rad) * pullDist,
  };
}

/**
 * Computes launch velocity directly from the slingshot pull position.
 * Returns null if pulled less than MIN_PULL_DISTANCE.
 */
export function computeLaunchVelocity(pullPos: Vec2): Vec2 | null {
  const clamped = clampPullPosition(pullPos);
  const dx = SLINGSHOT_ANCHOR.x - clamped.x;
  const dy = SLINGSHOT_ANCHOR.y - clamped.y;
  const pullDist = Math.hypot(dx, dy);

  if (pullDist < MIN_PULL_DISTANCE) {
    return null;
  }

  return {
    x: dx * LAUNCH_VELOCITY_SCALE,
    y: dy * LAUNCH_VELOCITY_SCALE,
  };
}

/**
 * Single deterministic ballistic integration step (used identically by live physics and trajectory prediction).
 */
export function integrateBallisticStep(
  pos: Vec2,
  vel: Vec2,
  dt: number
): { nextPos: Vec2; nextVel: Vec2 } {
  const dragFactor = Math.exp(-AIR_DRAG * dt);
  const nextVx = vel.x * dragFactor;
  const nextVy = (vel.y + GRAVITY * dt) * dragFactor;

  return {
    nextPos: {
      x: pos.x + ((vel.x + nextVx) * 0.5) * dt,
      y: pos.y + ((vel.y + nextVy) * 0.5) * dt,
    },
    nextVel: {
      x: nextVx,
      y: nextVy,
    },
  };
}

/**
 * Predicts dotted trajectory preview using the EXACT same ballistic parameters as live physics.
 */
export function predictTrajectory(
  pullPos: Vec2,
  dotCount = 18,
  stepDt = 1 / 60,
  sampleIntervalSteps = 4
): TrajectoryPoint[] {
  const velocity = computeLaunchVelocity(pullPos);
  if (!velocity) {
    return [];
  }

  const clampedPull = clampPullPosition(pullPos);
  let pos: Vec2 = { x: clampedPull.x, y: clampedPull.y };
  let vel: Vec2 = { x: velocity.x, y: velocity.y };

  const points: TrajectoryPoint[] = [];
  const maxSteps = dotCount * sampleIntervalSteps;

  for (let step = 1; step <= maxSteps; step++) {
    const prev = pos;
    const integrated = integrateBallisticStep(pos, vel, stepDt);
    pos = integrated.nextPos;
    vel = integrated.nextVel;

    // Stop preview if trajectory hits charging socket or leaves playfield
    if (detectChargingSocketCapture(prev, pos, BATTERY_RADIUS)) {
      if (step % sampleIntervalSteps === 0 || points.length === 0) {
        points.push({ x: pos.x, y: pos.y, alpha: 0.9 });
      }
      break;
    }

    if (pos.x > WORLD_WIDTH + 40 || pos.x < -40 || pos.y > WORLD_HEIGHT + 20) {
      break;
    }

    if (step % sampleIntervalSteps === 0) {
      const idx = points.length;
      const alpha = Math.max(0.14, 0.88 - (idx / dotCount) * 0.72);
      points.push({ x: pos.x, y: pos.y, alpha });
    }
  }

  return points;
}

export interface PhysicsStepResult {
  socketCaptured: boolean;
  missed: boolean;
  collisions: CollisionEvent[];
}

/**
 * Advances live battery physics by clamped dt (in seconds).
 */
export function stepBatteryPhysics(
  battery: BatteryState,
  rawDt: number
): PhysicsStepResult {
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  const collisions: CollisionEvent[] = [];

  if (!battery.inFlight) {
    return { socketCaptured: false, missed: false, collisions };
  }

  // Sub-step into two small slices for high stability across 60Hz–144Hz monitors
  const subSteps = 2;
  const subDt = dt / subSteps;

  for (let i = 0; i < subSteps; i++) {
    const prevPos: Vec2 = { x: battery.x, y: battery.y };

    if (battery.splashed) {
      // Gentle underwater sink drag
      battery.vx *= Math.exp(-3.4 * subDt);
      battery.vy = (battery.vy + GRAVITY * 0.22 * subDt) * Math.exp(-3.0 * subDt);
      battery.x += battery.vx * subDt;
      battery.y += battery.vy * subDt;
      battery.angle += battery.angularVelocity * 0.35 * subDt;
      battery.restingTime += subDt;
      continue;
    }

    const { nextPos, nextVel } = integrateBallisticStep(
      prevPos,
      { x: battery.vx, y: battery.vy },
      subDt
    );

    battery.x = nextPos.x;
    battery.y = nextPos.y;
    battery.vx = nextVel.x;
    battery.vy = nextVel.y;
    battery.angle += battery.angularVelocity * subDt;

    // 1. Check forgiving charging socket capture first (before back-wall bounce)
    if (detectChargingSocketCapture(prevPos, nextPos, battery.radius)) {
      battery.inFlight = false;
      battery.vx = 0;
      battery.vy = 0;
      battery.angularVelocity = 0;
      return { socketCaptured: true, missed: false, collisions };
    }

    // 2. Check solid world & lighthouse collisions
    for (const rect of WORLD_COLLIDERS) {
      const event = resolveCircleRectCollision(battery, rect);
      if (event) {
        collisions.push(event);
      }
    }

    // 3. Check ocean surface splash
    const splash = detectWaterSplash(battery);
    if (splash) {
      collisions.push(splash);
    }

    // 4. Track resting state
    const speed = Math.hypot(battery.vx, battery.vy);
    if (speed < 28 && battery.bounces > 0) {
      battery.restingTime += subDt;
    } else if (!battery.splashed) {
      battery.restingTime = Math.max(0, battery.restingTime - subDt * 0.5);
    }
  }

  // Determine missed state: out of bounds, sunk in ocean, or came to rest on rock/ground
  const outOfBounds =
    battery.x < -80 || battery.x > WORLD_WIDTH + 90 || battery.y > WORLD_HEIGHT + 90;
  const settled = battery.restingTime >= 0.72;
  const sunk = battery.splashed && battery.restingTime >= 0.55;

  if (outOfBounds || settled || sunk) {
    battery.inFlight = false;
    return { socketCaptured: false, missed: true, collisions };
  }

  return { socketCaptured: false, missed: false, collisions };
}
