import { guard, json } from '@/lib/sync/http';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { switchPlan } from '@/lib/sync/billing';
import { planOf, type Interval } from '@/lib/sync/plans';

export const dynamic = 'force-dynamic';

/* Change plan or monthly/yearly, by the account owner, on our own Account page (Stripe's portal cannot
   switch between inline prices; lib/sync/billing.ts says why). A plan with fewer seats than the people
   on the account is refused until people are removed: nobody is locked out by surprise. */
export async function POST(req: Request) {
  const g = await guard({ needAccess: false });
  if ('res' in g) return g.res;
  if (g.v.preview) return json({ ok: true, preview: true });
  const a = g.v.account;
  if (!a || g.v.role !== 'owner' || !a.stripe_subscription_id) return json({ error: 'owner_only' }, 403);
  const b = (await req.json().catch(() => ({}))) as { plan?: string; interval?: string };
  const plan = planOf(b.plan);
  const interval: Interval = b.interval === 'year' ? 'year' : 'month';
  if (!plan) return json({ error: 'plan' }, 400);
  if (plan.key === a.plan && interval === a.billing_interval) return json({ ok: true });
  const { count } = await supabaseAdmin.from('sync_members').select('email', { count: 'exact', head: true }).eq('account_id', a.id);
  if ((count ?? 1) > plan.seats) return json({ error: 'too_many_people', seats: plan.seats }, 409);
  try {
    const sub = await switchPlan(a.stripe_subscription_id, plan, interval);
    await supabaseAdmin
      .from('sync_accounts')
      .update({ plan: plan.key, billing_interval: interval, seats: plan.seats, status: sub.status, status_checked_at: new Date().toISOString() })
      .eq('id', a.id);
    return json({ ok: true });
  } catch {
    return json({ error: 'billing_unavailable' }, 503);
  }
}
