#!/usr/bin/env node
/**
 * GD'S ALL-HUMAN MARK ON EVERY GPM AUDIO ITEM. (The same law as k-kut's audit-all-human-mark-everywhere.mjs.)
 *
 * GD, 2026-12-04: "I think we should put that all human symbol that I created on every single audio element
 * from GPM." · "yes, and full songs too" · "put it on everything ... That means elements and FMs and
 * instrumentals everywhere." · "This is just like trademarks, just like copyrights and all that. Use it wisely.
 * Don't overuse it." Ruling on record in k-kut: data/governance/ALL-HUMAN-MARK-EVERYWHERE-2026-12-04-V1.json.
 *
 * Fails when:
 *   1. components/AllHumanMark.tsx no longer draws his symbol (ah<sup>c</sup>, the footer's own) in a box,
 *      labelled "All Human Created", or moves/flashes;
 *   2. a file in app/ or components/ that PLAYS audio (an audio element or new Audio(), found by what it does,
 *      not by a list) and that something on the site uses, does not render <AllHumanMark>, and is not exempted
 *      below with a reason;
 *   3. the mark is used where nothing plays ("Don't overuse it");
 *   4. an exemption is stale.
 * A component nothing imports is not on the site, so it is reported, not failed.
 */
import fs from 'node:fs';
import path from 'node:path';

const MARK = 'components/AllHumanMark.tsx';
const EXEMPT = {
  'components/GpmBot.tsx': "AWAITING_GD: the bot's spoken greeting, not a song or an Element",
};
/* Whole areas waiting on his word, by rule rather than by file. */
const EXEMPT_UNDER = {
  'components/games/': "AWAITING_GD: the games' sound effects and clues (a mark on each may not be a good point). The game's own TUG/BUG player, components/games/VoicePlayer.tsx, carries the mark.",
};

const problems = [];
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
const code = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');

const m = read(MARK);
if (!m) problems.push(`${MARK} is missing.`);
else {
  const c = code(m);
  if (!/ah<sup>c<\/sup>/.test(c)) problems.push(`${MARK}: must draw his symbol, ah<sup>c</sup>.`);
  if (!/ALL_HUMAN_WORDS = 'All Human Created'/.test(c)) problems.push(`${MARK}: its words must be exactly "All Human Created".`);
  if (!/aria-label=\{ALL_HUMAN_WORDS\}/.test(c) || !/title=\{ALL_HUMAN_WORDS\}/.test(c)) problems.push(`${MARK}: must carry "All Human Created" as aria-label and title.`);
  if (!/\bborder\b/.test(c) || !/\brounded\b/.test(c)) problems.push(`${MARK}: the box is gone.`);
  if (/\b(animate-|transition|duration-)/.test(c)) problems.push(`${MARK}: nothing in the mark may move or flash (GD has a TBI).`);
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx|jsx|ts)$/.test(n)) out.push(p.split(path.sep).join('/'));
  }
  return out;
}
const files = [...walk('app'), ...walk('components'), ...walk('lib')];
const isBackup = (f) => /\.before[-.]|\.bak\b|\.save\b/.test(f);
const isRoute = (f) => f.startsWith('app/') && /\/(page|layout|template|not-found|error)\.tsx$/.test(f);
const src = new Map(files.filter((f) => !isBackup(f)).map((f) => [f, read(f)]));
const used = (f) => {
  if (isRoute(f)) return true;
  const stem = f.replace(/\.(tsx|jsx|ts)$/, '');
  const base = path.posix.basename(stem);
  const re = new RegExp(`(from|import\\()\\s*['"][^'"]*/${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`);
  for (const [g, s] of src) if (g !== f && re.test(s)) return true;
  return false;
};

const PLAYS = /<audio\b|new Audio\(/;
let players = 0, marked = 0;
const unused = [];
const playing = new Set();
for (const [f, raw] of src) {
  if (!f.endsWith('.tsx') || f === MARK || f.startsWith('app/api/')) continue;
  const c = code(raw);
  const plays = PLAYS.test(c);
  const uses = /<AllHumanMark\b/.test(c);
  if (uses && !plays) problems.push(`${f} shows the all-human mark but plays nothing. "Use it wisely. Don't overuse it."`);
  if (!plays) continue;
  playing.add(f);
  if (!used(f)) { unused.push(f); continue; }
  players += 1;
  if (uses) { marked += 1; continue; }
  if (EXEMPT[f] || Object.keys(EXEMPT_UNDER).some((d) => f.startsWith(d))) continue;
  problems.push(`${f} plays audio and does not show GD's all-human mark. Put one <AllHumanMark /> beside the player, or exempt it here with the reason.`);
}
for (const f of Object.keys(EXEMPT)) if (!playing.has(f)) problems.push(`${f} is exempted but no longer plays audio (or is gone). Remove it from EXEMPT.`);

console.log("\nGD'S ALL-HUMAN MARK (gputnammusic.com)");
console.log(`  players on the site ..... ${players}`);
console.log(`  carry the mark .......... ${marked}`);
console.log(`  unused player files ..... ${unused.length} (nothing imports them; not on the site)`);
if (problems.length) {
  console.error(`\nFAIL  ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
if (players < 10) { console.error(`FAIL  only ${players} players found; this guard is looking in the wrong place.`); process.exit(1); }
console.log('PASS  every GPM audio item on the site shows the all-human mark.');
