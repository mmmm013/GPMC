/**
 * randomTrack — ONE random pick over the playable catalogue, for every surface.
 *
 * GD, 2026-11-06: "WE NEED RNDOM PLAY OPTION".
 *
 * THE TABLE IS `tracks`. Not `gpm_tracks`: that table does not exist in the
 * live Supabase project, so every query against it answers 404 and the pick
 * finds nothing. The rule the pick holds: a playable track is a row of
 * `tracks` whose `url` is not null, not 'EMPTY', and not ''. 479 of the 480
 * rows qualify, and anon may read them under the `tracks_public_read` policy
 * (retail_status = 'public').
 *
 * Do NOT filter on `is_published` here: it is false on every row today, so a
 * filter on it returns nothing. No other surface on this site filters on it.
 *
 * One place, on purpose: the same rule computed on two surfaces will drift
 * (LLBP-005).
 */

import { resolveAudioUrl } from '@/lib/audio/resolveAudioUrl';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export interface RandomTrack {
  title: string;
  vocalist: string;
  url: string;
}

/** The table every playable song lives in. */
export const TRACKS_TABLE = 'tracks';

/** Columns every caller needs. `tracks` has no file_path column. */
const TRACK_COLUMNS = 'track_id, title, artist, url';

/** Fallback pool size, used only when the catalogue cannot be counted. */
export const POOL_SIZE = 50;

type AnyClient = { from: (table: string) => any };

/**
 * The playable-track filter, applied identically everywhere.
 * A row with no url, 'EMPTY', or '' is not a song anyone can hear.
 * Returns the filter builder, so a caller may add its own filters before
 * applying .limit() or .range().
 */
export function playableTracksQuery(client: AnyClient, columns: string = TRACK_COLUMNS) {
  return client
    .from(TRACKS_TABLE)
    .select(columns)
    .not('url', 'is', null)
    .neq('url', 'EMPTY')
    .neq('url', '');
}

/** Turn one row into a playable track, or null if it has no usable url. */
export function toTrack(row: any): RandomTrack | null {
  if (!row) return null;
  const url = resolveAudioUrl(row.url || '');
  if (!url) return null;
  let vocalist = row.artist || 'G Putnam Music';
  // MUSIC MAYKERS is banned from UI display: always and only G Putnam Music.
  if (String(vocalist).toLowerCase().includes('mayker')) vocalist = 'G Putnam Music';
  return { title: row.title || 'Unknown Track', vocalist, url };
}

/** Pick one row at random out of a pool, and resolve it to a playable track. */
export function pickOne(rows: any[] | null | undefined): RandomTrack | null {
  const pool = (rows || []).filter((r) => r && r.url);
  if (pool.length === 0) return null;
  return toTrack(pool[Math.floor(Math.random() * pool.length)]);
}

/**
 * Fetch one random playable song out of the WHOLE catalogue.
 *
 * It counts the playable rows first and then reads one row at a random
 * offset, so every song can come up -- not only whichever ones the database
 * happens to return first. If the count is unavailable it falls back to
 * picking out of a pool.
 *
 * Returns null when Supabase is not configured or nothing is playable;
 * callers decide what to do instead. This never throws.
 */
export async function fetchRandomTrack(): Promise<RandomTrack | null> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const client = createClient(SUPABASE_URL, SUPABASE_KEY);

    const { count } = await client
      .from(TRACKS_TABLE)
      .select('track_id', { count: 'exact', head: true })
      .not('url', 'is', null)
      .neq('url', 'EMPTY')
      .neq('url', '');

    if (typeof count === 'number' && count > 0) {
      const offset = Math.floor(Math.random() * count);
      const { data } = await playableTracksQuery(client)
        .order('track_id', { ascending: true })
        .range(offset, offset);
      const picked = pickOne(data);
      if (picked) return picked;
    }

    // Count unavailable, or that row was unusable: pick out of a pool.
    const { data } = await playableTracksQuery(client).limit(POOL_SIZE);
    return pickOne(data);
  } catch {
    return null;
  }
}
