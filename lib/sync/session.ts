/* Server only. Who is signed in to the music supervisor tool -- with no email and no password.
 *
 * Why not Supabase's emailed link: on 2026-11-29 this project's Supabase Auth had never been used (no
 * users), its Site URL was still the default http://localhost:3000, gputnammusic.com was not an allowed
 * redirect, and no outside mail service is set up, so its links would neither arrive nor land. Fixing
 * that is dashboard work for GD (redirects, and mail settings with a mailbox password). GD has a TBI and
 * dashboard chores are hard for him, so this tool needs none of it.
 *
 * How a person gets in, every way proven by something they hold:
 *   1. Starting the free month: Stripe Checkout brings them back to /sync/welcome; the Checkout session,
 *      read from Stripe, names their email. That browser is signed in.
 *   2. A join link: the account owner adds a colleague and gets a one-time link to send them (14 days).
 *   3. Another device: a signed-in person opens Account, "Sign in on another device", and gets a one-time
 *      link (30 minutes) to open there.
 *   4. Lost every device: write to reachus@gputnammusic.com; scripts/sync/issue-sign-in-link.mjs makes a
 *      one-time link without any secret key.
 * The session is a signed cookie (HMAC-SHA256, key derived from the server's own Supabase service key, so
 * no new setting is needed). Membership is checked on every request, so removing a person locks them out.
 */
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const COOKIE = 'gpm_sync';
const DAYS = 180;

function key(): Buffer | null {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return base ? crypto.createHmac('sha256', base).update('gpm-sync-session-v1').digest() : null;
}
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function sign(email: string): string | null {
  const k = key();
  if (!k) return null;
  const body = b64(JSON.stringify({ e: email.toLowerCase(), x: Date.now() + DAYS * 864e5, v: 1 }));
  return `${body}.${b64(crypto.createHmac('sha256', k).update(body).digest())}`;
}

export function verify(token: string | undefined): string | null {
  const k = key();
  if (!k || !token) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', k).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { e?: string; x?: number };
    return p.e && p.x && p.x > Date.now() ? p.e : null;
  } catch {
    return null;
  }
}

export async function sessionEmail(): Promise<string | null> {
  try {
    return verify((await cookies()).get(COOKIE)?.value);
  } catch {
    return null;
  }
}

export function setSession(res: NextResponse, email: string): boolean {
  const t = sign(email);
  if (!t) return false;
  res.cookies.set(COOKIE, t, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DAYS * 86400 });
  return true;
}

export function clearSession(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
}

/* ---- one-time sign-in links (join links and other-device links) ---- */
export const hashToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

export async function makeLink(kind: 'invite' | 'device', email: string, accountId: string, createdBy: string): Promise<string | null> {
  const token = crypto.randomBytes(24).toString('base64url');
  const minutes = kind === 'invite' ? 14 * 24 * 60 : 30;
  const { error } = await supabaseAdmin.from('sync_sign_in_links').insert({
    token_hash: hashToken(token),
    kind,
    email: email.toLowerCase(),
    account_id: accountId,
    created_by: createdBy,
    expires_at: new Date(Date.now() + minutes * 60_000).toISOString(),
  });
  return error ? null : token;
}

/** Use a link once. Returns the email it signs in, or null when it is unknown, used or expired. */
export async function useLink(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const { data } = await supabaseAdmin
    .from('sync_sign_in_links')
    .update({ used_at: new Date().toISOString() })
    .eq('token_hash', hashToken(token))
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .select('email')
    .maybeSingle();
  return (data as { email?: string } | null)?.email ?? null;
}
