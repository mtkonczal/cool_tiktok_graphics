import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { YieldCurveBody, YieldCurveLine } from "../bodies/YieldCurveBody";
import { seriesData } from "../data/registry";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A term-structure snapshot: x is maturity (2/5/10/30-year), not time, so
// this is a genuinely different chart from LineVideo (CLAUDE.md Section 11)
// -- one line per DATE, each connecting that day's yields across
// maturities, drawn in one after another. Built for the rates-stay-high
// video: start of year, a month ago, latest.
//
// Every yield is looked up from the registry's daily Treasury series at
// render time, never typed in -- "latest" and "-Nm" re-resolve after a
// fresh fetch the same way LineVideo's tokens do.
export type YieldCurveSpec = {
  id: string;
  type: "yield-curve";
  chrome?: { title?: string; subtitle?: string };
  palette?: "petrol" | "paper";
  theme?: string;
  /** Left to right, shortest maturity first. Evenly spaced on screen
   * (categorical), not proportional to years -- see YieldCurveBody. */
  maturities: { ref: string; label: string }[];
  /** Drawn in this order. `date`: a literal "YYYY-MM-DD" (must have a value
   * for every maturity), "latest" (the most recent date every maturity has
   * a value), or "-Nm" (N calendar months before "latest", snapped back to
   * the nearest earlier date with every maturity present). `at`: seconds
   * into the video this curve starts drawing. */
  curves: { date: string; label: string; at: number }[];
  /** Seconds each curve takes to draw in, 2-year end to 30-year end. */
  drawSeconds: number;
  totalSeconds: number;
};

export const calculateYieldCurveMetadata: CalculateMetadataFunction<YieldCurveSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * props.totalSeconds),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

const RELATIVE_RE = /^-(\d+)m$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(d: string): string {
  const [, m, day] = d.split("-").map(Number);
  return `${MONTHS[m - 1]} ${day}`;
}

// Dates on which every maturity has a non-null value, ascending.
function commonDates(maps: Map<string, number | null>[]): string[] {
  const dates = [...maps[0].keys()].filter((d) => maps.every((m) => m.get(d) != null));
  return dates.sort();
}

function resolveCurveDate(token: string, dates: string[]): string {
  const latest = dates[dates.length - 1];
  if (token === "latest") return latest;
  const rel = RELATIVE_RE.exec(token);
  if (rel) {
    const [y, m, d] = latest.split("-").map(Number);
    const total = y * 12 + (m - 1) - parseInt(rel[1], 10);
    const target = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const hit = [...dates].reverse().find((x) => x <= target);
    if (!hit) throw new Error(`YieldCurveVideo: no date on or before ${target} for "${token}"`);
    return hit;
  }
  if (!dates.includes(token)) {
    throw new Error(`YieldCurveVideo: "${token}" is missing a value for at least one maturity (holiday/weekend?)`);
  }
  return token;
}

export const YieldCurveVideo: React.FC<YieldCurveSpec> = (spec) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  const maps = spec.maturities.map((m) => new Map(seriesData(m.ref).map((r) => [r.date, r.value])));
  const dates = commonDates(maps);

  // Oldest curve recedes (dim), the middle one is the ordinary series color,
  // the latest gets the once-per-frame accent.
  const colors = [palette.dim, palette.series, palette.accent];
  const lines: YieldCurveLine[] = spec.curves.map((c, i) => {
    const date = resolveCurveDate(c.date, dates);
    const progress = Math.min(Math.max((t - c.at) / spec.drawSeconds, 0), 1);
    // Every earlier curve fades back once the next one starts drawing, so
    // the newest line always reads as the subject.
    const next = spec.curves[i + 1];
    const recede = next ? Math.min(Math.max((t - next.at) / 0.4, 0), 1) : 0;
    return {
      values: maps.map((m) => m.get(date) as number),
      label: `${c.label} (${shortDate(date)})`,
      color: colors[i % colors.length],
      progress,
      opacity: 1 - 0.45 * recede,
      showValues: i === spec.curves.length - 1,
    };
  });

  const title = spec.chrome?.title ?? "Treasury yield curve";
  const subtitle = spec.chrome?.subtitle;

  return (
    <ChartChrome title={title} subtitle={subtitle} palette={palette} type={theme.type}>
      <YieldCurveBody
        maturityLabels={spec.maturities.map((m) => m.label)}
        lines={lines}
        palette={palette}
        type={theme.type}
      />
    </ChartChrome>
  );
};
