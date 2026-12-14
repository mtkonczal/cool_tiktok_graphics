import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { BarBody } from "../bodies/BarBody";
import { ease } from "../engine/scales";
import { Unit } from "../engine/format";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A literal-value sibling of BarVideo: same vertical group-by-group reveal
// and single-series sign-colored bar look (BarBody, unchanged), but for a
// handful of named one-off values that don't belong in the FRED-backed
// series registry (data/series.json) at all -- e.g. a shift-share
// decomposition's "Between effect"/"Within effect" contributions, computed
// externally and pasted in once, not fetched or re-derived on every render.
// No spec file, no make.sh, no registry lookup -- rendered directly via
// `npx remotion render`, same bespoke-one-off convention as TitleCard/
// RipCardReveal/ListReveal (CLAUDE.md's Title cards section). Reach for
// BarVideo instead whenever the values DO come from data/series.json --
// this exists only for the case where they structurally can't.
export type StatBarGroup = {
  label: string; // x-axis tick under the bar, e.g. "Between effect"
  value: number;
  /** Optional second line under the bar's own value label, e.g. a raw job
   * count alongside a percentage-point figure -- "(+619k jobs)" under
   * "+102.4pp". Omit for a plain single-line value label. */
  subLabel?: string;
};

export type StatBarSpec = {
  id: string;
  type: "stat-bar";
  chrome: { title: string; subtitle?: string; subtitle2?: string };
  palette?: "petrol" | "paper";
  theme?: string;
  unit: Unit;
  decimals: number;
  groups: StatBarGroup[];
  revealSeconds: number;
  holdSeconds: number;
};

export function statBarSpecDurationSeconds(spec: StatBarSpec): number {
  return spec.revealSeconds + spec.holdSeconds;
}

export const calculateStatBarMetadata: CalculateMetadataFunction<StatBarSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * statBarSpecDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

export const StatBarVideo: React.FC<StatBarSpec> = (spec) => {
  const frame = useCurrentFrame();
  const theme = resolveTheme(spec.theme);
  const palette: Palette = spec.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;

  const n = spec.groups.length;
  const t = frame / FPS;
  const revealFrac = Math.min(Math.max(t / spec.revealSeconds, 0), 1);
  // Same per-group easing as BarVideo -- eases each group's own grow-in
  // boundary crossing, not just the overall sweep.
  const raw = revealFrac * n;
  const wholeGroups = Math.floor(raw);
  const localT = raw - wholeGroups;
  const revealProgress = Math.min(wholeGroups + ease(localT), n);

  const groups = spec.groups.map((g) => ({ label: g.label, values: [g.value] }));
  const subLabels = spec.groups.map((g) => g.subLabel);

  const topOffset = spec.chrome.subtitle ? 0 : 90;

  return (
    <ChartChrome
      title={spec.chrome.title}
      subtitle={spec.chrome.subtitle}
      subtitle2={spec.chrome.subtitle2}
      palette={palette}
      type={theme.type}
    >
      <BarBody
        groups={groups}
        seriesLabels={["value"]}
        seriesColors={[palette.series]}
        unit={spec.unit}
        decimals={spec.decimals}
        revealProgress={revealProgress}
        palette={palette}
        type={theme.type}
        negativeColor={palette.accent}
        subLabels={subLabels}
        topOffset={topOffset}
      />
    </ChartChrome>
  );
};
