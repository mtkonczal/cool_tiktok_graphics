import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "../fonts";
import { ACCENT, BG, BUTTER_YELLOW, HEADLINE_TEXT } from "../cardPalette";

// Transparent full-frame overlay (1080x1920) with one small pop-in/pop-out
// banner per section of the election video. Full frame, not a cropped strip,
// so the render lays over the footage with no positioning in CapCut. Sits in
// the top safe-zone band (below TikTok's 160px tab bar, above the face).
export type Banner = { num: number; text: string; start: number; seconds: number };
export type SectionBannersProps = { banners: Banner[]; totalSeconds: number };

const BANNER_TOP = 200;

const One: React.FC<{ b: Banner }> = ({ b }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - Math.round(b.start * fps);
  const dur = Math.round(b.seconds * fps);
  if (t < 0 || t > dur + 12) return null;
  const inP = spring({ frame: t, fps, config: { damping: 12, mass: 0.6, stiffness: 240 } });
  const outP = interpolate(t, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const scale = (0.6 + 0.4 * inP) * (0.85 + 0.15 * outP);
  const opacity = Math.min(1, inP * 1.5) * outP;
  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        top: BANNER_TOP,
        display: "flex",
        alignItems: "stretch",
        transform: `scale(${scale})`,
        transformOrigin: "left center",
        opacity,
        boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
        borderRadius: 18,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          background: ACCENT,
          color: BG,
          fontFamily: "'Playfair Display', Georgia, serif",
          fontWeight: 800,
          fontSize: 92,
          width: 112,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {b.num}
      </div>
      <div
        style={{
          background: BG,
          borderBottom: `8px solid ${BUTTER_YELLOW}`,
          color: HEADLINE_TEXT,
          fontFamily: "Archivo, sans-serif",
          fontWeight: 800,
          fontSize: 54,
          lineHeight: 1.08,
          letterSpacing: "0.01em",
          textTransform: "uppercase",
          padding: "20px 34px",
          maxWidth: 700,
          display: "flex",
          alignItems: "center",
        }}
      >
        {b.text}
      </div>
    </div>
  );
};

export const SectionBanners: React.FC<SectionBannersProps> = ({ banners }) => (
  <AbsoluteFill style={{ backgroundColor: "transparent" }}>
    {banners.map((b) => (
      <One key={b.num} b={b} />
    ))}
  </AbsoluteFill>
);
