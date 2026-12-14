import React from "react";
import { py } from "../engine/scales";
import { PETROL, Palette, PLOT, ROW, STROKE, TYPE as DEFAULT_TYPE } from "../theme";
import { ThemeType } from "../themes/types";

// Vertical quarterly bars that split into their components as the narration
// reaches each one -- GDP total, then consumption vs everything else, then
// investment, then net exports vs government. A new body rather than a mode of
// BarBody (CLAUDE.md Section 11): BarBody's `stacked` flag draws one fixed
// segmentation revealed left to right, while this one re-segments the SAME bars
// over time and labels the latest quarter directly in a right-hand column.
//
// Geometry shares the line family's PLOT box and the axis-above-plot
// convention (quarters are time). Segments are BEA's ADDITIVE contributions to
// growth in percentage points, drawn as a diverging stack (positives up from
// zero, negatives down), so the visible pieces sum to the GDP total, which is
// also marked on every bar with a white tick once the bars split.

export type StackCol = {
  /** Two-line x tick: ["Q3", "’26"]. */
  tick: [string, string];
  /** Headline total (GDP growth), drawn as the bar in stage 0 and as a tick after. */
  total: number;
  /** Component values by key; a segment's value is the sum of its `members`. */
  vals: Record<string, number>;
};

export type StackSeg = {
  key: string;
  members: string[];
  color: string;
  /** Right-column label for the latest quarter, e.g. "Consumption". */
  name: string;
  /** Optional dim sub-line under the value, e.g. "incl. inventories". */
  sub?: string;
};

export type StackStage = { segs: StackSeg[] };

type Rect = { y0: number; y1: number }; // value space, y0 <= y1 after sorting

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smooth = (x: number) => {
  const t = clamp01(x);
  return 3 * t * t - 2 * t * t * t;
};

// Typographic minus, round-half-away-from-zero (BEA's own rounding convention;
// JS toFixed(1) on 0.85 would give 0.8 because of binary representation).
export function signed1(v: number): string {
  const r = Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10;
  if (r === 0) return "0.0";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}`;
}
export function plain1(v: number): string {
  const r = Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10;
  return `${r < 0 ? "−" : ""}${Math.abs(r).toFixed(1)}`;
}

function stackRects(col: StackCol, stage: StackStage): Map<string, Rect> {
  let pos = 0;
  let neg = 0;
  const out = new Map<string, Rect>();
  for (const s of stage.segs) {
    const v = s.members.reduce((a, k) => a + (col.vals[k] ?? 0), 0);
    if (v >= 0) {
      out.set(s.key, { y0: pos, y1: pos + v });
      pos += v;
    } else {
      out.set(s.key, { y0: neg + v, y1: neg });
      neg += v;
    }
  }
  return out;
}

export const StackedBarBody: React.FC<{
  cols: StackCol[];
  stages: StackStage[];
  /** Float in [0, stages.length - 1]: 1.4 = 40% of the way from stage 1 to 2 (eased here). */
  stageIndex: number;
  /** Bars revealed, in [0, cols.length] (integer part = fully shown, fraction = growing one, already eased by caller). */
  revealProgress: number;
  /** Key under the plot header, e.g. "GDP growth 3.4%": drawn once the bars split. */
  totalKey: string;
  /** Number card in the label column while only the total shows: the latest quarter's annualized rate, then (at its own opacity) a second, differently-windowed figure such as year over year. Hands off to the component labels at the first split. */
  card?: { big: string; label: string; big2?: string; label2?: string; opacity2: number };
  palette?: Palette;
  type?: ThemeType;
}> = ({ cols, stages, stageIndex, revealProgress, totalKey, card, palette = PETROL, type = DEFAULT_TYPE }) => {
  const TYPE = type;
  const n = cols.length;

  // Bars on the left, a label column on the right. 5 bars at ~78px pitch.
  // 7+ bars (the 8-quarter version): the bar area widens to 582 and the bars,
  // ticks and per-bar value labels shrink to fit the ~54px pitch; the label
  // column keeps room for "Everything else" (~292px at 40px) inside TEXTSAFE.
  const wide = n >= 7;
  const BARS_RIGHT = wide ? 582 : 548;
  const slotW = (BARS_RIGHT - PLOT.left) / n;
  const barW = Math.min(56, Math.floor(slotW * 0.74));
  const LABEL_X = BARS_RIGHT + 24;
  const TICK = wide ? 36 : TYPE.axis.size; // 8 bars: 36px so "Q4Q1Q2" don't touch at a 54px pitch
  const CARD_BIG = wide ? 108 : 124;

  // y-domain from the finest stage (every stack the chart will ever draw) and
  // the totals, rounded out to a step of 2.
  const finest = stages[stages.length - 1];
  let lo = 0;
  let hi = 0;
  for (const c of cols) {
    for (const r of stackRects(c, finest).values()) {
      lo = Math.min(lo, r.y0);
      hi = Math.max(hi, r.y1);
    }
    lo = Math.min(lo, c.total);
    hi = Math.max(hi, c.total);
  }
  const STEP = 2;
  const yDomain: [number, number] = [Math.floor(lo / STEP) * STEP, Math.ceil(hi / STEP) * STEP];
  const yTicks: number[] = [];
  for (let v = yDomain[0]; v <= yDomain[1] + 1e-9; v += STEP) yTicks.push(v);
  const zeroY = py(0, yDomain);

  // Stage blend: s0 -> s1 with eased p.
  const sIdx = Math.min(Math.max(stageIndex, 0), stages.length - 1);
  const s0 = Math.min(Math.floor(sIdx), stages.length - 1);
  const s1 = Math.min(s0 + 1, stages.length - 1);
  const p = s0 === s1 ? 1 : smooth(sIdx - s0);

  const xaxisRule = ROW.xaxisRule;
  const xaxisLabel = ROW.xaxisLabel;
  const stageOneVis = smooth(Math.min(sIdx, 1)); // 0 while only the total shows, 1 once it has split

  // Per-column segment drawing with morph between stage s0 and s1.
  type Drawn = { key: string; color: string; y0: number; y1: number; op: number };
  const drawCol = (ci: number): Drawn[] => {
    const a = stackRects(cols[ci], stages[s0]);
    const b = stackRects(cols[ci], stages[s1]);
    const out: Drawn[] = [];
    const colors = new Map<string, string>();
    [...stages[s0].segs, ...stages[s1].segs].forEach((s) => colors.set(s.key, s.color));
    const keys = new Set<string>([...a.keys(), ...b.keys()]);
    keys.forEach((k) => {
      const ra = a.get(k);
      const rb = b.get(k);
      if (ra && rb) {
        out.push({ key: k, color: colors.get(k)!, y0: ra.y0 + (rb.y0 - ra.y0) * p, y1: ra.y1 + (rb.y1 - ra.y1) * p, op: 1 });
      } else if (ra) {
        out.push({ key: k, color: colors.get(k)!, ...ra, op: 1 - p });
      } else if (rb) {
        out.push({ key: k, color: colors.get(k)!, ...rb, op: p });
      }
    });
    return out;
  };

  const latest = n - 1;
  // Right-column labels for the latest quarter: one per segment in the blended stages.
  type Lab = { key: string; name: string; sub?: string; value: number; y: number; color: string; op: number };
  const labs: Lab[] = [];
  const addLabs = (stageIdx: number, weight: number) => {
    if (weight <= 0) return;
    const rects = stackRects(cols[latest], stages[stageIdx]);
    for (const s of stages[stageIdx].segs) {
      const r = rects.get(s.key)!;
      const v = s.members.reduce((acc, k) => acc + (cols[latest].vals[k] ?? 0), 0);
      const ex = labs.find((l) => l.key === s.key);
      const y = py((r.y0 + r.y1) / 2, yDomain);
      if (ex) {
        // present in both stages: blend position, hold opacity
        ex.y = ex.y * (1 - weight) + y * weight;
        ex.op = 1;
        ex.value = v;
        if (weight >= 0.5) ex.name = s.name; // e.g. "Everything else" becomes "Trade & govt." once investment is split out
      } else {
        labs.push({ key: s.key, name: s.name, sub: s.sub, value: v, y, color: s.color, op: weight });
      }
    }
  };
  // stage s0 labels fade out as p->1 unless they persist; stage s1 labels fade in.
  if (s0 === s1) {
    addLabs(s0, 1);
  } else {
    addLabs(s0, 1);
    labs.forEach((l) => (l.op = 1 - p));
    const before = new Set(labs.map((l) => l.key));
    addLabs(s1, p);
    labs.forEach((l) => {
      if (before.has(l.key) && stages[s1].segs.some((s) => s.key === l.key)) l.op = 1;
    });
  }
  // Collision push, top to bottom, so two labels never overprint (each is ~100px tall).
  const MIN_GAP = 108;
  const placed = [...labs].sort((x, y) => x.y - y.y);
  for (let i = 1; i < placed.length; i++) {
    if (placed[i].y - placed[i - 1].y < MIN_GAP) placed[i].y = placed[i - 1].y + MIN_GAP;
  }
  const labelsOpacity = clamp01((revealProgress - latest) / 0.9);

  const stage0Labels = 1 - stageOneVis;
  const NAME = TYPE.subtitle.size; // 40px: the type floor
  const VAL = 52;

  return (
    <>
      {/* gridlines + y labels */}
      {yTicks.map((yv) => {
        const y = py(yv, yDomain);
        return (
          <React.Fragment key={`g-${yv}`}>
            <line x1={PLOT.left} y1={y} x2={BARS_RIGHT} y2={y} stroke={palette.grid} strokeWidth={STROKE.grid} />
            <text
              x={PLOT.left - 22}
              y={y + 14}
              fontSize={TYPE.axis.size}
              fontFamily={TYPE.axis.family}
              fontWeight={TYPE.axis.weight}
              fill={palette.dim}
              textAnchor="end"
            >
              {yv < 0 ? `−${Math.abs(yv)}` : yv}
              {yv === yDomain[1] && (
                <tspan fontSize={stageOneVis < 0.5 ? TICK : 30} fontWeight={700}>
                  {stageOneVis < 0.5 ? "%" : "pp"}
                </tspan>
              )}
            </text>
          </React.Fragment>
        );
      })}
      <line x1={PLOT.left} y1={zeroY} x2={BARS_RIGHT} y2={zeroY} stroke={palette.text} strokeWidth={5} />

      {/* x ticks above the plot: quarter over year */}
      <line x1={PLOT.left} y1={xaxisRule} x2={BARS_RIGHT} y2={xaxisRule} stroke={palette.grid} strokeWidth={STROKE.grid} />
      {cols.map((c, i) => {
        const cx = PLOT.left + (i + 0.5) * slotW;
        return (
          <React.Fragment key={`x-${i}`}>
            <line x1={cx} y1={xaxisRule} x2={cx} y2={xaxisRule + ROW.xaxisTick} stroke={palette.grid} strokeWidth={STROKE.tick} />
            <text x={cx} y={xaxisLabel - ROW.xaxisLabelLineHeight} fontSize={TICK} fontFamily={TYPE.axis.family} fontWeight={TYPE.axis.weight} fill={palette.dim} textAnchor="middle">
              {c.tick[0]}
            </text>
            {/* 8 bars: the year shows once per year (first bar and each Q1) so neighbours never touch */}
            {(!wide || i === 0 || c.tick[0] === "Q1") && (
              <text x={cx} y={xaxisLabel} fontSize={wide ? 32 : TICK} fontFamily={TYPE.axis.family} fontWeight={TYPE.axis.weight} fill={palette.dim} textAnchor="middle">
                {c.tick[1]}
              </text>
            )}
          </React.Fragment>
        );
      })}

      {/* header strip between the axis rule and the plot: year-over-year chip, then the total key */}
      {card && stage0Labels > 0 && (
        <g opacity={stage0Labels * labelsOpacity}>
          <text x={LABEL_X} y={py(card.big2 ? 6.2 : 4.4, yDomain)} fontFamily={TYPE.value.family} fontWeight={800} fontSize={CARD_BIG} fill={palette.accent} stroke={palette.bg} strokeWidth={8} strokeLinejoin="round" paintOrder="stroke">
            {card.big}
          </text>
          <text x={LABEL_X} y={py(card.big2 ? 6.2 : 4.4, yDomain) + 52} fontFamily={TYPE.value.family} fontWeight={700} fontSize={TYPE.subtitle.size} fill={palette.dim}>
            {card.label}
          </text>
          {card.big2 && card.opacity2 > 0 && (
            <g opacity={card.opacity2}>
              <text x={LABEL_X} y={py(2.2, yDomain)} fontFamily={TYPE.value.family} fontWeight={800} fontSize={CARD_BIG} fill={palette.seriesAlt} stroke={palette.bg} strokeWidth={8} strokeLinejoin="round" paintOrder="stroke">
                {card.big2}
              </text>
              <text x={LABEL_X} y={py(2.2, yDomain) + 52} fontFamily={TYPE.value.family} fontWeight={700} fontSize={TYPE.subtitle.size} fill={palette.dim}>
                {card.label2}
              </text>
            </g>
          )}
        </g>
      )}
      {stageOneVis > 0 && (
        <g opacity={stageOneVis}>
          <line x1={PLOT.left} y1={596} x2={PLOT.left + 44} y2={596} stroke={palette.text} strokeWidth={6} strokeLinecap="round" />
          <text x={PLOT.left + 60} y={607} fontFamily={TYPE.value.family} fontWeight={700} fontSize={TYPE.subtitle.size} fill={palette.text}>
            {totalKey}
          </text>
        </g>
      )}

      {/* bars */}
      {cols.map((c, ci) => {
        const revealed = ci < Math.floor(revealProgress);
        const animating = ci === Math.floor(revealProgress);
        if (!revealed && !animating) return null;
        const local = revealed ? 1 : revealProgress - ci;
        const lerp = (v: number) => zeroY + (py(v, yDomain) - zeroY) * local;
        const cx = PLOT.left + (ci + 0.5) * slotW;
        const x = cx - barW / 2;
        const isLatest = ci === latest;
        const tickExt = wide ? 4 : 8;
        const segs = drawCol(ci);
        // Stage 0 draws the total as the bar itself (single "gdp" segment keyed
        // by the stage definition); the totals tick appears once it splits.
        return (
          <g key={`b-${ci}`}>
            {segs.map((s) => {
              const ya = lerp(s.y0);
              const yb = lerp(s.y1);
              return (
                <rect key={s.key} x={x} y={Math.min(ya, yb)} width={barW} height={Math.max(Math.abs(yb - ya), 0)} fill={s.color} opacity={s.op} rx={3} />
              );
            })}
            {stageOneVis > 0 && local >= 1 && (
              <g opacity={stageOneVis}>
                <line x1={x - tickExt} y1={py(c.total, yDomain)} x2={x + barW + tickExt} y2={py(c.total, yDomain)} stroke={palette.bg} strokeWidth={11} strokeLinecap="round" />
                <line x1={x - tickExt} y1={py(c.total, yDomain)} x2={x + barW + tickExt} y2={py(c.total, yDomain)} stroke={palette.text} strokeWidth={6} strokeLinecap="round" />
              </g>
            )}
            {stage0Labels > 0 && local > 0.85 && (
              <text
                x={cx}
                y={c.total >= 0 ? py(c.total, yDomain) - (isLatest ? 20 : 14) : py(c.total, yDomain) + 44}
                fontSize={isLatest ? (wide ? 40 : 54) : wide ? 30 : 38}
                fontFamily={TYPE.value.family}
                fontWeight={800}
                fill={isLatest ? palette.accent : palette.text}
                stroke={palette.bg}
                strokeWidth={6}
                strokeLinejoin="round"
                paintOrder="stroke"
                textAnchor="middle"
                opacity={((local - 0.85) / 0.15) * stage0Labels}
              >
                {plain1(c.total)}
              </text>
            )}
          </g>
        );
      })}

      {/* right-hand column: direct labels for the latest quarter */}
      {placed.map((l) => (
        <g key={`l-${l.key}`} opacity={l.op * labelsOpacity * stageOneVis}>
          <line x1={BARS_RIGHT - (slotW - barW) / 2 + 6} y1={l.y} x2={LABEL_X - 6} y2={l.y} stroke={l.color} strokeWidth={3} />
          <text x={LABEL_X} y={l.y - 4} fontFamily={TYPE.value.family} fontWeight={700} fontSize={NAME} fill={l.color}>
            {l.name}
          </text>
          <text
            x={LABEL_X}
            y={l.y + VAL * 0.86}
            fontFamily={TYPE.value.family}
            fontWeight={800}
            fontSize={VAL}
            fill={palette.text}
            stroke={palette.bg}
            strokeWidth={6}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            {signed1(l.value)}
            {l.sub && (
              <tspan fontSize={NAME} fontWeight={600} fill={palette.dim} dx={10}>
                {l.sub}
              </tspan>
            )}
          </text>
        </g>
      ))}
    </>
  );
};
