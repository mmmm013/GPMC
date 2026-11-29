import { guard, json, origin } from '@/lib/sync/http';
import { stripe } from '@/lib/sync/access';
import { ensurePortal } from '@/lib/sync/billing';

export const dynamic = 'force-dynamic';

/* The account owner adds a card, sees invoices or cancels on Stripe's own billing page. Its settings are
   made through the API on first use (lib/sync/billing.ts ensurePortal): nothing to switch on by hand. */
export async function POST(req: Request) {
  const g = await guard({ needAccess: false });
  if ('res' in g) return g.res;
  if (g.v.role !== 'owner' || !g.v.account?.stripe_customer_id) return json({ error: 'owner_only' }, 403);
  const s = await stripe();
  if (!s) return json({ error: 'billing_unavailable' }, 503);
  try {
    const base = origin(req);
    const p = await s.billingPortal.sessions.create({
      customer: g.v.account.stripe_customer_id,
      configuration: await ensurePortal(s, base),
      return_url: `${base}/sync/account`,
    });
    return json({ url: p.url });
  } catch {
    return json({ error: 'billing_unavailable' }, 503);
  }
}
