import Link from 'next/link';
import { redirect } from 'next/navigation';
import SyncNav from '@/components/sync/SyncNav';
import TeamSeats from '@/components/sync/TeamSeats';
import ManageBilling from '@/components/sync/ManageBilling';
import { OtherDevice, ChangePlan, SignOut } from '@/components/sync/AccountActions';
import { viewer } from '@/lib/sync/access';

export const metadata = { robots: { index: false, follow: false } };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : null);

export default async function SyncAccount() {
  const v = await viewer();
  if (!v) redirect('/sync/signin?next=/sync/account');
  const a = v.account;
  return (
    <>
      {v.hasAccess && <SyncNav here="account" plan={v.plan?.name} />}
      <section className="mx-auto max-w-3xl space-y-4 px-4 pt-6">
        <h1 className="text-3xl font-black text-[#8B4513]">Account</h1>
        <p className="text-sm">Signed in as {v.email}</p>
        {!a && !v.preview && (
          <div className="rounded-3xl bg-white p-5">
            <p className="font-bold">You do not have a plan yet.</p>
            <Link href="/sync#plans" className="mt-3 inline-block rounded-full bg-[#FFD54F] px-6 py-3 font-black">Start free month</Link>
          </div>
        )}
        {(a || v.preview) && (
          <div className="rounded-3xl bg-white p-5">
            <p className="text-xl font-black text-[#8B4513]">{v.plan?.name ?? a?.plan} plan</p>
            {a && (
              <p className="mt-1 text-sm">
                {a.status === 'trialing' && `Free month until ${day(a.trial_end)}.`}
                {a.status === 'active' && `Renews ${day(a.current_period_end) ?? 'on schedule'}.`}
                {!['trialing', 'active'].includes(a.status) && 'This plan is not open right now. The owner can restart it below.'}
              </p>
            )}
            {v.role === 'owner' && a?.stripe_customer_id && <div className="mt-4"><ManageBilling /></div>}
          </div>
        )}
        {v.role === 'owner' && a?.stripe_subscription_id && <ChangePlan current={a.plan} interval={a.billing_interval === 'year' ? 'year' : 'month'} />}
        {v.hasAccess && (v.plan?.seats ?? 1) > 1 && <TeamSeats owner={v.role === 'owner'} />}
        {(a || v.preview) && <OtherDevice />}
        <SignOut />
      </section>
    </>
  );
}
