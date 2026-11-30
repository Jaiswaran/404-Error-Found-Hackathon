'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Zap } from 'lucide-react';
import CloudBackground from '@/components/Effects/CloudBackground';
import LighthouseGame from '@/components/LighthouseGame/LighthouseGame';
import HomeButton from '@/components/UI/HomeButton';
import SoundToggle from '@/components/UI/SoundToggle';
import { soundEngine } from '@/lib/sound';

export default function NotFoundExperience() {
  const [illumination, setIllumination] = useState(0);
  const pathname = usePathname() || '/signal-lost';

  useEffect(() => {
    const prevTitle = document.title;
    document.title = '404: Page Not Found — The Last Transmission';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Haunted thunderstorm ambience strictly scoped to the 404 experience; unlocks on first user gesture
  useEffect(() => {
    soundEngine.enterAmbienceMode('haunted404');

    const handleFirstInteraction = (e: Event) => {
      const target = e.target as HTMLElement | null;
      // Let explicit clicks on the SoundToggle button handle toggling directly
      if (target?.closest('[data-sound-toggle="true"]')) {
        return;
      }
      soundEngine.unlockFromGesture();
    };

    const handlePageHide = () => {
      soundEngine.leaveAmbienceMode('haunted404');
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      window.removeEventListener('pagehide', handlePageHide);
      soundEngine.leaveAmbienceMode('haunted404');
    };
  }, []);

  return (
    <div
      className="relative min-h-screen flex flex-col justify-between bg-[#12090C] text-[#F1E6D6] overflow-x-hidden"
      data-http-status="404"
      data-missing-path={pathname}
    >
      <CloudBackground revealed={true} illumination={illumination} />

      {/* Always-accessible top navigation & sound bar */}
      <header className="relative z-20 w-full max-w-[1160px] mx-auto px-4 sm:px-8 pt-3.5 sm:pt-4 pb-1 flex items-center justify-between gap-4">
        <HomeButton label="Return Home" variant="subtle" />
        <SoundToggle />
      </header>

      {/* Main 404 & Lighthouse Restoration Experience */}
      <main className="relative z-10 flex-1 w-full max-w-[1040px] mx-auto px-4 sm:px-8 pt-1 sm:pt-2 pb-6 space-y-3.5 sm:space-y-4">
        {/* Striking Genuine HTTP 404 Heading */}
        <section className="text-center space-y-1.5 max-w-2xl mx-auto">
          <p className="font-mono text-[11px] sm:text-xs tracking-[0.2em] text-[#B8A5A0]">
            <span>HTTP 404 NOT FOUND</span>
            <span aria-hidden="true" className="mx-2 text-[#FF5C61]">·</span>
            <span className="text-[#F1E6D6]/90">GET {pathname}</span>
          </p>
          <div className="flex flex-col items-center">
            <p className="font-serif text-5xl sm:text-6xl lg:text-[72px] font-medium leading-none tracking-[0.06em] text-[#FF5C61]">
              404
            </p>
            <h1 className="font-serif text-xl sm:text-2xl lg:text-3xl font-medium tracking-[0.14em] text-[#F1E6D6] mt-0.5">
              PAGE NOT FOUND
            </h1>
          </div>
          <p className="text-sm sm:text-base text-[#B8A5A0] leading-snug">
            The destination has disappeared into the darkness.
          </p>
        </section>

        {/* Story prompt directly above the lighthouse game */}
        <div className="flex items-center justify-center gap-2 text-center">
          <Zap
            className={`w-4 h-4 shrink-0 transition-colors duration-500 ${
              illumination > 0.2 ? 'text-[#9DFF7A]' : 'text-[#FF5C61]'
            }`}
            aria-hidden="true"
          />
          <p
            className={`font-mono text-xs sm:text-sm tracking-[0.2em] transition-colors duration-500 ${
              illumination > 0.2 ? 'text-[#9DFF7A]' : 'text-[#F1E6D6]'
            }`}
          >
            CHARGE ME TO FIND YOUR WAY HOME.
          </p>
        </div>

        {/* Interactive 2D Physics Lighthouse Slingshot Game */}
        <LighthouseGame onIlluminationChange={setIllumination} />
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 w-full max-w-[1160px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tracking-wider text-[#B8A5A0]/65">
        <span>SIGNAL STATION · 04-A</span>
        <span>HTTP 404 · BEACON RECOVERY</span>
      </footer>
    </div>
  );
}
