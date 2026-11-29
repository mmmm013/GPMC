#!/usr/bin/env node
/**
 * Create the music supervisor plans in Stripe: 3 products, 6 recurring prices.
 *
 * GD, 2026-11-29 ("yes, build it that way"): Solo $29/mo, Team $79/mo, Studio $199/mo; yearly at two
 * months free, $290 / $790 / $1,990. The 30-day free month is set on each Checkout, not on the price.
 *
 * Prints exactly what it would create, and creates NOTHING without --yes. Safe to run twice: a price whose
 * lookup key already exists is reported and skipped, never duplicated or changed.
 *
 *   STRIPE_SECRET_KEY=sk_... node scripts/sync/create-stripe-prices.mjs          # show the plan
 *   STRIPE_SECRET_KEY=sk_... node scripts/sync/create-stripe-prices.mjs --yes    # create it
 */
import Stripe from 'stripe';

const PLANS = [
  { key: 'solo', name: 'G Putnam Music for Music Supervisors: Solo', description: 'One supervisor. The full catalog, search by mood, feel, moment and length, streaming only, saved lists, license requests. Licenses are quoted separately for each use.', month: 2900, year: 29000 },
  { key: 'team', name: 'G Putnam Music for Music Supervisors: Team', description: 'Up to 5 people. Everything in Solo, plus shared lists and find me the moment. Licenses are quoted separately for each use.', month: 7900, year: 79000 },
  { key: 'studio', name: 'G Putnam Music for Music Supervisors: Studio', description: 'Agencies and studios, up to 15 people. Everything in Team, plus priority answers on license requests and custom pulls for each project. Licenses are quoted separately for each use.', month: 19900, year: 199000 },
];
/* Must match lib/sync/plans.ts lookupKey. */
const lookupKey = (plan, interval) => `gpm_sync_${plan}_${interval}ly_v1`;

const yes = process.argv.includes('--yes');
const key = process.env.STRIPE_SECRET_KEY;
if (!key) { console.error('STRIPE_SECRET_KEY is not set.'); process.exit(2); }
const stripe = new Stripe(key, { apiVersion: '2025-12-15.clover' });
const account = await stripe.accounts.retrieve().catch(() => null);
console.log(`Stripe account: ${account?.id ?? 'unknown'} (${key.startsWith('sk_live') || key.startsWith('rk_live') ? 'LIVE' : 'TEST'} key)`);

const keys = PLANS.flatMap((p) => ['month', 'year'].map((i) => lookupKey(p.key, i)));
const existing = await stripe.prices.list({ lookup_keys: keys, limit: 100, expand: ['data.product'] });
const have = new Map(existing.data.map((p) => [p.lookup_key, p]));

const todo = [];
for (const p of PLANS) {
  for (const interval of ['month', 'year']) {
    const lk = lookupKey(p.key, interval);
    const amount = p[interval];
    const found = have.get(lk);
    if (found) {
      const ok = found.unit_amount === amount && found.recurring?.interval === interval && found.currency === 'usd';
      console.log(`  EXISTS  ${lk}  ${found.id}  $${(found.unit_amount / 100).toFixed(2)}/${found.recurring?.interval}${ok ? '' : '  <-- DIFFERS from the ruled price; not changed'}`);
      continue;
    }
    todo.push({ p, interval, lk, amount });
    console.log(`  CREATE  ${lk}  "${p.name}"  $${(amount / 100).toFixed(2)} USD every ${interval}`);
  }
}
if (!todo.length) { console.log('\nNothing to create.'); process.exit(0); }
if (!yes) { console.log(`\n${todo.length} price(s) would be created. Nothing was created. Run again with --yes to create them.`); process.exit(0); }

const products = new Map();
for (const t of todo) {
  let product = products.get(t.p.key) ?? [...have.values()].find((x) => x.product?.metadata?.gpm_sync_plan === t.p.key)?.product;
  if (!product) {
    product = await stripe.products.create({ name: t.p.name, description: t.p.description, metadata: { gpm_sync_plan: t.p.key, ruled: 'GD 2026-11-29' } });
    console.log(`  created product ${product.id} ${t.p.name}`);
  }
  products.set(t.p.key, product);
  const price = await stripe.prices.create({
    product: typeof product === 'string' ? product : product.id,
    currency: 'usd',
    unit_amount: t.amount,
    recurring: { interval: t.interval },
    lookup_key: t.lk,
    metadata: { gpm_sync_plan: t.p.key, interval: t.interval },
  });
  console.log(`  created price ${price.id} ${t.lk}`);
}
console.log('\nDone.');
