/* GET /api/today?tz=America/Chicago
   Signed out: { signedIn: false, ready }       (ready: whether Microsoft sign-in is switched on; no secrets)
   Signed in:  { signedIn: true, ready, accounts, events, needs }
   Only the owner can be signed in (TRUDAZE_OWNER_EMAILS); everyone else gets nothing but signedIn: false. */
import { currentOwner } from './_lib/session.js';
import { today } from './_lib/today.js';
import { providerReady } from './_lib/providers.js';
import { query, send, safeTz } from './_lib/http.js';

export default async function handler(req, res) {
  const ready = { microsoft: providerReady('microsoft') };
  let owner = null;
  try { owner = currentOwner(req); } catch { owner = null; }
  if (!owner) return send(res, 200, { signedIn: false, ready });
  const tz = safeTz(query(req).tz);
  try {
    return send(res, 200, { signedIn: true, ready, ...(await today(owner, tz)) });
  } catch (e) {
    console.error('trudaze today', String(e.message || e).slice(0, 120));
    return send(res, 500, { signedIn: true, ready, error: 'Could not read your accounts just now.' });
  }
}
