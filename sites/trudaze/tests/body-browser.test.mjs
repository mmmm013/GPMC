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
const LEAK = /Zq own words|tdz-body|neck|knee|shin|thigh|shoulder|upper-back|lower-back|jaw|stiff|tired|headache|dizzy|sleep|stomach|rough|medicine|stretched|food|quiet time|"spots"|"sym"|"help"/i;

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
    for (const z of ['neck', 'knee-l', 'shin-l', 'jaw']) await page.click(`#figure [data-zone="${z}"]`);
    await page.click('#figure [data-zone="jaw"]');  /* tap again: cleared */
    await page.click('#view-back');
    await page.click('#figure [data-zone="upper-back"]');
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
    assert.deepEqual([day.rough, day.spots, day.sym, day.help], [true, ['neck', 'knee-l', 'shin-l', 'upper-back'], ['pain', 'stiff', 'tired', 'dizzy', ownId], ['food']]);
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
