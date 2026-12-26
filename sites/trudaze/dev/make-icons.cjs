/* Draws the four icon files in src/ from dev/icon.svg. Run: node dev/make-icons.cjs (needs Playwright's Chromium). */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
const out = (f) => path.join(__dirname, '..', 'src', f);
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  /* iPhone rounds the corners itself, so its file is a full square. */
  const draw = async (n, square) => {
    await p.setViewportSize({ width: n, height: n });
    await p.setContent('<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + (square ? svg.replace(' rx="112"', '') : svg));
    return p.screenshot({ omitBackground: !square });
  };
  fs.writeFileSync(out('icon-192.png'), await draw(192));
  fs.writeFileSync(out('icon-512.png'), await draw(512));
  fs.writeFileSync(out('apple-touch-icon.png'), await draw(180, true));
  const imgs = [[32, await draw(32)], [48, await draw(48)]];
  const head = Buffer.alloc(6 + 16 * imgs.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
  let at = head.length;
  imgs.forEach(([n, d], i) => {
    const o = 6 + 16 * i;
    head[o] = n; head[o + 1] = n; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(at, o + 12); at += d.length;
  });
  fs.writeFileSync(out('favicon.ico'), Buffer.concat([head, ...imgs.map((x) => x[1])]));
  await b.close();
})();
