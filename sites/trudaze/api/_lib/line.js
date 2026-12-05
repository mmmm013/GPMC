/* A private line: one friend and Greg, on one unguessable link each.
   GD, 2026-12-05: "I want him to have the Mini 4PE, where he can start describing his vision, his ideas ...
   we need to be able to share information back and forth, just him and me. And I promised him the security
   and the ease."

   This repository is public, so nothing personal is written here. The friend's first name and both links live
   only in the Vercel project's environment variables:
     TRUDAZE_LINE_FRIEND_TOKEN   the friend's link:  trudaze.com/l/<token>
     TRUDAZE_LINE_OWNER_TOKEN    Greg's own side:    trudaze.com/l/<token>
     TRUDAZE_LINE_FRIEND_NAME    the friend's first name, shown on Greg's side only
     TRUDAZE_LINE_SECRET         locks every note at rest (AES-256-GCM); 32+ characters
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   our own database (table trudaze_line_notes)
   Missing any of them, nothing opens: every link is a 404 (fails closed, LLBP-014). */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export const LINE_ID = 'line-1';
export const MAX_NOTE = 4000;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{22,64}$/;

function env(name) { return (process.env[name] || '').trim(); }

/* Which side a link opens: 'friend', 'owner', or null. Compared in constant time. */
export function roleFor(token) {
  if (typeof token !== 'string' || !TOKEN_SHAPE.test(token)) return null;
  if (!ready()) return null;
  const same = (a, b) => {
    const x = createHash('sha256').update(a).digest();
    const y = createHash('sha256').update(b).digest();
    return timingSafeEqual(x, y);
  };
  if (same(token, env('TRUDAZE_LINE_FRIEND_TOKEN'))) return 'friend';
  if (same(token, env('TRUDAZE_LINE_OWNER_TOKEN'))) return 'owner';
  return null;
}

export function ready() {
  const f = env('TRUDAZE_LINE_FRIEND_TOKEN');
  const o = env('TRUDAZE_LINE_OWNER_TOKEN');
  if (!TOKEN_SHAPE.test(f) || !TOKEN_SHAPE.test(o) || f === o) return false;
  if (env('TRUDAZE_LINE_SECRET').length < 32) return false;
  if (memoryMode()) return true;
  return Boolean(env('SUPABASE_URL') && env('SUPABASE_SERVICE_ROLE_KEY'));
}

export function friendName() {
  return env('TRUDAZE_LINE_FRIEND_NAME').slice(0, 40) || 'your friend';
}

/* ---- notes are sealed before they reach the database ---- */
function key() {
  return Buffer.from(hkdfSync('sha256', env('TRUDAZE_LINE_SECRET'), 'trudaze-line-v1', 'notes', 32));
}
export function seal(text) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}
export function unseal(blob) {
  const [v, iv, tag, enc] = String(blob).split('.');
  if (v !== 'v1') throw new Error('unknown note format');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
}

/* ---- the store: table trudaze_line_notes (migrations/20261205000001_trudaze_line.sql) ---- */
const memory = []; /* local tests only: TRUDAZE_LINE_DEV_MEMORY=1, never set on Vercel */
function memoryMode() { return process.env.TRUDAZE_LINE_DEV_MEMORY === '1' && !process.env.VERCEL; }

function sb() {
  const url = env('SUPABASE_URL').replace(/\/$/, '');
  const k = env('SUPABASE_SERVICE_ROLE_KEY');
  return { url: `${url}/rest/v1/trudaze_line_notes`, headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' } };
}

function shape(r) {
  let body;
  try { body = unseal(r.body_enc); } catch { body = ''; }
  return { id: r.id, kind: r.kind, author: r.author, body, at: r.created_at };
}

export async function readAll() {
  if (memoryMode()) return memory.filter((r) => r.line === LINE_ID).map(shape);
  const { url, headers } = sb();
  const r = await fetch(`${url}?line=eq.${LINE_ID}&select=id,kind,author,body_enc,created_at&order=created_at.asc&limit=2000`, { headers });
  if (!r.ok) throw new Error(`line read ${r.status}`);
  return (await r.json()).map(shape);
}

export async function addNote(kind, author, body) {
  const row = { line: LINE_ID, kind, author, body_enc: seal(body) };
  if (memoryMode()) {
    memory.push({ ...row, id: randomBytes(8).toString('hex'), created_at: new Date().toISOString() });
    return;
  }
  const { url, headers } = sb();
  const r = await fetch(url, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  if (!r.ok) throw new Error(`line add ${r.status}`);
}

export async function eraseAll() {
  if (memoryMode()) {
    for (let i = memory.length - 1; i >= 0; i--) if (memory[i].line === LINE_ID) memory.splice(i, 1);
    return;
  }
  const { url, headers } = sb();
  const r = await fetch(`${url}?line=eq.${LINE_ID}`, { method: 'DELETE', headers: { ...headers, Prefer: 'return=minimal' } });
  if (!r.ok) throw new Error(`line erase ${r.status}`);
}

/* ---- request helpers (same shape as the TruDaze panel's api/_lib/http.js) ---- */
export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (typeof body === 'string') {
    if (!headers['Content-Type']) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end(body);
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify(body));
}

export async function jsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 64 * 1024) return {}; chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

/* A change must come from our own page: a custom header forces the browser's cross-site check,
   and the Origin, when sent, must be ours. */
export function sameSite(req) {
  if (req.method !== 'POST') return false;
  if (req.headers['x-trudaze'] !== '1') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try { return new URL(origin).host === host; } catch { return false; }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
