/* POST /api/line  { t, action, kind?, body? }
     action 'read'   -> { side, notes }           either side
     action 'add'    -> kind 'vision' (friend only) or 'note' (either side)
     action 'erase'  -> friend only: removes every note on the line, for good
   The link token travels in the body, never in a query string, so it stays out of request logs. */
import { roleFor, readAll, addNote, eraseAll, send, jsonBody, sameSite, MAX_NOTE } from './_lib/line.js';

export default async function handler(req, res) {
  if (!sameSite(req)) return send(res, 404, { ok: false });
  const b = await jsonBody(req);
  const side = roleFor(b.t);
  if (!side) return send(res, 404, { ok: false });
  try {
    if (b.action === 'read') return send(res, 200, { ok: true, side, notes: await readAll() });
    if (b.action === 'add') {
      const kind = b.kind === 'vision' ? 'vision' : b.kind === 'note' ? 'note' : null;
      const text = typeof b.body === 'string' ? b.body.trim() : '';
      if (!kind || !text || text.length > MAX_NOTE) return send(res, 400, { ok: false });
      if (kind === 'vision' && side !== 'friend') return send(res, 403, { ok: false });
      await addNote(kind, side, text);
      return send(res, 200, { ok: true, notes: await readAll() });
    }
    if (b.action === 'erase') {
      if (side !== 'friend') return send(res, 403, { ok: false });
      await eraseAll();
      return send(res, 200, { ok: true, notes: [] });
    }
    return send(res, 400, { ok: false });
  } catch (e) {
    console.error('trudaze line', String((e && e.message) || e).slice(0, 80));
    return send(res, 503, { ok: false });
  }
}
