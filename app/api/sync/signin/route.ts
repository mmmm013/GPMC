import { createClient } from '@/utils/supabase/server';
import { syncIsOn } from '@/lib/sync/switch';
import { clean, isEmail, json, origin } from '@/lib/sync/http';

export const dynamic = 'force-dynamic';

/* Email a sign-in link (Supabase magic link). No password. `next` is a /sync path only. */
export async function POST(req: Request) {
  if (!syncIsOn()) return json({ error: 'not_found' }, 404);
  const body = (await req.json().catch(() => ({}))) as { email?: string; next?: string };
  const email = clean(body.email, 200).toLowerCase();
  if (!isEmail(email)) return json({ error: 'email' }, 400);
  const next = typeof body.next === 'string' && /^\/sync(\/[\w\-/?=&%.]*)?$/.test(body.next) ? body.next : '/sync/catalog';
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin(req)}/sync/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
  });
  if (error) return json({ error: 'send_failed' }, 502);
  return json({ ok: true });
}
