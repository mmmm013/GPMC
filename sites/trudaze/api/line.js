/* POST /api/line  { t, action, kind?, body? }
     action 'read'   -> { side, notes }           either side
     action 'add'    -> kind 'vision' (friend only) or 'note' (either side)
     action 'erase'  -> friend only: removes every note on the line, for good
   Who may do what is enforced by the database functions (migrations/20261205000001_trudaze_line.sql).
   The link code travels in the body, never in a query string, so it stays out of request logs. */
import { readAll, addNote, eraseAll, send, jsonBody, sameSite, MAX_NOTE } from './_lib/line.js';

export default async function handler(req, res) {
  if (!sameSite(req)) return send(res, 404, { ok: false });
  const b = await jsonBody(req);
  const t = typeof b.t === 'string' ? b.t : '';
  try {
    if (b.action === 'read') {
      const r = await readAll(t);
      return r ? send(res, 200, { ok: true, ...r }) : send(res, 404, { ok: false });
    }
    if (b.action === 'add') {
      const kind = b.kind === 'vision' ? 'vision' : b.kind === 'note' ? 'note' : null;
      const text = typeof b.body === 'string' ? b.body.trim() : '';
      if (!kind || !text || text.length > MAX_NOTE) return send(res, 400, { ok: false });
      if (!(await addNote(t, kind, text))) return send(res, 404, { ok: false });
      return send(res, 200, { ok: true, ...(await readAll(t)) });
    }
    if (b.action === 'erase') {
      if (!(await eraseAll(t))) return send(res, 404, { ok: false });
      return send(res, 200, { ok: true, notes: [] });
    }
    return send(res, 400, { ok: false });
  } catch (e) {
    console.error('trudaze line', String((e && e.message) || e).slice(0, 80));
    return send(res, 503, { ok: false });
  }
}
