import { guard, json, clean, isEmail, origin } from '@/lib/sync/http';
import { makeLink } from '@/lib/sync/session';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

/* Seats. The account owner adds or removes people by email, up to the plan's seats (Solo 1, Team 5,
   Studio 15). Adding a person gives the owner a one-time join link (14 days) to send them however they
   like; no letter is sent from here. "New link" makes a fresh one for someone already added. */
export async function GET() {
  const g = await guard();
  if ('res' in g) return g.res;
  if (g.v.preview || !g.v.account) return json({ members: [{ email: g.v.email, role: 'owner' }], seats: g.v.plan?.seats ?? 1 });
  const { data } = await supabaseAdmin.from('sync_members').select('email, role, added_at').eq('account_id', g.v.account.id).order('added_at');
  return json({ members: data ?? [], seats: g.v.account.seats });
}

export async function POST(req: Request) {
  const g = await guard();
  if ('res' in g) return g.res;
  if (g.v.preview) return json({ ok: true, preview: true });
  if (!g.v.account || g.v.role !== 'owner') return json({ error: 'owner_only' }, 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; email?: string };
  const email = clean(b.email, 200).toLowerCase();
  if (!isEmail(email)) return json({ error: 'email' }, 400);
  const id = g.v.account.id;
  if (b.action === 'link') {
    const { data: m } = await supabaseAdmin.from('sync_members').select('email').eq('account_id', id).eq('email', email).maybeSingle();
    if (!m) return json({ error: 'not_found' }, 404);
    const t = await makeLink('invite', email, id, g.v.email);
    return t ? json({ ok: true, link: `${origin(req)}/sync/go/${t}` }) : json({ error: 'not_saved' }, 503);
  }
  if (b.action === 'remove') {
    if (email === g.v.email) return json({ error: 'owner' }, 400);
    await supabaseAdmin.from('sync_members').delete().eq('account_id', id).eq('email', email).eq('role', 'member');
    return json({ ok: true });
  }
  const { count } = await supabaseAdmin.from('sync_members').select('email', { count: 'exact', head: true }).eq('account_id', id);
  if ((count ?? 0) >= g.v.account.seats) return json({ error: 'seats_full' }, 409);
  const { error } = await supabaseAdmin.from('sync_members').insert({ account_id: id, email, role: 'member' });
  if (error) return json({ error: error.code === '23505' ? 'already_on_an_account' : 'not_saved' }, 409);
  const t = await makeLink('invite', email, id, g.v.email);
  return json({ ok: true, link: t ? `${origin(req)}/sync/go/${t}` : null });
}
