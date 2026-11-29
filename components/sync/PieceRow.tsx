'use client';

import Link from 'next/link';
import { usePlayer } from './SyncPlayer';
import SaveButton from './SaveButton';
import { clock } from '@/lib/sync/match';

/* One stretch of a song: play just that stretch, save it, or ask for a license on it. */
export default function PieceRow({ trackId, title, label, firstLine, start, end, full }: { trackId: string; title: string; label: string; firstLine?: string | null; start: number; end: number; full?: boolean }) {
  const player = usePlayer();
  const key = `${trackId}:${start}:${end}`;
  const on = player.now?.key === key;
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3">
      <button
        onClick={() => player.play({ key, trackId, title, label, start, end: full ? 0 : end })}
        className={`rounded-full px-4 py-2 text-sm font-black ${on ? 'bg-[#2C2418] text-[#F5E6D3]' : 'bg-[#FFD54F]'}`}
        aria-label={`${on ? 'Stop' : 'Play'} ${label}`}
      >
        {on ? 'Stop' : 'Play'}
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">
          {label}
          {!full && <span className="font-normal"> · {clock(end - start)} long · {clock(start)} to {clock(end)}</span>}
        </div>
        {firstLine && <div className="text-xs italic">“{firstLine}”</div>}
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
        <SaveButton trackId={trackId} label={label} start={full ? null : start} end={full ? null : end} />
        <Link href={`/sync/license?track=${trackId}${full ? '' : `&start=${start}&end=${end}`}`} className="rounded-full border border-[#8B4513]/40 px-3 py-2 text-xs font-bold">
          License
        </Link>
      </div>
    </li>
  );
}
