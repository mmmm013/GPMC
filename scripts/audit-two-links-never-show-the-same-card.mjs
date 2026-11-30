#!/usr/bin/env node
/**
 * TWO LINKS NEVER SHOW THE SAME CARD. (Ported from k-kut, LLBP-049.)
 *
 * "A link is judged by its preview, by the sender first. Two pages that sell different things must not render
 * the same card." A preview is the only thing most people see before they tap.
 *
 * Fails when:
 *   1. two pages declare the same og:title (the site-wide fallback in app/layout.tsx is exempt: it is meant to
 *      be shared by pages that set none of their own). The picture may be shared until a page has its own.
 *   2. one of the pages people share most (CARDS) stops declaring its own card, title and description;
 *   3. one of those cards shows internal letters a buyer never sees.
 * Titles are read from `openGraph: { title: ... }` and from shareCard('title', ...) (lib/shareCard.ts).
 */
import fs from 'node:fs';
import path from 'node:path';

const CARDS = [
  'app/page.tsx',
  'app/about/page.tsx',
  'app/listening-session/page.tsx',
  'app/listen/page.tsx',
  'app/heroes/page.tsx',
  'app/gift/page.tsx',
];
/* k-kut CLAUDE.md, "Never displays to a buyer". A buyer sees HUG, TUG, BUG, RUN, STORY and Element. */
const NEVER = ['FLNG', 'FLF', 'FLI', 'KUT', 'K-KUT', 'KK', 'sK', 'mK', 'KKr', 'KFI', 'PIX', 'SLDS', 'BLK', 'CC', 'VOC', 'NMW', 'BIC', 'LLBP', 'C-OP', 'FM', 'MGS', 'SWSP', 'NUG', 'TLC', '4PE', 'DISCO', 'GD', 'CMG', 'INSTRO', 'TD', 'WP', 'UR', 'PEARL', 'SUPES', 'MIP2', 'BTI', 'STI', 'KPD', 'kUpId'];
const NEVER_RE = new RegExp(`(^|[^A-Za-z0-9-])(${NEVER.map((w) => w.replace(/[-]/g, '\\-')).join('|')})(?![A-Za-z0-9-])`);

const problems = [];
const titles = new Map();
const cards = new Map();
/* A quoted string; n is the number of its quote group, so two in one pattern each close on their own quote. */
const str = (n = 1) => `(['"\`])((?:(?!\\${n}).)+)\\${n}`;
const STR = str(1);

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
    if (!/\.tsx?$/.test(e.name)) continue;
    const rel = p.split(path.sep).join('/');
    if (rel === 'app/layout.tsx') continue;
    const t = fs.readFileSync(p, 'utf8');
    const found = [];
    const og = t.match(/openGraph\s*:\s*\{([\s\S]*?)\n\s*\}/);
    if (og) {
      const m = og[1].match(new RegExp(`title\\s*:\\s*${STR}`));
      const d = og[1].match(new RegExp(`description\\s*:\\s*${STR}`));
      if (m) found.push([m[2], d ? d[2] : '']);
    }
    /* shareCard('title', 'words' | `words` | a const declared in the same file, path) */
    const sc = t.match(new RegExp(`shareCard\\(\\s*${STR}\\s*,\\s*(?:${str(3)}|([A-Za-z_]\\w*))`));
    if (sc) {
      let desc = sc[4];
      if (!desc && sc[5]) {
        const c = t.match(new RegExp(`const\\s+${sc[5]}\\s*=\\s*${STR}`));
        desc = c ? c[2] : '';
      }
      found.push([sc[2], desc]);
    }
    for (const [title, desc] of found) {
      if (!titles.has(title)) titles.set(title, []);
      titles.get(title).push(rel);
      cards.set(rel, { title, desc });
    }
  }
}
walk('app');

for (const [title, files] of titles) {
  if (files.length > 1) problems.push(`${files.length} pages share the og:title "${title}": ${files.join(', ')}. Pasted side by side, these look like the same link.`);
}
for (const f of CARDS) {
  const c = cards.get(f);
  if (!c) { problems.push(`${f} declares no card of its own; a pasted link shows the site-wide one.`); continue; }
  if (!c.desc) problems.push(`${f} has a card title but no description of its own.`);
  for (const [what, text] of [['title', c.title], ['description', c.desc]]) {
    const m = text.match(NEVER_RE);
    if (m) problems.push(`${f} card ${what} shows "${m[2]}", which a buyer never sees: "${text}"`);
  }
}

if (titles.size < CARDS.length) problems.push(`only ${titles.size} cards found: this guard is looking in the wrong place.`);
if (problems.length) {
  console.error('audit-two-links-never-show-the-same-card: FAIL');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`audit-two-links-never-show-the-same-card: ok (${titles.size} pages carry a card of their own; no two alike)`);
