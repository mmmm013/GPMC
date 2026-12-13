/* GET /api/auth/callback  <- Microsoft or Google sends the person back here.
   Signs the owner in (only an address in TRUDAZE_OWNER_EMAILS), or, when already signed
   in, adds the account. The refresh token is sealed before it is stored. */
import { PROVIDERS } from '../_lib/providers.js';
import { verify } from '../_lib/crypto.js';
import { query, redirect, cookies, setCookie, baseUrl } from '../_lib/http.js';
import { currentOwner, ownerKeyFor, sessionCookie } from '../_lib/session.js';
import { saveAccount } from '../_lib/store.js';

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
    let owner = currentOwner(req);
    const set = [clearState];
    if (!owner) {
      owner = ownerKeyFor(me.email);
      if (!owner) return back('not-owner');
      set.push(sessionCookie(owner));
    }
    if (!tok.refresh_token) return redirect(res, '/app/?note=no-offline', set);
    await saveAccount(owner, st.p, me.email, tok.refresh_token);
    return redirect(res, '/app/?note=connected', set);
  } catch (e) {
    console.error('trudaze callback', st.p, String(e.message || e).slice(0, 120));
    return back('failed');
  }
}
