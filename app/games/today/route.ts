import { NextResponse, type NextRequest } from 'next/server';
import { GAMES, gameOfTheDay } from '@/lib/games/list';
import { playableGames } from '@/lib/games/heardReels';

/* The Game of the day: one link that leads to a different game each day.
   A 307, never cached, so tomorrow's visitor is not sent to today's game.
   A ?src= tag rides along so the visit log can tell where the click came from. */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  /* The same list the Games page shows: a reel machine that cannot sing a line is never the Game of the day. */
  const plays = await playableGames();
  const games = GAMES.filter((g) => plays(g.href));
  const to = new URL(gameOfTheDay(new Date(), games).href, req.nextUrl.origin);
  const src = req.nextUrl.searchParams.get('src');
  to.searchParams.set('src', src || 'today');
  return NextResponse.redirect(to, { status: 307, headers: { 'Cache-Control': 'no-store' } });
}
