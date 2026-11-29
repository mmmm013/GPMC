import { guard, json } from '@/lib/sync/http';
import { TRACKS, SCENARIOS, outOfSeason } from '@/lib/sync/catalog';
import { search, words, type Length } from '@/lib/sync/match';

export const dynamic = 'force-dynamic';

/* Search the supervisor catalog. "Find me the moment" (a scene described in words, length read from the
   same words) is Team and Studio only; Solo searches by words, moods and length. */
export async function POST(req: Request) {
  const g = await guard();
  if ('res' in g) return g.res;
  const body = (await req.json().catch(() => ({}))) as { text?: string; moods?: string[]; length?: unknown; moment?: boolean };
  const moment = !!body.moment && !!g.v.plan?.findTheMoment;
  let length: Length = null;
  if (body.length === 'full') length = 'full';
  else if (body.length && typeof body.length === 'object' && Number((body.length as { seconds?: number }).seconds) > 0) {
    length = { seconds: Math.min(1200, Number((body.length as { seconds: number }).seconds)) };
  }
  const moods = Array.isArray(body.moods) ? body.moods.slice(0, 8).map((m) => String(m).slice(0, 40)) : [];
  const text = String(body.text ?? '').slice(0, 500);

  const off = await outOfSeason();
  const typed = words(text).join(' ');
  const pool = TRACKS.filter((t) => !off.has(t.id) || (typed && typed.includes(words(t.title).join(' '))));
  const out = search(pool, SCENARIOS, { text, moods, length, moment });
  return json({ ...out, moment, momentLocked: !!body.moment && !moment });
}
