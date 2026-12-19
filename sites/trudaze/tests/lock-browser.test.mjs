/* node --test tests/*.test.mjs : the face-or-fingerprint lock never sends anyone to a sign-in sheet (GD, 2026-12-19,
   after his iPhone showed "Scan QR Code ... sign in to trudaze.com": "It cannot be like this for others.").
   On an emulated iPhone 13 (Chromium with the phone's screen and user agent, and a pretend face-or-fingerprint reader
   built into the phone: transport 'internal'). Proves:
   (a) set up, lock, unlock: it opens, and the lock asks only for this phone's key;
   (b) a phone that holds no TruDaze key lands on "This phone needs its key" and gets in with one tap;
   (c) cancelling the face check lands on the same screen, not a dead end;
   (d) every request for a key names this phone's key only: never the cross-device (hybrid, QR) path;
   (e) a phone with no face or fingerprint set up gets the recorded steps and Try again, never a sheet.
   Skipped where Playwright is not installed. Outside services get a pretend reply, so nothing leaves this machine. */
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

const SETUP = { name: 'Test', town: { label: 'Normal, Illinois', lat: 40.5142, lon: -88.9906 }, done: true, doneAt: 1 };

/* Every navigator.credentials call is written down (on this phone's own storage, so it survives a reload) before it runs. */
function recorder() {
  const c = navigator.credentials;
  const keep = (kind, o) => {
    const p = o && o.publicKey || {};
    const row = { kind, rpId: p.rpId || (p.rp && p.rp.id) || null, hints: p.hints || null,
      allow: (p.allowCredentials || []).map((d) => ({ transports: d.transports || null })),
      attachment: p.authenticatorSelection && p.authenticatorSelection.authenticatorAttachment || null,
      residentKey: p.authenticatorSelection && p.authenticatorSelection.residentKey || null };
    const all = JSON.parse(localStorage.getItem('zz-calls') || '[]'); all.push(row); localStorage.setItem('zz-calls', JSON.stringify(all));
  };
  const get = c.get.bind(c), create = c.create.bind(c);
  c.get = (o) => { keep('get', o); return get(o); };
  c.create = (o) => { keep('create', o); return create(o); };
}

async function phone(t, { noFace = false, device = 'iPhone 13' } = {}) {
  const chromium = pw.chromium || pw.default.chromium;
  const devices = pw.devices || pw.default.devices;
  const port = 4900 + Math.floor(Math.random() * 500);
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['dev/app-server.mjs'], { cwd, env: { ...process.env, PORT: String(port), TRUDAZE_INSECURE_COOKIES: '1', TRUDAZE_SECRET: 'local-test-secret-not-for-production-0123456789' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => server.stdout.once('data', ok));
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); server.kill(); });
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, timezoneId: 'America/Chicago' });
  await ctx.route((u) => !u.href.startsWith(`http://localhost:${port}/`), (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => { if (!localStorage.getItem('tdz-setup')) localStorage.setItem('tdz-setup', s); }, JSON.stringify(SETUP));
  await page.addInitScript(recorder);
  if (noFace) await page.addInitScript(() => { PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () => Promise.resolve(false); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
  const url = `http://localhost:${port}/app/`;
  const on = (name) => page.waitForSelector(`#s-${name}:not([hidden])`);
  const calls = () => page.evaluate(() => JSON.parse(localStorage.getItem('zz-calls') || '[]'));
  const keysOnPhone = async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
  return { page, cdp, authenticatorId, url, on, calls, keysOnPhone, errors };
}

/* (d) The one rule every request must keep. */
function onlyThisPhone(calls) {
  const gets = calls.filter((c) => c.kind === 'get');
  for (const g of gets) {
    assert.equal(g.rpId, 'localhost', 'the RP ID is the site it runs on');
    assert.deepEqual(g.hints, ['client-device']);
    assert.ok(g.allow.length > 0, 'names a key, never an open "any passkey" sheet');
    for (const a of g.allow) assert.deepEqual(a.transports, ['internal'], 'this phone only: no hybrid, no QR');
  }
  for (const c of calls.filter((x) => x.kind === 'create')) {
    assert.equal(c.attachment, 'platform'); assert.equal(c.residentKey, 'required'); assert.deepEqual(c.hints, ['client-device']);
    assert.equal(c.rpId, 'localhost');
  }
  const all = JSON.stringify(calls);
  assert.doesNotMatch(all, /hybrid|cross-platform/);
  return gets.length;
}

test('(a)+(d) set up, lock, unlock on an iPhone: opens with the face, asking only for this phone\u2019s key', { skip }, async (t) => {
  const p = await phone(t);
  await p.page.goto(p.url);
  await p.on('mustlock');
  await p.page.click('#must-lock');
  await p.on('today');
  assert.equal((await p.keysOnPhone()).length, 1, 'one key, made on this phone');
  assert.equal((await p.keysOnPhone())[0].isResidentCredential, true, 'kept by the phone itself');
  await p.page.reload();
  await p.on('lock');
  assert.match(await p.page.textContent('#s-lock'), /No password, ever\./);
  await p.page.click('#unlock');
  await p.on('today');
  assert.ok(onlyThisPhone(await p.calls()) >= 1);
  assert.deepEqual(p.errors, []);
});

test('(b)+(d) a phone with no TruDaze key lands on "This phone needs its key" and gets in with one tap', { skip }, async (t) => {
  const p = await phone(t);
  /* The lock names a key this phone does not hold (as on GD's iPhone: "You don't have any passkeys saved for this website"). */
  await p.page.addInitScript(() => { if (!localStorage.getItem('tdz-lock')) localStorage.setItem('tdz-lock', JSON.stringify([{ id: btoa('a-key-on-no-phone-here'), name: 'Face or fingerprint on this device', role: 'primary', kind: 'platform' }])); });
  await p.page.goto(p.url);
  await p.on('lock');
  await p.page.click('#unlock');
  await p.on('needkey');
  assert.equal(await p.page.textContent('#needkey-title'), 'This phone needs its key.');
  assert.match(await p.page.textContent('#s-needkey'), /Tap to set it up with your face or fingerprint\..*No password, ever\./);
  const b = await p.page.locator('#needkey-go').boundingBox();
  assert.ok(b.height >= 56, `the button is ${b.height} points tall`);
  assert.equal(await p.page.isVisible('#needkey-backup'), false);
  await p.page.click('#needkey-go');   /* one tap */
  await p.on('today');
  assert.equal((await p.keysOnPhone()).length, 1);
  const saved = await p.page.evaluate(() => JSON.parse(localStorage.getItem('tdz-lock')));
  assert.equal(saved.length, 1, 'the old key that was not on this phone is replaced, not kept beside it');
  /* And from then on the face opens it straight away. */
  await p.page.reload();
  await p.on('lock');
  await p.page.click('#unlock');
  await p.on('today');
  onlyThisPhone(await p.calls());
  assert.deepEqual(p.errors, []);
});

test('(c)+(d) cancelling the face check lands on the same helpful screen, then one tap gets in', { skip }, async (t) => {
  const p = await phone(t);
  await p.page.goto(p.url);
  await p.page.click('#must-lock');
  await p.on('today');
  await p.page.reload();
  await p.on('lock');
  await p.cdp.send('WebAuthn.setUserVerified', { authenticatorId: p.authenticatorId, isUserVerified: false });  /* the face check is cancelled */
  await p.page.click('#unlock');
  await p.on('needkey');
  await p.cdp.send('WebAuthn.setUserVerified', { authenticatorId: p.authenticatorId, isUserVerified: true });
  await p.page.click('#needkey-go');
  await p.on('today');
  /* The same phone, the same person: the new key replaces the old one in the phone's Passwords, no pile of copies. */
  assert.equal((await p.keysOnPhone()).length, 1);
  await p.page.reload();
  await p.page.click('#unlock');
  await p.on('today');
  onlyThisPhone(await p.calls());
  assert.deepEqual(p.errors, []);
});

test('(e) no face or fingerprint set up at all: the recorded steps and Try again, never a sheet', { skip }, async (t) => {
  const p = await phone(t, { noFace: true });
  await p.page.addInitScript(() => { if (!localStorage.getItem('tdz-lock')) localStorage.setItem('tdz-lock', JSON.stringify([{ id: btoa('x'), name: 'p', role: 'primary', kind: 'platform' }])); });
  await p.page.goto(p.url);
  await p.cdp.send('WebAuthn.setUserVerified', { authenticatorId: p.authenticatorId, isUserVerified: false });
  await p.page.click('#unlock');
  await p.on('needkey');
  await p.page.waitForSelector('#needkey-nolock:not([hidden])');
  assert.equal(await p.page.isVisible('#needkey-go'), false);
  assert.match(await p.page.textContent('#needkey-nolock'), /iPhone:.*Face ID &? ?.*turn it on/s);
  assert.equal(await p.page.isVisible('#needkey-again'), true);
  onlyThisPhone(await p.calls());
});

/* GD, 2026-12-19, "Yes add that line": where to save the key, on an iPhone only (decided from the user agent). */
const SAVE_LINE = 'On iPhone, if it asks where to save it, choose Passwords, not Chrome or Google.';
for (const [device, shown] of [['iPhone 13', true], ['Pixel 7', false]]) {
  test(`(f) the "choose Passwords" line ${shown ? 'shows' : 'does not show'} on ${device}, on every screen that makes the key`, { skip }, async (t) => {
    const p = await phone(t, { device });
    await p.page.addInitScript(() => { if (!localStorage.getItem('tdz-lock')) localStorage.setItem('tdz-lock', JSON.stringify([{ id: btoa('not-here'), name: 'p', role: 'primary', kind: 'platform' }])); });
    await p.page.goto(p.url);
    await p.page.click('#unlock');
    await p.on('needkey');
    assert.equal(await p.page.isVisible('#s-needkey .iphone-save'), shown);
    assert.equal(await p.page.textContent('#s-needkey .iphone-save'), SAVE_LINE);
    for (const id of ['#s-mustlock', '#s-step1']) {
      assert.equal(await p.page.evaluate((sel) => document.querySelector(sel + ' .iphone-save').hidden, id), !shown, id);
      assert.equal(await p.page.textContent(id + ' .iphone-save'), SAVE_LINE);
    }
  });
}
test('(f) the help topic about the lock carries the same line', async () => {
  const { readFileSync } = await import('node:fs');
  const g = readFileSync(new URL('../src/help/guide.html', import.meta.url), 'utf8');
  const topic = g.slice(g.indexOf('<h2>Private. Only you get in.</h2>'), g.indexOf('<h2>Help</h2>'));
  assert.ok(topic.includes(SAVE_LINE));
});
