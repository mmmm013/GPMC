import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import RecognitionForm from '@/components/heroes/RecognitionForm';

/* For Heroes: nurses, doctors, police, ambulance and everyone who serves. GD, 2026-11-29: "I had an MIP1,
   which was supposed to be nurses, doctors, police, ambulance, whatever. And then MIP2 was supposed to be music
   supervisors. We need to distinguish these two audiences right now." This page is the heroes audience's own;
   the music supervisors' is /sync. data/governance/TWO-AUDIENCES-2026-11-29-V1.json. */
export const metadata: Metadata = {
  title: 'Recognize a Hero | G Putnam Music',
  description: 'Honor a nurse, a doctor, a police officer, a paramedic, or anyone who serves. Tell us their story.',
};

export default function HeroRecognitionPage() {
  return (
    <div className="min-h-screen bg-black font-sans text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="mb-2 text-sm uppercase tracking-[0.25em] text-amber-400">For Heroes</p>
        <h1 className="mb-3 text-4xl font-extrabold tracking-tighter md:text-5xl">Recognize a hero</h1>
        <p className="mb-10 text-lg opacity-80">
          For nurses, doctors, police, firefighters, paramedics, and everyone who serves. Tell us who they are and what they did.
        </p>
        <div className="rounded-2xl border border-zinc-700 bg-zinc-900 p-8 shadow-2xl">
          <RecognitionForm />
        </div>
        <p className="mt-8 text-sm opacity-70">
          <Link href="/heroes" className="font-bold text-amber-400 underline">Back to Heroes</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
