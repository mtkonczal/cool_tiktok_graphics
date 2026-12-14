import React from "react";
import { PETROL, Palette, PLOT, ROW, STROKE, TYPE as DEFAULT_TYPE } from "../theme";
import { ThemeType } from "../themes/types";

// A line chart whose lines, flags, reference lines and notes each switch on at
// their own time -- built for the GDP talk, where one chart comes back later
// with a second line added (PCE alone, then PCE against wages), and for a
// quarterly series (housing) that LineBody's monthly index math doesn't cover
// (CLAUDE.md Section 11: say so rather than bend the line spec). Same PLOT box,
// knockout stroke, axis-above-plot convention and endpoint styling as LineBody;
// no shots/zoom, because nothing here zooms.
//
// Honest drawing: a line "draws on" by revealing the polyline up to a
// fractional index, interpolating only the final partial segment between two
// real observations. No value is ever invented; a null breaks the line.

export type TLSeries = {
  values: (number | null)[];
  color: string;
  /** 0..1: how much of the line is drawn. */
  progress: number;
};

export type TLHLine = { value: number; label: string; opacity: number; color: string; labelAt: "left" | "right" };

export type TLFlag = {
  idx: number;
  series: number;
  lines: string[];
  position: "above" | "below";
  opacity: number;
  color: string;
};

export type TLEndLabel = {
  series: number;
  lines: string[]; // first line big (value), rest at subtitle size
  name?: string; // optional series name in the series color, above the value
  position: "above" | "below";
  opacity: number;
  color: string;
};

export type TLNote = {
  lines: string[];
  x: number;
  y: number;
  anchor: "start" | "end";
  color: string;
  opacity: number;
  size?: number;
  pill?: boolean;
};

export type TLTick = { idx: number; lines: string[] };

const approxW = (s: string, size: number) => s.length * size * 0.56;

export const TimedLineBody: React.FC<{
  n: number;
  series: TLSeries[];
  ticks: TLTick[];
  yDomain: [number, number];
  yTicks: number[];
  yFmt: (v: number) => string;
  hlines?: TLHLine[];
  flags?: TLFlag[];
  endLabels?: TLEndLabel[];
  notes?: TLNote[];
  palette?: Palette;
  type?: ThemeType;
}> = ({ n, series, ticks, yDomain, yTicks, yFmt, hlines = [], flags = [], endLabels = [], notes = [], palette = PETROL, type = DEFAULT_TYPE }) => {
  const TYPE = type;
  const X0 = PLOT.left + 18;
  const X1 = PLOT.right - 26; // leave room for the endpoint dot inside TEXTSAFE
  const px = (i: number) => X0 + (i / (n - 1)) * (X1 - X0);
  const py = (v: number) => PLOT.bottom - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (PLOT.bottom - PLOT.top);
  const valAt = (s: TLSeries, i: number): number | null => s.values[Math.min(Math.max(Math.round(i), 0), n - 1)];

  // Polyline up to the fractional tip index, split into runs at nulls.
  const pathFor = (s: TLSeries) => {
    let lastValid = -1;
    s.values.forEach((v, i) => {
      if (v !== null) lastValid = i;
    });
    const tip = Math.max(0, s.progress) * lastValid;
    const runs: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (let i = 0; i <= Math.floor(tip); i++) {
      const v = s.values[i];
      if (v === null) {
        if (cur.length) runs.push(cur);
        cur = [];
        continue;
      }
      cur.push([px(i), py(v)]);
    }
    const f = Math.floor(tip);
    const a = s.values[f];
    const b = s.values[f + 1];
    let tipXY: [number, number] | null = null;
    if (a !== null && b !== null && f + 1 <= lastValid && tip > f) {
      const frac = tip - f;
      tipXY = [px(f + frac), py(a + (b - a) * frac)];
      cur.push(tipXY);
    } else if (a !== null) {
      tipXY = [px(f), py(a)];
    }
    if (cur.length) runs.push(cur);
    const d = runs.map((r) => r.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")).join(" ");
    return { d, tipXY, done: s.progress >= 1 };
  };
  const drawn = series.map(pathFor);

  return (
    <>
      {yTicks.map((yv) => (
        <React.Fragment key={`y-${yv}`}>
          <line x1={PLOT.left} y1={py(yv)} x2={PLOT.right} y2={py(yv)} stroke={palette.grid} strokeWidth={STROKE.grid} />
          <text x={PLOT.left - 22} y={py(yv) + 14} fontSize={TYPE.axis.size} fontFamily={TYPE.axis.family} fontWeight={TYPE.axis.weight} fill={palette.dim} textAnchor="end">
            {yFmt(yv)}
          </text>
        </React.Fragment>
      ))}

      {/* x axis above the plot: time-axis convention */}
      <line x1={PLOT.left} y1={ROW.xaxisRule} x2={PLOT.right} y2={ROW.xaxisRule} stroke={palette.grid} strokeWidth={STROKE.grid} />
      {ticks.map((tk) => (
        <React.Fragment key={`x-${tk.idx}`}>
          <line x1={px(tk.idx)} y1={ROW.xaxisRule} x2={px(tk.idx)} y2={ROW.xaxisRule + ROW.xaxisTick} stroke={palette.grid} strokeWidth={STROKE.tick} />
          {tk.lines.map((ln, li) => (
            <text
              key={li}
              x={px(tk.idx)}
              y={ROW.xaxisLabel - (tk.lines.length - 1 - li) * ROW.xaxisLabelLineHeight}
              fontSize={TYPE.axis.size}
              fontFamily={TYPE.axis.family}
              fontWeight={TYPE.axis.weight}
              fill={palette.dim}
              textAnchor="middle"
            >
              {ln}
            </text>
          ))}
        </React.Fragment>
      ))}

      {hlines.map((h, i) =>
        h.opacity > 0 ? (
          <g key={`h-${i}`} opacity={h.opacity}>
            <line x1={PLOT.left} y1={py(h.value)} x2={PLOT.right} y2={py(h.value)} stroke={h.color} strokeWidth={3} strokeDasharray={STROKE.dash} />
            {h.label && <text
              x={h.labelAt === "left" ? PLOT.left + 8 : PLOT.right}
              y={py(h.value) - 14}
              fontSize={TYPE.subtitle.size}
              fontFamily={TYPE.value.family}
              fontWeight={700}
              fill={h.color}
              textAnchor={h.labelAt === "left" ? "start" : "end"}
            >
              {h.label}
            </text>}
          </g>
        ) : null
      )}

      {/* lines: knockout then series color */}
      {series.map((s, i) => (
        <g key={`s-${i}`}>
          <path d={drawn[i].d} fill="none" stroke={palette.bg} strokeWidth={STROKE.knockout} strokeLinecap="round" strokeLinejoin="round" />
          <path d={drawn[i].d} fill="none" stroke={s.color} strokeWidth={STROKE.series} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}

      {/* tip dot while drawing; solid accent endpoint once finished */}
      {series.map((s, i) => {
        const dr = drawn[i];
        if (!dr.tipXY || s.progress <= 0) return null;
        return dr.done ? (
          <circle key={`e-${i}`} cx={dr.tipXY[0]} cy={dr.tipXY[1]} r={15} fill={palette.accent} stroke={palette.bg} strokeWidth={5} />
        ) : (
          <circle key={`e-${i}`} cx={dr.tipXY[0]} cy={dr.tipXY[1]} r={11} fill={s.color} stroke={palette.bg} strokeWidth={4} />
        );
      })}

      {/* flags: dot on the data point, a leader, a two-line label */}
      {flags.map((f, i) => {
        const v = valAt(series[f.series], f.idx);
        if (v === null || f.opacity <= 0) return null;
        const cx = px(f.idx);
        const cy = py(v);
        const dir = f.position === "above" ? -1 : 1;
        const lineH = TYPE.subtitle.size * 1.18;
        const widest = Math.max(...f.lines.map((l, k) => approxW(l, k === 0 ? 46 : TYPE.subtitle.size)));
        const anchorX = Math.min(Math.max(cx, PLOT.left + widest / 2), PLOT.right - widest / 2);
        const startY = cy + dir * 70;
        return (
          <g key={`f-${i}`} opacity={f.opacity}>
            <line x1={cx} y1={cy + dir * 22} x2={cx} y2={startY - dir * 10} stroke={f.color} strokeWidth={4} />
            <circle cx={cx} cy={cy} r={17} fill="none" stroke={f.color} strokeWidth={6} />
            {f.lines.map((ln, k) => {
              const ord = f.position === "above" ? f.lines.length - 1 - k : k;
              const y = f.position === "above" ? startY - (f.lines.length - 1 - k) * lineH : startY + (k + 0.8) * lineH;
              void ord;
              return (
                <text
                  key={k}
                  x={anchorX}
                  y={y}
                  textAnchor="middle"
                  fontFamily={TYPE.value.family}
                  fontWeight={k === 0 ? 800 : 700}
                  fontSize={k === 0 ? 46 : TYPE.subtitle.size}
                  fill={k === 0 ? f.color : palette.text}
                  stroke={palette.bg}
                  strokeWidth={6}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {ln}
                </text>
              );
            })}
          </g>
        );
      })}

      {/* end labels: parked above/below the line end, right-aligned to the plot edge */}
      {endLabels.map((e, i) => {
        if (e.opacity <= 0) return null;
        const s = series[e.series];
        let lastValid = -1;
        s.values.forEach((v, k) => {
          if (v !== null) lastValid = k;
        });
        const ex = px(lastValid);
        const big = 54;
        const widest = Math.max(approxW(e.lines[0] ?? "", big), ...e.lines.slice(1).map((l) => approxW(l, TYPE.subtitle.size)), e.name ? approxW(e.name, TYPE.subtitle.size) : 0);
        // vertical clearance over/under the line across the label's own x-span
        const iLo = Math.max(0, Math.floor(((ex + 26 - widest - X0) / (X1 - X0)) * (n - 1)));
        let ext = py(s.values[lastValid] as number);
        for (let k = iLo; k <= lastValid; k++) {
          const v = s.values[k];
          if (v === null) continue;
          ext = e.position === "above" ? Math.min(ext, py(v)) : Math.max(ext, py(v));
        }
        const nLines = e.lines.length + (e.name ? 1 : 0);
        const blockH = (e.name ? TYPE.subtitle.size * 1.1 : 0) + big * 1.05 + (e.lines.length - 1) * TYPE.subtitle.size * 1.15;
        const top = e.position === "above" ? ext - 34 - blockH : ext + 36;
        void nLines;
        let y = top;
        const els: React.ReactNode[] = [];
        if (e.name) {
          y += TYPE.subtitle.size * 0.95;
          els.push(
            <text key="n" x={PLOT.right} y={y} textAnchor="end" fontFamily={TYPE.value.family} fontWeight={700} fontSize={TYPE.subtitle.size} fill={e.color} stroke={palette.bg} strokeWidth={6} strokeLinejoin="round" paintOrder="stroke">
              {e.name}
            </text>
          );
          y += TYPE.subtitle.size * 0.15;
        }
        y += big * 0.9;
        els.push(
          <text key="v" x={PLOT.right} y={y} textAnchor="end" fontFamily={TYPE.value.family} fontWeight={800} fontSize={big} fill={palette.text} stroke={palette.bg} strokeWidth={7} strokeLinejoin="round" paintOrder="stroke">
            {e.lines[0]}
          </text>
        );
        e.lines.slice(1).forEach((ln, k) => {
          y += TYPE.subtitle.size * 1.15;
          els.push(
            <text key={`l${k}`} x={PLOT.right} y={y} textAnchor="end" fontFamily={TYPE.value.family} fontWeight={700} fontSize={TYPE.subtitle.size} fill={palette.dim} stroke={palette.bg} strokeWidth={6} strokeLinejoin="round" paintOrder="stroke">
              {ln}
            </text>
          );
        });
        return (
          <g key={`el-${i}`} opacity={e.opacity}>
            {els}
          </g>
        );
      })}

      {/* free notes and pills, in absolute frame pixels */}
      {notes.map((nt, i) => {
        if (nt.opacity <= 0) return null;
        const size = nt.size ?? TYPE.subtitle.size;
        const lh = size * 1.2;
        if (nt.pill) {
          const w = Math.max(...nt.lines.map((l) => approxW(l, size))) + 44;
          const h = nt.lines.length * lh + 22;
          const x = nt.anchor === "end" ? nt.x - w : nt.x;
          return (
            <g key={`n-${i}`} opacity={nt.opacity}>
              <rect x={x} y={nt.y - size} width={w} height={h} rx={14} fill={palette.bg} stroke={nt.color} strokeWidth={4} />
              {nt.lines.map((l, k) => (
                <text key={k} x={x + w / 2} y={nt.y + k * lh + size * 0.3} textAnchor="middle" fontFamily={TYPE.value.family} fontWeight={800} fontSize={size} fill={nt.color}>
                  {l}
                </text>
              ))}
            </g>
          );
        }
        return (
          <g key={`n-${i}`} opacity={nt.opacity}>
            {nt.lines.map((l, k) => (
              <text key={k} x={nt.x} y={nt.y + k * lh} textAnchor={nt.anchor === "end" ? "end" : "start"} fontFamily={TYPE.value.family} fontWeight={700} fontSize={size} fill={nt.color} stroke={palette.bg} strokeWidth={6} strokeLinejoin="round" paintOrder="stroke">
                {l}
              </text>
            ))}
          </g>
        );
      })}
    </>
  );
};
