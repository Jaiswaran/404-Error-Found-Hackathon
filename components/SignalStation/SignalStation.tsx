'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, RadioTower } from 'lucide-react';
import CloudBackground from '@/components/Effects/CloudBackground';
import SignalTransition from '@/components/Effects/SignalTransition';
import FrequencyTuner from '@/components/SignalStation/FrequencyTuner';
import SignalIndicator from '@/components/SignalStation/SignalIndicator';
import SoundToggle from '@/components/UI/SoundToggle';
import LanguageSelector from '@/components/UI/LanguageSelector';
import { useLanguage } from '@/components/i18n/LanguageProvider';
import {
  getSignalStrength,
  INITIAL_FREQUENCY,
  isFrequencyLocked,
} from '@/lib/radio';
import { soundEngine } from '@/lib/sound';

export default function SignalStation() {
  const { t } = useLanguage();
  const [skyRevealed, setSkyRevealed] = useState(false);
  const [stationRevealed, setStationRevealed] = useState(false);
  const [frequency, setFrequency] = useState<number>(INITIAL_FREQUENCY);
  const [navigating, setNavigating] = useState(false);
  const wasLockedRef = useRef(false);

  const locked = isFrequencyLocked(frequency);

  useEffect(() => {
    document.title = t('stationTitle');
  }, [t]);

  // Opening reveal sequence with immediate skip support for ?autostart=1 or prefers-reduced-motion
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    if (prefersReduced || autoStart) {
      const immediate = window.setTimeout(() => {
        setSkyRevealed(true);
        setStationRevealed(true);
      }, 0);
      return () => window.clearTimeout(immediate);
    }

    const t1 = window.setTimeout(() => setSkyRevealed(true), 80);
    const t2 = window.setTimeout(() => setStationRevealed(true), 1350);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  // Modulate subtle radio static bed and play lock tone once upon locking 33.2 FM
  useEffect(() => {
    const strength = getSignalStrength(frequency);
    soundEngine.setRadioStaticLevel(locked ? 0 : Math.max(0.15, 1 - strength));

    if (locked && !wasLockedRef.current) {
      soundEngine.playFrequencyLock();
    }
    wasLockedRef.current = locked;
  }, [frequency, locked]);

  useEffect(() => {
    soundEngine.enterAmbienceMode('station');
    return () => {
      soundEngine.setRadioStaticLevel(0);
      soundEngine.leaveAmbienceMode('station');
    };
  }, []);

  const handleSkipIntro = () => {
    setSkyRevealed(true);
    setStationRevealed(true);
  };

  const handleCheckSignal = () => {
    if (!locked || navigating) return;
    setNavigating(true);
    soundEngine.playFrequencyLock();
    // Genuine full-page HTTP GET navigation so /signal-lost returns a real HTTP 404 response
    window.setTimeout(() => {
      window.location.assign('/signal-lost');
    }, 560);
  };

  return (
    <div
      className="relative min-h-screen flex flex-col justify-between bg-[#12090C] text-[#F1E6D6] overflow-x-hidden"
      data-station-state={locked ? 'locked' : 'tuning'}
    >
      <CloudBackground revealed={skyRevealed} illumination={0} />
      <SignalTransition active={navigating} />

      {/* Top minimal utility bar */}
      <header className="relative z-20 w-full max-w-[1200px] mx-auto px-5 sm:px-8 pt-4 pb-1 flex items-center justify-end gap-3">
        {!stationRevealed && (
          <button
            type="button"
            onClick={handleSkipIntro}
            className="min-h-[44px] px-3.5 py-2 border border-[#F1E6D6]/20 bg-[#12090C]/85 text-[#F1E6D6] hover:border-[#F1E6D6]/45 transition-colors font-mono text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('skipIntro')}
          </button>
        )}
        <LanguageSelector />
        <SoundToggle />
      </header>

      {/* Main Centered Station Experience */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-4 sm:py-6">
        <motion.div
          initial={false}
          animate={{
            opacity: stationRevealed ? 1 : 0,
            y: stationRevealed ? 0 : 18,
          }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[740px] space-y-6 sm:space-y-7"
        >
          {/* Editorial Station Title Block */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center justify-center gap-2.5">
              <RadioTower
                className={`w-5 h-5 ${locked ? 'text-[#9DFF7A]' : 'text-[#FF5C61]'}`}
                aria-hidden="true"
              />
              <span className="font-mono text-xs tracking-[0.24em] text-[#B8A5A0]">
                {t('station')}
              </span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[60px] font-medium tracking-[0.04em] leading-[1.04] text-[#F1E6D6] [text-wrap:balance]">
              {t('title')}
            </h1>

            <p className="text-base sm:text-lg text-[#B8A5A0] max-w-xl mx-auto leading-relaxed">
              {t('tagline')}
            </p>
          </div>

          {/* Vintage Radio Receiver Cabinet */}
          <section
            aria-label={t('receiverLabel')}
            className="relative border border-[#F1E6D6]/16 bg-[#180B0F]/92 p-5 sm:p-7 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
          >
            {/* Subtle top hairline accent */}
            <div
              className={`absolute top-0 left-0 right-0 h-[1px] ${
                locked ? 'bg-[#9DFF7A]/70' : 'bg-[#FF5C61]/45'
              }`}
              aria-hidden="true"
            />

            <FrequencyTuner
              frequency={frequency}
              onChange={setFrequency}
              disabled={navigating}
            />

            <div className="border-t border-[#F1E6D6]/10 pt-4">
              <SignalIndicator frequency={frequency} />
            </div>

            {/* Calibration Confirmation & Primary CTA */}
            <div className="border-t border-[#F1E6D6]/10 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-h-[28px] flex items-center" aria-live="polite">
                {locked ? (
                  <p className="font-mono text-xs sm:text-sm tracking-[0.18em] text-[#9DFF7A]">
                    {t('recovered')}
                  </p>
                ) : (
                  <p className="font-mono text-xs tracking-[0.12em] text-[#B8A5A0]">
                    {t('lockedOut')}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={!locked || navigating}
                onClick={handleCheckSignal}
                className={`inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 font-mono text-xs sm:text-sm font-semibold tracking-[0.2em] whitespace-nowrap shrink-0 ${
                  locked && !navigating
                    ? 'bg-[#9DFF7A] text-[#12090C] hover:bg-[#b8ffa0] cursor-pointer shadow-[0_0_24px_rgba(157,255,122,0.28)]'
                    : 'bg-[#301014]/70 text-[#B8A5A0]/55 border border-[#F1E6D6]/12 cursor-not-allowed'
                }`}
              >
                <span>{t('checkSignal')}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        </motion.div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 w-full max-w-[1200px] mx-auto px-5 sm:px-8 py-4 flex items-center justify-between text-[11px] font-mono tracking-wider text-[#B8A5A0]/65">
        <span>{t('signalFooter')}</span>
        <span>BAND 20.0 – 45.0 FM</span>
      </footer>
    </div>
  );
}
