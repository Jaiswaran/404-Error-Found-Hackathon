'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Language = 'en' | 'hi' | 'te';

const STORAGE_KEY = 'last-transmission-language';
const COOKIE_KEY = 'site-language';

const messages = {
  en: {
    language: 'Language',
    english: 'English',
    hindi: 'हिन्दी',
    telugu: 'తెలుగు',
    skipIntro: 'Skip Intro',
    station: 'SIGNAL STATION · 04-A',
    title: 'THE LAST TRANSMISSION',
    tagline: 'Somewhere in the darkness, a signal is still waiting.',
    receiverLabel: 'Vintage Radio Receiver Calibration',
    recovered: 'TRANSMISSION RECOVERED.',
    lockedOut: 'Receiver locked out until 33.2 FM is calibrated.',
    checkSignal: 'CHECK SIGNAL',
    signalLost: 'SIGNAL LOST',
    http404: 'HTTP 404 NOT FOUND',
    pageNotFound: 'PAGE NOT FOUND',
    destinationMissing: 'The destination has disappeared into the darkness.',
    chargeMe: 'CHARGE ME TO FIND YOUR WAY HOME.',
    returnHome: 'Return Home',
    signalFooter: 'EARTH LINK · OFFLINE',
    bandFooter: 'BAND 20.0 – 45.0 FM',
    beaconFooter: 'HTTP 404 · BEACON RECOVERY',
    tuneHint: 'Drag dial or use arrow keys to calibrate',
    target: 'FREQUENCY DIAL · TARGET 33.2 FM',
    signal: 'SIGNAL',
    soundOff: 'Sound Off',
    soundOn: 'Sound On',
    enableSound: 'Enable atmospheric sound',
    muteSound: 'Mute atmospheric sound',
    returnEarth: 'RETURN TO EARTH',
    tryAgain: 'TRY AGAIN',
    restored: 'SIGNAL RESTORED.',
    restoredMessage: 'The light remembers the way home.',
    returning: 'Returning to Earth...',
    charging: 'CHARGING BEACON',
    launchHint: 'Pull the battery back and release to launch.',
    launchHintTap: 'Select the battery, aim, then launch.',
    restart: 'Restart',
  },
  hi: {
    language: 'भाषा',
    english: 'English',
    hindi: 'हिन्दी',
    telugu: 'తెలుగు',
    skipIntro: 'इंट्रो छोड़ें',
    station: 'सिग्नल स्टेशन · 04-A',
    title: 'आख़िरी संदेश',
    tagline: 'अंधेरे में कहीं, एक संकेत अब भी आपका इंतज़ार कर रहा है।',
    receiverLabel: 'पुराने रेडियो रिसीवर का अंशांकन',
    recovered: 'संदेश प्राप्त हुआ।',
    lockedOut: 'रिसीवर खोलने के लिए 33.2 FM सेट करें।',
    checkSignal: 'सिग्नल जांचें',
    signalLost: 'सिग्नल खो गया',
    http404: 'HTTP 404 · नहीं मिला',
    pageNotFound: 'पेज नहीं मिला',
    destinationMissing: 'आपका गंतव्य अंधेरे में खो गया है।',
    chargeMe: 'घर लौटने के लिए मुझे चार्ज करें।',
    returnHome: 'होम पर लौटें',
    signalFooter: 'पृथ्वी से संपर्क · बंद',
    bandFooter: 'बैंड 20.0 – 45.0 FM',
    beaconFooter: 'HTTP 404 · बीकन बहाली',
    tuneHint: 'डायल खींचें या तीर कुंजियों से सेट करें',
    target: 'फ्रीक्वेंसी डायल · लक्ष्य 33.2 FM',
    signal: 'सिग्नल',
    soundOff: 'ध्वनि बंद',
    soundOn: 'ध्वनि चालू',
    enableSound: 'वातावरण की ध्वनि चालू करें',
    muteSound: 'वातावरण की ध्वनि बंद करें',
    returnEarth: 'पृथ्वी पर लौटें',
    tryAgain: 'फिर प्रयास करें',
    restored: 'सिग्नल बहाल हुआ।',
    restoredMessage: 'यह रोशनी घर का रास्ता याद रखती है।',
    returning: 'पृथ्वी पर लौट रहे हैं...',
    charging: 'बीकन चार्ज हो रहा है',
    launchHint: 'बैटरी को पीछे खींचें और छोड़कर लॉन्च करें।',
    launchHintTap: 'बैटरी चुनें, निशाना लगाएँ और लॉन्च करें।',
    restart: 'फिर से शुरू करें',
  },
  te: {
    language: 'భాష',
    english: 'English',
    hindi: 'हिन्दी',
    telugu: 'తెలుగు',
    skipIntro: 'ఇంట్రోను దాటవేయండి',
    station: 'సిగ్నల్ స్టేషన్ · 04-A',
    title: 'చివరి సందేశం',
    tagline: 'చీకటిలో ఎక్కడో ఒక సంకేతం ఇంకా మీ కోసం ఎదురుచూస్తోంది.',
    receiverLabel: 'పాత రేడియో రిసీవర్ సర్దుబాటు',
    recovered: 'సందేశం తిరిగి పొందబడింది.',
    lockedOut: 'రిసీవర్‌ను అన్‌లాక్ చేయడానికి 33.2 FM సెట్ చేయండి.',
    checkSignal: 'సిగ్నల్ తనిఖీ చేయండి',
    signalLost: 'సిగ్నల్ కోల్పోయింది',
    http404: 'HTTP 404 · కనుగొనబడలేదు',
    pageNotFound: 'పేజీ కనబడలేదు',
    destinationMissing: 'మీరు వెతికిన గమ్యం చీకటిలో కనుమరుగైంది.',
    chargeMe: 'ఇంటికి వెళ్లడానికి నాకు ఛార్జ్ చేయండి.',
    returnHome: 'హోమ్‌కు తిరిగి వెళ్లండి',
    signalFooter: 'భూమితో అనుసంధానం · ఆఫ్‌లైన్',
    bandFooter: 'బ్యాండ్ 20.0 – 45.0 FM',
    beaconFooter: 'HTTP 404 · బీకన్ పునరుద్ధరణ',
    tuneHint: 'డయల్‌ను లాగండి లేదా బాణం కీలతో సర్దండి',
    target: 'ఫ్రీక్వెన్సీ డయల్ · లక్ష్యం 33.2 FM',
    signal: 'సిగ్నల్',
    soundOff: 'శబ్దం ఆఫ్',
    soundOn: 'శబ్దం ఆన్',
    enableSound: 'పరిసర శబ్దాన్ని ప్రారంభించండి',
    muteSound: 'పరిసర శబ్దాన్ని మ్యూట్ చేయండి',
    returnEarth: 'భూమికి తిరిగి వెళ్లండి',
    tryAgain: 'మళ్లీ ప్రయత్నించండి',
    restored: 'సిగ్నల్ పునరుద్ధరించబడింది.',
    restoredMessage: 'ఈ వెలుగు ఇంటికి వెళ్లే దారిని గుర్తుంచుకుంది.',
    returning: 'భూమికి తిరిగి వెళ్తోంది...',
    charging: 'బీకన్ ఛార్జ్ అవుతోంది',
    launchHint: 'బ్యాటరీని వెనక్కి లాగి వదలండి.',
    launchHintTap: 'బ్యాటరీని ఎంచుకుని, గురిపెట్టి, ప్రయోగించండి.',
    restart: 'మళ్లీ ప్రారంభించండి',
  },
} as const;

type MessageKey = keyof typeof messages.en;

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function validLanguage(value: string | null): value is Language {
  return value === 'en' || value === 'hi' || value === 'te';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      const cookieValue = document.cookie
        .split('; ')
        .find((part) => part.startsWith(`${COOKIE_KEY}=`))
        ?.split('=')[1];
      const candidate = stored || cookieValue || new URLSearchParams(window.location.search).get('lang');
      if (validLanguage(candidate)) setLanguageState(candidate);
    } catch {
      // Keep the default language if browser storage is unavailable.
    }
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = `${COOKIE_KEY}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch {
      // The current page still updates even when persistence is unavailable.
    }
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (key) => messages[language][key] ?? messages.en[key],
  }), [language, setLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
}
