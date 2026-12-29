/**
 * THE HOLIDAY DATES ARE NOT KEPT HERE. GD, 2026-12-28: "I want XML running the show here. I want to be able to make one
 * change and have it affect all instances." They live once, in k-kut's config/holidays.xml, and every site reads them
 * from k-kut.com/api/holidays: each window already worked out as a first and a last day.
 *
 * Read on the server only: a page that asked from the browser would ask over and over.
 * If that can't be read, no window is open and the site shows its plain look, never a guessed holiday.
 */
import 'server-only';

const URL = 'https://www.k-kut.com/api/holidays';
const HOUR = 3_600_000;

export type HolidayWindow = { holiday: string; kind: 'look' | 'offer'; from: string; to: string };
export type HolidayCalendar = { zone: string; dayStartsAt: number; windows: HolidayWindow[] };
const NONE: HolidayCalendar = { zone: 'America/Chicago', dayStartsAt: 6, windows: [] };

let kept: { at: number; calendar: HolidayCalendar } | null = null;

export function readCalendar(xml: string): HolidayCalendar | null {
  const top = xml.match(/<calendar zone="([\w/]+)" dayStartsAt="(\d+)">/);
  const windows = [...xml.matchAll(/<window holiday="([a-z_]+)" kind="(look|offer)" from="(\d{4}-\d\d-\d\d)" to="(\d{4}-\d\d-\d\d)"\/>/g)]
    .map(([, holiday, kind, from, to]) => ({ holiday, kind: kind as HolidayWindow['kind'], from, to }));
  return top && windows.length ? { zone: top[1], dayStartsAt: Number(top[2]), windows } : null;
}

/** The calendar, asked for at most once an hour. The last one read is kept if k-kut.com does not answer. */
export async function holidayCalendar(): Promise<HolidayCalendar> {
  if (kept && Date.now() - kept.at < HOUR) return kept.calendar;
  try {
    const res = await fetch(URL, { next: { revalidate: 3600 }, headers: { 'User-Agent': 'GPM-Holidays/1 (gputnammusic.com)' }, signal: AbortSignal.timeout(4000) });
    const calendar = res.ok ? readCalendar(await res.text()) : null;
    if (calendar) kept = { at: Date.now(), calendar };
    else console.error('[holidays] the calendar could not be read', res.status);
  } catch (e) {
    console.error('[holidays] the calendar did not answer', e instanceof Error ? e.message : e);
  }
  return kept?.calendar ?? NONE;
}

/** The calendar's day for a moment, as YYYY-MM-DD: before 6 AM Central it is still yesterday (GD, 2026-12-23). */
export function calendarDay({ zone, dayStartsAt }: Pick<HolidayCalendar, 'zone' | 'dayStartsAt'>, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day') - (get('hour') < dayStartsAt ? 1 : 0))).toISOString().slice(0, 10);
}

/** The holidays whose window of this kind is open at a moment. */
export function openHolidays(calendar: HolidayCalendar, kind: HolidayWindow['kind'], at: Date = new Date()): string[] {
  const today = calendarDay(calendar, at);
  return calendar.windows.filter((w) => w.kind === kind && today >= w.from && today <= w.to).map((w) => w.holiday);
}
