import React from "react";
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "../fonts";
import { FRAME, TEXTSAFE, ROW, TABULAR } from "../theme";
import { resolveTheme } from "../themes";
import current from "./current_senate_births.json";

// Dot plot, birth year on x. Not a time series, so a bespoke composition
// (CLAUDE.md Section 11). Winners' data is hand-supplied by the user; the
// current-Senate median/average come from Wikipedia (current_senate_births.json,
// with revision id + retrieval date).
//
// Beat 1: nine winners roll out top to bottom. After a 1s pause, two summary
// rows pop in quickly: Median Senator and Average Senator (2024), .
type Row = { name: string; state: string; born: number; label: string; gen: "mill" | "genx" | "boom" };
const ROWS: Row[] = [
  { name: "James Talarico", state: "TX flip", born: 1989, label: "1989", gen: "mill" },
  { name: "Abdul El-Sayed", state: "MI hold", born: 1984, label: "1984", gen: "mill" },
  { name: "Annie Andrews", state: "SC flip", born: 1981.5, label: "1981–82", gen: "mill" },
  { name: "Chris Pappas", state: "NH hold", born: 1980, label: "1980", gen: "genx" },
  { name: "Peggy Flanagan", state: "MN hold", born: 1979, label: "1979", gen: "genx" },
  { name: "Josh Turek", state: "IA flip", born: 1979, label: "1979", gen: "genx" },
  { name: "Troy Jackson", state: "ME flip", born: 1968, label: "1968", gen: "genx" },
  { name: "Adam Hamilton", state: "KS flip", born: 1964, label: "1964", gen: "boom" },
  { name: "Roy Cooper", state: "NC flip", born: 1957, label: "1957", gen: "boom" },
];

// "Returning" = already a sitting senator in the Wikipedia roster (matched on
// last name + first name). Drawn as a hollow ring; none of the current nine match.
const SITTING = new Set(current.senators.map((x) => x.name.toLowerCase()));
const isReturning = (full: string) => {
  const parts = full.split(" ");
  return SITTING.has(`${parts.slice(1).join(" ")}, ${parts[0]}`.toLowerCase());
};

// Current-Senate stats (decimal birth year = year + day-of-year/365.25).
const dec = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return d.getUTCFullYear() + (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 / 365.25;
};
const SEN = current.senators.map((s) => dec(s.born)).sort((a, b) => a - b);
const MEDIAN = (SEN[49] + SEN[50]) / 2;
const MEAN = SEN.reduce((a, b) => a + b, 0) / SEN.length;

export const ROW_STEP = 12;
export const LEAD = 15;
const SUMMARY_AT = LEAD + ROW_STEP * 9 + 20 + 30; // rows done + 1s pause
const SUMMARY_STEP = 8; // average pops 8 frames after median
export const SENATOR_FRAMES = SUMMARY_AT + SUMMARY_STEP + 25 + 110;

export const SenatorAges: React.FC<{ still?: boolean }> = ({ still = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const th = resolveTheme("butter_on_espresso");
  const P = th.palettes.petrol;
  const T = th.type;
  const color = { mill: P.series, genx: P.seriesAlt, boom: P.dim };
  const genName = { mill: "Millennial", genx: "Gen X", boom: "Boomer/older" };

  const top = 600, rowH = 76;
  const nRows = ROWS.length + 2;
  const bottom = top + rowH * nRows;
  const X0 = 500, X1 = 830, yLo = 1955, yHi = 1991;
  const px = (yr: number) => X0 + ((yr - yLo) / (yHi - yLo)) * (X1 - X0);
  const ticks = [1960, 1970, 1980, 1990];
  const labeled = new Set([1960, 1980]);

  const popAt = (start: number) => {
    const t = still ? 999 : frame - start;
    const pop = spring({ frame: Math.max(0, t), fps, config: { damping: 14, mass: 0.6, stiffness: 200 } });
    return { pop, op: t < 0 ? 0 : Math.min(1, pop * 1.4), rise: (1 - pop) * -24 };
  };
  const bandOp = still ? 0 : popAt(SUMMARY_AT).op;

  const Row2: React.FC<{ y: number; name: string; sub: string; yr: number; label: string; fill: string; start: number }> =
    ({ y, name, sub, yr, label, fill, start }) => {
      const { op, rise } = popAt(start);
      const cx = px(yr);
      return (
        <g opacity={op} transform={`translate(0 ${rise})`}>
          <text x={TEXTSAFE.x} y={y - 9} fontFamily={T.axis.family} fontSize={42} fontWeight={800} fill={P.text}>{name}</text>
          <text x={TEXTSAFE.x} y={y + 27} fontFamily={T.axis.family} fontSize={40} fontWeight={600} fill={P.dim}>{sub}</text>
          <circle cx={cx} cy={y} r={20} fill={fill} stroke={P.bg} strokeWidth={4} />
          <text x={cx + 32} y={y + 15} fontFamily={T.value.family} fontSize={44} fontWeight={800} fill={fill} stroke={P.bg} strokeWidth={8} paintOrder="stroke">{label}</text>
        </g>
      );
    };

  return (
    <AbsoluteFill style={{ backgroundColor: P.bg }}>
      <svg viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} width={FRAME.width} height={FRAME.height} style={TABULAR}>
        <rect width={FRAME.width} height={FRAME.height} fill={P.bg} />
        <text x={TEXTSAFE.x} y={ROW.title} fontFamily={T.title.family} fontSize={T.title.size} fontWeight={800} letterSpacing={T.title.tracking} fill={P.text}>
          Birth Years
        </text>
        <text x={TEXTSAFE.x} y={ROW.sub1} fontFamily={T.subtitle.family} fontSize={T.subtitle.size} fontWeight={600} fill={P.dim}>
          Selected 2026 Senate winners
        </text>

        {(["mill", "genx", "boom"] as const).map((g, i) => {
          const xs = [TEXTSAFE.x, TEXTSAFE.x + 270, TEXTSAFE.x + 470];
          return (
            <g key={g}>
              <circle cx={xs[i] + 14} cy={452} r={14} fill={color[g]} />
              <text x={xs[i] + 40} y={466} fontFamily={T.axis.family} fontSize={40} fontWeight={700} fill={P.text}>{genName[g]}</text>
            </g>
          );
        })}

        {/* Oregon Trail band, c. 1977-83 (my range; see notes) */}
        <rect x={px(1977)} y={top - 12} width={px(1983) - px(1977)} height={bottom - top + 12} fill="#2d271e" />
        <text x={(px(1977) + px(1983)) / 2} y={top - 34} textAnchor="middle" fontFamily={T.axis.family} fontSize={40} fontWeight={700} fill={P.accent}>
          Oregon Trail
        </text>

        <line x1={X0} x2={X1} y1={top - 6} y2={top - 6} stroke={P.dim} strokeWidth={2} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={px(t)} x2={px(t)} y1={top - 6} y2={bottom} stroke={P.grid} strokeWidth={2} />
            <text x={px(t)} y={top - 82} textAnchor="middle" fontFamily={T.axis.family} fontSize={40} fontWeight={700} fill={P.dim}>
              {labeled.has(t) ? t : ""}
            </text>
          </g>
        ))}

        {ROWS.map((r, i) => {
          const cy = top + rowH * i + rowH / 2;
          const cx = px(r.born);
          const { op, rise } = popAt(LEAD + ROW_STEP * i);
          return (
            <g key={r.name} opacity={op} transform={`translate(0 ${rise})`}>
              <text x={TEXTSAFE.x} y={cy - 9} fontFamily={T.axis.family} fontSize={42} fontWeight={800} fill={P.text}>{r.name}</text>
              <text x={TEXTSAFE.x} y={cy + 27} fontFamily={T.axis.family} fontSize={40} fontWeight={600} fill={P.dim}>{r.state}</text>
              <text x={r.born > 1986 ? cx - 32 : cx + 32} textAnchor={r.born > 1986 ? "end" : "start"} y={cy + 15}
                    fontFamily={T.value.family} fontSize={44} fontWeight={800} fill={color[r.gen]} stroke={P.bg} strokeWidth={8} paintOrder="stroke">
                {r.label}
              </text>
              {isReturning(r.name)
                ? <circle cx={cx} cy={cy} r={17} fill={P.bg} stroke={color[r.gen]} strokeWidth={6} />
                : <circle cx={cx} cy={cy} r={20} fill={color[r.gen]} stroke={P.bg} strokeWidth={4} />}
            </g>
          );
        })}

        {/* Summary rows: median, then average, popping in quickly */}
        {!still && (
          <g>
            <line x1={TEXTSAFE.x} x2={X1} y1={top + rowH * 9 + 2} y2={top + rowH * 9 + 2} stroke={P.dim} strokeWidth={2} opacity={bandOp * 0.7} />
            <Row2 y={top + rowH * 9 + rowH / 2} name="Median Senator" sub="(2024)" yr={MEDIAN} label={String(Math.round(MEDIAN))} fill={P.text} start={SUMMARY_AT} />
            <Row2 y={top + rowH * 10 + rowH / 2} name="Average Senator" sub="(2024)" yr={MEAN} label={String(Math.round(MEAN))} fill={P.accent} start={SUMMARY_AT + SUMMARY_STEP} />
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
};
