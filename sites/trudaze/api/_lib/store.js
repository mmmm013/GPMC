/* Where connected accounts live: table trudaze_connections (migrations/).
   It holds only what is needed to reach the account again: the provider, a sealed
   (encrypted) refresh token, and a sealed label (the address, shown in Settings).
   No mail, no calendar, no drafts are ever written here.
   `key` is a person's own key from their cookie (null for the owner): a person's rows are
   sealed with it (crypto.js, v2) and their owner id is random, not their address. */
import { seal, unseal, idFor } from './crypto.js';
import { demoMode } from './session.js';

const memory = new Map(); /* demo and local tests only */

function sb() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing');
  return { url: `${url}/rest/v1/trudaze_connections`, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } };
}

function rowToAccount(r, key) {
  let email = '';
  try { email = unseal(r.label_enc, key); } catch { email = ''; }
  return { id: r.id, provider: r.provider, email, refresh: () => unseal(r.refresh_token_enc, key) };
}

export async function listAccounts(owner, key = null) {
  if (demoMode()) return [...memory.values()].filter((r) => r.owner === owner).map((r) => rowToAccount(r, key));
  const { url, headers } = sb();
  const r = await fetch(`${url}?owner=eq.${encodeURIComponent(owner)}&select=id,provider,label_enc,refresh_token_enc&order=created_at.asc`, { headers });
  if (!r.ok) throw new Error(`store list ${r.status}`);
  return (await r.json()).map((x) => rowToAccount(x, key));
}

export async function saveAccount(owner, provider, email, refreshToken, key = null) {
  const id = idFor(`${owner}:${provider}:${email}`);
  const row = { id, owner, provider, label_enc: seal(email, key), refresh_token_enc: seal(refreshToken, key), updated_at: new Date().toISOString() };
  if (demoMode()) { memory.set(id, { ...row, created_at: row.updated_at }); return id; }
  const { url, headers } = sb();
  const r = await fetch(`${url}?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
  if (!r.ok) throw new Error(`store save ${r.status}`);
  return id;
}

export async function updateRefresh(owner, id, refreshToken, key = null) {
  if (demoMode()) { const r = memory.get(id); if (r && r.owner === owner) { r.refresh_token_enc = seal(refreshToken, key); r.updated_at = new Date().toISOString(); } return; }
  const { url, headers } = sb();
  await fetch(`${url}?id=eq.${id}&owner=eq.${encodeURIComponent(owner)}`, { method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify({ refresh_token_enc: seal(refreshToken, key), updated_at: new Date().toISOString() }) });
}

export async function deleteAccount(owner, id) {
  if (demoMode()) { const r = memory.get(id); if (r && r.owner === owner) memory.delete(id); return; }
  const { url, headers } = sb();
  const r = await fetch(`${url}?id=eq.${id}&owner=eq.${encodeURIComponent(owner)}`, { method: 'DELETE', headers });
  if (!r.ok) throw new Error(`store delete ${r.status}`);
}

export async function deleteEverything(owner) {
  if (demoMode()) { for (const [k, r] of memory) if (r.owner === owner) memory.delete(k); return; }
  const { url, headers } = sb();
  const r = await fetch(`${url}?owner=eq.${encodeURIComponent(owner)}`, { method: 'DELETE', headers });
  if (!r.ok) throw new Error(`store delete-all ${r.status}`);
}

/* A person's sealed key opens only with their cookie. Once the cookie is gone (90 days
   without opening TruDaze, a cleared phone) the row can never be opened again, and
   Microsoft stops honoring an unused key after 90 days too. So rows of people (never the
   owner's) not used for 90 days are deleted. Called after each sign-in. */
export async function deleteUnusedPeople(days = 90) {
  const before = new Date(Date.now() - days * 864e5).toISOString();
  if (demoMode()) { for (const [k, r] of memory) if (String(r.owner).startsWith('p_') && r.updated_at < before) memory.delete(k); return; }
  const { url, headers } = sb();
  await fetch(`${url}?owner=like.p_*&updated_at=lt.${encodeURIComponent(before)}`, { method: 'DELETE', headers: { ...headers, Prefer: 'return=minimal' } });
}

export function _memory() { return memory; }
