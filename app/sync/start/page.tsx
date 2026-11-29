import { redirect } from 'next/navigation';
import StartButton from '@/components/sync/StartButton';
import { viewer } from '@/lib/sync/access';
import { planOf, money, TRIAL_DAYS } from '@/lib/sync/plans';

export const metadata = { robots: { index: false, follow: false } };

/* Step 2 of starting: signed in, one button to Stripe for the free month. */
export default async function SyncStart({ searchParams }: { searchParams: Promise<{ plan?: string; interval?: string }> }) {
  const sp = await searchParams;
  const plan = planOf(sp.plan) ?? planOf('team')!;
  const interval = sp.interval === 'year' ? 'year' : 'month';
  const here = `/sync/start?plan=${plan.key}&interval=${interval}`;
  const v = await viewer();
  if (!v) redirect(`/sync/signin?next=${encodeURIComponent(here)}`);
  if (v.hasAccess) redirect('/sync/catalog');
  const price = interval === 'month' ? plan.monthly : plan.yearly;
  return (
    <section className="mx-auto max-w-md px-4 pt-10">
      <h1 className="text-3xl font-black text-[#8B4513]">{plan.name}: your free month</h1>
      <p className="mt-2">{plan.who}.</p>
      <div className="mt-6 rounded-3xl bg-white p-6">
        <p className="text-lg">
          <strong>{TRIAL_DAYS} days free.</strong> Then {money(price)} a {interval}.
        </p>
        <p className="mt-1 text-sm text-[#5D4037]">Signed in as {v.email}</p>
        <div className="mt-5">
          <StartButton plan={plan.key} interval={interval} label="Start free month" />
        </div>
        <p className="mt-3 text-xs text-[#5D4037]">Your plan buys access and speed, never rights. Every license is quoted separately, for each use.</p>
      </div>
    </section>
  );
}
