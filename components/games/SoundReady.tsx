'use client';

import { useEffect } from 'react';
import { readySound } from '@/lib/games/soundReady';

/** Readies the games' sound inside each tap, before the game's own answer to it. Shows nothing. */
export default function SoundReady() {
  useEffect(() => {
    document.addEventListener('click', readySound, true);
    return () => document.removeEventListener('click', readySound, true);
  }, []);
  return null;
}
