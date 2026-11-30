'use client';

import React, { useEffect, useRef } from 'react';
import { getSignalStatus } from '@/lib/radio';
import { useLanguage } from '@/components/i18n/LanguageProvider';

interface SignalIndicatorProps {
  frequency: number;
}

export default function SignalIndicator({ frequency }: SignalIndicatorProps) {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strengthRef = useRef(0);
  const lockedRef = useRef(false);

  const status = getSignalStatus(frequency);
  const translatedStatus = status.locked ? 'CARRIER LOCKED · 33.2 FM' : status.strength > 0.72 ? t('nearSignal') : status.strength > 0.35 ? t('weakCarrier') : t('noCarrier');

  useEffect(() => {
    strengthRef.current = status.strength;
    lockedRef.current = status.locked;
  }, [status.strength, status.locked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let phase = 0;
    let lastDraw = 0;

    const renderWave = (now: number) => {
      const elapsedMs = now - lastDraw;
      // 30 FPS cadence keeps waveform silky while leaving full CPU headroom
      if (lastDraw !== 0 && elapsedMs < 33 && !prefersReduced) {
        rafId = requestAnimationFrame(renderWave);
        return;
      }

      const dt = lastDraw === 0 ? 0.033 : Math.min(elapsedMs / 1000, 0.05);
      lastDraw = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cssW = canvas.clientWidth || 320;
      const cssH = canvas.clientHeight || 56;
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const midY = cssH / 2;
      const strength = strengthRef.current;
      const locked = lockedRef.current;

      // Center reference hairline
      ctx.strokeStyle = 'rgba(241, 230, 214, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(cssW, midY);
      ctx.stroke();

      phase += dt * (locked ? 3.0 : 5.2 + (1 - strength) * 5.5);

      const samples = 72;
      const buildPath = () => {
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const x = t * cssW;
          const envelope = Math.sin(t * Math.PI);
          const carrier = Math.sin(t * Math.PI * 6 + phase) * (6 + strength * 12);
          const noiseAmp = locked ? 0 : (1 - strength) * 14;
          const hash =
            Math.sin(i * 19.31 + phase * 11.7) * Math.cos(i * 7.13 - phase * 5.3);
          const y = midY + (carrier + hash * noiseAmp) * envelope;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };

      // Fast 2-pass phosphor glow without expensive ctx.shadowBlur
      buildPath();
      ctx.strokeStyle = locked
        ? 'rgba(157, 255, 122, 0.24)'
        : 'rgba(255, 92, 97, 0.22)';
      ctx.lineWidth = locked ? 6 : 4.5;
      ctx.stroke();

      buildPath();
      ctx.strokeStyle = locked ? '#9DFF7A' : '#FF5C61';
      ctx.lineWidth = locked ? 2 : 1.5;
      ctx.stroke();

      ctx.restore();

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderWave);
      }
    };

    rafId = requestAnimationFrame(renderWave);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Re-draw static wave on frequency changes when reduced-motion is enabled
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const cssW = canvas.clientWidth || 320;
    const cssH = canvas.clientHeight || 56;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const midY = cssH / 2;
    ctx.strokeStyle = 'rgba(241, 230, 214, 0.1)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(cssW, midY);
    ctx.stroke();

    ctx.strokeStyle = status.locked ? '#9DFF7A' : '#FF5C61';
    ctx.lineWidth = status.locked ? 2 : 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const x = t * cssW;
      const envelope = Math.sin(t * Math.PI);
      const carrier = Math.sin(t * Math.PI * 6) * (6 + status.strength * 12);
      const noise = status.locked ? 0 : Math.sin(i * 17.3) * (1 - status.strength) * 12;
      const y = midY + (carrier + noise) * envelope;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }, [status.locked, status.strength]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tracking-wider">
        <div className="flex items-center gap-3">
          <span className="text-[#B8A5A0]">{t('signal')}</span>
          <div
            className="flex items-end gap-1 h-4"
            role="meter"
            aria-label="Signal strength"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(status.strength * 100)}
          >
            {[1, 2, 3, 4, 5].map((bar) => {
              const active = bar <= status.bars;
              const barColor = status.locked
                ? 'bg-[#9DFF7A]'
                : active
                  ? 'bg-[#FF5C61]'
                  : 'bg-[#F1E6D6]/14';
              return (
                <span
                  key={bar}
                  className={`w-1.5 ${barColor}`}
                  style={{ height: `${bar * 20}%` }}
                />
              );
            })}
          </div>
        </div>

        <span className={status.locked ? 'text-[#9DFF7A]' : 'text-[#B8A5A0]'}>
          {translatedStatus}
        </span>
      </div>

      {/* Oscilloscope band */}
      <div
        className={`relative h-14 w-full border bg-[#0E0609] overflow-hidden ${
          status.locked ? 'border-[#9DFF7A]/45' : 'border-[#F1E6D6]/14'
        }`}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
