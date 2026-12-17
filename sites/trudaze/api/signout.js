/* POST /api/signout  -> signs out on this phone. The sealed key opens only with the
   cookie this removes, so it could never be opened again: it is deleted too, rather than
   left behind. The same for everyone, the owner included. */
import { clearSessionCookie, currentSession } from './_lib/session.js';
import { deleteEverything } from './_lib/store.js';
import { send, sameSiteWrite } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { error: 'Not allowed.' });
  const s = currentSession(req);
  if (s) {
    try { await deleteEverything(s.owner); } catch { return send(res, 500, { error: 'That did not work. Please try again.' }); }
  }
  return send(res, 200, { signedOut: true }, { 'Set-Cookie': clearSessionCookie() });
}
