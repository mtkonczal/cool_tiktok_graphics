import React from "react";
import { interpolate } from "remotion";
import { TEXTSAFE, Palette } from "../theme";
import { ThemeType } from "../themes/types";

// A quote card is just text, but it still has to survive being posted to
// TikTok -- so it lives entirely inside TEXTSAFE (theme.ts), the same safe
// rectangle the chart family already keeps every waypoint/annotation label
// inside. No axis, no chrome, no data: this is the "genuinely new shape"
// escape hatch (CLAUDE.md Section 11) for a request that isn't a chart at
// all.

// Greedy word-wrap simulation to estimate how many lines a given font size
// would take at TEXTSAFE's width, so the right-sized font can be picked
// without an actual DOM measurement pass (Remotion renders one frame at a
// time; there's no cheap "measure then render" loop here). AVG_CHAR_WIDTH is
// a fraction of font-size, tuned by eye against Newsreader -- render and look
// (CLAUDE.md Section 11) before trusting this for a very different font.
const AVG_CHAR_WIDTH = 0.5;

function estimateLines(text: string, fontSize: number, maxWidth: number): number {
  const charsPerLine = Math.max(1, Math.floor(maxWidth / (fontSize * AVG_CHAR_WIDTH)));
  const words = text.split(/\s+/);
  let lines = 1;
  let lineLen = 0;
  for (const w of words) {
    const wLen = w.length + 1; // +1 for the trailing space
    if (lineLen > 0 && lineLen + wLen > charsPerLine) {
      lines++;
      lineLen = wLen;
    } else {
      lineLen += wLen;
    }
  }
  return lines;
}

const CANDIDATE_SIZES = [64, 58, 52, 46, 40, 36];
const LINE_HEIGHT = 1.28;
const ATTRIBUTION_SIZE = 34;
const ATTRIBUTION_LINE_HEIGHT = 1.3;
const ATTRIBUTION_MARGIN_TOP = 40;
// An attribution is at most 1-2 lines in practice (a name, role, org) --
// budgeting 2 lines here keeps the quote's own font-fit pass from running
// the attribution off the bottom of TEXTSAFE for a longer byline.
const ATTRIBUTION_BLOCK_HEIGHT = ATTRIBUTION_MARGIN_TOP + 2 * ATTRIBUTION_SIZE * ATTRIBUTION_LINE_HEIGHT;
// Leaves room for the accent mark above the text, the attribution block
// below it, and a little breathing room -- not the full TEXTSAFE.h, or a
// max-length quote would run flush to the very top/bottom of the safe zone
// with nothing between it and TikTok's own chrome.
const QUOTE_MAX_HEIGHT = TEXTSAFE.h - 160 - ATTRIBUTION_BLOCK_HEIGHT;
const QUOTE_WIDTH = TEXTSAFE.w;

// Curly quotes, not straight ones -- this is set text, not a code string.
const OPEN_QUOTE = "“";
const CLOSE_QUOTE = "”";

function fitFontSize(quoted: string): number {
  for (const size of CANDIDATE_SIZES) {
    const lines = estimateLines(quoted, size, QUOTE_WIDTH);
    if (lines * size * LINE_HEIGHT <= QUOTE_MAX_HEIGHT) return size;
  }
  return CANDIDATE_SIZES[CANDIDATE_SIZES.length - 1];
}

export type QuoteBodyProps = {
  text: string;
  /** e.g. "Natasha Kaneva, Head of Global Commodities Strategy, J.P.
   * Morgan" -- rendered below the quote with a leading dash, sized down and
   * in the theme's dim color so it reads as a caption, not more quote. */
  attribution?: string;
  palette: Palette;
  type: ThemeType;
  frame: number;
  fps: number;
};

export const QuoteBody: React.FC<QuoteBodyProps> = ({ text, attribution, palette, type, frame, fps }) => {
  const quoted = `${OPEN_QUOTE}${text}${CLOSE_QUOTE}`;
  const fontSize = fitFontSize(quoted);
  const opacity = interpolate(frame, [0, Math.round(fps * 0.5)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        left: TEXTSAFE.x,
        top: TEXTSAFE.y,
        width: TEXTSAFE.w,
        height: TEXTSAFE.h,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        opacity,
      }}
    >
      <div style={{ width: 96, height: 8, backgroundColor: palette.accent, marginBottom: 44 }} />
      <div
        style={{
          fontFamily: type.title.family,
          fontWeight: 500,
          fontSize,
          lineHeight: LINE_HEIGHT,
          letterSpacing: "-0.01em",
          color: palette.text,
        }}
      >
        {quoted}
      </div>
      {attribution && (
        <div
          style={{
            marginTop: ATTRIBUTION_MARGIN_TOP,
            fontFamily: type.subtitle.family,
            fontWeight: 600,
            fontSize: ATTRIBUTION_SIZE,
            lineHeight: ATTRIBUTION_LINE_HEIGHT,
            color: palette.dim,
          }}
        >
          {"— "}
          {attribution}
        </div>
      )}
    </div>
  );
};
