'use client';

import { useState } from 'react';
import CopyLink from './CopyLink';
import { PLANS, money, type Interval } from '@/lib/sync/plans';

/* Sign in on another device; for the owner, change plan (here, not in Stripe's page) and billing. */
export function OtherDevice() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await fetch('/api/sync/link', { method: 'POST' }).catch(() => null);
    const b = r && r.ok ? await r.json() : null;
    setUrl(b?.url ?? '');
    setBusy(false);
  };
  return (
    <div className="rounded-3xl bg-white p-5">
      <h2 className="text-xl font-black text-[#8B4513]">Sign in on another device</h2>
      <p className="text-sm">Get a link, then open it on your other phone or computer.</p>
      {url ? (
        <CopyLink url={url} note="It works once, for 30 minutes." />
      ) : (
        <button onClick={go} disabled={busy} className="mt-3 rounded-full bg-[#FFD54F] px-5 py-3 font-black disabled:opacity-60">
          {busy ? 'One moment…' : 'Get a sign-in link'}
        </button>
      )}
    </div>
  );
}

export function ChangePlan({ current, interval }: { current: string; interval: Interval }) {
  const [iv, setIv] = useState<Interval>(interval);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const pick = async (plan: string) => {
    setBusy(plan);
    setMsg('');
    const r = await fetch('/api/sync/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, interval: iv }) }).catch(() => null);
    const b = r ? await r.json().catch(() => ({})) : {};
    setBusy('');
    if (r && r.ok) window.location.reload();
    else setMsg(b.error === 'too_many_people' ? `That plan has ${b.seats} seat${b.seats === 1 ? '' : 's'}. Remove people from your team first.` : 'That did not work. Please try again.');
  };
  return (
    <div className="rounded-3xl bg-white p-5">
      <h2 className="text-xl font-black text-[#8B4513]">Change plan</h2>
      <div className="mt-2 inline-flex rounded-full bg-[#F5E6D3] p-1">
        {(['month', 'year'] as const).map((i) => (
          <button key={i} onClick={() => setIv(i)} aria-pressed={iv === i} className={`rounded-full px-4 py-1 text-sm font-bold ${iv === i ? 'bg-[#8B4513] text-[#F5E6D3]' : ''}`}>
            {i === 'month' ? 'Monthly' : 'Yearly'}
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {PLANS.map((p) => {
          const here = p.key === current && iv === interval;
          return (
            <li key={p.key} className="flex items-center gap-2">
              <span className="flex-1 text-sm"><strong>{p.name}</strong> · {money(iv === 'month' ? p.monthly : p.yearly)} a {iv} · {p.who}</span>
              {here ? (
                <span className="text-xs font-bold">Your plan</span>
              ) : (
                <button onClick={() => pick(p.key)} disabled={!!busy} className="rounded-full border border-[#8B4513]/40 px-3 py-1 text-xs font-bold disabled:opacity-60">
                  {busy === p.key ? '…' : 'Switch'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {msg && <p className="mt-2 text-sm">{msg}</p>}
    </div>
  );
}

export function SignOut() {
  return (
    <form action="/api/sync/signout" method="post">
      <button className="text-sm underline">Sign out on this device</button>
    </form>
  );
}
