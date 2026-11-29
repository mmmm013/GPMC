/**
 * THE ONE PLACE THAT DECIDES WHICH STRIPE ACCOUNT gputnammusic.com CHARGES INTO.
 *
 * Server only. Every Stripe client on this site is made by stripeClient() below, and the guard
 * scripts/audit-stripe-key-one-place.mjs fails the build if any other file reads STRIPE_SECRET_KEY or
 * constructs a Stripe client itself.
 *
 * There are two keys of each kind, and that is not an accident or a mess. It is the record of the store
 * moving between Stripe accounts -- k-kut.com on 2026-10-03, this site on 2026-11-29.
 *
 *   GPM_STRIPE_SECRET_KEY  acct_1UH2VsRBP1Y9IAbL "I Meant" (Gregory D Putnam) -- the account he can
 *                          actually reach. Written into this project's production environment by
 *                          Vercel's own Stripe integration, prefix GPM. k-kut.com already sells from it.
 *
 *   STRIPE_SECRET_KEY      acct_1SMG1vCumnbT1kxI "G Putnam Music, LLC" -- the old account. He appears
 *                          to have lost access to that login around 2026-09-18, which is why he built the
 *                          other account from scratch that day. An API key outlives a lost login, which is
 *                          why this site kept charging into an account nobody can open: money arriving
 *                          where he cannot see it, refund it, or pay it out.
 *
 * THE NEW ONE WINS. A key in one account and a webhook, product or portal in another is the silent
 * failure: the buyer pays, the site cannot find the session, and nothing is delivered. No error, no page,
 * just a person out of pocket. The webhook signing secret follows the same order for the same reason --
 * GPM_STRIPE_WEBHOOK_SECRET is the endpoint in the new account; STRIPE_WEBHOOK_SECRET is the old one's.
 *
 * WHY THE PREFIX EXISTS AT ALL, since it looks arbitrary and is not. Vercel's Stripe integration will not
 * write STRIPE_SECRET_KEY into a project that already has one, so it was given the prefix GPM and wrote
 * GPM_STRIPE_SECRET_KEY instead. That is a far better outcome than deleting the old value would have
 * been, because the old key is now evidence rather than a casualty.
 *
 * AND THE REASON THE INTEGRATION WAS USED INSTEAD OF A PASTE. GD has a TBI and double vision. Carrying a
 * secret by hand between two dashboards cost him an entire afternoon and three abandoned keys: a macOS
 * screenshot copies an image to the clipboard, so every time he showed a session where he was, the key he
 * was carrying was erased. The integration moves the key machine-to-machine and he never sees or holds
 * it. Any future credential should go the same way. Never ask him to paste one.
 *
 * The old names stay as fallbacks so preview deployments (the integration wrote production only) keep
 * working. Remove them only when nothing reads them.
 */
import Stripe from 'stripe';

export const STRIPE_API_VERSION = '2025-12-15.clover' as const;

export function stripeSecretKey(): string {
  return process.env.GPM_STRIPE_SECRET_KEY?.trim() || process.env.STRIPE_SECRET_KEY?.trim() || '';
}

/** Which of the two answered, for an operator report. Never the value itself. */
export function stripeSecretKeySource(): 'integration' | 'legacy' | 'none' {
  if (process.env.GPM_STRIPE_SECRET_KEY?.trim()) return 'integration';
  if (process.env.STRIPE_SECRET_KEY?.trim()) return 'legacy';
  return 'none';
}

/**
 * The publishable key, same order. Nothing on this site loads Stripe.js today (every checkout is a
 * redirect to Stripe's hosted page), so nothing reads this yet; it is here so the first thing that does
 * gets the right account. NEXT_PUBLIC_ names are written out in full so Next.js can inline them.
 */
export function stripePublishableKey(): string {
  return (
    process.env.NEXT_PUBLIC_GPM_STRIPE_PUBLISHABLE_KEY?.trim() ||
    process.env.GPM_STRIPE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ||
    ''
  );
}

/**
 * The webhook signing secrets, new account first. Both are tried: a gift checkout opened in the old
 * account just before the switch still completes there, and its webhook must still be believed.
 */
export function stripeWebhookSecrets(): string[] {
  return [process.env.GPM_STRIPE_WEBHOOK_SECRET?.trim(), process.env.STRIPE_WEBHOOK_SECRET?.trim()].filter(
    (v): v is string => Boolean(v),
  );
}

/** The one way to get a Stripe client on this site. null when no key is configured. */
export function stripeClient(): Stripe | null {
  const key = stripeSecretKey();
  if (!key) return null;
  return new Stripe(key, { apiVersion: STRIPE_API_VERSION });
}
