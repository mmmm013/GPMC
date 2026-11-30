/* "Who needs you today": mail from real people that looks like it wants an answer, and
   today's and tomorrow's calendar, grouped by person. Each person gets one line on what
   they need and one suggested action. Plain rules; nothing is stored. */

const MACHINE = /(^|[._+-])(no-?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|mailer-daemon|postmaster|newsletters?|news|marketing|updates?|info|support|billing|receipts?|bounce|digest)([._+-]|@)/i;

export function looksLikeAPerson(m) {
  if (!m.fromEmail || MACHINE.test(m.fromEmail)) return false;
  const h = m.headers || {};
  if (h['list-unsubscribe'] || h['list-id']) return false;
  if (/bulk|list|junk/i.test(h.precedence || '')) return false;
  if (h['auto-submitted'] && !/^no$/i.test(h['auto-submitted'])) return false;
  if (m.other) return false; /* Outlook's own "Other" (not Focused) pile */
  return true;
}

export function firstName(name, email) {
  const n = String(name || '').replace(/[,(].*$/, '').replace(/['’]s\b/g, '').trim();
  if (n) { const w = n.split(/\s+/); return /^dr\.?$/i.test(w[0]) && w[1] ? `${w[0]} ${w[1]}` : w[0]; }
  return String(email || '').split('@')[0].split(/[._-]/)[0].replace(/^./, (c) => c.toUpperCase());
}

function trimLine(s, n = 140) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

function needFromMail(m) {
  const pre = trimLine(m.preview, 160);
  const q = pre.match(/[^.!?]*\?/);
  if (q) return trimLine(q[0], 140);
  return trimLine(m.subject || pre, 140);
}

function actionFromMail(m) {
  const t = `${m.subject} ${m.preview}`.toLowerCase();
  if (/confirm|rsvp|can you make|are you (free|available)|does .* work/.test(t)) return 'Answer yes or no';
  if (/\?/.test(t)) return 'Reply';
  return 'Reply';
}

export function timeLabel(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
}

function dayLabel(iso, tz) {
  const fmt = (x) => x.toLocaleDateString('en-US', { timeZone: tz });
  const now = new Date();
  if (fmt(new Date(iso)) === fmt(now)) return 'Today';
  if (fmt(new Date(iso)) === fmt(new Date(now.getTime() + 864e5))) return 'Tomorrow';
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'long', timeZone: tz });
}

/* accounts: [{ id, provider, email, mail: [...], events: [...] }] */
export function buildToday(accounts, tz = 'America/Chicago') {
  const people = new Map();
  const add = (key, name, email, item) => {
    const k = key.toLowerCase();
    if (!people.has(k)) people.set(k, { key: k, name: name || firstName('', email), first: firstName(name, email), email, items: [] });
    people.get(k).items.push(item);
  };
  const selves = new Set(accounts.map((a) => a.email));

  for (const a of accounts) {
    const seenThreads = new Set();
    for (const m of a.mail || []) {
      if (!looksLikeAPerson(m) || seenThreads.has(m.thread)) continue;
      seenThreads.add(m.thread);
      add(m.fromEmail, m.fromName, m.fromEmail, {
        kind: 'mail', source: a.provider === 'microsoft' ? 'Outlook' : 'Gmail',
        need: needFromMail(m), action: actionFromMail(m), when: m.when,
        ref: { account: a.id, messageId: m.id, threadId: m.thread },
      });
    }
    for (const e of a.events || []) {
      const others = [e.organizer, ...(e.attendees || [])].filter((p) => p && p.email && !selves.has(p.email));
      const who = others[0];
      const at = e.allDay ? 'all day' : `at ${timeLabel(e.start, tz)}`;
      const item = {
        kind: 'event', source: 'Calendar', when: e.start,
        need: `${e.title}, ${dayLabel(e.start, tz).toLowerCase()} ${at}${e.where ? `, ${trimLine(e.where, 60)}` : ''}`,
        action: who ? 'Tell them you will be there' : 'Be there',
        ref: { account: a.id, eventId: e.id, to: who ? who.email : null },
      };
      if (who) add(who.email, who.name, who.email, item);
      else add(`self:${e.id}`, e.title, '', { ...item, need: `${dayLabel(e.start, tz)} ${at}${e.where ? `, ${trimLine(e.where, 60)}` : ''}` });
    }
  }

  const list = [...people.values()];
  for (const p of list) p.items.sort((x, y) => String(x.when).localeCompare(String(y.when)));
  /* Mail waiting on him first (oldest first: who has waited longest), then the calendar in time order. */
  list.sort((x, y) => {
    const xm = x.items.some((i) => i.kind === 'mail') ? 0 : 1;
    const ym = y.items.some((i) => i.kind === 'mail') ? 0 : 1;
    return xm - ym || String(x.items[0].when).localeCompare(String(y.items[0].when));
  });
  return list;
}
