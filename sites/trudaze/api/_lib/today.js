/* Reads each connected account, then builds the Today list. Used by /api/today and, to
   find "Caden" when he says "Tell Caden yes", by /api/draft. */
import { listAccounts, updateRefresh } from './store.js';
import { PROVIDERS, accessFor } from './providers.js';
import { buildToday } from './triage.js';
import { demoMode } from './session.js';
import { demoInbox, demoEvents } from './demo.js';

export async function readAccounts(owner) {
  const accounts = await listAccounts(owner);
  const now = new Date();
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 864e5);
  return Promise.all(accounts.map(async (a) => {
    if (demoMode()) return { id: a.id, provider: a.provider, email: a.email, mail: demoInbox(a.provider), events: demoEvents(a.provider), ok: true };
    try {
      const { access, newRefresh } = await accessFor(a);
      if (newRefresh) await updateRefresh(owner, a.id, newRefresh);
      const P = PROVIDERS[a.provider];
      const [mail, events] = await Promise.all([P.inbox(access, a.email).catch(() => []), P.events(access, start, end).catch(() => [])]);
      return { id: a.id, provider: a.provider, email: a.email, mail, events, ok: true };
    } catch (e) {
      return { id: a.id, provider: a.provider, email: a.email, mail: [], events: [], ok: false, reconnect: /invalid_grant|interaction_required/.test(String(e.code || e.message)) };
    }
  }));
}

export async function today(owner, tz) {
  const accounts = await readAccounts(owner);
  return {
    accounts: accounts.map(({ id, provider, email, ok, reconnect }) => ({ id, provider, email, ok, reconnect: !!reconnect })),
    people: buildToday(accounts, tz),
  };
}
