import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { TitleCardBody, TITLE_FRAME } from "./TitleCardBody";

export const FPS = 30;

export type TitleCardProps = {
  /** Omit for no eyebrow/dot at all -- the default (see CLAUDE.md's Title
   * cards section). */
  episodeNumber?: string;
  /** Small context line above the headline, e.g. "August 2026 Jobs Report". */
  header?: string;
  lines: [string, string, string, string, string];
  popLine: number;
  /** Box-within-a-box treatment -- see TitleCardBody's own prop comment. */
  outerBox?: boolean;
  /** Per-token fade-in stagger for popLine -- see TitleCardBody's own prop
   * comment. */
  emojiStagger?: boolean;
  /** Centers the whole headline block (and accent bar) in the frame instead
   * of the usual bottom-left anchor -- see TitleCardBody's own prop
   * comment. */
  centered?: boolean;
  /** Letters of this line fall one at a time -- see TitleCardBody. */
  fallLine?: number;
};

export const TitleCard: React.FC<TitleCardProps> = ({
  episodeNumber,
  header,
  lines,
  popLine,
  outerBox,
  emojiStagger,
  centered,
  fallLine,
}) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: "#191510" }}>
      <TitleCardBody
        episodeNumber={episodeNumber}
        header={header}
        lines={lines}
        popLine={popLine}
        outerBox={outerBox}
        emojiStagger={emojiStagger}
        centered={centered}
        fallLine={fallLine}
        height={height}
        frame={frame}
        fps={fps}
      />
    </AbsoluteFill>
  );
};

export { TITLE_FRAME };
