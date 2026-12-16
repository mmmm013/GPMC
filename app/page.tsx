import type { Metadata } from 'next';
import { Fragment } from 'react';
import RiffRunsBanner from '@/components/RiffRunsBanner';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import FreeSendStrip from '@/components/FreeSendStrip';
import ChristmasStrip from '@/components/ChristmasStrip';
import ListeningSession from '@/components/ListeningSession';
import { sessionPieces } from '@/lib/listeningSession';
import { HUMAN_VOICE_PROMISE } from '@/lib/humanVoicePromise';
import { shareCard } from '@/lib/shareCard';

/**
 * HOME. GD, 2026-10-11, "do A": point the home page at Listen with one line.
 * The previous home page (an internal explainer) is kept, unrouted, in
 * app/page.before-listen-home.tsx.
 */
// GD, 2026-10-21, "Both": a Halloween banner pointing at the free games.
// It drops itself after Halloween.
const HALLOWEEN_ENDS = Date.parse('2026-11-01T12:00:00Z');
export const revalidate = 3600;

/* The home page's own card: his heading and his approved words, so a pasted home link never looks like
   any other page's (k-kut LLBP-049). */
export const metadata: Metadata = shareCard(
  'Songs for Mo-MEANTs · G Putnam Music',
  `Tap to listen. ${HUMAN_VOICE_PROMISE}`,
  '/',
);

/* The cards under the heading turn over daily (GD, 2026-12-16): the same cards, a different one first each day, by
   the Chicago date so the whole day shows one order. */
function dailyOrder<T>(items: T[]): T[] {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
  const day = Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000);
  const k = ((day % items.length) + items.length) % items.length;
  return [...items.slice(k), ...items.slice(0, k)];
}

export default async function HomePage() {
  const showHalloween = Date.now() < HALLOWEEN_ENDS;
  /* GD, 2026-11-29: a listening session on arrival. Ten seconds from each proven BLK1/BLK2 start, mixed up;
     the visitor can pause, skip or stop it (components/ListeningSession.tsx). */
  const pieces = await sessionPieces('gpm');
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      {/* GD, 2026-12-04: "Put at the very top of every front page." First thing under the seasonal band. */}
      <ChristmasStrip />
      <Header />
      <section className="mx-auto max-w-3xl px-6 py-24 text-center">
        {/* GD, 2026-11-28: "go back to the tan ... Get back to the regular background, light tan. And
            change the heading to Songs for Moments. And spell it M-O dash, then capital M, capital E,
            capital A, capital N, capital T, small case s. Tap to listen."
            His own spelling of his own heading: this one heading may show MEANTs
            (docs/governance/HOME-HEADING-AND-TAN-2026-11-28.md). */}
        <h1 className="text-4xl font-black leading-tight text-[#8B4513] md:text-6xl">
          {/* "Mo-MEANTs." stays on one line: on a phone the hyphen broke it into "Mo-" / "MEANTs". */}
          Songs for <span className="whitespace-nowrap">Mo-MEANTs.</span> Tap to listen.
        </h1>
        {/* GD, 2026-11-27: "Yes, as is." His words, exactly (lib/humanVoicePromise.ts), as /about has them. */}
        <p data-human-voice-promise className="mt-4 text-base font-bold leading-6 text-[#5D4037]">
          {HUMAN_VOICE_PROMISE}
        </p>
        {/* GD, 2026-11-30: one listen button, not two. The separate "Listen" link that sat here is gone; the
            listening session below starts on the visitor's first touch anywhere on the page. */}
        <ListeningSession pieces={pieces} />
        {/* GD, 2026-12-16: "Change that feature top spot. Make that rotational daily" / "apply this to ... the flagship
            too." His heading, his human-voice words and the listening session stay first; the cards under them take
            turns being first, one turn a day (Chicago date). */}
        {dailyOrder([
          { key: "sentimeants", node: (
            <>
            {/*
              GD, 2026-11-13: "we need to get a link, a very opulent link, on the Gputnam Music site on the
              landing page, alerting people to the opportunity to send a sentiment ... people are going to
              Gputnam Music and you don't even see anything about MEANTs." Wording approved; "Replace it":
              this card takes the place of the small outlined "Send a HUG" button that used to sit beside
              Listen. Prices are the three live tiers (k-kut config/payment-links.json). The card goes to the
              one page that takes money.
            */}
            <a
              href="https://www.k-kut.com/motivation"
              className="mt-12 block rounded-3xl bg-[#3B1E12] px-7 py-8 text-left text-white shadow-2xl ring-1 ring-[#FFD54F]/40 hover:bg-[#4A2617]"
            >
              <span className="block text-sm font-black uppercase tracking-[0.25em] text-[#FFD54F]">
                New · SentiMEANTs
              </span>
              <span className="mt-2 block text-3xl font-black leading-tight md:text-4xl">
                Send a feeling, not a card.
              </span>
              <span className="mt-4 block text-lg leading-relaxed text-white/90">
                A moment of a real song, chosen for exactly what you mean, sent privately to one person. They
                tap. They hear it. No app, no sign-in, nothing to download.
              </span>
              <span className="mt-4 block text-base font-bold text-[#FFE082]">
                A single sung word $1.99 · a line $4.99 · a whole verse or chorus $7.99
              </span>
              <span className="mt-6 inline-block rounded-full bg-[#FFD54F] px-8 py-3 text-xl font-black text-[#2A1506] shadow-lg">
                Send one now →
              </span>
            </a>
            </>
          ) },
          { key: "free-send", node: (
            <>
            {/* GD, 2026-11-26: a free HUG or TUG to send, use and lose. Shows only while k-kut.com says it is open. */}
            <FreeSendStrip />
            </>
          ) },
          { key: "riff-runs", node: (
            <>
            <RiffRunsBanner />
            </>
          ) },
          { key: "four-pe", node: (
            <>
            {/* GD, 2026-12-09: "The only cards I leave around are gputnammusic.com ... They can go to gputnammusic.com and
                see a thing right off the bat for 4PE." / "Put all three live." The music lane leads to the business lane,
                2gdp.com, where 4PE lives. */}
            <a
              href="https://2gdp.com"
              className="mt-12 block rounded-3xl bg-[#14253d] px-7 py-8 text-left text-white shadow-2xl ring-1 ring-[#f2b84b]/40 hover:bg-[#1d3456]"
            >
              <span className="block text-sm font-black uppercase tracking-[0.25em] text-[#f2b84b]">For your business · 4PE</span>
              <span className="mt-2 block text-3xl font-black leading-tight md:text-4xl">Own a small business?</span>
              <span className="mt-4 block text-lg leading-relaxed text-white/90">
                4PE takes the paperwork you dread off your plate and runs it your way, every time. The first job is free.
                Nothing to install. Stop any day.
              </span>
              <span className="mt-6 inline-block rounded-full bg-[#f2b84b] px-8 py-3 text-xl font-black text-[#14253d] shadow-lg">
                See 4PE at 2gdp.com →
              </span>
            </a>
            </>
          ) },
        ]).map((c) => (
          <Fragment key={c.key}>{c.node}</Fragment>
        ))}
        {/* GD, 2026-10-23: "Games must be SUB-level." The games are reached from the footer, not from home. */}
        {showHalloween && (
          <a
            href="https://www.k-kut.com/halloween-classroom"
            className="mt-12 block rounded-2xl bg-[#2A1B3D] px-6 py-5 text-left text-white shadow-lg hover:bg-[#3A2652]"
          >
            <span className="block text-sm font-bold uppercase tracking-widest text-[#F4A340]">
              🎃 Halloween
            </span>
            <span className="mt-1 block text-2xl font-black">The Cemetery Stomp</span>
            <span className="mt-1 block text-lg">Two free Halloween games for kids:</span>
            <span className="mt-2 block text-base leading-relaxed text-white/90">
              🎃 81 silly creature moves to act out
              <br />
              🎃 A word hunt where every word is sung
              <br />
              🎃 Ages 4 and up · No sign-in · Nothing to install
            </span>
            <span className="mt-4 inline-block rounded-full bg-[#F4A340] px-6 py-2 text-lg font-black text-[#2A1506]">
              Play free →
            </span>
          </a>
        )}
      </section>
      <Footer />
    </main>
  );
}
