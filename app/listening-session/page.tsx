import type { Metadata } from 'next';
import { shareCard } from '@/lib/shareCard';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ListeningSession from '@/components/ListeningSession';
import { sessionPieces } from '@/lib/listeningSession';

export const metadata: Metadata = {
  title: 'Listening Session | G Putnam Music',
  description: 'Ten seconds from each song, mixed up. Pause, skip or stop any time.',
  ...shareCard('Listening session · G Putnam Music', 'Ten seconds from each song, mixed up. Pause, skip or stop any time.', '/listening-session'),
};

/* GD, 2026-11-29: "Let's do BLK ones and twos. Mix them up. So they're shorter pieces." / "Let's try just
   doing 10 seconds." The same session plays on the home page; this page holds it on its own. */
export const revalidate = 600;

export default async function ListeningSessionPage() {
  const pieces = await sessionPieces('gpm');
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      <Header />
      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-4xl font-black uppercase tracking-tight text-[#8B4513] md:text-6xl">Listening session</h1>
        {pieces.length ? (
          <ListeningSession pieces={pieces} hideHeading />
        ) : (
          <p className="mt-8 rounded-2xl border border-[#8B4513]/20 bg-white p-6">
            The songs are loading slowly. Please refresh in a moment, or <Link href="/listen" className="underline">go to Listen</Link>.
          </p>
        )}
      </section>
      <Footer />
    </main>
  );
}
