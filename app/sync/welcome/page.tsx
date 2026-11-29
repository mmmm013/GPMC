import { redirect } from 'next/navigation';
import Link from 'next/link';
import { viewer, stripe } from '@/lib/sync/access';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { planOf } from '@/lib/sync/plans';

export const metadata = { robots: { index: false, follow: false } };

/**
 * Stripe brings the supervisor back here (LLBP-051: every payment link brings the buyer back to us).
 * The Checkout session is read from Stripe itself, and the account is opened only when it belongs to
 * the person signed in and carries this tool's plan. Running it twice opens nothing twice.
 */
export default async function SyncWelcome({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const sp = await searchParams;
  const v = await viewer();
  if (!v) redirect('/sync/signin?next=/sync/account');
  const s = await stripe();
  let ok = false;
  if (s && sp.session_id && /^cs_[A-Za-z0-9_]+$/.test(sp.session_id)) {
    const cs = await s.checkout.sessions.retrieve(sp.session_id, { expand: ['subscription'] }).catch(() => null);
    const sub = cs?.subscription && typeof cs.subscription === 'object' ? cs.subscription : null;
    const plan = planOf(cs?.metadata?.plan);
    const who = (cs?.customer_details?.email || cs?.customer_email || '').toLowerCase();
    if (cs && sub && plan && cs.metadata?.source === 'gpm_sync' && who === v.email) {
      const row = {
        owner_email: v.email,
        plan: plan.key,
        billing_interval: cs.metadata?.interval === 'year' ? 'year' : 'month',
        seats: plan.seats,
        stripe_customer_id: typeof cs.customer === 'string' ? cs.customer : cs.customer?.id ?? null,
        stripe_subscription_id: sub.id,
        stripe_checkout_session_id: cs.id,
        status: sub.status,
        trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        status_checked_at: new Date().toISOString(),
      };
      const up = await supabaseAdmin.from('sync_accounts').upsert(row, { onConflict: 'stripe_subscription_id' }).select('id').single();
      if (up.data) {
        await supabaseAdmin.from('sync_members').upsert({ account_id: up.data.id, email: v.email, role: 'owner' }, { onConflict: 'account_id,email' });
        ok = true;
      }
    }
  }
  if (ok) redirect('/sync/catalog');
  return (
    <section className="mx-auto max-w-md px-4 pt-10">
      <h1 className="text-3xl font-black text-[#8B4513]">Almost there</h1>
      <p className="mt-3">We could not open your account from this page. Please sign in with the same email you used at checkout.</p>
      <p className="mt-3">
        <Link href="/sync/account" className="font-bold underline">Go to your account</Link> · Questions: reachus@gputnammusic.com
      </p>
    </section>
  );
}
