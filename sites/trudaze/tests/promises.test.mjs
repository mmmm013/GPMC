/* node --test tests/*.test.mjs : every promise the private page makes, and the proof of each.
   PROMISES.md lists the promises word for word; this file holds the in-memory proofs and the checks that keep
   the page and PROMISES.md in step. tests/line-sql.test.mjs proves the same rules in the real SQL functions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const F = 'testFriendLinkAAAAAAAAAAA', O = 'testOwnerLinkBBBBBBBBBBBB';
const NAME = 'Friend';
process.env.TRUDAZE_LINE_DEV_MEMORY = '1';
process.env.TRUDAZE_LINE_DEV_FRIEND_TOKEN = F;
process.env.TRUDAZE_LINE_DEV_OWNER_TOKEN = O;
process.env.TRUDAZE_LINE_DEV_FRIEND_NAME = NAME;
process.env.TRUDAZE_LINE_SECRET = 'local-test-secret-not-for-production-0123456789';
delete process.env.VERCEL;
const L = await import('../api/_lib/line.js');
const pageHandler = (await import('../api/line-page.js')).default;
const apiHandler = (await import('../api/line.js')).default;

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SERVER_FILES = ['../api/line.js', '../api/line-page.js', '../api/_lib/line.js'];
const CLIENT_FILES = ['../src/line/line.js', '../src/line/line.css'];

/* ---- calling the two handlers the way Vercel does ---- */
function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (b) => { res.body = b || ''; };
  return res;
}
async function getPage(token, headers = {}) {
  const res = fakeRes();
  await pageHandler({ method: 'GET', url: `/l/${token}`, query: { t: token }, headers }, res);
  return res;
}
async function api(body) {
  const res = fakeRes();
  await apiHandler({ method: 'POST', url: '/api/line', headers: { 'x-trudaze': '1', host: 'trudaze.com' }, body }, res);
  return { status: res.statusCode, json: JSON.parse(res.body) };
}

/* ---- reading the page's sentences ---- */
function decode(s) {
  return s.replace(/<[^>]+>/g, '').replace(/&rsquo;|&#39;|&lsquo;/g, "'").replace(/&hellip;/g, '…').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
}
function paragraphs(html) {
  return [...html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)].map((m) => ({ promise: /\bdata-promise\b/.test(m[1]), text: decode(m[2]) }));
}
function promises() {
  const out = [];
  for (const line of read('../PROMISES.md').split('\n')) {
    const m = line.match(/^(P\d+)\. "(.+)" — proof: (.+)$/);
    if (!m) continue;
    out.push({ id: m[1], text: m[2].replaceAll('{name}', NAME), proofs: m[3].split('; ').map((p) => p.split(' › ')) });
  }
  return out;
}
/* Words that make a sentence a promise. A <p> using any of them must be marked data-promise. */
const PROMISE_WORDS = /\b(private|only|sealed|encrypt\w*|AI|login|log in|sign in|app|erase\w*|never|can't|cannot|invite\w*|shar\w+|secure|safe|hack\w*|back door|network|ping\w*|reminders?|recording|stored|kept|key)\b/i;

/* Every state of the page: the friend's, invited or not, and Greg's, invited or not. */
async function allPages() {
  L._memory.reset();
  const out = { friendOff: (await getPage(F)).body, ownerOff: (await getPage(O)).body };
  await L.setShared(F, true);
  out.friendOn = (await getPage(F)).body;
  out.ownerOn = (await getPage(O)).body;
  L._memory.reset();
  L._memory.solo(true);
  out.soloFriend = (await getPage(F)).body;
  L._memory.reset();
  return out;
}

/* ---------------------------------------------------------------- the promises */

test('P1 only the friend link reads the page without an invite', async () => {
  L._memory.reset();
  assert.equal(await L.addNote(F, 'vision', 'my own idea'), true);
  assert.equal(await L.addNote(F, 'note', 'a note for later'), true);
  const f = await api({ t: F, action: 'read' });
  assert.equal(f.status, 200);
  assert.deepEqual(f.json.notes.map((n) => n.body), ['my own idea', 'a note for later']);
  const o = await api({ t: O, action: 'read' });
  assert.equal(o.status, 200);
  assert.equal(o.json.shared, false);
  assert.deepEqual(o.json.notes, []);
  assert.equal((await api({ t: 'someoneElseLinkCCCCCCCCCC', action: 'read' })).status, 404);
});

test('P2 an uninvited owner link is refused the contents', async () => {
  L._memory.reset();
  await L.addNote(F, 'vision', 'VISION-WORDS-123');
  await L.addNote(F, 'note', 'NOTE-WORDS-456');
  const page = await getPage(O);
  assert.equal(page.statusCode, 200, 'the page exists');
  assert.doesNotMatch(page.body, /VISION-WORDS-123|NOTE-WORDS-456/);
  assert.doesNotMatch(page.body, /id="v-list"|id="l-list"|id="l-box"/, 'no place to read or write');
  assert.match(page.body, new RegExp(`This page is private to ${NAME}\\.`));
  const r = await api({ t: O, action: 'read' });
  assert.deepEqual(r.json.notes, []);
  assert.equal((await api({ t: O, action: 'add', kind: 'note', body: 'let me in' })).status, 404);
  assert.equal((await api({ t: O, action: 'share', on: true })).status, 404, 'Greg cannot invite himself');
  assert.equal((await L.readAll(O)).shared, false);
  assert.equal(L._memory.rows.length, 2, 'nothing was added by the owner link');
  // The friend's page says so while not invited.
  const fp = paragraphs((await getPage(F)).body);
  assert.ok(fp.some((p) => p.text === "Right now Greg can't see anything here."));
});

test('P3 inviting shows the page to Greg and stopping hides it again', async () => {
  L._memory.reset();
  await L.addNote(F, 'vision', 'shared idea');
  assert.equal((await api({ t: F, action: 'share', on: true })).json.shared, true);
  const on = await api({ t: O, action: 'read' });
  assert.deepEqual(on.json.notes.map((n) => n.body), ['shared idea']);
  assert.match((await getPage(O)).body, new RegExp(`${NAME} invited you\\.`));
  assert.equal((await api({ t: O, action: 'add', kind: 'note', body: 'hello from Greg' })).status, 200);
  assert.equal((await api({ t: F, action: 'share', on: false })).json.shared, false);
  const off = await api({ t: O, action: 'read' });
  assert.deepEqual(off.json.notes, []);
  assert.doesNotMatch((await getPage(O)).body, /shared idea|hello from Greg/);
  assert.equal((await api({ t: O, action: 'add', kind: 'note', body: 'again' })).status, 404);
  // The friend still has everything, including Greg's note.
  assert.deepEqual((await api({ t: F, action: 'read' })).json.notes.map((n) => n.body), ['shared idea', 'hello from Greg']);
});

test('P4 the page never asks for the microphone and the server takes only text', async () => {
  for (const f of [...CLIENT_FILES, ...SERVER_FILES]) {
    assert.doesNotMatch(read(f), /getUserMedia|MediaRecorder|SpeechRecognition|webkitSpeech|AudioContext|type="file"|multipart/i, f);
  }
  const pages = await allPages();
  for (const html of Object.values(pages)) assert.doesNotMatch(html, /<audio|<video|<input[^>]+type="file"/i);
  L._memory.reset();
  assert.equal((await api({ t: F, action: 'add', kind: 'note', body: { audio: 'x' } })).status, 400);
});

test('P5 nothing on the page calls an outside service or AI', async () => {
  // In the code: the page fetches only our own /api/line; the server fetches only our database's functions.
  const client = read('../src/line/line.js');
  assert.deepEqual([...client.matchAll(/fetch\(\s*'([^']+)'/g)].map((m) => m[1]), ['/api/line']);
  assert.doesNotMatch(client, /https?:\/\//);
  const AI = /openai|anthropic|claude|gemini|huggingface|cohere|replicate|mistral|ollama|bedrock|vertex|completions|\/v1\/messages|gpt-|llm|vercel\/ai|ai-sdk/i;
  for (const f of [...SERVER_FILES, ...CLIENT_FILES, '../dev/line-server.mjs']) assert.doesNotMatch(read(f), AI, f);
  for (const f of SERVER_FILES) {
    for (const m of read(f).matchAll(/^import .* from '([^']+)'/gm)) assert.ok(['node:crypto', './_lib/line.js'].includes(m[1]), `${f} imports ${m[1]}`);
    assert.deepEqual([...read(f).matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]).filter((u) => u !== 'http://local'), [], f);
  }
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.dependencies, undefined, 'no dependencies');
  // The browser is told the same: it may connect to our own site only.
  const page = await getPage(F);
  assert.match(page.headers['content-security-policy'], /default-src 'self'/);
  assert.match(page.headers['content-security-policy'], /connect-src 'self'/);
  // At run time: a whole visit, every outbound call recorded. Only our database's own functions are called.
  delete process.env.TRUDAZE_LINE_DEV_MEMORY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-test-key';
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => { calls.push(String(url)); return { ok: true, json: async () => (String(url).endsWith('_open') || String(url).endsWith('_read') ? { side: 'friend', shared: false, notes: [] } : true) }; };
  try {
    await getPage(F);
    await api({ t: F, action: 'read' });
    await api({ t: F, action: 'add', kind: 'vision', body: 'x' });
    await api({ t: F, action: 'share', on: true });
    await api({ t: F, action: 'erase' });
  } finally { globalThis.fetch = real; process.env.TRUDAZE_LINE_DEV_MEMORY = '1'; }
  assert.ok(calls.length >= 5);
  for (const u of calls) assert.match(u, /^https:\/\/example\.supabase\.co\/rest\/v1\/rpc\/trudaze_line_(open|read|add|share|erase)$/);
});

test('P5 what is written is shown back exactly as written', async () => {
  L._memory.reset();
  const words = '  Line one,\n\n  line two — with “quotes”, émoji 🎵, <b>not bold</b> & spaces.  ';
  const r = await api({ t: F, action: 'add', kind: 'vision', body: words });
  assert.equal(r.status, 200);
  assert.equal(r.json.notes[0].body, words, 'not trimmed, rewritten, ranked or summarized');
  assert.deepEqual(Object.keys(r.json.notes[0]).sort(), ['at', 'author', 'body', 'id', 'kind'], 'nothing added to a note');
  // The page puts it on screen as text, never as markup.
  assert.match(read('../src/line/line.js'), /b\.textContent = n\.body/);
  assert.doesNotMatch(read('../src/line/line.js'), /innerHTML|insertAdjacentHTML|document\.write/);
});

test('P6 notes written before an invite wait and show once invited', async () => {
  L._memory.reset();
  await L.addNote(F, 'note', 'written while private');
  assert.deepEqual((await L.readAll(O)).notes, []);
  await L.setShared(F, true);
  assert.deepEqual((await L.readAll(O)).notes.map((n) => n.body), ['written while private']);
});

test('P7 only the two links open the page and the friend sees notes from Greg', async () => {
  L._memory.reset();
  for (const t of ['', 'short', 'testFriendLinkAAAAAAAAAAB', 'testOwnerLinkBBBBBBBBBBBC', `${F}x`, F.toLowerCase()]) {
    assert.equal((await getPage(t)).statusCode, 404, t);
    assert.equal((await api({ t, action: 'read' })).status, 404, t);
  }
  await L.setShared(F, true);
  await L.addNote(O, 'note', 'from Greg');
  const n = (await L.readAll(F)).notes.at(-1);
  assert.deepEqual([n.author, n.body], ['owner', 'from Greg']);
});

test('P8 nothing here can send a message, a notification or an email', () => {
  const PING = /Notification|PushManager|serviceWorker|sendBeacon|mailto:|sms:|tel:|nodemailer|sendgrid|resend|twilio|postmark|mailgun|smtp|webhook|setInterval/i;
  for (const f of [...SERVER_FILES, ...CLIENT_FILES]) assert.doesNotMatch(read(f), PING, f);
  // The only outbound call the server makes is to the database (P5 proves this at run time).
  assert.equal([...read('../api/_lib/line.js').matchAll(/\bfetch\(/g)].length, 1);
});

test('P9 notes are sealed before they leave the server', async () => {
  delete process.env.TRUDAZE_LINE_DEV_MEMORY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-test-key';
  const sent = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(init.body); return { ok: true, json: async () => true }; };
  try { assert.equal(await L.addNote(F, 'vision', 'my private words'), true); } finally { globalThis.fetch = real; process.env.TRUDAZE_LINE_DEV_MEMORY = '1'; }
  assert.equal(sent.length, 1);
  assert.doesNotMatch(sent[0], /my private words/);
  const blob = JSON.parse(sent[0]).p_body_enc;
  assert.match(blob, /^v1\./);
  assert.equal(L.unseal(blob), 'my private words');
  // Without the key it does not open, and a changed byte is refused (AES-256-GCM).
  const s = process.env.TRUDAZE_LINE_SECRET;
  process.env.TRUDAZE_LINE_SECRET = 'a-different-secret-entirely-0123456789-abcdef';
  assert.throws(() => L.unseal(blob));
  process.env.TRUDAZE_LINE_SECRET = s;
  const parts = blob.split('.'); parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
  assert.throws(() => L.unseal(parts.join('.')));
  // Two seals of the same words never look alike.
  assert.notEqual(L.seal('same'), L.seal('same'));
});

test('P10 no login and no app, the link alone opens the page', async () => {
  const pages = await allPages();
  for (const html of Object.values(pages)) {
    assert.doesNotMatch(html, /<form|<input|type="password"|>\s*(log ?in|sign ?in|sign ?up|create an account|download the app)\b|app store|play store|apps\.apple\.com|play\.google\.com/i);
  }
  // A bare request, no cookie, no header, no password: the link alone opens it.
  const res = await getPage(F, {});
  assert.equal(res.statusCode, 200);
  assert.doesNotMatch(SERVER_FILES.map(read).join('\n'), /cookie|authorization:\s*req|session/i);
});

test('P11 erase leaves nothing', async () => {
  L._memory.reset();
  await L.addNote(F, 'vision', 'v');
  await L.addNote(F, 'note', 'n');
  await L.setShared(F, true);
  await L.addNote(O, 'note', 'g');
  assert.equal((await api({ t: O, action: 'erase' })).status, 404, 'Greg cannot erase');
  assert.equal(L._memory.rows.length, 3);
  const r = await api({ t: F, action: 'erase' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.notes, []);
  assert.equal(r.json.shared, false, 'and sharing stops');
  assert.equal(L._memory.rows.length, 0, 'the rows are gone, not hidden');
  assert.deepEqual((await L.readAll(O)).notes, []);
  // The page clears this browser's unsent drafts too.
  assert.match(read('../src/line/line.js'), /store\('trudaze-line-draft-' \+ side \+ '-' \+ id, ''\)/);
});

test('P16 a solo page opens only for its own link and cannot be shared', async () => {
  L._memory.reset();
  L._memory.solo(true);
  await L.addNote(F, 'vision', 'just mine');
  assert.equal((await getPage(F)).statusCode, 200);
  assert.equal((await getPage(O)).statusCode, 404, 'an owner link on a solo page opens nothing');
  assert.equal((await api({ t: O, action: 'read' })).status, 404);
  assert.equal((await api({ t: F, action: 'share', on: true })).status, 404, 'a solo page cannot be shared');
  assert.equal((await L.readAll(F)).shared, false);
  assert.equal((await api({ t: O, action: 'add', kind: 'note', body: 'x' })).status, 404);
  const html = (await getPage(F)).body;
  assert.doesNotMatch(html, /Greg|id="g-invite"|id="l-box"/, 'no sharing, no second person');
  L._memory.reset();
});

test('P17 erase on a solo page leaves nothing', async () => {
  L._memory.reset();
  L._memory.solo(true);
  await L.addNote(F, 'vision', 'a');
  await L.addNote(F, 'note', 'b');
  assert.equal((await api({ t: F, action: 'erase' })).status, 200);
  assert.equal(L._memory.rows.length, 0);
  L._memory.reset();
});

test('P15 only the friend can add to the vision', async () => {
  L._memory.reset();
  await L.setShared(F, true);
  assert.equal((await api({ t: O, action: 'add', kind: 'vision', body: 'mine now' })).status, 404);
  assert.equal(L._memory.rows.length, 0);
  assert.doesNotMatch((await getPage(O)).body, /id="v-box"/);
});

/* ---------------------------------------------------------------- the page and PROMISES.md stay in step */

test('every promise on the page is listed in PROMISES.md', async () => {
  const listed = new Set(promises().map((p) => p.text));
  const pages = await allPages();
  for (const [state, html] of Object.entries(pages)) {
    for (const p of paragraphs(html)) {
      if (p.promise) assert.ok(listed.has(p.text), `${state}: not in PROMISES.md: "${p.text}"`);
      else assert.doesNotMatch(p.text, PROMISE_WORDS, `${state}: a promise sentence not marked data-promise: "${p.text}"`);
    }
  }
  // And the words the page's script writes on screen promise nothing.
  for (const m of read('../src/line/line.js').matchAll(/(['"])((?:(?!\1).){8,})\1/g)) {
    if (/[ .]/.test(m[2]) && !/^[\w.#-]+$/.test(m[2])) assert.doesNotMatch(m[2].replace(/'t\b/, ''), /\b(private|only|sealed|encrypt|AI|secure|safe|hack|never|can't|stored|kept)\b/i, m[2]);
  }
});

test('every promise in PROMISES.md is on the page', async () => {
  const pages = await allPages();
  const shown = new Set(Object.values(pages).flatMap((h) => paragraphs(h).filter((p) => p.promise).map((p) => p.text)));
  const list = promises();
  assert.ok(list.length >= 15);
  for (const p of list) assert.ok(shown.has(p.text), `${p.id} is no longer on the page: "${p.text}"`);
});

test('every promise in PROMISES.md names tests that exist', () => {
  const files = Object.fromEntries(readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).map((f) => [`tests/${f}`, read(`./${f}`)]));
  for (const p of promises()) {
    assert.ok(p.proofs.length >= 1, p.id);
    for (const [file, name] of p.proofs) {
      assert.ok(files[file], `${p.id}: no such test file ${file}`);
      assert.ok(files[file].includes(`test('${name}'`), `${p.id}: no test named "${name}" in ${file}`);
    }
  }
});

test('the page never uses words it cannot stand behind', async () => {
  const BANNED = /off the network|no back ?door|can'?t be hacked|cannot be hacked|unhackable|100% secure|military[- ]grade|end-to-end|nobody can see|no one can see/i;
  const pages = await allPages();
  for (const html of Object.values(pages)) assert.doesNotMatch(decode(html), BANNED);
  for (const f of CLIENT_FILES) assert.doesNotMatch(read(f), BANNED, f);
  for (const p of promises()) assert.doesNotMatch(p.text, BANNED, p.id);
});

test('the friend side never shows the friend name, and Greg side shows the name from the line', async () => {
  process.env.TRUDAZE_LINE_DEV_FRIEND_NAME = 'Zebulon';
  try {
    const pages = await allPages();
    assert.doesNotMatch(pages.friendOff + pages.friendOn + pages.soloFriend, /Zebulon/);
    assert.match(pages.ownerOff, /Zebulon&rsquo;s page/);
    assert.match(pages.ownerOn, /Your line with Zebulon/);
  } finally { process.env.TRUDAZE_LINE_DEV_FRIEND_NAME = NAME; }
  process.env.TRUDAZE_LINE_DEV_FRIEND_NAME = '<script>x</script>';
  try { assert.doesNotMatch((await getPage(O)).body, /<script>x/); } finally { process.env.TRUDAZE_LINE_DEV_FRIEND_NAME = NAME; }
});
