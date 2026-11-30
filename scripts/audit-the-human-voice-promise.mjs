#!/usr/bin/env node
/**
 * THE HUMAN VOICE PROMISE, ON THE HOME PAGE, IN HIS WORDS EXACTLY. (Ported from k-kut.)
 *
 * GD, 2026-11-27: "Yes, as is." His words:
 *   "All tracks are written and sung by people. Every word you send was sung by a human voice."
 * His quote of the same day ("As long as I own this company, there's no way in hell ...") is kept in the
 * governance record only; it goes public only if he says so.
 *
 * Fails when:
 *   1. lib/humanVoicePromise.ts no longer spells his words exactly;
 *   2. the home page (app/page.tsx) does not render HUMAN_VOICE_PROMISE;
 *   3. /about loses his two sentences;
 *   4. his private quote appears in anything this site builds or serves.
 */
import fs from 'node:fs';
import path from 'node:path';

const WORDS = 'All tracks are written and sung by people. Every word you send was sung by a human voice.';
const QUOTE = /no way in hell we are ever going to use/i;
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const problems = [];

const lib = read('lib/humanVoicePromise.ts');
if (!lib.includes(`'${WORDS}'`) && !lib.includes(`"${WORDS}"`)) problems.push('lib/humanVoicePromise.ts no longer spells his words exactly.');
const home = read('app/page.tsx');
if (!/import\s*\{\s*HUMAN_VOICE_PROMISE\s*\}\s*from\s*['"]@\/lib\/humanVoicePromise['"]/.test(home) || !/\{HUMAN_VOICE_PROMISE\}/.test(home)) {
  problems.push('app/page.tsx does not render HUMAN_VOICE_PROMISE on the home page.');
}
if (!read('app/about/page.tsx').includes(WORDS)) problems.push('app/about/page.tsx lost his two sentences.');

let scanned = 0;
function walk(p) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) { if (!/node_modules|\.next/.test(p)) for (const n of fs.readdirSync(p)) walk(path.join(p, n)); return; }
  if (!/\.(tsx?|jsx?|mjs|json|html?|md|txt)$/i.test(p)) return;
  scanned++;
  if (QUOTE.test(fs.readFileSync(p, 'utf8'))) problems.push(`${p} carries his private quote; it goes public only if he says so.`);
}
for (const r of ['app', 'components', 'lib', 'public']) walk(r);
if (scanned < 200) problems.push(`only ${scanned} files scanned: this guard is looking in the wrong place.`);

if (problems.length) {
  console.error('audit-the-human-voice-promise: FAIL');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('audit-the-human-voice-promise: ok (his words, exactly, on the home page and /about)');
