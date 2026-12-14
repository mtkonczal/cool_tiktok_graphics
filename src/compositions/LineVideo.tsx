import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { LineBody, LineSeries } from "../bodies/LineBody";
import { alignToGrid, ease } from "../engine/scales";
import { Shot, resolveShot, shotsDurationSeconds } from "../engine/shots";
import { Waypoint, WaypointToken, belowDotOverride, makeWaypoints, resolveIndex } from "../engine/waypoints";
import { AnnotationSpec, resolveAnnotations } from "../engine/annotations";
import { seriesData } from "../data/registry";
import { seriesMeta } from "../data/seriesMeta";
import { FRAME, Palette, STROKE } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A single line-video definition -- everything that varies between "line
// graph of the quits rate, 2019 to now" and "prime-age employment rate,
// zoom out at the end" lives here, not in a new .tsx file. See PLAN.md
// Section 2c. The shot sequence itself (draw/hold/zoom/pan/fade, relative
// windows, multi-stage sequences) is engine/shots.ts as of Phase 3; the
// annotation grammar (hline/vline/band/point/free, recession bands) is
// engine/annotations.ts as of Phase 4. This file is the line-chart-specific
// glue on top -- waypoints, and how a spec's fields turn into LineBody props.
export type LineSpec = {
  id: string;
  /** 1 entry = single-line mode (waypoints). 2+ entries = static-label mode
   * (each line gets a label near its midpoint, no waypoints). Annotations
   * work in either mode. `label` (multi-series only) overrides the
   * registry's own title for just this line's on-chart label -- e.g. a
   * short "Average"/"Median" instead of the registry's fuller "Average
   * weeks unemployed" (which stays as the more complete standalone title
   * for anything else that reads the registry, like a single-series
   * chrome fallback) -- same {ref, label} shape CategoryBarSeriesSpec
   * already uses, not a new pattern. */
  series: { ref: string; label?: string }[];
  chrome?: { title?: string; subtitle?: string };
  palette?: "petrol" | "paper";
  /** Which src/themes/*.ts design to render with -- palette, type scale,
   * and mark style all come from this. Defaults to "konczal_webpage" (see
   * src/themes/index.ts's resolveTheme) when omitted, so every spec
   * written before themes existed renders exactly as it did before. */
  theme?: string;
  /** The full extent used to resolve waypoint/avg tokens ("min"/"max"/
   * "latest") -- independent of what's actually on screen at any given
   * moment, which each shot's own `window` controls. Also doubles as the
   * first shot's window when that shot doesn't declare its own (the
   * common case: a spec with no zoom/pan just has one window throughout). */
  window: [string, string];
  /** Single-line mode only. Resolver keywords ("min"/"max"/"latest") or
   * literal "YYYY-MM-DD" dates -- see engine/waypoints.ts. */
  waypoints?: WaypointToken[];
  waypointAnchor?: "max" | "point";
  /** The one waypoint (by token) that should render below its dot instead
   * of above -- see belowDotOverride in engine/waypoints.ts. */
  waypointBelowDot?: WaypointToken;
  /** Waypoints (by token) whose label drops the date line entirely --
   * value only. Everything not listed keeps its date (unchanged default
   * behavior). See Waypoint.dateStyle in engine/waypoints.ts. */
  waypointHideDate?: WaypointToken[];
  /** Waypoints (by token) whose label anchors beside its own dot (at the
   * point's own height) instead of the usual headroom-based position above
   * it -- a tight trailing readout next to the line, e.g. for "the last
   * three months" sitting close together near the current end of a line.
   * Combines with `waypointHideDate`: still-has-a-date + beside-dot reads
   * as value-then-date on one line (See Waypoint.dateStyle: "inline");
   * hidden-date + beside-dot is value alone, still beside the dot ("none").
   * Not in this list keeps the original above-the-dot position, unaffected
   * by `waypointHideDate` either way (still just loses its date line if
   * hidden -- see Waypoint.dateStyle: "none" without besideDot). */
  waypointBesideDot?: WaypointToken[];
  /** Overrides the registry's storage decimals for on-screen labels (e.g.
   * unrate is stored at 4 decimals for vintage precision but shown at 1). */
  displayDecimals?: number;
  /** A waypoint that fades from full opacity to 0 across the named shot
   * (default "zoom"), ceding the frame to the wider view -- e.g. a "cycle
   * low" waypoint that's redundant once decades of history are visible. */
  waypointFade?: { token: WaypointToken; duringShot?: string };
  /** "Text on the thing" -- hline/vline/band/point/free, plus the built-in
   * "recessions" shorthand. See engine/annotations.ts. Resolved against
   * `window` (the same full extent waypoints resolve against), not
   * whatever's currently on screen. */
  annotations?: AnnotationSpec[];
  /** Multi-series label placement -- see LineBody's own prop comment.
   * Ignored in single-series mode. Defaults to "midpoint" (unchanged from
   * before this field existed). */
  seriesLabelMode?: "midpoint" | "endValue";
  /** "endValue" mode only -- see LineBody's own prop comment. Defaults true. */
  endValueShowName?: boolean;
  /** "endValue" mode only: the shot (by name, see engine/shots.ts) whose
   * progress fades the end labels in. Defaults to the last shot (unchanged
   * behavior). Set to an earlier hold (e.g. "hold") to name the lines
   * before a zoom, so they stay labeled through it. */
  endValueFromShot?: string;
  /** "endValue" mode with 3+ series only: stack the end labels as one
   * right-aligned block, ordered by value -- the 2-series above/below
   * alternation collides once several lines end close together. "above"
   * (default) / "below" sit just past the highest / lowest endpoint; "top" /
   * "bottom" pin the block to the plot's own top / bottom edge instead. Pick
   * whichever is emptier; tuned by eye per spec, like waypointBelowDot. */
  endValueStack?: "above" | "below" | "top" | "bottom";
  /** Thin the line(s) across a shot (default "zoom"), easing from the
   * standard STROKE widths to `series` (knockout scales with it). For
   * multi-decade zoom-outs of dense daily data, where the full width reads
   * as a solid band. Omit to keep the fixed width (unchanged default). */
  zoomStroke?: { series: number; duringShot?: string };
  shots: Shot[];
};

export function lineSpecDurationSeconds(spec: LineSpec): number {
  return shotsDurationSeconds(spec.shots);
}

export const calculateLineMetadata: CalculateMetadataFunction<LineSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * lineSpecDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

export const LineVideo: React.FC<LineSpec> = (spec) => {
  const frame = useCurrentFrame();
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  const refs = spec.series.map((s) => s.ref);
  const rawByRef = refs.map((ref) => seriesData(ref));
  // Every series must share the primary series' array-index -> date mapping
  // before it can be plotted alongside it (see alignToGrid); the primary
  // series is already its own reference grid.
  const dataByRef = rawByRef.map((data, i) => (i === 0 ? data : alignToGrid(rawByRef[0], data)));
  const metaByRef = refs.map((ref) => seriesMeta(ref));
  const primaryData = dataByRef[0];
  const primaryMeta = metaByRef[0];

  // The first shot inherits spec.window when it doesn't declare its own --
  // keeps a no-zoom spec from having to repeat the same window twice.
  const shots = spec.shots.map((s, i) =>
    i === 0 && (s.kind === "draw" || s.kind === "hold") && !s.window ? { ...s, window: spec.window } : s
  );
  const state = resolveShot(shots, frame, FPS, dataByRef);
  // Progress through just the LAST shot in the sequence (typically a
  // trailing "hold") -- 0 for every frame before it starts, so an
  // "endValue" label gated on this stays hidden for the entire draw/zoom
  // and only appears once the reveal has actually finished, instead of
  // fading in partway through like a "midpoint" label does.
  const shotProgressNames = Object.keys(state.shotProgress);
  const finalShotProgress = state.shotProgress[shotProgressNames[shotProgressNames.length - 1]] ?? 1;

  const outerWinStart = resolveIndex(primaryData, spec.window[0]);
  const outerWinEnd = resolveIndex(primaryData, spec.window[1]);

  let waypoints: Waypoint[] = [];

  if (spec.series.length === 1) {
    const decimals = spec.displayDecimals ?? primaryMeta.decimals;
    const anchor = spec.waypointAnchor ?? "max";
    if (spec.waypoints && spec.waypoints.length) {
      const idxs = spec.waypoints.map((token) =>
        resolveIndex(primaryData, token, { i0: outerWinStart, i1: outerWinEnd })
      );
      waypoints = makeWaypoints(primaryData, idxs, state.calloutBase, primaryMeta.units, decimals, anchor);

      if (spec.waypointHideDate || spec.waypointBesideDot) {
        const hideDateSet = new Set(spec.waypointHideDate ?? []);
        const besideDotSet = new Set(spec.waypointBesideDot ?? []);
        waypoints = waypoints.map((wp, i) => {
          const token = spec.waypoints![i];
          const showDate = !hideDateSet.has(token);
          const besideDot = besideDotSet.has(token);
          const dateStyle = besideDot ? (showDate ? "inline" : "none") : showDate ? "stacked" : "none";
          return { ...wp, dateStyle, besideDot };
        });
      }

      if (spec.waypointFade) {
        const fadeIdx = resolveIndex(primaryData, spec.waypointFade.token, { i0: outerWinStart, i1: outerWinEnd });
        const progress = ease(state.shotProgress[spec.waypointFade.duringShot ?? "zoom"] ?? 0);
        waypoints = waypoints.map((wp) => (wp.idx === fadeIdx ? { ...wp, opacity: 1 - progress } : wp));
      }
      if (spec.waypointBelowDot) {
        const belowIdx = resolveIndex(primaryData, spec.waypointBelowDot, { i0: outerWinStart, i1: outerWinEnd });
        waypoints = waypoints.map((wp) =>
          wp.idx === belowIdx ? belowDotOverride(wp, state.yDomain[0], state.calloutBase.pad) : wp
        );
      }
    }
  }

  // 2 lines alternate series/accent (unchanged); a 3rd line takes the
  // palette's seriesAlt instead of repeating the first line's color.
  const multiColors = spec.series.length > 2 ? [palette.series, palette.accent, palette.seriesAlt] : [palette.series, palette.accent];
  const lineSeries: LineSeries[] = spec.series.map((s, i) => ({
    data: dataByRef[i],
    label: spec.series.length > 1 ? s.label ?? metaByRef[i].title : undefined,
    color: spec.series.length > 1 ? multiColors[i % multiColors.length] : undefined,
  }));

  // Only load+align the recessions series when a spec actually asks for it
  // -- most videos never touch it.
  const needsRecessions = (spec.annotations ?? []).includes("recessions");
  const recessionsAligned = needsRecessions ? alignToGrid(primaryData, seriesData("recessions")) : undefined;
  const annotations = resolveAnnotations(
    spec.annotations ?? [],
    primaryData,
    { i0: outerWinStart, i1: outerWinEnd },
    state.xDomain,
    state.shotProgress,
    recessionsAligned,
    dataByRef,
    lineSeries.map((l) => l.color)
  );

  let lineStroke: { series: number; knockout: number } | undefined;
  if (spec.zoomStroke) {
    const p = ease(state.shotProgress[spec.zoomStroke.duringShot ?? "zoom"] ?? 0);
    const series = STROKE.series + (spec.zoomStroke.series - STROKE.series) * p;
    lineStroke = { series, knockout: series * (STROKE.knockout / STROKE.series) };
  }

  const title = spec.chrome?.title ?? (spec.series.length === 1 ? primaryMeta.title : undefined);
  const subtitle = spec.chrome?.subtitle ?? (spec.series.length === 1 ? primaryMeta.subtitle : undefined);
  const titleLines = (title ?? spec.id).split("\n").length;
  // No subtitle leaves a bare title with nothing under it until the tick
  // row (LineVideo has no legend to fill that gap either way) -- pull the
  // tick row up to close most of it. A wrapped 2-line title (ChartChrome's
  // "\n" support) needs the opposite adjustment -- push the tick row back
  // down by the extra line's own height, since it now occupies the space
  // this 90px pull-up assumed was empty. Net effect for a wrapped title
  // with no subtitle (labor-share.json's case): the two roughly cancel out,
  // landing close to the original unadjusted row position.
  const topOffset =
    (subtitle ? 0 : 90) - (titleLines - 1) * theme.type.title.size * (theme.type.title.lineHeight ?? 1.2);

  return (
    <ChartChrome title={title ?? spec.id} subtitle={subtitle} palette={palette} type={theme.type}>
      <LineBody
        series={lineSeries}
        xDomain={state.xDomain}
        yDomain={state.yDomain}
        i0={state.i0}
        tipExact={state.tipExact}
        unit={primaryMeta.units}
        zoomFactor={state.zoomFactor}
        palette={palette}
        type={theme.type}
        latestSolid={theme.marks.latestSolid}
        waypoints={waypoints}
        annotations={annotations}
        topOffset={topOffset}
        seriesLabelMode={spec.seriesLabelMode}
        endValueDecimals={spec.displayDecimals ?? primaryMeta.decimals}
        endValueShowName={spec.endValueShowName}
        endValueStack={spec.endValueStack}
        lineStroke={lineStroke}
        endValueRevealProgress={
          spec.endValueFromShot ? state.shotProgress[spec.endValueFromShot] ?? 0 : finalShotProgress
        }
      />
    </ChartChrome>
  );
};
