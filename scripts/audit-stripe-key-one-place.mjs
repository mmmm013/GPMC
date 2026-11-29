#!/usr/bin/env node
/**
 * GUARD: one place decides which Stripe account this site charges into -- lib/stripeSecretKey.ts.
 *
 * Until 2026-11-29 six files each read STRIPE_SECRET_KEY themselves, and that key belongs to the old
 * account (acct_1SMG1vCumnbT1kxI) whose login GD lost around 2026-09-18. Every gift, membership and music
 * supervisor checkout charged into an account nobody could open. The fix was one function; this guard
 * keeps it one function, so a new route cannot quietly go back to the old account.
 *
 * Fails the build when any file under app/, lib/ or components/ other than lib/stripeSecretKey.ts:
 *   - reads process.env.STRIPE_SECRET_KEY, GPM_STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET or
 *     GPM_STRIPE_WEBHOOK_SECRET;
 *   - constructs a Stripe client (`new Stripe(`), or imports the stripe package as a value
 *     (a type-only import is fine).
 * Also fails if lib/stripeSecretKey.ts stops putting GPM_STRIPE_SECRET_KEY first, or if it finds too few
 * files to have looked in the right place (LLBP-004: a guard that silently checks nothing is worse than none).
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const ONE_PLACE = 'lib/stripeSecretKey.ts';
const problems = [];

function walk(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      out.push(...walk(p));
    } else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(e.name)) out.push(p);
  }
  return out;
}
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const files = [...walk('app'), ...walk('lib'), ...walk('components'), 'proxy.ts', 'middleware.ts']
  .filter((f) => fs.existsSync(path.join(root, f)));
if (files.length < 50) problems.push(`only ${files.length} files found: this guard is looking in the wrong place.`);

const ENV = /process\.env\.(GPM_)?STRIPE_(SECRET_KEY|WEBHOOK_SECRET)\b|process\.env\[\s*['"`](GPM_)?STRIPE_(SECRET_KEY|WEBHOOK_SECRET)['"`]\s*\]/;
const VALUE_IMPORT = /import\s+(?!type\b)[^;]*?from\s+['"]stripe['"]|import\(\s*['"]stripe['"]\s*\)|require\(\s*['"]stripe['"]\s*\)/;

let checked = 0;
for (const f of files) {
  if (f === ONE_PLACE) continue;
  checked++;
  const s = strip(fs.readFileSync(path.join(root, f), 'utf8'));
  if (ENV.test(s)) problems.push(`${f} reads a Stripe secret from the environment itself. Use stripeClient() / stripeWebhookSecrets() from ${ONE_PLACE}.`);
  if (/new\s+Stripe\s*\(/.test(s)) problems.push(`${f} constructs its own Stripe client. Use stripeClient() from ${ONE_PLACE}.`);
  if (VALUE_IMPORT.test(s)) problems.push(`${f} imports the stripe package as a value. Use stripeClient() from ${ONE_PLACE} (import type is fine).`);
}

// Hard-coded Stripe payment links (buy.stripe.com / donate.stripe.com). Each must be a link that lives in
// acct_1UH2VsRBP1Y9IAbL (the account GD can reach), or be listed below as waiting for GD's decision.
// A link from any other account charges into an account nobody can open. Add a new link here only after
// creating it in acct_1UH2VsRBP1Y9IAbL, with an after_completion redirect back to gputnammusic.com
// (k-kut LLBP-051: Stripe's own thank-you page is a dead end).
const NEW_ACCOUNT_LINKS = new Map([
  ['https://buy.stripe.com/3cI4gB79T5CidHz7c4es00n', 'plink_1UhGFrRBP1Y9IAbLtFhxRnUE KLEAN KUTs - Digital Music Link $49'],
  ['https://buy.stripe.com/28E4gBam53uagTL9kces00o', 'plink_1UhGFwRBP1Y9IAbLyecqsbcr Mini-KUT Audio Experience $29'],
  ['https://buy.stripe.com/fZu4gBdyh3uadHz7c4es00p', 'plink_1UhGFzRBP1Y9IAbL3hs6cTaq kUpId Creator Suite $99/year'],
]);
// Old-account link still in code because what it sells is unclear: the same link is labelled
// "Sponsor", "Send to Friend ($0.13)" and "985-MESSAGE". None of these components is rendered by any
// page today. Waiting for GD. Do not add to this list.
const WAITING_FOR_GD = new Set(['https://buy.stripe.com/4gM14n4KD8Zg1zI8ZO9IQ03']);
const LINK = /https?:\/\/(?:buy|donate)\.stripe\.com\/[A-Za-z0-9_-]+/g;
let links = 0;
for (const f of files) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of s.matchAll(LINK)) {
    links++;
    const u = m[0].replace(/^http:/, 'https:');
    if (NEW_ACCOUNT_LINKS.has(u) || WAITING_FOR_GD.has(u)) continue;
    problems.push(`${f} has payment link ${m[0]}, which is not a known link in acct_1UH2VsRBP1Y9IAbL. Create it there and add it to NEW_ACCOUNT_LINKS in this guard.`);
  }
}

const one = fs.existsSync(path.join(root, ONE_PLACE)) ? fs.readFileSync(path.join(root, ONE_PLACE), 'utf8') : '';
if (!one) problems.push(`${ONE_PLACE} is missing.`);
else {
  const g = one.indexOf('process.env.GPM_STRIPE_SECRET_KEY');
  const l = one.indexOf('process.env.STRIPE_SECRET_KEY');
  if (g < 0 || l < 0 || g > l) problems.push(`${ONE_PLACE} must try GPM_STRIPE_SECRET_KEY (the account GD can reach) before STRIPE_SECRET_KEY.`);
  const gw = one.indexOf('process.env.GPM_STRIPE_WEBHOOK_SECRET');
  const lw = one.indexOf('process.env.STRIPE_WEBHOOK_SECRET');
  if (gw < 0 || lw < 0 || gw > lw) problems.push(`${ONE_PLACE} must try GPM_STRIPE_WEBHOOK_SECRET before STRIPE_WEBHOOK_SECRET.`);
  if (!/export function stripeClient\b/.test(one)) problems.push(`${ONE_PLACE} no longer exports stripeClient().`);
}

if (problems.length) {
  console.error('audit-stripe-key-one-place: FAIL');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`audit-stripe-key-one-place: ok (${checked} files; every Stripe client comes from ${ONE_PLACE}; ${links} payment links all known)`);
