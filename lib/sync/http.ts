/* Server only. Shared answers for the /api/sync routes. */
import { NextResponse } from 'next/server';
import { syncIsOn } from './switch';
import { viewer, type Viewer } from './access';

const H = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: H });

/** The switch first: off, the route does not exist. Then a signed-in supervisor with an open plan. */
export async function guard(opts: { needAccess?: boolean } = { needAccess: true }): Promise<{ v: Viewer } | { res: NextResponse }> {
  if (!syncIsOn()) return { res: json({ error: 'not_found' }, 404) };
  const v = await viewer();
  if (!v) return { res: json({ error: 'sign_in' }, 401) };
  if (opts.needAccess !== false && !v.hasAccess) return { res: json({ error: 'no_plan' }, 402) };
  return { v };
}

export const clean = (v: unknown, max = 200) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max);
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

export function origin(req: Request): string {
  const env = process.env.NEXT_PUBLIC_BASE_URL;
  if (env) return env.replace(/\/$/, '');
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}`;
}
