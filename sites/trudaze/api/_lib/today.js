/* Reads each connected account, then builds the Today screen's two lists:
     events  today's calendar, in time order (only what the calendar holds; nothing is made up)
     needs   "Who needs you today": mail from real people that looks like it wants an answer
   Nothing here is stored. The account's own address (for Settings, and to leave out mail
   from yourself) is asked of Microsoft each time (/me), and kept nowhere. */
import { listAccounts, updateRefresh } from './store.js';
import { PROVIDERS, accessFor } from './providers.js';
import { buildToday, timeLabel } from './triage.js';
import { demoMode } from './session.js';
import { demoInbox, demoEvents, demoWhoami } from './demo.js';

/* key: the person's own key from their cookie (everyone has one, the owner too). */
export async function readAccounts(owner, key) {
  const accounts = await listAccounts(owner, key);
  /* A wide window (yesterday to two days ahead); "today" is picked in the owner's own time zone below. */
  const now = Date.now();
  const start = new Date(now - 864e5);
  const end = new Date(now + 2 * 864e5);
  return Promise.all(accounts.map(async (a) => {
    if (demoMode()) return { id: a.id, provider: a.provider, email: demoWhoami(a.refresh()), mail: demoInbox(), events: demoEvents(), ok: true };
    try {
      const { access, newRefresh } = await accessFor(a);
      if (newRefresh) await updateRefresh(owner, a.id, newRefresh, key);
      const P = PROVIDERS[a.provider];
      const [me, inbox, events] = await Promise.all([P.whoami(access).catch(() => ({ email: '' })), P.inbox(access).catch(() => []), P.events(access, start, end).catch(() => [])]);
      const email = me.email || '';
      const mail = email ? inbox.filter((m) => m.fromEmail !== email) : inbox;
      return { id: a.id, provider: a.provider, email, mail, events, ok: true };
    } catch (e) {
      return { id: a.id, provider: a.provider, email: '', mail: [], events: [], ok: false, reconnect: /invalid_grant|interaction_required/.test(String(e.code || e.message)) };
    }
  }));
}

function dayKey(d, tz) { return new Date(d).toLocaleDateString('en-US', { timeZone: tz }); }

/* Today's events only, as the calendar has them. All-day events first, then by time. */
export function todaysEvents(accounts, tz, now = new Date()) {
  const today = dayKey(now, tz);
  const seen = new Set();
  const out = [];
  for (const a of accounts) {
    for (const e of a.events || []) {
      if (!e.start || seen.has(e.id)) continue;
      /* All-day events: Microsoft gives midnight UTC of the day itself. */
      const key = e.allDay ? new Date(e.start).toLocaleDateString('en-US', { timeZone: 'UTC' }) : dayKey(e.start, tz);
      if (key !== today) continue;
      seen.add(e.id);
      out.push({ title: e.title, allDay: !!e.allDay, start: e.start, time: e.allDay ? 'All day' : timeLabel(e.start, tz), where: e.where || '' });
    }
  }
  return out.sort((x, y) => (y.allDay - x.allDay) || String(x.start).localeCompare(String(y.start)));
}

export async function today(owner, tz, key) {
  const accounts = await readAccounts(owner, key);
  const people = buildToday(accounts.map((a) => ({ ...a, events: [] })), tz);
  return {
    accounts: accounts.map(({ id, provider, email, ok, reconnect }) => ({ id, provider, email, ok, reconnect: !!reconnect })),
    events: todaysEvents(accounts, tz),
    needs: people.map((p) => ({ name: p.name, need: p.items[0].need, more: p.items.length - 1, source: p.items[0].source })),
  };
}
