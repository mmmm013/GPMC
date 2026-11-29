'use client';

import { useCallback, useEffect, useState } from 'react';

type Member = { email: string; role: string };

/* The owner adds the people on their plan by email. Each signs in with their own emailed link. */
export default function TeamSeats({ owner }: { owner: boolean }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [seats, setSeats] = useState(1);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/sync/team', { cache: 'no-store' }).catch(() => null);
    if (r && r.ok) {
      const b = await r.json();
      setMembers(b.members);
      setSeats(b.seats);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (action: 'add' | 'remove', who: string) => {
    setMsg('');
    const r = await fetch('/api/sync/team', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, email: who }) }).catch(() => null);
    const b = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) setMsg(b.error === 'seats_full' ? 'Every seat is taken.' : b.error === 'already_on_an_account' ? 'That email is already on a supervisor account.' : 'That did not work. Please try again.');
    setEmail('');
    load();
  };
  return (
    <div className="rounded-3xl bg-white p-5">
      <h2 className="text-xl font-black text-[#8B4513]">Your team</h2>
      <p className="text-sm">{members.length} of {seats} seats used.</p>
      <ul className="mt-3 space-y-1">
        {members.map((m) => (
          <li key={m.email} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{m.email}{m.role === 'owner' ? ' (you, owner)' : ''}</span>
            {owner && m.role !== 'owner' && <button onClick={() => act('remove', m.email)} className="text-xs underline">Remove</button>}
          </li>
        ))}
      </ul>
      {owner && members.length < seats && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (email) act('add', email); }}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@studio.com" className="flex-1 rounded-xl border border-[#8B4513]/30 px-3 py-2" />
          <button className="rounded-full bg-[#FFD54F] px-4 py-2 font-black">Add</button>
        </form>
      )}
      {msg && <p className="mt-2 text-sm">{msg}</p>}
      <p className="mt-2 text-xs text-[#5D4037]">People you add sign in at gputnammusic.com/sync with their own email.</p>
    </div>
  );
}
