/* GET /api/local  -> { source, events: [{ title, day, time, where, link }] }
   Events in Bloomington-Normal this week, from the Town of Normal's public calendar.
   Public information; no sign-in needed and nothing about the person is sent or kept. */
import { localEvents } from './_lib/local.js';
import { send } from './_lib/http.js';

/* The answer is the same for everyone (every area at once, nothing about the person in the request, no cookie), so
   Vercel's own servers keep it for 30 minutes and hand out the kept copy while they fetch a new one. The first open
   after a quiet spell no longer waits about 4 seconds for the public calendars (GD's review, 2026-12-18).
   Phones never keep it (max-age=0); the app keeps its own last copy for no signal. */
export const SHARED = 'public, max-age=0, s-maxage=1800, stale-while-revalidate=86400';
export const SHORT = 'public, max-age=0, s-maxage=60';

export default async function handler(req, res) {
  try {
    const body = await localEvents();
    /* A calendar that could not be read is asked again within a minute, not kept for half an hour. */
    const thin = (body.areas || []).some((a) => !a.events.length);
    return send(res, 200, body, { 'Cache-Control': thin ? SHORT : SHARED });
  } catch {
    return send(res, 200, { events: [] });
  }
}
