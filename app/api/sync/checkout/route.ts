import { guard, json, origin } from '@/lib/sync/http';
import { stripe } from '@/lib/sync/access';
import { lookupKey, planOf, TRIAL_DAYS, type Interval } from '@/lib/sync/plans';

export const dynamic = 'force-dynamic';

/**
 * Start a free month: Stripe Checkout, subscription mode, 30-day trial.
 *
 * TRIAL_NEEDS_CARD decides whether a card is asked for at the start. It is false here, so a supervisor
 * can start the free month without one, and the trial simply ends if no card is ever added -- nobody is
 * charged by surprise ("NOTHING IS EVER FORCED IN GPMx"). GD, 2026-11-29: "yes to all" -- no card needed for the free month. Flip it to true to ask
 * for a card up front.
 */
const TRIAL_NEEDS_CARD = false;

export async function POST(req: Request) {
  const g = await guard({ needAccess: false });
  if ('res' in g) return g.res;
  if (g.v.preview) return json({ error: 'preview' }, 400);
  if (g.v.account && g.v.hasAccess) return json({ url: '/sync/catalog' });
  const body = (await req.json().catch(() => ({}))) as { plan?: string; interval?: string };
  const plan = planOf(body.plan);
  const interval: Interval = body.interval === 'year' ? 'year' : 'month';
  if (!plan) return json({ error: 'plan' }, 400);
  const s = await stripe();
  if (!s) return json({ error: 'billing_unavailable' }, 503);
  const prices = await s.prices.list({ lookup_keys: [lookupKey(plan.key, interval)], active: true, limit: 1 });
  const price = prices.data[0];
  if (!price) return json({ error: 'billing_unavailable' }, 503);
  const base = origin(req);
  const session = await s.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: price.id, quantity: 1 }],
    customer_email: g.v.email,
    client_reference_id: g.v.email,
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
