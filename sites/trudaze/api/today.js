/* GET /api/today?tz=America/Chicago
   Signed out: { signedIn: false, ready }       (ready: whether Microsoft sign-in is switched on; no secrets)
   Signed in:  { signedIn: true, ready, accounts, events, needs }
   Each signed-in person gets only their own accounts: the session cookie on their own phone
   names them and carries the key their sealed Microsoft key opens with (session.js). Nothing
   read here is stored or logged, and neither is the address Microsoft gives for Settings.
   The cookie is renewed each time, so it lasts while they keep using TruDaze. */
import { currentSession, sessionCookie } from './_lib/session.js';
import { today } from './_lib/today.js';
import { providerReady } from './_lib/providers.js';
import { query, send, safeTz } from './_lib/http.js';

export default async function handler(req, res) {
  const ready = { microsoft: providerReady('microsoft') };
  let s = null;
  try { s = currentSession(req); } catch { s = null; }
  if (!s) return send(res, 200, { signedIn: false, ready });
  const tz = safeTz(query(req).tz);
  const renew = { 'Set-Cookie': sessionCookie(s.owner, s.key) };
  try {
    return send(res, 200, { signedIn: true, ready, ...(await today(s.owner, tz, s.key)) }, renew);
  } catch (e) {
    console.error('trudaze today', String(e.message || e).slice(0, 80).replace(/[\w.+-]+@[\w.-]+/g, '[address]'));
    return send(res, 500, { signedIn: true, ready, error: 'Could not read your accounts just now.' }, renew);
  }
}
