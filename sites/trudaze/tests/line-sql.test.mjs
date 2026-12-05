/* node --test tests/*.test.mjs : the same promises, proved in the real SQL functions.
   Starts a throwaway Postgres in a temp folder (never production, never the network: a unix socket only),
   applies both migrations exactly as committed, and drives the page's own server code against it, as the
   anon role, through the same function calls it makes in production.
   Needs the Postgres server binaries (initdb, pg_ctl, psql). Without them these tests are skipped, unless
   TRUDAZE_REQUIRE_SQL_TESTS=1 (set in CI), when a missing Postgres is a failure. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, mkdtempSync, rmSync, chmodSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const F1 = 'sqlFriendLinkOneAAAAAAAAA', O1 = 'sqlOwnerLinkOneBBBBBBBBBB';
const F2 = 'sqlFriendLinkTwoCCCCCCCCC', O2 = 'sqlOwnerLinkTwoDDDDDDDDDD';
const FS = 'sqlSoloLinkEEEEEEEEEEEEEE', OS = 'sqlSoloOwnerFFFFFFFFFFFFF';
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

function findBin() {
  const dirs = [process.env.PG_BIN, ...(existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort((a, b) => b - a).map((v) => `/usr/lib/postgresql/${v}/bin`) : []), '/usr/local/bin', '/usr/bin', '/opt/homebrew/bin'];
  return dirs.find((d) => d && existsSync(join(d, 'initdb')) && existsSync(join(d, 'pg_ctl')));
}
const BIN = findBin();
const REQUIRE = process.env.TRUDAZE_REQUIRE_SQL_TESTS === '1';
const skip = BIN ? false : (REQUIRE ? false : 'no Postgres server binaries here (set PG_BIN, or TRUDAZE_REQUIRE_SQL_TESTS=1 to fail)');
const asRoot = typeof process.getuid === 'function' && process.getuid() === 0;

let dir, port;
function pgRun(cmd, args) {
  // Postgres refuses to run as root; in a root container, run it as the postgres user.
  return asRoot ? execFileSync('runuser', ['-u', 'postgres', '--', join(BIN, cmd), ...args], { stdio: 'pipe' }) : execFileSync(join(BIN, cmd), args, { stdio: 'pipe' });
}
function psql(user, sql, vars = {}) {
  const args = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-p', String(port), '-U', user, '-d', 'scratch'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  return execFileSync(join(BIN, 'psql'), args, { input: sql, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
}
const su = (sql, vars) => psql('postgres', sql, vars);
const anon = (sql, vars) => psql('anon', sql, vars);

/* The page's own server code, pointed at this database: each rpc call becomes `select public.fn(...)` as anon. */
let L, pageHandler;
async function viaDatabase(url, init) {
  const fn = String(url).split('/rest/v1/rpc/')[1];
  assert.match(fn, /^trudaze_line_\w+$/);
  const args = JSON.parse(init.body);
  const vars = {}; const named = [];
  for (const [k, v] of Object.entries(args)) {
    vars[k] = typeof v === 'boolean' ? String(v) : v;
    named.push(`${k} => :'${k}'${typeof v === 'boolean' ? '::boolean' : ''}`);
  }
  const out = anon(`select coalesce(to_jsonb(public.${fn}(${named.join(', ')})), 'null'::jsonb);`, vars);
  return { ok: true, status: 200, json: async () => JSON.parse(out) };
}

before(async () => {
  if (!BIN) { if (REQUIRE) throw new Error('TRUDAZE_REQUIRE_SQL_TESTS=1 but no Postgres server binaries were found'); return; }
  dir = mkdtempSync(join(tmpdir(), 'trudaze-sql-'));
  chmodSync(dir, 0o777);
  if (asRoot) execFileSync('chown', ['postgres', dir]);
  port = 20000 + Math.floor(Math.random() * 20000);
  pgRun('initdb', ['-D', join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-locale']);
  pgRun('pg_ctl', ['-D', join(dir, 'data'), '-w', '-l', join(dir, 'log'), '-o', `-k ${dir} -p ${port} -c listen_addresses=''`, 'start']);
  execFileSync(join(BIN, 'psql'), ['-X', '-q', '-h', dir, '-p', String(port), '-U', 'postgres', '-c', 'create database scratch'], { stdio: 'pipe' });
  // Supabase's two API roles. anon may log in here only so the tests can act as it.
  su(`create role anon login; create role authenticated nologin;`);
  const m1 = readFileSync(new URL('../migrations/20261205000001_trudaze_line.sql', import.meta.url), 'utf8')
    .replace('<FRIEND_SHA256>', sha(F1)).replace('<OWNER_SHA256>', sha(O1));
  su(m1);
  su(`insert into public.trudaze_line_links (token_sha256, side, line) values
        ('${sha(F2)}', 'friend', 'line-2'), ('${sha(O2)}', 'owner', 'line-2');`);

  process.env.TRUDAZE_LINE_SECRET = 'local-test-secret-not-for-production-0123456789';
  delete process.env.TRUDAZE_LINE_DEV_MEMORY;
  delete process.env.VERCEL;
  process.env.SUPABASE_URL = 'https://scratch.invalid';
  process.env.SUPABASE_ANON_KEY = 'scratch-anon';
  L = await import('../api/_lib/line.js');
  pageHandler = (await import('../api/line-page.js')).default;
  globalThis.fetch = viaDatabase;

  // Notes written BEFORE the change, by both sides, under the first migration's rules.
  assert.equal(await L.addNote(F1, 'vision', 'old vision from the friend'), true);
  assert.equal(await L.addNote(O1, 'note', 'old note from Greg'), true);
  assert.equal(await L.addNote(F1, 'note', 'old reply from the friend'), true);
  assert.equal(await L.addNote(F2, 'note', 'line two words'), true);
  assert.equal(su(`select count(*) from public.trudaze_line_notes`), '4');

  // The change.
  su(readFileSync(new URL('../migrations/20261205000002_trudaze_line_theirs_alone.sql', import.meta.url), 'utf8'));
  // Names as GD would set them, uncommitted; and one solo line.
  su(`update public.trudaze_lines set friend_name = 'Friend' where line = 'line-1';
      update public.trudaze_lines set friend_name = 'Other' where line = 'line-2';
      insert into public.trudaze_lines (line, friend_name, solo) values ('line-solo', 'Owner', true);
      insert into public.trudaze_line_links (token_sha256, side, line) values ('${sha(FS)}', 'friend', 'line-solo'), ('${sha(OS)}', 'owner', 'line-solo');`);
});

after(() => {
  if (!dir) return;
  try { pgRun('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
});

const bodies = (r) => r.notes.map((n) => n.body);
async function page(t) {
  const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b || ''; } };
  await pageHandler({ method: 'GET', url: `/l/${t}`, query: { t }, headers: {} }, res);
  return res;
}

test('SQL: notes written before this change stay readable by their friend', { skip }, async () => {
  const r = await L.readAll(F1);
  assert.equal(r.side, 'friend');
  assert.deepEqual(bodies(r), ['old vision from the friend', 'old note from Greg', 'old reply from the friend']);
  assert.equal(su(`select count(*) from public.trudaze_line_notes`), '4', 'the migration deleted nothing');
  assert.equal(su(`select count(*) from public.trudaze_lines where shared_with_owner`), '0', 'every line starts not shared');
});

test('SQL: an uninvited owner link is refused the contents', { skip }, async () => {
  const r = await L.readAll(O1);
  assert.equal(r.side, 'owner');
  assert.equal(r.shared, false);
  assert.deepEqual(r.notes, [], "even Greg's own earlier note is hidden until he is invited");
  const raw = JSON.parse(anon(`select coalesce(to_jsonb(public.trudaze_line_read(:'t')), 'null'::jsonb);`, { t: O1 }));
  assert.deepEqual(raw.notes, [], 'the database itself sends nothing, not just the page');
  assert.equal(await L.addNote(O1, 'note', 'let me in'), false);
  assert.equal(await L.setShared(O1, true), false, 'Greg cannot invite himself');
  assert.equal(su(`select count(*) from public.trudaze_line_notes where line = 'line-1'`), '3');
  const p = await page(O1);
  assert.equal(p.statusCode, 200);
  assert.doesNotMatch(p.body, /old vision|old note|old reply/);
});

test('SQL: the name on the owner side comes from the line', { skip }, async () => {
  assert.equal((await L.openFor(O1)).name, 'Friend');
  assert.equal((await L.openFor(O2)).name, 'Other');
  const f = JSON.parse(anon(`select to_jsonb(public.trudaze_line_open(:'t'));`, { t: F1 }));
  assert.equal('name' in f, false, 'the friend side is never sent a name');
  assert.match((await page(O1)).body, /Friend&rsquo;s page/);
  assert.match((await page(O2)).body, /Other&rsquo;s page/);
  assert.doesNotMatch((await page(F1)).body, /Friend&rsquo;|>Friend</);
});

test('SQL: only the friend can invite, inviting shows the notes, stopping hides them again', { skip }, async () => {
  assert.equal(await L.setShared(F1, true), true);
  const on = await L.readAll(O1);
  assert.equal(on.shared, true);
  assert.deepEqual(bodies(on), ['old vision from the friend', 'old note from Greg', 'old reply from the friend']);
  assert.equal(await L.addNote(O1, 'note', 'new note from Greg'), true);
  assert.equal(await L.addNote(O1, 'vision', 'not his to add'), false, 'only the friend adds to the vision');
  assert.match((await page(O1)).body, /Friend invited you\./);
  assert.equal(await L.setShared(F1, false), true);
  const off = await L.readAll(O1);
  assert.deepEqual(off.notes, []);
  assert.equal(await L.addNote(O1, 'note', 'again'), false);
  assert.doesNotMatch((await page(O1)).body, /new note from Greg/);
  assert.deepEqual(bodies(await L.readAll(F1)).at(-1), 'new note from Greg', 'the friend keeps everything');
});

test('SQL: another line never reaches this line', { skip }, async () => {
  assert.deepEqual(bodies(await L.readAll(F2)), ['line two words']);
  assert.equal(await L.setShared(F2, true), true);
  assert.deepEqual(bodies(await L.readAll(O2)), ['line two words']);
  assert.equal((await L.readAll(O1)).shared, false, "line two's invite does not open line one");
  assert.deepEqual((await L.readAll(O1)).notes, []);
  for (const t of ['sqlFriendLinkOneAAAAAAAAB', 'short', '', `${F1}'; select 1; --`]) assert.equal(await L.readAll(t), null, t);
  await L.setShared(F2, false);
});

test('SQL: a solo line opens only for its own link and cannot be shared', { skip }, async () => {
  assert.deepEqual(await L.openFor(FS), { side: 'friend', shared: false, solo: true });
  assert.equal(await L.addNote(FS, 'vision', 'just mine'), true);
  assert.equal(await L.openFor(OS), null, 'an owner link on a solo line opens nothing');
  assert.equal(await L.readAll(OS), null);
  assert.equal(await L.setShared(FS, true), false);
  assert.equal(su(`select shared_with_owner from public.trudaze_lines where line = 'line-solo'`), 'f');
  assert.equal(await L.addNote(OS, 'note', 'x'), false);
  // Even if the flag were set by hand, a solo line stays closed to an owner link.
  su(`update public.trudaze_lines set shared_with_owner = true where line = 'line-solo'`);
  assert.equal(await L.readAll(OS), null);
  assert.equal(await L.addNote(OS, 'note', 'x'), false);
  assert.equal((await L.openFor(FS)).shared, false);
  su(`update public.trudaze_lines set shared_with_owner = false where line = 'line-solo'`);
  assert.equal((await page(OS)).statusCode, 404);
  assert.doesNotMatch((await page(FS)).body, /Greg|g-invite/);
});

test('SQL: the anon key cannot touch the tables directly', { skip }, () => {
  for (const t of ['trudaze_line_links', 'trudaze_line_notes', 'trudaze_lines']) {
    assert.throws(() => anon(`select * from public.${t};`), /permission denied/, t);
    assert.throws(() => anon(`delete from public.${t};`), /permission denied/, t);
  }
  assert.throws(() => anon(`insert into public.trudaze_lines (line, shared_with_owner) values ('line-1', true) on conflict (line) do update set shared_with_owner = true;`), /permission denied/);
  assert.equal(su(`select count(*) from pg_policies where tablename like 'trudaze_line%'`), '0');
  assert.equal(su(`select bool_and(relrowsecurity) from pg_class where relname in ('trudaze_line_links','trudaze_line_notes','trudaze_lines')`), 't');
});

test('SQL: stored notes are sealed and the stored copy does not contain the words', { skip }, async () => {
  assert.equal(await L.addNote(F1, 'note', 'a very private sentence'), true);
  const stored = su(`select string_agg(body_enc, E'\\n') from public.trudaze_line_notes`).split('\n');
  assert.ok(stored.length >= 6);
  for (const b of stored) assert.match(b, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.doesNotMatch(stored.join('\n'), /private|old vision|Greg|line two/);
  assert.equal(su(`select count(*) from information_schema.columns where table_name = 'trudaze_line_notes' and column_name ~ 'body' and column_name <> 'body_enc'`), '0', 'no plain-text column');
});

test('SQL: erase leaves nothing and only the friend can erase', { skip }, async () => {
  assert.equal(await L.setShared(F1, true), true);
  assert.equal(await L.eraseAll(O1), false);
  assert.ok(Number(su(`select count(*) from public.trudaze_line_notes where line = 'line-1'`)) > 0);
  assert.equal(await L.eraseAll(F1), true);
  assert.equal(su(`select count(*) from public.trudaze_line_notes where line = 'line-1'`), '0', 'deleted, not hidden');
  assert.equal(su(`select shared_with_owner from public.trudaze_lines where line = 'line-1'`), 'f', 'and sharing stops');
  assert.deepEqual((await L.readAll(F1)).notes, []);
  assert.equal(su(`select count(*) from public.trudaze_line_notes where line = 'line-2'`), '1', 'another line is untouched');
  assert.equal(await L.eraseAll(FS), true);
  assert.equal(su(`select count(*) from public.trudaze_line_notes where line = 'line-solo'`), '0');
});
