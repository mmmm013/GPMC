"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import VoiceControl from "@/components/VoiceControl";

/**
 * MC-BOT's question box. GD, 2026-10-26: "Creat Q BOX ... DO IT, NOW!"
 *
 * One quiet button at the bottom of the page. It opens a box where a person
 * asks in their own words; app/api/ask-mc answers from the store's own records
 * or passes the question to Greg. On an Element's own page (?o=) it knows which
 * Element the person is looking at, so "which song is this from?" just works.
 *
 * Never on a gift: a gift is the only thing on a gift page (HideOnGift).
 *
 * ON GPUTNAMMUSIC.COM. The same corner as k-kut.com's components/AskMcBot.tsx, ported as is, so there is one
 * MC-BOT on every G Putnam Music site. It asks k-kut.com's own /api/ask-mc (the store's records live there,
 * and that route allows this site's origin), so the answers are the same answers, from one place, never a
 * copy (LLBP-005). Guard: scripts/audit-voice-control-everywhere.mjs.
 */
type Match = { title: string; tier: string; section: string; words: string; href: string };
type Reply = { answer: string; matches?: Match[]; link?: { label: string; href: string } };
type Turn = { q: string; r: Reply | null };

/* k-kut.com hides the corner only where a person RECEIVES something (a gift is the only thing on a gift page),
   on admin, and on a single ad. The same rule on this site:
     /k/ and /mkut/ and /hug/  an Element someone was sent, opened on its own link;
     /admin                    admin;
     /sync                     the music supervisors' own tool, which has its own mic and its own question box
                               (components/sync/SyncMic.tsx, SyncChat.tsx): one mic on a page, not two, and the
                               two audiences stay apart (scripts/audit-heroes-and-supervisors-apart.mjs).
   A prefix ending in "/" hides only the pages under it (/mkut alone just forwards to the creator). */
const HIDDEN = ["/k/", "/mkut/", "/hug/", "/admin", "/sync"];
const ASK = "https://www.k-kut.com/api/ask-mc";
const STARTERS = ["Which song is this from?", "What does a HUG cost?", "What is a TUG?", "Something for my mom"];

export default function AskMcBot({ site = "gputnammusic.com" }: { site?: string }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  if (HIDDEN.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)))) return null;

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setText("");
    setBusy(true);
    setTurns((t) => [...t, { q, r: null }]);
    let r: Reply;
    try {
      const o = new URLSearchParams(window.location.search).get("o") ?? "";
      const res = await fetch(ASK, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, o, site, page: window.location.pathname }),
      });
      const body = (await res.json().catch(() => null)) as Partial<Reply> | null;
      r = body?.answer ? (body as Reply) : { answer: "That didn't reach me. Please try again." };
    } catch {
      r = { answer: "That didn't reach me. Please try again." };
    }
    setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, r } : turn)));
    setBusy(false);
  }

  /* GD, 2026-11-27: "I want voice control on all the pages. I want it ever present." The mic lives in this
     same corner, beside this button -- one floating corner, not two. components/VoiceControl.tsx.
     GD, 2026-11-28, seeing "Ask MC-BOT" and the mic sitting over the words at the bottom of a phone screen: yes to
     making them smaller and moving them to the side. One compact bubble at the bottom-right EDGE: two small tabs
     flush to the screen edge, so they sit in the page margin, not over the text. Still 44px tall to tap, still on
     every page. Ruling: data/governance/MC-BOT-BUBBLE-TO-THE-SIDE-2026-11-28-V1.json (in k-kut).
     min-w-0: this site's app/globals.css gives every button a 44px minimum width, which would widen the tabs
     past the 36px he approved and back over the text. */
  if (!open) {
    return (
      <div data-mcbot-bubble className="fixed bottom-3 right-0 z-[70] flex flex-col items-end gap-1.5">
        <VoiceControl onType={() => setOpen(true)} onAsk={(q) => { setOpen(true); ask(q); }} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask MC-BOT"
          title="Ask MC-BOT"
          className="flex h-11 w-9 min-w-0 items-center justify-center rounded-l-full border border-r-0 border-[#D4A017]/70 bg-[#1A120B]/95 text-[#FFD36A] shadow-xl transition hover:bg-[#24180F]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-1 h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
            <path d="M9 11h.01M12 11h.01M15 11h.01" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="Ask MC-BOT"
      className="fixed bottom-3 right-2 z-[70] flex max-h-[min(34rem,calc(100vh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl border border-[#D4A017]/60 bg-[#1A120B] text-[#F5E6C8] shadow-2xl"
    >
      <header className="flex items-center justify-between border-b border-[#D4A017]/30 px-4 py-3">
        <p className="text-base font-black text-[#FFD36A]">Ask MC-BOT</p>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-sm font-black text-[#F5E6C8]/80 hover:text-white" aria-label="Close">
          Close
        </button>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-sm">
        {turns.length === 0 ? (
          <>
            <p>Ask me anything about the music, in your own words.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-[#D4A017]/40 px-3 py-1.5 text-xs font-bold hover:border-[#D4A017]">
                  {s}
                </button>
              ))}
            </div>
          </>
        ) : null}
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-8 rounded-xl bg-[#D4A017]/15 px-3 py-2 text-right font-bold">{t.q}</p>
            {t.r ? (
              <div className="mr-4 space-y-2 rounded-xl bg-black/30 px-3 py-2" role="status">
                <p>{t.r.answer}</p>
                {t.r.matches?.map((m) => (
                  <a key={m.href} href={m.href} className="block rounded-lg border border-[#D4A017]/30 px-3 py-2 hover:border-[#D4A017]">
                    <span className="text-xs font-black text-[#FFD36A]">{m.tier}{m.section ? ` · ${m.section}` : ""}</span>
                    <span className="mt-1 block text-xs">{m.words}</span>
                    <span className="mt-1 block text-xs font-black text-[#FFD36A]">Listen</span>
                  </a>
                ))}
                {t.r.link ? (
                  <a href={t.r.link.href} className="inline-block text-xs font-black text-[#FFD36A] underline">{t.r.link.label}</a>
                ) : null}
              </div>
            ) : (
              <p className="mr-4 text-[#F5E6C8]/70">MC-BOT is thinking…</p>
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
        className="flex gap-2 border-t border-[#D4A017]/30 p-3"
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Type your question"
          aria-label="Your question"
          className="min-w-0 flex-1 rounded-full border border-[#D4A017]/40 bg-black/40 px-4 py-2 text-base text-[#F5E6C8] placeholder:text-[#F5E6C8]/50"
        />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-[#FFD36A] px-4 py-2 text-sm font-black text-[#1A120B] disabled:opacity-50">
          Ask
        </button>
      </form>
    </section>
  );
}
