/* End-to-end walk of the panel at iPhone 13 size, against the local demo server
   (`npm run dev`, pretend accounts). Usage:
     BASE=http://localhost:4173 SHOTS=/some/dir node tests/panel.e2e.mjs
   PLAYWRIGHT_MODULE and CHROME may point at a local Playwright and Chrome. */
import assert from 'node:assert/strict';

const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { chromium, devices } = pw.default || pw;
const BASE = process.env.BASE || 'http://localhost:4173';
const SHOTS = process.env.SHOTS || '.';
const launch = { headless: true, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) };

const browser = await chromium.launch(launch);
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const noSideScroll = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
const where = () => page.textContent('#where');
const steps = [];
const ok = (s) => { steps.push(s); console.log('ok -', s); };

/* 1. The marketing page is unchanged and still has its waitlist. */
await page.goto(`${BASE}/`);
assert.ok(await page.isVisible('#wl-top'));
assert.match(await page.textContent('h1'), /Your personal control panel/);
await shot('01-home'); await noSideScroll(); ok('home page and waitlist unchanged');
for (const p of ['/help', '/christmas']) { const r = await page.goto(`${BASE}${p}`); assert.equal(r.status(), 200, p); }
ok('help and christmas pages still served');

/* 2. Signed out: one thing to do, sign in. */
await page.goto(`${BASE}/app/`);
await page.waitForSelector('#s-signin:not([hidden])');
assert.equal(await where(), 'Sign in');
assert.match(await page.textContent('#day'), /day,/);
await shot('02-signin'); await noSideScroll(); ok('signed-out panel shows sign-in, day, and time');

/* 3. Today: people, not newsletters. */
await page.goto(`${BASE}/api/auth/demo`);
await page.waitForSelector('#s-today:not([hidden])');
const names = await page.$$eval('.person .name', (els) => els.map((e) => e.textContent));
assert.ok(names.includes('Caden Brooks') && names.includes('Jo Miller') && names.includes('Sam Ortiz'), names.join());
assert.ok(names.some((n) => /Patel/.test(n)));
assert.ok(!names.some((n) => /Big Store|City Water/.test(n)), 'machines filtered out');
assert.ok(!(await page.content()).match(/\bRay\b/));
await shot('03-today'); await noSideScroll(); ok(`Today lists ${names.length} people, newsletters filtered`);

/* 4. Say it -> preview -> Not yet discards. */
await page.click('button.say');
assert.equal(await where(), 'Say what you want done');
assert.ok(await page.isVisible('#mic'));
await page.fill('#said', 'Tell Caden yes, Wednesday at 9.');
await shot('04-say');
await page.click('#makedraft');
await page.waitForSelector('#s-preview:not([hidden])');
assert.equal(await page.textContent('#pv-to'), 'Caden Brooks');
assert.equal(await page.textContent('#pv-body'), 'Yes, Wednesday at 9.');
assert.match(await page.textContent('#pv-from'), /business email/);
assert.equal(await page.textContent('.promise'), 'Nothing goes out until you say yes.');
await shot('05-preview'); await noSideScroll(); ok('draft preview: to Caden, from business email, his words');
await page.click('#notyet');
await page.waitForSelector('#s-today:not([hidden])');
assert.match(await page.textContent('#note'), /Nothing was sent/);
ok('Not yet discards; nothing sent');

/* 5. Yes sends. */
await page.click('button.say');
await page.fill('#said', 'Tell Caden yes, Wednesday at 9.');
await page.click('#makedraft');
await page.waitForSelector('#s-preview:not([hidden])');
await page.click('#yes');
await page.waitForSelector('#s-sent:not([hidden])');
assert.equal(await page.textContent('#sentmsg'), 'Sent to Caden Brooks.');
await shot('06-sent'); ok('Yes sends and says so');

/* 6. A card's own button: reply to the doctor's office. */
await page.click('#s-sent [data-go="today"]');
await page.click('.person:has-text("Patel") button');
assert.match(await page.textContent('#for'), /Patel/);
await page.fill('#said', 'yes, I will be there Thursday at 2:30');
await page.click('#makedraft');
await page.waitForSelector('#s-preview:not([hidden])');
assert.equal(await page.textContent('#pv-body'), 'Yes, I will be there Thursday at 2:30.');
await page.click('#notyet');
ok('card button drafts to that person');

/* 7. A name not in today's list -> "Who is it for?" */
await page.click('button.say');
await page.fill('#said', 'Tell Morgan thanks for the photos');
await page.click('#makedraft');
await page.waitForSelector('#s-who:not([hidden])');
assert.match(await page.textContent('#whoq'), /don't see Morgan/);
await shot('07-who');
await page.click('#choices button:has-text("Sam Ortiz")');
await page.waitForSelector('#s-preview:not([hidden])');
assert.equal(await page.textContent('#pv-body'), 'Thanks for the photos.');
assert.match(await page.textContent('#pv-from'), /Gmail/);
await page.click('#notyet');
ok('unknown name asks who, then drafts from the right account (Gmail)');

/* 8. Settings, then disconnect and delete everything. */
await page.click('nav [data-go="settings"]');
assert.equal(await page.$$eval('#accounts li', (l) => l.length), 2);
await shot('08-settings'); await noSideScroll(); ok('settings lists both accounts');
await page.click('#s-settings .btn.danger');
assert.equal(await where(), 'Delete everything?');
await shot('09-confirm');
await page.click('#deleteall');
await page.waitForSelector('#s-deleted:not([hidden])');
await shot('10-deleted');
await page.goto(`${BASE}/app/`);
await page.waitForSelector('#s-signin:not([hidden])');
ok('delete everything empties storage and signs out');

/* 9. Writes from another site are refused. */
const r = await page.request.post(`${BASE}/api/disconnect`, { data: { everything: true }, headers: { Origin: 'https://evil.example', 'X-TruDaze': '1' } });
assert.equal(r.status(), 403);
const r2 = await page.request.post(`${BASE}/api/send`, { data: {} });
assert.equal(r2.status(), 403);
ok('cross-site writes refused');

/* 10. No speech in this browser -> keyboard microphone hint. */
const ctx2 = await browser.newContext({ ...devices['iPhone 13'] });
await ctx2.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
const p2 = await ctx2.newPage();
await p2.goto(`${BASE}/api/auth/demo`);
await p2.waitForSelector('#s-today:not([hidden])');
await p2.click('button.say');
assert.ok(await p2.isVisible('#micnote'));
assert.ok(!(await p2.isVisible('#mic')));
await p2.screenshot({ path: `${SHOTS}/11-say-no-speech.png`, fullPage: true });
ok('without speech: tells him to tap the keyboard microphone');

await browser.close();
console.log(`\n${steps.length} checks passed`);
