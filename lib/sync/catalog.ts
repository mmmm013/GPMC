/* Server only: imported by server components and /api/sync routes, never by a client file. */
import data from '@/data/sync/catalog.v1.json';
import type { CatalogTrack, Scenario } from './match';

/* The music supervisor catalog: G Putnam Music-published songs only (scripts/sync/build-catalog.mjs). */
export const TRACKS = data.tracks as unknown as CatalogTrack[];
export const SCENARIOS = data.scenarios as unknown as Scenario[];

export const trackById = (id: string): CatalogTrack | null => TRACKS.find((t) => t.id === id) ?? null;

/**
 * Where a song streams from. The same signed, expiring address /listen uses (k-kut.com/api/fm): a
 * stream with ranges, never a file. Read on the server, kept five minutes, and handed out one song at
 * a time to a signed-in supervisor. The full-song download link that feed carries for /listen is
 * dropped here: a supervisor never gets a download (a full file goes out only after a license is
 * agreed, by GD, outside this tool).
 */
type FeedTrack = { id: string; src: string };
let cache: { at: number; src: Map<string, string>; offSeason: Set<string> } | null = null;

async function feed() {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return cache;
  const res = await fetch('https://www.k-kut.com/api/fm', { cache: 'no-store', headers: { 'User-Agent': 'GPM-flagship/1' } });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const body = (await res.json()) as { tracks?: FeedTrack[]; onRequest?: FeedTrack[] };
  const src = new Map<string, string>();
  for (const t of [...(body.tracks ?? []), ...(body.onRequest ?? [])]) if (t?.id && t?.src) src.set(t.id, t.src);
  cache = { at: Date.now(), src, offSeason: new Set((body.onRequest ?? []).map((t) => t.id)) };
  return cache;
}

export async function streamSrc(id: string): Promise<string | null> {
  if (!trackById(id)) return null;
  try {
    return (await feed()).src.get(id) ?? null;
  } catch {
    return null;
  }
}

/**
 * A holiday song out of its holiday plays only when someone asks for it by name, as on /listen
 * (k-kut lib/holidayWorks.ts; GD, 2026-10-26: "HOLIDAY FMs & MEANTs stay STRICTLY inside Holiday Event Period").
 */
export async function outOfSeason(): Promise<Set<string>> {
  try {
    return (await feed()).offSeason;
  } catch {
    return new Set();
  }
}
