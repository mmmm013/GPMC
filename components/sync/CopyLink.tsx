'use client';

import { useState } from 'react';

/* A link shown once, with one Copy button (or the phone's Share sheet where there is one). */
export default function CopyLink({ url, note }: { url: string; note: string }) {
  const [done, setDone] = useState('');
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setDone('Copied');
    } catch {
      setDone('');
    }
  };
  return (
    <div className="mt-2 rounded-2xl bg-[#F5E6D3] p-3">
      <p className="break-all font-mono text-xs">{url}</p>
      <div className="mt-2 flex items-center gap-2">
        <button onClick={share} className="rounded-full bg-[#FFD54F] px-4 py-2 text-sm font-black">{done || 'Copy or share'}</button>
        <span className="text-xs text-[#5D4037]">{note}</span>
      </div>
    </div>
  );
}
