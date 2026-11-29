#!/usr/bin/env node
/**
 * The music supervisor catalog (gputnammusic.com/sync), built from k-kut's own records.
 *
 * GD, 2026-11-29: "Music supervisors have not been good to me, and I've been really good to them. So I
 * kind of want to make my own name. ... It's the excellence I offer and the automation I offer that makes
 * it stand out."
 *
 * WHAT IS IN IT, AND WHO DECIDES:
 *   - Songs: k-kut config/gpm-fms.v1.json (G Putnam Music's own full songs; another silo's never join it).
 *   - GPM-published: the song's title must be a work in data/rights/ASCAP-WORKS-CATALOG-2026-10-08.csv
 *     with GPUTNAM MUSIC LLC as its publisher. ASCAP is the SSOT for tracks (GD, 2026-10-14). A song with
 *     no ASCAP work, or a cover, is HELD OUT and listed -- an absent record is not permission (LLBP-010).
 *   - Writer credits: ASCAP only (roles C, A, CA). No shares are shown (WHO-GETS-WHAT). The co-writer
 *     CMG is never named on a display surface (CLAUDE.md), so his credit reads "Full credits come with
 *     the license" -- never a guessed alias.
 *   - Tags: the catalogue's own DISCO tags (CLAUDE.md: "catalog tags are the MGS authority"),
 *     data/disco/exports/GPM-STL-PLAYLIST-METADATA-2026-09-25.csv by Track ID. Never the Comment column:
 *     it carries a phone number and a private address.
 *   - Sections and instrumental stretches: data/sync/stream-edges.v1.json, measured ON THE STREAM by
 *     scripts/sync/measure-stream-edges.py with k-kut's own edge rule. A song whose map did not sit on
 *     its stream offers the full song only.
 *   - "Find me the moment": the Top 250 scenarios, data/kkr-sayings/SLGN-AND-SCENARIOS-V1.json (name,
 *     cues, and the tags each scenario reaches for).
 *   - Satellite exclusion: every Satellite silo's item titles (data/silos/<slug>/*.manifest-v1.json) are
 *     written as hashes to data/sync/satellite-markers.v1.json, so the guard can prove no Satellite song
 *     is here without copying a partner's titles into this repository (silos stay separate in recording).
 *
 *   node scripts/sync/build-catalog.mjs --kkut /path/to/k-kut
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const KK = arg("--kkut");
if (!KK) { console.error("usage: node scripts/sync/build-catalog.mjs --kkut /path/to/k-kut"); process.exit(2); }
const kk = (p) => path.join(KK, p);
const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

function parseCsv(text) {
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') q = false; else field += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

export const normTitle = (s) => String(s).toUpperCase().replace(/[’‘`]/g, "'").replace(/&/g, " AND ").replace(/[^A-Z0-9]/g, "");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const displayTitle = (t) => (t.split(" - ")[0].replace(/\s{2,}/g, " ").trim() || t.trim());

/* ---------- inputs ---------- */
const fms = json(kk("config/gpm-fms.v1.json")).tracks;
const edges = json("data/sync/stream-edges.v1.json").tracks;
const disco = new Map(parseCsv(fs.readFileSync(kk("data/disco/exports/GPM-STL-PLAYLIST-METADATA-2026-09-25.csv"), "utf8")).map((r) => [String(r["Track ID"]), r]));
const ascapText = fs.readFileSync(kk("data/rights/ASCAP-WORKS-CATALOG-2026-10-08.csv"), "utf8").split("\n").filter((l) => !l.startsWith('"#')).join("\n");
const ascap = parseCsv(ascapText);
const scenarios = json(kk("data/kkr-sayings/SLGN-AND-SCENARIOS-V1.json")).scenarios;

/* ---------- ASCAP: work title -> works ---------- */
const works = new Map();
for (const r of ascap) {
  const k = normTitle(r["Work Title"]);
  if (!k) continue;
  const w = works.get(k) ?? new Map();
  const id = r["ASCAP Work ID"];
  const one = w.get(id) ?? { id, title: r["Work Title"], parties: [] };
  one.parties.push({ name: r["Interested Parties"], role: r["Role"] });
  w.set(id, one);
  works.set(k, w);
}

const CMG = /\bGUNN\b/i; // CLAUDE.md: CMG is named in legal and financial records only, never on a display surface.
/* ASCAP spells one writer two ways (CLAUDE.md); the house spelling is Scherer (k-kut audit-michael-scherer-is-spelled-scherer). */
const houseSpelling = (n) => n.replace(/^SHERER,/i, "SCHERER,").replace(/^MILLER, LLOYD GREGORY$/i, "MILLER, LLOYD G"); // CLAUDE.md: "Use Lloyd G Miller."
const WRITER_ROLES = new Set(["C", "A", "CA"]);

/** Title variants a catalogue file name carries that ASCAP does not: "(STRIPPED)", "2009", "-RACHEL". */
function candidates(title) {
  const base = displayTitle(title);
  const out = [base];
  out.push(base.replace(/\s*\([^)]*\)\s*/g, " ").trim());
  out.push(base.replace(/\s+\d{4}$/u, "").trim());
  out.push(base.replace(/-[A-Z]+$/u, "").trim());
  return [...new Set(out.filter(Boolean))];
}

const held = [];
const tracks = [];
for (const t of fms) {
  const why = (reason) => held.push({ id: t.id, title: displayTitle(t.internal_title), reason });
  if (/\bCOVER\b/i.test(t.internal_title)) { why("a cover: not G Putnam Music's composition"); continue; }
  let found = null;
  for (const c of candidates(t.internal_title)) { const w = works.get(normTitle(c)); if (w) { found = w; break; } }
  if (!found) { why("no ASCAP work under this title, so not shown as GPM-published until GD confirms it"); continue; }
  const list = [...found.values()];
  const gpmPublished = list.every((w) => w.parties.some((p) => p.role === "E" && /GPUTNAM MUSIC LLC/i.test(p.name)));
  if (!gpmPublished) { why("the ASCAP work does not name G Putnam Music as publisher"); continue; }

  let writers = null; let creditNote = null;
  if (list.length > 1) creditNote = "More than one ASCAP work carries this title. Full credits come with the license.";
  else {
    const names = [...new Set(list[0].parties.filter((p) => WRITER_ROLES.has(p.role) && !/^UNKNOWN,/i.test(p.name)).map((p) => houseSpelling(p.name)))];
    if (names.some((n) => CMG.test(n))) creditNote = "Full credits come with the license.";
    writers = names.filter((n) => !CMG.test(n));
  }

  const d = disco.get(String(t.stl_track_id));
  const tag = (cat) => String(d?.[`Tag category: ${cat}`] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const e = edges[t.id] ?? { state: "NOT_MEASURED" };
  if (["ERROR", "NOT_IN_THE_STREAM_FEED", "NOT_MEASURED"].includes(e.state)) { why(`its stream did not play when measured (${e.error || e.state})`); continue; }

  const measured = e.state === "MEASURED_ON_THE_STREAM";
  const sections = measured ? e.sections.map((s, i) => ({
    n: i,
    label: String(s.label || "").toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()),
    first_line: s.first_line ?? null,
    start: s.start, end: s.end,
    start_ok: !!s.start_ok, end_ok: !!s.end_ok,
  })) : [];
  const instrumental = measured ? e.instrumental.map((x) => ({ start: x.start, end: x.end, where: x.where })) : [];

  tracks.push({
    id: t.id,
    silo: "gpm",
    title: displayTitle(t.internal_title),
    artist: t.artist,
    publisher: "G Putnam Music (ASCAP)",
    ascap_work_ids: list.map((w) => w.id),
    writers,
    credit_note: creditNote,
    duration_sec: e.duration_sec ?? null,
    bpm: d?.BPM ? Number(d.BPM) || null : null,
    tags: { mood: tag("Mood/feel"), themes: tag("Lyric themes"), genre: tag("Genre"), tempo: tag("Tempo"), vocals: tag("Vocals"), instruments: tag("Instrument") },
    sections,
    instrumental,
    sections_state: measured ? "measured" : e.state === "SECTIONS_WITHHELD_TIMELINE_NOT_PROVEN_ON_THE_STREAM" ? "withheld" : "none",
  });
}

/* k-kut's list can carry one stream id twice (two catalogue rows, one file): it is offered once, and a
   held-out twin of an offered song is not listed as held. */
{
  const seen = new Set();
  for (let i = tracks.length - 1; i >= 0; i--) { if (seen.has(tracks[i].id)) tracks.splice(i, 1); else seen.add(tracks[i].id); }
  for (let i = held.length - 1; i >= 0; i--) if (seen.has(held[i].id)) held.splice(i, 1);
}

/* GPM songs first (GD, 2026-11-27): his own artist name leads, then everyone who sings his songs. */
tracks.sort((a, b) => (a.artist === "G Putnam Music" ? 0 : 1) - (b.artist === "G Putnam Music" ? 0 : 1) || a.title.localeCompare(b.title));

/* ---------- Satellite markers ---------- */
const markers = new Set();
const silosDir = kk("data/silos");
for (const slug of fs.readdirSync(silosDir)) {
  const dir = path.join(silosDir, slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.manifest-v1\.json$/u.test(f)) continue;
    for (const it of json(path.join(dir, f)).items ?? []) {
      const ti = it.title_from_metadata || String(it.file || "").replace(/\.[a-z0-9]+$/i, "").split(" - ").slice(1).join(" - ");
      if (ti && normTitle(ti)) markers.add(sha(normTitle(ti)));
    }
  }
}
/* A GPM title that a Satellite also uses is not a Satellite song; it is recorded so the guard can tell them apart. */
const sharedTitles = tracks.filter((t) => markers.has(sha(normTitle(t.title)))).map((t) => t.id);

const out = {
  schema_version: "GPM_SYNC_CATALOG_V1",
  built_on: new Date().toISOString().slice(0, 10),
  built_by: "scripts/sync/build-catalog.mjs from k-kut's records",
  authority: {
    songs: "k-kut config/gpm-fms.v1.json",
    published_and_writers: "k-kut data/rights/ASCAP-WORKS-CATALOG-2026-10-08.csv",
    tags: "k-kut data/disco/exports/GPM-STL-PLAYLIST-METADATA-2026-09-25.csv",
    sections: "data/sync/stream-edges.v1.json (measured on the stream)",
    scenarios: "k-kut data/kkr-sayings/SLGN-AND-SCENARIOS-V1.json",
  },
  counts: {
    songs_in: tracks.length,
    held_out: held.length,
    with_sections: tracks.filter((t) => t.sections_state === "measured").length,
    sections: tracks.reduce((n, t) => n + t.sections.length, 0),
    instrumental_stretches: tracks.reduce((n, t) => n + t.instrumental.length, 0),
  },
  tracks,
  held_out: held,
  scenarios: scenarios.map((s) => ({ name: s.scenario, group: s.group, cues: s.cues ?? [], tags: s.mgs ?? [] })),
};
fs.writeFileSync("data/sync/catalog.v1.json", JSON.stringify(out, null, 1) + "\n");
fs.writeFileSync("data/sync/satellite-markers.v1.json", JSON.stringify({
  schema_version: "GPM_SYNC_SATELLITE_MARKERS_V1",
  what: "sha256 of each Satellite item's normalized title (scripts/sync/build-catalog.mjs normTitle). Hashes only: a partner's titles are never copied into this repository.",
  markers: [...markers].sort(),
  gpm_titles_a_satellite_also_uses: sharedTitles,
}, null, 1) + "\n");
console.log(JSON.stringify(out.counts), "satellite markers:", markers.size, "shared titles:", sharedTitles.length);
for (const h of held) console.log("  held:", h.title, "--", h.reason);
