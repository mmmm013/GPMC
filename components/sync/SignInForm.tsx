'use client';

import { useState } from 'react';

/* One box: your email. We email a link; tap it and you are in. No password. */
export default function SignInForm({ next, again }: { next: string; again?: boolean }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    const r = await fetch('/api/sync/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, next }) }).catch(() => null);
    setState(r && r.ok ? 'sent' : 'error');
  };
  if (state === 'sent') {
    return (
      <div className="rounded-3xl bg-white p-6 text-center">
        <p className="text-xl font-black text-[#8B4513]">Check your email.</p>
        <p className="mt-2">We sent a sign-in link to {email}. Tap it on this device to continue.</p>
      </div>
    );
  }
  return (
    <form onSubmit={send} className="rounded-3xl bg-white p-6">
      {again && <p className="mb-3 rounded-xl bg-[#FFE082] p-3 text-sm">That link has expired or was already used. Send a new one.</p>}
      <label htmlFor="sync-email" className="block text-sm font-bold">Your email</label>
      <input
        id="sync-email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mt-2 w-full rounded-xl border border-[#8B4513]/30 px-4 py-3 text-lg"
        placeholder="you@studio.com"
      />
      <button disabled={state === 'sending'} className="mt-4 w-full rounded-full bg-[#FFD54F] px-5 py-4 text-lg font-black disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {state === 'error' && <p className="mt-3 text-sm">It could not be sent just now. Please try again, or write to reachus@gputnammusic.com.</p>}
      <p className="mt-3 text-xs text-[#5D4037]">No password. The link signs you in.</p>
    </form>
  );
}
