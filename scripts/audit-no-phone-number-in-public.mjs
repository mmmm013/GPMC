#!/usr/bin/env node
/**
 * NO PHONE NUMBERS ON ANY PUBLIC SURFACE. NONE.
 *
 * GD, 2026-10-14: "BUT IS ALLOWED in MY BIZ communications. Come on, be discerning. I DO NOT general public to
 * obtain my #." His number may go in his own one-to-one business letters; never on a page, a public post or
 * anything a stranger can read.
 *
 * Fails when anything this site builds or serves (app, components, lib, public, proxy.ts):
 *   - carries his number in any spelling;
 *   - carries a tel: or sms: link to anything but the public crisis and emergency lines (988, 911);
 *   - in code (app, components, lib, proxy.ts), carries anything shaped like a US phone number.
 */
import fs from 'node:fs';
import path from 'node:path';

const HIS = /\(?\b309\)?[-. ]?530[-. ]?4626\b/u;
const LINK = /\b(?:tel|sms):\+?([0-9-]+)/giu;
const PUBLIC_LINES = new Set(['988', '911']);
const SHAPE = /\(?\b[2-9][0-9]{2}\)?[-. ][0-9]{3}[-. ][0-9]{4}\b/u;
const CODE = /\.(tsx?|jsx?|mjs|cjs)$/iu;
const TEXT = /\.(tsx?|jsx?|mjs|cjs|json|html?|md|txt|xml|svg|css|csv|tsv)$/iu;

const hits = [];
let scanned = 0;
function walk(p, inPublic) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    if (/node_modules|\.next/u.test(p)) return;
    for (const n of fs.readdirSync(p)) walk(path.join(p, n), inPublic);
    return;
  }
  if (!TEXT.test(p)) return;
  scanned += 1;
  const code = !inPublic && CODE.test(p);
  fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
    const at = `${p}:${i + 1}`;
    if (HIS.test(l)) hits.push(`${at} carries GD's own phone number.`);
    for (const m of l.matchAll(LINK)) {
      if (!PUBLIC_LINES.has(m[1])) hits.push(`${at} links to a phone number (${m[0]}).`);
    }
    if (code && SHAPE.test(l)) hits.push(`${at} carries something shaped like a phone number: ${l.match(SHAPE)[0]}`);
  });
}
for (const r of ['app', 'components', 'lib', 'proxy.ts', 'middleware.ts']) walk(r, false);
walk('public', true);

if (scanned < 200) hits.push(`only ${scanned} files scanned: this guard is looking in the wrong place.`);
if (hits.length) {
  console.error('audit-no-phone-number-in-public: FAIL');
  for (const h of hits) console.error(`  - ${h}`);
  process.exit(1);
}
console.log(`audit-no-phone-number-in-public: ok (${scanned} files; no phone number a stranger can read, only 988 and 911)`);
