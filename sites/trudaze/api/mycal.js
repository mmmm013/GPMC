/* POST /api/mycal   body: { link, tz }   ->  { ok: true, events } or { ok: false }
   "Add my calendar by link": the phone sends the calendar link it keeps (localStorage "tdz-mycal") and its own time
   zone; this reads that calendar once and answers today's events. A pass-through only: the link and the calendar
   are not stored, cached or logged anywhere (no console, no database), and no cookie or session is read. The link
   is in the body, not the address, so it is not in the host's request records. See api/_lib/mycal.js. */
import { linkFrom, readMyCalendar } from './_lib/mycal.js';
import { send, jsonBody, sameSiteWrite, safeTz } from './_lib/http.js';

export default async function handler(req, res) {
  if (!sameSiteWrite(req)) return send(res, 403, { ok: false });
  let body = {};
  try { body = await jsonBody(req); } catch { body = {}; }
  const link = linkFrom(body && body.link);
  if (!link) return send(res, 200, { ok: false, why: 'link' });
  try {
    const events = await readMyCalendar(link, safeTz(body.tz));
    return send(res, 200, { ok: true, events });
  } catch {
    return send(res, 200, { ok: false, why: 'unread' });
  }
}
