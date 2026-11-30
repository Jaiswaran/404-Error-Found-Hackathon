'use client';

import React from 'react';
import { Languages } from 'lucide-react';
import { Language, useLanguage } from '@/components/i18n/LanguageProvider';

const options: { value: Language; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'hi', label: 'हिन्दी' }, 
  { value: 'te', label: 'తెలుగు' }, 
];

export default function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#F1E6D6]/18 bg-[#12090C]/90 px-2.5 text-[#F1E6D6]">
      <Languages className="h-4 w-4 text-[#B8A5A0]" aria-hidden="true" />
      <label htmlFor="site-language" className="sr-only">{t('language')}</label>
      <select
        id="site-language"
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
        aria-label={t('language')}
        className="min-h-[40px] cursor-pointer bg-transparent font-mono text-xs tracking-wider text-[#F1E6D6] outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-[#180B0F] text-[#F1E6D6]">
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
