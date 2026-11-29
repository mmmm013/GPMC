#!/usr/bin/env python3
"""Where each section of each song starts and ends IN THE FILE A SUPERVISOR HEARS.

Music supervisor tool (gputnammusic.com/sync). GD, 2026-11-29: a supervisor asks for a length
(":15 · :30 · :60 · Full song") and gets sections, or runs of sections, that fit -- "edges sit in the
music, never inside a vocal", and "it never makes a new cut on the fly that cuts a vocal".

Why this is measured and not copied: the section times in k-kut (data/kkr-song-sections) were measured
on the vault master. The file that streams (k-kut.com/api/fm) is not always the same edit -- on
2026-11-29 one song's stream ran 264.6 s against a 233.0 s master. A time read off one file and played
on another plays the wrong place, and every check that trusts the map passes (LLBP-023). So:

  1. Each song's stream is fetched once and read with k-kut's OWN edge rule, imported from
     <k-kut>/scripts/kkr/vtp_edges.py (one rule, one place -- LLBP-005; the #466 rule):
     vocal_curve, song_vocal_level, element_edges.
  2. The section map is tested against the stream's own vocal curve. If the sung spans do not sit
     where the stream sings , the song's sections are
     WITHHELD: it is offered as a full song only. Never shifted by a guess.
     "Sits where the stream sings" = at the map's own times (no shift), the vocal level inside the sung
     spans is at least 1.1x the level outside them, within 3% of the best score at any shift up to 40 s,
     and at least 1.15x the median score over all shifts (a clear peak, not a flat field).
  3. Each section's two edges come from element_edges, from the gap each sits in. An edge where the
     voices run together (blended) is not offered as an edge.
  4. Instrumental stretches are the music between sections, outside a breath margin, where the
     stream's own vocal curve stays quiet. Nothing is rendered; these are times in the stream.

Nothing here writes audio. Each download is deleted as soon as it is read.

  python3 scripts/sync/measure-stream-edges.py --kkut /path/to/k-kut --out data/sync/stream-edges.v1.json
"""
import argparse, json, os, subprocess, sys, tempfile, time, urllib.request
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--kkut", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--feed", default="https://www.k-kut.com/api/fm")
ap.add_argument("--only", default="")
a = ap.parse_args()

sys.path.insert(0, os.path.join(a.kkut, "scripts", "kkr"))
import vtp_edges as V  # noqa: E402  k-kut's own edge rule

UA = {"User-Agent": "GPM-flagship/1"}
BREATH_BEFORE, BREATH_AFTER = 0.45, 0.65   # data/swsp/in-pix-riff-register-v1.json margins_sec
SHORTEST_STRETCH = 4.0                     # the same register's swsp_floor_sec; a stretch shorter is not offered
MAX_SHIFT, STEP = 40.0, 0.1


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()


fms = {t["stl_track_id"]: t for t in json.load(open(os.path.join(a.kkut, "config/gpm-fms.v1.json")))["tracks"]}
by_id = {t["id"]: t for t in fms.values()}
feed = json.loads(get(a.feed))
srcs = {t["id"]: t["src"] for t in feed.get("tracks", []) + feed.get("onRequest", [])}


def sections_of(stl):
    p = os.path.join(a.kkut, "data/kkr-song-sections", f"src-{stl}.song-sections-v1.json")
    if not os.path.exists(p):
        return None
    out = []
    for s in json.load(open(p))["sections"]:
        fs = s.get("first_sung_word_start_sec", s.get("start_sec"))
        le = s.get("last_sung_word_end_sec", s.get("end_sec"))
        if fs is None or le is None or le <= fs:
            continue
        out.append(dict(blk=s["blk"], label=s.get("section_label") or s.get("section"), first_line=s.get("first_line"),
                        last_line=s.get("last_line"), first=float(fs), last=float(le)))
    return sorted(out, key=lambda x: x["first"]) or None


def fit(e, spans, dur):
    """How well the sung spans sit on the stream's vocal curve at each shift. Returns (best_shift, score_at_0, best, median)."""
    n = len(e)
    cs = np.concatenate([[0.0], np.cumsum(e)])
    total = cs[-1]
    shifts = np.arange(-MAX_SHIFT, MAX_SHIFT + 1e-9, STEP)
    scores = []
    for o in shifts:
        inside, frames = 0.0, 0
        for s0, s1 in spans:
            i0 = int(max(0, min(n, (s0 + o) / V.HOP)))
            i1 = int(max(0, min(n, (s1 + o) / V.HOP)))
            if i1 > i0:
                inside += cs[i1] - cs[i0]
                frames += i1 - i0
        out_frames = n - frames
        if frames < 10 or out_frames < 10:
            scores.append(0.0)
            continue
        scores.append((inside / frames) / max(1e-9, (total - inside) / out_frames))
    scores = np.array(scores)
    b = int(np.argmax(scores))
    zero = int(np.argmin(np.abs(shifts)))
    return float(round(shifts[b], 2)), float(scores[zero]), float(scores[b]), float(np.median(scores))


def measure(fm_id, stl):
    secs = sections_of(stl)
    src = srcs.get(fm_id)
    if not src:
        return dict(state="NOT_IN_THE_STREAM_FEED")
    with tempfile.TemporaryDirectory() as td:
        mp3 = os.path.join(td, "s.mp3")
        open(mp3, "wb").write(get(src))
        dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3],
                                   capture_output=True, text=True).stdout.strip() or 0)
        if not secs:
            return dict(state="NO_SECTION_MAP", duration_sec=round(dur, 2))
        e = V.vocal_curve(mp3)
    spans = [(s["first"], s["last"]) for s in secs]
    shift, at0, best, med = fit(e, spans, dur)
    rec = dict(duration_sec=round(dur, 2), fit=dict(best_shift_sec=shift, score_at_zero=round(at0, 3), best_score=round(best, 3), median_score=round(med, 3)))
    if at0 < 1.1 or at0 < 0.97 * best or at0 < 1.15 * med:
        rec["state"] = "SECTIONS_WITHHELD_TIMELINE_NOT_PROVEN_ON_THE_STREAM"
        return rec
    level = V.song_vocal_level(e, spans)
    thr = level * V.QUIET_OF_VOCAL
    out = []
    for i, s in enumerate(secs):
        prev_end = secs[i - 1]["last"] if i > 0 else None
        next_start = secs[i + 1]["first"] if i + 1 < len(secs) else None
        ed = V.element_edges(e, level, prev_end, s["first"], s["last"], next_start, dur)
        out.append(dict(blk=s["blk"], label=s["label"], first_line=s["first_line"], last_line=s["last_line"],
                        start=ed["cut_start"], end=ed["cut_end"], start_ok=not ed["start_blended"], end_ok=not ed["end_blended"],
                        start_why=ed["start_why"], end_why=ed["end_why"]))
    for i in range(len(out) - 1):  # neighbours whose edges cross share a voice: neither edge is offered
        if out[i]["end"] > out[i + 1]["start"]:
            out[i]["end_ok"] = out[i + 1]["start_ok"] = False
            out[i]["end_why"] = out[i + 1]["start_why"] = "CROSSES_THE_NEXT_SECTION"
    stretches = []
    edges = [None] + secs + [None]
    for i in range(len(edges) - 1):
        left, right = edges[i], edges[i + 1]
        t0 = (left["last"] + BREATH_AFTER) if left else 0.0
        t1 = (right["first"] - BREATH_BEFORE) if right else dur
        if t1 - t0 < SHORTEST_STRETCH:
            continue
        i0, i1 = int(t0 / V.HOP), min(len(e), int(t1 / V.HOP))
        loud = float(np.mean(e[i0:i1] > thr)) if i1 > i0 else 1.0
        if loud > 0.02:
            continue  # something sings in here that the section map does not name; not offered as instrumental
        where = "opening" if not left else ("ending" if not right else "between")
        stretches.append(dict(start=round(t0, 2), end=round(t1, 2), where=where, vocal_frames_share=round(loud, 4)))
    rec.update(state="MEASURED_ON_THE_STREAM", level=round(level, 6), sections=out, instrumental=stretches)
    return rec


result = {}
targets = [(t["id"], t["stl_track_id"]) for t in fms.values()]
if a.only:
    targets = [x for x in targets if x[0] in a.only.split(",")]
prior = json.load(open(a.out))["tracks"] if os.path.exists(a.out) and not a.only else {}
for k, (fm_id, stl) in enumerate(targets):
    if fm_id in prior and prior[fm_id].get("state") != "ERROR":
        result[fm_id] = prior[fm_id]
        continue
    t0 = time.time()
    try:
        result[fm_id] = dict(stl_track_id=stl, **measure(fm_id, stl))
    except Exception as ex:  # one song failing never stops the rest; it is recorded, never guessed
        result[fm_id] = dict(stl_track_id=stl, state="ERROR", error=str(ex)[:300])
    print(f"{k + 1}/{len(targets)} {fm_id} {result[fm_id]['state']} {time.time() - t0:.1f}s", flush=True)
    if (k + 1) % 10 == 0 and not a.only:
        json.dump(dict(tracks=result), open(a.out, "w"))

doc = dict(
    schema_version="GPM_SYNC_STREAM_EDGES_V1",
    measured_on=time.strftime("%Y-%m-%d"),
    edge_rule="k-kut scripts/kkr/vtp_edges.py element_edges (the #466 rule), run on the stream file itself",
    instrumental_rule=f"music between sections, {BREATH_AFTER}s after a voice leaves and {BREATH_BEFORE}s before one arrives, "
                      f"at least {SHORTEST_STRETCH}s, with under 2% of frames at half the song's vocal level",
    tracks=result,
)
if not a.only:
    json.dump(doc, open(a.out, "w"), indent=1)
else:
    print(json.dumps(doc, indent=1)[:4000])
