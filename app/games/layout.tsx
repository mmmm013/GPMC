import type { ReactNode } from 'react';
import SoundReady from '@/components/games/SoundReady';

/* Every game page readies its sound on each tap (lib/games/soundReady.ts). Nothing here is shown. */
export default function GamesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SoundReady />
      {children}
    </>
  );
}
