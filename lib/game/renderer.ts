import {
  BatteryState,
  CHARGING_SOCKET,
  GamePhase,
  LEFT_CLIFF_Y,
  LIGHTHOUSE_CENTER_X,
  MAX_PULL_DISTANCE,
  Particle,
  SEA_LEVEL_Y,
  SLINGSHOT_ANCHOR,
  TrajectoryPoint,
  Vec2,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

export interface RenderState {
  phase: GamePhase;
  battery: BatteryState;
  pullPos: Vec2;
  isAiming: boolean;
  trajectory: TrajectoryPoint[];
  particles: Particle[];
  elapsedTime: number;
  restorationTime: number;
  shakeTrauma: number;
  reducedMotion: boolean;
  darkCloudsImg?: CanvasImageSource | null;
  litCloudsImg?: CanvasImageSource | null;
  labels?: { socket: string; charged: string; pullBack: string };
}

const LANTERN_Y = 166;

// Deterministic mist motes that catch light only inside the sweeping Fresnel beam
const MIST_MOTES = [
  { x: 140, y: 120, speed: 12, phase: 0.4, r: 1.5 },
  { x: 240, y: 175, speed: 9, phase: 1.2, r: 1.8 },
  { x: 330, y: 142, speed: 14, phase: 2.1, r: 1.3 },
  { x: 410, y: 205, speed: 10, phase: 0.9, r: 1.9 },
  { x: 495, y: 158, speed: 13, phase: 3.0, r: 1.4 },
  { x: 560, y: 124, speed: 11, phase: 1.7, r: 1.6 },
  { x: 635, y: 192, speed: 8, phase: 4.1, r: 2.0 },
  { x: 705, y: 148, speed: 15, phase: 2.6, r: 1.3 },
  { x: 765, y: 184, speed: 10, phase: 0.2, r: 1.7 },
  { x: 825, y: 162, speed: 12, phase: 3.8, r: 1.5 },
  { x: 878, y: 176, speed: 9, phase: 1.5, r: 1.6 },
  { x: 1065, y: 148, speed: 11, phase: 2.9, r: 1.4 },
  { x: 1125, y: 174, speed: 13, phase: 0.7, r: 1.5 },
  { x: 380, y: 108, speed: 16, phase: 4.9, r: 1.2 },
  { x: 605, y: 112, speed: 14, phase: 5.4, r: 1.4 },
  { x: 790, y: 126, speed: 12, phase: 2.2, r: 1.3 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function isSurfaceReady(src?: CanvasImageSource | null): src is CanvasImageSource {
  if (!src) return false;
  if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) {
    return src.complete && src.naturalWidth > 0;
  }
  return true;
}

/**
 * Draws a real photographic cloud plate seamlessly across the sky using
 * alternating horizontal mirror tiles ([Normal][Flipped]) so continuous scrolling
 * never reveals a vertical tile seam.
 */
function drawMirroredCloudLayer(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  scrollX: number,
  y: number,
  drawHeight: number,
  alpha: number,
  flipVertical = false
) {
  if (alpha <= 0.01) return;

  const tileW = WORLD_WIDTH;
  const cycleW = tileW * 2;
  const wrapped = ((scrollX % cycleW) + cycleW) % cycleW;
  const startX = -wrapped;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_WIDTH, SEA_LEVEL_Y + 8);
  ctx.clip();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  for (let i = 0; i < 3; i++) {
    const x = startX + i * tileW;
    if (x + tileW < -2 || x > WORLD_WIDTH + 2) continue;

    const flipH = i % 2 === 1;
    ctx.save();
    ctx.translate(flipH ? x + tileW : x, flipVertical ? y + drawHeight : y);
    ctx.scale(flipH ? -1 : 1, flipVertical ? -1 : 1);
    ctx.drawImage(img, 0, 0, tileW + 1, drawHeight);
    ctx.restore();
  }

  ctx.restore();
}

let cachedWarmGlowSprite: HTMLCanvasElement | null = null;

function getWarmGlowSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedWarmGlowSprite) return cachedWarmGlowSprite;

  const size = 256;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const half = size / 2;
  const grad = octx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(255, 253, 240, 1)');
  grad.addColorStop(0.18, 'rgba(255, 236, 184, 0.68)');
  grad.addColorStop(0.45, 'rgba(255, 210, 134, 0.28)');
  grad.addColorStop(0.75, 'rgba(235, 184, 118, 0.08)');
  grad.addColorStop(1, 'rgba(235, 184, 118, 0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);

  cachedWarmGlowSprite = off;
  return off;
}

function drawWarmGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number
) {
  if (alpha <= 0.01 || radius <= 1) return;
  const sprite = getWarmGlowSprite();
  if (!sprite) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

function drawSkyAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  time: number,
  illumination: number,
  restorationTime: number,
  reducedMotion: boolean,
  darkCloudsImg?: CanvasImageSource | null,
  litCloudsImg?: CanvasImageSource | null
) {
  const cloudT = reducedMotion ? 0 : time;

  // Base deep nocturnal sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, SEA_LEVEL_Y);
  const rTop = Math.round(lerp(14, 18, illumination));
  const gTop = Math.round(lerp(7, 16, illumination));
  const bTop = Math.round(lerp(10, 24, illumination));

  const rMid = Math.round(lerp(27, 42, illumination));
  const gMid = Math.round(lerp(11, 34, illumination));
  const bMid = Math.round(lerp(16, 40, illumination));

  const rBot = Math.round(lerp(42, 74, illumination));
  const gBot = Math.round(lerp(16, 56, illumination));
  const bBot = Math.round(lerp(22, 54, illumination));

  skyGrad.addColorStop(0, `rgb(${rTop},${gTop},${bTop})`);
  skyGrad.addColorStop(0.55, `rgb(${rMid},${gMid},${bMid})`);
  skyGrad.addColorStop(1, `rgb(${rBot},${gBot},${bBot})`);

  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle distant stars peeking through high sky gaps once illuminated
  if (illumination > 0.15) {
    ctx.fillStyle = `rgba(241, 230, 214, ${(illumination * 0.48).toFixed(3)})`;
    const stars = [
      [112, 34],
      [256, 54],
      [398, 28],
      [548, 44],
      [690, 24],
      [818, 48],
      [1084, 32],
      [1152, 56],
    ];
    for (const [sx, sy] of stars) {
      ctx.beginPath();
      ctx.arc(sx, sy, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Real photographic storm clouds drifting continuously across the night sky
  const darkReady = isSurfaceReady(darkCloudsImg);
  const litReady = isSurfaceReady(litCloudsImg);

  if (darkReady && illumination < 0.96) {
    drawMirroredCloudLayer(
      ctx,
      darkCloudsImg,
      cloudT * 14,
      -20,
      SEA_LEVEL_Y + 40,
      lerp(0.78, 0, illumination),
      false
    );
    if (illumination < 0.7) {
      drawMirroredCloudLayer(
        ctx,
        darkCloudsImg,
        -cloudT * 9 + 420,
        -60,
        SEA_LEVEL_Y * 0.85,
        lerp(0.3, 0, illumination / 0.7),
        true
      );
    }
  }

  if (litReady && illumination > 0.01) {
    drawMirroredCloudLayer(
      ctx,
      litCloudsImg,
      cloudT * 24,
      -18,
      SEA_LEVEL_Y + 34,
      Math.min(0.95, illumination * 0.95),
      false
    );
    drawMirroredCloudLayer(
      ctx,
      litCloudsImg,
      -cloudT * 15 + 680,
      -55,
      SEA_LEVEL_Y * 0.78,
      illumination * 0.26,
      true
    );
  }

  // Subtle haunted crimson horizon glow behind lighthouse before restoration
  if (illumination < 0.85) {
    const horizonGlow = ctx.createRadialGradient(
      LIGHTHOUSE_CENTER_X - 40,
      260,
      24,
      LIGHTHOUSE_CENTER_X - 40,
      260,
      420
    );
    horizonGlow.addColorStop(
      0,
      `rgba(255, 92, 97, ${lerp(0.18, 0, illumination / 0.85).toFixed(3)})`
    );
    horizonGlow.addColorStop(
      0.55,
      `rgba(48, 16, 20, ${lerp(0.24, 0, illumination / 0.85).toFixed(3)})`
    );
    horizonGlow.addColorStop(1, 'rgba(18, 9, 12, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, WORLD_WIDTH, SEA_LEVEL_Y);
  }

  // Atmospheric sea-horizon mist blend so photographic clouds melt seamlessly into the ocean line
  const mistGrad = ctx.createLinearGradient(0, SEA_LEVEL_Y - 125, 0, SEA_LEVEL_Y + 6);
  mistGrad.addColorStop(0, 'rgba(18, 9, 12, 0)');
  mistGrad.addColorStop(
    0.65,
    illumination > 0.25
      ? `rgba(42, 28, 30, ${(0.42 + illumination * 0.14).toFixed(3)})`
      : 'rgba(24, 10, 14, 0.56)'
  );
  mistGrad.addColorStop(1, illumination > 0.25 ? 'rgba(30, 20, 24, 0.85)' : 'rgba(18, 8, 12, 0.88)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, SEA_LEVEL_Y - 125, WORLD_WIDTH, 131);

  // Warm ambient sky scattering around the lit lantern & dynamic searchlight cloud scatter (fast sprite blit)
  if (illumination > 0.01) {
    drawWarmGlow(ctx, LIGHTHOUSE_CENTER_X, LANTERN_Y, 360, 0.36 * illumination);

    const beamStrength = Math.max(0, Math.min(1, (restorationTime - 1.75) / 1.1));
    if (beamStrength > 0.02) {
      const sweepPhase = reducedMotion ? 0.52 : (restorationTime - 1.75) * 0.68;
      const sweepCos = Math.cos(sweepPhase);
      const patchX = LIGHTHOUSE_CENTER_X - 310 - sweepCos * 190;
      const patchY = 152 + Math.sin(sweepPhase * 0.7) * 28;
      const cloudLitAlpha = beamStrength * Math.max(0.28, (sweepCos + 1) * 0.5) * 0.26;
      drawWarmGlow(ctx, patchX, patchY, 240, cloudLitAlpha);
    }
  }
}

/**
 * Draws a physically-inspired, soft-feathered volumetric Fresnel light cone
 * using 3 Gaussian-weighted angular layers so edges dissolve organically into night mist.
 */
function drawSoftVolumetricCone(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  angle: number,
  length: number,
  intensity: number
) {
  if (intensity <= 0.01 || length <= 20) return;

  const layers = [
    // Wide outer atmospheric mist scatter
    { spread: 0.22, lenScale: 1.02, startAlpha: 0.13, midAlpha: 0.055, tint: '250, 230, 188' },
    // Mid golden volumetric beam shaft
    { spread: 0.105, lenScale: 0.96, startAlpha: 0.27, midAlpha: 0.105, tint: '255, 242, 206' },
    // Brilliant incandescent optical core near Fresnel bullseye
    { spread: 0.036, lenScale: 0.7, startAlpha: 0.44, midAlpha: 0.15, tint: '255, 253, 242' },
  ];

  for (const layer of layers) {
    const l = length * layer.lenScale;
    const endX = originX + Math.cos(angle) * l;
    const endY = originY + Math.sin(angle) * l;

    const grad = ctx.createLinearGradient(originX, originY, endX, endY);
    grad.addColorStop(0, `rgba(${layer.tint}, ${(layer.startAlpha * intensity).toFixed(3)})`);
    grad.addColorStop(0.3, `rgba(${layer.tint}, ${(layer.midAlpha * intensity).toFixed(3)})`);
    grad.addColorStop(0.7, `rgba(${layer.tint}, ${(layer.midAlpha * 0.25 * intensity).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${layer.tint}, 0)`);

    const perpX = -Math.sin(angle) * 9;
    const perpY = Math.cos(angle) * 9;

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX + perpX, originY + perpY);
    ctx.lineTo(
      originX + Math.cos(angle + layer.spread) * l,
      originY + Math.sin(angle + layer.spread) * l
    );
    ctx.lineTo(
      originX + Math.cos(angle - layer.spread) * l,
      originY + Math.sin(angle - layer.spread) * l
    );
    ctx.lineTo(originX - perpX, originY - perpY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawLighthouseBeam(
  ctx: CanvasRenderingContext2D,
  time: number,
  restorationTime: number,
  reducedMotion: boolean
) {
  // Beam emerges smoothly around 1.72s into restoration
  const beamStrength = Math.max(0, Math.min(1, (restorationTime - 1.72) / 1.15));
  if (beamStrength <= 0.01) return;

  const originX = LIGHTHOUSE_CENTER_X;
  const originY = LANTERN_Y;
  const sweepPhase = reducedMotion ? 0.45 : (restorationTime - 1.72) * 0.68;

  // Rotating dual-opposing Fresnel lens projection
  const sweepCos = Math.cos(sweepPhase);
  const leftBeamIntensity = Math.max(0.36, 0.55 + sweepCos * 0.45) * beamStrength;
  const rightBeamIntensity = Math.max(0.24, 0.52 - sweepCos * 0.36) * beamStrength;

  // Subtle upward/downward optical tilt as the Fresnel lens rotates around the coast
  const leftAngle = Math.PI + 0.045 + Math.sin(sweepPhase * 0.72) * 0.095;
  const rightAngle = -0.055 - Math.sin(sweepPhase * 0.72) * 0.085;
  const leftLength = 860 + sweepCos * 140;
  const rightLength = 340 - sweepCos * 40;

  ctx.save();

  // Primary sweeping beam cutting across the dark storm sky & ocean
  drawSoftVolumetricCone(ctx, originX, originY, leftAngle, leftLength, leftBeamIntensity);

  // Opposing secondary Fresnel beam sweeping out to the right
  drawSoftVolumetricCone(ctx, originX, originY, rightAngle, rightLength, rightBeamIntensity);

  // Subtle atmospheric sea-mist motes catching golden light strictly inside the beam cones
  for (const mote of MIST_MOTES) {
    const mx = ((mote.x + (reducedMotion ? 0 : time * mote.speed)) % WORLD_WIDTH + WORLD_WIDTH) % WORLD_WIDTH;
    const my = mote.y + Math.sin((reducedMotion ? 0 : time * 0.9) + mote.phase) * 8;
    const dx = mx - originX;
    const dy = my - originY;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > leftLength) continue;

    const ang = Math.atan2(dy, dx);
    const diffLeft = Math.abs(Math.atan2(Math.sin(ang - leftAngle), Math.cos(ang - leftAngle)));
    const diffRight = Math.abs(Math.atan2(Math.sin(ang - rightAngle), Math.cos(ang - rightAngle)));

    let moteGlow = 0;
    if (diffLeft < 0.16) {
      moteGlow = (1 - diffLeft / 0.16) * (1 - dist / leftLength) * leftBeamIntensity;
    } else if (diffRight < 0.15 && dist < rightLength) {
      moteGlow = (1 - diffRight / 0.15) * (1 - dist / rightLength) * rightBeamIntensity;
    }

    if (moteGlow > 0.05) {
      ctx.fillStyle = `rgba(255, 246, 218, ${(moteGlow * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawOcean(
  ctx: CanvasRenderingContext2D,
  time: number,
  illumination: number,
  restorationTime: number,
  reducedMotion: boolean
) {
  const waveT = reducedMotion ? 0 : time;

  // Deep water body
  const waterGrad = ctx.createLinearGradient(0, SEA_LEVEL_Y, 0, WORLD_HEIGHT);
  waterGrad.addColorStop(0, illumination > 0.2 ? '#211920' : '#16090D');
  waterGrad.addColorStop(0.5, illumination > 0.2 ? '#140F14' : '#100609');
  waterGrad.addColorStop(1, '#090406');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, SEA_LEVEL_Y, WORLD_WIDTH, WORLD_HEIGHT - SEA_LEVEL_Y);

  // Realistic broken-water specular reflection dancing beneath the lit lighthouse & beam
  if (illumination > 0.05) {
    const sweepPhase = reducedMotion ? 0.45 : Math.max(0, restorationTime - 1.72) * 0.68;
    const sweepShift = Math.cos(sweepPhase) * 140;

    // Soft warm glow pool on water surface (fast clipped sprite blit)
    const poolX = 690 - sweepShift * 0.65;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, SEA_LEVEL_Y, WORLD_WIDTH, WORLD_HEIGHT - SEA_LEVEL_Y);
    ctx.clip();
    drawWarmGlow(ctx, poolX, SEA_LEVEL_Y + 20, 260, 0.26 * illumination);
    ctx.restore();

    // Individual shimmering wave-crest golden highlights across the sea
    for (let i = 0; i < 14; i++) {
      const row = i % 6;
      const wy = SEA_LEVEL_Y + 8 + row * 12 + (i > 6 ? 5 : 0);
      const waveOffset = Math.sin(waveT * (1.4 + row * 0.25) + i * 1.9) * 32;
      const wx = 420 + (i * 41) % 440 - sweepShift * 0.35 + waveOffset;
      const ww = Math.max(22, 115 - row * 12 + Math.sin(waveT * 2.1 + i) * 18);
      const alpha = (0.14 + (1 - row / 6) * 0.24) * illumination;

      ctx.fillStyle = `rgba(255, 240, 198, ${alpha.toFixed(3)})`;
      ctx.fillRect(wx, wy, ww, row < 2 ? 1.8 : 1.3);
    }
  } else {
    // Faint brooding crimson shimmer on dark stormy swells before charging
    ctx.fillStyle = 'rgba(255, 92, 97, 0.08)';
    for (let i = 0; i < 6; i++) {
      const wy = SEA_LEVEL_Y + 12 + i * 12;
      const wx = 440 + Math.sin(waveT * 1.1 + i * 1.7) * 35 + i * 48;
      const ww = 150 - i * 14;
      ctx.fillRect(wx, wy, ww, 1.4);
    }
  }

  // Rolling dark ocean wave crests (2 layered swells)
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    const baseY = SEA_LEVEL_Y + layer * 18;
    ctx.moveTo(0, WORLD_HEIGHT);
    for (let x = 0; x <= WORLD_WIDTH; x += 24) {
      const y =
        baseY +
        Math.sin(x * 0.014 + waveT * (1.3 + layer * 0.45) + layer * 2.1) * (4.5 - layer * 1.2) +
        Math.cos(x * 0.006 - waveT * 0.8) * 2.2;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
    ctx.closePath();
    ctx.fillStyle = layer === 0 ? 'rgba(20, 10, 14, 0.72)' : 'rgba(11, 5, 8, 0.88)';
    ctx.fill();

    // Fine sea-foam crest catching lantern light
    ctx.strokeStyle =
      illumination > 0.25
        ? `rgba(255, 238, 204, ${(0.18 + illumination * 0.16).toFixed(2)})`
        : 'rgba(241, 230, 214, 0.11)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += 24) {
      const y =
        baseY +
        Math.sin(x * 0.014 + waveT * (1.3 + layer * 0.45) + layer * 2.1) * (4.5 - layer * 1.2) +
        Math.cos(x * 0.006 - waveT * 0.8) * 2.2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawTerrain(ctx: CanvasRenderingContext2D, illumination: number) {
  const rockLight = illumination > 0.25 ? '#4C3334' : '#2E1419';
  const rockMid = illumination > 0.25 ? '#311E22' : '#220E13';
  const rockDark = '#15080B';
  const rimColor =
    illumination > 0.25
      ? `rgba(255, 234, 192, ${(0.22 + illumination * 0.24).toFixed(3)})`
      : 'rgba(255, 92, 97, 0.22)';

  // Left headland cliff (slingshot platform)
  ctx.fillStyle = rockDark;
  ctx.beginPath();
  ctx.moveTo(0, LEFT_CLIFF_Y);
  ctx.lineTo(295, LEFT_CLIFF_Y);
  ctx.lineTo(318, 514);
  ctx.lineTo(348, 558);
  ctx.lineTo(366, WORLD_HEIGHT);
  ctx.lineTo(0, WORLD_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Faceted basalt cliff highlight facing the beacon
  ctx.fillStyle = rockLight;
  ctx.beginPath();
  ctx.moveTo(0, LEFT_CLIFF_Y);
  ctx.lineTo(295, LEFT_CLIFF_Y);
  ctx.lineTo(286, 518);
  ctx.lineTo(130, 526);
  ctx.lineTo(0, 515);
  ctx.closePath();
  ctx.fill();

  // Secondary rocky cliff shelf shadow
  ctx.fillStyle = rockMid;
  ctx.beginPath();
  ctx.moveTo(286, 518);
  ctx.lineTo(295, LEFT_CLIFF_Y);
  ctx.lineTo(318, 514);
  ctx.lineTo(334, 548);
  ctx.lineTo(260, 560);
  ctx.closePath();
  ctx.fill();

  // Top rim edge catching beacon/storm light
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, LEFT_CLIFF_Y);
  ctx.lineTo(295, LEFT_CLIFF_Y);
  ctx.lineTo(318, 514);
  ctx.stroke();

  // Small weathered timber pier bollards on left edge for coastal scale
  ctx.fillStyle = '#251015';
  ctx.fillRect(62, LEFT_CLIFF_Y - 18, 9, 18);
  ctx.fillRect(92, LEFT_CLIFF_Y - 14, 8, 14);
  ctx.strokeStyle = 'rgba(241, 230, 214, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(66, LEFT_CLIFF_Y - 11);
  ctx.quadraticCurveTo(80, LEFT_CLIFF_Y - 5, 96, LEFT_CLIFF_Y - 9);
  ctx.stroke();

  // Right rocky island foundation
  ctx.fillStyle = rockDark;
  ctx.beginPath();
  ctx.moveTo(765, WORLD_HEIGHT);
  ctx.lineTo(786, 530);
  ctx.lineTo(808, 494);
  ctx.lineTo(848, 456);
  ctx.lineTo(1108, 456);
  ctx.lineTo(1148, 492);
  ctx.lineTo(1188, 538);
  ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Upper rocky island terrace facets
  ctx.fillStyle = rockLight;
  ctx.beginPath();
  ctx.moveTo(848, 456);
  ctx.lineTo(1108, 456);
  ctx.lineTo(1090, 488);
  ctx.lineTo(950, 496);
  ctx.lineTo(824, 490);
  ctx.closePath();
  ctx.fill();

  // Warm ambient bounce on rocky island directly beneath lit tower windows
  if (illumination > 0.1) {
    const islandGlow = ctx.createRadialGradient(
      LIGHTHOUSE_CENTER_X,
      456,
      10,
      LIGHTHOUSE_CENTER_X,
      462,
      150
    );
    islandGlow.addColorStop(0, `rgba(255, 222, 160, ${(0.2 * illumination).toFixed(3)})`);
    islandGlow.addColorStop(1, 'rgba(255, 222, 160, 0)');
    ctx.fillStyle = islandGlow;
    ctx.fillRect(800, 445, 360, 80);
  }

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(808, 494);
  ctx.lineTo(848, 456);
  ctx.lineTo(1108, 456);
  ctx.lineTo(1148, 492);
  ctx.stroke();
}

function drawLighthouse(
  ctx: CanvasRenderingContext2D,
  time: number,
  phase: GamePhase,
  restorationTime: number,
  illumination: number,
  reducedMotion: boolean,
  labels?: RenderState['labels']
) {
  const cx = LIGHTHOUSE_CENTER_X;
  const isPowered = phase === 'locking' || phase === 'restoring' || phase === 'restored';

  // Sequential realistic incandescent warm-up timings (bottom -> middle -> top -> Fresnel lantern)
  const win1Lit = Math.max(0, Math.min(1, (restorationTime - 0.68) / 0.45));
  const win2Lit = Math.max(0, Math.min(1, (restorationTime - 1.1) / 0.45));
  const win3Lit = Math.max(0, Math.min(1, (restorationTime - 1.48) / 0.45));
  const lanternLit = Math.max(0, Math.min(1, (restorationTime - 1.72) / 0.72));

  // === 1. DRESSED GRANITE STONE PLINTH FOUNDATION ===
  const plinthGrad = ctx.createLinearGradient(cx - 64, 408, cx + 64, 408);
  plinthGrad.addColorStop(0, illumination > 0.2 ? '#4C3334' : '#2E1419');
  plinthGrad.addColorStop(0.55, illumination > 0.2 ? '#362124' : '#220E13');
  plinthGrad.addColorStop(1, '#16090C');
  ctx.fillStyle = plinthGrad;
  ctx.fillRect(cx - 63, 408, 126, 48);

  // Subtle horizontal stone ashlar courses on plinth
  ctx.strokeStyle = 'rgba(18, 8, 11, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 63, 424);
  ctx.lineTo(cx + 63, 424);
  ctx.moveTo(cx - 63, 440);
  ctx.lineTo(cx + 63, 440);
  ctx.stroke();

  ctx.strokeStyle =
    illumination > 0.2 ? 'rgba(255, 236, 200, 0.26)' : 'rgba(241, 230, 214, 0.16)';
  ctx.strokeRect(cx - 63, 408, 126, 48);

  // Arched recessed stone keeper's door with subtle warm interior threshold glow when lit
  ctx.fillStyle = '#0F0608';
  ctx.beginPath();
  ctx.moveTo(cx - 13, 456);
  ctx.lineTo(cx - 13, 430);
  ctx.arc(cx, 430, 13, Math.PI, 0);
  ctx.lineTo(cx + 13, 456);
  ctx.closePath();
  ctx.fill();

  if (win1Lit > 0.1) {
    // Warm golden light spilling from small fanlight transom pane above keeper's door
    ctx.fillStyle = `rgba(255, 216, 138, ${(win1Lit * 0.78).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, 430, 9.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(241, 230, 214, 0.24)';
  ctx.stroke();

  // === 2. TAPERED CYLINDRICAL MASONRY TOWER ===
  const towerGrad = ctx.createLinearGradient(cx - 52, 215, cx + 52, 215);
  if (illumination > 0.15) {
    towerGrad.addColorStop(0, '#6B5450');
    towerGrad.addColorStop(0.24, '#8A736A');
    towerGrad.addColorStop(0.55, '#543D3E');
    towerGrad.addColorStop(0.84, '#2A181C');
    towerGrad.addColorStop(1, '#190C10');
  } else {
    towerGrad.addColorStop(0, '#3D1E24');
    towerGrad.addColorStop(0.25, '#4A262D');
    towerGrad.addColorStop(0.58, '#2D1419');
    towerGrad.addColorStop(1, '#16090C');
  }

  ctx.fillStyle = towerGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 52, 408);
  ctx.lineTo(cx - 41, 215);
  ctx.lineTo(cx + 41, 215);
  ctx.lineTo(cx + 52, 408);
  ctx.closePath();
  ctx.fill();

  // Clipped cylindrical maritime daymark stripes, masonry courses & warm lantern downwash
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 52, 408);
  ctx.lineTo(cx - 41, 215);
  ctx.lineTo(cx + 41, 215);
  ctx.lineTo(cx + 52, 408);
  ctx.closePath();
  ctx.clip();

  // Vintage coastal crimson-oxide & weathered bone horizontal daymark bands
  const bandShade = ctx.createLinearGradient(cx - 52, 0, cx + 52, 0);
  bandShade.addColorStop(0, illumination > 0.2 ? 'rgba(245, 232, 214, 0.22)' : 'rgba(241, 230, 214, 0.08)');
  bandShade.addColorStop(0.3, illumination > 0.2 ? 'rgba(255, 242, 220, 0.28)' : 'rgba(241, 230, 214, 0.1)');
  bandShade.addColorStop(0.75, 'rgba(20, 9, 12, 0.12)');
  bandShade.addColorStop(1, 'rgba(12, 5, 7, 0.35)');
  ctx.fillStyle = bandShade;
  ctx.fillRect(cx - 60, 244, 120, 38);
  ctx.fillRect(cx - 60, 322, 120, 42);

  // Subtle horizontal masonry mortar lines along the stone cylinder
  ctx.strokeStyle = 'rgba(14, 6, 9, 0.28)';
  ctx.lineWidth = 1;
  for (let my = 228; my < 406; my += 16) {
    ctx.beginPath();
    ctx.moveTo(cx - 55, my);
    ctx.lineTo(cx + 55, my);
    ctx.stroke();
  }

  // Warm golden spill washing downward from the lit lantern gallery onto the upper stonework
  if (lanternLit > 0.02) {
    const downwash = ctx.createLinearGradient(cx, 215, cx, 325);
    downwash.addColorStop(0, `rgba(255, 224, 152, ${(0.34 * lanternLit).toFixed(3)})`);
    downwash.addColorStop(0.5, `rgba(255, 208, 130, ${(0.12 * lanternLit).toFixed(3)})`);
    downwash.addColorStop(1, 'rgba(255, 208, 130, 0)');
    ctx.fillStyle = downwash;
    ctx.fillRect(cx - 55, 215, 110, 115);
  }

  ctx.restore();

  // Crisp silhouette rim outline on tower
  ctx.strokeStyle =
    illumination > 0.2 ? 'rgba(255, 236, 204, 0.34)' : 'rgba(241, 230, 214, 0.22)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(cx - 52, 408);
  ctx.lineTo(cx - 41, 215);
  ctx.lineTo(cx + 41, 215);
  ctx.lineTo(cx + 52, 408);
  ctx.stroke();

  // Exterior copper power conduit linking socket -> tower -> lantern
  ctx.strokeStyle = isPowered ? 'rgba(157, 255, 122, 0.55)' : 'rgba(184, 165, 160, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(CHARGING_SOCKET.x, CHARGING_SOCKET.y + 18);
  ctx.lineTo(CHARGING_SOCKET.x, 215);
  ctx.lineTo(cx - 44, 385);
  ctx.stroke();

  // Electrical surge travelling along conduit during power-on
  if (isPowered && restorationTime > 0.12 && restorationTime < 2.2) {
    const pulseT = Math.min(1, (restorationTime - 0.12) / 1.15);
    const pulseY = lerp(CHARGING_SOCKET.y + 16, 392, pulseT);
    const pulseX = lerp(CHARGING_SOCKET.x, cx - 44, pulseT);

    const pulseGrad = ctx.createRadialGradient(pulseX, pulseY, 2, pulseX, pulseY, 26);
    pulseGrad.addColorStop(0, 'rgba(157, 255, 122, 0.96)');
    pulseGrad.addColorStop(0.42, 'rgba(157, 255, 122, 0.38)');
    pulseGrad.addColorStop(1, 'rgba(157, 255, 122, 0)');
    ctx.fillStyle = pulseGrad;
    ctx.beginPath();
    ctx.arc(pulseX, pulseY, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // === 3. THREE ARCHED KEEPER WINDOWS WITH WARM TUNGSTEN GLOW & STONE SPILL ===
  const windows = [
    { y: 364, lit: win1Lit },
    { y: 306, lit: win2Lit },
    { y: 248, lit: win3Lit },
  ];

  for (const win of windows) {
    // Wide soft warm tungsten light spill across surrounding masonry
    if (win.lit > 0.02) {
      drawWarmGlow(ctx, cx, win.y + 2, 54, 0.58 * win.lit);
    }

    // Recessed dark stone jambs
    ctx.fillStyle = '#12080B';
    ctx.beginPath();
    ctx.moveTo(cx - 10, win.y + 13);
    ctx.lineTo(cx - 10, win.y - 4);
    ctx.arc(cx, win.y - 4, 10, Math.PI, 0);
    ctx.lineTo(cx + 10, win.y + 13);
    ctx.closePath();
    ctx.fill();

    // Glowing warm incandescent pane interior
    ctx.fillStyle =
      win.lit > 0.02
        ? `rgba(255, 224, 154, ${(0.25 + win.lit * 0.75).toFixed(3)})`
        : '#15090D';
    ctx.beginPath();
    ctx.moveTo(cx - 8, win.y + 12);
    ctx.lineTo(cx - 8, win.y - 4);
    ctx.arc(cx, win.y - 4, 8, Math.PI, 0);
    ctx.lineTo(cx + 8, win.y + 12);
    ctx.closePath();
    ctx.fill();

    if (win.lit > 0.2) {
      ctx.fillStyle = `rgba(255, 252, 232, ${(0.85 * win.lit).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx, win.y + 1, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine iron window mullions
    ctx.strokeStyle = 'rgba(20, 9, 12, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx, win.y - 12);
    ctx.lineTo(cx, win.y + 12);
    ctx.moveTo(cx - 8, win.y + 1);
    ctx.lineTo(cx + 8, win.y + 1);
    ctx.stroke();

    // Protruding stone sill ledge catching downward warm light
    ctx.fillStyle = win.lit > 0.2 ? '#9E7858' : '#351A20';
    ctx.fillRect(cx - 12, win.y + 12, 24, 3);
  }

  // === 4. GALLERY CORNICE, IRON CORBELS & BALUSTRADE ===
  ctx.fillStyle = '#200E13';
  for (let bx = cx - 44; bx <= cx + 44; bx += 14) {
    ctx.beginPath();
    ctx.moveTo(bx - 3, 215);
    ctx.lineTo(bx + 3, 215);
    ctx.lineTo(bx + 1, 224);
    ctx.lineTo(bx - 1, 224);
    ctx.closePath();
    ctx.fill();
  }

  const deckGrad = ctx.createLinearGradient(cx - 59, 202, cx + 59, 202);
  deckGrad.addColorStop(0, illumination > 0.2 ? '#4D3334' : '#2E141A');
  deckGrad.addColorStop(0.5, illumination > 0.2 ? '#3B2528' : '#251015');
  deckGrad.addColorStop(1, '#180A0D');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(cx - 59, 202, 118, 13);
  ctx.strokeStyle =
    lanternLit > 0.2 ? 'rgba(255, 232, 184, 0.45)' : 'rgba(241, 230, 214, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - 59, 202, 118, 13);

  ctx.strokeStyle =
    lanternLit > 0.2 ? 'rgba(255, 228, 178, 0.42)' : 'rgba(241, 230, 214, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx + 22, 188);
  ctx.lineTo(cx + 57, 188);
  ctx.moveTo(cx + 22, 195);
  ctx.lineTo(cx + 57, 195);
  for (let rx = cx + 25; rx <= cx + 56; rx += 8) {
    ctx.moveTo(rx, 188);
    ctx.lineTo(rx, 202);
  }
  ctx.stroke();

  // === 5. GLASS LANTERN ROOM & ROTATING CATADIOPTRIC FRESNEL LENS ===
  ctx.fillStyle =
    lanternLit > 0.02
      ? `rgba(255, 232, 176, ${(0.22 + lanternLit * 0.74).toFixed(3)})`
      : 'rgba(20, 11, 15, 0.88)';
  ctx.fillRect(cx - 32, 136, 64, 66);

  if (lanternLit <= 0.1) {
    ctx.fillStyle = 'rgba(241, 230, 214, 0.07)';
    ctx.beginPath();
    ctx.moveTo(cx - 26, 138);
    ctx.lineTo(cx - 12, 138);
    ctx.lineTo(cx - 26, 178);
    ctx.closePath();
    ctx.fill();
  }

  // Sculpted Fresnel brass & crystal drum silhouette inside the lantern room
  ctx.fillStyle = lanternLit > 0.15 ? 'rgba(255, 246, 216, 0.88)' : 'rgba(62, 42, 46, 0.65)';
  ctx.beginPath();
  ctx.roundRect(cx - 18, 146, 36, 44, 6);
  ctx.fill();

  ctx.strokeStyle =
    lanternLit > 0.15 ? 'rgba(210, 152, 74, 0.55)' : 'rgba(241, 230, 214, 0.16)';
  ctx.lineWidth = 1;
  for (let py = 152; py <= 184; py += 5.5) {
    ctx.beginPath();
    ctx.moveTo(cx - 17, py);
    ctx.lineTo(cx + 17, py);
    ctx.stroke();
  }

  // Animated rotating Fresnel bullseye highlight sweeping across the lens glass
  if (lanternLit > 0.02) {
    const sweepPhase = reducedMotion ? 0.45 : Math.max(0, restorationTime - 1.72) * 0.68;
    const facingViewer = Math.abs(Math.sin(sweepPhase));
    const prismOffset = Math.cos(sweepPhase) * 12;

    // Multi-layered exponential atmospheric corona halo & bullseye mantle (fast cached sprites)
    drawWarmGlow(ctx, cx, LANTERN_Y, 148, 0.96 * lanternLit);
    drawWarmGlow(ctx, cx + prismOffset * 0.35, LANTERN_Y, 32, lanternLit);

    // Subtle cinematic horizontal optical lens flare streak (swells gently on bullseye pass)
    const flareHalfW = 74 + facingViewer * 58;
    const flareAlpha = lanternLit * (0.28 + facingViewer * 0.36);
    const flareGrad = ctx.createLinearGradient(
      cx - flareHalfW,
      LANTERN_Y,
      cx + flareHalfW,
      LANTERN_Y
    );
    flareGrad.addColorStop(0, 'rgba(255, 248, 220, 0)');
    flareGrad.addColorStop(0.35, `rgba(255, 242, 200, ${(flareAlpha * 0.45).toFixed(3)})`);
    flareGrad.addColorStop(0.5, `rgba(255, 254, 245, ${flareAlpha.toFixed(3)})`);
    flareGrad.addColorStop(0.65, `rgba(255, 242, 200, ${(flareAlpha * 0.45).toFixed(3)})`);
    flareGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = flareGrad;
    ctx.beginPath();
    ctx.ellipse(cx, LANTERN_Y, flareHalfW, 3.2 + facingViewer * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lantern vertical & diagonal iron storm glazing astragals
  ctx.strokeStyle =
    lanternLit > 0.25 ? 'rgba(42, 20, 18, 0.72)' : 'rgba(241, 230, 214, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 32, 136, 64, 66);
  ctx.beginPath();
  ctx.moveTo(cx - 12, 136);
  ctx.lineTo(cx - 12, 202);
  ctx.moveTo(cx + 12, 136);
  ctx.lineTo(cx + 12, 202);
  ctx.moveTo(cx - 32, 169);
  ctx.lineTo(cx + 32, 169);
  ctx.stroke();

  // === 6. DOMED COPPER CUPOLA ROOF, SPIRE & FINIAL ===
  const domeGrad = ctx.createLinearGradient(cx - 40, 114, cx + 40, 136);
  domeGrad.addColorStop(0, illumination > 0.2 ? '#4D3232' : '#31151B');
  domeGrad.addColorStop(0.5, illumination > 0.2 ? '#341F22' : '#241015');
  domeGrad.addColorStop(1, '#16090C');
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 40, 136);
  ctx.quadraticCurveTo(cx, 94, cx + 40, 136);
  ctx.closePath();
  ctx.fill();

  // Warm lantern bounce along cupola eaves
  ctx.strokeStyle =
    lanternLit > 0.2 ? 'rgba(255, 232, 182, 0.55)' : 'rgba(241, 230, 214, 0.3)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Copper ventilator ball & lightning spire
  ctx.beginPath();
  ctx.moveTo(cx, 114);
  ctx.lineTo(cx, 86);
  ctx.stroke();
  ctx.fillStyle = isPowered ? '#9DFF7A' : '#FF5C61';
  ctx.beginPath();
  ctx.arc(cx, 85, 3, 0, Math.PI * 2);
  ctx.fill();

  // === 7. CHARGING SOCKET (prominent glowing power receptacle at upper gallery left) ===
  const sx = CHARGING_SOCKET.x;
  const sy = CHARGING_SOCKET.y;
  const pulse = 0.65 + 0.35 * Math.sin(time * 3.4);

  const socketHalo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 52);
  if (isPowered) {
    socketHalo.addColorStop(0, 'rgba(157, 255, 122, 0.45)');
    socketHalo.addColorStop(0.55, 'rgba(157, 255, 122, 0.14)');
    socketHalo.addColorStop(1, 'rgba(157, 255, 122, 0)');
  } else {
    socketHalo.addColorStop(0, `rgba(255, 92, 97, ${(0.36 * pulse).toFixed(3)})`);
    socketHalo.addColorStop(0.55, `rgba(255, 92, 97, ${(0.12 * pulse).toFixed(3)})`);
    socketHalo.addColorStop(1, 'rgba(255, 92, 97, 0)');
  }
  ctx.fillStyle = socketHalo;
  ctx.beginPath();
  ctx.arc(sx, sy, 52, 0, Math.PI * 2);
  ctx.fill();

  // Socket steel cradle housing
  ctx.fillStyle = '#1B0C10';
  ctx.strokeStyle = isPowered ? '#9DFF7A' : '#FF5C61';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(sx - 23, sy - 23, 46, 46, 6);
  ctx.fill();
  ctx.stroke();

  // Angled open copper funnel guides on left entry
  ctx.strokeStyle = isPowered ? '#9DFF7A' : 'rgba(241, 230, 214, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 22, sy - 20);
  ctx.lineTo(sx - 31, sy - 27);
  ctx.moveTo(sx - 22, sy + 20);
  ctx.lineTo(sx - 31, sy + 27);
  ctx.stroke();

  // Inner charging contacts / lightning indicator
  if (!isPowered) {
    ctx.strokeStyle = `rgba(255, 92, 97, ${(0.65 + 0.35 * pulse).toFixed(2)})`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy - 10);
    ctx.lineTo(sx - 5, sy + 1);
    ctx.lineTo(sx + 1, sy + 1);
    ctx.lineTo(sx - 2, sy + 10);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 92, 97, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - 35, sy);
    ctx.lineTo(sx - 54, sy);
    ctx.stroke();

    ctx.fillStyle = 'rgba(241, 230, 214, 0.88)';
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(labels?.socket ?? 'SOCKET', sx - 59, sy + 3);
  } else {
    ctx.strokeStyle = 'rgba(157, 255, 122, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - 35, sy);
    ctx.lineTo(sx - 54, sy);
    ctx.stroke();

    ctx.fillStyle = '#9DFF7A';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(labels?.charged ?? 'CHARGED', sx - 59, sy + 3);
  }
}

function drawSlingshotBack(
  ctx: CanvasRenderingContext2D,
  batteryPos: Vec2,
  isAttached: boolean
) {
  const ax = SLINGSHOT_ANCHOR.x;
  const ay = SLINGSHOT_ANCHOR.y;

  ctx.strokeStyle = '#472229';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, LEFT_CLIFF_Y);
  ctx.lineTo(ax, ay + 44);
  ctx.lineTo(ax + 21, ay - 8);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(241, 230, 214, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(ax + 2, ay + 40);
  ctx.lineTo(ax + 20, ay - 6);
  ctx.stroke();

  if (isAttached) {
    const stretch = Math.hypot(batteryPos.x - ax, batteryPos.y - ay) / MAX_PULL_DISTANCE;
    ctx.strokeStyle = stretch > 0.45 ? '#FF7B80' : '#C84F55';
    ctx.lineWidth = Math.max(2.8, 5.4 - stretch * 2.0);
    ctx.beginPath();
    ctx.moveTo(ax + 19, ay - 5);
    ctx.lineTo(batteryPos.x, batteryPos.y);
    ctx.stroke();
  }
}

function drawSlingshotFront(
  ctx: CanvasRenderingContext2D,
  batteryPos: Vec2,
  isAttached: boolean,
  phase: GamePhase,
  time: number,
  labels?: RenderState['labels']
) {
  const ax = SLINGSHOT_ANCHOR.x;
  const ay = SLINGSHOT_ANCHOR.y;

  if (isAttached) {
    const stretch = Math.hypot(batteryPos.x - ax, batteryPos.y - ay) / MAX_PULL_DISTANCE;
    ctx.strokeStyle = stretch > 0.45 ? '#FF5C61' : '#E55A60';
    ctx.lineWidth = Math.max(3.2, 6.0 - stretch * 2.1);
    ctx.beginPath();
    ctx.moveTo(ax - 20, ay - 4);
    ctx.lineTo(batteryPos.x, batteryPos.y);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(229, 90, 96, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax - 20, ay - 4);
    ctx.quadraticCurveTo(ax, ay + 24, ax + 19, ay - 5);
    ctx.stroke();
  }

  ctx.strokeStyle = '#623139';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, LEFT_CLIFF_Y + 2);
  ctx.lineTo(ax, ay + 44);
  ctx.lineTo(ax - 21, ay - 6);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(241, 230, 214, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(ax - 3, LEFT_CLIFF_Y - 4);
  ctx.lineTo(ax - 3, ay + 43);
  ctx.lineTo(ax - 22, ay - 5);
  ctx.stroke();

  ctx.fillStyle = '#2B1317';
  ctx.strokeStyle = 'rgba(241, 230, 214, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.fillRect(ax - 10, ay + 38, 20, 12);
  ctx.strokeRect(ax - 10, ay + 38, 20, 12);

  ctx.fillStyle = '#251015';
  ctx.strokeStyle = 'rgba(241, 230, 214, 0.2)';
  ctx.fillRect(ax - 24, LEFT_CLIFF_Y - 7, 48, 8);
  ctx.strokeRect(ax - 24, LEFT_CLIFF_Y - 7, 48, 8);

  if (phase === 'ready') {
    const ringPulse = 0.5 + 0.5 * Math.sin(time * 2.8);
    ctx.strokeStyle = `rgba(157, 255, 122, ${(0.22 + ringPulse * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(ax, ay, 30 + ringPulse * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(241, 230, 214, 0.82)';
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels?.pullBack ?? 'PULL BACK', ax, ay - 46);
  }
}

function drawTrajectory(ctx: CanvasRenderingContext2D, points: TrajectoryPoint[]) {
  if (points.length === 0) return;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const radius = Math.max(2.1, 4.2 - i * 0.11);
    ctx.fillStyle = `rgba(241, 230, 214, ${pt.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBattery(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  poweredHighlight: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
  aura.addColorStop(0, poweredHighlight ? 'rgba(157, 255, 122, 0.5)' : 'rgba(157, 255, 122, 0.25)');
  aura.addColorStop(1, 'rgba(157, 255, 122, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#251519';
  ctx.strokeStyle = '#F1E6D6';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-16, -11, 30, 22, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#D9B88F';
  ctx.beginPath();
  ctx.roundRect(14, -5.5, 4.5, 11, 1.5);
  ctx.fill();

  ctx.fillStyle = '#0E0709';
  ctx.fillRect(-11, -6.5, 20, 13);

  ctx.fillStyle = '#9DFF7A';
  ctx.fillRect(-9, -4.5, 4.2, 9);
  ctx.fillRect(-3.2, -4.5, 4.2, 9);
  ctx.fillRect(2.6, -4.5, 4.2, 9);

  ctx.fillStyle = 'rgba(241, 230, 214, 0.22)';
  ctx.fillRect(-13, -9.5, 24, 2);

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  state: RenderState
): void {
  const illumination = Math.max(0, Math.min(1, (state.restorationTime - 1.48) / 1.8));

  ctx.save();

  // Subtle decaying trauma shake on collision or socket lock
  if (state.shakeTrauma > 0.01 && !state.reducedMotion) {
    const mag = state.shakeTrauma * state.shakeTrauma * 9;
    const ox = Math.sin(state.elapsedTime * 71) * mag;
    const oy = Math.cos(state.elapsedTime * 59) * mag;
    ctx.translate(ox, oy);
  }

  // 1. Atmospheric stormy sky & real moving photographic clouds
  drawSkyAndAtmosphere(
    ctx,
    state.elapsedTime,
    illumination,
    state.restorationTime,
    state.reducedMotion,
    state.darkCloudsImg,
    state.litCloudsImg
  );

  // 2. Soft-feathered volumetric Fresnel lighthouse beams sweeping across real clouds & sea
  if (state.restorationTime > 1.7) {
    drawLighthouseBeam(ctx, state.elapsedTime, state.restorationTime, state.reducedMotion);
  }

  // 3. Dark rolling ocean with dynamic beacon wave-crest reflections
  drawOcean(
    ctx,
    state.elapsedTime,
    illumination,
    state.restorationTime,
    state.reducedMotion,
    state.labels
  );

  // 4. Rocky headland & lighthouse island catching warm beacon rim light
  drawTerrain(ctx, illumination);

  // 5. Realistic masonry lighthouse, incandescent windows, Fresnel lantern & charging socket
  drawLighthouse(
    ctx,
    state.elapsedTime,
    state.phase,
    state.restorationTime,
    illumination,
    state.reducedMotion,
    state.labels
  );

  // 6. Trajectory preview dots while aiming
  if (state.isAiming && state.trajectory.length > 0) {
    drawTrajectory(ctx, state.trajectory);
  }

  // 7. Slingshot back fork & back elastic band
  const isAttached = state.phase === 'ready' || state.phase === 'aiming';
  const attachedPos = state.phase === 'aiming' ? state.pullPos : SLINGSHOT_ANCHOR;
  drawSlingshotBack(ctx, attachedPos, isAttached);

  // 8. Battery projectile (in slingshot, in flight, or locked in charging socket)
  const batteryX = isAttached ? attachedPos.x : state.battery.x;
  const batteryY = isAttached ? attachedPos.y : state.battery.y;
  let batteryAngle = state.battery.angle;
  if (state.phase === 'aiming') {
    batteryAngle = Math.atan2(
      SLINGSHOT_ANCHOR.y - attachedPos.y,
      SLINGSHOT_ANCHOR.x - attachedPos.x
    );
  }
  const poweredHighlight =
    state.phase === 'locking' || state.phase === 'restoring' || state.phase === 'restored';
  drawBattery(ctx, batteryX, batteryY, batteryAngle, poweredHighlight);

  // 9. Slingshot front elastic band & front fork prong
  drawSlingshotFront(ctx, attachedPos, isAttached, state.phase, state.elapsedTime, state.labels);

  // 10. Impact / launch / charging sparks
  drawParticles(ctx, state.particles);

  ctx.restore();
}
