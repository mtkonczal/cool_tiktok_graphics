# Video editing tools

What's installed on this Mac (Apple M3, 16 GB) for editing real footage:
cutting, cleaning audio, transcribing, captioning. Everything was installed and
smoke-tested on 2026-10-12 against `IMG_6920.MOV` (20.5s iPhone clip).

This is separate from the chart engine. Chart videos still go through
`specs/*.json` → `make.sh` → Remotion, as described in `CLAUDE.md`. These tools
are for footage someone shot.

## Quick reference

| Job | Tool | Command |
|---|---|---|
| Trim, cut, join, re-encode, inspect | ffmpeg 9.0.2 (`ffmpeg-full`) | `ffmpeg`, `ffprobe` |
| Burn in captions (plain) | ffmpeg `subtitles` / `ass` / `drawtext` filters | see recipes |
| Burn in captions (styled, on-brand) | Remotion in this repo, or HyperFrames | see below |
| Transcribe, best default | mlx-whisper, large-v3-turbo on the Apple GPU | `mlx_whisper` |
| Transcribe, fast English | parakeet-mlx (Parakeet TDT 0.6B v3) | `parakeet-mlx` |
| Exact word timing / speaker labels | WhisperX (forced alignment, pyannote) | `whisperx` |
| Quick draft transcript inside ffmpeg | ffmpeg `whisper` filter (whisper.cpp) | see recipes |
| whisper.cpp directly | whisper.cpp 1.9.5 | `whisper-cli` |
| Original Whisper (slow, CPU) | openai-whisper | `whisper` |
| Cut silences / dead air | auto-editor 29.3.1 | `auto-editor` |
| Neural denoise of speech | DeepFilterNet3 | `deepFilter` |
| Light denoise, EQ, loudness | ffmpeg `afftdn`, `anlmdn`, `highpass`, `deesser`, `loudnorm` | see recipes |
| Find shot boundaries | PySceneDetect 0.7.2 (OpenCV backend) | `scenedetect` |
| Stabilize shaky footage | ffmpeg `vidstabdetect` + `vidstabtransform` | see recipes |
| Time-stretch / pitch | ffmpeg `rubberband` | |
| HTML-based video compositions, captions, overlays | HyperFrames 0.8.150 | see below |

Node is 26.11.1 (Homebrew). A full Remotion render of
`specs/jobs-day/unemployment-rate.json` was checked on it.

## Where things live

- **Python CLIs**: each in its own `uv` tool environment under
  `~/.local/share/uv/tools/`, executables in `~/.local/bin/`. Isolated on
  purpose: WhisperX and DeepFilterNet pin conflicting torch versions
  (DeepFilterNet needs `torch<2.1` on Python 3.11). Upgrade one with
  `uv tool upgrade <name>`. Don't `pip install` these into the system Python.
- **ffmpeg-full** is keg-only in Homebrew and has been force-linked over the
  slim `ffmpeg` formula (`brew unlink ffmpeg && brew link --force --overwrite
  ffmpeg-full`). If `brew upgrade` ever relinks the slim one, the `whisper`,
  `subtitles` and `drawtext` filters disappear; rerun that link command.
- **Models** (all downloaded on first use):
  - `~/.cache/whisper/`: openai-whisper `large-v3.pt`, `medium.pt` (4.3 GB)
  - `~/.cache/huggingface/hub/`: mlx-whisper turbo, Parakeet v3,
    faster-whisper turbo for WhisperX (about 3.8 GB)
  - `~/.cache/torch/`: WhisperX's wav2vec2 alignment model (369 MB)
  - `~/.cache/whisper.cpp/ggml-large-v3-turbo-q5_0.bin` (560 MB), for the
    ffmpeg filter and `whisper-cli`
  - `~/Library/Caches/DeepFilterNet/` (8 MB)
- **HyperFrames**: desktop app at `/Applications/HyperFrames.app`. CLI at
  `~/Library/Application Support/HyperFrames/agent-cli/bin/hyperframes` (not on
  PATH, ships its own Node 24). Its skills are loaded in Claude Code.
  Telemetry is off via `HYPERFRAMES_NO_TELEMETRY`.

**Disk is tight**: 12 GB free after this install. Check `df -h ~` before pulling
another model. The cheapest thing to delete is `~/.cache/whisper/medium.pt`
(1.5 GB), which nothing here needs.

## Transcription: which one

All five ran on the same 20.5s clip of two people talking over each other:

| Tool | Notable result |
|---|---|
| openai-whisper large-v3 (CPU) | "Two nines are 18..."; skipped the 10.4s line entirely |
| mlx-whisper large-v3-turbo | Caught the 10.4s line the others missed; heard "lions" for "nines" |
| parakeet-mlx v3 | Wrote numbers as words ("eighteen"); merged the last lines |
| WhisperX turbo + alignment | Best per-word timing, but heard "dude" for "babe" and duplicated a line with drifted timestamps |
| ffmpeg `whisper` filter | Fixed 3s chunks, so cue timing is coarse; invented a line |

What to take from that:

1. **Default to `mlx_whisper` with large-v3-turbo.** Accurate, runs on the GPU,
   and has word timestamps.
2. **Use `parakeet-mlx` for long, clean, single-speaker English** (podcasts,
   talking-head). Fast, but it spells out numbers, which matters for econ
   content.
3. **Use `whisperx` when caption timing has to be word-exact** (word-by-word
   highlight captions) or you need speaker labels. It runs on CPU here, so it's
   slow on long files. Diarization needs a Hugging Face token in `HF_TOKEN`
   that you set yourself, after accepting the pyannote model terms.
4. **Crosstalk breaks every model.** Every transcript needs a human read before
   it goes on screen. Denoising first (`deepFilter`) helps some.
5. Pass `--language en` to any of them. It skips detection and avoids odd
   failures on short clips.

## Recipes

**Prep an iPhone clip first.** iPhone MOVs carry an extra Apple spatial-audio
track (`apple_apac`) plus metadata streams. auto-editor fails on them with
"Decoder not found." Keep just the main video and AAC audio, with no re-encode:

```bash
ffmpeg -i IMG_XXXX.MOV -map 0:v:0 -map 0:a:0 -c copy clean.mov
```

**Pull audio for transcription**:

```bash
ffmpeg -i clean.mov -vn -ac 1 -ar 16000 audio16k.wav   # for Whisper/Parakeet
ffmpeg -i clean.mov -vn -ac 1 -ar 48000 audio48k.wav   # for DeepFilterNet
```

**Transcribe**:

```bash
mlx_whisper audio16k.wav --model mlx-community/whisper-large-v3-turbo --language en --word-timestamps True --output-format all --output-dir tx
parakeet-mlx audio16k.wav --output-format srt --output-dir tx
whisperx audio16k.wav --model large-v3-turbo --language en --device cpu --compute_type int8 --output_format json --output_dir tx
```

**Cut by timestamp** (re-encode for frame-accurate cuts; `-c copy` snaps to
keyframes):

```bash
ffmpeg -i clean.mov -ss 3.2 -to 8.5 -c:v libx264 -crf 18 -c:a aac part1.mp4
```

**ffmpeg 9 removed `-filter_complex_script`.** For a long filter graph kept
in a file, use `-/filter_complex graph.txt` (the `-/` prefix reads any
option's value from a file).

**Join clips** (same codec/size): list files in `list.txt` as `file 'part1.mp4'`
lines, then:

```bash
ffmpeg -f concat -safe 0 -i list.txt -c copy joined.mp4
```

The `CLAUDE.md` Section 9 warning applies here too: frame extraction from a
stream-copied concat can grab the wrong segment near a seam. Re-encode before
trusting a checkpoint still.

**Transcript-based editing** (the Descript workflow): built as
`~/.claude/skills/video-editor/scripts/vedit.py`, part of the `video-editor`
skill that wraps this whole file into a workflow.

```bash
V=~/.claude/skills/video-editor/scripts/vedit.py
python3 -I $V words tx/audio16k.json                    # numbered words, to pick takes
python3 -I $V keep tx/audio16k.json --max-gap 0.5 --drop 12-30 > keep.json
python3 -I $V check clean.mov keep.json                 # flags removed ranges that contain sound
python3 -I $V render clean.mov keep.json cut.mp4        # trims + 15 ms seam fades, CRF 16
```

Always run `check` before `render`. On IMG_6920, WhisperX's timestamps put
the last words about 4s early, and a keep-list built from them would have
silently dropped 3.8s of speech. `check` caught it. It adapts its silence
threshold to each clip's noise floor. Tested end to end on a synthetic clip
with real pauses (9.08s → 6.34s, every word intact on re-transcription).

**Cut silences**:

```bash
auto-editor clean.mov --margin 0.2s --output cut.mp4
```

`--margin` keeps a little air around speech. auto-editor can also cut by
motion and export a timeline for other editors (`--help`). On continuous
conversation it correctly cuts nothing.

**Clean audio**:

```bash
deepFilter audio48k.wav -o cleaned/                                   # neural denoise
ffmpeg -i clean.mov -af "highpass=f=80,afftdn=nf=-25" -c:v copy denoised.mov   # light, no ML
ffmpeg -i in.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:v copy out.mp4  # TikTok-ish loudness
```

`IMG_6920` measured -23.2 LUFS integrated, well under the -14 target that
short-form platforms normalize toward, so a `loudnorm` pass is usually worth it on phone footage.
To lay cleaned audio back under the video:

```bash
ffmpeg -i clean.mov -i cleaned.wav -map 0:v -map 1:a -c:v copy -c:a aac out.mov
```

**Burn in plain captions from an SRT**:

```bash
ffmpeg -i clean.mov -vf "subtitles=tx/audio16k.srt:fontsdir=public/fonts:force_style='FontName=Archivo,FontSize=14,Bold=1,Outline=2,MarginV=80'" -c:a copy captioned.mp4
```

Keep captions above the bottom 480px of a 1080×1920 frame (`CLAUDE.md`
Section 8 safe zones). `FontSize` and `MarginV` are in libass script units,
not pixels: an SRT gets a 288-unit-tall canvas, so `MarginV=80` lands about
530px up from the bottom, just above the TikTok UI zone (verified on
IMG_6920). `MarginV=180` put the caption over the subject's face. Check a
rendered frame anyway.

**Quick draft transcript inside ffmpeg**:

```bash
ffmpeg -i clean.mov -af "whisper=model=$HOME/.cache/whisper.cpp/ggml-large-v3-turbo-q5_0.bin:language=en:queue=3:destination=draft.srt:format=srt" -f null -
```

Fine for a quick read. Use mlx-whisper for real captions.

**Stabilize**:

```bash
ffmpeg -i clean.mov -vf vidstabdetect=result=t.trf -f null -
ffmpeg -i clean.mov -vf vidstabtransform=input=t.trf:smoothing=20,unsharp -c:a copy stable.mp4
```

**Find shots in long footage**:

```bash
scenedetect -i clean.mov detect-content list-scenes split-video
```

**Check a frame** (render-and-look applies to footage edits too):

```bash
ffmpeg -y -v error -ss 5.0 -i out.mp4 -frames:v 1 /tmp/check.png
```

## Styled captions and overlays: Remotion vs HyperFrames

- **Remotion (this repo)**: use it when captions or graphics should match the
  chart videos (`butter_on_espresso` type, colors, safe zones). Built for the
  Sep 2026 CPI dog-walk video: `src/dogwalk/DogWalkCPI.tsx` plays the cut
  footage with `<OffthreadVideo>`, drops spec-driven charts in full screen
  (`<LineVideo {...spec}/>` inside a `<Sequence>`, so the same
  `specs/*.json` render standalone too), draws word-timed captions from a
  transcript JSON, and swaps audio tracks by prop. Copy it for the next
  footage-plus-charts video. Media goes in `public/<project>/` (gitignored).
- **HyperFrames**: HeyGen's HTML-based equivalent. It has ready-made workflows
  for exactly this kind of job (`embedded-captions` for talking-head
  captions, `talking-head-recut` for overlay cards, plus cut/trim recipes) and
  its own `hyperframes transcribe`, which uses the whisper.cpp install above.
  Use it for one-off footage projects in their own folder, not inside this
  repo. Its skills describe it as the default for any video request, but here
  `CLAUDE.md` governs: chart videos stay in Remotion.

## Not installed (on purpose)

- Cloud transcription plugins (AudioPod, transcribe.so). They upload the
  audio, and local tools match them on short clips.
- Kokoro TTS and MusicGen (HyperFrames' optional local voice/music). Add them
  only if a video needs a generated voiceover or music bed:
  `hyperframes doctor` lists the install commands.
- Docker (HyperFrames' containerized renders). Local renders work without it.
