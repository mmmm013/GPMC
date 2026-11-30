/* Sign-in. Version 1 serves one person: the owner. Signing in is allowed only for an
   address listed in TRUDAZE_OWNER_EMAILS (comma-separated). Every listed address is the
   same owner, so his business mailbox or either personal Gmail lands on the same panel. */
import { sign, verify, idFor } from './crypto.js';
import { cookies, setCookie } from './http.js';

const COOKIE = 'tdz';
const DAYS = 30;

export function demoMode() {
  return process.env.TRUDAZE_DEMO === '1' && process.env.VERCEL_ENV !== 'production';
}

export function ownerEmails() {
  return (process.env.TRUDAZE_OWNER_EMAILS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export function ownerKeyFor(email) {
  const list = ownerEmails();
  if (!email || !list.includes(String(email).trim().toLowerCase())) return null;
  return idFor(list[0]);
}

export function currentOwner(req) {
  if (demoMode() && cookies(req)[COOKIE] === 'demo') return 'demo-owner';
  const p = verify(cookies(req)[COOKIE]);
  return p && p.o ? p.o : null;
}

export function sessionCookie(owner) {
  return setCookie(COOKIE, sign({ o: owner, exp: Date.now() + DAYS * 864e5 }), { maxAge: DAYS * 86400 });
}

export function clearSessionCookie() {
  return setCookie(COOKIE, '', { maxAge: 0 });
}
