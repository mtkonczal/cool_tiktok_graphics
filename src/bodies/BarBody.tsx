import React from "react";
import { DataRow, chooseYStep, monthDate, py } from "../engine/scales";
import { Unit, fmt, fmtAxis } from "../engine/format";
import { PETROL, Palette, PLOT, ROW, STROKE, TEXTSAFE, TYPE as DEFAULT_TYPE } from "../theme";
import { ThemeType } from "../themes/types";

// The grouped-bar body: N month-groups, each holding 2-3 bars (e.g. 1st/2nd/
// 3rd BLS estimate), revealed group-by-group left to right -- the categorical
// analogue of LineBody's continuous draw-in. Bars share the line family's
// PLOT box and axis-above-plot convention (theme.ts ROW/PLOT) so a bar video
// sits in the same visual rhythm as every other chart here, but the x-axis is
// categorical (one tick per month) rather than a continuous date scale, so it
// does not reuse engine/scales.ts's px()/pathD() -- those are index-space and
// line-specific.
export type BarGroup = {
  label: string; // x-axis tick, e.g. "Jan"
  values: (number | null)[]; // one per series, same order as `seriesLabels`/`seriesColors`
};

// A "regime" bracket: a colored average-value callout spanning a contiguous
// run of groups, e.g. "92k a month" over Jan-Apr. Index range is already in
// groups-array space (BarVideo resolves each regime's own date window down
// to group indices, same as it resolves the spec's own window) -- BarBody
// only ever deals in group positions, never raw dates, so this stays
// consistent with everything else in this file.
export type BarRegime = {
  i0: number; // first group index, inclusive
  i1: number; // last group index, inclusive
  label: string; // precomputed, e.g. "92k a month"
  color: string; // resolved hex -- caller picks from the active palette
};

const MONTH_ABBR = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthGroupsFromSeries(dataByRef: DataRow[][], i0: number, i1: number): BarGroup[] {
  const groups: BarGroup[] = [];
  for (let i = i0; i <= i1; i++) {
    const { month } = monthDate(dataByRef[0][i].date);
    groups.push({
      label: MONTH_ABBR[month],
      values: dataByRef.map((data) => data[i]?.value ?? null),
    });
  }
  return groups;
}

export const BarBody: React.FC<{
  groups: BarGroup[];
  seriesLabels: string[];
  seriesColors: string[];
  unit: Unit;
  decimals: number;
  /** Fractional reveal progress in [0, groups.length] -- integer part is how
   * many groups are fully shown, the fractional part is the currently
   * animating group's grow-in progress (already eased by the caller). */
  revealProgress: number;
  palette?: Palette;
  /** The active theme's type scale (src/themes/) -- defaults to
   * konczal_webpage's, same optional-prop-plus-shadow pattern LineBody/
   * ChartChrome use, so BarVideo becomes theme-aware without touching every
   * TYPE.xxx call site below. */
  type?: ThemeType;
  /** Fill for a bar whose value is negative, for a single-series chart only
   * (e.g. a monthly change that can go either way) -- a grouped multi-series
   * chart's bars are already colored per-series (1st/2nd/3rd estimate) and
   * ignore this. Also ignored when `stacked` is true, for the same reason. */
  negativeColor?: string;
  /** Per-group fill override, single-series only -- index-aligned with
   * `groups`. When set for a given index, replaces both the series color
   * and sign-coloring for that one bar (used for a "regime" chart's muted/
   * excluded month, e.g. a bad print that still counts toward its era's
   * average but shouldn't read as part of the "good" run). Ignored (like
   * `negativeColor`) for 2+ series or `stacked`. */
  barColors?: (string | undefined)[];
  /** Regime brackets: colored average-value callouts drawn above the plot,
   * each spanning a contiguous run of groups. Single-series only, and
   * mutually exclusive in practice with `negativeColor`'s per-bar sign
   * coloring -- a regime chart colors bars by era (via `barColors`, set by
   * the caller alongside this), not by sign. */
  regimes?: BarRegime[];
  /** When true (2+ series only -- a single series has nothing to stack),
   * draws one column per group instead of a side-by-side cluster: positive
   * values stack upward from zero in series order, negative values stack
   * downward from zero in series order. This is a diverging stack, not
   * ggplot's naive sequential cumsum -- a negative component gets its own
   * room below the baseline instead of dragging every series above it down
   * with it, so "gains above the line, losses below" stays true even in a
   * mixed-sign month. Each segment's value label sits at its own vertical
   * midpoint (this engine's equivalent of ggplot's
   * `position_stack(vjust = 0.5)`), in `palette.text` with a `palette.bg`
   * halo stroke behind it -- a narrow stacked column (this mode's bars are
   * only 55% of a group's slot, see `barW` below) routinely can't fit a
   * 3-4 digit value plus sign, so the label overflows the segment's edges.
   * A flat `palette.bg`-on-segment fill (this engine's usual on-mark
   * contrast choice) went invisible wherever it overflowed onto the equally
   * dark plot background -- caught by rendering gender-jobs-stacked.json,
   * where Feb's -129 lost its minus sign this way. The halo sidesteps
   * overflow math entirely: on the segment, the dark stroke outlines the
   * light fill; off the segment, the stroke matches the page background and
   * disappears, leaving the light fill contrasting against that same
   * background on its own. */
  stacked?: boolean;
  /** Single-series, non-stacked only: a second line of text per bar, below
   * the primary `fmt()` value -- e.g. a raw job count alongside a percentage-
   * point value ("+102.4pp" / "(+619k jobs)"), matching a source chart that
   * already pairs the two. Index-aligned with `groups`; `undefined` for a
   * given index renders no second line. Ignored for 2+ series or `stacked`,
   * same as `negativeColor`/`barColors` above -- those chart shapes don't
   * have a single per-bar value to caption. */
  subLabels?: (string | undefined)[];
  /** Pixel amount to pull the axis-tick row and legend up toward the title
   * -- see LineBody's identical prop for why (a subtitle-less spec leaves a
   * bare title with nothing under it until the tick row). Only header-area
   * positions move; `PLOT.top` and every py()-derived bar/gridline position
   * are untouched. Default 0 leaves every existing spec unchanged. */
  topOffset?: number;
}> = ({
  groups,
  seriesLabels,
  seriesColors,
  unit,
  decimals,
  revealProgress,
  palette = PETROL,
  type = DEFAULT_TYPE,
  negativeColor,
  barColors,
  regimes,
  stacked = false,
  subLabels,
  topOffset = 0,
}) => {
  const TYPE = type;
  const n = groups.length;
  const xaxisRule = ROW.xaxisRule - topOffset;
  const xaxisLabel = ROW.xaxisLabel - topOffset;
  const signColored = !stacked && seriesLabels.length === 1 && negativeColor !== undefined;

  // Non-stacked: y-domain spans every individual bar's value. Stacked: it
  // spans each group's own positive-stack total and negative-stack total
  // (not the individual values), since that's the actual pixel extent a
  // stacked column reaches.
  let lo = 0,
    hi = 0;
  for (const g of groups) {
    if (stacked) {
      let posSum = 0;
      let negSum = 0;
      for (const v of g.values) {
        if (v === null) continue;
        if (v >= 0) posSum += v;
        else negSum += v;
      }
      if (negSum < lo) lo = negSum;
      if (posSum > hi) hi = posSum;
    } else {
      for (const v of g.values) {
        if (v === null) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  }
  const span = hi - lo || 1;
  const pad = span * 0.22;
  const yDomain: [number, number] = [lo - pad, hi + pad];

  // maxTicks=5, not chooseYStep's own default of 3 -- a bar chart's zero
  // baseline is already drawn separately (heavier stroke, below), so 3
  // ticks routinely collapses to just one non-zero gridline (e.g. -13..15
  // padded only clears "0" and "20"), too sparse to read a bar's height
  // against the scale at a glance. A line chart keeps the default: its
  // waypoint callouts already name specific values directly on the chart,
  // so it doesn't lean on the axis the way an unlabeled-scale bar does.
  const yStep = chooseYStep(yDomain, 5);
  const yTicks: number[] = [];
  for (let yv = Math.ceil(yDomain[0] / yStep) * yStep; yv <= yDomain[1]; yv += yStep) yTicks.push(yv);
  const zeroY = py(0, yDomain);

  const slotW = (PLOT.right - PLOT.left) / n;
  const groupInnerFrac = 0.88; // fraction of a slot the bar cluster occupies, rest is inter-group gap
  const barGap = 5;
  // Stacked: one bar per group, narrower than the full groupInnerFrac slot
  // (a single column at the cluster's width would read as unusually fat
  // compared to every grouped-bar spec elsewhere in this repo).
  const barW = stacked
    ? slotW * groupInnerFrac * 0.55
    : (slotW * groupInnerFrac - barGap * (seriesLabels.length - 1)) / seriesLabels.length;

  // Legend, one row: a swatch + label per series, left-aligned under the
  // title. Sized to fit TEXTSAFE at up to 3 entries with this repo's
  // subtitle type scale. Pulled up close to the title block (was 470, right
  // on top of the x-axis row at 508/538) now that specs commonly drop the
  // subtitle -- leaves clear air above the month-tick row instead of the
  // legend nearly touching it. Fixed regardless of `topOffset`: it already
  // sits close enough to the title block that raising it further risks
  // crowding the title's own descenders -- `topOffset` only closes the
  // (larger) gap between here and the tick row below.
  const LEGEND_Y = 390;
  const SWATCH = 30;
  let legendX = TEXTSAFE.x;
  // Skip the legend entirely for a single-series chart -- one swatch
  // restating the one series a title/subtitle already names is clutter,
  // not information. Grouped and stacked charts (2-3 series) keep it.
  const legendEls = seriesLabels.length < 2 ? [] : seriesLabels.map((label, i) => {
    const textW = label.length * TYPE.subtitle.size * 0.56;
    const el = (
      <React.Fragment key={label}>
        <rect x={legendX} y={LEGEND_Y - SWATCH * 0.75} width={SWATCH} height={SWATCH} rx={4} fill={seriesColors[i]} />
        <text
          x={legendX + SWATCH + 14}
          y={LEGEND_Y}
          fontFamily={TYPE.subtitle.family}
          fontSize={TYPE.subtitle.size}
          fontWeight={TYPE.subtitle.weight}
          fill={palette.text}
        >
          {label}
        </text>
      </React.Fragment>
    );
    legendX += SWATCH + 14 + textW + 56;
    return el;
  });

  return (
    <>
      {/* horizontal gridlines + y labels */}
      {yTicks.map((yv) => {
        const yPix = py(yv, yDomain);
        return (
          <React.Fragment key={`y-${yv}`}>
            <line x1={PLOT.left} y1={yPix} x2={PLOT.right} y2={yPix} stroke={palette.grid} strokeWidth={STROKE.grid} />
            <text
              x={PLOT.left - 22}
              y={yPix + 14}
              fontSize={TYPE.axis.size}
              fontFamily={TYPE.axis.family}
              fontWeight={TYPE.axis.weight}
              fill={palette.dim}
              textAnchor="end"
            >
              {fmtAxis(unit, yv)}
            </text>
          </React.Fragment>
        );
      })}

      {/* zero baseline -- bars grow from here. Solid and high-contrast (palette.text,
          not palette.dim) and noticeably thicker than a gridline (5px vs
          STROKE.grid's 2.5px), so a diverging chart (stacked or signed bars) reads
          unambiguously which side of zero a bar/segment falls on at a glance --
          palette.dim at STROKE.tick (3px) read too close to the ordinary gridlines
          to serve as that reference on gender-jobs-stacked.json. */}
      <line x1={PLOT.left} y1={zeroY} x2={PLOT.right} y2={zeroY} stroke={palette.text} strokeWidth={5} />

      {/* x-axis month ticks, above the plot per this repo's time-axis convention */}
      <line x1={PLOT.left} y1={xaxisRule} x2={PLOT.right} y2={xaxisRule} stroke={palette.grid} strokeWidth={STROKE.grid} />
      {groups.map((g, i) => {
        const cx = PLOT.left + (i + 0.5) * slotW;
        return (
          <React.Fragment key={`x-${i}`}>
            <line x1={cx} y1={xaxisRule} x2={cx} y2={xaxisRule + ROW.xaxisTick} stroke={palette.grid} strokeWidth={STROKE.tick} />
            <text
              x={cx}
              y={xaxisLabel}
              fontSize={TYPE.axis.size}
              fontFamily={TYPE.axis.family}
              fontWeight={TYPE.axis.weight}
              fill={palette.dim}
              textAnchor="middle"
            >
              {g.label}
            </text>
          </React.Fragment>
        );
      })}

      {legendEls}

      {/* bars */}
      {groups.map((g, gi) => {
        const revealed = gi < Math.floor(revealProgress);
        const animating = gi === Math.floor(revealProgress);
        if (!revealed && !animating) return null;
        const localProgress = revealed ? 1 : revealProgress - gi;
        // Grows a boundary value's pixel position in from the zero baseline
        // by this group's own reveal progress -- shared by the grouped path
        // (one boundary: the bar's own value) and the stacked path (two
        // boundaries per segment: its cumulative start and end), since both
        // are just "lerp this pixel toward zeroY."
        const pixelLerp = (val: number) => zeroY + (py(val, yDomain) - zeroY) * localProgress;

        if (stacked) {
          const colLeft = PLOT.left + gi * slotW + (slotW - barW) / 2;
          let runningPos = 0;
          let runningNeg = 0;
          return (
            <g key={`bar-${gi}`}>
              {g.values.map((v, si) => {
                if (v === null) return null;
                const from = v >= 0 ? runningPos : runningNeg;
                const to = from + v;
                if (v >= 0) runningPos = to;
                else runningNeg = to;
                const yFrom = pixelLerp(from);
                const yTo = pixelLerp(to);
                const top = Math.min(yFrom, yTo);
                const height = Math.abs(yTo - yFrom);
                const labelY = top + height / 2 + TYPE.value.size * 0.32;
                return (
                  <React.Fragment key={`bar-${gi}-${si}`}>
                    <rect x={colLeft} y={top} width={barW} height={height} fill={seriesColors[si]} rx={3} />
                    {localProgress > 0.85 && height > TYPE.value.size && (
                      <text
                        x={colLeft + barW / 2}
                        y={labelY}
                        fontSize={TYPE.axis.size * 0.68}
                        fontFamily={TYPE.value.family}
                        fontWeight={TYPE.value.weight}
                        fill={palette.text}
                        stroke={palette.bg}
                        strokeWidth={4}
                        strokeLinejoin="round"
                        paintOrder="stroke"
                        textAnchor="middle"
                        opacity={(localProgress - 0.85) / 0.15}
                      >
                        {fmt(unit, v, decimals)}
                      </text>
                    )}
                  </React.Fragment>
                );
              })}
            </g>
          );
        }

        const clusterLeft = PLOT.left + gi * slotW + (slotW - (barW * seriesLabels.length + barGap * (seriesLabels.length - 1))) / 2;

        return (
          <g key={`bar-${gi}`}>
            {g.values.map((v, si) => {
              if (v === null) return null;
              const x = clusterLeft + si * (barW + barGap);
              const y = pixelLerp(v);
              const top = Math.min(y, zeroY);
              const height = Math.abs(y - zeroY);
              const labelY = v >= 0 ? y - 14 : y + TYPE.value.size * 0.7;
              const barColorOverride = si === 0 ? barColors?.[gi] : undefined;
              const fill = barColorOverride ?? (signColored && v < 0 ? negativeColor! : seriesColors[si]);
              const subLabel = si === 0 ? subLabels?.[gi] : undefined;
              const labelOpacity = (localProgress - 0.85) / 0.15;
              return (
                <React.Fragment key={`bar-${gi}-${si}`}>
                  <rect x={x} y={top} width={barW} height={height} fill={fill} rx={3} />
                  {localProgress > 0.85 && (
                    <text
                      x={x + barW / 2}
                      y={labelY}
                      fontSize={TYPE.axis.size * 0.68}
                      fontFamily={TYPE.value.family}
                      fontWeight={TYPE.value.weight}
                      fill={palette.text}
                      textAnchor="middle"
                      opacity={labelOpacity}
                    >
                      {fmt(unit, v, decimals)}
                    </text>
                  )}
                  {localProgress > 0.85 && subLabel && (
                    <text
                      x={x + barW / 2}
                      y={v >= 0 ? labelY - TYPE.axis.size * 0.68 * 0.95 : labelY + TYPE.axis.size * 0.68 * 0.95}
                      fontSize={TYPE.axis.size * 0.5}
                      fontFamily={TYPE.value.family}
                      fontWeight={TYPE.value.weight}
                      fill={palette.dim}
                      textAnchor="middle"
                      opacity={labelOpacity}
                    >
                      {subLabel}
                    </text>
                  )}
                </React.Fragment>
              );
            })}
          </g>
        );
      })}

      {/* Regime brackets: colored average-value callout + underline spanning
          a contiguous run of groups. Sits in the header gap between the
          subtitle/legend row and PLOT.top -- a fixed layout position, not a
          data-space one, so it doesn't drift if the y-domain rescales.
          Fades in once its own last bar finishes growing, so it reads as
          "this era just finished drawing" rather than being there from
          frame 0 ahead of the bars it's summarizing. */}
      {regimes?.map((r, ri) => {
        const inset = slotW * 0.06;
        const x1 = PLOT.left + r.i0 * slotW + inset;
        const x2 = PLOT.left + (r.i1 + 1) * slotW - inset;
        // Trigger is r.i1 (the last bar *starting* to grow), not r.i1 + 1
        // (fully grown) -- revealProgress caps exactly at n once the reveal
        // finishes, and for a regime whose i1 is the last group (n - 1),
        // n === r.i1 + 1 exactly, which left this permanently at opacity 0
        // for the entire hold (found by rendering the final frame: the
        // second bracket never appeared). Triggering off r.i1 finishes
        // fading in well before that cap is reached.
        const opacity = Math.max(0, Math.min(1, (revealProgress - r.i1) / 0.3));
        if (opacity <= 0) return null;
        const LABEL_Y = 560;
        const BAR_Y = 592;
        return (
          <g key={`regime-${ri}`} opacity={opacity}>
            <line x1={x1} y1={BAR_Y} x2={x2} y2={BAR_Y} stroke={r.color} strokeWidth={STROKE.tick} strokeLinecap="round" />
            <text
              x={(x1 + x2) / 2}
              y={LABEL_Y}
              fontSize={TYPE.subtitle.size}
              fontFamily={TYPE.value.family}
              fontWeight={TYPE.value.weight}
              fill={r.color}
              textAnchor="middle"
            >
              {r.label}
            </text>
          </g>
        );
      })}
    </>
  );
};
