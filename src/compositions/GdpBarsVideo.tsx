import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { StackedBarBody, StackCol, StackStage, plain1 } from "../bodies/StackedBarBody";
import { DataRow, ease } from "../engine/scales";
import { seriesData } from "../data/registry";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// Quarterly real GDP growth as vertical bars that split into BEA's additive
// contributions as the narration reaches each piece: total -> consumption vs
// everything else -> investment -> net exports vs government. All times are in
// CUT seconds (the edited footage's own timeline), so the same spec renders
// standalone (window = the span it covers) and inside GDPTalk, which passes
// `tOffset` = the cut second the current <Sequence> starts at. The GDPTalk
// version hides this chart for a stretch in the middle (the PCE cutaway), but
// stage state is a pure function of cut time, so it resumes mid-story.
export type GdpBarsSpec = {
  id: string;
  type: "gdp-bars";
  theme?: string;
  chrome?: { title?: string };
  /** Cut-second span this chart covers when rendered standalone. */
  window: [number, number];
  /** How many of the latest quarters to draw. */
  quarters: number;
  stages: {
    /** Cut second the bars start sweeping in, and how long the sweep takes. */
    draw: number;
    drawSeconds: number;
    /** Year-over-year chip shows between these two cut seconds. */
    yoyAt: number;
    yoyUntil: number;
    /** Cut seconds at which each split starts (each takes SPLIT_SECONDS). */
    consumption: number;
    investment: number;
    trade: number;
  };
  /** GDPTalk only: cut second this Sequence starts at (default = window[0]). */
  tOffset?: number;
};

const SPLIT_SECONDS = 0.6;
const MONTH_TO_Q: Record<number, number> = { 3: 1, 6: 2, 9: 3, 12: 4 };

export function gdpBarsDurationSeconds(spec: GdpBarsSpec): number {
  return spec.window[1] - spec.window[0];
}

export const calculateGdpBarsMetadata: CalculateMetadataFunction<GdpBarsSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * gdpBarsDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

const lastIndex = (d: DataRow[]) => {
  for (let i = d.length - 1; i >= 0; i--) if (d[i].value !== null) return i;
  throw new Error("no data");
};
const qLabel = (date: string): [string, string] => {
  const [y, m] = date.split("-").map(Number);
  return [`Q${MONTH_TO_Q[m]}`, `’${String(y).slice(2)}`];
};
const ramp = (t: number, at: number, dur: number) => Math.min(Math.max((t - at) / dur, 0), 1);

export const GdpBarsVideo: React.FC<GdpBarsSpec> = (spec) => {
  const frame = useCurrentFrame();
  const t = (spec.tOffset ?? spec.window[0]) + frame / FPS;
  const theme = resolveTheme(spec.theme);
  const palette: Palette = theme.palettes.petrol;

  const gdp = seriesData("gdp_growth_saar");
  const pce = seriesData("gdp_contrib_pce");
  const inv = seriesData("gdp_contrib_investment");
  const nx = seriesData("gdp_contrib_net_exports");
  const gov = seriesData("gdp_contrib_government");
  const level = seriesData("real_gdp_level");

  const iLast = lastIndex(gdp);
  const idxs = Array.from({ length: spec.quarters }, (_, k) => iLast - (spec.quarters - 1) + k);
  const need = (d: DataRow[], i: number, name: string) => {
    if (d[i].date !== gdp[i].date || d[i].value === null) throw new Error(`gdp-bars: ${name} misaligned/missing at ${gdp[i].date}`);
    return d[i].value as number;
  };
  const cols: StackCol[] = idxs.map((i) => ({
    tick: qLabel(gdp[i].date),
    total: need(gdp, i, "gdp"),
    vals: { gdp: need(gdp, i, "gdp"), pce: need(pce, i, "pce"), inv: need(inv, i, "inv"), nx: need(nx, i, "nx"), gov: need(gov, i, "gov") },
  }));
  // Sanity (CLAUDE.md "fail loudly"): BEA's contributions must sum to the headline within rounding.
  for (const c of cols) {
    const s = c.vals.pce + c.vals.inv + c.vals.nx + c.vals.gov;
    if (Math.abs(s - c.total) > 0.06) throw new Error(`gdp-bars: contributions sum ${s} != GDP ${c.total}`);
  }

  const stages: StackStage[] = [
    { segs: [{ key: "gdp", members: ["gdp"], color: palette.dim, name: "GDP growth" }] }, // neutral: butter is reserved for the consumption slice
    {
      segs: [
        { key: "pce", members: ["pce"], color: palette.series, name: "Consumption" },
        { key: "rest", members: ["inv", "nx", "gov"], color: palette.dim, name: "Everything else" },
      ],
    },
    {
      segs: [
        { key: "pce", members: ["pce"], color: palette.series, name: "Consumption" },
        { key: "inv", members: ["inv"], color: palette.accent, name: "Investment" },
        { key: "rest", members: ["nx", "gov"], color: palette.dim, name: "Trade & govt." },
      ],
    },
    {
      segs: [
        { key: "pce", members: ["pce"], color: palette.series, name: "Consumption" },
        { key: "inv", members: ["inv"], color: palette.accent, name: "Investment" },
        { key: "gov", members: ["gov"], color: palette.dim, name: "Government" },
        { key: "nx", members: ["nx"], color: palette.seriesAlt, name: "Net exports" },
      ],
    },
  ];
  const st = spec.stages;
  const stageIndex =
    ramp(t, st.consumption, SPLIT_SECONDS) + ramp(t, st.investment, SPLIT_SECONDS) + ramp(t, st.trade, SPLIT_SECONDS);

  // Bars sweep in left to right, each easing in like BarVideo's groups.
  const n = cols.length;
  const raw = Math.min(Math.max((t - st.draw) / st.drawSeconds, 0), 1) * n;
  const whole = Math.floor(raw);
  const revealProgress = Math.min(whole + ease(raw - whole), n);

  // Year over year: 2026Q3 real GDP level / 2025Q3 - 1 (a different window from the
  // annualized quarterly bars, labelled as such).
  const ll = lastIndex(level);
  const yoy = 100 * ((level[ll].value as number) / (level[ll - 4].value as number) - 1);
  if (level[ll].date !== gdp[iLast].date) throw new Error("gdp-bars: real_gdp_level and gdp_growth_saar end on different quarters");
  const chipOp = Math.min(ramp(t, st.yoyAt, 0.4), 1 - ramp(t, st.yoyUntil, 0.4));
  const q = cols[n - 1].tick[0];

  const split = stageIndex > 0;
  const showInvNote = stageIndex >= 1.5;

  return (
    <ChartChrome
      title={spec.chrome?.title ?? "GDP growth"}
      subtitle={split ? "Contributions, percentage points" : "Real, annualized quarterly rate"}
      subtitle2={showInvNote ? "Investment includes inventories" : undefined}
      palette={palette}
      type={theme.type}
    >
      <StackedBarBody
        cols={cols}
        stages={stages}
        stageIndex={stageIndex}
        revealProgress={revealProgress}
        totalKey={`GDP growth (${q}: ${plain1(cols[n - 1].total)}%)`}
        card={{ big: `${plain1(cols[n - 1].total)}%`, label: `${q}, annualized`, big2: `${plain1(yoy)}%`, label2: "year over year", opacity2: chipOp }}
        palette={palette}
        type={theme.type}
      />
    </ChartChrome>
  );
};
