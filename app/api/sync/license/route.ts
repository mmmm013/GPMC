import { guard, json, clean, isEmail } from '@/lib/sync/http';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { trackById } from '@/lib/sync/catalog';
import { clock } from '@/lib/sync/match';

export const dynamic = 'force-dynamic';

/**
 * A license request (or, for Studio, a custom pull for a project).
 *
 * Licenses are always quoted separately by GD, per use. The subscription buys access and speed, never
 * rights. So this only RECORDS the request and tells G Putnam Music: it is stored in
 * sync_license_requests and queued in email_outbox_v1 to reachus@gputnammusic.com, where the database has
 * one. gputnammusic.com's own database (tlbqzzhhypixfbejoucr) has none as of 2026-11-29, so there the
 * stored row is the only record until a sender reads sync_license_requests (status 'new'). The outbox sender
 * writes from reachus@ and copies GD's own mailbox on the CC line (k-kut lib/buyerEmails.ts); his own
 * address is never shown to the supervisor. Studio requests are marked PRIORITY.
 * No letter is sent to the supervisor from here: wording to a customer needs GD's yes.
 */
const TO = 'reachus@gputnammusic.com';

export async function POST(req: Request) {
  const g = await guard();
  if ('res' in g) return g.res;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = b.kind === 'pull' ? 'pull' : 'license';
  if (kind === 'pull' && !g.v.plan?.customPulls) return json({ error: 'studio_only' }, 403);
  const email = clean(b.email, 200).toLowerCase() || g.v.email;
  if (!isEmail(email)) return json({ error: 'email' }, 400);
  const track = b.track_id ? trackById(clean(b.track_id, 40)) : null;
  const num = (v: unknown) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));
  const row = {
    kind,
    account_id: g.v.account?.id ?? null,
    plan: g.v.plan?.key ?? null,
    priority: !!g.v.plan?.priority,
    email,
    name: clean(b.name, 120),
    company: clean(b.company, 160),
    project: clean(b.project, 200),
    use_type: clean(b.use_type, 80),
    territory: clean(b.territory, 80),
    term: clean(b.term, 80),
    budget_range: clean(b.budget_range, 80),
    track_id: track?.id ?? null,
    track_title: track?.title ?? null,
    start_sec: track ? num(b.start_sec) : null,
    end_sec: track ? num(b.end_sec) : null,
    notes: clean(b.notes, 2000),
  };
  if (!row.project) return json({ error: 'project' }, 400);
  if (g.v.preview) return json({ ok: true, preview: true });

  const ins = await supabaseAdmin.from('sync_license_requests').insert(row).select('id').single();
  if (ins.error || !ins.data) return json({ error: 'not_saved' }, 503);

  const what = kind === 'pull' ? 'Custom pull' : 'License request';
  const piece = row.track_title
    ? `${row.track_title}${row.start_sec != null && row.end_sec != null ? `, ${clock(row.start_sec)} to ${clock(row.end_sec)}` : ', full song'}`
    : '(no song chosen)';
  const subject = `${row.priority ? 'PRIORITY -- ' : ''}${what}: ${row.project}${row.track_title ? ` -- ${row.track_title}` : ''}`;
  const body = [
    `${what} from the music supervisor tool (gputnammusic.com/sync).`,
    row.priority ? 'PRIORITY: Studio plan.' : `Plan: ${row.plan ?? 'none'}.`,
    '',
    `From: ${row.name || '(no name)'}${row.company ? `, ${row.company}` : ''} <${email}>`,
    `Project: ${row.project}`,
    `Song: ${piece}`,
    `Use: ${row.use_type || '-'}`,
    `Territory: ${row.territory || '-'}`,
    `Term: ${row.term || '-'}`,
    `Budget range: ${row.budget_range || '-'}`,
    '',
    row.notes ? `Notes:\n${row.notes}` : 'Notes: -',
    '',
    `Request id: ${ins.data.id}`,
  ].join('\n');
  await supabaseAdmin.from('email_outbox_v1').insert({
    kind: kind === 'pull' ? 'sync_custom_pull' : 'sync_license_request',
    stripe_session_id: `sync-${kind}-${ins.data.id}`,
    to_email: TO,
    subject: subject.slice(0, 200),
    body_text: body,
  });
  return json({ ok: true, id: ins.data.id });
}
