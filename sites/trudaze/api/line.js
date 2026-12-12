/* POST /api/line  { t, action, kind?, body?, on? }
     action 'read'   -> { side, shared, name?, notes }   the friend: always; Greg: notes only while invited
     action 'add'    -> kind 'vision' (friend only) or 'note' (the friend; Greg only while invited)
     action 'share'  -> on true invites Greg, on false stops sharing. The friend only.
     action 'erase'  -> the friend only: removes every note on the line, for good, and stops sharing
   Who may do what is decided by the database functions (migrations/20261205000001_trudaze_line.sql and
   20261205000002_trudaze_line_theirs_alone.sql), not by this file.
   What is written is stored exactly as written: nothing is rewritten, ranked or summarized.
   The link code travels in the body, never in a query string, so it stays out of request logs. */
import { readAll, addNote, eraseAll, setShared, send, jsonBody, sameSite, MAX_NOTE } from './_lib/line.js';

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
      const text = typeof b.body === 'string' ? b.body : '';
      if (!kind || !text.trim() || text.length > MAX_NOTE) return send(res, 400, { ok: false });
      if (!(await addNote(t, kind, text))) return send(res, 404, { ok: false });
      return send(res, 200, { ok: true, ...(await readAll(t)) });
    }
    if (b.action === 'share') {
      if (typeof b.on !== 'boolean') return send(res, 400, { ok: false });
      if (!(await setShared(t, b.on))) return send(res, 404, { ok: false });
      return send(res, 200, { ok: true, ...(await readAll(t)) });
    }
    if (b.action === 'erase') {
      if (!(await eraseAll(t))) return send(res, 404, { ok: false });
      return send(res, 200, { ok: true, ...(await readAll(t)) });
    }
    return send(res, 400, { ok: false });
  } catch (e) {
    console.error('trudaze line', String((e && e.message) || e).slice(0, 80));
    return send(res, 503, { ok: false });
  }
}
