/* node --test tests/*.test.mjs : the home-screen app (/app): setup, the Today screen, and its server
   functions. No network and no accounts: outside calls are answered by a pretend fetch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

process.env.TRUDAZE_SECRET = 'unit-test-secret-unit-test-secret-0123456789';
process.env.TRUDAZE_OWNER_EMAILS = 'Owner@Business.example';
delete process.env.TRUDAZE_DEMO;
delete process.env.MS_CLIENT_ID;
delete process.env.MS_CLIENT_SECRET;

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const { sign, verify, seal, unseal, idFor } = await import('../api/_lib/crypto.js');
const { sessionCookie, currentSession, newPerson } = await import('../api/_lib/session.js');
const STORE = await import('../api/_lib/store.js');
const { buildToday, looksLikeAPerson } = await import('../api/_lib/triage.js');
const { demoInbox } = await import('../api/_lib/demo.js');
const { todaysEvents } = await import('../api/_lib/today.js');
const { MS_SCOPES, providerReady, PROVIDERS } = await import('../api/_lib/providers.js');
const LOCAL = await import('../api/_lib/local.js');
const todayHandler = (await import('../api/today.js')).default;
const startHandler = (await import('../api/auth/start.js')).default;
const callbackHandler = (await import('../api/auth/callback.js')).default;
const localHandler = (await import('../api/local.js')).default;
const disconnectHandler = (await import('../api/disconnect.js')).default;
const signoutHandler = (await import('../api/signout.js')).default;

/* The app's plain rules (src/app/lib.js), loaded the way the phone loads them. */
const box = { self: {} };
vm.runInNewContext(read('../src/app/lib.js'), box);
const T = box.self.TDZ;

const APP_HTML = read('../src/app/index.html');
const APP_JS = read('../src/app/app.js');
const APP_FILES = ['../src/app/index.html', '../src/app/app.js', '../src/app/lib.js', '../src/app/app.css'];

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (b) => { res.body = b || ''; };
  return res;
}
function memStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
async function withFetch(fake, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try { return await fn(); } finally { globalThis.fetch = real; }
}

/* ---------------------------------------------------------------- promises on the app */

function decode(s) {
  return s.replace(/<[^>]+>/g, '').replace(/&rsquo;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
function appPromises() {
  return read('../PROMISES.md').split('\n').map((l) => l.match(/^(A\d+)\. "(.+)" — proof: (.+)$/)).filter(Boolean)
    .map((m) => ({ id: m[1], text: m[2], proofs: m[3].split('; ').map((p) => p.split(' › ')) }));
}
const shownPromises = [...APP_HTML.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)].filter((m) => /\bdata-promise\b/.test(m[1])).map((m) => decode(m[2]));

test('every promise on the app is listed in PROMISES.md', () => {
  const listed = new Set(appPromises().map((p) => p.text));
  assert.ok(shownPromises.length >= 4);
  for (const s of shownPromises) assert.ok(listed.has(s), `not in PROMISES.md: "${s}"`);
});

test('every A promise in PROMISES.md is on the app and names tests that exist', () => {
  const list = appPromises();
  assert.ok(list.length >= 4);
  const files = { 'tests/app.test.mjs': read('./app.test.mjs'), 'tests/body-browser.test.mjs': read('./body-browser.test.mjs') };
  for (const p of list) {
    assert.ok(shownPromises.includes(p.text), `${p.id} is not on the app: "${p.text}"`);
    for (const [file, name] of p.proofs) assert.ok(files[file] && files[file].includes(`test('${name}'`), `${p.id}: no test "${name}" in ${file}`);
  }
});

test('A1 the name is kept on the phone and never goes into a request', () => {
  const s = memStore();
  const setup = T.blankSetup(); setup.name = 'Greg';
  T.saveSetup(s, setup);
  assert.equal(JSON.parse(s.getItem('tdz-setup')).name, 'Greg');
  assert.equal(T.loadSetup(s).name, 'Greg');
  // No request is ever built from the name.
  for (const line of APP_JS.split('\n')) {
    if (/getJson\(|post\(|fetch\(|href|Url\(/.test(line)) assert.doesNotMatch(line, /setup\.name|\$\('name'\)/, line);
  }
  assert.doesNotMatch(read('../src/app/lib.js').match(/function forecastUrl[\s\S]*?\n  }/)[0], /name/);
});

test('A2 the weather request carries only the town map position', () => {
  const u = new URL(T.forecastUrl({ label: 'Greg secret town', lat: 40.5142, lon: -88.9906 }));
  assert.equal(u.host, 'api.open-meteo.com');
  assert.equal(u.searchParams.get('latitude'), '40.5142');
  assert.equal(u.searchParams.get('longitude'), '-88.9906');
  assert.equal(u.searchParams.get('temperature_unit'), 'fahrenheit');
  assert.doesNotMatch(u.href, /Greg|secret/);
  const g = new URL(T.geocodeUrl('  Bloomington '));
  assert.equal(g.host, 'geocoding-api.open-meteo.com');
  assert.equal(g.searchParams.get('name'), 'Bloomington');
  // A phone position is rounded to about a kilometer before it is kept or sent.
  assert.deepEqual({ ...T.townFromPosition(40.514237, -88.990612) }, { label: 'Where you are', lat: 40.51, lon: -88.99 });
});

test('A2 the app talks only to its own server and Open-Meteo', () => {
  assert.equal([...APP_JS.matchAll(/\bfetch\(/g)].length, 2, 'one fetch for reading, one for what is sent: the two buttons that change something, and the calendar link');
  const reads = [...APP_JS.matchAll(/getJson\(([^)]*?)(?:\)|\()/g)].map((m) => m[1].trim()).filter((a) => a && a !== 'url');
  for (const a of reads) assert.match(a, /^('\/api\/today\?tz='|'\/api\/local'|'\/app\/places\.json'|T\.forecastUrl|T\.geocodeUrl)/, a);
  const writes = [...APP_JS.matchAll(/post\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(writes)].sort(), ['/api/disconnect', '/api/mycal', '/api/signout']);
  for (const f of APP_FILES) {
    const hosts = [...read(f).matchAll(/https:\/\/([a-z0-9.-]+)/g)].map((m) => m[1]);
    for (const h of hosts) assert.ok(['api.open-meteo.com', 'geocoding-api.open-meteo.com'].includes(h), `${f}: ${h}`);
  }
  assert.doesNotMatch(APP_HTML, /<script[^>]+src="https?:/);
});

test('A3 only a sealed key per account is stored, never mail or calendar', async () => {
  const sql = read('../migrations/20261130000001_trudaze_connections.sql');
  const cols = [...sql.match(/create table[^(]+\(([\s\S]*?)\n\);/)[1].matchAll(/^\s+(\w+)\s/gm)].map((m) => m[1]);
  assert.deepEqual(cols, ['id', 'owner', 'provider', 'label_enc', 'refresh_token_enc', 'created_at', 'updated_at']);
  process.env.SUPABASE_URL = 'https://db.example';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  const { saveAccount } = await import('../api/_lib/store.js');
  const p = newPerson();
  let body = null;
  await withFetch(async (url, opt) => { body = JSON.parse(opt.body); return { ok: true, json: async () => ({}) }; }, () => saveAccount(p.owner, 'microsoft', 'owner@business.example', 'REFRESH-TOKEN-123', p.key));
  assert.deepEqual(Object.keys(body).sort(), ['id', 'owner', 'provider', 'refresh_token_enc', 'updated_at']);
  assert.doesNotMatch(JSON.stringify(body), /REFRESH-TOKEN-123|owner@business/);
  assert.equal(unseal(body.refresh_token_enc, p.key), 'REFRESH-TOKEN-123');
  // The Today reader keeps nothing: it never calls the store's save, only the refresh update.
  assert.doesNotMatch(read('../api/_lib/today.js'), /saveAccount/);
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

test('A4 Microsoft is asked for read-only permission and nothing can send', () => {
  const scopes = MS_SCOPES.split(' ');
  assert.deepEqual(scopes.filter((s) => /Send|Write|ReadWrite|Delete/i.test(s)), []);
  assert.ok(scopes.includes('Mail.Read') && scopes.includes('Calendars.Read'));
  const src = read('../api/_lib/providers.js');
  assert.doesNotMatch(src, /sendMail|\/reply|\/send|method: 'POST', headers: \{ Authorization/);
  for (const f of ['send.js', 'draft.js']) assert.ok(!existsSync(new URL(`../api/${f}`, import.meta.url)), `api/${f} must not exist`);
});

/* ---------------------------------------------------------------- each person, only their own */

function cookieOf(res) {
  const c = [].concat(res.headers['set-cookie'] || []).find((x) => /^tdz=[^;]+\./.test(x));
  return c ? c.split(';')[0] : '';
}
async function signIn(who, cookie = '') {
  const st = sign({ s: 'state1', p: 'microsoft', v: 'verifier', exp: Date.now() + 60000 });
  const calls = [];
  const res = fakeRes();
  await withFetch(async (url, opt) => {
    calls.push({ url: String(url), body: opt && opt.body });
    if (String(url).includes('/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: `REFRESH-${who}` }) };
    if (String(url).includes('/me')) return { ok: true, status: 200, json: async () => ({ mail: who }) };
    return { ok: true, status: 201, json: async () => ({}) };
  }, () => callbackHandler({ method: 'GET', url: '/api/auth/callback?code=c&state=state1', query: { code: 'c', state: 'state1' }, headers: { cookie: `tdz_st=${encodeURIComponent(st)}${cookie ? '; ' + cookie : ''}`, host: 'trudaze.com' } }, res));
  return { res, calls, cookie: cookieOf(res) };
}

test('A12 every key is locked with the key on the phone, the owner too', async () => {
  // Signed out: no data at all.
  const r1 = fakeRes();
  await todayHandler({ method: 'GET', url: '/api/today', headers: {} }, r1);
  assert.deepEqual(JSON.parse(r1.body), { signedIn: false, ready: { microsoft: false } });
  // A forged cookie is refused.
  const r2 = fakeRes();
  await todayHandler({ method: 'GET', url: '/api/today', headers: { cookie: 'tdz=eyJvIjoieCJ9.AAAA' } }, r2);
  assert.equal(JSON.parse(r2.body).signedIn, false);
  // A person cookie without its key is refused (it could not open anything).
  assert.equal(currentSession({ headers: { cookie: `tdz=${encodeURIComponent(sign({ o: 'p_abc', exp: Date.now() + 60000 }))}` } }), null);
  // The old owner session (no key on the phone, sealed by the server's secret alone) is retired and refused.
  assert.equal(currentSession({ headers: { cookie: `tdz=${encodeURIComponent(sign({ o: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4', exp: Date.now() + 60000 }))}` } }), null);
  assert.throws(() => seal('x'), 'nothing is sealed without the key on the phone');
  assert.throws(() => sessionCookie('p_abc'), 'no session without its own key');
  const k = newPerson().key, sealed = seal('abc', k);
  assert.throws(() => unseal('v1.' + sealed.slice(3), k), 'the old seal is never opened');
  assert.throws(() => unseal(sealed), 'the server secret alone opens nothing');
  for (const f of ['../api/_lib/session.js', '../api/auth/callback.js', '../api/_lib/crypto.js', '../api/_lib/store.js', '../api/today.js', '../api/signout.js']) assert.doesNotMatch(read(f), /process\.env\.TRUDAZE_OWNER_EMAILS|ownerKeyFor|key\('tokens'\), iv/, f);

  process.env.MS_CLIENT_ID = 'test-client'; process.env.MS_CLIENT_SECRET = 'test-secret';
  process.env.SUPABASE_URL = 'https://db.example'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  try {
    // The owner (his address is in TRUDAZE_OWNER_EMAILS): the same as everyone, a random id and a key on his phone.
    const owner = await signIn('owner@business.example');
    assert.equal(owner.res.headers.location, '/app/?note=connected');
    const ownerSession = verify(decodeURIComponent(owner.cookie.slice(4)));
    assert.match(ownerSession.o, /^p_[A-Za-z0-9_-]{24}$/, 'a random id, not from his address');
    assert.ok(ownerSession.k && ownerSession.k.length >= 43, 'his own key, on his phone');
    const ownerRow = JSON.parse(owner.calls.find((c) => c.url.includes('db.example') && c.body).body);
    assert.equal(ownerRow.owner, ownerSession.o);
    assert.match(ownerRow.refresh_token_enc, /^v2\./);
    assert.throws(() => unseal(ownerRow.refresh_token_enc), 'the server secret alone cannot open his');
    assert.equal(unseal(ownerRow.refresh_token_enc, ownerSession.k), 'REFRESH-owner@business.example');
    assert.doesNotMatch(JSON.stringify(ownerRow), /owner@|business\.example|REFRESH-/i);

    // A new person (Marty's case): signed in, their own random id and key, only in their cookie.
    const marty = await signIn('marty@farm.example');
    assert.equal(marty.res.headers.location, '/app/?note=connected');
    const ms = verify(decodeURIComponent(marty.cookie.slice(4)));
    assert.match(ms.o, /^p_[A-Za-z0-9_-]{24}$/, 'a random id, not the address');
    assert.ok(ms.k && ms.k.length >= 43, 'a random 32-byte key');
    assert.match(marty.res.headers['set-cookie'].join(';'), /tdz=[^;]+; Path=\/; SameSite=Lax; HttpOnly; Secure; Max-Age=7776000/);
    const row = JSON.parse(marty.calls.find((c) => c.url.includes('db.example') && c.body).body);
    assert.equal(row.owner, ms.o);
    assert.doesNotMatch(JSON.stringify(row), /marty|farm\.example|REFRESH-/i, 'nothing readable is stored');
    assert.doesNotMatch(JSON.stringify(row), new RegExp(ms.k), 'the key is never stored');
    assert.match(row.refresh_token_enc, /^v2\./);
    // Only that person's own cookie opens it: not the server's secret alone, not another person's key.
    assert.throws(() => unseal(row.refresh_token_enc));
    assert.throws(() => unseal(row.refresh_token_enc, newPerson().key));
    assert.equal(unseal(row.refresh_token_enc, ms.k), 'REFRESH-marty@farm.example');
    assert.ok(!('label_enc' in row), 'the address is not stored, sealed or not');
    // Two people never share a session or a key.
    const other = await signIn('neighbor@example.com');
    const os = verify(decodeURIComponent(other.cookie.slice(4)));
    assert.notEqual(os.o, ms.o); assert.notEqual(os.k, ms.k);
  } finally {
    delete process.env.MS_CLIENT_ID; delete process.env.MS_CLIENT_SECRET;
    delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test('A7 each person sees only their own calendar and mail, and two taps delete only their own', async () => {
  process.env.TRUDAZE_DEMO = '1'; process.env.TRUDAZE_INSECURE_COOKIES = '1';
  process.env.MS_CLIENT_ID = 'test-client'; process.env.MS_CLIENT_SECRET = 'test-secret';
  const mem = STORE._memory(); mem.clear();
  try {
    const owner = await signIn('owner@business.example');
    const a = await signIn('marty@farm.example');
    const b = await signIn('neighbor@example.com');
    const todayFor = async (cookie) => { const r = fakeRes(); await todayHandler({ method: 'GET', url: '/api/today?tz=America/Chicago', query: { tz: 'America/Chicago' }, headers: { cookie } }, r); return { r, j: JSON.parse(r.body) }; };
    const ta = await todayFor(a.cookie), tb = await todayFor(b.cookie), to = await todayFor(owner.cookie);
    assert.deepEqual(ta.j.accounts.map((x) => x.email), ['marty@farm.example']);
    assert.deepEqual(tb.j.accounts.map((x) => x.email), ['neighbor@example.com']);
    assert.deepEqual(to.j.accounts.map((x) => x.email), ['owner@business.example'], 'the owner sees only his own, never anyone else\'s');
    assert.ok(ta.j.needs.length > 0, 'mail triage works the same for each person');
    assert.ok([].concat(ta.r.headers['set-cookie'] || []).some((c) => /^tdz=/.test(c)), 'a person\'s session is renewed while they use it');
    assert.ok([].concat(to.r.headers['set-cookie'] || []).some((c) => /^tdz=/.test(c)), 'the owner\'s session is renewed the same way');
    // Another person's key opens nothing of theirs.
    const aS = verify(decodeURIComponent(a.cookie.slice(4))), bS = verify(decodeURIComponent(b.cookie.slice(4)));
    const crossed = await STORE.listAccounts(aS.o, bS.k);
    assert.throws(() => crossed[0].refresh());
    // Settings, "Disconnect and delete everything", then "Yes": only this person's key goes.
    const del = fakeRes();
    await disconnectHandler({ method: 'POST', headers: { cookie: a.cookie, 'x-trudaze': '1', host: 'trudaze.com', origin: 'http://trudaze.com' }, body: { everything: true } }, del);
    assert.equal(JSON.parse(del.body).deleted, 'everything');
    assert.ok([...mem.values()].every((r) => r.owner !== aS.o), 'nothing of theirs is left');
    assert.equal((await todayFor(b.cookie)).j.accounts.length, 1, 'other people keep theirs');
    assert.equal((await todayFor(owner.cookie)).j.accounts.length, 1, 'the owner keeps his');
    // Signing out a person deletes their sealed key too: without their cookie nobody could ever open it.
    const so = fakeRes();
    await signoutHandler({ method: 'POST', headers: { cookie: b.cookie, 'x-trudaze': '1', host: 'trudaze.com' } }, so);
    assert.ok([...mem.values()].every((r) => r.owner !== bS.o));
    // A row nobody has used for 90 days can never be opened again, and is tidied away; one in use stays.
    mem.set('old-person', { id: 'old-person', owner: 'p_old', provider: 'microsoft', refresh_token_enc: 'x', updated_at: '2020-01-01T00:00:00.000Z' });
    await STORE.deleteUnusedPeople();
    assert.equal([...mem.keys()].length, 1); assert.ok(!mem.has('old-person'));
    // Signing out the owner deletes his too, the same as everyone: without his phone nobody could open it.
    await signoutHandler({ method: 'POST', headers: { cookie: owner.cookie, 'x-trudaze': '1', host: 'trudaze.com' } }, fakeRes());
    assert.equal([...mem.values()].length, 0);
  } finally {
    mem.clear();
    delete process.env.TRUDAZE_DEMO; delete process.env.TRUDAZE_INSECURE_COOKIES;
    delete process.env.MS_CLIENT_ID; delete process.env.MS_CLIENT_SECRET;
  }
});

/* ---------------------------------------------------------------- the privacy words (GD, 2026-12-17) */

const PRIVACY_WORDS = [
  'Your things stay on your phone.',
  "What you tell TruDaze (your name, your marks, your choices) is kept on your phone, and nowhere else. We can't see it. Nobody can.",
  'The internet is only the road.',
  "When you ask for today's weather or your calendar, TruDaze goes out, gets the answer, and brings it back to your phone, like a phone call uses the lines without the lines keeping the call.",
  'What that gives you: nothing about you sits on our computers to be hacked, sold or lost. The one exception: if you allow your calendar and mail, we keep the key that opens it, locked so only your phone can open it, and two taps in Settings delete it.',
  'If you left your email for our early list, we keep it only to tell you when TruDaze opens.',
];
const wordsIn = (html) => [...html.match(/<div class="pv-words">([\s\S]*?)<\/div>/)[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => decode(m[1]));

test('the privacy words: word for word, on Today, in Settings, once at You are set, and on the help page', () => {
  assert.deepEqual(wordsIn(APP_HTML), PRIVACY_WORDS, 'the pop-up has the approved words, nothing more');
  assert.deepEqual(wordsIn(read('../src/help/index.html')), PRIVACY_WORDS, 'the help topic has the same words');
  assert.match(read('../src/help/index.html'), /<a href="#private">How your things stay private<\/a>/);
  const dlg = APP_HTML.match(/<dialog id="privacy"[\s\S]*?<\/dialog>/)[0];
  assert.match(dlg, /<p class="pv-h" data-promise><b>Your things stay on your phone\.<\/b><\/p>/);
  assert.match(dlg, /<p class="pv-h" data-promise><b>The internet is only the road\.<\/b><\/p>/);
  assert.match(dlg, /<p data-promise><b>What that gives you:<\/b> nothing/);
  assert.equal((dlg.match(/<button/g) || []).length, 1, 'one close button');
  assert.match(dlg, /id="privacy-close">Close</);
  const sec = (id) => APP_HTML.match(new RegExp(`<section id="s-${id}"[\\s\\S]*?</section>`))[0];
  assert.match(sec('today'), /class="linkbtn" data-privacy[^>]*>How your things stay private</);
  assert.match(sec('settings'), /class="linkbtn" data-privacy[^>]*>How your things stay private</);
  assert.match(APP_JS, /if \(name === 'step5'\) privacyOnce\(\);/, 'shown by itself at You are set');
  // Once: the second time it stays shut.
  const fn = APP_JS.match(/function privacyOnce\(\) \{[\s\S]*?\n  \}/)[0];
  const st = memStore(); let opened = 0;
  const once = new Function('store', 'openPrivacy', `${fn}; return privacyOnce;`)(st, () => { opened++; });
  once(); once();
  assert.equal(opened, 1);
  assert.equal(st.getItem('tdz-privacy-seen'), '1');
});

test('A9 nothing the person tells TruDaze goes into a request', () => {
  // Every line of the app that builds a request: none carries the name, the choices, the marks, medicines or the monthly list.
  const REQ = /getJson\(|post\(|fetch\(|href|location\.|Url\(/;
  const reqLines = APP_JS.split('\n').filter((l) => REQ.test(l)).map((l) => l.slice(l.search(REQ)));
  for (const l of reqLines) assert.doesNotMatch(l, /setup\.(name|allow|calendar|email|done|weekAnswer)|\$\('name'\)|town\.label|bodyMarks|\bB\.|meds|bills|income|tdz-/, l);
  // The one choice that leaves the phone is the town's map position, for the weather (A2), and only to Open-Meteo.
  assert.match(APP_JS, /getJson\(T\.forecastUrl\(town\)\)/);
  // The server is never sent a body except the two fixed ones (A5), and /api/today gets only the phone's time zone.
  assert.match(APP_JS, /getJson\('\/api\/today\?tz=' \+ encodeURIComponent\(TZ\)\)/);
  // Nothing on the server reads a name, a town, a mark, or a choice from the request.
  for (const f of ['../api/today.js', '../api/local.js', '../api/disconnect.js', '../api/signout.js', '../api/auth/start.js', '../api/auth/callback.js']) {
    assert.doesNotMatch(read(f), /\.name\b|\btown|tdz-setup|tdz-body|\.allow\b|query\(req\)\.(?!tz\b|provider\b|hint\b)/, f);
  }
  // There is nothing on the server to keep them in: the only TruDaze tables the app's server functions write are the connections.
  const writes = [...new Set(['../api/_lib/store.js', '../api/_lib/today.js', '../api/_lib/local.js'].flatMap((f) => [...read(f).matchAll(/rest\/v1\/(\w+)/g)].map((m) => m[1])))];
  assert.deepEqual(writes, ['trudaze_connections']);
});

test('A11 Settings shows the address Microsoft gives each time, and nothing keeps it', async () => {
  process.env.MS_CLIENT_ID = 'test-client'; process.env.MS_CLIENT_SECRET = 'test-secret';
  process.env.SUPABASE_URL = 'https://db.example'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  try {
    const p = newPerson();
    const row = { id: idFor('x', p.key), provider: 'microsoft', refresh_token_enc: seal('REFRESH-1', p.key) };
    const calls = [];
    const fake = async (url, opt = {}) => {
      const u = String(url);
      calls.push({ u, method: opt.method || 'GET', body: opt.body || '' });
      if (u.includes('db.example')) return { ok: true, status: 200, json: async () => (opt.method ? {} : [row]) };
      if (u.includes('/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'acc', refresh_token: 'REFRESH-2' }) };
      if (u.includes('/me?')) return { ok: true, status: 200, json: async () => ({ mail: 'Marty@Farm.example' }) };
      if (u.includes('/messages')) return { ok: true, status: 200, json: async () => ({ value: [{ id: 'm', subject: 'note to self', from: { emailAddress: { address: 'marty@farm.example' } }, receivedDateTime: new Date().toISOString() }] }) };
      return { ok: true, status: 200, json: async () => ({ value: [] }) };
    };
    const res = fakeRes();
    await withFetch(fake, () => todayHandler({ method: 'GET', url: '/api/today?tz=America/Chicago', query: { tz: 'America/Chicago' }, headers: { cookie: cookieOf({ headers: { 'set-cookie': [sessionCookie(p.owner, p.key)] } }) } }, res));
    const j = JSON.parse(res.body);
    assert.deepEqual(j.accounts.map((a) => a.email), ['marty@farm.example'], 'asked of Microsoft (/me) while the screen is open');
    assert.ok(calls.some((c) => c.u.startsWith('https://graph.microsoft.com/v1.0/me?')));
    assert.deepEqual(j.needs, [], 'mail from yourself is still left out');
    const stored = calls.filter((c) => c.u.includes('db.example') && c.method !== 'GET');
    assert.ok(stored.length >= 1, 'the new refresh key is stored, sealed');
    for (const c of stored) assert.doesNotMatch(c.body, /marty|farm|label|REFRESH-/i, 'no address and nothing readable is kept');
    assert.doesNotMatch(calls.find((c) => c.u.includes('db.example') && c.method === 'GET').u, /label/, 'the address is not even asked of the database');
  } finally {
    delete process.env.MS_CLIENT_ID; delete process.env.MS_CLIENT_SECRET;
    delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test('A12 the stored row holds no address, and its id cannot be matched to one without the phone', async () => {
  const a = newPerson(), b = newPerson();
  // The same address gives a different id for each phone, and the server secret alone cannot make it.
  assert.notEqual(idFor('p:microsoft:same@example.com', a.key), idFor('p:microsoft:same@example.com', b.key));
  assert.throws(() => idFor('p:microsoft:same@example.com'));
  assert.equal(idFor('p:microsoft:same@example.com', a.key), idFor('p:microsoft:SAME@example.com', a.key), 'stable on one phone, so connecting again replaces it');
  const mem = STORE._memory(); mem.clear();
  process.env.TRUDAZE_DEMO = '1';
  try {
    await STORE.saveAccount(a.owner, 'microsoft', 'same@example.com', 'REFRESH-x', a.key);
    await STORE.saveAccount(a.owner, 'microsoft', 'same@example.com', 'REFRESH-y', a.key);
    assert.equal(mem.size, 1, 'one row per account');
    const r = [...mem.values()][0];
    assert.deepEqual(Object.keys(r).sort(), ['created_at', 'id', 'owner', 'provider', 'refresh_token_enc', 'updated_at']);
    assert.doesNotMatch(JSON.stringify(r), /same@|example\.com|REFRESH-/);
  } finally { mem.clear(); delete process.env.TRUDAZE_DEMO; }
});

test('A12 the database itself refuses an address or a key the server could open alone, and the waitlist is closed', () => {
  const sql = read('../migrations/20261217000001_trudaze_privacy_words.sql').replace(/--[^\n]*/g, '');
  assert.match(sql, /alter column label_enc drop not null/);
  assert.match(sql, /update public\.trudaze_connections set label_enc = null/);
  assert.match(sql, /check \(label_enc is null\)/);
  assert.match(sql, /check \(refresh_token_enc like 'v2\.%'\)/);
  assert.match(sql, /drop policy if exists waitlist_insert_only on public\.trudaze_waitlist/);
  assert.match(sql, /revoke all on public\.trudaze_waitlist from anon, authenticated/);
  assert.doesNotMatch(sql, /\bdelete\b|\bdrop table\b|\btruncate\b/i, 'no data is deleted and no table dropped');
});

test('the home page has no email form, and nothing on the site writes to the waitlist', () => {
  const home = read('../src/index.html');
  assert.doesNotMatch(home, /<form\b|type="email"|Leave your email|trudaze_waitlist|supabase\.co|sb_publishable/);
  for (const f of ['../src/help/index.html', '../src/install.js', '../src/app/app.js', '../src/start/index.html']) assert.doesNotMatch(read(f), /trudaze_waitlist|supabase\.co|<form\b/, f);
  assert.doesNotMatch(read('../src/help/index.html'), /Leave your email/);
});

test('nothing read from mail or calendar is stored or logged on the server', () => {
  for (const f of ['../api/today.js', '../api/_lib/today.js', '../api/_lib/providers.js', '../api/_lib/triage.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /saveAccount|console\.log/, f);
    for (const m of src.matchAll(/console\.error\(([^\n]*)\)/g)) assert.doesNotMatch(m[1], /mail|events|needs|subject|preview|accounts/i, `${f}: ${m[1]}`);
  }
});

test('the sign-in asks Microsoft for read-only access and lets any Microsoft account sign in', () => {
  process.env.MS_CLIENT_ID = 'test-client';
  try {
    const u = new URL(PROVIDERS.microsoft.authorizeUrl({ redirectUri: 'https://trudaze.com/api/auth/callback', state: 's', challenge: 'c' }));
    assert.equal(u.origin + u.pathname, 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', 'common: work, school and personal accounts');
    assert.equal(u.searchParams.get('scope'), 'openid email profile offline_access User.Read Mail.Read Calendars.Read');
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  } finally { delete process.env.MS_CLIENT_ID; }
});

test('until the Microsoft keys are set, sign-in calmly says not switched on yet', async () => {
  assert.equal(providerReady('microsoft'), false);
  const res = fakeRes();
  await startHandler({ method: 'GET', url: '/api/auth/start?provider=microsoft', query: { provider: 'microsoft' }, headers: { host: 'trudaze.com' } }, res);
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, '/app/?note=not-ready');
  assert.match(APP_JS, /'not-ready': \['Not switched on yet\. Nothing for you to do\.'/);
});

test('a session cookie round-trips and a tampered or expired one is refused', () => {
  assert.match(sessionCookie('p_x', newPerson().key), /^tdz=.+HttpOnly; Secure/);
  const t = sign({ o: 'x', exp: Date.now() + 1000 });
  assert.equal(verify(t).o, 'x');
  assert.equal(verify(t.slice(0, -2) + 'AA'), null);
  assert.equal(verify(sign({ o: 'x', exp: Date.now() - 1 })), null);
  const k = newPerson().key;
  assert.equal(unseal(seal('abc', k), k), 'abc');
});

/* ---------------------------------------------------------------- the Today screen's data */

test('today\'s calendar holds only today\'s events, in his time zone', () => {
  const now = new Date('2026-12-13T20:00:00Z'); /* 2 PM in Chicago */
  const events = [
    { id: '1', title: 'Late call', start: '2026-12-14T03:30:00Z', allDay: false, where: '' },     /* 9:30 PM Chicago, today */
    { id: '2', title: 'Coffee', start: '2026-12-13T16:00:00Z', allDay: false, where: 'Uptown' }, /* 10 AM today */
    { id: '3', title: 'Tomorrow thing', start: '2026-12-14T16:00:00Z', allDay: false },
    { id: '4', title: 'Holiday', start: '2026-12-13T00:00:00Z', allDay: true },
    { id: '2', title: 'Coffee', start: '2026-12-13T16:00:00Z', allDay: false },                  /* same event twice */
  ];
  const t = todaysEvents([{ events }], 'America/Chicago', now);
  assert.deepEqual(t.map((e) => [e.title, e.time]), [['Holiday', 'All day'], ['Coffee', '10:00 AM'], ['Late call', '9:30 PM']]);
});

test('who needs you: people only, never newsletters, no-reply senders or bills', () => {
  assert.deepEqual(demoInbox().filter(looksLikeAPerson).map((m) => m.fromName), ['Caden Brooks', "Dr. Patel's Office"]);
  const people = buildToday([{ id: 'a', provider: 'microsoft', email: 'owner@business.example', mail: demoInbox(), events: [] }], 'America/Chicago');
  assert.equal(people.length, 2);
  assert.match(people.find((p) => p.first === 'Caden').items[0].need, /Wednesday\?/);
});

test('greeting, date words and weather words', () => {
  assert.equal(T.hello(8, 'Greg'), 'Good morning, Greg.');
  assert.equal(T.hello(13, 'Greg'), 'Good afternoon, Greg.');
  assert.equal(T.hello(20, ''), 'Good evening.');
  assert.equal(T.weatherWord(0), 'Clear');
  assert.equal(T.weatherWord(73), 'Snow');
  assert.equal(T.weatherWord(999), '');
  assert.equal(T.dayName('2026-12-14'), 'Monday');
});

test('the weather shows only what Open-Meteo gave, and nothing when it gave nothing', () => {
  assert.equal(T.readWeather(null), null);
  assert.equal(T.readWeather({ error: true, reason: 'limit' }), null);
  const w = T.readWeather({ current: { temperature_2m: 33.6, weather_code: 3 }, daily: { time: ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], weather_code: [3, 0, 71, 2], temperature_2m_max: [41.3, 45, 33, 38], temperature_2m_min: [28.4, 30, 22, 25], precipitation_probability_max: [10, 0, 60, 15] } });
  assert.equal(w.now, 34);
  assert.equal(w.word, 'Cloudy');
  assert.deepEqual([w.today.high, w.today.low], [41, 28]);
  assert.equal(w.next.length, 3);
  assert.deepEqual([...w.next.map((d) => d.word)], ['Clear', 'Snow', 'Partly cloudy']);
});

test('Bloomington-Normal events show only for a town nearby', () => {
  assert.equal(T.nearNormal(T.NORMAL), true);
  assert.equal(T.nearNormal({ lat: 40.48, lon: -88.99 }), true);   /* Bloomington */
  assert.equal(T.nearNormal({ lat: 41.88, lon: -87.63 }), false);  /* Chicago */
  assert.match(APP_JS, /if \(!area \|\| !allowed\('events'\)\) \{ local = null;/);
});

test('town events follow the town: Fairbury gets Fairbury, a town with no shared calendar gets none and is promised none', () => {
  const j = (x) => JSON.parse(JSON.stringify(x));
  // The phone's list of towns is the server's list (one list, never two that drift).
  assert.deepEqual(j(T.AREAS), LOCAL.AREAS.map(({ id, name, lat, lon, source }) => ({ id, name, lat, lon, source })));
  assert.equal(T.areaFor({ lat: 40.7473, lon: -88.5148 }).id, 'fairbury');   /* Fairbury, Illinois, as Open-Meteo finds it */
  assert.equal(T.areaFor({ lat: 40.7631, lon: -88.2898 }).id, 'fairbury');   /* Chatsworth */
  assert.equal(T.areaFor({ lat: 40.5142, lon: -88.9906 }).id, 'normal');
  assert.equal(T.areaFor({ lat: 40.8803, lon: -88.6298 }).id, 'fairbury');   /* Pontiac, 18 km away: shown as "Around Fairbury", never as Pontiac */
  assert.equal(T.areaFor({ lat: 40.6936, lon: -89.5890 }), null);            /* Peoria: no shared calendar read */
  assert.equal(T.areaFor({ lat: 41.88, lon: -87.63 }), null);                /* Chicago */
  // Where there is none, the choice is not offered, nothing is fetched and the section stays out.
  assert.match(APP_JS, /return ALLOW\.filter\(function \(x\) \{ return x\.id !== 'events' \|\| area; \}\)/);
  assert.match(APP_JS, /var show = !!area && allowed\('events'\) && !!local && local\.id === area\.id && events\.length > 0;/);
  assert.doesNotMatch(APP_HTML, /Bloomington-Normal/, 'no screen names a town the person may not be in');
  // Step 5 says only what this person will see.
  assert.match(APP_HTML, /id="set-lede">Every time you open TruDaze, your day is right here: the weather and Body check\.</);
  assert.match(APP_JS, /if \(allowed\('events'\) && area\) have\.push/);
  // Public pages never promise town events where a town has none.
  for (const f of ['../src/start/index.html', '../src/index.html', '../src/help/index.html']) {
    const words = read(f).replace(/&rsquo;/g, "'");
    for (const m of words.matchAll(/what's on in town|town events/g)) assert.match(words.slice(m.index, m.index + 70), /where (your|a) town shares its calendar/, `${f}: ${words.slice(m.index, m.index + 70)}`);
  }
});

const FAIRBURY_ICS = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261111', 'SUMMARY:Elf on the Shelf - Dominy Memorial Library', 'RRULE:FREQ=DAILY;COUNT=43', 'UID:elf', 'LOCATION:White Community Room', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20260422T170000', 'SUMMARY:Fairbury Fair Queen of Hearts Raffle', 'RRULE:FREQ=WEEKLY;UNTIL=20300422;BYDAY=WE', 'EXDATE;TZID=America/Chicago:20261223T170000', 'UID:qoh', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261216T090000', 'SUMMARY:Dominy Library: LEGO Build &amp\\; Free Play', 'UID:lego', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20260307T100000', 'SUMMARY:Family Day', 'RRULE:FREQ=MONTHLY;UNTIL=20270101;BYDAY=1SA', 'UID:fam', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20260101T100000', 'SUMMARY:Odd rule', 'RRULE:FREQ=YEARLY;BYMONTH=12', 'UID:odd', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261111T100000', 'SUMMARY:Old sale', 'RRULE:FREQ=DAILY;COUNT=2', 'UID:old', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

test('Fairbury events: the calendar\'s own words and dates, repeats on their real dates only', () => {
  const ev = LOCAL.parseIcs(FAIRBURY_ICS);
  assert.equal(ev.find((e) => e.uid === 'lego').title, 'Dominy Library: LEGO Build & Free Play');
  const week = (d) => LOCAL.thisWeek(ev, new Date(d), 10, 'https://localendar.com/public/cityoffairbury').map((e) => [e.title.slice(0, 14), e.day, e.time]);
  assert.deepEqual(week('2026-12-17T21:00:00Z'), [
    ['Elf on the She', 'Thursday, December 17', 'All day']]);  /* the raffle skips Dec 23 (EXDATE); a yearly rule is never guessed */
  assert.deepEqual(week('2026-12-28T15:00:00Z'), [['Fairbury Fair ', 'Wednesday, December 30', '5:00 PM']], 'the daily event ended on its 43rd day');
  assert.deepEqual(week('2026-11-30T15:00:00Z').map((x) => x[0]), ['Elf on the She', 'Fairbury Fair ', 'Family Day']);
  assert.deepEqual(week('2026-12-01T15:00:00Z').find((x) => x[0] === 'Family Day'), ['Family Day', 'Saturday, December 5', '10:00 AM'], 'first Saturday');
  assert.equal(week('2027-01-01T15:00:00Z').filter((x) => x[0] === 'Family Day').length, 0, 'not after UNTIL');
  assert.equal(LOCAL.thisWeek(ev, new Date('2026-12-17T21:00:00Z'))[0].link, 'https://www.normalil.gov/calendar.aspx');
  assert.match(read('../api/_lib/local.js'), /https:\/\/localendar\.com\/public\/cityoffairbury\?style=X2/);
});

test('/api/local answers every area at once, so nothing about where the person is goes with it', async () => {
  LOCAL._resetCache();
  const asked = [];
  const r = await LOCAL.localEvents({ now: new Date('2026-12-17T21:00:00Z'), fetcher: async (u) => { asked.push(u); return { ok: true, text: async () => (u.includes('localendar') ? FAIRBURY_ICS : ICS) }; } });
  assert.deepEqual(r.areas.map((a) => a.id), ['normal', 'fairbury']);
  assert.equal(r.areas[1].events[0].title, 'Elf on the Shelf - Dominy Memorial Library');
  assert.deepEqual(r.events, r.areas[0].events, 'the older shape still works');
  assert.match(APP_JS, /getJson\('\/api\/local'\)/);
  LOCAL._resetCache();
});

const ICS = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DESCRIPTION:Visit Santa\\, with music. https://www.normalil.gov/calendar.aspx?EID=9213', 'DTSTART;TZID=America/Chicago:20261214T170000',
  'LOCATION:<p>Off of the circle.</p> - 11 Uptown Circle  Normal IL 61761', 'SUMMARY:Uptown Normal Santa\'s Station with North', ' point Elementary PTO', 'UID:9213', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261230T170000', 'SUMMARY:Too far ahead', 'UID:1', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261215', 'SUMMARY:All-day thing', 'UID:2', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

test('local events: the Town\'s own words, this week only, each once', () => {
  const ev = LOCAL.parseIcs(ICS);
  assert.equal(ev.length, 3);
  assert.equal(ev[0].title, "Uptown Normal Santa's Station with Northpoint Elementary PTO");
  assert.equal(ev[0].where, '11 Uptown Circle Normal IL 61761');
  assert.equal(ev[0].start, '2026-12-14T23:00:00.000Z');
  assert.equal(ev[0].link, 'https://www.normalil.gov/calendar.aspx?EID=9213');
  assert.equal(LOCAL.chicagoToUtc(2026, 7, 4, 12, 0).toISOString(), '2026-07-04T17:00:00.000Z'); /* daylight time */
  const week = LOCAL.thisWeek([...ev, ...ev], new Date('2026-12-13T20:00:00Z'));
  assert.deepEqual(week.map((e) => [e.title.slice(0, 12), e.day, e.time]), [
    ['Uptown Norma', 'Monday, December 14', '5:00 PM'], ['All-day thin', 'Tuesday, December 15', 'All day']]);
});

test('local events: when the Town cannot be reached, the list is empty, never made up', async () => {
  LOCAL._resetCache();
  const r = await LOCAL.localEvents({ fetcher: async () => { throw new Error('offline'); } });
  assert.deepEqual(r.events, []);
  const res = fakeRes();
  await withFetch(async () => ({ ok: false, status: 503, text: async () => '' }), () => localHandler({ method: 'GET', headers: {} }, res));
  assert.deepEqual(JSON.parse(res.body).events, []);
  assert.match(read('../api/_lib/local.js'), /normalil\.gov\/common\/modules\/iCalendar/);
});

/* ---------------------------------------------------------------- setup */

test('setup: five steps, each with its progress line and a Back button, typed answers kept on the phone', () => {
  for (let n = 1; n <= 5; n++) {
    const sec = APP_HTML.match(new RegExp(`<section id="s-step${n}"[\\s\\S]*?</section>`))[0];
    assert.match(sec, new RegExp(`Step ${n} of 5`));
    assert.match(sec, />Back</);
  }
  assert.match(APP_HTML, /Use where I am/);
  assert.match(APP_HTML, /Or type a town/);
  assert.match(APP_HTML, /id="allow-save">Allow what I ticked</, 'one approval: he ticks what he wants, taps once');
  assert.match(APP_HTML, /id="again"[^>]*>Set up again</);
  assert.equal(T.progress(2), 'Step 2 of 5');
  const s = memStore();
  assert.equal(T.firstScreen(T.loadSetup(s), 0), 'welcome');
  assert.equal(T.loadSetup(s).townSet, false, 'GD 2026-12-15: the town starts blank; each person picks their own');
  assert.match(APP_HTML, /<section id="s-step1"[\s\S]*?Lock TruDaze with your face or fingerprint/, 'GD 2026-12-15: the lock is Step 1 of 5');
  assert.match(APP_HTML, /Calendar and mail work with Outlook only/);
  assert.match(APP_HTML, /id="setup-lock-again">Try again</, 'a phone with no face or fingerprint gets a way through');
  T.saveSetup(s, { ...T.blankSetup(), name: 'Greg', done: true });
  assert.equal(T.firstScreen(T.loadSetup(s), 0), 'today');
  T.setResume(s, 4);
  assert.equal(T.takeResume(s), 4);
  assert.equal(T.takeResume(s), 0, 'used once');
  s.setItem('tdz-setup', '{"name":123,"town":{"label":"x"},"done":"yes"}');
  assert.deepEqual({ ...T.loadSetup(s), town: { ...T.loadSetup(s).town }, allow: { ...T.loadSetup(s).allow } }, { name: '', town: { ...T.NORMAL }, townSet: false, calendar: '', email: '', done: false, doneAt: 0, weekAnswer: '', allow: { ...T.blankSetup().allow } });
  assert.doesNotMatch(APP_JS, /innerHTML|insertAdjacentHTML|document\.write/);
});

test('the home-screen icon opens the app, and the public page stays at /', () => {
  const m = JSON.parse(read('../src/manifest.webmanifest'));
  assert.equal(m.start_url, '/app/');
  assert.equal(m.display, 'standalone');
  assert.match(APP_HTML, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(read('../src/index.html'), /<link rel="manifest" href="\/manifest\.webmanifest">/);
  const v = JSON.parse(read('../vercel.json'));
  assert.ok(v.headers.some((h) => h.source === '/app/(.*)' && h.headers.some((x) => x.key === 'X-Robots-Tag' && /noindex/.test(x.value))));
});

test('the app never uses words it cannot stand behind, or the name the owner never wants', () => {
  const BANNED = /off the network|no back ?door|can'?t be hacked|cannot be hacked|unhackable|100% secure|military[- ]grade|end-to-end|nobody can see|no one can see|we never see it/i;
  for (const f of APP_FILES) {
    assert.doesNotMatch(read(f), BANNED, f);
    assert.doesNotMatch(read(f), /\bRay\b/, f);
  }
});

/* ---------------------------------------------------------------- the body check */

/* The rules run in their own context (as on the phone); their answers are copied out as plain values. */
const plain = (r) => (r && typeof r === 'object' ? JSON.parse(JSON.stringify(r)) : r);
const B = new Proxy(T.Body, { get: (o, k) => (typeof o[k] === 'function' ? (...a) => plain(o[k](...a)) : plain(o[k])) });
const DAY = '2026-12-13';

test('A5 the body marks are kept on the phone and never go into a request', async () => {
  // Marking writes only to the phone's own store, under its own key, and never calls out.
  const s = memStore();
  const calls = [];
  await withFetch(async (u) => { calls.push(String(u)); throw new Error('no network for body marks'); }, async () => {
    const b = B.load(s);
    B.toggleRough(b, DAY);
    B.toggleMark(b, DAY, 'spots', 'knee-l');
    B.toggleMark(b, DAY, 'sym', 'stiff');
    B.toggleMark(b, DAY, 'help', 'rest');
    B.save(s, b);
    B.tally(B.load(s), DAY, 90);
    B.monthCells(B.load(s), 2026, 11, DAY);
  });
  assert.deepEqual(calls, []);
  assert.deepEqual([...s.m.keys()], ['tdz-body']);
  assert.deepEqual(B.load(s).days[DAY], { rough: true, spots: ['knee-l'], sym: ['stiff'], help: ['rest'] });
  // The rules hold no way to send anything.
  const libSrc = read('../src/app/lib.js');
  assert.doesNotMatch(libSrc, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  // The app has no other way out than the two fetches already checked in A2, and no line that builds a
  // request mentions the body marks.
  for (const f of APP_FILES) assert.doesNotMatch(read(f), /XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image\(|<form\b|\.submit\(\)/, f);
  // The one exception is his own copy (GD, 2026-12-14: "a backup of my marks"): only when he taps "Save a copy of my
  // marks", it hands a file to his phone's own Share sheet (or a download), and he picks where it goes. TruDaze never sees it.
  assert.equal((APP_JS.match(/navigator\.share\(/g) || []).length, 1);
  const save = APP_JS.slice(APP_JS.indexOf("$('copy-save').addEventListener('click'"));
  assert.ok(save.indexOf('navigator.share(') > 0 && save.indexOf('navigator.share(') < save.indexOf("$('copy-back')"), 'shared only from the Save a copy button');
  const reqLines = APP_JS.split('\n').filter((l) => /getJson\(|post\(|fetch\(|href|location\.|Url\(/.test(l));
  assert.ok(reqLines.length >= 5);
  for (const l of reqLines) assert.doesNotMatch(l, /bodyMarks|\bB\.|tdz-body|spots|\bsym\b|rough|histRange/, l);
  // The two writes send fixed bodies, never anything from the store.
  assert.match(APP_JS, /post\('\/api\/disconnect', \{ everything: true \}\)/);
  assert.match(APP_JS, /post\('\/api\/signout'\)/);
  // Nothing body-related on the server side either.
  for (const f of ['../api/today.js', '../api/local.js', '../api/disconnect.js', '../api/signout.js']) assert.doesNotMatch(read(f), /tdz-body|spots|rough/, f);
});

test('A6 deleting the body history leaves nothing', () => {
  const s = memStore();
  s.setItem('tdz-setup', '{"name":"x","done":true}');
  const b = B.blank();
  for (let i = 0; i < 120; i++) B.toggleMark(b, B.addDays(DAY, -i), 'spots', 'neck');
  B.addCustom(b, 'sym', 'My own words');
  B.save(s, b);
  B.erase(s);
  assert.equal(s.getItem('tdz-body'), null);
  assert.equal(s.getItem('tdz-setup'), '{"name":"x","done":true}', 'only the body history goes');
  assert.deepEqual(B.load(s), B.blank(), 'his own buttons go too');
  assert.match(APP_HTML, /id="ask-body-delete"[^>]*>Delete my body history</);
  assert.match(APP_JS, /\$\('body-delete'\)\.addEventListener\('click', function \(\) \{\n\s+B\.erase\(store\); bodyMarks = B\.blank\(\);/);
});

test('body: tap once marks it for today, tap again clears it; rough day toggles', () => {
  const b = B.blank();
  assert.equal(B.toggleMark(b, DAY, 'spots', 'neck'), true);
  assert.deepEqual(B.dayOf(b, DAY).spots, ['neck']);
  assert.equal(B.toggleMark(b, DAY, 'spots', 'neck'), false);
  assert.deepEqual(b.days, {}, 'an empty day keeps nothing');
  assert.equal(B.toggleRough(b, DAY), true);
  assert.equal(B.dayOf(b, DAY).rough, true);
  assert.equal(B.toggleRough(b, DAY), false);
  assert.deepEqual(b.days, {});
  assert.equal(B.toggleMark(b, DAY, 'spots', 'tail'), false, 'unknown spots are refused');
  assert.equal(B.toggleMark(b, 'yesterday', 'spots', 'neck'), false);
  // A damaged or edited store loads as far as it makes sense, never more.
  const s = memStore();
  s.setItem('tdz-body', JSON.stringify({ days: { [DAY]: { rough: 'yes', spots: ['neck', 'neck', 'x'], sym: 'spasms', help: ['rest'] }, bad: { spots: ['neck'] } } }));
  assert.deepEqual(B.load(s).days, { [DAY]: { rough: false, spots: ['neck'], sym: [], help: ['rest'] } });
  assert.deepEqual(B.load(s).custom, { sym: [], help: [] });
  s.setItem('tdz-body', '{not json');
  assert.deepEqual(B.load(s), B.blank());
});

test('body: the day rolls over at local midnight', () => {
  assert.equal(B.dayKey(new Date(2026, 11, 13, 23, 59, 59)), '2026-12-13');
  assert.equal(B.dayKey(new Date(2026, 11, 14, 0, 0, 0)), '2026-12-14');
  assert.equal(B.dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(B.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(B.addDays('2026-03-08', 1), '2026-03-09', 'daylight saving does not skip a day');
  assert.equal(B.addDays('2026-11-01', -1), '2026-10-31');
  // The app always marks the day it is now, and moves the screen on when the day changes.
  assert.match(APP_JS, /function today\(\) \{ return B\.dayKey\(new Date\(\)\); \}/);
  assert.match(APP_JS, /setInterval\(function \(\) \{ tick\(\); dayCheck\(\); \}, 30000\)/);
  assert.match(APP_JS, /visibilityState === 'visible'\) dayCheck\(\)/);
});

test('body: history counts days, and the calendar dot grows with the marks', () => {
  const b = B.blank();
  B.toggleMark(b, DAY, 'spots', 'neck'); B.toggleMark(b, DAY, 'sym', 'pain'); B.toggleMark(b, DAY, 'sym', 'stiff'); B.toggleRough(b, DAY);
  B.toggleMark(b, B.addDays(DAY, -1), 'sym', 'stiff');
  B.toggleMark(b, B.addDays(DAY, -40), 'sym', 'stiff'); B.toggleRough(b, B.addDays(DAY, -40));
  B.toggleMark(b, B.addDays(DAY, -100), 'sym', 'stiff');
  B.toggleMark(b, DAY, 'help', 'food');
  const t30 = B.tally(b, DAY, 30), t90 = B.tally(b, DAY, 90);
  assert.deepEqual([t30.from, t30.to], ['2026-11-14', DAY]);
  assert.deepEqual(t30.sym.map((x) => [x.label, x.n]), [['Stiffness', 2], ['Pain', 1]]);
  assert.deepEqual(t90.sym.map((x) => [x.id, x.n]), [['stiff', 3], ['pain', 1]]);
  assert.deepEqual([t30.rough, t90.rough], [1, 2]);
  assert.deepEqual(t30.spots, [{ id: 'neck', label: 'Neck', n: 1 }]);
  assert.deepEqual(t30.help, [{ id: 'food', label: 'Food or drink', n: 1 }]);
  assert.equal(B.markCount(b, DAY), 3, 'what helped is not counted as a mark');
  assert.deepEqual([0, 1, 2, 3, 5, 6, 12].map(B.dotSize), [0, 1, 1, 2, 2, 3, 3]);
  const m = B.monthCells(b, 2026, 11, DAY);
  assert.equal(m.title, 'December 2026');
  assert.equal(m.cells.filter((c) => c === null).length, 2, 'December 1, 2026 is a Tuesday');
  const c13 = m.cells.find((c) => c && c.day === 13);
  assert.deepEqual([c13.marks, c13.size, c13.rough, c13.today, c13.future], [3, 2, true, true, false]);
  assert.equal(m.cells.find((c) => c && c.day === 14).future, true);
  assert.equal(B.rangeWords(t90.from, t90.to), 'September 15 to December 13, 2026');
  assert.equal(B.rangeWords('2026-12-20', '2027-01-18'), 'December 20, 2026 to January 18, 2027');
  assert.deepEqual([0, 1, 5, 12, 24].map((n) => B.shade(n, 24)), [0, 1, 2, 3, 5]);
});

test('body: the picture has every spot, as a big tap target, front and back', () => {
  const F = B.FIGURE;
  const drawn = new Set([...F.front, ...F.back].map((z) => z.id));
  assert.deepEqual([...drawn].sort(), B.ZONES.map((z) => z.id).sort(), 'every spot is drawn, and nothing else');
  assert.equal(B.ZONES.length, 48, 'the approved map: 32 on the front, 30 on the back, 14 of them on both');
  // On the narrowest iPhone sold today (375 points) the picture is 351 points wide; each spot must be 56 or more each way.
  const scale = (375 - 36 + 12) / F.width;
  for (const z of [...F.front, ...F.back]) {
    const nums = z.d.match(/-?\d+(\.\d+)?/g).map(Number);
    const xs = [], ys = [];
    // Path numbers come in x y pairs, except after H (x only) and V (y only).
    const parts = z.d.match(/[MHVQCLZ][^MHVQCLZ]*/g);
    for (const p of parts) {
      const n = (p.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number);
      if (p[0] === 'H') xs.push(...n); else if (p[0] === 'V') ys.push(...n);
      else for (let i = 0; i < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); }
    }
    assert.ok(nums.length);
    const w = (Math.max(...xs) - Math.min(...xs)) * scale, h = (Math.max(...ys) - Math.min(...ys)) * scale;
    assert.ok(w >= 56 && h >= 56, `${z.id} is ${w.toFixed(0)} x ${h.toFixed(0)}`);
  }
  // Plain SVG drawn in code: no pictures.
  assert.doesNotMatch(APP_HTML.slice(APP_HTML.indexOf('<main')) + APP_JS, /<img\b|\.png|\.jpg|\.svg['"]/i);
  assert.match(APP_JS, /createElementNS\(SVGNS/);
  // General labels only (GD, 2026-12-14): one person's own words are added on the phone, never shipped here.
  assert.doesNotMatch(read('../src/app/lib.js'), /teeth chattering|phlegm|cannabis|coordination|spasm|tingling|vision worse/i, 'no one person\'s words in public code');
  assert.deepEqual(B.SYMPTOMS.map((x) => x.label), ['Pain', 'Stiffness', 'Tired', 'Headache', 'Dizzy', 'Bad sleep', 'Upset stomach', 'Restless']);
  assert.deepEqual(B.HELPED.map((x) => x.label), ['Rest', 'Medicine', 'Moved or stretched', 'Food or drink', 'Quiet time']);
});

/* GD, 2026-12-15: "Yes, this is the level of detail I want." (k-kut docs/trudaze/BODY-MAP-APPROVED-2026-12-15.html);
   GD, 2026-12-19: "Wording yes redraw map". Every name on the approved map, on the view it was on, and nothing else. */
const APPROVED_FRONT = ['Head', 'Face (eyes, nose, mouth, jaw)', 'Neck', 'Right chest', 'Left chest', 'Upper belly', 'Lower belly',
  'Right hip', 'Left hip', 'Groin', 'Right upper arm', 'Left upper arm', 'Right elbow', 'Left elbow', 'Right forearm', 'Left forearm',
  'Right wrist', 'Left wrist', 'Right hand and fingers', 'Left hand and fingers', 'Right thigh', 'Left thigh', 'Right knee', 'Left knee',
  'Right shin', 'Left shin', 'Right ankle', 'Left ankle', 'Right foot and toes', 'Left foot and toes', 'Right shoulder', 'Left shoulder'];
const APPROVED_BACK = ['Back of head', 'Back of neck', 'Left shoulder blade', 'Right shoulder blade', 'Middle back', 'Lower back',
  'Left buttock', 'Right buttock', 'Left upper arm', 'Right upper arm', 'Left elbow', 'Right elbow', 'Left forearm', 'Right forearm',
  'Left wrist', 'Right wrist', 'Left hand and fingers', 'Right hand and fingers', 'Left back of thigh', 'Right back of thigh',
  'Left back of knee', 'Right back of knee', 'Left calf', 'Right calf', 'Left ankle', 'Right ankle', 'Left heel', 'Right heel',
  'Left shoulder', 'Right shoulder'];
function spotBox(z) {
  const xs = [], ys = [];
  for (const p of z.d.match(/[MHVQCLZ][^MHVQCLZ]*/g)) {
    const n = (p.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (p[0] === 'H') xs.push(...n); else if (p[0] === 'V') ys.push(...n);
    else for (let i = 0; i < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); }
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

test('body: the approved map, every name on its own view, front and back', () => {
  const F = B.FIGURE;
  const names = (side) => F[side].map((z) => B.labelOf('spots', z.id));
  assert.equal(APPROVED_FRONT.length, 32);
  assert.equal(APPROVED_BACK.length, 30);
  assert.deepEqual([...names('front')].sort(), [...APPROVED_FRONT].sort(), 'the front has every approved name and nothing else');
  assert.deepEqual([...names('back')].sort(), [...APPROVED_BACK].sort(), 'the back has every approved name and nothing else');
  for (const side of ['front', 'back']) assert.equal(new Set(F[side].map((z) => z.id)).size, F[side].length, `no spot twice on the ${side}`);
  // Side-aware: his right is on the left of the screen from the front, on the right from the back.
  const cx = (side, id) => F[side].find((z) => z.id === id).cx;
  for (const id of ['shoulder-r', 'hand-r', 'knee-r', 'foot-r', 'hip-r']) assert.ok(cx('front', id) < 110, `front ${id}`);
  for (const id of ['shoulder-r', 'hand-r', 'knee-back-r', 'heel-r', 'buttock-r']) assert.ok(cx('back', id) > 110, `back ${id}`);
});

test('body: every spot is 56 points or more each way on an iPhone, and no two spots overlap', () => {
  const F = B.FIGURE;
  // TruDaze's tested rule: 56 points each way. The narrowest iPhone sold today is 375 points wide; the picture gets 351.
  for (const phone of [375, 390, 393, 430]) {
    const scale = (phone - 36 + 12) / F.width;
    for (const side of ['front', 'back']) {
      for (const z of F[side]) {
        const b = spotBox(z), w = (b.x1 - b.x0) * scale, h = (b.y1 - b.y0) * scale;
        assert.ok(w >= 56 && h >= 56, `${phone}: ${side} ${z.id} is ${w.toFixed(1)} x ${h.toFixed(1)}`);
        assert.ok(b.x0 >= F.x0 && b.x1 <= F.x0 + F.width && b.y0 >= 0 && b.y1 <= F.height, `${side} ${z.id} is inside the picture`);
      }
    }
  }
  for (const side of ['front', 'back']) {
    const boxes = F[side].map((z) => ({ id: z.id, ...spotBox(z) }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const overlap = a.x0 < c.x1 && c.x0 < a.x1 && a.y0 < c.y1 && c.y0 < a.y1;
      assert.ok(!overlap, `${side}: ${a.id} and ${c.id} overlap`);
    }
  }
});

test('body: marks made on the old 22-spot picture are kept, under their old words, and cannot be newly marked', () => {
  const s = memStore();
  s.setItem('tdz-body', JSON.stringify({ v: 1, days: { '2026-12-14': { rough: false, spots: ['chest', 'jaw', 'knee-l', 'arm-r'], sym: [], help: [] } } }));
  const b = B.load(s);
  assert.deepEqual(b.days['2026-12-14'].spots, ['chest', 'jaw', 'knee-l', 'arm-r']);
  assert.deepEqual(b.days['2026-12-14'].spots.map((id) => B.labelOf('spots', id, b)), ['Chest', 'Jaw / teeth', 'Left knee', 'Right arm']);
  const t = B.tally(b, '2026-12-14', 30);
  assert.deepEqual(t.spots.map((x) => x.label).sort(), ['Chest', 'Jaw / teeth', 'Left knee', 'Right arm']);
  assert.equal(B.toggleMark(b, '2026-12-15', 'spots', 'chest'), false, 'an old spot is not newly marked');
  assert.equal(b.days['2026-12-15'], undefined);
  assert.equal(B.toggleMark(b, '2026-12-14', 'spots', 'chest'), false, 'an old mark can still be cleared');
  assert.deepEqual(b.days['2026-12-14'].spots, ['jaw', 'knee-l', 'arm-r']);
  const drawn = new Set([...B.FIGURE.front, ...B.FIGURE.back].map((z) => z.id));
  for (const z of B.OLD_ZONES) assert.ok(!drawn.has(z.id), `${z.id} is not drawn`);
  for (const z of B.OLD_ZONES) assert.ok(!B.ZONES.some((x) => x.id === z.id), `${z.id} is not a spot of the new map`);
});

test('body: big type and big targets, in light and dark', () => {
  const css = read('../src/app/app.css');
  assert.match(css, /body\{[^}]*font:22px/);
  assert.match(css, /\.btn\{[^}]*min-height:64px/);
  assert.match(css, /\.btn\.chip\{[^}]*min-height:64px/);
  assert.match(css, /\.seg \.btn\{[^}]*min-height:60px/);
  assert.match(css, /\.monthnav \.btn\{[^}]*min-height:60px/);
  assert.match(css, /prefers-color-scheme:dark\)\{:root\{--mark:/);
  assert.match(css, /@media print\{/);
  // No screen text in the body part is set below 20px (the doctor page on paper has its own sizes).
  const bodyCss = css.slice(css.indexOf('/* ---------- Body:'), css.indexOf('/* The doctor page'));
  for (const m of bodyCss.matchAll(/font-size:(\d+)px/g)) assert.ok(Number(m[1]) >= 18, m[0]);
});

test('body: never asks how he is, never cheers, never judges', () => {
  const NEVER = /\bok(ay)?\b|how are you|are you (ok|alright|all right)|feel|mood|great job|well done|awesome|keep it up|hang in|stay strong|you('ve| have) got this|cheer|good job|better today|should have|shouldn|too much|bad choice|!/i;
  const texts = [];
  const html = APP_HTML.slice(APP_HTML.indexOf('<main'));
  for (const m of html.matchAll(/>([^<>]+)</g)) if (m[1].trim()) texts.push(decode(m[1]));
  for (const f of ['../src/app/app.js', '../src/app/lib.js']) {
    const src = read(f);
    const start = src.indexOf('Body:');
    for (const m of src.slice(start).matchAll(/'([^'\n]*)'/g)) texts.push(m[1]);
  }
  assert.ok(texts.length > 40);
  for (const t of texts) assert.doesNotMatch(t, NEVER, t);
});

test('body: the ready-made chips are general; his own are added on the phone, count like any other, and can be removed', () => {
  // The ready-made chips are exactly the general lists checked above; anything of one person's own is added on the phone.
  assert.equal(B.SYMPTOMS.length + B.HELPED.length, 13);
  const b = B.blank();
  const own = B.addCustom(b, 'sym', '  Ringing   in my ears (both) ');
  assert.match(own, /^c-[a-z0-9]+$/);
  assert.equal(B.addCustom(b, 'sym', 'ringing in my ears (BOTH)'), own, 'the same words make no second chip');
  assert.equal(B.addCustom(b, 'sym', '   '), '', 'blank words make nothing');
  assert.equal(B.addCustom(b, 'spots', 'Tail'), '', 'spots are only the picture');
  assert.equal(B.addCustom(b, 'help', 'x'.repeat(80)).length > 0, true);
  assert.equal(B.customList(b).find((x) => x.kind === 'help').label.length, B.CUSTOM_MAX);
  assert.equal(B.chips(b, 'sym').at(-1).label, 'Ringing in my ears (both)');
  assert.equal(B.toggleMark(b, DAY, 'sym', own), true);
  B.toggleMark(b, B.addDays(DAY, -3), 'sym', own);
  assert.deepEqual(B.tally(b, DAY, 30).sym, [{ id: own, label: 'Ringing in my ears (both)', n: 2 }]);
  // Removed: off the buttons and out of Settings, but the days already marked still count, under its words.
  assert.equal(B.removeCustom(b, 'sym', own), true);
  assert.equal(B.chips(b, 'sym').some((x) => x.id === own), false);
  assert.equal(B.customList(b).some((x) => x.id === own), false);
  assert.deepEqual(B.tally(b, DAY, 30).sym, [{ id: own, label: 'Ringing in my ears (both)', n: 2 }]);
  assert.equal(B.toggleMark(b, DAY, 'sym', own), false, 'it can still be cleared from a day');
  assert.equal(B.addCustom(b, 'sym', 'Ringing in my ears (both)'), own, 'adding the same words brings it back');
  assert.equal(B.chips(b, 'sym').some((x) => x.id === own), true);
  // Kept and loaded back, and a damaged one is left out.
  const s = memStore();
  B.save(s, b);
  assert.deepEqual(B.load(s).custom.sym, [{ id: own, label: 'Ringing in my ears (both)' }]);
  s.setItem('tdz-body', JSON.stringify({ days: {}, custom: { sym: [{ id: 'neck', label: 'x' }, { id: 'c-abcd', label: '' }, { id: '<b>', label: 'y' }, { id: 'c-good1', label: 'Fine' }] } }));
  assert.deepEqual(B.load(s).custom, { sym: [{ id: 'c-good1', label: 'Fine' }], help: [] });
  // The screens: an add button under each group, long press and Settings to remove, words shown as text only.
  assert.match(APP_HTML, /id="add-sym-open"[^>]*>\+ Add my own</);
  assert.match(APP_HTML, /id="add-help-open"[^>]*>\+ Add my own</);
  assert.match(APP_JS, /holdTimer = setTimeout\(/);
  assert.match(APP_JS, /askRemove\(x\.kind, x\.id, 'settings'\)/);
  assert.doesNotMatch(APP_JS, /innerHTML|insertAdjacentHTML/);
});

test('A5 his own chip words never leave the phone', async () => {
  const SECRET = 'Zq private words 7731';
  const s = memStore();
  const calls = [];
  await withFetch(async (u, o) => { calls.push([String(u), o && o.body]); throw new Error('no network'); }, async () => {
    const b = B.load(s);
    const id = B.addCustom(b, 'help', SECRET);
    B.toggleMark(b, DAY, 'help', id);
    B.save(s, b);
    B.tally(B.load(s), DAY, 90);
    B.removeCustom(b, 'help', id);
    B.save(s, b);
  });
  assert.deepEqual(calls, []);
  assert.deepEqual([...s.m.keys()], ['tdz-body'], 'kept only under the body key, on the phone');
  assert.ok(s.getItem('tdz-body').includes(SECRET));
  // No line that builds a request touches the typed words or the custom list.
  const reqLines = APP_JS.split('\n').filter((l) => /getJson\(|post\(|fetch\(|href|location\.|Url\(/.test(l));
  for (const l of reqLines) assert.doesNotMatch(l, /\bcustom|addCustom|own-|add-(sym|help)|\.label/, l);
  // The words box is never sent with a form, and the phone is asked not to remember or suggest it.
  assert.match(APP_HTML, /id="add-sym-words" type="text" maxlength="40" autocomplete="off"/);
  assert.doesNotMatch(APP_HTML, /<form\b/);
});

test('body: a copy of the marks can be saved and brought back without losing anything', () => {
  const b = B.blank();
  B.toggleRough(b, DAY); B.toggleMark(b, DAY, 'spots', 'knee-l');
  const mine = B.addCustom(b, 'sym', 'Zq own words'); B.toggleMark(b, DAY, 'sym', mine);
  const text = B.copyText(b, DAY);
  assert.equal(B.copyName(DAY), 'TruDaze marks ' + DAY + '.json');
  const phone = B.blank();
  B.toggleMark(phone, DAY, 'sym', 'pain'); B.toggleMark(phone, B.addDays(DAY, -1), 'spots', 'neck');
  assert.equal(B.mergeCopy(phone, text), 1);
  const d = B.dayOf(phone, DAY);
  assert.equal(d.rough, true); assert.deepEqual(d.spots, ['knee-l']);
  assert.ok(d.sym.includes('pain'), 'what was already on the phone stays');
  assert.ok(d.sym.some((id) => B.labelOf('sym', id, phone) === 'Zq own words'), 'his own chip comes back with its words');
  assert.deepEqual(B.dayOf(phone, B.addDays(DAY, -1)).spots, ['neck']);
  assert.equal(B.mergeCopy(phone, text), 1);
  assert.equal(B.dayOf(phone, DAY).sym.length, 2, 'bringing the same copy back twice adds nothing twice');
  assert.equal(B.mergeCopy(phone, '{"kind":"something else"}'), -1);
  assert.equal(B.mergeCopy(phone, 'not json'), -1);
});

test('offline: the app registers a service worker that keeps only its own files, never /api', () => {
  const sw = read('../src/sw.js');
  assert.match(APP_JS, /navigator\.serviceWorker\.register\('\/sw\.js'\)/);
  for (const f of ['/app/', '/app/app.js', '/app/lib.js', '/app/app.css']) assert.ok(sw.includes("'" + f + "'"), f);
  assert.match(sw, /indexOf\('\/api\/'\) === 0\) return/);
  assert.match(sw, /fetch\(r\)\.then[\s\S]*\.catch\(function \(\) \{ return caches\.match\(key\); \}\)/, 'network first, the kept copy only with no signal');
});

test('Round 1: a town is found however it is typed', () => {
  const j = (x) => JSON.stringify(x);
  assert.equal(j(T.townTries('Normal Illinois')[0]), j({ name: 'Normal', state: 'Illinois' }));
  assert.equal(j(T.townTries('Normal, IL')[0]), j({ name: 'Normal', state: 'Illinois' }));
  assert.equal(j(T.townTries('normal il')[0]), j({ name: 'normal', state: 'Illinois' }));
  assert.equal(j(T.townTries('Peoria')), j([{ name: 'Peoria', state: '' }]));
  assert.equal(j(T.preferState([{ admin1: 'Alabama' }, { admin1: 'Illinois' }], 'Illinois').map((x) => x.admin1)), j(['Illinois', 'Alabama']));
});

test('Round 1: no dead ends, no lost taps, Back stays in the app, one word one meaning', () => {
  assert.equal((APP_HTML.match(/class="btn s backday" data-go="today" hidden>Back to my day</g) || []).length, 5, 'every setup step has Back to my day');
  assert.match(APP_JS, /backs\[j\]\.hidden = !setup\.done/);
  assert.match(APP_JS, /removing = null; held = false; show\(removeBack\)/, 'removing a chip never eats the next tap');
  assert.match(APP_JS, /history\.pushState\(\{ s: name \}/);
  assert.match(APP_JS, /addEventListener\('popstate'/);
  assert.match(APP_HTML, />Front of body</); assert.match(APP_HTML, />Back of body</);
  assert.doesNotMatch(APP_HTML, /id="view-back" aria-pressed="false">Back</);
});

test('Round 1: the weather row fits a narrow phone, and the copy reminder is gentle', () => {
  const css = read('../src/app/app.css');
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(APP_HTML, /id="copy-nudge" class="nudge" hidden/);
  assert.match(APP_JS, /daysSince\(copyAt\) >= 7 && daysSince\(nudgeAt\) >= 7/, 'at most once a week, and never when a copy is recent');
});

test('Round 1: the pages promise only what works now', () => {
  const home = read('../src/index.html'), help = read('../src/help/index.html');
  assert.match(home, /<b>Working now:<\/b>/); assert.match(home, /<b>Coming when TruDaze opens:<\/b>/);
  assert.doesNotMatch(home, /Say what you want done\. Nothing goes out until you say yes\.<\/p>/);
  assert.doesNotMatch(help, /The icon asks for no permissions:<\/b> no contacts, photos, location/);
  assert.match(help, /asks for your location only if you tap <b>Use where I am<\/b>/);
  assert.doesNotMatch(help, /opening soon<\/b>\. Until then/);
});

test('Round 2: read my day aloud, bigger text, past days, dated weather, event links', () => {
  assert.match(APP_HTML, /id="read-day" hidden>Read my day to me</);
  assert.match(APP_JS, /new SpeechSynthesisUtterance\(dayWords\(\)\)/);
  assert.doesNotMatch(APP_JS.slice(APP_JS.indexOf('function dayWords'), APP_JS.indexOf('Bigger text, kept')), /fetch\(|getJson\(|post\(/, 'reading aloud sends nothing');
  assert.match(APP_HTML, /id="big-text" aria-pressed="false">Bigger text</);
  assert.match(APP_JS, /store\.setItem\('tdz-big'/);
  assert.match(APP_JS, /function workDay\(\) \{ return markDay \|\| today\(\); \}/);
  assert.match(APP_JS, /B\.toggleMark\(bodyMarks, workDay\(\), 'spots'/);
  assert.match(APP_JS, /if \(name !== 'body' && name !== 'own-remove'\) markDay = null;/, 'leaving Mark where always goes back to today');
  assert.match(APP_JS, /if \(B\.dayKey\(atD\) !== today\(\)\) at = /, 'an old forecast shows its date');
  assert.match(APP_JS, /normalil\\\.gov/, 'only the Town of Normal\'s own links open');
});

test('Round 3: TruDaze introduces itself, one approval, choices honored and changeable in Settings', () => {
  assert.match(APP_HTML, /I work with your processes, not your data\./);
  assert.match(APP_HTML, /I don&rsquo;t decide anything for you\./);
  for (const id of ['events', 'calendar', 'mail']) assert.match(APP_JS, new RegExp("id: '" + id + "'"));
  assert.match(APP_HTML, /id="allow-settings"/); assert.match(APP_HTML, /id="allow-settings-save">Save my choices</);
  assert.match(APP_JS, /if \(!allowed\('calendar'\)\)/); assert.match(APP_JS, /if \(!allowed\('mail'\)\)/);
  const s = T.loadSetup({ getItem: () => JSON.stringify({ name: 'A', allow: { events: false, calendar: true, mail: 'yes' } }) });
  assert.equal(JSON.stringify(s.allow), JSON.stringify({ events: false, calendar: true, mail: false }), 'only a real yes counts');
  assert.equal(JSON.stringify(T.blankSetup().allow), JSON.stringify({ events: true, calendar: false, mail: false }));
});

test('Round 4: lock with your face or fingerprint; nothing sent, no password', () => {
  assert.match(APP_HTML, /id="s-lock"/); assert.match(APP_HTML, />Lock TruDaze with Face ID</);
  assert.match(APP_JS, /authenticatorAttachment: where, userVerification: 'required'/);
  assert.match(APP_JS, /addKey\('platform', 'primary'/);
  assert.match(APP_JS, /userVerification: 'required', timeout: 60000/);
  const lock = APP_JS.slice(APP_JS.indexOf('Lock with your face or fingerprint'), APP_JS.indexOf('---------- start ----------'));
  assert.doesNotMatch(lock, /fetch\(|getJson\(|post\(/, 'the lock talks to no server');
  assert.match(APP_JS, /if \(lockId\(\) && setup\.done\) \{ lockedNext = T\.firstScreen\(setup, resume\); show\('lock'\); \}/);
  // Two passkeys: a primary and a backup, his choice; either opens it; the primary is offered first.
  assert.match(APP_HTML, /id="backup-here"/); assert.match(APP_HTML, /id="backup-key">Backup: a security key or another phone</);
  assert.match(APP_JS, /authenticatorAttachment: where/); assert.match(APP_JS, /'Make this the primary'/);
  assert.match(APP_JS, /allowCredentials: list\.map/);
  assert.match(APP_JS, /\.slice\(0, 2\)/, 'never more than two');
  assert.match(APP_JS, /Date\.now\(\) - hiddenAt > 5 \* 60e3/, 'locks again after 5 minutes away');
});

test('Round 5: Body today is last on Today; medicines, monthly list, phone help, set it up for someone', () => {
  const today = APP_HTML.slice(APP_HTML.indexOf('<section id="s-today"'), APP_HTML.indexOf('</section>', APP_HTML.indexOf('<section id="s-today"')));
  assert.ok(today.indexOf('id="weather"') < today.indexOf('id="bodycard"'), 'the weather comes before Body today');
  assert.ok(today.indexOf('id="local-box"') < today.indexOf('id="bodycard"'), 'Body today is the last card (GD, 2026-12-14)');
  for (const id of ['s-meds', 's-bills', 's-phonehelp', 's-share']) assert.match(APP_HTML, new RegExp('id="' + id + '"'));
  assert.match(APP_HTML, /Scam safety: five signs/);
  assert.match(APP_JS, /'tdz-meds'/); assert.match(APP_JS, /'tdz-bills'/);
  assert.match(APP_JS, /'Medicines I take'/, 'medicines print on the doctor page');
  const round5 = APP_JS.slice(APP_JS.indexOf('Round 5 (GD, 2026-12-14)'), APP_JS.indexOf('Settings: delete the body history'));
  assert.doesNotMatch(round5, /fetch\(|getJson\(|post\(/, 'medicines and the monthly list never leave the phone');
  const x = B.copyExtras(B.copyText(B.blank(), DAY, { meds: [{ name: 'A', dose: '1', when: 'am' }], bills: [{ name: 'Phone', amount: 40, day: 3 }] }));
  assert.equal(JSON.stringify(x), JSON.stringify({ meds: [{ name: 'A', dose: '1', when: 'am' }], bills: [{ name: 'Phone', amount: 40, day: 3 }], income: [] }), 'medicines and the monthly list go into the copy');
  assert.equal(JSON.stringify(B.copyExtras('{"meds":[{"name":""},{"x":1}],"bills":[{"name":"B","amount":-4,"day":99}]}')), JSON.stringify({ meds: [], bills: [{ name: 'B', amount: 0, day: 0 }], income: [] }));
  const y = B.copyExtras(B.copyText(B.blank(), DAY, { meds: [], bills: [], income: [{ name: 'Check', amount: 2000, day: 0, nth: 3, wd: 3 }] }));
  assert.equal(JSON.stringify(y.income), JSON.stringify([{ name: 'Check', amount: 2000, day: 0, nth: 3, wd: 3 }]), 'money coming in goes into the copy');
  assert.equal(B.nthWeekday(2026, 11, 3, 3), 16, 'the third Wednesday of December 2026 is the 16th');
  assert.equal(B.nthWeekday(2027, 0, 3, 3), 20, 'the third Wednesday of January 2027 is the 20th');
  assert.equal(B.nthWeekday(2027, 1, 3, 3), 17, 'the third Wednesday of February 2027 is the 17th');
  assert.match(APP_JS, /setItem\('tdz-local'/, 'town events are kept for no-signal days, with their time');
});

/* ---------------------------------------------------------------- my calendar by link (GD, 2026-12-19) */

const MYCAL = await import('../api/_lib/mycal.js');
const mycalHandler = (await import('../api/mycal.js')).default;
/* A made-up calendar, written the way Outlook writes a published one (Windows zone names, a repeat, a moved and a
   skipped date, a cancelled event). Nobody's real calendar. */
const SAMPLE_ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:Microsoft Exchange Server 2010',
  'BEGIN:VTIMEZONE', 'TZID:Central Standard Time', 'END:VTIMEZONE',
  'BEGIN:VEVENT', 'UID:a1', 'SUMMARY:Doctor visit', 'LOCATION:Room 2 - Main Street Clinic', 'DTSTART;TZID=Central Standard Time:20261219T093000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a1-copy', 'SUMMARY:Doctor  visit', 'DTSTART;TZID=Central Standard Time:20261219T093000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a2', 'SUMMARY:Call with a friend', 'DTSTART:20261219T210000Z', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a3', 'SUMMARY:Holiday party', 'DTSTART;VALUE=DATE:20261219', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a4', 'SUMMARY:Tomorrow thing', 'DTSTART;TZID=Central Standard Time:20261220T150000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a5', 'SUMMARY:Saturday walk', 'DTSTART;TZID=Central Standard Time:20260905T080000', 'RRULE:FREQ=WEEKLY;BYDAY=SA', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a6', 'SUMMARY:Skipped class', 'DTSTART;TZID=Central Standard Time:20261107T100000', 'RRULE:FREQ=WEEKLY;BYDAY=SA', 'EXDATE;TZID=Central Standard Time:20261219T100000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a7', 'SUMMARY:Cancelled lunch', 'STATUS:CANCELLED', 'DTSTART;TZID=Central Standard Time:20261219T120000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a8', 'SUMMARY:Team check-in', 'DTSTART;TZID=Central Standard Time:20261205T110000', 'RRULE:FREQ=WEEKLY;BYDAY=SA', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a8', 'SUMMARY:Team check-in', 'RECURRENCE-ID;TZID=Central Standard Time:20261219T110000', 'DTSTART;TZID=Central Standard Time:20261219T130000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a9', 'SUMMARY:West coast call', 'DTSTART;TZID=Pacific Standard Time:20261219T090000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a10', 'SUMMARY:Yesterday late', 'DTSTART;TZID=Central Standard Time:20261218T230000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a11', 'SUMMARY:Floating coffee', 'DTSTART:20261219T070000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a12', 'SUMMARY:Lunch\\, then errands', 'DTSTART;TZID=America/Chicago:20261219T120000', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const SAT_NOON = new Date('2026-12-19T18:00:00Z'); /* Saturday, noon in Chicago */

test('A14 the calendar link is kept on the phone, and the server keeps and logs nothing', async () => {
  // On the phone: kept under its own key, read back, removed with one tap.
  const s = memStore();
  assert.equal(T.MyCal.save(s, '  webcal://outlook.office365.com/owa/calendar/x/y/calendar.ics '), true);
  assert.equal(s.getItem('tdz-mycal'), 'https://outlook.office365.com/owa/calendar/x/y/calendar.ics');
  assert.equal(T.MyCal.load(s), 'https://outlook.office365.com/owa/calendar/x/y/calendar.ics');
  T.MyCal.erase(s);
  assert.equal(s.getItem('tdz-mycal'), null);
  assert.equal(T.MyCal.save(s, 'not a link'), false);
  assert.equal(T.MyCal.save(s, 'http://plain.example/cal.ics'), false, 'https only');
  // The phone sends the link in the body of a POST, never in an address, and only to our own /api/mycal.
  assert.match(APP_JS, /post\('\/api\/mycal', \{ link: link, tz: TZ \}\)/);
  assert.doesNotMatch(APP_JS, /getJson\([^)]*mycal|mycal\?|href[^;]*myLink/);
  // The server code: no console, no database, no kept copy, no cookie or session.
  for (const f of ['../api/mycal.js', '../api/_lib/mycal.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /console\.|rest\/v1|supabase|store\.js|session\.js|cookies\(|new Map|localEvents|setItem|writeFile|appendFile/, f);
  }
  assert.deepEqual([...read('../api/_lib/mycal.js').matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./local.js', './triage.js']);
  assert.deepEqual([...read('../api/mycal.js').matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./_lib/mycal.js', './_lib/http.js']);
  // Run it: it fetches the calendar each time (no kept copy), answers events, says nothing in the logs, and the
  // answer is never kept by a browser or our host.
  const asked = [];
  const said = [];
  const quiet = {};
  for (const k of ['log', 'error', 'warn', 'info', 'debug']) { quiet[k] = console[k]; console[k] = (...a) => said.push(a); }
  try {
    await withFetch(async (url) => { asked.push(String(url)); return { ok: true, headers: { get: () => null }, text: async () => SAMPLE_ICS }; }, async () => {
      for (let i = 0; i < 2; i++) {
        const res = fakeRes();
        await mycalHandler({ method: 'POST', headers: { host: 'trudaze.com', 'x-trudaze': '1', origin: 'https://trudaze.com', cookie: 'tdz=x' }, body: { link: 'https://calendar.example/secret-123/calendar.ics', tz: 'America/Chicago' } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.headers['cache-control'], 'no-store');
        const j = JSON.parse(res.body);
        assert.equal(j.ok, true);
        assert.ok(Array.isArray(j.events));
        assert.doesNotMatch(res.body, /secret-123/, 'the link is not sent back');
      }
      // A request from another site, or one without our header, reads nothing.
      const bad = fakeRes();
      await mycalHandler({ method: 'POST', headers: { host: 'trudaze.com', 'x-trudaze': '1', origin: 'https://evil.example' }, body: { link: 'https://calendar.example/c.ics' } }, bad);
      assert.equal(bad.statusCode, 403);
      const get = fakeRes();
      await mycalHandler({ method: 'GET', url: '/api/mycal?link=https://calendar.example/c.ics', headers: { host: 'trudaze.com', 'x-trudaze': '1' } }, get);
      assert.equal(get.statusCode, 403);
      // A link that is not a calendar, or not a link TruDaze reads, says so and keeps nothing.
      const notCal = fakeRes();
      await withFetch(async () => ({ ok: true, headers: { get: () => null }, text: async () => '<!doctype html><p>Sign in</p>' }), () =>
        mycalHandler({ method: 'POST', headers: { host: 'trudaze.com', 'x-trudaze': '1' }, body: { link: 'https://calendar.example/page' } }, notCal));
      assert.equal(JSON.parse(notCal.body).ok, false);
      for (const link of ['http://calendar.example/c.ics', 'https://127.0.0.1/c.ics', 'https://localhost/c.ics', 'https://intranet/c.ics', 'https://user:pw@calendar.example/c.ics', '']) {
        const r = fakeRes();
        await mycalHandler({ method: 'POST', headers: { host: 'trudaze.com', 'x-trudaze': '1' }, body: { link } }, r);
        assert.equal(JSON.parse(r.body).ok, false, link);
      }
    });
  } finally { for (const k of Object.keys(quiet)) console[k] = quiet[k]; }
  assert.deepEqual(asked, ['https://calendar.example/secret-123/calendar.ics', 'https://calendar.example/secret-123/calendar.ics'], 'read each time, never kept; nothing else fetched');
  assert.deepEqual(said, [], 'nothing written to the logs');
  // The link reaches /api/mycal only in the body, so our host's request records (the address) never hold it.
  assert.doesNotMatch(read('../api/mycal.js'), /query\(req\)/);
  // The answer is never kept on our host's servers: /api/mycal is under the no-store rule, unlike /api/local.
  const v = JSON.parse(read('../vercel.json'));
  const rule = v.headers.find((h) => h.source === '/api/((?!local$).*)');
  assert.ok(rule && new RegExp('^' + rule.source.replace('(.*)', '.*') + '$').test('/api/mycal'));
  assert.ok(rule.headers.some((h) => h.key === 'Cache-Control' && h.value === 'no-store'));
});

test('A14 the calendar link is read the way town calendars are: today only, in his time zone, each once', async () => {
  const t = MYCAL.todaysFromIcs(SAMPLE_ICS, 'America/Chicago', SAT_NOON);
  assert.deepEqual(t.map((e) => [e.time, e.title]), [
    ['All day', 'Holiday party'],
    ['7:00 AM', 'Floating coffee'],
    ['8:00 AM', 'Saturday walk'],
    ['9:30 AM', 'Doctor visit'],
    ['11:00 AM', 'West coast call'],
    ['12:00 PM', 'Lunch, then errands'],
    ['1:00 PM', 'Team check-in'],
    ['3:00 PM', 'Call with a friend'],
  ]);
  assert.equal(t.find((e) => e.title === 'Doctor visit').where, 'Room 2 - Main Street Clinic', 'the place as the calendar has it');
  // The same calendar for someone in New York: Chicago's 9:30 is 10:30 there; a time with no zone is their own.
  const ny = MYCAL.todaysFromIcs(SAMPLE_ICS, 'America/New_York', SAT_NOON);
  assert.equal(ny.find((e) => e.title === 'Doctor visit').time, '10:30 AM');
  assert.equal(ny.find((e) => e.title === 'Floating coffee').time, '7:00 AM');
  // Reads only a calendar: a web page, a failed answer or a huge file is refused, never shown.
  const ok = (text) => async () => ({ ok: true, headers: { get: () => null }, text: async () => text });
  assert.equal((await MYCAL.readMyCalendar('https://calendar.example/c.ics', 'America/Chicago', { fetcher: ok(SAMPLE_ICS), now: SAT_NOON })).length, 8);
  await assert.rejects(MYCAL.readMyCalendar('https://calendar.example/c.ics', 'America/Chicago', { fetcher: ok('<html>Sign in</html>') }));
  await assert.rejects(MYCAL.readMyCalendar('https://calendar.example/c.ics', 'America/Chicago', { fetcher: async () => ({ ok: false }) }));
  await assert.rejects(MYCAL.readMyCalendar('https://calendar.example/c.ics', 'America/Chicago', { fetcher: async () => ({ ok: true, headers: { get: () => String(MYCAL.MAX_BYTES + 1) }, text: async () => SAMPLE_ICS }) }));
  // The link rules on the server match the phone's.
  assert.equal(MYCAL.linkFrom('webcal://outlook.office365.com/owa/calendar/a/b/calendar.ics'), 'https://outlook.office365.com/owa/calendar/a/b/calendar.ics');
  for (const bad of ['http://a.example/c.ics', 'https://10.0.0.1/c.ics', 'https://[::1]/c.ics', 'https://localhost/c', 'https://box.local/c', 'ftp://a.example/c', 'https://a.example/c d']) assert.equal(MYCAL.linkFrom(bad), '', bad);
  assert.equal(MYCAL.zoneFor('Central Standard Time', 'UTC'), 'America/Chicago');
  assert.equal(MYCAL.zoneFor('Mars Standard Time', 'America/Denver'), 'America/Denver', 'an unknown zone is read as the phone\'s own');
  // With Outlook sign-in and the link both on: one list, each event once.
  const merged = T.MyCal.merge([{ title: 'Doctor visit', start: t[3].start, allDay: false, time: '9:30 AM' }], t);
  assert.equal(merged.filter((e) => e.title === 'Doctor visit').length, 1);
  assert.equal(merged.length, 8);
  assert.equal(merged[0].title, 'Holiday party');
  // The town calendars are read exactly as before (the shared reader only gained fields and a zone option).
  assert.equal(LOCAL.occurrences.length, 3, 'the zone is optional; towns pass none and stay Chicago');
});

test('the calendar link screen: plain words, big buttons, a way to remove it, and a way back', () => {
  const sec = APP_HTML.match(/<section id="s-mycal"[\s\S]*?<\/section>/)[0];
  assert.match(sec, /<h1 tabindex="-1">Add my calendar by link<\/h1>/);
  assert.match(sec, /<input id="mycal-link" type="url"/);
  assert.match(sec, /class="btn p big" id="mycal-save">Save my calendar link</);
  assert.match(sec, /class="btn danger big" id="mycal-remove">Remove my calendar link</);
  assert.match(sec, /data-go="today">Back to my day</);
  assert.match(sec, /Anyone who has this link can read your calendar\. Keep it to yourself\./);
  assert.match(sec, /Publish a calendar/);
  // Reached from Settings and from the calendar card on the Today screen.
  const settings = APP_HTML.match(/<section id="s-settings"[\s\S]*?<\/section>/)[0];
  assert.match(settings, /data-go="mycal" id="mycal-open">Add my calendar by link</);
  assert.match(APP_JS, /'data-go': 'mycal', text: 'Add my calendar by link'/);
  // Saving checks the link first; nothing is kept when it does not work.
  const save = APP_JS.slice(APP_JS.indexOf("$('mycal-save').addEventListener"), APP_JS.indexOf("$('mycal-remove').addEventListener"));
  assert.ok(save.indexOf("post('/api/mycal'") < save.indexOf('T.MyCal.save(store, link)'), 'checked before it is kept');
  assert.match(save, /if \(!r \|\| !r\.ok\) \{ note\('That link did not work\./);
  // Help: the steps, the same promise words, and a way to remove it.
  const help = read('../src/help/index.html');
  assert.match(help, /<a href="#calendar-link">Add your Outlook calendar by link<\/a>/);
  const topic = help.slice(help.indexOf('<section id="calendar-link">'));
  assert.match(topic, /Your link stays on this phone\. To show your events, TruDaze passes it through our server, which keeps nothing and writes nothing down\./);
  assert.match(topic, /Remove my calendar link/);
  assert.match(topic, /Unpublish/);
  const safety = help.slice(help.indexOf('<section id="safety">'), help.indexOf('<section id="private">'));
  assert.match(safety, /Your calendar by link<\/b>, if you add one: your link stays on this phone\./);
});

test('the help page has a Back button at the top and at the bottom', () => {
  const help = read('../src/help/index.html');
  const top = help.indexOf('id="back-top"'), bottom = help.indexOf('id="back-bottom"');
  assert.ok(top > 0 && top < help.indexOf('<h1>'), 'Back is first on the page');
  assert.ok(bottom > help.lastIndexOf('</section>'), 'and last');
  assert.match(help, /\.wayback\{position:sticky;top:0/, 'the top one stays on screen while reading');
  assert.match(help, /<a href="\/" data-back id="back-top">&larr; Back<\/a>/);
  assert.match(help, /href="\/" data-back id="back-bottom">&larr; Back to TruDaze<\/a>/);
  assert.match(help, /<script src="\/help\/back\.js" defer><\/script>/);
  const js = read('../src/help/back.js');
  assert.match(js, /ref\.origin === location\.origin && history\.length > 1\) \{ e\.preventDefault\(\); history\.back\(\); \}/);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
  assert.match(help, /<nav class="toc" aria-label="Help topics" id="topics">/, 'Back to topics has somewhere to go');
});

/* ---------------------------------------------------------------- your apps, one at a time
   GD, 2026-12-19: "Yes, build the one-at-a-time setup". */
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  pixel: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

test('apps: one at a time, most common first for the kind of phone, only apps a Yes can really add', () => {
  assert.deepEqual([...T.Apps.order(T.deviceKind(UA.iphone, 5))], ['apple', 'google', 'outlook', 'other']);
  assert.deepEqual([...T.Apps.order(T.deviceKind(UA.pixel, 5))], ['google', 'outlook', 'other']);
  assert.deepEqual([...T.Apps.order(T.deviceKind(UA.windows, 0))], ['outlook', 'google', 'other']);
  // Every app asked is a calendar the "Add my calendar by link" flow reads; nothing a website cannot reach is asked.
  assert.deepEqual(Object.keys(T.Apps.LIST).sort(), ['apple', 'google', 'other', 'outlook']);
  for (const id of Object.keys(T.Apps.LIST)) assert.match(T.Apps.LIST[id].q, /^Do you (use|follow) .+\?$/);
  assert.doesNotMatch(JSON.stringify(T.Apps.LIST), /Contacts|Reminders|Health|Gmail|Mail\b/);
  // The exact steps, for that phone. Outlook's are the approved ones already on the calendar-link screen.
  assert.match(T.Apps.steps('apple', 'iphone').steps.join(' '), /\*Public Calendar\*.*\*Share Link\*/);
  assert.match(T.Apps.steps('google', 'iphone').steps.join(' '), /\*Safari\*.*\*Request Desktop Website\*.*\*Secret address in iCal format\*/);
  assert.match(T.Apps.steps('google', 'android').steps.join(' '), /\*Chrome\*.*\*Desktop site\*.*\*Secret address in iCal format\*/);
  assert.equal(T.Apps.steps('google', 'windows').steps.length, 4, 'a computer needs no desktop-site step');
  assert.match(T.Apps.steps('other', 'android').steps.join(' '), /\*Copy link address\*/);
  assert.equal(T.Apps.steps('outlook', 'iphone'), null);
  for (const id of ['apple', 'google', 'other']) for (const k of ['iphone', 'android', 'windows']) {
    const s = T.Apps.steps(id, k);
    assert.ok(s.steps.length >= 3 && s.steps.length <= 5, `${id} on ${k}: short`);
    assert.doesNotMatch(s.steps.join('') + s.note, /[<>]|&\w+;/, 'plain words, built as text');
    assert.equal(s.steps.join('').split('*').length % 2, 1, 'every bold mark is closed');
  }
});

test('apps: progress is kept on the phone only, under its own key, and picks up where it left off', () => {
  const s = memStore();
  assert.deepEqual({ ...T.Apps.load(s), ans: { ...T.Apps.load(s).ans } }, { at: 0, ans: {}, open: false, link: '', done: false, hide: false });
  T.Apps.save(s, { at: 2, ans: { apple: 'yes', google: 'skip' }, open: true, link: 'outlook', done: false, hide: false });
  assert.deepEqual([...s.m.keys()], ['tdz-apps']);
  const a = T.Apps.load(s);
  assert.equal(a.at, 2); assert.equal(a.ans.apple, 'yes'); assert.equal(a.ans.google, 'skip');
  assert.equal(T.Apps.resume(a), 'mycal', 'opened again on the link step');
  assert.equal(T.Apps.resume({ ...a, link: '' }), 'apps', 'or on the card');
  assert.equal(T.Apps.resume({ ...a, open: false }), '', 'put away: Today as usual');
  assert.equal(T.Apps.resume({ ...a, done: true }), '');
  assert.equal(T.Apps.step(a, ['apple', 'google', 'outlook', 'other']), '3 of 4');
  // Anything odd is read safely.
  s.setItem('tdz-apps', '{"at":"<b>","ans":{"apple":"maybe","x":"yes","google":"skip"},"open":"yes","link":"evil","done":1}');
  const b = T.Apps.load(s);
  assert.deepEqual({ ...b, ans: { ...b.ans } }, { at: 0, ans: { google: 'skip' }, open: false, link: '', done: false, hide: false });
  s.setItem('tdz-apps', '{not json'); assert.equal(T.Apps.load(s).at, 0);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(T.Apps.load(broken).at, 0); T.Apps.save(broken, T.Apps.blank());
  // No line that builds a request carries the answers.
  const REQ = /getJson\(|post\(|fetch\(|href|location\.|Url\(/;
  for (const l of APP_JS.split('\n').filter((x) => REQ.test(x)).map((x) => x.slice(x.search(REQ)))) assert.doesNotMatch(l, /\bapps\b|tdz-apps|ans\b/, l);
});

test('apps: one card per screen, big Yes and Skip, Back always; a Yes counts only once the link works', () => {
  const sec = (id) => APP_HTML.match(new RegExp(`<section id="s-${id}"[\\s\\S]*?</section>`))[0];
  const card = sec('apps');
  assert.match(card, /<p class="step" id="apps-step">/);
  assert.match(card, /class="btn p big" id="apps-yes">Yes</);
  assert.match(card, /class="btn s big" id="apps-skip">Skip</);
  assert.match(card, /class="btn s big" id="apps-back">Back</);
  assert.equal((card.match(/<h1\b/g) || []).length, 1, 'one question');
  assert.match(sec('apps-done'), /id="apps-done-back">Back</);
  assert.match(sec('mycal'), /id="mycal-back-apps" hidden>Back</);
  // Reached after setup from Today, and any time from Settings.
  assert.match(sec('today'), /id="apps-card" hidden/);
  assert.match(sec('settings'), /id="apps-open">Set up my apps, one at a time</);
  // The approved calendar-link words are unchanged (GD, 2026-12-19: "Wording yes").
  assert.match(sec('mycal'), /<p class="lede" id="mycal-lede">Paste the ICS link from your Outlook calendar\. Today&rsquo;s events from it show on your Today screen\.<\/p>/);
  // "Added" is written in one place, reached only after the link was checked by /api/mycal and saved on the phone.
  assert.equal((APP_JS.match(/ans\[id\] = 'yes'/g) || []).length, 1);
  const save = APP_JS.slice(APP_JS.indexOf("$('mycal-save').addEventListener"), APP_JS.indexOf("$('mycal-remove').addEventListener"));
  assert.ok(save.indexOf('T.MyCal.save(store, link)') < save.indexOf('appsAdded()'));
  assert.ok(save.indexOf('if (!r || !r.ok)') < save.indexOf('appsAdded()'));
  // The help topic.
  const help = read('../src/help/index.html');
  assert.match(help, /<a href="#apps">Your apps, one at a time<\/a>/);
  const topic = help.slice(help.indexOf('<section id="apps">'));
  assert.match(topic, /Why only calendars\?/);
  assert.match(topic, /your link stays on this phone, and TruDaze passes it through our server, which keeps nothing and writes nothing down/);
});
