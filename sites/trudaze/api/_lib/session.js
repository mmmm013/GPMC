/* Sign-in. Two kinds of session, one cookie (tdz, signed, HttpOnly, on that phone only):

   The owner: an address listed in TRUDAZE_OWNER_EMAILS (comma-separated). Every listed
   address is the same owner, so his mailboxes land on the same panel. Unchanged since v1.

   Anyone else who signs in with Microsoft: a person. Their session gets a random id (it is
   not their address and is not derived from it) and a random key that lives only in this
   cookie. Their sealed key in the database opens only with that cookie (crypto.js, v2), so
   nobody else, the owner included, can read their calendar or mail. */
import { sign, verify, idFor, randomToken } from './crypto.js';
import { cookies, setCookie } from './http.js';

const COOKIE = 'tdz';
const DAYS = 30;          /* the owner, as before */
export const PERSON_DAYS = 90; /* a person; renewed each time their Today screen opens */
export const PERSON_PREFIX = 'p_';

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

/* A new person's session: a random id and a random 32-byte key, both only in the cookie. */
export function newPerson() {
  return { owner: PERSON_PREFIX + randomToken(18), key: randomToken(32) };
}

export function isPerson(owner) { return typeof owner === 'string' && owner.startsWith(PERSON_PREFIX); }

/* { owner, key } for this request, or null. key is null for the owner (his seal is v1). */
export function currentSession(req) {
  if (demoMode() && cookies(req)[COOKIE] === 'demo') return { owner: 'demo-owner', key: null };
  const p = verify(cookies(req)[COOKIE]);
  if (!p || !p.o) return null;
  if (isPerson(p.o)) return typeof p.k === 'string' && p.k.length >= 43 ? { owner: p.o, key: p.k } : null;
  return { owner: p.o, key: null };
}

export function currentOwner(req) {
  const s = currentSession(req);
  return s ? s.owner : null;
}

export function sessionCookie(owner, key) {
  if (key) return setCookie(COOKIE, sign({ o: owner, k: key, exp: Date.now() + PERSON_DAYS * 864e5 }), { maxAge: PERSON_DAYS * 86400 });
  return setCookie(COOKIE, sign({ o: owner, exp: Date.now() + DAYS * 864e5 }), { maxAge: DAYS * 86400 });
}

export function clearSessionCookie() {
  return setCookie(COOKIE, '', { maxAge: 0 });
}
