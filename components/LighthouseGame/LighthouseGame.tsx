'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LighthouseActivation from '@/components/Effects/LighthouseActivation';
import GameControls from '@/components/LighthouseGame/GameControls';
import {
  clampPullPosition,
  computeLaunchVelocity,
  createInitialBattery,
  predictTrajectory,
  pullPositionFromAim,
  stepBatteryPhysics,
} from '@/lib/game/physics';
import { renderGameWorld } from '@/lib/game/renderer';
import {
  BatteryState,
  CHARGING_SOCKET,
  GamePhase,
  MAX_PULL_DISTANCE,
  Particle,
  SLINGSHOT_ANCHOR,
  TrajectoryPoint,
  Vec2,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '@/lib/game/types';
import { soundEngine } from '@/lib/sound';
import { useLanguage } from '@/components/i18n/LanguageProvider';

interface LighthouseGameProps {
  onIlluminationChange?: (level: number) => void;
}

const PARTICLE_POOL_SIZE = 72;

function createParticlePool(): Particle[] {
  return Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    life: 0,
    maxLife: 0.6,
    color: '#F1E6D6',
    gravity: 240,
  }));
}

interface SimState {
  phase: GamePhase;
  battery: BatteryState;
  pullPos: Vec2;
  isPointerDragging: boolean;
  isAiming: boolean;
  trajectory: TrajectoryPoint[];
  particles: Particle[];
  particleCursor: number;
  elapsedTime: number;
  missedTimer: number;
  lockStartPos: Vec2;
  lockElapsed: number;
  restorationTime: number;
  shakeTrauma: number;
  reducedMotion: boolean;
  reportedIlluminationTier: number;
  attemptId: number;
  failureSoundPlayed: boolean;
}

export default function LighthouseGame({ onIlluminationChange }: LighthouseGameProps) {
  const { t } = useLanguage();
  const canvasLabelsRef = useRef({ socket: t('socket'), charged: t('charged'), pullBack: t('pullBack') });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onIlluminationRef = useRef(onIlluminationChange);
  useEffect(() => {
    onIlluminationRef.current = onIlluminationChange;
  }, [onIlluminationChange]);

  useEffect(() => {
    canvasLabelsRef.current = { socket: t('socket'), charged: t('charged'), pullBack: t('pullBack') };
  }, [t]);

  const [phase, setPhase] = useState<GamePhase>('ready');
  const [angleDeg, setAngleDeg] = useState(40);
  const [powerPercent, setPowerPercent] = useState(66);
  const angleRef = useRef(40);
  const powerRef = useRef(66);

  const simRef = useRef<SimState>({
    phase: 'ready',
    battery: createInitialBattery(),
    pullPos: { ...SLINGSHOT_ANCHOR },
    isPointerDragging: false,
    isAiming: false,
    trajectory: [],
    particles: createParticlePool(),
    particleCursor: 0,
    elapsedTime: 0,
    missedTimer: 0,
    lockStartPos: { ...CHARGING_SOCKET },
    lockElapsed: 0,
    restorationTime: 0,
    shakeTrauma: 0,
    reducedMotion: false,
    reportedIlluminationTier: 0,
    attemptId: 0,
    failureSoundPlayed: false,
  });

  const setSimPhase = useCallback((nextPhase: GamePhase) => {
    simRef.current.phase = nextPhase;
    setPhase(nextPhase);
  }, []);

  const spawnBurst = useCallback(
    (
      x: number,
      y: number,
      count: number,
      color: string,
      speedMin: number,
      speedMax: number,
      gravity = 320
    ) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i++) {
        const p = sim.particles[sim.particleCursor];
        sim.particleCursor = (sim.particleCursor + 1) % PARTICLE_POOL_SIZE;

        const angle = Math.random() * Math.PI * 2;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 45;
        p.size = 2.2 + Math.random() * 2.8;
        p.maxLife = 0.35 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.color = color;
        p.gravity = gravity;
      }
    },
    []
  );

  const resetBattery = useCallback(() => {
    const sim = simRef.current;
    sim.battery = createInitialBattery();
    sim.pullPos = { ...SLINGSHOT_ANCHOR };
    sim.isPointerDragging = false;
    sim.isAiming = false;
    sim.trajectory = [];
    sim.missedTimer = 0;
    sim.lockElapsed = 0;
    sim.restorationTime = 0;
    sim.shakeTrauma = 0;
    sim.reportedIlluminationTier = 0;
    sim.failureSoundPlayed = false;
    onIlluminationRef.current?.(0);
    setSimPhase('ready');
  }, [setSimPhase]);

  const launchFromPullPosition = useCallback(
    (rawPullPos: Vec2) => {
      const sim = simRef.current;
      if (sim.phase !== 'ready' && sim.phase !== 'aiming') return;

      soundEngine.unlockFromGesture();

      const clamped = clampPullPosition(rawPullPos);
      const vel = computeLaunchVelocity(clamped);
      if (!vel) {
        // Released too close to center: return peacefully to pouch
        sim.pullPos = { ...SLINGSHOT_ANCHOR };
        sim.isAiming = false;
        sim.trajectory = [];
        setSimPhase('ready');
        return;
      }

      const pullDist = Math.hypot(
        SLINGSHOT_ANCHOR.x - clamped.x,
        SLINGSHOT_ANCHOR.y - clamped.y
      );
      const powerRatio = Math.min(1, pullDist / MAX_PULL_DISTANCE);

      sim.attemptId += 1;
      sim.failureSoundPlayed = false;

      sim.battery = createInitialBattery();
      sim.battery.x = clamped.x;
      sim.battery.y = clamped.y;
      sim.battery.vx = vel.x;
      sim.battery.vy = vel.y;
      sim.battery.angle = Math.atan2(vel.y, vel.x);
      sim.battery.angularVelocity = 3.2 + powerRatio * 4.4;
      sim.battery.inFlight = true;

      sim.isPointerDragging = false;
      sim.isAiming = false;
      sim.trajectory = [];
      sim.missedTimer = 0;
      sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.22 * powerRatio);

      spawnBurst(clamped.x, clamped.y, 8, '#FF5C61', 40, 140, 120);
      soundEngine.playSlingshotRelease(powerRatio);
      setSimPhase('flying');
    },
    [setSimPhase, spawnBurst]
  );

  // Sync manual Angle/Power sliders to slingshot preview without launching
  const applyManualAim = useCallback(
    (nextAngle: number, nextPower: number) => {
      const sim = simRef.current;
      if (sim.phase !== 'ready' && sim.phase !== 'aiming') return;

      const pullPos = clampPullPosition(pullPositionFromAim(nextAngle, nextPower));
      sim.pullPos = pullPos;
      sim.isAiming = true;
      sim.trajectory = predictTrajectory(pullPos);
      if (sim.phase !== 'aiming') {
        setSimPhase('aiming');
      }
    },
    [setSimPhase]
  );

  const handleAngleChange = useCallback(
    (nextAngle: number) => {
      angleRef.current = nextAngle;
      setAngleDeg(nextAngle);
      applyManualAim(nextAngle, powerRef.current);
    },
    [applyManualAim]
  );

  const handlePowerChange = useCallback(
    (nextPower: number) => {
      powerRef.current = nextPower;
      setPowerPercent(nextPower);
      applyManualAim(angleRef.current, nextPower);
    },
    [applyManualAim]
  );

  const handleTapLaunch = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'ready' && sim.phase !== 'aiming') return;
    const pullPos =
      sim.isAiming && !sim.isPointerDragging
        ? sim.pullPos
        : pullPositionFromAim(angleRef.current, powerRef.current);
    launchFromPullPosition(pullPos);
  }, [launchFromPullPosition]);

  // Convert viewport client coordinates to logical 1200x620 world coordinates
  const screenToWorld = useCallback((clientX: number, clientY: number): Vec2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
    };
  }, []);

  const syncSlidersFromPull = useCallback((pullPos: Vec2) => {
    const dx = SLINGSHOT_ANCHOR.x - pullPos.x;
    const dy = pullPos.y - SLINGSHOT_ANCHOR.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;
    const deg = Math.round(Math.max(15, Math.min(75, (Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI)));
    const pct = Math.round(Math.max(25, Math.min(100, (dist / MAX_PULL_DISTANCE) * 100)));
    angleRef.current = deg;
    powerRef.current = pct;
    setAngleDeg(deg);
    setPowerPercent(pct);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const sim = simRef.current;
      if (sim.phase !== 'ready' && sim.phase !== 'aiming') return;

      const worldPt = screenToWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      // Forgiving grab zone around the battery, slingshot, or left launch cliff
      const distToAnchor = Math.hypot(
        worldPt.x - SLINGSHOT_ANCHOR.x,
        worldPt.y - SLINGSHOT_ANCHOR.y
      );
      const distToPull = Math.hypot(worldPt.x - sim.pullPos.x, worldPt.y - sim.pullPos.y);
      const isInLaunchRegion = distToAnchor <= 120 || distToPull <= 90 || worldPt.x <= 420;
      if (!isInLaunchRegion) return;

      e.currentTarget.setPointerCapture(e.pointerId);
      const clamped = clampPullPosition(worldPt);
      sim.isPointerDragging = true;
      sim.isAiming = true;
      sim.pullPos = clamped;
      sim.trajectory = predictTrajectory(clamped);
      setSimPhase('aiming');
    },
    [screenToWorld, setSimPhase]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const sim = simRef.current;
      if (!sim.isPointerDragging) return;

      const worldPt = screenToWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      const clamped = clampPullPosition(worldPt);
      sim.pullPos = clamped;
      sim.trajectory = predictTrajectory(clamped);
    },
    [screenToWorld]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const sim = simRef.current;
      if (!sim.isPointerDragging) return;

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const finalPull = { ...sim.pullPos };
      sim.isPointerDragging = false;
      syncSlidersFromPull(finalPull);
      launchFromPullPosition(finalPull);
    },
    [launchFromPullPosition, syncSlidersFromPull]
  );

  // Keyboard shortcuts for full desktop keyboard accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const sim = simRef.current;

      if (e.key === 'r' || e.key === 'R') {
        if (sim.phase !== 'restored') {
          e.preventDefault();
          resetBattery();
        }
        return;
      }

      if (sim.phase !== 'ready' && sim.phase !== 'aiming') return;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = Math.min(75, angleRef.current + 2);
        angleRef.current = next;
        setAngleDeg(next);
        applyManualAim(next, powerRef.current);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = Math.max(15, angleRef.current - 2);
        angleRef.current = next;
        setAngleDeg(next);
        applyManualAim(next, powerRef.current);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = Math.min(100, powerRef.current + 2);
        powerRef.current = next;
        setPowerPercent(next);
        applyManualAim(angleRef.current, next);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = Math.max(25, powerRef.current - 2);
        powerRef.current = next;
        setPowerPercent(next);
        applyManualAim(angleRef.current, next);
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (target && (target.tagName === 'BUTTON' || target.tagName === 'A')) {
          return;
        }
        e.preventDefault();
        handleTapLaunch();
      }
    };

    const onBlur = () => {
      if (simRef.current.isPointerDragging) {
        simRef.current.isPointerDragging = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyManualAim, handleTapLaunch, resetBattery]);

  // Main 60 FPS decoupled Canvas simulation & render loop (mounts once)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    simRef.current.reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    // Preload and pre-scale real photographic storm cloud layers once into compact offscreen canvases
    // so Canvas2D blits smoothly at 60 FPS with zero per-frame JPEG resampling.
    let darkCloudSurface: CanvasImageSource | null = null;
    let litCloudSurface: CanvasImageSource | null = null;

    const bakeCloudSurface = (src: string, onReady: (surface: CanvasImageSource) => void) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        const off = document.createElement('canvas');
        off.width = 960;
        off.height = 480;
        const offCtx = off.getContext('2d');
        if (offCtx) {
          offCtx.drawImage(img, 0, 0, off.width, off.height);
          onReady(off);
        } else {
          onReady(img);
        }
      };
      img.src = src;
    };

    bakeCloudSurface('/images/storm-clouds-dark.jpg', (s) => {
      darkCloudSurface = s;
    });
    bakeCloudSurface('/images/storm-clouds-lit.jpg', (s) => {
      litCloudSurface = s;
    });

    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawTime = 0;

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const cssW = canvas.clientWidth || WORLD_WIDTH;
      const cssH = canvas.clientHeight || WORLD_HEIGHT;
      const targetW = Math.max(1, Math.min(WORLD_WIDTH, Math.round(cssW * dpr)));
      const targetH = Math.max(1, Math.min(WORLD_HEIGHT, Math.round(cssH * dpr)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      lastTime = now;

      const sim = simRef.current;
      sim.elapsedTime += dt;
      sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.8);

      // Update pooled particles in-place (zero GC)
      for (let i = 0; i < sim.particles.length; i++) {
        const p = sim.particles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // Phase-specific simulation updates
      if (sim.phase === 'flying') {
        const result = stepBatteryPhysics(sim.battery, dt);

        for (const col of result.collisions) {
          soundEngine.playImpact(col.material, col.impactSpeed);
          if (col.material === 'water') {
            spawnBurst(col.x, col.y, 16, '#B8A5A0', 40, 170, 360);
            sim.shakeTrauma = Math.max(sim.shakeTrauma, 0.25);
            // Ocean splash is an immediate trajectory failure — trigger horror cue in exact sync once
            if (!sim.failureSoundPlayed) {
              sim.failureSoundPlayed = true;
              soundEngine.playTrajectoryFailure(sim.attemptId);
            }
          } else {
            const sparkColor = col.material === 'metal' ? '#9DFF7A' : '#F1E6D6';
            spawnBurst(col.x, col.y, 9, sparkColor, 45, 160, 300);
            sim.shakeTrauma = Math.max(
              sim.shakeTrauma,
              Math.min(0.45, col.impactSpeed / 1200)
            );
          }
        }

        if (result.socketCaptured) {
          sim.lockStartPos = { x: sim.battery.x, y: sim.battery.y };
          sim.lockElapsed = 0;
          sim.restorationTime = 0;
          sim.shakeTrauma = 0.42;
          spawnBurst(CHARGING_SOCKET.x, CHARGING_SOCKET.y, 26, '#9DFF7A', 65, 240, 160);
          soundEngine.playChargingAndLighthouseRestore(sim.attemptId);
          setSimPhase('locking');
        } else if (result.missed) {
          if (!sim.failureSoundPlayed) {
            sim.failureSoundPlayed = true;
            soundEngine.playTrajectoryFailure(sim.attemptId);
          }
          sim.missedTimer = 0;
          setSimPhase('missed');
        }
      } else if (sim.phase === 'missed') {
        sim.missedTimer += dt;
        if (sim.missedTimer >= 0.7) {
          resetBattery();
        }
      } else if (sim.phase === 'locking') {
        sim.lockElapsed += dt;
        sim.restorationTime += dt;
        const t = Math.min(1, sim.lockElapsed / 0.38);
        const eased = 1 - Math.pow(1 - t, 3);
        sim.battery.x =
          sim.lockStartPos.x + (CHARGING_SOCKET.x - sim.lockStartPos.x) * eased;
        sim.battery.y =
          sim.lockStartPos.y + (CHARGING_SOCKET.y - sim.lockStartPos.y) * eased;
        sim.battery.angle *= 1 - eased;

        if (t >= 1) {
          sim.battery.x = CHARGING_SOCKET.x;
          sim.battery.y = CHARGING_SOCKET.y;
          sim.battery.angle = 0;
          setSimPhase('restoring');
        }
      } else if (sim.phase === 'restoring' || sim.phase === 'restored') {
        sim.restorationTime += dt;

        // Coarse illumination steps to smoothly brighten outer CloudBackground without 60Hz React renders
        const tier =
          sim.restorationTime > 2.8
            ? 3
            : sim.restorationTime > 2.0
              ? 2
              : sim.restorationTime > 1.2
                ? 1
                : 0;
        if (tier !== sim.reportedIlluminationTier) {
          sim.reportedIlluminationTier = tier;
          onIlluminationRef.current?.(tier / 3);
        }

        if (sim.phase === 'restoring' && sim.restorationTime >= 2.95) {
          setSimPhase('restored');
        }
      }

      // Pace ambient restored sky/beam sweeps to ~30Hz for crisp compositor headroom; keep gameplay at 60Hz
      const isCalmAmbient = sim.phase === 'restored';
      if (!isCalmAmbient || now - lastDrawTime >= 33) {
        lastDrawTime = now;
        const scaleX = canvas.width / WORLD_WIDTH;
        const scaleY = canvas.height / WORLD_HEIGHT;
        ctx.save();
        ctx.scale(scaleX, scaleY);
        renderGameWorld(ctx, {
          phase: sim.phase,
          battery: sim.battery,
          pullPos: sim.pullPos,
          isAiming: sim.isAiming,
          trajectory: sim.trajectory,
          particles: sim.particles,
          elapsedTime: sim.elapsedTime,
          restorationTime: sim.restorationTime,
          shakeTrauma: sim.shakeTrauma,
          reducedMotion: sim.reducedMotion,
          darkCloudsImg: darkCloudSurface,
          litCloudsImg: litCloudSurface,
          labels: canvasLabelsRef.current,
        });
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [resetBattery, setSimPhase, spawnBurst]);

  return (
    <div
      className="w-full"
      data-testid="lighthouse-game"
      data-game-phase={phase}
    >
      {/* Game Canvas Frame */}
      <div className="w-full border border-[#F1E6D6]/18 bg-[#12090C] shadow-[0_24px_80px_rgba(0,0,0,0.72)] overflow-hidden">
        <div className="relative w-full aspect-[1200/620] min-h-[268px] sm:min-h-0 bg-[#12090C]">
          <canvas
            ref={canvasRef}
            data-testid="lighthouse-canvas"
            role="application"
            aria-label={t('gameAria')}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full block touch-none select-none cursor-grab active:cursor-grabbing"
          />

          {/* In-Game Restoration & Return to Earth Popup Overlay */}
          <LighthouseActivation phase={phase} onReplay={resetBattery} />
        </div>

        <GameControls
          phase={phase}
          angleDeg={angleDeg}
          powerPercent={powerPercent}
          onAngleChange={handleAngleChange}
          onPowerChange={handlePowerChange}
          onTapLaunch={handleTapLaunch}
          onReload={resetBattery}
        />
      </div>
    </div>
  );
}
