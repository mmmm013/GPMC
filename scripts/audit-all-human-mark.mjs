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
 *   5. a page in public/ that plays music (an audio or video element, or an outside player in a frame) has fewer
 *      marks than players;
 *   6. the mark is sized or placed any other way than small, bottom right, on its own line under the player.
 * A component nothing imports is not on the site, so it is reported, not failed.
 *
 * NO WAITING LIST. GD, 2026-12-25: "Everything that's on this an audio product of me must have this symbol on there.
 * I don't understand why anything would not." That ended the wait for this site and for the games.
 */
import fs from 'node:fs';
import path from 'node:path';

const MARK = 'components/AllHumanMark.tsx';
const EXEMPT = {
  'components/games/SixteenBall.tsx': 'its own audio element is only the guide speaking (GD, 2026-12-04, on spoken helper voices); its songs play in VoicePlayer, which carries the mark',
  'components/GpmBot.tsx': "the helper's own spoken greeting, not a song, an Element or an instrumental (GD, 2026-12-04, on spoken helper voices)",
};

/* SMALL, BOTTOM RIGHT, THE SAME PLACE EVERY TIME. GD, 2026-12-25: "It's like copyright's always at a certain place. I
   want the AHC small. Just like copyright, just like trademark ... And I wanted it on the bottom right." The shared piece
   sets its own size and place; a page may only give it a colour or line it up with the player's own width. So: no size
   or position classes, and never inside a heading, a line of words, a link or a button. */
const ALLOWED = /^(text-(white|black|current|neutral-\d+|\[#[0-9A-Fa-f]{6}\])(\/\d+)?|p[xb]-\d(\.5)?|mx-auto|max-w-\S+)$/;
function misplaced(src, form) {
  const out = [];
  for (const t of src.matchAll(/<AllHumanMark(?:Instrumental)?\b[^>]*>/g)) {
    const cls = t[0].match(/ className="([^"]*)"/);
    const rest = t[0].replace(/ className="[^"]*"/, '');
    if (!form.test(rest) || (cls && !cls[1].split(/\s+/).every((c) => ALLOWED.test(c)))) out.push(`${t[0]} sets its own size or place`);
    const before = src.slice(0, t.index);
    for (const tag of ['button', 'a', 'p', 'h1', 'h2', 'h3', 'h4', 'label']) {
      const open = Math.max(before.lastIndexOf(`<${tag} `), before.lastIndexOf(`<${tag}>`), before.lastIndexOf(`<${tag}\n`));
      if (open > before.lastIndexOf(`</${tag}>`)) out.push(`${t[0]} sits inside a <${tag}>`);
    }
  }
  return out;
}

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
  if (!/text-\[10px\]/.test(c) || !/flex w-full justify-end/.test(c)) problems.push(`${MARK}: must stay small (10px) and at the bottom right.`);
  if (/\b(animate-|transition|duration-)/.test(c)) problems.push(`${MARK}: nothing in the mark may move or flash.`);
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
const files = [...walk('app'), ...walk('components'), ...walk('lib'), ...walk('handoff')];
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

/* An audio or video element, new Audio(), the games' gameAudio(), the games' shared wired() player, or an outside music player in a frame. */
const PLAYS = /<audio\b|<video\b|new Audio\(|\bgameAudio\(|\bwired\(|<iframe\b[^>]*(disco|playlist|soundcloud|spotify|youtube)/;
let players = 0, marked = 0;
const unused = [];
const playing = new Set();
for (const [f, raw] of src) {
  if (!f.endsWith('.tsx') || f === MARK || f.startsWith('app/api/')) continue;
  const c = code(raw);
  const plays = PLAYS.test(c);
  const uses = /<AllHumanMark\b/.test(c);
  if (uses && !plays) problems.push(`${f} shows the all-human mark but plays nothing. "Use it wisely. Don't overuse it."`);
  for (const w of misplaced(c, /^<AllHumanMark \/>$/)) problems.push(`${f}: ${w}. It is small and bottom right, on its own line under the player, every time.`);
  if (!plays) continue;
  playing.add(f);
  if (!used(f)) { unused.push(f); continue; }
  players += 1;
  if (uses) { marked += 1; continue; }
  if (EXEMPT[f]) continue;
  problems.push(`${f} plays audio and does not show GD's all-human mark. Put one <AllHumanMark /> on its own line under the player, or exempt it here with the reason.`);
}
function walkHtml(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walkHtml(p, out);
    else if (/\.html?$/.test(n)) out.push(p.split(path.sep).join('/'));
  }
  return out;
}
for (const f of walkHtml('public')) {
  const h = read(f).replace(/<!--[\s\S]*?-->/g, '');
  const n = (h.match(/<audio\b|<video\b|new Audio\(|<iframe\b[^>]*(disco|playlist|soundcloud|spotify|youtube)/gi) || []).length;
  const m2 = (h.match(/data-all-human-mark/g) || []).length;
  const m3 = (h.match(/justify-content:flex-end;margin-top:6px"><span data-all-human-mark[^>]*font-size:10px/g) || []).length;
  if (m3 !== m2) problems.push(`${f}: an all-human mark is not small and bottom right, on its own line under the player.`);
  if (n > m2) problems.push(`${f} has ${n} player(s) and ${m2} all-human mark(s). Put one under each player.`);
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
