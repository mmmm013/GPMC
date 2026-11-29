'use client';

import { useState } from 'react';

export default function ManageBilling() {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await fetch('/api/sync/portal', { method: 'POST' }).catch(() => null);
    const b = r && r.ok ? await r.json() : null;
    if (b?.url) window.location.href = b.url;
    else setBusy(false);
  };
  return (
    <button onClick={go} disabled={busy} className="rounded-full border border-[#8B4513]/40 bg-white px-5 py-3 font-bold disabled:opacity-60">
      {busy ? 'One moment…' : 'Add a card, change or cancel your plan'}
    </button>
  );
}
