/* Server only: imported by /api/random-song, never by a client file.
 *
 * ONE PLACE A RANDOM SONG IS PICKED (GD, 2026-12-14: "WE NEED RNDOM PLAY OPTION").
 *
 * The songs and their addresses come from the same feed /listen, the home page and /sync already read,
 * k-kut.com/api/fm: a signed, expiring stream with ranges, never a file. Two things the feed carries are
 * dropped here and never reach a browser:
 *   - buyDownloadUrl, the full-song purchase link. A song that starts on its own is never a download
 *     (GD, 2026-09-25: "THERE CAN BE NO FUCKING DOWNLOAD OPTION EVER SHOWING").
 *   - onRequest, the out-of-season holiday songs. One of those plays only when someone asks for it by
 *     name (GD, 2026-10-26), so a random pick never reaches for one.
 */
import { displayTitle } from '@/lib/displayTitle';

export type RandomSong = {
  /** The title a listener sees: its SSOT title, so versions stay apart (GD, 2026-12-12). */
  title: string;
  artist: string;
  /** The signed, expiring stream address. */
  src: string;
};

type FeedTrack = { id?: string; artist?: string; title?: string; src?: string };

const FEED = 'https://www.k-kut.com/api/fm';

/** One G Putnam Music song, picked at random from every song in season that can play. */
export async function randomSong(): Promise<RandomSong | null> {
  let body: { tracks?: FeedTrack[] };
  try {
    const res = await fetch(FEED, { cache: 'no-store', headers: { 'User-Agent': 'GPM-flagship/1' } });
    if (!res.ok) return null;
    body = (await res.json()) as { tracks?: FeedTrack[] };
  } catch {
    return null;
  }

  const playable = (body.tracks ?? []).filter((t): t is FeedTrack & { src: string } => Boolean(t?.src));
  if (playable.length === 0) return null;

  const pick = playable[Math.floor(Math.random() * playable.length)];
  return {
    title: displayTitle(pick.title ?? '') || 'G Putnam Music',
    artist: pick.artist || 'G Putnam Music',
    src: pick.src,
  };
}
