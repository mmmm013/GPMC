import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { syncIsOn } from '@/lib/sync/switch';

export const dynamic = 'force-dynamic';

/* Where the emailed sign-in link lands: trade its code for a session, then go on to a /sync page. */
export async function GET(req: NextRequest) {
  if (!syncIsOn()) return new NextResponse('Not found', { status: 404 });
  const code = req.nextUrl.searchParams.get('code');
  const nextRaw = req.nextUrl.searchParams.get('next') ?? '/sync/catalog';
  const next = /^\/sync(\/[\w\-/?=&%.]*)?$/.test(nextRaw) ? nextRaw : '/sync/catalog';
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, req.url));
  }
  return NextResponse.redirect(new URL('/sync/signin?again=1', req.url));
}
