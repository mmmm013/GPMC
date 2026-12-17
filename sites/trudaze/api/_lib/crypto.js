/* One secret (TRUDAZE_SECRET) gives two keys: one signs the sign-in cookie, one goes into
   the lock on account tokens at rest (AES-256-GCM). Neither key is ever stored.

   Every seal is a person's own (v2), the owner's too: the lock also needs a random key that
   lives only in that person's sign-in cookie, on their own phone. The database holds the
   sealed key; the server holds TRUDAZE_SECRET; neither one alone can open it. The old seal
   (v1), which the server's secret opened alone, is retired: it is neither made nor opened. */
import { createHmac, createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

function root() {
  const s = process.env.TRUDAZE_SECRET || '';
  if (s.length < 32) throw new Error('TRUDAZE_SECRET is missing or shorter than 32 characters');
  return s;
}
function key(info) {
  return Buffer.from(hkdfSync('sha256', root(), 'trudaze-v1', info, 32));
}

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = createHmac('sha256', key('cookie')).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const want = createHmac('sha256', key('cookie')).update(body).digest();
  let got;
  try { got = Buffer.from(mac, 'base64url'); } catch { return null; }
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (p.exp && Date.now() > p.exp) return null;
    return p;
  } catch { return null; }
}

/* The person's own key, from their cookie, mixed with the server's: both are needed. */
function personKey(own) {
  const k = Buffer.from(String(own), 'base64url');
  if (k.length < 32) throw new Error('person key too short');
  return Buffer.from(hkdfSync('sha256', Buffer.concat([key('tokens'), k]), 'trudaze-v2', 'person-tokens', 32));
}

export function seal(text, own) {
  if (!own) throw new Error('a key is sealed only with its own person\'s key, from their phone');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', personKey(own), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `v2.${b64u(iv)}.${b64u(c.getAuthTag())}.${b64u(enc)}`;
}

export function unseal(blob, own) {
  const [v, iv, tag, enc] = String(blob).split('.');
  if (v !== 'v2') throw new Error('unknown or retired token format');
  if (!own) throw new Error('this key opens only with its own person\'s cookie');
  const d = createDecipheriv('aes-256-gcm', personKey(own), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
}

/* A row's id: stable for one account on one phone, so connecting it again replaces it. It is
   an HMAC keyed with that person's own key as well as the server's, so without their phone
   it cannot be matched to an address, even by someone who guesses the address. */
export function idFor(text, own) {
  if (!own) throw new Error('an id is made only with its own person\'s key');
  const k = Buffer.from(String(own), 'base64url');
  const idKey = Buffer.from(hkdfSync('sha256', Buffer.concat([key('ids'), k]), 'trudaze-v2', 'person-ids', 32));
  return createHmac('sha256', idKey).update(String(text).trim().toLowerCase()).digest('hex').slice(0, 32);
}

export function randomToken(n = 24) { return randomBytes(n).toString('base64url'); }
