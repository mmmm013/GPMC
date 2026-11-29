import { notFound } from 'next/navigation';
import SyncNav from '@/components/sync/SyncNav';
import PieceRow from '@/components/sync/PieceRow';
import { requireAccess } from '@/lib/sync/page';
import { trackById } from '@/lib/sync/catalog';
import { clock } from '@/lib/sync/match';

export const metadata = { robots: { index: false, follow: false } };

const WHERE = { opening: 'Instrumental opening', between: 'Instrumental, between sections', ending: 'Instrumental ending' } as const;

export default async function SyncTrack({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await requireAccess(`/sync/track/${id}`);
  const t = trackById(id);
  if (!t) notFound();
  const tagRow = (label: string, list: string[]) =>
    list.length ? (
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="w-24 shrink-0 text-xs font-bold uppercase tracking-[0.15em] text-[#5D4037]">{label}</span>
        {list.map((x) => (
          <span key={x} className="rounded-full bg-white px-3 py-1 text-xs font-bold">{x}</span>
        ))}
      </div>
    ) : null;
  const sections = t.sections.filter((s) => s.start_ok && s.end_ok);
  return (
    <>
      <SyncNav here="catalog" plan={v.plan?.name} />
      <article className="mx-auto max-w-5xl px-4 pt-6">
        <h1 className="text-4xl font-black text-[#8B4513]">{t.title}</h1>
        <p className="mt-1 font-bold text-[#5D4037]">
          {t.artist}
          {t.duration_sec ? ` · ${clock(t.duration_sec)}` : ''}
          {t.bpm ? ` · ${t.bpm} BPM` : ''}
        </p>

        <div className="mt-4 rounded-3xl bg-white/70 p-4 text-sm">
          <p>
            <strong>Writers (ASCAP):</strong> {t.writers?.length ? t.writers.join('; ') : ''}
            {t.credit_note ? `${t.writers?.length ? ' · ' : ''}${t.credit_note}` : ''}
          </p>
          <p className="mt-1"><strong>Publisher:</strong> {t.publisher}</p>
          {t.ascap_work_ids.length === 1 && <p className="mt-1"><strong>ASCAP work ID:</strong> {t.ascap_work_ids[0]}</p>}
        </div>

        <div className="mt-4 space-y-2">
          {tagRow('Mood', t.tags.mood)}
          {tagRow('Themes', t.tags.themes)}
          {tagRow('Genre', t.tags.genre)}
          {tagRow('Tempo', t.tags.tempo)}
          {tagRow('Vocals', t.tags.vocals)}
          {tagRow('Instruments', t.tags.instruments)}
        </div>

        <h2 className="mt-8 text-2xl font-black text-[#8B4513]">Listen</h2>
        <ul className="mt-3 space-y-2">
          <PieceRow trackId={t.id} title={t.title} label="Full song" start={0} end={t.duration_sec ?? 0} full />
        </ul>

        <h2 className="mt-8 text-2xl font-black text-[#8B4513]">Sections</h2>
        {sections.length ? (
          <ul className="mt-3 space-y-2">
            {sections.map((s) => (
              <PieceRow key={s.n} trackId={t.id} title={t.title} label={s.label} firstLine={s.first_line} start={s.start} end={s.end} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm">Section times for this song are not ready yet. The full song plays above.</p>
        )}

        {t.instrumental.length > 0 && (
          <>
            <h2 className="mt-8 text-2xl font-black text-[#8B4513]">Instrumental stretches</h2>
            <p className="text-sm text-[#5D4037]">Music with no singing, inside the song.</p>
            <ul className="mt-3 space-y-2">
              {t.instrumental.map((x) => (
                <PieceRow key={`${x.start}`} trackId={t.id} title={t.title} label={WHERE[x.where]} start={x.start} end={x.end} />
              ))}
            </ul>
          </>
        )}

        <p className="mt-8 rounded-3xl border border-[#8B4513]/20 bg-white p-4 text-sm">
          Streaming only. Licenses are quoted separately, for each use, by G Putnam Music.
        </p>
      </article>
    </>
  );
}
