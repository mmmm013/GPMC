'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import SyncMic from './SyncMic';
import { usePlayer } from './SyncPlayer';
import { clock, type Result } from '@/lib/sync/match';
import { EMPTY, type ChatState } from '@/lib/sync/chat';

/**
 * Find me the moment, as a conversation (Team and Studio). The same box as MC-BOT's on k-kut
 * (k-kut components/AskMcBot.tsx): a question, an answer from the catalogue's own records, the matches
 * under it, a typing line and the mic. Here it keeps the search between turns, so "shorter",
 * "more upbeat" and "no vocals at the start" change the last answer instead of starting over.
 */
type Turn = { q: string; r: { answer: string; understood: string[]; results: Result[] } | null };
const STARTERS = ['30 seconds, warm, hopeful', 'Shorter', 'More upbeat', 'No vocals at the start'];

export default function SyncChat({ onClose }: { onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const state = useRef<ChatState>({ ...EMPTY });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const player = usePlayer();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [turns]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setTurns((t) => [...t, { q, r: null }]);
    let r: Turn['r'];
    try {
      const res = await fetch('/api/sync/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: q, state: state.current }) });
      const b = await res.json();
      if (!res.ok || !b.answer) throw new Error('no');
      state.current = b.state;
      r = { answer: b.answer, understood: b.understood ?? [], results: b.results ?? [] };
    } catch {
      r = { answer: "That didn't reach me. Please try again.", understood: [], results: [] };
    }
    setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, r } : turn)));
    setBusy(false);
  }

  return (
    <section
      role="dialog"
      aria-label="Find me the moment"
      className="fixed inset-x-2 bottom-20 top-20 z-[60] flex flex-col rounded-3xl border border-[#8B4513]/40 bg-[#2C2418] text-[#F5E6D3] shadow-2xl md:inset-x-auto md:right-4 md:top-auto md:h-[70vh] md:w-[28rem]"
    >
      <header className="flex items-center justify-between border-b border-[#F5E6D3]/15 px-4 py-3">
        <div>
          <p className="text-base font-black text-[#FFD54F]">Find me the moment</p>
          <p className="text-xs opacity-70">Describe the scene. Then say “shorter”, “more upbeat”…</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm font-black opacity-80 hover:opacity-100" aria-label="Close">
          Close
        </button>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-sm">
        {turns.length === 0 && (
          <>
            <p>Tell me about your scene, in your own words. I'll find the sections that fit, with start and end times.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-[#FFD54F]/40 px-3 py-1.5 text-xs font-bold hover:border-[#FFD54F]">
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-8 rounded-xl bg-[#FFD54F]/15 px-3 py-2 text-right font-bold">{t.q}</p>
            {t.r ? (
              <div className="mr-2 space-y-2 rounded-xl bg-black/30 px-3 py-2" role="status">
                {t.r.understood.length > 0 && <p className="text-xs opacity-70">Got it: {t.r.understood.join(' · ')}</p>}
                <p>{t.r.answer}</p>
                {t.r.results.map((m) => {
                  const p = m.pieces[0];
                  const full = !p || p.kind === 'full';
                  const key = `${m.id}:${p?.start ?? 0}:${p?.end ?? 0}`;
                  const on = player.now?.key === key;
                  return (
                    <div key={m.id} className="flex items-center gap-2 rounded-lg border border-[#FFD54F]/25 px-2 py-2">
                      <button
                        type="button"
                        onClick={() => player.play({ key, trackId: m.id, title: m.title, label: p?.label ?? 'Full song', start: p?.start ?? 0, end: full ? 0 : p.end })}
                        className={`rounded-full px-3 py-1.5 text-xs font-black ${on ? 'bg-[#F5E6D3] text-[#2C2418]' : 'bg-[#FFD54F] text-[#2C2418]'}`}
                        aria-label={`${on ? 'Stop' : 'Play'} ${m.title}`}
                      >
                        {on ? 'Stop' : 'Play'}
                      </button>
                      <Link href={`/sync/track/${m.id}`} className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-black text-[#FFD54F]">{m.title}</span>
                        <span className="block truncate text-xs">
                          {p?.label ?? 'Full song'}
                          {!full ? ` · ${clock(p.length)} · ${clock(p.start)} to ${clock(p.end)}` : ''}
                        </span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mr-4 opacity-70">Looking…</p>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="flex items-center gap-2 border-t border-[#F5E6D3]/15 p-3"
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Describe the scene, or say “shorter”"
          aria-label="Your words"
          className="min-w-0 flex-1 rounded-full border border-[#FFD54F]/40 bg-black/40 px-4 py-2 text-base text-[#F5E6D3] placeholder:text-[#F5E6D3]/50"
        />
        <SyncMic size="small" onHeard={(h) => ask(h)} onType={() => inputRef.current?.focus()} onStop={player.stop} />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-[#FFD54F] px-4 py-2 text-sm font-black text-[#2C2418] disabled:opacity-50">
          Ask
        </button>
      </form>
    </section>
  );
}
