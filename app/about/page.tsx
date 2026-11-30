import type { Metadata } from 'next';
import { shareCard } from '@/lib/shareCard';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

/**
 * ABOUT. GD, 2026-11-29: "put it up" (revised text, approved the same day). His own story, word for word
 * (ADD NOTHING). The old K-KUT explainer, video script and bot endpoint box
 * are gone from this page; /api/public/kkut-guide itself is untouched.
 * Calm and readable on a phone: large type, generous spacing, no motion.
 */
export const metadata: Metadata = {
  title: 'About | G Putnam Music',
  description:
    'Why Gregory D. Putnam built G Putnam Music: real songs sung by real people, made to be a safe space.',
  alternates: {
    canonical: '/about',
  },
  ...shareCard(
    'A safe space · G Putnam Music',
    'Why Gregory D. Putnam built G Putnam Music: real songs sung by real people, made to be a safe space.',
    '/about',
  ),
};

const h2 = 'mt-14 text-3xl font-black leading-snug text-[#8B4513] md:text-4xl';
const p = 'mt-5 text-xl leading-relaxed md:text-2xl md:leading-relaxed';

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#F5E6D3] text-[#2C2418]">
      <Header />

      <article className="mx-auto max-w-2xl px-5 pb-20 pt-24">
        <h1 className="text-4xl font-black leading-tight text-[#8B4513] md:text-6xl">A safe space</h1>

        <p className={p}>I started this on February 1, 2025.</p>

        <h2 className={h2}>Where it came from</h2>
        <p className={p}>
          {"It started with fear. I spent three years at State Farm building their cybersecurity program. I learned what happens when the wrong people get hold of what matters to us: a family's savings, a person's medical history, the private things we never meant anyone to see. When AI arrived, I saw how fast it could take what belongs to people: their voices, their words, their work. I was afraid. I decided not to run from it. I decided to learn to steer it."}
        </p>
        <p className={p}>{"I was not trained for this. I taught myself everything, one problem at a time."}</p>
        <p className={p}>
          {"I fell off the mountaintops. I swerved off the cliffs. I almost drowned in the rivers. Some of the hurdles I faced included the total loss of my hard drive, losing the platform several times, software and hardware failures, and a lot of my own errors."}
        </p>
        <p className={p}>
          {"Along the way, I was lied to, deceived, and ignored by big companies. Every time it happened, it made me more determined to invent this before they did."}
        </p>
        <p className={p}>
          {"So for almost two years, I built. Every day, often 18 hours a day. I did the work that whole teams do inside corporations, by myself. There were days I didn't understand what I was looking at, and days when everything I'd built that morning broke by night and had to be built again. I kept going because I believed in what was on the other side."}
        </p>

        <h2 className={h2}>For the small guys</h2>
        <p className={p}>
          {"I think big companies have a place in the world. But someone needs to take care of the small guys: the individual, the private owner, the family business. That's who all of this is for. I'm going to give them an advantage."}
        </p>

        <h2 className={h2}>What I built</h2>
        <p className={p}>
          {"I built a way for people to send each other real feelings in real songs: a whole verse, one line, or a single sung word. I made one law and I've never broken it: no AI in the music. All tracks are written and sung by people. Every word you send was sung by a human voice."}
        </p>
        {/* EXCEPTION, this page only: 4PE is normally never shown to a buyer.
            GD ruled, 2026-11-29: "keep 4PE in it." His own story names his engine. */}
        <p className={p}>
          {"Underneath it all is 4PE, the engine I designed to stay off the big networks on purpose, so the people who trust it are safer. Every site I've built is set up for the people it serves, and each one has its own protections."}
        </p>

        {/* GD, 2026-11-30, on the DNA comparison: "there was a lot more" ... "I like it." Approved as written. */}
        <h2 className={h2}>The rest of the code</h2>
        <p className={p}>
          {"For years, scientists thought only a small part of our DNA mattered, the genes, and they called the rest junk. Then they found there was a lot more to it. The “junk” was doing the real work, deciding what gets used, when, and how, and one gene could be read many different ways."}
        </p>
        <p className={p}>
          {"Music has been treated the same way. For a hundred years, it was sold as whole songs, start to finish. But there was a lot more in a song. A verse, a line, a single sung word, even the wind at the end of a recording can say exactly what one person means to another. I built a way to read the rest of the code, and send each piece to the one person it’s meant for."}
        </p>

        <h2 className={h2}>Personal helpers</h2>
        <p className={p}>
          {"A personal helper is built for one person, around their own life. You talk to it, and it keeps track of what you'd otherwise lose: bills, doctor's appointments, calls, and family birthdays and events, all by voice. What it holds belongs to you. It isn't sold, it isn't shared, and it isn't used to train anybody's AI. The helpers are still growing; what exists today is a working sample."}
        </p>

        <h2 className={h2}>Built to protect you</h2>
        <ul className="mt-5 list-disc space-y-5 pl-7 text-xl leading-relaxed md:text-2xl md:leading-relaxed">
          <li>
            <strong>Your own private link.</strong>
            {" Every song someone sends you arrives on a link of its own. It plays, but it's never handed over as a file."}
          </li>
          <li>
            <strong>{"Photos that never leave your phone."}</strong>
            {" When you dress up a holiday or birthday page with your own pictures, they stay on your device."}
          </li>
          <li>
            <strong>Help, one tap away.</strong>
            {" Every page carries the 988 help line."}
          </li>
          <li>
            <strong>A place for heroes.</strong>
            {" Nurses, doctors, police, and first responders send songs free."}
          </li>
          <li>
            <strong>A vault with your own key.</strong>
            {" I'm building a vault where small businesses can keep their records, locked with a key only they hold, so not even I can read them."}
          </li>
        </ul>

        <h2 className={h2}>New ideas</h2>
        <p className={p}>
          {"I've filed a patent application for the way this works: new ways to send music that can be heard but never taken, so a person can say exactly what they mean."}
        </p>

        <h2 className={h2}>A safe space</h2>
        <p className={p}>
          {"When I look at all of it together, I see what I've really been doing. I've been making a safe space. For people who want to say something they can't find the words for. For heroes. For people healing from abuse, who need to hear \"you're not alone\" in a voice that means it. For small business owners who are scared of what's coming. For anyone who wants help with their life without giving their life away."}
        </p>
        <p className={p}>
          {"It has always been positive. It has always been about building something good. And it has taken a persistence I didn't know I had."}
        </p>
        <p className={p}>
          {"I would not have ever been successful without the constant support and love from my wife."}
        </p>

        <p className="mt-14 text-xl leading-relaxed md:text-2xl md:leading-relaxed">
          Gregory D. Putnam
          <br />
          G Putnam Music, Normal, Illinois
          <br />
          <a href="mailto:reachus@gputnammusic.com" className="font-semibold text-[#8B4513] underline underline-offset-4">
            reachus@gputnammusic.com
          </a>
        </p>
      </article>

      <Footer />
    </main>
  );
}
