'use client';

import { useState } from 'react';
import Link from 'next/link';

const USES = ['Film', 'TV', 'Trailer or promo', 'Advertising', 'Online video', 'Video game', 'Podcast', 'Live event', 'Other'];
const TERRITORIES = ['Worldwide', 'United States', 'North America', 'Europe', 'Other'];
const TERMS = ['Perpetuity', '1 year', '2 years', '3 years', '5 years', 'Festival only', 'Other'];
const BUDGETS = ['Not sure yet', 'Under $500', '$500 to $2,000', '$2,000 to $10,000', '$10,000 to $25,000', 'Over $25,000'];

type Props = {
  kind: 'license' | 'pull';
  email: string;
  track?: { id: string; title: string; artist: string } | null;
  start?: number | null;
  end?: number | null;
  stretch?: string | null;
  priority: boolean;
};

export default function LicenseForm({ kind, email, track, start, end, stretch, priority }: Props) {
  const [f, setF] = useState({ name: '', company: '', email, project: '', use_type: '', territory: '', term: '', budget_range: '', notes: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    const r = await fetch('/api/sync/license', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...f, kind, track_id: track?.id ?? null, start_sec: start ?? null, end_sec: end ?? null }),
    }).catch(() => null);
    setState(r && r.ok ? 'sent' : 'error');
  };

  if (state === 'sent') {
    return (
      <div className="rounded-3xl bg-white p-6">
        <p className="text-2xl font-black text-[#8B4513]">Your request is in.</p>
        <p className="mt-2">G Putnam Music will quote this use{priority ? ', with priority' : ''}.</p>
        <p className="mt-4">
          <Link href="/sync/catalog" className="font-bold underline">Back to the music</Link>
        </p>
      </div>
    );
  }

  const box = 'mt-1 w-full rounded-xl border border-[#8B4513]/30 bg-white px-3 py-3 text-base';
  const lab = 'block text-sm font-bold';
  return (
    <form onSubmit={send} className="space-y-4 rounded-3xl bg-white/70 p-5">
      {track ? (
        <div className="rounded-2xl bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#5D4037]">Song</p>
          <p className="text-lg font-black text-[#8B4513]">{track.title}</p>
          <p className="text-sm">{track.artist}{stretch ? ` · ${stretch}` : ' · Full song'}</p>
        </div>
      ) : kind === 'license' ? (
        <p className="text-sm">No song chosen. Pick one from <Link href="/sync/catalog" className="font-bold underline">the music</Link>, or describe what you need below.</p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <div><label className={lab} htmlFor="lf-name">Your name</label><input id="lf-name" className={box} value={f.name} onChange={set('name')} autoComplete="name" /></div>
        <div><label className={lab} htmlFor="lf-co">Company</label><input id="lf-co" className={box} value={f.company} onChange={set('company')} autoComplete="organization" /></div>
        <div><label className={lab} htmlFor="lf-email">Email</label><input id="lf-email" type="email" required className={box} value={f.email} onChange={set('email')} autoComplete="email" /></div>
        <div><label className={lab} htmlFor="lf-proj">Project *</label><input id="lf-proj" required className={box} value={f.project} onChange={set('project')} placeholder="Title or working title" /></div>
        <div>
          <label className={lab} htmlFor="lf-use">Use</label>
          <select id="lf-use" className={box} value={f.use_type} onChange={set('use_type')}><option value="">Choose</option>{USES.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <div>
          <label className={lab} htmlFor="lf-terr">Territory</label>
          <select id="lf-terr" className={box} value={f.territory} onChange={set('territory')}><option value="">Choose</option>{TERRITORIES.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <div>
          <label className={lab} htmlFor="lf-term">Term</label>
          <select id="lf-term" className={box} value={f.term} onChange={set('term')}><option value="">Choose</option>{TERMS.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <div>
          <label className={lab} htmlFor="lf-budget">Budget range</label>
          <select id="lf-budget" className={box} value={f.budget_range} onChange={set('budget_range')}><option value="">Choose</option>{BUDGETS.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
      </div>
      <div>
        <label className={lab} htmlFor="lf-notes">{kind === 'pull' ? 'What do you need? Scenes, lengths, moods, dates.' : 'Anything else (scene, timing, deadline)'}</label>
        <textarea id="lf-notes" rows={4} className={box} value={f.notes} onChange={set('notes')} />
      </div>
      <button disabled={state === 'sending'} className="w-full rounded-full bg-[#FFD54F] px-6 py-4 text-lg font-black shadow disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : kind === 'pull' ? 'Ask for a custom pull' : 'Request a license'}
      </button>
      {state === 'error' && <p className="text-sm">It could not be sent just now. Please try again, or write to reachus@gputnammusic.com.</p>}
      <p className="text-xs text-[#5D4037]">Your plan buys access and speed, never rights. Every license is quoted separately, for each use, by G Putnam Music.</p>
    </form>
  );
}
