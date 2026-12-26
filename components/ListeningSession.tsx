'use client';
/**
 * ListeningSession — short pieces, shuffled (GD, 2026-11-29).
 *
 * "Let's do BLK ones and twos. Mix them up. So they're shorter pieces." / "Let's try just doing 10 seconds.
 * Let's have a better idea for user control."
 *
 * • Each piece plays 10 s from a proven BLK1 or BLK2 start (lib/listeningSession.ts), fading over the last 1 s.
 * • Pieces are shuffled across songs.
 * • The visitor stays in control: Pause/Play, Skip, Stop, and volume, all large and keyboard-reachable.
 *   Stop is remembered (localStorage) so it does not start again until they press Play.
 * • It gets out of the way: it stops when any other audio plays, when another player announces itself
 *   (stop-all-audio), or when the visitor clicks any other button or link on the page.
 * • If the browser blocks autoplay, one "Tap to listen" button is shown. No nagging.
 * • It never autoplays on checkout, sign-in or form pages.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { safePlay } from '@/lib/audio/safePlay';
import type { SessionPiece } from '@/lib/listeningSession';
import AllHumanMark from '@/components/AllHumanMark';

const PIECE_SECONDS = 10;
const FADE_SECONDS = 1;
const START_VOLUME = 0.35;
const STOP_KEY = 'gpm-listening-session-stopped';
const SOURCE = 'listening-session';
const NO_AUTOPLAY = /(checkout|buy|pay|sign-?in|sign-?up|login|join|contact|form|intake|download|admin|gift|kupid)/i;

type State = 'loading' | 'playing' | 'paused' | 'blocked' | 'stopped' | 'off';

function shuffle<T extends { id: string }>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  /* Avoid the same song twice in a row where the list allows it. */
  for (let i = 1; i < a.length; i++) {
    if (a[i].id === a[i - 1].id) {
      const k = a.findIndex((p, n) => n > i && p.id !== a[i - 1].id);
      if (k > 0) [a[i], a[k]] = [a[k], a[i]];
    }
  }
  return a;
}

function readStopped(): boolean {
  try {
    return window.localStorage.getItem(STOP_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStopped(v: boolean) {
  try {
    if (v) window.localStorage.setItem(STOP_KEY, '1');
    else window.localStorage.removeItem(STOP_KEY);
  } catch {
    /* private window or blocked storage: Stop still holds for this page */
  }
}

/* hideHeading: a page whose own <h1> already says "Listening session" (app/listening-session) keeps the
   label for screen readers only, so the words show once. */
export default function ListeningSession({ pieces, heading = 'Listening session', hideHeading = false }: { pieces: SessionPiece[]; heading?: string; hideHeading?: boolean }) {
  const rootRef = useRef<HTMLElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<SessionPiece[]>([]);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<State>('loading');
  const [volume, setVolume] = useState(START_VOLUME);
  const volumeRef = useRef(START_VOLUME);
  const stateRef = useRef<State>('loading');
  stateRef.current = state;
  const piece = queue[index];

  /* Shuffle on the client only, so the server and the first render agree. */
  useEffect(() => {
    setQueue(shuffle(pieces));
  }, [pieces]);

  const start = useCallback(
    async (p: SessionPiece, auto: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.volume = volumeRef.current;
      if (audio.dataset.src !== p.src) {
        audio.src = p.src;
        audio.dataset.src = p.src;
      }
      const seek = () => {
        try {
          audio.currentTime = p.start;
        } catch {
          /* seek once metadata arrives */
        }
      };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, { once: true });
      window.dispatchEvent(new CustomEvent('stop-all-audio', { detail: { source: SOURCE } }));
      const result = await safePlay(audio, auto ? 'ListeningSession-autoplay' : 'ListeningSession-play', { key: p.key });
      if (result.ok) setState('playing');
      else setState(result.error?.name === 'NotAllowedError' ? 'blocked' : 'paused');
    },
    [],
  );

  /* First piece: autoplay unless the visitor pressed Stop before, or this is a page that must not be interrupted. */
  useEffect(() => {
    if (!queue.length || stateRef.current !== 'loading') return;
    if (readStopped()) {
      setState('stopped');
      return;
    }
    if (NO_AUTOPLAY.test(window.location.pathname)) {
      setState('off');
      return;
    }
    start(queue[0], true);
  }, [queue, start]);

  /* GD, 2026-11-30: "We want the first touch anywhere on the page starts music." Phones refuse sound until the
     visitor touches the page, so when autoplay is refused ('blocked'), the visitor's FIRST touch anywhere starts the
     session. A touch on another link or button is theirs and is left alone (the halt listener below handles it). */
  useEffect(() => {
    if (state !== 'blocked' || !queue.length) return;
    const onFirst = (e: Event) => {
      const t = e.target as Element | null;
      if (t?.closest('a, button, [role="button"], input, select, textarea, audio, video')) return;
      cleanup();
      if (stateRef.current === 'blocked') start(queue[0], false);
    };
    const types = ['pointerdown', 'touchend', 'keydown'] as const;
    const cleanup = () => types.forEach((t) => document.removeEventListener(t, onFirst, true));
    types.forEach((t) => document.addEventListener(t, onFirst, true));
    return cleanup;
  }, [state, queue, start]);

  const next = useCallback(() => {
    if (!queue.length) return;
    const n = (index + 1) % queue.length;
    setIndex(n);
    start(queue[n], false);
  }, [index, queue, start]);

  /* Ten seconds from the start, with a one-second fade at the end. */
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !piece) return;
    const onTime = () => {
      if (stateRef.current !== 'playing') return;
      const played = audio.currentTime - piece.start;
      if (played < -0.5) return; // still seeking
      const left = PIECE_SECONDS - played;
      if (left <= 0) {
        audio.pause();
        audio.volume = volumeRef.current;
        next();
        return;
      }
      audio.volume = left < FADE_SECONDS ? volumeRef.current * Math.max(0, left / FADE_SECONDS) : volumeRef.current;
    };
    const onEnded = () => next();
    const onError = () => {
      if (stateRef.current === 'playing') next();
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [piece, next]);

  /* Get out of the way: any other audio, any other player, any other button or link. */
  useEffect(() => {
    const halt = () => {
      if (stateRef.current === 'playing' || stateRef.current === 'blocked') {
        audioRef.current?.pause();
        setState('off');
      }
    };
    const onStopAll = (e: Event) => {
      if ((e as CustomEvent).detail?.source !== SOURCE) halt();
    };
    const onPlay = (e: Event) => {
      if (e.target !== audioRef.current) halt();
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || rootRef.current?.contains(t)) return;
      if (t.closest('a, button, [role="button"], input, select, textarea, audio, video')) halt();
    };
    window.addEventListener('stop-all-audio', onStopAll);
    document.addEventListener('play', onPlay, true);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('stop-all-audio', onStopAll);
      document.removeEventListener('play', onPlay, true);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  const playPause = () => {
    const audio = audioRef.current;
    if (!audio || !piece) return;
    if (state === 'playing') {
      audio.pause();
      setState('paused');
      return;
    }
    writeStopped(false);
    if (state === 'paused') {
      window.dispatchEvent(new CustomEvent('stop-all-audio', { detail: { source: SOURCE } }));
      safePlay(audio, 'ListeningSession-resume', { key: piece.key }).then((r) => setState(r.ok ? 'playing' : 'paused'));
    } else {
      start(piece, false);
    }
  };

  const stop = () => {
    audioRef.current?.pause();
    writeStopped(true);
    setState('stopped');
  };

  const onVolume = (e: ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    volumeRef.current = v;
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  };

  if (!pieces.length) return null;

  const btn =
    'rounded-full px-6 py-3 text-lg font-black shadow focus:outline-none focus-visible:ring-4 focus-visible:ring-[#8B4513]/50';
  const playing = state === 'playing';
  const idle = state === 'stopped' || state === 'off' || state === 'blocked' || state === 'loading';

  return (
    <section
      ref={rootRef}
      aria-label={heading}
      className="mx-auto mt-10 max-w-xl rounded-3xl bg-white/80 p-6 text-left shadow-lg ring-1 ring-[#8B4513]/20"
    >
      <audio ref={audioRef} preload="none" playsInline />
      {!hideHeading && <p className="text-sm font-black uppercase tracking-[0.2em] text-[#8B4513]">{heading}</p>}
      <p className="mt-1 text-sm text-[#5D4037]">Ten seconds from each song, mixed up.</p>

      {idle ? (
        <button type="button" onClick={playPause} className={`${btn} mt-5 bg-[#FFD54F] text-[#2A1506] hover:bg-[#FFE082]`}>
          ▶ Tap to listen
        </button>
      ) : (
        <>
          <p className="mt-4 text-2xl font-black leading-tight text-[#2C2418]" aria-live="polite">
            {piece?.title}
            <span className="block text-base font-bold text-[#5D4037]">{piece?.artist}</span>
          </p>
          <Link href="/listen" className="mt-2 inline-block font-bold text-[#8B4513] underline underline-offset-4">
            Hear the whole song
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={playPause}
              aria-label={playing ? 'Pause' : 'Play'}
              className={`${btn} bg-[#FFD54F] text-[#2A1506] hover:bg-[#FFE082]`}
            >
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            <button type="button" onClick={next} aria-label="Skip to the next piece" className={`${btn} bg-[#F5E6D3] text-[#2A1506]`}>
              ⏭ Skip
            </button>
            <button type="button" onClick={stop} aria-label="Stop the listening session" className={`${btn} bg-[#3B1E12] text-white`}>
              ■ Stop
            </button>
          </div>
          <label className="mt-5 flex items-center gap-3 text-sm font-bold text-[#5D4037]">
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={onVolume}
              aria-label="Volume"
              className="w-40 accent-[#8B4513]"
            />
          </label>
          {piece ? <AllHumanMark /> : null}
        </>
      )}
    </section>
  );
}
