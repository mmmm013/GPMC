/* GET /api/auth/start?provider=microsoft  -> Microsoft's sign-in page.
   Used both to sign in and, once signed in, to connect the account again.
   Until the keys are set in Vercel, it goes back to /app/ with "not switched on yet". */
import { createHash } from 'node:crypto';
import { PROVIDERS, providerReady } from '../_lib/providers.js';
import { sign, randomToken } from '../_lib/crypto.js';
import { query, redirect, send, setCookie, baseUrl } from '../_lib/http.js';

export default async function handler(req, res) {
  const { provider, hint } = query(req);
  const P = PROVIDERS[provider];
  if (!P) return send(res, 400, 'Unknown account type.');
  if (!providerReady(provider)) return redirect(res, '/app/?note=not-ready');
  const state = randomToken(18);
  const verifier = randomToken(48);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const redirectUri = `${baseUrl(req)}/api/auth/callback`;
  const st = sign({ s: state, p: provider, v: verifier, exp: Date.now() + 10 * 60e3 });
  return redirect(res, P.authorizeUrl({ redirectUri, state, challenge, hint }), [setCookie('tdz_st', st, { maxAge: 600 })]);
}
