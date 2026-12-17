/* POST /api/disconnect  { id }          -> removes one connected account.
   POST /api/disconnect  { everything: true } -> removes every account, every stored token,
   and signs out. Each person can reach only their own: the session on their own phone
   names them. */
import { currentSession, clearSessionCookie } from './_lib/session.js';
import { listAccounts, deleteAccount, deleteEverything } from './_lib/store.js';
import { PROVIDERS } from './_lib/providers.js';
import { jsonBody, send, sameSiteWrite } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { error: 'Not allowed.' });
  const s = currentSession(req);
  if (!s) return send(res, 401, { error: 'Please sign in again.' });
  const owner = s.owner;
  const b = await jsonBody(req);
  const accounts = await listAccounts(owner, s.key);
  const targets = b.everything ? accounts : accounts.filter((a) => a.id === b.id);
  for (const a of targets) { try { await PROVIDERS[a.provider].revoke(a.refresh()); } catch { /* still delete */ } }
  if (b.everything) {
    await deleteEverything(owner);
    return send(res, 200, { deleted: 'everything' }, { 'Set-Cookie': clearSessionCookie() });
  }
  for (const a of targets) await deleteAccount(owner, a.id);
  return send(res, 200, { deleted: targets.length });
}
