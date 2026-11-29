'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PLANS, money, TRIAL_DAYS, type Interval } from '@/lib/sync/plans';

export default function PlanCards() {
  const [interval, setInterval] = useState<Interval>('month');
  return (
    <div>
      <div className="flex justify-center">
        <div className="inline-flex rounded-full bg-white p-1 shadow-sm" role="group" aria-label="Pay monthly or yearly">
          {(['month', 'year'] as const).map((i) => (
            <button
              key={i}
              onClick={() => setInterval(i)}
              aria-pressed={interval === i}
              className={`rounded-full px-5 py-2 text-sm font-bold ${interval === i ? 'bg-[#8B4513] text-[#F5E6D3]' : 'text-[#5D4037]'}`}
            >
              {i === 'month' ? 'Monthly' : 'Yearly, 2 months free'}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.key} className={`flex flex-col rounded-3xl border bg-white p-6 shadow-sm ${p.key === 'team' ? 'border-[#8B4513] ring-2 ring-[#8B4513]/30' : 'border-[#8B4513]/20'}`}>
            <h3 className="text-2xl font-black text-[#8B4513]">{p.name}</h3>
            <p className="text-sm font-bold text-[#5D4037]">{p.who}</p>
            <p className="mt-4">
              <span className="text-4xl font-black">{money(interval === 'month' ? p.monthly : p.yearly)}</span>
              <span className="text-sm font-bold text-[#5D4037]"> / {interval}</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden className="text-[#8B4513]">✓</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              href={`/sync/start?plan=${p.key}&interval=${interval}`}
              className="mt-6 block rounded-full bg-[#FFD54F] px-5 py-4 text-center text-lg font-black text-[#2C2418] shadow hover:bg-[#F4A340]"
            >
              Start free month
            </Link>
            <p className="mt-2 text-center text-xs text-[#5D4037]">{TRIAL_DAYS} days free, then {money(interval === 'month' ? p.monthly : p.yearly)} a {interval}. Cancel any time.</p>
          </div>
        ))}
      </div>
    </div>
  );
}
