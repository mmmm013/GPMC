/* "Around Bloomington-Normal this week": events from the Town of Normal's own public
   calendar feeds (normalil.gov, iCalendar, free, no key). Only what the Town lists is
   shown, word for word; nothing is added or made up. If the feeds cannot be read, the
   list is empty and the Today screen leaves the section out. */

export const TOWN_FEEDS = [
  { id: 33, name: 'Town Events' },
  { id: 37, name: 'Uptown Normal Events' },
  { id: 47, name: 'Cultural Arts' },
  { id: 21, name: 'Parks and Recreation' },
  { id: 53, name: 'Art Station' },
];
export const FEED_URL = (id) => `https://www.normalil.gov/common/modules/iCalendar/iCalendar.aspx?catID=${id}&feed=calendar`;
export const SOURCE = "the Town of Normal's public calendar";
const TZ = 'America/Chicago';

/* Unfold lines and read VEVENT blocks into { uid, title, start, allDay, where, link }. */
export function parseIcs(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') { if (ev) out.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    const value = line.slice(i + 1);
    const p = Object.fromEntries(params.map((x) => x.split('=')));
    if (name === 'UID') ev.uid = value;
    else if (name === 'SUMMARY') ev.title = unescape(value);
    else if (name === 'LOCATION') ev.where = cleanPlace(unescape(value));
    else if (name === 'RRULE') ev.repeats = true;
    else if (name === 'DTSTART') Object.assign(ev, readDate(value, p));
    else if (name === 'DESCRIPTION') { const m = unescape(value).match(/https:\/\/www\.normalil\.gov\/calendar\.aspx\?EID=\d+/); if (m) ev.link = m[0]; }
  }
  return out.filter((e) => e.title && e.start);
}

function unescape(v) { return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim(); }
function cleanPlace(v) {
  /* The Town writes "<directions> - <street address>"; the address is the part to show. */
  const parts = v.split(/\s+-\s+/);
  const last = parts[parts.length - 1];
  return last.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/* TZID=America/Chicago local time, UTC (...Z), or a whole day (VALUE=DATE). */
function readDate(v, p) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return {};
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || p.VALUE === 'DATE') return { start: `${y}-${mo}-${d}T12:00:00.000Z`, allDay: true };
  if (z) return { start: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)).toISOString(), allDay: false };
  return { start: chicagoToUtc(+y, +mo, +d, +h, +mi).toISOString(), allDay: false };
}

/* A wall-clock time in Chicago, as a real instant (handles daylight saving). */
export function chicagoToUtc(y, mo, d, h, mi) {
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const shown = new Date(guess.toLocaleString('en-US', { timeZone: TZ }));
  const asUtc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() + (asUtc - shown));
}

/* From now through the next 7 days, one per UID, in time order, at most `max`. */
export function thisWeek(events, now = new Date(), max = 6) {
  const from = now.getTime() - 2 * 36e5;
  const to = now.getTime() + 7 * 864e5;
  const seen = new Set();
  const list = [];
  for (const e of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
    const t = new Date(e.start).getTime();
    if (t < from || t > to) continue;
    const key = e.uid || `${e.title}|${e.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const day = new Date(e.start).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: e.allDay ? 'UTC' : TZ });
    const time = e.allDay ? 'All day' : new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
    list.push({ title: e.title, day, time, where: e.where || '', link: e.link || 'https://www.normalil.gov/calendar.aspx', start: e.start });
    if (list.length >= max) break;
  }
  return list;
}

let cache = { at: 0, events: null };

export async function localEvents({ now = new Date(), fetcher = fetch } = {}) {
  if (!cache.events || Date.now() - cache.at > 30 * 60e3) {
    const got = await Promise.all(TOWN_FEEDS.map(async (f) => {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 6000);
        const r = await fetcher(FEED_URL(f.id), { headers: { Accept: 'text/calendar' }, signal: ctl.signal });
        clearTimeout(timer);
        if (!r.ok) return [];
        return parseIcs(await r.text());
      } catch { return []; }
    }));
    const all = got.flat();
    if (all.length) cache = { at: Date.now(), events: all };
    else return { source: SOURCE, events: [] };
  }
  return { source: SOURCE, events: thisWeek(cache.events, now) };
}

export function _resetCache() { cache = { at: 0, events: null }; }
