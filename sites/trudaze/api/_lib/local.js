/* "Around <town> this week": events from a town's own public calendar feed (iCalendar,
   free, no key). Only what the town lists is shown, word for word; nothing is added or
   made up. A town is covered only where it publishes such a feed; anywhere else the
   Today screen has no town section and no screen promises one. If a feed cannot be read,
   that list is empty and the Today screen leaves the section out.

   The areas (each shown only for a town within 30 km of it, chosen on the phone):
     Bloomington-Normal  the Town of Normal's calendar feeds (normalil.gov)
     Fairbury            the "City of Fairbury, IL Event Calendar", the public calendar
                         the City keeps on localendar.com, through the iCalendar feed
                         that calendar's own page offers. Covers Fairbury and nearby
                         Livingston County towns it lists (Chatsworth, Forrest).
   The phone asks /api/local for every area at once, so nothing about where the person
   is goes with the request. */

export const TOWN_FEEDS = [
  { id: 33, name: 'Town Events' },
  { id: 37, name: 'Uptown Normal Events' },
  { id: 47, name: 'Cultural Arts' },
  { id: 21, name: 'Parks and Recreation' },
  { id: 53, name: 'Art Station' },
];
export const FEED_URL = (id) => `https://www.normalil.gov/common/modules/iCalendar/iCalendar.aspx?catID=${id}&feed=calendar`;
export const SOURCE = "the Town of Normal's public calendar";

export const AREAS = [
  { id: 'normal', name: 'Bloomington-Normal', lat: 40.5142, lon: -88.9906, source: SOURCE,
    page: 'https://www.normalil.gov/calendar.aspx', feeds: TOWN_FEEDS.map((f) => FEED_URL(f.id)) },
  { id: 'fairbury', name: 'Fairbury', lat: 40.7473, lon: -88.5131, source: "the City of Fairbury's public event calendar",
    page: 'https://localendar.com/public/cityoffairbury', feeds: ['https://localendar.com/public/cityoffairbury?style=X2'] },
];
const TZ = 'America/Chicago';

/* Unfold lines and read VEVENT blocks into { uid, title, start, allDay, where, link, rule }. */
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
    else if (name === 'LOCATION') { ev.where = cleanPlace(unescape(value)); ev.place = unescape(value).slice(0, 120); }
    else if (name === 'STATUS') ev.status = value;
    else if (name === 'RRULE') { ev.repeats = true; ev.rule = value; }
    else if (name === 'EXDATE') ev.except = (ev.except || []).concat(value.split(',').map((v) => v.slice(0, 8)));
    else if (name === 'RECURRENCE-ID') ev.replaces = value.slice(0, 8);
    else if (name === 'DTSTART') { Object.assign(ev, readDate(value, p)); ev.tzid = (p.TZID || '').replace(/^"|"$/g, ''); ev.utc = /Z$/.test(value); }
    else if (name === 'DESCRIPTION') { const m = unescape(value).match(/https:\/\/www\.normalil\.gov\/calendar\.aspx\?EID=\d+/); if (m) ev.link = m[0]; }
  }
  return out.filter((e) => e.title && e.start);
}

function entities(v) {
  return v.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (m, n) => { const c = Number(n); return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : ' '; }).replace(/&amp;/g, '&');
}
function unescape(v) { return entities(v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')).replace(/\s+/g, ' ').trim(); }
function cleanPlace(v) {
  /* The Town writes "<directions> - <street address>"; the address is the part to show. */
  const parts = v.split(/\s+-\s+/);
  const last = parts[parts.length - 1];
  return last.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/* TZID=America/Chicago local time, UTC (...Z), or a whole day (VALUE=DATE).
   `wall` keeps the Chicago wall-clock date and time, so a repeating event repeats at it. */
function readDate(v, p) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return {};
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || p.VALUE === 'DATE') return { start: `${y}-${mo}-${d}T12:00:00.000Z`, allDay: true, wall: { y: +y, mo: +mo, d: +d, h: 0, mi: 0 } };
  const start = z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) : chicagoToUtc(+y, +mo, +d, +h, +mi);
  return { start: start.toISOString(), allDay: false, wall: z ? chicagoWall(start) : { y: +y, mo: +mo, d: +d, h: +h, mi: +mi } };
}

function chicagoWall(t) {
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(t).map((x) => [x.type, Number(x.value)]));
  return { y: f.year, mo: f.month, d: f.day, h: f.hour, mi: f.minute };
}

/* A wall-clock time in Chicago, as a real instant (handles daylight saving). */
export function chicagoToUtc(y, mo, d, h, mi) { return zonedToUtc(y, mo, d, h, mi, TZ); }

/* The same, for any time zone (a person's own calendar by link can be in another zone; api/_lib/mycal.js). */
export function zonedToUtc(y, mo, d, h, mi, tz) {
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const shown = new Date(guess.toLocaleString('en-US', { timeZone: tz }));
  const asUtc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() + (asUtc - shown));
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ymd = (t) => t.toISOString().slice(0, 10).replace(/-/g, '');

/* The real dates of a repeating event, between `from` and `to` (instants). Only the plain
   rules a town calendar uses are followed (daily, weekly on given days, monthly on a day or
   an nth weekday, with INTERVAL, COUNT, UNTIL and skipped dates). Any rule with more than
   that gives only its first date, which the feed states outright: never a guessed date.
   `tz` is the zone the event's own wall-clock time is in (a town's feed: Chicago). */
export function occurrences(e, from, to, tz = TZ) {
  if (!e.rule || !e.wall) return [e];
  const r = Object.fromEntries(e.rule.split(';').map((x) => x.split('=')));
  const known = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST']);
  if (Object.keys(r).some((k) => !known.has(k)) || !['DAILY', 'WEEKLY', 'MONTHLY'].includes(r.FREQ)) return [e];
  const every = Math.max(1, Number(r.INTERVAL || 1));
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? (r.UNTIL.length > 8 ? readDate(r.UNTIL, {}).start : null) : null;
  const untilDay = r.UNTIL ? r.UNTIL.slice(0, 8) : null;
  const byday = (r.BYDAY || '').split(',').filter(Boolean).map((x) => { const m = x.match(/^([+-]?\d)?(SU|MO|TU|WE|TH|FR|SA)$/); return m ? { n: m[1] ? Number(m[1]) : 0, wd: DAYS.indexOf(m[2]) } : null; });
  if (byday.some((x) => !x) || (r.FREQ === 'WEEKLY' && byday.some((x) => x.n)) || (r.FREQ === 'MONTHLY' && byday.length > 1)) return [e];
  const first = new Date(Date.UTC(e.wall.y, e.wall.mo - 1, e.wall.d));
  const weekStart = (t) => Math.floor((t.getTime() / 864e5 + 3) / 7); /* weeks counted from Mondays */
  const skip = new Set(e.except || []);
  const out = [];
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    const day = new Date(first.getTime() + i * 864e5);
    const months = (day.getUTCFullYear() - first.getUTCFullYear()) * 12 + day.getUTCMonth() - first.getUTCMonth();
    let hit;
    if (r.FREQ === 'DAILY') hit = i % every === 0;
    else if (r.FREQ === 'WEEKLY') hit = (weekStart(day) - weekStart(first)) % every === 0 && (byday.length ? byday.some((b) => b.wd === day.getUTCDay()) : day.getUTCDay() === first.getUTCDay());
    else {
      if (months % every !== 0) hit = false;
      else if (!byday.length) hit = day.getUTCDate() === first.getUTCDate();
      else {
        const { n: nth, wd } = byday[0];
        const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
        hit = day.getUTCDay() === wd && (nth > 0 ? Math.ceil(day.getUTCDate() / 7) === nth : nth < 0 ? Math.ceil((last - day.getUTCDate() + 1) / 7) === -nth : true);
      }
    }
    if (!hit) continue;
    /* Long before the window: only counted (COUNT), never shown, so its exact time is not worked out. */
    if (day.getTime() + 3 * 864e5 < from) { if (untilDay && ymd(day) > untilDay) break; n += 1; if (n > count) break; continue; }
    const key = ymd(day);
    if (untilDay && !until && key > untilDay) break;
    const start = e.allDay ? `${day.toISOString().slice(0, 10)}T12:00:00.000Z`
      : zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), e.wall.h, e.wall.mi, tz).toISOString();
    if (until && start > until) break;
    n += 1;
    if (n > count) break;
    if (skip.has(key)) continue;
    const t = new Date(start).getTime();
    if (t > to) break;
    if (t >= from) out.push({ ...e, start });
  }
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
function localDay(x) {
  if (x.allDay) return x.start.slice(0, 10).replace(/-/g, '');
  const w = chicagoWall(new Date(x.start));
  return `${w.y}${pad(w.mo)}${pad(w.d)}`;
}

/* From now through the next 7 days, each event once, in time order, at most `max`. */
export function thisWeek(events, now = new Date(), max = 6, page = 'https://www.normalil.gov/calendar.aspx') {
  const from = now.getTime() - 2 * 36e5;
  const to = now.getTime() + 7 * 864e5;
  const moved = new Set(events.filter((e) => e.replaces && e.uid).map((e) => `${e.uid}|${e.replaces}`));
  const all = events.flatMap((e) => (e.replaces ? [e] : occurrences(e, from - 864e5, to).filter((x) => !moved.has(`${e.uid}|${localDay(x)}`))));
  const seen = new Set();
  const list = [];
  for (const e of all.sort((a, b) => a.start.localeCompare(b.start))) {
    const t = new Date(e.start).getTime();
    /* A whole-day event counts all of its own day, in Chicago. */
    if (e.allDay ? localDay(e) < localDay({ start: now.toISOString() }) : t < from) continue;
    if (t > to) continue;
    /* A repeating event shows once, on its next date, so one daily event cannot fill the list. */
    const key = e.rule ? `${e.uid || e.title}|repeats` : `${e.uid || e.title}|${e.start}`;
    /* A town's calendar can list one event twice, under two ids (GD's review, 2026-12-18: Santa's Station with the
       Swim Club). The same words at the same start are one event, shown once. */
    const same = `${e.title.toLowerCase().replace(/\s+/g, ' ').trim()}|${e.start}`;
    if (seen.has(key) || seen.has(same)) continue;
    seen.add(key); seen.add(same);
    const day = new Date(e.start).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: e.allDay ? 'UTC' : TZ });
    const time = e.allDay ? 'All day' : new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
    list.push({ title: e.title, day, time, where: e.where || '', link: e.link || page, start: e.start });
    if (list.length >= max) break;
  }
  return list;
}

const cache = new Map();

async function readFeed(url, fetcher) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    const r = await fetcher(url, { headers: { Accept: 'text/calendar' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!r.ok) return [];
    return parseIcs(await r.text());
  } catch { return []; }
}

async function areaEvents(area, now, fetcher) {
  let c = cache.get(area.id);
  if (!c || Date.now() - c.at > 30 * 60e3) {
    const all = (await Promise.all(area.feeds.map((u) => readFeed(u, fetcher)))).flat();
    if (!all.length) return [];
    c = { at: Date.now(), events: all };
    cache.set(area.id, c);
  }
  return thisWeek(c.events, now, 6, area.page);
}

/* { source, events } is Bloomington-Normal, as before; `areas` holds every covered area. */
export async function localEvents({ now = new Date(), fetcher = fetch } = {}) {
  const areas = await Promise.all(AREAS.map(async (a) => ({ id: a.id, name: a.name, lat: a.lat, lon: a.lon, source: a.source, page: a.page, events: await areaEvents(a, now, fetcher) })));
  return { source: SOURCE, events: areas[0].events, areas };
}

export function _resetCache() { cache.clear(); }
