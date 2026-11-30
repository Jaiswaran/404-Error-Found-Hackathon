'use client';

import React from 'react';

interface CloudBackgroundProps {
  /** false = blackout start, true = atmospheric stormy sky revealed */
  revealed?: boolean;
  /** 0 = haunted red storm night, 1 = warmly illuminated restored lighthouse sky */
  illumination?: number;
}

/**
 * Seamlessly looping horizontal cloud strip built from real photographic cloud plates.
 * Uses mirrored alternating tiles ([Normal][Flipped][Normal][Flipped]) across 400% width
 * so translating 0% -> -50% (200vw) wraps with mathematically zero vertical seam.
 */
function PhotographicCloudStrip({
  src,
  flipVertical = false,
  className = '',
}: {
  src: string;
  flipVertical?: boolean;
  className?: string;
}) {
  const vClass = flipVertical ? '-scale-y-100' : '';

  return (
    <div className={`w-[400%] h-full flex ${className}`} aria-hidden="true">
      {[0, 1, 2, 3].map((tileIndex) => {
        const flipHorizontal = tileIndex % 2 === 1;
        return (
          <div key={tileIndex} className="w-1/4 h-full shrink-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              decoding="async"
              className={`w-full h-full object-cover select-none ${
                flipHorizontal ? '-scale-x-100' : ''
              } ${vClass}`}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function CloudBackground({
  revealed = true,
  illumination = 0,
}: CloudBackgroundProps) {
  const clampedGlow = Math.max(0, Math.min(1, illumination));
  const showDark = clampedGlow < 0.98;
  const showLit = clampedGlow > 0.02;

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      {/* Base deep nocturnal sky gradient (also acts as clean fallback before image paint) */}
      <div
        className="absolute inset-0 transition-opacity duration-1000 ease-out"
        style={{
          opacity: revealed ? 1 : 0,
          background:
            'radial-gradient(ellipse 90% 65% at 50% 24%, #2B1017 0%, #19090D 52%, #12090C 100%)',
        }}
      />

      {/* Dark Storm Clouds — active before lighthouse restoration (pure compositor alpha, zero heavy blend/mask) */}
      {showDark && (
        <>
          <div
            className="absolute inset-x-0 top-0 h-[104vh] overflow-hidden transition-opacity duration-1000 ease-out"
            style={{
              opacity: revealed ? Math.max(0, (1 - clampedGlow) * 0.88) : 0,
            }}
          >
            <PhotographicCloudStrip
              src="/images/storm-clouds-dark.jpg"
              className="cloud-track-left-slow"
            />
          </div>

          <div
            className="absolute inset-x-0 top-[-4vh] h-[108vh] overflow-hidden transition-opacity duration-[1200ms] ease-out"
            style={{
              opacity: revealed ? Math.max(0, (1 - clampedGlow) * 0.34) : 0,
            }}
          >
            <PhotographicCloudStrip
              src="/images/storm-clouds-dark.jpg"
              flipVertical
              className="cloud-track-right-mid [animation-delay:-27s]"
            />
          </div>
        </>
      )}

      {/* Illuminated Moving Clouds — revealed smoothly once the lighthouse powers on */}
      {showLit && (
        <>
          <div
            className="absolute inset-x-0 top-0 h-[104vh] overflow-hidden transition-opacity duration-[1400ms] ease-out"
            style={{
              opacity: revealed ? clampedGlow * 0.86 : 0,
            }}
          >
            <PhotographicCloudStrip
              src="/images/storm-clouds-lit.jpg"
              className="cloud-track-left-slow [animation-delay:-14s]"
            />
          </div>

          <div
            className="absolute inset-x-0 top-[-4vh] h-[108vh] overflow-hidden transition-opacity duration-[1600ms] ease-out"
            style={{
              opacity: revealed ? clampedGlow * 0.28 : 0,
            }}
          >
            <PhotographicCloudStrip
              src="/images/storm-clouds-lit.jpg"
              flipVertical
              className="cloud-track-right-mid [animation-delay:-38s]"
            />
          </div>
        </>
      )}

      {/* Backlit crimson horizon glow permeating the storm clouds */}
      <div
        className="absolute -top-12 left-1/2 -translate-x-1/2 w-[115vw] max-w-[1440px] h-[64vh] glow-breathe transition-opacity duration-1000"
        style={{
          opacity: revealed ? Math.max(0.12, 0.58 - clampedGlow * 0.44) : 0,
          background:
            'radial-gradient(ellipse 56% 48% at 50% 42%, rgba(255, 92, 97, 0.28) 0%, rgba(128, 30, 42, 0.18) 45%, rgba(18, 9, 12, 0) 76%)',
        }}
      />

      {/* Warm golden-ivory lighthouse ambient sky scatter when restored */}
      <div
        className="absolute inset-0 transition-opacity duration-[1600ms] ease-out"
        style={{
          opacity: clampedGlow * 0.68,
          background:
            'radial-gradient(ellipse 88% 68% at 72% 40%, rgba(255, 236, 196, 0.2) 0%, rgba(241, 230, 214, 0.08) 44%, rgba(18, 9, 12, 0.12) 100%)',
        }}
      />

      {/* Subtle static analog micro-grain texture */}
      <div
        className="absolute inset-0 analog-grain"
        style={{ opacity: revealed ? 0.22 : 0.08 }}
      />

      {/* Measured dark cabinet vignette ensuring crisp text contrast over photography */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 76% at 50% 48%, rgba(18, 9, 12, 0.24) 0%, rgba(18, 9, 12, 0.52) 58%, rgba(12, 5, 7, 0.85) 100%)',
        }}
      />
    </div>
  );
}
