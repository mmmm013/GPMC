/* Where connected accounts live: table trudaze_connections (migrations/).
   It holds only what is needed to reach the account again: the provider and a sealed
   (encrypted) refresh token. Not the address: Settings asks Microsoft for it while it is
   open (today.js), and nothing keeps it. No mail, no calendar, no drafts are ever written here.
   `key` is the person's own key from their cookie, the owner's too: every row is sealed with
   it (crypto.js, v2), its id is made with it, and its owner id is random, not an address. */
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
  return { id: r.id, provider: r.provider, refresh: () => unseal(r.refresh_token_enc, key) };
}

export async function listAccounts(owner, key) {
  if (demoMode()) return [...memory.values()].filter((r) => r.owner === owner).map((r) => rowToAccount(r, key));
  const { url, headers } = sb();
  const r = await fetch(`${url}?owner=eq.${encodeURIComponent(owner)}&select=id,provider,refresh_token_enc&order=created_at.asc`, { headers });
  if (!r.ok) throw new Error(`store list ${r.status}`);
  return (await r.json()).map((x) => rowToAccount(x, key));
}

/* `which` tells one account from another (the address Microsoft gave at sign-in). It goes
   only into the id's HMAC, made with this person's own key, and is never stored. */
export async function saveAccount(owner, provider, which, refreshToken, key) {
  const id = idFor(`${owner}:${provider}:${which}`, key);
  const row = { id, owner, provider, refresh_token_enc: seal(refreshToken, key), updated_at: new Date().toISOString() };
  if (demoMode()) { memory.set(id, { ...row, created_at: row.updated_at }); return id; }
  const { url, headers } = sb();
  const r = await fetch(`${url}?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
  if (!r.ok) throw new Error(`store save ${r.status}`);
  return id;
}

export async function updateRefresh(owner, id, refreshToken, key) {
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

/* A sealed key opens only with its person's cookie. Once the cookie is gone (90 days
   without opening TruDaze, a cleared phone) the row can never be opened again, and
   Microsoft stops honoring an unused key after 90 days too. So rows not used for 90 days
   are deleted, the owner's included. Called after each sign-in. */
export async function deleteUnusedPeople(days = 90) {
  const before = new Date(Date.now() - days * 864e5).toISOString();
  if (demoMode()) { for (const [k, r] of memory) if (String(r.owner).startsWith('p_') && r.updated_at < before) memory.delete(k); return; }
  const { url, headers } = sb();
  await fetch(`${url}?owner=like.p_*&updated_at=lt.${encodeURIComponent(before)}`, { method: 'DELETE', headers: { ...headers, Prefer: 'return=minimal' } });
}

export function _memory() { return memory; }
