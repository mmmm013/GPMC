import Link from 'next/link';
import PlanCards from '@/components/sync/PlanCards';

/**
 * The page a new music supervisor lands on. GD, 2026-11-29: "yes to all" -- these words, as written. Change none without him.
 * GD, 2026-11-29: "It's the excellence I offer and the automation I offer that makes it stand out."
 * No claims, no testimonials, no numbers that are not his.
 */
export default function SyncLanding() {
  return (
    <>
      <section className="mx-auto max-w-5xl px-4 pt-10 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#5D4037]">For music supervisors</p>
        <h1 className="mt-3 text-4xl font-black leading-tight text-[#8B4513] md:text-6xl">Music for the moment you need.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg">
          Songs written and sung by people, searched the way you work: by mood, by feel, by the moment, and by how long.
        </p>
        <p className="mx-auto mt-4 max-w-2xl text-lg font-bold">
          What sets it apart is the care in every song and the automation behind it. Describe your scene, and it hands you the exact sections that fit, with start and end times.
        </p>
        <Link href="#plans" className="mt-8 inline-block rounded-full bg-[#FFD54F] px-8 py-4 text-lg font-black shadow hover:bg-[#F4A340]">
          Start free month
        </Link>
        <p className="mt-3 text-sm text-[#5D4037]">All tracks are written and sung by people.</p>
      </section>

      <section className="mx-auto mt-12 grid max-w-5xl gap-4 px-4 md:grid-cols-3">
        {[
          ['Search', 'Mood, feel, the moment in your scene, or a word from the song.'],
          ['How long?', 'Tap :15, :30, :60 or Full song. You get sections that fit, about that long, with their start and end times.'],
          ['Listen, then ask', 'Every song streams right here. When one fits, request a license in a few taps.'],
        ].map(([h, t]) => (
          <div key={h} className="rounded-3xl bg-white/70 p-5">
            <h2 className="text-lg font-black text-[#8B4513]">{h}</h2>
            <p className="mt-1 text-sm">{t}</p>
          </div>
        ))}
      </section>

      <section id="plans" className="mx-auto mt-12 max-w-5xl scroll-mt-6 px-4">
        <h2 className="text-center text-3xl font-black text-[#8B4513]">Every plan starts with a free month.</h2>
        <div className="mt-6">
          <PlanCards />
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-3xl px-4 text-center">
        <p className="rounded-3xl border border-[#8B4513]/20 bg-white p-5 text-sm">
          <strong>About licenses.</strong> Your plan buys access and speed, never rights. Every license is quoted separately, for each use, by G Putnam Music.
        </p>
        <p className="mt-6 text-sm text-[#5D4037]">
          Already have an account? <Link href="/sync/signin" className="font-bold underline">Sign in</Link> · Questions: reachus@gputnammusic.com
        </p>
      </section>
    </>
  );
}
