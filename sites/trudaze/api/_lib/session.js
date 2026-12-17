/* Sign-in. One kind of session, for everyone, the owner included (cookie tdz, signed,
   HttpOnly, on that phone only).

   Whoever signs in with Microsoft gets a session with a random id (it is not their address
   and is not derived from it) and a random key that lives only in this cookie. Their sealed
   key in the database opens only with that cookie (crypto.js, v2), so nobody else, the
   owner included, can read their calendar or mail, and the server's secret alone opens
   nothing. A second mailbox connected on the same phone joins the same session.

   The owner used to have his own kind of session, sealed with the server's secret alone
   (v1, from TRUDAZE_OWNER_EMAILS). That is retired: an old owner cookie is not accepted,
   and he connects like everyone else. */
import { sign, verify, randomToken } from './crypto.js';
import { cookies, setCookie } from './http.js';

const COOKIE = 'tdz';
export const PERSON_DAYS = 90; /* renewed each time their Today screen opens */
export const PERSON_PREFIX = 'p_';

export function demoMode() {
  return process.env.TRUDAZE_DEMO === '1' && process.env.VERCEL_ENV !== 'production';
}

/* A new session: a random id and a random 32-byte key, both only in the cookie. */
export function newPerson() {
  return { owner: PERSON_PREFIX + randomToken(18), key: randomToken(32) };
}

export function isPerson(owner) { return typeof owner === 'string' && owner.startsWith(PERSON_PREFIX); }

/* { owner, key } for this request, or null. Every session carries its own key. */
export function currentSession(req) {
  const p = verify(cookies(req)[COOKIE]);
  if (!p || !p.o || !isPerson(p.o)) return null;
  return typeof p.k === 'string' && p.k.length >= 43 ? { owner: p.o, key: p.k } : null;
}

export function sessionCookie(owner, key) {
  if (!key) throw new Error('every session carries its own key');
  return setCookie(COOKIE, sign({ o: owner, k: key, exp: Date.now() + PERSON_DAYS * 864e5 }), { maxAge: PERSON_DAYS * 86400 });
}

export function clearSessionCookie() {
  return setCookie(COOKIE, '', { maxAge: 0 });
}
