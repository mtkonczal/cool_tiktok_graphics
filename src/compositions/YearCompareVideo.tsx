import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { YearCompareBody, YearCompareLine } from "../bodies/YearCompareBody";
import { seriesData } from "../data/registry";
import { seriesMeta } from "../data/seriesMeta";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// Same calendar months, different years: x is month-of-year (Jan-Dec), one
// line per year, drawn in one after another. Built for not-seasonally-
// adjusted series (e.g. native-born prime-age EPOP from the CPS), where the
// only honest comparison is a month against the same month in another year
// -- a continuous NSA time series would read the seasonal cycle as news.
// A genuinely different chart from LineVideo (CLAUDE.md Section 11): its x
// is not a date scale, so it doesn't bend LineSpec's windows/shots.
//
// The comparison month is resolved at render time: the last month the final
// (most recent) year has data for. Each year's value at that month is
// labeled once its line draws past it, so next month's fetch moves the
// callouts forward with no spec edit.
export type YearCompareSpec = {
  id: string;
  type: "year-compare";
  /** Exactly one monthly series. An array (not a bare object) so make.sh's
   * shared `.series[]?.ref` freshness scan picks it up unchanged. */
  series: [{ ref: string }];
  chrome?: { title?: string; subtitle?: string };
  palette?: "petrol" | "paper";
  theme?: string;
  /** 2-3 calendar years, drawn in this order; the last is "now" (accent
   * color) and sets the comparison month. */
  years: number[];
  /** Overrides the registry's storage decimals for on-screen labels. */
  displayDecimals?: number;
  /** Seconds each year's line takes to draw, Jan to its last month. */
  drawSeconds: number;
  /** Pause between one year finishing and the next starting. */
  gapSeconds: number;
  holdSeconds: number;
};

export function yearCompareDurationSeconds(spec: YearCompareSpec): number {
  const n = spec.years.length;
  return n * spec.drawSeconds + (n - 1) * spec.gapSeconds + spec.holdSeconds;
}

export const calculateYearCompareMetadata: CalculateMetadataFunction<YearCompareSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * yearCompareDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

export const YearCompareVideo: React.FC<YearCompareSpec> = (spec) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  const ref = spec.series[0].ref;
  const data = seriesData(ref);
  const meta = seriesMeta(ref);
  const byDate = new Map(data.map((r) => [r.date, r.value]));

  // 12 slots per year; a month with no row (or a null row) stays null and
  // renders as a break, never interpolated.
  const valuesFor = (year: number): (number | null)[] =>
    Array.from({ length: 12 }, (_, m) => byDate.get(`${year}-${String(m + 1).padStart(2, "0")}-01`) ?? null);

  const finalYear = spec.years[spec.years.length - 1];
  const finalValues = valuesFor(finalYear);
  let compareMonth = -1;
  finalValues.forEach((v, m) => {
    if (v !== null) compareMonth = m;
  });
  if (compareMonth < 0) throw new Error(`YearCompareVideo: ${ref} has no data in ${finalYear}`);

  // Two years: the earlier one is the ordinary series color, "now" gets the
  // accent. Three: the oldest recedes to dim.
  const colors = spec.years.length === 2 ? [palette.series, palette.accent] : [palette.dim, palette.series, palette.accent];
  const lines: YearCompareLine[] = spec.years.map((year, i) => {
    const values = valuesFor(year);
    const start = i * (spec.drawSeconds + spec.gapSeconds);
    return {
      year,
      values,
      color: colors[i],
      progress: Math.min(Math.max((t - start) / spec.drawSeconds, 0), 1),
    };
  });

  const title = spec.chrome?.title ?? meta.title;
  const subtitle = spec.chrome?.subtitle ?? meta.subtitle;

  return (
    <ChartChrome title={title} subtitle={subtitle} palette={palette} type={theme.type}>
      <YearCompareBody
        lines={lines}
        compareMonth={compareMonth}
        unit={meta.units}
        decimals={spec.displayDecimals ?? meta.decimals}
        palette={palette}
        type={theme.type}
        topOffset={subtitle ? 0 : 90}
      />
    </ChartChrome>
  );
};
