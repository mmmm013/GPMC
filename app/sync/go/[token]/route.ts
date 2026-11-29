import { NextResponse, type NextRequest } from 'next/server';
import { syncIsOn } from '@/lib/sync/switch';
import { setSession, useLink } from '@/lib/sync/session';

export const dynamic = 'force-dynamic';

/* A one-time sign-in link: a join link from the account owner, or one made on another signed-in device. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!syncIsOn()) return new NextResponse('Not found', { status: 404 });
  const { token } = await params;
  const email = await useLink(token);
  if (!email) return NextResponse.redirect(new URL('/sync/signin?why=link', req.url));
  const res = NextResponse.redirect(new URL('/sync/catalog', req.url));
  if (!setSession(res, email)) return NextResponse.redirect(new URL('/sync/signin?why=link', req.url));
  return res;
}
