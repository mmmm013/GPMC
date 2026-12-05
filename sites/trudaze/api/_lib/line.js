/* A private line: one friend and Greg, on one unguessable link each.
   GD, 2026-12-05: "I want him to have the Mini 4PE, where he can start describing his vision, his ideas ...
   we need to be able to share information back and forth, just him and me. And I promised him the security
   and the ease."

   This repository is public, so nothing personal is written here. The server holds only:
     TRUDAZE_LINE_FRIEND_NAME    the friend's first name, shown on Greg's side only
     TRUDAZE_LINE_SECRET         locks every note before it is stored (AES-256-GCM); 32+ characters
     SUPABASE_URL, SUPABASE_ANON_KEY   our own database, through its publishable key only
   The link codes are not settings: the database keeps only their sha256 (table trudaze_line_links), and the
   four functions in migrations/20261205000001_trudaze_line.sql check every call. Both tables are locked to
   everyone; the anon key can only call those functions. Missing any setting, nothing opens (LLBP-014). */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

export const MAX_NOTE = 4000;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{22,64}$/;

function env(name) { return (process.env[name] || '').trim(); }

export function ready() {
  if (env('TRUDAZE_LINE_SECRET').length < 32) return false;
  if (memoryMode()) return true;
  return Boolean(env('SUPABASE_URL') && env('SUPABASE_ANON_KEY'));
}

export function friendName() {
  return env('TRUDAZE_LINE_FRIEND_NAME').slice(0, 40) || 'your friend';
}

function okToken(token) { return typeof token === 'string' && TOKEN_SHAPE.test(token) && ready(); }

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

/* ---- the store: four database functions, called with the publishable key ---- */
async function rpc(fn, args) {
  const url = env('SUPABASE_URL').replace(/\/$/, '');
  const k = env('SUPABASE_ANON_KEY');
  const r = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`line ${fn} ${r.status}`);
  return r.json();
}

function shape(n) {
  let body;
  try { body = unseal(n.body_enc); } catch { body = ''; }
  return { id: n.id, kind: n.kind, author: n.author, body, at: n.at };
}

/* 'friend', 'owner', or null. */
export async function sideFor(token) {
  if (!okToken(token)) return null;
  if (memoryMode()) return mem.side(token);
  const side = await rpc('trudaze_line_side', { p_token: token });
  return side === 'friend' || side === 'owner' ? side : null;
}

/* { side, notes } or null for a wrong link. */
export async function readAll(token) {
  if (!okToken(token)) return null;
  const r = memoryMode() ? mem.read(token) : await rpc('trudaze_line_read', { p_token: token });
  if (!r || !r.side) return null;
  return { side: r.side, notes: (r.notes || []).map(shape) };
}

/* true when stored. The database decides who may add what. */
export async function addNote(token, kind, body) {
  if (!okToken(token)) return false;
  const enc = seal(body);
  return (memoryMode() ? mem.add(token, kind, enc) : await rpc('trudaze_line_add', { p_token: token, p_kind: kind, p_body_enc: enc })) === true;
}

/* true when erased. The friend only. */
export async function eraseAll(token) {
  if (!okToken(token)) return false;
  return (memoryMode() ? mem.erase(token) : await rpc('trudaze_line_erase', { p_token: token })) === true;
}

/* Local tests and preview only (TRUDAZE_LINE_DEV_MEMORY=1, never on Vercel): the same rules as the SQL
   functions, with links given as TRUDAZE_LINE_DEV_FRIEND_TOKEN / TRUDAZE_LINE_DEV_OWNER_TOKEN. */
function memoryMode() { return process.env.TRUDAZE_LINE_DEV_MEMORY === '1' && !process.env.VERCEL; }
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const rows = [];
const mem = {
  side(t) {
    const h = sha(t);
    if (h === sha(env('TRUDAZE_LINE_DEV_FRIEND_TOKEN'))) return 'friend';
    if (h === sha(env('TRUDAZE_LINE_DEV_OWNER_TOKEN'))) return 'owner';
    return null;
  },
  read(t) { const side = mem.side(t); return side ? { side, notes: rows.slice() } : null; },
  add(t, kind, enc) {
    const side = mem.side(t);
    if (!side || !['vision', 'note'].includes(kind) || (kind === 'vision' && side !== 'friend')) return false;
    rows.push({ id: randomBytes(8).toString('hex'), kind, author: side, body_enc: enc, at: new Date().toISOString() });
    return true;
  },
  erase(t) { if (mem.side(t) !== 'friend') return false; rows.length = 0; return true; },
};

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
