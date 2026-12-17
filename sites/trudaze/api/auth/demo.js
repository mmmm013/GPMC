/* Local tests only: a pretend sign-in with a pretend account. Off unless TRUDAZE_DEMO=1,
   and never on production. /api/auth/demo pretends to be the owner; /api/auth/demo?as=person
   pretends to be a new person (their own random session and key, as a real sign-in gives). */
import { demoMode, newPerson, sessionCookie } from '../_lib/session.js';
import { saveAccount } from '../_lib/store.js';
import { query, redirect, send, setCookie } from '../_lib/http.js';

export default async function handler(req, res) {
  if (!demoMode()) return send(res, 404, 'Not found');
  if (query(req).as === 'person') {
    const p = newPerson();
    await saveAccount(p.owner, 'microsoft', 'person@farm.example', 'demo-refresh-person', p.key);
    return redirect(res, '/app/?note=connected', [sessionCookie(p.owner, p.key)]);
  }
  await saveAccount('demo-owner', 'microsoft', 'greg@business.example', 'demo-refresh-ms');
  return redirect(res, '/app/?note=connected', [setCookie('tdz', 'demo', { maxAge: 3600 })]);
}
