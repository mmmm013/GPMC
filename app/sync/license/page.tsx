import Link from 'next/link';
import SyncNav from '@/components/sync/SyncNav';
import LicenseForm from '@/components/sync/LicenseForm';
import { requireAccess } from '@/lib/sync/page';
import { trackById } from '@/lib/sync/catalog';
import { clock } from '@/lib/sync/match';

export const metadata = { robots: { index: false, follow: false } };

export default async function SyncLicense({ searchParams }: { searchParams: Promise<{ track?: string; start?: string; end?: string; kind?: string }> }) {
  const sp = await searchParams;
  const v = await requireAccess('/sync/license');
  const t = sp.track ? trackById(sp.track) : null;
  const start = sp.start != null && Number.isFinite(Number(sp.start)) ? Number(sp.start) : null;
  const end = sp.end != null && Number.isFinite(Number(sp.end)) ? Number(sp.end) : null;
  const pull = sp.kind === 'pull' && !!v.plan?.customPulls;
  return (
    <>
      <SyncNav here="license" plan={v.plan?.name} />
      <section className="mx-auto max-w-3xl px-4 pt-6">
        <h1 className="text-3xl font-black text-[#8B4513]">{pull ? 'Custom pull for a project' : 'Request a license'}</h1>
        {v.plan?.priority && <p className="mt-1 text-sm font-bold">Studio: your requests are answered first.</p>}
        {v.plan?.customPulls && !pull && (
          <p className="mt-1 text-sm">
            Need a set of songs pulled for a whole project? <Link href="/sync/license?kind=pull" className="font-bold underline">Ask for a custom pull</Link>
          </p>
        )}
        <div className="mt-5">
          <LicenseForm
            kind={pull ? 'pull' : 'license'}
            email={v.preview ? '' : v.email}
            track={t && !pull ? { id: t.id, title: t.title, artist: t.artist } : null}
            start={t ? start : null}
            end={t ? end : null}
            stretch={t && start != null && end != null ? `${clock(start)} to ${clock(end)}` : null}
            priority={!!v.plan?.priority}
          />
        </div>
      </section>
    </>
  );
}
