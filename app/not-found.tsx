import type { Metadata } from 'next';
import NotFoundExperience from '@/components/NotFoundExperience';

export const metadata: Metadata = {
  title: '404: Page Not Found — The Last Transmission',
  description:
    'HTTP 404 — The requested destination has disappeared into the darkness. Charge the lighthouse to restore the signal and find your way home.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return <NotFoundExperience />;
}
