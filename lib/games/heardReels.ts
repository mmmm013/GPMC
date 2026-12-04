import { GAME_API } from './meantsGame';
import { BUG_REELS, HERO_REELS, type ReelSet } from './bugReels';

/* REELS PLAY ONLY WORDS THAT REALLY SING. GD, 2026-12-04: "Bug reels and hero reels never saying [a line]. ...
   That's got to work." and "Make reels and send one word use only words that really play. And say so honestly."

   k-kut keeps the one list of single words a game may play: each BUG heard to hold exactly its word
   (k-kut data/games/BUGS-HEARD-FOR-GAMES-V1.json; GD, 2026-12-03: "Each game uses only the words that pass, and
   more words join as they're recut."). kind=heard-words returns them for this site's scope. A reel keeps only those
   words. A machine whose three reels cannot each stop on a word that sings is not shown at all -- never shown
   silent -- and comes back by itself when enough words pass. */
export type Heard = { words: string[]; wordSend: boolean };

export async function heardWords(): Promise<Heard | null> {
  try {
    const r = await fetch(`${GAME_API}&kind=heard-words`, { next: { revalidate: 600 }, headers: { 'User-Agent': 'GPM-flagship/1' } });
    if (!r.ok) return null;
    const b = (await r.json()) as { words?: unknown; wordSend?: unknown };
    if (!Array.isArray(b.words)) return null;
    return { words: b.words.map(String), wordSend: b.wordSend === true };
  } catch {
    return null;
  }
}

/** The machine with only the words that sing, or null when a reel would have none. */
export function playableReels(set: ReelSet, heard: Heard | null): ReelSet | null {
  if (!heard) return null;
  const sings = new Set(heard.words);
  const reels = set.reels.map((r) => r.filter((w) => sings.has(w)));
  if (reels.length < 3 || reels.some((r) => !r.length)) return null;
  const bonus = set.bonus.filter((w) => sings.has(w));
  const onReel = (w: string, i: number) => (reels[i] ?? bonus).includes(w);
  const sweet = set.sweet.filter((line) => line.split(' ').every(onReel));
  const first = set.first.every(onReel) ? set.first : reels.map((r) => r[0]);
  return { ...set, reels, bonus, sweet, first };
}

/** Which reel machines can be played today, by their page. */
export async function playableReelGames(): Promise<Set<string>> {
  const heard = await heardWords();
  const out = new Set<string>();
  if (playableReels(BUG_REELS, heard)) out.add('/games/bug-reels');
  if (playableReels(HERO_REELS, heard)) out.add('/games/heroes-reels');
  return out;
}

/* WHAT IF LEADS SOMEWHERE. GD, 2026-12-04: "What if leads nowhere? ... Let's fill that out." k-kut lists only the
   What ifs that have a line to play (a TUG that fits, is on sale and passed TLV). With none, the game is not shown
   -- never an empty page -- and it comes back by itself when lines pass. */
export type WhatIfState = { scenarios: number; wordSend: boolean };
export async function whatIfState(heroes = false): Promise<WhatIfState | null> {
  try {
    const r = await fetch(`${GAME_API}&kind=what-ifs${heroes ? '&game=heroes' : ''}`, {
      next: { revalidate: 600 },
      headers: { 'User-Agent': 'GPM-flagship/1' },
    });
    if (!r.ok) return null;
    const b = (await r.json()) as { scenarios?: unknown[]; wordSend?: unknown };
    return { scenarios: Array.isArray(b.scenarios) ? b.scenarios.length : 0, wordSend: b.wordSend === true };
  } catch {
    return null;
  }
}

/** Every game that can be played today, by its page: the reels and the What ifs are asked; the rest always play. */
export async function playableGames(): Promise<(href: string) => boolean> {
  const [reels, main, heroes] = await Promise.all([playableReelGames(), whatIfState(false), whatIfState(true)]);
  const asked: Record<string, boolean> = {
    '/games/bug-reels': reels.has('/games/bug-reels'),
    '/games/heroes-reels': reels.has('/games/heroes-reels'),
    '/games/what-if': (main?.scenarios ?? 0) > 0,
    '/games/what-if-heroes': (heroes?.scenarios ?? 0) > 0,
  };
  return (href) => asked[href] ?? true;
}
