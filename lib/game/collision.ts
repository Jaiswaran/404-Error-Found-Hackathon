import {
  BatteryState,
  CHARGING_SOCKET,
  CollisionEvent,
  RectCollider,
  SEA_LEVEL_Y,
  Vec2,
} from './types';

/**
 * Shortest distance from a point P to line segment AB.
 * Used to prevent fast projectiles from tunneling past the charging socket between frames.
 */
export function pointToSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const closestX = a.x + t * abx;
  const closestY = a.y + t * aby;
  return Math.hypot(p.x - closestX, p.y - closestY);
}

/**
 * Checks whether the battery path between prevPos and currPos enters the forgiving charging socket zone.
 */
export function detectChargingSocketCapture(
  prevPos: Vec2,
  currPos: Vec2,
  batteryRadius: number
): boolean {
  const dist = pointToSegmentDistance(
    { x: CHARGING_SOCKET.x, y: CHARGING_SOCKET.y },
    prevPos,
    currPos
  );
  // Generous hitbox combining socket capture radius with a portion of battery radius
  return dist <= CHARGING_SOCKET.captureRadius + batteryRadius * 0.35;
}

/**
 * Resolves circle vs axis-aligned rectangle collision with bounce restitution, tangential friction,
 * and angular spin impulse.
 */
export function resolveCircleRectCollision(
  battery: BatteryState,
  rect: RectCollider
): CollisionEvent | null {
  const closestX = Math.max(rect.x, Math.min(battery.x, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(battery.y, rect.y + rect.height));

  let dx = battery.x - closestX;
  let dy = battery.y - closestY;
  let distSq = dx * dx + dy * dy;

  if (distSq >= battery.radius * battery.radius) {
    return null;
  }

  let nx = 0;
  let ny = -1;
  let penetration = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    penetration = battery.radius - dist;
  } else {
    // Circle center is inside rect; push out along shortest axis
    const leftPen = battery.x - rect.x;
    const rightPen = rect.x + rect.width - battery.x;
    const topPen = battery.y - rect.y;
    const bottomPen = rect.y + rect.height - battery.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === topPen) {
      nx = 0;
      ny = -1;
      penetration = topPen + battery.radius;
    } else if (minPen === leftPen) {
      nx = -1;
      ny = 0;
      penetration = leftPen + battery.radius;
    } else if (minPen === rightPen) {
      nx = 1;
      ny = 0;
      penetration = rightPen + battery.radius;
    } else {
      nx = 0;
      ny = 1;
      penetration = bottomPen + battery.radius;
    }
  }

  // Separate body from collider
  battery.x += nx * penetration;
  battery.y += ny * penetration;

  // Relative velocity along normal
  const velAlongNormal = battery.vx * nx + battery.vy * ny;
  if (velAlongNormal > 0) {
    return null;
  }

  const impactSpeed = Math.abs(velAlongNormal);
  // Suppress micro-bounces so the battery settles cleanly
  const effectiveRestitution = impactSpeed < 45 ? 0 : rect.restitution;

  const j = -(1 + effectiveRestitution) * velAlongNormal;
  battery.vx += j * nx;
  battery.vy += j * ny;

  // Tangential friction & rolling spin
  const tx = -ny;
  const ty = nx;
  const velAlongTangent = battery.vx * tx + battery.vy * ty;
  const frictionFactor = Math.max(0.1, Math.min(0.98, rect.friction));
  const tangentialDelta = velAlongTangent * (1 - frictionFactor);
  battery.vx -= tangentialDelta * tx;
  battery.vy -= tangentialDelta * ty;

  // Update angular velocity based on tangential surface contact
  if (Math.abs(ny) > 0.5) {
    battery.angularVelocity = battery.vx / Math.max(10, battery.radius);
  } else {
    battery.angularVelocity =
      battery.angularVelocity * 0.5 + (velAlongTangent / battery.radius) * 0.5;
  }

  if (impactSpeed > 38) {
    battery.bounces += 1;
    return {
      material: rect.material,
      impactSpeed,
      x: closestX,
      y: closestY,
    };
  }

  return null;
}

export function detectWaterSplash(battery: BatteryState): CollisionEvent | null {
  if (!battery.splashed && battery.y + battery.radius * 0.5 >= SEA_LEVEL_Y) {
    battery.splashed = true;
    return {
      material: 'water',
      impactSpeed: Math.hypot(battery.vx, battery.vy),
      x: battery.x,
      y: SEA_LEVEL_Y,
    };
  }
  return null;
}
