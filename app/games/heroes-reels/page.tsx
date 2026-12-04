import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BugReels } from '@/components/games/ClientGames';
import FindOneToSend from '@/components/games/FindOneToSend';
import HeroesNote from '@/components/games/HeroesNote';
import { HERO_REELS } from '@/lib/games/bugReels';
import { heardWords, playableReels } from '@/lib/games/heardReels';

export const metadata = { title: 'Heroes Reels | G Putnam Music Games' };

/* Heroes Reels (GD, 2026-11-04: "create 3 Heroes\" games. One like Slots."): BUG
   Reels with words for thanking a hero. Free, no coins, nothing to buy. */
export const revalidate = 600;

export default async function HeroesReelsPage() {
  /* Only words that really sing (lib/games/heardReels.ts). A reel with none: the machine is not shown. */
  const set = playableReels(HERO_REELS, await heardWords());
  if (!set) redirect('/games');
  const examples = set.sweet.slice(0, 2);
  return (
    <main className="min-h-screen bg-[#1a1207] px-4 pb-16 pt-24 text-white">
      <section className="mx-auto max-w-3xl">
        <Link href="/games" className="text-sm font-bold text-[#FFD54F]">← Games</Link>
        <h1 className="mt-2 text-5xl font-black tracking-tight">Heroes Reels</h1>
        <p className="mt-3 text-[#D7CCC8]">
          Free to play, nothing to buy. Pull the lever and three reels stop on three words, each one sung from a real song.
          Every pull sings a thank-you line for a hero.
        </p>
        <p className="mt-2 text-[#D7CCC8]">
          Hold a word, nudge a reel one step{examples.length ? <>, and find a Hero Line like {examples.map((e, i) => <span key={e}>{i ? ' or ' : ''}&ldquo;{e}&rdquo;</span>)} for a star</> : null}.
          {set.bonus.length ? ' Three stars open a Golden Pull with a fourth reel.' : ''} Send your line to a hero, free.
        </p>
        <div className="mt-8">
          <BugReels set={set} />
        </div>
        <FindOneToSend />
        <HeroesNote here="/games/heroes-reels" />
      </section>
    </main>
  );
}
