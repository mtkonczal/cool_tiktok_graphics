import React from "react";
import { chooseYStep } from "../engine/scales";
import { Unit, fmt, fmtAxis } from "../engine/format";
import { MARK, PETROL, Palette, PLOT, ROW, STROKE, TYPE as DEFAULT_TYPE } from "../theme";
import { ThemeType } from "../themes/types";

export type YearCompareLine = {
  year: number;
  /** 12 slots, Jan..Dec; null = no data that month (a break, never filled). */
  values: (number | null)[];
  color: string;
  /** 0-1 draw-in progress, January to the year's last month with data. */
  progress: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Keeps the Jan/Dec dots (and the knockout stroke around them) off the y-axis
// labels and the frame's right safe edge.
const X_INSET = 40;
// Gap between the lowest line near the comparison month and the label block.
const LABEL_GAP = 40;
// Label fade, in months of draw progress, finishing as the tip reaches the
// comparison month (the final year's line ends exactly there).
const LABEL_FADE_MONTHS = 0.6;

export const YearCompareBody: React.FC<{
  lines: YearCompareLine[];
  /** 0-11: the month every year's value is labeled at. */
  compareMonth: number;
  unit: Unit;
  decimals: number;
  palette?: Palette;
  type?: ThemeType;
  /** Same meaning as LineBody's: pulls the month-tick row up toward a title
   * with no subtitle under it. Only that header row moves; PLOT is shared. */
  topOffset?: number;
}> = ({ lines, compareMonth, unit, decimals, palette = PETROL, type = DEFAULT_TYPE, topOffset = 0 }) => {
  const TYPE = type;
  const xaxisRule = ROW.xaxisRule - topOffset;
  const xaxisLabel = ROW.xaxisLabel - topOffset;
  const xAt = (m: number) => PLOT.left + X_INSET + (m / 11) * (PLOT.right - PLOT.left - 2 * X_INSET);

  // Fixed for the whole video, spanning every year shown, so the first line
  // never rescales when the next one arrives. The extra bottom pad is the
  // room the comparison-month label block sits in, under every line.
  const all = lines.flatMap((l) => l.values.filter((v): v is number => v !== null));
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const yDomain: [number, number] = [lo - span * (0.25 + 0.2 * lines.length), hi + span * 0.15];
  const yAt = (v: number) => PLOT.bottom - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (PLOT.bottom - PLOT.top);

  const yStep = chooseYStep(yDomain, 4);
  const yTicks: number[] = [];
  for (let v = Math.ceil(yDomain[0] / yStep) * yStep; v <= yDomain[1] + 1e-9; v += yStep) yTicks.push(+v.toFixed(6));

  // Month labels on every other month, counted back from the comparison
  // month so it always carries a label -- the same "endpoint is always a
  // tick" rule LineBody's xAxisTicks follows. Every month still gets a tick.
  const labeled = (m: number) => (compareMonth - m) % 2 === 0;

  const lastIdx = (l: YearCompareLine) => {
    let last = -1;
    l.values.forEach((v, m) => {
      if (v !== null) last = m;
    });
    return last;
  };

  // Polyline runs up to fractional month `pos`, split at null months.
  const runsFor = (l: YearCompareLine, pos: number): [number, number][][] => {
    const runs: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (let m = 0; m <= Math.floor(pos) && m < 12; m++) {
      const v = l.values[m];
      if (v === null) {
        if (cur.length) runs.push(cur);
        cur = [];
        continue;
      }
      cur.push([xAt(m), yAt(v)]);
    }
    const whole = Math.floor(pos);
    const f = pos - whole;
    const a = l.values[whole];
    const b = l.values[whole + 1];
    if (f > 0 && a !== null && b !== null && b !== undefined) {
      cur.push([xAt(whole + f), yAt(a + f * (b - a))]);
    }
    if (cur.length) runs.push(cur);
    return runs;
  };

  const drawn = lines.map((l) => {
    const last = lastIdx(l);
    const pos = l.progress * Math.max(last, 0);
    return { l, last, pos, runs: l.progress > 0 && last >= 0 ? runsFor(l, pos) : [] };
  });

  // Comparison-month labels: one block, centered under the comparison
  // month and below every line within a few months of it (so no label sits
  // on a line), one row per year ordered by value -- highest on top, the
  // same order the dots stand in. Rows are fixed from the start so a later
  // year's label never shoves an earlier one; each fades in as its own
  // line's tip arrives at the comparison month.
  const callouts = drawn
    .map(({ l, pos }) => {
      const v = l.values[compareMonth];
      if (v === null) return null;
      const op = l.progress <= 0 ? 0 : Math.min(Math.max((pos - (compareMonth - LABEL_FADE_MONTHS)) / LABEL_FADE_MONTHS, 0), 1);
      return { l, v, op };
    })
    .filter((c): c is { l: YearCompareLine; v: number; op: number } => c !== null)
    .sort((a, b) => b.v - a.v);

  const near = lines.flatMap((l) =>
    l.values.filter((v, m): v is number => v !== null && Math.abs(m - compareMonth) <= 3)
  );
  const rowH = TYPE.value.size * 1.2;
  const firstBaseline = yAt(Math.min(...near)) + LABEL_GAP + TYPE.value.size * 0.8;
  const anchor = compareMonth <= 1 ? "start" : compareMonth >= 10 ? "end" : "middle";
  const labelX = xAt(compareMonth) + (anchor === "start" ? -20 : anchor === "end" ? 20 : 0);
  const calloutEls = callouts.map((c, i) => (
    <text
      key={`c-${c.l.year}`}
      x={labelX}
      y={firstBaseline + i * rowH}
      textAnchor={anchor}
      fontFamily={TYPE.value.family}
      fontSize={TYPE.value.size}
      fontWeight={TYPE.value.weight}
      fill={c.l.color}
      opacity={c.op}
      paintOrder="stroke"
      stroke={palette.bg}
      strokeWidth={8}
      strokeLinejoin="round"
    >
      {`${c.l.year}: ${fmt(unit, c.v, decimals)}`}
    </text>
  ));

  // Dashed connector between the highest and lowest comparison dots -- the
  // gap is the story -- once every line has reached the comparison month.
  const connectorOp = callouts.length === lines.length && callouts.length >= 2 ? Math.min(...callouts.map((c) => c.op)) : 0;

  return (
    <>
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
            {fmtAxis(unit, v)}
          </text>
        </React.Fragment>
      ))}

      {/* month axis, above the plot per this repo's time-axis convention */}
      <line x1={PLOT.left} y1={xaxisRule} x2={PLOT.right} y2={xaxisRule} stroke={palette.grid} strokeWidth={STROKE.grid} />
      {MONTHS.map((lab, m) => (
        <React.Fragment key={`m-${m}`}>
          <line x1={xAt(m)} y1={xaxisRule} x2={xAt(m)} y2={xaxisRule + ROW.xaxisTick} stroke={palette.grid} strokeWidth={STROKE.tick} />
          {labeled(m) && (
            <text
              x={xAt(m)}
              y={xaxisLabel}
              textAnchor="middle"
              fontSize={TYPE.axis.size}
              fontFamily={TYPE.axis.family}
              fontWeight={TYPE.axis.weight}
              fill={m === compareMonth ? palette.text : palette.dim}
            >
              {lab}
            </text>
          )}
        </React.Fragment>
      ))}

      {connectorOp > 0 && (
        <line
          x1={xAt(compareMonth)}
          y1={yAt(callouts[0].v)}
          x2={xAt(compareMonth)}
          y2={yAt(callouts[callouts.length - 1].v)}
          stroke={palette.dim}
          strokeWidth={STROKE.tick}
          strokeDasharray={STROKE.dash}
          opacity={connectorOp}
        />
      )}

      {drawn.map(({ l, last, pos, runs }) => {
        const d = runs
          .map((run) => run.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" "))
          .join(" ");
        const tipM = Math.min(Math.floor(pos), 11);
        const showTip = l.progress > 0 && l.progress < 1 && l.values[tipM] !== null;
        const tip = runs.length ? runs[runs.length - 1][runs[runs.length - 1].length - 1] : null;
        const cmpV = l.values[compareMonth];
        const showCmpDot = cmpV !== null && pos >= compareMonth - 1e-9 && l.progress > 0;
        return (
          <g key={`l-${l.year}`}>
            {d && (
              <>
                <path d={d} fill="none" stroke={palette.bg} strokeWidth={STROKE.knockout} strokeLinecap="round" strokeLinejoin="round" />
                <path d={d} fill="none" stroke={l.color} strokeWidth={STROKE.series} strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            {showTip && tip && last >= 0 && <circle cx={tip[0]} cy={tip[1]} r={MARK.waypoint} fill={l.color} />}
            {showCmpDot && (
              <>
                <circle cx={xAt(compareMonth)} cy={yAt(cmpV as number)} r={MARK.waypoint + 2} fill={l.color} />
                <circle cx={xAt(compareMonth)} cy={yAt(cmpV as number)} r={MARK.waypointCore} fill={palette.bg} />
              </>
            )}
          </g>
        );
      })}

      {calloutEls}
    </>
  );
};
