export interface Vec2 {
  x: number;
  y: number;
}

export interface RectCollider {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  material: 'rock' | 'stone' | 'metal' | 'wood';
  restitution: number;
  friction: number;
}

export interface BatteryState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  angularVelocity: number;
  inFlight: boolean;
  restingTime: number;
  bounces: number;
  splashed: boolean;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  alpha: number;
}

export type GamePhase =
  | 'ready'
  | 'aiming'
  | 'flying'
  | 'missed'
  | 'locking'
  | 'restoring'
  | 'restored';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export interface CollisionEvent {
  material: 'rock' | 'stone' | 'metal' | 'wood' | 'water';
  impactSpeed: number;
  x: number;
  y: number;
}

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 620;
export const SEA_LEVEL_Y = 538;
export const LEFT_CLIFF_Y = 498;

export const SLINGSHOT_ANCHOR: Vec2 = { x: 205, y: 368 };
export const MAX_PULL_DISTANCE = 128;
export const MIN_PULL_DISTANCE = 20;
export const LAUNCH_VELOCITY_SCALE = 9.0;

export const GRAVITY = 760;
export const AIR_DRAG = 0.06;
export const BATTERY_RADIUS = 17;

export const CHARGING_SOCKET = {
  x: 944,
  y: 174,
  captureRadius: 46,
  visualWidth: 46,
  visualHeight: 46,
} as const;

export const LIGHTHOUSE_CENTER_X = 975;

/**
 * Static solid colliders matching the rendered rocky headland, island, and lighthouse structure.
 * Note that the upper lantern left side (x: 916..972, y: 136..202) is intentionally open
 * so the battery can fly smoothly into the charging socket cradle.
 */
export const WORLD_COLLIDERS: RectCollider[] = [
  // Left cliff headland where the slingshot sits
  {
    id: 'left-cliff-top',
    x: 0,
    y: LEFT_CLIFF_Y,
    width: 295,
    height: 122,
    material: 'rock',
    restitution: 0.34,
    friction: 0.78,
  },
  {
    id: 'left-cliff-slope',
    x: 295,
    y: 514,
    width: 48,
    height: 106,
    material: 'rock',
    restitution: 0.32,
    friction: 0.78,
  },
  // Right rocky island foundation
  {
    id: 'island-lower',
    x: 785,
    y: 492,
    width: 395,
    height: 128,
    material: 'rock',
    restitution: 0.35,
    friction: 0.76,
  },
  {
    id: 'island-upper',
    x: 845,
    y: 454,
    width: 265,
    height: 46,
    material: 'rock',
    restitution: 0.38,
    friction: 0.74,
  },
  // Lighthouse plinth & tapered stone shaft
  {
    id: 'lighthouse-plinth',
    x: 912,
    y: 408,
    width: 126,
    height: 50,
    material: 'stone',
    restitution: 0.42,
    friction: 0.72,
  },
  {
    id: 'lighthouse-shaft-lower',
    x: 924,
    y: 310,
    width: 102,
    height: 98,
    material: 'stone',
    restitution: 0.44,
    friction: 0.7,
  },
  {
    id: 'lighthouse-shaft-upper',
    x: 934,
    y: 215,
    width: 82,
    height: 95,
    material: 'stone',
    restitution: 0.44,
    friction: 0.7,
  },
  // Gallery balcony slab right beneath the charging socket
  {
    id: 'lighthouse-gallery',
    x: 916,
    y: 202,
    width: 118,
    height: 14,
    material: 'metal',
    restitution: 0.38,
    friction: 0.68,
  },
  // Lantern chamber back-right core (leaves socket opening unobstructed on left)
  {
    id: 'lighthouse-lantern-back',
    x: 978,
    y: 136,
    width: 38,
    height: 66,
    material: 'metal',
    restitution: 0.4,
    friction: 0.65,
  },
  // Dome roof above lantern chamber
  {
    id: 'lighthouse-dome',
    x: 936,
    y: 106,
    width: 78,
    height: 28,
    material: 'metal',
    restitution: 0.48,
    friction: 0.6,
  },
];
