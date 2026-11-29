import { guard, json, origin } from '@/lib/sync/http';
import { makeLink } from '@/lib/sync/session';

export const dynamic = 'force-dynamic';

/* "Sign in on another device": a one-time link, good for 30 minutes, for the person already signed in. */
export async function POST(req: Request) {
  const g = await guard({ needAccess: false });
  if ('res' in g) return g.res;
  if (g.v.preview) return json({ url: `${origin(req)}/sync/go/preview-link-not-real` });
  if (!g.v.account) return json({ error: 'no_plan' }, 402);
  const t = await makeLink('device', g.v.email, g.v.account.id, g.v.email);
  return t ? json({ url: `${origin(req)}/sync/go/${t}`, minutes: 30 }) : json({ error: 'not_saved' }, 503);
}
