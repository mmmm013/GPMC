'use client';

import { useState } from 'react';

/* "Recognize a hero." The form that used to sit on /heroes said "received" and kept nothing; this one saves
   each story (app/api/heroes/recognition) for G Putnam Music to read. Nothing is published from it.
   A trust system (GD, 2026-11-29: "most people are not going to lie about something like that anyway"):
   no ID, no badge photo, no verification step; the work address is optional; only what is needed is asked. */
const CATEGORIES = [
  { value: 'medical', label: 'Medical: nurse, doctor, ER, ICU, oncology' },
  { value: 'first_responder', label: 'First responder: police, fire, ambulance' },
  { value: 'military', label: 'Military: active duty or veteran' },
  { value: 'educator', label: 'Teacher or educator' },
  { value: 'other', label: 'Another hero' },
];

export default function RecognitionForm() {
  const empty = { name: '', hero: '', category: '', work_place: '', story: '' };
  const [form, setForm] = useState(empty);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    const r = await fetch('/api/heroes/recognition', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) }).catch(() => null);
    setState(r && r.ok ? 'sent' : 'error');
  };

  if (state === 'sent') {
    return (
      <div className="py-8 text-center">
        <p className="mb-2 text-2xl font-black text-amber-400">Thank you.</p>
        <p className="mb-6 opacity-80">Your story is saved, and G Putnam Music will read it.</p>
        <button
          onClick={() => { setForm(empty); setState('idle'); }}
          className="border border-amber-400 px-6 py-2 text-sm font-bold uppercase text-amber-400 transition-colors hover:bg-amber-400 hover:text-black"
        >
          Recognize another hero
        </button>
      </div>
    );
  }

  const box = 'w-full rounded-lg border border-zinc-700 bg-black/50 p-3 text-white focus:border-amber-400 focus:outline-none';
  const lab = 'mb-1 block text-xs font-bold uppercase tracking-widest opacity-70';
  return (
    <form onSubmit={send} className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="rf-name" className={lab}>Your name</label>
          <input id="rf-name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name (or 'Anonymous')" className={box} />
        </div>
        <div>
          <label htmlFor="rf-hero" className={lab}>Hero&apos;s name</label>
          <input id="rf-hero" required maxLength={120} value={form.hero} onChange={(e) => setForm({ ...form, hero: e.target.value })} placeholder="Who are you honoring?" className={box} />
        </div>
      </div>
      <div>
        <label htmlFor="rf-cat" className={lab}>Who they are</label>
        <select id="rf-cat" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={box}>
          <option value="">Choose one…</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="rf-work" className={lab}>Where they work (optional)</label>
        <input id="rf-work" maxLength={300} value={form.work_place} onChange={(e) => setForm({ ...form, work_place: e.target.value })} placeholder="Station, hospital or department" className={box} />
        <p className="mt-1 text-xs opacity-60">If you can&apos;t share a work address, that&apos;s okay.</p>
      </div>
      <div>
        <label htmlFor="rf-story" className={lab}>Their story</label>
        <textarea id="rf-story" required rows={6} maxLength={4000} value={form.story} onChange={(e) => setForm({ ...form, story: e.target.value })} placeholder="Tell us about this person. What did they do? Why do they matter?" className={`${box} resize-none`} />
      </div>
      <button type="submit" disabled={state === 'sending'} className="mt-2 self-start rounded-full bg-amber-500 px-8 py-3 font-black uppercase tracking-widest text-black shadow-lg transition-colors hover:bg-amber-400 disabled:opacity-60">
        {state === 'sending' ? 'Saving…' : 'Recognize this hero'}
      </button>
      {state === 'error' && <p className="text-sm">It could not be saved just now. Please try again, or write to reachus@gputnammusic.com.</p>}
      <p className="text-xs opacity-60">Stories are read by G Putnam Music. Nothing you enter here is shown publicly.</p>
    </form>
  );
}
