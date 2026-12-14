// "Put TruDaze on your phone": the big button and the full-screen guide.
// GD, 2026-12-13, after trying it on his iPhone: "Run user use cases, because this is not friendly to users."
// The static checks always run. The browser checks run when Playwright can be found (it is not a dependency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf8');
const home = read('index.html');
const help = read('help/index.html');
const js = read('install.js');

test('the home page has a big "Put TruDaze on your phone" button near the top', () => {
  const at = home.indexOf('id="install"');
  assert.ok(at > 0, 'no #install button');
  const tag = home.slice(home.lastIndexOf('<', at), home.indexOf('>', at) + 1);
  assert.doesNotMatch(tag, /\bhidden\b/, 'the button must not start hidden');
  assert.match(home.slice(at, at + 800), /Put TruDaze on your phone/);
  assert.ok(at < home.indexOf('id="signup-top"'), 'the button comes before the sign-up');
  assert.ok(at < home.indexOf('<section'), 'the button is in the header, near the top');
  assert.match(home, /\.phonebtn\{[^}]*min-height:(7\d|[89]\d)px/, 'the button is at least 70px tall');
  assert.match(tag, /href="\/help#add"/, 'without scripts, the button still leads to the steps');
});

test('the guide uses the real install prompt where Chrome offers one', () => {
  assert.match(js, /addEventListener\('beforeinstallprompt'/);
  assert.match(js, /\.prompt\(\)/);
});

test('the iPhone guide walks the iOS 26 Safari steps in order, each with a big arrow', () => {
  const ios = js.slice(js.indexOf('var IOS = ['), js.indexOf('var IPAD = ['));
  const order = ['bottom', 'three lines', 'Share', 'Add to Home Screen', 'Add</b>, at the <b>top right'];
  let last = -1;
  for (const w of order) { const i = ios.indexOf(w, last + 1); assert.ok(i > last, `"${w}" missing or out of order`); last = i; }
  const stepLines = ios.split('\n').filter((l) => /\{ .*say:/.test(l));
  assert.ok(stepLines.length >= 5);
  for (const l of stepLines) assert.match(l, /arrow: '(bl|tr)'/, l.slice(0, 80));
  assert.equal((ios.match(/arrow: 'bl'/g) || []).length >= 4, true, 'the three-lines steps point at the bottom left');
  assert.match(js, /\.tz-to-bl\{left:[^}]*bottom:/, 'the bottom-left arrow is drawn at the bottom left');
  assert.match(js, /\.tz-say\{font-size:(2[6-9]|3\d)px/, 'step text is big');
  assert.match(js, /#tz-guide\{position:fixed;inset:0/, 'the guide fills the screen');
});

test('in Chrome or another browser on iPhone, the guide says to open Safari, with one-tap Copy link', () => {
  assert.match(js, /CriOS/);
  assert.match(js, /Only <b>Safari<\/b> can put TruDaze on an iPhone/);
  assert.match(js, /Copy link/);
  assert.match(js, /clipboard\.writeText/);
});

test('the guide keeps the promises: no permissions, nothing stored by the guide, nothing from an app store', () => {
  for (const bad of [/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/, /getUserMedia/, /Notification/, /geolocation/, /apps\.apple\.com/, /play\.google\.com/, /itms-/]) {
    assert.doesNotMatch(js, bad, String(bad));
  }
  assert.match(js, /Nothing from an app store\. No permissions\. Your marks stay on your phone only\./);
  assert.match(js, /Removing it deletes your body marks, so save a copy first/);
  assert.match(js, /if \(installed\) \{.*location\.replace\('\/app\/'\)/, 'an old icon that opens the home page goes straight into the app');
  assert.match(js, /Changed your mind\?/);
});

test('the "Changed your mind?" removal line stays on the home page', () => {
  assert.match(home, /Changed your mind\? Removing TruDaze takes two taps: press and hold its icon, then tap <b>Remove App<\/b> \(iPhone\) or <b>Uninstall<\/b> \(Android\)\./);
});

test('Help matches the guide: same iPhone steps, the same button, and how to remove it', () => {
  const add = help.slice(help.indexOf('<section id="add">'), help.indexOf('<section id="remove">'));
  let last = -1;
  for (const w of ['Safari', 'bottom', 'three lines', 'Share', 'Add to Home Screen', '<b>Add</b>, at the <b>top right']) {
    const i = add.indexOf(w, last + 1); assert.ok(i > last, `Help: "${w}" missing or out of order`); last = i;
  }
  assert.match(add, /id="install"/);
  assert.match(help, /<script src="\/install\.js" defer><\/script>/);
  assert.match(help, /<section id="remove">[\s\S]*press and hold[\s\S]*Remove App/);
});

// ---------- in a browser, when Playwright is available ----------
let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch {} // honours NODE_PATH
let chromiumOk = false;
if (pw) { try { const b = await pw.chromium.launch(); await b.close(); chromiumOk = true; } catch {} }
const skip = chromiumOk ? false : 'Playwright with Chromium not available';

async function withSite(fn) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const server = createServer((req, res) => {
    let f = join(SRC, decodeURIComponent(req.url.split('?')[0]));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch();
  try { return await fn(browser, `http://127.0.0.1:${server.address().port}`); } finally { await browser.close(); server.close(); }
}
async function phone(browser, name, extra = {}) {
  const { defaultBrowserType, ...dev } = pw.devices[name];
  const ctx = await browser.newContext({ ...dev, ...extra });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return ctx;
}

test('browser: on iPhone Safari the button opens a full-screen guide, step by step, and closes', { skip }, () => withSite(async (browser, base) => {
  const ctx = await phone(browser, 'iPhone 15'); const page = await ctx.newPage();
  await page.goto(base + '/');
  const btn = page.locator('#install');
  assert.ok(await btn.isVisible());
  const box = await btn.boundingBox();
  assert.ok(box.y + box.height <= page.viewportSize().height, 'button is on the first screen');
  await btn.click();
  const g = page.locator('#tz-guide');
  assert.ok(await g.isVisible());
  const gb = await g.boundingBox(); const vp = page.viewportSize();
  assert.ok(gb.width >= vp.width - 1 && gb.height >= vp.height - 1, 'guide fills the screen');
  const seen = [];
  for (let i = 0; i < 10; i++) {
    seen.push(await g.innerText());
    assert.ok(await page.locator('#tz-guide .tz-arrow').isVisible(), `step ${i + 1} has an arrow`);
    const next = page.locator('#tz-guide .tz-next');
    if (!(await next.isVisible())) break;
    await next.click();
  }
  const all = seen.join('\n');
  for (const w of ['bottom', 'three lines', 'Share', 'Add to Home Screen', 'top right', 'Remove App']) assert.match(all, new RegExp(w));
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);
  await page.locator('#tz-guide .tz-close').first().click();
  assert.equal(await g.count(), 0, 'guide closes');
  await ctx.close();
}));

test('browser: Chrome on iPhone is told to open Safari and can copy the link', { skip }, () => withSite(async (browser, base) => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  const ctx = await phone(browser, 'iPhone 15', { userAgent: ua }); const page = await ctx.newPage();
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); });
  await page.goto(base + '/');
  await page.locator('#install').click();
  assert.match(await page.locator('#tz-guide').innerText(), /Only Safari can put TruDaze on an iPhone/);
  await page.locator('#tz-guide .tz-copy').click();
  await page.waitForFunction(() => window.__copied);
  assert.equal(await page.evaluate(() => window.__copied), 'https://trudaze.com/');
  assert.match(await page.locator('#tz-guide .tz-copied').innerText(), /Copied/);
  await ctx.close();
}));

test('browser: on Android the button opens Chrome\'s own install prompt', { skip }, () => withSite(async (browser, base) => {
  const ctx = await phone(browser, 'Pixel 7'); const page = await ctx.newPage();
  await page.goto(base + '/');
  await page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = true; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await page.locator('#install').click();
  assert.equal(await page.evaluate(() => window.__prompted), true);
  assert.equal(await page.locator('#tz-guide').count(), 0, 'no guide needed when the real prompt opens');
  await ctx.close();
}));
