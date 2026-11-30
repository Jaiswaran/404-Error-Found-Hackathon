'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RadioTower } from 'lucide-react';

interface SignalTransitionProps {
  active: boolean;
}

export default function SignalTransition({ active }: SignalTransitionProps) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          role="status"
          aria-live="assertive"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#12090C] px-6 text-center"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-4 max-w-md"
          >
            <RadioTower className="w-8 h-8 text-[#9DFF7A]" aria-hidden="true" />
            <p className="font-mono text-xs tracking-[0.26em] text-[#9DFF7A]">
              33.2 FM · CARRIER LOCKED
            </p>
            <p className="font-serif text-3xl sm:text-4xl text-[#F1E6D6] tracking-wide">
              Tracing Last Transmission…
            </p>
            <p className="font-mono text-xs tracking-[0.16em] text-[#B8A5A0]">
              GET /signal-lost
            </p>
            <div className="w-48 h-[2px] bg-[#301014] overflow-hidden mt-1">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 0.52, ease: 'easeInOut' }}
                className="w-full h-full bg-[#9DFF7A]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
