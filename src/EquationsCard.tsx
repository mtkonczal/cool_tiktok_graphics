import React from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame } from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import "./fonts";
import { BG, BUTTER_YELLOW, EYEBROW_TEXT, HEADLINE_TEXT } from "./cardPalette";
import { TEXTSAFE } from "./theme";

// Full-screen (1080x1920) card of typeset equations, revealed group by group.
// Built for the 2026 Hall/Woodford Nobel video: Hall's consumption Euler
// equation on top, then the three-equation New Keynesian model lower down.
// Equations are LaTeX strings rendered by KaTeX (pinned 0.16.11); its
// fonts load through the CSS import above, so the render waits on them the
// same way fonts.ts waits on the chart fonts -- otherwise a frame can be
// captured against a fallback face.
export type EquationsCardProps = {
  groups: {
    /** Small caption above the group, e.g. "Hall (1978)". */
    eyebrow?: string;
    rows: { tex: string; label: string }[];
  }[];
  /** Seconds to hold after the last row is in. */
  holdSeconds?: number;
};

// Reveal timing (frames @ 30fps). Each row fades + rises in over ROW_FADE;
// rows within a group are ROW_GAP apart; a new group waits GROUP_GAP.
const START = 6;
const ROW_FADE = 12;
const ROW_GAP = 15;
const GROUP_GAP = 30;

export function equationsTimeline(groups: EquationsCardProps["groups"]) {
  let t = START;
  const starts: number[][] = groups.map((g, gi) => {
    if (gi > 0) t += GROUP_GAP - ROW_GAP;
    return g.rows.map(() => {
      const s = t;
      t += ROW_GAP;
      return s;
    });
  });
  return { starts, lastIn: t - ROW_GAP + ROW_FADE };
}

if (typeof document !== "undefined" && !(window as unknown as { __katexFonts?: boolean }).__katexFonts) {
  (window as unknown as { __katexFonts?: boolean }).__katexFonts = true;
  const handle = delayRender("Loading KaTeX fonts");
  Promise.all(
    ["48px KaTeX_Main", "italic 48px KaTeX_Math", "48px KaTeX_AMS", "48px KaTeX_Size1"].map((f) =>
      document.fonts.load(f)
    )
  )
    .then(() => document.fonts.ready)
    .then(() => continueRender(handle))
    .catch(() => continueRender(handle));
}

export const EquationsCard: React.FC<EquationsCardProps> = ({ groups }) => {
  const frame = useCurrentFrame();
  const { starts } = equationsTimeline(groups);
  const appear = (s: number) =>
    interpolate(frame - s, [0, ROW_FADE], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <div
        style={{
          position: "absolute",
          left: TEXTSAFE.x,
          top: TEXTSAFE.y + 60,
          width: TEXTSAFE.w,
          display: "flex",
          flexDirection: "column",
          gap: 150, // the "a little lower on the screen" gap between groups
        }}
      >
        {groups.map((g, gi) => (
          <div key={gi} style={{ display: "flex", flexDirection: "column", gap: 54 }}>
            {g.eyebrow && (
              <div
                style={{
                  fontFamily: "Archivo, sans-serif",
                  fontWeight: 800,
                  fontSize: 40,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: EYEBROW_TEXT,
                  opacity: appear(starts[gi][0] - 4),
                  marginBottom: -14,
                }}
              >
                {g.eyebrow}
              </div>
            )}
            {g.rows.map((r, ri) => {
              const a = appear(starts[gi][ri]);
              const html = katex.renderToString(r.tex, { throwOnError: true, displayMode: false });
              return (
                <div
                  key={ri}
                  style={{ opacity: a, transform: `translateY(${(1 - a) * 24}px)`, display: "flex", flexDirection: "column" }}
                >
                  <div
                    style={{ fontSize: 46, color: HEADLINE_TEXT, whiteSpace: "nowrap" }}
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                  <div
                    style={{
                      alignSelf: "flex-end",
                      fontFamily: "Archivo, sans-serif",
                      fontWeight: 700,
                      fontSize: 42,
                      color: BUTTER_YELLOW,
                      marginTop: 6,
                    }}
                  >
                    ({r.label})
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const calculateEquationsMetadata = ({ props }: { props: EquationsCardProps }) => {
  const { lastIn } = equationsTimeline(props.groups);
  return { durationInFrames: lastIn + Math.round((props.holdSeconds ?? 6) * 30) };
};
