/* GET /api/today?tz=America/Chicago  -> { signedIn, accounts, people } */
import { currentOwner } from './_lib/session.js';
import { today } from './_lib/today.js';
import { query, send, safeTz } from './_lib/http.js';

export default async function handler(req, res) {
  const owner = currentOwner(req);
  if (!owner) return send(res, 200, { signedIn: false });
  const tz = safeTz(query(req).tz);
  try {
    return send(res, 200, { signedIn: true, ...(await today(owner, tz)) });
  } catch (e) {
    console.error('trudaze today', String(e.message || e).slice(0, 120));
    return send(res, 500, { signedIn: true, error: 'Could not read your accounts just now.' });
  }
}

