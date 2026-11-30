'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface HomeButtonProps {
  label?: string;
  variant?: 'subtle' | 'primary';
  className?: string;
}

export default function HomeButton({
  label = 'Return Home',
  variant = 'subtle',
  className = '',
}: HomeButtonProps) {
  if (variant === 'primary') {
    return (
      <Link
        href="/"
        className={`inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 bg-[#9DFF7A] text-[#12090C] font-mono text-sm font-semibold tracking-widest hover:bg-[#b5ff9a] transition-colors whitespace-nowrap shrink-0 ${className}`}
      >
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 border border-[#F1E6D6]/18 bg-[#12090C]/85 text-[#F1E6D6] hover:border-[#F1E6D6]/45 hover:bg-[#301014]/60 transition-colors text-xs font-mono tracking-wider whitespace-nowrap shrink-0 ${className}`}
    >
      <ArrowLeft className="w-4 h-4 text-[#B8A5A0]" aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
