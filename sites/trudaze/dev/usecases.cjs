// TruDaze use cases in a real browser (needs Playwright with Chromium; not a dependency).
// Usage: npm run usecases -- <outDir> [deviceScaleFactor]   (screenshots + notes.txt; exits 1 on any stuck point)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const SRC = path.join(__dirname, '..', 'src');
const [, , OUT = 'usecase-shots', DSF = '1'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(SRC, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const notes = [];
const note = (who, s) => { notes.push(`[${who}] ${s}`); console.log(`[${who}] ${s}`); };
const strip = (d) => { const { defaultBrowserType, ...r } = d; return r; };
const IOS_CHROME_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const PROFILES = [
  { id: 'iphone', dev: strip(devices['iPhone 15']) },
  { id: 'iphone-chrome', dev: { ...strip(devices['iPhone 15']), userAgent: IOS_CHROME_UA }, only: ['c'] },
  { id: 'pixel', dev: strip(devices['Pixel 7']) },
  { id: 'desktop', dev: { viewport: { width: 1280, height: 800 } } },
];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  let fails = 0;
  const check = (who, ok, msg) => { if (!ok) fails++; note(who, (ok ? 'PASS ' : 'STUCK ') + msg); };

  async function ctxFor(p, extra = {}) {
    const ctx = await browser.newContext({ ...p.dev, deviceScaleFactor: Number(DSF), ...extra });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route('**/rest/v1/trudaze_waitlist', (r) => r.fulfill({ status: 201, body: '' }));
    return ctx;
  }
  const shot = (page, who, name) => page.screenshot({ path: path.join(OUT, `${who}-${name}.png`) });
  const inView = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, sel);

  for (const p of PROFILES) {
    const run = (c) => !p.only || p.only.includes(c);
    const phone = p.id !== 'desktop';
    // (a) first look
    if (run('a')) {
      const ctx = await ctxFor(p); const page = await ctx.newPage();
      await page.goto(BASE + '/'); await page.waitForTimeout(1800);
      await shot(page, p.id, 'a1-first-look');
      check(p.id, await inView(page, 'h1'), '(a) headline visible on first screen');
      check(p.id, await inView(page, '.lede'), '(a) one-line explanation visible on first screen');
      const fs1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.lede')).fontSize));
      check(p.id, fs1 >= 18, `(a) explanation text size ${fs1}px >= 18`);
      await ctx.close();
    }
    // (b) sign up
    if (run('b')) {
      const ctx = await ctxFor(p); const page = await ctx.newPage();
      await page.goto(BASE + '/'); await page.waitForTimeout(300);
      const em = page.locator('#em-top');
      const vis = await em.isVisible();
      check(p.id, vis, '(b) email box visible');
      if (vis) {
        await em.scrollIntoViewIfNeeded(); await shot(page, p.id, 'b1-email-box');
        await em.fill('gd@example.com'); await shot(page, p.id, 'b2-typed');
        await page.locator('#wl-top button[type=submit]').click();
        await page.waitForSelector('#joined-top:not([hidden])', { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(700);
        await shot(page, p.id, 'b3-on-the-list');
        check(p.id, await page.locator('#joined-top').isVisible(), '(b) green "You\'re on the list" shows');
        check(p.id, await inView(page, '#joined-top'), '(b) green box is on screen without scrolling');
      }
      await ctx.close();
    }
    // (c) put it on the home screen
    if (run('c') && phone) {
      const ctx = await ctxFor(p); const page = await ctx.newPage();
      let prompted = false;
      await page.exposeFunction('__prompted', () => { prompted = true; });
      if (p.id === 'pixel') {
        await page.addInitScript(() => {
          setTimeout(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted(); return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); }, 300);
        });
      }
      await page.goto(BASE + '/'); await page.waitForTimeout(1800);
      const btn = page.locator('#install');
      const shown = await btn.isVisible();
      check(p.id, shown, '(c) a "put it on your phone" button is visible');
      if (shown) check(p.id, await inView(page, '#install'), '(c) that button is on the first screen');
      if (shown) {
        const h = await btn.evaluate((e) => e.getBoundingClientRect().height);
        check(p.id, h >= 56, `(c) button is big (${Math.round(h)}px tall)`);
        await shot(page, p.id, 'c1-button');
        await btn.click(); await page.waitForTimeout(500);
        if (p.id === 'pixel') {
          check(p.id, prompted, '(c) Android: the real install prompt opens');
        } else {
          const guide = page.locator('#tz-guide');
          check(p.id, await guide.isVisible(), '(c) iPhone: full-screen guide opens');
          const box = await guide.boundingBox().catch(() => null);
          if (box) check(p.id, box.width >= page.viewportSize().width - 1 && box.height >= page.viewportSize().height - 1, '(c) guide fills the screen');
          if (p.id === 'iphone-chrome') {
            const t = await guide.innerText();
            check(p.id, /Safari/.test(t) && /Copy link/i.test(t), '(c) Chrome on iPhone: guide says open in Safari, with Copy link');
            await shot(page, p.id, 'c2-open-in-safari');
          } else {
            let i = 0;
            for (;;) {
              i++;
              await shot(page, p.id, `c2-step${i}`);
              const arrow = await page.locator('#tz-guide .tz-arrow:visible').count();
              const fsz = await page.evaluate(() => { const e = document.querySelector('#tz-guide .tz-say'); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; });
              check(p.id, fsz >= 26, `(c) step ${i}: text ${fsz}px >= 26`);
              if (i <= 2) check(p.id, arrow > 0, `(c) step ${i}: big arrow drawn`);
              const next = page.locator('#tz-guide .tz-next');
              if (!(await next.isVisible()) || i > 8) break;
              await next.click(); await page.waitForTimeout(250);
            }
            const t = await page.locator('#tz-guide').innerText();
            check(p.id, /remove/i.test(t), '(c) last step says how to remove it');
            await page.locator('#tz-guide .tz-close').first().click(); await page.waitForTimeout(200);
            check(p.id, !(await page.locator('#tz-guide').isVisible()), '(c) guide closes');
          }
        }
      }
      const ls = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
      check(p.id, ls[0] === 0 && ls[1] === 0 && ls[2] === '', '(c) nothing stored (localStorage, sessionStorage, cookies empty)');
      await ctx.close();
    }
    // (d) help: add and remove
    if (run('d')) {
      const ctx = await ctxFor(p); const page = await ctx.newPage();
      await page.goto(BASE + '/'); await page.waitForTimeout(300);
      const help = page.locator('header a[href="/help"]').first();
      check(p.id, await inView(page, 'header a[href="/help"]'), '(d) Help link on the first screen');
      await help.click(); await page.waitForLoadState(); await shot(page, p.id, 'd1-help');
      const toc = await page.locator('#topics').innerText();
      check(p.id, /put .*phone|add/i.test(toc) && /remove/i.test(toc), '(d) Help topics list adding and removing');
      await page.locator('#topics a[href="#add"]').click(); await page.waitForTimeout(400); await shot(page, p.id, 'd2-help-add');
      const addT = await page.locator('#add').innerText();
      if (phone) check(p.id, /three lines|&#8801;|≡/.test(addT) && /Share/.test(addT) && /Add to Home Screen/.test(addT), '(d) Help add steps name three lines, Share, Add to Home Screen');
      const fsz = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#add li')).fontSize));
      check(p.id, fsz >= 19, `(d) Help step text ${fsz}px >= 19`);
      await page.goto(BASE + '/help#remove'); await page.waitForTimeout(400); await shot(page, p.id, 'd3-help-remove');
      check(p.id, /press and hold/i.test(await page.locator('#remove').innerText()), '(d) Help remove steps present');
      await ctx.close();
    }
    // (e) 200% text: same device, half the CSS width
    if (run('e') && p.id !== 'iphone-chrome') {
      const vw = p.dev.viewport;
      const ctx = await ctxFor(p, { viewport: { width: Math.round(vw.width / 2), height: Math.round(vw.height / 2) }, deviceScaleFactor: Number(DSF) });
      const page = await ctx.newPage();
      await page.goto(BASE + '/'); await page.waitForTimeout(1800);
      await shot(page, p.id, 'e1-zoom200');
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(p.id, ov <= 0, `(e) 200%: no sideways scrolling (overflow ${ov}px)`);
      if (phone && await page.locator('#install').isVisible()) {
        await page.locator('#install').click(); await page.waitForTimeout(400);
        await shot(page, p.id, 'e2-zoom200-guide');
        if (p.id === 'iphone') {
          const ov2 = await page.evaluate(() => { const g = document.querySelector('#tz-guide'); return g ? g.scrollWidth - g.clientWidth : 0; });
          check(p.id, ov2 <= 0, `(e) 200%: guide has no sideways scrolling (${ov2}px)`);
          const nb = await page.locator('#tz-guide .tz-next').isVisible();
          check(p.id, nb, '(e) 200%: guide "Next" button reachable');
        }
      }
      await ctx.close();
    }
    // (f) dark mode
    if (run('f') && p.id !== 'iphone-chrome') {
      const ctx = await ctxFor(p, { colorScheme: 'dark' }); const page = await ctx.newPage();
      await page.goto(BASE + '/'); await page.waitForTimeout(1800);
      await shot(page, p.id, 'f1-dark');
      if (phone && await page.locator('#install').isVisible()) {
        await page.locator('#install').click(); await page.waitForTimeout(400);
        await shot(page, p.id, 'f2-dark-guide');
      }
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      check(p.id, bg !== 'rgb(244, 246, 249)', `(f) dark background applied (${bg})`);
      await ctx.close();
    }
  }
  await browser.close(); server.close();
  fs.writeFileSync(path.join(OUT, 'notes.txt'), notes.join('\n') + '\n');
  console.log(`\n${fails} stuck point(s)`);
  process.exit(fails ? 1 : 0);
})();
