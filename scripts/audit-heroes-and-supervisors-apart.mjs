#!/usr/bin/env node
/**
 * GUARD: two audiences, kept apart. GD, 2026-11-29: "I had an MIP1, which was supposed to be nurses, doctors,
 * police, ambulance, whatever. And then MIP2 was supposed to be music supervisors. We need to distinguish these
 * two audiences right now." Ruling: data/governance/TWO-AUDIENCES-2026-11-29-V1.json.
 *
 * Fails the build when:
 *   - any page links to /mip (it redirects to /sync, so a heroes link there lands on the supervisors' tool);
 *   - a heroes or recognition link points at /sync;
 *   - a supervisor page or component links to the heroes form;
 *   - /heroes/recognition or its form is missing, or the form stops saving (the old one saved nothing);
 *   - the letters MIP show as words on a heroes page, the promo, or the supervisor pages.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const problems = [];
const read = (p) => (fs.existsSync(path.join(root, p)) ? fs.readFileSync(path.join(root, p), 'utf8') : '');
function walk(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const files = [...walk('app'), ...walk('components'), ...walk('lib')].filter((f) => !f.startsWith('app/api/'));
if (files.length < 50) problems.push(`only ${files.length} files found: this guard is looking in the wrong place.`);

for (const f of files) {
  const s = strip(read(f));
  if (/href\s*[:=]\s*\{?\s*['"`]\/mip(\/|['"`?#])/.test(s)) problems.push(`${f} links to /mip, which now opens the music supervisors' tool. Heroes go to /heroes/recognition.`);
  for (const m of s.matchAll(/\{\s*href:\s*['"`]([^'"`]+)['"`],\s*label:\s*['"`]([^'"`]+)['"`]/g)) {
    if (/hero|recogni|mip1/i.test(m[2]) && m[1].startsWith('/sync')) problems.push(`${f}: "${m[2]}" points at ${m[1]}. Heroes are not music supervisors.`);
  }
}
for (const f of files.filter((f) => f.startsWith('app/sync/') || f.startsWith('components/sync/') || f.startsWith('lib/sync/'))) {
  if (/\/heroes\/recognition|\/heroes['"`]/.test(strip(read(f)))) problems.push(`${f} links to the heroes form. Music supervisors are not the heroes audience.`);
}

const page = read('app/heroes/recognition/page.tsx');
const form = read('components/heroes/RecognitionForm.tsx');
const api = strip(read('app/api/heroes/recognition/route.ts'));
if (!page || !/<RecognitionForm\b/.test(page)) problems.push('app/heroes/recognition/page.tsx is missing or no longer shows the form.');
if (!/fetch\('\/api\/heroes\/recognition'/.test(form)) problems.push('components/heroes/RecognitionForm.tsx no longer sends the story anywhere. A form that says "thank you" and keeps nothing is what this replaced.');
if (!/from\('hero_recognitions'\)\.insert\(/.test(api)) problems.push('app/api/heroes/recognition/route.ts no longer saves the story.');
if (/type=["']file["']|badge|verif(y|ication)|upload/i.test(strip(form).replace(/If you can&apos;t share a work address, that&apos;s okay\./, ''))) problems.push('components/heroes/RecognitionForm.tsx asks for proof. GD, 2026-11-29: heroes run on trust -- no ID, no badge, no verification.');
if (!/isPerson\(/.test(api)) problems.push('app/api/heroes/recognition/route.ts must take stories from people only.');

const VISIBLE_MIP = /(>[^<{]*\bMIP\d?\b[^<{]*<)|(label:\s*['"`][^'"`]*\bMIP\d?\b)|(['"`][^'"`\n]*\bMIP\d?\b[^'"`\n]*['"`])/;
for (const f of ['app/heroes/page.tsx', 'app/heroes/recognition/page.tsx', 'components/heroes/RecognitionForm.tsx', 'components/BraveEaglePromo.tsx', 'app/tt/page.tsx', ...files.filter((x) => x.startsWith('app/sync/') || x.startsWith('components/sync/'))]) {
  const m = strip(read(f)).match(VISIBLE_MIP);
  if (m) problems.push(`${f} shows the letters MIP to a visitor (${m[0].slice(0, 60)}). Use "For Heroes" or "For Music Supervisors".`);
}

console.log('\nTWO AUDIENCES -- heroes and music supervisors kept apart');
console.log(`  files checked ........ ${files.length}`);
if (problems.length) {
  console.error(`\n  FAIL -- ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('  PASS\n');
