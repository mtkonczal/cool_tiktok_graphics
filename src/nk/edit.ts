// The cut between the re-recorded opening line and the footage. The video
// opens with VO_SECONDS of voiceover (nk_derived/vo_intro.mov), then the
// footage from SRC_CUT seconds on. Footage time s plays at composition time
// s + SHIFT. Keep in sync with nk_derived/splice_vo.py and the audio build
// command in nk_derived/README.md.
export const FPS = 30;
export const VO_SECONDS = 5.3; // 159 frames
export const SRC_CUT = 11.9; // footage frame 357, inside a silence before "Stay to the very end"
export const SHIFT = VO_SECONDS - SRC_CUT;
export const srcToComp = (s: number) => s + SHIFT;
/** Footage: 274.32s of audio, 8228 video frames. */
export const FOOTAGE_AUDIO_SECONDS = 274.32;
export const FOOTAGE_FRAMES = 8228;
export const AUDIO_SECONDS = FOOTAGE_AUDIO_SECONDS + SHIFT; // public/nk/audio_v2.m4a
