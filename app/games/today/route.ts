import { NextResponse, type NextRequest } from 'next/server';
import { GAMES, gameOfTheDay } from '@/lib/games/list';
import { playableReelGames } from '@/lib/games/heardReels';

/* The Game of the day: one link that leads to a different game each day.
   A 307, never cached, so tomorrow's visitor is not sent to today's game.
   A ?src= tag rides along so the visit log can tell where the click came from. */
export const dynamic = 'force-dynamic';

const REEL_GAMES = new Set(['/games/bug-reels', '/games/heroes-reels']);

export async function GET(req: NextRequest) {
  /* The same list the Games page shows: a reel machine that cannot sing a line is never the Game of the day. */
  const reels = await playableReelGames();
  const games = GAMES.filter((g) => !REEL_GAMES.has(g.href) || reels.has(g.href));
  const to = new URL(gameOfTheDay(new Date(), games).href, req.nextUrl.origin);
  const src = req.nextUrl.searchParams.get('src');
  to.searchParams.set('src', src || 'today');
  return NextResponse.redirect(to, { status: 307, headers: { 'Cache-Control': 'no-store' } });
}
