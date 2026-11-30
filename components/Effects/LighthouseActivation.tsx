'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RotateCcw, Zap } from 'lucide-react';
import HomeButton from '@/components/UI/HomeButton';
import { GamePhase } from '@/lib/game/types';
import { useLanguage } from '@/components/i18n/LanguageProvider';

interface LighthouseActivationProps {
  phase: GamePhase;
  onReplay: () => void;
}

export default function LighthouseActivation({
  phase,
  onReplay,
}: LighthouseActivationProps) {
  const { t } = useLanguage();
  const showPopup = phase === 'restoring' || phase === 'restored';
  const showReturnCta = phase === 'restored';

  return (
    <AnimatePresence>
      {showPopup && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center sm:justify-start sm:pl-8 md:pl-12 p-3 sm:p-5 pointer-events-none"
          data-testid="restoration-popup"
        >
          <motion.section
            role="dialog"
            aria-modal="false"
            aria-live="polite"
            aria-label="Lighthouse signal restored"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto relative w-full max-w-[380px] border border-[#9DFF7A]/45 bg-[#12090C]/92 px-4 sm:px-6 py-4 sm:py-6 shadow-[0_24px_64px_rgba(0,0,0,0.85)] space-y-3 sm:space-y-4"
          >
            {/* Phosphor green top accent hairline */}
            <div
              className="absolute top-0 left-0 right-0 h-[1px] bg-[#9DFF7A]/80"
              aria-hidden="true"
            />

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-mono text-[11px] sm:text-xs tracking-[0.22em] text-[#9DFF7A]">
                <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span>{t('restored')}</span>
              </div>

              <h2 className="font-serif text-xl sm:text-3xl text-[#F1E6D6] leading-tight tracking-wide">
                {t('restoredMessage')}
              </h2>

              <p className="font-mono text-xs tracking-[0.12em] text-[#B8A5A0]">
                {showReturnCta ? t('returning') : t('igniting')}
              </p>
            </div>

            {showReturnCta ? (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <HomeButton
                  label={t('returnEarth')}
                  variant="primary"
                  className="min-h-[44px] px-5 py-2.5 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 border border-[#F1E6D6]/22 bg-[#1B0C10] text-[#F1E6D6] hover:border-[#F1E6D6]/50 transition-colors font-mono text-xs tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('playAgain')}</span>
                </button>
              </div>
            ) : (
              <div className="pt-1">
                <div className="w-full h-[2px] bg-[#301014] overflow-hidden" aria-hidden="true">
                  <motion.div
                    initial={{ x: '-100%' }}
                    animate={{ x: '0%' }}
                    transition={{ duration: 2.3, ease: 'easeInOut' }}
                    className="w-full h-full bg-[#9DFF7A]"
                  />
                </div>
              </div>
            )}
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
