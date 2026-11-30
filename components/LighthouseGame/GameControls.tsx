'use client';

import React from 'react';
import { RotateCcw, Send } from 'lucide-react';
import { GamePhase } from '@/lib/game/types';
import { useLanguage } from '@/components/i18n/LanguageProvider';

interface GameControlsProps {
  phase: GamePhase;
  angleDeg: number;
  powerPercent: number;
  onAngleChange: (angle: number) => void;
  onPowerChange: (power: number) => void;
  onTapLaunch: () => void;
  onReload: () => void;
}

export default function GameControls({
  phase,
  angleDeg,
  powerPercent,
  onAngleChange,
  onPowerChange,
  onTapLaunch,
  onReload,
}: GameControlsProps) {
  const { t } = useLanguage();
  const isRestoringOrDone =
    phase === 'locking' || phase === 'restoring' || phase === 'restored';
  const canLaunch = phase === 'ready' || phase === 'aiming';

  let statusMessage = t('batteryInstruction');
  if (phase === 'flying') {
    statusMessage = t('batteryAirborne');
  } else if (phase === 'missed') {
    statusMessage = t('missedSocket');
  } else if (phase === 'locking') {
    statusMessage = t('batteryLocked');
  } else if (phase === 'restoring') {
    statusMessage = t('powerSurging');
  } else if (phase === 'restored') {
    statusMessage = t('beaconActive');
  }

  const anglePct = ((angleDeg - 15) / (75 - 15)) * 100;
  const powerPct = ((powerPercent - 25) / (100 - 25)) * 100;

  return (
    <div className="border-t border-[#F1E6D6]/14 bg-[#160A0E] px-4 sm:px-6 py-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <p className="font-mono text-xs tracking-wider text-[#B8A5A0]" aria-live="polite">
          {statusMessage}
        </p>

        <span className="font-mono text-[11px] tracking-wider text-[#B8A5A0]/65 hidden md:inline whitespace-nowrap">
          {t('keysHelp')}
        </span>
      </div>

      {!isRestoringOrDone && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Vintage instrument Angle & Power bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-xl">
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] tracking-wider text-[#B8A5A0]">
                <span>{t('launchAngle')}</span>
                <span className="tabular-nums text-[#F1E6D6]">{angleDeg}°</span>
              </div>
              <div className="relative h-8 flex items-center border border-[#F1E6D6]/14 bg-[#0D0608] px-2.5 focus-within:border-[#FF5C61]/70">
                <div className="relative w-full h-[2px] bg-[#F1E6D6]/16" aria-hidden="true">
                  <div
                    className="absolute left-0 top-0 h-full bg-[#FF5C61]"
                    style={{ width: `${anglePct}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-4 bg-[#FF5C61]"
                    style={{ left: `${anglePct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={15}
                  max={75}
                  step={1}
                  value={angleDeg}
                  disabled={!canLaunch}
                  onChange={(e) => onAngleChange(Number(e.target.value))}
                  aria-label={t('angleAria')}
                  className="tuner-range absolute inset-0 w-full h-full m-0 focus-visible:outline-none disabled:opacity-40"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] tracking-wider text-[#B8A5A0]">
                <span>{t('launchPower')}</span>
                <span className="tabular-nums text-[#F1E6D6]">{powerPercent}%</span>
              </div>
              <div className="relative h-8 flex items-center border border-[#F1E6D6]/14 bg-[#0D0608] px-2.5 focus-within:border-[#9DFF7A]/70">
                <div className="relative w-full h-[2px] bg-[#F1E6D6]/16" aria-hidden="true">
                  <div
                    className="absolute left-0 top-0 h-full bg-[#9DFF7A]"
                    style={{ width: `${powerPct}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-4 bg-[#9DFF7A]"
                    style={{ left: `${powerPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={25}
                  max={100}
                  step={1}
                  value={powerPercent}
                  disabled={!canLaunch}
                  onChange={(e) => onPowerChange(Number(e.target.value))}
                  aria-label={t('powerAria')}
                  className="tuner-range absolute inset-0 w-full h-full m-0 focus-visible:outline-none disabled:opacity-40"
                />
              </div>
            </label>
          </div>

          {/* Primary tap-to-launch + reload buttons */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onTapLaunch}
              disabled={!canLaunch}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-[#FF5C61] text-[#12090C] hover:bg-[#ff7478] disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-mono text-xs font-semibold tracking-[0.16em] whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('launchBattery')}</span>
            </button>

            <button
              type="button"
              onClick={onReload}
              aria-label={t('reload')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 border border-[#F1E6D6]/20 bg-[#12090C] text-[#F1E6D6] hover:border-[#F1E6D6]/45 hover:bg-[#301014]/60 transition-colors font-mono text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('reload')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
