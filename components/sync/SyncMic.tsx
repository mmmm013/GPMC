'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Speak to search. GD, 2026-11-29: "Does the supervisor package include audio, command, and chat like we're
 * doing for them?" This is k-kut's own mic (k-kut components/VoiceControl.tsx, guarded there by
 * scripts/audit-voice-control-everywhere.mjs), carried over with the parts GD ruled, unchanged:
 *   - The mic opens ONLY when tapped. Never a wake word, never always listening. NOTHING IS EVER FORCED.
 *   - The beginner sees one line: "Say what you want."
 *   - The browser's own speech recognizer hears it. We keep no recording and send no audio anywhere.
 *   - A browser that cannot listen: the typing box gets the focus instead.
 * What is heard goes to the page as words (onHeard); "stop" and "pause" stop the music.
 */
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
  if (typeof window === 'undefined') return null;
  const W = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return W.SpeechRecognition ?? W.webkitSpeechRecognition ?? null;
}

export default function SyncMic({ onHeard, onType, onStop, size = 'big' }: { onHeard: (text: string) => void; onType: () => void; onStop?: () => void; size?: 'big' | 'small' }) {
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState('');
  const rec = useRef<Recognizer | null>(null);
  const clear = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      try {
        rec.current?.abort();
      } catch {
        /* already closed */
      }
    },
    [],
  );

  function say(text: string, ms = 3500) {
    setNote(text);
    if (clear.current) clearTimeout(clear.current);
    if (ms) clear.current = setTimeout(() => setNote(''), ms);
  }

  function tap() {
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
      say('This browser cannot listen. Type it instead.');
      onType();
      return;
    }
    try {
      const r = new R();
      r.lang = navigator.language || 'en-US';
      r.interimResults = false;
      r.continuous = false;
      r.maxAlternatives = 1;
      r.onresult = (e: any) => {
        const heard = String(e?.results?.[0]?.[0]?.transcript ?? '').trim();
        if (!heard) return say("I didn't catch that. Tap and try again.");
        if (/^(stop|pause|stop it|pause it|quiet|stop the music)\.?$/i.test(heard)) {
          onStop?.();
          return say('Stopped.');
        }
        say(`“${heard}”`);
        onHeard(heard);
      };
      r.onerror = (e: any) => {
        setListening(false);
        const why = String(e?.error ?? '');
        if (why === 'not-allowed' || why === 'service-not-allowed' || why === 'audio-capture') {
          say("The mic isn't available. You can type instead.");
          onType();
        } else if (why === 'no-speech') {
          say("I didn't hear anything. Tap and try again.");
        }
      };
      r.onend = () => setListening(false);
      rec.current = r;
      setNote('');
      setListening(true);
      r.start();
    } catch {
      setListening(false);
      onType();
    }
  }

  const dim = size === 'big' ? 'h-14 w-14' : 'h-11 w-11';
  return (
    <div data-voice-root className="relative shrink-0">
      {(listening || note) && (
        <div role="status" aria-live="polite" className={`absolute right-0 z-40 ${size === 'big' ? 'top-full mt-2' : 'bottom-full mb-2'} w-[min(17rem,calc(100vw-2rem))] rounded-2xl border border-[#8B4513]/40 bg-[#2C2418] px-4 py-3 text-[#F5E6D3] shadow-2xl`}>
          {listening && <p className="text-base font-black text-[#FFD54F]">Say what you want.</p>}
          {listening && <p className="text-xs opacity-80">Like: “thirty seconds, warm, hopeful”</p>}
          {note && <p className="text-sm font-bold">{note}</p>}
          {listening && <p className="mt-2 text-xs text-[#F5E6D3]/60">Your browser hears it. Nothing is recorded or kept.</p>}
        </div>
      )}
      <button
        type="button"
        onClick={tap}
        aria-label={listening ? 'Stop listening' : 'Speak'}
        aria-pressed={listening}
        className={`flex ${dim} items-center justify-center rounded-2xl border shadow-sm transition ${
          listening ? 'border-[#FFD54F] bg-[#FFD54F] text-[#2C2418]' : 'border-[#8B4513]/30 bg-white text-[#8B4513] hover:bg-[#FFE082]'
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      </button>
    </div>
  );
}
