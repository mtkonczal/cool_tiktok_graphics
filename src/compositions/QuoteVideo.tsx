import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { QuoteBody } from "../bodies/QuoteBody";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A standalone pull-quote card: no chart, no chrome, just text held inside
// TEXTSAFE long enough to read. See src/bodies/QuoteBody.tsx for why this
// needed its own body rather than bending LineSpec/BarSpec (CLAUDE.md
// Section 11) -- there's no data, no axis, no reveal grammar to reuse.
export type QuoteSpec = {
  id: string;
  type: "quote";
  text: string;
  /** e.g. "Natasha Kaneva, Head of Global Commodities Strategy, J.P.
   * Morgan" -- shown below the quote with a leading dash so it's clearly
   * attributed to a person, not this project's own voice. Omit for none. */
  attribution?: string;
  palette?: "petrol" | "paper";
  theme?: string;
  /** Total seconds on screen. Defaults to a reading-speed estimate (~2.6
   * words/sec, floored at 4s) plus the fade-in -- long quotes hold longer
   * automatically instead of every card needing this set by hand. Set it
   * explicitly to override. */
  seconds?: number;
};

const WORDS_PER_SECOND = 2.6;
const FADE_IN_SECONDS = 0.5;
const MIN_SECONDS = 4;

export function quoteSpecDurationSeconds(spec: QuoteSpec): number {
  if (spec.seconds !== undefined) return spec.seconds;
  const words = `${spec.text} ${spec.attribution ?? ""}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(MIN_SECONDS, words / WORDS_PER_SECOND + FADE_IN_SECONDS);
}

export const calculateQuoteMetadata: CalculateMetadataFunction<QuoteSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * quoteSpecDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

export const QuoteVideo: React.FC<QuoteSpec> = (spec) => {
  const frame = useCurrentFrame();
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  return (
    <AbsoluteFill style={{ backgroundColor: palette.bg }}>
      <QuoteBody
        text={spec.text}
        attribution={spec.attribution}
        palette={palette}
        type={theme.type}
        frame={frame}
        fps={FPS}
      />
    </AbsoluteFill>
  );
};
