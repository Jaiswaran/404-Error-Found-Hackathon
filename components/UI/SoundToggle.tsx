'use client';

import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '@/lib/sound';

export default function SoundToggle() {
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const unsubscribe = soundEngine.subscribe(setMuted);
    return () => {
      unsubscribe();
      soundEngine.setMuted(true);
    };
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    soundEngine.toggleMute();
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Enable atmospheric sound' : 'Mute atmospheric sound'}
      className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 border border-[#F1E6D6]/18 bg-[#12090C]/85 text-[#F1E6D6] hover:border-[#F1E6D6]/40 hover:bg-[#301014]/60 transition-colors text-xs font-mono tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
    >
      {muted ? (
        <>
          <VolumeX className="w-4 h-4 text-[#B8A5A0]" aria-hidden="true" />
          <span className="text-[#B8A5A0]">Sound Off</span>
        </>
      ) : (
        <>
          <Volume2 className="w-4 h-4 text-[#9DFF7A]" aria-hidden="true" />
          <span className="text-[#9DFF7A]">Sound On</span>
        </>
      )}
    </button>
  );
}
