# NK speedrun TikTok (Oct 2026)

Full-screen graphics for `nk_dervied_raw.mov` (274.32s, 1080x1920, 30fps): the
three-equation New Keynesian model derived on screen while Mike narrates,
with a slot for his background-removed footage. Composition: `src/nk/`
(Remotion id `NKSpeedrun`). Script + accuracy notes: `nk_derived_final.html`.

## Files

| Path | What |
| --- | --- |
| `nk_derived/build_transcript.py` | Corrected, word-timed transcript; every correction listed with its reason |
| `nk_derived/transcript.md` | Readable transcript (generated) |
| `src/nk/transcript.json` | Word timings the composition reads (generated) |
| `src/nk/scenes.ts` | Scene list: equations, cue phrases, highlights |
| `src/nk/NKSpeedrun.tsx` | Rendering: fit, marker highlights, captions, clock, presenter bubble, tattoo reveal |
| `src/nk/palette.ts` | `paper` (default), `graph`, `espresso` |
| `nk_derived/stills.sh` | Checkpoint stills: `nk_derived/stills.sh OUTDIR "16.5 31 48" '{"presenter":"preview"}'` |
| `public/nk/` | Media: the audio/video files are gitignored and rebuilt from the raw footage (below); the two photos are not ignored |

## The opening voiceover (Oct 15)

The footage's first 11.90s ("The people demand it ... from microfounded first
principles.") is replaced by a re-recorded line, the last of six takes in
`nk_derived/vo_intro.mov` (103.10-108.40s): "Get ready with me to speedrun the
three-equation New Keynesian model, which won the Nobel Prize in Economics
this week." Footage resumes at 11.90s, inside a measured silence before "Stay
to the very end". Everything after the cut plays 6.60s earlier.

- Cut constants: `src/nk/edit.ts` (also used by `nk_derived/splice_vo.py`).
- Transcript: `python3 nk_derived/build_transcript.py <whisper.json> src/nk/transcript_footage.json nk_derived/transcript.md`,
  then `python3 nk_derived/splice_vo.py` (writes `src/nk/transcript.json`).
- Audio (`public/nk/audio_v2.m4a`), loudness-matched across the seam (-14.6 / -15.1 LUFS either side, -14.1 overall):

```bash
ffmpeg -ss 103.10 -i nk_derived/vo_intro.mov -t 5.30 -map 0:a:0 -af "aresample=44100,highpass=f=80,volume=3.5dB,afade=t=in:d=0.02,afade=t=out:st=5.26:d=0.04" -ac 2 -c:a pcm_s16le vo_part.wav
ffmpeg -ss 11.90 -i public/nk/audio.m4a -af "afade=t=in:d=0.03" -ac 2 -ar 44100 -c:a pcm_s16le main_part.wav
ffmpeg -i vo_part.wav -i main_part.wav -filter_complex "[0][1]concat=n=2:v=0:a=1,aresample=48000,volume=7.9dB,alimiter=limit=0.79:attack=3:release=60:level=disabled" -c:a aac -b:a 256k public/nk/audio_v2.m4a
```

The circle is hidden during the voiceover and pops in at the cut; the
opening card style is `grwmStyle` (`marker` chosen; alternatives in `GRWM_STYLES`).

## Rebuilding the media in `public/nk/`

```bash
ffmpeg -i nk_dervied_raw.mov -vn -c:a copy public/nk/audio.m4a
# Loudness: +7.9 dB gain into a -2 dBFS brickwall limiter -> -14.1 LUFS, -1.7 dBTP
# (gain + limiter rather than loudnorm: linear loudnorm can't reach -14 with
# the source's -0.8 dBTP peaks, and its dynamic fallback pumps on speech).
ffmpeg -i public/nk/audio.m4a -af "aresample=48000,volume=7.9dB,alimiter=limit=0.79:attack=3:release=60:level=disabled" -c:a aac -b:a 256k public/nk/audio_norm.m4a
ffmpeg -i nk_dervied_raw.mov -an -vf "scale=540:960,fps=30" -c:v libx264 -crf 26 -pix_fmt yuv420p public/nk/proxy.mp4
ffmpeg -ss 245 -i nk_dervied_raw.mov -t 21 -an -c:v libx264 -crf 16 -pix_fmt yuv420p -r 30 public/nk/reveal.mp4
ln -f nk_dervied_raw.mov public/nk/footage.mov   # hard link, no extra disk
# Background removal (u2net_human_seg on CoreML, ~56 min for 4.5 min of footage).
# Known flaw: keeps the tote bag on the shelf behind the head in some frames.
"$HOME/Library/Application Support/HyperFrames/agent-cli/bin/hyperframes" remove-background nk_dervied_raw.mov -o public/nk/cutout.webm --quality best
# The circle plays 640x640 crops of the face region (x 190-890, y 330-1030);
# decoding the full-frame HEVC / VP9-alpha sources every frame stalled renders
# on this 16 GB Mac. Both crops are frame-aligned with the source (8228 frames).
ffmpeg -i nk_dervied_raw.mov -an -vf "crop=700:700:190:330,scale=640:640:flags=lanczos,fps=30" -c:v libx264 -crf 16 -g 30 -pix_fmt yuv420p public/nk/bubble_full.mp4
ffmpeg -c:v libvpx-vp9 -i public/nk/cutout.webm -an -vf "crop=700:700:190:330,scale=640:640:flags=lanczos,format=yuva420p" -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 26 -deadline good -cpu-used 4 -row-mt 1 -g 30 -auto-alt-ref 0 public/nk/bubble_cutout.webm
```

`me_stiglitz.png` and `keynes_bathtub.png` are Mike's photos (the bathtub
photo's second person was already blurred in the supplied file).

## Rendering

`presenter` picks what sits in the circle: `full` (the footage), `cutout`
(background-removed footage on a disc), `disc` (empty, for compositing your
own cutout). Render one at a time with `--concurrency=2`: the v6 renders
(Oct 14) only went through that way under memory pressure.

```bash
for m in full disc cutout; do
  npx remotion render src/index.ts NKSpeedrun out/nk/$(date +%F)-nk-speedrun-$m.mp4 \
    --props="{\"presenter\":\"$m\"}" --concurrency=2 --timeout=120000
done
```

`--timeout=120000`: decoding the HEVC original can exceed Remotion's 30s
per-frame default when the machine is busy (one render failed at the reveal
for exactly this reason).

`annotFont` (default `cmitalic`, Computer Modern italic) sets the face for
brace labels and asides; the alternatives tried are in `ANNOT_FONTS`.
**System-font dependency:** the
`noteworthy`/`bradley`/`chalkboard` options use macOS system fonts, which
headless Chrome finds by name on this Mac. Another machine without them
falls back to a generic cursive.

Length is the spliced audio (267.72s) + a 2.5s tail (`TAIL_SECONDS`)
holding the splits card.

**Compositing note.** In the clean render the tattoo reveal (239.1s-258.7s after the splice)
already contains the full-screen footage. Cut the cutout overlay layer for
that span, or it sits on top of the full-screen shot.

## Timing rules

- Every cue is a spoken phrase resolved against the transcript (`at()` in
  `src/nk/transcript.ts`); a phrase that stops matching throws at bundle time.
- The one exception is `REVEAL` in `NKSpeedrun.tsx`: the camera swing onto the
  arm is a continuous move with no cut, so those four times were read off the
  footage frames.
- Speedrun clock: starts on "Let's rock" (24.60s), stops at the end of "plus
  a shock" (Taylor rule done). Final 3:38.2. The Stiglitz detour is on the clock.

## Accuracy notes beyond `nk_derived_final.html`

- **The tattoo's notation differs from the derived NKPC.** The arm reads
  pi_t = E pi + beta y~_t + v_t: beta is the slope on the gap (kappa in the
  derivation), expectations carry no discount factor, and v_t is a cost-push
  shock (in the derivation, v_t is the Taylor-rule policy shock). So the
  post-reveal card is labeled "New Keynesian Phillips curve", not "the
  tattoo".
- "Hall (1978) - Nobel 2026" tag on the consumption Euler equation follows the
  repo's existing Hall/Woodford Nobel card (`src/EquationsCard.tsx`).
- The Euler underbrace says "real return" for (1+i_t)P_t/P_{t+1} (the gross
  real return), not the script's "interest, minus inflation".
