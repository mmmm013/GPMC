/* POST /api/send  { ticket }  -> sends exactly the previewed message. Only ever called by
   his "Yes, send it" tap. */
import { currentOwner, demoMode } from './_lib/session.js';
import { verify } from './_lib/crypto.js';
import { listAccounts, updateRefresh } from './_lib/store.js';
import { PROVIDERS, accessFor } from './_lib/providers.js';
import { demoSent } from './_lib/demo.js';
import { jsonBody, send, sameSiteWrite } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { error: 'Not allowed.' });
  const owner = currentOwner(req);
  if (!owner) return send(res, 401, { error: 'Please sign in again.' });
  const { ticket } = await jsonBody(req);
  const t = verify(ticket);
  if (!t || t.o !== owner) return send(res, 400, { error: 'That draft is too old. Please make it again.' });

  const account = (await listAccounts(owner)).find((a) => a.id === t.account);
  if (!account) return send(res, 400, { error: 'That account is no longer connected.' });

  if (demoMode()) { demoSent.push({ account: account.email, ...t }); return send(res, 200, { sent: true }); }

  try {
    const { access, newRefresh } = await accessFor(account);
    if (newRefresh) await updateRefresh(owner, account.id, newRefresh);
    const P = PROVIDERS[account.provider];
    if (t.mode === 'reply') await P.reply(access, { messageId: t.messageId, threadId: t.threadId, body: t.body, self: account.email });
    else await P.sendNew(access, { to: t.to, subject: t.subject, body: t.body, self: account.email });
    return send(res, 200, { sent: true });
  } catch (e) {
    console.error('trudaze send', account.provider, String(e.message || e).slice(0, 120));
    return send(res, 502, { error: 'It did not send. Nothing went out. Please try again.' });
  }
}
