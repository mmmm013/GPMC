/* GET /api/local  -> { source, events: [{ title, day, time, where, link }] }
   Events in Bloomington-Normal this week, from the Town of Normal's public calendar.
   Public information; no sign-in needed and nothing about the person is sent or kept. */
import { localEvents } from './_lib/local.js';
import { send } from './_lib/http.js';

export default async function handler(req, res) {
  try {
    return send(res, 200, await localEvents());
  } catch {
    return send(res, 200, { events: [] });
  }
}
