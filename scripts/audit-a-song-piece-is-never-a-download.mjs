#!/usr/bin/env node
/**
 * A SONG PIECE IS NEVER A DOWNLOAD. ONLY A WHOLE SONG IS, AND ONLY HERE. (Ported from k-kut Law 57.)
 *
 * GD, 2026-09-25: "NO DOWNLOADS EVER IS LIKELY LAW 1." · "THERE CAN BE NO FUCKING DOWNLOAD OPTION EVER SHOWING."
 * A HUG, TUG or BUG is SENT and RECEIVED, privately, stream-only. Hand over the file and there is nothing left
 * to sell.
 * GD, 2026-10-14: "Downloads ONLY from Gputnammusic.com." A FULL SONG may be bought and downloaded here
 * ("Download · $1.99" on /listen, handed over on /download). That is the only download this site offers.
 *
 * Fails when, in app/ or components/:
 *   1. a file outside FULL_SONG offers a download: a `download` attribute, an attachment Content-Disposition,
 *      a "Download" label, or the song-download endpoint;
 *   2. a file in FULL_SONG reaches a download anywhere but the full-song endpoint (/api/song-download);
 *   3. an <audio> element shows native controls without controlsList="nodownload" (the browser's own menu
 *      offers "Download" on those).
 */
import fs from 'node:fs';
import path from 'node:path';

/* The only files allowed to offer a download, and only of a whole song. */
const FULL_SONG = new Set([
  'components/listen/SongPlayer.tsx',   // "Download · $1.99" on /listen (a POST to the full-song checkout)
  'components/listen/DownloadReturn.tsx', // the bought song, handed over on return from checkout
  'app/download/page.tsx',              // where a $1.99 song buyer lands after paying
  'app/help/page.tsx',                  // names the whole-song "Download · $1.99" button in its steps; offers nothing itself
]);

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const OFFERS = [
  [/<[a-zA-Z][^<>]*?\sdownload(?:[\s=/>]|$)/m, 'a `download` attribute'],
  [/Content-Disposition['"]?\s*[:,]\s*['"`]attachment/i, 'an attachment Content-Disposition'],
  [/>\s*Download\b|['"`]Download\s*[·:|-]/, 'a "Download" label'],
  [/song-download/, 'the song-download endpoint'],
];

const problems = [];
let checked = 0;
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && !e.name.startsWith('.')) walk(p); continue; }
    if (!/\.(tsx?|jsx?)$/.test(e.name)) continue;
    checked++;
    const raw = fs.readFileSync(p, 'utf8');
    const s = strip(raw);
    const rel = p.split(path.sep).join('/');
    if (FULL_SONG.has(rel)) {
      for (const m of s.matchAll(/https?:\/\/[^\s'"`]*download[^\s'"`]*/gi)) {
        if (!/\/api\/song-download(\/info)?\?/.test(m[0])) problems.push(`${rel} reaches a download that is not the full song: ${m[0]}`);
      }
    } else {
      for (const [re, what] of OFFERS) if (re.test(s)) problems.push(`${rel} offers a download (${what}). Only a whole song downloads, and only from ${[...FULL_SONG].join(', ')}.`);
    }
    for (const m of s.matchAll(/<audio\b[\s\S]*?(?:\/>|<\/audio>)/g)) {
      const tag = m[0];
      if (/\scontrols(?=[\s/>={])/.test(tag) && !/nodownload/.test(tag)) {
        const line = raw.slice(0, raw.indexOf(tag.slice(0, 40))).split('\n').length;
        problems.push(`${rel}:${line} shows native audio controls without controlsList="nodownload"; the browser menu offers Download.`);
      }
    }
  }
}
walk('app');
walk('components');

if (checked < 100) problems.push(`only ${checked} files checked: this guard is looking in the wrong place.`);
for (const f of FULL_SONG) if (!fs.existsSync(f)) problems.push(`${f} is gone; take it off FULL_SONG in this guard.`);
if (problems.length) {
  console.error('audit-a-song-piece-is-never-a-download: FAIL');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`audit-a-song-piece-is-never-a-download: ok (${checked} files; only a whole song downloads, from ${FULL_SONG.size} known places)`);
