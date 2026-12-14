// The corrected, word-timed transcript (built by nk_derived/build_transcript.py)
// and the phrase resolver every scene/cue time goes through. Times in this
// project are never typed as seconds: a cue says the words it lands on, and
// `at()` finds them. If the transcript is re-cut or re-corrected, cues follow
// the words; if a phrase stops matching, the bundle throws instead of drifting.
import data from "./transcript.json";

export type Word = { text: string; start: number; end: number };
export const WORDS: Word[] = (data as { words: Word[] }).words;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9ⁿ']/g, "");
const NORMED = WORDS.map((w) => norm(w.text));

/**
 * Seconds at which a phrase is spoken.
 *   "love spending"      start of the first occurrence
 *   "phillips curve#2"   start of the 2nd occurrence
 *   "phillips curve>"    END of the phrase (last word's end) -- also "...#2>"
 *   "+1.5"               a raw offset is not allowed; use a phrase
 *   "0"                  the very start
 */
export function at(anchor: string): number {
  if (anchor === "0") return 0;
  let a = anchor;
  const useEnd = a.endsWith(">");
  if (useEnd) a = a.slice(0, -1);
  let nth = 1;
  const m = a.match(/#(\d+)$/);
  if (m) {
    nth = Number(m[1]);
    a = a.slice(0, m.index);
  }
  const target = a.split(/\s+/).map(norm).filter(Boolean);
  let seen = 0;
  for (let i = 0; i + target.length <= NORMED.length; i++) {
    let ok = true;
    for (let j = 0; j < target.length; j++) {
      if (NORMED[i + j] !== target[j]) {
        ok = false;
        break;
      }
    }
    if (ok && ++seen === nth) return useEnd ? WORDS[i + target.length - 1].end : WORDS[i].start;
  }
  throw new Error(`nk transcript: phrase not found: "${anchor}"`);
}

export { AUDIO_SECONDS } from "./edit";
