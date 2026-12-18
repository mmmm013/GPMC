'use client';

import { useEffect, useState } from 'react';

/* After a song is paid for, Stripe brings the buyer back to the screen they
   bought it on with ?dl=<receipt>. GD, 2026-10-14: "DO NOT make users GO there
   ... User stays put." One song downloads right here. A song pack (GD,
   2026-12-17: "Yes, build the song packs") lists every song in it, each with
   its own Download button; k-kut.com asks Stripe on every tap. */
const RECEIPT = /^(cs_[A-Za-z0-9_]{10,200}|og_[a-f0-9]{32})$/;
const HAND_OVER = 'https://www.k-kut.com/api/song-download?session_id=';

type PackSong = { id: string; artist: string; title: string; downloadUrl: string };
type Info = { ok: boolean; pack?: boolean; name?: string; songs?: PackSong[] };

export default function DownloadReturn() {
  const [href, setHref] = useState<string | null>(null);
  const [pack, setPack] = useState<{ name: string; songs: PackSong[] } | null>(null);

  useEffect(() => {
    const dl = new URLSearchParams(window.location.search).get('dl') ?? '';
    if (!RECEIPT.test(dl)) return;
    const one = `${HAND_OVER}${encodeURIComponent(dl)}`;
    let gone = false;
    fetch(`https://www.k-kut.com/api/song-download/info?session_id=${encodeURIComponent(dl)}`, { cache: 'no-store' })
      .then((r) => r.json() as Promise<Info>)
      .catch(() => null)
      .then((info) => {
        if (gone) return;
        if (info?.ok && info.pack && info.songs?.length) {
          setPack({ name: info.name ?? 'Your songs', songs: info.songs });
          return;
        }
        /* One song, or the answer was slow: hand the one song over, as before. */
        setHref(one);
        window.location.assign(one);
      });
    return () => {
      gone = true;
    };
  }, []);

  if (pack) {
    return (
      <section className="mb-5 rounded-2xl border-2 border-[#8B4513]/40 bg-[#FFF8E1] p-4 text-[#2C2418]" aria-label="Your songs">
        <p className="text-base font-black">Thank you. Your {pack.songs.length} songs are yours to keep.</p>
        <p className="mt-1 text-sm">Tap each song to download it. Keep this page; the buttons work again any time.</p>
        <ul className="mt-3 divide-y divide-[#8B4513]/15 rounded-xl bg-white">
          {pack.songs.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black">{s.title}</p>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8B4513]">{s.artist}</p>
              </div>
              <a href={s.downloadUrl} className="shrink-0 rounded-full bg-[#FFD54F] px-3 py-2 text-xs font-black text-[#2A1506]">
                Download
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (!href) return null;
  return (
    <div className="mb-5 rounded-2xl border border-[#8B4513]/30 bg-[#FFF8E1] p-4 text-[#2C2418]">
      <p className="text-base font-black">Thank you — your song is downloading.</p>
      <p className="mt-1 text-sm">
        If it didn&apos;t start,{' '}
        <a href={href} className="font-black text-[#8B4513] underline">
          tap here to download it
        </a>
        . Keep this page; the link works again any time.
      </p>
    </div>
  );
}
