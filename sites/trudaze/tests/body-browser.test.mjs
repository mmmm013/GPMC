/* node --test tests/*.test.mjs : the body check in a real browser. Runs the app on a local server, marks spots,
   symptoms, what helped and a rough day, opens History and the doctor page, deletes the history, and records
   every request the page makes. Needs Playwright (and its Chromium); where it is not installed this test is
   skipped and says so. Outside services are answered by a pretend reply, so nothing leaves this machine. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

async function findPlaywright() {
  try { return await import('playwright'); } catch { /* try the global install */ }
  try {
    const root = execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return await import(join(root, 'playwright', 'index.js'));
  } catch { return null; }
}

const pw = await findPlaywright();
let browserOk = false;
if (pw) { try { const b = await (pw.chromium || pw.default.chromium).launch(); await b.close(); browserOk = true; } catch { browserOk = false; } }
const skip = browserOk ? false : 'Playwright with Chromium is not installed here';

const WEATHER = { current: { temperature_2m: 31, weather_code: 3 }, daily: { time: ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], weather_code: [3, 0, 71, 2], temperature_2m_max: [38, 41, 33, 36], temperature_2m_min: [24, 27, 20, 22], precipitation_probability_max: [10, 0, 60, 15] } };
/* Every id and label a mark can have, and the store's own key. None may appear in any request. */
const OWN = 'Zq own words 5521';
const LEAK = /Zq own words|tdz-body|neck|knee|shin|thigh|shoulder|upper-back|lower-back|middle-back|buttock|groin|forearm|elbow|wrist|ankle|heel|calf|belly|jaw|stiff|tired|headache|dizzy|sleep|stomach|rough|medicine|stretched|food|quiet time|"spots"|"sym"|"help"/i;

test('A5 in a real browser, marking the body sends nothing that carries a mark', { skip, timeout: 60000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4400 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_DEMO: '1', TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices['iPhone 15'] });
    const page = await ctx.newPage();
    const reqs = [];
    const errors = [];
    page.on('request', (r) => reqs.push({ url: r.url(), body: r.postData() || '', headers: JSON.stringify(r.headers()) }));
    page.on('pageerror', (e) => errors.push(e.message));
    await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(/open-meteo/.test(r.request().url()) ? WEATHER : {}) }));
    await page.addInitScript(() => { if (!localStorage.getItem('tdz-setup')) localStorage.setItem('tdz-setup', JSON.stringify({ name: 'Test', town: { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 }, calendar: 'skipped', email: 'skipped', done: true })); });
    /* The lock is always on (GD, 2026-12-15): a pretend face-or-fingerprint reader stands in for the phone's own. */
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
    await page.goto(`http://localhost:${port}/app/`);
    await page.click('#must-lock');
    await page.click('#rough');
    assert.equal(await page.getAttribute('#rough', 'aria-pressed'), 'true');
    await page.click('#bodycard >> text=Mark where');
    for (const z of ['neck', 'knee-l', 'shin-l', 'face']) await page.click(`#figure [data-zone="${z}"]`);
    await page.click('#figure [data-zone="face"]');  /* tap again: cleared */
    await page.click('#view-back');
    await page.click('#figure [data-zone="middle-back"]');
    for (const s of ['Pain', 'Stiffness', 'Tired', 'Dizzy']) await page.click(`#sym-chips >> text="${s}"`);
    await page.click('#help-chips >> text="Food or drink"');
    /* His own chip: typed once, then tapped like any other. */
    await page.click('#add-sym-open');
    await page.fill('#add-sym-words', OWN);
    await page.click('#add-sym-save');
    await page.click(`#sym-chips >> text="${OWN}"`);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tdz-body')));
    const day = Object.values(stored.days)[0];
    const ownId = stored.custom.sym[0].id;
    assert.deepEqual([day.rough, day.spots, day.sym, day.help], [true, ['neck', 'knee-l', 'shin-l', 'middle-back'], ['pain', 'stiff', 'tired', 'dizzy', ownId], ['food']]);
    await page.click('#s-body >> text=History');
    assert.match(await page.textContent('#counts'), /Rough days: 1 of 30/);
    await page.click('#s-history >> text=Show my doctor >> nth=0');
    await page.click('#doc-90');
    assert.match(await page.textContent('#doc-lists'), /Tired1 day/);
    assert.match(await page.textContent('#doc-lists'), new RegExp(OWN + '1 day'));
    /* Long press removes his own chip from the buttons; the day still counts. */
    await page.click('#s-doctor >> text=Back');
    await page.click('#s-history >> text=Mark where');
    const own = page.locator(`#sym-chips >> text="${OWN}"`);
    await own.scrollIntoViewIfNeeded();
    const box = await own.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up();
    await page.click('#own-remove-yes');
    assert.equal(await page.locator(`#sym-chips >> text="${OWN}"`).count(), 0);
    await page.click('#s-body >> text=History');
    assert.match(await page.textContent('#counts'), new RegExp(OWN + '1 day'));
    await page.reload();
    await page.click('#unlock');  /* locked again on reopening: only the face or fingerprint opens it */
    await page.click('#s-today [data-go="settings"]');
    await page.click('#ask-body-delete');
    await page.click('#body-delete');
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-body')), null);
    assert.deepEqual(errors, []);
    assert.ok(reqs.length > 3, 'requests were recorded');
    const leaks = reqs.filter((r) => LEAK.test(decodeURIComponent(r.url)) || LEAK.test(r.body) || LEAK.test(r.headers));
    assert.deepEqual(leaks, [], 'no request carries a body mark');
  } finally {
    await browser.close();
    server.kill();
  }
});

/* GD, 2026-12-17: the privacy words. Setup from the start on a fresh phone, as a person does it: the words show by
   themselves at "You're set", close with one button, open again from Today and from Settings, and nothing typed or
   chosen goes anywhere but the weather's own town finder. */
const PRIVACY = [
  'Your things stay on your phone.',
  "What you tell TruDaze (your name, your marks, your choices) is kept on your phone, and nowhere else. We can't see it. Nobody can.",
  'The internet is only the road.',
  "When you ask for today's weather or your calendar, TruDaze goes out, gets the answer, and brings it back to your phone, like a phone call uses the lines without the lines keeping the call.",
  'What that gives you: nothing about you sits on our computers to be hacked, sold or lost. The one exception: if you allow your calendar and mail, we keep the key that opens it, locked so only your phone can open it, and two taps in Settings delete it.',
  'If you left your email for our early list, we keep it only to tell you when TruDaze opens.',
];
const PLACE = { results: [{ name: 'Fairbury', admin1: 'Illinois', country_code: 'US', country: 'United States', latitude: 40.7473, longitude: -88.5148 }] };

test('A9 in a real browser, setup and the privacy words send nothing that was typed or chosen', { skip, timeout: 60000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4400 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_DEMO: '1', TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices['iPhone 15'] });
    const page = await ctx.newPage();
    const reqs = [];
    const errors = [];
    page.on('request', (r) => reqs.push({ url: r.url(), body: r.postData() || '', headers: JSON.stringify(r.headers()) }));
    page.on('pageerror', (e) => errors.push(e.message));
    await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(/geocoding/.test(r.request().url()) ? PLACE : /open-meteo/.test(r.request().url()) ? WEATHER : {}) }));
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
    const NAME = 'Zqname';
    const words = async () => (await page.$$eval('#privacy .pv-words p', (ps) => ps.map((p) => p.textContent.replace(/\s+/g, ' ').trim())));
    await page.goto(`http://localhost:${port}/app/`);
    await page.click('#s-welcome >> text=Start');
    await page.click('#setup-lock');
    await page.fill('#name', NAME);
    await page.click('#name-next');
    await page.fill('#town-words', 'Fairbury');
    await page.click('#town-find');
    await page.click('#town-choices >> text="Fairbury, Illinois"');
    await page.click('#town-next');
    assert.equal(await page.isVisible('#privacy'), false, 'not before the end');
    await page.click('#allow-save');
    assert.equal(await page.isVisible('#privacy'), true, 'shown by itself at You are set');
    assert.deepEqual(await words(), PRIVACY);
    await page.click('#privacy-close');
    assert.equal(await page.isVisible('#privacy'), false);
    await page.click('#finish');
    await page.click('#privacy-today');
    assert.equal(await page.isVisible('#privacy'), true, 'opens from Today');
    await page.click('#privacy-close');
    await page.click('#s-today [data-go="settings"]');
    await page.click('#privacy-settings');
    assert.equal(await page.isVisible('#privacy'), true, 'opens from Settings');
    await page.click('#privacy-close');
    assert.equal(await page.isVisible('#privacy'), false);
    await page.click('#s-settings >> text=Back to today');
    await page.click('#again');
    for (const b of ['#lock-next', '#name-next', '#town-next', '#allow-save']) await page.click(b);
    assert.equal(await page.isVisible('#privacy'), false, 'by itself only once');
    assert.deepEqual(errors, []);
    const ours = reqs.filter((r) => r.url.startsWith(`http://localhost:${port}/api/`));
    assert.ok(ours.length >= 1, 'our own server was asked');
    for (const r of reqs) assert.doesNotMatch(decodeURIComponent(r.url) + r.body + r.headers, new RegExp(NAME), 'the name goes nowhere');
    for (const r of ours) assert.doesNotMatch(decodeURIComponent(r.url) + r.body, /Fairbury|Illinois|40\.7|88\.5|allow|calendar|events/i, 'our server gets no town and no choice');
    for (const r of reqs.filter((x) => /Fairbury/.test(decodeURIComponent(x.url)))) assert.match(new URL(r.url).host, /^geocoding-api\.open-meteo\.com$/, 'the typed town goes only to the weather\'s town finder');
  } finally {
    await browser.close();
    server.kill();
  }
});

/* GD, 2026-12-19: "Build the calendar link." On an emulated iPhone: Settings, Add my calendar by link, paste, Save;
   today's events show on the Today screen; the link is kept on the phone only and travels only in the body of the
   request to our own /api/mycal; Remove takes it off the phone. Our /api/mycal runs for real, in this process, with a
   made-up calendar standing in for the calendar's own host, so nothing leaves this machine. */
const mycalHandler = (await import('../api/mycal.js')).default;
function sampleIcsForToday(tz) {
  const ymd = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: tz }).replace(/-/g, '');
  const today = ymd(Date.now()), tomorrow = ymd(Date.now() + 864e5);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0',
    'BEGIN:VEVENT', 'UID:s1', 'SUMMARY:Sample morning walk', 'LOCATION:Sample Park', `DTSTART;TZID=Central Standard Time:${today}T090000`, 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:s2', 'SUMMARY:Sample all-day', `DTSTART;VALUE=DATE:${today}`, 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:s3', 'SUMMARY:Sample tomorrow', `DTSTART;TZID=Central Standard Time:${tomorrow}T090000`, 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
}

test('A14 on an iPhone, the calendar link is saved on the phone, shows the events for today, and can be removed', { skip, timeout: 60000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4400 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  const LINK = 'https://calendar.example/owa/calendar/sample-zq77/calendar.ics';
  const realFetch = globalThis.fetch;
  const calendarAsked = [];
  globalThis.fetch = async (url) => { calendarAsked.push(String(url)); return { ok: true, headers: { get: () => null }, text: async () => sampleIcsForToday('America/Chicago') }; };
  try {
    const ctx = await browser.newContext({ ...devices['iPhone 15'], timezoneId: 'America/Chicago' });
    const page = await ctx.newPage();
    const reqs = [];
    const errors = [];
    page.on('request', (r) => reqs.push({ url: r.url(), body: r.postData() || '', headers: JSON.stringify(r.headers()) }));
    page.on('pageerror', (e) => errors.push(e.message));
    await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(/open-meteo/.test(r.request().url()) ? WEATHER : {}) }));
    await ctx.route(`http://localhost:${port}/api/mycal`, async (r) => {
      const q = r.request();
      const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b || ''; } };
      await mycalHandler({ method: q.method(), url: new URL(q.url()).pathname, headers: { ...q.headers(), host: `localhost:${port}` }, body: JSON.parse(q.postData() || '{}') }, res);
      await r.fulfill({ status: res.statusCode, headers: res.headers, body: res.body });
    });
    await page.addInitScript(() => { if (!localStorage.getItem('tdz-setup')) localStorage.setItem('tdz-setup', JSON.stringify({ name: 'Test', town: { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 }, done: true })); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
    await page.goto(`http://localhost:${port}/app/`);
    await page.click('#must-lock');
    await page.click('#s-today [data-go="settings"]');
    assert.match(await page.textContent('#mycal-state'), /Not added/);
    await page.click('#mycal-open');
    assert.equal(await page.isVisible('#mycal-on'), false);
    /* Something that is not a link: said plainly, nothing kept. */
    await page.fill('#mycal-link', 'hello');
    await page.click('#mycal-save');
    assert.match(await page.textContent('#note'), /That is not a calendar link\./);
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-mycal')), null);
    /* The real link: checked, kept on the phone, and today's events are on the Today screen. */
    await page.fill('#mycal-link', LINK);
    await page.click('#mycal-save');
    await page.waitForSelector('#s-today:not([hidden])');
    assert.match(await page.textContent('#note'), /Saved\. Your calendar shows on your Today screen\./);
    const cal = await page.textContent('#cal');
    assert.match(cal, /All daySample all-day/);
    assert.match(cal, /9:00 AMSample morning walkSample Park/);
    assert.doesNotMatch(cal, /Sample tomorrow/, 'today only');
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-mycal')), LINK);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tdz-setup')).allow.calendar), true, 'adding the link turns the calendar on');
    /* Opened again later: read again (nothing kept on our side), shown again. */
    await page.reload();
    await page.click('#unlock');
    await page.waitForFunction(() => /Sample morning walk/.test(document.getElementById('cal').textContent));
    /* Remove: off the phone, and the calendar card offers the link again. */
    await page.click('#s-today [data-go="settings"]');
    assert.match(await page.textContent('#mycal-state'), /saved on this phone/);
    await page.click('#mycal-open');
    assert.equal(await page.isVisible('#mycal-on'), true);
    await page.click('#mycal-remove');
    assert.match(await page.textContent('#note'), /Removed from this phone\. To turn the link off for good, choose Unpublish in Outlook\./);
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-mycal')), null);
    await page.click('#s-mycal >> text=Back to my day');
    assert.match(await page.textContent('#cal'), /Add my calendar by link/);
    assert.doesNotMatch(await page.textContent('#cal'), /Sample morning walk/);
    assert.deepEqual(errors, []);
    /* Where the link went: only in the body of a POST to our own /api/mycal, never in an address, never elsewhere. */
    const carrying = reqs.filter((r) => (decodeURIComponent(r.url) + r.body + r.headers).includes('sample-zq77'));
    assert.ok(carrying.length >= 2, 'checked once on Save, read again on opening');
    for (const r of carrying) {
      assert.equal(r.url, `http://localhost:${port}/api/mycal`);
      assert.equal(JSON.parse(r.body).link, LINK);
    }
    assert.ok(calendarAsked.length >= 2 && calendarAsked.every((u) => u === LINK), 'our server asked only the calendar itself');
  } finally {
    globalThis.fetch = realFetch;
    await browser.close();
    server.kill();
  }
});

/* GD, 2026-12-19: "Wording yes redraw map." On the narrowest iPhone sold today and on an iPhone 15: every spot of the
   approved map, front and back, is drawn 56 points or more each way, is the thing a finger lands on at its middle, and
   one tap marks it under its approved name. */
test('the approved body map on an iPhone: every spot is 56 points or more each way and tappable, front and back', { skip, timeout: 90000 }, async () => {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4400 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_DEMO: '1', TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  const lib = { self: {} };
  (await import('node:vm')).runInNewContext((await import('node:fs')).readFileSync(new URL('../src/app/lib.js', import.meta.url), 'utf8'), lib);
  const B = lib.self.TDZ.Body;
  try {
    for (const phone of [{ ...devices['iPhone SE'], viewport: { width: 375, height: 667 } }, devices['iPhone 15']]) {
      const ctx = await browser.newContext({ ...phone, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(/open-meteo/.test(r.request().url()) ? WEATHER : {}) }));
      await page.addInitScript(() => { if (!localStorage.getItem('tdz-setup')) localStorage.setItem('tdz-setup', JSON.stringify({ name: 'Test', town: { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 }, calendar: 'skipped', email: 'skipped', done: true })); });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('WebAuthn.enable');
      await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
      await page.goto(`http://localhost:${port}/app/`);
      await page.click('#must-lock');
      await page.click('#bodycard >> text=Mark where');
      for (const side of ['front', 'back']) {
        await page.click(`#view-${side}`);
        const ids = [...B.FIGURE[side]].map((z) => z.id);
        assert.deepEqual(await page.$$eval('#figure [data-zone]', (zs) => zs.map((z) => z.getAttribute('data-zone'))), ids);
        for (const id of ids) {
          const z = page.locator(`#figure [data-zone="${id}"]`);
          await z.scrollIntoViewIfNeeded();
          const r = await z.evaluate((g) => { const b = g.getBoundingClientRect(); const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { w: b.width, h: b.height, hit: hit && hit.closest('[data-zone]') ? hit.closest('[data-zone]').getAttribute('data-zone') : '' }; });
          const where = `${phone.viewport.width}pt ${side} ${id}`;
          assert.ok(r.w >= 56 && r.h >= 56, `${where} is ${r.w.toFixed(1)} x ${r.h.toFixed(1)} points`);
          assert.equal(r.hit, id, `${where}: a finger on its middle lands on it`);
          assert.equal(await z.getAttribute('aria-label'), B.labelOf('spots', id));
          await z.tap();
          assert.equal(await page.getAttribute(`#figure [data-zone="${id}"]`, 'aria-pressed'), 'true', `${where} marks on one tap`);
          assert.match(await page.textContent('#spots-list'), new RegExp(B.labelOf('spots', id).replace(/[()]/g, '\\$&')));
          await page.locator(`#figure [data-zone="${id}"]`).tap();
          assert.equal(await page.getAttribute(`#figure [data-zone="${id}"]`, 'aria-pressed'), 'false', `${where} clears on a second tap`);
        }
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
});
