import data from '@/data/sync/listening-session.v1.json';
import { displayTitle } from '@/lib/displayTitle';

/**
 * Listening session (GD, 2026-11-29): short pieces, 10 s each, from a proven BLK1 or BLK2 start,
 * shuffled across songs. Starts come only from data/sync/listening-session.v1.json, where a start is
 * offered only when two measurements on the stream agree nothing is sung there. A song or BLK without a
 * proven start is left out, never guessed. Audio streams from k-kut.com/api/fm, as on /listen.
 */
export type SessionPiece = {
  key: string;
  id: string;
  title: string;
  artist: string;
  blk: string;
  src: string;
  start: number;
};

export type SessionName = keyof typeof data.sessions;

type FmTrack = { id: string; artist: string; title: string; src?: string };
type Section = { blk: string; start?: number; start_ok: boolean };

export const PIECE_SECONDS = 10;

async function feed(): Promise<Map<string, FmTrack>> {
  try {
    const res = await fetch('https://www.k-kut.com/api/fm', {
      next: { revalidate: 600 }, // signed addresses last about two hours
      headers: { 'User-Agent': 'GPM-flagship/1' },
    });
    if (!res.ok) return new Map();
    const body = (await res.json()) as { tracks?: FmTrack[]; onRequest?: FmTrack[] };
    return new Map([...(body.tracks ?? []), ...(body.onRequest ?? [])].map((t) => [t.id, t]));
  } catch {
    return new Map();
  }
}

export async function sessionPieces(name: SessionName): Promise<SessionPiece[]> {
  const byId = await feed();
  const tracks = data.tracks as Record<string, { sections: Section[] }>;
  return data.sessions[name].flatMap((id) => {
    const fm = byId.get(id);
    const t = tracks[id];
    if (!fm?.src || !t) return [];
    return t.sections
      .filter((s) => s.start_ok && typeof s.start === 'number')
      .map((s) => ({
        key: `${id}-${s.blk}`,
        id,
        title: displayTitle(fm.title),
        artist: fm.artist,
        blk: s.blk,
        src: fm.src as string,
        start: s.start as number,
      }));
  });
}
