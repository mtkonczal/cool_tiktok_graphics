import React from "react";
import { chooseYStep, ease } from "../engine/scales";
import { MARK, PETROL, Palette, PLOT, STROKE, TYPE as DEFAULT_TYPE } from "../theme";
import { ThemeType } from "../themes/types";

export type YieldCurveLine = {
  /** One yield per maturity, same order as maturityLabels. */
  values: number[];
  label: string;
  color: string;
  /** 0-1 draw-in progress, left (shortest maturity) to right. */
  progress: number;
  opacity: number;
  /** Print each point's yield above its dot (the latest curve only). */
  showValues: boolean;
};

// Plot geometry for a maturity axis. Same PLOT left/right as LineBody so the
// y-axis labels line up across a sequence, but the top is pushed down to
// make room for a stacked legend under the subtitle, and the bottom pulled
// up for the maturity labels -- a non-time x-axis sits BELOW the plot
// (CLAUDE.md Section 8's "at the bottom" exception).
const TOP = 720;
const BOTTOM = 1330;
const X_INSET = 70;
const LEGEND_Y0 = 486;
const LEGEND_DY = 60;

export const YieldCurveBody: React.FC<{
  maturityLabels: string[];
  lines: YieldCurveLine[];
  palette?: Palette;
  type?: ThemeType;
}> = ({ maturityLabels, lines, palette = PETROL, type = DEFAULT_TYPE }) => {
  const TYPE = type;
  const n = maturityLabels.length;
  // Evenly spaced (categorical) maturities, the way most market yield-curve
  // graphics draw 2/5/10/30. A proportional-to-years axis would crush 2/5/10
  // into the left third and leave 10->30 as one long flat segment.
  const xAt = (i: number) => PLOT.left + X_INSET + (i / (n - 1)) * (PLOT.right - PLOT.left - 2 * X_INSET);

  // y-domain spans every curve (all are shown by the end), padded, fixed for
  // the whole video so earlier curves never rescale when a new one arrives.
  const all = lines.flatMap((l) => l.values);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.18;
  const yDomain: [number, number] = [lo - pad, hi + pad];
  const yAt = (v: number) => BOTTOM - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (BOTTOM - TOP);

  const yStep = chooseYStep(yDomain, 5);
  const yTicks: number[] = [];
  for (let v = Math.ceil(yDomain[0] / yStep) * yStep; v <= yDomain[1] + 1e-9; v += yStep) yTicks.push(+v.toFixed(6));

  const renderLine = (l: YieldCurveLine, key: number) => {
    if (l.progress <= 0) return null;
    const pos = ease(l.progress) * (n - 1);
    const whole = Math.floor(pos);
    const pts: [number, number][] = [];
    for (let i = 0; i <= Math.min(whole, n - 1); i++) pts.push([xAt(i), yAt(l.values[i])]);
    if (whole < n - 1) {
      const f = pos - whole;
      pts.push([
        xAt(whole) + f * (xAt(whole + 1) - xAt(whole)),
        yAt(l.values[whole] + f * (l.values[whole + 1] - l.values[whole])),
      ]);
    }
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
    return (
      <g key={key} opacity={l.opacity}>
        <path d={d} fill="none" stroke={palette.bg} strokeWidth={STROKE.knockout} strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} fill="none" stroke={l.color} strokeWidth={STROKE.series} strokeLinecap="round" strokeLinejoin="round" />
        {l.values.map((v, i) =>
          i <= pos + 1e-9 ? (
            <React.Fragment key={i}>
              <circle cx={xAt(i)} cy={yAt(v)} r={MARK.waypoint + 2} fill={l.color} />
              <circle cx={xAt(i)} cy={yAt(v)} r={MARK.waypointCore} fill={palette.bg} />
            </React.Fragment>
          ) : null
        )}
      </g>
    );
  };

  const renderValues = (l: YieldCurveLine, key: number) => {
    if (!l.showValues || l.progress <= 0) return null;
    const pos = ease(l.progress) * (n - 1);
    return (
      <g key={`v-${key}`}>
        {l.values.map((v, i) => {
          const op = Math.min(Math.max((pos - i) / 0.35 + 1, 0), 1) * (pos >= i - 1e-9 ? 1 : 0);
          const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle";
          const x = i === 0 ? xAt(i) - 24 : i === n - 1 ? xAt(i) + 24 : xAt(i);
          return (
            <text
              key={i}
              x={x}
              y={yAt(v) - 38}
              textAnchor={anchor}
              fontFamily={TYPE.value.family}
              fontSize={TYPE.value.size}
              fontWeight={TYPE.value.weight}
              fill={l.color}
              opacity={op}
              paintOrder="stroke"
              stroke={palette.bg}
              strokeWidth={8}
              strokeLinejoin="round"
            >
              {`${v.toFixed(2)}%`}
            </text>
          );
        })}
      </g>
    );
  };

  return (
    <>
      {/* legend: one row per curve, fading in as that curve starts */}
      {lines.map((l, i) => {
        const y = LEGEND_Y0 + i * LEGEND_DY;
        const op = Math.min(l.progress / 0.15, 1) * l.opacity;
        return (
          <g key={`lg-${i}`} opacity={op}>
            <line x1={PLOT.left - 62} y1={y - 12} x2={PLOT.left - 10} y2={y - 12} stroke={l.color} strokeWidth={STROKE.series} strokeLinecap="round" />
            <text x={PLOT.left + 8} y={y} fontFamily={TYPE.subtitle.family} fontSize={TYPE.subtitle.size + 4} fontWeight={700} fill={l.color}>
              {l.label}
            </text>
          </g>
        );
      })}

      {yTicks.map((v) => (
        <React.Fragment key={`y-${v}`}>
          <line x1={PLOT.left} y1={yAt(v)} x2={PLOT.right} y2={yAt(v)} stroke={palette.grid} strokeWidth={STROKE.grid} />
          <text
            x={PLOT.left - 22}
            y={yAt(v) + 14}
            fontSize={TYPE.axis.size}
            fontFamily={TYPE.axis.family}
            fontWeight={TYPE.axis.weight}
            fill={palette.dim}
            textAnchor="end"
          >
            {v.toFixed(yStep < 1 ? 1 : 0)}
          </text>
        </React.Fragment>
      ))}

      {/* maturity axis, below the plot */}
      <line x1={PLOT.left} y1={BOTTOM + 30} x2={PLOT.right} y2={BOTTOM + 30} stroke={palette.grid} strokeWidth={STROKE.grid} />
      {maturityLabels.map((lab, i) => (
        <React.Fragment key={`m-${i}`}>
          <line x1={xAt(i)} y1={BOTTOM + 30} x2={xAt(i)} y2={BOTTOM + 50} stroke={palette.grid} strokeWidth={STROKE.tick} />
          <text
            x={xAt(i)}
            y={BOTTOM + 100}
            textAnchor="middle"
            fontSize={TYPE.axis.size}
            fontFamily={TYPE.axis.family}
            fontWeight={TYPE.axis.weight}
            fill={palette.dim}
          >
            {lab}
          </text>
        </React.Fragment>
      ))}

      {lines.map(renderLine)}
      {lines.map(renderValues)}
    </>
  );
};
