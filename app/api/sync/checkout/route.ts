import { json, origin } from '@/lib/sync/http';
import { syncIsOn } from '@/lib/sync/switch';
import { stripe, viewer } from '@/lib/sync/access';
import { priceData } from '@/lib/sync/billing';
import { planOf, TRIAL_DAYS, type Interval } from '@/lib/sync/plans';

export const dynamic = 'force-dynamic';

/**
 * Start a free month: Stripe Checkout, subscription mode, 30-day trial, price handed over inline from
 * lib/sync/plans.ts (nothing to set up in Stripe first). Stripe asks for the email; /sync/welcome reads it
 * back from Stripe and signs that browser in.
 *
 * TRIAL_NEEDS_CARD = false. GD, 2026-11-29: "yes to all" -- no card needed for the free month. If no card
 * is ever added, the trial simply ends and nobody is charged ("NOTHING IS EVER FORCED IN GPMx").
 */
const TRIAL_NEEDS_CARD = false;

export async function POST(req: Request) {
  if (!syncIsOn()) return json({ error: 'not_found' }, 404);
  const v = await viewer();
  if (v?.preview) return json({ error: 'preview' }, 400);
  if (v?.hasAccess) return json({ url: '/sync/catalog' });
  const body = (await req.json().catch(() => ({}))) as { plan?: string; interval?: string };
  const plan = planOf(body.plan);
  const interval: Interval = body.interval === 'year' ? 'year' : 'month';
  if (!plan) return json({ error: 'plan' }, 400);
  const s = await stripe();
  if (!s) return json({ error: 'billing_unavailable' }, 503);
  const base = origin(req);
  const session = await s.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ quantity: 1, price_data: await priceData(s, plan, interval) }],
    ...(v?.email ? { customer_email: v.email } : {}),
    payment_method_collection: TRIAL_NEEDS_CARD ? 'always' : 'if_required',
    subscription_data: {
      trial_period_days: TRIAL_DAYS,
      trial_settings: { end_behavior: { missing_payment_method: 'cancel' } },
      metadata: { source: 'gpm_sync', plan: plan.key, interval, seats: String(plan.seats) },
    },
    metadata: { source: 'gpm_sync', plan: plan.key, interval },
    success_url: `${base}/sync/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/sync`,
  });
  return json({ url: session.url });
}
