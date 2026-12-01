#!/usr/bin/env node
/**
 * GUARD: the music supervisor tool (gputnammusic.com/sync). Runs before every build (npm prebuild).
 *
 *   1. THE SWITCH IS OFF BY DEFAULT. Only SYNC_TOOL=on turns it on; nothing in the repository sets it;
 *      every /sync page and /api/sync route checks it.
 *   2. NO DOWNLOAD PATH FOR SUPERVISORS. GD, 2026-09-25: "THERE CAN BE NO FUCKING DOWNLOAD OPTION EVER
 *      SHOWING." A full file goes out only after a license is agreed, by GD, outside the tool.
 *   3. NO SATELLITE TRACKS. GD-published songs only; a Satellite's songs never join (silos stay separate).
 *   4. NO PUBLIC PHONE AND NO PRIVATE EMAIL. Only reachus@gputnammusic.com is shown (GD, 2026-10-27);
 *      no phone number on a public surface (GD, 2026-10-14). The co-writer CMG is never named on a
 *      display surface.
 *   5. DISPLAY WORDS NEVER USE INTERNAL LETTERS (CLAUDE.md "Never displays").
 *   6. THE PRICES ARE HIS: Solo 29 / Team 79 / Studio 199 a month; 290 / 790 / 1,990 a year; 30 days free.
 *
 *   7. NOTHING TO SET UP BY HAND: prices go to Stripe inline from lib/sync/plans.ts; Stripe's billing page is
 *      configured through the API; sign-in uses no emailed Supabase link (so no dashboard redirect setting).
 *
 * It reads files; it does not run the app. NOT CHECKED: Stripe itself, and the database (the migration is
 * applied by hand).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.cwd();
const problems = [];
const fail = (m) => problems.push(m);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
function walk(dir) {
  if (!exists(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|mjs|js|json|sql|py)$/.test(e.name)) out.push(p);
  }
  return out;
}
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/^\s*#.*$/gm, '');

const CODE = [...walk('app/sync'), ...walk('app/api/sync'), ...walk('components/sync'), ...walk('lib/sync')];
const DATA = ['data/sync/catalog.v1.json', 'data/sync/stream-edges.v1.json'];
if (CODE.length < 10) fail(`only ${CODE.length} tool files found: the guard is looking in the wrong place (LLBP-004).`);
for (const d of DATA) if (!exists(d)) fail(`${d} is missing.`);

/* 1. The switch */
const sw = exists('lib/sync/switch.ts') ? stripComments(read('lib/sync/switch.ts')) : '';
if (!/return\s+process\.env\.SYNC_TOOL\s*===\s*'on'\s*;/.test(sw) || (sw.match(/return/g) ?? []).length !== 1) {
  fail("lib/sync/switch.ts must be exactly `return process.env.SYNC_TOOL === 'on';` -- no default, no exception.");
}
const layout = exists('app/sync/layout.tsx') ? read('app/sync/layout.tsx') : '';
if (!/if\s*\(!syncIsOn\(\)\)\s*notFound\(\)/.test(layout)) fail('app/sync/layout.tsx must 404 every /sync page while the switch is off.');
for (const f of CODE.filter((f) => /\/route\.ts$/.test(f))) {
  const s = read(f);
  if (!/\bguard\(/.test(s) && !/syncIsOn\(\)/.test(s)) fail(`${f} answers without checking the switch.`);
}
for (const f of ['vercel.json', '.env', '.env.production', '.env.example', 'next.config.ts', 'package.json']) {
  if (exists(f) && /SYNC_TOOL["'\s:=]+on\b/i.test(read(f))) fail(`${f} turns the switch on. It stays off until GD says so, and is turned on in Vercel only.`);
}

/* 2. No download path */
for (const f of CODE) {
  const s = stripComments(read(f));
  if (/\bdownload\s*=|\bdownload\s*[{}]|<a[^>]*\sdownload[\s>]/i.test(s)) fail(`${f} has a download attribute.`);
  if (/>[^<{]*\bdownload/i.test(s) || /['"`][^'"`]*\bDownload\b[^'"`]*['"`]/.test(s)) fail(`${f} shows the word Download to a supervisor.`);
  if (/attachment/i.test(s)) fail(`${f} mentions an attachment disposition.`);
  if (/buyDownloadUrl|song-download/i.test(s)) fail(`${f} carries the full-song download link.`);
  if (/<audio[^>]*\scontrols(\s|=|>)/i.test(s)) fail(`${f} shows native audio controls, whose menu can offer a download.`);
}
const player = exists('components/sync/SyncPlayer.tsx') ? read('components/sync/SyncPlayer.tsx') : '';
if (!/controlsList="nodownload/.test(player)) fail('components/sync/SyncPlayer.tsx: the audio element must carry controlsList="nodownload".');
const stream = exists('app/api/sync/stream/route.ts') ? stripComments(read('app/api/sync/stream/route.ts')) : '';
if (!/json\(\{\s*src\s*\}\)/.test(stream)) fail('app/api/sync/stream/route.ts must return the stream address and nothing else.');
const cat = exists(DATA[0]) ? JSON.parse(read(DATA[0])) : { tracks: [], held_out: [] };
if (/https?:\/\//i.test(JSON.stringify(cat.tracks))) fail('data/sync/catalog.v1.json carries an address. Songs stream through /api/sync/stream only.');

/* 3. No Satellite tracks */
const markers = exists('data/sync/satellite-markers.v1.json') ? JSON.parse(read('data/sync/satellite-markers.v1.json')) : null;
if (!markers || !Array.isArray(markers.markers)) fail('data/sync/satellite-markers.v1.json is missing: the Satellite check would check nothing (LLBP-004).');
const normTitle = (s) => String(s).toUpperCase().replace(/[’‘`]/g, "'").replace(/&/g, ' AND ').replace(/[^A-Z0-9]/g, '');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const mk = new Set(markers?.markers ?? []);
const allowedShared = new Set(markers?.gpm_titles_a_satellite_also_uses ?? []);
const heldIds = new Set((cat.held_out ?? []).map((h) => h.id));
for (const t of cat.tracks) {
  if (t.silo !== 'gpm') fail(`catalog track ${t.id} is silo "${t.silo}": only G Putnam Music's own songs are here.`);
  if (mk.has(sha(normTitle(t.title))) && !allowedShared.has(t.id)) fail(`catalog track ${t.id} carries a Satellite title.`);
  if (heldIds.has(t.id)) fail(`catalog track ${t.id} is both held out and offered.`);
  if (!t.ascap_work_ids?.length || t.publisher !== 'G Putnam Music (ASCAP)') fail(`catalog track ${t.id} has no ASCAP work: not shown as GPM-published.`);
}
if (!cat.tracks.length) fail('the catalog is empty.');

/* 4. No phone, no private email, no co-writer name */
const ALLOWED_EMAIL = new Set(['reachus@gputnammusic.com', 'you@studio.com', 'colleague@studio.com', 'preview@localhost']);
const PHONE = /(?<![\d.])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/;
for (const f of [...CODE, ...DATA, 'scripts/sync/issue-sign-in-link.mjs']) {
  if (!exists(f)) continue;
  const s = read(f);
  const m = s.match(PHONE);
  if (m) fail(`${f} carries a phone number (${m[0]}).`);
  for (const e of s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|[A-Za-z0-9._%+-]+@localhost/g) ?? []) {
    if (!ALLOWED_EMAIL.has(e.toLowerCase())) fail(`${f} shows ${e}. Only reachus@gputnammusic.com is shown publicly.`);
  }
  if (/\bgunn\b|itsclaygunn|clayton michael|michael clay/i.test(stripComments(s)) && f !== 'data/sync/stream-edges.v1.json') fail(`${f} names the co-writer CMG on a display surface.`);
  if (/music\s*maykers/i.test(s)) fail(`${f} shows Music Maykers. Always and only G Putnam Music.`);
}

/* 5. Display words */
const INTERNAL = /\b(HUGs?|TUGs?|BUGs?|SWSPs?|MGSs?|BLKs?|KUTs?|K-KUT|KKs?|PIX|IN-PIX|INO-PIX|INSTROs?|SUPES|MIP2?|FMs?|KKr|CC|NUGs?|MEANTs?)\b/;
for (const f of CODE.filter((f) => /\.tsx$/.test(f))) {
  const s = stripComments(read(f));
  for (const lit of s.match(/>[^<>{}]+<|'[^'\n]*'|"[^"\n]*"|`[^`\n]*`/g) ?? []) {
    const m = lit.match(INTERNAL);
    if (m) fail(`${f} shows internal letters "${m[0]}" in: ${lit.slice(0, 80)}`);
  }
}
for (const t of cat.tracks) for (const s of t.sections) if (INTERNAL.test(s.label)) fail(`catalog track ${t.id} section label "${s.label}" is internal letters.`);

/* 5b. /mip and /supe are retired (GD, 2026-11-29: "yes to all"): redirected to /sync, their pages gone, the
   old /mip passcode nowhere in the repository. */
const nc = exists('next.config.ts') ? read('next.config.ts') : '';
for (const p of ['/mip', '/supe']) {
  if (!new RegExp(`source:\\s*"${p}",\\s*destination:\\s*"/sync",\\s*permanent:\\s*true`).test(nc)) fail(`next.config.ts must redirect ${p} to /sync, permanently.`);
  if (exists(`app${p}/page.tsx`)) fail(`app${p}/page.tsx is back. ${p} is retired and redirects to /sync.`);
}
const OLD = ['gpm', 'pro', '26'].join(''); // spelled in pieces so this guard does not itself carry it
const SKIP = new Set(['node_modules', '.next', '.git', 'public', 'test-results']);
(function scan(dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = dir === '.' ? e.name : `${dir}/${e.name}`;
    if (e.isDirectory()) { scan(p); continue; }
    if (!/\.(tsx?|jsx?|mjs|cjs|md|json|txt|sh|html|ya?ml|env|example)$/i.test(e.name)) continue;
    if (fs.statSync(path.join(root, p)).size > 5_000_000) continue;
    if (read(p).toLowerCase().includes(OLD)) fail(`${p} carries the retired /mip passcode.`);
  }
})('.');

/* 5c. Speak to search and talk it through (GD, 2026-11-29: "audio, command, and chat like we're doing for
   them"). k-kut's mic rules hold here too: tap only, never continuous, the beginner line, the privacy line,
   a typed fallback, no recording. Chat is Team and Studio; it finds music and never makes it. */
const mic = exists('components/sync/SyncMic.tsx') ? stripComments(read('components/sync/SyncMic.tsx')) : '';
if (!mic) fail('components/sync/SyncMic.tsx is missing: no speak-to-search.');
if (/continuous\s*=\s*true|MediaRecorder|getUserMedia/.test(mic)) fail('components/sync/SyncMic.tsx listens continuously or records audio. Tap only; nothing recorded.');
if (!/r\.continuous = false;/.test(mic)) fail('components/sync/SyncMic.tsx must set continuous = false.');
for (const line of ['Say what you want.', 'Your browser hears it. Nothing is recorded or kept.']) if (!mic.includes(line)) fail(`components/sync/SyncMic.tsx lost "${line}".`);
if (!/onType\(\)/.test(mic)) fail('components/sync/SyncMic.tsx must fall back to typing where a browser cannot listen.');
const finder = exists('components/sync/Finder.tsx') ? read('components/sync/Finder.tsx') : '';
if (!/<SyncMic\b/.test(finder)) fail('components/sync/Finder.tsx no longer shows the mic: every plan gets it.');
const chatRoute = exists('app/api/sync/chat/route.ts') ? stripComments(read('app/api/sync/chat/route.ts')) : '';
if (!/if \(!g\.v\.plan\?\.findTheMoment\) return json\(\{ error: 'team_and_studio' \}, 403\)/.test(chatRoute)) fail('app/api/sync/chat/route.ts must be Team and Studio only.');
if (/anthropic|openai|generate|synth|render|ffmpeg/i.test(chatRoute + (exists('lib/sync/chat.ts') ? stripComments(read('lib/sync/chat.ts')) : ''))) fail('the chat may only search the catalog; it never makes or changes music.');
const px = exists('proxy.ts') ? read('proxy.ts') : '';
/* The mic is allowed for this site itself on every page now (the MC-BOT corner, GD 2026-11-27); /sync still
   needs it. Never for anything embedded: self only. scripts/audit-voice-control-everywhere.mjs checks the same. */
if (!/const mic = 'microphone=\(self\)';/.test(px)) fail('proxy.ts must allow the microphone for this site itself (self), which /sync needs.');
if (/microphone=\((?!self\))[^)]*\)|microphone=\*/.test(px)) fail('proxy.ts may allow the microphone to this site only (self), never to another origin.');

/* 6. His prices */
const plans = exists('lib/sync/plans.ts') ? read('lib/sync/plans.ts') : '';
for (const [key, mo, yr] of [['solo', 29, 290], ['team', 79, 790], ['studio', 199, 1990]]) {
  const re = new RegExp(`key:\\s*'${key}'[\\s\\S]*?monthly:\\s*${mo},\\s*yearly:\\s*${yr},`);
  if (!re.test(plans)) fail(`lib/sync/plans.ts: ${key} must be $${mo}/month and $${yr}/year (GD, 2026-11-29).`);
}
if (!/TRIAL_DAYS = 30;/.test(plans)) fail('lib/sync/plans.ts: every plan starts with a 30-day free trial.');
if (!/export const cents = \(plan: Plan, interval: Interval\) => \(interval === 'year' \? plan\.yearly : plan\.monthly\) \* 100;/.test(plans)) {
  fail('lib/sync/plans.ts: cents() must charge exactly the plan price (yearly or monthly) x 100.');
}

/* 7. Nothing to set up by hand */
const billing = exists('lib/sync/billing.ts') ? read('lib/sync/billing.ts') : '';
const checkout = exists('app/api/sync/checkout/route.ts') ? stripComments(read('app/api/sync/checkout/route.ts')) : '';
if (!/unit_amount:\s*cents\(plan, interval\)/.test(billing)) fail('lib/sync/billing.ts must take the amount from lib/sync/plans.ts cents().');
if (!/price_data:\s*await priceData\(/.test(checkout)) fail('app/api/sync/checkout/route.ts must hand Stripe the price inline (priceData), not a price set up by hand.');
if (/lookup_keys|price:\s*['"]price_/.test(checkout + billing)) fail('checkout must not depend on a Stripe price created by hand.');
if (!/trial_period_days:\s*TRIAL_DAYS/.test(checkout)) fail('checkout must start every plan with the free month.');
if (!/const TRIAL_NEEDS_CARD = false;/.test(checkout)) fail('GD, 2026-11-29: the free month needs no card (TRIAL_NEEDS_CARD = false).');
if (!/billingPortal\.configurations\.create/.test(billing) || !/configuration:\s*await ensurePortal\(/.test(read('app/api/sync/portal/route.ts'))) fail("Stripe's billing page must be configured through the API, not by hand.");
for (const f of CODE) if (/signInWithOtp|exchangeCodeForSession|utils\/supabase/.test(stripComments(read(f)))) fail(`${f} uses Supabase's emailed sign-in, which needs dashboard settings. Use lib/sync/session.ts.`);
const sess = exists('lib/sync/session.ts') ? stripComments(read('lib/sync/session.ts')) : '';
if (!/httpOnly:\s*true/.test(sess) || !/timingSafeEqual/.test(sess)) fail('lib/sync/session.ts must use an httpOnly cookie and a constant-time check.');

console.log('\nMUSIC SUPERVISOR TOOL -- switch off by default, no download, GPM songs only, no phone or private email');
console.log(`  files checked ........ ${CODE.length} tool files, ${DATA.length} data files`);
console.log(`  catalog .............. ${cat.tracks.length} songs, ${(cat.held_out ?? []).length} held out, ${markers?.markers?.length ?? 0} Satellite markers`);
if (problems.length) {
  console.error(`\n  FAIL -- ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('  PASS\n');
