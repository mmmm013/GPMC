/* node --test tests/*.test.mjs : the fixes from GD's review of 2026-12-18 ("Yes, make all the TruDaze fixes").
   No network: outside calls are answered by a pretend fetch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const box = { self: {} };
vm.runInNewContext(read('../src/app/lib.js'), box);
const T = box.self.TDZ;
const APP_HTML = read('../src/app/index.html');
const APP_JS = read('../src/app/app.js');
const LOCAL = await import('../api/_lib/local.js');
const localApi = await import('../api/local.js');

test('review 1: the printable guide puts the face-or-fingerprint lock first, as the app does', () => {
  const g = read('../src/help/guide.html');
  const steps = g.slice(g.indexOf('<h2>The short steps</h2>'), g.indexOf('<h2>Every day</h2>'));
  const items = [...steps.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  assert.equal(items.length, 5, 'five steps, like the app');
  assert.match(items[0], /Lock TruDaze with your face or fingerprint/);
  assert.match(items[1], /first name/); assert.match(items[2], /town/); assert.match(items[3], /Allow what I ticked/); assert.match(items[4], /Show my day/);
  // The app's own order, for the same check.
  const order = ['s-step1', 's-step2', 's-step3', 's-step4', 's-step5'].map((id) => APP_HTML.indexOf(`id="${id}"`));
  assert.ok(APP_HTML.indexOf('id="setup-lock"') > order[0] && APP_HTML.indexOf('id="setup-lock"') < order[1]);
});

test('review 3: the home page says step 1 is coming soon, never that it works now', () => {
  const home = read('../src/index.html');
  const how = home.slice(home.indexOf('<section id="day">'), home.indexOf('</section>', home.indexOf('<section id="day">')));
  assert.doesNotMatch(how, /Step 1 works now/i);
  assert.match(how, /These three steps are coming soon/);
  assert.equal((how.match(/<span class="soon">Coming soon<\/span>/g) || []).length, 3, 'each of the three steps says Coming soon');
  assert.match(how, /<b>Working now:<\/b> the weather/);
});

test('review 4: a computer is told "this computer" and given computer steps, a phone gets phone steps', () => {
  const ua = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
  };
  assert.equal(T.deviceKind(ua.iphone, 5), 'iphone');
  assert.equal(T.deviceKind(ua.android, 5), 'android');
  assert.equal(T.deviceKind(ua.mac, 0), 'mac');
  assert.equal(T.deviceKind(ua.mac, 5), 'ipad', 'an iPad that calls itself a Mac');
  assert.equal(T.deviceKind(ua.windows, 0), 'windows');
  assert.equal(T.deviceKind('Mozilla/5.0 (X11; Linux x86_64)', 0), 'computer');
  for (const k of ['mac', 'windows', 'computer', 'chromebook']) assert.equal(T.isComputer(k), true, k);
  for (const k of ['iphone', 'ipad', 'android', 'android-tablet']) assert.equal(T.isComputer(k), false, k);
  for (const id of ['setup-nolock', 'must-nolock']) {
    const card = APP_HTML.match(new RegExp(`<div class="card calm" id="${id}"[\\s\\S]*?</div>`))[0];
    assert.match(card, /data-device="windows" hidden><b>Windows computer:<\/b>[^<]*Windows Hello/);
    assert.match(card, /data-device="mac" hidden><b>Mac:<\/b>[^<]*Touch ID/);
    assert.match(card, /data-device="phone"><b>iPhone:/);
    assert.match(card, /data-device="android"><b>Android:/);
  }
  assert.match(APP_JS, /\$\('setup-nolock-title'\)\.textContent = 'This ' \+ DEV \+ ' has no face or fingerprint set up yet\.'/);
  assert.match(APP_JS, /'This computer has no face or fingerprint set up yet\./);
  assert.doesNotMatch(APP_JS, /Still no face or fingerprint on this phone/);
  // The steps shown follow the device: run deviceSteps on a pretend card.
  const fn = APP_JS.match(/function deviceSteps\(box\) \{[\s\S]*?\n  \}/)[0];
  const shown = (kind, dev) => {
    const ps = ['phone', 'android', 'windows', 'mac', 'computer'].map((d) => ({ d, hidden: false, getAttribute: () => d }));
    new Function('KIND', 'DEV', `${fn}; return deviceSteps;`)(kind, dev)({ querySelectorAll: () => ps });
    return ps.filter((p) => !p.hidden).map((p) => p.d);
  };
  assert.deepEqual(shown('iphone', 'phone'), ['phone', 'android']);
  assert.deepEqual(shown('windows', 'computer'), ['windows', 'computer']);
  assert.deepEqual(shown('mac', 'computer'), ['mac', 'computer']);
  assert.deepEqual(shown('computer', 'computer'), ['windows', 'mac', 'computer']);
});

test('review 5: an event the town lists twice shows once', () => {
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261220T130000', 'SUMMARY:Santa\'s Station with the Swim Club', 'UID:111', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261220T130000', 'SUMMARY:Santa\'s Station with the  Swim Club', 'UID:222', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/Chicago:20261221T130000', 'SUMMARY:Santa\'s Station with the Swim Club', 'UID:333', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const week = LOCAL.thisWeek(LOCAL.parseIcs(ics), new Date('2026-12-18T15:00:00Z'));
  assert.deepEqual(week.map((e) => e.day), ['Sunday, December 20', 'Monday, December 21'], 'same words and start once; another day stays');
});

test('review 6: "Use where I am" shows the town\'s name, found on the phone', () => {
  const places = JSON.parse(read('../src/app/places.json'));
  assert.ok(places.length > 30000, 'every US town');
  assert.deepEqual(places.find((r) => r[0] === 'Normal' && r[1] === 'IL').slice(0, 2), ['Normal', 'IL']);
  assert.equal(T.townNear(places, 40.5142, -88.9906).label, 'Normal, Illinois');
  assert.equal(T.townNear(places, 40.7461, -88.5155).label, 'Fairbury, Illinois');
  const t = T.townNear(places, 40.514237, -88.990612);
  assert.equal(t.lat, 40.51); assert.equal(t.lon, -88.99, 'still rounded to about a kilometer');
  assert.equal(T.townNear(places, 51.5072, -0.1276).label, 'Where you are', 'outside the US: the plain words');
  assert.equal(T.townNear([], 40.5, -88.9).label, 'Where you are', 'no list: the plain words');
  assert.match(T.townNear([['Smalltown', 'IL', 4000, -8900, 5]], 40.2, -89).label, /^Near Smalltown, Illinois$/);
  // The list is fetched whole from our own site; the position never goes into a request.
  assert.match(APP_JS, /getJson\('\/app\/places\.json'\)/);
  assert.match(APP_JS, /T\.townNear\(list, lat, lon\)/);
  assert.doesNotMatch(APP_JS, /places\.json\?|places\.json' \+/);
  assert.match(APP_JS, /'Weather near ' \+ setup\.town\.label\.slice\(5\)/);
});

test('review 7: the Today screen asks for the weather and the calendar check once per open', async () => {
  const src = APP_JS.slice(APP_JS.indexOf('var lastRefresh = null;'), APP_JS.indexOf('  /* ---------- Body:'));
  const calls = { server: 0, weather: 0, local: 0, mycal: 0, drawn: 0 };
  const env = {
    setup: { townSet: true, town: { label: 'Normal, Illinois', lat: 40.51, lon: -88.99 } },
    allowed: () => true,
    loadServer: async () => { calls.server++; }, loadWeather: async () => { calls.weather++; }, loadLocal: async () => { calls.local++; },
    loadMyCal: async () => { calls.mycal++; }, myLink: () => 'https://calendar.example/cal.ics',
    renderToday: () => { calls.drawn++; }, renderConnect: () => {}, renderSettings: () => {},
  };
  const make = new Function(...Object.keys(env), `var current = 'today'; ${src}; return refresh;`);
  const refresh = make(...Object.values(env));
  await Promise.all([refresh(), refresh()]); // opening, then unlocking straight away
  await refresh();
  assert.deepEqual([calls.server, calls.weather, calls.local, calls.mycal], [1, 1, 1, 1], 'one fetch of each');
  assert.equal(calls.drawn, 3, 'the screen is drawn each time');
  env.setup.town = { label: 'Fairbury, Illinois', lat: 40.75, lon: -88.51 };
  await refresh();
  assert.deepEqual([calls.server, calls.weather, calls.local, calls.mycal], [2, 2, 2, 2], 'a new town asks again');
  assert.match(APP_JS, /if \(!setup\.townSet\) return Promise\.resolve\(\);/, 'no weather is asked for before a town is picked');
});

test('review 8: town events are kept on our host\'s servers, so a quiet spell does not make the first open wait', async () => {
  const vercel = JSON.parse(read('../vercel.json'));
  const rule = (src) => vercel.headers.find((h) => h.source === src);
  assert.ok(rule('/api/((?!local$).*)').headers.some((h) => h.key === 'Cache-Control' && h.value === 'no-store'), 'every other /api answer is never kept');
  assert.ok(!rule('/api/local').headers.some((h) => h.key === 'Cache-Control'), '/api/local sets its own');
  assert.match(localApi.SHARED, /s-maxage=1800/); assert.match(localApi.SHARED, /stale-while-revalidate=/); assert.match(localApi.SHARED, /max-age=0/);
  const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  const real = globalThis.fetch;
  LOCAL._resetCache();
  globalThis.fetch = async () => { throw new Error('offline'); };
  try { await localApi.default({ method: 'GET', headers: {} }, res); } finally { globalThis.fetch = real; LOCAL._resetCache(); }
  assert.equal(res.headers['cache-control'], localApi.SHORT, 'a calendar that could not be read is asked again within a minute');
  assert.doesNotMatch(read('../api/local.js'), /set-cookie|req\.headers|query\(/i, 'the kept answer is the same for everyone');
  // The phone leaves out what is already over, so a kept copy never shows the past.
  const now = Date.parse('2026-12-18T18:00:00Z');
  const list = T.notOver([
    { title: 'over', start: '2026-12-18T14:00:00.000Z', time: '8:00 AM' },
    { title: 'soon', start: '2026-12-18T17:00:00.000Z', time: '11:00 AM' },
    { title: 'yesterday', start: '2026-12-17T12:00:00.000Z', time: 'All day' },
    { title: 'today', start: '2026-12-18T12:00:00.000Z', time: 'All day' }], now);
  assert.deepEqual(list.map((e) => e.title), ['soon', 'today']);
  assert.match(APP_JS, /T\.notOver\(local && local\.events/);
});

test('review: the closed list is described truthfully, and kept (GD, 2026-12-18)', () => {
  const help = read('../src/help/index.html');
  assert.match(help, /The list is closed\. Nobody new is added to it\./);
  assert.match(help, /We keep the email address you left, only for that one email\. It is the one thing about you we keep on our computers\./);
  assert.match(read('../README.md'), /If they gave it to us once, let's hang on to them\./);
  assert.match(read('../PROMISES.md'), /If they gave it to us once, let's hang on to them\./);
  assert.doesNotMatch(help, /Leave your email/);
});
