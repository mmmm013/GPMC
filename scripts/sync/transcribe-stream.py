#!/usr/bin/env python3
"""Word-timed transcript of a song's STREAM file (k-kut.com/api/fm), for data/sync/listening-session.v1.json.

The listening session (GD, 2026-11-29) plays 10 s from a BLK1 or BLK2 start. A start is offered only where two
measurements agree nothing is sung: this transcript of the file a visitor actually hears, and the master word
timing in K-KUT tlv_word_seq_v1 for the same STL piece. This script makes the first of the two. It writes
timings only; it never writes audio, and each download is deleted after it is read.

  pip install faster-whisper numpy        # model small.en, CPU, int8
  python3 scripts/sync/transcribe-stream.py --out /tmp/asr 6cd55247995f a64f81e7b52e ...

Writes <out>/<stream id>.json: [{w, s, e, p}] (word, start sec, end sec, probability) for the first 150 s.
Word starts right after a pause can be stretched back over the pause by the model, so a pause counts only
where this transcript and the master timing both show it (see start_rule in the data file).
"""
import argparse, json, os, subprocess, tempfile, urllib.request
import numpy as np
from faster_whisper import WhisperModel

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--feed", default="https://www.k-kut.com/api/fm")
ap.add_argument("--model", default="small.en")
ap.add_argument("ids", nargs="+")
a = ap.parse_args()

UA = {"User-Agent": "GPM-flagship/1"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()


feed = json.loads(get(a.feed))
srcs = {t["id"]: t["src"] for t in feed.get("tracks", []) + feed.get("onRequest", [])}
model = WhisperModel(a.model, device="cpu", compute_type="int8")
os.makedirs(a.out, exist_ok=True)
for sid in a.ids:
    if sid not in srcs:
        print(sid, "NOT_IN_THE_STREAM_FEED")
        continue
    with tempfile.TemporaryDirectory() as td:
        mp3 = os.path.join(td, "s.mp3")
        open(mp3, "wb").write(get(srcs[sid]))
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp3, "-t", "150", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    segs, _ = model.transcribe(audio, language="en", word_timestamps=True, vad_filter=False,
                               condition_on_previous_text=False, beam_size=5)
    words = [dict(w=w.word.strip(), s=round(w.start, 2), e=round(w.end, 2), p=round(w.probability, 3))
             for s in segs for w in s.words]
    json.dump(words, open(os.path.join(a.out, f"{sid}.json"), "w"))
    print(sid, len(words), "words", flush=True)
