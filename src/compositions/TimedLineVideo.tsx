import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { TimedLineBody, TLEndLabel, TLFlag, TLHLine, TLNote, TLSeries, TLTick } from "../bodies/TimedLineBody";
import { DataRow, alignToGrid } from "../engine/scales";
import { seriesData } from "../data/registry";
import { FRAME, Palette } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A line chart whose parts switch on at cut-second times -- see TimedLineBody
// for why it exists. Every time in a spec is in CUT seconds (the edited
// footage's own timeline); standalone it plays `window`, inside GDPTalk the
// <Sequence> passes `tOffset`. Numbers on screen come from the registry series
// (BEA vintage, data/series.json) at render time; templates like {v} and {chg}
// are filled from them, never typed in a spec.
type ColorKey = "series" | "accent" | "seriesAlt" | "text" | "dim";
type Fmt = { decimals: number; unit: "percent" | "index" | "pp" };

export type TimedLineSpec = {
  id: string;
  type: "timed-line";
  theme?: string;
  window: [number, number];
  tOffset?: number;
  chrome: {
    title: string;
    subtitle?: string;
    subtitle2?: string;
    /** Swap header text from a cut second on (e.g. add a credit when a second line appears). */
    changes?: { at: number; title?: string; subtitle?: string; subtitle2?: string }[];
  };
  freq: "monthly" | "quarterly";
  /** Data window: literal "YYYY-MM-DD" or "latest". */
  range: [string, string];
  /** Label every Nth year on the x axis (counted back from the last January); omit for every year. */
  xEvery?: number;
  /** Rescale every series so its value on `base` is 100, and check that date is the window's peak. */
  index?: { base: string };
  y: { domain: [number, number]; ticks: number[]; decimals: number; unit: "percent" | "index" };
  series: {
    ref: string;
    label: string;
    color: ColorKey;
    draw: [number, number];
    end?: { at: number; position: "above" | "below"; name?: boolean; lines?: string[] };
  }[];
  hlines?: { value: number; label: string; at: number; color?: ColorKey; labelAt?: "left" | "right" }[];
  flags?: {
    series: number;
    find: "min" | "max" | { date: string };
    between?: [string, string];
    at: number;
    until?: number;
    lines: string[];
    position: "above" | "below";
    color?: ColorKey;
  }[];
  /** Free text / pills in frame pixels (inside the chart's own 1080x1920 space). `ref` fills {v} from that series' latest value. */
  notes?: {
    lines: string[];
    at: number;
    until?: number;
    x: number;
    y: number;
    anchor: "start" | "end";
    color?: ColorKey;
    size?: number;
    pill?: boolean;
    ref?: string;
  }[];
};

export function timedLineDurationSeconds(spec: TimedLineSpec): number {
  return spec.window[1] - spec.window[0];
}

export const calculateTimedLineMetadata: CalculateMetadataFunction<TimedLineSpec> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * timedLineDurationSeconds(props)),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

const MON = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const yy = (y: number) => `’${String(y).slice(2)}`;
const ramp = (t: number, at: number, dur: number) => Math.min(Math.max((t - at) / dur, 0), 1);
const window01 = (t: number, at: number, until?: number) =>
  Math.min(ramp(t, at, 0.35), until === undefined ? 1 : 1 - ramp(t, until, 0.35));

// Round half away from zero (BEA's convention), with a typographic minus.
function num(v: number, decimals: number, signed = false): string {
  const f = 10 ** decimals;
  const r = (Math.sign(v) * Math.round(Math.abs(v) * f + 1e-9)) / f;
  const body = Math.abs(r).toFixed(decimals);
  if (r < 0) return `−${body}`;
  return signed && r > 0 ? `+${body}` : body;
}

const lastValid = (d: DataRow[]) => {
  for (let i = d.length - 1; i >= 0; i--) if (d[i].value !== null) return i;
  throw new Error("timed-line: series has no data");
};

export const TimedLineVideo: React.FC<TimedLineSpec> = (spec) => {
  const frame = useCurrentFrame();
  const t = (spec.tOffset ?? spec.window[0]) + frame / FPS;
  const theme = resolveTheme(spec.theme);
  const palette: Palette = theme.palettes.petrol;
  const col = (k: ColorKey): string => (k === "text" ? palette.text : k === "dim" ? palette.dim : palette[k]);

  // Align every series to the first one's dates, then slice to the data window.
  const raw = spec.series.map((s) => seriesData(s.ref));
  const aligned = raw.map((d, i) => (i === 0 ? d : alignToGrid(raw[0], d)));
  const primary = aligned[0];
  const resolve = (tok: string) => (tok === "latest" ? lastValid(primary) : primary.findIndex((r) => r.date === tok));
  const i0 = resolve(spec.range[0]);
  const i1 = resolve(spec.range[1]);
  if (i0 < 0 || i1 < 0) throw new Error(`timed-line ${spec.id}: range ${spec.range.join("..")} not found in ${spec.series[0].ref}`);
  const n = i1 - i0 + 1;
  const dates = primary.slice(i0, i1 + 1).map((r) => r.date);

  const sliced = aligned.map((d) => d.slice(i0, i1 + 1).map((r) => r.value));
  let values = sliced;
  if (spec.index) {
    const bi = dates.indexOf(spec.index.base);
    if (bi < 0) throw new Error(`timed-line ${spec.id}: index base ${spec.index.base} not in window`);
    values = sliced.map((vs, si) => {
      const b = vs[bi];
      if (b === null) throw new Error(`timed-line ${spec.id}: series ${si} has no value at index base`);
      return vs.map((v) => (v === null ? null : (100 * v) / b));
    });
    // The copy says "down X% from the Q1 2021 peak": fail loudly if that stops being the peak.
    const peak = Math.max(...(values[0].filter((v) => v !== null) as number[]));
    if (Math.abs((values[0][bi] as number) - peak) > 1e-9) {
      throw new Error(`timed-line ${spec.id}: ${spec.index.base} is no longer the window peak (peak index ${peak.toFixed(2)}); fix the copy`);
    }
  }

  const dateLabel = (date: string) => {
    const [y, m] = date.split("-").map(Number);
    return spec.freq === "quarterly" ? `Q${m / 3} ${yy(y)}` : `${MON[m]} ${yy(y)}`;
  };

  const ticks: TLTick[] = [];
  // xEvery (optional): label every Nth year, counted back from the last January
  // on the axis, for long windows where one tick per year would crowd.
  const lastJanYear = Math.max(...dates.filter((d) => d.slice(5, 7) === "01").map((d) => Number(d.slice(0, 4))));
  dates.forEach((d, i) => {
    const [y, m] = d.split("-").map(Number);
    if (spec.xEvery && spec.xEvery > 1 && (lastJanYear - y) % spec.xEvery !== 0) return;
    if (spec.freq === "monthly" && m === 1) ticks.push({ idx: i, lines: [MON[m], yy(y)] });
    if (spec.freq === "quarterly" && m === 3) ticks.push({ idx: i, lines: ["Q1", yy(y)] });
  });

  const series: TLSeries[] = spec.series.map((s, i) => ({
    values: values[i],
    color: col(s.color),
    progress: ramp(t, s.draw[0], s.draw[1] - s.draw[0]),
  }));

  const fmtV = (v: number) => num(v, spec.y.decimals) + (spec.y.unit === "percent" ? "%" : "");
  const latestIdx = (si: number) => {
    const vs = values[si];
    for (let k = vs.length - 1; k >= 0; k--) if (vs[k] !== null) return k;
    return -1;
  };
  const fill = (line: string, si: number): string => {
    const k = latestIdx(si);
    const v = values[si][k] as number;
    return line
      .replace("{v}", fmtV(v))
      .replace("{chg}", num(v - 100, 1))
      .replace("{date}", dateLabel(dates[k]));
  };

  const reached = (si: number, idx: number) => {
    const last = latestIdx(si);
    return series[si].progress * last >= idx;
  };

  const flags: TLFlag[] = (spec.flags ?? []).map((f) => {
    const vs = values[f.series];
    const lo = f.between ? Math.max(0, dates.indexOf(f.between[0] === "latest" ? dates[n - 1] : f.between[0])) : 0;
    const hi = f.between ? (f.between[1] === "latest" ? n - 1 : dates.indexOf(f.between[1])) : n - 1;
    let idx = -1;
    if (typeof f.find === "object") idx = dates.indexOf(f.find.date);
    else {
      let best: number | null = null;
      for (let k = lo; k <= hi; k++) {
        const v = vs[k];
        if (v === null) continue;
        if (best === null || (f.find === "min" ? v < best : v > best)) {
          best = v;
          idx = k;
        }
      }
    }
    if (idx < 0) throw new Error(`timed-line ${spec.id}: flag target not found`);
    const v = vs[idx] as number;
    const lines = f.lines.map((l) => l.replace("{v}", fmtV(v)).replace("{date}", dateLabel(dates[idx])));
    return {
      idx,
      series: f.series,
      lines,
      position: f.position,
      color: col(f.color ?? "accent"),
      opacity: window01(t, f.at, f.until) * (reached(f.series, idx) ? 1 : 0),
    };
  });

  const endLabels: TLEndLabel[] = spec.series.flatMap((s, si) =>
    s.end
      ? [
          {
            series: si,
            name: s.end.name ? s.label : undefined,
            lines: (s.end.lines ?? ["{v}"]).map((l) => fill(l, si)),
            position: s.end.position,
            opacity: window01(t, s.end.at) * (series[si].progress >= 1 ? 1 : 0),
            color: col(s.color),
          },
        ]
      : []
  );

  const hlines: TLHLine[] = (spec.hlines ?? []).map((h) => ({
    value: h.value,
    label: h.label,
    opacity: window01(t, h.at),
    color: col(h.color ?? "dim"),
    labelAt: h.labelAt ?? "right",
  }));

  const notes: TLNote[] = (spec.notes ?? []).map((nt) => {
    let lines = nt.lines;
    if (nt.ref) {
      const d = seriesData(nt.ref);
      const li = lastValid(d);
      const v = d[li].value as number;
      const prev = d[li - 1]?.value ?? null;
      lines = lines.map((l) =>
        l
          .replace("{s}", num(v, 1, true))
          .replace("{v}", num(v, 1))
          .replace("{prev}", prev === null ? "n/a" : num(prev, 1))
      );
    }
    return { lines, x: nt.x, y: nt.y, anchor: nt.anchor, color: col(nt.color ?? "dim"), opacity: window01(t, nt.at, nt.until), size: nt.size, pill: nt.pill };
  });

  // Header text: the last `changes` entry whose time has come overrides the base.
  let { title, subtitle, subtitle2 } = spec.chrome;
  for (const c of spec.chrome.changes ?? []) {
    if (t >= c.at) {
      title = c.title ?? title;
      subtitle = c.subtitle ?? subtitle;
      subtitle2 = c.subtitle2 ?? subtitle2;
    }
  }

  return (
    <ChartChrome title={title} subtitle={subtitle} subtitle2={subtitle2} palette={palette} type={theme.type}>
      <TimedLineBody
        n={n}
        series={series}
        ticks={ticks}
        yDomain={spec.y.domain}
        yTicks={spec.y.ticks}
        yFmt={(v) => (spec.y.unit === "percent" && v === Math.max(...spec.y.ticks) ? `${v}%` : String(v))}
        hlines={hlines}
        flags={flags}
        endLabels={endLabels}
        notes={notes}
        palette={palette}
        type={theme.type}
      />
    </ChartChrome>
  );
};
