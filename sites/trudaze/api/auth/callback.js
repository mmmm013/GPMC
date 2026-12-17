/* GET /api/auth/callback  <- Microsoft or Google sends the person back here.
   Signs the person in, or, when already signed in on this phone, adds the account.
   The owner (an address in TRUDAZE_OWNER_EMAILS) signs in exactly as before. Anyone else
   gets their own session: a random id and a random key kept only in their cookie, and
   their refresh token is sealed with that key (crypto.js, v2), so only their own phone's
   cookie can open it. Only the sealed key and the sealed address are stored. */
import { PROVIDERS } from '../_lib/providers.js';
import { verify } from '../_lib/crypto.js';
import { query, redirect, cookies, setCookie, baseUrl } from '../_lib/http.js';
import { currentSession, ownerKeyFor, sessionCookie, newPerson } from '../_lib/session.js';
import { saveAccount, deleteUnusedPeople } from '../_lib/store.js';

export default async function handler(req, res) {
  const q = query(req);
  const clearState = setCookie('tdz_st', '', { maxAge: 0 });
  const back = (why) => redirect(res, `/app/?note=${why}`, [clearState]);
  const st = verify(cookies(req).tdz_st);
  if (q.error) return back('cancelled');
  if (!st || !q.code || q.state !== st.s) return back('expired');
  const P = PROVIDERS[st.p];
  try {
    const redirectUri = `${baseUrl(req)}/api/auth/callback`;
    const tok = await P.exchange({ code: q.code, redirectUri, verifier: st.v });
    const me = await P.whoami(tok.access_token);
    let s = currentSession(req);
    const set = [clearState];
    if (!s) {
      const owner = ownerKeyFor(me.email);
      s = owner ? { owner, key: null } : newPerson();
      set.push(sessionCookie(s.owner, s.key));
    }
    if (!tok.refresh_token) return redirect(res, '/app/?note=no-offline', set);
    await saveAccount(s.owner, st.p, me.email || 'Outlook', tok.refresh_token, s.key);
    try { await deleteUnusedPeople(); } catch { /* tidying only */ }
    return redirect(res, '/app/?note=connected', set);
  } catch (e) {
    console.error('trudaze callback', st.p, String(e.message || e).slice(0, 120));
    return back('failed');
  }
}
