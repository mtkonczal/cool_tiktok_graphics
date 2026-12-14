import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import "../fonts";
import { LineVideo, LineSpec } from "../compositions/LineVideo";
import { CategoryBarVideo, CategoryBarSpec } from "../compositions/CategoryBarVideo";
import { BUTTER_ON_ESPRESSO } from "../themes/butter_on_espresso";
import headlineSpec from "../../specs/cpi-2026-09/headline-cpi-yoy.json";
import categorySpec from "../../specs/cpi-2026-09/prices-by-category.json";
import threePctSpec from "../../specs/cpi-2026-09/three-pct-share.json";
import realWagesSpec from "../../specs/cpi-2026-09/real-wages-yoy.json";
import data from "./transcript.json";

// September 2026 CPI, recorded on a dog walk: the edited footage with the
// CPI charts cut in full screen over it (each one also covers a take seam),
// word-timed captions, and the "Woof" opener. Footage and audio are built in
// ~/VideoWork/2026-10-14-cpi-dogwalk (cut list + audio leveling in its
// project.md) and copied into public/dogwalk/, which is gitignored.
// Every time below is in CUT seconds (the edited footage's own timeline).

export const FPS = 30;
export const DOGWALK_FRAMES = 3537; // video frames in public/dogwalk/footage.mp4

export type DogWalkCPIProps = {
  /** "A" = original audio, "C" = DeepFilterNet denoised; both leveled to -14.7 LUFS. */
  audio: "A" | "C";
  captions: boolean;
};

const PAL = BUTTER_ON_ESPRESSO.palettes.petrol;
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

// Full-screen chart cutaways. Each spec's own shot/reveal durations add up
// to exactly `seconds`, and the category chart's revealAt times are offsets
// from `start`, timed to the words naming each row.
type Cutaway = { start: number; seconds: number; node: React.ReactNode; why: string };
const CUTAWAYS: Cutaway[] = [
  { start: 20.9, seconds: 11.7, node: <LineVideo {...(headlineSpec as LineSpec)} />, why: "'if you look at the last six months'" },
  { start: 42.9, seconds: 15.1, node: <CategoryBarVideo {...(categorySpec as CategoryBarSpec)} />, why: "energy / airlines / services (goods row dropped; starts at 'energy')" },
  { start: 59.4, seconds: 7.6, node: <LineVideo {...(threePctSpec as LineSpec)} />, why: "3% items; covers the seams at 66.04 and 66.51" },
  { start: 93.6, seconds: 9.4, node: <LineVideo {...(realWagesSpec as LineSpec)} />, why: "real wages; covers the seam at 94.13" },
];
const FADE = 0.2;
// Charts are drawn at 90%, pinned to the top safe edge (y 160), so the plot
// (PLOT.bottom 1420 -> 1294) clears the caption band and captions stay on
// screen over the graphics too. Axis text lands ~40 px, subtitle ~36 px.
const CHART_SCALE = 0.9;
const CTA_SEAM = 109.97; // last seam (rejected CTA takes): covered by a punch-in
// Every take seam in the cut; a caption page never spans one.
const SEAMS = [66.04, 66.51, 94.13, CTA_SEAM];

const inCutaway = (t: number) => CUTAWAYS.some((c) => t >= c.start && t < c.start + c.seconds);

// ── Captions ────────────────────────────────────────────────────────────────
type Word = { text: string; start: number; end: number };
const WORDS: Word[] = (data as { words: Word[] }).words;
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
    const seam = prev && SEAMS.some((s) => prev.start < s && w.start >= s);
    if (cur.length && (chars + w.text.length > MAX_CHARS || gap > 0.6 || sentenceEnd || seam)) flush();
    cur.push(w);
  });
  flush();
  return pages;
})();

const Captions: React.FC<{ t: number; overChart: boolean }> = ({ t, overChart }) => {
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
          // Even two-line breaks instead of a long line plus one orphan word.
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

// ── "Woof 🐶" opener ─────────────────────────────────────────────────────────
// "Woof." is spoken at 0.12-0.80 s; the title holds until just before "We
// just got the last CPI" (7.82 s).
const WOOF = { pop: 0.05, title: 0.85, out0: 7.3, out1: 7.7 };
const Opener: React.FC<{ t: number }> = ({ t }) => {
  if (t > WOOF.out1) return null;
  const out = 1 - clamp01((t - WOOF.out0) / (WOOF.out1 - WOOF.out0));
  // Overshoot pop: 0 -> 1.12 -> 1 over ~0.35 s.
  const k = clamp01((t - WOOF.pop) / 0.35);
  const pop = k < 0.6 ? ease(k / 0.6) * 1.12 : 1.12 - 0.12 * ease((k - 0.6) / 0.4);
  const tk = ease((t - WOOF.title) / 0.3);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 165, display: "flex", flexDirection: "column", alignItems: "center", opacity: out }}>
      <div
        style={{
          fontFamily: "Playfair Display, Georgia, serif",
          fontWeight: 800,
          fontSize: 150,
          lineHeight: 1,
          color: PAL.text,
          transform: `scale(${pop})`,
          opacity: clamp01(k * 3),
          textShadow: "0 6px 28px rgba(0,0,0,0.55)",
          WebkitTextStroke: `8px ${PAL.bg}`,
          paintOrder: "stroke fill",
        }}
      >
        Woof <span style={{ WebkitTextStroke: "0px transparent" }}>🐶</span>
      </div>
      <div
        style={{
          marginTop: 18,
          background: PAL.bg,
          color: PAL.series,
          fontFamily: "Archivo, sans-serif",
          fontWeight: 800,
          fontSize: 50,
          padding: "10px 26px",
          borderRadius: 8,
          opacity: tk,
          transform: `translateY(${(1 - tk) * 16}px)`,
        }}
      >
        The September CPI Report
      </div>
    </div>
  );
};

export const DogWalkCPI: React.FC<DogWalkCPIProps> = ({ audio = "A", captions = true }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const punch = t >= CTA_SEAM ? 1.1 : 1;
  return (
    <AbsoluteFill style={{ backgroundColor: PAL.bg }}>
      <AbsoluteFill style={{ transform: `scale(${punch})`, transformOrigin: "50% 30%" }}>
        <OffthreadVideo muted src={staticFile("dogwalk/footage.mp4")} />
      </AbsoluteFill>
      {CUTAWAYS.map((c, i) => {
        const from = Math.round(c.start * FPS);
        const dur = Math.round(c.seconds * FPS);
        const local = t - c.start;
        const op = Math.min(clamp01(local / FADE), clamp01((c.seconds - local) / FADE));
        return (
          <Sequence key={i} from={from} durationInFrames={dur} layout="none">
            <AbsoluteFill style={{ opacity: op, backgroundColor: PAL.bg }}>
              <AbsoluteFill style={{ transform: `scale(${CHART_SCALE})`, transformOrigin: "50% 160px" }}>{c.node}</AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {captions && <Captions t={t} overChart={inCutaway(t)} />}
      <Opener t={t} />
      <Audio src={staticFile(audio === "C" ? "dogwalk/audio_C.wav" : "dogwalk/audio_A.wav")} />
    </AbsoluteFill>
  );
};
