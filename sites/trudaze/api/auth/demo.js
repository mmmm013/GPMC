/* Local tests only: a pretend sign-in with a pretend account. Off unless TRUDAZE_DEMO=1,
   and never on production. /api/auth/demo pretends to be the owner; /api/auth/demo?as=person
   pretends to be someone else. Both get their own random session and key, as a real sign-in gives. */
import { demoMode, newPerson, sessionCookie } from '../_lib/session.js';
import { saveAccount } from '../_lib/store.js';
import { query, redirect, send } from '../_lib/http.js';

export default async function handler(req, res) {
  if (!demoMode()) return send(res, 404, 'Not found');
  const p = newPerson();
  const person = query(req).as === 'person';
  await saveAccount(p.owner, 'microsoft', person ? 'person@farm.example' : 'greg@business.example', person ? 'demo-refresh-person' : 'demo-refresh-ms', p.key);
  return redirect(res, '/app/?note=connected', [sessionCookie(p.owner, p.key)]);
}
