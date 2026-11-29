'use client';

import { useState } from 'react';

export default function StartButton({ plan, interval, label }: { plan: string; interval: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    const r = await fetch('/api/sync/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, interval }) }).catch(() => null);
    const b = r ? ((await r.json().catch(() => ({}))) as { url?: string }) : {};
    if (b.url) window.location.href = b.url;
    else {
      setBusy(false);
      setErr('The free month could not start just now. Please try again in a moment.');
    }
  };
  return (
    <div>
      <button onClick={go} disabled={busy} className="w-full rounded-full bg-[#FFD54F] px-6 py-4 text-lg font-black shadow disabled:opacity-60">
        {busy ? 'One moment…' : label}
      </button>
      {err && <p className="mt-3 text-sm">{err}</p>}
    </div>
  );
}
