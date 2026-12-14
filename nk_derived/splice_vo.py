"""Splice the re-recorded opening line onto the footage transcript.

The video opens with a voiceover (last take in nk_derived/vo_intro.mov,
5.30s from 103.10s) in place of the footage's first 11.90s ("The people
demand it ... from microfounded first principles."). Footage resumes at
11.90s, inside a measured silence (11.83-12.25s) before "Stay to the very end".

Inputs:  nk_derived/vo_intro_whisper.json (mlx-whisper large-v3-turbo, no prompt)
         src/nk/transcript_footage.json   (corrected footage transcript)
Output:  src/nk/transcript.json           (what the composition reads)

Keep VO_IN / VO_SECONDS / SRC_CUT in sync with src/nk/edit.ts and the audio
build command in nk_derived/README.md.
"""
import json, pathlib

VO_IN, VO_SECONDS, SRC_CUT = 103.10, 5.30, 11.90
SHIFT = VO_SECONDS - SRC_CUT

vo = json.load(open("nk_derived/vo_intro_whisper.json"))
vo_words = [w for s in vo["segments"] for w in s["words"] if VO_IN <= w["start"] < VO_IN + VO_SECONDS]
# ASR fixes: "Newkensian" -> "New Keynesian"; "three" "-equation" -> "three-equation"
out = []
for w in vo_words:
    text, s, e = w["word"].strip(), w["start"] - VO_IN, w["end"] - VO_IN
    if text.startswith("-") and out:
        out[-1]["text"] += text
        out[-1]["end"] = round(e, 3)
        continue
    if text.lower().startswith("newkensian"):
        mid = (s + e) / 2
        out.append(dict(text="New", start=round(s, 3), end=round(mid, 3)))
        out.append(dict(text="Keynesian" + text[len("Newkensian"):], start=round(mid, 3), end=round(e, 3)))
        continue
    out.append(dict(text=text, start=round(s, 3), end=round(e, 3)))
assert " ".join(w["text"] for w in out) == (
    "Get ready with me to speedrun the three-equation New Keynesian model, "
    "which won the Nobel Prize in Economics this week."
), " ".join(w["text"] for w in out)

foot = json.load(open("src/nk/transcript_footage.json"))
kept = [dict(text=w["text"], start=round(w["start"] + SHIFT, 3), end=round(w["end"] + SHIFT, 3)) for w in foot["words"] if w["start"] >= SRC_CUT]
assert kept[0]["text"] == "Stay", kept[0]

pathlib.Path("src/nk/transcript.json").write_text(json.dumps({
    "source": f"VO (vo_intro.mov {VO_IN}-{VO_IN + VO_SECONDS}s) + footage from {SRC_CUT}s, shifted {SHIFT:+.2f}s",
    "asr": foot["asr"],
    "words": out + kept,
}, indent=0, ensure_ascii=False))
print(len(out), "VO words +", len(kept), "footage words; first footage word at", kept[0]["start"])
