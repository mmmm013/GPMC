#!/usr/bin/env node
/*
 * VOICE CONTROL IS ON EVERY PAGE.
 * GD, 2026-11-27: "I want voice control on all the pages. I want it ever present. So change whatever's on
 * there right now." And: "You need to make this as simple as possible ... Even if it's advanced level and
 * beginner level."
 *
 * The mic is components/VoiceControl.tsx, rendered inside the Ask MC-BOT corner (components/AskMcBot.tsx),
 * which app/layout.tsx mounts for every host. Any of those links breaking drops voice from every page at
 * once, and nothing on screen would say so (LLBP-044: a new surface inherits none of the old protections).
 *
 * GPUTNAMMUSIC.COM: the same guard as k-kut.com's, ported. Here the corner asks k-kut.com's /api/ask-mc (one
 * source of answers), so this also fails when that address changes, when the page may not reach k-kut.com
 * (connect-src), or when the browser is told this site may not use the microphone (Permissions-Policy).
 *
 * Fails the build when:
 *   - app/layout.tsx stops mounting <AskMcBot, or mounts it behind a host or page condition;
 *   - AskMcBot stops rendering <VoiceControl in its resting state;
 *   - AskMcBot hides itself on a page outside the known private / admin / single-ad list;
 *   - another app/**\/layout.tsx draws its own <html> (a second root that would carry no mic);
 *   - VoiceControl loses the parts GD ruled: tap only (no wake word, never continuous), the beginner line
 *     "Say what you want.", the privacy line, the typed fallback, and no recording of audio.
 */
import fs from "node:fs";
import path from "node:path";

const fail = [];
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");

const layout = read("app/layout.tsx");
const bot = read("components/AskMcBot.tsx");
const voice = read("components/VoiceControl.tsx");

if (!layout) fail.push("app/layout.tsx is missing.");
if (!bot) fail.push("components/AskMcBot.tsx is missing: the corner the mic lives in.");
if (!voice) fail.push("components/VoiceControl.tsx is missing: no page can hear anyone.");

/* 1. The layout mounts the corner, for every host, unconditionally. */
const mount = layout.match(/^([ \t]*)(.*)<AskMcBot\b[^>]*\/>/m);
if (!mount) {
  fail.push("app/layout.tsx no longer mounts <AskMcBot />, so the mic is gone from every page.");
} else {
  const line = mount[2];
  if (/[?&|]|isStandaloneHost|isIMeantHost|isHugzHost/.test(line)) {
    fail.push("app/layout.tsx mounts <AskMcBot /> behind a condition; it must be on every page.");
  }
  // Inside a host-conditional block? Look back to the nearest unclosed `{isX ? (` or `{!isX ? (`.
  const before = layout.slice(0, layout.indexOf(mount[0]));
  const opens = (before.match(/\{\s*!?is[A-Za-z]+Host\s*\?\s*\(/g) || []).length;
  const closes = (before.match(/\)\s*:\s*null\s*\}/g) || []).length;
  if (opens > closes) fail.push("app/layout.tsx mounts <AskMcBot /> inside a host-only block.");
  const hideOpen = (before.match(/<HideOnGift>/g) || []).length;
  const hideClose = (before.match(/<\/HideOnGift>/g) || []).length;
  if (hideOpen > hideClose) fail.push("app/layout.tsx wraps <AskMcBot /> in a page-hiding wrapper; it hides itself only on the listed pages.");
}

/* 2. The corner renders the mic in its resting state. */
if (bot && !/import VoiceControl from "@\/components\/VoiceControl"/.test(bot)) {
  fail.push("components/AskMcBot.tsx no longer imports VoiceControl.");
}
const resting = bot.match(/if \(!open\) \{[\s\S]*?\n  \}\n/);
if (bot && (!resting || !/<VoiceControl\b/.test(resting[0]))) {
  fail.push("components/AskMcBot.tsx does not render <VoiceControl /> beside its button.");
}

/* 3. The only pages without it: an Element someone received (the gift is the only thing there), admin, and the
      supervisors' tool, which carries its own mic and question box. */
const ALLOWED_HIDDEN = new Set(["/k/", "/mkut/", "/hug/", "/admin", "/sync"]);
const hidden = bot.match(/const HIDDEN = \[([^\]]*)\]/);
if (bot && !hidden) fail.push("components/AskMcBot.tsx: the HIDDEN list could not be read, so it cannot be checked.");
if (hidden) {
  for (const m of hidden[1].matchAll(/"([^"]+)"/g)) {
    if (!ALLOWED_HIDDEN.has(m[1])) {
      fail.push(`components/AskMcBot.tsx hides the mic on "${m[1]}", a public page. GD: "voice control on all the pages."`);
    }
  }
}

/* 4. No second root layout that would carry no mic. */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "layout.tsx" || e.name === "layout.jsx" || e.name === "layout.js") out.push(p);
  }
  return out;
}
for (const f of walk("app")) {
  if (f === path.join("app", "layout.tsx")) continue;
  if (/<html[\s>]/.test(read(f))) fail.push(`${f} draws its own <html>: a second root layout with no mic.`);
}

/* 5. What GD ruled about how it behaves. */
if (voice) {
  if (!/Say what you want\./.test(voice)) fail.push("VoiceControl: the beginner line \"Say what you want.\" is gone.");
  if (!/Nothing is recorded/.test(voice)) fail.push("VoiceControl: the one-line privacy promise is gone.");
  if (!/onType\(\)/.test(voice)) fail.push("VoiceControl: no typed fallback where the browser cannot listen.");
  if (/continuous\s*=\s*true/.test(voice)) fail.push("VoiceControl: the mic must never stay open (continuous = true).");
  if (/MediaRecorder|getUserMedia/.test(voice)) fail.push("VoiceControl: audio must never be recorded or captured by us.");
  if (/\.start\(\)/.test(voice) && !/function tap\(\)/.test(voice)) fail.push("VoiceControl: the mic may open only from a tap.");
  if (/useEffect\([^)]*\.start\(\)/s.test(voice.replace(/function tap\(\)[\s\S]*$/, ""))) {
    fail.push("VoiceControl: the mic starts on its own. It starts only when tapped.");
  }
}

/* 6. One source of answers, reachable, and a mic the browser may open. */
if (bot && !/const ASK = "https:\/\/www\.k-kut\.com\/api\/ask-mc";/.test(bot)) {
  fail.push("components/AskMcBot.tsx must ask k-kut.com's /api/ask-mc, the one place MC-BOT's answers come from.");
}
if (bot && !/fetch\(ASK,/.test(bot)) fail.push("components/AskMcBot.tsx does not send questions to ASK.");
const proxy = read("proxy.ts");
if (!/"connect-src[^"]*https:\/\/www\.k-kut\.com/.test(proxy)) fail.push("proxy.ts connect-src no longer allows https://www.k-kut.com: MC-BOT could not answer.");
if (!/'microphone=\(self\)'/.test(proxy) || /'microphone=\(\)'/.test(proxy)) {
  fail.push("proxy.ts must allow the microphone for this site (microphone=(self)) on every page, or the mic only ever opens the typing box.");
}

if (fail.length) {
  console.error("VOICE CONTROL EVERYWHERE: FAIL");
  for (const f of fail) console.error(" - " + f);
  process.exit(1);
}
console.log("VOICE CONTROL EVERYWHERE: PASS (mic in the Ask MC-BOT corner, on every page, answers from k-kut.com)");
