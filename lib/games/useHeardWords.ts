'use client';

import { useEffect, useState } from 'react';
import { GAME_API } from './meantsGame';

/* The single words a game can really sing today, and whether one word may be sent to a buyer right now: k-kut's
   heard list (kind=heard-words; GD, 2026-12-03: "Each game uses only the words that pass"). `words` is null until it
   answers. GD, 2026-12-04: "Make reels and send one word use only words that really play. And say so honestly." */
export function useHeardWords(): { words: Set<string> | null; wordSend: boolean } {
  const [state, setState] = useState<{ words: Set<string> | null; wordSend: boolean }>({ words: null, wordSend: false });
  useEffect(() => {
    let live = true;
    fetch(`${GAME_API}&kind=heard-words`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((b: { words?: string[]; wordSend?: boolean }) => {
        if (live) setState({ words: new Set(b.words ?? []), wordSend: b.wordSend === true });
      })
      .catch(() => {
        if (live) setState({ words: new Set(), wordSend: false });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
