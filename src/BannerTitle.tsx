import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { ACCENT, BG, BUTTER_YELLOW, HEADLINE_TEXT } from "./cardPalette";

// Quarter-screen title strip: 1080x480 is exactly the top (or bottom)
// quarter of a 1080x1920 vertical frame, so it can sit over talking-head
// footage without covering the face in the middle. A smaller cousin of
// TitleCard (same palette and Playfair headline), its own file because the
// shape is different -- same reasoning as Card/CardBody. The animation is
// the per-card "cool little graphic thing" (CLAUDE.md, Title cards): hand-
// edit it for the next banner rather than growing generic effect props.
export const BANNER_FRAME = { width: 1080, height: 480 } as const;

export type BannerTitleProps = {
  /** Small lead-in line, e.g. "Let's TikTok about the". */
  kicker: string;
  /** Word that pops up (accent orange), e.g. "2026". */
  pop: string;
  /** Word after the pop word in a second color (butter yellow), e.g. "Nobel". */
  highlight: string;
  /** Last line, plain off-white, e.g. "Economics Winners". */
  tail: string;
};

export const BannerTitle: React.FC<BannerTitleProps> = ({ kicker, pop, highlight, tail }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // This banner's beat: everything else is up from frame 0 (a soft 8-frame
  // fade), then the pop word springs up from below its own line with a
  // little overshoot. overflow:hidden on its wrapper clips it until it
  // clears the baseline, so it reads as popping up out of the line.
  const POP_START = Math.round(fps * 0.35);
  const rise = spring({
    frame: frame - POP_START,
    fps,
    config: { damping: 11, mass: 0.7, stiffness: 220 },
  });
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const serif: React.CSSProperties = {
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 800,
    letterSpacing: "-0.02em",
    whiteSpace: "nowrap",
  };

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <div
        style={{
          position: "absolute",
          left: 72,
          top: 0,
          height: BANNER_FRAME.height,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontFamily: "Archivo, sans-serif",
            fontWeight: 700,
            fontSize: 52,
            color: HEADLINE_TEXT,
            opacity: fadeIn,
            whiteSpace: "nowrap",
            marginBottom: 6,
          }}
        >
          {kicker}
        </div>
        <div style={{ ...serif, fontSize: 168, lineHeight: 1.0, display: "flex", alignItems: "baseline" }}>
          <span style={{ display: "inline-block", overflow: "hidden", paddingTop: 20, marginTop: -20 }}>
            <span
              style={{
                display: "inline-block",
                color: ACCENT,
                transform: `translateY(${(1 - rise) * 190}px) scale(${0.85 + 0.15 * rise})`,
                transformOrigin: "bottom left",
              }}
            >
              {pop}
            </span>
          </span>
          <span style={{ color: BUTTER_YELLOW, marginLeft: 36, opacity: fadeIn }}>{highlight}</span>
        </div>
        <div style={{ ...serif, fontSize: 104, lineHeight: 1.0, color: HEADLINE_TEXT, opacity: fadeIn }}>{tail}</div>
      </div>
    </AbsoluteFill>
  );
};
