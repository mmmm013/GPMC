import type { Metadata } from 'next';
import { shareCard } from '@/lib/shareCard';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import SongPlayer, { type Packs, type Playlist, type Track } from '@/components/listen/SongPlayer';
import { withDisplayTitle } from '@/lib/displayTitle';

export const metadata: Metadata = {
  title: 'Listen | G Putnam Music',
  description: 'Every G Putnam Music song, ready to play.',
  ...shareCard('Listen · G Putnam Music', 'Every G Putnam Music song, ready to play.', '/listen'),
};

/* Every G Putnam Music song that can play. The list and its signed stream
   addresses come from k-kut.com/api/fm; audio streams from there and is never
   handed over as a file. GD, 2026-10-11: "Flagship uses all!" */
export const dynamic = 'force-dynamic';

type Feed = { tracks: Track[]; onRequest: Track[]; playlists: Playlist[]; packs: Packs | null };

async function tracks(): Promise<Feed> {
  try {
    const res = await fetch('https://www.k-kut.com/api/fm', {
      cache: 'no-store',
      headers: { 'User-Agent': 'GPM-flagship/1' },
    });
    if (!res.ok) return { tracks: [], onRequest: [], playlists: [], packs: null };
    const body = (await res.json()) as Partial<Feed>;
    return {
      tracks: (body.tracks ?? []).map(withDisplayTitle),
      onRequest: (body.onRequest ?? []).map(withDisplayTitle),
      playlists: body.playlists ?? [],
      /* Song packs (GD, 2026-12-17), priced by k-kut.com; none until that site sends the ladder. */
      packs: body.packs ?? null,
    };
  } catch {
    return { tracks: [], onRequest: [], playlists: [], packs: null };
  }
}

export default async function ListenPage({ searchParams }: { searchParams: Promise<{ song?: string | string[] }> }) {
  const asked = (await searchParams).song;
  const focus = typeof asked === 'string' && /^[0-9a-z]{6,40}$/i.test(asked) ? asked : undefined;
  const { tracks: list, onRequest, playlists, packs } = await tracks();
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      <Header />
      <section className="mx-auto max-w-3xl px-4 py-10">
        {/* A link to one song opens on that song: on a phone it is the first thing on the screen (GD, 2026-12-12). */}
        {focus ? null : (
          <>
            <h1 className="text-4xl font-black uppercase tracking-tight text-[#8B4513] md:text-6xl">Listen</h1>
            <p className="mt-2 text-sm font-bold uppercase tracking-[0.2em] text-[#5D4037]">
              {list.length} songs · tap to play
            </p>
          </>
        )}
        <div className={focus ? '' : 'mt-6'}>
          {list.length ? (
            <SongPlayer tracks={list} onRequest={onRequest} playlists={playlists} packs={packs} focus={focus} />
          ) : (
            <p className="rounded-2xl border border-[#8B4513]/20 bg-white p-6">
              The songs are loading slowly. Please refresh in a moment.
            </p>
          )}
        </div>
      </section>
      <Footer />
    </main>
  );
}
