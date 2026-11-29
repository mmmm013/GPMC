'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePlayer } from './SyncPlayer';
import { clock } from '@/lib/sync/match';

type Item = { id: number; track_id: string; title: string; artist: string; label: string | null; start_sec: number | null; end_sec: number | null };
type List = { id: string; name: string; shared: boolean; mine: boolean; owner_email: string; items: Item[] };

export default function ListsView() {
  const [lists, setLists] = useState<List[] | null>(null);
  const [shareable, setShareable] = useState(false);
  const [name, setName] = useState('');
  const player = usePlayer();

  const load = useCallback(async () => {
    const r = await fetch('/api/sync/lists', { cache: 'no-store' }).catch(() => null);
    const b = r && r.ok ? await r.json() : { lists: [], shareable: false };
    setLists(b.lists);
    setShareable(b.shareable);
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (body: Record<string, unknown>) => {
    await fetch('/api/sync/lists', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    load();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6">
      <h1 className="text-3xl font-black text-[#8B4513]">Saved lists</h1>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => { e.preventDefault(); if (name.trim()) { act({ action: 'create', name }); setName(''); } }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New list name, e.g. a project" className="flex-1 rounded-xl border border-[#8B4513]/30 bg-white px-3 py-3" />
        <button className="rounded-full bg-[#FFD54F] px-5 py-3 font-black">Add list</button>
      </form>
      {lists === null && <p className="mt-4">Loading…</p>}
      {lists?.length === 0 && <p className="mt-4">No lists yet. Tap Save on any song or section and it lands in your first list.</p>}
      <div className="mt-4 space-y-4">
        {lists?.map((l) => (
          <section key={l.id} className="rounded-3xl bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex-1 text-xl font-black text-[#8B4513]">{l.name}</h2>
              {!l.mine && <span className="text-xs">Shared by {l.owner_email}</span>}
              {l.mine && shareable && (
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" checked={l.shared} onChange={(e) => act({ action: 'share', list_id: l.id, shared: e.target.checked })} />
                  Share with my team
                </label>
              )}
              {l.mine && <button onClick={() => act({ action: 'delete', list_id: l.id })} className="text-xs underline">Delete list</button>}
            </div>
            {l.items.length === 0 ? (
              <p className="mt-2 text-sm">Empty.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {l.items.map((i) => {
                  const full = i.start_sec == null || i.end_sec == null;
                  const key = `${i.track_id}:${i.start_sec ?? 0}:${i.end_sec ?? 0}`;
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F5E6D3]/60 p-2">
                      <button
                        onClick={() => player.play({ key, trackId: i.track_id, title: i.title, label: i.label || 'Full song', start: Number(i.start_sec ?? 0), end: full ? 0 : Number(i.end_sec) })}
                        className="rounded-full bg-[#FFD54F] px-4 py-2 text-sm font-black"
                      >
                        {player.now?.key === key ? 'Stop' : 'Play'}
                      </button>
                      <div className="min-w-0 flex-1">
                        <Link href={`/sync/track/${i.track_id}`} className="font-bold underline-offset-2 hover:underline">{i.title}</Link>
                        <div className="text-xs">{i.label || 'Full song'}{!full ? ` · ${clock(Number(i.start_sec))} to ${clock(Number(i.end_sec))}` : ''}</div>
                      </div>
                      <button onClick={() => act({ action: 'remove', item_id: i.id })} className="text-xs underline">Remove</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
