/* Server only. Who is signed in to the music supervisor tool, and what their plan lets them do. */
import { createClient } from '@/utils/supabase/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { planOf, type Plan } from './plans';

/**
 * Sign-in is an emailed link (Supabase magic link): no password to keep. GD hates logins for himself;
 * a supervisor needs an account, so it is the lightest one there is.
 *
 * Access = a member of an account whose Stripe subscription is trialing or active. The status is read
 * from Stripe again when it is more than an hour old, so a cancelled plan closes without a webhook.
 */
export type Account = {
  id: string;
  owner_email: string;
  plan: string;
  billing_interval: string;
  seats: number;
  status: string;
  trial_end: string | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status_checked_at: string | null;
};
export type Viewer = {
  email: string;
  role: 'owner' | 'member';
  account: Account | null;
  plan: Plan | null;
  hasAccess: boolean;
  preview?: boolean;
};

export const OPEN_STATUSES = new Set(['trialing', 'active']);

export async function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  const Stripe = (await import('stripe')).default;
  return new Stripe(key, { apiVersion: '2025-12-15.clover' });
}

export async function signedInEmail(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.email?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/**
 * LOCAL PREVIEW ONLY. `next dev` on a developer's own machine, with SYNC_LOCAL_PREVIEW_PLAN set, shows
 * the tool as that plan so its screens can be checked and photographed without a real account. It
 * cannot run in a deployment: a build is NODE_ENV=production, where this returns null.
 */
function localPreview(): Viewer | null {
  if (process.env.NODE_ENV !== 'development') return null;
  const plan = planOf(process.env.SYNC_LOCAL_PREVIEW_PLAN);
  if (!plan) return null;
  return { email: 'preview@localhost', role: 'owner', account: null, plan, hasAccess: true, preview: true };
}

async function refresh(a: Account): Promise<Account> {
  const fresh = a.status_checked_at && Date.now() - Date.parse(a.status_checked_at) < 60 * 60 * 1000;
  if (fresh || !a.stripe_subscription_id) return a;
  const s = await stripe();
  if (!s) return a;
  try {
    const sub = await s.subscriptions.retrieve(a.stripe_subscription_id);
    const item = sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined;
    const end = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
    const next = {
      status: sub.status,
      trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      status_checked_at: new Date().toISOString(),
    };
    await supabaseAdmin.from('sync_accounts').update(next).eq('id', a.id);
    return { ...a, ...next };
  } catch {
    return a;
  }
}

export async function viewer(): Promise<Viewer | null> {
  const preview = localPreview();
  if (preview) return preview;
  const email = await signedInEmail();
  if (!email) return null;
  const { data: m } = await supabaseAdmin.from('sync_members').select('account_id, role').eq('email', email).maybeSingle();
  if (!m) return { email, role: 'owner', account: null, plan: null, hasAccess: false };
  const { data: a } = await supabaseAdmin.from('sync_accounts').select('*').eq('id', m.account_id).maybeSingle();
  if (!a) return { email, role: 'owner', account: null, plan: null, hasAccess: false };
  const account = await refresh(a as Account);
  return {
    email,
    role: m.role === 'owner' ? 'owner' : 'member',
    account,
    plan: planOf(account.plan),
    hasAccess: OPEN_STATUSES.has(account.status),
  };
}
