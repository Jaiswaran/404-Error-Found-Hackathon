'use client';

import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AudioStatusSnapshot, soundEngine } from '@/lib/sound';
import { useLanguage } from '@/components/i18n/LanguageProvider';

export default function SoundToggle() {
  const { t } = useLanguage();
  const [audioStatus, setAudioStatus] = useState<AudioStatusSnapshot>(() => ({
    muted: true,
    unlocked: false,
    ambienceMode: 'none',
    stormActive: false,
  }));

  useEffect(() => {
    return soundEngine.subscribe(setAudioStatus);
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    soundEngine.toggleMute();
  };

  const muted = audioStatus.muted;

  return (
    <button
      type="button"
      data-sound-toggle="true"
      data-sound-state={muted ? 'off' : 'on'}
      data-storm-active={audioStatus.stormActive ? 'true' : 'false'}
      onClick={handleToggle}
      aria-pressed={!muted}
      aria-label={muted ? t('enableSound') : t('muteSound')}
      className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 border border-[#F1E6D6]/18 bg-[#12090C]/85 text-[#F1E6D6] hover:border-[#F1E6D6]/40 hover:bg-[#301014]/60 transition-colors text-xs font-mono tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
    >
      {muted ? (
        <>
          <VolumeX className="w-4 h-4 text-[#B8A5A0]" aria-hidden="true" />
          <span className="text-[#B8A5A0]">{t('soundOff')}</span>
        </>
      ) : (
        <>
          <Volume2 className="w-4 h-4 text-[#9DFF7A]" aria-hidden="true" />
          <span className="text-[#9DFF7A]">{t('soundOn')}</span>
        </>
      )}
    </button>
  );
}
