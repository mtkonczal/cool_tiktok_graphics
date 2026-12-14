import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import "../fonts";
import { Captions, inCutaway, FPS } from "./GDPTalk";

// Captions-only overlay for the GDP talk: no footage, no graphics, no
// background, so it renders with alpha (ProRes 4444) and layers on top of the
// cut and the graphics in an outside editor. Same caption pages, timing and
// style as GDPTalk (bottom edge y 1430, 62px; 54px while a graphic is up,
// which is why the graphics should be placed at 90% scale pinned at y 160).
export const GDPCaptions: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      <Captions t={t} overChart={inCutaway(t)} />
    </AbsoluteFill>
  );
};
