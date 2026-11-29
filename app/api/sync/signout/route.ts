import { NextResponse } from 'next/server';
import { syncIsOn } from '@/lib/sync/switch';
import { clearSession } from '@/lib/sync/session';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!syncIsOn()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const res = NextResponse.redirect(new URL('/sync', req.url), 303);
  clearSession(res);
  return res;
}
