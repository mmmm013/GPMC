/**
 * "Find me the moment" as a conversation (Team and Studio). GD, 2026-11-29: "Does the supervisor package
 * include audio, command, and chat like we're doing for them?"
 *
 * The same way MC-BOT answers on k-kut (k-kut app/api/ask-mc): from the catalogue's own records only,
 * never made up. This file only turns plain talk into a search -- a scene, a length, moods, and
 * refinements like "shorter", "more upbeat", "no vocals at the start". It finds music; it never makes,
 * changes or cuts music (GD: "We use AI for development of our business, but never for our music").
 * Pure, so every phrase can be checked without a server.
 */
import { FASTER, SLOWER, aboutLength, parseLength, words, type Length } from './match';

export type ChatState = {
  text: string;
  moods: string[];
  length: Length;
  exclude: string[];
  musicFirst: boolean;
};

export const EMPTY: ChatState = { text: '', moods: [], length: null, exclude: [], musicFirst: false };

const STEPS = [10, 15, 30, 60];

function shorter(l: Length): Length {
  if (l === null) return { seconds: 30 };
  if (l === 'full') return { seconds: 60 };
  const below = STEPS.filter((s) => s < l.seconds);
  return { seconds: below.length ? below[below.length - 1] : Math.max(5, Math.round(l.seconds * 0.66)) };
}
function longer(l: Length): Length {
  if (l === null) return { seconds: 60 };
  if (l === 'full') return 'full';
  if (l.seconds >= 60) return 'full';
  return { seconds: STEPS.find((s) => s > l.seconds) ?? 60 };
}

const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];
const MUSIC_FIRST = /\b(no (vocals?|singing|voice|words)( at| in)? (the )?(start|beginning|top|front)|music first|instrumental (start|intro|opening|beginning)|start(s|ing)? (with|on) (music|the music|an? instrumental)|(an? )?intro (first|before))\b/;
const VOCALS_FIRST = /\b(vocals? (right )?(away|first|at the start)|start(s|ing)? (with|on) (the )?(vocal|voice|singing))\b/;
const NOT = /\b(?:no|not|less|without|avoid|nothing|never)\s+(?:too\s+|so\s+|very\s+|any\s+)?([a-z][a-z'-]+)/g;
const MORE = /\b(?:more|extra|really|very)\s+([a-z][a-z'-]+)/g;
const SKIP = new Set(['vocals', 'vocal', 'singing', 'voice', 'words', 'music', 'more', 'less', 'one', 'song', 'songs', 'this', 'that', 'long', 'short']);

/**
 * Apply one thing a person said to the search so far. Returns the new search and the plain words for
 * what was understood ("about 15 seconds", "music first", "not country"), shown back to them.
 */
export function refine(prev: ChatState, said: string, moodLabels: string[]): { state: ChatState; understood: string[] } {
  const msg = ` ${String(said).toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()} `;
  const understood: string[] = [];
  if (/^\s*(start over|reset|clear( it| all)?|new search|from scratch)\b/.test(msg)) return { state: { ...EMPTY }, understood: ['starting over'] };

  const st: ChatState = { ...prev, moods: [...prev.moods], exclude: [...prev.exclude] };
  let rest = msg;

  const len = parseLength(rest);
  if (len.length) {
    st.length = len.length;
    rest = ` ${len.rest} `;
  } else if (/\b(shorter|less long|cut it down|tighter|quicker clip)\b/.test(rest)) {
    st.length = shorter(st.length);
    rest = rest.replace(/\b(shorter|less long|cut it down|tighter|quicker clip)\b/, ' ');
  } else if (/\b(longer|more time|stretch it|a bit more)\b/.test(rest)) {
    st.length = longer(st.length);
    rest = rest.replace(/\b(longer|more time|stretch it|a bit more)\b/, ' ');
  } else if (/\b(any length|whatever length|length doesn'?t matter)\b/.test(rest)) {
    st.length = null;
    rest = rest.replace(/\b(any length|whatever length|length doesn'?t matter)\b/, ' ');
  }
  if (st.length !== prev.length) understood.push(st.length === null ? 'any length' : st.length === 'full' ? 'the full song' : aboutLength(st.length.seconds));

  if (MUSIC_FIRST.test(rest)) {
    st.musicFirst = true;
    understood.push('music first, no singing at the start');
    rest = rest.replace(MUSIC_FIRST, ' ');
  } else if (VOCALS_FIRST.test(rest)) {
    st.musicFirst = false;
    understood.push('singing from the start');
    rest = rest.replace(VOCALS_FIRST, ' ');
  }

  const add: string[] = [];
  if (/\b(faster|quicker|pick (it )?up|more energy|more energetic|more upbeat|up ?tempo)\b/.test(rest)) {
    add.push(FASTER[0], 'upbeat');
    understood.push('more upbeat');
    rest = rest.replace(/\b(faster|quicker|pick (it )?up|more energy|more energetic|more upbeat|up ?tempo)\b/g, ' ');
  }
  if (/\b(slower|calmer|slow (it )?down|more mellow|softer|gentler)\b/.test(rest)) {
    add.push(SLOWER[0], 'calm');
    understood.push('slower, calmer');
    rest = rest.replace(/\b(slower|calmer|slow (it )?down|more mellow|softer|gentler)\b/g, ' ');
  }

  for (const m of rest.matchAll(NOT)) {
    const w = m[1];
    if (SKIP.has(w)) continue;
    st.exclude.push(w);
    st.moods = st.moods.filter((x) => x.toLowerCase() !== w);
    understood.push(`not ${w}`);
  }
  rest = rest.replace(NOT, ' ');
  for (const m of rest.matchAll(MORE)) {
    if (SKIP.has(m[1])) continue;
    add.push(m[1]);
    understood.push(`more ${m[1]}`);
  }
  rest = rest.replace(MORE, ' ');

  const ws = words(rest);
  const moodHits = moodLabels.filter((m) => ws.includes(m.toLowerCase()));
  if (moodHits.length) {
    st.moods = uniq([...st.moods, ...moodHits]);
    understood.push(moodHits.join(', '));
  }
  const scene = ws.filter((w) => !moodHits.some((m) => m.toLowerCase() === w));
  if (scene.length) understood.push(`“${scene.join(' ')}”`);
  st.text = uniq([...words(st.text), ...add, ...scene]).join(' ');
  st.exclude = uniq(st.exclude);
  return { state: st, understood };
}

/** One line for what the search now is, in plain words. */
export function describe(st: ChatState): string {
  const parts: string[] = [];
  if (st.length) parts.push(st.length === 'full' ? 'full song' : aboutLength(st.length.seconds));
  if (st.moods.length) parts.push(st.moods.join(', '));
  if (st.musicFirst) parts.push('music first');
  if (st.text) parts.push(`“${st.text}”`);
  if (st.exclude.length) parts.push(`not ${st.exclude.join(', not ')}`);
  return parts.join(' · ') || 'anything';
}
