/* Local tests only: a pretend sign-in with pretend accounts. Off unless TRUDAZE_DEMO=1,
   and never on production. */
import { demoMode } from '../_lib/session.js';
import { saveAccount } from '../_lib/store.js';
import { redirect, send, setCookie } from '../_lib/http.js';

export default async function handler(req, res) {
  if (!demoMode()) return send(res, 404, 'Not found');
  await saveAccount('demo-owner', 'microsoft', 'greg@business.example', 'demo-refresh-ms');
  await saveAccount('demo-owner', 'google', 'greg.home@gmail.example', 'demo-refresh-g');
  return redirect(res, '/app/', [setCookie('tdz', 'demo', { maxAge: 3600 })]);
}
