'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePlayer } from './SyncPlayer';
import SaveButton from './SaveButton';
import SyncMic from './SyncMic';
import SyncChat from './SyncChat';
import { aboutLength, clock, lengthRange, parseLength, words, type Length, type Result } from '@/lib/sync/match';

/**
 * One screen, few taps: words (or, on Team and Studio, a scene described in words), mood buttons, and
 * "How long?". GD, 2026-11-29: "let's make it as simple and quick as we possibly can."
 */
const LENGTHS: { key: string; label: string; value: Length }[] = [
  { key: 'any', label: 'Any', value: null },
  { key: '15', label: ':15', value: { seconds: 15 } },
  { key: '30', label: ':30', value: { seconds: 30 } },
  { key: '60', label: ':60', value: { seconds: 60 } },
  { key: 'full', label: 'Full song', value: 'full' },
];

const keyOf = (l: Length) => (l === null ? 'any' : l === 'full' ? 'full' : LENGTHS.find((x) => x.value && x.value !== 'full' && x.value.seconds === l.seconds)?.key ?? 'other');

export default function Finder({ moods, findTheMoment }: { moods: string[]; findTheMoment: boolean }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [length, setLength] = useState<Length>(null);
  const [other, setOther] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [reached, setReached] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const player = usePlayer();
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [chat, setChat] = useState(false);

  const run = useCallback(
    async (q: { text: string; moods: string[]; length: Length }) => {
      const n = ++seq.current;
      setBusy(true);
      const r = await fetch('/api/sync/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...q, moment: findTheMoment }),
      }).catch(() => null);
      const b = r && r.ok ? ((await r.json()) as { results: Result[]; reached: string[] }) : { results: [], reached: [] };
      if (n !== seq.current) return;
      setResults(b.results);
      setReached(b.reached ?? []);
      setBusy(false);
    },
    [findTheMoment],
  );

  useEffect(() => {
    const t = setTimeout(() => run({ text, moods: picked, length }), 350);
    return () => clearTimeout(t);
  }, [text, picked, length, run]);

  /* The shortcut: "30 seconds, warm, hopeful" sets How long and the mood buttons from the same words. */
  const onType = (v: string) => {
    setText(v);
    if (!findTheMoment) return;
    const p = parseLength(v);
    if (p.length) {
      setLength(p.length);
      if (p.length !== 'full' && keyOf(p.length) === 'other') setOther(String(p.length.seconds));
    }
    const ws = words(p.rest);
    const hit = moods.filter((m) => ws.includes(m.toLowerCase()));
    if (hit.length) setPicked((cur) => [...new Set([...cur, ...hit])]);
  };

  /* Spoken words (every plan): "thirty seconds, warm, hopeful" sets How long and the mood buttons, and the
     rest becomes the search. */
  const onSpoken = (heard: string) => {
    const p = parseLength(heard);
    if (p.length) {
      setLength(p.length);
      setOther(p.length !== 'full' && keyOf(p.length) === 'other' ? String(p.length.seconds) : '');
    }
    const ws = words(p.rest);
    const hit = moods.filter((m) => ws.includes(m.toLowerCase()));
    if (hit.length) setPicked((cur) => [...new Set([...cur, ...hit])]);
    setText(findTheMoment ? heard : ws.filter((w) => !hit.some((m) => m.toLowerCase() === w)).join(' '));
  };

  const toggleMood = (m: string) => setPicked((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  const lk = keyOf(length);

  return (
    <div className="mx-auto max-w-5xl px-4">
      <label htmlFor="sync-q" className="mt-6 block text-sm font-bold uppercase tracking-[0.2em] text-[#5D4037]">
        {findTheMoment ? 'Find me the moment' : 'Search'}
      </label>
      <div className="mt-2 flex items-center gap-2">
        <input
          id="sync-q"
          ref={inputRef}
          value={text}
          onChange={(e) => onType(e.target.value)}
          placeholder={findTheMoment ? 'Describe the scene: “30 seconds, warm, hopeful, they finally come home”' : 'A word, a mood, a title'}
          className="min-w-0 flex-1 rounded-2xl border border-[#8B4513]/30 bg-white px-4 py-4 text-lg shadow-sm"
        />
        <SyncMic onHeard={onSpoken} onType={() => inputRef.current?.focus()} onStop={player.stop} />
      </div>
      {findTheMoment ? (
        <button type="button" onClick={() => setChat(true)} className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#2C2418] px-4 py-2 text-sm font-black text-[#FFD54F]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
          </svg>
          Talk it through
        </button>
      ) : (
        <p className="mt-1 text-xs text-[#5D4037]">Tap the mic and say it. Describing a whole scene, and talking it through, are part of Team and Studio.</p>
      )}
      {chat && <SyncChat onClose={() => setChat(false)} />}

      <div className="mt-4">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#5D4037]">How long?</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="How long">
          {LENGTHS.map((l) => (
            <button
              key={l.key}
              onClick={() => { setLength(l.value); setOther(''); }}
              aria-pressed={lk === l.key}
              className={`min-w-[4.5rem] rounded-2xl px-4 py-3 text-lg font-black ${lk === l.key ? 'bg-[#8B4513] text-[#F5E6D3]' : 'bg-white text-[#2C2418]'}`}
            >
              {l.label}
            </button>
          ))}
          <label className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${lk === 'other' ? 'bg-[#8B4513] text-[#F5E6D3]' : 'bg-white'}`}>
            <span className="text-sm font-bold">Other</span>
            <input
              inputMode="numeric"
              value={other}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                setOther(v);
                setLength(Number(v) > 0 ? { seconds: Number(v) } : null);
              }}
              placeholder="sec"
              aria-label="Other length in seconds"
              className="w-16 rounded-lg px-2 py-1 text-lg font-black text-[#2C2418]"
            />
          </label>
        </div>
        {length && length !== 'full' && (
          <p className="mt-1 text-sm text-[#5D4037]">
            {aboutLength(length.seconds)} ({Math.round(lengthRange(length.seconds)[0])} to {Math.round(lengthRange(length.seconds)[1])} seconds)
          </p>
        )}
      </div>

      <div className="mt-4">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#5D4037]">Mood and feel</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {moods.map((m) => (
            <button
              key={m}
              onClick={() => toggleMood(m)}
              aria-pressed={picked.includes(m)}
              className={`rounded-full px-4 py-2 text-sm font-bold ${picked.includes(m) ? 'bg-[#F4A340] text-[#2C2418]' : 'bg-white/80 text-[#5D4037]'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6" aria-live="polite">
        {reached.length > 0 && <p className="mb-2 text-sm text-[#5D4037]">Reading your scene as: {reached.join(' · ')}</p>}
        {busy && !results && <p>Searching…</p>}
        {results && (
          <p className="mb-3 text-sm font-bold text-[#5D4037]">
            {results.length ? `${results.length} song${results.length === 1 ? '' : 's'}` : 'Nothing fits yet. Try another length or fewer words.'}
          </p>
        )}
        <ul className="space-y-3">
          {(results ?? []).map((r) => (
            <li key={r.id} className="rounded-3xl bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/sync/track/${r.id}`} className="text-xl font-black text-[#8B4513] underline-offset-2 hover:underline">{r.title}</Link>
                <span className="text-sm font-bold text-[#5D4037]">{r.artist}</span>
              </div>
              <p className="mt-1 text-xs text-[#5D4037]">
                {r.writers?.length ? `Writers: ${r.writers.join('; ')}` : ''}
                {r.credit_note ? `${r.writers?.length ? ' · ' : ''}${r.credit_note}` : ''}
              </p>
              {(r.why.length > 0 || r.mood.length > 0) && (
                <p className="mt-1 text-xs">{r.why.length ? `Matches: ${r.why.join(', ')}` : r.mood.join(', ')}</p>
              )}
              <ul className="mt-3 space-y-2">
                {(r.pieces.length ? r.pieces : [{ kind: 'full' as const, label: 'Full song', first_line: null, start: 0, end: 0, length: 0 }]).map((p) => {
                  const key = `${r.id}:${p.start}:${p.end}`;
                  const on = player.now?.key === key;
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F5E6D3]/60 p-2">
                      <button
                        onClick={() => player.play({ key, trackId: r.id, title: r.title, label: p.label, start: p.start, end: p.kind === 'full' ? 0 : p.end })}
                        className={`rounded-full px-4 py-2 text-sm font-black ${on ? 'bg-[#2C2418] text-[#F5E6D3]' : 'bg-[#FFD54F]'}`}
                        aria-label={`${on ? 'Stop' : 'Play'} ${p.label}`}
                      >
                        {on ? 'Stop' : 'Play'}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold">
                          {p.label}
                          {p.kind !== 'full' && <span className="font-normal"> · {clock(p.length)} long · {clock(p.start)} to {clock(p.end)}</span>}
                        </div>
                        {p.first_line && <div className="truncate text-xs italic">“{p.first_line}”</div>}
                      </div>
                      <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
                        <SaveButton trackId={r.id} label={p.label} start={p.kind === 'full' ? null : p.start} end={p.kind === 'full' ? null : p.end} />
                        <Link
                          href={`/sync/license?track=${r.id}${p.kind === 'full' ? '' : `&start=${p.start}&end=${p.end}`}`}
                          className="rounded-full border border-[#8B4513]/40 px-3 py-2 text-xs font-bold"
                        >
                          License
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
