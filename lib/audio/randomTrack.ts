/**
 * randomTrack — ONE random pick over the playable catalogue, for every surface.
 *
 * GD, 2026-11-06: "WE NEED RNDOM PLAY OPTION".
 *
 * The rule this holds: a playable track is a row of `gpm_tracks` whose `url`
 * is not null, not 'EMPTY', and not ''. It was already computed inside
 * components/FPPixBar.tsx -> handlePickClick; a second copy in GlobalPlayer
 * would be the same rule in two places, and two places drift (LLBP-005).
 * So it lives here, and both surfaces call it.
 */

import { resolveAudioUrl } from '@/lib/audio/resolveAudioUrl';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export interface RandomTrack {
  title: string;
  vocalist: string;
  url: string;
}

/** Columns every caller needs. */
const TRACK_COLUMNS = 'id, title, artist, url, file_path';

/** How many playable rows to pull before picking one at random. */
export const POOL_SIZE = 50;

type AnyClient = {
  from: (table: string) => any;
};

/**
 * The playable-track filter, applied identically everywhere.
 * A row with no url, 'EMPTY', or '' is not a song anyone can hear.
 * Returns the filter builder, so a caller may add its own filters
 * (a mood, for instance) before applying .limit().
 */
export function playableTracksQuery(client: AnyClient) {
  return client
    .from('gpm_tracks')
    .select(TRACK_COLUMNS)
    .not('url', 'is', null)
    .neq('url', 'EMPTY')
    .neq('url', '');
}

/** Pick one row at random out of a pool, and resolve it to a playable track. */
export function pickOne(rows: any[] | null | undefined): RandomTrack | null {
  const pool = (rows || []).filter((r) => r && (r.url || r.file_path));
  if (pool.length === 0) return null;
  const row = pool[Math.floor(Math.random() * pool.length)];
  const url = resolveAudioUrl(row.url || row.file_path || '');
  if (!url) return null;
  let vocalist = row.artist || 'G Putnam Music';
  // MUSIC MAYKERS is banned from UI display: always and only G Putnam Music.
  if (String(vocalist).toLowerCase().includes('mayker')) vocalist = 'G Putnam Music';
  return {
    title: row.title || 'Unknown Track',
    vocalist,
    url,
  };
}

/**
 * Fetch one random playable song from the whole catalogue.
 * Returns null when Supabase is not configured or nothing is playable --
 * callers decide what to do instead; this never throws.
 */
export async function fetchRandomTrack(): Promise<RandomTrack | null> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const client = createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data } = await playableTracksQuery(client).limit(POOL_SIZE);
    return pickOne(data);
  } catch {
    return null;
  }
}
