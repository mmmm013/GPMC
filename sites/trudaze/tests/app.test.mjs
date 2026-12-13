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
const { sign, verify, seal, unseal } = await import('../api/_lib/crypto.js');
const { ownerKeyFor, sessionCookie } = await import('../api/_lib/session.js');
const { buildToday, looksLikeAPerson } = await import('../api/_lib/triage.js');
const { demoInbox } = await import('../api/_lib/demo.js');
const { todaysEvents } = await import('../api/_lib/today.js');
const { MS_SCOPES, providerReady } = await import('../api/_lib/providers.js');
const LOCAL = await import('../api/_lib/local.js');
const todayHandler = (await import('../api/today.js')).default;
const startHandler = (await import('../api/auth/start.js')).default;
const callbackHandler = (await import('../api/auth/callback.js')).default;
const localHandler = (await import('../api/local.js')).default;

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
  const files = { 'tests/app.test.mjs': read('./app.test.mjs') };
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
  assert.equal([...APP_JS.matchAll(/\bfetch\(/g)].length, 2, 'one fetch for reading, one for the two buttons that change something');
  const reads = [...APP_JS.matchAll(/getJson\(([^)]*?)(?:\)|\()/g)].map((m) => m[1].trim()).filter((a) => a && a !== 'url');
  for (const a of reads) assert.match(a, /^('\/api\/today\?tz='|'\/api\/local'|T\.forecastUrl|T\.geocodeUrl)/, a);
  const writes = [...APP_JS.matchAll(/post\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(writes)].sort(), ['/api/disconnect', '/api/signout']);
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
  let body = null;
  await withFetch(async (url, opt) => { body = JSON.parse(opt.body); return { ok: true, json: async () => ({}) }; }, () => saveAccount('owner-id', 'microsoft', 'owner@business.example', 'REFRESH-TOKEN-123'));
  assert.deepEqual(Object.keys(body).sort(), ['id', 'label_enc', 'owner', 'provider', 'refresh_token_enc', 'updated_at']);
  assert.doesNotMatch(JSON.stringify(body), /REFRESH-TOKEN-123|owner@business/);
  assert.equal(unseal(body.refresh_token_enc), 'REFRESH-TOKEN-123');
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

/* ---------------------------------------------------------------- only the owner */

test('only the owner\'s sign-in opens a session, anyone else gets nothing', async () => {
  // Signed out: no data at all.
  const r1 = fakeRes();
  await todayHandler({ method: 'GET', url: '/api/today', headers: {} }, r1);
  assert.deepEqual(JSON.parse(r1.body), { signedIn: false, ready: { microsoft: false } });
  // A forged cookie is refused.
  const r2 = fakeRes();
  await todayHandler({ method: 'GET', url: '/api/today', headers: { cookie: 'tdz=eyJvIjoieCJ9.AAAA' } }, r2);
  assert.equal(JSON.parse(r2.body).signedIn, false);
  assert.equal(ownerKeyFor('stranger@example.com'), null);
  assert.ok(ownerKeyFor('OWNER@business.example'));

  // A stranger finishing Microsoft sign-in gets no session and nothing is stored.
  process.env.MS_CLIENT_ID = 'test-client'; process.env.MS_CLIENT_SECRET = 'test-secret';
  const run = async (who) => {
    const st = sign({ s: 'state1', p: 'microsoft', v: 'verifier', exp: Date.now() + 60000 });
    const calls = [];
    const res = fakeRes();
    await withFetch(async (url) => {
      calls.push(String(url));
      if (String(url).includes('/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'a', refresh_token: 'r' }) };
      if (String(url).includes('/me')) return { ok: true, status: 200, json: async () => ({ mail: who }) };
      return { ok: true, status: 201, json: async () => ({}) };
    }, () => callbackHandler({ method: 'GET', url: '/api/auth/callback?code=c&state=state1', query: { code: 'c', state: 'state1' }, headers: { cookie: `tdz_st=${encodeURIComponent(st)}`, host: 'trudaze.com' } }, res));
    return { res, calls };
  };
  process.env.SUPABASE_URL = 'https://db.example'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  const stranger = await run('stranger@example.com');
  assert.equal(stranger.res.headers.location, '/app/?note=not-owner');
  assert.ok(!String(stranger.res.headers['set-cookie']).includes('tdz=e'), 'no session for a stranger');
  assert.ok(!stranger.calls.some((u) => u.includes('db.example')), 'nothing stored for a stranger');
  const owner = await run('owner@business.example');
  assert.equal(owner.res.headers.location, '/app/?note=connected');
  assert.ok([].concat(owner.res.headers['set-cookie']).some((c) => /^tdz=[^;]+\./.test(c)), 'the owner gets a session');
  delete process.env.MS_CLIENT_ID; delete process.env.MS_CLIENT_SECRET;
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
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
  assert.match(sessionCookie('x'), /^tdz=.+HttpOnly; Secure/);
  const t = sign({ o: 'x', exp: Date.now() + 1000 });
  assert.equal(verify(t).o, 'x');
  assert.equal(verify(t.slice(0, -2) + 'AA'), null);
  assert.equal(verify(sign({ o: 'x', exp: Date.now() - 1 })), null);
  assert.equal(unseal(seal('abc')), 'abc');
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
  assert.match(APP_JS, /if \(!T\.nearNormal\(setup\.town\)\) \{ local = null;/);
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
  assert.match(APP_JS, /'Skip for now'/);
  assert.match(APP_HTML, /id="again"[^>]*>Set up again</);
  assert.equal(T.progress(2), 'Step 2 of 5');
  const s = memStore();
  assert.equal(T.firstScreen(T.loadSetup(s), 0), 'welcome');
  assert.equal(T.loadSetup(s).town.label, 'Normal, Illinois');
  T.saveSetup(s, { ...T.blankSetup(), name: 'Greg', done: true });
  assert.equal(T.firstScreen(T.loadSetup(s), 0), 'today');
  T.setResume(s, 4);
  assert.equal(T.takeResume(s), 4);
  assert.equal(T.takeResume(s), 0, 'used once');
  s.setItem('tdz-setup', '{"name":123,"town":{"label":"x"},"done":"yes"}');
  assert.deepEqual({ ...T.loadSetup(s), town: { ...T.loadSetup(s).town } }, { name: '', town: { ...T.NORMAL }, calendar: '', email: '', done: false });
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
