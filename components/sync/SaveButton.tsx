'use client';

import { useState } from 'react';

/* Save a song, or one stretch of it, to your list (your first list, made for you if you have none). */
export default function SaveButton({ trackId, label, start, end, listId }: { trackId: string; label: string; start: number | null; end: number | null; listId?: string }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async () => {
    setState('saving');
    const r = await fetch('/api/sync/lists', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'add', track_id: trackId, label, start_sec: start, end_sec: end, list_id: listId }),
    }).catch(() => null);
    setState(r && r.ok ? 'saved' : 'error');
  };
  return (
    <button onClick={save} disabled={state === 'saving' || state === 'saved'} className="rounded-full border border-[#8B4513]/40 px-3 py-2 text-xs font-bold disabled:opacity-70">
      {state === 'saved' ? 'Saved' : state === 'error' ? 'Try again' : 'Save'}
    </button>
  );
}
