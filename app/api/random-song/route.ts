import { NextResponse } from 'next/server';
import { randomSong } from '@/lib/audio/randomSong';

/* One random song to play, for the player on any page (GD, 2026-12-14: "WE NEED RNDOM PLAY OPTION").
   Hands back only what a player needs to stream it: the title, the vocalist, and the signed, expiring
   stream address. Never a file, and never the purchase link the feed carries. */
export const dynamic = 'force-dynamic';

export async function GET() {
  const song = await randomSong();
  if (!song) {
    return NextResponse.json({ error: 'No song to play right now' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json(song, { headers: { 'Cache-Control': 'no-store' } });
}
