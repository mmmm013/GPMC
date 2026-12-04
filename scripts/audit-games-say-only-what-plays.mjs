#!/usr/bin/env node
/**
 * THE GAMES PLAY ONLY WHAT REALLY PLAYS, SAY SO HONESTLY, AND NEVER END ON NOTHING.
 *
 * GD, 2026-12-04, after the games walk: "Bug reels and hero reels never saying [a line]. ... That's got to work."
 * "What if leads nowhere?" "players see internal notes. They can't see internal notes." "word games end with nowhere
 * to go" -- "Make reels and send one word use only words that really play. And say so honestly." "Give every game's
 * screen a send this button and a way to store."
 *
 *   1. Reels: each reel keeps only words on k-kut's heard list (kind=heard-words), and a machine whose reels cannot
 *      each stop on a word that sings is not shown, listed or picked as the Game of the day.
 *   2. One word is offered to send (What if, the Love Game's Quick prize, BUG-Story's STORY line) only while k-kut
 *      says single words are on sale (wordSend).
 *   3. Every game page ends with a send or the store.
 *   4. No initials, dated rulings or developer notes in a player's text (comments are for the record).
 */
import fs from "node:fs";

const fail = [];
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : (fail.push(`${p} is missing`), ""));
const must = (f, needle, why) => { if (!read(f).includes(needle)) fail.push(`${f}: ${why}`); };
const code = (f) => read(f).replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

/* 1. reels */
must("lib/games/heardReels.ts", "kind=heard-words", "the reels no longer ask which words really sing");
must("lib/games/heardReels.ts", "reels.some((r) => !r.length)) return null", "a reel with no word that sings would still be shown");
for (const f of ["app/games/bug-reels/page.tsx", "app/games/heroes-reels/page.tsx"]) {
  must(f, "playableReels(", "the reel page plays words that may not sing");
  must(f, "redirect('/games')", "a reel machine that cannot sing a line is shown anyway");
  if (/Every pull sings/.test(read(f)) && !read(f).includes("playableReels(")) fail.push(`${f}: says every pull sings without checking`);
}
must("app/games/page.tsx", "playableGames(", "the games list shows a reel machine that cannot sing a line");
must("app/games/today/route.ts", "playableGames(", "the Game of the day can be a reel machine that cannot sing a line");
must("components/games/BugReels.tsx", "set.bonus.length > 0", "the Golden Pull's fourth reel shows with no word that sings");

for (const f of ["app/games/what-if/page.tsx", "app/games/what-if-heroes/page.tsx"]) {
  must(f, "redirect('/games')", "What if shows an empty page when no What if has a line to play");
  must(f, "state.wordSend ?", "What if promises a one-word send that cannot be made");
}

/* 2. one word is offered only while it can be sent */
must("components/games/WhatIfGame.tsx", "{wordSend && <form", "What if offers one word to send while single words cannot be sent");
must("components/games/love/LoveGame.tsx", "l.tier !== 'BUG' || heard.wordSend", "the Love Game promises a BUG prize that cannot be given");
must("components/games/BugStoryGame.tsx", "{wordSend ? (", "BUG-Story says a STORY can be sent while it cannot");
if (/No song sings/.test(code("components/games/WhatIfGame.tsx"))) fail.push("components/games/WhatIfGame.tsx: says no song sings a word, which is not what it checked");

/* 3. every game ends with a send or the store */
const ENDS = {
  "app/games/bug-reels/page.tsx": "<FindOneToSend",
  "app/games/heroes-reels/page.tsx": "<FindOneToSend",
  "app/games/love/page.tsx": "<FindOneToSend",
  "app/games/hugs-kisses-wishes/page.tsx": "<FindOneToSend",
  "app/games/soothesinger/page.tsx": "<FindOneToSend",
  "app/games/extraordinary/page.tsx": "<FindOneToSend",
  "components/games/CanIGame.tsx": "<SendElement",
  "components/games/WhatIfGame.tsx": "<SendElement",
  "components/games/BugStoryGame.tsx": "<FindOneToSend",
};
for (const [f, needle] of Object.entries(ENDS)) must(f, needle, "the game ends with no send and no way to the store");

/* 4. player text */
const files = [];
const walk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.tsx$/.test(e.name)) files.push(p); } };
walk("app/games"); walk("components/games");
for (const f of files) {
  const c = code(f);
  for (const m of c.matchAll(/[>}]([^<>{}]*[A-Za-z][^<>{}]*)[<{]|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    const t = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").trim();
    if (/(?<![A-Za-z])GD(?![A-Za-z])|\b20\d\d-\d\d-\d\d\b|\bby his table\b|\bhe asked for\b|\bwill not pretend\b/.test(t))
      fail.push(`${f}: internal note in player text: ${JSON.stringify(t.slice(0, 100))}`);
  }
}

console.log(`\nGAMES SAY ONLY WHAT PLAYS (GD, 2026-12-04)`);
if (fail.length) {
  console.error(`FAIL -- ${fail.length} problem(s):\n  - ${[...new Set(fail)].join("\n  - ")}`);
  process.exit(1);
}
console.log(`  OK: reels and words play only what sings, one word is offered only when it can be sent, every game ends on a send or the store, and ${files.length} game files carry no internal notes.`);
