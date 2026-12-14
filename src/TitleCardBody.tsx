import React from "react";
import { interpolate, interpolateColors, spring } from "remotion";
import { BG, ACCENT, EYEBROW_TEXT, HEADLINE_TEXT, BUTTER_YELLOW, DARK_BOX } from "./cardPalette";

// Pure shape for the square (1080x1080) episode-cover title tile. Not part
// of the vertical (1080x1920) chart family -- no TEXTSAFE/ROW/PLOT geometry
// applies here, this is a standalone bespoke composition (see CLAUDE.md
// Section 11: a genuinely new shape gets its own file, not a bent spec).
export const TITLE_FRAME = { width: 1080, height: 1080 } as const;

export type TitleCardBodyProps = {
  /** Eyebrow kicker, e.g. "01" -> renders the dot + "EP. 01". Omit for
   * neither -- the default going forward (see CLAUDE.md's Title cards
   * section); only pass this for a card that actually wants episode
   * numbering back. */
  episodeNumber?: string;
  /** Small context line above the headline block, e.g. "August 2026 Jobs
   * Report" -- a plain label, distinct from episodeNumber's dot+"EP. NN"
   * tag (the two can coexist; this card doesn't pass episodeNumber). Omit
   * for none. */
  header?: string;
  /** Exactly 5 headline lines, rendered as hard line breaks (no wrapping). */
  lines: [string, string, string, string, string];
  /** Which line (0-indexed) gets this card's animated treatment -- currently
   * a dark highlight box that wipes in behind it (see TitleCardBody's own
   * comment); a future card's hand-edit may repurpose this differently,
   * same as it did going from a color-pop spring to a zoom to this. */
  popLine: number;
  /** Wraps every non-empty line of `lines` together inside one shared
   * "outer" highlight box, with `popLine`'s own line additionally nested in
   * its own animated "inner" box within that -- a box-within-a-box emphasis
   * for a phrase like "Good news is" / "bad news", where the whole line
   * reads as one labeled callout and the pop line reads as an alarmed aside
   * cut into it. False (default) keeps the original single-box-or-plain
   * per-line rendering every earlier card used. */
  outerBox?: boolean;
  /** This card's own "cool little graphic thing" (see the file-level
   * comment): `popLine`'s content is split on whitespace (e.g. three
   * shrug emoji) and each token fades in on its own stagger instead of the
   * default single-phrase scale-spring burst -- for a punchline made of
   * repeated symbols/emoji rather than words, where a scale-pop per glyph
   * would read as jittery, not a deliberate reveal. Every other line still
   * renders statically from frame 0, unchanged. False (default) keeps the
   * original spring-pop treatment. */
  emojiStagger?: boolean;
  /** This card's own layout departure from the documented fixed template
   * (CLAUDE.md's Title cards section: "left-aligned, anchored 108px from
   * left and 118px from bottom" is every other card's convention) -- the
   * whole headline block (and the accent bar) centers both horizontally
   * and vertically in the frame instead. False (default) keeps every
   * existing card's bottom-left anchor unchanged. */
  centered?: boolean;
  /** This card's own "cool little graphic thing": the named line's letters
   * drop one at a time, in order, to the bottom of the headline block (the
   * blank rows under the text), tumbling a little and landing in a pile --
   * "collapsing" literally collapsing. Falling letters render in front of
   * the rows below them. Unset (default) leaves every earlier card alone. */
  fallLine?: number;
  /** Frame height override (width stays 1080) -- the fallLine card shrinks the
   * frame to its content so there's no dead space above "Collapsing". */
  height?: number;
  frame: number;
  fps: number;
};

export const TitleCardBody: React.FC<TitleCardBodyProps> = ({
  episodeNumber,
  header,
  lines,
  popLine,
  outerBox = false,
  emojiStagger = false,
  centered = false,
  fallLine,
  height = TITLE_FRAME.height,
  frame,
  fps,
}) => {
  // This card's own "cool little graphic thing" (CLAUDE.md's Title cards
  // section: hand-edit this per card, not a generic effect prop). Plain mode
  // (used by "no jobs under Trump.") replaces the previous card's box-wipe
  // with a dramatic burst: every other line is static from frame 0, and the
  // pop line sits blank for a beat, then explodes in oversized and
  // accent-colored -- a low-damping/high-stiffness spring overshoots past 1x
  // scale and wobbles before settling, so it physically punches into the
  // sentence instead of just fading up. outerBox mode (a labeled-callout
  // card like "Good news is"/"bad news") is untouched and still uses the
  // dark box-wipe below via boxScaleX/popTextOpacity.
  const boxScaleX = spring({
    frame,
    fps,
    config: { damping: 11, mass: 0.6, stiffness: 260 },
  });
  const popTextOpacity = interpolate(frame, [3, Math.round(fps * 0.35)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const POP_START = Math.round(fps * 0.3); // a beat of silence before the pop line bursts in
  // "Why interest rates will stay high." card: the pop word JUMPS UP from
  // below the frame's bottom edge (overflow: hidden clips it until it
  // enters) instead of the previous card's scale-burst. A moderately damped
  // spring overshoots a little above its resting line and drops back, so it
  // reads as a jump, not a slide. JUMP_FROM is the starting offset in px.
  const JUMP_FROM = 560;
  const popRise = spring({
    frame: frame - POP_START,
    fps,
    config: { damping: 18, mass: 0.8, stiffness: 190 }, // ~4% overshoot: at damping 9 it overshot ~20% and covered the line above
  });
  const popOpacity = interpolate(frame - POP_START, [0, 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const barOpacity = interpolate(frame, [POP_START + 14, POP_START + 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const headerOpacity = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // emojiStagger timing: headline text is static (unchanged from plain
  // mode), so the first token can start almost immediately -- a short beat
  // (EMOJI_START) rather than POP_START's longer pause, which was sized for
  // a blank-then-burst reveal this mode doesn't do. Each token fades in
  // EMOJI_GAP frames after the previous one starts.
  const EMOJI_START = 10;
  const EMOJI_GAP = 10;
  const EMOJI_FADE = 10;
  function emojiOpacity(tokenIndex: number): number {
    const start = EMOJI_START + tokenIndex * EMOJI_GAP;
    return interpolate(frame - start, [0, EMOJI_FADE], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  }

  // fallLine timing (frames @30fps): the full title reads for FALL_START,
  // then each letter drops FALL_GAP frames after the one before it. A letter
  // accelerates (quadratic ease-in, i.e. gravity) over FALL_DUR frames,
  // lands, and hops once. DROP is the rows from fallLine down to the one blank
  // row right under the last text line, so the pile lands just under it.
  const FALL_START = 20;
  const FALL_GAP = 3;
  const FALL_DUR = 14;
  const FALL_ROT = [-14, 9, -12, -5, -8, 20, -18, 12, -22, 6]; // the two l's (idx 2,3) tilt the same way so they don't read as a "V"
  const FALL_DX = [-6, 4, -10, 8, -3, 12, -9, 5, -12, 3];
  function letterFall(i: number, rowH: number) {
    const DROP = rowH * (contentEnd + 1 - (fallLine ?? 0)) - 8;
    const t = (frame - FALL_START - i * FALL_GAP) / FALL_DUR;
    if (t <= 0) return { y: 0, rot: 0, dx: 0, color: BUTTER_YELLOW };
    const fall = Math.min(t, 1);
    const hop = t > 1 ? 22 * Math.sin(Math.PI * Math.min(((t - 1) * FALL_DUR) / 8, 1)) : 0;
    return {
      y: DROP * fall * fall - hop,
      rot: FALL_ROT[i % FALL_ROT.length] * fall,
      dx: FALL_DX[i % FALL_DX.length] * fall,
      // butter yellow while standing, shifting to orange as it falls
      color: interpolateColors(fall, [0, 1], [BUTTER_YELLOW, ACCENT]),
    };
  }

  const textStyle: React.CSSProperties = {
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 800,
    fontSize: 140, // "under Trump" is already ~840px wide here; any bigger overflows the 1080 frame
    lineHeight: 0.96,
    letterSpacing: "-0.02em",
    color: HEADLINE_TEXT,
    whiteSpace: "nowrap",
  };
  const nonEmptyIdxs = lines.map((_, i) => i).filter((i) => lines[i] !== "");
  const contentStart = nonEmptyIdxs.length ? Math.min(...nonEmptyIdxs) : 0;
  const contentEnd = nonEmptyIdxs.length ? Math.max(...nonEmptyIdxs) : -1;
  // A plain line's own rendered row height (font-size × line-height, no
  // padding) -- used to size the outerBox mode's leading/trailing blank
  // spacer rows so the block's total height matches lines.length exactly,
  // same as the non-outerBox path where every row (blank or not) is this
  // height by construction.
  const lineRowHeight = (textStyle.fontSize as number) * (textStyle.lineHeight as number);
  // fallLine mode: block = text rows + ONE blank pile row, group (block + 54px gap + 8px bar) centered vertically.
  const GROUP_GAP = 54 + 8;
  const fallBlockBottom = fallLine !== undefined ? (height - ((contentEnd + 2) * lineRowHeight + GROUP_GAP)) / 2 + GROUP_GAP : 118;

  return (
    <div
      style={{
        width: TITLE_FRAME.width,
        height,
        backgroundColor: BG,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Eyebrow: dot + "EP. 0N" -- only when episodeNumber is passed */}
      {episodeNumber && (
        <div
          style={{
            position: "absolute",
            top: 108,
            left: 108,
            height: 24,
            display: "flex",
            alignItems: "center",
            gap: 24,
          }}
        >
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: "50%",
              backgroundColor: ACCENT,
            }}
          />
          <div
            style={{
              fontFamily: "Archivo, sans-serif",
              fontWeight: 800,
              fontSize: 30,
              letterSpacing: "0.18em",
              color: EYEBROW_TEXT,
              textTransform: "uppercase",
              whiteSpace: "nowrap",
            }}
          >
            EP. {episodeNumber}
          </div>
        </div>
      )}

      {/* Context header, e.g. "August 2026\nJobs Report" -- a plain label
          above the headline block, distinct from the eyebrow dot-tag. Same
          serif/weight/color as the main headline text (squeezed-labor-
          share.mp4's look), sized BIGGER than the "Good news is"/"bad news"
          block below it (168 vs. textStyle's 140) so it reads as the
          dominant line, not a subordinate kicker. A literal "\n" wraps onto
          a second line, same convention ChartChrome's own title already
          uses for a long title. */}
      {header && (
        <div
          style={{
            position: "absolute",
            top: 108,
            left: 108,
            fontFamily: "'Playfair Display', Georgia, serif",
            fontWeight: 800,
            fontSize: 168,
            lineHeight: 0.96,
            letterSpacing: "-0.02em",
            color: HEADLINE_TEXT,
            opacity: headerOpacity,
          }}
        >
          {header.split("\n").map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      {/* Headline: bottom-left anchored by default, or -- when `centered`
          is set -- a full-frame flex box that centers the block (and each
          line within it, since a flex column with alignItems:center
          shrink-wraps and centers every child by its own width) both
          horizontally and vertically instead. */}
      <div
        style={
          centered
            ? {
                position: "absolute",
                left: 0,
                top: 0,
                width: TITLE_FRAME.width,
                height: TITLE_FRAME.height,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }
            : {
                position: "absolute",
                left: 108,
                bottom: fallBlockBottom,
                display: "flex",
                flexDirection: "column",
              }
        }
      >
        {!outerBox &&
          lines.map((line, i) => {
            const isPop = i === popLine;
            if (i === fallLine) {
              const rowH = (textStyle.fontSize as number) * (textStyle.lineHeight as number);
              return (
                <div key={i} style={{ ...textStyle, position: "relative", zIndex: 2, alignSelf: "flex-start" }}>
                  {line.split("").map((ch, j) => {
                    const f = letterFall(j, rowH);
                    return (
                      <span
                        key={j}
                        style={{
                          display: "inline-block",
                          whiteSpace: "pre",
                          color: f.color,
                          transform: `translate(${f.dx}px, ${f.y}px) rotate(${f.rot}deg)`,
                        }}
                      >
                        {ch}
                      </span>
                    );
                  })}
                </div>
              );
            }
            if (!isPop) {
              return (
                // fallLine mode: a blank row keeps its full row height so the
                // letters have a floor to land on (an empty div is 0px tall).
                <div key={i} style={fallLine !== undefined && line === "" && i === contentEnd + 1 ? { ...textStyle, height: lineRowHeight } : textStyle}>
                  {line}
                </div>
              );
            }
            if (emojiStagger) {
              // Each whitespace-separated token (e.g. "🤷 🤷 🤷") fades in on
              // its own delay -- see emojiOpacity above. No scale/spring: a
              // repeated symbol popping in one at a time already reads as a
              // deliberate beat without needing the burst-and-wobble motion
              // the word-punch version uses.
              return (
                <div key={i} style={{ ...textStyle, alignSelf: centered ? "center" : "flex-start" }}>
                  {line.split(/\s+/).map((token, j) => (
                    <span
                      key={j}
                      style={{
                        display: "inline-block",
                        fontSize: (textStyle.fontSize as number) * 1.4,
                        opacity: emojiOpacity(j),
                        marginRight: j < line.split(/\s+/).length - 1 ? 24 : 0,
                      }}
                    >
                      {token}
                    </span>
                  ))}
                </div>
              );
            }
            // The pop line: oversized (1.5x the surrounding type) and
            // accent-colored, translated up from below the frame via
            // popRise (see JUMP_FROM above).
            return (
              <div key={i} style={{ ...textStyle, alignSelf: centered ? "center" : "flex-start" }}>
                <span
                  style={{
                    display: "inline-block",
                    color: ACCENT,
                    fontSize: (textStyle.fontSize as number) * 1.5,
                    transform: `translateY(${(1 - popRise) * JUMP_FROM}px)`,
                    opacity: popOpacity,
                  }}
                >
                  {line}
                </span>
              </div>
            );
          })}

        {/* centered mode's accent bar: a flex child at the end of the same
            column instead of the default mode's separately absolute-
            positioned one below, so it centers and stacks under whichever
            line is actually last (headline or emoji row) instead of a
            fixed bottom-of-frame offset tuned for the bottom-anchored
            layout. */}
        {centered && (
          <div style={{ width: 172, height: 8, backgroundColor: ACCENT, opacity: barOpacity, marginTop: 44 }} />
        )}

        {/* outerBox mode: leading/trailing empty lines keep the same fixed
            line-height as a plain line (so the block's total height still
            matches lines.length regardless of which mode is active); every
            non-empty line renders together inside one shared butter-yellow
            box, dark text -- except the pop line, which gets its own
            animated black box nested inside that, orange text, same
            wipe-in mechanic as the single-box case above. */}
        {outerBox && (
          <>
            {lines.slice(0, contentStart).map((_, i) => (
              <div key={i} style={{ height: lineRowHeight }} />
            ))}
            {contentEnd >= contentStart && (
              <div style={{ backgroundColor: BUTTER_YELLOW, padding: "20px 32px", alignSelf: "flex-start", display: "inline-block" }}>
                {lines.slice(contentStart, contentEnd + 1).map((line, j) => {
                  const i = contentStart + j;
                  const isPop = i === popLine;
                  if (!isPop) {
                    return (
                      <div key={i} style={{ ...textStyle, color: BG }}>
                        {line}
                      </div>
                    );
                  }
                  return (
                    <div key={i} style={{ position: "relative", display: "inline-block", padding: "0 20px" }}>
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          backgroundColor: DARK_BOX,
                          transform: `scaleX(${boxScaleX})`,
                          transformOrigin: "left center",
                        }}
                      />
                      <span style={{ ...textStyle, position: "relative", color: ACCENT, opacity: popTextOpacity }}>{line}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {lines.slice(contentEnd + 1).map((_, k) => (
              <div key={contentEnd + 1 + k} style={{ height: lineRowHeight }} />
            ))}
          </>
        )}
      </div>

      {/* Accent bar, below the headline -- fades in once the box has
          settled, so it doesn't flash before the box's own beat lands.
          centered mode renders its own copy inline above instead (a fixed
          bottom-of-frame offset doesn't make sense once the block isn't
          anchored to the bottom). */}
      {!centered && (
        <div
          style={{
            position: "absolute",
            left: 108,
            bottom: fallBlockBottom - GROUP_GAP,
            width: 172,
            height: 8,
            backgroundColor: ACCENT,
            opacity: barOpacity,
          }}
        />
      )}
    </div>
  );
};
