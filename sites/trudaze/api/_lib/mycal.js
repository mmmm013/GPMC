/* "Add my calendar by link" (GD, 2026-12-19: "Build the calendar link"; "I want mine connected for sure today").
   A person pastes the private iCalendar (ICS) link that Outlook gives when a calendar is published. The link is kept
   on their own phone (localStorage "tdz-mycal"), never on our servers. Each time the Today screen opens, the phone
   hands the link to /api/mycal, which reads the calendar the same way TruDaze reads a town's calendar (parseIcs and
   occurrences in ./local.js) and answers today's events.

   Why the server at all: Outlook's calendar links do not let a web page read them directly (no CORS), so the phone
   cannot fetch it itself. The server is only a pass-through: it keeps nothing and writes nothing down. No link, no
   calendar words, no event is stored, cached or logged here (no console, no database, no cache). The link travels in
   the request body, never in the address, so it is not in our host's request records. */
import { parseIcs, occurrences, zonedToUtc } from './local.js';
import { timeLabel } from './triage.js';

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_EVENTS = 30;

/* Outlook writes its own (Windows) names for time zones. The common ones, as the zones a phone knows. */
const WINDOWS_TZ = {
  'Central Standard Time': 'America/Chicago', 'Eastern Standard Time': 'America/New_York', 'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix', 'Pacific Standard Time': 'America/Los_Angeles', 'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax', 'Newfoundland Standard Time': 'America/St_Johns',
  'US Eastern Standard Time': 'America/Indiana/Indianapolis', 'Canada Central Standard Time': 'America/Regina', 'Central America Standard Time': 'America/Guatemala',
  'Mexico Standard Time': 'America/Mexico_City', 'Central Standard Time (Mexico)': 'America/Mexico_City', 'SA Pacific Standard Time': 'America/Bogota',
  'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
  'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest', 'Israel Standard Time': 'Asia/Jerusalem', 'India Standard Time': 'Asia/Kolkata',
  'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul',
  'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
};

function validZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
/* The zone an event's wall-clock time is in: its own TZID (a Windows name or a real zone), else the phone's own. */
export function zoneFor(tzid, phoneTz) {
  const t = String(tzid || '').trim();
  if (WINDOWS_TZ[t]) return WINDOWS_TZ[t];
  if (t && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+$|^UTC$/.test(t) && validZone(t)) return t;
  return phoneTz;
}

/* The link as pasted: trimmed, webcal:// read as https://, and only a plain https address on a named host.
   Answers the address, or '' when it is not one TruDaze will read. */
export function linkFrom(raw) {
  const s = String(raw == null ? '' : raw).trim().replace(/^webcals?:\/\//i, 'https://');
  if (!s || s.length > 2000 || /\s/.test(s)) return '';
  let u;
  try { u = new URL(s); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return '';
  const h = u.hostname.toLowerCase();
  /* A named public host only: never an IP address, localhost or a one-word name inside a network. */
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[') || /(^|\.)(localhost|local|internal|localdomain)$/.test(h)) return '';
  return u.href;
}

/* A place as plain words: a calendar can carry web tags in it; they are taken out, the words kept. */
function plain(v) { return String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }

function ymdIn(t, tz) { return new Date(t).toLocaleDateString('en-CA', { timeZone: tz }).replace(/-/g, ''); }
function wallIn(t, tz) {
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]));
  return { y: f.year, mo: f.month, d: f.day, h: f.hour, mi: f.minute };
}

/* Today's events (the phone's own today, in its own time zone) from one calendar's text: only what the calendar
   holds, each once, whole-day events first, then by time. Cancelled events are left out. */
export function todaysFromIcs(text, tz, now = new Date()) {
  const today = ymdIn(now, tz);
  const y = +today.slice(0, 4), mo = +today.slice(4, 6), d = +today.slice(6, 8);
  const from = zonedToUtc(y, mo, d, 0, 0, tz).getTime();
  const to = zonedToUtc(y, mo, d + 1, 0, 0, tz).getTime();
  const events = parseIcs(text).filter((e) => !/^CANCELLED$/i.test(e.status || ''));
  /* An event moved to another time (RECURRENCE-ID) replaces that one date of its series. */
  const moved = new Set(events.filter((e) => e.replaces && e.uid).map((e) => `${e.uid}|${e.replaces}`));
  const out = [];
  const seen = new Set();
  for (const e of events) {
    const zone = zoneFor(e.tzid, tz);
    let ev = e;
    if (!e.allDay && e.wall) {
      /* The town reader takes a time with no zone as Chicago's; here it is the event's own zone, or the phone's. */
      const wall = e.utc ? wallIn(e.start, zone) : e.wall;
      ev = { ...e, wall, start: e.utc ? e.start : zonedToUtc(wall.y, wall.mo, wall.d, wall.h, wall.mi, zone).toISOString() };
    }
    const list = ev.replaces ? [ev] : occurrences(ev, from - 864e5, to + 864e5, zone)
      .filter((x) => !moved.has(`${ev.uid}|${ev.allDay ? x.start.slice(0, 10).replace(/-/g, '') : ymdIn(x.start, zone)}`));
    for (const x of list) {
      const onToday = x.allDay ? x.start.slice(0, 10).replace(/-/g, '') === today : new Date(x.start).getTime() >= from && new Date(x.start).getTime() < to;
      if (!onToday) continue;
      const key = `${String(x.title).toLowerCase().replace(/\s+/g, ' ').trim()}|${x.allDay ? 'day' : x.start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ title: x.title, allDay: !!x.allDay, start: x.start, time: x.allDay ? 'All day' : timeLabel(x.start, tz), where: plain(x.place) });
    }
  }
  return out.sort((a, b) => (b.allDay - a.allDay) || a.start.localeCompare(b.start)).slice(0, MAX_EVENTS);
}

/* Reads the calendar at the link, once, for this one request. Throws when it cannot be read or is not a calendar.
   Nothing is kept: no cache, no record. */
export async function readMyCalendar(link, tz, { fetcher = fetch, now = new Date() } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetcher(link, { headers: { Accept: 'text/calendar, text/plain;q=0.5' }, redirect: 'follow', signal: ctl.signal });
    if (!r || !r.ok) throw new Error('not read');
    const len = Number(r.headers && typeof r.headers.get === 'function' ? r.headers.get('content-length') || 0 : 0);
    if (len > MAX_BYTES) throw new Error('too big');
    const text = String(await r.text());
    if (text.length > MAX_BYTES) throw new Error('too big');
    if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new Error('not a calendar');
    return todaysFromIcs(text, tz, now);
  } finally { clearTimeout(timer); }
}
