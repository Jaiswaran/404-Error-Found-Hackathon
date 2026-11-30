import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, DM_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '@/components/i18n/LanguageProvider';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'The Last Transmission',
  description:
    'An atmospheric interactive 404 experience featuring a vintage radio frequency calibration station and a physics-based lighthouse restoration game.',
  openGraph: {
    title: 'The Last Transmission',
    description:
      'Somewhere in the darkness, a signal is still waiting. Calibrate the abandoned receiver and restore the lost lighthouse.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'The Last Transmission',
    description:
      'Somewhere in the darkness, a signal is still waiting. Calibrate the abandoned receiver and restore the lost lighthouse.',
  },
};

export const viewport: Viewport = {
  themeColor: '#12090C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#12090C] text-[#F1E6D6] font-sans antialiased selection:bg-[#FF5C61]/30 selection:text-[#F1E6D6] overflow-x-hidden"
      >
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
