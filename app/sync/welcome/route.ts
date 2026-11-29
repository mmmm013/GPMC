import { NextResponse, type NextRequest } from 'next/server';
import { syncIsOn } from '@/lib/sync/switch';
import { stripe } from '@/lib/sync/access';
import { setSession } from '@/lib/sync/session';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { planOf } from '@/lib/sync/plans';

export const dynamic = 'force-dynamic';

/**
 * Stripe brings a new supervisor back here (LLBP-051: every payment link brings the buyer back to us).
 * The Checkout session is read from Stripe itself; its email opens the account and signs this browser in.
 * An email already on another supervisor account is never signed in from here (someone could type
 * another person's email at checkout); that person signs in the way they already do.
 * Running it twice opens nothing twice.
 */
export async function GET(req: NextRequest) {
  if (!syncIsOn()) return new NextResponse('Not found', { status: 404 });
  const fail = (why: string) => NextResponse.redirect(new URL(`/sync/signin?why=${why}`, req.url));
  const id = req.nextUrl.searchParams.get('session_id') ?? '';
  const s = await stripe();
  if (!s || !/^cs_[A-Za-z0-9_]+$/.test(id)) return fail('checkout');
  const cs = await s.checkout.sessions.retrieve(id, { expand: ['subscription'] }).catch(() => null);
  const sub = cs?.subscription && typeof cs.subscription === 'object' ? cs.subscription : null;
  const plan = planOf(cs?.metadata?.plan);
  const email = (cs?.customer_details?.email || cs?.customer_email || '').toLowerCase();
  if (!cs || !sub || !plan || cs.metadata?.source !== 'gpm_sync' || !email) return fail('checkout');

  const { data: already } = await supabaseAdmin.from('sync_members').select('account_id').eq('email', email).maybeSingle();
  const { data: mine } = await supabaseAdmin.from('sync_accounts').select('id').eq('stripe_subscription_id', sub.id).maybeSingle();
  if (already && already.account_id !== mine?.id) return fail('taken');

  const up = await supabaseAdmin
    .from('sync_accounts')
    .upsert(
      {
        owner_email: email,
        plan: plan.key,
        billing_interval: cs.metadata?.interval === 'year' ? 'year' : 'month',
        seats: plan.seats,
        stripe_customer_id: typeof cs.customer === 'string' ? cs.customer : cs.customer?.id ?? null,
        stripe_subscription_id: sub.id,
        stripe_checkout_session_id: cs.id,
        status: sub.status,
        trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        status_checked_at: new Date().toISOString(),
      },
      { onConflict: 'stripe_subscription_id' },
    )
    .select('id')
    .single();
  if (!up.data) return fail('checkout');
  await supabaseAdmin.from('sync_members').upsert({ account_id: up.data.id, email, role: 'owner' }, { onConflict: 'account_id,email' });
  const res = NextResponse.redirect(new URL('/sync/catalog', req.url));
  if (!setSession(res, email)) return fail('checkout');
  return res;
}
