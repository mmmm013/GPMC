/* Steer AI: was this checkout paid? Answers only {paid, booking_ref, hours, travel, amount_total}; no buyer data. */
import { stripe } from '@/lib/sync/access';
import { PRODUCT, SESSION_ID, cors, foreignOrigin, isTravel, reply, tooMany } from '@/lib/steerAi/pay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(req: Request) {
  return new Response(null, { status: foreignOrigin(req) ? 403 : 204, headers: cors(req) });
}

const NO = { paid: false, booking_ref: null, hours: null, travel: null, amount_total: null };

export async function GET(req: Request) {
  if (foreignOrigin(req)) return reply(req, { error: 'origin' }, 403);
  if (tooMany(req)) return reply(req, { error: 'slow_down' }, 429);
  const id = new URL(req.url).searchParams.get('session_id') ?? '';
  if (!SESSION_ID.test(id)) return reply(req, NO, 400);
  const s = await stripe();
  if (!s) return reply(req, { error: 'billing_unavailable' }, 503);
  try {
    const session = await s.checkout.sessions.retrieve(id);
    const m = session.metadata ?? {};
    if (m.product !== PRODUCT) return reply(req, NO, 404);
    return reply(req, {
      paid: session.payment_status === 'paid',
      booking_ref: m.booking_ref ?? null,
      hours: Number(m.hours) || null,
      travel: isTravel(m.travel) ? m.travel : null,
      amount_total: session.amount_total ?? null,
    });
  } catch {
    return reply(req, NO, 404);
  }
}
