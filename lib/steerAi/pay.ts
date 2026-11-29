/*
 * Steer AI payments, taken here for 2gdp.com. GD, 2026-11-29: "we should never have to do this. We got the
 * secret keys. We've kept secret keys." A new site never gets its own payment key; it asks the site that already
 * holds it. gputnammusic.com holds STRIPE_SECRET_KEY, so 2gdp.com's Steer AI booking asks these two routes:
 *
 *   POST /api/steer-ai/checkout  -> a Stripe Checkout URL for one visit
 *   GET  /api/steer-ai/verify    -> was that checkout paid (no buyer data comes back)
 *
 * THE PRICE IS SET HERE, never by the caller: $300 an hour driving in, $500 an hour flying in, 1 or 2 hours
 * (GD's ruling, recorded in mmmm013/mc-vektor docs/locks/STEER-AI-RULING-2026-11-29-V1.json). The buyer always
 * comes back to 2gdp.com, never Stripe's thank-you page. An outside caller gains nothing: the price is fixed and
 * the only place a paid checkout leads is a 2gdp.com booking that must already exist and match.
 */
import { NextResponse } from 'next/server';

export const PRODUCT = 'steer_ai';
export const RATE_CENTS = { driving: 30000, flying: 50000 } as const;
export const MAX_HOURS = 2;
export type Travel = keyof typeof RATE_CENTS;

export const SUCCESS_URL = 'https://2gdp.com/steer-ai/booked?session_id={CHECKOUT_SESSION_ID}';
export const CANCEL_URL = 'https://2gdp.com/steer-ai';
const ALLOWED_ORIGINS = new Set(['https://2gdp.com', 'https://www.2gdp.com']);

export const BOOKING_REF = /^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-f]{12}$/;
export const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;

export function isTravel(v: unknown): v is Travel {
  return v === 'driving' || v === 'flying';
}

/** CORS: 2gdp.com and www.2gdp.com only. Server-to-server calls carry no Origin and need none. */
export function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? '';
  const h: Record<string, string> = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    Vary: 'Origin',
  };
  if (ALLOWED_ORIGINS.has(o)) {
    h['Access-Control-Allow-Origin'] = o;
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '600';
  }
  return h;
}

/** A browser on any other site is refused outright. */
export function foreignOrigin(req: Request): boolean {
  const o = req.headers.get('origin');
  return Boolean(o) && !ALLOWED_ORIGINS.has(o!);
}

export const reply = (req: Request, body: unknown, status = 200) => NextResponse.json(body, { status, headers: cors(req) });

/*
 * A light limit, per caller address, per server instance: at most LIMIT calls a minute. gputnammusic.com has no
 * shared rate-limit store, so this only blunts a burst; the fixed price is the real protection.
 */
const LIMIT = 20;
const seen = new Map<string, number[]>();
export function tooMany(req: Request): boolean {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  seen.set(ip, recent);
  if (seen.size > 5000) seen.clear();
  return recent.length > LIMIT;
}
