"use client";

import { useEffect, useRef, useState } from "react";

/* VOICE ON EVERY PAGE. GD, 2026-11-27: "I want voice control on all the pages. I want it ever present.
 * So change whatever's on there right now."
 *
 * And, the same day: "You need to make this as simple as possible. ... Even if it's advanced level and
 * beginner level." So the beginner sees ONE mic and ONE line -- "Say what you want." -- and nothing else.
 * What can be said is shown only when a person asks for it ("help", "what can I say").
 *
 * It sits inside the Ask MC-BOT corner (components/AskMcBot.tsx), beside that button, so there is one
 * floating corner on the page, not two. Anything that is not a command goes to /find or to MC-BOT.
 *
 *   - The mic opens ONLY when tapped. Never a wake word, never always listening. NOTHING IS EVER FORCED.
 *   - The browser's own speech recognizer hears it. We keep no recording and send no audio anywhere.
 *   - A browser that cannot listen: the mic opens MC-BOT's box to type in instead.
 *
 * Patterns read before building (LLBP-018): components/VoiceHold.tsx (Thanksgiving table, hold to talk)
 * and gpmc's components/PersistentPlayer.tsx (play / pause / next by voice, never mounted).
 * Guard: scripts/audit-voice-control-everywhere.mjs.
 *
 * ON GPUTNAMMUSIC.COM. The same mic as k-kut.com's components/VoiceControl.tsx, ported as is. What differs:
 *   - The store's places (Weddings, Themes, Offers, Find ...) live on k-kut.com, so they go there by full
 *     address. Home, Heroes, Privacy and Terms are this site's own pages.
 *   - No holiday places here. k-kut.com keeps the holiday windows (its lib/datedContent); a second copy here
 *     would drift (LLBP-005). "Christmas" said here is looked for in the store (/find), and "holidays" opens
 *     the store's Holidays page, which is not dated.
 */

export type VoiceIntent =
  | { kind: "go"; href: string; label: string }
  | { kind: "find"; q: string }
  | { kind: "ask"; q: string }
  | { kind: "player"; action: "play" | "pause" | "next" | "again" }
  | { kind: "send" }
  | { kind: "help" };

/* Places a person can name. Buyer words only. The store's pages are on k-kut.com. */
const STORE = "https://www.k-kut.com";
const PLACES: { href: string; label: string; says: string[] }[] = [
  { href: "/", label: "Home", says: ["home", "home page", "the start", "main page", "front page"] },
  { href: `${STORE}/holiday`, label: "Holidays", says: ["holiday", "holidays"] },
  { href: `${STORE}/wedding`, label: "Weddings", says: ["wedding", "weddings"] },
  { href: `${STORE}/romance`, label: "Romance", says: ["romance", "love songs"] },
  { href: `${STORE}/themes`, label: "Themes", says: ["themes", "theme"] },
  { href: "/heroes", label: "Heroes", says: ["heroes", "hero"] },
  { href: `${STORE}/personal`, label: "Personal", says: ["personal"] },
  { href: `${STORE}/hug`, label: "Offers", says: ["offers", "hugs", "hug"] },
  { href: `${STORE}/tug`, label: "Lines", says: ["tugs", "tug", "lines"] },
  { href: `${STORE}/motivation`, label: "Ready to send", says: ["ready to send"] },
  { href: `${STORE}/find`, label: "Find", says: ["find", "search"] },
  { href: "/privacy", label: "Privacy", says: ["privacy"] },
  { href: "/terms", label: "Terms", says: ["terms"] },
];

const PLAYER: { action: "play" | "pause" | "next" | "again"; says: string[] }[] = [
  { action: "again", says: ["again", "play it again", "play again", "replay", "one more time", "start over", "from the top"] },
  { action: "pause", says: ["pause", "stop", "pause it", "stop it", "hold on", "quiet", "stop the music", "pause the music"] },
  { action: "next", says: ["next", "next one", "skip", "skip it", "skip this"] },
  { action: "play", says: ["play", "play it", "play this", "resume", "start", "play the music", "play the song"] },
];

function placeFor(words: string) {
  const w = words.replace(/^(the|my)\s+/, "").replace(/\s+(page|section)$/, "").trim();
  return PLACES.find((p) => p.says.includes(w)) ?? null;
}

/** What a person meant, from what the recognizer heard. Pure, so it can be checked without a mic. */
export function readIntent(heard: string): VoiceIntent | null {
  const s = heard
    .toLowerCase()
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(ok(ay)? |hey |please |can you |could you |would you |i want to |i'd like to |i would like to |let's )+/, "")
    .replace(/ please$/, "")
    .trim();
  if (!s) return null;

  if (/^(help|what can i say|what can you do|what do i say|how does this work|more options|advanced)\b/.test(s)) {
    return { kind: "help" };
  }

  /* "next" on a page with no player still means the player; act() says there's nothing playing. */
  for (const p of PLAYER) if (p.says.includes(s)) return { kind: "player", action: p.action };

  if (/^send( (this|it|that|this one|that one|one))?\b/.test(s)) return { kind: "send" };

  const nav = s.match(/^(?:go back to|go to|go|show me|show|open|take me to|bring me to|visit)\s+(.+)$/);
  if (nav) {
    const place = placeFor(nav[1]);
    if (place) return { kind: "go", href: place.href, label: place.label };
  }
  const bare = placeFor(s);
  if (bare) return { kind: "go", href: bare.href, label: bare.label };

  const find = s.match(
    /^(?:find me|find|search for|search|look for|look up|i'm looking for|im looking for|show me|show|something for|something about|songs about|a song about|music for)\s+(.+)$/,
  );
  if (find) {
    const q = find[1].replace(/^(a |an |the |some |songs about |something about |something for |music for )/, "").trim();
    if (q) return { kind: "find", q };
  }

  if (/^(what|how|who|why|where|when|which|is|are|does|do|can|could|will)\b/.test(s) && s.includes(" ")) {
    return { kind: "ask", q: heard.trim() };
  }

  return { kind: "find", q: s };
}

type Recognizer = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function recognizerClass(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return W.SpeechRecognition ?? W.webkitSpeechRecognition ?? null;
}

function media(): HTMLMediaElement[] {
  return Array.from(document.querySelectorAll<HTMLMediaElement>("audio, video")).filter((m) => !m.closest("[data-voice-root]"));
}

function visible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** The page's own "Send" for the Element on screen: a marked one first, else the visible Send nearest the middle. */
function sendButton(): HTMLElement | null {
  const marked = document.querySelector<HTMLElement>('[data-voice="send"]');
  if (marked) return marked;
  const all = Array.from(document.querySelectorAll<HTMLElement>("a[href], button")).filter(
    (el) => !el.closest("[data-voice-root]") && !el.closest('[role="dialog"]') && /^\s*send\b/i.test(el.textContent ?? "") && visible(el),
  );
  if (!all.length) return null;
  const mid = window.innerHeight / 2;
  const dist = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.abs(r.top + r.height / 2 - mid);
  };
  return all.sort((a, b) => dist(a) - dist(b))[0];
}

/** The page's own "Next" control, if it has one. */
function nextButton(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>("button, a[href]")).find(
      (el) =>
        !el.closest("[data-voice-root]") &&
        visible(el) &&
        /^\s*next\b/i.test(el.getAttribute("aria-label") ?? el.textContent ?? ""),
    ) ?? null
  );
}

export default function VoiceControl({
  onType,
  onAsk,
}: {
  /** Open MC-BOT's box to type in: the way in where a browser cannot listen. */
  onType: () => void;
  /** Hand a question to MC-BOT. */
  onAsk: (q: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState("");
  const [help, setHelp] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const lastPlayed = useRef<HTMLMediaElement | null>(null);
  const clear = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Remember what played last, so "pause" and "again" act on the thing the person was hearing. */
  useEffect(() => {
    const onPlay = (e: Event) => {
      if (e.target instanceof HTMLMediaElement) lastPlayed.current = e.target;
    };
    document.addEventListener("play", onPlay, true);
    return () => {
      document.removeEventListener("play", onPlay, true);
      try {
        rec.current?.abort();
      } catch {
        /* already closed */
      }
    };
  }, []);

  function say(text: string, ms = 3500) {
    setNote(text);
    if (clear.current) clearTimeout(clear.current);
    if (ms) clear.current = setTimeout(() => setNote(""), ms);
  }

  function playIt(m: HTMLMediaElement) {
    m.play().catch(() => say("Tap play on the page to start it."));
  }

  function act(intent: VoiceIntent | null, heard: string) {
    if (!intent) {
      say("I didn't catch that. Tap and try again.");
      return;
    }
    switch (intent.kind) {
      case "help":
        setHelp(true);
        setNote("");
        return;
      case "go":
        say(`Going to ${intent.label}…`, 0);
        window.location.assign(intent.href);
        return;
      case "find":
        say(`Looking for “${intent.q}”…`, 0);
        window.location.assign(`${STORE}/find?q=${encodeURIComponent(intent.q)}`);
        return;
      case "ask":
        setNote("");
        onAsk(heard);
        return;
      case "send": {
        const b = sendButton();
        if (!b) {
          say("There's nothing to send on this page. Say what you're looking for.");
          return;
        }
        b.scrollIntoView({ block: "center", behavior: "smooth" });
        say("Sending…");
        b.click();
        return;
      }
      case "player": {
        const all = media();
        const playing = all.filter((m) => !m.paused);
        const current = playing[0] ?? (lastPlayed.current && all.includes(lastPlayed.current) ? lastPlayed.current : all[0]);
        if (!current) {
          say("Nothing to play on this page.");
          return;
        }
        if (intent.action === "pause") {
          playing.forEach((m) => m.pause());
          say("Paused.");
        } else if (intent.action === "play") {
          playIt(current);
          say("Playing.");
        } else if (intent.action === "again") {
          current.currentTime = 0;
          playIt(current);
          say("From the top.");
        } else {
          const own = nextButton();
          if (own) {
            own.click();
          } else {
            const i = all.indexOf(current);
            const after = all[i + 1];
            if (!after) {
              say("That was the last one on this page.");
              return;
            }
            current.pause();
            playIt(after);
          }
          say("Next.");
        }
        return;
      }
    }
  }

  function tap() {
    setHelp(false);
    if (listening) {
      try {
        rec.current?.stop();
      } catch {
        /* already closed */
      }
      return;
    }
    const R = recognizerClass();
    if (!R) {
      /* No speech recognition in this browser: type it to MC-BOT instead. */
      onType();
      return;
    }
    try {
      const r = new R();
      r.lang = navigator.language || "en-US";
      r.interimResults = false;
      r.continuous = false;
      r.maxAlternatives = 3;
      r.onresult = (e: any) => {
        const alts: string[] = [];
        for (let i = 0; i < (e?.results?.[0]?.length ?? 0); i += 1) alts.push(String(e.results[0][i]?.transcript ?? ""));
        const heard = alts[0] ?? "";
        /* A room is loud: prefer an alternative that is a clear command over the browser's top guess. */
        const firm = alts.map((a) => readIntent(a)).find((i) => i && i.kind !== "find" && i.kind !== "ask");
        act(firm ?? readIntent(heard), heard);
      };
      r.onerror = (e: any) => {
        setListening(false);
        const why = String(e?.error ?? "");
        if (why === "not-allowed" || why === "service-not-allowed" || why === "audio-capture") {
          say("The mic isn't available. You can type instead.");
          onType();
        } else if (why === "no-speech") {
          say("I didn't hear anything. Tap and try again.");
        }
      };
      r.onend = () => setListening(false);
      rec.current = r;
      setNote("");
      setListening(true);
      r.start();
    } catch {
      setListening(false);
      onType();
    }
  }

  const open = listening || help || Boolean(note);

  return (
    <div data-voice-root className="relative">
      {open ? (
        <div
          role="status"
          aria-live="polite"
          className="absolute bottom-full right-0 mb-2 w-[min(17rem,calc(100vw-2rem))] rounded-2xl border border-[#D4A017]/60 bg-[#1A120B] px-4 py-3 text-[#F5E6C8] shadow-2xl"
        >
          {listening ? <p className="text-base font-black text-[#FFD36A]">Say what you want.</p> : null}
          {note ? <p className="text-sm font-bold">{note}</p> : null}
          {help ? (
            <div className="space-y-1 text-sm">
              <p className="font-black text-[#FFD36A]">You can say:</p>
              <p>“Go to Weddings” · “Home”</p>
              <p>“Find I miss you”</p>
              <p>“Play” · “Pause” · “Next” · “Again”</p>
              <p>“Send this”</p>
              <p>Or ask a question.</p>
              <button type="button" onClick={() => setHelp(false)} className="mt-1 text-xs font-black text-[#FFD36A] underline">
                Close
              </button>
            </div>
          ) : null}
          {listening || help ? (
            <p className="mt-2 text-xs text-[#F5E6C8]/60">Your browser hears it. Nothing is recorded or kept.</p>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={tap}
        aria-label={listening ? "Stop listening" : "Speak"}
        aria-pressed={listening}
        /* GD, 2026-11-28: the corner covered body text on a phone -- smaller, and to the side. A compact tab on the
           right edge (44px tall, the reachable tap height), its open side flush to the screen edge. */
        className={`flex h-11 w-9 min-w-0 items-center justify-center rounded-l-full border border-r-0 shadow-xl transition ${
          listening
            ? "border-[#FFD36A] bg-[#FFD36A] text-[#1A120B]"
            : "border-[#D4A017]/70 bg-[#1A120B]/95 text-[#FFD36A] hover:bg-[#24180F]"
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-1 h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      </button>
    </div>
  );
}
