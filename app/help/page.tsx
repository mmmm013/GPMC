import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import WayBack from '@/components/WayBack';
import { HUMAN_VOICE_PROMISE } from '@/lib/humanVoicePromise';
import { shareCard } from '@/lib/shareCard';

/*
 * HELP, the TruDaze way. GD, 2026-12-15: "We need help for all of our sites, and it should be very similar to
 * this. This is very good." GD, 2026-12-16: "Yes gputnammusic next." Same shape as k-kut.com/help: short answer
 * first, then the exact steps, one topic at a time, a Back button that stays on screen. Every line here is
 * something this site already does or says (app/page.tsx, app/listen, components/listen/SongPlayer.tsx,
 * app/download); nothing new is promised.
 */
const description = 'Help: listening, playlists, buying a song to keep, sending a moment of a song, privacy, and how to reach a real person.';

export const metadata: Metadata = {
  title: 'Help | G Putnam Music',
  description,
  ...shareCard('Help · G Putnam Music', 'Help: listening, playlists, buying a song to keep, sending a moment of a song, privacy, and how to reach a real person.', '/help'),
};

const TOPICS: { id: string; title: string }[] = [
  { id: 'what', title: 'What this is' },
  { id: 'listen', title: 'Listen, step by step' },
  { id: 'playlists', title: 'Playlists, and how long they play' },
  { id: 'find', title: 'Find one song' },
  { id: 'keep', title: 'Buy a song to keep, $1.99' },
  { id: 'send', title: 'Send a moment of a song to someone' },
  { id: 'private', title: 'Your privacy' },
  { id: 'person', title: 'Reach a real person' },
];

const link = 'font-bold text-[#8B4513] underline underline-offset-4';
const body = 'mt-3 text-lg leading-8 text-[#2C2418]';
const steps = 'mt-3 list-decimal space-y-2 pl-6 text-lg leading-8 text-[#2C2418]';

function Section({ id, n, title, short, children }: { id: string; n: number; title: string; short: string; children?: React.ReactNode }) {
  return (
    <section id={id} className="mt-8 scroll-mt-20 border-t border-[#8B4513]/20 pt-7">
      <h2 className="text-2xl font-black text-[#8B4513]">{n}. {title}</h2>
      <p className="mt-2 text-lg font-semibold leading-8 text-[#2C2418]">{short}</p>
      {children}
      <a href="#topics" className={`mt-4 inline-block py-2 ${link}`}>Back to topics</a>
    </section>
  );
}

export default function HelpPage() {
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      <div className="mx-auto max-w-2xl px-5 pb-12 pt-4">
        {/* GD, 2026-12-15: "there's no way to get back." A Back button that stays on screen while reading. */}
        <div className="sticky top-0 z-10 -mx-5 bg-[#F5E6D3]/95 px-5 py-3 backdrop-blur">
          <WayBack label="← Back" className="inline-block rounded-full bg-[#8B4513] px-5 py-2 text-lg font-black text-white" />
        </div>
        <h1 className="mt-5 text-5xl font-black text-[#8B4513]">Help</h1>
        <p className="mt-2 text-lg text-[#5D4037]">Short answers first, then the exact steps. Tap a topic.</p>

        <nav id="topics" className="mt-6 rounded-2xl border border-[#8B4513]/20 bg-white p-5">
          <ol className="list-decimal space-y-2 pl-6 text-lg">
            {TOPICS.map((t) => (
              <li key={t.id}><a href={`#${t.id}`} className={link}>{t.title}</a></li>
            ))}
          </ol>
        </nav>

        <Section id="what" n={1} title="What this is" short="G Putnam Music. Songs you can play right here, free, on any phone or computer.">
          <p className={body}>{HUMAN_VOICE_PROMISE}</p>
          <p className={body}>No app, no sign-in.</p>
        </Section>

        <Section id="listen" n={2} title="Listen, step by step" short="Tap anywhere on the home page and the music starts.">
          <ol className={steps}>
            <li>Open <a href="/" className={link}>gputnammusic.com</a>.</li>
            <li>Tap anywhere on the page. A short piece of each song plays, one after another.</li>
            <li>To pause, skip or stop, use the buttons that appear.</li>
            <li>For whole songs, open <a href="/listen" className={link}>Listen</a> and tap any song.</li>
          </ol>
        </Section>

        <Section id="playlists" n={3} title="Playlists, and how long they play" short="Pick a playlist on the Listen page, and choose how long it plays.">
          <ol className={steps}>
            <li>Open <a href="/listen" className={link}>Listen</a>.</li>
            <li>Under <b>Pick a playlist</b>, tap one.</li>
            <li>Choose how long: 30 minutes, 1 hour, 2 hours, 4 hours or 8 hours.</li>
            <li>It plays in a fresh order and stops by itself when the time is up. Tap a playlist to play more.</li>
          </ol>
          <p className={body}>Want something sad? <b>Sad Playlists</b> is at the bottom of every page.</p>
        </Section>

        <Section id="find" n={4} title="Find one song" short="Type part of the name on the Listen page.">
          <ol className={steps}>
            <li>Open <a href="/listen" className={link}>Listen</a>.</li>
            <li>Type part of the song&rsquo;s name, or the singer&rsquo;s.</li>
            <li>Tap it to play.</li>
          </ol>
          <p className={body}>Holiday songs rest outside their season. They still come up when you look for them by name.</p>
        </Section>

        <Section id="keep" n={5} title="Buy a song to keep, $1.99" short="A song with a Download button beside it can be yours to keep for $1.99.">
          <ol className={steps}>
            <li>On <a href="/listen" className={link}>Listen</a>, find the song.</li>
            <li>Tap <b>Download · $1.99</b> beside it.</li>
            <li>Pay, the same way you pay for anything online.</li>
            <li>You come back here to a page with your song on it. Tap <b>Download your song</b>.</li>
          </ol>
          <p className={body}>Keep that page. The button works again any time. Lost it? Write to us and we will send your song again.</p>
        </Section>

        <Section id="send" n={6} title="Send a moment of a song to someone" short="Send someone a piece of a real song, privately, on a link of their own.">
          <ul className="mt-3 list-disc space-y-2 pl-6 text-lg leading-8 text-[#2C2418]">
            <li>A single sung word $1.99, a line $4.99, a whole verse or chorus $7.99.</li>
            <li>They tap the link and hear it. Nothing to download.</li>
          </ul>
          <p className={body}>
            Sending is done at <a href="https://www.k-kut.com/motivation" className={link}>k-kut.com</a>. Its own help, step by step, is at{' '}
            <a href="https://www.k-kut.com/help" className={link}>k-kut.com/help</a>.
          </p>
        </Section>

        <Section id="private" n={7} title="Your privacy" short="Listening needs no sign-in and no account.">
          <p className={body}>For the details, read the <a href="/privacy" className={link}>Privacy Policy</a>.</p>
        </Section>

        <Section id="person" n={8} title="Reach a real person" short="Write to us.">
          <p className={body}>
            <a href="mailto:reachus@gputnammusic.com" className={link}>reachus@gputnammusic.com</a>
          </p>
        </Section>

        <WayBack label="← Back to G Putnam Music" className="mt-10 inline-block rounded-full bg-[#8B4513] px-5 py-3 text-lg font-black text-white" />
      </div>
      <Footer />
    </main>
  );
}
