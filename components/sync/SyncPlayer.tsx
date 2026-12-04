'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { clock } from '@/lib/sync/match';
import AllHumanMark from '@/components/AllHumanMark';

/**
 * Plays one stretch of one song: from its start to its end, inside the full song's stream, then stops.
 * Stream only. There are no native audio controls (their menu can offer a download), no download
 * attribute, and no file address shown. A full file goes out only after a license is agreed, by
 * G Putnam Music, outside this tool.
 */
type Now = { key: string; title: string; label: string; start: number; end: number } | null;
type Ctx = { now: Now; at: number; loading: boolean; error: string; play: (p: { key: string; trackId: string; title: string; label: string; start: number; end: number }) => void; stop: () => void };

const PlayerCtx = createContext<Ctx | null>(null);
export const usePlayer = () => {
  const c = useContext(PlayerCtx);
  if (!c) throw new Error('SyncPlayer missing');
  return c;
};

export default function SyncPlayer({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [now, setNow] = useState<Now>(null);
  const [at, setAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const srcOf = useRef(new Map<string, string>());
  const want = useRef<Now>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    want.current = null;
    setNow(null);
    setLoading(false);
  }, []);

  const play: Ctx['play'] = useCallback(async ({ key, trackId, title, label, start, end }) => {
    const a = audio.current;
    if (!a) return;
    if (want.current?.key === key) return stop();
    setError('');
    const next = { key, title, label, start, end };
    want.current = next;
    setNow(next);
    setLoading(true);
    let src = srcOf.current.get(trackId);
    if (!src) {
      const r = await fetch(`/api/sync/stream?id=${encodeURIComponent(trackId)}`, { cache: 'no-store' }).catch(() => null);
      const body = r && r.ok ? ((await r.json()) as { src?: string }) : null;
      if (!body?.src) {
        setError('This song cannot play right now. Please try again in a moment.');
        setLoading(false);
        setNow(null);
        want.current = null;
        return;
      }
      src = body.src;
      srcOf.current.set(trackId, src);
    }
    if (want.current?.key !== key) return;
    const go = () => {
      a.currentTime = start;
      a.play().then(() => setLoading(false)).catch(() => {
        setLoading(false);
        setError('Tap play again to start.');
      });
    };
    if (a.src !== src) {
      a.src = src;
      a.addEventListener('loadedmetadata', go, { once: true });
      a.load();
    } else go();
  }, [stop]);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const tick = () => {
      setAt(a.currentTime);
      const w = want.current;
      if (w && w.end > 0 && a.currentTime >= w.end) stop();
    };
    const ended = () => stop();
    a.addEventListener('timeupdate', tick);
    a.addEventListener('ended', ended);
    return () => {
      a.removeEventListener('timeupdate', tick);
      a.removeEventListener('ended', ended);
    };
  }, [stop]);

  return (
    <PlayerCtx.Provider value={{ now, at, loading, error, play, stop }}>
      {children}
      <audio ref={audio} preload="none" controlsList="nodownload noplaybackrate" onContextMenu={(e) => e.preventDefault()} />
      {(now || error) && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#8B4513]/30 bg-[#2C2418] px-4 py-3 text-[#F5E6D3]" role="status">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            {now ? (
              <>
                <button onClick={stop} className="rounded-full bg-[#FFD54F] px-4 py-2 text-sm font-black text-[#2C2418]" aria-label="Stop">
                  Stop
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <div className="truncate text-sm font-bold">{now.title}</div>
                    <AllHumanMark className="flex-shrink-0" />
                  </div>
                  <div className="truncate text-xs opacity-80">
                    {now.label} · {clock(now.start)} to {clock(now.end)} · {loading ? 'starting…' : clock(Math.max(0, at - now.start))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 text-sm">{error}</div>
            )}
          </div>
        </div>
      )}
    </PlayerCtx.Provider>
  );
}
