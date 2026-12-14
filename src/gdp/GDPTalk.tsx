import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import "../fonts";
import { GdpBarsVideo, GdpBarsSpec } from "../compositions/GdpBarsVideo";
import { TimedLineVideo, TimedLineSpec } from "../compositions/TimedLineVideo";
import { CategoryBarVideo, CategoryBarSpec } from "../compositions/CategoryBarVideo";
import { BUTTER_ON_ESPRESSO } from "../themes/butter_on_espresso";
import gdpBarsSpec from "../../specs/gdp-2026-q3/gdp-bars.json";
import pceDipSpec from "../../specs/gdp-2026-q3/pce-dip.json";
import pfdSpec from "../../specs/gdp-2026-q3/pfd.json";
import pceWagesSpec from "../../specs/gdp-2026-q3/pce-wages.json";
import housingSpec from "../../specs/gdp-2026-q3/housing.json";
import data from "./transcript.json";
import segmap from "./segmap.json";

// October 29 2026 GDP talk (2026Q3 advance GDP + September income and
// outlays), recorded as a talking head: the edited footage with six full-screen
// chart cutaways and word-timed captions. Footage and audio are built in
// ~/VideoWork/2026-10-29-gdp (cut list in project.md) and copied to
// public/gdp/footage.mp4, which is gitignored. Every time below is in CUT
// seconds (the edited footage's own timeline); transcript.json, cues.json and
// segmap.json are in the same timeline. The six graphics each read their own
// window and stage times from specs/gdp-2026-q3/*.json, so each also renders
// standalone as a preview.

export const FPS = 30;
export const GDP_FRAMES = 4902; // video frames in public/gdp/footage.mp4 (163.4 s; its audio runs ~0.16 s longer)

export type GDPTalkProps = {
  captions: boolean;
  /** false renders the graphics and captions on the plain background with no footage or audio, for previewing the graphics timeline alone. */
  footage: boolean;
};

const PAL = BUTTER_ON_ESPRESSO.palettes.petrol;
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

// Full-screen cutaways, in cut seconds. The GDP bars chart is one continuous
// story (total -> consumption -> investment -> trade) interrupted by the PCE
// chart while he talks about the early-year slowdown, so it appears twice with
// the same spec; its stage state is a pure function of cut time (`tOffset`),
// so the second appearance resumes mid-story.
type Cutaway = { start: number; end: number; node: (start: number) => React.ReactNode; why: string };
const GDP_BARS = gdpBarsSpec as GdpBarsSpec;
const PCE_DIP = pceDipSpec as TimedLineSpec;
const PCE_WAGES = pceWagesSpec as TimedLineSpec;
const HOUSING = housingSpec as TimedLineSpec;
const PFD = pfdSpec as CategoryBarSpec;

const CUTAWAYS: Cutaway[] = [
  { start: GDP_BARS.window[0], end: PCE_DIP.window[0], node: (s) => <GdpBarsVideo {...GDP_BARS} tOffset={s} />, why: "'First, growth is strong' through 'No, not necessarily'" },
  { start: PCE_DIP.window[0], end: PCE_DIP.window[1], node: (s) => <TimedLineVideo {...PCE_DIP} tOffset={s} />, why: "'Consumer spending actually rebounded from its early year slowdown'" },
  { start: PCE_DIP.window[1], end: GDP_BARS.window[1], node: (s) => <GdpBarsVideo {...GDP_BARS} tOffset={s} />, why: "consumption / investment / trade splits; ends at the side cut" },
  { start: 58.8, end: 64.4, node: () => <CategoryBarVideo {...PFD} />, why: "'the private final demand is an even stronger number'" },
  { start: PCE_WAGES.window[0], end: PCE_WAGES.window[1], node: (s) => <TimedLineVideo {...PCE_WAGES} tOffset={s} />, why: "real wages / saving rate: PCE vs wages (idea: Bob Elliott)" },
  { start: HOUSING.window[0], end: HOUSING.window[1], node: (s) => <TimedLineVideo {...HOUSING} tOffset={s} />, why: "'Then there's housing' through 'housing keeps falling'" },
];
const FADE = 0.2;
// Same layout as the dog-walk video: charts drawn at 90%, pinned to the top
// safe edge (y 160), so the plot (PLOT.bottom 1420 -> 1294) clears the caption
// band and the captions stay on screen over the graphics too.
const CHART_SCALE = 0.9;
const TOUCH = 0.05; // cutaways closer than this share an edge: no fade there, no flash of footage

export const inCutaway = (t: number) => CUTAWAYS.some((c) => t >= c.start && t < c.end);

// ── Captions ────────────────────────────────────────────────────────────────
// Caption style (set 2026-10-14): phrase-at-a-time pages of ~30 characters,
// balanced lines, never spanning a take seam, current word in butter.
// Seams = every segment start after the first, from the corrected segmap.
const SEAMS: number[] = (segmap as { cut_start: number }[]).slice(1).map((s) => s.cut_start);
type Word = { text: string; start: number; end: number };
// Whisper tokenizes "3.4%" as "3" + ".4" + "%": rejoin them so a caption page
// reads "3.4%", not "3 .4 %". The merged word keeps the first token's start.
const WORDS: Word[] = (() => {
  const out: Word[] = [];
  for (const w of (data as { words: Word[] }).words) {
    const prev = out[out.length - 1];
    if (prev && /^(\.\d+%?|%)[.,?!]?$/.test(w.text) && /\d%?$/.test(prev.text)) {
      out[out.length - 1] = { text: prev.text + w.text, start: prev.start, end: w.end };
    } else out.push({ ...w });
  }
  return out;
})();
type Page = { words: Word[]; t0: number; t1: number };
const PAGES: Page[] = (() => {
  const MAX_CHARS = 30;
  const pages: Page[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) pages.push({ words: cur, t0: cur[0].start, t1: cur[cur.length - 1].end });
    cur = [];
  };
  WORDS.forEach((w, i) => {
    const chars = cur.reduce((n, x) => n + x.text.length + 1, 0);
    const prev = WORDS[i - 1];
    const gap = prev ? w.start - prev.end : 0;
    const sentenceEnd = prev && /[.?!]$/.test(prev.text) && chars > 10;
    // A seam falls between the previous word's start and this word's start.
    const seam = prev && SEAMS.some((s) => prev.start < s && w.start >= s - 0.05);
    if (cur.length && (chars + w.text.length > MAX_CHARS || gap > 0.6 || sentenceEnd || seam)) flush();
    cur.push(w);
  });
  flush();
  return pages;
})();

export const Captions: React.FC<{ t: number; overChart: boolean }> = ({ t, overChart }) => {
  const pi = PAGES.findIndex((p, i) => t >= p.t0 - 0.05 && t < Math.min(p.t1 + 0.4, PAGES[i + 1]?.t0 ?? Infinity));
  if (pi < 0) return null;
  const p = PAGES[pi];
  // Bottom edge at y 1430: above TikTok's bottom 480 px of UI (CLAUDE.md Section 8).
  return (
    <div style={{ position: "absolute", left: 88, width: 812, bottom: 1920 - 1430, textAlign: "center" }}>
      <div
        style={{
          fontFamily: "Archivo, sans-serif",
          fontWeight: 800,
          fontSize: overChart ? 54 : 62,
          lineHeight: 1.18,
          color: PAL.text,
          WebkitTextStroke: `10px ${PAL.bg}`,
          paintOrder: "stroke fill",
          textShadow: "0 4px 18px rgba(0,0,0,0.45)",
          textWrap: "balance",
        }}
      >
        {p.words.map((w, j) => {
          const next = p.words[j + 1];
          const active = t >= w.start && t < (next ? next.start : w.end + 0.3);
          return (
            <React.Fragment key={j}>
              <span style={{ color: active ? PAL.series : PAL.text }}>{w.text}</span>{" "}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export const GDPTalk: React.FC<GDPTalkProps> = ({ captions = true, footage = true }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  return (
    <AbsoluteFill style={{ backgroundColor: PAL.bg }}>
      {footage && (
        <AbsoluteFill>
          <OffthreadVideo src={staticFile("gdp/footage.mp4")} />
        </AbsoluteFill>
      )}
      {CUTAWAYS.map((c, i) => {
        const from = Math.round(c.start * FPS);
        const dur = Math.round((c.end - c.start) * FPS);
        const local = t - c.start;
        const prev = CUTAWAYS[i - 1];
        const next = CUTAWAYS[i + 1];
        const fadeIn = !(prev && Math.abs(prev.end - c.start) < TOUCH);
        const fadeOut = !(next && Math.abs(next.start - c.end) < TOUCH);
        const op = Math.min(fadeIn ? clamp01(local / FADE) : 1, fadeOut ? clamp01((c.end - c.start - local) / FADE) : 1);
        return (
          <Sequence key={i} from={from} durationInFrames={dur} layout="none">
            <AbsoluteFill style={{ opacity: op, backgroundColor: PAL.bg }}>
              <AbsoluteFill style={{ transform: `scale(${CHART_SCALE})`, transformOrigin: "50% 160px" }}>{c.node(c.start)}</AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {captions && <Captions t={t} overChart={inCutaway(t)} />}
    </AbsoluteFill>
  );
};
