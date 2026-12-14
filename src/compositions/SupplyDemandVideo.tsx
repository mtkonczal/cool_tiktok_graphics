import React from "react";
import { useCurrentFrame } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import "../fonts";
import { ChartChrome } from "../ChartChrome";
import { ease } from "../engine/scales";
import { FRAME, Palette, STROKE } from "../theme";
import { resolveTheme } from "../themes";

export const FPS = 30;

// A stylized loanable-funds diagram -- conceptual, NOT data: no axis
// numbers, and no curve here is estimated from anything. Two variants that
// cut together:
//   "inelastic": supply draws in, then a near-vertical demand curve
//     (government + AI borrowing); "high rates"/"low rates" lines run out
//     to it and drop to the quantity axis, and the sliver between the two
//     quantities is shaded -- quantity barely moves.
//   "elastic": opens on inelastic's exact final frame, then the demand
//     curve swings flat (mortgages/housing) around the same point, leaving
//     a faint ghost of the steep curve; the same two rate lines now land
//     far apart, and the much wider gap is shaded.
// Bespoke, rendered directly with --props (no spec file), same convention
// as TitleCard/StatBarVideo. Timings are seconds, tuned to the script read.
export type SupplyDemandProps = {
  variant: "inelastic" | "elastic";
  theme?: string;
  palette?: "petrol" | "paper";
  title?: string;
  subtitle?: string;
};

const SECONDS = { inelastic: 10, elastic: 10 } as const;

export const calculateSupplyDemandMetadata: CalculateMetadataFunction<SupplyDemandProps> = async ({ props }) => ({
  durationInFrames: Math.round(FPS * SECONDS[props.variant]),
  fps: FPS,
  width: FRAME.width,
  height: FRAME.height,
});

// Diagram geometry. Data space is [0,10] x [0,10]; the plot's left edge is
// pushed right of LineBody's PLOT.left so "High / rates" can sit where
// y-axis tick labels would.
const G = { left: 250, right: 880, top: 600, bottom: 1250 } as const;
const X = (q: number) => G.left + (q / 10) * (G.right - G.left);
const Y = (r: number) => G.bottom - (r / 10) * (G.bottom - G.top);

// Both demand curves pass through the same point E, so the elastic one can
// pivot out of the inelastic one. Slopes are dr/dq in data units.
const E = { q: 5, r: 5 };
const K_STEEP = 8;
const K_FLAT = 0.65;
const R_HIGH = 7.5;
const R_LOW = 2.5;
const R_MAX = 9.2;
const R_MIN = 0.6;
const Q_MIN = 0.3;
const Q_MAX = 9.8;

// Supply of saving: upward sloping, crossing E.
const supplyR = (q: number) => 1 + 0.8 * q;
const S0 = { q: 0.5, r: supplyR(0.5) };
const S1 = { q: Q_MAX, r: supplyR(Q_MAX) };

const demandQ = (k: number, r: number) => E.q - (r - E.r) / k;

// Endpoints of a demand line of slope k, clipped to the drawable box.
function demandSeg(k: number) {
  let q1 = demandQ(k, R_MAX);
  let r1 = R_MAX;
  if (q1 < Q_MIN) {
    q1 = Q_MIN;
    r1 = E.r - k * (q1 - E.q);
  }
  let q2 = demandQ(k, R_MIN);
  let r2 = R_MIN;
  if (q2 > Q_MAX) {
    q2 = Q_MAX;
    r2 = E.r - k * (q2 - E.q);
  }
  return { q1, r1, q2, r2 };
}

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
// 0->1 across [a, b] seconds, eased.
const span = (t: number, a: number, b: number) => ease(clamp01((t - a) / (b - a)));

export const SupplyDemandVideo: React.FC<SupplyDemandProps> = (props) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const theme = resolveTheme(props.theme);
  const palette: Palette = props.palette === "paper" ? theme.palettes.paper : theme.palettes.petrol;
  const TYPE = theme.type;
  const elastic = props.variant === "elastic";

  // ── timeline ──────────────────────────────────────────────────────────
  // Every beat lands by 4.0s, then the final frame holds (SECONDS - 4).
  // inelastic: axes 0-0.3, supply 0.3-1.0, demand 1.0-1.8, high-rate line
  // 1.9-2.4 (+drop 2.4-2.7), low-rate line 2.6-3.1 (+drop 3.1-3.4), shaded
  // gap 3.4-4.0. elastic: opens on inelastic's final frame; old drops, gap
  // and the low-rate line fade out 0.3-0.7, the curve swings flat 0.7-2.3,
  // a "medium rates" line (today's rate, at the equilibrium E) draws in
  // 2.3-2.7 with a dot at E, drops 2.6-3.0 (high) / 2.7-3.1 (medium), and
  // the high-vs-today gap ("Big drop") fills 3.2-4.0. Elastic only shows
  // the cost of HIGHER rates, not the low-rate side.
  const axesOp = elastic ? 1 : span(t, 0, 0.3);
  const supplyP = elastic ? 1 : span(t, 0.3, 1.0);
  const demandP = elastic ? 1 : span(t, 1.0, 1.8);
  const highP = elastic ? 1 : span(t, 1.9, 2.4);
  const lowP = elastic ? 1 : span(t, 2.6, 3.1);
  const swing = elastic ? span(t, 0.7, 2.3) : 0;
  const oldOut = elastic ? 1 - span(t, 0.3, 0.7) : 1;
  const highDropP = elastic ? (swing < 1 ? oldOut : span(t, 2.6, 3.0)) : span(t, 2.4, 2.7);
  const lowDropP = elastic ? (swing < 1 ? oldOut : 0) : span(t, 3.1, 3.4);
  const gapP = elastic ? (swing < 1 ? oldOut : span(t, 3.2, 4.0)) : span(t, 3.4, 4.0);
  const medP = elastic ? span(t, 2.3, 2.7) : 0;
  const medDropP = elastic ? span(t, 2.7, 3.1) : 0;
  const lowOp = elastic ? oldOut : 1;

  // Swing in angle space, not slope space, so the rotation looks like a
  // steady turn instead of snapping flat at the end.
  const aSteep = Math.atan(K_STEEP);
  const aFlat = Math.atan(K_FLAT);
  const k = Math.tan(aSteep + (aFlat - aSteep) * swing);
  const seg = demandSeg(k);
  const steepSeg = demandSeg(K_STEEP);

  // Drops/gap use the curve the drop lines belong to: the steep one until
  // the swing finishes, the flat one after.
  const kDrops = elastic && swing >= 1 ? K_FLAT : K_STEEP;
  const qHigh = demandQ(kDrops, R_HIGH);
  const qLow = demandQ(kDrops, R_LOW);
  // Rate lines always run to wherever the (possibly rotating) curve is now.
  const qHighNow = demandQ(k, R_HIGH);
  const qLowNow = demandQ(k, R_LOW);
  // Shaded gap: high vs low rates, except after the elastic swing, where it
  // is high rates vs today's (medium) rate at E.
  const medGap = elastic && swing >= 1;
  const gapA = Math.min(qHigh, medGap ? E.q : qLow);
  const gapB = Math.max(qHigh, medGap ? E.q : qLow);
  const gapTop = medGap ? E.r : R_LOW;

  const dash = STROKE.dash;
  const labelFont = { fontFamily: TYPE.subtitle.family, fontWeight: 700 } as const;
  const halo = { paintOrder: "stroke" as const, stroke: palette.bg, strokeWidth: 8, strokeLinejoin: "round" as const };

  const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

  const title = props.title ?? (elastic ? "Housing is price elastic" : "Price inelastic");
  const subtitle =
    props.subtitle ?? (elastic ? "Mortgage borrowing moves a lot with rates" : "Rates barely move government + AI borrowing");

  // Steep curve's label, and the flat curve's, crossfade across the swing.
  const steepLabelOp = demandP * (1 - clamp01(swing / 0.4));
  const flatLabelOp = clamp01((swing - 0.85) / 0.15);
  const ghostOp = elastic ? clamp01(swing / 0.25) * 0.3 : 0;

  // The elastic cut's first frames must match the inelastic cut's last
  // frame exactly, label included -- it only becomes "Big change" once the
  // new gap is drawn.
  const gapLabel = medGap ? "Big drop" : "Barely moves";
  // Supply recedes once the rate lines arrive -- the read-off is off the
  // demand curve, and a full-strength supply line competes with it.
  const supplyOp = supplyP * (1 - 0.45 * Math.max(highP, lowP));

  return (
    <ChartChrome title={title} subtitle={subtitle} palette={palette} type={theme.type}>
      {/* shaded gap between the two quantities, under the low-rate line */}
      {gapP > 0 && (
        <rect
          x={X(gapA)}
          y={Y(gapTop)}
          width={Math.max(X(gapB) - X(gapA), 4)}
          height={Y(0) - Y(gapTop)}
          fill={palette.accent}
          opacity={0.4 * gapP}
        />
      )}

      {/* axes */}
      <g opacity={axesOp}>
        <line x1={G.left} y1={G.top - 20} x2={G.left} y2={G.bottom} stroke={palette.dim} strokeWidth={4} strokeLinecap="round" />
        <line x1={G.left} y1={G.bottom} x2={G.right + 20} y2={G.bottom} stroke={palette.dim} strokeWidth={4} strokeLinecap="round" />
        <text x={G.left - 16} y={G.top - 48} fontSize={TYPE.axis.size - 4} fontFamily={TYPE.axis.family} fontWeight={TYPE.axis.weight} fill={palette.dim}>
          Interest rate
        </text>
        <text x={G.right + 20} y={G.bottom + 150} textAnchor="end" fontSize={TYPE.axis.size - 4} fontFamily={TYPE.axis.family} fontWeight={TYPE.axis.weight} fill={palette.dim}>
          Amount borrowed & invested
        </text>
      </g>

      {/* supply */}
      <g opacity={supplyOp}>
        <line
          x1={X(S0.q)}
          y1={Y(S0.r)}
          x2={X(lerp(S0.q, S1.q, supplyP))}
          y2={Y(lerp(S0.r, S1.r, supplyP))}
          stroke={palette.series}
          strokeWidth={STROKE.series}
          strokeLinecap="round"
        />
        <text x={X(S1.q)} y={Y(S1.r) + 70} textAnchor="end" fontSize={TYPE.subtitle.size + 6} {...labelFont} fill={palette.series} opacity={clamp01((supplyP - 0.7) / 0.3)} {...halo}>
          Savings
        </text>
      </g>

      {/* ghost of the steep curve once it swings away */}
      {ghostOp > 0 && (
        <line x1={X(steepSeg.q1)} y1={Y(steepSeg.r1)} x2={X(steepSeg.q2)} y2={Y(steepSeg.r2)} stroke={palette.text} strokeWidth={STROKE.series} strokeLinecap="round" opacity={ghostOp} />
      )}

      {/* rate lines: from the rate axis out to the demand curve */}
      {[
        { r: R_HIGH, p: highP, qNow: qHighNow, q: qHigh, dropP: highDropP, op: 1, lines: ["High", "rates"] },
        { r: R_LOW, p: lowP, qNow: qLowNow, q: qLow, dropP: lowDropP, op: lowOp, lines: ["Low", "rates"] },
        { r: E.r, p: medP, qNow: E.q, q: E.q, dropP: medDropP, op: 1, lines: ["Medium", "rates"] },
      ].map((l) => (
        <g key={l.r} opacity={l.op}>
          {l.p > 0 && (
            <>
              <line x1={G.left} y1={Y(l.r)} x2={lerp(G.left, X(l.qNow), l.p)} y2={Y(l.r)} stroke={palette.text} strokeWidth={4} strokeDasharray={dash} />
              <text textAnchor="end" fontSize={TYPE.axis.size - 6} {...labelFont} fill={palette.text} opacity={clamp01(l.p / 0.3)}>
                {l.lines.map((s, i) => (
                  <tspan key={i} x={G.left - 18} y={Y(l.r) - 8 + (i - 0.5) * 38}>
                    {s}
                  </tspan>
                ))}
              </text>
            </>
          )}
          {l.dropP > 0 && (
            <>
              <line x1={X(l.q)} y1={Y(l.r)} x2={X(l.q)} y2={lerp(Y(l.r), G.bottom, l.dropP)} stroke={palette.text} strokeWidth={4} strokeDasharray={dash} opacity={elastic && swing < 1 ? oldOut : 1} />
              <circle cx={X(l.q)} cy={Y(l.r)} r={11} fill={palette.accent} opacity={elastic && swing < 1 ? oldOut : clamp01(l.dropP / 0.3)} />
            </>
          )}
        </g>
      ))}

      {/* demand: steep (government + AI), swinging flat in the elastic cut */}
      <line
        x1={X(seg.q1)}
        y1={Y(seg.r1)}
        x2={X(lerp(seg.q1, seg.q2, demandP))}
        y2={Y(lerp(seg.r1, seg.r2, demandP))}
        stroke={palette.accent}
        strokeWidth={STROKE.series + 2}
        strokeLinecap="round"
      />
      <text x={X(steepSeg.q1)} y={Y(steepSeg.r1) - 30} textAnchor="middle" fontSize={TYPE.subtitle.size + 6} {...labelFont} fill={palette.accent} opacity={steepLabelOp} {...halo}>
        Government + AI
      </text>
      {elastic && (
        <text x={X(steepSeg.q1)} y={Y(steepSeg.r1) - 30} textAnchor="middle" fontSize={TYPE.subtitle.size + 6} {...labelFont} fill={palette.text} opacity={ghostOp} {...halo}>
          Government + AI
        </text>
      )}
      {elastic && (
        <text x={X(seg.q1) + 20} y={Y(seg.r1) - 34} textAnchor="start" fontSize={TYPE.subtitle.size + 6} {...labelFont} fill={palette.accent} opacity={flatLabelOp} {...halo}>
          Housing
        </text>
      )}

      {/* today's rate: a bigger dot at E, drawn over the curves */}
      {medP > 0 && (
        <circle cx={X(E.q)} cy={Y(E.r)} r={18} fill={palette.accent} stroke={palette.bg} strokeWidth={5} opacity={clamp01(medP / 0.4)} />
      )}

      {/* bracket + label under the quantity axis */}
      {gapP > 0 && (
        <g opacity={gapP}>
          <path
            d={`M${X(gapA)},${G.bottom + 26} v16 H${X(gapB)} v-16`}
            fill="none"
            stroke={palette.accent}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <text x={(X(gapA) + X(gapB)) / 2} y={G.bottom + 92} textAnchor="middle" fontSize={TYPE.subtitle.size + 6} {...labelFont} fill={palette.accent}>
            {gapLabel}
          </text>
        </g>
      )}
    </ChartChrome>
  );
};
