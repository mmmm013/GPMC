import { guard, json, clean } from '@/lib/sync/http';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { trackById } from '@/lib/sync/catalog';

export const dynamic = 'force-dynamic';

/* Saved lists. Everyone keeps their own; on Team and Studio a list can be shared with the whole account. */
type ListRow = { id: string; name: string; shared: boolean; owner_email: string; created_at: string };

async function visible(accountId: string, email: string, shareable: boolean): Promise<ListRow[]> {
  const { data } = await supabaseAdmin
    .from('sync_lists')
    .select('id, name, shared, owner_email, created_at')
    .eq('account_id', accountId)
    .order('created_at', { ascending: true });
  return ((data ?? []) as ListRow[]).filter((l) => l.owner_email === email || (shareable && l.shared));
}

export async function GET() {
  const g = await guard();
  if ('res' in g) return g.res;
  if (g.v.preview || !g.v.account) return json({ lists: [], shareable: !!g.v.plan?.sharedLists });
  const lists = await visible(g.v.account.id, g.v.email, !!g.v.plan?.sharedLists);
  const ids = lists.map((l) => l.id);
  const { data: items } = ids.length
    ? await supabaseAdmin.from('sync_list_items').select('id, list_id, track_id, label, start_sec, end_sec, added_by').in('list_id', ids).order('id')
    : { data: [] as never[] };
  return json({
    shareable: !!g.v.plan?.sharedLists,
    lists: lists.map((l) => ({
      ...l,
      mine: l.owner_email === g.v.email,
      items: (items ?? [])
        .filter((i: { list_id: string }) => i.list_id === l.id)
        .map((i: { id: number; track_id: string; label: string | null; start_sec: number | null; end_sec: number | null; added_by: string }) => ({
          ...i,
          title: trackById(i.track_id)?.title ?? 'Song no longer listed',
          artist: trackById(i.track_id)?.artist ?? '',
        })),
    })),
  });
}

export async function POST(req: Request) {
  const g = await guard();
  if ('res' in g) return g.res;
  if (g.v.preview) return json({ ok: true, preview: true });
  if (!g.v.account) return json({ error: 'no_plan' }, 402);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const accountId = g.v.account.id;
  const lists = await visible(accountId, g.v.email, !!g.v.plan?.sharedLists);
  const own = (id: unknown) => lists.find((l) => l.id === id && l.owner_email === g.v.email);
  const seen = (id: unknown) => lists.find((l) => l.id === id);

  switch (b.action) {
    case 'create': {
      const name = clean(b.name, 80) || 'My list';
      const { data, error } = await supabaseAdmin.from('sync_lists').insert({ account_id: accountId, owner_email: g.v.email, name }).select('id').single();
      return error ? json({ error: 'not_saved' }, 503) : json({ ok: true, id: data.id });
    }
    case 'add': {
      const t = trackById(clean(b.track_id, 40));
      if (!t) return json({ error: 'track' }, 400);
      let list = seen(b.list_id);
      if (!list) {
        list = lists.find((l) => l.owner_email === g.v.email);
        if (!list) {
          const { data } = await supabaseAdmin.from('sync_lists').insert({ account_id: accountId, owner_email: g.v.email, name: 'My list' }).select('*').single();
          list = data as ListRow;
        }
      }
      const n = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
      const { error } = await supabaseAdmin.from('sync_list_items').insert({
        list_id: list.id, track_id: t.id, label: clean(b.label, 120) || null, start_sec: n(b.start_sec), end_sec: n(b.end_sec), added_by: g.v.email,
      });
      return error ? json({ error: 'not_saved' }, 503) : json({ ok: true, list: list.name });
    }
    case 'remove': {
      const itemId = Number(b.item_id);
      const { data: item } = await supabaseAdmin.from('sync_list_items').select('id, list_id').eq('id', itemId).maybeSingle();
      if (!item || !seen(item.list_id)) return json({ error: 'not_found' }, 404);
      await supabaseAdmin.from('sync_list_items').delete().eq('id', itemId);
      return json({ ok: true });
    }
    case 'share': {
      if (!g.v.plan?.sharedLists) return json({ error: 'team_only' }, 403);
      const l = own(b.list_id);
      if (!l) return json({ error: 'not_found' }, 404);
      await supabaseAdmin.from('sync_lists').update({ shared: !!b.shared }).eq('id', l.id);
      return json({ ok: true });
    }
    case 'delete': {
      const l = own(b.list_id);
      if (!l) return json({ error: 'not_found' }, 404);
      await supabaseAdmin.from('sync_lists').delete().eq('id', l.id);
      return json({ ok: true });
    }
    default:
      return json({ error: 'action' }, 400);
  }
}
