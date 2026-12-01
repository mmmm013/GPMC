#!/usr/bin/env node
/**
 * HIS OWN EMAIL ADDRESS IS NEVER SHOWN PUBLICLY. (Ported from k-kut, same law, same reason.)
 *
 * GD, 2026-10-27: "i do NOT wwant gputnam@gputnammusic.com EVER displayed PUBLICLY!!!!!!!!!!!!!! USE
 * reachus@gputnammusic & copy gputnam@gputnammusic.com."
 *
 * Anything a stranger can read -- every page, every file in public/ (served as-is at gputnammusic.com/...),
 * every email the site sends -- shows only reachus@gputnammusic.com. So no file that builds or is served by
 * this site (app, components, lib, public, proxy.ts) may contain his address at all.
 * Found 2026-11-30: public/assets/lilli_epk.html, public/assets/lloyd_epk.html and public/assets/stl.csv.
 */
import fs from 'node:fs';
import path from 'node:path';

const HIS = /\b(gputnam|gregory)@gputnammusic\.com/iu;
const ROOTS = ['app', 'components', 'lib', 'public', 'proxy.ts', 'middleware.ts'];
const TEXT = /\.(tsx?|jsx?|mjs|cjs|json|html?|md|txt|xml|svg|css|csv|tsv)$/iu;

const hits = [];
let scanned = 0;
function walk(p) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    if (/node_modules|\.next/u.test(p)) return;
    for (const n of fs.readdirSync(p)) walk(path.join(p, n));
    return;
  }
  if (!TEXT.test(p)) return;
  scanned += 1;
  fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
    const m = l.match(HIS);
    if (m) hits.push(`${p}:${i + 1} shows ${m[0]}. Use reachus@gputnammusic.com on anything the public can read.`);
  });
}
for (const r of ROOTS) walk(r);

// LLBP-004: a guard that silently checks nothing is worse than none.
if (scanned < 200) hits.push(`only ${scanned} files scanned: this guard is looking in the wrong place.`);
if (hits.length) {
  console.error('audit-his-own-email-is-never-public: FAIL');
  for (const h of hits) console.error(`  - ${h}`);
  process.exit(1);
}
console.log(`audit-his-own-email-is-never-public: ok (${scanned} files; only reachus@gputnammusic.com is shown publicly)`);
