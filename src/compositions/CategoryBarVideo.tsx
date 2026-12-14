import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { CategoryBarBody } from "../bodies/CategoryBarBody";
import { ease, monthDate } from "../engine/scales";
import { resolveIndex, WaypointToken } from "../engine/waypoints";
import { seriesData } from "../data/registry";
import { seriesMeta } from "../data/seriesMeta";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

const MONTH_FULL = [
  "", "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// A category-by-category snapshot for one month -- "how did different parts
// of the economy do this release," not a time series. See CategoryBarBody
// for why this is its own composition (CLAUDE.md Section 11/12): a
// categorical y-axis with a top-to-bottom reveal is a different shape from
// both LineVideo's continuous draw and BarVideo's left-to-right month sweep.
export type CategoryBarSeriesSpec = {
  ref: string;
  label: string;
  /** Which row of the series to read: "latest" (default) or a relative
   * "-Nm"/"+Nm" offset from latest -- the same token engine/waypoints.ts's
   * resolveIndex already understands for shot windows and line waypoints,
   * reused here rather than inventing a second "N months ago" grammar. No
   * "min"/"max" -- there's no window for a category snapshot to resolve
   * those against, just a single point in time per row. */
  at?: WaypointToken;
  /** Seconds (from the clip's start) when this row starts growing in. Set it
   * on every category or none: all set = each row grows over
   * ROW_GROW_SECONDS from its own time (timed to a voiceover naming each
   * one); none set = the original even top-to-bottom sweep over
   * revealSeconds. */
  revealAt?: number;
  /** Bar color override, a palette key. Default: series if >= 0, accent if < 0. */
  color?: "series" | "accent" | "seriesAlt";
};

export type CategoryBarSpec = {
  id: string;
  type: "category-bar";
  chrome?: { title?: string; subtitle?: string };
  palette?: "petrol" | "paper";
  theme?: string;
  /** 2-6 categories, top to bottom in this order. Each resolves to its own
   * series' latest value at render time -- not literal numbers in the spec
   * -- so re-rendering after a fresh fetch always shows the current release,
   * never a stale hand-typed figure. */
  categories: CategoryBarSeriesSpec[];
  /** Total time to reveal every row, top to bottom. */
  revealSeconds: number;
  /** Time to hold on the fully-revealed chart before the video ends. */
  holdSeconds: number;
  /** On-screen decimals for percent/pp series (default 1). Count series keep
   * the original rounded "+NNk" jobs label regardless. */
  displayDecimals?: number;
};

const ROW_GROW_SECONDS = 0.6;

export function categoryBarSpecDurationSeconds(spec: CategoryBarSpec): number {
  return spec.revealSeconds + spec.holdSeconds;
}

export const calculateCategoryBarMetadata: CalculateMetadataFunction<CategoryBarSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * categoryBarSpecDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

export const CategoryBarVideo: React.FC<CategoryBarSpec> = (spec) => {
  const frame = useCurrentFrame();
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  const resolved = spec.categories.map((c) => {
    const data = seriesData(c.ref);
    const idx = resolveIndex(data, c.at ?? "latest");
    const raw = data[idx].value as number;
    const units = seriesMeta(c.ref).units;
    // Count series (jobs, thousands) keep the original rounded "+NNk" label;
    // percent-type series get a signed percent at displayDecimals.
    const isPct = units === "percent" || units === "pp";
    const value = isPct ? raw : Math.round(raw);
    const dec = spec.displayDecimals ?? 1;
    const valueLabel = isPct
      ? `${value >= 0 ? "+" : "\u2212"}${Math.abs(value).toFixed(dec)}${units === "pp" ? "pp" : "%"}`
      : undefined;
    const fill = c.color ? palette[c.color] : undefined;
    return { label: c.label, value, valueLabel, fill, date: data[idx].date };
  });
  const n = resolved.length;

  const t = frame / FPS;
  const timed = spec.categories.every((c) => c.revealAt !== undefined);
  let revealProgress: number;
  if (timed) {
    // Rows fully grown so far, plus the latest-started row's own eased progress.
    let p = 0;
    spec.categories.forEach((c, i) => {
      const local = Math.min(Math.max((t - (c.revealAt as number)) / ROW_GROW_SECONDS, 0), 1);
      // Capped just under i + 1: at exactly i + 1 the body treats row i + 1
      // as "animating" and draws its label before that row's own cue.
      if (local > 0) p = i + Math.min(ease(local), 0.9999);
    });
    revealProgress = p;
  } else {
    const revealFrac = Math.min(Math.max(t / spec.revealSeconds, 0), 1);
    const raw = revealFrac * n;
    const wholeRows = Math.floor(raw);
    const localT = raw - wholeRows;
    revealProgress = Math.min(wholeRows + ease(localT), n);
  }

  const asOf = monthDate(resolved[0].date);
  const title = spec.chrome?.title ?? `Job Growth, ${MONTH_FULL[asOf.month]} ${asOf.year}`;
  const subtitle = spec.chrome?.subtitle ?? "Thousands of jobs.";

  return (
    <ChartChrome title={title} subtitle={subtitle} palette={palette} type={theme.type}>
      <CategoryBarBody
        categories={resolved}
        revealProgress={revealProgress}
        palette={palette}
        type={theme.type}
      />
    </ChartChrome>
  );
};
