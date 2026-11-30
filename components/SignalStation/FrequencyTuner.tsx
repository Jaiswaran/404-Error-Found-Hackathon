'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { useLanguage } from '@/components/i18n/LanguageProvider';
import {
  clampFrequency,
  FREQUENCY_STEP,
  getFrequencyPercent,
  isFrequencyLocked,
  MAX_FREQUENCY,
  MIN_FREQUENCY,
  TARGET_FREQUENCY,
} from '@/lib/radio';

interface FrequencyTunerProps {
  frequency: number;
  onChange: (nextFreq: number) => void;
  disabled?: boolean;
}

const MAJOR_TICKS = [20, 25, 30, 35, 40, 45];
const TOTAL_SUBTICKS = 50; // 0.5 FM intervals across 25 FM span

export default function FrequencyTuner({
  frequency,
  onChange,
  disabled = false,
}: FrequencyTunerProps) {
  const { t } = useLanguage();
  const locked = isFrequencyLocked(frequency);
  const percent = getFrequencyPercent(frequency);
  const targetPercent = getFrequencyPercent(TARGET_FREQUENCY);

  const nudge = (delta: number) => {
    if (disabled) return;
    onChange(clampFrequency(frequency + delta));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <label
          htmlFor="frequency-slider"
          className="font-mono text-xs tracking-[0.18em] text-[#B8A5A0]"
        >
          {t('target')}
        </label>
        <span
          data-testid="frequency-readout"
          className={`font-mono text-2xl sm:text-3xl font-medium tabular-nums tracking-tight transition-colors duration-200 ${
            locked ? 'text-[#9DFF7A]' : 'text-[#F1E6D6]'
          }`}
        >
          {frequency.toFixed(1)}{' '}
          <span className="text-sm font-normal text-[#B8A5A0]">FM</span>
        </span>
      </div>

      {/* Analog Horizontal Frequency Scale */}
      <div
        className={`relative pt-3 pb-7 px-3 sm:px-4 border bg-[#0D0608] focus-within:border-[#9DFF7A]/65 ${
          locked ? 'border-[#9DFF7A]/45' : 'border-[#F1E6D6]/14'
        }`}
      >
        {/* Subtle resonant zone hint around 33.2 FM */}
        <div
          aria-hidden="true"
          className="absolute top-2 bottom-6 w-3 -translate-x-1/2 pointer-events-none"
          style={{
            left: `calc(16px + (100% - 32px) * ${targetPercent / 100})`,
            background: locked
              ? 'linear-gradient(180deg, rgba(157,255,122,0.42) 0%, rgba(157,255,122,0.06) 100%)'
              : 'linear-gradient(180deg, rgba(255,92,97,0.22) 0%, rgba(255,92,97,0.03) 100%)',
          }}
        />

        {/* Tick markings */}
        <div className="relative h-11 flex items-end justify-between" aria-hidden="true">
          {Array.from({ length: TOTAL_SUBTICKS + 1 }).map((_, index) => {
            const isMajor = index % 10 === 0;
            const isMid = index % 5 === 0 && !isMajor;
            return (
              <span
                key={index}
                className={`w-[1px] ${
                  isMajor
                    ? 'h-7 bg-[#F1E6D6]/60'
                    : isMid
                      ? 'h-4 bg-[#F1E6D6]/30'
                      : 'h-2.5 bg-[#F1E6D6]/15'
                }`}
              />
            );
          })}

          {/* Horizontal receiver guide rail */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#F1E6D6]/16" />

          {/* Glowing needle indicator following frequency */}
          <div
            className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none"
            style={{ left: `${percent}%` }}
          >
            <div
              className={`w-[2px] h-full mx-auto ${
                locked
                  ? 'bg-[#9DFF7A] shadow-[0_0_12px_rgba(157,255,122,0.85)]'
                  : 'bg-[#FF5C61] shadow-[0_0_12px_rgba(255,92,97,0.8)]'
              }`}
            />
            <div
              className={`w-2.5 h-2.5 -mt-1.5 mx-auto rotate-45 border ${
                locked
                  ? 'bg-[#9DFF7A] border-[#9DFF7A]'
                  : 'bg-[#FF5C61] border-[#FF5C61]'
              }`}
            />
          </div>

          {/* Native accessible range slider overlaid cleanly for mouse, touch, and keyboard */}
          <input
            id="frequency-slider"
            type="range"
            min={MIN_FREQUENCY}
            max={MAX_FREQUENCY}
            step={FREQUENCY_STEP}
            value={frequency}
            disabled={disabled}
            onChange={(e) => onChange(clampFrequency(parseFloat(e.target.value)))}
            aria-label={t('frequencyAria')}
            aria-valuetext={`${frequency.toFixed(1)} FM${locked ? `, ${t('lockedCarrier')}` : ''}`}
            className="tuner-range absolute inset-0 w-full h-full z-10 m-0 focus-visible:outline-none"
          />
        </div>

        {/* Scale numbers */}
        <div
          className="absolute left-3 right-3 sm:left-4 sm:right-4 bottom-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[#B8A5A0]/80 pointer-events-none"
          aria-hidden="true"
        >
          {MAJOR_TICKS.map((tick) => (
            <span key={tick}>{tick.toFixed(0)}</span>
          ))}
        </div>
      </div>

      {/* Fine-tune step buttons for effortless touch & keyboard precision */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => nudge(-FREQUENCY_STEP)}
          disabled={disabled || frequency <= MIN_FREQUENCY}
          aria-label={t('decreaseFrequency')}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 border border-[#F1E6D6]/18 bg-[#12090C]/90 text-[#F1E6D6] hover:border-[#F1E6D6]/45 hover:bg-[#301014]/60 disabled:opacity-35 disabled:cursor-not-allowed transition-colors font-mono text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>0.1 FM</span>
        </button>

        <p className="text-xs font-mono text-[#B8A5A0] text-center hidden sm:block">
          {t('tuneHint')}
        </p>

        <button
          type="button"
          onClick={() => nudge(FREQUENCY_STEP)}
          disabled={disabled || frequency >= MAX_FREQUENCY}
          aria-label={t('increaseFrequency')}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 border border-[#F1E6D6]/18 bg-[#12090C]/90 text-[#F1E6D6] hover:border-[#F1E6D6]/45 hover:bg-[#301014]/60 disabled:opacity-35 disabled:cursor-not-allowed transition-colors font-mono text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>0.1 FM</span>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
