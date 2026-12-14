import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "../fonts";
import { BG, HEADLINE_TEXT } from "../cardPalette";

// Title banner for the October 29 2026 GDP talk, same family as BannerTitle /
// KidsTitle (Playfair 800 on espresso, two lines, colored words that pop up),
// but rendered as a full-frame transparent overlay with its position baked in:
// the band spans y 160-440, i.e. below TikTok's top 160 px and above the top
// of his head (measured about y 470-550 across the intro of gdp_cut_v2). That
// is 280 px tall, under the quarter-frame (480) the banners use.
export const TITLE_BAND = { top: 160, height: 280 } as const;
export const RED = "#ee3f4a"; // "mad"; 5:1 on BG
export const GREEN = "#3ecf8e"; // "good"; 9:1 on BG

export type GDPTitleProps = {
  /** Line 1 as [before, popped word, after]; the popped word is red. */
  line1: [string, string, string];
  /** Line 2 as [before, popped word, after]; the popped word is green. */
  line2: [string, string, string];
  seconds: number;
};

const Pop: React.FC<{ color: string; rise: number; children: React.ReactNode }> = ({ color, rise, children }) => (
  // overflow hidden clips the word until it clears its own baseline, so it
  // reads as popping up out of the line (BannerTitle's treatment).
  <span style={{ display: "inline-block", overflow: "hidden", paddingTop: 30, marginTop: -30, verticalAlign: "bottom" }}>
    <span
      style={{
        display: "inline-block",
        color,
        transform: `translateY(${(1 - rise) * 120}px) scale(${0.85 + 0.15 * rise})`,
        transformOrigin: "bottom left",
      }}
    >
      {children}
    </span>
  </span>
);

export const GDPTitle: React.FC<GDPTitleProps> = ({ line1, line2, seconds }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [durationInFrames - 9, durationInFrames - 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const rise = (start: number) =>
    spring({ frame: frame - Math.round(fps * start), fps, config: { damping: 11, mass: 0.7, stiffness: 220 } });
  const serif: React.CSSProperties = {
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 800,
    fontSize: 96,
    lineHeight: 1.04,
    letterSpacing: "-0.02em",
    whiteSpace: "nowrap",
    color: HEADLINE_TEXT,
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: TITLE_BAND.top,
          height: TITLE_BAND.height,
          backgroundColor: BG,
          opacity: Math.min(fadeIn, fadeOut),
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          paddingLeft: 56,
        }}
      >
        <div style={serif}>
          <span>{line1[0]}</span>
          <Pop color={RED} rise={rise(0.35)}>{line1[1]}</Pop>
          <span>{line1[2]}</span>
        </div>
        <div style={serif}>
          <span>{line2[0]}</span>
          <Pop color={GREEN} rise={rise(0.7)}>{line2[1]}</Pop>
          <span>{line2[2]}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
