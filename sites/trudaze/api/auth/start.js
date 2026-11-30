/* GET /api/auth/start?provider=microsoft|google  -> the provider's sign-in page.
   Used both to sign in and, once signed in, to connect another account. */
import { createHash } from 'node:crypto';
import { PROVIDERS } from '../_lib/providers.js';
import { sign, randomToken } from '../_lib/crypto.js';
import { query, redirect, send, setCookie, baseUrl } from '../_lib/http.js';

export default async function handler(req, res) {
  const { provider, hint } = query(req);
  const P = PROVIDERS[provider];
  if (!P) return send(res, 400, 'Unknown account type.');
  const ready = (process.env.TRUDAZE_SECRET || '').length >= 32
    && (provider === 'microsoft' ? process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET : process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  if (!ready) return redirect(res, '/app/?note=not-ready');
  const state = randomToken(18);
  const verifier = randomToken(48);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const redirectUri = `${baseUrl(req)}/api/auth/callback`;
  const st = sign({ s: state, p: provider, v: verifier, exp: Date.now() + 10 * 60e3 });
  return redirect(res, P.authorizeUrl({ redirectUri, state, challenge, hint }), [setCookie('tdz_st', st, { maxAge: 600 })]);
}
