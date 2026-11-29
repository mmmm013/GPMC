/* Steer AI: one visit's Stripe Checkout, asked for by 2gdp.com. The price is computed here. See lib/steerAi/pay.ts. */
import { stripe } from '@/lib/sync/access';
import { BOOKING_REF, CANCEL_URL, MAX_HOURS, PRODUCT, RATE_CENTS, SUCCESS_URL, cors, foreignOrigin, isTravel, reply, tooMany } from '@/lib/steerAi/pay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(req: Request) {
  return new Response(null, { status: foreignOrigin(req) ? 403 : 204, headers: cors(req) });
}

export async function POST(req: Request) {
  if (foreignOrigin(req)) return reply(req, { error: 'origin' }, 403);
  if (tooMany(req)) return reply(req, { error: 'slow_down' }, 429);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const hours = Number(body.hours);
  const travel = body.travel;
  const ref = typeof body.booking_ref === 'string' ? body.booking_ref : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : '';
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) return reply(req, { error: 'hours' }, 400);
  if (!isTravel(travel)) return reply(req, { error: 'travel' }, 400);
  if (!BOOKING_REF.test(ref)) return reply(req, { error: 'booking_ref' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return reply(req, { error: 'email' }, 400);

  const s = await stripe();
  if (!s) return reply(req, { error: 'billing_unavailable' }, 503);
  try {
    const session = await s.checkout.sessions.create({
      mode: 'payment',
      customer_email: email,
      client_reference_id: ref,
      line_items: [
        {
          quantity: hours,
          price_data: {
            currency: 'usd',
            unit_amount: RATE_CENTS[travel],
            product_data: {
              name: 'Steer AI visit, per hour',
              description: `Gregory Putnam, Normal, Illinois. ${travel === 'driving' ? 'Driving in' : 'Flying in'}.`,
            },
          },
        },
      ],
      metadata: { product: PRODUCT, booking_ref: ref, hours: String(hours), travel },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: SUCCESS_URL,
      cancel_url: CANCEL_URL,
    });
    if (!session.url) return reply(req, { error: 'try_again' }, 502);
    return reply(req, { url: session.url, session_id: session.id });
  } catch (e) {
    console.error('[steer-ai/checkout] not made', e instanceof Error ? e.message : e);
    return reply(req, { error: 'try_again' }, 502);
  }
}
