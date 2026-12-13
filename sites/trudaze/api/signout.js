/* POST /api/signout  -> signs out on this phone. Connected accounts stay connected. */
import { clearSessionCookie } from './_lib/session.js';
import { send, sameSiteWrite } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { error: 'Not allowed.' });
  return send(res, 200, { signedOut: true }, { 'Set-Cookie': clearSessionCookie() });
}
