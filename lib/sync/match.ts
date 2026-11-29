/**
 * Search for the music supervisor tool: mood, feel, moment, and how long.
 *
 * Pure functions over data/sync/catalog.v1.json. No AI makes or changes music here; this only finds
 * what is already in the catalog (GD: "We use AI for development of our business, but never for our
 * music"). The words a person types are matched against the catalogue's own tags, its song titles,
 * each section's first sung line, and the Top 250 scenarios (name, cues, and the tags each reaches for).
 *
 * LENGTH (GD, 2026-11-29): "They want a clip that lasts X amount of time. Maybe there's a little bit of
 * range in there, but let's make it as simple and quick as we possibly can."
 *   - About +/-10%: 30 s finds 27 to 33 s, shown as "about 30 seconds".
 *   - What fits: a whole section, or a run of sections next to each other, between their own measured
 *     edges (edges in the music, never inside a vocal); or, where no section fits, a stretch of the
 *     music between sections where nobody sings. A stretch is only ever taken INSIDE music already
 *     measured vocal-free, so no new cut ever lands in a voice.
 */
export type Section = {
  n: number;
  label: string;
  first_line: string | null;
  start: number;
  end: number;
  start_ok: boolean;
  end_ok: boolean;
};
export type Stretch = { start: number; end: number; where: 'opening' | 'between' | 'ending' };
export type CatalogTrack = {
  id: string;
  silo: 'gpm';
  title: string;
  artist: string;
  publisher: string;
  ascap_work_ids: string[];
  writers: string[] | null;
  credit_note: string | null;
  duration_sec: number | null;
  bpm: number | null;
  tags: { mood: string[]; themes: string[]; genre: string[]; tempo: string[]; vocals: string[]; instruments: string[] };
  sections: Section[];
  instrumental: Stretch[];
  sections_state: 'measured' | 'withheld' | 'none';
};
export type Scenario = { name: string; group: string; cues: string[]; tags: string[] };

export type Length = { seconds: number } | 'full' | null;

export type Piece = {
  kind: 'section' | 'run' | 'instrumental' | 'full';
  label: string;
  first_line: string | null;
  start: number;
  end: number;
  length: number;
};

export type Result = {
  id: string;
  title: string;
  artist: string;
  writers: string[] | null;
  credit_note: string | null;
  mood: string[];
  genre: string[];
  score: number;
  why: string[];
  pieces: Piece[];
};

export const TOLERANCE = 0.1;
export const LENGTH_CHOICES = [15, 30, 60] as const;

export const clock = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** "about 30 seconds", "about 1 minute", "about 1 minute 30 seconds". */
export function aboutLength(seconds: number): string {
  const t = Math.round(seconds);
  const m = Math.floor(t / 60);
  const s = t % 60;
  const parts: string[] = [];
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  if (s || !m) parts.push(`${s} second${s === 1 ? '' : 's'}`);
  return `about ${parts.join(' ')}`;
}

export const lengthRange = (seconds: number): [number, number] => [seconds * (1 - TOLERANCE), seconds * (1 + TOLERANCE)];

const WORDS: Record<string, number> = {
  one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, half: 0.5, fifteen: 15, twenty: 20, thirty: 30,
  forty: 40, 'forty-five': 45, fortyfive: 45, sixty: 60, ninety: 90,
};

/**
 * Pull a length out of typed words, and return what is left for mood and moment.
 * ":30", "30s", "30 sec", "30 seconds", "a minute", "1:30", "2 minutes", "90 seconds", "full song".
 */
export function parseLength(text: string): { length: Length; rest: string } {
  let rest = ` ${text} `;
  let length: Length = null;
  const take = (re: RegExp, f: (m: RegExpMatchArray) => Length) => {
    if (length) return;
    const m = rest.match(re);
    if (!m) return;
    const v = f(m);
    if (v === 'full' || (v && v.seconds > 0)) {
      length = v;
      rest = rest.replace(m[0], ' ');
    }
  };
  take(/\b(the\s+)?(full|whole|entire)\s+(song|track)\b/i, () => 'full');
  take(/(?:^|\s)(\d{1,2}):(\d{2})(?=\s|,|\.|$)/, (m) => ({ seconds: Number(m[1]) * 60 + Number(m[2]) }));
  take(/(?:^|\s):(\d{1,3})(?=\s|,|\.|$)/, (m) => ({ seconds: Number(m[1]) }));
  take(/\b(\d{1,4})\s*(?:-|\s)?\s*(s|sec|secs|second|seconds)\b/i, (m) => ({ seconds: Number(m[1]) }));
  take(/\b(\d{1,2}(?:\.\d)?)\s*(?:-|\s)?\s*(m|min|mins|minute|minutes)\b/i, (m) => ({ seconds: Math.round(Number(m[1]) * 60) }));
  take(/\b(a|an|one|two|three|four|five|half(?:\s+a)?)\s+(minute|minutes)\b/i, (m) => ({ seconds: Math.round((WORDS[m[1].toLowerCase().split(/\s/)[0]] ?? 1) * 60) }));
  take(/\b(fifteen|twenty|thirty|forty|forty-five|fortyfive|sixty|ninety)\s+(seconds?|secs?)\b/i, (m) => ({ seconds: WORDS[m[1].toLowerCase()] }));
  return { length, rest: rest.replace(/\s{2,}/g, ' ').trim() };
}

const STOP = new Set(
  'a an and the of for to in on at with from by is it its it\'s this that these those be are was were i me my we our you your he she they them his her their as but or so if then than when where what who whom which while into over under about some any all very just like more most less few lots really something someone scene shot moment moments song songs track tracks music need needs want wants looking look find me us one seconds second minute minutes sec secs'.split(
    ' ',
  ),
);

export function words(text: string): string[] {
  return String(text)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Close forms of a word, so "hopeful" finds "hope" and "romantic" finds "romance". Prefix only, nothing invented. */
const stem = (w: string) => w.replace(/(fulness|fully|ful|ness|ing|ed|ic|ly|es|s)$/u, '');
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const sa = stem(a), sb = stem(b);
  return sa.length >= 4 && sb.length >= 4 && (sa === sb || sa.startsWith(sb) || sb.startsWith(sa));
}
const hasWord = (haystack: string, w: string) => words(haystack).some((x) => sameWord(x, w));

/** Scenarios a description reaches: a cue phrase in it, or a word of the scenario's own name. */
export function scenariosFor(text: string, scenarios: Scenario[]): Scenario[] {
  const lower = ` ${String(text).toLowerCase()} `;
  const ws = words(text);
  const out: Scenario[] = [];
  for (const s of scenarios) {
    const cue = s.cues.some((c) => c && c.length > 3 && lower.includes(` ${c.toLowerCase()} `));
    const nameWords = words(s.name.replace(/\(.*?\)/g, '')).filter((w) => w.length > 3 && w !== 'general');
    const named = nameWords.some((n) => ws.some((w) => sameWord(w, n)));
    if (cue || named) out.push(s);
  }
  return out.slice(0, 6);
}

/** Every piece of a track that fits a length: sections, runs of sections, then instrumental stretches. */
export function piecesFor(t: CatalogTrack, length: Length): Piece[] {
  if (length === 'full') {
    return [{ kind: 'full', label: 'Full song', first_line: null, start: 0, end: t.duration_sec ?? 0, length: t.duration_sec ?? 0 }];
  }
  const secs = t.sections;
  const all: Piece[] = [];
  for (let i = 0; i < secs.length; i++) {
    if (!secs[i].start_ok) continue;
    for (let j = i; j < secs.length && j < i + 4; j++) {
      if (j > i && secs[j].start < secs[j - 1].end) break; // a crossing inside the run: stop there
      if (!secs[j].end_ok) continue;
      const start = secs[i].start, end = secs[j].end;
      all.push({
        kind: j === i ? 'section' : 'run',
        label: j === i ? secs[i].label : `${secs[i].label} to ${secs[j].label}`,
        first_line: secs[i].first_line,
        start,
        end,
        length: +(end - start).toFixed(2),
      });
    }
  }
  if (!length) return all.filter((p) => p.kind === 'section');
  const [lo, hi] = lengthRange(length.seconds);
  const fit = all.filter((p) => p.length >= lo && p.length <= hi).sort((a, b) => Math.abs(a.length - length.seconds) - Math.abs(b.length - length.seconds));
  if (fit.length) return fit;
  const where = { opening: 'Instrumental opening', between: 'Instrumental, between sections', ending: 'Instrumental ending' } as const;
  return t.instrumental
    .filter((s) => s.end - s.start >= lo)
    .map((s) => {
      const len = Math.min(s.end - s.start, length.seconds);
      return { kind: 'instrumental' as const, label: where[s.where], first_line: null, start: s.start, end: +(s.start + len).toFixed(2), length: +len.toFixed(2) };
    });
}

/**
 * MUSIC FIRST ("no vocals at the start"): pieces that open on music where nobody sings -- an instrumental
 * stretch alone, or an instrumental stretch running straight into the section after it, ending on that
 * section's own measured edge. The start is inside music already measured vocal-free and the end is a
 * measured edge, so no new cut lands in a voice.
 */
export function musicFirstPieces(t: CatalogTrack, length: Length): Piece[] {
  const secs = t.sections;
  const where = { opening: 'Music', between: 'Music between sections', ending: 'Music at the end' } as const;
  const all: Piece[] = [];
  for (const s of t.instrumental) {
    all.push({ kind: 'instrumental', label: `${where[s.where]}, no singing`, first_line: null, start: s.start, end: s.end, length: +(s.end - s.start).toFixed(2) });
    const j = secs.findIndex((x) => x.start >= s.end - 0.5 && x.start - s.end <= 2.5);
    if (j < 0) continue;
    for (let k = j; k < secs.length && k < j + 3; k++) {
      if (k > j && secs[k].start < secs[k - 1].end) break;
      if (!secs[k].end_ok) continue;
      all.push({
        kind: 'run',
        label: `${where[s.where]}, then ${k === j ? secs[j].label : `${secs[j].label} to ${secs[k].label}`}`,
        first_line: secs[j].first_line,
        start: s.start,
        end: secs[k].end,
        length: +(secs[k].end - s.start).toFixed(2),
      });
    }
  }
  if (!length || length === 'full') return all;
  const [lo, hi] = lengthRange(length.seconds);
  const fit = all.filter((p) => p.length >= lo && p.length <= hi);
  /* An instrumental stretch longer than asked is played from its start for the length asked: still music only. */
  const trimmed = all
    .filter((p) => p.kind === 'instrumental' && p.length > hi)
    .map((p) => ({ ...p, end: +(p.start + length.seconds).toFixed(2), length: length.seconds }));
  return [...fit, ...trimmed].sort((a, b) => Math.abs(a.length - length.seconds) - Math.abs(b.length - length.seconds));
}

/* Words for tempo, read against the catalogue's own Tempo tags. */
export const FASTER = ['uptempo', 'fast', 'upbeat', 'energetic', 'driving'];
export const SLOWER = ['slow', 'downtempo', 'midtempo', 'calm', 'mellow'];

export type Query = {
  text?: string;
  moods?: string[];
  length?: Length;
  moment?: boolean;
  /** Tag words a song must NOT carry ("not sad", "no country"). */
  exclude?: string[];
  /** Pieces that open on music, with no singing at the start. */
  musicFirst?: boolean;
};

export function search(tracks: CatalogTrack[], scenarios: Scenario[], q: Query, limit = 40): { results: Result[]; length: Length; reached: string[] } {
  let text = String(q.text ?? '').slice(0, 500);
  let length: Length = q.length ?? null;
  if (q.moment) {
    const p = parseLength(text);
    if (!length && p.length) length = p.length;
    text = p.rest;
  }
  const terms = words(text);
  const moods = (q.moods ?? []).map((m) => m.toLowerCase());
  const reached = q.moment ? scenariosFor(text, scenarios) : [];
  const scenarioTags = new Set<string>();
  for (const s of reached) for (const tag of s.tags) scenarioTags.add(tag.toLowerCase());

  const results: Result[] = [];
  const exclude = (q.exclude ?? []).map((x) => x.toLowerCase()).filter(Boolean);
  for (const t of tracks) {
    if (exclude.length) {
      const tags = [...t.tags.mood, ...t.tags.themes, ...t.tags.genre, ...t.tags.tempo, ...t.tags.vocals];
      if (exclude.some((w) => tags.some((tag) => hasWord(tag, w) || tag.toLowerCase() === w))) continue;
    }
    const tm = t.tags.mood.map((x) => x.toLowerCase());
    if (moods.length && !moods.some((m) => tm.includes(m))) continue;
    let score = moods.filter((m) => tm.includes(m)).length * 3;
    const why: string[] = moods.filter((m) => tm.includes(m)).map((m) => t.tags.mood.find((x) => x.toLowerCase() === m) ?? m);
    const tagSets: [string[], number][] = [
      [t.tags.mood, 3], [t.tags.themes, 3], [t.tags.genre, 2], [t.tags.tempo, 2], [t.tags.vocals, 2], [t.tags.instruments, 1],
    ];
    for (const w of terms) {
      for (const [set, weight] of tagSets) {
        const tag = set.find((x) => hasWord(x, w));
        if (tag) { score += weight; if (!why.includes(tag)) why.push(tag); break; }
      }
      if (hasWord(t.title, w)) score += 2;
      if (t.sections.some((s) => s.first_line && hasWord(s.first_line, w))) score += 1;
    }
    for (const tag of scenarioTags) {
      const own = [...t.tags.mood, ...t.tags.themes].find((x) => x.toLowerCase() === tag);
      if (own) { score += 1.5; if (!why.includes(own)) why.push(own); }
    }
    // Words were typed and none of them reached this song: it is not a result.
    if ((terms.length || reached.length) && score <= 0) continue;
    const pieces = q.musicFirst && length !== 'full' ? musicFirstPieces(t, length) : piecesFor(t, length);
    if (q.musicFirst && length !== 'full' && !pieces.length) continue;
    if (length && length !== 'full' && !pieces.length) continue;
    results.push({
      id: t.id,
      title: t.title,
      artist: t.artist,
      writers: t.writers,
      credit_note: t.credit_note,
      mood: t.tags.mood.slice(0, 4),
      genre: t.tags.genre.slice(0, 3),
      score: +score.toFixed(2),
      why: why.slice(0, 5),
      pieces: pieces.slice(0, 3),
    });
  }
  // Best match first; on a tie, GPM's own artist name leads (GD, 2026-11-27: GPM songs first).
  results.sort((a, b) => b.score - a.score || (a.artist === 'G Putnam Music' ? 0 : 1) - (b.artist === 'G Putnam Music' ? 0 : 1) || a.title.localeCompare(b.title));
  return { results: results.slice(0, limit), length, reached: reached.map((s) => s.name) };
}

/** The moods offered as buttons: the catalogue's own Mood/feel tags, most used first. */
export function topMoods(tracks: CatalogTrack[], n = 12): string[] {
  const c = new Map<string, { label: string; n: number }>();
  for (const t of tracks) for (const m of t.tags.mood) {
    const k = m.toLowerCase();
    const v = c.get(k) ?? { label: m, n: 0 };
    v.n++;
    c.set(k, v);
  }
  return [...c.values()].sort((a, b) => b.n - a.n).slice(0, n).map((v) => v.label);
}
