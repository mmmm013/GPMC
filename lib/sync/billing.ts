/* Server only. Stripe for the music supervisor tool, with nothing to set up in Stripe's dashboard first.
 *
 * PRICES: handed to Stripe at checkout as inline price_data, from lib/sync/plans.ts (the one place they
 * live). Each plan has one fixed Stripe product, created by this code the first time it is needed
 * (product id gpm_sync_solo / gpm_sync_team / gpm_sync_studio), so every subscription to a plan sits under
 * the same product and the plan can always be read back.
 *
 * WHAT INLINE PRICES COST, PLAINLY: Stripe makes a new Price object for each checkout or plan change, and
 * its own customer portal can only offer plan switches between Prices listed in its settings. So plan
 * switching is NOT in Stripe's portal; it is on our own Account page (switchPlan below), which tells
 * Stripe the new amount for the same subscription. Stripe's portal still handles card, invoices and cancel.
 *
 * PORTAL: its configuration is created through the API on first use (ensurePortal), so nobody has to open
 * Stripe's dashboard to "activate" it. Found again by its metadata, so it is made once.
 */
import type Stripe from 'stripe';
import { stripe } from './access';
import { cents, planOf, PLANS, type Interval, type Plan } from './plans';

export const productId = (plan: Plan) => `gpm_sync_${plan.key}`;

const ensured = new Set<string>();
export async function ensureProduct(s: Stripe, plan: Plan): Promise<string> {
  const id = productId(plan);
  if (ensured.has(id)) return id;
  try {
    await s.products.retrieve(id);
  } catch (e) {
    if ((e as { code?: string }).code !== 'resource_missing') throw e;
    try {
      await s.products.create({
        id,
        name: `G Putnam Music for Music Supervisors: ${plan.name}`,
        description: `${plan.who}. Licenses are quoted separately for each use.`,
        metadata: { gpm_sync_plan: plan.key, ruled: 'GD 2026-11-29' },
      });
    } catch (e2) {
      if ((e2 as { code?: string }).code !== 'resource_already_exists') throw e2;
    }
  }
  ensured.add(id);
  return id;
}

export async function priceData(s: Stripe, plan: Plan, interval: Interval) {
  return { currency: 'usd', product: await ensureProduct(s, plan), unit_amount: cents(plan, interval), recurring: { interval } };
}

/** The plan a subscription is on, read from its product id. */
export function planOfSubscription(sub: Stripe.Subscription): { plan: Plan | null; interval: Interval } {
  const item = sub.items?.data?.[0];
  const prod = typeof item?.price?.product === 'string' ? item.price.product : item?.price?.product?.id;
  const plan = PLANS.find((p) => productId(p) === prod) ?? planOf(sub.metadata?.plan);
  return { plan, interval: item?.price?.recurring?.interval === 'year' ? 'year' : 'month' };
}

/** Change plan or billing interval on the same subscription. Stripe's own proration rules apply. */
export async function switchPlan(subscriptionId: string, plan: Plan, interval: Interval) {
  const s = await stripe();
  if (!s) throw new Error('billing_unavailable');
  const sub = await s.subscriptions.retrieve(subscriptionId);
  const item = sub.items.data[0];
  return s.subscriptions.update(subscriptionId, {
    items: [{ id: item.id, price_data: (await priceData(s, plan, interval)) as Stripe.SubscriptionUpdateParams.Item.PriceData }],
    metadata: { ...sub.metadata, plan: plan.key, interval, seats: String(plan.seats) },
  });
}

let portalId: string | null = null;
export async function ensurePortal(s: Stripe, base: string): Promise<string> {
  if (portalId) return portalId;
  for await (const c of s.billingPortal.configurations.list({ active: true, limit: 100 })) {
    if (c.metadata?.gpm_sync === 'v1') {
      portalId = c.id;
      return c.id;
    }
  }
  const c = await s.billingPortal.configurations.create({
    business_profile: { headline: 'G Putnam Music for music supervisors', privacy_policy_url: `${base}/privacy`, terms_of_service_url: `${base}/terms` },
    default_return_url: `${base}/sync/account`,
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      customer_update: { enabled: false },
      subscription_update: { enabled: false },
    },
    metadata: { gpm_sync: 'v1' },
  });
  portalId = c.id;
  return c.id;
}
