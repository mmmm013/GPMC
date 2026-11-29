import { guard, json } from '@/lib/sync/http';
import { TRACKS, SCENARIOS, outOfSeason } from '@/lib/sync/catalog';
import { search, topMoods, words, type Length } from '@/lib/sync/match';
import { refine, describe, EMPTY, type ChatState } from '@/lib/sync/chat';

export const dynamic = 'force-dynamic';

/* Find me the moment, as a conversation. Team and Studio. Answers come from the catalog only. */
const MOODS = topMoods(TRACKS, 40);

function cleanState(raw: unknown): ChatState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatState>;
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 12).map((x) => String(x).slice(0, 40)) : []);
  let length: Length = null;
  if (r.length === 'full') length = 'full';
  else if (r.length && typeof r.length === 'object' && Number(r.length.seconds) > 0) length = { seconds: Math.min(1200, Number(r.length.seconds)) };
  return { text: String(r.text ?? '').slice(0, 400), moods: list(r.moods), exclude: list(r.exclude), length, musicFirst: !!r.musicFirst };
}

export async function POST(req: Request) {
  const g = await guard();
  if ('res' in g) return g.res;
  if (!g.v.plan?.findTheMoment) return json({ error: 'team_and_studio' }, 403);
  const b = (await req.json().catch(() => ({}))) as { message?: string; state?: unknown };
  const said = String(b.message ?? '').slice(0, 400).trim();
  if (!said) return json({ error: 'message' }, 400);
  const { state, understood } = refine(b.state ? cleanState(b.state) : { ...EMPTY }, said, MOODS);

  const off = await outOfSeason();
  const typed = words(state.text).join(' ');
  const pool = TRACKS.filter((t) => !off.has(t.id) || (typed && typed.includes(words(t.title).join(' '))));
  const out = search(pool, SCENARIOS, { text: state.text, moods: state.moods, length: state.length, moment: true, exclude: state.exclude, musicFirst: state.musicFirst }, 8);

  const n = out.results.length;
  const answer = n
    ? `${n === 8 ? 'Here are the best 8' : `Here ${n === 1 ? 'is 1 song' : `are ${n} songs`}`} for: ${describe(state)}.`
    : `Nothing fits ${describe(state)} yet. Try "longer", a different mood, or "start over".`;
  return json({ state, understood, reached: out.reached, answer, results: out.results });
}
