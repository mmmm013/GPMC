import { guard, json, origin } from '@/lib/sync/http';
import { stripe } from '@/lib/sync/access';

export const dynamic = 'force-dynamic';

/* The account owner manages the plan (add a card, change plan, cancel) in Stripe's own billing page. */
export async function POST(req: Request) {
  const g = await guard({ needAccess: false });
  if ('res' in g) return g.res;
  if (g.v.role !== 'owner' || !g.v.account?.stripe_customer_id) return json({ error: 'owner_only' }, 403);
  const s = await stripe();
  if (!s) return json({ error: 'billing_unavailable' }, 503);
  const p = await s.billingPortal.sessions.create({ customer: g.v.account.stripe_customer_id, return_url: `${origin(req)}/sync/account` });
  return json({ url: p.url });
}
