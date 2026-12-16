import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import WayBack from '@/components/WayBack';
import { shareCard } from '@/lib/shareCard';

/*
 * 2kleigh.com/help (proxy.ts rewrites /help to here on 2kleigh.com). GD, 2026-12-15: "We need help for all of our
 * sites, and it should be very similar to this." GD, 2026-12-16: "2kleigh.com help next." Same shape as the other
 * help pages: short answer first, then the exact steps, a Back button that stays on screen. Every line here is
 * something 2kleigh.com already does or says (app/kleigh/page.tsx, components/KleighT20Grid.tsx,
 * components/ListeningSession.tsx, app/gift); nothing new is promised.
 */
const description = 'Help: listening to KLEIGH, picking a mood, the stories behind the music, becoming a KUB, privacy, and how to reach a real person.';

export const metadata: Metadata = {
  title: 'Help | KLEIGH',
  description,
  robots: { index: true, follow: true },
  ...shareCard('Help · KLEIGH', 'Help: listening to KLEIGH, picking a mood, the stories behind the music, becoming a KUB, privacy, and reaching a real person.', '/help'),
};

const TOPICS: { id: string; title: string }[] = [
  { id: 'what', title: 'What this is' },
  { id: 'listen', title: 'Listen, step by step' },
  { id: 'mood', title: 'Pick your mood' },
  { id: 'stories', title: 'Behind the Music' },
  { id: 'kub', title: 'Become a KUB' },
  { id: 'private', title: 'Your privacy' },
  { id: 'person', title: 'Reach a real person' },
];

const link = 'font-bold text-[#D4A017] underline underline-offset-4';
const body = 'mt-3 text-lg leading-8 text-[#F5E6D3]/90';
const steps = 'mt-3 list-decimal space-y-2 pl-6 text-lg leading-8 text-[#F5E6D3]/90';

function Section({ id, n, title, short, children }: { id: string; n: number; title: string; short: string; children?: React.ReactNode }) {
  return (
    <section id={id} className="mt-8 scroll-mt-20 border-t border-[#C8A882]/20 pt-7">
      <h2 className="text-2xl font-black text-[#C8A882]">{n}. {title}</h2>
      <p className="mt-2 text-lg font-semibold leading-8 text-white">{short}</p>
      {children}
      <a href="#topics" className={`mt-4 inline-block py-2 ${link}`}>Back to topics</a>
    </section>
  );
}

export default function KleighHelpPage() {
  return (
    <main className="min-h-screen bg-[#0d0805] text-[#F5E6D3]">
      <div className="mx-auto max-w-2xl px-5 pb-12 pt-4">
        {/* GD, 2026-12-15: "there's no way to get back." A Back button that stays on screen while reading. */}
        <div className="sticky top-0 z-10 -mx-5 bg-[#0d0805]/95 px-5 py-3 backdrop-blur">
          <WayBack label="← Back" className="inline-block rounded-full bg-[#C8A882] px-5 py-2 text-lg font-black text-[#1a0f05]" />
        </div>
        <h1 className="mt-5 text-5xl font-black text-white">Help</h1>
        <p className="mt-2 text-lg text-[#F5E6D3]/75">Short answers first, then the exact steps. Tap a topic.</p>

        <nav id="topics" className="mt-6 rounded-2xl border border-[#C8A882]/25 bg-white/[0.03] p-5">
          <ol className="list-decimal space-y-2 pl-6 text-lg">
            {TOPICS.map((t) => (
              <li key={t.id}><a href={`#${t.id}`} className={link}>{t.title}</a></li>
            ))}
          </ol>
        </nav>

        <Section id="what" n={1} title="What this is" short="KLEIGH, The Legacy Collection. Songs you can play right here, free, presented by G Putnam Music.">
          <p className={body}>No app, no sign-in.</p>
        </Section>

        <Section id="listen" n={2} title="Listen, step by step" short="Tap anywhere on the home page and the music starts.">
          <ol className={steps}>
            <li>Open <a href="/" className={link}>2kleigh.com</a>.</li>
            <li>Tap anywhere on the page. The KLEIGH listening session plays a short piece of each song, one after another.</li>
            <li>To pause, skip or stop, use the buttons that appear.</li>
          </ol>
        </Section>

        <Section id="mood" n={3} title="Pick your mood" short="In The Vault, tap the mood you're in and it plays.">
          <ol className={steps}>
            <li>On the home page, tap <b>Enter The Vault</b>.</li>
            <li>Tap any mood or activity.</li>
            <li>When that mood&rsquo;s songs finish, the player moves on to the next one by itself.</li>
          </ol>
        </Section>

        <Section id="stories" n={4} title="Behind the Music" short="The stories behind the songs, in the singer's own words.">
          <p className={body}>On the home page, scroll down to <b>Behind the Music</b>.</p>
        </Section>

        <Section id="kub" n={5} title="Become a KUB" short="Support the artist directly. Pick an amount and pay.">
          <ol className={steps}>
            <li>Tap <b>🐨 Become a KUB</b> on the home page.</li>
            <li>Pick an amount: $1.99, $4.99, $9.99 or $24.99.</li>
            <li>Add your name, or tick <b>Send anonymously</b>. Add an email for your receipt.</li>
            <li>Tap the <b>Send</b> button and pay, the same way you pay for anything online.</li>
          </ol>
        </Section>

        <Section id="private" n={6} title="Your privacy" short="Listening needs no sign-in and no account.">
          <p className={body}>For the details, read the <a href="/privacy" className={link}>Privacy Policy</a>.</p>
        </Section>

        <Section id="person" n={7} title="Reach a real person" short="Write to us.">
          <p className={body}>
            <a href="mailto:reachus@gputnammusic.com" className={link}>reachus@gputnammusic.com</a>
          </p>
        </Section>

        <WayBack label="← Back to KLEIGH" className="mt-10 inline-block rounded-full bg-[#C8A882] px-5 py-3 text-lg font-black text-[#1a0f05]" />
      </div>
      <Footer />
    </main>
  );
}
