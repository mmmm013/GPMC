import type { NextRequest } from 'next/server';
import { guard, json } from '@/lib/sync/http';
import { streamSrc } from '@/lib/sync/catalog';

export const dynamic = 'force-dynamic';

/* One song's stream address, for a signed-in supervisor. A signed, expiring stream (k-kut.com/api/fm),
   played in the page. Never a file and never a download: no download link is ever returned here. */
export async function GET(req: NextRequest) {
  const g = await guard();
  if ('res' in g) return g.res;
  const id = String(req.nextUrl.searchParams.get('id') ?? '').slice(0, 40);
  const src = await streamSrc(id);
  if (!src) return json({ error: 'unavailable' }, 404);
  return json({ src });
}
