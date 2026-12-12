/* node --test tests/*.test.mjs : the private line's locks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const F = 'testFriendLinkAAAAAAAAAAA', O = 'testOwnerLinkBBBBBBBBBBBB';
process.env.TRUDAZE_LINE_DEV_MEMORY = '1';
process.env.TRUDAZE_LINE_DEV_FRIEND_TOKEN = F;
process.env.TRUDAZE_LINE_DEV_OWNER_TOKEN = O;
process.env.TRUDAZE_LINE_SECRET = 'local-test-secret-not-for-production-0123456789';
const L = await import('../api/_lib/line.js');

test('only the two links open a side', async () => {
  assert.equal(await L.sideFor(F), 'friend');
  assert.equal(await L.sideFor(O), 'owner');
  assert.equal(await L.sideFor('testFriendLinkAAAAAAAAAAB'), null);
  assert.equal(await L.sideFor(''), null);
  assert.equal(await L.sideFor(undefined), null);
  assert.equal(await L.readAll('nope'), null);
});

test('nothing opens when the secret is missing', async () => {
  const s = process.env.TRUDAZE_LINE_SECRET; process.env.TRUDAZE_LINE_SECRET = 'short';
  assert.equal(await L.sideFor(F), null);
  process.env.TRUDAZE_LINE_SECRET = s;
});

test('notes are sealed before storage and read back', () => {
  const b = L.seal('hello');
  assert.ok(!b.includes('hello') && b.startsWith('v1.'));
  assert.equal(L.unseal(b), 'hello');
});

test('sides: friend adds vision and erases; owner adds line notes only while invited and cannot erase', async () => {
  L._memory.reset();
  assert.equal(await L.addNote(F, 'vision', 'an idea'), true);
  assert.equal(await L.addNote(O, 'vision', 'not his'), false);
  assert.equal(await L.addNote(O, 'note', 'hi'), false, 'not invited yet');
  assert.equal(await L.setShared(F, true), true);
  assert.equal(await L.addNote(O, 'vision', 'not his'), false);
  assert.equal(await L.addNote(O, 'note', 'hi'), true);
  assert.equal(await L.addNote(F, 'note', 'hello back'), true);
  const r = await L.readAll(O);
  assert.equal(r.side, 'owner');
  assert.deepEqual(r.notes.map((n) => [n.kind, n.author, n.body]), [['vision', 'friend', 'an idea'], ['note', 'owner', 'hi'], ['note', 'friend', 'hello back']]);
  assert.equal(await L.eraseAll(O), false);
  assert.equal((await L.readAll(F)).notes.length, 3);
  assert.equal(await L.eraseAll(F), true);
  assert.equal((await L.readAll(F)).notes.length, 0);
  assert.equal((await L.readAll(F)).shared, false, 'erase also stops sharing');
});

test('in production the server calls only the four functions, with the publishable key, and sends ciphertext', async () => {
  delete process.env.TRUDAZE_LINE_DEV_MEMORY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-test-key';
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => true }; };
  try {
    assert.equal(await L.addNote(F, 'note', 'secret words'), true);
    assert.equal(await L.eraseAll(F), true);
  } finally { globalThis.fetch = real; process.env.TRUDAZE_LINE_DEV_MEMORY = '1'; }
  assert.deepEqual(calls.map((c) => c.url), ['https://example.supabase.co/rest/v1/rpc/trudaze_line_add', 'https://example.supabase.co/rest/v1/rpc/trudaze_line_erase']);
  assert.equal(calls[0].init.headers.apikey, 'anon-test-key');
  const sent = JSON.parse(calls[0].init.body);
  assert.ok(!sent.p_body_enc.includes('secret words'));
  assert.equal(L.unseal(sent.p_body_enc), 'secret words');
  assert.ok(!readFileSync(new URL('../api/_lib/line.js', import.meta.url), 'utf8').includes('SERVICE_ROLE'));
});

test('the migration locks both tables and grants only the four functions, to anon only', () => {
  const sql = readFileSync(new URL('../migrations/20261205000001_trudaze_line.sql', import.meta.url), 'utf8');
  for (const t of ['trudaze_line_links', 'trudaze_line_notes']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from public, anon, authenticated`));
  }
  assert.doesNotMatch(sql, /create policy/i);
  const fns = sql.match(/create or replace function public\.\w+/g).map((s) => s.split('.')[1]);
  assert.deepEqual(fns, ['trudaze_line_side', 'trudaze_line_read', 'trudaze_line_add', 'trudaze_line_erase']);
  assert.equal(sql.match(/security definer\s+set search_path = public/g).length, 4);
  assert.equal(sql.match(/grant execute on function public\.\w+\([^)]*\) to anon;/g).length, 4);
  assert.doesNotMatch(sql, /to authenticated|to public;/);
  assert.match(sql, /'<FRIEND_SHA256>', 'friend'/);
  assert.match(sql, /'<OWNER_SHA256>',\s+'owner'/);
});

test('the second migration is additive, locks its table, and grants only its functions, to anon only', () => {
  const sql = readFileSync(new URL('../migrations/20261205000002_trudaze_line_theirs_alone.sql', import.meta.url), 'utf8');
  assert.match(sql, /NOT APPLIED/);
  assert.doesNotMatch(sql, /\bdrop\s+(table|column|function)\b/i);
  assert.doesNotMatch(sql, /alter table [^;]* drop /i);
  assert.doesNotMatch(sql, /delete from public\.trudaze_line_notes(?![^;]*where line = v_line)/i);
  assert.match(sql, /alter table public\.trudaze_lines enable row level security/);
  assert.match(sql, /revoke all on public\.trudaze_lines from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  const fns = sql.match(/create or replace function public\.\w+/g).map((s) => s.split('.')[1]);
  assert.deepEqual(fns, ['trudaze_line_open', 'trudaze_line_read', 'trudaze_line_add', 'trudaze_line_share', 'trudaze_line_erase']);
  assert.equal(sql.match(/security definer\s+set search_path = public/g).length, 5);
  assert.equal(sql.match(/grant execute on function public\.\w+\([^)]*\) to anon;/g).length, 5);
  assert.doesNotMatch(sql, /to authenticated|to public;/);
  // No names in the public repository: names are set by a separate, uncommitted UPDATE.
  assert.doesNotMatch(sql, /friend_name\s*=\s*'[^<]/);
});

test('nothing reads the friend name from a setting any more', () => {
  for (const f of ['../api/_lib/line.js', '../api/line-page.js', '../api/line.js']) {
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /TRUDAZE_LINE_FRIEND_NAME/);
  }
});

test('no trudaze_line migration sits in supabase/migrations (that folder auto-applies)', () => {
  const dir = new URL('../../../supabase/migrations/', import.meta.url);
  let files = [];
  try { files = readdirSync(dir); } catch { return; }
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /trudaze_line/, f);
});
