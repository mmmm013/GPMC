/* node --test tests/*.test.mjs : "Your apps, one at a time" in a real browser, on an emulated iPhone 13 and Pixel 7
   (Chromium with each phone's screen and user agent; its pretend face-or-fingerprint reader opens the lock). Walks
   every card with Yes and Skip and Back, leaves in the middle and comes back, checks a calendar Yes reaches that
   calendar's link step and is added only once the link works, and that nothing errors. Skipped where Playwright is
   not installed. Outside services get a pretend reply, so nothing leaves this machine.
   Set TDZ_SHOTS=<folder> to save one screenshot per phone (deviceScaleFactor 1). */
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

const mycalHandler = (await import('../api/mycal.js')).default;
const WEATHER = { current: { temperature_2m: 31, weather_code: 3 }, daily: { time: ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], weather_code: [3, 0, 71, 2], temperature_2m_max: [38, 41, 33, 36], temperature_2m_min: [24, 27, 20, 22], precipitation_probability_max: [10, 0, 60, 15] } };
function icsForToday(tz) {
  const d = new Date().toLocaleDateString('en-CA', { timeZone: tz }).replace(/-/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:z1', 'SUMMARY:Zq sample visit', `DTSTART;VALUE=DATE:${d}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

async function walk(deviceName, expect) {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4400 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  const LINK = 'https://calendar.example/published/zq-apps-77/calendar.ics';
  const realFetch = globalThis.fetch;
  let calendarWorks = false;
  globalThis.fetch = async () => (calendarWorks ? { ok: true, headers: { get: () => null }, text: async () => icsForToday('America/Chicago') } : { ok: false });
  try {
    const ctx = await browser.newContext({ ...devices[deviceName], deviceScaleFactor: 1, timezoneId: 'America/Chicago' });
    const page = await ctx.newPage();
    const reqs = [], errors = [];
    page.on('request', (r) => reqs.push({ url: r.url(), body: r.postData() || '' }));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(/open-meteo/.test(r.request().url()) ? WEATHER : {}) }));
    await ctx.route(`http://localhost:${port}/api/mycal`, async (r) => {
      const q = r.request();
      const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b || ''; } };
      await mycalHandler({ method: q.method(), url: '/api/mycal', headers: { ...q.headers(), host: `localhost:${port}` }, body: JSON.parse(q.postData() || '{}') }, res);
      await r.fulfill({ status: res.statusCode, headers: res.headers, body: res.body });
    });
    await page.addInitScript(() => { if (!localStorage.getItem('tdz-setup')) localStorage.setItem('tdz-setup', JSON.stringify({ name: 'Test', town: { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 }, done: true, doneAt: Date.now() })); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
    const visible = (sel) => page.isVisible(sel);
    const onCard = async (n, q) => {
      await page.waitForSelector('#s-apps:not([hidden])');
      assert.equal(await page.textContent('#apps-step'), `${n} of ${expect.order.length}`);
      assert.equal(await page.textContent('#apps-q'), q);
      for (const id of ['#apps-yes', '#apps-skip', '#apps-back']) {
        const b = await page.locator(id).boundingBox();
        assert.ok(b.height >= 56 && b.width >= 56, `${id} is ${b.height} points tall`);
      }
    };
    const Q = { apple: 'Do you use Apple Calendar?', google: 'Do you use Google Calendar?', outlook: 'Do you use Outlook Calendar?', other: 'Do you follow another calendar?' };
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('tdz-apps') || 'null'));

    await page.goto(`http://localhost:${port}/app/`);
    await page.click('#must-lock');
    /* After setup: the card on Today. */
    await page.waitForSelector('#apps-card:not([hidden])');
    assert.equal(await page.textContent('#apps-card-words'), `${expect.order.length} quick questions. About a minute.`);
    await page.click('#apps-card-go');
    const [first, second] = expect.order;
    await onCard(1, Q[first]);
    if (process.env.TDZ_SHOTS) await page.screenshot({ path: join(process.env.TDZ_SHOTS, `apps-${deviceName.replace(/\s+/g, '-')}.png`) });
    /* Back on the first card goes back where it came from. */
    await page.click('#apps-back');
    await page.waitForSelector('#s-today:not([hidden])');
    await page.click('#apps-card-go');
    await onCard(1, Q[first]);
    /* Yes: that calendar's own steps, on the calendar-link screen. */
    await page.click('#apps-yes');
    await page.waitForSelector('#s-mycal:not([hidden])');
    assert.equal(await visible('#mycal-app'), true);
    assert.match(await page.textContent('#mycal-app-steps'), expect.firstSteps);
    assert.equal(await visible('#mycal-outlook'), false);
    assert.equal(await visible('#mycal-back-apps'), true);
    assert.equal(await visible('#mycal-today'), false);
    /* Leave on the link step (the phone reloads the app while they copy the link), and come back to it. */
    await page.reload();
    await page.click('#unlock');
    await page.waitForSelector('#s-mycal:not([hidden])');
    assert.equal(await visible('#mycal-app'), true, 'back on the same link step');
    assert.match(await page.textContent('#mycal-app-steps'), expect.firstSteps);
    /* A link that does not work is not "added". */
    await page.fill('#mycal-link', LINK);
    await page.click('#mycal-save');
    await page.waitForFunction(() => /That link did not work/.test(document.getElementById('note').textContent));
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-mycal')), null);
    assert.notEqual((await stored()).ans[first], 'yes');
    /* Back from the link step: the same card, not added. */
    await page.click('#mycal-back-apps');
    await onCard(1, Q[first]);
    assert.equal(await visible('#apps-added'), false);
    /* Yes, and a link that works: added for real, then the next card. */
    calendarWorks = true;
    await page.click('#apps-yes');
    await page.fill('#mycal-link', LINK);
    await page.click('#mycal-save');
    await onCard(2, Q[second]);
    assert.match(await page.textContent('#note'), new RegExp(`Added\\. Today.s events from ${expect.firstName} show on your Today screen\\.`));
    assert.equal(await page.evaluate(() => localStorage.getItem('tdz-mycal')), LINK);
    assert.equal((await stored()).ans[first], 'yes');
    /* Back to card 1: it says added. Then on. */
    await page.click('#apps-back');
    await onCard(1, Q[first]);
    assert.equal(await visible('#apps-added'), true);
    await page.click('#apps-skip');
    assert.equal((await stored()).ans[first], 'yes', 'Skip never undoes an added calendar');
    await onCard(2, Q[second]);
    /* Skip the second. */
    await page.click('#apps-skip');
    await onCard(3, Q[expect.order[2]]);
    /* Stop in the middle: Today says where they stopped, and picks up there. */
    await page.click('#apps-stop');
    await page.waitForSelector('#s-today:not([hidden])');
    assert.equal(await page.textContent('#apps-card-words'), `You stopped at 3 of ${expect.order.length}. Pick up where you left off.`);
    assert.equal(await page.textContent('#apps-card-go'), 'Pick up where I left off');
    await page.waitForFunction(() => /Zq sample visit/.test(document.getElementById('cal').textContent), null, { timeout: 15000 });
    /* Leave the app altogether and come back: the place is kept. */
    await page.reload();
    await page.click('#unlock');
    await page.waitForSelector('#s-today:not([hidden])');
    await page.click('#apps-card-go');
    await onCard(3, Q[expect.order[2]]);
    /* The rest: Yes shows each one's steps (Outlook's are the approved ones), Back, then Skip. */
    for (let i = 2; i < expect.order.length; i++) {
      const id = expect.order[i];
      await onCard(i + 1, Q[id]);
      await page.click('#apps-yes');
      await page.waitForSelector('#s-mycal:not([hidden])');
      if (id === 'outlook') {
        assert.equal(await visible('#mycal-outlook'), true);
        assert.equal(await visible('#mycal-app'), false);
        assert.match(await page.textContent('#mycal-lede'), /Paste the ICS link from your Outlook calendar/);
      } else {
        assert.equal(await visible('#mycal-app'), true);
        assert.match(await page.textContent('#mycal-app-steps'), /Subscribe/);
      }
      assert.equal(await visible('#mycal-replace'), true, 'says plainly that one link is kept');
      await page.click('#mycal-back-apps');
      await onCard(i + 1, Q[id]);
      await page.click('#apps-skip');
    }
    /* All done. */
    await page.waitForSelector('#s-apps-done:not([hidden])');
    assert.equal(await page.textContent('#apps-done-words'), `Added: ${expect.firstName}. Today’s events show on your Today screen.`);
    await page.click('#apps-done-back');
    await onCard(expect.order.length, Q[expect.order[expect.order.length - 1]]);
    await page.click('#apps-skip');
    await page.click('#apps-finish');
    await page.waitForSelector('#s-today:not([hidden])');
    assert.equal(await visible('#apps-card'), false, 'all answered: off Today');
    await page.click('#s-today [data-go="settings"]');
    assert.equal(await page.textContent('#apps-open'), 'Go through my apps again');
    /* Reached from Settings: starts again at 1; Back on it goes back to Settings. */
    await page.click('#apps-open');
    await onCard(1, Q[first]);
    await page.click('#apps-back');
    await page.waitForSelector('#s-settings:not([hidden])');
    /* The calendar-link screen from Settings is exactly as before. */
    await page.click('#mycal-open');
    assert.equal(await visible('#mycal-app'), false);
    assert.equal(await visible('#mycal-outlook'), true);
    assert.equal(await visible('#mycal-today'), true);
    assert.equal(await visible('#mycal-back-apps'), false);
    assert.deepEqual(errors, []);
    /* Nothing about the answers goes anywhere: the only thing sent is the link, in the body, to our own /api/mycal. */
    for (const r of reqs) assert.doesNotMatch(decodeURIComponent(r.url) + r.body, /tdz-apps|"ans"|Do you use/);
    for (const r of reqs.filter((x) => (x.url + x.body).includes('zq-apps-77'))) assert.equal(r.url, `http://localhost:${port}/api/mycal`);
  } finally {
    globalThis.fetch = realFetch;
    await browser.close();
    server.kill();
  }
}

test('apps on an iPhone 13: Apple Calendar first, every card with Yes, Skip and Back, picked up where it was left', { skip, timeout: 180000 }, () =>
  walk('iPhone 13', { order: ['apple', 'google', 'outlook', 'other'], firstName: 'Apple Calendar', firstSteps: /Public Calendar.*Share Link/ }));

test('apps on a Pixel 7: Google Calendar first, every card with Yes, Skip and Back, picked up where it was left', { skip, timeout: 180000 }, () =>
  walk('Pixel 7', { order: ['google', 'outlook', 'other'], firstName: 'Google Calendar', firstSteps: /Chrome.*Desktop site.*Secret address in iCal format/ }));
